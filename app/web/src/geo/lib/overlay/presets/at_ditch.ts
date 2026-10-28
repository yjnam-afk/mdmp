import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { OBSTACLE_COLOR, drawSideLabel, sampler } from './obstacleCommon'

// 대전차호(2525D Antitank ditch, 완성) — 선 + 한쪽으로 선 채운 톱니 삼각형 열.
// 톱니는 철조망('obstacle' 모티프)과 같은 쪽 — 화면에서 그린 방향의 오른쪽. 적 쪽을 향하게 그린다.
const STEP = 14   // 톱니 간격(px)
const BASE = 0.7  // 톱니 밑변 / 간격
const AMP = 8     // 톱니 높이(px)

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: OBSTACLE_COLOR, stroke_width: 2 },
    label: null,
  }
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(project)
  const { total, at } = sampler(pts)
  if (total < 1) return
  const color = shape.style?.stroke ?? OBSTACLE_COLOR

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.stroke()

  for (let d = (STEP * (1 - BASE)) / 2; d + STEP * BASE <= total; d += STEP) {
    const a = at(d), b = at(d + STEP * BASE), m = at(d + (STEP * BASE) / 2)
    if (!a || !b || !m) break
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(m.x + m.nx * AMP, m.y + m.ny * AMP)
    ctx.lineTo(b.x, b.y)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  const mid = at(total / 2)
  if (mid) drawSideLabel(ctx, shape, mid, { x: -mid.nx, y: -mid.ny }, color)
}
