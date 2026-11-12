// 편성도 (상자 그림) 배치 · 연결선 · 맞히기 계산 — 편집 엔진 (engine.js) 과 화면 (TaskOrg.jsx) 이 쓴다
import { isAtt, num, isFree } from './units.js';

// ── geometry (the prototype's chart: 730px wide content, 240×63 HQ box, 175×91 boxes, 14px connector drops)
export const CW = 730, GAP = 10, HQW = 240, HQH = 63, BH = 91, DROP = 14, LINEW = 175;
export const COLW = (CW - 2 * GAP) / 3;
const DIV_H = 19; // 「배속 · 지원 부대」 divider row
const ZMIN = 0.7, ZMAX = 1.5;

// ── layout: boxes {id → {x, y, w, h, kind}}, connector primitives, link hit segments, content height
export function layout(units) {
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

export const clampZ = (z) => Math.round(Math.min(ZMAX, Math.max(ZMIN, z)) * 100) / 100;
