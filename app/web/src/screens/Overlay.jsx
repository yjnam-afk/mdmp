// 도/서식 편집기 (Overlay / DefOverlay) — the student draws a 도/서식 on the geo map (the overlay editor ported from
// ../참고/app, map/GeoEditHost.jsx in the prototype's map box) with the prototype's own toolbar:
//   유형 탭 · 연결 방책 (공통 · 방책 n from steps.coa.coas) → which 도/서식 (layer, coa) is edited; ?layer=&coa= opens one
//   펜 필기 · 기호 · 선·화살표 · 영역 · 지우개 / 굵기 / 필압 · 자동 정리 · 손바닥 방지 / 그림도구 / 기호 팔레트 (tap arms ·
//   drag onto the map places) / 되돌리기 · 다시 → the editor (pen modes and canvas tools); 확대 · 회전 · 맞춤 are the editor's
//   own map tools. 함께 보이기 → other layers' latest drawings + 상급부대 투명도 as locked reference layers.
//   자동 저장: every change is kept on this device at once and saved to the server a moment later as the open 자동 저장
//   version (POST overlays {format:'geo', auto:true}); 「방책 n에 저장」 fixes it as the COA's 도/서식 (a numbered version; the next change starts a new one).
//   적 방책: given by the instructor (상급부대 투명도 · 정보 부록) — shown read-only, nothing to draw.
import { useEffect, useState } from 'react';
import { register } from './registry.jsx';
import GenOverlay from './gen/Overlay.jsx';
import GenDefOverlay from './gen/DefOverlay.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';
import { layerData, DEFAULT_AREA } from './maps.jsx';
import { hqBundle, enemySheets } from '../data/hq.js';
import { hqOverlays, boundsArea } from '../map/geo.jsx';
import { LAYER_COLOR, TAB_NAME } from '../map/layers.js';
import { MAP_LAYERS, LAYER_COUNTS } from '../../../shared/mdmp.js';
import { api, hhmm, mdhm } from '../data/api.js';
import { orgUnitsOf, sidcOf, symOf, treeRows, Sym } from './TaskOrg.jsx';

export { LAYER_COLOR, TAB_NAME };
const TITLE = { enemy: '적 상황 (교관 제공)', friendly: '기동 방책도', intel: '정보', fire: '화력', obstacle: '방호', sustain: '지속지원', c2: '지휘통제' };
export const coaLabel = (c) => (c === 'common' ? '공통' : `방책 ${c}`);
export const defaultName = (layer, coa) => (layer === 'enemy' ? TITLE.enemy : `${TITLE[layer]} (${coaLabel(coa)})`);
export const coasOf = (sub) => { const c = sub?.steps?.coa?.coas; return Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; };
export const versionsOf = (overlays, layer, coa) => (overlays || []).filter((o) => o.layer === layer && String(o.coa) === String(coa)).sort((a, b) => b.version - a.version || b.id - a.id);
export const when = (iso) => { if (!iso) return '—'; const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? hhmm(iso) : mdhm(iso); };
const isGeo = (o) => !!o && o.format === 'geo';
// changes not yet on the server, kept on this device per (answer, layer, coa)
const DKEY = (sid, layer, coa) => `mdmp.ovgeo.${sid}.${layer}.${coa}`;
export function readDraft(sid, layer, coa) {
  try { const x = JSON.parse(localStorage.getItem(DKEY(sid, layer, coa)) || 'null'); return x && Array.isArray(x.shapes) ? x : null; } catch { return null; }
}
const writeDraft = (sid, layer, coa, d) => { try { localStorage.setItem(DKEY(sid, layer, coa), JSON.stringify(d)); } catch { /* storage full / blocked */ } };
export const dropDraft = (sid, layer, coa) => { try { localStorage.removeItem(DKEY(sid, layer, coa)); } catch { /* blocked */ } };
const sameGeo = (a, b) => JSON.stringify([a?.shapes || [], a?.layers || []]) === JSON.stringify([b?.shapes || [], b?.layers || []]);

// the prototype's 기호 팔레트 per layer (same lists as the prototype screens)
export const PALETTE = {
  atk: {
    enemy: ['적 부대', '적 진지', '접근로', '예비대', '위협범위', '적 장애물'],
    friendly: ['공격개시선', '주공 축선', '조공 축선', '통제선', '목표', '예비대', '집결지', '돌파구'],
    intel: ['관측소', '정찰경로', 'NAI', '감시구역', '결심점', '센서'],
    fire: ['표적', '사격지역', '협조선', '포병진지', '우선순위', '연막'],
    obstacle: ['지뢰지대', '개척지점', '우회로', '방공 엄호', '대비진지', '보호지역'],
    sustain: ['보급소', '의무지원소', '정비소', '보급로', '탄약보급점', '포로수집소'],
    c2: ['지휘소', '예비지휘소', '통신중계', '지휘통제선', '통신망', 'CP 이동경로']
  },
  def: {
    enemy: ['적 부대', '적 접근로', '공격개시선', '적 예비대', '위협범위', '적 지원화력'],
    friendly: ['전초선', 'FEBA', '전투진지', '예비진지', '역습축선', '경계부대', '경계지역', '주방어지역'],
    intel: ['관측소', '경계 감시', 'NAI', 'TAI', '결심점', '센서'],
    fire: ['EA', '저지사격', 'TRP', '포병진지', '우선순위', '연막'],
    obstacle: ['지뢰지대', '대전차지대', '철조망', '도로차단', '방공 엄호', '보호지역'],
    sustain: ['보급소', '의무지원소', '정비소', '보급로', '탄약보급점', '경로 통제'],
    c2: ['지휘소', '예비지휘소', '통신중계', '지휘통제선', '통신망', 'CP 이동경로']
  }
};
const WIDTHS = [2, 3, 5];
// 길게 누르기 (터치 · 펜 500ms) · 마우스 오른쪽 단추 → onLong, 짧게 → onTap (모바일 탭의 길게 누르기 메뉴)
function longPress(onLong, onTap) {
  let t = null, fired = false;
  const clear = () => { if (t) { clearTimeout(t); t = null; } };
  return {
    onPointerDown: (e) => { fired = false; clear(); if (e.button > 0) return; t = setTimeout(() => { fired = true; t = null; onLong(); }, 500); },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onClick: () => { if (fired) { fired = false; return; } onTap(); },
    onContextMenu: (e) => { e.preventDefault(); clear(); fired = true; onLong(); }
  };
}
const DRAW = [['line', '선'], ['arrow', '화살표'], ['rect', '사각형'], ['ellipse', '원 · 타원'], ['poly', '다각형'], ['text', '문자'], ['symbol', '군대부호 라이브러리']];
const MODE_TOOL = { pen: 'pen', symbol: 'mark', line: 'line', area: 'poly', erase: 'erase' };
const MODE_OF = { line: 'line', arrow: 'line', rect: 'area', ellipse: 'area', poly: 'area', text: 'symbol', symbol: 'symbol' };
const colorFor = (layer) => LAYER_COLOR[layer] || '#191F28';
const AUTOSAVE_MS = 1500;

// ── document (layer, coa): latest saved geo version, or this device's unsent changes on top of it
function loadDoc(ctx, layer, coa) {
  const { sub, readOnly } = ctx;
  const latest = versionsOf(sub.overlays, layer, coa)[0] || null;
  const base = isGeo(latest) ? { shapes: latest.shapes || [], layers: latest.layers || [], name: latest.name || '' } : { shapes: [], layers: [], name: '' };
  const d = readOnly || layer === 'enemy' ? null : readDraft(sub.id, layer, coa);
  if (d && (!sameGeo(d, base) || (d.name || '') !== (base.name || ''))) return { value: { shapes: d.shapes, layers: d.layers || [], name: d.name || '' }, name: d.name || '', count: d.shapes.length, pending: true };
  if (d) dropDraft(sub.id, layer, coa);
  return { value: base, name: base.name, count: base.shapes.length, pending: false };
}

// ── 자동 저장
async function saveNow(self, manual) {
  const ed = self.ed;
  clearTimeout(ed.timer); ed.timer = 0;
  const { store, sub, readOnly } = self.context;
  const s = self.state;
  if (readOnly || s.type === 'enemy') return;
  const layer = s.type, coa = s.coa, name = String(s.name || '').trim();
  const v = ed.handle.current?.getValue() || ed.last || s.value;
  const latest = versionsOf(sub.overlays, layer, coa)[0];
  if (!manual && !s.pending && !ed.changed) return;
  if (!v.shapes.length && !latest) { ed.changed = false; dropDraft(sub.id, layer, coa); self.setState({ pending: false }); return; }
  ed.changed = false;
  self.setState({ saving: true, msg: '' });
  try {
    const o = await store.saveOverlay({ layer, coa, name, format: 'geo', shapes: v.shapes, layers: v.layers, auto: !manual });
    if (!ed.changed) dropDraft(sub.id, layer, coa);
    if (self.state.type === layer && self.state.coa === coa) self.setState({ saving: false, pending: ed.changed, savedAt: o.createdAt, msg: manual ? `${coa === 'common' ? '공통 도/서식' : `방책 ${coa}`}의 ${TAB_NAME[layer]} 도/서식으로 저장했습니다 (v${o.version})` : '' });
    else self.setState({ saving: false });
  } catch (e) {
    ed.changed = true;
    self.setState({ saving: false, msg: `서버에 저장하지 못했습니다 · ${e.message} · 그린 내용은 이 단말에 남아 있고 다시 저장합니다` });
    clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), 8000);
  }
}
function changed(self, json) {
  const ed = self.ed, s = self.state, { sub, readOnly } = self.context;
  if (readOnly || s.type === 'enemy') return;
  ed.last = { shapes: json.shapes, layers: json.layers };
  ed.changed = true;
  writeDraft(sub.id, s.type, s.coa, { shapes: json.shapes, layers: json.layers, name: s.name, at: new Date().toISOString() });
  clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS);
}
function flush(self) { if (self.ed?.timer || self.ed?.changed) saveNow(self, false); }

function switchDoc(self, layer, coaWanted) {
  const ctx = self.context, s = self.state;
  const coas = coasOf(ctx.sub);
  const coa = layer === 'enemy' ? 'common' : coaWanted ?? (s.type === 'enemy' ? coas[0] || '1' : s.coa);
  if (layer === s.type && coa === s.coa) return;
  flush(self);
  self.ed.last = null; self.ed.changed = false;
  const doc = loadDoc(ctx, layer, coa);
  self.setState({ type: layer, coa, ...doc, nonce: s.nonce + 1, sym: layer === s.type ? s.sym : 0, msg: '', canUndo: [false, false], pick: null, pv: null });
  if (ctx.mapPane && ctx.mapPane.onLayer) ctx.mapPane.onLayer(layer); // 지도 칸: 칸이 띄운 층과 맞춘다
}
function restore(self, o) {
  if (self.context.readOnly || !isGeo(o)) return;
  const value = { shapes: o.shapes || [], layers: o.layers || [], name: o.name || '' };
  self.ed.last = value; self.ed.changed = true;
  self.setState({ value, name: value.name, count: value.shapes.length, nonce: self.state.nonce + 1, msg: `v${o.version}을(를) 불러왔습니다 · 자동 저장됩니다` });
  clearTimeout(self.ed.timer); self.ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS);
}

// palette item dragged onto the map (a short tap only picks it)
function startDrag(self, e, i, name) {
  if (self.context.readOnly || (e.button !== undefined && e.button > 0)) return;
  const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  let moved = false;
  const mv = (ev) => { if (ev.pointerId !== id) return; if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) moved = true; if (moved) self.setState({ ghost: { x: ev.clientX, y: ev.clientY, name } }); };
  const end = (ev) => {
    if (ev.pointerId !== id) return;
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
    if (!moved) return;
    self.ed.dragAt = Date.now();
    self.setState({ ghost: null });
    if (ev.type !== 'pointerup') return;
    const r = self.ed.handle.current?.drop(name, ev.clientX, ev.clientY);
    if (r === 'line') self.setState({ sym: i, mode: self.state.mode === 'symbol' ? 'symbol' : 'line', dt: null, msg: `「${name}」은(는) 지도에 점을 차례로 찍어 그립니다` });
    else if (r === 'off') self.setState({ msg: '기호는 지도 위에 놓아야 합니다.' });
    else self.setState({ sym: i });
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
}

// 편제 판 (aetem BlueOrbatPanel · 아군 편제 배치 도크): 이 방책의 전투편성 부대를 지도에 놓는다 — 「배치」 누르고 지도를 누르면 그 자리에
//   (부호는 전투편성의 제대 · 병과 · 본부, 라벨은 부대명, 도형에 oobId 링크) · 놓인 부대는 「재배치」 (지우고 다시) · 줄을 누르면 지도가 그 부대로 ·
//   「미배치 모두 놓기」 는 남은 부대를 지도 가운데에 격자로 놓는다 (학생이 「선택」 으로 옮긴다 — 교관 2026-10-29 「편제가 기본적으로 방책에 뿌려져야」)
function pickOf(u, by) {
  const p = u.parent && by.get(u.parent);
  return { id: u.id, sidc: sidcOf(u), name: u.name || '', higher_formation: p && p.name ? p.name : undefined };
}
function OobPanel({ self, org, placed, ro, coa }) {
  const s = self.state, ed = self.ed;
  const units = org.units || [];
  const by = new Map(units.map((u) => [u.id, u]));
  const rows = treeRows(units, []);
  const nPlaced = units.filter((u) => placed[u.id]).length;
  const unplaced = units.filter((u) => !placed[u.id]);
  const arm = (u) => { if (ro) return; const p = pickOf(u, by); self.setState({ pick: p, dt: null, msg: `「${p.name || '부대'}」 · 지도를 눌러 놓습니다` }); };
  const rearm = (u) => { if (ro) return; ed.handle.current?.removeOob(u.id); arm(u); };
  const locate = (u) => { ed.handle.current?.locateOob(u.id); };
  const placeAll = () => {
    const el = self._mapEl && self._mapEl.querySelector('.maplibregl-map'), h = ed.handle.current;
    if (ro || !el || !h || !unplaced.length) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width * 0.55, cy = r.top + r.height * 0.5, cols = Math.min(4, unplaced.length);
    let n = 0;
    unplaced.forEach((u, i) => { const col = i % cols, row = Math.floor(i / cols); if (h.placeUnitAt(pickOf(u, by), cx + (col - (cols - 1) / 2) * 96, cy + (row - Math.floor((unplaced.length - 1) / cols) / 2) * 84)) n++; });
    self.setState({ pick: null, msg: `${n}개 부대를 지도 가운데에 놓았습니다 · 「선택」 으로 끌어 제자리에 옮기세요` });
  };
  const btn = { height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', flex: 'none' };
  const src = org.source === 'draft' ? '미저장 편집' : org.source === 'saved' ? `v${org.version}` : '기본 편성';
  return (
    <div className="ov-oob ov-dark" role="region" aria-label="편제 배치" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, boxSizing: 'border-box', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', fontFamily: 'inherit', color: C.ink }}>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderBottom: `1px solid ${C.line}`, fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}><b style={{ fontSize: 13, color: C.ink }}>{coaLabel(coa)}</b> · {src} · 배치 {nPlaced}/{units.length}</div>
        {ro ? <div style={{ padding: '6px 12px', fontSize: 12, color: C.sub, lineHeight: 1.4, borderBottom: `1px solid ${C.line}` }}>제출한 답안 · 보기 전용</div> : null}
        <div style={{ flex: 'none', display: 'flex', gap: 6, padding: '6px 10px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
          {!ro && <button type="button" onClick={placeAll} disabled={!unplaced.length} style={{ ...btn, opacity: unplaced.length ? 1 : 0.45 }}>미배치 모두 놓기{unplaced.length ? ` (${unplaced.length})` : ''}</button>}
        </div>
        {/* 목록만 스크롤 — 세로 화면 시트에서 마지막 줄 (화기중대 · 포병 「+배치」) 까지 닿게 (minHeight 0) */}
        <div role="list" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '4px 4px 16px' }}>
          {rows.map((r) => {
            const u = r.u, n = placed[u.id] || 0, armed = s.pick && s.pick.id === u.id, sy = symOf(u);
            return (
              <div key={u.id} role="listitem" data-oob={u.id} data-on={armed ? 1 : 0} onClick={() => { if (n) locate(u); }} title={n ? '지도의 이 부대로' : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 48, padding: `2px 6px 2px ${6 + r.depth * 14}px`, borderRadius: 8, background: armed ? '#E8F3FF' : 'transparent', cursor: n ? 'pointer' : 'default' }}>
                <Sym sidc={sidcOf(u)} size={28} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: n ? C.ink : C.sub }}>{u.name || '(부대명)'}</span>
                  <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}>{sy.hq ? '지휘소 · ' : ''}{u.role || ''}{n > 1 ? ` · 배치 ${n}` : ''}</span>
                </span>
                {!ro && <button type="button" onClick={(e) => { e.stopPropagation(); (n ? rearm : arm)(u); }} aria-pressed={!!armed}
                  style={{ ...btn, height: 40, padding: '0 10px', fontSize: 13, background: armed ? '#3182F6' : n ? '#FFFFFF' : '#F2F4F6', color: armed ? '#FFFFFF' : n ? C.sub : '#194AA6', border: `1px solid ${armed ? '#3182F6' : n ? C.input : '#90C2FF'}` }}>{armed ? '지도 누르기' : n ? '재배치' : '＋배치'}</button>}
              </div>
            );
          })}
          {!units.length && <div style={{ padding: 12, fontSize: 12, color: C.sub }}>전투편성에 부대가 없습니다.</div>}
        </div>
    </div>
  );
}

// ── 가져오기 (레일 「가져오기」 옆칸): 내 계정이 그린 방책도 전부 (이 과제의 다른 방책 · 다른 과제) — 그린 것은 따로 저장하지 않아도 모두 후보다
//   (교관 2026-10-29 「기존에 사용했던 거는 자동 저장하면 되는 거 아냐 · 미리 보고 적용」). 줄을 누르면 지도에 반투명으로 미리 보이고,
//   「넣기 / 겹쳐 넣기」 「바꾸기」 로 이 방책도에 복사한다 (새 id · 다른 답안 · 방책의 편제 링크는 떼고). 도/서식 보관함 화면을 대신한다
export const importLabel = (o) => `${o.taskCode || ''} ${coaLabel(o.coa)} ${TAB_NAME[o.layer] || o.layer}`.trim();
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export function copyOf(o, keepOob) {
  const lm = new Map((o.layers || []).map((l) => [l.id, 'L' + uid()]));
  const sm = new Map((o.shapes || []).map((sh) => [sh.id, uid()]));
  const layers = (o.layers || []).map((l) => ({ ...l, id: lm.get(l.id) }));
  const shapes = (o.shapes || []).map((sh) => {
    const x = { ...sh, id: sm.get(sh.id), layer: lm.get(sh.layer) || sh.layer };
    if (!keepOob) delete x.oobId;
    if (Array.isArray(x.unit_ids)) x.unit_ids = x.unit_ids.map((i) => sm.get(i) || i);
    return x;
  });
  return { shapes, layers };
}
// a small still of the drawing (lon/lat → box, no map tiles — cheap enough for a long list)
export function Thumb({ shapes, color }) {
  const pts = [];
  for (const sh of shapes || []) for (const p of sh.points || []) if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) pts.push(p);
  const W = 84, H = 56, pad = 5;
  if (!pts.length) return <svg width={W} height={H} aria-hidden="true" style={{ display: 'block', background: '#F2F4F6', borderRadius: 4 }} />;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const kx = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const sx = (x1 - x0) * kx || 1e-6, sy = (y1 - y0) || 1e-6, sc = Math.min((W - pad * 2) / sx, (H - pad * 2) / sy);
  const ox = (W - sx * sc) / 2, oy = (H - sy * sc) / 2;
  const X = (x) => ox + (x - x0) * kx * sc, Y = (y) => H - oy - (y - y0) * sc;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block', background: '#F2F4F6', borderRadius: 4, flex: 'none' }}>
      {(shapes || []).map((sh, i) => {
        const ps = (sh.points || []).filter((p) => Array.isArray(p)).map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`);
        if (!ps.length) return null;
        if (ps.length === 1) { const [cx, cy] = ps[0].split(','); return <circle key={i} cx={cx} cy={cy} r={2.4} fill={color} />; }
        return sh.type === 'polygon' ? <polygon key={i} points={ps.join(' ')} fill={color} fillOpacity={0.15} stroke={color} strokeWidth={1.3} /> : <polyline key={i} points={ps.join(' ')} fill="none" stroke={color} strokeWidth={1.3} />;
      })}
    </svg>
  );
}
function ImportPanel({ self }) {
  const s = self.state, ed = self.ed, ctx = self.context;
  const [list, setList] = useState(ed.imports || null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState(s.type === 'enemy' ? 'friendly' : s.type);
  useEffect(() => {
    if (ed.imports) return undefined;
    let on = true;
    api.get('/me/overlays').then((r) => { ed.imports = r; if (on) setList(r); }).catch((e) => { if (on) setErr(e.message); });
    return () => { on = false; };
  }, []);
  const sheets = MAP_LAYERS.filter((k) => k !== 'enemy');
  const mine = (o) => o.submissionId === ctx.sub.id && String(o.coa) === String(s.coa);
  const rows = (list || []).filter((o) => o.layer === kind && !(mine(o) && o.layer === s.type));
  const cur = () => ed.handle.current?.getValue?.() || ed.last || s.value || { shapes: [], layers: [] };
  const empty = cur().shapes.length === 0;
  const preview = (o) => self.setState({ pv: s.pv && s.pv.id === o.id ? null : o });
  const apply = (o, replace) => {
    const c = cur();
    const { shapes, layers } = copyOf(o, mine(o));
    const value = replace ? { shapes, layers, name: s.name } : { shapes: [...c.shapes, ...shapes], layers: [...(c.layers || []), ...layers], name: s.name };
    ed.last = value; ed.changed = true;
    self.setState({ value, count: value.shapes.length, nonce: s.nonce + 1, pv: null, msg: `${importLabel(o)}${replace ? '(으)로 바꿨습니다' : '을(를) 겹쳐 넣었습니다'}` });
    clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS);
  };
  const btn = { height: 30, padding: '0 8px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 11, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', flex: 'none', cursor: 'pointer' };
  return (
    <div className="ov-oob ov-dark" role="region" aria-label="가져오기" style={{ display: 'flex', flexDirection: 'column', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', fontFamily: 'inherit', color: C.ink }}>
      <div style={{ padding: '8px 10px', fontSize: 11, color: C.sub, lineHeight: 1.4, borderBottom: `1px solid ${C.line}` }}>내가 그린 방책도가 모두 모입니다. 줄을 누르면 지도에 미리 보이고, 넣기를 누르면 {coaLabel(s.coa)} {TAB_NAME[s.type] || ''}에 복사됩니다.</div>
      <div style={{ display: 'flex', gap: 4, padding: '6px 8px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
        {sheets.map((k) => { const cnt = (list || []).filter((o) => o.layer === k).length; const on = kind === k; return <button key={k} type="button" aria-pressed={on} onClick={() => setKind(k)} style={{ ...btn, height: 28, background: on ? '#191F28' : '#FFFFFF', color: on ? '#FFFFFF' : cnt ? C.ink : C.sub, border: `1px solid ${on ? '#191F28' : C.input}` }}>{TAB_NAME[k]}{cnt ? ` ${cnt}` : ''}</button>; })}
      </div>
      <div role="list" style={{ overflowY: 'auto', padding: 4 }}>
        {err && <div style={{ padding: 12, fontSize: 12, color: C.warn }}>{err}</div>}
        {!err && !list && <div style={{ padding: 12, fontSize: 12, color: C.sub }}>불러오는 중…</div>}
        {list && !rows.length && <div style={{ padding: 12, fontSize: 12, color: C.sub, lineHeight: 1.5 }}>가져올 {TAB_NAME[kind]} 도/서식이 없습니다.</div>}
        {rows.map((o) => {
          const on = s.pv && s.pv.id === o.id;
          return (
            <div key={o.id} role="listitem" data-on={on ? 1 : 0} onClick={() => preview(o)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 6, borderRadius: 8, background: on ? '#E8F3FF' : 'transparent', border: `1px solid ${on ? '#3182F6' : 'transparent'}`, cursor: 'pointer' }}>
              <Thumb shapes={o.shapes} color={LAYER_COLOR[o.layer] || '#191F28'} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.taskCode} · {coaLabel(o.coa)}{mine(o) ? '' : ''}</span>
                <span style={{ fontSize: 10, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.taskTitle}</span>
                <span style={{ fontSize: 10, color: on ? '#027648' : C.sub }}>{(o.shapes || []).length}개 · {when(o.createdAt)}{on ? ' · 지도에 미리 보는 중' : ''}</span>
              </span>
            </div>
          );
        })}
      </div>
      {s.pv && (
        <div style={{ display: 'flex', gap: 6, padding: 8, borderTop: `1px solid ${C.line}`, background: '#F9FAFB' }}>
          <button type="button" onClick={() => apply(s.pv, false)} style={{ ...btn, flex: 1, height: 36, fontSize: 12, background: '#3182F6', color: '#FFFFFF', border: 'none' }}>{empty ? '넣기' : '겹쳐 넣기'}</button>
          {!empty && <button type="button" onClick={() => { if (window.confirm(`${coaLabel(s.coa)} ${TAB_NAME[s.type]}에 지금 그려 둔 ${cur().shapes.length}개 도형을 모두 지우고, 고른 「${importLabel(s.pv)}」 의 도형으로 갈아 끼웁니다. 계속할까요?`)) apply(s.pv, true); }} style={{ ...btn, flex: 1, height: 36, fontSize: 12 }}>바꾸기</button>}
          <button type="button" onClick={() => self.setState({ pv: null })} style={{ ...btn, height: 36, fontSize: 12 }}>취소</button>
        </div>
      )}
    </div>
  );
}

const pill = { padding: '6px 12px', borderRadius: '999px', background: 'rgba(25,31,40,0.92)', color: '#FFFFFF', fontSize: '12px' };
const HIDE = { style: { display: 'none' } };

function overlayOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const backTo = ['Wargame', 'Decision', 'Approve'].includes((ctx.params || {}).back) ? ctx.params.back : 'COA'; // 연 단계로 (5 · 6단계의 「크게」 도)
    const embedded = !!ctx.embedded; // 3 · 4단계의 지도 칸 안 (창이 아니라 칸: ✕ 닫기 없음 · 「크게」 = 전체 화면 편집기) // 4단계 보완에서 열었으면 닫을 때 4단계로 (교관 2026-10-30 「보완된 방책은 방책을 다시 열어 수정」)
    if (!self.ed) {
      self.ed = { handle: { current: null }, timer: 0, changed: false, last: null, dragAt: 0 };
      const prev = self.componentWillUnmount;
      self.componentWillUnmount = () => { flush(self); if (prev) prev.call(self); };
    }
    const ed = self.ed;
    const { task, sub, nav } = ctx;
    const s = self.state;
    const given = s.type === 'enemy'; // 적 상황 — the instructor's, read-only
    const ro = ctx.readOnly || given;
    const coas = coasOf(sub);
    const versions = versionsOf(sub.overlays, s.type, s.coa);
    const latest = versions[0] || null;
    const [lo, hi] = LAYER_COUNTS[s.type] || [0, 99];
    const n = s.count || 0;
    const off = !given && (n > hi || n < lo);
    const pal = PALETTE[def ? 'def' : 'atk'][s.type] || [];
    // 시안의 펜 필기 (mode 'pen') 는 기본이 아니다 — 펜 층이 지도 위에 깔려 편집기 도구 (기동경로 · 통제선 …) 의 누름을 가로채 도형이 안 올라갔다
    // (교관 2026-10-30 「편집기에 오브젝트 안 올라간다」); 그리기는 편집기 자체 도구로, 편제 배치만 mark
    const tool = ro || embedded ? null : s.pick ? 'mark' : s.dt || (s.mode ? MODE_TOOL[s.mode] : null) || null;
    // 편제 판 (기동 방책도): 이 방책의 전투편성 · 지도에 놓인 부대 (oobId 링크) 수
    const org = s.type === 'friendly' ? orgUnitsOf(sub, s.coa, def, ctx.readOnly) : null;
    const placed = {};
    if (org) for (const sh of (ed.handle.current?.getValue?.()?.shapes) || ed.last?.shapes || s.value?.shapes || []) if (sh && sh.type === 'unit' && sh.oobId) placed[sh.oobId] = (placed[sh.oobId] || 0) + 1;
    const usePalette = s.mode === 'symbol' || s.mode === 'line';
    const item = usePalette && s.sym >= 0 ? pal[s.sym] || null : null;
    const bundle = task.hq ? hqBundle(task, () => self.forceUpdate()) : null;
    const enemyIds = bundle ? enemySheets(bundle, task) : [];
    // 작전지역 · 관심지역 층 (1단계 화면과 같은 규칙 — screens/Main.jsx aoIds)
    const aoIds = bundle ? (bundle.drawing?.layers || []).filter((l) => !enemyIds.includes(l.id) && (l.id === 'ipb_ao' || /작전지역|관심지역|책임지역/.test(l.name || ''))).map((l) => l.id) : [];
    // reference layers: 상급부대 투명도 (적 상황 sheets when 적 방책 is open) + the other layers checked in 함께 보이기
    const refAll = layerData(sub.overlays, s.coa);
    // 편제는 한 번 놓으면 그 방책의 모든 층에서 쓴다 (교관 2026-10-29): 기동 방책도의 편제 부대 (oobId) 를 다른 층에 참조로 늘 얹는다
    const orbatRef = (() => {
      if (given || s.type === 'friendly') return [];
      const f = loadDoc(ctx, 'friendly', s.coa).value;
      const units = (f?.shapes || []).filter((sh) => sh && sh.type === 'unit' && sh.oobId);
      return units.length ? [{ key: `orbat:${s.coa}:${units.length}`, label: `편제 (${coaLabel(s.coa)} 기동 방책도)`, color: LAYER_COLOR.friendly, shapes: units, layers: f.layers || [], opacity: 1 }] : [];
    })();
    const reference = [
      // 가져오기 미리보기: 고른 방책도를 반투명으로 (넣기 전)
      ...(s.pv ? [{ key: 'pv:' + s.pv.id, label: `미리보기 · ${importLabel(s.pv)}`, color: LAYER_COLOR[s.pv.layer] || '#191F28', shapes: s.pv.shapes || [], layers: s.pv.layers || [], opacity: 0.6 }] : []),
      ...orbatRef,
      // 상급부대 투명도: 방책도 밑에는 처음엔 꺼 둔다 — 새 방책은 깨끗한 지도로 (교관 2026-10-30 「방책 새로 추가하는데 왜 깨끗한 지도가 안 나오냐」) · 레이어 패널 눈으로 켠다
      // 방책도 밑에는 작전지역 · 관심지역 경계만 (교관 2026-10-30 「작전지역, 관심지역만 확인하면 되는거 아녔나」) — 칸의 「작전지역」 칩으로 켜고 끈다 (처음엔 켬) · 적 방책 탭은 상급부대 적 상황 그대로
      ...(bundle && (given || s.vis.hq !== false) ? hqOverlays(bundle, given ? enemyIds : aoIds).map((o) => ({ ...o, label: given ? `상급부대 · ${o.label}` : '작전지역 · 관심지역', opacity: given ? 1 : 0.8 })) : []),
      ...(given ? [] : MAP_LAYERS.filter((k) => k !== s.type && k !== 'enemy' && s.vis[k] && refAll[k]?.shapes?.length)
        .map((k) => ({ key: `${k}:${refAll[k].coa}:v${refAll[k].version}`, label: `${TAB_NAME[k]} (${coaLabel(refAll[k].coa)})`, color: LAYER_COLOR[k], shapes: k === 'friendly' && orbatRef.length ? refAll[k].shapes.filter((sh) => !(sh && sh.type === 'unit' && sh.oobId)) : refAll[k].shapes, layers: refAll[k].layers, opacity: 0.45 })))
    ];
    const chip = given ? ['교관 제공', '#F2F4F6', '#333D4B']
      : s.saving || s.pending ? ['자동 저장 중', '#FFE0B0', '#C24700']
        : latest ? [`저장됨 v${latest.version}${latest.auto ? ' · 자동' : ''}`, '#DFF5EA', '#027648'] : ['미작성', '#F2F4F6', '#4E5968'];
    const foot = s.msg ? s.msg : given ? (bundle ? '적 상황은 교관이 제공한 투명도입니다 · 보기 전용' : '교관이 제공한 적 상황 투명도가 없습니다')
      : ctx.readOnly ? '제출한 답안입니다 · 버전이 고정되어 보기만 할 수 있습니다.'
        : s.saving ? '자동 저장 중…' : s.pending ? '이 단말에 저장됨 · 곧 서버에 저장합니다' : latest ? `자동 저장됨 ${when(s.savedAt || latest.createdAt)}` : '지도에 그리면 자동 저장됩니다.';
    const hint = ro ? '' : s.pick ? `편제 「${s.pick.name || '부대'}」 · 지도를 눌러 놓기` : !tool ? '지도 왼쪽 「선택」으로 그린 도형을 고칩니다'
      : tool === 'pen' ? `펜 필기${s.snap ? ' · 곧은 선은 직선, 닫힌 선은 영역으로 정리' : ''}${s.palm && s.penSeen ? ' · 손가락은 지도 이동' : ''}`
        : tool === 'mark' ? (item ? `「${item}」 · 지도를 눌러 놓기 (끌어다 놓아도 됨)` : '기호를 먼저 고르세요')
          : tool === 'erase' ? '지울 도형을 누르기' : tool === 'rect' ? '끌어서 사각형' : tool === 'text' ? '지도를 눌러 문자 넣기'
            : tool === 'ellipse' ? '중심을 누르고 반지름 지점을 누르기' : tool === 'poly' ? '꼭짓점을 차례로 누르고 첫 점을 다시 누르면 닫힘'
              : tool === 'symbol' ? '부대 설정에서 피아 · 제대 · 병과를 고르고 위치를 누르기'
                : `${item ? `「${item}」 ` : ''}점을 차례로 찍고 마지막 점을 두 번 누르기`;
    const coaBtn = (c, first) => {
      const on = s.coa === c, ok = !given && (c === 'common' || coas.includes(c));
      return {
        onClick: () => { if (ok) switchDoc(self, s.type, c); }, 'aria-pressed': on, disabled: !ok, title: ok ? undefined : given ? '적 상황은 방책과 관계없습니다' : '방책수립에서 만들지 않은 방책입니다',
        style: { height: '44px', padding: '0 12px', border: 'none', ...(first ? {} : { borderLeft: '1px solid #D1D6DB' }), fontSize: '14px', background: on && !given ? '#3182F6' : '#FFFFFF', color: on && !given ? '#FFFFFF' : '#191F28', fontWeight: on ? '600' : '400', opacity: ok ? 1 : 0.4 }
      };
    };
    const setMode = (m) => () => { if (ro) return; self.setState({ mode: m, dt: null, sym: m === 'line' ? -1 : s.sym < 0 ? 0 : s.sym }); };
    const pickDraw = (k) => { if (ro) return; self.setState(s.dt === k ? { dt: null } : { dt: k, mode: MODE_OF[k] }); };
    const pickPal = (i) => {
      if (ro || Date.now() - ed.dragAt < 400) return;
      if (s.mode === 'line' && s.sym === i) { self.setState({ sym: -1 }); return; }
      self.setState({ sym: i, mode: usePalette ? s.mode : 'symbol', dt: null });
    };
    const undoBtn = { height: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: '13px' };
    const sty = (base, on) => ({ ...base, ...(on ? {} : { opacity: 0.45 }) });
    const geoEdit = {
      key: `${sub.id}.${s.type}.${s.coa}.${s.nonce}`, docKey: `${sub.id}.${s.type}.${s.coa}.${s.nonce}`,
      value: given || (embedded && s.vis[s.type] === false) ? null : s.value, // 칸: 칩으로 끈 층은 안 보인다
      // 그린 것이 없으면 (새 방책) 카메라는 참고 층 (꺼 둔 상급부대 투명도 포함) 범위 — 깨끗한 지도지만 작전지역을 비춘다
      area: !given && !s.value?.shapes?.length ? (boundsArea(reference.map((r) => r.shapes)) || (bundle && boundsArea(hqOverlays(bundle).map((o) => o.shapes))) || DEFAULT_AREA) : null, // 참고 층이 없으면 상급부대 투명도 전체 범위 (작전 구역)
      reference, readOnly: ro || embedded, valueLabel: `${TAB_NAME[s.type]} (${coaLabel(s.coa)})`, memoryKey: `mdmp.task.${task.id}`,
      defaultUnitSide: 'blue', simple: true, noAutoPane: embedded,
      analysis: !embedded, // 「크게」 (전체 화면) 만 — aetem 지형 분석 레이어 (관측 영역 · 가시권 · 접근로). 작은 칸은 보기만
      tool, item, unit: s.pick, onPlaced: () => self.setState({ pick: null, msg: '' }), color: colorFor(s.type),
      // 편제 옆칸 (편집기 왼쪽 레일 「편제」 — 교관 2026-10-29 「편제를 왜 여기에 넣었는데」: 떠 있는 창이 아니라 레이어 · 보관함과 같은 옆칸)
      orbatPanel: org ? <OobPanel self={self} org={org} placed={placed} ro={ro} coa={s.coa} /> : null,
      // 가져오기 옆칸 (레일 「가져오기」): 내가 그린 방책도 → 이 방책도
      // 가져오기는 편집기 안이 아니라 3단계 「도/서식 보관함」 화면에서 (교관 2026-10-30 「툴 안에 있어야 하는가의 문제」) — 레일에 「가져오기」 없음
      importPanel: null, width: WIDTHS[s.w] ?? 3, dash: false, pressure: s.pressure, snap: s.snap, palm: s.palm,
      onChange: (json, dirty) => { if (self.state.count !== json.shapes.length) self.setState({ count: json.shapes.length }); if (dirty) changed(self, json); },
      onPen: () => { if (!self.state.penSeen) self.setState({ penSeen: true }); },
      onHistory: (u, r) => { const c = self.state.canUndo; if (c[0] !== u || c[1] !== r) self.setState({ canUndo: [u, r] }); },
      onRelease: () => self.setState({ dt: null, mode: null, sym: self.state.sym }),
      handleRef: ed.handle
    };

    // 창의 머리줄 (과제 상단 바와 같은 규칙 — 제목 왼쪽 · ✕ 닫기 오른쪽 · 꼬리줄 없음; 교관 2026-10-29 「닫기 버튼 위치 통일성」):
    //   「방책 n 방책도」 · 층 선택 (기동 · 화력 · 정보 · 방호 · 지속지원 · 지휘통제 — 적 방책은 그리는 대상이 아니라 참고 층) · 저장 상태 · ✕ 닫기.
    //   닫기 = 자동 저장 버전을 이 방책의 도/서식으로 고정하고 3단계로 (저장 단추 없음 — 버전은 뒤에서만 센다)
    const sheets = MAP_LAYERS.filter((k) => k !== 'enemy');
    const hasOf = (k) => (k === s.type ? (embedded ? !!s.value?.shapes?.length : n > 0) : !!refAll[k]?.shapes?.length); // 칸 (보기만) 은 편집기가 그린 수를 0 으로 알린다 — 불러온 값으로
    const status = given ? '교관 제공 · 보기 전용' : ctx.readOnly ? '제출한 답안 · 보기 전용'
      : s.saving ? '저장 중…' : s.pending ? '이 단말에 저장됨 · 곧 서버에' : latest ? `자동 저장됨 ${when(s.savedAt || latest.createdAt)}` : '지도에 그리면 자동 저장';
    const closeNow = async () => { if (!ro && (s.pending || ed.changed || !!latest?.auto)) await saveNow(self, true); nav(backTo, s.coa && s.coa !== 'common' ? { coa: s.coa } : undefined); };
    const title = <div className="ed-bar-ti">{given ? <><b>적 방책</b><span> · 교관 제공</span></> : <><b>{coaLabel(s.coa)} 방책도</b>{s.msg ? <span> · {s.msg}</span> : null}</>}</div>;
    // 칸 머리줄의 방책 탭 (3 ~ 6단계 — 방책 고르는 곳은 여기 하나 · 오른쪽 서식도 따라 바뀐다) · 「+」 = 방책 추가 (3단계)
    const picker = embedded && !given ? <div className="ed-bar-tabs ed-coa-tabs" role="group" aria-label="방책">{coas.filter((k) => k !== ctx.mapPane?.pendingDel).map((k) => <button key={k} type="button" className={k === s.coa ? 'is-on' : undefined} aria-pressed={k === s.coa} {...longPress(() => ctx.mapPane?.menu?.(k), () => (ctx.mapPane.select || ctx.mapPane.setCoa)(k))}>{coaLabel(k)}</button>)}{ctx.mapPane?.addable && coas.length < 5 ? <button type="button" className="ed-coa-add" onClick={() => ctx.mapPane.add()} aria-label="방책 추가" title="방책 추가 (최대 5개)">+</button> : null}{ctx.mapPane?.menu ? <button type="button" className="ed-coa-more" onClick={() => ctx.mapPane.menu(s.coa)} aria-label={`${coaLabel(s.coa)} 메뉴`}>⋯</button> : null}</div> : null;
    // 칸 (보기만): 층 줄 = 투명도 켜기 · 끄기 칩 — 누르면 켜지고 다시 누르면 꺼진다 (여러 개 · 그린 것이 없는 층은 흐리게) · 상급부대 투명도 칩
    const toggleVis = (k) => self.setState({ vis: { ...s.vis, [k]: !(s.vis[k] !== false) } });
    const hasAo = aoIds.length > 0 && hqOverlays(bundle, aoIds).length > 0;
    const visChips = (
      <div className="ed-bar-tabs ed-vis-chips" role="group" aria-label="투명도 겹쳐 보기">
        {sheets.map((k) => { const has = hasOf(k); const on = has && s.vis[k] !== false; return <button key={k} type="button" aria-pressed={on} disabled={!has} className={on ? 'is-on' : undefined} onClick={() => toggleVis(k)}>{TAB_NAME[k]}</button>; })}
        {hasAo ? <button type="button" aria-pressed={s.vis.hq !== false} className={s.vis.hq !== false ? 'is-on' : undefined} onClick={() => toggleVis('hq')}>작전지역</button> : null}
      </div>
    );
    const layerTabs = embedded ? visChips : (
      <div className="ed-bar-tabs" role="tablist" aria-label="도/서식 층">
        {sheets.map((k) => { const on = s.type === k; return <button key={k} type="button" role="tab" aria-selected={on} className={on ? 'is-on' : undefined} onClick={() => switchDoc(self, k)}>{TAB_NAME[k]}{hasOf(k) ? <i aria-hidden="true" /> : null}</button>; })}
      </div>
    );
    const libBtn = !given && !ro && !embedded ? <button type="button" className="ed-bar-x ed-bar-lib" aria-pressed={!!s.lib} onClick={() => self.setState({ lib: !s.lib, pv: null })} title="도/서식 보관함 — 내가 그린 방책도를 이 방책도에 넣기">보관함</button> : null;
    // 전투편성표: 왼쪽 칸 · 전체 화면 편집기 모두 (교관 2026-10-30 「여기 위에도 전투편성표」) — 닫으면 연 곳으로
    // 작은 칸에는 없음 (교관 2026-10-30 「편집기 작게 볼때는 전투편성표 집어넣던지」) — 「크게」 화면 머리줄에서
    const orgBtn = !given && !ro && !embedded ? <button type="button" className="ed-bar-x" onClick={() => nav('TaskOrg', embedded ? { coa: s.coa, back: ctx.mapPane?.back || 'COA' } : { coa: s.coa, back: 'Overlay', layer: s.type, oback: backTo })} title="전투편성표 (창 — 닫으면 이 단계로)">전투편성표</button> : null;
    const bigBtn = embedded ? <button type="button" className="ed-bar-x" onClick={() => nav('Overlay', { layer: s.type, coa: s.coa, back: ctx.mapPane?.back || 'COA' })} title="전체 화면 편집기에서 그리기 (닫으면 이 단계로) — 이 칸은 보기만" aria-label="크게 · 그리기 — 전체 화면 편집기">{ro ? '크게' : '크게 · 그리기'}</button> : null;
    const closeBtn = !embedded ? <button type="button" className="ed-bar-x" onClick={closeNow} aria-label={backTo === 'Wargame' ? '닫기 · 방책분석으로' : '닫기 · 방책수립으로'}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button> : null;
    // 칸 모드 (3 ~ 6단계의 지도 칸): 두 줄 — 방책 (· 고르기) · 단추들 / 층 탭 (교관 2026-10-30 「여기도 정리」) · 창 모드: 한 줄 (제목 · 층 탭 · 상태 · 보관함 · ✕)
    const bar = embedded ? (
      <div key="bar" className="ed-bar ed-bar-embed">
        <div className="ed-bar-row">{picker || title}<span className="ed-bar-sp" />{libBtn}{orgBtn}{bigBtn}</div>
        {layerTabs}
      </div>
    ) : (
      <div key="bar" className="ed-bar">
        {title}{layerTabs}
        <span className="ed-bar-sp" />
        <span className="ed-bar-st">{given ? status : `${n}개${off ? (n > hi ? ' 과다' : ' 부족') : ''} (권장 ${lo}–${hi}) · ${status}`}</span>
        {orgBtn}{libBtn}{closeBtn}
      </div>
    );

    return {
      layerName: given ? TITLE.enemy : String(s.name || '').trim() || defaultName(s.type, s.coa),
      nameHint: defaultName(s.type, s.coa),
      cntText: given ? `상급부대 적 상황 투명도 ${enemyIds.length}장` : `권장 ${lo}–${hi} · 현재 ${n}${n > hi ? ' (과다)' : n < lo ? ' (부족)' : ''}`,
      cntBg: off ? '#FFE0B0' : '#DFF5EA',
      cntFg: off ? '#C24700' : '#027648',
      chipText: chip[0], chipBg: chip[1], chipFg: chip[2],
      footNote: foot,
      mapTransform: 'none',
      setPen: setMode('pen'), setSymbol: setMode('symbol'), setLine: setMode('line'), setArea: setMode('area'), setErase: setMode('erase'),
      togglePressure: () => self.setState({ pressure: !s.pressure }), toggleSnap: () => self.setState({ snap: !s.snap }), togglePalm: () => self.setState({ palm: !s.palm }),
      typeTabs: v.typeTabs.map((t, i) => ({ ...t, pick: () => switchDoc(self, MAP_LAYERS[i]) })),
      paletteLabel: given ? '적 상황은 교관이 제공합니다' : v.paletteLabel,
      tools: pal.map((nm, i) => {
        const on = s.sym === i && usePalette;
        return { name: nm, on, op: usePalette ? '1' : '0.45', pick: () => pickPal(i), bg: on ? '#E8F3FF' : '#FFFFFF', bd: on ? '#3182F6' : '#D1D6DB' };
      }),
      visRows: v.visRows.map((r, i) => {
        const k = MAP_LAYERS[i];
        return { ...r, note: k === s.type ? (given ? '교관 제공' : '편집 중') : k === 'enemy' ? (enemyIds.length ? '상급부대' : '없음') : refAll[k]?.shapes?.length ? '참고' : '미작성' };
      }),
      history: versions.map((o) => ({ label: `v${o.version}${o.auto ? ' (자동)' : ''} · ${when(o.createdAt)} · 객체 ${isGeo(o) ? (o.shapes || []).length : (o.strokes || []).length}${isGeo(o) ? '' : ' · 이전 형식'}` })),
      undo: () => ed.handle.current?.undo(),
      save: () => saveNow(self, true),
      // 연결 방책은 3단계에서 고른 방책으로 고정 — 편집기 안에서 바꾸지 않는다 (교관 2026-10-29 「뭔가 이상한데」: 선택이 두 군데 · 「공통」 은 기동에 안 맞음).
      // 다른 방책에 같은 도면이 필요하면 보관함에서 복제. 이미 「공통」 으로 저장된 도면은 그대로 모든 방책에 보인다
      // 저장 단추는 「이 방책에 저장」 — 버전 번호는 뒤에서만 센다 (교관 2026-10-29 「지금의 방책에 추가해야 하는 거 아냐」)
      $t: texts({ '연결 방책': `연결 방책 · ${coaLabel(s.coa)}${s.coa === 'common' ? ' (모든 방책에 보임)' : ' — 3단계에서 고른 방책'}`, '새 버전으로 저장': s.saving ? '저장 중…' : given ? '교관 제공' : s.coa === 'common' ? '공통 도/서식으로 저장' : `방책 ${s.coa}에 저장`, '방책수립으로': '닫기' }),
      $el: (key, idx) => {
        switch (key) {
          case 'div#17': return HIDE; // 공통 · 방책 n 단추 줄
          case 'div#10': case 'div#12': case 'footer#83': return HIDE; // 시안의 유형 탭 · 이름 칸 · 꼬리줄 — 머리줄 (bar) 하나로
          case 'input#14': return field(given ? TITLE.enemy : s.name, (x) => { self.setState({ name: x }); ed.changed = true; clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS); }, ro);
          case 'button:공통': return coaBtn('common', true);
          case 'button:방책 1': return coaBtn('1');
          case 'button:방책 2': return coaBtn('2');
          case 'button:방책 3': return coaBtn('3');
          case 'section:펜 도구': return HIDE; // 시안의 도구판 — 편집기 자체 도구를 쓴다 (교관 2026-10-29 「편집기 툴 그대로 쓰면 안 돼, 전체를」)
          case 'button#39': return { onClick: () => self.setState({ w: idx[0] }), 'aria-pressed': s.w === idx[0] };
          case 'button:되돌리기': { const ok = !ro && s.canUndo[0]; return { onClick: () => ed.handle.current?.undo(), disabled: !ok, style: sty(undoBtn, ok) }; }
          case 'button:다시': { const ok = !ro && s.canUndo[1]; return { onClick: () => ed.handle.current?.redo(), disabled: !ok, style: sty(undoBtn, ok) }; }
          case 'button#47': {
            const k = DRAW[idx[0]][0], on = s.dt === k;
            return { onClick: () => pickDraw(k), 'aria-pressed': on, style: { height: '44px', padding: '0 12px', borderRadius: '10px', fontSize: '13px', border: on ? '1.5px solid #3182F6' : '1px solid #D1D6DB', background: on ? '#E8F3FF' : '#FFFFFF', color: '#191F28', fontWeight: on ? 700 : 400 } };
          }
          case 'button#51': {
            const i = idx[0], on = s.sym === i && usePalette;
            return { onPointerDown: (e) => startDrag(self, e, i, pal[i]), style: { height: '44px', padding: '0 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '600', opacity: usePalette ? '1' : '0.45', background: on ? '#E8F3FF' : '#FFFFFF', color: '#191F28', border: `1.5px solid ${on ? '#3182F6' : '#D1D6DB'}`, touchAction: 'none' } };
          }
          // the map box: the geo editor (its own 확대 · 회전 · 맞춤 tools) — the prototype's map controls are not needed
          case 'div#52': return { className: 'ov-map', ref: (el) => { self._mapEl = el; }, style: { flex: '1 1 auto', minHeight: 0, position: 'relative', border: '1px solid #E5E8EB', borderRadius: '16px', overflow: 'hidden', background: '#E5E8EB' } };
          case 'dc-import#54': return { geoEdit };
          // the larger map box: the screen body scrolls instead of squeezing the rows above it
          case 'main#3': return { className: 'ov-main' }; // 지도가 나머지 전부 (styles.css .scr-Overlay)
          // 풀화면 편집기 (교관 2026-10-29 「편집기는 풀화면으로 쓰고 싶다」): 위 얇은 줄 (유형 탭 · 이름 · 연결 방책 · 함께 보이기) + 지도가 나머지 전부 — styles.css .scr-Overlay
          // 제목 줄 없음 (교관 2026-10-29 「필요 영역이야?」): 종류 · 연결 방책은 아래 줄에 있고, 도형 수 · 저장 상태 알림은 꼬리줄로
          case 'div#4': return { className: 'ov-title', style: { display: 'none' }, 'aria-hidden': true };
          case 'div#10': return { className: 'ov-types' };
          case 'div#12': return { className: 'ov-meta' };
          case 'section#72': return { className: 'ov-with' };
          case 'div#55': case 'div#60': case 'div#61': case 'div#69': case 'div#70': return HIDE;
          case 'section#79': return { className: 'ov-ver', style: { background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '0', overflowX: 'hidden', overflowY: 'auto' } };
          case 'button:복원': { const o = versions[idx[0]]; return { onClick: () => o && restore(self, o), disabled: ro || !isGeo(o), title: o && !isGeo(o) ? '이전 형식은 불러올 수 없습니다' : undefined }; }
          case 'button:새 버전으로 저장': {
            // 저장 → 이 방책에 고정하고 3단계로 돌아간다 (교관 「저장 눌렀는데 왜 안 닫혀」); 바뀐 게 없으면 그냥 닫는다
            const ok = !ro && !s.saving;
            const close = () => nav(backTo, s.coa && s.coa !== 'common' ? { coa: s.coa } : undefined);
            return { onClick: async () => { if (s.pending || ed.changed || !!latest?.auto) await saveNow(self, true); close(); }, disabled: !ok, style: { height: '48px', padding: '0 22px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '600', ...(ok ? {} : { opacity: 0.45 }) } };
          }
          default: return undefined;
        }
      },
      $after: (key) => {
        // 꼬리줄에 다른 편집기 · 보관함 단추 없음 — 편집기는 3단계에서 열렸다 닫히는 창 (교관 2026-10-29 「팝업 상태에서 또 팝업이 열린 구조」)
        switch (key) {
          case 'dc-import#2': return bar; // 머리줄 (단계 바 자리)
          // 꼬리줄 알림 (제목 줄에서 옮김): 도형 수 · 저장 상태
          case 'span#84': return [
            <span key="cnt" style={{ padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: off ? '#FFE0B0' : '#DFF5EA', color: off ? '#C24700' : '#027648', whiteSpace: 'nowrap', flex: 'none' }}>{given ? `상급부대 적 상황 투명도 ${enemyIds.length}장` : `권장 ${lo}–${hi} · 현재 ${n}${n > hi ? ' (과다)' : n < lo ? ' (부족)' : ''}`}</span>,
            <span key="save" style={{ padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: chip[1], color: chip[2], whiteSpace: 'nowrap', flex: 'none' }}>{chip[0]}</span>
          ];
          case 'div#52': return hint ? <div style={{ fontSize: 12, color: C.sub, padding: '2px 4px' }}>{hint}{s.penSeen ? ` · 펜 연결됨 · 필압 ${s.pressure ? '켬' : '끔'}` : ''}</div> : null;
          case 'button:방책 3': return <>{coas.filter((c) => !['1', '2', '3'].includes(c)).map((c) => { const p = coaBtn(c); return <button key={c} {...p}>{coaLabel(c)}</button>; })}</>;
          case 'h2#80': return versions.length ? null : <div style={{ fontSize: 13, color: C.sub, padding: '8px 0', lineHeight: 1.5 }}>{given ? '교관 제공 · 버전 없음' : '아직 저장한 버전이 없습니다.'}</div>;
          // 도/서식 보관함 서랍 (머리줄 「보관함」 — 편집기와 함께, 그리기 도구 레일에는 없음; 교관 2026-10-30 「도서식보관함은 편집툴과 함께 있어야 해」):
          //   내가 그린 같은 종류의 투명도 목록 · 줄을 누르면 지도에 반투명 미리보기 · 넣기 / 바꾸기 (ImportPanel)
          case 'div#1': return [
            s.ghost ? <div key="ghost" style={{ ...pill, position: 'fixed', left: s.ghost.x, top: s.ghost.y, transform: 'translate(-50%, -130%)', pointerEvents: 'none', zIndex: 50 }}>{s.ghost.name}</div> : null,
            s.lib && !given && !ro ? (
              <aside key="lib" className="ov-lib ov-dark" role="dialog" aria-label="도/서식 보관함" style={{ position: 'fixed', top: 52, right: 0, bottom: 0, width: 'min(380px, 92vw)', zIndex: 60, display: 'flex', flexDirection: 'column', background: '#F2F4F6', borderLeft: `1px solid ${C.line}`, boxShadow: '-8px 0 24px rgba(0,0,0,.18)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px 8px 14px', borderBottom: `1px solid ${C.line}`, background: '#FFFFFF' }}>
                  <b style={{ fontSize: 15, flex: 1 }}>도/서식 보관함 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>· 내가 그린 방책도 → {coaLabel(s.coa)} {TAB_NAME[s.type]}</span></b>
                  <button type="button" onClick={() => self.setState({ lib: false, pv: null })} aria-label="보관함 닫기" style={{ height: 36, minWidth: 36, padding: '0 10px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕</button>
                </div>
                <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 10 }}><ImportPanel self={self} /></div>
              </aside>
            ) : null
          ];
          default: return null;
        }
      }
    };
  }, (self, props, ctx) => {
    if (!ctx || ctx.role !== 'student') return {};
    const p = ctx.params || {};
    const type = MAP_LAYERS.includes(p.layer) ? p.layer : 'friendly';
    const coas = coasOf(ctx.sub);
    let coa = type === 'enemy' ? 'common' : p.coa && (p.coa === 'common' || /^[1-9]$/.test(String(p.coa))) ? String(p.coa) : null;
    if (!coa) {
      const any = (ctx.sub.overlays || []).filter((o) => o.layer === type).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
      coa = any ? String(any.coa) : coas[0] || '1';
    }
    return { type, coa, ...loadDoc(ctx, type, coa), nonce: 0, sym: 0, mode: null, dt: null, w: 1, msg: '', saving: false, savedAt: null, penSeen: false, canUndo: [false, false], ghost: null, lib: false, pick: null, pv: null, vis: Object.fromEntries(MAP_LAYERS.map((k) => [k, true])) };
  });
}

register('Overlay', overlayOf(GenOverlay, false));
register('DefOverlay', overlayOf(GenDefOverlay, true));
