import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

// 결정적 지점(decisive point) — 아군 결정적작전의 앵커 지점을 지도에 사각형으로 표시.
// 결심지점(dp, 속 빈 별)과는 별개 개념이라 오버로드하지 않고 전용 프리셋으로 둔다
// (decisive_point_naming.md 용어 고정). 한 번 클릭하면 overlayEditor.buildShape 가 그 점을
// 중심으로 한 변 200 m 정사각 4모서리 폴리곤으로 확정한다(운용자 결정 2026-10-09 · 크기 고정, 옮기기만).
export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#b45309', stroke_width: 2.5, fill: '#f59e0b', fill_opacity: 0.12 },
    label: { text: '결정적 지점', anchor: 'center', color: '#78350f', font: 'bold 12px system-ui' },
  }
}

// 4모서리 폴리곤(직사각형) 채우기 + 외곽선 + 중심 라벨.
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(project)

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()

  ctx.fillStyle = shape.style?.fill ?? '#f59e0b'
  ctx.globalAlpha = shape.style?.fill_opacity ?? 0.12
  ctx.fill()
  ctx.globalAlpha = 1

  ctx.strokeStyle = shape.style?.stroke ?? '#b45309'
  ctx.lineWidth = shape.style?.stroke_width ?? 2.5
  ctx.stroke()

  if (shape.label) {
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
    drawLabel(ctx, { x: cx, y: cy + 4 }, { ...shape.label, offset: [0, 0] })
  }
  ctx.restore()
}
