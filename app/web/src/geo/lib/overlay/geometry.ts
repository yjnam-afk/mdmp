// Pure geometry + hit-testing helpers for the overlay editor.
//
// Extracted from pages/OverlayEditor.tsx — all functions are module-level and
// pure (no closure over component state), so they live in lib/overlay alongside
// render.ts / types.ts. Screen-space inputs are pixel coords; geo inputs are
// LonLat. Behaviour is locked by lib/overlay/geometry.test.ts.

import type { LonLat, OverlayShape } from '@geo/lib/overlay/types'
import { unitSymbolPx, geoPointAtFraction, MEMO_PIN_R } from '@geo/lib/overlay/render'
import { amplifiersOf } from '@geo/lib/overlay/designation'
import { getLabelScale } from '@geo/lib/overlay/labels'
import { milsymbolEnabled } from '@geo/lib/sidc/flag'
import { measureMilsymbolUnit } from '@geo/lib/sidc/milsymbolAdapter'
import { TICK_FRAC as CONTAIN_TICK_FRAC } from '@geo/lib/overlay/presets/contain'
import {
  AMP_MAX as FIX_AMP_MAX, HEAD_FRAC as FIX_HEAD_FRAC, TAIL_FRAC as FIX_TAIL_FRAC,
} from '@geo/lib/overlay/presets/fix'

export const R_EARTH = 6371000

export function geoBearing(from: LonLat, to: LonLat): number {
  const lat1 = from[1] * (Math.PI / 180), lat2 = to[1] * (Math.PI / 180)
  const dLon = (to[0] - from[0]) * (Math.PI / 180)
  const y = Math.sin(dLon) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon)
  return ((Math.atan2(y, x) * (180 / Math.PI)) + 360) % 360
}

export function geoDistance(a: LonLat, b: LonLat): number {
  const lat1 = a[1] * (Math.PI / 180), lat2 = b[1] * (Math.PI / 180)
  const dLat = (b[1] - a[1]) * (Math.PI / 180)
  const dLon = (b[0] - a[0]) * (Math.PI / 180)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return R_EARTH * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))
}

export function geoDestination(from: LonLat, bearingDeg: number, distM: number): LonLat {
  const d = distM / R_EARTH
  const bearingRad = bearingDeg * (Math.PI / 180)
  const lat1 = from[1] * (Math.PI / 180)
  const lon1 = from[0] * (Math.PI / 180)
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearingRad))
  const lon2 = lon1 + Math.atan2(Math.sin(bearingRad) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2))
  return [lon2 * (180 / Math.PI), lat2 * (180 / Math.PI)]
}

// ── Hit-testing ────────────────────────────────────────────────────────────

// 결정적 지점 고정 크기 — 운용자 결정 2026-10-09 · 가정값. 교범상 점/작은 구역이라 그리는 손에
// 크기를 맡기지 않고, 한 번 찍은 점을 중심으로 이 한 변의 정사각을 놓는다.
export const DECISIVE_POINT_SIDE_M = 200

// 중심 c 에서 한 변 sideM 미터인 축 정렬 정사각 4모서리(TL, TR, BR, BL — lat 큰 쪽=북=위).
export function squareAround(c: LonLat, sideM: number): LonLat[] {
  const h = sideM / 2
  const dLat = geoDestination(c, 0, h)[1] - c[1]
  const dLon = geoDestination(c, 90, h)[0] - c[0]
  return [[c[0] - dLon, c[1] + dLat], [c[0] + dLon, c[1] + dLat], [c[0] + dLon, c[1] - dLat], [c[0] - dLon, c[1] - dLat]]
}

export function pointInPolygon(mx: number, my: number, pts: { x: number; y: number }[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y
    if ((yi > my) !== (yj > my) && mx < ((xj - xi) * (my - yi)) / (yj - yi) + xi)
      inside = !inside
  }
  return inside
}

export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

// 기본 화살표(type 'arrow')의 드레이프 촉 삼각형(px) — 렌더 정본(nativeLayer.arrowhead:
// sizeM = max(40, 굵기×25)m, 날개 0.55×)과 같은 공식. 굵기가 크면 촉이 본선보다 훨씬
// 큰데 bbox·판정이 센터라인만 보면 촉이 통째로 빠진다(2026-07-29 스크린샷 재현).
function arrowHeadTrianglePx(
  s: OverlayShape, pts: { x: number; y: number }[],
): { x: number; y: number }[] | null {
  if (s.type !== 'arrow' || pts.length < 2) return null
  const n = pts.length
  const tip = pts[n - 1], prev = pts[n - 2]
  const segPx = Math.hypot(tip.x - prev.x, tip.y - prev.y)
  const segM = geoDistance(s.points[n - 2], s.points[n - 1])
  if (segM <= 0 || segPx <= 0) return null
  const headPx = Math.max(40, (s.style?.stroke_width ?? 3) * 25) * (segPx / segM)
  const ux = (tip.x - prev.x) / segPx, uy = (tip.y - prev.y) / segPx
  const bx = tip.x - ux * headPx, by = tip.y - uy * headPx
  const wing = headPx * 0.55
  return [tip, { x: bx - uy * wing, y: by + ux * wing }, { x: bx + uy * wing, y: by - ux * wing }]
}

// aoa/avoap/main_attack/axis_arrow 드레이프 밴드의 반폭(m) — 렌더 정본(axisArrowRing·arrowWidthM)과
// 같은 공식. 히트 판정이 렌더 폭과 어긋나지 않게 하는 단일 참조점.
function fatArrowHalfM(s: OverlayShape): number | null {
  if (s.type === 'axis_arrow') {
    let lenM = 0
    for (let i = 1; i < s.points.length; i++) lenM += geoDistance(s.points[i - 1], s.points[i])
    return Math.max(4, Math.min(Math.max(40, (s.style?.stroke_width ?? 3) * 25), lenM * AXIS_WIDTH_LEN_FRAC))
  }
  const w = arrowWidthM(s)
  return w == null ? null : w / 2
}

export function hitTest(
  shapes: OverlayShape[],
  mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
  scale = 1,  // zoom-derived symbol scale (symbolZoomScale) — units & markers grow with it
): string | null {
  // 마우스 전용 전제로 죈 값들(2026-07-29) — 터치 운용이 생기면 여기부터 되돌릴 것.
  const THRESH = 6
  const POINT_HIT_RADIUS = 20  // single-point marker radius — 점 표지 기본 반지름(16~20px, 2026-09-03 확대)에 맞춤

  // Pass 1: point-like shapes (units, labels, single-point markers) – prioritised
  // so they can be selected even when inside area shapes. Project only what each
  // branch needs (bbox / points[0]) rather than every vertex — this runs on every
  // hover mousemove and each project() is a terrain query in 3D.
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]
    if (s.points.length === 0) continue

    if (s.type === 'label' || s.type === 'unit') {
      const b = pixelBbox(s, project)   // 라벨은 실제 텍스트 폭 측정 bbox — 여유 ±1px 만
      if (mx >= b.minX - 1 && mx <= b.maxX + 1 && my >= b.minY - 1 && my <= b.maxY + 1) return s.id
      continue
    }

    // single-point shapes (fire_mark, combat_outpost, checkpoint, strongpoint) —
    // their glyph scales with zoom (drawPreset), so grow the touch radius the same
    // way, floored at the base so shrunk markers stay easy to select.
    if (s.points.length === 1) {
      const p0 = project(s.points[0])
      // 도형별 크기 배율(style.size)도 판정 반경에 곱한다 — 키운 협조점은 키운 만큼 잡힌다.
      const k = s.style?.size ?? 1
      if (Math.hypot(p0.x - mx, p0.y - my) < Math.max(POINT_HIT_RADIUS, POINT_HIT_RADIUS * scale) * k) return s.id
    }
  }

  // Pass 2: area / line shapes
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]
    if (s.type === 'label' || s.type === 'unit') continue
    const pts = s.points.map(p => project(p))
    if (pts.length === 0 || pts.length === 1) continue

    // 견제(contain): 반원 호 + 안쪽 빗살 — 원판이 아니라 볼록한 반쪽의 고리 띠
    // (호 ~ 빗살 안끝, 두께 R×TICK_FRAC)만 판정. draw() 와 같은 캐논 기하.
    if (s.type === 'preset' && s.preset_id === 'contain') {
      const a = pts[0], b = pts[1]
      const R = Math.hypot(b.x - a.x, b.y - a.y) / 2
      if (R >= 1) {
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2
        const ux = (b.x - a.x) / (2 * R), uy = (b.y - a.y) / (2 * R)
        const nx = uy, ny = -ux                          // 볼록 방향 (draw 와 동일)
        const d = Math.hypot(mx - cx, my - cy)
        const onConvexHalf = (mx - cx) * nx + (my - cy) * ny >= -THRESH
        if (onConvexHalf && d <= R + THRESH && d >= R * (1 - CONTAIN_TICK_FRAC) - THRESH) return s.id
      }
      continue
    }

    // 고착(fix): 밑동→화살촉 축의 taper 코일 화살표 — 밑동 중심 원판이 아니라
    // 코일 포락선(밑이 넓고 촉 쪽으로 좁아지는 띠) 안만 판정. draw() 와 같은 캐논 비율.
    if (s.type === 'preset' && s.preset_id === 'fix') {
      const p0 = pts[0], p1 = pts[1]
      const L = Math.hypot(p1.x - p0.x, p1.y - p0.y)
      if (L >= 1) {
        const ux = (p1.x - p0.x) / L, uy = (p1.y - p0.y) / L
        const u = (mx - p0.x) * ux + (my - p0.y) * uy          // 축 방향 좌표
        const v = Math.abs(-(mx - p0.x) * uy + (my - p0.y) * ux)  // 축 수직 거리
        if (u >= -THRESH && u <= L + THRESH) {
          const uc = Math.min(1, Math.max(0, (u / L - FIX_TAIL_FRAC) / (1 - FIX_TAIL_FRAC - FIX_HEAD_FRAC)))
          const env = L * FIX_AMP_MAX * Math.min(1, uc / 0.15) * (1 - 0.6 * uc)  // draw 의 taper 포락선
          if (v <= Math.max(THRESH, env + THRESH)) return s.id
        }
      }
      continue
    }

    // 포위(encirclement): 원 고리(중심+반지름) — 원판이 아니라 테두리 띠만 판정. 섬멸(destroy): 중심을 지나는 X 두 선.
    if (s.type === 'preset' && s.preset_id === 'encirclement') {
      const r = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      const d = Math.hypot(mx - pts[0].x, my - pts[0].y)
      if (Math.abs(d - r) <= THRESH) return s.id
      continue
    }
    if (s.type === 'preset' && s.preset_id === 'destroy') {
      const L = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      if (L >= 1) {
        const ux = (pts[1].x - pts[0].x) / L, uy = (pts[1].y - pts[0].y) / L
        const u = (mx - pts[0].x) * ux + (my - pts[0].y) * uy, v = -(mx - pts[0].x) * uy + (my - pts[0].y) * ux
        if ((Math.abs(v) <= THRESH && Math.abs(u) <= L + THRESH) || (Math.abs(u) <= THRESH && Math.abs(v) <= L + THRESH)) return s.id
      }
      continue
    }

    // circle / obj / nai / tai: center+edge → test if inside radius
    if (s.type === 'circle' || (s.type === 'preset' && (s.preset_id === 'obj' || s.preset_id === 'nai' || s.preset_id === 'tai'))) {
      const r = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      if (Math.hypot(mx - pts[0].x, my - pts[0].y) <= r + THRESH) return s.id
      continue
    }

    // filled closed areas — polygon / ea / aa / dp / decisive_point / nfa / obstacle_zone / move_block: interior or perimeter
    if (s.type === 'polygon' || (s.type === 'preset' && (s.preset_id === 'ea' || s.preset_id === 'aa' || s.preset_id === 'dp' || s.preset_id === 'decisive_point' || s.preset_id === 'nfa' || s.preset_id === 'obstacle_zone' || s.preset_id === 'move_block' || s.preset_id === 'minefield'))) {
      if (pointInPolygon(mx, my, pts)) return s.id
      for (let j = 0; j < pts.length; j++) {
        const a = pts[j], b = pts[(j + 1) % pts.length]
        if (distToSegment(mx, my, a.x, a.y, b.x, b.y) < THRESH) return s.id
      }
      continue
    }

    // bp: the echelon glyph (at the gap midpoint) is part of the same body —
    // clicking it selects the battle position too (not just the curve stroke).
    if (s.type === 'preset' && s.preset_id === 'bp') {
      const ech = (s as { echelon?: string }).echelon
      const half = !ech ? 0 : ech === '22' ? 42 : ech === '21' ? 28 : 18
      if (half > 0) {
        const gx = (pts[0].x + pts[pts.length - 1].x) / 2, gy = (pts[0].y + pts[pts.length - 1].y) / 2
        if (Math.abs(mx - gx) <= half && Math.abs(my - gy) <= half) return s.id
      }
    }

    // open polylines — line / arrow / decorated_line / boundary / attack_axis /
    // movement_path / axis_arrow and line-like presets (feba, pl, frl, route, bp…):
    // hit only near the drawn stroke, never anywhere inside the bounding box.
    // 기본 화살표: 드레이프 촉 삼각형(굵기×25 m) 내부도 본체 — 획 밴드만 보면 큰 촉이 빠진다.
    if (s.type === 'arrow') {
      const head = arrowHeadTrianglePx(s, pts)
      if (head && pointInPolygon(mx, my, head)) return s.id
    }

    const sw = s.style?.stroke_width ?? 3
    const fat = s.type === 'axis_arrow'
      || (s.type === 'preset' && (s.preset_id === 'aoa' || s.preset_id === 'avoap' || s.preset_id === 'main_attack'))
    let band = Math.max(THRESH, sw / 2 + 2)
    if (fat) {
      // 굵은 화살표는 미터 폭으로 드레이프된다 — 판정도 같은 반폭을 픽셀로 환산해
      // 렌더된 밴드와 1:1 로 맞춘다(구 sw×4 픽셀 근사는 실폭과 무관하게 헐거웠고,
      // width_m 지정 광폭 화살표는 반대로 좁았다).
      const halfM = fatArrowHalfM(s)
      const segM = geoDistance(s.points[0], s.points[1])
      if (halfM != null && segM > 0) {
        const segPx = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        band = Math.max(THRESH, halfM * (segPx / segM))
      }
    }
    for (let j = 0; j < pts.length - 1; j++) {
      if (distToSegment(mx, my, pts[j].x, pts[j].y, pts[j + 1].x, pts[j + 1].y) <= band) return s.id
    }
  }
  return null
}

// ── Vertex / scale edit helpers ───────────────────────────────────────────

export function supportsVertexEdit(shape: OverlayShape): boolean {
  // unit_link 는 정점이 없다 — 앵커는 부대 부호이고 points 는 그릴 때만 채워진다.
  if (shape.type === 'circle' || shape.type === 'label' || shape.type === 'unit' || shape.type === 'unit_link') return false
  if (shape.type === 'preset') {
    // decisive_point 는 고정 크기(운용자 결정 2026-10-09) — 꼭짓점 편집 없이 끌어 옮기기만.
    return ['ea', 'aa', 'nai', 'tai', 'dp', 'bp', 'obstacle_zone', 'move_block',
      'minefield', 'obstacle_lane', 'remote_munition', 'obstacle_group', 'at_ditch', 'wire'].includes(shape.preset_id)
  }
  return true
}

export function supportsVertexAddRemove(shape: OverlayShape): boolean {
  if (!supportsVertexEdit(shape)) return false
  if (shape.type === 'preset') return shape.preset_id === 'ea' || shape.preset_id === 'aa' || shape.preset_id === 'bp' || shape.preset_id === 'obstacle_zone' || shape.preset_id === 'move_block'
    || ['minefield', 'remote_munition', 'obstacle_group', 'at_ditch', 'wire'].includes(shape.preset_id)
  return true
}

// Scale/rotate handles are shown only for multi-point geometry. Single-anchor
// glyphs (label, unit) edit position via drag and attributes via the panel.
// unit_link 도 아니다 — 기하가 부대 부호에 매여 있어 늘리거나 돌릴 게 없다.
// 결정적 지점도 아니다 — 고정 크기(운용자 결정 2026-10-09), 끌어 옮기기만 한다.
export function supportsTransform(shape: OverlayShape): boolean {
  if (shape.type === 'preset' && shape.preset_id === 'decisive_point') return false
  return shape.type !== 'label' && shape.type !== 'unit' && shape.type !== 'unit_link'
}

export function shapeMinPoints(shape: OverlayShape): number {
  if (shape.type === 'polygon') return 3
  if (shape.type === 'preset' && (shape.preset_id === 'ea' || shape.preset_id === 'aa' || shape.preset_id === 'obstacle_zone' || shape.preset_id === 'move_block' || shape.preset_id === 'minefield')) return 3
  return 2
}

// 닫힌 도형(마지막 점 → 첫 점 변이 있는 것) 판정.
export function isLoopShape(shape: OverlayShape): boolean {
  return shape.type === 'polygon' ||
    (shape.type === 'preset' && (shape.preset_id === 'ea' || shape.preset_id === 'aa' || shape.preset_id === 'obstacle_zone' || shape.preset_id === 'move_block' || shape.preset_id === 'minefield'))
}

// 패널에서 "앞에/뒤에 점 추가"를 눌렀을 때 새 점이 앉을 자리 — splice 위치 insertIdx(0‥n)
// 기준. 닫힌 도형은 어느 자리든 양옆 점의 중점(0 과 n 은 둘 다 마지막↔첫 점 사이).
// 열린 도형은 양끝 밖(0·n)이면 이웃 점이 하나뿐이라 끝 변 방향으로 반 길이만큼 연장한다.
export function insertVertexPoint(shape: OverlayShape, insertIdx: number): LonLat {
  const pts = shape.points
  const n = pts.length
  if (isLoopShape(shape)) {
    const a = pts[((insertIdx - 1) % n + n) % n], b = pts[insertIdx % n]
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
  if (insertIdx <= 0) {
    const p0 = pts[0], p1 = pts[1] ?? pts[0]
    return [p0[0] - (p1[0] - p0[0]) * 0.5, p0[1] - (p1[1] - p0[1]) * 0.5]
  }
  if (insertIdx >= n) {
    const pn = pts[n - 1], pm = pts[n - 2] ?? pts[n - 1]
    return [pn[0] + (pn[0] - pm[0]) * 0.5, pn[1] + (pn[1] - pm[1]) * 0.5]
  }
  const a = pts[insertIdx - 1], b = pts[insertIdx]
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

export function hitVertexIndex(
  shape: OverlayShape,
  mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
): number {
  for (let i = 0; i < shape.points.length; i++) {
    const p = project(shape.points[i])
    if (Math.hypot(p.x - mx, p.y - my) <= 8) return i
  }
  return -1
}

// Pixel midpoints of each segment of an add/remove-capable shape, with the array
// index a new vertex would take if inserted there (splice position). Single source
// of truth for both the "+" handles drawScene renders and the mousedown hit-test.
export function segmentMidpoints(
  shape: OverlayShape,
  project: (ll: LonLat) => { x: number; y: number },
): { x: number; y: number; insertAt: number }[] {
  if (!supportsVertexAddRemove(shape) || shape.points.length < 2) return []
  const pts = shape.points.map(project)
  const isLoop = shape.type === 'polygon' ||
    (shape.type === 'preset' && (shape.preset_id === 'ea' || shape.preset_id === 'aa' || shape.preset_id === 'obstacle_zone' || shape.preset_id === 'move_block' || shape.preset_id === 'minefield'))
  const len = isLoop ? pts.length : pts.length - 1
  const out: { x: number; y: number; insertAt: number }[] = []
  for (let j = 0; j < len; j++) {
    const a = pts[j], b = pts[(j + 1) % pts.length]
    out.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, insertAt: j + 1 })
  }
  return out
}

// Splice index for the midpoint "+" handle under the cursor, or -1. Slightly
// smaller radius than real vertices so an overlapping real vertex wins.
export function hitMidpointIndex(
  shape: OverlayShape,
  mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
): number {
  for (const m of segmentMidpoints(shape, project)) {
    if (Math.hypot(m.x - mx, m.y - my) <= 7) return m.insertAt
  }
  return -1
}

let _measureCtx: CanvasRenderingContext2D | null = null
export function measureLabelWidth(text: string, font: string): number {
  if (!_measureCtx) {
    if (typeof document === 'undefined') return text.length * 7   // node(테스트)/SSR 폴백
    _measureCtx = document.createElement('canvas').getContext('2d')
  }
  if (!_measureCtx) return text.length * 7
  _measureCtx.font = font
  return _measureCtx.measureText(text).width
}

export function pixelBbox(shape: OverlayShape, project: (ll: LonLat) => { x: number; y: number }) {
  if (shape.type === 'circle' && shape.points.length >= 2) {
    const c = project(shape.points[0])
    const e = project(shape.points[1])
    const r = Math.hypot(e.x - c.x, e.y - c.y)
    return { minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r }
  }
  // Center+edge presets (obj ellipse, nai pentagon, tai hexagon): bbox = center ± radius
  if (shape.type === 'preset' && shape.points.length >= 2
      && (shape.preset_id === 'obj' || shape.preset_id === 'nai' || shape.preset_id === 'tai')) {
    const c = project(shape.points[0])
    const e = project(shape.points[1])
    const r = Math.hypot(e.x - c.x, e.y - c.y)
    return { minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r }
  }
  // 포위(encirclement) = 원, 섬멸(destroy) = 팔 길이 L 의 X — 중심 기준 정사각 외접 박스.
  if (shape.type === 'preset' && (shape.preset_id === 'encirclement' || shape.preset_id === 'destroy') && shape.points.length >= 2) {
    const c = project(shape.points[0]), e = project(shape.points[1])
    const r = Math.hypot(e.x - c.x, e.y - c.y)
    return { minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r }
  }
  // 견제(contain): 글리프 = 볼록 반쪽의 호 — 호를 샘플해 실제 외접 박스(빈 반대쪽 제외).
  if (shape.type === 'preset' && shape.preset_id === 'contain' && shape.points.length >= 2) {
    const a = project(shape.points[0]), b = project(shape.points[1])
    const R = Math.hypot(b.x - a.x, b.y - a.y) / 2
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2
    const ux = R < 1e-6 ? 1 : (b.x - a.x) / (2 * R), uy = R < 1e-6 ? 0 : (b.y - a.y) / (2 * R)
    const nx = uy, ny = -ux                              // 볼록 방향 (draw 와 동일)
    const a0 = Math.atan2(a.y - cy, a.x - cx)
    const test = a0 + Math.PI / 2
    const dir = Math.cos(test) * nx + Math.sin(test) * ny > 0 ? 1 : -1
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (let i = 0; i <= 24; i++) {
      const ang = a0 + dir * (Math.PI * i) / 24
      const x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang)
      minX = Math.min(minX, x); minY = Math.min(minY, y)
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y)
    }
    return { minX, minY, maxX, maxY }
  }
  // 고착(fix): 글리프 = 축 위 taper 코일 화살표 — 포락선을 샘플해 실제 외접 박스
  // (구 판정: 밑동 중심 반경 L 원판 → 핸들이 화면 끝까지 벌어졌다).
  if (shape.type === 'preset' && shape.preset_id === 'fix' && shape.points.length >= 2) {
    const p0 = project(shape.points[0]), p1 = project(shape.points[1])
    const L = Math.hypot(p1.x - p0.x, p1.y - p0.y)
    const ux = L < 1e-6 ? 1 : (p1.x - p0.x) / L, uy = L < 1e-6 ? 0 : (p1.y - p0.y) / L
    const nx = -uy, ny = ux
    let minX = Math.min(p0.x, p1.x), minY = Math.min(p0.y, p1.y)
    let maxX = Math.max(p0.x, p1.x), maxY = Math.max(p0.y, p1.y)
    for (let i = 0; i <= 20; i++) {
      const u = i / 20
      const uc = Math.min(1, Math.max(0, (u - FIX_TAIL_FRAC) / (1 - FIX_TAIL_FRAC - FIX_HEAD_FRAC)))
      const amp = Math.max(
        L * FIX_AMP_MAX * Math.min(1, uc / 0.15) * (1 - 0.6 * uc),  // 코일 포락선 (draw 동일)
        u > 1 - FIX_HEAD_FRAC ? L * FIX_HEAD_FRAC : 0,              // 열린 화살촉 날개
      )
      const ax = p0.x + ux * (u * L), ay = p0.y + uy * (u * L)
      for (const sgn of [1, -1]) {
        const x = ax + nx * amp * sgn, y = ay + ny * amp * sgn
        minX = Math.min(minX, x); minY = Math.min(minY, y)
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y)
      }
    }
    return { minX, minY, maxX, maxY }
  }
  // bp: enclose BOTH the curve and the echelon glyph (drawn at the gap midpoint,
  // scaled x2) so the selection box treats curve+echelon as one body.
  if (shape.type === 'preset' && shape.preset_id === 'bp' && shape.points.length >= 2) {
    const n = shape.points.length
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const pt of shape.points) {
      const p = project(pt)
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y)
    }
    const ech = (shape as { echelon?: string }).echelon
    // echelon glyph half-extent in px (drawEchelonGlyph geometry × ECHELON_SCALE=2).
    const half = !ech ? 0 : ech === '22' ? 42 : ech === '21' ? 28 : 18
    if (half > 0) {
      const a = project(shape.points[0]), b = project(shape.points[n - 1])
      const gx = (a.x + b.x) / 2, gy = (a.y + b.y) / 2
      minX = Math.min(minX, gx - half); minY = Math.min(minY, gy - half)
      maxX = Math.max(maxX, gx + half); maxY = Math.max(maxY, gy + half)
    }
    return { minX, minY, maxX, maxY }
  }
  if (shape.type === 'unit' && shape.points.length >= 1) {
    // Track the zoom-scaled draw size so the selection box + hit region match.
    const c = project(shape.points[0])
    // 크기는 drawUnit 과 같은 지상 고정 크기(unitSymbolPx) — 같은 캐시 엔트리를 탄다.
    const s = unitSymbolPx(project, shape.points[0])
    // milsymbol 경로면 실제 그린 래스터 상자를 쓴다 — 지휘소(HQ) 부호는 앵커가 옥타곤 중심이
    // 아니라 깃대 끝(왼쪽 아래)이라 프레임이 앵커의 오른쪽 위에 그려진다. 앵커 중심 고정 상자로는
    // 선택 박스·클릭 판정이 부호를 빗나간다(운용자 지적 2026-09-17).
    if (milsymbolEnabled()) {
      const box = measureMilsymbolUnit(
        s, shape.sidc, !!shape.style?.stroke_dasharray, shape.spec_rev, amplifiersOf(shape),
      )
      if (box) {
        const minX = c.x - box.anchorX, minY = c.y - box.anchorY
        return { minX, minY, maxX: minX + box.width, maxY: minY + box.height }
      }
    }
    // 레거시 벡터 렌더러(미로드·플래그 off) — 옥타곤 중심 앵커, 제대 표식은 중심 위 ~0.7·size.
    return { minX: c.x - s * 0.52, minY: c.y - s * 0.75, maxX: c.x + s * 0.52, maxY: c.y + s * 0.5 }
  }
  if (shape.type === 'label' && shape.points.length >= 1) {
    // Mirror drawLabel() geometry: text baseline at (anchor + offset), 3px pad,
    // 14px line height. Measure the real text width so the box tracks length.
    // 라벨은 지상 고정 크기 스케일(setLabelScale)로 그려진다 — bbox 도 같은 스케일을
    // 곱해야 줌인에서 판정·선택 박스가 그려진 라벨보다 작아지지 않는다(2026-07-29).
    const c = project(shape.points[0])
    const ls = getLabelScale()
    // MDMP port: 메모 핀 (render.ts drawMemoPin) — the numbered circle on the point and the memo band to its right
    if (typeof shape.pin === 'number') {
      const tw = measureLabelWidth(shape.label?.text?.trim() ?? '', 'bold 12px system-ui, sans-serif')
      const r = MEMO_PIN_R
      return { minX: c.x - r * ls, minY: c.y - r * ls, maxX: c.x + (r + (tw ? tw + 13 : 0)) * ls, maxY: c.y + r * ls }
    }
    const off = shape.label?.offset ?? [0, -6]
    const pad = 3, h = 14
    const textW = measureLabelWidth(shape.label?.text ?? '', shape.label?.font ?? '13px system-ui')
    const w = Math.max(textW, 16) + pad * 2
    const x = c.x + off[0] * ls
    const y = c.y + off[1] * ls
    return { minX: x - (w / 2) * ls, minY: y - (h - 2) * ls, maxX: x + (w / 2) * ls, maxY: y + 2 * ls }
  }
  // 기본 화살표: 꼭짓점 bbox ∪ 드레이프 촉 삼각형 — 촉(굵기×25 m)이 굵기 따라 커진다.
  if (shape.type === 'arrow' && shape.points.length >= 2) {
    const pts = shape.points.map(p => project(p))
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    const head = arrowHeadTrianglePx(shape, pts)
    for (const p of head ? pts.concat(head) : pts) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y)
    }
    return { minX, minY, maxX, maxY }
  }
  // 굵은 화살표(aoa/avoap/main_attack/axis_arrow): 센터라인 bbox 를 드레이프 실폭(굵기 파생 m)만큼
  // 확장 + 화살촉 날개 포함 — 굵기를 키우면 선택 박스·핸들도 따라 커진다(2026-07-29).
  if ((shape.type === 'axis_arrow'
      || (shape.type === 'preset' && (shape.preset_id === 'aoa' || shape.preset_id === 'avoap' || shape.preset_id === 'main_attack')))
      && shape.points.length >= 2) {
    const pts = shape.points.map(p => project(p))
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const p of pts) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y)
    }
    const halfM = fatArrowHalfM(shape)
    const segM = geoDistance(shape.points[0], shape.points[1])
    if (halfM != null && segM > 0) {
      const segPx = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      const halfPx = halfM * (segPx / segM)
      minX -= halfPx; minY -= halfPx; maxX += halfPx; maxY += halfPx
      // 화살촉 날개(반폭×2.1, drawAxisArrow/axisArrowRing 동일 비율) — 마지막 세그먼트 수직.
      const n = pts.length
      const tip = pts[n - 1], prev = pts[n - 2]
      const segLen = Math.hypot(tip.x - prev.x, tip.y - prev.y) || 1
      const ux = (tip.x - prev.x) / segLen, uy = (tip.y - prev.y) / segLen
      const base = { x: tip.x - ux * Math.min(halfPx * 3, segLen), y: tip.y - uy * Math.min(halfPx * 3, segLen) }
      for (const sgn of [1, -1]) {
        const wx = base.x - uy * halfPx * 2.1 * sgn, wy = base.y + ux * halfPx * 2.1 * sgn
        minX = Math.min(minX, wx); minY = Math.min(minY, wy)
        maxX = Math.max(maxX, wx); maxY = Math.max(maxY, wy)
      }
    }
    return { minX, minY, maxX, maxY }
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const pt of shape.points) {
    const p = project(pt)
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

export const SCALE_OUTSET = 14
export type ScaleCorner = 'tl' | 'tr' | 'bl' | 'br'

export function scaleHandles(bbox: { minX: number; minY: number; maxX: number; maxY: number }) {
  const { minX, minY, maxX, maxY } = bbox
  return {
    tl: { x: minX - SCALE_OUTSET, y: minY - SCALE_OUTSET },
    tr: { x: maxX + SCALE_OUTSET, y: minY - SCALE_OUTSET },
    bl: { x: minX - SCALE_OUTSET, y: maxY + SCALE_OUTSET },
    br: { x: maxX + SCALE_OUTSET, y: maxY + SCALE_OUTSET },
  }
}

export function hitScaleCorner(
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  mx: number, my: number,
): ScaleCorner | null {
  const handles = scaleHandles(bbox)
  for (const [corner, pos] of Object.entries(handles) as [ScaleCorner, { x: number; y: number }][]) {
    if (Math.hypot(pos.x - mx, pos.y - my) <= 8) return corner
  }
  return null
}

export function rotateHandlePos(bbox: { minX: number; minY: number; maxX: number; maxY: number }) {
  return { x: (bbox.minX + bbox.maxX) / 2, y: bbox.minY - 28 }
}

export function lonLatCentroid(points: LonLat[]): LonLat {
  let lon = 0, lat = 0
  for (const p of points) { lon += p[0]; lat += p[1] }
  return [lon / points.length, lat / points.length]
}

// Web Mercator, 정규화 [0,1] · y 는 남쪽으로 증가 — MapLibre MercatorCoordinate 와
// 동일 관례(회전을 지도 카메라와 무관한 좌표계에서 하기 위한 것).
function lngLatToMerc([lng, lat]: LonLat): { x: number; y: number } {
  const s = Math.sin((lat * Math.PI) / 180)
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
}
function mercToLngLat(x: number, y: number): LonLat {
  return [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI]
}

/**
 * 점들을 무게중심 기준 theta(라디안) 만큼 회전 — pitch 독립 Web Mercator 평면에서
 * 강체 회전한다. 화면 픽셀에서 회전 후 unproject 하면 3D(경사) 화면의 원근 때문에
 * 순수 회전인데도 지상 크기가 변하므로(회전 = 크기 증가 버그), 회전은 여기서 한다.
 * Mercator 는 등각(conformal)이라 도형 크기의 소구간에서 강체 회전이 크기를 보존하고,
 * 2D(pitch=0)에서 기존 픽셀 회전과 동일한 결과가 된다.
 */
export function rotatePointsMercator(points: LonLat[], centroid: LonLat, theta: number): LonLat[] {
  const c = lngLatToMerc(centroid)
  const cos = Math.cos(theta), sin = Math.sin(theta)
  return points.map((p) => {
    const m = lngLatToMerc(p)
    const dx = m.x - c.x, dy = m.y - c.y
    return mercToLngLat(c.x + dx * cos - dy * sin, c.y + dx * sin + dy * cos)
  })
}

/**
 * 원본 점들의 Mercator AABB 4모서리(tl·tr·br·bl)를 무게중심 기준 theta 회전한 LonLat.
 * 회전 드래그 중 선택 상자(OBB)를 커밋 지오좌표와 같은 회전으로 그려 3D 에서 어긋나지
 * 않게 한다.
 */
export function orientedBoxCornersMercator(
  points: LonLat[], centroid: LonLat, theta: number,
): [LonLat, LonLat, LonLat, LonLat] {
  let mnX = Infinity, mnY = Infinity, mxX = -Infinity, mxY = -Infinity
  for (const p of points) {
    const m = lngLatToMerc(p)
    mnX = Math.min(mnX, m.x); mnY = Math.min(mnY, m.y)
    mxX = Math.max(mxX, m.x); mxY = Math.max(mxY, m.y)
  }
  const cornersLL: LonLat[] = [
    mercToLngLat(mnX, mnY), mercToLngLat(mxX, mnY),
    mercToLngLat(mxX, mxY), mercToLngLat(mnX, mxY),
  ]
  const r = rotatePointsMercator(cornersLL, centroid, theta)
  return [r[0], r[1], r[2], r[3]]
}

export function hitEdgeIndex(
  shape: OverlayShape,
  mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
): number {
  const THRESH = 8
  const pts = shape.points.map(p => project(p))
  const isLoop = shape.type === 'polygon' ||
    (shape.type === 'preset' && (shape.preset_id === 'ea' || shape.preset_id === 'aa' || shape.preset_id === 'obstacle_zone' || shape.preset_id === 'move_block' || shape.preset_id === 'minefield'))
  const len = isLoop ? pts.length : pts.length - 1
  let bestDist = THRESH, bestIdx = -1
  for (let j = 0; j < len; j++) {
    const a = pts[j], b = pts[(j + 1) % pts.length]
    const d = distToSegment(mx, my, a.x, a.y, b.x, b.y)
    if (d < bestDist) { bestDist = d; bestIdx = j + 1 }
  }
  return bestIdx
}

// Clamped parameter (0..1) of the closest point on segment a→b to (px,py).
export function segParam(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return 0
  return Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / len2))
}

// Normalized arc-length fraction (0..1, kx-scaled to match geoPointAtFraction)
// at the cursor's nearest point on a line, or null if the cursor isn't near it.
export function dropFractionOnLine(
  shape: OverlayShape, mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
): number | null {
  if (shape.type !== 'line' || shape.points.length < 2) return null
  const pxs = shape.points.map(project)
  const kx = Math.cos((shape.points[0][1] * Math.PI) / 180)
  const segLens: number[] = []
  let total = 0
  for (let i = 0; i < shape.points.length - 1; i++) {
    const ex = (shape.points[i + 1][0] - shape.points[i][0]) * kx, ey = shape.points[i + 1][1] - shape.points[i][1]
    const d = Math.hypot(ex, ey); segLens.push(d); total += d
  }
  if (total === 0) return null
  const THRESH = 10
  let bestDist = THRESH, bestSeg = -1, bestT = 0
  for (let j = 0; j < pxs.length - 1; j++) {
    const a = pxs[j], b = pxs[j + 1]
    const d = distToSegment(mx, my, a.x, a.y, b.x, b.y)
    if (d < bestDist) { bestDist = d; bestSeg = j; bestT = segParam(mx, my, a.x, a.y, b.x, b.y) }
  }
  if (bestSeg < 0) return null
  let acc = 0
  for (let i = 0; i < bestSeg; i++) acc += segLens[i]
  return (acc + bestT * segLens[bestSeg]) / total
}

// Index of the line marker whose projected anchor is nearest the cursor (≤10px), else -1.
export function hitMarkerIndex(
  shape: OverlayShape, mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
): number {
  if (shape.type !== 'line' || !shape.markers?.length) return -1
  let best = 10, idx = -1
  shape.markers.forEach((m, i) => {
    const { pt } = geoPointAtFraction(shape.points, m.t)
    const p = project(pt)
    const d = Math.hypot(p.x - mx, p.y - my)
    if (d < best) { best = d; idx = i }
  })
  return idx
}

export function makeMarkerId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

// ── Axis-arrow band width (aoa/avoap) ─────────────────────────────────────

// 기본 밴드 반폭 상한 = 그린 길이 × 이 비율 (aoa.ts / nativeLayer axisArrowRing 와 동일).
const AXIS_WIDTH_LEN_FRAC = 0.06

// Effective full band width in meters, or null for shapes without one.
// Fallback mirrors nativeLayer axisArrowRing (half = max(60, stroke_width×40)
// capped by path length) so the width handle sits on the drawn band edge even
// for short arrows.
export function arrowWidthM(shape: OverlayShape): number | null {
  if (shape.type !== 'preset' || (shape.preset_id !== 'aoa' && shape.preset_id !== 'avoap' && shape.preset_id !== 'main_attack')) return null
  if (shape.width_m != null) return shape.width_m
  let totalLenM = 0
  for (let i = 1; i < shape.points.length; i++) totalLenM += geoDistance(shape.points[i - 1], shape.points[i])
  const halfM = Math.max(4, Math.min(Math.max(40, (shape.style?.stroke_width ?? 3) * 25), totalLenM * AXIS_WIDTH_LEN_FRAC))
  return halfM * 2
}

// Screen position of the width-drag handle: on the band's edge, perpendicular
// to the middle centerline segment. Meter-offset via geoDestination so the
// handle tracks the draped (meter-fixed) band edge at any zoom.
export function widthHandlePos(
  shape: OverlayShape,
  project: (ll: LonLat) => { x: number; y: number },
): { x: number; y: number } | null {
  const w = arrowWidthM(shape)
  if (w == null || shape.points.length < 2) return null
  const i = Math.floor((shape.points.length - 1) / 2)
  const a = shape.points[i], b = shape.points[i + 1]
  const mid: LonLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const edge = geoDestination(mid, geoBearing(a, b) + 90, w / 2)
  return project(edge)
}

export function hitWidthHandle(
  shape: OverlayShape, mx: number, my: number,
  project: (ll: LonLat) => { x: number; y: number },
): boolean {
  const p = widthHandlePos(shape, project)
  return !!p && Math.hypot(p.x - mx, p.y - my) <= 10
}

// Closest point on a projected polyline to (mx,my) — width drag measures the
// cursor's perpendicular distance from the centerline through this point.
export function nearestPointOnPolyline(
  pts: { x: number; y: number }[], mx: number, my: number,
): { x: number; y: number } | null {
  if (pts.length < 2) return null
  let best = Infinity, bx = 0, by = 0
  for (let j = 0; j < pts.length - 1; j++) {
    const a = pts[j], b = pts[j + 1]
    const t = segParam(mx, my, a.x, a.y, b.x, b.y)
    const x = a.x + t * (b.x - a.x), y = a.y + t * (b.y - a.y)
    const d = Math.hypot(mx - x, my - y)
    if (d < best) { best = d; bx = x; by = y }
  }
  return { x: bx, y: by }
}
