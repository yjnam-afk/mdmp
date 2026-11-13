// 미입력 칸 표시 (사용자 2026-11-13 「배포에서 미입력으로 떠서 이동하면 필드를 뻘겋게 하든 하이라이팅을 하든 표시를 해야」):
//   출제 › 배포 점검에서 모범답안 빈 항목을 누르면 /k/<과제>/<단계>?check=1 로 연다 → 이 단계에서 아직 빈 항목의 카드 (section) 에
//   빨간 테두리 + 「미입력」 이름표 (styles.css [data-miss]) · 처음 한 번 첫 카드로 스크롤. 채우면 그 자리에서 사라진다.
//   항목 이름 (shared/mdmp.js stepOutputs) 으로 화면의 카드 제목을 찾는다 — 이름이 다른 것은 ALIAS
import { useEffect, useRef } from 'react';

const ALIAS = {
  '과업 목록': '과업 분석', '사실·가정·제한사항': '사실 및 가정', 'CCIR · EEFI': '최초 CCIR · EEFI', '도/서식 8종': '방책 도/서식',
  '행동–대응–역대응 기록표': '아군 행동 – 적 대응 – 아군 역대응 기록표', '방책별 장 · 단점': '방책별 장점 · 단점',
  '3.가 작전개념': '3. 실시', '3.나 예하부대 과업': '3. 실시', '3.다 협조지시': '3. 실시'
};
const norm = (s) => String(s || '').replace(/[\s·–\-()（）]/g, '');
const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();

function mark(names, root) {
  for (const e of root.querySelectorAll('[data-miss]')) e.removeAttribute('data-miss');
  const cands = [...root.querySelectorAll('h1, h2, h3, h4, b, strong, label, span')].filter((e) => !e.closest('.map-col, .ov-wrap, [role=dialog]'));
  const hit = [];
  for (const name of names) {
    const want = norm(ALIAS[name.replace(/\s*\d+종$/, ' 8종')] || ALIAS[name] || name);
    const el = cands.find((e) => { const t = norm(ownText(e) || e.textContent); return t && (t === want || t.startsWith(want)); });
    const card = el && (el.closest('section') || el.parentElement);
    if (card && !card.hasAttribute('data-miss')) { card.setAttribute('data-miss', '미입력'); hit.push(card); }
  }
  return hit;
}

// names: 이 단계에서 아직 빈 항목 이름들 · on: 표시할 때만
export function MissMarks({ names, on }) {
  const scrolled = useRef(false);
  const key = on ? names.join('|') : '';
  useEffect(() => {
    const root = document.querySelector('.split-main') || document.querySelector('.screen') || document.body;
    if (!on) { for (const e of root.querySelectorAll('[data-miss]')) e.removeAttribute('data-miss'); return undefined; }
    const run = () => {
      const hit = mark(names, root);
      if (hit.length && !scrolled.current) { scrolled.current = true; hit[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    };
    run();
    // 단계 화면은 늦게 그려지는 칸이 있다 (지도 칸 · 결과물 카드) — 잠깐씩 다시 본다
    const iv = setInterval(run, 1200);
    return () => clearInterval(iv);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
