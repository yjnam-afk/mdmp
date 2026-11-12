// 명령서 투명도 보관함 (server/library/*.json): orders whose 투명도 were drawn by people in the planning tool (aetem 편집기 — 지경선 ·
// 전투진지 · 전투초 · 전단 · 부대 부호 …), copied once so this app runs without it. An imported order with the same 발령 부대 · 명령
// 번호 gets those 투명도 on its own 별지 sheets (by sheet name) — the figure reading then only puts the pictures on the map and
// cuts the 대대 구역; it adds no shapes of its own. Shapes from here have ids 'auto-lib-…'.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'library');
const key = (s) => String(s || '').replace(/\s+/g, '');
let cache = null;
function entries() {
  if (cache) return cache;
  cache = [];
  for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((x) => x.endsWith('.json')) : []) {
    try { cache.push(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))); } catch (e) { console.error('library', f, e.message); }
  }
  return cache;
}
export function libraryFor(header) {
  if (!header?.issuing_unit || !header?.order_number) return null;
  return entries().find((e) => key(e.match?.issuing_unit) === key(header.issuing_unit) && key(e.match?.order_number) === key(header.order_number)) || null;
}
// the library's sheets onto the order's 별지 (same name, spaces aside) — sheets the order has not got keep their own
export function libraryDrawing(lib, bundle) {
  const leaves = [];
  const walk = (l, depth) => { for (const x of l || []) { if (depth && !(x.sheets || []).length) leaves.push(x); walk(x.sheets, depth + 1); } };
  walk(bundle.manual_opord?.annexes, 0);
  const idOf = new Map(), layers = [];
  for (const l of lib.layers || []) {
    const sh = leaves.find((x) => key(x.title) === key(l.name));
    // 명령서 별지에 없는 보관함 층 (「시연 추가(NAI·결심지점)」 — aetem 시연용으로 덧그린 것) 은 가져오지 않는다 (사용자 2026-11-12 「지도 위에 이상하게 뭐가 올라가」)
    //   — 별지 목록을 못 읽은 문서 (leaves 없음) 는 예전처럼 다
    if (!sh && leaves.length) continue;
    const id = sh ? 'sheet_' + sh.id : 'lib_' + l.id;
    idOf.set(l.id, id);
    layers.push({ ...l, id, name: sh ? String(sh.title).trim() : l.name, visible: true });
  }
  const shapes = (lib.shapes || []).filter((x) => idOf.has(x.layer)).map((x) => ({ ...x, id: 'auto-lib-' + x.id, layer: idOf.get(x.layer) }));
  // unit_link: the shape ids it points at moved with the prefix
  for (const x of shapes) if (Array.isArray(x.unit_ids)) x.unit_ids = x.unit_ids.map((u) => 'auto-lib-' + u);
  return { layers, shapes, source: lib.source };
}
