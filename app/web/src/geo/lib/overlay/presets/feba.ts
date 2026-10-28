import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { getLabelScale } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: 'FEBA', anchor: 'mid', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// 전단 — 폴리라인, 실선, 라벨 선 위 중앙
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(p => project(p))
  const color = shape.style?.stroke ?? '#0f172a'
  const n = pts.length

  ctx.save()
  if (!skipGeometry) {
    ctx.strokeStyle = color
    ctx.lineWidth = shape.style?.stroke_width ?? 2

    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.stroke()
  }

  // Label at midpoint of line, rotated to match segment angle
  if (shape.label) {
    const text = shape.label.text
    const font = shape.label.font ?? 'bold 11px system-ui'
    const midIdx = Math.floor((n - 1) / 2)
    const a = pts[midIdx], b = pts[midIdx + 1]
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    let angle = Math.atan2(b.y - a.y, b.x - a.x)
    if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI

    // 라벨은 지상 고정 크기(줌아웃 시 축소, 같은 줌이면 다른 라벨과 동일 크기)
    const s = getLabelScale()
    ctx.font = font
    ctx.fillStyle = shape.label.color ?? color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(angle)
    ctx.scale(s, s)
    ctx.fillText(text, 0, -6)
    ctx.restore()
  }

  ctx.restore()
}
