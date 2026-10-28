import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: 2 },
    label: { text: 'TRP', anchor: 'start', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}

// "화력참조선" (선형 TRP) — 기준선 + 시작점 수직 십자틱 + 번호 레이블.
// 시작점(십자 위치)이 참조점이며 사격호(strikeArcs)의 입력이 됨. 번호는
// finalizeDraft 에서 TRP1·TRP2 … 로 채번(dp 방식).
const TICK_HALF = 11 // px, 시작점 십자틱 절반 길이
const OVERHANG = 14 // px, 십자 왼쪽으로 기준선이 삐져나오는 길이

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 2) return
  const a = project(shape.points[0])
  const b = project(shape.points[1])
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const ux = (b.x - a.x) / len // 선 방향 단위벡터
  const uy = (b.y - a.y) / len
  const px = -uy // 선에 수직인 단위벡터
  const py = ux

  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#0f172a'
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.lineCap = 'round'

  // 기준선: 십자(a) 왼쪽으로 OVERHANG 만큼 삐져나오게 시작점을 당겨 a 반대편→b
  ctx.beginPath()
  ctx.moveTo(a.x - ux * OVERHANG, a.y - uy * OVERHANG); ctx.lineTo(b.x, b.y)
  ctx.stroke()

  // 참조점(a) 수직 십자틱
  ctx.beginPath()
  ctx.moveTo(a.x + px * TICK_HALF, a.y + py * TICK_HALF)
  ctx.lineTo(a.x - px * TICK_HALF, a.y - py * TICK_HALF)
  ctx.stroke()

  if (shape.label) {
    // 긴 기준선 바로 위, 십자 오른쪽에 얹음(텍스트는 화면 수평 유지). 크기는 drawLabel 이
    // 지상 고정(currentLabelScale)으로 통일한다.
    drawLabel(ctx, { x: a.x, y: a.y }, { ...shape.label, offset: [0, -6] })
  }
  ctx.restore()
}
