const UTM_ZONE = 52
const WGS84_A = 6378137.0
const WGS84_K0 = 0.9996
const WGS84_E2 = 0.00669437999014
const WGS84_EP2 = WGS84_E2 / (1 - WGS84_E2)
const UTM_LON_ORIGIN = (UTM_ZONE - 1) * 6 - 180 + 3
export const MGRS_DG_EASTING_OFFSET = 400000
export const MGRS_DG_NORTHING_OFFSET = 4100000

export function utmToLatLon(easting: number, northing: number) {
  const a = WGS84_A, k0 = WGS84_K0, e2 = WGS84_E2, ep2 = WGS84_EP2
  const M = northing / k0
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256))
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2))
  const phi1 = mu
    + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu)
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(phi1) ** 2)
  const T1 = Math.tan(phi1) ** 2
  const C1 = ep2 * Math.cos(phi1) ** 2
  const R1 = a * (1 - e2) / (1 - e2 * Math.sin(phi1) ** 2) ** 1.5
  const D = (easting - 500000) / (N1 * k0)
  const lat = phi1 - (N1 * Math.tan(phi1) / R1) * (D * D / 2
    - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720)
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6
    + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(phi1)
  return { lat: lat * 180 / Math.PI, lon: lon * 180 / Math.PI + UTM_LON_ORIGIN }
}

export function utmToLngLat(localE: number, localN: number): [number, number] {
  const ll = utmToLatLon(MGRS_DG_EASTING_OFFSET + localE, MGRS_DG_NORTHING_OFFSET + localN)
  return [ll.lon, ll.lat]
}

export function latLonToUtm(lat: number, lon: number) {
  const a = WGS84_A, k0 = WGS84_K0, e2 = WGS84_E2, ep2 = WGS84_EP2
  const latRad = lat * Math.PI / 180
  const lonRad = (lon - UTM_LON_ORIGIN) * Math.PI / 180
  const N = a / Math.sqrt(1 - e2 * Math.sin(latRad) ** 2)
  const T = Math.tan(latRad) ** 2
  const C = ep2 * Math.cos(latRad) ** 2
  const A = Math.cos(latRad) * lonRad
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * latRad
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * latRad)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * latRad)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * latRad))
  const easting = k0 * N * (A + (1 - T + C) * A ** 3 / 6
    + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
  const northing = k0 * (M + N * Math.tan(latRad) * (A ** 2 / 2
    + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
    + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720))
  return { easting, northing }
}

// MGRS 문자열 → [lng, lat]. 52S 대역의 모든 100 km 칸(FP-058 W4 — BCS 컵 지역은 EG·CE·DE·EE·CD 칸), 4~10자리 허용.
// 공백·소문자·'52S' 생략 다 받아준다 — 명령서 표기가 제각각이다.
export function mgrsToLngLat(mgrs: string | null | undefined): [number, number] | null {
  const m = (mgrs ?? '').toUpperCase().replace(/\s+/g, '').match(/^(?:52S)?([A-HJ-NP-Z]{2})(\d{4,10})$/)
  if (!m) return null
  const local = mgrsDigitsToLocal(m[1], m[2])
  if (!local) return null
  const ll = utmToLatLon(MGRS_DG_EASTING_OFFSET + local.e, MGRS_DG_NORTHING_OFFSET + local.n)
  return [ll.lon, ll.lat]
}

// 탄착점 등 MGRS 글자('52SDG1234567890'·'52S EG 12345 67890') → 로컬 DG {e, n}. 칸 글자를 읽는다(FP-058 W4) —
// 종전엔 'DG' 뒤 숫자만 읽어 다른 칸 좌표는 버려졌다. 칸 밖 위치는 음수·100 km 초과 로컬 좌표로 이어진다.
export function parseMgrsTarget(mgrs: string | null | undefined): { e: number; n: number } | null {
  const m = (mgrs ?? '').toUpperCase().replace(/\s+/g, '').match(/(?:52S)?([A-HJ-NP-Z]{2})(\d{2,10})/)
  return m ? mgrsDigitsToLocal(m[1], m[2]) : null
}

// MGRS for UTM zone 52 (한반도). 열 문자 A–H = easting 100k–900k (zone mod 3 == 1);
// 행 문자는 20자 주기, 짝수 zone 은 +5 오프셋(적도에서 'F' 시작). 4,200,000 m 북거
// 경계에서 G→H 로 올바르게 롤오버 (인제 = DG/DH 걸침).
const MGRS_COL_52 = 'ABCDEFGH'
const MGRS_ROW = 'ABCDEFGHJKLMNPQRSTUV'
// 격자 라벨은 내림(truncate)이 관례다 — 점이 속한 칸의 남서쪽 모서리 번호를 부른다.
// 다만 그냥 floor 하면 **부동소수 잔차가 1m 오차로 증폭된다**: mgrsToLngLat 로 푼 좌표를
// 다시 latLonToUtm 에 넣으면 동거가 정수보다 ~5e-8 m 낮게 나오고(2026-09-03 실측, 표본 전건),
// floor 가 그 50나노미터 때문에 한 칸 아래를 부른다 — 운용자가 친 26249 가 26248 로 되읽혔다.
// mm 로 스냅해 노이즈만 걷어낸다. 격자 라벨은 1m 단위라 1mm 보정은 정당한 값을 바꿀 수 없다.
const gridDigits = (m: number) => Math.floor(Math.round(m * 1000) / 1000)

// 52S 대역(32~40°N)의 UTM 북향 범위(존 가장자리 여유 포함) — 행 글자의 2,000 km 주기 중 이 범위의 칸 하나를 고른다.
// 백엔드 record_parser.mgrs_square_origin 과 같은 규칙이다(FP-058).
const BAND_S_NORTHING_MIN = 3_540_000
const BAND_S_NORTHING_MAX = 4_440_000

/** 52S 칸 두 글자 → 칸 남서 모서리의 로컬 DG {e, n}. DG → (0, 0), EG → (100000, 0), CE → (-100000, -200000). */
export function mgrsSquareOrigin(square: string): { e: number; n: number } | null {
  if (square.length !== 2) return null
  const col = MGRS_COL_52.indexOf(square[0])
  const row = MGRS_ROW.indexOf(square[1])
  if (col < 0 || row < 0) return null
  let utmN = (((row - 5) % 20) + 20) % 20 * 100_000
  while (utmN + 100_000 <= BAND_S_NORTHING_MIN) utmN += 2_000_000
  if (utmN > BAND_S_NORTHING_MAX) return null
  return { e: (col + 1) * 100_000 - MGRS_DG_EASTING_OFFSET, n: utmN - MGRS_DG_NORTHING_OFFSET }
}

/** 칸 글자 + 칸 안 숫자(짝수 2~10자리, 앞 절반 동향·뒤 절반 북향) → 로컬 DG {e, n}. */
export function mgrsDigitsToLocal(square: string, digits: string): { e: number; n: number } | null {
  if (digits.length % 2 || digits.length < 2 || digits.length > 10) return null
  const origin = mgrsSquareOrigin(square)
  if (!origin) return null
  const half = digits.length / 2
  const scale = Math.pow(10, 5 - half)
  return { e: origin.e + parseInt(digits.slice(0, half), 10) * scale, n: origin.n + parseInt(digits.slice(half), 10) * scale }
}

/** 로컬 DG (e, n) → MGRS 칸 글자와 1 m 단위 5자리 둘. 화면마다 띄어쓰기가 달라 조각으로 준다
 *  (`52S${square}${e} ${n}` 처럼 붙인다). DG 칸 안 값은 종전 '52SDG…' 표기와 같다. zone 52 열 밖이면 null. */
export function localToMgrsParts(e: number, n: number): { square: string; e: string; n: string } | null {
  const utmE = Math.round(e) + MGRS_DG_EASTING_OFFSET
  const utmN = Math.round(n) + MGRS_DG_NORTHING_OFFSET
  const col = Math.floor(utmE / 100_000) - 1
  if (col < 0 || col >= MGRS_COL_52.length || utmN < 0) return null
  return {
    square: MGRS_COL_52[col] + MGRS_ROW[(Math.floor(utmN / 100_000) + 5) % 20],
    e: String(utmE % 100_000).padStart(5, '0'),
    n: String(utmN % 100_000).padStart(5, '0'),
  }
}

export function latLonToMgrs(lat: number, lon: number): string | null {
  const { easting, northing } = latLonToUtm(lat, lon)
  if (easting < 100000 || easting >= 900000 || northing < 0) return null
  const col = MGRS_COL_52[Math.floor(easting / 100000) - 1]
  const row = MGRS_ROW[(Math.floor(northing / 100000) + 5) % 20]
  const ee = String(gridDigits(easting % 100000)).padStart(5, '0')
  const nn = String(gridDigits(northing % 100000)).padStart(5, '0')
  return `52S ${col}${row} ${ee} ${nn}`
}
