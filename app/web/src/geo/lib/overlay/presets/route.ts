import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { getLabelScale } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: null,
  }
}

// 이동로 — 스플라인 곡선 + 양 끝 점, "SP"(출발) / "RP"(해제)
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(p => project(p))
  const color = shape.style?.stroke ?? '#0f172a'
  const n = pts.length
  const dotR = 4

  ctx.save()
  if (!skipGeometry) {
    ctx.strokeStyle = color
    ctx.lineWidth = shape.style?.stroke_width ?? 2

    // Smooth spline using Catmull-Rom → cubic bezier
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
        const cp1x = p1.x + (p2.x - p0.x) / 6
        const cp1y = p1.y + (p2.y - p0.y) / 6
        const cp2x = p2.x - (p3.x - p1.x) / 6
        const cp2y = p2.y - (p3.y - p1.y) / 6
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y)
      }
    }
    ctx.stroke()
  }

  // Dots at both ends
  ctx.fillStyle = color
  ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, dotR, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.arc(pts[n - 1].x, pts[n - 1].y, dotR, 0, Math.PI * 2); ctx.fill()

  // Labels: "SP" at start, "RP" at end — 지상 고정 크기(줌아웃 시 축소, 같은 줌이면
  // 다른 라벨과 동일 크기). 점(dotR)은 고정, 라벨만 스케일.
  const s = getLabelScale()
  ctx.font = 'bold 11px system-ui'
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.save(); ctx.translate(pts[0].x, pts[0].y - dotR - 4); ctx.scale(s, s); ctx.fillText('SP', 0, 0); ctx.restore()
  ctx.save(); ctx.translate(pts[n - 1].x, pts[n - 1].y - dotR - 4); ctx.scale(s, s); ctx.fillText('RP', 0, 0); ctx.restore()

  ctx.restore()
}
