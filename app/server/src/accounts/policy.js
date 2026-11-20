// 로그인 · 로그아웃 정책 (사용자 2026-11-11 「로그인 로그아웃 정책 있어?」 → 권장안 그대로):
//   잠금      — 비밀번호를 LOCK_MAX 번 틀리면 LOCK_MIN 분 잠김 (태블릿 · 관리자 웹 같은 계정 같은 횟수). 관리자 「잠금 해제」 · 비밀번호 초기화로 바로 풀림
//   세션 만료 — 관리자 웹: WEB_IDLE 분 (15) 동안 손대지 않으면 화면이 연장 팝업 → WEB_GRACE 분 (1) 안에 답이 없으면 로그아웃
//              (사용자 2026-11-12 「15분 · 팝업 · 답 없으면 꺼짐」 — server/admin/admin.js 가 화면의 터치 · 키 입력으로 세고, 쓰는 동안
//              30초에 한 번 서버에 알린다. 서버는 창을 닫은 경우를 위해 WEB_IDLE + WEB_GRACE + 1 분 요청이 없으면 끊는다) · 로그인 뒤 WEB_MAX 분 /
//              교관 태블릿: 아무 요청 없이 INST_IDLE 분 /
//              학생 태블릿: 오프라인 작성이 있어 쉬는 시간으로는 끊지 않고 로그인 뒤 STU_MAX 분 (끊겨도 단말의 보낼 답안 대기열은 남는다)
//   비밀번호 변경 · 초기화 · 비활성화 — 다른 기기의 로그인을 모두 끊는다 (변경은 지금 기기만 남김)
//   접속 기록 — 로그인 성공 · 실패 · 잠김 · 로그아웃 · 자동 로그아웃 (login_log, LOG_KEEP 일 보관) · 관리자 웹 「접속 기록」
// 숫자는 환경 변수로 바꾼다 (분 단위): MDMP_LOCK_MAX · MDMP_LOCK_MIN · MDMP_WEB_IDLE · MDMP_WEB_GRACE · MDMP_WEB_MAX · MDMP_INST_IDLE · MDMP_STU_MAX · MDMP_LOG_KEEP (일)
import crypto from 'node:crypto';
import { one, all, run, now } from '../db.js';

const num = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v > 0 ? v : d; };
export const POLICY = {
  lockMax: num('MDMP_LOCK_MAX', 5), lockMin: num('MDMP_LOCK_MIN', 10),
  webIdle: num('MDMP_WEB_IDLE', 15), webGrace: num('MDMP_WEB_GRACE', 1), webMax: num('MDMP_WEB_MAX', 8 * 60),
  instIdle: num('MDMP_INST_IDLE', 12 * 60), stuMax: num('MDMP_STU_MAX', 14 * 24 * 60),
  logKeep: num('MDMP_LOG_KEEP', 365)
};
const MIN = 60000;
const hm = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ipOf = (req) => String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || '').split(',')[0].trim().replace(/^::ffff:/, '').slice(0, 64);
const uaOf = (req) => String(req?.headers?.['user-agent'] || '').slice(0, 200);

// ── 접속 기록
export function logLogin(req, { user, serial, surface, result, reason = '' }) {
  run('INSERT INTO login_log (user_id, serial, name, role, surface, result, reason, ip, ua, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    user?.id ?? null, String(user?.serial || serial || '').slice(0, 40), user?.name || null, user?.role || null, surface, result, String(reason).slice(0, 200), ipOf(req), uaOf(req), now());
}
export function pruneLog() { run('DELETE FROM login_log WHERE at < ?', new Date(Date.now() - POLICY.logKeep * 1440 * MIN).toISOString()); }

// ── 잠금
const lockedUntil = (u) => (u?.locked_until && Date.parse(u.locked_until) > Date.now() ? u.locked_until : null);
export const lockMsg = (until) => `비밀번호를 ${POLICY.lockMax}번 틀려 ${POLICY.lockMin}분 동안 잠겼습니다. ${hm(until)} 이후 다시 시도하거나 관리자에게 잠금 해제를 요청하세요.`;
// 잠겼으면 메시지, 아니면 '' (만료된 잠금은 여기서 지운다)
export function lockGate(u) {
  if (!u) return '';
  const until = lockedUntil(u);
  if (until) return lockMsg(until);
  if (u.locked_until) run('UPDATE users SET locked_until = NULL, fail_count = 0 WHERE id = ?', u.id);
  return '';
}
// 틀림 한 번 — 잠기면 잠김 메시지, 아니면 남은 횟수 안내 (3번째부터)
export function loginFail(u) {
  if (!u) return '';
  const n = (one('SELECT fail_count FROM users WHERE id = ?', u.id)?.fail_count || 0) + 1;
  if (n >= POLICY.lockMax) {
    const until = new Date(Date.now() + POLICY.lockMin * MIN).toISOString();
    run('UPDATE users SET fail_count = 0, locked_until = ? WHERE id = ?', until, u.id);
    return lockMsg(until);
  }
  run('UPDATE users SET fail_count = ? WHERE id = ?', n, u.id);
  const left = POLICY.lockMax - n;
  return left <= 2 ? ` (${left}번 더 틀리면 ${POLICY.lockMin}분 동안 잠깁니다)` : '';
}
export const unlock = (uid) => run('UPDATE users SET fail_count = 0, locked_until = NULL WHERE id = ?', uid);
export const isLocked = (u) => !!lockedUntil(u);

// ── 세션
export function startSession(req, u, surface) {
  const token = crypto.randomBytes(24).toString('hex'), t = now();
  run('INSERT INTO sessions (token, user_id, created_at, surface, last_seen, ip, ua) VALUES (?, ?, ?, ?, ?, ?, ?)', token, u.id, t, surface, t, ipOf(req), uaOf(req));
  unlock(u.id);
  logLogin(req, { user: u, surface, result: 'ok' });
  return token;
}
export const webIdleMsg = () => `${POLICY.webIdle}분 동안 사용하지 않아 로그아웃되었습니다. 다시 로그인하세요.`;
// 만료면 이유, 아니면 '' — s: sessions 줄 (+ role)
export function expiredWhy(s, role) {
  const t = Date.now(), made = Date.parse(s.created_at || 0), seen = Date.parse(s.last_seen || s.created_at || 0);
  if (s.surface === 'web') {
    if (t - seen > (POLICY.webIdle + POLICY.webGrace + 1) * MIN) return webIdleMsg();
    if (t - made > POLICY.webMax * MIN) return `로그인한 지 ${Math.round(POLICY.webMax / 60)}시간이 지나 로그아웃되었습니다. 다시 로그인하세요.`;
  } else if (role === 'instructor') {
    if (t - seen > POLICY.instIdle * MIN) return `${Math.round(POLICY.instIdle / 60)}시간 동안 사용하지 않아 로그아웃되었습니다. 다시 로그인하세요.`;
  } else if (t - made > POLICY.stuMax * MIN) return `로그인한 지 ${Math.round(POLICY.stuMax / 1440)}일이 지나 로그아웃되었습니다. 다시 로그인하세요. 작성한 답안은 이 단말에 남아 있습니다.`;
  return '';
}
// 사용 중 표시 — 1분에 한 번만 쓴다 (관리자 웹은 15초: 화면이 30초마다 알리는 「사용 중」 이 서버 만료 계산에서 1분 넘게 밀리지 않게)
export function touch(s) { if (Date.now() - Date.parse(s.last_seen || 0) > (s.surface === 'web' ? 15000 : MIN)) run('UPDATE sessions SET last_seen = ? WHERE token = ?', now(), s.token); }
// 다른 기기 로그인 끊기 (keep = 남길 토큰)
export const endOtherSessions = (uid, keep = '') => run('DELETE FROM sessions WHERE user_id = ? AND token != ?', uid, keep || '');
export const tokenOf = (req) => (req.headers.authorization || '').replace(/^Bearer /, '');

// ── 관리자 웹 「접속 기록」 조회 (서버에서 쪽 나눔 — 기록은 계속 쌓인다)
export const RESULT_N = { ok: '로그인', fail: '실패', locked: '잠김', logout: '로그아웃', expired: '자동 로그아웃', pwreset: '비밀번호 초기화' };
// 비밀번호 초기화 기록 (재검수 결정 2026-11-20 「초기화 기록 (누가 · 언제) 을 관리자 웹에」 → 접속 기록 화면): 대상 계정 줄 · 내용 = 누가 했나
export const logPwReset = (req, target, surface) => logLogin(req, { user: target, surface, result: 'pwreset', reason: `${req.user?.name || '—'} (${req.user?.serial || '—'}) ${surface === 'web' ? '관리자가' : '교관이'} 초기화` });
export function loginLog(q = {}) {
  const W = [], A = [];
  if (q.result && RESULT_N[q.result]) { W.push('result = ?'); A.push(q.result); }
  if (q.surface === 'web' || q.surface === 'app') { W.push('surface = ?'); A.push(q.surface); }
  if (q.role === 'student' || q.role === 'instructor') { W.push('role = ?'); A.push(q.role); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.from || '')) { W.push('at >= ?'); A.push(new Date(q.from + 'T00:00:00').toISOString()); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) { W.push('at < ?'); A.push(new Date(Date.parse(q.to + 'T00:00:00') + 1440 * MIN).toISOString()); }
  const s = String(q.q || '').trim().slice(0, 40);
  if (s) { W.push('(lower(serial) LIKE ? OR name LIKE ?)'); A.push(`%${s.toLowerCase()}%`, `%${s}%`); }
  const where = W.length ? 'WHERE ' + W.join(' AND ') : '';
  const per = 20, total = one(`SELECT count(*) AS n FROM login_log ${where}`, ...A).n;
  const pages = Math.max(1, Math.ceil(total / per)), page = Math.min(Math.max(0, Number(q.page) || 0), pages - 1);
  const rows = all(`SELECT * FROM login_log ${where} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`, ...A, per, page * per)
    .map((r) => ({ id: r.id, at: r.at, serial: r.serial, name: r.name, role: r.role, surface: r.surface, result: r.result, reason: r.reason, ip: r.ip, device: device(r.ua) }));
  return { rows, total, page, pages, per, keep: POLICY.logKeep };
}
const device = (ua) => (/Android/i.test(ua) ? (/wv\)|MDMP/i.test(ua) ? '태블릿 앱' : '안드로이드') : /iPad|iPhone/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : ua ? '기타' : '—');

// 접속 기록 정리: 켤 때 한 번 · 하루 한 번 (LOG_KEEP 일 지난 줄)
pruneLog(); setInterval(pruneLog, 24 * 60 * MIN).unref();
