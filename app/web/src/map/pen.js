// Pen engine: pointer input on a Strokes svg → strokes (see Strokes.jsx for the stroke shape). Used by the 도/서식 편집기
// and the instructor's 교관 펜. Usage (inside a component):
//   const pen = createPen({ get: () => ({ tool, color, width, dash, label, sym, palm, snap, pressure, prompt }), strokes: () => list,
//                           onChange: (next, done) => …, onDraft: (draft) => … })
//   <Strokes svgRef={pen.ref} onPointerDown={pen.down} onPointerMove={pen.move} onPointerUp={pen.up} onPointerCancel={pen.up}>
//     {draft && <StrokeShape s={draft} />}
//   </Strokes>
// tools: 'pen' | 'hl' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'poly' | 'area' | 'text' | 'symbol' | 'pin' | 'erase' | 'none'
//   pen / hl / area: freehand while pressed (area closes the shape) · line / arrow / rect / ellipse: drag start → end
//   poly: tap each vertex; tap the first vertex, double-tap the last one or call finish() to close
//     (the draft while open carries `fixed` = number of placed vertices; a mouse / pen hover adds a rubber-band point)
//   text / symbol / pin: tap places (label from get().label; without one, get().prompt(tool, point, done) asks for it —
//     done(label) places it — or else window.prompt)
//   erase: tap or drag over strokes removes them
// Hit distances (close a polygon, erase) are in screen pixels, so they stay finger-sized under any map zoom.
// 손바닥 방지 (palm): touches wider than 40px are ignored, and once a pen was used, finger touches are ignored too.
// 자동 정리 (snap): a nearly straight pen stroke becomes a line; a closed one becomes an area.
// 필압 (pressure): with a pen (pointerType 'pen') a pen / hl stroke keeps the pressure per point (`pr`, 0–1).
import { toMap } from './Strokes.jsx';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  if (!L) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
// Ramer–Douglas–Peucker → indexes of the kept points
function simplifyIdx(pts, tol, lo = 0, hi = pts.length - 1) {
  if (hi - lo < 2) return hi > lo ? [lo, hi] : [lo];
  let idx = -1, max = 0;
  for (let i = lo + 1; i < hi; i++) { const d = segDist(pts[i], pts[lo], pts[hi]); if (d > max) { max = d; idx = i; } }
  if (max <= tol) return [lo, hi];
  return [...simplifyIdx(pts, tol, lo, idx).slice(0, -1), ...simplifyIdx(pts, tol, idx, hi)];
}
export function simplify(pts, tol = 1.5) {
  if (pts.length < 3) return pts;
  return simplifyIdx(pts, tol).map((i) => pts[i]);
}
const pathLen = (pts) => pts.reduce((s, p, i) => (i ? s + dist(p, pts[i - 1]) : 0), 0);
// distance from a map point to a stroke (for erase / select)
export function hitStroke(s, p) {
  const pts = s.pts || [];
  if (!pts.length) return Infinity;
  if (s.t === 'symbol' || s.t === 'text' || s.t === 'pin') return dist(p, pts[0]) - 14;
  if (s.t === 'rect' && pts.length >= 2) { const [a, b] = pts; return Math.min(segDist(p, a, [b[0], a[1]]), segDist(p, [b[0], a[1]], b), segDist(p, b, [a[0], b[1]]), segDist(p, [a[0], b[1]], a)); }
  if (s.t === 'ellipse' && pts.length >= 2) { const [c, e] = pts; const rx = Math.abs(e[0] - c[0]) || 1, ry = Math.abs(e[1] - c[1]) || 1; return Math.abs(Math.hypot((p[0] - c[0]) / rx, (p[1] - c[1]) / ry) - 1) * Math.min(rx, ry); }
  let m = Infinity;
  const closed = s.t === 'poly' || s.t === 'area';
  for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(p, pts[i - 1], pts[i]));
  if (closed && pts.length > 2) m = Math.min(m, segDist(p, pts[pts.length - 1], pts[0]));
  if (pts.length === 1) m = dist(p, pts[0]);
  return m;
}

// map units per screen pixel of a Strokes svg (zoom / rotation / slice scaling included)
export function mapUnit(svg) {
  const m = svg && svg.getScreenCTM && svg.getScreenCTM();
  const k = m ? Math.hypot(m.a, m.b) : 1;
  return k ? 1 / k : 1;
}

export function createPen({ get, strokes, onChange, onDraft }) {
  const ref = { current: null };
  let draft = null, pointer = null, penSeen = false, lastTap = null;
  const setDraft = (d) => { draft = d; onDraft && onDraft(d); };
  const at = (e) => toMap(ref.current, e.clientX, e.clientY);
  const px = (n) => n * mapUnit(ref.current);
  const add = (s) => onChange([...strokes(), s], true);
  const ignore = (e) => {
    const o = get();
    if (e.pointerType === 'pen') penSeen = true;
    if (!o.palm || e.pointerType !== 'touch') return false;
    return penSeen || (e.width || 0) > 40;
  };
  const pressureOf = (e) => Math.round(Math.max(0.05, Math.min(1, e.pressure || 0.5)) * 100) / 100;
  function eraseAt(p) {
    const list = strokes();
    const r = px(12);
    const keep = list.filter((s) => hitStroke(s, p) > r);
    if (keep.length !== list.length) onChange(keep, true);
  }
  function closePoly(label) { if (draft && draft.t === 'poly' && draft.pts.length >= 3) { const { fixed, ...d } = draft; add({ ...d, ...(label ? { label } : {}) }); } setDraft(null); }
  function down(e) {
    const o = get();
    if (o.tool === 'none' || ignore(e)) return;
    if (e.button !== undefined && e.button > 0) return; // right / middle mouse button
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const p = at(e);
    const base = { c: o.color, w: o.width, ...(o.dash ? { dash: true } : {}) };
    switch (o.tool) {
      case 'erase': pointer = { id: e.pointerId, erase: true }; eraseAt(p); return;
      // tap tools act on release (a second finger joining for a pinch aborts them)
      case 'text': case 'symbol': case 'pin': case 'poly': pointer = { id: e.pointerId, tap: p }; return;
      default:
        pointer = { id: e.pointerId };
        setDraft({
          t: o.tool, pts: o.tool === 'pen' || o.tool === 'hl' || o.tool === 'area' ? [p] : [p, p], ...base, ...(o.label ? { label: o.label } : {}),
          ...(o.pressure && e.pointerType === 'pen' && (o.tool === 'pen' || o.tool === 'hl') ? { pr: [pressureOf(e)] } : {})
        });
    }
  }
  function tap(o, p) {
    const base = { c: o.color, w: o.width, ...(o.dash ? { dash: true } : {}) };
    if (o.tool === 'poly') {
      const now = Date.now();
      if (draft && draft.t === 'poly') {
        const pts = draft.pts.slice(0, draft.fixed ?? draft.pts.length);
        const dbl = lastTap && now - lastTap.t < 450 && dist(p, lastTap.p) < px(16);
        lastTap = { t: now, p };
        if (pts.length >= 3 && (dist(p, pts[0]) < px(18) || dbl)) { draft = { ...draft, pts }; closePoly(o.label || undefined); return; }
        if (dbl) return; // double tap with < 3 vertices: nothing to close
        setDraft({ ...draft, pts: [...pts, p], fixed: pts.length + 1 });
      } else { lastTap = { t: now, p }; setDraft({ t: 'poly', pts: [p], fixed: 1, ...base }); }
      return;
    }
    const place = (label) => {
      if ((o.tool === 'text' || o.tool === 'pin') && !label) return;
      const n = o.tool === 'pin' ? strokes().filter((s) => s.t === 'pin').length + 1 : undefined;
      add({ t: o.tool, pts: [p], ...base, label, ...(o.sym ? { sym: o.sym } : {}), ...(n ? { n } : {}) });
    };
    if (o.label == null && (o.tool === 'text' || o.tool === 'pin') && o.prompt) { o.prompt(o.tool, p, (l) => place(String(l || '').trim())); return; }
    place(o.label ?? (o.tool === 'text' || o.tool === 'pin' ? (window.prompt(o.tool === 'pin' ? '메모 핀 내용' : '문자') || '').trim() : ''));
  }
  function move(e) {
    if (!pointer || pointer.id !== e.pointerId) {
      // rubber band to the hovering mouse / pen
      if (draft && draft.t === 'poly' && e.pointerType !== 'touch') { const p = at(e); const n = draft.fixed ?? draft.pts.length; onDraft && onDraft({ ...draft, pts: [...draft.pts.slice(0, n), p], fixed: n }); }
      return;
    }
    if (pointer.tap) return;
    const p = at(e);
    if (pointer.erase) { eraseAt(p); return; }
    if (!draft) return;
    if (draft.t === 'pen' || draft.t === 'hl' || draft.t === 'area') {
      if (dist(p, draft.pts[draft.pts.length - 1]) >= px(2)) setDraft({ ...draft, pts: [...draft.pts, p], ...(draft.pr ? { pr: [...draft.pr, pressureOf(e)] } : {}) });
    } else setDraft({ ...draft, pts: [draft.pts[0], p] });
  }
  function up(e) {
    if (!pointer || pointer.id !== e.pointerId) return;
    const t = pointer.tap;
    pointer = null;
    if (t) { if (e.type !== 'pointercancel') tap(get(), t); return; }
    const d = draft;
    if (!d || d.t === 'poly') return;
    setDraft(null);
    const o = get();
    let s = d;
    if (d.t === 'pen' || d.t === 'hl' || d.t === 'area') {
      if (pathLen(d.pts) < px(6)) return;
      const idx = simplifyIdx(d.pts, px(1.2));
      const L = pathLen(d.pts);
      const closed = d.pts.length > 8 && dist(d.pts[0], d.pts[d.pts.length - 1]) < Math.max(px(18), L * 0.08) && L > px(80);
      const { pr, ...plain } = d;
      if (o.snap && d.t === 'pen' && !closed && simplify(d.pts, Math.max(px(6), L * 0.04)).length === 2) s = { ...plain, t: 'line', pts: [d.pts[0], d.pts[d.pts.length - 1]] };
      else if (o.snap && d.t === 'pen' && closed) s = { ...plain, t: 'area', pts: simplify(d.pts, Math.max(px(4), L * 0.02)).slice(0, -1) };
      else s = { ...plain, pts: idx.map((i) => d.pts[i]), ...(pr && pr.length === d.pts.length ? { pr: idx.map((i) => pr[i]) } : {}) };
      if (s.t === 'area' && s.pts.length < 3) return;
    } else if (dist(d.pts[0], d.pts[1]) < px(6)) return;
    add(s);
  }
  // finish an open polygon (button / double tap)
  function finish() { closePoly(get().label || undefined); }
  // stop the stroke in progress (e.g. a second finger starts a pinch); an open polygon stays open
  function abort() { pointer = null; if (draft && draft.t !== 'poly') setDraft(null); }
  return { ref, down, move, up, finish, abort, cancel: () => { pointer = null; setDraft(null); }, penSeen: () => penSeen, unit: () => mapUnit(ref.current), draft: () => draft };
}
