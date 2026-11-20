// 학생 · 교관에게 질문 (/s/:taskId/QnA?stage=n) — POST /tasks/:id/questions {stage 0~7, text} · GET /tasks/:id/questions
// (my questions, newest first) with 답변 대기 / 답변 완료 and the instructor's answer.
// 열람 (사용자 2026-11-11 「상대가 열람하면 고치기는 불가」): 교관이 열기 전 질문만 고치기 · 지우기 (PATCH · DELETE /questions/:id) ·
// 화면에 보인 답변은 읽은 것 (POST /questions/:id/seen — 그 뒤 교관은 답변을 못 고침). 목록 미리받기 (오프라인) 는 열람이 아니다
import { ask } from '../Dialog.jsx';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { C, mono, card, btn, chip, textarea, h2, STAGE_NAMES, Frame, Notice, Loading, S2 } from '../ui.jsx';

const MAX = 2000;

export default function Page() {
  const { taskId: id } = useParams();
  const nav = useNavigate();
  const sp = new URLSearchParams(useLocation().search);
  const q0 = Number(sp.get('stage'));
  const focus = Number(sp.get('q')) || null; // 알림에서 온 질문 하나 (?q=) — 그 질문으로 내려가 테두리 표시
  // 이 화면을 열 때 새 답변이던 질문 — 맨 위에 모으고 「새 답변」 (화면에 나오면 바로 읽음이 되므로 연 때 것을 적어 둔다)
  const [fresh, setFresh] = useState(() => new Set());
  const [task, setTask] = useState(null);
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [stage, setStage] = useState(Number.isInteger(q0) && q0 >= 0 && q0 <= 7 ? q0 : 0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(null); // { id, text }
  // 화면에 나온 답변 = 읽음 (처음 한 번)
  useEffect(() => {
    for (const q of list || []) if (q.answer && !q.answerSeenAt) api.post(`/questions/${q.id}/seen`).then((r) => setList((l) => (l || []).map((x) => (x.id === r.id ? r : x)))).catch(() => {});
  }, [list]);
  const saveEdit = async () => {
    try { const r = await api.patch(`/questions/${edit.id}`, { text: edit.text.trim() }); setList((l) => l.map((x) => (x.id === r.id ? r : x))); setEdit(null); setMsg(['ok', '질문 고침']); }
    catch (e) { setMsg(['error', e.message]); if (e.status === 409) { setEdit(null); api.get(`/tasks/${id}/questions`).then(setList).catch(() => {}); } }
  };
  const remove = async (q) => {
    if (!(await ask('이 질문을 지울까요?', { ok: '삭제', danger: true }))) return;
    try { await api.delete(`/questions/${q.id}`); setList((l) => l.filter((x) => x.id !== q.id)); setMsg(['ok', '질문 지움']); }
    catch (e) { setMsg(['error', e.message]); if (e.status === 409) api.get(`/tasks/${id}/questions`).then(setList).catch(() => {}); }
  };
  useEffect(() => {
    setErr(''); setList(null);
    api.get(`/tasks/${id}`).then(setTask).catch((e) => setErr(e.message));
    api.get(`/tasks/${id}/questions`).then((l) => { setFresh(new Set(l.filter((q) => q.answer && !q.answerSeenAt).map((q) => q.id))); setList(l); }).catch((e) => { setErr(e.message); setList([]); });
  }, [id]);
  // 답변이 오면 목록을 다시 읽는다 — 새 답변은 「새 답변」 으로 위에 (처음 연 때 한 번만 읽었다 — 점검 2026-11-20 Q-06)
  useLive((d) => {
    if (!['answer', 'question-seen'].includes(d?.type) || String(d.taskId) !== String(id)) return;
    api.get(`/tasks/${id}/questions`).then((l) => { setFresh((f) => new Set([...f, ...l.filter((q) => q.answer && !q.answerSeenAt).map((q) => q.id)])); setList(l); }).catch(() => {});
  });
  useEffect(() => { if (focus && list?.length) document.getElementById(`q-${focus}`)?.scrollIntoView({ block: 'center' }); }, [focus, !!list?.length]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // 상단 바 = 제목 한 줄 (교관에게 질문 | 타입 · [번호] 과제명) · 「✕ 닫기」 만 (사용자 2026-11-12 「교관, 학생 모두 질문답변 팝업 상단에 닫기 버튼 외에는 삭제」 —
  //   평가 결과 · 학습자료 · 교관에게 질문 탭을 뺐다. 평가 결과로 가는 길은 아래 막대에 그대로)
  const head = { title: '교관에게 질문', task: t || undefined };
  const len = text.trim().length;
  const answered = (list || []).filter((q) => q.answer).length;
  // 아래 막대: 이동 단추는 왼쪽 · 주 동작 「질문 보내기」 는 오른쪽 (모바일 검수 2026-10-30)
  const footer = (
    <>
      {t?.status === 'open' && <button style={btn(false)} onClick={() => nav(`/s/${id}/Main`)}>답안 작성 화면으로</button>}
      {t?.status === 'released' && t?.submitted && <button style={btn(false)} onClick={() => nav(`/s/${id}/Result`)}>평가 결과</button>}
      <span style={{ flex: 1 }} />
      {t && <button style={{ ...btn(true), opacity: len < 2 || busy ? 0.5 : 1 }} disabled={len < 2 || busy} onClick={send}>{busy ? '보내는 중…' : '질문 보내기'}</button>}
    </>
  );
  if (err && !t) return <Frame {...head} footer={footer}><Notice kind="error">{err}</Notice></Frame>;

  return (
    <Frame {...head} footer={footer}>
      <section style={card}>
        <h2 style={h2}>새 질문</h2>
        {/* 단계: 누르는 칩 (브라우저 select 대신) */}
        {/* 단계 고르기 = 회색 묶음 · 고른 칸 흰색 (단추 규칙 ① — 화면 검수 2026-11-18: 알약 여덟 개가 따로 있었다) */}
        <div role="radiogroup" aria-label="단계" style={S2.segBox({ alignSelf: 'flex-start' })}>
          {STAGE_NAMES.map((n, i) => (
            <button key={i} type="button" role="radio" aria-checked={stage === i} onClick={() => setStage(i)} style={S2.seg(stage === i, { height: 40, fontSize: 13 })}>{n}</button>
          ))}
        </div>
        <textarea aria-label="질문 내용" rows={5} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="질문 내용" style={{ ...textarea, minHeight: 120, lineHeight: 1.5 }} />
        {msg && <Notice kind={msg[0]}>{msg[1]}</Notice>}
      </section>

      {/* 「내 질문」 머리와 목록을 한 덩어리로 — 가로 2열 흐름에서 머리만 왼쪽, 목록은 오른쪽으로 갈라졌다 (태블릿 점검) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, columnSpan: 'all' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
        <h2 style={{ ...h2, flex: 1 }}>내 질문</h2>
      </div>
      {list === null && <Loading />}
      {err && t && <Notice kind="error">{err}</Notice>}
      {list && !list.length && !err && <section style={card}><span style={{ color: C.sub, fontSize: 14 }}>보낸 질문 없음</span></section>}
      {[...(list || [])].sort((a, b) => fresh.has(b.id) - fresh.has(a.id)).map((q) => (
        <section key={q.id} id={`q-${q.id}`} style={q.id === focus || fresh.has(q.id) ? { ...card, border: `1.5px solid ${S2.blue}` } : card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={chip('#F2F4F6', '#333D4B')}>{STAGE_NAMES[q.stage] || '과제 전반'}</span>
            <span style={q.answer ? chip('#F2F4F6', C.greenD) : chip('#F2F4F6', '#C24700')}>{q.answer ? '답변 완료' : '답변 대기'}</span>
            {fresh.has(q.id) && <span style={{ height: 22, padding: '0 8px', display: 'inline-flex', alignItems: 'center', borderRadius: 999, border: `1px solid ${S2.blue}`, color: S2.blue, fontSize: 12, fontWeight: 600 }}>새 답변</span>}
            <span style={{ flex: 1 }} />
            <span style={{ fontFamily: mono, fontSize: 12, color: C.sub }}>질문 {mdhm(q.createdAt)}</span>
          </div>
          {edit?.id === q.id ? (
            <>
              <textarea aria-label="질문 고치기" rows={4} maxLength={MAX} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} style={{ ...textarea, minHeight: 96, lineHeight: 1.5 }} />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" style={S2.soft({ height: 40 })} onClick={() => setEdit(null)}>취소</button>
                <button type="button" style={S2.primary({ height: 40, fontSize: 15, opacity: edit.text.trim().length < 2 ? 0.45 : 1 })} disabled={edit.text.trim().length < 2} onClick={saveEdit}>고쳐 저장</button>
              </div>
            </>
          ) : <div style={{ fontSize: 15, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{q.text}</div>}
          {!q.answer && edit?.id !== q.id && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ flex: 1, fontSize: 12, color: q.seenAt ? C.greenD : C.sub }}>{q.seenAt ? `교관 확인 ${mdhm(q.seenAt)}` : '교관 확인 전'}</span>
              {!q.seenAt && <button type="button" style={S2.soft({ height: 40 })} onClick={() => setEdit({ id: q.id, text: q.text })}>고치기</button>}
              {!q.seenAt && <button type="button" style={S2.soft({ height: 40, color: S2.red })} onClick={() => remove(q)}>지우기</button>}
            </div>
          )}
          {q.answer ? (
            <div style={{ background: '#F7F8FA', border: '1px solid #E5E8EB', borderRadius: 10, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, color: C.greenD, fontWeight: 700 }}>교관 답변 <span style={{ fontFamily: mono, fontWeight: 400, color: C.sub }}>· {mdhm(q.answeredAt)}</span></span>
              <span style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{q.answer}</span>
            </div>
          ) : null}
        </section>
      ))}
      </div>
    </Frame>
  );
}
