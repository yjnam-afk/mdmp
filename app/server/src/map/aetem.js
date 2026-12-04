// aetem 지형 분석 서버 (IPB 지형 분석 — 관측 · 가시권 · 접근로) 를 「크게」 편집기의 분석 레이어로 붙인다.
//   GET  /api/aetem/status        { enabled, kinds } — 화면이 분석 단추를 보일지 정한다
//   POST /api/aetem/:kind         { bbox:[w,s,e,n], observers?:[[lng,lat]…], height_m?, range_m?, mobility? }
//                                 → { type:'FeatureCollection', features } (경위도 GeoJSON · properties._group = 응답 안의 묶음 이름)
//   문제지 「지형분석」 탭의 작전지역 분석 (히트맵 · 핵심지형 · 지형 효과) 은 map/terrain.js — 아래 aetemJson 으로 aetem /ocoka/* 를 부른다
// 환경 변수:
//   MDMP_AETEM_SERVER=http://<aetem>   aetem 지형 분석 서버 (교내망) — 없으면 503 (화면은 「분석 서버 없음」)
//                                       설정 예 (사내 aetem 백엔드): MDMP_AETEM_SERVER=http://10.0.120.22:8000  — 서버를 켜기 전에 환경 변수로 준다
//                                       (확인: GET http://10.0.120.22:8000/health → {"service":"aetem-adapter"}). 기본은 꺼짐 (값 없음).
//                                       지형 자료는 평창 지역뿐 — 다른 지역의 작전지역은 「지형 자료 없음」 으로 답한다
//   MDMP_AETEM_PATHS='{"viewshed":"/x"}' 분석마다 aetem 경로 (기본 아래 PATHS) — aetem 경로가 다르면 이것만 바꾼다
//   MDMP_AETEM_TOKEN                    aetem 이 요구하면 Authorization: Bearer 로 보낸다
//   MDMP_AETEM_TIMEOUT_MS               응답 기다림 (기본 60 s — 가시권 계산이 길다)
// aetem 응답 모양은 넓게 받는다: FeatureCollection · { geojson | data | result | features } · 여러 FeatureCollection 을 담은 객체
// ({ avenues: FC, bottlenecks: FC } — 묶음 이름은 properties._group 으로) — 경로만 맞으면 화면은 그대로 그린다.
import express from 'express';
import { need } from '../accounts/session.js';

const SERVER = (process.env.MDMP_AETEM_SERVER || '').trim().replace(/\/+$/, '');
const TOKEN = (process.env.MDMP_AETEM_TOKEN || '').trim();
const TIMEOUT_MS = Number(process.env.MDMP_AETEM_TIMEOUT_MS || 60000);
// 관측 영역 (관측 유리 고지 · 주요 지형 — OCOKA) · 가시권 (관측 지점에서 보이는 곳 · 사각) · 접근로 (기동 회랑 · 병목)
const PATHS = {
  observation: '/api/terrain/observation',
  viewshed: '/api/terrain/viewshed',
  avenues: '/api/terrain/avenues',
  ...(() => { try { return JSON.parse(process.env.MDMP_AETEM_PATHS || '{}'); } catch { console.error('MDMP_AETEM_PATHS 가 JSON 이 아닙니다 — 기본 경로를 씁니다'); return {}; } })()
};
export const KINDS = Object.keys(PATHS);

const num = (x) => typeof x === 'number' && Number.isFinite(x);
const lngLat = (p) => Array.isArray(p) && p.length >= 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;

// aetem 응답 → 경위도 GeoJSON FeatureCollection (묶음 이름은 _group)
export function toFeatures(body, group = '') {
  if (!body || typeof body !== 'object') return [];
  if (Array.isArray(body)) return body.flatMap((x) => toFeatures(x, group));
  if (body.type === 'FeatureCollection' && Array.isArray(body.features)) return body.features.flatMap((f) => toFeatures(f, group));
  if (body.type === 'Feature' && body.geometry) return [{ type: 'Feature', geometry: body.geometry, properties: { ...(body.properties || {}), ...(group && body.properties?._group == null ? { _group: group } : {}) } }];
  if (typeof body.type === 'string' && body.coordinates) return [{ type: 'Feature', geometry: body, properties: group ? { _group: group } : {} }];
  for (const k of ['geojson', 'data', 'result', 'features']) if (body[k] && typeof body[k] === 'object') return toFeatures(body[k], group);
  return Object.entries(body).filter(([, v]) => v && typeof v === 'object').flatMap(([k, v]) => toFeatures(v, k));
}

export const aetem = express.Router();
aetem.get('/aetem/status', need(), (_req, res) => res.json({ enabled: !!SERVER, kinds: KINDS }));
// 문제지 「지형분석」 탭 (map/terrain.js) 이 쓰는 aetem 호출 — /ocoka/* (경로 앞에 /api 없음). 켜짐 여부 · JSON POST 하나.
//   → { ok, status, body, why } (던지지 않는다 — why: 'off' 꺼짐 · 'nodata' 지형 자료 없는 지역 · 'timeout' · 'down' 연결 안 됨 · 'error')
export const aetemOn = () => !!SERVER;
export async function aetemJson(path, payload, ms = TIMEOUT_MS) { // ms = 이 호출만 더 기다릴 때 (접근로 — 보병 · 침투 경로는 수십 초 걸린다)
  if (!SERVER) return { ok: false, status: 503, body: null, why: 'off' };
  try {
    const r = await fetch(SERVER + path, {
      method: 'POST', signal: AbortSignal.timeout(ms),
      headers: { 'content-type': 'application/json', accept: 'application/json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
      body: JSON.stringify(payload)
    });
    const text = await r.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { /* 아래에서 */ }
    if (!r.ok) {
      const detail = body && typeof body.detail === 'string' ? body.detail : text.slice(0, 300);
      console.error(`aetem ${path} ${r.status}: ${detail}`);
      // 지형 자료가 없는 지역: 503 (OCOKA data unavailable) · 500 (자료 범위 밖 — Intersection is empty)
      return { ok: false, status: r.status, body, why: r.status === 503 || /unavailable|Intersection is empty|No such file/i.test(detail) ? 'nodata' : 'error' };
    }
    if (!body || typeof body !== 'object') { console.error(`aetem ${path}: JSON 아님 — ` + text.slice(0, 200)); return { ok: false, status: 502, body: null, why: 'error' }; }
    return { ok: true, status: r.status, body, why: '' };
  } catch (e) {
    const timeout = e.name === 'TimeoutError' || e.name === 'AbortError';
    console.error(`aetem ${path}: ` + (e.cause?.code || e.message));
    return { ok: false, status: timeout ? 504 : 502, body: null, why: timeout ? 'timeout' : 'down' };
  }
}
aetem.post('/aetem/:kind', need(), async (req, res) => {
  const kind = req.params.kind;
  if (!PATHS[kind]) return res.status(404).json({ error: `없는 지형 분석입니다 (${kind})` });
  if (!SERVER) return res.status(503).json({ error: 'aetem 지형 분석 서버가 설정되지 않았습니다 (MDMP_AETEM_SERVER)' });
  const b = req.body || {};
  const bbox = Array.isArray(b.bbox) && b.bbox.length === 4 && b.bbox.every(num) ? b.bbox.map(Number) : null;
  if (!bbox || !(bbox[0] < bbox[2] && bbox[1] < bbox[3])) return res.status(400).json({ error: '분석 범위 (bbox: 서 · 남 · 동 · 북) 가 올바르지 않습니다' });
  // 너무 넓은 범위는 aetem 이 오래 걸린다 — 대대 작전지역 (수십 km) 은 넉넉히 받는다
  if (bbox[2] - bbox[0] > 1.5 || bbox[3] - bbox[1] > 1.5) return res.status(400).json({ error: '분석 범위가 너무 넓습니다 — 지도를 확대한 뒤 다시 분석하세요' });
  const observers = (Array.isArray(b.observers) ? b.observers : []).filter(lngLat).slice(0, 20);
  if (kind === 'viewshed' && !observers.length) return res.status(400).json({ error: '가시권은 관측 지점이 필요합니다' });
  const payload = { bbox, ...(observers.length ? { observers } : {}) };
  for (const k of ['height_m', 'range_m']) if (num(b[k])) payload[k] = b[k];
  if (typeof b.mobility === 'string' && /^[a-z_]{1,20}$/.test(b.mobility)) payload.mobility = b.mobility;
  try {
    const r = await fetch(SERVER + PATHS[kind], {
      method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'content-type': 'application/json', accept: 'application/json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
      body: JSON.stringify(payload)
    });
    const text = await r.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { /* 아래에서 */ }
    if (!r.ok) {
      const why = body && (typeof body.detail === 'string' ? body.detail : typeof body.error === 'string' ? body.error : '');
      return res.status(r.status >= 500 ? 502 : r.status === 404 ? 502 : 400).json({ error: `aetem 지형 분석 오류 (${r.status})${why ? ' — ' + why : ''}` });
    }
    if (!body) return res.status(502).json({ error: 'aetem 응답을 읽을 수 없습니다 (JSON 아님)' });
    res.json({ type: 'FeatureCollection', features: toFeatures(body) });
  } catch (e) {
    const timeout = e.name === 'TimeoutError' || e.name === 'AbortError';
    res.status(timeout ? 504 : 502).json({ error: timeout ? 'aetem 지형 분석 응답 시간 초과' : `aetem 지형 분석 서버에 연결할 수 없습니다 (${e.cause?.code || e.message})` });
  }
});
