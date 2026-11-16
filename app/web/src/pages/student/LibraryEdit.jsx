// 학생 · 보관함 사본 편집 (/s/library/:id) — 도/서식 보관함에서 복제한 사본을 답안과 따로 고친다 (사용자 2026-11-16 「도서식 보관함에 복제가 그런 복제냐?」)
//   편집기는 방책 도/서식 편집기와 같은 것 (GeoEditHost — 왼쪽 그리기 도구 · 지도) · 바뀌면 잠시 뒤 저장 (PUT /me/library/:id) · 닫기 = 보관함으로
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { closeTarget } from '../../data/backstack.js';
import { TAB_NAME, LAYER_COLOR } from '../../map/layers.js';
import { boundsArea } from '../../map/geo.jsx';
import { DEFAULT_AREA } from '../../screens/maps.jsx';
import { C, Notice, Loading } from '../ui.jsx';

const GeoEditHost = lazy(() => import('../../map/GeoEditHost.jsx'));

export default function LibraryEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const [x, setX] = useState(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [state, setState] = useState('저장됨');
  const last = useRef(null), timer = useRef(0), handle = useRef(null);
  useEffect(() => {
    api.get('/me/library').then((r) => { const it = r.find((o) => String(o.id) === String(id)); if (!it) setErr('보관함에 없는 도/서식입니다'); else { setX(it); setName(it.name); } }).catch((e) => setErr(e.message));
  }, [id]);
  const save = async () => {
    clearTimeout(timer.current);
    const v = last.current;
    if (!v && name === x?.name) return;
    setState('저장 중');
    try { const r = await api.put(`/me/library/${id}`, { name, ...(v ? { shapes: v.shapes, layers: v.layers } : {}) }); last.current = null; setX(r); setState('저장됨'); }
    catch (e) { setState('저장 못 함'); setErr(e.message); }
  };
  const later = () => { setState('저장 대기'); clearTimeout(timer.current); timer.current = setTimeout(save, 1200); };
  const close = async () => { await save(); nav(closeTarget(null, '/s/library')); };
  if (err && !x) return <div style={{ padding: 24 }}><Notice kind="error">{err}</Notice></div>;
  if (!x) return <Loading />;
  const area = boundsArea([x.shapes]) || DEFAULT_AREA;
  return (
    <div style={{ height: 'calc(100dvh / var(--z, 1))', display: 'flex', flexDirection: 'column', background: '#F7F8FA', fontFamily: 'inherit' }}>
      <div style={{ height: 64, flex: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', background: '#FFFFFF', borderBottom: `1px solid ${C.line}` }}>
        <b style={{ fontSize: 18, flex: 'none' }}>보관함 사본</b>
        <span style={{ padding: '1px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: '#F2F4F6', color: '#333D4B', flex: 'none' }}>{TAB_NAME[x.layer]}</span>
        <input aria-label="이름" value={name} placeholder="이름" maxLength={80} onChange={(e) => { setName(e.target.value); later(); }} style={{ flex: 1, minWidth: 0, height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: `1px solid ${C.input}`, fontSize: 15, fontFamily: 'inherit', color: C.ink }} />
        <span style={{ fontSize: 13, color: state === '저장 못 함' ? C.red : C.sub, flex: 'none' }}>{state}</span>
        <button type="button" onClick={close} aria-label="닫기 · 도/서식 보관함" style={{ height: 44, padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flex: 'none' }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </div>
      {err && <div style={{ padding: '8px 24px' }}><Notice kind="error">{err}</Notice></div>}
      <div style={{ flex: 1, minHeight: 0, position: 'relative', margin: 12, borderRadius: 16, overflow: 'hidden', border: `1px solid ${C.line}` }}>
        <Suspense fallback={<Loading />}>
          <GeoEditHost key={x.id} docKey={`lib.${x.id}`} value={{ shapes: x.shapes, layers: x.layers, name: x.name }} area={area} reference={[]} valueLabel={name || TAB_NAME[x.layer]} memoryKey="mdmp.lib"
            color={LAYER_COLOR[x.layer] || '#191F28'} simple width={3} handleRef={handle} defaultUnitSide={x.layer === 'enemy' ? 'red' : 'blue'}
            onChange={(json, dirty) => { if (dirty) { last.current = json; later(); } }} />
        </Suspense>
      </div>
    </div>
  );
}
