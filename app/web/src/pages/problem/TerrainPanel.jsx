// 문제지 ③ 지형분석 — 오른쪽 패널 (왼쪽은 지도 — TacMap). 하위 탭마다 표 하나:
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」 「지도도 지도지만 나는 서식 영역도 문제야」 「메모는 왜 있는거지?」
//    「제대로 ipb 해주고 가독력도 올려주고」 「지형분석은 아직 갈길이 멀다」)
//   종합 = 「지형 평가 결론」 세 줄 + 다섯 행 (요소 · 핵심 사실 · 아군 영향 · 적 영향) — 지도는 통합장애물도
//   관측·사계 · 은폐·엄폐 · 장애물 = 번호 · 위치 · 분석 · 아군 영향 · 적 영향 · 활용 / 중요지형지물 = 번호 · 지형명 · 좌표 + 자리 찍기 · 선정 사유 · 통제 접근로 · 아군 점령 시 · 적 점령 시
//   「분석」 = aetem 숫자로 만든 글 · 영향 칸 = 사내 AI (빈 칸에만) — 모든 칸을 교관이 고친다 (테두리 없는 글칸 · 글만큼 자란다 · 고친 칸은 다시 분석해도 남는다) · 행마다 ✕ · 표 아래 「+ 행 추가」.
//   메모 칸은 없다: 전에 메모에 있던 명령서의 지형 서술은 표의 행 (번호 아래 「명」) 으로 옮겨진다 — 사내 AI 가 꺼져 못 옮겼을 때만 표 아래 「명령서의 지형 서술」 읽기 전용 줄로 보인다.
//   학생은 같은 표를 읽기 전용으로 — 빈 열 · 빈 표는 숨긴다. 줄을 누르면 지도가 그 표식으로, 표식을 누르면 그 줄이 보이게 넘어오고 연파랑으로 강조된다.
//   표 모양 = styles.css .tt-* (표가 좁으면 — 태블릿 가로 — 영향 칸이 둘째 줄로 내려간다 · 말줄임 없음).
//   접근로 하위 탭은 그대로 둔다 (따로 만드는 중 — 사용자 2026-12-03 「접근로는 저거로는 안될텐데」).
import { useEffect, useState } from 'react';
import { C } from '../ui.jsx';
import { mgrsToLngLat } from '@geo/lib/utm';
import { Shell } from './IpbTabs.jsx';
import { TA_TABS, TA_MEMO, TA_COL, mgrsOf, tbRows, sumRows, heatOf } from './TerrainAnalysis.jsx';
import { numbered, fixHill } from '../../../../shared/terrainRows.js';

const filled = (x) => !!String(x || '').trim();
const secH = { fontSize: 16, fontWeight: 700, color: C.ink, display: 'flex', alignItems: 'baseline', gap: 6 };
const secN = { fontSize: 13, fontWeight: 500, color: C.sub, fontVariantNumeric: 'tabular-nums' };
const cap = { fontSize: 13, lineHeight: 1.5, color: C.sub };
const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const PIN = <svg {...ICON}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
const XICON = <svg {...ICON}><path d="M6 6l12 12M18 6L6 18" /></svg>;
// 번호 조각 — 지도 표식과 같은 색 · 같은 글 (TerrainAnalysis.jsx markEl)
const Num = ({ text, color }) => <span className="ta-num" style={{ background: color }}>{text}</span>;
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
const NumBtn = ({ num, color, name, ord, onClick, can }) => (
  <span role="cell" className="tt-c num"><button type="button" className="tt-numbtn" disabled={!can} aria-label={`${num} ${name} 지도에서 보기`} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <Num text={num} color={color} />{ord && <span className="tt-tag ord" style={{ marginLeft: 0 }} title="상급부대 명령서의 지형 서술에서 옮긴 행">명</span>}</button></span>
);

// 관측·사계 · 은폐·엄폐 · 장애물 표 (번호 · 위치 · 분석 | 아군 영향 · 적 영향 · 활용)
const LOC_HEAD = { O: '위치', C: '구간 · 위치', Ob: '유형 · 위치' };
const LOC_PH = { O: '지형명', C: '구간 · 지형명', Ob: '유형' };
function RowsTable({ tab, v, ta, editable, name }) {
  const an = ta.an, rows = tbRows(v, tab, an), list = numbered(tab, rows), wait = !!ta.draft[tab];
  const save = (fn, more = () => ({})) => { const c = ta.cur(), t = c.tb?.[tab] || {}; ta.put({ ...c, tb: { ...(c.tb || {}), [tab]: { gone: t.gone || [], rows: fn(t.rows || []), ...more(t) } } }); };
  const ch = (id, f, val) => save((l) => l.map((r) => (r.id === id ? { ...r, [f]: val, ed: edAdd(r, [f]) } : r)), () => ({}));
  const del = (r) => { save((l) => l.filter((x) => x.id !== r.id), (t) => (r.src === 'auto' ? { gone: [...new Set([...(t.gone || []), r.id])] } : {})); if (ta.sel === r.id) ta.select(null); };
  const add = () => { const id = 'h' + Date.now().toString(36); save((l) => [...l, { id, k: 'x', src: 'hand', loc: '', an: '', blue: '', red: '', use: '' }], () => ({})); ta.select(id); };
  const gzd = gzdOf(rows.map((r) => mgrsOf(r.ll)));
  const B = [['blue', '아군 영향'], ['red', '적 영향'], ['use', '활용']].filter(([f]) => editable || rows.some((r) => filled(r[f])));
  const showAn = editable || rows.some((r) => filled(r.an));
  const A = `52px ${showAn ? '176px minmax(0, 1fr)' : 'minmax(0, 1fr)'}`, Bt = `repeat(${B.length}, minmax(0, 1fr))`;
  if (!rows.length && !editable) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!rows.length ? (ta.busy || ta.draft.memo ? <Skeleton /> : <Empty>행 없음</Empty>) : (
        <div className="tt-wrap"><div role="table" aria-label={name} className={'tt' + (editable ? ' ed' : '')} data-noclear="">
          <div role="row" className="tt-r hd">
            <div className="tt-a" style={{ gridTemplateColumns: A }}><Hd cls="num">번호</Hd><Hd>{LOC_HEAD[tab]}{gzd && ` (${gzd})`}</Hd>{showAn && <Hd>분석</Hd>}</div>
            {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, n]) => <Hd key={f} cls="tt-sub">{n}</Hd>)}</div>}
            {editable && <span className="tt-x" aria-hidden="true" />}
          </div>
          {list.map(({ row: r, num }) => {
            const on = ta.sel === r.id, nm = r.loc || num, can = !!r.ll || r.k === 'rt', pick = () => ta.select(r.id, true), m = short(mgrsOf(r.ll), gzd);
            return (
              <div role="row" key={r.id} data-row={r.id} className={'tt-r' + (on ? ' on' : '') + (!editable && can ? ' pick' : '')} onFocus={() => { if (editable && !on) ta.select(r.id, true); }} onClick={() => { if (!on) pick(); }}>
                <div className="tt-a" style={{ gridTemplateColumns: A }}>
                  <NumBtn num={num} color={r.k === 'rt' ? TA_COL.route : r.ll ? ROW_COL[tab] : '#8B95A1'} name={nm} ord={r.src === 'ord'} onClick={pick} can />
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
  const A = ['52px', 'minmax(0, 1fr)', (any('mgrs') || rows.some((r) => r.out)) && (editable && canPick ? '164px' : '128px'), any('note') && 'minmax(0, 1fr)', any('ctl') && '64px'].filter(Boolean).join(' '), Bt = `repeat(${B.length}, minmax(0, 1fr))`;
  if (!rows.length && !editable) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!rows.length ? (ta.busy || ta.draft.memo ? <Skeleton /> : <Empty>행 없음</Empty>) : (
        <div className="tt-wrap"><div role="table" aria-label="중요지형지물" className={'tt' + (editable ? ' ed' : '')} data-noclear=""/* 좁은 표 칸 — 글칸 전체 지우기 × (app/fieldClear) 가 글을 가린다 */>
          <div role="row" className="tt-r hd">
            <div className="tt-a" style={{ gridTemplateColumns: A }}><Hd cls="num">번호</Hd><Hd>지형명</Hd>{(any('mgrs') || rows.some((r) => r.out)) && <Hd>좌표{gzd && ` (${gzd})`}</Hd>}{any('note') && <Hd>선정 사유</Hd>}{any('ctl') && <Hd>통제</Hd>}</div>
            {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, n]) => <Hd key={f} cls="tt-sub">{n}</Hd>)}</div>}
            {editable && <span className="tt-x" aria-hidden="true" />}
          </div>
          {rows.map((r, i) => {
            const num = 'K' + (i + 1), name = fixHill(r.name), nm = name || '중요지형지물 ' + (i + 1), on = ta.sel === r.id, pick = () => ta.select(r.id, true);
            return (
              <div role="row" key={r.id} data-row={r.id} className={'tt-r' + (on ? ' on' : '') + (!editable && r.ll ? ' pick' : '')} onFocus={() => { if (editable && !on) pick(); }} onClick={() => { if (!on) pick(); }}>
                <div className="tt-a" style={{ gridTemplateColumns: A }}>
                  <NumBtn num={num} color={r.ll ? TA_COL.kt : '#8B95A1'} name={nm} ord={r.src === 'ord'} onClick={pick} can />
                  <Cell editable={editable} bold value={name} label={`${num} 지형명`} ph="지형명" onChange={(t) => ch(r.id, { name: t })} />
                  {(any('mgrs') || rows.some((x) => x.out)) && <div role="cell" className="tt-c">
                    {editable ? <div style={{ display: 'flex', alignItems: 'center' }}>
                      <MgrsCell value={r.mgrs} gzd={gzd} label={`${nm} 좌표`} onCommit={(t) => coord(r.id, gzd && !/^\d{1,2}[A-Z]\s/.test(t) && t ? gzd + ' ' + t : t)} />
                      {canPick && <button type="button" className="tt-ico" aria-label={`${nm} 위치를 지도에서 찍기`} title="지도에서 위치 찍기" onClick={(e) => { e.stopPropagation(); ta.select(r.id); place(r.id, nm); }}>{PIN}</button>}
                    </div> : <div className="tt-t" style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', lineHeight: '22px' }}>{short(r.mgrs, gzd)}</div>}
                    {r.out && <div className="tt-mgrs" style={editable ? { marginTop: -8 } : undefined}><span className="tt-tag" style={{ marginLeft: 0 }} title="작전지역 밖 (관심지역)">지역 밖</span></div>}
                  </div>}
                  {any('note') && <Cell editable={editable} value={r.note} label={`${num} 선정 사유`} ph="선정 사유" onChange={(t) => ch(r.id, { note: t })} />}
                  {any('ctl') && <Cell editable={editable} value={r.ctl} label={`${num} 통제 접근로`} ph="" onChange={(t) => ch(r.id, { ctl: t })} />}
                </div>
                {B.length > 0 && <div className="tt-b" style={{ gridTemplateColumns: Bt }}>{B.map(([f, n]) => <Cell key={f} editable={editable} value={r[f]} label={`${num} ${n}`} ph={n} wait={wait} onChange={(t) => ch(r.id, { [f]: t })} />)}</div>}
                {editable && <span className="tt-x"><button type="button" className="tt-ico del" aria-label={`${nm} 지우기`} title="지우기" onClick={(e) => { e.stopPropagation(); del(r); }}>{XICON}</button></span>}
              </div>
            );
          })}
        </div></div>
      )}
      {editable && <button type="button" className="tt-add" onClick={add}>+ 행 추가</button>}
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
  return (
    <>
      {lines.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={secH}>지형 평가 결론</div>
        <div className="ta-concl" data-noclear="">
          {lines.map(([f, n]) => [<b key={f + 'h'}>{n}</b>,
            <div key={f} className={wait && f !== 'etc' && !filled(cc[f]) ? 'tt-wait' : ''}>{editable ? <textarea className="tt-in" rows={1} value={cc[f] || ''} aria-label={n} onChange={(e) => chC(f, e.target.value)} /> : <div className="tt-t">{cc[f]}</div>}</div>])}
        </div>
      </div>}
      {boot ? <Skeleton /> : shown.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={secH}>요소별 종합</div>
        <div className="tt-wrap"><div role="table" aria-label="지형분석 종합" className="tt" data-noclear="">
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

// 번호 붙은 목록 (접근로 하위 탭 — 그대로): 번호 조각 · 이름 · 오른쪽 값
function NumList({ title, items }) {
  if (!items.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={secH}>{title}<span style={secN}>{items.length}</span></div>
      <div className="ta-nl">
        {items.map((it) => <div key={it.num} className="ta-nli"><Num text={it.num} color={it.color} /><span className="ta-nli-main"><b>{it.name}</b>{it.desc && <span>{it.desc}</span>}</span>{it.value && <span className="ta-nli-val">{it.value}</span>}</div>)}
      </div>
    </div>
  );
}

// attack: 공격 과제 (결론 줄의 「공격에 유리한 점 …」)
export function TerrainTab({ v = {}, set, editable, ta, canPick = false, attack = false }) {
  const tab = ta.tab, an = ta.an /* 지금 작전지역의 분석만 (옛 작전지역 것은 숨긴다 — useTerrain) */, name = TA_TABS.find(([k]) => k === tab)[1];
  const old = (k) => (!v.tb?.mig && filled(v[TA_MEMO[k]]) ? v[TA_MEMO[k]] : ''); // 아직 행으로 못 옮긴 메모
  // 학생: 내용이 있는 탭만
  const has = {
    S: () => sumRows(v, an).some((r) => filled(r.fact) || filled(r.blue) || filled(r.red)) || ['good', 'bad', 'key', 'etc'].some((f) => filled(v.tb?.concl?.[f])) || !!old('S'),
    O: () => tbRows(v, 'O', an).length > 0 || !!heatOf(an, 'O') || !!old('O'), C: () => tbRows(v, 'C', an).length > 0 || !!heatOf(an, 'C') || !!old('C'), Ob: () => tbRows(v, 'Ob', an).length > 0 || !!heatOf(an, 'Ob') || !!old('Ob'),
    K: () => (v.kt || []).length > 0 || !!old('K'), A: () => (an?.routes || []).length > 0 || filled(v.avenue)
  };
  const tabs = TA_TABS.filter(([k]) => editable || has[k]());
  useEffect(() => { if (tabs.length && !tabs.some(([k]) => k === tab)) ta.setTab(tabs[0][0]); }, [tab, tabs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // 지도 표식을 누르면 (또는 표에서 고르면) 그 행이 보이게 넘어온다
  useEffect(() => {
    if (!ta.sel) return;
    try { document.querySelector(`.tt [data-row="${String(ta.sel).replace(/["\\]/g, '')}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* 없는 행 */ }
  }, [ta.sel, tab]);
  // 접근로 줄: 분석이 준 줄 (「접근로 1 (주)」 · 「작전지역 안 n km / 전체 m km」) — 번호는 지도 선 끝의 번호와 같다
  const routes = (an?.facts?.A?.rows || []).map((r, i) => ({ num: 'A' + (i + 1), color: TA_COL.route, name: r.label, value: r.value }));
  // 명령서의 적 접근 방향 문장 (저장된 접근로 서술에서 「… 방향」 이 든 줄 — 없으면 전체) — 읽기 전용 인용
  const axes = String(v.avenue || '').split(/\s*(?:\n|\/)\s*/).map((s) => s.trim()).filter(Boolean);
  const quote = axes.filter((s) => /방향/.test(s));
  const rowsN = tab === 'K' ? (v.kt || []).length : ['O', 'C', 'Ob'].includes(tab) ? tbRows(v, tab, an).length : 0;
  return (
    <Shell title="③ 지형분석" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}
      tools={editable && ta.refresh && <button type="button" className={'ta-refresh' + (ta.working ? ' spin' : '')} disabled={ta.busy} onClick={ta.refresh} aria-label="지형분석 새로고침" title="지형분석 새로고침">
        <svg {...ICON}><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 4v7h-7" /></svg></button>}>
      <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {tabs.length > 0 && <div role="tablist" aria-label="지형분석 요소" className="ta-tabs">
          {tabs.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={'ta-tab' + (tab === k ? ' on' : '')} onClick={() => ta.setTab(k)}>{n}</button>)}
        </div>}
        {ta.note && <div role="status" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', borderRadius: 10, background: '#F2F4F6', color: C.sub, fontSize: 13, lineHeight: 1.5, wordBreak: 'keep-all' }}>
          <svg {...ICON} style={{ flex: 'none', marginTop: 2 }}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>{ta.note}</div>}
        {!tabs.length && <Empty>지형분석 자료 없음</Empty>}
        {tabs.length > 0 && tab === 'S' && <Summary v={v} ta={ta} editable={editable} attack={attack} />}
        {tabs.length > 0 && ['O', 'C', 'Ob', 'K'].includes(tab) && <div style={secH}>{name}{rowsN > 0 && <span style={secN}>{rowsN}</span>}</div>}
        {tabs.length > 0 && tab === 'Ob' && an?.obLine && <span style={{ fontSize: 15, lineHeight: 1.5, color: C.ink, fontVariantNumeric: 'tabular-nums', marginTop: -6 }}>{an.obLine}</span>}
        {tabs.length > 0 && ['O', 'C', 'Ob'].includes(tab) && <RowsTable key={tab} tab={tab} v={v} ta={ta} editable={editable} name={name} />}
        {tabs.length > 0 && tab === 'K' && <KeyTerrain v={v} editable={editable} ta={ta} canPick={canPick} />}
        {/* 명령서의 지형 서술을 행으로 옮기는 동안: 표 아래 뼈대 세 줄 (글자 로딩 없음) */}
        {tabs.length > 0 && tab !== 'A' && tab !== 'S' && ta.draft.memo && rowsN > 0 && <Skeleton />}
        {tabs.length > 0 && tab !== 'A' && !ta.draft.memo && <OrderText text={old(tab)} />}
        {tabs.length > 0 && tab === 'A' && <>
          {axes.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={cap}>명령서의 적 접근 방향</span>
            <blockquote style={{ margin: 0, padding: '2px 0 2px 12px', borderLeft: `3px solid ${C.input}`, fontSize: 15, lineHeight: 1.5, color: C.ink, wordBreak: 'keep-all' }}>{(quote.length ? quote : axes).map((s, i) => <div key={i}>{s}</div>)}</blockquote>
          </div>}
          <NumList title="접근로" items={routes} />
          {ta.busy && !an && <Skeleton />}
          {/* 사용자 2026-12-03 「접근로는 저거로는 안될텐데」 — 폭 · 수용 제대가 있는 접근로로 다시 만드는 중. 그때까지는 솔직하게 */}
          <span style={cap}>접근로(폭 · 수용 제대)는 다시 만드는 중 — 지금 선은 참고용 경로</span>
        </>}
      </div>
    </Shell>
  );
}
