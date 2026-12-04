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
  // 빠진 영역 등급 · 단계 코멘트가 있으면 채점을 마칠 수 없다 (A3 2026-11-23 — 전에는 1/7 채점이 학생에게 9점 F)
  assert.equal((await call('PUT', `/submissions/${row.id}/grade`, t, { scores: { 0: 0 }, done: true })).status, 400, '1개 영역만');
  assert.equal((await call('PUT', `/submissions/${row.id}/grade`, t, { scores: all, areaNotes: { 0: '확인' }, done: true })).status, 400, '코멘트 빠짐');
  assert.equal((await call('GET', '/tasks/2/queue', t)).body.rows.find((x) => x.id === row.id).status, '미채점');
  let r = await call('PUT', `/submissions/${row.id}/grade`, t, { scores: all, tags: [], areaNotes: Object.fromEntries(Object.keys(all).map((k) => [k, '확인'])), done: true });
  assert.equal(r.body.result.grade, 'A+');
  r = await call('PUT', `/submissions/${row.id}/grade`, t, { tags: [q.task.rubric.fatal[0]] });
  assert.equal(r.body.result.grade, 'B-');
  assert.equal(r.body.result.capped, true);
  assert.equal((await call('PUT', `/submissions/${row.id}/grade`, t, { scores: { 9: 1 } })).status, 400);
  const q2 = (await call('GET', '/tasks/2/queue', t)).body;
  assert.equal(q2.rows.find((x) => x.id === row.id).status, '완료');
  // 루브릭 검사 (가중치 합계) 는 채점 전 과제에서 — 채점이 시작된 과제 2 는 기준 자체를 잠근다 (F1 2026-11-20)
  const nd = (await call('POST', '/tasks', t, { type: 'atk' })).body;
  assert.equal((await call('PUT', `/tasks/${nd.id}/rubric`, t, { areas: nd.rubric.areas.map((a) => ({ ...a, w: 10 })), fatal: [] })).status, 400);
  assert.equal((await call('PUT', `/tasks/${nd.id}/rubric`, t, { areas: nd.rubric.areas, fatal: nd.rubric.fatal })).status, 200);
  await call('DELETE', `/tasks/${nd.id}`, t);
  assert.equal((await call('PUT', '/tasks/2/rubric', t, { areas: q.task.rubric.areas, fatal: q.task.rubric.fatal })).status, 409, '채점이 시작된 과제');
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

// 점검 2026-11-20 Q-26: 진행 중 과제의 제한시간은 늘리기만 — 줄이면 이미 시간을 넘긴 학생이 지난 시각으로 자동 제출됐다. 늘리면 마감도 같이 뒤로
test('진행 중 제한시간: 줄이기는 409 · 늘리면 마감도 같은 만큼', async () => {
  const t = await login('inst02'); // 과제 2 (진행 중) 의 출제 교관
  const before = (await call('GET', '/tasks/2', t)).body;
  assert.equal((await call('PUT', '/tasks/2', t, { minutes: before.minutes - 30 })).status, 409);
  const after = (await call('PUT', '/tasks/2', t, { minutes: before.minutes + 30 })).body;
  assert.equal(after.minutes, before.minutes + 30);
  if (before.closeAt) assert.equal(Date.parse(after.closeAt) - Date.parse(before.closeAt), 30 * 60000);
});

// 점검 2026-11-20 Q-31: 「평가 결과 공개」 알림 (live task · moved) 은 낸 학생에게만 — 안 낸 학생이 누르면 「제출한 답안 없음」 이었다
test('결과 공개 알림은 답안을 낸 학생에게만', async () => {
  const I = await login('inst01'); // 과제 1 (결과 공개) 의 출제 교관
  let sent = null, unsent = null;
  for (let i = 1; i <= 30 && !(sent && unsent); i++) {
    const tok = await login('stu' + String(i).padStart(2, '0'));
    if (!tok) continue;
    const r = await call('GET', '/tasks/1/result', tok);
    if (r.status === 200 && !sent) sent = tok;
    else if (r.status === 404 && /제출/.test(r.body.error || '') && !unsent) unsent = tok;
  }
  assert.ok(sent && unsent, '시드에 낸 학생 · 안 낸 대상 학생이 있어야 한다');
  const listen = async (tok) => {
    const ctl = new AbortController(), got = [];
    const r = await fetch(`${B}/live?token=${tok}`, { signal: ctl.signal });
    const rd = r.body.getReader(), dec = new TextDecoder();
    (async () => { let buf = ''; try { for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value); let k; while ((k = buf.indexOf('\n\n')) >= 0) { const m = buf.slice(0, k).match(/^data: (.*)$/m); buf = buf.slice(k + 2); if (m) got.push(JSON.parse(m[1])); } } } catch { /* aborted */ } })();
    return { got, stop: () => ctl.abort() };
  };
  const a = await listen(sent), b = await listen(unsent);
  await new Promise((r) => setTimeout(r, 200));
  await call('POST', '/tasks/1/unrelease', I);
  await call('POST', '/tasks/1/release', I, { items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true } });
  await new Promise((r) => setTimeout(r, 600));
  a.stop(); b.stop();
  const pub = (L) => L.filter((d) => d.type === 'task' && d.taskId === 1 && d.status === 'released');
  assert.ok(pub(a.got).some((d) => d.moved), '낸 학생은 공개 알림');
  assert.ok(!pub(b.got).some((d) => d.moved), '안 낸 학생은 알림 없이');
  assert.ok(pub(b.got).length > 0, '안 낸 학생도 목록은 다시 읽게 (moved: false)');
});

// 점검 2026-11-20 Q-17: 결과를 공개한 과제는 채점 · 루브릭 잠금 (공개 취소 뒤에는 다시 열린다) · 학습자료는 공개 뒤에도 고친다
test('결과 공개 뒤 학생이 본 채점 · 루브릭 잠금 (공개 보류 미채점은 열림), 공개 취소하면 다시 열림', async () => {
  const I = await login('inst01'); // 과제 1 (결과 공개) 의 출제 교관
  const q = (await call('GET', '/tasks/1/queue', I)).body;
  assert.equal(q.task.status, 'released');
  const ex = q.task.release?.excluded || [];
  const sub = q.rows.find((r) => r.score != null && !ex.includes(r.id)); // 학생이 본 점수 (채점 마침 · 제외 안 됨)
  assert.ok(sub, '시드에 채점을 마친 공개 답안이 있어야 한다');
  const rub = { areas: q.task.rubric.areas, fatal: q.task.rubric.fatal };
  let r = await call('PUT', '/tasks/1/rubric', I, rub);
  assert.equal(r.status, 409); assert.match(r.body.error, /공개를 취소/);
  r = await call('PUT', `/submissions/${sub.id}/grade`, I, { kind: 'first', comment: '공개 뒤 고침' });
  assert.equal(r.status, 409);
  assert.equal((await call('POST', `/submissions/${sub.id}/compare`, I)).status, 409, 'AI 다시 비교도 잠금 (재검수 2026-11-20)');
  await call('POST', '/tasks/1/unrelease', I);
  assert.equal((await call('PUT', '/tasks/1/rubric', I, rub)).status, 409, '공개를 취소해도 채점이 시작된 과제는 기준 잠금 (F1)');
  await call('POST', '/tasks/1/release', I, { items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true } });
  assert.equal((await call('GET', '/tasks/1', I)).body.status, 'released');
});

// 재검수 결정 2026-11-20: 교관이 학생 비밀번호를 초기화하면 누가 · 언제가 관리자 웹 접속 기록에 남는다
test('비밀번호 초기화 기록: 교관이 초기화하면 접속 기록에 「비밀번호 초기화」 · 누가', async () => {
  const I = await login('inst01');
  const list = (await call('GET', '/students', I)).body, stu = list[list.length - 1]; // 다른 시험이 쓰지 않는 맨 끝 학생
  assert.ok(stu, '시드에 학생');
  assert.equal((await call('PUT', `/students/${stu.id}`, I, { resetPassword: true })).status, 200);
  const A = (await call('POST', '/admin/login', null, { serial: 'inst01', password: '1234' })).body.token;
  const log = (await call('GET', '/admin/logins?result=pwreset', A)).body;
  const row = log.rows.find((r) => r.serial === stu.serial);
  assert.ok(row, '대상 학생 줄');
  assert.match(row.reason, /홍길동 \(inst01\) 교관이 초기화/);
});

// F1 · F2 · F5 (검수 명세 2026-11-20)
test('F1 채점이 시작된 과제는 채점 기준 409 · F2 진행 중 잠긴 항목 409 · F5 공개 항목 빠지면 400', async () => {
  const t = await login('inst01');
  // F1: 새 과제 (채점 0건) 는 바꿀 수 있다 · 채점이 있는 과제 (D-01 = 3, 출제 inst01) 는 409
  const d = (await call('POST', '/tasks', t, { type: 'def' })).body;
  const rb = d.rubric;
  assert.equal((await call('PUT', `/tasks/${d.id}/rubric`, t, { areas: rb.areas, fatal: rb.fatal })).status, 200, '채점 0건');
  assert.equal((await call('GET', `/tasks/${d.id}`, t)).body.gradingStarted, false);
  await call('DELETE', `/tasks/${d.id}`, t);
  const q3 = (await call('GET', '/tasks/3/queue', t)).body;
  const r3 = await call('PUT', '/tasks/3/rubric', t, { areas: q3.task.rubric.areas, fatal: q3.task.rubric.fatal });
  assert.equal(r3.status, 409); assert.match(r3.body.error, /배포한 과제의 채점 기준은 바꿀 수 없습니다/); // 2026-12-03 — 배포한 과제는 채점 시작 전이어도 잠근다 (배포 시점의 기준)
  // F2: 진행 중 과제 (2 · 출제 inst02) — 제목 409 · 같은 값은 그대로 200 · 제한시간 늘리기 200
  const u = await login('inst02');
  const t2 = (await call('GET', '/tasks/2', u)).body;
  const r2 = await call('PUT', '/tasks/2', u, { title: t2.title + ' 고침' });
  assert.equal(r2.status, 409); assert.match(r2.body.error, /진행 중인 과제는 이 항목을 고칠 수 없습니다: 과제명/);
  assert.equal((await call('PUT', '/tasks/2', u, { title: t2.title })).status, 200, '바꾸지 않은 값은 막지 않는다');
  assert.equal((await call('PUT', '/tasks/2', u, { minutes: t2.minutes + 30 })).status, 200, '제한시간 늘리기');
  // F5: 공개 항목 하나라도 빠지면 400 (마감된 과제 4 · 출제 inst02)
  const r5 = await call('POST', '/tasks/4/release', u, { items: { grade: true, areas: true, common: true, comment: true, ann: true } });
  assert.equal(r5.status, 400); assert.match(r5.body.error, /공개 항목을 모두 정해 주세요/);
});

// 배포 = 채점 기준이 굳는 순간 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」)
test('배포한 과제의 채점 기준: 배포할 때 굳고 (pub) · 고치기 409 · 배포를 되돌리면 다시 고칠 수 있다', async () => {
  const I = await login('inst01');
  const t = (await call('POST', '/tasks', I, { type: 'def' })).body;
  await call('PUT', `/tasks/${t.id}`, I, { hqOrderNo: '제9호', area: '도엽', hqOrder: '1. 상황 — 시험용 상급부대 명령 원문입니다.', enemyInfo: '적 상황 — 시험용 내용' });
  await fillKey(call, I, t.id);
  const rub = { areas: t.rubric.areas, fatal: t.rubric.fatal, itemW: { 'msn.ccir': 3 } };
  assert.equal((await call('PUT', `/tasks/${t.id}/rubric`, I, rub)).status, 200, '출제 중에는 고친다');
  assert.equal((await call('GET', `/tasks/${t.id}`, I)).body.rubricLocked, false);
  // 공개 예정으로 배포 (내일 공개) — 그때 굳는다
  const open = new Date(Date.now() + 86400000).toISOString();
  const p = (await call('POST', `/tasks/${t.id}/publish`, I, { openAt: open })).body;
  assert.equal(p.status, 'scheduled'); assert.equal(p.rubricLocked, true);
  assert.ok(p.rubric.pub?.at, '굳힌 시각');
  assert.equal(p.rubric.pub.itemW['msn.ccir'], 3, '교관이 바꾼 항목 가중치');
  assert.equal(p.rubric.pub.itemW['coa.concept'], 3, '기본 가중치도 풀어서 굳힌다');
  assert.deepEqual(p.rubric.areas, t.rubric.areas);
  const r = await call('PUT', `/tasks/${t.id}/rubric`, I, { ...rub, fatal: ['다른 기준'] });
  assert.equal(r.status, 409); assert.match(r.body.error, /배포한 과제의 채점 기준은 바꿀 수 없습니다.*배포를 되돌리면/);
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { type: 'atk' })).status, 409, '유형을 바꿔 기준을 통째로 갈지 못한다');
  // 공개 예정 과제의 작전 부대도 바꾸지 못한다 — 굳힌 기준 (대대 문장) 과 제목 · AI 지시문의 제대가 어긋났다 (검수 2026-12-03)
  const ru = await call('PUT', `/tasks/${t.id}`, I, { unit: '연대' });
  assert.equal(ru.status, 409); assert.match(ru.body.error, /작전 부대를 바꿀 수 없습니다.*배포를 되돌린 뒤/);
  assert.equal((await call('GET', `/tasks/${t.id}`, I)).body.unit, t.unit);
  assert.deepEqual((await call('GET', `/tasks/${t.id}`, I)).body.rubric.fatal, t.rubric.fatal);
  // 배포 되돌리기 → 굳힌 것이 풀린다
  const d = (await call('POST', `/tasks/${t.id}/unpublish`, I)).body;
  assert.equal(d.status, 'draft'); assert.equal(d.rubricLocked, false); assert.equal(d.rubric.pub, undefined);
  assert.equal((await call('PUT', `/tasks/${t.id}/rubric`, I, { ...rub, fatal: ['다른 기준'] })).status, 200);
  // 바로 공개 (진행 중) — 채점이 시작되지 않았어도 잠근다
  const o = (await call('POST', `/tasks/${t.id}/publish`, I, {})).body;
  assert.equal(o.status, 'open'); assert.deepEqual(o.rubric.fatal, ['다른 기준']);
  assert.equal((await call('PUT', `/tasks/${t.id}/rubric`, I, rub)).status, 409);
});
