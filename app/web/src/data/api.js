// REST client (bearer token in localStorage) and small format helpers.
import { ROLE } from '../role.js';
// 로그인 토큰 — 교관은 따로 (같은 브라우저에서 학생 주소 / · 교관 주소 /inst 를 함께 열어도 섞이지 않게 · src/role.js)
const TOKEN = ROLE === 'instructor' ? 'mdmp.token.inst' : 'mdmp.token';
export const getToken = () => { try { return localStorage.getItem(TOKEN) || ''; } catch { return ''; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch { /* storage blocked */ } };

export class ApiError extends Error { constructor(status, message, body) { super(message); this.status = status; this.body = body; } }
// 서버에 닿지 못함: 브라우저의 영문 「Failed to fetch」 대신 한국어 — 종류는 TypeError 그대로 (오프라인 대기열 isNetError · 오류 화면 errorKind 가 이것으로 가른다)
//   (점검 2026-11-20 Q-04 — 로그인 · 홈 · 질문 · 공개 · 통계 화면이 원문을 그대로 찍었다)
export const NET_MSG = '서버에 연결할 수 없습니다. 네트워크를 확인하세요.';
export const netFetch = (...a) => fetch(...a).catch((e) => { if (e?.name === 'AbortError') throw e; throw new TypeError(NET_MSG); });
async function req(method, url, body) {
  const r = await netFetch('/api' + url, { method, headers: { 'content-type': 'application/json', ...(getToken() ? { authorization: 'Bearer ' + getToken() } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    // 로그아웃된 까닭 (시간이 지남 · 비밀번호 변경 · 사용 중지 …) 은 로그인 화면이 한 번 보여 준다 (로그인 정책 2026-11-11)
    // (실시간 알림이 먼저 적어 둔 까닭이 있으면 그것을 — 서버의 401 은 「로그인이 필요합니다」 뿐일 때가 있다)
    if (r.status === 401 && getToken()) { setToken(''); try { if (!sessionStorage.getItem('mdmp.logoutWhy') || j.error !== '로그인이 필요합니다') sessionStorage.setItem('mdmp.logoutWhy', j.error || ''); } catch { /* storage blocked */ } window.dispatchEvent(new Event('mdmp:logout')); }
    // 쓰는 중에 관리자가 비밀번호를 초기화했으면 새 비밀번호 설정 화면으로 (App.jsx)
    if (r.status === 403 && j.role === 'pwTemp') window.dispatchEvent(new Event('mdmp:pwtemp'));
    throw new ApiError(r.status, j.error || '요청에 실패했습니다', j);
  }
  return j;
}
// a file sent as is (POST, raw body) — e.g. 작전명령 문서 가져오기. 1 MB 넘으면 조각으로 (?upload · part · parts — 서버가 모은다):
// 앞단 프록시 (Codespaces nginx · 학교 프록시) 가 큰 요청을 413 으로 막았다
const PART = 900 * 1024;
async function upload(url, file) {
  if (file && file.size > PART) {
    const parts = Math.ceil(file.size / PART), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let last = null;
    for (let i = 0; i < parts; i++) last = await upload1(`${url}${url.includes('?') ? '&' : '?'}upload=${id}&part=${i}&parts=${parts}`, file.slice(i * PART, (i + 1) * PART));
    return last;
  }
  return upload1(url, file);
}
async function upload1(url, file) {
  const r = await netFetch('/api' + url, { method: 'POST', headers: { 'content-type': 'application/octet-stream', ...(getToken() ? { authorization: 'Bearer ' + getToken() } : {}) }, body: file });
  const text = await r.text().catch(() => '');
  let j = {};
  try { j = text ? JSON.parse(text) : {}; } catch { /* JSON 이 아닌 응답 (프록시 · 서버 꺼짐) */ }
  // 서버가 JSON 을 주지 않았으면 상태 코드와 응답 앞부분을 붙인다 — 「요청에 실패했습니다」 만으로는 원인을 알 수 없었다
  if (!r.ok) throw new ApiError(r.status, j.error || `요청에 실패했습니다 (HTTP ${r.status}${text && !j.error ? ' · ' + text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : ''})`, j);
  return j;
}
export const api = {
  upload,
  get: (u) => req('GET', u),
  post: (u, b) => req('POST', u, b ?? {}),
  put: (u, b) => req('PUT', u, b ?? {}),
  patch: (u, b) => req('PATCH', u, b ?? {}),
  delete: (u) => req('DELETE', u)
};

export const p2 = (n) => String(n).padStart(2, '0');
export const hhmm = (iso) => { if (!iso) return '—'; const d = new Date(iso); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const mdhm = (iso) => { if (!iso) return '—'; const d = new Date(iso); return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
// today → hh:mm, other days → MM-DD hh:mm (도/서식 · 전투편성 저장 시각)
// 올해인가 · 「11월 13일 (금) 09:00」 (다른 해면 앞에 「2025년」) — 공개 · 마감 칸 · 상태 줄 (브라우저 날짜칸의 「연도-월-일 --:--」 자리표시 대신)
export const thisYear = (iso) => new Date(iso).getFullYear() === new Date().getFullYear();
export const fullDT = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${thisYear(iso) ? '' : d.getFullYear() + '년 '}${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const when = (iso) => { if (!iso) return '—'; const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? hhmm(iso) : mdhm(iso); };
// remaining time (hh:mm:ss) of a task limit counted from the answer's start
export function remaining(startedAt, minutes) {
  if (!startedAt || !minutes) return '--:--:--';
  const left = Math.max(0, Date.parse(startedAt) + minutes * 60000 - Date.now());
  const s = Math.floor(left / 1000);
  return `${p2(Math.floor(s / 3600))}:${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`;
}
