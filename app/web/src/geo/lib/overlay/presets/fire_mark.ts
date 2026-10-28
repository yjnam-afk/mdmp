import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'
import { POINT_MARKER_RADIUS as RADIUS, POINT_MARKER_MIN_STROKE } from './constants'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: POINT_MARKER_MIN_STROKE },
    label: null,
  }
}

// 협조점 ⊗ — circle with cross inside
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  drawCircleX(ctx, shape, project, RADIUS)
}

// ⊗ 글리프 본체 — 전단(점)·전투초·일반초가 같은 모양을 그린다.
export function drawCircleX(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, radius: number) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#0f172a'
  ctx.lineWidth = Math.max(shape.style?.stroke_width ?? POINT_MARKER_MIN_STROKE, POINT_MARKER_MIN_STROKE)
  ctx.beginPath(); ctx.arc(c.x, c.y, radius, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath()
  const d = radius * 0.7
  ctx.moveTo(c.x - d, c.y - d); ctx.lineTo(c.x + d, c.y + d)
  ctx.moveTo(c.x + d, c.y - d); ctx.lineTo(c.x - d, c.y + d)
  ctx.stroke()
  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y - radius - 2 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
