// 실시간 알림: 화면 아래에 잠깐 뜨는 알림 (7초). 내가 한 일은 알리지 않는다.
// 학생 알림 정책 (사용자 2026-11-16 「학생 알림은 과제 관련, 교관 질문 관련이잖아? 여기도 정책을 정해서 넣어줘」):
//   과제   새 과제 공개 → 내 과제 · 결과 공개 → 평가 결과 · 학습자료 갱신 → 학습자료 (한 과제에 10분에 한 번)
//          작성 마감 → 그 과제를 보고 있을 때만 · 마감 30분 · 10분 전 → 쓰는 중일 때만 (screens/Rail 이 notify 로) · 제한시간 끝 → 자동 제출
//   질문   교관 답변 도착 → 교관에게 질문
//   보내는 쪽: 서버가 과제 대상 학생에게만 · 상태가 바뀔 때만 (moved) — 내용만 고친 것은 알리지 않는다
//   지난 알림은 첫 화면 상단 「알림」 목록 (pages/student/Home Bell) 에 남는다
// 교관: 답안 제출 · 새 질문
import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLive } from '../data/live.js';
import { api } from '../data/api.js';
import { initAppNotify, appNotify, appNotifyOn, syncReminders } from '../data/appNotify.js';
import { C, font } from './ui.jsx';

// 다른 화면에서 알림 띄우기: notify('마감 10분 전')
export const notify = (text, path) => window.dispatchEvent(new CustomEvent('mdmp:notice', { detail: { text, path } }));
const learnShown = new Map(); // 과제 → 마지막 학습자료 알림 시각 (교관이 고칠 때마다 저장된다)
// 알림창 본문 = 과제 이름 (서버 알림에는 과제 번호만 온다) · 교관 「답안 제출 n건」 — 화면으로 돌아오면 0 부터
const NAMES = new Map(), subCount = new Map();
const names = (list) => { for (const t of list || []) NAMES.set(String(t.id), `[${t.code}] ${t.title}`); };
const nameOf = async (id) => { if (!NAMES.has(String(id))) await api.get('/tasks').then(names).catch(() => {}); return NAMES.get(String(id)) || ''; };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') subCount.clear(); });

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
  useEffect(() => {
    const on = (e) => show(e.detail.text, e.detail.path ? ['보기', () => nav(e.detail.path)] : null);
    window.addEventListener('mdmp:notice', on);
    return () => window.removeEventListener('mdmp:notice', on);
  }, []);
  // 앱 알림 (data/appNotify): 앱 시작 · 학생 예약 알림 (마감 30분 · 10분 전 · 과제 공개) — 과제 목록을 받을 때마다 다시 맞춘다
  const stu = user.role === 'student';
  const syncList = () => appNotifyOn() && api.get('/tasks').then((r) => { names(r); if (stu) syncReminders(r); }).catch(() => {});
  useEffect(() => { initAppNotify(nav).then(syncList); }, []);
  useEffect(() => { if (stu && loc.pathname === '/') syncList(); }, [loc.pathname]); // 첫 화면으로 돌아올 때 (단계를 옮길 때마다 읽지 않는다)
  useEffect(() => {
    const v = () => document.visibilityState === 'visible' && syncList();
    document.addEventListener('visibilitychange', v); window.addEventListener('mdmp:remind', syncList); // mdmp:remind = 과제의 제한시간이 시작됨 (screens/Rail)
    return () => { document.removeEventListener('visibilitychange', v); window.removeEventListener('mdmp:remind', syncList); };
  }, []);
  // 알림 하나: 앱이 뒤에 있으면 알림창 (과제 이름을 본문으로) · 아니면 화면 안 알림
  const tell = (text, taskId, path, action = path ? ['보기', go(path)] : null, key) => {
    if (appNotifyOn() && document.visibilityState !== 'visible') { nameOf(taskId).then((n) => appNotify(text, n, path, key)); return; }
    show(text, action);
  };
  useLive((d) => {
    const here = (loc.pathname.match(/^\/[si]\/(\d+)/) || [])[1];
    if (!stu) {
      // 제한시간 끝 자동 제출 (d.auto) 은 알리지 않는다 — 학생이 누른 제출만 (사용자 2026-11-26 「자꾸 교관쪽에 답안제출되었다고 알림이 떠」:
      //   시연 데이터의 쓰는 중 가상 답안이 시간이 지나며 · 서버를 켤 때 한꺼번에 자동 제출됐다). 목록 숫자는 그대로 바뀐다 (useLive 다시 받기)
      if (d.type === 'submitted' && !d.auto) {
        // 알림창에서는 과제마다 하나 (「답안 제출 n건」) — 한 반이 몰아서 내면 알림이 수십 개였다
        const n = (subCount.get(d.taskId) || 0) + 1; subCount.set(d.taskId, n);
        tell(n > 1 && document.visibilityState !== 'visible' ? `답안 제출 ${n}건` : `답안 ${d.code} 제출`, d.taskId, `/i/${d.taskId}/InstQueue`, here ? ['새로 보기', onRefresh] : null, 'sub' + d.taskId);
      } else if (d.type === 'question' && !d.deleted && !d.edited) tell('새 질문', d.taskId, `/i/${d.taskId}/QnA`); // 고친 · 지운 질문에도 「새 질문」 이 떴다 (2026-11-19)
      return;
    }
    if (d.type === 'task' && d.moved) {
      syncList();
      if (d.status === 'open') tell('새 과제 공개', d.taskId, '/');
      else if (d.status === 'released') tell('평가 결과 공개', d.taskId, `/s/${d.taskId}/Result`);
      else if (d.status === 'closed' && String(d.taskId) === here) show('작성 마감, 읽기 전용', null);
    } else if (d.type === 'timeup') { tell('제한시간 끝, 자동 제출', d.taskId, `/s/${d.taskId}/Main`, null); onRefresh(); syncList(); } // 서버가 쓴 데까지 제출했다 (answers/model autoSubmit)
    else if (d.type === 'answer' && d.answered) tell('질문 답변 도착', d.taskId, `/s/${d.taskId}/QnA?q=${d.questionId}`); // 그 질문으로 바로 (QnA.jsx ?q=)
    else if (d.type === 'learn' && Date.now() - (learnShown.get(d.taskId) || 0) > 600000) {
      learnShown.set(d.taskId, Date.now());
      tell('학습자료 갱신', d.taskId, `/s/${d.taskId}/Learn`);
    }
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
