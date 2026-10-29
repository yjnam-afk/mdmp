// MDMP 펜 도구 over the ported AURON editor — the original 도/서식 편집기 toolbar (펜 필기 · 기호 · 선·화살표 · 영역 ·
// 지우개, 굵기, 필압, 자동 정리, 손바닥 방지, 사각형, 색, 형광, 점선, 기호 팔레트) drives the geo editor:
//   · PenPad   : a pointer layer over the map for what the AURON canvas has no tool for — 펜 필기 / 형광 (freehand →
//                line or, closed, polygon), 사각형 (drag → 4-corner polygon) and 기호 놓기 (tap → palette item).
//                With 손바닥 방지 on, once a pen has been used a finger pans / pinch-zooms the map instead of drawing.
//   · MapTools : the original 확대 · 축소 · ↺15° · ↻15° · N · 맞춤 buttons and the ×zoom · bearing · scale readout.
//   · paletteTool : which geo tool stands for a 기호 팔레트 item (doctrine palettes, config.palettes).
// Shapes are added to the store's working (editable) layer and are ordinary geo shapes (saved, versioned as usual).
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import { createPortal } from 'react-dom'
import type maplibregl from 'maplibre-gl'
import { buildShape, toolMinPoints, type ToolId, type OverlayEditorStore, type PendingOob } from './store/overlayEditor'
import { PRESET_META } from './lib/overlay/presets'
import type { LonLat, OverlayShape, PresetId } from './lib/overlay/types'
import { isRefShape } from './lib/overlay/refLayers'
import { nextPinNumber, PIN_COLOR } from './lib/overlay/memoPins'

export type PenMode = 'pen' | 'hl' | 'rect' | 'mark' | 'text' | 'pin' | 'erase'
export type PenOpts = {
  /** null = the AURON canvas tools are in charge (선 · 화살표 · 다각형 · 원 · 문자 · 부대 …) */
  mode: PenMode | null
  color: string
  width: number
  dash: boolean
  pressure: boolean
  snap: boolean
  palm: boolean
  /** 기호 놓기: the palette item placed by a tap (mode 'mark') */
  mark?: string | null
  /** name given to the next shape drawn with a canvas tool (선 · 화살표 with a palette item, palette presets) */
  nextLabel?: string | null
  /** 편제 배치 (mode 'mark'): the 전투편성 unit the next tap places (aetem BlueOrbatPanel → store.pendingOob) */
  unit?: PendingOob | null
  onUnitPlaced?: () => void
}

/** 편제 트리에서 고른 부대를 한 점에 놓는다 — 그 부대의 부호 (sidc) · 이름 라벨 · oobId 링크 (aetem finalizeDraft 의 pendingOob 경로). */
export function placeOrbat(store: OverlayEditorStore, pick: PendingOob, at: LonLat): boolean {
  const st = store.getState()
  const sh = buildShape('unit', [at], pick.name || '', { ...st.unitConfig, side: 'blue' })
  if (!sh || sh.type !== 'unit') return false
  sh.sidc = pick.sidc
  sh.oobId = pick.id
  if (pick.name) (sh as any).label = { ...((sh as any).label ?? {}), text: pick.name, anchor: 'end' }
  if (pick.designation) (sh as any).designation = pick.designation
  if (pick.higher_formation) (sh as any).higher_formation = pick.higher_formation
  st.snapshotForUndo()
  st.addShape({ ...sh, layer: st.activeLayerId } as OverlayShape)
  return true
}

// ── 기호 팔레트 → geo tool. Doctrine names of config.palettes (atk / def, every layer); anything else is placed as text.
const PALETTE_TOOL: Record<string, ToolId> = {
  '공격개시선': 'preset:pl', '통제선': 'preset:pl', '전초선': 'preset:pl', 'FEBA': 'preset:feba',
  '주공 축선': 'preset:main_attack', '조공 축선': 'preset:aoa', '역습축선': 'preset:aoa',
  '접근로': 'preset:avoap', '적 접근로': 'preset:avoap', '목표': 'preset:obj', '집결지': 'preset:aa',
  '돌파구': 'polygon', '경계지역': 'polygon', '주방어지역': 'polygon', '감시구역': 'polygon', '보호지역': 'polygon', '경계 감시': 'polygon',
  '예비대': 'unit', '적 부대': 'unit', '적 예비대': 'unit', '경계부대': 'unit', '포병진지': 'unit', '지휘소': 'unit', '예비지휘소': 'unit',
  '적 진지': 'preset:strongpoint', '전투진지': 'preset:bp', '예비진지': 'preset:bp', '대비진지': 'preset:bp',
  '위협범위': 'circle', '방공 엄호': 'circle', '연막': 'circle', '적 지원화력': 'circle',
  '적 장애물': 'preset:obstacle_group', '지뢰지대': 'preset:minefield', '개척지점': 'preset:obstacle_lane', '대전차지대': 'preset:at_ditch',
  '철조망': 'preset:wire', '도로차단': 'preset:move_block', '우회로': 'preset:route', '보급로': 'preset:route',
  '관측소': 'preset:op', 'NAI': 'preset:nai', 'TAI': 'preset:tai', 'EA': 'preset:ea', '사격지역': 'preset:ea',
  '결심점': 'preset:dp', '표적': 'preset:circular_target', 'TRP': 'preset:trp', '저지사격': 'preset:linear_target',
  '협조선': 'line', '지휘통제선': 'line', '통신망': 'line', '정찰경로': 'movement_path', 'CP 이동경로': 'movement_path', '경로 통제': 'preset:checkpoint',
}
const ONE_CLICK = new Set<ToolId>(['label'])
/** Geo tool for a palette item (text label when the name has no doctrine symbol here). */
export function paletteTool(name: string): ToolId {
  const t = PALETTE_TOOL[name]
  if (!t) return 'label'
  if (t.startsWith('preset:') && !PRESET_META[t.slice(7) as PresetId]) return 'label'
  return t
}
/** True when a tap places the item (1-point presets, 부대, 문자) — otherwise it is drawn with the canvas tool. */
export function paletteIsPoint(name: string): boolean {
  const t = paletteTool(name)
  return t === 'unit' || ONE_CLICK.has(t) || (t.startsWith('preset:') && toolMinPoints(t) === 1)
}

const dashOf = (o: PenOpts) => (o.dash ? '8,6' : null)

/** One palette item at a lon/lat on the working layer (returns false when nothing could be placed). */
export function placeMark(store: OverlayEditorStore, name: string, at: LonLat): boolean {
  const st = store.getState()
  const t = paletteTool(name)
  if (!paletteIsPoint(name)) return false
  const enemy = /^적 /.test(name)
  const cfg = { ...st.unitConfig, ...(enemy ? { side: 'red' as const } : {}), ...(/지휘소/.test(name) ? { hq: true } : {}) }
  const sh = buildShape(t, [at], name, cfg)
  if (!sh) return false
  if ('label' in sh || sh.type === 'unit') (sh as any).label = { ...((sh as any).label ?? {}), text: name }
  st.snapshotForUndo()
  st.addShape({ ...sh, layer: st.activeLayerId } as OverlayShape)
  return true
}

// 문자 / 메모 핀 (교관 펜 · 펜 도구): tap → the in-app input (PenPad .pen-ask) → a label shape. MDMP port: a 메모 핀 is a
// numbered label (shape.pin = 1, 2, 3… per drawing, drawn as a numbered circle + text — render.ts drawMemoPin).
const ownShapes = (store: OverlayEditorStore) => store.getState().shapes.filter((s) => !isRefShape(s))
export function placeText(store: OverlayEditorStore, kind: 'text' | 'pin', at: LonLat, text: string, color?: string): boolean {
  const t = text.trim()
  if (!t) return false
  const sh = buildShape('label', [at], t)
  if (!sh || sh.type !== 'label') return false
  const st = store.getState()
  if (kind === 'pin') { sh.pin = nextPinNumber(ownShapes(store)); sh.label = { ...sh.label, color: color ?? PIN_COLOR } }
  else if (color) sh.label = { ...sh.label, color }
  st.snapshotForUndo()
  st.addShape({ ...sh, layer: st.activeLayerId } as OverlayShape)
  return true
}

// Ramer–Douglas–Peucker on screen points (px tolerance)
function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts
  const [a, b] = [pts[0], pts[pts.length - 1]]
  let idx = -1, max = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], a, b)
    if (d > max) { max = d; idx = i }
  }
  if (max <= tol) return [a, b]
  return [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)]
}
function segDist(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy
  if (!L) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
const pathLen = (pts: [number, number][]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)

export function PenPad({ map, store, opts, onPen }: { map: maplibregl.Map; store: OverlayEditorStore; opts: PenOpts; onPen?: () => void }) {
  const host = map.getContainer()
  const [live, setLive] = useState<{ pts: [number, number][]; rect?: boolean } | null>(null)
  const draw = useRef<{ id: number; pts: [number, number][]; pr: number[] } | null>(null)
  const nav = useRef(new Map<number, { x: number; y: number }>())
  const penSeen = useRef(false)
  const optsRef = useRef(opts)
  optsRef.current = opts
  // MDMP port: 문자 / 메모 핀 input over the map (replaces window.prompt) — where it goes and what is typed
  const [ask, setAsk] = useState<{ kind: 'text' | 'pin'; at: LonLat } | null>(null)
  const [askText, setAskText] = useState('')
  const [, tick] = useState(0)
  useEffect(() => { setAsk(null); setAskText('') }, [opts.mode])
  // keep the input on its point while the map moves (finger pan with 손바닥 방지, zoom buttons)
  useEffect(() => {
    if (!ask) return
    const f = () => tick((n) => n + 1)
    map.on('move', f)
    return () => { map.off('move', f) }
  }, [ask, map])
  const active = opts.mode === 'pen' || opts.mode === 'hl' || opts.mode === 'rect' || opts.mode === 'mark' || opts.mode === 'text' || opts.mode === 'pin'
  useEffect(() => { if (!active) { draw.current = null; setLive(null); nav.current.clear() } }, [active])
  if (!active) return null
  const closeAsk = () => { setAsk(null); setAskText('') }
  const confirmAsk = () => {
    if (!ask || !askText.trim()) return
    placeText(store, ask.kind, ask.at, askText, optsRef.current.color)
    closeAsk()
  }

  const xy = (e: RPE): [number, number] => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const ll = (p: [number, number]): LonLat => { const q = map.unproject(p); return [q.lng, q.lat] }
  // a finger navigates (not draws) once a pen was used with 손바닥 방지, and a broad contact (palm) never draws
  const navigates = (e: RPE) => e.pointerType === 'touch' && optsRef.current.palm && (penSeen.current || (e.width || 0) > 40)

  const down = (e: RPE<HTMLDivElement>) => {
    if (e.pointerType === 'pen' && !penSeen.current) { penSeen.current = true; onPen?.() }
    ;(e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId)
    if (navigates(e)) { nav.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); return }
    if (draw.current) return
    const o = optsRef.current
    if (o.mode === 'mark') {
      if (o.unit) { if (placeOrbat(store, o.unit, ll(xy(e)))) o.onUnitPlaced?.() }
      else if (o.mark) placeMark(store, o.mark, ll(xy(e)))
      return
    }
    // 문자 / 메모 핀: the tap picks the place and opens the input there (another tap moves it, the typed text stays)
    if (o.mode === 'text' || o.mode === 'pin') { setAsk({ kind: o.mode, at: ll(xy(e)) }); return }
    draw.current = { id: e.pointerId, pts: [xy(e)], pr: [e.pressure || 0.5] }
    setLive({ pts: draw.current.pts, rect: o.mode === 'rect' })
  }
  const move = (e: RPE<HTMLDivElement>) => {
    const n = nav.current
    if (n.has(e.pointerId)) {
      const prev = n.get(e.pointerId)!
      if (n.size === 1) map.panBy([prev.x - e.clientX, prev.y - e.clientY], { duration: 0 })
      else if (n.size === 2) {
        const other = [...n.entries()].find(([k]) => k !== e.pointerId)![1]
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y)
        if (d0 > 0 && d1 > 0) map.setZoom(map.getZoom() + Math.log2(d1 / d0))
      }
      n.set(e.pointerId, { x: e.clientX, y: e.clientY })
      return
    }
    const d = draw.current
    if (!d || d.id !== e.pointerId) return
    const p = xy(e), last = d.pts[d.pts.length - 1]
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2) return
    d.pts = optsRef.current.mode === 'rect' ? [d.pts[0], p] : [...d.pts, p]
    d.pr.push(e.pressure || 0.5)
    setLive({ pts: d.pts, rect: optsRef.current.mode === 'rect' })
  }
  const up = (e: RPE<HTMLDivElement>) => {
    if (nav.current.delete(e.pointerId)) return
    const d = draw.current
    if (!d || d.id !== e.pointerId) return
    draw.current = null; setLive(null)
    finish(d.pts, d.pr)
  }
  const finish = (pts: [number, number][], pr: number[]) => {
    const o = optsRef.current
    const st = store.getState()
    const add = (sh: OverlayShape) => { st.snapshotForUndo(); st.addShape({ ...sh, layer: st.activeLayerId } as OverlayShape) }
    const id = () => `pen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    if (o.mode === 'rect') {
      if (pts.length < 2) return
      const [[x0, y0], [x1, y1]] = pts
      if (Math.abs(x1 - x0) < 8 || Math.abs(y1 - y0) < 8) return
      add({ id: id(), type: 'polygon', points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => ll(p as [number, number])), style: { stroke: o.color, stroke_width: o.width } } as OverlayShape)
      return
    }
    if (pathLen(pts) < 10) return
    const avgP = pr.reduce((s, v) => s + v, 0) / (pr.length || 1)
    const hl = o.mode === 'hl'
    const w = hl ? o.width * 3 : o.pressure ? Math.max(1, Math.round(o.width * Math.min(1.6, Math.max(0.5, avgP * 2)) * 10) / 10) : o.width
    let s = simplify(pts, 1.5)
    const L = pathLen(pts)
    const closed = pts.length > 8 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < Math.max(18, L * 0.08) && L > 80
    if (o.snap && !closed && simplify(pts, Math.max(6, L * 0.04)).length === 2) s = [pts[0], pts[pts.length - 1]]
    if (o.snap && closed) s = simplify(pts, Math.max(4, L * 0.02)).slice(0, -1)
    const style = { stroke: o.color, stroke_width: w, ...(hl ? {} : { stroke_dasharray: dashOf(o) }) }
    if (closed && s.length >= 3) add({ id: id(), type: 'polygon', points: s.map(ll), style, ...(hl ? { opacity: 0.4 } : {}) } as OverlayShape)
    else add({ id: id(), type: 'line', points: s.map(ll), style, ...(hl ? { opacity: 0.4 } : {}) } as OverlayShape)
  }

  const r = live?.rect && live.pts.length === 2 ? live.pts : null
  return createPortal(
    <>
      <div className="pen-pad" data-mode={opts.mode} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        style={{ position: 'absolute', inset: 0, zIndex: 4, touchAction: 'none', cursor: opts.mode === 'mark' ? 'copy' : 'crosshair' }}>
        {live && (
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
            {r ? <rect x={Math.min(r[0][0], r[1][0])} y={Math.min(r[0][1], r[1][1])} width={Math.abs(r[1][0] - r[0][0])} height={Math.abs(r[1][1] - r[0][1])} fill="none" stroke={opts.color} strokeWidth={opts.width} />
              : <polyline points={live.pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={opts.color} strokeWidth={opts.mode === 'hl' ? opts.width * 3 : opts.width}
                strokeOpacity={opts.mode === 'hl' ? 0.4 : 1} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={opts.mode !== 'hl' && opts.dash ? '8 6' : undefined} />}
          </svg>
        )}
      </div>
      {ask && <TextAsk map={map} kind={ask.kind} at={ask.at} n={ask.kind === 'pin' ? nextPinNumber(ownShapes(store)) : null} color={ask.kind === 'pin' ? (opts.color || PIN_COLOR) : opts.color}
        value={askText} onChange={setAskText} onOk={confirmAsk} onCancel={closeAsk} />}
    </>,
    host,
  )
}

// MDMP port: the in-app input of 문자 / 메모 핀 (tablet — no window.prompt): a marker on the tapped point (the pin number)
// and a small card next to it — field, 취소 · 확인 (Enter / Esc). Lives over the map, above the pen pad.
function TextAsk({ map, kind, at, n, color, value, onChange, onOk, onCancel }: {
  map: maplibregl.Map; kind: 'text' | 'pin'; at: LonLat; n: number | null; color: string
  value: string; onChange: (v: string) => void; onOk: () => void; onCancel: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [at])
  const c = map.getContainer()
  const W = c.clientWidth, H = c.clientHeight
  const p = map.project({ lng: at[0], lat: at[1] })
  const cardW = Math.min(260, W - 16)
  const left = Math.max(8, Math.min(W - cardW - 8, p.x - 24))
  const below = p.y + 18 + 112 < H
  const top = below ? p.y + 18 : Math.max(8, p.y - 18 - 112)
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <>
      <span className="pen-ask-at" style={{ left: p.x, top: p.y, background: kind === 'pin' ? color : undefined }} aria-hidden>{kind === 'pin' ? n : '✎'}</span>
      <div className="pen-ask" role="dialog" aria-label={kind === 'pin' ? `메모 핀 ${n}` : '문자 넣기'} style={{ left, top, width: cardW }}
        onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onWheel={stop} onContextMenu={stop}>
        <div className="pen-ask-hd">{kind === 'pin' ? <><i style={{ background: color }}>{n}</i>메모 핀 {n}</> : '문자 넣기'}</div>
        <input ref={input} className="pen-ask-in" value={value} maxLength={80} enterKeyHint="done" spellCheck={false}
          placeholder={kind === 'pin' ? '메모 내용 입력' : '지도에 쓸 글자 입력'}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onOk() } else if (e.key === 'Escape') { e.preventDefault(); onCancel() } }} />
        <div className="pen-ask-bt">
          <span className="pen-ask-tip">다른 곳을 누르면 위치를 옮깁니다</span>
          <button type="button" onClick={onCancel}>취소</button>
          <button type="button" className="ok" disabled={!value.trim()} onClick={onOk}>확인</button>
        </div>
      </div>
    </>
  )
}

/** The original map buttons (확대 · 축소 · ↺15° · ↻15° · N · 맞춤) and the ×zoom · bearing · 1:scale readout. */
// simple (MDMP 학생 편집기): 확대 · 회전 단추 없이 「맞춤」 만 — 태블릿은 두 손가락으로 확대 · 회전한다 (교관 2026-10-29 「여기 영역은 필요한 영역이야?」)
export function MapTools({ map, fit, top = 96, right = 32, simple = false }: { map: maplibregl.Map; fit: () => void; top?: number; right?: number; simple?: boolean }) {
  const z0 = useRef(map.getZoom())
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick((n) => n + 1); map.on('move', f); return () => { map.off('move', f) } }, [map])
  const z = map.getZoom(), b = ((Math.round(map.getBearing()) % 360) + 360) % 360
  const lat = map.getCenter().lat
  const mpp = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z
  const raw = mpp / 0.000264
  const nice = raw >= 1000 ? Math.round(raw / 1000) * 1000 : Math.round(raw / 10) * 10
  const ease = (o: Record<string, number>) => map.easeTo({ ...o, duration: 250 })
  return createPortal(
    <>
      <div className="maptools" style={{ top, right }}>
        {!simple && <button type="button" onClick={() => ease({ zoom: z + 0.5 })} aria-label="확대">+</button>}
        {!simple && <button type="button" onClick={() => ease({ zoom: z - 0.5 })} aria-label="축소">−</button>}
        {!simple && <button type="button" className="ed-rot" onClick={() => ease({ bearing: map.getBearing() - 15 })} aria-label="왼쪽으로 15도 회전">↺15°</button>}
        {!simple && <button type="button" className="ed-rot" onClick={() => ease({ bearing: map.getBearing() + 15 })} aria-label="오른쪽으로 15도 회전">↻15°</button>}
        {!simple && <button type="button" onClick={() => ease({ bearing: 0 })} aria-label="북쪽을 위로 정렬">N</button>}
        <button type="button" onClick={fit} aria-label="화면에 맞춤" style={{ fontSize: 12 }}>맞춤</button>
      </div>
      <span className="ed-readout" style={{ left: 30, bottom: 30 }}>×{(2 ** (z - z0.current)).toFixed(1)} · {b}° · 1:{nice.toLocaleString('en-US')}</span>
    </>,
    map.getContainer(),
  )
}
