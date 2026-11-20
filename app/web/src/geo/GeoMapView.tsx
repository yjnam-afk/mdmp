// GeoMapView — read-only map for geo overlays (MDMP viewers: 작전지역 지도, 도/서식 미리보기·썸네일, 결과·채점·인쇄).
//
//   <GeoMapView area={scenario.area} overlays={[{ shapes, layers?, opacity?, key?, tint? }]} height? interactive? static? />
//
// · Base map = the editor's MapLibre style (same /api/map-config tiles; no-tile mode → plain background + chip),
//   overlays = the ported AURON renderer (lib/overlay/render.ts) on a 2D canvas, UTM grid optional (`grid`).
// · Camera = the scenario area fitted to the box (bounds, or the editor's center/zoom view); without an area, the shapes.
// · `static`: no live map — one image from a shared offscreen renderer (lib/mapView.renderStaticMap), drawn when the box
//   scrolls into view (`lazy`, default on). Use it for thumbnails and print. A page never holds more than MAX_LIVE live
//   maps: further live requests fall back to static automatically.
// · onReady(handle): handle.toDataURL() → PNG of what is shown (live: WebGL + overlay canvas composite); handle.map (live).
// · onImage(url): static mode — called with each rendered PNG data URL.
// Lazy-load it (React.lazy(() => import('@geo/GeoMapView'))) so maplibre stays out of the main bundle.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import maplibregl from 'maplibre-gl'
import mlcontour from 'maplibre-contour'
import 'maplibre-gl/dist/maplibre-gl.css'
import { buildBaseMapStyle, NO_TILE_BG } from './lib/maplibre/baseMapStyle'
import { loadMapConfig, NO_TILE_NOTE, type MdmpMapConfig } from './lib/maplibre/mapConfig'
import { watchTiles, useTileFail, TILE_FAIL_NOTE } from './lib/maplibre/tileHealth'
import { cameraFor, drawScene, projector, renderStaticMap, type StaticMapImage, type ViewArea, type ViewOverlay } from './lib/mapView'

export type { ViewOverlay as GeoMapOverlay, ViewArea as GeoMapArea } from './lib/mapView'

export type GeoMapViewHandle = {
  /** PNG data URL of the map as shown (null until ready). */
  toDataURL(): Promise<string | null>
  /** The live MapLibre map (undefined in static mode). */
  map?: maplibregl.Map
}

export interface GeoMapViewProps {
  area?: ViewArea | null
  overlays?: (ViewOverlay | null | undefined | false)[]
  /** CSS height (default 100% of the parent). */
  height?: number | string
  /** Pan/zoom (cooperative gestures: two fingers on touch, Ctrl+wheel). Default false. */
  interactive?: boolean
  /** Render once to an image (no live map). Default false. */
  static?: boolean
  /** Static mode: render only when scrolled into view. Default true; print pages pass false. */
  lazy?: boolean
  /** UTM km grid + ruler band. Default: on when the box is at least 140 px high. */
  grid?: boolean
  /** Static mode pixel ratio (default devicePixelRatio; print pages pass 2). */
  pixelRatio?: number
  onReady?: (h: GeoMapViewHandle) => void
  onImage?: (dataUrl: string) => void
  /** Accessible name of the map image. */
  label?: string
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

const MAX_LIVE = 4
let liveCount = 0

const KO_LOCALE = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl 키를 누른 채 휠을 돌리면 지도가 확대 · 축소됩니다',
  'CooperativeGesturesHandler.MacHelpText': '⌘ 키를 누른 채 휠을 돌리면 지도가 확대 · 축소됩니다',
  'CooperativeGesturesHandler.MobileHelpText': '두 손가락으로 지도를 움직입니다',
  'NavigationControl.ZoomIn': '확대',
  'NavigationControl.ZoomOut': '축소',
}

const chipStyle: CSSProperties = {
  position: 'absolute', zIndex: 3, pointerEvents: 'none', padding: '3px 9px', borderRadius: 999,
  background: 'rgba(31, 42, 36, 0.82)', color: '#fff', fontSize: 11, fontWeight: 600, lineHeight: 1.4, whiteSpace: 'nowrap',
  maxWidth: 'calc(100% - 24px)', overflow: 'hidden', textOverflow: 'ellipsis',
}

function useMapConfig() {
  const [cfg, setCfg] = useState<MdmpMapConfig | null>(null)
  useEffect(() => { let alive = true; void loadMapConfig().then((c) => { if (alive) setCfg(c) }); return () => { alive = false } }, [])
  return cfg
}

function useBoxSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      const w = Math.round(r.width), h = Math.round(r.height)
      if (w > 0 && h > 0) setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    let raf = 0
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure) })
    ro.observe(el)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [ref])
  return size
}

export function GeoMapView(props: GeoMapViewProps) {
  const { height, className, style, children, label } = props
  const boxRef = useRef<HTMLDivElement | null>(null)
  const cfg = useMapConfig()
  const size = useBoxSize(boxRef)
  // decided once per mount: a page keeps at most MAX_LIVE WebGL maps
  const [isStatic] = useState(() => !!props.static || liveCount >= MAX_LIVE)
  const overlays = useMemo(() => (props.overlays ?? []).filter((o): o is ViewOverlay => !!o && Array.isArray(o.shapes) && o.shapes.length > 0), [props.overlays])
  const sig = useMemo(() => JSON.stringify(overlays.map((o) => [o.key ?? '', o.opacity ?? 1, o.tint ?? '', o.layers ?? [], o.shapes])), [overlays])
  const grid = props.grid ?? (size ? size.h >= 140 : false)
  // no-tile chip only where there is room for it (not on thumbnails); hidden in print (styles.css)
  const tileFail = useTileFail() // 설정은 됐는데 실제로 못 불러옴 (Q-13)
  const showChip = (!!cfg?.noTiles || tileFail) && !!size && size.h >= 160 && size.w >= 240
  const inset = grid ? 14 + 6 : 8
  return (
    <div ref={boxRef} className={'geo-mapview' + (className ? ' ' + className : '')} role={props.interactive && !isStatic ? 'region' : 'img'} aria-label={label ?? '작전지역 지도'}
      style={{ position: 'relative', width: '100%', height: height ?? '100%', overflow: 'hidden', background: NO_TILE_BG, ...style }}>
      {cfg && size && (isStatic
        ? <StaticLayer {...props} cfg={cfg} size={size} overlays={overlays} sig={sig} grid={grid} />
        : <LiveLayer {...props} cfg={cfg} size={size} overlays={overlays} sig={sig} grid={grid} />)}
      {showChip && <span className="geo-notile" style={{ ...chipStyle, left: inset, bottom: inset }}>{cfg?.noTiles ? NO_TILE_NOTE : TILE_FAIL_NOTE}</span>}
      {children}
    </div>
  )
}
export default GeoMapView

type LayerProps = GeoMapViewProps & { cfg: MdmpMapConfig; size: { w: number; h: number }; overlays: ViewOverlay[]; sig: string; grid: boolean }

function StaticLayer({ cfg, size, overlays, sig, grid, area, lazy = true, pixelRatio, onReady, onImage }: LayerProps) {
  const imgBox = useRef<HTMLDivElement | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [visible, setVisible] = useState(!lazy)
  const urlRef = useRef<string | null>(null)
  urlRef.current = url
  useEffect(() => {
    if (!lazy || visible) return
    const el = imgBox.current
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect() } }, { rootMargin: '240px' })
    io.observe(el)
    return () => io.disconnect()
  }, [lazy, visible])
  const areaKey = JSON.stringify(area ?? null)
  useEffect(() => {
    if (!visible) return
    let alive = true
    // a size change re-renders after it settles (no work per resize frame)
    const t = window.setTimeout(() => {
      renderStaticMap({ cfg, area, overlays, w: size.w, h: size.h, dpr: pixelRatio, grid, sig })
        .then((u) => { if (!alive) return; setUrl(u); onImage?.(u) })
        .catch((e) => console.warn('GeoMapView: static render failed', e))
    }, urlRef.current ? 150 : 0)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, cfg, areaKey, sig, size.w, size.h, grid, pixelRatio])
  useEffect(() => { onReady?.({ toDataURL: async () => urlRef.current }) }, [])
  return (
    <div ref={imgBox} style={{ position: 'absolute', inset: 0 }}>
      {url && <img src={url} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', objectFit: 'fill' }} />}
    </div>
  )
}

function LiveLayer({ cfg, size, overlays, grid, area, interactive = false, onReady }: LayerProps) {
  const mapEl = useRef<HTMLDivElement | null>(null)
  const cvs = useRef<HTMLCanvasElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const sizeRef = useRef(size)
  sizeRef.current = size
  const drawRef = useRef({ overlays, grid })
  drawRef.current = { overlays, grid }
  const areaRef = useRef(area)
  areaRef.current = area
  const userMoved = useRef(false)

  const paint = () => {
    const map = mapRef.current, c = cvs.current
    if (!map || !c) return
    const { w, h } = sizeRef.current
    const dpr = window.devicePixelRatio || 1
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr)
      c.style.width = w + 'px'; c.style.height = h + 'px'
    }
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const P = {
      project: (ll: [number, number] | { lng: number; lat: number }) => { const p = map.project(ll as maplibregl.LngLatLike); return { x: p.x, y: p.y } },
      unproject: (p: [number, number] | { x: number; y: number }) => { const ll = map.unproject(p as maplibregl.PointLike); return { lng: ll.lng, lat: ll.lat } },
      getZoom: () => map.getZoom(),
    }
    drawScene(ctx, P, w, h, drawRef.current.overlays, drawRef.current.grid && map.getPitch() === 0, true)
  }
  const paintRef = useRef(paint)
  paintRef.current = paint

  useEffect(() => {
    if (!mapEl.current) return
    liveCount++
    const { w, h } = sizeRef.current
    const cam = cameraFor(areaRef.current, drawRef.current.overlays, w, h, drawRef.current.grid ? 18 : 8)
    let map: maplibregl.Map
    try {
      const absDem = cfg.demTileUrl.startsWith('/') ? location.origin + cfg.demTileUrl : cfg.demTileUrl
      const dem = new mlcontour.DemSource({ url: absDem, encoding: 'terrarium', maxzoom: 15, worker: true })
      dem.setupMaplibre(maplibregl)
      map = new maplibregl.Map({
        container: mapEl.current, style: buildBaseMapStyle(cfg, dem),
        center: cam.center, zoom: cam.zoom, bearing: cam.bearing,
        interactive, cooperativeGestures: interactive, attributionControl: false, fadeDuration: 0,
        dragRotate: false, pitchWithRotate: false, locale: KO_LOCALE,
        canvasContextAttributes: { preserveDrawingBuffer: true },
      })
    } catch (e) {
      // no WebGL (old tablet browser / context limit) — leave the plain background; overlays are still worth showing
      console.warn('GeoMapView: live map unavailable', e)
      liveCount--
      return
    }
    if (interactive) {
      map.touchZoomRotate.disableRotation()
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      map.on('dragstart', () => { userMoved.current = true })
      map.on('zoomstart', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) userMoved.current = true })
    }
    map.on('load', () => {
      if (cfg.contour === false) for (const id of ['contour-lines', 'contour-labels']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
    })
    map.on('error', () => { /* 콘솔에 쌓지 않는다 — 바탕 타일 실패는 tileHealth 가 세어 안내 (Q-13) */ })
    watchTiles(map)
    map.on('render', () => paintRef.current())
    mapRef.current = map
    onReady?.({
      map,
      toDataURL: async () => {
        const m = mapRef.current, c = cvs.current
        if (!m || !c) return null
        const gl = m.getCanvas()
        const out = document.createElement('canvas')
        out.width = gl.width; out.height = gl.height
        const ctx = out.getContext('2d')!
        ctx.drawImage(gl, 0, 0)
        ctx.drawImage(c, 0, 0, out.width, out.height)
        return out.toDataURL('image/png')
      },
    })
    return () => { mapRef.current = null; liveCount--; try { map.remove() } catch { /* ignore */ } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg])

  // box resized → resize the map; refit unless the user has moved it
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.resize()
    if (!userMoved.current) {
      const cam = cameraFor(areaRef.current, drawRef.current.overlays, size.w, size.h, grid ? 18 : 8)
      map.jumpTo({ center: cam.center, zoom: cam.zoom, bearing: cam.bearing })
    }
    map.triggerRepaint()
  }, [size.w, size.h])

  // area changed → refit
  const areaKey = JSON.stringify(area ?? null)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    userMoved.current = false
    const cam = cameraFor(area, drawRef.current.overlays, sizeRef.current.w, sizeRef.current.h, grid ? 18 : 8)
    map.jumpTo({ center: cam.center, zoom: cam.zoom, bearing: cam.bearing })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaKey])

  // overlays / grid changed → repaint the overlay canvas only
  useEffect(() => { mapRef.current?.triggerRepaint(); paintRef.current() }, [overlays, grid])

  return (
    <>
      <div ref={mapEl} style={{ position: 'absolute', inset: 0 }} />
      <canvas ref={cvs} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 1 }} />
    </>
  )
}

/** Programmatic static render (e.g. print): PNG data URL of `area` + `overlays` at w×h CSS px. */
export async function renderGeoMapImage(o: { area?: ViewArea | null; overlays: ViewOverlay[]; w: number; h: number; pixelRatio?: number; grid?: boolean; images?: StaticMapImage[] }): Promise<string> {
  const cfg = await loadMapConfig()
  return renderStaticMap({ cfg, area: o.area, overlays: o.overlays.filter((x) => x?.shapes?.length), w: o.w, h: o.h, dpr: o.pixelRatio, grid: o.grid ?? true, images: o.images })
}
