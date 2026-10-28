import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 2 },
    label: null,
  }
}

const HALF_WAVES = 7    // 코일 반파(=꺾임 6개) — 고착.svg 실측(전환점 6)
export const HEAD_FRAC = 0.12  // 화살촉 길이·반너비 / 전체 길이 — svg 실측(≈37/315, 90° 촉)
export const TAIL_FRAC = 0.06  // 밑동 직선 꼬리 / 전체 길이
export const AMP_MAX = 0.47    // 코일 최대 반진폭 / 전체 길이 — svg 실측(≈129/315, 밑이 넓음)

// 고착(Fix) — 완성형 고정 심볼. 2점(밑동 + 화살촉 끝)이 위치·크기·방향만 정하고, 모양은 캐논 비율 고정.
// 하나의 연속 선: 밑동 → 짧은 직선 꼬리 → 코일(밑이 넓고 화살촉 쪽으로 좁아지는 taper 지그재그) → 열린 화살촉(∧).
// (고착.svg 실측: 밑 넓은 코일 + 위 열린 촉.) points[0]=밑동(꼬리), points[1]=화살촉 끝(향하는 쪽).
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (skipGeometry) return
  if (shape.points.length < 2) return
  const p0 = project(shape.points[0])   // 밑동(꼬리)
  const p1 = project(shape.points[1])   // 화살촉 끝
  const L = Math.hypot(p1.x - p0.x, p1.y - p0.y)
  if (L < 1) return
  const color = shape.style?.stroke ?? '#1f2937'
  const sw = shape.style?.stroke_width ?? 2

  const ux = (p1.x - p0.x) / L, uy = (p1.y - p0.y) / L   // 방향(밑동→촉)
  const nx = -uy, ny = ux                                // 수직(진폭 방향)

  const headLen = L * HEAD_FRAC
  const wing = L * HEAD_FRAC
  const preHead = { x: p1.x - ux * headLen, y: p1.y - uy * headLen }
  const tailEnd = { x: p0.x + ux * (L * TAIL_FRAC), y: p0.y + uy * (L * TAIL_FRAC) }
  const coilLen = L * (1 - HEAD_FRAC - TAIL_FRAC)
  const ampMax = L * AMP_MAX
  const step = coilLen / HALF_WAVES

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = sw
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // 하나의 연속 경로: 밑동 → 직선 꼬리 → taper 코일 → 축 복귀 → 촉 정점 → 열린 화살촉.
  ctx.beginPath()
  ctx.moveTo(p0.x, p0.y)
  ctx.lineTo(tailEnd.x, tailEnd.y)
  for (let k = 1; k < HALF_WAVES; k++) {
    const u = k / HALF_WAVES                       // 0(밑) → 1(촉)
    const side = k % 2 === 1 ? 1 : -1
    const env = Math.min(1, u / 0.15) * (1 - 0.6 * u)   // 밑에서 램프업 → 촉 쪽으로 좁아짐
    const amp = ampMax * env
    const axx = tailEnd.x + ux * (k * step), axy = tailEnd.y + uy * (k * step)
    ctx.lineTo(axx + nx * amp * side, axy + ny * amp * side)
  }
  ctx.lineTo(preHead.x, preHead.y)   // 축으로 복귀
  ctx.lineTo(p1.x, p1.y)             // 촉 정점
  ctx.lineTo(preHead.x + nx * wing, preHead.y + ny * wing)   // 촉 한쪽 날
  ctx.moveTo(p1.x, p1.y)
  ctx.lineTo(preHead.x - nx * wing, preHead.y - ny * wing)   // 촉 반대쪽 날
  ctx.stroke()

  ctx.restore()
}
