// 과제 출제 › 4 배포 · 출제 점검 (사용자 2026-11-13 「마지막 배포 단계에서 문서에서 누락된 건, 모범답안에서 누락된 건들도 잘 챙겨야겠어 · 디자인도」):
//   네 줄 — 과제 · 문제지 · 명령서 · 모범답안 · 채점 기준. 줄 = 제목 칸 (회색 바탕 · 오른쪽 선) | 이름표 (루브릭 AI 비교 항목과 같은 모양 —
//   「1 계획·명령수령 | 이름표」). 사유가 있는 항목은 「이름표 설명」 한 줄씩. 누르면 그 자리로.
//   이름표는 흑백 세 단계 (사용자 2026-11-13 「색이 왜 갑자기 튀냐」 — 앱에 없던 색을 쓰지 않는다): 입력 완료 = 회색 바탕 · 확인 필요 = 흰 바탕 진한 테두리
//   (배포는 된다 — 명령서에서 못 읽은 것 · 명령서 변경) · 필수 미입력 = 진한 바탕 (배포를 막는다 — 서버 점검 · 루브릭 · 모범답안 빈 칸)
import { STEPS as MDMP_STEPS } from '../../../../shared/mdmp.js';
import { C } from '../../pages/ui.jsx';
import { TAG, TAG_BASE } from '../../pages/inst/Rubric.jsx';

const TAGS = { ok: { ...TAG.w1, fontWeight: 500 }, soft: { ...TAG.w2, fontWeight: 600 }, hard: { ...TAG.w3, fontWeight: 600 } };
const TAG_S = { ...TAG_BASE, minHeight: 30, fontFamily: 'inherit', textAlign: 'left' };
// 명령서 읽기 결과 줄 중 서버 점검과 겹치는 것 (표제 = 명령 번호 · 임무 · 적군 = 적 상황 · 우리 부대) 은 뺀다 · 지도 위 경계는 이름을 또렷이
const DOC_SKIP = new Set(['표제', '임무', '적군', '우리 부대']);
const DOC_NAME = { 작전지역: '작전지역 경계', 관심지역: '관심지역 경계' };
// 빈 방책 번호 (miss) · 없는 도/서식 이름 (lack)
const coaTxt = (x) => (x.miss?.length ? ` (방책 ${x.miss.join(', ')})` : x.lack?.length ? ` (${x.lack.join(', ')} 없음)` : '');
// 위 요약 이름표 (필수 · 확인 필요 건수)
const Pill = ({ tone, children }) => <span style={{ flex: 'none', height: 24, padding: '0 9px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', ...TAGS[tone], ...(tone === 'ok' ? { border: `1px solid ${C.line}` } : {}) }}>{children}</span>;

// props: checks (서버 출제 점검 [{name, ok, note, step}] — step 0 과제 · 1 문제지) · docRows (GET hq/report rows) · keyOut (stepOutputs) · keyHave · keyReq
//   · keyStale · wSum · fatalN · go(step) · goDoc(tab) · goKey(screen) · editable · readyText · readyBg · readyFg
export function PubChecks({ checks, docRows, keyOut, keyHave, keyReq, wSum, fatalN, go, goDoc, goKey, editable, keyStale, readyText, readyBg, readyFg }) {
  const srv = checks || [];
  const row = (name, why, tone, onClick) => ({ name, why, tone, onClick });
  const g1 = srv.filter((k) => k.step === 0), g2 = srv.filter((k) => k.step !== 0);
  const doc = (docRows || []).filter((r) => r.ok !== 'ok' && r.fix && !DOC_SKIP.has(r.label));
  // 모범답안: 빈 항목마다 이름표 하나 (「3단계 작전의 틀 (방책 2)」) — 누르면 그 단계 화면
  // 모범답안 빈 항목은 배포를 막는다 (사용자 2026-11-13 「아직 작성 안 된 상태에서 배포가 되네???」 — 서버 publishMissing 의 「모범답안」)
  const keyIssues = MDMP_STEPS.flatMap((st) => (keyOut?.[st.n] || []).filter((x) => !x.done).map((x) => row(`${st.n}단계 ${x.name}${coaTxt(x)}`, '', 'hard', () => goKey(st.screen))));
  const groups = [
    { n: 1, name: '과제', issues: g1.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(0))), done: g1.filter((k) => k.ok).map((k) => k.name), open: () => go(0) },
    { n: 2, name: '문제지 · 명령서', open: () => go(1),
      issues: [...g2.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(1))), ...doc.map((r) => row(DOC_NAME[r.label] || r.label, r.value, 'soft', () => goDoc(r.tab ?? 1)))],
      done: g2.filter((k) => k.ok).map((k) => (k.note && k.name === '우리 부대 선택' ? `우리 부대 ${k.note}` : k.name)) },
    { n: 3, name: '모범답안', meta: keyReq ? `${keyHave} / ${keyReq}` : '', open: () => goKey(null),
      issues: [...(keyStale ? [row('명령서 변경', '모범답안 화면을 열면 AI가 쓴 칸을 새 명령서로 다시 채웁니다.', 'soft', () => goKey(null))] : []), ...(keyOut ? keyIssues : [])],
      done: keyOut ? (keyIssues.length ? [] : ['1 ~ 7단계 모두 작성']) : ['확인 중…'] },
    { n: 4, name: '채점 기준', open: () => go(2),
      issues: [...(wSum === 100 ? [] : [row('루브릭 가중치', `합계 ${wSum}%`, 'hard', () => go(2))]), ...(fatalN > 0 ? [] : [row('치명적 오류 기준', '선택 없음', 'hard', () => go(2))])],
      done: [wSum === 100 && '가중치 합계 100%', fatalN > 0 && `치명적 오류 ${fatalN}개`].filter(Boolean) }
  ];
  const hardN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'hard').length, 0);
  const softN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'soft').length, 0);
  return (
    <section aria-label="출제 점검" style={{ flex: 1, minWidth: 0, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 16, flex: 1 }}>출제 점검</h2>
        {hardN ? <Pill tone="hard">필수 미입력 {hardN}건</Pill> : <Pill tone="ok">필수 항목 입력 완료</Pill>}
        {softN > 0 && <Pill tone="soft">확인 필요 {softN}건</Pill>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: C.sub }}>
        {[['ok', '입력 완료'], ['soft', '확인 필요'], ['hard', '필수 미입력']].map(([k, n]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, ...TAGS[k] }} />{n}</span>)}
      </div>
      <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
        {groups.map((g, gi) => (
          // 제목 칸 (회색 바탕 · 오른쪽 선 — 루브릭 영역 칸과 같다) | 내용 칸 (사용자 2026-11-13 「제목과 내용을 구분할 수 있는 무언가가 있어야 해」)
          <div key={g.n} style={{ display: 'grid', gridTemplateColumns: '128px minmax(0, 1fr)', borderTop: gi ? `1px solid ${C.line}` : 'none' }}>
            <button type="button" onClick={g.open} style={{ padding: '12px 12px', border: 'none', borderRight: `1px solid ${C.line}`, background: '#F7F8FA', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <b style={{ fontSize: 14, color: C.ink }}>{g.name}</b>
              {g.meta && <span style={{ fontSize: 12, color: C.sub, fontVariantNumeric: 'tabular-nums' }}>작성 {g.meta}</span>}
            </button>
            <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              {g.issues.filter((x) => x.why).map((x, i) => (
                <button key={'w' + i} type="button" onClick={x.onClick} style={{ padding: 0, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', cursor: 'pointer', minWidth: 0 }}>
                  <span style={{ ...TAG_S, ...TAGS[x.tone], flex: 'none' }}>{x.name}</span>
                  <span style={{ fontSize: 13, color: C.sub, minWidth: 0 }}>{x.why}</span>
                </button>
              ))}
              {(g.issues.some((x) => !x.why) || g.done.length > 0) && (
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {g.issues.filter((x) => !x.why).map((x, i) => <button key={'i' + i} type="button" onClick={x.onClick} style={{ ...TAG_S, ...TAGS[x.tone], cursor: 'pointer' }}>{x.name}</button>)}
                  {g.done.map((d) => <span key={d} style={{ ...TAG_S, ...TAGS.ok }}>{d}</span>)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 'auto', padding: '10px 12px', borderRadius: 10, background: readyBg, color: readyFg, fontSize: 13, lineHeight: 1.45 }}>
        {readyText}{softN > 0 && hardN === 0 && editable && <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>확인 필요 항목이 있어도 배포할 수 있습니다. 문제지는 배포 후 수정할 수 없습니다.</span>}
      </div>
    </section>
  );
}
