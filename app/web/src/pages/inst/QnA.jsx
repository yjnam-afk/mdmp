// 교관 · 질문 답변 (/i/:taskId/QnA)
//   GET /tasks/:id/questions (답변 대기 먼저 · 최신 순) · 필터 전체 / 답변 대기 / 답변 완료 · 단계(STAGE_NAMES)
//   학생 표시: 블라인드 채점(localStorage 'mdmp.inst.blind', 없거나 '1' → 답안 코드) · 답변 저장 · 고치기 → PUT /questions/:id
//   제출한 학생은 「답안 보기」 → 답안 평가 (/i/:taskId/Instructor?sub=<id>, GET /tasks/:id/queue 의 답안 코드로 찾음)
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { C, mono, card, btn, smallBtn, chip, textarea, TYPE, STAGE_NAMES, Frame, Notice, Loading } from '../ui.jsx';

const readBlind = () => { try { const v = localStorage.getItem('mdmp.inst.blind'); return v === null ? true : v === '1'; } catch { return true; } };

function Question({ q, blind, subId, onSaved, nav, taskId }) {
  const [edit, setEdit] = useState(!q.answer);
  const [text, setText] = useState(q.answer || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const who = blind
    ? (q.code ? `답안 ${q.code}` : '답안 미작성 학생')
    : `${q.student?.name || '학생'} · ${q.student?.serial || ''}${q.code ? ` · 답안 ${q.code}` : ''}`;
  const save = async () => {
    const a = text.trim();
    if (!a) return setErr('답변을 입력하세요');
    setBusy(true); setErr('');
    try { const r = await api.put(`/questions/${q.id}`, { answer: a }); onSaved(r); setEdit(false); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <section style={{ ...card, gap: 10, borderLeft: q.answer ? `1px solid ${C.line}` : `4px solid ${C.gold}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: blind ? mono : 'inherit', fontSize: 14, fontWeight: 700 }}>{who}</span>
        <span style={chip('#E2E6DF', '#3D4640')}>{STAGE_NAMES[q.stage] || '과제 전반'}</span>
        <span style={{ fontFamily: mono, fontSize: 12, color: C.sub }}>{mdhm(q.createdAt)}</span>
        <span style={{ flex: 1 }} />
        {q.answer ? <span style={chip('#DCE7D0', C.greenD)}>답변 완료</span> : <span style={chip(C.warnBg, '#7A4700')}>답변 대기</span>}
        {subId && <button style={btn(false, { height: 44 })} onClick={() => nav(`/i/${taskId}/Instructor?sub=${subId}`)}>답안 보기</button>}
      </div>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{q.text}</p>
      {!edit ? (
        <div style={{ background: C.greenL, border: '1px solid #B9CBA4', borderRadius: 10, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: C.greenD }}>교관 답변</span>
            <span style={{ fontFamily: mono, fontSize: 12, color: C.sub, flex: 1 }}>{mdhm(q.answeredAt)}</span>
            <button style={smallBtn(false)} onClick={() => { setText(q.answer || ''); setEdit(true); }}>고치기</button>
          </div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{q.answer}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea style={{ ...textarea, minHeight: 96, lineHeight: 1.6 }} aria-label="답변" value={text} maxLength={4000} placeholder="답변" onChange={(e) => setText(e.target.value)} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontFamily: mono, fontSize: 11, color: C.sub }}>{text.trim().length} / 4000</span>
            {q.answer && <button style={btn(false)} disabled={busy} onClick={() => { setEdit(false); setErr(''); }}>취소</button>}
            <button style={{ ...btn(true), opacity: busy || !text.trim() ? 0.6 : 1 }} disabled={busy} onClick={save}>{busy ? '저장 중…' : q.answer ? '답변 고쳐 저장' : '답변 저장'}</button>
          </div>
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
    </section>
  );
}

export default function Page() {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [qs, setQs] = useState(null);
  const [subs, setSubs] = useState({});
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('all');
  const [stage, setStage] = useState(null);
  const [blind] = useState(readBlind);
  useEffect(() => {
    api.get(`/tasks/${taskId}`).then(setTask).catch((e) => setErr(e.message));
    api.get(`/tasks/${taskId}/questions`).then(setQs).catch((e) => { setErr(e.message); setQs([]); });
    api.get(`/tasks/${taskId}/queue`).then((r) => setSubs(Object.fromEntries((r.rows || []).map((x) => [x.code, x.id])))).catch(() => {});
  }, [taskId]);

  if (err && !task) return <Frame title="질문 답변" sub="보병학교 · 교관 모드"><Notice kind="error">{err}</Notice></Frame>;
  if (!task || !qs) return <Loading />;
  const id = task.id;
  const menu = [['과제 출제', `/i/${id}/Author`], ['답안 목록', `/i/${id}/InstQueue`], ['결과 공개', `/i/${id}/Release`], ['질문 답변', `/i/${id}/QnA`]];
  const waiting = qs.filter((q) => !q.answer).length;
  const list = qs.filter((q) => (filter === 'all' || (filter === 'open' ? !q.answer : !!q.answer)) && (stage === null || q.stage === stage));
  const stageCount = (i) => qs.filter((q) => q.stage === i).length;

  return (
    <Frame title="질문 답변" sub={`${task.school || '보병학교'} · 교관 모드 · [${task.code}] ${task.title}`} menu={menu} current="질문 답변"
      footer={
        <>
          <span style={{ flex: 1, fontSize: 12, color: C.sub }}>질문 {qs.length}건 · 답변 대기 {waiting}건 · {blind ? '블라인드 (답안 코드 표시)' : '학생 이름 표시'}</span>
          <button style={btn(false)} onClick={() => nav(`/i/${id}/InstQueue`)}>답안 목록</button>
        </>
      }>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={chip(TYPE[task.type][1], TYPE[task.type][2])}>{TYPE[task.type][0]}</span>
        <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>[{task.code}] {task.title}</h2>
        {waiting > 0 ? <span style={chip(C.warnBg, '#7A4700')}>답변 대기 {waiting}</span> : <span style={chip('#DCE7D0', C.greenD)}>모두 답변함</span>}
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      <section style={{ ...card, gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['all', `전체 ${qs.length}`], ['open', `답변 대기 ${waiting}`], ['done', `답변 완료 ${qs.length - waiting}`]].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={filter === k} style={smallBtn(filter === k)} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" aria-pressed={stage === null} style={smallBtn(stage === null)} onClick={() => setStage(null)}>모든 단계</button>
          {STAGE_NAMES.map((n, i) => (
            <button key={i} type="button" aria-pressed={stage === i} style={{ ...smallBtn(stage === i), opacity: stageCount(i) || stage === i ? 1 : 0.55 }} onClick={() => setStage(stage === i ? null : i)}>{n}{stageCount(i) ? ` · ${stageCount(i)}` : ''}</button>
          ))}
        </div>
      </section>
      {list.map((q) => (
        <Question key={q.id} q={q} blind={blind} subId={q.code ? subs[q.code] : null} nav={nav} taskId={id}
          onSaved={(r) => setQs((cur) => cur.map((x) => (x.id === r.id ? { ...x, ...r } : x)))} />
      ))}
      {!list.length && <section style={card}><span style={{ color: C.sub, fontSize: 14 }}>{qs.length ? '해당 질문 없음' : '질문 없음'}</span></section>}
    </Frame>
  );
}
