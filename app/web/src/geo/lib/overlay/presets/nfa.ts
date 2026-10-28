import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 2, fill: '#94a3b8', fill_opacity: 0.08 },
    label: { text: 'NFA', anchor: 'center', color: '#1f2937', font: 'bold 12px system-ui' },
  }
}

// NFA (No Fire Area) — L-XIII p.533: polygon with diagonal hatching + "NFA" label
const HATCH_STEP = 12

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  const pts = shape.points.map(p => project(p))
  const color = shape.style?.stroke ?? '#1f2937'
  const n = pts.length

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2

  // Fill
  ctx.fillStyle = shape.style?.fill ?? '#94a3b8'
  ctx.globalAlpha = shape.style?.fill_opacity ?? 0.08
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = 1

  // Stroke
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.stroke()

  // Diagonal hatching (clipped to polygon)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of pts) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y) }
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.clip()
  ctx.strokeStyle = color
  ctx.lineWidth = 0.8
  ctx.globalAlpha = 0.3
  for (let d = minX + minY - (maxX - minX); d < maxX + maxY; d += HATCH_STEP) {
    ctx.beginPath()
    ctx.moveTo(d - minY, minY)
    ctx.lineTo(d - maxY, maxY)
    ctx.stroke()
  }
  ctx.restore()

  // Label at centroid
  if (shape.label) {
    const cx = pts.reduce((s, p) => s + p.x, 0) / n
    const cy = pts.reduce((s, p) => s + p.y, 0) / n
    drawLabel(ctx, { x: cx, y: cy }, { ...shape.label, offset: [0, 4] })
  }
  ctx.restore()
}
