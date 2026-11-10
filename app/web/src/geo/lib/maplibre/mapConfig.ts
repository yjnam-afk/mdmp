// MDMP — map/tile configuration shared by the editor (OverlayEditorCanvas) and the read-only viewer (GeoMapView).
//
// GET /api/map-config (server src/tiles.js) mirrors AURON's map_config.py field names and adds `local` (true when a
// tile server is configured) and `contour`. When no tile server is configured and the tile URLs are the default
// same-origin proxy paths, every raster/DEM request would answer 503 — 「no-tile mode」: the base map is a plain
// background (+ UTM grid drawn by the caller) and no raster/DEM sources are added at all.
import { serverBase, offlinePack, configureMap } from '../../../data/offline.js'
import { api } from '@geo/api/client'
import { NO_TILE_BG, type MapConfig } from './baseMapStyle'

export interface MdmpMapConfig extends MapConfig {
  contour?: boolean
  local?: boolean
  /** true = do not add raster/DEM sources (no tile server) — see isNoTileConfig. */
  noTiles?: boolean
  /** internet maps in use (server: no tile server and settings map.online !== false). */
  online?: boolean
}

/**
 * Transparent 지명 · 도로 overlay for the editor's 「지명」 toggle — only with internet maps (VWorld): the WMTS 「Hybrid」
 * layer (place names + road lines / names, transparent PNG) under the same key / URL pattern as the Base layer.
 * null when offline / tile-server mode or a custom base URL (no equivalent tiles known).
 */
export function hybridTileUrl(c: Partial<MdmpMapConfig> | null | undefined): string | null {
  const u = c?.osmTileUrl
  if (!c?.online || c.noTiles || !u || !/^https:\/\/api\.vworld\.kr\/.*\/Base\//.test(u)) return null
  return u.replace('/Base/', '/Hybrid/').replace(/\.(png|jpe?g)$/i, '.png')
}

// Same-origin tile proxy paths of the MDMP server (used when /api/map-config is unreachable).
export const FALLBACK_MAP_CONFIG: MdmpMapConfig = {
  osmTileUrl: '/tiles/osm/{z}/{x}/{y}',
  satTileUrl: '/tiles/sat/{z}/{x}/{y}',
  demTileUrl: '/tiles/dem/{z}/{x}/{y}',
  glyphsUrl: '/fonts/{fontstack}/{range}.pbf',
  local: false,
}

export { NO_TILE_BG }
/** Chip shown on maps in no-tile mode. */
export const NO_TILE_NOTE = '지도 타일 미연결 · 운영 설정 › 지도 · 타일'

const sameOrigin = (u?: string) => !u || u.startsWith('/')

/** No tile server configured and the raster/DEM URLs point at our own proxy → nothing to load. */
export function isNoTileConfig(c: Partial<MdmpMapConfig> | null | undefined): boolean {
  if (!c) return true
  return c.local === false && sameOrigin(c.osmTileUrl) && sameOrigin(c.satTileUrl) && sameOrigin(c.demTileUrl)
}

// 안드로이드 앱: 지도 작업자 (worker) 는 감싼 fetch 를 쓰지 않으므로 상대 주소에 서버 주소를 붙여 준다
const withServer = <T extends Partial<MdmpMapConfig>>(c: T): T => {
  const base = serverBase()
  if (!base) return c
  const out: any = { ...c }
  for (const k of ['osmTileUrl', 'satTileUrl', 'demTileUrl', 'glyphsUrl']) if (typeof out[k] === 'string' && out[k].startsWith('/')) out[k] = base + out[k]
  return out
}

// 앱은 지도를 항상 단말을 거쳐 받는다: 복사한 파일 · 저장한 작전지역을 먼저 쓰고, 없으면 서버에서 받아 저장한다
const withPack = async <T extends Partial<MdmpMapConfig>>(c: T): Promise<T> => {
  const pack = await offlinePack()
  if (!pack) return c
  await configureMap(c)
  const out: any = { ...c }, base = location.origin + '/_offline'
  out.osmTileUrl = `${base}/tiles/osm/{z}/{x}/{y}.png`
  out.satTileUrl = `${base}/tiles/sat/{z}/{x}/{y}.jpeg`
  out.demTileUrl = `${base}/tiles/dem/{z}/{x}/{y}.png`
  out.glyphsUrl = `${base}/fonts/{fontstack}/{range}.pbf`
  if (pack.osm || pack.cached) { out.noTiles = false; out.local = true }
  return out
}

let cached: { at: number; p: Promise<MdmpMapConfig> } | null = null
const TTL = 5 * 60 * 1000

/** /api/map-config (cached 5 min), normalised: missing URLs → proxy defaults, `noTiles` computed. Never rejects. */
export function loadMapConfig(): Promise<MdmpMapConfig> {
  if (cached && Date.now() - cached.at < TTL) return cached.p
  let failed = false
  const p = api<Partial<MdmpMapConfig>>('/api/map-config')
    // a reply without `local` (older server) keeps its tiles: only an explicit local:false switches them off
    .then((c) => (c && c.osmTileUrl ? ({ ...FALLBACK_MAP_CONFIG, local: undefined, ...c } as MdmpMapConfig) : FALLBACK_MAP_CONFIG))
    .catch(() => { failed = true; return FALLBACK_MAP_CONFIG })
    .then((c) => withServer({ ...c, noTiles: isNoTileConfig(c) }))
    .then(withPack)
  cached = { at: Date.now(), p }
  // MDMP port: an unreachable server (restarting, network) is not remembered as 「no tiles」 — the next map asks again
  p.then(() => { if (failed && cached?.p === p) cached = null })
  return p
}
