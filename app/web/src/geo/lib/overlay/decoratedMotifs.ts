import type { DecorMotif, ProjectFn, LonLat } from './types'

interface Pt { x: number; y: number }

function projectAll(points: LonLat[], project: ProjectFn): Pt[] {
  return points.map(p => project(p))
}

export function segLengths(pts: Pt[]): { lens: number[]; total: number } {
  const lens: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x
    const dy = pts[i].y - pts[i - 1].y
    const L = Math.hypot(dx, dy)
    lens.push(L); total += L
  }
  return { lens, total }
}

export function pointAt(pts: Pt[], lens: number[], dist: number): { x: number; y: number; nx: number; ny: number } | null {
  let remaining = dist
  for (let i = 0; i < lens.length; i++) {
    if (remaining <= lens[i] || i === lens.length - 1) {
      const t = lens[i] === 0 ? 0 : remaining / lens[i]
      const a = pts[i], b = pts[i + 1]
      const dx = b.x - a.x, dy = b.y - a.y
      const L = lens[i] || 1
      return { x: a.x + dx * t, y: a.y + dy * t, nx: -dy / L, ny: dx / L }
    }
    remaining -= lens[i]
  }
  return null
}

export function drawMotif(
  ctx: CanvasRenderingContext2D,
  points: LonLat[],
  project: ProjectFn,
  motif: DecorMotif,
  color: string,
) {
  if (points.length < 2) return
  const pts = projectAll(points, project)
  const { lens, total } = segLengths(pts)
  if (total <= 0) return

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 1.6

  if (motif === 'slash_iii' || motif === 'slash_ii' || motif === 'slash_i') {
    const count = motif === 'slash_iii' ? 3 : motif === 'slash_ii' ? 2 : 1
    const mid = total / 2
    const spacing = 7
    const len = 9
    const start = mid - (spacing * (count - 1)) / 2
    for (let i = 0; i < count; i++) {
      const p = pointAt(pts, lens, start + i * spacing)
      if (!p) continue
      ctx.beginPath()
      ctx.moveTo(p.x + p.nx * len * 0.5, p.y + p.ny * len * 0.5)
      ctx.lineTo(p.x - p.nx * len * 0.5, p.y - p.ny * len * 0.5)
      ctx.stroke()
    }
  } else if (motif === 'zigzag') {
    const step = 12
    const amp = 6
    let dist = step
    let side = 1
    ctx.beginPath()
    const p0 = pointAt(pts, lens, 0)
    if (p0) ctx.moveTo(p0.x, p0.y)
    while (dist < total) {
      const p = pointAt(pts, lens, dist)
      if (!p) break
      ctx.lineTo(p.x + p.nx * amp * side, p.y + p.ny * amp * side)
      side = -side
      dist += step
    }
    const pEnd = pointAt(pts, lens, total)
    if (pEnd) ctx.lineTo(pEnd.x, pEnd.y)
    ctx.stroke()
  } else if (motif === 'barbs') {
    const step = 14
    const len = 6
    for (let dist = step / 2; dist < total; dist += step) {
      const p = pointAt(pts, lens, dist)
      if (!p) continue
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(p.x + p.nx * len, p.y + p.ny * len)
      ctx.stroke()
    }
  } else if (motif === 'obstacle') {
    // wire obstacle — asymmetric sawtooth, teeth point LEFT of travel direction
    // draws the zigzag itself (no base line underneath)
    const step = 20
    const amp = 14
    ctx.lineWidth = 2.2
    ctx.beginPath()
    const start = pointAt(pts, lens, 0)
    if (!start) { ctx.restore(); return }
    ctx.moveTo(start.x, start.y)
    let d = 0
    while (d < total) {
      const tipDist = Math.min(d + step * 0.45, total)
      const endDist = Math.min(d + step, total)
      const tip = pointAt(pts, lens, tipDist)
      const end = pointAt(pts, lens, endDist)
      if (!tip || !end) break
      ctx.lineTo(tip.x + tip.nx * amp, tip.y + tip.ny * amp)
      ctx.lineTo(end.x, end.y)
      d += step
    }
    ctx.stroke()
  }
  ctx.restore()
}
