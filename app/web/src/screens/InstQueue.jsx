// 답안 목록 (InstQueue / DefInstQueue) — 교관. 사용자 2026-11-11 「답안 목록 화면 좀 정리 좀 해주라」: 시안 (gen) 위에 덧칠하던 화면을
//   질문 답변 (pages/inst/QnA.jsx) 과 같은 틀로 다시 씀 — 상단 바 한 줄 → 탭 한 줄 → 넓은 목록 (시안 부품 S2)
//   상단 바: 답안 채점 | 타입 · [code] title (한 줄) · 오른쪽 학습자료 · 루브릭 (읽기 전용 — 채점 중 고치지 않음) · 모범답안 n/m · 다음 미채점 답안
//   (사용자 2026-11-11 「답안 목록에 없어도 되는 것들」 · 「다시 한번 검수」: 학습자료 · 루브릭 (답안 평가 화면에 있다) · 다음 미채점 답안 (줄마다 「평가」 ·
//    미채점 필터 · 답안 평가의 이전/다음과 겹침) · 모범답안 단추 · 학습자료 후보 필터 · 소요 · 제출 시각 칸 · 미리보기 요약 칸 (줄과 같은 내용) 은 뺐다.
//    상단 바 = 마감 (진행 중 「지금 마감하기」 · 마감 뒤 「결과 공개」) 과 닫기만 · 모범답안이 없으면 안내 한 줄)
//   탭: 상태별 알약 (전체 · 미채점 · 채점 중 · 2차 필요 · 완료 · 단계 부실, 숫자 포함) · 오른쪽 요약 (제출 n/m · 평균 · 2차 일치도) · 이름 보기
//   목록: 답안 · 단계별 산출물 (1~7 점, 빠진 단계는 속 빈 주황) · 상태 · 점수 · 등급 (AI 채점은 완료가 아닐 때만 이름 아래) → 누르면 그 답안 미리보기
//   미리보기 (사용자 「미리 보기는 하나 넣어줘라」): 가로 = 오른쪽 칸 · 세로 = 목록 위 — 점수 한 줄 (교관 · AI 예상) · 산출물 한 줄 · 「이 답안 평가하기」
//   (점수 분포 막대는 뺐다 — 평균은 탭 줄 요약에)
//   GET /tasks/:id/queue (30초마다) · 2차 채점 일치도는 2차 요청 답안의 상세 (GET /submissions/:id) 로 영역 등급 비교
import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { register } from './registry.jsx';
import { ScreenCtx } from '../data/ctx.js';
import { api, mdhm } from '../data/api.js';
import { readBlind, writeBlind } from '../data/blind.js';
import { RUBRIC_DEFAULT, STEPS, computeGrade, stepOutputs, CUTS, PASS_INDEX } from '../../../shared/mdmp.js';
import { C, mono, Frame, Notice, Loading, S2, ScoreLine } from '../pages/ui.jsx';

// 승인된 방책은 data/answer.js approvedCoaOf (학생 평가 결과 · 학습자료도 쓴다)

// AI 채점 상태 글 — 미리보기 「AI 예상」 칸 (AI 결과가 없을 때)
const AI = { done: ['완료', S2.blue], queued: ['대기', S2.sub], running: ['채점 중', S2.orange], wait_key: ['모범답안 대기', S2.sub], failed: ['실패', S2.red] };
const ST_COLOR = { '완료': S2.green, '채점 중': S2.orange, '2차 필요': S2.red, '미채점': S2.sub };
// 답안 · 단계별 산출물 · 상태 · 점수 (평가는 오른쪽 미리보기의 단추 하나) — AI 채점 칸은 뺐다: 거의 늘 「완료」 라 정보가 없었다.
//   완료가 아닌 답안만 이름 아래 「AI 채점 실패」 같은 한 줄 · 거르기 「AI 미완료」 (사용자 2026-11-16 「AI 채점은 무조건 완료 상태 아냐?」 → 「ㅇㅇ」)
// 점수 · 등급은 두 칸 (숫자는 오른쪽 · 등급은 왼쪽 맞춤) — 한 칸에 「91 B+」 「82 B」 를 붙이니 들쑥날쑥했다 (사용자 2026-11-16)
// 점수 / 배점 · 등급 두 칸 = 학생 평가 결과의 「평가 영역별 결과」 표와 같은 모양 (사용자 2026-11-16 「점수/배점, 등급처럼 해달라는 요청」)
const COLS = 'minmax(110px, 1fr) 156px 84px 96px 64px';
const gradeChip = (g, capped) => { const gi = CUTS.findIndex((x) => x[1] === g); const ok = gi >= 0 && gi <= PASS_INDEX; return { padding: '4px 10px', borderRadius: 999, fontSize: 13, fontWeight: 600, fontFamily: mono, whiteSpace: 'nowrap', background: gi < 0 ? '#F2F4F6' : ok && !capped ? '#DFF5EA' : ok ? '#FFF4E5' : '#FFE5E7', color: gi < 0 ? '#333D4B' : ok && !capped ? '#027648' : ok ? '#C24700' : '#8A1420' }; };
const AI_NOTE = { queued: ['AI 채점 대기', S2.sub], running: ['AI 채점 중', S2.sub], wait_key: ['AI 모범답안 대기', S2.sub], failed: ['AI 채점 실패', S2.red] };
// 머리 칸을 누르면 그 칸으로 정렬 (사용자 2026-11-16 「AI 채점 열 정렬도 안 되고」) — 한 번 더 누르면 반대로
const ST_ORDER = ['미채점', '채점 중', '2차 필요', '완료'];
const SORTS = {
  code: (r) => String(r.code || ''),
  status: (r) => ST_ORDER.indexOf(r.status),
  score: (r) => (r.score === null ? -1 : r.score)
};

const KEY_MIN = 8; // server/src/grading/model.js 와 같은 값
// 모범답안 안내 — 없거나 덜 썼을 때만 한 줄 (조회만 · ?peek=1 — 조회가 빈 답안지를 만들어 AI 가 그것과 비교했다)
function KeyNotice({ taskId, waiting }) {
  const [sub, setSub] = useState(null);
  useEffect(() => { api.get(`/tasks/${taskId}/keysub?peek=1`).then((r) => setSub(r.submission || false)).catch(() => {}); }, [taskId]);
  const prog = sub?.progress || [];
  const have = prog.reduce((n, p) => n + p.have, 0), req = prog.reduce((n, p) => n + p.req, 0);
  // 실제로 모범답안을 기다리는 답안 (AI 「모범답안 대기」) 이 있을 때만 — 답안이 없는 과제에서도 떴다 (2026-11-11)
  if (!waiting || sub === null || have >= KEY_MIN) return null;
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: '#FFF4E5', fontSize: 14, color: '#8A4B00' }}>
      <span style={{ flex: 1 }}>AI 채점 대기 {waiting}건, 모범답안 {have ? `${have}/${req} 작성, ${KEY_MIN}개 이상 필요` : '없음'}</span>
      <a href={`/k/${taskId}/Main`} onClick={() => { try { sessionStorage.setItem('mdmp.keyBack.' + taskId, `/i/${taskId}/InstQueue`); } catch { /* 비공개 창 */ } }}
        style={{ ...S2.soft({ height: 36, fontSize: 14, padding: '0 12px', background: '#FFFFFF' }), display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>모범답안 쓰기</a>
    </div>
  );
}

// 2차 채점 안내: 차이가 크면 협의 필요 · 마쳤으면 2차 점수 · 남았으면 표본 / 요청 (req) — 답안 줄 · 고른 답안 머리가 같이 쓴다
const secondNote = (r, req = '2차 채점 요청') => (r.review ? `협의 필요, 2차 ${r.score2}점` : r.second === 'done' ? (r.score2 != null ? `2차 ${r.score2}점` : '2차 채점 마침') : r.second === 'wait' ? `${r.sample ? '2차 표본 남음' : req}${r.secondName ? ` · ${r.secondName}` : r.secondTo == null ? ' · 교관 미지정' : ''}` : ''); // 맡긴 교관 (사용자 2026-11-19 「2차 채점 요청을 다른 교관이」)
// 거르기: 원본 일곱 (전체 · 미채점 · 채점 중 · 2차 필요 · 완료 · 학습자료 후보 · 단계 부실) 은 0건이어도 늘 보인다 (사용자 2026-11-16 「다 들어가야 하나 봐」)
const ALWAYS = new Set(['전체', '미채점', '채점 중', '2차 필요', '완료', '학습자료 후보', '단계 부실']);
const FILTERS = [
  ['전체', () => true], ['미채점', (r) => r.status === '미채점'], ['채점 중', (r) => r.status === '채점 중'], ['2차 필요', (r) => r.status === '2차 필요'],
  ['완료', (r) => r.status === '완료'], ['학습자료 후보', (r) => !!r.topPick], ['단계 부실', (r) => r.weak.length > 0],
  // 원본에 없는 것 셋은 해당 답안이 있을 때만 (ALWAYS 밖)
  ['2차 남음', (r) => r.second === 'wait' && r.status !== '2차 필요'], ['협의 필요', (r) => r.review], ['AI 미완료', (r) => !!AI_NOTE[r.ai]]
];

// 2차만 맡은 교관 (q.secondOnly — 다른 교관이 맡긴 2차): 상태 · 거르기 · 단추를 2차 기준으로 (사용자 2026-11-20 「2차 채점 안 보이는데」 —
//   표본 2차는 1차만으로 「완료」 라 상태 「완료」 · 「2차 필요 0」 · 단추 「평가 결과 보기」 로 보여 2차를 할 곳을 몰랐다)
const ST2_COLOR = { '2차 채점 전': S2.orange, '2차 완료': S2.green };
const FILTERS2 = [['전체', () => true], ['2차 남음', (r) => r.second !== 'done'], ['2차 완료', (r) => r.second === 'done'], ['협의 필요', (r) => r.review]];
const ALWAYS2 = new Set(['전체', '2차 남음', '2차 완료']);

function Queue() {
  const ctx = useContext(ScreenCtx);
  const navTo = useNavigate();
  // ?view=1 = 답안 확인 (통계 화면에서 — 사용자 2026-11-12 「답안 채점이 아니라 답안 확인, 답안 확인만 가능해야」): 제목 「답안 확인」 ·
  //   마감 · 결과 공개 단추 없음 · 오른쪽 단추 「답안 보기」 = 학생 답안 읽기 전용 화면 (/v — 답안 평가의 「학생 원본 보기」 와 같은 화면)
  const view = ctx?.params?.view === '1';
  const task = ctx?.task;
  const [q, setQ] = useState(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState('전체');
  const [sort, setSort] = useState(null); // { k, dir } · null = 서버 순서 (상태 · 제출순)
  const [blindPref, setBlind] = useState(readBlind);
  // 블라인드 채점 (배포 설정) 인 과제는 이름을 늘 가린다 — 서버도 이름을 보내지 않는다. 아니면 이 화면의 「이름 보기」 대로
  const blind = q?.blind ? true : blindPref;
  const [details, setDetails] = useState({});
  const [selId, setSelId] = useState(() => (ctx?.params?.sub ? Number(ctx.params.sub) : null));
  const detail = (id) => { if (!id || details[id]) return; api.get(`/submissions/${id}`).then((d) => alive.current && setDetails((m) => ({ ...m, [id]: d }))).catch(() => {}); };
  const alive = useRef(true);
  const load = async () => {
    try {
      const r = await api.get(`/tasks/${task.id}/queue`);
      if (!alive.current) return;
      setQ(r); setErr('');
      // 처음엔 목록 맨 위 답안을 미리보기 (사용자 2026-11-11 「제일 위 답안에 포커싱」) — 이미 고른 답안이 있으면 그대로
      setSelId((cur) => { const id = r.rows.some((x) => x.id === cur) ? cur : r.rows[0]?.id ?? null; detail(id); return id; });
      // 2차 채점 일치도: 2차 요청 답안의 1 · 2차 영역 등급
      for (const x of r.rows) if (x.secondReq) api.get(`/submissions/${x.id}`).then((d) => alive.current && setDetails((m) => ({ ...m, [x.id]: d }))).catch(() => {});
    } catch (e) { if (alive.current) setErr(e.message); }
  };
  useEffect(() => {
    alive.current = true; load();
    const t = setInterval(load, 30000);
    return () => { alive.current = false; clearInterval(t); };
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ctx || ctx.role !== 'instructor' || !task) return null;
  // 머리줄 한 줄: 답안 채점 | 타입 · [번호] 과제명 (Frame task) — 제목은 첫 화면 단추 「답안 채점」 과 같은 말
  // 화면 이름 (사용자 2026-11-15 「채점 / 평가 이름 혼용」): 목록 = 답안 목록 · 답안 하나 = 답안 평가 — 「응시 현황」 「평가하기」 어느 단추로 와도 같은 이름
  const head = { title: view ? '답안 확인' : q?.secondOnly ? '2차 채점' : '답안 목록', task };
  if (!q) return <Frame {...head}>{err ? <Notice kind="error">{err}</Notice> : <Loading />}</Frame>;

  const rows = q.rows, c = q.counts;
  const sec2 = !!q.secondOnly, FL = sec2 ? FILTERS2 : FILTERS, AL = sec2 ? ALWAYS2 : ALWAYS;
  const stOf = (r) => (sec2 ? (r.second === 'done' ? '2차 완료' : '2차 채점 전') : r.status); // 줄 · 미리보기의 상태 글
  const colOf = (r) => (sec2 ? ST2_COLOR[stOf(r)] : ST_COLOR[r.status]) || S2.sub;
  // 2차를 마치기 전에는 1차 점수 · 등급 · AI 예상을 가린다 (독립 채점) — 2차를 마친 답안만 보인다
  const hid = (r) => sec2 && r.second !== 'done';
  const HID = <span title="2차 채점을 마치면 보입니다" style={{ color: '#B0B8C1', fontSize: 13, fontFamily: 'inherit' }}>2차 후 공개</span>;
  const match = (FL.find(([n]) => n === f) || FL[0])[1];
  const shown = rows.filter(match);
  // 2차 교관의 점수 정렬은 가린 점수로 줄 순서가 드러나지 않게 (가린 답안 = 맨 뒤)
  if (sort) { const key = sort.k === 'status' && sec2 ? (r) => (r.second === 'done' ? 1 : 0) : sort.k === 'score' && sec2 ? (r) => (hid(r) ? -1 : SORTS.score(r)) : SORTS[sort.k]; shown.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; }); }
  const sortBy = (k) => setSort((s) => (s?.k === k ? (s.dir === 1 ? { k, dir: -1 } : null) : { k, dir: k === 'score' ? -1 : 1 }));
  // 머리 칸 정렬 단추 — 함수로 부른다 (안에서 만든 컴포넌트는 매번 새로 붙어 누른 단추의 포커스를 잃었다)
  const th = (k, children, right) => (
    <button type="button" onClick={() => sortBy(k)} aria-sort={sort?.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
      style={{ justifySelf: right ? 'end' : 'start', height: 44, padding: 0, border: 'none', background: 'transparent', fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: sort?.k === k ? S2.ink : S2.sub, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      {children}{sort?.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button>
  );
  const done = rows.filter((r) => r.status === '완료' && r.score !== null && !hid(r)); // 평균도 가린 점수는 빼고
  const avg = done.length ? Math.round(done.reduce((x, r) => x + r.score, 0) / done.length) : null;
  let same = 0, cmp = 0;
  for (const d of Object.values(details)) {
    if (!(d?.second?.done && d.grade)) continue;
    for (const [k, g] of Object.entries(d.grade.scores || {})) { const g2 = d.second.scores?.[k]; if (g == null || g2 == null) continue; cmp += 1; if (g === g2) same += 1; }
  }
  const nameOf = (r) => (blind || !r.student ? `답안 ${r.code}` : r.student.name);
  const sel = rows.find((r) => r.id === selId) || null;
  const sd = sel && details[sel.id];
  const pick = (r) => { setSelId(r.id); detail(r.id); };
  return (
    <Frame {...head} right={<>
      {/* 질문 답변 단추 없음 (사용자 2026-11-12 「답안 채점하는데 상단에 질문 답변 버튼이 있어야 해?」) — 질문은 첫 화면 과제 카드 · 상단 「질문 답변」 에서 */}
      {/* 마감은 제출 현황을 보면서 정한다 — 진행 중: 「지금 마감하기」 (마감 시각 전에 끝낼 때) · 마감 뒤: 「결과 공개」 */}
      {/* 2차만 맡은 교관 (q.secondOnly): 마감 · 결과 공개는 출제 교관 몫이라 단추 없음 */}
      {!view && !q.secondOnly && q.task?.status === 'open' && <button type="button" style={S2.soft({ height: 44 })} onClick={() => ctx.nav('Release')}>지금 마감하기</button>}
      {!view && !q.secondOnly && q.task?.status === 'closed' && <button type="button" style={S2.soft({ height: 44 })} onClick={() => ctx.nav('Release')}>결과 공개</button>}
    </>}>
      {/* 한 덩어리 — Frame 본문은 가로에서 두 단으로 흐른다 (styles.css .l2f > main), 첫 자식은 전체 폭 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {err && <Notice kind="error">{err}</Notice>}
        <KeyNotice taskId={task.id} waiting={rows.filter((r) => r.ai === 'wait_key').length} />
        {/* 거르기 단추가 많으면 그 안에서 줄을 바꾼다 — 오른쪽 제출 · 평균 · 이름 보기는 첫 줄에 그대로 */}
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span role="group" aria-label="채점 상태" style={S2.segBox()}>{FL.map(([n, ok]) => { const k = rows.filter(ok).length; if (!AL.has(n) && !k && f !== n) return null;
            return <button key={n} type="button" aria-pressed={f === n} style={S2.seg(f === n)} onClick={() => { setF(n); const top = rows.filter(ok); if (top.length && !top.some((x) => x.id === selId)) pick(top[0]); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{k}</span></button>; })}</span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, flex: 'none' }}>
          <span style={{ fontSize: 14, color: S2.sub, whiteSpace: 'nowrap' }}>
            제출 <b style={{ color: S2.ink }}>{c.submitted}/{c.total}</b>{avg !== null && <> · 평균 <b style={{ color: S2.blue }}>{avg}</b></>}{cmp ? <> · 2차 일치도 <b style={{ color: S2.ink }}>{Math.round(same / cmp * 100)}%</b></> : null}
          </span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: S2.sub, cursor: 'pointer' }}>
            {q?.blind ? '블라인드 채점' : <><input type="checkbox" checked={!blind} onChange={() => { writeBlind(!blind); setBlind(!blind); }} style={{ width: 18, height: 18 }} />이름 보기</>}
          </label>
          </span>
        </div>
        <div className="q-split">
        {/* 미리보기 = 채점 판단용 (사용자 「미리 보기가 저게 맞나 모르겠다」 — 답안 글 · 지도는 평가 화면에서 읽는다):
            교관 채점 (실제) → AI 예상 (작게 · 교관 확인 전) → 단계별 산출물 (빠진 항목 이름) → 「이 답안 평가하기」 하나 */}
        {sel && (
          <aside className="q-prev" aria-label="선택 답안 미리보기" style={{ ...S2.card, padding: 18, gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <b style={{ flex: 1, fontSize: 17, fontFamily: blind ? mono : 'inherit' }}>{nameOf(sel)}</b>
              <span style={{ fontSize: 14, fontWeight: 700, color: colOf(sel) }}>{stOf(sel)}</span>
            </div>
            {/* 제출 · 소요 (사용자 2026-11-12 「제출일/소요시간 왜 빠졌지」 — 11-11 목록 칸에서 뺐던 것을 미리보기 한 줄로) */}
            <span style={{ fontSize: 13, color: S2.sub, marginTop: -8 }}>제출 <b style={{ color: S2.ink, fontWeight: 600 }}>{sel.submittedAt ? mdhm(sel.submittedAt) : '—'}</b> · 소요 <b style={{ color: S2.ink, fontWeight: 600 }}>{sel.minutes != null ? `${sel.minutes}분` : '—'}</b></span>
            {/* 미리보기는 세 줄만 (사용자 2026-11-12 「오른쪽 영역이 너무 복작복작」 — AI 영역 등급 표 · 빠진 산출물 이름 목록을 뺐다, 그건 평가 화면에서):
                점수 한 줄 (교관 채점 크게 · AI 예상 작고 연하게 — AI 숫자를 크게 두었더니 「미채점인데 점수가 있다」 로 보였다, 2026-11-11) → 산출물 한 줄 → 평가 단추 */}
            {(() => {
              const rubric = q.task.rubric || RUBRIC_DEFAULT[task.type];
              const ai = sd?.grade?.ai;
              const aiScores = ai?.areas ? Object.fromEntries(Object.entries(ai.areas).map(([i, a]) => [i, a.gradeIndex])) : null;
              const aiRes = aiScores ? computeGrade(aiScores, [], rubric.areas) : null;
              const label = { fontSize: 12, fontWeight: 600, color: S2.sub };
              return (
                <section style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, alignItems: 'end' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={label}>{sec2 ? '1차 채점' : '교관 채점'}</span>
                    {hid(sel) ? <b style={{ fontSize: 17, lineHeight: '28px' }}>{HID}</b> : sel.score !== null
                      ? <ScoreLine total={sel.score} grade={sel.grade} pass={sel.score >= CUTS[PASS_INDEX][0]} size={28} />
                      : <b style={{ fontSize: 17, lineHeight: '28px', color: ST_COLOR[sel.status] || S2.sub }}>{sel.status === '채점 중' ? '채점 중' : '미채점'}</b>}
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={label}>AI 예상</span>
                    <span style={{ fontSize: 15, color: '#8B95A1', lineHeight: '28px' }}>{hid(sel) ? HID : aiRes ? <><b style={{ fontSize: 18 }}>{aiRes.total}</b> {aiRes.grade}</> : sd ? (AI[sel.ai]?.[0] || '채점 전') : '…'}</span>
                  </span>
                </section>
              );
            })()}
            {/* 붙는 말 (있을 때만): 치명적 오류 상한 · 2차 채점 요청 */}
            {((!hid(sel) && sel.grade?.includes('(상한)')) || sel.second) && <span style={{ fontSize: 13, fontWeight: 600, color: (!hid(sel) && sel.grade?.includes('(상한)')) || sel.review || sel.status === '2차 필요' ? S2.red : S2.sub }}>{[(!hid(sel) && sel.grade?.includes('(상한)')) && '치명적 오류 상한', secondNote(sel, '2차 채점 요청됨')].filter(Boolean).join(', ')}</span>}
            {sd && (() => {
              // 빠진 산출물: 있을 때만 항목 이름 (몇 개 중 몇 개는 판단에 쓸모없다 — 사용자 2026-11-16 「산출물 33개가 중요한가?」 → 「ㅇㅇ」)
              const out = stepOutputs(sd.submission.steps || {}, sd.submission.overlays || [], sd.submission.orgs || []);
              // 한 항목씩 한 줄 · 앞에 목록의 단계 점과 같은 번호 원 (사용자 2026-11-16 「빠진 산출물 가독성 있게 정리」 — 쉼표로 이어 붙였었다)
              const miss = STEPS.flatMap((st) => (out[st.n] || []).filter((x) => !x.done).map((x) => [st.n, x.name]));
              if (!miss.length) return null;
              const shown = miss.slice(0, 8);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: S2.sub }}>빠진 산출물 <b style={{ color: S2.orange }}>{miss.length}</b>개</span>
                  {shown.map(([n, name], i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, lineHeight: 1.4 }}>
                      <span aria-label={`${n}단계`} style={{ width: 19, height: 19, flex: 'none', boxSizing: 'border-box', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: S2.orange, border: `2px solid ${S2.orange}` }}>{n}</span>
                      <span style={{ color: S2.ink }}>{name}</span>
                    </div>
                  ))}
                  {miss.length > shown.length && <span style={{ fontSize: 13, color: S2.sub }}>그 밖에 {miss.length - shown.length}개</span>}
                </div>
              );
            })()}
            {view
              ? <button type="button" style={S2.soft({ height: 48, fontSize: 16, fontWeight: 700 })} onClick={() => navTo(`/v/${task.id}/${sel.id}/Main`)}>답안 보기</button>
              // 단추 이름 = 답안 채점 상태 (사용자 2026-11-15 「완료된거 선택해도 왜 평가하기 버튼이 나오냐」): 완료 = 평가 결과 보기 (회색 — 할 일이 아님 ·
              //   같은 평가 화면이라 거기서 고칠 수는 있다) · 채점 중 = 이어서 평가하기 · 2차 필요 = 2차 평가하기 · 미채점 = 이 답안 평가하기
              : sec2 // 2차 교관: 2차를 마쳤으면 결과 보기 (회색) · 아니면 2차 채점하기 (파랑) — 같은 평가 화면이 2차로 열린다
                ? <button type="button" style={(sel.second === 'done' ? S2.soft : S2.tint)({ height: 48, fontSize: 16, fontWeight: 700 })} onClick={() => ctx.nav('Instructor', { sub: sel.id })}>{sel.second === 'done' ? '2차 결과 보기' : '2차 채점하기'}</button>
                : <button type="button" style={(sel.status === '완료' ? S2.soft : S2.tint)({ height: 48, fontSize: 16, fontWeight: 700 })} onClick={() => ctx.nav('Instructor', { sub: sel.id })}>
                {sel.status === '완료' ? '평가 결과 보기' : sel.status === '채점 중' ? '이어서 평가하기' : sel.status === '2차 필요' ? '2차 평가하기' : '이 답안 평가하기'}</button>}
          </aside>
        )}
        {shown.length ? (
          <div role="table" aria-label="제출 답안 목록" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
            <div role="row" style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
              {th('code', '답안')}<span>단계별 산출물</span>{th('status', '상태')}{th('score', '점수 / 배점')}<span style={{ textAlign: 'center' }}>등급</span>
            </div>
            {shown.map((r, i) => {
              // 2차 채점: 차이가 크면 협의 필요 (빨강) · 2차를 마쳤으면 2차 점수 · 남았으면 표본 / 요청
              const sec2 = secondNote(r);
              // 빠진 산출물은 옆 칸 점 (번호) 과 오른쪽 미리보기에만 — 줄마다 「n단계 산출물 미작성」 까지 세 군데였다 (사용자 2026-11-16)
              const aiN = AI_NOTE[r.ai];
              const [note, noteColor] = r.review ? [sec2, S2.red] : aiN && r.ai === 'failed' ? aiN : sec2 ? [sec2, S2.blue] : aiN || (r.topPick ? ['학습자료 후보', S2.blue] : ['', S2.sub]);
              return (
                // 줄을 누르면 오른쪽 미리보기 → 그 아래 「이 답안 평가하기」 (줄마다 단추를 두지 않는다 — 사용자 「오른쪽에서 버튼 하나로」)
                <div key={r.id} role="row" tabIndex={0} aria-selected={r.id === selId} onClick={() => pick(r)} onKeyDown={(e) => { if (e.key === 'Enter') pick(r); }} aria-label={`${nameOf(r)} · ${stOf(r)}`}
                  style={{ width: '100%', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', minHeight: 60, padding: '8px 20px', border: 'none', borderTop: i ? `1px solid ${C.line}` : 'none', background: r.id === selId ? '#EEF5FF' : '#FFFFFF', boxShadow: r.id === selId ? `inset 3px 0 0 ${S2.blue}` : 'none', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: S2.ink }}>
                  <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <b style={{ fontSize: 15, fontWeight: 600, fontFamily: blind ? mono : 'inherit' }}>{nameOf(r)}</b>
                    {note && <span style={{ fontSize: 12, color: noteColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{note}</span>}
                  </span>
                  {/* 단계별 산출물: 점 안에 단계 번호 (태블릿은 손가락으로 title 을 못 본다) · 빠진 단계는 속 빈 주황 */}
                  <span style={{ display: 'flex', gap: 3 }} aria-label={`빠진 단계 ${r.progress.filter((p) => p.have < p.req).map((p) => p.n).join(', ') || '없음'}`}>
                    {r.progress.map((p) => { const bad = p.have < p.req; return <span key={p.n} title={`${p.n}단계 ${p.name} · 필수 산출물 ${p.have} / ${p.req}`} style={{ width: 19, height: 19, boxSizing: 'border-box', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, background: bad ? '#FFFFFF' : S2.blue, color: bad ? S2.orange : '#FFFFFF', border: `2px solid ${bad ? S2.orange : S2.blue}` }}>{p.n}</span>; })}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', color: colOf(r) }}>{stOf(r)}</span>
                  <span style={{ fontFamily: mono, fontSize: 14, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{hid(r) ? HID : r.score === null ? <span style={{ color: '#B0B8C1' }}>—</span> : <><b>{r.score}</b><span style={{ color: S2.sub }}> / 100</span></>}</span>
                  <span style={{ display: 'flex', justifyContent: 'center' }} title={r.grade?.includes('(상한)') ? '치명적 오류 — 등급 상한 B- 적용' : undefined}>{hid(r) ? <span style={{ color: '#B0B8C1' }}>—</span> : r.score === null ? <span style={{ color: '#B0B8C1' }}>—</span> : <span style={gradeChip((r.grade || '').replace('(상한)', ''), r.grade?.includes('(상한)'))}>{(r.grade || '').replace('(상한)', '')}</span>}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <section style={{ ...S2.card, alignItems: 'center', padding: '40px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{rows.length ? '조건에 맞는 답안 없음' : '제출된 답안 없음'}</span></section>
        )}
        </div>
      </div>
    </Frame>
  );
}
register('InstQueue', Queue);
register('DefInstQueue', Queue);
