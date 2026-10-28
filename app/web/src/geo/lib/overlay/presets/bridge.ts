import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { CLR } from '../../theme'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: CLR.OVERLAY_INK, stroke_width: 3 },
    label: null,
  }
}

// 교량 — 위아래 두 난간선(가운데 평평, 양끝이 바깥으로 벌어짐). 가로 놓임 고정(회전 없음).
const HALF_W = 22      // 양끝 x
const HALF_FLAT = 15   // 평평한 구간 끝 x
const GAP = 5          // 가운데 선 y(±)
const WING = 12        // 벌어진 끝 y(±)

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? CLR.OVERLAY_INK
  ctx.lineWidth = shape.style?.stroke_width ?? 3
  ctx.lineJoin = 'miter'
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(c.x - HALF_W, c.y + s * WING)
    ctx.lineTo(c.x - HALF_FLAT, c.y + s * GAP)
    ctx.lineTo(c.x + HALF_FLAT, c.y + s * GAP)
    ctx.lineTo(c.x + HALF_W, c.y + s * WING)
    ctx.stroke()
  }
  ctx.restore()
}
