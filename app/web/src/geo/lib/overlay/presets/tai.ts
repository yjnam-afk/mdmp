import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#b91c1c', stroke_width: 1.6, fill: '#ef4444', fill_opacity: 0.3 },
    label: { text: 'TAI', anchor: 'center', color: '#7f1d1d', font: 'bold 11px system-ui' },
  }
}

// 관심표적지역 — 정육각형 (중심 + 가장자리 2점), 실선.
// skipGeometry: 3D 지형 밀착 시 native 레이어가 육각형을 draw하므로 canvas는
// 라벨만 그린다 (regularPolygonRing in nativeLayer.ts).
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (shape.points.length < 2) return
  const c = project(shape.points[0])

  ctx.save()
  if (!skipGeometry) {
    const e = project(shape.points[1])
    const r = Math.max(8, Math.hypot(e.x - c.x, e.y - c.y))
    const baseAngle = Math.atan2(e.y - c.y, e.x - c.x) - Math.PI / 2
    ctx.strokeStyle = shape.style?.stroke ?? '#b91c1c'
    ctx.lineWidth = shape.style?.stroke_width ?? 1.6
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = baseAngle + (i * 2 * Math.PI) / 6
      const x = c.x + r * Math.cos(a)
      const y = c.y + r * Math.sin(a)
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fillStyle = shape.style?.fill ?? '#ef4444'
    ctx.globalAlpha = shape.style?.fill_opacity ?? 0.3
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.stroke()
  }

  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y + 4 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
