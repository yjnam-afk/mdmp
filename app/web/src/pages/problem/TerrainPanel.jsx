// 문제지 ③ 지형분석 — 오른쪽 패널 (왼쪽은 지도 — TacMap). 하위 탭마다 표 하나:
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」 「지도도 지도지만 나는 서식 영역도 문제야」 「메모는 왜 있는거지?」
//    「제대로 ipb 해주고 가독력도 올려주고」 「지형분석은 아직 갈길이 멀다」)
//   종합 = 「지형 평가 결론」 세 줄 + 다섯 행 (요소 · 핵심 사실 · 아군 영향 · 적 영향) — 지도는 통합장애물도
//   관측·사계 · 은폐·엄폐 · 장애물 = 번호 · 위치 · 분석 · 아군 영향 · 적 영향 · 활용 / 중요지형지물 = 번호 · 지형명 · 좌표 + 자리 찍기 · 선정 사유 · 통제 접근로 · 아군 점령 시 · 적 점령 시
//   「분석」 = aetem 숫자로 만든 글 · 영향 칸 = 사내 AI (빈 칸에만) — 모든 칸을 교관이 고친다 (테두리 없는 글칸 · 글만큼 자란다 · 고친 칸은 다시 분석해도 남는다) · 행마다 ✕ · 표 아래 「+ 행 추가」.
//   메모 칸은 없다: 전에 메모에 있던 명령서의 지형 서술은 표의 행 (번호 아래 「명」) 으로 옮겨진다 — 사내 AI 가 꺼져 못 옮겼을 때만 표 아래 「명령서의 지형 서술」 읽기 전용 줄로 보인다.
//   학생은 같은 표를 읽기 전용으로 — 빈 열 · 빈 표는 숨긴다. 줄을 누르면 지도가 그 표식으로, 표식을 누르면 그 줄이 보이게 넘어오고 연파랑으로 강조된다.
//   표 모양 = styles.css .tt-* (표가 좁으면 — 태블릿 가로 — 영향 칸이 둘째 줄로 내려간다 · 말줄임 없음).
//   접근로 하위 탭 = AvenueTab.jsx AvenuePanel (사용자 2026-12-03 「접근로를 왜 탭으로 뺐지..? 지형분석 안에 있어야지」) — 그 탭에서는 지도가 패널 안 위쪽에 넓게 놓인다 (map — 문제지가 넘긴다).
//   관측·사계 · 은폐·엄폐 · 장애물 표의 접근로 행 (번호 A1 …) 은 새 접근로 (기준 = 기계화 유형) 에서 온다 — 접근로 표와 같은 번호 · 같은 색.
import { useEffect, useState } from 'react';
import { C } from '../ui.jsx';
import { mgrsToLngLat } from '@geo/lib/utm';
import { Include } from './IpbTabs.jsx';
import { TA_TABS, TA_MEMO, TA_COL, O_VIEWS, mgrsOf, tbRows, sumRows, heatOf } from './TerrainAnalysis.jsx';
import { numbered, fixHill } from '../../../../shared/terrainRows.js';
import { AV_NAME } from '../../../../shared/avenueRows.js';
import { AvenuePanel } from './AvenueTab.jsx';

const filled = (x) => !!String(x || '').trim();
// 절 제목 15 · 700: 탭 제목 「③ 지형분석」 (15 · 700) 보다 커서 위계가 뒤집혀 보였다 (16 — 검수 2026-12-03 「폰트가 갑자기 크거나 작거나 … 전부 안됨」). 이웃 탭처럼 절 제목 = 본문 크기 · 굵게
const secH = { fontSize: 15, lineHeight: 1.5, fontWeight: 700, color: C.ink, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', minHeight: 24 };
const secN = { fontSize: 13, fontWeight: 500, color: C.sub, fontVariantNumeric: 'tabular-nums' };
const cap = { fontSize: 13, lineHeight: 1.5, color: C.sub };
const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const PIN = <svg {...ICON}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
const XICON = <svg {...ICON}><path d="M6 6l12 12M18 6L6 18" /></svg>;
// 번호 조각 — 지도 표식과 같은 색 · 같은 글 (TerrainAnalysis.jsx markEl)
//   hollow = 지도에 위치가 없는 행 (속 빈 번호 — 같은 색의 테 · 범례가 「속 빈 번호 = 지도에 위치 없음」 을 말한다. 전에는 설명 없는 회색 조각이었다 — 검수 2026-12-03)
const Num = ({ text, color, hollow }) => <span className={'ta-num' + (hollow ? ' hollow' : '')} style={hollow ? { color, borderColor: color } : { background: color }}>{text}</span>;
const ROW_COL = { O: TA_COL.op, C: TA_COL.cv, Ob: TA_COL.bn };
// 고친 칸 표시 (ed) 에 더하기 — 전에 저장된 ed: 1 (행 전체) 은 그대로
const edAdd = (r, fs) => (r.ed === 1 || r.ed === true ? 1 : [...new Set([...(Array.isArray(r.ed) ? r.ed : []), ...fs])]);
// 좌표 표기: 표의 모든 좌표가 같은 격자 구역 (「52S」) 이면 그 글은 표 머리에 한 번만 · 칸에는 「DG 48590 62778」
const gzdOf = (list) => { const z = [...new Set(list.filter(Boolean).map((m) => String(m).match(/^(\d{1,2}[A-Z])\s/)?.[1] || ''))]; return z.length === 1 && z[0] ? z[0] : ''; };
const short = (m, gzd) => (gzd && String(m || '').startsWith(gzd + ' ') ? String(m).slice(gzd.length + 1) : m || '');

// 칸 하나: 교관 = 테두리 없는 글칸 (글만큼 자란다) · 학생 = 글. wait = 사내 AI 가 채우는 중 (빈 칸에 뼈대 막대)
function Cell({ value, onChange, label, ph, wait, bold, editable }) {
  if (!editable) return <div className="tt-c"><div className={'tt-t' + (bold ? ' tt-name' : '')}>{value}</div></div>;
  return (
    <div className={'tt-c' + (wait && !filled(value) ? ' tt-wait' : '')}>
      <textarea className={'tt-in' + (bold ? ' b' : '')} rows={1} value={value || ''} placeholder={wait ? '' : ph} aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
const Hd = ({ children, cls = '' }) => <span role="columnheader" className={'tt-c ' + cls}>{children}</span>;
// 좌표 칸 (중요지형지물): 치는 동안은 그대로 두고, 칸을 떠나거나 Enter 에서 읽는다. 읽히면 표기를 고르게 하고 지도 표식이 옮겨 간다
function MgrsCell({ value, onCommit, label, gzd }) {
  const shown = short(value, gzd);
  const [t, setT] = useState(shown);
  useEffect(() => { setT(shown); }, [shown]);
  const commit = () => { if (t.trim() !== shown.trim()) onCommit(t.trim()); };
  return <input className="tt-mgrs" value={t} placeholder="DG 00000 00000" aria-label={label} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}
// 분석 · AI 를 기다리는 동안의 뼈대 (회색 막대 세 줄 — 글자 로딩 없음)
const Skeleton = ({ rows = 3 }) => <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{Array.from({ length: rows }, (_, i) => <div key={i} className="ta-skel" style={{ height: 44 }} />)}</div>;
// 사내 AI 가 메모를 행으로 못 옮겼을 때 (꺼져 있을 때) 만: 전에 메모에 있던 글을 읽기 전용 줄로 (글칸 아님)
function OrderText({ text }) {
  const lines = String(text || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ ...cap, fontWeight: 600 }}>명령서의 지형 서술</span>
      {lines.map((s, i) => <p key={i} style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: C.ink, wordBreak: 'keep-all' }}>{s}</p>)}
    </div>
  );
}
const Empty = ({ children }) => <span style={{ fontSize: 14, color: C.sub }}>{children}</span>;
const NumBtn = ({ num, color, name, ord, onClick, can, hollow }) => (
  <span role="cell" className="tt-c num"><button type="button" className="tt-numbtn" disabled={!can} aria-label={`${num} ${name} ${hollow ? '(지도에 위치 없음)' : '지도에서 보기'}`} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <Num text={num} color={color} hollow={hollow} />{ord && <span className="tt-tag ord" style={{ marginLeft: 0 }} title="상급부대 명령서의 지형 서술에서 옮긴 행">명령서</span>}</button></span>
);

// 관측·사계 · 은폐·엄폐 · 장애물 표 (번호 · 위치 · 분석 | 아군 영향 · 적 영향 · 활용)
const LOC_HEAD = { O: '위치', C: '구간 · 위치', Ob: '유형 · 위치' };
const LOC_PH = { O: '지형명', C: '구간 · 지형명', Ob: '유형' };
function RowsTable({ tab, v, ta, editable, name, routeCol = TA_COL.route }) {
  const an = ta.an, rows = tbRows(v, tab, an), list = numbered(tab, rows), wait = !!ta.draft[tab];
  const save = (fn, more = () => ({})) => { const c = ta.cur(), t = c.tb?.[tab] || {}; ta.put({ ...c, tb: { ...(c.tb || {}), [tab]: { gone: t.gone || [], rows: fn(t.rows || []), ...more(t) } } }); };
  const ch = (id, f, val) => save((l) => l.map((r) => (r.id === id ? { ...r, [f]: val, ed: edAdd(r, [f]) } : r)), () => ({}));
  const del = (r) => { save((l) => l.filter((x) => x.id !== r.id), (t) => (r.src === 'auto' ? { gone: [...new Set([...(t.gone || []), r.id])] } : {})); if (ta.sel === r.id) ta.select(null); };
  const add = () => { const id = 'h' + Date.now().toString(36); save((l) => [...l, { id, k: 'x', src: 'hand', loc: '', an: '', blue: '', red: '', use: '' }], () => ({})); ta.select(id); };
  const gzd = gzdOf(rows.map((r) => mgrsOf(r.ll)));
  const B = [['blue', '아군 영향'], ['red', '적 영향'], ['use', '활용']].filter(([f]) => editable || rows.some((r) => filled(r[f])));
  const showAn = editable || rows.some((r) => filled(r.an));
  const A = `52px ${showAn ? '176px minmax(0, 1fr)' : 'minmax(0, 1fr)'}`, Bt = `repeat(${B.length}, minmax(0, 1fr))`;
  // 두 줄로 접힐 때 (styles.css .tt-a --tt-an): 위치 칸 = 아래 줄 한 칸 폭 → 분석 칸이 나머지 칸들과 경계가 맞는다
  const An = showAn && B.length > 1 ? { '--tt-an': `52px minmax(0, calc((100% - 52px) / ${B.length})) minmax(0, 1fr)` } : {};
  if (!rows.length && !editable) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!rows.length ? (ta.busy || ta.draft.memo ? <Skeleton /> : <Empty>행 없음</Empty>) : (
        <div className="tt-wrap"><div role="table" aria-label={name} className={'tt' + (editable ? ' ed' : '')} data-noclear="">
          <div role="row" className="tt-r hd">
            <div className="tt-a" style={{ gridTemplateColumns: A, ...An }}><Hd cls="num">번호</Hd><Hd>{LOC_HEAD[tab]}{gzd && ` (${gzd})`}</Hd>{showAn && <Hd>분석</Hd>}</div>
            {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, n]) => <Hd key={f} cls="tt-sub">{n}</Hd>)}</div>}
            {editable && <span className="tt-x" aria-hidden="true" />}
          </div>
          {list.map(({ row: r, num }) => {
            const on = ta.sel === r.id, nm = r.loc || num, can = !!r.ll || r.k === 'rt', pick = () => ta.select(r.id, true), m = short(mgrsOf(r.ll), gzd);
            return (
              <div role="row" key={r.id} data-row={r.id} className={'tt-r' + (on ? ' on' : '') + (!editable && can ? ' pick' : '') + (!editable && !B.some(([f]) => filled(r[f])) ? ' nob' : '')} onFocus={() => { if (editable && !on) ta.select(r.id, true); }} onClick={() => { if (!on) pick(); }}>
                <div className="tt-a" style={{ gridTemplateColumns: A, ...An }}>
                  <NumBtn num={num} color={r.k === 'rt' ? routeCol : ROW_COL[tab]} hollow={r.k !== 'rt' && !r.ll} name={nm} ord={r.src === 'ord'} onClick={pick} can />
                  <div role="cell" className="tt-c">
                    {editable ? <textarea className="tt-in b" rows={1} value={r.loc || ''} placeholder={LOC_PH[tab]} aria-label={`${num} 위치`} onChange={(e) => ch(r.id, 'loc', e.target.value)} /> : <div className="tt-t tt-name">{r.loc}</div>}
                    {(m || r.out) && <div className="tt-mgrs">{m}{r.out && <span className="tt-tag" style={m ? undefined : { marginLeft: 0 }} title="작전지역 밖 (관심지역)">지역 밖</span>}</div>}
                  </div>
                  {showAn && <Cell editable={editable} value={r.an} label={`${num} 분석`} ph="분석" onChange={(t) => ch(r.id, 'an', t)} />}
                </div>
                {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, n]) => <Cell key={f} editable={editable} value={r[f]} label={`${num} ${n}`} ph={n} wait={wait} onChange={(t) => ch(r.id, f, t)} />)}</div>}
                {editable && <span className="tt-x"><button type="button" className="tt-ico del" aria-label={`${num} ${nm} 지우기`} title="지우기" onClick={(e) => { e.stopPropagation(); del(r); }}>{XICON}</button></span>}
              </div>
            );
          })}
        </div></div>
      )}
      {editable && <button type="button" className="tt-add" onClick={add}>+ 행 추가</button>}
    </div>
  );
}

// 중요지형지물 표 (번호 · 지형명 · 좌표 + 자리 찍기 · 선정 사유 · 통제 접근로 | 아군 점령 시 · 적 점령 시)
function KeyTerrain({ v, editable, ta, canPick }) {
  const rows = v.kt || [], wait = !!ta.draft.K;
  const putKt = (fn, more = () => ({})) => { const c = ta.cur(); ta.put({ ...c, kt: fn(c.kt || []), ...more(c) }); };
  const ch = (id, p) => putKt((l) => l.map((r) => (r.id === id ? { ...r, ...p, ed: edAdd(r, Object.keys(p)) } : r)));
  const del = (r) => { putKt((l) => l.filter((x) => x.id !== r.id), (c) => (r.src === 'auto' ? { ktGone: [...new Set([...(c.ktGone || []), r.id])] } : {})); if (ta.sel === r.id) ta.select(null); };
  const coord = (id, text) => { const ll = mgrsToLngLat(text); ch(id, ll ? { ll, mgrs: mgrsOf(ll) || text } : { mgrs: text, ll: undefined }); };
  // 자리 찍기: 지도를 한 번 누르면 그 자리로 (TacMap pick — 십자 커서 · 안내 줄 · 취소)
  const place = (id, label) => ta.setPick({ label, onCancel: () => ta.setPick(null), onPick: (ll) => { ta.setPick(null); ch(id, { ll, mgrs: mgrsOf(ll) }); } });
  const add = () => {
    const id = 'h' + Date.now().toString(36), i = rows.length;
    // 지도가 있으면 곧바로 자리 찍기 (취소하면 좌표 없는 행으로 남는다 — 좌표는 손으로 넣어도 된다)
    putKt((l) => [...l, { id, name: '', note: '', grade: 0, mgrs: '', src: 'hand' }]); ta.select(id);
    if (canPick) place(id, '중요지형지물 ' + (i + 1));
  };
  const gzd = gzdOf(rows.map((r) => r.mgrs));
  const any = (f) => editable || rows.some((r) => filled(r[f]));
  const B = [['blue', '아군 점령 시'], ['red', '적 점령 시']].filter(([f]) => any(f));
  // 열: 번호 · 지형명 (좌표는 그 아래 줄 — 다른 표의 「위치」 칸과 같은 모양) · 선정 사유 · 인접 접근로 (2 km 안) · 등급 (교관이 고른다 — 학생에게는 고른 값이 있을 때만)
  const showGr = editable || rows.some((r) => r.gr > 0);
  const A = ['52px', 'minmax(0, 1.5fr)', any('note') && 'minmax(0, 1fr)', any('ctl') && '92px', showGr && '64px'].filter(Boolean).join(' '), Bt = `repeat(${B.length}, minmax(0, 1fr))`;
  // 두 줄로 접힐 때: 아래 줄 (아군 점령 시 · 적 점령 시) 의 첫 칸 = 위 줄 지형명 칸 폭 — 위 · 아래 줄 경계를 맞춘다 (선정 사유 칸이 좁아지지 않게 위 줄은 그대로)
  const fixed = (any('ctl') ? 92 : 0) + (showGr ? 64 : 0), share = 1.5 / (1.5 + (any('note') ? 1 : 0));
  const Bn = B.length === 2 ? { '--tt-bn': `minmax(0, calc((100% - ${fixed}px) * ${share.toFixed(4)})) minmax(0, 1fr)` } : {};
  const An = {};
  if (!rows.length && !editable) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!rows.length ? (ta.busy || ta.draft.memo ? <Skeleton /> : <Empty>행 없음</Empty>) : (
        <div className="tt-wrap"><div role="table" aria-label="중요지형지물" className={'tt' + (editable ? ' ed' : '')} data-noclear=""/* 좁은 표 칸 — 글칸 전체 지우기 × (app/fieldClear) 가 글을 가린다 */>
          <div role="row" className="tt-r hd">
            <div className="tt-a" style={{ gridTemplateColumns: A, ...An }}><Hd cls="num">번호</Hd><Hd>지형명 · 좌표{gzd && ` (${gzd})`}</Hd>{any('note') && <Hd>선정 사유</Hd>}{any('ctl') && <Hd>인접 접근로</Hd>}{showGr && <Hd>등급</Hd>}</div>
            {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt, ...Bn }}>{B.map(([f, n]) => <Hd key={f} cls="tt-sub">{n}</Hd>)}</div>}
            {editable && <span className="tt-x" aria-hidden="true" />}
          </div>
          {rows.map((r, i) => {
            const num = 'K' + (i + 1), name = fixHill(r.name), nm = name || '중요지형지물 ' + (i + 1), on = ta.sel === r.id, pick = () => ta.select(r.id, true);
            return (
              <div role="row" key={r.id} data-row={r.id} className={'tt-r' + (on ? ' on' : '') + (!editable && r.ll ? ' pick' : '') + (!editable && !B.some(([f]) => filled(r[f])) ? ' nob' : '')} onFocus={() => { if (editable && !on) pick(); }} onClick={() => { if (!on) pick(); }}>
                <div className="tt-a" style={{ gridTemplateColumns: A, ...An }}>
                  <NumBtn num={num} color={TA_COL.kt} hollow={!r.ll} name={nm} ord={r.src === 'ord'} onClick={pick} can />
                  <div role="cell" className="tt-c">
                    {editable ? <textarea className="tt-in b" rows={1} value={name || ''} placeholder="지형명" aria-label={`${num} 지형명`} onChange={(e) => ch(r.id, { name: e.target.value })} /> : <div className="tt-t tt-name">{name}</div>}
                    {editable ? <div className="tt-sub2" style={{ display: 'flex', alignItems: 'center' }}>
                      <MgrsCell value={r.mgrs} gzd={gzd} label={`${nm} 좌표`} onCommit={(t) => coord(r.id, gzd && !/^\d{1,2}[A-Z]\s/.test(t) && t ? gzd + ' ' + t : t)} />
                      {r.out && <span className="tt-tag" title="작전지역 밖 (관심지역)">지역 밖</span>}
                    </div> : (filled(r.mgrs) || r.out) && <div className="tt-mgrs">{short(r.mgrs, gzd)}{r.out && <span className="tt-tag" style={filled(r.mgrs) ? undefined : { marginLeft: 0 }} title="작전지역 밖 (관심지역)">지역 밖</span>}</div>}
                  </div>
                  {any('note') && <Cell editable={editable} value={r.note} label={`${num} 선정 사유`} ph="선정 사유" onChange={(t) => ch(r.id, { note: t })} />}
                  {any('ctl') && <Cell editable={editable} value={r.ctl} label={`${num} 인접 접근로`} ph="" onChange={(t) => ch(r.id, { ctl: t })} />}
                  {showGr && <div role="cell" className="tt-c">{editable
                    ? <select className="tt-sel" value={r.gr || ''} aria-label={`${num} 등급`} onClick={(e) => e.stopPropagation()} onChange={(e) => ch(r.id, { gr: Number(e.target.value) || 0 })}><option value="">–</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select>
                    : <div className="tt-t" style={{ fontVariantNumeric: 'tabular-nums' }}>{r.gr || ''}</div>}</div>}
                </div>
                {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt, ...Bn }}>{B.map(([f, n]) => <Cell key={f} editable={editable} value={r[f]} label={`${num} ${n}`} ph={n} wait={wait} onChange={(t) => ch(r.id, { [f]: t })} />)}</div>}
                {/* 행 끝: 지우기 · 지도에서 자리 찍기 (위아래로) */}
                {editable && <span className="tt-x" style={{ flexDirection: 'column', justifyContent: 'flex-start' }}><button type="button" className="tt-ico del" aria-label={`${nm} 지우기`} title="지우기" onClick={(e) => { e.stopPropagation(); del(r); }}>{XICON}</button>
                  {canPick && <button type="button" className="tt-ico" aria-label={`${nm} 위치를 지도에서 찍기`} title="지도에서 위치 찍기" onClick={(e) => { e.stopPropagation(); ta.select(r.id); place(r.id, nm); }}>{PIN}</button>}</span>}
              </div>
            );
          })}
        </div></div>
      )}
      {editable && <button type="button" className="tt-add" onClick={add}>+ 행 추가</button>}
      {/* 기준 줄: aetem 값 그대로 (docs/handoff/aetem-criteria.md §4) — aetem 이 하는 가시선 · 비고 계산은 받지 못해 거리만 말한다 (검수 2026-12-03 「통제가 2 km 근접만으로 붙음」) */}
      {rows.length > 0 && (any('ctl') || showGr) && <div className="ta-crit">
        {any('ctl') && <span>인접 접근로 = 그 고지에서 2 km (중요지형 감제 기준의 사계) 안을 지나는 접근로 — 거리만 잰 값 (가시선 · 비고 60 m 이상 여부는 계산하지 않음)</span>}
        {showGr && <span>등급 (교관 선택): 1 다중 · 유일 접근로 감제 · 2 접근로 감제 (점령) · 3 접근로 감제 (관측) — ATP 3-90.1 ¶B-59</span>}
      </div>}
    </div>
  );
}

// 종합: 「지형 평가 결론」 (유리한 점 · 불리한 점 · 결정적 지형 + 명령서에서 옮긴 글) + 다섯 행 (요소 · 핵심 사실 | 아군 영향 · 적 영향)
function Summary({ v, ta, editable, attack }) {
  const an = ta.an, rows = sumRows(v, an), cc = v.tb?.concl || {}, wait = !!ta.draft.S, w = attack ? '공격' : '방어';
  const putTb = (fn) => { const c = ta.cur(); ta.put({ ...c, tb: fn(c.tb || {}) }); };
  const chC = (f, t) => putTb((tb) => ({ ...tb, concl: { ...(tb.concl || {}), [f]: t, ed: edAdd(tb.concl || {}, [f]) } }));
  const chS = (k, f, t) => putTb((tb) => ({ ...tb, S: { ...(tb.S || {}), [k]: { ...(tb.S?.[k] || {}), [f]: t, ed: edAdd(tb.S?.[k] || {}, [f]) } } }));
  const lines = [['good', `${w}에 유리한 점`], ['bad', `${w}에 불리한 점`], ['key', '결정적 지형'], ['etc', '명령서']].filter(([f]) => (f === 'etc' ? filled(cc.etc) : editable || filled(cc[f])));
  const shown = editable ? rows : rows.filter((r) => filled(r.fact) || filled(r.blue) || filled(r.red));
  const B = [['blue', '아군 영향'], ['red', '적 영향']].filter(([f]) => editable || shown.some((r) => filled(r[f])));
  const A = '116px minmax(0, 1fr)', Bt = `repeat(${B.length}, minmax(0, 1fr))`;
  const boot = ta.busy && !an && !rows.some((r) => filled(r.fact));
  const [etcOpen, setEtcOpen] = useState(false);
  return (
    <>
      {lines.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={secH}>지형 평가 결론</div>
        <div className="ta-concl" data-noclear="">
          {lines.map(([f, n]) => [<b key={f + 'h'}>{n}</b>,
            // 「명령서」 = 명령서 지형 서술을 옮긴 참고 글 — 길어서 접어 둔다 (사용자 2026-12-04 「ipb에 텍스트가 엄청 많네. 중요도를 보고서 접힘 처리」) · 누르면 펼쳐 고친다
            f === 'etc' && !etcOpen ? <button key={f} type="button" className="ta-fold" aria-expanded="false" onClick={() => setEtcOpen(true)}><span>{String(cc.etc || '').replace(/\s+/g, ' ').trim()}</span><span aria-hidden="true" className="ta-fold-more">펼치기 ▶</span></button>
            : <div key={f} className={wait && f !== 'etc' && !filled(cc[f]) ? 'tt-wait' : ''}>{editable ? <textarea className="tt-in" rows={1} value={cc[f] || ''} aria-label={n} onChange={(e) => chC(f, e.target.value)} /> : <div className="tt-t">{cc[f]}</div>}</div>])}
        </div>
      </div>}
      {boot ? <Skeleton /> : shown.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={secH}>요소별 종합</div>
        <div className="tt-wrap"><div role="table" aria-label="지형분석 종합" className="tt" data-noclear="" style={{ '--tt-bl': '116px' }}>
          <div role="row" className="tt-r hd">
            <div className="tt-a" style={{ gridTemplateColumns: A }}><Hd>요소</Hd><Hd>핵심 사실</Hd></div>
            {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, n]) => <Hd key={f} cls="tt-sub">{n}</Hd>)}</div>}
          </div>
          {shown.map((r) => {
            const n = TA_TABS.find(([k]) => k === r.id)[1];
            return (
              <div role="row" key={r.id} className="tt-r">
                <div className="tt-a" style={{ gridTemplateColumns: A }}>
                  <div role="cell" className="tt-c"><button type="button" onClick={() => ta.setTab(r.id)} aria-label={`${n} 표 보기`} style={{ minHeight: 44, padding: '8px 10px', border: 'none', background: 'transparent', textAlign: 'left', font: 'inherit', fontWeight: 600, color: '#1957C2', cursor: 'pointer', wordBreak: 'keep-all' }}>{n}</button></div>
                  <Cell editable={editable} value={r.fact} label={`${n} 핵심 사실`} ph="핵심 사실" onChange={(t) => chS(r.id, 'fact', t)} />
                </div>
                {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, bn]) => <Cell key={f} editable={editable} value={r[f]} label={`${n} ${bn}`} ph={bn} wait={wait && filled(r.fact)} onChange={(t) => chS(r.id, f, t)} />)}</div>}
              </div>
            );
          })}
        </div></div>
      </div>}
    </>
  );
}

// 하위 탭 목록: 교관 = 모두 · 학생 = 내용이 있는 탭만
export function terrainTabs(v = {}, an, editable, av) {
  const old = (k) => (!v.tb?.mig && filled(v[TA_MEMO[k]]) ? v[TA_MEMO[k]] : '') || (k !== 'A' && k !== 'S' ? v.tb?.ord?.[k] || '' : '');
  const has = {
    S: () => sumRows(v, an).some((r) => filled(r.fact) || filled(r.blue) || filled(r.red)) || ['good', 'bad', 'key', 'etc'].some((f) => filled(v.tb?.concl?.[f])) || !!old('S'),
    O: () => tbRows(v, 'O', an).length > 0 || !!heatOf(an, 'O') || !!old('O'), C: () => tbRows(v, 'C', an).length > 0 || !!heatOf(an, 'C') || !!old('C'), Ob: () => tbRows(v, 'Ob', an).length > 0 || !!heatOf(an, 'Ob') || !!old('Ob'),
    K: () => (v.kt || []).length > 0 || !!old('K'), A: () => !!av && (v.av?.rows || []).length > 0
  };
  return TA_TABS.filter(([k]) => editable || has[k]());
}
// 머리 한 줄: 「③ 지형분석」 · 하위 탭 · 새로고침 · 「문제지에 넣기」 — 모든 하위 탭에서 같은 자리 · 같은 폭 (좌우 나눔 밖 위에 한 번만).
//   전에는 종합 ~ 중요지형지물에서는 오른쪽 패널 안에, 접근로에서는 맨 위 전폭에 있어 하위 탭을 바꿀 때마다 탭 줄의 자리와 폭이 바뀌었고,
//   좁은 문제지 (학생 · 모범답안 화면) 에서는 지도 아래로 밀려 다시 고르려면 지도를 넘겨야 했다 (검수 2026-12-03). 제목 줄과 탭 줄을 한 줄로 합쳐 세로도 50 px 쯤 되찾았다
export function TerrainHead({ v = {}, set, editable, ta, av = null }) {
  const tab = ta.tab, tabs = terrainTabs(v, ta.an, editable, av);
  useEffect(() => { if (tabs.length && !tabs.some(([k]) => k === tab)) ta.setTab(tabs[0][0]); }, [tab, tabs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // 지도 표식을 누르면 (또는 표에서 고르면) 그 행이 보이게 넘어온다
  useEffect(() => {
    if (!ta.sel) return;
    try { document.querySelector(`.tt [data-row="${String(ta.sel).replace(/["\\]/g, '')}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* 없는 행 */ }
  }, [ta.sel, tab]);
  return (
    <div className="ta-head">
      <b>③ 지형분석</b>
      {tabs.length > 0 && <div role="tablist" aria-label="지형분석 요소" className="ta-tabs">
        {tabs.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={'ta-tab' + (tab === k ? ' on' : '')} onClick={() => ta.setTab(k)}>{n}</button>)}
      </div>}
      {editable && ta.refresh && <button type="button" className={'ta-refresh' + (ta.working || av?.working ? ' spin' : '')} disabled={ta.busy || !!av?.working} onClick={() => (tab === 'A' && av?.refresh ? av.refresh() : ta.refresh())} aria-label={tab === 'A' ? '접근로 새로고침' : '지형분석 새로고침'} title={tab === 'A' ? '접근로 새로고침' : '지형분석 새로고침'}>
        <svg {...ICON}><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 4v7h-7" /></svg></button>}
      <Include on={!!v.on} onChange={(on) => set({ ...v, on })} editable={editable} />
    </div>
  );
}
// 몸: 고른 하위 탭의 표 (지도 옆 · 세로로 넘긴다). attack: 공격 과제 (결론 줄의 「공격에 유리한 점 …」) · av = 접근로 상태 (useAvenue) · student = 학생 문제지 (내부 시스템 이름을 쓰지 않는다)
export function TerrainBody({ v = {}, editable, ta, canPick = false, attack = false, av = null, student = false }) {
  const tab = ta.tab, an = ta.an /* 지금 작전지역의 분석만 (옛 작전지역 것은 숨긴다 — useTerrain) */, name = TA_TABS.find(([k]) => k === tab)[1];
  // 표 아래 「명령서의 지형 서술」 (읽기 전용 줄): 아직 행으로 못 옮긴 옛 메모 · 옮기면서 행으로 만들지 않은 서술의 원문 (tb.ord — 뜻을 바꾸지 않으려고 그대로 둔다)
  const old = (k) => (!v.tb?.mig && filled(v[TA_MEMO[k]]) ? v[TA_MEMO[k]] : k !== 'A' && k !== 'S' ? v.tb?.ord?.[k] || '' : '');
  const tabs = terrainTabs(v, an, editable, av);
  const rowsN = tab === 'K' ? (v.kt || []).length : ['O', 'C', 'Ob'].includes(tab) ? tbRows(v, tab, an).length : 0;
  const base = AV_NAME[String(an?.rt || '').split(':')[0]] || '';
  if (!tabs.length) return <div className="ta-body"><Empty>지형분석 자료 없음</Empty></div>;
  return (
    <div className="ta-body">
      {ta.note && tab !== 'A' && <div role="status" className="av-note"><svg {...ICON} style={{ flex: 'none', marginTop: 2 }}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>{ta.note}</div>}
      {tab === 'S' && <Summary v={v} ta={ta} editable={editable} attack={attack} />}
      {['O', 'C', 'Ob', 'K'].includes(tab) && <div style={secH}>{name}{rowsN > 0 && <span style={secN}>{rowsN}</span>}
        {/* 관측·사계의 세 보기 (aetem 관측·사계 탭과 같다): 아군 관측 · 적 관측 · 사계 — 지도의 그림과 범례가 바뀐다 */}
        {tab === 'O' && ta.oViews.length > 1 && <div role="tablist" aria-label="관측·사계 보기" className="av-seg sm" style={{ marginLeft: 'auto' }}>
          {ta.oViews.map((k) => <button key={k} type="button" role="tab" aria-selected={ta.oView === k} onClick={() => ta.setOView(k)}>{O_VIEWS[k]}</button>)}
        </div>}
      </div>}
      {tab === 'Ob' && an?.obLine && <span style={{ fontSize: 15, lineHeight: 1.5, color: C.ink, fontVariantNumeric: 'tabular-nums', marginTop: -4 }}>{base ? `${base} 접근로 ` : ''}{an.obLine}</span>}
      {['O', 'C', 'Ob'].includes(tab) && <RowsTable key={tab} tab={tab} v={v} ta={ta} editable={editable} name={name} routeCol={av?.color} />}
      {tab === 'K' && <KeyTerrain v={v} editable={editable} ta={ta} canPick={canPick} />}
      {/* 명령서의 지형 서술을 행으로 옮기는 동안: 표 아래 뼈대 세 줄 (글자 로딩 없음) */}
      {tab !== 'A' && tab !== 'S' && ta.draft.memo && rowsN > 0 && <Skeleton />}
      {tab !== 'A' && !ta.draft.memo && <OrderText text={old(tab)} />}
      {tab === 'A' && av && <AvenuePanel av={av} editable={editable} student={student} />}
    </div>
  );
}
