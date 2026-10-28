import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { CLR } from '../../theme'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: CLR.OVERLAY_INK, stroke_width: 2 },
    label: null,
  }
}

// 지뢰 — 가운데 찬 원 + 여덟 갈래 막대. 운용자 도안 지뢰.svg(viewBox 67.35) 경로를 그대로 옮겼다.
const SVG_BOX = 67.35
const SVG_PATH = 'M67.35,36.13v-4.91h-15.8c-.43-3.15-1.67-6.03-3.5-8.45l11.17-11.17-3.47-3.47-11.17,11.17c-2.42-1.83-5.3-3.07-8.45-3.5V0h-4.91v15.8c-3.15.43-6.03,1.67-8.45,3.5l-11.17-11.17-3.47,3.47,11.17,11.17c-1.83,2.42-3.07,5.3-3.5,8.45H0v4.91h15.8c.43,3.15,1.67,6.03,3.5,8.45l-11.17,11.17,3.47,3.47,11.17-11.17c2.42,1.83,5.3,3.07,8.45,3.5v15.8h4.91v-15.8c3.15-.43,6.03-1.67,8.45-3.5l11.17,11.17,3.47-3.47-11.17-11.17c1.83-2.42,3.07-5.3,3.5-8.45h15.8Z'
const SIZE = 34   // 화면 px — 끝에서 끝

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 1) return
  const c = project(shape.points[0])
  const k = SIZE / SVG_BOX
  ctx.save()
  ctx.fillStyle = shape.style?.stroke ?? CLR.OVERLAY_INK
  ctx.translate(c.x - SIZE / 2, c.y - SIZE / 2)
  ctx.scale(k, k)
  ctx.fill(new Path2D(SVG_PATH))
  ctx.restore()
}
