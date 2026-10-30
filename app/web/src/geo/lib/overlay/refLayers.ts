// MDMP — reference layers in the editor DOCUMENT (AURON 레이어 패널 parity).
//
// Drawings that are only shown (other 도/서식 · scenario 적 배치 · 교관 주석 · read-only answers) are loaded into the
// editor store as their own plan layers so the 레이어 panel lists them (eye toggles, selection, 세부 속성 read-only).
// They are marked by a reserved id prefix: layer id `ref~<source>`, shape id `ref~<source>~<original id>`, all shapes
// `locked: true`. The store refuses to edit / delete / move them and never makes a reference layer the working
// layer (store/overlayEditor.ts), and every path that leaves the editor (save · onChange · getValue · autosave)
// goes through stripRefs — reference layers are never saved.
import type { OverlayShape, PlanLayer } from './types'
import { DEFAULT_LAYER_ID, makeDefaultLayer } from './layers'

export const REF_PREFIX = 'ref~'

export const isRefId = (id?: string | null): boolean => typeof id === 'string' && id.startsWith(REF_PREFIX)
/** A reference (view-only) shape: its id or its layer carries the reserved prefix. */
export const isRefShape = (s: Pick<OverlayShape, 'id' | 'layer'>): boolean => isRefId(s.id) || isRefId(s.layer)
export const isRefLayer = (l: Pick<PlanLayer, 'id'>): boolean => isRefId(l.id)

/** The document without reference layers / shapes (what may be saved or reported to the host). */
export function stripRefs<T extends { shapes: OverlayShape[]; layers?: PlanLayer[] }>(doc: T): T {
  const hasRef = doc.shapes.some(isRefShape) || !!doc.layers?.some(isRefLayer)
  if (!hasRef) return doc
  return {
    ...doc,
    shapes: doc.shapes.filter((s) => !isRefShape(s)),
    ...(doc.layers ? { layers: doc.layers.filter((l) => !isRefLayer(l)) } : {}),
  }
}

/** One shown drawing — becomes one locked plan layer. */
export interface RefSource {
  /** Stable identity (e.g. 'scenario', 'friendly:1:v3', 'ann') — keeps the layer's eye state across re-renders. */
  key: string
  /** Layer name in the 레이어 panel. */
  label: string
  shapes: OverlayShape[]
  /** The source's own plan layers (their visibility / opacity is folded in; shapes of hidden layers are left out). */
  layers?: PlanLayer[]
  /** Layer opacity (0..1). */
  opacity?: number
  /** Layer swatch colour. */
  color?: string
  /** MDMP: the layer starts hidden (eye off) — the eye state is kept after that. */
  hidden?: boolean
}

export interface RefDoc { shapes: OverlayShape[]; layers: PlanLayer[] }

const clean = (k: string) => k.replace(/~/g, '-').replace(/\s+/g, '_') || 'src'

/** Reference sources → locked layers + shapes with prefixed ids (groups and unit links remapped). */
export function buildRefDoc(sources: RefSource[]): RefDoc {
  const layers: PlanLayer[] = []
  const shapes: OverlayShape[] = []
  const used = new Set<string>()
  sources.forEach((src, i) => {
    if (!src || !Array.isArray(src.shapes) || !src.shapes.length) return
    let lid = REF_PREFIX + clean(src.key || String(i))
    while (used.has(lid)) lid += '_' + i
    used.add(lid)
    layers.push({ id: lid, name: src.label, visible: !src.hidden, opacity: src.opacity ?? 1, ...(src.color ? { color: src.color } : {}) })
    const srcLayers = new Map((src.layers ?? []).map((l) => [l.id, l]))
    const kept = src.shapes.filter((sh) => {
      if (!sh || !sh.id) return false
      const l = srcLayers.get(sh.layer ?? DEFAULT_LAYER_ID)
      return !(l && !l.visible)
    })
    const idMap = new Map(kept.map((sh) => [sh.id, `${lid}~${sh.id}`]))
    for (const sh of kept) {
      const lo = srcLayers.get(sh.layer ?? DEFAULT_LAYER_ID)?.opacity ?? 1
      const next = { ...sh, id: idMap.get(sh.id)!, layer: lid, locked: true } as OverlayShape
      if (sh.group) next.group = `${lid}~${sh.group}`
      if (lo !== 1) next.style = { ...(sh.style ?? {}), opacity: (sh.style?.opacity ?? 1) * lo }
      if (next.type === 'unit_link') next.unit_ids = next.unit_ids.map((u) => idMap.get(u) ?? `${lid}~${u}`)
      shapes.push(next)
    }
  })
  return { shapes, layers }
}

const sig = (ids: string[]) => ids.join('\u0001')

/** Whether the store's reference part differs from `doc` (layer ids / shape ids), or (viewOnly) an empty default layer is left. */
export function refsOutOfSync(st: { shapes: OverlayShape[]; layers: PlanLayer[] }, doc: RefDoc, viewOnly: boolean): boolean {
  if (sig(st.layers.filter(isRefLayer).map((l) => l.id)) !== sig(doc.layers.map((l) => l.id))) return true
  if (sig(st.shapes.filter(isRefShape).map((s) => s.id)) !== sig(doc.shapes.map((s) => s.id))) return true
  if (viewOnly && doc.layers.length && st.layers.some((l) => !isRefLayer(l) && !st.shapes.some((s) => !isRefShape(s) && (s.layer ?? DEFAULT_LAYER_ID) === l.id))) return true
  if (viewOnly && !doc.layers.length && !st.layers.length) return true
  return false
}

/**
 * Put `doc` into the store state: reference layers first (bottom of the draw order), then the editable ones.
 * The eye state (layer visible / opacity, shape hidden) of references that stay is kept. viewOnly drops editable
 * layers that hold nothing (the empty 「기본」 of a read-only map) — no working layer then.
 */
export function syncRefs(
  st: { shapes: OverlayShape[]; layers: PlanLayer[]; activeLayerId: string; selectedId: string | null; selectedIds: string[] },
  doc: RefDoc,
  viewOnly: boolean,
): { shapes: OverlayShape[]; layers: PlanLayer[]; activeLayerId: string; selectedId: string | null; selectedIds: string[] } {
  const prevL = new Map(st.layers.filter(isRefLayer).map((l) => [l.id, l]))
  const prevS = new Map(st.shapes.filter(isRefShape).map((s) => [s.id, s]))
  const refLayers = doc.layers.map((l) => { const p = prevL.get(l.id); return p ? { ...l, visible: p.visible, opacity: p.opacity } : l })
  const refShapes = doc.shapes.map((s) => { const p = prevS.get(s.id); return p && !!p.hidden !== !!s.hidden ? ({ ...s, hidden: p.hidden } as OverlayShape) : s })
  const ownShapes = st.shapes.filter((s) => !isRefShape(s))
  let ownLayers = st.layers.filter((l) => !isRefLayer(l))
  if (viewOnly && refLayers.length) ownLayers = ownLayers.filter((l) => ownShapes.some((s) => (s.layer ?? DEFAULT_LAYER_ID) === l.id))
  if (!ownLayers.length && !refLayers.length) ownLayers = [makeDefaultLayer()]
  const activeLayerId = ownLayers.some((l) => l.id === st.activeLayerId) ? st.activeLayerId : (ownLayers[0]?.id ?? '')
  // a reference that went away (page toggle) leaves the selection — and does not come back selected later
  const alive = new Set(refShapes.map((s) => s.id))
  const keep = (id: string) => !isRefId(id) || alive.has(id)
  const selectedIds = st.selectedIds.filter(keep)
  const selectedId = st.selectedId && keep(st.selectedId) ? st.selectedId : (selectedIds[selectedIds.length - 1] ?? null)
  return { shapes: [...refShapes, ...ownShapes], layers: [...refLayers, ...ownLayers], activeLayerId, selectedId, selectedIds }
}

/** The layer new shapes go to: the active one when it is editable, else the first editable layer (null = none). */
export function editableLayerId(st: { layers: PlanLayer[]; activeLayerId: string }): string | null {
  const a = st.layers.find((l) => l.id === st.activeLayerId)
  if (a && !isRefLayer(a)) return a.id
  return st.layers.find((l) => !isRefLayer(l))?.id ?? null
}
