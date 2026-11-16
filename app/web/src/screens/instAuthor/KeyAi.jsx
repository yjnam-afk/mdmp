// 모범답안 화면 (/k/:id/… — 학생과 같은 전체 화면) 머리줄의 「AI로 빈 칸 채우기」 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」).
//   출제와 모범답안 입력은 따로 (사용자 2026-11-13 「문제 내는거 따로, 모범답안 입력 따로 아예 분리」 → 완전 분리): 출제 안의 칸 (iframe) 대신
//   이 화면 머리줄 (screens/Rail.jsx, 닫기 왼쪽) 에 둔다.
//   비어 있는 모범답안은 열 때 저절로 (돌고 있는 작업이 없으면) · 명령서가 바뀌었으면 (stale) AI 가 넣은 칸만 새로 — 사내 AI 가 문제지로 글 칸 · 방책도를
//   채운다 (server grading/keyFill.js — 빈 칸만, 1~3분). 끝나면 화면을 다시 읽는다.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';

// 단추 규칙 ③ 동작 = 회색 바탕 (파란 단추는 화면 아래 「다음」 하나 — 사용자 2026-11-16 「통일성」)
const btnS = () => ({ height: 44, padding: '0 14px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none', whiteSpace: 'nowrap' });

export function KeyAi({ taskId, empty }) {
  // 비어 있는지는 화면을 열 때 한 번만 본다 — 교관이 칸을 지워 다시 쓰는 중에 AI 가 저절로 다시 채우지 않게
  const empty0 = useRef(empty).current;
  const [job, setJob] = useState(null);
  // 이 화면에서 시작한 작업만 「실패」로 보인다. 예전 실패 (다른 때 · 서버에 남은 기록) 를 열자마자 띄우지 않는다 (사용자 2026-11-13 「버튼 누르고 실패해야 실패 아님?」)
  const mine = useRef(false);
  const timer = useRef(0);
  const poll = (was) => {
    clearTimeout(timer.current);
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') timer.current = setTimeout(() => poll('running'), 3000);
      else if (was === 'running' && j.state === 'done') { // 채운 칸을 화면에 다시 읽는다. 다시 읽은 뒤 「채웠습니다」 안내를 띄우려고 이 작업 (j.at) 을 적어 둔다
        try { sessionStorage.setItem('mdmp.aiDone.' + taskId, j.at); } catch { /* 비공개 창 */ }
        window.location.reload();
      }
    }).catch(() => {});
  };
  const start = () => { mine.current = true; return api.post(`/tasks/${taskId}/keysub/ai`, {}).then((j) => { setJob(j); poll('running'); }).catch((e) => setJob({ state: 'failed', error: e.message })); };
  useEffect(() => {
    api.get(`/tasks/${taskId}/keysub/ai`).then((j) => {
      setJob(j);
      if (j.state === 'running') { mine.current = true; poll('running'); } else if (empty0 || j.stale) start(); // 비었거나 명령서가 바뀌었으면 열 때 한 번 (예전에 실패했어도 다시)
    }).catch(() => {});
    return () => clearTimeout(timer.current);
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = job?.state === 'running';
  const [doneAt] = useState(() => { try { return sessionStorage.getItem('mdmp.aiDone.' + taskId); } catch { return null; } });
  const justDone = job?.state === 'done' && !!job.at && doneAt === job.at;
  const msg = running ? `AI가 채우는 중${job.step && job.step !== '시작' ? ` · ${job.step}` : ''}…`
    : job?.state === 'failed' && mine.current ? 'AI 채우기에 실패했습니다. 다시 누르세요.'
    : justDone ? 'AI가 빈 칸을 채웠습니다. 확인 후 수정하세요.' : ''; // 문구: 사용자 2026-11-13
  // 명령서가 바뀌어 다시 채운 뒤: 교관이 고친 칸은 그대로 두었다 — 옛 명령서 기준이니 확인하라고 (단계마다 칸 수)
  const kept = job?.state === 'done' && job.refilled ? job.kept || [] : [];
  // 한 번 확인하면 같은 작업 (job.at) 으로는 다시 띄우지 않는다 — 화면을 다시 읽어도
  const [seenAt, setSeenAt] = useState(() => { try { return sessionStorage.getItem('mdmp.keptSeen.' + taskId); } catch { return null; } });
  const seen = !!job?.at && seenAt === job.at;
  const setSeen = () => { try { sessionStorage.setItem('mdmp.keptSeen.' + taskId, job.at); } catch { /* 비공개 창 */ } setSeenAt(job.at); };
  const keptN = kept.reduce((n, x) => n + x.n, 0);
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none', position: 'relative' }}>
      {keptN > 0 && !seen && (
        <span role="status" style={{ position: 'absolute', top: 52, right: 0, zIndex: 30, width: 340, padding: '12px 14px', borderRadius: 12, background: '#FFFFFF', border: '1px solid #D1D6DB', boxShadow: '0 8px 24px rgba(0,0,0,.12)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: '#4E5968', lineHeight: 1.5, whiteSpace: 'normal' }}>
          <b style={{ fontSize: 14, color: '#191F28' }}>명령서가 바뀌어 AI가 쓴 칸을 다시 채웠습니다.</b>
          <span>직접 고친 칸 {keptN}개는 그대로 두었습니다. 새 명령서에 맞는지 확인하십시오.</span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{kept.map((x) => <span key={x.step} style={{ padding: '3px 10px', borderRadius: 6, background: '#F2F4F6', color: '#333D4B', fontWeight: 600 }}>{x.step} {x.n}칸</span>)}</span>
          <button type="button" onClick={setSeen} style={{ alignSelf: 'flex-end', height: 36, padding: '0 14px', borderRadius: 8, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>확인</button>
        </span>
      )}
      {msg && <span role="status" title={job?.state === 'failed' ? job.error || '' : undefined} style={{ fontSize: 13, color: job?.state === 'failed' && mine.current ? '#D22030' : '#4E5968', whiteSpace: 'nowrap' }}>{msg}</span>}
      <button type="button" disabled={running} onClick={start} title="문제지로 빈 칸 · 방책도를 AI가 채웁니다 (이미 쓴 칸은 그대로)" style={{ ...btnS(!running), opacity: running ? 0.5 : 1 }}>{running ? '채우는 중…' : 'AI로 빈 칸 채우기'}</button>
    </span>
  );
}
