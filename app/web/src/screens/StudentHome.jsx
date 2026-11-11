// 학생장교 첫 화면 · 내 과제 (StudentHome prototype, ../참고/StudentHome.dc.html), wired to GET /api/tasks.
//   · per task: status (진행 중 · 공개 예정 · 평가 대기 · 평가 완료 · 미제출), 4 facts, the 7 steps from the answer's progress,
//     a note and the next actions for that state (links go to the task's screens / 평가 결과 · 학습자료 · 교관에게 질문)
//   · the selected task (tap a card) drives 과제 진행 흐름, the footer note and the footer button
//   · tiles: counts and the time left of the task being written · header: clock, server dot, 평가 결과 · 학습자료 ·
//     도/서식 보관함 of the selected task (or the first one that has them) and 로그아웃 (added after the clock)
//   · 교관 공지 · 알림: derived from the tasks (공개 · 마감 · 결과 공개 · 질문 답변); 읽지 않음 = newer than the last visit
//     (first visit on this device: the last 24 hours)
//   · 실시간: any change on the server reloads the list
import { pendingCount } from '../data/answer.js';
import { useEffect, useState } from 'react';
import GenStudentHome from './gen/StudentHome.jsx';
import { wire, texts, els } from '../dc/wire.js';
import { ScreenCtx } from '../data/ctx.js';
import { api, remaining, mdhm, hhmm } from '../data/api.js';
import { useLive } from '../data/live.js';
import { STEPS, STUDENT_LAYERS } from '../../../shared/mdmp.js';

const STEP = ['계획', '임무분석', '방책수립', '방책분석', '비교', '승인', '명령'];
// 상태 = 오른쪽 색 글자 (교관 홈과 같은 규칙 — 사용자 2026-11-11 「태그도 색깔만 바꾸고 만겨」: 타입은 네모 태그 · 상태는 글자, 둥근 알약 둘이 나란하면 헷갈린다)
const ST_COLOR = { '진행 중': '#3182F6', '공개 예정': '#3182F6', '평가 대기': '#3182F6', '평가 완료': '#03B26C', '미제출': '#E5484D' };
const FLOW = [['과제 수령', '교관 배포'], ['1~7단계 작성', '학생 · 자동 저장'], ['제출', '버전 고정'], ['교관 평가', '루브릭 · 주석'], ['결과 · 피드백', '학습자료 환류']];
const FILTERS = ['전체', '진행 중', '공개 예정', '평가 완료'];
const SEEN = (uid) => 'mdmp.home.seen.' + uid;

// one task as the student sees it: state, next step, links
function view(t) {
  const m = t.mine;
  const submitted = m?.status === 'submitted';
  const st = t.status;
  const status = st === 'scheduled' ? '공개 예정' : submitted ? (st === 'released' ? '평가 완료' : '평가 대기') : st === 'open' ? '진행 중' : '미제출';
  const prog = m?.progress || [];
  const have = prog.reduce((a, p) => a + p.have, 0), req = prog.reduce((a, p) => a + p.req, 0) || 28;
  const next = prog.findIndex((p) => p.have < p.req);
  const step = STEPS[next < 0 ? 6 : next];
  const path = (screen) => `/s/${t.id}/${screen}`;
  // 교관 칸 없음 (사용자 「내꺼만 나오는데 왜 교관 이름이 있냐」 — 학생 화면은 자기 과제만, 출제 교관은 학생이 할 일과 상관없다)
  const dleft = st === 'open' && t.closeAt ? Math.ceil((Date.parse(t.closeAt) - Date.now()) / 86400000) : null;
  const used = submitted && m.startedAt ? Math.round((Date.parse(m.submittedAt) - Date.parse(m.startedAt)) / 60000) + '분' : '—';
  const limit = `${t.minutes / 60}시간`;
  const left = m ? remaining(m.startedAt, t.minutes) : null;
  const v = { status, step, writing: status === '진행 중' };
  // 상태 글자: 진행 중은 「마감 D-n」 이 곧 상태 (가까우면 주황 · 빨강) · 공개 예정은 공개 날짜
  v.label = status === '진행 중' && dleft != null ? (dleft > 0 ? `마감 D-${dleft}` : '오늘 마감') : status === '공개 예정' ? `공개 예정 ${mdhm(t.openAt)}` : status;
  v.labelColor = status === '진행 중' && dleft != null ? (dleft <= 1 ? '#E5484D' : dleft <= 3 ? '#F08C00' : '#3182F6') : ST_COLOR[status];
  if (status === '진행 중') {
    v.meta = [['제한시간', limit], ['남은 시간', left || '작성 시작 시부터'], ['작전 부대', t.unit || '—']];
    v.note = m ? `${step.n}단계 ${step.name} 작성 중 · 산출물 ${have} / ${req} · 도/서식 ${(m.kinds || []).filter((k) => k !== 'enemy').length} / ${STUDENT_LAYERS.length}` : '작성 전';
    v.actions = m ? [['교관에게 질문', path('QnA')], ['처음부터 보기', path('Main')], [`이어서 작성 · ${step.n}단계`, path(step.screen), true]] : [['교관에게 질문', path('QnA')], ['작성 시작 · 1단계', path('Main'), true]];
    v.foot = '제출 후 수정 불가';
    v.primary = m ? [`이어서 작성 · ${step.name}`, path(step.screen)] : ['작성 시작 · 계획·명령수령', path('Main')];
    v.flow = 1;
  } else if (status === '공개 예정') {
    v.meta = [['공개', mdhm(t.openAt)], ['제한시간', limit], ['작전 부대', t.unit || '—']];
    v.note = '공개 전';
    v.actions = [['교관에게 질문', path('QnA')]];
    v.foot = `공개 ${mdhm(t.openAt)}`;
    v.primary = ['교관에게 질문', path('QnA')];
    v.flow = 0;
  } else if (status === '평가 대기') {
    v.meta = [['제출', mdhm(m.submittedAt)], ['소요', used], ['작전 부대', t.unit || '—']]; // 「결과 · 공개 전」 은 상태 칩과 같은 말
    v.note = '제출 완료 · 결과 공개 전';
    v.actions = [['교관에게 질문', path('QnA')], ['제출 답안 보기', path('Order'), true]];
    v.foot = '결과 공개 전';
    v.primary = ['제출 답안 보기', path('Order')];
    v.flow = 3;
  } else if (status === '평가 완료') {
    const g = t.grade;
    v.meta = [['제출', mdhm(m.submittedAt)], ['소요', used], ['등급', g ? `${g.grade} · ${g.total}점 · ${g.pass ? '합격' : '불합격'}` : '공개 안 됨']];
    v.note = `결과 공개 ${mdhm(t.releasedAt)}`;
    v.actions = [['학습자료', path('Learn')], ['제출 답안 보기', path('Order')], ['평가 결과 · 피드백', path('Result'), true]];
    v.foot = `결과 공개 ${mdhm(t.releasedAt)}`;
    v.primary = ['평가 결과 · 피드백 보기', path('Result')];
    v.flow = 4;
  } else {
    v.meta = [['마감', mdhm(t.closeAt)], ['답안', m ? '작성 중 마감' : '작성 안 함']];
    v.note = '미제출 · 마감';
    v.actions = m ? [['작성한 답안 보기', path('Order')]] : [];
    v.foot = '미제출 · 마감';
    v.primary = m ? ['작성한 답안 보기', path('Order')] : null;
    v.flow = 2;
  }
  v.steps = STEP.map((n, i) => {
    const p = prog[i];
    const s = p && p.req > 0 && p.have >= p.req ? 'done' : v.writing && m && i + 1 === step.n ? 'active' : 'todo';
    return { name: n, bar: s === 'done' ? '#3182F6' : s === 'active' ? '#FFBD51' : '#F2F4F6', fg: s === 'todo' ? '#8B95A1' : '#191F28' };
  });
  // 카드의 회색 상태 줄 없음 — 상태는 칩 하나, 진행은 단계 막대로 (모바일 검수 2026-10-30: 같은 상태를 세 번 말했고, 세로 화면에서 「n단계 … 작성 중 · 산출물 · 도/서식」 이 세 줄로 접혀 잘렸다)
  v.note = '';
  return v;
}

// 교관 공지 · 알림 from the tasks, newest first
function notices(tasks) {
  const out = [];
  for (const t of tasks) {
    const tag = `[${t.code}]`;
    if (t.status === 'scheduled') out.push({ text: `${tag} ${t.title} · 공개 예정 ${mdhm(t.openAt)}`, at: t.openAt, future: true });
    else if (t.openAt) out.push({ text: `${tag} ${t.title} · 공개 · 제한시간 ${t.minutes / 60}시간`, at: t.openAt });
    if ((t.status === 'closed' || t.status === 'released') && t.closeAt) out.push({ text: `${tag} 작성 마감`, at: t.closeAt });
    if (t.status === 'released' && t.releasedAt) out.push({ text: `${tag} 평가 결과 공개`, at: t.releasedAt, good: true });
    if (t.questions?.answered) out.push({ text: `${tag} 질문 답변 ${t.questions.answered}건`, at: null });
  }
  return out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}
function when(iso, now) {
  if (!iso) return '';
  const d = new Date(iso);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  return diff === 0 ? hhmm(iso) : diff === 1 ? '어제' : mdhm(iso).slice(0, 5);
}

// 카드의 타입 태그 (네모) · 상태 (색 글자) — 교관 홈과 같은 규칙 (gen 요소 span#27 · span#30, 카드 순서 = shown)
const cardEl = (shown, base) => (k, idx) => {
  const it = idx && shown[idx[0]];
  if (k === 'span#27' && it) return { style: { height: 24, padding: '0 8px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: it.t.type === 'def' ? '#C9E2FF' : '#FFD4D6', color: it.t.type === 'def' ? '#194AA6' : '#A51926', display: 'inline-flex', alignItems: 'center', flex: 'none' } };
  if (k === 'span#30' && it) return { style: { padding: 0, fontSize: 15, fontWeight: 700, background: 'transparent', color: it.v.labelColor, whiteSpace: 'nowrap' } };
  return base(k, idx);
};

const Wired = wire(GenStudentHome, (self) => {
  const c = self.context;
  const s = self.state;
  const tasks = c.tasks || [];
  const all = tasks.map((t) => ({ t, v: view(t) }));
  const selId = all.some((x) => x.t.id === s.selId) ? s.selId : (all.find((x) => x.v.status === '진행 중') || all[0])?.t.id;
  const cur = all.find((x) => x.t.id === selId);
  const shown = all.filter((x) => s.f === '전체' || x.v.status === s.f);
  const count = (k) => all.filter((x) => x.v.status === k).length;
  const writing = all.find((x) => x.v.status === '진행 중' && x.t.mine);
  const pend = pendingCount(all.filter((x) => x.t.mine?.id).map((x) => x.t.mine.id));
  // header links: the selected task's page, else the first task that has one
  const linkTo = (ok, screen) => { const x = cur && ok(cur) ? cur : all.find(ok); return x ? { href: `/s/${x.t.id}/${screen}` } : { href: '#', 'aria-disabled': true, onClick: (e) => e.preventDefault(), style: { height: 44, padding: '0 14px', boxSizing: 'border-box', borderRadius: 10, display: 'flex', alignItems: 'center', fontSize: 14, fontWeight: 500, textDecoration: 'none', color: '#6B7684', background: 'transparent', border: '1px solid #E5E8EB', cursor: 'default' } }; };
  const nl = notices(tasks);
  const unread = nl.filter((n) => n.at && !n.future && n.at > c.seen).length;
  return {
    tiles: [
      { label: '진행 중', value: String(count('진행 중')), color: '#E45600' },
      { label: '공개 예정', value: String(count('공개 예정')), color: '#333D4B' },
      { label: '평가 완료', value: String(count('평가 완료')), color: '#027648' },
      { label: writing ? `남은 시간 (${writing.t.code})` : '남은 시간', value: writing ? remaining(writing.t.mine.startedAt, writing.t.minutes).slice(0, 5) : '—', color: '#191F28' }
    ],
    flowTask: cur ? `[${cur.t.code}] ${cur.t.title}` : '과제 없음',
    flow: FLOW.map((f, i) => {
      const st = !cur ? 'todo' : i < cur.v.flow ? 'done' : i === cur.v.flow ? 'active' : 'todo';
      return { n: i + 1, name: f[0], who: f[1], bg: st === 'active' ? '#E8F3FF' : 'transparent', dotBg: st === 'done' ? '#3182F6' : st === 'active' ? '#FFBD51' : '#FFFFFF', dotFg: st === 'done' ? '#FFFFFF' : '#191F28', dotBd: st === 'done' ? '#3182F6' : st === 'active' ? '#FFBD51' : '#D1D6DB' };
    }),
    filters: FILTERS.map((n) => ({ name: n === '전체' ? `전체 ${all.length}` : `${n} ${count(n)}`, pick: () => self.setState({ f: n }), bg: s.f === n ? '#191F28' : '#FFFFFF', fg: s.f === n ? '#FFFFFF' : '#191F28', bd: s.f === n ? '#191F28' : '#D1D6DB', fw: s.f === n ? '700' : '500' })),
    tasks: shown.map(({ t, v }) => {
      const on = t.id === selId;
      return {
        code: t.code, type: t.type === 'def' ? '방어' : '공격', name: t.title, status: v.label, chipBg: 'transparent', chipFg: v.labelColor,
        typeBg: t.type === 'def' ? '#C9E2FF' : '#FFD4D6', typeFg: t.type === 'def' ? '#194AA6' : '#A51926',
        border: on ? '2px solid #3182F6' : '1px solid #E5E8EB',
        pick: () => self.setState({ selId: t.id }),
        meta: v.meta.map(([k, val]) => ({ k, v: val })),
        steps: v.steps,
        note: v.note, noteColor: v.status === '진행 중' ? '#C24700' : '#4E5968',
        // 단추 단계 (교관 화면과 같은 규칙): 다음 할 일로 가는 단추 = 연한 파랑 · 나머지 = 회색 채움 (꽉 찬 파랑은 저장 · 제출만)
        actions: v.actions.map(([name, href, p]) => ({ name, href, fw: p ? '700' : '600', bg: p ? '#E8F3FF' : '#F2F4F6', fg: p ? '#1B64DA' : '#333D4B', bd: p ? '#E8F3FF' : '#F2F4F6' }))
      };
    }),
    notices: nl.slice(0, 5).map((n) => ({ text: n.text, time: n.future ? '예정' : when(n.at, c.now), dot: n.at && !n.future && n.at > c.seen ? '#F57800' : n.good ? '#3182F6' : '#8B95A1' })),
    footNote: c.error ? c.error : cur ? cur.v.foot : c.tasks ? '배정된 과제 없음' : '불러오는 중…',
    primaryLabel: cur?.v.primary?.[0] || '', primaryHref: cur?.v.primary?.[1] || '#',
    $t: texts({
      '학생장교 모드 · 00기 1반 · 학생 03': `학생장교 모드 · ${c.user.name} · ${c.user.serial}`,
      '동기화됨': pend ? `동기화 대기 ${pend}건` : c.online ? '동기화됨' : '연결 끊김', // 단말에만 있는 답안 변경 (로그인 화면의 단말 상태 칸을 여기로 — 교관 2026-11-01)
      '읽지 않음 2': `읽지 않음 ${unread}`
    }),
    $el: cardEl(shown, els({
      'section:요약': { hidden: true }, // 숫자 타일 — 필터 칩의 수와 겹친다 (교관 2026-10-30 「상단 혼잡」)
      'section:과제 진행 흐름': { hidden: true }, // 늘 같은 설명 — 카드의 단계 막대로 충분
      'section:과제 목록': { className: 'home-grid' }, // 가로: task cards in two columns
      // 교관 공지 · 알림: 본문 카드 대신 머리줄 「알림」 단추 하나 → 누르면 목록 (교관 2026-10-30 「알림은 탑바에 버튼 하나 놓고 해야」)
      'section:교관 공지': { hidden: true },
      // 탑바의 평가 결과 · 학습자료 · 도/서식 보관함은 과제별 화면 — 어느 과제인지 애매해 카드의 단추로만 간다 (교관 2026-10-29 「메인 탑바도 저게 맞나」);
      // 「내 과제」 칩도 제목과 겹쳐 뺀다
      'a:내 과제': { hidden: true },
      'a:평가 결과': { hidden: true },
      'a:학습자료': { hidden: true },
      'a:도/서식 보관함': { hidden: true },
      // 꼬리줄 (제출 후 수정 불가 · 작성 시작): 카드마다 작성 시작 · 이어서 작성 단추가 있어 중복 — 목록만 가린다 (교관 2026-10-29 「메인 화면에 이거 필요해」)
      'footer#49': { hidden: true },
      // 머리줄 시각 · 동기화 상태: 시각은 태블릿 상태 표시줄 · 카드의 남은 시간으로 충분해 뺀다 (교관 첫 화면과 같게),
      // 동기화는 문제가 있을 때만 (동기화 대기 n건 · 연결 끊김) — 정상일 때 「동기화됨」 은 늘 같은 말 (2026-11-11)
      'span#7': { hidden: true },
      'span#8': c.online && !pend ? { hidden: true } : undefined,
      'span#9': c.online && !pend ? undefined : { style: { width: 7, height: 7, borderRadius: '50%', background: '#F57800' } },
      // the prototype's how-to lines (선택한 과제 기준 · 과제를 누르면 흐름과 안내가 바뀝니다)
      'span#16': { style: { display: 'none' } },
      'span#24': { style: { display: 'none' } },
      'a#51': cur?.v.primary ? undefined : { style: { display: 'none' } }
    })),
    $after: (key) => (key === 'div#6' ? [
      <div key="bell" style={{ position: 'relative', flex: 'none' }}>
        <button type="button" aria-haspopup="dialog" aria-expanded={!!s.bell} onClick={() => self.setState({ bell: !s.bell, read: true })} aria-label={`알림${unread && !s.read ? ` · 읽지 않음 ${unread}` : ''}`}
          style={{ height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #D1D6DB', background: s.bell ? '#E8F3FF' : 'transparent', color: '#191F28', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          알림{unread > 0 && !s.read && <b style={{ minWidth: 20, height: 20, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999, background: '#F57800', color: '#191F28', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{unread}</b>}
        </button>
        {s.bell && <>
          <div onClick={() => self.setState({ bell: false })} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div role="dialog" aria-label="교관 공지 · 알림" style={{ position: 'absolute', top: 52, right: 0, zIndex: 41, width: 'min(420px, calc(100vw - 32px))', maxHeight: '60vh', overflowY: 'auto', background: '#FFFFFF', color: '#191F28', border: '1px solid #E5E8EB', borderRadius: 16, boxShadow: '0 8px 24px rgba(0,0,0,0.2)', padding: '10px 14px', display: 'flex', flexDirection: 'column' }}>
            <b style={{ fontSize: 14, padding: '2px 0 8px' }}>교관 공지 · 알림</b>
            {nl.length ? nl.map((n, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderTop: i ? '1px solid #E5E8EB' : 'none' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: n.at && !n.future && n.at > c.seen ? '#F57800' : n.good ? '#3182F6' : '#8B95A1' }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, wordBreak: 'keep-all' }}>{n.text}</span>
                <span style={{ flex: 'none', fontSize: 12, color: '#4E5968', fontFamily: "'IBM Plex Mono', monospace" }}>{n.future ? '예정' : when(n.at, c.now)}</span>
              </div>
            )) : <span style={{ fontSize: 13, color: '#4E5968', padding: '8px 0' }}>알림 없음</span>}
          </div>
        </>}
      </div>,
      <button key="logout" onClick={c.logout} style={{ height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 13, cursor: 'pointer' }}>로그아웃</button>
    ] : null)
  };
}, () => ({ f: '전체', selId: null, bell: false, read: false }));

export default function StudentHome({ user, onLogout }) {
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(new Date());
  // 읽지 않음: notices newer than the previous visit
  const [seen] = useState(() => { let s = ''; try { s = localStorage.getItem(SEEN(user.id)) || ''; } catch { /* storage blocked */ } return s || new Date(Date.now() - 86400000).toISOString(); });
  useEffect(() => { try { localStorage.setItem(SEEN(user.id), new Date().toISOString()); } catch { /* storage blocked */ } }, [user.id]);
  const load = () => api.get('/tasks').then((r) => { setTasks(r); setError(''); setOnline(true); }).catch((e) => { setError(e.message); setOnline(false); setTasks((x) => x || []); });
  useEffect(() => { load(); const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  useLive(() => { clearTimeout(StudentHome.t); StudentHome.t = setTimeout(load, 300); });
  const ctx = { user, tasks, error, online, now, seen, logout: onLogout };
  return <ScreenCtx.Provider value={ctx}><div className="screen"><Wired /></div></ScreenCtx.Provider>;
}
