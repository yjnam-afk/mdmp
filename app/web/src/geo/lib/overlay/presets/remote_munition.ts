import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { getLabelScale } from '../labels'
import { OBSTACLE_COLOR, drawSideLabel, sampler } from './obstacleCommon'

// 원격운용통제탄 지대 — 가는 선 위에 spacing_m(기본 150 m) 간격으로 톱니 점(채운 원 + 바퀴살 8)
// 을 잇는다(여단 장애물운용투명도의 톱니 점 연쇄). 2525D 에 해당 부호가 없어 전용 모양이다.
// 간격이 화면에서 MIN_GAP_PX 보다 좁아지면(줌아웃) 그 간격으로 벌려 점이 뭉개지지 않게 한다.
export const DEFAULT_SPACING_M = 150
const MIN_GAP_PX = 10

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: OBSTACLE_COLOR, stroke_width: 1.5 },
    label: null,
    props: { spacing_m: DEFAULT_SPACING_M },
  }
}

// 첫 점에서 동쪽 100 m 를 투영해 m→px 배율을 잰다(labels.groundLabelScale 과 같은 방식).
function pxPerM(ref: LonLat, project: ProjectFn): number {
  const mPerDegLon = 111_111 * Math.cos((ref[1] * Math.PI) / 180)
  const a = project(ref), b = project([ref[0] + 100 / mPerDegLon, ref[1]])
  return Math.hypot(b.x - a.x, b.y - a.y) / 100
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(project)
  const { total, at } = sampler(pts)
  if (total < 1) return
  const color = shape.style?.stroke ?? OBSTACLE_COLOR
  const spacingM = (shape.type === 'preset' ? shape.props?.spacing_m : undefined) ?? DEFAULT_SPACING_M
  const gap = Math.max(MIN_GAP_PX, spacingM * pxPerM(shape.points[0], project))
  const r = Math.min(3.5 * getLabelScale(), gap * 0.3)

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.stroke()

  ctx.lineWidth = shape.style?.stroke_width ?? 1.5
  ctx.lineCap = 'round'
  for (let d = gap / 2; d < total; d += gap) {
    const p = at(d)
    if (!p) break
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      ctx.moveTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r)
      ctx.lineTo(p.x + Math.cos(a) * r * 1.7, p.y + Math.sin(a) * r * 1.7)
    }
    ctx.stroke()
  }
  ctx.restore()

  const mid = at(total / 2)
  if (mid) drawSideLabel(ctx, shape, { x: mid.x + mid.nx * r * 1.7, y: mid.y + mid.ny * r * 1.7 }, { x: mid.nx, y: mid.ny }, color)
}
