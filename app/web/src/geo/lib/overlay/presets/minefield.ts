import type { OverlayShape, ProjectFn, LonLat, MineType } from '../types'
import type { PresetDefaults } from './index'
import { getLabelScale } from '../labels'
import { OBSTACLE_COLOR, drawSideLabel, type Pt } from './obstacleCommon'

// 지뢰지대(2525D Minefield) — 테두리 다각형 + 가운데 지뢰 부호 셋 + 유형 글자.
// 지뢰 부호: 대전차 = 채운 원, 대인 = 채운 원 위로 V 자 두 가닥, 살포식 = 빈 원(미상 지뢰).
// 혼합은 대전차·대인·대전차. 살포식은 테두리를 점선으로 그린다.
export const MINE_TEXT: Record<MineType, string> = { at: '대전차', ap: '대인', mixed: '혼합', scatterable: '살포' }
const GLYPHS: Record<MineType, ('at' | 'ap' | 'open')[]> = {
  at: ['at', 'at', 'at'], ap: ['ap', 'ap', 'ap'], mixed: ['at', 'ap', 'at'], scatterable: ['open', 'open', 'open'],
}

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: OBSTACLE_COLOR, stroke_width: 2 },
    label: null,
    props: { mine_type: 'mixed' },
  }
}

function mineGlyph(ctx: CanvasRenderingContext2D, c: Pt, r: number, kind: 'at' | 'ap' | 'open') {
  ctx.beginPath()
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
  if (kind === 'open') ctx.stroke()
  else ctx.fill()
  if (kind === 'ap') {
    for (const a of [-Math.PI * 2 / 3, -Math.PI / 3]) {
      ctx.beginPath()
      ctx.moveTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r)
      ctx.lineTo(c.x + Math.cos(a) * r * 2.1, c.y + Math.sin(a) * r * 2.1)
      ctx.stroke()
    }
  }
}

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  const pts = shape.points.map(project)
  const n = pts.length
  const color = shape.style?.stroke ?? OBSTACLE_COLOR
  const type: MineType = (shape.type === 'preset' ? shape.props?.mine_type : undefined) ?? 'mixed'

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.lineJoin = 'round'
  ctx.setLineDash(type === 'scatterable' ? [8, 5] : [])
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.stroke()
  ctx.setLineDash([])

  // 가운데(정점 평균)에 지뢰 부호 셋 + 그 아래 유형 글자 — 지상 고정 크기(라벨과 같은 배율).
  const cx = pts.reduce((a, p) => a + p.x, 0) / n
  const cy = pts.reduce((a, p) => a + p.y, 0) / n
  const s = getLabelScale()
  const r = 5 * s
  ctx.lineWidth = 1.6 * s
  GLYPHS[type].forEach((g, i) => mineGlyph(ctx, { x: cx + (i - 1) * r * 3.2, y: cy }, r, g))
  ctx.font = `bold ${Math.round(12 * s)}px system-ui`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(MINE_TEXT[type], cx, cy + r * 1.8)
  ctx.restore()

  // 이름(예: 지뢰지대 공간지)은 도형 오른쪽 옆.
  let maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const p of pts) { maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y) }
  drawSideLabel(ctx, shape, { x: maxX, y: (minY + maxY) / 2 }, { x: 1, y: 0 }, color)
}
