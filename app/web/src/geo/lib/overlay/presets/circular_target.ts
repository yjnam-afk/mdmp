import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: 'AB1001', anchor: 'center', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// 원형표적 — 원 + 중심 점
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const color = shape.style?.stroke ?? '#0f172a'
  const r = 14

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2

  // Circle
  ctx.beginPath()
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
  ctx.stroke()

  // Center dot
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(c.x, c.y, 2, 0, Math.PI * 2)
  ctx.fill()

  if (shape.label) {
    drawLabel(ctx, { x: c.x, y: c.y - r - 2 }, { ...shape.label, offset: [0, 0] })
  }
  ctx.restore()
}
