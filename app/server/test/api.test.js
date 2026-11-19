// API tests on a temporary DB (seeded demo data — src/seed/seed.js: 과제 1 A-01 결과 공개 · 2 A-02 진행 중, 학생 stu03 은 A-02 를 처음부터 씀): login, answer saving and progress, 도/서식 · 전투편성 versions,
// submission lock, grading with the 치명적 오류 cap, rubric validation, 학습자료.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillKey } from './keyfill.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-test-'));
const PORT = 18500 + Math.floor(Math.random() * 400);
const B = `http://127.0.0.1:${PORT}/api`;
let proc;

before(async () => {
  proc = spawn(process.execPath, [path.join(here, '..', 'src', 'index.js')], { env: { ...process.env, PORT: String(PORT), MDMP_DATA_DIR: DIR, MDMP_INST_PORT: String(PORT + 2000) }, stdio: 'pipe' });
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
  assert.equal((await call('POST', '/login', null, { serial: 'stu03', password: 'x' })).status, 401);
  const stu = await login('stu03');
  assert.equal((await call('GET', '/me', stu)).body.role, 'student');
  assert.equal((await call('GET', '/tasks/1/queue', stu)).status, 403);
});

test('출제: 유형을 바꾸면 기본 제목 · 번호가 따라가고, 교관이 고친 제목은 그대로', async () => {
  const t = await login('inst01');
  const d = (await call('POST', '/tasks', t, { type: 'def' })).body;
  assert.match(d.code, /^D-/); assert.equal(d.title, '대대 방어 작전명령');
  const a = (await call('PUT', `/tasks/${d.id}`, t, { type: 'atk' })).body;
  assert.match(a.code, /^A-/); assert.equal(a.title, '대대 공격 작전명령'); assert.equal(a.type, 'atk');
  await call('PUT', `/tasks/${d.id}`, t, { title: '연대 공격 연습' });
  const b = (await call('PUT', `/tasks/${d.id}`, t, { type: 'def' })).body;
  assert.match(b.code, /^D-/); assert.equal(b.title, '연대 공격 연습');
  await call('DELETE', `/tasks/${d.id}`, t);
});

test('student answer: steps saved, progress counted, 도/서식 and 전투편성 versions, submit locks', async () => {
  const t = await login('stu03');
  const m = (await call('GET', '/tasks/2/mine', t)).body;
  assert.equal(m.task.code, 'A-02');
  const sid = m.submission.id;
  assert.equal(m.submission.status, 'draft');
  let r = await call('PUT', `/submissions/${sid}/steps`, t, { key: 'rcv', data: { guide: '지침', tRecv: 'D-1 08:00', tH: 'D일 06:00', tIssue: 'D-1 14:00' } });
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
  const other = await login('stu02');
  assert.equal((await call('GET', `/submissions/${sid}`, other)).status, 403);
});

test('grading: fatal tag caps the grade at B-, rubric validated, queue status follows', async () => {
  const t = await login('inst02'); // 과제 2 의 출제 교관 (시드: 짝수 과제 = inst02)
  const q = (await call('GET', '/tasks/2/queue', t)).body;
  const row = q.rows.find((x) => x.status === '미채점');
  const all = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  let r = await call('PUT', `/submissions/${row.id}/grade`, t, { scores: all, tags: [], done: true });
  assert.equal(r.body.result.grade, 'A+');
  r = await call('PUT', `/submissions/${row.id}/grade`, t, { tags: [q.task.rubric.fatal[0]] });
  assert.equal(r.body.result.grade, 'B-');
  assert.equal(r.body.result.capped, true);
  assert.equal((await call('PUT', `/submissions/${row.id}/grade`, t, { scores: { 9: 1 } })).status, 400);
  const q2 = (await call('GET', '/tasks/2/queue', t)).body;
  assert.equal(q2.rows.find((x) => x.id === row.id).status, '완료');
  assert.equal((await call('PUT', '/tasks/2/rubric', t, { areas: q.task.rubric.areas.map((a) => ({ ...a, w: 10 })), fatal: [] })).status, 400);
  assert.equal((await call('PUT', '/tasks/2/rubric', t, { areas: q.task.rubric.areas, fatal: q.task.rubric.fatal })).status, 200);
});

test('학습자료: candidates from graded answers, curation saved and registered', async () => {
  const t = await login('inst02');
  const L = (await call('GET', '/tasks/2/learn', t)).body;
  assert.ok(L.candidates.length > 0);
  const r = await call('PUT', '/tasks/2/learn', t, { data: { a: L.candidates[0].id, scope: 1 }, register: true });
  assert.ok(r.body.registeredAt);
  assert.equal((await call('GET', '/tasks/2/learn', t)).body.data.scope, 1);
});

test('교관 학생 명단: 보기 · 비밀번호 초기화만 — 학생 추가 · 이름 고치기는 관리자 웹', async () => {
  const t = await login('inst01');
  const list = (await call('GET', '/students', t)).body;
  assert.ok(list.length > 0);
  assert.equal((await call('POST', '/students', t, { serial: 'newstu1', name: '새학생' })).status, 404);
  const u = list.find((x) => x.serial === 'stu12');
  assert.equal((await call('PUT', `/students/${u.id}`, t, { name: '바뀐이름' })).body.name, u.name);
  const r = await call('PUT', `/students/${u.id}`, t, { resetPassword: true });
  assert.equal(r.status, 200); assert.ok(r.body.initPw);
  assert.equal((await call('POST', '/login', null, { serial: 'stu12', password: '1234' })).status, 401);
});

test('통계: 채점 마친 답안 기준 점수 · 등급 분포 · 영역 · 치명적 오류 · AI 차이 — 교관만', async () => {
  const t = await login('inst01');
  const r = await call('GET', '/tasks/1/stats', t);
  assert.equal(r.status, 200);
  assert.ok(r.body.n > 0);
  assert.equal(r.body.grades.reduce((a, g) => a + g.n, 0), r.body.n);
  assert.ok(r.body.score.min <= r.body.score.avg && r.body.score.avg <= r.body.score.max);
  assert.equal(r.body.areas.length, 7); // 영역 = 7단계 (2026-11-16 5 · 6단계 따로)
  assert.ok(r.body.ai && r.body.ai.n > 0);
  assert.equal((await call('GET', '/tasks/1/stats', await login('stu01'))).status, 403);
});

// 배포 설정 (2026-11-13 「살려」) · 배포를 막는 조건 · 브라우저 포트 나눔
test('배포 설정: 작성 과정 기록 끄기 · 블라인드 채점 · 배포 막는 조건 (카드 missing)', async () => {
  const I = await login('inst01'), S = await login('stu01');
  const t = (await call('POST', '/tasks', I, { type: 'def' })).body;
  await call('PUT', `/tasks/${t.id}`, I, { hqOrderNo: '제9호', area: '도엽', hqOrder: '1. 상황 — 시험용 상급부대 명령 원문입니다.', enemyInfo: '적 상황 — 시험용 내용',
    config: { opts: { 0: true, 1: false, 2: true, 3: false }, sample: 0 } });
  const row = async () => (await call('GET', '/tasks', I)).body.find((x) => x.id === t.id);
  assert.deepEqual((await row()).missing, ['모범답안']);
  await fillKey(call, I, t.id);
  assert.deepEqual((await row()).missing, []);
  // 치명적 오류 기준이 없으면 카드도 배포 못 함 (출제 화면 배포 단계와 같은 기준 · 가중치 합계는 서버가 늘 100 으로 막는다)
  const rub = (await call('GET', `/tasks/${t.id}`, I)).body.rubric;
  assert.equal((await call('PUT', `/tasks/${t.id}/rubric`, I, { ...rub, fatal: [] })).status, 200);
  assert.deepEqual((await row()).missing, ['치명적 오류 기준']);
  await call('PUT', `/tasks/${t.id}/rubric`, I, rub);
  assert.equal((await call('POST', `/tasks/${t.id}/publish`, I, {})).body.status, 'open');
  const m = (await call('GET', `/tasks/${t.id}/mine`, S)).body.submission;
  await call('PUT', `/submissions/${m.id}/steps`, S, { key: 'rcv', data: { guide: 'x' }, minutes: 3 });
  await call('POST', `/submissions/${m.id}/submit`, S);
  const d = (await call('GET', `/submissions/${m.id}`, I)).body;
  assert.equal(d.record, false); assert.deepEqual(d.submission.stepTimes, {}, '기록 끔 — 소요시간 없음');
  assert.equal(d.submission.history, undefined, '기록 끔 — 수정 이력 안 보냄');
  assert.equal(d.blind, true); assert.equal(d.submission.student, null, '블라인드 — 이름 안 보냄');
  assert.ok((await call('GET', `/tasks/${t.id}/queue`, I)).body.rows.every((r) => r.student === null));
});

test('브라우저 포트 나눔: 학생 포트의 /inst 는 교관 포트로 · 교관 포트의 학생 주소는 /inst/ 로 · API 는 그대로', async () => {
  const P1 = `http://127.0.0.1:${PORT}`, P2 = `http://127.0.0.1:${PORT + 2000}`;
  const r1 = await fetch(P1 + '/inst/', { redirect: 'manual' });
  assert.equal(r1.status, 302); assert.equal(r1.headers.get('location'), `${P2}/inst/`);
  const r2 = await fetch(P2 + '/', { redirect: 'manual' });
  assert.equal(r2.status, 302); assert.equal(r2.headers.get('location'), `${P2}/inst/`);
  assert.equal((await fetch(P2 + '/api/public')).status, 200);
  assert.notEqual((await fetch(P1 + '/', { redirect: 'manual' })).status, 302, '학생 주소는 그대로');
});

// 교관은 출제한 과제만 (사용자 2026-11-19 「출제한 교관만 봐야하잖아 원래는」) — 다른 교관의 과제 · 답안 · 질문은 없는 것으로
test('교관 범위: 다른 교관의 과제는 목록에 없고 열면 404', async () => {
  const a = await login('inst01'), b = await login('inst02');
  const mine = (await call('GET', '/tasks', a)).body;
  assert.ok(mine.length > 0 && !mine.some((t) => [2, 4, 6, 8].includes(t.id) && !t.secondOnly), 'inst01 에게 inst02 과제 (짝수) 가 보이지 않음');
  assert.ok(!mine.some((t) => t.id === 4), '2차도 맡지 않은 과제는 목록에 없음');
  // 과제 4 (inst02 출제 · inst01 에게 맡긴 2차 없음) — 과제 2 는 시드에서 inst01 이 2차를 맡은 답안이 있어 그 답안만 보인다
  for (const p of ['/tasks/4', '/tasks/4/queue', '/tasks/4/stats', '/tasks/4/release', '/tasks/4/learn', '/tasks/4/questions']) assert.equal((await call('GET', p, a)).status, 404, p);
  const sub = (await call('GET', '/tasks/4/queue', b)).body.rows[0];
  const q2 = (await call('GET', '/tasks/2/queue', a)).body;
  assert.ok(q2.secondOnly && q2.rows.length > 0 && q2.rows.every((r) => r.secondTo != null), '과제 2: 맡은 2차 답안만');
  assert.equal((await call('GET', '/tasks/2/stats', a)).status, 404, '2차 교관은 통계 불가');
  assert.equal((await call('GET', `/submissions/${sub.id}`, a)).status, 404, '다른 교관 과제의 답안');
  assert.equal((await call('PUT', `/submissions/${sub.id}/grade`, a, { scores: {} })).status, 404);
  assert.ok(!(await call('GET', '/questions', a)).body.some((q) => [2, 4, 6, 8].includes(q.taskId)), '질문도 내 과제만');
});
