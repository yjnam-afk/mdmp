// 문제지 칸 — 학생 1~7단계 (와 교관 답안지 모드) 의 왼쪽 자리 (세로면 위). 내용은 교관이 과제 출제 › 문제지에서 본 바로 그 화면
//   (pages/inst/ProblemSheet.jsx, student 모드 = 보기 전용): 과제 요약 머리 줄 + 상급부대 계획 · 명령 · 작전지역 지도 · 적 상황 · 정보.
//   한 규칙 (교관 2026-10-30 「한 화면이어야」 「UI 통일성」 → ㅇㅇ): 왼쪽 칸은 늘 짙은 머리줄 (편집기 머리줄과 같은 모양) ·
//   경계는 얇은 선 하나 (PaneLine — 끌면 폭 · 세로면 높이, 모든 단계가 같은 값) · 1 · 2단계는 문제지가 늘 펼쳐져 있고 (접기 없음),
//   3단계부터는 편집기 머리줄 「문제지」 로 같은 자리 · 같은 머리줄로 덮어 열고 「✕ 닫기」 (onClose) 로 닫는다 (App.jsx StudentPage).
import { useEffect, useState } from 'react';
import { C, Pre } from '../../screens/common.jsx';
import { BriefView } from '../../screens/Main.jsx';
import ProblemSheet from '../inst/ProblemSheet.jsx';
import EnemyEval from '../EnemyEval.jsx';

// 교관 과제 출제 › 문제지와 같은 탭 — 아군 현황은 교관이 적었을 때만 (ProblemSheet 학생 모드와 같은 규칙)
const TABS = ['상급부대 계획 · 명령', '작전지역 지도', '적 상황 · 정보', '아군 현황'];
// 왼쪽 칸 최소 크기 px [가로 폭, 세로 높이] — styles.css .pp-col min-width · min-height 와 같은 값
const PP_MIN = [360, 400];
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 비공개 창 */ } } };

// 왼쪽 칸 폭 (가로 %) · 높이 (세로 %) — 과제마다 기억 (mdmp.pp.<task>.w / .h), 20~70 %. 문제지 · 편집기가 같은 값을 쓴다
export function usePaneSize(taskId) {
  const pct = (k, d) => { const n = Number(ls.get('mdmp.pp.' + taskId + k)); return n >= 20 && n <= 70 ? n : d; };
  const fold0 = () => ls.get('mdmp.pp.' + taskId + '.fold') === '1';
  const [size, setSize] = useState(() => ({ w: pct('.w', 44), h: pct('.h', 42), fold: fold0() }));
  useEffect(() => { setSize({ w: pct('.w', 44), h: pct('.h', 42), fold: fold0() }); }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v, keep) => { setSize((s) => ({ ...s, [k]: v })); if (keep) ls.set('mdmp.pp.' + taskId + '.' + k, k === 'fold' ? (v ? '1' : '0') : String(v)); };
  return [size, set];
}

// 경계 선: 끌어서 왼쪽 칸 폭 (세로: 높이) — 단추 없음. 누를 자리는 선 양옆으로 넓다 (styles.css .pp-line::after)
export function PaneLine({ onSize }) {
  const down = (e) => {
    const row = e.currentTarget.parentElement; if (!row || e.button) return;
    e.preventDefault();
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    let last = null;
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const r = row.getBoundingClientRect();
      const v = Math.round(portrait ? (ev.clientY - r.top) / r.height * 100 : (ev.clientX - r.left) / r.width * 100);
      last = Math.min(70, Math.max(20, Math.ceil(PP_MIN[portrait ? 1 : 0] / (portrait ? r.height : r.width) * 100), v));
      onSize(portrait ? 'h' : 'w', last, false);
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (last != null) onSize(portrait ? 'h' : 'w', last, true);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  return <div className="pp-line" role="separator" aria-label="왼쪽 칸 폭 조절 — 끌어서" title="끌어서 폭 조절" onPointerDown={down} />;
}

// 접힌 문제지 = 왼쪽 끝 짙은 띠 「문제지 ▸」 (세로 화면: 위쪽 짙은 줄 「문제지 ▾ 펼치기」) — 모든 단계에서 문제지를 여는 곳은 이것 하나
export function ProblemStrip({ onOpen }) {
  return (
    <div className="pp-col folded">
      <button type="button" className="pp-unfold" onClick={onOpen} aria-label="문제지 펼치기" title="누르면 문제지 펼치기"><span className="pp-unfold-h">문제지 ▸</span><span className="pp-unfold-v">문제지 ▾ 펼치기</span></button>
    </div>
  );
}

// onFold: 머리줄 「◂ 접기」 (모든 단계에서 문제지를 닫는 곳은 이것 하나) · 1 · 2단계는 size.fold 면 띠만
export default function ProblemPane({ task, size, onFold = null }) {
  const key = 'mdmp.pp.' + task.id;
  const [tab, setTab] = useState(() => Math.min(3, Number(ls.get(key + '.tab')) || 0));
  const [, tick] = useState(0);
  useEffect(() => { ls.set(key + '.tab', String(tab)); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const rerender = () => tick((n) => n + 1);
  const brief = task.brief || {};
  const hasBrief = ['friendly', 'mission', 'intent', 'ours'].some((k) => String(brief[k] || '').trim()) || (brief.units || []).length > 0;
  const small = { height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', color: '#1A211D', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' };
  const tabBtn = (i) => ({ ...small, border: `1.5px solid ${tab === i ? '#1F2A24' : '#C2C9BF'}`, background: tab === i ? '#1F2A24' : '#FFFFFF', color: tab === i ? '#FFFFFF' : '#1A211D', fontWeight: tab === i ? 700 : 500 });
  const plain = !task.hq; // 명령서 묶음이 없는 과제: 글 탭 (옛 모양)
  const hasEval = !!String(task.currentEval || '').trim();
  const noop = () => {};
  const body = plain
    ? (tab === 0 ? (hasBrief ? <BriefView brief={brief} skip={['enemy']} /> : <Pre text={task.hqOrder || '상급부대 계획 · 명령이 아직 없습니다'} max="none" />)
      : tab === 1 ? <span style={{ fontSize: 13, color: C.sub }}>작전지역 지도가 없습니다</span>
      : tab === 3 && hasEval ? <Pre text={task.currentEval} max="none" />
      : <EnemyEval brief={brief} text={brief.enemy || task.enemyInfo} style={{ flex: 1, minHeight: 200 }} />)
    : <ProblemSheet key={'pb' + task.id} task={task} student editable={false} edit={noop} setTask={noop} rerender={rerender} tab0={tab} onTab={setTab} onFold={null} />;
  if (onFold && size?.fold) return <ProblemStrip onOpen={() => onFold(false)} />;
  return (
    <div className="pp-col" style={size ? { '--pp-w': size.w + '%', '--pp-h': size.h + '%' } : undefined}>
      <div className="ed-bar pp-hd">
        <div className="ed-bar-ti"><b>문제지</b></div>
        <span className="ed-bar-sp" />
        {onFold && <button type="button" className="ed-bar-x" onClick={() => onFold(true)} aria-label="문제지 접기" title="누르면 문제지 접기"><span className="pp-unfold-h">◂ 접기</span><span className="pp-unfold-v">▴ 접기</span></button>}
      </div>
      <aside className="pp" aria-label="문제지">
        {plain && (
          <div className="pp-head" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', flex: 'none', flexWrap: 'wrap' }}>
            {TABS.map((n, i) => (i === 3 && !hasEval ? null : <button key={n} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} style={tabBtn(i)}>{n}</button>))}
          </div>
        )}
        <div className="pp-body" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: plain ? '0 8px 8px' : '6px 8px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>{body}</div>
      </aside>
    </div>
  );
}
