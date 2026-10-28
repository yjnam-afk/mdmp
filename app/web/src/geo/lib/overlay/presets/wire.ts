import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawMotif } from '../decoratedMotifs'
import { OBSTACLE_COLOR, drawSideLabel, sampler } from './obstacleCommon'

// 철조망 — 장식선의 'obstacle' 모티프(비대칭 톱니, 선 자체를 대신함)를 그대로 쓴다.
// 이름은 톱니 반대쪽 옆.
export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: OBSTACLE_COLOR, stroke_width: 2 },
    label: null,
  }
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const color = shape.style?.stroke ?? OBSTACLE_COLOR
  drawMotif(ctx, shape.points, project, 'obstacle', color)
  const { total, at } = sampler(shape.points.map(project))
  const mid = at(total / 2)
  if (mid) drawSideLabel(ctx, shape, mid, { x: -mid.nx, y: -mid.ny }, color)
}
