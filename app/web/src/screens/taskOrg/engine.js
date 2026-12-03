import { createRef } from 'react';
import { ECHS, symOf, defaultUnits, clean, subtreeEnd, sameUnits, latestOrg, writeDraft, isBelow } from './units.js';
import { echelonOf } from '../../../../shared/echelon.js';
import { CW, clampZ } from './layout.js';

// ── edit engine (one per screen instance; reads the current state when called): 되돌리기 · 자동 저장 · 편제 트리 단추 · 확대 · 맞춤.
//   편성도 위 손가락 · 펜 조작 (상자 그리기 · 선 잇기 · 끌어 옮기기 · 지우개 경로) 은 편성도를 보기 전용으로 바꾼 뒤 연결된 곳이 없어 지웠다 (2026-11-12)
export function engine(self) {
  const E = { nameRef: createRef(), past: [], future: [], lastKey: null, timer: null };
  const st = () => self.state;
  const lay = () => self._lay;
  const info = () => self._info;

  E.msg = (text) => { clearTimeout(E.timer); self.setState({ msg: text }); E.timer = setTimeout(() => self.setState({ msg: null }), 4000); };
  // 기본 편성 = 작전 부대 (i.unit — 과제의 task.unit) 의 것: 중대 · 연대 과제도 「기본 편성 그대로」 를 제 편성과 견준다 (사용자 2026-12-03)
  E.persist = (units) => { const i = info(); if (!i || i.readOnly) return; const base = i.saved ? i.saved.units : defaultUnits(i.unit, i.def); writeDraft(i.sid, i.coa, sameUnits(units, base) ? null : units); E.auto(); };
  // 자동 저장 (도/서식 편집기와 같은 규칙): 바뀌고 1.5초 뒤 이 방책의 자동 저장 버전으로; ✕ 닫기가 버전으로 고정한다 (fix). 기본 편성 그대로면 저장하지 않는다
  E.auto = () => { clearTimeout(E.autoT); E.autoT = setTimeout(() => E.autoSave(false), 1500); };
  E.autoSave = async (fix) => {
    clearTimeout(E.autoT); E.autoT = null;
    const i = info(), ctx = self.context;
    if (!i || i.readOnly || !ctx?.store) return;
    if (E.saving) { if (!fix) E.auto(); return; }
    const units = st().units, saved = latestOrg(ctx.sub.orgs, i.coa);
    const same = saved ? sameUnits(units, saved.units) : sameUnits(units, defaultUnits(i.unit, i.def));
    if (same && !(fix && saved?.auto)) return;
    E.saving = true;
    try { await ctx.store.saveOrg({ coa: i.coa, units: units.map(clean), auto: !fix }); writeDraft(i.sid, i.coa, null); }
    catch (e) { E.msg(`서버에 저장하지 못했습니다. ${e.message}`); if (!fix) E.auto(); }
    E.saving = false;
    self.forceUpdate?.();
  };
  E.commit = (next, key = null, extra = {}) => {
    if (info()?.readOnly) return;
    if (key === null || key !== E.lastKey) { E.past.push(st().units); if (E.past.length > 100) E.past.shift(); }
    E.future = []; E.lastKey = key;
    self.setState({ units: next, ...extra });
    E.persist(next);
  };
  E.undo = () => { if (info()?.readOnly || !E.past.length) return; E.future.push(st().units); const u = E.past.pop(); E.lastKey = null; self.setState({ units: u, editing: null }); E.persist(u); };
  E.redo = () => { if (info()?.readOnly || !E.future.length) return; E.past.push(st().units); const u = E.future.pop(); E.lastKey = null; self.setState({ units: u, editing: null }); E.persist(u); };
  E.setField = (id, k, val) => E.commit(st().units.map((u) => (u.id === id ? { ...u, [k]: val } : u)), `${id}:${k}`);
  E.select = (id, extra = {}) => { E.lastKey = null; self.setState({ selId: id, multi: [], ...extra }); };

  E.clampPan = (pan, z) => {
    const L = lay(); const vh = L?.vh || 300, ch = L?.contentH || 300;
    const ex = Math.max(0, (CW * z - CW) / 2) + (z > 1 ? 40 : 0);
    const minY = Math.min(0, vh - ch * z - 16);
    return { x: Math.max(-ex, Math.min(ex, pan.x)), y: Math.max(minY, Math.min(0, pan.y)) };
  };
  E.zoomTo = (z) => { const nz = clampZ(z); self.setState({ zoom: nz, pan: E.clampPan(st().pan, nz) }); };
  E.fit = () => {
    const L = lay(); if (!L) return;
    const bs = Object.values(L.box);
    if (!bs.length) { self.setState({ zoom: 1, pan: { x: 0, y: 0 } }); return; }
    const top = Math.min(...bs.map((b) => b.y)), bot = L.contentH;
    const z = clampZ(Math.floor(Math.min(1, L.vh / Math.max(1, bot - Math.min(0, top))) * 10) / 10);
    self.setState({ zoom: z, pan: { x: 0, y: 0 } });
  };

  // units ops
  E.erase = (ids, linkChildren) => {
    const units = st().units;
    if (!ids.size && !linkChildren.size) return;
    const by = new Map(units.map((u) => [u.id, u]));
    const up = (pid) => { let n = 0; while (pid && ids.has(pid) && n++ < 200) pid = by.get(pid)?.parent || null; return pid || null; };
    const next = units.filter((u) => !ids.has(u.id)).map((u) => ({ ...u, parent: linkChildren.has(u.id) ? null : up(u.parent), support: ids.has(u.support) ? '' : u.support || '' }));
    const names = [...ids].map((id) => by.get(id)?.name || '부대');
    E.commit(next, null, { editing: null, multi: [] });
    E.msg(ids.size ? `지움: ${names.join(', ')}${linkChildren.size ? ` · 연결선 ${linkChildren.size}개` : ''}` : `연결선 ${linkChildren.size}개 지움`);
  };
  // 트리 단추: ＋ 예하 부대 (고른 부대 아래, 그 예하 뒤) · ＋ 같은 급 (고른 부대의 상급 아래, 그 부대 묶음 뒤) · ▲ ▼ · 상급 바꾸기
  E.addUnit = (selId, asKid) => {
    const units = st().units, sel = units.find((u) => u.id === selId) || null;
    const n = units.reduce((m, u) => Math.max(m, Number(String(u.id).replace(/\D/g, '')) || 0), -1) + 1;
    const parent = sel ? (asKid ? sel.id : sel.parent || null) : (lay()?.main || null);
    const pu = units.find((u) => u.id === parent) || null;
    const pe = pu ? symOf(pu, info()?.unit).echelon : echelonOf(info()?.unit).code; // 상급 없이 추가: 작전 부대의 제대 (대대 = '16' 그대로 · 중대 15 · 연대 17 — 사용자 2026-12-03)
    const ei = ECHS.findIndex(([c]) => c === pe);
    const echelon = ei > 0 ? ECHS[ei - 1][0] : ei === 0 ? ECHS[0][0] : '15';
    const u = { id: 'u' + n, name: '', role: '', rel: '편성', cmd: '', strength: '', mission: '', parent, support: '', echelon, branch: '121100', hq: false };
    const next = units.slice();
    next.splice(sel ? subtreeEnd(units, sel.id) : units.length, 0, u);
    E.commit(next, null, { selId: u.id, multi: [], editing: null, collapsed: st().collapsed.filter((c) => c !== parent) });
    E.msg(`새 부대 · 상급 부대: ${pu?.name || '없음'}`);
    setTimeout(() => E.nameRef.current && E.nameRef.current.focus(), 0);
  };
  E.moveSib = (id, dir) => {
    const units = st().units, u0 = units.find((u) => u.id === id);
    if (!u0) return;
    const sibs = units.filter((u) => (u.parent || null) === (u0.parent || null));
    const i = sibs.indexOf(u0), j = i + dir;
    if (j < 0 || j >= sibs.length) return;
    // swap the two sibling subtrees' positions in the array
    const blockOf = (s) => { const start = units.indexOf(s); return [start, subtreeEnd(units, s.id)]; };
    const [a0, a1] = blockOf(sibs[i]), [b0, b1] = blockOf(sibs[j]);
    const A = units.slice(a0, a1), B = units.slice(b0, b1);
    const next = dir > 0 ? [...units.slice(0, a0), ...B, ...units.slice(a1, b0), ...A, ...units.slice(b1)] : [...units.slice(0, b0), ...A, ...units.slice(b1, a0), ...B, ...units.slice(a1)];
    E.commit(next, null, { selId: id });
  };
  E.setParent = (id, pid) => {
    const units = st().units, u0 = units.find((u) => u.id === id);
    if (!u0 || (u0.parent || null) === (pid || null) || pid === id || (pid && isBelow(units, pid, id))) return;
    const block = units.slice(units.indexOf(u0), subtreeEnd(units, id));
    const rest = units.filter((u) => !block.includes(u));
    const moved = block.map((u) => (u.id === id ? { ...u, parent: pid || null } : u));
    const at = pid ? subtreeEnd(rest, pid) : rest.length;
    E.commit([...rest.slice(0, at), ...moved, ...rest.slice(at)], null, { selId: id });
    const pu = units.find((u) => u.id === pid);
    E.msg(`${u0.name || '부대'} → 상급 부대: ${pu?.name || '없음'}`);
  };
  E.toggleAuto = () => {
    const L = lay(), units = st().units;
    if (L.free) { E.commit(units.map((u) => { const { x, y, ...r } = u; return r; })); E.msg('자동 정리 켬'); }
    else { E.commit(units.map((u) => (L.box[u.id] ? { ...u, x: Math.round(L.box[u.id].x), y: Math.round(L.box[u.id].y) } : u))); E.msg('자동 정리 끔'); }
  };

  return E;
}
