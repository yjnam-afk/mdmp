// 적 상황 (문제지 교관 · 학생 1단계): 주 화면은 「적 부대」 표 (부대 · 제대 · 전투력 · 위치 — 지도 부호와 한 줄씩, 3단계 상대전투력 ·
// 4단계 워게임이 쓰는 것). 적 편제 트리는 「적 편제 참고 ▸」 로 접어 둔다 (사용자 2026-11-12 — 글은 명령서에 이미 있다).
// 예전 설명: Two views, each edited on its own (aetem 적 편제 패널처럼 —
// 「편집」 단추 없이 줄을 눌러 고친다, editable 일 때만):
// · 「적 편제」 트리 (brief.enemyOob: 부대 · 제대 · 수 · 비고 · depth — 앞에서부터 읽은 나무 (depth 가 작아질 때까지가 예하); the
//   order's 적 부대, 주력 아래 교리 예하편제 (source doctrine — 「교리」) · 배속). aetem EnemyOobPanel: 연결선 (├ └) · ▶/▼ 접기 ·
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
const ECH = ['군단', '사단', '여단', '연대', '대대', '중대', '소대'];
// 부호 번호 (2525D 20자리): 적 '6' · 지상부대 '10' · 제대 (8-9) · 병과 entity (10-15) — 이름에서 병과 (geo api/labels 코드)
const ECH_CODE = { 군단: '22', 사단: '21', 여단: '18', 연대: '17', 대대: '16', 중대: '15', 소대: '14' };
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

export default function EnemyEval({ brief = {}, style, editable = false, onOob, onUnits, onPick }) {
  const oob = brief.enemyOob || [], units = brief.enemyUnits || [];
  const nPlaced = units.filter((u) => u.lnglat).length, nPend = units.length - nPlaced;
  // 적 부대 표가 주 화면 · 편제 트리는 참고로 접어 둔다 (사용자 2026-11-12: 적 상황 = 지도 위 적 배치 · 규모 · 전투력, 글은 명령서에)
  const [at, setAt] = useState('units');
  // 고치는 중인 목록 (칸을 벗어날 때 저장) · 고른 줄
  const [eo, setEo] = useState(oob);
  const [eu, setEu] = useState(() => units.map((u) => ({ ...u, mgrs: mgrsOf(u.lnglat) })));
  const [sel, setSel] = useState(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { setEo(oob); }, [JSON.stringify(oob)]);
  useEffect(() => { setEu(units.map((u) => ({ ...u, mgrs: mgrsOf(u.lnglat) }))); setBad(false); }, [JSON.stringify(units)]);
  const wantSel = useRef(null);   // 탭을 바꾸며 고를 줄 (적 부대 목록에 추가한 행)
  useEffect(() => { setSel(wantSel.current); wantSel.current = null; }, [at]);

  // 접기: 기본은 둘째 단계 (depth 1)까지 펼침 — toggled = 기본과 반대로 뒤집은 줄 (aetem 처럼)
  const [toggled, setToggled] = useState(() => new Set());
  const keyOf = (u, i) => `${i}:${u.unit}`;
  const collapsed = (u, i) => (toggled.has(keyOf(u, i)) ? (u.depth || 0) < 2 : (u.depth || 0) >= 2);
  const flip = (k) => setToggled((p) => { const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const rows = useMemo(() => {
    const out = [];
    for (let i = 0; i < eo.length; i++) {
      const u = eo[i], d = u.depth || 0, end = subEnd(eo, i);
      // 조상 열마다 세로선 (그 조상 아래 형제가 더 있으면), 마지막 형제면 └
      const guides = [];
      for (let a = 1; a < d; a++) { let j = i + 1; while (j < eo.length && (eo[j].depth || 0) > a) j++; guides.push(j < eo.length && (eo[j].depth || 0) === a); }
      const last = !(end < eo.length && (eo[end].depth || 0) === d);
      const c = collapsed(u, i);
      out.push({ u, i, d, guides, last, kids: end > i + 1, c });
      if (c) i = end - 1;
    }
    return out;
  }, [eo, toggled]);

  const saveOob = (list) => { setEo(list); onOob?.(list); };
  const patch = (i, p, save) => { const l = eo.map((x, k) => (k === i ? { ...x, ...p } : x)); setEo(l); if (save) onOob?.(l); };
  // 삭제: 예하는 한 단계 올라간다 (aetem 「예하는 상위로 승계」)
  const removeAt = (i) => { const end = subEnd(eo, i); saveOob(eo.flatMap((x, k) => (k === i ? [] : k > i && k < end ? [{ ...x, depth: Math.max(0, (x.depth || 0) - 1) }] : [x]))); setSel(null); };
  const insertKids = (i, kids) => {
    const end = i == null ? eo.length : subEnd(eo, i);
    const l = [...eo.slice(0, end), ...kids, ...eo.slice(end)];
    saveOob(l);
    if (i != null) { const u = eo[i]; if (collapsed(u, i)) flip(keyOf(u, i)); }
    return end;
  };
  const addUnit = () => { const d = sel == null ? 0 : (eo[sel].depth || 0) + 1; setSel(insertKids(sel, [{ unit: '새 부대', echelon: ECH[Math.min(ECH.length - 1, ECH.indexOf(eo[sel]?.echelon) + 1)] || '중대', count: 1, note: '', depth: Math.min(4, d) }])); };
  const doctrine = (i) => { const u = eo[i]; insertKids(i, (DOCTRINE[dkey(u)] || []).map((c) => ({ unit: c.label, echelon: c.echelon, count: c.count, note: weaponsText(c.weapons), depth: Math.min(4, (u.depth || 0) + 1), source: 'doctrine' }))); };
  const hasDocKids = (i) => eo.slice(i + 1, subEnd(eo, i)).some((x) => x.source === 'doctrine' && (x.depth || 0) === (eo[i].depth || 0) + 1);

  const saveUnits = (list) => {
    setEu(list);
    const out = [];
    // 위치가 비면 미배치 (lnglat null) — 잘못 적은 MGRS 만 막는다
    for (const u of list) { const m = String(u.mgrs || '').trim(); const ll = m ? mgrsToLngLat(m) : null; if (m && !ll) { setBad(true); return; } out.push({ id: u.id, unit: u.unit, echelon: u.echelon, lnglat: ll, estimated: !!u.estimated, strength: String(u.strength || '').trim(), ...(u.id && !/^pend-/.test(u.id) ? {} : { sidc: u.sidc || sidcOf(u) }) }); }
    setBad(false);
    onUnits?.(out);
  };
  // 적 부대 목록에 추가 (편제 부대 → 미배치 행, aetem 「＋ 적 부대 목록에 추가」) · 위치 찍기 (지도) · 새 적 부대 (미배치)
  const nameOf = (x) => String(x || '').split(' · ')[0].trim();
  const listedOf = (u) => eu.filter((x) => nameOf(x.unit) === nameOf(u.unit)).length;
  const toList = (u) => { saveUnits([...eu, { unit: u.unit, echelon: u.echelon, sidc: sidcOf(u), mgrs: '', estimated: true }]); wantSel.current = eu.length; setAt('units'); };
  const moveTo = (i) => onPick?.(eu[i].unit, (ll) => saveUnits(eu.map((x, k) => (k === i ? { ...x, mgrs: mgrsOf(ll) } : x))));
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none', minHeight: 40 }}>
        {at === 'units'
          ? <><b style={{ fontSize: 14, color: C.ink }}>적 부대 {units.length}</b><span style={{ flex: 1, fontSize: 12, color: C.sub }}>지도 위 {nPlaced}{nPend ? ` · 미배치 ${nPend}` : ''}</span>
              <button type="button" onClick={() => setAt('oob')} title="명령서 · 교리의 적 편제 (참고) — 여기서 부대를 골라 적 부대 표에 넣을 수 있습니다" style={{ ...lineBtn, height: 36, fontWeight: 500, color: C.sub }}>적 편제 참고 {oob.length ? oob.length + ' ' : ''}▸</button></>
          : <><button type="button" onClick={() => setAt('units')} style={{ ...lineBtn, height: 36 }}>◂ 적 부대 표</button><b style={{ flex: 1, fontSize: 14, color: C.ink }}>적 편제 (참고) {oob.length}</b></>}
      </div>
      <div style={{ flex: 1, minHeight: 160, overflowY: 'auto', border: `1px solid ${C.input}`, borderRadius: 10, background: '#FFFFFF' }}>
        {/* 적 편제 — 세로 들여쓰기 나무 (연대 ▸ 대대 ▸ 중대 …) */}
        {at === 'oob' && !eo.length && none(editable ? '없음 · 아래 「부대 추가」로 넣으세요' : '없음 · 명령서 1. 상황 가. 적군에서 읽은 적 부대가 없습니다')}
        {at === 'oob' && rows.map(({ u, i, d, guides, last, kids, c }) => (
          <div key={i} role={editable ? 'button' : undefined} aria-pressed={editable ? sel === i : undefined} onClick={editable ? () => setSel(sel === i ? null : i) : undefined}
            style={{ display: 'flex', alignItems: 'center', minHeight: 44, paddingLeft: 6, paddingRight: 4, borderBottom: `1px solid ${C.line}`, cursor: editable ? 'pointer' : 'default', background: sel === i ? '#FFEEEE' : d === 0 ? '#F9FAFB' : '#FFFFFF' }}>
            {guides.map((g, k) => <Guide key={k} on={g} />)}
            {d > 0 && <Elbow cont={!last} />}
            {kids
              ? <button type="button" aria-label={c ? '펼치기' : '접기'} aria-expanded={!c} onClick={(e) => { e.stopPropagation(); flip(keyOf(u, i)); }}
                  style={{ width: 28, height: 36, flex: 'none', border: 'none', background: 'transparent', color: C.sub, fontSize: 11, cursor: 'pointer' }}>{c ? '▶' : '▼'}</button>
              : <span style={{ width: 28, flex: 'none' }} />}
            <span style={{ marginRight: 6, display: 'flex' }}><Sym sidc={sidcOf(u)} dashed /></span>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, flex: 1, minWidth: 0, flexWrap: 'wrap', padding: '6px 0' }}>
              <span style={{ fontSize: 14, fontWeight: d < 2 ? 700 : 500, color: C.ink }}>{u.unit}</span>
              {u.count > 1 && <span style={{ fontSize: 12, color: C.sub }}>×{u.count}</span>}
              {u.source === 'doctrine' && <span title="교리 표준편제로 채운 부대 (ATP 7-100.2) — 명령서 원문이 아님" style={{ alignSelf: 'center', fontSize: 11, padding: '1px 6px', borderRadius: 8, background: '#FFF3E0', color: '#C24700', fontWeight: 700 }}>교리</span>}
              {(u.note || u.weapons) && <span style={{ fontSize: 12, color: C.sub }}>{u.note || u.weapons}</span>}
              {listedOf(u) > 0 && <span title="적 부대 배치 목록에 있는 수" style={{ alignSelf: 'center', fontSize: 11, padding: '1px 6px', borderRadius: 8, background: '#E8F3FF', color: '#027648', fontWeight: 700 }}>목록 {listedOf(u)}</span>}
            </span>
            {editable && <button type="button" aria-label={`${u.unit} 지우기 (예하는 한 단계 위로)`} onClick={(e) => { e.stopPropagation(); removeAt(i); }} style={xBtn}>✕</button>}
          </div>
        ))}
        {/* 적 부대 배치 — 적 작전예상도의 적 부호 */}
        {at === 'units' && !eu.length && none(editable ? '없음 · 아래 「적 부대 추가」로 넣으세요 (적 작전예상도에 부호가 찍힙니다)' : '없음 · 적 작전예상도 (부록 나 정보 별지)에 적 부호가 없습니다')}
        {at === 'units' && eu.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={{ ...head, width: 40 }} aria-label="부호" /><th style={head}>부대</th><th style={{ ...head, width: 56 }}>제대</th><th style={{ ...head, width: 72 }}>전투력</th><th style={head}>위치</th>{editable && <th style={{ ...head, width: 40 }} />}</tr></thead>
            <tbody>{eu.map((u, i) => (
              <tr key={u.id || 'n' + i} onClick={editable ? () => setSel(sel === i ? null : i) : undefined} style={{ cursor: editable ? 'pointer' : 'default', background: sel === i ? '#FFEEEE' : undefined }}>
                <td style={{ ...cell, padding: '2px 4px', verticalAlign: 'middle' }}><Sym sidc={sidcOf(u)} dashed={!!u.estimated} size={32} /></td>
                <td style={{ ...cell, fontWeight: 600, verticalAlign: 'middle' }}>{u.unit}</td><td style={{ ...cell, verticalAlign: 'middle' }}>{u.echelon || '—'}</td>
                <td style={{ ...cell, verticalAlign: 'middle', color: u.strength ? C.ink : C.sub }}>{u.strength || '—'}</td>
                <td style={{ ...cell, fontFamily: 'ui-monospace, monospace', fontSize: 12, verticalAlign: 'middle' }}>
                  {/* aetem 상황판 위치 칸: MGRS · 미배치 · 📍 (누른 뒤 지도를 누르면 그 자리) */}
                  {editable && onPick && <button type="button" aria-label={`${u.unit} 위치를 지도에서 찍기`} title="누른 뒤 옆 지도에서 자리를 누르세요" onClick={(e) => { e.stopPropagation(); setSel(i); moveTo(i); }} style={{ ...xBtn, width: 32, height: 32, color: '#1957c2', fontSize: 16, marginRight: 4 }}>📍</button>}
                  {u.mgrs || <span style={{ color: '#C24700', fontFamily: 'inherit' }}>미배치</span>}{u.estimated ? <span style={{ color: C.sub, fontFamily: 'inherit' }}> · 추정</span> : ''}</td>
                {editable && <td style={{ ...cell, padding: 2 }}><button type="button" aria-label={`${u.unit} 지우기`} onClick={(e) => { e.stopPropagation(); setSel(null); saveUnits(eu.filter((_, k) => k !== i)); }} style={xBtn}>✕</button></td>}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      {/* 고른 부대 (aetem 인스펙터) — 칸을 벗어나면 저장 */}
      {editable && su && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <b style={{ flex: 1, fontSize: 14, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{su.unit}</b>
            {onUnits && <button type="button" onClick={() => toList(su)} title="이 편제 부대를 적 부대 배치 목록에 미배치로 넣습니다 — 위치는 적 부대 배치에서 찍습니다" style={{ ...lineBtn, background: '#1957c2', borderColor: '#1957c2', color: '#FFFFFF' }}>＋ 적 부대 목록에 추가</button>}
            {DOCTRINE[dkey(su)] && !hasDocKids(sel) && <button type="button" onClick={() => doctrine(sel)} title="ATP 7-100.2 교리 표준편제로 예하 부대를 채웁니다 (추정 — 원문 아님)" style={{ ...lineBtn, borderColor: '#BC1B2A', color: '#8A1420' }}>교리 예하부대</button>}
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
          <div style={{ display: 'flex' }}><Field label="전투력 (상대전투력 비교에 씀)" grow><input value={sv.strength || ''} placeholder="예: 70% · 1개 중대(-1) · 전차 1개 소대 증강" onChange={(e) => setEu(eu.map((x, k) => (k === sel ? { ...x, strength: e.target.value } : x)))} onBlur={() => saveUnits(eu)} style={inp} /></Field></div>
          <div style={{ display: 'flex' }}><Field label="위치 (MGRS)" grow>
            <input value={sv.mgrs} placeholder="미배치 — 52S DG 41547 60674 처럼 적거나 지도에서 찍기" onChange={(e) => setEu(eu.map((x, k) => (k === sel ? { ...x, mgrs: e.target.value } : x)))} onBlur={() => saveUnits(eu)}
              style={{ ...inp, fontFamily: 'ui-monospace, monospace', borderColor: bad ? '#BC1B2A' : C.input }} />
          </Field></div>
          {bad && <span role="alert" style={{ fontSize: 12, color: '#8A1420' }}>위치를 MGRS로 적어 주세요 (예: 52S DG 41547 60674)</span>}
        </div>
      )}
      {editable && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
          {at === 'oob'
            ? <button type="button" onClick={addUnit} style={lineBtn}>+ 부대 추가</button>
            : <button type="button" onClick={addEnemy} style={lineBtn}>+ 적 부대 추가</button>}
          <span style={{ fontSize: 12, color: C.sub }}>{at === 'oob' ? (su ? `「${su.unit}」의 예하로 추가됩니다 · 「＋ 적 부대 목록에 추가」로 적 부대 배치에` : '줄을 누르면 고치기 · 적 부대 목록에 추가 · 고른 부대가 없으면 맨 위 단계로 추가') : (onPick ? '미배치로 추가되고, 📍 를 누른 뒤 지도에서 자리를 누르거나 MGRS 를 적습니다' : '줄을 누르면 고칠 수 있습니다 · 지도의 적 부호가 함께 옮겨집니다')}</span>
        </div>
      )}
    </div>
  );
}
