// 학생 · 교관에게 질문 (/s/:taskId/QnA?stage=n) — POST /tasks/:id/questions {stage 0~7, text} · GET /tasks/:id/questions
// (my questions, newest first) with 답변 대기 / 답변 완료 and the instructor's answer.
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { C, mono, card, btn, chip, textarea, input, label, h2, STAGE_NAMES, Frame, Notice, Loading } from '../ui.jsx';
import { studentMenu } from './Result.jsx';

const MAX = 2000;

export default function Page() {
  const { taskId: id } = useParams();
  const nav = useNavigate();
  const q0 = Number(new URLSearchParams(useLocation().search).get('stage'));
  const [task, setTask] = useState(null);
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [stage, setStage] = useState(Number.isInteger(q0) && q0 >= 0 && q0 <= 7 ? q0 : 0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    setErr(''); setList(null);
    api.get(`/tasks/${id}`).then(setTask).catch((e) => setErr(e.message));
    api.get(`/tasks/${id}/questions`).then(setList).catch((e) => { setErr(e.message); setList([]); });
  }, [id]);

  const send = async () => {
    setBusy(true); setMsg(null);
    try {
      const q = await api.post(`/tasks/${id}/questions`, { stage, text: text.trim() });
      setList((l) => [q, ...(l || [])]);
      setText('');
      setMsg(['ok', '질문 보냄']);
    } catch (e) { setMsg(['error', e.message]); }
    setBusy(false);
  };

  const t = task;
  const head = { title: '교관에게 질문', sub: t ? `[${t.code}] ${t.title}` : '교관에게 질문', menu: studentMenu(id, t?.status), current: '교관에게 질문' };
  const len = text.trim().length;
  const answered = (list || []).filter((q) => q.answer).length;
  const footer = (
    <>
      <button style={btn(false)} onClick={() => nav('/')}>첫 화면</button>
      <span style={{ flex: 1 }} />
      {t?.status === 'open' && <button style={btn(false)} onClick={() => nav(`/s/${id}/Main`)}>답안 작성 화면으로</button>}
      {t?.status === 'released' && <button style={btn(false)} onClick={() => nav(`/s/${id}/Result`)}>평가 결과</button>}
    </>
  );
  if (err && !t) return <Frame {...head} footer={footer}><Notice kind="error">{err}</Notice></Frame>;

  return (
    <Frame {...head} footer={footer}>
      <section style={card}>
        <h2 style={h2}>새 질문</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 12, alignItems: 'start' }}>
          <label style={label}>
            단계
            <select value={stage} onChange={(e) => setStage(Number(e.target.value))} style={{ ...input, background: '#FFFFFF' }}>
              {STAGE_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}
            </select>
          </label>
          <label style={label}>
            질문 내용
            <textarea rows={5} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="질문 내용" style={{ ...textarea, minHeight: 120, lineHeight: 1.5 }} />
          </label>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1, fontSize: 12, color: C.sub }}>
            <span style={{ fontFamily: mono }}>{len} / {MAX}</span>
          </span>
          <button style={{ ...btn(true), opacity: len < 2 || busy ? 0.5 : 1 }} disabled={len < 2 || busy} onClick={send}>{busy ? '보내는 중…' : '질문 보내기'}</button>
        </div>
        {msg && <Notice kind={msg[0]}>{msg[1]}</Notice>}
      </section>

      {/* 「내 질문」 머리와 목록을 한 덩어리로 — 가로 2열 흐름에서 머리만 왼쪽, 목록은 오른쪽으로 갈라졌다 (태블릿 점검) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, columnSpan: 'all' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
        <h2 style={{ ...h2, flex: 1 }}>내 질문</h2>
        {list && list.length > 0 && <span style={{ fontSize: 13, color: C.sub }}>{list.length}건 · 답변 완료 {answered} · 답변 대기 {list.length - answered}</span>}
      </div>
      {list === null && <Loading />}
      {err && t && <Notice kind="error">{err}</Notice>}
      {list && !list.length && !err && <section style={card}><span style={{ color: C.sub, fontSize: 14 }}>보낸 질문 없음</span></section>}
      {(list || []).map((q) => (
        <section key={q.id} style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={chip('#E2E6DF', '#3D4640')}>{STAGE_NAMES[q.stage] || '과제 전반'}</span>
            <span style={q.answer ? chip('#DCE7D0', C.greenD) : chip(C.warnBg, '#7A4700')}>{q.answer ? '답변 완료' : '답변 대기'}</span>
            <span style={{ flex: 1 }} />
            <span style={{ fontFamily: mono, fontSize: 12, color: C.sub }}>질문 {mdhm(q.createdAt)}</span>
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{q.text}</div>
          {q.answer ? (
            <div style={{ background: C.greenL, border: '1px solid #B9CBA4', borderRadius: 8, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, color: C.greenD, fontWeight: 700 }}>교관 답변 <span style={{ fontFamily: mono, fontWeight: 400, color: C.sub }}>· {mdhm(q.answeredAt)}</span></span>
              <span style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{q.answer}</span>
            </div>
          ) : <span style={{ fontSize: 13, color: C.sub }}>답변 대기</span>}
        </section>
      ))}
      </div>
    </Frame>
  );
}
