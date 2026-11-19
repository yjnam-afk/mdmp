// 모범답안 화면 (/k/:id/… — 학생과 같은 전체 화면) 머리줄의 「AI로 빈 칸 채우기」 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」).
//   출제와 모범답안 입력은 따로 (사용자 2026-11-13 「문제 내는거 따로, 모범답안 입력 따로 아예 분리」 → 완전 분리): 출제 안의 칸 (iframe) 대신
//   이 화면 머리줄 (screens/Rail.jsx, 닫기 왼쪽) 에 둔다.
//   비어 있는 모범답안은 열 때 저절로 (돌고 있는 작업이 없으면) · 명령서가 바뀌었으면 (stale) AI 가 넣은 칸만 새로 — 사내 AI 가 문제지로 글 칸 · 방책도를
//   채운다 (server grading/keyFill.js — 빈 칸만, 1~3분). 끝나면 화면을 다시 읽는다.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../data/api.js';

// 단추 규칙 ③ 동작 = 회색 바탕 (파란 단추는 화면 아래 「다음」 하나 — 사용자 2026-11-16 「통일성」)
const btnS = () => ({ height: 44, padding: '0 14px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none', whiteSpace: 'nowrap' });

// 참고 교범 (사용자 2026-11-19 「어떤 교리 사용했는지」 · 「항목마다 교리 나오게 하면 너무 복잡」): 단계 단위 — 지금 단계에서 AI 가 참고한 조항만
//   「참고 교범 n」 단추 → 펼침 (교범 · 문단 · 한국어 요약). 미군 교범 · 북한군 전술 (aetem 조항 카드) — 한국군 야전교범이 아님을 함께 적는다
// getBoundingClientRect 가 배율 (html zoom) 이 곱해진 값을 주는지 — 브라우저마다 달라 한 번 재 본다
let ZR = null;
const ZOOMED_RECT = () => {
  if (ZR !== null) return ZR;
  const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  if (Math.abs(z - 1) < 0.01) return false;
  const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:100px;height:1px;visibility:hidden'; document.body.appendChild(d);
  const w = d.getBoundingClientRect().width; d.remove();
  ZR = Math.abs(w - 100 * z) < Math.abs(w - 100); return ZR;
};
function Refs({ list }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null), pop = useRef(null);
  // 팝업은 화면 맨 위층 (body) 에 띄운다 — 머리줄 안에 두면 방책수립 · 방책분석의 지도 칸 스크롤 막대가 팝업 위로 올라왔다 (사용자 2026-11-19).
  //   위치 = 단추 바로 아래 · 오른쪽 끝 맞춤 (문서 전체에 배율 zoom 이 걸려 있어 getBoundingClientRect 값을 배율로 나눈다)
  const [pos, setPos] = useState(null);
  const place = () => { const el = box.current; if (!el) return; const r = el.getBoundingClientRect(); const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    setPos(ZOOMED_RECT() ? { top: r.bottom / z + 8, right: Math.max(8, (window.innerWidth - r.right) / z) } : { top: r.bottom + 8, right: Math.max(8, window.innerWidth / z - r.right) }); };
  const inside = (t) => (box.current && box.current.contains(t)) || (pop.current && pop.current.contains(t));
  useEffect(() => {
    if (!open) return undefined;
    place();
    const out = (e) => { if (!inside(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    // 바깥 화면을 스크롤하면 닫는다 (사용자 2026-11-19 「교범 팝업이 스크롤 아래로 내려간다」) — 팝업 안 스크롤은 그대로
    const scr = (e) => { if (!inside(e.target)) setOpen(false); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc); document.addEventListener('scroll', scr, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); document.removeEventListener('scroll', scr, true); };
  }, [open]);
  return (
    <span ref={box} style={{ position: 'relative', flex: 'none' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={btnS()}>참고 교범 {list.length}</button>
      {open && pos && createPortal(
        <span ref={pop} role="dialog" aria-label="참고 교범" style={{ position: 'fixed', top: pos.top, right: pos.right, zIndex: 1000, width: 440, maxHeight: 'min(460px, calc(100dvh / var(--z, 1) - 100px))', overflowY: 'auto', overscrollBehavior: 'contain', padding: '14px 16px', borderRadius: 12, background: '#FFFFFF', border: '1px solid #D1D6DB', boxShadow: '0 8px 24px rgba(0,0,0,.14)', display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left', whiteSpace: 'normal' }}>
          <b style={{ fontSize: 15, color: '#191F28' }}>이 단계 AI 작성에 참고한 교범</b>
          {list.map((r, i) => (
            <span key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ alignSelf: 'flex-start', padding: '2px 8px', borderRadius: 6, background: '#F2F4F6', color: '#333D4B', fontSize: 12, fontWeight: 700 }}>{r.b}{r.p ? ` ${r.p}` : ''}</span>
              <span style={{ fontSize: 14, lineHeight: 1.55, color: '#191F28', wordBreak: 'keep-all' }}>{r.ko}</span>
              {r.why && <span style={{ fontSize: 12, lineHeight: 1.5, color: '#6B7684', wordBreak: 'keep-all' }}>{r.why}</span>}
              {/* 이 조항을 근거로 AI 가 쓴 칸 (사용자 2026-11-19 「각각 항목에 참고한 교범」 — 칸 옆 아이콘 대신 여기) */}
              {r.used?.length > 0 && (
                <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, fontSize: 12, color: '#4E5968' }}>
                  <span style={{ marginRight: 2 }}>쓴 칸</span>
                  {r.used.map((n) => <span key={n} style={{ padding: '1px 7px', borderRadius: 6, background: '#E8F3FF', color: '#1B64DA', fontWeight: 600 }}>{n}</span>)}
                </span>
              )}
            </span>
          ))}
          <span style={{ fontSize: 12, lineHeight: 1.5, color: '#8B95A1', borderTop: '1px solid #E5E8EB', paddingTop: 8 }}>미군 교범(FM · ATP)과 북한군 전술 자료입니다. 한국군 야전교범이 아니며, 원칙 참고용입니다.</span>
        </span>,
        document.body
      )}
    </span>
  );
}
export function KeyAi({ taskId, empty, step }) {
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
  const msg = running ? `AI 채우는 중${job.step && job.step !== '시작' ? ` ${job.step}` : ''}…`
    : job?.state === 'failed' && mine.current ? 'AI 채우기에 실패했습니다.'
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
          <b style={{ fontSize: 14, color: '#191F28' }}>명령서 변경으로 AI 칸 다시 채움</b>
          <span>직접 고친 칸 {keptN}개는 새 명령서와 맞는지 확인하세요.</span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{kept.map((x) => <span key={x.step} style={{ padding: '3px 10px', borderRadius: 6, background: '#F2F4F6', color: '#333D4B', fontWeight: 600 }}>{x.step} {x.n}칸</span>)}</span>
          <button type="button" onClick={setSeen} style={{ alignSelf: 'flex-end', height: 36, padding: '0 14px', borderRadius: 8, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>확인</button>
        </span>
      )}
      {!running && step && job?.refs?.steps?.[step]?.length > 0 && <Refs list={job.refs.steps[step]} />}
      {msg && <span role="status" title={job?.state === 'failed' ? job.error || '' : undefined} style={{ fontSize: 13, color: job?.state === 'failed' && mine.current ? '#D22030' : '#4E5968', whiteSpace: 'nowrap' }}>{msg}</span>}
      <button type="button" disabled={running} onClick={start} style={{ ...btnS(!running), opacity: running ? 0.5 : 1 }}>{running ? '채우는 중…' : 'AI로 빈 칸 채우기'}</button>
    </span>
  );
}
