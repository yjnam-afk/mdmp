// 학생 · 학습자료 (/s/:taskId/Learn) — GET /tasks/:id/learn/public: the 자료집 the instructor registered (우수 사례 ·
// 전형적 오류) with 학습 포인트 · 선정 사유 · 교관 해설 · 상황 변수 · 전술임무과업 and each answer's 도/서식 map.
//   자료 보기  — one card per 자료
//   나란히 비교 — A · B side by side (maps + the 6 rubric areas as 5-step bars: A+/A→5 · B+/B→4 · B-→3 · C→2 · D/F→1);
//                 「내 답안」 (GET /tasks/:id/result) can be one side when the student has a released result.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { GRADES, PASS_INDEX, RUBRIC_DEFAULT } from '../../../../shared/mdmp.js';
import { AtkMap, DefMap } from '../../screens/registry.jsx';
import '../../screens/index.js';
import { layerData } from '../../screens/maps.jsx';
import { approvedCoa } from '../../screens/InstQueue.jsx';
import { C, mono, card, btn, smallBtn, chip, h2, Frame, Notice, Loading } from '../ui.jsx';
import { studentMenu } from './Result.jsx';

const KIND = { '우수 사례': ['#DCE7D0', C.greenD], '전형적 오류': [C.redBg, C.red] };
const kindChip = (k) => { const [bg, fg] = KIND[k] || ['#E2E6DF', '#3D4640']; return chip(bg, fg); };
// GRADES index → 5단계
const LEVEL = [5, 5, 4, 4, 3, 2, 1, 1];
const level = (g) => (g === null || g === undefined || !GRADES[g] ? 0 : LEVEL[g]);
const gradeColor = (g) => { const gi = GRADES.findIndex((x) => x[0] === g); return gi < 0 ? C.sub : gi <= PASS_INDEX ? C.greenD : C.red; };
const SIDE = { A: C.green, B: C.blue };

function MapBox({ task, data, ann, height = 340 }) {
  const Map = task.type === 'def' ? DefMap : AtkMap;
  const g = ann?.geo?.shapes?.length ? ann.geo : null;
  return (
    <div style={{ position: 'relative', height, borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}` }}>
      <Map task={task} data={data || {}} extra={g ? [{ key: 'ann', label: '교관 주석', color: '#C62828', shapes: g.shapes, layers: g.layers }] : undefined} showIntel showSustain showC2 />
    </div>
  );
}
const Field = ({ k, children }) => (
  <div style={{ display: 'flex', gap: 10, fontSize: 14, lineHeight: 1.55 }}>
    <span style={{ width: 84, flex: 'none', fontSize: 12, color: C.sub, paddingTop: 2 }}>{k}</span>
    <div style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' }}>{children}</div>
  </div>
);
const Head = ({ x, side }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
    {side && <span style={{ ...chip(SIDE[side], '#FFFFFF'), fontFamily: mono }}>{side}</span>}
    {x.kind && <span style={kindChip(x.kind)}>{x.kind}</span>}
    <span style={{ fontFamily: mono, fontSize: 15, fontWeight: 700 }}>{x.code}</span>
    {x.score != null && <span style={{ fontFamily: mono, fontSize: 14 }}>{x.score}점 · <b style={{ color: gradeColor(x.grade) }}>{x.grade}</b></span>}
    {x.mine && <span style={chip(C.gold, C.dark)}>내 답안</span>}
    {x.student?.name && !x.mine && <span style={{ fontSize: 12, color: C.sub }}>{x.student.name}</span>}
  </div>
);

function BookCard({ x, task }) {
  const hasAnn = (x.annotations?.geo?.shapes || []).length > 0;
  return (
    <section style={card}>
      <Head x={x} />
      {(x.points || []).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: C.sub, width: 84 }}>학습 포인트</span>
          {x.points.map((p) => <span key={p} style={chip(C.greenL, C.greenD)}>{p}</span>)}
        </div>
      )}
      {x.reason && <Field k="선정 사유">{x.reason}</Field>}
      {x.note && <Field k="교관 해설"><div style={{ background: C.greenL, borderRadius: 8, padding: '8px 12px' }}>{x.note}</div></Field>}
      {x.vars && <Field k="상황 변수">{x.vars}</Field>}
      {(x.tmt || []).length > 0 && <Field k="전술임무과업"><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{x.tmt.map((m) => <span key={m} style={chip('#E2E6DF', '#3D4640')}>{m}</span>)}</div></Field>}
      {(x.tags || []).length > 0 && <Field k="치명적 오류"><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{x.tags.map((m) => <span key={m} style={chip(C.redBg, C.red)}>{m}</span>)}</div></Field>}
      {x.comment && <Field k="교관 코멘트">{x.comment}</Field>}
      <MapBox task={task} data={x.map} ann={x.annotations} />
      <span style={{ fontSize: 12, color: C.sub }}>방책 {x.coa || '1'}의 도/서식 {Object.keys(x.map || {}).length}종{hasAnn ? ' · 교관 주석 포함' : ''}{x.submittedAt ? ` · 제출 ${mdhm(x.submittedAt)}` : ''}</span>
    </section>
  );
}

function Bar({ v, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2 }}>
        {[1, 2, 3, 4, 5].map((k) => <span key={k} style={{ height: 14, borderRadius: 3, background: k <= v ? color : '#E2E6DF' }} />)}
      </div>
      <span style={{ fontFamily: mono, fontSize: 12, width: 14, textAlign: 'right' }}>{v || '—'}</span>
    </div>
  );
}

export default function Page() {
  const { taskId: id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [task, setTask] = useState(null);
  const [res, setRes] = useState(null);
  const [mode, setMode] = useState('list');
  const [pick, setPick] = useState({ A: null, B: null });
  useEffect(() => {
    setD(null); setErr(null);
    api.get(`/tasks/${id}/learn/public`).then((r) => { setD(r); setTask(r.task); }).catch((e) => { setErr(e); api.get(`/tasks/${id}`).then(setTask).catch(() => {}); });
    api.get(`/tasks/${id}/result`).then(setRes).catch(() => setRes(null));
  }, [id]);

  // 내 답안 as a comparable item (only what the released result shows)
  const mine = useMemo(() => {
    if (!res?.submission) return null;
    const s = res.submission;
    const coa = s.steps?.dec?.approved ? String(s.steps.dec.approved) : approvedCoa(s.steps);
    const scores = {};
    (res.areas || []).forEach((a, i) => { const gi = GRADES.findIndex((g) => g[0] === a.grade); if (gi >= 0) scores[i] = gi; });
    return { id: 'mine', code: s.code, score: res.result?.total ?? null, grade: res.result?.grade ?? null, mine: true, kind: null, scores: res.areas ? scores : null, tags: res.tags || [], coa, map: layerData(s.overlays, coa), annotations: res.annotations || null };
  }, [res]);

  const t = task;
  const head = { title: '학습자료', sub: t ? `[${t.code}] ${t.title}` : '학습자료', menu: studentMenu(id, t?.status), current: '학습자료' };
  if (err) {
    const why = err.status === 403 ? '학습자료 공개 전'
      : err.status === 404 ? (t ? '공개된 학습 자료집 없음' : '과제 없음') : err.message;
    return (
      <Frame {...head} footer={<><span style={{ flex: 1 }} /><button style={btn(false)} onClick={() => nav('/')}>첫 화면</button>{t && <button style={btn(true)} onClick={() => nav(`/s/${id}/QnA`)}>교관에게 질문</button>}</>}>
        <Notice kind={err.status === 403 || err.status === 404 ? 'warn' : 'error'}>{why}</Notice>
      </Frame>
    );
  }
  if (!d) return <Frame {...head}><Loading /></Frame>;

  const book = d.book || [];
  const areas = d.rubric?.areas || RUBRIC_DEFAULT[t.type].areas;
  const mineOpt = book.find((x) => x.mine) || mine;
  const options = [...book, ...(mine && !book.some((x) => x.mine) ? [mine] : [])];
  const byId = (k) => options.find((x) => String(x.id) === String(k));
  const defA = book.find((x) => x.kind === '우수 사례') || book[0];
  const defB = book.find((x) => x.kind === '전형적 오류' && x !== defA) || book.find((x) => x !== defA) || defA;
  const A = byId(pick.A) || defA, B = byId(pick.B) || defB;
  const optLabel = (x) => (x.id === 'mine' ? `내 답안 ${x.code}` : `${x.code} · ${x.kind === '우수 사례' ? '우수' : x.kind === '전형적 오류' ? '오류' : x.kind || ''}${x.mine ? ' · 내 답안' : ''}`);
  const footer = (
    <>
      <button style={btn(false)} onClick={() => nav('/')}>첫 화면</button>
      <span style={{ flex: 1 }} />
      <button style={btn(false)} onClick={() => nav(`/s/${id}/QnA?stage=0`)}>교관에게 질문</button>
      {res && <button style={btn(true)} onClick={() => nav(`/s/${id}/Result`)}>내 평가 결과</button>}
    </>
  );

  return (
    <Frame {...head} footer={footer}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 1, fontSize: 13, color: C.sub }}>교관이 고른 자료 {book.length}건 · 우수 사례 {book.filter((x) => x.kind === '우수 사례').length} · 전형적 오류 {book.filter((x) => x.kind === '전형적 오류').length} · 등록 {mdhm(d.registeredAt)}</span>
        <button style={smallBtn(mode === 'list')} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>자료 보기</button>
        <button style={smallBtn(mode === 'cmp')} aria-pressed={mode === 'cmp'} onClick={() => setMode('cmp')}>나란히 비교</button>
        {mineOpt && <button style={smallBtn(mode === 'cmp' && B?.id === mineOpt.id)} aria-pressed={mode === 'cmp' && B?.id === mineOpt.id} onClick={() => { setMode('cmp'); setPick({ A: (A && A.id !== mineOpt.id ? A : defA)?.id ?? null, B: mineOpt.id }); }}>내 답안과 비교</button>}
      </div>

      {mode === 'list' && book.map((x) => <BookCard key={x.id} x={x} task={t} />)}

      {mode === 'cmp' && A && B && (
        <>
          <section style={card}>
            {['A', 'B'].map((side) => (
              <div key={side} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ ...chip(SIDE[side], '#FFFFFF'), fontFamily: mono, width: 14, textAlign: 'center' }}>{side}</span>
                {options.map((x) => {
                  const on = (side === 'A' ? A : B).id === x.id;
                  return <button key={x.id} style={smallBtn(on)} aria-pressed={on} onClick={() => setPick({ ...pick, A: A.id, B: B.id, [side]: x.id })}>{optLabel(x)}</button>;
                })}
              </div>
            ))}
            {!mineOpt && <span style={{ fontSize: 12, color: C.sub }}>「내 답안」 비교: 내 결과 공개 후</span>}
          </section>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[['A', A], ['B', B]].map(([side, x]) => (
              <section key={side} style={{ ...card, padding: '12px 12px', minWidth: 0 }}>
                <Head x={x} side={side} />
                <MapBox task={t} data={x.map} ann={x.annotations} height={300} />
                <span style={{ fontSize: 12, color: C.sub }}>방책 {x.coa || '1'} · 도/서식 {Object.keys(x.map || {}).length}종{(x.annotations?.geo?.shapes || []).length ? ' · 교관 주석 포함' : ''}</span>
                {(x.tags || []).length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{x.tags.map((m) => <span key={m} style={chip(C.redBg, C.red)}>{m}</span>)}</div>}
                {x.points?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{x.points.map((p) => <span key={p} style={chip(C.greenL, C.greenD)}>{p}</span>)}</div>}
                {x.note && <span style={{ fontSize: 13, lineHeight: 1.5 }}>{x.note}</span>}
              </section>
            ))}
          </div>
          <section style={card}>
            <h2 style={h2}>평가 영역 비교</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr 1fr', gap: 12, fontSize: 12, color: C.sub }}>
                <span>영역 (가중치)</span><span><b style={{ color: SIDE.A }}>A</b> {A.code}</span><span><b style={{ color: SIDE.B }}>B</b> {B.code}</span>
              </div>
              {areas.map((a, i) => (
                <div key={a.name} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 1fr', gap: 12, alignItems: 'center', minHeight: 28 }}>
                  <span style={{ fontSize: 13 }}>{a.name} <span style={{ fontFamily: mono, color: C.sub, fontSize: 12 }}>{a.w}%</span></span>
                  <Bar v={A.scores ? level(A.scores[i]) : 0} color={SIDE.A} />
                  <Bar v={B.scores ? level(B.scores[i]) : 0} color={SIDE.B} />
                </div>
              ))}
            </div>
            <span style={{ fontSize: 12, color: C.sub }}>막대 = 영역 등급 5단계 환산 (A+/A→5 · B+/B→4 · B-→3 · C→2 · D/F→1 · 비공개·미채점 —)</span>
          </section>
        </>
      )}
    </Frame>
  );
}
