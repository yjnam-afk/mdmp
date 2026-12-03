// @ts-ignore — MDMP 공용 묻는 창 (pages/Dialog.jsx)
import { tell } from '../../../pages/Dialog.jsx'
import { Fragment, useEffect, useRef, useCallback, useState, useMemo, type ReactNode, type CSSProperties } from 'react'
import maplibregl from 'maplibre-gl'
import { useStore } from 'zustand'
import mlcontour from 'maplibre-contour'
import 'maplibre-gl/dist/maplibre-gl.css'
import './overlayEditorTopbar.css'
import ToolRail from './ToolRail'
import GroupPanel from './GroupPanel'
import ArchivePanel from './ArchivePanel'
import LayerPanel from './LayerPanel'
import ToolDrawer from './ToolDrawer'
import { drawerFor, DROP_MIME, POINT_TOOLS, DRAWER_ITEMS, type DrawerKey } from '@geo/lib/overlay/toolDrawer'
import { dropPoints } from '@geo/lib/overlay/dropShape'
import ShapeContextMenu, { type CtxAction } from './ShapeContextMenu'
import { keepShape, getArchivedShape } from '@geo/lib/overlay/shapeArchive'
import { shapeRowName } from '@geo/lib/overlay/shapeName'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CLR } from '@geo/lib/theme'
import { api, apiJson, type ApiError } from '@geo/api/client'
import { renderOverlay, attackAxisCapScale, symbolZoomScale, UNIT_SYMBOL_SIZE, drawUnitArrow } from '@geo/lib/overlay/render'
import { symbolFixedSize, setSymbolFixedSize } from '@geo/lib/overlay/symbolFixedSize'
import {
  lonLatCentroid,
  hitTest, pixelBbox, hitVertexIndex, hitMarkerIndex, hitEdgeIndex,
  supportsVertexEdit, supportsVertexAddRemove, supportsTransform, shapeMinPoints,
  scaleHandles, hitScaleCorner, rotateHandlePos, dropFractionOnLine, makeMarkerId,
  segmentMidpoints, hitMidpointIndex, insertVertexPoint,
  arrowWidthM, widthHandlePos, hitWidthHandle, nearestPointOnPolyline, geoDistance,
  rotatePointsMercator, orientedBoxCornersMercator,
  SCALE_OUTSET,
} from '@geo/lib/overlay/geometry'
import { drawMilitarySymbol } from '@geo/lib/editor/symbols'
import { setData as setNativeOverlayData, setDragExclude, isNativeShape, applyLayerOpacity } from '@geo/lib/overlay/nativeLayer'
import { visibleGroups, nativeVisibleShapes, DEFAULT_LAYER_ID, layerColor } from '@geo/lib/overlay/layers'
import { collectGroups, expandGroups } from '@geo/lib/overlay/groups'
import { resolveUnitLinks } from '@geo/lib/overlay/unitLink'
import { buildBaseMapStyle } from '@geo/lib/maplibre/baseMapStyle'
import { loadMapConfig, hybridTileUrl, NO_TILE_NOTE, type MdmpMapConfig } from '@geo/lib/maplibre/mapConfig'
import { watchTiles, useTileFail, TILE_FAIL_NOTE } from '@geo/lib/maplibre/tileHealth'
import { referenceGroups } from '@geo/lib/overlay/referenceGroups'
import { latLonToMgrs } from '@geo/lib/utm'
import { drawUtmGrid, RULER_MINI_PX, RULER_PX } from '@geo/lib/utmGridCanvas'
import { parseCoordQuery, mgrsSquare, type CoordMode } from '@geo/lib/coordSearch'
import { AREAS, type AreaId } from '@geo/lib/maplibre/areas'
import { ensurePlaceNameLayers, setPlaceNameVisibility, setPlaceNameOverlaySource, setPlaceNameKinds, loadPlaceKindCounts, PLACE_KINDS, PLACE_KIND_LABEL, type PlaceKind } from '@geo/lib/maplibre/placeNameLayers'
import { ensureHillLayers, setHillVisibility, setHillOverlaySource } from '@geo/lib/maplibre/hillLayers'
import { ensureRoadLayers, setRoadVisibility, setRoadOverlaySource } from '@geo/lib/maplibre/roadLayers'
import { ensureForestBaseLayers, setForestBaseVisibility, hasForestBaseTiles } from '@geo/lib/maplibre/forestBaseLayers'
import { ensureOplanPlaceLayers, setOplanPlaceData, setOplanPlaceVisibility } from '@geo/lib/maplibre/oplanPlaceLayers'
import { loadHillPolys, type HillPoly } from '@geo/lib/terrain/hillPolys'
import type { GazetteerEntry } from '@geo/lib/overlay/fromGazetteer'
import { useRegionBounds } from '@geo/contexts/RegionBounds'
import type { OverlayJSON, OverlayShape, LonLat, PlanLayer } from '@geo/lib/overlay/types'
import { autoSaveDecision, flushRequest, type DrawingState, type PendingSave } from '@geo/lib/overlay/autoSave'
import { isRefShape, isRefLayer, stripRefs } from '@geo/lib/overlay/refLayers'
import { useUnitOptions } from '@geo/lib/overlay/unitOptions'
import { useSymbolRoster } from '@geo/lib/overlay/customBranchOptions'
// MDMP port: 편성 내보내기(AURON forces YAML) is not used in MDMP — exportForces removed.
import {
  toolMinPoints, buildSidc,
  type ToolId, type UnitConfig, type OverlayEditorStore,
} from '@geo/store/overlayEditor'
import { PRESET_META } from '@geo/lib/overlay/presets'
import type { PresetId } from '@geo/lib/overlay/types'
import ShapeEditPanel from '@geo/components/overlay/ShapeEditPanel'
import GroupEditPanel from '@geo/components/overlay/GroupEditPanel'
// MDMP port: OverlayImportButton (AURON situation overlay list) removed — MDMP shows other layers as `referenceOverlays`.
import RotateCompass from '@geo/components/map/RotateCompass'
import { keepBearing } from '@geo/lib/map/mapBearing'

// ── Tool draw-behavior config ───────────────────────────────────────────────

// multi-point tools: each click adds a point, double-click finalizes
const IS_MULTI = new Set<ToolId>(['line', 'decorated_line', 'arrow', 'polygon', 'boundary', 'axis_arrow', 'attack_axis', 'movement_path', 'unit_link', 'preset:ea', 'preset:aa', 'preset:frl', 'preset:nfa', 'preset:pl', 'preset:feba', 'preset:route', 'preset:aoa', 'preset:avoap', 'preset:main_attack', 'preset:bp', 'preset:obstacle_zone', 'preset:move_block', 'preset:infil', 'preset:minefield', 'preset:remote_munition', 'preset:obstacle_group', 'preset:at_ditch', 'preset:wire'])
// MDMP port: closed multi-point shapes (finish by tapping the first point) and the finish-tap radius in px (finger-sized)
const CLOSED_MULTI = new Set<ToolId>(['polygon', 'preset:ea', 'preset:aa', 'preset:nfa', 'preset:minefield', 'preset:obstacle_zone'])
const TAP_FINISH_PX = 24   // MDMP: 펜 · 손가락 끝은 누르는 동안 미끄러진다 — 끝점 다시 누르기를 넉넉히 (교관 2026-10-30 「펜으로 안 그려져」)
// a mouse (fine pointer) usually means a keyboard too — only then are Enter / Esc mentioned
const HAS_KEYBOARD = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches
// N-th-click tools: finalizes automatically when point count reaches N
const FINALIZE_AT: Partial<Record<ToolId, number>> = {
  circle: 2, label: 1, unit: 2,
  'preset:obj': 2, 'preset:nai': 2, 'preset:tai': 2, 'preset:dp': 1, 'preset:decisive_point': 1,
  'preset:contain': 2, 'preset:fix': 2, 'preset:encirclement': 2, 'preset:destroy': 2,
  'preset:obstacle_lane': 2,
  'preset:fire_mark': 1, 'preset:combat_outpost': 1,
  'preset:checkpoint': 1, 'preset:strongpoint': 1,
  'preset:linear_target': 1, 'preset:rect_target': 1, 'preset:circular_target': 1, 'preset:trp': 1,
  'preset:op': 1,
  'preset:gop': 1, 'preset:cop': 1, 'preset:feba_pt': 1,
  'preset:mine': 1, 'preset:bridge': 1,
}

// MDMP port: how-to line over the map while a drawing tool is active (tablet users get no tooltip / shortcut help).
const PRIM_NAME: Partial<Record<ToolId, string>> = {
  line: '선', decorated_line: '장식선', arrow: '화살표', polygon: '다각형', circle: '원', label: '라벨', unit: '부대',
  boundary: '전투지경선', axis_arrow: '공격축선', attack_axis: '공격 전진축', movement_path: '기동경로', unit_link: '부대 연결선',
}
export function toolName(t: ToolId): string {
  if (t.startsWith('preset:')) return PRESET_META[t.slice(7) as PresetId]?.label ?? t.slice(7)
  return PRIM_NAME[t] ?? t
}
// MDMP (태블릿 · 교관 2026-10-30 「오브젝트들이 제대로 안 올라간다」): 한 번 누르면 바로 놓이는 도구 — 크기 · 방향은 놓은 뒤 손잡이로
export const isOneTap = (t: ToolId) => t === 'unit' || t === 'circle' || (FINALIZE_AT[t] === 2 && !IS_MULTI.has(t) && t !== 'preset:obstacle_lane')
export function drawHint(t: ToolId, have: number, oneTap = false): string {
  const nm = toolName(t)
  if (oneTap && isOneTap(t)) return `${nm} · 놓을 자리를 누르세요 (크기 · 방향은 놓은 뒤 손잡이로)`
  if (t === 'unit') return have ? `${nm} · 방향 쪽을 한 번 더 누르세요 (같은 자리 = 방향 없음)` : `${nm} · 놓을 자리를 누르세요 → 방향 쪽을 한 번 더 누릅니다`
  if (t === 'label') return `${nm} · 글자를 넣을 자리를 누르면 오른쪽에 입력란이 열립니다`
  if (t === 'circle') return have ? `${nm} · 반지름이 될 지점을 누르세요` : `${nm} · 중심을 누르고 → 반지름 지점을 누릅니다`
  if (t === 'unit_link') return `${nm} · 이을 부대 부호를 차례로 누르고 「완료」`
  if (IS_MULTI.has(t)) {
    const need = toolMinPoints(t)
    const end = CLOSED_MULTI.has(t) ? '첫 점을 다시 누르면 닫힙니다' : '마지막 점을 두 번 누르면 끝납니다'
    return have ? `${nm} · 점을 이어 찍고 ${end} · 또는 「완료」 (${have}점 · 최소 ${need}점)` : `${nm} · 지도를 눌러 점을 차례로 찍고 ${end} (최소 ${need}점)`
  }
  const n = FINALIZE_AT[t] ?? 1
  if (n >= 2) return have ? `${nm} · 크기·방향을 정할 지점을 한 번 더 누르세요` : `${nm} · 놓을 자리를 누르고 → 크기·방향 지점을 누릅니다`
  return `${nm} · 놓을 자리를 누르세요`
}

// ── Drag state ────────────────────────────────────────────────────────────

type DragState =
  // shape body move — carries every shape moving together (부대 그룹화). `shapeId` is the
  // grabbed anchor; `members` is the whole moving set (single drag = one member). All
  // members translate by the same screen delta from `startPx`.
  | { mode: 'shape';  shapeId: string; startLL: LonLat; startPx: { x: number; y: number };
      members: { id: string; startPoints: LonLat[] }[] }
  | { mode: 'vertex'; shapeId: string; startLL: LonLat; startPoints: LonLat[]; vertexIndex: number; startPx: { x: number; y: number } }
  | { mode: 'marker'; shapeId: string; markerId: string }
  | { mode: 'scale';  shapeId: string; startLL: LonLat; startPoints: LonLat[];
      scaleCentroidPx: { x: number; y: number };
      scaleStartPointsPx: { x: number; y: number }[];
      scaleStartDistPx: number }
  | { mode: 'rotate'; shapeId: string; startLL: LonLat; startPoints: LonLat[];
      rotateCentroidPx: { x: number; y: number };
      rotateCentroidLL: LonLat;
      rotateStartAngle: number }
  | { mode: 'width'; shapeId: string }

// ── Props ───────────────────────────────────────────────────────────────────

export interface OverlayEditorCanvasProps {
  scn: string
  overlayId: string
  situationId: string
  // 이 도면의 도형 저장소 — 호스트가 도면마다 하나 만들어(createOverlayEditorStore) 넘긴다.
  // 도면이 바뀌면 호스트가 새 저장소를 넘긴다(편집기 key 도 같이) — 이전 도면 상태를 물려받을 길이 없다.
  store: OverlayEditorStore
  // 신규(빈) 오버레이의 초기 카메라 지역 — 평창/인제. 미지정 = 평창(AO_BOUNDS).
  // 저장본을 열 땐 도형 범위로 다시 맞추므로, 이 값은 도형이 없는 새 오버레이에만 영향을 준다.
  area?: AreaId
  // 이 오버레이가 어떻게 생겼는지 — 저장할 때 함께 보내 목록 배지(업로드/직접 작도)의 근거가 된다.
  // 만든 시점에만 의미가 있다: 서버는 빈 값이면 기존 값을 지키므로 재저장이 출처를 지우지 않는다.
  source?: 'upload' | 'draw'
  // Restrict the rail/drawer to these tool ids (include 'select'). Undefined = 전체.
  toolFilter?: ToolId[]
  // Pre-seed the unit-placement side (e.g. 'red' for enemy in IPB). Undefined = leave as-is.
  defaultUnitSide?: 'blue' | 'red'
  // Suppress the "load failed" banner for overlays that legitimately may not exist yet.
  expectMissing?: boolean
  // 좌상단 '불러오기' 버튼 숨김 — 적 방책처럼 외부 도형을 들여올 일이 없는 화면(2026-08-11).
  hideImport?: boolean
  // Initial shapes to seed when the overlay does not exist yet (first visit, 404).
  // Ignored once a saved overlay loads — so user edits are never overwritten.
  seedShapes?: OverlayShape[]
  // 저장본이 **비어 있으면** 그것도 시드 대상으로 본다(적 방책 요청 2026-08-11).
  // 기본(false)은 종전대로 — 빈 저장본도 사용자가 비운 상태로 존중해 시드하지 않는다.
  // 적 방책은 화면을 열기만 해도 빈 오버레이가 저장돼 버려, 이게 없으면 산출물이 영영 안 뜬다.
  seedWhenEmpty?: boolean
  // Plan layers to seed alongside seedShapes (e.g. approved-graphics 종류별 레이어).
  // Absent = single default layer. Ignored once a saved overlay loads.
  seedLayers?: PlanLayer[]
  // Normalize a SAVED overlay's shapes+layers on load (e.g. approved-graphics 를 종류
  // 레이어로 재분류). Called only on the existing-overlay branch. Absent = load as-is.
  normalizeLoaded?: (shapes: OverlayShape[], layers: PlanLayer[] | undefined) => { shapes: OverlayShape[]; layers: PlanLayer[] }
  // Left side of the header toolbar (page passes back-link + id; embeds pass a title).
  // 헤더 툴바 없이 쓰는 모드(아군 방책 요청 2026-07-29): 툴바를 숨기고 '레이어'만 지도
  // 좌상단에 IPB 지도 도구 모양으로 띄우며, 저장 버튼 대신 작도 변경을 자동 저장한다.
  // undo/redo·복사/붙여넣기는 단축키(Cmd+Z / Cmd+Shift+Z / Cmd+C / Cmd+V)로 그대로 쓴다.
  // 기본 false = 종전 툴바(작전 투명도 편집기 등 이 편집기를 쓰는 나머지 화면).
  chromeless?: boolean
  // Extra controls injected into the header toolbar, before the action buttons.
  headerExtra?: ReactNode
  // Docked right-side panel (e.g. 편제 트리 배치). Rendered as a flex column beside the
  // map — reflows the map (deliberate). The page owns the content so components/ never
  // imports pages/ (EnemyOobPanel lives in pages/planning). Wired to the editor via the
  // drawing's store the host passes in (onPlace → setPendingOob/setTool, placed ← store.shapes).
  rightPanel?: ReactNode
  // MDMP: 편제 옆칸 (왼쪽 레일 「편제」 — 레이어 · 보관함과 같은 자리): the host's 전투편성 → 지도 배치 panel (screens/Overlay.jsx OobPanel)
  orbatPanel?: ReactNode
  // MDMP 가져오기 옆칸 (왼쪽 레일 「가져오기」): 내가 그린 방책도 → 이 방책도 (screens/Overlay.jsx ImportPanel)
  importPanel?: ReactNode
  // MDMP 학생 편집기 간소화 (교관 2026-10-29 「편집기 자체가 뭔가 이상한데 · 숲 바탕은 대체 뭐고」): 위 줄은 지명 · 격자만, 「도구」 「레이어」 토글 없음,
  // 레일은 선택 · 편제 · 레이어 · 그리기 도구 (그룹 · 부호 보관함 없음)
  simple?: boolean
  noAutoPane?: boolean   // MDMP 지도 칸 (3 · 4단계): 편제 옆칸이 저절로 열리지 않는다 (좁은 칸에서 지도를 덮는다)
  // Called once the MapLibre map finishes loading (style ready) — for adding extra layers.
  onMapReady?: (map: maplibregl.Map) => void
  // OPLAN 문서 지명(contents.gazetteer) — 있으면 툴바에 「OPLAN 지명」 ON/OFF 가 생긴다(지도 참조 레이어).
  oplanPlaces?: GazetteerEntry[]
  // Called when the map is torn down (component unmount).
  onMapRemove?: () => void
  // 표시만 옮기는 도형(id → 좌표) — 적 방책이 옮긴 추정 부대를 그 방책의 자리에 그린다
  // (운용자 요청 2026-09-16 "고스트 말고 그냥 위치를 옮겨라"). 저장본·스토어는 건드리지 않고
  // 그리기만 바꾸며, 옮긴 도형은 클릭·마퀴에서 빠진다(원래 자리는 비어 있고 옮긴 자리는
  // 방책의 상정이라 끌 수 없다). 부대 연결선은 옮긴 자리를 따라간다. undefined = 종전대로.
  displaceShapes?: ReadonlyMap<string, LonLat>
  // 표시에서만 뺄 도형 id(아방책 지도 레이어 패널 FP-038 W7) — 그리기·네이티브 레이어·클릭에서 빠지고 스토어·저장본은
  // 그대로다(자동저장·확정 서명에 안 걸린다). 도형의 hidden·레이어 visible 은 저장되므로 보기 전용 숨김엔 이걸 쓴다.
  hideShapeIds?: ReadonlySet<string>
  // 우상단 회전 조종기(RotateCompass). 기본 true — 다른 나침반과 한 화면에 겹치는 자리만 false.
  showCompass?: boolean
  // 회전 조종기 위치 보정(px) — 기본 자리(눈금자 띠 안쪽)에 더한다. 호스트가 우상단에 띄운 요소를 비킬 때.
  compassOffset?: { top?: number; right?: number }
  // 지도가 세로 배치(아군/적 방책 등 "확장 2회" 상태)로 페이지 전체 스크롤 흐름에 끼면,
  // 휠이 전부 지도 줌으로 먹혀 지도 바깥(아래 내용)으로 스크롤할 길이 없어진다(운용자 보고
  // 2026-10-01). 그 상태에서만 true 로 넘겨 휠 줌을 끈다 — 기본 false(종전 동작 유지).
  disableScrollZoom?: boolean
  // 저장이 성공했을 때(저장 단추·Cmd+S·자동 저장) — 실제로 보낸 판을 넘긴다. 저장 단추를 쓰는 모달이 그 판으로
  // '저장 안 한 편집분' 기준을 다시 잡는다(요청이 오가는 사이 그린 것은 기준에 들지 않는다).
  onSaved?: (saved: OverlayJSON) => void
  // ── MDMP port additions ──
  // 저장소 주입 — 있으면 AURON REST(/api/overlays/...) 대신 이걸로 불러오고 저장한다(불러오기·저장·미리보기 모두).
  persistence?: OverlayPersistence
  // 초기 카메라(시나리오 작전지역) — 도형이 없는 새 도면에만 적용(저장본은 도형 범위로 맞춘다). area(AreaId)보다 우선.
  camera?: OverlayCamera
  // 편집할 수 없는 참고 도형(다른 도/서식·시나리오 적 배치) — 편집 도형 아래 캔버스에 흐리게 그린다. 클릭·저장 대상 아님.
  referenceOverlays?: ReferenceOverlay[]
  // 툴바의 저장 단추를 감춘다(호스트가 자기 저장 단추를 쓸 때). Ctrl+S 도 끈다.
  hideSave?: boolean
  // 편집 도형이 바뀔 때마다(불러오기 이후)·저장 직후 — dirty = 불러온(또는 마지막 저장한) 판과 다름. 호스트의 '저장 안 한 변경' 표시용.
  onChange?: (json: OverlayJSON, dirty: boolean) => void
  // 호스트가 자기 단추로 저장을 시킬 때 — save() 는 툴바 저장과 같은 경로(persistence.save)를 탄다.
  controlRef?: { current: OverlayEditorControl | null }
  // 보기 전용 지도(읽기 전용 · 모든 레이어가 참고 레이어) — 레이어 패널의 '+ 레이어' 등 편집 단추를 감춘다.
  viewOnly?: boolean
  /** MDMP: the host shows its own drawing hint (펜 도구 toolbar) — no idle 「왼쪽 도구…」 line over the map */
  hostHint?: boolean
  noRefPanel?: boolean
}
export interface OverlayEditorControl {
  save(): Promise<void>
}

// MDMP port — injectable persistence (no AURON REST when provided).
export interface OverlayPersistence {
  load(): Promise<OverlayJSON | null>
  save(json: OverlayJSON): Promise<{ updated_at?: string } | void>
  saveSnapshot?(blob: Blob): Promise<void>
}
export interface OverlayCamera {
  center?: [number, number]
  zoom?: number
  bearing?: number
  bounds?: [[number, number], [number, number]]
}
export interface ReferenceOverlay {
  shapes: OverlayShape[]
  layers?: PlanLayer[]
  opacity?: number
}
// MDMP port: AURON derived reference data (/overlays/placenames*.geojson · hills · roads) is served by the AURON backend,
// which the MDMP server does not have — the 지명·도로 toggles and their layers are off until that data is provided.
const REF_DATA = false
// MDMP: with internet maps (map-config online) the 「지명」 toggle shows the VWorld WMTS Hybrid layer (place names + roads,
// transparent raster — mapConfig.hybridTileUrl) over the base map. There is no separate road-only source, so the 「도로」
// toggle stays hidden (REF_DATA) rather than switching the same tiles under another name.
const HYBRID_ID = 'ref-hybrid'
const BASE_LAYER_IDS = new Set(['no-tile-bg', 'osm-base', 'sat-base', 'hillshade', 'contour-lines', 'contour-labels', HYBRID_ID])
function setHybridVisibility(map: maplibregl.Map, on: boolean) {
  if (map.getLayer(HYBRID_ID)) map.setLayoutProperty(HYBRID_ID, 'visibility', on ? 'visible' : 'none')
}
// MDMP port: tablet layout — at this editor width or less the side panes (레이어 · 세부 속성 정보 · 도구 서랍 …)
// overlay the map as drawers (one open at a time) instead of squeezing it.
const NARROW_PX = 820

// ── 도면 캡처(작전명령서 PDF) ────────────────────────────────────────────────
// 지형 타일이 다 붙기를 기다리는 한도(ms). 넘으면 있는 그대로 찍는다 — 배경이 덜 붙어도
// 캡처가 통째로 없는 것보다 낫다.
const CAPTURE_IDLE_MS = 4000
// ── 축척(운용자 결정 2026-08-31) ────────────────────────────────────────────
// 종전엔 도형 외곽에 그때그때 맞춰(fitBounds) 찍어, 배율이 도면마다 임의값이었다 — 축척이라
// 부를 수 없는 수였다. 이제 **인쇄 폭을 고정하고 거기서 축척을 역산**한다.
//
//   명령서 본문 폭 640px @96dpi = 169.3mm  →  1:50,000 이면 지상 8,465m
//
// 즉 캡처 이미지의 가로가 정확히 그 지상 거리를 담도록 줌을 계산한다. doc_pdf 는 그림을
// 언제나 640px 폭으로 넣으므로(_IMG_W_PX), 인쇄물에서 축척이 그대로 성립한다. 한쪽 값을
// 고치면 다른 쪽도 고쳐야 한다.
const PRINT_WIDTH_MM = 169.3
// 축척 사다리 — 그 도면을 담는 가장 작은(= 가장 크게 보이는) 칸을 고른다. 모두 떨어지는
// 수라 '1:50,000' 으로 도면에 명기할 수 있다.
//
// 교리 축척(5k·10k·25k·50k·100k·250k)만 두면 칸 사이가 2~2.5배라, 도형이 한 칸을 조금만
// 넘겨도 다음 칸으로 밀려 화면의 절반도 못 채운다(실측 47%). 사이 칸을 넣어 촘촘하게 했다 —
// 여전히 떨어지는 수이고, 채움률이 79~95% 로 올라간다.
const SCALE_LADDER = [
  5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000,
  50000, 75000, 100000, 150000, 250000, 500000,
]
// 도형 외곽과 종이 가장자리 사이 여유. 가장자리 부대 부호·라벨은 점 좌표가 아니라 화면 px 로
// 그려져 기하 외곽 밖으로 삐져나오므로 약간의 숨통이 필요하다. 크게 잡으면 한 칸을 더 밀어
// 도면이 통째로 작아지므로 최소한만 둔다.
const CAPTURE_FIT_PAD = 1.02
// 세로 잘라내기 — 도형 외곽 위아래로 남길 여백(px)과, 결과가 납작해지지 않게 지킬 최소 높이
// (가로 대비). 선 하나짜리 도면이 종이에서 띠처럼 보이는 것을 막는다.
const CAPTURE_CROP_MARGIN_PX = 24
const CAPTURE_MIN_CROP_RATIO = 0.45
// 축척 막대가 노릴 길이(캡처 폭 대비) — 실제로는 1·2·5 계열 '깔끔한 수'로 내림한다.
const SCALE_BAR_TARGET = 0.22
// 캡처 저장 규격. 종전엔 캔버스 원본 크기(dpr 곱해 2400px 남짓)를 PNG 로 그대로 올려 한 장에
// 5MB 까지 나갔다 — 도면 몇 장이면 명령서 PDF 가 수십 MB 다(운용자 지적 2026-08-31).
// A4 본문 폭에 300dpi 로 얹어도 1600px 이면 남는다. 배경이 위성·지형 사진이라 JPEG 가
// 훨씬 작고, 그 위 선·글자는 품질 0.92 에서 눈에 띄는 손상이 없다.
const CAPTURE_MAX_W = 1600
const CAPTURE_MIME = 'image/jpeg'
const CAPTURE_QUALITY = 0.92

// 두 지점 사이 거리(m) — 축척 막대가 쓸 실제 길이. 화면 두 점을 되짚어(unproject) 재므로
// 줌·타일크기 공식에 기대지 않는다(MapLibre 는 512px 타일이라 흔한 256px 공식이 어긋난다).
function metersBetween(a: maplibregl.LngLat, b: maplibregl.LngLat): number {
  const R = 6371008.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat), dLon = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

// 1·2·5 계열에서 target 이하의 가장 큰 '깔끔한 수' — 축척 막대가 3.7km 대신 2km 를 쓰게.
function niceLength(target: number): number {
  const pow = 10 ** Math.floor(Math.log10(target))
  for (const m of [5, 2, 1]) if (pow * m <= target) return pow * m
  return pow
}

// 축척 막대 + 방위표 — 인쇄물만 보고도 거리를 가늠할 수 있어야 도면 구실을 한다
// (운용자 요청 2026-08-31). 합성이 끝난 캡처 캔버스에 출력 픽셀 기준으로 그린다.

function drawMapDecor(ctx: CanvasRenderingContext2D, map: maplibregl.Map, outW: number, outH: number, scale = 0): void {
  const cssW = map.getCanvas().clientWidth || outW
  const k = outW / cssW                       // CSS px → 출력 px
  const y = Math.round(outH / 2 / k)
  const mppCss = metersBetween(map.unproject([0, y]), map.unproject([100, y])) / 100
  if (!Number.isFinite(mppCss) || mppCss <= 0) return

  const pad = Math.round(14 * k)
  const font = (px: number, w = '600') => `${w} ${Math.round(px * k)}px system-ui, sans-serif`
  // 흰 바탕에 얹어 지형 위에서도 읽히게 한다(반투명은 인쇄에서 흐려진다).
  const plate = (x: number, yy: number, w: number, h: number) => {
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.strokeStyle = '#333'
    ctx.lineWidth = Math.max(1, Math.round(k))
    ctx.fillRect(x, yy, w, h)
    ctx.strokeRect(x, yy, w, h)
  }

  // ── 축척 막대(우하단) — 목표 길이를 깔끔한 수로 내린 뒤 그 길이만큼 그린다.
  const meters = niceLength(mppCss * cssW * SCALE_BAR_TARGET)
  const barW = Math.round((meters / mppCss) * k)
  const barH = Math.round(7 * k)
  const dist = meters >= 1000 ? `${+(meters / 1000).toFixed(meters % 1000 ? 1 : 0)} km` : `${meters} m`
  // 축척은 표준 단계에서 고른 값을 그대로 적는다 — 인쇄 폭이 고정이라 이 표기가 참이다.
  const label = scale ? `${dist}    1:${scale.toLocaleString('en-US')}` : dist
  // 글자가 막대보다 길 수 있다(1:250,000). 판을 둘 중 넓은 쪽에 맞춰 글자가 새지 않게 한다.
  ctx.font = font(11)
  const boxW = Math.max(barW, Math.ceil(ctx.measureText(label).width)) + pad * 2
  const boxH = barH + Math.round(30 * k)
  const bx = outW - boxW - pad, by = outH - boxH - pad
  plate(bx, by, boxW, boxH)
  // 흑백 교대 눈금 4칸 — 절반·4분의 1 을 눈으로 집을 수 있다. 판 가운데에 놓는다.
  const barX = bx + (boxW - barW) / 2
  const seg = barW / 4
  const sy = by + Math.round(9 * k)
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#fff' : '#111'
    ctx.fillRect(barX + seg * i, sy, seg, barH)
  }
  ctx.strokeStyle = '#111'
  ctx.lineWidth = Math.max(1, Math.round(k))
  ctx.strokeRect(barX, sy, barW, barH)
  ctx.fillStyle = '#111'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(label, bx + boxW / 2, sy + barH + Math.round(5 * k))

  // ── 방위표(우상단) — 지도가 돌아가 있으면(bearing) 같이 돌려 북을 가리키게.
  const r = Math.round(17 * k)
  const nBox = r * 2 + pad
  const nx = outW - nBox - pad, ny = pad
  plate(nx, ny, nBox, nBox + Math.round(12 * k))
  const cx = nx + nBox / 2, cy = ny + nBox / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((-map.getBearing() * Math.PI) / 180)
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r * 0.5, r * 0.6)
  ctx.lineTo(0, r * 0.22)
  ctx.lineTo(-r * 0.5, r * 0.6)
  ctx.closePath()
  ctx.fillStyle = '#111'
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#111'
  ctx.font = font(11, '700')
  ctx.fillText('N', cx, ny + nBox - Math.round(2 * k))
}

// ── Main component ─────────────────────────────────────────────────────────

// 보관함에 담을 때 붙는 열쇠·이름 — 레이어·그룹 옆칸의 ☆ 가 붙이는 것과 같아야 같은
// 항목으로 알아본다(다시 눌러 빼기). 한 그룹째면 그룹 id, 도형 하나면 그 도형 id 다.
const archiveSrc = (picked: OverlayShape[]): string | undefined => {
  const g = picked[0]?.group
  if (picked.length > 1 && g && picked.every(sh => sh.group === g)) return g
  return picked.length === 1 ? picked[0].id : undefined
}

const archiveName = (picked: OverlayShape[], all: OverlayShape[]): string => {
  if (picked.length === 1) return shapeRowName(picked[0])
  const g = archiveSrc(picked)
  if (g) return collectGroups(all).find(x => x.id === g)?.name ?? '그룹'
  return `오브젝트 ${picked.length}개`
}

export default function OverlayEditorCanvas({
  scn, overlayId, situationId, store, area, source, chromeless,
  toolFilter, defaultUnitSide, expectMissing, hideImport, seedShapes, seedLayers, seedWhenEmpty, normalizeLoaded,
  headerExtra, rightPanel, orbatPanel, importPanel, simple = false, noAutoPane = false, onMapReady, onMapRemove, oplanPlaces, displaceShapes, hideShapeIds, showCompass = true, compassOffset,
  disableScrollZoom, onSaved,
  persistence, camera, referenceOverlays, hideSave, onChange, controlRef, viewOnly, hostHint, noRefPanel,
}: OverlayEditorCanvasProps) {
  const qc = useQueryClient()
  // MDMP port: a map with nothing to draw — view only, or a select-only toolFilter (the 채점 화면 marks up with the host's
  // 교관 펜). It offers 선택 + 레이어 only: no 도구 menu / 그룹 / 보관함, and nothing is placed (보관함 · drop · paste).
  const canDraw = !viewOnly && (!toolFilter || toolFilter.some(t => t !== 'select'))
  const canDrawRef = useRef(canDraw)
  canDrawRef.current = canDraw
  const { aoBounds, region } = useRegionBounds()
  const { echelonOptions, branchOptions } = useUnitOptions()

  // 팔레트 병과 카드의 영문명 — 부호 명부(name_en)에서 붙인다. 합성 이름
  // ("A + B (mod1 41)")은 표기용이 아니라 제외. 실패해도 한글만 표기될 뿐.
  // 명부는 라이브러리 화면과 같은 캐시 키(useSymbolRoster) — 커스텀 부호 등록이
  // invalidate 하면 여기 팔레트·병과 select 도 다음 마운트에서 따라온다.
  const { symbols: symbolNames, customOptions } = useSymbolRoster()
  const branchOptionsEn = useMemo(() => {
    const byCode = new Map(symbolNames.map(s => [s.code, s.name_en]))
    return branchOptions.map(o => {
      const en = byCode.get(o.code)
      return en && !en.includes(' + ') ? { ...o, label_en: en } : o
    })
  }, [branchOptions, symbolNames])

  const mapContainerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  // 커서 좌표는 상단 툴바의 좌표 입력칸에 **직접** 적는다(목업 .coord-in.is-live).
  // 입력칸을 controlled 로 두면 mousemove 마다 setState 가 돌아 편집 중 끊긴다 — uncontrolled
  // 로 두고 ref 로 value 를 쓴다. 사람이 친 글자는 덮지 않는다(coordDirtyRef).
  const coordHudRef = useRef<HTMLInputElement>(null)
  const coordDirtyRef = useRef(false)

  // drag state for moving/editing shapes (ref = no re-render during drag)
  const dragRef = useRef<DragState | null>(null)
  // Live drag geometry, drawn on the canvas WITHOUT touching the React store.
  // Committing every mousemove to zustand re-renders the whole editor + inspector
  // and repaints the map (GPU-fill-bound in 3D), overrunning the frame budget on
  // 120Hz+ pointers → stutter (worst on a body drag that translates far each
  // frame). During a drag we only stash the newest patch here and triggerRepaint;
  // drawScene folds it onto the shape. The store is written once, on mouseUp, so
  // undo / save / native-layer all stay correct.
  const liveDragRef = useRef<Map<string, Partial<OverlayShape>> | null>(null)
  // Post-drag handoff back to the native layer. setDragExclude + setData are both
  // worker round-trips (see nativeLayer.setDragExclude), so between mouseUp and the
  // reload landing the native layer still holds the PRE-drag geometry. Releasing the
  // exclude right away therefore snapped the shape back to where it started for
  // ~0.4s before it popped to the drop position. While this holds shape ids we keep
  // them excluded AND keep drawing them on canvas, so the swap is invisible.
  // A Set so a group move keeps all its members excluded through the handoff.
  const settleRef = useRef<Set<string> | null>(null)
  // Bumped on every new drag / unmount so a superseded handoff can't release the
  // exclude that the *next* drag just installed.
  const settleGenRef = useRef(0)
  const wasDragPanEnabledRef = useRef(true)
  const activeVertexRef = useRef<number | null>(null)
  const mouseWasDragRef = useRef(false)
  // Tracks what onMouseDown last hit — prevents onClick from misreading context
  const lastMousedownModeRef = useRef<'none' | DragState['mode']>('none')
  // Pointer-event plumbing (mouse+touch+pen). The primary pointer of the active
  // gesture (extra touch fingers are ignored so a drag can't be corrupted); the
  // press-start client point (tap vs. drag disambiguation); and whether this
  // gesture grabbed a handle (→ we captured the pointer + muted map zoom/rotate).
  const activePointerIdRef = useRef<number | null>(null)
  const downPosRef = useRef<{ x: number; y: number } | null>(null)
  const gestureCapturedRef = useRef(false)
  // Unit tool, touch: after the position tap the heading is set by the *next*
  // gesture (tap OR press-drag to aim). True while that aim gesture is in flight —
  // its release must place the 2nd point even if the finger moved (a drag isn't a
  // "tap"), and the map stays frozen so the drag previews the arrow, not a pan.
  const unitAimRef = useRef(false)

  const {
    shapes, selectedId, selectedIds, tool, draft, unitConfig, history, future, clipboard,
    layers, activeLayerId, pendingOob,
    setTool, selectShape, toggleInSelection, setSelection, selectExact, groupSelected, ungroupSelected,
    setUnitConfig, setPendingOob,
    startDraft, appendDraftPoint, appendDraftUnit, finalizeDraft, cancelDraft,
    updateShape, updateShapes, removeShape, removeShapes, setShapes, setHydrated, hydrated,
    addLayer, renameLayer, removeLayer, setLayerVisible, setLayerOpacity, setActiveLayer, assignShapeLayer, assignShapesLayer,
    snapshotForUndo, undo, redo, copyShape, pasteShape, placeShapes,
  } = useStore(store)

  // Expose shapes/draft/unitConfig/layers to render loop without stale closures
  const stateRef = useRef({ shapes, selectedId, selectedIds, draft, unitConfig, layers })
  // 표시만 옮기는 도형(displaceShapes) — 렌더 루프·히트테스트가 ref 로 읽는다(콜백 재생성 없이).
  const displaceRef = useRef(displaceShapes)
  useEffect(() => { displaceRef.current = displaceShapes; mapRef.current?.triggerRepaint() }, [displaceShapes])
  const hideRef = useRef(hideShapeIds)
  useEffect(() => { hideRef.current = hideShapeIds; mapRef.current?.triggerRepaint() }, [hideShapeIds])
  // 숨긴 레이어의 도형은 클릭·호버 대상에서 제외(운용자 지시 2026-09-01) — 체크 꺼진
  // 레이어가 화면엔 없는데 클릭은 잡히는 혼선 방지. 마퀴 선택(finishMarquee)과 같은 규칙.
  // MDMP: 보기 전용 지도에서는 도형이 눌리지 않는다 (선택 테두리 · 호버 없음 — 지도 옮기기 · 확대만) — 사용자 2026-11-17 「지도 읽기 모드에서 레이어 선택 안되게」
  const viewOnlyRef = useRef(viewOnly)
  viewOnlyRef.current = viewOnly
  const hitTestableShapes = (forView = false) => {
    if (viewOnlyRef.current && !forView) return []
    const vis = new Set(stateRef.current.layers.filter(l => l.visible).map(l => l.id))
    const disp = displaceRef.current
    const hide = hideRef.current
    const visible = stateRef.current.shapes.filter(sh => !sh.hidden && (!sh.layer || vis.has(sh.layer)) && !disp?.has(sh.id) && !hide?.has(sh.id))
    // 부대 연결선은 좌표가 없다 — 앵커는 숨김 여부와 무관하게 전체 목록에서 푼다(멤버가 다른
    // 레이어에 있어도 잡힌다). 판정 대상은 여전히 보이는 것만.
    return resolveUnitLinks(visible, stateRef.current.shapes)
  }
  useEffect(() => { stateRef.current = { shapes, selectedId, selectedIds, draft, unitConfig, layers } }, [shapes, selectedId, selectedIds, draft, unitConfig, layers])
  useEffect(() => { if (selectedIds.length) lastPickedRef.current = selectedIds[0] }, [selectedIds])
  const toolRef = useRef(tool)
  useEffect(() => { toolRef.current = tool }, [tool])

  // Keep the latest map lifecycle callbacks in refs so the one-time map-setup
  // effect (deps: [mapCfg]) never re-runs when a parent passes new closures.
  const onMapReadyRef = useRef(onMapReady)
  const onMapRemoveRef = useRef(onMapRemove)
  useEffect(() => { onMapReadyRef.current = onMapReady }, [onMapReady])
  useEffect(() => { onMapRemoveRef.current = onMapRemove }, [onMapRemove])
  const onSavedRef = useRef(onSaved)
  useEffect(() => { onSavedRef.current = onSaved }, [onSaved])
  // 선택 지역(생성 시 결정) → 초기 카메라. one-time map-setup effect 에서 읽도록 ref 로.
  const areaRef = useRef(area)
  useEffect(() => { areaRef.current = area }, [area])
  // MDMP port — injected persistence / camera / reference overlays (refs: read by one-time effects and the render loop).
  const persistenceRef = useRef(persistence)
  persistenceRef.current = persistence
  const cameraRef = useRef(camera)
  cameraRef.current = camera
  const refOverlaysRef = useRef(referenceOverlays)
  useEffect(() => { refOverlaysRef.current = referenceOverlays; mapRef.current?.triggerRepaint() }, [referenceOverlays])
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  // MDMP: what leaves the editor (save button · host save · autosave · unmount flush · onChange) — the document
  // without its reference layers (lib/overlay/refLayers.ts: view-only, never saved).
  const docOf = (shs: OverlayShape[], lys: PlanLayer[]): OverlayJSON => {
    const d = stripRefs({ shapes: shs, layers: lys })
    return { overlay_id: overlayId, scn, shapes: d.shapes, layers: d.layers, ...(source ? { source } : {}) }
  }

  // Embeds may pre-seed the unit side (e.g. enemy=red in IPB) and restrict the
  // palette; if the persisted active tool isn't allowed, fall back to select.
  useEffect(() => {
    const st = store.getState()
    if (defaultUnitSide && st.unitConfig.side !== defaultUnitSide) {
      setUnitConfig({ ...st.unitConfig, side: defaultUnitSide })
    }
    if (toolFilter && !toolFilter.includes(st.tool)) setTool('select')
    // mount-only — the seed is an initial default, not a controlled value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // cursor position for rubber-band ghost line (updated on mousemove, no re-render)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  // current rotation angle during rotate drag — used by drawScene to render OBB
  const rotateThetaRef = useRef(0)
  // Box-select (marquee) rect in canvas px while dragging on empty space — 데스크톱(마우스)
  // 전용. Drawn on canvas, hit-tested on release. Touch keeps empty-space drag = 지도 팬.
  const marqueeRef = useRef<{ x0: number; y0: number; x1: number; y1: number; additive: boolean } | null>(null)

  // Trigger repaint AFTER stateRef is synced (avoids RAF race condition).
  // selectedIds: a multi-select change that leaves the anchor unchanged still moves
  // the highlight (부대 그룹화) — repaint on it too.
  useEffect(() => { mapRef.current?.triggerRepaint() }, [shapes, draft, selectedId, selectedIds])

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [mapReady, setMapReady] = useState(false)
  const [loadedMap, setLoadedMap] = useState<maplibregl.Map | null>(null)   // 'load' 뒤에만 — 회전 조종기 마운트용
  const [activeVertexIdx, setActiveVertexIdx] = useState<number | null>(null)
  const [activeMarkerIdx, setActiveMarkerIdx] = useState<number | null>(null)
  // Clear active marker when the selection changes (render-phase reset).
  const [prevSelectedId, setPrevSelectedId] = useState(selectedId)
  if (selectedId !== prevSelectedId) {
    setPrevSelectedId(selectedId)
    setActiveMarkerIdx(null)
  }
  const [sat3d, setSat3d] = useState(false)
  const [terrainLoading, setTerrainLoading] = useState(false)
  const [groupsOpen, setGroupsOpen] = useState(false)
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [objectsOpen, setObjectsOpen] = useState(false)
  const [orbatOpen, setOrbatOpen] = useState(false)   // MDMP: 편제 옆칸
  const simpleRef = useRef(simple); simpleRef.current = simple
  const orbatOpenRef = useRef(false)
  orbatOpenRef.current = orbatOpen
  const [importOpen, setImportOpen] = useState(false)   // MDMP: 가져오기 옆칸
  const [drawerKey, setDrawerKey] = useState<DrawerKey | null>(null)
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; shapeId: string } | null>(null)
  // 레일 포인트 단추가 곧바로 집을 도식 — 마지막으로 쓴 것(처음엔 목표).
  const lastPointToolRef = useRef<ToolId>('preset:obj')
  const pickTool = (id: ToolId) => {
    setTool(id); cancelDraft()
    if (POINT_TOOLS.has(id)) lastPointToolRef.current = id
  }
  // MDMP port: tablet layout — editor width ≤ NARROW_PX or taller than wide → panes become drawers over the map
  // (CSS .ov-narrow), at most one open at a time (left pane or right 세부 속성 칸). Taller than wide (세로 태블릿) also
  // puts the tool rail along the bottom and the panes up from it as sheets (CSS .ov-port). Sizes are layout px
  // (offsetWidth) — the app zooms the whole page to fit the tablet, and the zoomed (screen) width would say 'wide'.
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [narrow, setNarrow] = useState(false)
  const [portrait, setPortrait] = useState(false)
  const narrowRef = useRef(narrow)
  narrowRef.current = narrow
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const w = el.offsetWidth, h = el.offsetHeight
      // MDMP 지도 칸 (noAutoPane): 칸이 가로로 넓어져도 도구 줄은 아래 가로 — 세로 줄은 칸 높이에서 잘린다 (갤럭시 탭 S10+ 배율 1.1)
      if (w > 0) { setNarrow(noAutoPane || w <= NARROW_PX || h > w); setPortrait(noAutoPane || h > w) }
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])
  // 옆칸은 레일 옆 같은 자리에 겹쳐 뜬다 — 한 번에 하나만 연다(목업도 그렇다).
  const openPane = (which: DrawerKey | 'layers' | 'groups' | 'archive' | 'orbat' | 'import' | null) => {
    setObjectsOpen(which === 'layers')
    setGroupsOpen(which === 'groups')
    setArchiveOpen(which === 'archive')
    setOrbatOpen(which === 'orbat')
    setImportOpen(which === 'import')
    setDrawerKey(which === 'layers' || which === 'groups' || which === 'archive' || which === 'orbat' || which === 'import' ? null : which)
  }
  // MDMP: 편제 옆칸 opens by itself once the drawing is in (wide layout only — on a tablet a pane covers the map)
  const orbatAutoRef = useRef(false)
  useEffect(() => {
    if (!orbatPanel || !hydrated || orbatAutoRef.current) return
    orbatAutoRef.current = true
    if (!narrowRef.current && !noAutoPane) openPane('orbat')
  }, [orbatPanel, hydrated])
  const seenShapeIdsRef = useRef<Set<string> | null>(null)
  // MDMP: 방금 놓은 도형 — 놓자마자 선택돼도 왼쪽 패널 (도구 서랍 · 편제) 을 닫지 않는다 (교관 2026-10-30 「오브젝트 하나 넣을 때마다 패널이 닫히냐」)
  const justPlacedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!hydrated) { seenShapeIdsRef.current = null; return }
    const seen = seenShapeIdsRef.current
    if (!seen) { seenShapeIdsRef.current = new Set(shapes.map(s => s.id)); return }
    const fresh = shapes.filter(s => !seen.has(s.id))
    if (!fresh.length) return
    fresh.forEach(s => seen.add(s.id))
    justPlacedRef.current = new Set(fresh.filter(s => !isRefShape(s)).map(s => s.id))
    if (fresh.every(isRefShape)) return   // MDMP: reference layers loaded / toggled — not something the user drew
    if (narrowRef.current) return   // MDMP port: on a tablet the layer drawer would cover the map after every shape
    if (simple || orbatOpenRef.current) return   // MDMP 학생 편집기: 레이어 옆칸이 저절로 열리지 않는다 (편제 옆칸을 닫아 버린다)
    openPane('layers')
  }, [hydrated, shapes])
  // 마지막으로 고른 도형 — 오른쪽 단추 메뉴가 기댈 자리. 우클릭 한 번에 선택이 풀리는
  // 경로가 있어(빈 곳 우클릭) 선택만 보고는 메뉴를 열 수 없다.
  const lastPickedRef = useRef<string | null>(null)
  const [placeNames, setPlaceNames] = useState(false)  // 지형명 참조 레이어 (편집 중 위치 파악)
  // 지명 종류별 표시(IPB 범례와 같은 규칙) — '지명' 토글이 마스터, 이건 그 아래 필터. 기본 전부 켬.
  const [placeKinds, setPlaceKinds] = useState<Record<PlaceKind, boolean>>(
    () => Object.fromEntries(PLACE_KINDS.map((k) => [k, true])) as Record<PlaceKind, boolean>)
  const [placeKindsPop, setPlaceKindsPop] = useState<{ left: number; top: number } | null>(null)  // ▾ 펼침(화면 좌표)
  // MDMP port: 「지도 표시 ▾」 menu of the tablet bar (화면 좌표)
  const [mapMenu, setMapMenu] = useState<{ left: number; top: number } | null>(null)
  const [showRoads, setShowRoads] = useState(false)    // 도로명 참조 레이어 (roads{suffix}.geojson)
  const [oplanNames, setOplanNames] = useState(false)  // OPLAN 문서 지명 참조 레이어(격자 칸 면)
  // UTM km 격자선(플레이어와 같은 방안) — 도면 편집 시 좌표 읽기용. 기본 켬(2026-08-26 요청).
  const [showGrid, setShowGrid] = useState(true)
  const showGridRef = useRef(showGrid)
  useEffect(() => { showGridRef.current = showGrid; mapRef.current?.triggerRepaint() }, [showGrid])
  // 지명 토글 — 캡처가 잠시 껐다 되돌릴 때 읽는다. 캡처 클로저는 맵 생성 effect 안에서
  // 한 번 만들어지므로 상태를 직접 읽으면 마운트 시점 값에 붙들린다.
  const placeNamesRef = useRef(placeNames)
  const placeKindsRef = useRef(placeKinds)
  const oplanNamesRef = useRef(oplanNames)
  useEffect(() => { placeNamesRef.current = placeNames }, [placeNames])
  useEffect(() => { placeKindsRef.current = placeKinds }, [placeKinds])
  useEffect(() => { oplanNamesRef.current = oplanNames }, [oplanNames])
  // 좌표 검색 — 입력(MGRS·위경도) → 카메라 이동 + 십자 핀(캔버스). 새 검색·지우기로 교체.
  // 도구 패널 열림 — 툴바의 도구(목업 TOOL)가 여닫는다(목업 .mi#ov-tool-menu). 닫으면 지도가 그만큼 넓어진다.
  const [coordMode, setCoordMode] = useState<CoordMode>('mgrs')   // MGRS(숫자만) / 위경도 — 방안 문자는 화면 중심에서 자동
  const [coordError, setCoordError] = useState(false)
  // 핀 라벨은 입력 원문 — MGRS→경위도→MGRS 왕복에서 1m 가 어긋나(23999) 보기 싫다.
  const searchPinRef = useRef<{ p: LonLat; label: string } | null>(null)
  const gotoCoord = () => {
    const map = mapRef.current; if (!map) return
    const c = map.getCenter()
    const square = mgrsSquare(latLonToMgrs(c.lat, c.lng))
    // 입력칸이 정본 — 커서 좌표가 따라 적히는 칸이라 상태로 이중화하지 않는다.
    const typed = coordHudRef.current?.value ?? ''
    const p = parseCoordQuery(typed, coordMode, square)
    if (!p) { setCoordError(true); return }
    setCoordError(false)
    const q = typed.trim().toUpperCase().replace(/\s+/g, ' ')
    // 숫자만 친 MGRS 는 자동으로 붙인 방안 문자를 라벨에 보여준다(어느 방안으로 갔는지 확인용).
    searchPinRef.current = { p, label: coordMode === 'mgrs' && /^[\d ]+$/.test(q) ? `${square} ${q}` : q }
    map.flyTo({ center: p, zoom: Math.max(map.getZoom(), 13), duration: 600 })
  }
  const clearCoord = () => {
    if (coordHudRef.current) coordHudRef.current.value = ''
    coordDirtyRef.current = false
    setCoordError(false); searchPinRef.current = null; mapRef.current?.triggerRepaint()
  }
  // 부호 크기 고정(줌 연동 해제) — 정본은 모듈+localStorage(symbolFixedSize), 이 state 는
  // 버튼 표시용 미러. 렌더·hitTest 는 symbolZoomScale 이 모듈을 직접 읽으므로 토글 후
  // triggerRepaint 만 하면 된다.
  const [symFixed, setSymFixed] = useState(symbolFixedSize())
  const toggleSymFixed = () => {
    const next = !symFixed
    setSymbolFixedSize(next)
    setSymFixed(next)
    mapRef.current?.triggerRepaint()
  }
  // 다중선택(그룹핑) 모드 — 터치에서 부대를 꾹(롱프레스) 누르면 진입(터치엔 shift 가 없어
  // 이 경로가 유일). 모드 중엔 탭 = 담기/빼기(이동 안 함), 마우스는 빈 곳 박스 드래그도 됨.
  // 종료: 하단 바 ✕ · 빈 곳 탭 · 선택이 0개가 되면 자동. 데스크톱은 모드 없이
  // Shift+클릭(추가/제거)·Shift+드래그(박스)로 같은 결과를 낸다.
  const [groupingMode, setGroupingMode] = useState(false)
  const groupingModeRef = useRef(groupingMode)
  useEffect(() => { groupingModeRef.current = groupingMode }, [groupingMode])
  // 담았던 걸 다 빼서 0개가 되면 모드 자동 종료(모바일 갤러리 관례).
  useEffect(() => {
    if (groupingMode && selectedIds.length === 0) setGroupingMode(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupingMode, selectedIds.length])
  // 지역별 지명 파일 접미사(평창='' · 인제='_inje') — area 쿼리가 아닌 배포 region 기준(멀티리전 정본).
  const placeNameSuffix = (AREAS as Record<string, { overlaySuffix: string } | undefined>)[region]?.overlaySuffix ?? ''
  // 고지 범위 면 — OPLAN 지명 중 고지는 격자 칸 대신 이 면을 그린다(fromGazetteer.gazetteerToGeoJSON).
  const [hillPolys, setHillPolys] = useState<HillPoly[]>([])
  useEffect(() => { if (!REF_DATA) return; let alive = true; void loadHillPolys(placeNameSuffix).then((h) => { if (alive) setHillPolys(h) }); return () => { alive = false } }, [placeNameSuffix])
  const [placeKindCounts, setPlaceKindCounts] = useState<Record<string, number>>({})
  useEffect(() => { if (!REF_DATA) return; let alive = true; void loadPlaceKindCounts(placeNameSuffix).then((c) => { if (alive) setPlaceKindCounts(c) }); return () => { alive = false } }, [placeNameSuffix])

  // 숲·개활지 바탕(지형 분석 바탕지도, forestBaseLayers) — 툴바 '숲 바탕' 버튼. 기본 꺼짐, 새로고침에 안 남는다(도로·지명과 같다).
  // 숲 타일셋이 아예 없으면(미반입 배포) 아무것도 안 깔고 버튼을 도로 끈다(켜졌는데 아무 일 없음 상태를 안 남긴다).
  // 있으면 지역과 무관하게 켜진 채 — 자료 밖은 기존 배경이 비친다. 확인은 처음 켤 때 한 번.
  const [forestBase, setForestBase] = useState(false)
  const [forestTiles, setForestTiles] = useState<boolean | null>(null)   // null = 아직 확인 안 함
  useEffect(() => {
    if (!forestBase) return
    if (forestTiles === false) { setForestBase(false); return }   // 다시 눌러도 OFF
    if (forestTiles !== null) return
    let alive = true
    void hasForestBaseTiles().then((ok) => { if (alive) setForestTiles(ok) })
    return () => { alive = false }
  }, [forestBase, forestTiles])
  const forestOn = forestBase && forestTiles === true   // 실제로 깔림
  // 캡처가 잠시 껐다 되돌릴 때 읽는다(지명 ref 와 같은 이유).
  const forestOnRef = useRef(forestOn)
  useEffect(() => { forestOnRef.current = forestOn }, [forestOn])
  // 숲 바탕 캡처(captureImage forest, FP-051 W23)가 이미 확인된 타일 유무를 다시 묻지 않게.
  const forestTilesRef = useRef(forestTiles)
  useEffect(() => { forestTilesRef.current = forestTiles }, [forestTiles])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const apply = () => {
      // 타일셋 확인 전·없음이면 등록 없이 숨기기만 — 등록 전이면 아무 일 없음(끈 상태 = 종전 그대로).
      let done = true
      if (forestTiles) try { done = ensureForestBaseLayers(map) } catch { return false }   // 'Style is not done loading'
      setForestBaseVisibility(map, forestOn)
      return done
    }
    if (apply()) return
    // 도로와 같은 'styledata' 재시도 + 'sourcedata' — 회색 등고선은 공통 'contours' 소스가 로드돼야(타일 URL) 얹힌다.
    const retry = () => { if (apply()) { map.off('styledata', retry); map.off('sourcedata', retry) } }
    map.on('styledata', retry); map.on('sourcedata', retry)
    return () => { map.off('styledata', retry); map.off('sourcedata', retry) }
  }, [mapReady, forestTiles, forestOn])
  // 숲 바탕이 깔리는 순간 지명·도로를 켜고(직전 값 기억 — 숲 타일이 배경 타일 속 도로·지명을 덮는다), 걷히는 순간 그 값으로
  // 되돌린다. 전이 순간에만 작용한다 — 깔린 동안 툴바에서 손으로 끄고 켜는 건 그대로 듣는다.
  const showRoadsRef = useRef(showRoads)
  useEffect(() => { showRoadsRef.current = showRoads }, [showRoads])
  const forestPrevRef = useRef<{ placeNames: boolean; showRoads: boolean } | null>(null)
  useEffect(() => {
    if (forestOn) {
      forestPrevRef.current = { placeNames: placeNamesRef.current, showRoads: showRoadsRef.current }
      setPlaceNames(true); setShowRoads(true)
    } else if (forestPrevRef.current) {
      setPlaceNames(forestPrevRef.current.placeNames); setShowRoads(forestPrevRef.current.showRoads)
      forestPrevRef.current = null
    }
  }, [forestOn])

  // 지명 레이어 등록 + 지역 파일 반영. addSource 는 스타일 로드 후에만 가능(이 편집기는 map
  // 생성 직후 mapReady=true 라 로드 전일 수 있음 → isStyleLoaded 가드, 아니면 load 후 실행).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    // 고지 면(hillLayers)은 지명 레이어와 한 몸 — 면이 있는 고지는 지명 점을 숨기고 면으로 그린다(placeNameLayers 주석).
    if (!REF_DATA) return
    const apply = () => { ensurePlaceNameLayers(map, placeNameSuffix); setPlaceNameOverlaySource(map, placeNameSuffix); ensureHillLayers(map, placeNameSuffix); setHillOverlaySource(map, placeNameSuffix) }
    if (map.isStyleLoaded()) apply()
    else map.once('load', apply)
  }, [mapReady, placeNameSuffix])

  // 지명 표시/숨김 토글 + 종류 필터 (레이어가 있으면 즉시, 로드 전이면 load 후).
  // 고지 면 = 지명›고지(점 대신 면; 면 없는 고지만 점) — IPB 와 같은 규칙.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (!REF_DATA) return
    const apply = () => {
      setPlaceNameVisibility(map, placeNames); setHillVisibility(map, placeNames && placeKinds.peak)
      setPlaceNameKinds(map, PLACE_KINDS.filter((k) => placeKinds[k]))
    }
    // 레이어가 이미 있으면 바로 — 다른 소스가 타일을 받는 중이면 isStyleLoaded 가 false 인데 'load' 는 다시 안 온다
    // (숲 바탕이 새 소스를 얹는 바로 그 순간 지명을 켠다).
    if (map.isStyleLoaded() || map.getLayer('placename-major')) apply()
    else map.once('load', apply)
  }, [placeNames, placeKinds, mapReady, placeNameSuffix])
  // ▾ 펼침 — 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!placeKindsPop) return
    const close = (e: PointerEvent) => { if (!(e.target as Element).closest?.('[data-place-kinds]')) setPlaceKindsPop(null) }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [placeKindsPop])
  useEffect(() => {
    if (!mapMenu) return
    const close = (e: PointerEvent) => { if (!(e.target as Element).closest?.('[data-map-menu]')) setMapMenu(null) }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [mapMenu])
  useEffect(() => { if (!narrow && !chromeless) setMapMenu(null) }, [narrow, chromeless])

  // 도로명 참조 레이어 — 등록·지역 전환·토글 한 벌. 데이터가 늦게 오는 레이어는 'load' 를
  // 놓칠 수 있어 OPLAN 지명과 같은 'styledata' 재시도 패턴을 쓴다(위 실측 주석 참조).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (!REF_DATA) return
    const apply = () => {
      try { ensureRoadLayers(map, placeNameSuffix) } catch { return false }   // 'Style is not done loading'
      setRoadOverlaySource(map, placeNameSuffix)
      setRoadVisibility(map, showRoads)
      return true
    }
    if (apply()) return
    const retry = () => { if (apply()) map.off('styledata', retry) }
    map.on('styledata', retry)
    return () => { map.off('styledata', retry) }
  }, [mapReady, placeNameSuffix, showRoads])

  // OPLAN 문서 지명 레이어 — 등록·데이터·토글 한 벌. 스타일 로드 전이면 'styledata' 마다
  // 재시도: 'load' 는 이미 지나갔을 수 있고 'idle' 은 타일이 흐르는 동안(수십 초) 안 와서
  // 등록이 영영 밀렸다(실측 2026-08-31 — 격자 위도 예외와 별개의 「OPLAN 지명」 미표시 원인).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !oplanPlaces) return
    const apply = () => {
      try { ensureOplanPlaceLayers(map) } catch { return false }   // 'Style is not done loading'
      setOplanPlaceData(map, oplanPlaces, hillPolys)
      setOplanPlaceVisibility(map, oplanNames)
      return true
    }
    if (apply()) return
    const retry = () => { if (apply()) map.off('styledata', retry) }
    map.on('styledata', retry)
    return () => { map.off('styledata', retry) }
  }, [mapReady, oplanPlaces, oplanNames, hillPolys])

  // Native-sync is split into geometry/membership vs. opacity so that dragging the
  // per-layer opacity slider is a cheap paint update, not a full GeoJSON re-tile.
  // Signature keyed only on what changes the FEATURES (shape edits + layer
  // visibility/membership), excluding opacity — see the opacity effect below.
  const nativeGeomSig = useMemo(
    () => layers.map(l => `${l.id}:${l.visible ? 1 : 0}`).join('|'),
    [layers],
  )
  const layerOpacitySig = useMemo(
    () => layers.map(l => `${l.id}:${l.opacity}`).join('|'),
    [layers],
  )

  // Push drape-eligible shapes into MapLibre native fill/line layers — keeps
  // overlay geometry consistent with the player surface (renderOverlay above
  // skips them on canvas). Draft (rubber-band) stays canvas-only.
  useEffect(() => {
    const map = mapRef.current
    // Skip during any active drag — the dragged shape is excluded from the native
    // layer (setDragExclude) and drawn on canvas instead, while the other shapes
    // don't change, so a 60Hz full GeoJSON rebuild (+ DEM resample in 3D) is pure
    // waste. The native layer syncs once on mouseUp.
    // Same for the post-drag handoff: mouseUp already pushed the drop geometry and
    // is awaiting it, so re-pushing here would only add a second worker round-trip
    // and delay the release. The handoff re-syncs itself if shapes moved on again.
    if (!map || dragRef.current || settleRef.current) return
    // Pass `layers` so opacity paint is (re)applied on any rebuild; the signature
    // deps ensure this effect does NOT re-run on opacity-only changes.
    const nat = nativeVisibleShapes(shapes, layers)
    setNativeOverlayData(map, { overlay_id: overlayId, shapes: hideShapeIds?.size ? nat.filter(sh => !hideShapeIds.has(sh.id)) : nat }, layers)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapes, nativeGeomSig, overlayId, mapReady, hideShapeIds])

  // Layer opacity → paint expression only (no geometry rebuild). Runs on opacity
  // ticks; the canvas dims live via the render this triggers (drawScene reads
  // layer opacity from stateRef through visibleGroups).
  useEffect(() => {
    const map = mapRef.current
    if (!map || dragRef.current) return
    applyLayerOpacity(map, layers)
    map.triggerRepaint()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerOpacitySig, mapReady])

  // ── Data loading ─────────────────────────────────────────────────────────

  const { data: mapCfg } = useQuery<MdmpMapConfig>({
    queryKey: ['map-config'],
    // MDMP port: our /api/map-config (same field names as AURON), shared with GeoMapView (lib/maplibre/mapConfig).
    // No tile server (local:false + proxy paths) → noTiles: plain background + UTM grid, no raster/DEM sources.
    queryFn: () => loadMapConfig(),
    staleTime: 5 * 60 * 1000,
  })
  const noTiles = !!mapCfg?.noTiles
  const tileFail = useTileFail() // 설정은 됐는데 실제로 못 불러옴 (Q-13)
  const hybridUrl = hybridTileUrl(mapCfg)
  // MDMP: 지명 = VWorld Hybrid raster with internet maps (registered on first need, right above the base layers so the
  // drawing stays on top). Same 'styledata' retry as the road layer below.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !hybridUrl) return
    const apply = () => {
      try {
        if (!map.getSource(HYBRID_ID)) map.addSource(HYBRID_ID, { type: 'raster', tiles: [hybridUrl], tileSize: 256, maxzoom: 19 })
        if (!map.getLayer(HYBRID_ID)) {
          const before = map.getStyle().layers.find((l) => !BASE_LAYER_IDS.has(l.id))?.id
          map.addLayer({ id: HYBRID_ID, type: 'raster', source: HYBRID_ID, layout: { visibility: 'none' } }, before)
        }
      } catch { return false }   // 'Style is not done loading'
      setHybridVisibility(map, placeNames)
      return true
    }
    if (apply()) return
    const retry = () => { if (apply()) map.off('styledata', retry) }
    map.on('styledata', retry)
    return () => { map.off('styledata', retry) }
  }, [mapReady, hybridUrl, placeNames])

  const { data: existingOverlay, isError: overlayLoadError, error: overlayLoadErr, isFetching: overlayFetching } = useQuery<OverlayJSON>({
    queryKey: ['overlay', situationId, scn, overlayId],
    queryFn: persistence
      ? async () => {
          // MDMP port: injected loader — null = 저장본 없음(AURON 의 404 와 같은 분기).
          const j = await persistenceRef.current!.load()
          if (!j) { const e: ApiError = new Error('not found'); e.status = 404; throw e }
          return { ...j, shapes: j.shapes ?? [], layers: j.layers }
        }
      : () => api(`/api/overlays/${situationId}/${scn}/${overlayId}`),
    enabled: !!persistence || (!!situationId && !!scn && !!overlayId),
    retry: false,
    // 마운트마다 서버에서 새로 받는다 — 종전 staleTime: Infinity 는 단일 작성자 전제였고,
    // 도면 단일화(공유 오버레이) 후엔 모달 재열람이 캐시(낡은 판)로 하이드레이션돼
    // 자동저장이 남의 저장을 통째로 덮었다(2026-09-02 실측 2회). 마운트 중 재조회는
    // shapesLoaded 가드가 스토어를 보호한다(아래 하이드레이션 effect).
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  })

  const shapesLoaded = useRef(false)
  const didFitContentRef = useRef(false)
  // 낙관적 잠금 base — 이 화면이 읽은 시점의 서버 updated_at. 저장(PUT)에 동봉해
  // 그 사이 다른 화면이 저장했으면 409 를 받는다(성공 시 응답 값으로 전진).
  const baseUpdatedAtRef = useRef<string | null>(null)
  // 자동 저장의 기준 판 — 이 편집기가 불러오거나(저장본·시드) 마지막으로 저장한 shapes·layers(autoSaveDecision).
  // null = 아직 이 편집기가 불러오지 않았다(저장소의 hydrated 는 보지 않는다).
  const saveBaseRef = useRef<DrawingState | null>(null)
  const takeSaveBase = () => {
    const st = store.getState()
    saveBaseRef.current = { shapes: st.shapes, layers: st.layers }
  }
  useEffect(() => {
    setShapes([])
    setHydrated(false)   // 로드 전 = 부모의 flush 가 저장본을 빈 배열로 덮으면 안 되는 구간
    shapesLoaded.current = false
    baseUpdatedAtRef.current = null
    saveBaseRef.current = null
    didFitContentRef.current = false   // 다른 오버레이로 전환 시 도형-맞춤을 다시 허용
    // 내려갈 때 저장소를 비우지 않는다 — 저장소는 이 도면 것이라 다음 편집기가 물려받을 일이 없다(호스트가 도면마다
    // 새로 만든다). 같은 저장소로 제자리에서 도면이 바뀌는 곳(임무분석 부록 도면)은 위 첫머리에서 비운다.
    // situationId 포함 — 오버레이의 신원은 (situationId, scn, overlayId) 셋이다(queryKey·PUT URL 과
    // 동일). 빠져 있으면 작전을 제자리에서 바꿔도 리셋이 안 돌아 shapesLoaded 가 true 로 남고,
    // 새 작전의 fetch 가 버려진 채 이전 작전의 도형이 새 작전 URL 로 autosave 된다.
  }, [situationId, scn, overlayId, setShapes, setHydrated])
  useEffect(() => {
    if (shapesLoaded.current) return
    // 재조회(refetchOnMount) 진행 중에는 캐시본으로 하이드레이션하지 않는다 — 캐시가
    // 낡았으면(다른 화면이 그 사이 저장) 신선본이 오기 전 잠그는 순간 유실 사고가 된다.
    if (overlayFetching) return
    // 재조회가 404 면 캐시본을 버린다 — TanStack 은 재조회가 실패해도 마지막 data 를 들고 있어
    // existingOverlay 가 참으로 남는다. IPB 재확정이 서버 도면(enemy_coa_base)을 지운 직후 확정
    // 버튼이 곧장 적방책으로 넘어오면 gcTime(5분) 안이라 옛 도면이 그대로 하이드레이션됐고, 첫
    // 편집 PUT 이 지운 도면을 옛 내용으로 되살렸다(운용자 보고 2026-09-11 "재확정해도 안 바뀐다").
    // 404 는 "행이 없다"는 확정 답이라 캐시보다 우선한다.
    const gone404 = overlayLoadError && (overlayLoadErr as ApiError | null)?.status === 404
    if (existingOverlay && !gone404) {
      // 저장본 있음 — 그대로 로드(빈 오버레이여도 사용자 상태를 존중, seed 안 함).
      // normalizeLoaded 가 있으면 로드본을 정규화(예: 미분류 approved_graphics 를 종류 레이어로).
      const norm = normalizeLoaded
        ? normalizeLoaded(existingOverlay.shapes, existingOverlay.layers)
        : { shapes: existingOverlay.shapes, layers: existingOverlay.layers }
      const empty = !norm.shapes.length
      if (empty && seedWhenEmpty && seedShapes && seedShapes.length) setShapes(seedShapes, seedLayers)
      else setShapes(norm.shapes, norm.layers)
      takeSaveBase()   // 불러온 판(빈 저장본에 깐 시드 포함)이 기준 — 불러오기는 저장으로 이어지지 않는다
      shapesLoaded.current = true
      baseUpdatedAtRef.current = existingOverlay.updated_at ?? null
      setHydrated(true)
    } else if (overlayLoadError) {
      // 저장본 없음(404) — seedShapes(예: OPORD 초기값)로 시작. 첫 저장 후엔 위 분기로 로드.
      // 서버 판이 없으니 낙관적 잠금 base 도 없다 — 409 뒤 다시 불러와 404 면(그 사이 지워짐) 옛 시각을 버려야
      // 첫 저장이 새로 만든다(시각을 실으면 서버가 '행 없음'으로 다시 409).
      baseUpdatedAtRef.current = null
      // 시드 재료는 비동기라 404 가 먼저 올 수 있다. 그때 잠그면(shapesLoaded) 늦게 온 시드가
      // 영영 안 심긴다 — 종전엔 부모가 key 에 seedReady 를 넣어 지도를 통째로 재마운트해
      // 우회했고, 그래서 진입할 때 지도가 두 번 깜빡였다. 시드가 실제로 있을 때만 잠근다.
      if (seedShapes && seedShapes.length) {
        // 늦게 온 시드는 빈 판일 때만 심는다 — 기다리는 사이 그린 도형을 덮지 않는다.
        // 심은 판을 자동 저장의 기준으로 다시 잡는다 — 404 가 시드보다 먼저 와서 빈 판이 기준이 된 뒤 뒤늦은
        // 시드가 '편집'으로 잡혀 900ms 뒤 저장되던 회귀(52efb059)를 막는다. 그러면 운용자가 손대지 않은
        // 시드가 저장본이 되어 IPB 를 바꿔도 도면이 안 따라온다.
        // 시드는 운용자 편집 뒤에만 저장본이 된다 — 안 건드리면 방문마다 현재 IPB 로 다시 심긴다.
        if (!store.getState().shapes.length) {
          setShapes(seedShapes, seedLayers)
          takeSaveBase()
        }
        shapesLoaded.current = true
      }
      // 시드가 아직 없어도 편집은 열어 둔다(빈 판이 기준). 늦게 도착하면 이 효과가 다시 돌아 심는다 —
      // 단 그 사이 운용자가 그린 게 있으면 덮지 않는다(위 store 확인).
      if (saveBaseRef.current === null) takeSaveBase()
      setHydrated(true)
    }
  }, [existingOverlay, overlayLoadError, overlayLoadErr, overlayFetching, seedShapes, seedLayers, normalizeLoaded, setShapes, setHydrated, store])

  // 저장본을 열 때(또는 seedShapes 로 씨딩할 때) 도형 범위로 카메라를 맞춘다 — 목록에서 여는
  // 경로엔 area 쿼리가 없고 작전 region 이 평창으로 잘못 잡혀 있어도, 인제에 있는 도형이 화면
  // 밖으로 나가지 않게 한다. 도형이 아예 없는 빈 신규 오버레이만 선택 지역 카메라를 유지한다.
  useEffect(() => {
    if (didFitContentRef.current) return
    const map = mapRef.current
    // 404 면 캐시본이 남아 있어도 시드 기준(위 하이드레이션과 같은 규칙).
    const gone404 = overlayLoadError && (overlayLoadErr as ApiError | null)?.status === 404
    const fitShapes = (existingOverlay && !gone404) ? existingOverlay.shapes : (overlayLoadError ? seedShapes : undefined)
    if (!mapReady || !map || !fitShapes || fitShapes.length === 0) return
    const pts: LonLat[] = fitShapes.flatMap(s => s.points ?? [])
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
    for (const [lng, lat] of pts) {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
      if (lng < minLng) minLng = lng
      if (lat < minLat) minLat = lat
      if (lng > maxLng) maxLng = lng
      if (lat > maxLat) maxLat = lat
    }
    if (minLng <= maxLng && minLat <= maxLat) {
      map.fitBounds([[minLng, minLat], [maxLng, maxLat]], { padding: 60, maxZoom: 15, animate: false, ...keepBearing(map) })
    }
    didFitContentRef.current = true
  }, [mapReady, existingOverlay, overlayLoadError, overlayLoadErr, seedShapes])

  // ── Save ─────────────────────────────────────────────────────────────────

  const saveMut = useMutation({
    // base_updated_at 은 전송 시점에 ref 에서 읽는다 — 이 화면이 읽은(또는 마지막으로
    // 저장한) 서버 판이 그 사이 다른 화면에 덮였으면 서버가 409 로 거부한다(낙관적 잠금).
    mutationFn: (payload: OverlayJSON) =>
      persistenceRef.current
        ? Promise.resolve(persistenceRef.current.save(payload)).then((r): { status: string; updated_at?: string } => ({ status: 'ok', updated_at: (r as { updated_at?: string } | undefined)?.updated_at }))
        : apiJson<{ status: string; updated_at?: string }>(`/api/overlays/${situationId}/${scn}/${overlayId}`, {
            method: 'PUT',
            body: { ...payload, situation_id: situationId, base_updated_at: baseUpdatedAtRef.current ?? undefined },
          }),
    onSuccess: (res, payload) => {
      if (res?.updated_at) baseUpdatedAtRef.current = res.updated_at
      // 보낸 판이 새 기준 — 같은 판을 다시 저장하지 않는다. 보내는 사이 또 고쳤으면 그 변경은 이미 따로 예약돼 있다.
      if (payload.layers) saveBaseRef.current = { shapes: payload.shapes, layers: payload.layers }
      // Invalidate both the list and the overlay itself so that re-entering
      // the editor (component remount) fetches fresh data from the server.
      // Safe to invalidate the overlay query here: shapesLoaded.current is true
      // while the component is mounted, so the refetch won't overwrite the store.
      qc.invalidateQueries({ queryKey: ['situation-overlays', situationId] })
      qc.invalidateQueries({ queryKey: ['overlay', situationId, scn, overlayId] })
      setSaveStatus('saved')
      setTimeout(() => setSaveStatus('idle'), 2000)
      { const st = store.getState(); onChangeRef.current?.(docOf(st.shapes, st.layers), autoSaveDecision(saveBaseRef.current, { shapes: st.shapes, layers: st.layers }) === 'save') }
      void captureThumb()
      onSavedRef.current?.(payload)
    },
    onError: (err) => {
      if ((err as ApiError).status === 409) {
        // 충돌 — 낡은 판으로 덮지 않는다. 서버 최신본으로 다시 하이드레이션하고,
        // 이 화면에서 아직 저장 안 된 그리기는 유실됨을 정직하게 알린다.
        // 그 사이 도면이 지워졌어도(행 없음) 409 다 — 다시 불러오면 404 라 시드로 시작한다. 그래서 판을 비운다:
        // 남겨 두면 시드가 '빈 판일 때만' 규칙에 걸려 안 깔리고, 화면의 옛 도형이 다음 저장으로 되살아난다.
        void tell('다른 화면이 이 도면을 먼저 저장했습니다\n최신 저장본을 다시 불러옵니다. 방금 그린 내용은 다시 그려주세요.')
        shapesLoaded.current = false
        saveBaseRef.current = null   // 다시 불러온 판이 새 기준이 된다
        pendingSaveRef.current = null
        setShapes([])
        setHydrated(false)
        qc.invalidateQueries({ queryKey: ['overlay', situationId, scn, overlayId] })
        setSaveStatus('idle')
        return
      }
      setSaveStatus('error')
    },
  })

  // 도면 미리보기 캡처 — 저장 뒤 지금 화면을 떠서 올린다. 종전엔 OPLAN 부록 저장 경로만
  // 캡처를 올려서, 편집기에서 만든 오버레이는 목록 썸네일이 늘 비어 있었다(운용자 보고
  // 2026-09-01). 자동 저장은 편집 중 900ms 마다 도는 만큼 매번 찍으면 PNG 인코딩·업로드가
  // 편집을 방해하므로 10초에 한 번으로 묶고, 화면을 떠날 때 마지막으로 한 번 더 찍는다.
  const thumbAtRef = useRef(0)
  const thumbDirtyRef = useRef(false)
  const captureThumb = useCallback(async (force = false) => {
    const cap = store.getState().captureImage
    if (!cap) return
    // MDMP port: with injected persistence, the thumbnail goes to persistence.saveSnapshot (or nowhere).
    if (persistenceRef.current && !persistenceRef.current.saveSnapshot) return
    const now = performance.now()
    if (!force && now - thumbAtRef.current < 10_000) { thumbDirtyRef.current = true; return }
    thumbAtRef.current = now
    thumbDirtyRef.current = false
    try {
      const png = await cap({ fit: false })
      if (!png) return
      if (persistenceRef.current?.saveSnapshot) await persistenceRef.current.saveSnapshot(png)
      else await fetch(`/api/overlays/${situationId}/${scn}/${overlayId}/snapshot`, {
        method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png,
      })
    } catch { /* 미리보기는 부수적 — 실패해도 저장 결과에 영향을 주지 않는다 */ }
  }, [situationId, scn, overlayId, store])

  // 언마운트 — 제한에 걸려 건너뛴 마지막 변경이 있으면 그때 한 장 남긴다.
  useEffect(() => () => { if (thumbDirtyRef.current) void captureThumb(true) }, [captureThumb])

  // 그룹 불투명도 — 그룹은 도형의 `group` 필드 하나로만 표현되므로 흐림값도 식구 전원의
  // style.opacity 에 심는다(저장본에 그대로 실린다). 레이어 불투명도와는 렌더에서 곱해진다.
  const setShapeOpacity = (ids: string[], opacity: number) => {
    if (!ids.length) return
    snapshotForUndo()
    const byId = new Map(shapes.map(sh => [sh.id, sh]))
    updateShapes(ids.map(id => ({
      id,
      patch: { style: { ...(byId.get(id)?.style ?? {}), opacity } },
    })))
  }

  // 그룹 이름 — 그룹은 도형의 `group` 필드 하나로만 표현되므로 이름도 식구 전원의
  // group_name 에 심는다(불투명도와 같은 규칙). 빈 이름은 지워 '그룹 N' 으로 되돌린다.
  const dropIntoGroup = (groupId: string, ids: string[]) => {
    const st = store.getState()
    const anchor = st.shapes.find(sh => sh.group === groupId)
    if (!anchor) return
    const byId = new Map(st.shapes.map(sh => [sh.id, sh]))
    const moving = ids.filter(id => byId.get(id) && byId.get(id)!.group !== groupId)
    if (!moving.length) return
    snapshotForUndo()
    updateShapes(moving.map(id => ({ id, patch: { group: groupId, layer: anchor.layer } })))
  }

  const dropOutOfGroup = (layerId: string, ids: string[]) => {
    const st = store.getState()
    const byId = new Map(st.shapes.map(sh => [sh.id, sh]))
    const moving = ids.filter(id => {
      const sh = byId.get(id)
      return !!sh && (!!sh.group || (sh.layer ?? DEFAULT_LAYER_ID) !== layerId)
    })
    if (!moving.length) return
    snapshotForUndo()
    updateShapes(moving.map(id => ({ id, patch: { group: undefined, layer: layerId } })))
  }

  const keepIds = (ids: string[]) => {
    const picked = shapes.filter(sh => ids.includes(sh.id))
    if (picked.length) keepShape(picked, archiveName(picked, shapes), archiveSrc(picked))
  }

  const renameGroup = (ids: string[], name: string) => {
    if (!ids.length) return
    const next = name.trim()
    snapshotForUndo()
    updateShapes(ids.map(id => ({ id, patch: { group_name: next || undefined } })))
  }

  // MDMP port: report edits to the host (after hydration).
  useEffect(() => {
    if (!hydrated) return
    onChangeRef.current?.(docOf(shapes, layers), autoSaveDecision(saveBaseRef.current, { shapes, layers }) === 'save')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, shapes, layers])

  const handleSave = () => {
    setSaveStatus('saving')
    saveMut.mutate(docOf(shapes, layers))
  }

  // Ctrl/Cmd+S — 손에 익은 저장(운용자 요청 2026-09-03). 브라우저의 '페이지 저장' 대화상자를
  // 막고 도면을 올린다. 큰 키 핸들러(도구 단축키)에 끼우지 않고 따로 두는 이유는, 그쪽은
  // 지도 위 입력만 다루는데 저장은 캔버스 밖(툴바·패널)에 포커스가 있어도 들어야 해서다.
  // 최신 handleSave 를 ref 로 집어 구독은 한 번만 한다 — 매 렌더 재구독은 낭비다.
  // MDMP port: imperative save for the host's own button.
  useEffect(() => {
    if (!controlRef) return
    controlRef.current = {
      save: async () => {
        const st = store.getState()
        setSaveStatus('saving')
        await saveMut.mutateAsync(docOf(st.shapes, st.layers))
      },
    }
    return () => { controlRef.current = null }
  })

  const hideSaveRef = useRef(hideSave)
  hideSaveRef.current = hideSave
  const saveRef = useRef(handleSave)
  saveRef.current = handleSave
  const savePendingRef = useRef(false)
  savePendingRef.current = saveMut.isPending
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 's') return
      e.preventDefault()
      if (hideSaveRef.current) return   // MDMP port: the host owns saving
      if (savePendingRef.current) return   // 저장 중 연타 → 중복 PUT(낙관적 잠금 409) 방지
      saveRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 자동 저장(chromeless) — 저장 버튼이 없으므로 작도 변경을 디바운스 저장한다.
  // 이 편집기가 불러오거나 마지막으로 저장한 판(saveBaseRef)과 다를 때만 저장한다(autoSaveDecision) —
  // 로드 전 빈 배열이 저장본을 덮어쓰는 사고, 편집도 없이 로드본을 그대로 되쓰는 낭비, 시드 도형을
  // 운용자 의사와 무관하게 저장본으로 굳히는 쓰기를 모두 막는다.
  const autoSaveRef = useRef<number | null>(null)
  // 디바운스 대기 중인 변경 — 언마운트(오버레이 전환·상위 재마운트) 때 이걸 즉시 밀어 넣는다.
  // 종전엔 타이머만 지우고 끝나 900ms 안에 화면이 바뀌면 **그린 게 통째로 유실**됐다
  // (운용자 보고 2026-08-11 "그려 넣고 재확정했는데 저장이 안 돼 있다").
  const pendingSaveRef = useRef<PendingSave | null>(null)
  // 지금 이 편집기가 보는 도면 — 내려갈 때 대기분의 base 를 정한다(flushRequest).
  const addrRef = useRef({ situationId, scn, overlayId })
  addrRef.current = { situationId, scn, overlayId }
  useEffect(() => {
    if (!chromeless) return
    const decision = autoSaveDecision(saveBaseRef.current, { shapes, layers })
    if (decision === 'wait') return
    // 기준 판으로 돌아왔으면(편집을 되돌림) 대기분도 버린다 — 내려갈 때 되돌린 편집을 밀어 넣지 않게.
    if (decision === 'clean') { pendingSaveRef.current = null; return }
    if (autoSaveRef.current) window.clearTimeout(autoSaveRef.current)
    const payload: OverlayJSON = docOf(shapes, layers)
    pendingSaveRef.current = { situationId, scn, overlayId, payload, base: baseUpdatedAtRef.current }
    autoSaveRef.current = window.setTimeout(() => {
      setSaveStatus('saving')
      pendingSaveRef.current = null
      saveMut.mutate(payload)
    }, 900)
    return () => { if (autoSaveRef.current) window.clearTimeout(autoSaveRef.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chromeless, hydrated, shapes, layers])
  // 언마운트 시 대기분 flush — 컴포넌트가 사라져도 요청은 끝까지 간다(fire-and-forget).
  // 주소는 그 변경이 예약될 때의 도면(작전·장면·도면 id)이다 — 처음 렌더의 주소가 아니다.
  // base 동봉: 이 화면이 낡은 판이면 서버가 409 로 거부한다 — 닫히는 화면의 마지막
  // 쓰기가 남의 저장을 덮던 경로(2026-09-02 1차 사고)의 마지막 구멍 막기.
  useEffect(() => () => {
    const p = pendingSaveRef.current
    if (!p) return
    pendingSaveRef.current = null
    if (persistenceRef.current) { void Promise.resolve(persistenceRef.current.save(p.payload)).catch(() => {}); return }
    const req = flushRequest(p, { ...addrRef.current, base: baseUpdatedAtRef.current })
    void apiJson(req.url, { method: 'PUT', body: req.body }).catch(() => {})
  }, [])

  const handleSat3d = () => {
    const map = mapRef.current; if (!map || terrainLoading) return
    if (!map.getLayer('sat-base') || !map.getSource('dem')) return   // MDMP port: no-tile mode has no sat/DEM
    const next = !sat3d
    setTerrainLoading(true)
    map.setLayoutProperty('sat-base', 'visibility', next ? 'visible' : 'none')
    map.setLayoutProperty('osm-base', 'visibility', next ? 'none' : 'visible')
    if (next) {
      map.setTerrain({ source: 'dem', exaggeration: 1.5 })
      map.easeTo({ pitch: 55, duration: 1200 })
    } else {
      map.easeTo({ pitch: 0, duration: 900 })
    }
    setSat3d(next)
    const fallback = window.setTimeout(() => {
      setTerrainLoading(false)
      if (!next) map.setTerrain(null)
    }, 3500)
    map.once('idle', () => {
      window.clearTimeout(fallback)
      setTerrainLoading(false)
      if (!next) map.setTerrain(null)
    })
  }

  // ── Canvas draw ──────────────────────────────────────────────────────────

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current, map = mapRef.current
    if (!canvas || !map) return
    const ctx = canvas.getContext('2d')!
    const rect = mapContainerRef.current!.getBoundingClientRect()
    ctx.clearRect(0, 0, rect.width, rect.height)

    const project = (ll: LonLat) => {
      const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y }
    }
    const capScale = attackAxisCapScale(map.getZoom())
    const symbolScale = symbolZoomScale(map.getZoom())

    // UTM km 격자 — 플레이어(MergedPlayerV2)와 같은 방식. 3D(pitch)에선 직선이 어긋나 숨긴다.
    const rulerOn = showGridRef.current && map.getPitch() === 0
    if (rulerOn) drawUtmGrid(ctx, map, rect.width, rect.height, chromeless)
    // 좌표 검색 핀 — 십자선 + MGRS 라벨.
    if (searchPinRef.current) {
      const p = project(searchPinRef.current.p)
      ctx.save()
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4
      ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(p.x - 16, p.y); ctx.lineTo(p.x - 5, p.y); ctx.moveTo(p.x + 5, p.y); ctx.lineTo(p.x + 16, p.y)
      ctx.moveTo(p.x, p.y - 16); ctx.lineTo(p.x, p.y - 5); ctx.moveTo(p.x, p.y + 5); ctx.lineTo(p.x, p.y + 16)
      ctx.stroke()
      ctx.font = 'bold 11px monospace'; ctx.fillStyle = '#facc15'; ctx.textAlign = 'left'
      ctx.fillText(searchPinRef.current.label, p.x + 14, p.y - 12)
      ctx.restore()
    }

    const { shapes: rawShapes, selectedId: sid, selectedIds: selIds, draft: d, unitConfig: uc, layers: lyrs } = stateRef.current
    // Fold in-flight drag geometry onto its shape(s) so the canvas tracks the pointer
    // while the store stays untouched until mouseUp (zero React re-render mid-drag).
    // A Map so a group move folds the live patch onto every moving member.
    const live = liveDragRef.current
    const s0 = live
      ? rawShapes.map(sh => (live.has(sh.id) ? ({ ...sh, ...live.get(sh.id) } as OverlayShape) : sh))
      : rawShapes
    // 표시만 옮기는 도형(displaceShapes)도 같은 방식으로 접는다 — 부호·라벨·연결선이 옮긴 자리에 그려진다.
    const disp = displaceRef.current
    const s = disp?.size
      ? s0.map(sh => (disp.has(sh.id) ? ({ ...sh, points: [disp.get(sh.id)!] } as OverlayShape) : sh))
      : s0

    // 도형·부호는 눈금자 띠 안쪽에만 그린다 — 띠 위로 나가면 방안 번호를 덮는다.
    if (rulerOn) {
      ctx.save()
      ctx.beginPath()
      const rul = chromeless ? RULER_MINI_PX : RULER_PX
      ctx.rect(rul, rul, rect.width - rul * 2, rect.height - rul * 2)
      ctx.clip()
    }

    // MDMP port: reference overlays (other layers / scenario enemy) — canvas only, under the editable shapes,
    // never hit-tested or saved.
    for (const ref of refOverlaysRef.current ?? []) {
      if (!ref?.shapes?.length) continue
      for (const g of referenceGroups(ref)) {
        ctx.save()
        ctx.globalAlpha = g.opacity * (ref.opacity ?? 0.5)
        renderOverlay(ctx, { overlay_id: 'ref', shapes: g.shapes }, project, { skipNativeTypes: false, capScale, symbolScale, anchors: ref.shapes })
        ctx.restore()
      }
    }

    // Draw per visible plan layer so each layer's opacity dims its shapes
    // uniformly (hidden layers are skipped entirely).
    const hide = hideRef.current
    for (const g of visibleGroups(hide?.size ? s.filter(sh => !hide.has(sh.id)) : s, lyrs)) {
      ctx.save()
      ctx.globalAlpha = g.opacity
      // anchors: 레이어 목록이 아니라 라이브 드래그가 접힌 전체 목록 — 부대 연결선이 다른 레이어의
      // 멤버도 찾고, 끌리는 중에도 따라온다.
      renderOverlay(ctx, { overlay_id: overlayId, shapes: g.shapes }, project, { skipNativeTypes: true, capScale, symbolScale, anchors: s })
      ctx.restore()
    }

    // During drag the dragged shape is hidden from the native GeoJSON layer
    // (setDragExclude). Draw it on canvas so it stays visible at the live position.
    // Marker mode is excluded: it never setDragExclude'd the line (geometry doesn't
    // move), so the native layer already renders it — a canvas copy would double-
    // draw the line + markers (visibly brighter on a dimmed plan layer).
    // After mouseUp the exclude stays up until the native layer has the drop
    // position (settleRef), and the canvas copy has to stay up with it. A group drag
    // excludes every member, so redraw all of them (marker mode excludes nothing).
    const drag0 = dragRef.current
    const activeDragIds: string[] = drag0
      ? (drag0.mode === 'shape' ? drag0.members.map(m => m.id)
         : drag0.mode !== 'marker' ? [drag0.shapeId] : [])
      : (settleRef.current ? [...settleRef.current] : [])
    for (const id of activeDragIds) {
      const draggedShape = s.find(sh => sh.id === id)
      if (draggedShape && isNativeShape(draggedShape)) {
        renderOverlay(ctx, { overlay_id: overlayId, shapes: [draggedShape] }, project, { skipNativeTypes: false, capScale, symbolScale })
      }
    }

    // Multi-select: dashed box around every OTHER selected shape (부대 그룹화). The
    // anchor(sid)'s box + editing handles are drawn by the single-selection block below.
    const colorOf = (sh: OverlayShape) => layerColor(lyrs, sh.layer)
    const selBoxOf = (sel: OverlayShape) => {
      const b = pixelBbox(sel, project)
      return { minX: b.minX - 5, minY: b.minY - 5, maxX: b.maxX + 5, maxY: b.maxY + 5 }
    }
    const drawSelBox = (sel: OverlayShape) => {
      ctx.save()
      ctx.strokeStyle = colorOf(sel); ctx.lineWidth = 2; ctx.setLineDash([])
      const b = selBoxOf(sel)
      ctx.beginPath(); ctx.roundRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY, 11); ctx.stroke()
      ctx.restore()
    }
    // 선택 박스는 해석본에서 찾는다 — unit_link 는 저장본 points 가 [] 라 해석해야 박스가 생긴다.
    const sr = resolveUnitLinks(s)
    // 그룹 — 식구 전체를 감싼 상자 하나 + 이름표. 고른 그룹은 실선, 나머지는 점선.
    const selSet = new Set(selIds)
    const realGroupIds = new Set<string>()
    for (const g of collectGroups(sr)) {
      realGroupIds.add(g.id)
      const shown = g.members.filter(m => !m.hidden && !hide?.has(m.id) && (lyrs.find(l => l.id === (m.layer ?? DEFAULT_LAYER_ID))?.visible ?? true))
      if (!shown.length) continue
      const color = colorOf(shown[0])
      const on = shown.every(m => selSet.has(m.id))
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      for (const m of shown) {
        const b = selBoxOf(m)
        minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY); maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY)
      }
      minX -= 6; minY -= 6; maxX += 6; maxY += 6
      ctx.save()
      ctx.beginPath(); ctx.roundRect(minX, minY, maxX - minX, maxY - minY, 8)
      ctx.globalAlpha = on ? 0.10 : 0.05
      ctx.fillStyle = color
      ctx.fill()
      ctx.globalAlpha = on ? 1 : 0.7
      ctx.strokeStyle = color; ctx.lineWidth = on ? 2 : 1; ctx.setLineDash(on ? [] : [4, 3])
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.setLineDash([])
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
      const tw = ctx.measureText(g.name).width + 20
      ctx.fillStyle = 'rgba(13,15,20,.88)'
      ctx.beginPath(); ctx.roundRect(minX, minY - 15, tw, 23, 5); ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.fillText(g.name, minX + 10, minY - 3.5)
      ctx.restore()
    }
    const inRealGroup = (sh: OverlayShape) => !!sh.group && realGroupIds.has(sh.group)
    for (const id of selIds) {
      if (id === sid) continue
      const box = sr.find(sh => sh.id === id)
      if (box && !inRealGroup(box)) drawSelBox(box)
    }

    // Selection highlight + vertex handles + scale handles
    if (sid) {
      const sel = sr.find(sh => sh.id === sid)
      if (sel) {
        const selColor = colorOf(sel)
        // 고정한 도형(참고 레이어 포함)은 편집 손잡이를 그리지 않는다 — 누름 처리(onMouseDown)도 손잡이를 내주지 않는다.
        const ed = !sel.locked
        // bounding box outline — skipped during rotate drag (OBB drawn below instead)
        if (dragRef.current?.mode !== 'rotate' && !(selIds.length > 1 && inRealGroup(sel))) drawSelBox(sel)

        // vertex handles — single selection only (group = move/delete/copy)
        if (ed && selIds.length === 1 && supportsVertexEdit(sel)) {
          ctx.save()
          ctx.setLineDash([])
          for (let i = 0; i < sel.points.length; i++) {
            const p = project(sel.points[i])
            const isActive = activeVertexRef.current === i
            ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2)
            ctx.fillStyle = isActive ? '#123a63' : selColor; ctx.fill()
            if (isActive) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke() }
          }
          // 번호 배지 — 오른쪽 세부 속성 칸의 정점 칩(1‥N)과 눈으로 맞추는 용도. 손잡이
          // 오른쪽 위에 흰 글자+어두운 테로 밝은 지형 위에서도 읽히게. 드래그 중에도 둔다.
          ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'
          ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3; ctx.fillStyle = '#fff'
          for (let i = 0; i < sel.points.length; i++) {
            const p = project(sel.points[i])
            ctx.strokeText(String(i + 1), p.x + 8, p.y - 8)
            ctx.fillText(String(i + 1), p.x + 8, p.y - 8)
          }
          ctx.restore()
        }

        // midpoint "+" handles — press-drag one to insert & place a new vertex.
        // Hidden during any drag (positions shift, would clutter). Drawn hollower +
        // translucent so they read as "add here", distinct from the solid vertices.
        if (ed && selIds.length === 1 && supportsVertexAddRemove(sel) && !dragRef.current) {
          ctx.save()
          ctx.setLineDash([])
          for (const m of segmentMidpoints(sel, project)) {
            ctx.beginPath(); ctx.arc(m.x, m.y, 5, 0, Math.PI * 2)
            ctx.fillStyle = 'rgba(13,102,91,0.55)'; ctx.fill()
            ctx.strokeStyle = selColor; ctx.lineWidth = 1; ctx.stroke()
            ctx.strokeStyle = '#eafffb'; ctx.lineWidth = 1.2
            ctx.beginPath()
            ctx.moveTo(m.x - 2.5, m.y); ctx.lineTo(m.x + 2.5, m.y)
            ctx.moveTo(m.x, m.y - 2.5); ctx.lineTo(m.x, m.y + 2.5)
            ctx.stroke()
          }
          ctx.restore()
        }

        // width handle (aoa/avoap only — widthHandlePos returns null otherwise):
        // diamond on the band edge; live "N m" readout while dragging.
        const wh = ed && selIds.length === 1 ? widthHandlePos(sel, project) : null
        if (wh) {
          ctx.save()
          ctx.setLineDash([])
          ctx.translate(wh.x, wh.y)
          ctx.rotate(Math.PI / 4)
          ctx.fillStyle = '#fff'; ctx.strokeStyle = selColor; ctx.lineWidth = 1.5
          ctx.fillRect(-5, -5, 10, 10)
          ctx.strokeRect(-5, -5, 10, 10)
          ctx.restore()
          if (dragRef.current?.mode === 'width' && dragRef.current.shapeId === sid) {
            const w = arrowWidthM(sel)
            if (w != null) {
              ctx.save()
              ctx.font = '11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
              const txt = `${Math.round(w)}`
              const tw = ctx.measureText(txt).width
              ctx.fillStyle = 'rgba(255,255,255,0.9)'
              ctx.fillRect(wh.x + 10, wh.y - 9, tw + 8, 18)
              ctx.fillStyle = '#123a63'
              ctx.fillText(txt, wh.x + 14, wh.y)
              ctx.restore()
            }
          }
        }

        // bbox + scale handles + rotate handle
        // During rotate drag: draw OBB (original bbox rotated by theta).
        // Otherwise: draw normal AABB.
        const drag = dragRef.current
        const isRotating = drag?.mode === 'rotate' && drag.shapeId === sid

        if (!ed || selIds.length !== 1 || !supportsTransform(sel)) {
          // label/unit or multi-select: position-only, no scale/rotate handles
        } else if (isRotating) {
          const cp = drag!.rotateCentroidPx!
          const theta = rotateThetaRef.current
          const O = SCALE_OUTSET
          // 커밋 지오좌표와 같은 Mercator 회전으로 OBB 를 그린다 — 픽셀 회전으로 그리면
          // 3D 에서 도형(원근 투영)과 상자가 어긋난다. 픽셀 여백(O)은 투영 후 중심에서
          // 바깥으로 밀어 표현한다(Mercator 상자에는 픽셀 여백 개념이 없으므로).
          const os = (p: { x: number; y: number }) => {
            const vx = p.x - cp.x, vy = p.y - cp.y
            const L = Math.hypot(vx, vy) || 1
            return { x: p.x + (vx / L) * O, y: p.y + (vy / L) * O }
          }
          const [tl, tr, br, bl] = orientedBoxCornersMercator(
            drag!.startPoints, drag!.rotateCentroidLL, theta,
          ).map(ll => os(project(ll)))
          // Oriented bounding box outline
          ctx.save()
          ctx.strokeStyle = selColor; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3])
          ctx.beginPath()
          ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y)
          ctx.closePath(); ctx.stroke()
          // Scale handles at rotated corners
          ctx.setLineDash([])
          ctx.fillStyle = '#fff'; ctx.strokeStyle = selColor; ctx.lineWidth = 1.5
          for (const pos of [tl, tr, br, bl]) {
            ctx.fillRect(pos.x - 5, pos.y - 5, 10, 10)
            ctx.strokeRect(pos.x - 5, pos.y - 5, 10, 10)
          }
          // Rotate handle beyond rotated top-center (tl↔tr edge midpoint, pushed out)
          const topMid = { x: (tl.x + tr.x) / 2, y: (tl.y + tr.y) / 2 }
          const dx = topMid.x - cp.x, dy = topMid.y - cp.y, dl = Math.hypot(dx, dy) || 1
          const handle = { x: topMid.x + (dx / dl) * O, y: topMid.y + (dy / dl) * O }
          ctx.setLineDash([3, 3]); ctx.strokeStyle = selColor; ctx.lineWidth = 1
          ctx.beginPath(); ctx.moveTo(topMid.x, topMid.y); ctx.lineTo(handle.x, handle.y); ctx.stroke()
          ctx.setLineDash([])
          ctx.beginPath(); ctx.arc(handle.x, handle.y, 8, 0, Math.PI * 2)
          ctx.fillStyle = '#fff'; ctx.fill()
          ctx.strokeStyle = selColor; ctx.lineWidth = 1.5; ctx.stroke()
          ctx.fillStyle = selColor; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          ctx.fillText('↻', handle.x, handle.y + 1)
          ctx.restore()
        } else {
          const bbox = pixelBbox(sel, project)
          const handles = scaleHandles(bbox)
          ctx.save()
          ctx.setLineDash([])
          ctx.fillStyle = '#fff'; ctx.strokeStyle = selColor; ctx.lineWidth = 1.5
          for (const pos of Object.values(handles)) {
            ctx.fillRect(pos.x - 5, pos.y - 5, 10, 10)
            ctx.strokeRect(pos.x - 5, pos.y - 5, 10, 10)
          }
          ctx.restore()
          // rotate handle
          const rh = rotateHandlePos(bbox)
          ctx.save()
          ctx.setLineDash([3, 3]); ctx.strokeStyle = selColor; ctx.lineWidth = 1
          ctx.beginPath(); ctx.moveTo(rh.x, bbox.minY); ctx.lineTo(rh.x, rh.y); ctx.stroke()
          ctx.setLineDash([])
          ctx.beginPath(); ctx.arc(rh.x, rh.y, 8, 0, Math.PI * 2)
          ctx.fillStyle = '#fff'; ctx.fill()
          ctx.strokeStyle = selColor; ctx.lineWidth = 1.5; ctx.stroke()
          ctx.fillStyle = selColor; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          ctx.fillText('↻', rh.x, rh.y + 1)
          ctx.restore()
        }
      }
    }

    // Draft preview
    if (d && d.points.length > 0) {
      const t = toolRef.current
      const cursor = cursorRef.current
      const isCircleTool = t === 'circle' || t === 'preset:obj'
      ctx.save()
      ctx.strokeStyle = CLR.ACCENT; ctx.lineWidth = 2; ctx.setLineDash([5, 4])

      if (t === 'unit' && d.points.length >= 1) {
        // Unit preview: draw symbol at first point + heading arrow toward cursor
        const c = project(d.points[0])
        const sidc = buildSidc(uc.side, uc.echelon, uc.branch, uc.hq)
        drawMilitarySymbol(ctx, c.x, c.y, UNIT_SYMBOL_SIZE, uc.side, sidc, 'normal')
        const target = cursor ?? (d.points.length >= 2 ? project(d.points[1]) : null)
        if (target) {
          const dx = target.x - c.x, dy = target.y - c.y
          const L = Math.hypot(dx, dy) || 1
          const strokeColor = uc.side === 'blue' ? CLR.SIDE_BLUE_DEEPER : CLR.SIDE_RED_DEEPER
          drawUnitArrow(ctx, c.x, c.y, dx / L, dy / L, strokeColor, 1, uc.dirStyle !== 'stick')
        }
      } else if (isCircleTool && d.points.length === 1 && cursor) {
        // circle radius preview
        const c = project(d.points[0])
        const r = Math.hypot(cursor.x - c.x, cursor.y - c.y)
        if (r > 0) { ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke() }
        // radius line
        ctx.setLineDash([3, 3]); ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(cursor.x, cursor.y); ctx.stroke()
        ctx.fillStyle = CLR.ACCENT; ctx.beginPath(); ctx.arc(c.x, c.y, 6, 0, Math.PI * 2); ctx.fill()
      } else {
        // polyline rubber-band
        ctx.beginPath()
        const p0 = project(d.points[0]); ctx.moveTo(p0.x, p0.y)
        for (let i = 1; i < d.points.length; i++) {
          const p = project(d.points[i]); ctx.lineTo(p.x, p.y)
        }
        if (cursor) ctx.lineTo(cursor.x, cursor.y)
        ctx.stroke()
        for (const pt of d.points) {
          const p = project(pt)
          ctx.fillStyle = CLR.ACCENT; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill()
        }
      }
      ctx.restore()
    }

    // Box-select (marquee) rectangle — 데스크톱 빈 공간 드래그로 범위 선택 중.
    if (rulerOn) ctx.restore()

    const mq = marqueeRef.current
    if (mq) {
      const x = Math.min(mq.x0, mq.x1), y = Math.min(mq.y0, mq.y1)
      const w = Math.abs(mq.x1 - mq.x0), h = Math.abs(mq.y1 - mq.y0)
      ctx.save()
      ctx.fillStyle = 'rgba(36,138,255,0.12)'; ctx.fillRect(x, y, w, h)
      ctx.strokeStyle = CLR.ACCENT; ctx.lineWidth = 1; ctx.setLineDash([4, 3])
      ctx.strokeRect(x, y, w, h)
      ctx.restore()
    }
  }, [overlayId, chromeless])

  // map.on('render') 콜백이 매번 최신 drawScene 을 호출하도록 ref 로 우회.
  // drawScene 을 effect deps 에 넣으면 overlayId 변경/HMR 마다 맵을 teardown
  // 하게 된다.
  const drawSceneRef = useRef(drawScene)
  useEffect(() => { drawSceneRef.current = drawScene }, [drawScene])

  // ── Map setup ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!mapContainerRef.current || !canvasRef.current || !mapCfg || mapRef.current) return
    const absDemUrl = mapCfg.demTileUrl.startsWith('/')
      ? location.origin + mapCfg.demTileUrl : mapCfg.demTileUrl
    const demSource = new mlcontour.DemSource({ url: absDemUrl, encoding: 'terrarium', maxzoom: 15, worker: true })
    demSource.setupMaplibre(maplibregl)

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      // MDMP port: scenario camera (props.camera) first — bounds, else center/zoom; then AURON area / region default.
      ...(cameraRef.current?.bounds
        ? { bounds: cameraRef.current.bounds, bearing: cameraRef.current.bearing ?? 0 }
        : cameraRef.current?.center
          ? { center: cameraRef.current.center, zoom: cameraRef.current.zoom ?? 12, bearing: cameraRef.current.bearing ?? 0 }
          : { bounds: (areaRef.current && AREAS[areaRef.current]?.cameraBounds) || aoBounds }),
      fitBoundsOptions: { padding: 20 },
      style: buildBaseMapStyle(mapCfg, demSource),
      // 도면 캡처(작전명령서 PDF) 때문에 필요하다 — 기본값이면 WebGL 이 그린 직후 버퍼를
      // 비워, drawImage 가 빈 화면을 가져간다. 렌더 비용이 조금 는다.
      // MapLibre 5 부터 WebGL 컨텍스트 옵션은 canvasContextAttributes 아래에 있다.
      canvasContextAttributes: { preserveDrawingBuffer: true },
    })
    watchTiles(map)
    map.doubleClickZoom.disable()
    // Shift+드래그는 박스 선택(마퀴)에 쓴다 — MapLibre 기본 박스 줌과 충돌하므로 끔.
    map.boxZoom.disable()
    map.on('render', () => drawSceneRef.current())
    // Notify embeds once the style is loaded so they can add extra layers safely.
    map.on('load', () => { setLoadedMap(map); onMapReadyRef.current?.(map) })
    // MDMP port: 운영 설정 › 지도 · 타일 'contour' off → 등고선 숨김.
    if ((mapCfg as { contour?: boolean }).contour === false) {
      map.on('load', () => { for (const id of ['contour-lines', 'contour-labels']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none') })
    }
    // 커서 위경도·MGRS readout — ref 의 textContent 직접 갱신(무거운 리렌더 회피).
    map.on('mousemove', (e) => {
      if (!coordHudRef.current) return
      const { lng, lat } = e.lngLat
      // 사람이 좌표를 치는 중이거나 그 칸에 커서가 있으면 덮지 않는다.
      if (coordDirtyRef.current || document.activeElement === coordHudRef.current) return
      coordHudRef.current.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}  ·  ${latLonToMgrs(lat, lng) ?? '—'}`
      coordHudRef.current.classList.add('is-live')
    })
    map.on('mouseout', () => {
      if (!coordHudRef.current || coordDirtyRef.current) return
      coordHudRef.current.value = ''
    })

    // Sync overlay canvas to MapLibre canvas after MapLibre completes its own resize
    // (triggered by ResizeObserver below or any other map.resize() call).
    // Must NOT call map.resize() here to avoid a loop.
    map.on('resize', () => {
      const canvas = canvasRef.current; if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      const rect = mapContainerRef.current!.getBoundingClientRect()
      canvas.width  = rect.width  * dpr; canvas.height = rect.height * dpr
      canvas.style.width  = rect.width  + 'px'; canvas.style.height = rect.height + 'px'
      canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
      map.triggerRepaint()
    })

    mapRef.current = map
    setMapReady(true)

    // Guard against re-entrant calls: resizeCanvas calls map.resize() which
    // emits 'resize', but the 'resize' handler above does NOT call resizeCanvas,
    // so there is no actual loop — the guard is just for safety.
    let resizing = false
    const resizeCanvas = () => {
      if (resizing) return
      resizing = true
      const canvas = canvasRef.current; if (!canvas) { resizing = false; return }
      const dpr = window.devicePixelRatio || 1
      const rect = mapContainerRef.current!.getBoundingClientRect()
      const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr)
      // 크기가 그대로면 손대지 않는다 — canvas.width 대입은 값이 같아도 화면을 지우고
      // 컨텍스트를 초기화해, 옆칸을 여닫을 때마다 도형이 한 번 깜빡였다.
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h
        canvas.style.width = rect.width + 'px'; canvas.style.height = rect.height + 'px'
        canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
        map.resize()
      }
      map.triggerRepaint()
      resizing = false
    }

    // ResizeObserver covers both window resize AND flex layout shifts (e.g.
    // when the right ShapeEditPanel appears and the map container shrinks).
    // 프레임당 한 번으로 묶는다 — 옆칸이 열리는 동안 옵저버가 여러 번 울려도
    // 지도·캔버스를 다시 재는 것은 한 번이면 된다.
    let raf = 0
    const scheduleResize = () => {
      if (raf) return
      raf = requestAnimationFrame(() => { raf = 0; resizeCanvas() })
    }
    const ro = new ResizeObserver(scheduleResize)
    ro.observe(mapContainerRef.current!)
    resizeCanvas()

    // 도면 캡처 등록 — 작전명령서 PDF 가 실을 그림을 부록 저장 때 뜬다(MissionAnalysisStep).
    // 화면은 지형(WebGL)과 도형(2D) 두 캔버스가 겹친 결과라 한 장으로 합쳐야 한다.
    // 이 지도가 이미 헐렸는지 — 캡처는 idle 을 기다리는 동안 모달이 닫힐 수 있고, 그때
    // 사라진 지도를 상대로 그리면 헛돌거나 던진다(운용자 보고 2026-09-03).
    let gone = false
    store.getState().setCaptureImage(async (opts) => {
      const over = canvasRef.current
      if (!over || gone) return null
      // 목록 썸네일은 보고 있는 화면을 그대로 뜬다 — 카메라를 옮겼다 되돌리면 저장할 때마다
      // 지도가 한 번 날아갔다 오는 것처럼 보인다(운용자 보고 2026-09-03).
      const fitFrame = opts?.fit !== false
      // 그린 도형(통제선·전단선 등) 외곽에 카메라를 맞춘 뒤 찍는다 — 저장 순간의 화면을
      // 그대로 뜨면 부록마다 배율이 제각각이고, 그리다 다른 데로 옮겨 둔 도면은 잘린다
      // (운용자 지적 2026-08-31). 찍고 나서는 보던 자리로 되돌려 편집을 방해하지 않는다.
      // 프레임은 **화면에 실제로 그려지는 것**만으로 잡는다 — drawScene 이 visibleGroups 로
      // 보이는 레이어만 그리므로(:650), 꺼 둔 레이어까지 세면 화면에 없는 것 때문에 도면이
      // 작아진다.
      const st = store.getState()
      const vis = new Set(st.layers.filter((l) => l.visible).map((l) => l.id))
      const pts = st.shapes
        .filter((sh) => !sh.layer || vis.has(sh.layer))
        .flatMap((sh) => sh.points ?? [])
      const home = {
        center: map.getCenter(), zoom: map.getZoom(),
        bearing: map.getBearing(), pitch: map.getPitch(),
      }
      let moved = false
      let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
      for (const [lon, lat] of pts) {
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue
        if (lon < w) w = lon
        if (lon > e) e = lon
        if (lat < s) s = lat
        if (lat > n) n = lat
      }
      // 범위를 받았으면 도형 외곽 대신 그 범위로 축척·자르기를 잡는다(승인 별지 도면 — 대대 작전지역).
      if (opts?.bounds) [[w, s], [e, n]] = opts.bounds
      let scale = 0            // 고른 축척(1:scale). 0 이면 도형이 없어 프레임을 안 건드렸다.
      if (fitFrame && Number.isFinite(w) && Number.isFinite(n)) {
        const cx = (w + e) / 2, cy = (s + n) / 2
        // 중심으로 먼저 옮긴 뒤 그 위도에서 축척을 잰다 — 메르카토르는 위도마다 축척이 달라
        // 옮기기 전 값으로 계산하면 어긋난다.
        map.jumpTo({ center: [cx, cy], bearing: 0, pitch: 0 })
        const cvs = map.getCanvas()
        const cssW = cvs.clientWidth || 1, cssH = cvs.clientHeight || 1
        const midY = Math.round(cssH / 2)
        const mppCss = metersBetween(map.unproject([0, midY]), map.unproject([100, midY])) / 100

        // 도형이 차지하는 실제 지상 크기(m).
        const groundW = metersBetween(
          new maplibregl.LngLat(w, cy), new maplibregl.LngLat(e, cy))
        const groundH = metersBetween(
          new maplibregl.LngLat(cx, s), new maplibregl.LngLat(cx, n))
        // 이미지 가로가 담아야 할 지상 폭 — 세로로 넘치는 도면은 가로를 늘려서 담는다
        // (종이에 들어가는 세로 몫은 가로 × 캔버스 비율이므로).
        const needW = Math.max(groundW, groundH * (cssW / cssH)) * CAPTURE_FIT_PAD
        // 1:S 에서 이미지 가로가 담는 지상 폭 = S × 인쇄 폭. 그걸 넘어서는 가장 작은 S.
        const printW = PRINT_WIDTH_MM / 1000
        scale = SCALE_LADDER.find((S) => S * printW >= needW) ?? SCALE_LADDER[SCALE_LADDER.length - 1]
        const targetW = scale * printW

        // 줌은 2의 거듭제곱 축척이라, 현재 담는 폭과 목표 폭의 비를 log2 로 더하면 된다.
        if (Number.isFinite(mppCss) && mppCss > 0) {
          map.jumpTo({ center: [cx, cy], zoom: map.getZoom() + Math.log2((mppCss * cssW) / targetW) })
        }
        moved = true
      }
      // 지명은 도면에 싣지 않는다(운용자 요청 2026-08-31) — 통제선·부대 부호와 글자가 겹쳐
      // 읽기 어렵다. 토글 상태와 무관하게 끄고 찍은 뒤 되돌린다.
      setPlaceNameVisibility(map, false); setHillVisibility(map, false)
      setOplanPlaceVisibility(map, false); setHybridVisibility(map, false)
      // 숲 바탕·회색 등고선도 싣지 않는다 — 공통 등고선·음영기복은 원래 도면 상태(보임)로.
      // 단 forest(승인 별지, FP-051 W23)면 숲 바탕을 **켜고** 찍는다 — 타일이 없거나 스타일이 덜 올라 등록이 안 되면 종전처럼 끈다.
      // 타일 유무는 화면 토글이 이미 확인한 값을 쓰고, 없으면 여기서 한 번 묻는다(state 는 안 바꾼다 — 화면 효과가 캡처 중 끄지 않게).
      // 숲 타일은 아래 'idle' 대기에 같이 걸린다. 되돌리기(forestOnRef)는 finally.
      let forestCap = false
      if (opts?.forest) {
        forestCap = forestTilesRef.current ?? await hasForestBaseTiles()
        if (forestCap) try { ensureForestBaseLayers(map) } catch { forestCap = false }   // 'Style is not done loading'
        if (gone) return null
      }
      setForestBaseVisibility(map, forestCap)
      // 투명도 양식(print) — 숲 바탕을 정한 **다음**에 한다(setForestBaseVisibility 가 음영·등고선 보임을 바꾼다).
      // 숲 바탕 위에서도 같다: 숲 래스터는 그대로 두고 바탕지도·음영·등고선만 옅게 — 검정 선·회색 면·흰 바탕 라벨이 숲 위에 얹힌다.
      // 지역에 따라 없는 레이어는 건너뛴다. UTM 격자는 그대로(투명도에도 격자가 있다). 되돌리기는 finally.
      const printUndo: (() => void)[] = []
      if (opts?.print) {
        const paint = (id: string, prop: string, v: number) => {
          if (!map.getLayer(id)) return
          const prev = map.getPaintProperty(id, prop)
          map.setPaintProperty(id, prop, v)
          printUndo.push(() => { if (map.getLayer(id)) map.setPaintProperty(id, prop, prev) })
        }
        const hide = (id: string) => {
          if (!map.getLayer(id)) return
          const prev = map.getLayoutProperty(id, 'visibility')
          map.setLayoutProperty(id, 'visibility', 'none')
          printUndo.push(() => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', prev ?? 'visible') })
        }
        paint('osm-base', 'raster-opacity', 0.35)
        paint('hillshade', 'hillshade-exaggeration', 0)
        paint('contour-lines', 'line-opacity', 0.35)
        hide('contour-labels'); hide('road-label'); hide('road-name-label')
      }
      // 되돌리기는 finally 에 둔다 — 중간에 빠져나가면(예외·조기 반환) 운용자 화면이 캡처
      // 프레임에 남는다. 실제로 저장 뒤 지도가 도형 외곽으로 날아간 채 돌아오지 않았다.
      try {
      // 지형 타일이 다 붙은 뒤 찍는다 — 한 프레임만 기다리면 배경이 비거나 절반만 나온다.
      await new Promise<void>((res) => {
        const done = () => { clearTimeout(timer); map.off('idle', done); res() }
        const timer = setTimeout(done, CAPTURE_IDLE_MS)
        map.on('idle', done)
        map.triggerRepaint()
      })
      if (gone) return null
      const gl = map.getCanvas()
      const cssW2 = gl.clientWidth || gl.width, cssH2 = gl.clientHeight || gl.height
      // 세로로 남는 빈 하늘을 잘라낸다 — 도형은 가운데 띠에만 있는데 캔버스 비율 때문에 위아래가
      // 비어 도면이 작아 보였다(운용자 요청 "가장 바깥쪽 기준으로 사각형으로 잘라서").
      // **가로는 자르지 않는다**: 이미지 가로가 지상 몇 m 를 담는가가 곧 축척이라, 가로를 건드리면
      // 인쇄물의 축척 표기가 거짓이 된다. 세로만 도형 외곽 + 여백으로 좁힌다.
      let cropTopCss = 0, cropHCss = cssH2
      if (scale) {
        const ys = [map.project([w, s]).y, map.project([w, n]).y,
                    map.project([e, s]).y, map.project([e, n]).y]
        const mar = Math.max(CAPTURE_CROP_MARGIN_PX, cssH2 * 0.02)
        const top = Math.max(0, Math.min(...ys) - mar)
        const bot = Math.min(cssH2, Math.max(...ys) + mar)
        // 너무 납작하면(선 하나짜리 도면) 종이에서 띠처럼 보인다 — 최소 높이를 지킨다.
        if (bot - top >= CAPTURE_MIN_CROP_RATIO * cssW2) { cropTopCss = top; cropHCss = bot - top }
        else {
          cropHCss = Math.min(cssH2, CAPTURE_MIN_CROP_RATIO * cssW2)
          cropTopCss = Math.max(0, Math.min(cssH2 - cropHCss, (top + bot) / 2 - cropHCss / 2))
        }
      }
      // 저장 규격으로 줄여 담는다 — 캔버스 원본(dpr 곱한 크기)을 그대로 올리면 한 장이 MB 단위다.
      const shrink = Math.min(1, CAPTURE_MAX_W / gl.width)
      const out = document.createElement('canvas')
      out.width = Math.round(gl.width * shrink)
      out.height = Math.round((cropHCss / cssH2) * gl.height * shrink)
      const ctx = out.getContext('2d')
      if (!ctx) return null
      // 흰 바탕 — 지형 타일이 비쳐도 인쇄물이 투명/검정으로 나오지 않게(JPEG 는 투명도 없음).
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out.width, out.height)
      ctx.imageSmoothingQuality = 'high'
      // 두 캔버스는 dpr 배율이 서로 다를 수 있으므로 각자의 CSS→픽셀 비율로 잘라낸다.
      const cut = (src: HTMLCanvasElement) => {
        const r = src.height / cssH2
        ctx.drawImage(src, 0, cropTopCss * r, src.width, cropHCss * r, 0, 0, out.width, out.height)
      }
      cut(gl)
      cut(over)
      // 축척·방위는 줄인 뒤에 그린다 — 먼저 그리면 축소되며 글자가 뭉갠다.
      drawMapDecor(ctx, map, out.width, out.height, scale)
      return await new Promise<Blob | null>((res) => out.toBlob(res, CAPTURE_MIME, CAPTURE_QUALITY))
      } finally {
        // 화면을 원상복구 — 프레임·지명 모두. 캡처가 운용자 화면을 바꿔 놓으면 안 된다.
        if (moved) map.jumpTo(home)
        setPlaceNameVisibility(map, placeNamesRef.current); setHillVisibility(map, placeNamesRef.current && placeKindsRef.current.peak)
        setOplanPlaceVisibility(map, oplanNamesRef.current); setHybridVisibility(map, placeNamesRef.current)
        setForestBaseVisibility(map, forestOnRef.current)
        for (const undo of printUndo.reverse()) undo()
      }
    })

    return () => {
      gone = true
      onMapRemoveRef.current?.()
      map.remove(); mapRef.current = null
      setMapReady(false); setLoadedMap(null)
      ro.disconnect(); if (raf) cancelAnimationFrame(raf)
      store.getState().setCaptureImage(null)
    }
  }, [mapCfg, store])

  // 세로 배치로 지도가 페이지 스크롤 흐름에 낄 때만 휠 줌을 꺼서, 지도 위에서도 휠이
  // 페이지(바깥) 스크롤로 넘어가게 한다(운용자 보고 2026-10-01).
  useEffect(() => {
    if (!mapReady) return
    const map = mapRef.current
    if (!map) return
    if (disableScrollZoom) map.scrollZoom.disable()
    else map.scrollZoom.enable()
  }, [mapReady, disableScrollZoom])

  // ── Interaction handlers ──────────────────────────────────────────────────

  useEffect(() => {
    if (!mapReady) return
    const container = mapRef.current?.getCanvasContainer()
    if (!container) return

    // Abandon a pending post-drag handoff (see settleNativeHandoff) and restore the
    // native layer right away. Called when a new gesture takes over or the handlers
    // are torn down — leaving the exclude up with no canvas copy would make the
    // shape vanish, so the release always happens, just possibly a beat early.
    const cancelSettle = (map: maplibregl.Map) => {
      if (settleRef.current === null) return
      settleGenRef.current++
      settleRef.current = null
      liveDragRef.current = null
      setDragExclude(map, null)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return
      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return }
      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && e.shiftKey) { e.preventDefault(); redo(); return }
      if ((e.metaKey || e.ctrlKey) && e.key === 'c') { e.preventDefault(); copyShape(); return }
      if ((e.metaKey || e.ctrlKey) && e.key === 'v') { e.preventDefault(); if (canDrawRef.current) pasteShape(); return }   // MDMP port: nothing is placed on a map with nothing to draw
      if (e.key === 'Escape') { cancelDraft(); cursorRef.current = null; return }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const activeVtx = activeVertexRef.current
        const sid = stateRef.current.selectedId
        // 정점 삭제는 단일 선택일 때만 — 다중(그룹) 선택이면 활성 정점이 남아 있어도
        // 그룹 전체 삭제로 간다(else 분기).
        if (activeVtx !== null && sid && stateRef.current.selectedIds.length === 1) {
          const shape = stateRef.current.shapes.find(s => s.id === sid)
          if (shape && supportsVertexAddRemove(shape) && shape.points.length > shapeMinPoints(shape)) {
            snapshotForUndo()
            updateShape(sid, { points: shape.points.filter((_, i) => i !== activeVtx) })
            activeVertexRef.current = null
            setActiveVertexIdx(null)
          }
        } else {
          // Delete the whole selection (single or group).
          const selIds = stateRef.current.selectedIds
          if (selIds.length) { snapshotForUndo(); removeShapes(selIds) }
        }
        return
      }
      // Enter as a power-user shortcut — same as the on-screen "완료" button.
      // finalizeDraft 가 확정 후 select 로 전환한다(도구 종류 무관).
      if (e.key === 'Enter' && IS_MULTI.has(toolRef.current)) {
        cursorRef.current = null; snapshotForUndo(); finalizeDraft()
      }
    }

    const getLonLat = (ev: MouseEvent): LonLat => {
      const map = mapRef.current!
      const { x, y } = getCanvasXY(ev)
      const ll = map.unproject([x, y])
      return [ll.lng, ll.lat]
    }

    const getCanvasXY = (ev: MouseEvent): { x: number; y: number } => {
      const rect = container.getBoundingClientRect()
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top }
    }

    const onClick = (ev: MouseEvent) => {
      // NB: no `map.isMoving()` bail-out. onClick now fires only for a synthesized
      // tap (pointerup with movement < slop), so the pan-end case that guard
      // protected against can't reach here — and on touch a still-finger tap during
      // the map's residual inertia would otherwise be silently dropped (points
      // "not landing"). The tap-vs-drag split in endPointer is the real gate.
      const map = mapRef.current; if (!map) return
      const t = toolRef.current

      if (t === 'select') {
        const { x, y } = getCanvasXY(ev)
        const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }

        // mousedown already handled selection/vertex/scale — onClick must not override it.
        // Only act when mousedown found nothing (empty-space click = deselect).
        if (lastMousedownModeRef.current !== 'none') {
          if (!mouseWasDragRef.current && lastMousedownModeRef.current === 'vertex') {
            const currentSid = stateRef.current.selectedId
            const currentShape = currentSid ? stateRef.current.shapes.find(s => s.id === currentSid) : null
            if (currentShape && supportsVertexEdit(currentShape)) {
              const vtxIdx = hitVertexIndex(currentShape, x, y, project)
              if (vtxIdx >= 0) {
                activeVertexRef.current = vtxIdx
                setActiveVertexIdx(vtxIdx)
                mapRef.current?.triggerRepaint()
              }
            }
          }
          return
        }

        // Empty-space click: deselect — 그룹핑 모드였다면 함께 종료(빈 곳 탭 = 탈출구).
        selectShape(null)
        if (groupingModeRef.current) { groupingModeRef.current = false; setGroupingMode(false) }
        activeVertexRef.current = null
        setActiveVertexIdx(null)
        return
      }

      // 부대 연결선: 부대 부호를 클릭해 앵커로 담는다 — 부대가 아닌 곳은 점을 찍지 않는다.
      // 다점 도구라 확정은 완료/Enter(IS_MULTI), 같은 부대 재클릭은 store 가 무시한다.
      if (t === 'unit_link') {
        const { x, y } = getCanvasXY(ev)
        const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
        const units = hitTestableShapes().filter(sh => sh.type === 'unit')
        const hitId = hitTest(units, x, y, project, symbolZoomScale(map.getZoom()))
        const u = hitId ? units.find(sh => sh.id === hitId) : undefined
        if (!u) return
        if (stateRef.current.draft === null) startDraft()
        appendDraftUnit(u.id, u.points[0])
        return
      }

      // Every click adds a point. Multi-point tools finalize via the on-screen
      // "완료" button (or Enter); N-th-click tools auto-finalize at their cap.
      if (stateRef.current.draft === null) startDraft()
      // frl(화력참조선)은 정확히 2점 — 시작·끝 클릭 후 추가 클릭은 무시하고 "완료"로 확정.
      if (t === 'preset:frl' && (store.getState().draft?.points.length ?? 0) >= 2) return
      // 부대는 둘째 클릭이 방향이다. 같은 자리를 다시 누르면 방향을 두지 않겠다는 뜻이므로
      // 첫 점을 그대로 한 번 더 넣는다 — finalizeDraft 가 이를 한 점짜리(방향 없음)로 만든다.
      const draftNow = store.getState().draft
      if (t === 'unit' && draftNow?.points.length === 1) {
        const here = getCanvasXY(ev)
        const first = mapRef.current!.project(draftNow.points[0] as [number, number])
        if (Math.hypot(first.x - here.x, first.y - here.y) <= 6) {
          appendDraftPoint(draftNow.points[0])
          cursorRef.current = null; snapshotForUndo(); finalizeDraft()
          return
        }
      }
      // MDMP port (tablet — no Enter key): a multi-point drawing also finishes by touch, as in the original editor —
      // tapping the FIRST point again closes an area, tapping the LAST point again (double tap) ends a line. A tap on
      // either before the minimum point count adds nothing.
      if (IS_MULTI.has(t) && draftNow && draftNow.points.length > 0) {
        const here = getCanvasXY(ev)
        const near = (ll: LonLat) => { const p = mapRef.current!.project(ll as [number, number]); return Math.hypot(p.x - here.x, p.y - here.y) <= TAP_FINISH_PX }
        const onFirst = CLOSED_MULTI.has(t) && draftNow.points.length > 1 && near(draftNow.points[0])
        const onLast = near(draftNow.points[draftNow.points.length - 1])
        if (onFirst || onLast) {
          if (draftNow.points.length >= toolMinPoints(t)) { cursorRef.current = null; snapshotForUndo(); finalizeDraft() }
          return
        }
      }
      appendDraftPoint(getLonLat(ev))

      if (IS_MULTI.has(t)) return

      // MDMP 한 번 누르기 (simple): 부대 = 방향 없음 (같은 점 한 번 더) · 원 · 크기/방향이 있는 포인트 = 둘째 점을 오른쪽 48px 에 — 바로 지도에 놓인다
      if (simpleRef.current && isOneTap(t) && (store.getState().draft?.points.length ?? 0) === 1) {
        const d0 = store.getState().draft!.points[0]
        if (t === 'unit') appendDraftPoint(d0)
        else { const p0 = map.project([d0[0], d0[1]]); const ll = map.unproject([p0.x + 48, p0.y]); appendDraftPoint([ll.lng, ll.lat] as LonLat) }
        cursorRef.current = null; snapshotForUndo(); finalizeDraft()
        return
      }
      const finalizeAt = FINALIZE_AT[t]
      const newLen = store.getState().draft?.points.length ?? 0

      // N-th-click 도구는 상한에 도달하면 자동 확정. finalizeDraft 가 확정 후 select 로
      // 전환하므로(도구 종류 무관), label 도 확정되면 인스펙터가 자동 포커스돼 텍스트
      // 입력으로 이어진다.
      if (finalizeAt && finalizeAt > 0 && newLen >= finalizeAt) {
        cursorRef.current = null; snapshotForUndo(); finalizeDraft()
      }
    }

    // drag for moving/editing shapes
    const onMouseDown = (ev: MouseEvent) => {
      // 왼쪽 단추만 그리기·고르기를 움직인다. 오른쪽 단추는 메뉴를 부르는 자리라
      // 여기서 선택을 건드리면 메뉴가 열릴 때 이미 아무것도 안 골라져 있다.
      if (ev.button !== 0) return
      const t = toolRef.current
      if (t !== 'select') return
      mouseWasDragRef.current = false
      lastMousedownModeRef.current = 'none'
      const { x, y } = getCanvasXY(ev)
      const map = mapRef.current!
      // This gesture owns the exclude from here on — a handoff still in flight must
      // not release the filter this mousedown is about to install.
      cancelSettle(map)
      const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
      const ll = map.unproject([x, y])
      const startLL: LonLat = [ll.lng, ll.lat]
      const startPx = { x, y }

      const currentSid = stateRef.current.selectedId
      const selShape = currentSid ? stateRef.current.shapes.find(s => s.id === currentSid) : null
      // 고정한 도형은 아래 편집 손잡이(정점·너비·표기·회전)를 아예 내주지 않는다.
      const currentShape = selShape?.locked ? null : selShape

      // 0. Designation marker on the selected line (wins over vertex/body)
      if (currentShape && currentShape.type === 'line' && currentShape.markers?.length) {
        const mIdx = hitMarkerIndex(currentShape, x, y, project)
        if (mIdx >= 0) {
          lastMousedownModeRef.current = 'marker'
          setActiveMarkerIdx(mIdx)
          dragRef.current = { mode: 'marker', shapeId: currentSid!, markerId: currentShape.markers[mIdx].id }
          wasDragPanEnabledRef.current = map.dragPan.isEnabled()
          map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
          return
        }
      }

      // 1. Rotate handle (circle at top-center of bbox)
      if (currentShape && supportsTransform(currentShape)) {
        const bbox = pixelBbox(currentShape, project)
        const rh = rotateHandlePos(bbox)
        if (Math.hypot(rh.x - x, rh.y - y) <= 10) {
          const centroidLL = lonLatCentroid(currentShape.points)
          const centroidPx = project(centroidLL)
          lastMousedownModeRef.current = 'rotate'
          dragRef.current = {
            mode: 'rotate', shapeId: currentSid!, startLL,
            startPoints: currentShape.points.map(p => [...p] as LonLat),
            rotateCentroidPx: { x: centroidPx.x, y: centroidPx.y },
            rotateCentroidLL: centroidLL,
            rotateStartAngle: Math.atan2(y - centroidPx.y, x - centroidPx.x),
          }
          setDragExclude(map, [currentSid!])
          wasDragPanEnabledRef.current = map.dragPan.isEnabled()
          map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
          return
        }
      }

      // 2. Scale handle (outset corners of bounding box)
      if (currentShape && supportsTransform(currentShape)) {
        const bbox = pixelBbox(currentShape, project)
        const corner = hitScaleCorner(bbox, x, y)
        if (corner) {
          const centroidPx = project(lonLatCentroid(currentShape.points))
          lastMousedownModeRef.current = 'scale'
          dragRef.current = {
            mode: 'scale', shapeId: currentSid!, startLL,
            startPoints: currentShape.points.map(p => [...p] as LonLat),
            scaleCentroidPx: { x: centroidPx.x, y: centroidPx.y },
            scaleStartPointsPx: currentShape.points.map(p => { const px = project(p); return { x: px.x, y: px.y } }),
            scaleStartDistPx: Math.hypot(x - centroidPx.x, y - centroidPx.y) || 1,
          }
          setDragExclude(map, [currentSid!])
          wasDragPanEnabledRef.current = map.dragPan.isEnabled()
          map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
          return
        }

        // 3. Vertex handle
        if (supportsVertexEdit(currentShape)) {
          const vtxIdx = hitVertexIndex(currentShape, x, y, project)
          if (vtxIdx >= 0) {
            lastMousedownModeRef.current = 'vertex'
            activeVertexRef.current = vtxIdx
            setActiveVertexIdx(vtxIdx)
            dragRef.current = {
              mode: 'vertex', shapeId: currentSid!, startLL,
              startPoints: currentShape.points.map(p => [...p] as LonLat),
              vertexIndex: vtxIdx, startPx,
            }
            setDragExclude(map, [currentSid!])
            wasDragPanEnabledRef.current = map.dragPan.isEnabled()
            map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
            return
          }
        }

        // 3.5 Midpoint "+" handle → insert a vertex at the cursor, then drag it.
        // One press-drag adds and positions the point (click alone drops it at the
        // segment midpoint). Replaces the obscure Shift+double-click gesture.
        if (supportsVertexAddRemove(currentShape)) {
          const insertAt = hitMidpointIndex(currentShape, x, y, project)
          if (insertAt >= 0) {
            const newPoints = currentShape.points.map(p => [...p] as LonLat)
            newPoints.splice(insertAt, 0, [...startLL] as LonLat)
            snapshotForUndo()
            updateShape(currentSid!, { points: newPoints })
            // One gesture = one undo: suppress the drag's own first-move snapshot.
            mouseWasDragRef.current = true
            lastMousedownModeRef.current = 'vertex'
            activeVertexRef.current = insertAt
            setActiveVertexIdx(insertAt)
            dragRef.current = {
              mode: 'vertex', shapeId: currentSid!, startLL,
              startPoints: newPoints, vertexIndex: insertAt, startPx,
            }
            setDragExclude(map, [currentSid!])
            wasDragPanEnabledRef.current = map.dragPan.isEnabled()
            map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
            return
          }
        }
      }

      // 3.5 Width handle (aoa/avoap band edge) — before body so the on-edge
      // handle wins over the band's bbox hit.
      if (currentShape && hitWidthHandle(currentShape, x, y, project)) {
        lastMousedownModeRef.current = 'width'
        dragRef.current = { mode: 'width', shapeId: currentSid! }
        setDragExclude(map, [currentSid!])
        wasDragPanEnabledRef.current = map.dragPan.isEnabled()
        map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
        return
      }

      // 4. Shape body
      const hit = hitTest(hitTestableShapes(), x, y, project, symbolZoomScale(map.getZoom()))
      if (hit) {
        lastMousedownModeRef.current = 'shape'
        activeVertexRef.current = null
        setActiveVertexIdx(null)

        // 다중선택 담기/빼기 — 그룹핑 모드의 탭, 또는 데스크톱의 Shift+클릭.
        // 담는 동안 이동은 안 함(묶을 대상을 고르는 단계).
        if (groupingModeRef.current || ev.shiftKey) {
          toggleInSelection(hit)
          ev.preventDefault(); ev.stopPropagation()
          return
        }

        // Normal press: if the hit is already in the selection, keep it and drag the
        // whole set (move a group / ad-hoc multi-selection). Otherwise select the hit —
        // group-expanded — and drag that. Both compute the moving member set locally
        // (store selection updates a render later).
        // 고정한 도형은 고르기만 되고 옮겨지지 않는다.
        if (stateRef.current.shapes.find(s => s.id === hit)?.locked) {
          selectShape(hit)
          ev.preventDefault(); ev.stopPropagation()
          return
        }

        const already = stateRef.current.selectedIds
        const byId = new Map(stateRef.current.shapes.map(sh => [sh.id, sh]))
        // MDMP: locked members (고정 · reference layers) of a mixed selection stay where they are
        const dragIds = (already.includes(hit) ? already : expandGroups(stateRef.current.shapes, [hit])).filter(id => !byId.get(id)?.locked)
        if (!already.includes(hit)) selectShape(hit)
        const members = dragIds
          .map(id => byId.get(id))
          .filter((sh): sh is OverlayShape => !!sh)
          .map(sh => ({ id: sh.id, startPoints: sh.points.map(p => [...p] as LonLat) }))
        dragRef.current = { mode: 'shape', shapeId: hit, startLL, startPx, members }
        setDragExclude(map, dragIds)
        wasDragPanEnabledRef.current = map.dragPan.isEnabled()
        map.dragPan.disable(); ev.preventDefault(); ev.stopPropagation()
      }
    }

    // Stash the newest drag geometry for the canvas and request a repaint — no
    // store write (that would re-render React every frame). MapLibre coalesces
    // repaints to one GL render per frame; drawScene folds this onto the shape.
    // Committed to the store on mouseUp.
    const commitLiveDrag = (patches: Map<string, Partial<OverlayShape>>) => {
      liveDragRef.current = patches
      mapRef.current?.triggerRepaint()
    }
    // Single-shape convenience — wraps one {id,patch} into the live-drag map.
    const commitLiveDrag1 = (id: string, patch: Partial<OverlayShape>) =>
      commitLiveDrag(new Map([[id, patch]]))

    const onMouseMove = (ev: MouseEvent) => {
      const map = mapRef.current
      // rubber-band: cursorRef doesn't go through zustand so needs manual repaint
      if (stateRef.current.draft && toolRef.current !== 'select') {
        const { x, y } = getCanvasXY(ev)
        cursorRef.current = { x, y }
        map?.triggerRepaint()
      }
      const drag = dragRef.current
      const { x: mx, y: my } = getCanvasXY(ev)

      if (!drag || !map) {
        // cursor feedback when hovering in select mode
        if (toolRef.current === 'select' && map) {
          const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
          const sid = stateRef.current.selectedId
          const sel = sid ? stateRef.current.shapes.find(s => s.id === sid) : null
          if (sel && supportsVertexAddRemove(sel) && hitMidpointIndex(sel, mx, my, project) >= 0) {
            container.style.cursor = 'copy'   // over a "+" handle → add-vertex affordance
          } else {
            const hovered = hitTest(hitTestableShapes(), mx, my, project, symbolZoomScale(map.getZoom()))
            container.style.cursor = hovered ? 'move' : ''
          }
        }
        return
      }
      if (!mouseWasDragRef.current) { snapshotForUndo() }
      mouseWasDragRef.current = true
      container.style.cursor = 'grabbing'

      const ll = map.unproject([mx, my])
      const currentLL: LonLat = [ll.lng, ll.lat]

      if (drag.mode === 'rotate') {
        const cp = drag.rotateCentroidPx
        const a0 = drag.rotateStartAngle
        let theta = Math.atan2(my - cp.y, mx - cp.x) - a0
        // Normalize to [-π, π] to prevent ±2π jump when mouse crosses the ±π boundary.
        if (theta > Math.PI) theta -= 2 * Math.PI
        else if (theta < -Math.PI) theta += 2 * Math.PI
        rotateThetaRef.current = theta
        // pitch 독립 Mercator 평면에서 강체 회전 — 화면 픽셀 회전 후 unproject 하면 3D
        // 원근 때문에 순수 회전인데도 지상 크기가 커진다(회전=길어짐 버그).
        const newPoints = rotatePointsMercator(drag.startPoints, drag.rotateCentroidLL, theta)
        commitLiveDrag1(drag.shapeId, { points: newPoints })
      } else if (drag.mode === 'vertex') {
        const newPoints = drag.startPoints.map(p => [...p] as LonLat)
        newPoints[drag.vertexIndex] = currentLL
        commitLiveDrag1(drag.shapeId, { points: newPoints })
      } else if (drag.mode === 'marker') {
        const shape = stateRef.current.shapes.find(s => s.id === drag.shapeId)
        if (shape && shape.type === 'line') {
          const project = (l: LonLat) => { const p = map.project([l[0], l[1]]); return { x: p.x, y: p.y } }
          const t = dropFractionOnLine(shape, mx, my, project)
          if (t !== null) {
            const markers = (shape.markers ?? []).map(m => m.id === drag.markerId ? { ...m, t } : m)
            commitLiveDrag1(drag.shapeId, { markers })
          }
        }
      } else if (drag.mode === 'width') {
        // Perpendicular distance cursor↔centerline, measured in ground meters
        // (unproject both ends) so the set width matches the draped band.
        const shape = stateRef.current.shapes.find(s => s.id === drag.shapeId)
        if (shape && shape.type === 'preset') {
          const project = (l: LonLat) => { const p = map.project([l[0], l[1]]); return { x: p.x, y: p.y } }
          const near = nearestPointOnPolyline(shape.points.map(project), mx, my)
          if (near) {
            const nll = map.unproject([near.x, near.y])
            const halfM = geoDistance([nll.lng, nll.lat], currentLL)
            const w = Math.min(20000, Math.max(20, Math.round(halfM * 2)))
            updateShape(drag.shapeId, { width_m: w } as Partial<OverlayShape>)
          }
        }
      } else if (drag.mode === 'scale') {
        const cp = drag.scaleCentroidPx
        const ratio = Math.hypot(mx - cp.x, my - cp.y) / drag.scaleStartDistPx
        if (ratio > 0.01) {
          const newPoints = drag.scaleStartPointsPx.map(px => {
            const ll = map.unproject([cp.x + (px.x - cp.x) * ratio, cp.y + (px.y - cp.y) * ratio])
            return [ll.lng, ll.lat] as LonLat
          })
          commitLiveDrag1(drag.shapeId, { points: newPoints })
        }
      } else {
        // mode === 'shape': translate every group member by the same pixel delta →
        // re-project per point (avoids Mercator degree distortion). Single drag = 1 member.
        const dx = mx - drag.startPx.x, dy = my - drag.startPx.y
        const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
        const patches = new Map<string, Partial<OverlayShape>>()
        for (const m of drag.members) {
          const newPoints = m.startPoints.map(p => {
            const px = project(p)
            const ll = map.unproject([px.x + dx, px.y + dy])
            return [ll.lng, ll.lat] as LonLat
          })
          patches.set(m.id, { points: newPoints })
        }
        commitLiveDrag(patches)
      }
    }

    // Double-click a line → drop a designation marker; double-click the edge of
    // another selected editable shape → insert a vertex.
    const onDblClick = (ev: MouseEvent) => {
      if (toolRef.current !== 'select') return
      const map = mapRef.current; if (!map) return
      const { x, y } = getCanvasXY(ev)
      const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
      // Prefer the current selection, but fall back to a hit-test so a double-click
      // drops a marker on a line that wasn't single-clicked first (selectedId lags
      // a render behind the pointer events).
      let currentShape = stateRef.current.selectedId
        ? stateRef.current.shapes.find(s => s.id === stateRef.current.selectedId) ?? null
        : null
      if (!currentShape) {
        const hitId = hitTest(hitTestableShapes(), x, y, project, symbolZoomScale(map.getZoom()))
        currentShape = hitId ? stateRef.current.shapes.find(s => s.id === hitId) ?? null : null
        if (currentShape) selectShape(currentShape.id)
      }
      if (!currentShape) return
      // On a line, plain double-click drops a designation marker; hold Shift to
      // insert a vertex instead (the legacy gesture).
      if (currentShape.type === 'line' && !ev.shiftKey) {
        const t = dropFractionOnLine(currentShape, x, y, project)
        if (t !== null) {
          const markers = [...(currentShape.markers ?? []), { id: makeMarkerId(), t, echelon: '16', leftLabel: '', rightLabel: '' }]
          snapshotForUndo()
          updateShape(currentShape.id, { markers })
          setActiveMarkerIdx(markers.length - 1)
          ev.stopPropagation()
        }
        return
      }
      if (!supportsVertexAddRemove(currentShape)) return
      const insertIdx = hitEdgeIndex(currentShape, x, y, project)
      if (insertIdx >= 0) {
        const { x: dx, y: dy } = getCanvasXY(ev)
        const ll = map.unproject([dx, dy])
        const newPts = [...currentShape.points]
        newPts.splice(insertIdx, 0, [ll.lng, ll.lat])
        snapshotForUndo()
        updateShape(currentShape.id, { points: newPts })
        ev.stopPropagation()
      }
    }

    // Push shapes to the native layer. Routed through nativeVisibleShapes(+layers)
    // like the canonical effect so a shape on a dimmed/hidden plan layer stays
    // dimmed/hidden after the drag (a no-move click-select never re-fires the
    // effect to correct it).
    const pushNative = (map: maplibregl.Map, shapes: OverlayShape[]) => setNativeOverlayData(
      map,
      { overlay_id: overlayId, shapes: nativeVisibleShapes(shapes, stateRef.current.layers) },
      stateRef.current.layers,
    )

    // Hand the dragged shape back to the native layer without a visible seam.
    // Both halves of the release are worker round-trips, so they have to be ordered:
    //   1. push the drop geometry and WAIT — until the worker has it, any reload
    //      would rebuild the pre-drag position (that was the ~0.4s snap-back).
    //   2. only then release the exclude; its own reload now yields the drop
    //      position, and the canvas copy covers the gap until the map goes idle.
    // The canvas copy is dropped last: overdrawing the native line for a frame or
    // two is invisible, dropping it early is a blink.
    const settleNativeHandoff = async (map: maplibregl.Map, shapeIds: string[], finalShapes: OverlayShape[]) => {
      const gen = ++settleGenRef.current
      settleRef.current = new Set(shapeIds)
      // A worker failure must not strand the shape as canvas-only with the exclude
      // still up — fall through and release on the same path as success.
      try { await pushNative(map, finalShapes) } catch { /* release anyway */ }
      if (settleGenRef.current !== gen) return   // superseded by a newer drag
      setDragExclude(map, null)
      map.triggerRepaint()
      // 'idle' = the exclude's own reload has landed. Backstop the wait: a map kept
      // busy by continuous interaction may not idle for a long time, and the canvas
      // copy must not outlive the drag indefinitely.
      await new Promise<void>(done => {
        const timer = window.setTimeout(() => { map.off('idle', onIdle); done() }, 2000)
        const onIdle = () => { window.clearTimeout(timer); done() }
        map.once('idle', onIdle)
      })
      if (settleGenRef.current !== gen) return
      settleRef.current = null
      liveDragRef.current = null
      // The native-sync effect was suppressed while settling; if the store moved on
      // in the meantime (edit panel, undo), push that now.
      if (stateRef.current.shapes !== finalShapes) pushNative(map, stateRef.current.shapes)
      map.triggerRepaint()
    }

    // Fix 7: reset drag state on window blur (tab-switch with button held)
    const onMouseUp = () => {
      if (dragRef.current) {
        const drag = dragRef.current
        const { mode } = drag
        // Every shape moved by this gesture (a group drag moves all its members).
        const draggedIds = mode === 'shape' ? drag.members.map(m => m.id) : [drag.shapeId]
        if (mode === 'rotate') rotateThetaRef.current = 0
        if (wasDragPanEnabledRef.current) mapRef.current?.dragPan.enable()
        dragRef.current = null
        container.style.cursor = ''
        // Commit the drag's final geometry to the store (the drag only touched the
        // ref). stateRef only re-syncs after the next render, so set it now too —
        // else the repaint from setNativeOverlayData below draws the stale position.
        // A group drag commits all members in ONE updateShapes → one undo, one render.
        const live = liveDragRef.current
        const finalShapes = live
          ? stateRef.current.shapes.map(sh => live.has(sh.id) ? { ...sh, ...live.get(sh.id) } as OverlayShape : sh)
          : stateRef.current.shapes
        if (live) {
          updateShapes([...live].map(([id, patch]) => ({ id, patch })))
          stateRef.current = { ...stateRef.current, shapes: finalShapes }
        }
        const map = mapRef.current
        if (!map) { liveDragRef.current = null; return }
        // Marker drags never setDragExclude'd the line and never moved its geometry,
        // so the native layer is already correct — nothing to hand back.
        if (mode === 'marker') {
          liveDragRef.current = null
          pushNative(map, finalShapes)
          return
        }
        settleNativeHandoff(map, draggedIds, finalShapes)
      }
    }

    // Box-select release: select every VISIBLE shape whose pixel bbox overlaps the
    // rect (그룹은 전체로 확장). additive=shift → 기존 선택에 합침. 데스크톱 전용 경로.
    const finishMarquee = (mq: { x0: number; y0: number; x1: number; y1: number; additive: boolean }) => {
      const map = mapRef.current; if (!map) return
      const x0 = Math.min(mq.x0, mq.x1), y0 = Math.min(mq.y0, mq.y1)
      const x1 = Math.max(mq.x0, mq.x1), y1 = Math.max(mq.y0, mq.y1)
      // A too-small rect = a stray click, not a box — leave the selection unchanged.
      if (x1 - x0 < 3 && y1 - y0 < 3) return
      const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
      const visLayers = new Set(stateRef.current.layers.filter(l => l.visible).map(l => l.id))
      const hits: string[] = []
      for (const sh of resolveUnitLinks(stateRef.current.shapes)) {
        if (sh.hidden) continue                              // 감춘 도형은 제외
        if (sh.layer && !visLayers.has(sh.layer)) continue   // 숨긴 레이어 도형은 제외
        if (displaceRef.current?.has(sh.id)) continue        // 표시만 옮긴 도형은 제외(원래 자리는 빈 칸)
        const b = pixelBbox(sh, project)
        if (b.maxX >= x0 && b.minX <= x1 && b.maxY >= y0 && b.minY <= y1) hits.push(sh.id)
      }
      setSelection(hits, mq.additive)
    }

    // ── Pointer wrappers — unify mouse + touch + pen ─────────────────────────
    // The gesture handlers above were mouse-only (mousedown/move/up/click). Touch
    // fires no such events during a drag, so every drag-based edit (move / scale /
    // rotate / vertex / marker / width) fell through to MapLibre as a map pan.
    // Pointer events cover all three input types; the handlers are reused verbatim
    // (PointerEvent extends MouseEvent), with tap-vs-drag synthesized here.
    // touch-action:none tells the browser not to hijack the drag for native
    // scroll/zoom — same as MapLibre already wants for its own canvas.
    container.style.touchAction = 'none'
    // Movement (px) below which a press→release counts as a tap. Touch needs a
    // looser threshold than a mouse — a fingertip rolls several px on a "still" tap,
    // and 8px dropped many legitimate point placements on a tablet.
    // MDMP (태블릿 펜 · 교관 2026-10-30 「펜으로 에디터가 안 그려져」): 펜 끝도 누르는 동안 미끄러진다 (S Pen · Apple Pencil 8 ~ 15px) — 8px 이면 누름이 끌기로 읽혀 아무것도 안 놓였다
    const tapSlop = (ev: PointerEvent) => (ev.pointerType === 'mouse' ? 8 : 24)
    // 터치 롱프레스(≈500ms 무이동) → 다중선택 모드 진입. 타이머는 이동·손 뗌·취소가 끊는다.
    let longPressTimer: number | null = null
    let longPressFired = false

    const onPointerDown = (ev: PointerEvent) => {
      // Once a gesture owns a handle or marquee, ignore extra pointers so it can't jump.
      if ((dragRef.current || marqueeRef.current) && ev.pointerId !== activePointerIdRef.current) return
      activePointerIdRef.current = ev.pointerId
      downPosRef.current = { x: ev.clientX, y: ev.clientY }
      onMouseDown(ev)
      // onMouseDown installs dragRef + disables dragPan ONLY when it grabbed a
      // handle/shape. If it did, take over the pointer stream and mute two-finger
      // zoom/rotate so the map doesn't fight the drag. Empty-space / draw-tool
      // presses leave the map free to pan & zoom with touch, exactly as before.
      if (dragRef.current) {
        gestureCapturedRef.current = true
        try { container.setPointerCapture(ev.pointerId) } catch { /* unsupported */ }
        mapRef.current?.touchZoomRotate.disable()
        // 터치로 부대를 꾹 누르면(무이동 500ms) 다중선택 모드 — 끌기는 안전 해제(onMouseUp:
        // 무이동이라 지오메트리 원위치, dragPan·native 제외 원복). 누른 부대는 press 에서
        // 이미 선택돼 있어 그대로 첫 항목이 된다.
        if (ev.pointerType === 'touch' && toolRef.current === 'select'
            && !groupingModeRef.current && dragRef.current.mode === 'shape') {
          longPressFired = false
          longPressTimer = window.setTimeout(() => {
            longPressTimer = null
            if (dragRef.current?.mode !== 'shape') return
            onMouseUp()
            longPressFired = true
            groupingModeRef.current = true
            setGroupingMode(true)
            try { navigator.vibrate?.(30) } catch { /* 미지원 브라우저 */ }
            mapRef.current?.triggerRepaint()
          }, 500)
        }
        return
      }
      // Box-select (marquee) — 마우스로 빈 곳(lastMousedownMode==='none')을 드래그하면
      // 사각형 안 도형을 한 번에 담는다(항상 누적). 발동 조건 둘: ① '그룹 만들기' 모드의
      // plain 드래그, ② 일반 선택 모드의 Shift+드래그(지도 팬은 plain 드래그 그대로).
      // 터치는 빈 곳 드래그가 지도 이동이라 대상 아님 — 부대까지 스크롤 후 탭으로 담는다.
      const mmap = mapRef.current
      if (mmap && ev.pointerType === 'mouse' && toolRef.current === 'select'
          && (groupingModeRef.current || ev.shiftKey)
          && lastMousedownModeRef.current === 'none'
          && !store.getState().draft) {
        const { x, y } = getCanvasXY(ev)
        marqueeRef.current = { x0: x, y0: y, x1: x, y1: y, additive: true }
        gestureCapturedRef.current = true
        wasDragPanEnabledRef.current = mmap.dragPan.isEnabled()
        mmap.dragPan.disable()
        try { container.setPointerCapture(ev.pointerId) } catch { /* unsupported */ }
        ev.preventDefault()
        return
      }
      // Unit tool, aiming the heading: the position point is down, this next
      // gesture sets direction. Freeze the map + capture so a press-drag previews
      // the arrow (onMouseMove updates cursorRef → drawScene) instead of panning;
      // endPointer commits the 2nd point on release whether it was a tap or a drag.
      const draft = store.getState().draft
      if (toolRef.current === 'unit' && draft && draft.points.length === 1 && mapRef.current) {
        unitAimRef.current = true
        gestureCapturedRef.current = true
        wasDragPanEnabledRef.current = mapRef.current.dragPan.isEnabled()
        mapRef.current.dragPan.disable()
        mapRef.current.touchZoomRotate.disable()
        try { container.setPointerCapture(ev.pointerId) } catch { /* unsupported */ }
      }
    }

    const onPointerMove = (ev: PointerEvent) => {
      if ((dragRef.current || marqueeRef.current) && ev.pointerId !== activePointerIdRef.current) return
      if (longPressTimer !== null && downPosRef.current) {
        const moved = Math.hypot(ev.clientX - downPosRef.current.x, ev.clientY - downPosRef.current.y)
        if (moved >= tapSlop(ev)) { clearTimeout(longPressTimer); longPressTimer = null }
      }
      if (marqueeRef.current) {
        const { x, y } = getCanvasXY(ev)
        marqueeRef.current = { ...marqueeRef.current, x1: x, y1: y }
        mapRef.current?.triggerRepaint()
        return
      }
      onMouseMove(ev)
    }

    const endPointer = (ev: PointerEvent, tap: boolean) => {
      if (activePointerIdRef.current !== null && ev.pointerId !== activePointerIdRef.current) return
      if (longPressTimer !== null) { clearTimeout(longPressTimer); longPressTimer = null }
      // 롱프레스가 이미 발동한 손 뗌: onMouseUp 은 타이머에서 실행됐고 탭 의미도 없다 —
      // 캡처/줌만 원복하고 끝(탭으로 처리하면 방금 담은 부대가 도로 빠진다).
      if (longPressFired) {
        longPressFired = false
        if (gestureCapturedRef.current) {
          gestureCapturedRef.current = false
          mapRef.current?.touchZoomRotate.enable()
          try { container.releasePointerCapture(ev.pointerId) } catch { /* ignore */ }
        }
        activePointerIdRef.current = null
        downPosRef.current = null
        return
      }
      // Box-select release — commit the marquee selection, clean up, never a tap.
      const mq = marqueeRef.current
      if (mq) {
        marqueeRef.current = null
        finishMarquee(mq)
        if (wasDragPanEnabledRef.current) mapRef.current?.dragPan.enable()
        if (gestureCapturedRef.current) {
          gestureCapturedRef.current = false
          try { container.releasePointerCapture(ev.pointerId) } catch { /* ignore */ }
        }
        mapRef.current?.triggerRepaint()
        activePointerIdRef.current = null
        downPosRef.current = null
        return
      }
      const aiming = unitAimRef.current
      onMouseUp()  // commits any drag + re-enables dragPan (select-grab path)
      // A press→release that barely moved is a tap: run the old click semantics
      // (draw-tool point add, or select-mode deselect / vertex activate). A drag
      // (moved ≥ slop) already committed in onMouseUp and must not also deselect —
      // EXCEPT the unit heading gesture, where the drag *is* the 2nd point (aim).
      if (tap) {
        const d = downPosRef.current
        const moved = d ? Math.hypot(ev.clientX - d.x, ev.clientY - d.y) : Infinity
        if (moved < tapSlop(ev) || aiming) onClick(ev)
      }
      if (aiming && wasDragPanEnabledRef.current) mapRef.current?.dragPan.enable()
      unitAimRef.current = false
      if (gestureCapturedRef.current) {
        gestureCapturedRef.current = false
        mapRef.current?.touchZoomRotate.enable()
        try { container.releasePointerCapture(ev.pointerId) } catch { /* ignore */ }
      }
      activePointerIdRef.current = null
      downPosRef.current = null
    }
    const onPointerUp = (ev: PointerEvent) => endPointer(ev, true)
    // Cancel (OS gesture / palm rejection): commit + clean up, never a tap.
    const onPointerCancel = (ev: PointerEvent) => endPointer(ev, false)

    // Fix 7: reset drag on window blur (tab-switch with pointer held) — also
    // restore map zoom/rotate and clear pointer bookkeeping.
    const onBlur = () => {
      if (longPressTimer !== null) { clearTimeout(longPressTimer); longPressTimer = null }
      longPressFired = false
      if (marqueeRef.current) {
        marqueeRef.current = null
        if (wasDragPanEnabledRef.current) mapRef.current?.dragPan.enable()
      }
      onMouseUp()
      if (unitAimRef.current && wasDragPanEnabledRef.current) mapRef.current?.dragPan.enable()
      unitAimRef.current = false
      if (gestureCapturedRef.current) {
        gestureCapturedRef.current = false
        mapRef.current?.touchZoomRotate.enable()
      }
      activePointerIdRef.current = null
      downPosRef.current = null
    }

    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onBlur)  // Fix 7
    container.addEventListener('dblclick', onDblClick)
    container.addEventListener('pointerdown', onPointerDown)
    container.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      container.removeEventListener('dblclick', onDblClick)
      container.removeEventListener('pointerdown', onPointerDown)
      container.removeEventListener('pointermove', onPointerMove)
      // Nothing left to draw the canvas copy once these handlers are gone.
      if (mapRef.current) cancelSettle(mapRef.current)
    }
  }, [mapReady, startDraft, appendDraftPoint, appendDraftUnit, finalizeDraft, cancelDraft, selectShape, toggleInSelection, setSelection, updateShape, updateShapes, removeShape, removeShapes, setTool, snapshotForUndo, undo, redo, copyShape, pasteShape, store])

  // ── UI state ──────────────────────────────────────────────────────────────

  // 인스펙터는 정확히 1개 선택일 때만 — 다중(그룹) 선택은 이동/삭제/복사 전용이라
  // 선택 액션 바(아래)가 담당한다.
  const selectedShape = selectedIds.length === 1 ? (shapes.find(s => s.id === selectedIds[0]) ?? null) : null
  const selectedGroup = (() => {
    if (selectedIds.length < 2) return null
    const g = collectGroups(shapes).find(g => g.members.length === selectedIds.length && g.members.every(m => selectedIds.includes(m.id)))
    return g ?? null
  })()
  // MDMP port: tablet — a left pane (레이어 · 그룹 · 보관함 · 도구 서랍) and the right 세부 속성 칸 never show together, at any
  // width. A new selection closes the left pane (the properties of what was just picked win); while a left pane is open, or a
  // drawing tool is in use (다른 작업 중), the right one waits.
  const leftPaneOpen = objectsOpen || groupsOpen || archiveOpen || orbatOpen || importOpen || !!drawerKey
  const rightPaneId = selectedShape?.id ?? selectedGroup?.id ?? null
  useEffect(() => {
    if (rightPaneId && leftPaneOpen && !justPlacedRef.current.has(rightPaneId)) openPane(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rightPaneId])
  const showRightPane = !leftPaneOpen && tool === 'select'
  // 선택이 그룹을 걸치면 '풀기' 노출.
  const canUngroup = selectedIds.some(id => { const sh = shapes.find(s => s.id === id); return !!sh?.group })

  const insertMidpoint = (insertIdx: number) => {
    if (!selectedShape) return
    const pts = selectedShape.points
    // 자리 계산은 geometry.insertVertexPoint(열린 도형 양끝은 연장, 나머지는 중점).
    const newPt = insertVertexPoint(selectedShape, insertIdx)
    const at = Math.min(Math.max(insertIdx, 0), pts.length)
    const newPts = [...pts]
    newPts.splice(at, 0, newPt)
    snapshotForUndo()
    updateShape(selectedShape.id, { points: newPts })
    activeVertexRef.current = at
    setActiveVertexIdx(at)
    mapRef.current?.triggerRepaint()
  }

  // 도형 한 벌의 무게중심 — 보관해 둔 것을 다른 자리로 옮겨 앉힐 때의 기준점.
  const centroidOf = (list: OverlayShape[]): LonLat => {
    const pts = list.flatMap(sh => sh.points)
    const n = pts.length || 1
    return [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n]
  }

  // 도구·병과를 지도 한 자리(캔버스 px)에 기본 크기로 앉힌다 — 끌어다 놓기와 보관함
  // 클릭이 같은 길을 쓴다.
  const placeToolAt = (payload: string, at: { x: number; y: number }) => {
    const map = mapRef.current
    if (!map || !canDraw) return   // MDMP port: view-only / select-only maps place nothing
    const st = store.getState()
    st.snapshotForUndo()
    const dropped: ToolId = payload.startsWith('branch:') ? 'unit' : (payload as ToolId)
    if (payload.startsWith('branch:')) st.setUnitConfig({ ...st.unitConfig, branch: payload.slice(7) })
    st.setTool(dropped)
    // 부대 연결선은 좌표로 앉힐 게 없다(앵커=부대 부호) — 끌어다 놓기는 도구 선택까지만.
    if (dropped === 'unit_link') return
    const pts = dropPoints(dropped, at, (p) => {
      const ll = map.unproject([p.x, p.y])
      return [ll.lng, ll.lat]
    })
    pts.forEach((pt) => st.appendDraftPoint(pt))
    st.finalizeDraft()
  }

  // 보관해 둔 도형·그룹을 꺼낸다. at 이 있으면 그 자리로 옮겨 앉히고(끌어다 놓기), 없으면
  // 담아 둔 그 자리 그대로 앉힌 뒤 지도를 그리로 옮긴다 — 화면 밖이면 앉은 것을 못 본다.
  const placeKept = (key: string, at?: { x: number; y: number }) => {
    const map = mapRef.current
    const item = getArchivedShape(key)
    if (!map || !item || !canDraw) return   // MDMP port: view-only / select-only maps place nothing
    const c = centroidOf(item.shapes)
    if (at) {
      const to = map.unproject([at.x, at.y])
      placeShapes(item.shapes, [to.lng - c[0], to.lat - c[1]])
      return
    }
    placeShapes(item.shapes)
    map.easeTo({ center: [c[0], c[1]], duration: 400 })
  }

  // 자리가 없는 것(도구·병과)은 지금 보는 지도의 가운데에 앉힌다 — 보관함 4항의 '자주
  // 사용하는 오브젝트'.
  const placeAtMapCenter = (payload: string) => {
    const box = mapContainerRef.current
    if (!box || !canDraw) return   // MDMP port
    const rect = box.getBoundingClientRect()
    placeToolAt(payload, { x: rect.width / 2, y: rect.height / 2 })
  }

  // 레이어·그룹 목록에서 한 줄을 누르면 고르고, 그것이 부대 부호면 지도를 그 자리 가운데로
  // 옮긴다(운용자 요청 2026-09-11 — 목록에서 부대를 찾아 눌렀는데 어디 있는지 안 보인다).
  const flyToUnit = (id: string) => {
    const sh = stateRef.current.shapes.find(s => s.id === id)
    if (sh?.type === 'unit' && sh.points[0]) mapRef.current?.easeTo({ center: [sh.points[0][0], sh.points[0][1]], duration: 300 })
  }
  const selectFromList = (ids: string[]) => {
    setSelection(ids)
    if (ids.length === 1) flyToUnit(ids[0])
  }
  // 도형 한 줄 클릭 — 그룹째 부풀리지 않고 그 도형만(selectExact, 개별 속성 접근), Shift 면 선택에 더한다.
  const selectRowFromList = (id: string, additive: boolean) => {
    if (additive) { toggleInSelection(id); return }
    selectExact(id)
    flyToUnit(id)
  }

  // 서랍·보관함에서 끌어다 지도에 떨군다. 떨군 자리에 기본 크기 도형이 통째로 앉고,
  // 그 뒤는 종전대로 정점을 잡아 고친다. 앉히는 길은 클릭 배치와 같다.
  const handleToolDrop = (e: React.DragEvent) => {
    const payload = e.dataTransfer.getData(DROP_MIME)
    if (!payload || !canDraw) return   // MDMP port: nothing drops onto a view-only / select-only map
    e.preventDefault()
    const box = mapContainerRef.current
    if (!box) return
    const rect = box.getBoundingClientRect()
    const at = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    if (payload.startsWith('kept:')) { placeKept(payload.slice(5), at); return }
    placeToolAt(payload, at)
  }

  // 오른쪽 단추 — 도형 위에서 누르면 그 도형을 고르고 메뉴를 연다(목업 .ctx).
  const handleContextMenu = (e: React.MouseEvent) => {
    const map = mapRef.current
    const box = mapContainerRef.current
    if (!map || !box) return
    const rect = box.getBoundingClientRect()
    const x = e.clientX - rect.left, y = e.clientY - rect.top
    // 지도 위에서는 브라우저 기본 메뉴를 띄우지 않는다 — 우클릭은 이 편집기의 몫이다.
    e.preventDefault()
    const project = (ll: LonLat) => { const p = map.project([ll[0], ll[1]]); return { x: p.x, y: p.y } }
    const scale = symbolZoomScale(map.getZoom())
    const shapes = hitTestableShapes()
    // 선처럼 얇은 것은 몇 px 만 빗나가도 안 잡힌다(hitTest 임계 6px). 우클릭은 조준이 아니라
    // "이걸 어떻게 할까"를 묻는 자리라, 주변을 한 겹 더 훑어 여유를 준다.
    let hit = hitTest(shapes, x, y, project, scale)
    if (!hit) {
      outer: for (const r of [8, 16]) {
        for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [r, -r], [-r, r], [-r, -r]]) {
          hit = hitTest(shapes, x + dx, y + dy, project, scale)
          if (hit) break outer
        }
      }
    }
    // 그래도 못 잡으면 이미 고른 도형을 대상으로 삼는다(빈 곳 우클릭으로도 열린다).
    // 선택은 selectedIds 가 정본이다 — selectedId 는 다중 선택에서 비어 있을 수 있다.
    const lastPicked = lastPickedRef.current && stateRef.current.shapes.some(sh => sh.id === lastPickedRef.current)
      ? lastPickedRef.current : null
    const target = hit ?? stateRef.current.selectedId ?? stateRef.current.selectedIds[0] ?? lastPicked

    if (!target) { setCtxMenu(null); return }
    // 고르지는 않는다 — 우클릭은 "이걸 어떻게 할까"를 묻는 자리고, 오른쪽 속성 칸은
    // 왼쪽 단추로 골랐을 때만 연다.
    setCtxMenu({ x: e.clientX, y: e.clientY, shapeId: target })
  }

  // 레이어로 보내기 — 오른쪽 단추로 짚은 도형이 고른 무리에 들어 있으면 무리째, 아니면
  // 그 하나만 옮긴다(runCtxAction 과 같은 규칙).
  const sendToLayer = (layerId: string) => {
    const st = store.getState()
    const target = ctxMenu ? st.shapes.find(s => s.id === ctxMenu.shapeId) : null
    const ids = target && st.selectedIds.includes(target.id) ? st.selectedIds : target ? [target.id] : []
    if (!ids.length) return
    snapshotForUndo()
    for (const id of ids) st.assignShapeLayer(id, layerId)
    setActiveLayer(layerId)
  }

  const runCtxAction = (a: CtxAction) => {
    const st = store.getState()
    const target = ctxMenu ? st.shapes.find(s => s.id === ctxMenu.shapeId) : null
    // 우클릭한 도형이 이미 고른 무리에 들어 있으면 무리 전체가, 아니면 그 하나가 대상이다.
    const ids = target && st.selectedIds.includes(target.id) ? st.selectedIds : target ? [target.id] : []
    switch (a) {
      case 'copy': copyShape(ids); break
      case 'paste': if (canDraw) pasteShape(); break   // MDMP port
      case 'del': snapshotForUndo(); removeShapes(ids); break
      case 'group': groupSelected(); break
      case 'ungroup': ungroupSelected(); break
      // 보관 — 고른 무리 전체를 위치째 담는다(그룹이면 그룹째). 삭제·복사와 같은 대상 규칙.
      case 'keep': {
        const picked = st.shapes.filter(sh => ids.includes(sh.id))
        if (picked.length) keepShape(picked, archiveName(picked, st.shapes), archiveSrc(picked))
        break
      }
      case 'lock':
        if (target) { snapshotForUndo(); updateShape(target.id, { locked: !target.locked }) }
        break
    }
  }

  const cursors: Partial<Record<ToolId | 'default', string>> = {
    select: 'default', line: 'crosshair', decorated_line: 'crosshair',
    arrow: 'crosshair', polygon: 'crosshair', circle: 'crosshair', label: 'text', unit: 'crosshair',
  }
  const cursor = cursors[tool] ?? 'crosshair'

  // MDMP port: the map display toggles as data — inline on a wide editor (AURON bar), folded into one 「지도 표시 ▾」 menu on
  // the tablet layout (≤ NARROW_PX: the inline row was cut off at 800px) and in the mini bar. Every toggle stays; 켬 / 끔.
  const onOff = (on: boolean) => (on ? '켬' : '끔')
  type MapToggle = { key: string; label: string; title: string; on: boolean; onClick: () => void; busy?: boolean; disabled?: boolean; kinds?: boolean }
  const toggleList: MapToggle[] = [
    ...(!REF_DATA && hybridUrl ? [{ key: 'names', label: '지명', title: '지명 · 도로 표기 (인터넷 지도 VWorld 하이브리드)', on: placeNames, onClick: () => setPlaceNames(v => !v) }] : []),
    ...(REF_DATA ? [{ key: 'names', label: '지명', title: '지형명(봉우리·고개·계곡·하천) 표시', on: placeNames, onClick: () => setPlaceNames(v => !v), kinds: true }] : []),
    { key: 'grid', label: '격자', title: 'UTM km 좌표 격자선', on: showGrid, onClick: () => setShowGrid(v => !v) },
    ...(REF_DATA ? [{ key: 'roads', label: '도로', title: '도로명(노선번호·도로명) 표시', on: showRoads, onClick: () => setShowRoads(v => !v) }] : []),
    ...(!noTiles ? [{ key: 'forest', label: '숲 바탕', title: '숲·개활지 바탕(계산에 쓰는 토지피복) + 20 m 등고선 — 켜면 도로·지명도 함께', on: forestBase, onClick: () => setForestBase(v => !v) }] : []),
    ...(oplanPlaces?.length ? [{ key: 'oplan', label: '명령서 지명', title: '작전명령서에서 추출한 지명(격자 칸) 표시', on: oplanNames, onClick: () => setOplanNames(v => !v) }] : []),
    ...(!noTiles ? [{ key: 'sat3d', label: '위성 3D', title: sat3d ? '2D 지도로 전환' : '위성 3D 미리보기', on: sat3d, onClick: handleSat3d, busy: terrainLoading, disabled: terrainLoading }] : []),
    { key: 'symfixed', label: '부호 크기 고정', title: '부호·점표지를 축척과 무관하게 일정 크기로 표시', on: symFixed, onClick: toggleSymFixed },
  ].filter((t) => !simple || t.key === 'names' || t.key === 'grid')
  const placeKindChecks = PLACE_KINDS.map((k) => (
    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: placeNames ? 'pointer' : 'not-allowed' }}>
      <input type="checkbox" checked={placeKinds[k]} disabled={!placeNames}
        onChange={() => setPlaceKinds((s) => ({ ...s, [k]: !s[k] }))} />
      {PLACE_KIND_LABEL[k]}{placeKindCounts[k] != null ? ` (${placeKindCounts[k]})` : ''}
    </label>
  ))

  const foldToggles = narrow || !!chromeless   // the mini bar (cards) folds them at any width
  const mapToggles = foldToggles ? (<>
    <button className={`mi${mapMenu ? ' is-on' : ''}`} data-map-menu aria-expanded={!!mapMenu} aria-haspopup="true"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        setMapMenu(p => p ? null : { left: Math.max(8, Math.min(r.left, window.innerWidth - 248)), top: r.bottom + 4 })
      }}
      title="지명 · 격자 · 도로 · 숲 바탕 · 위성 3D · 부호 크기 고정 켜고 끄기">지도 표시 <b>{toggleList.filter(t => t.on).length || ''}</b> ▾</button>
    {mapMenu && (
      <div className="ov-mapmenu" data-map-menu role="menu" aria-label="지도 표시" style={{ left: mapMenu.left, top: mapMenu.top, maxHeight: `calc(100vh - ${mapMenu.top + 8}px)` }}>
        <div className="ov-mapmenu-ti">지도 표시</div>
        {toggleList.map(t => (
          <Fragment key={t.key}>
            <button type="button" role="menuitemcheckbox" aria-checked={t.on} className={`ov-mapmenu-it${t.on ? ' is-on' : ''}`}
              onClick={t.onClick} disabled={t.disabled} title={t.title}>
              <span>{t.label}</span><b>{t.busy ? '…' : onOff(t.on)}</b>
            </button>
            {t.kinds && <div className="ov-mapmenu-kinds" style={{ color: placeNames ? 'var(--text)' : 'var(--text-mute)' }}>{placeKindChecks}</div>}
          </Fragment>
        ))}
      </div>
    )}
  </>) : (<>
    {toggleList.map(t => (
      <Fragment key={t.key}>
        <button className={`mi${t.on ? ' is-on' : ''}`} onClick={t.onClick} disabled={t.disabled} title={t.title}>
          {t.label} <b>{t.busy ? '…' : onOff(t.on)}</b>
        </button>
        {/* 종류별 필터 — 툴바(.ov-menu)가 가로 스크롤이라 absolute 는 잘린다 → fixed 로 띄운다. */}
        {t.kinds && <button className={`mi${placeKindsPop ? ' is-on' : ''}`} data-place-kinds
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPlaceKindsPop(p => p ? null : { left: r.left, top: r.bottom + 4 }) }}
          title="지명 종류별 표시">▾</button>}
        {t.kinds && placeKindsPop && (
          <div data-place-kinds style={{
            position: 'fixed', left: placeKindsPop.left, top: placeKindsPop.top, zIndex: 50,
            padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4,
            background: 'var(--bg-header)', border: '1px solid var(--line)',
            borderRadius: 6, boxShadow: '0 2px 8px rgba(0,0,0,0.35)', fontSize: 12,
            color: placeNames ? 'var(--text)' : 'var(--text-mute)',
          }}>
            {placeKindChecks}
          </div>
        )}
      </Fragment>
    ))}
  </>)

  // MDMP port: 「도구」 (was TOOL) only where something can be drawn; it opens a drawer that has allowed items
  // (never the empty 「찾는 것이 없습니다」 drawer of a filtered map).
  const drawerHasItems = (k: DrawerKey) => k === 'unit'
    ? (!toolFilter || toolFilter.includes('unit'))
    : DRAWER_ITEMS[k].some(it => !toolFilter || toolFilter.includes(it.tool))
  const firstDrawer = (): DrawerKey | null => {
    const d = drawerFor(tool)
    if (d && drawerHasItems(d)) return d
    return (['line', 'polygon', 'circle', 'point', 'unit'] as DrawerKey[]).find(drawerHasItems) ?? null
  }
  const menuItems = (<>
    {canDraw && !simple && firstDrawer() && <button className={`mi${drawerKey ? ' is-on' : ''}`}
      onClick={() => openPane(drawerKey ? null : firstDrawer())}
      title="도구 서랍 열기/닫기">도구</button>}
    {!simple && !viewOnly && <button className={`mi${objectsOpen ? ' is-on' : ''}`} onClick={() => setObjectsOpen(v => !v)}
      title="레이어 옆칸 열기/닫기">레이어</button>}{/* MDMP: 보기 전용에는 없다 */}
    {mapToggles}
  </>)

  const coordBlock = (
    <div className="coord">
      {/* MDMP port: tablet — one button switches MGRS ↔ 위경도 (both stay reachable; the pair did not fit at 800px) */}
      {narrow
        ? <button className="coord-t is-on" onClick={() => { setCoordMode(m => (m === 'mgrs' ? 'latlon' : 'mgrs')); setCoordError(false) }}
            title={coordMode === 'mgrs' ? 'MGRS 좌표 — 누르면 위경도로 바꿉니다' : '위경도 좌표 — 누르면 MGRS 로 바꿉니다'}>
            {coordMode === 'mgrs' ? 'MGRS' : '위경도'} ⇄
          </button>
        : (['mgrs', 'latlon'] as const).map(m => (
        <button key={m} className={`coord-t${coordMode === m ? ' is-on' : ''}`}
          onClick={() => { setCoordMode(m); setCoordError(false) }}>
          {m === 'mgrs' ? 'MGRS' : '위경도'}
        </button>
      ))}
      <div className={`coord-f${coordError ? ' err' : ''}`}>
        <input
          ref={coordHudRef}
          className="coord-in"
          defaultValue=""
          onChange={(e) => {
        // 사람이 친 순간부터는 커서 좌표가 덮지 않는다. 다 지우면 다시 따라 적힌다.
        coordDirtyRef.current = e.target.value.trim() !== ''
        e.target.classList.toggle('is-live', !coordDirtyRef.current)
        setCoordError(false)
          }}
          // Esc = 친 좌표와 십자 핀을 함께 지운다 — 종전 우하단 상자의 ✕ 자리를 대신한다.
          onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); gotoCoord() }
        else if (e.key === 'Escape') { clearCoord(); (e.target as HTMLInputElement).blur() }
          }}
          // MDMP port: a short placeholder on the tablet (the narrower field cut the long one) — the title keeps the help
          placeholder={narrow ? (coordMode === 'mgrs' ? '2500 9700' : '37.5, 128.3') : coordMode === 'mgrs' ? '2500 9700' : '37.5, 128.3'}
          title={coordError
        ? (coordMode === 'mgrs' ? '숫자 4~10자리(짝수) — 예 2500 9700, 방안은 화면 중심(DG/DH) 기준' : '위도, 경도 — 예 37.5, 128.3')
        : '커서 좌표가 여기 적힌다. 직접 쳐서 Enter 하면 그 자리로 이동'}
          spellCheck={false}
        />
        <button className="coord-go" onClick={gotoCoord} title="좌표로 이동 (Enter)">이동</button>
      </div>
    </div>
  )

  // MDMP port: a view-only map has nothing to undo — no dead 되돌리기 / 다시 buttons
  const undoRedo = viewOnly ? null : (<>
    <button className="tb icon" onClick={undo} disabled={history.length === 0} title="되돌리기 (Cmd+Z)">↩</button>
    <button className="tb icon" onClick={redo} disabled={future.length === 0} title="다시 실행 (Cmd+Shift+Z)">↪</button>
  </>)

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div ref={rootRef} className={[chromeless ? 'ov-mini' : '', narrow ? 'ov-narrow' : '', portrait ? 'ov-port' : ''].filter(Boolean).join(' ') || undefined}
      style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, background: 'var(--bg-app)' }}>
      {/* MDMP 모바일 검수 (2026-10-30): 도구 이름 · 켬/끔 글자는 12px 이상 (10 · 10.5px 은 태블릿에서 안 읽혔다) */}
      <style>{'.geo-root .rail-lbl, .geo-root .ov-mini .rail-lbl { font-size: 12px; letter-spacing: -0.04em; } .geo-root .mi b, .geo-root .ov-bar.is-mini .mi b { font-size: 12px; }'}</style>
      {/* Load error banner — 404(저장본 없음)는 신규 오버레이의 정상 상태라 경고하지 않는다.
          덮어쓰기 위험이 실재하는 건 저장본이 있는데 로드가 실패한(비-404) 경우뿐. */}
      {!expectMissing && overlayLoadError && (overlayLoadErr as ApiError | null)?.status !== 404 && (
        <div style={{
          padding: '6px 16px', background: '#7f1d1d', color: '#fca5a5',
          fontSize: 12, flexShrink: 0,
        }}>
          도면 불러오기 실패 — 저장 시 기존 데이터가 덮어쓰일 수 있습니다
        </div>
      )}
      {/* Header — chromeless 면 통째로 숨긴다(레이어는 지도 좌상단, 저장은 자동). */}
      {!chromeless && (<>
      {/* 상단 툴바 — 목업 auron(3) 의 `.ov-bar` 한 줄 구성(운용자 지시 2026-09-02).
          왼쪽은 메뉴·토글(`.mi`), 오른쪽은 좌표·되돌리기·저장(`.tb`). 종전엔 텍스트 버튼
          열두 개가 한 줄에 늘어서 무엇이 상태(토글)이고 무엇이 동작인지 구분되지 않았다.
          앱에만 있는 것(도로·OPLAN 지명·복사·붙여넣기·편성 export)은 목업에 자리가 없어도
          지우지 않고 같은 규격의 메뉴 항목으로 둔다 — 기능을 없애는 결정은 따로 받아야 한다. */}
      <div className="ov-bar">
        <nav className="ov-menu">
        {headerExtra}
        {menuItems}
        </nav>

        <span className="ov-bar-sp" />

        {coordBlock}
        {undoRedo}
        {!hideSave && <button
          className={`tb primary${saveStatus === 'saved' ? ' ok' : saveStatus === 'error' ? ' err' : ''}`}
          onClick={handleSave}
          title="도면 저장 (Ctrl+S)"
          disabled={saveMut.isPending}
        >
          {saveStatus === 'saving' ? '저장 중…' : saveStatus === 'saved' ? '✓ 저장됨' : saveStatus === 'error' ? '오류' : '저장'}
        </button>}
      </div></>)}

      {/* 축소판 툴바(chromeless) — 목업 방책·IPB 카드의 편집기 축소판 줄. 왼쪽 지도 토글,
          오른쪽 좌표·되돌리기. 불러오기·저장표시는 이 화면에 다른 자리가 없어 오른쪽 끝에 둔다. */}
      {chromeless && (
        <div className="ov-bar is-mini">
          <nav className="ov-menu">{menuItems}</nav>
          <span className="ov-bar-sp" />
          {coordBlock}
          {undoRedo}
          {saveStatus !== 'idle' && (
            <span className="ov-save" data-state={saveStatus}>
              {saveStatus === 'saving' ? '저장 중…' : saveStatus === 'error' ? '저장 실패' : '✓ 저장됨'}
            </span>
          )}
        </div>
      )}

      {/* Body: palette + map */}
      <div className="ov-body" style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
        {/* 좌측 도구 레일(목업 .rail) — 도구를 고르면 그 도구의 종류가 옆 서랍에 펼쳐진다. */}
        <ToolRail
            tool={tool}
            allow={toolFilter}
            canDraw={canDraw}
            pointActive={POINT_TOOLS.has(tool)}
            layersOpen={objectsOpen}
            groupsOpen={groupsOpen}
            archiveOpen={archiveOpen}
            orbatOpen={orbatOpen}
            hasOrbat={!!orbatPanel}
            simple={simple}
            onToggleOrbat={() => openPane(orbatOpen ? null : 'orbat')}
            importOpen={importOpen}
            hasImport={!!importPanel}
            onToggleImport={() => openPane(importOpen ? null : 'import')}
            onSelect={(id) => { pickTool(id); openPane(drawerFor(id)) }}
            onOpenPoint={() => {
              if (drawerKey === 'point') { openPane(null); return }
              // MDMP port: with a toolFilter the remembered point tool may not be allowed — take the first allowed one
              const lp = lastPointToolRef.current
              pickTool(!toolFilter || toolFilter.includes(lp) ? lp : (toolFilter.find((id) => POINT_TOOLS.has(id)) ?? lp))
              openPane('point')
            }}
            onToggleLayers={() => openPane(objectsOpen ? null : 'layers')}
            onToggleGroups={() => openPane(groupsOpen ? null : 'groups')}
            onToggleArchive={() => openPane(archiveOpen ? null : 'archive')}
        />

        {objectsOpen && hydrated && (
          <LayerPanel
            shapes={shapes}
            layers={layers}
            activeLayerId={activeLayerId}
            selectedIds={selectedIds}
            onClose={() => openPane(null)}
            onSelect={selectFromList}
            onSelectShape={selectRowFromList}
            onDropIntoGroup={dropIntoGroup}
            onDropOutOfGroup={dropOutOfGroup}
            onToggleHidden={(ids, hidden) => updateShapes(ids.map(id => ({ id, patch: { hidden } })))}
            viewOnly={viewOnly}
            onSetActive={setActiveLayer}
            onAddLayer={() => { snapshotForUndo(); addLayer() }}
            onRenameLayer={renameLayer}
            onRemoveLayer={(id) => { snapshotForUndo(); removeLayer(id) }}
            onSetLayerVisible={setLayerVisible}
            onSetLayerOpacity={setLayerOpacity}
            onKeep={keepIds}
          />
        )}

        {orbatOpen && orbatPanel && (
          <aside className="ov-pane ov-pane-orbat">
            <div className="ov-pane-hd">
              <span className="ov-pane-ti">편제</span>
              <button className="ov-pane-x" onClick={() => openPane(null)} title="닫기" aria-label="닫기">✕</button>
            </div>
            <div className="ov-pane-list">{orbatPanel}</div>
          </aside>
        )}

        {importOpen && importPanel && (
          <aside className="ov-pane ov-pane-orbat ov-pane-import">
            <div className="ov-pane-hd">
              <span className="ov-pane-ti">가져오기</span>
              <button className="ov-pane-x" onClick={() => openPane(null)} title="닫기" aria-label="닫기">✕</button>
            </div>
            <div className="ov-pane-list">{importPanel}</div>
          </aside>
        )}

        {archiveOpen && canDraw && (
          <ArchivePanel
            allow={toolFilter}
            layers={layers}
            branchOptions={branchOptionsEn}
            customOptions={customOptions}
            unitSide={unitConfig.side}
            onClose={() => openPane(null)}
            onPlaceKept={(key) => placeKept(key)}
            onPlaceTool={(id) => placeAtMapCenter(id)}
            onPlaceBranch={(code) => placeAtMapCenter(`branch:${code}`)}
          />
        )}

        {groupsOpen && canDraw && (
          <GroupPanel
            shapes={shapes}
            layers={layers}
            selectedIds={selectedIds}
            expandedId={expandedGroupId}
            onClose={() => openPane(null)}
            onSelectShape={selectRowFromList}
            onDropIntoGroup={dropIntoGroup}
            onSelectGroup={(ids) => setSelection(ids)}
            onToggleHidden={(ids, hidden) => updateShapes(ids.map(id => ({ id, patch: { hidden } })))}
            onSetOpacity={setShapeOpacity}
            onRenameGroup={renameGroup}
            onKeep={keepIds}
            // 지도 도형과 같은 오른쪽 단추 메뉴를 카드에서도 연다 — 짚은 도형은 그룹의
            // 첫 식구로 두고, 선택이 그룹째 확장돼 있어 메뉴 동작이 그룹 전체에 걸린다.
            onContextMenu={(e, ids) => {
              e.preventDefault()
              setCtxMenu({ x: e.clientX, y: e.clientY, shapeId: ids[0] })
            }}
            onToggleExpand={(gid) => setExpandedGroupId(cur => (cur === gid ? null : gid))}
          />
        )}

        {drawerKey && (
          <ToolDrawer
            which={drawerKey}
            tool={tool}
            allow={toolFilter}
            branchOptions={branchOptionsEn}
            customOptions={customOptions}
            unitSide={unitConfig.side}
            // 부대 서랍 맨 위 「아군 | 적군」 전환 — 「부대 설정」 상자의 피아 select 와 같은 값을 바꾼다
            // (사용자 2026-12-03 「편집기에서 아군 적군 다 필요한 경우는 부대 아이콘이 두 개 다 들어가야 하는 거 아냐?」)
            onUnitSide={(side) => setUnitConfig({ ...unitConfig, side })}
            onClose={() => openPane(null)}
            onSelect={pickTool}
            onSelectBranch={(code) => { setUnitConfig({ ...unitConfig, branch: code }); setTool('unit'); cancelDraft() }}
          />
        )}

        {/* Unit config — floating popover, anchored beside the toolbar so the
            map never reflows when the unit tool toggles. */}
        {tool === 'unit' && (() => {
          const sel: React.CSSProperties = {
            width: '100%', padding: '3px 5px', background: 'var(--bg-card-dark)',
            border: '1px solid var(--line)', borderRadius: 4,
            color: 'var(--text)', fontSize: 12,
          }
          const handleChange = (patch: Partial<UnitConfig>) => {
            setUnitConfig({ ...unitConfig, ...patch })
          }
          return (
            <div style={{
              position: 'absolute', left: 140, top: 8, zIndex: 10, width: 140,
              padding: '10px 10px', display: 'flex', flexDirection: 'column', gap: 8,
              background: 'var(--bg-header)', border: '1px solid var(--line)',
              borderRadius: 6, boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
            }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', letterSpacing: '0.05em', textAlign: 'center' }}>부대 설정</div>
              <select value={unitConfig.side} onChange={e => handleChange({ side: e.target.value as 'blue' | 'red' })} style={sel}>
                <option value="blue">아군</option>
                <option value="red">적군</option>
              </select>
              <select value={unitConfig.echelon} onChange={e => handleChange({ echelon: e.target.value })} style={sel}>
                {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
              </select>
              <select value={unitConfig.branch} onChange={e => handleChange({ branch: e.target.value })} style={sel}>
                {branchOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                {customOptions.length > 0 && (
                  <optgroup label="커스텀 부호">
                    {customOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                  </optgroup>
                )}
                {/* 목록에 없는 코드(비활성화된 커스텀 등) — select 가 빈칸이 되지 않게 자기 항목을 깐다 */}
                {!branchOptions.some(o => o.code === unitConfig.branch)
                  && !customOptions.some(o => o.code === unitConfig.branch)
                  && <option value={unitConfig.branch}>{unitConfig.branch} (미등록)</option>}
              </select>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-mute)', cursor: 'pointer' }}>
                <input type="checkbox" checked={!!unitConfig.hq} onChange={e => handleChange({ hq: e.target.checked })} />
                지휘소(HQ)
              </label>
              <select value={unitConfig.dirStyle ?? 'arrow'}
                onChange={e => handleChange({ dirStyle: e.target.value as 'arrow' | 'stick' })} style={sel}>
                <option value="arrow">방향: 화살표 (즉시공격)</option>
                <option value="stick">방향: 작대기 (지연공격)</option>
              </select>
              <div style={{ fontSize: 11, color: 'var(--text-mute)', textAlign: 'center', marginTop: 2 }}>
                1클릭: 위치 · 2클릭: 방향
              </div>
            </div>
          )
        })()}

        {/* MDMP port: the app zooms the whole page to fit the tablet (main.jsx fit(), --z); the map area undoes it so
            pointer · canvas · maplibre px agree (getBoundingClientRect here is the zoomed size) — else shapes land off
            the finger by the zoom factor. */}
        <div
          style={{ flex: 1, position: 'relative', cursor, zoom: 'calc(1 / var(--z, 1))' } as CSSProperties}
          onDragOver={(e) => {
            if (!canDraw || !e.dataTransfer.types.includes(DROP_MIME)) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={handleToolDrop}
          onContextMenu={handleContextMenu}
        >
          <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0 }} />
          {/* 로드 전 차단막 — 저장본은 재조회가 끝난 뒤에 도착하고(overlayFetching 대기),
              도착하면 스토어를 통째로 덮는다. 그 사이에 그린 도형·만든 계획 레이어는
              조용히 사라졌다(2026-09-07 e2e 로 확인). 도착할 때까지 지도를 막는다.
              레일·툴바(zIndex 10 이상)는 덮지 않는다 — 도구 선택은 스토어를 건드리지 않는다. */}
          {!hydrated && (
            <div style={{
              position: 'absolute', inset: 0, zIndex: 9, display: 'grid', placeItems: 'center',
              background: 'rgba(11,15,23,0.35)', cursor: 'progress',
            }}>
              <span style={{
                padding: '5px 12px', borderRadius: 6, background: 'var(--bg-header)',
                border: '1px solid var(--line)', color: 'var(--text-mute)',
                fontSize: 11.5, fontWeight: 600,
              }}>도면 불러오는 중…</span>
            </div>
          )}
          <canvas ref={canvasRef} style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }} />
          {/* MDMP port: no-tile mode — plain background + UTM grid; say why there is no base map. */}
          {(noTiles || tileFail) && (() => {
            const inset = (showGrid ? (chromeless ? RULER_MINI_PX : RULER_PX) : 0) + 8
            return <span className="ov-notile" style={{ right: inset, bottom: inset }}>{noTiles ? NO_TILE_NOTE : TILE_FAIL_NOTE}</span> // 오른쪽 아래 — 왼쪽 아래는 배율 표시 (MapTools ed-readout) 와 겹쳤다
          })()}
          {/* 회전 조종기 — 우상단, 눈금자 띠 안쪽. 회전 상태의 작도·격자·도면 캡처(북위 강제)는 이미 대응돼 있다. */}
          {showCompass && loadedMap && (() => {
            const inset = (chromeless ? RULER_MINI_PX : RULER_PX) + 10
            return <RotateCompass map={loadedMap} situationId={situationId}
              style={{ top: inset + (compassOffset?.top ?? 0), right: inset + (compassOffset?.right ?? 0) }} />
          })()}
          {/* 편제 배치 대기 배너 — 트리 노드를 고른 뒤 지도 클릭을 기다리는 중. */}
          {pendingOob && (
            <div style={{
              position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 25,
              display: 'flex', alignItems: 'center', gap: 12, padding: '7px 14px',
              // 배너 색·문구는 배치 중인 편제의 피아를 따른다 — 아군 편제 배치에도 쓰이므로
              // 빨강 고정이면 아군 부대를 적처럼 보여준다.
              background: unitConfig.side === 'blue' ? 'rgba(12,50,105,0.95)' : 'rgba(127,29,29,0.95)',
              border: `1px solid ${unitConfig.side === 'blue' ? CLR.SIDE_BLUE_LIGHT : CLR.SIDE_RED_LIGHT}`, borderRadius: 8,
              boxShadow: '0 4px 16px rgba(0,0,0,0.45)', color: '#fff', fontSize: 12, whiteSpace: 'nowrap',
            }}>
              <span style={{ fontWeight: 700 }}>『{pendingOob.name ?? (unitConfig.side === 'blue' ? '아군 부대' : '적 부대')}』 배치</span>
              <span style={{ opacity: 0.85 }}>지도에서 위치를 클릭 (2번째 클릭 = 방향)</span>
              <button
                onClick={() => { setPendingOob(null); setTool('select'); cancelDraft() }}
                style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.4)', background: 'transparent', color: '#fff', fontSize: 11, cursor: 'pointer' }}
              >취소</button>
            </div>
          )}
          {terrainLoading && (
            <div style={{
              position: 'absolute', inset: 0, zIndex: 30,
              background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#94a3b8', fontSize: 13, gap: 8, pointerEvents: 'none',
            }}>
              <span style={{ fontSize: 18, animation: 'spin 0.9s linear infinite' }}>⟳</span>
              <span>{sat3d ? '위성 3D 준비 중…' : '2D 전환 중…'}</span>
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}
          {/* MDMP port: how-to line — a drawing tool is active (what to tap next), or nothing drawn yet (where the tools are). */}
          {!viewOnly && hydrated && !pendingOob && (tool !== 'select'
            ? <div className="ov-howto" role="status">{drawHint(tool, draft?.points.length ?? 0, simple)}<button type="button" onClick={() => { cursorRef.current = null; cancelDraft(); setTool('select') }}>그리기 끝</button></div>
            : !hostHint && !shapes.some((s) => !isRefShape(s)) && <div className="ov-howto idle" role="note">왼쪽 도구(선·화살표 · 다각형 · 원 · 포인트 · 라벨 · 부대)를 누른 뒤 지도를 눌러 그립니다</div>)}
          {/* Draft action bar — only multi-point tools need explicit finalize.
              N-th-click tools (circle/label/OBJ/BP/...) auto-finalize when the
              point cap is hit, so we don't surface the bar for them. */}
          {draft && IS_MULTI.has(tool) && (() => {
            const need = toolMinPoints(tool)
            const have = draft.points.length
            const ready = have >= need
            return (
              <div style={{
                position: 'absolute', bottom: 24, left: '50%', transform: 'translateX(-50%)',
                zIndex: 20, display: 'flex', alignItems: 'center', gap: 10,
                background: 'var(--bg-card-dark)',
                border: '1px solid var(--line)',
                borderRadius: 8, padding: '8px 12px',
                boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
                color: 'var(--text)', fontSize: 12,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontWeight: 600, color: ready ? CLR.STATUS_PLAYING : 'var(--text-mute)' }}>{have}</span>
                  <span className="t-mute fs-xs">/ 최소 {need}점</span>
                </div>
                <button
                  onClick={() => {
                    // finalizeDraft 가 확정 후 select 로 전환한다(도구 종류 무관).
                    cursorRef.current = null; snapshotForUndo(); finalizeDraft()
                  }}
                  disabled={!ready}
                  style={{
                    // MDMP port: finger-sized (tablet)
                    minHeight: 40, minWidth: 72, padding: '6px 18px', borderRadius: 8, border: 'none', fontWeight: 700, fontSize: 14,
                    background: ready ? CLR.STATUS_PLAYING : 'rgba(100,116,139,0.4)',
                    color: ready ? '#0f172a' : 'var(--text-mute)',
                    cursor: ready ? 'pointer' : 'not-allowed',
                  }}
                >완료</button>
                <button
                  onClick={() => { cursorRef.current = null; cancelDraft() }}
                  style={{
                    minHeight: 40, padding: '6px 14px', borderRadius: 8, fontSize: 13,
                    background: 'transparent', color: 'var(--text-mute)',
                    border: '1px solid var(--line)', cursor: 'pointer',
                  }}
                >취소</button>
                {/* MDMP port: the touch way to finish first; Enter / Esc only where a keyboard is likely (fine pointer) */}
                <span style={{ marginLeft: 4, color: 'var(--text-mute)', fontSize: 11 }}>
                  {CLOSED_MULTI.has(tool) ? '첫 점을 누르면 닫힘' : '마지막 점을 두 번 누르면 끝'}{HAS_KEYBOARD ? ' · Enter / Esc' : ''}
                </span>
              </div>
            )
          })()}
          {/* 선택 바 — 목업 auron.html 의 `.gbar`. 몇 개를 골랐는지와 묶기 단추 하나만 둔다.
              복사·붙여넣기·삭제는 오른쪽 단추 메뉴와 단축키가 맡는다(운용자 지시 2026-09-09). */}
          {/* MDMP port: no 그룹하기 where 그룹 is not offered (view-only / select-only) */}
          {tool === 'select' && canDraw && (selectedIds.length >= 2 || (groupingMode && selectedIds.length > 0) || canUngroup) && (
            <div className="ov-gbar">
              <span className="ov-gbar-n">선택된 오브젝트 {selectedIds.length}개</span>
              <span className="ov-gbar-sep" />
              <button
                type="button" className="ov-gbar-btn"
                onClick={() => {
                  if (canUngroup) { ungroupSelected(); return }
                  groupSelected()
                  setGroupingMode(false)
                }}
              >{canUngroup ? '그룹 해제' : '그룹하기'}</button>
            </div>
          )}


        </div>

        {ctxMenu && (() => {
          const target = shapes.find(s => s.id === ctxMenu.shapeId)
          const groups = new Set(shapes.filter(s => selectedIds.includes(s.id) && s.group).map(s => s.group))
          return (
            <ShapeContextMenu
              x={ctxMenu.x} y={ctxMenu.y}
              locked={!!target?.locked}
              reference={!!target && isRefShape(target)}
              layers={layers.filter(l => !isRefLayer(l))}
              canPaste={canDraw && clipboard.length > 0}
              canGroup={selectedIds.length >= 2}
              canUngroup={groups.size > 0}
              shapeLayerId={target?.layer}
              onClose={() => setCtxMenu(null)}
              onAction={runCtxAction}
              onSendToLayer={sendToLayer}
            />
          )
        })()}

        {/* 세부 속성 칸 — 목업 `.pane.at-right`. 지도를 리플로우하는 flex 열로 세운다. */}
        {/* MDMP: 보기 전용 (viewOnly) 에서는 세부 속성 칸을 열지 않는다 — 고칠 수 없는 지도에서 도형을 누를 때마다 속성 창이 지도를 덮었다 (사용자 2026-11-16) */}
        {selectedShape && showRightPane && !viewOnly && !(noRefPanel && isRefShape(selectedShape)) && (
          <ShapeEditPanel
            key={selectedShape.id}
            shape={selectedShape}
            layers={isRefShape(selectedShape) ? layers : layers.filter(l => !isRefLayer(l))}
            readOnly={isRefShape(selectedShape)}
            inGroup={!!selectedShape.group && collectGroups(shapes).some(g => g.id === selectedShape.group)}
            existingUnitCodes={shapes.flatMap(s => s.type === 'unit' && s.id !== selectedShape.id && s.unit_code ? [s.unit_code] : [])}
            linkMembers={selectedShape.type === 'unit_link'
              ? selectedShape.unit_ids.flatMap(id => {
                  const u = shapes.find(sh => sh.id === id)
                  return u?.type === 'unit' ? [{ id, name: u.label?.text?.trim() || u.unit_code || id }] : []
                })
              : undefined}
            activeVertexIdx={activeVertexIdx}
            activeMarkerIdx={activeMarkerIdx}
            onMarkerActivate={setActiveMarkerIdx}
            onUpdate={patch => { snapshotForUndo(); updateShape(selectedShape.id, patch) }}
            onLayerChange={layerId => { snapshotForUndo(); assignShapeLayer(selectedShape.id, layerId) }}
            onDelete={() => { snapshotForUndo(); removeShape(selectedShape.id) }}
            onClose={() => { selectShape(null); activeVertexRef.current = null; setActiveVertexIdx(null) }}
            onVertexActivate={i => { activeVertexRef.current = i; setActiveVertexIdx(i); mapRef.current?.triggerRepaint() }}
            onVertexDelete={i => {
              if (selectedShape.points.length > shapeMinPoints(selectedShape)) {
                snapshotForUndo()
                updateShape(selectedShape.id, { points: selectedShape.points.filter((_, j) => j !== i) })
                if (activeVertexIdx === i) { activeVertexRef.current = null; setActiveVertexIdx(null) }
              }
            }}
            onVertexInsert={insertMidpoint}
          />
        )}

        {selectedGroup && showRightPane && !selectedGroup.members.some(isRefShape) && (
          <GroupEditPanel
            key={selectedGroup.id}
            name={selectedGroup.name}
            members={selectedGroup.members}
            layers={layers.filter(l => !isRefLayer(l))}
            onLayerChange={layerId => { snapshotForUndo(); assignShapesLayer(selectedGroup.members.map(m => m.id), layerId) }}
            onRename={name => renameGroup(selectedGroup.members.map(m => m.id), name)}
            onClose={() => selectShape(null)}
          />
        )}

        {/* Docked right panel (편제 트리 배치 등) — 맵을 리플로우하는 flex 열. 폭·스크롤·
            접기는 내용(페이지)이 소유(components→pages 역의존 회피), 배선은 공용 스토어. */}
        {rightPanel && (
          <div style={{ flexShrink: 0, borderLeft: '1px solid var(--line)', background: 'var(--bg-header)', display: 'flex' }}>
            {rightPanel}
          </div>
        )}
      </div>
    </div>
  )
}
