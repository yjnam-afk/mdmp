// MDMP 단계 바 (Rail / DefRail): the student's task, remaining time, save state and step states.
//   step state: active = the screen's step(s) (prototype prop) · else 같은 모양 (완료 색 없음)
import { register } from './registry.jsx';
import GenRail from './gen/Rail.jsx';
import GenDefRail from './gen/DefRail.jsx';
import { wire, texts, els } from '../dc/wire.js';
import { remaining } from '../data/api.js';
import { FrameTitle } from './common.jsx';
import { KeyAi } from './instAuthor/KeyAi.jsx';
import { notify } from '../pages/LiveNotice.jsx';
import { appNotifyOn, endOf } from '../data/appNotify.js';

const SAVE = {
  saved: ['자동 저장됨', '#15C47E'],
  saving: ['저장 중…', '#FFBD51'],
  offline: ['단말 저장됨 · 동기화 대기', '#FFBD51'],
  submitted: ['제출 완료', '#F08C00'] /* 상태 색: 제출 완료 = 주황 (검수 2026-11-18) */ // 「· 버전 고정」 은 뺐다 — 제출하면 더 고칠 수 없다는 뜻인데 읽는 사람에게 뜻이 안 닿았다 (사용자 2026-11-16 「버전고정은 뭐지」)
};

// 마감 임박 알림 (학생 알림 정책 — pages/LiveNotice): 쓰는 동안 남은 시간 30분 · 10분에 한 번씩. 끝 = 제한시간과 과제 마감 중 이른 것
const warned = new Set();
function warnLeft(sub, task) {
  // 앱: 같은 시각에 예약해 둔 알림창 알림이 뜬다 (data/appNotify syncReminders — 둘 다 뜨지 않게). 제한시간이 막 시작됐으면 예약을 다시 맞춘다 (pages/LiveNotice)
  if (appNotifyOn()) { if (sub.startedAt && !warned.has(sub.id + ':sync')) { warned.add(sub.id + ':sync'); window.dispatchEvent(new Event('mdmp:remind')); } return; }
  const end = endOf(task, sub);
  const left = end - Date.now();
  const m = [10, 30].find((x) => left > 0 && left <= x * 60000);
  if (!m || warned.has(sub.id + ':' + m)) return;
  for (const x of [10, 30]) if (x >= m) warned.add(sub.id + ':' + x); // 10분 남기고 열면 30분 알림은 건너뜀
  setTimeout(() => notify(`남은 시간 ${Math.ceil(left / 60000)}분`), 0);
}

function railOf(Gen, title) {
  const W = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub } = ctx;
    const act = String(self.props.active ?? '').split(',').map(Number);
    // 모범답안: 5 · 6단계는 한 화면 (5단계 방책비교 화면이 승인 근거 · 결심까지) — 6단계 없음
    const steps = v.steps.map((s0, i) => {
      const s = s0.n === 6 ? { ...s0, href: 'Approve.dc.html' } : s0; // 6단계는 제 화면 (모범답안도 같다)
      // 지금 단계: 주황 원 · 연파랑 바탕 대신 진한 원 · 회색 바탕 (새 색 — 화면 검수 2026-11-18)
      if (act.includes(s.n)) return { ...s, bg: '#F2F4F6', dotBg: '#3182F6', dotFg: '#FFFFFF', dotBorder: '#3182F6' }; // 지금 단계 = 파란 원 (위치를 바로 찾게)
      // 완료 단계를 녹색으로 칠하지 않는다 — 지금 단계 말고는 모두 같은 모양 (교관 2026-10-30 「왜 얘만 녹색이냐고」)
      return { ...s, bg: 'transparent', dotBg: 'transparent', dotFg: '#6B7684', dotBorder: '#D1D6DB' };
    });
    // 학습자료의 답안 (다른 학생 것): 내 답안처럼 「제출 완료」 가 뜨지 않게 — 「학습자료 답안 · 읽기 전용」 (사용자 2026-11-17 「왜 제출완료... 해당 학생꺼처럼 보이냐」)
    const save = ctx.learnView ? [sub.learn?.mine ? '학습자료 · 내 답안' : '학습자료 · 읽기 전용', '#B0B8C1'] : SAVE[sub.status === 'submitted' ? 'submitted' : ctx.save] || SAVE.saved;
    // 머리 한 줄 = 화면 이름 | 타입 · [번호] 과제명 (pages/ui FrameTitle — 사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」:
    //   「보병학교 · 학생장교 · 과제 [A-02]」 작은 회색 + 과제명이었다). 이름 = 연 단추의 말: 내 과제 「작성 시작 · 이어서 작성」 → 답안 작성 ·
    //   「제출 답안 보기」 → 제출 답안 · 「작성한 답안 보기」 (미제출 마감) → 작성한 답안 · 교관 「모범답안 쓰기」 → 모범답안 · 답안 평가에서 연 학생 화면 → 학생 답안 ·
    //   3단계 「보관함에서 불러오기」 → 도/서식 보관함
    const name = ctx.screen === 'Library' ? '도/서식 보관함' : ctx.keyMode ? '모범답안' : ctx.learnView ? `${sub.learn?.kind || '학습자료'} · 답안${sub.code ? ' ' + sub.code : ''}` : ctx.viewMode ? '학생 답안' : sub.status === 'submitted' ? '제출 답안' : task.status !== 'open' ? '작성한 답안' : '답안 작성';
    const timing = !ctx.keyMode && !ctx.viewMode && sub.status !== 'submitted' && task.status === 'open';
    if (timing && sub.id) warnLeft(sub, task);
    // 마감된 과제의 작성한 답안 (제출하지 못함): 어느 단계의 무엇을 안 썼는지 — 단계 이름 옆 「미작성 n」 · 단계 줄 아래 지금 단계의 빈 산출물 이름
    //   (사용자 2026-11-17 「학생이 마감된 과제에서 작성한 답안 볼 때 어디어디 미작성했는지 보여줬음 좋겠네」)
    const showMiss = !ctx.keyMode && !ctx.viewMode && sub.status !== 'submitted' && task.status !== 'open';
    const missOf = (n) => (showMiss ? (sub.outputs?.[n] || []).filter((x) => !x.done).map((x) => x.name) : []);
    const missNow = act.filter((n) => n >= 1 && n <= 7).flatMap((n) => missOf(n));
    const missAll = showMiss ? [1, 2, 3, 4, 5, 6, 7].reduce((k, n) => k + missOf(n).length, 0) : 0;
    return {
      steps,
      $t: texts({
        // 남은 시간은 쓰는 동안만 (진행 중 · 제출 전) — 제출 답안 · 마감된 답안 · 교관이 보는 학생 답안 · 모범답안에는 없다 (제출 뒤 「00:00:00」 이 떠 있었다 — 사용자 2026-11-15 「상단에 타이머는 왜 있지」)
        '02:31:40': timing ? remaining(sub.startedAt, task.minutes) : '',
        '자동 저장됨': save[0]
      }),
      $el: els({
        // 머리 줄: 다른 화면 상단 바와 같은 64px · 좌우 24px (styles.css 반 가르기도 같은 값) — 시안 제목 두 칸 (div#2) 대신 아래 $after 의 FrameTitle
        'div#1': { style: { height: '64px', flex: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: '12px', padding: '0 24px', borderBottom: '1px solid #E5E8EB' } },
        'div#2': { hidden: true }, // 시안의 제목 두 칸 — 숨김: 위 주석 ($after 가 한 줄 제목)
        // 남은 시간 · 저장 상태를 한 줄로 나란히 (시안은 위아래 두 줄 — 2026-11-11)
        'div#10': { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px', flex: 'none' } },
        'span#11': timing ? { style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: '15px' } } : { hidden: true }, // 남은 시간 — 제한시간이 없는 화면 (모범답안 · 읽는 답안) 에서는 숨김
        // 저장 상태 (「자동 저장됨」) — 읽기 전용 화면 (마감 · 제출 · 교관이 보는 답안 · 공개 뒤 모범답안) 에서는 숨김: 아래 「읽기 전용」 띠와 어긋났다 (검수 2026-11-20)
        'span#12': ctx.readOnly ? { hidden: true } : { style: { fontSize: '12px', color: '#6B7684', display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' } },
        'span#13': { style: { width: '7px', height: '7px', borderRadius: '50%', background: save[1] } },
        // 도/서식 보관함 단추 (원본 머리줄 자리 — 사용자 2026-11-16 「학생 보관함 어디갔어」 · 2026-10-29 교관 「여기엔 왜 있니」 로 뺐던 것을 되살림):
        //   학생이 답안을 쓰거나 읽을 때 · 보관함 화면이면 눌린 모양 · 교관이 보는 학생 답안 · 학습자료 답안에는 없음
        // 답안 머리줄에는 두지 않는다 — 보관함은 첫 화면 이름 메뉴에서 따로 (사용자 2026-11-16 「그거는 따로 메뉴를 만들어서, 설정 처럼 들어가야」)
        'a#5': { hidden: true },
        'svg#6': { hidden: true }, // 시안의 「도/서식 보관함」 단추 아이콘 — a#5 와 함께 숨김 (위 주석)
        // 답안 평가 칸 안 (bare): 제목 줄 없이 단계 바만
        ...(ctx.bare ? { 'div#1': { hidden: true } } : {}),
        ...(ctx.bare ? { 'nav:MDMP 단계': { hidden: true } } : {}), // 답안 평가 칸 안: 단계는 답안 평가의 단계 탭이 고른다
        // 출제 2단계 (모범답안): 1~7단계는 출제 단계 바의 「② 모범답안」 칸 안에 (app/StudentPage · AuthorStages) — 바 두 줄이 되지 않게
        //   머리줄 (제목 · AI 채우기 · 닫기) 은 두고 단계 줄 (div#14) 만 숨긴다
        ...(ctx.authorBar ? { 'div#14': { hidden: true }, 'nav:MDMP 단계': { style: { width: '100%', height: 'auto', boxSizing: 'border-box', background: '#FFFFFF', color: '#191F28', display: 'flex', flexDirection: 'column', flex: 'none' } } } : {}),
        // 반 가르기: 단계 바는 App.jsx 가 전체 폭 위에 하나 (full) 그린다 — 단계 화면 안의 것은 숨긴다
        ...(ctx.split && !self.props.full ? { 'nav:MDMP 단계': { hidden: true } } : {})
      }),
      // 닫기 (오른쪽 끝): 남은 입력을 보내고 내 과제로 (모범답안: 연 곳 — 출제 · 답안 평가)
      $after: (key, idx) => key === 'span#17' ? (() => { const st = v.steps[(idx || [])[0]], k = st ? missOf(st.n).length : 0;
        return k ? <span key="miss" style={{ fontSize: 12, fontWeight: 700, color: '#D22030', background: '#FFEEEE', borderRadius: 6, padding: '1px 6px', whiteSpace: 'nowrap' }}>미작성 {k}</span> : null; })()
      : key === 'div#14' && ctx.learnView && sub.learn?.note ? (() => { const good = sub.learn.kind === '우수 사례';
        return <div key="learnrow" role="note" style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '10px 24px', fontSize: 14, lineHeight: 1.55, background: good ? '#F0FAF5' : '#FFF5F5', borderBottom: '1px solid #E5E8EB' }}>
          <b style={{ flex: 'none', color: good ? '#008A4E' : '#D22030' }}>{sub.learn.kind}</b>
          <span style={{ flex: 'none', fontSize: 13, color: '#6B7684' }}>교관 해설</span>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap', color: '#191F28' }}>{sub.learn.note}</span>
        </div>; })()
      : key === 'div#14' && showMiss && !ctx.bare ? (
        <div key="missrow" role="status" style={{ padding: '8px 24px', fontSize: 13, lineHeight: 1.5, color: missNow.length ? '#D22030' : '#4E5968', background: missNow.length ? '#FFF5F5' : '#F7F8FA', borderBottom: '1px solid #E5E8EB' }}>
          {missNow.length ? <><b>이 단계 미작성 {missNow.length}</b> · {missNow.join(' · ')}</> : missAll ? `이 단계는 모두 작성 · 다른 단계 미작성 ${missAll}` : '모든 단계 작성'}
        </div>
      ) : key === 'div#2' ? <FrameTitle key="title" title={name} task={task} /> : key === 'div#10' ? [
        // 모범답안 (출제와 따로 연 전체 화면): 닫기 왼쪽에 「AI로 빈 칸 채우기」 (결과 공개 뒤에는 고칠 수 없어 없음)
        ctx.keyMode && !ctx.readOnly ? <KeyAi key="ai" taskId={task.id} step={({ Main: 'rcv', Mission: 'msn', COA: 'coa', Wargame: 'war', Decision: 'dec', Order: 'ord' })[String(ctx.screen || '').replace(/^Def/, '')]} empty={(sub.progress || []).length > 0 && sub.progress.every((p) => !p.have)} /> : null,
        <a key="close" href={ctx.homeHref || '/'} aria-label={ctx.keyMode ? '닫기 · 연 화면으로' : '닫기 · 내 과제'} onClick={(e) => { e.preventDefault(); ctx.store?.flush?.(); ctx.home(); }}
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
