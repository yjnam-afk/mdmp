import { mgrsToLngLat } from '@geo/lib/utm'

export type CoordMode = 'mgrs' | 'latlon'

// MGRS 검색: 숫자만("2500 9700", 4~10자리)이면 현재 화면의 100km 방안(square, 예 "DG")을 앞에 붙인다 —
// 운용자가 DG/DH 를 매번 치지 않게(2026-08-26). 문자가 섞이면 그대로 mgrsToLngLat 규칙(52S 생략·공백 허용).
export function parseMgrsQuery(q: string, square: string | null): [number, number] | null {
  const s = q.trim().replace(/\s+/g, '')
  if (!s) return null
  if (/^\d+$/.test(s)) return square ? mgrsToLngLat(square + s) : null
  return mgrsToLngLat(s)
}

// 위경도 검색: "37.5, 128.3" / "37.5 128.3" (위도 먼저; 첫 값이 90 을 넘으면 경도 먼저로 본다)
export function parseLatLonQuery(q: string): [number, number] | null {
  const m = q.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/)
  if (!m) return null
  let a = parseFloat(m[1]), b = parseFloat(m[2])
  if (Math.abs(a) > 90) [a, b] = [b, a]
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return null
  return [b, a]
}

export function parseCoordQuery(q: string, mode: CoordMode, square: string | null): [number, number] | null {
  return mode === 'mgrs' ? parseMgrsQuery(q, square) : parseLatLonQuery(q)
}

// "52S DG 12345 67890"(latLonToMgrs 출력) → "DG"
export function mgrsSquare(mgrs: string | null | undefined): string | null {
  const m = (mgrs ?? '').match(/^52S\s*([A-Z]{2})/)
  return m ? m[1] : null
}
