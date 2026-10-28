import maplibregl from 'maplibre-gl'
import mlcontour from 'maplibre-contour'
import { CLR } from '@geo/lib/theme'
import { AREAS } from './areas'

// 작전지역(AO) 기본 카메라 범위 — 편집기·분석 패널이 같은 화면을 보도록 공유.
// 정본은 areas.ts 레지스트리(현재 계획도구는 평창 고정).
export const AO_BOUNDS: [[number, number], [number, number]] = AREAS.pyeongchang.cameraBounds

// 접근로 분석(cost surface) 데이터가 존재하는 영역 — cost_tracked.tif 의 WGS84 extent.
// AO_BOUNDS 보다 작다. 이 밖에 적/AO 를 배치하면 접근로 분석이 out_of_bounds 로 실패하므로
// IPB 지도에 경계를 표시해 "이 안에 배치"를 안내한다. (래스터 교체 시 areas.ts 갱신.)
export const COST_COVERAGE_BOUNDS: [[number, number], [number, number]] = AREAS.pyeongchang.costBounds!

// 분석 가능 영역(cost 데이터) 시각화 — 바깥을 어둡게 가리고 경계+라벨로 "이 안에 배치"를 안내한다.
// IPB 적상황/작전지역 지도의 map.on('load') 에서 1회 호출(다른 레이어보다 먼저 = 바닥).
export function addCoverageLayers(map: maplibregl.Map) {
  const [[w, s], [e, n]] = COST_COVERAGE_BOUNDS
  const ring = [[w, s], [e, s], [e, n], [w, n], [w, s]]
  const outer = [[126, 35], [131, 35], [131, 40], [126, 40], [126, 35]]   // 바깥(가릴 영역)
  map.addSource('coverage-mask', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [outer, ring] } } })
  map.addLayer({ id: 'coverage-mask', type: 'fill', source: 'coverage-mask', paint: { 'fill-color': '#0b0f17', 'fill-opacity': 0.45 } })
  map.addSource('coverage', { type: 'geojson', data: { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { t: 'line' }, geometry: { type: 'LineString', coordinates: ring } },
    { type: 'Feature', properties: { t: 'label' }, geometry: { type: 'Point', coordinates: [(w + e) / 2, n] } },
  ] } })
  map.addLayer({ id: 'coverage-line', type: 'line', source: 'coverage', filter: ['==', ['get', 't'], 'line'] as maplibregl.FilterSpecification, paint: { 'line-color': CLR.AOA_SUPPORT, 'line-width': 2, 'line-opacity': 0.9, 'line-dasharray': [4, 2] } })
  map.addLayer({ id: 'coverage-label', type: 'symbol', source: 'coverage', filter: ['==', ['get', 't'], 'label'] as maplibregl.FilterSpecification, layout: { 'text-field': '접근로 분석 가능 영역 (이 안에 배치)', 'text-size': 11, 'text-font': ['Noto Sans Regular'], 'text-anchor': 'top', 'text-offset': [0, 0.4], 'text-allow-overlap': true }, paint: { 'text-color': CLR.AOA_SUPPORT, 'text-halo-color': '#0f172a', 'text-halo-width': 1.6 } })
}

export interface MapConfig {
  osmTileUrl: string
  satTileUrl: string
  demTileUrl: string
  glyphsUrl: string
  // MDMP port: no tile server (see lib/maplibre/mapConfig.ts) — plain background, no raster/DEM/contour sources.
  noTiles?: boolean
}

// MDMP port: background colour of the base map in no-tile mode (light, like the former SVG terrain sheet).
export const NO_TILE_BG = '#E6EAE0'

type DemSourceInstance = InstanceType<typeof mlcontour.DemSource>

// 계획 도구 공통 베이스 맵 생성 — DEM 소스 + buildBaseMapStyle(위성/음영기복/등고) + 표준 컨트롤.
// IPB·적/아 방책 지도가 같은 지형 베이스로 보이도록 단일 정본. 도메인 레이어·이벤트는
// 호출측에서 반환된 map 의 on('load') 로 붙인다(각 단계별로 다름).
export function createPlanBaseMap(opts: {
  container: HTMLElement
  mapCfg: MapConfig
  bounds?: [[number, number], [number, number]]
  nav?: boolean                    // NavigationControl(우상단) — 기본 표시
  navCompass?: boolean             // 그 컨트롤의 나침반 — 기본 표시(IPB 는 끄고 RotateCompass 를 쓴다)
  disableDoubleClickZoom?: boolean // 기본 비활성(더블클릭=배치/편집과 충돌 방지)
}): { map: maplibregl.Map; demSource: DemSourceInstance } {
  const { container, mapCfg, bounds, nav = true, navCompass = true, disableDoubleClickZoom = true } = opts
  const absDemUrl = mapCfg.demTileUrl.startsWith('/') ? location.origin + mapCfg.demTileUrl : mapCfg.demTileUrl
  const demSource = new mlcontour.DemSource({ url: absDemUrl, encoding: 'terrarium', maxzoom: 15, worker: true })
  demSource.setupMaplibre(maplibregl)
  const map = new maplibregl.Map({ container, bounds, fitBoundsOptions: { padding: 24 }, style: buildBaseMapStyle(mapCfg, demSource) })
  if (disableDoubleClickZoom) map.doubleClickZoom.disable()
  if (nav) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: navCompass }), 'top-right')
  return { map, demSource }
}

// 공통 베이스 맵 스타일 — OSM/위성 래스터 + DEM 음영기복 + 등고선(선·라벨). 작전 투명도
// 편집기(OverlayEditorCanvas)와 IPB 지형분석 지도(TerrainAnalysisPanel)가 동일 스타일을
// 쓰도록 단일 정본으로 둔다. demSource 는 등고선 벡터 타일 URL 생성에 필요.
export function buildBaseMapStyle(mapCfg: MapConfig, demSource: DemSourceInstance): maplibregl.StyleSpecification {
  // MDMP port: no-tile mode — nothing that would hit the (unconfigured) tile proxy and answer 503.
  if (mapCfg.noTiles) return {
    version: 8,
    glyphs: mapCfg.glyphsUrl,
    sources: {},
    layers: [{ id: 'no-tile-bg', type: 'background', paint: { 'background-color': NO_TILE_BG } }],
  }
  return {
    version: 8,
    glyphs: mapCfg.glyphsUrl,
    sources: {
      osm: { type: 'raster', tiles: [mapCfg.osmTileUrl], tileSize: 256 },
      sat: { type: 'raster', tiles: [mapCfg.satTileUrl], tileSize: 256, maxzoom: 19 },
      dem: { type: 'raster-dem', tiles: [mapCfg.demTileUrl], encoding: 'terrarium', tileSize: 256, maxzoom: 15 },
      contours: {
        type: 'vector',
        tiles: [demSource.contourProtocolUrl({ overzoom: 1, thresholds: { 8: [500], 10: [200, 1000], 12: [100, 500], 14: [50, 200], 15: [20, 100] }, elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours' })],
        maxzoom: 16,
      },
    } as maplibregl.StyleSpecification['sources'],
    layers: [
      { id: 'osm-base', type: 'raster', source: 'osm', paint: { 'raster-opacity': 0.85 } },
      { id: 'sat-base', type: 'raster', source: 'sat', layout: { visibility: 'none' } },
      { id: 'hillshade', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': 0.3, 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#fff', 'hillshade-accent-color': '#000' } },
      { id: 'contour-lines', type: 'line', source: 'contours', 'source-layer': 'contours', paint: { 'line-color': ['case', ['==', ['get', 'level'], 1], 'rgba(120,70,20,0.7)', 'rgba(120,70,20,0.35)'] as maplibregl.ExpressionSpecification, 'line-width': ['case', ['==', ['get', 'level'], 1], 1.5, 0.7] as maplibregl.ExpressionSpecification } },
      { id: 'contour-labels', type: 'symbol', source: 'contours', 'source-layer': 'contours', filter: ['==', ['get', 'level'], 1], layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['number-format', ['get', 'ele'], {}], ' m'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-max-angle': 25, 'text-padding': 5 }, paint: { 'text-color': CLR.CONTOUR_LABEL, 'text-halo-color': 'rgba(255,255,255,0.8)', 'text-halo-width': 1.5 } },
    ],
  }
}
