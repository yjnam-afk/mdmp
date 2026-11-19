// 내 정보 (이름 메뉴 맨 위 — 사용자 2026-11-19 「학생이고 교관이고간에 내 정보를 보는 곳이 없네」 · 「비번 수정하게 해줘야 할까?」 → ㅇㅇ):
//   보기 = 이름 · 아이디 · 구분 · 반 (학생 소속 반 / 교관 담당 반) — 바꾸는 것은 관리자 콘솔 (학교가 관리하는 정보)
//   비밀번호 변경 = 현재 · 새 · 확인 (규칙 · 검사는 서버 POST /password, 첫 로그인 화면 PwSetup 과 같은 문구) — 바꾸면 다른 기기는 로그아웃
import { useEffect, useRef, useState } from 'react';
import { api } from '../data/api.js';
import { C, font } from './ui.jsx';

const PW_RULE = '영문 · 숫자 포함 8~16자';
const field = { height: 48, boxSizing: 'border-box', padding: '0 14px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 16, color: C.ink, fontFamily: font, width: '100%' };
const lab = { display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: C.sub };
const btn = (pri) => ({ height: 44, padding: '0 18px', borderRadius: 10, border: pri ? 'none' : `1px solid ${C.input}`, background: pri ? C.green : '#FFFFFF', color: pri ? '#FFFFFF' : C.ink, fontSize: 15, fontWeight: 700, fontFamily: font, cursor: 'pointer' });

export function MyInfo({ user, onClose }) {
  const [info, setInfo] = useState(null);
  const [pw, setPw] = useState(false);
  const [v, setV] = useState({ cur: '', p1: '', p2: '' });
  const [err, setErr] = useState(null); // { msg, field }
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const r0 = useRef(null), r1 = useRef(null), r2 = useRef(null);
  useEffect(() => { api.get('/me/info').then(setInfo).catch(() => setInfo({ ...user, classes: [] })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [onClose]);
  const u = info || user, inst = u.role === 'instructor';
  const save = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      await api.post('/password', { current: v.cur, next: v.p1, confirm: v.p2 });
      setPw(false); setV({ cur: '', p1: '', p2: '' });
      setDone('비밀번호를 바꿨습니다. 다른 기기에서는 로그아웃되었습니다.');
    } catch (e) {
      const f = e.body?.role;
      setErr({ msg: e.message, field: f });
      (f === 'pw0' ? r0 : f === 'pw2' ? r2 : r1).current?.focus();
    } finally { setBusy(false); }
  };
  const enter = (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save(); };
  const bad = (f) => (err?.field === f ? { borderColor: C.red } : null);
  const set = (k) => (e) => { setV({ ...v, [k]: e.target.value }); setErr(null); };
  const row = (k, val) => (
    <div style={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr)', gap: 12, alignItems: 'baseline', padding: '10px 0', borderTop: `1px solid ${C.line}`, fontSize: 15 }}>
      <span style={{ fontSize: 13, color: C.sub }}>{k}</span><span style={{ minWidth: 0, wordBreak: 'keep-all' }}>{val}</span>
    </div>
  );
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <section role="dialog" aria-label="내 정보" onClick={(e) => e.stopPropagation()}
        style={{ width: 480, maxWidth: '100%', maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 16, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 14, fontFamily: font, color: C.ink, boxShadow: '0 16px 40px rgba(0,0,0,.2)' }}>
        {/* 비밀번호 변경은 같은 창을 바꿔 그린다 (내 정보 아래에 덧붙이면 창이 너무 길었다 — 사용자 2026-11-19 「비밀번호 변경하는 팝업은 왤케 길어」) */}
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{pw ? '비밀번호 변경' : '내 정보'}</h2>
        {!pw && (
          <div>
            {row('이름', u.name)}
            {row('아이디', u.serial)}
            {row('구분', inst ? '교관' : '학생장교')}
            {row(inst ? '담당 반' : '반', (u.classes || []).length ? u.classes.join(', ') : <span style={{ color: C.sub }}>{info ? '없음' : '…'}</span>)}
            <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, fontSize: 13, color: C.sub }}>이름 · 아이디 · 반을 바꾸려면 관리자에게 요청하세요.</div>
          </div>
        )}
        {done && !pw && <div role="status" style={{ padding: '10px 12px', borderRadius: 10, background: '#E8F3FF', color: '#1B64DA', fontSize: 14 }}>{done}</div>}
        {!pw ? (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => { setPw(true); setDone(''); setTimeout(() => r0.current?.focus(), 0); }} style={btn(false)}>비밀번호 변경</button>
            <button type="button" onClick={onClose} style={btn(true)}>닫기</button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={{ fontSize: 13, color: C.sub, marginTop: -6 }}>바꾸면 다른 기기에서는 로그아웃됩니다.</span>
            <label style={lab}>현재 비밀번호
              <input ref={r0} type="password" autoComplete="current-password" maxLength={16} value={v.cur} onChange={set('cur')} onKeyDown={enter} style={{ ...field, ...bad('pw0') }} />
            </label>
            <label style={lab}>새 비밀번호
              <input ref={r1} type="password" autoComplete="new-password" maxLength={16} placeholder={PW_RULE} value={v.p1} onChange={set('p1')} onKeyDown={enter} style={{ ...field, ...bad('pw1') }} />
            </label>
            <label style={lab}>새 비밀번호 확인
              <input ref={r2} type="password" autoComplete="new-password" maxLength={16} value={v.p2} onChange={set('p2')} onKeyDown={enter} style={{ ...field, ...bad('pw2') }} />
            </label>
            {err && <div role="alert" style={{ padding: '10px 12px', borderRadius: 10, background: C.redBg, fontSize: 13, color: C.red }}>{err.msg}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button type="button" onClick={() => { setPw(false); setErr(null); setV({ cur: '', p1: '', p2: '' }); }} style={btn(false)}>취소</button>
              <button type="button" disabled={busy} onClick={save} style={{ ...btn(true), opacity: busy ? 0.6 : 1 }}>{busy ? '바꾸는 중…' : '변경'}</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
