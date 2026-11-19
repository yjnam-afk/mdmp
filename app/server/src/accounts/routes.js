// 태블릿 로그인 API: 로그인 · 빠른 로그인 (개발용) · 로그아웃 · 내 정보 · 비밀번호 설정
import express from 'express';
import { one, all, run } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { logLogin, lockGate, loginFail, startSession, tokenOf } from './policy.js';
import { checkPwAsync, changePassword } from './password.js';
import { userBySerial } from './users.js';
import { need } from './session.js';

export const accounts = express.Router();
const userRow = (u) => u && { id: u.id, serial: u.serial, name: u.name, role: u.role, pwTemp: !!u.pw_temp };

// the login page's 학생장교 / 교관 tab must match the account (403 with the account's role so the page can say which tab)
function roleCheck(u, role) {
  if (!role || role === u.role) return;
  const e = new HttpError(403, u.role === 'instructor' ? '교관 계정입니다 · 「교관」 탭에서 로그인하세요' : '학생장교 계정입니다 · 「학생장교」 탭에서 로그인하세요');
  e.role = u.role;
  throw e;
}
// 작업용 빠른 로그인 — 기본 꺼짐 (로그인 정책 2026-11-11): 개발 서버만 MDMP_DEMO_LOGIN=1 · the login page shows one-tap buttons for these demo accounts
const DEMO_LOGIN = process.env.MDMP_DEMO_LOGIN === '1';
// nothing about the person is shown before login — only the 아이디 and role the radio needs
const DEMO_ACCOUNTS = ['stu03', 'stu01', 'inst01', 'inst02'];
accounts.get('/public', (_req, res) => res.json({ demoLogin: DEMO_LOGIN, accounts: DEMO_LOGIN ? DEMO_ACCOUNTS.map((serial) => { const u = one('SELECT role FROM users WHERE serial = ?', serial); return u && { serial, role: u.role }; }).filter(Boolean) : [] }));
accounts.post('/login/demo', (req, res) => {
  const serial = String(req.body?.serial || '');
  if (!DEMO_LOGIN || !DEMO_ACCOUNTS.includes(serial)) throw new HttpError(403, '빠른 로그인을 쓸 수 없습니다');
  const u = one('SELECT * FROM users WHERE serial = ?', serial);
  if (!u) throw new HttpError(404, '계정이 없습니다');
  if (!u.active) throw new HttpError(403, '사용 중지된 계정입니다. 교관에게 문의하세요');
  roleCheck(u, req.body?.role);
  const token = startSession(req, u, 'app');
  res.json({ token, user: userRow(u) });
});

// 로그인 — 잠긴 계정은 비밀번호가 맞아도 막는다 · 틀리면 횟수 (5번이면 10분 잠김) · 성공 · 실패 · 잠김은 접속 기록에
accounts.post('/login', asyncRoute(async (req, res) => {
  const { serial, password, role } = req.body || {};
  const u = userBySerial(serial);
  const locked = lockGate(u);
  if (locked) { logLogin(req, { user: u, serial, surface: 'app', result: 'locked', reason: '잠긴 계정' }); throw new HttpError(423, locked); }
  if (!u || !(await checkPwAsync(password || '', u.pw))) {
    const more = loginFail(u);
    logLogin(req, { user: u, serial, surface: 'app', result: more.startsWith('비밀번호를') ? 'locked' : 'fail', reason: u ? '비밀번호 틀림' : '없는 아이디' });
    throw new HttpError(more.startsWith('비밀번호를') ? 423 : 401, more.startsWith('비밀번호를') ? more : '아이디 또는 비밀번호가 올바르지 않습니다' + more);
  }
  if (!u.active) { logLogin(req, { user: u, surface: 'app', result: 'fail', reason: '사용 중지된 계정' }); throw new HttpError(403, '사용 중지된 계정입니다. 교관에게 문의하세요'); }
  roleCheck(u, role);
  const token = startSession(req, u, 'app');
  res.json({ token, user: userRow(u) });
}));
accounts.post('/logout', need(), (req, res) => { run('DELETE FROM sessions WHERE token = ?', tokenOf(req)); logLogin(req, { user: req.user, surface: 'app', result: 'logout' }); res.json({ ok: true }); });
accounts.get('/me', need(), (req, res) => res.json(userRow(req.user)));
// 내 정보 (이름 메뉴 「내 정보」 — 사용자 2026-11-19 「학생이고 교관이고간에 내 정보를 보는 곳이 없네」): 보기만 · 반 (학생 = 소속 반 · 교관 = 담당 반) ·
//   이름 · 아이디 · 반은 관리자 콘솔에서만 바꾼다. 비밀번호는 POST /password (현재 비밀번호 확인 · 다른 기기 로그아웃)
accounts.get('/me/info', need(), (req, res) => {
  const u = req.user;
  const classes = u.role === 'student'
    ? (u.class_id ? [one('SELECT name FROM classes WHERE id = ?', u.class_id)?.name].filter(Boolean) : [])
    : all('SELECT c.name FROM class_instructors ci JOIN classes c ON c.id = ci.class_id WHERE ci.user_id = ? ORDER BY c.name', u.id).map((x) => x.name);
  res.json({ ...userRow(u), classes });
});
accounts.post('/password', need(), (req, res) => { changePassword(req.user, req.body, tokenOf(req)); res.json({ ok: true, user: userRow(one('SELECT * FROM users WHERE id = ?', req.user.id)) }); });
