import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: 'DP', anchor: 'center', color: '#0f172a', font: 'bold 12px system-ui' },
  }
}

// 결심지점 — 속 빈 별 (테두리만), 실선, 1점 클릭
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const color = shape.style?.stroke ?? '#eab308'
  const outerR = 14
  const innerR = outerR * 0.4

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR
    const angle = (i * Math.PI) / 5 - Math.PI / 2
    const x = c.x + r * Math.cos(angle)
    const y = c.y + r * Math.sin(angle)
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.stroke()

  if (shape.label) {
    drawLabel(ctx, { x: c.x, y: c.y - outerR - 4 }, { ...shape.label, offset: [0, 0] })
  }
  ctx.restore()
}
