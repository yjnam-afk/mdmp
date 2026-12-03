// 기동로 (mobility corridor) → 접근로 (avenue of approach) 의 계산 — 순수 함수 (express · DB · 통신 없음 — test/avenues.test.js).
//   (사용자 2026-12-03 「접근로는 저거로는 안될텐데」 「지도상 접근로는 정말 저거 하나일까」 「접근로의 개념을 봤을 땐 저거는 잘못 나온거 같음」 「접근로는 여전히..」)
//   접근로는 최소 비용 선이 아니다. 통합장애물도 (통행불가 NO-GO · 제한 SLOW-GO · 양호 GO) 에서
//     ① 기동로 = 통행불가 지형 사이의 통행 가능한 틈 — 틈의 폭이 그 안에서 전개할 수 있는 제대를 정한다
//     ② 폭으로 수용 제대를 나누고  ③ 이웃한 기동로를 묶어 접근로를 만들고  ④ 접근로마다 평가  ⑤ 주 / 보조 (+ 침투로) 로 나눈다.
//   여기: 좌표 (EPSG:5186 ↔ 경위도) · 격자 · 거리 변환 (폭) · 길 찾기 · 기동로 지표 · 묶기 · 지도 도형 (넓은 화살표 띠). 제대 · 주/보조 · 표 행은 shared/avenueRows.js.
//   격자 = aetem /ocoka/analyze-region 의 Ob 층 그림 (5186 사각형 · 긴 변 900 칸) — 등급 1 GO · 2 SLOW-GO 저 · 3 SLOW-GO 고 · 4 NO-GO · 0 자료 없음.
//   Ob 층은 궤도차량 기준이다 (도로 = GO · 하천 = NO-GO). (사용자 2026-12-03 「접근로는 보병 기계병 등등등 따로 해야지」) 도보 보병의 통행 등급은 aetem 에 없어
//   표고 경사 + 평지의 궤도 통행불가 (하천 · 저수지 · 건물) 로 우리가 만든다 (footClass — 경사 기준은 임시 값 · 교관이 고친다). 같은 격자 · 같은 계산을 유형마다 따로 돌린다.

// ── 좌표: EPSG:5186 (GRS80 TM · 중부원점 38N 127E · FE 200000 · FN 600000) ↔ WGS84 (aetem 이 준 bounds 와 0.00 m 차이로 맞춘 식) ──
const a = 6378137, f = 1 / 298.257222101, LAT0 = 38 * Math.PI / 180, LON0 = 127 * Math.PI / 180, FE = 200000, FN = 600000;
const n = f / (2 - f), AA = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
const AL = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
const BE = [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96, n * n / 48 + n ** 3 / 15, 17 * n ** 3 / 480];
const DE = [2 * n - 2 * n * n / 3 - 2 * n ** 3, 7 * n * n / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15];
const C2 = 2 * Math.sqrt(n) / (1 + n);
const XI0 = (() => { const t = Math.sinh(Math.atanh(Math.sin(LAT0)) - C2 * Math.atanh(C2 * Math.sin(LAT0))); const xp = Math.atan(t); let x = xp; for (let j = 1; j <= 3; j++) x += AL[j - 1] * Math.sin(2 * j * xp); return x; })();
export function toTM(lng, lat) {
  const phi = lat * Math.PI / 180, dl = lng * Math.PI / 180 - LON0;
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - C2 * Math.atanh(C2 * Math.sin(phi)));
  const xp = Math.atan2(t, Math.cos(dl)), ep = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let xi = xp, eta = ep;
  for (let j = 1; j <= 3; j++) { xi += AL[j - 1] * Math.sin(2 * j * xp) * Math.cosh(2 * j * ep); eta += AL[j - 1] * Math.cos(2 * j * xp) * Math.sinh(2 * j * ep); }
  return [FE + AA * eta, FN + AA * (xi - XI0)];
}
export function fromTM(x, y) {
  const xi = (y - FN) / AA + XI0, eta = (x - FE) / AA;
  let xp = xi, ep = eta;
  for (let j = 1; j <= 3; j++) { xp -= BE[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); ep -= BE[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); }
  const chi = Math.asin(Math.sin(xp) / Math.cosh(ep));
  let phi = chi; for (let j = 1; j <= 3; j++) phi += DE[j - 1] * Math.sin(2 * j * chi);
  return [(LON0 + Math.atan2(Math.sinh(ep), Math.cos(xp))) * 180 / Math.PI, phi * 180 / Math.PI];
}

// 요청한 사각형 [서, 남, 동, 북] (경위도) + 그림 크기 → 격자. aetem 은 그 사각형의 5186 외접 사각형을 잘라 준다 (그림을 경위도 사각형에 그대로 펴면 모서리에서 100 m 넘게 어긋난다)
//   m = 5186 미터 좌표 [x, y] · 칸 = [열, 행] (왼쪽 위가 0, 0)
export function gridGeom(bbox, W, H) {
  const [w, s, e, nn] = bbox;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const [lng, lat] of [[w, s], [e, s], [e, nn], [w, nn]]) { const [x, y] = toTM(lng, lat); minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); }
  const dx = (maxx - minx) / W, dy = (maxy - miny) / H;
  return {
    W, H, minx, miny, maxx, maxy, dx, dy, px: (dx + dy) / 2,
    toPx(lng, lat) { const [x, y] = toTM(lng, lat); return [(x - minx) / dx - 0.5, (maxy - y) / dy - 0.5]; },
    cellM(i) { const c = i % W, r = (i - c) / W; return [minx + (c + 0.5) * dx, maxy - (r + 0.5) * dy]; },
    mToLL(x, y) { const p = fromTM(x, y); return [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]; },
    // 그림의 네 모서리 (왼쪽 위 → 오른쪽 위 → 오른쪽 아래 → 왼쪽 아래) — 지도가 이 네 점에 그림을 편다
    quad() { return [[minx, maxy], [maxx, maxy], [maxx, miny], [minx, miny]].map(([x, y]) => fromTM(x, y).map((v) => Math.round(v * 1e6) / 1e6)); }
  };
}

// 그림 색 → 등급 (aetem region_rasters.py 의 색표 그대로 · 알파 0 = 자료 없음 = 0)
export const OB_COLORS = [[45, 170, 95, 1], [215, 205, 60, 2], [240, 140, 45, 3], [205, 45, 45, 4]]; // GO · SLOW-GO 저 · SLOW-GO 고 · NO-GO
export const C_COLORS = [[45, 170, 95, 1], [170, 200, 70, 2], [240, 150, 45, 3], [220, 60, 55, 4]];  // 완전은폐 · 부분은폐 · 취약은폐 · 비은폐
export function classify(rgba, W, H, table = OB_COLORS) {
  const cls = new Uint8Array(W * H); let unknown = 0;
  for (let i = 0, N = W * H; i < N; i++) {
    const p = i * 4; if (rgba[p + 3] === 0) continue;
    let v = 0; for (const [r, g, b, c] of table) if (rgba[p] === r && rgba[p + 1] === g && rgba[p + 2] === b) { v = c; break; }
    if (!v) unknown++; cls[i] = v;
  }
  return { cls, unknown };
}
// 표고 (m) → 경사 (비율 — 1 = 100 %). 그림의 표고는 계단이 져 있어 (5 m 격자를 줄인 것) 3×3 평균을 두 번 한 뒤 앞뒤 2칸 차분으로 잰다 (칸 12 m 일 때 약 50 m 구간의 경사)
export function slopeGrid(elev, G) {
  const { W, H } = G, N = W * H;
  const box = (a) => { const o = new Float32Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0, c = 0; for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; t += a[yy * W + xx]; c++; } } o[y * W + x] = t / c; } return o; };
  const e = box(box(elev)), out = new Float32Array(N), K = 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - K), x1 = Math.min(W - 1, x + K), y0 = Math.max(0, y - K), y1 = Math.min(H - 1, y + K);
    out[y * W + x] = Math.hypot((e[y * W + x1] - e[y * W + x0]) / ((x1 - x0 || 1) * G.dx), (e[y1 * W + x] - e[y0 * W + x]) / ((y1 - y0 || 1) * G.dy));
  }
  return out;
}
// 도보 보병의 통행 등급 (1 양호 · 3 제한 · 4 통행불가 · 0 자료 없음) — 우리가 만든 것이다 (aetem 에 도보용 장애물도는 없다):
//   경사 no % 초과 = 통행불가 · go ~ no % = 제한 · go % 미만 = 양호 (기준은 임시 값 — shared/avenueRows.js AV_SLOPE · 교관이 고친다).
//   평지 (경사 flat 미만) 인데 궤도 통행불가인 칸 = 하천 · 저수지 · 건물 → 도보도 통행불가 (과제 234 에서 이 칸들이 바탕 지도의 하천 · 저수지 · 건물과 겹쳤다).
//   숲은 지난다 (궤도 통행불가인 산림 비탈은 경사로만 가른다) — 은폐는 C 층으로 따로 센다
export function footClass(obCls, slope, S = { go: 30, no: 60 }, flat = 0.15) {
  const N = obCls.length, out = new Uint8Array(N), go = S.go / 100, no = S.no / 100;
  for (let i = 0; i < N; i++) { const s = slope[i]; out[i] = !obCls[i] ? 0 : s > no || (obCls[i] === 4 && s < flat) ? 4 : s >= go ? 3 : 1; }
  return out;
}
// 다각형 (칸 좌표 점 배열) 을 마스크에 칠한다
export function fillPoly(mask, W, H, pts, val = 1) {
  if (!pts || pts.length < 3) return;
  let y0 = Infinity, y1 = -Infinity; for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xa, ya] = pts[i], [xb, yb] = pts[j];
      if ((ya > y) !== (yb > y)) xs.push(xa + (y - ya) / (yb - ya) * (xb - xa));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) { const s = Math.max(0, Math.ceil(xs[k])), e = Math.min(W - 1, Math.floor(xs[k + 1])); for (let x = s; x <= e; x++) mask[y * W + x] = val; }
  }
}

// 유클리드 거리 변환 (Felzenszwalb · Huttenlocher) — feature[i] = 1 인 칸까지의 거리 (칸 단위). feature 가 하나도 없으면 아주 큰 값
export function edt(feature, W, H) {
  const INF = 1e20, g = new Float64Array(W * H);
  const N = Math.max(W, H), fcol = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  function d1(len) {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((fcol[q] + q * q) - (fcol[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
      if (s <= z[k]) { v[k] = q; z[k] = -INF; z[k + 1] = INF; } else { k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + fcol[p]; }
  }
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) fcol[y] = feature[y * W + x] ? 0 : INF; d1(H); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) fcol[x] = g[y * W + x]; d1(W); for (let x = 0; x < W; x++) out[y * W + x] = Math.sqrt(d[x]); }
  return out;
}

class Heap { // 이진 힙 (키 Float64 · 값 Int32)
  constructor(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; this.topKey = 0; }
  push(key, val) { if (this.n === this.k.length) { const k2 = new Float64Array(this.n * 2); k2.set(this.k); this.k = k2; const v2 = new Int32Array(this.n * 2); v2.set(this.v); this.v = v2; } let i = this.n++; const k = this.k, v = this.v; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const k = this.k, v = this.v; const top = v[0]; this.topKey = k[0]; const key = k[--this.n], val = v[this.n]; let i = 0; const nn = this.n; for (;;) { let c = 2 * i + 1; if (c >= nn) break; if (c + 1 < nn && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; return top; }
}
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
// 여러 출발 칸에서 Dijkstra — cost[i] = 그 칸을 지나는 단가 (Infinity = 못 지남) · target[i] = 1 인 칸에 처음 닿으면 멈춘다 → 지나온 칸 번호 (없으면 null)
export function dijkstra(cost, W, H, sources, target) {
  const dist = new Float64Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1);
  const h = new Heap(1 << 16);
  for (const s of sources) if (cost[s] < Infinity) { dist[s] = 0; h.push(0, s); }
  let end = -1;
  while (h.n) {
    const u = h.pop(); const du = h.topKey; if (du > dist[u]) continue;
    if (target[u]) { end = u; break; }
    const ux = u % W, uy = (u - ux) / W;
    for (const [ddx, ddy, len] of NB) {
      const vx = ux + ddx, vy = uy + ddy; if (vx < 0 || vy < 0 || vx >= W || vy >= H) continue;
      const v = vy * W + vx; const cv = cost[v]; if (!(cv < Infinity)) continue;
      const nd = du + len * (cost[u] + cv) / 2;
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; h.push(nd, v); }
    }
  }
  if (end < 0) return null;
  const p = []; for (let u = end; u >= 0; u = prev[u]) p.push(u); p.reverse();
  return Int32Array.from(p);
}

// 매개변수 (과제 234 실측에서 맞춘 값 — 2026-12-03 조사). 궤도 = PARAMS · 도보 = PARAMS_FOOT (아래)
export const PARAMS = {
  wall: [4],          // 기동로의 벽이 되는 등급 = NO-GO (SLOW-GO 고까지 벽으로 넣으면 틈이 20 m 남짓으로 떨어져 못 쓴다)
  thinM: 30,          // 반폭이 이보다 가는 통행불가 띠 (소하천 · 건물 줄) 는 벽에서 빼고 「통과 장애물」 로 센다 (다리 한 칸이 모든 길의 최소 폭이 되지 않게)
  wRef: 500,          // 칸 비용 = 1 + wRef / 폭 — 넓은 틈을 따라간다
  crossCost: 15,      // 가는 통행불가 띠를 건너는 칸의 추가 비용
  slowHigh: 1.5,      // SLOW-GO 고 칸의 비용 배수
  kMax: 6,            // 찾을 기동로 최대 수
  penalty: 6,         // 이미 찾은 기동로 면의 비용 배수 (다음에는 다른 골짜기를 찾게)
  maxShare: 0.5,      // 새 길이 앞 기동로 면 안을 지나는 비율이 이보다 크면 같은 기동로로 보고 버린다
  maxDetour: 2.5,     // 가장 짧은 기동로 길이의 이 배수를 넘으면 버린다
  capM: 750,          // 기동로 면 반폭 상한
  endTrimM: 250,      // 폭 지표에서 출발 · 도착 끝 구간 제외
  snapM: 400,         // 출발 부대를 통행 가능 칸으로 붙이는 최대 거리
  repQ: 0.25,         // 대표 폭 = 길이의 75 % 가 이보다 넓은 폭
  chokeRatio: 0.5,    // 애로 = 대표 폭의 절반 미만으로 좁아지는 구간
  groupM: 1000        // 가운데 구간의 평균 사이 거리가 이 안이면 한 접근로 (골짜기 하나 — 이 지형에서 1 km 가 맞았다. FM 34-130 의 2 km 는 두 골짜기를 합쳤다)
};
// 도보 보병: 벽 = 통행불가 (급경사 · 하천 · 저수지 · 건물). 제한 (경사 go ~ no %) 은 지나되 비용 ×1.5 (cls 3). 소하천 · 건물 줄은 더 가늘어도 건넌다
export const PARAMS_FOOT = { ...PARAMS, thinM: 30, wRef: 300, crossCost: 8 };

// 통행 가능 폭: 가는 통행불가 띠를 걷어낸 벽까지의 거리 × 2 (m). → { width (0 = 벽), thin (걷어낸 띠), wall }
export function prepare(cls, G, P = PARAMS) {
  const { W, H } = G, N = W * H;
  const isW = new Uint8Array(5); for (const c of P.wall) isW[c] = 1; isW[0] = 1;
  const R0 = new Uint8Array(N), pass0 = new Uint8Array(N);
  for (let i = 0; i < N; i++) { R0[i] = isW[cls[i]]; pass0[i] = R0[i] ? 0 : 1; }
  const rOpen = P.thinM / G.px;
  const dPass = edt(pass0, W, H);
  const core = new Uint8Array(N); for (let i = 0; i < N; i++) core[i] = R0[i] && dPass[i] > rOpen ? 1 : 0;
  const dCore = edt(core, W, H);
  const wall = new Uint8Array(N), thin = new Uint8Array(N);
  for (let i = 0; i < N; i++) { wall[i] = R0[i] && dCore[i] <= rOpen + 1 ? 1 : 0; thin[i] = R0[i] && !wall[i] ? 1 : 0; }
  const d = edt(wall, W, H);
  const width = new Float32Array(N);
  for (let i = 0; i < N; i++) width[i] = wall[i] ? 0 : Math.max(G.px, (2 * Math.min(d[i], 1e6) - 1) * G.px);
  return { width, thin, wall };
}
// 점 (칸 좌표) 에서 가장 가까운 통행 가능 칸 (maxM 안 · 없으면 -1)
export function snap(pt, width, G, maxM) {
  const cx = Math.round(pt[0]), cy = Math.round(pt[1]), r = Math.ceil(maxM / G.px); let best = -1, bd = Infinity;
  for (let y = Math.max(0, cy - r); y <= Math.min(G.H - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(G.W - 1, cx + r); x++) {
    const i = y * G.W + x; if (!(width[i] > 0)) continue; const dd = Math.hypot(x - cx, y - cy); if (dd < bd && dd <= r) { bd = dd; best = i; }
  }
  return best;
}
function stampDisc(mask, G, x, y, r) {
  const r2 = r * r; for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(G.H - 1, Math.ceil(y + r)); yy++) for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(G.W - 1, Math.ceil(x + r)); xx++) if ((xx - x) ** 2 + (yy - y) ** 2 <= r2) mask[yy * G.W + xx] = 1;
}
const stepM = (G, i, j) => Math.hypot((i % G.W) - (j % G.W), Math.floor(i / G.W) - Math.floor(j / G.W)) * G.px;

// 중심선 (칸 번호 배열) → 지표: 길이 · 대표 폭 (p25) · 최소 폭과 그 자리 · 애로 구간 · 통과 장애물 수 · 등급 비율 · 은폐 비율
export function measure(path, prep, cls, G, P = PARAMS, C = null) {
  const m = path.length, cum = new Float32Array(m);
  for (let k = 1; k < m; k++) cum[k] = cum[k - 1] + stepM(G, path[k - 1], path[k]);
  const len = cum[m - 1], trim = Math.min(P.endTrimM, len / 4), inside = (k) => cum[k] >= trim && cum[k] <= len - trim;
  let minW = Infinity, minAt = -1, cross = 0, inThin = false, conc = 0; const share = [0, 0, 0, 0, 0], ws = [];
  for (let k = 0; k < m; k++) {
    const i = path[k]; share[cls[i]]++;
    if (prep.thin[i]) { if (!inThin) cross++; inThin = true; } else inThin = false;
    if (C && (C[i] === 1 || C[i] === 2)) conc++;
    if (!inside(k)) continue;
    const w = prep.width[i]; ws.push(w); if (w < minW) { minW = w; minAt = k; }
  }
  ws.sort((p, q) => p - q);
  const repW = ws.length ? ws[Math.min(ws.length - 1, Math.floor(P.repQ * ws.length))] : 0;
  const chokes = []; let cur = null;
  for (let k = 0; k < m; k++) {
    if (inside(k) && prep.width[path[k]] < repW * P.chokeRatio) { if (!cur) cur = { minW: Infinity, at: k, to: k }; cur.to = k; if (prep.width[path[k]] < cur.minW) { cur.minW = prep.width[path[k]]; cur.at = k; } }
    else if (cur && cum[k] - cum[cur.to] > 150) { chokes.push(cur); cur = null; }
  }
  if (cur) chokes.push(cur);
  return { lengthM: len, repW, minW: minAt >= 0 ? minW : 0, minAt, chokes: chokes.map((c) => ({ w: c.minW, cell: path[c.at] })), minCell: minAt >= 0 ? path[minAt] : path[0], crossings: cross,
    slowShare: (share[3]) / m, goShare: share[1] / m, concealed: C ? conc / m : null };
}

/**
 * 기동로 찾기: 출발 칸들 → 도착 구역. 넓은 틈을 따라가는 길을 하나 찾고, 그 면에 벌점을 걸어 다음에는 다른 골짜기를 찾는다.
 * @param D { cls, G, C? }  @param sources 칸 번호 배열  @param target Uint8Array (도착 구역)  @param tick 길 하나를 찾을 때마다 부른다 (서버가 다른 요청에 자리를 내주게)
 * @returns { prep, corridors: [{ path, mask, lengthM, repW, minW, … }], reached }
 */
export async function findCorridors(D, sources, target, P = PARAMS, tick = null) {
  const { cls, G } = D, { W, H } = G, N = W * H;
  const prep = D.prep || prepare(cls, G, P);
  const cost = new Float32Array(N);
  for (let i = 0; i < N; i++) { const w = prep.width[i]; if (!(w > 0)) { cost[i] = Infinity; continue; } let c = 1 + P.wRef / w; if (cls[i] === 3) c *= P.slowHigh; if (prep.thin[i]) c += P.crossCost; cost[i] = c; }
  const src = [...new Set(sources)].filter((i) => i >= 0 && prep.width[i] > 0);
  const tmask = new Uint8Array(N); let tn = 0; for (let i = 0; i < N; i++) if (target[i] && prep.width[i] > 0) { tmask[i] = 1; tn++; }
  const out = { prep, corridors: [], sources: src, targetCells: tn };
  if (!src.length || !tn) return out;
  const used = new Uint8Array(N); let shortest = 0, fails = 0;
  for (let k = 0; out.corridors.length < P.kMax && fails < 3 && k < P.kMax * 3; k++) {
    if (tick) await tick();
    const path = dijkstra(cost, W, H, src, tmask); if (!path || path.length < 4) break;
    let inUsed = 0; for (const i of path) if (used[i]) inUsed++;
    const m = measure(path, prep, cls, G, P, D.C || null);
    const ok = inUsed / path.length <= P.maxShare && (!shortest || m.lengthM <= shortest * P.maxDetour);
    const mask = new Uint8Array(N);
    for (let q = 0; q < path.length; q += 2) { const i = path[q]; stampDisc(mask, G, i % W, Math.floor(i / W), Math.max(2, Math.min(P.capM, prep.width[i] / 2) / G.px)); }
    for (let i = 0; i < N; i++) if (mask[i] && !used[i]) { used[i] = 1; cost[i] *= P.penalty; }
    if (ok) { if (!shortest || m.lengthM < shortest) shortest = m.lengthM; out.corridors.push({ path, mask, ...m }); fails = 0; } else fails++;
  }
  return out;
}

// 나란한 기동로 묶기: 두 중심선의 가운데 60 % 구간 사이 평균 거리가 groupM 안이면 한 접근로 (묶음 안 모든 쌍이 그럴 때만 — 줄줄이 이어 붙지 않게) → [[기동로 번호 …] …]
export function groupCorridors(corridors, G, groupM = PARAMS.groupM) {
  const { W } = G, nC = corridors.length, parent = corridors.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const S = corridors.map((c) => { const o = [], s = Math.floor(c.path.length * 0.2), e = Math.max(s + 1, Math.ceil(c.path.length * 0.8)); const st = Math.max(1, Math.floor((e - s) / 40)); for (let k = s; k < e; k += st) o.push([c.path[k] % W, Math.floor(c.path[k] / W)]); return o; });
  const mean = (A, B) => { let s = 0; for (const p of A) { let m = Infinity; for (const q of B) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < m) m = d; } s += m; } return s / A.length * G.px; };
  const dm = Array.from({ length: nC }, () => new Float64Array(nC)), pairs = [];
  for (let i = 0; i < nC; i++) for (let j = i + 1; j < nC; j++) { const d = Math.max(mean(S[i], S[j]), mean(S[j], S[i])); dm[i][j] = dm[j][i] = d; pairs.push([i, j, d]); }
  for (const [i, j, d] of pairs.sort((x, y) => x[2] - y[2])) {
    if (d > groupM) break;
    const ra = find(i), rb = find(j); if (ra === rb) continue;
    const A = parent.map((_, k) => k).filter((k) => find(k) === ra), B = parent.map((_, k) => k).filter((k) => find(k) === rb);
    if (A.every((p) => B.every((q) => dm[p][q] <= groupM))) parent[ra] = rb;
  }
  const groups = new Map(); corridors.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  return [...groups.values()];
}

// ── 지도 도형 ────────────────────────────────────────────────────────────────────────────────
// 접근로는 지도에 「기동로를 감싸는 넓은 화살표」 로 그린다 (적 쪽 → 목표). 미터 좌표 (5186) 에서 만든다.
const avg = (arr, win) => arr.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - win); j <= Math.min(arr.length - 1, i + win); j++) { s += arr[j]; c++; } return s / c; });
// 중심선 (칸 번호) → 정류점 [{ x, y, r (반폭 m) }] — step m 마다 · 매끈하게 (격자 길의 계단을 편다) · 반폭은 앞뒤 최솟값 (벽을 넘지 않게) 의 평균
export function stations(path, prep, G, P = PARAMS, step = 120) {
  const raw = []; let acc = 0;
  for (let k = 0; k < path.length; k++) {
    if (k) acc += stepM(G, path[k - 1], path[k]);
    if (!k || acc >= step || k === path.length - 1) { const [x, y] = G.cellM(path[k]); raw.push([x, y, Math.min(P.capM, prep.width[path[k]] / 2)]); acc = 0; }
  }
  let xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  for (let pass = 0; pass < 2; pass++) { const x2 = avg(xs, 2), y2 = avg(ys, 2); x2[0] = xs[0]; y2[0] = ys[0]; x2[x2.length - 1] = xs[xs.length - 1]; y2[y2.length - 1] = ys[ys.length - 1]; xs = x2; ys = y2; }
  const rmin = raw.map((_, i) => Math.min(raw[Math.max(0, i - 1)][2], raw[i][2], raw[Math.min(raw.length - 1, i + 1)][2]));
  const rs = avg(rmin, 2);
  return xs.map((x, i) => ({ x, y: ys[i], r: rs[i] }));
}
const lenOf = (st) => { let s = 0; for (let i = 1; i < st.length; i++) s += Math.hypot(st[i].x - st[i - 1].x, st[i].y - st[i - 1].y); return s; };
/**
 * 접근로 띠: 축 (가장 넓은 기동로의 정류점) 의 좌우로, 묶인 다른 기동로까지 감싸게 벌린 다각형 + 목표 쪽 화살촉.
 * @param axis 정류점 (적 쪽 → 목표)  @param others 같은 접근로의 다른 기동로 정류점들  @param o { minHalf (그림에서 보이는 최소 반폭 m), maxHalf }
 * @returns { band: [[x, y] …] (닫지 않은 고리), axis: [[x, y] …], tip: [x, y] }
 */
export function bandOf(axis, others = [], o = {}) {
  const minHalf = o.minHalf ?? 60, maxHalf = o.maxHalf ?? 900, m = axis.length;
  if (m < 2) return null;
  const tan = axis.map((_, i) => { const p = axis[Math.max(0, i - 1)], q = axis[Math.min(m - 1, i + 1)]; const l = Math.hypot(q.x - p.x, q.y - p.y) || 1; return [(q.x - p.x) / l, (q.y - p.y) / l]; });
  let L = axis.map((s) => Math.max(minHalf, s.r)), R = L.slice();
  // 감싸기는 축의 가운데 70 % 구간에서만 — 양 끝은 기동로마다 출발 부대 · 도착 칸이 달라 갈라진다 (거기까지 감싸면 띠가 부채꼴이 된다)
  const j0 = Math.floor((m - 1) * 0.15), j1 = Math.ceil((m - 1) * 0.85);
  for (const st of others) for (const p of st) {
    let bj = 0, bd = Infinity; for (let j = 0; j < m; j++) { const d = (p.x - axis[j].x) ** 2 + (p.y - axis[j].y) ** 2; if (d < bd) { bd = d; bj = j; } }
    if (bj < j0 || bj > j1 || Math.sqrt(bd) > maxHalf) continue; // 여기서는 갈라져 따로 가는 구간 — 감싸지 않는다
    const s = (p.x - axis[bj].x) * -tan[bj][1] + (p.y - axis[bj].y) * tan[bj][0];
    if (s >= 0) L[bj] = Math.max(L[bj], Math.min(maxHalf, s + p.r)); else R[bj] = Math.max(R[bj], Math.min(maxHalf, -s + p.r));
  }
  L = avg(avg(L, 2), 2); R = avg(avg(R, 2), 2);
  // 화살촉: 끝에서 촉 길이만큼은 띠 대신 촉 (촉 끝 = 중심선의 끝)
  const total = lenOf(axis), e3 = Math.max(0, m - 4), wEnd = (avg(L, 1)[e3] + avg(R, 1)[e3]) / 2;
  const hb = Math.min(Math.max(wEnd * 1.9, 110), Math.max(110, total / 5)), hl = Math.min(hb * 1.5, total / 3);
  let e = m - 1, rem = 0; while (e > 1 && rem < hl) { rem += Math.hypot(axis[e].x - axis[e - 1].x, axis[e].y - axis[e - 1].y); e--; }
  const end = axis[m - 1], base = axis[e]; let ux = end.x - base.x, uy = end.y - base.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
  const left = [], right = [];
  for (let i = 0; i <= e; i++) { left.push([axis[i].x - tan[i][1] * L[i], axis[i].y + tan[i][0] * L[i]]); right.push([axis[i].x + tan[i][1] * R[i], axis[i].y - tan[i][0] * R[i]]); }
  // 촉의 밑변은 띠의 끝 (좌우 폭이 달라도 띠 한가운데에 맞춘다)
  const off = (L[e] - R[e]) / 2, cx = base.x - uy * off, cy = base.y + ux * off, half = Math.max(hb, (L[e] + R[e]) / 2 * 1.5);
  const head = [[cx - uy * half, cy + ux * half], [end.x, end.y], [cx + uy * half, cy - ux * half]];
  return { band: [...left, ...head, ...right.reverse()], axis: axis.map((s) => [s.x, s.y]), tip: [end.x, end.y] };
}
// 선 (침투로) 의 끝에 다는 작은 화살촉 (세 점)
export function headOf(line, size = 110) {
  const m = line.length; if (m < 2) return null;
  const end = line[m - 1]; let k = m - 2, d = 0; while (k > 0 && (d = Math.hypot(end[0] - line[k][0], end[1] - line[k][1])) < size) k--;
  let ux = end[0] - line[k][0], uy = end[1] - line[k][1]; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
  const bx = end[0] - ux * size, by = end[1] - uy * size, h = size * 0.55;
  return [[bx - uy * h, by + ux * h], [end[0], end[1]], [bx + uy * h, by - ux * h]];
}

// 침투로 (도보 · 은밀): 도보 통행 등급 (D.cls = footClass) 에서 은폐 (C 층) 를 우선해 찾는 한 줄. 통행불가는 벽 · 제한 (급경사) 은 ×2 · 비은폐 지형은 ×7 ·
//   이미 찾은 접근로 면은 피한다 (×2 — 주 · 보조 접근로와 다른 길을 찾게). 폭은 재지 않는다 (침투는 소부대가 은폐된 길로 스며드는 것이라 전개 폭이 뜻이 없다)
export function infiltration(D, prep, sources, target, usedMask = null) {
  const { G, C, cls } = D, { W, H } = G, N = W * H;
  if (!C) return null;
  const cm = [8, 1, 1.4, 3.5, 7], cost = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!cls[i] || cls[i] === 4) { cost[i] = prep.thin[i] ? 12 : Infinity; continue; } // 가는 통행불가 띠 (소하천) 는 건넌다
    let c = cm[C[i]] * (cls[i] === 3 ? 2 : 1); if (usedMask && usedMask[i]) c *= 2; cost[i] = c;
  }
  const src = [...new Set(sources)].filter((i) => i >= 0 && cost[i] < Infinity);
  const tm = new Uint8Array(N); let tn = 0; for (let i = 0; i < N; i++) if (target[i] && cost[i] < Infinity) { tm[i] = 1; tn++; }
  if (!src.length || !tn) return null;
  const path = dijkstra(cost, W, H, src, tm);
  if (!path || path.length < 8) return null;
  let conc = 0, len = 0, slow = 0; for (let k = 0; k < path.length; k++) { if (C[path[k]] === 1 || C[path[k]] === 2) conc++; if (cls[path[k]] === 3) slow++; if (k) len += stepM(G, path[k - 1], path[k]); }
  return { path, lengthM: len, concealed: conc / path.length, slowShare: slow / path.length };
}
// 선 (칸 번호) → 미터 좌표 점 (step m 마다 · 매끈하게)
export function lineOf(path, G, step = 100) {
  const raw = []; let acc = 0;
  for (let k = 0; k < path.length; k++) { if (k) acc += stepM(G, path[k - 1], path[k]); if (!k || acc >= step || k === path.length - 1) { raw.push(G.cellM(path[k])); acc = 0; } }
  const xs = avg(raw.map((p) => p[0]), 2), ys = avg(raw.map((p) => p[1]), 2);
  xs[0] = raw[0][0]; ys[0] = raw[0][1]; xs[xs.length - 1] = raw[raw.length - 1][0]; ys[ys.length - 1] = raw[raw.length - 1][1];
  return xs.map((x, i) => [x, ys[i]]);
}
