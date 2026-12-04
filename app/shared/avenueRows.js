// 문제지 「지형분석 › 접근로」 의 표 — 이동 수단 유형 · 번호 · 우리 구역 구간 · 평가 등급 · 행 합치기 · 저장 검증 (순수 함수 · 서버와 화면이 같이 쓴다 — server test/avenues.test.js).
//   사용자 결정 (2026-12-03):
//     「접근로를 왜 탭으로 뺐지..? 지형분석 안에 있어야지」 → 지형분석의 마지막 하위 탭 · 저장도 brief.ipb.terrain.av (문제지에 넣기 하나)
//     「접근로도 aetem과 기준이 다르고」 「기준값은 aetem에서 잡아놓은거 기준으로 가줘. 만약 aetem에서 교범교리 기준으로 갔다고 하면. 그대로 따라줘」
//        → 접근로는 aetem 이 만드는 방식 · 기준 그대로 (aetem /ocoka/approach/* 를 부른다 — server map/avenues.js). 통행불가 지형 사이의 폭을 우리가 재던 계산 (corridor.js) 은 없앴다.
//     「접근로는 보병 기계병 등등등 따로 해야지」 「그래서 접근로는 걸어가냐 차타고 가냐.. 여러 개의 기준마다 따로 보여줘야 하는거고」 「차를 타고 가다가 중간에 내려서 걸어갈 수도 있고」
//        → 이동 수단마다 따로 (aetem IPB 탭과 같다): 기계화 (궤도) · 차량 (차륜) · 보병 (도보) · 침투로 (도보 은폐) · 트럭 + 도보 (타고 가다 내려 걷는다 — 하차 지점)
//     「우리 대대의 본부가 아니라 만약 여단이면 여단 본부가 목표고 우리 작전지역내 지나가는 길을 표시하는거잖아?」
//        → 목표 = 상급부대 수준의 적 목표 (명령서의 최근임무계선 · 없으면 상급부대 지휘소) · 표와 지도는 우리 작전지역을 지나는 구간 (진입 · 이탈 · 구역 안 길이 · 시간) 을 따로 보인다
//   주 / 보조 / 침투: 명령서의 타격방향 문장이 먼저 (basis 'ord') · 맞는 축선이 없을 때만 aetem 규칙 (비용 최저 후보 = 주타격 · 나머지 = 보조 — basis 'aetem' 「aetem 기준」).
//   표 한 행 = { g (지도 도형 열쇠), t (유형), id (A1 … 유형마다), src (auto 분석 · hand 교관), cls, basis, axis (맞은 명령서 축선), name (aetem 이름 규칙 「궤도 이동로 1」), from · to,
//               km · h (전체 길이 · 시간), inKm · inH (우리 구역 안), ent · ext (진입 · 이탈 MGRS — 구역 안에서 출발하면 ent ''), roadW (최소 도로 폭 m — 기계화), road (도로 이용 % — 보병 · 트럭 + 도보),
//               dis (하차 지점 MGRS) · vKm · vH · fKm · fH (트럭 구간 · 도보 구간), k [통제 지형 { n: K번호, name }], nums { see, len, hid, exp, long, river, pass } (평가 등급의 재료 — aetem terrain-facts),
//               facts { o 관측·사계, c 은폐·엄폐, ob 장애물 }, gr { goal, obs, cov, obst, mob, sw } (교관이 고른 등급 — 없으면 자동), enemyUse (적 이용), blueCounter (아군 대응), ed [교관이 고친 칸] }
//   숫자는 aetem 이 준 것 · 그 선을 우리 구역으로 잘라 aetem 이 다시 잰 것만 — 지어내지 않는다.

// 유형: [열쇠, 이름, aetem profile, aetem tactical, aetem 이름 규칙 (frontend/src/lib/ipb/approachName.ts ROUTE_NAME_PREFIX)]
export const AV_TYPES = [
  ['trk', '기계화', 'tracked', 'speed', '궤도 이동로'],
  ['whl', '차량', 'wheeled', 'speed', '차량 이동로'],
  ['foot', '보병', 'pedestrian', 'speed', '도보 이동로'],
  ['inf', '침투로', 'pedestrian', 'dismounted_infiltration', '침투로'],
  ['hyb', '트럭 + 도보', 'wheeled_2_5t', 'speed', '2½톤 + 도보 이동로']
];
const TYPES = AV_TYPES.map(([k]) => k);
export const typeOf = (t) => (TYPES.includes(t) ? t : 'trk');
export const AV_NAME = Object.fromEntries(AV_TYPES.map(([k, n]) => [k, n]));
export const AV_ROUTE = Object.fromEntries(AV_TYPES.map(([k, , , , r]) => [k, r]));
export const AV_PROFILE = Object.fromEntries(AV_TYPES.map(([k, , p, t]) => [k, { profile: p, tactical: t }]));
export const AV_HYB_FOOT = { profile: 'pedestrian', tactical: 'balance' }; // 트럭 + 도보의 도보 구간 (aetem dynamic_aoa.py — 2클래스 회랑의 도보 = pedestrian + balance)
// 유형마다 기준 한 줄 (표 아래 · aetem 값 그대로 · aetem 이 밝힌 교범이 있으면 그 이름 — docs/handoff/aetem-criteria.md). aetem 에 근거가 없는 값은 「aetem 값」 이라고만 쓴다
export const AV_CRIT = {
  trk: ['궤도 (K-1 기준) · 폭 3.6 m 이상 도로 · 도로 지속속도 45 km/h', '제한 경사 30 % (17°) · 불가 45 % (24°) — ATP 2-01.3 §3-12'],
  whl: ['차륜 (K808 기준) · 도로 지속속도 35 km/h', '제한 경사 15° · 불가 22° — aetem 조정값 (교범 수치 아님)'],
  foot: ['도보 · 지속속도 4 km/h — ATP 3-21.18 · 도로 우선 (도로 10 m 안 비용 × 0.3 · 도로 이용 70 % 이상) — aetem 값', '경사 주의 17° · 곤란 27° · 불가 35° — TC 3-97.61'],
  // 침투로: 우리가 부르는 것은 pedestrian + dismounted_infiltration 비용면이다 (aetem app/routers/ocoka_region.py 「침투조 탭과 같은 래스터, 은폐 가중 0.76」 · IpbDashboard.tsx 「'은밀' 실측값 0.05/0.14/0.05/0.76」).
  //   전에 적었던 「은폐 0.75 · 엄폐 0.10 · 사각 0.15 · 35° 차단」 은 핵심지형 사슬 전용 면 (conceal_cost.py) 의 값이라 지웠다 (검수 2026-12-03)
  inf: ['도보 · 은밀 비용면 (dismounted_infiltration — 은폐 가중 0.76) — aetem 값 (교범 근거 표기 없음)', '목표마다 한 갈래 — 적 작전예상도에 그려진 침투 · 습격로 · 명령서가 좌표로 적은 침투 목표'],
  // 트럭 구간: aetem 이 평창에서 2½톤 전용 속도면 없이 차륜 속도면으로 계산한다 (응답 meta cost_fallback) — 「38 km/h」 (K511 도로 지속속도) 로 달린 시간이 아니다 (검수 2026-12-03)
  hyb: ['2½톤 기준 · 트럭 구간은 aetem 차륜 속도면으로 계산 (2½톤 전용 자료 없음) → 하차 → 도보 4 km/h (ATP 3-21.18)', '하차 지점 = 경계지역 앞선에서 도보 접근로가 주방어 앞선을 넘는 곳에 가장 가까운 점 · 트럭은 주방어지역에 들어가지 않는다 — aetem 규칙']
};
export const AV_GRADE_NOTE = '등급은 이 유형의 접근로끼리 견준 상대 순위 (적에게 유리할수록 양호) — ATP 2-01.3 ¶4-23 · ¶6-35 · 차이가 5 % 이하면 모두 보통 (aetem 실험값)';
export const AV_CLS = [['main', '주'], ['sub', '보조'], ['inf', '침투']];
export const AV_CLS_NAME = Object.fromEntries(AV_CLS);
// 구분의 근거: ord 명령서 (타격방향 문장 · 적 작전예상도의 축선) · aetem aetem 규칙 (비용 최저 = 주) · alt 명령서에 침투 목표가 없어 은밀 비용으로 받은 경로 (aetem 침투로 탭의 방식은 아니다)
export const AV_BASIS = { ord: '명령서', aetem: 'aetem 기준', alt: '은밀 경로 · 명령서 근거 없음' };
// 학생 문제지에는 내부 시스템 이름을 쓰지 않는다 (검수 2026-12-03 — 「aetem 기준」 → 「지형 기준」 · 인수인계 결정 5 「지형만으로 정했으면 지형 기준 표시」)
export const AV_BASIS_STUDENT = { ord: '명령서', aetem: '지형 기준', alt: '은밀 경로 · 명령서 근거 없음' };
export const noAetem = (s) => String(s ?? '').replace(/aetem 조정값/g, '자동 분석 조정값').replace(/aetem 실험값/g, '자동 분석 값').replace(/aetem 차륜/g, '차륜').replace(/\s*—\s*aetem (?:값|규칙)/g, '').replace(/aetem\s*/g, '');
export const AV_CELL = 40; // 사내 AI 가 쓰는 칸 (적 이용 · 아군 대응) 길이
export const AV_GRADES = [['good', '양호'], ['fair', '보통'], ['poor', '불량']];
export const AV_GRADE_NAME = Object.fromEntries(AV_GRADES);
// 평가 열: [열쇠, 이름] — aetem 평가표 (IpbDashboard AvenueMatrix: 목표 · 관측 · 은엄폐 · 장애물 · 기동 · 전환). 전환은 aetem 도 손으로만 넣는다
export const AV_EVAL = [['goal', '목표 접근'], ['obs', '관측·사계'], ['cov', '은폐·엄폐'], ['obst', '장애물'], ['mob', '기동'], ['sw', '전환']];
const CLS = AV_CLS.map(([k]) => k), GR = AV_GRADES.map(([k]) => k);
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const isLL = (p) => Array.isArray(p) && p.length >= 2 && num(Number(p[0])) && num(Number(p[1])) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(Number(x) * 1e5) / 1e5;
const cut = (x, n) => String(x ?? '').slice(0, n);
const idOf = (x, n = 24) => String(x ?? '').replace(/[^\w-]/g, '').slice(0, n);
const filled = (x) => !!String(x ?? '').trim();
export const avLabel = (r) => String(r?.id || '');
// 시간 (h) → 「8분」 「2시간 37분」 (값이 없으면 '')
export const hoursText = (h) => { const m = Math.round(Number(h) * 60); return !Number.isFinite(m) || m <= 0 ? '' : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
export const kmText = (k) => (Number(k) > 0 ? `${Number(k).toFixed(1)} km` : '');

// ── 기하 ──
const KY = 110.57, kxOf = (lat) => Math.cos(lat * Math.PI / 180) * 111.32;
export const kmBetween = (a, b) => Math.hypot((a[0] - b[0]) * kxOf((a[1] + b[1]) / 2), (a[1] - b[1]) * KY);
export const lineKm = (pts) => { let s = 0; for (let i = 1; i < (pts || []).length; i++) s += kmBetween(pts[i - 1], pts[i]); return s; };
export function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// 선분 a-b 가 고리의 변과 만나는 점들 (a 에서 가까운 순) → [[t (0 ~ 1), [lng, lat]] …]
function crossings(a, b, ring) {
  const out = [], dx = b[0] - a[0], dy = b[1] - a[1];
  for (let i = 0; i < ring.length; i++) {
    const c = ring[i], d = ring[(i + 1) % ring.length], ex = d[0] - c[0], ey = d[1] - c[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-18) continue;
    const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, s = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den;
    if (t >= 0 && t <= 1 && s >= 0 && s <= 1) out.push([t, [a[0] + dx * t, a[1] + dy * t]]);
  }
  return out.sort((p, q) => p[0] - q[0]);
}
// 선을 고리 (우리 작전지역) 로 자른다 → { runs: [구역 안 구간 (경계에서 보간한 점 포함)], km (구역 안 길이 합), ent (첫 진입점 | null — 구역 안에서 출발), ext (마지막 이탈점 | null — 구역 안에서 끝남) }
export function clipToRing(pts, ring) {
  const line = (Array.isArray(pts) ? pts : []).filter(isLL), R = (Array.isArray(ring) ? ring : []).filter(isLL);
  if (line.length < 2 || R.length < 3) return { runs: [], km: 0, ent: null, ext: null, gates: [], kms: [] };
  const runs = [], gates = []; let cur = null, ent = null, ext = null, first = true, inside = inRing(line[0], R);
  if (inside) cur = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    for (const [, p] of crossings(a, b, R)) {
      gates.push([r5(p[0]), r5(p[1])]);
      if (inside) { cur.push(p); runs.push(cur); cur = null; ext = p; }
      else { cur = [p]; if (first && !runs.length) ent = p; ext = null; }
      inside = !inside; first = false;
    }
    if (inside) { if (!cur) cur = []; cur.push(b); }
  }
  if (cur && cur.length > 1) { runs.push(cur); ext = null; }
  const ok = runs.filter((r) => r.length > 1 && lineKm(r) > 0.02);
  return { runs: ok.map((r) => r.map((p) => [r5(p[0]), r5(p[1])])), km: Math.round(ok.reduce((s, r) => s + lineKm(r), 0) * 100) / 100, ent: ok.length && ent ? [r5(ent[0]), r5(ent[1])] : null, ext: ok.length && ext ? [r5(ext[0]), r5(ext[1])] : null,
    // gates = 경계를 넘는 모든 점 (구역을 여러 번 드나드는 접근로 — 지도의 진입 · 이탈 고리는 이 점마다) · kms = 구간마다 길이
    gates: ok.length ? gates : [], kms: ok.map((r) => Math.round(lineKm(r) * 10) / 10) };
}
// 선을 줄인다 (Douglas–Peucker · 허용오차 tolKm — 기본 5 m). 고르게 솎으면 구불구불한 길이 짧아져 전체 길이 (aetem 값) 와 구역 안 길이 · 평가 재료의 분모가 4 ~ 9 % 어긋났다 (검수 2026-12-03)
export function simplify(pts, tolKm = 0.005, max = 1500) {
  const P = (Array.isArray(pts) ? pts : []).filter(isLL);
  if (P.length <= 2) return P.map((p) => [p[0], p[1]]);
  const kx = kxOf(P[0][1]), X = P.map((p) => [p[0] * kx, p[1] * KY]);
  const run = (tol) => {
    const keep = new Uint8Array(P.length); keep[0] = 1; keep[P.length - 1] = 1;
    const st = [[0, P.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); if (b - a < 2) continue;
      const ax = X[a][0], ay = X[a][1], dx = X[b][0] - ax, dy = X[b][1] - ay, l2 = dx * dx + dy * dy;
      let best = -1, bi = -1;
      for (let i = a + 1; i < b; i++) { const t = l2 ? Math.max(0, Math.min(1, ((X[i][0] - ax) * dx + (X[i][1] - ay) * dy) / l2)) : 0, d = Math.hypot(X[i][0] - ax - t * dx, X[i][1] - ay - t * dy); if (d > best) { best = d; bi = i; } }
      if (best > tol) { keep[bi] = 1; st.push([a, bi], [bi, b]); }
    }
    return P.filter((_, i) => keep[i]);
  };
  let tol = tolKm, out = run(tol);
  while (out.length > max && tol < 0.2) { tol *= 2; out = run(tol); }
  return out.map((p) => [p[0], p[1]]);
}
// 점에서 선까지 km (평면 근사)
export function kmToPath(p, pts) {
  if (!isLL(p) || !Array.isArray(pts) || !pts.length) return Infinity;
  const k = kxOf(p[1]); let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[i + 1] || a, ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * KY, bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * KY;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
// 접근로에서 2 km 안의 고지 (중요지형지물 표의 행 가운데 — K 번호 = 그 표의 지금 순서). 화면이 그릴 때마다 지금 표로 계산한다 — 행에 저장해 두면 표의 행을 지우거나 넣을 때 번호가 어긋났다 (검수 2026-12-03).
//   2 km = aetem 중요지형 감제 기준의 사계 (key_terrain_avenue.py) — aetem 은 여기에 가시선 · 비고 60 m 이상을 더 본다 (상황 DB 가 있어야 해 우리는 못 받는다). 그래서 「통제」 라 쓰지 않고 「2 km 안 고지」 라고만 쓴다.
//   고지만 (aetem 이 준 후보 · 이름이 고지 · 산 · 봉 · 능선 · 고개인 행) — 골짜기의 시설 (정비공장 · 성당) 은 접근로를 내려다보는 지형이 아니다
export const isHill = (r) => !!r && (r.src === 'auto' || /\d\s*고지|고지군|[가-힣](?:산|봉|령|재)(?:\s|$|\()|능선|고개/.test(String(r.name ?? '')));
export function nearHills(kt, pts, nearKm = 2) {
  if (!Array.isArray(pts) || pts.length < 2) return [];
  return (Array.isArray(kt) ? kt : []).map((r, i) => (isLL(r?.ll) && isHill(r) ? { n: 'K' + (i + 1), name: String(r.name || '').slice(0, 40), d: kmToPath(r.ll, pts), ...(r.out ? { out: 1 } : {}) } : null))
    .filter((x) => x && x.d <= nearKm).sort((a, b) => a.d - b.d).slice(0, 4).map(({ d, ...x }) => x);
}
// 두 선이 겹치는 정도: a 의 점 가운데 b 에서 nearKm (150 m — aetem 후보 겹침 판정 폭) 안에 있는 비율
export function overlap(a, b, nearKm = 0.15) {
  const A = resample(a || [], 60), B = (b || []).filter(isLL);
  if (!A.length || B.length < 2) return 0;
  return A.filter((p) => kmToPath(p, B) <= nearKm).length / A.length;
}
// 선 위에 같은 간격으로 n 점 (줄인 선은 꼭짓점 간격이 고르지 않다 — 겹침 · 축선 맞춤은 길이 기준으로 잰다)
export function resample(pts, n) {
  const P = (Array.isArray(pts) ? pts : []).filter(isLL);
  if (P.length < 2 || n < 2) return P.map((p) => [p[0], p[1]]);
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + kmBetween(P[i - 1], P[i]));
  const L = cum[cum.length - 1], out = []; if (!(L > 0)) return [[P[0][0], P[0][1]]];
  let j = 1;
  for (let k = 0; k < n; k++) { const d = L * k / (n - 1); while (j < P.length - 1 && cum[j] < d) j++; const t = Math.max(0, Math.min(1, (d - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1))); out.push([P[j - 1][0] + (P[j][0] - P[j - 1][0]) * t, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * t]); }
  return out;
}
// 점들의 볼록 껍질을 바깥으로 padKm 넓힌 고리 (도보 접근로의 울타리 — server map/avenues.js fenceOf)
export function hullRing(points, padKm = 0) {
  const P = [...new Map((Array.isArray(points) ? points : []).filter(isLL).map((p) => [p[0].toFixed(5) + ',' + p[1].toFixed(5), [Number(p[0]), Number(p[1])]])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return null;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...P].reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const H = [...lo.slice(0, -1), ...up.slice(0, -1)];
  if (H.length < 3) return null;
  if (!(padKm > 0)) return H.map((p) => [r5(p[0]), r5(p[1])]);
  // 꼭짓점마다 바깥쪽 (두 변의 바깥 법선의 합) 으로 민다 — 볼록이라 겹치지 않는다
  const c = [H.reduce((x, p) => x + p[0], 0) / H.length, H.reduce((x, p) => x + p[1], 0) / H.length], kx = kxOf(c[1]);
  return H.map((p, i) => {
    const a = H[(i + H.length - 1) % H.length], b = H[(i + 1) % H.length], nrm = (u, v) => { const dx = (v[0] - u[0]) * kx, dy = (v[1] - u[1]) * KY, l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
    const n1 = nrm(a, p), n2 = nrm(p, b), mx = n1[0] + n2[0], my = n1[1] + n2[1], ml = Math.hypot(mx, my) || 1, k = padKm / Math.max(0.35, (mx * n1[0] + my * n1[1]) / ml);
    return [r5(p[0] + (mx / ml) * k / kx), r5(p[1] + (my / ml) * k / KY)];
  });
}

// ── aetem terrain-facts 의 접근로별 줄 → 평가 재료 ──
const KM_RE = /(-?\d+(?:\.\d+)?)\s*km/g;
const kms = (v) => [...String(v ?? '').matchAll(KM_RE)].map((m) => Number(m[1]));
// body = aetem /ocoka/terrain-facts 응답 · label = 넘긴 접근로 이름 → { nums, facts } (값이 없는 줄은 뺀다 — 관측소가 없으면 관측 줄이 통째로 없다)
export function factsOf(body, label) {
  const row = (k, name) => (Array.isArray(body?.[k]) ? body[k] : []).find((x) => x && !x.pending && String(x.label || '') === `${label} ${name}`) || null;
  const val = (r) => (r && r.value != null ? String(r.value).replace(/\s+/g, ' ').trim() : '');
  const see = val(row('O', '관측 구간')), dead = val(row('O', '사각 구간')); // 「화력우세/경합 구간」 줄은 쓰지 않는다 — 넘긴 관측소가 지형상 후보일 뿐 화기 진지가 아니다
  const cov = val(row('C', '은폐 구간 / 노출 구간')), long = val(row('C', '최장 노출 구간')), river = row('Ob', '하천 도하'), pass = row('Ob', '고개 통과');
  const sn = kms(see), cn = kms(cov), ln = kms(long), rm = /^(\d+)\s*회/.exec(val(river)), pv = val(pass);
  const nums = {};
  if (sn.length === 2 && sn[1] > 0) { nums.see = sn[0]; nums.len = sn[1]; }
  if (cn.length === 2 && cn[0] + cn[1] > 0) { nums.hid = cn[0]; nums.exp = cn[1]; }
  if (ln.length) nums.long = ln[0];
  if (rm && !/결측/.test(String(river?.note || ''))) nums.river = Number(rm[1]);
  if (pass && pass.value != null) nums.pass = pv === '없음' ? 0 : pv.split(' · ').filter((x) => x.trim()).length;
  const facts = {
    o: [sn.length === 2 ? `관측 ${sn[0].toFixed(1)} / ${sn[1].toFixed(1)} km` : see && `관측 구간 ${see}`, dead && `사각 ${dead}`].filter(Boolean).join(' · ').slice(0, 160),
    c: [cn.length === 2 ? `은폐 ${cn[0].toFixed(1)} / 노출 ${cn[1].toFixed(1)} km` : cov, long && `최장 노출 ${long}`].filter(Boolean).join(' · ').slice(0, 160),
    ob: [rm ? `하천 도하 ${rm[1]}회` : '', pass && pass.value != null ? (pv === '없음' ? '고개 통과 없음' : `고개 ${pv}`) : ''].filter(Boolean).join(' · ').slice(0, 160)
  };
  return { nums, facts };
}

// ── 평가 등급 (aetem frontend/src/lib/ipb/aoaAutoGrades.ts 그대로) ──
//   접근로 사이의 상대 순위: 순위 비율 ≤ 0.34 양호 · ≤ 0.67 보통 · 그 위 불량. 지표가 모두 낮을수록 양호 (적에게 유리).
//   차이가 임계 이하면 줄 세우지 않고 전부 보통 (flat): 비율 지표 5 %p · 개수 지표 1 · 거리 · 시간 지표는 최댓값의 5 %.
export const AV_SPREAD = { pct: 0.05, count: 1, ratio: 0.05 };
export function rankGrades(metrics, tie, spread) {
  const n = metrics.length, EPS = 1e-9;
  if (!n) return { grades: [], flat: false };
  const lo = Math.min(...metrics), hi = Math.max(...metrics);
  if (spread && n >= 2 && hi - lo <= (spread.relative ? spread.min * Math.max(Math.abs(hi), EPS) : spread.min) + EPS) return { grades: metrics.map(() => 'fair'), flat: true };
  const cmp = (a, b) => (metrics[a] - metrics[b]) || ((tie?.[a] ?? 0) - (tie?.[b] ?? 0));
  const order = metrics.map((_, i) => i).sort(cmp), out = new Array(n);
  let group = 0;
  order.forEach((idx, rank) => { if (rank > 0 && cmp(order[rank - 1], idx) !== 0) group = rank; const r = n === 1 ? 0 : group / (n - 1); out[idx] = r <= 0.34 ? 'good' : r <= 0.67 ? 'fair' : 'poor'; });
  return { grades: out, flat: false };
}
// 한 유형의 행들 → { g: { goal, obs, cov, obst, mob } } (자동 등급 — 재료가 없는 칸은 없다). 목표 = 거리 · 기동 = 시간 / 거리 · 관측 = 관측 구간 / 전장 · 은엄폐 = 노출 / (은폐 + 노출) (동률 = 최장 노출) · 장애물 = 고개 + 도하
export function autoGrades(rows) {
  const list = Array.isArray(rows) ? rows : [], out = Object.fromEntries(list.map((r) => [r.g, {}]));
  const put = (f, metric, spread, tie) => {
    const idx = list.map((_, i) => i).filter((i) => metric(list[i]) != null);
    const R = rankGrades(idx.map((i) => metric(list[i])), tie ? idx.map((i) => tie(list[i]) ?? 0) : null, spread);
    idx.forEach((i, j) => { out[list[i].g][f] = R.grades[j]; });
  };
  const n = (r) => r.nums || {};
  put('goal', (r) => (Number(r.km) > 0 ? Number(r.km) : null), { min: AV_SPREAD.ratio, relative: true });
  put('mob', (r) => (Number(r.km) > 0 && Number(r.h) > 0 ? Number(r.h) / Number(r.km) : null), { min: AV_SPREAD.ratio, relative: true });
  put('obs', (r) => (num(n(r).see) && n(r).len > 0 ? n(r).see / n(r).len : null), { min: AV_SPREAD.pct });
  put('cov', (r) => (num(n(r).hid) && num(n(r).exp) && n(r).hid + n(r).exp > 0 ? n(r).exp / (n(r).hid + n(r).exp) : null), { min: AV_SPREAD.pct }, (r) => n(r).long);
  put('obst', (r) => (num(n(r).pass) ? n(r).pass + (num(n(r).river) ? n(r).river : 0) : null), { min: AV_SPREAD.count });
  return out;
}
// 칸에 보일 등급: 교관이 고른 것 (gr) 이 먼저 · 없으면 자동
export const gradeOf = (r, auto, f) => (GR.includes(r?.gr?.[f]) ? r.gr[f] : auto?.[r?.g]?.[f] || '');

// ── 번호 · 구분 · 합치기 ──
// 번호 다시 매기기: 유형마다 주 → 보조 → 침투 순으로 A1 … (같은 구분 안에서는 있던 순서 — aetem 후보 순서)
export function renumber(rows) {
  const out = [];
  for (const t of TYPES) {
    (rows || []).map((r, i) => [r, i]).filter(([r]) => typeOf(r.t) === t).sort((p, q) => CLS.indexOf(p[0].cls) - CLS.indexOf(q[0].cls) || p[1] - q[1])
      // 자동 이름 (「도보 이동로 2」 — aetem 이름 규칙) 의 연번은 번호를 따라간다: 구분을 바꿔 번호가 다시 매겨지면 「A2 도보 이동로 3」 처럼 엇갈렸다 (검수 2026-12-03). 교관이 고친 이름은 그대로
      .forEach(([r], i) => out.push({ ...r, t, id: 'A' + (i + 1), ...(new RegExp('^' + AV_ROUTE[t].replace(/[+½]/g, (c) => '\\' + c) + ' \\d{1,2}$').test(String(r.name ?? '')) && !(r.ed || []).includes('name') ? { name: AV_ROUTE[t] + ' ' + (i + 1) } : {}) }));
  }
  return out;
}
// 교관이 고칠 수 있는 칸 (고치면 ed 에 남는다 — 다시 분석해도 그대로)
export const AV_EDIT = ['cls', 'name', 'from', 'to', 'o', 'c', 'ob', 'enemyUse', 'blueCounter', 'goal', 'obs', 'cov', 'obst', 'mob', 'sw'];
const FACT = ['o', 'c', 'ob'], GRF = AV_EVAL.map(([k]) => k);
const getCell = (r, f) => (FACT.includes(f) ? r.facts?.[f] : GRF.includes(f) ? r.gr?.[f] : r[f]);
const setCell = (r, f, v) => (FACT.includes(f) ? { ...r, facts: { ...(r.facts || {}), [f]: v } } : GRF.includes(f) ? { ...r, gr: { ...(r.gr || {}), [f]: v } } : { ...r, [f]: v });
// 구분을 교관이 고르면 「명령서 · aetem 기준」 꼬리표는 뗀다 (교관 판단이다)
export const patchRow = (r, f, v) => ({ ...setCell(r, f, v), ...(f === 'cls' ? { basis: '', axis: '' } : {}), ed: [...new Set([...(Array.isArray(r.ed) ? r.ed : []), f])] });
// 한 유형 (t) 의 새 분석 행 (auto) 을 저장된 행 (old — 모든 유형) 에 합친다:
//   교관이 고친 칸 (ed) 은 그대로 · 사내 AI 가 쓴 칸은 이미 있으면 그대로 · 손으로 넣은 행 (hand) · 다른 유형의 행은 그대로 · 지운 자동 행 (gone) 은 다시 넣지 않는다 ·
//   교관이 주로 정한 접근로가 있으면 aetem 규칙으로 붙인 「주」 는 보조로 내린다 (명령서가 가리킨 주는 그대로) · 도형이 없어진 자동 행은 교관이 고친 것만 남긴다
//   keep = false: 재료 (작전지역 · 적 부대 · 목표) 가 바뀌어 다시 받은 것 — 새 결과에 없는 자동 행은 고친 것이라도 버린다 (옛 목표로 가던 길이다 · 손으로 넣은 행은 남는다)
export function mergeRows(old = [], gone = [], auto = [], t = 'trk', keep = true) {
  const T = typeOf(t), mine = (old || []).filter((r) => r && typeOf(r.t) === T), prev = new Map(mine.map((r) => [r.g, r])), used = new Set();
  let out = (auto || []).filter((r) => !(gone || []).includes(r.g)).map((r) => {
    const o = prev.get(r.g);
    if (!o) return r;
    used.add(r.g);
    let m = { ...r };
    for (const f of Array.isArray(o.ed) ? o.ed : []) if (AV_EDIT.includes(f)) { m = setCell(m, f, getCell(o, f)); if (f === 'cls') { m.basis = ''; m.axis = ''; } }
    // 사내 AI 가 쓴 칸은 그 행의 수치 · 사실 글이 그대로일 때만 남긴다 — 작전지역이 바뀌어 수치가 달라졌는데 옛 문장 (「7.3km 구간 …」) 이 남았다 (검수 2026-12-03). 교관이 고친 칸 (ed) 은 위에서 이미 옮겼다
    const same = ['km', 'h', 'inKm', 'inH', 'dis'].every((f) => String(o[f] ?? '') === String(r[f] ?? '')) && FACT.every((f) => (o.ed || []).includes(f) || String(o.facts?.[f] ?? '') === String(r.facts?.[f] ?? ''));
    for (const f of ['enemyUse', 'blueCounter']) if (same && !filled(m[f]) && filled(o[f])) m[f] = o[f];
    return Array.isArray(o.ed) && o.ed.length ? { ...m, ed: o.ed } : m;
  });
  const rest = mine.filter((r) => !used.has(r.g) && (r.src !== 'auto' || (keep && Array.isArray(r.ed) && r.ed.length)));
  if ([...out, ...rest].some((r) => r.cls === 'main' && (r.src !== 'auto' || (r.ed || []).includes('cls'))))
    out = out.map((r) => (r.cls === 'main' && r.basis === 'aetem' && !(r.ed || []).includes('cls') ? { ...r, cls: 'sub' } : r));
  return renumber([...(old || []).filter((r) => r && typeOf(r.t) !== T), ...out, ...rest]);
}
// 사내 AI 가 쓴 칸을 빈 칸에만 넣는다 (교관이 쓴 것 · 이미 있는 것은 그대로). cells = { g: { enemyUse, blueCounter } }
export const cleanCell = (x, max = AV_CELL) => { const t = String(x ?? '').replace(/\s+/g, ' ').trim().replace(/[.。]+$/, ''); if (/^(없음|해당\s*없음|근거\s*없음|-|—)$/.test(t)) return ''; return t.length <= max ? t : t.slice(0, max).replace(/[\s,·]+\S*$/, '') || t.slice(0, max); };
export function fillCells(rows = [], cells = {}) {
  return rows.map((r) => {
    const c = cells?.[r.g]; if (!c) return r;
    const o = { ...r };
    for (const f of ['enemyUse', 'blueCounter']) if (!filled(o[f]) && !(r.ed || []).includes(f) && filled(c[f])) o[f] = cleanCell(c[f]);
    return o;
  });
}
// 사내 AI 를 부를 행이 남았는가 (빈 칸이 있고 교관이 비워 둔 것이 아닌 행 · 숫자가 있는 행만)
export const needDraft = (rows = []) => rows.filter((r) => Number(r.km) > 0 && ['enemyUse', 'blueCounter'].some((f) => !filled(r[f]) && !(r.ed || []).includes(f)));

// 지형분석의 관측·사계 · 은폐·엄폐 · 장애물 표에 넣을 「접근로 행」 (shared/terrainRows.js 의 행 모양): 기본 = 기계화 유형 (없으면 접근로가 있는 첫 유형)
//   → { t (쓴 유형), O: [행], C: [행], Ob: [행] } · 행 id = 'rt' + 번호 (A1 → rt1) · loc = 「A1 궤도 이동로 1」
export function routeRows(avRows) {
  // 기준 유형 = 우리 작전지역을 지나는 접근로 (inKm > 0) 가 있는 첫 유형 (기계화부터) — 없으면 평가 재료가 있는 첫 유형. 구역을 안 지나는 길이 우리 구역 분석의 기준이 되지 않게 (검수 2026-12-03)
  const all = Array.isArray(avRows) ? avRows : [], hasF = (r) => filled(r.facts?.o) || filled(r.facts?.c) || filled(r.facts?.ob);
  const t = TYPES.find((k) => all.some((r) => typeOf(r.t) === k && hasF(r) && Number(r.inKm) > 0)) || TYPES.find((k) => all.some((r) => typeOf(r.t) === k && hasF(r))) || '';
  const out = { t, O: [], C: [], Ob: [] };
  if (!t) return out;
  for (const r of all.filter((x) => typeOf(x.t) === t)) {
    const n = String(r.id || '').replace(/^A/, ''), loc = `${r.name || AV_ROUTE[t]} (${AV_NAME[t]})`;
    const mk = (an) => ({ id: 'rt' + n, k: 'rt', src: 'auto', loc, an, blue: '', red: '', use: '' });
    if (filled(r.facts?.o)) out.O.push(mk(r.facts.o));
    if (filled(r.facts?.c)) out.C.push(mk(r.facts.c));
    if (filled(r.facts?.ob)) out.Ob.push(mk(r.facts.ob));
  }
  return out;
}

// ── 명령서의 타격방향 문장 ──
// 원문 그대로 (최대 세 문장) — 주타격방향 · 보조타격방향 · 침투. 표 위 「상급부대 판단」 줄
export function hqQuote(text) {
  const seen = new Set(), sents = [];
  for (const s of String(text ?? '').split(/\n+|(?<=다\.)\s+/)) { const t = s.replace(/^\s*(?:[0-9가-하]{1,2}[).]|[①-⑳])\s*/, '').replace(/\s+/g, ' ').trim(); if (t.length >= 12 && t.length <= 400 && !seen.has(t)) { seen.add(t); sents.push(t); } }
  const pick = (re, also) => sents.find((s) => re.test(s) && (!also || also.test(s)));
  const main = pick(/주\s*타격\s*방향|주공\s*방향|주\s*접근로/, /적/), sub = pick(/보조\s*타격\s*방향|조공\s*방향|보조\s*접근로/, /적/);
  const inf = sents.find((s) => s !== main && s !== sub && /침투|우회대/.test(s) && /일대|축선|방향|접근로/.test(s) && /적|우회대/.test(s) && /것이다|판단|예상/.test(s));
  return [main, sub, inf].filter(Boolean).filter((s, i, l) => l.indexOf(s) === i).join('\n').slice(0, 1300);
}
// 명령서가 이름 붙인 축선 { main, sub, inf } (글 그대로). 「적 주타격방향: 6번 및 424번 도로 축선 / …」 꼴 · 「… 축선을 주타격방향으로」 꼴 · 「… 일대에서는 … 우회대가 … 침투」 꼴
export function axisNames(text) {
  const t = String(text ?? ''), out = {};
  for (const part of t.split(/\s*(?:\/|\n|;|,\s*(?=적\s))\s*/)) {
    const m = part.match(/(주\s*타격\s*방향|주공\s*방향|주\s*접근로|보조\s*타격\s*방향|조공\s*방향|보조\s*접근로|침투\s*방향|침투로)\s*[:：]\s*(.+)$/);
    if (m) { const k = /^주/.test(m[1]) ? 'main' : /^(보조|조공)/.test(m[1]) ? 'sub' : 'inf'; if (!out[k]) out[k] = m[2]; }
  }
  const tail = (s) => String(s || '').replace(/^.*인\s+/, '').replace(/\s+/g, ' ').trim();
  if (!out.main) { const m = t.match(/([가-힣0-9·\s]{2,30}?축선)[을를]\s*주\s*타격\s*방향/); if (m) out.main = tail(m[1]); }
  if (!out.sub) { const m = t.match(/보조\s*타격\s*방향은\s*(?:[가-힣0-9·\s]{2,30}?축선인\s+)?([가-힣0-9·\s]{2,40}?축선)/); if (m) out.sub = tail(m[1]); }
  if (!out.inf) { const m = t.match(/([가-힣0-9·]+(?:\s(?:및|과|와)\s[가-힣0-9·]+)?\s?(?:도로\s)?(?:일대|축선))에서는?[^.。]{0,80}?침투/); if (m) out.inf = tail(m[1]); }
  for (const k of Object.keys(out)) out[k] = cut(String(out[k]).replace(/\s+/g, ' ').trim(), 60);
  return out;
}
// 축선 글 → 도로 · 지명 낱말 (「6번 및 424번 도로 축선」 → 6번 · 424번 / 「후군동길 축선」 → 후군동길)
export const axisKey = (s) => String(s ?? '').replace(/\([^)]*\)/g, '').replace(/도로|축선|일대|방향|지역/g, '').replace(/\s+/g, '');
export const axisTokens = (s) => String(s ?? '').replace(/\([^)]*\)/g, ' ').split(/\s*(?:및|·|,|~|와\s|과\s)\s*/).map(axisKey).filter((x) => x.length >= 2 && x.length <= 14);

export const AV_V = 3; // 접근로를 만드는 방식 · 행의 모양이 바뀌면 올린다 — 저장된 접근로를 화면이 다시 받는다 (server map/avenues.js ALGO 와 함께)
// 분석이 낡았는지 견줄 지문: 우리 작전지역 고리 · 구역 · 적 부대 자리 · 과제 유형 · 교관이 옮긴 목표 (5자리 = 약 1 m 로 반올림)
export function avenueFp({ rings = [], units = [], type = '', obj = null } = {}) {
  let h = 5381, cnt = 0;
  const eat = (s) => { for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; };
  for (const ring of rings) { eat('|'); for (const p of Array.isArray(ring) ? ring : []) if (isLL(p)) { eat(r5(p[0]).toFixed(5) + ',' + r5(p[1]).toFixed(5) + ';'); cnt++; } }
  eat('#');
  for (const u of Array.isArray(units) ? units : []) if (u && isLL(u.lnglat)) { eat(String(u.unit ?? '') + '@' + r5(u.lnglat[0]).toFixed(5) + ',' + r5(u.lnglat[1]).toFixed(5) + ';'); cnt++; }
  eat('#' + type + '#v' + AV_V + '#');
  if (isLL(obj)) eat(r5(obj[0]).toFixed(5) + ',' + r5(obj[1]).toFixed(5));
  return cnt ? cnt + '-' + h.toString(36) : '';
}

// ── 저장 (brief.ipb.terrain.av) — 정해진 칸만 · 크기 제한 (server map/terrainShape.js terrainSave 가 부른다). 지도 도형은 여기 없다 (파일 — server map/avenues.js) ──
const pt = (p) => (isLL(p) ? [r5(p[0]), r5(p[1])] : null);
const nn = (x, max, dp = 1) => { const v = Number(x); const k = 10 ** dp; return Number.isFinite(v) && v >= 0 ? Math.round(Math.min(max, v) * k) / k : 0; };
export function avenueSave(v) {
  const out = { hq: cut(v?.hq, 1300) };
  const rows = (Array.isArray(v?.rows) ? v.rows : []).slice(0, 40).map((r, i) => {
    const ed = [...new Set((Array.isArray(r?.ed) ? r.ed : []).filter((f) => AV_EDIT.includes(f)))], n = r?.nums && typeof r.nums === 'object' ? r.nums : {};
    const nums = Object.fromEntries(['see', 'len', 'hid', 'exp', 'long', 'river', 'pass'].filter((f) => Number.isFinite(Number(n[f])) && n[f] !== null && n[f] !== '').map((f) => [f, nn(n[f], 9999, 2)]));
    const gr = Object.fromEntries(GRF.filter((f) => GR.includes(r?.gr?.[f]) || (r?.gr?.[f] === '' && ed.includes(f))).map((f) => [f, r.gr[f]]));
    return {
      id: /^A\d{1,2}$/.test(String(r?.id)) ? String(r.id) : '', t: typeOf(r?.t), g: idOf(r?.g) || 'h' + i, src: r?.src === 'auto' ? 'auto' : 'hand',
      cls: CLS.includes(r?.cls) ? r.cls : 'sub', basis: ['ord', 'aetem', 'alt'].includes(r?.basis) ? r.basis : '', axis: cut(r?.axis, 40), name: cut(r?.name, 60), from: cut(r?.from, 40), to: cut(r?.to, 60),
      km: nn(r?.km, 999), h: nn(r?.h, 999, 2), inKm: nn(r?.inKm, 999), inH: nn(r?.inH, 999, 2), ent: cut(r?.ent, 24), ext: cut(r?.ext, 24),
      ...(Array.isArray(r?.inRuns) && r.inRuns.length > 1 ? { inRuns: r.inRuns.slice(0, 6).map((x) => nn(x, 999)) } : {}), // 구역을 여러 번 드나들 때 구간마다 길이
      ...(Number(r?.roadW) > 0 ? { roadW: nn(r.roadW, 99) } : {}), ...(Number(r?.road) > 0 ? { road: Math.round(nn(r.road, 100)) } : {}),
      ...(filled(r?.dis) ? { dis: cut(r.dis, 24), vKm: nn(r?.vKm, 999), vH: nn(r?.vH, 999, 2), fKm: nn(r?.fKm, 999), fH: nn(r?.fH, 999, 2) } : {}),
      ...(Object.keys(nums).length ? { nums } : {}), ...(Object.keys(gr).length ? { gr } : {}),
      facts: { o: cut(r?.facts?.o, 160), c: cut(r?.facts?.c, 160), ob: cut(r?.facts?.ob, 160) }, enemyUse: cut(r?.enemyUse, 160), blueCounter: cut(r?.blueCounter, 160),
      ...(filled(r?.warn) ? { warn: cut(r.warn, 80) } : {}), ...(ed.length ? { ed } : {})
    };
  });
  const seen = new Set(), bad = rows.some((r) => { const k = r.t + r.id; if (!r.id || seen.has(k)) return true; seen.add(k); return false; });
  out.rows = bad ? renumber(rows) : rows;
  out.gone = (Array.isArray(v?.gone) ? v.gone : []).slice(0, 60).map((x) => idOf(x)).filter(Boolean);
  // 목표: 명령서에서 읽은 것 (by 'line' 최근임무계선 · 'cp' 상급부대 지휘소 · 'rear' 후방지역) | 교관이 지도에서 찍은 점 (by 'hand' — ll 이 저장된다)
  const o = v?.obj;
  if (o && typeof o === 'object') { const p = pt(o.ll); out.obj = { by: ['line', 'cp', 'rear', 'hand'].includes(o.by) ? o.by : '', name: cut(o.name, 60), ...(p ? { ll: p } : {}), ...(Number(o.gap) > 0 ? { gap: nn(o.gap, 99) } : {}) }; } // gap = 작전예상도에 그려진 최근임무계선과 명령서 좌표로 만든 선의 차이 km
  // 유형마다 「분석 결과」 글 (aetem approach-narrative · 교관이 고친 글) — { 유형: 글 } · ned = 교관이 고친 유형
  if (v?.narr && typeof v.narr === 'object') out.narr = Object.fromEntries(TYPES.filter((t) => filled(v.narr[t]) || (Array.isArray(v?.ned) && v.ned.includes(t))).map((t) => [t, cut(v.narr[t], 400)]));
  if (Array.isArray(v?.ned)) { const ned = TYPES.filter((t) => v.ned.includes(t)); if (ned.length) out.ned = ned; }
  const a = v?.an;
  if (a && typeof a === 'object') {
    out.an = { fp: cut(a.fp, 40).replace(/[^\w-]/g, ''), v: Number.isFinite(Number(a.v)) ? Number(a.v) : 0, at: cut(a.at, 30),
      // 유형마다: 분석했는지 (ok) · 안 됐으면 까닭 (why) · 안내 줄 (note — aetem 이 준 경고 「후보1 도로 이용 69 % < 70 %」 등) · 그 유형을 채운 사내 AI 분석 (ai)
      types: Object.fromEntries(TYPES.filter((t) => a.types?.[t] && typeof a.types[t] === 'object').map((t) => [t, { ok: a.types[t].ok ? 1 : 0, why: cut(a.types[t].why, 16).replace(/[^\w]/g, ''), fp: cut(a.types[t].fp, 40).replace(/[^\w-]/g, ''), note: cut(a.types[t].note, 200), ...(Number(a.types[t].ai) > 0 ? { ai: Number(a.types[t].ai) } : {}) }])) };
  }
  return out;
}
