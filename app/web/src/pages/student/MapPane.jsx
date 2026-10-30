// 지도 칸 (3 · 4단계 공통) — aetem 의 「전술지도」 칸처럼 도/서식 편집기를 그대로 안에 띄운다. 단계를 넘겨도 이 칸은 그대로이고 오른쪽 서식만 바뀐다
//   (교관 2026-10-30 「aetem 은 지도 영역과 서식 영역이 확실히 구분된 채로 단계가 진행된다」). 문제지와 같은 자리 (왼쪽 · 세로면 위) 를 번갈아 쓴다 (App.jsx StudentPage).
//   편집기 (screens/Overlay.jsx) 는 ctx.embedded 로 「창」 이 아니라 「칸」 이 된다: ✕ 닫기 없음 · 「크게」 = 전체 화면 편집기 (닫으면 이 단계로).
//   coa · layer 는 StudentPage 가 쥔다 (ctx.mapPane) — 바뀌면 다시 띄운다 (key); 편집기 안에서 층 탭을 누르면 onLayer 로 알린다.
import { useContext } from 'react';
import { ScreenCtx } from '../../data/ctx.js';
import { SCREENS } from '../../screens/registry.jsx';

// 폭 · 높이는 문제지와 같다 (같은 자리 — 교관 2026-10-30 「문제지와 지도 폭이 다르다」): ProblemPane 이 기억한 값 (mdmp.pp.<task>.w / .h) 을 그대로 쓴다
const pct = (k, d) => { try { const n = Number(localStorage.getItem(k)); return n >= 20 && n <= 70 ? n : d; } catch { return d; } };

export default function MapPane({ coa, layer, onLayer, back }) {
  const ctx = useContext(ScreenCtx);
  const w = pct('mdmp.pp.' + ctx.task.id + '.w', 44), h = pct('mdmp.pp.' + ctx.task.id + '.h', 42);
  const S = SCREENS[ctx.task.type === 'def' ? 'DefOverlay' : 'Overlay'];
  const inner = { ...ctx, screen: 'Overlay', params: { layer, coa }, embedded: true, mapPane: { ...(ctx.mapPane || {}), onLayer, back } };
  return (
    <div className="pp-col map-col" aria-label="지도 칸" style={{ '--pp-w': w + '%', '--pp-h': h + '%' }}>
      <div className="screen scr-Overlay ov-embed">
        <ScreenCtx.Provider value={inner}><S key={`${coa}:${layer}`} /></ScreenCtx.Provider>
      </div>
    </div>
  );
}
