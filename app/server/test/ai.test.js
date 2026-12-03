// AI 판정 · 답안 항목 규칙 (AI 점검 · QA 2026-11-18 에서 찾은 것 — 다시 생기면 여기서 실패한다)
//   판정 말 정리 · 가중치 충돌 · 고르기만 하고 안 쓰이던 칸 (워게임 설정 · 전술임무과업) · 도/서식 비교 글 (최위험 판 · 편성 지휘관)
//   · 모범답안이 바뀌면 그 과제의 AI 판정을 다시 대기열에 (keyTouched)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MDMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-ai-test-'));
process.env.MDMP_LLM_URL = ''; // 시험 중에 사내 AI 로 나가지 않게
const { answerItems, itemWeight, RUBRIC_DEFAULT, WAR_METHODS } = await import('../../shared/mdmp.js');
const { verdictOf } = await import('../src/grading/compare.js');
const { drawingItems } = await import('../src/grading/drawText.js');

test('AI 판정 말: 「부분 충족」 · 「미충족」 · 옛 낱말 (일치 · 부분 일치 · 불일치) 도 네 가지로 읽는다', () => {
  // 2026-12-03 — 판정 낱말 = 충족 · 부분 충족 · 미흡 · 누락 (사용자 「모범답안과 같은가가 아냐. 타당한가가 맞아」)
  assert.equal(verdictOf('충족'), '충족');
  assert.equal(verdictOf('부분 충족'), '부분 충족');
  assert.equal(verdictOf('부분충족'), '부분 충족');
  assert.equal(verdictOf('미충족'), '미흡', '「충족」 에 먼저 걸리지 않는다');
  assert.equal(verdictOf('미흡'), '미흡');
  assert.equal(verdictOf('누락'), '누락');
  assert.equal(verdictOf('일치'), '충족');
  assert.equal(verdictOf('부분 일치'), '부분 충족');
  assert.equal(verdictOf('불일치'), '미흡');
  assert.equal(verdictOf('상이'), '미흡');
  assert.equal(verdictOf('부적합'), '미흡');
  assert.equal(verdictOf('미기재'), '누락');
  assert.equal(verdictOf(''), null);
  assert.equal(verdictOf('모름'), null);
});

test('통합전투력운용도표 (칸 수만 세는 표) 는 가중치 0 — AI 비교 · 등급에 안 들어간다', () => {
  assert.equal(itemWeight(RUBRIC_DEFAULT.def, 'war.sync'), 0);
  assert.equal(itemWeight(RUBRIC_DEFAULT.def, 'war.rows.1.0'), 2);
});

test('워게임 설정 (분석 방법 · 적 방책) 과 전술임무과업 · 과업 목적이 답안 항목에 들어간다', () => {
  const items = answerItems({ war: { method: 2, enemyCoa: 1 }, msn: { tmtName: '고수', tmtPurpose: '사단 주공의 측방 보호' } }, ['1'], true);
  const setup = items.find((x) => x.key === 'war.setup');
  assert.ok(setup && setup.text.includes(WAR_METHODS[2]) && setup.text.includes('최위험'), '워게임 설정');
  const tmt = items.find((x) => x.key === 'msn.tmt');
  assert.ok(tmt && tmt.text.includes('고수') && tmt.text.includes('측방 보호'), '전술임무과업');
  // 방어 기본값 = 국면별 (화면 Wargame.jsx 와 같은 규칙)
  assert.ok(answerItems({}, ['1'], true).find((x) => x.key === 'war.setup').text.includes('국면별'));
});

test('도/서식 비교 글: 최위험 적 방책 판 · 공통 편성 · 편성의 지휘관 · 병력', () => {
  const shape = (id, label) => ({ id, type: 'arrow', points: [[128.2, 37.9], [128.21, 37.91]], label: { text: label } });
  const overlays = [{ layer: 'enemyW', coa: 'common', version: 1, id: 1, shapes: [shape('w1', '적 주공 (접근로 B)')] }];
  const orgs = [{ coa: 'common', version: 1, units: [{ id: 'u1', name: '1중대', cmd: '김 대위', strength: '보병 120명' }] }];
  const items = drawingItems({ coa: { coas: ['1'] }, dec: { approved: '1' } }, overlays, orgs);
  assert.ok(items.find((x) => x.key === 'draw.enemyW')?.text.includes('접근로 B'), '최위험 판');
  const org = items.find((x) => x.key === 'draw.org')?.text || '';
  assert.ok(org.includes('김 대위') && org.includes('보병 120명'), '공통 편성 · 지휘관 · 병력');
});

test('모범답안이 바뀌면 그 과제의 제출 답안 AI 판정을 2분 뒤 다시 (keyTouched)', async () => {
  const { run, one } = await import('../src/db.js');
  const { keyTouched } = await import('../src/answers/model.js');
  run("INSERT INTO users (id, serial, name, role, pw, created_at, updated_at) VALUES (9001, 'qa01', 'QA', 'student', 'x', 'now', 'now')");
  run("INSERT INTO tasks (id, code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, created_at) VALUES (9001, 'Q-1', 'QA', 'def', 's', 'u', 180, '', '', '', '', '', '', '{}', 'now')");
  run("INSERT INTO submissions (id, task_id, student_id, code, status, started_at, updated_at) VALUES (9001, 9001, 9001, '001', 'submitted', 'now', 'now')");
  run("INSERT INTO ai_jobs (submission_id, state, tries, created_at, updated_at) VALUES (9001, 'done', 3, 'now', 'now')");
  keyTouched(9001);
  const j = one('SELECT * FROM ai_jobs WHERE submission_id = 9001');
  assert.equal(j.state, 'queued');
  assert.equal(j.tries, 0);
  assert.ok(Date.parse(j.next_at) > Date.now() + 60000, '바로 말고 2분 뒤 (자동 저장마다 돌지 않게)');
});

// AI 응답 JSON 바로잡기 (사용자 2026-11-19 「ai 채우기 실패」 — 글 안 따옴표 「"가"접근로」 로 JSON 이 깨졌다)
test('깨진 AI 응답: 글 안 따옴표 · 글 안 줄바꿈 · 끝 쉼표를 바로잡아 읽는다', async () => {
  const { parseJSON } = await import('../src/grading/compare.js');
  assert.deepEqual(parseJSON('```json\n{"cells":["1중대: 적 "가"접근로 차단","2중대"],"concept":"줄1\n줄2","x":1,}\n```'),
    { cells: ['1중대: 적 "가"접근로 차단', '2중대'], concept: '줄1\n줄2', x: 1 });
  assert.deepEqual(parseJSON('{"a":"정상","b":[1,2]}'), { a: '정상', b: [1, 2] });
  assert.throws(() => parseJSON('응답 없음'));
});

// 재검수 2026-11-20: AI 오류는 연결이 꺼졌을 때만 한국어였다 — 시간 초과 · 연결 실패 · 영문 원문도 한국어로
test('AI 오류 문구는 한국어', async () => {
  const { aiMsg, LLM_DOWN } = await import('../src/grading/compare.js');
  const timeout = new Error('The operation was aborted due to timeout'); timeout.name = 'TimeoutError';
  assert.match(aiMsg(timeout), /2분/);
  assert.equal(aiMsg(new TypeError('fetch failed')), LLM_DOWN);
  assert.equal(aiMsg(new Error('사내 AI 응답 오류 (500)')), '사내 AI 응답 오류 (500)');
  const orig = console.error; console.error = () => {};
  try { assert.match(aiMsg(new SyntaxError('Unexpected token < in JSON at position 0')), /^AI 처리 중 오류/); } finally { console.error = orig; }
});
