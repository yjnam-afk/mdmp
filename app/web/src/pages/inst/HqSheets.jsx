// 문제지 › 작전지역 편집 · 적 상황 편집: the planning tool's geo editor on some of the task's 상급부대 sheets (only — 작전지역 ·
// 관심지역 (ipb_ao) or the 적 sheets; the order's own 투명도 are edited in its 부록 도면), full screen with 닫기 — autosave (1.2 s after an edit, and on 닫기) → PUT /tasks/:id/hq (the order text, if any, is kept; a task without one gets a
// images = 지도에 맞춘 별지 그림 (적 상황판 등 — 도식이 크게 편집에서 안 보였다, 사용자 2026-11-12) · bundle with the drawing only; keep: order — the order text edited meanwhile stays). New sheets with something drawn start out shown to students (server rule).
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';
import { C, font, FrameTitle, Loading } from '../ui.jsx';
import { boundsArea, aoReference } from '../../map/geo.jsx';
import { sidcOf, Sym } from '../EnemyEval.jsx';

const GeoEditor = lazy(() => import('@geo/GeoEditor'));
const DEFAULT_AREA = { center: [128.2, 37.9], zoom: 11.2 };
// a first drawing starts with the higher HQ's IPB products as sheets: 작전지역 · 관심지역 and 지형분석 → 학생 「작전지역 지도」,
// 적 상황 (name 적… → enemySheets) → 「적 상황 · 정보」
const IPB_SHEETS = [
  { id: 'ipb_ao', name: '작전지역 · 관심지역', visible: true, opacity: 1 },
  { id: 'ipb_terrain', name: '지형분석 (접근로 · 주요지형)', visible: true, opacity: 1 },
  { id: 'ipb_enemy', name: '적 상황 (적 작전예상도)', visible: true, opacity: 1 }
];

// 적 편제 판 (적 상황 편집 — 학생 방책도의 편제 판처럼, 교관 2026-10-30 ㅇㅇ): brief.enemyOob 나무 (depth) · 「배치」 → 지도를 누르면 그 자리에 적 부호
//   (편제 줄 id = 'eoob-<순번>' 을 도형 oobId 로 · 놓인 부대는 「재배치」 · 줄을 누르면 지도가 그 부대로)
function EnemyOobPanel({ oob, placed, pick, onArm, onLocate, ro }) {
  const btn = { height: 40, padding: '0 10px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', flex: 'none', cursor: 'pointer' };
  const n = oob.filter((_, i) => placed['eoob-' + i]).length;
  return (
    <div role="region" aria-label="적 편제 배치" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, boxSizing: 'border-box', background: '#FFFFFF', color: C.ink, fontFamily: font }}>
      <div style={{ flex: 'none', padding: '8px 10px', borderBottom: `1px solid ${C.line}`, fontSize: 12, color: C.sub }}><b style={{ fontSize: 13, color: C.ink }}>적 편제</b> · 배치 {n}/{oob.length}</div>
      <div role="list" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '4px 4px 16px' }}>
        {oob.map((u, i) => {
          const id = 'eoob-' + i, k = placed[id] || 0, armed = pick && pick.id === id;
          return (
            <div key={id} role="listitem" onClick={() => { if (k) onLocate(id); }} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 48, padding: `2px 6px 2px ${6 + (u.depth || 0) * 14}px`, borderRadius: 8, background: armed ? '#FFEEEE' : 'transparent', cursor: k ? 'pointer' : 'default' }}>
              <Sym sidc={sidcOf(u)} size={28} dashed={u.source === 'doctrine'} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: k ? C.ink : C.sub }}>{u.unit || '(부대명)'}</span>
                <span style={{ fontSize: 12, color: C.sub }}>{u.echelon || ''}{u.n ? ` · ${u.n}` : ''}{k > 1 ? ` · 배치 ${k}` : ''}</span>
              </span>
              {!ro && <button type="button" aria-pressed={!!armed} onClick={(e) => { e.stopPropagation(); onArm(armed ? null : { id, sidc: sidcOf(u), name: u.unit || '' }, k > 0); }}
                style={{ ...btn, background: armed ? '#BC1B2A' : k ? '#FFFFFF' : '#FFEEEE', color: armed ? '#FFFFFF' : k ? C.sub : '#8A1420', border: `1px solid ${armed ? '#BC1B2A' : k ? C.input : '#FEAFB4'}` }}>{armed ? '취소' : k ? '재배치' : '+ 배치'}</button>}
            </div>
          );
        })}
        {!oob.length && <div style={{ padding: 12, fontSize: 12, color: C.sub }}>적 편제 없음</div>}
      </div>
    </div>
  );
}

export default function HqSheets({ task, onTask, onClose, only, title = '투명도 편집', oob = null, images = [] }) {
  const handle = useRef(null);
  const mapRef = useRef(null);
  const [pick, setPick] = useState(null);
  const [placed, setPlaced] = useState({});
  const countPlaced = (shapes) => { const m = {}; for (const x of shapes || []) if (x && x.type === 'unit' && x.oobId) m[x.oobId] = (m[x.oobId] || 0) + 1; setPlaced(m); };
  // 「배치」 → 지도를 한 번 누르면 그 자리에
  useEffect(() => {
    const map = mapRef.current; if (!pick || !map) return;
    const cv = map.getCanvas?.(); if (cv) cv.style.cursor = 'crosshair';
    const on = (e) => { const o = e.originalEvent; if (o && handle.current?.placeUnitAt(o.clientX, o.clientY, pick)) setPick(null); };
    map.once('click', on);
    return () => { map.off('click', on); if (cv) cv.style.cursor = ''; };
  }, [pick]);
  const arm = (p, again) => { if (p && again) handle.current?.removeOob(p.id); setPick(p); };
  const [bundle, setBundle] = useState(undefined);
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  const latest = useRef(null);
  const pend = useRef(null);
  const timer = useRef(0);
  useEffect(() => {
    if (!task.hq) { setBundle(null); return; }
    api.get(`/tasks/${task.id}/hq`).then((r) => setBundle(r.bundle)).catch((e) => setErr(e.message));
  }, []);
  const save = async (v) => {
    const base = latest.current || bundle || { format: 'oplan-bundle/1', kind: 'higher', manual_opord: { nodes: [] } };
    // only: the edited sheets replace theirs, every other sheet stays as it is
    const keepS = only ? (base.drawing?.shapes || []).filter((x) => !only.includes(x.layer)) : [];
    const keepL = only ? (base.drawing?.layers || []).filter((l) => !only.includes(l.id)) : [];
    const b = { ...base, drawing: { ...(base.drawing || {}), overlay_id: base.drawing?.overlay_id || 'hq', shapes: [...keepS, ...v.shapes], layers: [...keepL, ...v.layers] } };
    latest.current = b;
    setState('saving'); setErr('');
    try { onTask(await api.put(`/tasks/${task.id}/hq`, { bundle: b, name: task.hq?.name || '직접 작성 · 투명도', keep: 'order' })); setState('saved'); }
    catch (e) { setState(''); setErr(e.message); }
  };
  const change = (v, dirty) => { if (oob) countPlaced(v?.shapes); if (!dirty) return; pend.current = v; setState('saving'); clearTimeout(timer.current); timer.current = setTimeout(flush, 1200); };
  const flush = async () => { clearTimeout(timer.current); const v = pend.current; pend.current = null; if (v) await save(v); };
  const close = async () => { await flush(); onClose(); };
  const all = bundle?.drawing;
  const d = only && all ? { shapes: (all.shapes || []).filter((x) => only.includes(x.layer)), layers: only.map((id) => ({ ...((all.layers || []).find((l) => l.id === id) || IPB_SHEETS.find((l) => l.id === id) || { id, name: id, opacity: 1 }), visible: true })) } : all; // 편집할 시트는 늘 보이게 (저장된 숨김 상태로 열려 빈 지도처럼 보였다)
  const area = d?.shapes?.length ? boundsArea([d.shapes]) || DEFAULT_AREA : DEFAULT_AREA;
  return (
    <div role="dialog" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 60, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', color: '#191F28' }}>
        {/* 제목 한 줄 · 어디에 보이는지는 오른쪽 회색 (사용자 2026-11-12 「탑바 … 일관성있게」) */}
        <FrameTitle title={title} sub="문제지 · 학생 1단계 「작전지역 지도」「적 상황 · 정보」" />
        <span role="status" style={{ fontSize: 12, color: err ? '#D22030' : '#6B7684' }}>{err || (state === 'saving' ? '저장 중…' : state === 'saved' ? '자동 저장됨' : '')}</span>
        <button onClick={close} aria-label="닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
        </button>
      </header>
      <div style={{ flex: 1, minHeight: 0 }}>
        {bundle === undefined ? <Loading /> : (
          <Suspense fallback={<span style={{ display: 'block', padding: 20, color: C.sub }}>편집기 여는 중…</span>}>
            <GeoEditor images={images} docKey={'hqsheets' + task.id} memoryKey={'hq' + task.id} value={d?.layers?.length ? { shapes: d.shapes, layers: d.layers, name: '투명도' } : { shapes: [], layers: IPB_SHEETS, name: '투명도' }}
              area={area} height="100%" hideSave onSave={save} onChange={change} style={{ height: '100%' }} defaultUnitSide="red"
              reference={only && bundle ? [aoReference(bundle, only)].filter(Boolean) : undefined} /* 별지 몇 장만 고칠 때도 작전지역 · 지경선 (참고 — 저장 안 됨) */
              handleRef={handle} onMap={(m) => { mapRef.current = m; }}
              orbatPanel={oob ? <EnemyOobPanel oob={oob} placed={placed} pick={pick} onArm={arm} onLocate={(id) => handle.current?.locateOob(id)} ro={false} /> : undefined} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
