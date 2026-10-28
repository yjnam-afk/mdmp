import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

// 기본 밴드 반폭 상한 = 그린 길이 × 이 비율 (짧은 화살표가 뚱뚱해지지 않게).
// geometry.ts arrowWidthM / nativeLayer axisArrowRing 와 동일하게 유지.
const AXIS_WIDTH_LEN_FRAC = 0.06

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 3 },
    label: null,
  }
}

// 전진축 / 접근로 — 속 빈 넓은 화살표 (외곽선만, 채움 없음)
// render.ts drawAxisArrow 로직 재사용
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (shape.points.length < 2) return
  const color = shape.style?.stroke ?? '#1f2937'
  if (skipGeometry) { drawName(ctx, shape, project, color); return }
  const pts = shape.points.map(project)
  const n = pts.length
  let totalLen = 0
  for (let i = 1; i < n; i++) totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  // width_m(사용자 지정 폭, 미터)이 있으면 화면 픽셀로 환산해 네이티브 드레이핑
  // (nativeLayer axisArrowRing, 미터 고정)과 캔버스(드래그 중)의 폭을 일치시키고
  // 상한도 적용하지 않는다(사용자 의도 존중). 없으면 stroke_width 파생 픽셀 폭을
  // 쓰되 그린 길이에 비례 상한해 짧은 화살표가 뚱뚱해지지 않게 한다.
  const widthM = shape.type === 'preset' ? shape.width_m : undefined
  let half: number
  if (widthM != null) {
    const p0 = shape.points[0]
    const mPerDegLon = 111_111 * Math.cos((p0[1] * Math.PI) / 180)
    const q = project([p0[0] + 100 / mPerDegLon, p0[1]])
    const pxPerM = Math.hypot(q.x - pts[0].x, q.y - pts[0].y) / 100
    half = Math.max(2, (widthM / 2) * pxPerM)
  } else {
    const baseHalf = Math.max(4, (shape.style?.stroke_width ?? 3) * 2.5)
    half = Math.max(2, Math.min(baseHalf, totalLen * AXIS_WIDTH_LEN_FRAC))
  }
  const headHalf = half * 2.1
  const headLen = half * 3.0

  const tip = pts[n - 1]
  const prev = pts[n - 2]
  const segLen = Math.hypot(tip.x - prev.x, tip.y - prev.y) || 1
  const ux = (tip.x - prev.x) / segLen, uy = (tip.y - prev.y) / segLen
  const baseLen = Math.min(headLen, segLen)
  // 마지막 세그먼트가 짧아 머리 길이가 잘리면 폭도 같은 비율로 줄여 머리 비례를 지킨다.
  const effHeadHalf = headHalf * (baseLen / headLen)
  const base = { x: tip.x - ux * baseLen, y: tip.y - uy * baseLen }
  const cl = pts.slice(0, n - 1).concat([base])

  const left: { x: number; y: number }[] = []
  const right: { x: number; y: number }[] = []
  for (let i = 0; i < cl.length; i++) {
    let dx = 0, dy = 0
    if (i > 0) { const a = cl[i].x - cl[i - 1].x, b = cl[i].y - cl[i - 1].y; const l = Math.hypot(a, b) || 1; dx += a / l; dy += b / l }
    if (i < cl.length - 1) { const a = cl[i + 1].x - cl[i].x, b = cl[i + 1].y - cl[i].y; const l = Math.hypot(a, b) || 1; dx += a / l; dy += b / l }
    const dl = Math.hypot(dx, dy) || 1
    const nx = -(dy / dl), ny = dx / dl
    left.push({ x: cl[i].x + nx * half, y: cl[i].y + ny * half })
    right.push({ x: cl[i].x - nx * half, y: cl[i].y - ny * half })
  }
  const hnx = -uy, hny = ux
  const headLeft = { x: base.x + hnx * effHeadHalf, y: base.y + hny * effHeadHalf }
  const headRight = { x: base.x - hnx * effHeadHalf, y: base.y - hny * effHeadHalf }

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(left[0].x, left[0].y)
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y)
  ctx.lineTo(headLeft.x, headLeft.y)
  ctx.lineTo(tip.x, tip.y)
  ctx.lineTo(headRight.x, headRight.y)
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = shape.style?.stroke_width ?? 3
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
  drawName(ctx, shape, project, color)
}

// 이름 라벨 — 중심선 길이의 절반 지점(속 빈 몸통 안). render.ts 는 프리셋 라벨을 공용 경로로
// 그리지 않으므로 통제선·전단·전투진지처럼 프리셋이 직접 그린다 — 네이티브 드레이프로 몸통을
// 건너뛸 때도. 종전엔 이름을 저장해도 지도에 안 보였다(2026-09-14, 주타격축선 검증 중 발견).
function drawName(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, color: string) {
  if (!shape.label?.text) return
  const pts = shape.points.map(project)
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); total += d }
  let at = pts[0], acc = 0
  for (let i = 0; i < seg.length; i++) {
    if (acc + seg[i] >= total / 2) {
      const t = seg[i] ? (total / 2 - acc) / seg[i] : 0
      at = { x: pts[i].x + t * (pts[i + 1].x - pts[i].x), y: pts[i].y + t * (pts[i + 1].y - pts[i].y) }
      break
    }
    acc += seg[i]
  }
  drawLabel(ctx, at, { ...shape.label, color: shape.label.color ?? color, offset: [0, 0] })
}
