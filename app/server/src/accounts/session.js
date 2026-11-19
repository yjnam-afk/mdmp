// 요청의 로그인 확인: Bearer 토큰 → 세션 → 계정. 라우터는 need(role) 를 앞에 붙인다
import { one, run } from '../db.js';
import { HttpError } from '../http.js';
import { logLogin, expiredWhy, touch } from './policy.js';
import { scope } from './scope.js';

// 관리자 웹 세션 (surface 'web') 은 태블릿 API 를 쓸 수 없고, 태블릿 세션은 관리자 API 를 쓸 수 없다 · 비활성 계정은 바로 끊긴다
export function auth(req, surface = 'app') {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  const s = t && one('SELECT u.*, s.surface AS surface, s.token AS s_token, s.created_at AS s_created, s.last_seen AS s_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', t);
  if (!s || s.surface !== surface) throw new HttpError(401, '로그인이 필요합니다');
  if (!s.active) { run('DELETE FROM sessions WHERE user_id = ?', s.id); throw new HttpError(401, '사용 중지된 계정입니다'); }
  // 로그인 정책 (policy.js): 관리자 웹 30분 · 8시간 / 교관 태블릿 12시간 / 학생 태블릿 14일
  const sess = { token: s.s_token, surface: s.surface, created_at: s.s_created, last_seen: s.s_seen };
  const why = expiredWhy(sess, s.role);
  if (why) { run('DELETE FROM sessions WHERE token = ?', t); logLogin(req, { user: s, surface, result: 'expired', reason: why }); throw new HttpError(401, why); }
  touch(sess);
  return s;
}
// 초기 비밀번호 상태 (관리자 웹 · 교관 설정에서 등록하거나 초기화한 계정): 새 비밀번호를 정하기 전에는 내 정보 · 비밀번호 설정 · 로그아웃만
const PW_FREE = new Set(['GET /me', 'POST /password', 'POST /logout']);
export const need = (role) => (req, _res, next) => { try { req.user = auth(req);
  if (req.user.pw_temp && !PW_FREE.has(req.method + ' ' + req.path)) throw Object.assign(new HttpError(403, '새 비밀번호를 먼저 정하세요'), { role: 'pwTemp' });
  if (role && req.user.role !== role) throw new HttpError(403, role === 'instructor' ? '교관만 사용할 수 있습니다' : '학생장교만 사용할 수 있습니다'); } catch (e) { return next(e); }
  // 이 요청의 사람 (accounts/scope.js — 교관은 출제한 과제 · 맡은 2차 채점만)
  scope.run({ user: req.user }, next); };
