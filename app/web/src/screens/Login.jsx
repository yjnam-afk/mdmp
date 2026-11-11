// 로그인 (Login prototype, ../참고/Login.dc.html) — 아이디 · 비밀번호 (실제 군번은 받지 않는다 — 개인정보 보호 · 사용자 2026-11-11); the account decides the role (학생장교 → 내 과제 ·
// 교관 → 과제 현황), so the server is asked without a role.
//   · 역할 (시연용) radio: picks the role's demo account (아이디 filled in) while 작업용 빠른 로그인 is on (GET /api/public);
//     a demo 아이디 with an empty password logs in through /login/demo — on only with MDMP_DEMO_LOGIN=1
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
import FindAccount from '../pages/FindAccount.jsx';
import { idInput } from '../../../shared/account.js';

const ROLE = [['student', '학생장교', '내 과제로 이동'], ['instructor', '교관', '과제 현황으로 이동']];
// 아이디: 영문 소문자 · 숫자 (shared/account.js)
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
      '✓': err ? '!' : undefined,
      '군번': '아이디',
      '군번으로 로그인하면 역할(학생장교 · 교관)이 자동으로 판별됩니다': '아이디로 로그인하면 역할(학생장교 · 교관)이 자동으로 판별됩니다'
    }),
    $el: els({
      'input#17': { ...field(c.serial, (x) => c.setSerial(idInput(x))), 'aria-label': '아이디', autoComplete: 'username', autoCapitalize: 'none', spellCheck: false, onKeyDown: (e) => { if (e.key === 'Enter') c.submit(); } },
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
    // 로그인 단추 아래: 아이디 찾기 · 비밀번호 찾기 (사용자 2026-11-11)
    $after: (key) => (key === 'a#22' ? <div key="find" style={{ display: 'flex', justifyContent: 'center', gap: 4, marginTop: 4 }}>
      <button type="button" onClick={() => c.openFind('id')} style={findLink}>아이디 찾기</button><span aria-hidden="true" style={{ color: '#D1D6DB', alignSelf: 'center' }}>|</span>
      <button type="button" onClick={() => c.openFind('pw')} style={findLink}>비밀번호 찾기</button></div>
      : key === 'section:단말 상태' ? <span key="ver" style={{ fontSize: 12, color: '#8B95A1', display: 'inline-flex', alignItems: 'center', gap: 6 }}><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: c.server === null ? '#B0B8C1' : c.server.ok ? '#15C47E' : '#F57800' }} />{c.server === null ? '확인 중' : c.server.ok ? '교내망 연결' : '오프라인'} · v{pkg.version}</span> : null)
  };
});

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
  const [find, setFind] = useState(null); // 'id' · 'pw' — 찾기 화면 (pages/FindAccount — 로그인 화면 대신 따로 된 화면)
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
    if (!s || (!pw && !demo)) { setErr(!s ? '아이디를 입력하세요' : '비밀번호를 입력하세요'); return; }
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
  // 찾기 화면: 로그인 화면 자리를 통째로 — 돌아오면 넣은 아이디를 채운다
  if (find) return <FindAccount kind={find} onKind={setFind} onLogin={(sn) => { if (sn) setSerial(sn); setPw(''); setErr(''); setFind(null); }} />;
  return <ScreenCtx.Provider value={ctx}><div className="screen"><Wired />{isNative ? <ServerBox ok={server?.ok} /> : null}</div></ScreenCtx.Provider>;
}
