// MDMP 단계 바 (Rail / DefRail): the student's task, remaining time, save state and step states.
//   step state: active = the screen's step(s) (prototype prop) · else 같은 모양 (완료 색 없음)
import { register } from './registry.jsx';
import GenRail from './gen/Rail.jsx';
import GenDefRail from './gen/DefRail.jsx';
import { wire, texts, els } from '../dc/wire.js';
import { remaining } from '../data/api.js';

const SAVE = {
  saved: ['자동 저장됨', '#15C47E'],
  saving: ['저장 중…', '#FFBD51'],
  offline: ['단말 저장됨 · 동기화 대기', '#FFBD51'],
  submitted: ['제출 완료 · 버전 고정', '#B0B8C1']
};

function railOf(Gen, title) {
  const W = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub } = ctx;
    const act = String(self.props.active ?? '').split(',').map(Number);
    // 모범답안: 5 · 6단계는 한 화면 (5단계 방책비교 화면이 승인 근거 · 결심까지) — 6단계 없음
    const steps = v.steps.filter((s0) => !(ctx.keyMode && s0.n === 6)).map((s0, i) => {
      const s = s0.n === 6 ? { ...s0, href: 'Approve.dc.html' } : ctx.keyMode && s0.n === 5 ? { ...s0, name: '방책비교 · 승인' } : s0; // 6단계는 제 화면 · 모범답안은 5 · 6 한 화면
      if (act.includes(s.n)) return s;
      // 완료 단계를 녹색으로 칠하지 않는다 — 지금 단계 말고는 모두 같은 모양 (교관 2026-10-30 「왜 얘만 녹색이냐고」)
      return { ...s, bg: 'transparent', dotBg: 'transparent', dotFg: '#6B7684', dotBorder: '#D1D6DB' };
    });
    const save = SAVE[sub.status === 'submitted' ? 'submitted' : ctx.save] || SAVE.saved;
    return {
      steps,
      $t: texts({
        [`보병학교 · 학생장교 · 과제 [A-03]`]: ctx.keyMode ? `교관 · 모범답안 (학생 비공개) · 과제 [${task.code}]` : `${task.school} · 학생장교 · 과제 [${task.code}]`,
        [title]: task.title,
        '02:31:40': ctx.keyMode ? '' : sub.status === 'submitted' ? '00:00:00' : remaining(sub.startedAt, task.minutes),
        '자동 저장됨': save[0]
      }),
      $el: els({
        // 남은 시간 · 저장 상태를 한 줄로 나란히 (시안은 위아래 두 줄 — 2026-11-11)
        'div#10': { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px' } },
        'span#12': { style: { fontSize: '12px', color: '#6B7684', display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' } },
        'span#13': { style: { width: '7px', height: '7px', borderRadius: '50%', background: save[1] } },
        // 도/서식 보관함 단추는 단계 바에 없다 — 편집기 꼬리줄에서 연다 (교관 2026-10-29 「여기엔 왜 있니」)
        'a#5': { hidden: true },
        // 과제 출제 › 모범답안 칸 안 (embed): 제목 줄 (과제 이름 · 자동 저장 · 닫기) 은 출제 머리줄이 대신 — 단계 바만 (교관 2026-11-01 「들어가는 흐름이 어색」)
        ...(ctx.embed || ctx.bare ? { 'div#1': { hidden: true } } : {}),
        ...(ctx.bare ? { 'nav:MDMP 단계': { hidden: true } } : {}), // 답안 평가 칸 안: 단계는 답안 평가의 단계 탭이 고른다
        // 반 가르기: 단계 바는 App.jsx 가 전체 폭 위에 하나 (full) 그린다 — 단계 화면 안의 것은 숨긴다
        ...(ctx.split && !self.props.full ? { 'nav:MDMP 단계': { hidden: true } } : {})
      }),
      // 닫기 (오른쪽 끝): 남은 입력을 보내고 내 과제로 (모범답안: 답안 평가로)
      // 과제 출제 › 모범답안 전체 화면 (iframe, embed=1): 닫기 = 출제 화면에 알림 (postMessage) — 출제 모범답안 단계로
      $after: (key) => key === 'div#10' && ctx.embed ? [
        <button key="close" type="button" aria-label="닫기 · 과제 출제" onClick={async () => { await ctx.store?.flush?.(); window.parent.postMessage({ type: 'mdmp-key-close' }, window.location.origin); }}
          style={{ height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
        </button>
      ] : key === 'div#10' ? [
        <a key="close" href={ctx.homeHref || '/'} aria-label={ctx.keyMode ? '닫기 · 답안 평가' : '닫기 · 내 과제'} onClick={() => ctx.store?.flush?.()}
          style={{ height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #D1D6DB', color: '#191F28', fontSize: 14, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
        </a>
      ] : null
    };
  });
  // the timer ticks every second
  class Ticking extends W {
    componentDidMount() { super.componentDidMount?.(); this.tick = setInterval(() => this.forceUpdate(), 1000); }
    componentWillUnmount() { clearInterval(this.tick); super.componentWillUnmount?.(); }
  }
  return Ticking;
}
register('Rail', railOf(GenRail, '대대 공격 작전명령'));
register('DefRail', railOf(GenDefRail, '대대 방어 작전명령'));
