/* MDMP 관리자 웹 콘솔 (PC) — 화면설계 ADM-01~08.
   화면 모양 · 문구는 관리자 웹 프로토타입 (html/어드민/MDMP_관리자_웹.html) 그대로 옮겼고, 계정 · 비밀번호 · 데이터는 서버 (/api/admin, server/src/admin/).
   프로토타입에만 있는 「시연 도구」 메뉴와 「전체 백업 가져오기 (덮어쓰기)」는 없다 — 실제 데이터라서. 전체 백업은 DB 파일 내려받기로.
   초기 비밀번호 강제 화면 (ADM-08 앞부분) 도 없다: 계정의 첫 비밀번호는 태블릿 앱 첫 로그인에서 정하고, 초기 비밀번호 상태면 여기로는 못 들어온다
   (사용자 2026-11-11 「어드민에 새 비밀번호 넣는게 이상한」). 상단 「비밀번호 변경」 창은 남김 — 태블릿과 같은 비밀번호를 바꾼다 */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');

/* ---------- 서버 ---------- */
/* 로그인은 이 탭에서만 (자동 로그인 없음 — ADM-01). 웹은 한 계정 한 기기: 다른 기기에서 로그인하면 이 탭의 다음 동작에서 로그아웃 */
const TOKEN_KEY = 'mdmp.admin.token';
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { } } };
let TOKEN = ss.get(TOKEN_KEY), ME = null, INIT_PW = 'mdmp2026';
class ApiError extends Error { constructor(status, msg, field) { super(msg); this.status = status; this.field = field; } }
async function api(method, url, body) {
  let r;
  try { r = await fetch((url.startsWith('/api/') ? '' : '/api/admin') + url, { method, headers: { 'content-type': 'application/json', ...(TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { throw new ApiError(0, '서버에 연결할 수 없습니다. 네트워크를 확인하세요.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/login') {
    const had = !!TOKEN; signOut();
    if (had) setTimeout(() => toast(d.error && d.error !== '로그인이 필요합니다' ? d.error : '로그아웃되었습니다. 같은 계정으로 다른 기기에서 로그인했을 수 있습니다.'), 50);
    throw new ApiError(401, d.error || '로그인이 필요합니다');
  }
  if (!r.ok) throw new ApiError(r.status, d.error || `처리하지 못했습니다 (${r.status})`, d.role);
  return d;
}
/* 실패 알림 — 로그아웃 (401) 은 api() 가 이미 처리 */
const fail = e => { if (e && e.status !== 401) toast(e.message || String(e)); };
function signOut() { TOKEN = null; ME = null; ss.set(TOKEN_KEY, null); closeModal(); const b = $('#idlebox'); if (b) b.remove(); go('/login'); }

/* ---------- toast & modal (프로토타입 그대로) ---------- */
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 1800);
}
function modal(title, body, actions) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div class="mbox"><h2>${title}<span class="sp"></span><button class="btn sm" data-x>닫기</button></h2><div class="mbody">${body}</div>${actions ? `<div class="row mt12" style="justify-content:flex-end">${actions}</div>` : ''}</div>`;
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-x]')) closeModal(); });
  document.body.appendChild(m); return m;
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); }
function confirmBox(title, msg, cb, okLabel) {
  modal(title, `<p style="margin:0;line-height:1.6">${msg}</p>`, `<button class="btn" data-x>취소</button><button class="btn pri" id="cfok">${okLabel || '확인'}</button>`);
  $('#cfok').onclick = () => { closeModal(); cb(); };
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

/* ---------- 미사용 자동 로그아웃 (사용자 2026-11-12 「15분 · 팝업 떠서 연장할지 묻고 답 없으면 꺼짐」) ----------
   ME.idle.min 분 (15) 동안 터치 · 마우스 · 키 · 스크롤이 없으면 연장 팝업 → ME.idle.grace 분 (1) 안에 「계속 사용」 을 누르지 않으면 로그아웃.
   쓰는 동안 30초에 한 번 서버에 알린다 (GET /me — 서버 세션의 마지막 사용 시각 · 서버는 창을 닫은 경우를 위해 15 + 1 + 1 분 뒤 끊는다).
   시각으로 세므로 탭이 뒤에 있거나 PC 가 잠들었다 돌아와도 지난 시간만큼 바로 반영된다. 팝업이 떠 있는 동안의 다른 입력은 연장이 아니다 */
let lastAct = Date.now(), lastPing = 0, LOGOUT_WHY = '';
const idleCfg = () => ({ min: ME?.idle?.min || 15, grace: ME?.idle?.grace || 1 });
function activity() {
  if (!TOKEN || !ME || $('#idlebox')) return;
  lastAct = Date.now();
  if (lastAct - lastPing > 30000) { lastPing = lastAct; api('GET', '/me').catch(() => { }); }
}
['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => addEventListener(ev, activity, { passive: true, capture: true }));
let moveAt = 0;
addEventListener('mousemove', () => { const t = Date.now(); if (t - moveAt > 5000) { moveAt = t; activity(); } }, { passive: true });
function idleBox(left) {
  let b = $('#idlebox');
  if (!b) {
    b = document.createElement('div'); b.className = 'modal'; b.id = 'idlebox'; b.style.zIndex = '95'; b.style.alignItems = 'center';
    b.setAttribute('role', 'alertdialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-labelledby', 'idlet');
    b.innerHTML = `<div class="mbox" style="max-width:420px"><h2 id="idlet">계속 사용하시겠습니까?</h2><div class="mbody"><p style="margin:0;line-height:1.6">${idleCfg().min}분 동안 사용하지 않았습니다.<br><b id="idleleft"></b> 뒤 자동으로 로그아웃됩니다.</p></div>
      <div class="row mt12" style="justify-content:flex-end"><button class="btn" id="idleout">로그아웃</button><button class="btn pri" id="idlekeep">계속 사용</button></div></div>`;
    document.body.appendChild(b);
    $('#idlekeep').onclick = () => { b.remove(); lastAct = lastPing = Date.now(); api('GET', '/me').catch(() => { }); };
    $('#idleout').onclick = async () => { b.remove(); await api('POST', '/logout').catch(() => { }); signOut(); };
    $('#idlekeep').focus();
  }
  $('#idleleft').textContent = `${left}초`;
}
async function idleLogout() {
  LOGOUT_WHY = ME?.idle?.msg || '사용하지 않아 로그아웃되었습니다. 다시 로그인하세요.';
  const b = $('#idlebox'); if (b) b.remove();
  await api('POST', '/logout', { idle: true }).catch(() => { });
  signOut();
}
setInterval(() => {
  if (!TOKEN || !ME) return;
  const { min, grace } = idleCfg(), idle = Date.now() - lastAct;
  if (idle < min * 60000) return;
  const left = Math.ceil(((min + grace) * 60000 - idle) / 1000);
  if (left <= 0) idleLogout(); else idleBox(left);
}, 1000);
function downloadBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function exportJSON(obj, name) { downloadBlob(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }), name + '.json'); }

/* ---------- 아이디 · 계정 규칙 (shared/account.js 와 같은 규칙 — 서버도 다시 검사) ----------
   로그인 아이디는 관리자가 정한다: 영문 소문자 · 숫자 4~20자, 가운데 . _ - 가능 · 대소문자 구분 없음 (소문자로 저장).
   실제 군번은 받지 않는다 — 개인정보 보호 (사용자 2026-11-11 「아이디로 변경」) */
const SN_PH = '예: stu01';
function snMask(el) {
  if (!el) return;
  el.maxLength = 20; el.placeholder = SN_PH; el.autocapitalize = 'none'; el.spellcheck = false;
  el.addEventListener('input', () => { const v = el.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''); if (v !== el.value) { const p = Math.max(0, el.selectionStart - (el.value.length - v.length)); el.value = v; el.setSelectionRange(p, p); } });
}
const ACC_N = { student: '학생', instructor: '교관' };
const normSn = s => String(s || '').trim().toLowerCase();
const fmtSn = s => String(s || '').replace(/\s/g, '').toLowerCase();
const snOk = s => { const k = normSn(s); return /^[a-z0-9][a-z0-9._-]{2,18}[a-z0-9]$/.test(k) && !/[._-]{2}/.test(k); };
const NAME_MAX = 20, BULK_MAX = 500;
const PW_RULE = '영문 · 숫자 포함 8~16자', PW_MAX = 16, PW_ERR = '영문 · 숫자 포함 8~16자, 공백 없이 입력하세요.';
const pwRuleErr = v => !v || /\s/.test(v) || v.length < 8 || v.length > PW_MAX || !/[A-Za-z]/.test(v) || !/\d/.test(v) ? PW_ERR : '';
const fmtYMDHM = t => { if (!t) return '—'; const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const pwBox = () => `<span class="tpw">${esc(INIT_PW)}</span>`;
function showTempPw(title, users, extra) {
  modal(title, `${extra || ''}${users.length ? `<p style="margin:0;line-height:1.6">${users.length === 1 ? `${esc(users[0].name)}(${esc(users[0].sn)})의` : `${users.length}명의`} 초기 비밀번호입니다.</p>${pwBox()}<p class="muted" style="margin:0">태블릿 앱에서 처음 로그인할 때 새 비밀번호를 정합니다.</p>` : ''}`,
    '<button class="btn pri" data-x>확인</button>');
}

/* ---------- 화면 틀 · 이동 ---------- */
/* 메뉴 두 단계 (사용자 2026-11-11): 계정 관리 › 학생 · 교관 계정 관리 · 접속 기록 / 데이터 관리 › 채점 학습 데이터 · 전체 백업 · 도식 레이어 */
const WNAV = [
  ['계정 관리', [['students', '학생 계정 관리'], ['instructors', '교관 계정 관리'], ['classes', '반 관리'], ['logins', '접속 기록']]],
  ['데이터 관리', [['learn', '채점 학습 데이터'], ['layers', '도식 레이어'], ['backup', '전체 백업']]]
];
function webShell(page, body) {
  return `<div class="ws"><header class="ws-top"><b class="ws-title">MDMP 작전명령 작성 훈련 · 관리자</b><span class="ws-me">${esc(ME.name)} 교관 (관리자)</span><button class="btn sm" id="pwchg">비밀번호 변경</button><button class="btn sm" id="logout">로그아웃</button></header>
  <aside class="ws-side"><nav class="ws-nav">${WNAV.map(([g, L]) => `<div class="ws-grp">${g}</div>${L.map(([k, n, soon]) => soon ? `<span class="sub soon" title="구성이 확정되면 엽니다">${n}<i>${soon}</i></span>` : `<a href="#/a/${k}" class="sub${page === k ? ' on' : ''}">${n}</a>`).join('')}`).join('')}</nav></aside>
  <main class="ws-body">${body}</main></div>`;
}
const PAGES = {};
let CUR = null, RID = 0;
function go(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
addEventListener('hashchange', () => render());
/* 지금 화면을 가진 데이터로 다시 그림 (검색 입력 · 선택 · 정렬 · 페이지) */
function rerender() { const P = PAGES[CUR]; if (!P || !ME) return; const y = scrollY; $('#app').innerHTML = webShell(CUR, P.html()); if (P.bind) P.bind(); scrollTo(0, y); }
/* 서버에서 다시 받아 그림 (등록 · 수정 · 일괄 작업 뒤) */
async function reload() { const P = PAGES[CUR]; if (!P) return; try { if (P.load) await P.load(); } catch (e) { fail(e); } rerender(); }
async function render() {
  const id = ++RID, app = $('#app');
  const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (!TOKEN) {
    if (parts[0] !== 'login') { location.hash = '/login'; return; }
    CUR = null; document.body.dataset.role = 'login'; app.innerHTML = pageLogin(); bindLogin(); return;
  }
  if (!ME) {
    try { ME = await api('GET', '/me'); if (ME.initPw) INIT_PW = ME.initPw; }
    catch (e) { if (e.status !== 401) app.innerHTML = `<div class="page"><div class="card"><h2>서버에 연결할 수 없습니다</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">다시 시도</button></div></div>`; return; }
    if (id !== RID) return;
  }
  if (parts[0] !== 'a' || !PAGES[parts[1]]) { go('/a/students'); return; }
  const key = parts[1], P = PAGES[key];
  if (key !== CUR) { ac = { role: '', q: '', page: 0, sel: new Set(), sort: 'createdAt', dir: -1, f: {} }; critOpen = false; LF = {}; LSEL.clear(); } /* 메뉴를 옮기면 검색 · 정렬 · 페이지 초기화 */
  try { if (P.load) await P.load(); }
  catch (e) { if (e.status === 401 || id !== RID) return; CUR = key; document.body.dataset.role = 'a'; app.innerHTML = webShell(key, `<div class="page"><div class="card"><h2>불러오지 못했습니다</h2><p>${esc(e.message)}</p><button class="btn" id="retry">다시 시도</button></div></div>`); $('#retry').onclick = () => render(); return; }
  if (id !== RID) return;
  CUR = key; document.body.dataset.role = 'a'; scrollTo(0, 0); rerender();
}
document.addEventListener('click', e => {
  if (e.target.closest('#logout')) confirmBox('로그아웃', '로그아웃합니다.', async () => { await api('POST', '/logout').catch(() => { }); signOut(); }, '로그아웃');
  if (e.target.closest('#pwchg')) openPwChange();
});

/* ===== ADM-01 로그인 ===== */
let DEMO = null; /* 시연 계정 칩 (서버 MDMP_DEMO_LOGIN — 실제 운용에서는 끔) */
/* 로그인 칸은 태블릿 앱 로그인과 같게 (사용자 2026-11-16 「관리자 콘솔 로그인 화면도, 플레이스홀더와 비밀번호 보는 버튼 이런거 다」 · 「아이디 찾기 비밀번호 찾기도」):
   플레이스홀더 · 비밀번호 보기 · Caps Lock 켜짐 · 아이디 찾기 | 비밀번호 찾기 (교관 계정 — 비밀번호 찾기 요청은 이 콘솔 교관 계정 관리가 받는다) */
let LMODE = 'login', LKEEP = '';
function pageLogin() {
  const box = (h, body) => `<div class="wlogin"><div class="brand"><small style="color:var(--hdrsub)">보병학교 · 작전계획 수립 평가</small><h1>MDMP 작전명령 작성 훈련<br>관리자</h1></div><div class="form"><div><h2 style="font-size:22px;margin:0 0 18px">${h}</h2>${body}</div></div></div>`;
  const back = `<button class="btn mt8" data-lmode="login" style="width:100%;height:40px">로그인으로</button>`;
  const out = `<div id="lerr" class="tiny mt8" style="color:var(--bad);min-height:16px"></div><div id="lout"></div>`;
  if (LMODE === 'id') return box('아이디 찾기', `<label class="f">성명<input class="in" id="fname" placeholder="성명" autocomplete="name" maxlength="30"></label>
    ${out}<button class="btn pri mt8" id="fgo" style="width:100%;height:40px">아이디 찾기</button>${back}`);
  if (LMODE === 'pw') return box('비밀번호 찾기', `<label class="f">아이디<input class="in" id="fid" placeholder="아이디" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(LKEEP)}"></label>
    <label class="f mt8">성명<input class="in" id="fname" placeholder="성명" autocomplete="name" maxlength="30"></label>
    ${out}<button class="btn pri mt8" id="fgo" style="width:100%;height:40px">초기화 요청</button>${back}`);
  return box('관리자 로그인', `<label class="f">아이디<input class="in" id="lid" placeholder="아이디" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(LKEEP)}"></label>
    <label class="f mt8">비밀번호${pwInput('lpw', 'current-password', 'placeholder="비밀번호"')}</label>
    <div id="lerr" class="tiny mt8" style="color:var(--bad);min-height:16px"></div>
    <button class="btn pri mt8" id="lgo" style="width:100%;height:40px">로그인</button>
    <div class="mt8" style="display:flex;justify-content:center;align-items:center;gap:6px"><button type="button" class="lfind" data-lmode="id">아이디 찾기</button><span style="color:#D1D6DB">|</span><button type="button" class="lfind" data-lmode="pw">비밀번호 찾기</button></div>
    <div id="ldemo"></div>`);
}
function bindLogin() {
  const msg = (m, sub) => { const e = $('#lerr'); e.textContent = m; e.style.color = sub ? 'var(--sub)' : 'var(--bad)'; e.dataset.caps = sub && m ? '1' : ''; };
  const err = (m) => msg(m, false);
  $$('[data-lmode]').forEach(b => b.onclick = () => { const i = $('#lid') || $('#fid'); if (i) LKEEP = i.value.trim(); LMODE = b.dataset.lmode; app.innerHTML = pageLogin(); bindLogin(); });
  if (LMODE !== 'login') {
    const nm = $('#fname'), id = $('#fid');
    if (id) { snMask(id); id.placeholder = '아이디'; }
    (id && !id.value ? id : nm).focus();
    let busy = false;
    const go = async () => {
      if (busy) return;
      err(''); $('#lout').innerHTML = '';
      const name = nm.value.trim();
      if (id && !id.value.trim()) return err('아이디를 입력하세요');
      if (!name) return err('성명을 입력하세요');
      busy = true; $('#fgo').disabled = true;
      const box = (h) => `<div class="mt8" style="padding:12px 14px;border:1px solid #E5E8EB;border-radius:10px;line-height:1.8">${h}</div>`;
      try {
        if (LMODE === 'id') {
          const d = await api('POST', '/api/find/id', { name, role: 'instructor' });
          $('#lout').innerHTML = box(d.ids.map(x => `<b>${esc(x)}</b>`).join('<br>')) + '<div class="tiny mt8 muted">가운데 글자는 가려서 보입니다</div>';
        } else {
          LKEEP = id.value.trim();
          await api('POST', '/api/find/password', { id: LKEEP, name });
          $('#lout').innerHTML = box('<b>초기화 요청을 보냈습니다</b><br>다른 관리자가 초기화하면 초기 비밀번호로 로그인합니다') + '<div class="tiny mt8 muted">아이디와 성명이 등록 정보와 다르면 요청이 전달되지 않습니다.</div>';
        }
      } catch (e) { err(e.message); }
      finally { busy = false; const b = $('#fgo'); if (b) b.disabled = false; }
    };
    $('#fgo').onclick = go;
    [id, nm].filter(Boolean).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) go(); }));
    return;
  }
  const lid = $('#lid'), lpw = $('#lpw');
  snMask(lid); lid.placeholder = '아이디'; (lid.value ? lpw : lid).focus(); // 칸 안 글자는 「아이디」 (snMask 의 「예: stu01」 은 학생 아이디 예시)
  if (LOGOUT_WHY) err(LOGOUT_WHY); // 미사용 자동 로그아웃의 까닭 — 다시 로그인할 때까지 보인다
  // Caps Lock 켜짐: 비밀번호 칸에서만 · 오류 문구가 떠 있으면 오류가 먼저
  const caps = e => { const m = $('#lerr'); if (m.textContent && !m.dataset.caps) return; msg(e.getModifierState && e.getModifierState('CapsLock') ? 'Caps Lock 켜짐' : '', true); };
  lpw.addEventListener('keydown', caps); lpw.addEventListener('keyup', caps);
  lpw.addEventListener('blur', () => { const m = $('#lerr'); if (m && m.dataset.caps) msg('', true); });
  let busy = false;
  const doLogin = async () => {
    if (busy) return;
    if (!lid.value.trim()) return err('아이디를 입력하세요');
    if (!lpw.value) return err('비밀번호를 입력하세요');
    busy = true; $('#lgo').disabled = true; $('#lgo').textContent = '로그인 중…'; err('');
    try {
      const d = await api('POST', '/login', { serial: lid.value.trim(), password: lpw.value });
      TOKEN = d.token; ss.set(TOKEN_KEY, d.token); ME = d.me; LOGOUT_WHY = ''; LKEEP = ''; lastAct = lastPing = Date.now();
      go('/a/students');
    } catch (e) { err(e.message); }
    finally { busy = false; const b = $('#lgo'); if (b) { b.disabled = false; b.textContent = '로그인'; } }
  };
  $('#lgo').onclick = doLogin;
  [lid, lpw].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) doLogin(); }));
  const demo = d => { if (!d || !$('#ldemo')) return;
    const L = (d.accounts || []).filter(a => a.role === 'instructor');
    if (!d.demoLogin || !L.length) return;
    $('#ldemo').innerHTML = `<hr class="s"><div class="tiny mb8">시연 계정 (비밀번호 1234)</div><div class="chips">${L.map(a => `<button class="chip" data-demo="${esc(a.serial)}">교관 · ${esc(a.serial)}</button>`).join('')}</div>`;
    /* 시연 칩: 입력칸만 채우고 로그인하지는 않는다 (ADM-01) */
    $$('[data-demo]').forEach(b => b.onclick = () => { lid.value = b.dataset.demo; lpw.value = '1234'; err(''); });
  };
  if (DEMO) demo(DEMO); else fetch('/api/public').then(r => r.json()).then(d => { DEMO = d; demo(d); }).catch(() => { });
}

/* ===== ADM-02 학생 관리 · ADM-05 교관 관리 ===== */
let USERS = [], ME_ID = '', CLASSES = []; /* CLASSES = 반 (admin/classes.js) — 계정 화면의 반 칸 · 거르기 · 반 지정 */
let ac = { role: '', q: '', page: 0, sel: new Set(), sort: 'createdAt', dir: -1, f: {} };
const AC_PER = 20;
const SORTK = { sn: u => normSn(u.sn), name: u => u.name || '', createdAt: u => u.createdAt || 0, updatedAt: u => u.updatedAt || 0 };
/* 목록: 정렬 (기본 등록일시 최신순, 같으면 아이디 오름차순) · 페이지당 20명 · 검색은 아이디 · 성명 부분 일치 */
/* 필터: 상태 · 비밀번호 (초기 비밀번호 = 아직 첫 로그인 전) · 관리자 권한 (교관만) — 이름표 + 선택 상자 (보통의 필터 줄) */
const FILTERS = [
  ['st', '상태', [['on', '사용'], ['off', '비활성'], ['lock', '잠김'], ['req', '비밀번호 찾기 요청']], (u, v) => (v === 'req' ? !!u.pwRequestAt : v === 'lock' ? !!u.lockedUntil : v === 'on' ? u.active : !u.active)],
  ['pw', '비밀번호', [['temp', '초기 비밀번호'], ['set', '설정됨']], (u, v) => (v === 'temp' ? u.pwTemp : !u.pwTemp)],
  ['adm', '권한', [['admin', '관리자'], ['none', '일반']], (u, v) => (v === 'admin' ? u.admin : !u.admin), 'instructor']
];
const filtersOf = role => [...FILTERS.filter(F => !F[4] || F[4] === role),
  ...(CLASSES.length ? [['cls', role === 'student' ? '반' : '담당 반', [['none', '반 없음'], ...CLASSES.map(x => [x.id, x.name])], (u, v) => (role === 'student' ? (v === 'none' ? !u.classId : u.classId === v) : (v === 'none' ? !(u.classes || []).length : (u.classes || []).some(x => x.id === v)))]] : [])];
function acBase(skip) {
  const q = ac.q.trim().toLowerCase();
  return USERS.filter(u => u.role === ac.role && (!q || [u.sn, normSn(u.sn), u.name].join(' ').toLowerCase().includes(q))
    && filtersOf(ac.role).every(([k, , , ok]) => k === skip || !ac.f[k] || ok(u, ac.f[k])));
}
const acFiltered = () => !!ac.q.trim() || Object.values(ac.f).some(Boolean);
function acList() {
  const f = SORTK[ac.sort];
  return acBase()
    .sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * ac.dir || normSn(a.sn).localeCompare(normSn(b.sn)); });
}
/* 행 단추 · 일괄 작업 → 서버. 처리할 수 없는 계정 (마지막 관리자 · 기록) 은 서버가 건너뛰고 건수를 돌려준다 */
async function act(action, ids) {
  try {
    const r = await api('POST', '/users/action', { action, ids });
    ac.sel.clear();
    if (r.self && (action === 'deactivate' || action === 'delete')) { signOut(); setTimeout(() => toast('본인 계정이라 로그아웃되었습니다'), 50); return null; }
    await reload(); return r;
  } catch (e) { fail(e); return null; }
}
function acctPage(role) {
  const stu = role === 'student', inst = role === 'instructor';
  return {
    async load() { const [d, cl] = await Promise.all([api('GET', '/users?role=' + role), api('GET', '/classes')]); USERS = d.users; ME_ID = d.me; CLASSES = cl.map(x => ({ ...x, id: String(x.id) })); if (d.initPw) INIT_PW = d.initPw; },
    html() {
      if (ac.role !== role) ac = { role, q: '', page: 0, sel: new Set(), sort: 'createdAt', dir: -1, f: {} };
      const list = acList(); const pages = Math.max(1, Math.ceil(list.length / AC_PER)); ac.page = Math.min(ac.page, pages - 1);
      const rows = list.slice(ac.page * AC_PER, ac.page * AC_PER + AC_PER);
      const allOn = rows.length && rows.every(u => ac.sel.has(u.id));
      const sh = (k, n, w) => `<th class="sortable${ac.sort === k ? ' on' : ''}" data-sort="${k}"${w ? ` style="width:${w}px"` : ''}>${n}<i>${ac.sort === k ? (ac.dir > 0 ? '▲' : '▼') : ''}</i></th>`;
      const head = `<th class="ck"><input type="checkbox" id="uall" ${allOn ? 'checked' : ''}></th>${sh('sn', '아이디', 130)}${sh('name', '성명', 120)}<th style="width:${stu ? 120 : 180}px">${stu ? '반' : '담당 반'}</th>${inst ? '<th class="center" style="width:90px">관리자 권한</th>' : ''}<th class="center" style="width:80px">상태</th>${sh('createdAt', '등록일시', 140)}${sh('updatedAt', '수정일시', 140)}<th></th>`;
      const cols = stu ? 8 : 9;
      /* 줄 단추는 「⋯」 하나 — 정보 수정 · 비밀번호 초기화 · 비활성화 · 삭제 모두 그 안 (사용자 2026-11-11 「왜 수정 버튼만 따로 나와있지?」) · 줄을 누르면 정보 수정 */
      const acts = u => `<button class="lk more" data-umore="${esc(u.id)}" aria-label="${esc(u.name)} 더보기" title="정보 수정 · ${u.lockedUntil ? '잠금 해제 · ' : ''}비밀번호 초기화 · 비활성화 · 삭제">⋯</button>`;
      return `<div class="page"><div class="ptitle"><h1>${ACC_N[role]} 계정 관리</h1><span class="sp flex1"></span>
        ${stu ? '<button class="btn" id="ubulk">일괄 등록</button>' : ''}<button class="btn pri" id="uadd">${ACC_N[role]} 등록</button></div>
      <div class="toolbar fbar"><input class="in q" id="uq" placeholder="아이디 또는 성명" value="${esc(ac.q)}">
        ${filtersOf(role).map(([k, n, opts]) => `<label class="fi"><span>${n}</span><select class="in" data-fk="${k}"><option value="">전체</option>${opts.map(([v, t]) => `<option value="${v}" ${ac.f[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}
        ${acFiltered() ? '<button class="btn sm" id="freset">초기화</button>' : ''}<span class="sp flex1"></span><span class="tcount">${acFiltered() ? '조건에 맞는' : '전체'} <b id="ucount">${list.length}명</b></span></div>
      ${ac.sel.size ? `<div class="bulk"><b>${ac.sel.size}명 선택</b><span class="sp flex1"></span>
        ${stu && CLASSES.length ? '<button class="btn sm" id="bcls">반 지정</button>' : ''}<button class="btn sm" id="bpw">비밀번호 초기화</button><button class="btn sm" id="boff">비활성화</button><button class="btn sm" id="bon">활성화</button><button class="btn sm" id="bdel">삭제</button><button class="btn sm" id="bclr">선택 해제</button></div>` : ''}
      <div class="wtbl"><table class="t"><thead><tr>${head}</tr></thead><tbody>
        ${rows.map(u => `<tr class="rowlink ${ac.sel.has(u.id) ? 'sel' : ''}${u.active ? '' : ' off'}" data-urow="${esc(u.id)}" title="눌러서 정보 수정"><td class="ck"><input type="checkbox" data-uck="${esc(u.id)}" ${ac.sel.has(u.id) ? 'checked' : ''}></td><td>${esc(u.sn || '—')}</td><td>${esc(u.name)}${u.id === ME_ID ? ' <span class="muted">(나)</span>' : ''}</td><td>${stu ? (u.className ? esc(u.className) : '<span class="muted">—</span>') : ((u.classes || []).map(x => esc(x.name)).join(', ') || '<span class="muted">—</span>')}</td>${inst ? `<td class="center">${u.admin ? '<span class="pill ok">관리자</span>' : '—'}</td>` : ''}<td class="center">${u.active ? '' : '<span class="pill gray">비활성</span>'}${u.lockedUntil ? `<span class="pill bad" title="비밀번호를 5번 틀려 ${fmtYMDHM(u.lockedUntil).slice(11)}까지 잠김">잠김</span>` : ''}${u.pwRequestAt ? `<span class="pill warn" title="${fmtYMDHM(u.pwRequestAt)} 태블릿에서 비밀번호 찾기 요청 (⋯ › 비밀번호 초기화에서 처리)">비밀번호 찾기</span>` : ''}</td><td class="dt">${fmtYMDHM(u.createdAt)}</td><td class="dt">${fmtYMDHM(u.updatedAt)}</td><td class="right uacts">${acts(u)}</td></tr>`).join('') || `<tr><td colspan="${cols}" class="center muted" style="padding:28px">${acFiltered() ? '조건에 맞는 계정이 없습니다.' : `등록된 ${ACC_N[role]}이 없습니다.`}</td></tr>`}
      </tbody></table></div>
      ${pagerHtml(ac.page, pages)}</div>`;
    },
    bind() {
      const sel = () => USERS.filter(u => ac.sel.has(u.id)), ids = L => L.map(u => u.id);
      const q = $('#uq'); const qApply = () => { if (q.value === ac.q) return; const p = q.selectionStart; ac.q = q.value; ac.page = 0; ac.sel.clear(); rerender(); const n = $('#uq'); n.focus(); n.setSelectionRange(p, p); };
      /* 한글 입력 중 (조합 중) 에는 다시 그리지 않음 — 다시 그리면 조합이 끊겨 'ㄱㅣㅁ'처럼 됨 */
      q.oninput = e => { if (!e.isComposing) qApply(); }; q.addEventListener('compositionend', qApply);
      $$('[data-pg]').forEach(b => b.onclick = () => { ac.page = +b.dataset.pg; rerender(); });
      $$('[data-fk]').forEach(b => b.onchange = () => { ac.f[b.dataset.fk] = b.value; ac.page = 0; ac.sel.clear(); rerender(); });
      if ($('#freset')) $('#freset').onclick = () => { ac.q = ''; ac.f = {}; ac.page = 0; ac.sel.clear(); rerender(); };
      $$('[data-sort]').forEach(th => th.onclick = () => { const k = th.dataset.sort; if (ac.sort === k) ac.dir = -ac.dir; else { ac.sort = k; ac.dir = k === 'createdAt' || k === 'updatedAt' ? -1 : 1; } ac.page = 0; rerender(); });
      $$('[data-uck]').forEach(c => c.onchange = () => { c.checked ? ac.sel.add(c.dataset.uck) : ac.sel.delete(c.dataset.uck); rerender(); });
      if ($('#uall')) $('#uall').onchange = e => { acList().slice(ac.page * AC_PER, ac.page * AC_PER + AC_PER).forEach(u => e.target.checked ? ac.sel.add(u.id) : ac.sel.delete(u.id)); rerender(); };
      const PW_MSG = () => `해당 계정의 비밀번호를 초기화합니다.<br>태블릿 앱에서 다음에 로그인할 때 새 비밀번호를 정해야 합니다.<span class="tpw-lbl">초기화 비밀번호</span>${pwBox()}`;
      if ($('#bclr')) {
        $('#bclr').onclick = () => { ac.sel.clear(); rerender(); };
        if ($('#bcls')) $('#bcls').onclick = () => openAssign(ids(sel()));
        $('#bpw').onclick = () => confirmBox('비밀번호 초기화', PW_MSG(), async () => { const r = await act('reset', ids(sel())); if (r) toast(`${r.done}명의 비밀번호를 초기화했습니다`); }, '초기화');
        $('#boff').onclick = () => confirmBox('비활성화', `선택한 ${ac.sel.size}명을 비활성화합니다. 바로 로그아웃되고 로그인할 수 없습니다.${stu ? ' 작성 중인 답안은 남습니다.' : ''}${ac.sel.has(ME_ID) ? '<br><b style="color:var(--bad)">본인 계정이 포함돼 있습니다. 비활성화하면 바로 로그아웃됩니다.</b>' : ''}`, async () => {
          const r = await act('deactivate', ids(sel().filter(u => u.active))); if (r) toast(`${r.done}명 비활성화${r.skipped ? ` · ${r.skipped}명 제외(마지막 관리자)` : ''}`); }, '비활성화');
        $('#bon').onclick = async () => { const L = sel().filter(u => !u.active); if (!L.length) { ac.sel.clear(); rerender(); toast('0명 활성화'); return; } const r = await act('activate', ids(L)); if (r) toast(`${r.done}명 활성화`); };
        $('#bdel').onclick = () => { const L = sel(), ok = L.filter(u => !u.delLock), no = L.length - ok.length;
          if (!ok.length) return toast('선택한 계정은 모두 삭제할 수 없습니다(수행 기록 · 담당 과제 · 마지막 관리자)');
          confirmBox('삭제', `${ok.length}명을 삭제합니다. 삭제하면 되돌릴 수 없습니다.${no ? `<br>삭제할 수 없는 ${no}명(수행 기록 · 담당 과제 · 마지막 관리자)은 제외합니다.` : ''}${ok.some(u => u.id === ME_ID) ? '<br><b style="color:var(--bad)">본인 계정이 포함돼 있습니다. 삭제하면 바로 로그아웃됩니다.</b>' : ''}`, async () => { const r = await act('delete', ids(ok)); if (r) toast(`${r.done}명을 삭제했습니다${r.skipped ? ` · ${r.skipped}명 제외` : ''}`); }, '삭제'); };
      }
      const byId = id => USERS.find(x => x.id === id);
      /* 줄 누르기 = 정보 수정 (체크 칸 · ⋯ 은 제 일만) */
      $$('[data-urow]').forEach(tr => tr.onclick = e => { if (e.target.closest('.ck, .uacts, input, button')) return; openUser(tr.dataset.urow, role); });
      const doReset = u => confirmBox('비밀번호 초기화', PW_MSG(), async () => { if (await act('reset', [u.id])) toast('비밀번호를 초기화했습니다'); }, '초기화');
      const doActive = async u => {
        if (!u.active) { if (await act('activate', [u.id])) toast('활성화했습니다'); return; }
        if (u.actLock) return toast(u.actLock); const self = u.id === ME_ID;
        confirmBox('비활성화', `${esc(u.name)}(${esc(u.sn)})을(를) 비활성화합니다. 바로 로그아웃되고 로그인할 수 없습니다.${u.role === 'student' ? ' 작성 중인 답안은 남습니다.' : ''}${u.admin ? '<br>관리자 콘솔에도 로그인할 수 없게 됩니다.' : ''}${self ? '<br><b style="color:var(--bad)">본인 계정입니다. 비활성화하면 바로 로그아웃됩니다.</b>' : ''}`, async () => { const r = await act('deactivate', [u.id]); if (r) toast(r.done ? '비활성화했습니다' : '비활성화할 수 없습니다(마지막 관리자)'); }, '비활성화');
      };
      const doDelete = u => { if (u.delLock) return toast(u.delLock); const self = u.id === ME_ID;
        confirmBox('삭제', `${esc(u.name)}(${esc(u.sn)})을(를) 삭제합니다. 삭제하면 되돌릴 수 없고, 같은 아이디로 다시 등록할 수 있습니다.${self ? '<br><b style="color:var(--bad)">본인 계정입니다. 삭제하면 바로 로그아웃됩니다.</b>' : ''}`, async () => { const r = await act('delete', [u.id]); if (r) toast(r.done ? '삭제했습니다' : '삭제할 수 없습니다(수행 기록 · 담당 과제 · 마지막 관리자)'); }, '삭제'); };
      $$('[data-umore]').forEach(b => b.onclick = e => { e.stopPropagation(); const u = byId(b.dataset.umore); const al = u.active ? u.actLock : '';
        rowMenu(b, [
          ['정보 수정', () => openUser(u.id, role)],
          ...(u.lockedUntil ? [['잠금 해제', async () => { if (await act('unlock', [u.id])) toast('잠금을 풀었습니다'); }]] : []),
          ...(u.pwRequestAt ? [['찾기 요청 닫기 (초기화 안 함)', async () => { if (await act('closeRequest', [u.id])) toast('요청을 닫았습니다'); }]] : []),
          ['비밀번호 초기화', () => doReset(u)],
          [u.active ? '비활성화' : '활성화', () => doActive(u), al, u.active ? 'bad' : ''],
          ['삭제', () => doDelete(u), u.delLock, 'bad']
        ]); });
      $('#uadd').onclick = () => openUser(null, role);
      if ($('#ubulk')) $('#ubulk').onclick = openBulk;
    }
  };
}
function closeRowMenu() { const m = $('.rmenu'); if (m) m.remove(); }
function rowMenu(anchor, items) {
  closeRowMenu();
  const m = document.createElement('div'); m.className = 'rmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map(([n, , lock, cls], i) => `<button role="menuitem" data-ri="${i}" class="${cls || ''}" ${lock ? 'disabled' : ''}>${n}</button>${lock ? `<small>${esc(lock)}</small>` : ''}`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(), h = m.offsetHeight, w = m.offsetWidth;
  m.style.left = Math.max(8, r.right - w) + 'px';
  m.style.top = (r.bottom + 4 + h > innerHeight ? r.top - 4 - h : r.bottom + 4) + 'px';
  m.onclick = e => { const b = e.target.closest('[data-ri]'); if (!b || b.disabled) return; closeRowMenu(); items[+b.dataset.ri][1](); };
}
document.addEventListener('click', e => { if (!e.target.closest('.rmenu')) closeRowMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeRowMenu(); });
addEventListener('scroll', closeRowMenu, true);
addEventListener('hashchange', closeRowMenu);
addEventListener('hashchange', () => { LQ = ''; LPG = 0; }); // 과제 표 검색 · 쪽은 화면마다 처음부터
/* ===== 반 관리 (사용자 2026-11-19 「어드민에서 반 이름을 설정하게 · 학생들 반을 넣어주고 · 반 담당 교관을 넣으면」 · 「교관이 무조건 한명이다..는 아니지?」)
   반 = 이름 (현장 편성을 관리자가 정함) · 학생 수 · 담당 교관 (여러 명) — 줄을 누르면 수정 창 · 학생 반은 학생 계정 관리에서 (일괄 「반 지정」 · 수정 창) ===== */
let INSTS = [];
PAGES.classes = {
  async load() { const [cl, d] = await Promise.all([api('GET', '/classes'), api('GET', '/users?role=instructor')]); CLASSES = cl.map(x => ({ ...x, id: String(x.id) })); INSTS = d.users; },
  html() {
    const rows = CLASSES.map(x => `<tr class="rowlink" data-crow="${esc(x.id)}" title="눌러서 수정"><td><b>${esc(x.name)}</b></td><td class="center">${x.students}명</td><td>${x.instructors.map(i => esc(i.name) + (i.active ? '' : ' <span class="pill gray">비활성</span>')).join(', ') || '<span class="pill warn">담당 교관 없음</span>'}</td><td class="dt">${fmtYMDHM(Date.parse(x.updatedAt || x.createdAt))}</td><td class="right uacts"><button class="lk more" data-cmore="${esc(x.id)}" aria-label="${esc(x.name)} 더보기">⋯</button></td></tr>`).join('');
    return `<div class="page"><div class="ptitle"><h1>반 관리</h1><span class="sp flex1"></span><button class="btn pri" id="cadd">반 만들기</button></div>
      <p class="muted" style="margin:0 0 12px">반 이름과 담당 교관을 정합니다. 반 하나에 교관 여러 명, 교관 한 명이 여러 반을 맡을 수 있습니다. 학생의 반은 <a href="#/a/students">학생 계정 관리</a>에서 넣습니다.</p>
      <div class="wtbl"><table class="t"><thead><tr><th style="width:200px">반 이름</th><th class="center" style="width:90px">학생</th><th>담당 교관</th><th style="width:140px">수정일시</th><th></th></tr></thead><tbody>
      ${rows || '<tr><td colspan="5" class="center muted" style="padding:28px">만든 반이 없습니다. 「반 만들기」로 시작하세요.</td></tr>'}
      </tbody></table></div></div>`;
  },
  bind() {
    $('#cadd').onclick = () => openClass(null);
    $$('[data-crow]').forEach(tr => tr.onclick = e => { if (e.target.closest('.uacts')) return; openClass(tr.dataset.crow); });
    $$('[data-cmore]').forEach(b => b.onclick = e => {
      e.stopPropagation(); const x = CLASSES.find(y => y.id === b.dataset.cmore);
      const del = () => confirmBox('반 삭제', `「${esc(x.name)}」 반을 삭제합니다. 이 반 학생 ${x.students}명은 「반 없음」이 되고, 과제 대상에서 이 반이 빠집니다. 과제 · 답안은 그대로입니다.`,
        async () => { try { await api('DELETE', '/classes/' + x.id); await reload(); toast('삭제했습니다'); } catch (e2) { fail(e2); } }, '삭제');
      rowMenu(b, [['수정', () => openClass(x.id)], ['삭제', del, '', 'bad']]);
    });
  }
};
function openClass(id) {
  const x = id ? CLASSES.find(y => y.id === id) : { name: '', instructors: [] };
  const on = new Set(x.instructors.map(i => String(i.id)));
  const list = INSTS.map(u => `<label class="${u.active ? '' : 'muted'}"><input type="checkbox" data-dci="${esc(u.id)}" ${on.has(String(u.id)) ? 'checked' : ''}> ${esc(u.name)} <small>${esc(u.sn)}${u.active ? '' : ' · 비활성'}</small></label>`).join('');
  modal(id ? '반 수정' : '반 만들기', `<div class="fm">
    <label class="f"><span>반 이름<i class="rqm">*</i></span><input class="in" id="dc_nm" value="${esc(x.name)}" maxlength="30" placeholder="예: 고군반 1반"></label>
    <div class="f"><span>담당 교관 <small class="muted">여러 명 가능</small></span><div class="clsck">${list || '<span class="muted">교관 계정이 없습니다</span>'}</div></div>
    <div id="dc_err" class="ferr"></div></div>`,
    `<button class="btn" data-x>취소</button><button class="btn pri" id="dc_ok">${id ? '저장' : '만들기'}</button>`);
  $('#dc_ok').onclick = async () => {
    const body = { name: $('#dc_nm').value.trim(), instructors: $$('[data-dci]').filter(c => c.checked).map(c => c.dataset.dci) };
    try { await api(id ? 'PUT' : 'POST', id ? '/classes/' + id : '/classes', body); closeModal(); await reload(); toast(id ? '저장했습니다' : '반을 만들었습니다'); }
    catch (e) { if (e.status !== 401) $('#dc_err').textContent = e.message; }
  };
  $('#dc_nm').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) $('#dc_ok').click(); });
  $('#dc_nm').focus();
}
/* 학생 일괄 「반 지정」 */
function openAssign(ids) {
  modal('반 지정', `<div class="fm"><p style="margin:0">선택한 학생 ${ids.length}명의 반을 바꿉니다.</p>
    <label class="f"><span>반</span><select class="in" id="da_cls"><option value="">반 없음</option>${CLASSES.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label></div>`,
    '<button class="btn" data-x>취소</button><button class="btn pri" id="da_ok">지정</button>');
  $('#da_ok').onclick = async () => { try { const r = await api('POST', '/classes/assign', { ids, classId: $('#da_cls').value || null }); closeModal(); ac.sel.clear(); await reload(); toast(`${r.done}명의 반을 바꿨습니다`); } catch (e) { fail(e); } };
}

PAGES.students = acctPage('student');
PAGES.instructors = acctPage('instructor');
/* 페이지 번호: 페이지가 많으면 1 … (현재 ±2) … 마지막 */
function pagerHtml(cur, pages) {
  if (pages <= 1) return '';
  const nums = [...new Set([0, pages - 1, ...[-2, -1, 0, 1, 2].map(d => cur + d)])].filter(i => i >= 0 && i < pages).sort((a, b) => a - b);
  const b = (i, t, dis, cls = '') => `<button class="btn xs ${cls}" data-pg="${i}" ${dis ? 'disabled' : ''}>${t}</button>`;
  let out = '', prev = -1;
  nums.forEach(i => { if (i - prev > 1) out += '<span class="gap">…</span>'; out += b(i, i + 1, false, i === cur ? 'on' : ''); prev = i; });
  return `<div class="pager">${b(0, '«', !cur)}${b(cur - 1, '‹', !cur)}${out}${b(cur + 1, '›', cur >= pages - 1)}${b(pages - 1, '»', cur >= pages - 1)}</div>`;
}

/* ===== ADM-03 등록 · 수정 창 — 검사 순서 (아이디 형식 → 아이디 중복 → 성명 빈칸 → 성명 길이) 는 서버가 같은 문구로 ===== */
function openUser(id, role) {
  const u = id ? USERS.find(x => x.id === id) : { name: '', sn: '', admin: false };
  const rq = '<i class="rqm">*</i>', inst = role === 'instructor';
  const admLock = inst && id && u.admin && u.actLock ? '마지막 남은 관리자의 권한은 해제할 수 없습니다.' : '';
  modal(`${ACC_N[role]} ${id ? '정보 수정' : '등록'}`, `<div class="fm">
    <label class="f"><span>아이디${rq}</span><input class="in" id="du_sn" value="${esc(u.sn || '')}" placeholder="${SN_PH}"></label>
    <label class="f"><span>성명${rq}</span><input class="in" id="du_nm" value="${esc(u.name)}" maxlength="${NAME_MAX}"></label>
    ${!inst && CLASSES.length ? `<label class="f"><span>반</span><select class="in" id="du_cls"><option value="">반 없음</option>${CLASSES.map(x => `<option value="${esc(x.id)}" ${u.classId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    ${inst && CLASSES.length ? `<div class="f"><span>담당 반 <small class="muted">여러 반 가능</small></span><div class="clsck">${CLASSES.map(x => `<label><input type="checkbox" data-dcls="${esc(x.id)}" ${(u.classes || []).some(y => y.id === x.id) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('')}</div></div>` : ''}
    ${inst ? `<label class="ckrow"><input type="checkbox" id="du_adm" ${u.admin ? 'checked' : ''} ${admLock ? 'disabled' : ''}><span><b>관리자 권한</b><small>같은 아이디 · 비밀번호로 웹 관리자 콘솔에 접근할 수 있습니다.${admLock ? ' ' + admLock : ''}</small></span></label>` : ''}
    <div id="du_err" class="ferr"></div></div>`,
    `<button class="btn" data-x>취소</button><button class="btn pri" id="du_ok">${id ? '저장' : '등록'}</button>`);
  snMask($('#du_sn'));
  const err = m => { $('#du_err').textContent = m; };
  let busy = false;
  $('#du_ok').onclick = async () => {
    if (busy) return;
    const sn = fmtSn($('#du_sn').value), name = $('#du_nm').value.trim(), body = { sn, name };
    if (inst) body.admin = admLock ? !!u.admin : $('#du_adm').checked;
    const selfOff = id && id === ME_ID && inst && u.admin && !body.admin;
    const save = async () => {
      busy = true; err('');
      try {
        /* 반 · 담당 반은 계정 저장 뒤 따로 (admin/classes.js) */
        const cls = $('#du_cls') ? $('#du_cls').value : undefined, icls = $$('[data-dcls]').filter(x => x.checked).map(x => x.dataset.dcls);
        const saveCls = async (uid) => { if (cls !== undefined && cls !== (u.classId || '')) await api('POST', '/classes/assign', { ids: [uid], classId: cls || null }); if (inst && CLASSES.length) await api('PUT', `/instructors/${uid}/classes`, { classes: icls }); };
        if (!id) { const r = await api('POST', '/users', { ...body, role }); if (r.initPw) INIT_PW = r.initPw; await saveCls(r.user.id); closeModal(); await reload(); showTempPw(`${ACC_N[role]} 등록`, [r.user]); return; }
        const r = await api('PUT', '/users/' + id, body); await saveCls(id); closeModal();
        if (r.loggedOut) { signOut(); setTimeout(() => toast('관리자 권한을 해제해 로그아웃되었습니다'), 50); return; }
        await reload(); toast('저장했습니다');
      } catch (e) { if (e.status !== 401) { if ($('#du_err')) err(e.message); else toast(e.message); } }
      finally { busy = false; }
    };
    /* 본인의 관리자 권한을 해제하고 저장하면 바로 로그아웃 (ADM-03) */
    if (selfOff) confirmBox('관리자 권한 해제', '본인의 관리자 권한을 해제합니다. 저장하면 바로 로그아웃되고 관리자 콘솔에 다시 들어올 수 없습니다.', save, '해제하고 저장');
    else save();
  };
  $$('#modal .fm input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) $('#du_ok').click(); }));
  (id ? $('#du_nm') : $('#du_sn')).focus();
}

/* ===== ADM-04 학생 일괄 등록 창: 양식 내려받기 → 파일 선택 → 줄마다 검증 → 정상 줄만 등록 (서버가 등록 순간 중복을 다시 검사) ===== */
const STU_TPL = [['아이디', '성명']]; /* 양식은 머리글만 (예시 줄 없음) */
function bulkCheck(rows, taken) {
  const seen = {}, out = [];
  rows.forEach((row, i) => {
    const [sn0 = '', name = ''] = row.map(x => String(x || '').trim());
    if (!sn0 && !name) return;
    if (i === 0 && !/\d/.test(sn0)) return; /* 머리글 */
    const sn = fmtSn(sn0), k = normSn(sn);
    const why = !snOk(sn) ? '아이디 형식 오류' : !name || name.length > NAME_MAX ? '성명 오류' : taken.has(k) || seen[k] ? '아이디 중복' : '';
    if (!why) seen[k] = i + 1;
    out.push({ line: i + 1, sn, name, why });
  });
  return out;
}
function openBulk() {
  let checked = [];
  const m = modal('학생 일괄 등록', `<div class="bk-wrap"><div class="bk-left"><div class="bk-steps">
      <div class="bk-step"><div class="hd"><b>양식 작성</b></div><small>양식을 내려받아 학생 정보를 입력합니다.</small>
        <ul class="bk-rl"><li>아이디·성명 필수</li><li>아이디: 영문 소문자 · 숫자 4~20자 (예: stu01)</li><li>성명: 20자 이내</li><li>한 번에 최대 ${BULK_MAX}명</li></ul>
        <button class="btn sm" id="utpl">양식 내려받기</button></div>
      <div class="bk-step"><div class="hd"><b>파일 선택</b></div><small>작성한 파일을 선택하면 등록 전에 검증합니다.</small><label class="btn sm">파일 선택<input type="file" id="ucsv" accept=".xlsx" hidden></label></div>
    </div>
    </div><div class="bk-rwrap"><div id="bkres" class="bk-right"><div class="bk-empty">파일을 선택하면<br>줄마다 검증 결과를 여기에 보여 줍니다.</div></div></div></div>`, '<button class="btn" data-x>취소</button><button class="btn pri" id="bkok" disabled>등록</button>');
  m.querySelector('.mbox').style.maxWidth = '1080px';
  $('#utpl').onclick = () => downloadBlob(xlsxBlob(STU_TPL, '학생 명단', [16, 14]), '학생_일괄등록_양식.xlsx');
  const reset = msg => { checked = []; $('#bkok').disabled = true; $('#bkok').textContent = '등록'; $('#bkres').innerHTML = `<div class="bk-empty bad">${msg}</div>`; };
  $('#ucsv').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return reset('엑셀(.xlsx) 파일만 올릴 수 있습니다.');
    let rows, taken;
    try { const buf = await f.arrayBuffer(); rows = await readXlsxRows(buf); }
    catch (err) { return reset('파일을 읽을 수 없습니다. 양식(.xlsx)을 사용하세요.'); }
    try { taken = new Set(await api('GET', '/serials')); } catch (err) { fail(err); return; }
    if (!$('#bkres')) return;
    checked = bulkCheck(rows, taken);
    if (checked.length > BULK_MAX) return reset(`한 번에 ${BULK_MAX}줄까지 등록할 수 있습니다. 파일을 나눠서 올리세요.`);
    const ok = checked.filter(r => !r.why).length, bad = checked.length - ok;
    let only = bad > 0;
    const draw = () => {
      const show = only ? checked.filter(r => r.why) : checked;
      $('#bkres').innerHTML = `<div class="bk-file">${esc(f.name)}</div>
        <div class="bk-stats"><div class="bk-stat"><small>전체</small><b>${checked.length}</b></div><div class="bk-stat ok"><small>등록 가능</small><b>${ok}</b></div><div class="bk-stat${bad ? ' bad' : ''}"><small>오류</small><b>${bad}</b></div></div>
        <div class="row" style="margin:0 0 8px"><span class="bk-sum">${esc(f.name)} · 전체 ${checked.length}줄 · 등록 가능 ${ok} · 오류 ${bad}</span><b class="bk-h">검증 결과</b><span class="sp flex1"></span>${bad ? `<div class="seg tabseg"><button class="${only ? 'on' : ''}" data-bkf="bad">오류만</button><button class="${only ? '' : 'on'}" data-bkf="all">전체</button></div>` : ''}</div>
        <div class="bktbl"><table class="t"><thead><tr><th style="width:44px">줄</th><th>아이디</th><th>성명</th><th>결과</th></tr></thead><tbody>${show.map(r => `<tr><td>${r.line}</td><td>${esc(r.sn || '—')}</td><td>${esc(r.name || '—')}</td><td><span class="bk-res ${r.why ? 'bad' : 'ok'}">${esc(r.why || '정상')}</span></td></tr>`).join('') || '<tr><td colspan="4" class="center muted">입력된 줄이 없습니다</td></tr>'}</tbody></table></div>
        ${bad ? '<p class="fhint" style="margin:8px 0 0">오류 줄은 등록하지 않습니다. 파일을 고쳐 다시 선택하거나, 정상 줄만 등록하세요.</p>' : ''}`;
      $$('[data-bkf]').forEach(x => x.onclick = () => { only = x.dataset.bkf === 'bad'; draw(); });
    };
    draw();
    $('#bkok').disabled = !ok; $('#bkok').textContent = ok ? `정상 ${ok}명 등록` : '등록';
  };
  $('#bkok').onclick = async () => {
    const b = $('#bkok'); if (b.disabled) return; b.disabled = true;
    try {
      const r = await api('POST', '/users/bulk', { rows: checked.filter(x => !x.why).map(({ line, sn, name }) => ({ line, sn, name })) });
      if (r.initPw) INIT_PW = r.initPw;
      closeModal(); await reload();
      showTempPw(`일괄 등록 결과: ${r.made.length}명 등록`, r.made, r.late.length ? `<div class="tiny" style="color:var(--bad);margin:0 0 10px;line-height:1.6">${r.late.map(esc).join('<br>')}</div>` : '');
    } catch (e) { fail(e); if ($('#bkok')) $('#bkok').disabled = false; }
  };
}

/* ===== 비밀번호 변경 (창) — 검증 순서 (현재 → 규칙 → 현재와 같음 → 확인 일치) 는 서버 · 태블릿 계정과 같은 비밀번호 ===== */
const ICO_EYE = "<svg viewBox='0 0 24 24' width='22' height='22' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z'/><circle cx='12' cy='12' r='3'/></svg>", ICO_EYE_OFF = "<svg viewBox='0 0 24 24' width='22' height='22' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M3 3l18 18'/><path d='M10.6 10.6a3 3 0 0 0 4.2 4.2'/><path d='M9.9 5.2A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1'/><path d='M6.3 6.3A17 17 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.6-1'/></svg>";
const pwInput = (id, acmp, extra = '') => `<span class="pwwrap"><input class="in" id="${id}" type="password" autocomplete="${acmp}" ${extra}><button type="button" class="pwv" data-pwv="${id}" aria-label="비밀번호 보기">${ICO_EYE}</button></span>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-pwv]'); if (!b) return; const p = $('#' + b.dataset.pwv); if (!p) return; const show = p.type === 'password'; p.type = show ? 'text' : 'password'; b.innerHTML = show ? ICO_EYE_OFF : ICO_EYE; b.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기'); });
function pwForm() {
  const rq = '<i class="rqm">*</i>';
  return `<div class="fm"><label class="f"><span>현재 비밀번호${rq}</span>${pwInput('pw0', 'current-password')}</label>
    <label class="f"><span>새 비밀번호${rq}</span>${pwInput('pw1', 'new-password', `placeholder="${PW_RULE}" maxlength="${PW_MAX}"`)}</label>
    <label class="f"><span>새 비밀번호 확인${rq}</span>${pwInput('pw2', 'new-password', `maxlength="${PW_MAX}"`)}</label>
    <div id="pwerr" class="ferr"></div></div>`;
}
function bindPwForm(done) {
  let busy = false;
  return async () => {
    if (busy) return;
    const e = (m, id) => { $('#pwerr').textContent = m; const f = $(id); if (f) f.focus(); };
    const p0 = $('#pw0').value, p1 = $('#pw1').value, p2 = $('#pw2').value;
    if (!p0) return e('현재 비밀번호가 맞지 않습니다.', '#pw0');
    if (pwRuleErr(p1)) return e(PW_ERR, '#pw1');
    busy = true;
    try { await api('POST', '/password', { current: p0, next: p1, confirm: p2 }); done(); }
    catch (x) { if (x.status === 401) return; if ($('#pwerr')) e(x.message, '#' + (x.field || 'pw1')); else toast(x.message); }
    finally { busy = false; }
  };
}
function openPwChange() {
  modal('비밀번호 변경', pwForm(), '<button class="btn" data-x>취소</button><button class="btn pri" id="pwok">저장</button>');
  const ok = bindPwForm(() => { closeModal(); toast('비밀번호를 바꿨습니다'); });
  $('#pwok').onclick = ok; $('#pw2').onkeydown = e => { if (e.key === 'Enter') ok(); }; ($('#pw0') || $('#pw1')).focus();
}

/* ===== ADM-06 데이터 관리 — 기준은 제목 아래 한 줄 요약, 「자세히」 로 전체 (학습 데이터 기준 문구는 서버 LEARN_RULES 가 정본) ===== */
const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
let critOpen = false;
const critLine = (summary, rules) => `<div class="crit"><b>기준</b><span>${summary}</span><button class="lk" id="critx">${critOpen ? '접기' : '자세히'}</button></div>
  ${critOpen ? `<ul class="critl">${rules.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
const bindCrit = () => { const b = $('#critx'); if (b) b.onclick = () => { critOpen = !critOpen; rerender(); }; };
let DATA = { rules: [], tasks: [], answers: 0, backup: { keep: 14, list: [] } };
/* 내보내기 조건 (필터 줄) — 표의 건수와 내보내는 파일이 같은 조건. 표에서 과제를 고르면 그 과제만 내보낸다 */
let LF = {}, LSEL = new Set();
const lfQs = extra => { const o = { ...LF, ...extra }; const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString(); return q ? '?' + q : ''; };
const TASK_ST = { draft: '작성 중', scheduled: '공개 예정', open: '진행 중', closed: '마감', released: '결과 공개' };
/* 과제 표: 20줄씩 · 번호/제목 검색 · 최신 과제 위 (사용자 2026-11-11 「리스트가 왜 끝도 없냐」 — 과제 124개가 한 장에 다 나왔다).
   건수 · 내보내기는 검색 · 쪽과 상관없이 필터 조건 전체 (고른 과제가 있으면 그것만) */
const LPER = 20; let LPG = 0, LQ = '';
const lrows = T => { const q = LQ.trim().toLowerCase(); return q ? T.filter(t => `${t.task} ${t.title}`.toLowerCase().includes(q)) : T; }; // 순서는 서버가 (최신 과제 먼저)
const lpage = T => { const R = lrows(T), pages = Math.max(1, Math.ceil(R.length / LPER)); LPG = Math.min(LPG, pages - 1); return { R, pages, rows: R.slice(LPG * LPER, LPG * LPER + LPER) }; };
const lsearch = () => `<input class="in q" id="lq" placeholder="과제 번호 또는 제목" value="${esc(LQ)}">`;
const lcount = (R, T) => `<span class="sp flex1"></span><span class="tcount">${LQ.trim() ? '검색 결과' : '과제'} <b>${R.length}개</b>${LSEL.size ? ` · ${LSEL.size}개 고름` : ''}</span>`;
const bindLPage = () => {
  $$('[data-pg]').forEach(b => b.onclick = () => { LPG = +b.dataset.pg; rerender(); });
  const q = $('#lq'); if (!q) return;
  const apply = () => { if (q.value === LQ) return; const p = q.selectionStart; LQ = q.value; LPG = 0; rerender(); const n = $('#lq'); n.focus(); n.setSelectionRange(p, p); };
  q.oninput = e => { if (!e.isComposing) apply(); }; q.addEventListener('compositionend', apply);
};
const sel = (attr, k, opts, cur) =>`<select class="in" ${attr}="${k}">${opts.map(([v, t]) => `<option value="${v}" ${(cur || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
PAGES.learn = {
  async load() { DATA = await api('GET', '/data' + lfQs()); },
  html() {
    const T = DATA.tasks, pick = T.filter(t => LSEL.has(t.task)), n = (pick.length ? pick : T).reduce((a, t) => a + (t.rows ?? t.withAi), 0);
    const { R, pages, rows } = lpage(T), allOn = R.length && R.every(t => LSEL.has(t.task)), any = Object.values(LF).some(Boolean);
    return `<div class="page"><div class="ptitle"><h1>채점 학습 데이터</h1><span class="sp flex1"></span><button class="btn" id="fbx" ${DATA.feedback ? '' : 'disabled'} title="답안 평가에서 교관이 AI 항목 판정에 동의하지 않은 기록 (누적 · 학생 비공개)">AI 판정 이견 내보내기${DATA.feedback ? ` (${DATA.feedback}건)` : ''}</button><button class="btn" id="qx" ${DATA.questions ? '' : 'disabled'} title="학생 질문과 교관 답변 (학생은 답안 번호, 교관은 익명 번호)">질문 · 답변 내보내기${DATA.questions ? ` (${DATA.questions}건)` : ''}</button><button class="btn pri" id="lx" ${n ? '' : 'disabled'}>${pick.length ? `고른 과제 ${pick.length}개 내보내기` : '내보내기'}${n ? ` (${n}건)` : ''}</button></div>
    ${critLine('채점이 확정된 학생 답안: 입력(답안 글) · 교관 평가 전부 · AI 판정 · 과제별 문제지와 모범답안 (개인정보 제외)', DATA.rules)}
    <div class="toolbar fbar">${lsearch()}
      <label class="fi"><span>유형</span>${sel('data-lf', 'op', [['', '전체'], ['atk', '공격'], ['def', '방어']], LF.op)}</label>
      <label class="fi"><span>과제</span>${sel('data-lf', 'released', [['', '전체'], ['1', '결과 공개된 과제']], LF.released)}</label>
      <label class="fi"><span>데이터</span>${sel('data-lf', 'real', [['', '전체'], ['1', '실제 데이터만 (시연용 제외)']], LF.real)}</label>
      <label class="fi"><span>AI 판정</span>${sel('data-lf', 'agree', [['', '전체'], ['diff', '교관 등급과 다른 영역 있음'], ['same', '교관 등급과 모두 같음']], LF.agree)}</label>
      <label class="fi"><span>채점일</span><input type="date" class="in" data-lf="from" value="${esc(LF.from || '')}"><em>~</em><input type="date" class="in" data-lf="to" value="${esc(LF.to || '')}"></label>
      ${any || LQ ? '<button class="btn sm" id="lfreset">초기화</button>' : ''}${lcount(R, T)}
    </div>
    <div class="wtbl"><table class="t"><thead><tr><th class="ck"><input type="checkbox" id="lall" ${allOn ? 'checked' : ''} ${R.length ? '' : 'disabled'}></th><th>과제</th><th class="center" style="width:100px">상태</th><th class="center" style="width:110px">채점 확정</th><th class="center" style="width:110px">학습 대상</th><th class="center" style="width:110px" title="비교한 평가 영역 중 AI 등급과 교관 확정 등급이 같은 비율">등급 일치</th></tr></thead>
      <tbody>${rows.map(t => `<tr class="${LSEL.has(t.task) ? 'sel' : ''}"><td class="ck"><input type="checkbox" data-lt="${esc(t.task)}" ${LSEL.has(t.task) ? 'checked' : ''}></td><td><b>${esc(t.task)}</b> ${esc(t.title)} <span class="muted">· ${t.op === 'def' ? '방어' : '공격'}</span></td><td class="center"><span class="muted">${TASK_ST[t.status] || t.status}</span></td><td class="center">${t.final}</td><td class="center">${(t.rows ?? t.withAi) || '<span class="muted">0</span>'}${t.withAi ? ` <span class="muted">(AI ${t.withAi})</span>` : ''}</td><td class="center">${pct(t.agree, t.compared)}</td></tr>`).join('') || `<tr><td colspan="6" class="center muted" style="padding:28px">${any || LQ ? '조건에 맞는 과제가 없습니다.' : '제출된 답안이 없습니다.'}</td></tr>`}</tbody></table></div>${pagerHtml(LPG, pages)}
    ${T.length && !n ? '<p class="fhint" style="margin:10px 2px 0">조건에 맞는 학습 대상이 없습니다. 답안 채점을 확정하면 표시됩니다.</p>' : ''}</div>`;
  },
  bind() {
    bindCrit();
    bindLPage();
    $$('[data-lf]').forEach(el => el.onchange = () => { LF[el.dataset.lf] = el.value; LSEL.clear(); LPG = 0; reload(); });
    if ($('#lfreset')) $('#lfreset').onclick = () => { LF = {}; LQ = ''; LPG = 0; LSEL.clear(); reload(); };
    $$('[data-lt]').forEach(c => c.onchange = () => { c.checked ? LSEL.add(c.dataset.lt) : LSEL.delete(c.dataset.lt); rerender(); });
    if ($('#lall')) $('#lall').onchange = e => { lrows(DATA.tasks).forEach(t => e.target.checked ? LSEL.add(t.task) : LSEL.delete(t.task)); rerender(); };
    $('#fbx').onclick = async () => {
      try { const d = await api('GET', '/data/ai-feedback'); exportJSON(d, `MDMP_AI판정이견_${new Date().toISOString().slice(0, 10)}`); toast(`${d.count}건을 내보냈습니다`); } catch (e) { fail(e); }
    };
    $('#qx').onclick = async () => {
      try { const d = await api('GET', '/data/questions'); exportJSON(d, `MDMP_질문답변_${new Date().toISOString().slice(0, 10)}`); toast(`${d.count}건을 내보냈습니다`); } catch (e) { fail(e); }
    };
    $('#lx').onclick = async () => {
      try {
        const d = await api('GET', '/data/learn' + lfQs({ tasks: [...LSEL].join(',') }));
        exportJSON(d, `MDMP_채점학습데이터_${new Date().toISOString().slice(0, 10)}`); toast(`${d.count}건을 내보냈습니다`);
      } catch (e) { fail(e); }
    };
  }
};
// 도식 레이어 (GeoJSON) — 채점 학습 데이터와 같은 틀: 기준 한 줄 · 필터 · 과제별 표 (고르면 그 과제만) · 내보내기 (사용자 2026-11-11 「도식은 어떻게 해결할래」)
let LDATA = { rules: [], tasks: [] };
PAGES.layers = {
  async load() { LDATA = await api('GET', '/data/layers' + lfQs()); },
  html() {
    const T = LDATA.tasks, pick = T.filter(t => LSEL.has(t.task)), n = (pick.length ? pick : T).reduce((a, t) => a + t.drawn, 0);
    const { R, pages, rows } = lpage(T), allOn = R.length && R.every(t => LSEL.has(t.task)), any = Object.values(LF).some(Boolean);
    return `<div class="page"><div class="ptitle"><h1>도식 레이어</h1><span class="sp flex1"></span><button class="btn pri" id="lx" ${n ? '' : 'disabled'}>${pick.length ? `고른 과제 ${pick.length}개 내보내기` : '내보내기'}${n ? ` (${n}건)` : ''}</button></div>
    ${critLine('채점이 확정된 답안의 승인 방책 도/서식, 경위도 GeoJSON (개인정보 제외)', LDATA.rules)}
    <div class="toolbar fbar">${lsearch()}
      <label class="fi"><span>유형</span>${sel('data-lf', 'op', [['', '전체'], ['atk', '공격'], ['def', '방어']], LF.op)}</label>
      <label class="fi"><span>과제</span>${sel('data-lf', 'released', [['', '전체'], ['1', '결과 공개된 과제']], LF.released)}</label>
      <label class="fi"><span>채점일</span><input type="date" class="in" data-lf="from" value="${esc(LF.from || '')}"><em>~</em><input type="date" class="in" data-lf="to" value="${esc(LF.to || '')}"></label>
      ${any || LQ ? '<button class="btn sm" id="lfreset">초기화</button>' : ''}${lcount(R, T)}
    </div>
    <div class="wtbl"><table class="t"><thead><tr><th class="ck"><input type="checkbox" id="lall" ${allOn ? 'checked' : ''} ${R.length ? '' : 'disabled'}></th><th>과제</th><th class="center" style="width:100px">상태</th><th class="center" style="width:110px">채점 확정</th><th class="center" style="width:120px">도식 있는 답안</th><th class="center" style="width:110px">도형 수</th></tr></thead>
      <tbody>${rows.map(t => `<tr class="${LSEL.has(t.task) ? 'sel' : ''}"><td class="ck"><input type="checkbox" data-lt="${esc(t.task)}" ${LSEL.has(t.task) ? 'checked' : ''}></td><td><b>${esc(t.task)}</b> ${esc(t.title)} <span class="muted">· ${t.op === 'def' ? '방어' : '공격'}</span></td><td class="center"><span class="muted">${TASK_ST[t.status] || t.status}</span></td><td class="center">${t.final}</td><td class="center">${t.drawn || '<span class="muted">0</span>'}</td><td class="center">${t.features}</td></tr>`).join('') || `<tr><td colspan="6" class="center muted" style="padding:28px">${any || LQ ? '조건에 맞는 과제가 없습니다.' : '제출된 답안이 없습니다.'}</td></tr>`}</tbody></table></div>${pagerHtml(LPG, pages)}</div>`;
  },
  bind() {
    bindCrit();
    bindLPage();
    $$('[data-lf]').forEach(el => el.onchange = () => { LF[el.dataset.lf] = el.value; LSEL.clear(); LPG = 0; reload(); });
    if ($('#lfreset')) $('#lfreset').onclick = () => { LF = {}; LQ = ''; LPG = 0; LSEL.clear(); reload(); };
    $$('[data-lt]').forEach(c => c.onchange = () => { c.checked ? LSEL.add(c.dataset.lt) : LSEL.delete(c.dataset.lt); rerender(); });
    if ($('#lall')) $('#lall').onchange = e => { lrows(LDATA.tasks).forEach(t => e.target.checked ? LSEL.add(t.task) : LSEL.delete(t.task)); rerender(); };
    $('#lx').onclick = async () => {
      try {
        const d = await api('GET', '/data/layers/export' + lfQs({ tasks: [...LSEL].join(',') }));
        downloadBlob(new Blob([JSON.stringify(d)], { type: 'application/geo+json' }), `MDMP_도식레이어_${new Date().toISOString().slice(0, 10)}.json`); toast(`${d.count}건을 내보냈습니다`);
      } catch (e) { fail(e); }
    };
  }
};
/* ===== 접속 기록 (로그인 정책 2026-11-11) — 성공 · 실패 · 잠김 · 로그아웃 · 자동 로그아웃 ===== */
let LOGS = { rows: [], total: 0, page: 0, pages: 1, policy: {} }, LGF = { page: 0 };
const RES_N = { ok: ['로그인', 'ok'], fail: ['실패', 'gray'], locked: ['잠김', 'bad'], logout: ['로그아웃', ''], expired: ['자동 로그아웃', ''], pwreset: ['비밀번호 초기화', 'gray'] };
PAGES.logins = {
  async load() { const q = new URLSearchParams(Object.entries(LGF).filter(([, v]) => v !== '' && v != null)).toString(); LOGS = await api('GET', '/logins' + (q ? '?' + q : '')); },
  html() {
    const P = LOGS.policy || {}, any = ['q', 'result', 'surface', 'role', 'from', 'to'].some(k => LGF[k]);
    const rules = [
      `비밀번호를 ${P.lockMax}회 틀리면 ${P.lockMin}분간 잠깁니다. 태블릿과 관리자 웹에 같은 기준을 적용합니다.`,
      '잠긴 계정은 계정 관리의 「⋯ › 잠금 해제」 또는 비밀번호 초기화로 즉시 해제할 수 있습니다.',
      `관리자 웹은 ${P.webIdle}분간 사용하지 않거나 로그인 후 ${Math.round(P.webMax / 60)}시간이 지나면 로그아웃됩니다. 한 계정은 한 기기에서만 로그인됩니다.`,
      `교관 태블릿은 ${Math.round(P.instIdle / 60)}시간 동안 사용하지 않으면 로그아웃됩니다.`,
      `학생 태블릿은 오프라인 작성을 고려해 미사용 시간으로는 로그아웃하지 않으며, 로그인 후 ${Math.round(P.stuMax / 1440)}일이 지나면 로그아웃됩니다. 전송하지 못한 답안은 단말에 남습니다.`,
      '비밀번호를 변경하면 다른 기기는 로그아웃됩니다. 관리자가 비밀번호를 초기화하거나 계정을 비활성화하면 해당 계정의 모든 기기가 로그아웃됩니다.',
      `접속 기록은 ${P.logKeep}일간 보관합니다.`
    ];
    const f = (k, n, opts) => `<label class="fi"><span>${n}</span><select class="in" data-gf="${k}">${opts.map(([v, t]) => `<option value="${v}" ${(LGF[k] || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    return `<div class="page"><div class="ptitle"><h1>접속 기록</h1></div>
    ${critLine(`${P.lockMax}회 실패 시 ${P.lockMin}분 잠금, 자동 로그아웃은 관리자 웹 ${P.webIdle}분 미사용 시 연장 확인 · 로그인 ${Math.round(P.webMax / 60)}시간 뒤, 교관 ${Math.round(P.instIdle / 60)}시간, 학생 ${Math.round(P.stuMax / 1440)}일`, rules)}
    <div class="toolbar fbar"><input class="in q" id="gq" placeholder="아이디 또는 성명" value="${esc(LGF.q || '')}">
      ${f('result', '결과', [['', '전체'], ['ok', '로그인'], ['fail', '실패'], ['locked', '잠김'], ['logout', '로그아웃'], ['expired', '자동 로그아웃'], ['pwreset', '비밀번호 초기화']])}
      ${f('surface', '접속', [['', '전체'], ['app', '태블릿'], ['web', '관리자 웹']])}
      ${f('role', '구분', [['', '전체'], ['student', '학생'], ['instructor', '교관']])}
      <label class="fi"><span>기간</span><input type="date" class="in" data-gf="from" value="${esc(LGF.from || '')}"><em>~</em><input type="date" class="in" data-gf="to" value="${esc(LGF.to || '')}"></label>
      ${any ? '<button class="btn sm" id="gfreset">초기화</button>' : ''}<span class="sp flex1"></span><span class="tcount">${any ? '조건에 맞는' : '전체'} <b>${LOGS.total}건</b></span></div>
    <div class="wtbl"><table class="t"><thead><tr><th style="width:150px">일시</th><th style="width:120px">아이디</th><th style="width:100px">성명</th><th class="center" style="width:70px">구분</th><th class="center" style="width:90px">접속</th><th class="center" style="width:110px">결과</th><th>내용</th><th style="width:130px">단말 · 주소</th></tr></thead><tbody>
      ${LOGS.rows.map(r => { const [rn, rc] = RES_N[r.result] || [r.result, '']; return `<tr><td class="dt">${fmtYMDHM(Date.parse(r.at))}</td><td>${esc(r.serial || '—')}</td><td>${esc(r.name || '—')}</td><td class="center">${r.role === 'student' ? '학생' : r.role === 'instructor' ? '교관' : '—'}</td><td class="center">${r.surface === 'web' ? '관리자 웹' : '태블릿'}</td><td class="center">${rc ? `<span class="pill ${rc}">${rn}</span>` : rn}</td><td class="muted">${esc(r.reason || '')}</td><td class="muted">${esc(r.device)}${r.ip ? ' · ' + esc(r.ip) : ''}</td></tr>`; }).join('') || `<tr><td colspan="8" class="center muted" style="padding:28px">${any ? '조건에 맞는 기록이 없습니다.' : '기록이 없습니다.'}</td></tr>`}
      </tbody></table></div>${pagerHtml(LOGS.page, LOGS.pages)}</div>`;
  },
  bind() {
    bindCrit();
    $$('[data-pg]').forEach(b => b.onclick = () => { LGF.page = +b.dataset.pg; reload(); });
    $$('[data-gf]').forEach(el => el.onchange = () => { LGF[el.dataset.gf] = el.value; LGF.page = 0; reload(); });
    if ($('#gfreset')) $('#gfreset').onclick = () => { LGF = { page: 0 }; reload(); };
    const q = $('#gq'); let tm;
    q.oninput = e => { if (e.isComposing) return; clearTimeout(tm); tm = setTimeout(() => { LGF.q = q.value; LGF.page = 0; reload().then(() => { const n = $('#gq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 350); };
    q.addEventListener('compositionend', () => q.oninput({}));
  }
};
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
PAGES.backup = {
  async load() { DATA.backup = await api('GET', '/data/backups'); },
  html() {
    const B = DATA.backup;
    const rules = [
      '서버가 켜져 있으면 하루 한 번 자동으로 백업합니다(서버 시각 기준).',
      `최근 ${B.keep}개만 보관하며 오래된 파일부터 삭제합니다. 「지금 백업」으로 만든 파일도 개수에 포함됩니다.`,
      '백업 파일에는 계정, 과제, 답안, 채점 정보가 모두 들어 있습니다. 외부로 반출할 때는 보안 규정을 따르십시오.',
      '복원은 서버 관리자가 수행합니다. 서버를 끄고 data 폴더의 mdmp.sqlite를 백업 파일로 교체한 뒤 다시 켭니다.'
    ];
    return `<div class="page"><div class="ptitle"><h1>전체 백업</h1><span class="sp flex1"></span><button class="btn pri" id="bknow">지금 백업</button></div>
    ${critLine(`매일 자동 백업, 최근 ${B.keep}개 보관, 복원은 서버 관리자가 수행`, rules)}
    <div class="wtbl"><table class="t"><thead><tr><th>만든 시각</th><th class="center" style="width:80px">종류</th><th class="right" style="width:90px">크기</th><th style="width:110px"></th></tr></thead><tbody>
      ${B.list.map(b => `<tr><td>${fmtYMDHM(Date.parse(b.at))}</td><td class="center">${/-\d{6}\.sqlite$/.test(b.name) ? '수동' : '자동'}</td><td class="right">${fmtSize(b.size)}</td><td class="right"><button class="lk" data-bk="${esc(b.name)}">내려받기</button></td></tr>`).join('') || '<tr><td colspan="4" class="center muted" style="padding:28px">백업 파일이 없습니다.</td></tr>'}
      </tbody></table></div></div>`;
  },
  bind() {
    bindCrit();
    $('#bknow').onclick = async () => { const b = $('#bknow'); b.disabled = true; b.textContent = '백업 중…'; try { DATA.backup = await api('POST', '/data/backups'); rerender(); toast('백업했습니다'); } catch (e) { fail(e); const x = $('#bknow'); if (x) { x.disabled = false; x.textContent = '지금 백업'; } } };
    $$('[data-bk]').forEach(b => b.onclick = async () => {
      try {
        const r = await fetch('/api/admin/data/backups/' + encodeURIComponent(b.dataset.bk), { headers: { authorization: 'Bearer ' + TOKEN } });
        if (r.status === 401) { signOut(); return; }
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `내려받지 못했습니다 (${r.status})`);
        downloadBlob(await r.blob(), 'MDMP_백업_' + b.dataset.bk.replace(/^mdmp-|\.sqlite$/g, '') + '.sqlite');
      } catch (e) { toast(e instanceof TypeError ? '서버에 연결할 수 없습니다. 네트워크를 확인하세요.' : e.message); } // 영문 「Failed to fetch」 대신 (Q-04)
    });
  }
};

/* ===== 엑셀 (.xlsx) 읽기 · 쓰기 — 프로토타입 그대로 (외부 라이브러리 없이: xlsx = zip + XML) ===== */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cent = []; let off = 0;
  files.forEach(f => {
    const nm = enc.encode(f.name), d = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, d);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cent.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + d.length;
  });
  const csz = cent.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cent, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function unzip(buf) {
  const u = new Uint8Array(buf), v = new DataView(buf), dec = new TextDecoder(), out = new Map();
  let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip 형식이 아님');
  let p = v.getUint32(e + 16, true);
  for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) {
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(u.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    const ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u.subarray(ds, ds + csize);
    if (method === 0) out.set(name, raw);
    else if (method === 8) out.set(name, new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  }
  return out;
}
async function readXlsxRows(buf) {
  const z = await unzip(buf), dec = new TextDecoder();
  const xml = n => z.get(n) ? new DOMParser().parseFromString(dec.decode(z.get(n)), 'application/xml') : null;
  const tx = el => [...el.getElementsByTagName('t')].filter(t => t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join(''); /* 윗주(rPh) 제외 */
  const ss = xml('xl/sharedStrings.xml'), strs = ss ? [...ss.getElementsByTagName('si')].map(tx) : [];
  let sheet = 'xl/worksheets/sheet1.xml';
  const wb = xml('xl/workbook.xml'), rels = xml('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const s1 = wb.getElementsByTagName('sheet')[0], rid = s1 && s1.getAttribute('r:id');
    const r = rid && [...rels.getElementsByTagName('Relationship')].find(x => x.getAttribute('Id') === rid);
    if (r) { const t = r.getAttribute('Target'); sheet = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
  }
  const ws = xml(sheet); if (!ws) throw new Error('시트를 찾을 수 없음');
  const colOf = ref => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  return [...ws.getElementsByTagName('row')].map(r => {
    const a = [];
    [...r.getElementsByTagName('c')].forEach((c, i) => {
      const t = c.getAttribute('t'), ref = c.getAttribute('r'), vEl = c.getElementsByTagName('v')[0];
      const val = t === 's' ? strs[+(vEl ? vEl.textContent : -1)] : t === 'inlineStr' ? tx(c) : vEl ? vEl.textContent : '';
      a[ref ? colOf(ref) : i] = String(val ?? '');
    });
    return Array.from(a, x => x || '');
  });
}
function xlsxBlob(rows, sheetName, widths) {
  const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const L = i => String.fromCharCode(65 + i), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org';
  const sheet = `${H}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${i === 0 ? ' style="1"' : ''}/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => `<c r="${L(j)}${i + 1}" t="inlineStr" s="${i === 0 ? 2 : j === 0 ? 1 : 0}"><is><t>${X(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  return zipStore([
    { name: '[Content_Types].xml', data: `${H}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `${H}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${H}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${X(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${H}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
    { name: 'xl/styles.xml', data: `${H}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
  ]);
}

render();
