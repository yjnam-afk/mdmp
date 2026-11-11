// 관리자 웹 콘솔 API (/api/admin/*) — 화면설계 ADM-01~08 (MDMP_화면설계 · 관리자 웹 프로토타입 html/어드민 의 동작을 서버로)
//   관리자 계정은 따로 없다: 관리자 권한 (users.admin) 이 붙은 사용 중 교관이 같은 군번 · 비밀번호로 들어온다 (세션 surface 'web')
//   웹은 한 계정 한 기기 (새로 로그인하면 이전 웹 세션을 끊는다) · 태블릿과는 동시 로그인 가능
//   초기 비밀번호 (MDMP_INIT_PW, 기본 mdmp2026) 상태면 관리자 웹에 들어오지 못한다 — 새 비밀번호는 태블릿 앱 첫 로그인에서 정한다
//   (사용자 2026-11-11 「어드민에 새 비밀번호 넣는게 이상한」: 관리자는 교관 계정의 권한일 뿐 — 계정의 첫 비밀번호는 태블릿에서)
//   마지막 남은 관리자는 권한 해제 · 비활성화 · 삭제할 수 없다
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, one, all, run, tx, now, P, DATA_DIR } from './db.js';
import { HttpError, auth, hashPw, checkPwOk, snKey, userBySerial, INIT_PW, changePassword } from './api.js';
import { POLICY, logLogin, lockGate, loginFail, startSession, tokenOf, unlock, isLocked, loginLog } from './authPolicy.js';
import { emit, dropUser } from './live.js';
import { openPwRequests, closePwRequests } from './accountFind.js';

const NAME_MAX = 20, BULK_MAX = 500;
const snOk = (s) => /^[0-9][0-9-]*[0-9]$/.test(s) && !/--/.test(s) && snKey(s).length >= 5 && s.length <= 20;
const SN_ERR = '군번은 숫자와 하이픈(-)으로 5자리 이상 입력하세요. 예: 26-12345';
const snTaken = (sn, exceptId = 0) => !!one("SELECT id FROM users WHERE replace(serial, '-', '') = ? AND id != ?", snKey(sn), exceptId);

const isAdmin = (u) => !!u && !!u.active && u.role === 'instructor' && !!u.admin;
const activeAdmins = () => one("SELECT COUNT(*) n FROM users WHERE role = 'instructor' AND admin = 1 AND active = 1").n;
const lastAdmin = (u) => isAdmin(u) && activeAdmins() <= 1;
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
  pwRequestAt: ms(REQ?.get(u.id)) // 비밀번호 찾기 요청 (열린 것)
});
const meOut = (u) => ({ id: String(u.id), sn: u.serial, name: u.name });
const userOf = (id) => one('SELECT * FROM users WHERE id = ?', Number(id));
const endSessions = (uid, surface) => (surface ? run('DELETE FROM sessions WHERE user_id = ? AND surface = ?', uid, surface) : run('DELETE FROM sessions WHERE user_id = ?', uid));

// 처음 전달할 때 관리자 권한 교관 1명 (ADM-05 「초기 계정」): 사용 중 관리자가 하나도 없으면 시연 교관 00-11111 (없으면 첫 교관) 에게 권한
export function ensureAdmin() {
  if (activeAdmins() > 0) return;
  const u = one("SELECT * FROM users WHERE role = 'instructor' AND active = 1 AND serial = '00-11111'") || one("SELECT * FROM users WHERE role = 'instructor' AND active = 1 ORDER BY id LIMIT 1");
  if (!u) return;
  run('UPDATE users SET admin = 1 WHERE id = ?', u.id);
  console.log(`관리자 권한: 사용 중인 관리자가 없어 ${u.serial} ${u.name} 교관에게 관리자 권한을 줬습니다`);
}

export const admin = express.Router();

// ── 세션: 관리자 웹 토큰 · 권한 확인 (권한이 해제되거나 비활성화되거나 비밀번호가 초기화되면 다음 요청에서 끊긴다)
const TEMP_MSG = '초기 비밀번호 상태입니다. 태블릿 앱에서 새 비밀번호를 정한 뒤 로그인하세요.';
const needAdmin = () => (req, _res, next) => {
  try {
    const u = auth(req, 'web');
    if (!isAdmin(u)) { endSessions(u.id, 'web'); throw new HttpError(401, '관리자 권한이 해제되어 로그아웃되었습니다'); }
    if (u.pw_temp) { endSessions(u.id, 'web'); throw new HttpError(401, '비밀번호가 초기화되어 로그아웃되었습니다. 태블릿 앱에서 새 비밀번호를 정한 뒤 로그인하세요.'); }
    req.user = u; next();
  } catch (e) { next(e); }
};

// ADM-01 로그인 — 검사 순서: 군번 (미등록 · 사용 중지) → 학생 · 권한 → 비밀번호 빈칸 → 비밀번호 일치 → 초기 비밀번호 (태블릿에서 먼저)
admin.post('/login', (req, res) => {
  const sn = String(req.body?.serial || '').trim(), pw = String(req.body?.password || '');
  const u = snKey(sn) ? userBySerial(sn) : null;
  const fail = (m) => { throw new HttpError(401, m); };
  const log = (result, reason) => logLogin(req, { user: u, serial: sn, surface: 'web', result, reason });
  if (!u || !u.active) { log('fail', u ? '사용 중지된 계정' : '없는 군번'); fail('등록되지 않았거나 사용 중지된 군번입니다.'); }
  if (u.role === 'student') { log('fail', '학생 계정'); fail('학생 장교 계정은 태블릿 앱에서 로그인합니다.'); }
  if (!isAdmin(u)) { log('fail', '관리자 권한 없음'); fail('관리자 권한이 없는 계정입니다.'); }
  if (!pw) fail('비밀번호를 입력하세요.');
  // 잠금 (로그인 정책): 잠긴 계정은 비밀번호가 맞아도 막는다 · 틀리면 횟수 — 태블릿과 같은 횟수
  const locked = lockGate(u);
  if (locked) { log('locked', '잠긴 계정'); throw new HttpError(423, locked); }
  if (!checkPwOk(pw, u.pw)) { const more = loginFail(u), lk = more.startsWith('비밀번호를'); log(lk ? 'locked' : 'fail', '비밀번호 틀림'); throw new HttpError(lk ? 423 : 401, lk ? more : '비밀번호가 맞지 않습니다.' + more); }
  if (u.pw_temp) { log('fail', '초기 비밀번호 상태'); fail(TEMP_MSG); }
  endSessions(u.id, 'web'); // 웹은 한 기기 — 앞서 로그인한 웹 콘솔은 다음 동작에서 로그아웃
  const token = startSession(req, u, 'web');
  res.json({ token, me: meOut(u) });
});
admin.post('/logout', (req, res) => {
  const t = tokenOf(req), s = t && one("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.surface = 'web'", t);
  run("DELETE FROM sessions WHERE token = ? AND surface = 'web'", t);
  if (s) logLogin(req, { user: s, surface: 'web', result: 'logout' });
  res.json({ ok: true });
});
// 접속 기록 (로그인 정책): 성공 · 실패 · 잠김 · 로그아웃 · 자동 로그아웃 — 20줄씩
admin.get('/logins', needAdmin(), (req, res) => res.json({ ...loginLog(req.query), policy: POLICY }));
admin.get('/me', needAdmin(), (req, res) => res.json({ ...meOut(req.user), initPw: INIT_PW }));

// 비밀번호 변경 (상단 바 「비밀번호 변경」 창 — 현재 비밀번호 확인). 태블릿 계정과 같은 비밀번호
admin.post('/password', needAdmin(), (req, res) => { changePassword(req.user, req.body, tokenOf(req)); res.json({ ok: true }); });

// ADM-02 · ADM-05 목록 (검색 · 정렬 · 페이지는 화면에서 — 학생 수백 명 규모)
admin.get('/users', needAdmin(), (req, res) => {
  const role = req.query.role === 'instructor' ? 'instructor' : 'student';
  REQ = openPwRequests(); // 비밀번호 찾기 요청 표시
  res.json({ me: String(req.user.id), initPw: INIT_PW, users: all('SELECT * FROM users WHERE role = ? ORDER BY id', role).map(userOut), pwRequests: REQ.size });
  REQ = null;
});

// ADM-03 등록 — 검사 순서: 군번 형식 → 군번 중복 → 성명 빈칸 → 성명 길이 · 등록하면 초기 비밀번호 상태
function checkUser(sn, name, exceptId) {
  if (!snOk(sn)) throw new HttpError(400, SN_ERR);
  if (snTaken(sn, exceptId)) throw new HttpError(409, '이미 등록된 군번입니다.');
  if (!name) throw new HttpError(400, '성명을 입력하세요.');
  if (name.length > NAME_MAX) throw new HttpError(400, `성명은 ${NAME_MAX}자 이내로 입력하세요.`);
}
admin.post('/users', needAdmin(), (req, res) => {
  const role = req.body?.role === 'instructor' ? 'instructor' : 'student';
  const sn = String(req.body?.sn || '').replace(/\s/g, ''), name = String(req.body?.name || '').trim();
  checkUser(sn, name, 0);
  const t = now();
  const r = run('INSERT INTO users (serial, name, role, pw, admin, active, pw_temp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)',
    sn, name, role, hashPw(INIT_PW), role === 'instructor' && req.body?.admin ? 1 : 0, t, t);
  res.json({ user: userOut(userOf(r.lastInsertRowid)), initPw: INIT_PW });
});
// ADM-03 수정 — 바꾼 것이 없으면 수정일시 그대로 · 마지막 관리자의 권한은 해제할 수 없다 · 본인 권한을 해제하면 바로 로그아웃
admin.put('/users/:id', needAdmin(), (req, res) => {
  const u = userOf(req.params.id); if (!u) throw new HttpError(404, '없는 계정입니다');
  const sn = String(req.body?.sn ?? u.serial).replace(/\s/g, ''), name = String(req.body?.name ?? u.name).trim();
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
admin.post('/users/action', needAdmin(), (req, res) => {
  const act = String(req.body?.action || '');
  if (!['reset', 'deactivate', 'activate', 'delete', 'unlock', 'closeRequest'].includes(act)) throw new HttpError(400, '알 수 없는 작업입니다');
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number))].filter(Boolean);
  if (!ids.length) throw new HttpError(400, '계정을 고르세요');
  const out = tx(() => {
    let done = 0, skipped = 0, self = false;
    for (const id of ids) {
      const u = userOf(id); if (!u) { skipped++; continue; }
      if (act === 'reset') { run('UPDATE users SET pw = ?, pw_temp = 1, updated_at = ? WHERE id = ?', hashPw(INIT_PW), now(), u.id); unlock(u.id); endSessions(u.id); closePwRequests(u.id, req.user.id); done++; } // 로그인 정책: 모든 기기 로그아웃 · 잠금도 풂 · 비밀번호 찾기 요청 닫힘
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

// ADM-04 일괄 등록 (학생만): 화면이 엑셀을 읽어 줄을 보내면 줄마다 다시 검사 — 등록 순간 중복이면 건너뛰고 「{줄}줄: 군번 중복」
admin.post('/users/bulk', needAdmin(), (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length > BULK_MAX) throw new HttpError(400, `한 번에 ${BULK_MAX}줄까지 등록할 수 있습니다.`);
  const out = tx(() => {
    const made = [], late = [], seen = new Set(), t = now(), pw = hashPw(INIT_PW);
    for (const r of rows) {
      const sn = String(r?.sn || '').replace(/\s/g, ''), name = String(r?.name || '').trim(), k = snKey(sn);
      if (!snOk(sn) || !name || name.length > NAME_MAX) { late.push(`${r?.line}줄: ${!snOk(sn) ? '군번 형식 오류' : '성명 오류'}`); continue; }
      if (seen.has(k) || snTaken(sn)) { late.push(`${r?.line}줄: 군번 중복`); continue; }
      seen.add(k);
      run("INSERT INTO users (serial, name, role, pw, admin, active, pw_temp, created_at, updated_at) VALUES (?, ?, 'student', ?, 0, 1, 1, ?, ?)", sn, name, pw, t, t);
      made.push({ sn, name });
    }
    return { made, late };
  });
  res.json({ ...out, initPw: INIT_PW });
});
// 일괄 등록 검증 (등록 전): 시스템에 있는 군번 — 화면은 같은 파일 안 중복과 형식을 스스로 본다
admin.get('/serials', needAdmin(), (_req, res) => res.json(all('SELECT serial FROM users').map((u) => snKey(u.serial))));

// ADM-06 데이터 관리 — 무엇을 · 왜 내보내는지 기준을 화면에 그대로 보인다 (사용자 2026-11-11 「기준이 필요한거 아니야?」)
//   채점 학습 데이터 기준 (LEARN_RULES): 제출한 학생 답안 (모범답안 · 미제출 제외) 중 채점이 확정된 것 (2차가 요청됐으면 2차 확정까지),
//   최종 등급 = 2차가 있으면 2차 · 없으면 1차, AI 판정이 있는 답안만 학습 대상, 비교는 AI · 교관 등급이 둘 다 있는 평가 영역만,
//   학생 · 교관 군번 · 이름은 넣지 않는다 (답안 번호만)
export const LEARN_RULES = [
  '제출한 학생 답안만 — 모범답안 · 미제출 답안은 뺍니다',
  '채점이 확정된 답안만 — 2차 채점을 요청한 답안은 2차까지 확정돼야 합니다',
  '최종 등급은 2차 채점이 있으면 2차, 없으면 1차입니다',
  'AI 판정이 있는 답안만 학습 대상입니다 — AI 판정 없이 교관만 채점한 답안은 세기만 하고 넣지 않습니다',
  '평가 영역마다 AI 등급과 교관 등급이 둘 다 있는 것만 비교합니다 (일치 = 같은 등급)',
  '학생 · 교관의 군번과 이름은 넣지 않습니다 — 과제 번호와 답안 번호만'
];
const GRADE_N = ['A+', 'A', 'B+', 'B', 'B-', 'C', 'D', 'F'];
// 내보내기 조건 (사용자 2026-11-11 「필터 없이 그냥 쭈욱?」): 유형 · 결과 공개된 과제만 · AI · 교관 일치 여부 · 채점일 기간 · 과제 선택
//   표의 건수와 내보내는 파일이 같은 조건 — 파일에 조건 (filter) 을 같이 적는다
const learnFilter = (q = {}) => ({
  op: ['atk', 'def'].includes(q.op) ? q.op : '', released: q.released === '1' ? '1' : '', agree: ['diff', 'same'].includes(q.agree) ? q.agree : '',
  from: /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : '', to: /^\d{4}-\d{2}-\d{2}$/.test(q.to || '') ? q.to : '',
  tasks: String(q.tasks || '').split(',').map((x) => x.trim()).filter(Boolean)
});
const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function learnSet(F = learnFilter()) {
  const subs = all(`SELECT s.id, s.code, s.task_id, t.code AS task_code, t.title, t.type, t.status AS task_status, t.rubric
    FROM submissions s JOIN tasks t ON t.id = s.task_id WHERE s.is_key = 0 AND s.status = 'submitted' ORDER BY t.open_at DESC, t.id DESC, s.code`); // 최신 과제 먼저 (시작일 — id 순은 옛 과제를 나중에 넣으면 위로 왔다)
  const g1 = new Map(all("SELECT * FROM grades WHERE kind = 'first'").map((g) => [g.submission_id, g]));
  const g2 = new Map(all("SELECT * FROM grades WHERE kind = 'second'").map((g) => [g.submission_id, g]));
  const tasks = new Map(), rows = [];
  for (const s of subs) {
    if ((F.op && s.type !== F.op) || (F.released && s.task_status !== 'released')) continue;
    const T = tasks.get(s.task_id) || { task: s.task_code, title: s.title, op: s.type, status: s.task_status, submitted: 0, final: 0, withAi: 0, compared: 0, agree: 0 };
    tasks.set(s.task_id, T); T.submitted++;
    const a = g1.get(s.id), b = g2.get(s.id);
    if (!a || !a.done || (a.second_req && !(b && b.done))) continue; // 확정 전
    const fin = a.second_req && b ? b : a, day = localDay(fin.updated_at);
    if ((F.from && day < F.from) || (F.to && day > F.to)) continue; // 채점일 기간 밖
    T.final++;
    const ai = P(a.ai, null);
    if (!ai || !ai.areas) continue; // AI 판정 없음 — 세기만
    const scores = P(fin.scores, {}), areas = P(s.rubric, {}).areas || [];
    const out = areas.map((ar, i) => {
      const ag = ai.areas?.[i], inst = scores[i];
      const aiIdx = ag && Number.isInteger(ag.gradeIndex) && ag.gradeIndex >= 0 ? ag.gradeIndex : null;
      const instIdx = Number.isInteger(inst) ? inst : null;
      const both = aiIdx !== null && instIdx !== null;
      return { area: i, name: ar.name, weight: ar.w, ai: aiIdx === null ? null : GRADE_N[aiIdx], aiReason: ag?.reason ?? null, instructor: instIdx === null ? null : GRADE_N[instIdx], compared: both, agree: both ? aiIdx === instIdx : null };
    });
    const cmp = out.filter((x) => x.compared), diff = cmp.some((x) => !x.agree);
    if ((F.agree === 'diff' && !diff) || (F.agree === 'same' && (!cmp.length || diff))) continue; // 일치 조건
    T.withAi++; T.compared += cmp.length; T.agree += cmp.filter((x) => x.agree).length;
    if (F.tasks.length && !F.tasks.includes(s.task_code)) continue; // 내보낼 과제만 (표의 건수는 그대로)
    rows.push({ task: s.task_code, op: s.type, answer: s.code, finalBy: fin.kind === 'second' ? '2차' : '1차', aiModel: ai.model || null, aiAt: ai.at || null,
      areas: out, aiItems: (ai.items || []).map((it) => ({ tab: it.tab, item: it.item, verdict: it.verdict, note: it.note })), fatalByAi: ai.fatal || null, gradedAt: fin.updated_at });
  }
  return { tasks: [...tasks.values()], rows };
}
admin.get('/data', needAdmin(), (req, res) => {
  const { tasks } = learnSet(learnFilter(req.query));
  res.json({ rules: LEARN_RULES, tasks, answers: one("SELECT COUNT(*) n FROM submissions WHERE is_key = 0 AND status = 'submitted'").n, backup: backupInfo() });
});
admin.get('/data/learn', needAdmin(), (req, res) => {
  const F = learnFilter(req.query), { rows } = learnSet(F);
  res.json({ schema: 'mdmp-grading-feedback/server-2', exportedAt: now(), rules: LEARN_RULES, filter: F, grades: GRADE_N, count: rows.length, rows });
});


// 도식 레이어 내보내기 (사용자 2026-11-11 「도식은 어떻게 해결할래」) — 기준 (LAYER_RULES) 을 화면에 그대로:
//   대상 = 채점이 확정된 학생 답안 (학습 데이터와 같은 기준) · 범위 = 승인 방책의 도/서식 + 공통 레이어, 레이어마다 마지막 버전 ·
//   형식 = GeoJSON (저장된 도형이 이미 경위도 [lng, lat] — 변환 손실 없음) · 묶음 = 답안 하나에 레이어 · 교관 확정 등급 · AI 등급 ·
//   개인정보 = 답안 번호만. PNG 그림은 지도 배경이 있어야 해 이번에는 없음
export const LAYER_RULES = [
  '채점이 확정된 학생 답안만 — 학습 데이터와 같은 기준',
  '답안마다 승인 방책의 도/서식과 공통 레이어 (정보 · 지휘통제), 레이어마다 마지막 버전',
  '좌표는 경위도 (WGS84) GeoJSON — 저장된 도형 그대로라 변환 손실이 없습니다',
  '답안 하나에 레이어 · 교관 확정 등급 · AI 등급을 함께 넣습니다',
  '학생 · 교관의 군번과 이름은 넣지 않습니다 — 과제 번호와 답안 번호만',
  'PNG 그림은 지도 배경이 필요해 이번에는 넣지 않습니다'
];
const LAYER_NAMES = { friendly: '기동 (방책도)', intel: '정보', fire: '화력', obstacle: '방호', sustain: '지속지원', c2: '지휘통제', enemy: '적 방책' };
const toRad = (d) => (d * Math.PI) / 180;
const meters = ([a, b], [c, d]) => { const R = 6371000, x = toRad(c - a) * Math.cos(toRad((b + d) / 2)), y = toRad(d - b); return Math.round(Math.sqrt(x * x + y * y) * R); };
// 편집기 도형 → GeoJSON Feature (선 · 화살표 = LineString · 다각형 = Polygon · 원 = Point + 반지름 · 그 밖 (부호 · 글자 · 표적) = Point, 점이 여럿이면 LineString)
function feature(sh) {
  const pts = (Array.isArray(sh.points) ? sh.points : []).filter((p) => Array.isArray(p) && p.length >= 2);
  if (!pts.length) return null;
  let geometry;
  if (sh.type === 'polygon' && pts.length >= 3) geometry = { type: 'Polygon', coordinates: [[...pts, pts[0]]] };
  else if (sh.type === 'circle') geometry = { type: 'Point', coordinates: pts[0] };
  else if (pts.length >= 2 && sh.type !== 'label') geometry = { type: 'LineString', coordinates: pts };
  else geometry = { type: 'Point', coordinates: pts[0] };
  return { type: 'Feature', geometry, properties: { id: sh.id, shape: sh.type, label: sh.label?.text || null, preset: sh.preset_id || null, sidc: sh.sidc || null, ...(sh.type === 'circle' && pts[1] ? { radius_m: meters(pts[0], pts[1]) } : {}), style: sh.style || null } };
}
function layerSet(F = learnFilter()) {
  const subs = all(`SELECT s.id, s.code, s.steps, s.task_id, t.code AS task_code, t.title, t.type, t.status AS task_status, t.rubric
    FROM submissions s JOIN tasks t ON t.id = s.task_id WHERE s.is_key = 0 AND s.status = 'submitted' ORDER BY t.open_at DESC, t.id DESC, s.code`); // 최신 과제 먼저 (시작일 — id 순은 옛 과제를 나중에 넣으면 위로 왔다)
  const g1 = new Map(all("SELECT * FROM grades WHERE kind = 'first'").map((g) => [g.submission_id, g]));
  const g2 = new Map(all("SELECT * FROM grades WHERE kind = 'second'").map((g) => [g.submission_id, g]));
  const tasks = new Map(), rows = [];
  for (const s of subs) {
    if ((F.op && s.type !== F.op) || (F.released && s.task_status !== 'released')) continue;
    const T = tasks.get(s.task_id) || { task: s.task_code, title: s.title, op: s.type, status: s.task_status, submitted: 0, final: 0, drawn: 0, features: 0 };
    tasks.set(s.task_id, T); T.submitted++;
    const a = g1.get(s.id), b = g2.get(s.id);
    if (!a || !a.done || (a.second_req && !(b && b.done))) continue; // 확정 전
    const fin = a.second_req && b ? b : a, day = String(fin.updated_at).slice(0, 10);
    if ((F.from && day < F.from) || (F.to && day > F.to)) continue;
    T.final++;
    const steps = P(s.steps, {}), coa = String(steps.dec?.approved || '1');
    // 레이어마다 마지막 버전 (승인 방책 · 공통)
    const last = {};
    for (const o of all("SELECT layer, coa, version, shapes FROM overlays WHERE submission_id = ? AND format = 'geo' AND (coa = ? OR coa = 'common') ORDER BY version", s.id, coa)) last[o.layer] = o;
    const layers = Object.entries(last).map(([k, o]) => ({ layer: k, name: LAYER_NAMES[k] || k, version: o.version, geojson: { type: 'FeatureCollection', features: P(o.shapes, []).map(feature).filter(Boolean) } })).filter((l) => l.geojson.features.length);
    if (!layers.length) continue;
    T.drawn++; T.features += layers.reduce((n, l) => n + l.geojson.features.length, 0);
    if (F.tasks.length && !F.tasks.includes(s.task_code)) continue;
    const areas = P(s.rubric, {}).areas || [], sc = P(fin.scores, {}), ai = P(a.ai, null);
    rows.push({ task: s.task_code, op: s.type, answer: s.code, coa, finalBy: fin.kind === 'second' ? '2차' : '1차',
      grades: areas.map((ar, i) => ({ area: ar.name, instructor: Number.isInteger(sc[i]) ? GRADE_N[sc[i]] : null, ai: ai?.areas?.[i]?.grade ?? null })), layers });
  }
  return { tasks: [...tasks.values()], rows };
}
admin.get('/data/layers', needAdmin(), (req, res) => { const { tasks } = layerSet(learnFilter(req.query)); res.json({ rules: LAYER_RULES, tasks }); });
admin.get('/data/layers/export', needAdmin(), (req, res) => {
  const F = learnFilter(req.query), { rows } = layerSet(F);
  res.json({ schema: 'mdmp-layers/geojson-1', exportedAt: now(), rules: LAYER_RULES, filter: F, crs: 'EPSG:4326 (경위도)', count: rows.length, rows });
});

// 전체 백업 기준: 서버가 하루 한 번 (켜져 있는 동안 · 서버 시각 기준 날짜) data/backups 에 DB 사본을 남기고 최근 BACKUP_KEEP 개만 둔다.
//   계정 (비밀번호는 암호화된 값) · 과제 · 답안 · 채점 · 투명도가 모두 들어 있어 파일 취급 주의. 되살리기는 서버 담당자가 (서버를 끄고 mdmp.sqlite 교체)
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = Math.max(1, Number(process.env.MDMP_BACKUP_KEEP || 14));
const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).filter((f) => /^mdmp-\d{4}-\d{2}-\d{2}(-\d{6})?\.sqlite$/.test(f)).sort().reverse().map((f) => { const st = fs.statSync(path.join(BACKUP_DIR, f)); return { name: f, size: st.size, at: st.mtime.toISOString() }; }); } catch { return []; } };
function makeBackup(manual = false) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date(), name = `mdmp-${dayOf(d)}${manual ? '-' + d.toTimeString().slice(0, 8).replace(/:/g, '') : ''}.sqlite`, f = path.join(BACKUP_DIR, name);
  if (fs.existsSync(f)) return name;
  db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
  for (const old of backups().slice(BACKUP_KEEP)) fs.rmSync(path.join(BACKUP_DIR, old.name), { force: true });
  return name;
}
function backupInfo() { return { keep: BACKUP_KEEP, list: backups() }; }
export function startAutoBackup() {
  const tick = () => { try { if (!backups().some((b) => b.name.startsWith(`mdmp-${dayOf()}`))) console.log('자동 백업:', makeBackup()); } catch (e) { console.error('자동 백업 실패:', e.message); } };
  tick(); setInterval(tick, 60 * 60 * 1000).unref();
}
admin.get('/data/backups', needAdmin(), (_req, res) => res.json(backupInfo()));
admin.post('/data/backups', needAdmin(), (_req, res, next) => { try { makeBackup(true); res.json(backupInfo()); } catch (e) { next(new HttpError(500, `백업 파일을 만들 수 없습니다 (${e.message})`)); } });
admin.get('/data/backups/:name', needAdmin(), (req, res) => {
  const b = backups().find((x) => x.name === req.params.name);
  if (!b) throw new HttpError(404, '없는 백업 파일입니다');
  res.download(path.join(BACKUP_DIR, b.name), `MDMP_백업_${b.name.replace(/^mdmp-|\.sqlite$/g, '')}.sqlite`);
});
