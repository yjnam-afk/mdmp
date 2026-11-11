// Shared look of the screens added around the prototypes (첫 화면 · 과제 출제 · 결과 공개 · 질문 답변 · 평가 결과 ·
// 학습자료 · 교관에게 질문). Same palette, type, radii and button sizes as the prototypes; 800px tablet frame.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export const C = { ink: '#191F28', sub: '#4E5968', line: '#E5E8EB', input: '#D1D6DB', green: '#3182F6', greenL: '#E8F3FF', greenD: '#027648', dark: '#191F28', dark2: '#333D4B', gold: '#FFBD51', warn: '#E45600', warnBg: '#FFE0B0', red: '#8A1420', redBg: '#FFEEEE', bg: '#F7F8FA', blue: '#1957C2' };
export const font = "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif";
export const mono = "'IBM Plex Mono', monospace";
export const card = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 };
export const btn = (primary, extra) => ({ height: 48, padding: '0 20px', boxSizing: 'border-box', borderRadius: 10, border: primary ? 'none' : `1px solid ${C.input}`, background: primary ? C.green : '#FFFFFF', color: primary ? '#FFFFFF' : C.ink, fontSize: primary ? 16 : 14, fontWeight: 600, cursor: 'pointer', fontFamily: font, ...extra });
export const smallBtn = (on) => ({ height: 44, padding: '0 14px', borderRadius: 10, border: on ? `2px solid ${C.green}` : `1px solid ${C.input}`, background: on ? C.greenL : '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: on ? 700 : 500, cursor: 'pointer', fontFamily: font });
export const chip = (bg, fg) => ({ padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: bg, color: fg, whiteSpace: 'nowrap' });
export const input = { height: 46, boxSizing: 'border-box', padding: '0 12px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 15, color: C.ink, fontFamily: font, width: '100%' };
export const textarea = { boxSizing: 'border-box', padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, color: C.ink, fontFamily: font, resize: 'vertical', width: '100%' };
export const label = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub };
export const h2 = { margin: 0, fontSize: 16, fontWeight: 700 };
export const TYPE = { atk: ['공격', '#FFD4D6', '#A51926'], def: ['방어', '#C9E2FF', '#194AA6'] };
export const STATUS = {
  draft: ['출제 중', '#F2F4F6', '#333D4B'], scheduled: ['공개 예정', '#C9E2FF', '#194AA6'], open: ['진행 중', '#FFE0B0', '#C24700'],
  closed: ['마감 · 채점', '#E8F3FF', '#027648'], released: ['결과 공개', '#DFF5EA', '#027648']
};
export const STAGE_NAMES = ['과제 전반', '1 계획·명령수령', '2 임무분석', '3 방책수립', '4 방책분석', '5 방책비교', '6 방책승인', '7 명령완성'];

// page frame: dark header (like the 단계 바 / 교관 화면 header) with a way back to the 첫 화면, then the body
//   menu: [[label, path]] buttons on the right of the header (current one highlighted)
// fill: 가로에서 두 단 흐름 (columns) 대신 두 칸 격자 — 카드가 화면 높이를 채운다 (교관 결과 공개 · 질문 답변 — 아래가 비었다)
export function Frame({ title, sub, menu, current, right, children, footer, fill = false }) {
  const nav = useNavigate();
  return (
    <div className="l2f" style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', margin: '0 auto', display: 'flex', flexDirection: 'column', background: C.bg, color: C.ink, fontFamily: font }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', background: '#FFFFFF', color: '#191F28', padding: '0 20px', height: 64, flex: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* 나가기는 오른쪽 「✕ 닫기」 하나 — 단계 화면과 같은 자리 (모바일 검수 2026-10-30: 같은 자리가 로그아웃이라 잘못 눌렀다) */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 12, color: '#6B7684', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{title}</span>
        </div>
        {(menu || []).map(([l, to]) => (
          <button key={l} onClick={() => nav(to)} style={{ height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', background: current === l ? '#E8F3FF' : 'transparent', color: current === l ? '#1B64DA' : '#191F28', fontSize: 13, fontWeight: current === l ? 700 : 500, cursor: 'pointer' }}>{l}</button>
        ))}
        {right}
        <button onClick={() => nav('/')} aria-label="닫기 · 첫 화면" style={{ height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: font, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flex: 'none' }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </header>
      <main className={fill ? 'l2g' : undefined} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</main>
      {footer && <footer style={{ height: 72, flex: 'none', boxSizing: 'border-box', padding: '0 20px', display: 'flex', alignItems: 'center', gap: 12, background: '#FFFFFF', borderTop: `1px solid ${C.line}` }}>{footer}</footer>}
    </div>
  );
}
export const Loading = ({ text = '불러오는 중…' }) => <div style={{ padding: 40, textAlign: 'center', color: C.sub, fontFamily: font }}>{text}</div>;
export const Notice = ({ kind = 'info', children }) => {
  const [bg, fg, bd] = kind === 'error' ? [C.redBg, C.red, '#FEAFB4'] : kind === 'warn' ? [C.warnBg, '#C24700', '#FFBD51'] : kind === 'ok' ? ['#E8F3FF', C.greenD, '#90C2FF'] : ['#FFFFFF', C.sub, C.line];
  return <div role={kind === 'error' ? 'alert' : 'status'} style={{ background: bg, color: fg, border: `1px solid ${bd}`, borderRadius: 12, padding: '10px 14px', fontSize: 13 }}>{children}</div>;
};
// two-state confirm button (tap once → "한 번 더 누르면 …" → tap again) — no window.confirm on tablets
// a button that asks first: tap → a small dialog (ask · [취소] [the button's label]) → onConfirm
export function ConfirmButton({ children, ask, onConfirm, style, disabled, danger = true }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={disabled} style={style} onClick={() => setOpen(true)}>{children}</button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={typeof children === 'string' ? children : '확인'} onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, fontFamily: font }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(420px, 100%)', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 14, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 16, boxShadow: '0 12px 32px rgba(0,0,0,0.3)' }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: C.ink, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{ask}</span>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" onClick={() => setOpen(false)} style={{ height: 48, padding: '0 18px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 15, fontFamily: font, cursor: 'pointer' }}>취소</button>
              <button type="button" onClick={() => { setOpen(false); onConfirm(); }} style={{ height: 48, padding: '0 20px', borderRadius: 10, border: 'none', background: danger ? C.red : C.green, color: '#FFFFFF', fontSize: 15, fontWeight: 700, fontFamily: font, cursor: 'pointer' }}>{children}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
