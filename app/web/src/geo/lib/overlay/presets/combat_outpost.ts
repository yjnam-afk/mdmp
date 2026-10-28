import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'
import { POINT_MARKER_RADIUS as RADIUS, POINT_MARKER_MIN_STROKE } from './constants'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: POINT_MARKER_MIN_STROKE },
    label: { text: '전투초', anchor: 'center', offset: [0, -12], color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// "전투초" — circle with vertical+horizontal cross (distinguish from fire_mark X)
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#0f172a'
  ctx.lineWidth = Math.max(shape.style?.stroke_width ?? POINT_MARKER_MIN_STROKE, POINT_MARKER_MIN_STROKE)
  ctx.beginPath(); ctx.arc(c.x, c.y, RADIUS, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(c.x - RADIUS, c.y); ctx.lineTo(c.x + RADIUS, c.y)
  ctx.moveTo(c.x, c.y - RADIUS); ctx.lineTo(c.x, c.y + RADIUS)
  ctx.stroke()
  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y - RADIUS - 2 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
