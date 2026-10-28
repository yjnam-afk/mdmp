import type maplibregl from 'maplibre-gl'
import { CLR, SZ } from '../theme'

// 지형명(봉우리·고개·계곡·하천) 라벨 레이어. scripts/gen_placenames.py 산출
// placenames.geojson(VWorld Search∪Data) 을 종류별 색으로 표시. 전술기호와 무관한
// 전용 점+텍스트 심볼(메모리: 전술 그래픽 재활용 금지).
//
// 계곡(322개)이 압도적이라 2단 게이팅: 봉우리/고개/하천은 낮은 줌부터, 계곡은 고배율에서만.
//
// 고지(peak)는 면으로 대체: hills{suffix}.geojson 에 범위 면이 있는 봉우리는 placenames 에 has_poly=true 로
// 표시돼 있고, 그 점·라벨은 여기서 숨기고 hillLayers 가 면+이름으로 그린다(운용자 요청 2026-09-11 "고지를
// 전부 범위로"). 면이 없는 고지(DEM 밖·골짜기 표고점·평창 전체)만 종전처럼 점으로 남는다.
// collision(text-allow-overlap=false) + symbol-sort-key 로 중요 라벨이 우선 배치된다.

// 지명 종류 — 부모 '지명' 토글 아래 종류별 표시(고지·계곡·마을·고개·하천)를 위한 정본.
export const PLACE_KINDS = ['peak', 'valley', 'village', 'pass', 'river'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]
export const PLACE_KIND_LABEL: Record<PlaceKind, string> = { peak: '고지', valley: '계곡', village: '마을', pass: '고개', river: '하천' }

const SRC = 'placename-src'
const LYR_DOT = 'placename-dot'
const LYR_MAJOR = 'placename-major'   // peak/pass/river
const LYR_VALLEY = 'placename-valley' // valley
const ALL = [LYR_VALLEY, LYR_MAJOR, LYR_DOT]

// kind → 색 (OCOKA 지형 entity 팔레트 재사용 — 비전술)
const KIND_COLOR: maplibregl.ExpressionSpecification = [
  'match', ['get', 'kind'],
  'peak', CLR.DS_GREEN,     // 봉우리 — 고지 범위 면(hillLayers.HILL_COLOR)과 같은 녹색. 중요지형(amber)과 구분
  'pass', CLR.OCOKA_BN,     // 고개 — 연빨강(chokepoint)
  'river', CLR.OBJ_BLUE,    // 하천 — 연파랑
  'valley', CLR.OCOKA_OPS,  // 계곡 — 연초록
  CLR.OCOKA_DEFAULT,
]
// 라벨 글자 크기 — SZ.FONT_SM/XS(11/10)는 도면 위에서 안 읽혔다(운용자 보고 2026-09-02).
// UI 토큰(패널 글자)과 달리 지도 라벨은 배경 그림 위에 얹혀 더 커야 한다.
const PLACE_FONT = 14    // 봉우리·고개·하천
const VALLEY_FONT = 12   // 계곡(고배율 전용, 수가 많아 한 단계 작게)

// 배치 우선순위(낮을수록 먼저) — 봉우리>고개>하천>계곡
const KIND_SORT: maplibregl.ExpressionSpecification = [
  'match', ['get', 'kind'], 'peak', 0, 'pass', 1, 'river', 2, 'valley', 3, 4,
]

// AO 별 오버레이 파일: 평창=placenames.geojson · 인제=placenames_inje.geojson (suffix='_inje').
const srcUrl = (suffix: string): string => `/overlays/placenames${suffix}.geojson?t=${Date.now()}`
// 면으로 대체된 고지 점 제외(has_poly 없는 피처는 ['get'] 이 null → 통과).
const NOT_POLY_PEAK: maplibregl.ExpressionSpecification = ['any', ['!=', ['get', 'kind'], 'peak'], ['!=', ['get', 'has_poly'], true]]

export function ensurePlaceNameLayers(map: maplibregl.Map, suffix = ''): void {
  if (map.getSource(SRC)) return
  // 재생성 후 일반 새로고침으로도 최신이 뜨도록 캐시 버스트(매 로드 refetch; 파일 작음).
  map.addSource(SRC, { type: 'geojson', data: srcUrl(suffix) })

  map.addLayer({
    id: LYR_DOT, type: 'circle', source: SRC, minzoom: 9,
    filter: NOT_POLY_PEAK,
    layout: { visibility: 'none' },
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 14, SZ.CIRCLE_XS] as maplibregl.ExpressionSpecification,
      'circle-color': KIND_COLOR,
      'circle-stroke-color': CLR.BG_ROOT,
      'circle-stroke-width': 1,
      'circle-opacity': SZ.OPACITY_STRONG,
    },
  })

  const textLayout = (size: number): maplibregl.SymbolLayerSpecification['layout'] => ({
    visibility: 'none',
    'text-field': ['get', 'name'],
    'text-font': ['Noto Sans Regular'],
    'text-size': size,
    'text-offset': [0, -0.9],
    'text-anchor': 'bottom',
    'symbol-sort-key': KIND_SORT,
    'text-allow-overlap': false,
    'text-optional': true,
    'text-padding': 3,
  })
  const textPaint: maplibregl.SymbolLayerSpecification['paint'] = {
    'text-color': KIND_COLOR,
    'text-halo-color': CLR.BG_ROOT,
    'text-halo-width': 2.2,
  }

  map.addLayer({
    id: LYR_MAJOR, type: 'symbol', source: SRC, minzoom: 9,
    filter: ['all', ['!=', ['get', 'kind'], 'valley'], NOT_POLY_PEAK],
    layout: textLayout(PLACE_FONT), paint: textPaint,
  })
  map.addLayer({
    id: LYR_VALLEY, type: 'symbol', source: SRC, minzoom: 12,
    filter: ['==', ['get', 'kind'], 'valley'],
    layout: textLayout(VALLEY_FONT), paint: textPaint,
  })
}

export function setPlaceNameVisibility(map: maplibregl.Map, on: boolean): void {
  for (const id of ALL) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }
}

// 종류별 표시 — enabled 에 든 kind 만 각 레이어에 남긴다(기존 계곡/비계곡 분리는 유지).
// 부모 가시성(setPlaceNameVisibility)과 독립: 부모가 꺼져 있으면 필터와 무관하게 안 보인다.
export function setPlaceNameKinds(map: maplibregl.Map, enabled: readonly string[]): void {
  const inKind: maplibregl.ExpressionSpecification = ['in', ['get', 'kind'], ['literal', [...enabled]]]
  if (map.getLayer(LYR_DOT)) map.setFilter(LYR_DOT, ['all', inKind, NOT_POLY_PEAK])
  if (map.getLayer(LYR_MAJOR)) map.setFilter(LYR_MAJOR, ['all', ['!=', ['get', 'kind'], 'valley'], inKind, NOT_POLY_PEAK])
  if (map.getLayer(LYR_VALLEY)) map.setFilter(LYR_VALLEY, ['all', ['==', ['get', 'kind'], 'valley'], inKind])
}

// 종류별 피처 개수(범례 라벨 '고지(391)' 용) — 지역마다 달라 프론트에서 세는 게 정본.
// 파일이 작아(≈100KB) 별도 fetch 한 번. 실패 시 {} (라벨은 개수 없이 표시).
export async function loadPlaceKindCounts(suffix: string): Promise<Record<string, number>> {
  try {
    const r = await fetch(srcUrl(suffix))
    if (!r.ok) return {}
    const fc = (await r.json()) as { features?: { properties?: { kind?: string } }[] }
    const out: Record<string, number> = {}
    for (const f of fc.features ?? []) {
      const k = f.properties?.kind
      if (k) out[k] = (out[k] ?? 0) + 1
    }
    return out
  } catch {
    return {}
  }
}

// 지역(AO) 전환 — 기존 소스 데이터만 교체(레이어·가시성 유지).
export function setPlaceNameOverlaySource(map: maplibregl.Map, suffix: string): void {
  const s = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  s?.setData(srcUrl(suffix))
}

export function removePlaceNameLayers(map: maplibregl.Map): void {
  for (const id of ALL) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}
