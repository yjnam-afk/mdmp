// 새 비밀번호 설정 (태블릿): 관리자가 등록하거나 비밀번호를 초기화한 계정은 공통 초기 비밀번호로 로그인한다 → 새 비밀번호를
// 정하기 전에는 다른 화면으로 못 간다 (서버도 그 세션의 다른 요청을 막는다). 규칙은 관리자 웹 콘솔과 같다 (shared/account.js)
import { useEffect, useRef, useState } from 'react';
import { api } from '../data/api.js';
import { C, font, btn, input, Notice } from './ui.jsx';
import { PW_RULE, PW_MAX, PW_ERR, pwRuleErr } from '../../../shared/account.js';

export default function PwForce({ user, onDone, onLogout }) {
  const [p1, setP1] = useState(''), [p2, setP2] = useState(''), [show, setShow] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const r1 = useRef(null), r2 = useRef(null);
  useEffect(() => { r1.current?.focus(); }, []);
  const fail = (m, r) => { setErr(m); r.current?.focus(); };
  const save = async () => {
    if (pwRuleErr(p1)) return fail(PW_ERR, r1);
    if (p1 !== p2) return fail('새 비밀번호가 서로 다릅니다.', r2);
    setBusy(true);
    try { onDone(await api.post('/me/password', { next: p1 })); }
    catch (e) { fail(e.message, r1); setBusy(false); }
  };
  const field = (label, ref, v, set, ac, extra) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600, color: C.ink }}>{label}
      <input ref={ref} type={show ? 'text' : 'password'} autoComplete={ac} maxLength={PW_MAX} value={v} onChange={(e) => { set(e.target.value); setErr(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); }} style={input} {...extra} />
    </label>
  );
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg, fontFamily: font, padding: 16, boxSizing: 'border-box' }}>
      <div style={{ width: 'min(440px, 100%)', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '24px 24px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>새 비밀번호 설정</h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: C.sub, lineHeight: 1.6 }}>{user.name} ({user.serial}) — 초기 비밀번호로 로그인했습니다. 계속하려면 새 비밀번호를 정하세요.</p>
        </div>
        {field('새 비밀번호', r1, p1, setP1, 'new-password', { placeholder: PW_RULE })}
        {field('새 비밀번호 확인', r2, p2, setP2, 'new-password')}
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub, minHeight: 32 }}><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} style={{ width: 20, height: 20 }} />비밀번호 보기</label>
        {err && <Notice kind="error">{err}</Notice>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onLogout} style={btn(false)}>로그아웃</button>
          <span style={{ flex: 1 }} />
          <button type="button" disabled={busy} onClick={save} style={btn(true)}>저장</button>
        </div>
      </div>
    </div>
  );
}
