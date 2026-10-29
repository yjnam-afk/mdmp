// 도/서식 편집기 (Overlay / DefOverlay) — the student draws a 도/서식 on the geo map (the overlay editor ported from
// ../참고/app, map/GeoEditHost.jsx in the prototype's map box) with the prototype's own toolbar:
//   유형 탭 · 연결 방책 (공통 · 방책 n from steps.coa.coas) → which 도/서식 (layer, coa) is edited; ?layer=&coa= opens one
//   펜 필기 · 기호 · 선·화살표 · 영역 · 지우개 / 굵기 / 필압 · 자동 정리 · 손바닥 방지 / 그림도구 / 기호 팔레트 (tap arms ·
//   drag onto the map places) / 되돌리기 · 다시 → the editor (pen modes and canvas tools); 확대 · 회전 · 맞춤 are the editor's
//   own map tools. 함께 보이기 → other layers' latest drawings + 상급부대 투명도 as locked reference layers.
//   자동 저장: every change is kept on this device at once and saved to the server a moment later as the open 자동 저장
//   version (POST overlays {format:'geo', auto:true}); 「방책 n에 저장」 fixes it as the COA's 도/서식 (a numbered version; the next change starts a new one).
//   적 방책: given by the instructor (상급부대 투명도 · 정보 부록) — shown read-only, nothing to draw.
import { register } from './registry.jsx';
import GenOverlay from './gen/Overlay.jsx';
import GenDefOverlay from './gen/DefOverlay.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';
import { layerData, DEFAULT_AREA } from './maps.jsx';
import { hqBundle, enemySheets } from '../data/hq.js';
import { hqOverlays } from '../map/geo.jsx';
import { LAYER_COLOR, TAB_NAME } from '../map/layers.js';
import { MAP_LAYERS, LAYER_COUNTS } from '../../../shared/mdmp.js';
import { hhmm, mdhm } from '../data/api.js';
import { createPortal } from 'react-dom';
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
const dropDraft = (sid, layer, coa) => { try { localStorage.removeItem(DKEY(sid, layer, coa)); } catch { /* blocked */ } };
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
const DRAW = [['line', '선'], ['arrow', '화살표'], ['rect', '사각형'], ['ellipse', '원 · 타원'], ['poly', '다각형'], ['text', '문자'], ['symbol', '군대부호 라이브러리']];
const MODE_TOOL = { pen: 'pen', symbol: 'mark', line: 'line', area: 'poly', erase: 'erase' };
const MODE_OF = { line: 'line', arrow: 'line', rect: 'area', ellipse: 'area', poly: 'area', text: 'symbol', symbol: 'symbol' };
const colorFor = (layer) => LAYER_COLOR[layer] || '#1A211D';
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
  self.setState({ type: layer, coa, ...doc, nonce: s.nonce + 1, sym: layer === s.type ? s.sym : 0, msg: '', canUndo: [false, false], pick: null });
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
const OOB_OPEN = 'mdmp.ov.oob';
const readOobOpen = () => { try { return localStorage.getItem(OOB_OPEN) !== '0'; } catch { return true; } };
function pickOf(u, by) {
  const p = u.parent && by.get(u.parent);
  return { id: u.id, sidc: sidcOf(u), name: u.name || '', higher_formation: p && p.name ? p.name : undefined };
}
function OobPanel({ self, org, placed, ro, coa, open }) {
  const { nav } = self.context;
  const s = self.state, ed = self.ed;
  const units = org.units || [];
  const by = new Map(units.map((u) => [u.id, u]));
  const rows = treeRows(units, []);
  const nPlaced = units.filter((u) => placed[u.id]).length;
  const unplaced = units.filter((u) => !placed[u.id]);
  const setOpen = (v) => { try { localStorage.setItem(OOB_OPEN, v ? '1' : '0'); } catch { /* ignore */ } self.setState({ oobOpen: v }); };
  const arm = (u) => { if (ro) return; const p = pickOf(u, by); self.setState({ pick: p, dt: null, msg: `「${p.name || '부대'}」 · 지도를 눌러 놓습니다` }); };
  const rearm = (u) => { if (ro) return; ed.handle.current?.removeOob(u.id); arm(u); };
  const locate = (u) => { ed.handle.current?.locateOob(u.id); };
  const placeAll = () => {
    const el = self._mapEl, h = ed.handle.current;
    if (ro || !el || !h || !unplaced.length) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width * 0.55, cy = r.top + r.height * 0.5, cols = Math.min(4, unplaced.length);
    let n = 0;
    unplaced.forEach((u, i) => { const col = i % cols, row = Math.floor(i / cols); if (h.placeUnitAt(pickOf(u, by), cx + (col - (cols - 1) / 2) * 96, cy + (row - Math.floor((unplaced.length - 1) / cols) / 2) * 84)) n++; });
    self.setState({ pick: null, msg: `${n}개 부대를 지도 가운데에 놓았습니다 · 「선택」 으로 끌어 제자리에 옮기세요` });
  };
  const btn = { height: 32, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', flex: 'none' };
  const src = org.source === 'draft' ? '미저장 편집' : org.source === 'saved' ? `v${org.version}` : '기본 편성';
  return (
    <div className="ov-oob" role="region" aria-label="편제 배치" style={{ position: 'absolute', left: 84, top: 56, zIndex: 20, width: open ? 300 : 'auto', maxHeight: 'calc(100% - 66px)', display: 'flex', flexDirection: 'column', background: 'rgba(255,255,255,0.97)', border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: '0 4px 14px rgba(0,0,0,.15)', overflow: 'hidden', fontFamily: 'inherit', color: C.ink }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px 6px 12px', borderBottom: open ? `1px solid ${C.line}` : 'none' }}>
        <b style={{ fontSize: 13 }}>편제</b>
        <span style={{ fontSize: 11, color: C.sub, flex: 1, whiteSpace: 'nowrap' }}>{coaLabel(coa)} · {src} · 배치 {nPlaced}/{units.length}</span>
        <button type="button" aria-label={open ? '편제 판 접기' : '편제 판 펼치기'} aria-expanded={open} onClick={() => setOpen(!open)} style={{ ...btn, width: 32, padding: 0 }}>{open ? '▾' : '▸'}</button>
      </div>
      {open && <>
        <div style={{ padding: '6px 12px', fontSize: 11, color: C.sub, lineHeight: 1.4, borderBottom: `1px solid ${C.line}` }}>{ro ? '제출한 답안 · 보기 전용' : '부대의 「배치」를 누른 뒤 지도를 누르면 그 자리에 놓입니다. 놓인 부대는 「선택」 으로 옮깁니다.'}</div>
        <div style={{ display: 'flex', gap: 6, padding: '6px 10px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
          {!ro && <button type="button" onClick={placeAll} disabled={!unplaced.length} style={{ ...btn, opacity: unplaced.length ? 1 : 0.45 }}>미배치 모두 놓기{unplaced.length ? ` (${unplaced.length})` : ''}</button>}
          <button type="button" onClick={() => nav('TaskOrg', { coa })} style={btn}>전투편성표</button>
        </div>
        <div role="list" style={{ overflowY: 'auto', padding: 4 }}>
          {rows.map((r) => {
            const u = r.u, n = placed[u.id] || 0, armed = s.pick && s.pick.id === u.id, sy = symOf(u);
            return (
              <div key={u.id} role="listitem" data-oob={u.id} onClick={() => { if (n) locate(u); }} title={n ? '지도의 이 부대로' : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 40, padding: `2px 6px 2px ${6 + r.depth * 14}px`, borderRadius: 6, background: armed ? '#F1F5EC' : 'transparent', cursor: n ? 'pointer' : 'default' }}>
                <Sym sidc={sidcOf(u)} size={28} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: n ? C.ink : C.sub }}>{u.name || '(부대명)'}</span>
                  <span style={{ fontSize: 10, color: C.sub, whiteSpace: 'nowrap' }}>{sy.hq ? '지휘소 · ' : ''}{u.role || ''}{n > 1 ? ` · 배치 ${n}` : ''}</span>
                </span>
                {!ro && <button type="button" onClick={(e) => { e.stopPropagation(); (n ? rearm : arm)(u); }} aria-pressed={!!armed}
                  style={{ ...btn, height: 30, padding: '0 8px', fontSize: 11, background: armed ? '#4A6B2F' : n ? '#FFFFFF' : '#EEF4FB', color: armed ? '#FFFFFF' : n ? C.sub : '#1E4A78', border: `1px solid ${armed ? '#4A6B2F' : n ? C.input : '#9DB9DA'}` }}>{armed ? '지도 누르기' : n ? '재배치' : '＋배치'}</button>}
              </div>
            );
          })}
          {!units.length && <div style={{ padding: 12, fontSize: 12, color: C.sub }}>전투편성에 부대가 없습니다.</div>}
        </div>
      </>}
    </div>
  );
}

const pill = { padding: '6px 12px', borderRadius: '999px', background: 'rgba(31,42,36,0.92)', color: '#FFFFFF', fontSize: '12px' };
const HIDE = { style: { display: 'none' } };

function overlayOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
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
    const tool = ro ? null : s.pick ? 'mark' : s.dt || MODE_TOOL[s.mode] || null;
    // 편제 판 (기동 방책도): 이 방책의 전투편성 · 지도에 놓인 부대 (oobId 링크) 수
    const org = s.type === 'friendly' ? orgUnitsOf(sub, s.coa, def, ctx.readOnly) : null;
    const placed = {};
    if (org) for (const sh of (ed.handle.current?.getValue?.()?.shapes) || ed.last?.shapes || s.value?.shapes || []) if (sh && sh.type === 'unit' && sh.oobId) placed[sh.oobId] = (placed[sh.oobId] || 0) + 1;
    const usePalette = s.mode === 'symbol' || s.mode === 'line';
    const item = usePalette && s.sym >= 0 ? pal[s.sym] || null : null;
    const bundle = task.hq ? hqBundle(task, () => self.forceUpdate()) : null;
    const enemyIds = bundle ? enemySheets(bundle, task) : [];
    // reference layers: 상급부대 투명도 (적 상황 sheets when 적 방책 is open) + the other layers checked in 함께 보이기
    const refAll = layerData(sub.overlays, s.coa);
    const reference = [
      ...(bundle ? hqOverlays(bundle, given ? enemyIds : undefined).map((o) => ({ ...o, label: `상급부대 · ${o.label}`, opacity: given ? 1 : 0.55 })) : []),
      ...(given ? [] : MAP_LAYERS.filter((k) => k !== s.type && k !== 'enemy' && s.vis[k] && refAll[k]?.shapes?.length)
        .map((k) => ({ key: `${k}:${refAll[k].coa}:v${refAll[k].version}`, label: `${TAB_NAME[k]} (${coaLabel(refAll[k].coa)})`, color: LAYER_COLOR[k], shapes: refAll[k].shapes, layers: refAll[k].layers, opacity: 0.45 })))
    ];
    const chip = given ? ['교관 제공', '#E2E6DF', '#3D4640']
      : s.saving || s.pending ? ['자동 저장 중', '#F6E7C8', '#7A4700']
        : latest ? [`저장됨 v${latest.version}${latest.auto ? ' · 자동' : ''}`, '#DCE7D0', '#2A3F1A'] : ['미작성', '#E2E6DF', '#59625C'];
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
        style: { height: '44px', padding: '0 12px', border: 'none', ...(first ? {} : { borderLeft: '1px solid #C2C9BF' }), fontSize: '14px', background: on && !given ? '#4A6B2F' : '#FFFFFF', color: on && !given ? '#FFFFFF' : '#1A211D', fontWeight: on ? '600' : '400', opacity: ok ? 1 : 0.4 }
      };
    };
    const setMode = (m) => () => { if (ro) return; self.setState({ mode: m, dt: null, sym: m === 'line' ? -1 : s.sym < 0 ? 0 : s.sym }); };
    const pickDraw = (k) => { if (ro) return; self.setState(s.dt === k ? { dt: null } : { dt: k, mode: MODE_OF[k] }); };
    const pickPal = (i) => {
      if (ro || Date.now() - ed.dragAt < 400) return;
      if (s.mode === 'line' && s.sym === i) { self.setState({ sym: -1 }); return; }
      self.setState({ sym: i, mode: usePalette ? s.mode : 'symbol', dt: null });
    };
    const undoBtn = { height: '44px', padding: '0 12px', borderRadius: '8px', border: '1px solid #C2C9BF', background: '#FFFFFF', fontSize: '13px' };
    const sty = (base, on) => ({ ...base, ...(on ? {} : { opacity: 0.45 }) });
    const geoEdit = {
      key: `${sub.id}.${s.type}.${s.coa}.${s.nonce}`, docKey: `${sub.id}.${s.type}.${s.coa}.${s.nonce}`,
      value: given ? null : s.value,
      area: !given && !s.value?.shapes?.length && !reference.length ? DEFAULT_AREA : null,
      reference, readOnly: ro, valueLabel: `${TAB_NAME[s.type]} (${coaLabel(s.coa)})`, memoryKey: `mdmp.task.${task.id}`,
      defaultUnitSide: 'blue',
      tool, item, unit: s.pick, onPlaced: () => self.setState({ pick: null, msg: '' }), color: colorFor(s.type), width: WIDTHS[s.w] ?? 3, dash: false, pressure: s.pressure, snap: s.snap, palm: s.palm,
      onChange: (json, dirty) => { if (self.state.count !== json.shapes.length) self.setState({ count: json.shapes.length }); if (dirty) changed(self, json); },
      onPen: () => { if (!self.state.penSeen) self.setState({ penSeen: true }); },
      onHistory: (u, r) => { const c = self.state.canUndo; if (c[0] !== u || c[1] !== r) self.setState({ canUndo: [u, r] }); },
      onRelease: () => self.setState({ dt: null, mode: 'pen', sym: self.state.sym }),
      handleRef: ed.handle
    };

    return {
      layerName: given ? TITLE.enemy : String(s.name || '').trim() || defaultName(s.type, s.coa),
      nameHint: defaultName(s.type, s.coa),
      cntText: given ? `상급부대 적 상황 투명도 ${enemyIds.length}장` : `권장 ${lo}–${hi} · 현재 ${n}${n > hi ? ' (과다)' : n < lo ? ' (부족)' : ''}`,
      cntBg: off ? '#F6E7C8' : '#DCE7D0',
      cntFg: off ? '#7A4700' : '#2A3F1A',
      chipText: chip[0], chipBg: chip[1], chipFg: chip[2],
      footNote: foot,
      mapTransform: 'none',
      setPen: setMode('pen'), setSymbol: setMode('symbol'), setLine: setMode('line'), setArea: setMode('area'), setErase: setMode('erase'),
      togglePressure: () => self.setState({ pressure: !s.pressure }), toggleSnap: () => self.setState({ snap: !s.snap }), togglePalm: () => self.setState({ palm: !s.palm }),
      typeTabs: v.typeTabs.map((t, i) => ({ ...t, pick: () => switchDoc(self, MAP_LAYERS[i]) })),
      paletteLabel: given ? '적 상황은 교관이 제공합니다' : v.paletteLabel,
      tools: pal.map((nm, i) => {
        const on = s.sym === i && usePalette;
        return { name: nm, on, op: usePalette ? '1' : '0.45', pick: () => pickPal(i), bg: on ? '#F1F5EC' : '#FFFFFF', bd: on ? '#4A6B2F' : '#C2C9BF' };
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
      $t: texts({ '연결 방책': `연결 방책 · ${coaLabel(s.coa)}${s.coa === 'common' ? ' (모든 방책에 보임)' : ' — 3단계에서 고른 방책'}`, '새 버전으로 저장': s.saving ? '저장 중…' : given ? '교관 제공' : s.coa === 'common' ? '공통 도/서식으로 저장' : `방책 ${s.coa}에 저장` }),
      $el: (key, idx) => {
        switch (key) {
          case 'div#17': return HIDE; // 공통 · 방책 n 단추 줄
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
            return { onClick: () => pickDraw(k), 'aria-pressed': on, style: { height: '44px', padding: '0 12px', borderRadius: '8px', fontSize: '13px', border: on ? '1.5px solid #4A6B2F' : '1px solid #C2C9BF', background: on ? '#F1F5EC' : '#FFFFFF', color: '#1A211D', fontWeight: on ? 700 : 400 } };
          }
          case 'button#51': {
            const i = idx[0], on = s.sym === i && usePalette;
            return { onPointerDown: (e) => startDrag(self, e, i, pal[i]), style: { height: '44px', padding: '0 12px', borderRadius: '8px', fontSize: '13px', fontWeight: '600', opacity: usePalette ? '1' : '0.45', background: on ? '#F1F5EC' : '#FFFFFF', color: '#1A211D', border: `1.5px solid ${on ? '#4A6B2F' : '#C2C9BF'}`, touchAction: 'none' } };
          }
          // the map box: the geo editor (its own 확대 · 회전 · 맞춤 tools) — the prototype's map controls are not needed
          case 'div#52': return { className: 'ov-map', ref: (el) => { if (el && self._mapEl !== el) { self._mapEl = el; self.forceUpdate(); } }, style: { height: 'max(420px, calc(100dvh / var(--z, 1) - 250px))', flex: 'none', position: 'relative', border: '1px solid #D3D8D0', borderRadius: '12px', overflow: 'hidden', background: '#E6EAE0' } };
          case 'dc-import#54': return { geoEdit };
          // the larger map box: the screen body scrolls instead of squeezing the rows above it
          case 'main#3': return { className: 'noshrink ov-main' };
          // 풀화면 편집기 (교관 2026-10-29 「편집기는 풀화면으로 쓰고 싶다」): 위 얇은 줄 (유형 탭 · 이름 · 연결 방책 · 함께 보이기) + 지도가 나머지 전부 — styles.css .scr-Overlay
          // 제목 줄 없음 (교관 2026-10-29 「필요 영역이야?」): 종류 · 연결 방책은 아래 줄에 있고, 도형 수 · 저장 상태 알림은 꼬리줄로
          case 'div#4': return { className: 'ov-title', style: { display: 'none' }, 'aria-hidden': true };
          case 'div#10': return { className: 'ov-types' };
          case 'div#12': return { className: 'ov-meta' };
          case 'section#72': return { className: 'ov-with' };
          case 'div#55': case 'div#60': case 'div#61': case 'div#69': case 'div#70': return HIDE;
          case 'section#79': return { className: 'ov-ver', style: { background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '0', overflowX: 'hidden', overflowY: 'auto' } };
          case 'button:복원': { const o = versions[idx[0]]; return { onClick: () => o && restore(self, o), disabled: ro || !isGeo(o), title: o && !isGeo(o) ? '이전 형식은 불러올 수 없습니다' : undefined }; }
          case 'button:새 버전으로 저장': {
            const ok = !ro && !s.saving && (s.pending || !!latest?.auto);
            return { onClick: () => saveNow(self, true), disabled: !ok, style: { height: '48px', padding: '0 22px', borderRadius: '8px', border: 'none', background: '#4A6B2F', color: '#FFFFFF', fontSize: '16px', fontWeight: '600', ...(ok ? {} : { opacity: 0.45 }) } };
          }
          default: return undefined;
        }
      },
      $after: (key) => {
        if (key === 'a:방책수립으로') return [
          <button key="org" type="button" onClick={() => nav('TaskOrg', s.coa && s.coa !== 'common' ? { coa: s.coa } : undefined)} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>전투편성표</button>,
          <button key="lib" type="button" onClick={() => nav('Library', s.coa && s.coa !== 'common' ? { coa: s.coa } : undefined)} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>보관함</button>
        ];
        switch (key) {
          // 꼬리줄 알림 (제목 줄에서 옮김): 도형 수 · 저장 상태
          case 'span#84': return [
            <span key="cnt" style={{ padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: off ? '#F6E7C8' : '#DCE7D0', color: off ? '#7A4700' : '#2A3F1A', whiteSpace: 'nowrap', flex: 'none' }}>{given ? `상급부대 적 상황 투명도 ${enemyIds.length}장` : `권장 ${lo}–${hi} · 현재 ${n}${n > hi ? ' (과다)' : n < lo ? ' (부족)' : ''}`}</span>,
            <span key="save" style={{ padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: chip[1], color: chip[2], whiteSpace: 'nowrap', flex: 'none' }}>{chip[0]}</span>
          ];
          case 'div#52': return hint ? <div style={{ fontSize: 12, color: C.sub, padding: '2px 4px' }}>{hint}{s.penSeen ? ` · 펜 연결됨 · 필압 ${s.pressure ? '켬' : '끔'}` : ''}</div> : null;
          case 'button:방책 3': return <>{coas.filter((c) => !['1', '2', '3'].includes(c)).map((c) => { const p = coaBtn(c); return <button key={c} {...p}>{coaLabel(c)}</button>; })}</>;
          case 'h2#80': return versions.length ? null : <div style={{ fontSize: 13, color: C.sub, padding: '8px 0', lineHeight: 1.5 }}>{given ? '교관 제공 · 버전 없음' : '아직 저장한 버전이 없습니다.'}</div>;
          case 'div#1': return [
            s.ghost ? <div key="ghost" style={{ ...pill, position: 'fixed', left: s.ghost.x, top: s.ghost.y, transform: 'translate(-50%, -130%)', pointerEvents: 'none', zIndex: 50 }}>{s.ghost.name}</div> : null,
            org && self._mapEl ? createPortal(<OobPanel key="oob" self={self} org={org} placed={placed} ro={ro} coa={s.coa} open={!!s.oobOpen} />, self._mapEl) : null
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
    return { type, coa, ...loadDoc(ctx, type, coa), nonce: 0, sym: 0, mode: 'pen', dt: null, w: 1, msg: '', saving: false, savedAt: null, penSeen: false, canUndo: [false, false], ghost: null, pick: null, oobOpen: readOobOpen() };
  });
}

register('Overlay', overlayOf(GenOverlay, false));
register('DefOverlay', overlayOf(GenDefOverlay, true));
