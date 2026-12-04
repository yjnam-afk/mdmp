// 적 상황 (문제지 교관 · 학생 1단계): 명령서가 주는 기본 정보 — 적 편제 표 (부호 · 부대 · 상위 부대 · 제대 · 수량 · 비고 — 교수 요청 2026-12-03 나무 대신 표).
// 여기서 무엇을 풀게 하지 않는다 (사용자 2026-11-12 「적상황정보는 기본 정보」) — 잘못 읽은 것만 고친다.
// 예전 설명: Two views, each edited on its own (aetem 적 편제 패널처럼 —
// 「편집」 단추 없이 줄을 눌러 고친다, editable 일 때만):
// · 「적 편제」 트리 (brief.enemyOob: 부대 · 제대 · 수 · 비고 · depth — 앞에서부터 읽은 나무 (depth 가 작아질 때까지가 예하); the
//   order's 적 부대, 주력 아래 교리 예하편제 (source doctrine — 「교리」) · 배속). 표로 모두 펼쳐 보인다 (상위 부대 = 칸) ·
//   줄 선택 → 아래 칸에서 부대명 · 제대 · 수량 · 비고, 「교리 예하부대」 (ATP 7-100.2 표준편제로 예하 채우기), ✕ 삭제 (예하는 한
//   단계 올라감), 「부대 추가」 (고른 부대의 예하로) → onOob(list).
// · 「적 부대 배치」 적 상황분석 (brief.enemyUnits: the 적 부호 on the order's 적 작전예상도 — 부대 · 제대 · 위치 MGRS · 추정). 줄
//   선택 → 부대 · 제대 · MGRS · 확인/추정 → onUnits(list) (the server moves the 적 부호 on 적 작전예상도 to match).
// 부호: 2525D 적 부대 부호 (편집기와 같은 drawMilitarySymbol — 제대 표시 · 병과, aetem Sym). 적 편제는 추정이라 점선 (aetem 처럼).
// 적 편제는 지도에 놓지 않는다 (aetem 상황 모드): 편제 줄을 고르고 「＋ 적 부대 목록에 추가」 → 적 부대 배치에 「미배치」 행 (lnglat 없음).
//   위치는 적 부대 배치에서만 — 행의 📍 · 「지도에서 위치 찍기」 → onPick(이름, 받기): 옆 전술 지도를 누른 자리, 또는 MGRS 를 적는다.
// Nothing of its own: the order's 1. 상황 가. 적군 text is read in the order itself, not repeated here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { latLonToMgrs, mgrsToLngLat } from '@geo/lib/utm';
import { DOCTRINE, branchOf, weaponsText } from '../../../shared/orbatDoctrine.js';
import { C } from './ui.jsx';

const cell = { padding: '8px 10px', borderBottom: `1px solid ${C.line}`, fontSize: 13, verticalAlign: 'top', textAlign: 'left' };
const head = { ...cell, fontSize: 12, fontWeight: 600, color: C.sub, background: '#F2F4F6', position: 'sticky', top: 0, zIndex: 1 };
const ECH = ['군단', '사단', '여단', '연대', '대대', '중대', '소대', '분대'];
// 부호 번호 (2525D 20자리): 적 '6' · 지상부대 '10' · 제대 (8-9) · 병과 entity (10-15) — 이름에서 병과 (geo api/labels 코드)
const ECH_CODE = { 군단: '22', 사단: '21', 여단: '18', 연대: '17', 대대: '16', 중대: '15', 소대: '14', 분대: '12' };
const rankOf = (e) => { const k = ECH.indexOf(e); return k < 0 ? ECH.length : k; };
const ENTITY = [[/방사포/, '992300'], [/자주포/, '130301'], [/박격포|유탄/, '130800'], [/포병|포대|사포|곡사/, '130300'], [/대전차|무반동|AT-3/, '120400'], [/전차|기갑/, '120500'],
  [/기계화|기보/, '121102'], [/정찰/, '121300'], [/공병/, '140700'], [/통신/, '111000'], [/방공|대공|고사/, '130100'], [/화학|화생방/, '140100'], [/경보병/, '992100'],
  [/저격|특수/, '121700'], [/의무/, '161300'], [/정비/, '161100'], [/보급|군수/, '163400']];
const entityOf = (name) => (ENTITY.find(([re]) => re.test(name || '')) || [null, '121100'])[1];
export const sidcOf = (u) => (/^\d{20}$/.test(u.sidc || '') ? u.sidc.slice(0, 8) + (ECH_CODE[u.echelon] || u.sidc.slice(8, 10)) + u.sidc.slice(10) : `10061000${ECH_CODE[u.echelon] || '00'}${entityOf(u.unit)}0000`);
export function Sym({ sidc, dashed, size = 36 }) {
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    import('@geo/lib/editor/symbols').then((m) => {
      const c = ref.current;
      if (!live || !c) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = size * dpr; c.height = size * dpr;
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size, size);
      m.drawMilitarySymbol(ctx, size / 2, size / 2, size * 0.7, 'red', sidc, 'normal', dashed);
    });
    return () => { live = false; };
  }, [sidc, dashed, size]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: size, height: size, flex: 'none' }} />;
}
const inp = { height: 40, boxSizing: 'border-box', padding: '0 8px', borderRadius: 8, border: `1px solid ${C.input}`, fontSize: 14, fontFamily: 'inherit', background: '#FFFFFF', color: C.ink, minWidth: 0 };
const xBtn = { width: 36, height: 36, borderRadius: 8, border: 'none', background: 'transparent', color: '#8A1420', fontSize: 15, cursor: 'pointer', flex: 'none' };
const lineBtn = { height: 40, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' };
const IND = 20;
const GUIDE = '#B0B8C1';
const mgrsOf = (ll) => (ll && latLonToMgrs(ll[1], ll[0])) || '';
// 앞에서부터 읽은 나무: i 의 예하 = 뒤따르는 depth 가 더 큰 줄들
const subEnd = (l, i) => { let j = i + 1; while (j < l.length && (l[j].depth || 0) > (l[i].depth || 0)) j++; return j; };
// 제대별 칸 표: 칸 c = depth c · 줄 = 예하가 없는 부대 (leaf) 하나 · 부대 칸은 그 아래 leaf 수만큼 rowSpan (첫 leaf 줄에만 그린다)
//   heads = 칸마다 가장 많은 제대 이름 (없으면 「n단계」) · leaf 아래 빈 칸은 하나로 (cols)
export function oobGrid(l) {
  const D = l.map((u) => u.depth || 0), max = Math.max(0, ...D);
  const leaf = l.map((_, i) => subEnd(l, i) === i + 1);
  const leaves = (i) => { let n = 0; for (let j = i; j < subEnd(l, i); j++) if (leaf[j]) n++; return n; };
  const first = (i) => { for (let j = i; j < subEnd(l, i); j++) if (leaf[j]) return j; return i; };
  const rows = [];
  for (let i = 0; i < l.length; i++) {
    if (!leaf[i]) continue;
    const chain = new Map([[D[i], i]]);
    for (let j = i - 1, d = D[i]; j >= 0 && d > 0; j--) if (D[j] < d) { chain.set(D[j], j); d = D[j]; }
    const cells = [];
    for (let c = 0; c <= max; c++) {
      const a = chain.get(c);
      if (a != null) { if (first(a) === i) cells.push({ i: a, span: leaves(a) }); }
      else if (c > D[i]) { cells.push({ cols: max - c + 1 }); break; }
      else cells.push({});
    }
    rows.push({ leaf: i, cells });
  }
  const heads = Array.from({ length: max + 1 }, (_, c) => {
    const n = {}; l.forEach((u, i) => { if (D[i] === c && u.echelon) n[u.echelon] = (n[u.echelon] || 0) + 1; });
    return Object.keys(n).sort((a, b) => rankOf(a) - rankOf(b))[0] || `${c + 1}단계`; // 그 단계의 가장 큰 제대 (교리 예하 중대가 많아도 「대대」)
  });
  return { rows, heads };
}
const dkey = (u) => `${u.echelon}/${branchOf(u.unit || '')}`;

function Guide({ on }) {
  return <span style={{ width: IND, flex: 'none', alignSelf: 'stretch', position: 'relative' }}>{on && <span style={{ position: 'absolute', left: IND / 2, top: 0, bottom: 0, borderLeft: `1px solid ${GUIDE}` }} />}</span>;
}
// cont = 아래 형제 있음 (├), 없으면 └
function Elbow({ cont }) {
  return (
    <span style={{ width: IND, flex: 'none', alignSelf: 'stretch', position: 'relative' }}>
      <span style={{ position: 'absolute', left: IND / 2, top: 0, height: cont ? '100%' : '50%', borderLeft: `1px solid ${GUIDE}` }} />
      <span style={{ position: 'absolute', left: IND / 2, top: '50%', width: IND / 2, borderTop: `1px solid ${GUIDE}` }} />
    </span>
  );
}
const Field = ({ label, grow, children }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub, flex: grow ? '1 1 140px' : 'none', minWidth: 0 }}>{label}{children}</label>
);

// 적 편제만 보인다 — 「적 부대」 (배치 표) 는 여단 적 작전예상도의 부호를 뽑은 것이라 뺐다 (사용자 2026-11-23 · 문제지 ③ 지도와 같이).
//   text = 적 상황 글 (교관이 쓴 것) — 주면 편제 위에
// fold: 적 편제 표를 접어 둔다 (문제지 적 상황 — 여단 전체 편제는 참고 자료 · 사용자 2026-12-04 「ipb에 텍스트가 엄청 많네. 중요도를 보고서 접힘 처리」)
export default function EnemyEval({ brief = {}, style, editable = false, onOob, onUnits, onPick, text = '', fold = false }) {
  const [open, setOpen] = useState(!fold);
  const oob = brief.enemyOob || [], units = brief.enemyUnits || [];
  const nPlaced = units.filter((u) => u.lnglat).length, nPend = units.length - nPlaced;
  // 적 부대 표가 주 화면 · 편제 트리는 참고로 접어 둔다 (사용자 2026-11-12: 적 상황 = 지도 위 적 배치 · 규모 · 전투력, 글은 명령서에)
  const [at, setAt] = useState('oob');
  // 고치는 중인 목록 (칸을 벗어날 때 저장) · 고른 줄
  const [eo, setEo] = useState(oob);
  const [eu, setEu] = useState(() => units.map((u) => ({ ...u, mgrs: mgrsOf(u.lnglat) })));
  const [sel, setSel] = useState(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { setEo(oob); }, [JSON.stringify(oob)]);
  useEffect(() => { setEu(units.map((u) => ({ ...u, mgrs: mgrsOf(u.lnglat) }))); setBad(false); }, [JSON.stringify(units)]);
  const wantSel = useRef(null);   // 탭을 바꾸며 고를 줄 (적 부대 목록에 추가한 행)
  useEffect(() => { setSel(wantSel.current); wantSel.current = null; }, [at]);

  const saveOob = (list) => { setEo(list); onOob?.(list); };
  const patch = (i, p, save) => { const l = eo.map((x, k) => (k === i ? { ...x, ...p } : x)); setEo(l); if (save) onOob?.(l); };
  // 삭제: 예하는 한 단계 올라간다 (aetem 「예하는 상위로 승계」)
  const removeAt = (i) => { const end = subEnd(eo, i); saveOob(eo.flatMap((x, k) => (k === i ? [] : k > i && k < end ? [{ ...x, depth: Math.max(0, (x.depth || 0) - 1) }] : [x]))); setSel(null); };
  const insertKids = (i, kids) => {
    const end = i == null ? eo.length : subEnd(eo, i);
    const l = [...eo.slice(0, end), ...kids, ...eo.slice(end)];
    saveOob(l);
    return end;
  };
  const addUnit = () => { const d = sel == null ? 0 : (eo[sel].depth || 0) + 1; setSel(insertKids(sel, [{ unit: '새 부대', echelon: ECH[Math.min(ECH.length - 1, ECH.indexOf(eo[sel]?.echelon) + 1)] || '중대', count: 1, note: '', depth: Math.min(4, d) }])); };
  const doctrine = (i) => { const u = eo[i]; insertKids(i, (DOCTRINE[dkey(u)] || []).map((c) => ({ unit: c.label, echelon: c.echelon, count: c.count, note: weaponsText(c.weapons), depth: Math.min(4, (u.depth || 0) + 1), source: 'doctrine' }))); };
  const hasDocKids = (i) => eo.slice(i + 1, subEnd(eo, i)).some((x) => x.source === 'doctrine' && (x.depth || 0) === (eo[i].depth || 0) + 1);

  const saveUnits = (list) => {
    setEu(list);
    const out = [];
    // 위치가 비면 미배치 (lnglat null) — 잘못 적은 MGRS 만 막는다
    for (const u of list) { const m = String(u.mgrs || '').trim(); const ll = m ? mgrsToLngLat(m) : null; if (m && !ll) { setBad(true); return; } out.push({ id: u.id, unit: u.unit, echelon: u.echelon, lnglat: ll, estimated: !!u.estimated, parent: u.parent || null, ...(u.id && !/^pend-/.test(u.id) ? {} : { sidc: u.sidc || sidcOf(u) }) }); }
    setBad(false);
    onUnits?.(out);
  };
  // 적 부대 목록에 추가 (편제 부대 → 미배치 행, aetem 「＋ 적 부대 목록에 추가」) · 위치 찍기 (지도) · 새 적 부대 (미배치)
  const nameOf = (x) => String(x || '').split(' · ')[0].trim();
  const listedOf = (u) => eu.filter((x) => nameOf(x.unit) === nameOf(u.unit)).length;
  const toList = (u) => { saveUnits([...eu, { unit: u.unit, echelon: u.echelon, sidc: sidcOf(u), mgrs: '', estimated: true }]); wantSel.current = eu.length; setAt('units'); };
  const moveTo = (i) => onPick?.(eu[i].unit, (ll) => saveUnits(eu.map((x, k) => (k === i ? { ...x, mgrs: mgrsOf(ll) } : x))));
  // 적 부대 나무 (사용자 2026-11-19 「적 부대, 트리 구조로 하이라키 보이도록」): u.parent = 상위 적 부대 id — 부호에는 없어 교관이 고른다.
  //   상위가 없으면 맨 위 · 형제는 제대 큰 것부터 (같으면 원래 순서) · 고리 (A→B→A) 는 끊어 맨 위로
  const [uFold, setUFold] = useState(() => new Set());
  const uTree = useMemo(() => {
    const byId = new Map(eu.map((u, i) => [u.id, i]).filter(([k]) => k));
    const okPar = (u) => (u.parent && u.parent !== u.id && byId.has(u.parent) ? u.parent : '');
    const par = eu.map((u) => {
      let p = okPar(u), n = 0;
      while (p && n++ < 60) { if (p === u.id) return ''; p = okPar(eu[byId.get(p)]); }
      return okPar(u);
    });
    const kids = new Map();
    eu.forEach((u, i) => { const p = par[i]; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(i); });
    for (const l of kids.values()) l.sort((a, b) => rankOf(eu[a].echelon) - rankOf(eu[b].echelon) || a - b);
    const rows = [];
    const walk = (p, d, guides) => {
      const l = kids.get(p) || [];
      l.forEach((i, k) => {
        const u = eu[i], last = k === l.length - 1, has = !!(u.id && (kids.get(u.id) || []).length), c = has && uFold.has(u.id);
        rows.push({ u, i, d, guides, last, kids: has, c });
        if (has && !c) walk(u.id, d + 1, d > 0 ? [...guides, !last] : guides);
      });
    };
    walk('', 0, []);
    // 아래 부대 (상위 부대로 고를 수 없는 줄 — 고리 방지)
    const below = (i) => { const out = new Set(), st = [eu[i].id]; while (st.length) { const id = st.pop(); for (const j of kids.get(id) || []) if (!out.has(j)) { out.add(j); if (eu[j].id) st.push(eu[j].id); } } return out; };
    return { rows, below, any: rows.some((r) => r.kids) };
  }, [eu, uFold]);
  const flipU = (id) => setUFold((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  // 지우면 아래 부대는 지운 부대의 상위로 (적 편제와 같이)
  const removeUnit = (i) => { const gone = eu[i]; setSel(null); saveUnits(eu.filter((_, k) => k !== i).map((x) => (gone.id && x.parent === gone.id ? { ...x, parent: gone.parent || null } : x))); };
  const addEnemy = () => { const l = [...eu, { unit: '적 부대', echelon: '중대', mgrs: '', estimated: true }]; setEu(l); setSel(l.length - 1); };
  const echSel = (v, set) => (
    <select value={v || ''} onChange={(e) => set(e.target.value)} style={{ ...inp, width: 84 }} aria-label="제대">
      <option value="">—</option>{ECH.map((x) => <option key={x}>{x}</option>)}
    </select>
  );
  const none = (t) => <div style={{ padding: '10px 12px', fontSize: 13, color: C.sub }}>{t}</div>;
  const box = { border: '1.5px solid #BC1B2A', borderRadius: 12, background: '#FFFFFF', padding: 12, display: 'flex', flexDirection: 'column', gap: 10, flex: 'none' };
  const su = sel != null && at === 'oob' ? eo[sel] : null;
  const sv = sel != null && at === 'units' ? eu[sel] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0, ...style }}>
      {String(text || '').trim() && <div style={{ flex: 'none', maxHeight: 160, overflowY: 'auto', padding: '8px 10px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, lineHeight: 1.6, color: C.ink, whiteSpace: 'pre-wrap' }}>{String(text).trim()}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none', minHeight: 40 }}>
        {/* 적 부대 | 적 편제 — 한 덩어리 탭 (「적 편제 참고 ▸」 회색 단추는 잘 안 보였다 — 사용자 2026-11-19) */}
        {fold ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={{ height: 40, padding: '0 10px', marginLeft: -10, border: 'none', borderRadius: 10, background: 'transparent', fontSize: 14, fontWeight: 700, color: C.ink, fontFamily: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, flex: 'none' }}>적 편제 {oob.length}<span aria-hidden="true" style={{ fontSize: 11, color: C.sub }}>{open ? '▼' : '▶'}</span></button>
          : <b style={{ fontSize: 14, color: C.ink, flex: 'none' }}>적 편제 {oob.length}</b>}
        <span style={{ flex: 1, fontSize: 12, color: C.sub, textAlign: 'right' }}>{at === 'units' ? <>지도 위 {nPlaced}{nPend ? ` · 미배치 ${nPend}` : ''}</> : '교리 = ATP 7-100.2 표준편제'}</span>
      </div>
      {/* 높이 제한 없이 모두 펼친다 — 작은 칸 안 스크롤이라 2~3줄만 보였다 (사용자 2026-11-19 「적부대에 기본으로 나오는게 세줄」) · 스크롤은 바깥 칸 하나 */}
      {open && <div style={{ flex: 'none', border: `1px solid ${C.input}`, borderRadius: 10, background: '#FFFFFF' }}>
        {/* 적 편제 — 세로 들여쓰기 나무 (연대 ▸ 대대 ▸ 중대 …) */}
        {at === 'oob' && !eo.length && none('적 편제 없음')}
        {/* 적 편제 = 제대별 칸 표 (교수 요청 2026-12-03 「하이라키 구조의 편제 말고 테이블 형태로」 → 「제대별 칸 표」): 칸 = 단계 (연대 | 대대 | 중대 | 소대 …) ·
            줄 = 맨 아래 부대 하나 · 상위 부대 칸은 예하 줄만큼 세로로 합침 · 맨 끝 비고 (그 줄 부대). 칸을 누르면 그 부대를 고친다 */}
        {at === 'oob' && eo.length > 0 && (() => {
          const g = oobGrid(eo);
          const unitCell = (i, span, k) => {
            const u = eo[i];
            return (
              <td key={k} rowSpan={span} onClick={editable ? (e) => { e.stopPropagation(); setSel(sel === i ? null : i); } : undefined} aria-selected={editable ? sel === i : undefined}
                style={{ ...cell, verticalAlign: span > 1 ? 'top' : 'middle', borderRight: `1px solid ${C.line}`, cursor: editable ? 'pointer' : 'default', background: sel === i ? '#FFEEEE' : (u.depth || 0) === 0 ? '#F9FAFB' : '#FFFFFF', wordBreak: 'keep-all' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sym sidc={sidcOf(u)} dashed size={24} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontWeight: (u.depth || 0) < 2 ? 700 : 500 }}>{u.unit}</span>
                    {(u.count || 1) > 1 && <span style={{ marginLeft: 4, fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}>×{u.count}</span>}
                    {u.source === 'doctrine' && <span title="ATP 7-100.2 교리 표준편제" style={{ marginLeft: 4, fontSize: 11, padding: '0 5px', borderRadius: 8, background: '#FFF3E0', color: '#C24700', fontWeight: 700, whiteSpace: 'nowrap' }}>교리</span>}
                  </span>
                </span>
              </td>
            );
          };
          return (
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <thead><tr>{g.heads.map((h, c) => <th key={c} style={{ ...head, borderRight: `1px solid ${C.line}` }}>{h}</th>)}<th style={{ ...head, width: '24%' }}>비고 · 주요 화기</th></tr></thead>
              <tbody>{g.rows.map((r, n) => (
                <tr key={n}>
                  {r.cells.map((x, k) => (x.i != null ? unitCell(x.i, x.span, k) : <td key={k} colSpan={x.cols || 1} style={{ ...cell, borderRight: `1px solid ${C.line}` }} />))}
                  <td style={{ ...cell, verticalAlign: 'middle', fontSize: 12, color: C.sub, wordBreak: 'keep-all' }}>{eo[r.leaf].note || eo[r.leaf].weapons || ''}</td>
                </tr>
              ))}</tbody>
            </table>
          );
        })()}
        {/* 적 부대 배치 — 적 작전예상도의 적 부호 */}
        {at === 'units' && !eu.length && none('적 부대 없음')}
        {at === 'units' && eu.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <thead><tr><th style={head}>부대 · 제대</th><th style={{ ...head, width: editable && onPick ? 100 : 70 }}>위치</th>{editable && <th style={{ ...head, width: 40, padding: 0 }} />}</tr></thead>
            <tbody>{uTree.rows.map(({ u, i, d, guides, last, kids, c }) => (
              <tr key={u.id || 'n' + i} onClick={editable ? () => setSel(sel === i ? null : i) : undefined} style={{ cursor: editable ? 'pointer' : 'default', background: sel === i ? '#FFEEEE' : undefined }}>
                {/* 부대 칸 = 나무 (적 편제처럼 연결선 ├ └ · ▼/▶ 접기) + 부호 + 이름 */}
                <td style={{ ...cell, padding: '0 6px', verticalAlign: 'middle' }}>
                  <div style={{ display: 'flex', alignItems: 'center', minHeight: 44 }}>
                    {guides.map((g, k) => <Guide key={k} on={g} />)}
                    {d > 0 && <Elbow cont={!last} />}
                    {kids
                      ? <button type="button" aria-label={c ? '펼치기' : '접기'} aria-expanded={!c} onClick={(e) => { e.stopPropagation(); flipU(u.id); }}
                          style={{ width: 24, height: 36, flex: 'none', border: 'none', background: 'transparent', color: C.sub, fontSize: 11, cursor: 'pointer', padding: 0 }}>{c ? '▶' : '▼'}</button>
                      : uTree.any && <span style={{ width: 24, flex: 'none' }} />}
                    <span style={{ display: 'flex', flex: 'none', marginRight: 6 }}><Sym sidc={sidcOf(u)} dashed={!!u.estimated} size={28} /></span>
                    {/* 제대는 이름 옆 작은 글씨 (적 편제 나무처럼) — 따로 칸을 두면 깊은 줄의 이름이 세 줄로 꺾였다 */}
                    <span style={{ minWidth: 0, wordBreak: 'keep-all', padding: '6px 0' }}>
                      <span style={{ fontWeight: d === 0 ? 700 : 600 }}>{u.unit}</span>
                      {u.echelon && <span style={{ marginLeft: 6, fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}>{u.echelon}</span>}
                    </span>
                  </div>
                </td>
                {/* 위치: 본문 글꼴 (고정폭 글꼴은 한글 · 숫자 모양이 달라 깨져 보였다 — 사용자 2026-11-19) · 숫자 폭 맞춤 · 한 줄 */}
                <td style={{ ...cell, padding: '4px 6px', fontSize: 12, verticalAlign: 'middle', fontVariantNumeric: 'tabular-nums' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    {/* aetem 상황판 위치 칸: MGRS · 미배치 · 📍 (누른 뒤 지도를 누르면 그 자리) */}
                    {editable && onPick && <button type="button" aria-label={`${u.unit} 위치 찍기`} onClick={(e) => { e.stopPropagation(); setSel(i); moveTo(i); }} style={{ ...xBtn, width: 28, height: 32, color: '#1957c2', fontSize: 15 }}>📍</button>}
                    {/* MGRS 는 「52S DG」 · 「42365 61440」 두 덩어리 — 칸이 좁으면 둘째 줄로 (부대 이름 칸을 덜 뺏게) */}
                    <span>{u.mgrs
                      ? (() => { const m = String(u.mgrs).match(/^(\S+\s+\S+)\s+(.+)$/); return m ? <><span style={{ whiteSpace: 'nowrap' }}>{m[1]}</span> <span style={{ whiteSpace: 'nowrap' }}>{m[2]}</span></> : u.mgrs; })()
                      : <span style={{ color: '#C24700', whiteSpace: 'nowrap' }}>미배치</span>}
                      {u.estimated ? <span style={{ color: C.sub, whiteSpace: 'nowrap' }}> · 추정</span> : ''}</span>
                  </div>
                </td>
                {editable && <td style={{ ...cell, padding: 2, verticalAlign: 'middle' }}><button type="button" aria-label={`${u.unit} 지우기`} onClick={(e) => { e.stopPropagation(); removeUnit(i); }} style={xBtn}>✕</button></td>}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>}

      {/* 고른 부대 (aetem 인스펙터) — 칸을 벗어나면 저장 */}
      {editable && su && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <b style={{ flex: 1, fontSize: 14, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{su.unit}</b>
            {onUnits && <button type="button" onClick={() => toList(su)} style={{ ...lineBtn, background: '#1957c2', borderColor: '#1957c2', color: '#FFFFFF' }}>＋ 적 부대 목록에 추가</button>}
            {DOCTRINE[dkey(su)] && !hasDocKids(sel) && <button type="button" onClick={() => doctrine(sel)} title="ATP 7-100.2 교리 표준편제" style={{ ...lineBtn, borderColor: '#BC1B2A', color: '#8A1420' }}>교리 예하부대</button>}
            <button type="button" onClick={() => removeAt(sel)} style={{ ...lineBtn, color: '#8A1420' }}>지우기</button>
            <button type="button" aria-label="닫기" onClick={() => setSel(null)} style={{ ...xBtn, color: C.sub }}>✕</button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Field label="부대명" grow><input value={su.unit} onChange={(e) => patch(sel, { unit: e.target.value })} onBlur={() => saveOob(eo)} style={inp} /></Field>
            <Field label="제대">{echSel(su.echelon, (v) => patch(sel, { echelon: v }, true))}</Field>
            <Field label="수량"><input type="number" min="1" max="99" value={su.count || 1} onChange={(e) => patch(sel, { count: Number(e.target.value) || 1 })} onBlur={() => saveOob(eo)} style={{ ...inp, width: 64 }} /></Field>
          </div>
          <div style={{ display: 'flex' }}><Field label="비고 · 주요 화기" grow><input value={su.note || ''} placeholder="예: 122mm 자주포 18" onChange={(e) => patch(sel, { note: e.target.value })} onBlur={() => saveOob(eo)} style={inp} /></Field></div>
        </div>
      )}
      {editable && sv && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sym sidc={sidcOf(sv)} dashed={!!sv.estimated} size={32} />
            <b style={{ flex: 1, fontSize: 14, minWidth: 0 }}>{sv.unit}</b>
            {onPick && <button type="button" onClick={() => moveTo(sel)} style={{ ...lineBtn, background: '#1957c2', borderColor: '#1957c2', color: '#FFFFFF' }}>지도에서 위치 찍기</button>}
            <button type="button" aria-label="닫기" onClick={() => setSel(null)} style={{ ...xBtn, color: C.sub }}>✕</button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Field label="부대" grow><input value={sv.unit} onChange={(e) => setEu(eu.map((x, k) => (k === sel ? { ...x, unit: e.target.value } : x)))} onBlur={() => saveUnits(eu)} style={inp} /></Field>
            <Field label="제대">{echSel(sv.echelon, (v) => saveUnits(eu.map((x, k) => (k === sel ? { ...x, echelon: v } : x))))}</Field>
            <Field label="확인 · 추정">
              <button type="button" aria-pressed={!!sv.estimated} onClick={() => saveUnits(eu.map((x, k) => (k === sel ? { ...x, estimated: !x.estimated } : x)))}
                style={{ ...inp, width: 72, cursor: 'pointer', fontWeight: 600, background: sv.estimated ? '#F2F4F6' : '#FFFFFF' }}>{sv.estimated ? '추정' : '확인'}</button>
            </Field>
          </div>
          <div style={{ display: 'flex' }}><Field label="상위 부대" grow>
            {/* 나무의 윗 부대 — 자기 · 자기 아래 부대는 고를 수 없다 (고리 방지) · 저장 전 새 부대 (id 없음) 는 저장 뒤에 고를 수 있다 */}
            <select value={sv.parent || ''} onChange={(e) => saveUnits(eu.map((x, k) => (k === sel ? { ...x, parent: e.target.value || null } : x)))} style={inp} aria-label="상위 부대">
              <option value="">없음 (맨 위)</option>
              {(() => { const no = uTree.below(sel); return eu.map((x, k) => (x.id && k !== sel && !no.has(k) ? <option key={x.id} value={x.id}>{x.unit}{x.echelon ? ` (${x.echelon})` : ''}</option> : null)); })()}
            </select>
          </Field></div>
          <div style={{ display: 'flex' }}><Field label="MGRS 위치" grow>
            <input value={sv.mgrs} placeholder="52S DG 41547 60674" onChange={(e) => setEu(eu.map((x, k) => (k === sel ? { ...x, mgrs: e.target.value } : x)))} onBlur={() => saveUnits(eu)}
              style={{ ...inp, fontFamily: 'ui-monospace, monospace', borderColor: bad ? '#BC1B2A' : C.input }} />
          </Field></div>
          {bad && <span role="alert" style={{ fontSize: 12, color: '#8A1420' }}>MGRS 형식이 아닙니다.</span>}
        </div>
      )}
      {editable && open && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
          {at === 'oob'
            // 어디에 추가되는지 (사용자 2026-11-19 「하단의 적 부대 추가는 어디 추가여??」): 편제 = 나무에 (고른 부대 예하) · 적 부대 = 표에 미배치 줄 → 📍 로 적 작전예상도에 부호
            ? <button type="button" onClick={addUnit} style={lineBtn}>{su ? `+ ${su.unit} 예하에 부대 추가` : '+ 편제에 부대 추가'}</button>
            : <button type="button" onClick={addEnemy} style={lineBtn} title="표에 미배치 줄을 만들고, 📍 로 위치를 찍으면 적 작전예상도에 적 부호가 생깁니다">+ 적 부대 추가 (적 작전예상도)</button>}
          <span style={{ fontSize: 12, color: C.sub }}>{at === 'units' ? '위치를 찍으면 적 작전예상도에 부호' : ''}</span>
        </div>
      )}
    </div>
  );
}
