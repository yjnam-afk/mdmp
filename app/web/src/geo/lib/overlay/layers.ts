// Plan-layer helpers shared by the overlay editor and the player views.
// A PlanLayer groups shapes (by ShapeBase.layer === layer.id) so they can be
// toggled / dimmed together. Rendering goes through two backends:
//   - canvas (render.ts)        → dim via per-group ctx.globalAlpha (visibleGroups)
//   - MapLibre native (nativeLayer.ts) → dim by baking opacity into style (nativeVisibleShapes)
import type { OverlayShape, PlanLayer } from './types'
import { CLR } from '../theme'

export const DEFAULT_LAYER_ID = 'layer_default'

export const LAYER_BLUE: string = CLR.LAYER_BLUE
export const LAYER_PAL: string[] = [CLR.LAYER_RED, CLR.LAYER_YELLOW, CLR.LAYER_GREEN, CLR.LAYER_PURPLE, CLR.LAYER_PINK]

export function nextLayerColor(layers: PlanLayer[]): string {
  const n = layers.filter(l => l.id !== DEFAULT_LAYER_ID).length
  return LAYER_PAL[n % LAYER_PAL.length]
}

export function withLayerColors(layers: PlanLayer[]): PlanLayer[] {
  let n = 0
  return layers.map(l => {
    if (l.id === DEFAULT_LAYER_ID) return l.color ? l : { ...l, color: LAYER_BLUE }
    const c = LAYER_PAL[n % LAYER_PAL.length]
    n++
    return l.color ? l : { ...l, color: c }
  })
}

export function layerColor(layers: PlanLayer[], id: string | undefined): string {
  return layers.find(l => l.id === (id ?? DEFAULT_LAYER_ID))?.color ?? LAYER_BLUE
}

export function makeDefaultLayer(): PlanLayer {
  return { id: DEFAULT_LAYER_ID, name: '기본', visible: true, opacity: 1, color: LAYER_BLUE }
}

// Guarantee a non-empty layer set and that every shape points at an existing
// layer. Shapes with a missing/unknown layer are reassigned to the fallback
// (the default layer when present, else the first layer). Pure — returns copies.
export function reconcileLayers(
  shapes: OverlayShape[],
  layers?: PlanLayer[],
): { shapes: OverlayShape[]; layers: PlanLayer[]; activeLayerId: string } {
  const outLayers = withLayerColors(layers && layers.length ? layers : [makeDefaultLayer()])
  const ids = new Set(outLayers.map(l => l.id))
  const fallbackId = ids.has(DEFAULT_LAYER_ID) ? DEFAULT_LAYER_ID : outLayers[0].id
  const outShapes = shapes.map(s =>
    s.layer && ids.has(s.layer) ? s : ({ ...s, layer: fallbackId } as OverlayShape),
  )
  return { shapes: outShapes, layers: outLayers, activeLayerId: fallbackId }
}

// Merge per-session visibility/opacity overrides onto the saved layers. Used by
// the player views, where the saved layer state is the initial value but the
// viewer can toggle/dim plans without mutating the overlay.
export function applyLayerState(
  layers: PlanLayer[],
  vis?: Record<string, boolean>,
  opacity?: Record<string, number>,
): PlanLayer[] {
  return layers.map(l => ({
    ...l,
    visible: vis?.[l.id] ?? l.visible,
    opacity: opacity?.[l.id] ?? l.opacity,
  }))
}

// Canvas rendering: batches (in layer order) with the opacity to apply via
// ctx.globalAlpha. A layer is split further wherever the per-shape opacity
// (그룹 불투명도, style.opacity) changes — split into *consecutive runs* so the
// draw order inside a layer stays exactly as saved (겹치는 도형의 위아래가 바뀌면 안 된다).
export function visibleGroups(
  shapes: OverlayShape[],
  layers: PlanLayer[],
): { opacity: number; shapes: OverlayShape[] }[] {
  const out: { opacity: number; shapes: OverlayShape[] }[] = []
  for (const l of layers) {
    if (!l.visible) continue
    const group = shapes.filter(s => !s.hidden && (s.layer ?? DEFAULT_LAYER_ID) === l.id)
    let run: { opacity: number; shapes: OverlayShape[] } | null = null
    for (const s of group) {
      const opacity = l.opacity * (s.style?.opacity ?? 1)
      if (!run || run.opacity !== opacity) {
        run = { opacity, shapes: [s] }
        out.push(run)
      } else {
        run.shapes.push(s)
      }
    }
  }
  return out
}

// MapLibre-native rendering: drop shapes on hidden layers. Layer OPACITY is no
// longer baked into geometry — it is applied via paint expressions at draw time
// (see nativeLayer.applyLayerOpacity), so changing a layer's opacity is a cheap
// setPaintProperty instead of a full FeatureCollection rebuild. Shapes on an
// unknown layer are kept. Returns a subset of the original shape refs (no clone).
export function nativeVisibleShapes(
  shapes: OverlayShape[],
  layers: PlanLayer[],
): OverlayShape[] {
  const byId = new Map(layers.map(l => [l.id, l]))
  return shapes.filter(s => {
    if (s.hidden) return false
    const l = byId.get(s.layer ?? DEFAULT_LAYER_ID)
    return !(l && !l.visible)
  })
}
