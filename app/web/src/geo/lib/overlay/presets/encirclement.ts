import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#dc2626', stroke_width: 2.5 },
    label: null,
  }
}

export const MIN_R_PX = 6
export const CHEVRON_ANGLES_DEG = [45, 135, 225, 315]   // 화살촉 자리 — 대각선 네 곳(참조 이미지)
export const CHEVRON_APEX = 0.72   // 화살촉 꼭짓점 반경 / 반지름 — 원 안쪽
export const CHEVRON_ARM = 0.3     // 화살촉 팔 길이 / 반지름 — 팔 끝이 원선 바로 안쪽(0.72 + 0.3·cos35° ≈ 0.97)
export const CHEVRON_HALF = (35 * Math.PI) / 180   // 화살촉 벌어짐(바깥 반경 방향 기준 ±35°)

// 포위(Encirclement, 2525D 통제수단 25 15 18 기동지역) — 완성형 고정 심볼. 참조: personal/odin/img_1.png
// (운용자 2026-09-17 "원 모양은 포위, 빨간색 기준" + "원 내부로 향하는 > 표시도 있는데", 후보 비교에서 'C 원 안쪽 화살촉' 선택):
// 목표(아군 부대)를 둘러싼 원 고리 + 대각선 네 곳에서 중심을 가리키는 화살촉(>) — 원 안쪽에 놓이고 팔 끝이 원선 바로 안쪽. 채움 없음.
// 2점 = 중심 + 반지름 끝(크기만 정함, 방향 무관). 색은 style.stroke — 기본 적색(적이 아군을 포위하는 위협 표기).
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (skipGeometry) return
  if (shape.points.length < 2) return
  const c = project(shape.points[0])
  const e = project(shape.points[1])
  const r = Math.max(MIN_R_PX, Math.hypot(e.x - c.x, e.y - c.y))
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? '#dc2626'
  ctx.lineWidth = shape.style?.stroke_width ?? 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  for (const deg of CHEVRON_ANGLES_DEG) {
    const a = (deg * Math.PI) / 180
    const ax = c.x + Math.cos(a) * r * CHEVRON_APEX, ay = c.y + Math.sin(a) * r * CHEVRON_APEX
    const arm = r * CHEVRON_ARM
    ctx.moveTo(ax + Math.cos(a - CHEVRON_HALF) * arm, ay + Math.sin(a - CHEVRON_HALF) * arm)
    ctx.lineTo(ax, ay)
    ctx.lineTo(ax + Math.cos(a + CHEVRON_HALF) * arm, ay + Math.sin(a + CHEVRON_HALF) * arm)
  }
  ctx.stroke()
  if (shape.label) drawLabel(ctx, { x: c.x, y: c.y - r - 4 }, { ...shape.label, offset: [0, 0] })
  ctx.restore()
}
