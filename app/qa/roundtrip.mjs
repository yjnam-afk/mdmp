// 저장 왕복 점검 (QA-checklist 「자동 점검」 — 사용자 2026-11-18 「이런거는 니가 다 잡아내야지」):
//   쓰고 → 자동 저장 → 서버에 있나 → 다시 열면 그대로인가. 학생 1~7단계 글 칸 · 전투편성 · 도/서식 층마다 (적 방책 최위험 판 포함)
//   점검 전용 학생 (기본 stu28) 의 공격 · 방어 진행 중 과제에 쓰고, 끝나면 그 답안을 지운다 (예시 데이터를 건드리지 않는다)
//   node app/qa/roundtrip.mjs  (서버 켜 둠 · QA_S 주소 · QA_STU 계정)  → 결과를 돌려준다 (qa.mjs 가 부른다)
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = process.env.QA_S || 'http://127.0.0.1:8787';
const STU = process.env.QA_STU || 'stu28';
const CHROME = process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STEPS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order'];
const LAYERS = ['enemy', 'enemyW', 'friendly', 'intel', 'fire', 'obstacle', 'sustain', 'c2'];

export async function roundtrip() {
  const out = [];
  const tok = (await (await fetch(S + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial: STU, password: '1234', role: 'student' }) })).json()).token;
  if (!tok) return [{ where: '로그인', why: `${STU} 로그인 실패` }];
  const api = async (p) => (await fetch(S + '/api' + p, { headers: { authorization: 'Bearer ' + tok } })).json();
  const tasks = (await api('/tasks')).filter((t) => t.status === 'open' && t.mine?.status !== 'submitted');
  const pick = ['atk', 'def'].map((ty) => tasks.find((t) => t.type === ty)).filter(Boolean);
  if (!pick.length) return [{ where: '과제', why: `${STU} 에게 쓸 수 있는 진행 중 과제 없음` }];

  const port = 9700 + Math.floor(Math.random() * 200);
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'rt-')), '--window-size=1280,800', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let t; for (let i = 0; i < 80 && !t; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); } catch { await sleep(250); } }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
  let id = 0; const wait = new Map(); let errs = [];
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; wait.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); return; }
    if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || '').split('\n')[0]);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errs.push(d.params.args.map((a) => a.value ?? a.description ?? '').join(' ').split('\n')[0].slice(0, 200)); };
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__QA = {};' });
  const ev = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const go = async (p) => { await send('Page.navigate', { url: S + p }); await sleep(800); for (let i = 0; i < 20; i++) { if (!(await ev(`document.readyState !== 'complete' || /불러오는 중/.test(document.body.innerText)`))) break; await sleep(250); } await sleep(1200); };
  await send('Page.navigate', { url: S + '/' }); await sleep(800);
  await ev(`localStorage.setItem('mdmp.token', ${JSON.stringify(tok)}); true`);

  // 보이는 글 칸 (textarea · 글 input · 편집 가능한 칸) 에 표시 글자 쓰기 — 화면의 칸 순서대로 이름을 붙인다
  const FILL = (tag) => `(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && !e.disabled && !e.readOnly && getComputedStyle(e).visibility !== 'hidden'; };
    const els = [...document.querySelectorAll('main textarea, main input:not([type]), main input[type=text], main [contenteditable=true], .split-main textarea, .split-main input[type=text], .split-main input:not([type])')].filter(vis).filter((e) => !e.closest('[role=dialog]'));
    const done = [];
    els.slice(0, 40).forEach((e, i) => {
      const num = e.inputMode === 'numeric' || e.inputMode === 'decimal' || e.type === 'number';
      const v = num ? String((i % 8) + 2) : ${JSON.stringify(tag)} + i; // 숫자 칸 (순위 · 가중치 · 전투력비) 은 숫자
      if (e.isContentEditable) { e.focus(); document.execCommand('selectAll', false); document.execCommand('insertText', false, v); }
      else { const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new Event('blur', { bubbles: true })); }
      done.push({ v, i, num, name: (e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.closest('label')?.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 40) });
    });
    return done;
  })()`;
  // 다시 열었을 때 같은 순서의 칸 값 (숫자 칸은 서버 글에서 찾을 수 없어 이것으로 본다)
  const VALUES = `(() => { const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && !e.disabled && !e.readOnly && getComputedStyle(e).visibility !== 'hidden'; };
    return [...document.querySelectorAll('main textarea, main input:not([type]), main input[type=text], main [contenteditable=true], .split-main textarea, .split-main input[type=text], .split-main input:not([type])')].filter(vis).filter((e) => !e.closest('[role=dialog]')).slice(0, 40).map((e) => e.isContentEditable ? e.innerText : e.value); })()`;
  const SEEN = `(() => { const t = [...document.querySelectorAll('textarea, input')].map((e) => e.value).join('\\n') + '\\n' + document.body.innerText; return t; })()`;

  for (const task of pick) {
    const tid = task.id, ty = task.type === 'def' ? '방어' : '공격';
    // ── 1~7단계 글 칸
    for (const scr of STEPS) {
      errs = [];
      await go(`/s/${tid}/${scr}`);
      const tag = `QA${tid}${scr}x`;
      const filled = (await ev(FILL(tag))) || [];
      await sleep(3500); // 자동 저장
      const mine = await api(`/tasks/${tid}/mine`);
      const blob = JSON.stringify(mine);
      const lost = filled.filter((f) => !f.num && !blob.includes(f.v));
      await go(`/s/${tid}/${scr}`);
      const seen = (await ev(SEEN)) || '';
      const vals = (await ev(VALUES)) || [];
      const gone = filled.filter((f) => (f.num ? String(vals[f.i] ?? '').trim() !== f.v : blob.includes(f.v) && !seen.includes(f.v)));
      if (!filled.length) out.push({ where: `${ty} ${scr}`, why: '쓸 수 있는 글 칸을 못 찾음' });
      for (const f of lost) out.push({ where: `${ty} ${scr}`, why: `저장 안 됨: 「${f.name || '(이름 없는 칸)'}」` });
      for (const f of gone) out.push({ where: `${ty} ${scr}`, why: `저장은 됐는데 다시 열면 안 보임: 「${f.name || '(이름 없는 칸)'}」` });
      for (const e of [...new Set(errs)]) out.push({ where: `${ty} ${scr}`, why: `오류: ${e}` });
      out.push({ ok: true, where: `${ty} ${scr}`, n: filled.length - lost.length - gone.length, of: filled.length });
    }
    // ── 도/서식 층마다 부호 하나
    for (const L of LAYERS) {
      errs = [];
      const m0 = await api(`/tasks/${tid}/mine`); const sid = m0.id || m0.submission?.id;
      const ver = async () => { const o = await api(`/submissions/${sid}/overlays`); const r = o.filter((x) => x.layer === L).sort((a, b) => b.version - a.version || b.id - a.id)[0]; return r ? (r.shapes || []).length : 0; };
      const before = await ver();
      await go(`/s/${tid}/Overlay?layer=${L}${['enemy', 'enemyW', 'intel', 'c2'].includes(L) ? '' : '&coa=1'}&back=COA`);
      const drop = await ev(`(() => { const q = window.__QA.overlay; if (!q) return 'no hook'; const c = document.querySelector('.maplibregl-canvas'); if (!c) return 'no map'; const r = c.getBoundingClientRect();
        for (const p of q.pal) { if (q.handle.current?.drop?.(p, r.left + r.width / 2 + 20, r.top + r.height / 2 + 20) === 'ok') return 'ok:' + q.board; } return 'no point item'; })()`);
      await sleep(3500);
      const after = await ver();
      if (drop === 'no point item') { out.push({ ok: true, skip: true, where: `${ty} 도/서식 ${L}`, n: 0, of: 0, note: '점 부호가 없는 층 — 선 · 면은 손으로 확인' }); continue; }
      if (!String(drop).startsWith('ok')) out.push({ where: `${ty} 도/서식 ${L}`, why: `부호를 놓지 못함 (${drop})` });
      else if (!String(drop).endsWith(':' + L)) out.push({ where: `${ty} 도/서식 ${L}`, why: `다른 층에 그려짐 (${drop})` });
      else if (after <= before) out.push({ where: `${ty} 도/서식 ${L}`, why: `저장 안 됨 (도형 ${before} → ${after})` });
      else out.push({ ok: true, where: `${ty} 도/서식 ${L}`, n: 1, of: 1 });
      for (const e of [...new Set(errs)]) out.push({ where: `${ty} 도/서식 ${L}`, why: `오류: ${e}` });
    }
  }
  proc.kill();
  // 점검이 만든 답안 지우기 (점검 학생 · 고른 과제)
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(path.join(here, '..', 'server', 'data', 'mdmp.sqlite'));
    const uid = db.prepare('SELECT id FROM users WHERE serial = ?').get(STU)?.id;
    for (const task of pick) {
      const s = db.prepare('SELECT id FROM submissions WHERE task_id = ? AND student_id = ? AND is_key = 0').get(task.id, uid);
      if (!s) continue;
      for (const tb of ['overlays', 'orgs', 'grades', 'ai_jobs']) db.prepare(`DELETE FROM ${tb} WHERE submission_id = ?`).run(s.id);
      db.prepare('DELETE FROM submissions WHERE id = ?').run(s.id);
    }
  } catch (e) { out.push({ where: '정리', why: '점검 답안을 지우지 못함: ' + e.message }); }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = await roundtrip();
  for (const x of r.filter((x) => !x.ok)) console.log(`[저장 왕복] ${x.where}: ${x.why}`);
  const ok = r.filter((x) => x.ok);
  console.log(`확인한 칸 ${ok.reduce((a, x) => a + x.of, 0)} · 이상 없음 ${ok.reduce((a, x) => a + x.n, 0)} · 걸린 것 ${r.filter((x) => !x.ok).length}`);
  process.exit(r.some((x) => !x.ok) ? 1 : 0);
}
