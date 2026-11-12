// 교관 첫 화면 (과제 현황) · 전체 과제 (/i/tasks) — 학생 첫 화면은 pages/student/Home.jsx (같은 틀), 고르는 것은 pages/Home.jsx
//   과제 단계 순서 (STAGES): 출제 중 › 공개 예정 › 진행 중 › 채점 › 완료 — 단계 막대 · 카드 순서 · 카드의 작은 단계 표시 · 단계마다 주 단추
//     (출제 계속 · 공개 설정 · 답안 채점 → 결과 공개 · 통계 (pages/inst/Stats.jsx)); 「+ 새 과제 출제」; 학생에게 열리기 전이면 「삭제」
import { Fragment, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { C, font, mono, TYPE, Notice, Frame, S2, QCount } from '../ui.jsx';
import { Brand, TopBtn, Profile, ICON } from '../TopBar.jsx';
import { StateLabel, TitleRow, HeroRow, linkBtn, fig, Pager, span, dateOf } from '../TaskParts.jsx';

// 상단 바 (공용 부품 pages/TopBar.jsx · 사용자 2026-11-12 「정렬이 별로」 → 「설정 · 로그아웃은 내 이름 누르면 드롭다운으로」):
//   왼쪽 로고 · 화면 제목 / 오른쪽 「질문 답변」 (답변 대기 숫자) · 내 이름 단추 (첫 글자 · 이름 · 교관 ▾) → 메뉴: 이름 · 아이디 / 설정 · 학생 명단
//   (비밀번호 찾기 요청 숫자) / 로그아웃. 바깥을 누르거나 Esc 로 닫힌다. 스크롤 칸 안에 붙어 (sticky) 아래 카드와 좌우 끝이 같다
function Header({ user, onLogout, title, nav, qOpen = 0 }) {
  // 설정 숫자 = 학생의 비밀번호 찾기 요청 (태블릿 로그인 화면 — 설정 › 학생 명단에서 초기화하면 줄어든다) · 새 요청은 실시간 알림으로 다시 읽는다
  const [pwReq, setPwReq] = useState(0);
  useEffect(() => {
    if (user.role !== 'instructor') return undefined;
    const load = () => api.get('/students/requests').then((r) => setPwReq(r.count || 0)).catch(() => {});
    const on = (e) => { if (e.detail?.type === 'pwRequest') load(); };
    load(); window.addEventListener('mdmp:change', on);
    return () => window.removeEventListener('mdmp:change', on);
  }, [user.role]);
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 30, borderBottom: '1px solid #E5E8EB', background: '#FFFFFF', color: '#191F28', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', gap: 4 }}>
      <Brand title={title} />
      {/* 모든 과제의 질문 한곳에 (사용자 2026-11-11 「질문 한번에 보는 곳 필요」) — 숫자 = 답변 대기 */}
      <TopBtn icon={ICON.question} label="질문 답변" count={qOpen} onClick={() => nav('/i/questions')} />
      {/* 설정: 루브릭 · 시나리오 · 문서 보관함 · 학생 명단 / 학생 명단 숫자 = 학생 비밀번호 찾기 요청 (명단에서 초기화하면 줄어든다) */}
      <Profile user={user} role="교관" dot={pwReq > 0} onLogout={onLogout} items={[
        { label: '설정', icon: ICON.settings, onClick: () => nav('/i/settings') },
        { label: '학생 명단', icon: ICON.people, onClick: () => nav('/i/settings/students'), extra: pwReq > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: '#F57800' }}>비밀번호 요청 {pwReq}</span> }
      ]} />
    </header>
  );
}

// 상태 글자 (카드 · 목록 같은 규칙): 진행 중은 「마감 D-n」 이 곧 상태 (가까우면 주황 · 빨강) — [글자, 색, 날짜 풀이]
export function taskState(t) {
  const st = t.status;
  const dleft = st === 'open' && t.closeAt ? Math.ceil((Date.parse(t.closeAt) - Date.now()) / 86400000) : null;
  const [txt, col] = st === 'open' ? [dleft == null ? '진행 중' : dleft > 0 ? `마감 D-${dleft}` : '오늘 마감', dleft != null && dleft <= 1 ? S2.red : dleft != null && dleft <= 3 ? S2.orange : S2.blue]
    : st === 'closed' ? ['마감', S2.orange] : st === 'released' ? ['완료', S2.green] : st === 'scheduled' ? ['공개 예정', S2.blue] : ['출제 중', S2.sub];
  const tip = [t.openAt && `시작 ${mdhm(t.openAt)}`, t.closeAt && `마감 ${mdhm(t.closeAt)}`, t.releasedAt && `결과 공개 ${mdhm(t.releasedAt)}`].filter(Boolean).join(' · ');
  // 상태 글자 아래 작은 날짜 — 날짜만 (위 글자가 무슨 날인지 말한다: 마감 D-n → 마감일 · 결과 공개 → 공개한 날 · 공개 예정 → 시작일)
  // (사용자 「마감일은 마감 크게 쓴거 밑으로 작게」 · 「여기도 공개 저기도 공개」 — 「… 공개」 를 또 붙여 같은 말이 겹쳤다)
  const small = (st === 'open' || st === 'closed') && t.closeAt ? dateOf(t.closeAt) : st === 'released' && t.releasedAt ? dateOf(t.releasedAt) : st === 'scheduled' && t.openAt ? dateOf(t.openAt) : '';
  return [txt, col, tip, small];
}
const StateText = ({ t, ...rest }) => <StateLabel s={taskState(t)} {...rest} />;

// 과제 단계 (사용자 2026-11-12 「출제 중 - 공개 전 - 마감 후 답안 채점 - 채점 완료 후 통계 순서로」): 첫 화면 단계 막대 · 카드 순서 · 카드의 작은 단계 표시
export const STAGES = [['draft', '출제 중'], ['scheduled', '공개 예정'], ['open', '진행 중'], ['closed', '채점'], ['released', '완료']]; // 마지막 단계 = 완료 (결과를 공개한 과제) — 「결과 공개」 는 단추 이름으로만 (사용자 2026-11-12 「결과공개 탭과 결과공개 버튼이 충돌」)
const stageOf = (t) => STAGES.findIndex(([k]) => k === t.status);
// 카드 제목 줄 오른쪽 작은 5칸: 지난 단계 = 연한 파랑 · 지금 단계 = 파랑 · 남은 단계 = 회색
function StageDots({ i }) {
  return (
    <span title={STAGES.map(([, n], j) => (j === i ? `[${n}]` : n)).join(' › ')} aria-label={`단계 ${i + 1}/5 ${STAGES[i]?.[1] || ''}`} style={{ display: 'inline-flex', gap: 3, flex: 'none' }}>
      {STAGES.map(([k], j) => <i key={k} style={{ width: 10, height: 4, borderRadius: 2, background: j < i ? '#90C2FF' : j === i ? S2.blue : '#E5E8EB' }} />)}
    </span>
  );
}

// 과제 카드 — 모든 단계가 같은 틀 (사용자 2026-11-11 「카드 크기도 안맞네」 · 「옵션은 왜 위치도 다르냐」):
//   제목 줄 (타입 · 제목 · 단계 표시 · 상태) → 큰 글자 + 주 단추 하나 → (막대) → 아래 도구 줄 (왼쪽 도구 · 오른쪽 끝 「⋯」, 모든 카드 같은 자리).
//   카드는 같은 줄에서 높이가 같고 (.now-grid stretch), 아래 도구 줄은 늘 바닥에 붙는다 (marginTop auto).
//   단계마다 (큰 글자 · 주 단추 · 막대):
//     출제 중   비어 있는 항목 · 출제 계속 · —                    공개 예정  n일 뒤 공개 · 공개 설정 · —
//     진행 중   제출 n / m명 · 답안 채점 (회색) · 제출률              채점       미채점 n · 2차 필요 · 채점 중 · 모두 채점함 · 답안 채점 → 결과 공개 · 채점률
//     완료      평균 점수 (통계) · 통계 · —
//   주 단추 두 단계 (사용자 2026-11-12 「답안 채점과 출제 계속은 같은 레벨의 버튼이 아니다」): 지금 처리할 일 (답안 채점 · 결과 공개) = 연한 파랑 · 나머지 = 회색
function NowCard({ t, nav, onDeleted }) {
  const c = t.counts || {}, st = t.status, i = stageOf(t);
  const sub = c.submitted || 0, done = c.done || 0, ung = c.ungraded || 0, sec = c.second || 0, total = c.total ?? 0;
  const q = t.questions || {};
  const go = (path) => nav(`/i/${t.id}/${path}`);
  const [err, setErr] = useState('');
  const [stat, setStat] = useState(null); // 결과 공개 카드: 평균 · 합격 (GET /tasks/:id/stats)
  useEffect(() => { if (st === 'released') api.get(`/tasks/${t.id}/stats`).then(setStat).catch(() => {}); }, [t.id, st]);
  const target = fig('대상', t.targets?.length ? `${t.targets.length}명` : '전체 학생');
  const limit = fig('제한시간', t.minutes ? `${t.minutes / 60}시간` : '—');
  const of = (a, b) => <>{a}<span style={{ fontWeight: 500, color: S2.sub }}>/{b}</span></>;
  let hero, caption, primary, strong = false, bar = null;
  if (st === 'draft') {
    const miss = [['시나리오', t.scenario], ['상급부대 명령', t.hqOrderNo || t.hqOrder], ['작전 부대', t.unit]].filter(([, v]) => !v).map(([k]) => k);
    hero = [null, miss.length ? `${miss.join(' · ')} 미입력` : '공개할 준비 완료', miss.length ? S2.orange : S2.green];
    caption = [limit, target, fig('학생', '비공개')];
    primary = ['Author', '출제 계속'];
  } else if (st === 'scheduled') {
    const dd = t.openAt ? Math.ceil((Date.parse(t.openAt) - Date.now()) / 86400000) : null;
    hero = [null, dd > 1 ? `${dd}일 뒤 공개` : dd === 1 ? '내일 공개' : '곧 공개', S2.blue];
    caption = [fig('공개', dateOf(t.openAt) || '—'), limit, target];
    primary = ['Author', '공개 설정'];
  } else if (st === 'open') {
    // 먼저 낸 답안은 마감 전에도 채점할 수 있다 — 미채점은 작은 글자로만 (채점은 다음 단계의 일)
    hero = [sub, `/ ${total}명 제출`, S2.blue];
    caption = [fig('미제출', `${Math.max(0, total - sub)}명`), ung ? fig('미채점', ung, S2.orange) : null, sec ? fig('2차 필요', sec, S2.red) : null].filter(Boolean);
    primary = ['InstQueue', '답안 채점']; // 같은 화면이라 이름도 하나 (사용자 「제출현황과 답안채점이 똑같은거 같은데」) — 진행 중엔 회색
    bar = [total ? Math.round((sub / total) * 100) : 0, `제출 ${sub} / 대상 ${total}`];
  } else if (st === 'closed') {
    hero = ung ? [ung, '미채점', S2.orange] : sec ? [sec, '2차 채점 필요', S2.red] : c.grading ? [c.grading, '채점 중', S2.orange] : [null, sub ? '모두 채점함' : '제출 없음', sub ? S2.green : S2.sub];
    caption = [fig('채점', of(done, sub)), fig('미제출', `${Math.max(0, total - sub)}명`, total - sub > 0 ? S2.orange : null), sec && hero[1] !== '2차 채점 필요' ? fig('2차 필요', sec, S2.red) : null].filter(Boolean);
    const busy = ung || sec || c.grading;
    primary = busy ? ['InstQueue', '답안 채점'] : ['Release', '결과 공개'];
    strong = !!sub;
    bar = [sub ? Math.round((done / sub) * 100) : 0, `채점 완료 ${done} / 제출 ${sub}`];
  } else {
    const sc = stat?.score;
    hero = sc ? [sc.avg, '평균 점수', S2.ink] : [null, '완료', S2.green];
    caption = sc ? [fig('합격', of(sc.pass, stat.n)), fig('최고', sc.max), fig('최저', sc.min)] : [fig('제출', of(sub, total))];
    primary = ['Stats', '통계'];
  }
  // 아래 도구: 질문 답변 (출제 중 빼고) · 학습자료 (진행 중부터) · 통계 (채점 — 채점한 답안이 있으면) · 답안 목록 (주 단추가 답안 목록이 아닐 때)
  const tools = [
    st !== 'draft' && <button key="q" type="button" style={linkBtn} onClick={() => go('QnA')}>질문 답변<QCount total={q.total || 0} open={q.open || 0} /></button>,
    i >= 2 && <button key="l" type="button" style={linkBtn} onClick={() => go('InstLearn')}>학습자료</button>,
    st === 'closed' && done > 0 && <button key="s" type="button" style={linkBtn} onClick={() => go('Stats')}>통계</button>,
    i >= 3 && primary[0] !== 'InstQueue' && <button key="a" type="button" style={linkBtn} onClick={() => go('InstQueue')}>답안 목록</button>
  ].filter(Boolean);
  // 「⋯」: 출제 중 · 공개 예정 = 삭제 (학생에게 열리기 전) · 진행 중 = 지금 마감하기 (마감 시각 전에 끝낼 때) · 그 뒤 = 없음 (자리는 비워 둔다)
  const menu = st === 'draft' || st === 'scheduled' ? { onDelete: () => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message)), ask: `[${t.code}] ${t.title} — 지울까요?\n되돌릴 수 없습니다.` }
    : st === 'open' ? { items: [['지금 마감하기 (마감 시각 전에 끝내기)', () => go('Release')]] } : null;
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }}>
      <TitleRow t={t} right={<span style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 'none' }}><StageDots i={i} /><StateText t={t} /></span>} />
      <HeroRow hero={hero} caption={caption} action={<button type="button" style={(strong ? S2.tint : S2.soft)({ height: 48, padding: '0 20px', fontSize: 16, fontWeight: 700 })} onClick={() => go(primary[0])}>{primary[1]}</button>} />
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

// 과제 목록 — 과제가 100개 넘게 쌓여도 같은 모양 (사용자 「과제 출제한게 100개가 넘게 쌓이면 너 메인 화면 어쩔거야」):
//   홈 = 최근 과제 5개 (compact) + 「전체 과제 n개 보기 ›」 · 전체 과제 화면 (/i/tasks) = 상태 · 유형 · 기간 필터 · 번호 · 제목 검색 · 최신 순 · 20줄씩 · 줄인 페이지 번호
const LIST_COLS = 'minmax(0, 1fr) 140px 190px 80px 120px 44px'; // 과제 · 상태 · 기간 · 제출 · 질문 (전체 · 답변 대기) · ⋯
const PERIODS = [['', '전체 기간'], ['30', '최근 1개월'], ['90', '최근 3개월'], ['year', '올해']];
function TaskList({ tasks, nav, onDeleted, compact = false, initial = '' }) {
  const [f, setF] = useState(initial);
  const [type, setType] = useState('');
  const [period, setPeriod] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [err, setErr] = useState('');
  const FIL = [['', '전체'], ['draft', '출제 중'], ['scheduled', '공개 예정'], ['open', '진행 중'], ['closed', '마감'], ['released', '완료']];
  const qq = q.trim().toLowerCase();
  const since = period === 'year' ? new Date(new Date().getFullYear(), 0, 1).toISOString() : period ? new Date(Date.now() - Number(period) * 86400000).toISOString() : '';
  const rows = tasks.filter((t) => (!f || t.status === f) && (!type || t.type === type) && (!since || String(t.openAt || t.createdAt || '') >= since)
    && (!qq || `${t.code} ${t.title}`.toLowerCase().includes(qq))).sort((a, b) => String(b.openAt || '9999').localeCompare(String(a.openAt || '9999')) || b.id - a.id); // 최신 순 = 시작일 (출제 중 = 맨 위) — id 순은 옛 과제를 나중에 넣으면 위로 왔다
  const PER = compact ? 5 : 20, pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(page, pages - 1);
  const shown = rows.slice(pg * PER, pg * PER + PER);
  const sel = { height: 40, padding: '0 12px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 15, fontFamily: font };
  return (
    <section aria-label={compact ? '최근 과제' : '전체 과제'} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {compact ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, flex: 1 }}>최근 과제</h2>
          <button type="button" style={linkBtn} onClick={() => nav('/i/tasks')}>전체 과제 {tasks.length}개 보기 ›</button>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {FIL.map(([k, n]) => { const cnt = k ? tasks.filter((t) => t.status === k).length : tasks.length; if (k && !cnt) return null;
            return <button key={k || 'all'} type="button" aria-pressed={f === k} style={S2.pill(f === k)} onClick={() => { setF(k); setPage(0); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{cnt}</span></button>; })}
          <span style={{ flex: 1 }} />
          <select aria-label="유형" value={type} onChange={(e) => { setType(e.target.value); setPage(0); }} style={sel}><option value="">공격 · 방어</option><option value="atk">공격</option><option value="def">방어</option></select>
          <select aria-label="기간" value={period} onChange={(e) => { setPeriod(e.target.value); setPage(0); }} style={sel}>{PERIODS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          <input aria-label="과제 검색" placeholder="번호 · 제목 검색" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ ...sel, width: 200, boxSizing: 'border-box' }} />
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      <div role="table" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
        <div role="row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
          <span>과제</span><span>상태</span><span>기간</span><span style={{ textAlign: 'right' }}>제출</span><span style={{ textAlign: 'right' }}>질문</span><span />
        </div>
        {shown.map((t, i) => {
          const [tl, tbg, tfg] = TYPE[t.type], live = t.status !== 'draft' && t.status !== 'scheduled';
          const c = t.counts || {};
          return (
            <div key={t.id} role="row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <button type="button" onClick={() => nav(`/i/${t.id}/${live ? 'InstQueue' : 'Author'}`)} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, height: 56, padding: 0, border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                <span style={S2.tag(tbg, tfg)}>{tl}</span>
                <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</span>
              </button>
              <StateText t={t} size={14} align="left" />
              {/* 기간 = 시작 ~ 마감 (날짜만) — 「공개」 는 결과 공개 · 공개 예정에만 쓴다 (사용자 「여기도 공개 저기도 공개」) */}
              <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap' }}>{span(t.openAt, t.closeAt)}</span>
              <span style={{ fontSize: 14, textAlign: 'right' }}>{live ? <>{c.submitted || 0}<span style={{ color: S2.sub }}>/{c.total ?? '—'}</span></> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              {/* 질문: 누르면 그 과제의 질문 답변 — 없으면 「—」 */}
              <span style={{ fontSize: 14, textAlign: 'right' }}>{t.questions?.total ? <button type="button" onClick={() => nav(`/i/${t.id}/QnA`)} style={{ border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink }}><QCount total={t.questions.total} open={t.questions.open || 0} /></button> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                {/* 지우기는 학생에게 열리기 전 (출제 중 · 공개 예정) 만 — 열린 과제는 기록이라 못 지운다 (서버도 409). 「⋯」 → 시트 → 한 번 더 확인 */}
                {!live && <CardMenu style={{ height: 36, minWidth: 36, padding: 0 }} title={`[${t.code}] ${t.title}`} ask={`[${t.code}] ${t.title} — 지울까요?\n되돌릴 수 없습니다.`} onDelete={() => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message))} />}
              </span>
            </div>
          );
        })}
        {!shown.length && <div style={{ padding: '32px 20px', textAlign: 'center', color: S2.sub, fontSize: 15 }}>{tasks.length ? '조건에 맞는 과제가 없습니다' : '아직 출제한 과제가 없습니다'}</div>}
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
    <Frame title="전체 과제" sub="교관 모드 · 과제 현황 ›" right={<button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {err && <Notice kind="error">{err}</Notice>}
        {tasks === null ? <span style={{ color: C.sub }}>불러오는 중…</span> : <TaskList tasks={tasks} nav={nav} onDeleted={load} initial={params.get('status') || ''} />}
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
            <div className="m-sheet-ti" style={{ whiteSpace: 'pre-line' }}>{open === 2 ? ask : title}</div>
            {open === 1 && items.map(([n, f]) => <button key={n} type="button" className="m-sheet-it" onClick={() => { setOpen(0); f(); }}>{n}</button>)}
            {onDelete && (open === 1
              ? <button type="button" className="m-sheet-it m-danger" onClick={() => setOpen(2)}>삭제</button>
              : <button type="button" className="m-sheet-it m-danger" onClick={() => { setOpen(0); onDelete(); }}>삭제</button>)}
            <button type="button" className="m-sheet-it" onClick={() => setOpen(0)}>취소</button>
          </div>
        </div>
      )}
    </>
  );
}

// 교관 첫 화면 (과제 현황) — pages/Home.jsx 가 교관 계정에 보인다
//   단계 막대 (지금 할 일 | 출제 중 › 공개 예정 › 진행 중 › 채점 › 완료, 숫자 = 과제 수) → 고른 단계의 카드 → 최근 과제 목록
//   지금 할 일 = 출제 중 · 공개 예정 · 진행 중 · 채점 전부 + 최근 7일 안에 결과 공개한 과제 — 단계 순서, 같은 단계에서는 급한 순
//   (출제 중 = 최근 것 · 공개 예정 = 공개 가까운 순 · 진행 중 · 채점 = 마감 가까운 순 · 결과 공개 = 최근 공개)
const WEEK = 7 * 86400000;
const within = (t) => (t.status === 'draft' ? -t.id : t.status === 'scheduled' ? Date.parse(t.openAt || 0) : t.status === 'released' ? -Date.parse(t.releasedAt || 0) : Date.parse(t.closeAt || 0)) || 0;
export function InstructorHome({ user, onLogout }) {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const [stage, setStage] = useState(''); // '' = 지금 할 일 · 아니면 단계 키
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks([]); });
  useEffect(() => { load(); }, []);
  // 실시간: 제출 · 채점 · 상태 변경 · 질문 · 답변이 오면 목록을 다시 받음
  useLive(() => { clearTimeout(InstructorHome.t); InstructorHome.t = setTimeout(load, 300); });
  const all = tasks || [];
  const nowList = all.filter((t) => t.status !== 'released' || Date.now() - Date.parse(t.releasedAt || 0) < WEEK);
  const sorted = (stage ? all.filter((t) => t.status === stage) : nowList).sort((a, b) => stageOf(a) - stageOf(b) || within(a) - within(b) || b.id - a.id);
  // 결과 공개는 쌓인다 — 단계로 고르면 최근 6개 + 「모두 보기」 (전체 과제 · 결과 공개)
  const shown = stage === 'released' ? sorted.slice(0, 6) : sorted;
  const count = (k) => all.filter((t) => t.status === k).length;
  const pill = (on) => S2.pill(on, { height: 40, padding: '0 14px' });
  return (
    // 상단 바는 스크롤 칸 안에 붙여 둔다 (sticky) — 오른쪽 스크롤 막대 폭만큼 상단 바만 넓어 아래 카드와 오른쪽 끝이 어긋났다
    <div style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', overflowY: 'auto', background: C.bg, color: C.ink, fontFamily: font }}>
      <Header user={user} onLogout={onLogout} title="과제 현황" nav={nav} qOpen={all.reduce((n, t) => n + (t.questions?.open || 0), 0)} />
      <main style={{ padding: '20px 24px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <nav aria-label="과제 단계" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" aria-pressed={!stage} style={pill(!stage)} onClick={() => setStage('')}>지금 할 일<span style={{ opacity: 0.55, fontWeight: 500 }}>{nowList.length}</span></button>
            <span aria-hidden="true" style={{ width: 1, height: 24, background: '#D1D6DB', margin: '0 6px' }} />
            {STAGES.map(([k, n], j) => <Fragment key={k}>
              {j > 0 && <span aria-hidden="true" style={{ color: '#B0B8C1', fontSize: 15 }}>›</span>}
              <button type="button" aria-pressed={stage === k} style={pill(stage === k)} onClick={() => setStage(stage === k ? '' : k)}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{count(k)}</span></button>
            </Fragment>)}
          </nav>
          <button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>
        </div>
        {tasks === null && <span style={{ color: C.sub }}>불러오는 중…</span>}
        {err && <Notice kind="error">{err}</Notice>}
        {tasks && (shown.length
          ? <div className="now-grid">{shown.map((t) => <NowCard key={t.id} t={t} nav={nav} onDeleted={load} />)}</div>
          : <section style={{ ...S2.card, alignItems: 'center', padding: '28px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{stage ? `${STAGES.find(([k]) => k === stage)[1]} 단계의 과제가 없습니다` : '지금 할 일이 없습니다 — 출제 중 · 공개 예정 · 진행 중 · 채점 중인 과제가 없습니다'}</span></section>)}
        {sorted.length > shown.length && <button type="button" style={{ ...linkBtn, alignSelf: 'center' }} onClick={() => nav('/i/tasks?status=released')}>완료 과제 {sorted.length}개 모두 보기 ›</button>}
        {/* 최근 과제 5개 — 전체 (100개 넘어도) 는 「전체 과제 n개 보기 ›」 → /i/tasks */}
        {tasks && <div style={{ marginTop: 12 }}><TaskList tasks={all} nav={nav} onDeleted={load} compact /></div>}
      </main>
    </div>
  );
}
