// MapLibre-native overlay layers — drape line/polygon/arrow/circle on 3D
// terrain. Canvas polylines connect screen-projected vertices with straight
// pixel lines, so under `setTerrain` + pitch they sit on the screen plane
// instead of following the DEM. Native fill/line layers drape automatically.
//
// Out of scope (still canvas-rendered): label, decorated_line motifs, point
// presets, polygon presets (nfa etc.), preset decorations (labels/glyphs).
import type maplibregl from 'maplibre-gl'
import type { OverlayJSON, OverlayShape, LonLat, PresetId, PlanLayer } from './types'
import { catmullRom } from './smooth'
import { DEFAULT_LAYER_ID } from './layers'
import { headSizeM as infilHeadSizeM } from './presets/infil'

export const SOURCE_ID = 'overlay-native'
export const FILL_LAYER_ID = 'overlay-native-fill'
export const LINE_OUTLINE_LAYER_ID = 'overlay-native-line-outline'
export const LINE_SOLID_LAYER_ID = 'overlay-native-line'
export const LINE_DASHED_LAYER_ID = 'overlay-native-line-dashed'
export const EXTRUSION_LAYER_ID = 'overlay-native-extrusion'

// px added on each side of the stroke when an outline casing is enabled
const OUTLINE_PAD = 2

// Set true to enable fill-extrusion (3D walls above terrain) for polygon
// presets and axis_arrow. When false, polygons drape flat on terrain only.
const ENABLE_EXTRUSION = false
const EXTRUSION_HEIGHT_M = 800

const DEFAULT_STROKE = '#dc2626'
const DEFAULT_STROKE_WIDTH = 2
const EMPTY_FC: GeoJSON.FeatureCollection = Object.freeze({
  type: 'FeatureCollection' as const,
  features: Object.freeze([]) as GeoJSON.Feature[],
})

// Line/arrow/area presets whose geometry drapes natively; decorations stay
// canvas. nai/tai are center+edge regular polygons (see regularPolygonRing).
const NATIVE_PRESETS: ReadonlySet<PresetId> = new Set(['pl', 'feba', 'route', 'bp', 'aoa', 'avoap', 'main_attack', 'nai', 'tai', 'infil'])

export function isNativeShape(shape: OverlayShape): boolean {
  return shape.type === 'line'
      || shape.type === 'polygon'
      || shape.type === 'arrow'
      || shape.type === 'circle'
      // Only the boundary's separating polyline drapes natively; its echelon
      // glyph + side labels stay canvas-drawn (see drawBoundary).
      || shape.type === 'boundary'
      // Outline-only band ring, generated in lon/lat (see axisArrowRing).
      || shape.type === 'axis_arrow'
      // Only the thin axis polyline drapes; cap + echelon stay canvas-drawn.
      || shape.type === 'attack_axis'
      // Line/arrow presets: geometry drapes, decorations (labels/glyphs) canvas.
      || (shape.type === 'preset' && NATIVE_PRESETS.has(shape.preset_id))
}

export function ensureLayers(map: maplibregl.Map): void {
  // isStyleLoaded() 는 타일이 흐르는 동안에도 false 라 게이트로 쓰면 등록이 영영 밀린다
  // (실측 2026-09-01: 스타일이 수십 초 바쁘면 도형 레이어 전체 미표시). addLayer 는 스타일
  // 루트만 로드되면 되므로 시도하고, 루트 로드 전이면 던진 예외를 삼킨다 — setData 의
  // styledata 재시도가 다시 부른다.
  try {
    ensureLayersInner(map)
  } catch { /* 'Style is not done loading' — 재시도 대상 */ }
}

function ensureLayersInner(map: maplibregl.Map): void {
  if (!map.getSource(SOURCE_ID)) {
    // tolerance: Douglas-Peucker simplification at tile time (pixels). 0.375
    // is the MapLibre default; raising it drops near-collinear vertices, which
    // cuts the per-frame DEM-sampling cost of terrain drape proportionally.
    // Value chosen empirically (~3x faster in 3D with no visible change).
    map.addSource(SOURCE_ID, { type: 'geojson', data: EMPTY_FC, tolerance: 1.5 })
  }
  if (!map.getLayer(FILL_LAYER_ID)) {
    map.addLayer({
      id: FILL_LAYER_ID,
      type: 'fill',
      source: SOURCE_ID,
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {
        'fill-color': ['coalesce', ['get', 'fill'], '#000000'] as maplibregl.ExpressionSpecification,
        'fill-opacity': ['coalesce', ['get', 'fill_opacity'], 0] as maplibregl.ExpressionSpecification,
      },
    })
  }
  // Casing layer: a wider solid line beneath the stroke, drawn only for
  // features carrying an `outline` colour. Added before the stroke layers so
  // it sits underneath.
  if (!map.getLayer(LINE_OUTLINE_LAYER_ID)) {
    map.addLayer({
      id: LINE_OUTLINE_LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      filter: ['all', ['==', ['geometry-type'], 'LineString'], ['has', 'outline']],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'outline'] as maplibregl.ExpressionSpecification,
        'line-width': ['+', ['coalesce', ['get', 'stroke_width'], DEFAULT_STROKE_WIDTH], OUTLINE_PAD * 2] as maplibregl.ExpressionSpecification,
        'line-opacity': ['coalesce', ['get', 'line_opacity'], 1] as maplibregl.ExpressionSpecification,
      },
    })
  }
  // line-dasharray cannot be a data-driven expression in MapLibre, so we split
  // solid vs dashed into two layers — the GeoJSON property `dashed` selects.
  if (!map.getLayer(LINE_SOLID_LAYER_ID)) {
    map.addLayer({
      id: LINE_SOLID_LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      filter: ['all', ['!=', ['get', 'role'], 'arrowhead-fill'], ['!=', ['get', 'dashed'], true]],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'stroke'], DEFAULT_STROKE] as maplibregl.ExpressionSpecification,
        'line-width': ['coalesce', ['get', 'stroke_width'], DEFAULT_STROKE_WIDTH] as maplibregl.ExpressionSpecification,
        'line-opacity': ['coalesce', ['get', 'line_opacity'], 1] as maplibregl.ExpressionSpecification,
      },
    })
  }
  if (!map.getLayer(LINE_DASHED_LAYER_ID)) {
    map.addLayer({
      id: LINE_DASHED_LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      filter: ['all', ['!=', ['get', 'role'], 'arrowhead-fill'], ['==', ['get', 'dashed'], true]],
      layout: { 'line-join': 'round', 'line-cap': 'butt' },
      paint: {
        'line-color': ['coalesce', ['get', 'stroke'], DEFAULT_STROKE] as maplibregl.ExpressionSpecification,
        'line-width': ['coalesce', ['get', 'stroke_width'], DEFAULT_STROKE_WIDTH] as maplibregl.ExpressionSpecification,
        'line-opacity': ['coalesce', ['get', 'line_opacity'], 1] as maplibregl.ExpressionSpecification,
        'line-dasharray': [3, 2],
      },
    })
  }
  // 3D fill-extrusion for polygon presets carrying extrusion_height.
  // Renders walls above terrain; the flat fill layer still provides the
  // terrain-draped floor so both layers coexist naturally.
  // Gated by ENABLE_EXTRUSION — flip to true to re-enable.
  if (ENABLE_EXTRUSION && !map.getLayer(EXTRUSION_LAYER_ID)) {
    map.addLayer({
      id: EXTRUSION_LAYER_ID,
      type: 'fill-extrusion',
      source: SOURCE_ID,
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['has', 'extrusion_height']],
      paint: {
        'fill-extrusion-color': ['coalesce', ['get', 'fill'], '#000000'] as maplibregl.ExpressionSpecification,
        'fill-extrusion-height': ['get', 'extrusion_height'] as maplibregl.ExpressionSpecification,
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.4,
      },
    })
  }
}

// Per-map pending payload — "latest wins" so rapid drag updates don't queue
// stale positions that fire after mouseUp overwrites them.
const _pending = new WeakMap<maplibregl.Map, { overlay: OverlayJSON | null; layers?: PlanLayer[] }>()

// Plan-layer opacity as a data-driven factor: match a feature's `layer` prop to
// its PlanLayer opacity, defaulting to 1 for unknown/absent layers (mirrors the
// old nativeVisibleShapes' `op = l ? l.opacity : 1`). Returns the number 1 when
// nothing is dimmed so the callers can skip the multiply entirely.
function layerOpacityFactor(layers: PlanLayer[]): number | maplibregl.ExpressionSpecification {
  if (!layers.some(l => l.opacity < 1)) return 1
  const cases: (string | number)[] = []
  for (const l of layers) cases.push(l.id, l.opacity)
  return ['match', ['get', 'layer'], ...cases, 1] as unknown as maplibregl.ExpressionSpecification
}

// Apply plan-layer opacity to the native draped layers via paint expressions —
// a cheap setPaintProperty, no geometry rebuild. Each feature's per-shape opacity
// is multiplied by its layer's factor, matching the canvas globalAlpha dimming
// (see layers.visibleGroups). Idempotent; call after ensureLayers/setData and on
// any layer-opacity change. Hidden layers are handled by dropping their shapes in
// nativeVisibleShapes, not here.
export function applyLayerOpacity(map: maplibregl.Map, layers: PlanLayer[]): void {
  if (!map.getLayer(FILL_LAYER_ID)) return
  const f = layerOpacityFactor(layers)
  const lineBase: maplibregl.ExpressionSpecification = ['coalesce', ['get', 'line_opacity'], 1] as maplibregl.ExpressionSpecification
  const fillBase: maplibregl.ExpressionSpecification = ['coalesce', ['get', 'fill_opacity'], 0] as maplibregl.ExpressionSpecification
  const lineOp = f === 1 ? lineBase : (['*', lineBase, f] as unknown as maplibregl.ExpressionSpecification)
  const fillOp = f === 1 ? fillBase : (['*', fillBase, f] as unknown as maplibregl.ExpressionSpecification)
  map.setPaintProperty(FILL_LAYER_ID, 'fill-opacity', fillOp)
  map.setPaintProperty(LINE_SOLID_LAYER_ID, 'line-opacity', lineOp)
  map.setPaintProperty(LINE_DASHED_LAYER_ID, 'line-opacity', lineOp)
  if (map.getLayer(LINE_OUTLINE_LAYER_ID)) map.setPaintProperty(LINE_OUTLINE_LAYER_ID, 'line-opacity', lineOp)
}

// `layers`, when given, drives per-layer opacity via applyLayerOpacity (paint
// only). Geometry is unaffected by opacity, so an opacity-only change should call
// applyLayerOpacity directly and skip this full rebuild.
//
// The returned promise settles once the **worker** has accepted the new data —
// i.e. once any tile reload MapLibre schedules from here on will be built from the
// new geometry. Callers that just push data can ignore it; the drag handoff awaits
// it before releasing setDragExclude (see the note there).
export async function setData(map: maplibregl.Map, overlay: OverlayJSON | null, layers?: PlanLayer[]): Promise<void> {
  ensureLayers(map)
  if (!map.getSource(SOURCE_ID)) {
    // 스타일 루트 로드 전 — 'idle' 만 기다리면 타일·애니메이션이 흐르는 동안 영영 안 와
    // 도형 레이어가 통째로 안 떴다(실측 2026-09-01). 'styledata'(스타일 상태 변화마다)와
    // 'idle' 양쪽에 걸고, 등록이 되는 즉시 해제 후 최신 pending 을 반영한다.
    const alreadyQueued = _pending.has(map)
    _pending.set(map, { overlay, layers })
    if (!alreadyQueued) {
      const retry = () => {
        ensureLayers(map)
        if (!map.getSource(SOURCE_ID)) return
        map.off('styledata', retry)
        map.off('idle', retry)
        const latest = _pending.get(map)
        _pending.delete(map)
        if (latest) setData(map, latest.overlay, latest.layers)
      }
      map.on('styledata', retry)
      map.on('idle', retry)
    }
    // Deferred — nothing to await. Dragging a shape before the style loads is not
    // reachable (shapes only render once the style is up), so no caller waits here.
    return
  }
  _pending.delete(map)
  const src = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined
  if (!src) return
  let applied: Promise<void>
  if (!overlay || !overlay.shapes) {
    applied = src.setData(EMPTY_FC, true)
  } else {
    const features: GeoJSON.Feature[] = []
    for (const shape of overlay.shapes) {
      if (!isNativeShape(shape)) continue
      features.push(...shapeToFeatures(shape))
    }
    applied = src.setData({ type: 'FeatureCollection', features }, true)
  }
  if (layers) applyLayerOpacity(map, layers)
  await applied
}

// Hide/restore a shape in all native layers — used during drag so the old GeoJSON
// position never shows as a ghost.
//
// NOT synchronous, despite looking like a GPU-side toggle: MapLibre applies `filter`
// when a tile is *parsed*, not when it is drawn, so setFilter marks the source
// 'reload' (Style._updateLayer) and every visible tile is re-parsed in the worker.
// Restoring the filter therefore takes a worker round-trip, and it rebuilds from
// whatever geometry the worker currently holds — release it before the post-drag
// setData has landed and the shape snaps back to its pre-drag position for the
// length of that round-trip (measured 417ms). Callers must await setData first.
// shapeIds: one or more shapes to hide during a drag (부대 그룹화 = whole group), or
// null/[] to restore. A group move excludes every dragged member so none flashes at
// its pre-drag native position while the canvas draws them at the live position.
export function setDragExclude(map: maplibregl.Map, shapeIds: string[] | null): void {
  if (!map.getLayer(FILL_LAYER_ID)) return
  const ids = shapeIds && shapeIds.length ? shapeIds : null
  const outlineBase: maplibregl.FilterSpecification = ['all', ['==', ['geometry-type'], 'LineString'], ['has', 'outline']]
  if (ids === null) {
    map.setFilter(FILL_LAYER_ID, ['==', ['geometry-type'], 'Polygon'])
    map.setFilter(LINE_OUTLINE_LAYER_ID, outlineBase)
    map.setFilter(LINE_SOLID_LAYER_ID, ['all', ['!=', ['get', 'role'], 'arrowhead-fill'], ['!=', ['get', 'dashed'], true]])
    map.setFilter(LINE_DASHED_LAYER_ID, ['all', ['!=', ['get', 'role'], 'arrowhead-fill'], ['==', ['get', 'dashed'], true]])
    if (ENABLE_EXTRUSION && map.getLayer(EXTRUSION_LAYER_ID)) {
      map.setFilter(EXTRUSION_LAYER_ID, ['all', ['==', ['geometry-type'], 'Polygon'], ['has', 'extrusion_height']])
    }
  } else {
    // id NOT in the dragged set — hides every member (single drag = a 1-element set).
    const excl: maplibregl.ExpressionSpecification = ['!', ['in', ['get', 'id'], ['literal', ids]]]
    map.setFilter(FILL_LAYER_ID, ['all', ['==', ['geometry-type'], 'Polygon'], excl])
    map.setFilter(LINE_OUTLINE_LAYER_ID, [...outlineBase, excl] as maplibregl.FilterSpecification)
    map.setFilter(LINE_SOLID_LAYER_ID, ['all', ['!=', ['get', 'role'], 'arrowhead-fill'], ['!=', ['get', 'dashed'], true], excl])
    map.setFilter(LINE_DASHED_LAYER_ID, ['all', ['!=', ['get', 'role'], 'arrowhead-fill'], ['==', ['get', 'dashed'], true], excl])
    if (ENABLE_EXTRUSION && map.getLayer(EXTRUSION_LAYER_ID)) {
      const extrusionBase: maplibregl.FilterSpecification = ['all', ['==', ['geometry-type'], 'Polygon'], ['has', 'extrusion_height']]
      map.setFilter(EXTRUSION_LAYER_ID, [...extrusionBase, excl] as maplibregl.FilterSpecification)
    }
  }
}

export function clearData(map: maplibregl.Map): void {
  const src = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined
  if (src) src.setData(EMPTY_FC)
}

interface NativeProps {
  id: string
  // Plan-layer id — read by the layer-opacity paint expression (applyLayerOpacity).
  layer: string
  stroke: string
  stroke_width: number
  fill: string
  fill_opacity: number
  line_opacity: number
  dashed: boolean
  role?: 'arrowhead-fill'
  outline?: string
  extrusion_height?: number
}

function baseProps(shape: OverlayShape): NativeProps {
  // 도형 불투명도(그룹 불투명도)는 선·채움 알파에 곱해 넣는다 — 캔버스 쪽에서
  // ctx.globalAlpha 로 하는 일과 같은 값이 나와야 두 렌더가 같은 그림을 그린다.
  const shapeOp = shape.style?.opacity ?? 1
  const lineOp = (shape.style?.line_opacity ?? 1) * shapeOp
  return {
    id: shape.id,
    layer: shape.layer ?? DEFAULT_LAYER_ID,
    stroke: shape.style?.stroke ?? DEFAULT_STROKE,
    stroke_width: shape.style?.stroke_width ?? DEFAULT_STROKE_WIDTH,
    fill: shape.style?.fill ?? '#000000',
    fill_opacity: shape.style?.fill ? (shape.style?.fill_opacity ?? 0.3) * shapeOp : 0,
    line_opacity: lineOp,
    dashed: !!shape.style?.stroke_dasharray,
  }
}

function shapeToFeatures(shape: OverlayShape): GeoJSON.Feature[] {
  const props = baseProps(shape)
  switch (shape.type) {
    case 'line': {
      if (shape.points.length < 2) return []
      const p = shape.style?.outline ? { ...props, outline: shape.style.outline } : props
      return [lineFeature(shape.points, p)]
    }
    case 'polygon': {
      if (shape.points.length < 3) return []
      const ring = closeRing(shape.points)
      return [polygonFeature(ring, props)]
    }
    case 'arrow': {
      if (shape.points.length < 2) return []
      return [
        lineFeature(shape.points, props),
        ...arrowhead(shape.points, props),
      ]
    }
    case 'circle': {
      if (shape.points.length < 2) return []
      // 32 segments — visually indistinguishable from 64 at typical zoom but
      // halves DEM-sampling cost under 3D drape.
      const ring = circleRing(shape.points[0], shape.points[1], 32)
      return [polygonFeature(ring, props)]
    }
    case 'boundary': {
      if (shape.points.length < 2) return []
      // Match drawBoundary's stroke default so the draped line and the
      // canvas glyph/labels share one colour. Smoothed so the draped curve
      // matches the canvas spline (see drawBoundary).
      return [lineFeature(catmullRom(shape.points), { ...props, stroke: shape.style?.stroke ?? '#1f2937' })]
    }
    case 'axis_arrow': {
      if (shape.points.length < 2) return []
      const p: NativeProps = { ...props, stroke: shape.style?.stroke ?? '#1f2937',
        ...(ENABLE_EXTRUSION ? { extrusion_height: EXTRUSION_HEIGHT_M } : {}) }
      return [polygonFeature(axisArrowRing(shape.points, shape.style?.stroke_width ?? 3), p)]
    }
    case 'attack_axis': {
      if (shape.points.length < 2) return []
      return [lineFeature(shape.points, { ...props, stroke: shape.style?.stroke ?? '#1f2937' })]
    }
    case 'preset': {
      if (shape.points.length < 2) return []
      const pid = shape.preset_id
      const stroke = shape.style?.stroke ?? '#1f2937'
      if (pid === 'bp') {
        // 전투진지는 살짝 더 둥근 곡선(tension 0.75 = 캔버스 bp.draw 의 베지어 /4 와 일치).
        return [lineFeature(catmullRom(shape.points, 20, 0.75), { ...props, stroke })]
      }
      if (pid === 'route') {
        return [lineFeature(catmullRom(shape.points), { ...props, stroke })]
      }
      if (pid === 'pl' || pid === 'feba') {
        return [lineFeature(shape.points, { ...props, stroke })]
      }
      if (pid === 'infil') {
        // 점선 폴리라인(props.dashed가 점선 레이어 선택) + 경로 비례 화살촉
        return [
          lineFeature(shape.points, { ...props, stroke }),
          ...arrowhead(shape.points, { ...props, stroke }, infilHeadSizeM(shape.points)),
        ]
      }
      if (pid === 'aoa' || pid === 'avoap' || pid === 'main_attack') {
        const halfM = shape.width_m != null ? shape.width_m / 2 : undefined
        return [polygonFeature(axisArrowRing(shape.points, shape.style?.stroke_width ?? 3, halfM), { ...props, stroke })]
      }
      if (pid === 'nai' || pid === 'tai') {
        // Center+edge regular polygon (nai 정오각형, tai 정육각형). props carries
        // the preset's green/red fill + stroke, so fill+line layers render it.
        // Draped flat over satellite terrain a faint tint washes out (esp. green
        // over forest at pitch), so floor the fill opacity — this also lifts
        // legacy shapes saved at the old 0.12 without a data migration.
        const sides = pid === 'nai' ? 5 : 6
        const p: NativeProps = { ...props, fill_opacity: Math.max(props.fill_opacity, 0.3) }
        return [polygonFeature(regularPolygonRing(shape.points[0], shape.points[1], sides), p)]
      }
      return []
    }
    default:
      return []
  }
}

// @types/geojson defines GeoJsonProperties as {[name: string]: any} | null, which
// is not directly assignable from a typed struct — double cast is unavoidable here.
// All NativeProps fields are JSON-serializable so this is safe at runtime.
function lineFeature(points: LonLat[], props: NativeProps): GeoJSON.Feature {
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: points.map(p => [p[0], p[1]]) },
    properties: props as unknown as GeoJSON.GeoJsonProperties,
  }
}

function polygonFeature(ring: [number, number][], props: NativeProps): GeoJSON.Feature {
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: props as unknown as GeoJSON.GeoJsonProperties,
  }
}

function closeRing(points: LonLat[]): [number, number][] {
  const ring = points.map(p => [p[0], p[1]] as [number, number])
  const first = ring[0], last = ring[ring.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]])
  return ring
}

// Arrowhead as a filled triangle in ground coordinates. Local-planar
// approximation (lat≈111km, lon≈111km·cos(lat)) — accurate enough for the
// scale of a single arrow at typical zoom. Size in meters scales from
// stroke_width; canvas uses screen pixels so absolute appearance differs
// across zoom levels (acceptable trade-off — see plan).
// sizeMOverride: caller-supplied head length (e.g. infil's path-proportional size).
function arrowhead(points: LonLat[], baseP: NativeProps, sizeMOverride?: number): GeoJSON.Feature[] {
  const n = points.length
  const a = points[n - 2], b = points[n - 1]
  const lat0 = (b[1] * Math.PI) / 180
  const mPerDegLat = 111_111
  const mPerDegLon = 111_111 * Math.cos(lat0)
  const sizeM = sizeMOverride ?? Math.max(40, baseP.stroke_width * 25)
  const dxM = (b[0] - a[0]) * mPerDegLon
  const dyM = (b[1] - a[1]) * mPerDegLat
  const L = Math.hypot(dxM, dyM) || 1
  const ux = dxM / L, uy = dyM / L
  const nx = -uy, ny = ux
  const wing = sizeM * 0.55
  const baseDxM = -ux * sizeM, baseDyM = -uy * sizeM
  const tip = b
  const left: LonLat = [
    b[0] + (baseDxM + nx * wing) / mPerDegLon,
    b[1] + (baseDyM + ny * wing) / mPerDegLat,
  ]
  const right: LonLat = [
    b[0] + (baseDxM - nx * wing) / mPerDegLon,
    b[1] + (baseDyM - ny * wing) / mPerDegLat,
  ]
  const headProps: NativeProps = {
    ...baseP, fill: baseP.stroke, fill_opacity: baseP.line_opacity, role: 'arrowhead-fill',
  }
  return [{
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [[
      [tip[0], tip[1]], [left[0], left[1]], [right[0], right[1]], [tip[0], tip[1]],
    ]] },
    properties: headProps as unknown as GeoJSON.GeoJsonProperties,
  }]
}

// Regular polygon ring (lon/lat) from a center + edge point — ports the canvas
// nai/tai drawers (which lay a screen-space regular polygon of radius |edge-center|
// around the projected center) to ground meters so the polygon drapes on terrain.
// Same local-planar approximation as circleRing. Orientation mirrors the canvas
// baseAngle (atan2(edge-center) - 90°) with the screen→north y-flip so the 2D
// appearance is unchanged.
export function regularPolygonRing(center: LonLat, edge: LonLat, sides: number): [number, number][] {
  const lat0 = (center[1] * Math.PI) / 180
  const mPerDegLat = 111_111
  const mPerDegLon = 111_111 * Math.cos(lat0)
  const dxM = (edge[0] - center[0]) * mPerDegLon
  const dyM = (edge[1] - center[1]) * mPerDegLat
  const rM = Math.hypot(dxM, dyM)
  const angle0 = Math.atan2(dyM, dxM) + Math.PI / 2
  const out: [number, number][] = []
  for (let i = 0; i < sides; i++) {
    const t = angle0 - (i * 2 * Math.PI) / sides
    out.push([
      center[0] + (Math.cos(t) * rM) / mPerDegLon,
      center[1] + (Math.sin(t) * rM) / mPerDegLat,
    ])
  }
  out.push(out[0])
  return out
}

function circleRing(center: LonLat, edge: LonLat, segments: number): [number, number][] {
  const lat0 = (center[1] * Math.PI) / 180
  const mPerDegLat = 111_111
  const mPerDegLon = 111_111 * Math.cos(lat0)
  const dxM = (edge[0] - center[0]) * mPerDegLon
  const dyM = (edge[1] - center[1]) * mPerDegLat
  const rM = Math.hypot(dxM, dyM)
  const out: [number, number][] = []
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2
    out.push([
      center[0] + (Math.cos(t) * rM) / mPerDegLon,
      center[1] + (Math.sin(t) * rM) / mPerDegLat,
    ])
  }
  out.push(out[0])
  return out
}

// Outline ring (lon/lat) for the broad axis-of-advance arrow. Ports
// drawAxisArrow's pixel band geometry to ground meters (same local-planar
// approximation as arrowhead/circleRing) so the polygon drapes on terrain.
// Width is meter-fixed — screen thickness changes with zoom (accepted).
// halfMOverride: user-set half width (shape.width_m / 2); absent = legacy
// stroke_width-derived width.
// 기본 밴드 반폭 상한 = 그린 길이 × 이 비율 (aoa.ts / geometry.ts arrowWidthM 와 동일).
const AXIS_WIDTH_LEN_FRAC = 0.06

export function axisArrowRing(points: LonLat[], strokeWidth: number, halfMOverride?: number): [number, number][] {
  const n = points.length
  const lon0 = points[0][0], lat0 = points[0][1]
  const mPerDegLat = 111_111
  const mPerDegLon = 111_111 * Math.cos((lat0 * Math.PI) / 180)
  const toM = (p: LonLat) => ({ x: (p[0] - lon0) * mPerDegLon, y: (p[1] - lat0) * mPerDegLat })
  const toLL = (x: number, y: number): [number, number] => [lon0 + x / mPerDegLon, lat0 + y / mPerDegLat]

  // 기본(레거시) 폭은 그린 길이에 비례 상한. width_m 지정(halfMOverride)이면 존중.
  let totalLenM = 0
  for (let i = 1; i < n; i++) { const a = toM(points[i - 1]), b = toM(points[i]); totalLenM += Math.hypot(b.x - a.x, b.y - a.y) }
  const halfM = halfMOverride ?? Math.max(4, Math.min(Math.max(40, strokeWidth * 25), totalLenM * AXIS_WIDTH_LEN_FRAC))
  const headHalfM = halfM * 2.1
  const headLenM = halfM * 3.0

  const pm = points.map(toM)
  const tip = pm[n - 1]
  // 화살촉 축 = 마지막 세그먼트가 아니라 꼬리 창(headLen×1.5) 밖 앵커 기준 — 촘촘히
  // 리샘플된 중심선(abstractCenterline 의 catmull 8분할) 끝의 미세 세그먼트로 머리가
  // 접혀 깨지는 것을 막는다(approachArrow._arrowRing 과 동일 기법). 2점 입력이면 앵커=시점.
  let k = n - 2
  while (k > 0 && Math.hypot(tip.x - pm[k].x, tip.y - pm[k].y) < headLenM * 1.5) k--
  const anchor = pm[k]
  const segLen = Math.hypot(tip.x - anchor.x, tip.y - anchor.y) || 1
  const ux = (tip.x - anchor.x) / segLen, uy = (tip.y - anchor.y) / segLen
  const baseLen = Math.min(headLenM, segLen)
  // 머리 길이가 잘리면 폭도 같은 비율로 줄여 머리 비례 유지 (canvas aoa.ts 와 동일)
  const effHeadHalfM = headHalfM * (baseLen / headLenM)
  const base = { x: tip.x - ux * baseLen, y: tip.y - uy * baseLen }
  // Band centerline = vertices up to the head anchor, plus the head base
  // (anchor 안쪽 점들은 화살촉에 흡수).
  const cl = pm.slice(0, k + 1).concat([base])

  const left: { x: number; y: number }[] = []
  const right: { x: number; y: number }[] = []
  for (let i = 0; i < cl.length; i++) {
    let dx = 0, dy = 0
    if (i > 0) { const a = cl[i].x - cl[i - 1].x, b = cl[i].y - cl[i - 1].y; const l = Math.hypot(a, b) || 1; dx += a / l; dy += b / l }
    if (i < cl.length - 1) { const a = cl[i + 1].x - cl[i].x, b = cl[i + 1].y - cl[i].y; const l = Math.hypot(a, b) || 1; dx += a / l; dy += b / l }
    const dl = Math.hypot(dx, dy) || 1
    const nx = -(dy / dl), ny = dx / dl
    left.push({ x: cl[i].x + nx * halfM, y: cl[i].y + ny * halfM })
    right.push({ x: cl[i].x - nx * halfM, y: cl[i].y - ny * halfM })
  }
  const hnx = -uy, hny = ux
  const headLeft = { x: base.x + hnx * effHeadHalfM, y: base.y + hny * effHeadHalfM }
  const headRight = { x: base.x - hnx * effHeadHalfM, y: base.y - hny * effHeadHalfM }

  const ring: [number, number][] = []
  for (let i = 0; i < left.length; i++) ring.push(toLL(left[i].x, left[i].y))
  ring.push(toLL(headLeft.x, headLeft.y))
  ring.push(toLL(tip.x, tip.y))
  ring.push(toLL(headRight.x, headRight.y))
  for (let i = right.length - 1; i >= 0; i--) ring.push(toLL(right[i].x, right[i].y))
  ring.push(ring[0])  // close the ring (polygonFeature does not auto-close)
  return ring
}
