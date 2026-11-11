// 실시간 알림: a short notice at the bottom of the screen when something changes for this user
// (교관: 제출 · 질문 · 과제 상태 / 학생: 마감 · 결과 공개 · 학습자료 · 답변). 「새로 보기」 reloads the current page's data,
// 「보기」 opens the related page. It disappears after a few seconds; nothing is shown for one's own actions.
import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLive } from '../data/live.js';
import { C, font } from './ui.jsx';

const STATUS_TEXT = { open: '작성 시작', scheduled: '공개 예정', closed: '작성 마감', released: '결과 공개', draft: '출제 중' };

export default function LiveNotice({ user, onRefresh }) {
  const nav = useNavigate();
  const loc = useLocation();
  const [note, setNote] = useState(null);
  const go = (path) => () => (path === loc.pathname ? onRefresh() : nav(path));
  const show = (text, action) => {
    const id = Date.now();
    setNote({ id, text, action });
    setTimeout(() => setNote((n) => (n && n.id === id ? null : n)), 7000);
  };
  useLive((d) => {
    const stu = user.role === 'student';
    const here = (loc.pathname.match(/^\/[si]\/(\d+)/) || [])[1];
    if (!stu) {
      if (d.type === 'submitted') show(`답안 ${d.code} 제출`, here ? ['새로 보기', onRefresh] : null);
      else if (d.type === 'question') show('새 질문', ['보기', go(`/i/${d.taskId}/QnA`)]);
      return;
    }
    if (d.type === 'task' && STATUS_TEXT[d.status]) {
      if (d.status === 'released') show('평가 결과 공개', ['보기', go(`/s/${d.taskId}/Result`)]);
      else if (d.status === 'closed') show('작성 마감 · 읽기 전용', null);
      else if (d.status === 'open') show('새 과제 공개', ['보기', go('/')]);
    } else if (d.type === 'answer' && d.answered) show('질문 답변 도착', ['보기', go(`/s/${d.taskId}/QnA`)]);
    else if (d.type === 'learn') show('학습 자료집 공개', ['보기', go(`/s/${d.taskId}/Learn`)]);
  });
  if (!note) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 92, transform: 'translateX(-50%)', zIndex: 1000, display: 'flex', alignItems: 'center', gap: 12, maxWidth: 680, padding: '10px 10px 10px 18px', borderRadius: 16, background: C.dark, color: '#E5E8EB', boxShadow: '0 8px 24px rgba(0,0,0,0.3)', fontFamily: font, fontSize: 14 }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.gold, flex: 'none' }} />
      <span style={{ flex: 1 }}>{note.text}</span>
      {note.action && <button onClick={() => { setNote(null); note.action[1](); }} style={{ height: 40, padding: '0 14px', borderRadius: 10, border: 'none', background: C.gold, color: C.dark, fontWeight: 700, cursor: 'pointer' }}>{note.action[0]}</button>}
      <button onClick={() => setNote(null)} aria-label="닫기" style={{ height: 40, width: 40, borderRadius: 10, border: '1px solid #4E5968', background: 'transparent', color: '#E5E8EB', cursor: 'pointer' }}>✕</button>
    </div>
  );
}
