// MDMP 단계 바 (Rail / DefRail): the student's task, remaining time, save state and step states.
//   step state: active = the screen's step(s) (prototype prop) · done = all required outputs of the step written · else todo
import { register } from './registry.jsx';
import GenRail from './gen/Rail.jsx';
import GenDefRail from './gen/DefRail.jsx';
import { wire, texts, els } from '../dc/wire.js';
import { remaining } from '../data/api.js';

const SAVE = {
  saved: ['자동 저장됨', '#8DB86B'],
  saving: ['저장 중…', '#E9C46A'],
  offline: ['단말 저장됨 · 동기화 대기', '#E9C46A'],
  submitted: ['제출 완료 · 버전 고정', '#A9B3A9']
};

function railOf(Gen, title) {
  const W = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub } = ctx;
    const act = String(self.props.active ?? '').split(',').map(Number);
    const prog = sub.progress || [];
    const steps = v.steps.map((s0, i) => {
      const s = s0.n === 6 ? { ...s0, href: 'Approve.dc.html' } : s0; // 6단계는 제 화면
      if (act.includes(s.n)) return s;
      const p = prog[i];
      const done = p && p.req > 0 && p.have >= p.req;
      return { ...s, bg: 'transparent', dotBg: done ? '#4A6B2F' : 'transparent', dotFg: done ? '#FFFFFF' : '#A9B3A9', dotBorder: done ? '#4A6B2F' : '#5A685F' };
    });
    const save = SAVE[sub.status === 'submitted' ? 'submitted' : ctx.save] || SAVE.saved;
    return {
      steps,
      $t: texts({
        [`보병학교 · 학생장교 · 과제 [A-03]`]: ctx.keyMode ? `교관 · 모범답안 (학생 비공개) · 과제 [${task.code}]` : `${task.school} · 학생장교 · 과제 [${task.code}]`,
        [title]: task.title,
        '02:31:40': ctx.keyMode ? '모범답안' : sub.status === 'submitted' ? '00:00:00' : remaining(sub.startedAt, task.minutes),
        '자동 저장됨': save[0]
      }),
      $el: els({
        'span#13': { style: { width: '7px', height: '7px', borderRadius: '50%', background: save[1] } },
        // 도/서식 보관함 단추는 단계 바에 없다 — 편집기 꼬리줄에서 연다 (교관 2026-10-29 「여기엔 왜 있니」)
        'a#5': { hidden: true },
        // 반 가르기: 단계 바는 App.jsx 가 전체 폭 위에 하나 (full) 그린다 — 단계 화면 안의 것은 숨긴다
        ...(ctx.split && !self.props.full ? { 'nav:MDMP 단계': { hidden: true } } : {})
      }),
      // 닫기 (오른쪽 끝): 남은 입력을 보내고 내 과제로 (모범답안: 답안 평가로)
      $after: (key) => key === 'div#10' ? [
        // 문제지 서랍 (3단계부터 — 왼쪽은 방책도 편집기 고정): 누르면 서식 칸 위로 문제지가 덮어 열린다
        ctx.ppDrawer ? <button key="pp" type="button" aria-pressed={ctx.ppDrawer.open} onClick={ctx.ppDrawer.toggle} style={{ height: 44, padding: '0 14px', boxSizing: 'border-box', borderRadius: 8, border: `1px solid ${ctx.ppDrawer.open ? '#E9C46A' : '#5A685F'}`, background: ctx.ppDrawer.open ? '#E9C46A' : 'transparent', color: ctx.ppDrawer.open ? '#1F2A24' : '#E6EAE2', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', marginRight: 8 }}>문제지</button> : null,
        <a key="close" href={ctx.homeHref || '/'} aria-label={ctx.keyMode ? '닫기 · 답안 평가' : '닫기 · 내 과제'} onClick={() => ctx.store?.flush?.()}
          style={{ height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 8, border: '1px solid #5A685F', color: '#E6EAE2', fontSize: 14, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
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
