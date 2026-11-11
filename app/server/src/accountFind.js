// 아이디 · 비밀번호 찾기 (사용자 2026-11-11 「학생/교관 아이디 / 비번 찾기 넣어라」) — 폐쇄망이라 메일 · 문자 인증이 없다.
//   로그인 아이디는 관리자가 정하는 아이디 (실제 군번은 받지 않는다 — 개인정보 보호 · shared/account.js)
//   아이디 찾기   — 성명 + 구분 (학생장교 · 교관) 이 맞는 사용 중 계정의 아이디를 가운데를 가려 보인다 (stu01 → st**1)
//   비밀번호 찾기 — 아이디 + 성명을 넣으면 「초기화 요청」 만 남긴다 (스스로 바꾸지 않음 — 아이디 · 이름만 알면 남의 비밀번호를 바꿀 수 있게 되므로).
//                  학생 요청은 교관 (설정 › 학생 명단) 과 관리자 웹이, 교관 요청은 관리자 웹이 받는다. 초기화하면 요청이 닫힌다.
//                  맞든 틀리든 같은 답 (계정이 있는지 알려 주지 않음)
import { one, all, run, now } from './db.js';
import { emit } from './live.js';
import { HttpError, userBySerial } from './api.js';
import { idKey, maskId } from '../../shared/account.js';

// 남용 막기 (사용자 2026-11-11 「10분에 10번까지 이건 뭐냐」 — 단말 주소 하나로만 세어, 교육장 태블릿이 같은 주소로 나가면 반 전체가 10번을 나눠 썼다):
//   같은 사람 (입력한 성명 · 아이디) 마다 10분에 5번 · 단말 주소 전체로는 10분에 60번. 막히면 언제부터 되는지 알린다
const hits = new Map(), WIN = 10 * 60000;
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
const hm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function limit(req, who) {
  const t = Date.now(), keys = ['w:' + String(who || '').replace(/\s/g, ''), 'ip:' + ipOf(req)];
  for (const [k, max] of [[keys[0], 5], [keys[1], 60]]) {
    const L = (hits.get(k) || []).filter((x) => t - x < WIN);
    if (L.length >= max) throw new HttpError(429, `찾기를 너무 여러 번 했습니다. ${hm(L[0] + WIN + 60000)} 이후에 다시 시도하세요.`);
    hits.set(k, L);
  }
  for (const k of keys) hits.get(k).push(t);
  if (hits.size > 5000) for (const [k, L] of hits) if (!L.some((x) => t - x < WIN)) hits.delete(k); // 오래된 칸 정리
}
const ROLE_N = { student: '학생장교', instructor: '교관' };

// 열린 비밀번호 찾기 요청 (계정별 가장 최근 시각)
export const openPwRequests = () => new Map(all("SELECT user_id, max(created_at) AS at FROM account_requests WHERE kind = 'pw' AND status = 'open' GROUP BY user_id").map((r) => [r.user_id, r.at]));
export const closePwRequests = (uid, by) => run("UPDATE account_requests SET status = 'done', handled_by = ?, handled_at = ? WHERE user_id = ? AND kind = 'pw' AND status = 'open'", by || null, now(), uid);

export function mountFind(api) {
  api.post('/find/id', (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 30), role = String(req.body?.role || '');
    limit(req, 'name:' + role + name);
    if (!name) throw new HttpError(400, '성명을 입력하세요');
    if (!ROLE_N[role]) throw new HttpError(400, '학생장교 · 교관 중에서 고르세요');
    const L = all('SELECT serial FROM users WHERE name = ? AND role = ? AND active = 1 ORDER BY serial', name, role);
    if (!L.length) throw new HttpError(404, `일치하는 ${ROLE_N[role]} 계정이 없습니다. 성명을 확인하거나 ${role === 'student' ? '교관' : '관리자'}에게 문의하세요.`);
    res.json({ ids: L.map((u) => maskId(u.serial)) });
  });
  api.post('/find/password', (req, res) => {
    const id = idKey(req.body?.serial ?? req.body?.id), name = String(req.body?.name || '').trim().slice(0, 30);
    limit(req, 'id:' + id);
    if (!id) throw new HttpError(400, '아이디를 입력하세요');
    if (!name) throw new HttpError(400, '성명을 입력하세요');
    const u = userBySerial(id);
    if (u && u.active && u.name === name && !one("SELECT id FROM account_requests WHERE user_id = ? AND kind = 'pw' AND status = 'open'", u.id)) {
      run("INSERT INTO account_requests (kind, user_id, serial, name, role, status, ip, created_at) VALUES ('pw', ?, ?, ?, ?, 'open', ?, ?)", u.id, u.serial, u.name, u.role, ipOf(req).slice(0, 64), now());
      emit('pwRequest', { userId: u.id }, 'instructor'); // 교관 화면 (설정 배지) 이 다시 읽는다
    }
    res.json({ ok: true });
  });
}
