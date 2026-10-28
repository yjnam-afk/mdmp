// 전투편성 편집기 (TaskOrg / DefTaskOrg)
//   편성도: the units of the latest saved version for the COA (?coa=, default '1') — or the unsaved edits kept on this
//           device (localStorage per answer · COA), or the prototype's default organization when nothing is saved yet.
//           자동 정리 켬 → tree layout like the prototype (대대본부 – 예하 부대 – 배속 · 지원 부대 grid);
//           자동 정리 끔 → every box keeps its own position (x, y saved with the unit).
//   펜 도구: 상자 그리기 (draw a box → new unit under the box above it) · 연결선 (line box → box: the upper one becomes the
//           상급 부대) · 필기 입력 (tap a box → write its name on it; the tablet handwriting / keyboard fills the field) ·
//           선택 · 이동 (drag: auto → reorder / drop on a box = 예하로, free → move; lasso selects several) ·
//           지우개 (rub over boxes → remove unit, over a line → cut the link; the pen's eraser end works in any mode)
//           되돌리기 / 다시 (edit history) · 손바닥 방지 (wide touches ignored; after a pen was used, one finger pans)
//           확대 · 축소 ×0.7–1.5 (buttons or two-finger pinch) · 맞춤 (fit the chart) · one finger / wheel pans
//   부대 정보: 부대명 (text field in the 필기 입력 area) · 역할 · 지휘관 · 병력 · 주요 장비 · 편성 관계 · 지원 대상 부대 · 부여 임무
//   저장: 「새 버전으로 저장」 → store.saveOrg({coa, units}) (sub.orgs — the 7단계 부록 전투편성표 reads it)
// Unit: { id, name, role, rel, cmd, strength, mission, parent, support?, x?, y? }
import { createRef } from 'react';
import { register } from './registry.jsx';
import GenTaskOrg from './gen/TaskOrg.jsx';
import GenDefTaskOrg from './gen/DefTaskOrg.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';

// ── geometry (the prototype's chart: 730px wide content, 240×63 HQ box, 175×91 boxes, 14px connector drops)
const CW = 730, GAP = 10, HQW = 240, HQH = 63, BH = 91, DROP = 14, LINEW = 175;
const COLW = (CW - 2 * GAP) / 3;
const DIV_H = 19; // 「배속 · 지원 부대」 divider row
const ZMIN = 0.7, ZMAX = 1.5;
const REL = ['편성', '배속', '작전통제', '직접지원'];
const ROLES = {
  atk: ['지휘', '주공', '조공', '예비', '화력지원', '직접지원'],
  def: ['지휘', '경계', '주전투', '예비', '화력지원', '역습 지원']
};
const ROLE_COLOR = { '주공': ['#1F2A24', '#FFFFFF'], '주전투': ['#1F2A24', '#FFFFFF'], '조공': ['#D6E2EF', '#1E4A78'], '경계': ['#D6E2EF', '#1E4A78'], '예비': ['#E2E6DF', '#2A3F1A'], '화력지원': ['#F7E3CF', '#7A3A06'], '지휘': ['#E2E6DF', '#2A3F1A'] };
const chip = (role) => ROLE_COLOR[role] || ['#EADFCF', '#4A2E15'];
const BLUE = '#1F5FA8';

// the prototype's organization (공격 / 방어)
const U = (id, name, role, rel, parent, support = '') => ({ id, name, role, rel, cmd: '', strength: '', mission: '', parent, support });
const DEFAULT = {
  atk: [U('u0', '대대본부', '지휘', '편성', null), U('u1', '1중대', '조공', '편성', 'u0'), U('u2', '2중대', '주공', '편성', 'u0'), U('u3', '3중대', '예비', '편성', 'u0'), U('u4', '화기중대', '화력지원', '편성', 'u0'),
    U('u5', '전차소대', '주공 지원', '배속', 'u2', 'u2'), U('u6', '공병소대', '장애물 개척', '배속', 'u2', 'u2'), U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0')],
  def: [U('u0', '대대본부', '지휘', '편성', null), U('u1', '1중대', '경계', '편성', 'u0'), U('u2', '2중대', '주전투', '편성', 'u0'), U('u3', '3중대', '예비', '편성', 'u0'), U('u4', '화기중대', '화력지원', '편성', 'u0'),
    U('u5', '전차소대', '역습 지원', '배속', 'u3', 'u3'), U('u6', '공병소대', '장애물 구축', '배속', 'u2', 'u2'), U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0')]
};

const isAtt = (u) => (u.rel || '편성') !== '편성';
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const isFree = (units) => units.some((u) => num(u.x) && num(u.y));
// a unit as saved (fixed key order, no empty position) — also the dirty comparison
const clean = (u) => {
  const o = { id: u.id, name: u.name || '', role: u.role || '', rel: u.rel || '편성', cmd: u.cmd || '', strength: u.strength || '', mission: u.mission || '', parent: u.parent || null, support: u.support || '' };
  if (num(u.x) && num(u.y)) { o.x = Math.round(u.x); o.y = Math.round(u.y); }
  return o;
};
const sameUnits = (a, b) => JSON.stringify((a || []).map(clean)) === JSON.stringify((b || []).map(clean));
const latestOrg = (orgs, coa) => (orgs || []).filter((o) => String(o.coa) === coa).reduce((m, o) => (!m || o.version > m.version || (o.version === m.version && o.id > m.id) ? o : m), null);
const DKEY = (sid, coa) => `mdmp.taskorg.${sid}.${coa}`;
const readDraft = (sid, coa) => { try { return JSON.parse(localStorage.getItem(DKEY(sid, coa)) || 'null'); } catch { return null; } };
const writeDraft = (sid, coa, units) => { try { if (units) localStorage.setItem(DKEY(sid, coa), JSON.stringify({ units: units.map(clean), at: Date.now() })); else localStorage.removeItem(DKEY(sid, coa)); } catch { /* storage blocked */ } };
const PALM = 'mdmp.taskorg.palm';
const readPalm = () => { try { return localStorage.getItem(PALM) !== 'off'; } catch { return true; } };

// is `a` below `b` in the 상급 chain (b an ancestor of a)?
function isBelow(units, a, b) {
  const by = new Map(units.map((u) => [u.id, u]));
  let p = by.get(a)?.parent, n = 0;
  while (p && n++ < 200) { if (p === b) return true; p = by.get(p)?.parent; }
  return false;
}

// ── layout: boxes {id → {x, y, w, h, kind}}, connector primitives, link hit segments, content height
function layout(units) {
  const by = new Map(units.map((u) => [u.id, u]));
  const org = units.filter((u) => !isAtt(u)), att = units.filter(isAtt);
  const kids = new Map(org.map((u) => [u.id, []]));
  const roots = [];
  for (const u of org) { const p = by.get(u.parent); if (p && kids.has(p.id) && p.id !== u.id) kids.get(p.id).push(u); else roots.push(u); }
  const seen = new Set();
  const walk = (u) => { if (seen.has(u.id)) return; seen.add(u.id); kids.get(u.id).forEach(walk); };
  roots.forEach(walk);
  for (const u of org) if (!seen.has(u.id)) { const p = by.get(u.parent); if (p && kids.has(p.id)) kids.set(p.id, kids.get(p.id).filter((k) => k !== u)); roots.push(u); walk(u); }
  const main = roots[0];
  const L = new Map();
  const leaf = (u) => { if (L.has(u.id)) return L.get(u.id); L.set(u.id, 1); const k = kids.get(u.id); const n = k.length ? k.reduce((a, c) => a + leaf(c), 0) : 1; L.set(u.id, n); return n; };
  const T = roots.reduce((a, r) => a + leaf(r), 0) || 1;
  const slot = Math.min(HQW, (CW - GAP * (T - 1)) / T);
  const off = (CW - (T * slot + (T - 1) * GAP)) / 2;
  const box = {}, rows = [];
  const place = (u, s, d) => {
    const n = L.get(u.id), sx = off + s * (slot + GAP), sw = n * slot + (n - 1) * GAP, hq = u === main;
    const w = hq ? Math.min(HQW, sw) : slot;
    box[u.id] = { id: u.id, x: sx + (sw - w) / 2, y: 0, w, h: hq ? HQH : BH, kind: hq ? 'hq' : 'line', d };
    (rows[d] ||= []).push(u.id);
    let c = s;
    for (const k of kids.get(u.id)) { place(k, c, d + 1); c += L.get(k.id); }
  };
  let s0 = 0;
  for (const r of roots) { place(r, s0, 0); s0 += L.get(r.id); }
  let y = 0, bottom = 0;
  rows.forEach((ids) => { const hqOnly = ids.every((id) => box[id].kind === 'hq'); ids.forEach((id) => { box[id].y = y; }); bottom = y + (hqOnly ? HQH : BH) + 2; y += (hqOnly ? HQH : BH) + 2 * DROP + 2; });
  const divY = rows.length ? bottom + 12 : 0;
  const gridY = divY + DIV_H + 8;
  att.forEach((u, i) => { box[u.id] = { id: u.id, x: (i % 3) * (COLW + GAP), y: gridY + Math.floor(i / 3) * (BH + GAP), w: COLW, h: BH, kind: 'att' }; });
  const nRows = Math.ceil(att.length / 3);
  let contentH = att.length ? gridY + nRows * BH + (nRows - 1) * GAP : divY + DIV_H;

  // 자동 정리 끔: own positions
  const free = isFree(units);
  if (free) {
    for (const u of units) {
      const b = box[u.id];
      if (!b) continue;
      if (b.kind !== 'hq') b.w = b.kind === 'att' ? COLW : LINEW;
      if (num(u.x) && num(u.y)) { b.x = u.x; b.y = u.y; }
    }
    contentH = Math.max(40, ...Object.values(box).map((b) => b.y + b.h + 2));
  }

  // connectors
  const rects = [], paths = [], links = [];
  const cx = (b) => b.x + b.w / 2;
  for (const [pid, ks] of kids) {
    const pb = box[pid];
    if (!ks.length || !pb) continue;
    if (!free) {
      const yb = pb.y + pb.h, xs = ks.map((k) => cx(box[k.id])).concat(cx(pb));
      const lo = Math.min(...xs), hi = Math.max(...xs);
      rects.push([cx(pb) - 1, yb, 2, DROP], [lo - 1.5, yb + DROP, hi - lo + 3, 2]);
      for (const k of ks) {
        const kb = box[k.id], top = yb + DROP + 2;
        rects.push([Math.round(cx(kb) - 1), top, 2, Math.max(0, kb.y - top)]);
        const own = [[cx(kb), top, cx(kb), kb.y]];
        if (ks.length === 1) own.push([cx(pb), yb, cx(pb), top], [cx(pb), top, cx(kb), top]);
        links.push({ child: k.id, parent: pid, own });
      }
    } else {
      for (const k of ks) {
        const kb = box[k.id], yb = pb.y + pb.h;
        let seg;
        if (kb.y - yb >= 20) { const m = yb + (kb.y - yb) / 2; seg = [[cx(pb), yb, cx(pb), m], [cx(pb), m, cx(kb), m], [cx(kb), m, cx(kb), kb.y]]; }
        else seg = [[cx(pb), pb.y + pb.h / 2, cx(kb), kb.y + kb.h / 2]];
        paths.push({ d: 'M' + seg.map((s) => `${s[0]} ${s[1]} L${s[2]} ${s[3]}`).join(' M'), dash: false, child: k.id, parent: pid });
        links.push({ child: k.id, parent: pid, own: seg.length > 1 ? seg.slice(1) : seg });
      }
    }
  }
  // 배속 · 지원 부대 → their 상급 부대 (dashed)
  for (const u of att) {
    const pb = box[u.parent], kb = box[u.id];
    if (!pb || !kb || u.parent === u.id) continue;
    const seg = kb.y >= pb.y + pb.h ? [cx(kb), kb.y, cx(pb), pb.y + pb.h] : kb.y + kb.h <= pb.y ? [cx(kb), kb.y + kb.h, cx(pb), pb.y] : [cx(kb), kb.y + kb.h / 2, cx(pb), pb.y + pb.h / 2];
    paths.push({ d: `M${seg[0]} ${seg[1]} L${seg[2]} ${seg[3]}`, dash: true, child: u.id, parent: u.parent, att: true });
    links.push({ child: u.id, parent: u.parent, own: [seg], att: true });
  }
  return { box, rects, paths, links, divY, gridY, contentH, free, main: main?.id || null, kids };
}

const segDist = (p, s) => {
  const [ax, ay, bx, by] = s, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2)) : 0;
  return Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy);
};
const inPoly = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const clampZ = (z) => Math.round(Math.min(ZMAX, Math.max(ZMIN, z)) * 100) / 100;

// ── pointer / edit engine (one per screen instance; reads the current state when called)
function engine(self) {
  const E = { vp: createRef(), inner: createRef(), nameRef: createRef(), touches: new Map(), act: null, penSeen: false, past: [], future: [], lastKey: null, timer: null };
  const st = () => self.state;
  const lay = () => self._lay;
  const info = () => self._info;

  E.msg = (text) => { clearTimeout(E.timer); self.setState({ msg: text }); E.timer = setTimeout(() => self.setState({ msg: null }), 4000); };
  E.persist = (units) => { const i = info(); if (!i || i.readOnly) return; const base = i.saved ? i.saved.units : DEFAULT[i.def ? 'def' : 'atk']; writeDraft(i.sid, i.coa, sameUnits(units, base) ? null : units); };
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

  // chart coordinates of a pointer
  E.pt = (e) => { const r = E.inner.current.getBoundingClientRect(), z = st().zoom; return [(e.clientX - r.left) / z, (e.clientY - r.top) / z]; };
  E.hitBox = (p, skip) => {
    const L = lay(); if (!L) return null;
    const list = st().units.map((u) => L.box[u.id]).filter(Boolean).reverse();
    return list.find((b) => !(skip && skip.has(b.id)) && p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h) || null;
  };
  E.hitLink = (p, tol = 7) => {
    const L = lay(); if (!L) return null;
    const vis = (l) => !l.att || E.attVisible(l);
    let best = null, bd = tol;
    for (const l of L.links) { if (!vis(l)) continue; for (const s of l.own) { const d = segDist(p, s); if (d <= bd) { bd = d; best = l; } } }
    return best;
  };
  E.attVisible = (l) => { const s = st(); return lay()?.free || s.mode === 'link' || s.mode === 'erase' || l.child === self._selId || l.parent === self._selId; };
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
  E.newUnit = (rect) => {
    const s = st(), L = lay(), units = s.units;
    const n = units.reduce((m, u) => Math.max(m, Number(String(u.id).replace(/\D/g, '')) || 0), -1) + 1;
    const cxr = rect.x + rect.w / 2;
    // 상급 부대: the box above the drawn box (horizontally closest), else the 대대본부
    let parent = null, best = Infinity;
    for (const u of units) {
      const b = L.box[u.id]; if (!b || b.y + b.h > rect.y + 12) continue;
      const dx = cxr < b.x ? b.x - cxr : cxr > b.x + b.w ? cxr - b.x - b.w : 0;
      const d = dx * 3 + (rect.y - b.y - b.h);
      if (d < best) { best = d; parent = u.id; }
    }
    if (!parent) parent = L.main;
    const u = { id: 'u' + n, name: '', role: '', rel: '편성', cmd: '', strength: '', mission: '', parent, support: '' };
    let next;
    if (L.free) {
      const w = LINEW;
      u.x = Math.round(Math.max(0, Math.min(CW - w, rect.x))); u.y = Math.round(Math.max(0, rect.y));
      next = [...units, u];
    } else {
      // keep left-to-right order among the siblings
      const sibs = units.filter((x) => !isAtt(x) && x.parent === parent && L.box[x.id]);
      const after = sibs.filter((x) => L.box[x.id].x + L.box[x.id].w / 2 < cxr).pop();
      const before = sibs.find((x) => L.box[x.id].x + L.box[x.id].w / 2 >= cxr);
      next = units.slice();
      if (before) next.splice(next.indexOf(before), 0, u); else if (after) next.splice(next.indexOf(after) + 1, 0, u); else next.push(u);
    }
    E.commit(next, null, { selId: u.id, multi: [], editing: u.id });
    const pn = units.find((x) => x.id === parent);
    E.msg(`새 부대 상자 · 상급 부대: ${pn?.name || '없음'} — 상자 위 칸에 부대명을 쓰세요`);
  };
  E.link = (a, b) => {
    const s = st(), L = lay(), units = s.units;
    const ba = L.box[a], bb = L.box[b];
    let child = a, par = b;
    if (ba && bb && ba.y + ba.h / 2 < bb.y + bb.h / 2 - 10) { child = b; par = a; } // the upper box is the 상급 부대
    if (isBelow(units, par, child)) { const t = child; child = par; par = t; }
    const cu = units.find((u) => u.id === child), pu = units.find((u) => u.id === par);
    if (cu.parent === par) { E.msg(`${cu.name || '부대'}의 상급 부대는 이미 ${pu.name || '부대'}입니다`); return; }
    E.commit(units.map((u) => (u.id === child ? { ...u, parent: par } : u)), null, { selId: child, multi: [] });
    E.msg(`${cu.name || '부대'} → 상급 부대: ${pu.name || '부대'}`);
  };
  E.erase = (ids, linkChildren) => {
    const units = st().units;
    if (!ids.size && !linkChildren.size) return;
    const by = new Map(units.map((u) => [u.id, u]));
    const up = (pid) => { let n = 0; while (pid && ids.has(pid) && n++ < 200) pid = by.get(pid)?.parent || null; return pid || null; };
    const next = units.filter((u) => !ids.has(u.id)).map((u) => ({ ...u, parent: linkChildren.has(u.id) ? null : up(u.parent), support: ids.has(u.support) ? '' : u.support || '' }));
    const names = [...ids].map((id) => by.get(id)?.name || '부대');
    E.commit(next, null, { editing: null, multi: [] });
    E.msg(ids.size ? `지움: ${names.join(', ')}${linkChildren.size ? ` · 연결선 ${linkChildren.size}개` : ''} — 되돌리기로 복구` : `연결선 ${linkChildren.size}개를 지웠습니다 — 되돌리기로 복구`);
  };
  E.drop = (a, p) => {
    const s = st(), L = lay(), units = s.units;
    const moving = a.group;
    const dx = p[0] - a.start[0], dy = p[1] - a.start[1];
    if (L.free) {
      E.commit(units.map((u) => {
        if (!moving.has(u.id)) return u;
        const b = L.box[u.id];
        return { ...u, x: Math.round(Math.max(0, Math.min(CW - b.w, b.x + dx))), y: Math.round(Math.max(0, b.y + dy)) };
      }));
      return;
    }
    const id = a.hit.id, u0 = units.find((u) => u.id === id), b0 = L.box[id];
    const tgt = a.target;
    if (tgt) {
      const tu = units.find((u) => u.id === tgt);
      E.commit([...units.filter((u) => u.id !== id), { ...u0, parent: tgt }], null, { selId: id, multi: [] });
      E.msg(`${u0.name || '부대'} → 상급 부대: ${tu?.name || '부대'}`);
      return;
    }
    if (a.swap) {
      const rest = units.filter((u) => u.id !== id), tu = units.find((u) => u.id === a.swap);
      const next = rest.slice(), ti = next.indexOf(tu);
      next.splice(units.indexOf(u0) < units.indexOf(tu) ? ti + 1 : ti, 0, u0);
      E.commit(next);
      return;
    }
    // reorder among the siblings (tree row) or within the 배속 · 지원 grid
    const ncx = b0.x + b0.w / 2 + dx;
    const rest = units.filter((u) => u.id !== id);
    let sibs, idx;
    if (isAtt(u0)) {
      sibs = rest.filter(isAtt);
      const col = Math.max(0, Math.min(2, Math.floor((b0.x + dx + b0.w / 2) / (COLW + GAP))));
      const row = Math.max(0, Math.round((b0.y + dy - L.gridY) / (BH + GAP)));
      idx = Math.min(sibs.length, row * 3 + col);
    } else {
      sibs = rest.filter((u) => !isAtt(u) && (u.parent || null) === (u0.parent || null) && L.box[u.id]);
      idx = sibs.filter((u) => L.box[u.id].x + L.box[u.id].w / 2 < ncx).length;
    }
    const next = rest.slice();
    if (idx < sibs.length) next.splice(next.indexOf(sibs[idx]), 0, u0);
    else if (sibs.length) next.splice(next.indexOf(sibs[sibs.length - 1]) + 1, 0, u0);
    else next.push(u0);
    if (!sameUnits(next, units)) E.commit(next);
  };
  E.toggleAuto = () => {
    const L = lay(), units = st().units;
    if (L.free) { E.commit(units.map((u) => { const { x, y, ...r } = u; return r; })); E.msg('자동 정리: 편성도를 다시 정렬했습니다'); }
    else { E.commit(units.map((u) => (L.box[u.id] ? { ...u, x: Math.round(L.box[u.id].x), y: Math.round(L.box[u.id].y) } : u))); E.msg('자동 정리 끔: 상자를 끌어 원하는 위치에 놓을 수 있습니다'); }
  };

  // erase hits along the path
  const eraseAt = (a, p) => {
    const b = E.hitBox(p);
    if (b) { a.units.add(b.id); return; }
    const l = E.hitLink(p);
    if (l) a.links.add(l.child);
  };
  const eraseSeg = (a, from, to) => {
    const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 4));
    for (let i = 1; i <= n; i++) eraseAt(a, [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]);
  };

  E.down = (e) => {
    if (e.target.closest && e.target.closest('input,select,textarea')) return;
    const s = st(), ro = info()?.readOnly;
    if (e.pointerType === 'touch') {
      if (s.palm && e.width > 40) return; // 손바닥
      E.touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (E.touches.size === 2) {
        const [p1, p2] = [...E.touches.values()];
        E.act = { kind: 'pinch', d0: Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) || 1, z0: s.zoom, m0: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], pan0: s.pan };
        self.forceUpdate();
        return;
      }
      if (E.touches.size > 2) return;
    }
    if (e.pointerType === 'pen') E.penSeen = true;
    if (E.act) return;
    if (e.button !== 0 && e.button !== 5 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const p = E.pt(e), hit = E.hitBox(p);
    const mode = ro ? 'view' : (e.buttons & 32) || e.button === 5 ? 'erase' : s.mode;
    const touch = e.pointerType === 'touch';
    let kind = mode;
    if (touch && s.palm && E.penSeen) kind = hit && mode !== 'erase' && mode !== 'box' && mode !== 'link' ? (mode === 'move' ? 'move' : 'tap') : 'pan';
    else if (mode === 'view' || mode === 'write') kind = hit ? 'tap' : touch ? 'pan' : 'tap';
    else if (mode === 'move' && !hit) kind = touch ? 'pan' : 'lasso';
    else if (mode === 'link' && !hit) kind = touch ? 'pan' : 'tap';
    const a = { id: e.pointerId, kind, mode, start: p, sx: e.clientX, sy: e.clientY, pts: [p], hit, moved: false, pan0: s.pan, cur: p };
    if (kind === 'move') {
      const multi = s.multi.includes(hit.id) && L().free ? s.multi : [hit.id];
      a.group = new Set(multi);
      // a box can't go under itself or its 예하 부대
      a.skip = new Set(s.units.filter((u) => a.group.has(u.id) || [...a.group].some((g) => isBelow(s.units, u.id, g))).map((u) => u.id));
    }
    if (kind === 'erase') { a.units = new Set(); a.links = new Set(); }
    E.act = a;
  };
  const L = () => lay();
  E.move = (e) => {
    if (E.touches.has(e.pointerId)) E.touches.set(e.pointerId, [e.clientX, e.clientY]);
    const a = E.act; if (!a) return;
    if (a.kind === 'pinch') {
      if (E.touches.size < 2) return;
      const [p1, p2] = [...E.touches.values()];
      const z = clampZ(a.z0 * Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) / a.d0);
      const m = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
      self.setState({ zoom: z, pan: E.clampPan({ x: a.pan0.x + m[0] - a.m0[0], y: a.pan0.y + m[1] - a.m0[1] }, z) });
      return;
    }
    if (e.pointerId !== a.id) return;
    const dx = e.clientX - a.sx, dy = e.clientY - a.sy;
    if (!a.moved && Math.hypot(dx, dy) < 6) return;
    a.moved = true;
    const p = E.pt(e), last = a.pts[a.pts.length - 1];
    switch (a.kind) {
      case 'pan': self.setState({ pan: E.clampPan({ x: a.pan0.x + dx, y: a.pan0.y + dy }, st().zoom) }); return;
      case 'box': case 'lasso': a.pts.push(p); break;
      case 'link': a.cur = p; { const t = E.hitBox(p, new Set([a.hit?.id])); a.target = t ? t.id : null; } break;
      case 'move': a.cur = p; if (!L().free) {
        // over a sibling → change the order; over another unit → becomes its 예하 (not under a 배속 · 지원 부대)
        const us = st().units, t = E.hitBox(p, a.skip), u0 = us.find((u) => u.id === a.hit.id), tu = t && us.find((u) => u.id === t.id);
        const sib = tu && (isAtt(u0) ? isAtt(tu) : !isAtt(tu) && (tu.parent || null) === (u0.parent || null));
        a.target = tu && !sib && !(isAtt(tu) && !isAtt(u0)) ? tu.id : null;
        a.swap = sib ? tu.id : null;
      } break;
      case 'erase': eraseSeg(a, last, p); a.pts.push(p); break;
      default: return;
    }
    self.forceUpdate();
  };
  E.up = (e) => {
    E.touches.delete(e.pointerId);
    const a = E.act; if (!a) return;
    if (a.kind === 'pinch') { if (E.touches.size === 0) { E.act = null; self.forceUpdate(); } return; }
    if (e.pointerId !== a.id) return;
    E.act = null;
    if (e.type === 'pointercancel') { self.forceUpdate(); return; }
    const p = a.moved ? E.pt(e) : a.start;
    if (!a.moved) {
      // tap
      if (a.kind === 'erase') { eraseAt(a, p); E.erase(a.units, a.links); }
      else if (a.hit && a.mode === 'write') E.select(a.hit.id, { editing: a.hit.id });
      else if (a.hit) E.select(a.hit.id, { editing: null });
      else self.setState({ editing: null, ...(a.kind === 'lasso' ? { multi: [] } : {}) });
      self.forceUpdate();
      return;
    }
    switch (a.kind) {
      case 'box': {
        const xs = a.pts.map((q) => q[0]), ys = a.pts.map((q) => q[1]);
        const r = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        if (r.w < 30 || r.h < 20) E.msg('상자가 너무 작습니다 · 사각형을 조금 더 크게 그리세요');
        else E.newUnit(r);
        break;
      }
      case 'link':
        if (a.hit && a.target) E.link(a.hit.id, a.target);
        else E.msg('한 상자에서 다른 상자까지 선을 이어 그으세요');
        break;
      case 'move': E.drop(a, p); break;
      case 'lasso': {
        const ids = st().units.filter((u) => { const b = lay().box[u.id]; return b && inPoly([b.x + b.w / 2, b.y + b.h / 2], a.pts); }).map((u) => u.id);
        self.setState({ multi: ids, selId: ids[0] || st().selId });
        if (ids.length) E.msg(`${ids.length}개 부대 선택${lay().free ? ' · 끌어서 함께 옮깁니다' : ''}`);
        break;
      }
      case 'erase': E.erase(a.units, a.links); break;
      default:
    }
    self.forceUpdate();
  };
  E.wheel = (e) => { const s = st(); self.setState({ pan: E.clampPan({ x: s.pan.x - (e.shiftKey ? e.deltaY : e.deltaX), y: s.pan.y - (e.shiftKey ? 0 : e.deltaY) }, s.zoom) }); };
  return E;
}

// ── chart (replaces the prototype's static chart in the same place, same look)
function Chart({ self, L, units, selId, multi, zoom, pan, vh, editing, readOnly }) {
  const E = self._eng, a = E.act, by = new Map(units.map((u) => [u.id, u]));
  const moving = a && a.kind === 'move' && a.moved ? a.group : null;
  const mdx = moving ? a.cur[0] - a.start[0] : 0, mdy = moving ? a.cur[1] - a.start[1] : 0;
  const erasing = a && a.kind === 'erase' ? a : null;
  const target = a && (a.kind === 'link' || a.kind === 'move') ? a.target : null;
  const swap = a && a.kind === 'move' ? a.swap : null;
  const sel = new Set(multi.length ? multi : selId ? [selId] : []);
  const showAtt = (p) => L.free || self.state.mode === 'link' || self.state.mode === 'erase' || p.child === selId || p.parent === selId;
  const box = (u) => {
    const b = L.box[u.id]; if (!b) return null;
    const on = sel.has(u.id), att = b.kind === 'att', hq = b.kind === 'hq';
    const c = chip(u.role);
    const gone = erasing && erasing.units.has(u.id);
    const mv = moving && moving.has(u.id);
    const sup = u.support && by.get(u.support);
    const name = u.name || '(부대명)';
    return (
      <button key={u.id} data-unit={u.id} tabIndex={0} aria-pressed={on}
        onClick={(e) => { if (e.detail === 0) E.select(u.id); }}
        style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, boxSizing: 'border-box', padding: hq ? '8px 12px' : '8px 10px', borderRadius: '4px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: hq ? '3px' : '5px', minHeight: hq ? undefined : '84px',
          background: on || target === u.id || swap === u.id ? '#F1F5EC' : att ? '#FFFFFF' : '#DCE7F5', border: on || target === u.id ? '3px solid #4A6B2F' : att ? `2px dashed ${BLUE}` : `2px solid ${BLUE}`,
          opacity: gone ? 0.3 : 1, transform: mv ? `translate(${mdx}px, ${mdy}px)` : undefined, boxShadow: mv ? '0 6px 16px rgba(0,0,0,.18)' : undefined, zIndex: mv ? 3 : 1, touchAction: 'none', cursor: readOnly ? 'default' : 'pointer' }}>
        <span style={{ fontSize: hq ? '15px' : '14px', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', color: u.name ? undefined : '#8A938C', visibility: editing === u.id ? 'hidden' : undefined }}>{name}</span>
        {hq ? <span style={{ fontSize: '12px', color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{u.role || '[역할]'} · 병력 {u.strength || '[ ]'}</span> : <>
          <span style={{ alignSelf: 'flex-start', padding: '2px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', background: c[0], color: c[1], whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', boxSizing: 'border-box' }}>{u.role || '[역할]'}</span>
          <span style={{ fontSize: '12px', color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{att ? `${u.rel}${sup ? ` (${sup.name || '부대'})` : ''}` : `병력 ${u.strength || '[ ]'}`}</span>
        </>}
      </button>
    );
  };
  const eb = editing && L.box[editing];
  const hb = a && a.hit && L.box[a.hit.id];
  return (
    <div ref={E.vp} onPointerDown={E.down} onPointerMove={E.move} onPointerUp={E.up} onPointerCancel={E.up} onWheel={E.wheel}
      style={{ position: 'relative', height: vh, overflow: 'hidden', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', flex: 'none' }}>
      <div ref={E.inner} style={{ position: 'absolute', left: 0, top: 0, width: CW, height: L.contentH, transformOrigin: '50% 0', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
        <svg width={CW} height={L.contentH} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden="true">
          {L.rects.map((r, i) => <rect key={i} x={r[0]} y={r[1]} width={r[2]} height={r[3]} fill={BLUE} shapeRendering="crispEdges" />)}
          {L.paths.filter((p) => !p.att || showAtt(p)).map((p, i) => (
            <path key={i} d={p.d} fill="none" stroke={erasing && erasing.links.has(p.child) ? C.red : BLUE} strokeWidth={p.att ? 1.5 : 2} strokeDasharray={p.dash ? '6 4' : undefined} opacity={p.att ? 0.8 : 1} />
          ))}
          {erasing && L.links.filter((l) => erasing.links.has(l.child) && !l.att).map((l, i) => l.own.map((s, j) => <line key={i + '-' + j} x1={s[0]} y1={s[1]} x2={s[2]} y2={s[3]} stroke={C.red} strokeWidth="4" />))}
        </svg>
        {!L.free && (
          <div style={{ position: 'absolute', left: 0, top: L.divY, width: CW, display: 'flex', alignItems: 'center', gap: '10px', pointerEvents: 'none' }}>
            <span style={{ fontSize: '13px', fontWeight: '600' }}>배속 · 지원 부대</span>
            <div style={{ flex: '1', height: '1px', background: '#D3D8D0' }} />
          </div>
        )}
        {units.map(box)}
        <svg width={CW} height={L.contentH} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 4 }} aria-hidden="true">
          {a && (a.kind === 'box' || a.kind === 'lasso') && a.moved && <polyline points={a.pts.map((q) => q.join(',')).join(' ')} fill={a.kind === 'lasso' ? 'rgba(74,107,47,.08)' : 'none'} stroke={a.kind === 'lasso' ? C.green : C.dark} strokeWidth="2" strokeDasharray={a.kind === 'lasso' ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />}
          {a && a.kind === 'box' && a.moved && (() => { const xs = a.pts.map((q) => q[0]), ys = a.pts.map((q) => q[1]); return <rect x={Math.min(...xs)} y={Math.min(...ys)} width={Math.max(...xs) - Math.min(...xs)} height={Math.max(...ys) - Math.min(...ys)} fill="rgba(220,231,245,.5)" stroke={BLUE} strokeWidth="1.5" strokeDasharray="6 4" />; })()}
          {a && a.kind === 'link' && a.moved && hb && <line x1={hb.x + hb.w / 2} y1={hb.y + hb.h / 2} x2={a.cur[0]} y2={a.cur[1]} stroke={BLUE} strokeWidth="2.5" strokeLinecap="round" />}
          {erasing && erasing.pts.length > 1 && <polyline points={erasing.pts.map((q) => q.join(',')).join(' ')} fill="none" stroke="#8A938C" strokeOpacity=".45" strokeWidth="14" strokeLinejoin="round" strokeLinecap="round" />}
        </svg>
        {eb && !readOnly && (
          <input autoFocus aria-label="부대명 (상자 위 필기)" placeholder="부대명 쓰기" value={by.get(editing)?.name || ''}
            onChange={(e) => E.setField(editing, 'name', e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') self.setState({ editing: null }); }}
            onBlur={() => self.setState({ editing: null })}
            style={{ position: 'absolute', zIndex: 5, left: eb.x + 6, top: eb.y + 5, width: eb.w - 12, height: 28, boxSizing: 'border-box', padding: '0 6px', border: '1.5px dashed #8FA17D', borderRadius: 6, background: '#FBFCF8', fontSize: eb.kind === 'hq' ? 15 : 14, fontWeight: 700, color: C.ink, outline: 'none' }} />
        )}
      </div>
    </div>
  );
}

const SEG_BTN = (on) => ({ height: '44px', padding: '0 14px', border: 'none', borderLeft: '1px solid #C2C9BF', fontSize: '14px', fontWeight: on ? '700' : '400', background: on ? '#4A6B2F' : '#FFFFFF', color: on ? '#FFFFFF' : '#1A211D' });
const BTN = { height: '44px', padding: '0 12px', borderRadius: '8px', border: '1px solid #C2C9BF', background: '#FFFFFF', fontSize: '13px' };

function orgOf(Gen, def) {
  const W = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student' || !self.state.units) return {};
    const { sub, store, readOnly } = ctx;
    const coa = String(ctx.params?.coa || '1');
    const s = self.state;
    const E = (self._eng ||= engine(self));
    const saved = latestOrg(sub.orgs, coa);
    const units = s.units;
    self._info = { sid: sub.id, coa, saved, readOnly, def };
    const L = layout(units);
    const vh = Math.round(Math.min(420, Math.max(160, L.contentH)));
    L.vh = vh;
    self._lay = L;
    const selId = units.some((u) => u.id === s.selId) ? s.selId : units[0]?.id || null;
    self._selId = selId;
    const cur = units.find((u) => u.id === selId) || null;
    const dirty = !saved || !sameUnits(units, saved.units);
    const isDefault = !saved && sameUnits(units, DEFAULT[def ? 'def' : 'atk']);
    const auto = !L.free;
    const sw = { snap: auto, palm: s.palm };
    const sBg = {}, sBd = {}, sText = {};
    Object.keys(sw).forEach((k) => { sBg[k] = sw[k] ? '#F1F5EC' : '#FFFFFF'; sBd[k] = sw[k] ? '#4A6B2F' : '#C2C9BF'; sText[k] = sw[k] ? '켬' : '끔'; });
    const roles = ROLES[def ? 'def' : 'atk'];
    const roleList = cur && cur.role && !roles.includes(cur.role) ? [...roles, cur.role] : roles;
    const coas = (() => { const c = sub.steps?.coa?.coas; const l = Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; return l.includes(coa) ? l : [...l, coa]; })();
    const hint = readOnly ? '제출한 답안입니다 · 편성도는 읽기 전용입니다 (확대 · 이동만 가능).'
      : s.mode === 'move' && auto ? '펜으로 상자를 끌어 순서를 바꾸거나 다른 부대 위에 놓아 그 예하로 옮기고, 올가미로 여러 개를 선택합니다.' : undefined;
    const canUndo = !readOnly && E.past.length > 0, canRedo = !readOnly && E.future.length > 0;
    const canSave = !readOnly && !s.saving && dirty;
    const save = async () => {
      if (!canSave) return;
      self.setState({ saving: true });
      try {
        const o = await store.saveOrg({ coa, units: units.map(clean) });
        writeDraft(sub.id, coa, null);
        self.setState({ saving: false });
        E.msg(`방책 ${coa} 전투편성을 v${o.version}으로 저장했습니다`);
      } catch (e) {
        self.setState({ saving: false });
        E.msg(`저장하지 못했습니다 (${e.message}) · 편집 내용은 이 단말에 보관됩니다`);
      }
    };
    const fieldOf = (k) => field(cur ? cur[k] : '', (x) => cur && E.setField(cur.id, k, x), readOnly || !cur);
    const noop = () => {};

    return {
      chipText: s.saving ? '저장 중…' : !dirty ? `저장됨 v${saved.version}` : isDefault ? '기본 편성 · 저장 안 됨' : '수정됨 · 저장 안 됨',
      chipBg: dirty ? '#F6E7C8' : '#DCE7D0',
      chipFg: dirty ? '#7A4700' : '#2A3F1A',
      modeHint: s.msg || hint || v.modeHint,
      snap: auto, sBg, sBd, sText,
      toggleSnap: readOnly ? noop : E.toggleAuto,
      togglePalm: () => { const p = !s.palm; try { localStorage.setItem(PALM, p ? 'on' : 'off'); } catch { /* ignore */ } self.setState({ palm: p }); E.msg(p ? '손바닥 방지 켬: 넓은 접촉은 무시하고, 펜을 쓰면 손가락은 화면 이동만 합니다' : '손바닥 방지 끔: 손가락으로도 그립니다'); },
      zoomIn: () => E.zoomTo(s.zoom + 0.1),
      zoomOut: () => E.zoomTo(s.zoom - 0.1),
      fit: E.fit,
      zoomText: s.zoom.toFixed(1),
      ...(readOnly ? { setBox: noop, setLink: noop, setWrite: noop, setMove: noop, setErase: noop } : {}),
      sel: { name: cur ? cur.name || '(부대명 없음)' : '부대' },
      relations: REL.map((n) => { const on = cur && (cur.rel || '편성') === n; return { name: n, bg: on ? '#4A6B2F' : '#FFFFFF', fg: on ? '#FFFFFF' : '#1A211D', fw: on ? '700' : '400' }; }),
      save,
      $t: texts({
        '전투편성 (방책 1)': `전투편성 (방책 ${coa})`,
        '새 버전으로 저장': s.saving ? '저장 중…' : undefined
      }),
      $el: (key, idx) => {
        switch (key) {
          case 'section:펜 도구': return readOnly ? { style: { background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: '12px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }, 'aria-disabled': true } : undefined;
          case 'div#9': return readOnly ? { style: { display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '6px', opacity: 0.45, pointerEvents: 'none' } } : undefined;
          case 'button#28': return readOnly ? { disabled: true, style: { ...BTN, ...{ background: sBg.snap, border: `1px solid ${sBd.snap}`, color: '#1A211D', opacity: 0.45 } } } : undefined;
          case 'button:되돌리기': return { onClick: E.undo, disabled: !canUndo, style: { ...BTN, color: '#1A211D', opacity: canUndo ? 1 : 0.45 } };
          case 'button:다시': return { onClick: E.redo, disabled: !canRedo, style: { ...BTN, color: '#1A211D', opacity: canRedo ? 1 : 0.45 } };
          case 'div#33': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'span#63': return { style: { fontSize: '12px', color: '#59625C', width: '52px' } };
          // 부대명: the 필기 입력 area holds a text field (tablet handwriting / keyboard → text)
          case 'div:필기 입력 영역': return { role: undefined, 'aria-label': undefined, onClick: () => E.nameRef.current && E.nameRef.current.focus() };
          case 'span#59': return (cur && cur.name) || s.nameFocus ? { style: { display: 'none' } } : undefined;
          case 'input:[계급 · 성명]': return fieldOf('cmd');
          case 'input:[인원 / 장비]': return fieldOf('strength');
          case 'textarea:예: 주공 · 목표 1 확보': case 'textarea:예: BP 1 · 접근로 A 차단': return fieldOf('mission');
          case 'button#65': { const n = REL[idx[0]]; return { onClick: () => { if (!readOnly && cur && cur.rel !== n) E.commit(units.map((u) => (u.id === cur.id ? { ...u, rel: n } : u))); }, 'aria-pressed': !!cur && (cur.rel || '편성') === n, disabled: readOnly || !cur }; }
          case 'button:새 버전으로 저장': return { disabled: !canSave, style: { height: '48px', padding: '0 22px', borderRadius: '8px', border: 'none', background: '#4A6B2F', color: '#FFFFFF', fontSize: '16px', fontWeight: '600', opacity: canSave || s.saving ? 1 : 0.5 }, title: readOnly ? '제출한 답안은 저장할 수 없습니다' : !dirty ? '바뀐 내용이 없습니다' : undefined };
          default: return undefined;
        }
      },
      $after: (key) => {
        switch (key) {
          // 방책 선택 (header, beside the title)
          case 'div#5': return coas.length > 1 ? (
            <div role="group" aria-label="방책 선택" style={{ display: 'flex', border: '1px solid #C2C9BF', borderRadius: '8px', overflow: 'hidden', flex: 'none' }}>
              {coas.map((c, i) => (
                <button key={c} aria-pressed={c === coa} onClick={() => { if (c !== coa) ctx.nav('TaskOrg', { coa: c }); }}
                  style={{ height: '44px', padding: '0 12px', border: 'none', borderLeft: i ? '1px solid #C2C9BF' : 'none', fontSize: '13px', background: c === coa ? '#1F2A24' : '#FFFFFF', color: c === coa ? '#FFFFFF' : '#1A211D', fontWeight: c === coa ? 700 : 400 }}>방책 {c}</button>
              ))}
            </div>
          ) : null;
          case 'div#33': return <Chart self={self} L={L} units={units} selId={selId} multi={s.multi} zoom={s.zoom} pan={s.pan} vh={vh} editing={s.editing} readOnly={readOnly} />;
          case 'span#59': return (
            <input ref={E.nameRef} aria-label="부대명" value={cur ? cur.name || '' : ''} readOnly={readOnly || !cur}
              onChange={(e) => { if (!readOnly && cur) E.setField(cur.id, 'name', e.target.value); }}
              onFocus={() => self.setState({ nameFocus: true })} onBlur={() => self.setState({ nameFocus: false })}
              style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', boxSizing: 'border-box', padding: '0 10px 4px', border: 'none', background: 'transparent', fontSize: '15px', fontWeight: 600, color: C.ink, outline: 'none' }} />
          );
          // 역할 (under the name / 지휘관 / 병력 row)
          case 'div#56': return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', color: '#59625C', width: '52px' }}>역할</span>
              <div role="group" aria-label="역할" style={{ display: 'flex', border: '1px solid #C2C9BF', borderRadius: '8px', overflow: 'hidden' }}>
                {roleList.map((r) => { const on = !!cur && cur.role === r; return (
                  <button key={r} aria-pressed={on} disabled={readOnly || !cur} onClick={() => { if (cur && !on) E.commit(units.map((u) => (u.id === cur.id ? { ...u, role: r } : u))); }}
                    style={{ ...SEG_BTN(on), padding: '0 12px' }}>{r}</button>
                ); })}
              </div>
            </div>
          );
          // 지원 대상 부대 (after the 편성 관계 choice)
          case 'div#64': return (
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#59625C', flex: '1', minWidth: '220px' }}>
              지원 대상 부대
              <select value={cur?.support || ''} disabled={readOnly || !cur} onChange={(e) => cur && E.commit(units.map((u) => (u.id === cur.id ? { ...u, support: e.target.value } : u)))}
                style={{ flex: '1', minWidth: 0, height: '44px', boxSizing: 'border-box', padding: '0 8px', border: '1px solid #C2C9BF', borderRadius: '8px', fontSize: '14px', color: '#1A211D', background: '#FFFFFF' }}>
                <option value="">없음</option>
                {units.filter((u) => u.id !== cur?.id).map((u) => <option key={u.id} value={u.id}>{u.name || '(부대명)'}</option>)}
              </select>
            </label>
          );
          default: return null;
        }
      }
    };
  }, (self, props, ctx) => {
    if (!ctx || ctx.role !== 'student' || !ctx.sub) return {};
    const coa = String(ctx.params?.coa || '1');
    const saved = latestOrg(ctx.sub.orgs, coa);
    const draft = !ctx.readOnly ? readDraft(ctx.sub.id, coa) : null;
    const restore = draft && Array.isArray(draft.units) && (!saved || !sameUnits(draft.units, saved.units));
    const units = restore ? draft.units : saved ? saved.units : DEFAULT[ctx.task.type === 'def' ? 'def' : 'atk'];
    const pick = units[2] || units[0];
    return {
      units: units.map((u) => ({ ...u })), selId: pick ? pick.id : null, multi: [], pan: { x: 0, y: 0 }, palm: readPalm(), editing: null, saving: false, nameFocus: false,
      msg: restore ? '저장하지 않은 편집 내용을 이 단말에서 불러왔습니다 · 「새 버전으로 저장」으로 버전을 남기세요' : null
    };
  });
  class Org extends W {
    componentDidMount() { super.componentDidMount?.(); if (this.state.msg) { const E = (this._eng ||= engine(this)); E.timer = setTimeout(() => this.setState({ msg: null }), 6000); } }
    componentWillUnmount() { if (this._eng) clearTimeout(this._eng.timer); super.componentWillUnmount?.(); }
  }
  return Org;
}
register('TaskOrg', orgOf(GenTaskOrg, false));
register('DefTaskOrg', orgOf(GenDefTaskOrg, true));
