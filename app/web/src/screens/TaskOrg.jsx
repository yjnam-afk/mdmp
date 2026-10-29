// 전투편성 편집기 (TaskOrg / DefTaskOrg) — 편집기 전체 화면 (단계 바 없음 · 꼬리줄의 「방책수립으로」 로 돌아간다)
//   편제 트리 (기본 · aetem BlueOrbatPanel / OrbatTree 처럼): the units of the latest saved version for the COA (?coa=,
//           default '1') — or the unsaved edits kept on this device (localStorage per answer · COA), or the prototype's
//           default organization when nothing is saved yet. 줄마다 연결선 (├ └) · ▶/▼ 접기 · 2525D 아군 부호 (제대 · 병과 ·
//           본부 → buildSidc, 안 적었으면 부대명에서 읽는다 — OrderDoc 의 전투편성표 칸과 같은 규칙) · 부대명 · 역할 · 편성
//           관계 · 병력. 줄을 누르면 고른다 (태블릿: 끌기 없음 — 교관 2026-10-29). 고른 줄 아래 단추: ＋ 예하 부대 · ＋ 같은 급 ·
//           ▲ ▼ (형제 순서) · ✕ 삭제 (예하는 한 단계 올라감) · 되돌리기 / 다시.
//   편성도 (보기): the prototype's box chart with the same units (부호 포함) — 누르면 고르고, 손가락 / 휠로 옮기고, 확대 · 축소 ·
//           맞춤. 상자 · 선은 트리에서 고친다 (펜 도구 없음).
//   부대 정보: 부대 부호 (제대 · 병과 · 본부) · 부대명 · 지휘관 · 병력 · 주요 장비 · 역할 · 상급 부대 · 편성 관계 · 지원 대상 부대 · 부여 임무
//   저장: 「새 버전으로 저장」 → store.saveOrg({coa, units}) (sub.orgs — the 7단계 부록 전투편성표 reads it)
//   꼬리줄: 방책수립으로 · 방책도 편집기 (이 방책의 아군 방책도) · 도/서식 보관함 · 새 버전으로 저장
// Unit: { id, name, role, rel, cmd, strength, mission, parent, support?, echelon?, branch?, hq?, x?, y? }
import { createRef, useEffect, useRef } from 'react';
import { register } from './registry.jsx';
import GenTaskOrg from './gen/TaskOrg.jsx';
import GenDefTaskOrg from './gen/DefTaskOrg.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';
import { drawMilitarySymbol } from '@geo/lib/editor/symbols';
import { buildSidc } from '@geo/lib/sidc/sidcCode';

// ── 부호: 제대 · 병과 (2525D 코드 — 편집기 unitOptions 의 부분집합 · 대대급 전투편성에 쓰는 것)
const ECHS = [['12', '분대'], ['14', '소대'], ['15', '중대'], ['16', '대대'], ['17', '연대'], ['18', '여단'], ['21', '사단']];
const BRS = [['121100', '보병'], ['121102', '기계화보병'], ['120500', '기갑 (전차)'], ['121300', '정찰'], ['120400', '대전차'], ['130300', '포병'], ['130301', '자주포'], ['130800', '박격포'],
  ['140700', '공병'], ['111000', '통신'], ['130100', '방공'], ['140100', '화생방'], ['120600', '항공'], ['121900', '드론'], ['151000', '정보'], ['141200', '헌병'], ['161300', '의무'], ['161100', '정비'], ['163400', '보급'], ['163600', '수송']];
const ECH_NAME = Object.fromEntries(ECHS), BR_NAME = Object.fromEntries(BRS);
// 안 적은 제대 · 병과는 부대명에서 (OrderDoc 전투편성표 칸과 같은 규칙)
const ECH_WORD = [['군단', '22'], ['사단', '21'], ['여단', '18'], ['연대', '17'], ['대대', '16'], ['중대', '15'], ['소대', '14'], ['분대', '12']];
const BR_WORD = [[/자주포/, '130301'], [/박격포|화기/, '130800'], [/포병|포대|사포|곡사/, '130300'], [/대전차|무반동/, '120400'], [/전차|기갑/, '120500'], [/기계화|기보/, '121102'],
  [/정찰|수색/, '121300'], [/정보/, '151000'], [/공병/, '140700'], [/통신/, '111000'], [/방공|대공/, '130100'], [/화학|화생방/, '140100'], [/항공|헬기/, '120600'], [/드론|무인/, '121900'],
  [/헌병/, '141200'], [/의무/, '161300'], [/정비/, '161100'], [/보급|군수/, '163400'], [/수송/, '163600']];
const echOfName = (n) => (ECH_WORD.find(([w]) => (n || '').includes(w)) || [null, '15'])[1];
const brOfName = (n) => (BR_WORD.find(([re]) => re.test(n || '')) || [null, '121100'])[1];
const symOf = (u) => ({ echelon: u.echelon || echOfName(u.name), branch: u.branch || brOfName(u.name), hq: typeof u.hq === 'boolean' ? u.hq : /본부/.test(u.name || '') });
const sidcOf = (u) => { const s = symOf(u); return buildSidc('blue', s.echelon, s.branch, s.hq); };

// 부호 그림 (aetem OrbatTree Sym · OrderDoc OSym — the symbol set loads on first use, so retry a few times)
function Sym({ sidc, size = 32 }) {
  const ref = useRef(null);
  useEffect(() => {
    let t = 0, tries = 0;
    const draw = () => {
      const c = ref.current; if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = size * dpr; c.height = size * dpr;
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size, size);
      let ok = false;
      try { ok = drawMilitarySymbol(ctx, size / 2, size / 2, size * 0.7, 'blue', sidc, 'normal', false); } catch { ok = false; }
      if (ok === false && tries++ < 10) t = setTimeout(draw, 300);
    };
    draw();
    return () => clearTimeout(t);
  }, [sidc, size]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: size, height: size, flex: 'none' }} />;
}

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
const U = (id, name, role, rel, parent, support = '', echelon = '15', branch = '121100', hq = false) => ({ id, name, role, rel, cmd: '', strength: '', mission: '', parent, support, echelon, branch, hq });
const DEFAULT = {
  atk: [U('u0', '대대본부', '지휘', '편성', null, '', '16', '121100', true), U('u1', '1중대', '조공', '편성', 'u0'), U('u2', '2중대', '주공', '편성', 'u0'), U('u3', '3중대', '예비', '편성', 'u0'), U('u4', '화기중대', '화력지원', '편성', 'u0', '', '15', '130800'),
    U('u5', '전차소대', '주공 지원', '배속', 'u2', 'u2', '14', '120500'), U('u6', '공병소대', '장애물 개척', '배속', 'u2', 'u2', '14', '140700'), U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0', '', '16', '130300')],
  def: [U('u0', '대대본부', '지휘', '편성', null, '', '16', '121100', true), U('u1', '1중대', '경계', '편성', 'u0'), U('u2', '2중대', '주전투', '편성', 'u0'), U('u3', '3중대', '예비', '편성', 'u0'), U('u4', '화기중대', '화력지원', '편성', 'u0', '', '15', '130800'),
    U('u5', '전차소대', '역습 지원', '배속', 'u3', 'u3', '14', '120500'), U('u6', '공병소대', '장애물 구축', '배속', 'u2', 'u2', '14', '140700'), U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0', '', '16', '130300')]
};

const isAtt = (u) => (u.rel || '편성') !== '편성';
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const isFree = (units) => units.some((u) => num(u.x) && num(u.y));
// a unit as saved (fixed key order, no empty position) — also the dirty comparison
const clean = (u) => {
  const o = { id: u.id, name: u.name || '', role: u.role || '', rel: u.rel || '편성', cmd: u.cmd || '', strength: u.strength || '', mission: u.mission || '', parent: u.parent || null, support: u.support || '' };
  if (u.echelon) o.echelon = String(u.echelon);
  if (u.branch) o.branch = String(u.branch);
  if (typeof u.hq === 'boolean') o.hq = u.hq;
  if (u.pers && PERS.some(([k]) => u.pers[k] !== '' && u.pers[k] != null)) o.pers = Object.fromEntries(PERS.map(([k]) => [k, u.pers[k] === '' || u.pers[k] == null ? '' : String(u.pers[k])]));
  if (num(u.x) && num(u.y)) { o.x = Math.round(u.x); o.y = Math.round(u.y); }
  return o;
};
// 인원 (aetem 편제 관리: 장교 · 부사관 · 병 → 계; 빈 칸 = 미설정)
const PERS = [['off', '장교'], ['nco', '부사관'], ['enl', '병']];
const persTotal = (u) => { const p = u.pers || {}; const v = PERS.map(([k]) => p[k]).filter((x) => x !== '' && x != null && Number.isFinite(Number(x))); return v.length ? v.reduce((a, x) => a + Number(x), 0) : null; };
const VIEW = 'mdmp.taskorg.view';
const readView = () => { try { return localStorage.getItem(VIEW) === 'chart' ? 'chart' : 'tree'; } catch { return 'tree'; } };

// ── 편제 트리 줄 (aetem blueOrbat buildRows): 뿌리 (상급 없음) 부터 배열 순서대로, 접힌 줄의 예하는 건너뛴다
function treeRows(units, collapsed) {
  const by = new Map(units.map((u) => [u.id, u]));
  const kids = new Map(units.map((u) => [u.id, []]));
  const roots = [];
  for (const u of units) { const p = u.parent && u.parent !== u.id ? by.get(u.parent) : null; if (p) kids.get(p.id).push(u); else roots.push(u); }
  const out = [], seen = new Set();
  const walk = (list, depth, guides) => {
    list.forEach((u, i) => {
      if (seen.has(u.id)) return;
      seen.add(u.id);
      const ch = kids.get(u.id), last = i === list.length - 1, col = collapsed.includes(u.id);
      out.push({ u, depth, guides, last, hasKids: ch.length > 0, collapsed: col });
      if (ch.length && !col) walk(ch, depth + 1, depth === 0 ? [] : [...guides, !last]);
      else if (ch.length) { const hide = (l) => l.forEach((k) => { if (!seen.has(k.id)) { seen.add(k.id); hide(kids.get(k.id)); } }); hide(ch); } // 접힘: 예하는 보이지 않되 뿌리로 올라오지 않는다
    });
  };
  walk(roots, 0, []);
  for (const u of units) if (!seen.has(u.id)) walk([u], 0, []); // a cycle: show its units at the root
  return out;
}
// the index after `id` and all its 예하 (where a new 같은 급 부대 goes)
function subtreeEnd(units, id) {
  const under = new Set([id]);
  let grew = true;
  while (grew) { grew = false; for (const u of units) if (!under.has(u.id) && under.has(u.parent)) { under.add(u.id); grew = true; } }
  let end = 0;
  units.forEach((u, i) => { if (under.has(u.id)) end = i + 1; });
  return end;
}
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
  // 트리 단추: ＋ 예하 부대 (고른 부대 아래, 그 예하 뒤) · ＋ 같은 급 (고른 부대의 상급 아래, 그 부대 묶음 뒤) · ▲ ▼ · 상급 바꾸기
  E.addUnit = (selId, asKid) => {
    const units = st().units, sel = units.find((u) => u.id === selId) || null;
    const n = units.reduce((m, u) => Math.max(m, Number(String(u.id).replace(/\D/g, '')) || 0), -1) + 1;
    const parent = sel ? (asKid ? sel.id : sel.parent || null) : (lay()?.main || null);
    const pu = units.find((u) => u.id === parent) || null;
    const pe = pu ? symOf(pu).echelon : '16';
    const ei = ECHS.findIndex(([c]) => c === pe);
    const echelon = ei > 0 ? ECHS[ei - 1][0] : ei === 0 ? ECHS[0][0] : '15';
    const u = { id: 'u' + n, name: '', role: '', rel: '편성', cmd: '', strength: '', mission: '', parent, support: '', echelon, branch: '121100', hq: false };
    const next = units.slice();
    next.splice(sel ? subtreeEnd(units, sel.id) : units.length, 0, u);
    E.commit(next, null, { selId: u.id, multi: [], editing: null, collapsed: st().collapsed.filter((c) => c !== parent) });
    E.msg(`새 부대 · 상급 부대: ${pu?.name || '없음'} — 부대 정보 칸에 부대명을 적으세요`);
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
    const mode = 'view'; // 편성도는 보기 · 고르기 · 옮겨 보기만 — 상자 · 선은 편제 트리에서 고친다 (펜 도구 없음)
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
        <span style={{ position: 'absolute', right: 6, top: hq ? 4 : 6, pointerEvents: 'none' }}><Sym sidc={sidcOf(u)} size={hq ? 40 : 34} /></span>
        <span style={{ fontSize: hq ? '15px' : '14px', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 'calc(100% - 40px)', color: u.name ? undefined : '#8A938C', visibility: editing === u.id ? 'hidden' : undefined }}>{name}</span>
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

// ── 편제 트리 (aetem OrbatTree: 연결선 ├ └ · 접기 · 부호) — 줄을 누르면 고른다
const IND = 20, GUIDE = '#B8BFB5';
const Guide = ({ on }) => <span style={{ width: IND, flex: 'none', alignSelf: 'stretch', position: 'relative' }}>{on && <span style={{ position: 'absolute', left: IND / 2, top: 0, bottom: 0, borderLeft: `1px solid ${GUIDE}` }} />}</span>;
const Elbow = ({ cont }) => (
  <span style={{ width: IND, flex: 'none', alignSelf: 'stretch', position: 'relative' }}>
    <span style={{ position: 'absolute', left: IND / 2, top: 0, height: cont ? '100%' : '50%', borderLeft: `1px solid ${GUIDE}` }} />
    <span style={{ position: 'absolute', left: IND / 2, top: '50%', width: IND / 2, borderTop: `1px solid ${GUIDE}` }} />
  </span>
);
const TBTN = (dis) => ({ height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', color: '#1A211D', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', opacity: dis ? 0.45 : 1, flex: 'none' });
function Tree({ self, units, selId, collapsed }) {
  const E = self._eng, by = new Map(units.map((u) => [u.id, u]));
  const rows = treeRows(units, collapsed);
  const flip = (id) => self.setState({ collapsed: collapsed.includes(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id] });
  return (
    <div role="tree" aria-label="편제 트리" style={{ border: '1px solid #D3D8D0', borderRadius: 8, padding: 4, background: '#FBFCF8' }}>
      {rows.map((r) => {
        const u = r.u, on = u.id === selId, c = chip(u.role), att = isAtt(u), sup = u.support && by.get(u.support), pt = persTotal(u);
        return (
          <div key={u.id} role="treeitem" aria-selected={on} aria-level={r.depth + 1} data-unit={u.id} onClick={() => E.select(u.id, { editing: null })}
            style={{ display: 'flex', alignItems: 'stretch', minHeight: 46, borderRadius: 8, background: on ? '#F1F5EC' : 'transparent', boxShadow: on ? 'inset 0 0 0 2px #4A6B2F' : 'none', cursor: 'pointer' }}>
            {r.guides.map((g, i) => <Guide key={i} on={g} />)}
            {r.depth > 0 && <Elbow cont={!r.last} />}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, padding: '2px 10px 2px 2px' }}>
              {r.hasKids
                ? <button type="button" aria-label={r.collapsed ? '펼치기' : '접기'} onClick={(e) => { e.stopPropagation(); flip(u.id); }} style={{ width: 28, height: 28, padding: 0, border: 'none', background: 'transparent', color: '#59625C', fontSize: 10, flex: 'none' }}>{r.collapsed ? '▶' : '▼'}</button>
                : <span style={{ width: 28, flex: 'none' }} />}
              <Sym sidc={sidcOf(u)} size={36} />
              <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: u.name ? C.ink : '#8A938C', flex: '1 1 80px', minWidth: 0 }}>{u.name || '(부대명)'}</span>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4, flexWrap: 'wrap', flex: '0 1 auto', minWidth: 0 }}>
                {u.role && <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: c[0], color: c[1], whiteSpace: 'nowrap' }}>{u.role}</span>}
                {att && <span style={{ fontSize: 12, color: '#7A4700', background: '#F6E7C8', padding: '2px 8px', borderRadius: 999, whiteSpace: 'nowrap' }}>{u.rel}{sup ? ` · ${sup.name || '부대'}` : ''}</span>}
                {(pt != null || u.strength) && <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', minWidth: 48, textAlign: 'right' }}>{pt != null ? `${pt}명` : u.strength}</span>}
              </span>
            </div>
          </div>
        );
      })}
      {!rows.length && <div style={{ padding: 12, fontSize: 13, color: C.sub }}>부대가 없습니다 — 「＋ 예하 부대」 로 더합니다.</div>}
    </div>
  );
}
// SIDC 읽기 (aetem SidcReadout): 1003 10 0 0 · 제대 · 병과 · 0000 — 제대 · 병과 자리를 짙게
const SidcReadout = ({ sidc }) => (
  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: '#8A938C', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>
    {sidc.slice(0, 4)} {sidc.slice(4, 6)} {sidc.slice(6, 7)} {sidc.slice(7, 8)} <b style={{ color: '#1F5FA8' }}>{sidc.slice(8, 10)}</b> <b style={{ color: '#1F5FA8' }}>{sidc.slice(10, 16)}</b> {sidc.slice(16)}
  </span>
);
const CARD = { border: '1px solid #D3D8D0', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, background: '#FFFFFF' };
const CARD_H = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, color: C.ink };
const LBL = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub, minWidth: 0 };
const RL = { ...LBL, flex: '1 1 120px' }; // a label in a row (flex-basis is width there, not height)
const INP = { height: 42, boxSizing: 'border-box', padding: '0 10px', border: '1px solid #C2C9BF', borderRadius: 8, fontSize: 14, color: '#1A211D', background: '#FFFFFF', fontFamily: 'inherit', minWidth: 0, width: '100%' };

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
    const view = s.view === 'chart' ? 'chart' : 'tree';
    const hint = readOnly ? '제출한 답안입니다 · 읽기 전용입니다.'
      : view === 'tree' ? '줄을 눌러 부대를 고르고, 아래 단추로 예하 부대를 더하거나 순서를 바꿉니다 · 제대 · 병과 · 역할 · 상급 부대는 부대 정보에서.'
        : '편성도는 보기용입니다 — 누르면 고르고, 손가락 · 휠로 옮기고 두 손가락으로 확대 · 축소합니다. 상자 · 선은 편제 트리에서 고칩니다.';
    const setView = (x) => { try { localStorage.setItem(VIEW, x); } catch { /* ignore */ } self.setState({ view: x }); };
    const canUndo = !readOnly && E.past.length > 0, canRedo = !readOnly && E.future.length > 0;
    const sy = cur ? symOf(cur) : null;
    const setSym = (k, val) => cur && E.commit(units.map((u) => (u.id === cur.id ? { ...u, ...symOf(u), [k]: val } : u)), null, { selId: cur.id });
    const parentOpts = cur ? units.filter((u) => u.id !== cur.id && !isBelow(units, u.id, cur.id)) : [];
    const sibs = cur ? units.filter((u) => (u.parent || null) === (cur.parent || null)) : [], si = cur ? sibs.indexOf(cur) : -1;
    const sel = { height: 44, boxSizing: 'border-box', padding: '0 8px', border: '1px solid #C2C9BF', borderRadius: 8, fontSize: 14, color: '#1A211D', background: '#FFFFFF', minWidth: 0, flex: '1 1 120px' };
    const vbtn = (x, label) => <button key={x} type="button" aria-pressed={view === x} onClick={() => setView(x)} style={{ ...SEG_BTN(view === x), padding: '0 14px', borderLeft: x === 'tree' ? 'none' : undefined }}>{label}</button>;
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
      sel: { name: '부대 편집' },
      save,
      $t: texts({
        ' 정보': '',
        '전투편성 (방책 1)': `전투편성 (방책 ${coa})`,
        '부대명 (펜으로 쓰기)': '부대명',
        '두 손가락으로 확대·축소 · 한 손가락으로 이동 · 펜으로 그리기': '두 손가락으로 확대 · 축소 · 한 손가락으로 이동 · 상자를 누르면 고릅니다',
        '새 버전으로 저장': s.saving ? '저장 중…' : undefined
      }),
      $el: (key, idx) => {
        switch (key) {
          // 펜 도구 없음 (태블릿: 끌기 · 그리기 대신 트리 단추) · 확대 줄은 편성도 보기에서만
          case 'section:펜 도구': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#30': return view === 'chart' ? { className: 'to-zoom', style: { display: 'flex', alignItems: 'center', gap: '6px', order: 1 } } : { style: { display: 'none' }, 'aria-hidden': true };
          case 'section:편성도': return { className: 'to-tree' };
          case 'section:부대 정보': return { className: 'to-info' };
          case 'div#4': return { className: 'to-head' };
          case 'h2#55': case 'div#56': case 'div#62': case 'label#66': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#33': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'button:새 버전으로 저장': return { disabled: !canSave, style: { height: '48px', padding: '0 22px', borderRadius: '8px', border: 'none', background: '#4A6B2F', color: '#FFFFFF', fontSize: '16px', fontWeight: '600', opacity: canSave || s.saving ? 1 : 0.5 }, title: readOnly ? '제출한 답안은 저장할 수 없습니다' : !dirty ? '바뀐 내용이 없습니다' : undefined };
          default: return undefined;
        }
      },
      $after: (key) => {
        switch (key) {
          // 꼬리줄: 방책도 편집기 (이 방책의 아군 방책도) · 도/서식 보관함 — 편집기끼리 오간다 (Overlay 와 짝)
          case 'a:방책수립으로': return [
            <button key="ov" type="button" onClick={() => ctx.nav('Overlay', { layer: 'friendly', coa })} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontWeight: 600, color: C.ink, fontFamily: 'inherit', flex: 'none' }}>방책도 편집기</button>,
            <button key="lib" type="button" onClick={() => ctx.nav('Library', { coa })} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontWeight: 600, color: C.ink, fontFamily: 'inherit', flex: 'none' }}>도/서식 보관함</button>
          ];
          // 방책 선택 (header, beside the title)
          case 'div#5': return null;
          // 편제 목록 (왼쪽 칸 · aetem 편제 관리): 이 과제의 방책마다 전투편성 — 저장 버전 · 부대 수
          case 'div#4': return (
            <section key="list" className="to-list" aria-label="편제 목록" style={{ background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ ...CARD_H, marginBottom: 2 }}><span>편제 목록 <span style={{ fontSize: 11, fontWeight: 400, color: C.sub }}>방책 {coas.length}</span></span></div>
              {coas.map((c) => { const o = latestOrg(sub.orgs, c), on = c === coa; return (
                <button key={c} type="button" aria-pressed={on} onClick={() => { if (!on) ctx.nav('TaskOrg', { coa: c }); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '6px 10px', borderRadius: 8, border: on ? '1px solid #4A6B2F' : '1px solid #E3E7E0', background: on ? '#F1F5EC' : '#FFFFFF', color: C.ink, fontFamily: 'inherit', textAlign: 'left' }}>
                  <span style={{ fontSize: 14, fontWeight: on ? 700 : 500, flex: 1 }}>방책 {c}</span>
                  <span style={{ fontSize: 11, color: C.sub, whiteSpace: 'nowrap' }}>{on ? `부대 ${units.length}${saved ? ` · v${saved.version}` : ''}` : o ? `부대 ${(o.units || []).length} · v${o.version}` : '미작성'}</span>
                </button>
              ); })}
            </section>
          );
          // 편성도 머리줄: 트리 | 편성도 · 되돌리기 · 다시 · 안내 (알림)
          case 'div#30': return (
            <div key="head" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 15, fontWeight: 700, marginRight: 4 }}>편제 트리 <span style={{ fontSize: 11, fontWeight: 400, color: C.sub }}>부대 {units.length}{(() => { const t = units.map(persTotal).filter((x) => x != null); return t.length ? ` · 인원 ${t.reduce((a, x) => a + x, 0)}` : ''; })()}</span></span>
              <div role="group" aria-label="보기" style={{ display: 'flex', border: '1px solid #C2C9BF', borderRadius: 8, overflow: 'hidden', flex: 'none' }}>{vbtn('tree', '편제 트리')}{vbtn('chart', '편성도')}</div>
              {!readOnly && <button type="button" onClick={E.undo} disabled={!canUndo} style={{ ...BTN, color: '#1A211D', opacity: canUndo ? 1 : 0.45 }}>되돌리기</button>}
              {!readOnly && <button type="button" onClick={E.redo} disabled={!canRedo} style={{ ...BTN, color: '#1A211D', opacity: canRedo ? 1 : 0.45 }}>다시</button>}
              <span role="status" style={{ flex: '1 1 240px', fontSize: 12, color: s.msg ? '#7A4700' : '#59625C', lineHeight: 1.4 }}>{s.msg || hint}</span>
            </div>
          );
          case 'div#33': return <div key="body" className="to-body" style={{ order: 2 }}>{view === 'tree'
            ? <Tree self={self} units={units} selId={selId} collapsed={s.collapsed || []} />
            : <Chart self={self} L={L} units={units} selId={selId} multi={s.multi} zoom={s.zoom} pan={s.pan} vh={vh} editing={s.editing} readOnly={readOnly} />}</div>;
          // 부대 편집 (aetem 편제 관리 오른쪽 칸): 단추 줄 · 부대 정보 (부호 · SIDC · 제대 · 병과 · 부대명 · 지휘소 · 상급 부대) · 편성 · 인원
          case 'h2#55': {
            const setP = (k, val) => cur && E.setField(cur.id, 'pers', { ...(cur.pers || {}), [k]: val });
            const tot = cur ? persTotal(cur) : null;
            const kidsTot = cur ? units.filter((u) => u.parent === cur.id).map(persTotal).filter((x) => x != null) : [];
            const pbtn = (label, on, fn, dis) => <button key={label} type="button" disabled={dis} aria-pressed={on} onClick={fn} style={{ ...TBTN(dis), height: 38, background: on ? '#4A6B2F' : '#FFFFFF', color: on ? '#FFFFFF' : '#1A211D', border: `1px solid ${on ? '#4A6B2F' : '#C2C9BF'}` }}>{label}</button>;
            return [<h2 key="hd" style={{ margin: 0, fontSize: 16 }}>부대 편집</h2>, ...(!cur ? [<div key="empty" style={{ padding: 20, textAlign: 'center', fontSize: 13, color: C.sub }}>부대를 고르면<br />여기서 고칩니다.</div>] : [
              !readOnly && <div key="act" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {pbtn('＋ 예하 부대', false, () => E.addUnit(cur.id, true), false)}
                {pbtn('＋ 같은 급 부대', false, () => E.addUnit(cur.id, false), false)}
                <button type="button" aria-label="위로" disabled={si <= 0} onClick={() => E.moveSib(cur.id, -1)} style={{ ...TBTN(si <= 0), height: 38, width: 42, padding: 0 }}>▲</button>
                <button type="button" aria-label="아래로" disabled={si < 0 || si >= sibs.length - 1} onClick={() => E.moveSib(cur.id, 1)} style={{ ...TBTN(si < 0 || si >= sibs.length - 1), height: 38, width: 42, padding: 0 }}>▼</button>
              </div>,
              <div key="info" style={CARD}>
                <div style={CARD_H}><span>부대 정보</span>{!readOnly && units.length > 1 && <button type="button" onClick={() => E.erase(new Set([cur.id]), new Set())} style={{ ...TBTN(false), height: 32, fontSize: 12, color: '#8C1D17', border: '1px solid #E3C9C5' }}>부대 삭제</button>}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Sym sidc={sidcOf(cur)} size={44} />
                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cur.name || '(부대명)'}</span>
                    <SidcReadout sidc={sidcOf(cur)} />
                    <span style={{ fontSize: 11, color: C.sub }}>{['아', ECH_NAME[sy.echelon] || sy.echelon, BR_NAME[sy.branch] || sy.branch, sy.hq ? '지휘소' : null].filter(Boolean).join(' · ')}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <label style={RL}>제대
                    <select value={sy.echelon} disabled={readOnly} onChange={(e) => setSym('echelon', e.target.value)} style={INP}>
                      {ECHS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                      {!ECH_NAME[sy.echelon] && <option value={sy.echelon}>{sy.echelon}</option>}
                    </select>
                  </label>
                  <label style={RL}>병과
                    <select value={sy.branch} disabled={readOnly} onChange={(e) => setSym('branch', e.target.value)} style={INP}>
                      {BRS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                      {!BR_NAME[sy.branch] && <option value={sy.branch}>{sy.branch}</option>}
                    </select>
                  </label>
                </div>
                <label style={LBL}>부대명
                  <input ref={E.nameRef} aria-label="부대명" value={cur.name || ''} readOnly={readOnly} placeholder="예: 1중대" onChange={(e) => { if (!readOnly) E.setField(cur.id, 'name', e.target.value); }} style={INP} />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div style={{ ...LBL, flex: '0 0 auto' }}>지휘소
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, height: 42, fontSize: 14, color: C.ink }}><input type="checkbox" checked={!!sy.hq} disabled={readOnly} onChange={(e) => setSym('hq', e.target.checked)} style={{ width: 20, height: 20 }} />본부</label>
                  </div>
                  <label style={RL}>상급 부대
                    <select aria-label="상급 부대" value={cur.parent || ''} disabled={readOnly} onChange={(e) => E.setParent(cur.id, e.target.value || null)} style={INP}>
                      <option value="">없음 (최상급)</option>
                      {parentOpts.map((u) => <option key={u.id} value={u.id}>{u.name || '(부대명)'}</option>)}
                    </select>
                  </label>
                </div>
              </div>,
              <div key="org" style={CARD}>
                <div style={CARD_H}><span>편성</span></div>
                <div style={{ ...LBL, flex: 'none' }}>역할
                  <div role="group" aria-label="역할" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {roleList.map((r) => pbtn(r, cur.role === r, () => { if (cur.role !== r) E.commit(units.map((u) => (u.id === cur.id ? { ...u, role: r } : u))); }, readOnly))}
                  </div>
                </div>
                <div style={{ ...LBL, flex: 'none' }}>편성 관계
                  <div role="group" aria-label="편성 관계" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {REL.map((n) => pbtn(n, (cur.rel || '편성') === n, () => { if (cur.rel !== n) E.commit(units.map((u) => (u.id === cur.id ? { ...u, rel: n } : u))); }, readOnly))}
                  </div>
                </div>
                {isAtt(cur) && <label style={LBL}>지원 대상 부대
                  <select value={cur.support || ''} disabled={readOnly} onChange={(e) => E.commit(units.map((u) => (u.id === cur.id ? { ...u, support: e.target.value } : u)))} style={INP}>
                    <option value="">없음</option>
                    {units.filter((u) => u.id !== cur.id).map((u) => <option key={u.id} value={u.id}>{u.name || '(부대명)'}</option>)}
                  </select>
                </label>}
                <label style={LBL}>지휘관<input value={cur.cmd || ''} readOnly={readOnly} placeholder="[계급 · 성명]" onChange={(e) => E.setField(cur.id, 'cmd', e.target.value)} style={INP} /></label>
                <label style={LBL}>부여 임무 · 비고<textarea value={cur.mission || ''} readOnly={readOnly} placeholder={def ? '예: BP 1 · 접근로 A 차단' : '예: 주공 · 목표 1 확보'} onChange={(e) => E.setField(cur.id, 'mission', e.target.value)} style={{ ...INP, height: 72, padding: '8px 10px', resize: 'vertical' }} /></label>
              </div>,
              <div key="pers" style={CARD}>
                <div style={CARD_H}><span>인원</span></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {PERS.map(([k, n]) => <label key={k} style={RL}>{n}<input type="number" min={0} step={1} inputMode="numeric" value={cur.pers?.[k] ?? ''} readOnly={readOnly} onChange={(e) => setP(k, e.target.value)} style={INP} /></label>)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: C.sub }}>계</span><b>{tot == null ? '미설정' : `${tot}명`}</b></div>
                {kidsTot.length > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.sub }}><span>예하 합</span><span>{kidsTot.reduce((a, x) => a + x, 0)}명</span></div>}
                <label style={LBL}>병력 · 주요 장비<input value={cur.strength || ''} readOnly={readOnly} placeholder="[인원 / 장비]" onChange={(e) => E.setField(cur.id, 'strength', e.target.value)} style={INP} /></label>
              </div>
            ])];
          }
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
      units: units.map((u) => ({ ...u })), selId: pick ? pick.id : null, multi: [], pan: { x: 0, y: 0 }, zoom: 1, mode: 'view', view: readView(), collapsed: [], palm: readPalm(), editing: null, saving: false, nameFocus: false,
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
