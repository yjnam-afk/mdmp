import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawEchelonGlyph, getEchelonMark } from '../../editor/symbols'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 2 },
    label: null,
    echelon: '16',
  }
}

const ECHELON_SCALE = 2.0  // 전투진지 규모 기호 확대 배율 (기본 글리프 대비)

// Battle Position — smooth open curve (Catmull-Rom spline)
// The gap between the first and last point is the "open" side (friendly rear).
// Echelon glyph centered in the gap.
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(p => project(p))
  const n = pts.length
  const color = shape.style?.stroke ?? '#1f2937'

  ctx.save()
  if (!skipGeometry) {
    ctx.strokeStyle = color
    ctx.lineWidth = shape.style?.stroke_width ?? 2

    // Smooth spline using Catmull-Rom → cubic bezier (open, not closed)
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    if (n === 2) {
      ctx.lineTo(pts[1].x, pts[1].y)
    } else {
      for (let i = 0; i < n - 1; i++) {
        const p0 = pts[Math.max(i - 1, 0)]
        const p1 = pts[i]
        const p2 = pts[Math.min(i + 1, n - 1)]
        const p3 = pts[Math.min(i + 2, n - 1)]
        // /4 (tension 0.75) — 기본 /6 보다 살짝 더 둥근 곡선. nativeLayer bp 와 일치.
        const cp1x = p1.x + (p2.x - p0.x) / 4
        const cp1y = p1.y + (p2.y - p0.y) / 4
        const cp2x = p2.x - (p3.x - p1.x) / 4
        const cp2y = p2.y - (p3.y - p1.y) / 4
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y)
      }
    }
    ctx.stroke()
  }

  // Echelon glyph centered in the gap (midpoint between first and last point).
  // Enlarged: the standard glyph is sized for compact unit markers and reads too
  // small in the wide open side of a battle position.
  const ech = (shape as { echelon?: string }).echelon
  if (ech) {
    const mark = getEchelonMark(ech)
    if (mark.kind !== 'none') {
      const gapX = (pts[0].x + pts[n - 1].x) / 2
      const gapY = (pts[0].y + pts[n - 1].y) / 2
      ctx.save()
      ctx.translate(gapX, gapY)
      // 글리프가 진지와 함께 회전 → 개구부(첫점→끝점)에 맞춰 정렬(곡선과 동시).
      ctx.rotate(Math.atan2(pts[n - 1].y - pts[0].y, pts[n - 1].x - pts[0].x))
      ctx.scale(ECHELON_SCALE, ECHELON_SCALE)
      drawEchelonGlyph(ctx, 0, 0, mark, color)
      ctx.restore()
    }
  }

  // Name label — inside the arc (concave/rear side), just in from the front apex
  // so it sits within the position and clears the echelon glyph in the gap.
  if (shape.label?.text) {
    const gapX = (pts[0].x + pts[n - 1].x) / 2
    const gapY = (pts[0].y + pts[n - 1].y) / 2
    let apex = pts[0], far = -1
    for (const p of pts) {
      const d = Math.hypot(p.x - gapX, p.y - gapY)
      if (d > far) { far = d; apex = p }
    }
    const dl = Math.hypot(apex.x - gapX, apex.y - gapY) || 1
    const at = { x: apex.x - ((apex.x - gapX) / dl) * 16, y: apex.y - ((apex.y - gapY) / dl) * 16 }
    drawLabel(ctx, at, { ...shape.label, color: shape.label.color ?? color, offset: [0, 0] })
  }

  ctx.restore()
}
