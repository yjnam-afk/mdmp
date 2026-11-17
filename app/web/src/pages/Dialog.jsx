// 묻는 창 · 알리는 창 — 앱 전체가 이 한 모양을 쓴다 (사용자 2026-11-17 「다이어로그 뜨는 곳 있으면 다이어로그 형태를 통일하자」).
//   전에는 브라우저 기본 창 (window.confirm · alert) · 아래에서 올라오는 시트 · 화면마다 따로 그린 창이 섞여 있었다.
//   모양: 가운데 흰 카드 (둥근 14) · 제목 (17 굵게) · 본문 (15) · 단추는 오른쪽 아래, 높이 48 — [취소 (테두리)] [주 단추 (파랑 · 지우는 일은 빨강)]
//   · 바깥을 누르거나 Esc = 취소 · Enter = 주 단추
// 쓰는 법
//   <Dialog title body actions onClose />        화면이 직접 그릴 때 (단추 여러 개 · 목록이 든 창)
//   if (!(await ask('지울까요?', { ok: '삭제', danger: true }))) return;      window.confirm 자리
//   await tell('다른 화면이 먼저 저장했습니다');                               window.alert 자리
//   <DialogHost /> 는 App 에 하나 (ask · tell 이 여기에 그려진다)
import { useEffect, useState } from 'react';

const FONT = "'Pretendard Variable', Pretendard, 'Noto Sans KR', system-ui, sans-serif";
const base = { height: 48, padding: '0 18px', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' };
// kind: 'ghost' 취소 · 'primary' 주 단추 · 'danger' 지우는 주 단추 · 'dangerGhost' 지우는 보조 단추
export const dlgBtn = (kind = 'ghost') => (
  kind === 'primary' ? { ...base, border: 'none', background: '#3182F6', color: '#FFFFFF', fontWeight: 700 }
    : kind === 'danger' ? { ...base, border: 'none', background: '#D22030', color: '#FFFFFF', fontWeight: 700 }
      : kind === 'dangerGhost' ? { ...base, border: '1px solid #D22030', background: '#FFFFFF', color: '#D22030', fontWeight: 600 }
        : { ...base, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28' });

export function Dialog({ title, children, actions, onClose, width = 440, label, z = 500 }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={label || (typeof title === 'string' ? title : '확인')} onClick={() => onClose?.()}
      style={{ position: 'fixed', inset: 0, zIndex: z, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, boxSizing: 'border-box', fontFamily: FONT }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: `min(${width}px, 100%)`, maxHeight: '100%', boxSizing: 'border-box', background: '#FFFFFF', color: '#191F28', borderRadius: 14, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 12px 32px rgba(0,0,0,0.3)', wordBreak: 'keep-all' }}>
        {title && <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.45, whiteSpace: 'pre-line' }}>{title}</div>}
        {children != null && children !== false && <div style={{ fontSize: 15, lineHeight: 1.55, color: '#4E5968', whiteSpace: 'pre-line', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>{children}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 4 }}>{actions}</div>
      </div>
    </div>
  );
}

// ── ask · tell: 어디서든 부르는 묻는 창 (DialogHost 가 그린다)
let show = null; // DialogHost 가 걸어 둔다
const queue = [];
const open = (item) => new Promise((resolve) => { const it = { ...item, resolve }; if (show) show(it); else queue.push(it); });
// 첫 줄 = 제목 · 나머지 = 본문 (window.confirm 에 쓰던 「이름\n설명」 글을 그대로 넘겨도 된다)
const split = (text) => { const [head, ...rest] = String(text ?? '').split('\n'); return [head, rest.join('\n').trim()]; };
export const ask = (text, { ok = '확인', cancel = '취소', danger = false, body } = {}) => { const [t, b] = split(text); return open({ title: t, body: body ?? b, ok, cancel, danger }); };
export const tell = (text, { ok = '확인', body } = {}) => { const [t, b] = split(text); return open({ title: t, body: body ?? b, ok, cancel: null }); };

export function DialogHost() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    show = (it) => setItems((l) => [...l, it]);
    queue.splice(0).forEach(show);
    return () => { show = null; };
  }, []);
  const it = items[0];
  if (!it) return null;
  const done = (v) => { setItems((l) => l.slice(1)); it.resolve(v); };
  return (
    <Dialog title={it.title} onClose={() => done(false)} actions={<>
      {it.cancel && <button type="button" style={dlgBtn('ghost')} onClick={() => done(false)}>{it.cancel}</button>}
      <button type="button" autoFocus style={dlgBtn(it.danger ? 'danger' : 'primary')} onClick={() => done(true)}>{it.ok}</button>
    </>}>{it.body || null}</Dialog>
  );
}
