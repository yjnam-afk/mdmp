import type maplibregl from 'maplibre-gl'
import { CLR, SZ } from '../theme'

// 고지 범위 면 레이어. app/config/overlays/hills{suffix}.geojson —
// 스캔 지도 표고점(NNN고지)을 정상으로 삼아 DEM 분수계로 나눈 "산의 위쪽 절반" 면(인제만 존재).
// 지명 레이어(placeNameLayers)의 '고지'를 대체: 면이 있는 봉우리(has_poly)는 점 대신 이 면+이름으로 그리고,
// 가시성은 '지명'(IPB 는 지명›고지) 토글과 함께 움직인다 — 별도 '고지' 토글 없음(2026-09-11).
// 채움은 약하게(hillshade·등고선을 가리지 않게), 경계선과 이름 라벨로 읽는다.
// 색은 중요지형(OCOKA_KT amber)·관측 유리 고지(AOA_OPS)·전차 지점(청록)과 겹치지 않는 녹색 — IPB 범례에서
// '중요지형' 면과 같은 화면에 켜져도 구분되게(상황도·IPB 공용).

const SRC = 'hill-src'
const LYR_FILL = 'hill-fill'
const LYR_LINE = 'hill-line'
const LYR_LABEL = 'hill-label'
const ALL = [LYR_FILL, LYR_LINE, LYR_LABEL]

const HILL_FONT = 13

export const HILL_COLOR = CLR.DS_GREEN   // 고지 범위 면·경계·라벨 및 범례 색

const srcUrl = (suffix: string): string => `/overlays/hills${suffix}.geojson?t=${Date.now()}`

export function ensureHillLayers(map: maplibregl.Map, suffix = ''): void {
  if (map.getSource(SRC)) return
  map.addSource(SRC, { type: 'geojson', data: srcUrl(suffix) })

  map.addLayer({
    id: LYR_FILL, type: 'fill', source: SRC, minzoom: 10,
    layout: { visibility: 'none' },
    paint: { 'fill-color': HILL_COLOR, 'fill-opacity': SZ.OPACITY_FAINT },
  })
  map.addLayer({
    id: LYR_LINE, type: 'line', source: SRC, minzoom: 10,
    layout: { visibility: 'none' },
    paint: { 'line-color': HILL_COLOR, 'line-width': 1.2, 'line-opacity': SZ.OPACITY_VISIBLE },
  })
  map.addLayer({
    id: LYR_LABEL, type: 'symbol', source: SRC, minzoom: 12,
    layout: {
      visibility: 'none',
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': HILL_FONT,
      'text-allow-overlap': false,
      'text-optional': true,
      'text-padding': 3,
    },
    paint: { 'text-color': HILL_COLOR, 'text-halo-color': CLR.BG_ROOT, 'text-halo-width': 2.2 },
  })
}

export function setHillVisibility(map: maplibregl.Map, on: boolean): void {
  for (const id of ALL) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }
}

// 지역(AO) 전환 — 소스 데이터만 교체(레이어·가시성 유지). 파일 없는 지역은 빈 결과.
export function setHillOverlaySource(map: maplibregl.Map, suffix: string): void {
  const s = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  s?.setData(srcUrl(suffix))
}

export function removeHillLayers(map: maplibregl.Map): void {
  for (const id of ALL) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}
