import type maplibregl from 'maplibre-gl'
import { CLR, SZ } from '../theme'
import { AREAS } from './areas'
import { getRoadNameLines, getRoadNames, type RoadNameMap } from '@geo/api/roads'

// 도로명 레이어. scripts/gen_roads.py 산출 roads.geojson (OSM lines, 이름 있는 차량도로)
// 을 선+선상 라벨로 표시. 베이스맵 도로명은 타일 그림이라 데이터로 못 쓰므로, 같은 도로를
// 좌표 선으로 확보해 방책 생성 기준(예: "기풍로 따라 진출")에 쓰기 위한 오버레이.
//
// 비전술 전용 중립색(전술 빨강/주황=축선과 구분 — 메모리). highway 등급으로 굵기 차등,
// 라벨은 symbol-placement:'line' 로 도로 위를 따라 흐른다(contour-labels 패턴).

const SRC = 'road-src'
const DETAIL_SRC = 'road-detail-src'
const LYR_LINE = 'road-line'
const LYR_CASING = 'road-casing'
const LYR_LABEL = 'road-label'
const DETAIL_LYR = 'road-detail-line'
const DETAIL_CASING = 'road-detail-casing'
const NAME_SRC = 'road-name-src'        // 도로명 등록부(FP-004) 이름별 선 — GET /api/roads/names/lines
const NAME_LABEL = 'road-name-label'    // 그 선을 따라 반복되는 도로명 라벨(세그먼트 단위로 두면 글자가 안 들어가 대부분 사라진다)
const GRADE_LYR = 'road-grade-line'     // 통행 등급(폭 기준) — 도로 토글과 독립이라 ALL 에 안 넣는다
const ALL = [LYR_LABEL, LYR_LINE, LYR_CASING, NAME_LABEL, DETAIL_LYR, DETAIL_CASING]
export const ROAD_DETAIL_SRC = DETAIL_SRC   // 관리자 화면이 강조 레이어를 이 소스 위에 얹는다

const MAJOR = ['motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link', 'primary_link']
const MID = ['secondary', 'secondary_link', 'tertiary', 'tertiary_link']

// 갈색 — 군용 지형도의 도로 관례색. 전술색(빨강/주황=축선)·아군 파랑·OPLAN 지명 파랑
// 어느 것과도 안 겹친다 (운용자 지정 2026-09-02: 파랑→갈색).
// 다만 등고선도 갈색이고 음영기복 바탕도 황갈이라, 연한 갈색 반투명 선은 셋이 한 덩어리로
// 묻혀 "도로가 안 보인다"(수동말판 운용자 보고 2026-09-09). 선 아래 흰 테두리(casing)를
// 깔고 선 자체는 진한 갈색·불투명으로 — 지형도의 도로 표기(흰 띠 + 갈색 심)와 같다.
const ROAD_COLOR = CLR.ROAD_LINE
const CASING_COLOR = CLR.ROAD_CASING
const LABEL_COLOR = CLR.ROAD_TEXT   // 선보다 진한 갈색 — 글자만 또렷하게

// 상세도로(roads_detail): 분기점 위상 소스와 동일한 전체 차량망(잔길·무명 포함). 명명도로보다
// 연한 같은 색계열로 그 아래에 깔아 — 분기점을 잇는 잔길까지 한 도로망으로 보이게. 회색은
// 지형·베이스맵 도로와 안 구분돼 파묻히므로 명명도로와 같은 색계열로 대비를 준다. 라벨 없음.
const DETAIL_COLOR = CLR.ROAD_DETAIL   // 명명도로보다 연한 갈색
const DETAIL_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 11, 0.8, 16, 2.4,
]
// 테두리 폭 = 선 폭 + 2px. MapLibre 는 줌 보간을 최상위 하나만 허용해 ['+', 보간, 2] 꼴은
// 스타일 검증에서 거부된다(레이어가 조용히 안 붙음) — 값을 풀어 쓴다.
const DETAIL_CASING_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 11, 2.8, 16, 4.4,
]

const LINE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  10, ['match', ['get', 'highway'], MAJOR, 1.6, MID, 1.0, 0.5],
  15, ['match', ['get', 'highway'], MAJOR, 5.0, MID, 3.5, 2.0],
]
// 테두리 = 선 폭 + 양쪽 1~1.5px(z10 +2 → z15 +3). LINE_WIDTH 와 같은 이유로 값을 풀어 쓴다.
const CASING_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  10, ['match', ['get', 'highway'], MAJOR, 3.6, MID, 3.0, 2.5],
  15, ['match', ['get', 'highway'], MAJOR, 8.0, MID, 6.5, 5.0],
]

// 도로 통행 등급 — 상세도로 NGII 폭(width_m)으로 "가장 무거운 통과 가능 이동주체"를 칠한다(도로 관리·계획·실행 화면, 표시 전용).
// 임계값 근거 = app/services/spatial/profiles/*.json 의 vehicle.min_width_m:
//   보병 0.6 · 1¼톤 2.18 · 2½톤 2.48 · 차륜장갑(K808) 2.7 · 궤도(K1) 3.6.
// 둘째 칸 = 2½톤 차폭 2.48 이상(운용자 결정 2026-09-23, FP-020: JSON 이 정본 — 접근로 트럭 구간과 같은 값). 차륜장갑(2.7)은
// 따로 칸이 없어 이 칸 안에서 2.7 이상만 통과한다(설명 모달에 적음).
// 무거운 쪽부터 min 이상이면 그 칸. 레이어 식(GRADE_COLOR)과 범례(ROAD_GRADE_BANDS)가 같은 칸 상수를 쓴다.
type GradeBand = { min: number; color: string; label: string }
const TRACKED: GradeBand = { min: 3.6, color: CLR.ROAD_GRADE_TRACKED, label: '궤도까지 전부' }
const WHEELED: GradeBand = { min: 2.48, color: CLR.ROAD_GRADE_WHEELED, label: '2½톤까지' }
const LIGHT: GradeBand = { min: 2.18, color: CLR.ROAD_GRADE_LIGHT, label: '1¼톤까지' }
const FOOT: GradeBand = { min: 0, color: CLR.ROAD_GRADE_FOOT, label: '보병만' }
export const ROAD_GRADE_BANDS: readonly GradeBand[] = [TRACKED, WHEELED, LIGHT, FOOT]   // 범례 순서(무거운 쪽부터)
// 폭 속성(width_m)이 있는 구간만 그린다(레이어 filter) — 없는 구간은 칠하지 않는다. step 은 오름차순 임계값.
const GRADE_COLOR: maplibregl.ExpressionSpecification = [
  'step', ['get', 'width_m'], FOOT.color, LIGHT.min, LIGHT.color, WHEELED.min, WHEELED.color, TRACKED.min, TRACKED.color,
]
// 상세도로 선(DETAIL_WIDTH z11 0.8 → z16 2.4)보다 굵게 — 갈색 도로를 덮는다.
const GRADE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 11, 1.6, 16, 4.0,
]

// AO 별 오버레이 파일: 평창=roads.geojson · 인제=roads_inje.geojson (suffix='_inje').
const srcUrl = (suffix: string): string => `/overlays/roads${suffix}.geojson?t=${Date.now()}`
// 상세도로: 인제만 존재(roads_detail_inje.geojson). 평창(suffix='')은 없어 404 → 빈 소스(graceful).
const detailUrl = (suffix: string): string => `/overlays/roads_detail${suffix}.geojson?t=${Date.now()}`

// lineBeforeId: 도로 선(테두리·선 4장)을 이 레이어 아래에 넣는다 — 라벨은 그대로 맨 위. 접근로처럼 도로를
// 그대로 타는 선은 불투명 갈색 도로선이 위에 오면 통째로 덮여 안 보인다(IPB 궤도 후보2, 운용자 보고 2026-09-16).
// 없는 id 면 MapLibre 가 throw 하므로 있는지 보고 쓴다.
export function ensureRoadLayers(map: maplibregl.Map, suffix = '', lineBeforeId?: string): void {
  if (map.getSource(SRC)) return
  const before = lineBeforeId && map.getLayer(lineBeforeId) ? lineBeforeId : undefined
  suffixOf.set(map, suffix)

  // 상세도로 배경 — 명명도로보다 먼저 추가해 아래에 깔린다(라벨 없음).
  // 순서(아래→위): 상세 테두리 → 상세 선 → 명명 테두리 → 명명 선 → 라벨.
  map.addSource(DETAIL_SRC, { type: 'geojson', data: detailUrl(suffix) })
  map.addLayer({
    id: DETAIL_CASING, type: 'line', source: DETAIL_SRC, minzoom: 11,
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': CASING_COLOR,
      'line-width': DETAIL_CASING_WIDTH,
      'line-opacity': 0.8,
    },
  }, before)
  map.addLayer({
    id: DETAIL_LYR, type: 'line', source: DETAIL_SRC, minzoom: 11,
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': DETAIL_COLOR,
      'line-width': DETAIL_WIDTH,
      'line-opacity': SZ.OPACITY_STRONG,
    },
  }, before)

  // 도로명 등록부 라벨(FP-004 W3·W4). 이름별로 이어 붙인 긴 선(loadRoadNames 가 채움)을 따라 일정 간격으로 반복 —
  // 세그먼트(100~300 m) 단위 line-center 는 글자가 선 안에 안 들어가 z15 에서도 대부분 사라졌다(IPB dev 실측 2026-09-14).
  // 자동 사슬 이름(무명도로-N, 1,300여 개)은 서버가 빼고 준다 — 관리자 화면 목록·클릭 표시에만 나온다.
  // 밀도(운용자 지시 2026-09-15 "IPB 라벨 설정값 조정"): 인제 실명이 26개뿐인 데다 간격 300 px·굽음 45°·민줌 12 로는 z12~13
  // 에서 이름 있는 선 하나에 타일당 라벨 1개꼴이라 IPB 기본 화면(z11.5)엔 하나도 안 떴다(2026-09-14 실측). 간격 120·굽음 60
  // (road-label 과 같은 값)·민줌 11 로 — 축소 화면에서도 큰길 이름은 보이게.
  map.addSource(NAME_SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({
    id: NAME_LABEL, type: 'symbol', source: NAME_SRC, minzoom: 11,
    layout: {
      visibility: 'none',
      'symbol-placement': 'line',
      'symbol-spacing': 120,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, SZ.FONT_SM, 16, SZ.FONT_LG],
      'text-max-angle': 60,
      'text-padding': 2,
      'text-optional': true,
    },
    paint: { 'text-color': LABEL_COLOR, 'text-halo-color': CLR.WHITE, 'text-halo-width': 2 },
  })

  map.addSource(SRC, { type: 'geojson', data: srcUrl(suffix) })

  map.addLayer({
    id: LYR_CASING, type: 'line', source: SRC, minzoom: 10,
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': CASING_COLOR,
      'line-width': CASING_WIDTH,
      'line-opacity': SZ.OPACITY_STRONG,
    },
  }, before)
  map.addLayer({
    id: LYR_LINE, type: 'line', source: SRC, minzoom: 10,
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ROAD_COLOR,
      'line-width': LINE_WIDTH,
      'line-opacity': 1,
    },
  }, before)
  // 통행 등급 — 상세도로 소스를 명명도로 선 위·라벨 아래에 등급색으로 덧칠(setRoadGradeVisibility 로 켬).
  map.addLayer({
    id: GRADE_LYR, type: 'line', source: DETAIL_SRC, minzoom: 11,
    filter: ['==', ['typeof', ['get', 'width_m']], 'number'],
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': GRADE_COLOR, 'line-width': GRADE_WIDTH },
  }, before)

  map.addLayer({
    // 라벨 민줌은 선(민줌 10)과 맞춘다 — 12였을 땐 편집기 기본(AO 전폭, ~z11)에서
    // 도로선만 보이고 이름이 안 떠 "표시 안 됨"으로 보였다(운용자 보고 2026-09-01).
    id: LYR_LABEL, type: 'symbol', source: SRC, minzoom: 10,
    layout: {
      visibility: 'none',
      // 'line' 은 세그먼트가 라벨 길이보다 짧으면 아무것도 안 그린다 — 이 오버레이는
      // 세그먼트의 70%가 0.5km 미만(실측 2026-09-01)이라 대부분의 도로 이름이 통째로
      // 사라졌다. 'line-center' 는 선마다 중앙에 하나를 보장한다(중복은 collision 이 정리).
      'symbol-placement': 'line-center',
      // 선상 라벨은 글자가 그 선 안에 다 들어가야만 그려진다 — 축소할수록 글자의 지상
      // 길이가 커져(z11 ≈ 30m/px) 긴 호칭은 통째로 사라졌다("확대해야 보인다", 운용자
      // 보고 2026-09-02). z13 미만은 번호만(446호선), 그 위는 전체 호칭(지방도 446호선
      // (김부대왕로)). short/label 은 gen_roads._road_short/_road_label 산출.
      'text-field': ['step', ['zoom'],
        ['coalesce', ['get', 'short'], ['get', 'label'], ['get', 'name']],
        13, ['coalesce', ['get', 'label'], ['get', 'name']],
      ] as maplibregl.ExpressionSpecification,
      'text-font': ['Noto Sans Regular'],
      // 글자 확대(운용자 요청 2026-09-01·09-02) — 종전 FONT_XS→FONT_SM(10→11)은 도면 위에서
      // 잘 안 읽혔다. 다만 축소단에서 너무 키우면 위 '들어가야 그려진다' 제약에 걸린다.
      'text-size': ['interpolate', ['linear'], ['zoom'], 10, 14, 12, 17, 16, 20],
      // 30 이면 굽은 도로에서 라벨이 통째로 버려진다 — line-center 는 라벨 길이만큼 선을
      // 따라 걸으며 누적 각도를 보고, 초과하면 배치를 포기한다(축소할수록 라벨의 지상
      // 길이가 길어져 더 자주 실패). 60 으로 완화 — 산악 도로도 이름이 남는다.
      'text-max-angle': 60,
      'text-padding': 4,
      'text-optional': true,
    },
    paint: {
      'text-color': LABEL_COLOR,
      // 밝은 베이스맵 위에서 어두운 헤일로(BG_ROOT)는 글자를 뭉개 안 읽혔다 → 흰 헤일로.
      'text-halo-color': CLR.WHITE,
      'text-halo-width': 2,
    },
  })
}

export function setRoadVisibility(map: maplibregl.Map, on: boolean): void {
  for (const id of ALL) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }
  if (on) void loadRoadNames(map, suffixOf.get(map) ?? '')   // 켤 때 도로명 등록부를 조인(한 번 받으면 캐시)
}

export function setRoadGradeVisibility(map: maplibregl.Map, on: boolean): void {
  if (map.getLayer(GRADE_LYR)) map.setLayoutProperty(GRADE_LYR, 'visibility', on ? 'visible' : 'none')
}

// 지역(AO) 전환 — 기존 소스 데이터만 교체(레이어·가시성 유지). 도로명 조인은 소스가 URL 로 돌아가므로 다시 건다.
export function setRoadOverlaySource(map: maplibregl.Map, suffix: string): void {
  suffixOf.set(map, suffix)
  const s = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  s?.setData(srcUrl(suffix))
  const d = map.getSource(DETAIL_SRC) as maplibregl.GeoJSONSource | undefined
  d?.setData(detailUrl(suffix))
  if (map.getLayer(DETAIL_LYR) && map.getLayoutProperty(DETAIL_LYR, 'visibility') === 'visible') void loadRoadNames(map, suffix)
}

// 지도별 현재 접미(지역) — setRoadVisibility(on) 이 어느 지역의 이름을 받을지 알기 위해.
const suffixOf = new WeakMap<maplibregl.Map, string>()
// 접미 → 등록부(세그먼트 맵 + 이름별 선). 한 프로세스에서 한 번만 받는다; 관리자 화면이 편집 후 force 로 다시 받는다.
const namesCache = new Map<string, Promise<{ names: RoadNameMap; lines: GeoJSON.FeatureCollection }>>()
const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

// 도로명 등록부를 받아 ① 이름별 선을 라벨 소스에 넣고 ② 세그먼트 속성에 이름을 조인(클릭 표시용) —
// 플레이어·IPB 가 '도로' 토글을 켤 때 자동으로 탄다(FP-004 W4). 지역 id 는 접미로 역산(areas.ts).
// 실패(등록부 없음·네트워크)는 라벨 없이 조용히 넘어간다.
export async function loadRoadNames(map: maplibregl.Map, suffix: string, force = false): Promise<void> {
  const region = Object.values(AREAS).find((a) => a.overlaySuffix === suffix)?.id ?? 'pyeongchang'
  if (force || !namesCache.has(suffix)) {
    namesCache.set(suffix, Promise.all([getRoadNames(region).then((r) => r.names), getRoadNameLines(region)])
      .then(([names, lines]) => ({ names, lines })).catch(() => ({ names: {} as RoadNameMap, lines: EMPTY_FC })))
  }
  const { names, lines } = await namesCache.get(suffix)!
  const src = map.getSource(NAME_SRC) as maplibregl.GeoJSONSource | undefined
  src?.setData(lines)
  if (Object.keys(names).length) await applyRoadNames(map, suffix, names)
}

// 도로명 등록부(GET /api/roads/names 의 seg_id → 이름)를 상세도로 세그먼트 속성(name·name_kind)에 조인해 소스를 교체한다.
// 세그먼트 id 는 NGII ufid, 없으면 파일의 seg_id(`h:` 해시 — 속성결측 89개, gen_roads_ngii 가 써 줌; 2026-09-15 부터 이 선들도 조인된다).
// 파일은 여기서 한 번 더 내려받아 프로세스 안에 캐시한다(지도 내부가 받은 사본은 꺼낼 수 없다).
// setRoadOverlaySource 가 소스를 URL 로 되돌리므로 지역 전환 뒤에는 다시 불러야 한다.
const detailCache = new Map<string, Promise<GeoJSON.FeatureCollection>>()
export async function applyRoadNames(
  map: maplibregl.Map, suffix: string, names: Record<string, { name: string; kind: string }>,
): Promise<void> {
  if (!detailCache.has(suffix)) {
    detailCache.set(suffix, fetch(detailUrl(suffix)).then((r) => (r.ok ? r.json() : { type: 'FeatureCollection', features: [] })))
  }
  const fc = await detailCache.get(suffix)!
  const joined: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: fc.features.map((f) => {
    const sid = (f.properties?.ufid || f.properties?.seg_id) as string | undefined
    const n = sid ? names[sid] : undefined
    const { name: _n, name_kind: _k, ...rest } = (f.properties ?? {}) as Record<string, unknown>
    return { ...f, properties: n ? { ...rest, name: n.name, name_kind: n.kind } : rest }
  }) }
  const d = map.getSource(DETAIL_SRC) as maplibregl.GeoJSONSource | undefined
  d?.setData(joined)
}

// 세그먼트(ufid 또는 seg_id) 묶음의 경위도 범위 [[west,south],[east,north]] — 관리자 목록에서 이름을 고르면 지도를 그리로 옮기는 데 쓴다
// (운용자 요청 2026-09-14 "왼쪽 선택 시 오른쪽 포커스"). 위 detailCache 의 파일 사본에서 계산하므로 화면 밖 도로도 된다.
// 아직 파일을 안 받았거나(이름 조인 전) 해당 세그먼트가 없으면 null.
export async function segmentBounds(suffix: string, ufids: Iterable<string>): Promise<[[number, number], [number, number]] | null> {
  const fc = await detailCache.get(suffix)
  if (!fc) return null
  const want = new Set(ufids)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const f of fc.features) {
    if (!want.has(String(f.properties?.ufid || f.properties?.seg_id))) continue
    const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates]
      : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []
    for (const line of parts) for (const [x, y] of line) {
      if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y
    }
  }
  return minX === Infinity ? null : [[minX, minY], [maxX, maxY]]
}

export function removeRoadLayers(map: maplibregl.Map): void {
  for (const id of [...ALL, GRADE_LYR]) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
  if (map.getSource(DETAIL_SRC)) map.removeSource(DETAIL_SRC)
  if (map.getSource(NAME_SRC)) map.removeSource(NAME_SRC)
}
