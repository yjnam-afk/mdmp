import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#dc2626', stroke_width: 2.5 },
    label: null,
  }
}

export const MIN_ARM_PX = 4

// 섬멸(Destroy, 2525D 통제수단 25 34 09 임무과업) — 완성형 고정 심볼. 참조: personal/odin/img_1.png
// (운용자 2026-09-17 "중간 x는 섬멸, 빨간색 기준"): 목표 중심에 놓인 X. 2점 = 중심 + 한 팔 끝 — 팔 길이 L 과 방향을 정하고,
// X 는 그 방향과 직각 방향 두 선(각 길이 2L)이 중심에서 교차한 것. 색은 style.stroke — 기본 적색.
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (skipGeometry) return
  if (shape.points.length < 2) return
  const c = project(shape.points[0])
  const e = project(shape.points[1])
  const dx = e.x - c.x, dy = e.y - c.y
  const L = Math.max(MIN_ARM_PX, Math.hypot(dx, dy))
  const ux = Math.hypot(dx, dy) < 1e-6 ? Math.SQRT1_2 : dx / Math.hypot(dx, dy)
  const uy = Math.hypot(dx, dy) < 1e-6 ? -Math.SQRT1_2 : dy / Math.hypot(dx, dy)
  const nx = -uy, ny = ux
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#dc2626'
  ctx.lineWidth = shape.style?.stroke_width ?? 2.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(c.x - ux * L, c.y - uy * L); ctx.lineTo(c.x + ux * L, c.y + uy * L)
  ctx.moveTo(c.x - nx * L, c.y - ny * L); ctx.lineTo(c.x + nx * L, c.y + ny * L)
  ctx.stroke()
  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y - L - 4 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
