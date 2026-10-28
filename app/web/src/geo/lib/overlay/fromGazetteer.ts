// OPORD 지명 좌표(gazetteer, 백엔드 contents.gazetteer) → 지도 참조 레이어용 GeoJSON.
// 문서의 `지레이(DG2899)` 는 점이 아니라 **격자 칸**이다 — 4자리 = 1km×1km 칸, 6자리 = 100m 칸,
// 3+3(절사형) = 100m 칸 … 정밀도만큼의 칸 안 어딘가라는 뜻. 그래서 그 칸을 면(polygon)으로
// 내고 지명을 속성으로 단다(운용자 지시 2026-08-27 "영역(폴리곤) 형태").
// 오버레이 도형이 아니라 지도 자체 레이어(lib/maplibre/oplanPlaceLayers)가 그린다 — 도면
// 저장본에 섞이지 않는다. 좌표 정본은 문서 본문이고 이 산출물은 파생 뷰다.
// 고지(NNN고지·산·봉)는 칸 대신 실제 범위 면: 칸 안에 정상이 있는 고지 면(hills{suffix}.geojson, 표기 표고와
// 가장 가까운 것)을 그리고 hill 속성에 지도 고지명을 단다(운용자 요청 2026-09-14). 면이 없으면 칸 그대로.
import { MGRS_DG_EASTING_OFFSET, MGRS_DG_NORTHING_OFFSET, utmToLatLon } from '@geo/lib/utm'
import { hillNumber, matchHillInCell, type HillPoly } from '@geo/lib/terrain/hillPolys'
import type { LonLat } from './types'

export type GazetteerEntry = {
  name: string | null
  mgrs: string
  lng: number
  lat: number
  precision: 'full' | 'trunc'
  outside?: boolean     // 지역 ao_bounds 밖 — 흐리게·점선
  rollover?: string     // DG↔DH 행 문자 보정 전 원문 표기
  aliases?: string[]    // 같은 좌표를 부르는 다른 이름들(문서가 한 지점을 두 이름으로 쓸 때)
}

// "52S DG 28 99" / "52S DG 280 990" / "DG2899" → 그 표기가 가리키는 격자 칸의 네 모서리
// (남서→남동→북동→북서). 반쪽 자릿수 n 이면 칸 한 변 = 10^(5-n) m.
export function mgrsCell(mgrs: string): LonLat[] | null {
  const m = mgrs.toUpperCase().replace(/\s+/g, '').match(/^(?:52S)?D([GH])(\d{2,10})$/)
  if (!m || m[2].length % 2) return null
  const [, row, d] = m
  const half = d.length / 2
  const size = Math.pow(10, 5 - half)
  const e0 = MGRS_DG_EASTING_OFFSET + parseInt(d.slice(0, half), 10) * size
  const n0 = MGRS_DG_NORTHING_OFFSET + (row === 'H' ? 100_000 : 0) + parseInt(d.slice(half), 10) * size
  const ll = (e: number, n: number): LonLat => { const p = utmToLatLon(e, n); return [p.lon, p.lat] }
  return [ll(e0, n0), ll(e0 + size, n0), ll(e0 + size, n0 + size), ll(e0, n0 + size)]
}

const isHillName = (name: string | null | undefined): boolean => hillNumber(name) != null || /(산|봉)$/.test(name ?? '')

export function gazetteerToGeoJSON(gaz: GazetteerEntry[], hills: readonly HillPoly[] = []): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const g of gaz) {
    const cell = mgrsCell(g.mgrs)
    if (!cell) continue
    const hill = hills.length && isHillName(g.name) ? matchHillInCell(cell, g.name, hills) : null
    features.push({
      type: 'Feature',
      properties: {
        name: g.name || g.mgrs, mgrs: g.mgrs, outside: !!g.outside,
        // 별칭은 라벨 둘째 줄용 문자열로 평탄화 — 없으면 속성 자체를 안 단다(['has'] 분기).
        ...(g.aliases?.length ? { alias: g.aliases.join('·') } : {}),
        ...(hill ? { hill: hill.name } : {}),
      },
      geometry: { type: 'Polygon', coordinates: hill ? hill.rings : [[...cell, cell[0]]] },
    })
  }
  return { type: 'FeatureCollection', features }
}
