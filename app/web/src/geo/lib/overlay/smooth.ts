import type { LonLat } from './types'

// Uniform Catmull-Rom spline through the control points, sampled into a dense
// polyline. The curve passes through every control point; interior segments
// bow according to their neighbours, so 3+ points read as a hand-drawn boundary
// rather than a kinked polyline. With <3 points there is nothing to bow, so the
// input is returned unchanged (a 2-point boundary stays a straight line).
//
// Computed in raw lon/lat (planar) — over a boundary's few-km extent the
// distortion is negligible and matches the local-planar approximations used
// elsewhere in this module.
// Memoize the densified spline on the input array's identity. Shape edits replace
// the points array (the store spreads a fresh array on every update / live-drag
// patch), so reference-equality auto-invalidates: a static boundary reuses its
// spline across every repaint frame, while the dragged one recomputes (fresh
// array) as expected. WeakMap can't leak stale entries. Only the default segment
// count is cached (the sole count used by callers). The result is treated as
// read-only by all callers (project/map), so sharing the array is safe.
const _splineCache = new WeakMap<LonLat[], LonLat[]>()

// `tension` scales the tangents (0.5 = uniform Catmull-Rom, the default that all
// existing callers rely on). Larger tension bows interior segments more (rounder).
// Only the default (0.5, 20 segments) is memoized; other tensions recompute.
export function catmullRom(points: LonLat[], segments = 20, tension = 0.5): LonLat[] {
  if (points.length < 3) return points
  const useCache = segments === 20 && tension === 0.5
  if (useCache) {
    const cached = _splineCache.get(points)
    if (cached) return cached
  }
  const out: LonLat[] = [points[0]]
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? points[i + 1]
    for (let s = 1; s <= segments; s++) {
      const t = s / segments
      const t2 = t * t
      const t3 = t2 * t
      if (tension === 0.5) {
        // Exact original uniform Catmull-Rom (unchanged for boundary/route/etc).
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
        const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        out.push([x, y])
      } else {
        // Cardinal spline (Hermite) with tunable tangent scale — equals the above at 0.5.
        const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2
        const x = h00 * p1[0] + h10 * tension * (p2[0] - p0[0]) + h01 * p2[0] + h11 * tension * (p3[0] - p1[0])
        const y = h00 * p1[1] + h10 * tension * (p2[1] - p0[1]) + h01 * p2[1] + h11 * tension * (p3[1] - p1[1])
        out.push([x, y])
      }
    }
  }
  if (useCache) _splineCache.set(points, out)
  return out
}
