// Map side of the overlay editor ported from ../참고/app (web/src/geo, the AURON editor):
//   GET /api/map-config     tile / glyph URL templates for the editor's base map
//   GET /api/labels/units   SIDC → Korean unit labels · GET /api/symbols → [] (no custom symbol registry)
//   /tiles/* · /fonts/*.pbf same-origin proxy to the closed-network tile mirror (MDMP_TILE_SERVER)
// Base map, by environment:
//   MDMP_TILE_SERVER=http://<mirror>   교내망 타일 서버 (tactical_gis MBTiles mirror: /tiles/{osm|sat|dem}/…, /fonts/…pbf)
//   (none)                             인터넷 지도 — VWorld base / satellite (MDMP_VWORLD_KEY), AWS terrarium DEM
//                                      MDMP_BASE_TILES=https://…/{z}/{x}/{y}.png 이면 바탕지도만 그 주소로 (VWorld 키가 없을 때 · 사내망 밖 점검용)
//   MDMP_ONLINE_MAPS=0 (and no server) no tiles: plain background + UTM grid; the editor still works
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { need } from '../accounts/session.js';
import { DATA_DIR } from '../db.js';

const TILE_SERVER = (process.env.MDMP_TILE_SERVER || '').trim().replace(/\/+$/, '');
const ONLINE = !TILE_SERVER && process.env.MDMP_ONLINE_MAPS !== '0';
const TIMEOUT_MS = Number(process.env.MDMP_TILE_TIMEOUT_MS || 10000);
const VWORLD_KEY = process.env.MDMP_VWORLD_KEY || '2B85531D-9547-39B7-BBAF-68F54F802E65';
const LOCAL = { osmTileUrl: '/tiles/osm/{z}/{x}/{y}.png', satTileUrl: '/tiles/sat/{z}/{x}/{y}.jpeg', demTileUrl: '/tiles/dem/{z}/{x}/{y}.png', glyphsUrl: '/fonts/{fontstack}/{range}.pbf' };
const INTERNET = {
  osmTileUrl: (process.env.MDMP_BASE_TILES || '').trim() || `https://api.vworld.kr/req/wmts/1.0.0/${VWORLD_KEY}/Base/{z}/{y}/{x}.png`,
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
// 부호 명부 (aetem /api/symbols · symbol_skins 의 읽기 부분집합): 시드 json 그대로 — 커스텀 부호(99xxxx 등 23종)의 그림 규격(spec)이
// 없으면 편집기가 옛 벡터 방식으로 그려 단대부호가 다르게 보인다 (2026-10-28). 명부 수정 API 는 없다 (시드가 정본).
const SYMBOLS = JSON.parse(fs.readFileSync(new URL('../../py/diagram/data/symbol_registry_seed.json', import.meta.url), 'utf8')).symbols
  .map((s) => ({ ...s, current_version: s.spec ? 1 : null, spec: s.spec || null, meaning: s.meaning || null }));
const symbolRow = (s, withSpec) => (withSpec ? s : { ...s, spec: null });
geo.get('/symbols', need(), (req, res) => {
  const withSpec = req.query.include === 'spec';
  const en = req.query.enabled;
  res.json(SYMBOLS.filter((s) => (en === undefined || String(s.enabled) === String(en)) && (!req.query.category || s.category === req.query.category)).map((s) => symbolRow(s, withSpec)));
});
geo.get('/symbols/:code', need(), (req, res) => {
  const s = SYMBOLS.find((x) => x.code === req.params.code);
  if (!s) return res.status(404).json({ error: `부호 ${req.params.code} 없음` });
  res.json(s);
});
geo.get('/symbols/:code/revisions/:version', need(), (req, res) => {
  // 시드에는 revision 이 하나뿐 — 도면이 더 뒤 판(예: 992300 v2) 을 고정해도 같은 규격을 준다 (없으면 옛 벡터 방식으로 떨어진다)
  const s = SYMBOLS.find((x) => x.code === req.params.code && x.spec);
  const v = Number(req.params.version);
  if (!s || !(v >= 1)) return res.status(404).json({ error: `부호 ${req.params.code} v${req.params.version} 없음` });
  res.json({ version: v, spec: s.spec, note: null, created_at: '2026-07-10T00:00:00Z' });
});
geo.get('/symbol-skins/active', need(), (_req, res) => res.json({ set: null, items: [] })); // 부대 그림 묶음 없음 — 표준 부호로

// /tiles/* and /fonts/*.pbf → the tile mirror (streamed; map images only, no auth)
const agents = { 'http:': new http.Agent({ keepAlive: true, maxSockets: 32 }), 'https:': new https.Agent({ keepAlive: true, maxSockets: 32, rejectUnauthorized: process.env.MDMP_TILE_INSECURE !== '1' }) };
const PASS = ['content-type', 'content-length', 'content-encoding', 'cache-control', 'etag', 'last-modified', 'expires'];
// 받은 타일은 서버 디스크에 남긴다 — 태블릿 여러 대가 같은 작전지역을 받아도 지도 서버에는 한 번만 묻는다
const TILE_CACHE = path.join(DATA_DIR, 'tile-cache');
const TILE_TYPE = { '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.pbf': 'application/x-protobuf' };
const inflight = new Map(); // cacheFile → { n: 같이 기다리는 수, p: Promise<{ code, headers, buf } | null>, done }
const keepTile = (file, buf) => { const tmp = `${file}.${process.pid}.${Date.now()}`; fs.promises.mkdir(path.dirname(file), { recursive: true }).then(() => fs.promises.writeFile(tmp, buf)).then(() => fs.promises.rename(tmp, file)).catch(() => fs.promises.rm(tmp, { force: true }).catch(() => {})); };
export function tileProxy(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const pathname = req.originalUrl.split('?')[0];
  if (pathname.startsWith('/fonts/') && !/\.pbf$/i.test(pathname)) return next(); // web fonts come from the web build
  if (!TILE_SERVER) return res.status(503).json({ error: '지도 타일 서버가 설정되지 않았습니다 (MDMP_TILE_SERVER)' });
  let decoded = '';
  try { decoded = decodeURIComponent(pathname); } catch { decoded = '..'; }
  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('\0')) return res.status(400).json({ error: '잘못된 타일 경로입니다' });
  const cacheFile = req.method === 'GET' && TILE_TYPE[path.extname(decoded).toLowerCase()] ? path.join(TILE_CACHE, decoded) : null;
  if (cacheFile && fs.existsSync(cacheFile)) { res.set('Content-Type', TILE_TYPE[path.extname(decoded).toLowerCase()]); res.set('Cache-Control', 'public, max-age=86400'); return fs.createReadStream(cacheFile).on('error', () => res.destroy()).pipe(res); }
  // 같은 타일을 받는 중이면 그 결과를 같이 쓴다 (부하 시험 2026-11-13: 처음 100대가 같은 작전지역을 열면 타일마다 지도 서버에 100번
  //   물어 3000건 중 2143건이 시간 초과였다)
  const plain = cacheFile && !req.headers['if-none-match'] && !req.headers['if-modified-since'] && !req.tileRetry;
  const wait = plain ? inflight.get(cacheFile) : null;
  if (wait) {
    wait.n++;
    return wait.p.then((r) => {
      // 같이 받던 요청이 실패하면 (지도 서버 시간 초과 등) 한 번은 직접 다시 받는다 — 실패가 기다리던 태블릿 모두에게 번지지 않게
      if (!r) { req.tileRetry = true; return tileProxy(req, res, next); }
      res.status(r.code); for (const [h, v] of Object.entries(r.headers)) res.setHeader(h, v);
      res.end(r.buf);
    });
  }
  let share = null;
  if (plain) {
    let done; share = { n: 0, p: new Promise((r) => { done = r; }) };
    share.done = (r) => { inflight.delete(cacheFile); done(r); };
    inflight.set(cacheFile, share);
  }
  let target;
  try { target = new URL(TILE_SERVER + pathname); } catch { share?.done(null); return res.status(503).json({ error: '타일 서버 주소가 올바르지 않습니다' }); }
  const headers = { 'user-agent': 'mdmp-tile-proxy', accept: req.headers.accept || '*/*' };
  for (const h of ['if-none-match', 'if-modified-since']) if (req.headers[h]) headers[h] = req.headers[h];
  const lib = target.protocol === 'https:' ? https : http;
  const up = lib.request(target, { method: req.method, headers, agent: agents[target.protocol], timeout: TIMEOUT_MS }, (ur) => {
    const code = ur.statusCode || 502;
    if (code >= 500) { ur.resume(); share?.done(null); return res.status(502).json({ error: `타일 서버 오류 (${code})` }); }
    res.status(code);
    const out = {};
    for (const h of PASS) if (ur.headers[h] !== undefined) { res.setHeader(h, ur.headers[h]); out[h] = ur.headers[h]; }
    if (code === 200 && !ur.headers['cache-control']) { res.setHeader('Cache-Control', 'public, max-age=86400'); out['cache-control'] = 'public, max-age=86400'; }
    ur.on('error', () => { share?.done(null); res.destroy(); });
    const ct = String(ur.headers['content-type'] || '');
    const parts = [];
    if (share || (cacheFile && code === 200)) ur.on('data', (d) => parts.push(d));
    ur.on('end', () => {
      const buf = Buffer.concat(parts);
      if (cacheFile && code === 200 && (ct.startsWith('image/') || ct.includes('protobuf'))) keepTile(cacheFile, buf);
      share?.done({ code, headers: out, buf });
    });
    ur.pipe(res);
  });
  up.on('timeout', () => up.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
  up.on('error', (e) => { share?.done(null); if (res.headersSent) return res.destroy(); res.status(502).json({ error: e.code === 'ETIMEDOUT' ? '타일 서버 응답 시간 초과' : `타일 서버에 연결할 수 없습니다 (${e.code || e.message})` }); });
  // 받는 쪽이 끊겨도 같이 기다리는 요청이 있으면 지도 서버 요청은 끝까지 받는다
  res.on('close', () => { if (!res.writableFinished && !(share && share.n > 0)) up.destroy(); });
  up.end();
}
