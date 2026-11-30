// 안드로이드 앱 · 오프라인 공통 계층 (사용자 2026-11-10 「초기에 로그인하고 정보 불러올 때 통신, 중간에는 인터넷이 없어도 로컬 저장하다가 연결되면 서버 전송」).
//  · 서버 주소: 앱은 화면이 단말 안에서 뜨므로 '/api' · '/tiles' 를 서버 주소로 바꿔 보낸다 (fetch 하나를 감싸 모든 호출에 적용)
//  · 읽기 캐시: GET /api/* 는 서버 응답을 단말 DB (IndexedDB) 에 두고, 서버에 닿지 않으면 그것으로 답한다
//  · 전송 대기열 (outbox): 답안 쓰기를 순서대로 담아 두었다가 data/answer.js 가 연결되면 보낸다
// 웹 브라우저에서는 서버 주소 그대로 · 캐시 없음 (localStorage mdmp.offline=1 이면 시험용으로 켠다).
import { ROLE } from '../role.js';
import { getToken } from './api.js';
const NATIVE = !!window.Capacitor?.isNativePlatform?.();
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 저장 불가 */ } };

export const isNative = NATIVE;
export const offlineOn = () => NATIVE || lsGet('mdmp.offline') === '1';

const SERVER = 'mdmp.server';
// 기본 = 스테이징 (사용자 2026-11-27 「apk를 다시 생성할 일도, 서버주소를 사람이 바꿀 일도 없잖아」) — 옛 주소 (이 PC 10.0.100.118:8787) 로 켜진 앱은
//   거기서 이 화면을 받아 다음에 켤 때부터 스테이징으로 간다. 로그인 화면 「서버 주소」 로 넣은 주소가 있으면 그것이 먼저
const DEFAULT_SERVER = import.meta.env.VITE_MDMP_SERVER || 'https://igcs.infiniq.ai:7779';
// 서버 주소는 「방식://호스트:포트」 까지만 (사용자 2026-11-30 「왜 입력해도 서버 주소 잘못되었다고 하지」 — 「…:7779/inst/」 · 「https://」 없이 넣으면
//   /inst/api/… · 단말 안 주소로 가서 화면 파일이 돌아왔다). 방식이 없으면 IP · localhost 는 http, 이름 주소는 https. 못 읽으면 null
export const cleanServer = (u) => {
  const s = String(u || '').trim();
  if (!s) return '';
  try {
    const x = new URL(/^https?:\/\//i.test(s) ? s : (/^(\d+\.){3}\d+(:\d+)?(\/|$)|^localhost\b/i.test(s) ? 'http://' : 'https://') + s);
    return x.hostname ? x.origin : null;
  } catch { return null; }
};
export const serverBase = () => (NATIVE ? cleanServer(lsGet(SERVER)) || DEFAULT_SERVER : '');
export const setServerBase = (u) => lsSet(SERVER, cleanServer(u) || null);

// 태블릿에 복사해 둔 지도 파일 (android OfflineTiles.java) — { osm, dem, sat, 'forest-korea', fonts } 또는 null
export const offlinePack = async () => {
  if (!NATIVE) return null;
  try { const r = await window.fetch('/_offline/status'); return r.ok ? await r.json() : null; } catch { return null; }
};

// 앱에게 지도 서버 주소를 알린다 (android OfflineTiles.java 가 타일을 받아 단말에 저장)
export const configureMap = (c) => {
  if (!NATIVE || !c) return Promise.resolve();
  const abs = (u) => (typeof u === 'string' && u.startsWith('/') ? serverBase() + u : u);
  const q = [['osm', c.osmTileUrl], ['dem', c.demTileUrl], ['sat', c.satTileUrl], ['glyphs', c.glyphsUrl]].filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(abs(v))}`).join('&');
  return window.fetch('/_offline/configure?' + q).catch(() => {});
};
// 과제 작전지역 (문제지 투명도의 작전 · 관심지역, 없으면 도형 전체) 의 경계 + 여유
const AREA_MARGIN = 0.03; // 도 (약 3 km)
function areaOf(hq) {
  const shapes = hq?.bundle?.drawing?.shapes || hq?.drawing?.shapes || [];
  const ao = shapes.filter((s) => s.layer === 'ipb_ao');
  let w = 180, s = 90, e = -180, n = -90;
  for (const x of ao.length ? ao : shapes) for (const p of x.points || []) {
    if (!Number.isFinite(p?.[0]) || !Number.isFinite(p?.[1])) continue;
    w = Math.min(w, p[0]); e = Math.max(e, p[0]); s = Math.min(s, p[1]); n = Math.max(n, p[1]);
  }
  return w <= e && s <= n ? [w - AREA_MARGIN, s - AREA_MARGIN, e + AREA_MARGIN, n + AREA_MARGIN].map((v) => v.toFixed(5)).join(',') : null;
}
let mapJob = null;
export const mapProgress = () => mapJob;
function watchMapJob() {
  const t = setInterval(async () => {
    const j = (await offlinePack())?.job;
    if (!j || j.done >= j.total) { clearInterval(t); mapJob = null; notify(); return; }
    mapJob = j; notify();
  }, 2000);
}

// 화면 자동 업데이트 (android WebUpdater.java): 새 화면을 받아 두면 다음에 앱을 켤 때 적용된다.
//   학생 앱 · 교관 앱은 서버의 자기 화면 묶음에서 받는다 (/app/student · /app/instructor — server/src/index.js)
let updateReady = false;
export const webUpdateReady = () => updateReady;
export const notifyBooted = () => { if (NATIVE) window.fetch('/_offline/booted').catch(() => {}); };
export const checkWebUpdate = () => {
  if (!NATIVE || updateReady) return;
  const base = serverBase() + (ROLE ? '/app/' + ROLE : '');
  window.fetch('/_offline/update?server=' + encodeURIComponent(base)).then((r) => r.json()).then((j) => { if (j.state === 'ready') { updateReady = true; notify(); } }).catch(() => {});
};
if (NATIVE) window.addEventListener('online', () => checkWebUpdate());

// ── 단말 DB
let dbp = null;
const db = () => (dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('mdmp-offline', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('cache'); r.result.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode);
    const q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}

// ── 연결 상태 · 화면 알림 ('mdmp:sync')
let down = false, fetching = false;
const notify = () => window.dispatchEvent(new Event('mdmp:sync'));
const markDown = (d) => { if (d !== down) { down = d; notify(); } };
export const netDown = () => down;
export const prefetching = () => fetching;

// 서버에 닿지 못한 것인지 (서버가 답한 오류는 아니다). 5xx 는 앞단 프록시 · 서버 재시작 — 다시 보낼 일이다
export const isNetError = (e) => e instanceof TypeError || e?.name === 'AbortError' || (e?.status >= 500 && e?.status < 600);

// ── fetch 감싸기
const nativeFetch = window.fetch.bind(window);
const NO_CACHE = /^\/api\/(public|build|live)\b/;
const isServerPath = (u) => u.startsWith('/api/') || u.startsWith('/tiles/') || (u.startsWith('/fonts/') && /\.pbf(\?|$)/.test(u));
const HEAD_TIMEOUT = 8000; // 망에는 붙었는데 서버에 길이 없는 경우 (손님 Wi-Fi) — 응답 머리가 올 때까지만 기다린다
// 로그인마다 따로 (토큰 앞부분): 예전에는 주소만이라 한 태블릿에서 계정을 바꾸면 연결이 끊긴 순간 앞 계정의 내 정보 · 과제 목록이 보였다
//   (사용자 2026-11-13 「계정이 어드민과 태블릿이 따로 노는 것 같은데」)
const cacheKey = (u) => getToken().slice(0, 16) + '|' + u;
const WRITE_PATH = /^\/api\/submissions\/\d+\/(steps|overlays|orgs|coa\/|submit)/;
const WRITE_TIMEOUT = 12000;

async function cachedFetch(url, abs, init) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), HEAD_TIMEOUT);
  try {
    const r = await nativeFetch(abs, { ...init, signal: init?.signal || ctl.signal });
    clearTimeout(t);
    markDown(false);
    if (r.ok) {
      const c = r.clone();
      c.arrayBuffer().then((body) => tx('cache', 'readwrite', (s) => s.put({ body, type: r.headers.get('content-type') || '', at: Date.now() }, cacheKey(url)))).catch(() => {});
    }
    return r;
  } catch (e) {
    clearTimeout(t);
    if (init?.signal?.aborted) throw e;
    markDown(true);
    const hit = await tx('cache', 'readonly', (s) => s.get(cacheKey(url))).catch(() => null);
    if (hit) return new Response(hit.body, { status: 200, headers: { 'content-type': hit.type, 'x-mdmp-cache': '1' } });
    throw e;
  }
}
window.fetch = (input, init) => {
  if (typeof input !== 'string' || !isServerPath(input)) return nativeFetch(input, init);
  const abs = serverBase() + input;
  if (offlineOn() && (init?.method || 'GET') === 'GET' && input.startsWith('/api/') && !NO_CACHE.test(input)) return cachedFetch(input, abs, init);
  // 답안 쓰기는 오래 기다리지 않는다 — 서버에 길이 없으면 곧 대기열로 (AI 비교처럼 오래 걸리는 요청은 제외)
  const timed = offlineOn() && !init?.signal && WRITE_PATH.test(input);
  const ctl = timed ? new AbortController() : null;
  const t = timed ? setTimeout(() => ctl.abort(), WRITE_TIMEOUT) : 0;
  return nativeFetch(abs, timed ? { ...init, signal: ctl.signal } : init).then((r) => { clearTimeout(t); if (offlineOn()) markDown(false); return r; }, (e) => { clearTimeout(t); if (offlineOn()) markDown(true); throw e; });
};

// 단말에 둔 응답을 지금 답안으로 덮어쓴다 (보낸 뒤 다시 꺼져도 마지막 모습이 남게)
export const putCache = (url, json) => tx('cache', 'readwrite', (s) => s.put({ body: new TextEncoder().encode(JSON.stringify(json)).buffer, type: 'application/json', at: Date.now() }, cacheKey(url))).catch(() => {});
export const clearCache = () => tx('cache', 'readwrite', (s) => s.clear()).catch(() => {});

// ── 전송 대기열: { seq, sid, kind, url, method, body, key, storeKey, reload, rejected? }
const COUNTS = 'mdmp.outbox.counts';
const readCounts = () => { try { return JSON.parse(lsGet(COUNTS) || '{}'); } catch { return {}; } };
export const outboxAll = async () => (offlineOn() ? (await tx('outbox', 'readonly', (s) => s.getAll())) || [] : []);
async function recount() {
  const all = await outboxAll();
  const n = {};
  for (const o of all) if (!o.rejected) n[o.sid] = (n[o.sid] || 0) + 1;
  lsSet(COUNTS, Object.keys(n).length ? JSON.stringify(n) : null);
  lsSet('mdmp.outbox.rejected', String(all.filter((o) => o.rejected).length));
  notify();
}
export const outboxCount = (sid) => { const c = readCounts(); return sid == null ? Object.values(c).reduce((a, b) => a + b, 0) : c[sid] || 0; };
export const rejectedCount = () => Number(lsGet('mdmp.outbox.rejected') || 0);
export const outboxFor = async (sid) => (await outboxAll()).filter((o) => String(o.sid) === String(sid) && !o.rejected);

const STRUCTURAL = new Set(['coa-add', 'coa-delete']);
// 같은 도/서식 · 전투편성의 자동 저장은 마지막 것만 있으면 된다 (서버도 자동 저장본을 덮어쓴다). 방책 번호가 바뀐 뒤의 것과는 합치지 않는다
export async function enqueue(op) {
  const list = await outboxFor(op.sid);
  let same = null;
  if (op.key) for (let i = list.length - 1; i >= 0; i--) { if (STRUCTURAL.has(list[i].kind)) break; if (list[i].key === op.key) { same = list[i]; break; } }
  if (same && same.body?.auto) await tx('outbox', 'readwrite', (s) => s.put({ ...same, body: op.body }));
  else await tx('outbox', 'readwrite', (s) => s.add(op));
  await recount();
}
export const outboxDelete = async (seq) => { await tx('outbox', 'readwrite', (s) => s.delete(seq)); await recount(); };
export const outboxReject = async (op, error) => { await tx('outbox', 'readwrite', (s) => s.put({ ...op, rejected: true, error })); await recount(); };

// ── 로그인 뒤 한 번에 내려받기: 지나간 화면만이 아니라 앞으로 열 화면의 자료까지 단말에 둔다
export async function prefetchAll(user, token) {
  if (!offlineOn() || fetching) return;
  fetching = true; notify();
  const headers = { authorization: 'Bearer ' + token };
  const get = (u) => window.fetch('/api' + u, { headers }).then((r) => (r.ok && r.headers.get('x-mdmp-cache') !== '1' ? r : null)).catch(() => null);
  const json = async (u) => { const r = await get(u); return r ? r.json().catch(() => null) : null; };
  try {
    await Promise.all(['/me', '/map-config', '/labels/units', '/symbols', '/symbols?include=spec', '/me/overlays'].map(get));
    const mapCfg = await json('/map-config');
    await configureMap(mapCfg);
    const areas = new Set();
    const tasks = await json('/tasks');
    if (Array.isArray(tasks) && user?.role === 'student') {
      for (const t of tasks) {
        const jobs = [get(`/tasks/${t.id}`), get(`/tasks/${t.id}/questions`), get(`/tasks/${t.id}/result`), get(`/tasks/${t.id}/learn/public`)];
        // 답안 틀: 작성 중인 것과 지금 공개된 과제 (서버에 처음 만드는 일이 필요해 여기서 받아 둔다)
        if (t.mine?.id || t.status === 'open') jobs.push(get(`/tasks/${t.id}/mine`));
        jobs.push((async () => {
          const hq = await json(`/tasks/${t.id}/hq`);
          const area = NATIVE && !t.mine?.submittedAt ? areaOf(hq) : null;
          if (area) areas.add(area);
          await Promise.all(Object.keys(hq?.sheetImages || hq?.bundle?.sheetImages || {}).map((sid) => get(`/tasks/${t.id}/hq/img/${encodeURIComponent(sid)}`)));
        })());
        await Promise.all(jobs);
      }
    }
    if (areas.size) {
      await Promise.all([...areas].map((a) => window.fetch('/_offline/prefetch?bbox=' + a).catch(() => {})));
      watchMapJob();
    }
  } finally { fetching = false; notify(); }
}
