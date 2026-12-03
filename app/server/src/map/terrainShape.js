// 문제지 「지형분석」 탭 — aetem 분석 결과를 우리 모양으로 줄이는 순수 함수 (express · DB 없음 — test/terrain.test.js).
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」
//    「aetem의 지형분석을 왜 그대로 못 가져와? … 조금이라도 비슷하긴 해야할 것 아냐」)
//   aetem 지형분석 카드와 같은 구성: 핵심지형 표 (지형명 · 고려사항 · 등급 · 좌표) + 탭마다 「지형 효과」 (요약 문장 · 세부 항목 줄) + 히트맵 범례.
//   숫자는 aetem 이 준 것만 옮긴다 — 지어내지 않는다. 우리에게 없는 것 (aetem 상황 DB 의 적 관측소 · 이동장애물 · 도로 차단) 에 기대는 줄은 뺀다.
import { hillName, ctlOf, inRing as inRingT, TB_TABS, S_KEYS, ROWS_V } from '../../../shared/terrainRows.js';
export const HEAT = ['O', 'C', 'Ob'];        // 히트맵이 있는 탭 (핵심지형 K 는 표식만 · 접근로 A 는 선만 — aetem 의 「접근로 밀도」 는 우리 접근로와 무관해 뺐다)
export const FACT_TABS = ['O', 'C', 'Ob', 'A']; // 「지형 효과」 가 있는 탭 (A = 접근로 줄 — routeFacts)
export const AN_FORMAT = 2;                  // 저장된 분석의 모양 (an.f) — 다르면 화면이 옛 분석으로 보고 다시 돌린다
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const ll = (p) => Array.isArray(p) && p.length >= 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const str = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// 선을 n 점으로 솎는다 (처음 · 끝은 그대로) — aetem 접근로는 수백 ~ 수천 점
export function thin(coords, n) {
  const c = (Array.isArray(coords) ? coords : []).filter(ll);
  if (c.length <= n) return c.map((p) => [p[0], p[1]]);
  return Array.from({ length: n }, (_, i) => c[Math.round(i * (c.length - 1) / (n - 1))]).map((p) => [p[0], p[1]]);
}
// 선 길이 km (대권 거리)
export function lineKm(coords) {
  let m = 0;
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = coords[i - 1], [x2, y2] = coords[i], R = 6371.0088, d = Math.PI / 180;
    const a = Math.sin((y2 - y1) * d / 2) ** 2 + Math.cos(y1 * d) * Math.cos(y2 * d) * Math.sin((x2 - x1) * d / 2) ** 2;
    m += 2 * R * Math.asin(Math.sqrt(a));
  }
  return m;
}

// aetem /ocoka/terrain-facts 응답 → { O|C|Ob: { sum: [문장], rows: [{ label, value }] } }
//   뺀다: 값이 없는 줄 (pending · 미배치) · 적 관측소 / 화력우세·경합 / 적 관측 아래 아군 진지 (적 OP 를 우리가 넘기지 않는다) · 이동장애물·도로 차단 (aetem 상황 DB — 우리에겐 늘 0건)
//   「아군 관측소」 줄 (우리가 넘긴 관측소 후보 목록) 도 뺀다 — 화면이 번호 (OP1 …) 붙은 목록으로 따로 보인다 (사용자 2026-12-03 「제대로 식별되는 정보가 없어」)
const DROP_ROW = /적 관측|화력우세|이동장애물|도로 차단|^아군 관측소$/;
const DROP_SUM = /적 관측 아래|분석 후 요약/;
export function factsOf(body) {
  const out = {};
  for (const k of ['O', 'C', 'Ob']) {
    const rows = (Array.isArray(body?.[k]) ? body[k] : []).filter((r) => r && !r.pending && r.value != null && String(r.value).trim() && !DROP_ROW.test(String(r.label || '')))
      .slice(0, 30).map((r) => ({ label: str(r.label, 60), value: str(r.value, 200) }));
    const sum = (Array.isArray(body?.summary?.[k]) ? body.summary[k] : []).map((s) => str(s, 300).replace(/,\s*이동장애물 \d+건\s*·\s*도로 차단 \d+건/, '')).filter((s) => s && !DROP_SUM.test(s)).slice(0, 6);
    out[k] = { sum, rows };
  }
  return out;
}
// 「관측소 후보」 줄의 값 「OP 1(752m) · 691고지(669m)」 → [{ name, elev }] (넘긴 점 순서 그대로일 때만 — 개수가 다르면 빈 목록)
//   aetem 이 가장 가까운 봉우리 지명 · 해발을 붙여 준다. 지명이 없는 점 (「OP n」) 은 name '' — 해발만 쓴다
export function peakNames(body, n) {
  const row = (Array.isArray(body?.O) ? body.O : []).find((r) => r && /^아군 관측소$/.test(String(r.label || '')) && typeof r.value === 'string');
  const parts = row ? row.value.split(' · ') : [];
  if (!n || parts.length !== n) return [];
  return parts.map((p) => { const m = p.match(/^(.*?)\((\d+(?:\.\d+)?)\s*m\)$/); const name = (m ? m[1] : p).trim(); return { name: /^OP\s*\d+$/.test(name) ? '' : name.slice(0, 40), elev: m ? Number(m[2]) : null }; });
}
// 중요지형지물 후보 (analyze-region features.key_terrain) → 표 행. 지형명 = aetem 지명 · 없으면 봉우리 이름 (해발) · 이름 없는 봉우리는 「752고지」 (사용자 2026-12-03 — 「무명고지 (752 m)」 대신) · 모르면 빈 칸
//   선정 사유 (note) = aetem 이 준 까닭 (「관측우세, 사격우세」) — 교관이 고쳐 쓴다. 등급 = aetem 등급 (1 ~ 4 — 표에는 없다 · 저장만)
//   ring (작전지역) 을 주면 밖의 행에 out (「지역 밖」 꼬리표) · routes 를 주면 ctl (통제 접근로 — 선에서 2 km 안 「A1 · A2」)
export function ktRows(features, names = [], ring = null, routes = []) {
  return (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'Point' && ll(f.geometry.coordinates)).slice(0, 30).map((f, i) => {
    const p = f.properties || {}, nm = names[i] || {}, at = [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])];
    const name = str(p.name, 40) || hillName(nm.name, nm.elev);
    const g = Number(p.grade), ctl = ctlOf(at, routes);
    return { id: 'kt' + (p.kt_id ?? i), name, note: str(p.reason, 200), grade: Number.isInteger(g) && g >= 1 && g <= 4 ? g : 0, ll: at, src: 'auto',
      ...(ctl ? { ctl } : {}), ...(Array.isArray(ring) && ring.length >= 3 && !inRingT(at, ring) ? { out: 1 } : {}) };
  });
}
// 병목 (애로지역) — shapefile 식으로 잘린 키 (candidat_1 · reason_tex · min_width_)
const BN_KIND = { road: '도로', structure: '구조물', terrain: '지형' };
export function bnRows(features) {
  return (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'Point' && ll(f.geometry.coordinates)).slice(0, 60).map((f) => {
    const p = f.properties || {};
    return { ll: [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])], kind: BN_KIND[p.candidat_1] || '', why: str(p.reason_tex, 160) };
  });
}
// 접근로 (analyze-region features.approach — aetem 이 지역에 미리 계산해 둔 경로를 작전지역으로 자른 선) → [{ name, main, km (작전지역 안), total (전체 · 모르면 null), pts (150 점까지) }]
//   폭 · 수용 제대가 있는 접근로는 다시 만드는 중 (사용자 2026-12-03 「접근로는 저거로는 안될텐데」) — 그때까지 화면은 이 선을 「참고용 경로」 로만 보인다
export function routeRows(features) {
  return (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'LineString').slice(0, 6).map((f, i) => {
    const p = f.properties || {}, pts = thin(f.geometry.coordinates, 150).map((q) => [r5(q[0]), r5(q[1])]);
    return { name: '접근로 ' + (i + 1), main: p.route_clas === 'primary', km: Math.round(lineKm(pts) * 10) / 10, total: num(p.path_lengt) ? Math.round(p.path_lengt * 10) / 10 : null, pts };
  }).filter((r) => r.pts.length >= 2);
}
// 접근로 탭의 줄: 요약 한 문장 + 접근로마다 「작전지역 안 n km / 전체 m km」
export function routeFacts(routes) {
  if (!routes.length) return { sum: [], rows: [] };
  const m = routes.filter((r) => r.main).length;
  return { sum: [`접근로 ${routes.length}개 (주 접근로 ${m}개 · 보조 ${routes.length - m}개).`],
    rows: routes.map((r) => ({ label: `${r.name} (${r.main ? '주' : '보조'})`, value: `작전지역 안 ${r.km.toFixed(1)} km` + (num(r.total) ? ` / 전체 ${r.total.toFixed(1)} km` : '') })) };
}
// ── 적 접근로 (사용자 2026-12-03 「접근로는 저거로는 안될텐데」) ─────────────────────────────────────────────
//   전에는 aetem 이 지역에 미리 계산해 둔 선을 작전지역으로 잘라 보였다 — 적이 어디서 오는지 말해 주지 않는다.
//   이제: 출발 = 지도에 놓인 적 기동부대 묶음 (없으면 관심지역의 적 쪽 변) · 도착 = 주방어지역 (없으면 작전지역 한가운데) →
//   aetem 점 대 점 접근로 (map/terrain.js) · 구분 = 주 / 보조 / 침투 · 표 한 행 = 접근로 하나 (A1 …)
export const AV_CLS = ['main', 'sub', 'inf'];
export const AV_ECH = { main: '대대', sub: '중대', inf: '소대' }; // 수용 제대 기본값 — aetem 은 기동 폭을 주지 않는다 (교관이 고친다)
export const AV_ECHS = ['분대', '소대', '중대', '대대', '연대'];
const R = 6371.0088, D2R = Math.PI / 180;
export const kmBetween = (a, b) => 2 * R * Math.asin(Math.sqrt(Math.sin((b[1] - a[1]) * D2R / 2) ** 2 + Math.cos(a[1] * D2R) * Math.cos(b[1] * D2R) * Math.sin((b[0] - a[0]) * D2R / 2) ** 2));
const ringOk = (r) => Array.isArray(r) && r.filter(ll).length >= 3;
// 고리 한가운데 (넓이 중심 — 찌그러진 고리면 꼭짓점 평균)
export function centroid(ring) {
  const r = (Array.isArray(ring) ? ring : []).filter(ll);
  if (!r.length) return null;
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; }
  if (Math.abs(a) < 1e-12) return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  return [x / (3 * a), y / (3 * a)];
}
export function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// 적 기동부대인가 — 보병 · 기갑 · 기계화 · 정찰 (부호 SIDC 의 기능 12xxxx = 기동 · 이름). 포병 · 방공 · 지휘소 · 박격포 · 지원은 뺀다
const ECH_W = { 분대: 0.3, 반: 0.3, 소대: 1, 중대: 3, 대대: 9, 연대: 27, 여단: 27, 사단: 81, 군단: 81 };
export function isManeuver(u) {
  const name = String(u?.unit ?? ''), sidc = String(u?.sidc ?? '');
  if (/mm|포병|포대|방공|박격|지휘|본부|보급|정비|의무|통신|공병|화학|군수/i.test(name)) return false;
  if (/^\d{20}$/.test(sidc)) return sidc.slice(4, 6) === '10' && sidc.slice(10, 12) === '12' && sidc.slice(10, 14) !== '1206';
  return /보병|전차|기갑|기계화|기보|정찰|수색|특공|경보/.test(name);
}
// 적 기동부대를 가까운 것끼리 묶는다 (사이가 linkKm 안이면 한 묶음) → [{ ll, name, w, n }] 무거운 묶음부터.
//   자리 = 대대급 이상이 있으면 가장 큰 부대의 자리 (실제 부대 위치) · 아니면 무게 중심. 이름 = 가장 큰 부대 (+ 「등 n개」)
export function enemyGroups(units, linkKm = 1.5) {
  const us = (Array.isArray(units) ? units : []).filter((u) => u && ll(u.lnglat) && isManeuver(u)).map((u) => ({ p: [Number(u.lnglat[0]), Number(u.lnglat[1])], name: str(u.unit, 30), w: ECH_W[u.echelon] ?? 1 }));
  const g = us.map((_, i) => i);
  const find = (i) => (g[i] === i ? i : (g[i] = find(g[i])));
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) if (kmBetween(us[i].p, us[j].p) <= linkKm) g[find(i)] = find(j);
  const by = new Map();
  us.forEach((u, i) => { const k = find(i); if (!by.has(k)) by.set(k, []); by.get(k).push(u); });
  return [...by.values()].map((m) => {
    const w = m.reduce((s, u) => s + u.w, 0), top = m.reduce((a, u) => (u.w > a.w ? u : a), m[0]);
    const at = top.w >= 9 ? top.p : [m.reduce((s, u) => s + u.p[0] * u.w, 0) / w, m.reduce((s, u) => s + u.p[1] * u.w, 0) / w];
    return { ll: [r5(at[0]), r5(at[1])], name: (top.name || '적 부대') + (m.length > 1 ? ` 등 ${m.length}개` : ''), w: Math.round(w * 10) / 10, n: m.length };
  }).sort((a, b) => b.w - a.w);
}
// 적 쪽 방향 (경위도 평면의 단위 벡터 · km 눈금) — 구역으로: 적지종심지역은 적 쪽 · 후방지역은 반대쪽. 구역이 없으면 적 부대 (종류 무관) 가 있는 쪽. 모르면 null
export function enemyDir({ ao, zones = {}, units = [] }) {
  const c = (r) => (ringOk(r) ? centroid(r) : null);
  const pairs = [[c(zones.mba), c(zones.deep)], [c(zones.rear), c(zones.deep)], [c(zones.rear), c(zones.mba)], [c(zones.mba), c(zones.security)]];
  let [from, to] = pairs.find(([a, b]) => a && b) || [];
  if (!from) {
    const pts = (Array.isArray(units) ? units : []).filter((u) => u && ll(u.lnglat)).map((u) => u.lnglat);
    from = c(ao); to = pts.length ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : null;
  }
  if (!from || !to) return null;
  const k = Math.cos(from[1] * D2R), dx = (to[0] - from[0]) * k, dy = to[1] - from[1], n = Math.hypot(dx, dy);
  return n < 1e-6 ? null : [dx / n, dy / n];
}
// origin 에서 dir 쪽으로 쏜 선이 고리를 (마지막으로) 나가는 점 — 거기서 insetKm 만큼 안쪽 (지형 자료 · 도로에 붙기 쉽게)
export function edgePoint(ring, origin, dir, insetKm = 0.3) {
  if (!ringOk(ring) || !ll(origin) || !dir) return null;
  const k = Math.cos(origin[1] * D2R), r = ring.filter(ll);
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const ax = (a[0] - origin[0]) * k, ay = a[1] - origin[1], bx = (b[0] - origin[0]) * k, by = b[1] - origin[1];
    const ex = bx - ax, ey = by - ay, den = dir[0] * ey - dir[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (ax * ey - ay * ex) / den, s = (ax * dir[1] - ay * dir[0]) / den;
    if (t > 0 && s >= 0 && s <= 1 && (best == null || t > best)) best = t;
  }
  if (best == null) return null;
  const t = Math.max(best * 0.5, best - insetKm / 111.2);
  return [r5(origin[0] + dir[0] * t / k), r5(origin[1] + dir[1] * t)];
}
// 접근로 계획: 어디서 (출발 묶음 최대 2) 어디로 (도착 하나) — { starts: [{ ll, name }], end: { ll, name }, by: 'units' | 'edge' } | null (적 쪽을 알 수 없다)
//   출발: 적 기동부대 묶음 (도착점에서 0.5 km 안은 뺀다) → 없으면 관심지역 (없으면 작전지역) 의 적 쪽 변
//   도착: 주방어지역 한가운데 → 없으면 작전지역 한가운데
export function avenuePlan({ units, ao, aoi, zones = {} }) {
  if (!ringOk(ao)) return null;
  const mba = ringOk(zones.mba) ? centroid(zones.mba) : null;
  const end = { ll: (mba || centroid(ao)).map(r5), name: mba ? '주방어지역' : '작전지역 중앙' };
  const groups = enemyGroups(units).filter((g) => kmBetween(g.ll, end.ll) > 0.5).slice(0, 2);
  if (groups.length) return { starts: groups.map((g) => ({ ll: g.ll, name: g.name })), end, by: 'units' };
  const dir = enemyDir({ ao, zones, units });
  const p = dir && (edgePoint(ringOk(aoi) ? aoi : ao, end.ll, dir) );
  return p && kmBetween(p, end.ll) > 0.5 ? { starts: [{ ll: p, name: ringOk(aoi) ? '관심지역 적 쪽 경계' : '작전지역 적 쪽 경계' }], end, by: 'edge' } : null;
}
// 두 선이 겹치는 정도: a 의 점 가운데 b 에서 nearKm 안에 있는 비율 (0 ~ 1)
export function overlap(a, b, nearKm = 0.12) {
  const A = thin(a, 60), B = thin(b, 120);
  if (!A.length || !B.length) return 0;
  return A.filter((p) => B.some((q) => kmBetween(p, q) <= nearKm)).length / A.length;
}
// 거의 같은 길 (길이의 대부분을 같이 쓰는 후보) 은 앞의 것만 남긴다
export function distinct(routes, share = 0.7) {
  const out = [];
  for (const r of routes) if (!out.some((o) => Math.min(overlap(r.pts, o.pts), overlap(o.pts, r.pts)) >= share)) out.push(r);
  return out;
}
// 구분: 차량 (궤도 · 차륜) 접근로 가운데 비용 (시간) 이 가장 낮은 것 = 주 · 나머지 = 보조 · 도보 은밀 = 침투 → 주 · 보조 · 침투 순서로
export function classify(routes) {
  const veh = routes.filter((r) => r.prof !== 'foot').sort((a, b) => (a.cost ?? a.km) - (b.cost ?? b.km));
  return [...veh.map((r, i) => ({ ...r, cls: i ? 'sub' : 'main' })), ...routes.filter((r) => r.prof === 'foot').map((r) => ({ ...r, cls: 'inf' }))];
}
// 명령서의 적 접근 방향 문장 → { main, sub, inf } (「적 주타격방향: 6번 및 424번 도로 축선 / 적 보조타격방향: … / 적 침투방향: …」 — 없는 것은 '')
export function axesOf(text) {
  const out = { main: '', sub: '', inf: '' };
  for (const part of String(text ?? '').split(/\s*(?:\/|\n|;)\s*/)) {
    const m = part.match(/(주\s*타격\s*방향|주\s*공\s*방향|주\s*접근로|보조\s*타격\s*방향|조공\s*방향|보조\s*접근로|침투\s*방향|침투로)\s*[:：]?\s*(.+)$/);
    if (!m) continue;
    const k = /^주/.test(m[1]) ? 'main' : /^(보조|조공)/.test(m[1]) ? 'sub' : 'inf';
    if (!out[k]) out[k] = str(m[2], 120);
  }
  return out;
}
// 시간 (h) → 「8분」 「2시간 37분」
export const minsText = (min) => (!num(min) || min <= 0 ? '' : min < 60 ? `${Math.max(1, Math.round(min))}분` : `${Math.floor(Math.round(min) / 60)}시간${Math.round(min) % 60 ? ` ${Math.round(min) % 60}분` : ''}`);
// aetem 접근로 선 (FeatureCollection 의 kind: approach) → 표 행의 재료 { pts, km, min, cost, w? (도로 최소 폭 m) }
export function approachOf(feature) {
  const g = feature?.geometry, p = feature?.properties || {};
  if (g?.type !== 'LineString' || p.kind !== 'approach') return null;
  const pts = thin(g.coordinates, 120).map((q) => [r5(q[0]), r5(q[1])]);
  if (pts.length < 2) return null;
  return { pts, km: num(p.length_km) ? Math.round(p.length_km * 10) / 10 : Math.round(lineKm(pts) * 10) / 10, min: num(p.travel_time_h) ? Math.round(p.travel_time_h * 60) : null, cost: num(p.total_cost) ? p.total_cost : null, ...(num(p.road_min_width_m) ? { w: p.road_min_width_m } : {}) };
}
// 손으로 찍은 두 점을 잇는 곧은 접근로 (aetem 이 없거나 지형 자료 밖)
export const straight = (from, to) => ({ pts: [[r5(from[0]), r5(from[1])], [r5(to[0]), r5(to[1])]], km: Math.round(kmBetween(from, to) * 10) / 10, min: null, cost: null });
// terrain-facts 의 접근로별 줄 → 표의 「하천 도하」 · 「은폐 / 노출」 칸. labels = 넘긴 접근로 이름 (A1 …) 순서
export function factCols(body, labels) {
  const find = (k, lb, re) => (Array.isArray(body?.[k]) ? body[k] : []).find((r) => r && !r.pending && r.value != null && String(r.label || '').startsWith(lb + ' ') && re.test(String(r.label)));
  return labels.map((lb) => ({ river: str(find('Ob', lb, /하천 도하/)?.value, 20), cover: str(find('C', lb, /은폐 구간\s*\/\s*노출 구간/)?.value, 40) }));
}

// 저장 (brief.ipb.terrain 의 kt · ktGone · av · avGone · an) — 정해진 칸만 · 크기 제한 (server tasks/author.js ipbOf 가 부른다). 히트맵 그림은 여기 없다 (파일 — map/terrain.js)
const pt = (p) => (ll(p) ? [r5(Number(p[0])), r5(Number(p[1]))] : null);
// 표 저장: 행 40개 · 칸마다 길이 제한 · 고친 칸 (ed) 은 아는 이름만 · 모르는 것은 버린다
const SRC = ['auto', 'hand', 'ord'], CELL = 160, TB_ED = ['loc', 'an', 'blue', 'red', 'use'], KT_ED = ['name', 'note', 'ctl', 'mgrs', 'll', 'blue', 'red'];
const idOf = (x) => String(x ?? '').replace(/[^\w-]/g, '').slice(0, 32);
const edSave = (ed, all) => { if (ed === 1 || ed === true) return 1; const l = Array.isArray(ed) ? [...new Set(ed.filter((f) => all.includes(f)))] : []; return l.length ? l : null; };
const cut = (x, n) => String(x ?? '').slice(0, n);
export function tbSave(tb) {
  const out = {};
  for (const k of TB_TABS) {
    const t = tb?.[k];
    if (!t || typeof t !== 'object') continue;
    out[k] = {
      rows: (Array.isArray(t.rows) ? t.rows : []).slice(0, 40).map((r, i) => {
        const p = pt(r?.ll), ed = edSave(r?.ed, TB_ED);
        return { id: idOf(r?.id) || 'r' + i, k: ['op', 'rt', 'bn', 'x'].includes(r?.k) ? r.k : 'x', src: SRC.includes(r?.src) ? r.src : 'hand', loc: cut(r?.loc, 60), an: cut(r?.an, 240), blue: cut(r?.blue, CELL), red: cut(r?.red, CELL), use: cut(r?.use, CELL),
          ...(p ? { ll: p } : {}), ...(r?.out ? { out: 1 } : {}), ...(ed ? { ed } : {}) };
      }),
      gone: (Array.isArray(t.gone) ? t.gone : []).slice(0, 80).map(idOf).filter(Boolean)
    };
  }
  if (tb?.S && typeof tb.S === 'object') out.S = Object.fromEntries(S_KEYS.filter((k) => tb.S[k] && typeof tb.S[k] === 'object').map((k) => { const ed = edSave(tb.S[k].ed, ['fact', 'blue', 'red']); return [k, { fact: cut(tb.S[k].fact, 400), blue: cut(tb.S[k].blue, CELL), red: cut(tb.S[k].red, CELL), ...(ed ? { ed } : {}) }]; }));
  if (tb?.concl && typeof tb.concl === 'object') { const ed = edSave(tb.concl.ed, ['good', 'bad', 'key', 'etc']); out.concl = { good: cut(tb.concl.good, 200), bad: cut(tb.concl.bad, 200), key: cut(tb.concl.key, 200), etc: cut(tb.concl.etc, 1200), ...(ed ? { ed } : {}) }; }
  if (tb?.mig) out.mig = 1;
  // AI 가 그 표를 채운 분석 (an.v) — 화면을 다시 열 때 또 부르지 않게
  if (tb?.ai && typeof tb.ai === 'object') out.ai = Object.fromEntries([...TB_TABS, 'K', 'S'].filter((k) => Number.isFinite(Number(tb.ai[k])) && Number(tb.ai[k]) > 0).map((k) => [k, Number(tb.ai[k])]));
  return out;
}
const factSave = (f) => ({ sum: (Array.isArray(f?.sum) ? f.sum : []).slice(0, 6).map((s) => String(s ?? '').slice(0, 300)), rows: (Array.isArray(f?.rows) ? f.rows : []).slice(0, 30).map((r) => ({ label: String(r?.label ?? '').slice(0, 60), value: String(r?.value ?? '').slice(0, 200) })) });
export function terrainSave(v) {
  const out = {};
  if (Array.isArray(v?.kt)) out.kt = v.kt.slice(0, 40).map((r, i) => {
    const g = Number(r?.grade), p = pt(r?.ll);
    const ed = edSave(r?.ed, KT_ED);
    return { id: String(r?.id ?? '').replace(/[^\w-]/g, '').slice(0, 24) || 'k' + i, name: String(r?.name ?? '').slice(0, 40), note: String(r?.note ?? '').slice(0, 200), grade: Number.isInteger(g) && g >= 0 && g <= 4 ? g : 0,
      mgrs: String(r?.mgrs ?? '').slice(0, 24), ...(p ? { ll: p } : {}), src: SRC.includes(r?.src) ? r.src : 'hand', ...(ed ? { ed } : {}),
      // 표 칸 (사용자 2026-12-03 「서식 영역도 문제야」): 통제 접근로 · 아군 점령 시 · 적 점령 시 · 「지역 밖」
      ...(r?.ctl ? { ctl: String(r.ctl).slice(0, 40) } : {}), ...(r?.blue ? { blue: String(r.blue).slice(0, CELL) } : {}), ...(r?.red ? { red: String(r.red).slice(0, CELL) } : {}), ...(r?.out ? { out: 1 } : {}) };
  });
  // 표 (관측·사계 · 은폐·엄폐 · 장애물 의 행 + 지운 자동 행 · 종합 다섯 행 · 지형 평가 결론 · 메모를 옮겼는지) — shared/terrainRows.js
  if (v?.tb && typeof v.tb === 'object') out.tb = tbSave(v.tb);
  if (Array.isArray(v?.ktGone)) out.ktGone = v.ktGone.slice(0, 80).map((x) => String(x).replace(/[^\w-]/g, '').slice(0, 24)).filter(Boolean);
  // 접근로 표 (A1 …) — 행마다 선 (120 점까지)
  if (Array.isArray(v?.av)) out.av = v.av.slice(0, 8).map((r, i) => {
    const pts = (Array.isArray(r?.pts) ? r.pts : []).slice(0, 120).map(pt).filter(Boolean), km = Number(r?.km), min = Number(r?.min), w = Number(r?.w);
    return { id: String(r?.id ?? '').replace(/[^\w-]/g, '').slice(0, 24) || 'a' + i, cls: AV_CLS.includes(r?.cls) ? r.cls : 'sub', from: String(r?.from ?? '').slice(0, 40), to: String(r?.to ?? '').slice(0, 40),
      km: Number.isFinite(km) && km >= 0 ? Math.round(km * 10) / 10 : 0, ...(Number.isFinite(min) && min > 0 ? { min: Math.round(min) } : {}), river: String(r?.river ?? '').slice(0, 20), cover: String(r?.cover ?? '').slice(0, 40),
      ech: String(r?.ech ?? '').slice(0, 10), prof: ['tracked', 'foot', 'line'].includes(r?.prof) ? r.prof : 'line', ...(Number.isFinite(w) && w > 0 ? { w: Math.round(w * 10) / 10 } : {}), pts, src: r?.src === 'auto' ? 'auto' : 'hand', ...(r?.ed ? { ed: 1 } : {}) };
  }).filter((r) => r.pts.length >= 2);
  if (Array.isArray(v?.avGone)) out.avGone = v.avGone.slice(0, 40).map((x) => String(x).replace(/[^\w-]/g, '').slice(0, 24)).filter(Boolean);
  const a = v?.an;
  if (a && typeof a === 'object') {
    const heat = {};
    for (const k of HEAT) {
      const h = a.heat?.[k], b = h?.b;
      if (!h || !Array.isArray(b) || b.length !== 4 || !b.every(num) || !(b[0] < b[2] && b[1] < b[3])) continue;
      heat[k] = { ...(h.title ? { title: String(h.title).slice(0, 30) } : {}), b: b.map(Number), legend: (Array.isArray(h.legend) ? h.legend : []).slice(0, 8).filter((x) => x && typeof x.color === 'string' && /^[#\w(),.\s%]{1,40}$/.test(x.color)).map((x) => ({ color: x.color, label: String(x.label ?? '').slice(0, 40) })) };
    }
    out.an = {
      at: String(a.at ?? '').slice(0, 30), ring: String(a.ring ?? '').slice(0, 40), v: Number.isFinite(Number(a.v)) ? Number(a.v) : 0, f: Number(a.f) === AN_FORMAT ? AN_FORMAT : 0, heat,
      ...(Number(a.rv) === ROWS_V ? { rv: ROWS_V } : {}), ...(a.obLine ? { obLine: String(a.obLine).slice(0, 80) } : {}), // 표 행의 모양 · 장애물 표 위 한 줄
      facts: Object.fromEntries(FACT_TABS.map((k) => [k, factSave(a.facts?.[k])])),
      ops: (Array.isArray(a.ops) ? a.ops : []).slice(0, 12).map((o) => ({ ll: pt(o?.ll), name: String(o?.name ?? '').slice(0, 40) })).filter((o) => o.ll),
      bn: (Array.isArray(a.bn) ? a.bn : []).slice(0, 30).map((o) => ({ ll: pt(o?.ll), kind: String(o?.kind ?? '').slice(0, 10), why: String(o?.why ?? '').slice(0, 160) })).filter((o) => o.ll),
      routes: (Array.isArray(a.routes) ? a.routes : []).slice(0, 6).map((r) => ({ name: String(r?.name ?? '').slice(0, 20), main: !!r?.main, km: Number.isFinite(Number(r?.km)) ? Number(r.km) : 0, pts: (Array.isArray(r?.pts) ? r.pts : []).slice(0, 150).map(pt).filter(Boolean) })).filter((r) => r.pts.length >= 2),
      ...(a.avBy ? { avBy: String(a.avBy).slice(0, 10) } : {})
    };
  }
  return out;
}
