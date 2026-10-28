import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { OBSTACLE_COLOR, arrowHead, drawSideLabel } from './obstacleCommon'

// 통로(2525D Lane) — 완성형 고정 부호. 2점(1번 = 들어가는 쪽, 2번 = 나가는 쪽)이 위치·길이·방향만
// 정하고 모양은 비율 고정: 통과 방향과 나란한 짧은 선 둘(통로 양 가장자리) 사이에 화살 하나.
// 폐쇄(status 'closed')면 두 가장자리를 가운데서 가로막는 선을 긋는다.
const HALF_W = 0.2    // 통로 반폭 / 전체 길이
const EDGE_FROM = 0.2 // 가장자리 선 시작 / 전체 길이
const EDGE_TO = 0.8   // 가장자리 선 끝 / 전체 길이
const HEAD = 0.14     // 화살촉 길이 / 전체 길이

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: OBSTACLE_COLOR, stroke_width: 2 },
    label: null,
    props: { status: 'open' },
  }
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const p0 = project(shape.points[0])
  const p1 = project(shape.points[shape.points.length - 1])
  const L = Math.hypot(p1.x - p0.x, p1.y - p0.y)
  if (L < 1) return
  const ux = (p1.x - p0.x) / L, uy = (p1.y - p0.y) / L
  const nx = -uy, ny = ux
  const half = L * HALF_W
  const color = shape.style?.stroke ?? OBSTACLE_COLOR
  const closed = shape.type === 'preset' && shape.props?.status === 'closed'
  const along = (t: number, off: number) => ({ x: p0.x + ux * L * t + nx * off, y: p0.y + uy * L * t + ny * off })

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const side of [1, -1]) {
    const a = along(EDGE_FROM, side * half), b = along(EDGE_TO, side * half)
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
  }
  ctx.moveTo(p0.x, p0.y)
  ctx.lineTo(p1.x, p1.y)
  if (closed) {
    const a = along(0.5, half), b = along(0.5, -half)
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
  }
  ctx.stroke()
  arrowHead(ctx, p1, ux, uy, L * HEAD)
  ctx.restore()

  drawSideLabel(ctx, shape, along(0.5, half), { x: nx, y: ny }, color)
}
