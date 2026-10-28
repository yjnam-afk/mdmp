import type {
  OverlayJSON, OverlayShape, ProjectFn, ShapeStyle, ShapeLabel, LonLat,
} from './types'
import { drawMotif } from './decoratedMotifs'
import { amplifiersOf } from './designation'
import { drawLabel, groundLabelScale, setLabelScale, getLabelScale } from './labels'
import { PRESET_DRAW } from './presets'
import { POINT_SYMBOL_MIN_SCALE } from './presets/constants'
import { isNativeShape } from './nativeLayer'
import { symbolFixedSize } from './symbolFixedSize'
import { drawMilitarySymbol, getEchelonMark, drawEchelonGlyph } from '../editor/symbols'
import { catmullRom } from './smooth'
import { resolveUnitLinks } from './unitLink'
import { CLR } from '../theme'

export interface RenderOptions {
  // When true, geometry for shapes handled by MapLibre native layers
  // (line/polygon/arrow/circle) is skipped on the canvas — labels still draw.
  skipNativeTypes?: boolean
  // When true, 'unit' shapes are skipped entirely (the scenario editor draws
  // its roster as separate markers, so overlay units would double up).
  skipUnits?: boolean
  // Multiplier for canvas-drawn attack-axis caps/ticks/tail. They live in screen
  // pixels (not geographic), so without this they stay the same size as the map
  // shrinks on zoom-out and look oversized. Callers derive it from map zoom.
  capScale?: number
  // Multiplier for fixed-pixel symbol glyphs — unit 부호 and single-point marker
  // presets (fire_mark/cop/전투초 …). Like capScale it's derived from map zoom, but
  // it may grow past 1.0 so symbols enlarge when zooming in, and is clamped both
  // ways for legibility. Callers derive it from map zoom via symbolZoomScale.
  symbolScale?: number
  // 부대 연결선(unit_link)의 앵커(부대 부호)를 찾을 목록. 편집기는 레이어별로 따로 그리므로
  // 그 레이어의 shapes 가 아니라 전체(라이브 드래그가 접힌) 목록을 넣는다. 없으면 overlay.shapes.
  anchors?: OverlayShape[]
}

// Attack-axis caps are tuned for a close view (~z15). Below that they're scaled
// down so they don't dwarf the terrain when zoomed out wide; clamped so they
// stay legible at very low zoom and never grow past the tuned size.
export function attackAxisCapScale(zoom: number): number {
  const REF = 15, STEP = 0.16, MIN = 0.4
  return Math.min(1, Math.max(MIN, 1 - (REF - zoom) * STEP))
}

// Unit 부호 and single-point marker glyphs live in screen pixels, so on their own
// they'd stay a constant on-screen size while draped shapes scale with zoom. Scale
// their nominal size by a zoom-derived multiplier so they track zoom too — same
// linear-per-zoom form as attackAxisCapScale, but it may grow past 1.0 (symbols
// get bigger as you zoom in) and is clamped to [MIN, MAX] so they never vanish
// when zoomed out nor dwarf the map when zoomed in. Quantized to 0.1 steps so the
// milsymbol render cache (keyed on pixel size) reuses entries across a zoom sweep
// instead of regenerating the glyph every frame.
// 부호 크기 고정 모드(symbolFixedSize)면 1.0 고정 — 렌더뿐 아니라 hitTest·선택
// bbox 도 이 함수를 경유하므로 여기 한 곳이 유일한 게이트다(판정-렌더 자동 정합).
export function symbolZoomScale(zoom: number): number {
  if (symbolFixedSize()) return 1
  // 줌인 쪽은 더 가파르게(0.3/줌, 상한 2.2) — 종전 0.16/1.6 은 z18.75 에서 성장이 멈춰
  // 확대할수록 지형 대비 부호가 상대적으로 작아졌다(운용자 보고 2026-08-31 "확대 시
  // 기본 크기가 작다"). 기준(z15=1.0)과 줌아웃 쪽(0.16, 하한 0.5)은 종전 그대로 — 회귀 없음.
  const REF = 15, STEP_OUT = 0.16, STEP_IN = 0.3, MIN = 0.5, MAX = 2.2
  const d = zoom - REF
  const raw = Math.min(MAX, Math.max(MIN, 1 + d * (d > 0 ? STEP_IN : STEP_OUT)))
  return Math.round(raw * 10) / 10
}

const DEFAULT_STROKE = '#dc2626'
const DEFAULT_STROKE_WIDTH = 2
// 경계선·선 표지 규모기호 확대 배율 (drawDesignation 전용)
const DESIGNATION_ECHELON_SCALE = 2.8
// × 계열(여단·사단·군단)은 글리프가 12×8 로 납작해 세로를 1.5배 늘려 정사각에 맞추고, 전체는 한 급 작게 —
// 운용자 지적 2026-10-08 "옆으로 말고 위로", 그 뒤 "약간 줄여줘".
const DESIGNATION_X_SCALE = 2.0
const DESIGNATION_X_TALL = 1.5

function applyStroke(ctx: CanvasRenderingContext2D, style?: ShapeStyle) {
  ctx.strokeStyle = style?.stroke ?? DEFAULT_STROKE
  ctx.lineWidth = style?.stroke_width ?? DEFAULT_STROKE_WIDTH
  if (style?.stroke_dasharray) {
    const arr = style.stroke_dasharray.split(/[\s,]+/).map(Number).filter(n => !isNaN(n))
    ctx.setLineDash(arr)
  } else {
    ctx.setLineDash([])
  }
}

function applyFill(ctx: CanvasRenderingContext2D, style?: ShapeStyle): boolean {
  if (!style?.fill) return false
  const op = style.fill_opacity ?? 1
  ctx.fillStyle = style.fill
  ctx.globalAlpha = op
  return true
}

function pathPolyline(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  ctx.beginPath()
  const p0 = project(shape.points[0])
  ctx.moveTo(p0.x, p0.y)
  for (let i = 1; i < shape.points.length; i++) {
    const p = project(shape.points[i])
    ctx.lineTo(p.x, p.y)
  }
}

// px added on each side of the stroke when an outline casing is enabled
const OUTLINE_PAD = 2

function drawLine(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.style?.outline) {
    pathPolyline(ctx, shape, project)
    ctx.save()
    ctx.setLineDash([])   // casing stays solid even under a dashed line
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = shape.style.outline
    ctx.lineWidth = (shape.style?.stroke_width ?? DEFAULT_STROKE_WIDTH) + OUTLINE_PAD * 2
    ctx.stroke()
    ctx.restore()
  }
  applyStroke(ctx, shape.style)
  pathPolyline(ctx, shape, project)
  ctx.stroke()
}

// motifs that ARE the line (no base line underneath)
const MOTIF_REPLACES_LINE = new Set(['obstacle'])

function drawDecoratedLine(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  const motif = shape.style?.motif ?? null
  if (!motif || !MOTIF_REPLACES_LINE.has(motif)) drawLine(ctx, shape, project)
  if (motif) drawMotif(ctx, shape.points, project, motif, shape.style?.stroke ?? DEFAULT_STROKE)
}

function drawArrow(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  applyStroke(ctx, shape.style)
  pathPolyline(ctx, shape, project)
  ctx.stroke()
  // arrowhead at end
  const n = shape.points.length
  const pEnd = project(shape.points[n - 1])
  const pPrev = project(shape.points[n - 2])
  const dx = pEnd.x - pPrev.x, dy = pEnd.y - pPrev.y
  const L = Math.hypot(dx, dy) || 1
  const ux = dx / L, uy = dy / L
  // 촉 크기 = 네이티브 드레이프(nativeLayer.arrowhead: max(40, 굵기×25) m)와 같은 공식.
  // 캔버스는 드래그·선택 순간 이 도형을 대신 그리는데(setDragExclude), 구 픽셀 촉
  // (max(8, 굵기×4)px)은 미터 촉과 크기가 달라 클릭할 때마다 촉이 튀었다(깜빡임, 2026-07-29).
  const gA = shape.points[n - 2], gB = shape.points[n - 1]
  const mPerDegLat = 111_111, mPerDegLon = 111_111 * Math.cos((gB[1] * Math.PI) / 180)
  const segM = Math.hypot((gB[0] - gA[0]) * mPerDegLon, (gB[1] - gA[1]) * mPerDegLat)
  const sizeM = Math.max(40, (shape.style?.stroke_width ?? DEFAULT_STROKE_WIDTH) * 25)
  const head = segM > 0
    ? sizeM * (L / segM)
    : Math.max(8, (shape.style?.stroke_width ?? DEFAULT_STROKE_WIDTH) * 4)   // 영거리 폴백(종전)
  const wing = head * 0.55
  const bx = pEnd.x - ux * head
  const by = pEnd.y - uy * head
  const nx = -uy, ny = ux
  ctx.setLineDash([])
  ctx.fillStyle = shape.style?.stroke ?? DEFAULT_STROKE
  ctx.beginPath()
  ctx.moveTo(pEnd.x, pEnd.y)
  ctx.lineTo(bx + nx * wing, by + ny * wing)
  ctx.lineTo(bx - nx * wing, by - ny * wing)
  ctx.closePath()
  ctx.fill()
}

function drawPolygon(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  ctx.beginPath()
  const p0 = project(shape.points[0])
  ctx.moveTo(p0.x, p0.y)
  for (let i = 1; i < shape.points.length; i++) {
    const p = project(shape.points[i])
    ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
  if (applyFill(ctx, shape.style)) {
    ctx.fill()
    ctx.globalAlpha = 1
  }
  applyStroke(ctx, shape.style)
  ctx.stroke()
}

function drawCircle(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const c = project(shape.points[0])
  const e = project(shape.points[1])
  const r = Math.hypot(e.x - c.x, e.y - c.y)
  ctx.beginPath()
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
  if (applyFill(ctx, shape.style)) {
    ctx.fill()
    ctx.globalAlpha = 1
  }
  applyStroke(ctx, shape.style)
  ctx.stroke()
}

function drawLabelShape(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (!shape.label || shape.points.length === 0) return
  const at = project(shape.points[0])
  if (typeof shape.pin === 'number') { drawMemoPin(ctx, at, shape.pin, shape.label); return }
  drawLabel(ctx, at, shape.label)
}

// MDMP port: 메모 핀 — numbered circle on the point, the memo text on a light band to its right (label ground scale).
export const MEMO_PIN_R = 10
function drawMemoPin(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, n: number, lbl: ShapeLabel) {
  const color = lbl.color ?? '#1E4A78'
  ctx.save()
  ctx.translate(at.x, at.y)
  const s = getLabelScale()
  ctx.scale(s, s)
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.arc(0, 0, MEMO_PIN_R, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.font = `bold ${n >= 10 ? 10 : 12}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(n), 0, 0.5)
  const text = lbl.text?.trim()
  if (text) {
    ctx.font = 'bold 12px system-ui, sans-serif'
    ctx.textAlign = 'left'
    const w = ctx.measureText(text).width
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(MEMO_PIN_R + 3, -9, w + 10, 18)
    ctx.fillStyle = color
    ctx.fillText(text, MEMO_PIN_R + 8, 0.5)
  }
  ctx.restore()
}

// 선을 따라 눕힌 라벨 — (midX, midY) 에서 angle 방향, 선 살짝 위. 왼쪽을 향하면 뒤집어 읽히게 한다.
function drawLabelAlong(ctx: CanvasRenderingContext2D, lbl: ShapeLabel, midX: number, midY: number, angle: number) {
  // Keep text readable: flip if pointing left
  if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI
  ctx.save()
  ctx.translate(midX, midY)
  ctx.rotate(angle)
  const gls = getLabelScale()
  ctx.scale(gls, gls)   // 라벨 지상 고정 크기 통일
  ctx.font = lbl.font ?? '12px system-ui, sans-serif'
  const text = lbl.text
  const m = ctx.measureText(text)
  const pad = 3
  // Position slightly above the line
  const tx = -m.width / 2
  const ty = -6
  if (lbl.background) {
    ctx.fillStyle = lbl.background
    ctx.fillRect(tx - pad, ty - 12, m.width + pad * 2, 14)
  }
  ctx.fillStyle = lbl.color ?? '#0f172a'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, tx, ty)
  ctx.restore()
}

function drawShapeLabel(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (!shape.label) return
  const pts = shape.points
  if (pts.length === 0) return

  const isLineLike = shape.type === 'line' || shape.type === 'arrow' || shape.type === 'decorated_line'

  if (isLineLike && pts.length >= 2) {
    // Draw label along the line direction at the midpoint segment
    const pxPts = pts.map(p => project(p))
    // Find the midpoint of the total pixel length and the segment containing it
    let totalLen = 0
    const segLens: number[] = []
    for (let i = 0; i < pxPts.length - 1; i++) {
      const d = Math.hypot(pxPts[i + 1].x - pxPts[i].x, pxPts[i + 1].y - pxPts[i].y)
      segLens.push(d); totalLen += d
    }
    const half = totalLen / 2
    let acc = 0, midX = 0, midY = 0, angle = 0
    for (let i = 0; i < segLens.length; i++) {
      if (acc + segLens[i] >= half) {
        const t = (half - acc) / segLens[i]
        midX = pxPts[i].x + t * (pxPts[i + 1].x - pxPts[i].x)
        midY = pxPts[i].y + t * (pxPts[i + 1].y - pxPts[i].y)
        angle = Math.atan2(pxPts[i + 1].y - pxPts[i].y, pxPts[i + 1].x - pxPts[i].x)
        break
      }
      acc += segLens[i]
    }
    drawLabelAlong(ctx, shape.label, midX, midY, angle)
    return
  }

  // Non-line shapes: render at anchor point as before
  // Skip label if shape bbox is smaller than text (zoom-out)
  if (pts.length >= 2) {
    const projected = pts.map(p => project(p))
    let minX = Infinity, maxX = -Infinity
    for (const p of projected) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x) }
    const font = shape.label.font ?? '12px system-ui, sans-serif'
    ctx.save(); ctx.font = font
    const textW = ctx.measureText(shape.label.text).width
    ctx.restore()
    if (textW > maxX - minX) return
  }
  const anchor = shape.label.anchor ?? 'end'
  let p: LonLat
  if (anchor === 'start') p = pts[0]
  else if (anchor === 'end') p = pts[pts.length - 1]
  else if (anchor === 'center' || anchor === 'mid') {
    let sx = 0, sy = 0
    for (const pp of pts) { sx += pp[0]; sy += pp[1] }
    p = [sx / pts.length, sy / pts.length]
  } else p = pts[pts.length - 1]
  drawLabel(ctx, project(p), shape.label)
}

// 36 → 44: 기준 줌(z15)에서도 부호가 작다는 운용자 보고(2026-08-31, 여단서식 1456 대비).
// 렌더·hitTest·IPB 칩·화살 기점이 전부 이 상수를 타므로 한 값으로 일관 확대된다.
export const UNIT_SYMBOL_SIZE = 44
// Arrow shaft extends this many px beyond the symbol edge
const UNIT_ARROW_SHAFT = 30

// 부대 부호는 지형에 얹힌 물건처럼 축척을 따른다 — 기준점에서 동쪽 100m 를 투영해 pxPerM 을
// 구하고 GROUND_M 미터에 해당하는 px 로 그린다(라벨의 groundLabelScale 과 같은 방식).
// 줌아웃하면 지형과 같은 비율로 줄어 서로 포개지지 않고, 줌인하면 같이 커진다.
// GROUND_M 165: 기준 줌(z15)에서 종전과 같은 44px 가 나오는 값 — 기준 축척은 불변.
// 크기 고정 모드면 축척과 무관하게 44px.
const UNIT_GROUND_M = 165
const UNIT_MIN_PX = 20, UNIT_MAX_PX = 96

export function unitSymbolPx(project: ProjectFn, refLL: LonLat): number {
  if (symbolFixedSize()) return UNIT_SYMBOL_SIZE
  const mPerDegLon = 111_111 * Math.cos((refLL[1] * Math.PI) / 180)
  const a = project(refLL)
  const b = project([refLL[0] + 100 / mPerDegLon, refLL[1]])
  const pxPerM = Math.hypot(b.x - a.x, b.y - a.y) / 100
  const px = Math.max(UNIT_MIN_PX, Math.min(UNIT_MAX_PX, UNIT_GROUND_M * pxPerM))
  // 2px 격자로 양자화 — milsymbol 캐시가 픽셀 크기로 키를 잡아 연속 줌에서 매 프레임
  // 다시 굽지 않도록.
  return Math.round(px / 2) * 2
}

export function drawUnitArrow(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number,
  ux: number, uy: number,
  strokeColor: string,
  scale = 1,
  arrowHead = true,   // false = 작대기(지연공격) — 화살촉 없이 방향선만
) {
  const edge = UNIT_SYMBOL_SIZE * 0.52 * scale
  const sx = cx + ux * edge, sy = cy + uy * edge
  const ex = cx + ux * (edge + UNIT_ARROW_SHAFT * scale), ey = cy + uy * (edge + UNIT_ARROW_SHAFT * scale)
  const head = 7 * scale, wing = 4 * scale
  const bx = ex - ux * head, by = ey - uy * head
  const nx = -uy, ny = ux
  ctx.save()
  ctx.strokeStyle = strokeColor; ctx.fillStyle = strokeColor
  ctx.lineWidth = 1.5 * scale; ctx.setLineDash([])
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke()
  if (!arrowHead) { ctx.restore(); return }
  ctx.beginPath()
  ctx.moveTo(ex, ey)
  ctx.lineTo(bx + nx * wing, by + ny * wing)
  ctx.lineTo(bx - nx * wing, by - ny * wing)
  ctx.closePath(); ctx.fill()
  ctx.restore()
}

function drawUnit(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.type !== 'unit') return
  const c = project(shape.points[0])
  const size = unitSymbolPx(project, shape.points[0])
  const scale = size / UNIT_SYMBOL_SIZE
  drawMilitarySymbol(ctx, c.x, c.y, size, shape.side, shape.sidc, 'normal', !!shape.style?.stroke_dasharray, shape.spec_rev, amplifiersOf(shape))
  if (shape.points.length >= 2) {
    const h = project(shape.points[1])
    const dx = h.x - c.x, dy = h.y - c.y
    const L = Math.hypot(dx, dy) || 1
    const strokeColor = shape.side === 'blue' ? '#1d4ed8' : '#dc2626'
    drawUnitArrow(ctx, c.x, c.y, dx / L, dy / L, strokeColor, scale, shape.dir_style !== 'stick')
  }
  // 부대명(label)은 입력·저장·편제 링크용으로만 보관하고 지도에는 그리지 않는다
  // (부호 자체로 충분 — 사용자 결정). 다른 도형 라벨은 drawShape 말미에서 계속 그린다.
  // 단대호(designation 등 세 필드)만 부호 옆에 그린다(2026-09-11).
}

// 부대 연결선(unit_link, FP-015): 해석된 points(부호 중심)를 잇되 부호 안쪽은 비운다 — 각 앵커에서
// 부호 반폭보다 조금 큰 만큼 물러나 긋는다. 물러난 뒤 길이가 남지 않는 세그먼트(부호가 겹친 경우)는
// 건너뛴다. 색은 style.stroke 없으면 진영색(drawUnit 의 방향선과 같은 값), 점선은 style 그대로.
const UNIT_LINK_INSET = 0.6   // × UNIT_SYMBOL_SIZE × scale
function drawUnitLink(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, scale = 1) {
  if (shape.type !== 'unit_link' || shape.points.length < 2) return
  const pts = shape.points.map(p => project(p))
  const inset = UNIT_SYMBOL_SIZE * UNIT_LINK_INSET * scale
  ctx.save()
  applyStroke(ctx, shape.style)
  if (!shape.style?.stroke) ctx.strokeStyle = shape.side === 'blue' ? CLR.SIDE_BLUE_DEEPER : CLR.SIDE_RED_DEEPER
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    const L = Math.hypot(b.x - a.x, b.y - a.y)
    if (L <= inset * 2) continue
    const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L
    ctx.moveTo(a.x + ux * inset, a.y + uy * inset)
    ctx.lineTo(b.x - ux * inset, b.y - uy * inset)
  }
  ctx.stroke()
  ctx.restore()
  // 라벨(연포군·사포군)은 묶음의 **가운데**(앵커 평균점)에 똑바로 — 고리로 닫힌 묶음의 이름은
  // 선 위가 아니라 안쪽 한가운데에 있어야 어느 묶음의 이름인지 읽힌다(운용자 지시 2026-09-15).
  // 셋 이상이면 마지막 점은 닫는 점(첫 점 반복)이라 평균에서 뺀다. 둘이면 구간의 중점.
  if (!shape.label) return
  const n = pts.length >= 3 ? pts.length - 1 : pts.length
  let cx = 0, cy = 0
  for (let i = 0; i < n; i++) { cx += pts[i].x; cy += pts[i].y }
  drawLabel(ctx, { x: cx / n, y: cy / n }, { ...shape.label, offset: shape.label.offset ?? [0, 4] })
}

// Geographic arc-length midpoint of a polyline, plus the index of the segment it
// falls on. Anchoring glyphs here (rather than at a screen-space chord midpoint)
// keeps them on the line under 3D terrain drape — see drawBoundary's note.
// Point at a normalized arc-length fraction (frac∈[0,1]) along the polyline,
// using a flat-earth lon-scale so segment lengths match on-screen proportions.
export function geoPointAtFraction(pts: LonLat[], frac: number): { pt: LonLat; segIdx: number } {
  const kx = Math.cos((pts[0][1] * Math.PI) / 180)   // lon scale at this latitude
  const segLens: number[] = []
  let totalLen = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const ex = (pts[i + 1][0] - pts[i][0]) * kx, ey = pts[i + 1][1] - pts[i][1]
    const d = Math.hypot(ex, ey); segLens.push(d); totalLen += d
  }
  const target = totalLen * Math.min(1, Math.max(0, frac))
  let acc = 0
  for (let i = 0; i < segLens.length; i++) {
    if (acc + segLens[i] >= target) {
      const t = segLens[i] > 0 ? (target - acc) / segLens[i] : 0
      return { pt: [pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])], segIdx: i }
    }
    acc += segLens[i]
  }
  return { pt: pts[pts.length - 1], segIdx: Math.max(0, pts.length - 2) }
}

function geoArcMidpoint(pts: LonLat[]): { mid: LonLat; segIdx: number } {
  const { pt, segIdx } = geoPointAtFraction(pts, 0.5)
  return { mid: pt, segIdx }
}

// Bottom-centre anchor of a closed ring: cast a vertical ray DOWN from the ring
// centroid and take the lowest perimeter crossing. Draw-order independent (unlike
// an arc-length fraction), so the designation lands at the geometric bottom centre
// regardless of winding or first vertex. Comparing latitudes on the single line
// lon=cLon needs no cos(lat) scaling (x is fixed). Used for defense-area polygons.
function polygonBottomAnchor(pts: LonLat[]): { anchorLL: LonLat; segIdx: number } {
  let cLon = 0, cLat = 0
  for (const p of pts) { cLon += p[0]; cLat += p[1] }
  cLon /= pts.length; cLat /= pts.length
  const n = pts.length
  let bestLat = Infinity, bestSeg = -1
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n]   // (i+1)%n includes the closing edge
    if ((a[0] - cLon) * (b[0] - cLon) <= 0 && a[0] !== b[0]) {   // crosses lon=cLon
      const t = (cLon - a[0]) / (b[0] - a[0])
      const crossLat = a[1] + t * (b[1] - a[1])
      if (crossLat < cLat && crossLat < bestLat) { bestLat = crossLat; bestSeg = i }
    }
  }
  if (bestSeg < 0) { const { mid, segIdx } = geoArcMidpoint(pts); return { anchorLL: mid, segIdx } }
  return { anchorLL: [cLon, bestLat], segIdx: bestSeg }
}

// Defense-area designation: when a polygon carries an echelon, draw the unit-size
// glyph at the bottom centre of the ring — same mechanism as drawBoundary. No
// left/right labels. No-op for plain polygons (no echelon).
function drawPolygonDesignation(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.type !== 'polygon' || !shape.echelon || shape.points.length < 3) return
  const color = shape.style?.stroke ?? DEFAULT_STROKE
  const { anchorLL, segIdx } = polygonBottomAnchor(shape.points)
  const p = project(anchorLL)
  const n = shape.points.length
  const a = project(shape.points[segIdx]), b = project(shape.points[(segIdx + 1) % n])
  const dx = b.x - a.x, dy = b.y - a.y
  const dl = Math.hypot(dx, dy) || 1
  drawDesignation(ctx, p.x, p.y, -(dy / dl), dx / dl, shape.echelon, undefined, undefined, color)
}

function drawBoundary(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, drawLine = true) {
  if (shape.type !== 'boundary' || shape.points.length < 2) return
  const color = shape.style?.stroke ?? '#1f2937'

  // Smoothed control points — a hand-drawn boundary curve. The native draped
  // line uses the same spline (see shapeToFeatures), and the glyph/labels below
  // anchor to this curve so they stay on the line.
  const pts = catmullRom(shape.points)

  // The separating polyline. Skipped when MapLibre draws it as a native draped
  // line in 3D; the echelon glyph + side labels below are always canvas-drawn.
  if (drawLine) {
    applyStroke(ctx, shape.style)
    ctx.beginPath()
    const p0 = project(pts[0])
    ctx.moveTo(p0.x, p0.y)
    for (let i = 1; i < pts.length; i++) {
      const p = project(pts[i])
      ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
  }

  // Anchor the glyph + labels at the GEOGRAPHIC midpoint, then project that single
  // point. In 3D the polyline is terrain-draped and map.project is terrain-aware, so
  // the projected geographic midpoint lands on the draped line. A screen-space chord
  // midpoint (averaging projected endpoints) floats off the line and swims as the
  // camera pitches.
  const { mid: midLL, segIdx: midSeg } = geoArcMidpoint(pts)
  const midP = project(midLL)
  const a = project(pts[midSeg]), b = project(pts[midSeg + 1])
  const dx = b.x - a.x, dy = b.y - a.y
  const dl = Math.hypot(dx, dy) || 1
  drawDesignation(ctx, midP.x, midP.y, -(dy / dl), dx / dl, shape.echelon, shape.leftLabel, shape.rightLabel, color)
}

// Echelon glyph centered on the line plus optional left/right text
// labels straddling it along the perpendicular (nx,ny). Shared by boundaries and
// line designation markers. (midX,midY) is the anchor point on the line.
function drawDesignation(
  ctx: CanvasRenderingContext2D,
  midX: number, midY: number, nx: number, ny: number,
  echelon: string, leftLabel: string | undefined, rightLabel: string | undefined,
  color: string,
) {
  const mark = getEchelonMark(echelon)
  const isX = mark.kind === 'squad' || mark.kind === 'division' || mark.kind === 'corps'
  const sx = isX ? DESIGNATION_X_SCALE : DESIGNATION_ECHELON_SCALE, sy = isX ? sx * DESIGNATION_X_TALL : sx
  // 글리프는 선 방향으로 돌려 늘 선과 직교하게 — 화면 기준으로 두면 세로 경계선에서 막대(I·II)가
  // 선에 묻힌다(운용자 지적 2026-10-08). 뒤집히지 않게 ±90° 안으로.
  let ang = Math.atan2(-nx, ny)
  if (ang > Math.PI / 2) ang -= Math.PI
  else if (ang <= -Math.PI / 2) ang += Math.PI
  ctx.save()
  // 경계선 규모기호 + 좌/우 부대 라벨을 지상 고정 크기로 통일 — 중점으로 옮겨 gls 로
  // 스케일하고 이하 좌표는 중점 기준 상대값으로 그린다.
  // 14px: 종전 12px 는 지상 고정 하한과 곱해져 편집기 기본 축척에서 읽히지 않았다
  // (운용자 지적 2026-09-03 "전투지경선 텍스트가 너무 작음"). 좌우 간격(off)도 같이 벌린다.
  const gls = getLabelScale()
  ctx.translate(midX, midY)
  ctx.scale(gls, gls)
  ctx.font = 'bold 14px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'

  // 규모기호·좌/우 부대 번호 모두 흰 바탕 없이 글자만 — 바탕 상자가 지도를 가린다
  // (운용자 지적 2026-09-15).
  // 라벨은 법선 방향으로 띄운다 — 글리프 반폭(14) + 틈(4) + 글자가 법선 쪽으로 차지하는 반폭(세로 선이면 글자 너비).
  const label = (sign: number, text: string) => {
    const half = ctx.measureText(text).width / 2 * Math.abs(nx) + 7 * Math.abs(ny)
    const off = 18 + half
    ctx.fillStyle = color
    ctx.fillText(text, sign * nx * off, sign * ny * off)
  }

  // 규모기호는 부호 위 표식과 같은 글리프라 그대로 두면 14px 글자 옆에서 작다 —
  // 경계선·선 표지에서만 키운다(운용자 지적 2026-09-15 "눈에 잘 안 띈다").
  if (mark.kind !== 'none') {
    ctx.save()
    ctx.rotate(ang)
    ctx.scale(sx, sy)
    drawEchelonGlyph(ctx, 0, 0, mark, color)
    ctx.restore()
  }

  if (leftLabel) label(1, leftLabel)
  if (rightLabel) label(-1, rightLabel)
  ctx.restore()
}

// Designation markers placed at arbitrary arc-length fractions along a plain
// line. Always canvas-drawn (like boundary glyphs) so they survive 3D drape.
function drawLineMarkers(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.type !== 'line' || !shape.markers?.length || shape.points.length < 2) return
  const color = shape.style?.stroke ?? DEFAULT_STROKE
  const pts = shape.points
  for (const m of shape.markers) {
    const { pt, segIdx } = geoPointAtFraction(pts, m.t)
    const p = project(pt)
    const a = project(pts[segIdx]), b = project(pts[segIdx + 1])
    const dx = b.x - a.x, dy = b.y - a.y
    const dl = Math.hypot(dx, dy) || 1
    drawDesignation(ctx, p.x, p.y, -(dy / dl), dx / dl, m.echelon, m.leftLabel, m.rightLabel, color)
  }
}

// Broad axis-of-advance arrow: an outline-only constant-width band following the
// clicked centerline, terminating in a wide triangular head. Band thickness scales
// with stroke_width. Canvas path is used only during drag; steady state drapes via
// the native polygon (see axisArrowRing in nativeLayer.ts).
function drawAxisArrow(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.type !== 'axis_arrow' || shape.points.length < 2) return
  const pts = shape.points.map(project)
  const n = pts.length
  const color = shape.style?.stroke ?? '#1f2937'
  const half = Math.max(4, (shape.style?.stroke_width ?? 3) * 2.5)
  const headHalf = half * 2.1
  const headLen = half * 3.0

  const tip = pts[n - 1]
  const prev = pts[n - 2]
  const segLen = Math.hypot(tip.x - prev.x, tip.y - prev.y) || 1
  const ux = (tip.x - prev.x) / segLen, uy = (tip.y - prev.y) / segLen
  // Arrowhead base: pull back from the tip along the final segment.
  const baseLen = Math.min(headLen, segLen)
  const base = { x: tip.x - ux * baseLen, y: tip.y - uy * baseLen }
  // Band centerline = all vertices except the last, plus the head base.
  const cl = pts.slice(0, n - 1).concat([base])

  const left: { x: number; y: number }[] = []
  const right: { x: number; y: number }[] = []
  for (let i = 0; i < cl.length; i++) {
    let dx = 0, dy = 0
    if (i > 0) { const a = cl[i].x - cl[i - 1].x, b = cl[i].y - cl[i - 1].y; const l = Math.hypot(a, b) || 1; dx += a / l; dy += b / l }
    if (i < cl.length - 1) { const a = cl[i + 1].x - cl[i].x, b = cl[i + 1].y - cl[i].y; const l = Math.hypot(a, b) || 1; dx += a / l; dy += b / l }
    const dl = Math.hypot(dx, dy) || 1
    const nx = -(dy / dl), ny = dx / dl
    left.push({ x: cl[i].x + nx * half, y: cl[i].y + ny * half })
    right.push({ x: cl[i].x - nx * half, y: cl[i].y - ny * half })
  }
  const hnx = -uy, hny = ux
  const headLeft = { x: base.x + hnx * headHalf, y: base.y + hny * headHalf }
  const headRight = { x: base.x - hnx * headHalf, y: base.y - hny * headHalf }

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(left[0].x, left[0].y)
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y)
  ctx.lineTo(headLeft.x, headLeft.y)
  ctx.lineTo(tip.x, tip.y)
  ctx.lineTo(headRight.x, headRight.y)
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y)
  ctx.closePath()
  // Outline-only — matches the native draped polygon (which renders with no fill).
  ctx.lineJoin = 'round'
  ctx.lineWidth = shape.style?.stroke_width ?? 3
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
}

// Trace the centerline back from the tip (last point) along the polyline,
// sampling geographic points and projecting them. project() is terrain-aware, so
// the samples land on the 3D-draped line instead of a straight screen chord.
// Returns screen points tip→back with cumulative screen arc-length, up to maxPx.
type TailPt = { x: number; y: number; d: number }
function drapedTail(pts: LonLat[], project: ProjectFn, maxPx: number): TailPt[] {
  const tip = project(pts[pts.length - 1])
  const out: TailPt[] = [{ x: tip.x, y: tip.y, d: 0 }]
  let acc = 0, prev = tip
  for (let i = pts.length - 1; i > 0 && acc < maxPx; i--) {
    for (let s = 1; s <= 10 && acc < maxPx; s++) {
      const t = s / 10
      const p = project([
        pts[i][0] + t * (pts[i - 1][0] - pts[i][0]),
        pts[i][1] + t * (pts[i - 1][1] - pts[i][1]),
      ])
      acc += Math.hypot(p.x - prev.x, p.y - prev.y)
      out.push({ x: p.x, y: p.y, d: acc })
      prev = p
    }
  }
  return out
}

// Point + forward (tip-ward) unit tangent at screen arc-length `dist` back from
// the tip along a draped tail. Lets the echelon ticks ride the draped line.
function sampleTail(tail: TailPt[], dist: number): { x: number; y: number; ux: number; uy: number } {
  for (let i = 1; i < tail.length; i++) {
    if (tail[i].d >= dist) {
      const seg = tail[i].d - tail[i - 1].d || 1, t = (dist - tail[i - 1].d) / seg
      const x = tail[i - 1].x + t * (tail[i].x - tail[i - 1].x)
      const y = tail[i - 1].y + t * (tail[i].y - tail[i - 1].y)
      const dx = tail[i - 1].x - tail[i].x, dy = tail[i - 1].y - tail[i].y, l = Math.hypot(dx, dy) || 1
      return { x, y, ux: dx / l, uy: dy / l }
    }
  }
  const last = tail[tail.length - 1], a = tail[Math.max(0, tail.length - 2)]
  const dx = a.x - last.x, dy = a.y - last.y, l = Math.hypot(dx, dy) || 1
  return { x: last.x, y: last.y, ux: dx / l, uy: dy / l }
}

// Thin axis-of-advance line: a polyline carrying an echelon mark at its
// midpoint and an end cap (filled arrowhead or open bracket) at the head — the
// last point. Like drawBoundary, the polyline drapes natively in 3D (drawLine
// false) while the cap + echelon stay canvas-drawn, anchored at projected
// geographic points so they ride the draped line.
function drawAttackAxis(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, drawLine = true, scale = 1) {
  if (shape.type !== 'attack_axis' || shape.points.length < 2) return
  const color = shape.style?.stroke ?? '#1f2937'
  const pts = shape.points
  const w = shape.style?.stroke_width ?? 3

  if (drawLine) {
    applyStroke(ctx, shape.style)
    ctx.beginPath()
    const p0 = project(pts[0])
    ctx.moveTo(p0.x, p0.y)
    for (let i = 1; i < pts.length; i++) {
      const p = project(pts[i])
      ctx.lineTo(p.x, p.y)
    }
    ctx.stroke()
  }

  // Tail wings: an open ">" chevron at the start (first point), vertex on the
  // line and the two arms splaying backward (-u) and outward (±n).
  {
    const s = project(pts[0])
    const nxt = project(pts[1])
    const sl = Math.hypot(nxt.x - s.x, nxt.y - s.y) || 1
    const sux = (nxt.x - s.x) / sl, suy = (nxt.y - s.y) / sl
    const snx = -suy, sny = sux
    const back = Math.max(18, w * 7) * scale, out = Math.max(13, w * 5) * scale
    ctx.save()
    ctx.setLineDash([])
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(3, w + 1)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(s.x - sux * back + snx * out, s.y - suy * back + sny * out)
    ctx.lineTo(s.x, s.y)
    ctx.lineTo(s.x - sux * back - snx * out, s.y - suy * back - sny * out)
    ctx.stroke()
    ctx.restore()
  }

  // End cap oriented along the final segment, at the head (last point).
  const tip = project(pts[pts.length - 1])
  const prev = project(pts[pts.length - 2])
  const L = Math.hypot(tip.x - prev.x, tip.y - prev.y) || 1
  const ux = (tip.x - prev.x) / L, uy = (tip.y - prev.y) / L
  const nx = -uy, ny = ux
  ctx.save()
  ctx.setLineDash([])
  ctx.strokeStyle = color
  ctx.fillStyle = color
  // Echelon anchor for the bracket cap: a point + tangent on the draped line,
  // centered between the bracket arms. Null for the arrow cap (it uses the
  // line midpoint instead).
  let brkAnchor: { x: number; y: number; ux: number; uy: number } | null = null
  if (shape.cap === 'arrow') {
    const head = Math.max(10, w * 4) * scale
    const wing = head * 0.55
    const bx = tip.x - ux * head, by = tip.y - uy * head
    ctx.beginPath()
    ctx.moveTo(tip.x, tip.y)
    ctx.lineTo(bx + nx * wing, by + ny * wing)
    ctx.lineTo(bx - nx * wing, by - ny * wing)
    ctx.closePath()
    ctx.fill()
  } else {
    // Open bracket "[": a tall bar across the tip with two LONG arms running
    // back along the axis toward the line — the echelon ticks sit inside it. The
    // arms are offset off the DRAPED centerline (sampled back from the tip) so
    // they follow 3D terrain instead of shooting off as a straight screen chord.
    const half = Math.max(24, w * 8) * scale    // half-height of the vertical bar
    const arm = Math.max(58, w * 19) * scale    // arm length — long enough to hold 3 ticks
    const bulge = half * 0.45   // how far the front bar bows outward (forward)
    ctx.lineWidth = Math.max(3, w + 1)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const tail = drapedTail(pts, project, arm)
    const top: { x: number; y: number }[] = [], bot: { x: number; y: number }[] = []
    for (let i = 0; i < tail.length; i++) {
      const a = tail[Math.max(0, i - 1)], b = tail[Math.min(tail.length - 1, i + 1)]
      const dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy) || 1   // forward (tip-ward)
      const pnx = -dy / l, pny = dx / l
      top.push({ x: tail[i].x + pnx * half, y: tail[i].y + pny * half })
      bot.push({ x: tail[i].x - pnx * half, y: tail[i].y - pny * half })
    }
    const t0 = sampleTail(tail, 0)   // forward tangent at the tip, for the bowed bar
    // One continuous stroke: top arm (back→front) → bowed front bar → bottom arm.
    ctx.beginPath()
    ctx.moveTo(top[top.length - 1].x, top[top.length - 1].y)
    for (let i = top.length - 2; i >= 0; i--) ctx.lineTo(top[i].x, top[i].y)
    ctx.quadraticCurveTo(tail[0].x + t0.ux * bulge, tail[0].y + t0.uy * bulge, bot[0].x, bot[0].y)
    for (let i = 1; i < bot.length; i++) ctx.lineTo(bot[i].x, bot[i].y)
    ctx.stroke()
    brkAnchor = sampleTail(tail, arm * 0.55)   // center the ticks between the arms
  }
  ctx.restore()

  // Echelon ticks: tall vertical strokes crossing the axis — the hand-drawn
  // "III" mark. Bracket caps hold them between the arms; arrow caps center them
  // on the line midpoint (with orientation taken from the midpoint segment).
  const mark = getEchelonMark(shape.echelon)
  const count = (mark.kind === 'bars' || mark.kind === 'dots') ? mark.n : 0
  let cx: number, cy: number, tux: number, tuy: number, tnx: number, tny: number
  if (shape.cap === 'bracket' && brkAnchor) {
    cx = brkAnchor.x; cy = brkAnchor.y
    tux = brkAnchor.ux; tuy = brkAnchor.uy; tnx = -brkAnchor.uy; tny = brkAnchor.ux
  } else {
    const { mid, segIdx } = geoArcMidpoint(pts)
    const m = project(mid)
    const a = project(pts[segIdx]), b = project(pts[segIdx + 1])
    const dl = Math.hypot(b.x - a.x, b.y - a.y) || 1
    tux = (b.x - a.x) / dl; tuy = (b.y - a.y) / dl
    tnx = -tuy; tny = tux
    cx = m.x; cy = m.y
  }
  ctx.save()
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  if (count > 0) {
    const tickHalf = Math.max(16, w * 5.5) * scale
    const gap = Math.max(11, w * 3.8) * scale
    const start = -(gap * (count - 1)) / 2
    for (let i = 0; i < count; i++) {
      const off = start + i * gap
      const px = cx - tux * off, py = cy - tuy * off          // step along the axis
      const ax = px + tnx * tickHalf, ay = py + tny * tickHalf
      const bx = px - tnx * tickHalf, by = py - tny * tickHalf // perpendicular tick
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by)
      ctx.lineWidth = Math.max(2.5, w); ctx.strokeStyle = color; ctx.stroke()
    }
  } else if (mark.kind === 'squad' || mark.kind === 'caret') {
    drawEchelonGlyph(ctx, cx, cy, mark, color)
  }
  ctx.restore()
}

// Live scenario route: a dashed polyline with a dot at each waypoint and a
// direction arrowhead at the end. Plain navigation path, not a tactical graphic.
function drawMovementPath(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const color = shape.style?.stroke ?? '#0891b2'
  applyStroke(ctx, shape.style)
  pathPolyline(ctx, shape, project)
  ctx.stroke()
  ctx.save()
  ctx.setLineDash([])
  ctx.fillStyle = color
  for (const pt of shape.points) {
    const p = project(pt)
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill()
  }
  const n = shape.points.length
  const pEnd = project(shape.points[n - 1]), pPrev = project(shape.points[n - 2])
  const dx = pEnd.x - pPrev.x, dy = pEnd.y - pPrev.y, L = Math.hypot(dx, dy) || 1
  const ux = dx / L, uy = dy / L, head = 10, wing = head * 0.55
  const bx = pEnd.x - ux * head, by = pEnd.y - uy * head, nx = -uy, ny = ux
  ctx.beginPath()
  ctx.moveTo(pEnd.x, pEnd.y)
  ctx.lineTo(bx + nx * wing, by + ny * wing)
  ctx.lineTo(bx - nx * wing, by - ny * wing)
  ctx.closePath(); ctx.fill()
  ctx.restore()
}

// Single-point marker presets (fire_mark/cop/전투초, combat_outpost, checkpoint …)
// are fixed-pixel glyphs: with only points[0] there's no geographic extent to
// size from, so — like unit 부호 — they'd stay a constant on-screen size while
// draped shapes scale with zoom. Scale the glyph about its projected center so it
// tracks zoom too. Gate on points.length === 1 (identical to hitTest's single-
// point branch) so multi-point presets, which are geographic and already scale,
// are untouched. The transform is undone by drawShape's surrounding save/restore.
function drawPreset(
  ctx: CanvasRenderingContext2D,
  shape: OverlayShape,
  project: ProjectFn,
  drawer: (c: CanvasRenderingContext2D, s: OverlayShape, p: ProjectFn, skipGeometry?: boolean) => void,
  scale: number,
  gls: number,
) {
  // 점 표지(1점 프리셋)는 줌아웃 축소에 하한을 둔다 — 부대 부호처럼 0.5배까지 줄이면 협조점·
  // 전투초가 안 보인다(운용자 지적 2026-09-03). 확대 쪽은 공용 배율 그대로.
  // 도형별 크기 배율(style.size)은 줌 배율 위에 곱한다 — 편집 패널 「크기」 슬라이더.
  const s = shape.points.length === 1 ? Math.max(scale, POINT_SYMBOL_MIN_SCALE) * (shape.style?.size ?? 1) : scale
  if (s !== 1 && shape.points.length === 1) {
    const c = project(shape.points[0])
    ctx.translate(c.x, c.y)
    ctx.scale(s, s)
    ctx.translate(-c.x, -c.y)
    // 글리프는 symbolScale 로 커지되 라벨은 지상 고정 — 바깥 scale 을 보정해 순수 gls 로.
    setLabelScale(gls / s)
  } else {
    setLabelScale(gls)
  }
  drawer(ctx, shape, project)
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: OverlayShape,
  project: ProjectFn,
  opts?: RenderOptions,
) {
  if (opts?.skipUnits && shape.type === 'unit') return
  ctx.save()
  // 모든 라벨을 지상 고정 크기로 통일 — 셰이프마다 gls 를 세팅하면 drawLabel(및 아래
  // fillText 경로)이 이 값으로 스케일한다. 점 표지는 drawPreset 에서 gls/symbolScale 로 보정.
  const gls = shape.points.length ? groundLabelScale(project, shape.points[0]) : 1
  setLabelScale(gls)
  const skipGeometry = !!opts?.skipNativeTypes && isNativeShape(shape)
  if (!skipGeometry) {
    switch (shape.type) {
      case 'line':           drawLine(ctx, shape, project); drawLineMarkers(ctx, shape, project); break
      case 'decorated_line': drawDecoratedLine(ctx, shape, project); break
      case 'arrow':          drawArrow(ctx, shape, project); break
      case 'polygon':        drawPolygon(ctx, shape, project); drawPolygonDesignation(ctx, shape, project); break
      case 'circle':         drawCircle(ctx, shape, project); break
      case 'label':          drawLabelShape(ctx, shape, project); ctx.restore(); return
      case 'unit':           drawUnit(ctx, shape, project); ctx.restore(); return
      case 'boundary':       drawBoundary(ctx, shape, project, true); break
      case 'axis_arrow':     drawAxisArrow(ctx, shape, project); break
      case 'attack_axis':    drawAttackAxis(ctx, shape, project, true, opts?.capScale ?? 1); break
      case 'movement_path':  drawMovementPath(ctx, shape, project); break
      case 'unit_link':      drawUnitLink(ctx, shape, project, opts?.symbolScale ?? 1); ctx.restore(); return   // 라벨은 안에서 그린다
      case 'preset': {
        const drawer = PRESET_DRAW[shape.preset_id]
        if (drawer) drawPreset(ctx, shape, project, drawer, opts?.symbolScale ?? 1, gls)
        ctx.restore()
        return
      }
    }
  } else if (shape.type === 'boundary') {
    // Native layer draped the polyline; still draw the echelon glyph + labels.
    drawBoundary(ctx, shape, project, false)
  } else if (shape.type === 'attack_axis') {
    // Native layer draped the polyline; still draw the cap + echelon mark.
    drawAttackAxis(ctx, shape, project, false, opts?.capScale ?? 1)
  } else if (shape.type === 'line') {
    // Native layer draped the polyline; still draw the designation markers.
    drawLineMarkers(ctx, shape, project)
  } else if (shape.type === 'polygon') {
    // Native layer draped the fill+ring; still draw the defense-area echelon glyph.
    drawPolygonDesignation(ctx, shape, project)
  } else if (shape.type === 'preset') {
    // Native layer draped the geometry; draw decorations only (labels/glyphs).
    const drawer = PRESET_DRAW[shape.preset_id]
    if (drawer) drawer(ctx, shape, project, true)
    ctx.restore()
    return
  }
  // Labels are point-based — render on canvas even when geometry was skipped.
  if (shape.label) drawShapeLabel(ctx, shape, project)
  ctx.restore()
}

export function renderOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: OverlayJSON | null | undefined,
  project: ProjectFn,
  opts?: RenderOptions,
) {
  if (!overlay || !overlay.shapes) return
  // unit_link 는 좌표가 없다 — 앵커 목록(기본 = 이 overlay)에서 부호 위치를 풀어 그린다.
  for (const shape of resolveUnitLinks(overlay.shapes, opts?.anchors ?? overlay.shapes)) drawShape(ctx, shape, project, opts)
}
