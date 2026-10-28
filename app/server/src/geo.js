// Map side of the overlay editor ported from ../참고/app (web/src/geo, the AURON editor):
//   GET /api/map-config     tile / glyph URL templates for the editor's base map
//   GET /api/labels/units   SIDC → Korean unit labels · GET /api/symbols → [] (no custom symbol registry)
//   /tiles/* · /fonts/*.pbf same-origin proxy to the closed-network tile mirror (MDMP_TILE_SERVER)
// Base map, by environment:
//   MDMP_TILE_SERVER=http://<mirror>   교내망 타일 서버 (tactical_gis MBTiles mirror: /tiles/{osm|sat|dem}/…, /fonts/…pbf)
//   (none)                             인터넷 지도 — VWorld base / satellite (MDMP_VWORLD_KEY), AWS terrarium DEM
//   MDMP_ONLINE_MAPS=0 (and no server) no tiles: plain background + UTM grid; the editor still works
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { need } from './api.js';

const TILE_SERVER = (process.env.MDMP_TILE_SERVER || '').trim().replace(/\/+$/, '');
const ONLINE = !TILE_SERVER && process.env.MDMP_ONLINE_MAPS !== '0';
const TIMEOUT_MS = Number(process.env.MDMP_TILE_TIMEOUT_MS || 10000);
const VWORLD_KEY = process.env.MDMP_VWORLD_KEY || '2B85531D-9547-39B7-BBAF-68F54F802E65';
const LOCAL = { osmTileUrl: '/tiles/osm/{z}/{x}/{y}.png', satTileUrl: '/tiles/sat/{z}/{x}/{y}.jpeg', demTileUrl: '/tiles/dem/{z}/{x}/{y}.png', glyphsUrl: '/fonts/{fontstack}/{range}.pbf' };
const INTERNET = {
  osmTileUrl: `https://api.vworld.kr/req/wmts/1.0.0/${VWORLD_KEY}/Base/{z}/{y}/{x}.png`,
  satTileUrl: `https://api.vworld.kr/req/wmts/1.0.0/${VWORLD_KEY}/Satellite/{z}/{y}/{x}.jpeg`,
  demTileUrl: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  glyphsUrl: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf'
};
const MAP_CONFIG = {
  ...(ONLINE ? INTERNET : LOCAL),
  contour: true, local: !!TILE_SERVER, localTilesAvailable: !!TILE_SERVER, online: ONLINE,
  defaults: { osmTileUrl: LOCAL.osmTileUrl, demTileUrl: LOCAL.demTileUrl, satTileUrl: LOCAL.satTileUrl, glyphsUrl: LOCAL.glyphsUrl }
};

const UNIT_LABELS = JSON.parse(fs.readFileSync(new URL('./unitLabels.json', import.meta.url), 'utf8'));
delete UNIT_LABELS._source;

export const geo = express.Router();
geo.get('/map-config', need(), (_req, res) => res.json(MAP_CONFIG));
geo.get('/labels/units', need(), (_req, res) => res.json(UNIT_LABELS));
geo.get('/symbols', need(), (_req, res) => res.json([]));

// /tiles/* and /fonts/*.pbf → the tile mirror (streamed; map images only, no auth)
const agents = { 'http:': new http.Agent({ keepAlive: true, maxSockets: 32 }), 'https:': new https.Agent({ keepAlive: true, maxSockets: 32, rejectUnauthorized: process.env.MDMP_TILE_INSECURE !== '1' }) };
const PASS = ['content-type', 'content-length', 'content-encoding', 'cache-control', 'etag', 'last-modified', 'expires'];
export function tileProxy(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const pathname = req.originalUrl.split('?')[0];
  if (pathname.startsWith('/fonts/') && !/\.pbf$/i.test(pathname)) return next(); // web fonts come from the web build
  if (!TILE_SERVER) return res.status(503).json({ error: '지도 타일 서버가 설정되지 않았습니다 (MDMP_TILE_SERVER)' });
  let decoded = '';
  try { decoded = decodeURIComponent(pathname); } catch { decoded = '..'; }
  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('\0')) return res.status(400).json({ error: '잘못된 타일 경로입니다' });
  let target;
  try { target = new URL(TILE_SERVER + pathname); } catch { return res.status(503).json({ error: '타일 서버 주소가 올바르지 않습니다' }); }
  const headers = { 'user-agent': 'mdmp-tile-proxy', accept: req.headers.accept || '*/*' };
  for (const h of ['if-none-match', 'if-modified-since']) if (req.headers[h]) headers[h] = req.headers[h];
  const lib = target.protocol === 'https:' ? https : http;
  const up = lib.request(target, { method: req.method, headers, agent: agents[target.protocol], timeout: TIMEOUT_MS }, (ur) => {
    const code = ur.statusCode || 502;
    if (code >= 500) { ur.resume(); return res.status(502).json({ error: `타일 서버 오류 (${code})` }); }
    res.status(code);
    for (const h of PASS) if (ur.headers[h] !== undefined) res.setHeader(h, ur.headers[h]);
    if (code === 200 && !ur.headers['cache-control']) res.setHeader('Cache-Control', 'public, max-age=86400');
    ur.on('error', () => res.destroy());
    ur.pipe(res);
  });
  up.on('timeout', () => up.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
  up.on('error', (e) => { if (res.headersSent) return res.destroy(); res.status(502).json({ error: e.code === 'ETIMEDOUT' ? '타일 서버 응답 시간 초과' : `타일 서버에 연결할 수 없습니다 (${e.code || e.message})` }); });
  res.on('close', () => { if (!res.writableFinished) up.destroy(); });
  up.end();
}
