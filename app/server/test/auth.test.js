// 로그인 정책 (src/accounts/policy.js) — 잠금 · 잠금 해제 · 세션 만료 · 비밀번호 변경 시 다른 기기 로그아웃 · 접속 기록 · 빠른 로그인 기본 꺼짐
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-auth-'));
const PORT = 18900 + Math.floor(Math.random() * 400);
const H = `http://127.0.0.1:${PORT}`;
let proc;

before(async () => {
  const env = { ...process.env, PORT: String(PORT), MDMP_INST_PORT: '0', MDMP_DATA_DIR: DIR, MDMP_AUTO_BACKUP: '0', MDMP_LLM_URL: '' };
  delete env.MDMP_DEMO_LOGIN;
  proc = spawn(process.execPath, [path.join(here, '..', 'src', 'index.js')], { env, stdio: 'pipe' });
  for (let i = 0; i < 60; i++) { try { await fetch(H + '/api/me'); return; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error('server did not start');
});
after(() => { proc.kill(); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch { /* locked on windows */ } });

async function call(method, url, token, body) {
  const r = await fetch(H + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const tabletLogin = (serial, password = '1234') => call('POST', '/api/login', null, { serial, password });
const adminToken = async () => (await call('POST', '/api/admin/login', null, { serial: 'inst01', password: '1234' })).body.token;
const sqlite = () => new DatabaseSync(path.join(DIR, 'mdmp.sqlite'));

test('빠른 로그인은 기본 꺼짐', async () => {
  assert.equal((await call('POST', '/api/login/demo', null, { serial: 'stu03' })).status, 403);
  assert.deepEqual((await call('GET', '/api/public')).body.accounts, []);
});

test('비밀번호 5번 틀리면 잠김 — 맞는 비밀번호도 막힘 · 관리자 잠금 해제', async () => {
  for (let i = 1; i <= 4; i++) assert.equal((await tabletLogin('stu05', 'wrong')).status, 401);
  const fifth = await tabletLogin('stu05', 'wrong');
  assert.equal(fifth.status, 423);
  assert.match(fifth.body.error, /10분 동안 잠겼습니다/);
  assert.equal((await tabletLogin('stu05')).status, 423);
  const adm = await adminToken();
  const list = (await call('GET', '/api/admin/users?role=student', adm)).body;
  const u = (list.users || list).find((x) => x.sn === 'stu05');
  assert.ok(u.lockedUntil);
  assert.equal((await call('POST', '/api/admin/users/action', adm, { action: 'unlock', ids: [Number(u.id)] })).body.done, 1);
  assert.equal((await tabletLogin('stu05')).status, 200);
  // 접속 기록에 실패 · 잠김 · 성공
  const log = (await call('GET', '/api/admin/logins?q=stu05', adm)).body;
  const kinds = new Set(log.rows.map((r) => r.result));
  for (const k of ['fail', 'locked', 'ok']) assert.ok(kinds.has(k), k);
});

test('비밀번호를 바꾸면 다른 기기 로그인은 끊기고 지금 기기는 남는다', async () => {
  const a = (await tabletLogin('stu06')).body.token, b = (await tabletLogin('stu06')).body.token;
  assert.equal((await call('POST', '/api/password', a, { current: '1234', next: 'abcd1234', confirm: 'abcd1234' })).status, 200);
  assert.equal((await call('GET', '/api/me', a)).status, 200);
  assert.equal((await call('GET', '/api/me', b)).status, 401);
});

test('세션 만료: 학생 14일 · 교관 12시간 쉬면 · 관리자 웹 15분 쉬면 (+ 팝업 1분 · 여유 1분)', async () => {
  const stu = (await tabletLogin('stu07')).body.token, inst = (await tabletLogin('inst02')).body.token, adm = await adminToken();
  const db = sqlite(), ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  db.prepare('UPDATE sessions SET created_at = ?, last_seen = ? WHERE token = ?').run(ago(15 * 1440), ago(1), stu);
  db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?').run(ago(13 * 60), inst);
  db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?').run(ago(18), adm);
  db.close();
  const s = await call('GET', '/api/me', stu);
  assert.equal(s.status, 401); assert.match(s.body.error, /14일/);
  const i = await call('GET', '/api/me', inst);
  assert.equal(i.status, 401); assert.match(i.body.error, /12시간/);
  const w = await call('GET', '/api/admin/me', adm);
  assert.equal(w.status, 401); assert.match(w.body.error, /15분/);
  // 연장 팝업이 떠 있는 동안 (15 ~ 16분) 은 서버가 끊지 않는다 — 화면이 「계속 사용」 을 받으면 이어 쓴다
  const adm2 = await adminToken();
  const db3 = sqlite(); db3.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?').run(ago(16), adm2); db3.close();
  const me2 = await call('GET', '/api/admin/me', adm2);
  assert.equal(me2.status, 200); assert.deepEqual([me2.body.idle.min, me2.body.idle.grace], [15, 1]);
  // 팝업에 답이 없어 화면이 끊으면 접속 기록에 「자동 로그아웃」
  assert.equal((await call('POST', '/api/admin/logout', adm2, { idle: true })).status, 200);
  const adm3 = await adminToken();
  const rows = (await call('GET', '/api/admin/logins?q=inst01', adm3)).body.rows;
  assert.ok(rows.some((r) => r.result === 'expired' && /15분 동안 사용하지 않음/.test(r.reason)));
  // 쓰는 중이면 그대로 (학생은 오래 쉬어도 14일 안이면)
  const stu2 = (await tabletLogin('stu08')).body.token;
  const db2 = sqlite(); db2.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?').run(ago(5 * 1440), stu2); db2.close();
  assert.equal((await call('GET', '/api/me', stu2)).status, 200);
});

test('비밀번호 찾기: 맞든 틀리든 같은 답 · 맞으면 교관 명단 · 관리자 목록에 요청 · 초기화하면 닫힘', async () => {
  const bad = await call('POST', '/api/find/password', null, { serial: 'stu10', name: '틀린이름' });
  const ok = await call('POST', '/api/find/password', null, { serial: 'stu10', name: '임준우' });
  assert.equal(bad.status, 200); assert.equal(ok.status, 200); assert.equal(bad.body.message, ok.body.message);
  const inst = (await tabletLogin('inst02')).body.token;
  assert.equal((await call('GET', '/api/students/requests', inst)).body.count, 1);
  const row = (await call('GET', '/api/students', inst)).body.find((u) => u.serial === 'stu10');
  assert.ok(row.pwRequestAt);
  const adm = await adminToken();
  const list = (await call('GET', '/api/admin/users?role=student', adm)).body;
  assert.ok((list.users || list).find((x) => x.sn === 'stu10').pwRequestAt);
  await call('PUT', `/api/students/${row.id}`, inst, { resetPassword: true });
  assert.equal((await call('GET', '/api/students/requests', inst)).body.count, 0);
});

test('아이디 찾기: 성명 + 구분 → 가운데를 가린 아이디 · 없으면 404', async () => {
  const r = await call('POST', '/api/find/id', null, { name: '김민준', role: 'student' });
  assert.equal(r.status, 200); assert.deepEqual(r.body.ids, ['st**1']);
  assert.equal((await call('POST', '/api/find/id', null, { name: '김민준', role: 'instructor' })).status, 404);
});

test('아이디는 대소문자 구분 없이 · 실제 군번 모양만 받던 예전 규칙 없음', async () => {
  assert.equal((await tabletLogin('STU11')).status, 200);
  const adm = await adminToken();
  const bad = await call('POST', '/api/admin/users', adm, { role: 'student', sn: '가나다', name: '테스트' });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /영문 소문자/);
  const ok = await call('POST', '/api/admin/users', adm, { role: 'student', sn: 'Obc.26-01', name: '테스트' });
  assert.equal(ok.status, 200); assert.equal(ok.body.user.sn, 'obc.26-01');
  assert.equal((await call('POST', '/api/admin/users', adm, { role: 'student', sn: 'OBC.26-01', name: '테스트2' })).status, 409);
});

test('비밀번호 찾기 횟수 제한: 같은 아이디 5번까지 · 다른 아이디는 같은 단말에서도 된다', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/find/password', null, { id: 'stu20', name: '아무개' })).status, 200);
  const sixth = await call('POST', '/api/find/password', null, { id: 'stu20', name: '아무개' });
  assert.equal(sixth.status, 429); assert.match(sixth.body.error, /이후에 다시 시도하세요/);
  assert.equal((await call('POST', '/api/find/password', null, { id: 'stu21', name: '아무개' })).status, 200);
});

test('관리자 비밀번호 초기화 · 비활성화는 그 계정의 모든 로그인을 끊는다', async () => {
  const adm = await adminToken();
  const t = (await tabletLogin('stu09')).body.token;
  const list = (await call('GET', '/api/admin/users?role=student', adm)).body;
  const u = (list.users || list).find((x) => x.sn === 'stu09');
  await call('POST', '/api/admin/users/action', adm, { action: 'reset', ids: [Number(u.id)] });
  assert.equal((await call('GET', '/api/me', t)).status, 401);
});
