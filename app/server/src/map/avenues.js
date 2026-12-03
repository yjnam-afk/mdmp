// 문제지 「접근로」 탭 — 기동로에서 접근로를 만든다 (사용자 2026-12-03 「접근로는 저거로는 안될텐데」 「지도상 접근로는 정말 저거 하나일까」
//   「접근로의 개념을 봤을 땐 저거는 잘못 나온거 같음」 「접근로는 따로 보여줘야 하는 정보가 많지 않나? 다른 오코카랑 같이 탭으로 묶여도 되나」 「접근로는 여전히..」).
//   접근로는 최소 비용 선이 아니라, 통합장애물도 (통행불가 · 제한 · 양호) 에서 찾은 기동로 (통행불가 지형 사이의 틈 — 폭이 수용 제대를 정한다) 를 묶은 것이다.
//   (사용자 2026-12-03 「접근로는 보병 기계병 등등등 따로 해야지」) 부대 유형마다 따로 만든다 — 장애물 분류 · 출발 부대 · 기동로 · 접근로 · 밑그림이 유형마다 다르다:
//     trk  기갑 · 기계화 (궤도) = aetem Ob 층 (궤도차량 통행 기준) · 출발 = 적 전차 · 기계화 부대
//     foot 도보 보병            = 표고 경사 + 평지의 궤도 통행불가 (하천 · 저수지 · 건물) · 숲은 지난다 · 출발 = 적 보병 부대 · 침투로 (은폐 우선 한 줄) 는 여기에만
//     차륜은 만들지 않는다 — aetem 이 주는 그림에 도로 · 토지피복이 따로 없어 (궤도 등급 4색 · 은폐 4색 · 표고뿐) 차륜 통행 등급을 정직하게 만들 수 없다. 공중 접근로도 자료가 없다.
//   POST /api/tasks/:id/avenues/analyze { widths?, slope?, force? } (교관 · 공개 전 과제)
//     ① 출발 = 지도에 놓인 그 유형의 적 기동부대 (brief.enemyUnits — 그 유형이 없으면 모든 기동부대 · 부대 자리가 없으면 관심지역의 적 쪽 변) · 도착 = 주방어지역의 적에게서 먼 쪽 30 % (없으면 책임지역 한가운데).
//        공격 과제는 뒤집는다: 아 책임지역의 적에게서 먼 쪽 → 적 기동부대 (목표)
//     ② aetem /ocoka/analyze-region (출발 · 구역을 덮는 사각형 · 그림 포함 — 한 번) → 장애물 (Ob) · 은폐 (C) · 표고 그림
//     ③ 유형마다: 기동로 (폭 · 애로) → 접근로 묶음 → 넓은 화살표 띠 (map/corridor.js)
//     ④ 접근로마다 관측 · 은폐 · 하천 도하 (aetem /ocoka/terrain-facts — 중심선을 넘긴다) · 통제 지형 (지형분석 표의 중요지형지물 가운데 2 km 안에서 내려다보는 것) · 애로 (가장 좁은 곳 — 폭 · MGRS)
//     ⑤ 주 / 보조 / 침투 = 명령서의 타격방향 문장이 이름 붙인 도로 · 지명 (명령서가 적은 좌표) 과 가까운 접근로가 먼저 · 맞는 것이 없으면 지형 순위 「지형 기준」 (shared/avenueRows.js labelGroups)
//     → { ok: true, v, rows (기준 폭으로 제대 · 구분 · 번호를 붙인 표 행), hq (명령서의 타격방향 문장 원문), miss (좌표가 없어 못 맞춘 축선 이름), types { trk: { ok, why }, foot } }
//        | { ok: false, why: 'off' | 'nodata' | 'timeout' | 'down' | 'error' | 'noring' | 'noenemy' | 'noroute', hq, axes (명령서가 이름 붙인 축선 — 도형 없는 행) }
//     기동로 계산 결과는 파일에 둔다 (<data>/terrain/<과제>/avenues.<v>.json) — 기준 폭만 바꾸면 그림을 다시 받지 않고 제대 · 구분만 다시 붙인다 (입력이 같으면 같은 파일).
//     aetem 호출은 정해진 시간 안에서만 기다리고, 하나가 실패해도 (terrain-facts) 나머지 결과는 돌려준다. 화면은 저장할 것만 brief.ipb.avenue 에 넣는다 (tasks/author.js ipbOf).
//   POST /api/tasks/:id/avenues/draft { rows } (교관) — 「적 이용 · 아군 대응」 칸 (사내 AI · 행의 숫자 + 명령서 글만 · 40자) → { cells: { <행의 g>: { enemyUse, blueCounter } } } (AI 가 꺼져 있으면 빈 객체)
//   GET  /api/tasks/:id/avenues/geo · /avenues/underlay?t=trk|foot — 지도 도형 (JSON) · 유형의 밑그림 (통행불가 · 제한 2색 PNG). 교관 · 문제지를 읽을 수 있는 학생 (교관이 접근로 탭을 「문제지에 넣기」 했을 때만)
//   좌표: aetem 그림은 EPSG:5186 사각형이다 — 5186 ↔ WGS84 변환으로 그림의 네 모서리 (quad) 를 내어 지도가 그 네 점에 편다 (경위도 사각형에 그대로 펴면 모서리에서 100 m 넘게 어긋난다).
// 환경 변수: MDMP_AETEM_EXTENT='서,남,동,북' — aetem 지형 자료의 범위 (기본 = 평창 자료. 범위에 걸친 요청은 그림과 좌표가 어긋나 오므로 범위 안으로 잘라 보낸다)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, P } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { need } from '../accounts/session.js';
import { taskOf, syncStatus, canReadOrder, isBeforeOpen } from '../tasks/model.js';
import { aetemOn, aetemJson } from './aetem.js';
import { decodePng, encodePng } from './png.js';
import { gridGeom, classify, fillPoly, prepare, findCorridors, groupCorridors, stations, bandOf, headOf, infiltration, lineOf, snap, slopeGrid, footClass, OB_COLORS, C_COLORS, PARAMS, PARAMS_FOOT } from './corridor.js';
import { gridPoints } from '../hq/orderGeo.js';
import { toMgrs } from '../grading/drawText.js';
import { chat, parseJSON, compareEnabled, llmUp } from '../grading/compare.js';
import { ipbSystem, source } from '../hq/ipbDraft.js';
import { autoRows, widthsOf, slopeOf, hqQuote, axisRows, axisNames, axisKey, axisTokens, cleanCell, avLabel, typeOf, AV_CELL, AV_ECH, AV_TYPES } from '../../../shared/avenueRows.js';

const ALGO = 5; // 계산 방식이 바뀌면 올린다 — 저장된 기동로 결과를 다시 만든다
// aetem 지형 자료 범위 (2026-12-03 aetem 사본의 GeoTIFF 머리글: 평창 31.1 × 16.4 km). 안쪽으로 조금 줄여 쓴다 — 5186 사각형의 경위도 외접 상자라 모서리가 자료 밖일 수 있다
const EXTENT = (() => { const v = String(process.env.MDMP_AETEM_EXTENT || '').split(',').map(Number); return v.length === 4 && v.every(Number.isFinite) && v[0] < v[2] && v[1] < v[3] ? v : [128.2312, 37.5192, 128.5864, 37.6623]; })();
const INSET = [0.007, 0.004];
const dirOf = (taskId) => path.join(DATA_DIR, 'terrain', String(Number(taskId)));
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const isLL = (p) => Array.isArray(p) && p.length >= 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const within = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(() => res({ ok: false, why: 'timeout', body: null }), ms))]);
const mgrs = (ll) => { const m = toMgrs(ll[0], ll[1], 5, true); return m || ''; };

// 적 기동부대인가 — 보병 · 기갑 · 기계화 · 정찰 (SIDC 의 기능 12xxxx = 기동 · 이름). 포병 · 방공 · 지휘소 · 박격포 · 지원은 뺀다
export function isManeuver(u) {
  const name = String(u?.unit ?? ''), sidc = String(u?.sidc ?? '');
  if (/mm|포병|포대|방공|박격|지휘|본부|보급|정비|의무|통신|공병|화학|군수/i.test(name)) return false;
  if (/^\d{20}$/.test(sidc)) return sidc.slice(4, 6) === '10' && sidc.slice(10, 12) === '12' && sidc.slice(10, 14) !== '1206';
  return /보병|전차|기갑|기계화|기보|정찰|수색|특공|경보/.test(name);
}
const ECH_W = { 분대: 0.3, 반: 0.3, 소대: 1, 중대: 3, 대대: 9, 연대: 27, 여단: 27, 사단: 81, 군단: 81 };
const km = (p, q) => { const k = Math.cos(p[1] * Math.PI / 180) * 111.32; return Math.hypot((p[0] - q[0]) * k, (p[1] - q[1]) * 110.57); };
// 가까운 부대끼리 묶는다 (사이 linkKm 안) → [{ ll, name, n }] 무거운 묶음부터. 자리 = 가장 큰 부대 (대대급 이상) 의 자리 · 아니면 무게 중심. 지도의 E1 … 표식
export function unitGroups(units, linkKm = 0.8) {
  const us = units.map((u) => ({ p: u.lnglat, name: String(u.unit || '').slice(0, 30), w: ECH_W[u.echelon] ?? 1 }));
  const g = us.map((_, i) => i), find = (i) => (g[i] === i ? i : (g[i] = find(g[i])));
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) if (km(us[i].p, us[j].p) <= linkKm) g[find(i)] = find(j);
  const by = new Map(); us.forEach((u, i) => { const k = find(i); if (!by.has(k)) by.set(k, []); by.get(k).push(u); });
  return [...by.values()].map((m) => {
    const w = m.reduce((s, u) => s + u.w, 0), top = m.reduce((a, u) => (u.w > a.w ? u : a), m[0]);
    const at = top.w >= 9 ? top.p : [m.reduce((s, u) => s + u.p[0] * u.w, 0) / w, m.reduce((s, u) => s + u.p[1] * u.w, 0) / w];
    return { ll: [r5(at[0]), r5(at[1])], name: (top.name || '적 부대') + (m.length > 1 ? ` 등 ${m.length}개` : ''), w, n: m.length };
  }).sort((a, b) => b.w - a.w);
}
// 과제에서 계산 재료를 모은다: 책임지역 · 구역 · 관심지역 · 적 부대 → { sector, zones: { mba, rear, deep, security }, aoi, enemy (기동부대), all (모든 적 부대) }
export function situationOf(t) {
  const br = P(t.brief, {}), shapes = P(t.hq_bundle, {})?.drawing?.shapes || [];
  const ring = (s) => (Array.isArray(s?.points) ? s.points.filter(isLL).map((p) => [Number(p[0]), Number(p[1])]) : []);
  const polys = shapes.filter((s) => s && s.type === 'polygon' && /^ipb_/.test(String(s.layer || ''))).map((s) => ({ id: String(s.id || ''), pts: ring(s) })).filter((s) => s.pts.length >= 3);
  const zone = (k) => polys.filter((s) => s.id.startsWith(`auto-z-${k}-`)).map((s) => s.pts);
  const ao = polys.find((s) => s.id === 'auto-z-ao') || polys.find((s) => /^auto-fig-ao/.test(s.id) && !/aoi/.test(s.id));
  const all = (Array.isArray(br.enemyUnits) ? br.enemyUnits : []).filter((u) => u && isLL(u.lnglat)).map((u) => ({ unit: String(u.unit || ''), echelon: String(u.echelon || ''), sidc: String(u.sidc || ''), lnglat: [Number(u.lnglat[0]), Number(u.lnglat[1])] }));
  return { sector: polys.find((s) => s.id === 'auto-z-sector')?.pts || ao?.pts || null, zones: { mba: zone('mba'), rear: zone('rear'), deep: zone('deep'), security: zone('security') },
    aoi: polys.find((s) => s.id === 'auto-z-aoi' || s.id === 'auto-fig-aoi')?.pts || null, enemy: all.filter(isManeuver), all, atk: t.type === 'atk', kt: Array.isArray(br.ipb?.terrain?.kt) ? br.ipb.terrain.kt : [], ops: Array.isArray(br.ipb?.terrain?.an?.ops) ? br.ipb.terrain.an.ops : [] };
}
// 분석할 사각형 [서, 남, 동, 북]: 출발 · 구역을 덮고 여유 1.5 km — 지형 자료 범위 안으로 자른다 (범위 밖이면 null)
export function coverBox(pts, marginKm = 1.5, extent = EXTENT) {
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), mx = marginKm / 88.2, my = marginKm / 111;
  const b = [Math.max(Math.min(...xs) - mx, extent[0] + INSET[0]), Math.max(Math.min(...ys) - my, extent[1] + INSET[1]), Math.min(Math.max(...xs) + mx, extent[2] - INSET[0]), Math.min(Math.max(...ys) + my, extent[3] - INSET[1])];
  return b[2] - b[0] > 0.01 && b[3] - b[1] > 0.008 && b[2] - b[0] < 0.8 && b[3] - b[1] < 0.6 ? b.map((v) => Math.round(v * 1e5) / 1e5) : null;
}
const inBox = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const PNG = 'data:image/png;base64,';
const pngOf = (l) => (typeof l?.png === 'string' && l.png.startsWith(PNG) ? decodePng(Buffer.from(l.png.slice(PNG.length), 'base64')) : null);

// 밑그림 = 그 유형의 통합장애물도: 통행불가 (등급 4) · 통행제한 (등급 3) 두 색 — 볼록 껍질 (출발 · 구역 + 여유) 밖은 투명. 알파를 그림에 넣는다 (지도 층 불투명도 1 · 45 % 이하)
export const UNDERLAY = [{ color: '#B42318', rgba: [180, 35, 24, 108] }, { color: '#F79009', rgba: [247, 144, 9, 74] }];
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
export function underlayPng(cls, G, keepPts, padM = 900) {
  const { W, H } = G, mask = new Uint8Array(W * H), hp = hull(keepPts);
  if (hp.length >= 3) {
    const cx = hp.reduce((s, p) => s + p[0], 0) / hp.length, cy = hp.reduce((s, p) => s + p[1], 0) / hp.length, pad = padM / G.px;
    fillPoly(mask, W, H, hp.map((p) => { const d = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [p[0] + (p[0] - cx) / d * pad, p[1] + (p[1] - cy) / d * pad]; }));
  } else mask.fill(1);
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { const c = cls[i] === 4 ? UNDERLAY[0].rgba : cls[i] === 3 ? UNDERLAY[1].rgba : null; if (c && mask[i]) out.set(c, i * 4); }
  return encodePng(W, H, out);
}

// terrain-facts 의 접근로별 줄 → { o, c, ob } 글 (aetem 이 준 숫자 · 지명만 — 없으면 빈 칸)
export function factsFor(body, lb) {
  const find = (k, re) => { const r = (Array.isArray(body?.[k]) ? body[k] : []).find((x) => x && !x.pending && x.value != null && String(x.value).trim() && String(x.label || '').startsWith(lb + ' ') && re.test(String(x.label))); return r ? String(r.value).replace(/\s+/g, ' ').trim().slice(0, 70) : ''; };
  const see = find('O', /관측 구간/), dead = find('O', /사각 구간/), cov = find('C', /은폐 구간\s*\/\s*노출 구간/), long = find('C', /최장 노출/), river = find('Ob', /하천 도하/), pass = find('Ob', /고개 통과/);
  const sm = see.match(/^([\d.]+\s*km)\s*\/\s*([\d.]+\s*km)$/), cm = cov.match(/^([\d.]+\s*km)\s*\/\s*([\d.]+\s*km)$/);
  return {
    o: [see && (sm ? `관측소 후보에서 보이는 구간 ${sm[1]} / 전체 ${sm[2]}` : `관측 구간 ${see}`), dead && `사각 ${dead}`].filter(Boolean).join(' · '),
    c: [cov && (cm ? `은폐 ${cm[1]} / 노출 ${cm[2]}` : cov), long && `최장 노출 ${long}`].filter(Boolean).join(' · '),
    ob: [river && !/^0\s*회$/.test(river) && `하천 도하 ${river}`, pass && pass !== '없음' && `고개 통과 ${pass}`].filter(Boolean).join(' · ')
  };
}
// 통제 지형: 지형분석 표의 중요지형지물 (K 번호 = 그 표의 순서) 가운데 중심선에서 nearKm 안이고 중심선보다 높은 것 (가까운 것부터 4개)
export function controlling(kt, axisLL, elevAt, nearKm = 2, upM = 30) {
  return (Array.isArray(kt) ? kt : []).map((r, i) => {
    if (!isLL(r?.ll)) return null;
    let best = Infinity, at = null; for (const p of axisLL) { const d = km(r.ll, p); if (d < best) { best = d; at = p; } }
    if (best > nearKm) return null;
    const hk = elevAt(r.ll), ha = at ? elevAt(at) : null;
    if (num(hk) && num(ha) && hk - ha < upM) return null; // 내려다보지 못한다
    return { n: 'K' + (i + 1), name: String(r.name || '').slice(0, 40), ll: [r5(r.ll[0]), r5(r.ll[1])], d: best };
  }).filter(Boolean).sort((a, b) => a.d - b.d).slice(0, 4).map(({ d, ...x }) => x);
}

// ── 명령서 축선과 맞추기 (주 / 보조 / 침투는 지형이 아니라 명령서가 먼저다 — 지형만으로는 가장 넓은 골짜기가 주로 나오는데 명령서의 주타격방향은 다른 축선이었다) ──
// 명령서 글이 좌표와 함께 적은 도로 · 지명: 「424번 도로(DG4262□~DG4665□)」 「방축동길(DG4563□~DG4863□)」 「그린힐(DG48236410□)」 → Map 이름 낱말 → [[lng, lat] …] (도로 = 두 끝 · 지명 = 한 점)
//   도로 이름 자료는 앱에 없다 (aetem API 도 주지 않는다) — 명령서가 스스로 적은 좌표만 쓴다. 좌표가 없는 이름 (「후군동길」) 은 맞추지 못한다 (miss 로 알린다)
export function orderPlaces(text) {
  const out = new Map();
  for (const m of String(text ?? '').matchAll(/([가-힣A-Za-z0-9]{1,12}(?:\s?도로)?)\s*\(([^()]{4,48})\)/g)) {
    const key = axisKey(m[1]), pts = gridPoints(m[2]);
    if (key.length < 2 || !pts.length) continue;
    if (!out.has(key) || pts.length > out.get(key).length) out.set(key, pts.slice(0, 6));
  }
  return out;
}
// 명령서 축선 [{ cls, name (도로 · 지명 낱말), pts }] + 좌표가 없어 못 맞춘 이름 miss. memo = 문제지 지형분석의 접근로 글 (「적 주타격방향: … / 적 보조타격방향: …」) · hq = 타격방향 문장 원문
export function orderAxes(order, memo, hq) {
  // 명령서 원문 문장이 먼저 · 거기서 못 읽은 구분만 문제지 글 (사내 AI 가 명령서에서 옮긴 것) 에서
  const names = { ...axisNames(memo), ...axisNames(hq) }, places = orderPlaces(order), axes = [], miss = [];
  for (const cls of ['main', 'sub', 'inf']) for (const tok of axisTokens(names[cls])) {
    const pts = places.get(tok);
    if (pts) axes.push({ cls, name: tok, pts }); else if (!miss.includes(tok)) miss.push(tok);
  }
  return { axes, miss: miss.filter((n) => !axes.some((a) => a.name === n)), names };
}
const segKm = (p, a, b) => { // 점 p 에서 선분 a-b 까지 (km · 평면 근사)
  const k = Math.cos(p[1] * Math.PI / 180) * 111.32, ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * 110.57, bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * 110.57;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + dx * t, ay + dy * t);
};
// 접근로 중심선 가운데 축선 (점들을 이은 선 · 한 점이면 그 점) 에서 tolKm 안에 있는 비율 (0 ~ 1). 명령서 좌표는 1 km 칸이라 넉넉히 잡는다
export function axisShare(lineLL, pts, tolKm = 0.6) {
  if (!lineLL?.length || !pts?.length) return 0;
  let n = 0;
  for (const p of lineLL) { let d = Infinity; if (pts.length === 1) d = km(p, pts[0]); else for (let i = 1; i < pts.length; i++) d = Math.min(d, segKm(p, pts[i - 1], pts[i])); if (d <= tolKm) n++; }
  return n / lineLL.length;
}
// 접근로 하나에 가장 잘 맞는 명령서 축선 (비율 minShare 이상 · 같으면 주 → 보조 → 침투) → { cls, name, share } | null
export function matchAxis(lineLL, axes, minShare = 0.3) {
  let best = null;
  for (const a of axes || []) { const share = axisShare(lineLL, a.pts); if (share >= minShare && (!best || share > best.share + 1e-9)) best = { cls: a.cls, name: a.name, share }; }
  return best && { ...best, share: Math.round(best.share * 100) / 100 };
}

// ── 부대 유형 ──
// 적 기동부대의 유형: 궤도 (전차 · 기갑 · 기계화 — SIDC 기능 1205 · 121102 · 이름) | 도보 (그 밖의 기동부대 — 보병 · 정찰 …). 기동부대가 아니면 null
export function unitKind(u) {
  if (!isManeuver(u)) return null;
  const name = String(u?.unit ?? ''), sidc = String(u?.sidc ?? '');
  if (/전차|기갑|기계화|기보|장갑/.test(name) || (/^\d{20}$/.test(sidc) && (sidc.slice(10, 14) === '1205' || sidc.slice(10, 16) === '121102'))) return 'trk';
  return 'foot';
}
const LEGEND = {
  trk: ['통행불가 (궤도 NO-GO)', '통행제한 (SLOW-GO)'],
  foot: (s) => [`통행불가 (경사 ${s.no} % 초과 · 하천 · 건물)`, `통행제한 (경사 ${s.go} ~ ${s.no} %)`]
};

// 받은 그림 (장애물 · 은폐 · 표고) 과 과제 재료로 유형마다 기동로 · 접근로 묶음 · 도형 · 밑그림을 만든다 (aetem 을 부르지 않는다 — 시험 · 조사 스크립트가 직접 부를 수 있다).
//   R = { box, ob, cc, dem } (decodePng 결과) · opt = { slope { go, no }, axes (orderAxes) }
//   → { ok, G, by, groups (표 재료 — 유형 t 포함), types: { trk: { ok, why?, by, side, legend, starts, avenues }, foot: … }, pngs: { trk, foot } } | { ok: false, why }
export async function analyse(R, S, opt = {}) {
  const { box, ob, cc, dem } = R, atk = S.atk, slope = slopeOf(opt.slope), axes = opt.axes || [];
  const G = gridGeom(box, ob.width, ob.height), { W, H } = G, N = W * H;
  // 그림이 요청한 사각형과 같은 모양인지 (자료 범위에 걸치면 잘린 그림이 온다 — 좌표가 어긋난다)
  if (Math.abs(G.dx / G.dy - 1) > 0.03) { console.error(`접근로: 그림 ${W}×${H} 이 요청 사각형과 맞지 않습니다 (자료 범위에 걸침)`); return { ok: false, why: 'nodata' }; }
  const obCls = classify(ob.data, W, H, OB_COLORS).cls;
  let known = 0; for (let i = 0; i < N; i++) if (obCls[i]) known++;
  if (known < N * 0.5) return { ok: false, why: 'nodata' };
  const same = (p) => p && p.width === W && p.height === H;
  const C = same(cc) ? classify(cc.data, W, H, C_COLORS).cls : null;
  let elev = null; if (same(dem)) { elev = new Float32Array(N); for (let i = 0; i < N; i++) elev[i] = (dem.data[i * 4] * 256 + dem.data[i * 4 + 1]) * 0.1; }
  const px = (ll) => G.toPx(ll[0], ll[1]);
  const maskOf = (rings) => { const m = new Uint8Array(N); for (const r of rings) fillPoly(m, W, H, r.map(px)); return m; };
  const centre = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  const far = (mask, from, share) => { // 마스크 가운데 from (칸 좌표) 에서 먼 쪽 share 만큼
    const ds = []; for (let i = 0; i < N; i++) if (mask[i]) ds.push(Math.hypot(i % W - from[0], Math.floor(i / W) - from[1]));
    if (!ds.length) return mask; ds.sort((a, b) => a - b); const thr = ds[Math.floor(ds.length * (1 - share))], o = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (mask[i] && Math.hypot(i % W - from[0], Math.floor(i / W) - from[1]) >= thr) o[i] = 1; return o;
  };
  const disc = (ll, rM) => { const m = new Uint8Array(N), [cx, cy] = px(ll), r = rM / G.px; for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * W + x] = 1; return m; };
  const sectorMask = maskOf([S.sector]), sectorC = centre(S.sector);
  const allZones = [...S.zones.mba, ...S.zones.rear, ...S.zones.deep, ...S.zones.security];
  const allIn = S.enemy.filter((u) => inBox(u.lnglat, box));
  // 적 쪽의 한 점 (칸 좌표): 적 기동부대 한가운데 → 적지종심지역 한가운데 → 모든 적 부대 한가운데
  const enemyAt = allIn.length ? centre(allIn.map((u) => px(u.lnglat))) : S.zones.deep.length ? centre(S.zones.deep.flat().map(px)) : S.all.length ? centre(S.all.map((u) => px(u.lnglat))) : null;
  if (!enemyAt) return { ok: false, why: 'noenemy' };
  const cellLL = (i) => G.mToLL(...G.cellM(i));
  const elevAt = elev ? (ll) => { const [x, y] = px(ll), c = Math.round(x), r = Math.round(y); return c >= 0 && r >= 0 && c < W && r < H ? elev[r * W + c] : null; } : () => null;
  const tick = () => new Promise((res) => setImmediate(res));
  const usedKeys = new Set();
  const keyOf = (ll, pre2) => { let k = pre2 + Math.round(ll[0] * 1e3) + '_' + Math.round(ll[1] * 1e3); while (usedKeys.has(k)) k += 'x'; usedKeys.add(k); return k; };
  const groups = [], types = {}, pngs = {};
  for (const type of ['trk', 'foot']) {
    // 유형의 통합장애물도: 궤도 = aetem Ob 그대로 · 도보 = 경사 + 평지의 궤도 통행불가 (표고 그림이 없으면 만들지 못한다)
    const cls = type === 'trk' ? obCls : elev ? footClass(obCls, slopeGrid(elev, G), slope) : null;
    if (!cls) { types[type] = { ok: false, why: 'nodem' }; continue; }
    const P0 = type === 'trk' ? PARAMS : PARAMS_FOOT, pre = prepare(cls, G, P0), D = { cls, G, C, elev, prep: pre };
    const legend = (type === 'trk' ? LEGEND.trk : LEGEND.foot(slope)).map((label, i) => ({ color: UNDERLAY[i].color, label }));
    const fail = (why) => { types[type] = { ok: false, why, legend, side: atk ? 'blue' : 'red', starts: [], avenues: [] }; pngs[type] = underlayPng(cls, G, [...S.sector.map(px), ...allZones.flat().map(px), ...allIn.map((u) => px(u.lnglat))]); };
    // 출발 부대: 그 유형의 적 부대 (궤도 = 전차 · 기계화 / 도보 = 보병) — 없으면 모든 기동부대
    const mine = allIn.filter((u) => unitKind(u) === type), enemyIn = mine.length ? mine : allIn;
    let sources, target, by, toName, groupsE = [];
    if (atk) {
      // 공격: 아 책임지역의 적에게서 먼 쪽 30 % 에서 → 적 기동부대 묶음 (목표)
      if (!allIn.length) { fail('noenemy'); continue; }
      groupsE = unitGroups(allIn).slice(0, 5);
      const start = far(sectorMask, enemyAt, 0.3); sources = []; for (let i = 0; i < N; i += 7) if (start[i] && pre.width[i] > 0) sources.push(i);
      target = new Uint8Array(N); for (const g of groupsE.slice(0, 3)) { const m = disc(g.ll, 350); for (let i = 0; i < N; i++) if (m[i]) target[i] = 1; }
      by = 'atk'; toName = groupsE[0]?.name || '목표';
    } else {
      const mba = S.zones.mba.length ? maskOf(S.zones.mba) : null;
      target = mba ? far(mba, enemyAt, 0.3) : disc(sectorC, 400); toName = mba ? '주방어지역' : '책임지역 중앙';
      if (enemyIn.length) { groupsE = unitGroups(enemyIn).slice(0, 5); sources = enemyIn.map((u) => snap(px(u.lnglat), pre.width, G, P0.snapM)).filter((i) => i >= 0 && !target[i]); by = 'units'; }
      else {
        // 적 부대 자리가 없다: 관심지역 (없으면 분석 사각형) 의 적 쪽 변에서 — 목표에서 적 쪽으로 ±60° 안의 가장자리 칸
        const edge = S.aoi && S.aoi.length >= 3 ? S.aoi : [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
        const tc = px(sectorC), dir = [enemyAt[0] - tc[0], enemyAt[1] - tc[1]], dl = Math.hypot(dir[0], dir[1]) || 1; sources = [];
        for (let k = 0; k < edge.length; k++) { const p = px(edge[k]), q = px(edge[(k + 1) % edge.length]), steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (200 / G.px)));
          for (let s = 0; s < steps; s++) { const x = p[0] + (q[0] - p[0]) * s / steps, y = p[1] + (q[1] - p[1]) * s / steps, vx = x - tc[0], vy = y - tc[1], vl = Math.hypot(vx, vy) || 1;
            if ((vx * dir[0] + vy * dir[1]) / (vl * dl) < 0.5) continue; const i = snap([Math.min(W - 3, Math.max(2, x)), Math.min(H - 3, Math.max(2, y))], pre.width, G, P0.snapM); if (i >= 0) sources.push(i); } }
        by = 'edge';
      }
    }
    if (!sources.length) { fail(by === 'edge' ? 'noenemy' : 'noroute'); continue; }
    const Rr = await findCorridors(D, sources, target, P0, tick);
    if (!Rr.corridors.length) { fail('noroute'); continue; }
    const grp = groupCorridors(Rr.corridors, G, P0.groupM);
    const nearest = (ll) => { let b = null, bd = Infinity; for (const g of groupsE) { const d = km(g.ll, ll); if (d < bd) { bd = d; b = g; } } return b; };
    const stOf = Rr.corridors.map((c) => stations(c.path, Rr.prep, G, P0));
    const shapes = [], pfx = type === 'trk' ? 't' : 'f', n0 = groups.length;
    for (const members of grp) {
      const cs = members.map((i) => Rr.corridors[i]), lead = members.reduce((a, i) => (Rr.corridors[i].repW > Rr.corridors[a].repW ? i : a), members[0]), L = Rr.corridors[lead];
      const shape = bandOf(stOf[lead], members.filter((i) => i !== lead).map((i) => stOf[i]));
      if (!shape) continue;
      const axisLL = shape.axis.map(([x, y]) => G.mToLL(x, y)), g = keyOf(axisLL[Math.floor(axisLL.length / 2)], pfx + 'g');
      // 애로: 가장 넓은 기동로 (접근로의 축) 의 좁은 구간 (대표 폭의 절반 미만) 과 가장 좁은 곳. 250 m 안의 것은 하나로 · 좁은 것부터 셋 (첫째 = 표의 「최소 폭」)
      const raw = [...L.chokes, { w: L.minW, cell: L.minCell }].filter((c) => c.w > 0).sort((p, q) => p.w - q.w), b = [];
      for (const c of raw) { const ll = cellLL(c.cell); if (b.length < 3 && !b.some((x) => km(x.ll, ll) < 0.25)) b.push({ w: Math.round(c.w), ll: ll.map(r5), mgrs: mgrs(ll) }); }
      const startLL = cellLL(L.path[0]), from = atk ? '아 책임지역 후방' : by === 'edge' ? (S.aoi ? '관심지역 적 쪽 경계' : '분석 범위 적 쪽 경계') : (nearest(startLL)?.name || '적 부대');
      const cross = cs.reduce((s, c) => s + c.crossings, 0);
      groups.push({ g, t: type, kind: 'band', reps: cs.map((c) => Math.round(c.repW)), minW: Math.round(L.minW), km: Math.round(L.lengthM / 100) / 10, n: cs.length, from, to: toName, b, ord: matchAxis(axisLL, axes),
        k: controlling(S.kt, axisLL, elevAt), axis: axisLL, own: { cross, slow: Math.round(L.slowShare * 100), conc: L.concealed == null ? null : Math.round(L.concealed * 100) } });
      shapes.push({ g, kind: 'band', side: atk ? 'blue' : 'red', band: shape.band.map(([x, y]) => G.mToLL(x, y)), axis: axisLL, lines: members.map((i) => stOf[i].map((s) => G.mToLL(s.x, s.y))) });
    }
    if (groups.length === n0) { fail('noroute'); continue; }
    // 침투로 (도보 유형 · 방어 과제 · 적 부대 자리가 있을 때): 적 보병에서 후방지역 (없으면 같은 도착 구역) 으로 — 은폐된 길 한 줄
    if (type === 'foot' && !atk && by === 'units' && C) {
      const used = new Uint8Array(N); for (const c of Rr.corridors) for (let i = 0; i < N; i++) if (c.mask[i]) used[i] = 1;
      const rear = S.zones.rear.length ? maskOf(S.zones.rear) : target;
      const I = infiltration(D, Rr.prep, enemyIn.map((u) => snap(px(u.lnglat), pre.width, G, P0.snapM)).filter((i) => i >= 0), rear, used);
      if (I && I.lengthM > 500) {
        const line = lineOf(I.path, G), lineLL = line.map(([x, y]) => G.mToLL(x, y)), g = keyOf(lineLL[Math.floor(lineLL.length / 2)], pfx + 'i');
        const ord = matchAxis(lineLL, axes.filter((a) => a.cls === 'inf'));
        groups.push({ g, t: type, kind: 'line', reps: [], minW: 0, km: Math.round(I.lengthM / 100) / 10, n: 0, from: nearest(lineLL[0])?.name || '적 보병', to: S.zones.rear.length ? '후방지역' : toName, b: [], ord, k: controlling(S.kt, lineLL, elevAt), axis: lineLL,
          own: { inf: 1, conc: Math.round(I.concealed * 100), slow: Math.round(I.slowShare * 100) } });
        shapes.push({ g, kind: 'line', side: 'red', line: lineLL, head: (headOf(line) || []).map(([x, y]) => G.mToLL(x, y)) });
      }
    }
    types[type] = { ok: true, by, side: atk ? 'blue' : 'red', legend, starts: groupsE.map((g, i) => ({ n: 'E' + (i + 1), name: g.name, ll: g.ll })), avenues: shapes };
    pngs[type] = underlayPng(cls, G, [...S.sector.map(px), ...allZones.flat().map(px), ...enemyIn.map((u) => px(u.lnglat)), ...shapes.flatMap((s) => (s.band || s.line).map(px))]);
  }
  const oks = Object.values(types).filter((x) => x.ok);
  if (!oks.length) return { ok: false, why: types.trk?.why || types.foot?.why || 'noroute' };
  return { ok: true, G, by: (types.trk?.ok ? types.trk : oks[0]).by, groups, types, pngs };
}
const boxPoly = (box) => ({ type: 'Polygon', coordinates: [[[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]], [box[0], box[1]]]] });
// 계산 한 번: 그림을 받아 (aetem 한 번) 유형마다 접근로를 만들고, 접근로마다 사실을 받는다 (aetem 한 번 — 실패해도 나머지는 그대로)
//   → { ok, v, by, core (묶음 — 파일에 둔다), geo (지도 도형), pngs (유형마다 밑그림) } | { ok: false, why }
async function compute(t, S, hash, opt) {
  const sid = 'mdmp_task_' + t.id;
  const allZones = [...S.zones.mba, ...S.zones.rear, ...S.zones.deep, ...S.zones.security];
  const cover = [...S.sector, ...allZones.flat(), ...S.enemy.map((u) => u.lnglat), ...(!S.enemy.length && S.aoi ? S.aoi : [])];
  const box = coverBox(cover);
  if (!box || !S.sector.some((p) => inBox(p, box))) return { ok: false, why: 'nodata' };
  const main = await within(aetemJson('/ocoka/analyze-region', { polygon: boxPoly(box), include_features: true, include_rasters: true }), 45000);
  if (!main.ok) return { ok: false, why: main.why || 'down' };
  let ob, cc, dem;
  try { ob = pngOf(main.body.layers?.Ob); cc = pngOf(main.body.layers?.C); dem = pngOf(main.body.dem); } catch (e) { console.error('접근로: 그림을 읽지 못했습니다 — ' + e.message); }
  if (!ob) return { ok: false, why: 'nodata' };
  const A = await analyse({ box, ob, cc, dem }, S, opt);
  if (!A.ok) return A;
  const { groups, G } = A;
  // 접근로마다 관측 · 은폐 · 하천 도하 (aetem terrain-facts — 중심선을 넘긴다)
  const ops = (S.ops.filter((o) => isLL(o?.ll)).map((o) => o.ll).length ? S.ops.filter((o) => isLL(o?.ll)).map((o) => o.ll) : (Array.isArray(main.body.features?.ops?.features) ? main.body.features.ops.features : []).filter((f) => f?.geometry?.type === 'Point').map((f) => f.geometry.coordinates.slice(0, 2))).slice(0, 12);
  const thin = (c, k) => (c.length <= k ? c : Array.from({ length: k }, (_, i) => c[Math.round(i * (c.length - 1) / (k - 1))]));
  const facts = await within(aetemJson('/ocoka/terrain-facts', { situation_id: sid, polygon: boxPoly(box), polygon_label: '분석 범위',
    ops: ops.map((p) => ({ side: 'blue', point: p, name: null })), routes: groups.map((x, i) => ({ label: '접근로 ' + (i + 1), coords: thin(x.axis, 200) })) }), 30000);
  groups.forEach((x, i) => {
    const f = facts.ok ? factsFor(facts.body, '접근로 ' + (i + 1)) : { o: '', c: '', ob: '' }, o = x.own, foot = x.t === 'foot';
    // 우리 격자에서 센 것을 덧붙인다 (지어내지 않는다 — 그 유형의 통합장애물도 · 은폐도의 칸 비율)
    if (o.conc != null) f.c = [f.c, `은폐 지형 ${o.conc} %${o.inf ? ' (은폐 우선 경로)' : ''}`].filter(Boolean).join(' · ');
    f.ob = [f.ob, o.cross ? `가는 통행불가 띠 (소하천 · 건물 줄) 통과 ${o.cross}곳` : '', foot ? `급경사 (통행제한) 구간 ${o.slow} %` : `통행제한 지형 ${o.slow} %`].filter(Boolean).join(' · ');
    x.facts = f; delete x.own; delete x.axis;
  });
  const v = Date.now();
  return { ok: true, v, by: A.by, core: { algo: ALGO, hash, by: A.by, groups, miss: opt.miss || [] }, geo: { v, quad: G.quad(), px: Math.round(G.px * 10) / 10, types: A.types }, pngs: A.pngs };
}
const latest = (dir) => { try { return fs.readdirSync(dir).filter((f) => /^avenues\.\d+\.json$/.test(f)).sort().pop() || null; } catch { return null; } };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const OURS = /^avenues\.\d+\.(json|png|trk\.png|foot\.png)$/;

export const avenues = express.Router();
avenues.post('/tasks/:id/avenues/analyze', need('instructor'), asyncRoute(async (req, res) => {
  const t = taskOf(req.params.id);
  if (!isBeforeOpen(t)) throw new HttpError(409, '진행 중인 과제는 문제지를 고칠 수 없습니다');
  const S = situationOf(t), widths = widthsOf(req.body?.widths), slope = slopeOf(req.body?.slope);
  let order = ''; try { order = source(t).order || ''; } catch { /* 명령서가 없다 */ }
  const hq = hqQuote(order), memo = P(t.brief, {})?.ipb?.terrain?.avenue || '', OA = orderAxes(order, memo, hq);
  const fail = (why) => res.json({ ok: false, why, hq, axes: axisRows([memo, hq].join('\n')) });
  if (!S.sector) return fail('noring');
  const hash = crypto.createHash('sha1').update(JSON.stringify([ALGO, S.sector, S.zones, S.aoi, S.enemy.map((u) => [u.unit, u.lnglat]), S.all.length, S.atk, S.kt.map((r) => r?.ll || null), EXTENT, slope, OA.axes])).digest('hex').slice(0, 16);
  const dir = dirOf(t.id), last = latest(dir), saved = last && !req.body?.force ? readJson(path.join(dir, last)) : null;
  const typesOf = (geo) => Object.fromEntries(Object.entries(geo?.types || {}).map(([k, x]) => [k, { ok: !!x.ok, why: x.why || '' }]));
  // 입력이 같으면 (기준 폭만 바꿨다) 저장된 기동로 결과에 제대 · 구분만 다시 붙인다 — aetem 을 다시 부르지 않는다
  if (saved?.core?.hash === hash && saved.core.algo === ALGO) return res.json({ ok: true, v: saved.geo.v, by: saved.core.by, rows: autoRows(saved.core.groups, widths), hq, miss: saved.core.miss || [], types: typesOf(saved.geo), cached: true });
  if (!aetemOn()) return fail('off');
  let r;
  try { r = await compute(t, S, hash, { slope, axes: OA.axes, miss: OA.miss }); } catch (e) { console.error('접근로 분석 실패 — ' + (e.stack || e.message)); r = { ok: false, why: 'error' }; }
  if (!r.ok) return fail(r.why);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (OURS.test(f)) fs.rmSync(path.join(dir, f), { force: true });
  fs.writeFileSync(path.join(dir, `avenues.${r.v}.json`), JSON.stringify({ core: r.core, geo: r.geo }));
  for (const [k, png] of Object.entries(r.pngs)) if (png) fs.writeFileSync(path.join(dir, `avenues.${r.v}.${k}.png`), png);
  res.json({ ok: true, v: r.v, by: r.by, rows: autoRows(r.core.groups, widths), hq, miss: r.core.miss, types: typesOf(r.geo) });
}));

// 「적 이용 · 아군 대응」 — 사내 AI. 주는 것 = 행의 숫자 (유형 · 폭 · 길이 · 애로 · 통제 지형 · 사실) + 명령서 글. 근거가 없으면 빈 칸. AI 가 꺼져 있으면 빈 객체 (화면은 빈 칸으로 둔다)
//   행은 R1 … 로 보내고 받는다 (접근로 번호는 유형마다 겹친다 — 「기 A1」 「보 A1」)
export function draftPrompt(rows, s) {
  const line = (x, k) => String(x ?? '').replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, k);
  return `우리 부대: ${s.ours || '—'} (${s.type} 작전) · 작전지역: ${s.area || '—'}\n\n상급부대 작전명령서:\n${String(s.order || '').slice(0, 9000) || '없음'}\n\n`
    + '접근로 표의 행 (행 | 부대 유형 · 번호 | 구분 | 수용 제대 | 폭 · 길이 | 애로 | 통제 지형 | 관측 · 은폐 · 장애물):\n'
    + rows.map((r) => `${r.key} | ${r.label} | ${r.cls} | ${r.ech || '—'} | ${r.w || '—'} | ${line(r.b, 80) || '—'} | ${line(r.k, 80) || '—'} | ${line(r.facts, 300) || '—'}`).join('\n') + '\n\n'
    + `행마다 enemyUse (적이 이 접근로를 어떻게 쓸 것인가 — 그 부대 유형으로) · blueCounter (아군이 ${s.type} 작전에서 어떻게 대응할 것인가) 를 쓴다.\n`
    + `- 칸마다 ${AV_CELL}자 이내, 개조식 1~2개, 명사형으로 끝낸다 (「~ 가능」 「~ 제한」 「~ 필요」 「~ 유리」).\n`
    + '- 근거는 그 행의 수치와 위 명령서 글뿐이다. 근거가 없으면 그 칸은 빈 문자열로 둔다.\n'
    + '- 행에 없는 지명 · 고지 번호 · 좌표 · 거리 · 시간을 새로 쓰지 않는다. 도로 · 축선 이름은 행에 「명령서 축선」 으로 적혀 있을 때만 쓴다.\n'
    + `출력 (JSON만): {${rows.slice(0, 2).map((r) => `"${r.key}":{"enemyUse":"","blueCounter":""}`).join(',')}${rows.length > 2 ? ', …' : ''}}`;
}
// AI 응답 → { <행의 g>: { enemyUse, blueCounter } } (보낸 행만 · 40자)
export function draftCells(json, rows) {
  const out = {};
  for (const r of rows) { const c = json?.[r.key]; if (c && typeof c === 'object') { const e = cleanCell(c.enemyUse), b = cleanCell(c.blueCounter); if (e || b) out[r.g] = { enemyUse: e, blueCounter: b }; } }
  return out;
}
avenues.post('/tasks/:id/avenues/draft', need('instructor'), asyncRoute(async (req, res) => {
  const t = taskOf(req.params.id);
  if (!isBeforeOpen(t)) throw new HttpError(409, '진행 중인 과제는 문제지를 고칠 수 없습니다');
  const CLSN = { main: '주', sub: '보조', inf: '침투' }, TYPN = Object.fromEntries(AV_TYPES.map(([k, n]) => [k, n])), str = (x, k) => String(x ?? '').slice(0, k);
  const rows = (Array.isArray(req.body?.rows) ? req.body.rows : []).slice(0, 16).filter((r) => /^A\d{1,2}$/.test(String(r?.id)) && /^[\w-]{1,24}$/.test(String(r?.g))).map((r, i) => ({
    key: 'R' + (i + 1), g: String(r.g), label: `${TYPN[typeOf(r.t)]} ${avLabel({ t: r.t, id: String(r.id) })}`, cls: (CLSN[r.cls] || '보조') + (r.basis === 'ord' && r.axis ? ` (명령서 축선: ${str(r.axis, 20)})` : ''), ech: AV_ECH.includes(r.ech) ? r.ech : '',
    w: [Number(r.repW) > 0 && `대표 폭 ${Math.round(r.repW)} m`, Number(r.minW) > 0 && `최소 폭 ${Math.round(r.minW)} m`, Number(r.km) > 0 && `길이 ${Number(r.km).toFixed(1)} km`, Number(r.corridors) > 0 && `기동로 ${Math.round(r.corridors)}개`].filter(Boolean).join(' · '),
    b: (Array.isArray(r.b) ? r.b : []).slice(0, 4).map((x) => `${str(x?.n, 4)} 폭 ${Math.round(Number(x?.w) || 0)} m`).join(', '), k: (Array.isArray(r.k) ? r.k : []).slice(0, 4).map((x) => `${str(x?.n, 4)} ${str(x?.name, 30)}`).join(', '),
    facts: [r.facts?.o, r.facts?.c, r.facts?.ob].map((x) => str(x, 160)).filter(Boolean).join(' / ')
  }));
  if (!rows.length || !compareEnabled || !(await llmUp(true))) return res.json({ ok: false, cells: {} });
  try {
    const j = parseJSON(await chat(ipbSystem(t.unit), draftPrompt(rows, source(t)), 1800));
    res.json({ ok: true, cells: draftCells(j, rows) });
  } catch (e) { console.error('접근로 AI 칸 실패 — ' + e.message); res.json({ ok: false, cells: {} }); }
}));

// 지도 도형 · 밑그림 — 교관 · 문제지를 읽을 수 있는 학생 (접근로 탭을 「문제지에 넣기」 했을 때만)
const readable = (req) => {
  const t = syncStatus(taskOf(req.params.id));
  if (req.user.role !== 'instructor' && !(canReadOrder(t, req.user.id) && P(t.brief, {})?.ipb?.avenue?.on)) throw new HttpError(404, '과제가 없습니다');
  const dir = dirOf(t.id), f = latest(dir);
  if (!f) throw new HttpError(404, '접근로 도형이 없습니다');
  return path.join(dir, f);
};
avenues.get('/tasks/:id/avenues/geo', need(), (req, res) => {
  const j = readJson(readable(req));
  if (!j?.geo) throw new HttpError(404, '접근로 도형이 없습니다');
  res.set('cache-control', 'private, no-cache').json(j.geo);
});
avenues.get('/tasks/:id/avenues/underlay', need(), (req, res) => {
  const f = readable(req).replace(/\.json$/, `.${typeOf(String(req.query.t || ''))}.png`);
  if (!fs.existsSync(f)) throw new HttpError(404, '그림이 없습니다');
  res.set('cache-control', 'private, max-age=86400').type('png');
  res.sendFile(f);
});
