// 과제 출제 › 5 배포 · 출제 점검 (사용자 2026-11-13 「마지막 배포 단계에서 문서에서 누락된 건, 모범답안에서 누락된 건들도 잘 챙겨야겠어 · 디자인도」):
//   네 묶음 — 과제 · 문제지 (명령서) · 모범답안 · 채점 기준. 묶음 머리 = 단계 번호 · 이름 · 상태 (완료 / 미입력 n / 확인 n), 그 아래 빠진 것만 한 줄씩
//   (항목 — 사유, 누르면 그 자리로). 다 된 묶음은 된 항목 이름만 회색 한 줄.
//   빨강 = 배포를 막는 필수 (서버 점검 · 루브릭) · 주황 = 배포는 되지만 챙길 것 (명령서에서 못 읽은 것 · 모범답안 빈 칸 — 배포 뒤에도 고칠 수 있다)
import { STEPS as MDMP_STEPS } from '../../../../shared/mdmp.js';

const INK = '#191F28', SUB = '#4E5968', MUTE = '#8B95A1', LINE = '#E5E8EB';
const TONE = {
  ok: { bg: '#F2F4F6', fg: '#4E5968', dot: '#E5E8EB' },
  hard: { bg: '#191F28', fg: '#FFFFFF', dot: '#191F28' },
  soft: { bg: '#FFFFFF', fg: '#191F28', dot: '#4E5968' }
};
// 명령서 읽기 결과 줄 중 서버 점검과 겹치는 것 (표제 = 명령 번호 · 임무 · 적군 = 적 상황 · 우리 부대) 은 뺀다 · 지도 위 경계는 이름을 또렷이
const DOC_SKIP = new Set(['표제', '임무', '적군', '우리 부대']);
const DOC_NAME = { 작전지역: '작전지역 경계', 관심지역: '관심지역 경계' };
// 이름표 (루브릭 AI 비교 항목과 같은 모양): 된 항목 = 회색 · 챙길 것 = 주황 · 필수 = 빨강
const TAG_BASE = { display: 'inline-flex', alignItems: 'center', minHeight: 30, padding: '3px 10px', boxSizing: 'border-box', borderRadius: 6, fontSize: 13, fontWeight: 600, lineHeight: 1.35, fontFamily: 'inherit', textAlign: 'left' };
// 새 색을 쓰지 않는다 (사용자 2026-11-13 「색이 왜 갑자기 튀냐」 — 주황 띠 · 빨간 테두리가 앱에 없던 색이었다): 루브릭 AI 비교 항목 이름표와 같은 흑백 단계
//   입력 완료 = 회색 바탕 · 확인 필요 = 흰 바탕 진한 테두리 · 필수 미입력 = 진한 바탕
const TAGS = {
  ok: { background: '#F2F4F6', color: '#4E5968', border: '1px solid #F2F4F6', fontWeight: 500 },
  soft: { background: '#FFFFFF', color: '#191F28', border: '1px solid #4E5968' },
  hard: { background: '#191F28', color: '#FFFFFF', border: '1px solid #191F28' }
};
// 빈 방책 번호 (miss) · 없는 도/서식 이름 (lack)
const coaTxt = (x) => (x.miss?.length ? ` (방책 ${x.miss.join(', ')})` : x.lack?.length ? ` (${x.lack.join(', ')} 없음)` : '');

// props: checks (서버 [{name, ok, note}]) · docRows (GET hq/report rows) · task · keyOut (stepOutputs) · keyProg · wSum · fatalN
//   go(step) · goDoc(tab) · goKey(screen) · ready · readyText · readyBg · readyFg
export function PubChecks({ checks, docRows, task, keyOut, keyProg, wSum, fatalN, go, goDoc, goKey, editable, readyText, readyBg, readyFg }) {
  const srv = checks || [];
  const isTask = (n) => /과제명|작전 부대|제한시간/.test(n);
  const row = (name, why, tone, onClick) => ({ name, why, tone, onClick });
  // 1 과제
  const g1 = srv.filter((k) => isTask(k.name));
  // 2 문제지: 서버 필수 + 명령서에서 못 읽은 것 + 현행작전평가
  const g2 = srv.filter((k) => !isTask(k.name));
  const doc = (docRows || []).filter((r) => r.ok !== 'ok' && r.fix && !DOC_SKIP.has(r.label));
  const curOk = !!String(task.currentEval || '').trim();
  const issues2 = [
    ...g2.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(1))),
    ...doc.map((r) => row(DOC_NAME[r.label] || r.label, r.value, 'soft', () => goDoc(r.tab ?? 1))),
    ...(curOk ? [] : [row('현행작전평가', '미입력', 'soft', () => goDoc(0))])
  ];
  // 3 모범답안: 단계마다 빈 항목 (방책마다 따지는 것은 빈 방책 번호)
  // 빈 항목마다 이름표 하나 (「3단계 작전의 틀 (방책 2)」) — 누르면 그 단계 화면
  const keyIssues = MDMP_STEPS.flatMap((st) => (keyOut?.[st.n] || []).filter((x) => !x.done).map((x) => row(`${st.n}단계 ${x.name}${coaTxt(x)}`, '', 'soft', () => goKey(st.screen))));
  const kHave = (keyProg || []).reduce((n, x) => n + x.have, 0), kReq = (keyProg || []).reduce((n, x) => n + x.req, 0);
  // 4 채점 기준
  const issues4 = [
    ...(wSum === 100 ? [] : [row('루브릭 가중치', `합계 ${wSum}%`, 'hard', () => go(2))]),
    ...(fatalN > 0 ? [] : [row('치명적 오류 기준', '선택 없음', 'hard', () => go(2))])
  ];
  const groups = [
    { n: 1, name: '과제', issues: g1.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(0))), done: g1.filter((k) => k.ok).map((k) => k.name), open: () => go(0) },
    { n: 2, name: '문제지 · 명령서', issues: issues2, done: g2.filter((k) => k.ok).map((k) => k.note && k.name === '우리 부대 선택' ? `우리 부대 ${k.note}` : k.name), open: () => go(1) },
    { n: 3, name: '모범답안', meta: kReq ? `${kHave} / ${kReq}` : '', issues: keyOut ? keyIssues : [], done: keyOut ? (keyIssues.length ? [] : ['1 ~ 7단계 모두 작성']) : ['확인 중…'], open: () => goKey(null) },
    { n: 4, name: '채점 기준', issues: issues4, done: [wSum === 100 && '가중치 합계 100%', fatalN > 0 && `치명적 오류 ${fatalN}개`].filter(Boolean), open: () => go(2) }
  ];
  const hardN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'hard').length, 0);
  const softN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'soft').length, 0);
  const Pill = ({ tone, children }) => <span style={{ flex: 'none', height: 24, padding: '0 9px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, background: TONE[tone].bg, color: TONE[tone].fg, border: `1px solid ${tone === 'ok' ? '#E5E8EB' : TONE[tone].dot}`, whiteSpace: 'nowrap' }}>{children}</span>;
  return (
    <section aria-label="출제 점검" style={{ flex: 1, minWidth: 0, background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 16, flex: 1 }}>출제 점검</h2>
        {hardN ? <Pill tone="hard">필수 미입력 {hardN}건</Pill> : <Pill tone="ok">필수 항목 입력 완료</Pill>}
        {softN > 0 && <Pill tone="soft">확인 필요 {softN}건</Pill>}
      </div>
      {/* 묶음 = 한 줄 「이름 | 이름표 …」 (사용자 2026-11-13 — 루브릭 AI 비교 항목처럼 「1 계획·명령수령 | 이름표」): 된 항목 = 회색 · 챙길 것 = 주황 · 필수 = 빨강 (누르면 그 자리로) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: SUB }}>
        {[['ok', '입력 완료'], ['soft', '확인 필요'], ['hard', '필수 미입력']].map(([k, n]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, ...TAGS[k] }} />{n}</span>)}
      </div>
      <div style={{ border: `1px solid ${LINE}`, borderRadius: 12, overflow: 'hidden' }}>
        {groups.map((g, gi) => (
          // 제목 칸 (회색 바탕 · 오른쪽 선 — 루브릭 영역 칸과 같다) | 내용 칸: 사유가 있는 항목은 「이름표 설명」 한 줄씩, 그 밖은 이름표를 나란히
          //   (사용자 2026-11-13 「제목과 내용을 구분할 수 있는 무언가가 있어야 해」 — 제목이 내용과 같은 흰 바탕 · 같은 굵기였다)
          <div key={g.n} style={{ display: 'grid', gridTemplateColumns: '128px minmax(0, 1fr)', borderTop: gi ? `1px solid ${LINE}` : 'none' }}>
            <button type="button" onClick={g.open} style={{ padding: '12px 12px', border: 'none', borderRight: `1px solid ${LINE}`, background: '#F7F8FA', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <b style={{ fontSize: 14, color: INK }}>{g.name}</b>
              {g.meta && <span style={{ fontSize: 12, color: SUB, fontVariantNumeric: 'tabular-nums' }}>작성 {g.meta}</span>}
            </button>
            <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              {g.issues.filter((x) => x.why).map((x, i) => (
                <button key={'w' + i} type="button" onClick={x.onClick} style={{ padding: 0, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', minWidth: 0 }}>
                  <span style={{ ...TAG_BASE, ...TAGS[x.tone], flex: 'none' }}>{x.name}</span>
                  <span style={{ fontSize: 13, color: SUB, minWidth: 0 }}>{x.why}</span>
                </button>
              ))}
              {(g.issues.some((x) => !x.why) || g.done.length > 0) && (
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {g.issues.filter((x) => !x.why).map((x, i) => <button key={'i' + i} type="button" onClick={x.onClick} style={{ ...TAG_BASE, ...TAGS[x.tone], cursor: 'pointer' }}>{x.name}</button>)}
                  {g.done.map((d) => <span key={d} style={{ ...TAG_BASE, ...TAGS.ok }}>{d}</span>)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 'auto', padding: '10px 12px', borderRadius: 10, background: readyBg, color: readyFg, fontSize: 13, lineHeight: 1.45 }}>
        {readyText}{softN > 0 && hardN === 0 && editable && <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>확인 필요 항목이 있어도 배포할 수 있습니다. 문제지는 배포 후 수정할 수 없고, 모범답안은 결과 공개 전까지 수정할 수 있습니다.</span>}
      </div>
    </section>
  );
}
