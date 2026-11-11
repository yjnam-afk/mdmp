// API tests on a temporary DB (seeded demo data): login, answer saving and progress, 도/서식 · 전투편성 versions,
// submission lock, grading with the 치명적 오류 cap, rubric validation, 학습자료.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-test-'));
const PORT = 18500 + Math.floor(Math.random() * 400);
const B = `http://127.0.0.1:${PORT}/api`;
let proc;

before(async () => {
  proc = spawn(process.execPath, [path.join(here, '..', 'src', 'index.js')], { env: { ...process.env, PORT: String(PORT), MDMP_DATA_DIR: DIR }, stdio: 'pipe' });
  for (let i = 0; i < 60; i++) { try { await fetch(B + '/me'); return; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error('server did not start');
});
after(() => { proc.kill(); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch { /* locked on windows */ } });

async function call(method, url, token, body) {
  const r = await fetch(B + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
}
const login = async (serial) => (await call('POST', '/login', null, { serial, password: '1234' })).body.token;

test('login: wrong password refused, roles enforced', async () => {
  assert.equal((await call('POST', '/login', null, { serial: '00-00003', password: 'x' })).status, 401);
  const stu = await login('00-00003');
  assert.equal((await call('GET', '/me', stu)).body.role, 'student');
  assert.equal((await call('GET', '/tasks/1/queue', stu)).status, 403);
});

test('student answer: steps saved, progress counted, 도/서식 and 전투편성 versions, submit locks', async () => {
  const t = await login('00-00040');
  const m = (await call('GET', '/tasks/1/mine', t)).body;
  assert.equal(m.task.code, 'A-03');
  const sid = m.submission.id;
  assert.equal(m.submission.status, 'draft');
  let r = await call('PUT', `/submissions/${sid}/steps`, t, { key: 'rcv', data: { guide: '지침', tRecv: 'D-1 08:00', tH: 'D일 06:00' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.progress[0].have, 2);
  assert.equal((await call('PUT', `/submissions/${sid}/steps`, t, { key: 'xx', data: {} })).status, 400);
  const o1 = (await call('POST', `/submissions/${sid}/overlays`, t, { layer: 'friendly', coa: '1', strokes: [{ t: 'line', pts: [[0, 0], [10, 10]] }] })).body;
  const o2 = (await call('POST', `/submissions/${sid}/overlays`, t, { layer: 'friendly', coa: '1', strokes: [] })).body;
  assert.deepEqual([o1.version, o2.version], [1, 2]);
  assert.equal((await call('POST', `/submissions/${sid}/overlays`, t, { layer: 'org', coa: '1', strokes: [] })).status, 400);
  assert.equal((await call('POST', `/submissions/${sid}/orgs`, t, { coa: '1', units: [{ id: 'u0', name: '대대본부' }] })).body.version, 1);
  r = await call('POST', `/submissions/${sid}/submit`, t);
  assert.equal(r.body.status, 'submitted');
  assert.equal((await call('PUT', `/submissions/${sid}/steps`, t, { key: 'rcv', data: { guide: 'x' } })).status, 409);
  const other = await login('00-00039');
  assert.equal((await call('GET', `/submissions/${sid}`, other)).status, 403);
});

test('grading: fatal tag caps the grade at B-, rubric validated, queue status follows', async () => {
  const t = await login('00-11111');
  const q = (await call('GET', '/tasks/1/queue', t)).body;
  const row = q.rows.find((x) => x.status === '미채점');
  const all = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let r = await call('PUT', `/submissions/${row.id}/grade`, t, { scores: all, tags: [], done: true });
  assert.equal(r.body.result.grade, 'A+');
  r = await call('PUT', `/submissions/${row.id}/grade`, t, { tags: [q.task.rubric.fatal[0]] });
  assert.equal(r.body.result.grade, 'B-');
  assert.equal(r.body.result.capped, true);
  assert.equal((await call('PUT', `/submissions/${row.id}/grade`, t, { scores: { 9: 1 } })).status, 400);
  const q2 = (await call('GET', '/tasks/1/queue', t)).body;
  assert.equal(q2.rows.find((x) => x.id === row.id).status, '완료');
  assert.equal((await call('PUT', '/tasks/1/rubric', t, { areas: q.task.rubric.areas.map((a) => ({ ...a, w: 10 })), fatal: [] })).status, 400);
  assert.equal((await call('PUT', '/tasks/1/rubric', t, { areas: q.task.rubric.areas, fatal: q.task.rubric.fatal })).status, 200);
});

test('학습자료: candidates from graded answers, curation saved and registered', async () => {
  const t = await login('00-11111');
  const L = (await call('GET', '/tasks/1/learn', t)).body;
  assert.ok(L.candidates.length > 0);
  const r = await call('PUT', '/tasks/1/learn', t, { data: { a: L.candidates[0].id, scope: 1 }, register: true });
  assert.ok(r.body.registeredAt);
  assert.equal((await call('GET', '/tasks/1/learn', t)).body.data.scope, 1);
});

test('관리자 계정 관리: 관리자만 · 초기 비밀번호 → 새 비밀번호 · 비활성화하면 바로 끊김 · 마지막 관리자 · 기록 있는 학생 삭제 불가', async () => {
  const web = async (serial) => (await call('POST', '/login', null, { serial, password: '1234', surface: 'admin' }));
  assert.equal((await web('00-22222')).status, 403); // 관리자 권한 없는 교관
  assert.equal((await web('00-00003')).status, 403); // 학생은 태블릿에서
  const A = (await web('0011111')).body.token; // 첫 교관 = 관리자 · 군번은 숫자만 비교
  assert.ok(A);
  const made = (await call('POST', '/admin/users', A, { role: 'student', serial: '26-55555', name: '새학생' })).body;
  assert.equal(made.user.pwTemp, true);
  assert.equal((await call('POST', '/admin/users', A, { role: 'student', serial: '2655555', name: '중복' })).status, 409);
  const s = (await call('POST', '/login', null, { serial: '26-55555', password: made.initPw })).body;
  assert.equal(s.user.pwTemp, true);
  assert.equal((await call('GET', '/tasks', s.token)).status, 403); // 새 비밀번호 전에는 막힘
  assert.equal((await call('POST', '/me/password', s.token, { next: 'short' })).status, 400);
  assert.equal((await call('POST', '/me/password', s.token, { next: 'train2026x' })).status, 200);
  assert.equal((await call('GET', '/tasks', s.token)).status, 200);
  assert.equal((await call('POST', '/admin/users/act', A, { ids: [made.user.id], act: 'off' })).body.done, 1);
  assert.equal((await call('GET', '/me', s.token)).status, 401);
  assert.equal((await call('POST', '/login', null, { serial: '26-55555', password: 'train2026x' })).status, 403);
  const inst = (await call('GET', '/admin/users?role=instructor', A)).body.users;
  const me = inst.find((u) => u.serial === '00-11111');
  assert.ok(me.actLock && me.admLock);
  assert.equal((await call('PUT', `/admin/users/${me.id}`, A, { admin: false })).status, 409);
  const stu = (await call('GET', '/admin/users?role=student', A)).body.users;
  const withRecord = stu.find((u) => u.serial === '00-00040'); // 앞 시험에서 답안을 냈다
  assert.ok(withRecord.delLock);
  const r = (await call('POST', '/admin/users/act', A, { ids: [withRecord.id, made.user.id], act: 'delete' })).body;
  assert.deepEqual([r.done, r.skipped.length], [1, 1]);
  assert.equal((await call('GET', '/admin/users', await login('00-22222'))).status, 403);
});
