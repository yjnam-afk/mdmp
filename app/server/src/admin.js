// 관리자 웹 콘솔 (/admin — html/어드민 시안 · 계정관리정책 v1.6): 학생 · 교관 계정 관리. 관리자 권한이 있는 교관만.
//   - 군번 = 로그인 아이디 (관리자가 입력 · 수정). 같은 군번 판단은 숫자만
//   - 등록 · 비밀번호 초기화 → 공통 초기 비밀번호, 첫 로그인 때 새 비밀번호로 (태블릿 · 웹 모두)
//   - 비활성화 · 삭제 → 그 계정의 로그인을 바로 끊는다 (태블릿에 알림 → 로그인 화면으로)
//   - 마지막 남은 관리자는 비활성화 · 삭제 · 권한 해제 불가. 학생은 수행 기록이 없을 때, 교관은 만든 과제 · 채점 기록이 없을 때만 삭제
import express from 'express';
import { one, all, run, tx, now, P, J } from './db.js';
import { HttpError, need, hashPw, isAdmin, userBySerial, INIT_PW } from './api.js';
import { emit, dropUser } from './live.js';
import { normSn, fmtSn, snOk, SN_ERR, NAME_MAX, BULK_MAX, PW_RULE } from '../../shared/account.js';

export const admin = express.Router();
const ROLES = ['student', 'instructor'];
const DEL_LOCK = '수행 기록이 있어 삭제할 수 없습니다.';
const DEL_LOCK_INST = '만든 과제 또는 채점 기록이 있어 삭제할 수 없습니다.';

const activeAdmins = () => all("SELECT * FROM users WHERE role = 'instructor' AND admin = 1 AND active = 1");
const lastAdmin = (u) => isAdmin(u) && activeAdmins().length <= 1;
// 지울 수 없는 계정: 한 번에 모아 본다 (목록마다 줄 단위 질의를 하지 않게)
function recordSets() {
  const ids = (sql) => new Set(all(sql).map((r) => r.id));
  return {
    student: ids('SELECT DISTINCT student_id id FROM submissions WHERE is_key = 0 UNION SELECT DISTINCT student_id FROM questions'),
    instructor: ids(`SELECT DISTINCT created_by id FROM tasks WHERE created_by IS NOT NULL
      UNION SELECT DISTINCT grader_id FROM grades UNION SELECT DISTINCT answered_by FROM questions WHERE answered_by IS NOT NULL
      UNION SELECT DISTINCT registered_by FROM learn WHERE registered_by IS NOT NULL UNION SELECT DISTINCT created_by FROM rubric_templates WHERE created_by IS NOT NULL
      UNION SELECT DISTINCT student_id FROM submissions WHERE is_key = 1`)
  };
}
function delLock(u, sets, admins) {
  if (u.role === 'student') return sets.student.has(u.id) ? DEL_LOCK : '';
  if (sets.instructor.has(u.id)) return DEL_LOCK_INST;
  return isAdmin(u) && admins <= 1 ? '마지막 남은 관리자는 삭제할 수 없습니다.' : '';
}
const actLock = (u, admins) => (isAdmin(u) && admins <= 1 ? '마지막 남은 관리자는 비활성화할 수 없습니다.' : '');
const row = (u, sets, admins) => ({
  id: u.id, serial: u.serial, name: u.name, role: u.role, admin: !!u.admin, active: !!u.active, pwTemp: !!u.pw_temp,
  createdAt: u.created_at, updatedAt: u.updated_at,
  delLock: delLock(u, sets, admins), actLock: u.active ? actLock(u, admins) : '',
  admLock: u.role === 'instructor' && isAdmin(u) && admins <= 1 ? '마지막 남은 관리자의 권한은 해제할 수 없습니다.' : ''
});
const userOf = (id) => { const u = one('SELECT * FROM users WHERE id = ?', id); if (!u) throw new HttpError(404, '없는 계정입니다'); return u; };
// 계정이 바뀌면 그 사람의 화면에 알린다 — 태블릿은 내 정보를 다시 읽고 (끊긴 계정이면 로그인 화면으로)
const notify = (id) => emit('account', { userId: id }, { user: id });
function cutOff(id) { run('DELETE FROM sessions WHERE user_id = ?', id); notify(id); dropUser(id); }

function checkFields(b, exceptId) {
  const serial = fmtSn(b.serial), name = String(b.name ?? '').trim();
  if (!snOk(serial)) throw new HttpError(400, SN_ERR);
  const dup = userBySerial(serial);
  if (dup && dup.id !== exceptId) throw new HttpError(409, '이미 등록된 군번입니다.');
  if (!name) throw new HttpError(400, '성명을 입력하세요.');
  if (name.length > NAME_MAX) throw new HttpError(400, `성명은 ${NAME_MAX}자 이내로 입력하세요.`);
  return { serial, name };
}
function create(role, serial, name, adminFlag, t) {
  const r = run('INSERT INTO users (serial, name, role, pw, admin, active, pw_temp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)',
    serial, name, role, hashPw(INIT_PW), role === 'instructor' && adminFlag ? 1 : 0, t, t);
  return Number(r.lastInsertRowid);
}

// 관리자 권한 교관이 없으면 (처음 · 예전 DB) 첫 교관에게 준다
export function ensureAdmin() {
  if (activeAdmins().length) return;
  const f = one("SELECT id FROM users WHERE role = 'instructor' AND active = 1 ORDER BY id LIMIT 1");
  if (f) run('UPDATE users SET admin = 1 WHERE id = ?', f.id);
}

admin.get('/admin/users', need('admin'), (req, res) => {
  const role = ROLES.includes(req.query.role) ? req.query.role : null;
  const sets = recordSets(), admins = activeAdmins().length;
  const rows = all(`SELECT * FROM users ${role ? 'WHERE role = ?' : ''} ORDER BY id`, ...(role ? [role] : []));
  res.json({ users: rows.map((u) => row(u, sets, admins)), initPw: INIT_PW, pwRule: PW_RULE });
});

admin.post('/admin/users', need('admin'), (req, res) => {
  const b = req.body || {};
  if (!ROLES.includes(b.role)) throw new HttpError(400, '학생 또는 교관을 고르세요');
  const { serial, name } = checkFields(b);
  const id = create(b.role, serial, name, !!b.admin, now());
  res.json({ user: row(userOf(id), recordSets(), activeAdmins().length), initPw: INIT_PW });
});

admin.put('/admin/users/:id', need('admin'), (req, res) => {
  const u = userOf(req.params.id), b = req.body || {};
  const { serial, name } = checkFields({ serial: b.serial ?? u.serial, name: b.name ?? u.name }, u.id);
  let adm = !!u.admin;
  if (u.role === 'instructor' && b.admin !== undefined) {
    if (!b.admin && lastAdmin(u)) throw new HttpError(409, '마지막 남은 관리자의 권한은 해제할 수 없습니다.');
    adm = !!b.admin;
  }
  if (serial !== u.serial || name !== u.name || adm !== !!u.admin) {
    run('UPDATE users SET serial = ?, name = ?, admin = ?, updated_at = ? WHERE id = ?', serial, name, adm ? 1 : 0, now(), u.id);
    notify(u.id);
  }
  res.json({ user: row(userOf(u.id), recordSets(), activeAdmins().length), self: u.id === req.user.id });
});

// 여러 명 한 번에: reset (비밀번호 초기화) · off (비활성화) · on (활성화) · delete. 할 수 없는 계정은 건너뛰고 이유를 돌려준다
admin.post('/admin/users/act', need('admin'), (req, res) => {
  const { ids, act } = req.body || {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000) throw new HttpError(400, '계정을 고르세요');
  if (!['reset', 'off', 'on', 'delete'].includes(act)) throw new HttpError(400, '없는 작업입니다');
  const users = ids.map((id) => one('SELECT * FROM users WHERE id = ?', Number(id))).filter(Boolean);
  const done = [], skipped = [], t = now();
  tx(() => {
    for (const u of users) {
      if (act === 'reset') { run('UPDATE users SET pw = ?, pw_temp = 1, updated_at = ? WHERE id = ?', hashPw(INIT_PW), t, u.id); done.push(u.id); continue; }
      if (act === 'on') { if (!u.active) { run('UPDATE users SET active = 1, updated_at = ? WHERE id = ?', t, u.id); done.push(u.id); } continue; }
      const admins = activeAdmins().length;
      if (act === 'off') {
        if (!u.active) continue;
        const why = actLock(u, admins); if (why) { skipped.push({ id: u.id, why }); continue; }
        run('UPDATE users SET active = 0, updated_at = ? WHERE id = ?', t, u.id);
        done.push(u.id);
        continue;
      }
      const why = delLock(u, recordSets(), admins); if (why) { skipped.push({ id: u.id, why }); continue; }
      // 과제 대상자 목록에서도 뺀다
      for (const task of all("SELECT id, targets FROM tasks WHERE targets LIKE '%' || ? || '%'", String(u.id))) {
        const tg = P(task.targets, []); if (tg.includes(u.id)) run('UPDATE tasks SET targets = ? WHERE id = ?', J(tg.filter((x) => x !== u.id)), task.id);
      }
      run('DELETE FROM sessions WHERE user_id = ?', u.id);
      run('DELETE FROM users WHERE id = ?', u.id);
      done.push(u.id);
    }
  });
  if (act === 'off' || act === 'delete') done.forEach(cutOff);
  res.json({ done: done.length, skipped, self: done.includes(req.user.id), initPw: act === 'reset' ? INIT_PW : undefined });
});

// 학생 일괄 등록: rows [{ line, serial, name }] — check: true 면 검증만 (등록 안 함). 오류 줄은 등록하지 않는다
function bulkCheck(rows) {
  const seen = new Set();
  return rows.map((r) => {
    const serial = fmtSn(r.serial), name = String(r.name ?? '').trim(), k = normSn(serial);
    const why = !snOk(serial) ? '군번 형식 오류' : !name || name.length > NAME_MAX ? '성명 오류' : userBySerial(serial) || seen.has(k) ? '군번 중복' : '';
    if (!why) seen.add(k);
    return { line: Number(r.line) || 0, serial, name, why };
  });
}
admin.post('/admin/users/bulk', need('admin'), (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows)) throw new HttpError(400, '명단이 없습니다');
  if (rows.length > BULK_MAX) throw new HttpError(400, `한 번에 ${BULK_MAX}줄까지 등록할 수 있습니다. 파일을 나눠서 올리세요.`);
  const checked = bulkCheck(rows);
  if (req.body.check) return res.json({ rows: checked });
  const t = now();
  const made = tx(() => checked.filter((r) => !r.why).map((r) => create('student', r.serial, r.name, false, t)));
  res.json({ made: made.length, rows: checked, initPw: INIT_PW });
});
