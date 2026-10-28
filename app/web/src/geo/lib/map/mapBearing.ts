// 지도 방위각(bearing) — 회전 조종기(components/map/RotateCompass)의 계산과 기억.
// 운용자가 돌려 둔 각도는 작전(situationId)별로 브라우저에만 남는다 — IPB·적/아 방책·플레이어가
// 같은 키를 읽어 화면을 오가도 각도가 유지된다. 서버 저장·작전 간 공유는 하지 않는다.

import type maplibregl from 'maplibre-gl'

/** (-180, 180] 로 정규화 — MapLibre getBearing() 과 같은 범위. */
export function normalizeBearing(deg: number): number {
  const r = ((deg % 360) + 360) % 360
  return r > 180 ? r - 360 : r
}

/** 가장 가까운 step° 배수(정규화 포함). */
export function snapBearing(deg: number, step = 15): number {
  return normalizeBearing(Math.round(deg / step) * step)
}

/**
 * 나침반 중심(cx, cy) 기준 포인터(x, y) 위치 → 지도 bearing.
 * 링을 잡고 돌리면 N 글자가 포인터를 따라온다: 나침반은 -bearing 만큼 돌아 N 을 그리므로
 * 포인터의 화면 방위(위=0°, 시계방향 +)를 az 라 하면 bearing = -az.
 */
export function bearingFromPointer(cx: number, cy: number, x: number, y: number): number {
  const az = (Math.atan2(x - cx, cy - y) * 180) / Math.PI
  return normalizeBearing(-az)
}

/**
 * fitBounds 등 카메라 맞춤 옵션에 섞어 넣어 운용자가 돌려 둔 각도를 유지한다 — bearing 을 안 넘기면
 * MapLibre 가 0(도북)으로 맞춰 버린다. 쓰는 법: `map.fitBounds(b, { ...opts, ...keepBearing(map) })`.
 */
export function keepBearing(map: Pick<maplibregl.Map, 'getBearing'>): { bearing: number } {
  return { bearing: map.getBearing() }
}

const key = (situationId: string) => `aetem.map.bearing.${situationId}`

/** 저장된 각도. 없거나 깨졌거나 situationId 가 비면 null. */
export function loadBearing(situationId: string): number | null {
  if (!situationId) return null
  try {
    const raw = localStorage.getItem(key(situationId))
    if (raw !== null) { const v = Number(raw); if (Number.isFinite(v)) return normalizeBearing(v) }
  } catch { /* private mode 등 — 폴백 */ }
  return null
}

/** situationId 가 비면 저장하지 않는다(플레이어는 작전 메타가 오기 전 빈 id). */
export function saveBearing(situationId: string, deg: number): void {
  if (!situationId) return
  try { localStorage.setItem(key(situationId), String(normalizeBearing(deg))) } catch { /* quota/private mode */ }
}
