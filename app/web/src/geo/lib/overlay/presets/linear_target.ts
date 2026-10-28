import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: 'AB1001', anchor: 'center', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// 선표적 — 가로 실선 + 양 끝 짧은 세로 막대(수직 캡)
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const color = shape.style?.stroke ?? '#0f172a'
  const halfW = 18  // half width of horizontal line
  const capH = 6    // half height of vertical cap

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2

  // Horizontal line
  ctx.beginPath()
  ctx.moveTo(c.x - halfW, c.y)
  ctx.lineTo(c.x + halfW, c.y)
  ctx.stroke()

  // Left vertical cap
  ctx.beginPath()
  ctx.moveTo(c.x - halfW, c.y - capH)
  ctx.lineTo(c.x - halfW, c.y + capH)
  ctx.stroke()

  // Right vertical cap
  ctx.beginPath()
  ctx.moveTo(c.x + halfW, c.y - capH)
  ctx.lineTo(c.x + halfW, c.y + capH)
  ctx.stroke()

  if (shape.label) {
    drawLabel(ctx, { x: c.x, y: c.y - capH - 2 }, { ...shape.label, offset: [0, 0] })
  }
  ctx.restore()
}
