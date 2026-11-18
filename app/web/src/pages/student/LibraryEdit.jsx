// 학생 · 도/서식 보관함의 도/서식 하나만 고치는 편집기 (사용자 2026-11-16 「보관함에서는 해당 필터에 있는 것을 편집할 땐 딱 그거만 편집하면 되는거 아냐?」)
//   /s/library/:id   — 보관함 사본 (PUT /me/library/:id)
//   /s/library/a:oid — 쓰는 중인 답안의 도/서식 (그 답안 · 방책 · 종류에 저장: POST /submissions/:sid/overlays — 고치는 동안 자동 저장 버전, 닫을 때 고정)
//   (제출한 답안의 도/서식은 보관함에서 「편집」 을 누르면 사본을 만들어 여기로 온다 — 답안은 그대로)
//   편집기는 방책 도/서식 편집기와 같은 것 (GeoEditHost — 왼쪽 그리기 도구 · 지도) · 바뀌면 잠시 뒤 저장 · 닫기 = 보관함으로
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { closeTarget } from '../../data/backstack.js';
import { TAB_NAME, LAYER_COLOR } from '../../map/layers.js';
import { boundsArea } from '../../map/geo.jsx';
import { DEFAULT_AREA } from '../../screens/maps.jsx';
import { coaLabel } from '../../screens/overlay/doc.js';
import { C, Notice, Loading } from '../ui.jsx';

const GeoEditHost = lazy(() => import('../../map/GeoEditHost.jsx'));

export default function LibraryEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const sheet = String(id).startsWith('a'); // 답안 도/서식
  const [x, setX] = useState(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [state, setState] = useState('저장됨');
  const last = useRef(null), timer = useRef(0), handle = useRef(null), first = useRef(null);
  useEffect(() => {
    const load = sheet
      ? api.get('/me/overlays').then((r) => { const o = r.find((v) => String(v.id) === String(id).slice(1)); if (!o) throw new Error('보관함에 없는 도/서식입니다'); if (!o.writable) throw new Error('제출한 답안의 도/서식은 사본으로 편집합니다'); return o; })
      : api.get('/me/library').then((r) => { const o = r.find((v) => String(v.id) === String(id)); if (!o) throw new Error('보관함에 없는 도/서식입니다'); return o; });
    load.then((o) => { setX(o); setName(o.name || ''); first.current = o; }).catch((e) => setErr(e.message));
  }, [id]);
  const save = async (final = false) => {
    clearTimeout(timer.current);
    const v = last.current;
    if (!v && name === (x?.name || '') && !(final && sheet && x?.auto)) return;
    setState('저장 중');
    try {
      const shapes = v ? v.shapes : x.shapes, layers = v ? v.layers : x.layers;
      const r = sheet
        ? await api.post(`/submissions/${x.submissionId}/overlays`, { layer: x.layer, coa: x.coa, name, format: 'geo', shapes, layers, auto: !final })
        : await api.put(`/me/library/${id}`, { name, shapes, layers });
      last.current = null; setX({ ...x, ...r, submissionId: x.submissionId, taskCode: x.taskCode, writable: x.writable }); setState('저장됨');
    } catch (e) { setState('저장 못 함'); setErr(e.message); }
  };
  const later = () => { setState('저장 대기'); clearTimeout(timer.current); timer.current = setTimeout(() => save(false), 1200); };
  const close = async () => { await save(true); nav(closeTarget(null, '/s/library')); };
  if (err && !x) return <div style={{ padding: 24 }}><Notice kind="error">{err}</Notice></div>;
  if (!x) return <Loading />;
  const o0 = first.current || x;
  const area = boundsArea([o0.shapes]) || DEFAULT_AREA;
  return (
    <div style={{ height: 'calc(100dvh / var(--z, 1))', display: 'flex', flexDirection: 'column', background: '#F7F8FA', fontFamily: 'inherit' }}>
      <div style={{ height: 64, flex: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', background: '#FFFFFF', borderBottom: `1px solid ${C.line}` }}>
        <b style={{ fontSize: 18, flex: 'none' }}>{sheet ? `[${x.taskCode}] ${coaLabel(x.coa)}` : '보관함 사본'}</b>
        <span style={{ padding: '1px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: '#F2F4F6', color: '#333D4B', flex: 'none' }}>{TAB_NAME[x.layer]}</span>
        <input aria-label="이름" value={name} placeholder={TAB_NAME[x.layer]} maxLength={80} onChange={(e) => { setName(e.target.value); later(); }} style={{ flex: 1, minWidth: 0, height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: `1px solid ${C.input}`, fontSize: 15, fontFamily: 'inherit', color: C.ink }} />
        <span style={{ fontSize: 13, color: state === '저장 못 함' ? C.red : C.sub, flex: 'none' }}>{state}</span>
        <button type="button" onClick={close} aria-label="닫기 · 도/서식 보관함" style={{ height: 44, padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flex: 'none' }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </div>
      {err && <div style={{ padding: '8px 24px' }}><Notice kind="error">{err}</Notice></div>}
      <div style={{ flex: 1, minHeight: 0, position: 'relative', margin: 12, borderRadius: 16, overflow: 'hidden', border: `1px solid ${C.line}` }}>
        <Suspense fallback={<Loading />}>
          <GeoEditHost key={String(id)} docKey={`lib.${id}`} value={{ shapes: o0.shapes, layers: o0.layers, name: o0.name }} area={area} reference={[]} valueLabel={name || TAB_NAME[x.layer]} memoryKey="mdmp.lib"
            color={LAYER_COLOR[x.layer] || '#191F28'} simple width={3} handleRef={handle} defaultUnitSide={x.layer === 'enemy' || x.layer === 'enemyW' ? 'red' : 'blue'}
            onChange={(json, dirty) => { if (dirty) { last.current = json; later(); } }} />
        </Suspense>
      </div>
    </div>
  );
}
