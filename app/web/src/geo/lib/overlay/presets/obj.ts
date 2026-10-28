import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#dc2626', stroke_width: 2.5, fill: '#dc2626', fill_opacity: 0.08 },
    label: { text: '목표', anchor: 'center', color: '#7f1d1d', font: 'bold 13px system-ui' },
  }
}

// 목표 — 타원 (중심 + 가장자리 점으로 장축·방향 결정, 단축 = 장축 × 0.6)
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const c = project(shape.points[0])
  const e = project(shape.points[1])
  const rx = Math.max(8, Math.hypot(e.x - c.x, e.y - c.y))
  const ry = rx * 0.6
  const angle = Math.atan2(e.y - c.y, e.x - c.x)
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#dc2626'
  ctx.lineWidth = shape.style?.stroke_width ?? 2.5
  ctx.fillStyle = shape.style?.fill ?? '#dc2626'
  ctx.globalAlpha = shape.style?.fill_opacity ?? 0.08
  ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, angle, 0, Math.PI * 2); ctx.fill()
  ctx.globalAlpha = 1
  ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, angle, 0, Math.PI * 2); ctx.stroke()
  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y + 4 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
