// 장애물 프리셋(FP-038 W0a) 공용 — 색·폴리라인 샘플·도형 옆 라벨·열린 화살촉.
import type { OverlayShape } from '../types'
import { getLabelScale } from '../labels'
import { segLengths, pointAt } from '../decoratedMotifs'

// 아군 통제수단 기본색 — 협조점·전투초·일반초·검문소와 같은 값. 도형별 색은 편집 패널 「색」.
export const OBSTACLE_COLOR = '#15803d'   // 초록 — 2525·ADP 1-02 장애물 색, 기존 장애물지대(obstacle_zone GREEN)와 동일 (운용자 결정 2026-09-28)

export interface Pt { x: number; y: number }

// 폴리라인 호길이 샘플러. at(d) = 호길이 d(px) 지점 + 진행 방향 단위벡터(ux,uy) + 법선(nx,ny).
// 법선은 decoratedMotifs.pointAt 과 같은 쪽(화면 기준 진행 방향 오른쪽) — 철조망 톱니가 서는 쪽.
export function sampler(pts: Pt[]) {
  const { lens, total } = segLengths(pts)
  const at = (d: number) => {
    const p = pointAt(pts, lens, Math.max(0, Math.min(total, d)))
    if (!p) return null
    return { x: p.x, y: p.y, nx: p.nx, ny: p.ny, ux: p.ny, uy: -p.nx }
  }
  return { total, at }
}

// 열린 화살촉(∧) — 끝점 tip, 진행 방향 (ux,uy), 촉 길이 len.
export function arrowHead(ctx: CanvasRenderingContext2D, tip: Pt, ux: number, uy: number, len: number) {
  const bx = tip.x - ux * len, by = tip.y - uy * len
  const wx = -uy * len * 0.7, wy = ux * len * 0.7
  ctx.beginPath()
  ctx.moveTo(bx + wx, by + wy)
  ctx.lineTo(tip.x, tip.y)
  ctx.lineTo(bx - wx, by - wy)
  ctx.stroke()
}

// 라벨은 도형 옆 — at 에서 side(단위벡터) 쪽으로 띄워 가로로 쓴다. 크기는 지상 고정(labels.ts).
export function drawSideLabel(ctx: CanvasRenderingContext2D, shape: OverlayShape, at: Pt, side: Pt, color: string) {
  const text = shape.label?.text?.trim()
  if (!text) return
  const s = getLabelScale()
  ctx.save()
  ctx.font = shape.label?.font ?? 'bold 11px system-ui'
  const halfW = (ctx.measureText(text).width * s) / 2
  const halfH = 7 * s
  const gap = 6 * s + Math.abs(side.x) * halfW + Math.abs(side.y) * halfH
  ctx.translate(at.x + side.x * gap, at.y + side.y * gap)
  ctx.scale(s, s)
  ctx.fillStyle = shape.label?.color ?? color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}
