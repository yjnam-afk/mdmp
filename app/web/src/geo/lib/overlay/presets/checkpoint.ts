import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { POINT_MARKER_RADIUS as RADIUS } from './constants'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: '검', anchor: 'center', color: '#0f172a', font: 'bold 12px system-ui' },
  }
}

// 검문소 — 집 모양 (위 정삼각형 + 아래 정사각형) + "검" 라벨
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#0f172a'
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  const side = RADIUS * 2.0
  const halfS = side / 2
  const triH = side * 0.866 // equilateral triangle height
  const totalH = side + triH
  const topY = c.y - totalH / 2
  const midY = topY + triH   // triangle base = square top

  // Triangle roof
  ctx.beginPath()
  ctx.moveTo(c.x, topY)
  ctx.lineTo(c.x + halfS, midY)
  ctx.lineTo(c.x - halfS, midY)
  ctx.closePath()
  ctx.stroke()

  // Square body
  ctx.beginPath()
  ctx.rect(c.x - halfS, midY, side, side)
  ctx.stroke()

  // Label in center of square
  const text = shape.label?.text ?? ''
  if (text) {
    ctx.fillStyle = shape.label?.color ?? '#0f172a'
    ctx.font = shape.label?.font ?? 'bold 12px system-ui'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(text, c.x, midY + side / 2)
  }
  ctx.restore()
}
