// 과제 출제 › 5 배포 · 출제 점검 (사용자 2026-11-13 「마지막 배포 단계에서 문서에서 누락된 건, 모범답안에서 누락된 건들도 잘 챙겨야겠어 · 디자인도」):
//   네 묶음 — 과제 · 문제지 (명령서) · 모범답안 · 채점 기준. 묶음 머리 = 단계 번호 · 이름 · 상태 (완료 / 미입력 n / 확인 n), 그 아래 빠진 것만 한 줄씩
//   (항목 — 사유, 누르면 그 자리로). 다 된 묶음은 된 항목 이름만 회색 한 줄.
//   빨강 = 배포를 막는 필수 (서버 점검 · 루브릭) · 주황 = 배포는 되지만 챙길 것 (명령서에서 못 읽은 것 · 모범답안 빈 칸 — 배포 뒤에도 고칠 수 있다)
import { STEPS as MDMP_STEPS } from '../../../../shared/mdmp.js';

const INK = '#191F28', SUB = '#4E5968', MUTE = '#8B95A1', LINE = '#E5E8EB';
const TONE = {
  ok: { bg: '#E8F7EF', fg: '#027648', dot: '#03B26C' },
  hard: { bg: '#FFEEEE', fg: '#8A1420', dot: '#E42939' },
  soft: { bg: '#FFF4E0', fg: '#B54A00', dot: '#FFA826' }
};
// 명령서 읽기 결과 줄 중 서버 점검과 겹치는 것 (표제 = 명령 번호 · 임무 · 적군 = 적 상황 · 우리 부대) 은 뺀다 · 지도 위 경계는 이름을 또렷이
const DOC_SKIP = new Set(['표제', '임무', '적군', '우리 부대']);
const DOC_NAME = { 작전지역: '작전지역 경계', 관심지역: '관심지역 경계' };
// 빈 방책 번호 (miss) · 없는 도/서식 이름 (lack)
const coaTxt = (x) => (x.miss?.length ? ` (방책 ${x.miss.join(', ')})` : x.lack?.length ? ` (${x.lack.join(', ')} 없음)` : '');

// props: checks (서버 [{name, ok, note}]) · docRows (GET hq/report rows) · task · keyOut (stepOutputs) · keyProg · wSum · fatalN
//   go(step) · goDoc(tab) · goKey(screen) · ready · readyText · readyBg · readyFg
export function PubChecks({ checks, docRows, task, keyOut, keyProg, wSum, fatalN, go, goDoc, goKey, readyText, readyBg, readyFg }) {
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
    ...(curOk ? [] : [row('현행작전평가', '미입력 · 학생 2단계에 나옵니다', 'soft', () => goDoc(0))])
  ];
  // 3 모범답안: 단계마다 빈 항목 (방책마다 따지는 것은 빈 방책 번호)
  const keyIssues = MDMP_STEPS.map((st) => ({ st, miss: (keyOut?.[st.n] || []).filter((x) => !x.done) })).filter((x) => x.miss.length)
    .map(({ st, miss }) => row(`${st.n}단계 ${st.name}`, miss.map((x) => x.name + coaTxt(x)).join(' · '), 'soft', () => goKey(st.screen)));
  const kHave = (keyProg || []).reduce((n, x) => n + x.have, 0), kReq = (keyProg || []).reduce((n, x) => n + x.req, 0);
  // 4 채점 기준
  const issues4 = [
    ...(wSum === 100 ? [] : [row('루브릭 가중치', `합계 ${wSum}% → 100% 필요`, 'hard', () => go(3))]),
    ...(fatalN > 0 ? [] : [row('치명적 오류 기준', '하나 이상 골라야 합니다', 'hard', () => go(3))])
  ];
  const groups = [
    { n: 1, name: '과제', issues: g1.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(0))), done: g1.filter((k) => k.ok).map((k) => k.name), open: () => go(0) },
    { n: 2, name: '문제지 · 명령서', issues: issues2, done: g2.filter((k) => k.ok).map((k) => k.note && k.name === '우리 부대 선택' ? `우리 부대 ${k.note}` : k.name), open: () => go(1) },
    { n: 3, name: '모범답안', meta: kReq ? `${kHave} / ${kReq}` : '', issues: keyOut ? keyIssues : [], done: keyOut ? (keyIssues.length ? [] : ['1 ~ 7단계 모두 작성']) : ['확인 중…'], open: () => goKey(null) },
    { n: 4, name: '채점 기준', issues: issues4, done: [wSum === 100 && '가중치 합계 100%', fatalN > 0 && `치명적 오류 ${fatalN}개`].filter(Boolean), open: () => go(3) }
  ];
  const hardN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'hard').length, 0);
  const softN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'soft').length, 0);
  const Pill = ({ tone, children }) => <span style={{ flex: 'none', height: 24, padding: '0 9px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, background: TONE[tone].bg, color: TONE[tone].fg, whiteSpace: 'nowrap' }}>{children}</span>;
  return (
    <section aria-label="출제 점검" style={{ flex: 1, minWidth: 0, background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 16, flex: 1 }}>출제 점검</h2>
        {hardN ? <Pill tone="hard">필수 {hardN}건</Pill> : <Pill tone="ok">필수 완료</Pill>}
        {softN > 0 && <Pill tone="soft">챙길 것 {softN}건</Pill>}
      </div>
      {groups.map((g) => {
        const hard = g.issues.filter((x) => x.tone === 'hard').length, tone = hard ? 'hard' : g.issues.length ? 'soft' : 'ok';
        return (
          <div key={g.n} style={{ border: `1px solid ${tone === 'ok' ? LINE : tone === 'hard' ? '#FBD0D3' : '#FFE2B3'}`, borderRadius: 12, overflow: 'hidden' }}>
            <button type="button" onClick={g.open} style={{ width: '100%', minHeight: 48, padding: '8px 12px', border: 'none', background: tone === 'ok' ? '#FFFFFF' : '#FAFBFC', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
              <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700,
                background: tone === 'ok' ? '#3182F6' : TONE[tone].dot, color: '#FFFFFF' }}>{tone === 'ok' ? '✓' : g.n}</span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontSize: 15, fontWeight: 600, color: INK }}>{g.name}{g.meta && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 500, color: MUTE, fontFamily: "'IBM Plex Mono', monospace" }}>{g.meta}</span>}</span>
                {g.done.length > 0 && !g.issues.length && <span style={{ fontSize: 12, color: MUTE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.done.join(' · ')}</span>}
              </span>
              {tone === 'ok' ? <Pill tone="ok">완료</Pill> : <Pill tone={tone}>{hard ? `미입력 ${hard}` : `챙길 것 ${g.issues.length}`}</Pill>}
              <span aria-hidden="true" style={{ color: '#B0B8C1', fontSize: 18, lineHeight: 1 }}>›</span>
            </button>
            {g.issues.map((x, i) => (
              <button key={i} type="button" onClick={x.onClick} style={{ width: '100%', padding: '8px 12px 8px 46px', border: 'none', borderTop: `1px solid ${LINE}`, background: '#FFFFFF', display: 'flex', alignItems: 'baseline', gap: 8, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, lineHeight: 1.5, position: 'relative' }}>
                <span aria-hidden="true" style={{ position: 'absolute', left: 32, top: 15, width: 6, height: 6, borderRadius: '50%', background: TONE[x.tone].dot }} />
                <b style={{ flex: 'none', fontWeight: 600, color: INK, maxWidth: '45%' }}>{x.name}</b>
                <span style={{ flex: 1, minWidth: 0, color: x.tone === 'hard' ? TONE.hard.fg : SUB }}>{x.why}</span>
              </button>
            ))}
          </div>
        );
      })}
      <div style={{ marginTop: 'auto', padding: '10px 12px', borderRadius: 10, background: readyBg, color: readyFg, fontSize: 13, lineHeight: 1.45 }}>
        {readyText}{softN > 0 && hardN === 0 && <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>챙길 것은 배포를 막지 않습니다. 문제지는 배포 뒤 바꿀 수 없고, 모범답안은 결과 공개 전까지 고칠 수 있습니다.</span>}
      </div>
    </section>
  );
}
