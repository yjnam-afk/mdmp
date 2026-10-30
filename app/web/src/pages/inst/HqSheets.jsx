// 문제지 › 작전지역 편집 · 적 상황 편집: the planning tool's geo editor on some of the task's 상급부대 sheets (only — 작전지역 ·
// 관심지역 (ipb_ao) or the 적 sheets; the order's own 투명도 are edited in its 부록 도면), full screen with 닫기 — autosave (1.2 s after an edit, and on 닫기) → PUT /tasks/:id/hq (the order text, if any, is kept; a task without one gets a
// bundle with the drawing only; keep: order — the order text edited meanwhile stays). New sheets with something drawn start out shown to students (server rule).
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';
import { C, font } from '../ui.jsx';
import { boundsArea } from '../../map/geo.jsx';

const GeoEditor = lazy(() => import('@geo/GeoEditor'));
const DEFAULT_AREA = { center: [128.2, 37.9], zoom: 11.2 };
// a first drawing starts with the higher HQ's IPB products as sheets: 작전지역 · 관심지역 and 지형분석 → 학생 「작전지역 지도」,
// 적 상황 (name 적… → enemySheets) → 「적 상황 · 정보」
const IPB_SHEETS = [
  { id: 'ipb_ao', name: '작전지역 · 관심지역', visible: true, opacity: 1 },
  { id: 'ipb_terrain', name: '지형분석 (접근로 · 주요지형)', visible: true, opacity: 1 },
  { id: 'ipb_enemy', name: '적 상황 (적 작전예상도)', visible: true, opacity: 1 }
];

export default function HqSheets({ task, onTask, onClose, only, title = '투명도 편집' }) {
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
  const change = (v, dirty) => { if (!dirty) return; pend.current = v; setState('saving'); clearTimeout(timer.current); timer.current = setTimeout(flush, 1200); };
  const flush = async () => { clearTimeout(timer.current); const v = pend.current; pend.current = null; if (v) await save(v); };
  const close = async () => { await flush(); onClose(); };
  const all = bundle?.drawing;
  const d = only && all ? { shapes: (all.shapes || []).filter((x) => only.includes(x.layer)), layers: only.map((id) => ({ ...((all.layers || []).find((l) => l.id === id) || IPB_SHEETS.find((l) => l.id === id) || { id, name: id, opacity: 1 }), visible: true })) } : all; // 편집할 시트는 늘 보이게 (저장된 숨김 상태로 열려 빈 지도처럼 보였다)
  const area = d?.shapes?.length ? boundsArea([d.shapes]) || DEFAULT_AREA : DEFAULT_AREA;
  return (
    <div role="dialog" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 60, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 20px', display: 'flex', alignItems: 'center', gap: 10, background: C.dark, color: '#E6EAE2' }}>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 12, color: '#A9B3A9' }}>문제지 · 학생 1단계 「작전지역 지도」「적 상황 · 정보」</span>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{title}</span>
        </span>
        <span role="status" style={{ fontSize: 12, color: err ? '#F2B8B5' : '#A9B3A9' }}>{err || (state === 'saving' ? '저장 중…' : state === 'saved' ? '자동 저장됨' : '')}</span>
        <button onClick={close} aria-label="닫기" style={{ height: 44, padding: '0 14px', borderRadius: 8, border: '1px solid #5A685F', background: 'transparent', color: '#E6EAE2', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
        </button>
      </header>
      <div style={{ flex: 1, minHeight: 0 }}>
        {bundle === undefined ? <span style={{ display: 'block', padding: 20, color: C.sub }}>불러오는 중…</span> : (
          <Suspense fallback={<span style={{ display: 'block', padding: 20, color: C.sub }}>편집기 여는 중…</span>}>
            <GeoEditor docKey={'hqsheets' + task.id} memoryKey={'hq' + task.id} value={d?.layers?.length ? { shapes: d.shapes, layers: d.layers, name: '투명도' } : { shapes: [], layers: IPB_SHEETS, name: '투명도' }}
              area={area} height="100%" hideSave onSave={save} onChange={change} style={{ height: '100%' }} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
