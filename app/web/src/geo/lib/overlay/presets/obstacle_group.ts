import type { OverlayShape, ProjectFn, LonLat, ObstacleEffect } from '../types'
import type { PresetDefaults } from './index'
import { OBSTACLE_COLOR, arrowHead, drawSideLabel, sampler, type Pt } from './obstacleCommon'

// 장애물군(obstacle group) — 장애물 효과 부호로 그린다(ATP 3-21.20 ¶3-222: "Obstacle groups are
// displayed using the obstacle-effect graphics"). 선은 첫 점 → 끝 점이 적 진행 방향이다.
// 모양은 ATP 2-01.3 표 4-3(Tactical obstacle effects) 설명을 따른다:
//   block   — 진행 방향 선(장애물 종심) 끝에 수직선(적 진출 한계 · 극복 불가 지형에 잇는 곳)
//   fix     — 화살 가운데 지그재그(적이 늦춰지는 구간)
//   turn    — 꺾인 화살(뒤꿈치 = 기점, 화살 방향 = 돌리는 방향). 2점이면 오른쪽으로 휜 호.
//   disrupt — 뒤쪽 가로선에서 나가는 화살 셋(가운데 길게 = 통과, 양옆 짧게 비스듬히 = 지연)
// owner(여단/대대)는 표시하지 않는 속성이다 — 파서(여단 틀)가 읽는다.
const HEAD_FRAC = 0.12

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: OBSTACLE_COLOR, stroke_width: 2 },
    label: null,
    props: { effect: 'block', owner: 'brigade' },
  }
}

function strokePolyline(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.stroke()
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(project)
  const { total: L, at } = sampler(pts)
  if (L < 2) return
  const start = at(0)!, end = at(L)!
  const effect: ObstacleEffect = (shape.type === 'preset' ? shape.props?.effect : undefined) ?? 'block'
  const color = shape.style?.stroke ?? OBSTACLE_COLOR
  const head = Math.max(5, Math.min(40, L * HEAD_FRAC))

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (effect === 'block') {
    strokePolyline(ctx, pts)
    const half = Math.max(6, L * 0.3)
    ctx.beginPath()
    ctx.moveTo(end.x + end.nx * half, end.y + end.ny * half)
    ctx.lineTo(end.x - end.nx * half, end.y - end.ny * half)
    ctx.stroke()
  } else if (effect === 'fix') {
    // 앞 1/3 직선 → 가운데 1/3 지그재그(반파 6) → 뒤 1/3 직선 + 화살촉.
    const a = L / 3, b = (2 * L) / 3, waves = 6, amp = L * 0.07
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    for (let d = 0; d <= a; d += 4) { const p = at(d)!; ctx.lineTo(p.x, p.y) }
    for (let k = 1; k < waves; k++) {
      const p = at(a + ((b - a) * k) / waves)!
      const side = k % 2 === 1 ? 1 : -1
      ctx.lineTo(p.x + p.nx * amp * side, p.y + p.ny * amp * side)
    }
    for (let d = b; d < L; d += 4) { const p = at(d)!; ctx.lineTo(p.x, p.y) }
    ctx.lineTo(end.x, end.y)
    ctx.stroke()
    arrowHead(ctx, end, end.ux, end.uy, head)
  } else if (effect === 'turn') {
    if (pts.length === 2) {
      const c = { x: (start.x + end.x) / 2 + start.nx * L * 0.35, y: (start.y + end.y) / 2 + start.ny * L * 0.35 }
      ctx.beginPath()
      ctx.moveTo(start.x, start.y)
      ctx.quadraticCurveTo(c.x, c.y, end.x, end.y)
      ctx.stroke()
      const tl = Math.hypot(end.x - c.x, end.y - c.y) || 1
      arrowHead(ctx, end, (end.x - c.x) / tl, (end.y - c.y) / tl, head)
    } else {
      strokePolyline(ctx, pts)
      arrowHead(ctx, end, end.ux, end.uy, head)
    }
  } else {
    // disrupt
    const half = Math.max(5, L * 0.25)
    ctx.beginPath()
    ctx.moveTo(start.x + start.nx * half, start.y + start.ny * half)
    ctx.lineTo(start.x - start.nx * half, start.y - start.ny * half)
    ctx.stroke()
    strokePolyline(ctx, pts)
    arrowHead(ctx, end, end.ux, end.uy, head)
    const tilt = (15 * Math.PI) / 180, short = L * 0.45
    for (const side of [1, -1]) {
      const o = { x: start.x + start.nx * half * side, y: start.y + start.ny * half * side }
      const dx = start.ux * Math.cos(tilt) + start.nx * side * Math.sin(tilt)
      const dy = start.uy * Math.cos(tilt) + start.ny * side * Math.sin(tilt)
      const tip = { x: o.x + dx * short, y: o.y + dy * short }
      ctx.beginPath()
      ctx.moveTo(o.x, o.y)
      ctx.lineTo(tip.x, tip.y)
      ctx.stroke()
      arrowHead(ctx, tip, dx, dy, head * 0.8)
    }
  }
  ctx.restore()

  // 라벨은 선 가운데 옆(법선 반대쪽). 고착은 지그재그 진폭만큼 더 띄운다.
  const mid = at(L / 2)!
  const lift = effect === 'fix' ? L * 0.07 : 0
  drawSideLabel(ctx, shape, { x: mid.x - mid.nx * lift, y: mid.y - mid.ny * lift }, { x: -mid.nx, y: -mid.ny }, color)
}
