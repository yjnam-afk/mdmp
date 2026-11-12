// 상단 바 공용 부품 — 교관 첫 화면 (pages/inst/Home.jsx) · 학생 첫 화면 (pages/student/Home.jsx) 이 같이 쓴다
//   (사용자 2026-11-12 「설정 · 로그아웃은 내 이름 누르면 드롭다운으로」 → 「학생 상단 바도 교관과 맞춰」)
//   왼쪽 로고 · 화면 제목 / 오른쪽 도구 단추 (TopBtn) · 내 이름 단추 (Profile: 첫 글자 · 이름 · 역할 ▾ → 메뉴: 이름 · 아이디 / 항목 / 로그아웃)
import { useEffect, useRef, useState } from 'react';
import { font, mono } from './ui.jsx';

export const ghost = { height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 12, border: 'none', background: 'transparent', color: '#333D4B', fontSize: 15, fontWeight: 600, fontFamily: font, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' };
const item = { width: '100%', height: 48, padding: '0 16px', boxSizing: 'border-box', border: 'none', background: 'transparent', color: '#191F28', fontSize: 15, fontFamily: font, textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 };

export const ic = (d) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
export const badge = (n) => n > 0 && <b style={{ minWidth: 20, height: 20, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999, background: '#F57800', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{n}</b>;
export const ICON = {
  question: <path d="M4 5h16v11H9l-5 4z" />,
  bell: <><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9" /><path d="M10 19a2 2 0 0 0 4 0" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c2 .7 3.2 2.5 3.6 5.4" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>
};

// 로고 · 제목 (남는 폭을 차지해 오른쪽 단추를 끝으로 민다)
export function Brand({ title }) {
  return <>
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3182F6" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginRight: 10 }}>
      <path d="M12 3 L21 8 L12 13 L3 8 Z" /><path d="M3 12 L12 17 L21 12" /><path d="M3 16 L12 21 L21 16" />
    </svg>
    <span style={{ flex: 1, minWidth: 0, fontSize: 20, fontWeight: 700, color: '#191F28' }}>{title}</span>
  </>;
}

// 도구 단추 (질문 답변 · 알림): 아이콘 · 글자 · 숫자 (0 이면 숨김)
export function TopBtn({ icon, label, count = 0, onClick, ...rest }) {
  return <button type="button" onClick={onClick} style={ghost} className="hdr-btn" {...rest}>{ic(icon)}{label}{badge(count)}</button>;
}

// 내 이름 단추 + 드롭다운 — items: [{ label, icon, onClick, extra }] · 맨 아래 로그아웃 (빨강). 바깥을 누르거나 Esc 로 닫힌다
export function Profile({ user, role, items = [], dot = false, onLogout }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  const pick = (fn) => () => { setOpen(false); fn(); };
  return (
    <div ref={box} style={{ position: 'relative', flex: 'none' }}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((x) => !x)} style={{ ...ghost, paddingLeft: 6 }} className="hdr-btn">
        <span aria-hidden="true" style={{ position: 'relative', width: 32, height: 32, borderRadius: '50%', background: '#E8F3FF', color: '#1B64DA', fontSize: 14, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          {String(user.name || '').slice(0, 1)}
          {dot && <i style={{ position: 'absolute', top: -1, right: -1, width: 10, height: 10, borderRadius: '50%', background: '#F57800', border: '2px solid #FFFFFF' }} />}
        </span>
        <span>{user.name}<span style={{ marginLeft: 4, fontSize: 13, fontWeight: 500, color: '#8B95A1' }}>{role}</span></span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8B95A1" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', zIndex: 50, width: 240, background: '#FFFFFF', color: '#191F28', border: '1px solid #E5E8EB', borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,.12)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid #F2F4F6' }}>
            <b style={{ display: 'block', fontSize: 16 }}>{user.name} {role}</b>
            <span style={{ fontSize: 13, color: '#8B95A1', fontFamily: mono }}>{user.serial}</span>
          </div>
          {items.map((it) => (
            <button key={it.label} type="button" role="menuitem" onClick={pick(it.onClick)} style={item} className="hdr-item">{ic(it.icon)}<span style={{ flex: 1 }}>{it.label}</span>{it.extra}</button>
          ))}
          {items.length > 0 && <div style={{ height: 1, background: '#F2F4F6' }} />}
          <button type="button" role="menuitem" onClick={pick(onLogout)} style={{ ...item, color: '#E5484D' }} className="hdr-item">{ic(ICON.logout)}로그아웃</button>
        </div>
      )}
    </div>
  );
}
