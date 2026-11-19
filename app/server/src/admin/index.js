// 관리자 웹 콘솔 API (/api/admin/*) — 화면설계 ADM-01~08 (MDMP_화면설계 · 관리자 웹 프로토타입 html/어드민 의 동작을 서버로)
//   관리자 계정은 따로 없다: 관리자 권한 (users.admin) 이 붙은 사용 중 교관이 같은 아이디 · 비밀번호로 들어온다 (세션 surface 'web')
//   웹은 한 계정 한 기기 (새로 로그인하면 이전 웹 세션을 끊는다) · 태블릿과는 동시 로그인 가능
//   초기 비밀번호 (MDMP_INIT_PW, 기본 mdmp2026) 상태면 관리자 웹에 들어오지 못한다 — 새 비밀번호는 태블릿 앱 첫 로그인에서 정한다
//   (사용자 2026-11-11 「어드민에 새 비밀번호 넣는게 이상한」: 관리자는 교관 계정의 권한일 뿐 — 계정의 첫 비밀번호는 태블릿에서)
//   마지막 남은 관리자는 권한 해제 · 비활성화 · 삭제할 수 없다
// 이 파일: 로그인 · 로그아웃 · 접속 기록 · 내 정보 · 비밀번호 변경. 계정 관리는 users.js · 데이터 내보내기는 data.js · 백업은 backup.js
import express from 'express';
import { one, run } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { idKey } from '../../../shared/account.js';
import { POLICY, logLogin, lockGate, loginFail, startSession, tokenOf, loginLog, webIdleMsg } from '../accounts/policy.js';
import { checkPwAsync, INIT_PW, changePassword } from '../accounts/password.js';
import { userBySerial } from '../accounts/users.js';
import { isAdmin, endSessions, needAdmin } from './guard.js';
import { adminUsers } from './users.js';
import { adminClasses } from './classes.js';
import { adminData } from './data.js';
import { adminBackup } from './backup.js';

export { ensureAdmin } from './guard.js';
export { startAutoBackup } from './backup.js';
export const admin = express.Router();

const TEMP_MSG = '초기 비밀번호 상태입니다. 태블릿 앱에서 새 비밀번호를 정한 뒤 로그인하세요.';
const meOut = (u) => ({ id: String(u.id), sn: u.serial, name: u.name });
// 미사용 팝업 (분) — 화면 server/admin/admin.js 가 센다
const idleOut = () => ({ min: POLICY.webIdle, grace: POLICY.webGrace, msg: webIdleMsg() });

// ADM-01 로그인 — 검사 순서: 아이디 (미등록 · 사용 중지) → 학생 · 권한 → 비밀번호 빈칸 → 비밀번호 일치 → 초기 비밀번호 (태블릿에서 먼저)
admin.post('/login', asyncRoute(async (req, res) => {
  const sn = String(req.body?.serial || '').trim(), pw = String(req.body?.password || '');
  const u = idKey(sn) ? userBySerial(sn) : null;
  const fail = (m) => { throw new HttpError(401, m); };
  const log = (result, reason) => logLogin(req, { user: u, serial: sn, surface: 'web', result, reason });
  if (!u || !u.active) { log('fail', u ? '사용 중지된 계정' : '없는 아이디'); fail('등록되지 않았거나 사용 중지된 아이디입니다.'); }
  if (u.role === 'student') { log('fail', '학생 계정'); fail('학생 장교 계정은 태블릿 앱에서 로그인합니다.'); }
  if (!isAdmin(u)) { log('fail', '관리자 권한 없음'); fail('관리자 권한이 없는 계정입니다.'); }
  if (!pw) fail('비밀번호를 입력하세요.');
  // 잠금 (로그인 정책): 잠긴 계정은 비밀번호가 맞아도 막는다 · 틀리면 횟수 — 태블릿과 같은 횟수
  const locked = lockGate(u);
  if (locked) { log('locked', '잠긴 계정'); throw new HttpError(423, locked); }
  if (!(await checkPwAsync(pw, u.pw))) { const more = loginFail(u), lk = more.startsWith('비밀번호를'); log(lk ? 'locked' : 'fail', '비밀번호 틀림'); throw new HttpError(lk ? 423 : 401, lk ? more : '비밀번호가 맞지 않습니다.' + more); }
  if (u.pw_temp) { log('fail', '초기 비밀번호 상태'); fail(TEMP_MSG); }
  endSessions(u.id, 'web'); // 웹은 한 기기 — 앞서 로그인한 웹 콘솔은 다음 동작에서 로그아웃
  const token = startSession(req, u, 'web');
  res.json({ token, me: { ...meOut(u), idle: idleOut() } });
}));
// { idle: true } = 화면의 미사용 팝업에 답이 없어 끊음 → 접속 기록에 「자동 로그아웃」
admin.post('/logout', (req, res) => {
  const t = tokenOf(req), s = t && one("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.surface = 'web'", t);
  run("DELETE FROM sessions WHERE token = ? AND surface = 'web'", t);
  if (s) logLogin(req, req.body?.idle ? { user: s, surface: 'web', result: 'expired', reason: `${POLICY.webIdle}분 동안 사용하지 않음 (연장 안 함)` } : { user: s, surface: 'web', result: 'logout' });
  res.json({ ok: true });
});
// 접속 기록 (로그인 정책): 성공 · 실패 · 잠김 · 로그아웃 · 자동 로그아웃 — 20줄씩
admin.get('/logins', needAdmin(), (req, res) => res.json({ ...loginLog(req.query), policy: POLICY }));
// 화면이 「사용 중」 을 알릴 때도 부른다 (needAdmin 이 세션 마지막 사용 시각을 갱신) · idle = 미사용 팝업 시각 (분)
admin.get('/me', needAdmin(), (req, res) => res.json({ ...meOut(req.user), initPw: INIT_PW, idle: idleOut() }));

// 비밀번호 변경 (상단 바 「비밀번호 변경」 창 — 현재 비밀번호 확인). 태블릿 계정과 같은 비밀번호
admin.post('/password', needAdmin(), (req, res) => { changePassword(req.user, req.body, tokenOf(req)); res.json({ ok: true }); });

admin.use(adminUsers, adminClasses, adminData, adminBackup);
