// 관리자 권한: 관리자 = 관리자 권한 (users.admin) 이 붙은 사용 중 교관 · 관리자 웹 요청 확인 (needAdmin) · 첫 관리자
import { one, run } from '../db.js';
import { HttpError } from '../http.js';
import { auth } from '../accounts/session.js';

export const isAdmin = (u) => !!u && !!u.active && u.role === 'instructor' && !!u.admin;
export const activeAdmins = () => one("SELECT COUNT(*) n FROM users WHERE role = 'instructor' AND admin = 1 AND active = 1").n;
export const lastAdmin = (u) => isAdmin(u) && activeAdmins() <= 1;
export const endSessions = (uid, surface) => (surface ? run('DELETE FROM sessions WHERE user_id = ? AND surface = ?', uid, surface) : run('DELETE FROM sessions WHERE user_id = ?', uid));

// 처음 전달할 때 관리자 권한 교관 1명 (ADM-05 「초기 계정」): 사용 중 관리자가 하나도 없으면 시연 교관 inst01 (없으면 첫 교관) 에게 권한
export function ensureAdmin() {
  if (activeAdmins() > 0) return;
  const u = one("SELECT * FROM users WHERE role = 'instructor' AND active = 1 AND serial = 'inst01'") || one("SELECT * FROM users WHERE role = 'instructor' AND active = 1 ORDER BY id LIMIT 1");
  if (!u) return;
  run('UPDATE users SET admin = 1 WHERE id = ?', u.id);
  console.log(`관리자 권한: 사용 중인 관리자가 없어 ${u.serial} ${u.name} 교관에게 관리자 권한을 줬습니다`);
}

// ── 세션: 관리자 웹 토큰 · 권한 확인 (권한이 해제되거나 비활성화되거나 비밀번호가 초기화되면 다음 요청에서 끊긴다)
export const needAdmin = () => (req, _res, next) => {
  try {
    const u = auth(req, 'web');
    if (!isAdmin(u)) { endSessions(u.id, 'web'); throw new HttpError(401, '관리자 권한이 해제되어 로그아웃되었습니다'); }
    if (u.pw_temp) { endSessions(u.id, 'web'); throw new HttpError(401, '비밀번호가 초기화되어 로그아웃되었습니다. 태블릿 앱에서 새 비밀번호를 정한 뒤 로그인하세요.'); }
    req.user = u; next();
  } catch (e) { next(e); }
};
