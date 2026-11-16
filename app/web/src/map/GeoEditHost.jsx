// The geo editor (ported from ../참고/app) driven by a host toolbar — the prototype 도/서식 편집기's own 펜 도구.
// Lazy chunk (maplibre): screens pass `geoEdit` to AtkMap / DefMap, maps.jsx renders this.
//   tool: 'pen' | 'hl' | 'mark' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'poly' | 'text' | 'symbol' | 'erase' | null
//     pen · hl · rect · text · erase and 기호 points (mark with a point item) are PenPad modes; line · arrow · ellipse(circle) ·
//     poly(polygon) · symbol(unit) and 기호 items drawn as lines / areas (e.g. 주공 축선, 목표) are canvas tools — armed again
//     after each finished shape; the editor rail picking something else calls onRelease()
//   item: the palette item (name) for mark / line / arrow · handleRef.current: the GeoEditor handle + drop(name, x, y)
import { useEffect, useRef } from 'react';
import GeoEditor, { paletteTool, paletteIsPoint } from '@geo/GeoEditor';
import { boundsArea } from './geo.jsx';

const CANVAS = { line: 'line', arrow: 'arrow', ellipse: 'circle', poly: 'polygon', symbol: 'unit' };
const PEN_MODES = new Set(['pen', 'hl', 'rect', 'text', 'pin', 'erase']);
const DASHABLE = new Set(['pen', 'line', 'arrow']);

export default function GeoEditHost({ tool, item, unit, onPlaced, color, width, dash, pressure, snap, palm, readOnly, onRelease, handleRef, fitAll, ...editor }) {
  const inner = useRef(null);
  const armed = useRef(null);
  const canvasOf = () => {
    if (!tool || readOnly) return null;
    if (tool === 'mark') return unit ? null : item && !paletteIsPoint(item) ? paletteTool(item) : null;
    if ((tool === 'line' || tool === 'arrow') && item && !paletteIsPoint(item) && paletteTool(item) !== 'label') return paletteTool(item);
    return CANVAS[tool] || null;
  };
  const canvas = canvasOf();
  useEffect(() => {
    armed.current = canvas;
    if (canvas) inner.current?.setTool(canvas);
    else if (inner.current && !PEN_MODES.has(tool) && tool !== 'mark') inner.current.setTool('select');
  }, [canvas, tool]);
  // the host's handle: the editor's own + 기호 drop from the palette (drag onto the map)
  if (handleRef) {
    handleRef.current = {
      get: () => inner.current,
      undo: () => inner.current?.undo(), redo: () => inner.current?.redo(),
      getValue: () => inner.current?.getValue(),
      drop: (name, x, y) => (!paletteIsPoint(name) ? 'line' : inner.current?.placeAt(x, y, name) ? 'ok' : 'off'),
      // 편제 배치 (전투편성 → 방책도): put a unit at a screen point · find / remove the shapes linked to a 편제 id
      placeUnitAt: (pick, x, y) => !!inner.current?.placeUnitAt(x, y, pick),
      locateOob: (id) => !!inner.current?.locateOob(id),
      removeOob: (id) => inner.current?.removeOob(id) || 0
    };
  }
  const penMode = readOnly ? null : PEN_MODES.has(tool) ? tool : tool === 'mark' && (unit || (item && paletteIsPoint(item))) ? 'mark' : null;
  const pen = { mode: penMode, color: tool === 'hl' ? '#F2D94E' : color, width, dash: !!dash && DASHABLE.has(tool), pressure, snap, palm, mark: unit ? null : item || null, unit: unit || null, onUnitPlaced: onPlaced, nextLabel: !unit && (tool === 'mark' || tool === 'line' || tool === 'arrow') && item ? item : null };
  const onToolChange = (t, finished) => {
    if (t === armed.current) return;
    if (t === 'select' && finished && armed.current) { const a = armed.current; setTimeout(() => inner.current?.setTool(a), 0); return; }
    if (t === 'select' && penMode) return; // a pen mode keeps the canvas on select
    armed.current = null;
    onRelease?.();
  };
  // nothing of its own drawn yet: open on what is shown underneath (상급부대 투명도, other layers)
  //   fitAll (답안 평가 교관 주석): 주석이 있어도 아래 학생 답안까지 모두 보이게 연다 — 주석 쪽으로 크게 확대되어 열렸다
  // 읽기 전용 칸 (제출 답안 · 3 ~ 6단계 지도 칸): 처음 범위 = 그린 것에 맞춤 (상급부대 투명도 빼고) — 미리보기와 같은 규칙
  const fitDrawn = readOnly && !editor.area;
  const drawn = fitDrawn ? boundsArea([editor.value?.shapes || [], ...(editor.reference || []).filter((r) => !String(r.key || '').startsWith('hq:')).map((r) => r.shapes)]) : null;
  const area = editor.area || drawn || (editor.value?.shapes?.length && !fitAll ? null : boundsArea([...(editor.reference || []).map((r) => r.shapes), ...(fitAll && editor.value?.shapes?.length ? [editor.value.shapes] : [])]));
  return <GeoEditor {...editor} area={area} fitArea={!!fitAll || !!drawn} readOnly={readOnly} handleRef={inner} hideSave pen={pen} onToolChange={onToolChange} mapTools height="100%" />;
}
