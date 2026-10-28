import { createStore } from 'zustand'
import type { StateCreator, StoreApi } from 'zustand'
import type { OverlayShape, LonLat, PresetId, ShapeLabel, PlanLayer } from '@geo/lib/overlay/types'
import { PRESET_CREATE_DEFAULT } from '@geo/lib/overlay/presets'
import { generateUnitCode, resyncUnitCode } from '@geo/lib/overlay/unitCode'
import { DEFAULT_LAYER_ID, makeDefaultLayer, reconcileLayers, nextLayerColor } from '@geo/lib/overlay/layers'
import { expandGroups, makeGroupId } from '@geo/lib/overlay/groups'
import { pruneUnitLinks, remapUnitLinks } from '@geo/lib/overlay/unitLink'
import { DECISIVE_POINT_SIDE_M, squareAround } from '@geo/lib/overlay/geometry'
import { buildSidc } from '@geo/lib/sidc/sidcCode'
import { editableLayerId, isRefId } from '@geo/lib/overlay/refLayers'

export type PrimitiveTool = 'select' | 'line' | 'decorated_line' | 'arrow' | 'polygon' | 'circle' | 'label' | 'unit' | 'boundary' | 'axis_arrow' | 'attack_axis' | 'movement_path' | 'unit_link'
export type ToolId = PrimitiveTool | `preset:${PresetId}`

// 도면 캡처 옵션 — fit=false 면 지금 화면 그대로, bounds 는 맞출 범위([[서,남],[동,북]]).
// print 는 투명도 양식(승인 별지 작전 투명도) — 바탕지도·음영·등고선을 옅게, 도로 라벨·등고선 숫자는 빼고 찍는다.
// forest 는 숲 바탕 위에 찍는다(승인 별지, FP-051 W23) — 숲 타일이 없으면 종전처럼 끄고 찍는다.
export type CaptureImageOpts = { fit?: boolean; bounds?: [[number, number], [number, number]]; print?: boolean; forest?: boolean }

export interface UnitConfig {
  side: 'blue' | 'red'
  echelon: string   // 2-char echelon code
  branch: string    // 6-char branch code
  hq?: boolean      // 지휘소(HQ) — SIDC type_role='2'. 전투부대 아님 → 전투력 산정서 CP 0(백엔드 _unit_cp).
  dirStyle?: 'arrow' | 'stick'   // 방향 표시 — 화살표(즉시공격)/작대기(지연공격)
}

interface Draft {
  points: LonLat[]
  // 부대 연결선(unit_link) 도구 — 클릭한 부대 id, points 와 같은 순서(미리보기·최소 점 수는
  // points 로 세고, 확정 도형은 unit_ids 만 싣는다).
  unit_ids?: string[]
}

// 다음 unit 배치가 참조할 편제(orbat) 노드 — 오버레이 편집기의 편제 트리에서 노드를
// 고르면 세팅되고, 다음 지도 클릭으로 unit 도형이 확정될 때 정확히 한 번 소비된다.
// sidc 는 노드 정본(재구성 대신 직접 심음). 손그림 부대 경로는 이 값이 null 이라 무링크.
export interface PendingOob {
  id: string
  sidc: string
  name?: string
  designation?: string
  higher_formation?: string
}

interface State {
  shapes: OverlayShape[]
  // 단일 선택의 앵커 — 정확히 1개 선택일 때의 편집 대상(인스펙터가 이걸 보고 뜬다).
  // 다중 선택이면 selectedIds 안의 마지막 클릭 도형을 가리키되, 인스펙터는 숨는다.
  selectedId: string | null
  // 다중 선택(부대 그룹화). 항상 selectedId 를 포함하는 상위 집합. 빈 배열 = 선택 없음.
  selectedIds: string[]
  tool: ToolId
  draft: Draft | null
  unitConfig: UnitConfig
  pendingOob: PendingOob | null
  history: OverlayShape[][]
  future: OverlayShape[][]
  // 복사 버퍼 — 다중 선택 복사를 위해 배열. 빈 배열 = 버퍼 없음.
  clipboard: OverlayShape[]

  // 저장본/시드 로드가 끝났나. 빈 shapes 만으로는 "아직 안 불러옴"과 "운용자가 전부 지움"이
  // 구분되지 않는다 — 외부 flush(부모 컴포넌트의 PUT)가 로드 전에 돌면 저장본을 빈 배열로
  // 덮는다. 부모가 쓸 자격을 판정하는 신호(편집기 자신의 자동 저장은 기준 판으로 판단한다).
  hydrated: boolean

  // 지금 열려 있는 도면 화면을 PNG 로 캡처한다 — 작전명령서 PDF 가 실을 그림.
  // OverlayEditorCanvas 가 마운트되며 등록하고 언마운트하며 지운다. 편집기가 안 떠 있으면
  // null 이라, 부르는 쪽(부록 flush)은 캡처 없이 지나간다.
  // fit=false 면 카메라를 건드리지 않고 지금 화면 그대로 찍는다(목록 썸네일).
  // 기본(fit) 은 도형 외곽에 맞춰 축척을 고정한다 — 명령서 도면이 그 규격을 요구한다.
  // bounds 를 주면 도형 외곽 대신 그 범위([[서,남],[동,북]])에 맞춘다(승인 별지 도면 — 대대 작전지역).
  captureImage: ((opts?: CaptureImageOpts) => Promise<Blob | null>) | null
  setCaptureImage: (fn: ((opts?: CaptureImageOpts) => Promise<Blob | null>) | null) => void

  // Plan layers
  layers: PlanLayer[]
  activeLayerId: string

  setTool: (tool: ToolId) => void
  // 단일 선택 — id 가 그룹 멤버면 그룹 전체로 확장한다. null = 선택 해제.
  selectShape: (id: string | null) => void
  // 선택에 하나 추가/제거(shift·ctrl 클릭 / 터치 '선택 추가' 탭) — 그룹 확장 없이 정밀.
  toggleInSelection: (id: string) => void
  selectExact: (id: string) => void
  // 선택 집합 통째 지정(마퀴 결과). additive=true 면 기존 선택에 합친다. 그룹 확장 적용.
  setSelection: (ids: string[], additive?: boolean) => void
  // 선택한 도형들을 한 그룹으로 묶는다(2개 이상). history 스냅샷.
  groupSelected: () => void
  // 선택이 건드린 그룹(들)을 통째로 푼다. history 스냅샷.
  ungroupSelected: () => void
  setUnitConfig: (cfg: UnitConfig) => void
  setPendingOob: (po: PendingOob | null) => void

  startDraft: () => void
  appendDraftPoint: (pt: LonLat) => void
  // 부대 연결선 도구: 부대 하나를 앵커로 담는다(같은 부대 재클릭은 무시).
  appendDraftUnit: (id: string, at: LonLat) => void
  finalizeDraft: (labelText?: string) => void
  cancelDraft: () => void

  addShape: (shape: OverlayShape) => void
  updateShape: (id: string, patch: Partial<OverlayShape>) => void
  // 여러 도형을 한 번에 패치(그룹 이동 커밋 — 한 번의 set 으로 단일 undo·단일 리렌더).
  updateShapes: (entries: { id: string; patch: Partial<OverlayShape> }[]) => void
  removeShape: (id: string) => void
  // 여러 도형 삭제(그룹 삭제). 선택도 함께 정리한다.
  removeShapes: (ids: string[]) => void
  setShapes: (shapes: OverlayShape[], layers?: PlanLayer[]) => void
  mergeShapes: (incoming: OverlayShape[], source: LayerSource) => void
  replaceLayerShapes: (incoming: OverlayShape[], source: LayerSource) => void
  setHydrated: (v: boolean) => void

  // Plan-layer actions
  addLayer: (name?: string) => void
  // 원천 레이어를 보장하고 활성으로 둔다(없으면 만든다). 원천은 id 로 걸린다.
  ensureLayer: (source: LayerSource) => void
  renameLayer: (id: string, name: string) => void
  removeLayer: (id: string) => void
  setLayerVisible: (id: string, visible: boolean) => void
  setLayerOpacity: (id: string, opacity: number) => void
  setActiveLayer: (id: string) => void
  assignShapeLayer: (shapeId: string, layerId: string) => void
  assignShapesLayer: (shapeIds: string[], layerId: string) => void

  snapshotForUndo: () => void
  undo: () => void
  redo: () => void
  // ids 를 주면 그 도형들을, 없으면 고른 것을 담는다(오른쪽 단추 메뉴는 선택을 건드리지 않는다).
  copyShape: (ids?: string[]) => void
  pasteShape: () => void
  // 그 자리에서 한 벌 더 만든다(그룹 옆칸의 복사 단추). 붙여넣기와 같은 규칙으로 옮겨 앉되
  // 클립보드는 건드리지 않는다 — 복제하려고 눌렀는데 복사해 둔 것이 날아가면 안 된다.
  duplicateShapes: (ids: string[]) => void
  // 보관함에서 꺼내 앉힌다 — 새 id·새 그룹 id·새 부대번호를 받고 지금 그리는 레이어에 든다.
  // delta 를 주면 그만큼 옮겨 앉고(끌어다 놓기), 없으면 담아 둔 그 자리 그대로다. history 스냅샷.
  placeShapes: (src: OverlayShape[], delta?: LonLat) => void
}

function makeId() {
  return `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

// 한 벌 더 만든다 — 붙여넣기·복제·보관함 꺼내기가 같이 쓴다. 상대 위치를 지킨 채 살짝
// 옮겨 앉히고, 그룹 id 는 새로 발급해 원본 그룹에 흡수되지 않게 한다. 부대는 부대번호를
// 새로 받는다. offset=0 이면 원본과 같은 자리 — 보관함이 '담아 둔 그 자리'로 꺼낼 때 쓴다.
function cloneShapes(src: OverlayShape[], existing: OverlayShape[], offset = 0.001): OverlayShape[] {
  const codes = existing.filter(s => s.type === 'unit').map(s => s.unit_code ?? '')
  const groupRemap = new Map<string, string>()
  // 부대 연결선은 멤버 id 를 가리킨다 — 묶음 안에서 새로 받은 id 로 다시 잇는다(remapUnitLinks).
  const idMap = new Map<string, string>()
  const cloned = src.map(cb => {
    const shifted = cb.points.map(([lon, lat]) => [lon + offset, lat + offset] as LonLat)
    const ns = { ...structuredClone(cb), id: makeId(), points: shifted } as OverlayShape
    idMap.set(cb.id, ns.id)
    if (ns.group) {
      if (!groupRemap.has(ns.group)) groupRemap.set(ns.group, makeGroupId())
      ns.group = groupRemap.get(ns.group)!
    }
    if (ns.type === 'unit') {
      const code = generateUnitCode(ns.side, ns.sidc, codes)
      ns.unit_code = code
      codes.push(code)
    }
    return ns
  })
  return remapUnitLinks(cloned, idMap)
}

// 20자리 SIDC 만들기 — 정본은 lib/sidc/sidcCode.ts(백엔드 짝 infra/sidc_code.py, FP-083 W1). 기존 import 자리를 살리는 재수출.
export { buildSidc }

export function toolMinPoints(tool: ToolId): number {
  if (tool === 'circle') return 2
  if (tool === 'unit') return 2
  if (tool === 'boundary') return 2
  if (tool === 'axis_arrow') return 2
  if (tool === 'attack_axis') return 2
  if (tool === 'movement_path') return 2
  if (tool === 'label') return 1
  if (tool.startsWith('preset:')) {
    const pid = tool.slice(7) as PresetId
    if (pid === 'fire_mark' || pid === 'combat_outpost' || pid === 'checkpoint' || pid === 'strongpoint' || pid === 'dp'
        || pid === 'linear_target' || pid === 'rect_target' || pid === 'circular_target' || pid === 'trp'
        || pid === 'op' || pid === 'gop' || pid === 'cop' || pid === 'feba_pt'
        || pid === 'mine' || pid === 'bridge' || pid === 'decisive_point') return 1
    if (pid === 'obj' || pid === 'frl' || pid === 'pl' || pid === 'feba' || pid === 'route' || pid === 'aoa' || pid === 'avoap' || pid === 'main_attack'
        || pid === 'bp' || pid === 'infil' || pid === 'contain' || pid === 'fix'
        || pid === 'encirclement' || pid === 'destroy'
        || pid === 'obstacle_lane' || pid === 'remote_munition' || pid === 'obstacle_group' || pid === 'at_ditch' || pid === 'wire') return 2
    if (pid === 'nai' || pid === 'tai') return 2
    return 3
  }
  if (tool === 'line' || tool === 'decorated_line' || tool === 'arrow') return 2
  if (tool === 'polygon') return 3
  if (tool === 'unit_link') return 2
  return 1
}

export function buildShape(tool: ToolId, points: LonLat[], labelText?: string, unitCfg?: UnitConfig, unitIds?: string[]): OverlayShape | null {
  const id = makeId()
  if (tool === 'select') return null

  // 부대 연결선 — 좌표는 싣지 않는다(points 항상 []). 그릴 때 unit_ids 로 부호 위치를 푼다.
  if (tool === 'unit_link') return { id, type: 'unit_link' as const, unit_ids: [...(unitIds ?? [])], points: [] }

  if (tool.startsWith('preset:')) {
    const pid = tool.slice(7) as PresetId
    const { style, label, echelon, props } = PRESET_CREATE_DEFAULT[pid](points)
    // 결정적 지점: 한 점(중심) → 한 변 DECISIVE_POINT_SIDE_M 정사각 4모서리로 확정(운용자 결정 2026-10-09).
    const shapePts = pid === 'decisive_point' && points.length >= 1
      ? squareAround(points[0], DECISIVE_POINT_SIDE_M)
      : points
    return { id, type: 'preset' as const, preset_id: pid, points: shapePts, style, label, ...(echelon != null ? { echelon } : {}), ...(props ? { props } : {}) }
  }

  if (tool === 'label') {
    const label: ShapeLabel = { text: labelText ?? '라벨', color: '#0f172a', font: '13px system-ui' }
    return { id, type: 'label' as const, points, label }
  }

  if (tool === 'unit') {
    const cfg = unitCfg ?? { side: 'blue' as const, echelon: '16', branch: '121100' }
    return {
      id, type: 'unit' as const, points,
      sidc: buildSidc(cfg.side, cfg.echelon, cfg.branch, cfg.hq),
      side: cfg.side,
      ...(cfg.dirStyle === 'stick' ? { dir_style: 'stick' as const } : {}),
    }
  }

  if (tool === 'boundary') {
    return {
      id, type: 'boundary' as const, points,
      // 손으로 긋는 지경선 기본 제대 = 중대(15) — 대대 계획 도면에서 긋는 건 중대 경계가
      // 지배적 용례고, 아방책 확정 게이트(중대 지경선 2개)도 이 제대만 계상한다
      // (2026-07-27). OPLAN 시드 대대 지경선은 fromControlMeasures 가 '16'을 명시.
      echelon: '15', leftLabel: '1', rightLabel: '1',
      style: { stroke: '#1f2937', stroke_width: 2 },
    }
  }

  if (tool === 'axis_arrow') {
    return {
      id, type: 'axis_arrow' as const, points,
      style: { stroke: '#1f2937', fill_opacity: 0.9, stroke_width: 3 },
    }
  }

  if (tool === 'attack_axis') {
    return {
      id, type: 'attack_axis' as const, points,
      echelon: '17', cap: 'arrow',
      style: { stroke: '#1f2937', stroke_width: 3 },
    }
  }

  if (tool === 'movement_path') {
    return {
      id, type: 'movement_path' as const, points,
      style: { stroke: '#0891b2', stroke_width: 2, stroke_dasharray: '6,5' },
    }
  }

  return {
    id,
    type: tool as 'line' | 'decorated_line' | 'arrow' | 'polygon' | 'circle',
    points,
    style: {
      stroke: '#dc2626',
      stroke_width: tool === 'arrow' ? 3 : 2,
      ...(tool === 'decorated_line' ? { motif: 'slash_iii' as const } : {}),
    },
  }
}

const DEFAULT_UNIT_CONFIG: UnitConfig = { side: 'blue', echelon: '16', branch: '121100' }

// 원천(좌표표 시트·불러온 저장본)이 도면 안에서 차지하는 레이어. id 가 동일성이고 name 은 표시용이다.
export type LayerSource = { id: string; name: string }

// 원천 레이어를 id 로 찾는다. 없고 같은 이름 레이어가 있으면 그것을 id 로 승계한다
// (이름으로 걸던 시절 저장본 이관 — 한 번 붙고 나면 이름을 바꿔도 계속 걸린다).
function resolveSourceLayer(
  s: State,
  source: LayerSource,
): { layer: PlanLayer; layers: PlanLayer[]; shapes: OverlayShape[] } {
  const byId = s.layers.find(l => l.id === source.id)
  if (byId) return { layer: byId, layers: s.layers, shapes: s.shapes }
  const byName = s.layers.find(l => l.name === source.name)
  if (byName) {
    const layer: PlanLayer = { ...byName, id: source.id }
    return {
      layer,
      layers: s.layers.map(l => (l.id === byName.id ? layer : l)),
      shapes: s.shapes.map(sh => (sh.layer === byName.id ? ({ ...sh, layer: source.id } as OverlayShape) : sh)),
    }
  }
  const layer: PlanLayer = { id: source.id, name: source.name, visible: true, opacity: 1, color: nextLayerColor(s.layers) }
  return { layer, layers: [...s.layers, layer], shapes: s.shapes }
}

// MDMP: reference shapes (lib/overlay/refLayers.ts — view-only layers in the document) take only the eye (hidden);
// editable shapes never move into a reference layer or group. null = nothing to apply.
function guardPatch(id: string, patch: Partial<OverlayShape>): Partial<OverlayShape> | null {
  if (isRefId(id)) return 'hidden' in patch ? ({ hidden: patch.hidden } as Partial<OverlayShape>) : null
  if (!isRefId(patch.layer) && !isRefId(patch.group)) return patch
  const p = { ...patch } as Record<string, unknown>
  if (isRefId(patch.layer)) delete p.layer
  if (isRefId(patch.group)) delete p.group
  return p as Partial<OverlayShape>
}
// Copies of shapes (paste · duplicate · place) land in the editable layer, unlocked when they came from a reference.
function toEditable(list: OverlayShape[], layerId: string): OverlayShape[] {
  return list.map(sh => (isRefId(sh.layer) ? ({ ...sh, layer: layerId, locked: undefined } as OverlayShape) : sh))
}

function pushHistory(s: State): Pick<State, 'history' | 'future'> {
  return {
    history: [...s.history.slice(-49), s.shapes],
    future: [],
  }
}

const overlayEditorState: StateCreator<State> = (set, get) => ({
  shapes: [],
  selectedId: null,
  selectedIds: [],
  tool: 'select',
  draft: null,
  unitConfig: DEFAULT_UNIT_CONFIG,
  pendingOob: null,
  history: [],
  future: [],
  clipboard: [],
  hydrated: false,
  captureImage: null,

  layers: [makeDefaultLayer()],
  activeLayerId: DEFAULT_LAYER_ID,

  // 'unit' 이 아닌 도구로 바꾸면 대기 중 편제 링크를 버린다 — 손그림 부대에 엉뚱한
  // oobId 가 붙는 것을 막는다(링크는 편제 트리 배치 경로에서만 생긴다).
  setTool: (tool) => set(s => ({ tool, draft: null, pendingOob: tool === 'unit' ? s.pendingOob : null })),

  selectShape: (id) => set(s => {
    if (id === null) return { selectedId: null, selectedIds: [] }
    return { selectedId: id, selectedIds: expandGroups(s.shapes, [id]) }
  }),

  selectExact: (id) => set({ selectedId: id, selectedIds: [id] }),

  toggleInSelection: (id) => set(s => {
    const has = s.selectedIds.includes(id)
    const next = has ? s.selectedIds.filter(x => x !== id) : [...s.selectedIds, id]
    return {
      selectedIds: next,
      // 앵커(단일 인스펙터 대상)를 최신 상호작용 도형에 맞춘다: 추가면 그 id, 앵커를
      // 뺐으면 남은 마지막(없으면 null), 그 외엔 유지.
      selectedId: has ? (s.selectedId === id ? (next[next.length - 1] ?? null) : s.selectedId) : id,
    }
  }),

  setSelection: (ids, additive = false) => set(s => {
    const base = additive ? s.selectedIds : []
    const merged = expandGroups(s.shapes, [...base, ...ids])
    return {
      selectedIds: merged,
      // ids 가 비면(빈 마퀴 등) 앵커를 함부로 옮기지 않는다 — 살아남았으면 기존 앵커 유지.
      selectedId: merged.length
        ? (ids.length ? ids[ids.length - 1]
           : (s.selectedId && merged.includes(s.selectedId) ? s.selectedId : merged[merged.length - 1]))
        : null,
    }
  }),

  groupSelected: () => set(s => {
    // 선택이 이미 다른 그룹의 멤버를 걸치면 그 그룹 전체를 흡수한다 — 부분만 새 그룹으로
    // 빼가면 남은 멤버가 외톨이 그룹이 된다.
    const ids = expandGroups(s.shapes, s.selectedIds).filter(id => !isRefId(id))
    if (ids.length < 2) return {}
    const gid = makeGroupId()
    const idSet = new Set(ids)
    const members = s.shapes.filter(sh => idSet.has(sh.id))
    const mixed = new Set(members.map(sh => sh.layer ?? DEFAULT_LAYER_ID)).size > 1
    return {
      ...pushHistory(s),
      shapes: s.shapes.map(sh => idSet.has(sh.id) ? ({ ...sh, group: gid, ...(mixed ? { layer: DEFAULT_LAYER_ID } : {}) } as OverlayShape) : sh),
      selectedIds: ids,
    }
  }),

  ungroupSelected: () => set(s => {
    const idSet = new Set(s.selectedIds)
    // 선택이 걸친 그룹은 통째로 푼다 — 일부만 골라 풀면 반쪽 그룹이 남는다.
    const groups = new Set<string>()
    for (const sh of s.shapes) if (idSet.has(sh.id) && sh.group && !isRefId(sh.group)) groups.add(sh.group)
    if (!groups.size) return {}
    return {
      ...pushHistory(s),
      // group: undefined 는 JSON.stringify 에서 빠져 저장본에 남지 않는다(layer 미지정과 동일).
      shapes: s.shapes.map(sh => sh.group && groups.has(sh.group) ? ({ ...sh, group: undefined } as OverlayShape) : sh),
    }
  }),

  setUnitConfig: (cfg) => set({ unitConfig: cfg }),
  setPendingOob: (po) => set({ pendingOob: po }),

  startDraft: () => set({ draft: { points: [] } }),

  appendDraftPoint: (pt) => set(s => ({
    draft: s.draft ? { ...s.draft, points: [...s.draft.points, pt] } : { points: [pt] },
  })),

  appendDraftUnit: (id, at) => set(s => {
    const d = s.draft ?? { points: [] }
    const ids = d.unit_ids ?? []
    if (ids.includes(id)) return {}
    return { draft: { ...d, points: [...d.points, at], unit_ids: [...ids, id] } }
  }),

  finalizeDraft: (labelText) => {
    const { draft, tool, unitConfig, pendingOob } = get()
    if (!draft) return
    const minPts = toolMinPoints(tool)
    if (draft.points.length < minPts) { set({ draft: null }); return }
    // 부대 연결선은 점이 아니라 멤버 수로 잰다 — 끌어다 놓기처럼 점만 들어온 드래프트는 확정하지 않는다.
    if (tool === 'unit_link' && (draft.unit_ids?.length ?? 0) < minPts) { set({ draft: null }); return }
    // MDMP: new shapes always go to the editable layer (never a reference layer); none (read-only map) = no shape
    const targetLayer = editableLayerId(get())
    if (!targetLayer) { set({ draft: null }); return }
    const shape = buildShape(tool, draft.points, labelText, unitConfig, draft.unit_ids)
    let placedOob = false
    if (shape) {
      // 부대 연결선의 색은 첫 멤버의 진영 — 저장해 두어야 렌더가 앵커를 다시 찾지 않는다.
      if (shape.type === 'unit_link') {
        const first = get().shapes.find(sh => sh.id === shape.unit_ids[0])
        if (first?.type === 'unit') shape.side = first.side
      }
      // 방향 없이 놓은 부대 — 두 점이 같으면 한 점만 남긴다. 렌더는 점이 둘일 때만
      // 방향을 그리므로, 이것이 곧 '방향 없음'이다.
      if (shape.type === 'unit' && shape.points.length >= 2
          && shape.points[0][0] === shape.points[1][0] && shape.points[0][1] === shape.points[1][1]) {
        shape.points = [shape.points[0]]
      }
      if (shape.type === 'unit') {
        // 편제 트리에서 골라 배치한 부대 — 노드의 정본 부호를 직접 심고(재구성 대신)
        // oobId 로 링크. 다음 배치를 위해 대기 링크는 이 자리에서 소비(clear).
        if (pendingOob) {
          shape.sidc = pendingOob.sidc
          shape.oobId = pendingOob.id
          // 노드 이름을 부호 라벨로 심는다 — 없으면 unit_code(자동 카운터)만 남아 어느
          // 편제 노드인지 지도에서 구분되지 않는다. label 은 부대명 인스펙터와 같은 필드.
          if (pendingOob.name) shape.label = { text: pendingOob.name, anchor: 'end' }
          // 편제 사슬에서 온 단대호 초기값 — 속성 패널에서 고칠 수 있다.
          if (pendingOob.designation) shape.designation = pendingOob.designation
          if (pendingOob.higher_formation) shape.higher_formation = pendingOob.higher_formation
          placedOob = true
        }
        const existing = get().shapes.filter(s => s.type === 'unit').map(s => s.unit_code ?? '')
        shape.unit_code = generateUnitCode(shape.side, shape.sidc, existing)
      }
      if (shape.type === 'preset' && shape.preset_id === 'dp') {
        shape.label = { ...(shape.label ?? {}), text: 'DP' }
      }
      if (shape.type === 'preset' && shape.preset_id === 'frl') {
        const frlCount = get().shapes.filter(s => s.type === 'preset' && s.preset_id === 'frl').length
        shape.label = { ...(shape.label ?? {}), text: `TRP${frlCount + 1}` }
      }
      shape.layer = targetLayer
      // 무엇을 그렸든 확정하면 select 로 전환한다 — 방금 그린 것을 바로 조정할 수 있고, 도구가
      // 무엇이든 흐름이 같다(운용자 지시 2026-08-27 "다 일관성 있게"). 종전엔 손그림 부대만
      // 연속 배치용으로 도구를 유지했는데(a9da18b5), 그 예외를 없앤다.
      set(s => ({
        shapes: [...s.shapes, shape],
        draft: null,
        selectedId: shape.id,
        selectedIds: [shape.id],
        ...(placedOob ? { pendingOob: null } : {}),
        tool: 'select' as ToolId,
      }))
    }
    else set({ draft: null })
  },

  cancelDraft: () => set({ draft: null }),

  addShape: (shape) => set(s => {
    if (!isRefId(shape.layer)) return { shapes: [...s.shapes, shape] }
    const lid = editableLayerId(s)
    return lid ? { shapes: [...s.shapes, ...toEditable([shape], lid)] } : {}
  }),

  updateShape: (id, patch) => set(s => {
    const p = guardPatch(id, patch)
    if (!p) return {}
    return { shapes: s.shapes.map(sh => sh.id === id ? { ...sh, ...p } as OverlayShape : sh) }
  }),

  updateShapes: (entries) => set(s => {
    const patchById = new Map(entries.flatMap(e => { const p = guardPatch(e.id, e.patch); return p ? [[e.id, p] as const] : [] }))
    if (!patchById.size) return {}
    return { shapes: s.shapes.map(sh => patchById.has(sh.id) ? ({ ...sh, ...patchById.get(sh.id) } as OverlayShape) : sh) }
  }),

  // 삭제 뒤 부대 연결선을 가지치기한다(pruneUnitLinks) — 지운 부대를 가리키던 링크는 앵커를 잃고,
  // 둘 미만이면 링크도 같이 사라지므로 선택도 살아남은 도형만으로 다시 맞춘다.
  removeShape: (id) => set(s => {
    if (isRefId(id)) return {}
    const shapes = pruneUnitLinks(s.shapes.filter(sh => sh.id !== id))
    const alive = new Set(shapes.map(sh => sh.id))
    return {
      shapes,
      selectedId: s.selectedId && alive.has(s.selectedId) ? s.selectedId : null,
      selectedIds: s.selectedIds.filter(x => alive.has(x)),
    }
  }),

  removeShapes: (ids) => set(s => {
    const idSet = new Set(ids.filter(id => !isRefId(id)))
    if (!idSet.size) return {}
    const shapes = pruneUnitLinks(s.shapes.filter(sh => !idSet.has(sh.id)))
    const alive = new Set(shapes.map(sh => sh.id))
    const remaining = s.selectedIds.filter(x => alive.has(x))
    return {
      shapes,
      selectedIds: remaining,
      selectedId: s.selectedId && alive.has(s.selectedId) ? s.selectedId : (remaining[remaining.length - 1] ?? null),
    }
  }),

  // Clear selectedId when shapes are replaced wholesale to avoid stale selection.
  // History is NOT recorded — this is for initial load / external sync.
  // Reconciles plan layers: synthesizes a default layer + assigns orphan shapes
  // so overlays saved before plan layers existed load cleanly.
  setShapes: (shapes, layers) => {
    const r = reconcileLayers(shapes, layers)
    set({ shapes: r.shapes, layers: r.layers, activeLayerId: r.activeLayerId, selectedId: null, selectedIds: [], history: [], future: [] })
  },

  // 다른 저장본의 도형을 현재 도면에 **덧붙인다**(불러오기). 통째 교체인 setShapes 와 달리
  // 기존 도형을 보존하고 history 를 먼저 쌓는다 — chromeless 화면은 자동 저장이라 합치는 즉시
  // 서버에 굳으므로 Cmd+Z 가 유일한 복구 수단이다.
  // 불러온 도형은 원천 레이어 한 장으로 묶는다: 묶음째 껐다 켤 수 있고 소스의
  // layer id 와 충돌하지 않는다(소스의 레이어 구조 자체는 보존되지 않는다).
  // oobId(편제 링크)는 그대로 승계한다 — 같은 국면 안에서만 불러오므로 유효하다.
  mergeShapes: (incoming, source) => set(s => {
    if (!incoming.length) return s
    // 같은 원천 레이어가 있으면 재사용한다. undo 는 shapes 만 되돌리므로(history 계약) 되돌린
    // 뒤에도 레이어는 남는데, 매번 새로 만들면 다시 불러올 때마다 같은 것이 쌓인다.
    const r = resolveSourceLayer(s, source)
    const layer = r.layer
    // 부대코드는 말판·발행의 조인 키라 도면 안에서 유일해야 한다. 현재 도형의 코드를 기준으로
    // 재발번하고, 방금 발번한 것도 즉시 후보에 넣어 불러온 것들끼리도 겹치지 않게 한다.
    const codes = r.shapes.filter(sh => sh.type === 'unit').map(sh => sh.unit_code ?? '')
    // 불러온 도형이 그룹을 달고 있으면 그룹 id 를 새로 발급한다 — 안 그러면 현재 도면의
    // 같은 id 그룹(또는 같은 소스를 두 번 불러온 경우)과 융합된다(paste 와 같은 규칙).
    const groupRemap = new Map<string, string>()
    const idMap = new Map<string, string>()   // 부대 연결선 재매핑용(옛 id → 새 id)
    const merged = incoming.map(sh => {
      const next = { ...structuredClone(sh), id: makeId(), layer: layer.id } as OverlayShape
      idMap.set(sh.id, next.id)
      if (next.group) {
        if (!groupRemap.has(next.group)) groupRemap.set(next.group, makeGroupId())
        next.group = groupRemap.get(next.group)!
      }
      if (next.type === 'unit') {
        // resync 는 자동 생성 규칙에 맞는 코드만 갱신하고 손으로 고친 코드는 그대로 둔다 —
        // 그대로 둔 것이 마침 충돌하면 새 코드를 발번한다.
        let code = next.unit_code
          ? resyncUnitCode(next.unit_code, next.side, next.sidc, codes)
          : generateUnitCode(next.side, next.sidc, codes)
        if (codes.includes(code)) code = generateUnitCode(next.side, next.sidc, codes)
        next.unit_code = code
        codes.push(code)
      }
      return next
    })
    return {
      ...pushHistory({ ...s, shapes: r.shapes }),
      shapes: [...r.shapes, ...remapUnitLinks(merged, idMap)],
      layers: r.layers,
      selectedId: null,
      selectedIds: [],
    }
  }),

  // 원천 레이어를 통째로 다시 깐다 — 덧붙이는 mergeShapes 와 달리 원천(좌표표)의
  // 행 수정·삭제가 도면에 따라온다. 도면을 열 때마다 도는 자동 동기화가 쓰므로 내용이
  // 같으면 no-op — 여닫기만 해도 undo 이력이 쌓이면 Cmd+Z 계약이 망가진다.
  // 부대(unit) 도형은 상정하지 않는다(통제수단 프리셋 전용 — unit_code 재발번 없음).
  replaceLayerShapes: (incoming, source) => set(s => {
    const r = resolveSourceLayer(s, source)
    const layerId = r.layer.id
    const olds = r.shapes.filter(sh => sh.layer === layerId)
    if (!olds.length && !incoming.length) return s
    const sig = (sh: OverlayShape) =>
      JSON.stringify([sh.type, (sh as { preset_id?: string }).preset_id,
        (sh as { label?: { text?: string } | null }).label?.text ?? null, sh.points])
    if (olds.length === incoming.length && olds.every((sh, i) => sig(sh) === sig(incoming[i]))) return s
    const groupRemap = new Map<string, string>()
    const idMap = new Map<string, string>()   // 부대 연결선 재매핑용(옛 id → 새 id)
    const merged = incoming.map(sh => {
      const next = { ...structuredClone(sh), id: makeId(), layer: layerId } as OverlayShape
      idMap.set(sh.id, next.id)
      if (next.group) {
        if (!groupRemap.has(next.group)) groupRemap.set(next.group, makeGroupId())
        next.group = groupRemap.get(next.group)!
      }
      return next
    })
    return {
      ...pushHistory({ ...s, shapes: r.shapes }),
      // 옛 레이어 도형이 빠지면 그걸 가리키던 다른 레이어의 링크도 가지치기한다.
      shapes: pruneUnitLinks([...r.shapes.filter(sh => sh.layer !== layerId), ...remapUnitLinks(merged, idMap)]),
      layers: r.layers,
      selectedId: null,
      selectedIds: [],
    }
  }),

  setHydrated: (v) => set({ hydrated: v }),

  setCaptureImage: (fn) => set({ captureImage: fn }),

  ensureLayer: (source) => set(s => {
    const r = resolveSourceLayer(s, source)
    return { shapes: r.shapes, layers: r.layers, activeLayerId: r.layer.id }
  }),

  addLayer: (name) => set(s => {
    const layer: PlanLayer = { id: makeId(), name: name?.trim() || `레이어 ${s.layers.length + 1}`, visible: true, opacity: 1, color: nextLayerColor(s.layers) }
    return { layers: [...s.layers, layer], activeLayerId: layer.id }
  }),

  renameLayer: (id, name) => set(s => isRefId(id) ? {} : ({
    layers: s.layers.map(l => l.id === id ? { ...l, name } : l),
  })),

  // Keep at least one layer. Reassign the removed layer's shapes to the default
  // layer (or the first remaining), and move the active selection off it.
  removeLayer: (id) => set(s => {
    // MDMP: reference layers are not removable, and the fallback is always an editable layer
    if (isRefId(id)) return s
    if (s.layers.filter(l => !isRefId(l.id)).length <= 1) return s
    const remaining = s.layers.filter(l => l.id !== id)
    const fb = remaining.some(l => l.id === DEFAULT_LAYER_ID) ? DEFAULT_LAYER_ID : remaining.find(l => !isRefId(l.id))!.id
    return {
      layers: remaining,
      shapes: s.shapes.map(sh => sh.layer === id ? ({ ...sh, layer: fb } as OverlayShape) : sh),
      activeLayerId: s.activeLayerId === id ? fb : s.activeLayerId,
    }
  }),

  setLayerVisible: (id, visible) => set(s => ({
    layers: s.layers.map(l => l.id === id ? { ...l, visible } : l),
  })),

  setLayerOpacity: (id, opacity) => set(s => ({
    layers: s.layers.map(l => l.id === id ? { ...l, opacity } : l),
  })),

  // MDMP: a reference layer never becomes the working layer
  setActiveLayer: (id) => set(isRefId(id) ? {} : { activeLayerId: id }),

  assignShapeLayer: (shapeId, layerId) => set(s => isRefId(shapeId) || isRefId(layerId) ? {} : ({
    shapes: s.shapes.map(sh => sh.id === shapeId ? ({ ...sh, layer: layerId } as OverlayShape) : sh),
  })),

  assignShapesLayer: (shapeIds, layerId) => set(s => {
    if (isRefId(layerId)) return {}
    const idSet = new Set(shapeIds.filter(id => !isRefId(id)))
    return { shapes: s.shapes.map(sh => idSet.has(sh.id) ? ({ ...sh, layer: layerId } as OverlayShape) : sh) }
  }),

  snapshotForUndo: () => set(s => pushHistory(s)),

  undo: () => set(s => {
    if (s.history.length === 0) return s
    const prev = s.history[s.history.length - 1]
    return {
      shapes: prev,
      history: s.history.slice(0, -1),
      future: [...s.future, s.shapes],
      selectedId: null,
      selectedIds: [],
    }
  }),

  redo: () => set(s => {
    if (s.future.length === 0) return s
    const next = s.future[s.future.length - 1]
    return {
      shapes: next,
      future: s.future.slice(0, -1),
      history: [...s.history, s.shapes],
      selectedId: null,
      selectedIds: [],
    }
  }),

  // 선택 전체를 버퍼에 복사(1개 또는 다중). 빈 선택이면 버퍼 유지(무변경).
  copyShape: (ids) => set(s => {
    const want = ids?.length ? ids : s.selectedIds
    if (!want.length) return {}
    const picked = s.shapes.filter(sh => want.includes(sh.id))
    return { clipboard: picked.map(sh => structuredClone(sh)) }
  }),

  // 버퍼 전체를 오프셋 붙여넣기. 상대 위치·그룹 관계를 보존하되 그룹 id 는 새로 발급해
  // 붙여넣은 것들이 원본 그룹에 흡수되지 않고 별개의 새 그룹이 되게 한다.
  pasteShape: () => {
    const { clipboard, shapes } = get()
    if (!clipboard.length) return
    const lid = editableLayerId(get())
    if (!lid) return
    const pasted = toEditable(cloneShapes(clipboard, shapes), lid)
    if (!pasted.length) return   // 링크만 복사한 경우 — 잇을 멤버가 없어 아무것도 안 생긴다
    set(s => ({
      ...pushHistory(s),
      shapes: [...s.shapes, ...pasted],
      selectedId: pasted[pasted.length - 1].id,
      selectedIds: pasted.map(p => p.id),
      clipboard: pasted.map(p => structuredClone(p)),
    }))
  },

  placeShapes: (src, delta) => {
    if (!src.length) return
    const { shapes } = get()
    const lid = editableLayerId(get())
    if (!lid) return
    const copies = cloneShapes(src, shapes, 0).map(sh => ({
      ...sh,
      layer: lid,
      ...(isRefId(sh.layer) ? { locked: undefined } : {}),
      points: delta ? sh.points.map(([x, y]) => [x + delta[0], y + delta[1]] as LonLat) : sh.points,
    } as OverlayShape))
    if (!copies.length) return
    set(s => ({
      ...pushHistory(s),
      shapes: [...s.shapes, ...copies],
      selectedId: copies[copies.length - 1].id,
      selectedIds: copies.map(c => c.id),
    }))
  },

  duplicateShapes: (ids) => {
    const { shapes } = get()
    const idSet = new Set(ids)
    // 그린 순서대로 뽑는다 — 붙여넣기와 같은 순서여야 겹치는 도형의 위아래가 같다.
    const picked = shapes.filter(sh => idSet.has(sh.id))
    if (!picked.length) return
    const lid = editableLayerId(get())
    if (!lid) return
    const copies = toEditable(cloneShapes(picked, shapes), lid)
    if (!copies.length) return
    set(s => ({
      ...pushHistory(s),
      shapes: [...s.shapes, ...copies],
      selectedId: copies[copies.length - 1].id,
      selectedIds: copies.map(c => c.id),
    }))
  },
})

// 도면 하나의 저장소 — 화면(호스트)이 도면마다 하나 만들어 편집기에 prop 으로 넘긴다.
export type OverlayEditorStore = StoreApi<State>

export function createOverlayEditorStore(): OverlayEditorStore {
  return createStore<State>()(overlayEditorState)
}
