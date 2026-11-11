// 군번 · 비밀번호 찾기 (사용자 2026-11-11 「학생/교관 아이디 / 비번 찾기 넣어라」) — 폐쇄망이라 메일 · 문자 인증이 없다:
//   군번 찾기    — 성명 + 구분 (학생 · 교관) 이 맞는 사용 중 계정의 군번을 가운데를 가려 보인다 (00-***03)
//   비밀번호 찾기 — 군번 + 성명을 넣으면 「초기화 요청」 만 남긴다 (스스로 바꾸지 않음 — 군번 · 이름만 알면 남의 비밀번호를 바꿀 수 있게 되므로).
//                  학생 요청은 교관 (설정 › 학생 명단) 과 관리자 웹이, 교관 요청은 관리자 웹이 받는다. 초기화하면 요청이 닫힌다.
//                  맞든 틀리든 같은 답 (계정이 있는지 알려 주지 않음)
//   남용 막기     — 단말 주소마다 10분에 10번
import { one, all, run, now } from './db.js';
import { emit } from './live.js';
import { HttpError, snKey, userBySerial } from './api.js';

const hits = new Map();
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
function limit(req) {
  const k = ipOf(req), t = Date.now(), L = (hits.get(k) || []).filter((x) => t - x < 10 * 60000);
  if (L.length >= 10) throw new HttpError(429, '잠시 뒤에 다시 시도하세요 (10분에 10번까지)');
  L.push(t); hits.set(k, L);
}
export const maskSerial = (s) => { const d = snKey(s); return d.length >= 5 ? `${d.slice(0, 2)}-${'*'.repeat(d.length - 4)}${d.slice(-2)}` : '***'; };
const ROLE_N = { student: '학생장교', instructor: '교관' };

// 열린 비밀번호 찾기 요청 (계정별 가장 최근 시각)
export const openPwRequests = () => new Map(all("SELECT user_id, max(created_at) AS at FROM account_requests WHERE kind = 'pw' AND status = 'open' GROUP BY user_id").map((r) => [r.user_id, r.at]));
export const closePwRequests = (uid, by) => run("UPDATE account_requests SET status = 'done', handled_by = ?, handled_at = ? WHERE user_id = ? AND kind = 'pw' AND status = 'open'", by || null, now(), uid);

export function mountFind(api) {
  api.post('/find/serial', (req, res) => {
    limit(req);
    const name = String(req.body?.name || '').trim().slice(0, 30), role = String(req.body?.role || '');
    if (!name) throw new HttpError(400, '성명을 입력하세요');
    if (!ROLE_N[role]) throw new HttpError(400, '학생장교 · 교관 중에서 고르세요');
    const L = all('SELECT serial FROM users WHERE name = ? AND role = ? AND active = 1 ORDER BY serial', name, role);
    if (!L.length) throw new HttpError(404, `일치하는 ${ROLE_N[role]} 계정이 없습니다. 성명을 확인하거나 ${role === 'student' ? '교관' : '관리자'}에게 문의하세요.`);
    res.json({ serials: L.map((u) => maskSerial(u.serial)), note: '군번 가운데는 가려 보입니다. 전체 군번은 본인 군번을 확인하세요.' });
  });
  api.post('/find/password', (req, res) => {
    limit(req);
    const serial = String(req.body?.serial || '').trim(), name = String(req.body?.name || '').trim().slice(0, 30);
    if (!snKey(serial)) throw new HttpError(400, '군번을 입력하세요');
    if (!name) throw new HttpError(400, '성명을 입력하세요');
    const u = userBySerial(serial);
    if (u && u.active && u.name === name && !one("SELECT id FROM account_requests WHERE user_id = ? AND kind = 'pw' AND status = 'open'", u.id)) {
      run("INSERT INTO account_requests (kind, user_id, serial, name, role, status, ip, created_at) VALUES ('pw', ?, ?, ?, ?, 'open', ?, ?)", u.id, u.serial, u.name, u.role, ipOf(req).slice(0, 64), now());
      emit('pwRequest', { userId: u.id }, 'instructor'); // 교관 화면 (설정 배지) 이 다시 읽는다
    }
    res.json({ ok: true, message: '초기화 요청을 보냈습니다. 학생장교는 교관에게, 교관은 관리자에게 요청이 갑니다. 초기화되면 초기 비밀번호로 로그인해 새 비밀번호를 정하세요. (군번 · 성명이 맞지 않으면 요청이 가지 않습니다)' });
  });
}
