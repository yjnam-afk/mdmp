// 상급부대 작전명령서 — the oplan-bundle/1 order as a document (full-screen sheet):
//   기본문  manual_opord.nodes → 1. 상황 / 가. 적군 / 1) … numbered as an order is written (1. 가. 1) 가) (1) (가))
//   부록    manual_opord.annexDocRich (opara · table · inline unit symbols osym · odrawing = that 투명도 sheet on the map)
//   투명도  every shown sheet on the map (the ported overlay editor, read-only, 레이어 panel to toggle sheets)
// Lazy-load it: it pulls the map code. Students get only the shown sheets (GET /tasks/:id/hq filters them).
import { Fragment, useEffect, useRef, useState } from 'react';
import { GeoEditorMap, GeoMap, hqOverlays } from '../map/geo.jsx';
import { drawMilitarySymbol } from '@geo/lib/editor/symbols';
import { buildSidc } from '@geo/lib/sidc/sidcCode';
import { amplifiersFromFields } from '@geo/lib/overlay/designation';
import { C, font } from './ui.jsx';
import { useHqImages } from '../data/hq.js';

const KO = '가나다라마바사아자차카타파하';
const MARK = [(i) => `${i + 1}.`, (i) => `${KO[i] || i + 1}.`, (i) => `${i + 1})`, (i) => `${KO[i] || i + 1})`, (i) => `(${i + 1})`, (i) => `(${KO[i] || i + 1})`];
const mark = (d, i) => (MARK[d] || MARK[MARK.length - 1])(i);

// ── 표제 (교관 2026-10-30 「표제가 제대로 안 보이는」): bundle.header — 없으면 heading (과제 정보: 상급부대 명령 번호 · 작전 지역 도엽)
export function HeadingBlock({ h }) {
  const v = (k) => String(h?.[k] || '').trim();
  if (!['issuing_unit', 'location', 'dtg', 'operation_name', 'order_number', 'map_ref', 'classification'].some(v)) return null;
  return (
    <section aria-label="표제" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 0 12px', borderBottom: '1px solid #E5E8EB', marginBottom: 4 }}>
      {v('classification') && <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 700 }}>{v('classification')}</div>}
      <div style={{ alignSelf: 'flex-end', textAlign: 'right', fontSize: 14, lineHeight: 1.6 }}>
        {v('issuing_unit') && <div>{v('issuing_unit')}</div>}
        {v('location') && <div>{v('location')}</div>}
        {v('dtg') && <div>{v('dtg')}</div>}
      </div>
      {(v('operation_name') || v('order_number')) && <div style={{ textAlign: 'center', fontSize: 17, fontWeight: 700 }}>{[v('order_number'), v('operation_name') && `(${v('operation_name')})`].filter(Boolean).join(' ')}</div>}
      {v('map_ref') && <div style={{ fontSize: 14 }}>참조: {v('map_ref')}</div>}
    </section>
  );
}

// ── 기본문
function Node({ n, d, i }) {
  const kids = n.children || [];
  const head = n.title || (kids.length ? n.body : '');
  const text = n.title ? n.body : kids.length ? '' : n.body;
  return (
    <div id={d === 0 ? 'od-' + n.id : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: d ? 18 : 0 }}>
      <div style={{ display: 'flex', gap: 8, fontSize: d ? 15 : 16, lineHeight: 1.7, fontWeight: head ? 700 : 400 }}>
        <span style={{ flex: 'none', minWidth: 26 }}>{mark(d, i)}</span>
        <span style={{ whiteSpace: 'pre-wrap' }}>{head || text}</span>
      </div>
      {head && text && <div style={{ paddingLeft: 34, fontSize: 15, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{text}</div>}
      {kids.map((c, k) => <Node key={c.id || k} n={c} d={d + 1} i={k} />)}
    </div>
  );
}

// ── 부록 (rich document)
function OSym({ a }) {
  const ref = useRef(null);
  useEffect(() => {
    let t = 0, tries = 0;
    const draw = () => {
      const cv = ref.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      let ok = false;
      try { ok = drawMilitarySymbol(ctx, cv.width / 2, cv.height / 2, 26, a.side || 'blue', buildSidc(a.side || 'blue', a.echelon || '00', a.branch || '000000'), 'normal', !!a.dashed, null, amplifiersFromFields(a)); } catch { ok = false; }
      if (ok === false && tries++ < 10) t = setTimeout(draw, 300); // the symbol set loads on first use
    };
    draw();
    return () => clearTimeout(t);
  }, [JSON.stringify(a)]);
  return <canvas ref={ref} width={96} height={56} style={{ width: 72, height: 42, verticalAlign: 'middle' }} aria-label={`부대 부호 ${a.designation || ''}`} />;
}
const Inline = ({ c }) => (c || []).map((x, k) => (
  x.type === 'text' ? <span key={k} style={{ fontWeight: (x.marks || []).some((m) => m.type === 'bold') ? 700 : undefined }}>{x.text}</span>
    : x.type === 'osym' ? <OSym key={k} a={x.attrs || {}} />
      : x.type === 'paragraph' ? <div key={k}><Inline c={x.content} /></div> : null
));
// 전투편성표의 글자 칸 (보관함 · 사람이 글로 적은 표 — 부호 osym 이 없음): 줄마다 부대 글에서 제대 · 병과 · 부대번호 · 증감 · 상급부대를
// 읽어 부호를 앞에 그린다 (aetem 전투편성표는 제대 · 병과에서 부호를 자동 조립). 부호가 이미 든 칸은 그대로.
const ECH_WORD = [['군단', '22'], ['사단', '21'], ['여단', '18'], ['연대', '17'], ['대대', '16'], ['중대', '15'], ['소대', '14'], ['분대', '11']];
const BR_WORD = [[/방사포/, '992300'], [/자주포/, '130301'], [/박격포/, '130800'], [/포병|포대|사포|곡사/, '130300'], [/대전차|무반동/, '120400'], [/전차|기갑/, '120500'],
  [/기계화|기보/, '121102'], [/정찰|수색|정보/, '121300'], [/공병/, '140700'], [/통신/, '111000'], [/방공|대공|고사/, '130100'], [/화학|화생방/, '140100'], [/의무/, '161300'], [/정비/, '161100'], [/보급|군수|수송/, '163400']];
const UNIT_RE = /(?:(제?\s?\d+\s?[가-힣]*(?:군단|사단|여단|연대|대대))\s+)?(?:제?\s?(\d+)\s?)?([가-힣]*)(군단|사단|여단|연대|대대|중대|소대|분대)\s*(\((?:-\d*|\+\d*|-|\+)\))?/;
function unitSym(line, side) {
  // 줄의 마지막 부대 (「사단 전차 1중대(-1)」 → 1중대 · 「정보중대 지상정찰소대」 → 지상정찰소대)
  const re = new RegExp(UNIT_RE.source, 'g');
  let m = null, x;
  while ((x = re.exec(line))) m = x;
  if (!m) return null;
  const ech = ECH_WORD.find(([w]) => w === m[4])?.[1];
  const branch = (BR_WORD.find(([re]) => re.test(m[3] + ' ' + (m[1] || '') + ' ' + line.replace(UNIT_RE, ''))) || [null, '121100'])[1];
  const rr = m[5] ? (m[5].includes('-') ? '-' : '+') : '';
  return { side, echelon: ech, branch, designation: m[2] || '', reinforced_reduced: rr, higher_formation: (m[1] || '').replace(/\s/g, '') };
}
const lineText = (c) => (c || []).map((x) => (x.type === 'text' ? x.text : x.type === 'hardBreak' ? '\n' : x.content ? lineText(x.content) : '')).join('');
function OrgCell({ c, side }) {
  const paras = (c || []).flatMap((p) => (p.type === 'paragraph' ? [p.content || []] : [[p]]));
  return paras.map((p, k) => {
    if (p.some((x) => x.type === 'osym')) return <div key={k}><Inline c={p} /></div>;
    const lines = lineText(p).split('\n');
    return <div key={k}>{lines.map((ln, j) => { const a = unitSym(ln, side); return <div key={j} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>{a && <OSym a={a} />}<span>{ln}</span></div>; })}</div>;
  });
}
function Table({ t }) {
  const org = /전투\s*편성/.test(String(t.attrs?.title || ''));
  const side = /적/.test(String(t.attrs?.title || '')) ? 'red' : 'blue';
  return (
    <div style={{ overflowX: 'auto' }}>
      {t.attrs?.title && <div style={{ fontSize: 13, fontWeight: 700, margin: '4px 0' }}>{t.attrs.title}</div>}
      <table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: '100%' }}>
        <tbody>
          {(t.content || []).map((r, i) => (
            <tr key={i}>
              {(r.content || []).map((c, k) => {
                const a = c.attrs || {};
                return <td key={k} colSpan={a.colspan || 1} rowSpan={a.rowspan || 1} style={{ border: `1px solid ${C.input}`, padding: '4px 8px', textAlign: a.align || 'left', verticalAlign: a.valign || 'top', lineHeight: 1.5 }}>{org && i > 0 && k > 0 ? <OrgCell c={c.content} side={side} /> : <Inline c={c.content} />}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Annexes({ doc, bundle, images }) {
  const [zoom, setZoom] = useState(null);
  const shown = new Set((bundle.drawing?.layers || []).map((l) => l.id));
  const counters = [];
  let annex = -1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {zoom && <ImageZoom src={zoom.src} title={zoom.title} onClose={() => setZoom(null)} />}
      {(doc?.content || []).map((b, k) => {
        if (b.type === 'table') return <Table key={k} t={b} />;
        if (b.type === 'odrawing') {
          const id = 'sheet_' + b.attrs.sheetId;
          const ov = hqOverlays(bundle, [id]);
          const pic = images?.[b.attrs.sheetId];
          return (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{b.attrs.title || '투명도'}</span>
              {pic ? <button type="button" onClick={() => setZoom({ src: pic, title: b.attrs.title })} style={{ padding: 0, border: `1px solid ${C.line}`, borderRadius: 10, overflow: 'hidden', background: '#FFFFFF', cursor: 'zoom-in' }}><img src={pic} alt={b.attrs.title || '투명도'} style={{ display: 'block', width: '100%', maxHeight: 420, objectFit: 'contain' }} /></button>
                : bundle.sheetImages?.[b.attrs.sheetId] ? <span style={{ fontSize: 13, color: C.sub }}>그림 불러오는 중…</span>
                : shown.has(id) && ov.length ? <div style={{ height: 300, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}><GeoMap overlays={ov} height={300} static label={b.attrs.title} /></div>
                : <span style={{ fontSize: 13, color: C.sub }}>{shown.has(id) ? '그린 내용 없음' : '비공개 투명도'}</span>}
            </div>
          );
        }
        if (b.type !== 'opara') return null;
        const a = b.attrs || {};
        const d = a.indent || 0;
        if (!a.body) {
          // 부록 / 부록 안의 항목 제목
          if (d === 0) { annex += 1; counters.length = 0; return <h3 key={k} id={'od-' + (a.pid || 'anx' + annex)} style={{ margin: '18px 0 4px', fontSize: 17, borderBottom: `2px solid ${C.ink}`, paddingBottom: 4 }}>부록 「{KO[annex] || annex + 1}」 <Inline c={b.content} /></h3>; }
          counters.length = 0;
          return <h4 key={k} style={{ margin: '10px 0 2px', fontSize: 15 }}><Inline c={b.content} /></h4>;
        }
        counters.length = d + 1;
        counters[d] = (counters[d] ?? -1) + 1;
        return (
          <div key={k} style={{ display: 'flex', gap: 8, paddingLeft: d * 18, fontSize: 15, lineHeight: 1.7 }}>
            <span style={{ flex: 'none', minWidth: 26, fontWeight: d === 0 ? 700 : 400 }}>{mark(d, counters[d])}</span>
            <span style={{ fontWeight: d === 0 ? 700 : 400, whiteSpace: 'pre-wrap' }}><Inline c={b.content} /></span>
          </div>
        );
      })}
    </div>
  );
}

// a 별지 그림 full screen (pinch / wheel zoom is the browser's own on the image) · 닫기
export function ImageZoom({ src, title, onClose }) {
  return (
    <div role="dialog" aria-label={title || '그림'} style={{ position: 'fixed', inset: 0, zIndex: 80, background: '#191F28', display: 'flex', flexDirection: 'column' }}>
      <header style={{ height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 20px', display: 'flex', alignItems: 'center', gap: 10, color: '#E5E8EB' }}>
        <span style={{ flex: 1, fontSize: 18, fontWeight: 700 }}>{title || '그림'}</span>
        <button onClick={onClose} aria-label="닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #4E5968', background: 'transparent', color: '#E5E8EB', fontSize: 14, cursor: 'pointer' }}>✕ 닫기</button>
      </header>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', touchAction: 'pan-x pan-y pinch-zoom' }}>
        <img src={src} alt={title || '그림'} style={{ maxWidth: 'none', width: '100%', height: 'auto', background: '#FFFFFF' }} />
      </div>
    </div>
  );
}

const TABS = ['기본문', '부록', '투명도'];
// 목차 (inline 레일): the 항 of the 기본문, then each 부록 — click = scroll to that heading (the 작전명령 편집기's 목차 레일)
function tocOf(o) {
  const out = (o.nodes || []).map((n, i) => ({ id: 'od-' + n.id, label: `${i + 1}. ${n.title || n.body || ''}`, num: String(i + 1) }));
  let annex = -1;
  for (const b of o.annexDocRich?.content || []) {
    const a = b.attrs || {};
    if (b.type !== 'opara' || a.body || (a.indent || 0) !== 0) continue;
    annex += 1;
    const t = (b.content || []).map((x) => x.text || '').join('');
    out.push({ id: 'od-' + (a.pid || 'anx' + annex), annex: true, label: `부록 「${KO[annex] || annex + 1}」 ${t}`, num: KO[annex] || String(annex + 1) });
  }
  return out;
}
// taskId: the 별지 그림 come from GET /tasks/:id/hq/img/:sheet
// inline: 반 가르기의 문제지 반쪽 안에 (팝업이 답안지를 가리면 안 된다 — 교관 2026-10-28) — 제 자리를 채우고, 탭 대신 기본문 → 부록 연속 문서 + 왼쪽 목차 레일
//   (2026-10-28 「목차 있잖아」 · 「태블릿이야」 — 펼침 메뉴 아님 — 투명도 탭 없음: 문제지의 작전지역 지도 · 적 상황 탭이 지도를 맡는다)
//   extras [{ key, num, label, render }]: 목차 레일 끝에 이어 붙는 문제지의 다른 면 (작전지역 지도 · 적 상황 · 핵심 항목) — 고르면 본문 자리에
//   (교관 2026-10-29 「좌측 상단 탭 줄이 필요하냐」 — 탭 줄 없이 명령서의 목차 레일 하나로) · onFold: 머리줄의 「접기」
export default function OrderDoc({ bundle, title, onClose, taskId, inline = false, extras = [], onFold, view: viewProp, onView, heading = null }) {
  const head = bundle?.header && Object.values(bundle.header).some((x) => String(x || '').trim()) ? bundle.header : heading;
  const images = useHqImages(taskId, taskId ? bundle : null);
  const [tab, setTab] = useState('기본문');
  const [viewState, setViewState] = useState(null);
  const view = viewProp !== undefined ? viewProp : viewState;
  const setView = (k) => { setViewState(k); onView?.(k); };
  const o = bundle.manual_opord || {};
  const ov = hqOverlays(bundle);
  useEffect(() => { if (inline) return undefined; const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose, inline]);
  // 목차 띠 (태블릿 — 펼침 메뉴 대신 늘 보이는 왼쪽 띠, 번호만 — 본문 폭을 살린다 2026-10-28): 항 1~5 · 부록 가~마, 누르면 그 제목으로
  // 스크롤, 스크롤에 따라 지금 읽는 항이 강조되고 그 이름이 제목 줄에 나온다
  const bodyRef = useRef(null);
  const [active, setActive] = useState(null);
  const entries = inline ? tocOf(o) : [];
  useEffect(() => {
    const el = bodyRef.current;
    if (!inline || !el) return undefined;
    const spy = () => {
      const top = el.getBoundingClientRect().top + 8;
      let cur = entries[0]?.id || null;
      for (const e of entries) { const h = el.querySelector('#' + e.id); if (h && h.getBoundingClientRect().top <= top) cur = e.id; }
      setActive(cur);
    };
    spy();
    el.addEventListener('scroll', spy, { passive: true });
    return () => el.removeEventListener('scroll', spy);
  }, [inline, entries.length]);
  if (inline) {
    const go = (id) => { setView(null); setTimeout(() => bodyRef.current?.querySelector('#' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), view ? 50 : 0); };
    const item = (e) => {
      const on = !view && active === e.id;
      return (
        <button key={e.id} type="button" onClick={() => go(e.id)} aria-current={on ? 'true' : undefined} title={e.label} aria-label={e.label}
          style={{ width: 40, height: 40, flex: 'none', padding: 0, border: `1.5px solid ${on ? '#3182F6' : 'transparent'}`, borderRadius: 10, background: on ? '#E8F3FF' : 'transparent', color: on ? '#027648' : e.annex ? C.sub : C.ink, fontSize: e.annex ? 13 : 14, fontWeight: on ? 700 : 600, fontFamily: e.annex ? 'inherit' : "'IBM Plex Mono', monospace", cursor: 'pointer' }}>
          {e.num}
        </button>
      );
    };
    // 문제지의 다른 면 (지도 · 적 · 핵심): 레일 끝, 글자 단추
    const xitem = (x) => {
      const on = view === x.key;
      return (
        <button key={x.key} type="button" onClick={() => setView(on ? null : x.key)} aria-pressed={on} title={x.label} aria-label={x.label}
          style={{ width: 40, height: 40, flex: 'none', padding: 0, border: `1.5px solid ${on ? '#191F28' : C.line}`, borderRadius: 10, background: on ? '#191F28' : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', lineHeight: 1.1 }}>
          {x.num}
        </button>
      );
    };
    const cur = entries.find((e) => e.id === active);
    const xcur = extras.find((x) => x.key === view);
    const hbtn = { height: 34, padding: '0 10px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' };
    return (
      <div role="region" aria-label="상급부대 작전명령" style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0, display: 'flex', fontFamily: font, color: C.ink }}>
        <div style={{ width: '100%', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}>
          <header style={{ borderBottom: '1px solid #E5E8EB', height: 44, flex: 'none', background: '#FFFFFF', color: '#191F28', display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px' }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b style={{ color: '#1B64DA' }}>{xcur ? xcur.label : cur ? cur.label : ''}</b>{xcur || cur ? ' · ' : ''}<span style={{ color: '#B0B8C1' }}>{title || '작전명령'}</span></span>
            {onClose && <button type="button" onClick={onClose} style={hbtn}>핵심 항목</button>}
            {onFold && <button type="button" className="pp-fold" onClick={onFold} title="문제지 접기 — 답안지를 넓게" style={hbtn}>접기 ▴</button>}
          </header>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <nav aria-label="목차" style={{ flex: 'none', width: 44, minHeight: 0, overflowY: 'auto', padding: 2, borderRight: `1px solid ${C.line}`, background: '#F9FAFB', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              {entries.map((e, i) => <Fragment key={e.id}>{e.annex && !entries[i - 1]?.annex && <span aria-hidden style={{ width: 24, borderTop: `1px solid ${C.line}`, margin: '4px 0' }} />}{item(e)}</Fragment>)}
              {extras.length > 0 && <span aria-hidden style={{ width: 24, borderTop: `1px solid ${C.line}`, margin: '4px 0' }} />}
              {extras.map(xitem)}
            </nav>
            {xcur ? (
              <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: 8, overflowY: 'auto' }}>{xcur.render()}</div>
            ) : (
              <div ref={bodyRef} style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', padding: '12px 12px 40px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><HeadingBlock h={head} />{(o.nodes || []).map((n, i) => <Node key={n.id || i} n={n} d={0} i={i} />)}</div>
                {o.annexDocRich && <Annexes doc={o.annexDocRich} bundle={bundle} images={images} />}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div role={inline ? 'region' : 'dialog'} aria-label="상급부대 작전명령" style={inline ? { position: 'relative', width: '100%', height: '100%', minHeight: 0, display: 'flex', fontFamily: font, color: C.ink } : { position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(25,31,40,0.5)', display: 'flex', justifyContent: 'center', fontFamily: font, color: C.ink }}>
      <div style={{ width: inline ? '100%' : 'min(960px, 100%)', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', borderRadius: inline ? 10 : 0, overflow: 'hidden' }}>
        <header style={{ borderBottom: '1px solid #E5E8EB', height: inline ? 40 : 64, flex: 'none', background: '#FFFFFF', color: '#191F28', display: 'flex', alignItems: 'center', gap: 8, padding: inline ? '0 10px' : '0 16px' }}>
          <div style={{ flex: 1, minWidth: 0, display: inline ? 'none' : 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 12, color: '#6B7684' }}>상급부대 계획 · 명령{bundle.exported_at ? ` · ${bundle.exported_at.slice(0, 10)}` : ''}</span>
            <span style={{ fontSize: 18, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title || '작전명령'}</span>
          </div>
          {TABS.map((t) => <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: `1px solid ${tab === t ? '#E8F3FF' : '#D1D6DB'}`, background: tab === t ? '#E8F3FF' : 'transparent', color: tab === t ? '#1B64DA' : '#191F28', fontSize: 14, fontWeight: tab === t ? 700 : 500, cursor: 'pointer' }}>{t}{t === '투명도' ? ` ${ov.length}` : ''}</button>)}
          {inline && <span style={{ flex: 1 }} />}
          <button onClick={onClose} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, cursor: 'pointer' }}>닫기</button>
        </header>
        {tab === '투명도' ? (
          <div style={{ flex: 1, minHeight: 0 }}>
            {ov.length ? <GeoEditorMap overlays={ov} height="100%" chip="상급부대 투명도 · 보기 전용" docKey="hq" label="상급부대 투명도" /> : <p style={{ padding: 24, color: C.sub }}>투명도 없음</p>}
          </div>
        ) : (
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '20px 28px 40px' }}>
            {tab === '기본문'
              ? <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><HeadingBlock h={head} />{(o.nodes || []).map((n, i) => <Node key={n.id || i} n={n} d={0} i={i} />)}</div>
              : o.annexDocRich ? <Annexes doc={o.annexDocRich} bundle={bundle} images={images} /> : <p style={{ color: C.sub }}>부록 없음</p>}
          </div>
        )}
      </div>
    </div>
  );
}
