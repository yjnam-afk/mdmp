// 학생 · 학습자료 (/s/:taskId/Learn) — GET /tasks/:id/learn/public: the 자료집 the instructor registered (우수 사례 ·
// 전형적 오류) with 학습 포인트 · 선정 사유 · 교관 해설 · 상황 변수 · 전술임무과업 and each answer's 도/서식 map.
//   자료 보기  — one card per 자료
//   나란히 비교 — A · B side by side (maps + the 6 rubric areas as 5-step bars: A+/A→5 · B+/B→4 · B-→3 · C→2 · D/F→1);
//                 「내 답안」 (GET /tasks/:id/result) can be one side when the student has a released result.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { GRADES, PASS_INDEX, RUBRIC_DEFAULT } from '../../../../shared/mdmp.js';
import { AtkMap, DefMap } from '../../screens/registry.jsx';
import '../../screens/index.js';
import { layerData } from '../../screens/maps.jsx';
import { approvedCoaOf as approvedCoa } from '../../data/answer.js';
import { C, mono, card, smallBtn, chip, h2, Frame, Notice, Loading, ScoreLine } from '../ui.jsx';
import { studentMenu } from './Result.jsx';

const KIND = { '우수 사례': ['#DFF5EA', C.greenD], '전형적 오류': [C.redBg, C.red] };
const kindChip = (k) => { const [bg, fg] = KIND[k] || ['#F2F4F6', '#333D4B']; return chip(bg, fg); };
// GRADES index → 5단계
const LEVEL = [5, 5, 4, 4, 3, 2, 1, 1];
const level = (g) => (g === null || g === undefined || !GRADES[g] ? 0 : LEVEL[g]);
const gradeColor = (g) => { const gi = GRADES.findIndex((x) => x[0] === g); return gi < 0 ? C.sub : gi <= PASS_INDEX ? C.greenD : C.red; };
const SIDE = { A: C.green, B: C.blue };

function MapBox({ task, data, ann, height = 340 }) {
  const Map = task.type === 'def' ? DefMap : AtkMap;
  const g = ann?.geo?.shapes?.length ? ann.geo : null;
  return (
    // 읽기 전용 지도: 편집기 도구 줄 · 레일 없음 (pb-mini — styles.css)
    <div className="pb-mini" style={{ position: 'relative', height, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}>
      <Map task={task} data={data || {}} extra={g ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: g.shapes, layers: g.layers }] : undefined} showIntel showSustain showC2 />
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
    {x.score != null && <ScoreLine total={x.score} grade={x.grade} size={17} />}{/* 점수는 어디서나 「88 B+」 */}
    {x.mine && <span style={chip(C.gold, C.dark)}>내 답안</span>}
    {x.student?.name && !x.mine && <span style={{ fontSize: 12, color: C.sub }}>{x.student.name}</span>}
  </div>
);

function BookCard({ x, task, onOpen }) {
  return (
    <section style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}><Head x={x} /></div>
        {onOpen && <button type="button" style={smallBtn(false)} onClick={onOpen}>답안 보기</button>}
      </div>
      {x.note && <div style={{ fontSize: 15, lineHeight: 1.6, whiteSpace: 'pre-wrap', background: '#F7F8FA', border: '1px solid #E5E8EB', borderRadius: 10, padding: '10px 14px' }}><span style={{ display: 'block', fontSize: 12, color: C.sub, marginBottom: 2 }}>교관 해설</span>{x.note}</div>}
      {(x.points || []).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: C.sub, width: 84 }}>학습 포인트</span>
          {x.points.map((p) => <span key={p} style={chip(C.greenL, C.greenD)}>{p}</span>)}
        </div>
      )}
      {x.reason && <Field k="선정 사유">{x.reason}</Field>}
      {x.vars && <Field k="상황 변수">{x.vars}</Field>}
      {(x.tmt || []).length > 0 && <Field k="전술임무과업"><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{x.tmt.map((m) => <span key={m} style={chip('#F2F4F6', '#333D4B')}>{m}</span>)}</div></Field>}
      {(x.tags || []).length > 0 && <Field k="치명적 오류"><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{x.tags.map((m) => <span key={m} style={chip(C.redBg, C.red)}>{m}</span>)}</div></Field>}
      {x.comment && <Field k="교관 코멘트">{x.comment}</Field>}
      <MapBox task={task} data={x.map} ann={x.annotations} />
    </section>
  );
}

function Bar({ v, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2 }}>
        {[1, 2, 3, 4, 5].map((k) => <span key={k} style={{ height: 14, borderRadius: 3, background: k <= v ? color : '#F2F4F6' }} />)}
      </div>
      <span style={{ fontFamily: mono, fontSize: 12, width: 14, textAlign: 'right' }}>{v || '—'}</span>
    </div>
  );
}

// preview = { d, task, onClose }: 교관이 학생 화면을 미리 본다 (서버에서 읽지 않고 받은 자료로 · 내 답안 없음)
export default function Page({ preview } = {}) {
  const params = useParams();
  const id = preview ? preview.task.id : params.taskId;
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [task, setTask] = useState(null);
  const [res, setRes] = useState(null);
  const [mode, setMode] = useState('list');
  const [kf, setKf] = useState('전체'); // 자료 보기 거르기: 전체 · 우수 사례 · 전형적 오류 (사용자 2026-11-16 「학생 화면에서는 전체 / 우수 사례 / 전형적 오류 이렇게 필터」)
  const [pick, setPick] = useState({ A: null, B: null });
  useEffect(() => {
    setD(null); setErr(null);
    if (preview) { setD(preview.d); setTask(preview.task); setRes(null); return; }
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
  // 상단 바 한 줄: 학습자료 | 타입 · [번호] 과제명 (사용자 2026-11-12 「탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」)
  const head = preview ? { title: '학생 화면 미리보기', task: t || undefined, onClose: preview.onClose } : { title: '학습자료', task: t || undefined, menu: studentMenu(id, t?.status), current: '학습자료' };
  if (err) {
    const why = err.status === 403 ? '학습자료 공개 전'
      : err.status === 404 ? (t ? '공개된 학습 자료집 없음' : '과제 없음') : err.message;
    return (
      <Frame {...head}>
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
  // 실제 답안지 (1~7단계 읽기 전용): 학생 = /l/ (학습자료 답안) · 교관 미리보기 = /v/ (학생 답안 보기) · 내 답안 = 내 답안 화면
  const openOf = (x) => () => nav(x.mine ? `/s/${id}/Main` : preview ? `/v/${id}/${x.id}/Main` : `/l/${id}/${x.id}/Main`);
  const seg = (on, label, onClick) => <button key={typeof label === 'string' ? label : undefined} type="button" aria-pressed={on} onClick={onClick} style={{ height: 40, padding: '0 14px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{label}</button>;

  return (
    <Frame {...head}>{/* 꼬리줄 없음 — 「교관에게 질문」 「평가 결과」 는 머리줄 탭 (사용자 2026-11-16 「학습 자료 화면에 교관에게 질문? 내 평가 결과? 뭐 이리 많은 버튼이」) */}
      <div style={{ columnSpan: 'all', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        {mode === 'list' && <div role="group" aria-label="사례 거르기" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
          {['전체', '우수 사례', '전형적 오류'].map((k) => { const n = k === '전체' ? book.length : book.filter((x) => x.kind === k).length; return <span key={k} style={{ display: 'contents' }}>{seg(kf === k, <>{k} <span style={{ opacity: 0.6 }}>{n}</span></>, () => setKf(k))}</span>; })}
        </div>}
        <span style={{ flex: 1 }} />
        <div role="group" aria-label="보기" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
        {seg(mode === 'list', '자료 보기', () => setMode('list'))}
        {seg(mode === 'cmp' && !(mineOpt && B?.id === mineOpt.id), '나란히 비교', () => { setMode('cmp'); if (mineOpt && B?.id === mineOpt.id) setPick({ A: defA?.id ?? null, B: defB?.id ?? null }); })}
        {mineOpt && seg(mode === 'cmp' && B?.id === mineOpt.id, '내 답안과 비교', () => { setMode('cmp'); setPick({ A: (A && A.id !== mineOpt.id ? A : defA)?.id ?? null, B: mineOpt.id }); })}
      </div></div>

      {mode === 'list' && book.filter((x) => kf === '전체' || x.kind === kf).map((x) => <BookCard key={x.id} x={x} task={t} onOpen={openOf(x)} />)}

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
          </section>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[['A', A], ['B', B]].map(([side, x]) => (
              <section key={side} style={{ ...card, padding: '12px 12px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ flex: 1, minWidth: 0 }}><Head x={x} side={side} /></div><button type="button" style={smallBtn(false)} onClick={openOf(x)}>답안 보기</button></div>
                <MapBox task={t} data={x.map} ann={x.annotations} height={300} />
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
                <span>영역 · 가중치</span><span><b style={{ color: SIDE.A }}>A</b> {A.code}</span><span><b style={{ color: SIDE.B }}>B</b> {B.code}</span>
              </div>
              {areas.map((a, i) => (
                <div key={a.name} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 1fr', gap: 12, alignItems: 'center', minHeight: 28 }}>
                  <span style={{ fontSize: 13 }}>{a.name} <span style={{ fontFamily: mono, color: C.sub, fontSize: 12 }}>{a.w}%</span></span>
                  <Bar v={A.scores ? level(A.scores[i]) : 0} color={SIDE.A} />
                  <Bar v={B.scores ? level(B.scores[i]) : 0} color={SIDE.B} />
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </Frame>
  );
}
