import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 2 },
    label: null,
  }
}

const N_SAMP = 48       // 반원 본선 샘플 수
const N_TICKS = 11      // 빗살 개수(양 끝 포함, 18° 간격) — 견제.svg 실측
export const TICK_FRAC = 0.29  // 빗살 길이 / 반지름 — 견제.svg 실측(≈54.7/185.8)

// 견제(Contain) — 완성형 고정 심볼. 2점(반원의 양 끝 = 지름 양끝)이 위치·크기·방향만 정하고,
// 모양은 캐논 비율 고정: 지름=두 점, 중심=중점, 반지름=거리/2 인 반원(180°) + 안쪽(중심)으로 향한 방사형 빗살.
// (견제.svg 실측: 반원 + 안쪽 빗살 11개.) points[0],points[1] = 반원의 양 끝.
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (skipGeometry) return
  if (shape.points.length < 2) return
  const a = project(shape.points[0])
  const b = project(shape.points[1])
  const dx = b.x - a.x, dy = b.y - a.y
  const Lc = Math.hypot(dx, dy)
  if (Lc < 1) return
  const color = shape.style?.stroke ?? '#1f2937'
  const sw = shape.style?.stroke_width ?? 2

  const ux = dx / Lc, uy = dy / Lc
  const R = Lc / 2
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2   // 중심 = 지름(두 점)의 중점
  const nx = uy, ny = -ux                            // 볼록 방향(좌→우면 위) — 이쪽으로 반원이 벌어짐

  const a0 = Math.atan2(a.y - cy, a.x - cx)          // p0 의 각
  // +n(볼록) 쪽을 지나도록 스윕 방향 결정.
  const test = a0 + Math.PI / 2
  const dir = Math.cos(test) * nx + Math.sin(test) * ny > 0 ? 1 : -1

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = sw
  ctx.lineJoin = 'round'

  // 반원 본선.
  ctx.beginPath()
  for (let i = 0; i <= N_SAMP; i++) {
    const ang = a0 + dir * (Math.PI * i) / N_SAMP
    const x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang)
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // 빗살 — 호 위 등각(18°) 지점에서 안쪽(중심 방향 = 반경 반대)으로.
  const tickLen = R * TICK_FRAC
  for (let k = 0; k < N_TICKS; k++) {
    const ang = a0 + dir * (Math.PI * k) / (N_TICKS - 1)
    const px = cx + R * Math.cos(ang), py = cy + R * Math.sin(ang)
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px - Math.cos(ang) * tickLen, py - Math.sin(ang) * tickLen)
    ctx.stroke()
  }

  ctx.restore()
}
