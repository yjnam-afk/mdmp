import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { getLabelScale } from '../labels'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#1f2937', stroke_width: 2 },
    label: { text: '통제선', anchor: 'mid', color: '#1f2937', font: 'bold 11px system-ui' },
  }
}

// 통제선 — 폴리라인, 실선, 양 끝에 라벨
export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) {
  if (shape.points.length < 2) return
  const pts = shape.points.map(p => project(p))
  const color = shape.style?.stroke ?? '#1f2937'
  const n = pts.length

  ctx.save()
  if (!skipGeometry) {
    ctx.strokeStyle = color
    ctx.lineWidth = shape.style?.stroke_width ?? 2
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.stroke()
  }

  // 라벨은 지상 고정 크기(groundLabelScale): 같은 줌이면 라인 길이와 무관하게 동일
  // 크기, 줌아웃하면 함께 축소. 아주 짧은 라인에선 양끝 라벨이 겹치므로 하나만 그린다.
  if (shape.label) {
    const text = shape.label.text
    const font = shape.label.font ?? 'bold 11px system-ui'
    ctx.font = font
    ctx.fillStyle = shape.label.color ?? color
    ctx.textBaseline = 'alphabetic'
    const endGap = Math.hypot(pts[n - 1].x - pts[0].x, pts[n - 1].y - pts[0].y)
    const s = getLabelScale()
    const drawnW = ctx.measureText(text).width * s
    const showBoth = endGap > drawnW * 1.6

    // Start end
    let a0 = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x)
    if (a0 > Math.PI / 2 || a0 < -Math.PI / 2) a0 += Math.PI
    ctx.save()
    ctx.translate(pts[0].x, pts[0].y)
    ctx.rotate(a0)
    ctx.scale(s, s)
    ctx.textAlign = 'center'
    ctx.fillText(text, 0, -6)
    ctx.restore()

    // End end — only when the line is long enough that the two labels won't overlap
    if (showBoth) {
      let a1 = Math.atan2(pts[n - 1].y - pts[n - 2].y, pts[n - 1].x - pts[n - 2].x)
      if (a1 > Math.PI / 2 || a1 < -Math.PI / 2) a1 += Math.PI
      ctx.save()
      ctx.translate(pts[n - 1].x, pts[n - 1].y)
      ctx.rotate(a1)
      ctx.scale(s, s)
      ctx.textAlign = 'center'
      ctx.fillText(text, 0, -6)
      ctx.restore()
    }
  }
  ctx.restore()
}
