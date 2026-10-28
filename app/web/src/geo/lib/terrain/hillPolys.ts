import { latLonToUtm } from '@geo/lib/utm'

// 고지 범위 면(app/config/overlays/hills{suffix}.geojson — 스캔 지도 표고점을 정상으로 DEM 분수계로 나눈
// "산의 위쪽 절반", 인제 233면) 을 프런트에서 공용으로 쓰는 로더·매칭. 중요지형(IPB·플레이어),
// 방책 화면 핵심지형, OPORD 지명 사전(격자 칸) 등 "고지를 점·원·칸으로 그리던 곳"이 같은 규칙으로
// 실제 범위 면을 그린다(운용자 요청 2026-09-14 "고지 선택 시 영역으로"). 면이 없는 지역(평창)·
// 면 밖 앵커는 각자 종전 표현(원·점·칸)으로 폴백.

export type LngLat = [number, number]
export interface HillPoly { name: string; ele: number | null; rings: LngLat[][]; summit: LngLat }

export const HILL_MATCH_SUMMIT_M = 100   // 앵커가 면 밖이어도 정상에서 이 거리 안이면 그 고지

const cache = new Map<string, Promise<HillPoly[]>>()
// 지역별 고지 면 로드(1회 캐시). 파일 없음(404)·실패 → [] (호출측 폴백).
export function loadHillPolys(suffix: string): Promise<HillPoly[]> {
  let p = cache.get(suffix)
  if (!p) {
    p = fetch(`/overlays/hills${suffix}.geojson?t=${Date.now()}`)
      .then(async (r) => {
        if (!r.ok) return []
        const fc = (await r.json()) as GeoJSON.FeatureCollection
        const out: HillPoly[] = []
        for (const f of fc.features ?? []) {
          const g = f.geometry; const pr = (f.properties ?? {}) as Record<string, unknown>
          if (!g || g.type !== 'Polygon' || !pr.name) continue
          const rings = g.coordinates as LngLat[][]
          const summit: LngLat = typeof pr.summit_lon === 'number' && typeof pr.summit_lat === 'number' ? [pr.summit_lon, pr.summit_lat] : rings[0][0]
          out.push({ name: String(pr.name), ele: typeof pr.ele === 'number' ? pr.ele : null, rings, summit })
        }
        return out
      })
      .catch(() => [] as HillPoly[])
    cache.set(suffix, p)
  }
  return p
}

export function pointInRing(lng: number, lat: number, ring: readonly LngLat[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j]
    if ((ay > lat) !== (by > lat) && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}
function inHill(lng: number, lat: number, h: HillPoly): boolean {
  return pointInRing(lng, lat, h.rings[0]) && !h.rings.slice(1).some((hole) => pointInRing(lng, lat, hole))
}
function metersBetween(a: LngLat, b: LngLat): number {
  const p = latLonToUtm(a[1], a[0]), q = latLonToUtm(b[1], b[0])
  return Math.hypot(p.easting - q.easting, p.northing - q.northing)
}

// 앵커(lng,lat)가 속한 고지 면 — 외곽 안이고 구멍 밖, 또는 정상 HILL_MATCH_SUMMIT_M 안. 없으면 null.
export function matchHill(lng: number, lat: number, hills: readonly HillPoly[]): HillPoly | null {
  for (const h of hills) if (inHill(lng, lat, h)) return h
  for (const h of hills) if (metersBetween([lng, lat], h.summit) <= HILL_MATCH_SUMMIT_M) return h
  return null
}

// 'NNN고지' 이름의 표고 숫자(없으면 null) — OPORD 표기와 지도 표고점이 몇 m 다를 때 가장 가까운 고지를 고르는 데 쓴다.
export function hillNumber(name: string | null | undefined): number | null {
  const m = /(\d{3,4})\s*고지/.exec(name ?? '')
  return m ? parseInt(m[1], 10) : null
}

// 격자 칸(OPORD 지명 사전: 4자리=1 km, 6자리=100 m 칸) 안에 정상이 있는 고지 — 여럿이면 표기 표고와 가장 가까운 것.
// 칸 안에 정상이 없으면 칸 중심으로 matchHill. 그래도 없으면 null(호출측이 칸을 그대로 그린다).
export function matchHillInCell(cell: readonly LngLat[], name: string | null | undefined, hills: readonly HillPoly[]): HillPoly | null {
  const ring: LngLat[] = [...cell, cell[0]]
  const inCell = hills.filter((h) => pointInRing(h.summit[0], h.summit[1], ring))
  if (inCell.length) {
    const want = hillNumber(name)
    if (want == null) return inCell[0]
    return inCell.reduce((best, h) => {
      const dh = Math.abs((hillNumber(h.name) ?? h.ele ?? 1e9) - want), db = Math.abs((hillNumber(best.name) ?? best.ele ?? 1e9) - want)
      return dh < db ? h : best
    })
  }
  const cx = cell.reduce((s, p) => s + p[0], 0) / cell.length, cy = cell.reduce((s, p) => s + p[1], 0) / cell.length
  return matchHill(cx, cy, hills)
}
