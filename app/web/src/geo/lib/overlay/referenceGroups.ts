// MDMP port: draw groups for a read-only overlay (editor reference overlays, GeoMapView).
// Like layers.visibleGroups, but shapes whose plan layer is unknown still show (a reference drawing may come without
// its layer list). Runs of shapes with the same effective opacity are grouped so the caller sets globalAlpha once.
import { DEFAULT_LAYER_ID } from './layers'
import type { OverlayShape, PlanLayer } from './types'

export function referenceGroups(ref: { shapes: OverlayShape[]; layers?: PlanLayer[] }): { opacity: number; shapes: OverlayShape[] }[] {
  const byId = new Map((ref.layers ?? []).map(l => [l.id, l]))
  const out: { opacity: number; shapes: OverlayShape[] }[] = []
  for (const s of ref.shapes) {
    if (!s || s.hidden) continue
    const l = byId.get(s.layer ?? DEFAULT_LAYER_ID)
    if (l && !l.visible) continue
    const opacity = (l?.opacity ?? 1) * (s.style?.opacity ?? 1)
    const last = out[out.length - 1]
    if (last && last.opacity === opacity) last.shapes.push(s)
    else out.push({ opacity, shapes: [s] })
  }
  return out
}
