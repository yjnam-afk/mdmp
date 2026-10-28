// 로그인 (Login prototype, ../참고/Login.dc.html) — 군번 · 비밀번호; the account decides the role (학생장교 → 내 과제 ·
// 교관 → 과제 현황), so the server is asked without a role.
//   · 역할 (시연용) radio: picks the role's demo account (군번 filled in) while 작업용 빠른 로그인 is on (GET /api/public);
//     a demo 군번 with an empty password logs in through /login/demo — off on the server with MDMP_DEMO_LOGIN=0
//   · the ✓ line names the account (demo accounts) or says what happens; a failed login turns it red with the reason
//   · header clock · 교내망 연결 dot = server reachable · tiles = this device's unsent answer changes / drawings
//   · hidden: the prototype's 시연 망 상태 전환 button and 화면 목록 link (no simulated network, no file list here) and its
//     explanatory lines (역할 자동 판별 문구 · 등록 단말 / 마지막 동기화 · footer note); the ✓ line shows only a login error
//     (no account name before login)
import { useEffect, useState } from 'react';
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
// what this device keeps for later sending (answer changes waiting for the server, unsaved 도/서식 drawings)
function deviceStore() {
  const subs = new Set();
  let pending = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      let m = k.match(/^mdmp\.pending\.(\d+)$/);
      if (m) { subs.add(m[1]); try { pending += Object.keys(JSON.parse(localStorage.getItem(k) || '{}')).length; } catch { /* broken entry */ } continue; }
      m = k.match(/^mdmp\.ovdraft\.(\d+)\./);
      if (m) subs.add(m[1]);
    }
  } catch { /* storage blocked */ }
  return { answers: subs.size, pending };
}
const HIDE = { style: { display: 'none' } };

const Wired = wire(GenLogin, (self) => {
  const c = self.context;
  const demo = c.accounts.find((a) => a.serial === c.serial);
  const r = ROLE.findIndex(([k]) => k === (demo ? demo.role : c.role));
  const goLabel = ROLE[r][2];
  const dev = deviceStore();
  const err = c.err;
  return {
    roles: ROLE.map(([k, n], i) => ({ name: n, on: r === i, pick: () => c.pickRole(k), bg: r === i ? '#1F2A24' : 'transparent', fg: r === i ? '#FFFFFF' : '#1A211D' })),
    serial: c.serial,
    go: '#', goLabel: c.busy ? '로그인 중…' : goLabel,
    roleHint: err,
    netDot: c.server === null ? '#A9B3A9' : c.server.ok ? '#8DB86B' : '#C98A1A',
    netLabel: c.server === null ? '확인 중' : c.server.ok ? '교내망 연결' : '오프라인',
    tiles: [
      { label: '단말 저장 답안', value: dev.answers ? `${dev.answers}건` : '없음' },
      { label: '동기화 대기', value: dev.pending ? `${dev.pending}건` : '없음' },
      { label: '앱 버전', value: `v${pkg.version} 시제` }
    ],
    $t: texts({
      '2026-10-15 08:52': stamp(c.now),
      '✓': err ? '!' : undefined
    }),
    $el: els({
      'input#17': { ...field(c.serial, (x) => c.setSerial(/[^\d-]/.test(x) ? x : fmtSerial(x))), 'aria-label': '군번', autoComplete: 'username', inputMode: 'numeric', onKeyDown: (e) => { if (e.key === 'Enter') c.submit(); } },
      'input:••••••••': { ...field(c.pw, c.setPw), autoComplete: 'current-password', onKeyDown: (e) => { if (e.key === 'Enter') c.submit(); } },
      'div#19': err ? { role: 'alert', style: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 8, background: '#FBE9E7', fontSize: 13, color: '#B3261E' } } : HIDE,
      'span#20': err ? { style: { width: 22, height: 22, borderRadius: '50%', background: '#B3261E', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' } } : undefined,
      'a#22': { role: 'button', 'aria-disabled': c.busy, onClick: (e) => { e.preventDefault(); c.submit(); } },
      'span#14': HIDE,
      'div#23': HIDE,
      'footer#30': HIDE,
      'button#29': HIDE
    })
  };
});

export default function LoginPage({ onLogin }) {
  const [server, setServer] = useState(null); // null 확인 중 · { ok, accounts }
  const [role, setRole] = useState('student');
  const [serial, setSerial] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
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
    pickRole: (k) => { setRole(k); setErr(''); const a = accounts.find((x) => x.role === k); if (a) { setSerial(a.serial); setPw(''); } }
  };
  return <ScreenCtx.Provider value={ctx}><div className="screen"><Wired /></div></ScreenCtx.Provider>;
}
