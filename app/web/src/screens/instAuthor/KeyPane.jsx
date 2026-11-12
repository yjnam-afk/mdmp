// 출제 › 모범답안 단계: 학생과 같은 화면 (iframe) + 머리줄의 「AI로 빈 칸 채우기」 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」).
//   단추와 상태는 머리줄 (InstAuthor 의 #key-ai-slot) 에 portal 로 — 따로 한 줄을 쓰면 답안 칸이 좁아졌다 (사용자 2026-11-12).
//   비어 있는 모범답안은 열 때 저절로 (돌고 있는 작업이 없으면) · 사내 AI 가 문제지로 글 칸 · 방책도를 채운다 (server grading/keyFill.js — 빈 칸만, 1~3분).
//   끝나면 아래 화면을 다시 읽는다.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../data/api.js';

const btnS = (on) => ({ height: 44, padding: '0 14px', borderRadius: 10, border: on ? 'none' : '1px solid #D1D6DB', background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none', whiteSpace: 'nowrap' });

export function KeyPane({ taskId, src, empty, onFilled }) {
  const [job, setJob] = useState(null);
  const [frame, setFrame] = useState(0);
  const [slot, setSlot] = useState(null);
  const timer = useRef(0);
  useEffect(() => { let n = 0; const find = () => { const el = document.getElementById('key-ai-slot'); if (el) setSlot(el); else if (n++ < 20) requestAnimationFrame(find); }; find(); }, []);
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
    // 비어 있는 모범답안: 돌고 있는 작업이 없으면 저절로 (서버를 다시 켜 작업이 끊겨도 다시)
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') poll('running');
      // 명령서가 바뀌었으면 (stale) AI 가 넣은 칸을 새 문제지로 다시 — 교관이 고친 칸은 그대로 (사용자 2026-11-12 「모범답안 잘못들어간거 같아」)
      else if ((empty || j.stale) && j.state !== 'failed') start();
    }).catch(() => {});
    return () => clearTimeout(timer.current);
  }, [taskId, empty]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = job?.state === 'running';
  const msg = running ? `AI가 채우는 중${job.step && job.step !== '시작' ? ` · ${job.step}` : ''}…`
    : job?.state === 'done' ? 'AI가 빈 칸을 채웠습니다 · 확인하고 고치세요'
      : job?.state === 'failed' ? 'AI 채우기 실패' : '';
  const ctl = (
    <>
      {msg && <span role="status" title={job?.state === 'failed' ? job.error || '' : undefined} style={{ fontSize: 13, color: job?.state === 'failed' ? '#D22030' : '#4E5968', whiteSpace: 'nowrap' }}>{msg}</span>}
      <button type="button" disabled={running} onClick={start} title="문제지로 빈 칸 · 방책도를 AI가 채웁니다 (이미 쓴 칸은 그대로)" style={{ ...btnS(!running), opacity: running ? 0.5 : 1 }}>{running ? '채우는 중…' : 'AI로 빈 칸 채우기'}</button>
    </>
  );
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: '#F7F8FA' }}>
      {slot && createPortal(ctl, slot)}
      <iframe key={frame} title="모범답안 — 학생과 같은 화면" src={src} style={{ flex: 1, width: '100%', border: 'none', display: 'block' }} />
    </div>
  );
}
