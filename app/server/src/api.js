// REST API. Students: their task, answer (steps), 도/서식 and 전투편성 versions, submission.
// Instructors: answer list (queue), one answer with grading, rubric, 학습자료 큐레이션.
import express from 'express';
import crypto from 'node:crypto';
import { db, one, all, run, tx, now, J, P } from './db.js';
import { emit } from './live.js';
import { progress, stepOutputs, computeGrade, RUBRIC_DEFAULT, STEPS, LAYERS, MAP_LAYERS, GRADES, cleanRubric, coaAddSteps, coaDeleteSteps } from '../../shared/mdmp.js';
import { normSn, pwRuleErr, PW_ERR } from '../../shared/account.js';

export const api = express.Router();
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

// ── auth: scrypt password hashes, bearer tokens
export function hashPw(pw) { const salt = crypto.randomBytes(12).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); }
function checkPw(pw, stored) { const [salt, h] = String(stored).split(':'); const x = crypto.scryptSync(String(pw), salt, 32).toString('hex'); return crypto.timingSafeEqual(Buffer.from(x), Buffer.from(h)); }
// 공통 초기 비밀번호 (등록 · 비밀번호 초기화) — 처음 로그인하면 새 비밀번호로 바꾼다. 사용자별 무작위 발급은 전달 방법이 정해지면
export const INIT_PW = process.env.MDMP_INIT_PW || 'mdmp2026';
export const userRow = (u) => u && { id: u.id, serial: u.serial, name: u.name, role: u.role, admin: isAdmin(u), pwTemp: !!u.pw_temp };
// 관리자 = 관리자 권한이 있는 사용 중인 교관 (교관 계정 하나로 태블릿 · 관리자 웹 모두 로그인)
export const isAdmin = (u) => !!u && !!u.active && u.role === 'instructor' && !!u.admin;
// 군번은 숫자만 비교 (하이픈 유무 무관)
export const userBySerial = (s) => { const d = normSn(s); return d ? one("SELECT * FROM users WHERE REPLACE(REPLACE(serial, '-', ''), ' ', '') = ?", d) : null; };
function auth(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  const s = t && one('SELECT u.*, s.limited AS s_limited FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', t);
  if (!s || !s.active) throw new HttpError(401, '로그인이 필요합니다');
  return s;
}
const ROLE_MSG = { instructor: '교관만 사용할 수 있습니다', student: '학생장교만 사용할 수 있습니다', admin: '관리자 권한이 있는 교관만 사용할 수 있습니다' };
// need(role, { limited: true }) — 초기 비밀번호 세션에서도 되는 요청 (비밀번호 변경 · 내 정보 · 로그아웃)
export const need = (role, opt = {}) => (req, _res, next) => {
  try {
    req.user = auth(req);
    if (req.user.s_limited && !opt.limited) { const e = new HttpError(403, '새 비밀번호를 정한 뒤 사용할 수 있습니다'); e.code = 'pw_temp'; throw e; }
    if (role && (role === 'admin' ? !isAdmin(req.user) : req.user.role !== role)) throw new HttpError(403, ROLE_MSG[role]);
    next();
  } catch (e) { next(e); }
};
function startSession(u, limited) {
  const token = crypto.randomBytes(24).toString('hex');
  run('INSERT INTO sessions (token, user_id, created_at, limited) VALUES (?, ?, ?, ?)', token, u.id, now(), limited ? 1 : 0);
  return token;
}

// the login page's 학생장교 / 교관 tab must match the account (403 with the account's role so the page can say which tab)
function roleCheck(u, role) {
  if (!role || role === u.role) return;
  const e = new HttpError(403, u.role === 'instructor' ? '교관 계정입니다 · 「교관」 탭에서 로그인하세요' : '학생장교 계정입니다 · 「학생장교」 탭에서 로그인하세요');
  e.role = u.role;
  throw e;
}
// 작업용 빠른 로그인 (MDMP_DEMO_LOGIN=0 이면 꺼짐): the login page shows one-tap buttons for these demo accounts
const DEMO_LOGIN = process.env.MDMP_DEMO_LOGIN !== '0';
// nothing about the person is shown before login — only the 군번 and role the radio needs
const DEMO_ACCOUNTS = ['00-00003', '00-00001', '00-11111', '00-22222'];
api.get('/public', (_req, res) => res.json({ demoLogin: DEMO_LOGIN, accounts: DEMO_LOGIN ? DEMO_ACCOUNTS.map((serial) => { const u = one('SELECT * FROM users WHERE serial = ?', serial); return u && { serial, role: u.role, admin: isAdmin(u) }; }).filter(Boolean) : [] }));
api.post('/login/demo', (req, res) => {
  const serial = String(req.body?.serial || '');
  if (!DEMO_LOGIN || !DEMO_ACCOUNTS.includes(serial)) throw new HttpError(403, '빠른 로그인을 쓸 수 없습니다');
  const u = one('SELECT * FROM users WHERE serial = ?', serial);
  if (!u) throw new HttpError(404, '계정이 없습니다');
  if (!u.active) throw new HttpError(403, '사용 중지된 계정입니다 · 관리자에게 문의하세요');
  if (req.body?.surface === 'admin' && !isAdmin(u)) throw new HttpError(403, '관리자 권한이 없는 계정입니다');
  roleCheck(u, req.body?.role);
  // 빠른 로그인은 비밀번호를 묻지 않으므로 새 비밀번호도 묻지 않는다
  res.json({ token: startSession(u, false), user: { ...userRow(u), pwTemp: false } });
});

// surface 'admin' = 관리자 웹 콘솔: 관리자 권한이 있는 교관만
api.post('/login', (req, res) => {
  const { serial, password, role, surface } = req.body || {};
  const u = userBySerial(serial);
  if (!u || !checkPw(password || '', u.pw)) throw new HttpError(401, '군번 또는 비밀번호가 올바르지 않습니다');
  if (!u.active) throw new HttpError(403, '사용 중지된 계정입니다 · 관리자에게 문의하세요');
  if (surface === 'admin' && !isAdmin(u)) throw new HttpError(403, u.role === 'student' ? '학생장교 계정은 태블릿 앱에서 로그인합니다' : '관리자 권한이 없는 계정입니다');
  roleCheck(u, role);
  res.json({ token: startSession(u, !!u.pw_temp), user: userRow(u) });
});
api.post('/logout', need(null, { limited: true }), (req, res) => { run('DELETE FROM sessions WHERE token = ?', (req.headers.authorization || '').replace(/^Bearer /, '')); res.json({ ok: true }); });
api.get('/me', need(null, { limited: true }), (req, res) => res.json({ ...userRow(req.user), pwTemp: !!req.user.s_limited }));
// 비밀번호 변경: 초기 비밀번호 세션은 현재 비밀번호를 다시 묻지 않는다 (방금 그것으로 로그인했다)
api.post('/me/password', need(null, { limited: true }), (req, res) => {
  const u = req.user, cur = String(req.body?.current ?? ''), next = String(req.body?.next ?? '');
  if (!u.s_limited && !checkPw(cur, u.pw)) throw new HttpError(400, '현재 비밀번호가 맞지 않습니다.');
  if (pwRuleErr(next)) throw new HttpError(400, PW_ERR);
  if (checkPw(next, u.pw)) throw new HttpError(400, '지금 쓰는 비밀번호와 다르게 정하세요.');
  run('UPDATE users SET pw = ?, pw_temp = 0, updated_at = ? WHERE id = ?', hashPw(next), now(), u.id);
  run('UPDATE sessions SET limited = 0 WHERE user_id = ?', u.id);
  res.json({ ...userRow(one('SELECT * FROM users WHERE id = ?', u.id)), pwTemp: false });
});

// ── shapes
const needOf = (c) => ({ outputs: null, // 요구 산출물은 모두 (고르는 기능 없앰 — 교관 2026-11-01 「없애」 · 옛 과제의 config.outputs 는 무시)
  layers: Array.isArray(c.layers) ? c.layers.map((x) => x !== false) : null });
// full = instructor view: adds 교관 전용 메모 · 출제 설정 · 답안지 정보 (never sent to students)
export const taskRow = (t, full = false) => t && ({
  id: t.id, code: t.code, title: t.title, type: t.type, school: t.school, unit: t.unit, minutes: t.minutes,
  scenario: t.scenario, hqOrderNo: t.hq_order_no, area: t.area, hqOrder: t.hq_order, enemyInfo: t.enemy_info, currentEval: t.current_eval,
  rubric: P(t.rubric, RUBRIC_DEFAULT[t.type]), openAt: t.open_at,
  status: t.status, closeAt: t.close_at, targets: P(t.targets, []), release: P(t.release, {}), releasedAt: t.released_at,
  hq: t.hq_meta ? { ...P(t.hq_meta, {}), show: P(t.hq_show, []) } : null,
  brief: P(t.brief, {}),
  // 요구 산출물 · 요구 도/서식 (what the steps count) — the one part of the 출제 설정 students get
  need: needOf(P(t.config, {})),
  ...(full ? { key: t.key_meta ? P(t.key_meta, {}) : null, note: t.inst_note || '', config: P(t.config, {}) } : {})
});
// time-driven status: 공개 예정 → 진행 중 at open_at, 진행 중 → 마감 at close_at
export function syncStatus(t) {
  if (!t) return t;
  const n = now();
  let st = t.status;
  if (st === 'scheduled' && t.open_at && t.open_at <= n) st = 'open';
  if (st === 'open' && t.close_at && t.close_at <= n) st = 'closed';
  if (st !== t.status) { run('UPDATE tasks SET status = ? WHERE id = ?', st, t.id); t.status = st; emit('task', { taskId: t.id, status: st }); }
  return t;
}
export const STUDENT_VISIBLE = ['scheduled', 'open', 'closed', 'released'];
const forStudent = (t, uid) => STUDENT_VISIBLE.includes(t.status) && (P(t.targets, []).length === 0 || P(t.targets, []).includes(uid));
const overlayRow = (o) => ({ id: o.id, layer: o.layer, coa: o.coa, version: o.version, name: o.name, format: o.format || 'svg', strokes: P(o.strokes, []), shapes: P(o.shapes, []), layers: P(o.layers, []), auto: !!o.auto, createdAt: o.created_at });
const orgRow = (o) => ({ id: o.id, coa: o.coa, version: o.version, units: P(o.units, []), auto: !!o.auto, createdAt: o.created_at });
export const overlaysOf = (sid) => all('SELECT * FROM overlays WHERE submission_id = ? ORDER BY layer, coa, version', sid).map(overlayRow);
export const orgsOf = (sid) => all('SELECT * FROM orgs WHERE submission_id = ? ORDER BY coa, version', sid).map(orgRow);
const minutesOf = (s) => s.submitted_at ? Math.round((Date.parse(s.submitted_at) - Date.parse(s.started_at)) / 60000) : null;
function subRow(s, opts = {}) {
  const steps = P(s.steps, {});
  const ov = overlaysOf(s.id), og = orgsOf(s.id);
  const stu = one('SELECT id, serial, name FROM users WHERE id = ?', s.student_id);
  const req = needOf(P(one('SELECT config FROM tasks WHERE id = ?', s.task_id)?.config, {}));
  return {
    id: s.id, taskId: s.task_id, code: s.code, status: s.status, steps, stepTimes: P(s.step_times, {}), history: opts.history ? P(s.history, []) : undefined,
    startedAt: s.started_at, updatedAt: s.updated_at, submittedAt: s.submitted_at, minutes: minutesOf(s),
    progress: progress(steps, ov, og, req), outputs: stepOutputs(steps, ov, og, req),
    overlays: opts.full ? ov : undefined, orgs: opts.full ? og : undefined,
    student: opts.blind ? null : stu
  };
}
export const taskOf = (id) => { const t = syncStatus(one('SELECT * FROM tasks WHERE id = ?', id)); if (!t) throw new HttpError(404, '과제가 없습니다'); return t; };
function ownSub(req) {
  const s = one('SELECT * FROM submissions WHERE id = ?', req.params.id);
  if (!s) throw new HttpError(404, '답안이 없습니다');
  if (req.user.role === 'student' && (s.student_id !== req.user.id || s.is_key)) throw new HttpError(403, '본인 답안만 볼 수 있습니다');
  return s;
}
// writing: a student their own answer · an instructor only a task's 답안지 (editable until the results are released)
const writable = (req) => {
  const s = ownSub(req);
  if (req.user.role === 'instructor') {
    if (!s.is_key) throw new HttpError(403, '학생 답안은 고칠 수 없습니다');
    if (taskOf(s.task_id).status === 'released') throw new HttpError(409, '결과가 공개된 과제의 답안지는 바꿀 수 없습니다');
    return s;
  }
  editable(s);
  return s;
};
const editable = (s) => {
  if (s.status === 'submitted') throw new HttpError(409, '제출한 답안은 고칠 수 없습니다');
  const t = taskOf(s.task_id);
  if (t.status !== 'open') throw new HttpError(409, t.status === 'scheduled' ? '아직 공개되지 않은 과제입니다' : '작성 기간이 끝난 과제입니다');
};

// ── tasks
api.get('/tasks', need(), (req, res) => {
  let rows = all('SELECT * FROM tasks ORDER BY id').map(syncStatus);
  if (req.user.role === 'student') rows = rows.filter((t) => forStudent(t, req.user.id));
  rows = rows.map((t) => taskRow(t, req.user.role === 'instructor'));
  for (const t of rows) if (req.user.role === 'student') { t.questions = one("SELECT COUNT(*) total, SUM(answer IS NOT NULL) answered FROM questions WHERE task_id = ? AND student_id = ?", t.id, req.user.id); t.questions.answered = t.questions.answered || 0; }
  if (req.user.role === 'student') {
    for (const t of rows) {
      // 출제 교관 · 공개된 결과의 등급 (내 과제 카드)
      t.instructor = one('SELECT u.name FROM tasks t JOIN users u ON u.id = t.created_by WHERE t.id = ?', t.id)?.name || one("SELECT name FROM users WHERE role = 'instructor' ORDER BY id")?.name || null;
      const s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id); t.mine = s ? (() => { const r = subRow(s, { full: true }); return { id: s.id, code: s.code, status: s.status, progress: r.progress, startedAt: s.started_at, submittedAt: s.submitted_at, updatedAt: s.updated_at, kinds: [...new Set([...r.overlays.map((o) => o.layer), ...(r.orgs.length ? ['org'] : [])])] }; })() : null;
      if (t.status === 'released' && t.mine?.status === 'submitted' && t.release?.items?.grade) { const g = gradeOf(t.mine.id); if (g && g.done) { const r = computeGrade(P(g.scores, {}), P(g.tags, []), (t.rubric || RUBRIC_DEFAULT[t.type]).areas); t.grade = { total: r.total, grade: r.grade, pass: r.pass }; } }
    }
  } else {
    for (const t of rows) { t.counts = queueCounts(t.id); t.questions = one("SELECT COUNT(*) total, SUM(answer IS NULL) open FROM questions WHERE task_id = ?", t.id); t.questions.open = t.questions.open || 0; }
  }
  res.json(rows);
});
api.get('/tasks/:id', need(), (req, res) => {
  const t = taskOf(req.params.id);
  if (req.user.role === 'student' && !forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  res.json(taskRow(t, req.user.role === 'instructor'));
});

// student: my answer for a task (created on first open — 작성 시작)
api.get('/tasks/:id/mine', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id);
  if (!s && t.status === 'scheduled') throw new HttpError(403, '아직 공개되지 않은 과제입니다');
  if (!s && t.status !== 'open') throw new HttpError(409, '작성 기간이 끝나 답안을 새로 만들 수 없습니다');
  if (!s) {
    const n = (one('SELECT COUNT(*) n FROM submissions WHERE task_id = ? AND is_key = 0', t.id).n || 0) + 1;
    const code = (t.type === 'def' ? 'D-' : 'A-') + String(n).padStart(3, '0');
    run('INSERT INTO submissions (task_id, student_id, code, started_at, updated_at) VALUES (?, ?, ?, ?, ?)', t.id, req.user.id, code, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id);
  }
  res.json({ task: taskRow(t), submission: subRow(s, { full: true }) });
});
// instructor: the task's 답안지 in the student answer form (created on first open) — the AI compares answers with it
api.get('/tasks/:id/keysub', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  if (!s) {
    run("INSERT INTO submissions (task_id, student_id, code, started_at, updated_at, is_key) VALUES (?, ?, '답안지', ?, ?, 1)", t.id, req.user.id, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  }
  // 모범답안은 방책 하나 (승인 방책 = 1) — 학생처럼 방책 셋을 쓰지 않는다 (교관 2026-11-01 「방책 1·2·3 을 다 써야 하나」).
  // 방책 목록을 아직 정하지 않은 답안지만 (이미 여러 방책을 쓴 답안지는 그대로)
  const st = P(s.steps, {});
  if (!Array.isArray(st.coa?.coas) || !st.coa.coas.length) {
    run('UPDATE submissions SET steps = ? WHERE id = ?', J({ ...st, coa: { ...(st.coa || {}), coas: ['1'] }, dec: { ...(st.dec || {}), approved: st.dec?.approved || '1' } }), s.id);
    s = one('SELECT * FROM submissions WHERE id = ?', s.id);
  }
  res.json({ task: taskRow(t, true), submission: subRow(s, { full: true }) });
});

// student: save one step's inputs (merged); minutes adds to that step's time log; history keeps a light edit log
api.put('/submissions/:id/steps', need(), (req, res) => {
  const s = writable(req);
  const { key, data, minutes } = req.body || {};
  if (!['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].includes(key)) throw new HttpError(400, '알 수 없는 단계입니다');
  // 7단계는 작전명령서 문서 (부록 투명도 그림 포함) 를 담는다 — 한도를 넉넉히 (교관 2026-10-30 7단계 = 작전명령서 편집기)
  if (!data || typeof data !== 'object' || JSON.stringify(data).length > (key === 'ord' ? 3000000 : 300000)) throw new HttpError(400, '입력이 올바르지 않습니다');
  const steps = P(s.steps, {});
  steps[key] = Object.assign({}, steps[key] || {}, data);
  const times = P(s.step_times, {});
  if (minutes) times[key] = (times[key] || 0) + Math.min(5, Number(minutes) || 0);
  const hist = P(s.history, []);
  hist.push({ at: now(), key, fields: Object.keys(data).slice(0, 8) });
  run('UPDATE submissions SET steps = ?, step_times = ?, history = ?, updated_at = ? WHERE id = ?', J(steps), J(times), J(hist.slice(-2000)), now(), s.id);
  const row = subRow(one('SELECT * FROM submissions WHERE id = ?', s.id));
  res.json({ ok: true, updatedAt: row.updatedAt, progress: row.progress, outputs: row.outputs });
});

// 방책 삭제 + 뒤 번호 당기기 (교관 2026-10-30 「2번을 지웠다고 1 다음에 3이 오는 게 이상」): 번호가 데이터 키라서 steps 의 방책 키 ·
//   도/서식 (overlays) · 전투편성 (orgs) 의 coa 를 한 트랜잭션으로 옮긴다. 지운 방책의 도/서식 · 전투편성은 지운다 (번호가 당겨지니 보관함에 남길 수 없다).
// 방책 추가: 그 번호에 남은 것 (예전에 지운 방책의 도/서식 · 전투편성 · 입력) 을 비우고 새로 — 교관 2026-10-30 「왜 새거가 없지」
api.post('/submissions/:id/coa/add', need(), (req, res) => {
  const s = writable(req);
  const n = String(req.body?.coa || '');
  if (!/^[1-9]$/.test(n)) throw new HttpError(400, '방책 번호가 올바르지 않습니다');
  const steps = P(s.steps, {});
  const opId = String(req.body?.opId || '').slice(0, 64); // 단말 전송 대기열: 응답을 못 받아 다시 보낸 작업은 두 번 하지 않는다
  if (opId && P(s.history, []).some((h) => h.op === opId)) return res.json({ ok: true, coas: Array.isArray(steps.coa?.coas) ? steps.coa.coas : [], repeated: true });
  const c = steps.coa || {};
  const coas = Array.isArray(c.coas) && c.coas.length ? c.coas.map(String) : ['1', '2', '3'];
  if (coas.includes(n)) throw new HttpError(409, '이미 있는 방책입니다');
  if (coas.length >= 5) throw new HttpError(409, '방책은 최대 5개입니다');
  coaAddSteps(steps, n);
  tx(() => {
    run('DELETE FROM overlays WHERE submission_id = ? AND coa = ?', s.id, n);
    run('DELETE FROM orgs WHERE submission_id = ? AND coa = ?', s.id, n);
    // 새 방책의 전투편성은 첫 방책 편성을 복사해 시작 (같은 부대를 달리 배치하는 일이 많다 — 교관 2026-10-30 ㅇㅇ)
    const src = coas.slice().sort((a, b) => Number(a) - Number(b))[0];
    const o = src ? one('SELECT * FROM orgs WHERE submission_id = ? AND coa = ? ORDER BY version DESC, id DESC LIMIT 1', s.id, src) : null;
    if (o) run('INSERT INTO orgs (submission_id, coa, version, units, auto, created_at) VALUES (?, ?, ?, ?, ?, ?)', s.id, n, 1, o.units, 1, now());
    const hist = P(s.history, []); hist.push({ at: now(), key: 'coa', fields: ['add:' + n], ...(opId ? { op: opId } : {}) });
    run('UPDATE submissions SET steps = ?, history = ?, updated_at = ? WHERE id = ?', J(steps), J(hist.slice(-2000)), now(), s.id);
  });
  res.json({ ok: true, coas: steps.coa.coas });
});

api.post('/submissions/:id/coa/delete', need(), (req, res) => {
  const s = writable(req);
  const n = String(req.body?.coa || '');
  if (!/^[1-9]$/.test(n)) throw new HttpError(400, '방책 번호가 올바르지 않습니다');
  const steps = P(s.steps, {});
  const opId = String(req.body?.opId || '').slice(0, 64); // 단말 전송 대기열: 응답을 못 받아 다시 보낸 작업은 두 번 하지 않는다
  if (opId && P(s.history, []).some((h) => h.op === opId)) return res.json({ ok: true, coas: Array.isArray(steps.coa?.coas) ? steps.coa.coas : [], repeated: true });
  const c = steps.coa || {};
  const coas = Array.isArray(c.coas) && c.coas.length ? c.coas.map(String) : ['1', '2', '3'];
  if (!coas.includes(n)) throw new HttpError(404, '없는 방책입니다');
  if (coas.length <= 2) throw new HttpError(409, '방책은 둘 이상 남겨야 합니다');
  coaDeleteSteps(steps, n);
  tx(() => {
    run('DELETE FROM overlays WHERE submission_id = ? AND coa = ?', s.id, n);
    run('DELETE FROM orgs WHERE submission_id = ? AND coa = ?', s.id, n);
    for (let x = Number(n) + 1; x <= 9; x++) {
      run('UPDATE overlays SET coa = ? WHERE submission_id = ? AND coa = ?', String(x - 1), s.id, String(x));
      run('UPDATE orgs SET coa = ? WHERE submission_id = ? AND coa = ?', String(x - 1), s.id, String(x));
    }
    const hist = P(s.history, []); hist.push({ at: now(), key: 'coa', fields: ['delete:' + n], ...(opId ? { op: opId } : {}) });
    run('UPDATE submissions SET steps = ?, history = ?, updated_at = ? WHERE id = ?', J(steps), J(hist.slice(-2000)), now(), s.id);
  });
  res.json({ ok: true, coas: steps.coa.coas });
});

// 도/서식: list, save a new version
api.get('/submissions/:id/overlays', need(), (req, res) => { const s = ownSub(req); res.json(overlaysOf(s.id)); });
//   geo: { layer, coa, name, format:'geo', shapes, layers, auto } — auto (자동 저장) rewrites the current auto version in place;
//   a manual save fixes it as a version (the next edit starts a new one)
export function checkGeo(shapes, layers) {
  const pt = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  if (!Array.isArray(shapes) || shapes.length > 5000 || !Array.isArray(layers) || layers.length > 200) throw new HttpError(400, '도식이 올바르지 않습니다');
  for (const x of shapes) if (!x || typeof x.id !== 'string' || typeof x.type !== 'string' || !Array.isArray(x.points) || !x.points.every(pt)) throw new HttpError(400, '도식 좌표가 올바르지 않습니다');
  if (JSON.stringify(shapes).length > 2000000) throw new HttpError(400, '도식이 너무 큽니다');
}
api.post('/submissions/:id/overlays', need(), (req, res) => {
  const s = writable(req);
  const { layer, coa = 'common', name = '', strokes = [], format = 'svg', shapes = [], layers = [], auto = false } = req.body || {};
  if (!MAP_LAYERS.includes(layer)) throw new HttpError(400, '도/서식 유형이 올바르지 않습니다');
  if (layer === 'enemy') throw new HttpError(403, '적 상황은 교관이 제공합니다');
  if (!/^(common|[1-9])$/.test(String(coa))) throw new HttpError(400, '연결 방책이 올바르지 않습니다');
  const geo = format === 'geo';
  if (geo) checkGeo(shapes, layers);
  else if (!Array.isArray(strokes) || JSON.stringify(strokes).length > 2000000) throw new HttpError(400, '도식이 올바르지 않습니다');
  const nm = String(name).slice(0, 80);
  const last = one('SELECT * FROM overlays WHERE submission_id = ? AND layer = ? AND coa = ? ORDER BY version DESC, id DESC LIMIT 1', s.id, layer, String(coa));
  let id;
  if (geo && last && last.auto) {
    // the open 자동 저장 version: keep it current; a manual save fixes it
    run('UPDATE overlays SET name = ?, format = ?, shapes = ?, layers = ?, auto = ?, created_at = ? WHERE id = ?', nm, 'geo', J(shapes), J(layers), auto ? 1 : 0, now(), last.id);
    id = last.id;
  } else {
    const v = (last?.version || 0) + 1;
    id = run('INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, auto, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', s.id, layer, String(coa), v, nm, J(geo ? [] : strokes), geo ? 'geo' : 'svg', geo ? J(shapes) : null, geo ? J(layers) : null, auto ? 1 : 0, now()).lastInsertRowid;
  }
  run('UPDATE submissions SET updated_at = ? WHERE id = ?', now(), s.id);
  res.json(overlayRow(one('SELECT * FROM overlays WHERE id = ?', id)));
});
// 내 계정이 그린 도/서식 전부 — 편집기 「가져오기」 후보: 과제 · 방책 · 유형마다 최신 geo 버전 (도형이 있는 것만), 최근 것부터.
//   그린 것은 따로 보관함에 넣지 않아도 모두 후보다 (교관 2026-10-29 「기존에 사용했던 거는 자동 저장하면 되는 거 아냐 · 미리 보고 적용」)
api.get('/me/overlays', need(), (req, res) => {
  const rows = all(`SELECT o.*, s.task_id, t.code AS task_code, t.title AS task_title, t.type AS task_type FROM overlays o
    JOIN submissions s ON s.id = o.submission_id JOIN tasks t ON t.id = s.task_id
    WHERE s.student_id = ? AND o.format = 'geo' ORDER BY o.version DESC, o.id DESC`, req.user.id);
  const seen = new Set(), out = [];
  for (const o of rows) {
    const k = `${o.submission_id}:${o.layer}:${o.coa}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const r = overlayRow(o);
    if (!r.shapes.length) continue;
    out.push({ ...r, submissionId: o.submission_id, taskId: o.task_id, taskCode: o.task_code, taskTitle: o.task_title, taskType: o.task_type });
  }
  out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  res.json(out);
});
// 전투편성: list, save a new version — auto (자동 저장) rewrites the current auto version in place; a fixing save (auto:false) closes it
api.get('/submissions/:id/orgs', need(), (req, res) => { const s = ownSub(req); res.json(orgsOf(s.id)); });
api.post('/submissions/:id/orgs', need(), (req, res) => {
  const s = writable(req);
  const { coa = '1', units = [], auto = false } = req.body || {};
  if (!/^(common|[1-9])$/.test(String(coa))) throw new HttpError(400, '연결 방책이 올바르지 않습니다');
  if (!Array.isArray(units) || JSON.stringify(units).length > 500000) throw new HttpError(400, '편성이 올바르지 않습니다');
  const last = one('SELECT * FROM orgs WHERE submission_id = ? AND coa = ? ORDER BY version DESC, id DESC LIMIT 1', s.id, String(coa));
  let id;
  if (last && last.auto) {
    run('UPDATE orgs SET units = ?, auto = ?, created_at = ? WHERE id = ?', J(units), auto ? 1 : 0, now(), last.id);
    id = last.id;
  } else {
    const v = (last?.version || 0) + 1;
    id = run('INSERT INTO orgs (submission_id, coa, version, units, auto, created_at) VALUES (?, ?, ?, ?, ?, ?)', s.id, String(coa), v, J(units), auto ? 1 : 0, now()).lastInsertRowid;
  }
  run('UPDATE submissions SET updated_at = ? WHERE id = ?', now(), s.id);
  res.json(orgRow(one('SELECT * FROM orgs WHERE id = ?', id)));
});
// 교관에게 제출 — fixes the version
api.post('/submissions/:id/submit', need('student'), (req, res) => {
  const s = ownSub(req); editable(s);
  run("UPDATE submissions SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?", now(), now(), s.id);
  run("INSERT OR IGNORE INTO ai_jobs (submission_id, state, created_at, updated_at) VALUES (?, 'queued', ?, ?)", s.id, now(), now()); // 자동 AI 채점 (flow.js)
  emit('submitted', { taskId: s.task_id, submissionId: s.id, code: s.code }, 'instructor');
  res.json(subRow(one('SELECT * FROM submissions WHERE id = ?', s.id), { full: true }));
});

// ── instructor: queue
export const gradeOf = (sid, kind = 'first') => one('SELECT * FROM grades WHERE submission_id = ? AND kind = ?', sid, kind);
// ai = the AI 비교 result (flow.js POST /submissions/:id/compare) — instructor screens only; students get their results through flow.js's own picked fields
export const gradeRow = (g) => g && ({ id: g.id, kind: g.kind, graderId: g.grader_id, scores: P(g.scores, {}), common: P(g.common, {}), tags: P(g.tags, []), comment: g.comment, annotations: P(g.annotations, {}), candidate: !!g.candidate, secondReq: !!g.second_req, done: !!g.done, updatedAt: g.updated_at, ai: P(g.ai, null) });
function statusOf(s) {
  if (s.status !== 'submitted') return '작성 중';
  const g = gradeOf(s.id), g2 = gradeOf(s.id, 'second');
  // AI 채점 결과만 있는 줄은 아직 교관이 손대지 않은 답안이다
  if (!g || (!g.done && !g.comment && !Object.keys(P(g.scores, {})).length && !P(g.tags, []).length)) return '미채점';
  if (g.second_req && !(g2 && g2.done)) return '2차 필요';
  return g.done ? '완료' : '채점 중';
}
function queueCounts(taskId) {
  const subs = all('SELECT * FROM submissions WHERE task_id = ? AND is_key = 0', taskId);
  const st = subs.map(statusOf);
  // the task's 대상 학생 (none chosen = every student)
  const targets = P(one('SELECT targets FROM tasks WHERE id = ?', taskId)?.targets, []);
  const total = targets.length || one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND active = 1").n;
  return { submitted: subs.filter((s) => s.status === 'submitted').length, total, done: st.filter((x) => x === '완료').length, grading: st.filter((x) => x === '채점 중').length, second: st.filter((x) => x === '2차 필요').length, ungraded: st.filter((x) => x === '미채점').length };
}
api.get('/tasks/:id/queue', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const rows = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY submitted_at, id", t.id).map((s) => {
    const r = subRow(s);
    const g = gradeOf(s.id);
    const gr = g ? computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas) : null;
    const weak = r.progress.filter((p) => p.have < p.req);
    return { ...r, outputs: undefined, status: statusOf(s), score: g && g.done ? gr.total : null, grade: g && g.done ? gr.grade + (gr.capped ? '(상한)' : '') : null, candidate: !!(g && g.candidate), secondReq: !!(g && g.second_req), weak: weak.map((p) => `${p.n}단계 ${p.name} ${p.req - p.have}종 미작성`) };
  });
  res.json({ task: taskRow(t, true), counts: queueCounts(t.id), rows });
});
// instructor: one answer in full + its grades
api.get('/submissions/:id', need(), (req, res) => {
  const s = ownSub(req);
  if (req.user.role === 'student') return res.json(subRow(s, { full: true }));
  const t = taskOf(s.task_id);
  const ids = all("SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY submitted_at, id", t.id).map((x) => x.id);
  res.json({ task: taskRow(t, req.user.role === 'instructor'), submission: { ...subRow(s, { full: true, history: true }), statusLabel: statusOf(s) }, grade: gradeRow(gradeOf(s.id)), second: gradeRow(gradeOf(s.id, 'second')), aiJob: one('SELECT state, tries, error, next_at AS nextAt, updated_at AS updatedAt FROM ai_jobs WHERE submission_id = ?', s.id) || null, position: { index: ids.indexOf(s.id), total: ids.length, prev: ids[(ids.indexOf(s.id) - 1 + ids.length) % ids.length] ?? null, next: ids[(ids.indexOf(s.id) + 1) % ids.length] ?? null } });
});
api.put('/submissions/:id/grade', need('instructor'), (req, res) => {
  const s = ownSub(req);
  if (s.status !== 'submitted') throw new HttpError(409, '제출된 답안만 채점합니다');
  const t = taskOf(s.task_id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const b = req.body || {};
  const kind = b.kind === 'second' ? 'second' : 'first';
  const cur = gradeOf(s.id, kind);
  const scores = b.scores ?? P(cur?.scores, {});
  for (const [k, v] of Object.entries(scores)) if (!(Number(k) >= 0 && Number(k) < rubric.areas.length) || !(v === null || (Number.isInteger(v) && v >= 0 && v < GRADES.length))) throw new HttpError(400, '등급이 올바르지 않습니다');
  const tags = (b.tags ?? P(cur?.tags, [])).filter((x) => rubric.fatal.includes(x));
  const row = [J(scores), J(b.common ?? P(cur?.common, {})), J(tags), String(b.comment ?? cur?.comment ?? '').slice(0, 5000), J(b.annotations ?? P(cur?.annotations, {})), (b.candidate ?? !!cur?.candidate) ? 1 : 0, (b.secondReq ?? !!cur?.second_req) ? 1 : 0, (b.done ?? !!cur?.done) ? 1 : 0, now()];
  if (cur) run('UPDATE grades SET scores = ?, common = ?, tags = ?, comment = ?, annotations = ?, candidate = ?, second_req = ?, done = ?, updated_at = ?, grader_id = ? WHERE id = ?', ...row, req.user.id, cur.id);
  else run('INSERT INTO grades (scores, common, tags, comment, annotations, candidate, second_req, done, updated_at, grader_id, submission_id, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...row, req.user.id, s.id, kind);
  const g = gradeOf(s.id, kind);
  emit('graded', { taskId: s.task_id, submissionId: s.id, code: s.code, done: !!g.done }, 'instructor');
  res.json({ grade: gradeRow(g), result: computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas), statusLabel: statusOf(s) });
});
// rubric (과제 출제 › 채점 기준 · 답안 목록 › 루브릭 편집): 과제의 루브릭 (템플릿에서 복사한 것 · 이 과제에서 고친 것)
api.put('/tasks/:id/rubric', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const { rubric, error } = cleanRubric(req.body || {});
  if (error) throw new HttpError(400, error);
  run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rubric), t.id);
  emit('task', { taskId: t.id, status: t.status }, 'instructor');
  res.json(rubric);
});
// ── 루브릭 관리 (교관 메인 › 루브릭 관리): 공격 · 방어 템플릿. 처음엔 기본 루브릭 둘 (RUBRIC_DEFAULT)
if (!one('SELECT id FROM rubric_templates LIMIT 1')) for (const type of ['atk', 'def']) run('INSERT INTO rubric_templates (type, name, rubric, updated_at) VALUES (?, ?, ?, ?)', type, `기본 루브릭 · ${type === 'def' ? '방어' : '공격'}`, J(RUBRIC_DEFAULT[type]), now());
const tplRow = (r) => ({ id: r.id, type: r.type, name: r.name, rubric: P(r.rubric, RUBRIC_DEFAULT[r.type]), updatedAt: r.updated_at });
const tplOf = (id) => { const r = one('SELECT * FROM rubric_templates WHERE id = ?', id); if (!r) throw new HttpError(404, '없는 루브릭입니다'); return r; };
// 새 과제 · 유형을 바꾼 과제가 받는 루브릭 = 그 유형의 첫 템플릿 (없으면 기본)
export const defaultRubric = (type) => { const r = one('SELECT * FROM rubric_templates WHERE type = ? ORDER BY id LIMIT 1', type); return r ? { ...P(r.rubric, RUBRIC_DEFAULT[type]), from: { id: r.id, name: r.name } } : RUBRIC_DEFAULT[type]; };
api.get('/rubrics', need('instructor'), (_req, res) => res.json(all('SELECT * FROM rubric_templates ORDER BY type, id').map(tplRow)));
api.post('/rubrics', need('instructor'), (req, res) => {
  const b = req.body || {};
  const type = b.type === 'def' ? 'def' : 'atk';
  const { rubric, error } = cleanRubric(b.rubric || RUBRIC_DEFAULT[type]);
  if (error) throw new HttpError(400, error);
  const name = String(b.name || '').trim().slice(0, 60) || '새 루브릭';
  const r = run('INSERT INTO rubric_templates (type, name, rubric, created_by, updated_at) VALUES (?, ?, ?, ?, ?)', type, name, J({ ...rubric, from: undefined }), req.user.id, now());
  res.json(tplRow(tplOf(r.lastInsertRowid)));
});
api.put('/rubrics/:id', need('instructor'), (req, res) => {
  const r0 = tplOf(req.params.id);
  const b = req.body || {};
  const name = b.name !== undefined ? String(b.name).trim().slice(0, 60) : r0.name;
  if (!name) throw new HttpError(400, '루브릭 이름을 입력하세요');
  let rubric = P(r0.rubric, RUBRIC_DEFAULT[r0.type]);
  if (b.rubric !== undefined) { const c = cleanRubric(b.rubric); if (c.error) throw new HttpError(400, c.error); rubric = { ...c.rubric, from: undefined }; }
  run('UPDATE rubric_templates SET name = ?, rubric = ?, updated_at = ? WHERE id = ?', name, J(rubric), now(), r0.id);
  res.json(tplRow(tplOf(r0.id)));
});
api.delete('/rubrics/:id', need('instructor'), (req, res) => {
  const r0 = tplOf(req.params.id);
  if (one('SELECT COUNT(*) AS n FROM rubric_templates WHERE type = ?', r0.type).n <= 1) throw new HttpError(409, `${r0.type === 'def' ? '방어' : '공격'} 루브릭이 하나뿐이라 지울 수 없습니다`);
  run('DELETE FROM rubric_templates WHERE id = ?', r0.id);
  res.json({ ok: true });
});
// 학습자료 큐레이션 (per task): candidates from grades + saved curation data
api.get('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const subs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id);
  const candidates = subs.map((s) => ({ s, g: gradeOf(s.id) })).filter(({ g }) => g && g.done).map(({ s, g }) => {
    const r = computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas);
    return { id: s.id, code: s.code, score: r.total, grade: r.grade, scores: P(g.scores, {}), tags: P(g.tags, []), comment: g.comment, candidate: !!g.candidate, overlays: overlaysOf(s.id), annotations: P(g.annotations, {}) };
  }).sort((a, b) => b.score - a.score);
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  res.json({ task: taskRow(t, true), candidates, data: P(L?.data, {}), registeredAt: L?.registered_at || null });
});
api.put('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const data = req.body?.data;
  if (!data || typeof data !== 'object' || JSON.stringify(data).length > 200000) throw new HttpError(400, '학습자료 정보가 올바르지 않습니다');
  const reg = req.body?.register ? now() : null;
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  if (L) run('UPDATE learn SET data = ?, updated_at = ?, registered_by = COALESCE(?, registered_by), registered_at = COALESCE(?, registered_at) WHERE task_id = ?', J(data), now(), reg ? req.user.id : null, reg, t.id);
  else run('INSERT INTO learn (task_id, data, updated_at, registered_by, registered_at) VALUES (?, ?, ?, ?, ?)', t.id, J(data), now(), reg ? req.user.id : null, reg);
  if (reg) emit('learn', { taskId: t.id });
  res.json({ ok: true, registeredAt: one('SELECT registered_at r FROM learn WHERE task_id = ?', t.id).r });
});

export { STEPS, LAYERS };
