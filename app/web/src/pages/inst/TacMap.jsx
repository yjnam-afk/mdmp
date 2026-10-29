// 전술 지도 (aetem IPB 전술 지도처럼): 2D / 3D (위성 + 지형 DEM, 기울여 보기 — 편집기 「위성 3D」와 같은 방식) · 레이어 n (팝업: 이 탭이 보이는
// 레이어를 켜고 끄기) · 크게 보기. layers = [{ id, name, of?, keep? }] in drawing order (첫째가 맨 아래) — a bundle sheet (id), or part of
// one (of: sheet id, keep: shape → bool — e.g. 통제수단 = 작전투명도의 경계선 · 전단 · 전투초만). full: the map fills the screen (편집).
// editing = { label, points, onChange(points), onDone } (aetem 작전지역 편집 · 관심지역 편집): the same map becomes editable for that one ring —
// 정점 끌기 · 변 중간점 눌러 정점 추가 · 정점 두 번 눌러 삭제 · 몸통 끌어 옮기기 (선택 도구만), the other layers stay under it as reference.
// pick = { label, onPick([lng, lat]), onCancel } (aetem 「＋ 배치」 → 지도 클릭): 십자 커서 · 아래 안내 줄 — 누른 자리 하나를 돌려준다.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GeoEditorMap, boundsArea } from '../../map/geo.jsx';
import { C } from '../ui.jsx';

const GeoEditor = lazy(() => import('@geo/GeoEditor'));
const seg = (on) => ({ height: 32, padding: '0 12px', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', background: on ? '#1d4ed8' : 'transparent', color: on ? '#FFFFFF' : '#E6EAE2' });

// images: 지도에 맞춘 별지 그림 [{ key, url, corners, opacity }] (bundle.sheetGeo) — 적 상황 탭에 적 상황판 그림을 도형 아래 깐다
// student: 학생 문제지의 지도 — 부호를 골라도 세부 속성 창이 안 뜬다 (styles.css .pb-student)
export default function TacMap({ bundle, layers, docKey, label, onBig, editing, full, pick, images, student = false }) {
  const [hidden, setHidden] = useState({});
  const [pop, setPop] = useState(false);
  const [d3, setD3] = useState(false);
  const mapRef = useRef(null);
  // 자리 찍기: 지도가 (다시) 뜨면 붙인다
  const [mapN, setMapN] = useState(0);
  useEffect(() => {
    const map = mapRef.current;
    if (!pick || !map) return;
    const cv = map.getCanvas?.();
    if (cv) cv.style.cursor = 'crosshair';
    const on = (e) => pick.onPick([e.lngLat.lng, e.lngLat.lat]);
    map.once('click', on);
    return () => { map.off('click', on); if (cv) cv.style.cursor = ''; };
  }, [pick, mapN]);
  const shown = layers.filter((l) => !hidden[l.id]).map((l) => l.id);
  const set3d = (next) => {
    const map = mapRef.current;
    setD3(next);
    if (!map || !map.getSource?.('dem')) return;
    if (map.getLayer('sat-base')) map.setLayoutProperty('sat-base', 'visibility', next ? 'visible' : 'none');
    if (map.getLayer('osm-base')) map.setLayoutProperty('osm-base', 'visibility', next ? 'none' : 'visible');
    if (next) { map.setTerrain({ source: 'dem', exaggeration: 1.5 }); map.easeTo({ pitch: 55, duration: 1200 }); }
    else { map.easeTo({ pitch: 0, duration: 900 }); map.once('idle', () => map.setTerrain(null)); }
  };
  // 레이어 순서대로 (첫째가 맨 아래)
  const d = bundle?.drawing || { shapes: [], layers: [] };
  const ovs = layers.filter((l) => !hidden[l.id]).map((l) => {
    const src = d.layers.find((x) => x.id === (l.of || l.id));
    const shapes = d.shapes.filter((s) => s.layer === (l.of || l.id) && (!l.keep || l.keep(s)));
    return src && shapes.length ? { key: 'tac:' + l.id, label: l.name, color: src.color, shapes, layers: [{ ...src, visible: true }] } : null;
  }).filter(Boolean);
  // 편집: 고칠 고리 하나 (작전지역 · 관심지역) · 나머지는 참고 (잠금)
  const ring = editing ? { id: 'edit-ring', type: 'polygon', layer: 'edit', points: editing.points, style: { stroke: editing.color || '#0891b2', stroke_width: 3, fill: editing.color || '#22d3ee', fill_opacity: 0.12 }, label: { text: editing.label, color: '#0e7490', font: 'bold 12px system-ui' } } : null;
  return (
    <div style={{ flex: 1, minHeight: 240, borderRadius: full ? 0 : 8, overflow: 'hidden', border: full ? 'none' : `1px solid ${editing ? '#1d4ed8' : C.line}`, position: 'relative' }}>
      {editing ? (
        <Suspense fallback={null}>
          <GeoEditor key={docKey + ':edit'} className="pb-mini" docKey={docKey + ':edit'} height="100%" hideSave toolFilter={['select']}
            area={boundsArea([editing.points]) || undefined}
            value={{ shapes: [ring], layers: [{ id: 'edit', name: editing.label, visible: true, opacity: 1 }], name: editing.label }}
            reference={ovs.map((o) => ({ ...o, label: o.label, opacity: 0.7 }))}
            onChange={(v, dirty) => { if (!dirty) return; const sh = (v.shapes || []).find((x) => x.layer === 'edit' && x.type === 'polygon'); if (sh?.points?.length >= 3) editing.onChange(sh.points); }}
            onMap={(m) => { mapRef.current = m; }} />
        </Suspense>
      ) : (
        <GeoEditorMap key={docKey} className={'pb-mini' + (student ? ' pb-student' : '')} overlays={ovs} images={images} height="100%" chip={label} docKey={docKey} label={label} onMap={(m) => { mapRef.current = m; setMapN((x) => x + 1); }} />
      )}
      {/* 2D · 3D · 레이어 (왼쪽 위) */}
      <div style={{ position: 'absolute', left: 8, top: 8, zIndex: 5, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
        <div role="group" aria-label="보기" style={{ display: 'flex', gap: 2, padding: 3, borderRadius: 8, background: 'rgba(15,18,24,0.85)' }}>
          <button type="button" aria-pressed={!d3} onClick={() => set3d(false)} style={seg(!d3)}>2D</button>
          <button type="button" aria-pressed={d3} onClick={() => set3d(true)} style={seg(d3)}>3D</button>
        </div>
        <div style={{ position: 'relative' }}>
          <button type="button" aria-expanded={pop} onClick={() => setPop(!pop)} style={{ ...seg(pop), height: 38, padding: '0 12px', background: pop ? '#1d4ed8' : 'rgba(15,18,24,0.85)' }}>레이어 {shown.length}</button>
          {pop && (
            <div role="dialog" aria-label="레이어" style={{ position: 'absolute', left: 0, top: 44, minWidth: 220, maxHeight: 320, overflowY: 'auto', padding: 10, borderRadius: 8, background: 'rgba(15,18,24,0.95)', color: '#E6EAE2', display: 'flex', flexDirection: 'column', gap: 6, boxShadow: '0 8px 24px rgba(0,0,0,.35)' }}>
              {layers.map((l) => (
                <label key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, minHeight: 32, cursor: 'pointer' }}>
                  <input type="checkbox" checked={!hidden[l.id]} onChange={() => setHidden({ ...hidden, [l.id]: !hidden[l.id] })} style={{ width: 18, height: 18 }} />{l.name}
                </label>
              ))}
              {!layers.length && <span style={{ fontSize: 13, color: '#A9B3A9' }}>보일 레이어 없음</span>}
            </div>
          )}
        </div>
      </div>
      {editing && (
        <div role="status" style={{ position: 'absolute', left: 8, right: 8, bottom: 8, zIndex: 5, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'rgba(15,18,24,0.9)', color: '#E6EAE2', fontSize: 13 }}>
          <span style={{ flex: 1 }}>{editing.label} 편집 모드입니다. 지도에서 경계선의 정점을 끌어 범위를 조정하세요 (변 가운데 점: 정점 추가 · 정점 두 번: 삭제).</span>
          <button type="button" onClick={editing.onDone} style={{ height: 36, padding: '0 12px', borderRadius: 8, border: 'none', background: '#1d4ed8', color: '#FFFFFF', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>{editing.label} 편집 종료</button>
        </div>
      )}
      {pick && (
        <div role="status" style={{ position: 'absolute', left: 8, right: 8, bottom: 8, zIndex: 5, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'rgba(29,78,216,0.95)', color: '#FFFFFF', fontSize: 14 }}>
          <span style={{ flex: 1 }}>지도에서 「{pick.label}」 자리를 누르세요</span>
          <button type="button" onClick={pick.onCancel} style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid #FFFFFF', background: 'transparent', color: '#FFFFFF', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>취소</button>
        </div>
      )}
      {onBig && !editing && !pick && <button type="button" onClick={() => onBig(shown)} aria-label="지도 크게 보기" title="지도 크게 보기"
        style={{ position: 'absolute', right: 8, bottom: 8, zIndex: 5, height: 36, padding: '0 10px', borderRadius: 8, border: 'none', background: 'rgba(15,18,24,0.85)', color: '#E6EAE2', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>⤢ 크게</button>}
    </div>
  );
}
