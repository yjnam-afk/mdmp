// 화면이 부르는 API 가 서버에 실제로 있는가 (점검 2026-11-20 Q-34 — 관리자 콘솔의 아이디 · 비밀번호 찾기가 없는 주소
//   /api/admin/find/* 를 불러 「없는 API입니다」 였다). 태블릿 앱 (web/src 의 api.get · post …) 과 관리자 콘솔 (admin/admin.js 의 api('…'))
//   코드에서 글자 그대로 쓴 주소를 모두 뽑아, 임시 서버에 같은 방식으로 보내고 「없는 API입니다」 (라우트 없음) 가 아닌지만 본다.
//   주소 안의 ${…} 은 없는 번호 (999999) — 진짜 자료를 건드리지 않고 「과제를 찾을 수 없습니다」 같은 다른 답이 오면 라우트는 있는 것.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(here, '..', '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-routes-'));
const PORT = 18900 + Math.floor(Math.random() * 400);
const ROOT = `http://127.0.0.1:${PORT}`;
const MISSING = '없는 API입니다';
let proc;

before(async () => {
  proc = spawn(process.execPath, [path.join(here, '..', 'src', 'index.js')], { env: { ...process.env, PORT: String(PORT), MDMP_DATA_DIR: DIR, MDMP_INST_PORT: String(PORT + 2000) }, stdio: 'pipe' });
  for (let i = 0; i < 60; i++) { try { await fetch(ROOT + '/api/me'); return; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error('server did not start');
});
after(() => { proc.kill(); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch { /* locked on windows */ } });

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'gen' ? [] : walk(path.join(d, e.name))) : /\.(jsx?|tsx?)$/.test(e.name) ? [path.join(d, e.name)] : []));
// `…${x}…` → 없는 번호 · 앞이 변수인 주소 (`${base}/x`) 는 셀 수 없으니 뺀다
const fill = (u) => (u.startsWith('${') ? null : u.replace(/\$\{[^}]*\}/g, '999999'));
const uniq = (L) => [...new Map(L.filter((x) => x.url).map((x) => [x.method + ' ' + x.url, x])).values()];

function webCalls() {
  const M = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', delete: 'DELETE', upload: 'POST' };
  const out = [];
  for (const f of walk(path.join(APP, 'web', 'src'))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bapi\.(get|post|put|patch|delete|upload)\((`[^`]*`|'[^']*')/g)) out.push({ method: M[m[1]], url: fill(m[2].slice(1, -1)), from: path.relative(APP, f) });
  }
  return uniq(out);
}
function adminCalls() {
  const s = fs.readFileSync(path.join(APP, 'server', 'admin', 'admin.js'), 'utf8');
  // '/users/' + id 처럼 이어 붙인 주소는 뒤에 없는 번호를 붙인다
  return uniq([...s.matchAll(/\bapi\('(GET|POST|PUT|PATCH|DELETE)',\s*(`[^`]*`|'[^']*')(\s*\+)?/g)].map((m) => {
    const lit = m[2].slice(1, -1), u = fill(lit + (m[3] && lit.endsWith('/') ? '999999' : '')); // '/data' + qs 같은 붙임은 그대로
    return { method: m[1], url: u && (u.startsWith('/api/') ? u : '/api/admin' + u), from: 'server/admin/admin.js' };
  }));
}
async function send(method, url, token) {
  const r = await fetch(ROOT + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: method === 'GET' || method === 'DELETE' ? undefined : '{}' });
  return { status: r.status, error: (await r.json().catch(() => ({}))).error };
}
const tabletLogin = async () => (await (await fetch(ROOT + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial: 'inst01', password: '1234' }) })).json()).token;
const adminLogin = async () => (await (await fetch(ROOT + '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial: 'inst01', password: '1234' }) })).json()).token;
// 로그아웃 · 비밀번호 바꾸기 같은 것이 토큰을 끊어도 다음 요청이 401 로 라우트를 가리지 않게 — 매번 새로 로그인
const DANGER = /logout|password|\/pw\b|backup|restore|reset/i;

test('태블릿 앱이 부르는 API 는 모두 서버에 있다', async () => {
  const calls = webCalls();
  assert.ok(calls.length > 50, `뽑은 주소가 너무 적다 (${calls.length}) — 정규식 확인`);
  const bad = [];
  let tok = await tabletLogin();
  for (const c of calls) {
    if (DANGER.test(c.url)) tok = await tabletLogin();
    const r = await send(c.method, '/api' + c.url, tok);
    if (r.status === 404 && r.error === MISSING) bad.push(`${c.method} ${c.url}  (${c.from})`);
  }
  assert.deepEqual(bad, [], '서버에 없는 API:\n' + bad.join('\n'));
});

test('관리자 콘솔이 부르는 API 는 모두 서버에 있다 (찾기는 /api/find)', async () => {
  const calls = adminCalls();
  assert.ok(calls.length > 15, `뽑은 주소가 너무 적다 (${calls.length})`);
  assert.ok(calls.some((c) => c.url === '/api/find/id') && calls.some((c) => c.url === '/api/find/password'), '찾기는 /api/find/* 를 불러야 한다');
  const bad = [];
  for (const c of calls) {
    const tok = await adminLogin(); // 관리자 라우터는 로그인을 먼저 본다 — 끊긴 토큰의 401 이 없는 라우트를 가리지 않게 매번
    const r = await send(c.method, c.url, tok);
    if (r.status === 404 && r.error === MISSING) bad.push(`${c.method} ${c.url}`);
  }
  assert.deepEqual(bad, [], '서버에 없는 API:\n' + bad.join('\n'));
});
