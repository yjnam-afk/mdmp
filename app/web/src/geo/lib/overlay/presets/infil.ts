import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 2, stroke_dasharray: '6,4' },
    label: null,
  }
}

// 화살촉 길이(지상 미터) = 경로 길이의 5%, 60~600m 클램프 — 굵기 고정(50m)이면
// 넓은 축척에서 점으로 보여 방향이 안 읽힌다(IPB approachArrow의 비례 규칙 준용).
// 로컬 평면 근사는 nativeLayer arrowhead/axisArrowRing과 동일.
export function headSizeM(points: LonLat[]): number {
  const lat0 = (points[0][1] * Math.PI) / 180
  const mPerDegLat = 111_111
  const mPerDegLon = 111_111 * Math.cos(lat0)
  let lenM = 0
  for (let i = 0; i < points.length - 1; i++) {
    const dx = (points[i + 1][0] - points[i][0]) * mPerDegLon
    const dy = (points[i + 1][1] - points[i][1]) * mPerDegLat
    lenM += Math.hypot(dx, dy)
  }
  return Math.min(600, Math.max(60, lenM * 0.05))
}

// 침투로 — 점선 폴리라인 + 끝 화살촉 (너비 없음). 화살촉 비율은 render.ts
// drawArrow(화살표 프리미티브)와 동일: head = max(8, 굵기×4), wing = head×0.55.
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (skipGeometry) return
  if (shape.points.length < 2) return
  const pts = shape.points.map(project)
  const n = pts.length
  const color = shape.style?.stroke ?? '#1f2937'
  const sw = shape.style?.stroke_width ?? 2

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = sw
  const dash = shape.style?.stroke_dasharray
  ctx.setLineDash(dash ? dash.split(/[\s,]+/).map(Number).filter(v => !isNaN(v)) : [])
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.stroke()

  // 화살촉은 점선과 무관하게 채운 삼각형 — 크기는 headSizeM(미터)을 픽셀로
  // 환산해 드레이핑(정착 상태)과 일치시키고, 드래그 중 최소 8px 보장.
  const p0 = shape.points[0]
  const mPerDegLon = 111_111 * Math.cos((p0[1] * Math.PI) / 180)
  const q = project([p0[0] + 100 / mPerDegLon, p0[1]])
  const pxPerM = Math.hypot(q.x - pts[0].x, q.y - pts[0].y) / 100
  const pEnd = pts[n - 1], pPrev = pts[n - 2]
  const dx = pEnd.x - pPrev.x, dy = pEnd.y - pPrev.y
  const L = Math.hypot(dx, dy) || 1
  const ux = dx / L, uy = dy / L
  const head = Math.max(8, headSizeM(shape.points) * pxPerM)
  const wing = head * 0.55
  const bx = pEnd.x - ux * head, by = pEnd.y - uy * head
  const nx = -uy, ny = ux
  ctx.setLineDash([])
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(pEnd.x, pEnd.y)
  ctx.lineTo(bx + nx * wing, by + ny * wing)
  ctx.lineTo(bx - nx * wing, by - ny * wing)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}
