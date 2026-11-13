// 과제 출제 › 4 배포 — 루브릭 아래 카드와 같은 모양 (사용자 2026-11-13 「루브릭 하단에 정리한 방식 너무 좋다. 배포 화면도 그렇게 정리」):
//   윗줄 카드 셋  공개 · 마감 | 채점 · 기록 옵션 | 2차 채점 표본   (카드 = 제목 · 한 줄 설명 · 내용)
//   출제 점검     카드 넷 (2 × 2)  과제 | 문제지 · 명령서 | 모범답안 | 채점 기준 — 카드 = 제목 · 상태 이름표 · 된 항목 (회색 이름표) · 빠진 항목 (항목 — 사유, 누르면 그 자리로)
//   맨 아래       상태 한 줄 (배포 준비 · 진행 중 …)
//   빨강 = 배포를 막는 필수 (서버 점검 · 루브릭) · 주황 = 배포는 되지만 챙길 것 (명령서에서 못 읽은 것 · 모범답안 빈 칸 — 모범답안은 결과 공개 전까지 고칠 수 있다)
import { STEPS as MDMP_STEPS } from '../../../../shared/mdmp.js';
import { ExtraCard, Tag } from '../../pages/inst/Rubric.jsx';

const INK = '#191F28', SUB = '#4E5968', LINE = '#E5E8EB';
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
const Pill = ({ tone, children }) => <span style={{ flex: 'none', height: 26, padding: '0 9px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', fontSize: 13, fontWeight: 700, background: TONE[tone].bg, color: TONE[tone].fg, whiteSpace: 'nowrap' }}>{children}</span>;

// 점검 묶음 넷 (과제 · 문제지 · 모범답안 · 채점 기준) — [{ n, name, meta, issues: [{name, why, tone, onClick}], done: [이름], open }]
function groupsOf({ checks, docRows, task, keyOut, keyProg, wSum, fatalN, go, goDoc, goKey }) {
  const srv = checks || [];
  const isTask = (n) => /과제명|작전 부대|제한시간/.test(n);
  const row = (name, why, tone, onClick) => ({ name, why, tone, onClick });
  const g1 = srv.filter((k) => isTask(k.name)), g2 = srv.filter((k) => !isTask(k.name));
  const doc = (docRows || []).filter((r) => r.ok !== 'ok' && r.fix && !DOC_SKIP.has(r.label));
  const curOk = !!String(task.currentEval || '').trim();
  const issues2 = [
    ...g2.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(1))),
    ...doc.map((r) => row(DOC_NAME[r.label] || r.label, r.value, 'soft', () => goDoc(r.tab ?? 1))),
    ...(curOk ? [] : [row('현행작전평가', '미입력, 학생 2단계에 나옵니다', 'soft', () => goDoc(0))])
  ];
  const keyIssues = MDMP_STEPS.map((st) => ({ st, miss: (keyOut?.[st.n] || []).filter((x) => !x.done) })).filter((x) => x.miss.length)
    .map(({ st, miss }) => row(`${st.n}단계 ${st.name}`, miss.map((x) => x.name + coaTxt(x)).join(', '), 'soft', () => goKey(st.screen)));
  const kHave = (keyProg || []).reduce((n, x) => n + x.have, 0), kReq = (keyProg || []).reduce((n, x) => n + x.req, 0);
  return [
    { n: 1, name: '과제', issues: g1.filter((k) => !k.ok).map((k) => row(k.name, k.note || '미입력', 'hard', () => go(0))), done: g1.filter((k) => k.ok).map((k) => k.name), open: () => go(0) },
    { n: 2, name: '문제지 · 명령서', issues: issues2, done: g2.filter((k) => k.ok).map((k) => (k.note && k.name === '우리 부대 선택' ? `우리 부대 ${k.note}` : k.name)), open: () => go(1) },
    { n: 3, name: '모범답안', meta: kReq ? `${kHave} / ${kReq}` : '', issues: keyOut ? keyIssues : [], done: keyOut ? (keyIssues.length ? [] : ['1 ~ 7단계 모두 작성']) : ['확인 중'], open: () => goKey(null) },
    { n: 4, name: '채점 기준', issues: [
      ...(wSum === 100 ? [] : [row('루브릭 가중치', `합계 ${wSum}%, 100%로 맞추세요`, 'hard', () => go(2))]),
      ...(fatalN > 0 ? [] : [row('치명적 오류 기준', '하나 이상 고르세요', 'hard', () => go(2))])
    ], done: [wSum === 100 && '가중치 합계 100%', fatalN > 0 && `치명적 오류 ${fatalN}개`].filter(Boolean), open: () => go(2) }
  ];
}

// 점검 카드 하나: 제목 줄 (✓ / 번호 · 이름 · 진행 · 상태) → 된 항목 이름표 → 빠진 항목 줄 (누르면 그 자리로)
function CheckCard({ g }) {
  const hard = g.issues.filter((x) => x.tone === 'hard').length, tone = hard ? 'hard' : g.issues.length ? 'soft' : 'ok';
  return (
    <section style={{ minWidth: 0, background: '#FFFFFF', border: `1px solid ${tone === 'ok' ? LINE : tone === 'hard' ? '#FBD0D3' : '#FFE2B3'}`, borderRadius: 12, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <button type="button" onClick={g.open} style={{ minHeight: 52, padding: '10px 14px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
        <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#FFFFFF', background: tone === 'ok' ? '#3182F6' : TONE[tone].dot }}>{tone === 'ok' ? '✓' : g.n}</span>
        <b style={{ flex: 1, minWidth: 0, fontSize: 15, color: INK }}>{g.name}{g.meta && <span style={{ marginLeft: 8, fontSize: 13, fontWeight: 500, color: '#8B95A1', fontVariantNumeric: 'tabular-nums' }}>{g.meta}</span>}</b>
        <Pill tone={tone}>{tone === 'ok' ? '완료' : hard ? `미입력 ${hard}` : `챙길 것 ${g.issues.length}`}</Pill>
        <span aria-hidden="true" style={{ color: '#B0B8C1', fontSize: 18, lineHeight: 1 }}>›</span>
      </button>
      {g.done.length > 0 && <div style={{ padding: '0 14px 12px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>{g.done.map((d) => <Tag key={d}>{d}</Tag>)}</div>}
      {g.issues.map((x, i) => (
        <button key={i} type="button" onClick={x.onClick} style={{ padding: '9px 14px', border: 'none', borderTop: `1px solid ${LINE}`, background: '#FFFFFF', display: 'flex', alignItems: 'baseline', gap: 8, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, lineHeight: 1.5 }}>
          <span aria-hidden="true" style={{ flex: 'none', width: 6, height: 6, borderRadius: '50%', background: TONE[x.tone].dot, position: 'relative', top: -2 }} />
          <b style={{ flex: 'none', maxWidth: '45%', fontWeight: 600, color: INK }}>{x.name}</b>
          <span style={{ flex: 1, minWidth: 0, color: x.tone === 'hard' ? TONE.hard.fg : SUB }}>{x.why}</span>
        </button>
      ))}
    </section>
  );
}

// props: 공개 · 마감 (openLocal · onOpen · editable · closeAt · hours) · 옵션 (opts [{name, sub, on, pick}]) · 표본 (sample · smDown · smUp) · 점검 (groupsOf 의 것) · 상태 줄
export function PubPane(p) {
  const groups = groupsOf(p);
  const hardN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'hard').length, 0);
  const softN = groups.reduce((a, g) => a + g.issues.filter((x) => x.tone === 'soft').length, 0);
  const ro = !p.editable;
  return (
    <div style={{ flex: '1 0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rb-extra" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, alignItems: 'stretch' }}>
        <ExtraCard title="공개 · 마감" note={`비워 두면 바로 공개합니다. 마감은 공개 시각에서 제한시간 ${p.hours}시간 뒤입니다.`}>
          <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: SUB }}>공개
              <input type="datetime-local" value={p.openLocal} readOnly={ro} onChange={(e) => p.onOpen(e.target.value)} aria-label="공개 시각"
                style={{ height: 44, boxSizing: 'border-box', padding: '0 12px', border: '1px solid #D1D6DB', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', color: INK, background: ro ? '#F2F4F6' : '#FFFFFF' }} />
            </label>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: SUB }}>마감
              <span style={{ height: 44, boxSizing: 'border-box', padding: '0 12px', borderRadius: 10, background: '#F2F4F6', display: 'flex', alignItems: 'center', fontSize: 15, color: INK, fontVariantNumeric: 'tabular-nums' }}>{p.closeAt}</span>
            </span>
          </div>
        </ExtraCard>
        <ExtraCard title="채점 · 기록 옵션" note="누르면 켜고 끕니다.">
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {p.opts.map((o) => (
              <button key={o.name} type="button" aria-pressed={o.on} onClick={o.pick} style={{ minHeight: 44, padding: '6px 10px', borderRadius: 10, border: `1px solid ${o.on ? '#191F28' : '#D1D6DB'}`, background: o.on ? '#191F28' : '#FFFFFF', color: o.on ? '#FFFFFF' : INK, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span aria-hidden="true" style={{ width: 18, flex: 'none', fontWeight: 700 }}>{o.on ? '✓' : ''}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <b style={{ fontSize: 14, fontWeight: 600 }}>{o.name}</b>
                  <span style={{ fontSize: 12, opacity: 0.75 }}>{o.sub}</span>
                </span>
              </button>
            ))}
          </div>
        </ExtraCard>
        <ExtraCard title="2차 채점 표본" note="평가자 간 일치도를 보려고 무작위로 뽑는 답안 수입니다.">
          <div style={{ display: 'flex', alignItems: 'center', height: 44, border: '1px solid #D1D6DB', borderRadius: 10, overflow: 'hidden' }}>
            <button type="button" aria-label="표본 줄이기" onClick={p.smDown} style={{ width: 48, height: '100%', border: 'none', background: '#F2F4F6', fontSize: 18, cursor: 'pointer' }}>−</button>
            <b style={{ width: 64, textAlign: 'center', fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{p.sample}건</b>
            <button type="button" aria-label="표본 늘리기" onClick={p.smUp} style={{ width: 48, height: '100%', border: 'none', background: '#F2F4F6', fontSize: 18, cursor: 'pointer' }}>+</button>
          </div>
        </ExtraCard>
      </div>
      <section aria-label="출제 점검" style={{ background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <b style={{ fontSize: 15, color: INK }}>출제 점검</b>
            <span style={{ fontSize: 12, color: SUB }}>빨간 항목은 채워야 배포할 수 있습니다. 항목을 누르면 그 자리로 이동합니다.</span>
          </span>
          {hardN ? <Pill tone="hard">필수 {hardN}건</Pill> : <Pill tone="ok">필수 완료</Pill>}
          {softN > 0 && <Pill tone="soft">챙길 것 {softN}건</Pill>}
        </div>
        <div className="pub-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, alignItems: 'start' }}>
          {groups.map((g) => <CheckCard key={g.n} g={g} />)}
        </div>
      </section>
      <div style={{ padding: '10px 14px', borderRadius: 10, background: p.readyBg, color: p.readyFg, fontSize: 13, lineHeight: 1.5 }}>
        {p.readyText}{softN > 0 && hardN === 0 && <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>챙길 것은 배포를 막지 않습니다. 문제지는 배포 후 바꿀 수 없고, 모범답안은 결과 공개 전까지 고칠 수 있습니다.</span>}
      </div>
    </div>
  );
}
