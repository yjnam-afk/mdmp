// Task lifecycle on a temporary DB: 출제 (draft → checks → publish) → 작성 → 마감 → 결과 공개 → 학생 결과 · 학습자료 · 질문.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-flow-'));
const PORT = 18900 + Math.floor(Math.random() * 400);
const B = `http://127.0.0.1:${PORT}/api`;
let proc;
before(async () => {
  proc = spawn(process.execPath, [path.join(here, '..', 'src', 'index.js')], { env: { ...process.env, PORT: String(PORT), MDMP_DATA_DIR: DIR }, stdio: 'pipe' });
  for (let i = 0; i < 60; i++) { try { await fetch(B + '/public'); return; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error('server did not start');
});
after(() => { proc.kill(); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch { /* windows lock */ } });
async function call(method, url, token, body) {
  const r = await fetch(B + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const demo = async (serial) => (await call('POST', '/login', null, { serial, password: '1234' })).body.token;

test('출제: draft hidden from students, checks block publish, publish → open, close → read-only, release → result', async () => {
  const I = await demo('inst01'), S = await demo('stu02');
  const t = (await call('POST', '/tasks', I, { type: 'def', title: '시험 과제' })).body;
  assert.equal(t.status, 'draft');
  assert.match(t.code, /^D-\d\d$/);
  assert.ok(!(await call('GET', '/tasks', S)).body.some((x) => x.id === t.id), 'draft is not listed for students');
  assert.equal((await call('POST', `/tasks/${t.id}/publish`, I, {})).status, 400, 'checks fail on an empty scenario');
  await call('PUT', `/tasks/${t.id}`, I, { scenario: '시험 시나리오', hqOrderNo: '제1호', area: '도엽 · 1:25,000', hqOrder: '1. 상황 — 시험용 상급부대 명령 원문입니다.', enemyInfo: '적 상황 — 시험용 내용' });
  assert.ok((await call('GET', `/tasks/${t.id}/checks`, I)).body.every((c) => c.ok));
  const p = (await call('POST', `/tasks/${t.id}/publish`, I, {})).body;
  assert.equal(p.status, 'open');
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { scenario: '바꿈' })).body.scenario, '시험 시나리오', 'scenario is fixed once open');
  const mine = (await call('GET', `/tasks/${t.id}/mine`, S)).body.submission;
  assert.equal((await call('PUT', `/submissions/${mine.id}/steps`, S, { key: 'rcv', data: { guide: 'x' } })).status, 200);
  assert.equal((await call('POST', `/tasks/${t.id}/release`, I, {})).status, 409, 'cannot release before closing');
  await call('POST', `/submissions/${mine.id}/submit`, S);
  assert.equal((await call('POST', `/tasks/${t.id}/close`, I)).body.status, 'closed');
  const S2 = await demo('stu03');
  assert.equal((await call('GET', `/tasks/${t.id}/mine`, S2)).status, 409, 'no new answers after closing');
  assert.equal((await call('GET', `/tasks/${t.id}/result`, S)).status, 403, 'no result before release');
  await call('PUT', `/submissions/${mine.id}/grade`, I, { scores: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 }, comment: '잘함', done: true });
  const rel = (await call('POST', `/tasks/${t.id}/release`, I, { items: { comment: false } })).body;
  assert.equal(rel.task.status, 'released');
  const r = (await call('GET', `/tasks/${t.id}/result`, S)).body;
  assert.equal(r.result.grade, 'B+');
  assert.equal(r.comment, null, 'comment not released');
  assert.equal(r.areas.length, 6);
  assert.equal((await call('POST', `/tasks/${t.id}/unrelease`, I)).body.task.status, 'closed');
  // 공개 항목을 끄면 학생에게 그 항목이 오지 않는다
  await call('POST', `/tasks/${t.id}/release`, I, { items: { grade: false, areas: false, common: false, ann: false, learn: false } });
  const r2 = (await call('GET', `/tasks/${t.id}/result`, S)).body;
  for (const k of ['result', 'areas', 'common', 'annotations', 'stats', 'tags']) assert.equal(r2[k], null, `${k} not released`);
  assert.equal(r2.learn, false);
  assert.equal(r2.comment, '잘함');
  await call('POST', `/tasks/${t.id}/unrelease`, I);
});

test('미채점 답안 처리: 공개에서 제외 = 평가 결과 없음 · 공개 보류 = 채점 끝나면 보임', async () => {
  const I = await demo('inst01'), U = await demo('stu25'); // D-02 (마감) — stu25 답안은 미채점
  await call('POST', '/tasks/4/release', I, { missing: 'exclude' });
  let r = (await call('GET', '/tasks/4/result', U)).body;
  assert.equal(r.graded, false); assert.equal(r.excluded, true);
  const sid = r.submission.id;
  await call('PUT', `/submissions/${sid}/grade`, I, { scores: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 }, done: true });
  assert.equal((await call('GET', '/tasks/4/result', U)).body.graded, false, '제외는 나중에 채점해도 그대로');
  await call('POST', '/tasks/4/release', I, { missing: 'wait' });
  r = (await call('GET', '/tasks/4/result', U)).body;
  assert.equal(r.excluded, false); assert.equal(r.graded, true);
  await call('POST', '/tasks/4/unrelease', I);
});

test('질문: student asks, instructor answers, students only see their own', async () => {
  const I = await demo('inst01'), S = await demo('stu03'), O = await demo('stu01');
  assert.equal((await call('POST', '/tasks/1/questions', S, { stage: 9, text: '질문' })).status, 400);
  const q = (await call('POST', '/tasks/1/questions', S, { stage: 2, text: '최종상태는 어디까지 쓰나요?' })).body;
  assert.ok(!(await call('GET', '/tasks/1/questions', O)).body.some((x) => x.id === q.id));
  const a = (await call('PUT', `/questions/${q.id}`, I, { answer: '역습 대비까지' })).body;
  assert.equal(a.answer, '역습 대비까지');
  assert.equal((await call('GET', '/tasks/1/questions', S)).body.find((x) => x.id === q.id).answer, '역습 대비까지');
  assert.equal((await call('PUT', `/questions/${q.id}`, S, { answer: 'x' })).status, 403);
});

test('결과 공개된 과제: 학생 결과 · 학습 자료집', async () => {
  const S = await demo('stu03');
  const r = (await call('GET', '/tasks/1/result', S)).body;
  assert.ok(r.result && r.stats && r.stats.n >= 1);
  const L = (await call('GET', '/tasks/1/learn/public', S)).body;
  assert.ok(L.book.length >= 1);
  assert.equal((await call('GET', '/tasks/2/learn/public', S)).status, 403);
});
