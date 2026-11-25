// Task lifecycle on a temporary DB: 출제 (draft → checks → publish) → 작성 → 마감 → 결과 공개 → 학생 결과 · 학습자료 · 질문.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillKey } from './keyfill.js';
// 채점 마침에는 단계마다 교관 코멘트가 있어야 한다 (A3 2026-11-23)
const N7 = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((k) => [k, '확인']));

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-flow-'));
const PORT = 18900 + Math.floor(Math.random() * 400);
const B = `http://127.0.0.1:${PORT}/api`;
let proc;
before(async () => {
  proc = spawn(process.execPath, [path.join(here, '..', 'src', 'index.js')], { env: { ...process.env, PORT: String(PORT), MDMP_DATA_DIR: DIR, MDMP_INST_PORT: '0' }, stdio: 'pipe' });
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
  const r0 = await call('POST', `/tasks/${t.id}/publish`, I, {});
  assert.equal(r0.status, 400); assert.match(r0.body.error || '', /모범답안/, '모범답안이 비면 배포 못 함');
  assert.ok((await fillKey(call, I, t.id)).every((p) => p.have >= p.req), '시험용 모범답안이 다 채워짐');
  const p = (await call('POST', `/tasks/${t.id}/publish`, I, {})).body;
  assert.equal(p.status, 'open');
  // 마감 = 공개 + 제한시간 (배포 화면의 「배포 후 n시간」) — 비어 있으면 교관이 마감할 때까지 학생이 계속 썼다
  assert.ok(p.closeAt, '배포하면 마감 시각이 정해진다');
  assert.ok(Math.abs(Date.parse(p.closeAt) - Date.now() - (p.minutes || 0) * 60000) < 120000, '마감 = 공개 + 제한시간');
  // 공개 뒤 시나리오는 고칠 수 없다 — 예전에는 200 을 주고 조용히 버렸다 · 지금은 409 와 항목 이름 (F2 2026-11-20)
  const sc = await call('PUT', `/tasks/${t.id}`, I, { scenario: '바꿈' });
  assert.equal(sc.status, 409, 'scenario is fixed once open'); assert.match(sc.body.error, /시나리오명/);
  assert.equal((await call('GET', `/tasks/${t.id}`, I)).body.scenario, '시험 시나리오');
  const mine = (await call('GET', `/tasks/${t.id}/mine`, S)).body.submission;
  assert.equal((await call('PUT', `/submissions/${mine.id}/steps`, S, { key: 'rcv', data: { guide: 'x' } })).status, 200);
  assert.equal((await call('POST', `/tasks/${t.id}/release`, I, { items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true } })).status, 409, 'cannot release before closing');
  await call('POST', `/submissions/${mine.id}/submit`, S);
  assert.equal((await call('POST', `/tasks/${t.id}/close`, I)).body.status, 'closed');
  const S2 = await demo('stu03');
  assert.equal((await call('GET', `/tasks/${t.id}/mine`, S2)).status, 409, 'no new answers after closing');
  assert.equal((await call('GET', `/tasks/${t.id}/result`, S)).status, 403, 'no result before release');
  await call('PUT', `/submissions/${mine.id}/grade`, I, { scores: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }, comment: '잘함', areaNotes: N7, done: true });
  const rel = (await call('POST', `/tasks/${t.id}/release`, I, { items: { grade: true, areas: true, common: true, comment: false, ann: true, learn: true } })).body;
  assert.equal(rel.task.status, 'released');
  const r = (await call('GET', `/tasks/${t.id}/result`, S)).body;
  assert.equal(r.result.grade, 'B+');
  assert.equal(r.comment, null, 'comment not released');
  assert.equal(r.areas.length, 7);
  assert.equal((await call('POST', `/tasks/${t.id}/unrelease`, I)).body.task.status, 'closed');
  // 공개 항목을 끄면 학생에게 그 항목이 오지 않는다
  await call('POST', `/tasks/${t.id}/release`, I, { items: { grade: false, areas: false, common: false, comment: true, ann: false, learn: false } });
  const r2 = (await call('GET', `/tasks/${t.id}/result`, S)).body;
  for (const k of ['result', 'areas', 'common', 'annotations', 'stats', 'tags']) assert.equal(r2[k], null, `${k} not released`);
  assert.equal(r2.learn, false);
  assert.equal(r2.comment, '잘함');
  await call('POST', `/tasks/${t.id}/unrelease`, I);
});

// 단계 흐름 (사용자 2026-11-13 「단계 프로세스 검증은 한 번 더」): 출제 중 → 공개 예정 → 진행 중 → 채점 (마감) → 완료 (결과 공개)
//   단계마다 과제 현황 카드가 쓰는 값 (missing · status · counts) · 배포 설정 (사전 열람 · 블라인드 · 2차 채점 표본) 이 맞게 도는지
test('단계 흐름: 출제 중 → 공개 예정 → 진행 중 → 채점 → 완료 · 배포 설정', async () => {
  const I = await demo('inst01'), S1 = await demo('stu02'), S2 = await demo('stu03');
  const row = async (id) => (await call('GET', '/tasks', I)).body.find((x) => x.id === id);
  // 출제 중: 빠진 필수 항목 (카드 「n개 미입력 · 출제 계속」) → 다 채우면 빈 목록 (카드 「배포 준비 완료 · 배포」)
  const t = (await call('POST', '/tasks', I, { type: 'atk' })).body;
  assert.ok((await row(t.id)).missing.length > 0, '출제 중 카드: 빠진 필수 항목');
  await call('PUT', `/tasks/${t.id}`, I, { hqOrderNo: '제2호', area: '도엽 · 1:25,000', hqOrder: '1. 상황 — 시험용 상급부대 명령 원문입니다.', enemyInfo: '적 상황 — 시험용 내용' });
  assert.deepEqual((await row(t.id)).missing, ['모범답안'], '모범답안만 남음');
  await fillKey(call, I, t.id);
  assert.deepEqual((await row(t.id)).missing, [], '다 채우면 배포 준비 완료');
  assert.ok((await call('GET', `/tasks/${t.id}/checks`, I)).body.every((c) => c.step === 0 || c.step === 1), '점검 항목마다 단계');
  // 공개 예정: 미래 공개 시각으로 배포 → scheduled · 학생은 목록에 보이지만 작성 · 문제지 내용은 아직 (사전 열람 꺼짐)
  const openAt = new Date(Date.now() + 2500).toISOString();
  assert.equal((await call('POST', `/tasks/${t.id}/publish`, I, { openAt })).body.status, 'scheduled');
  assert.equal((await row(t.id)).status, 'scheduled');
  const sv = (await call('GET', `/tasks/${t.id}`, S1)).body;
  assert.equal(sv.preview, false); assert.equal(sv.hqOrder, '', '사전 열람이 아니면 문제지 내용을 보내지 않는다');
  assert.equal((await call('GET', `/tasks/${t.id}/mine`, S1)).status, 403, '공개 전에는 작성 못 함');
  // 사전 열람 허용 → 학생이 문제지를 볼 수 있다 (목록 · 한 과제 조회 둘 다)
  await call('PUT', `/tasks/${t.id}`, I, { config: { opts: { 0: true, 1: true, 2: true, 3: true }, sample: 1 } });
  assert.equal((await call('GET', `/tasks/${t.id}`, S1)).body.preview, true);
  assert.ok((await call('GET', `/tasks/${t.id}`, S1)).body.hqOrder.length > 0);
  assert.equal((await call('GET', '/tasks', S1)).body.find((x) => x.id === t.id).preview, true);
  // 진행 중: 공개 시각이 지나면 저절로 open · 학생 둘 작성 · 제출
  await new Promise((r) => setTimeout(r, 2800));
  assert.equal((await row(t.id)).status, 'open');
  for (const tok of [S1, S2]) {
    const m = (await call('GET', `/tasks/${t.id}/mine`, tok)).body.submission;
    await call('PUT', `/submissions/${m.id}/steps`, tok, { key: 'rcv', data: { guide: '지침' }, minutes: 1 });
    assert.equal((await call('POST', `/submissions/${m.id}/submit`, tok)).status, 200);
  }
  assert.equal((await row(t.id)).counts.submitted, 2);
  // 채점 (마감): 마감되는 순간 2차 채점 표본 (1건) · 블라인드라 이름 없음
  assert.equal((await call('POST', `/tasks/${t.id}/close`, I)).body.status, 'closed');
  let q = (await call('GET', `/tasks/${t.id}/queue`, I)).body;
  assert.equal(q.rows.filter((r) => r.sample).length, 1, '표본 1건');
  assert.ok(q.rows.every((r) => r.student === null), '블라인드 채점');
  assert.equal(q.counts.ungraded, 2);
  for (const r of q.rows) await call('PUT', `/submissions/${r.id}/grade`, I, { scores: { 0: 1, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 3 }, areaNotes: N7, done: true });
  q = (await call('GET', `/tasks/${t.id}/queue`, I)).body;
  const smp = q.rows.find((r) => r.sample);
  // 2차 채점 규칙 (2026-11-15): 표본 2차는 막지 않는다 — 1차만 마치면 완료 · 2차는 남은 일로만 (sampleLeft) · 최종 점수는 1차
  assert.equal(smp.status, '완료', '표본은 1차만 마치면 완료');
  assert.equal(smp.second, 'wait', '표본 2차는 남은 일');
  assert.deepEqual([q.counts.second, q.counts.sampleLeft], [0, 1]);
  // 2차 = 출제 교관이 맡긴 다른 교관 (사용자 2026-11-19): 1차 채점관은 2차 불가 · 맡기기 전 다른 교관은 과제가 보이지 않음 · 맡기면 그 답안만
  const two = { kind: 'second', scores: { 0: 1, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }, areaNotes: N7, done: true };
  assert.equal((await call('PUT', `/submissions/${smp.id}/grade`, I, two)).status, 403, '1차 채점관은 2차를 할 수 없다');
  const I2 = await demo('inst02'), me2 = (await call('GET', '/me', I2)).body;
  assert.equal((await call('GET', `/tasks/${t.id}/queue`, I2)).status, 404, '맡기기 전');
  assert.equal((await call('PUT', `/submissions/${smp.id}/grade`, I, { secondTo: (await call('GET', '/me', I)).body.id })).status, 400, '나에게는 못 맡김');
  assert.equal((await call('PUT', `/submissions/${smp.id}/grade`, I, { secondTo: me2.id })).status, 200);
  const q2 = (await call('GET', `/tasks/${t.id}/queue`, I2)).body;
  assert.deepEqual(q2.rows.map((r) => r.id), [smp.id], '2차 교관은 맡은 답안만');
  assert.equal(q2.secondOnly, true);
  assert.ok((await call('GET', '/tasks', I2)).body.find((x) => x.id === t.id)?.secondOnly, '2차 교관 목록에 「2차 채점 요청」 으로');
  assert.equal((await call('GET', `/tasks/${t.id}/stats`, I2)).status, 404, '2차 교관은 통계 · 출제 화면 불가');
  assert.equal((await call('PUT', `/submissions/${smp.id}/grade`, I2, { scores: {} })).status, 403, '2차 교관은 1차 불가');
  // 2차 전에는 1차 점수 · 등급 · 코멘트 · AI 결과가 응답에 없다 (독립 채점 — A2 2026-11-23) · AI 비교는 출제 교관만 (A7)
  assert.deepEqual([q2.rows[0].score, q2.rows[0].grade, q2.rows[0].ai, q2.rows[0].status], [null, null, null, '2차 필요'], '2차 전 목록');
  let d2 = (await call('GET', `/submissions/${smp.id}`, I2)).body;
  assert.deepEqual([d2.grade.done, Object.keys(d2.grade.scores).length, d2.grade.ai, d2.aiJob, d2.submission.statusLabel], [false, 0, null, null, '2차 필요'], '2차 전 답안');
  assert.equal((await call('POST', `/submissions/${smp.id}/compare`, I2)).status, 404, '2차 교관은 AI 비교 불가');
  assert.equal((await call('PUT', `/submissions/${smp.id}/grade`, I2, two)).status, 200);
  d2 = (await call('GET', `/submissions/${smp.id}`, I2)).body;
  assert.equal(d2.grade.done, true, '2차를 마치면 1차와 비교');
  q = (await call('GET', `/tasks/${t.id}/queue`, I)).body;
  assert.ok(q.rows.every((r) => r.status === '완료'), '모두 완료');
  const smp2 = q.rows.find((r) => r.id === smp.id);
  assert.deepEqual([smp2.second, smp2.review, q.counts.sampleLeft], ['done', false, 0], '2차를 마치면 비교 — 차이가 작으면 협의 없음');
  assert.equal(smp2.score, smp.score, '점수는 1차 그대로');
  const st2 = (await call('GET', `/tasks/${t.id}/stats`, I)).body.second;
  assert.deepEqual([st2.n, st2.areaAgree], [1, 86], '1차 · 2차 일치도: 영역 7개 중 6개 같음');
  // 교관이 직접 켠 2차 채점 요청은 2차가 끝날 때까지 「2차 필요」 · 차이가 크면 (총점 10점 이상 · 합격이 갈림) 협의 필요
  const other = q.rows.find((r) => r.id !== smp.id);
  await call('PUT', `/submissions/${other.id}/grade`, I, { secondReq: true, secondTo: me2.id });
  q = (await call('GET', `/tasks/${t.id}/queue`, I)).body;
  assert.deepEqual([q.rows.find((r) => r.id === other.id).status, q.counts.second], ['2차 필요', 1]);
  await call('PUT', `/submissions/${other.id}/grade`, I2, { kind: 'second', scores: { 0: 6, 1: 6, 2: 6, 3: 6, 4: 6, 5: 6, 6: 6 }, areaNotes: N7, done: true });
  q = (await call('GET', `/tasks/${t.id}/queue`, I)).body;
  assert.deepEqual([q.rows.find((r) => r.id === other.id).status, q.rows.find((r) => r.id === other.id).review, q.counts.review], ['완료', true, 1]);
  assert.equal(q.rows.filter((r) => r.topPick).length, 1, '학습자료 후보 = 상위 10% (적어도 1건)');
  // 다시 열어도 표본은 그대로 (한 번만 고름)
  assert.deepEqual((await call('GET', `/tasks/${t.id}/queue`, I)).body.rows.filter((r) => r.sample).map((r) => r.id), [smp.id]);
  // 완료: 결과 공개
  assert.equal((await call('POST', `/tasks/${t.id}/release`, I, { items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true } })).body.task.status, 'released');
  assert.equal((await row(t.id)).status, 'released');
  // 결과 공개 뒤: 채점 칸은 잠기고 2차 교관 지정만 된다 (표본 — A6 2026-11-23)
  assert.equal((await call('PUT', `/submissions/${other.id}/grade`, I, { secondTo: me2.id })).status, 200, '공개 뒤 2차 교관 지정');
  assert.equal((await call('PUT', `/submissions/${other.id}/grade`, I, { comment: '고침', secondTo: me2.id })).status, 409, '공개 뒤 채점 칸');
  // 결과 공개 뒤: 제한시간 · 대상 · 마감 시각은 그대로 (A5 2026-11-23) — 같은 값은 통과
  const rt = (await call('GET', `/tasks/${t.id}`, I)).body;
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { minutes: rt.minutes + 30 })).status, 409, '제한시간');
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { targets: [] })).status, rt.targets?.length ? 409 : 200, '대상');
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { closeAt: new Date(Date.now() + 86400000).toISOString() })).status, 409, '마감 시각');
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { minutes: rt.minutes, note: '메모' })).status, 200, '같은 값 · 메모는 됨');
  // 공개 예정 되돌리기: 다시 출제 중으로
  const t2 = (await call('POST', '/tasks', I, { type: 'def' })).body;
  await call('PUT', `/tasks/${t2.id}`, I, { hqOrderNo: '제3호', area: '도엽', hqOrder: '1. 상황 — 시험용 상급부대 명령 원문입니다.', enemyInfo: '적 상황 — 시험용 내용' });
  await fillKey(call, I, t2.id);
  await call('POST', `/tasks/${t2.id}/publish`, I, { openAt: new Date(Date.now() + 3600000).toISOString() });
  assert.equal((await call('POST', `/tasks/${t2.id}/unpublish`, I)).body.status, 'draft');
  await call('DELETE', `/tasks/${t2.id}`, I);
});

test('채점 상태 수: 결과 공개 화면 = 답안 목록 · 홈 카드 (AI 결과만 있는 답안은 미채점)', async () => {
  const I = await demo('inst01');
  const tasks = (await call('GET', '/tasks', I)).body.filter((t) => !['draft', 'scheduled'].includes(t.status));
  assert.ok(tasks.length > 3);
  for (const t of tasks) {
    if (t.secondOnly) continue; // 2차만 맡은 과제 (다른 교관 출제) — 결과 공개 · 홈 카드 수는 출제 교관 몫
    const q = (await call('GET', `/tasks/${t.id}/queue`, I)).body, r = (await call('GET', `/tasks/${t.id}/release`, I)).body.state;
    const by = (st) => q.rows.filter((x) => x.status === st).length;
    assert.deepEqual([r.done, r.grading, r.second, r.ungraded], [by('완료'), by('채점 중'), by('2차 필요'), by('미채점')], `${t.code} 결과 공개 vs 답안 목록`);
    assert.deepEqual([r.done, r.grading, r.second, r.ungraded], [t.counts.done, t.counts.grading, t.counts.second, t.counts.ungraded], `${t.code} 결과 공개 vs 홈 카드`);
  }
});

test('미채점 답안 처리: 공개에서 제외 = 평가 결과 없음 · 공개 보류 = 채점 끝나면 보임', async () => {
  const I = await demo('inst02'), U = await demo('stu25'); // D-02 (마감 · 출제 inst02) — stu25 답안은 미채점
  await call('POST', '/tasks/4/release', I, { items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true }, missing: 'exclude' });
  let r = (await call('GET', '/tasks/4/result', U)).body;
  assert.equal(r.graded, false); assert.equal(r.excluded, true);
  const sid = r.submission.id;
  await call('PUT', `/submissions/${sid}/grade`, I, { scores: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }, areaNotes: N7, done: true });
  assert.equal((await call('GET', '/tasks/4/result', U)).body.graded, false, '제외는 나중에 채점해도 그대로');
  await call('POST', '/tasks/4/release', I, { items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true }, missing: 'wait' });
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
  // stu03 은 D-04 (8) 를 냈고 A-01 (1) 은 안 냈다 (seed studentKinds — 「제출한 답안 없음」 예시)
  const r = (await call('GET', '/tasks/8/result', S)).body;
  assert.ok(r.result && r.stats && r.stats.n >= 1);
  assert.equal((await call('GET', '/tasks/1/result', S)).status, 404);
  const L = (await call('GET', '/tasks/8/learn/public', S)).body;
  assert.ok(L.book.length >= 1);
  assert.equal((await call('GET', '/tasks/2/learn/public', S)).status, 403);
});

// 반 (사용자 2026-11-19 「어드민에서 반 이름을 설정 · 학생들 반을 넣어주고 · 반 담당 교관을 넣으면」 · 「교관이 무조건 한명이다..는 아니지?」)
test('반: 관리자가 반 · 학생 · 담당 교관 (여럿) 을 정하고, 반 지정 과제는 그 반 학생에게만', async () => {
  const A = (await call('POST', '/admin/login', null, { serial: 'inst01', password: '1234' })).body.token;
  const I = await demo('inst01'), I2 = await demo('inst02');
  const me1 = (await call('GET', '/me', I)).body.id, me2 = (await call('GET', '/me', I2)).body.id;
  const c = (await call('POST', '/admin/classes', A, { name: '시험 1반', instructors: [me1, me2] })).body;
  assert.equal(c.instructors.length, 2, '반 하나에 교관 둘');
  assert.equal((await call('POST', '/admin/classes', A, { name: '시험 1반' })).status, 409, '같은 이름');
  const stu = (await call('GET', '/admin/users?role=student', A)).body.users;
  const inC = stu.filter((u) => u.sn === 'stu02' || u.sn === 'stu03').map((u) => u.id);
  assert.equal((await call('POST', '/admin/classes/assign', A, { ids: inC, classId: c.id })).body.done, 2);
  assert.ok((await call('GET', '/classes', I)).body.find((x) => x.id === c.id).mine, '담당 반 표시');
  // 반 지정 과제: 그 반 학생만 · 대상 수 = 반 학생 수
  const t = (await call('POST', '/tasks', I, { type: 'atk', title: '반 과제' })).body;
  assert.equal((await call('PUT', `/tasks/${t.id}`, I, { targetClasses: [c.id] })).body.targetClasses[0], c.id);
  const row = (await call('GET', '/tasks', I)).body.find((x) => x.id === t.id);
  assert.deepEqual([row.counts.total, row.targetClassNames], [2, ['시험 1반']]);
  // 2차 교관 목록: 같은 반 담당 교관이 위
  const L = (await call('GET', `/instructors?task=${t.id}`, I)).body;
  assert.deepEqual([L[0].id, L[0].same], [me2, true]);
  // 반을 지우면 학생은 반 없음 · 과제 대상에서 빠짐
  assert.equal((await call('DELETE', `/admin/classes/${c.id}`, A)).status, 200);
  assert.deepEqual((await call('GET', `/tasks/${t.id}`, I)).body.targetClasses, []);
});

// 내 정보 (사용자 2026-11-19 「내 정보를 보는 곳이 없네」 · 「비번 수정」): 보기 (반 포함) · 비밀번호 변경은 현재 비밀번호 확인
test('내 정보: 학생은 소속 반 · 교관은 담당 반 · 비밀번호 변경', async () => {
  const S = await demo('stu20'), I = await demo('inst02');
  const si = (await call('GET', '/me/info', S)).body, ii = (await call('GET', '/me/info', I)).body;
  assert.deepEqual([si.serial, si.classes], ['stu20', ['고군반 2반']]);
  assert.deepEqual(ii.classes.filter((x) => x.startsWith('고군반')), ['고군반 1반', '고군반 2반']);
  assert.equal((await call('POST', '/password', S, { current: 'wrong', next: 'abcd1234', confirm: 'abcd1234' })).status, 400, '현재 비밀번호가 틀리면');
  assert.equal((await call('POST', '/password', S, { current: '1234', next: 'abcd1234', confirm: 'abcd1235' })).status, 400, '확인이 다르면');
  assert.equal((await call('POST', '/password', S, { current: '1234', next: 'abcd1234', confirm: 'abcd1234' })).status, 200);
  assert.equal((await call('POST', '/login', null, { serial: 'stu20', password: 'abcd1234' })).status, 200, '새 비밀번호로 로그인');
});

// AI 학습 데이터 (사용자 2026-11-19 「교관의 평가도 다 데이터로 · 왜 지금은 점수만 내보내냐」): 입력 · 교관 평가 전부 · 과제 문맥
test('학습 데이터 내보내기: 입력 글 · 교관 평가 (코멘트 · 치명적 오류 · 공통 지표 · 종합) · 문제지 · 모범답안', async () => {
  const A = (await call('POST', '/admin/login', null, { serial: 'inst01', password: '1234' })).body.token;
  const L = (await call('GET', '/admin/data/learn', A)).body;
  assert.equal(L.schema, 'mdmp-grading-train/5');
  // D3 · D4 · D6 (2026-11-25): 학습자료 선정 · 작성 과정 · 2차 요청 — 칸이 모든 줄에 있다
  assert.ok(L.rows.every((x) => 'learn' in x && 'process' in x && typeof x.secondRequested === 'boolean'), '새 칸');
  assert.ok(L.rows.some((x) => x.process && Array.isArray(x.process.edits) && 'stepMinutes' in x.process), '작성 과정');
  assert.ok(L.rows.filter((x) => x.secondRequested).every((x) => ['교관', '표본'].includes(x.secondRequestBy)), '2차 요청 구분');
  // D3 (2026-11-25): 학습자료 후보는 모두 선정 칸이 있고 출처가 붙는다 · 후보만이면 교관이 쓰지 않은 칸은 빈 값
  assert.ok(L.rows.filter((x) => x.first.learnCandidate).every((x) => x.learn && ['채점 후보', '학습자료 화면'].includes(x.learn.source)), '후보 = 선정 칸');
  assert.ok(L.rows.filter((x) => x.learn?.source === '채점 후보').every((x) => x.learn.on && [x.learn.reason, x.learn.tmt, x.learn.vars, x.learn.note].every((v) => v === null)), '후보만 = 빈 값');
  const QA = (await call('GET', '/admin/data/questions', A)).body;
  assert.equal(QA.schema, 'mdmp-questions/1');
  assert.ok(QA.rows.every((x) => !x.repliedAt || x.repliedAt >= x.askedAt), '답변은 질문 뒤 (시드 시각)');
  assert.ok(QA.rows.every((x) => !('student' in x) && (x.repliedBy === null || /^교관[0-9]+$/.test(x.repliedBy))), '질문 · 답변: 학생 이름 없음 · 교관 익명');
  assert.ok(L.count > 0);
  const r = L.rows[0];
  // train/4 (학습용 검수 2026-11-20): 시연 표시 · 총점 · 최종 등급 · 익명 교관 · 미평가 null · 등급 차이
  assert.ok(r.synthetic && 'task' in r.synthetic && 'ai' in r.synthetic, '시연용 표시');
  assert.ok(Number.isInteger(r.first.total) && r.first.grade && 'capped' in r.first, '1차 총점 · 최종 등급');
  assert.match(r.first.grader, /^교관[0-9]+$/, '채점 교관 익명 번호');
  assert.ok(Object.values(r.first.common).every((v) => v === null || v === '양호' || v === '보완'), '공통 지표 미평가 = null');
  const withAi = L.rows.find((x) => x.agreement); if (withAi) assert.ok(withAi.agreement.every((x) => !x.compared || Number.isInteger(x.diff)), '등급 차이');
  assert.ok(L.tasks[r.task].rubric.hash, '루브릭 지문');
  // 재검수 2026-11-20: 2차는 1차와 다른 교관 · 치명적 오류 상한이 걸린 답안이 있다 · 이견 파일도 같은 익명 번호
  assert.ok(L.rows.filter((x) => x.second).every((x) => x.second.grader !== x.first.grader), '2차 채점자는 1차와 다르다');
  const byTask = {}; for (const x of L.rows) (byTask[x.task] ||= new Set()).add(x.first.grader);
  assert.ok(Object.values(byTask).every((g) => g.size === 1), '과제마다 1차 채점자는 출제 교관 한 명');
  assert.ok(L.rows.some((x) => x.first.capped), '상한 확인용 답안');
  const FB = (await call('GET', '/admin/data/ai-feedback', A)).body;
  assert.equal(FB.schema, 'mdmp-ai-feedback/2');
  assert.ok(FB.rows.every((x) => x.instructor.grader === null || /^교관[0-9]+$/.test(x.instructor.grader)), '이견 파일 교관도 익명 번호');
  const real = (await call('GET', '/admin/data/learn?real=1', A)).body;
  assert.ok(real.rows.every((x) => !x.synthetic.task && !x.synthetic.ai), '실제 데이터만');
  assert.ok(r.input.items.length > 0 && r.input.items.every((x) => x.label && x.text), '학생 답안 글');
  assert.ok(r.first.areas.length > 0 && 'comment' in r.first.areas[0], '영역 등급 · 단계 코멘트');
  for (const k of ['fatal', 'common', 'comment', 'learnCandidate', 'annotations']) assert.ok(k in r.first, k);
  assert.ok(L.rows.some((x) => x.ai === null) || L.rows.every((x) => x.ai), 'AI 없는 답안도 넣을 수 있다');
  const T = L.tasks[r.task];
  assert.ok(T.problem && T.rubric.areas.length === r.first.areas.length, '과제 문제지 · 채점 기준');
  assert.ok(!JSON.stringify(L).includes('"student"') && !/stu\d\d/.test(JSON.stringify(L.rows)), '학생 아이디 · 이름 없음');
  // D1 (2026-11-25): 평가 저장 때 연 단계의 AI 항목 판정 = 「동의」 · 이견 = 교관 판정 · 안 연 단계 = null (미확인)
  const I2 = (await call('POST', '/login', null, { serial: 'inst02', password: '1234' })).body.token;
  const qq = (await call('GET', '/tasks/2/queue', I2)).body.rows.find((x) => x.status === '완료' && x.ai === 'done');
  assert.equal((await call('PUT', `/submissions/${qq.id}/grade`, I2, { checkedTabs: [0] })).status, 200, '연 단계 기록');
  const fin = (await call('GET', `/submissions/${qq.id}`, I2)).body.grade;
  const row = (await call('GET', '/admin/data/learn?tasks=A-02', A)).body.rows.find((x) => x.answer === qq.code);
  for (const it of row.ai.items) {
    const x = (fin.itemNotes || {})[`${it.tab}|${it.item}`];
    assert.equal(it.instructor.verdict, x?.v || (it.tab === 0 ? '동의' : null), `${it.tab}단계 ${it.item}`);
  }
  assert.ok(row.ai.items.some((it) => it.tab === 0) && row.ai.items.some((it) => it.tab !== 0 && it.instructor.verdict === null), '연 단계만 동의 · 나머지 미확인');
  const G = (await call('GET', '/admin/data/layers/export', A)).body;
  assert.equal(G.schema, 'mdmp-layers/geojson-3');
  if (G.count) assert.ok('synthetic' in G.rows[0], '도식 레이어 시연용 표시');
  if (G.count) { const g = G.rows[0]; assert.ok('annotation' in g && 'aiDrawing' in g && 'comment' in g.grades[0]); assert.ok(g.task in G.keys); assert.match(g.layers[0].geojson.features[0].properties.mgrs[0], /^52[ST] [A-H][A-V] \d{5} \d{5}$/, '도형마다 MGRS (1 m)'); }
});
