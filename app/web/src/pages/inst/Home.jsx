// 교관 첫 화면 (과제 현황) · 전체 과제 (/i/tasks) — 학생 첫 화면은 pages/student/Home.jsx (같은 틀), 고르는 것은 pages/Home.jsx
//   과제 단계 순서 (STAGES): 출제 중 › 공개 예정 › 공개 중 › 평가 중 › 평가 완료 — 단계 막대 · 카드 순서 · 카드의 작은 단계 표시 · 단계마다 주 단추
//     (이어서 출제 · 공개 설정 · 응시 현황 · 평가하기 → 결과 공개 · 결과 보기 (pages/inst/Stats.jsx) — 카드 주 단추 · 목록 줄 단추가 같다 (stageAction)); 「+ 새 과제 출제」; 학생에게 열리기 전이면 「삭제」
import { ask as askDlg } from '../Dialog.jsx';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { C, font, mono, TYPE, STATUS, Notice, Frame, S2, QCount, Loading } from '../ui.jsx';
import { Brand, TopBtn, Profile, ICON } from '../TopBar.jsx';
import { StateLabel, TitleRow, HeroRow, linkBtn, fig, Pager, span, dateOf, daysLeft } from '../TaskParts.jsx';

// 상단 바 (공용 부품 pages/TopBar.jsx · 사용자 2026-11-12 「정렬이 별로」 → 「설정 · 로그아웃은 내 이름 누르면 드롭다운으로」):
//   왼쪽 로고 · 화면 제목 / 오른쪽 「질문 답변」 (답변 대기 숫자) · 내 이름 단추 (첫 글자 · 이름 · 교관 ▾) → 메뉴: 이름 · 아이디 / 루브릭 · 학생 명단
//   / 로그아웃. 바깥을 누르거나 Esc 로 닫힌다. 스크롤 칸 안에 붙어 (sticky) 아래 카드와 좌우 끝이 같다
function Header({ user, onLogout, title, nav, qOpen = 0 }) {
  // 비밀번호 찾기 요청은 관리자 콘솔이 받는다 — 교관 메뉴에 숫자 없음 (사용자 2026-11-16 「교관에 학생 명단에 비밀번호 찾기 요청이 왜 있냐고」)
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 30, borderBottom: '1px solid #E5E8EB', background: '#FFFFFF', color: '#191F28', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', gap: 4 }}>
      <Brand title={title} inst />
      {/* 모든 과제의 질문 한곳에 (사용자 2026-11-11 「질문 한번에 보는 곳 필요」) — 숫자 = 답변 대기 */}
      <TopBtn icon={ICON.question} label="질문 답변" count={qOpen} onClick={() => nav('/i/questions')} />
      {/* 이름 메뉴: 루브릭 · 학생 명단 (화면 하나씩) */}
      <Profile user={user} role="교관" onLogout={onLogout} items={[
        { label: '루브릭', icon: ICON.settings, onClick: () => nav('/i/settings/rubrics') },
        { label: '학생 명단', icon: ICON.people, onClick: () => nav('/i/settings/students') }
      ]} />
    </header>
  );
}

// 상태 글자 (카드 · 목록 같은 규칙): 단계 이름 + 아래 작은 글자 (마감 D-n · 날짜) — [글자, 색, 날짜 풀이, 작은 글자, 급함]
export function taskState(t) {
  const st = t.status;
  const dleft = st === 'open' && t.closeAt ? daysLeft(t.closeAt) : null;
  // 상태 글자 = 단계 이름 (STAGES — 과제 목록 태그와 같은 말 · 사용자 2026-11-13 「출제 - 채점 등등의 단계」: 카드는 「마감 D-1」 「마감」,
  //   목록 태그는 「진행 중」 「채점」 이라 서로 달랐다). 남은 날 · 날짜는 그 아래 작은 글자로
  const txt = (STAGES.find(([k]) => k === st) || STAGES[0])[1];
  // 색 = 단계 하나에 하나 (ui.jsx STATUS 머리말) — 마감 임박은 색 대신 아래 작은 글자를 굵게 (StateLabel 다섯째 값)
  const col = st === 'open' ? S2.blue : st === 'closed' ? S2.orange : st === 'released' ? S2.green : st === 'scheduled' ? S2.purple : S2.sub;
  const tip = [t.openAt && `시작 ${mdhm(t.openAt)}`, t.closeAt && `마감 ${mdhm(t.closeAt)}`, t.releasedAt && `결과 공개 ${mdhm(t.releasedAt)}`].filter(Boolean).join(' · ');
  const small = st === 'open' && t.closeAt ? `${dleft > 0 ? `마감 D-${dleft}` : '오늘 마감'} · ${dateOf(t.closeAt)}`
    : st === 'closed' && t.closeAt ? `${dateOf(t.closeAt)} 마감` : st === 'released' && t.releasedAt ? `${dateOf(t.releasedAt)} 결과 공개`
      : st === 'scheduled' && t.openAt ? `${dateOf(t.openAt)} 공개` : '';
  return [txt, col, tip, small, st === 'open' && dleft != null && dleft <= 1];
}
const StateText = ({ t, ...rest }) => <StateLabel s={taskState(t)} {...rest} />;

// 과제 단계 (사용자 2026-11-12 「출제 중 - 공개 전 - 마감 후 답안 채점 - 채점 완료 후 통계 순서로」): 첫 화면 단계 막대 · 카드 순서 · 카드의 작은 단계 표시
// 상태 · 단추 (사용자 2026-11-15 「교관 화면 상태값 정리」 — 상태 | 리스트 버튼): 출제 중 = 이어서 출제 · 공개 중 = 응시 현황 · 평가 중 = 평가하기 · 평가 완료 = 결과 보기
//   (공개 예정은 표에 없어 그대로 — 공개 설정). 마지막 단계 = 결과를 공개한 과제 — 「결과 공개」 는 단추 이름으로만 (사용자 2026-11-12 「결과공개 탭과 결과공개 버튼이 충돌」)
export const STAGES = Object.entries(STATUS).map(([k, [n]]) => [k, n]); // 단계 이름은 ui.jsx STATUS 한 곳 (과제 목록 태그와 같은 말)
// 단계마다 단추 하나 [가는 화면, 이름] — 카드 주 단추와 목록 줄 단추가 같이 쓴다
//   응시 현황 = 답안 목록 화면 (제출 · 미제출 · 채점 상태 — 먼저 낸 답안은 거기서 채점) · 평가 중인데 다 채점했으면 남은 일은 결과 공개 하나
export const stageAction = (t) => {
  const c = t.counts || {}, st = t.status;
  return st === 'draft' ? ['Author', '이어서 출제']
    : st === 'scheduled' ? ['Author?step=4', '공개 설정'] // 공개 시각을 바꾸는 곳 = 출제 4단계 배포
      : st === 'open' ? ['InstQueue', '응시 현황']
        : st === 'closed' ? ((c.ungraded || 0) + (c.second || 0) + (c.grading || 0) > 0 ? ['InstQueue', '평가하기'] : ['Release', '결과 공개'])
          : ['Stats', '결과 보기'];
};
const stageOf = (t) => STAGES.findIndex(([k]) => k === t.status);

// 과제 카드 — 모든 단계가 같은 틀 (사용자 2026-11-11 「카드 크기도 안맞네」 · 「옵션은 왜 위치도 다르냐」):
//   제목 줄 (타입 · 제목 · 단계 표시 · 상태) → 큰 글자 + 주 단추 하나 → (막대) → 아래 도구 줄 (왼쪽 도구 · 오른쪽 끝 「⋯」, 모든 카드 같은 자리).
//   카드는 같은 줄에서 높이가 같고 (.now-grid stretch), 아래 도구 줄은 늘 바닥에 붙는다 (marginTop auto).
//   단계마다 (큰 글자 · 주 단추 · 막대):
//     출제 중   비어 있는 항목 · 이어서 출제 · —                   공개 예정  n일 뒤 공개 · 공개 설정 · —
//     공개 중   제출 n / m명 · 응시 현황 (회색) · 제출률              평가 중    미채점 n · 2차 필요 · 채점 중 · 모두 채점함 · 평가하기 → 결과 공개 · 채점률
//     평가 완료  평균 점수 (통계) · 결과 보기 · —
//   주 단추는 모든 카드 같은 색 (연한 파랑 S2.tint · 48px — U8 2026-11-20: 같은 줄 카드끼리 단추 색이 달라 어색했다. 2026-11-12 「두 단계 단추」 를 바꿈).
//   급한 정도는 큰 숫자 색 (주황 · 빨강) 으로만
function NowCard({ t, nav, onDeleted }) {
  const c = t.counts || {}, st = t.status, i = stageOf(t);
  const sub = c.submitted || 0, done = c.done || 0, ung = c.ungraded || 0, sec = c.second || 0, total = c.total ?? 0;
  const q = t.questions || {};
  const go = (path) => nav(`/i/${t.id}/${path}`);
  const [err, setErr] = useState('');
  const [stat, setStat] = useState(null); // 결과 공개 카드: 평균 · 합격 (GET /tasks/:id/stats)
  useEffect(() => { if (st === 'released') api.get(`/tasks/${t.id}/stats`).then(setStat).catch(() => {}); }, [t.id, st]);
  const target = fig('대상', t.targetClassNames?.length ? t.targetClassNames.join(', ') : t.targets?.length ? `${t.targets.length}명` : '전체 학생');
  const limit = fig('제한시간', t.minutes ? `${t.minutes / 60}시간` : '—');
  const of = (a, b) => <>{a}<span style={{ fontWeight: 500, color: S2.sub }}>/{b}</span></>;
  const primary = stageAction(t);
  let hero, caption, bar = null;
  if (st === 'draft') {
    // 시나리오명은 과제명과 하나로 (사용자 2026-11-12 「과제명과 훈련시나리오명을 달리해야 해??」 → ㅇㅇ) — 배포도 막지 않는 칸이 경고만 띄웠다
    // 빠진 필수 항목 = 서버 출제 점검 (배포 단계와 같은 기준 — t.missing). 다 됐으면 주 단추가 「배포」 (출제 4단계로) — 「공개할 준비 완료」 인데 「출제 계속」 이었다 (사용자 2026-11-13)
    // 출제 흐름 (사용자 2026-11-13): ① 문제 만들기 (과제 · 문제지 · 채점 기준) → ② 모범답안 → 배포 확인 · 최종 배포. 배포는 출제의 마지막
    //   동작이라 카드에는 「출제 계속」 하나만 (「배포는 이미 누르고 과제 출제가 끝나는데 과제 현황에 왜 배포」) — 큰 글자는 지금 어디까지 왔는지
    const miss = t.missing || [];
    const keyMiss = miss.includes('모범답안'), probMiss = miss.filter((x) => x !== '모범답안');
    hero = probMiss.length ? [null, `문제 만들기 · 미입력 ${probMiss.length}개`, S2.sub] : keyMiss ? [null, '모범답안 작성 중', S2.sub] : [null, '배포 확인만 남음', S2.green];
    caption = [limit, target]; // 「학생 비공개 · 배포 전」 칸 없음 — 출제 중이면 당연한 말이었다 (사용자 2026-11-18 「출제 중이니 당연하지.. 이거 대체뭐지?」)
  } else if (st === 'scheduled') {
    const dd = t.openAt ? daysLeft(t.openAt) : null;
    hero = [null, dd > 1 ? `${dd}일 뒤 공개` : dd === 1 ? '내일 공개' : '곧 공개', S2.purple];
    caption = [fig('공개', dateOf(t.openAt) || '—'), limit, target];
  } else if (st === 'open') {
    // 먼저 낸 답안은 마감 전에도 채점할 수 있다 — 미채점은 작은 글자로만 (채점은 다음 단계의 일)
    hero = [sub, `/ ${total}명 제출`, S2.blue];
    caption = [fig('미제출', `${Math.max(0, total - sub)}명`), ung ? fig('미채점', ung, S2.orange) : null, sec ? fig('2차 필요', sec, S2.orange) : null].filter(Boolean); // 빨강은 미제출만 (상태 색 — 검수 2026-11-18)
    bar = [total ? Math.round((sub / total) * 100) : 0, `제출 ${sub} / 대상 ${total}`];
  } else if (st === 'closed') {
    hero = ung ? [ung, '미채점', S2.orange] : sec ? [sec, '2차 채점 필요', S2.red] : c.grading ? [c.grading, '채점 중', S2.orange] : [null, sub ? '모두 채점함' : '제출 없음', sub ? S2.green : S2.sub];
    caption = [fig('채점', of(done, sub)), fig('미제출', `${Math.max(0, total - sub)}명`, total - sub > 0 ? S2.orange : null), sec && hero[1] !== '2차 채점 필요' ? fig('2차 필요', sec, S2.red) : null,
      c.review ? fig('협의 필요', c.review, S2.red) : null, c.sampleLeft ? fig('표본 2차 남음', c.sampleLeft) : null].filter(Boolean); // 2차 표본 · 1차 · 2차 차이는 알리기만 (결과 공개를 막지 않는다)
    bar = [sub ? Math.round((done / sub) * 100) : 0, `채점 완료 ${done} / 제출 ${sub}`];
  } else {
    const sc = stat?.score;
    hero = sc ? [sc.avg, '평균 점수', S2.ink] : [null, '평가 완료', S2.green];
    caption = sc ? [fig('최고', sc.max), fig('최저', sc.min)] /* 합격 수 뺌 — 점수만 (사용자 2026-11-18 「그냥 점수지」) */ : [fig('제출', of(sub, total))];
  }
  // 아래 도구 = 모든 카드 같은 두 개: 질문 답변 (출제 중 빼고) · 학습자료 (진행 중부터) — 통계 · 답안 목록은 뺐다 (사용자 2026-11-12 「통계랑 답안목록은 왜 아래에」:
  //   카드마다 아래 줄이 달랐다. 답안 목록 = 답안 채점 화면 · 통계 = 완료 카드 주 단추 · 결과 공개 화면 오른쪽 위)
  const tools = [
    st !== 'draft' && <button key="q" type="button" style={linkBtn} onClick={() => go('QnA')}>질문 답변<QCount total={q.total || 0} open={q.open || 0} /></button>,
    i >= 2 && (c.done || 0) > 0 && <button key="l" type="button" style={linkBtn} onClick={() => go('InstLearn')}>학습자료</button>, // 채점 마친 답안이 있어야 학습자료 후보가 있다 (사용자 2026-11-18 「쓸데없는 상태값을 보유하고 있는 메뉴들」)
    st === 'released' && <button key="r" type="button" style={linkBtn} onClick={() => go('Release')}>공개 설정</button> // 공개 뒤 공개 항목 고치기 (점검 2026-11-20 Q-32)
  ].filter(Boolean);
  // 「⋯」: 출제 중 · 공개 예정 = 삭제 (학생에게 열리기 전) · 공개 중 = 지금 마감하기 (마감 시각 전에 끝낼 때) · 그 뒤 = 없음 (자리는 비워 둔다)
  const menu = st === 'draft' || st === 'scheduled' ? { onDelete: () => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message)), ask: `[${t.code}] ${t.title}\n지울까요? 되돌릴 수 없습니다.` }
    : st === 'open' ? { items: [['지금 마감하기', () => go('Release')]] } : null;
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }}>
      <TitleRow t={t} right={<StateText t={t} />} />
      <HeroRow hero={hero} caption={caption} action={<button type="button" style={S2.tint({ height: 48, padding: '0 20px', fontSize: 16, fontWeight: 700 })} onClick={() => go(primary[0])}>{primary[1]}</button>} />
      {bar && <div title={bar[1]} style={{ height: 6, borderRadius: 3, background: '#F2F4F6', overflow: 'hidden' }}><div style={{ width: `${bar[0]}%`, height: '100%', background: S2.blue }} /></div>}
      {err && <Notice kind="error">{err}</Notice>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        {tools}
        <span style={{ flex: 1 }} />
        {menu ? <CardMenu style={{ height: 36, minWidth: 36, padding: 0 }} title={`[${t.code}] ${t.title}`} items={menu.items} onDelete={menu.onDelete} ask={menu.ask} /> : <span style={{ height: 36 }} />}
      </div>
    </section>
  );
}

// 2차 채점 요청 카드 (사용자 2026-11-20 「2차 채점을 할 일에 올려줘」): 할 일 카드 (NowCard) 와 같은 틀 · 같은 줄 높이 · 같은 주 단추.
//   다른 교관이 이 답안들의 2차를 맡긴 과제 (secondOnly) 중 남은 답안이 있는 것만 — 끝난 요청은 과제 목록에만 (「2차 채점 완료」).
//   출제 · 질문 · 학습자료는 출제 교관 몫이라 아래 도구 없이 진행 글자만
function SecondCard({ t, nav }) {
  const n = t.secondOnly.n || 0, left = t.secondOnly.left || 0, done = Math.max(0, n - left);
  const tag = <span style={{ flex: 'none', padding: '3px 8px', borderRadius: 6, background: '#FFF3E0', color: S2.orange, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>2차 채점 요청</span>;
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }} aria-label={`[${t.code}] 2차 채점 요청`}>
      <TitleRow t={t} right={tag} />
      <HeroRow hero={[left, '남은 답안', S2.orange]} caption={[fig('요청', t.instructor || '—'), t.closeAt ? fig('마감', dateOf(t.closeAt)) : null].filter(Boolean)}
        action={<button type="button" style={S2.tint({ height: 48, padding: '0 20px', fontSize: 16, fontWeight: 700 })} onClick={() => nav(`/i/${t.id}/InstQueue`)}>2차 채점</button>} />
      <div title={`2차 채점 완료 ${done} / 맡은 답안 ${n}`} style={{ height: 6, borderRadius: 3, background: '#F2F4F6', overflow: 'hidden' }}><div style={{ width: `${n ? Math.round((done / n) * 100) : 0}%`, height: '100%', background: S2.blue }} /></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto', minHeight: 36 }}>
        <span style={{ fontSize: 13, color: S2.sub }}>{done} / {n} 완료</span>
      </div>
    </section>
  );
}

// 과제 목록 — 과제가 100개 넘게 쌓여도 같은 모양 (사용자 「과제 출제한게 100개가 넘게 쌓이면 너 메인 화면 어쩔거야」):
//   홈 = 최근 과제 5개 (compact) + 「전체 과제 n개 보기 ›」 · 전체 과제 화면 (/i/tasks) = 상태 · 유형 · 기간 필터 · 번호 · 제목 검색 · 최신 순 · 20줄씩 · 줄인 페이지 번호
// 칸 폭 = 내용에 맞춤 (상태 「11-18 09:10 결과 공개」 · 기간 「11-18 ~ 11-23」 · 제출 「24/29」 · 질문 「4 · 대기 2」) — 남는 폭은 과제명에 (사용자 2026-11-18 「각 열마다 폭..」)
const LIST_COLS = 'minmax(0, 1fr) 136px 104px 56px 96px 112px 44px'; // 과제 · 상태 · 기간 · 제출 · 질문 (전체 · 답변 대기) · 단추 (stageAction) · ⋯
const PERIODS = [['', '전체 기간'], ['30', '최근 1개월'], ['90', '최근 3개월'], ['year', '올해']];
function TaskList({ tasks, nav, onDeleted, compact = false, initial = '' }) {
  const [f, setF] = useState(initial);
  const [type, setType] = useState('');
  const [period, setPeriod] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [err, setErr] = useState('');
  // 단계 이름은 첫 화면과 같게 (출제 중 · 공개 예정 · 공개 중 · 평가 중 · 평가 완료) + 「2차 채점」 (다른 교관이 맡긴 과제 — U7 수정 2026-11-20). 단계 태그는 내 과제만 센다
  const FIL = [['', '전체'], ...STAGES, ['second', '2차 채점']];
  const inF = (t, k) => (k === 'second' ? !!t.secondOnly : !t.secondOnly && t.status === k);
  const secLeft = (t) => (t.secondOnly ? t.secondOnly.left || 0 : 0);
  const qq = q.trim().toLowerCase();
  const since = period === 'year' ? new Date(new Date().getFullYear(), 0, 1).toISOString() : period ? new Date(Date.now() - Number(period) * 86400000).toISOString() : '';
  const rows = tasks.filter((t) => (!f || inF(t, f)) && (!type || t.type === type) && (!since || String(t.openAt || t.createdAt || '') >= since)
    && (!qq || `${t.code} ${t.title}`.toLowerCase().includes(qq))).sort((a, b) => (compact ? (secLeft(b) > 0) - (secLeft(a) > 0) : 0) || String(b.openAt || '9999').localeCompare(String(a.openAt || '9999')) || b.id - a.id); // 홈 5줄은 남은 2차 채점을 맨 위에 고정 · 그 아래 최신 순 = 시작일 (출제 중 = 맨 위) — id 순은 옛 과제를 나중에 넣으면 위로 왔다
  const PER = compact ? 5 : 20, pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(page, pages - 1);
  const shown = rows.slice(pg * PER, pg * PER + PER);
  const sel = { height: 40, padding: '0 12px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 15, fontFamily: font };
  return (
    <section aria-label={compact ? '과제 목록' : '전체 과제'} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 단계 태그 = 이 목록을 거른다 — 첫 화면 맨 위에 있던 것을 목록으로 (사용자 2026-11-13 「저 태그는 밑에 리스트에 있어야 하지 않나」) */}
      {compact && <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700 }}>과제 목록</h2>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span role="group" aria-label="단계" style={S2.segBox()}>{FIL.map(([k, n]) => { const cnt = k ? tasks.filter((t) => inF(t, k)).length : tasks.length; if (k && !cnt) return null;
            return <button key={k || 'all'} type="button" aria-pressed={f === k} style={S2.seg(f === k)} onClick={() => { setF(k); setPage(0); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{cnt}</span></button>; })}</span>
          <span style={{ flex: 1 }} />
          {compact ? <button type="button" style={linkBtn} onClick={() => nav(`/i/tasks${f ? '?status=' + f : ''}`)}>{f ? `${FIL.find(([k]) => k === f)[1]} ${rows.length}개` : `전체 과제 ${tasks.length}개`} 모두 보기 ›</button> : <>
          <select aria-label="유형" value={type} onChange={(e) => { setType(e.target.value); setPage(0); }} style={sel}><option value="">공격 · 방어</option><option value="atk">공격</option><option value="def">방어</option></select>
          <select aria-label="기간" value={period} onChange={(e) => { setPeriod(e.target.value); setPage(0); }} style={sel}>{PERIODS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          <input aria-label="과제 검색" placeholder="번호 · 제목 검색" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ ...sel, width: 200, boxSizing: 'border-box' }} />
          </>}
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      <div role="table" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
        <div role="row" className="tl-row tl-inst" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
          <span>과제</span><span>상태</span><span>기간</span><span>제출</span><span>질문</span><span /><span />{/* 칸 머리 · 값 모두 왼쪽 맞춤 (제출 · 질문만 오른쪽이었다 — 사용자 2026-11-18) · 과제명은 전체 (감김) */}
        </div>
        {shown.map((t, i) => {
          const [tl, tbg, tfg] = TYPE[t.type], live = t.status !== 'draft' && t.status !== 'scheduled';
          // 2차를 맡은 과제 (U7 수정): 상태 = 2차 진행 · 제출 = 맡은 답안 중 마친 수 · 질문 · 「⋯」 없음 (출제 교관 몫) · 줄 · 단추 = 답안 목록 (2차)
          if (t.secondOnly) {
            const n = t.secondOnly.n || 0, left = t.secondOnly.left || 0, go2 = () => nav(`/i/${t.id}/InstQueue`);
            return (
              <div key={'s' + t.id} role="row" className="tl-row tl-inst" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
                <button type="button" onClick={go2} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, minHeight: 56, padding: '8px 0', border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                  <span style={S2.tag(tbg, tfg)}>{tl}</span>
                  <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                  <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{t.title}</span>
                </button>
                <span style={{ fontSize: 14, fontWeight: 700, color: left ? S2.orange : S2.green, whiteSpace: 'nowrap' }}>{left ? `2차 채점 · 남음 ${left}` : '2차 채점 완료'}</span>
                <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap' }}>{t.openAt || t.closeAt ? span(t.openAt, t.closeAt) : '—'}</span>
                <span style={{ fontSize: 14 }}>{n ? <>{n - left}<span style={{ color: S2.sub }}>/{n}</span></> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
                <span style={{ fontSize: 14, color: '#B0B8C1' }}>—</span>
                <button type="button" style={S2.soft({ height: 36, padding: '0 8px', fontSize: 14, width: '100%' })} onClick={go2}>{left ? '2차 채점' : '보기'}</button>
                <span />
              </div>
            );
          }
          const c = t.counts || {}, [to, name] = stageAction(t);
          return (
            <div key={t.id} role="row" className="tl-row tl-inst" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              {/* 줄을 누르면 그 단계의 일: 출제 중 · 공개 예정 = 출제 · 진행 중 · 채점 = 답안 채점 · 완료 = 통계 (사용자 2026-11-13 「통계가 없어졌어」 —
                   완료 과제는 「지금 할 일」 카드에 안 나오고 줄은 답안 채점으로만 가서 통계로 갈 길이 없었다) */}
              <button type="button" onClick={() => nav(`/i/${t.id}/${t.status === 'released' ? 'Stats' : live ? 'InstQueue' : 'Author'}`)} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, minHeight: 56, padding: '8px 0', border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                <span style={S2.tag(tbg, tfg)}>{tl}</span>
                <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{t.title}</span>
              </button>
              <StateText t={t} size={14} align="left" list />
              {/* 기간 = 시작 ~ 마감 (날짜만) — 「공개」 는 결과 공개 · 공개 예정에만 쓴다 (사용자 「여기도 공개 저기도 공개」) */}
              <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap' }}>{span(t.openAt, t.closeAt)}</span>
              <span style={{ fontSize: 14 }}>{live ? <>{c.submitted || 0}<span style={{ color: S2.sub }}>/{c.total ?? '—'}</span></> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              {/* 질문: 누르면 그 과제의 질문 답변 — 없으면 「—」 */}
              <span style={{ fontSize: 14 }}>{t.questions?.total ? <button type="button" onClick={() => nav(`/i/${t.id}/QnA`)} style={{ border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink }}><QCount total={t.questions.total} open={t.questions.open || 0} bare /></button> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              {/* 줄 단추 = 그 단계의 일 (카드 주 단추와 같은 이름 · 같은 화면) */}
              <button type="button" style={S2.soft({ height: 36, padding: '0 8px', fontSize: 14, width: '100%' })} onClick={() => nav(`/i/${t.id}/${to}`)}>{name}</button>
              <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                {/* 지우기는 학생에게 열리기 전 (출제 중 · 공개 예정) 만 — 열린 과제는 기록이라 못 지운다 (서버도 409). 「⋯」 → 시트 → 한 번 더 확인 */}
                {!live && <CardMenu style={{ height: 36, minWidth: 36, padding: 0 }} title={`[${t.code}] ${t.title}`} ask={`[${t.code}] ${t.title}\n지울까요? 되돌릴 수 없습니다.`} onDelete={() => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message))} />}
                {/* 열린 과제 「⋯」: 답안 채점 · 통계 (마감 뒤) · 학습자료 — 줄 클릭 말고도 가는 길 */}
                {live && <CardMenu style={{ height: 36, minWidth: 36, padding: 0 }} title={`[${t.code}] ${t.title}`}
                  items={[['답안 목록', () => nav(`/i/${t.id}/InstQueue`)], ...(['closed', 'released'].includes(t.status) && (c.done || 0) > 0 ? [['통계', () => nav(`/i/${t.id}/Stats`)]] : []), ...((c.done || 0) > 0 ? [['학습자료', () => nav(`/i/${t.id}/InstLearn`)]] : []), ...(t.status === 'released' ? [['공개 설정', () => nav(`/i/${t.id}/Release`)]] : [])]} />}
              </span>
            </div>
          );
        })}
        {!shown.length && <div style={{ padding: '32px 20px', textAlign: 'center', color: S2.sub, fontSize: 15 }}>{tasks.length ? '조건에 맞는 과제 없음' : '출제한 과제 없음'}</div>}
      </div>
      {!compact && <>
        <span style={{ fontSize: 13, color: S2.sub, textAlign: 'center' }}>{rows.length}개 중 {rows.length ? pg * PER + 1 : 0}–{Math.min(rows.length, pg * PER + PER)}</span>
        <Pager page={pg} pages={pages} onPage={setPage} />
      </>}
    </section>
  );
}

// 전체 과제 화면 (/i/tasks) — 홈의 「전체 과제 n개 보기 ›」
export function InstTasks() {
  const nav = useNavigate();
  const [params] = useSearchParams(); // ?status=released — 첫 화면 「완료 과제 n개 모두 보기」
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks([]); });
  useEffect(() => { load(); }, []);
  return (
    <Frame title="전체 과제" right={<button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {err && <Notice kind="error">{err}</Notice>}
        {tasks === null ? <Loading /> : <TaskList tasks={tasks} nav={nav} onDeleted={load} initial={params.get('status') || ''} />}
      </div>
    </Frame>
  );
}

// 과제 카드 「⋯」 메뉴 (모바일 작업 시트): 삭제 → 확인 (되돌릴 수 없다)
function CardMenu({ title, ask, onDelete, style, items = [] }) {
  const [open, setOpen] = useState(0); // 0 닫힘 · 1 메뉴 · 2 삭제 확인
  return (
    <>
      <button type="button" aria-label="과제 메뉴" onClick={() => setOpen(1)} style={S2.soft({ height: 44, minWidth: 44, padding: '0 12px', fontSize: 18, fontWeight: 700, ...style })}>⋯</button>
      {open > 0 && (
        <div className="m-scrim" onClick={() => setOpen(0)}>
          <div className="m-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <div className="m-sheet-ti" style={{ whiteSpace: 'pre-line' }}>{title}</div>
            {items.map(([n, f]) => <button key={n} type="button" className="m-sheet-it" onClick={() => { setOpen(0); f(); }}>{n}</button>)}
            {/* 삭제 확인 = 공용 묻는 창 (pages/Dialog.jsx) — 시트 안에서 글만 바뀌던 것 대신 */}
            {onDelete && <button type="button" className="m-sheet-it m-danger" onClick={async () => { setOpen(0); if (await askDlg(ask, { ok: '삭제', danger: true })) onDelete(); }}>삭제</button>}
            <button type="button" className="m-sheet-it" onClick={() => setOpen(0)}>취소</button>
          </div>
        </div>
      )}
    </>
  );
}

// 교관 첫 화면 (과제 현황) — pages/Home.jsx 가 교관 계정에 보인다
//   단계 막대 (지금 할 일 | 출제 중 › 공개 예정 › 공개 중 › 평가 중 › 평가 완료, 숫자 = 과제 수) → 고른 단계의 카드 → 최근 과제 목록
//   할 일 = 교관이 손댈 것이 있는 과제만 (사용자 2026-11-12 「교관은 계속 할 일이 있을 것 같은데 저런 식이면」 — 상태만으로 넣어 늘 차 있었다):
//     출제 중 (마저 출제) · 채점할 답안이 있음 (미채점 · 채점 중 · 2차 — 진행 중이어도) · 마감했는데 결과 공개 전 · 답변 대기 질문이 있음
//     빠지는 것: 공개 예정 · 진행 중인데 채점할 답안이 없음 · 결과 공개 (질문이 없으면) — 단계 막대로 고르면 다 보인다. 단계 순서, 같은 단계에서는 급한 순
//   (출제 중 = 최근 것 · 공개 예정 = 공개 가까운 순 · 진행 중 · 채점 = 마감 가까운 순 · 결과 공개 = 최근 공개)
const within = (t) => (t.status === 'draft' ? -t.id : t.status === 'scheduled' ? Date.parse(t.openAt || 0) : t.status === 'released' ? -Date.parse(t.releasedAt || 0) : Date.parse(t.closeAt || 0)) || 0;
export function InstructorHome({ user, onLogout }) {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks([]); });
  useEffect(() => { load(); }, []);
  // 실시간: 제출 · 채점 · 상태 변경 · 질문 · 답변이 오면 목록을 다시 받음
  useLive(() => { clearTimeout(InstructorHome.t); InstructorHome.t = setTimeout(load, 300); });
  // 내가 출제한 과제 · 다른 교관이 2차 채점을 맡긴 과제 (서버가 출제 교관에게만 과제를 준다 — 사용자 2026-11-19 「출제한 교관만 봐야」)
  const all = (tasks || []).filter((t) => !t.secondOnly); // 질문 수 = 내 과제만
  // 할 일 = 남은 2차 채점 요청 (마감 이른 순 · 앞) + 내 과제 카드 (사용자 2026-11-20 「2차 채점을 할 일에 올려줘」) — 끝난 2차는 과제 목록에만
  const secLeft = (tasks || []).filter((t) => t.secondOnly && (t.secondOnly.left || 0) > 0).sort((a, b) => (Date.parse(a.closeAt || '') || Infinity) - (Date.parse(b.closeAt || '') || Infinity) || b.id - a.id);
  const needs = (t) => { const c = t.counts || {}; return t.status === 'draft' || t.status === 'closed' || (t.questions?.open || 0) > 0 || (t.status === 'open' && (c.ungraded || 0) + (c.grading || 0) + (c.second || 0) > 0); };
  const nowList = all.filter(needs);
  const shown = nowList.sort((a, b) => stageOf(a) - stageOf(b) || within(a) - within(b) || b.id - a.id);
  return (
    // 상단 바는 스크롤 칸 안에 붙여 둔다 (sticky) — 오른쪽 스크롤 막대 폭만큼 상단 바만 넓어 아래 카드와 오른쪽 끝이 어긋났다
    <div style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', overflowY: 'auto', background: C.bg, color: C.ink, fontFamily: font }}>
      <Header user={user} onLogout={onLogout} title="과제 현황" nav={nav} qOpen={all.reduce((n, t) => n + (t.questions?.open || 0), 0)} />
      <main style={{ padding: '20px 24px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* 맨 위 = 할 일 (카드 · 학생 첫 화면과 같은 이름 — 사용자 2026-11-18 「교관도 할 일이라 변경하는게 낫지 않나?」) — 단계별로 고르기는 아래 과제 목록의 태그로 */}
          <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, flex: 1 }}>할 일 <span style={{ color: S2.sub, fontWeight: 500 }}>{nowList.length + secLeft.length}</span></h2>
          <button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>
        </div>
        {tasks === null && <Loading />}
        {err && <Notice kind="error">{err}</Notice>}
        {/* 할 일 = 남은 2차 채점 요청 + 내 과제 — 같은 틀 · 같은 그리드. 2차 요청은 과제 목록에도 (남은 것은 목록 맨 위) */}
        {tasks && (shown.length + secLeft.length
          ? <div className="now-grid">{secLeft.map((t) => <SecondCard key={'s' + t.id} t={t} nav={nav} />)}{shown.map((t) => <NowCard key={t.id} t={t} nav={nav} onDeleted={load} />)}</div>
          : <section style={{ ...S2.card, alignItems: 'center', padding: '28px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{'할 일 없음'}</span></section>)}
        {/* 과제 목록 5줄 (단계 태그로 거름) — 전체 (100개 넘어도) 는 「모두 보기 ›」 → /i/tasks */}
        {tasks && <div style={{ marginTop: 12 }}><TaskList tasks={tasks} nav={nav} onDeleted={load} compact /></div>}{/* 내 과제 + 2차를 맡은 과제 (secondOnly — U7 수정) */}
      </main>
    </div>
  );
}
