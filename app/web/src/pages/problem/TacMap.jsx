// 전술 지도 (aetem IPB 전술 지도처럼): 2D / 3D (위성 + 지형 DEM, 기울여 보기 — 편집기 「위성 3D」와 같은 방식) · 레이어 n (팝업: 이 탭이 보이는
// 레이어를 켜고 끄기) · 크게 보기. layers = [{ id, name, of?, keep? }] in drawing order (첫째가 맨 아래) — a bundle sheet (id), or part of
// one (of: sheet id, keep: shape → bool — e.g. 통제수단 = 작전투명도의 경계선 · 전단 · 전투초만). full: the map fills the screen (편집).
// editing = { label, points, onChange(points), onDone } (aetem 작전지역 편집 · 관심지역 편집): the same map becomes editable for that one ring —
// 정점 끌기 · 변 중간점 눌러 정점 추가 · 정점 두 번 눌러 삭제 · 몸통 끌어 옮기기 (선택 도구만), the other layers stay under it as reference.
// pick = { label, onPick([lng, lat]), onCancel } (aetem 「＋ 배치」 → 지도 클릭): 십자 커서 · 아래 안내 줄 — 누른 자리 하나를 돌려준다.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GeoEditorMap, boundsArea } from '../../map/geo.jsx';
import { C, BIG_BTN } from '../ui.jsx';
import { useTerrainMap, TerrainLegend, TerrainMapTabs, Spin } from './TerrainAnalysis.jsx';
import { useAvenueMap, AvenueLegend, AvenueTypeSelect } from './AvenueTab.jsx';

const GeoEditor = lazy(() => import('@geo/GeoEditor'));
const seg = (on) => ({ height: 40, padding: '0 12px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', background: on ? '#1957c2' : 'transparent', color: on ? '#FFFFFF' : '#E5E8EB' });

// images: 지도에 맞춘 별지 그림 [{ key, url, corners, opacity }] (bundle.sheetGeo) — 적 상황 탭에 적 상황판 그림을 도형 아래 깐다
// student: 학생 문제지의 지도 — 부호를 골라도 세부 속성 창이 안 뜬다 (styles.css .pb-student)
// actions: 지도 위 오른쪽 아래, 「크게 보기」 왼쪽에 놓을 단추들 (교관 작전지역 탭의 「작전지역 그리기 · 편집」 · 「관심지역 편집」 — 사용자 2026-12-03
//   「작전지역 그리기는 지도 위에서 해야 하는 거 아냐?」). 넘기지 않으면 예전 그대로 「크게 보기」 하나
// analysis: { taskId, v, ta } — 문제지 지형분석 탭의 지도 (TerrainAnalysis.jsx): 패널에서 고른 탭의 히트맵 · 범례 · 핵심지형 표식 · 접근로를 이 지도에 얹는다.
//   v = brief.ipb.terrain (저장된 분석) · ta = useTerrain 상태 (탭 · 고른 행). 단추 없음 — 분석은 자동 (사용자 2026-12-03). 학생 문제지도 같은 지도 (읽기 전용). 넘기지 않으면 없다
// avenue: { av, area, kt } — 지형분석 › 접근로 하위 탭의 지도 (AvenueTab.jsx): 보고 있는 이동 수단의 접근로 선 (작전지역 안 구간은 굵게) · 번호 조각 · 목표 · 출발 부대 · 하차 지점을 이 지도에 얹는다 (사용자 2026-12-03 「접근로는 보병 기계병 등등등 따로 해야지」). 넘기지 않으면 없다
// subtabs: 큰 지도에서 지형분석의 하위 탭 단추 묶음을 보일 때의 지형 상태 (analysis 와 같은 것 — 접근로 하위 탭에서는 analysis 가 없어 따로 받는다)
export default function TacMap({ bundle, layers, docKey, label, onBig, editing, full, pick, images, student = false, actions = null, extra = null, analysis = null, avenue = null, subtabs = null }) {
  const [hidden, setHidden] = useState({});
  const [d3, setD3] = useState(false);
  const mapRef = useRef(null);
  // 자리 찍기: 지도가 (다시) 뜨면 붙인다
  const [mapN, setMapN] = useState(0);
  // 지형분석: 히트맵 · 표식 · 선을 이 지도에 얹는다 (지도가 새로 뜨면 mapN 이 바뀌어 다시 그려진다 · 탭을 떠나면 지운다) — 큰 지도 (full) 에서도 (사용자 2026-12-03 「분석 실행은 큰 지도에선 안됨?」)
  const ta = analysis && !editing ? analysis : null;
  useTerrainMap(ta ? mapRef.current : null, ta, mapN, !!full);
  const avn = avenue && !editing ? avenue : null;
  useAvenueMap(avn ? mapRef.current : null, avn, mapN, !!full);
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
  const all = extra ? [...ovs, extra] : ovs; // 덧그릴 overlay (지형분석 지점 — 문제지 지형분석 탭)
  // 편집: 고칠 고리 하나 (작전지역 · 관심지역) · 나머지는 참고 (잠금)
  const ring = editing ? { id: 'edit-ring', type: 'polygon', layer: 'edit', points: editing.points, style: { stroke: editing.color || '#0891b2', stroke_width: 3, fill: editing.color || '#22d3ee', fill_opacity: 0.12 }, label: { text: editing.label, color: '#0e7490', font: 'bold 12px system-ui' } } : null;
  // 지형분석 지도 (작은 지도): 범례는 지도 위가 아니라 지도 아래 한 줄 띠 (사용자 2026-12-03 가독 — 범례가 작전지역을 가렸다) → 지도 상자 + 띠를 한 묶음으로
  const strip = !full && ta ? <TerrainLegend a={ta} strip /> : !full && avn ? <AvenueLegend a={avn} /> : null;
  const box = (
    <div className={'tac-box' + (pick ? ' picking' : '')} style={{ flex: 1, minHeight: 240, borderRadius: full ? 0 : 10, overflow: 'hidden', border: full ? 'none' : `1px solid ${editing ? '#1957c2' : C.line}`, position: 'relative' }}>
      {editing ? (
        <Suspense fallback={null}>
          <GeoEditor key={docKey + ':edit'} className="pb-mini" docKey={docKey + ':edit'} height="100%" hideSave toolFilter={['select']}
            area={boundsArea([editing.points]) || undefined}
            value={{ shapes: [ring], layers: [{ id: 'edit', name: editing.label, visible: true, opacity: 1 }], name: editing.label }}
            reference={all.map((o) => ({ ...o, label: o.label, opacity: 0.7 }))}
            onChange={(v, dirty) => { if (!dirty) return; const sh = (v.shapes || []).find((x) => x.layer === 'edit' && x.type === 'polygon'); if (sh?.points?.length >= 3) editing.onChange(sh.points); }}
            onMap={(m) => { mapRef.current = m; }} />
        </Suspense>
      ) : (
        <GeoEditorMap key={docKey} className={(full ? 'pb-full' : 'pb-mini') + (student ? ' pb-student' : '')} overlays={all} images={images} height="100%" chip={label} docKey={docKey} label={label} onMap={(m) => { mapRef.current = m; setMapN((x) => x + 1); }} />
      )}
      {/* 2D · 3D (왼쪽 위) — 작은 지도는 레이어 단추 없음 (교관 2026-10-30 「작은 화면에서는 레이어 기능 넣지 말고」).
          크게 (full): 편집기 막대 (지명 · 격자 · 도로 · 숲 바탕 · 위성 3D · 좌표 이동) 와 왼쪽 레일 「레이어」 (aetem 레이어 패널 — 층마다 보이기 · 투명도 · 도형) 가 맡는다 */}
      {!full && <div style={{ position: 'absolute', left: 8, top: 8, zIndex: 5, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
        <div role="group" aria-label="보기" style={{ display: 'flex', gap: 2, padding: 3, borderRadius: 10, background: 'rgba(25,31,40,0.85)' }}>
          <button type="button" aria-pressed={!d3} onClick={() => set3d(false)} style={seg(!d3)}>2D</button>
          <button type="button" aria-pressed={d3} onClick={() => set3d(true)} style={seg(d3)}>3D</button>
        </div>
      </div>}
      {/* 큰 지도: 오른쪽 패널이 없다 — 왼쪽 아래에 선택 상자 (하위 탭 · 접근로면 이동 수단 · 관측·사계면 보기) 와 범례를 한 묶음으로.
          팝업 안에 탭 줄을 두지 않는다 (사용자 결정) — 전에는 범례 · 이동 수단 · 하위 탭의 어두운 띠 석 줄이 지도 아래 220 px 를 덮어 작전지역 남쪽 끝을 가렸다 (검수 2026-12-03) */}
      {full && (ta || avn) && !pick && <div style={{ position: 'absolute', left: 8, bottom: 8, zIndex: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 6, maxWidth: 'calc(100% - 16px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
          <TerrainMapTabs a={subtabs || ta} tabs={subtabs?.tabs} />
          {avn && <AvenueTypeSelect av={avn.av} editable={!student} />}
          {(ta?.ta.busy || avn?.av.busyKind) && <span style={{ display: 'flex', padding: 9, borderRadius: 10, background: 'rgba(25,31,40,0.9)' }}><Spin track="#4E5968" /></span>}
        </div>
        {ta ? <TerrainLegend a={ta} rel /> : <AvenueLegend a={avn} dark />}
      </div>}
      {editing && (
        <div role="status" style={{ position: 'absolute', left: 8, right: 8, bottom: 8, zIndex: 5, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(25,31,40,0.9)', color: '#E5E8EB', fontSize: 13 }}>
          {/* 종료는 화면 머리줄의 「편집 종료」 하나만 (사용자 2026-11-12 「편집 종료 버튼이 왜 두 개」) */}
          <span style={{ flex: 1 }}>끌어서 이동, 변 가운데 점을 끌어 추가, 두 번 눌러 삭제</span>{/* 손짓은 화면에서 알 수 없어 짧게 남긴다 */}
        </div>
      )}
      {pick && (
        <div role="status" style={{ position: 'absolute', left: 8, right: 8, top: full ? 8 : 56, zIndex: 6, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(25,87,194,0.95)', color: '#FFFFFF', fontSize: 14 }}>
          <span style={{ flex: 1 }}>{pick.label} 위치 찍기</span>
          <button type="button" onClick={pick.onCancel} style={{ height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #FFFFFF', background: 'transparent', color: '#FFFFFF', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>취소</button>
        </div>
      )}
      {/* 오른쪽 아래 단추 줄: actions (있으면) · 「크게 보기」 — 한 줄에 나란히, 좁으면 위로 접힌다 (겹치지 않게 · 사용자 2026-12-03) */}
      {(onBig || actions) && !editing && !pick && <div style={{ position: 'absolute', right: 8, bottom: 8, zIndex: 5, maxWidth: 'calc(100% - 16px)', display: 'flex', flexWrap: 'wrap-reverse', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
        {actions}
        {onBig && <button type="button" onClick={() => onBig(shown)} aria-label="크게 보기"
          style={{ ...BIG_BTN, boxShadow: '0 1px 4px rgba(0,0,0,0.18)' }}>크게 보기</button>}
      </div>}
    </div>
  );
  return (ta || avn) && !full ? <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>{box}{strip}</div> : box;
}
