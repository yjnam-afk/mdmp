// Drawn objects of a 도/서식 over the operation map — an SVG in the same 760×640 map space as the prototype map
// (viewBox 0 0 760 640, xMidYMid slice), laid over it. Stroke shape:
//   { t: 'pen'|'line'|'arrow'|'rect'|'ellipse'|'poly'|'area'|'text'|'symbol'|'pin'|'hl', pts: [[x,y]…], c: color, w: width,
//     dash?: bool, label?: text, sym?: palette item, pr?: [pressure 0–1 per point] (pen / hl drawn with a pen) }
//   pen/hl: freehand points · line/arrow: polyline (arrow head at the end) · rect/ellipse: 2 corners (ellipse = center + corner)
//   poly/area: closed polygon · text: label at pts[0] · symbol: palette item at pts[0] (glyph picked from the item name:
//   unit frame with branch mark, 적 → diamond, CP flag, OP triangle, target, area, obstacle …) · pin: memo pin (instructor)
import { Fragment } from 'react';

export const VIEW = { w: 760, h: 640 };
const ptsAttr = (pts) => pts.map((p) => p.join(',')).join(' ');
const ENEMY = /^적 |적 부대|적 진지|위협/;

// palette item name → glyph kind (first match wins)
const GLYPHS = [
  [/보급로|축선|접근로|경로|우회로|이동/, 'axis'],
  [/지휘통제선|통신망|협조선|FSCL|FEBA|개시선|통제선|전초선|^PL/, 'pl'],
  [/지휘소|CP$|^CP/, 'cp'],
  [/관측소|^OP/, 'op'],
  [/표적|TRP/, 'target'],
  [/결심점|^DP/, 'dp'],
  [/NAI|TAI|^EA|감시|사격지역|보호지역|위협범위|경계지역|주방어지역|목표|집결지|돌파구/, 'area'],
  [/지뢰|대전차지대/, 'mine'],
  [/철조망|장애물|도로차단/, 'wire'],
  [/개척/, 'gap'],
  [/연막/, 'smoke'],
  [/센서/, 'sensor'],
  [/우선순위/, 'prio'],
  [/의무/, 'med'],
  [/포로/, 'epw'],
  [/보급|탄약|정비/, 'sust'],
  [/통신|중계/, 'sig'],
  [/방공/, 'ad'],
  [/포병|박격포|저지사격|지원화력/, 'arty'],
  [/진지/, 'pos'],
  [/기계화/, 'mech'],
  [/기갑|전차/, 'armor'],
  [/공병/, 'eng'],
  [/정찰|경계부대/, 'recon']
];
export const glyphOf = (name) => (GLYPHS.find(([re]) => re.test(name || '')) || [null, 'unit'])[1];
const FRAMED = new Set(['unit', 'mech', 'armor', 'eng', 'recon', 'med', 'sust', 'sig', 'ad', 'arty', 'epw']);

// branch mark inside a unit frame (friendly rect 32×20 / enemy diamond)
function mark(kind, x, y, c, en) {
  const h = en ? 7 : 10, w = en ? 7 : 16;
  switch (kind) {
    case 'unit': return <path d={`M${x - w} ${y - h} L${x + w} ${y + h} M${x + w} ${y - h} L${x - w} ${y + h}`} stroke={c} strokeWidth="1.2" />;
    case 'mech': return <><path d={`M${x - w} ${y - h} L${x + w} ${y + h} M${x + w} ${y - h} L${x - w} ${y + h}`} stroke={c} strokeWidth="1.2" /><ellipse cx={x} cy={y} rx="8" ry="5" fill="none" stroke={c} strokeWidth="1.4" /></>;
    case 'armor': return <ellipse cx={x} cy={y} rx="9" ry="5" fill="none" stroke={c} strokeWidth="1.6" />;
    case 'arty': return <circle cx={x} cy={y} r="3.5" fill={c} />;
    case 'eng': return <path d={`M${x - 8} ${y + 4} V${y - 4} H${x + 8} V${y + 4} M${x} ${y - 4} V${y + 2}`} fill="none" stroke={c} strokeWidth="1.5" />;
    case 'recon': return <path d={`M${x - w} ${y + h} L${x + w} ${y - h}`} stroke={c} strokeWidth="1.2" />;
    case 'med': return <path d={`M${x} ${y - 7} V${y + 7} M${x - 7} ${y} H${x + 7}`} stroke={c} strokeWidth="2" />;
    case 'sust': return <path d={`M${x - (en ? 7 : 16)} ${y + 4} H${x + (en ? 7 : 16)}`} stroke={c} strokeWidth="1.6" />;
    case 'sig': return <path d={`M${x - 10} ${y - 5} L${x - 2} ${y + 4} L${x + 2} ${y - 4} L${x + 10} ${y + 5}`} fill="none" stroke={c} strokeWidth="1.4" />;
    case 'ad': return <path d={`M${x - 10} ${y + (en ? 5 : 9)} Q${x} ${y - 8} ${x + 10} ${y + (en ? 5 : 9)}`} fill="none" stroke={c} strokeWidth="1.4" />;
    case 'epw': return <text x={x} y={y + 4} textAnchor="middle" fontSize="9" fontWeight="700" fill={c}>EPW</text>;
    default: return null;
  }
}

// a palette item drawn at x, y (also used for the palette / library previews)
export function SymbolGlyph({ x, y, c, sym, label, dash }) {
  const kind = glyphOf(sym || label);
  const en = ENEMY.test(sym || label || '') || c === '#B3261E';
  const d = dash ? '4 3' : undefined;
  if (FRAMED.has(kind)) {
    return en ? <><polygon points={`${x},${y - 14} ${x + 14},${y} ${x},${y + 14} ${x - 14},${y}`} fill="#F6D5D1" stroke={c} strokeWidth="2" strokeDasharray={d} />{mark(kind, x, y, c, true)}</>
      : <><rect x={x - 16} y={y - 10} width="32" height="20" fill="#FFFFFF" stroke={c} strokeWidth="2" strokeDasharray={d} />{mark(kind, x, y, c, false)}</>;
  }
  const s = { stroke: c, strokeWidth: 2, fill: 'none' };
  switch (kind) {
    case 'cp': return <><path d={`M${x - 14} ${y + 14} V${y - 14}`} {...s} /><rect x={x - 14} y={y - 14} width="28" height="16" fill="#FFFFFF" stroke={c} strokeWidth="2" strokeDasharray={/예비/.test(sym || label || '') ? '4 3' : d} /><text x={x} y={y - 2} textAnchor="middle" fontSize="9" fontWeight="700" fill={c}>CP</text></>;
    case 'op': return <><polygon points={`${x},${y - 12} ${x + 12},${y + 9} ${x - 12},${y + 9}`} fill="#FFFFFF" stroke={c} strokeWidth="2" /><circle cx={x} cy={y + 2} r="2" fill={c} /></>;
    case 'target': return <><circle cx={x} cy={y} r="9" {...s} /><path d={`M${x - 14} ${y} H${x + 14} M${x} ${y - 14} V${y + 14}`} stroke={c} strokeWidth="1.5" /></>;
    case 'dp': return <><circle cx={x} cy={y} r="11" fill="#FFFFFF" stroke={c} strokeWidth="2" /><text x={x} y={y + 3.5} textAnchor="middle" fontSize="9" fontWeight="700" fill={c}>DP</text></>;
    case 'area': return <ellipse cx={x} cy={y} rx="22" ry="13" fill={c} fillOpacity="0.1" stroke={c} strokeWidth="2" strokeDasharray="5 3" />;
    case 'mine': return <><rect x={x - 16} y={y - 9} width="32" height="18" fill="#FFFFFF" stroke={c} strokeWidth="2" />{[-8, 0, 8].map((k) => <circle key={k} cx={x + k} cy={y} r="2.6" fill={c} />)}</>;
    case 'wire': return <path d={`M${x - 18} ${y + 5} L${x - 12} ${y - 5} L${x - 6} ${y + 5} L${x} ${y - 5} L${x + 6} ${y + 5} L${x + 12} ${y - 5} L${x + 18} ${y + 5}`} {...s} />;
    case 'gap': return <path d={`M${x - 10} ${y - 12} Q${x - 3} ${y} ${x - 10} ${y + 12} M${x + 10} ${y - 12} Q${x + 3} ${y} ${x + 10} ${y + 12}`} {...s} />;
    case 'smoke': return <>{[-9, 0, 9].map((k) => <circle key={k} cx={x + k} cy={y + (k ? 2 : -3)} r="7" fill="#FFFFFF" fillOpacity="0.7" stroke={c} strokeWidth="1.5" />)}</>;
    case 'sensor': return <><circle cx={x} cy={y + 4} r="4" fill={c} /><path d={`M${x - 8} ${y - 2} Q${x} ${y - 10} ${x + 8} ${y - 2} M${x - 12} ${y - 6} Q${x} ${y - 16} ${x + 12} ${y - 6}`} {...s} strokeWidth="1.5" /></>;
    case 'prio': return <><circle cx={x} cy={y} r="10" fill={c} /><text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">1</text></>;
    case 'pos': return <path d={`M${x - 15} ${y - 9} V${y + 7} H${x + 15} V${y - 9} M${x - 15} ${y - 2} h-4 M${x + 15} ${y - 2} h4`} {...s} strokeDasharray={en ? '4 3' : d} />;
    case 'axis': return <><path d={`M${x - 18} ${y + 8} L${x + 12} ${y - 6}`} {...s} strokeWidth="3" strokeDasharray={d} /><path d={`M${x + 18} ${y - 9} L${x + 6} ${y - 10} L${x + 11} ${y - 1} Z`} fill={c} /></>;
    case 'pl': return <path d={`M${x - 22} ${y} H${x + 22}`} {...s} strokeWidth="2.5" strokeDasharray="7 4" />;
    default: return null;
  }
}

// freehand drawn with pressure → segments of varying width
function pressured(p, pr, c, w, extra) {
  const out = [];
  for (let i = 1; i < p.length; i++) {
    const k = 0.35 + 1.3 * ((pr[i - 1] + pr[i]) / 2);
    out.push(<line key={i} x1={p[i - 1][0]} y1={p[i - 1][1]} x2={p[i][0]} y2={p[i][1]} stroke={c} strokeWidth={Math.max(0.6, w * k)} strokeLinecap="round" {...extra} />);
  }
  return <g>{out}</g>;
}

export function StrokeShape({ s, i, sel }) {
  const c = s.c || '#1A211D', w = s.w || 3;
  const dash = s.dash ? `${w * 3} ${w * 2}` : undefined;
  const p = s.pts || [];
  const mk = `mk-${c.replace('#', '')}`;
  const common = { stroke: c, strokeWidth: w, fill: 'none', strokeDasharray: dash, strokeLinecap: 'round', strokeLinejoin: 'round' };
  const label = s.label && p.length ? (
    <text x={p[s.t === 'rect' || s.t === 'ellipse' ? 0 : p.length - 1][0] + 6} y={p[s.t === 'rect' || s.t === 'ellipse' ? 0 : p.length - 1][1] - 6} fontSize="12" fontWeight="700" fill={c} stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{s.label}</text>
  ) : null;
  const withPr = Array.isArray(s.pr) && s.pr.length === p.length && p.length > 1;
  let shape = null;
  switch (s.t) {
    case 'pen': shape = withPr ? pressured(p, s.pr, c, w) : <polyline points={ptsAttr(p)} {...common} />; break;
    case 'hl': shape = withPr ? pressured(p, s.pr, '#F2D94E', Math.max(10, w * 3), { strokeOpacity: 0.55 }) : <polyline points={ptsAttr(p)} {...common} stroke="#F2D94E" strokeWidth={Math.max(10, w * 3)} strokeOpacity="0.55" />; break;
    case 'line': shape = <polyline points={ptsAttr(p)} {...common} />; break;
    case 'arrow': shape = <polyline points={ptsAttr(p)} {...common} markerEnd={`url(#${mk})`} />; break;
    case 'rect': if (p.length >= 2) shape = <rect x={Math.min(p[0][0], p[1][0])} y={Math.min(p[0][1], p[1][1])} width={Math.abs(p[1][0] - p[0][0])} height={Math.abs(p[1][1] - p[0][1])} {...common} fill={c} fillOpacity="0.08" />; break;
    case 'ellipse': if (p.length >= 2) shape = <ellipse cx={p[0][0]} cy={p[0][1]} rx={Math.abs(p[1][0] - p[0][0])} ry={Math.abs(p[1][1] - p[0][1])} {...common} />; break;
    case 'poly': shape = <polygon points={ptsAttr(p)} {...common} fill={c} fillOpacity="0.1" />; break;
    case 'area': shape = <polygon points={ptsAttr(p)} {...common} fill={c} fillOpacity="0.1" />; break;
    case 'text': return p.length ? (
      <g data-i={i}>
        <text x={p[0][0]} y={p[0][1]} fontSize="14" fontWeight="700" fill={c} stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{s.label || ''}</text>
        {sel && <circle cx={p[0][0]} cy={p[0][1]} r="16" fill="none" stroke="#E9C46A" strokeWidth="2" strokeDasharray="4 3" />}
      </g>
    ) : null;
    case 'symbol': {
      if (!p.length) return null;
      const [x, y] = p[0];
      return (
        <g data-i={i}>
          <SymbolGlyph x={x} y={y} c={c} sym={s.sym} label={s.label} dash={s.dash} />
          <text x={x} y={y + 28} textAnchor="middle" fontSize="11" fontWeight="700" fill={c} stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{s.label || s.sym || ''}</text>
          {sel && <rect x={x - 22} y={y - 18} width="44" height="52" fill="none" stroke="#E9C46A" strokeWidth="2" strokeDasharray="4 3" />}
        </g>
      );
    }
    case 'pin': {
      if (!p.length) return null;
      const [x, y] = p[0];
      return (
        <g data-i={i}>
          <circle cx={x} cy={y - 12} r="10" fill={c} stroke="#FFFFFF" strokeWidth="2" />
          <path d={`M${x} ${y} L${x - 6} ${y - 6} L${x + 6} ${y - 6} Z`} fill={c} />
          <text x={x} y={y - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">{s.n ?? ''}</text>
          {s.label && <text x={x + 14} y={y - 8} fontSize="12" fontWeight="700" fill={c} stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">{s.label}</text>}
        </g>
      );
    }
    default: return null;
  }
  return (
    <g data-i={i}>
      {shape}
      {label}
      {sel && p.length > 0 && <polyline points={ptsAttr(p)} fill="none" stroke="#E9C46A" strokeWidth={w + 6} strokeOpacity="0.45" />}
    </g>
  );
}

// arrow-head marker for one color (id mk-<hex>)
export const ArrowMarker = ({ c }) => (
  <marker id={`mk-${c.replace('#', '')}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill={c} /></marker>
);
// all arrow-head colors used by a set of strokes
function markers(list) {
  const cs = new Set(list.filter((s) => s.t === 'arrow').map((s) => s.c || '#1A211D'));
  return [...cs].map((c) => <ArrowMarker key={c} c={c} />);
}

// layers: [{ key, strokes, opacity }] drawn in order; children: extra svg content (drafts, handles)
export default function Strokes({ layers = [], children, style, svgRef, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, selected }) {
  const flat = layers.flatMap((l) => l.strokes || []);
  return (
    <svg ref={svgRef} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="xMidYMid slice" width="100%" height="100%"
      style={{ position: 'absolute', left: 0, top: 0, display: 'block', fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", ...style }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
      <defs>{markers(flat)}</defs>
      {layers.map((l) => (
        <g key={l.key} opacity={l.opacity ?? 1} style={l.hidden ? { display: 'none' } : undefined}>
          {(l.strokes || []).map((s, i) => <Fragment key={i}><StrokeShape s={s} i={i} sel={l.editable && selected === i} /></Fragment>)}
        </g>
      ))}
      {children}
    </svg>
  );
}

// screen point (client) → map coordinates of a Strokes svg (accounts for the slice scaling and CSS transforms — zoom /
// rotation — of its ancestors, since getScreenCTM includes them)
export function toMap(svg, clientX, clientY) {
  if (!svg) return [0, 0];
  const pt = svg.createSVGPoint();
  pt.x = clientX; pt.y = clientY;
  const m = svg.getScreenCTM();
  if (!m) return [0, 0];
  const r = pt.matrixTransform(m.inverse());
  return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10];
}
