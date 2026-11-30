// 모범답안 화면 (/k/:id/… — 학생과 같은 전체 화면) 머리줄의 「AI로 빈 칸 채우기」 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」).
//   출제와 모범답안 입력은 따로 (사용자 2026-11-13 「문제 내는거 따로, 모범답안 입력 따로 아예 분리」 → 완전 분리): 출제 안의 칸 (iframe) 대신
//   이 화면 머리줄 (screens/Rail.jsx, 닫기 왼쪽) 에 둔다.
//   최초 빈 답안이나 문서 변경 시 문서 값을 빈 칸에 복사한다. 기존 입력은 보존한다.
//   server grading/keyFill.js는 AI를 호출하지 않으며, 완료 후 화면을 다시 읽는다.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { notify } from '../../pages/LiveNotice.jsx';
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
// 항목마다 참고 교범 (사용자 2026-11-19 「칸은 각각 항목별로 달아달란 얘기」): 답안 화면의 항목 제목 옆에 「교범 n」 —
//   누르면 그 항목의 근거 조항. 화면 (screens/gen) 이 단계마다 달라 제목 글로 찾는다 (서버 keyFill FIELD_NAME → 화면 제목).
//   한 제목에 항목 여럿이면 (「2. 작전의 틀 · 3. 작전개념」) 하나로. 화면이 다시 그려지면 (MutationObserver) 다시 붙인다
const HEADS = {
  '지휘관 최초 계획지침': ['지휘관 최초 계획지침'], '준비명령': ['준비명령'], // 시간사용계획은 교범 표시 없음 (사용자 2026-11-20)
  '명시과업': ['명시과업'], '추정과업': ['추정과업'], '필수과업': ['필수과업'], '준수사항': ['1) 준수사항'], '금지사항': ['2) 금지사항'], '사실 및 가정': ['3) 사실 및 가정'],
  '문제규정': ['문제규정 (Problem Statement)'], '임무': ['임무진술 (Mission Statement)', '임무진술'], '지휘관 의도': ['최초 지휘관 의도', '지휘관 의도 · 목적'],
  '수정된 계획지침': ['수정된 지휘관 계획지침'], 'CCIR · EEFI': ['최초 CCIR · EEFI'],
  '상대적 전투력 비교': ['1. 상대적 전투력 비교 결과', '상대적 전투력 비교 결과'], '작전의 틀': ['2. 작전의 틀 · 3. 작전개념', '작전의 틀', '작전의 틀 (방책 1)'], '작전개념': ['2. 작전의 틀 · 3. 작전개념', '작전개념', '가. 작전개념'],
  '워게임 기록': ['시간 · 사건'], '보완된 방책': ['보완된 방책'], '통합전투력운용도표': ['통합전투력운용도표'], '통합지속지원도표': ['통합지속지원도표'],
  '방책 장단점': ['1. 방책별 장점 · 단점'], '평가요소 비교': ['2. 평가요소 · 가중치 비교표'], '건의': ['건의 방책 · 근거'], '지휘관 결심': ['지휘관 결심'], '조정 · 보완 사항': ['조정 · 보완된 방책 사항'],
  '1. 상황 (적군)': ['1. 상황'], '1. 상황 (아군)': ['1. 상황'], '배속 및 파견': ['1. 상황'], '2. 임무': ['2. 임무'], '핵심과업': ['지휘관 의도 · 목적'], '최종상태': ['지휘관 의도 · 목적'],
  '예하부대 과업': ['나. 예하부대 과업'], '협조지시': ['다. 협조지시'], '4. 지속지원': ['4. 지속지원'], '5. 지휘 및 통신': ['5. 지휘 및 통신'],
};
const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').replace(/\s+/g, ' ').trim();
// 팝업 위치 (단추 아래 · 왼쪽 맞춤) — 배율 (html zoom) 을 고려
// 팝업 자리: 단추 아래 — 아래 공간이 모자라면 위로 (사용자 2026-11-19 「준비명령 교범2.. 팝업이 화면 밖까지 나가버림」) · 높이 = 남은 공간 (배율 html zoom 고려)
const below = (el, alignRight = false) => {
  const r = el.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, k = ZOOMED_RECT() ? z : 1;
  const vw = window.innerWidth / z, vh = window.innerHeight / z, top = r.top / k, bottom = r.bottom / k;
  const down = vh - bottom - 14, up = top - 14, goUp = down < 260 && up > down;
  const v = goUp ? { bottom: vh - top + 6, maxHeight: Math.min(380, up) } : { top: bottom + 6, maxHeight: Math.min(380, Math.max(160, down)) };
  return { ...v, ...(alignRight ? { right: Math.max(8, vw - r.right / k) } : { left: Math.max(8, Math.min(r.left / k, vw - 440)) }) };
};
function RefMarks({ items, dict }) {
  const [open, setOpen] = useState(null); // { names, pos }
  const pop = useRef(null);
  useEffect(() => {
    const names = Object.keys(items).filter((n) => items[n]?.length && HEADS[n]);
    if (!names.length) return undefined;
    let tm = 0;
    const apply = () => {
      const root = document.body; // 화면마다 main 이 여럿 (지도 칸 · 답안 칸) — 전체에서 찾되 팝업 · 머리줄은 뺀다
      const want = new Map(); // 제목 요소 → 항목 이름들
      const leaves = [...root.querySelectorAll('h1,h2,h3,h4,b,strong,span,div,label')].filter((e) => !e.closest('[data-refmark], [role=dialog], header') && (/^H[1-4]$/.test(e.tagName) || [...e.children].every((c) => c.hasAttribute('data-refmark'))) && e.getClientRects().length > 0); // 제목 (h1~h4) 은 안에 작은 글이 있어도 · 보이는 것만 // 보이는 제목만 (숨은 탭 · 틀의 같은 제목 빼고)
      for (const n of names) {
        const el = leaves.find((e) => HEADS[n].includes(ownText(e)));
        if (el) want.set(el, [...(want.get(el) || []), n]);
      }
      // 없어진 · 바뀐 표시 정리 후 붙이기
      for (const m of document.querySelectorAll('[data-refmark]')) if (!want.has(m.parentElement) || m.dataset.refmark !== want.get(m.parentElement).join('|')) m.remove();
      for (const [el, ns] of want) {
        if (el.querySelector(':scope > [data-refmark]')) continue;
        const keys = [...new Set(ns.flatMap((n) => items[n]))];
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.refmark = ns.join('|'); b.title = `${ns.join(' · ')} — AI가 근거로 쓴 교범 조항 ${keys.length}개`;
        b.setAttribute('aria-label', `${ns.join(' · ')} 참고 교범`);
        b.style.cssText = 'margin-left:8px;height:24px;padding:0 8px;border:1px solid #D1D6DB;border-radius:6px;background:#FFFFFF;color:#4E5968;font:600 12px/1 inherit;font-family:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:4px;vertical-align:middle;white-space:nowrap';
        b.innerHTML = '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4E5968" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/></svg>';
        b.append(`교범 ${keys.length}`);
        b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => (o && o.el === b ? null : { el: b, names: ns, keys, pos: below(b) })); };
        el.appendChild(b);
      }
    };
    const mo = new MutationObserver((list) => { if (list.every((x) => x.type === 'childList' && [...x.addedNodes, ...x.removedNodes].every((n) => n.nodeType === 1 && n.hasAttribute?.('data-refmark')))) return; clearTimeout(tm); tm = setTimeout(apply, 150); });
    apply();
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'aria-selected'] }); // 탭을 바꿔 보이게 되면 다시
    return () => { mo.disconnect(); clearTimeout(tm); document.querySelectorAll('[data-refmark]').forEach((m) => m.remove()); };
  }, [JSON.stringify(items)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!pop.current?.contains(e.target) && e.target !== open.el && !open.el.contains(e.target)) setOpen(null); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(null); };
    const scr = (e) => { if (!pop.current?.contains(e.target)) setOpen(null); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc); document.addEventListener('scroll', scr, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); document.removeEventListener('scroll', scr, true); };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <span ref={pop} role="dialog" aria-label={`${open.names.join(' · ')} 참고 교범`} style={{ position: 'fixed', ...open.pos, zIndex: 1000, width: 420, overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px 14px', borderRadius: 12, background: '#FFFFFF', border: '1px solid #D1D6DB', boxShadow: '0 8px 24px rgba(0,0,0,.14)', display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left', whiteSpace: 'normal', fontFamily: 'inherit' }}>
      <b style={{ fontSize: 14, color: '#191F28' }}>{open.names.join(' · ')} — AI 작성 근거</b>
      {open.keys.map((k) => { const r = dict[k] || {}; return (
        <span key={k} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ alignSelf: 'flex-start', padding: '2px 8px', borderRadius: 6, background: '#F2F4F6', color: '#333D4B', fontSize: 12, fontWeight: 700 }}>{k}</span>
          <span style={{ fontSize: 14, lineHeight: 1.55, color: '#191F28', wordBreak: 'keep-all' }}>{r.ko || ''}</span>
          {r.why && <span style={{ fontSize: 12, lineHeight: 1.5, color: '#6B7684', wordBreak: 'keep-all' }}>{r.why}</span>}
        </span>); })}
      <span style={{ fontSize: 12, color: '#8B95A1', borderTop: '1px solid #E5E8EB', paddingTop: 8 }}>미군 교범(FM · ATP)과 북한군 전술 자료입니다. 원칙 참고용입니다.</span>
    </span>,
    document.body
  );
}
// list = 이 단계에서 찾은 조항 · items = 이 단계 칸 → 근거 조항 키 · dict = 조항 키 → 내용 (예전 기록은 items · dict 가 없다 → 찾은 조항만)
function Refs({ list, items = {}, dict = {} }) {
  const [open, setOpen] = useState(false);
  const keyOf = (r) => `${r.b} ${r.p}`.trim();
  for (const r of list) if (!dict[keyOf(r)]) dict = { ...dict, [keyOf(r)]: r };
  const itemNames = Object.keys(items).filter((n) => items[n]?.length);
  // 조항별: 이 단계에서 찾은 조항 + 이 단계 칸이 근거로 쓴 다른 단계 조항
  const refs = [...new Set([...list.map(keyOf), ...itemNames.flatMap((n) => items[n])])];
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
      {/* 펼침 단추 (실행 단추와 구분 — 테두리 · 책 아이콘 · ▾, 사용자 2026-11-19 「교범 버튼 저렇게 해도 되나?」) */}
      <button type="button" aria-expanded={open} aria-haspopup="dialog" title={`이 단계에서 AI가 참고한 교범 조항 ${refs.length}개`} onClick={() => setOpen(!open)}
        style={{ height: 40, padding: '0 10px 0 12px', borderRadius: 10, border: `1px solid ${open ? '#3182F6' : '#D1D6DB'}`, background: open ? '#F2F8FF' : '#FFFFFF', color: '#333D4B', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4E5968" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /><path d="M8 7h7" /></svg>
        참고 교범 {refs.length}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8B95A1" strokeWidth="2.2" strokeLinecap="round" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && pos && createPortal(
        <span ref={pop} role="dialog" aria-label="참고 교범" style={{ position: 'fixed', top: pos.top, right: pos.right, zIndex: 1000, width: 440, maxHeight: 'min(460px, calc(100dvh / var(--z, 1) - 100px))', overflowY: 'auto', overscrollBehavior: 'contain', padding: '14px 16px', borderRadius: 12, background: '#FFFFFF', border: '1px solid #D1D6DB', boxShadow: '0 8px 24px rgba(0,0,0,.14)', display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left', whiteSpace: 'normal' }}>
          <b style={{ fontSize: 15, color: '#191F28' }}>이 단계 AI 작성에 참고한 교범</b>
          {/* 이 단계에서 참고한 조항 전체 · 조항마다 이 단계에서 쓴 칸 (항목마다의 근거는 답안 화면 항목 제목 옆 「교범 n」 — RefMarks) */}
          {refs.map((k) => { const r = dict[k] || {}; const used = itemNames.filter((n) => items[n].includes(k)); return (
            <span key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ alignSelf: 'flex-start', padding: '2px 8px', borderRadius: 6, background: '#F2F4F6', color: '#333D4B', fontSize: 12, fontWeight: 700 }}>{k}</span>
              <span style={{ fontSize: 14, lineHeight: 1.55, color: '#191F28', wordBreak: 'keep-all' }}>{r.ko}</span>
              {r.why && <span style={{ fontSize: 12, lineHeight: 1.5, color: '#6B7684', wordBreak: 'keep-all' }}>{r.why}</span>}
              {used.length > 0 && (
                <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, fontSize: 12, color: '#4E5968' }}>
                  <span style={{ marginRight: 2 }}>쓴 칸</span>
                  {used.map((n) => <span key={n} style={{ padding: '1px 7px', borderRadius: 6, background: '#E8F3FF', color: '#1B64DA', fontWeight: 600 }}>{n}</span>)}
                </span>
              )}
            </span>); })}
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
      if (j.state === 'running') { mine.current = true; poll('running'); } else if ((empty0 && j.state === 'none') || j.stale) start(); // 최초 빈 답안 또는 문서 변경 시 한 번; 채울 값이 없어도 완료 후 반복하지 않는다
    }).catch(() => {});
    return () => clearTimeout(timer.current);
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = job?.state === 'running';
  const [doneAt] = useState(() => { try { return sessionStorage.getItem('mdmp.aiDone.' + taskId); } catch { return null; } });
  const justDone = job?.state === 'done' && !!job.at && doneAt === job.at;
  // 끝 · 실패 안내 = 화면 아래 잠깐 뜨는 알림 (notify — 머리줄에 글을 끼우면 단추가 밀렸다, 사용자 2026-11-19 「나올 때마다 버튼이 밀리는 것도 별로」) ·
  //   한 작업 (job.at) 에 한 번 — 단계를 옮겨도 다시 띄우지 않는다. 문구: 사용자 2026-11-13
  const failed = job?.state === 'failed' && mine.current;
  useEffect(() => {
    if (!(justDone || failed) || !job?.at) return;
    const k = 'mdmp.aiTold.' + taskId;
    try { if (sessionStorage.getItem(k) === job.at) return; sessionStorage.setItem(k, job.at); } catch { /* 비공개 창 */ }
    const tm = setTimeout(() => notify(justDone ? (job.filled ? `문서의 값으로 ${job.filled}개 항목을 채웠습니다. 확인 후 수정하세요.` : '추가로 채울 문서 값이 없습니다. 나머지 항목은 직접 입력하세요.') : `빈 칸 채우기에 실패했습니다. 다시 눌러 주세요.${job.error ? ` (${String(job.error).slice(0, 60)})` : ''}`), 400);
    return () => clearTimeout(tm);
  }, [justDone, failed, job?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepTxt = running && job.step && job.step !== '시작' ? job.step : '';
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
      {/* AI 가 채우는 중에는 숨긴다 (끝나면 화면을 다시 읽어 새 교범) */}
      {!running && step && job?.refs?.items?.[step] && <RefMarks items={job.refs.items[step]} dict={job.refs.dict || {}} />}
      {!running && step && job?.refs?.steps?.[step]?.length > 0 && <Refs list={job.refs.steps[step]} items={job.refs.items?.[step] || {}} dict={job.refs.dict || {}} />}
      {/* 폭 고정 — 「채우는 중 · 3 · 4단계」 처럼 글이 바뀌어도 옆 단추가 움직이지 않게 · 진행 단계는 단추 안에 */}
      <button type="button" disabled={running} onClick={start} title="문서에 있는 값만 빈 칸에 복사합니다. 나머지는 직접 입력하세요." aria-live="polite" style={{ ...btnS(!running), width: 172, overflow: 'hidden', textOverflow: 'ellipsis', opacity: running ? 0.6 : 1 }}>{running ? `채우는 중${stepTxt ? ` · ${stepTxt}` : '…'}` : 'AI로 빈 칸 채우기'}</button>
    </span>
  );
}
