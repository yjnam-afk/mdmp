// 별지 그림 지도에 맞추기 (과제 출제 › 문제지) — a 투명도 that came in as a picture (HWPX 별지 그림) is laid on the map:
//   tap a point on the picture, then the same place on the map (or type its MGRS) — twice. Two point pairs fix position ·
//   scale · rotation (a similarity transform in the Web Mercator plane, where both the picture and the map are y-down), the
//   picture shows on the map at once (진하기 slider), 저장 → PUT /tasks/:id/hq/geo { sheet, corners, opacity } · 풀기 removes it.
//   Full screen: 가로 = picture | map, 세로 = picture over map. 닫기 without saving keeps what was there.
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../data/api.js';
import { GeoEditorMap } from '../../map/geo.jsx';
import { mgrsToLngLat } from '@geo/lib/utm';
import { C, font } from '../ui.jsx';

const mx = (lng) => (lng + 180) / 360;
const my = (lat) => { const r = (lat * Math.PI) / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
const toLng = (x) => x * 360 - 180;
const toLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
// complex helpers: [re, im]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
// picture px → map corners from two pairs {img: [x, y], map: [lng, lat]}
function cornersOf(pairs, w, h) {
  const [p1, p2] = pairs;
  const P1 = p1.img, P2 = p2.img;
  const Z1 = [mx(p1.map[0]), my(p1.map[1])], Z2 = [mx(p2.map[0]), my(p2.map[1])];
  if (Math.hypot(P2[0] - P1[0], P2[1] - P1[1]) < 5) return null;
  const A = div(sub(Z2, Z1), sub(P2, P1));
  const B = sub(Z1, mul(A, P1));
  return [[0, 0], [w, 0], [w, h], [0, h]].map((c) => { const z = add(mul(A, c), B); return [toLng(z[0]), toLat(z[1])]; });
}
const DOT = ['#BC1B2A', '#1957C2'];

// the map starts at the task's 참조 지도 (MGRS in task.area, e.g. 'MGRS 1:100,000 … 52S DG 32404 68498'); overlays = the
// order's drawn sheets, for orientation
const areaOf = (s) => { const m = /(d{2}[C-X])s*([A-Z]{2})s*(d{3,5})s*(d{3,5})/.exec(String(s || '')); const ll = m && mgrsToLngLat(m.slice(1).join(' ')); return ll ? { center: ll, zoom: 11 } : null; };
export default function GeoRef({ task, sheet, url, geo, overlays = [], onTask, onClose }) {
  const [pairs, setPairs] = useState([]);      // [{ img, map }]
  const [pending, setPending] = useState(null); // { img } waiting for its map point
  const [opacity, setOpacity] = useState(geo?.opacity ?? 0.75);
  const [nat, setNat] = useState(null);         // picture natural size
  const [big, setBig] = useState(false);        // picture at 250 %
  const [mgrs, setMgrs] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const mapRef = useRef(null);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  const done = pairs.length >= 2;
  const corners = useMemo(() => (done && nat ? cornersOf(pairs, nat.w, nat.h) : geo?.corners || null), [done, pairs, nat, geo]);
  const images = useMemo(() => (corners && url ? [{ key: 'georef-' + sheet.id, url, corners, opacity }] : []), [corners, url, opacity, sheet.id]);
  const step = done ? null : pending ? 'map' : 'img';
  const n = pairs.length + 1;

  const putMap = (ll) => {
    const p = pendingRef.current;
    if (!p) return;
    setPairs((x) => [...x, { img: p.img, map: ll }].slice(-2));
    setPending(null); setMgrs(''); setErr('');
  };
  // taps on the map → the pending picture point's partner; the chosen points as dots
  const onMap = (m) => {
    if (mapRef.current === m) return;
    mapRef.current = m;
    if (!m) return;
    m.on('click', (e) => putMap([e.lngLat.lng, e.lngLat.lat]));
  };
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !m.isStyleLoaded?.()) return;
    const data = { type: 'FeatureCollection', features: pairs.map((p, i) => ({ type: 'Feature', properties: { c: DOT[i] }, geometry: { type: 'Point', coordinates: p.map } })) };
    if (m.getSource('georef-pts')) m.getSource('georef-pts').setData(data);
    else {
      m.addSource('georef-pts', { type: 'geojson', data });
      m.addLayer({ id: 'georef-pts', type: 'circle', source: 'georef-pts', paint: { 'circle-radius': 8, 'circle-color': ['get', 'c'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 } });
    }
  }, [pairs]);

  const tapImage = (e) => {
    if (done || !nat) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * nat.w, y = ((e.clientY - r.top) / r.height) * nat.h;
    setPending({ img: [x, y] }); setErr('');
  };
  const typeMgrs = () => {
    const ll = mgrsToLngLat(mgrs);
    if (!ll) { setErr('MGRS 좌표를 읽지 못했습니다 · 예: 52S DG 4400 6200'); return; }
    putMap(ll);
  };
  const save = async (clear = false) => {
    setBusy(true); setErr('');
    try { onTask(await api.put(`/tasks/${task.id}/hq/geo`, clear ? { sheet: sheet.id, corners: null } : { sheet: sheet.id, corners, opacity })); onClose(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const btn = (primary) => ({ height: 44, padding: '0 14px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: font, border: primary ? 'none' : '1px solid #D1D6DB', background: primary ? C.green : 'transparent', color: primary ? '#FFFFFF' : '#191F28' });
  const tip = step === 'img' ? `점 ${n} · 그림에서 누르기 (격자 교차점 · 뚜렷한 지점)` : step === 'map' ? `점 ${n} · 지도에서 같은 곳을 누르거나 MGRS 입력` : corners ? '맞춤 · 진하기 조절 후 저장' : '';

  return (
    <div role="dialog" aria-label={`지도에 맞추기 · ${sheet.title}`} style={{ position: 'fixed', inset: 0, zIndex: 70, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', minHeight: 64, flex: 'none', boxSizing: 'border-box', padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#FFFFFF', color: '#191F28' }}>
        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: '1 1 220px' }}>
          <span style={{ fontSize: 12, color: '#6B7684' }}>지도에 맞추기 · {sheet.title}</span>
          <span role="status" style={{ fontSize: 15, fontWeight: 700, color: err ? '#FEAFB4' : '#FFBD51' }}>{err || tip}</span>
        </span>
        {corners && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>진하기
            <input type="range" min="0.2" max="1" step="0.05" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} style={{ width: 120 }} aria-label="진하기" />
          </label>
        )}
        {(pairs.length > 0 || pending) && <button style={btn(false)} onClick={() => { setPairs([]); setPending(null); setErr(''); }}>다시</button>}
        {geo && <button style={btn(false)} disabled={busy} onClick={() => save(true)}>풀기</button>}
        <button style={btn(true)} disabled={busy || !corners || (!done && !geo)} onClick={() => save(false)}>{busy ? '저장 중…' : '저장'}</button>
        <button style={btn(false)} onClick={onClose} aria-label="닫기">✕ 닫기</button>
      </header>
      <div className="georef-split" style={{ flex: 1, minHeight: 0, display: 'flex', gap: 8, padding: 8 }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6, background: '#FFFFFF', borderRadius: 12, border: `1px solid ${C.line}`, padding: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: C.sub }}>
            <span style={{ flex: 1 }}>그림 · {sheet.title}</span>
            <button type="button" onClick={() => setBig(!big)} style={{ height: 36, padding: '0 10px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 13, cursor: 'pointer' }}>{big ? '그림 맞춤' : '그림 크게'}</button>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
            <div style={{ position: 'relative', width: big ? '250%' : '100%', cursor: done ? 'default' : 'crosshair' }}>
              <img src={url} alt={sheet.title} draggable={false} onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} onClick={tapImage}
                style={{ display: 'block', width: '100%', height: 'auto', userSelect: 'none' }} />
              {nat && [...pairs.map((p) => p.img), ...(pending ? [pending.img] : [])].map((p, i) => (
                <span key={i} aria-hidden="true" style={{ position: 'absolute', left: `${(p[0] / nat.w) * 100}%`, top: `${(p[1] / nat.h) * 100}%`, width: 18, height: 18, marginLeft: -9, marginTop: -9, borderRadius: '50%', background: DOT[i], border: '3px solid #FFFFFF', boxShadow: '0 0 0 1px rgba(0,0,0,.4)', color: '#FFFFFF', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>{i + 1}</span>
              ))}
            </div>
          </div>
        </div>
        <div style={{ flex: 1.2, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ flex: 1, minHeight: 0, borderRadius: 12, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>
            <GeoEditorMap key={'georef' + sheet.id} overlays={overlays} area={corners ? null : areaOf(task.area)} images={images} onMap={onMap} height="100%" chip="지도에 맞추기" docKey={'georef' + task.id + sheet.id} label="지도" />
          </div>
          {step === 'map' && (
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={mgrs} onChange={(e) => setMgrs(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') typeMgrs(); }} placeholder="또는 MGRS · 예: 52S DG 4400 6200" aria-label="MGRS 좌표"
                style={{ flex: 1, minWidth: 0, height: 44, boxSizing: 'border-box', padding: '0 12px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 15, fontFamily: "'IBM Plex Mono', monospace" }} />
              <button type="button" onClick={typeMgrs} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>넣기</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
