// 문제지 「지형분석 › 접근로」 — aetem 이 접근로를 만드는 방식 · 기준 그대로 (사용자 2026-12-03 「접근로도 aetem과 기준이 다르고」
//   「기준값은 aetem에서 잡아놓은거 기준으로 가줘. 만약 aetem에서 교범교리 기준으로 갔다고 하면. 그대로 따라줘」 「접근로는 보병 기계병 등등등 따로 해야지」
//   「그래서 접근로는 걸어가냐 차타고 가냐.. 여러 개의 기준마다 따로 보여줘야 하는거고」 「차를 타고 가다가 중간에 내려서 걸어갈 수도 있고」
//   「우리 대대의 본부가 아니라 만약 여단이면 여단 본부가 목표고 우리 작전지역내 지나가는 길을 표시하는거잖아?」).
//   전에 있던 자체 계산 (통행불가 지형 사이의 폭을 재던 corridor.js) 은 aetem 방식이 아니라 없앴다. 여기서는 길을 계산하지 않는다 — aetem 을 부르고, 받은 선을 우리 작전지역으로 자를 뿐이다.
//   이동 수단마다 (aetem IPB 접근로 탭의 profile / tactical — frontend IpbDashboard.tsx FORCE_META):
//     trk  기계화      tracked / speed                       POST /ocoka/approach/enemy-to-friendly (후보 최대 5 · 비용 최저 = 주타격 · 나머지 = 보조)
//     whl  차량        wheeled / speed                       같은 엔드포인트
//     foot 보병        pedestrian / speed                    같은 엔드포인트 (도로 우선 · 울타리 = 우리 작전지역 + 목표 + 출발점의 볼록 껍질 — aetem 은 도보를 책임지역 고리에 가둔다 · fenceOf)
//     inf  침투로      pedestrian / dismounted_infiltration  목표마다 POST /ocoka/approach/dynamic 한 갈래 (aetem 방식): 적 작전예상도에 그려진 침투 · 습격로 · 명령서가 좌표로 적은 침투 목표 (infilTargets).
//                      둘 다 없을 때만 enemy-to-friendly (「은밀 경로 · 명령서 근거 없음」 으로 표시 — basis 'alt')
//     hyb  트럭 + 도보 wheeled_2_5t / speed → pedestrian / balance  aetem /approach/hybrid 는 평창에 「차량 점령가능 지점」 자료가 없어 못 쓴다 → aetem 이 평창에서 실제로 쓰는 규칙으로 잇는다:
//                      하차 지점 = 경계지역 앞선에서 도보 접근로가 주방어 앞선을 넘는 곳에 가장 가까운 점 (terrain_engine/spatial/hybrid_approach.py enumerate_ao_hybrid 의 security_front 폴백)
//                      트럭 구간 = /approach/dynamic (출발 → 하차 · 적지종심 ∪ 경계지역 울타리 — 트럭은 주방어지역에 들어가지 않는다) · 도보 구간 = enemy-to-friendly (하차 → 목표)
//   출발 = 지도에 놓인 그 유형의 적 부대 묶음 · 목표 = 상급부대 수준의 적 목표: 명령서의 최근임무계선 (선 목표 — aetem 도 최근임무계선을 선으로 넘긴다) → 상급부대 지휘소 → 후방지역 · 교관이 지도에서 옮길 수 있다.
//   받은 선을 우리 작전지역 고리로 잘라 진입 · 이탈점과 구역 안 구간을 내고, 그 구간의 길이 · 시간은 aetem /ocoka/approach/manual-eval 로 다시 잰다.
//   평가 재료 (관측 구간 · 은폐 / 노출 · 하천 도하 · 고개) = aetem /ocoka/terrain-facts 에 접근로를 aetem 이름 규칙 (「궤도 이동로 1」) 으로 넘겨 받는다.
//   주 / 보조 / 침투: 명령서가 먼저 — 적 작전예상도에 그려진 주타격 · 보조 축선 (그려진 것이 없을 때만 명령서 글이 좌표와 함께 적은 도로) 을 따라가는 접근로가 그 구분 (basis 'ord') · 맞는 것이 없으면 aetem 규칙 (후보1 = 주) 을 「aetem 기준」 으로.
//     구역 밖으로 1 km 넘게 나갔다 다시 들어오는 길은 주 접근로로 삼지 않고 「구역 밖 우회 n km」 를 붙인다 (detourKm · classify).
//   2 km 안 고지 (전의 「통제 지형」) 는 여기서 계산하지 않는다 — 화면이 지금 중요지형지물 표로 그릴 때마다 계산한다 (shared/avenueRows.js nearHills).
//   유형마다 「분석 결과」 한 줄 = aetem /ocoka/approach-narrative (요청 본문의 수치만 쓴다) 의 첫 줄 · 도로망 안내 줄 (roadNotes — aetem frontend roadNotes.ts).
//   (2026-12-03 독립 검수 1회차를 반영해 고친 것: 도보 울타리 · 침투 목표 · 트럭 구간 · 축선 맞춤 · 선 줄이기 (5 m) · 목표선과 작전예상도 계선의 차이 · 응답 거르기)
// POST /api/tasks/:id/avenues/analyze { type, force?, obj? [lng, lat] } (교관 · 공개 전 과제) — 유형 하나씩 (화면이 차례로 부른다 — 보병 · 침투는 수십 초 걸린다)
//   → { ok: true, t, v, rows, obj, hq, note, cached? } | { ok: false, t, why: 'off' | 'nodata' | 'timeout' | 'down' | 'error' | 'noring' | 'noenemy' | 'noobj' | 'noroute' | 'nozone' | 'atk', obj, hq }
// POST /api/tasks/:id/avenues/route { type, origin [lng, lat], destination? [lng, lat], g?, dismount? [lng, lat], name? } (교관) — 접근로 하나: 지도에서 출발 · 도착을 찍어 넣기 · 하차 지점 옮기기 (그 접근로만 다시)
// POST /api/tasks/:id/avenues/draft { rows } (교관) — 「적 이용 · 아군 대응」 칸 (사내 AI · 행의 숫자 + 명령서 글만 · 40자)
// GET  /api/tasks/:id/avenues/geo — 지도 도형 (선 · 구역 안 구간 · 진입 · 이탈 · 하차 지점 · 시간 눈금 · 출발 부대 · 목표). 교관 · 문제지를 읽을 수 있는 학생 (지형분석을 「문제지에 넣기」 했을 때만)
// 도형은 파일 (<data>/terrain/<과제>/avenues.json) · 표 행은 화면이 brief.ipb.terrain.av 에 저장한다 (shared/avenueRows.js avenueSave).
// 환경 변수: MDMP_AETEM_EXTENT='서,남,동,북' — aetem 지형 자료의 범위 (기본 = 평창 자료)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, P } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { need } from '../accounts/session.js';
import { taskOf, syncStatus, canReadOrder, isBeforeOpen } from '../tasks/model.js';
import { aetemOn, aetemJson } from './aetem.js';
import { gridPoints } from '../hq/orderGeo.js';
import { toMgrs } from '../grading/drawText.js';
import { chat, parseJSON, compareEnabled, llmUp } from '../grading/compare.js';
import { ipbSystem, source } from '../hq/ipbDraft.js';
import { AV_TYPES, AV_NAME, AV_ROUTE, AV_PROFILE, AV_HYB_FOOT, AV_CELL, AV_CLS_NAME, typeOf, clipToRing, overlap, lineKm, kmBetween, inRing, factsOf, renumber, cleanCell, hqQuote, axisNames, axisKey, axisTokens, hoursText, simplify, resample, hullRing, kmToPath } from '../../../shared/avenueRows.js';
import { kmToLine, obLine, vetCells } from '../../../shared/terrainRows.js';
import { factsOf as sumOf } from './terrainShape.js';

const ALGO = 5; // 계산 방식이 바뀌면 올린다 — 저장된 결과를 다시 만든다
// aetem 지형 자료 범위 (2026-12-03 aetem 사본의 GeoTIFF 머리글: 평창 31.1 × 16.4 km)
const EXTENT = (() => { const v = String(process.env.MDMP_AETEM_EXTENT || '').split(',').map(Number); return v.length === 4 && v.every(Number.isFinite) && v[0] < v[2] && v[1] < v[3] ? v : [128.2312, 37.5192, 128.5864, 37.6623]; })();
const dirOf = (taskId) => path.join(DATA_DIR, 'terrain', String(Number(taskId)));
const fileOf = (taskId) => path.join(dirOf(taskId), 'avenues.json');
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const isLL = (p) => Array.isArray(p) && p.length >= 2 && num(Number(p[0])) && num(Number(p[1])) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(Number(x) * 1e5) / 1e5;
const ll5 = (p) => [r5(p[0]), r5(p[1])];
const mgrs = (p) => (isLL(p) ? toMgrs(Number(p[0]), Number(p[1]), 5, true) || '' : '');
export const inExtent = (p, e = EXTENT) => isLL(p) && p[0] > e[0] && p[0] < e[2] && p[1] > e[1] && p[1] < e[3];
// 선 줄이기: 허용오차 5 m (Douglas–Peucker) — 고르게 솎으면 굽은 길이 짧아져 전체 길이 (aetem 값) 와 구역 안 길이 · 평가 재료가 4 ~ 9 % 어긋났다 (검수 2026-12-03)
const thin = (c, k) => simplify(c, 0.005, k);
const centre = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

// ── 적 부대 ──
// 적 기동부대인가 — 보병 · 기갑 · 기계화 · 정찰 (SIDC 의 기능 12xxxx = 기동 · 이름). 포병 · 방공 · 지휘소 · 박격포 · 지원은 뺀다
export function isManeuver(u) {
  const name = String(u?.unit ?? ''), sidc = String(u?.sidc ?? '');
  if (/mm|포병|포대|방공|박격|지휘|본부|보급|정비|의무|통신|공병|화학|군수/i.test(name)) return false;
  if (/^\d{20}$/.test(sidc)) return sidc.slice(4, 6) === '10' && sidc.slice(10, 12) === '12' && sidc.slice(10, 14) !== '1206';
  return /보병|전차|기갑|기계화|기보|정찰|수색|특공|경보/.test(name);
}
// 적 기동부대의 종류: trk 궤도 (전차 · 기갑 · 기계화) | lt 경보병 · 정찰 (침투의 출발) | foot 그 밖의 보병. 기동부대가 아니면 null
export function unitKind(u) {
  if (!isManeuver(u)) return null;
  const name = String(u?.unit ?? ''), sidc = String(u?.sidc ?? '');
  if (/전차|기갑|기계화|기보|장갑/.test(name) || (/^\d{20}$/.test(sidc) && (sidc.slice(10, 14) === '1205' || sidc.slice(10, 16) === '121102'))) return 'trk';
  if (/정찰|수색|특공|경보|습격|침투/.test(name)) return 'lt';
  return 'foot';
}
const ECH_W = { 분대: 0.3, 반: 0.3, 소대: 1, 중대: 3, 대대: 9, 연대: 27, 여단: 27, 사단: 81, 군단: 81 };
// 가까운 부대끼리 묶는다 (사이 linkKm 안) → [{ ll, name, w, n }] 무거운 묶음부터. 자리 = 가장 큰 부대 (대대급 이상) 의 자리 · 아니면 무게 중심에 가장 가까운 부대의 자리 (부대가 실제로 있는 점)
export function unitGroups(units, linkKm = 0.8) {
  const us = units.map((u) => ({ p: u.lnglat, name: String(u.unit || '').slice(0, 30), w: ECH_W[u.echelon] ?? 1 }));
  const g = us.map((_, i) => i), find = (i) => (g[i] === i ? i : (g[i] = find(g[i])));
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) if (kmBetween(us[i].p, us[j].p) <= linkKm) g[find(i)] = find(j);
  const by = new Map(); us.forEach((u, i) => { const k = find(i); if (!by.has(k)) by.set(k, []); by.get(k).push(u); });
  return [...by.values()].map((m) => {
    const w = m.reduce((s, u) => s + u.w, 0), top = m.reduce((a, u) => (u.w > a.w ? u : a), m[0]);
    const c = [m.reduce((s, u) => s + u.p[0] * u.w, 0) / w, m.reduce((s, u) => s + u.p[1] * u.w, 0) / w];
    const at = top.w >= 9 ? top : m.reduce((a, u) => (kmBetween(u.p, c) < kmBetween(a.p, c) ? u : a), m[0]);
    return { ll: ll5(at.p), name: (top.name || '적 부대') + (m.length > 1 ? ` 등 ${m.length}개` : ''), w, n: m.length };
  }).sort((a, b) => b.w - a.w);
}
// 유형마다 출발 묶음 (최대 2): 기계화 · 차량 = 궤도 부대 · 보병 · 트럭 + 도보 = 보병 · 침투 = 경보병 · 정찰 (없으면 보병). 그 종류가 지도에 없으면 모든 기동부대
export function startsFor(type, enemy, max = 2) {
  const want = { trk: ['trk'], whl: ['trk'], foot: ['foot', 'lt'], hyb: ['foot', 'lt'], inf: ['lt'] }[typeOf(type)];
  const kinds = enemy.map((u) => [u, unitKind(u)]).filter(([, k]) => k);
  let mine = kinds.filter(([, k]) => want.includes(k)).map(([u]) => u);
  if (!mine.length && type === 'inf') mine = kinds.filter(([, k]) => k === 'foot').map(([u]) => u);
  if (!mine.length) mine = kinds.map(([u]) => u);
  return unitGroups(mine).slice(0, max);
}

// ── 과제에서 계산 재료 ──
// 책임지역 (우리 작전지역) · 구역 · 관심지역 · 적 부대 · 적 작전예상도의 축선 도형 (주타격 · 보조 · 침투) · 지형분석의 중요지형지물 · 관측소 후보
export function situationOf(t) {
  const br = P(t.brief, {}), shapes = P(t.hq_bundle, {})?.drawing?.shapes || [];
  const ring = (s) => (Array.isArray(s?.points) ? s.points.filter(isLL).map((p) => [Number(p[0]), Number(p[1])]) : []);
  const polys = shapes.filter((s) => s && s.type === 'polygon' && /^ipb_/.test(String(s.layer || ''))).map((s) => ({ id: String(s.id || ''), pts: ring(s) })).filter((s) => s.pts.length >= 3);
  const zone = (k) => polys.filter((s) => s.id.startsWith(`auto-z-${k}-`)).map((s) => s.pts);
  const ao = polys.find((s) => s.id === 'auto-z-ao') || polys.find((s) => /^auto-fig-ao/.test(s.id) && !/aoi/.test(s.id));
  const all = (Array.isArray(br.enemyUnits) ? br.enemyUnits : []).filter((u) => u && isLL(u.lnglat)).map((u) => ({ unit: String(u.unit || ''), echelon: String(u.echelon || ''), sidc: String(u.sidc || ''), lnglat: [Number(u.lnglat[0]), Number(u.lnglat[1])] }));
  // 적 작전예상도에 그려진 축선: 부호 종류 (main_attack 주타격 · aoa 접근로 · infil 침투) 와 이름표 글로 가른다
  const drawn = shapes.filter((s) => s && s.type === 'preset' && ['main_attack', 'aoa', 'infil'].includes(s.preset_id) && ring(s).length >= 2).map((s) => {
    const text = String(s.label?.text || ''), cls = s.preset_id === 'infil' || /침투|습격|우회/.test(text) ? 'inf' : s.preset_id === 'main_attack' || /주타격|주공/.test(text) ? 'main' : 'sub';
    return { cls, name: text.slice(0, 20), pts: ring(s) };
  });
  // 적 작전예상도에 그려진 최근임무계선 (부호 pl · 이름표 「최근임무계선」) — 접근로 지도에 옅게 겹쳐 명령서 좌표로 만든 목표선과 견주게 한다 (검수 2026-12-03)
  const pl = shapes.find((s) => s && s.type === 'preset' && s.preset_id === 'pl' && /최근\s*임무\s*계선/.test(String(s.label?.text || '')) && ring(s).length >= 2);
  const tr = br.ipb?.terrain || {};
  return { pl: pl ? ring(pl) : null, sector: polys.find((s) => s.id === 'auto-z-sector')?.pts || ao?.pts || null, zones: { mba: zone('mba'), rear: zone('rear'), deep: zone('deep'), security: zone('security') },
    aoi: polys.find((s) => s.id === 'auto-z-aoi' || s.id === 'auto-fig-aoi')?.pts || null, enemy: all.filter(isManeuver), all, atk: t.type === 'atk', drawn,
    kt: Array.isArray(tr.kt) ? tr.kt : [], ops: Array.isArray(tr.an?.ops) ? tr.an.ops : [], hand: isLL(tr.av?.obj?.ll) && tr.av.obj.by === 'hand' ? ll5(tr.av.obj.ll) : null };
}

// ── 목표 (상급부대 수준의 적 목표) ──
// 명령서 글에서: ① 「A(DG…) ~ B(DG…) … 를 연하는 … 최근임무계선」 → 선 목표 ② 상급부대 주지휘소 「주지휘소 : …(DG…)」 → 점 ③ 없으면 우리 후방지역 한가운데 ④ 그것도 없으면 null (교관이 지도에서 찍는다)
//   hand = 교관이 지도에서 찍은 점 (있으면 그것). 자료 범위 밖의 점은 뺀다 (선은 범위 안의 점이 둘 이상일 때만)
export function objectiveOf(order, S, hand = null, extent = EXTENT) {
  if (isLL(hand)) return { by: 'hand', name: '교관 지정 목표', pt: ll5(hand) };
  const text = String(order ?? '');
  for (const m of text.matchAll(/([^.。\n]{8,260}?)(?:를|을)?\s*연하는[^.。\n]{0,24}?최근\s*임무\s*계선/g)) {
    const pts = gridPoints(m[1]).filter((p) => inExtent(p, extent)).map(ll5);
    const names = [...m[1].matchAll(/([가-힣A-Za-z0-9]{2,12})\s*\(\s*[A-HJ-NP-Z]{2}\s?\d{4,10}/g)].map((x) => x[1]);
    if (pts.length >= 2) return { by: 'line', name: '적 최근임무계선' + (names.length >= 2 ? ` (${names[0]} ~ ${names[names.length - 1]})` : ''), line: pts.slice(0, 12) };
  }
  const cp = text.match(/주\s*지휘소\s*[:：]?\s*[^()\n]{0,30}\(\s*((?:52\s?S\s?)?[A-HJ-NP-Z]{2}\s?\d{4,10})/);
  const cpPt = cp ? gridPoints(cp[1]).find((p) => inExtent(p, extent)) : null;
  if (cpPt) return { by: 'cp', name: '상급부대 주지휘소', pt: ll5(cpPt) };
  const rear = (S?.zones?.rear || []).find((r) => r.length >= 3);
  if (rear && inExtent(centre(rear), extent)) return { by: 'rear', name: '후방지역', pt: ll5(centre(rear)) };
  return null;
}
// 명령서가 좌표로 적은 침투 목표: 침투 · 우회대 문장 안의 정밀 좌표 (8자리 이상 — 1 km 칸 좌표는 목표가 아니라 지역이다) 와 그 앞의 이름 → [{ name, pt }] (aetem 침투로 = 목표마다 한 갈래)
export function infilTargets(order, extent = EXTENT) {
  const out = [];
  for (const sent of String(order ?? '').split(/\n+|(?<=다\.)\s+/)) {
    // 적 방책을 판단한 문장만 (「… 침투하여 그린힐(DG…) 일대 … 점령하여 … 참가할 것이다」) — 아군의 과업 문장 (「F고지(DG…) 일대는 감시부대를 운용하여 침투를 거부」) 속의 좌표는 침투 목표가 아니다
    if (!/침투|우회대|습격/.test(sent) || !/적|우회대|습격대/.test(sent) || !/것이다|판단(?:된다|한다|됨)|예상(?:된다|됨)/.test(sent) || /감시|거부|식별한다|선점|확보하|운용하여|추적/.test(sent)) continue;
    for (const m of sent.matchAll(/([가-힣A-Za-z0-9]{2,12})\s*\(\s*((?:52\s?S\s?)?[A-HJ-NP-Z]{2}\s?\d{8,10})/g)) {
      const p = gridPoints(m[2])[0];
      if (p && inExtent(p, extent) && !out.some((o) => kmBetween(o.pt, p) < 0.2)) out.push({ name: m[1], pt: ll5(p) });
    }
  }
  return out.slice(0, 3);
}
const objPts = (o) => (o?.line ? o.line : o?.pt ? [o.pt] : []);
const objBody = (o) => (o.line ? { destination_line: o.line } : { destination: { lng: o.pt[0], lat: o.pt[1] } });

// ── 명령서 축선과 맞추기 (주 / 보조는 지형이 아니라 명령서가 먼저다) ──
// 명령서 글이 좌표와 함께 적은 도로 · 지명: 「424번 도로(DG4262□~DG4665□)」 「방축동길(DG4563□~DG4863□)」 → Map 이름 낱말 → [[lng, lat] …]
export function orderPlaces(text) {
  const out = new Map();
  for (const m of String(text ?? '').matchAll(/([가-힣A-Za-z0-9]{1,12}(?:\s?도로)?)\s*\(([^()]{4,48})\)/g)) {
    const key = axisKey(m[1]), pts = gridPoints(m[2]);
    if (key.length < 2 || !pts.length) continue;
    if (!out.has(key) || pts.length > out.get(key).length) out.set(key, pts.slice(0, 6));
  }
  return out;
}
// 명령서 축선 [{ cls, name, pts }]: 적 작전예상도에 그려진 축선 (drawn) 이 먼저 · 이어서 타격방향 문장이 이름 붙인 도로 가운데 명령서가 좌표를 적은 것
export function orderAxes(order, hq, drawn = []) {
  // 이름표 없는 짧은 부호 (주타격 화살표의 종심 연장 — 두 점) 는 축선으로 세지 않는다 (「보조」 로 잘못 갈렸다 — 검수 2026-12-03)
  const names = axisNames(hq), places = orderPlaces(order), axes = drawn.filter((d) => d.name || d.cls !== 'sub' || lineKm(d.pts) >= 1).map((d) => ({ cls: d.cls, name: `작전예상도 ${d.name || AV_CLS_NAME[d.cls]}`, pts: d.pts, drawn: true }));
  // 그려진 축선이 먼저다: 그 구분의 축선이 그려져 있으면 명령서 글의 도로 좌표 (1 km 칸 한가운데 두 점을 이은 곧은 선) 는 쓰지 않는다
  for (const cls of ['main', 'sub', 'inf']) { if (axes.some((a) => a.drawn && a.cls === cls)) continue; for (const tok of axisTokens(names[cls])) { const pts = places.get(tok); if (pts && pts.length >= 2) axes.push({ cls, name: tok, pts }); } }
  return axes;
}
// 접근로 선 가운데 축선에서 tolKm 안에 있는 비율 (0 ~ 1). 명령서 좌표는 1 km 칸이라 넉넉히 잡는다
export function axisShare(line, pts, tolKm = 0.6) {
  if (!line?.length || !pts?.length) return 0;
  const L = resample(line, 80);
  return L.filter((p) => kmToLine(p, pts) <= tolKm).length / L.length;
}
// 그려진 축선 가운데 접근로가 따라가는 비율: 축선 위의 점 가운데 접근로에서 tolKm (350 m) 안에 있는 비율. 접근로는 축선보다 길다 (더 뒤에서 출발해 더 멀리 간다) — 접근로 쪽 비율로 재면 늘 낮게 나온다
export function axisCover(line, pts, tolKm = 0.35) {
  if (!line?.length || !pts || pts.length < 2) return 0;
  const A = resample(pts, 40);
  return A.filter((p) => kmToPath(p, line) <= tolKm).length / A.length;
}
// 접근로 하나에 가장 잘 맞는 축선 → { cls, name, share } | null
//   그려진 축선 (drawn) = 축선의 60 % 이상을 접근로가 따라간다 · 명령서 글의 도로 좌표 (곧은 선) = 접근로의 절반 이상이 그 선에서 600 m 안 (전에는 35 % — 구역 밖으로 도는 길이 주 접근로가 됐다 · 검수 2026-12-03)
export function matchAxis(line, axes, minShare = 0.5, minCover = 0.6) {
  let best = null;
  for (const a of axes || []) {
    const share = a.drawn ? axisCover(line, a.pts) : axisShare(line, a.pts);
    if (share >= (a.drawn ? minCover : minShare) && (!best || share > best.share + 1e-9)) best = { cls: a.cls, name: a.name, share: Math.round(share * 100) / 100 };
  }
  return best;
}
// 후보들 (찾은 순서 — aetem 후보1 이 먼저) 에 구분을 붙인다: 명령서 축선과 맞으면 그 구분 (ord) · 명령서의 주와 맞는 것이 없으면 첫 후보가 주 (aetem 규칙) · 나머지는 보조. 침투 유형은 모두 침투
//   명령서의 주 축선을 여러 후보가 따라가면 (같은 도로 축선의 갈래들) 가장 많이 겹치는 하나만 주 — 나머지 갈래는 aetem 규칙대로 보조
//   구역 밖으로 나갔다가 다시 들어오는 길 (detour) 은 주 접근로로 삼지 않는다 — 그렇지 않은 후보가 있을 때 (검수 2026-12-03 「보병 주 접근로가 작전지역 밖으로 도는 12.1 km 우회로」)
export function classify(cands, axes, type) {
  if (type === 'inf') return cands.map((c) => ({ cls: 'inf', basis: c.drawn ? 'ord' : c.alt ? 'alt' : '', axis: c.drawn || '' }));
  const ok = (c) => !c.detour || cands.every((x) => x.detour);
  const hit = cands.map((c) => { const h = matchAxis(c.pts, (axes || []).filter((a) => a.cls !== 'inf')); return h && h.cls === 'main' && !ok(c) ? null : h; });
  const mains = hit.map((h, i) => (h?.cls === 'main' ? i : -1)).filter((i) => i >= 0), top = mains.length ? mains.reduce((b, i) => (hit[i].share > hit[b].share + 1e-9 ? i : b), mains[0]) : -1;
  for (const i of mains) if (i !== top) hit[i] = null;
  const named = top >= 0, first = hit.findIndex((h, i) => !h && ok(cands[i]));
  return cands.map((c, i) => (hit[i] ? { cls: hit[i].cls, basis: 'ord', axis: hit[i].name } : { cls: !named && i === first ? 'main' : 'sub', basis: 'aetem', axis: '' }));
}

// ── 하차 지점 (트럭 + 도보) — aetem 이 평창에서 쓰는 규칙 ──
//   경계지역 앞선 (경계지역 고리 가운데 적지종심지역과 맞닿은 변 — 적지종심이 없으면 주방어지역에서 먼 변) 위에서, 도보 접근로가 주방어 앞선을 넘는 점에 가장 가까운 점
export function dismountPoint(footPts, zones) {
  const mba = (zones?.mba || []).filter((r) => r.length >= 3), sec = (zones?.security || []).filter((r) => r.length >= 3), deep = (zones?.deep || []).filter((r) => r.length >= 3);
  if (!mba.length || !sec.length || !Array.isArray(footPts) || footPts.length < 2) return null;
  // 도보 접근로가 주방어지역에 처음 들어서는 점 (주방어지역 안에서 출발하는 길은 하차할 곳이 없다)
  let cross = null, at = Infinity;
  for (const r of mba) { const p = clipToRing(footPts, r).ent; if (!p) continue; const i = footPts.reduce((bi, q, k) => (kmBetween(q, p) < kmBetween(footPts[bi], p) ? k : bi), 0); if (i < at) { at = i; cross = p; } }
  if (!cross) return null;
  // 주방어지역에 들어서기 바로 전에 경계지역 · 적지종심 안에 있어야 한다 — 구역 밖을 돌아 옆 · 뒤에서 들어오는 길로 하차 지점을 정하면 트럭이 주방어지역을 지나 구역 가장자리까지 가게 된다 (검수 2026-12-03)
  const before = footPts.slice(0, Math.max(1, at)).reverse().find((q) => kmBetween(q, cross) > 0.08) || footPts[0];
  if (![...sec, ...deep].some((r) => inRing(before, r))) return null;
  const dense = (ring) => { const out = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(kmBetween(a, b) / 0.05)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; };
  const near = (p, rings, km) => rings.some((r) => kmToLine(p, [...r, r[0]]) <= km);
  let front = sec.flatMap(dense).filter((p) => !near(p, mba, 0.1));
  if (deep.length) { const f = front.filter((p) => near(p, deep, 0.06)); if (f.length) front = f; }
  if (!front.length) return null;
  return ll5(front.reduce((a, p) => (kmBetween(p, cross) < kmBetween(a, cross) ? p : a), front[0]));
}

// ── aetem 호출 ──
const sidOf = (t) => 'mdmp_task_' + t.id;
const E2F_MS = 150000;
// 응답 (FeatureCollection) → 후보들 [{ pts (줄인 선), km, h, lane, cls, roadW, road, ticks [{ ll, label }] }]
export function candidatesOf(body) {
  const fs_ = Array.isArray(body?.features) ? body.features : [], out = [];
  for (const f of fs_) {
    const p = f?.properties || {}, g = f?.geometry;
    if (p.kind !== 'approach' || g?.type !== 'LineString' || !Array.isArray(g.coordinates) || g.coordinates.length < 2) continue;
    const pts = thin(g.coordinates.filter(isLL), 1500).map(ll5);
    if (pts.length < 2) continue;
    const ticks = fs_.filter((x) => x?.properties?.kind === 'phase_line_point' && x.properties.lane === p.lane && x.geometry?.type === 'Point' && isLL(x.geometry.coordinates) && Number.isInteger(x.properties.hour) && x.properties.hour > 0)
      .slice(0, 12).map((x) => ({ ll: ll5(x.geometry.coordinates), label: String(x.properties.label || `H+${x.properties.hour}`).slice(0, 8) }));
    out.push({ pts, km: num(p.length_km) ? Math.round(p.length_km * 10) / 10 : Math.round(lineKm(pts) * 10) / 10, h: num(p.travel_time_h) ? Math.round(p.travel_time_h * 100) / 100 : 0, lane: String(p.lane || ''), cls: p.route_class === 'main' ? 'main' : 'sub',
      ...(num(p.road_min_width_m) ? { roadW: Math.round(p.road_min_width_m * 10) / 10 } : {}), ...(num(p.road_share) ? { road: Math.round(p.road_share * 100) } : {}), ticks });
  }
  return out;
}
// aetem 접근로 카드의 「분석결과」 안내 줄 (frontend/src/lib/ipb/roadNotes.ts approachRoadNotes 그대로): 도로망 열거 · 도로 우선 덧칠 · 도로 이용 경고 — 응답 meta 에서. n = 후보 수
export function roadNotes(meta, n) {
  const m = meta && typeof meta === 'object' ? meta : null, out = [];
  if (!m) return out;
  if (m.method === 'road_graph') out.push(`도로망 (폭 ${num(m.min_width_m) ? m.min_width_m : 3.6} m 이상) 전체 탐색 · 후보 ${n}개`);
  if (m.cost_overlay === 'road_pref') out.push(`도로 우선 (도로 칸 비용 × ${num(m.road_pref_factor) ? m.road_pref_factor : 0.3})`);
  for (const w of Array.isArray(m.warnings) ? m.warnings : []) if (String(w).includes('도로 이용')) out.push(String(w).slice(0, 120));
  return out;
}
const whyOf = (r) => (r.ok ? (r.body?.meta?.ok === false ? (r.body.meta.reason === 'out_of_bounds' ? 'nodata' : 'noroute') : '') : (r.status === 422 ? 'noroute' : r.why || 'down'));
async function e2f(t, prof, origin, obj, extra = {}) {
  const r = await aetemJson('/ocoka/approach/enemy-to-friendly', { situation_id: sidOf(t), ...prof, n_divisions: 5, n_candidates: 5, origin: { lng: origin[0], lat: origin[1] }, ...objBody(obj), ...extra }, E2F_MS);
  const why = whyOf(r);
  return why ? { why, list: [], meta: null } : { why: '', list: candidatesOf(r.body), meta: r.body?.meta || null };
}
async function dynamic(prof, origin, dest, extra = {}) {
  const r = await aetemJson('/ocoka/approach/dynamic', { ...prof, n_divisions: 5, origin: { lng: origin[0], lat: origin[1] }, destination: { lng: dest[0], lat: dest[1] }, ...extra }, E2F_MS);
  const why = whyOf(r);
  return why ? { why, list: [], meta: null } : { why: '', list: candidatesOf(r.body).slice(0, 1), meta: r.body?.meta || null };
}
// 우리 구역 안 구간의 길이 · 시간 — aetem 이 그 선을 다시 잰다 (구간이 여럿이면 더한다). 실패하면 길이만 (우리가 잰 값) · 시간 0
async function evalRuns(prof, runs) {
  let kmSum = 0, hSum = 0, ok = true;
  for (const run of runs.slice(0, 4)) {
    const r = await aetemJson('/ocoka/approach/manual-eval', { ...prof, coordinates: thin(run, 800) }, 30000);
    if (r.ok && r.body?.available && num(r.body.length_km)) { kmSum += r.body.length_km; hSum += num(r.body.travel_time_h) ? r.body.travel_time_h : 0; } else { ok = false; kmSum += lineKm(run); }
  }
  return { km: Math.round(kmSum * 10) / 10, h: ok ? Math.round(hSum * 100) / 100 : 0 };
}
const ringClosed = (r) => [...r, r[0]];
const keyOf = (type, pts) => { const m = resample(pts, 3)[1] || pts[0], a = pts[0], b = pts[pts.length - 1]; return type + crypto.createHash('sha1').update([a, m, b].map((p) => Math.round(p[0] * 2e3) + '_' + Math.round(p[1] * 2e3)).join('|')).digest('hex').slice(0, 10); };
// 도보 (보병 · 침투 · 트럭 + 도보의 도보 구간) 의 울타리 — aetem 화면은 도보를 파생 책임지역 고리에 가둔다 (IpbDashboard.tsx footConfineRing 「관심지역이면 북·남 외곽 우회가 후보로 잡혔다」).
//   우리 목표는 상급부대 수준이라 우리 작전지역 밖에 있다 → 우리 작전지역 + 목표 + 출발점을 감싸는 볼록 껍질에 600 m 여유를 둔 고리 (전에는 관심지역 — 보병 주 접근로가 구역 밖으로 12 km 를 돌았다 · 검수 2026-12-03)
export function fenceOf(sector, pts, padKm = 0.6) {
  const ring = hullRing([...(Array.isArray(sector) ? sector : []), ...(pts || []).filter(isLL)], padKm);
  return ring ? { confine_polygon: ringClosed(ring) } : {};
}
// 구역 안 구간 사이에 낀 구역 밖 구간 가운데 가장 긴 것 km (0 = 나갔다 다시 들어오지 않는다)
export function detourKm(pts, ring) {
  const P = (pts || []).filter(isLL); if (P.length < 2 || !Array.isArray(ring) || ring.length < 3) return 0;
  let best = 0, cur = 0, seenIn = inRing(P[0], ring), out = !seenIn;
  for (let i = 1; i < P.length; i++) {
    const inside = inRing(P[i], ring), d = kmBetween(P[i - 1], P[i]);
    if (!inside) { if (seenIn) cur += d; out = true; }
    else { if (out && seenIn) best = Math.max(best, cur); cur = 0; out = false; seenIn = true; }
  }
  return Math.round(best * 10) / 10;
}
// 선이 주방어지역 안을 지나는 길이 km (경계에서 50 m 안은 세지 않는다)
export function kmInside(pts, rings) {
  const R = (rings || []).filter((r) => r.length >= 3), P = resample(pts || [], 120);
  if (P.length < 2 || !R.length) return 0;
  const step = lineKm(pts) / (P.length - 1);
  return Math.round(P.filter((p) => R.some((r) => inRing(p, r) && kmToPath(p, ringClosed(r)) > 0.05)).length * step * 10) / 10;
}

// 후보 하나 → 도형 (파일) 과 표 행의 재료. legs = 트럭 + 도보의 두 구간 [{ prof, pts }] (없으면 한 구간)
async function finish(type, c, S, legs = null) {
  const clip = clipToRing(c.pts, S.sector);
  let inKm = 0, inH = 0;
  if (clip.runs.length) {
    if (legs) for (const leg of legs) { const cl = clipToRing(leg.pts, S.sector); if (cl.runs.length) { const e = await evalRuns(leg.prof, cl.runs); inKm += e.km; inH += e.h; } }
    else { const e = await evalRuns(AV_PROFILE[type], clip.runs); inKm = e.km; inH = e.h; }
  }
  return { geo: { pts: c.pts, runs: clip.runs, ent: clip.ent, ext: clip.ext, ticks: c.ticks || [], o: c.pts[0], d: c.pts[c.pts.length - 1], ...(c.dis ? { dis: c.dis, cut: c.cut } : {}), ...(c.straight ? { straight: 1 } : {}) },
    row: { km: c.km, h: c.h, inKm: Math.round(inKm * 10) / 10, inH: Math.round(inH * 100) / 100, ent: mgrs(clip.ent), ext: mgrs(clip.ext), ...(clip.kms.length > 1 ? { inRuns: clip.kms } : {}), ...(c.roadW ? { roadW: c.roadW } : {}), ...(c.road ? { road: c.road } : {}),
      ...(c.dis ? { dis: mgrs(c.dis), vKm: c.vKm, vH: c.vH, fKm: c.fKm, fH: c.fH } : {}) } };
}
// 트럭 + 도보 한 갈래: foots = 하차 지점을 정할 도보 접근로 후보들 (보병 유형에서 이미 받은 것 — 없거나 쓸 수 없으면 여기서 받는다) · dis = 교관이 옮긴 하차 지점 (있으면 그것)
//   aetem 규칙 (terrain_engine/spatial/hybrid_approach.py 「트럭은 주방어 앞선 너머로 가지 않는다」 — 차량 그래프 = 적지종심 ∪ 경계지역):
//   하차 지점은 경계지역 · 적지종심을 거쳐 주방어지역에 들어서는 도보 접근로로만 정하고, 트럭 구간은 적지종심 ∪ 경계지역 (+ 출발점) 울타리 안에서 받는다. 그래도 주방어지역을 300 m 넘게 지나면 그 갈래는 만들지 않는다 (검수 2026-12-03)
async function hybridFrom(t, S, origin, obj, foots = [], dis = null) {
  let D = dis;
  if (!D) {
    for (const fp of foots) { D = dismountPoint(fp, S.zones); if (D) break; }
    if (!D) {
      const f = await e2f(t, AV_HYB_FOOT, origin, obj, { ...fenceOf(S.sector, [...objPts(obj), origin]), n_candidates: 3 });
      if (f.why) return { why: f.why };
      for (const c of f.list) { D = dismountPoint(c.pts, S.zones); if (D) break; }
    }
    if (!D) return { why: 'nozone' };
  }
  const front = [...(S.zones.deep || []), ...(S.zones.security || [])].flat();
  let veh = await dynamic(AV_PROFILE.hyb, origin, D, front.length >= 3 ? fenceOf(front, [origin, D], 0.25) : {});
  if (veh.why || !veh.list.length) veh = await dynamic(AV_PROFILE.hyb, origin, D);
  if (veh.why || !veh.list.length) return { why: veh.why || 'noroute' };
  if (!dis && kmInside(veh.list[0].pts, S.zones.mba) > 0.3) return { why: 'nozone' };
  const walk = await e2f(t, AV_HYB_FOOT, D, obj, { ...fenceOf(S.sector, [...objPts(obj), D]), n_candidates: 1 });
  if (walk.why || !walk.list.length) return { why: walk.why || 'noroute' };
  const v = veh.list[0], f = walk.list[0];
  return { why: '', c: { pts: [...v.pts, ...f.pts.slice(1)], cut: v.pts.length - 1, dis: ll5(D), km: Math.round((v.km + f.km) * 10) / 10, h: Math.round((v.h + f.h) * 100) / 100, vKm: v.km, vH: v.h, fKm: f.km, fH: f.h, road: f.road, ticks: [], lane: '', cls: 'main' },
    legs: [{ prof: AV_PROFILE.hyb, pts: v.pts }, { prof: AV_HYB_FOOT, pts: f.pts }], meta: walk.meta };
}
// 접근로들에 aetem terrain-facts 의 평가 재료를 붙인다 (aetem 이름 규칙으로 넘긴다 — 한 번). 요약 문장 속의 aetem 이름 (「궤도 이동로 1」) 은 표의 번호 (A1) 로 바꾼다 — 종합 표가 번호로 말한다 (검수 2026-12-03)
async function addFacts(t, S, type, items) {
  if (!items.length) return null;
  const ops = S.ops.filter((o) => isLL(o?.ll)).slice(0, 12).map((o) => ({ side: 'blue', point: ll5(o.ll), name: null }));
  const labels = items.map((x, i) => `${AV_ROUTE[type]} ${i + 1}`);
  const r = await aetemJson('/ocoka/terrain-facts', { situation_id: sidOf(t), polygon: { type: 'Polygon', coordinates: [ringClosed(S.sector)] }, polygon_label: '작전지역', ops, routes: items.map((x, i) => ({ label: labels[i], coords: thin(x.geo.pts, 800) })) }, 60000);
  items.forEach((x, i) => { const f = r.ok ? factsOf(r.body, labels[i]) : { nums: {}, facts: { o: '', c: '', ob: '' } }; x.row.nums = f.nums; x.row.facts = f.facts; });
  if (!r.ok) return null;
  const toId = (s) => labels.map((l, i) => [l, 'A' + (i + 1)]).sort((a, b) => b[0].length - a[0].length).reduce((x, [l, id]) => x.split(l).join(id), String(s));
  return { sum: Object.fromEntries(['O', 'C', 'Ob'].map((k) => [k, sumOf(r.body)[k].sum.map(toId)])), obLine: obLine(r.body) };
}
// aetem 접근로 카드의 「분석결과」 서술 (POST /ocoka/approach-narrative — 요청 본문의 수치만 쓴다 · aetem DB 를 읽지 않는다). aetem 의 문장 다듬기 (LLM) 는 받지 않고 그 수치로 만든 정해진 서술 (det_narrative) 을 쓴다
async function narrative(t, type, rows) {
  const r = await aetemJson('/ocoka/approach-narrative', { situation_id: sidOf(t), force_label: type === 'inf' ? '침투' : AV_NAME[type], corridors: rows.map((x) => ({ length_km: x.km, travel_time_h: x.h || null, route_class: x.cls === 'main' ? 'main' : 'supporting', lane: x.id })) }, 30000);
  if (!r.ok || !r.body?.available) return '';
  const text = String(r.body.source === 'deterministic' ? r.body.narrative : r.body.det_narrative || (r.body.validation?.grounded ? r.body.narrative : '') || '');
  return text.split(/\n+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 1).join('\n').slice(0, 200); // 첫 줄만 (접근로 수 · 주 접근로의 거리 · 시간 — 수치로 만든 줄). 뒤의 줄은 어느 유형에나 붙는 일반론이라 싣지 않는다
}

// 유형 하나의 접근로 → { ok, routes { g: 도형 }, rows [표 행], starts [{ n, name, ll }], note, narr, sum, obLine } | { ok: false, why }
async function computeType(t, S, type, obj, axes, cache, order = '') {
  if (S.atk) return { ok: false, why: 'atk' };
  const groups = startsFor(type, S.enemy), prof = AV_PROFILE[type];
  const starts = groups.map((g, i) => ({ n: 'E' + (i + 1), name: g.name, ll: g.ll }));
  const far = (g) => objPts(obj).every((p) => kmBetween(g.ll, p) > 0.5) && inExtent(g.ll);
  const cands = [], notes = []; let why = '', meta = null;
  const push = (c, from, more = {}) => { if (cands.length < 5 && !cands.some((o) => Math.min(overlap(c.pts, o.pts), overlap(o.pts, c.pts)) > 0.6)) { cands.push({ ...c, from, ...more }); return true; } return false; };
  if (type === 'inf') {
    // aetem 침투로 = 목표마다 한 갈래 (/approach/dynamic — IpbDashboard.tsx 「침투조만 예외 — 아군 종심 HVT 지향 per-목표」):
    //   ① 적 작전예상도에 그려진 침투 · 습격로의 두 끝을 잇는다 (적 쪽 끝에서 출발) ② 명령서가 좌표로 적은 침투 목표 (「그린힐(DG48236410) 일대 … 침투」) 마다 가장 큰 경보병 · 보병 묶음에서
    const lanes = S.drawn.filter((d) => d.cls === 'inf').slice(0, 3), ec = S.all.length ? centre(S.all.map((u) => u.lnglat)) : null, ends = [];
    for (const d of lanes) {
      let a = d.pts[0], b = d.pts[d.pts.length - 1];
      if (ec && kmBetween(b, ec) < kmBetween(a, ec)) [a, b] = [b, a];
      if (!inExtent(a) || !inExtent(b)) { why = why || 'nodata'; continue; }
      const r = await dynamic(prof, a, b, fenceOf(S.sector, [a, b]));
      if (r.why) { why = why || r.why; continue; }
      for (const c of r.list) if (push(c, d.name ? `적 ${d.name}` : '적 침투부대', { to: d.name ? `${d.name} 목표` : '침투 목표', drawn: `작전예상도 ${d.name || '침투'}` })) ends.push(b);
    }
    const g0 = groups.filter((g) => inExtent(g.ll))[0];
    for (const tg of infilTargets(order)) {
      if (!g0 || cands.length >= 4 || ends.some((p) => kmBetween(p, tg.pt) < 0.5) || kmBetween(g0.ll, tg.pt) < 0.5) continue;
      const r = await dynamic(prof, g0.ll, tg.pt, fenceOf(S.sector, [g0.ll, tg.pt]));
      if (r.why) { why = why || r.why; continue; }
      for (const c of r.list) push(c, g0.name, { to: `${tg.name} (명령서 침투 목표)`, drawn: tg.name });
    }
    // 그려진 침투로도, 명령서의 침투 목표도 없을 때만: 출발 묶음에서 상급부대 수준의 목표까지 은밀 비용 경로 (enemy-to-friendly · 후보 3) — aetem 침투로 탭의 방식이 아니라 「은밀 경로 · 명령서 근거 없음」 으로 표시한다 (검수 2026-12-03)
    if (!cands.length && !why) {
      if (!groups.length) return { ok: false, why: 'noenemy' };
      for (const g of groups.filter(far).slice(0, 1)) { const r = await e2f(t, prof, g.ll, obj, { ...fenceOf(S.sector, [...objPts(obj), g.ll]), n_candidates: 3 }); if (r.why) { why = why || r.why; continue; } meta = meta || r.meta; for (const c of r.list) if (cands.length < 3) push(c, g.name, { alt: 1 }); }
    }
  } else if (type === 'hyb') {
    if (!groups.length) return { ok: false, why: 'noenemy' };
    for (const g of groups.filter(far)) {
      // 보병 유형에서 이미 받은 같은 출발의 도보 접근로들로 하차 지점을 정한다 (쓸 수 있는 것이 없으면 hybridFrom 이 새로 받는다)
      const foots = Object.values(cache?.types?.foot?.routes || {}).filter((x) => !x.hand && isLL(x.o) && kmBetween(x.o, g.ll) < 0.3 && Array.isArray(x.pts)).map((x) => x.pts);
      const r = await hybridFrom(t, S, g.ll, obj, foots);
      if (r.why) { why = why || r.why; continue; }
      meta = meta || r.meta;
      push(r.c, g.name, { legs: r.legs });
    }
  } else {
    if (!groups.length) return { ok: false, why: 'noenemy' };
    const res = await Promise.all(groups.filter(far).map((g) => e2f(t, prof, g.ll, obj, type === 'foot' ? fenceOf(S.sector, [...objPts(obj), g.ll]) : {})));
    groups.filter(far).forEach((g, i) => { const r = res[i]; if (r.why) { why = why || r.why; return; } meta = meta || r.meta; for (const c of r.list) push(c, g.name); });
  }
  if (!cands.length) return { ok: false, why: why || 'noroute', starts };
  // 구역 밖으로 나갔다 다시 들어오는 길 (1 km 넘게) 은 표시해 둔다 — 주 접근로로 삼지 않는다 (classify)
  for (const c of cands) { const d = detourKm(c.pts, S.sector); if (d > 1) c.detour = d; }
  notes.push(...roadNotes(meta, cands.length));
  // 번호 순서 (주 → 보조 → 침투 · 같은 구분 안에서는 aetem 이 찾은 순서) 로 세운 뒤에 이름을 붙인다 — 표의 A1 이 「궤도 이동로 1」 (aetem 이름 규칙의 연번) 이 되고, terrain-facts 에도 그 이름으로 넘긴다
  const cl0 = classify(cands, axes, type), ord = cands.map((_, i) => i).sort((a, b) => ['main', 'sub', 'inf'].indexOf(cl0[a].cls) - ['main', 'sub', 'inf'].indexOf(cl0[b].cls) || a - b), items = [];
  for (const [n, i] of ord.entries()) {
    const c = cands[i], f = await finish(type, c, S, c.legs || null), g = keyOf(type, c.pts);
    items.push({ g, geo: f.geo, row: { g, t: type, id: '', src: 'auto', ...cl0[i], name: `${AV_ROUTE[type]} ${n + 1}`, from: c.from || '', to: c.to || obj.name, ...f.row, ...(c.detour ? { warn: `구역 밖 우회 ${c.detour.toFixed(1)} km` } : {}), enemyUse: '', blueCounter: '' } });
  }
  const extra = await addFacts(t, S, type, items);
  const rows = renumber(items.map((x) => ({ ...x.row, nums: x.row.nums || {}, facts: x.row.facts || { o: '', c: '', ob: '' } })));
  const narr = await narrative(t, type, rows).catch(() => '');
  return { ok: true, routes: Object.fromEntries(items.map((x) => [x.g, x.geo])), rows, starts, note: [...new Set(notes)].slice(0, 3).join(' · ').slice(0, 200), narr, sum: extra?.sum || null, obLine: extra?.obLine || '' };
}

const readFile = (taskId) => { try { return JSON.parse(fs.readFileSync(fileOf(taskId), 'utf8')); } catch { return null; } };
function writeFile(taskId, j) {
  const f = fileOf(taskId); fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(j)); fs.renameSync(f + '.tmp', f);
}
const objOut = (o, gap = 0) => (o ? { by: o.by, name: o.name, ...(o.by === 'hand' ? { ll: o.pt } : {}), ...(gap > 0 ? { gap } : {}) } : null);
// 명령서 좌표로 만든 목표선과 적 작전예상도에 그려진 최근임무계선의 차이 km (1 km 넘을 때만 — 명령서의 「덕거(DG4666)」 같은 좌표는 1 km 칸의 한가운데다). 교관에게만 회색 한 줄로 알린다
export const objGap = (obj, pl) => { if (!obj?.line || !Array.isArray(pl) || pl.length < 2) return 0; const d = Math.max(...obj.line.map((p) => kmToPath(p, pl))); return d > 1 ? Math.round(d * 10) / 10 : 0; };
const editable = (req) => { const t = taskOf(req.params.id); if (!isBeforeOpen(t)) throw new HttpError(409, '진행 중인 과제는 문제지를 고칠 수 없습니다'); return t; };
const orderOf = (t) => { try { return source(t).order || ''; } catch { return ''; } };

export const avenues = express.Router();
avenues.post('/tasks/:id/avenues/analyze', need('instructor'), asyncRoute(async (req, res) => {
  const t = editable(req), type = typeOf(String(req.body?.type || '')), S = situationOf(t), order = orderOf(t), hq = hqQuote(order);
  // 관측소 후보 · 중요지형지물은 화면의 지금 값이 먼저 (방금 지형 분석한 것이 아직 저장되기 전일 수 있다) — 없으면 저장된 것
  if (Array.isArray(req.body?.ops)) S.ops = req.body.ops.filter(isLL).slice(0, 12).map((p) => ({ ll: ll5(p) }));
  const hand = req.body?.obj === null ? null : isLL(req.body?.obj) ? ll5(req.body.obj) : S.hand;
  const obj = S.sector ? objectiveOf(order, S, hand) : null;
  const geoOf = (x) => (x ? { routes: x.routes || {}, starts: x.starts || [], ok: !!x.ok, why: x.why || '' } : null), gap = objGap(obj, S.pl), objGeo = obj ? { by: obj.by, name: obj.name, ...(obj.line ? { line: obj.line } : { pt: obj.pt }), ...(obj.line && S.pl ? { pl: S.pl.map(ll5) } : {}) } : null;
  const fail = (why, more = {}) => res.json({ ok: false, t: type, why, hq, obj: objOut(obj, gap), objGeo, ...more });
  if (!S.sector) return fail('noring');
  if (!S.sector.some((p) => inExtent(p))) return fail('nodata');
  if (!obj) return fail('noobj');
  const axes = orderAxes(order, hq, S.drawn);
  const hash = crypto.createHash('sha1').update(JSON.stringify([ALGO, type, S.sector, S.zones, S.aoi, S.enemy.map((u) => [u.unit, u.lnglat]), S.atk, obj, axes, S.ops.map((o) => o?.ll || null), infilTargets(order), EXTENT])).digest('hex').slice(0, 16);
  const file = readFile(t.id) || { types: {} }, saved = file.types?.[type];
  if (saved?.hash === hash && !req.body?.force) return res.json({ ok: !!saved.ok, t: type, v: saved.v, why: saved.why || '', rows: saved.rows || [], obj: objOut(obj, gap), objGeo, hq, note: saved.note || '', narr: saved.narr || '', sum: saved.sum || null, obLine: saved.obLine || '', geo: geoOf(saved), cached: true });
  if (!aetemOn()) return fail('off');
  let r;
  try { r = await computeType(t, S, type, obj, axes, file, order); } catch (e) { console.error('접근로 분석 실패 — ' + (e.stack || e.message)); r = { ok: false, why: 'error' }; }
  const v = Date.now(), cur = readFile(t.id) || { types: {} };
  // 교관이 손으로 넣은 접근로의 도형은 그대로 둔다
  const keep = Object.fromEntries(Object.entries(cur.types?.[type]?.routes || {}).filter(([, x]) => x.hand));
  const transient = ['off', 'timeout', 'down', 'error'].includes(r.why);
  if (!transient) { cur.types = { ...(cur.types || {}), [type]: { v, hash, ok: !!r.ok, why: r.ok ? '' : r.why, routes: { ...keep, ...(r.routes || {}) }, rows: r.rows || [], starts: r.starts || [], note: r.note || '', narr: r.narr || '', sum: r.sum || null, obLine: r.obLine || '' } }; cur.v = v; cur.obj = objGeo; writeFile(t.id, cur); }
  if (!r.ok) return fail(r.why, { v, geo: transient ? null : geoOf(cur.types[type]) });
  res.json({ ok: true, t: type, v, rows: r.rows, obj: objOut(obj, gap), objGeo, hq, note: r.note || '', narr: r.narr || '', sum: r.sum || null, obLine: r.obLine || '', geo: geoOf(cur.types[type]) });
}));

// 접근로 하나 (교관이 지도에서 출발 · 도착을 찍었다 · 하차 지점을 옮겼다) — aetem 점 대 점 경로. aetem 이 못 주면 (꺼짐 · 자료 밖) 두 점을 잇는 곧은 선 (길이만 · 시간 없음)
avenues.post('/tasks/:id/avenues/route', need('instructor'), asyncRoute(async (req, res) => {
  const t = editable(req), b = req.body || {}, type = typeOf(String(b.type || '')), S = situationOf(t), order = orderOf(t);
  if (!S.sector) throw new HttpError(400, '작전지역이 있어야 접근로를 넣습니다');
  const file = readFile(t.id) || { types: {} }, old = /^[\w-]{1,24}$/.test(String(b.g || '')) ? file.types?.[type]?.routes?.[b.g] : null;
  const origin = isLL(b.origin) ? ll5(b.origin) : old?.o, obj = isLL(b.destination) ? { by: 'hand', name: '', pt: ll5(b.destination) } : objectiveOf(order, S, S.hand);
  if (!isLL(origin) || !obj) throw new HttpError(400, '출발점과 도착점이 있어야 합니다');
  let c = null, legs = null;
  if (aetemOn() && inExtent(origin) && objPts(obj).every((p) => inExtent(p))) {
    try {
      if (type === 'hyb') { const r = await hybridFrom(t, S, origin, obj, [], isLL(b.dismount) ? ll5(b.dismount) : null); if (!r.why) { c = r.c; legs = r.legs; } }
      else if (obj.pt) { const r = await dynamic(AV_PROFILE[type], origin, obj.pt); c = r.list[0] || null; }
      else { const r = await e2f(t, AV_PROFILE[type], origin, obj, { n_candidates: 1 }); c = r.list[0] || null; }
    } catch (e) { console.error('접근로 한 갈래 실패 — ' + e.message); }
  }
  const dest = obj.pt || obj.line[Math.floor(obj.line.length / 2)];
  if (!c) c = { pts: [origin, ll5(dest)], km: Math.round(kmBetween(origin, dest) * 10) / 10, h: 0, ticks: [], straight: 1 };
  const f = c.straight ? { geo: { pts: c.pts, ...(() => { const cl = clipToRing(c.pts, S.sector); return { runs: cl.runs, ent: cl.ent, ext: cl.ext }; })(), ticks: [], o: origin, d: ll5(dest), straight: 1 }, row: { km: c.km, h: 0, inKm: clipToRing(c.pts, S.sector).km, inH: 0, ent: mgrs(clipToRing(c.pts, S.sector).ent), ext: mgrs(clipToRing(c.pts, S.sector).ext) } } : await finish(type, c, S, legs);
  const g = 'h' + keyOf(type, c.pts).slice(type.length), item = { g, geo: { ...f.geo, hand: 1 }, row: { ...f.row } };
  if (!c.straight) { const tmp = [{ ...item }]; try { await addFacts(t, S, type, tmp); item.row = tmp[0].row; } catch { /* 평가 재료 없이 */ } }
  const cur = readFile(t.id) || { types: {} }, T = cur.types?.[type] || { v: 0, hash: '', ok: true, why: '', routes: {}, rows: [], starts: [], note: '' };
  cur.types = { ...(cur.types || {}), [type]: { ...T, routes: { ...T.routes, [g]: item.geo } } }; cur.v = Date.now(); writeFile(t.id, cur);
  res.json({ ok: true, t: type, g, v: cur.v, straight: !!c.straight, geo: item.geo, row: { nums: {}, facts: { o: '', c: '', ob: '' }, ...item.row, to: obj.name || '' } });
}));

// 「적 이용 · 아군 대응」 — 사내 AI. 주는 것 = 행의 숫자 (이동 수단 · 길이 · 시간 · 구역 안 구간 · 통제 지형 · 관측 · 은폐 · 장애물) + 명령서 글. 근거가 없으면 빈 칸. AI 가 꺼져 있으면 빈 객체
export function draftPrompt(rows, s) {
  const line = (x, k) => String(x ?? '').replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, k);
  return `우리 부대: ${s.ours || '—'} (${s.type} 작전) · 작전지역: ${s.area || '—'}\n\n상급부대 작전명령서:\n${String(s.order || '').slice(0, 9000) || '없음'}\n\n`
    + '접근로 표의 행 (행 | 이동 수단 · 번호 · 이름 | 구분 | 출발 → 목표 | 길이 · 시간 · 우리 작전지역 안 구간 | 접근로에서 2 km 안의 고지 | 관측 · 은폐 · 장애물):\n'
    + rows.map((r) => `${r.key} | ${r.label} | ${r.cls} | ${line(r.ft, 80) || '—'} | ${r.w || '—'} | ${line(r.k, 80) || '—'} | ${line(r.facts, 320) || '—'}`).join('\n') + '\n\n'
    + `행마다 enemyUse (적이 이 접근로를 그 이동 수단으로 어떻게 쓸 것인가) · blueCounter (아군이 ${s.type} 작전에서 어떻게 대응할 것인가) 를 쓴다.\n`
    + `- 칸마다 ${AV_CELL}자 이내, 개조식 1~2개, 명사형으로 끝낸다 (「~ 가능」 「~ 제한」 「~ 필요」 「~ 유리」).\n`
    + '- 칸마다 그 행에 적힌 지명 · 고지 (K 번호) · 수치 가운데 하나 이상을 넣어 쓴다. 어느 접근로에나 들어맞는 말 (「기동 정체 및 화력 집중 취약」 「신속한 기동 가능」) 만으로 된 칸은 쓰지 않는다.\n'
    + '- 근거는 그 행의 수치와 위 명령서 글뿐이다. 근거가 없으면 그 칸은 빈 문자열로 둔다. 여러 행에 같은 문장을 되풀이하지 않는다.\n'
    + '- 행에 없는 지명 · 고지 번호 · 좌표 · 거리 · 시간을 새로 쓰지 않는다. 도로 · 축선 이름은 행에 「명령서 축선」 으로 적혀 있을 때만 쓴다. 표고 숫자로 「669m 고지」 같은 새 이름을 만들지 않는다.\n'
    // 뜻이 뒤집히지 않게 (검수 2026-12-03 — 「관측 구간 2.6 km」 를 관측거리로 읽거나, 적 뒤쪽 · 작전지역 밖 고지를 아군이 쓰는 지형으로 쓴 일): 행의 숫자가 무엇인지 못 박는다
    + '- 이 길은 적이 쓰는 접근로다. 「관측 a / b km」 = 전체 b km 가운데 아군 관측소 후보에서 보이는 구간 a km (관측거리가 아니다) · 「사각」 = 안 보이는 구간 · 「노출」 = 숲 · 지형에 가려지지 않는 구간 (적이 노출된다 — 아군의 관측 · 사격에 유리).\n'
    + '- 「2 km 안의 고지」 는 거리만 잰 것이다 (그 고지에서 접근로가 보이는지는 모른다) — 「통제」 「차단」 「감제」 의 근거로 쓰지 않는다. 「(작전지역 밖)」 이 붙은 고지는 아군이 점령 · 활용하는 지형으로 쓰지 않는다.\n'
    + `출력 (JSON만): {${rows.slice(0, 2).map((r) => `"${r.key}":{"enemyUse":"","blueCounter":""}`).join(',')}${rows.length > 2 ? ', …' : ''}}`;
}
// AI 응답 → { <행의 g>: { enemyUse, blueCounter } } (보낸 행만 · 40자)
export function draftCells(json, rows) {
  const out = {};
  for (const r of rows) { const c = json?.[r.key]; if (c && typeof c === 'object') { const e = cleanCell(c.enemyUse), b = cleanCell(c.blueCounter); if (e || b) out[r.g] = { enemyUse: e, blueCounter: b }; } }
  return out;
}
// 응답 거르기 (지시문만으로는 빈말 · 지어낸 수치가 남았다 — 검수 2026-12-03): 행에 없는 수치 · 고지 번호가 든 칸 · 그 행의 지명 · 수치가 하나도 없는 칸 · 여러 행에 같은 틀로 되풀이된 칸은 비운다 (shared/terrainRows.js vetCells)
export function vetDraft(cells, rows, order = '') {
  const text = Object.fromEntries(rows.map((r) => [r.g, [r.label, r.cls, r.ft, r.w, r.k, r.facts].join(' ')]));
  return vetCells(cells, text, order, ['enemyUse', 'blueCounter']);
}
// 화면이 보낸 행 → 프롬프트의 행 (글자 수 제한 · 아는 칸만)
export function draftRows(list) {
  const str = (x, k) => String(x ?? '').slice(0, k);
  return (Array.isArray(list) ? list : []).slice(0, 16).filter((r) => /^A\d{1,2}$/.test(String(r?.id)) && /^[\w-]{1,24}$/.test(String(r?.g))).map((r, i) => ({
    key: 'R' + (i + 1), g: String(r.g), label: `${AV_NAME[typeOf(r.t)]} ${r.id} ${str(r.name, 30)}`.trim(), cls: (AV_CLS_NAME[r.cls] || '보조') + (r.basis === 'ord' && r.axis ? ` (명령서 축선: ${str(r.axis, 20)})` : ''),
    ft: [str(r.from, 40), str(r.to, 60)].filter(Boolean).join(' → '),
    w: [Number(r.km) > 0 && `전체 ${Number(r.km).toFixed(1)} km`, hoursText(r.h) && `${hoursText(r.h)}`, Number(r.inKm) > 0 && `우리 작전지역 안 ${Number(r.inKm).toFixed(1)} km${hoursText(r.inH) ? ' · ' + hoursText(r.inH) : ''}`,
      Number(r.roadW) > 0 && `최소 도로 폭 ${r.roadW} m`, Number(r.road) > 0 && `도로 이용 ${Math.round(r.road)} %`, r.dis && `하차 지점 ${str(r.dis, 24)} (트럭 ${Number(r.vKm || 0).toFixed(1)} km → 도보 ${Number(r.fKm || 0).toFixed(1)} km)`].filter(Boolean).join(' · '),
    k: (Array.isArray(r.k) ? r.k : []).slice(0, 4).map((x) => str(x?.name, 30) + (x?.out ? ' (작전지역 밖)' : '')).filter((x) => x.trim()).join(', '),
    facts: [r.facts?.o, r.facts?.c, r.facts?.ob].map((x) => str(x, 160)).filter(Boolean).join(' / ')
  }));
}
avenues.post('/tasks/:id/avenues/draft', need('instructor'), asyncRoute(async (req, res) => {
  const t = editable(req), rows = draftRows(req.body?.rows);
  if (!rows.length || !compareEnabled || !(await llmUp(true))) return res.json({ ok: false, cells: {} });
  try {
    const src = source(t), j = parseJSON(await chat(ipbSystem(t.unit), draftPrompt(rows, src), 1800));
    res.json({ ok: true, cells: vetDraft(draftCells(j, rows), rows, src.order || '') });
  } catch (e) { console.error('접근로 AI 칸 실패 — ' + e.message); res.json({ ok: false, cells: {} }); }
}));

// 지도 도형 — 교관 · 문제지를 읽을 수 있는 학생 (지형분석을 「문제지에 넣기」 했을 때만). 표에 남아 있는 접근로의 도형만 준다 (교관이 지운 접근로의 선은 주지 않는다)
export function geoOut(file, rows) {
  const keep = Array.isArray(rows) ? new Set(rows.map((r) => r.g)) : null; // null = 모두 (교관 — 방금 분석한 행이 아직 저장되기 전일 수 있다)
  //   교관에게는 유형마다 aetem 이 접근로들을 견줘 쓴 요약 문장 (sum) · 장애물 한 줄 (obLine) 도 — 화면이 기준 유형의 것만 종합 · 장애물 표에 쓴다
  return { v: file?.v || 0, obj: file?.obj ? { by: file.obj.by, name: file.obj.name, ...(file.obj.line ? { line: file.obj.line } : { pt: file.obj.pt }), ...(Array.isArray(file.obj.pl) ? { pl: file.obj.pl } : {}) } : null,
    types: Object.fromEntries(Object.entries(file?.types || {}).map(([k, x]) => [k, { ok: !!x.ok, why: x.why || '', starts: x.starts || [], ...(keep ? {} : { sum: x.sum || null, obLine: x.obLine || '' }), routes: Object.fromEntries(Object.entries(x.routes || {}).filter(([g]) => !keep || keep.has(g))) }])) };
}
avenues.get('/tasks/:id/avenues/geo', need(), (req, res) => {
  const t = syncStatus(taskOf(req.params.id)), tr = P(t.brief, {})?.ipb?.terrain || {};
  if (req.user.role !== 'instructor' && !(canReadOrder(t, req.user.id) && tr.on)) throw new HttpError(404, '과제가 없습니다');
  const j = readFile(t.id);
  if (!j) throw new HttpError(404, '접근로 도형이 없습니다');
  res.set('cache-control', 'private, no-cache').json(geoOut(j, req.user.role === 'instructor' ? null : tr.av?.rows || []));
});
