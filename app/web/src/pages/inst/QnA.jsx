// 교관 · 질문 답변 (/i/:taskId/QnA)
//   GET /tasks/:id/questions (답변 대기 먼저 · 최신 순) · 필터 전체 / 답변 대기 / 답변 완료
//   목록 (사용자 2026-11-11 「리스트 형태로 해야 하는거 아녀」): 한 줄 = 상태 · 질문 · 단계 · 답안 · 시각, 누르면 그 자리에서 펼쳐 답변 · 고치기.
//     처음엔 모두 접혀 있다 (사용자 2026-11-12 「왜 맨 위에꺼는 열린 상태로」 — 펼치면 교관 열람으로 기록돼, 보지도 않은 질문을 학생이 못 고쳤다).
//     단계 필터는 없음 — 상태 필터와 겹쳐 헷갈렸다 (단계는 줄마다 보인다)
//   찾기 (사용자 2026-11-12 「과제가 백 개 넘어가면 드롭다운으로 관리하냐」): 과제 드롭다운 대신 검색 칸 하나 — 과제 코드 · 과제명 · 질문 · 답변 ·
//     답안 코드 (블라인드가 아니면 학생 이름 · 아이디도)
//   열람 (사용자 2026-11-11 「상대가 열람하면 고치기는 불가」): 줄을 펼치면 교관 열람 기록 · 학생이 답변을 읽었으면 「고치기」 없음
//   학생 표시: 블라인드 채점(localStorage 'mdmp.inst.blind', 없거나 '1' → 답안 코드) · 답변 저장 · 고치기 → PUT /questions/:id
//   모양은 시안 (AETEM) 부품 S2 — 알약 탭 · 회색 채운 보조 단추 · 회색 안쪽 칸 · 상태는 색 글자 (사용자 2026-11-11 「밋밋하네」 시범 화면)
//   위 영역은 상단 바 하나 + 탭 한 줄 (사용자 「절반이 쓸데없는 상위 영역」) — 과제는 상단 바 작은 줄, 「답안 목록」 은 상단 바 오른쪽
//   제출한 학생은 「답안 보기」 → 답안 평가 (/i/:taskId/Instructor?sub=<id>, GET /tasks/:id/queue 의 답안 코드로 찾음)
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { readBlind } from '../../data/blind.js';
import { useLive } from '../../data/live.js';
import { C, mono, textarea, STAGE_NAMES, Frame, Notice, Loading, S2 } from '../ui.jsx';

function Row({ q, blind, subId, onSaved, nav, taskId, expanded, onToggle, first, showTask }) {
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
  const open = !q.answer;
  const read = !!q.answerSeenAt; // 학생이 답변을 읽음 → 고치기 없음 (서버도 409)
  // 펼치면 교관이 질문을 읽은 것 — 그 뒤 학생은 질문을 고치거나 지울 수 없다 (POST /questions/:id/seen, 처음 한 번)
  const marked = useRef(false);
  useEffect(() => {
    if (!expanded || q.seenAt || marked.current) return;
    marked.current = true;
    api.post(`/questions/${q.id}/seen`).then(onSaved).catch(() => { marked.current = false; });
  }, [expanded]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <li style={{ listStyle: 'none', borderTop: first ? 'none' : `1px solid ${C.line}`, background: expanded ? '#FBFCFD' : '#FFFFFF' }}>
      <button type="button" aria-expanded={expanded} onClick={onToggle}
        style={{ width: '100%', minHeight: 64, boxSizing: 'border-box', padding: '12px 20px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: S2.ink }}>
        {/* 상태는 색 글자 (시안의 「마감 D-1」 처럼) */}
        <span style={{ width: 64, flex: 'none', fontSize: 13, fontWeight: 700, color: open ? S2.orange : S2.green }}>{open ? '답변 대기' : '답변 완료'}</span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.45, ...(expanded ? { whiteSpace: 'pre-wrap' } : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }) }}>{q.text}</span>
          <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{showTask && q.task ? <b style={{ fontWeight: 600, color: S2.ink }}>[{q.task.code}] </b> : null}{STAGE_NAMES[q.stage] || '과제 전반'} · <span style={{ fontFamily: blind ? mono : 'inherit' }}>{who}</span> · {mdhm(q.createdAt)}</span>
        </span>
        <span aria-hidden="true" style={{ flex: 'none', fontSize: 14, color: '#B0B8C1', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
      </button>
      {expanded && (
        <div style={{ padding: '0 20px 16px 98px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!edit ? (
            <div style={{ ...S2.innerBox, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: S2.blue }}>교관 답변</span>
                <span style={{ fontSize: 12, color: S2.sub, flex: 1 }}>{mdhm(q.answeredAt)}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: read ? S2.green : S2.sub }}>{read ? `학생 열람 ${mdhm(q.answerSeenAt)}` : '학생 미열람'}</span>
              </div>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65, color: '#333D4B', whiteSpace: 'pre-wrap' }}>{q.answer}</p>
            </div>
          ) : (
            <textarea autoFocus style={{ ...textarea, minHeight: 96, lineHeight: 1.6, fontSize: 15, padding: '12px 14px', borderRadius: 12, background: S2.inner, border: '1px solid transparent' }} aria-label="답변" value={text} maxLength={4000} placeholder="답변을 입력하세요" onChange={(e) => setText(e.target.value)} />
          )}
          {err && <Notice kind="error">{err}</Notice>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {edit ? <span style={{ flex: 1, fontSize: 12, color: '#B0B8C1' }}>{text.trim().length} / 4000</span> : <span style={{ flex: 1 }} />}
            {subId && <button type="button" style={S2.soft({ height: 40 })} onClick={() => nav(`/i/${taskId}/Instructor?sub=${subId}`)}>답안 보기</button>}
            {!edit && !read && <button type="button" style={S2.soft({ height: 40 })} onClick={() => { setText(q.answer || ''); setEdit(true); }}>고치기</button>}
            {!edit && read && <span style={{ fontSize: 12, color: '#B0B8C1' }}>학생 열람 후 수정 불가</span>}
            {edit && q.answer && <button type="button" style={S2.soft({ height: 40 })} disabled={busy} onClick={() => { setEdit(false); setErr(''); }}>취소</button>}
            {edit && <button type="button" style={S2.primary({ height: 40, fontSize: 15, opacity: busy || !text.trim() ? 0.45 : 1 })} disabled={busy} onClick={save}>{busy ? '저장 중…' : q.answer ? '고쳐 저장' : '답변 저장'}</button>}
          </div>
        </div>
      )}
    </li>
  );
}

// 과제 하나 (/i/:taskId/QnA) · 모든 과제 (/i/questions — 교관 홈 상단 「질문 답변」, 사용자 2026-11-11 「질문 한번에 보는 곳 필요」)
export default function Page() {
  const { taskId } = useParams();
  const every = !taskId;
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [qs, setQs] = useState(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('all');
  const [find, setFind] = useState(''); // 찾기 — 과제 코드 · 과제명 · 질문 · 답변 · 답안 코드 (· 학생)
  const [openId, setOpenId] = useState(null); // 펼친 질문 하나 (처음엔 없음)
  const [blind] = useState(readBlind);
  useEffect(() => {
    setQs(null); setErr('');
    if (every) { api.get('/questions').then(setQs).catch((e) => { setErr(e.message); setQs([]); }); return; }
    api.get(`/tasks/${taskId}`).then(setTask).catch((e) => setErr(e.message));
    api.get(`/tasks/${taskId}/questions`).then(setQs).catch((e) => { setErr(e.message); setQs([]); });
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps
  // 새 질문 · 고친 질문 · 학생이 답변을 읽음 → 목록만 조용히 다시 읽는다 (펼친 칸 · 쓰던 답변은 질문 번호로 그대로) — 처음 연 때 한 번만 읽었다 (점검 2026-11-20 Q-06)
  useLive((d) => {
    if (!['question', 'answer', 'question-seen'].includes(d?.type) || (!every && String(d.taskId) !== String(taskId))) return;
    clearTimeout(Page.t); Page.t = setTimeout(() => api.get(every ? '/questions' : `/tasks/${taskId}/questions`).then(setQs).catch(() => {}), 300);
  });

  if (err && !every && !task) return <Frame title="질문 답변"><Notice kind="error">{err}</Notice></Frame>;
  if ((!every && !task) || !qs) return <Loading />;
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (q) => [q.task && `[${q.task.code}] ${q.task.code} ${q.task.title}`, q.text, q.answer, q.code, STAGE_NAMES[q.stage], !blind && q.student && `${q.student.name} ${q.student.serial}`].filter(Boolean).join(' ').toLowerCase();
  const inTask = words.length ? qs.filter((q) => { const h = hay(q); return words.every((w) => h.includes(w)); }) : qs;
  const waiting = inTask.filter((q) => !q.answer).length;
  const list = inTask.filter((q) => filter === 'all' || (filter === 'open' ? !q.answer : !!q.answer));
  const cur = openId;
  const tabs = [['all', '전체', inTask.length], ['open', '답변 대기', waiting], ['done', '답변 완료', inTask.length - waiting]];
  return (
    // 상단 바 = 제목 한 줄 · 「✕ 닫기」 만 (사용자 2026-11-12 「교관, 학생 모두 질문답변 팝업 상단에 닫기 버튼 외에는 삭제」 — 「답안 목록」 단추를 뺐다)
    <Frame title="질문 답변" sub={every ? '모든 과제' : undefined} task={every ? undefined : task}>
      {/* 한 덩어리로 — Frame 본문은 가로에서 두 단으로 흐르는데 (styles.css .l2f > main column-count), 첫 자식은 전체 폭 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {err && <Notice kind="error">{err}</Notice>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span role="group" aria-label="답변 상태" style={S2.segBox()}>{tabs.map(([k, l, n]) => (
            <button key={k} type="button" aria-pressed={filter === k} style={S2.seg(filter === k)} onClick={() => setFilter(k)}>{l}<span style={{ opacity: 0.55, fontWeight: 500 }}>{n}</span></button>
          ))}</span>
          <span style={{ flex: 1 }} />
          <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flex: '0 1 340px', minWidth: 220 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8B95A1" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ position: 'absolute', left: 14 }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input type="search" aria-label="질문 찾기" value={find} onChange={(e) => { setFind(e.target.value); setOpenId(null); }}
              placeholder={every ? '과제 코드 · 과제명 · 질문 내용 찾기' : '질문 · 답변 내용 찾기'}
              style={{ width: '100%', height: 44, boxSizing: 'border-box', padding: '0 40px 0 40px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 15, fontFamily: 'inherit', outline: 'none' }} />
            {find && <button type="button" aria-label="찾기 지우기" onClick={() => setFind('')} style={{ position: 'absolute', right: 6, width: 32, height: 32, border: 'none', borderRadius: 8, background: 'none', color: '#8B95A1', fontSize: 18, cursor: 'pointer' }}>×</button>}
          </label>
        </div>
        {list.length ? (
          <ul style={{ margin: 0, padding: 0, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
            {list.map((q, i) => (
              <Row key={q.id} q={q} first={i === 0} blind={blind} subId={q.subId} nav={nav} taskId={q.taskId} showTask={every}
                expanded={cur === q.id} onToggle={() => setOpenId(cur === q.id ? null : q.id)}
                onSaved={(r) => setQs((all) => all.map((x) => (x.id === r.id ? { ...x, ...r } : x)))} />
            ))}
          </ul>
        ) : (
          <section style={{ ...S2.card, alignItems: 'center', padding: '40px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{qs.length ? '조건에 맞는 질문 없음' : '받은 질문 없음'}</span></section>
        )}
      </div>
    </Frame>
  );
}
