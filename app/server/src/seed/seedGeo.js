// Demo data on the geo map: the seed's 도/서식 strokes (760×640 map space) placed into a box of the 인제 area as editor
// shapes (line · arrow · polygon · circle · label), so the demo answers show on the real map.
const BOX = { w: 128.12, e: 128.27, n: 37.95, s: 37.86 };
const ll = ([x, y]) => [+(BOX.w + (x / 760) * (BOX.e - BOX.w)).toFixed(6), +(BOX.n - (y / 640) * (BOX.n - BOX.s)).toFixed(6)];
export const DEFAULT_LAYERS = [{ id: 'layer_default', name: '기본', visible: true, opacity: 1 }];
export function toGeo(strokes, prefix = 's') {
  const shapes = [];
  strokes.forEach((s, i) => {
    const id = `${prefix}_${i}`;
    const style = { stroke: s.c, stroke_width: s.w || 2, ...(s.dash ? { stroke_dasharray: '8 6' } : {}) };
    const label = s.label ? { text: s.label, color: s.c } : null;
    const p = (s.pts || []).map(ll);
    if (!p.length) return;
    if (s.t === 'line' || s.t === 'pen' || s.t === 'hl') shapes.push({ id, type: 'line', points: p, style, label, layer: 'layer_default' });
    else if (s.t === 'arrow') shapes.push({ id, type: 'arrow', points: p, style, label, layer: 'layer_default' });
    else if (s.t === 'rect') { const [a, b] = p; shapes.push({ id, type: 'polygon', points: [a, [b[0], a[1]], b, [a[0], b[1]]], style: { ...style, fill: s.c, fill_opacity: 0.12 }, label, layer: 'layer_default' }); }
    else if (s.t === 'ellipse') shapes.push({ id, type: 'circle', points: [p[0], [p[1][0], p[0][1]]], style, label, layer: 'layer_default' });
    else if (s.t === 'poly' || s.t === 'area') shapes.push({ id, type: 'polygon', points: p, style: { ...style, fill: s.c, fill_opacity: 0.12 }, label, layer: 'layer_default' });
    else shapes.push({ id, type: 'label', points: [p[0]], label: { text: s.label || s.sym || '표지', color: s.c }, layer: 'layer_default' });
  });
  return { shapes, layers: DEFAULT_LAYERS };
}
