import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawEchelonGlyph, getEchelonMark } from '../../editor/symbols'
const RADIUS = 16

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: null,
    echelon: '16',
  }
}

// OP (Observation Post): upward triangle + X inside + echelon glyph at top vertex
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const color = shape.style?.stroke ?? '#0f172a'
  const R = RADIUS

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  // Upward-pointing equilateral triangle
  const h = R * 1.6
  const hw = R * 1.0
  const topY = c.y - h * 0.55
  const baseY = c.y + h * 0.45

  ctx.beginPath()
  ctx.moveTo(c.x, topY)
  ctx.lineTo(c.x + hw, baseY)
  ctx.lineTo(c.x - hw, baseY)
  ctx.closePath()
  ctx.stroke()

  // X inside: bottom-left vertex → midpoint of right edge, bottom-right vertex → midpoint of left edge
  const midRightX = (c.x + c.x + hw) / 2
  const midRightY = (topY + baseY) / 2
  const midLeftX = (c.x + c.x - hw) / 2
  const midLeftY = (topY + baseY) / 2

  ctx.beginPath()
  ctx.moveTo(c.x - hw, baseY)
  ctx.lineTo(midRightX, midRightY)
  ctx.moveTo(c.x + hw, baseY)
  ctx.lineTo(midLeftX, midLeftY)
  ctx.stroke()

  // Echelon glyph at top vertex
  const ech = (shape as { echelon?: string }).echelon
  if (ech) {
    const mark = getEchelonMark(ech)
    if (mark.kind !== 'none') {
      drawEchelonGlyph(ctx, c.x, topY - 8, mark, color)
    }
  }

  ctx.restore()
}
