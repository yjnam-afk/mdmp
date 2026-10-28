import type maplibregl from 'maplibre-gl'
import { CLR, SZ } from '../theme'
import type { GazetteerEntry } from '../overlay/fromGazetteer'
import type { HillPoly } from '../terrain/hillPolys'
import { gazetteerToGeoJSON } from '../overlay/fromGazetteer'

// OPLAN 문서에서 수확한 지명(contents.gazetteer) 참조 레이어 — 툴바 「지명」(placeNameLayers,
// VWorld 지형명 파일)과 같은 방식의 **지도 자체 레이어 + ON/OFF**. 오버레이(계획 레이어)에
// 넣지 않는다: 넣으면 도면 저장본에 섞여 들어간다(운용자 지시 2026-08-27).
// 각 지명은 좌표 정밀도만큼의 격자 칸(4자리=1km, 6자리=100m)을 면으로 그린다 — 고지는 칸 대신 고지 범위 면(hills 인자).
// 색은 파랑(CLR.SIDE_BLUE_DEEP) — 문서 유래 참조 정보를 전술색·지형색과 구분한다(운용자 요청 2026-09-01).
const SRC = 'oplan-place-src'
const LYR_FILL = 'oplan-place-fill'
const LYR_LINE = 'oplan-place-line'
const LYR_TEXT = 'oplan-place-text'
const ALL = [LYR_FILL, LYR_LINE, LYR_TEXT]

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
// 스타일 검증은 case 조건에 불리언 타입을 요구한다 — ['get'] 은 타입 미상이라 == 로 감싼다.
const OUTSIDE: maplibregl.ExpressionSpecification = ['==', ['get', 'outside'], true]

export function ensureOplanPlaceLayers(map: maplibregl.Map): void {
  if (map.getSource(SRC)) return
  map.addSource(SRC, { type: 'geojson', data: EMPTY })
  map.addLayer({
    id: LYR_FILL, type: 'fill', source: SRC,
    layout: { visibility: 'none' },
    paint: {
      'fill-color': CLR.SIDE_BLUE_DEEP,
      // 지역(ao_bounds) 밖 지명은 더 흐리게 — 원문에 있으니 보이되, 판정 밖임을 드러낸다.
      'fill-opacity': ['case', OUTSIDE, 0.08, 0.2] as maplibregl.ExpressionSpecification,
    },
  })
  map.addLayer({
    id: LYR_LINE, type: 'line', source: SRC,
    layout: { visibility: 'none' },
    paint: {
      'line-color': CLR.SIDE_BLUE_DEEP,
      'line-width': 1.5,
      // line-dasharray 는 도형별 표현식을 못 받는다 — 지역 밖 구분은 불투명도로만.
      'line-opacity': ['case', OUTSIDE, 0.35, SZ.OPACITY_STRONG] as maplibregl.ExpressionSpecification,
    },
  })
  map.addLayer({
    id: LYR_TEXT, type: 'symbol', source: SRC,
    layout: {
      visibility: 'none',
      // 같은 좌표의 별칭(alias)은 둘째 줄에 — 대표명과 같은 크기(축소하면 지도 글씨가 원래
      // 작아 안 읽힌다, 운용자 지시 2026-08-31). 두 줄 라벨.
      'text-field': ['case', ['has', 'alias'],
        ['concat', ['get', 'name'], '\n', ['get', 'alias']],
        ['get', 'name'],
      ] as maplibregl.ExpressionSpecification,
      'text-font': ['Noto Sans Regular'],
      'text-size': 16,   // 글자 확대(운용자 요청 2026-09-01, 종전 FONT_SM=11)
      'text-allow-overlap': false,
      'text-optional': true,
      'text-padding': 3,
    },
    paint: {
      'text-color': CLR.SIDE_BLUE_DEEP,
      'text-halo-color': CLR.BG_ROOT,
      'text-halo-width': 1.8,
    },
  })
}

export function setOplanPlaceData(map: maplibregl.Map, gaz: GazetteerEntry[], hills: readonly HillPoly[] = []): void {
  const s = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  s?.setData(gazetteerToGeoJSON(gaz, hills))
}

export function setOplanPlaceVisibility(map: maplibregl.Map, on: boolean): void {
  for (const id of ALL) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }
}
