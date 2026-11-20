// MDMP — read-only map rendering shared by GeoMapView (live and static).
//
// · cameraFor   : the camera that shows a scenario area (bounds, or center/zoom of the editor's reference view) in a
//                 viewport of a given size — the same frame on every screen, whatever its size.
// · projector   : Web-Mercator projection of that camera (MapLibre's own math: 512 px world tiles, pitch 0), so overlays
//                 and the UTM grid can be drawn without a WebGL map (static images, no-tile mode).
// · drawOverlays: the ported AURON renderer (render.ts) for read-only overlays — every shape on the 2D canvas
//                 (native line/polygon types included, as the editor does for its reference overlays).
// · renderStaticMap: one PNG data URL — base map from ONE shared offscreen MapLibre map (serialised queue, cached per
//                 camera/size, so a page of thumbnails costs one WebGL context and one tile set), then grid + overlays.
import maplibregl from 'maplibre-gl'
import mlcontour from 'maplibre-contour'
import { buildBaseMapStyle, NO_TILE_BG } from './maplibre/baseMapStyle'
import { AREAS, DEFAULT_AREA, type AreaId } from './maplibre/areas'
import type { MdmpMapConfig } from './maplibre/mapConfig'
import { watchTiles } from './maplibre/tileHealth'
import { renderOverlay, attackAxisCapScale, symbolZoomScale } from './overlay/render'
import { referenceGroups } from './overlay/referenceGroups'
import { drawUtmGrid, RULER_MINI_PX, RULER_PX } from './utmGridCanvas'
import type { LonLat, OverlayShape, PlanLayer } from './overlay/types'

export type Bounds = [[number, number], [number, number]]
export type ViewArea = { center?: [number, number]; zoom?: number; bearing?: number; bounds?: Bounds; region?: string }
export type ViewCamera = { center: [number, number]; zoom: number; bearing: number }
/** label / color: name and swatch of the overlay's layer in the read-only editor's 레이어 panel (GeoEditorView). */
export type ViewOverlay = { shapes: OverlayShape[]; layers?: PlanLayer[]; opacity?: number; key?: string; tint?: string; label?: string; color?: string }
export type Projector = {
  project(ll: [number, number] | { lng: number; lat: number }): { x: number; y: number }
  unproject(p: [number, number] | { x: number; y: number }): { lng: number; lat: number }
  getZoom(): number
}

// The editor's typical map size — a center/zoom area (no bounds) means "what the editor showed at that zoom".
const REF_W = 760, REF_H = 560
const TILE = 512
const D2R = Math.PI / 180

const mercX = (lon: number) => (lon + 180) / 360
const mercY = (lat: number) => {
  const s = Math.min(0.9999, Math.max(-0.9999, Math.sin(lat * D2R)))
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)
}
const lonOf = (x: number) => x * 360 - 180
const latOf = (y: number) => 90 - (360 * Math.atan(Math.exp((y - 0.5) * 2 * Math.PI))) / Math.PI
const okLL = (p: unknown): p is [number, number] => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])

/** Bounds of a set of overlays' points (null when empty). */
export function shapesBounds(overlays: { shapes?: OverlayShape[] }[]): Bounds | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const o of overlays) for (const sh of o?.shapes ?? []) for (const p of (sh?.points ?? []) as LonLat[]) {
    if (!okLL(p)) continue
    if (p[0] < w) w = p[0]
    if (p[0] > e) e = p[0]
    if (p[1] < s) s = p[1]
    if (p[1] > n) n = p[1]
  }
  if (!Number.isFinite(w)) return null
  // a single point (or a line along one axis) still gets a ~1 km frame
  const m = 0.006
  if (e - w < m) { w -= m; e += m }
  if (n - s < m) { s -= m; n += m }
  return [[w, s], [e, n]]
}

function boundsOfCenter(center: [number, number], zoom: number): Bounds {
  const scale = TILE * 2 ** zoom
  const cx = mercX(center[0]), cy = mercY(center[1])
  const hx = REF_W / 2 / scale, hy = REF_H / 2 / scale
  return [[lonOf(cx - hx), latOf(cy + hy)], [lonOf(cx + hx), latOf(cy - hy)]]
}

/** The frame an area stands for (bounds → center/zoom → AURON region → null). */
export function areaBounds(area?: ViewArea | null): Bounds | null {
  if (!area) return null
  if (Array.isArray(area.bounds) && okLL(area.bounds[0]) && okLL(area.bounds[1])) return area.bounds
  if (okLL(area.center)) return boundsOfCenter(area.center, Number.isFinite(area.zoom) ? (area.zoom as number) : 12)
  if (area.region && area.region in AREAS) return AREAS[area.region as AreaId].cameraBounds
  return null
}

/** Camera that fits `area` (else the overlays, else the default AURON region) into a w×h viewport. */
export function cameraFor(area: ViewArea | null | undefined, overlays: { shapes?: OverlayShape[] }[], w: number, h: number, pad = 8): ViewCamera {
  const b = areaBounds(area) ?? shapesBounds(overlays) ?? AREAS[DEFAULT_AREA].cameraBounds
  const bearing = Number.isFinite(area?.bearing) ? (area!.bearing as number) : 0
  const x0 = mercX(b[0][0]), x1 = mercX(b[1][0]), y0 = mercY(b[1][1]), y1 = mercY(b[0][1])
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  const r = -bearing * D2R, c = Math.cos(r), s = Math.sin(r)
  let ex = 0, ey = 0
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const dx = x - cx, dy = y - cy
    ex = Math.max(ex, Math.abs(dx * c - dy * s))
    ey = Math.max(ey, Math.abs(dx * s + dy * c))
  }
  const aw = Math.max(1, w - pad * 2), ah = Math.max(1, h - pad * 2)
  const k = Math.min(aw / (2 * ex * TILE || 1), ah / (2 * ey * TILE || 1))
  const zoom = Math.max(0, Math.min(20, Math.log2(k)))
  return { center: [lonOf(cx), latOf(cy)], zoom, bearing }
}

/** Projection of a camera in a w×h (CSS px) viewport — same results as MapLibre's map.project/unproject at pitch 0. */
export function projector(cam: ViewCamera, w: number, h: number): Projector {
  const scale = TILE * 2 ** cam.zoom
  const cx = mercX(cam.center[0]) * scale, cy = mercY(cam.center[1]) * scale
  const r = -cam.bearing * D2R, c = Math.cos(r), s = Math.sin(r)
  return {
    project(ll) {
      const lon = Array.isArray(ll) ? ll[0] : ll.lng, lat = Array.isArray(ll) ? ll[1] : ll.lat
      const dx = mercX(lon) * scale - cx, dy = mercY(lat) * scale - cy
      return { x: w / 2 + dx * c - dy * s, y: h / 2 + dx * s + dy * c }
    },
    unproject(p) {
      const x = Array.isArray(p) ? p[0] : p.x, y = Array.isArray(p) ? p[1] : p.y
      const sx = x - w / 2, sy = y - h / 2
      const dx = sx * c + sy * s, dy = -sx * s + sy * c
      return { lng: lonOf((cx + dx) / scale), lat: latOf((cy + dy) / scale) }
    },
    getZoom: () => cam.zoom,
  }
}

export const tintShape = (sh: OverlayShape, color: string): OverlayShape => ({
  ...sh,
  style: { ...(sh.style ?? {}), stroke: color, ...(sh.style?.fill ? { fill: color } : {}) },
  ...((sh as { label?: { text: string } | null }).label ? { label: { ...(sh as { label: object }).label, color } } : {}),
}) as OverlayShape

/** Draw read-only overlays (bottom first). `sizeK` shrinks symbols/caps on small thumbnails. */
export function drawOverlays(ctx: CanvasRenderingContext2D, overlays: ViewOverlay[], project: (ll: LonLat) => { x: number; y: number }, zoom: number, sizeK = 1) {
  const capScale = attackAxisCapScale(zoom) * sizeK
  const symbolScale = symbolZoomScale(zoom) * sizeK
  for (const ov of overlays) {
    if (!ov?.shapes?.length) continue
    const shapes = ov.tint ? ov.shapes.map((sh) => tintShape(sh, ov.tint!)) : ov.shapes
    for (const g of referenceGroups({ shapes, layers: ov.layers })) {
      ctx.save()
      ctx.globalAlpha = g.opacity * (ov.opacity ?? 1)
      try {
        renderOverlay(ctx, { overlay_id: ov.key ?? 'view', shapes: g.shapes }, project, { skipNativeTypes: false, capScale, symbolScale, anchors: shapes })
      } catch (e) {
        // one malformed shape must not blank the whole map
        console.warn('GeoMapView: shape render failed', e)
      }
      ctx.restore()
    }
  }
}

/** Symbol/cap shrink factor for small maps (thumbnails). */
export const sizeFactor = (w: number, h: number) => Math.min(1, Math.max(0.3, Math.min(w, h) / 320))

/** Grid + overlays over an already painted base (live canvas or static composite). */
export function drawScene(ctx: CanvasRenderingContext2D, P: Projector, w: number, h: number, overlays: ViewOverlay[], grid: boolean, mini = true) {
  if (grid) {
    try { drawUtmGrid(ctx, P as unknown as maplibregl.Map, w, h, mini) } catch { /* grid is decoration */ }
    const rul = mini ? RULER_MINI_PX : RULER_PX
    ctx.save()
    ctx.beginPath(); ctx.rect(rul, rul, Math.max(0, w - rul * 2), Math.max(0, h - rul * 2)); ctx.clip()
  }
  drawOverlays(ctx, overlays, (ll) => P.project(ll), P.getZoom(), sizeFactor(w, h))
  if (grid) ctx.restore()
}

// ── shared offscreen base-map renderer ───────────────────────────────────────

type Shared = { map: maplibregl.Map; el: HTMLDivElement; cfgKey: string; loaded: Promise<void> }
let shared: Shared | null = null
let queue: Promise<unknown> = Promise.resolve()
const baseCache = new Map<string, HTMLCanvasElement>()
const BASE_CACHE_MAX = 16
const IDLE_MS = 4000

const cfgKeyOf = (cfg: MdmpMapConfig) => [cfg.osmTileUrl, cfg.demTileUrl, cfg.glyphsUrl, cfg.contour === false ? 0 : 1].join('|')

function sharedMap(cfg: MdmpMapConfig): Shared {
  const key = cfgKeyOf(cfg)
  if (shared && shared.cfgKey === key) return shared
  if (shared) { try { shared.map.remove() } catch { /* already gone */ } shared.el.remove(); shared = null }
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'position:fixed;left:-12000px;top:0;width:320px;height:240px;opacity:0;pointer-events:none;'
  document.body.appendChild(el)
  let map: maplibregl.Map
  try {
    const absDem = cfg.demTileUrl.startsWith('/') ? location.origin + cfg.demTileUrl : cfg.demTileUrl
    const dem = new mlcontour.DemSource({ url: absDem, encoding: 'terrarium', maxzoom: 15, worker: true })
    dem.setupMaplibre(maplibregl)
    map = new maplibregl.Map({
      container: el, style: buildBaseMapStyle(cfg, dem), interactive: false, attributionControl: false,
      fadeDuration: 0, center: AREAS[DEFAULT_AREA].cameraBounds[0], zoom: 10,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    })
  } catch (e) {
    el.remove()   // no WebGL — callers fall back to the plain background
    throw e
  }
  const loaded = new Promise<void>((res) => {
    const t = setTimeout(res, IDLE_MS)
    map.once('load', () => {
      clearTimeout(t)
      if (cfg.contour === false) for (const id of ['contour-lines', 'contour-labels']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
      res()
    })
  })
  map.on('error', () => { /* tile errors (502/404) are expected on a closed network — 실패가 이어지면 tileHealth 가 안내 (Q-13) */ })
  watchTiles(map)
  shared = { map, el, cfgKey: key, loaded }
  return shared
}

function waitIdle(map: maplibregl.Map, ms: number) {
  return new Promise<void>((res) => {
    let done = false
    const fin = () => { if (done) return; done = true; clearTimeout(t); map.off('idle', fin); res() }
    const t = setTimeout(fin, ms)
    map.on('idle', fin)
    map.triggerRepaint()
  })
}

/** Base map (tiles only) for a camera — null in no-tile mode or when the map cannot be drawn. Serialised + cached. */
function baseImage(cfg: MdmpMapConfig, cam: ViewCamera, w: number, h: number, dpr: number): Promise<HTMLCanvasElement | null> {
  if (cfg.noTiles) return Promise.resolve(null)
  const key = JSON.stringify([cfgKeyOf(cfg), cam.center.map((v) => v.toFixed(6)), cam.zoom.toFixed(4), cam.bearing, w, h, dpr])
  const hit = baseCache.get(key)
  if (hit) { baseCache.delete(key); baseCache.set(key, hit); return Promise.resolve(hit) }
  const job = queue.then(async () => {
    const again = baseCache.get(key)
    if (again) return again
    const sh = sharedMap(cfg)
    await sh.loaded
    sh.el.style.width = w + 'px'; sh.el.style.height = h + 'px'
    try { sh.map.setPixelRatio(dpr) } catch { /* older maplibre: devicePixelRatio */ }
    sh.map.resize()
    sh.map.jumpTo({ center: cam.center, zoom: cam.zoom, bearing: cam.bearing, pitch: 0 })
    await waitIdle(sh.map, IDLE_MS)
    const out = document.createElement('canvas')
    out.width = Math.round(w * dpr); out.height = Math.round(h * dpr)
    out.getContext('2d')!.drawImage(sh.map.getCanvas(), 0, 0, out.width, out.height)
    baseCache.set(key, out)
    while (baseCache.size > BASE_CACHE_MAX) baseCache.delete(baseCache.keys().next().value as string)
    return out
  }).catch(() => null)
  queue = job
  return job
}

const imageCache = new Map<string, string>()
const IMAGE_CACHE_MAX = 120

// images: pictures laid on the map by their 4 corners [lng, lat] (왼위 · 오른위 · 오른아래 · 왼아래 — MDMP 별지 그림 지도 맞춤)
export type StaticMapImage = { url: string; corners: [number, number][]; opacity?: number }
export type StaticMapRequest = { cfg: MdmpMapConfig; area?: ViewArea | null; overlays: ViewOverlay[]; w: number; h: number; dpr?: number; grid?: boolean; sig?: string; images?: StaticMapImage[] }
const loadImg = (url: string) => new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url })

/** One PNG (data URL) of the map: base + UTM grid + overlays. Cached per request signature. */
export async function renderStaticMap(r: StaticMapRequest): Promise<string> {
  const w = Math.max(1, Math.round(r.w)), h = Math.max(1, Math.round(r.h))
  const dpr = Math.min(3, Math.max(1, r.dpr ?? (window.devicePixelRatio || 1)))
  const sig = r.sig ?? JSON.stringify(r.overlays)
  const imgs = (r.images || []).filter((x) => x.url && x.corners?.length === 4)
  const ckey = JSON.stringify([cfgKeyOf(r.cfg), r.cfg.noTiles ? 1 : 0, r.area ?? null, w, h, dpr, !!r.grid, sig, imgs.map((x) => [x.url, x.corners, x.opacity])])
  const hit = imageCache.get(ckey)
  if (hit) return hit
  // the camera takes the pictures in too (a sheet with a picture and few shapes)
  const cam = cameraFor(r.area, [...r.overlays, ...imgs.map((x) => ({ shapes: [{ id: 'img', type: 'polygon', points: x.corners } as unknown as OverlayShape] }))], w, h)
  const base = await baseImage(r.cfg, cam, w, h, dpr)
  const cv = document.createElement('canvas')
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
  const ctx = cv.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = NO_TILE_BG
  ctx.fillRect(0, 0, w, h)
  if (base) ctx.drawImage(base, 0, 0, w, h)
  const pj = projector(cam, w, h)
  // pictures: the affine from 왼위 · 오른위 · 왼아래
  for (const x of imgs) {
    const im = await loadImg(x.url)
    if (!im) continue
    const [tl, tr, , bl] = x.corners.map((c) => pj.project(c))
    ctx.save()
    ctx.globalAlpha = x.opacity ?? 0.8
    ctx.transform((tr.x - tl.x) / im.width, (tr.y - tl.y) / im.width, (bl.x - tl.x) / im.height, (bl.y - tl.y) / im.height, tl.x, tl.y)
    ctx.drawImage(im, 0, 0)
    ctx.restore()
  }
  drawScene(ctx, pj, w, h, r.overlays, !!r.grid, true)
  const url = cv.toDataURL('image/png')
  imageCache.set(ckey, url)
  while (imageCache.size > IMAGE_CACHE_MAX) imageCache.delete(imageCache.keys().next().value as string)
  return url
}
