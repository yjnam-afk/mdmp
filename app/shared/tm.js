// 좌표: EPSG:5186 (GRS80 TM · 중부원점 38N 127E · FE 200000 · FN 600000) ↔ WGS84 — 순수 함수 (서버 · 화면이 같이 쓴다 · server test/avenues.test.js).
//   aetem 이 주는 그림 (히트맵 · 가시권) 은 5186 사각형이고, 함께 오는 bounds 는 그 사각형의 경위도 외접 상자다.
//   그림을 경위도 사각형에 그대로 펴면 모서리에서 100 m 넘게 어긋난다 (docs/handoff/avenue-probe.md) → 5186 사각형을 되찾아 네 모서리 (quad) 에 편다.
//   (인수인계 3-1 「좌표계 (EPSG:5186 ↔ 경위도) 차이로 모서리에서 최대 약 136 m 어긋날 수 있음 … 지형 히트맵에도 적용됐는지 확인」 — 2026-12-03)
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
const num = (x) => typeof x === 'number' && Number.isFinite(x);
// 경위도 외접 상자 b = [서, 남, 동, 북] → 그 상자를 외접 상자로 갖는 5186 사각형 [minx, miny, maxx, maxy] (m). 못 구하면 null
//   (사각형 → 네 모서리의 경위도 → 외접 상자 가 b 와 같아질 때까지 변마다 고쳐 간다 — 변과 상자의 한 변이 거의 일대일이라 몇 번이면 1 cm 안으로 모인다)
export function tmRectOf(b) {
  if (!Array.isArray(b) || b.length !== 4 || !b.every(num) || !(b[0] < b[2] && b[1] < b[3])) return null;
  const p = toTM(b[0], b[1]), q = toTM(b[2], b[3]);
  let r = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  const kx = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180) * 111320, ky = 110570;
  for (let i = 0; i < 12; i++) {
    const c = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map(([x, y]) => fromTM(x, y));
    const w = Math.min(...c.map((v) => v[0])), e = Math.max(...c.map((v) => v[0])), s = Math.min(...c.map((v) => v[1])), nn = Math.max(...c.map((v) => v[1]));
    const d = [(b[0] - w) * kx, (b[1] - s) * ky, (b[2] - e) * kx, (b[3] - nn) * ky];
    r = [r[0] + d[0], r[1] + d[1], r[2] + d[2], r[3] + d[3]];
    if (d.every((v) => Math.abs(v) < 0.01)) break;
  }
  return r[0] < r[2] && r[1] < r[3] && r.every(num) ? r.map((v) => Math.round(v * 100) / 100) : null;
}
// 5186 사각형 → 지도에 펼 네 모서리 (왼쪽 위 → 오른쪽 위 → 오른쪽 아래 → 왼쪽 아래 · 경위도)
export const tmQuad = (r) => [[r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]].map(([x, y]) => fromTM(x, y).map((v) => Math.round(v * 1e6) / 1e6));
// 경위도 점 → 그림 안의 자리 (0 ~ 1 · 왼쪽 위가 0, 0)
export const tmFrac = (r, lng, lat) => { const [x, y] = toTM(lng, lat); return [(x - r[0]) / (r[2] - r[0]), (r[3] - y) / (r[3] - r[1])]; };
