// 문제지 반쪽 — 학생 1~7단계 (와 교관 답안지 모드) 에서 답안지 옆에 늘 보이는 문제지 (교관 2026-10-28 「문제지는 반을 갈라서 계속 봐야 한다」).
//   내용은 교관이 과제 출제 › 문제지에서 본 바로 그 화면 (pages/inst/ProblemSheet.jsx, student 모드 = 보기 전용): 과제 요약 머리 줄 +
//   상급부대 계획 · 명령 (작전명령서 편집기의 보기) · 작전지역 지도 (전술 지도 + 작전지역 · 관심지역 · 책임지역 구역) · 적 상황 · 정보
//   (전술 지도 + 적 편제 · 적 부대 배치) — 교관 2026-10-29 「교관 문제출제 영역이 변경되었는데 왜 학생쪽은 이렇게 나오나」.
//   가로: 왼쪽 44 % (경계를 끌어 20~70 %) · 세로: 위 42 %. 접기 · 펼치기는 경계 손잡이의 단추 하나 (「◂ 문제지」 / 「문제지 ▸」) — 접힌 상태 · 펼친 상태 · 가로 · 세로
//   어디서나 같은 자리 (교관 2026-10-30 「문제지 펼치기 접기도 통일성이 없긴 하네」); 접으면 문제지는 사라지고 손잡이만 남는다. 명령서 묶음이 없는 과제는 글 탭.
import { useEffect, useRef, useState } from 'react';
import { C, Pre } from '../../screens/common.jsx';
import { BriefView } from '../../screens/Main.jsx';
import ProblemSheet from '../inst/ProblemSheet.jsx';
import EnemyEval from '../EnemyEval.jsx';
import { AtkMap, DefMap } from '../../screens/registry.jsx';
import { layerData } from '../../screens/maps.jsx';

const TABS = ['상급부대 계획 · 명령', '작전지역 지도', '적 상황 · 정보'];
// 문제지 최소 크기 px [가로 폭, 세로 높이] — styles.css .pp min-width · min-height 와 같은 값
const PP_MIN = [360, 400];
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 비공개 창 */ } } };

export default function ProblemPane({ task, sub = null, coa: coaProp = null, step = 1 }) {
  const key = 'mdmp.pp.' + task.id;
  const [tab, setTab] = useState(() => Math.min(2, Number(ls.get(key + '.tab')) || 0));
  const [mcoa, setMcoa] = useState(null);
  const [mapOpen, setMapOpenState] = useState(() => ls.get(key + '.map') !== '0');
  const setMapOpen = (v) => { setMapOpenState(v); ls.set(key + '.map', v ? '1' : '0'); };
  const [folded, setFolded] = useState(() => ls.get(key + '.fold') === '1');
  // 폭 (가로 %) · 높이 (세로 %) — 경계를 끌어 조절 (교관 2026-10-29 「좌측 영역을 닫거나 폭을 조정하거나」), 20~70 %
  const pct = (k, d) => { const n = Number(ls.get(key + k)); return n >= 20 && n <= 70 ? n : d; };
  const [w, setW] = useState(() => pct('.w', 44));
  const [h, setH] = useState(() => pct('.h', 42));
  const dragStart = (e) => {
    const el = e.currentTarget, row = el.parentElement; if (!row || e.button) return;
    const onTog = !!(e.target.closest && e.target.closest('.pp-tog'));
    const x0 = e.clientX, y0 = e.clientY;
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    // 창 단위로 듣는다 (포인터 캡처를 걸면 단추의 click 이 손잡이로 넘어가 접기가 안 된다) · 단추 위에서는 기본 동작을 막지 않는다
    if (!onTog) e.preventDefault();
    let last = null;
    dragged.current = false; // 단추 위에서도 끌면 폭 조절, 움직이지 않고 떼면 접기/펼치기 (교관 2026-10-30 「문제지 폭 이제 조정 못하는겨?」)
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!dragged.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      dragged.current = true;
      const r = row.getBoundingClientRect();
      const v = Math.round(portrait ? (ev.clientY - r.top) / r.height * 100 : (ev.clientX - r.left) / r.width * 100);
      // 최소 폭 · 높이는 px 로도 (PP_MIN) — 좁은 창에서 20 % 는 지도 · 적 편제가 겹쳐 안 읽힌다 (운용자 2026-10-30 「최소 제한」)
      last = Math.min(70, Math.max(20, Math.ceil(PP_MIN[portrait ? 1 : 0] / (portrait ? r.height : r.width) * 100), v));
      (portrait ? setH : setW)(last);
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (last != null) ls.set(key + (portrait ? '.h' : '.w'), String(last));
      if (!onTog) dragged.current = false;
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const dragged = useRef(false);
  const [, tick] = useState(0);
  useEffect(() => { ls.set(key + '.tab', String(tab)); }, [tab]);
  useEffect(() => { ls.set(key + '.fold', folded ? '1' : '0'); }, [folded]);
  const rerender = () => tick((n) => n + 1);
  const brief = task.brief || {};
  const hasBrief = ['friendly', 'mission', 'intent', 'ours'].some((k) => String(brief[k] || '').trim()) || (brief.units || []).length > 0;
  const small = { height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', color: '#1A211D', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' };
  const tabBtn = (i) => ({ ...small, border: `1.5px solid ${tab === i ? '#1F2A24' : '#C2C9BF'}`, background: tab === i ? '#1F2A24' : '#FFFFFF', color: tab === i ? '#FFFFFF' : '#1A211D', fontWeight: tab === i ? 700 : 500 });
  const plain = !task.hq; // 명령서 묶음이 없는 과제: 글 탭 (옛 모양)
  // 방책도 판 (교관 2026-10-30 「방책 수립 이후 좌측에 방책도 · 문제지도 보고 방책도 보고 · 문제지 안에 섞지 말 것 · 화면이 문제지잖아」):
  //   4단계부터 왼쪽 기둥의 아래쪽에 문제지와 별개의 판 — 머리줄 (방책 고르기 · 접기) + 그 방책의 층을 겹친 지도
  const coasOfSub = (() => { const c = sub?.steps?.coa?.coas; return Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; })();
  const hasSheets = !!(sub && (sub.overlays || []).some((o) => o.layer !== 'enemy' && (o.shapes || []).length));
  const showMap = !!sub && !plain && Number(String(step).split(',')[0]) >= 4;
  // 먼저 보여 줄 방책: 4단계 = 워게임 중인 방책 · 5단계부터 = 승인 방책 (없으면 주소의 방책 → 첫 방책); 학생이 고르면 그것
  const stepN = Number(String(step).split(',')[0]);
  const autoCoa = stepN === 4 ? String(sub?.steps?.war?.coa || '') : stepN >= 5 ? String(sub?.steps?.dec?.approved || '') : '';
  const mapCoa = coasOfSub.includes(mcoa) ? mcoa : coasOfSub.includes(autoCoa) ? autoCoa : coasOfSub.includes(String(coaProp)) ? String(coaProp) : coasOfSub[0];
  const MapC = task.type === 'def' ? DefMap : AtkMap;
  const mapPanel = showMap ? (
    <aside className={'pp-map' + (folded ? ' alone' : '')} aria-label="방책도">
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '6px 8px', flex: 'none' }}>
        <b style={{ fontSize: 14, marginRight: 4 }}>방책도</b>
        {coasOfSub.map((c) => <button key={c} type="button" aria-pressed={mapCoa === c} onClick={() => { setMcoa(c); setMapOpen(true); }} style={{ ...small, height: 32, padding: '0 10px', border: `1.5px solid ${mapCoa === c ? '#4A6B2F' : '#C2C9BF'}`, background: mapCoa === c ? '#F1F5EC' : '#FFFFFF', fontWeight: mapCoa === c ? 700 : 500 }}>방책 {c}</button>)}
        <span style={{ fontSize: 12, color: C.sub }}>저장된 층을 겹친 모습</span>
      </div>
      <div style={{ flex: 1, minHeight: 0, margin: '0 8px 8px', borderRadius: 8, overflow: 'hidden', border: '1px solid #D3D8D0', position: 'relative' }}>
        <MapC key={'pm' + mapCoa} data={layerData(sub.overlays || [], mapCoa)} lite showEnemy showFriendly showIntel showFire showObstacle showSustain showC2 />
      </div>
    </aside>
  ) : null;
  const noop = () => {};
  const mapShown = showMap && mapOpen;
  const colOpen = !folded || mapShown;
  let body = null;
  if (!folded) {
    body = plain
      ? (tab === 0 ? (hasBrief ? <BriefView brief={brief} skip={['enemy']} /> : <Pre text={task.hqOrder || '상급부대 계획 · 명령이 아직 없습니다'} max="none" />)
        : tab === 1 ? <span style={{ fontSize: 13, color: C.sub }}>작전지역 지도가 없습니다</span>
        : <EnemyEval brief={brief} text={brief.enemy || task.enemyInfo} style={{ flex: 1, minHeight: 200 }} />)
      : <ProblemSheet key={'pb' + task.id} task={task} student editable={false} edit={noop} setTask={noop} rerender={rerender} tab0={tab} onTab={setTab} onFold={null} />;
  }
  return (
    <>
      <div className={'pp-col' + (colOpen ? '' : ' folded')} style={{ '--pp-w': w + '%', '--pp-h': h + '%' }}>
      {!folded && <aside className="pp" aria-label="문제지">
        {plain && !folded && (
          <div className="pp-head" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', flex: 'none', flexWrap: 'wrap' }}>
            {TABS.map((n, i) => <button key={n} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} style={tabBtn(i)}>{n}</button>)}
          </div>
        )}
        {!folded && <div className="pp-body" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: plain ? '0 8px 8px' : '6px 8px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>{body}</div>}
      </aside>}
      {mapShown && mapPanel}
      </div>
      <div className={'pp-handle' + (colOpen ? '' : ' folded')} role="separator" aria-label={colOpen ? '왼쪽 폭 조절 — 끌어서' : '왼쪽 접힘'} title={colOpen ? '끌어서 폭 조절' : undefined} onPointerDown={colOpen ? dragStart : undefined}>
        <button type="button" className="pp-tog" aria-pressed={!folded} onClick={() => { if (dragged.current) { dragged.current = false; return; } setFolded(!folded); }} title={folded ? '누르면 문제지 펼치기' : '누르면 문제지 접기 · 끌면 폭 조절'} aria-label={folded ? '문제지 펼치기' : '문제지 접기'}>
          <span className="pp-tog-h">{folded ? '문제지 ▸' : '◂ 문제지'}</span><span className="pp-tog-v">{folded ? '문제지 ▾' : '▴ 문제지'}</span>
        </button>
        {showMap && <button type="button" className="pp-tog pp-tog-map" aria-pressed={mapOpen} onClick={() => { if (dragged.current) { dragged.current = false; return; } setMapOpen(!mapOpen); }} title={mapOpen ? '누르면 방책도 접기' : '누르면 방책도 펼치기'} aria-label={mapOpen ? '방책도 접기' : '방책도 펼치기'}>
          <span className="pp-tog-h">{mapOpen ? '◂ 방책도' : '방책도 ▸'}</span><span className="pp-tog-v">{mapOpen ? '▴ 방책도' : '방책도 ▾'}</span>
        </button>}
      </div>
    </>
  );
}
