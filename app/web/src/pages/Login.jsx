// 로그인 — 앱의 보통 로그인 화면 (사용자 2026-11-12 「회색 학생장교 로그인 별로 · 앱 기본 로그인처럼 플레이스홀더 · 비밀번호 보기/숨기기」).
//   찾기 화면 (pages/FindAccount.jsx) 과 같은 모양: 로고 · 제목 · 안내 한 줄 / 아이디 · 비밀번호 칸 (플레이스홀더 · 보기 단추 · Caps Lock 알림) /
//   아이디 저장 · 로그인 단추 · 아이디 찾기 | 비밀번호 찾기 / 아래 연결 상태 · 버전 (앱은 서버 주소 바꾸기)
//   학생 앱 · 교관 앱 (src/role.js) 은 역할을 보내고, 다른 역할 계정이면 「OO 앱에서 로그인하세요」 · 개발 서버 (둘 다) 는 계정으로 판별
//   빠른 로그인 (MDMP_DEMO_LOGIN=1 개발 서버만): 시연 계정 칩 → 아이디만 채우고 비밀번호 없이 /login/demo
//   시간이 지나거나 다른 곳에서 비밀번호를 바꿔 로그아웃됐으면 그 까닭을 처음에 한 번 (data/api.js · sessionStorage mdmp.logoutWhy)
import { useEffect, useRef, useState } from 'react';
import { isNative, serverBase, setServerBase, cleanServer } from '../data/offline.js';
import { api, setToken } from '../data/api.js';
import pkg from '../../package.json';
import FindAccount from './FindAccount.jsx';
import { idInput } from '../../../shared/account.js';
import { ROLE, ROLE_NAME } from '../role.js';
import { AppMark } from './TopBar.jsx';

const font = "Pretendard, 'Pretendard Variable', system-ui, 'Malgun Gothic', sans-serif";
const SAVE_ID = 'mdmp.savedId' + (ROLE === 'instructor' ? '.inst' : '');
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 저장 불가 */ } };
const S = {
  page: { minHeight: 'calc(100dvh / var(--z, 1))', boxSizing: 'border-box', background: '#FFFFFF', fontFamily: font, color: '#191F28', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 24px' },
  col: { width: '100%', maxWidth: 400, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '48px 0 24px' },
  h1: { margin: '20px 0 8px', fontSize: 26, fontWeight: 700, lineHeight: 1.35, letterSpacing: '-0.02em' },
  lead: { margin: '0 0 36px', fontSize: 16, lineHeight: 1.5, color: '#6B7684' },
  box: (focus, bad) => ({ position: 'relative', display: 'flex', alignItems: 'center', height: 56, boxSizing: 'border-box', borderRadius: 14, background: focus ? '#FFFFFF' : '#F2F4F6',
    border: `1.5px solid ${bad ? '#F04452' : focus ? '#3182F6' : 'transparent'}`, transition: 'border-color .15s, background .15s' }),
  input: { flex: 1, minWidth: 0, height: '100%', padding: '0 16px', border: 'none', outline: 'none', background: 'transparent', fontSize: 17, fontFamily: font, color: '#191F28' },
  eye: { flex: 'none', width: 48, height: 48, marginRight: 4, border: 'none', background: 'none', borderRadius: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#8B95A1' },
  msg: (warn) => ({ margin: '10px 4px 0', fontSize: 14, lineHeight: 1.5, color: warn ? '#C24700' : '#F04452' }),
  row: { display: 'flex', alignItems: 'center', margin: '16px 2px 20px', minHeight: 32 },
  check: { display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 15, color: '#4E5968', cursor: 'pointer', userSelect: 'none' },
  primary: (dis) => ({ width: '100%', height: 56, border: 'none', borderRadius: 14, background: dis ? '#D0E3FD' : '#3182F6', color: '#FFFFFF', fontSize: 17, fontWeight: 700, fontFamily: font, cursor: dis ? 'default' : 'pointer', transition: 'background .15s' }),
  links: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4, marginTop: 20 },
  link: { height: 40, padding: '0 12px', border: 'none', background: 'none', color: '#6B7684', fontSize: 15, fontFamily: font, cursor: 'pointer' },
  foot: { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap', padding: '0 0 28px', fontSize: 13, color: '#8B95A1' }
};

const Logo = () => <AppMark size={56} inst={ROLE === 'instructor'} />; // 앱 아이콘과 같은 타일 (pages/TopBar AppMark)
const Eye = ({ off }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);
const Check = ({ on }) => (
  <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 6, boxSizing: 'border-box', border: on ? 'none' : '1.5px solid #D1D6DB', background: on ? '#3182F6' : '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
    {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
  </span>
);

// 앱만: 접속할 서버 주소 (단말에 저장 · 바꾸면 다시 연결) — 아래 줄 「서버 주소」 를 누르면 펼친다
//   「연결」 = 그 서버의 /api/public 이 답할 때만 저장 (아니면 그 자리에 한 줄) · 비우고 연결 = 기본 주소
function ServerEdit({ onClose }) {
  const [v, setV] = useState(serverBase());
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    if (busy) return;
    const c = cleanServer(v);
    if (c === null) { setBad('주소 형식 확인'); return; }
    if (c) {
      setBusy(true); setBad('');
      const ok = await fetch(c + '/api/public', { signal: AbortSignal.timeout?.(8000) }).then((r) => r.ok && r.json()).then((j) => !!j && typeof j === 'object').catch(() => false);
      setBusy(false);
      if (!ok) { setV(c); setBad('연결 안 됨'); return; }
    }
    setServerBase(c); window.location.reload();
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
      <input value={v} onChange={(e) => { setV(e.target.value); setBad(''); }} onKeyDown={(e) => { if (e.key === 'Enter') apply(); if (e.key === 'Escape') onClose(); }} autoFocus inputMode="url" autoCapitalize="none" spellCheck={false} aria-label="서버 주소" placeholder="https://igcs.infiniq.ai:7779"
        style={{ width: 260, height: 40, padding: '0 10px', boxSizing: 'border-box', border: `1px solid ${bad ? '#F04452' : '#D1D6DB'}`, borderRadius: 10, fontSize: 14, fontFamily: font, color: '#191F28' }} />
      <button type="button" onClick={apply} disabled={busy} style={{ height: 40, padding: '0 14px', borderRadius: 10, border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: 14, fontFamily: font, cursor: busy ? 'default' : 'pointer' }}>{busy ? '확인 중…' : '연결'}</button>
      <button type="button" onClick={onClose} style={{ ...S.link, height: 40 }}>취소</button>
      {bad && <span role="alert" style={{ width: '100%', textAlign: 'center', color: '#F04452' }}>{bad}</span>}
    </span>
  );
}

export default function LoginPage({ onLogin }) {
  const [server, setServer] = useState(null); // null 확인 중 · { ok, demo, accounts }
  const savedId = lsGet(SAVE_ID) || '';
  const [serial, setSerial] = useState(savedId);
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [save, setSave] = useState(!!savedId);
  const [focus, setFocus] = useState('');
  const [caps, setCaps] = useState(false);
  const [err, setErr] = useState(() => { try { const w = sessionStorage.getItem('mdmp.logoutWhy') || ''; sessionStorage.removeItem('mdmp.logoutWhy'); return w === '로그인이 필요합니다' ? '' : w; } catch { return ''; } });
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState(null); // 'id' · 'pw' — 찾기 화면 (로그인 화면 대신 따로 된 화면)
  const [editServer, setEditServer] = useState(false);
  const pwRef = useRef(null);
  useEffect(() => {
    fetch('/api/public').then((r) => r.json()).then((j) => setServer({ ok: true, demo: !!j.demoLogin, accounts: (j.accounts || []).filter((a) => !ROLE || a.role === ROLE) }))
      .catch(() => setServer({ ok: false, demo: false, accounts: [] }));
  }, []);
  const accounts = server?.accounts || [];
  const demoPick = !pw && accounts.some((a) => a.serial === serial.trim());
  const ready = !!serial.trim() && (!!pw || demoPick);
  const submit = async () => {
    if (busy) return;
    const s = serial.trim();
    if (!s) { setErr('아이디를 입력하세요'); return; }
    if (!pw && !demoPick) { setErr('비밀번호를 입력하세요'); pwRef.current?.focus(); return; }
    setBusy(true); setErr('');
    try {
      // 학생 앱 · 교관 앱은 역할을 보낸다 — 다른 역할 계정이면 서버가 막는다 (403 · body.role = 그 계정의 역할)
      const role = ROLE || undefined;
      const r = demoPick ? await api.post('/login/demo', { serial: s, role }) : await api.post('/login', { serial: s, password: pw, role });
      lsSet(SAVE_ID, save ? s : null);
      setToken(r.token); onLogin(r.user);
    } catch (x) {
      setErr(ROLE && x.status === 403 && ROLE_NAME[x.body?.role] && x.body.role !== ROLE ? `${ROLE_NAME[x.body.role]} 앱에서 로그인하세요` : x.message);
      setBusy(false);
    }
  };
  const onKey = (e) => {
    setCaps(!!e.getModifierState?.('CapsLock'));
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { if (e.currentTarget.name === 'username' && !pw) pwRef.current?.focus(); else submit(); }
  };
  // 찾기 화면: 로그인 화면 자리를 통째로 — 돌아오면 넣은 아이디를 채운다
  if (find) return <FindAccount kind={find} onKind={setFind} onLogin={(sn) => { if (sn) setSerial(sn); setPw(''); setErr(''); setFind(null); }} />;
  // 연결 상태는 문제가 있을 때만 (사용자 2026-11-18 「교내망 연결....이거는 적혀있어야 하나」 — 정상일 때는 늘 같은 말 · 첫 화면 「동기화됨」 과 같은 규칙)
  const netDown = server && !server.ok;
  return (
    <div style={S.page}>
      <main style={S.col}>
        {/* 로고 · 제목 · 앱 이름은 가운데 (사용자 2026-11-19 「로그인 화면 상단에 가운데 정렬」) — 입력 칸은 그대로 칸 폭 */}
        <header style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <Logo />
          <h1 style={S.h1}>MDMP 작전명령 작성 훈련</h1>
          {/* 어느 앱인지 한 단어로 (사용자 2026-11-12 「학생장교 · 교관 이렇게 그냥 단순하게」) — 개발 서버 (둘 다) 는 계정으로 판별 */}
          <p style={S.lead}>{ROLE ? ROLE_NAME[ROLE] : '학생장교 · 교관'}</p>
        </header>
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={S.box(focus === 'id', !!err && !serial.trim())}>
              <input name="username" aria-label="아이디" placeholder="아이디" value={serial} autoComplete="username" autoCapitalize="none" spellCheck={false} enterKeyHint="next" autoFocus={!savedId}
                onChange={(e) => { setSerial(idInput(e.target.value)); setErr(''); }} onFocus={() => setFocus('id')} onBlur={() => setFocus('')} onKeyDown={onKey} style={S.input} />
            </div>
            <div style={S.box(focus === 'pw', !!err && !!serial.trim() && !demoPick)}>
              <input ref={pwRef} name="password" aria-label="비밀번호" placeholder="비밀번호" type={show ? 'text' : 'password'} value={pw} autoComplete="current-password" enterKeyHint="go" autoFocus={!!savedId}
                onChange={(e) => { setPw(e.target.value); setErr(''); }} onFocus={() => setFocus('pw')} onBlur={() => { setFocus(''); setCaps(false); }} onKeyDown={onKey} onKeyUp={(e) => setCaps(!!e.getModifierState?.('CapsLock'))} style={S.input} />
              <button type="button" onClick={() => setShow((x) => !x)} onMouseDown={(e) => e.preventDefault()} aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'} aria-pressed={show} style={S.eye}><Eye off={show} /></button>
            </div>
          </div>
          {err ? <p role="alert" style={S.msg(false)}>{err}</p> : caps && focus === 'pw' ? <p role="status" style={S.msg(true)}>Caps Lock 켜짐</p> : null}
          <div style={S.row}>
            <label style={S.check}>
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
              <Check on={save} />아이디 저장
            </label>
          </div>
          <button type="submit" disabled={busy || !ready} style={S.primary(busy || !ready)}>{busy ? '로그인 중…' : '로그인'}</button>
        </form>
        <div style={S.links}>
          <button type="button" onClick={() => setFind('id')} style={S.link}>아이디 찾기</button>
          <span aria-hidden="true" style={{ width: 1, height: 14, background: '#D1D6DB' }} />
          <button type="button" onClick={() => setFind('pw')} style={S.link}>비밀번호 찾기</button>
        </div>
        {server?.demo && accounts.length > 0 && (
          <div style={{ marginTop: 24, padding: '14px 16px', borderRadius: 14, background: '#F9FAFB', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, color: '#8B95A1', marginRight: 4 }}>시연 계정</span>
            {accounts.map((a) => <button key={a.serial} type="button" onClick={() => { setSerial(a.serial); setPw(''); setErr(''); }} style={{ height: 36, padding: '0 12px', borderRadius: 999, border: `1px solid ${serial === a.serial ? '#3182F6' : '#E5E8EB'}`, background: '#FFFFFF', color: '#333D4B', fontSize: 13, fontFamily: font, cursor: 'pointer' }}>{ROLE_NAME[a.role]} · {a.serial}</button>)}
          </div>
        )}
      </main>
      <footer style={S.foot}>
        {netDown && <><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: '#F57800' }} /><span>서버에 연결할 수 없음 ·</span></>}
        <span>v{pkg.version}</span>
        {isNative && (editServer ? <ServerEdit onClose={() => setEditServer(false)} /> : <button type="button" onClick={() => setEditServer(true)} style={{ ...S.link, height: 32, fontSize: 13, color: '#8B95A1', textDecoration: 'underline' }}>서버 주소</button>)}
      </footer>
    </div>
  );
}
