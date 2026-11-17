// GeoEditor — MDMP adapter around the ported AURON 작전 투명도 편집기 (OverlayEditorCanvas, ㈜인피닉).
//
// · value      : the geo overlay to edit ({shapes, layers, name}); null/undefined = empty drawing
// · area       : scenario.area — initial camera for a drawing without shapes (saved shapes re-fit the camera)
// · reference  : other overlays shown with the drawing (「함께 보이기」 / scenario 적 배치 / 학생 도식) — loaded into the
//                editor document as LOCKED plan layers 「참고 · <label>」 (lib/overlay/refLayers.ts), listed in the 레이어
//                panel with eye toggles, never editable, never saved (stripped from onSave / onChange / getValue)
// · onSave     : persistence — called by the editor's 저장 button / Ctrl+S, or by controlRef.current.save()
// · readOnly   : view only — value and references are all locked layers named by their labels (value: valueLabel),
//                the select tool only, no save path at all
// Each instance owns its QueryClient (the AURON editor uses react-query internally) and its zustand store.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type maplibregl from 'maplibre-gl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './styles/geo.css'
import OverlayEditorCanvas, { type OverlayCamera, type OverlayEditorControl, type OverlayPersistence } from './components/overlay/OverlayEditorCanvas'
import { createOverlayEditorStore, type ToolId } from './store/overlayEditor'
import { AREAS, type AreaId } from './lib/maplibre/areas'
import type { OverlayJSON, OverlayShape, PlanLayer } from './lib/overlay/types'
import { buildRefDoc, isRefId, isRefShape, refsOutOfSync, stripRefs, syncRefs, type RefDoc, type RefSource } from './lib/overlay/refLayers'
import { PenPad, MapTools, placeMark, placeOrbat, paletteIsPoint, type PenOpts } from './PenPad'
import { AetemAnalysis } from './AetemAnalysis'
import type { PendingOob } from './store/overlayEditor'
import { DEFAULT_LAYER_ID } from './lib/overlay/layers'

export type { ToolId } from './store/overlayEditor'
export type { OverlayShape, PlanLayer } from './lib/overlay/types'
export type { PenOpts, PenMode } from './PenPad'
export { paletteTool, paletteIsPoint } from './PenPad'
export { memoPins, pinCaption, type MemoPin } from './lib/overlay/memoPins'

/** Geo overlay (AURON OverlayJSON-compatible subset, lon/lat WGS84). */
export type GeoValue = { shapes: OverlayShape[]; layers: PlanLayer[]; name?: string }
/** Scenario map area — same shape as domain.ts ScenarioArea. */
export type GeoArea = { center: [number, number]; zoom: number; bearing?: number; bounds?: [[number, number], [number, number]]; region?: string }
/** A shown (never edited / saved) drawing — one locked layer named `label` (editor: 「참고 · label」). key = stable identity
 *  (defaults to label) that keeps the layer's eye state while the reference list changes; color = layer swatch. */
export type GeoReference = { shapes: OverlayShape[]; layers?: PlanLayer[]; label?: string; opacity?: number; key?: string; color?: string; /** MDMP: 처음엔 꺼 둔다 (레이어 패널 눈으로 켠다) */ hidden?: boolean }
export type GeoEditorHandle = {
  /** Save through onSave (same path as the toolbar button). Rejects when onSave throws. */
  save(): Promise<void>
  /** Current drawing (after load). */
  getValue(): GeoValue
  /** PNG of the current map view (null when the map is not ready). */
  capture(): Promise<Blob | null>
  /** Current map camera (null before the map has loaded) — e.g. 「현재 화면을 작전지역으로 지정」. bounds = [[w,s],[e,n]] of the view. */
  getCamera(): GeoCamera | null
  /** Switch the active tool (host-side tool buttons). Ignored when toolFilter excludes it or readOnly. */
  setTool(tool: ToolId): void
  /** Active tool. */
  getTool(): ToolId
  /** Undo / redo of the drawing (host buttons 되돌리기 · 다시). */
  undo(): void
  redo(): void
  /** Drop a 기호 팔레트 item at a screen point (palette drag). false = outside the map or not a point item. */
  placeAt(clientX: number, clientY: number, name: string): boolean
  /** 편제 배치 (aetem BlueOrbatPanel): put a 전투편성 unit (부호 · 이름 · oobId) at a screen point. false = outside the map / read-only. */
  placeUnitAt(clientX: number, clientY: number, pick: PendingOob): boolean
  /** Centre the map on the unit shape linked to this 편제 id and select it. false = none placed. */
  locateOob(oobId: string): boolean
  /** Remove every unit shape linked to this 편제 id (undoable). Returns how many went. */
  removeOob(oobId: string): number
}
export type GeoCamera = { center: [number, number]; zoom: number; bearing: number; bounds: [[number, number], [number, number]] }

export interface GeoEditorProps {
  value?: GeoValue | null
  area?: GeoArea | null
  /** 지도가 뜨면 area 범위로 다시 맞춘다 (저장된 그림이 있어도) — 답안 평가 교관 주석: 주석 두세 개에 맞춰 크게 확대되어 열렸다 */
  fitArea?: boolean
  readOnly?: boolean
  /** 참고 도형 (reference) 을 눌러도 세부 속성 칸을 열지 않는다 — 교관 채점 화면 */
  noRefPanel?: boolean
  toolFilter?: ToolId[]
  reference?: GeoReference[]
  /** readOnly: layer name of `value` (default value.name, else '도면'). */
  valueLabel?: string
  onSave?: (json: GeoValue) => Promise<void>
  height?: number | string
  /** Identity of the drawing — changing it remounts the editor and reloads `value` (e.g. other layer/COA/restored version). */
  docKey?: string
  /** Bearing memory key (per task); default 'mdmp'. */
  memoryKey?: string
  /** Called on every edit after load and after each save; dirty = differs from the loaded/last saved drawing. */
  onChange?: (json: GeoValue, dirty: boolean) => void
  /** Hide the editor's own 저장 button (host has its own). */
  hideSave?: boolean
  /** Compact AURON chrome (no header toolbar; autosaves via onSave ~0.9 s after each edit). */
  chromeless?: boolean
  /** Imperative handle (save / getValue / capture). */
  handleRef?: { current: GeoEditorHandle | null }
  /** Pre-select the unit side (e.g. 'red' for the 적 방책 layer). */
  defaultUnitSide?: 'blue' | 'red'
  /** Extra controls injected at the left of the editor toolbar. */
  headerExtra?: ReactNode
  /** MDMP: 편제 옆칸 content (왼쪽 레일 「편제」) — 전투편성 → 지도 배치 */
  orbatPanel?: ReactNode
  /** MDMP: 가져오기 옆칸 content (왼쪽 레일 「가져오기」) — 내가 그린 방책도 → 이 방책도 */
  importPanel?: ReactNode
  /** MDMP 학생 편집기 간소화 — OverlayEditorCanvas.simple · MapTools.simple */
  simple?: boolean
  noAutoPane?: boolean
  className?: string
  style?: CSSProperties
  /** MDMP 펜 도구 (PenPad.tsx): host toolbar state — pen / 형광 / 사각형 / 기호 놓기 / 문자 / 메모 핀 / 지우개, colour, width …
   *  Shapes drawn with the canvas tools also take its colour / width / dash and nextLabel. */
  pen?: PenOpts
  /** First pen (stylus) contact — 「펜 연결됨」. */
  onPen?: () => void
  /** The active canvas tool changed. finished = it went back to select because a shape was just completed. */
  onToolChange?: (tool: ToolId, finished: boolean) => void
  /** Undo / redo availability changed. */
  onHistory?: (canUndo: boolean, canRedo: boolean) => void
  /** Original map buttons (확대 · 축소 · 회전 · N · 맞춤) and the zoom / bearing / scale readout over the map. */
  mapTools?: boolean
  /** MDMP: 「크게」 (전체 화면) 편집기 — aetem 지형 분석 레이어 단추 (관측 영역 · 가시권 · 접근로). 작은 칸 · 문제지 지도에는 없다 */
  analysis?: boolean
  /** Name of the working (default) layer instead of AURON's 「기본」 — e.g. 「교관 주석」 on the grading page. Also restores
   *  it when the layer would fall back to 「기본」 (name cleared in the 레이어 panel, a drawing saved without the name). */
  workLayerName?: string
  /** MDMP: pictures laid on the map (별지 그림 맞춤 — corners [tl, tr, br, bl] as [lng, lat]), under the drawing. */
  images?: GeoImage[]
  /** MDMP: the maplibre map once it exists (null when it goes) — e.g. to read taps on the map. */
  onMap?: (map: maplibregl.Map | null) => void
}
export type GeoImage = { key: string; url: string; corners: [number, number][]; opacity?: number }

const cameraOf = (a?: GeoArea | null): OverlayCamera | undefined => {
  if (!a) return undefined
  const okLL = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n))
  if (Array.isArray(a.bounds) && okLL(a.bounds[0]) && okLL(a.bounds[1])) return { bounds: a.bounds, bearing: a.bearing }
  if (okLL(a.center)) return { center: a.center, zoom: Number.isFinite(a.zoom) ? a.zoom : 12, bearing: a.bearing }
  return undefined
}

// stable ids of shape arrays (reference signature without hashing the shapes)
const arrIds = new WeakMap<object, number>()
let nextArrId = 1
const idOf = (o: object) => { let n = arrIds.get(o); if (!n) { n = nextArrId++; arrIds.set(o, n) } return n }

// 가시권 관측 지점 (aetem 지형 분석): 고른 도형의 점 → 없으면 그린 관측소 (OP) · 아군 부대 (참고 층 제외) — 경위도 [lng, lat]
function observersOf(st: { shapes: OverlayShape[]; selectedIds: string[] }): [number, number][] {
  const pt = (sh: OverlayShape) => { const p = (sh as { points?: [number, number][] }).points?.[0]; return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] as [number, number] : null }
  const own = st.shapes.filter((sh) => !isRefShape(sh) && !sh.hidden)
  const sel = own.filter((sh) => st.selectedIds.includes(sh.id)).map(pt).filter(Boolean) as [number, number][]
  if (sel.length) return sel
  return own.filter((sh) => (sh.type === 'preset' && sh.preset_id === 'op') || (sh.type === 'unit' && sh.side === 'blue')).map(pt).filter(Boolean) as [number, number][]
}

export default function GeoEditor({
  value, area, readOnly, noRefPanel, toolFilter, reference, valueLabel, onSave, height = 560, docKey = 'geo', memoryKey = 'mdmp',
  onChange, hideSave, chromeless, handleRef, defaultUnitSide, headerExtra, orbatPanel, importPanel, simple, noAutoPane, className, style, pen, onPen, onToolChange, onHistory, mapTools, analysis, workLayerName,
  images, onMap, fitArea,
}: GeoEditorProps) {
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  useEffect(() => {
    if (!map || !fitArea) return
    const c = cameraOf(area)
    if (!c?.bounds) return
    const t = setTimeout(() => { try { map.fitBounds(c.bounds as any, { bearing: c.bearing ?? 0, padding: 20, duration: 0 }) } catch { /* 지도가 이미 내려감 */ } }, 400)
    return () => clearTimeout(t)
  }, [map, fitArea]) // eslint-disable-line react-hooks/exhaustive-deps
  const onMapRef = useRef(onMap)
  onMapRef.current = onMap
  useEffect(() => { onMapRef.current?.(map) }, [map])
  // MDMP: georeferenced pictures — one image source + raster layer each (under the canvas the shapes are drawn on);
  // re-added after a style change (base map switch) through 'styledata'
  const imgSig = (images ?? []).map((g) => `${g.key}|${g.url}|${g.corners.flat().join(',')}|${g.opacity ?? 0.75}`).join(';')
  useEffect(() => {
    if (!map) return undefined
    const list = images ?? []
    const ids = list.map((g) => 'mdmp-img-' + g.key)
    const apply = () => {
      if (!map.isStyleLoaded()) return
      for (const lyr of map.getStyle().layers ?? []) if (lyr.id.startsWith('mdmp-img-') && !ids.includes(lyr.id)) { map.removeLayer(lyr.id); if (map.getSource(lyr.id)) map.removeSource(lyr.id) }
      for (const g of list) {
        const id = 'mdmp-img-' + g.key
        const coordinates = g.corners as [[number, number], [number, number], [number, number], [number, number]]
        const src = map.getSource(id) as maplibregl.ImageSource | undefined
        if (src) src.updateImage({ url: g.url, coordinates })
        else map.addSource(id, { type: 'image', url: g.url, coordinates })
        if (!map.getLayer(id)) map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': g.opacity ?? 0.75, 'raster-fade-duration': 0 } })
        else map.setPaintProperty(id, 'raster-opacity', g.opacity ?? 0.75)
      }
    }
    apply()
    map.on('styledata', apply)
    return () => { map.off('styledata', apply) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, imgSig])
  const penRef = useRef(pen)
  penRef.current = pen
  const cbRef = useRef({ onToolChange, onHistory })
  cbRef.current = { onToolChange, onHistory }
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }))
  const store = useMemo(() => createOverlayEditorStore(), [docKey])
  const valueRef = useRef(value)
  valueRef.current = value
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly
  const controlRef = useRef<OverlayEditorControl | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const toolFilterRef = useRef(toolFilter)
  toolFilterRef.current = toolFilter

  const persistence = useMemo<OverlayPersistence>(() => ({
    async load() {
      const v = valueRef.current
      if (readOnlyRef.current || !v || (!v.shapes?.length && !v.layers?.length)) return null
      const d = stripRefs({ shapes: v.shapes ?? [], layers: v.layers ?? [] })
      return { overlay_id: docKey, shapes: d.shapes, layers: d.layers.length ? d.layers : undefined }
    },
    async save(json: OverlayJSON) {
      if (readOnlyRef.current) return
      // reference layers are never saved (the editor already strips them — again here, the last gate)
      const d = stripRefs({ shapes: json.shapes, layers: json.layers ?? [] })
      await onSaveRef.current?.({ shapes: d.shapes, layers: d.layers, name: valueRef.current?.name })
      return { updated_at: new Date().toISOString() }
    },
  }), [docKey])

  // Reference layers in the DOCUMENT (AURON 레이어 panel parity): one locked layer per shown drawing. Rebuilt only when
  // what is shown changes (signature of the shape / layer arrays, labels, opacity), then kept in the store by a
  // subscription — it also restores them after anything that replaces the shapes (load, undo across a toggle).
  const sources: RefSource[] = (reference ?? []).filter((x) => x?.shapes?.length).map((x, i) => ({
    key: x.key ?? x.label ?? `ref${i}`,
    label: x.label ?? `도면 ${i + 1}`, // MDMP: 「참고 ·」 머리말 없음 — 레이어 패널의 「참고 레이어 · 보기 전용」 묶음이 이미 말한다 (이름이 잘렸다)
    shapes: x.shapes, layers: x.layers, opacity: x.opacity ?? 0.45, color: x.color, hidden: x.hidden,
  }))
  if (readOnly && value?.shapes?.length) sources.push({ key: 'value', label: valueLabel || value.name || '도면', shapes: value.shapes, layers: value.layers, opacity: 1 })
  const refSig = sources.map((s) => `${s.key}|${s.label}|${idOf(s.shapes)}.${s.layers ? idOf(s.layers) : 0}|${s.opacity}|${s.color ?? ''}`).join(';;')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const refDoc = useMemo<RefDoc>(() => buildRefDoc(sources), [refSig])
  const viewOnly = !!readOnly
  useEffect(() => {
    let applied: RefDoc | null = null
    const apply = () => {
      const st = store.getState()
      if (applied === refDoc && !refsOutOfSync(st, refDoc, viewOnly)) return
      applied = refDoc
      store.setState(syncRefs(st, refDoc, viewOnly))
    }
    apply()
    return store.subscribe(apply)
  }, [store, refDoc, viewOnly])

  // 보기 전용 (방책 단계의 왼쪽 칸 — 교관 2026-10-30 「작은 화면으로는 못 그리게」): 저장본 불러오기 (load) 가 없어 카메라가 도형에 맞춰지지 않았다 —
  // 처음 한 번 보이는 도형 (방책도 · 참고 층) 범위로 맞춘다
  const roFitRef = useRef(false)
  useEffect(() => {
    if (!readOnly || !map || roFitRef.current) return
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
    for (const x of sources.filter((y) => !y.hidden)) for (const sh of (x.shapes ?? []) as { points?: [number, number][] }[]) for (const p of sh?.points ?? []) {
      const [lng, lat] = p; if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
      if (lng < a) a = lng; if (lat < b) b = lat; if (lng > c) c = lng; if (lat > d) d = lat
    }
    if (a > c || b > d) return
    map.fitBounds([[a, b], [c, d]], { padding: 40, maxZoom: 15, animate: false })
    roFitRef.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, map, refSig])

  // MDMP: the working layer keeps the host's name (workLayerName) — never AURON's 「기본」 (fresh store, a reload, the
  // 레이어 panel's blank-name fallback). An empty name while typing is left alone.
  useEffect(() => {
    if (!workLayerName) return
    const fix = () => {
      const st = store.getState()
      const l = st.layers.find((x) => x.id === DEFAULT_LAYER_ID)
      if (l && l.name === '기본') st.renameLayer(DEFAULT_LAYER_ID, workLayerName)
    }
    fix()
    return store.subscribe(fix)
  }, [store, workLayerName])

  // 펜 도구 ↔ store: 지우개 deletes what is tapped (select tool hit test); new canvas shapes take the toolbar colour /
  // width / dash and the pending palette name; tool and undo state are reported to the host.
  useEffect(() => {
    let seen: Set<string> | null = null
    let lastTool = store.getState().tool
    let lastLen = store.getState().shapes.length
    let lastH = ''
    let inside = false // our own store writes below notify this listener again — handle those once, not recursively
    return store.subscribe((st) => {
      if (inside) return
      inside = true
      try { onState(st) } finally { inside = false; lastLen = store.getState().shapes.length }
    })
    function onState(st: ReturnType<typeof store.getState>) {
      const p = penRef.current
      const grew = st.shapes.length > lastLen
      lastLen = st.shapes.length
      if (st.tool !== lastTool) { lastTool = st.tool; cbRef.current.onToolChange?.(st.tool, st.tool === 'select' && grew) }
      const h = (st.history.length ? 1 : 0) + ':' + (st.future.length ? 1 : 0)
      if (h !== lastH) { lastH = h; cbRef.current.onHistory?.(st.history.length > 0, st.future.length > 0) }
      if (!st.hydrated) return
      if (!seen) { seen = new Set(st.shapes.map((s) => s.id)); return }
      if (p?.mode === 'erase') {
        const ids = st.selectedIds.filter((id) => !isRefId(id))
        if (ids.length) { st.snapshotForUndo(); st.removeShapes(ids); return }
      }
      const fresh = st.shapes.filter((s) => !seen!.has(s.id))
      if (!fresh.length) return
      fresh.forEach((s) => seen!.add(s.id))
      if (!p || readOnlyRef.current) return
      // shapes from the PenPad (ids pen_…) already carry the toolbar style
      const patches = fresh.filter((s) => !isRefShape(s) && !s.id.startsWith('pen_')).flatMap((s) => {
        const patch: Record<string, unknown> = {}
        if (s.type === 'line' || s.type === 'arrow' || s.type === 'polygon' || s.type === 'circle') {
          patch.style = { ...((s as any).style ?? {}), stroke: p.color, stroke_width: p.width, ...(s.type === 'line' || s.type === 'arrow' ? { stroke_dasharray: p.dash ? '8,6' : null } : {}) }
        }
        // the palette name (e.g. 「공격개시선」 on a 통제선, 「주공 축선」 on an arrow) names the shape just drawn
        if (p.nextLabel && s.type !== 'label' && s.type !== 'unit_link') patch.label = { ...((s as any).label ?? {}), text: p.nextLabel }
        return Object.keys(patch).length ? [{ id: s.id, patch: patch as any }] : []
      })
      if (patches.length) st.updateShapes(patches)
    }
  }, [store])
  // a pen-pad mode (펜 · 형광 · 사각형 · 기호 · 문자 · 메모 핀) or 지우개 takes over from the canvas drawing tools
  // (지우개 starts with an empty selection — what was selected before must not be erased by switching to it)
  useEffect(() => {
    if (!pen?.mode) return
    const st = store.getState()
    if (pen.mode === 'erase' && st.selectedIds.length) st.setSelection([])
    if (store.getState().tool !== 'select') store.getState().setTool('select')
  }, [pen?.mode, store])

  const camera = useMemo(() => cameraOf(area), [area?.center?.[0], area?.center?.[1], area?.zoom, area?.bearing, JSON.stringify(area?.bounds ?? null)])
  const areaId = area?.region && area.region in AREAS ? (area.region as AreaId) : undefined

  useEffect(() => {
    if (!handleRef) return
    handleRef.current = {
      save: () => (controlRef.current ? controlRef.current.save() : Promise.resolve()),
      getValue: () => { const st = store.getState(); const d = stripRefs({ shapes: st.shapes, layers: st.layers }); return { shapes: d.shapes, layers: d.layers, name: valueRef.current?.name } },
      capture: async () => { const cap = store.getState().captureImage; return cap ? cap({ fit: false }) : null },
      getCamera: () => {
        const m = mapRef.current
        if (!m) return null
        try {
          const c = m.getCanvas(), w = c.clientWidth, h = c.clientHeight
          // view extent from the four canvas corners (getBounds is conservative with terrain / rotation)
          const ll = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => m.unproject([x, y]))
          const lons = ll.map((p) => p.lng), lats = ll.map((p) => p.lat)
          const ctr = m.getCenter()
          return {
            center: [ctr.lng, ctr.lat], zoom: m.getZoom(), bearing: m.getBearing(),
            bounds: [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
          }
        } catch { return null }
      },
      setTool: (tool: ToolId) => {
        if (readOnlyRef.current) return
        const f = toolFilterRef.current
        if (f && !f.includes(tool)) return
        // a host tool pick starts a fresh shape: nothing stays selected (the 세부 속성 drawer closes on the tablet layout)
        if (store.getState().selectedIds.length) store.getState().setSelection([])
        store.getState().setTool(tool)
      },
      getTool: () => store.getState().tool,
      undo: () => store.getState().undo(),
      redo: () => store.getState().redo(),
      placeAt: (cx: number, cy: number, name: string) => {
        const m = mapRef.current
        if (!m || readOnlyRef.current || !paletteIsPoint(name)) return false
        const r = m.getContainer().getBoundingClientRect()
        if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return false
        const q = m.unproject([cx - r.left, cy - r.top])
        return placeMark(store, name, [q.lng, q.lat])
      },
      placeUnitAt: (cx: number, cy: number, pick: PendingOob) => {
        const m = mapRef.current
        if (!m || readOnlyRef.current) return false
        const r = m.getContainer().getBoundingClientRect()
        if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return false
        const q = m.unproject([cx - r.left, cy - r.top])
        return placeOrbat(store, pick, [q.lng, q.lat])
      },
      locateOob: (oobId: string) => {
        const m = mapRef.current
        const sh = store.getState().shapes.find((s) => s.type === 'unit' && (s as any).oobId === oobId)
        if (!m || !sh || !sh.points?.length) return false
        try { m.easeTo({ center: sh.points[0] as any, duration: 400 }) } catch { /* map not ready */ }
        store.getState().selectExact(sh.id)
        return true
      },
      removeOob: (oobId: string) => {
        if (readOnlyRef.current) return 0
        const st = store.getState()
        const ids = st.shapes.filter((s) => s.type === 'unit' && (s as any).oobId === oobId).map((s) => s.id)
        if (ids.length) { st.snapshotForUndo(); st.removeShapes(ids) }
        return ids.length
      },
    }
    return () => { handleRef.current = null }
  }, [handleRef, store])

  const onChangeCb = useMemo(() => (onChange
    ? (j: OverlayJSON, dirty: boolean) => { const d = stripRefs({ shapes: j.shapes, layers: j.layers ?? [] }); onChange({ shapes: d.shapes, layers: d.layers, name: valueRef.current?.name }, readOnlyRef.current ? false : dirty) }
    : undefined), [onChange])

  return (
    <div className={'geo-root' + (className ? ' ' + className : '')} style={{ height, display: 'flex', flexDirection: 'column', ...style }}>
      <QueryClientProvider client={qc}>
        <OverlayEditorCanvas
          key={docKey}
          scn="mdmp"
          overlayId={docKey}
          situationId={memoryKey}
          store={store}
          area={areaId}
          camera={camera}
          persistence={persistence}
          viewOnly={viewOnly}
          hostHint={!!pen}
          noRefPanel={noRefPanel}
          toolFilter={readOnly ? ['select'] : toolFilter}
          hideSave={hideSave || readOnly}
          chromeless={chromeless}
          expectMissing
          headerExtra={headerExtra}
          orbatPanel={orbatPanel}
          importPanel={importPanel}
          simple={simple}
          noAutoPane={noAutoPane}
          defaultUnitSide={defaultUnitSide}
          onChange={onChangeCb}
          controlRef={controlRef}
          onMapReady={(m) => { mapRef.current = m; setMap(m) }}
          onMapRemove={() => { mapRef.current = null; setMap(null) }}
          source="draw"
        />
        {map && pen && !readOnly && <PenPad map={map} store={store} opts={pen} onPen={onPen} />}
        {map && analysis && <AetemAnalysis map={map} top={chromeless ? 112 : 124} right={(chromeless ? 22 : 32) + 56} observers={() => observersOf(store.getState())} />}
        {map && mapTools && <MapTools map={map} simple={simple} top={chromeless ? 112 : 124} right={chromeless ? 22 : 32} fit={() => {
          const c = cameraOf(area)
          if (c?.bounds) map.fitBounds(c.bounds as any, { bearing: c.bearing ?? 0, padding: 20, duration: 300 })
          else if (c?.center) map.easeTo({ center: c.center as any, zoom: c.zoom, bearing: c.bearing ?? 0, duration: 300 })
          else map.easeTo({ bearing: 0, duration: 300 })
        }} />}
      </QueryClientProvider>
    </div>
  )
}
