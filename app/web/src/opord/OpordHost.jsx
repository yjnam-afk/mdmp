// 작전명령서 작성 — the planning tool's editor (aetem OpordManualEditor / OpordDocEditor, TipTap) in a full-screen sheet.
//   <OpordHost title kind="higher"|"own" bundle onSave(bundle) readOnly onClose inline embed />
//   · inline: in the page (under the 직접 작성 button), 크게 보기 switches to the full-screen sheet and back
//   · embed: fills its box (과제 출제 › 문제지 tab) — no header: the folded 표제 row carries 저장 상태 · headingExtra · 크게 보기
//     (full screen, with a header and 작게 보기); light
//   · the document is an oplan-bundle/1: manual_opord (1. 상황 … 5. 지휘 및 통신 + 부록, tables, unit symbols) + drawing
//     (one shared overlay; every 부록 도면 sheet is a layer of it — opened in the editor's 도면 window)
//   · 표제 (명령 번호 · 발령 부대 · 발령 위치 · 일시 · 작전명 · 참조 지도) above the body — bundle.header
//   · 자동 저장: every change goes to onSave a moment later (the drawing when its window closes or saves)
//   · 가져오기 (oplan-bundle JSON) · 내려받기 (JSON) · 밝게 / 어둡게 · 닫기
// Lazy-load it (TipTap + the map editor).
import { ask } from '../pages/Dialog.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BigButton, BigClose } from '../pages/ui.jsx';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OpordManualEditor, { defaultManual, normalizeManual, oplanOverlayId } from './OpordManualEditor';
import { buildOplanBundle, parseOplanBundle } from './oplanBundle';
import { createOverlayEditorStore } from '@geo/store/overlayEditor';
import { renderGeoMapImage } from '@geo/GeoMapView';
import { buildRefDoc, stripRefs } from '@geo/lib/overlay/refLayers';
import { aoReference } from '../map/geo.jsx';

const AUTOSAVE_MS = 1200;
// 표제 of an order (the lines above 1. 상황): kept in the bundle as header (the planning tool's bundle has none)
const HEADING = [
  ['issuing_unit', '발령 부대', '예: 제1보병여단'], ['order_number', '명령 번호', '예: 작전계획 제1호'],
  ['location', '발령 위치', '예: 한국, 강원, 평창군 (DG5065)'], ['dtg', '발령 일시', '예: 2026.12.1.(화) 10:00'],
  ['operation_name', '작전명', '예: 격멸1호'], ['classification', '비밀 등급', '예: 비밀'],
  ['oral_change', '구두 명령 변경', '예: 구두 명령 변경 없음'],
  ['map_ref', '참조 지도', '예: MGRS 1:100,000 축척 지도 52S DG 32404 68498 …'],
  ['references', '관련근거', '예: 제1보병여단 작전명령 제1호']
];
const WIDE = new Set(['map_ref', 'references']); // 긴 글 칸은 한 줄 전체
// 학생 7단계 · 모범답안 (kind 'own') 의 발령 부대는 자기 부대 — 상급부대 예시 (제1보병여단) 가 그대로 보였다 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 … 그거에 따라 바뀌는 게 있어야」).
//   관련근거는 상급부대 명령이라 그대로. 과제 (작전 부대) 를 모르는 곳이라 제대까지는 맞추지 않는다
const OWN_PH = { issuing_unit: '예: 제1대대' };
const withHeader = (b, h) => {
  const clean = Object.fromEntries(Object.entries(h || {}).filter(([, v]) => typeof v === 'string' && v.trim()));
  return Object.keys(clean).length ? { ...b, header: clean } : b;
};
// folded: one line (발령 부대 명령 번호 · 참조 지도) and 표제 고치기 — the body comes first on a short (가로) screen;
// extra (the host's controls: 저장 상태 · 우리 부대 · 크게 보기) sits at the end of that line
function Heading({ value, onChange, readOnly, light, folded: fold0 = false, extra, onFold, own = false }) {
  const fg = light ? '#1A211D' : '#f1f5f9', sub = light ? '#59625C' : '#9a9aa0', line = light ? '#C2C9BF' : '#3d3f45', bg = light ? '#FFFFFF' : '#171a21';
  // 처음엔 펼침 — 접힌 한 줄로는 표제가 안 보였다 (교관 2026-10-30). 다만 이미 거의 다 쓴 표제 (넷 중 셋 이상) 는 접어서 연다 —
  //   펼친 표제가 7단계 화면 대부분을 차지해 명령 본문이 한 줄 남짓만 보였다 (화면 검수 2026-11-18)
  // 끼워 넣은 편집기 (학생 7단계 · 모범답안 · 교관 문제지) 는 접어서 연다 (사용자 2026-12-03 「상단 영역이 너무 높아 콘텐츠가 좁다」 — 9칸을 펼치면 태블릿 한 화면을 다 차지해
  //   본문이 첫 화면에 안 보였다). 접힌 한 줄에 발령 부대 · 명령 번호 · 작전명 · 일시 · 참조 지도 · 빈 칸 수를 보인다 (10-30 「접힌 한 줄로는 표제가 안 보였다」)
  const [folded, setFolded0] = useState(() => fold0);
  const setFolded = (v) => { setFolded0(v); onFold?.(v); };
  const empty = HEADING.filter(([k]) => !String(value?.[k] || '').trim()).length;
  if (folded) {
    const sum = [[value.issuing_unit, value.order_number].filter(Boolean).join(' '), value.operation_name, value.dtg, value.map_ref].filter(Boolean).join(' · ');
    return (
      <section aria-label="표제" style={{ marginBottom: 12, padding: '8px 14px', borderRadius: 10, border: `1px solid ${line}`, background: bg, color: fg, display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, flex: 'none' }}>표제</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: sum ? fg : sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sum || '명령 번호 · 참조 지도 없음'}</span>
        {!readOnly && empty > 0 && <span style={{ flex: 'none', fontSize: 12, color: '#B45309' }}>빈 칸 {empty}</span>}
        <button type="button" onClick={() => setFolded(false)} style={{ height: 36, padding: '0 12px', borderRadius: 8, border: `1px solid ${line}`, background: 'transparent', color: fg, fontSize: 13, cursor: 'pointer', flex: 'none' }}>{readOnly ? '표제 보기' : '표제 고치기'}</button>
        {extra}
      </section>
    );
  }
  return (
    <section aria-label="표제" style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: `1px solid ${line}`, background: bg, color: fg, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 12px' }}>
      <span style={{ gridColumn: '1 / -1', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center' }}><span style={{ flex: 1 }}>표제</span>{fold0 && <button type="button" onClick={() => setFolded(true)} style={{ height: 32, padding: '0 10px', borderRadius: 8, border: `1px solid ${line}`, background: 'transparent', color: fg, fontSize: 12, cursor: 'pointer' }}>접기</button>}</span>
      {HEADING.map(([k, label, ph]) => (
        <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: sub, gridColumn: WIDE.has(k) ? '1 / -1' : undefined }}>{label}
          <input value={value[k] || ''} placeholder={(own && OWN_PH[k]) || ph} readOnly={readOnly} onChange={(e) => onChange({ ...value, [k]: e.target.value })}
            style={{ height: 38, boxSizing: 'border-box', padding: '0 10px', borderRadius: 6, border: `1px solid ${line}`, background: 'transparent', color: fg, fontSize: 14, fontFamily: 'inherit' }} />
        </label>
      ))}
    </section>
  );
}
const THEME_KEY = 'mdmp.opord.light';
const p2 = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;

// images: { sheetId: url } — 별지 그림 from a document: shown as it is when the sheet has nothing drawn (the map never gets the
// picture laid over it — what was read from it is drawn as shapes)
export default function OpordHost({ title = '작전명령서 작성', kind = 'own', bundle, onSave, readOnly = false, onClose, inline = false, embed = false, images, headingExtra, minBody = false }) {
  const [big, setBig] = useState(!inline && !embed);
  const [headFolded, setHeadFolded] = useState(embed); // 표제가 접혀 있으면 본문 최소 높이를 풀어 한 화면에 (이중 스크롤 없이)
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }));
  const [manual, setManual] = useState(() => normalizeManual(bundle?.manual_opord || defaultManual()));
  const [drawing, setDrawing] = useState(() => bundle?.drawing || null);
  const [header, setHeader] = useState(() => bundle?.header || {});
  const [epoch, setEpoch] = useState(0);
  const [openAnnex, setOpenAnnex] = useState(null);
  const [light, setLight] = useState(() => { if (embed) return true; try { return localStorage.getItem(THEME_KEY) === '1'; } catch { return false; } });
  const [status, setStatus] = useState({ t: 'idle' }); // idle | pending | saving | saved(at) | error(msg)
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const timer = useRef(0);
  const latest = useRef({ manual, drawing, header });
  latest.current = { manual, drawing, header };

  // the drawing window's store (new one per opening / document replace)
  const annexCanvas = useMemo(() => ({ key: `${epoch}:${openAnnex ? 1 : 0}`, store: createOverlayEditorStore() }), [epoch, !!openAnnex]);
  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;
  // MDMP: IPB 레이어 (작전지역 · 관심지역 · 책임지역 구역 — ipb_…)는 투명도가 아니다: 도면 편집기에는 보이지 않고, 저장할 때 그대로 되돌려 둔다
  const isIpb = (id) => /^ipb_/.test(String(id || ''));
  const drawingPersistence = useMemo(() => ({
    async load() {
      const d = drawingRef.current;
      // 작전지역 · 관심지역 (ipb_ao) 은 잠긴 참고 층 (ref~) 으로 — 보이기만 · 고칠 수 없고 저장되지 않는다 (사용자 2026-11-19 「편집기내 투명도들이.. 상급부대 작전지역 표시가 왜 없지?」)
      const ref = buildRefDoc([{ key: 'ao', label: '작전지역 · 관심지역 (참고)', opacity: 0.7, shapes: (d?.shapes || []).filter((s) => s.layer === 'ipb_ao') }]);
      return d && (d.shapes?.length || d.layers?.length) ? { overlay_id: d.overlay_id || oplanOverlayId(kind), shapes: [...(d.shapes || []).filter((s) => !isIpb(s.layer)), ...ref.shapes], layers: [...(d.layers || []).filter((l) => !isIpb(l.id)), ...ref.layers] } : null;
    },
    async save(json0) {
      const json = stripRefs({ ...json0, shapes: json0.shapes || [], layers: json0.layers || [] }); // 참고 층은 저장하지 않는다
      const was = drawingRef.current || {};
      setDrawing({ overlay_id: json.overlay_id || oplanOverlayId(kind), shapes: [...(json.shapes || []), ...(was.shapes || []).filter((s) => isIpb(s.layer))], layers: [...(json.layers || []), ...(was.layers || []).filter((l) => isIpb(l.id))] });
      return { updated_at: new Date().toISOString() };
    }
  }), [kind]);

  // 도면 block pictures: each sheet's shapes rendered on the map (redrawn when the drawing changes) · blank: the area of the
  // order's sheets with nothing on it — the picture of a 도면 not drawn yet (새로 넣은 도면)
  const [pics, setPics] = useState({ map: {}, blank: null, rev: 0 });
  useEffect(() => {
    let dead = false;
    const t = setTimeout(async () => {
      const d = drawing;
      const map = {};
      for (const l of (d?.layers || []).filter((x) => x.id.startsWith('sheet_'))) {
        const shapes = (d.shapes || []).filter((s) => s.layer === l.id);
        if (!shapes.length) continue;
        // 별지 그림 = 그 별지 + 작전지역 · 지경선 참고 (옅게 — 별지 한 장만 봐도 어디인지)
        const ref = aoReference({ drawing: d }, [l.id]);
        try { map[l.id.slice(6)] = await renderGeoMapImage({ overlays: [...(ref ? [ref] : []), { key: l.id, shapes, layers: [{ ...l, visible: true }] }], w: 960, h: 600, grid: true }); } catch { /* no picture */ }
        if (dead) return;
      }
      // 아직 그리지 않은 도면: 명령서 도면들이 있는 지역의 빈 지도 (도형 없는 테두리로 범위만 잡는다)
      let blank = null;
      const pts = (d?.shapes || []).filter((s) => !/^ipb_/.test(String(s.layer || ''))).flatMap((s) => s.points || []).filter((p) => Array.isArray(p) && p.length >= 2);
      if (pts.length) {
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        const frame = { id: 'blank', type: 'polygon', points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], style: { stroke: 'rgba(0,0,0,0)', stroke_width: 0, fill_opacity: 0 } };
        try { blank = await renderGeoMapImage({ overlays: [{ key: 'blank', shapes: [frame] }], w: 960, h: 600, grid: true }); } catch { /* no picture */ }
      }
      if (!dead) setPics((p) => ({ map, blank, rev: p.rev + 1 }));
    }, 600);
    return () => { dead = true; clearTimeout(t); };
  }, [drawing]);

  const save = async () => {
    clearTimeout(timer.current); timer.current = 0;
    if (readOnly || !onSave) return;
    const { manual: m, drawing: d, header: h } = latest.current;
    setStatus({ t: 'saving' });
    try { await onSave(withHeader(buildOplanBundle(kind, m, d), h)); setStatus({ t: 'saved', at: new Date() }); }
    catch (e) { setStatus({ t: 'error', msg: e.message }); }
  };
  const schedule = () => { if (readOnly) return; setStatus({ t: 'pending' }); clearTimeout(timer.current); timer.current = setTimeout(save, AUTOSAVE_MS); };
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } schedule(); }, [manual, drawing, header]);
  useEffect(() => () => { if (timer.current) save(); }, []);

  // closing the 도면 window: keep what was drawn (the canvas saves through its own button; this catches the rest)
  const onOpenAnnex = (id) => {
    if (openAnnex && id !== openAnnex) {
      const st = annexCanvas.store.getState();
      if (st.hydrated) { const was = drawingRef.current || {}; const v = stripRefs({ shapes: st.shapes, layers: st.layers }); setDrawing({ overlay_id: was.overlay_id || oplanOverlayId(kind), shapes: [...v.shapes, ...(was.shapes || []).filter((s) => isIpb(s.layer))], layers: [...v.layers, ...(was.layers || []).filter((l) => isIpb(l.id))] }); }
    }
    setOpenAnnex(id);
  };

  const exportJson = () => {
    const b = withHeader(buildOplanBundle(kind, manual, drawing), header);
    const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `oplan_${kind}_${stamp(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importJson = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const b = parseOplanBundle(await f.text(), normalizeManual);
      if (!(await ask('불러온 파일로 바꿀까요?\n지금 문서가 불러온 파일 내용으로 바뀝니다.', { ok: '바꾸기' }))) return;
      setOpenAnnex(null);
      setManual(b.manual_opord);
      setDrawing(b.drawing || null);
      try { const raw = JSON.parse(await f.text()); if (raw.header) setHeader(raw.header); } catch { /* no header */ }
      setEpoch((n) => n + 1);
      setMsg(`${f.name} 불러옴`);
    } catch (x) { setMsg('불러오지 못했습니다 · ' + (x.message || x)); }
  };
  const toggleTheme = () => { const v = !light; setLight(v); try { localStorage.setItem(THEME_KEY, v ? '1' : '0'); } catch { /* storage blocked */ } };

  const st = status.t === 'saving' || status.t === 'pending' ? '저장 중…' : status.t === 'saved' ? `자동 저장됨 ${p2(status.at.getHours())}:${p2(status.at.getMinutes())}` : status.t === 'error' ? `저장 실패 · ${status.msg}` : readOnly ? '보기 전용' : '';
  const hb = { height: 40, padding: '0 12px', borderRadius: 8, border: `1px solid ${light ? '#C2C9BF' : '#3d3f45'}`, background: light ? '#FFFFFF' : 'transparent', color: light ? '#1A211D' : '#f1f5f9', fontSize: 13, cursor: 'pointer' };
  return (
    <QueryClientProvider client={qc}>
      <div className="oed-host" role={big ? 'dialog' : 'region'} aria-label={title} style={{ ...(big ? { position: 'fixed', inset: 0, zIndex: 70 } : { position: 'relative', height: embed ? '100%' : 720, borderRadius: 10, overflow: 'hidden', ...(embed ? { flex: '1 1 auto', width: '100%', minWidth: 0 } : {}) }), background: light ? '#F4F5F2' : 'var(--bg-app, #0f1218)', border: embed && !big ? '1px solid #D3D8D0' : 'none', display: 'flex', flexDirection: 'column', fontFamily: "'Pretendard', 'IBM Plex Sans KR', sans-serif" }}>
        {(!embed || big) && <header style={{ height: big ? 56 : 48, flex: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderBottom: `1px solid ${light ? '#D3D8D0' : '#2e3036'}`, color: light ? '#1A211D' : '#f1f5f9', background: light ? '#FFFFFF' : 'transparent' }}>
          <span style={{ fontSize: embed ? 15 : 17, fontWeight: 700, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
          <span style={{ fontSize: 12, color: status.t === 'error' ? '#ef4444' : '#9a9aa0' }} aria-live="polite">{msg || st}</span>
          {!embed && !readOnly && <button style={hb} onClick={() => fileRef.current?.click()} title="작전계획 파일(JSON) 가져오기">가져오기</button>}
          {!embed && <button style={hb} onClick={exportJson} title="작전계획 파일(JSON)로 내려받기">내려받기</button>}
          {!embed && <button style={hb} onClick={toggleTheme}>{light ? '어둡게' : '밝게'}</button>}
          {(inline || embed) && (big ? <BigClose onClick={() => setBig(false)} /> : <BigButton onClick={() => setBig(true)} />)}
          {!embed && <button style={{ ...hb, background: '#248aff', borderColor: '#248aff', color: '#FFFFFF', fontWeight: 700 }} onClick={async () => { if (timer.current) await save(); onClose?.(); }}>닫기</button>}
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={importJson} style={{ display: 'none' }} />
        </header>}
        {/* the editor (.oed-work: 목차 · its own scroller) fills the column; the 표제 sits at the top of the document INSIDE that scroller and scrolls away with it
            (사용자 2026-12-03 「표제가 그리 중요한 게 아닌데 표제 아래로만 스크롤된 것도 별로다」 — 전엔 위에 고정된 줄이었다) */}
        <div className="oed-col" style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12, display: 'flex', flexDirection: 'column' }}>
          {/* minBody (학생 7단계만): 본문 칸은 최소 높이를 지킨다 — 펼친 표제가 태블릿에서 칸을 다 먹어 본문이 100px 남짓으로 눌렸다; 모자라면 표제가 위로 밀려 지나간다 */}
          <div style={minBody ? { flex: '1 1 0', minHeight: 0, display: 'flex', flexDirection: 'column' } : { display: 'contents' }}>
          <OpordManualEditor key={epoch} value={manual} onChange={readOnly ? () => {} : setManual} situationId="mdmp"
            openAnnex={openAnnex} onOpenAnnex={onOpenAnnex} annexCanvas={annexCanvas} opordKind={kind} light={light}
            head={<Heading value={header} onChange={setHeader} readOnly={readOnly} light={light} folded={embed} onFold={setHeadFolded} own={kind === 'own'} extra={embed && !big ? <>
              <span style={{ fontSize: 12, color: status.t === 'error' ? '#ef4444' : '#8B948C', flex: 'none' }} aria-live="polite">{msg || st}</span>
              {headingExtra}
              <BigButton onClick={() => setBig(true)} />
            </> : null} />}
            drawingPersistence={drawingPersistence} sheetImage={(sid) => pics.map[sid] || images?.[sid] || pics.blank || undefined} sheetImageKey={pics.rev + ':' + Object.keys(images || {}).length} />
          </div>
        </div>
      </div>
    </QueryClientProvider>
  );
}
