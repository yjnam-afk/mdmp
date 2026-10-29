// 문제지 반쪽 — 학생 1~7단계 (와 교관 답안지 모드) 에서 답안지 옆에 늘 보이는 문제지 (교관 2026-10-28 「문제지는 반을 갈라서 계속 봐야 한다」).
//   문제지 = 상급부대 작전명령서 하나 (기본문 · 부록 · 투명도 — pages/OrderDoc.jsx inline). 탭 줄은 없다 (교관 2026-10-29 「좌측 상단 저게 필요하냐」):
//   명령서의 목차 레일 (1~5 · 가~마 · 부록) 끝에 「핵심」 (교관이 추린 핵심 항목) · 「지도」 (IPB 1 작전지역 · 관심지역) · 「적」 (적 편제 ·
//   적 부대 배치 · 적 작전예상도 지도 — 지도에 맞춘 적 상황판 그림을 깐다) 이 이어 붙고, 고르면 본문 자리에 나온다.
//   가로: 왼쪽 44 % (경계를 끌어 20~70 %) · 세로: 위 42 %; 접으면 가로는 좁은 띠, 세로는 한 줄. 명령서 묶음이 없는 과제는 글 탭 (옛 모양).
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
  const [tab, setTab] = useState(() => Number(ls.get(key + '.tab')) || 0); // 명령서 묶음이 없는 과제의 글 탭
  const [view, setView] = useState(() => ls.get(key + '.view') || null); // 명령서 레일의 다른 면 (brief · ao · enemy) · null = 명령서 본문
  const [folded, setFolded] = useState(() => ls.get(key + '.fold') === '1');
  // 폭 (가로 %) · 높이 (세로 %) — 경계를 끌어 조절 (교관 2026-10-29 「좌측 영역을 닫거나 폭을 조정하거나」), 20~70 %
  const pct = (k, d) => { const n = Number(ls.get(key + k)); return n >= 20 && n <= 70 ? n : d; };
  const [w, setW] = useState(() => pct('.w', 44));
  const [h, setH] = useState(() => pct('.h', 42));
  const dragStart = (e) => {
    const el = e.currentTarget, row = el.parentElement; if (!row || e.button) return;
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    el.setPointerCapture(e.pointerId); e.preventDefault();
    let last = null;
    const move = (ev) => { const r = row.getBoundingClientRect(); const v = Math.round(portrait ? (ev.clientY - r.top) / r.height * 100 : (ev.clientX - r.left) / r.width * 100); last = Math.min(70, Math.max(20, v)); (portrait ? setH : setW)(last); };
    const up = () => { el.removeEventListener('pointermove', move); if (last != null) ls.set(key + (portrait ? '.h' : '.w'), String(last)); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up, { once: true });
    el.addEventListener('pointercancel', up, { once: true });
  };
  const [, tick] = useState(0);
  useEffect(() => { ls.set(key + '.tab', String(tab)); }, [tab]);
  useEffect(() => { ls.set(key + '.view', view || ''); }, [view]);
  useEffect(() => { ls.set(key + '.fold', folded ? '1' : '0'); }, [folded]);
  const rerender = () => tick((n) => n + 1);
  const hq = task.hq ? hqBundle(task, rerender) : null;
  const pics = hq ? hqImages(task.id, hq, rerender) : {};
  const brief = task.brief || {};
  const hasBrief = ['friendly', 'mission', 'intent', 'ours'].some((k) => String(brief[k] || '').trim()) || (brief.units || []).length > 0;
  const enemyText = String(brief.enemy || task.enemyInfo || '').trim(); // 교관이 적은 적 상황 · 정보 (문제지 핵심 항목 1. 상황 가. 적군, 없으면 과제의 적 상황 · 정보 칸)
  const hasEnemyTables = (brief.enemyOob || []).length > 0 || (brief.enemyUnits || []).length > 0;
  // 지도는 교관 문제지와 같은 레이어 (data/tacLayers.js) — 교관이 문제지에서 본 그대로를 학생이 본다
  const enemyIds = hq ? enemySheets(hq, task) : [];
  const aoLayers = tacLayersFor(task.hq, 'ao'), enemyLayers = tacLayersFor(task.hq, 'enemy', enemyIds);
  const enemyImgs = enemyImagesFor(hq, pics, enemyIds);
  const tabBtn = (i) => ({ height: 34, padding: '0 10px', borderRadius: 8, border: `1.5px solid ${tab === i ? '#1F2A24' : '#C2C9BF'}`, background: tab === i ? '#1F2A24' : '#FFFFFF', color: tab === i ? '#FFFFFF' : '#1A211D', fontSize: 13, fontWeight: tab === i ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' });
  const small = { height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', color: '#1A211D', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' };
  // flex column: TacMap's box (flex: 1 · height 100 % inside) fills it — as a plain block the map collapsed to its 240px minimum with a 0px canvas
  const mapBox = (child) => <div style={{ flex: 1, minHeight: 160, display: 'flex', flexDirection: 'column', borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>{child}</div>;
  const aoView = () => (hq ? mapBox(<TacMap bundle={hq} layers={aoLayers} docKey={'pp1' + task.id} label="작전지역 지도" />) : <span style={{ fontSize: 13, color: C.sub }}>{task.hq ? '불러오는 중…' : '작전지역 지도가 없습니다'}</span>);
  const enemyView = () => (
    <>
      {enemyText && <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontSize: 13, fontWeight: 700 }}>적 상황 · 정보</span><Pre text={enemyText} max={hasEnemyTables || hq ? 200 : 'none'} /></div>}
      {hasEnemyTables && <EnemyEval brief={brief} style={{ flex: '0 0 42%', minHeight: 140 }} />}
      {hq ? mapBox(<TacMap bundle={hq} layers={enemyLayers} images={enemyImgs} docKey={'pp2' + task.id} label="적 상황" />) : !enemyText && !hasEnemyTables ? <span style={{ fontSize: 13, color: C.sub }}>적 상황 · 정보가 아직 없습니다</span> : null}
    </>
  );
  // 명령서 묶음이 있는 과제: 명령서 하나 + 레일 끝의 세 면
  const extras = [
    hasBrief && { key: 'brief', num: '핵심', label: '핵심 항목', render: () => <BriefView brief={brief} skip={['enemy']} onDoc={() => setView(null)} /> },
    { key: 'ao', num: '지도', label: TABS[1], render: aoView },
    { key: 'enemy', num: '적', label: TABS[2], render: enemyView }
  ].filter(Boolean);
  let body = null;
  if (!folded) {
    if (task.hq) body = hq
      ? <div style={{ flex: 1, minHeight: 0, display: 'flex' }}><Suspense fallback={<span style={{ fontSize: 13, color: C.sub }}>불러오는 중…</span>}><OrderDoc inline bundle={hq} title={task.hq?.name} taskId={task.id} onClose={null} extras={extras} view={view} onView={setView} onFold={() => setFolded(true)} /></Suspense></div>
      : <span style={{ fontSize: 13, color: C.sub, padding: 10 }}>불러오는 중…</span>;
    else body = tab === 0 ? (hasBrief ? <BriefView brief={brief} skip={['enemy']} /> : <Pre text={task.hqOrder || '상급부대 계획 · 명령이 아직 없습니다'} max="none" />) : tab === 1 ? aoView() : enemyView();
  }
  const plain = !task.hq; // 글 탭 (옛 모양)
  return (
    <>
      <aside className={'pp' + (folded ? ' folded' : '')} aria-label="문제지" style={{ '--pp-w': w + '%', '--pp-h': h + '%' }}>
        {(plain || folded) && (
          <div className="pp-head" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', flex: 'none', flexWrap: 'wrap' }}>
            {plain && !folded && TABS.map((n, i) => <button key={n} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} style={tabBtn(i)}>{n}</button>)}
            {folded && <b style={{ fontSize: 13, color: C.sub }}>문제지 · {task.hq?.name || '상급부대 계획 · 명령'}</b>}
            <button type="button" className="pp-fold" aria-pressed={folded} onClick={() => setFolded(!folded)} title={folded ? '문제지 펼치기' : '문제지 접기 — 답안지를 넓게'} style={{ ...small, marginLeft: 'auto' }}>{folded ? '펼치기 ▾' : '접기 ▴'}</button>
          </div>
        )}
        {folded && <button type="button" className="pp-open" onClick={() => setFolded(false)} aria-label="문제지 펼치기">문제지 펼치기 ▸</button>}
        {!folded && <div style={{ flex: 1, minHeight: 0, overflowY: plain ? 'auto' : 'hidden', padding: plain ? '0 8px 8px' : 6, display: 'flex', flexDirection: 'column', gap: 8 }}>{body}</div>}
      </aside>
      {!folded && <div className="pp-handle" role="separator" aria-label="문제지 폭 조절 — 끌어서" title="끌어서 문제지 폭 조절" onPointerDown={dragStart} />}
    </>
  );
}
