// 출제 › 모범답안 단계: 학생과 같은 화면 (iframe) + 위 한 줄 「AI로 빈 칸 채우기」 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」)
//   비어 있는 모범답안은 처음 열 때 한 번 저절로 (과제마다 한 번 — localStorage) · 그 뒤로는 단추로. 사내 AI 가 문제지로 글 칸을 채운다
//   (server grading/keyFill.js — 빈 칸만, 1~3분). 끝나면 아래 화면을 다시 읽는다. 도/서식 · 전투편성 · 시간 칸은 교관이 직접
import { useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';

const bar = { flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', background: '#FFFFFF', borderBottom: '1px solid #E5E8EB', fontSize: 14, color: '#191F28' };
const btnS = (on) => ({ height: 40, padding: '0 14px', borderRadius: 10, border: on ? 'none' : '1px solid #D1D6DB', background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' });

export function KeyPane({ taskId, src, empty, onFilled }) {
  const [job, setJob] = useState(null);
  const [frame, setFrame] = useState(0);
  const timer = useRef(0);
  const poll = (was) => {
    clearTimeout(timer.current);
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') timer.current = setTimeout(() => poll('running'), 3000);
      else if (was === 'running' && j.state === 'done') { setFrame((n) => n + 1); onFilled?.(); }
    }).catch(() => {});
  };
  const start = () => api.post(`/tasks/${taskId}/keysub/ai`, {}).then((j) => { setJob(j); poll('running'); }).catch((e) => setJob({ state: 'failed', error: e.message }));
  useEffect(() => {
    // 비어 있는 모범답안: 돌고 있는 작업이 없으면 저절로 (한 번만 표시는 두지 않는다 — 서버를 다시 켜 작업이 끊기면 그대로 멈췄다)
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') poll('running');
      else if (empty && j.state !== 'failed') start();
    }).catch(() => {});
    return () => clearTimeout(timer.current);
  }, [taskId, empty]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = job?.state === 'running';
  const msg = running ? `AI가 모범답안을 채우는 중입니다${job.step && job.step !== '시작' ? ` (${job.step})` : ''} · 1~3분`
    : job?.state === 'done' ? 'AI가 빈 칸을 채웠습니다. 내용을 확인하고 고치세요. 도/서식 · 전투편성 · 시간은 직접 입력합니다.'
      : job?.state === 'failed' ? `AI 채우기 실패: ${job.error || ''}`
        : '문제지로 빈 칸을 AI가 채웁니다. 이미 쓴 칸은 그대로 둡니다.';
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: '#F7F8FA' }}>
      <div style={bar} role="status">
        <span style={{ flex: 1, minWidth: 0, color: job?.state === 'failed' ? '#D22030' : running ? '#191F28' : '#4E5968' }}>{msg}</span>
        <button type="button" disabled={running} onClick={start} style={{ ...btnS(!running), opacity: running ? 0.5 : 1 }}>{running ? '채우는 중…' : 'AI로 빈 칸 채우기'}</button>
      </div>
      <iframe key={frame} title="모범답안 — 학생과 같은 화면" src={src} style={{ flex: 1, width: '100%', border: 'none', display: 'block' }} />
    </div>
  );
}
