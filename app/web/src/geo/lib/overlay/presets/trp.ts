import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: 'AB1001', anchor: 'center', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// 표적기준점 — 비대칭 십자 (교차점이 왼쪽 치우침: 왼쪽 짧고 오른쪽 길게)
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const color = shape.style?.stroke ?? '#0f172a'
  const shortArm = 10  // left (short)
  const longArm = 42   // right (long)
  const vertArm = 10   // vertical half-height

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2

  // Horizontal line (asymmetric: short left, long right)
  ctx.beginPath()
  ctx.moveTo(c.x - shortArm, c.y)
  ctx.lineTo(c.x + longArm, c.y)
  ctx.stroke()

  // Vertical line (symmetric)
  ctx.beginPath()
  ctx.moveTo(c.x, c.y - vertArm)
  ctx.lineTo(c.x, c.y + vertArm)
  ctx.stroke()

  if (shape.label) {
    drawLabel(ctx, { x: c.x + longArm * 0.65, y: c.y - 4 }, { ...shape.label, offset: [0, 0] })
  }
  ctx.restore()
}
