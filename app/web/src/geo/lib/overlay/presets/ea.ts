import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#b45309', stroke_width: 2, fill: '#f59e0b', fill_opacity: 0.12 },
    label: { text: 'EA', anchor: 'center', color: '#78350f', font: 'bold 12px system-ui' },
  }
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#b45309'
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.fillStyle = shape.style?.fill ?? '#f59e0b'
  ctx.globalAlpha = shape.style?.fill_opacity ?? 0.12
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
    const c = { x: sx / shape.points.length, y: sy / shape.points.length }
    drawLabel(ctx, c, { ...shape.label, offset: [0, 4] })
  }
  ctx.restore()
}
