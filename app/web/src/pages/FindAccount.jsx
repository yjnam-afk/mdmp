// 군번 찾기 · 비밀번호 찾기 — 로그인 화면에서 넘어오는 따로 된 화면 (사용자 2026-11-11 「누가 저런 ui로 해」 — 팝업 안에 탭 두 줄이었다).
//   보통의 찾기 화면: 머리줄 ‹ 뒤로 · 제목 / 이름표가 붙은 입력 칸 / 아래 단추 하나 → 결과 화면 (찾은 군번 크게 · 또는 「요청을 보냈습니다」) + 「로그인」
//   서버 (accountFind.js): 폐쇄망이라 메일 · 문자 인증이 없다 — 군번은 가운데를 가려 보이고, 비밀번호는 초기화 요청만 (학생 → 교관 · 교관 → 관리자)
import { useState } from 'react';
import { api } from '../data/api.js';

const font = "Pretendard, 'Pretendard Variable', system-ui, 'Malgun Gothic', sans-serif";
const fmtSerial = (v) => { const d = v.replace(/\D/g, '').slice(0, 7); return d.length > 2 ? d.slice(0, 2) + '-' + d.slice(2) : d; };
const S = {
  page: { minHeight: '100dvh', background: '#F7F8FA', fontFamily: font, color: '#191F28', display: 'flex', flexDirection: 'column' },
  head: { height: 64, flex: 'none', display: 'flex', alignItems: 'center', gap: 4, padding: '0 12px', background: '#FFFFFF', borderBottom: '1px solid #E5E8EB' },
  back: { width: 48, height: 48, border: 'none', background: 'none', fontSize: 26, lineHeight: 1, color: '#191F28', cursor: 'pointer', borderRadius: 12 },
  body: { flex: 1, display: 'flex', justifyContent: 'center', padding: '40px 24px' },
  col: { width: '100%', maxWidth: 520, display: 'flex', flexDirection: 'column' },
  h1: { margin: '0 0 8px', fontSize: 24, fontWeight: 700, lineHeight: 1.4 },
  lead: { margin: '0 0 32px', fontSize: 15, lineHeight: 1.6, color: '#6B7684' },
  label: { display: 'block', margin: '0 0 8px', fontSize: 14, fontWeight: 600, color: '#4E5968' },
  input: (bad) => ({ width: '100%', height: 56, padding: '0 16px', boxSizing: 'border-box', border: `1px solid ${bad ? '#E5484D' : '#D1D6DB'}`, borderRadius: 12, fontSize: 17, fontFamily: font, background: '#FFFFFF', outline: 'none' }),
  seg: { display: 'flex', padding: 4, gap: 4, borderRadius: 12, background: '#E9ECEF' },
  segBtn: (on) => ({ flex: 1, height: 48, border: 'none', borderRadius: 9, background: on ? '#191F28' : 'transparent', color: on ? '#FFFFFF' : '#4E5968', fontSize: 16, fontWeight: on ? 700 : 500, fontFamily: font, cursor: 'pointer' }),
  err: { margin: '8px 2px 0', fontSize: 14, color: '#E5484D' },
  primary: (dis) => ({ width: '100%', height: 56, border: 'none', borderRadius: 12, background: '#3182F6', color: '#FFFFFF', fontSize: 17, fontWeight: 700, fontFamily: font, cursor: dis ? 'default' : 'pointer', opacity: dis ? 0.4 : 1 }),
  secondary: { width: '100%', height: 56, border: 'none', borderRadius: 12, background: '#F2F4F6', color: '#333D4B', fontSize: 17, fontWeight: 600, fontFamily: font, cursor: 'pointer' },
  field: { marginBottom: 24 }
};

function Shell({ title, onBack, children }) {
  return (
    <div style={S.page}>
      <header style={S.head}>
        <button type="button" aria-label="뒤로" onClick={onBack} style={{ ...S.back, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="#191F28" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span style={{ fontSize: 18, fontWeight: 700 }}>{title}</span>
      </header>
      <main style={S.body}><div style={S.col}>{children}</div></main>
    </div>
  );
}

// kind: 'serial' · 'pw' / onLogin(serial?) = 로그인 화면으로 (찾은 · 넣은 군번을 채워서)
export default function FindAccount({ kind, onKind, onLogin }) {
  return kind === 'serial' ? <FindSerial onLogin={onLogin} onPw={() => onKind('pw')} /> : <FindPw onLogin={onLogin} />;
}

function FindSerial({ onLogin, onPw }) {
  const [role, setRole] = useState('student');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null);
  const go = async () => {
    if (busy || !name.trim()) return;
    setBusy(true); setErr('');
    try { const r = await api.post('/find/serial', { name: name.trim(), role }); setFound(r.serials); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (found) return (
    <Shell title="군번 찾기" onBack={() => setFound(null)}>
      <h1 style={S.h1}>{name.trim()} 님의 군번입니다</h1>
      <p style={S.lead}>개인정보 보호를 위해 가운데 숫자는 가려 보입니다.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 32 }}>
        {found.map((s) => <div key={s} style={{ padding: '22px 20px', borderRadius: 14, background: '#FFFFFF', border: '1px solid #E5E8EB', fontSize: 26, fontWeight: 700, letterSpacing: 2, textAlign: 'center' }}>{s}</div>)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button type="button" onClick={() => onLogin()} style={S.primary(false)}>로그인</button>
        <button type="button" onClick={onPw} style={S.secondary}>비밀번호 찾기</button>
      </div>
    </Shell>
  );
  return (
    <Shell title="군번 찾기" onBack={() => onLogin()}>
      <h1 style={S.h1}>등록된 성명으로 군번을 찾습니다</h1>
      <p style={S.lead}>계정에 등록된 성명을 그대로 입력하세요.</p>
      <div style={S.field}>
        <span style={S.label}>구분</span>
        <div style={S.seg} role="group" aria-label="구분">
          {[['student', '학생장교'], ['instructor', '교관']].map(([k, n]) => <button key={k} type="button" aria-pressed={role === k} onClick={() => { setRole(k); setErr(''); }} style={S.segBtn(role === k)}>{n}</button>)}
        </div>
      </div>
      <div style={S.field}>
        <label style={S.label} htmlFor="fs-name">성명</label>
        <input id="fs-name" autoFocus value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} style={S.input(!!err)} />
        {err && <p role="alert" style={S.err}>{err}</p>}
      </div>
      <button type="button" disabled={busy || !name.trim()} onClick={go} style={{ ...S.primary(busy || !name.trim()), marginTop: 8 }}>{busy ? '찾는 중…' : '군번 찾기'}</button>
    </Shell>
  );
}

function FindPw({ onLogin }) {
  const [sn, setSn] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const ready = sn.replace(/\D/g, '').length === 7 && name.trim();
  const go = async () => {
    if (busy || !ready) return;
    setBusy(true); setErr('');
    try { await api.post('/find/password', { serial: sn, name: name.trim() }); setSent(true); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (sent) return (
    <Shell title="비밀번호 찾기" onBack={() => onLogin(sn)}>
      <h1 style={S.h1}>초기화 요청을 보냈습니다</h1>
      <p style={S.lead}>학생장교는 교관에게, 교관은 관리자에게 요청이 전달됩니다.</p>
      <ol style={{ margin: '0 0 32px', padding: '20px 20px 20px 40px', borderRadius: 14, background: '#FFFFFF', border: '1px solid #E5E8EB', fontSize: 16, lineHeight: 2 }}>
        <li>교관(관리자)이 비밀번호를 초기화합니다.</li>
        <li>초기 비밀번호로 로그인합니다.</li>
        <li>새 비밀번호를 정합니다.</li>
      </ol>
      <p style={{ margin: '-16px 2px 32px', fontSize: 13, color: '#8B95A1' }}>군번과 성명이 등록된 정보와 다르면 요청이 전달되지 않습니다.</p>
      <button type="button" onClick={() => onLogin(sn)} style={S.primary(false)}>로그인</button>
    </Shell>
  );
  return (
    <Shell title="비밀번호 찾기" onBack={() => onLogin()}>
      <h1 style={S.h1}>비밀번호 초기화를 요청합니다</h1>
      <p style={S.lead}>군번과 성명을 입력하면 초기화 요청이 전달됩니다.</p>
      <div style={S.field}>
        <label style={S.label} htmlFor="fp-sn">군번</label>
        <input id="fp-sn" autoFocus inputMode="numeric" placeholder="00-00000" value={sn} onChange={(e) => { setSn(fmtSerial(e.target.value)); setErr(''); }} style={S.input(false)} />
      </div>
      <div style={S.field}>
        <label style={S.label} htmlFor="fp-name">성명</label>
        <input id="fp-name" value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} style={S.input(!!err)} />
        {err && <p role="alert" style={S.err}>{err}</p>}
      </div>
      <button type="button" disabled={busy || !ready} onClick={go} style={{ ...S.primary(busy || !ready), marginTop: 8 }}>{busy ? '보내는 중…' : '초기화 요청'}</button>
    </Shell>
  );
}
