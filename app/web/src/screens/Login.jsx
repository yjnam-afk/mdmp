// 로그인 (Login prototype, ../참고/Login.dc.html) — 군번 · 비밀번호; the account decides the role (학생장교 → 내 과제 ·
// 교관 → 과제 현황), so the server is asked without a role.
//   · 역할 (시연용) radio: picks the role's demo account (군번 filled in) while 작업용 빠른 로그인 is on (GET /api/public);
//     a demo 군번 with an empty password logs in through /login/demo — off on the server with MDMP_DEMO_LOGIN=0
//   · the ✓ line names the account (demo accounts) or says what happens; a failed login turns it red with the reason
//   · header clock · 교내망 연결 dot = server reachable · 단말 상태 칸 없음 (앱 버전만 작게 — 동기화 대기는 학생 메인 머리줄)
//   · hidden: the prototype's 시연 망 상태 전환 button and 화면 목록 link (no simulated network, no file list here) and its
//     explanatory lines (역할 자동 판별 문구 · 등록 단말 / 마지막 동기화 · footer note); the ✓ line shows only a login error
//     (no account name before login)
import { useEffect, useState } from 'react';
import { isNative, serverBase, setServerBase } from '../data/offline.js';
import GenLogin from './gen/Login.jsx';
import { wire, field, texts, els } from '../dc/wire.js';
import { ScreenCtx } from '../data/ctx.js';
import { api, setToken } from '../data/api.js';
import pkg from '../../package.json';

const ROLE = [['student', '학생장교', '내 과제로 이동'], ['instructor', '교관', '과제 현황으로 이동']];
// 군번: digits shown as 00-00000 while typing
const fmtSerial = (v) => { const d = v.replace(/\D/g, '').slice(0, 7); return d.length > 2 ? d.slice(0, 2) + '-' + d.slice(2) : d; };
const p2 = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
const HIDE = { style: { display: 'none' } };
const findLink = { height: 40, padding: '0 12px', border: 'none', background: 'none', color: '#4E5968', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' };

const Wired = wire(GenLogin, (self) => {
  const c = self.context;
  const demo = c.accounts.find((a) => a.serial === c.serial);
  const r = ROLE.findIndex(([k]) => k === (demo ? demo.role : c.role));
  const goLabel = ROLE[r][2];
  const err = c.err;
  return {
    roles: ROLE.map(([k, n], i) => ({ name: n, on: r === i, pick: () => c.pickRole(k), bg: r === i ? '#191F28' : 'transparent', fg: r === i ? '#FFFFFF' : '#191F28' })),
    serial: c.serial,
    go: '#', goLabel: c.busy ? '로그인 중…' : goLabel,
    roleHint: err,
    netDot: c.server === null ? '#B0B8C1' : c.server.ok ? '#15C47E' : '#F57800',
    netLabel: c.server === null ? '확인 중' : c.server.ok ? '교내망 연결' : '오프라인',
    $t: texts({
      '2026-10-15 08:52': stamp(c.now),
      '✓': err ? '!' : undefined
    }),
    $el: els({
      'input#17': { ...field(c.serial, (x) => c.setSerial(/[^\d-]/.test(x) ? x : fmtSerial(x))), 'aria-label': '군번', autoComplete: 'username', inputMode: 'numeric', onKeyDown: (e) => { if (e.key === 'Enter') c.submit(); } },
      'input:••••••••': { ...field(c.pw, c.setPw), autoComplete: 'current-password', onKeyDown: (e) => { if (e.key === 'Enter') c.submit(); } },
      'div#19': err ? { role: 'alert', style: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, background: '#FFEEEE', fontSize: 13, color: '#BC1B2A' } } : HIDE,
      'span#20': err ? { style: { width: 22, height: 22, borderRadius: '50%', background: '#BC1B2A', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' } } : undefined,
      'a#22': { role: 'button', 'aria-disabled': c.busy, onClick: (e) => { e.preventDefault(); c.submit(); } },
      'span#14': HIDE,
      'div#23': HIDE,
      'footer#30': HIDE,
      'button#29': HIDE,
      // 단말 상태 세 칸 (단말 저장 답안 · 동기화 대기 · 앱 버전) 은 로그인 화면에 둘 정보가 아니다 — 앱 버전만 아래에 작게,
      // 동기화 대기는 로그인 뒤 학생 메인 머리줄로 (교관 2026-11-01 「로그인 화면에 있어야 해?」 → ㅇㅇ)
      'section:단말 상태': HIDE,
      // 탑바 없음 (교관 2026-11-02 「로그인 화면에 탑바 필요?」) — 학교 · 단말 이름은 아래 제목과 겹치고 시각은 태블릿 상태 표시줄에 있다 · 연결 표시는 아래 버전 줄로
      'header#2': HIDE
    }),
    // 로그인 단추 아래: 군번 찾기 · 비밀번호 찾기 (사용자 2026-11-11)
    $after: (key) => (key === 'a#22' ? <div key="find" style={{ display: 'flex', justifyContent: 'center', gap: 4, marginTop: 4 }}>
      <button type="button" onClick={() => c.openFind('serial')} style={findLink}>군번 찾기</button><span aria-hidden="true" style={{ color: '#D1D6DB', alignSelf: 'center' }}>|</span>
      <button type="button" onClick={() => c.openFind('pw')} style={findLink}>비밀번호 찾기</button></div>
      : key === 'section:단말 상태' ? <span key="ver" style={{ fontSize: 12, color: '#8B95A1', display: 'inline-flex', alignItems: 'center', gap: 6 }}><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: c.server === null ? '#B0B8C1' : c.server.ok ? '#15C47E' : '#F57800' }} />{c.server === null ? '확인 중' : c.server.ok ? '교내망 연결' : '오프라인'} · v{pkg.version}</span> : null)
  };
});

// 군번 찾기 · 비밀번호 찾기 시트 (서버 accountFind.js): 폐쇄망이라 메일 · 문자 인증이 없다 —
//   군번 찾기 = 성명 + 구분으로 가운데를 가린 군번 / 비밀번호 찾기 = 군번 + 성명으로 「초기화 요청」 (학생 → 교관 · 교관 → 관리자)
function FindSheet({ kind, serial, onKind, onClose, onSerial }) {
  const [role, setRole] = useState('student');
  const [name, setName] = useState('');
  const [sn, setSn] = useState(serial || '');
  const [out, setOut] = useState(null); // { ok, text, serials }
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true); setOut(null);
    try {
      if (kind === 'serial') { const r = await api.post('/find/serial', { name, role }); setOut({ ok: true, serials: r.serials, text: r.note }); }
      else { const r = await api.post('/find/password', { serial: sn, name }); setOut({ ok: true, text: r.message }); }
    } catch (e) { setOut({ ok: false, text: e.message }); }
    setBusy(false);
  };
  const inp = { height: 52, padding: '0 14px', border: '1px solid #D1D6DB', borderRadius: 12, fontSize: 16, fontFamily: 'inherit', boxSizing: 'border-box', width: '100%' };
  const tab = (on) => ({ flex: 1, height: 44, border: 'none', borderRadius: 10, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', fontSize: 15, fontWeight: on ? 700 : 500, color: on ? '#191F28' : '#6B7684', fontFamily: 'inherit', cursor: 'pointer' });
  return (
    <div className="m-scrim" onClick={onClose} style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div role="dialog" aria-label={kind === 'serial' ? '군번 찾기' : '비밀번호 찾기'} onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(440px, calc(100vw - 32px))', boxSizing: 'border-box', padding: 24, borderRadius: 20, background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 14, fontFamily: 'inherit' }}>
        <div style={{ display: 'flex', padding: 4, gap: 4, borderRadius: 12, background: '#F2F4F6' }}>
          <button type="button" style={tab(kind === 'serial')} onClick={() => { onKind('serial'); setOut(null); }}>군번 찾기</button>
          <button type="button" style={tab(kind === 'pw')} onClick={() => { onKind('pw'); setOut(null); }}>비밀번호 찾기</button>
        </div>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#4E5968' }}>{kind === 'serial'
          ? '성명과 구분을 넣으면 가운데를 가린 군번을 보여 줍니다.'
          : '군번과 성명을 넣으면 비밀번호 초기화 요청을 보냅니다. 학생장교는 교관에게, 교관은 관리자에게 갑니다. 초기화되면 초기 비밀번호로 로그인해 새 비밀번호를 정합니다.'}</p>
        {kind === 'serial' ? (
          <div style={{ display: 'flex', padding: 4, gap: 4, borderRadius: 12, background: '#F2F4F6' }}>
            {[['student', '학생장교'], ['instructor', '교관']].map(([k, n]) => <button key={k} type="button" aria-pressed={role === k} style={tab(role === k)} onClick={() => setRole(k)}>{n}</button>)}
          </div>
        ) : <input aria-label="군번" placeholder="군번 (00-00000)" inputMode="numeric" value={sn} onChange={(e) => setSn(fmtSerial(e.target.value))} style={inp} />}
        <input aria-label="성명" placeholder="성명" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} style={inp} />
        {out && (
          <div role={out.ok ? 'status' : 'alert'} style={{ padding: '12px 14px', borderRadius: 12, background: out.ok ? '#F2F8FF' : '#FFEEEE', color: out.ok ? '#194AA6' : '#BC1B2A', fontSize: 14, lineHeight: 1.6 }}>
            {out.serials && <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 }}>{out.serials.map((s) => <b key={s} style={{ fontSize: 20, letterSpacing: 1, color: '#191F28' }}>{s}</b>)}</div>}
            {out.text}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, height: 52, border: 'none', borderRadius: 12, background: '#F2F4F6', color: '#333D4B', fontSize: 16, fontWeight: 600, fontFamily: 'inherit' }}>닫기</button>
          <button type="button" disabled={busy} onClick={go} style={{ flex: 2, height: 52, border: 'none', borderRadius: 12, background: '#3182F6', color: '#FFFFFF', fontSize: 16, fontWeight: 700, fontFamily: 'inherit', opacity: busy ? 0.6 : 1 }}>{kind === 'serial' ? '군번 찾기' : '초기화 요청 보내기'}</button>
        </div>
        {kind === 'pw' && out?.ok && sn && <button type="button" onClick={() => { onSerial(sn); onClose(); }} style={{ alignSelf: 'center', border: 'none', background: 'none', color: '#3182F6', fontSize: 14, fontFamily: 'inherit' }}>이 군번으로 로그인 화면에 채우기</button>}
      </div>
    </div>
  );
}

// 안드로이드 앱만: 접속할 서버 주소 (단말에 저장 · 바꾸면 다시 연결)
function ServerBox({ ok }) {
  const [v, setV] = useState(serverBase());
  const apply = () => { setServerBase(v); window.location.reload(); };
  return (
    <div style={{ position: 'fixed', left: 12, bottom: 12, zIndex: 20, display: 'flex', alignItems: 'center', gap: 6, padding: 6, borderRadius: 10, background: 'rgba(255,255,255,0.92)', border: '1px solid #E5E8EB', fontSize: 12 }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: ok ? '#15C47E' : ok === false ? '#D22030' : '#BBB' }} />
      <span>서버</span>
      <input value={v} onChange={(e) => setV(e.target.value)} inputMode="url" autoCapitalize="none" spellCheck={false} aria-label="서버 주소" style={{ width: 230, height: 36, padding: '0 8px', border: '1px solid #D1D6DB', borderRadius: 8, fontSize: 13 }} />
      <button type="button" onClick={apply} style={{ height: 36, padding: '0 12px', borderRadius: 8, border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: 13 }}>연결</button>
    </div>
  );
}

export default function LoginPage({ onLogin }) {
  const [server, setServer] = useState(null); // null 확인 중 · { ok, accounts }
  const [role, setRole] = useState('student');
  const [serial, setSerial] = useState('');
  const [pw, setPw] = useState('');
  // 시간이 지나거나 다른 곳에서 비밀번호를 바꿔 로그아웃됐으면 그 까닭을 처음에 한 번 (data/api.js)
  const [err, setErr] = useState(() => { try { const w = sessionStorage.getItem('mdmp.logoutWhy') || ''; sessionStorage.removeItem('mdmp.logoutWhy'); return w === '로그인이 필요합니다' ? '' : w; } catch { return ''; } });
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState(null); // 'serial' · 'pw' — 찾기 시트
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    fetch('/api/public').then((r) => r.json()).then((j) => {
      const accounts = j.accounts || [];
      setServer({ ok: true, accounts });
      // 작업용: the student demo account is ready, as in the prototype
      setSerial((s) => s || accounts.find((a) => a.role === 'student')?.serial || '');
    }).catch(() => setServer({ ok: false, accounts: [] }));
    const i = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(i);
  }, []);
  const accounts = server?.accounts || [];
  const submit = async () => {
    if (busy) return;
    const s = serial.trim();
    const demo = !pw && accounts.some((a) => a.serial === s);
    if (!s || (!pw && !demo)) { setErr(!s ? '군번을 입력하세요' : '비밀번호를 입력하세요'); return; }
    setBusy(true); setErr('');
    try {
      const r = demo ? await api.post('/login/demo', { serial: s }) : await api.post('/login', { serial: s, password: pw });
      setToken(r.token); onLogin(r.user);
    } catch (x) { setErr(x.message); setBusy(false); }
  };
  const ctx = {
    server, accounts, role, serial, pw, err, busy, now, submit,
    setSerial: (v) => { setSerial(v); setErr(''); },
    setPw: (v) => { setPw(v); setErr(''); },
    pickRole: (k) => { setRole(k); setErr(''); const a = accounts.find((x) => x.role === k); if (a) { setSerial(a.serial); setPw(''); } },
    openFind: (k) => setFind(k)
  };
  return <ScreenCtx.Provider value={ctx}><div className="screen"><Wired />{isNative ? <ServerBox ok={server?.ok} /> : null}{find && <FindSheet kind={find} serial={serial} onKind={setFind} onClose={() => setFind(null)} onSerial={(v) => { setSerial(v); setErr(''); }} />}</div></ScreenCtx.Provider>;
}
