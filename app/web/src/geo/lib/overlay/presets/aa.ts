import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1d4ed8', stroke_width: 1.8, fill: '#3b82f6', fill_opacity: 0.08 },
    label: null,
  }
}

// Assembly area — closed polygon (bean/loop shape via points), shown as filled polygon
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#1d4ed8'
  ctx.lineWidth = shape.style?.stroke_width ?? 1.8
  ctx.fillStyle = shape.style?.fill ?? '#3b82f6'
  ctx.globalAlpha = shape.style?.fill_opacity ?? 0.08
  ctx.beginPath()
  const p0 = project(shape.points[0])
  ctx.moveTo(p0.x, p0.y)
  for (let i = 1; i < shape.points.length; i++) {
    const p = project(shape.points[i]); ctx.lineTo(p.x, p.y)
  }
  ctx.closePath(); ctx.fill()
  ctx.globalAlpha = 1
  ctx.stroke()
  if (shape.label) {
    let sx = 0, sy = 0
    for (const pp of shape.points) { const p = project(pp); sx += p.x; sy += p.y }
    drawLabel(ctx, { x: sx / shape.points.length, y: sy / shape.points.length }, { ...shape.label, offset: [0, 4] })
  }
  ctx.restore()
}
