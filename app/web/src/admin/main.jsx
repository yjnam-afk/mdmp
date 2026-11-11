// 관리자 웹 콘솔 (PC 브라우저 · http://서버:8787/admin) — html/어드민/MDMP_관리자_웹.html 시안을 서버 계정과 연결.
//   학생 관리 · 교관 관리 (관리자 권한) — 등록 · 수정 · 비밀번호 초기화 · 비활성화 · 활성화 · 삭제 · 학생 일괄 등록 (.xlsx)
//   여기서 바꾼 계정은 태블릿 로그인에 바로 쓰인다 (같은 서버 · 같은 계정). 비활성화 · 삭제하면 그 태블릿은 바로 로그인 화면으로
//   데이터 관리 · 시연 도구 (시안의 다른 두 메뉴) 는 아직 없음
// 모양은 시안의 마크업 · 클래스 그대로 (admin.css = 시안 <style>, tools/admin-css.cjs 로 옮김)
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './admin.css';
import { normSn, fmtSn, snOk, SN_ERR, NAME_MAX, BULK_MAX, PW_RULE, PW_MAX, PW_ERR, pwRuleErr } from '../../../shared/account.js';
import { readXlsxRows, xlsxBlob, downloadBlob } from './xlsx.js';

// ── 서버 (관리자 세션은 태블릿 화면과 따로 저장 — 같은 브라우저에서 둘 다 열어도 섞이지 않게)
const TOKEN = 'mdmp.admin.token';
const getToken = () => { try { return localStorage.getItem(TOKEN) || ''; } catch { return ''; } };
const setToken = (t) => { try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch { /* storage blocked */ } };
class ApiError extends Error { constructor(status, message, body) { super(message); this.status = status; this.body = body; } }
async function call(method, url, body) {
  let r;
  try { r = await fetch('/api' + url, { method, headers: { 'content-type': 'application/json', ...(getToken() ? { authorization: 'Bearer ' + getToken() } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError(0, '서버에 연결할 수 없습니다'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && getToken()) { setToken(''); window.dispatchEvent(new Event('admin:logout')); }
    throw new ApiError(r.status, j.error || '요청에 실패했습니다', j);
  }
  return j;
}
const api = { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b ?? {}), put: (u, b) => call('PUT', u, b ?? {}) };

// ── 공통 조각
const SN_PH = '예: 26-12345';
const ACC_N = { student: '학생', instructor: '교관' };
const pad = (n) => String(n).padStart(2, '0');
const fmtYMDHM = (t) => { if (!t) return '—'; const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const snOnly = (v) => v.replace(/[^0-9-]/g, '').slice(0, 20); // 군번 입력: 숫자와 하이픈만

let toastSeq = 0;
const toastListeners = new Set();
function toast(msg) { const t = { id: ++toastSeq, msg }; toastListeners.forEach((f) => f(t)); }
function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const f = (t) => { setList((l) => [...l, t]); setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 2100); };
    toastListeners.add(f); return () => toastListeners.delete(f);
  }, []);
  return list.map((t) => <div key={t.id} className="toast">{t.msg}</div>);
}

// 가운데 창: 시안의 modal() 과 같은 마크업 (바깥을 누르거나 Esc · 닫기)
function Modal({ title, onClose, actions, children, wide }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="modal" id="modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mbox" style={wide ? { maxWidth: 1080 } : undefined}>
        <h2>{title}<span className="sp"></span><button className="btn sm" onClick={onClose}>닫기</button></h2>
        <div className="mbody">{children}</div>
        {actions && <div className="row mt12" style={{ justifyContent: 'flex-end' }}>{actions}</div>}
      </div>
    </div>
  );
}
function Confirm({ title, children, okLabel = '확인', onOk, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} onClose={onClose} actions={<><button className="btn" onClick={onClose}>취소</button><button className="btn pri" disabled={busy} onClick={async () => { setBusy(true); try { await onOk(); } finally { setBusy(false); } }}>{okLabel}</button></>}>
      <p style={{ margin: 0, lineHeight: 1.6 }}>{children}</p>
    </Modal>
  );
}

const ICO_EYE = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
const ICO_EYE_OFF = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3l18 18" /><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" /><path d="M9.9 5.2A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1" /><path d="M6.3 6.3A17 17 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.6-1" /></svg>;
// 비밀번호 입력칸 + 보기(눈) 토글
function PwInput({ value, onChange, autoComplete, placeholder, inputRef, onEnter }) {
  const [show, setShow] = useState(false);
  return (
    <span className="pwwrap">
      <input ref={inputRef} className="in" type={show ? 'text' : 'password'} autoComplete={autoComplete} placeholder={placeholder} maxLength={PW_MAX}
        value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) onEnter(); }} />
      <button type="button" className="pwv" aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'} onClick={() => setShow(!show)}>{show ? ICO_EYE_OFF : ICO_EYE}</button>
    </span>
  );
}

// 비밀번호 설정 · 변경 (같은 틀). forced = 초기 비밀번호로 로그인 — 현재 비밀번호를 묻지 않는다
function PwForm({ forced, onDone, children }) {
  const [p0, setP0] = useState(''), [p1, setP1] = useState(''), [p2, setP2] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const r0 = useRef(null), r1 = useRef(null), r2 = useRef(null);
  useEffect(() => { (forced ? r1 : r0).current?.focus(); }, [forced]);
  const fail = (m, r) => { setErr(m); r.current?.focus(); };
  const save = async () => {
    if (!forced && !p0) return fail('현재 비밀번호를 입력하세요.', r0);
    if (pwRuleErr(p1)) return fail(PW_ERR, r1);
    if (p1 !== p2) return fail('새 비밀번호가 서로 다릅니다.', r2);
    setBusy(true);
    try { const u = await api.post('/me/password', { current: p0, next: p1 }); onDone(u); }
    catch (e) { fail(e.message, /현재/.test(e.message) ? r0 : r1); }
    finally { setBusy(false); }
  };
  return children({
    form: (
      <div className="fm">
        {!forced && <label className="f"><span>현재 비밀번호<i className="rqm">*</i></span><PwInput inputRef={r0} value={p0} onChange={(v) => { setP0(v); setErr(''); }} autoComplete="current-password" /></label>}
        <label className="f"><span>새 비밀번호<i className="rqm">*</i></span><PwInput inputRef={r1} value={p1} onChange={(v) => { setP1(v); setErr(''); }} autoComplete="new-password" placeholder={PW_RULE} /></label>
        <label className="f"><span>새 비밀번호 확인<i className="rqm">*</i></span><PwInput inputRef={r2} value={p2} onChange={(v) => { setP2(v); setErr(''); }} autoComplete="new-password" onEnter={save} /></label>
        <div className="ferr">{err}</div>
      </div>
    ),
    save, busy
  });
}

// ── 로그인 (관리자 권한이 있는 교관만)
function Login({ onLogin }) {
  const [sn, setSn] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [demo, setDemo] = useState(null);
  const snRef = useRef(null);
  useEffect(() => { snRef.current?.focus(); api.get('/public').then((p) => setDemo(p.demoLogin ? (p.accounts || []).find((a) => a.admin) || null : null)).catch(() => {}); }, []);
  const go = async (asDemo) => {
    if (!asDemo) {
      if (!normSn(sn)) return setErr('군번을 입력하세요.');
      if (!pw) return setErr('비밀번호를 입력하세요.');
    }
    setBusy(true); setErr('');
    try {
      const r = asDemo ? await api.post('/login/demo', { serial: demo.serial, surface: 'admin' }) : await api.post('/login', { serial: sn, password: pw, surface: 'admin' });
      setToken(r.token); onLogin(r.user);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="wlogin">
      <div className="brand"><small style={{ color: 'var(--hdrsub)' }}>보병학교 · 작전계획 수립 평가</small><h1>MDMP 훈련 · 평가 시스템<br />관리자 콘솔</h1></div>
      <div className="form"><div>
        <h2 style={{ fontSize: 22, margin: '0 0 18px' }}>관리자 로그인</h2>
        <label className="f">군번<input ref={snRef} className="in" autoComplete="username" inputMode="numeric" placeholder={SN_PH} maxLength={20} value={sn} onChange={(e) => { setSn(snOnly(e.target.value)); setErr(''); }} /></label>
        <label className="f mt8">비밀번호<input className="in" type="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} /></label>
        <div className="tiny mt8" style={{ color: 'var(--bad)', minHeight: 16 }}>{err}</div>
        <button className="btn pri mt8" style={{ width: '100%', height: 40 }} disabled={busy} onClick={() => go()}>로그인</button>
        {demo && <><hr className="s" /><div className="tiny mb8">시연 계정</div>
          <div className="chips"><button className="chip" disabled={busy} onClick={() => go(true)}>관리자 권한 교관 · {demo.serial}</button></div></>}
      </div></div>
    </div>
  );
}

// 초기 비밀번호로 로그인: 새 비밀번호를 정하기 전에는 다른 화면으로 못 감
function PwForce({ onDone, onLogout }) {
  return (
    <PwForm forced onDone={onDone}>{({ form, save, busy }) => (
      <div className="pwpage"><div className="card pwcard">
        <h2>새 비밀번호 설정</h2><p className="muted">초기 비밀번호로 로그인했습니다. 계속하려면 새 비밀번호를 정하세요.</p>
        {form}
        <div className="row pwacts"><button className="btn" onClick={onLogout}>로그아웃</button><span className="sp flex1"></span><button className="btn pri" disabled={busy} onClick={save}>저장</button></div>
      </div></div>
    )}</PwForm>
  );
}

const PW_BOX = (pw) => <span className="tpw">{pw}</span>;
function TempPw({ title, rows, pw, extra, onClose }) {
  return (
    <Modal title={title} onClose={onClose} actions={<button className="btn pri" onClick={onClose}>확인</button>}>
      {extra}
      {rows.length > 0 && <>
        <p style={{ margin: 0, lineHeight: 1.6 }}>{rows.length === 1 ? `${rows[0].name}(${rows[0].serial})의` : `${rows.length}명의`} 초기 비밀번호입니다.</p>
        {PW_BOX(pw)}
        <p className="muted" style={{ margin: 0 }}>처음 로그인하면 새 비밀번호로 바꿉니다.</p>
      </>}
    </Modal>
  );
}

// ── 등록 · 수정 (가운데 창). 필수: 군번 · 성명. 교관은 관리자 권한 여부
function UserForm({ role, user, onClose, onSaved }) {
  const inst = role === 'instructor';
  const [sn, setSn] = useState(user?.serial || ''), [name, setName] = useState(user?.name || ''), [adm, setAdm] = useState(!!user?.admin);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const admLock = user?.admLock || '';
  const save = async () => {
    const s = fmtSn(sn), n = name.trim();
    if (!snOk(s)) return setErr(SN_ERR);
    if (!n) return setErr('성명을 입력하세요.');
    if (n.length > NAME_MAX) return setErr(`성명은 ${NAME_MAX}자 이내로 입력하세요.`);
    setBusy(true);
    try {
      const r = user ? await api.put(`/admin/users/${user.id}`, { serial: s, name: n, ...(inst ? { admin: adm } : {}) }) : await api.post('/admin/users', { role, serial: s, name: n, admin: inst && adm });
      onSaved(r, !user);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const enter = (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save(); };
  return (
    <Modal title={`${ACC_N[role]} ${user ? '정보 수정' : '등록'}`} onClose={onClose}
      actions={<><button className="btn" onClick={onClose}>취소</button><button className="btn pri" disabled={busy} onClick={save}>{user ? '저장' : '등록'}</button></>}>
      <div className="fm">
        <label className="f"><span>군번<i className="rqm">*</i></span><input className="in" autoFocus={!user} value={sn} placeholder={SN_PH} maxLength={20} onChange={(e) => { setSn(snOnly(e.target.value)); setErr(''); }} onKeyDown={enter} /></label>
        <label className="f"><span>성명<i className="rqm">*</i></span><input className="in" autoFocus={!!user} value={name} maxLength={NAME_MAX} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={enter} /></label>
        {inst && <label className="ckrow"><input type="checkbox" checked={adm} disabled={!!admLock} onChange={(e) => setAdm(e.target.checked)} /><span><b>관리자 권한</b><small>같은 군번 · 비밀번호로 웹 관리자 콘솔에 접근할 수 있습니다.{admLock ? ' ' + admLock : ''}</small></span></label>}
        <div className="ferr">{err}</div>
      </div>
    </Modal>
  );
}

// ── 학생 일괄 등록: 양식 내려받기 → 파일 선택 → 줄마다 검증 결과 (서버가 중복까지 확인) → 정상 줄만 등록
function decodeRows(rows) {
  const out = [];
  rows.forEach((row, i) => {
    const [sn0 = '', name = ''] = row.map((x) => String(x || '').trim());
    if (!sn0 && !name) return;
    if (i === 0 && !/\d/.test(sn0)) return; // 머리글
    out.push({ line: i + 1, serial: sn0, name });
  });
  return out;
}
function Bulk({ onClose, onDone }) {
  const [file, setFile] = useState(''), [rows, setRows] = useState(null), [msg, setMsg] = useState(''), [only, setOnly] = useState(false), [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    setRows(null); setMsg('');
    if (!/\.xlsx$/i.test(f.name)) return setMsg('엑셀(.xlsx) 파일만 올릴 수 있습니다.');
    let raw;
    try { raw = decodeRows(await readXlsxRows(await f.arrayBuffer())); } catch { return setMsg('파일을 읽을 수 없습니다. 양식(.xlsx)을 사용하세요.'); }
    if (raw.length > BULK_MAX) return setMsg(`한 번에 ${BULK_MAX}줄까지 등록할 수 있습니다. 파일을 나눠서 올리세요.`);
    try { const r = await api.post('/admin/users/bulk', { check: true, rows: raw }); setFile(f.name); setRows(r.rows); setOnly(r.rows.some((x) => x.why)); }
    catch (x) { setMsg(x.message); }
  };
  const ok = rows ? rows.filter((r) => !r.why).length : 0, bad = rows ? rows.length - ok : 0;
  const show = rows ? (only ? rows.filter((r) => r.why) : rows) : [];
  const submit = async () => {
    setBusy(true);
    try { const r = await api.post('/admin/users/bulk', { rows: rows.filter((x) => !x.why) }); onDone(r); }
    catch (x) { setMsg(x.message); setBusy(false); }
  };
  return (
    <Modal wide title="학생 일괄 등록" onClose={onClose} actions={<><button className="btn" onClick={onClose}>취소</button><button className="btn pri" disabled={!ok || busy} onClick={submit}>{ok ? `정상 ${ok}명 등록` : '등록'}</button></>}>
      <div className="bk-wrap"><div className="bk-left"><div className="bk-steps">
        <div className="bk-step"><div className="hd"><b>양식 작성</b></div><small>양식을 내려받아 학생 정보를 입력합니다.</small>
          <ul className="bk-rl"><li>군번·성명 필수</li><li>군번: 숫자와 하이픈만 (예: 26-12345)</li><li>성명: {NAME_MAX}자 이내</li><li>한 번에 최대 {BULK_MAX}명</li></ul>
          <button className="btn sm" onClick={() => downloadBlob(xlsxBlob([['군번', '성명']], '학생 명단', [16, 14]), '학생_일괄등록_양식.xlsx')}>양식 내려받기</button></div>
        <div className="bk-step"><div className="hd"><b>파일 선택</b></div><small>작성한 파일을 선택하면 등록 전에 검증합니다.</small><label className="btn sm">파일 선택<input type="file" accept=".xlsx" hidden onChange={pick} /></label></div>
      </div></div>
      <div className="bk-rwrap"><div className="bk-right">
        {msg ? <div className="bk-empty bad">{msg}</div> : !rows ? <div className="bk-empty">파일을 선택하면<br />줄마다 검증 결과를 여기에 보여 줍니다.</div> : <>
          <div className="bk-file">{file}</div>
          <div className="bk-stats"><div className="bk-stat"><small>전체</small><b>{rows.length}</b></div><div className="bk-stat ok"><small>등록 가능</small><b>{ok}</b></div><div className={'bk-stat' + (bad ? ' bad' : '')}><small>오류</small><b>{bad}</b></div></div>
          <div className="row" style={{ margin: '0 0 8px' }}><span className="bk-sum">{file} · 전체 {rows.length}줄 · 등록 가능 {ok} · 오류 {bad}</span><b className="bk-h">검증 결과</b><span className="sp flex1"></span>
            {bad > 0 && <div className="seg tabseg"><button className={only ? 'on' : ''} onClick={() => setOnly(true)}>오류만</button><button className={only ? '' : 'on'} onClick={() => setOnly(false)}>전체</button></div>}</div>
          <div className="bktbl"><table className="t"><thead><tr><th style={{ width: 44 }}>줄</th><th>군번</th><th>성명</th><th>결과</th></tr></thead><tbody>
            {show.length ? show.map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.serial || '—'}</td><td>{r.name || '—'}</td><td><span className={'bk-res ' + (r.why ? 'bad' : 'ok')}>{r.why || '정상'}</span></td></tr>) : <tr><td colSpan={4} className="center muted">입력된 줄이 없습니다</td></tr>}
          </tbody></table></div>
          {bad > 0 && <p className="fhint" style={{ margin: '8px 0 0' }}>오류 줄은 등록하지 않습니다. 파일을 고쳐 다시 선택하거나, 정상 줄만 등록하세요.</p>}
        </>}
      </div></div></div>
    </Modal>
  );
}

// ── 목록: 정렬 (기본 등록일시 최신순, 같으면 군번 오름차순) · 페이지당 20명
const AC_PER = 20;
const SORTK = { sn: (u) => normSn(u.serial), name: (u) => u.name || '', createdAt: (u) => u.createdAt || '', updatedAt: (u) => u.updatedAt || '' };
function Pager({ cur, pages, go }) {
  if (pages <= 1) return null;
  const nums = [...new Set([0, pages - 1, ...[-2, -1, 0, 1, 2].map((d) => cur + d)])].filter((i) => i >= 0 && i < pages).sort((a, b) => a - b);
  const B = (i, t, dis, cls = '') => <button key={t + ':' + i} className={'btn xs ' + cls} disabled={dis} onClick={() => go(i)}>{t}</button>;
  const out = []; let prev = -1;
  nums.forEach((i) => { if (i - prev > 1) out.push(<span key={'g' + i} className="gap">…</span>); out.push(B(i, i + 1, false, i === cur ? 'on' : '')); prev = i; });
  return <div className="pager">{B(0, '«', !cur)}{B(cur - 1, '‹', !cur)}{out}{B(cur + 1, '›', cur >= pages - 1)}{B(pages - 1, '»', cur >= pages - 1)}</div>;
}

function Accounts({ role, me, onSelfGone, onMeChanged }) {
  const stu = role === 'student', inst = role === 'instructor';
  const [data, setData] = useState(null), [err, setErr] = useState('');
  const [q, setQ] = useState(''), [page, setPage] = useState(0), [sel, setSel] = useState(() => new Set()), [sort, setSort] = useState({ k: 'createdAt', dir: -1 });
  const [dlg, setDlg] = useState(null);
  const load = () => api.get(`/admin/users?role=${role}`).then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []); // 메뉴마다 새로 그린다 (Shell 의 key) — 늦게 온 다른 메뉴 목록이 덮어쓰지 않게
  if (!data) return <div className="page"><div className="ptitle"><h1>{ACC_N[role]} 관리</h1></div>{err ? <div className="card"><b style={{ color: 'var(--bad)' }}>{err}</b> <button className="btn sm" onClick={load}>다시 시도</button></div> : <div className="muted">불러오는 중…</div>}</div>;
  const users = data.users, initPw = data.initPw;
  const qq = q.trim().toLowerCase(), f = SORTK[sort.k];
  const list = users.filter((u) => !qq || [u.serial, normSn(u.serial), u.name].join(' ').toLowerCase().includes(qq))
    .sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || normSn(a.serial).localeCompare(normSn(b.serial)); });
  const pages = Math.max(1, Math.ceil(list.length / AC_PER)), pg = Math.min(page, pages - 1);
  const rows = list.slice(pg * AC_PER, pg * AC_PER + AC_PER);
  const allOn = rows.length > 0 && rows.every((u) => sel.has(u.id));
  const selUsers = users.filter((u) => sel.has(u.id));
  const close = () => setDlg(null);
  const toggle = (id, on) => { const s = new Set(sel); on ? s.add(id) : s.delete(id); setSel(s); };
  const sortBy = (k) => { setSort(sort.k === k ? { k, dir: -sort.dir } : { k, dir: k === 'createdAt' || k === 'updatedAt' ? -1 : 1 }); setPage(0); };
  const sh = (k, n, w) => <th className={'sortable' + (sort.k === k ? ' on' : '')} style={w ? { width: w } : undefined} onClick={() => sortBy(k)}>{n}<i>{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : ''}</i></th>;
  // 여러 명 / 한 명 작업 → 서버. 본인 계정을 끊었으면 로그인 화면으로
  const act = async (ids, a, done) => {
    try {
      const r = await api.post('/admin/users/act', { ids, act: a });
      close(); setSel(new Set());
      if (r.self && (a === 'off' || a === 'delete')) return onSelfGone(a === 'off' ? '본인 계정을 비활성화해 로그아웃했습니다' : '본인 계정을 삭제해 로그아웃했습니다');
      await load(); done(r);
    } catch (e) { close(); toast(e.message); }
  };
  const resetMsg = <>해당 계정의 비밀번호를 초기화합니다.<br />해당 계정으로 처음 로그인할 때 새 비밀번호를 설정해야 합니다.<span className="tpw-lbl">초기화 비밀번호</span>{PW_BOX(initPw)}</>;
  const offMsg = (who, self) => <>{who}을(를) 비활성화합니다. 바로 로그아웃되고 로그인할 수 없습니다.{stu ? ' 작성 중인 답안은 남습니다.' : ''}{self && <><br /><b style={{ color: 'var(--bad)' }}>본인 계정{self === 'in' ? '이 포함돼 있습니다' : '입니다'}. 비활성화하면 바로 로그아웃됩니다.</b></>}</>;
  const one = (u) => `${u.name}(${u.serial})`;
  const acts = (u) => (
    <>
      <button className="lk" onClick={() => setDlg({ k: 'edit', u })}>수정</button>
      <button className="lk" onClick={() => setDlg({ k: 'confirm', title: '비밀번호 초기화', ok: '초기화', body: resetMsg, run: () => act([u.id], 'reset', () => toast('비밀번호를 초기화했습니다')) })}>비밀번호 초기화</button>
      <button className={'lk ' + (u.active ? 'bad' : 'on')} disabled={!!u.actLock} title={u.actLock || undefined}
        onClick={() => u.active
          ? setDlg({ k: 'confirm', title: '비활성화', ok: '비활성화', body: <>{offMsg(one(u), u.id === me.id && 'me')}{u.admin && <><br />관리자 콘솔에도 로그인할 수 없게 됩니다.</>}</>, run: () => act([u.id], 'off', () => toast('비활성화했습니다')) })
          : act([u.id], 'on', () => toast('활성화했습니다'))}>{u.active ? '비활성화' : '활성화'}</button>
      <button className="lk bad" disabled={!!u.delLock} title={u.delLock || undefined}
        onClick={() => setDlg({ k: 'confirm', title: '삭제', ok: '삭제', body: <>{one(u)}을(를) 삭제합니다. 삭제하면 되돌릴 수 없고, 같은 군번으로 다시 등록할 수 있습니다.{u.id === me.id && <><br /><b style={{ color: 'var(--bad)' }}>본인 계정입니다. 삭제하면 바로 로그아웃됩니다.</b></>}</>, run: () => act([u.id], 'delete', () => toast('삭제했습니다')) })}>삭제</button>
    </>
  );
  const bulkDel = () => {
    const okL = selUsers.filter((u) => !u.delLock), no = selUsers.length - okL.length;
    if (!okL.length) return toast('선택한 계정은 모두 삭제할 수 없습니다(수행 기록 · 담당 과제 · 마지막 관리자)');
    setDlg({ k: 'confirm', title: '삭제', ok: '삭제', body: <>{okL.length}명을 삭제합니다. 삭제하면 되돌릴 수 없습니다.{no > 0 && <><br />삭제할 수 없는 {no}명(수행 기록 · 담당 과제 · 마지막 관리자)은 제외합니다.</>}</>, run: () => act(okL.map((u) => u.id), 'delete', (r) => toast(`${r.done}명을 삭제했습니다`)) });
  };
  const cols = stu ? 7 : 8;
  return (
    <div className="page">
      <div className="ptitle"><h1>{ACC_N[role]} 관리</h1><span className="sp flex1"></span>
        {stu && <button className="btn" onClick={() => setDlg({ k: 'bulk' })}>일괄 등록</button>}<button className="btn pri" onClick={() => setDlg({ k: 'add' })}>{ACC_N[role]} 등록</button></div>
      <div className="toolbar"><input className="in q" placeholder="군번 또는 성명" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); setSel(new Set()); }} /><span className="sp flex1"></span><span className="tcount">{qq ? '검색 결과' : '전체'} <b>{list.length}명</b></span></div>
      {sel.size > 0 && <div className="bulk"><b>{sel.size}명 선택</b><span className="sp flex1"></span>
        <button className="btn sm" onClick={() => setDlg({ k: 'confirm', title: '비밀번호 초기화', ok: '초기화', body: resetMsg, run: () => act([...sel], 'reset', (r) => toast(`${r.done}명의 비밀번호를 초기화했습니다`)) })}>비밀번호 초기화</button>
        <button className="btn sm" onClick={() => setDlg({ k: 'confirm', title: '비활성화', ok: '비활성화', body: offMsg(`선택한 ${sel.size}명`, sel.has(me.id) && 'in'), run: () => act([...sel], 'off', (r) => toast(`${r.done}명 비활성화${r.skipped.length ? ` · ${r.skipped.length}명 제외(마지막 관리자)` : ''}`)) })}>비활성화</button>
        <button className="btn sm" onClick={() => act([...sel], 'on', (r) => toast(`${r.done}명 활성화`))}>활성화</button>
        <button className="btn sm" onClick={bulkDel}>삭제</button>
        <button className="btn sm" onClick={() => setSel(new Set())}>선택 해제</button></div>}
      <div className="wtbl"><table className="t"><thead><tr>
        <th className="ck"><input type="checkbox" checked={allOn} onChange={(e) => { const s = new Set(sel); rows.forEach((u) => (e.target.checked ? s.add(u.id) : s.delete(u.id))); setSel(s); }} /></th>
        {sh('sn', '군번', 130)}{sh('name', '성명', 120)}{inst && <th className="center" style={{ width: 90 }}>관리자 권한</th>}<th className="center" style={{ width: 80 }}>상태</th>{sh('createdAt', '등록일시', 140)}{sh('updatedAt', '수정일시', 140)}<th></th>
      </tr></thead><tbody>
        {rows.length ? rows.map((u) => (
          <tr key={u.id} className={(sel.has(u.id) ? 'sel' : '') + (u.active ? '' : ' off')}>
            <td className="ck"><input type="checkbox" checked={sel.has(u.id)} onChange={(e) => toggle(u.id, e.target.checked)} /></td>
            <td>{u.serial || '—'}</td><td>{u.name}</td>
            {inst && <td className="center">{u.admin ? <span className="pill ok">관리자</span> : '—'}</td>}
            <td className="center"><span className={'pill ' + (u.active ? 'ok' : 'gray')}>{u.active ? '사용' : '비활성'}</span></td>
            <td className="dt">{fmtYMDHM(u.createdAt)}</td><td className="dt">{fmtYMDHM(u.updatedAt)}</td>
            <td className="right uacts">{acts(u)}</td>
          </tr>
        )) : <tr><td colSpan={cols} className="center muted" style={{ padding: 28 }}>{qq ? '조건에 맞는 계정이 없습니다.' : `등록된 ${ACC_N[role]}이 없습니다.`}</td></tr>}
      </tbody></table></div>
      <Pager cur={pg} pages={pages} go={setPage} />
      {dlg?.k === 'confirm' && <Confirm title={dlg.title} okLabel={dlg.ok} onOk={dlg.run} onClose={close}>{dlg.body}</Confirm>}
      {(dlg?.k === 'add' || dlg?.k === 'edit') && <UserForm role={role} user={dlg.u} onClose={close} onSaved={async (r, isNew) => {
        await load();
        if (isNew) setDlg({ k: 'pw', title: `${ACC_N[role]} 등록`, rows: [r.user], pw: r.initPw });
        else { close(); toast('저장했습니다'); if (r.self) onMeChanged(); }
      }} />}
      {dlg?.k === 'bulk' && <Bulk onClose={close} onDone={async (r) => {
        await load();
        const late = r.rows.filter((x) => x.why).map((x) => `${x.line}줄: ${x.why}`);
        setDlg({ k: 'pw', title: `일괄 등록 — ${r.made}명 등록`, rows: Array(r.made).fill({}), pw: r.initPw, extra: late.length ? <div className="tiny" style={{ color: 'var(--bad)', margin: '0 0 10px', lineHeight: 1.6 }}>{late.map((l) => <div key={l}>{l}</div>)}</div> : null });
      }} />}
      {dlg?.k === 'pw' && <TempPw title={dlg.title} rows={dlg.rows} pw={dlg.pw} extra={dlg.extra} onClose={close} />}
    </div>
  );
}

// ── 틀: 위 막대 · 왼쪽 메뉴 · 본문
const WNAV = [['students', '학생 관리'], ['instructors', '교관 관리']];
const pageOf = () => { const p = location.pathname.replace(/^\/admin\/?/, '').split('/')[0]; return WNAV.some(([k]) => k === p) ? p : 'students'; };
function Shell({ me, onLogout, onSelfGone, onMeChanged }) {
  const [page, setPage] = useState(pageOf);
  const [dlg, setDlg] = useState(null);
  useEffect(() => { const f = () => setPage(pageOf()); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const go = (k) => { if (k !== page) { history.pushState(null, '', '/admin/' + k); setPage(k); } };
  return (
    <div className="ws">
      <header className="ws-top"><b className="ws-title">MDMP 훈련 관리자 콘솔</b><span className="ws-me">관리자 · {me.name} · {me.serial}</span>
        <button className="btn sm" onClick={() => setDlg('pw')}>비밀번호 변경</button><button className="btn sm" onClick={() => setDlg('out')}>로그아웃</button></header>
      <aside className="ws-side"><nav className="ws-nav">{WNAV.map(([k, n]) => <a key={k} href={'/admin/' + k} className={page === k ? 'on' : ''} onClick={(e) => { e.preventDefault(); go(k); }}>{n}</a>)}</nav></aside>
      <main className="ws-body"><Accounts key={page} role={page === 'instructors' ? 'instructor' : 'student'} me={me} onSelfGone={onSelfGone} onMeChanged={onMeChanged} /></main>
      {dlg === 'out' && <Confirm title="로그아웃" okLabel="로그아웃" onOk={onLogout} onClose={() => setDlg(null)}>로그아웃합니다.</Confirm>}
      {dlg === 'pw' && <PwForm onDone={() => { setDlg(null); toast('비밀번호를 바꿨습니다'); }}>{({ form, save, busy }) => (
        <Modal title="비밀번호 변경" onClose={() => setDlg(null)} actions={<><button className="btn" onClick={() => setDlg(null)}>취소</button><button className="btn pri" disabled={busy} onClick={save}>저장</button></>}>{form}</Modal>
      )}</PwForm>}
    </div>
  );
}

function AdminApp() {
  const [me, setMe] = useState(undefined);
  const out = (msg) => { setToken(''); setMe(null); history.replaceState(null, '', '/admin'); if (msg) toast(msg); };
  const reload = () => api.get('/me').then((u) => { if (!u.admin) out('관리자 권한이 없어 로그아웃했습니다'); else setMe(u); }).catch(() => setMe(null));
  useEffect(() => {
    const f = () => setMe(null);
    addEventListener('admin:logout', f);
    if (getToken()) reload(); else setMe(null);
    return () => removeEventListener('admin:logout', f);
  }, []);
  const logout = async () => { try { await api.post('/logout'); } catch { /* ignore */ } out(); };
  let body;
  if (me === undefined) body = null;
  else if (!me) body = <Login onLogin={(u) => setMe(u)} />;
  else if (me.pwTemp) body = <PwForce onDone={(u) => { setMe(u); toast('비밀번호를 바꿨습니다'); }} onLogout={logout} />;
  else body = <Shell me={me} onLogout={logout} onSelfGone={out} onMeChanged={reload} />;
  return <>{body}<Toasts /></>;
}

createRoot(document.getElementById('app')).render(<StrictMode><AdminApp /></StrictMode>);
