import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

// 이동장애물 — 교리 부호가 아닌 **기능 마커**: "이 폴리곤이 덮는 셀 통행 차단" 단일 의미.
// 백엔드가 접근로 계산 시 preset_id==='move_block' 만 수집해 차단 주입한다
// (obstacle_zone 은 그림일 뿐 — 전술 기호 오버로드 금지). 장식 없는 단순 폴리곤:
// 붉은 파선 외곽 + 반투명 붉은 채움으로 교리 부호와 확연히 구분한다.
const RED = '#dc2626'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: RED, stroke_width: 2, stroke_dasharray: '6 4', fill: RED, fill_opacity: 0.12 },
    label: { text: '이동장애물', anchor: 'center', color: RED, font: 'bold 11px system-ui' },
  }
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  const pts = shape.points.map(project)
  const n = pts.length

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()

  ctx.fillStyle = shape.style?.fill ?? RED
  ctx.globalAlpha = shape.style?.fill_opacity ?? 0.12
  ctx.fill()
  ctx.globalAlpha = 1

  ctx.strokeStyle = shape.style?.stroke ?? RED
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  const dash = shape.style?.stroke_dasharray
  ctx.setLineDash(dash ? dash.split(/[ ,]+/).map(Number) : [6, 4])
  ctx.stroke()
  ctx.restore()

  if (shape.label) {
    const cx = pts.reduce((s, p) => s + p.x, 0) / n
    const cy = pts.reduce((s, p) => s + p.y, 0) / n
    drawLabel(ctx, { x: cx, y: cy }, { ...shape.label, offset: [0, 4] })
  }
}
