// 새 비밀번호 설정 (태블릿 첫 로그인) — 관리자 웹 · 교관 설정에서 등록하거나 초기화한 계정은 공통 초기 비밀번호로 들어온다.
//   초기 비밀번호 상태에서는 이 화면만 보이고 (서버도 /me · /password · /logout 말고는 403), 저장하면 내 과제 · 과제 현황으로.
//   규칙 · 문구 · 검사 순서는 화면설계 ADM-08 (영문 · 숫자 포함 8~16자, 공백 불가, 지금 비밀번호와 같으면 안 됨) — 검사는 서버 (POST /api/password)
//   (사용자 2026-11-11 「태블릿도 새 비밀번호 정하는 화면 넣어야지」 · 관리자 웹에는 강제 화면 없음)
import { useRef, useState } from 'react';
import { api } from '../data/api.js';
import { C, font } from './ui.jsx';

const PW_RULE = '영문 · 숫자 포함 8~16자';
const field = { height: 52, boxSizing: 'border-box', padding: '0 14px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 17, color: C.ink, fontFamily: font, width: '100%' };
const lab = { display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: C.sub };

export default function PwSetup({ user, onDone, onLogout }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState(null); // { msg, field }
  const [busy, setBusy] = useState(false);
  const r1 = useRef(null), r2 = useRef(null);
  const save = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await api.post('/password', { next: p1, confirm: p2 });
      onDone(r.user);
    } catch (e) {
      const f = e.body?.role;
      setErr({ msg: e.message, field: f });
      (f === 'pw2' ? r2 : r1).current?.focus();
      setBusy(false);
    }
  };
  const enter = (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save(); };
  const bad = (f) => (err?.field === f ? { borderColor: C.red } : null);
  return (
    // 높이 = 화면 (배율 --z 를 나눈 100dvh) · 스크롤 없음 (사용자 2026-11-13 「비밀번호 설정 화면에는 스크롤 안 생기게」 — 100vh 에 배율이 곱해져 화면보다 길었다)
    <div style={{ height: 'calc(100dvh / var(--z, 1))', overflowY: 'auto', /* 평소엔 다 들어가 스크롤 없음 · 자판으로 좁아지면 스크롤 (safe center — 위가 잘리지 않게) */ boxSizing: 'border-box', background: C.bg, color: C.ink, fontFamily: font, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'safe center', gap: 20, padding: '16px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>새 비밀번호 설정</h1>
        <span style={{ fontSize: 15, color: '#6B7684', lineHeight: 1.5 }}>초기 비밀번호로 로그인했습니다. 계속하려면 새 비밀번호를 정하세요.</span>
      </div>
      <section aria-label="새 비밀번호 설정" style={{ width: 560, maxWidth: '100%', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 16, padding: '24px 28px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, color: C.sub }}>
          <span>{user.role === 'instructor' ? '교관' : '학생장교'} · <b style={{ color: C.ink }}>{user.name}</b></span>
          <span style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{user.serial}</span>
        </div>
        <label style={lab}>새 비밀번호
          <input ref={r1} type="password" autoComplete="new-password" autoFocus maxLength={16} placeholder={PW_RULE} value={p1} onChange={(e) => { setP1(e.target.value); setErr(null); }} onKeyDown={enter} style={{ ...field, ...bad('pw1') }} />
        </label>
        <label style={lab}>새 비밀번호 확인
          <input ref={r2} type="password" autoComplete="new-password" maxLength={16} value={p2} onChange={(e) => { setP2(e.target.value); setErr(null); }} onKeyDown={enter} style={{ ...field, ...bad('pw2') }} />
        </label>
        {err && (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, background: C.redBg, fontSize: 13, color: C.red }}>
            <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', background: C.red, color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>!</span>
            <span style={{ flex: 1 }}>{err.msg}</span>
          </div>
        )}
        <button type="button" onClick={save} disabled={busy} style={{ height: 56, borderRadius: 12, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 17, fontWeight: 700, fontFamily: font, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.7 : 1 }}>
          {busy ? '저장 중…' : '저장하고 시작하기'}
        </button>
        <span style={{ fontSize: 12, color: '#6B7684', lineHeight: 1.5 }}>바꾼 비밀번호는 교관 · 관리자도 볼 수 없습니다. 잊으면 교관에게 초기화를 요청하세요.</span>
      </section>
      <button type="button" onClick={onLogout} style={{ height: 40, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.input}`, background: 'transparent', color: '#6B7684', fontSize: 13, fontFamily: font, cursor: 'pointer' }}>로그아웃</button>
    </div>
  );
}
