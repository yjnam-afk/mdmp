// 문제지 반쪽 — 학생 1~7단계 (와 교관 답안지 모드) 에서 답안지 옆에 늘 보이는 문제지 (교관 2026-10-28 「문제지는 반을 갈라서 계속 봐야 한다」):
//   상급부대 계획 · 명령 (문제지 핵심 항목 · 「원문」 = 작전명령서 전체) · 작전지역 지도 (IPB 1 작전지역 · 관심지역) · 적 상황 · 정보
//   (적 편제 · 적 부대 배치 · 적 작전예상도 지도 — 지도에 맞춘 적 상황판 그림을 깐다). 가로: 왼쪽 44 % · 세로: 위 42 %, 접으면 한 줄.
// 내용은 1단계 Main.jsx 의 참고 자료 (refBody) 와 같은 것 — 그쪽은 반 가르기에서는 숨긴다.
import { lazy, Suspense, useEffect, useState } from 'react';
import { C, Pre } from '../../screens/common.jsx';
import { BriefView } from '../../screens/Main.jsx';
import { hqBundle, enemySheets, hqImages } from '../../data/hq.js';
import { tacLayersFor, enemyImagesFor } from '../../data/tacLayers.js';
import TacMap from '../inst/TacMap.jsx';
import EnemyEval from '../EnemyEval.jsx';

const OrderDoc = lazy(() => import('../OrderDoc.jsx'));
const TABS = ['상급부대 계획 · 명령', '작전지역 지도', '적 상황 · 정보'];
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 비공개 창 */ } } };

export default function ProblemPane({ task }) {
  const key = 'mdmp.pp.' + task.id;
  const [tab, setTab] = useState(() => Number(ls.get(key + '.tab')) || 0);
  const [folded, setFolded] = useState(() => ls.get(key + '.fold') === '1');
  const [doc, setDoc] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { ls.set(key + '.tab', String(tab)); }, [tab]);
  useEffect(() => { ls.set(key + '.fold', folded ? '1' : '0'); }, [folded]);
  const rerender = () => tick((n) => n + 1);
  const hq = task.hq ? hqBundle(task, rerender) : null;
  const pics = hq ? hqImages(task.id, hq, rerender) : {};
  const brief = task.brief || {};
  const hasBrief = ['friendly', 'mission', 'intent', 'ours'].some((k) => String(brief[k] || '').trim()) || (brief.units || []).length > 0;
  // 지도는 교관 문제지와 같은 레이어 (data/tacLayers.js) — 교관이 문제지에서 본 그대로를 학생이 본다
  const enemyIds = hq ? enemySheets(hq, task) : [];
  const aoLayers = tacLayersFor(task.hq, 'ao'), enemyLayers = tacLayersFor(task.hq, 'enemy', enemyIds);
  const enemyImgs = enemyImagesFor(hq, pics, enemyIds);
  const tabBtn = (i) => ({ height: 40, padding: '0 10px', borderRadius: 8, border: `1.5px solid ${tab === i ? '#1F2A24' : '#C2C9BF'}`, background: tab === i ? '#1F2A24' : '#FFFFFF', color: tab === i ? '#FFFFFF' : '#1A211D', fontSize: 13, fontWeight: tab === i ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' });
  const small = { height: 40, padding: '0 10px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', color: '#1A211D', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' };
  const mapBox = (child) => <div style={{ flex: 1, minHeight: 160, borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>{child}</div>;
  // 원문 (작전명령서 전체) 도 이 반쪽 안에 — 팝업으로 답안지를 가리지 않는다
  const body = folded ? null
    : doc && hq ? <div style={{ flex: 1, minHeight: 0, display: 'flex' }}><Suspense fallback={<span style={{ fontSize: 13, color: C.sub }}>불러오는 중…</span>}><OrderDoc inline bundle={hq} title={task.hq?.name} taskId={task.id} onClose={() => setDoc(false)} /></Suspense></div>
    : tab === 0 ? (hasBrief ? <BriefView brief={brief} skip={['enemy']} onDoc={task.hq ? () => setDoc(true) : null} /> : <Pre text={task.hqOrder || '상급부대 계획 · 명령이 아직 없습니다'} />)
    : tab === 1 ? (hq ? mapBox(<TacMap bundle={hq} layers={aoLayers} docKey={'pp1' + task.id} label="작전지역 지도" />) : <span style={{ fontSize: 13, color: C.sub }}>{task.hq ? '불러오는 중…' : '작전지역 지도가 없습니다'}</span>)
    : <>
        <EnemyEval brief={brief} style={{ flex: '0 0 42%', minHeight: 140 }} />
        {hq ? mapBox(<TacMap bundle={hq} layers={enemyLayers} images={enemyImgs} docKey={'pp2' + task.id} label="적 상황" />) : null}
      </>;
  return (
    <aside className={'pp' + (folded ? ' folded' : '')} aria-label="문제지">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', flex: 'none', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13, color: C.sub, marginRight: 2 }}>문제지</b>
        {TABS.map((n, i) => <button key={n} type="button" aria-pressed={tab === i && !doc} onClick={() => { setTab(i); setDoc(false); setFolded(false); }} style={tabBtn(i)}>{n}</button>)}
        {task.hq && <button type="button" aria-pressed={doc} onClick={() => { setDoc(!doc); setFolded(false); }} title="작전명령서 전체 (기본문 · 부록 · 투명도) — 이 반쪽 안에" style={{ ...small, ...(doc ? { background: '#1F2A24', color: '#FFFFFF', borderColor: '#1F2A24', fontWeight: 700 } : {}) }}>원문</button>}
        <button type="button" className="pp-fold" aria-pressed={folded} onClick={() => setFolded(!folded)} style={{ ...small, marginLeft: 'auto' }}>{folded ? '펼치기 ▾' : '접기 ▴'}</button>
      </div>
      {!folded && <div style={{ flex: 1, minHeight: 0, overflowY: doc ? 'hidden' : 'auto', padding: '0 10px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>{body}</div>}
    </aside>
  );
}
