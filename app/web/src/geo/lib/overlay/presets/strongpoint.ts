import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'
import { POINT_MARKER_RADIUS as RADIUS } from './constants'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: '거점', anchor: 'center', offset: [0, -12], color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// 강점/거점 — concentric circles with a filled center
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const color = shape.style?.stroke ?? '#0f172a'
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.beginPath(); ctx.arc(c.x, c.y, RADIUS, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.arc(c.x, c.y, RADIUS * 0.5, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath(); ctx.arc(c.x, c.y, RADIUS * 0.18, 0, Math.PI * 2); ctx.fill()
  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y - RADIUS - 2 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
