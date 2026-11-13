// 모범답안 화면 (/k/:id/… — 학생과 같은 전체 화면) 머리줄의 「AI로 빈 칸 채우기」 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」).
//   출제와 모범답안 입력은 따로 (사용자 2026-11-13 「문제 내는거 따로, 모범답안 입력 따로 아예 분리」 → 완전 분리): 출제 안의 칸 (iframe) 대신
//   이 화면 머리줄 (screens/Rail.jsx, 닫기 왼쪽) 에 둔다.
//   비어 있는 모범답안은 열 때 저절로 (돌고 있는 작업이 없으면) · 명령서가 바뀌었으면 (stale) AI 가 넣은 칸만 새로 — 사내 AI 가 문제지로 글 칸 · 방책도를
//   채운다 (server grading/keyFill.js — 빈 칸만, 1~3분). 끝나면 화면을 다시 읽는다.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';

const btnS = (on) => ({ height: 44, padding: '0 14px', borderRadius: 10, border: on ? 'none' : '1px solid #D1D6DB', background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none', whiteSpace: 'nowrap' });

export function KeyAi({ taskId, empty, onFilled = () => window.location.reload() }) {
  const [job, setJob] = useState(null);
  const timer = useRef(0);
  const poll = (was) => {
    clearTimeout(timer.current);
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') timer.current = setTimeout(() => poll('running'), 3000);
      else if (was === 'running' && j.state === 'done') onFilled();
    }).catch(() => {});
  };
  const start = () => api.post(`/tasks/${taskId}/keysub/ai`, {}).then((j) => { setJob(j); poll('running'); }).catch((e) => setJob({ state: 'failed', error: e.message }));
  useEffect(() => {
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') poll('running');
      else if ((empty || j.stale) && j.state !== 'failed') start();
    }).catch(() => {});
    return () => clearTimeout(timer.current);
  }, [taskId, empty]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = job?.state === 'running';
  const msg = running ? `AI가 채우는 중${job.step && job.step !== '시작' ? ` · ${job.step}` : ''}…`
    : job?.state === 'failed' ? 'AI 채우기 실패' : '';
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
      {msg && <span role="status" title={job?.state === 'failed' ? job.error || '' : undefined} style={{ fontSize: 13, color: job?.state === 'failed' ? '#D22030' : '#4E5968', whiteSpace: 'nowrap' }}>{msg}</span>}
      <button type="button" disabled={running} onClick={start} title="문제지로 빈 칸 · 방책도를 AI가 채웁니다 (이미 쓴 칸은 그대로)" style={{ ...btnS(!running), opacity: running ? 0.5 : 1 }}>{running ? '채우는 중…' : 'AI로 빈 칸 채우기'}</button>
    </span>
  );
}
