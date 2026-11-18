// 도/서식 문서 (층 · 방책) 하나: 이름 · 버전 · 이 단말의 미저장 그림 · 불러오기 · 자동 저장 · 문서 바꾸기 (Overlay 화면의 self 를 받는다)
import { TAB_NAME } from '../../map/layers.js';
import { coasOf } from '../../data/answer.js';
import { isEnemyLayer } from '../../../../shared/mdmp.js';
// 저장하는 층: 화면 층 (state.type — 시안 화면은 일곱 층만 안다) + 적 방책의 판 (state.board — 최유력 enemy · 최위험 enemyW)
export const layerOf = (s) => (s.type === 'enemy' && s.board === 'enemyW' ? 'enemyW' : s.type);

export const TITLE = { enemy: '적 방책 (최유력)', enemyW: '적 방책 (최위험)', friendly: '기동 방책도', intel: '정보', fire: '화력', obstacle: '방호', sustain: '지속지원', c2: '지휘통제' };
export const coaLabel = (c) => (c === 'common' ? '공통' : `방책 ${c}`);
export const defaultName = (layer, coa) => (isEnemyLayer(layer) ? TITLE[layer] : `${TITLE[layer]} (${coaLabel(coa)})`);
export const versionsOf = (overlays, layer, coa) => (overlays || []).filter((o) => o.layer === layer && String(o.coa) === String(coa)).sort((a, b) => b.version - a.version || b.id - a.id);
export const isGeo = (o) => !!o && o.format === 'geo';
// changes not yet on the server, kept on this device per (answer, layer, coa)
const DKEY = (sid, layer, coa) => `mdmp.ovgeo.${sid}.${layer}.${coa}`;
export function readDraft(sid, layer, coa) {
  try { const x = JSON.parse(localStorage.getItem(DKEY(sid, layer, coa)) || 'null'); return x && Array.isArray(x.shapes) ? x : null; } catch { return null; }
}
const writeDraft = (sid, layer, coa, d) => { try { localStorage.setItem(DKEY(sid, layer, coa), JSON.stringify(d)); } catch { /* storage full / blocked */ } };
export const dropDraft = (sid, layer, coa) => { try { localStorage.removeItem(DKEY(sid, layer, coa)); } catch { /* blocked */ } };
const sameGeo = (a, b) => JSON.stringify([a?.shapes || [], a?.layers || []]) === JSON.stringify([b?.shapes || [], b?.layers || []]);
export const AUTOSAVE_MS = 1500;

// ── document (layer, coa): latest saved geo version, or this device's unsent changes on top of it
export function loadDoc(ctx, layer, coa) {
  const { sub, readOnly } = ctx;
  const latest = versionsOf(sub.overlays, layer, coa)[0] || null;
  const base = isGeo(latest) ? { shapes: latest.shapes || [], layers: latest.layers || [], name: latest.name || '' } : { shapes: [], layers: [], name: '' };
  const d = readOnly ? null : readDraft(sub.id, layer, coa);
  if (d && (!sameGeo(d, base) || (d.name || '') !== (base.name || ''))) return { value: { shapes: d.shapes, layers: d.layers || [], name: d.name || '' }, name: d.name || '', count: d.shapes.length, pending: true };
  if (d) dropDraft(sub.id, layer, coa);
  return { value: base, name: base.name, count: base.shapes.length, pending: false };
}

// ── 자동 저장
export async function saveNow(self, manual) {
  const ed = self.ed;
  clearTimeout(ed.timer); ed.timer = 0;
  const { store, sub, readOnly } = self.context;
  const s = self.state;
  if (readOnly) return; // 적 방책도 저장한다 — 예전 「교관 제공 · 보기 전용」 때의 「적 방책이면 저장 안 함」 이 남아 학생이 그린 적 방책이 저장되지 않았다 (2026-11-18)
  const layer = layerOf(s), coa = s.coa, name = String(s.name || '').trim();
  const v = ed.handle.current?.getValue() || ed.last || s.value;
  const latest = versionsOf(sub.overlays, layer, coa)[0];
  if (!manual && !s.pending && !ed.changed) return;
  if (!v.shapes.length && !latest) { ed.changed = false; dropDraft(sub.id, layer, coa); self.setState({ pending: false }); return; }
  ed.changed = false;
  self.setState({ saving: true, msg: '' });
  try {
    const o = await store.saveOverlay({ layer, coa, name, format: 'geo', shapes: v.shapes, layers: v.layers, auto: !manual });
    if (!ed.changed) dropDraft(sub.id, layer, coa);
    if (layerOf(self.state) === layer && self.state.coa === coa) self.setState({ saving: false, pending: ed.changed, savedAt: o.createdAt, msg: manual ? `${coaLabel(coa)} ${TAB_NAME[layer]} v${o.version} 저장됨` : '' });
    else self.setState({ saving: false });
  } catch (e) {
    ed.changed = true;
    self.setState({ saving: false, msg: `서버에 저장하지 못했습니다. ${e.message}` });
    clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), 8000);
  }
}
export function changed(self, json) {
  const ed = self.ed, s = self.state, { sub, readOnly } = self.context;
  if (readOnly) return;
  ed.last = { shapes: json.shapes, layers: json.layers };
  ed.changed = true;
  writeDraft(sub.id, layerOf(s), s.coa, { shapes: json.shapes, layers: json.layers, name: s.name, at: new Date().toISOString() });
  clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS);
}
export function flush(self) { if (self.ed?.timer || self.ed?.changed) saveNow(self, false); }

export function switchDoc(self, layer, coaWanted) {
  const ctx = self.context, s = self.state;
  const coas = coasOf(ctx.sub);
  const coa = isEnemyLayer(layer) ? 'common' : coaWanted ?? (isEnemyLayer(s.type) ? coas[0] || '1' : s.coa);
  if (layer === layerOf(s) && coa === s.coa) return;
  flush(self);
  self.ed.last = null; self.ed.changed = false;
  const doc = loadDoc(ctx, layer, coa);
  self.setState({ type: isEnemyLayer(layer) ? 'enemy' : layer, board: isEnemyLayer(layer) ? layer : undefined, coa, ...doc, nonce: s.nonce + 1, sym: (isEnemyLayer(layer) ? 'enemy' : layer) === s.type ? s.sym : 0, msg: '', canUndo: [false, false], pick: null, pv: null });
  if (ctx.mapPane && ctx.mapPane.onLayer) ctx.mapPane.onLayer(isEnemyLayer(layer) ? 'enemy' : layer); // 지도 칸: 칸이 띄운 층과 맞춘다
}
export function restore(self, o) {
  if (self.context.readOnly || !isGeo(o)) return;
  const value = { shapes: o.shapes || [], layers: o.layers || [], name: o.name || '' };
  self.ed.last = value; self.ed.changed = true;
  self.setState({ value, name: value.name, count: value.shapes.length, nonce: self.state.nonce + 1, msg: `v${o.version} 불러옴` });
  clearTimeout(self.ed.timer); self.ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS);
}
