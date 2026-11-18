// MDMP 자동 QA (app/qa/QA-checklist.md 「자동 점검」) — cd app/server && npm run qa
//   1) 서버 시험 (npm test)  2) 화면 오류 (가로 1280×800)  3) 세로 넘침 (800×1280)  4) 빈 화면 단추
//   서버가 켜져 있어야 한다 (학생 8787 · 교관 8788). 점검 계정 stu03 · inst01 (비밀번호 1234 — 예시 데이터)
//   데이터를 바꾸지 않는다: 브라우저의 GET 아닌 API 요청은 모두 막고, 이름이 동작 (삭제 · 제출 · 저장 …) 인 단추는 누르지 않는다
//   주의: 평가 결과를 열면 「새 결과」 표시가 꺼진다 — 끝나고 `node src/seed/seed.js --student` 로 되돌린다
//   옵션: --skip-test · --only=errors,portrait,empty · QA_S / QA_I (주소) · QA_CHROME (크롬 위치)
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { roundtrip } from './roundtrip.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = process.env.QA_S || 'http://127.0.0.1:8787', I = process.env.QA_I || 'http://127.0.0.1:8788';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`));
const ONLY = (arg('only=')?.slice(7) || 'errors,portrait,empty,roundtrip').split(',');
const CHROME = process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), test: null, errors: [], portrait: [], empty: [], roundtrip: [], blocked: [] };
const say = (s) => console.log(s);

// ── 1) 서버 시험
if (!arg('skip-test')) {
  say('▶ 서버 시험');
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test'], { cwd: path.join(here, '..', 'server'), encoding: 'utf8', shell: true });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = Number(out.match(/ℹ pass (\d+)/)?.[1] || 0), fail = Number(out.match(/ℹ fail (\d+)/)?.[1] || 0);
  report.test = { pass, fail, failed: [...out.matchAll(/^✖ (.+?) \(/gm)].map((m) => m[1]).filter((x) => x !== 'failing tests:') };
  say(`  통과 ${pass} · 실패 ${fail}${fail ? '\n  ' + report.test.failed.join('\n  ') : ''}`);
}

// ── 로그인 · 점검할 화면 목록 (지금 데이터의 과제 상태에서 만든다)
const login = async (base, serial, role) => (await (await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial, password: '1234', role }) })).json()).token;
const get = async (base, tok, p) => (await fetch(base + '/api' + p, { headers: { authorization: 'Bearer ' + tok } })).json();
const TS = await login(S, 'stu03', 'student'), TI = await login(I, 'inst01', 'instructor');
if (!TS || !TI) { say('로그인 실패 — 서버가 켜져 있고 예시 데이터 (npm run seed) 가 있는지 보세요'); process.exit(2); }
const sTasks = await get(S, TS, '/tasks'), iTasks = await get(I, TI, '/tasks');
const sPages = ['/', '/s/library'];
for (const t of sTasks) {
  const m = t.mine, sent = m?.status === 'submitted';
  sPages.push(`/s/${t.id}/QnA`);
  if (m) sPages.push(`/s/${t.id}/Main`); // 답안이 없는 진행 중 과제는 열지 않는다 (열면 답안이 시작된다)
  if (t.status === 'released' && sent) sPages.push(`/s/${t.id}/Result`);
  if (t.status === 'released' && t.learn) sPages.push(`/s/${t.id}/Learn`);
  if (t.status === 'scheduled' && t.preview) sPages.push(`/s/${t.id}/Preview`);
}
const iPages = ['/', '/i/questions', '/i/settings/rubrics', '/i/settings/students'];
for (const t of iTasks) {
  const done = t.counts?.done || 0;
  if (['draft', 'scheduled'].includes(t.status)) iPages.push(`/i/${t.id}/Author`);
  else { iPages.push(`/i/${t.id}/InstQueue`, `/i/${t.id}/Release`); if (done) iPages.push(`/i/${t.id}/InstLearn`); if (done && t.status !== 'open') iPages.push(`/i/${t.id}/Stats`); }
  if (t.status !== 'draft') iPages.push(`/i/${t.id}/QnA`);
}

// ── 브라우저
async function browser(base, tkey, tok) {
  const port = 9600 + Math.floor(Math.random() * 300);
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'qa-')), '--window-size=1280,800', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let t; for (let i = 0; i < 80 && !t; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); } catch { await sleep(250); } }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
  let id = 0; const wait = new Map(); let bucket = null;
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; wait.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); return; }
    if (d.method === 'Fetch.requestPaused') {
      const r = d.params.request;
      if (!['GET', 'OPTIONS', 'HEAD'].includes(r.method)) { report.blocked.push(`${r.method} ${r.url.replace(base, '')}`); send('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'BlockedByClient' }); }
      else send('Fetch.continueRequest', { requestId: d.params.requestId });
      return;
    }
    if (!bucket) return;
    if (d.method === 'Runtime.exceptionThrown') bucket.push('예외: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') { const s = d.params.args.map((a) => a.value ?? a.description ?? '').join(' '); if (!/BlockedByClient|ERR_BLOCKED|Failed to fetch/.test(s)) bucket.push('console.error: ' + s.slice(0, 160)); }
    if (d.method === 'Network.responseReceived' && d.params.response.status >= 400 && /\/api\//.test(d.params.response.url)) bucket.push(`HTTP ${d.params.response.status} ${d.params.response.url.replace(base, '')}`);
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] });
  const ev = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  // 화면이 다 그려질 때까지 (불러오는 중 글자가 사라지고 0.5초 조용) — 최대 5초
  const settle = async () => { await sleep(500); for (let i = 0; i < 18; i++) { const busy = await ev(`document.readyState !== 'complete' || /불러오는 중/.test(document.body.innerText)`); if (!busy) break; await sleep(250); } await sleep(400); };
  const go = async (p) => { await send('Page.navigate', { url: base + p }); await settle(); };
  await size(1280, 800);
  await send('Page.navigate', { url: base + '/' }); await sleep(800);
  await ev(`localStorage.setItem(${JSON.stringify(tkey)}, ${JSON.stringify(tok)}); true`);
  return { send, ev, go, size, settle, collect: (on) => { bucket = on ? [] : null; }, take: () => { const b = bucket || []; bucket = []; return [...new Set(b)]; }, close: () => proc.kill() };
}

const LOOK = `(() => {
  const body = document.body.innerText || '';
  const root = [...document.querySelectorAll('[role=dialog] main, main')].pop() || document.body;
  const text = (root.innerText || '').trim();
  const notes = [...root.querySelectorAll('[role=status], [role=alert]')].map((n) => (n.innerText || '').trim()).filter(Boolean);
  let rest = text; for (const n of notes) rest = rest.replace(n, '');
  rest = rest.replace(/불러오는 중…?/g, '').trim();
  return { url: location.pathname + location.search, nf: /페이지를 찾을 수 없습니다/.test(body), crash: /문제가 생겼|화면을 그리지 못했/.test(body),
    onlyNote: notes.some((n) => /없음|없습니다|공개 전|아직|않았|찾을 수 없|할 수 없/.test(n)) && rest.length < 40, note: notes.join(' / ').slice(0, 80), blank: text.length < 12 };
})()`;
const OVERFLOW = `(() => {
  const vw = innerWidth, wide = [], spill = [];
  const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { if (p.getBoundingClientRect().right <= vw + 1) return true; } } return false; };
  const name = (el) => el.tagName.toLowerCase() + ' 「' + (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 30) + '」';
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || s.position === 'fixed') continue;
    if (el.closest('svg, canvas, .maplibregl-map, .geo-root')) continue;
    if (r.right > vw + 2 && !clipped(el) && wide.length < 4) wide.push(name(el));
    if (el.children.length === 0 && (el.innerText || '').trim() && s.overflowX === 'visible' && s.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 3 && spill.length < 4) spill.push(name(el));
  }
  // 칸 밖으로 나간 요소 (부모 테두리 밖 — 화면 안이라 위 검사로는 안 걸렸다: 문제지 탭 줄이 카드 밖으로 6px, 2026-11-18)
  const out = [];
  for (const el of document.querySelectorAll('main *, header *, [role=dialog] *')) {
    if (out.length >= 4) break;
    const p = el.parentElement; if (!p) continue;
    const r = el.getBoundingClientRect(), q = p.getBoundingClientRect(); if (!r.width || !r.height || !q.width) continue;
    const s = getComputedStyle(el), ps = getComputedStyle(p);
    if (s.position === 'absolute' || s.position === 'fixed' || /(auto|scroll|hidden|clip)/.test(ps.overflowX) || el.closest('svg, canvas, .maplibregl-map, .geo-root')) continue;
    if (r.right > q.right + 2 || r.left < q.left - 2) out.push(name(el) + ' (칸 밖 ' + Math.round(Math.max(r.right - q.right, q.left - r.left)) + 'px)');
  }
  // 머리줄의 「닫기」: 첫 줄 오른쪽에 있어야 한다 · 「닫기」 글자 단추에 이름표가 없으면 머리줄 규칙이 일반 단추로 보고 둘째 줄로 보냈다 (미리보기, 2026-11-18)
  const head = [];
  for (const h of document.querySelectorAll('header')) {
    const close = [...h.querySelectorAll('button, a')].find((b) => /닫기/.test(b.innerText || '') || /^닫기/.test(b.getAttribute('aria-label') || ''));
    if (!close) continue;
    if (!/^닫기/.test(close.getAttribute('aria-label') || '')) head.push('「닫기」 이름표 없음');
    const t = h.querySelector('.ft'); if (t && close.getBoundingClientRect().top > t.getBoundingClientRect().bottom) head.push('「닫기」 가 머리줄 둘째 줄');
  }
  return { page: document.documentElement.scrollWidth > vw + 1, wide, spill: [...spill, ...out, ...head] };
})()`;
const SKIP = /삭제|지우기|제출|마감하기|결과 공개$|공개 취소|저장|보내기|로그아웃|작성 시작|채우기|요청|취소|되돌리기|닫기|AI|새 과제|복제|추가|비밀번호|이전|다음|접기|펼치기|^\+|크게|모두 보기|개만 보기|넷만|개 더|알림|질문 보내기|공개에 담기|고치기|^[‹›⋯…]$|연결|다시 시도|^\d+$|^[A-D][+-]?$|^F$/;
const BTN_LIST = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.disabled && !e.closest('[aria-hidden=true]'); };
  const name = (e) => (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  const seen = {}; return [...document.querySelectorAll('button, a[href], [role=button]')].filter(vis).map((e) => { const n = name(e); seen[n] = (seen[n] || 0) + 1; return { n, k: seen[n] - 1 }; }).filter((x) => x.n);
})()`;
const CLICK = (n, k) => `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.disabled && !e.closest('[aria-hidden=true]'); };
  const name = (e) => (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  const e = [...document.querySelectorAll('button, a[href], [role=button]')].filter(vis).filter((x) => name(x) === ${JSON.stringify(n)})[${k}]; if (!e) return false; e.click(); return true;
})()`;

async function role(label, base, tkey, tok, pages) {
  const b = await browser(base, tkey, tok);
  say(`▶ ${label} 화면 ${pages.length}개`);
  if (ONLY.includes('errors')) {
    for (const p of pages) {
      b.collect(true); await b.go(p); const a = await b.ev(LOOK); const errs = b.take(); b.collect(false);
      const why = [a?.nf && '404 화면', a?.crash && '오류 화면', a?.blank && '빈 화면', a?.onlyNote && `안내 문구만: ${a.note}`, ...errs].filter(Boolean);
      if (why.length) report.errors.push({ role: label, page: p, why });
    }
    say(`  화면 오류 ${report.errors.filter((x) => x.role === label).length}`);
  }
  if (ONLY.includes('portrait')) {
    await b.size(800, 1280);
    for (const p of pages) { await b.go(p); const o = await b.ev(OVERFLOW); if (o && (o.page || o.wide.length || o.spill.length)) report.portrait.push({ role: label, page: p, ...o }); }
    await b.size(1280, 800);
    say(`  세로 넘침 ${report.portrait.filter((x) => x.role === label).length}`);
  }
  if (ONLY.includes('empty')) {
    // 모든 화면의 단추를 하나씩 — 도착 화면이 안내 문구뿐이거나 404 · 빈 화면이면 기록. 답안 작성 화면 (편집기 단추가 수백 개) 은 머리줄 · 꼬리줄만
    let n = 0;
    for (const p of pages) {
      await b.go(p);
      const answer = /\/s\/\d+\/(Main|Mission|COA|Wargame|Decision|Approve|Order)$/.test(p);
      let items = (await b.ev(BTN_LIST)) || [];
      if (answer) items = items.slice(0, 12);
      for (const it of items) {
        if (SKIP.test(it.n)) continue;
        await b.go(p);
        if (!(await b.ev(CLICK(it.n, it.k)))) continue;
        n++; await b.settle();
        const r = await b.ev(LOOK);
        if (r && (r.nf || r.crash || r.blank || r.onlyNote)) report.empty.push({ role: label, from: p, button: it.n, to: r.url, why: r.nf ? '404 화면' : r.crash ? '오류 화면' : r.blank ? '빈 화면' : `안내 문구만: ${r.note}` });
      }
    }
    say(`  눌러 본 단추 ${n} · 빈 화면으로 가는 단추 ${report.empty.filter((x) => x.role === label).length}`);
  }
  b.close();
}

await Promise.all([role('학생', S, 'mdmp.token', TS, sPages), role('교관', I, 'mdmp.token.inst', TI, iPages)]);
// 저장 왕복 (점검 학생 stu28 — 쓰고 지운다)
if (ONLY.includes('roundtrip')) {
  say('▶ 저장 왕복');
  const r = await roundtrip();
  report.roundtrip = r.filter((x) => !x.ok);
  const ok = r.filter((x) => x.ok), skip = ok.filter((x) => x.skip);
  say(`  확인한 칸 ${ok.reduce((a, x) => a + x.of, 0)} · 걸린 것 ${report.roundtrip.length}${skip.length ? ' · 자동으로 못 본 것: ' + skip.map((x) => `${x.where} (${x.note})`).join(', ') : ''}`);
}
report.blocked = [...new Set(report.blocked)];
const outFile = path.join(here, 'report.json');
fs.writeFileSync(outFile, JSON.stringify(report, null, 1));
say('\n── 결과');
for (const e of report.errors) say(`[화면 오류] ${e.role} ${e.page}: ${e.why.join(' · ')}`);
for (const e of report.portrait) say(`[세로 넘침] ${e.role} ${e.page}: ${[e.page ? '가로 스크롤' : '', ...e.wide, ...e.spill].filter(Boolean).join(' · ')}`);
for (const e of report.roundtrip) say(`[저장 왕복] ${e.where}: ${e.why}`);
for (const e of report.empty) say(`[빈 화면 단추] ${e.role} ${e.from} 「${e.button}」 → ${e.to}: ${e.why}`);
const bad = (report.test?.fail || 0) + report.errors.length + report.portrait.length + report.empty.length + report.roundtrip.length;
say('※ 이 점검이 보지 않는 것: 저장된 값이 채점 · AI · 명령서에 쓰이는지 · 교범에 맞는지 · 화면이 보기 좋은지 · AI 실제 판정 (QA-checklist.md 「자동 점검이 못 보는 것」)');
say(bad ? `\n걸린 것 ${bad}건 — ${outFile}` : '\n걸린 것 없음');
process.exit(bad ? 1 : 0);
