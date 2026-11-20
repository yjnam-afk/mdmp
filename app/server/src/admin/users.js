// 관리자 웹 · 계정 관리 (ADM-02 ~ ADM-05): 목록 · 등록 · 수정 · 행 단추 · 일괄 작업 · 엑셀 일괄 등록
//   교관 설정 › 학생 명단 (accounts/students.js) 과 같은 계정 함수 (accounts/users.js) 를 쓴다
import express from 'express';
import { one, all, run, tx, now, P } from '../db.js';
import { HttpError } from '../http.js';
import { emit, dropUser } from '../live.js';
import { idKey, idOk, ID_ERR, NAME_MAX } from '../../../shared/account.js';
import { hashPw, INIT_PW } from '../accounts/password.js';
import { unlock, isLocked, logPwReset } from '../accounts/policy.js';
import { openPwRequests, closePwRequests, insertUser, resetToInitPw } from '../accounts/users.js';
import { isAdmin, lastAdmin, endSessions, needAdmin } from './guard.js';

export const adminUsers = express.Router();
const BULK_MAX = 500;
const idTaken = (sn, exceptId = 0) => !!one('SELECT id FROM users WHERE lower(serial) = ? AND id != ?', idKey(sn), exceptId);
const DEL_LOCK = '수행 기록이 있어 삭제할 수 없습니다.';
function delLock(u) {
  if (u.role === 'student') {
    const rec = one('SELECT 1 x FROM submissions WHERE student_id = ? LIMIT 1', u.id) || one('SELECT 1 x FROM questions WHERE student_id = ? LIMIT 1', u.id);
    return rec ? DEL_LOCK : '';
  }
  if (one('SELECT 1 x FROM tasks WHERE created_by = ? LIMIT 1', u.id) || one('SELECT 1 x FROM grades WHERE grader_id = ? LIMIT 1', u.id)) return '만든 과제 또는 채점 기록이 있어 삭제할 수 없습니다.';
  if (lastAdmin(u)) return '마지막 남은 관리자는 삭제할 수 없습니다.';
  return '';
}
const actLock = (u) => (u.active && lastAdmin(u) ? '마지막 남은 관리자는 비활성화할 수 없습니다.' : '');
const ms = (t) => (t ? Date.parse(t) || null : null);
let REQ = null; // 목록을 줄 때 한 번 읽는 열린 요청 (openPwRequests)
const userOut = (u) => ({
  id: String(u.id), sn: u.serial, name: u.name, role: u.role, admin: !!u.admin, active: !!u.active, pwTemp: !!u.pw_temp,
  createdAt: ms(u.created_at), updatedAt: ms(u.updated_at), delLock: delLock(u), actLock: actLock(u),
  lockedUntil: isLocked(u) ? ms(u.locked_until) : null, // 로그인 정책: 비밀번호를 5번 틀려 잠긴 동안
  pwRequestAt: ms(REQ?.get(u.id)), // 비밀번호 찾기 요청 (열린 것)
  // 반 (admin/classes.js): 학생 = 한 반 · 교관 = 담당 반 여럿
  ...(u.role === 'student' ? { classId: u.class_id ? String(u.class_id) : null, className: u.class_id ? one('SELECT name FROM classes WHERE id = ?', u.class_id)?.name || null : null }
    : { classes: all('SELECT c.id, c.name FROM class_instructors ci JOIN classes c ON c.id = ci.class_id WHERE ci.user_id = ? ORDER BY c.name', u.id).map((c) => ({ id: String(c.id), name: c.name })) })
});
const userOf = (id) => one('SELECT * FROM users WHERE id = ?', Number(id));

// ADM-02 · ADM-05 목록 (검색 · 정렬 · 페이지는 화면에서 — 학생 수백 명 규모)
adminUsers.get('/users', needAdmin(), (req, res) => {
  const role = req.query.role === 'instructor' ? 'instructor' : 'student';
  REQ = openPwRequests(); // 비밀번호 찾기 요청 표시
  res.json({ me: String(req.user.id), initPw: INIT_PW, users: all('SELECT * FROM users WHERE role = ? ORDER BY id', role).map(userOut), pwRequests: REQ.size });
  REQ = null;
});

// ADM-03 등록 — 검사 순서: 아이디 형식 → 아이디 중복 → 성명 빈칸 → 성명 길이 · 등록하면 초기 비밀번호 상태
function checkUser(sn, name, exceptId) {
  if (!idOk(sn)) throw new HttpError(400, ID_ERR);
  if (idTaken(sn, exceptId)) throw new HttpError(409, '이미 등록된 아이디입니다.');
  if (!name) throw new HttpError(400, '성명을 입력하세요.');
  if (name.length > NAME_MAX) throw new HttpError(400, `성명은 ${NAME_MAX}자 이내로 입력하세요.`);
}
adminUsers.post('/users', needAdmin(), (req, res) => {
  const role = req.body?.role === 'instructor' ? 'instructor' : 'student';
  const sn = idKey(req.body?.sn), name = String(req.body?.name || '').trim(); // 아이디는 소문자로 저장
  checkUser(sn, name, 0);
  const r = insertUser(sn, name, role, { admin: role === 'instructor' && req.body?.admin });
  res.json({ user: userOut(userOf(r.lastInsertRowid)), initPw: INIT_PW });
});
// ADM-03 수정 — 바꾼 것이 없으면 수정일시 그대로 · 마지막 관리자의 권한은 해제할 수 없다 · 본인 권한을 해제하면 바로 로그아웃
adminUsers.put('/users/:id', needAdmin(), (req, res) => {
  const u = userOf(req.params.id); if (!u) throw new HttpError(404, '없는 계정입니다');
  const sn = idKey(req.body?.sn ?? u.serial), name = String(req.body?.name ?? u.name).trim();
  checkUser(sn, name, u.id);
  let adm = !!u.admin;
  if (u.role === 'instructor' && req.body?.admin !== undefined) {
    adm = !!req.body.admin;
    if (!adm && u.admin && lastAdmin(u)) throw new HttpError(409, '마지막 남은 관리자의 권한은 해제할 수 없습니다.');
  }
  if (sn !== u.serial || name !== u.name || adm !== !!u.admin) {
    run('UPDATE users SET serial = ?, name = ?, admin = ?, updated_at = ? WHERE id = ?', sn, name, adm ? 1 : 0, now(), u.id); // 권한을 잃은 웹 세션은 다음 요청에서 이유와 함께 끊긴다 (needAdmin)
  }
  const n = userOf(u.id);
  res.json({ user: userOut(n), loggedOut: n.id === req.user.id && !isAdmin(n) });
});

// ADM-02 · ADM-05 행 단추 · 일괄 작업: 비밀번호 초기화 · 비활성화 · 활성화 · 삭제 — 처리할 수 없는 계정은 건너뛰고 건수를 알린다
function clearFromTargets(ids) {
  const set = new Set(ids.map(Number));
  for (const t of all("SELECT id, targets FROM tasks WHERE targets != '[]'")) {
    const L = P(t.targets, []); const keep = L.filter((x) => !set.has(Number(x)));
    if (keep.length !== L.length) run('UPDATE tasks SET targets = ? WHERE id = ?', JSON.stringify(keep), t.id);
  }
}
adminUsers.post('/users/action', needAdmin(), (req, res) => {
  const act = String(req.body?.action || '');
  if (!['reset', 'deactivate', 'activate', 'delete', 'unlock', 'closeRequest'].includes(act)) throw new HttpError(400, '알 수 없는 작업입니다');
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number))].filter(Boolean);
  if (!ids.length) throw new HttpError(400, '계정을 고르세요');
  const out = tx(() => {
    let done = 0, skipped = 0, self = false;
    for (const id of ids) {
      const u = userOf(id); if (!u) { skipped++; continue; }
      if (act === 'reset') { resetToInitPw(u.id, req.user.id); logPwReset(req, u, 'web'); done++; } // 로그인 정책: 모든 기기 로그아웃 · 잠금도 풂 · 비밀번호 찾기 요청 닫힘
      else if (act === 'unlock') { if (isLocked(u)) { unlock(u.id); done++; } }
      else if (act === 'closeRequest') { closePwRequests(u.id, req.user.id); done++; }
      else if (act === 'activate') { if (!u.active) { run('UPDATE users SET active = 1, updated_at = ? WHERE id = ?', now(), u.id); done++; } }
      else if (act === 'deactivate') {
        if (!u.active) continue;
        if (actLock(u)) { skipped++; continue; }
        run('UPDATE users SET active = 0, updated_at = ? WHERE id = ?', now(), u.id); endSessions(u.id); done++; // 로그인 정책: 바로 모든 기기 로그아웃
        if (u.id === req.user.id) self = true;
      } else {
        if (delLock(u)) { skipped++; continue; }
        clearFromTargets([u.id]);
        run('UPDATE learn SET registered_by = NULL WHERE registered_by = ?', u.id);
        run('UPDATE questions SET answered_by = NULL WHERE answered_by = ?', u.id);
        run('UPDATE rubric_templates SET created_by = NULL WHERE created_by = ?', u.id);
        run('DELETE FROM class_instructors WHERE user_id = ?', u.id);
        run('DELETE FROM users WHERE id = ?', u.id); done++;
        if (u.id === req.user.id) self = true;
      }
    }
    return { done, skipped, self };
  });
  // 실시간 알림 (원격 e18893e 에서 옮김): 초기화 · 비활성화 · 삭제된 계정의 태블릿이 바로 알아채고 로그인 화면으로 (그 까닭을 함께)
  const why = { reset: '관리자가 비밀번호를 초기화해 로그아웃되었습니다. 초기 비밀번호로 다시 로그인하세요.', deactivate: '관리자가 계정을 사용 중지해 로그아웃되었습니다.', delete: '계정이 삭제되어 로그아웃되었습니다.' }[act];
  if (why) for (const id of ids) { emit('account', { userId: id, why }, { user: id }); if (act !== 'reset') dropUser(id); }
  res.json({ ...out, initPw: act === 'reset' ? INIT_PW : undefined });
});

// ADM-04 일괄 등록 (학생만): 화면이 엑셀을 읽어 줄을 보내면 줄마다 다시 검사 — 등록 순간 중복이면 건너뛰고 「{줄}줄: 아이디 중복」
adminUsers.post('/users/bulk', needAdmin(), (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length > BULK_MAX) throw new HttpError(400, `한 번에 ${BULK_MAX}줄까지 등록할 수 있습니다.`);
  const out = tx(() => {
    const made = [], late = [], seen = new Set(), t = now(), pw = hashPw(INIT_PW);
    for (const r of rows) {
      const sn = idKey(r?.sn), name = String(r?.name || '').trim(), k = idKey(sn);
      if (!idOk(sn) || !name || name.length > NAME_MAX) { late.push(`${r?.line}줄: ${!idOk(sn) ? '아이디 형식 오류' : '성명 오류'}`); continue; }
      if (seen.has(k) || idTaken(sn)) { late.push(`${r?.line}줄: 아이디 중복`); continue; }
      seen.add(k);
      insertUser(sn, name, 'student', { pw, at: t });
      made.push({ sn, name });
    }
    return { made, late };
  });
  res.json({ ...out, initPw: INIT_PW });
});
// 일괄 등록 검증 (등록 전): 시스템에 있는 아이디 — 화면은 같은 파일 안 중복과 형식을 스스로 본다
adminUsers.get('/serials', needAdmin(), (_req, res) => res.json(all('SELECT serial FROM users').map((u) => idKey(u.serial))));
