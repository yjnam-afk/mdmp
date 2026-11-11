// 답안 목록 (InstQueue / DefInstQueue) — 교관. 사용자 2026-11-11 「답안 목록 화면 좀 정리 좀 해주라」: 시안 (gen) 위에 덧칠하던 화면을
//   질문 답변 (pages/inst/QnA.jsx) 과 같은 틀로 다시 씀 — 상단 바 한 줄 → 탭 한 줄 → 넓은 목록 (시안 부품 S2)
//   상단 바: 답안 목록 · [code] title · 오른쪽 학습자료 · 루브릭 (읽기 전용 — 채점 중 고치지 않음) · 모범답안 n/m · 다음 미채점 답안
//   (사용자 2026-11-11 「답안 목록에 없어도 되는 것들」 · 「다시 한번 검수」: 학습자료 · 루브릭 (답안 평가 화면에 있다) · 다음 미채점 답안 (줄마다 「평가」 ·
//    미채점 필터 · 답안 평가의 이전/다음과 겹침) · 모범답안 단추 · 학습자료 후보 필터 · 소요 · 제출 시각 칸 · 미리보기 요약 칸 (줄과 같은 내용) 은 뺐다.
//    상단 바 = 마감 (진행 중 「지금 마감하기」 · 마감 뒤 「결과 공개」) 과 닫기만 · 모범답안이 없으면 안내 한 줄)
//   탭: 상태별 알약 (전체 · 미채점 · 채점 중 · 2차 필요 · 완료 · 단계 부실, 숫자 포함) · 오른쪽 요약 (제출 n/m · 평균 · 2차 일치도) · 이름 보기
//   목록: 답안 · 제출 · 단계별 산출물 (1~7 점, 빠진 단계는 속 빈 주황) · AI 채점 · 상태 · 점수 → 누르면 그 답안 미리보기
//   미리보기 (사용자 「미리 보기는 하나 넣어줘라」): 가로 = 오른쪽 칸 · 세로 = 목록 위 — 승인 방책 도/서식 지도 + 요약 + 「평가 열기」
//   (점수 분포 막대는 뺐다 — 평균은 탭 줄 요약에)
//   GET /tasks/:id/queue (30초마다) · 2차 채점 일치도는 2차 요청 답안의 상세 (GET /submissions/:id) 로 영역 등급 비교
import { useContext, useEffect, useRef, useState } from 'react';
import { register } from './registry.jsx';
import { ScreenCtx } from '../data/ctx.js';
import { api } from '../data/api.js';
import { RUBRIC_DEFAULT, STEPS, computeGrade, stepOutputs } from '../../../shared/mdmp.js';
import { C, TYPE, Frame, Notice, Loading, S2 } from '../pages/ui.jsx';

// 승인된 방책 (5·6단계 결심 → 건의 → 4단계 분석 방책 → 1) — 다른 화면이 가져다 쓴다
export function approvedCoa(steps = {}) {
  const pick = (s) => { const m = String(s || '').match(/방책\s*(\d)/); return m ? m[1] : null; };
  return pick(steps.dec?.decision) || pick(steps.dec?.recommend) || (steps.war?.coa ? String(steps.war.coa) : null) || '1';
}

const BLIND_KEY = 'mdmp.inst.blind';
const readBlind = () => { try { const v = localStorage.getItem(BLIND_KEY); return v === null ? true : v === '1'; } catch { return true; } };
const writeBlind = (on) => { try { localStorage.setItem(BLIND_KEY, on ? '1' : '0'); } catch { /* storage blocked */ } };
const mono = "'IBM Plex Mono', monospace";
const ST_COLOR = { '완료': S2.green, '채점 중': S2.orange, '2차 필요': S2.red, '미채점': S2.sub };
const AI = { done: ['완료', S2.blue], queued: ['대기', S2.sub], running: ['채점 중', S2.orange], wait_key: ['모범답안 대기', S2.sub], failed: ['실패', S2.red] };
const COLS = 'minmax(110px, 1fr) 122px 64px 70px 64px'; // 답안 · 단계별 산출물 · AI · 상태 · 점수 (평가는 오른쪽 미리보기의 단추 하나)
// 한 줄 사유: 한 단계 → 「n단계 산출물 k종 미작성」, 여럿 → 「3·4·6단계 산출물 미작성」
function weakNote(progress = []) {
  const w = progress.filter((p) => p.have < p.req);
  if (!w.length) return '';
  return w.length === 1 ? `${w[0].n}단계 산출물 ${w[0].req - w[0].have}종 미작성` : `${w.map((p) => p.n).join('·')}단계 산출물 미작성`;
}

const KEY_MIN = 8; // server/src/flow.js 와 같은 값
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
      <span style={{ flex: 1 }}>모범답안이 {have ? `덜 작성되어 (${have}/${req})` : '없어'} 답안 {waiting}건의 AI 채점이 기다리고 있습니다. 필수 산출물 {KEY_MIN}개 이상 쓰면 시작합니다.</span>
      <a href={`/k/${taskId}/Main`} onClick={() => { try { sessionStorage.setItem('mdmp.keyBack.' + taskId, `/i/${taskId}/InstQueue`); } catch { /* 비공개 창 */ } }}
        style={{ ...S2.soft({ height: 36, fontSize: 14, padding: '0 12px', background: '#FFFFFF' }), display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>모범답안 쓰기</a>
    </div>
  );
}

const FILTERS = [
  ['전체', () => true], ['미채점', (r) => r.status === '미채점'], ['채점 중', (r) => r.status === '채점 중'], ['2차 필요', (r) => r.status === '2차 필요'],
  ['완료', (r) => r.status === '완료'], ['단계 부실', (r) => r.weak.length > 0]
];

function Queue() {
  const ctx = useContext(ScreenCtx);
  const task = ctx?.task;
  const [q, setQ] = useState(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState('전체');
  const [blind, setBlind] = useState(readBlind);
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
  const head = { title: '답안 목록', sub: `교관 모드 · [${task.code}] ${task.title} · ${TYPE[task.type]?.[0] || ''}` };
  if (!q) return <Frame {...head}>{err ? <Notice kind="error">{err}</Notice> : <Loading />}</Frame>;

  const rows = q.rows, c = q.counts;
  const match = (FILTERS.find(([n]) => n === f) || FILTERS[0])[1];
  const shown = rows.filter(match);
  const done = rows.filter((r) => r.status === '완료' && r.score !== null);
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
      {/* 마감은 제출 현황을 보면서 정한다 — 진행 중: 「지금 마감하기」 (마감 시각 전에 끝낼 때) · 마감 뒤: 「결과 공개」 */}
      {q.task?.status === 'open' && <button type="button" style={S2.soft({ height: 44 })} onClick={() => ctx.nav('Release')}>지금 마감하기</button>}
      {q.task?.status === 'closed' && <button type="button" style={S2.soft({ height: 44 })} onClick={() => ctx.nav('Release')}>결과 공개</button>}
    </>}>
      {/* 한 덩어리 — Frame 본문은 가로에서 두 단으로 흐른다 (styles.css .l2f > main), 첫 자식은 전체 폭 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {err && <Notice kind="error">{err}</Notice>}
        <KeyNotice taskId={task.id} waiting={rows.filter((r) => r.ai === 'wait_key').length} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {FILTERS.map(([n, ok]) => { const k = rows.filter(ok).length; if (n !== '전체' && !k && f !== n) return null;
            return <button key={n} type="button" aria-pressed={f === n} style={S2.pill(f === n)} onClick={() => { setF(n); const top = rows.filter((FILTERS.find(([m]) => m === n) || FILTERS[0])[1]); if (top.length && !top.some((x) => x.id === selId)) pick(top[0]); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{k}</span></button>; })}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 14, color: S2.sub, whiteSpace: 'nowrap' }}>
            제출 <b style={{ color: S2.ink }}>{c.submitted}/{c.total}</b>{avg !== null && <> · 평균 <b style={{ color: S2.blue }}>{avg}</b></>}{cmp ? <> · 2차 일치도 <b style={{ color: S2.ink }}>{Math.round(same / cmp * 100)}%</b></> : null}
          </span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: S2.sub, cursor: 'pointer' }}>
            <input type="checkbox" checked={!blind} onChange={() => { writeBlind(!blind); setBlind(!blind); }} style={{ width: 18, height: 18 }} />이름 보기
          </label>
        </div>
        <div className="q-split">
        {/* 미리보기 = 채점 판단용 (사용자 「미리 보기가 저게 맞나 모르겠다」 — 답안 글 · 지도는 평가 화면에서 읽는다):
            교관 채점 (실제) → AI 예상 (작게 · 교관 확인 전) → 단계별 산출물 (빠진 항목 이름) → 「이 답안 평가하기」 하나 */}
        {sel && (
          <aside className="q-prev" aria-label="선택 답안 미리보기" style={{ ...S2.card, padding: 18, gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <b style={{ flex: 1, fontSize: 17, fontFamily: blind ? mono : 'inherit' }}>{nameOf(sel)}</b>
              <span style={{ fontSize: 14, fontWeight: 700, color: ST_COLOR[sel.status] || S2.sub }}>{sel.status}</span>
            </div>
            {/* 교관 채점 (실제 점수) 먼저 — AI 숫자를 크게 두었더니 「미채점인데 점수가 있다」 로 보였다 (사용자 2026-11-11) */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: S2.sub }}>교관 채점</span>
              {sel.score !== null
                ? <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}><b style={{ fontSize: 26, lineHeight: 1 }}>{sel.score}</b><span style={{ fontSize: 15, color: S2.sub }}>점 · {(sel.grade || '').replace('(상한)', '')}{sel.grade?.includes('(상한)') ? <span style={{ color: S2.red }}> · 치명적 오류 상한</span> : null}</span></span>
                : <span style={{ fontSize: 16, fontWeight: 700, color: ST_COLOR[sel.status] || S2.sub }}>{sel.status === '채점 중' ? '채점 중 — 확정 전' : '아직 채점 안 함'}</span>}
              {sel.secondReq && <span style={{ fontSize: 13, color: S2.red, fontWeight: 600 }}>2차 채점 요청됨</span>}
            </section>
            {(() => {
              const rubric = q.task.rubric || RUBRIC_DEFAULT[task.type];
              const ai = sd?.grade?.ai;
              const aiScores = ai?.areas ? Object.fromEntries(Object.entries(ai.areas).map(([i, a]) => [i, a.gradeIndex])) : null;
              const aiRes = aiScores ? computeGrade(aiScores, [], rubric.areas) : null;
              // AI 는 「예상」 — 작은 글씨 · 연한 색 (교관이 확인해야 점수가 된다)
              return (
                <section style={{ ...S2.innerBox, display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px' }}>
                  <span style={{ fontSize: 13, color: S2.sub }}>{aiRes ? <>AI 예상 <b style={{ color: '#4E5968' }}>{aiRes.total}점 ({aiRes.grade})</b> · 교관 확인 전</> : sd ? (AI[sel.ai]?.[0] ? `AI 채점 ${AI[sel.ai][0]}` : 'AI 채점 전') : '불러오는 중…'}</span>
                  {aiRes && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '2px 12px', fontSize: 12 }}>
                    {rubric.areas.map((a, i) => <span key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, color: S2.sub }}><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span><span style={{ color: '#4E5968', fontWeight: 600 }}>{ai.areas[i]?.grade || '—'}</span></span>)}
                  </div>}
                </section>
              );
            })()}
            {sd && (() => {
              const out = stepOutputs(sd.submission.steps || {}, sd.submission.overlays || [], sd.submission.orgs || []);
              return (
                <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: S2.sub }}>단계별 산출물</span>
                  {/* 다 썼으면 한 줄 · 덜 썼으면 빠진 단계만 (빠진 산출물 이름) — 다 쓴 답안에 초록 「n/n」 일곱 줄은 볼 것이 없다 */}
                  {(() => { const all = STEPS.flatMap((st) => out[st.n] || []); const have = all.filter((x) => x.done).length;
                    return have === all.length ? <span style={{ fontSize: 14, color: S2.green, fontWeight: 600 }}>모두 작성 ({have}/{all.length})</span> : null; })()}
                  {STEPS.map((st) => { const L = out[st.n] || [], have = L.filter((x) => x.done).length, miss = L.filter((x) => !x.done).map((x) => x.name);
                    if (!miss.length) return null;
                    return (
                      <div key={st.n} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <div style={{ display: 'flex', fontSize: 14 }}><span style={{ flex: 1 }}>{st.n} {st.name}</span><b style={{ color: miss.length ? S2.orange : S2.green }}>{have}/{L.length}</b></div>
                        {miss.length > 0 && <span style={{ fontSize: 12, color: S2.orange }}>빠짐: {miss.join(' · ')}</span>}
                      </div>
                    ); })}
                </section>
              );
            })()}
            <button type="button" style={S2.tint({ height: 48, fontSize: 16 })} onClick={() => ctx.nav('Instructor', { sub: sel.id })}>이 답안 평가하기</button>
          </aside>
        )}
        {shown.length ? (
          <div role="table" aria-label="제출 답안 목록" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
            <div role="row" style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
              <span>답안</span><span>단계별 산출물</span><span>AI 채점</span><span>상태</span><span style={{ textAlign: 'right' }}>점수</span>
            </div>
            {shown.map((r, i) => {
              const note = weakNote(r.progress) || (r.secondReq ? '2차 채점 요청' : '');
              const ai = AI[r.ai];
              return (
                // 줄을 누르면 오른쪽 미리보기 → 그 아래 「이 답안 평가하기」 (줄마다 단추를 두지 않는다 — 사용자 「오른쪽에서 버튼 하나로」)
                <div key={r.id} role="row" tabIndex={0} aria-selected={r.id === selId} onClick={() => pick(r)} onKeyDown={(e) => { if (e.key === 'Enter') pick(r); }} aria-label={`${nameOf(r)} · ${r.status}`}
                  style={{ width: '100%', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', minHeight: 60, padding: '8px 20px', border: 'none', borderTop: i ? `1px solid ${C.line}` : 'none', background: r.id === selId ? '#EEF5FF' : '#FFFFFF', boxShadow: r.id === selId ? `inset 3px 0 0 ${S2.blue}` : 'none', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: S2.ink }}>
                  <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <b style={{ fontSize: 15, fontWeight: 600, fontFamily: blind ? mono : 'inherit' }}>{nameOf(r)}</b>
                    {note && <span title={r.weak.join('\n') || undefined} style={{ fontSize: 12, color: r.weak.length ? S2.orange : S2.blue, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{note}</span>}
                  </span>
                  <span style={{ display: 'flex', gap: 4 }}>
                    {r.progress.map((p) => { const bad = p.have < p.req; return <span key={p.n} title={`${p.n}단계 ${p.name} · 필수 산출물 ${p.have} / ${p.req}`} style={{ width: 14, height: 14, boxSizing: 'border-box', borderRadius: '50%', background: bad ? '#FFFFFF' : S2.blue, border: `2px solid ${bad ? S2.orange : S2.blue}` }} />; })}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: ai ? ai[1] : '#B0B8C1' }}>{ai ? ai[0] : '—'}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: ST_COLOR[r.status] || S2.sub }}>{r.status}</span>
                  <span style={{ textAlign: 'right', fontSize: 17, fontWeight: 700 }} title={r.grade?.includes('(상한)') ? '치명적 오류 — 등급 상한 B- 적용' : undefined}>
                    {r.score === null ? <span style={{ color: '#B0B8C1', fontWeight: 400 }}>—</span> : <>{r.score}<span style={{ fontSize: 12, fontWeight: 600, marginLeft: 3, color: S2.sub }}>{(r.grade || '').replace('(상한)', '')}</span></>}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <section style={{ ...S2.card, alignItems: 'center', padding: '40px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{rows.length ? '조건에 맞는 답안이 없습니다' : '아직 제출된 답안이 없습니다'}</span></section>
        )}
        </div>
      </div>
    </Frame>
  );
}
register('InstQueue', Queue);
register('DefInstQueue', Queue);
