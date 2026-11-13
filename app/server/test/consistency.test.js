// 학생 화면 · AI 비교 글 · 교관 보기가 같은 규칙으로 읽는가 (코드 점검 2026-11-13 — 화면마다 규칙이 달라 서로 다른 방책 · 우선순위를 봤다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerItems, decRank, decTotal, approvedCoa, mainCoaOf, ordConcept } from '../../shared/mdmp.js';

const item = (steps, key) => answerItems(steps, ['1', '2'], false).find((x) => x.key === key)?.text || '';

test('방책비교: 방법을 안 고르면 순위법 · 총계 = Σ 가중치 × 값 (학생 화면과 같게)', () => {
  assert.equal(decRank({}), true);
  assert.equal(decRank({ method: 'score' }), false);
  const crit = [{ name: '기습', w: 60, vals: { 1: 1, 2: 2 } }, { name: '집중', w: 40, vals: { 1: 2, 2: 1 } }];
  assert.equal(decTotal(crit, '1'), 140);
  assert.equal(decTotal(crit, '2'), 160);
  // 순위법 (기본) — 총계가 작은 방책 1 이 1순위
  const t = item({ dec: { crit } }, 'dec.total');
  assert.match(t, /방책 1: 140 \(1순위\)/);
  assert.match(t, /방책 2: 160 \(2순위\)/);
  assert.match(item({ dec: { crit } }, 'dec.crit'), /^순위법 · 기습 \(가중치 60\)/);
  // 점수법 — 큰 쪽이 1순위
  assert.match(item({ dec: { method: 'score', crit } }, 'dec.total'), /방책 2: 160 \(1순위\)/);
});

test('승인 방책: 칩 → 결심 글 → 건의 → 분석 방책 (모든 화면 같은 규칙)', () => {
  assert.equal(approvedCoa({ approved: '2', decision: '방책 1 승인' }, ['1', '2']), '2');
  assert.equal(approvedCoa({ decision: '방책 2 로 결심' }, ['1', '2']), '2');
  assert.equal(approvedCoa({ decision: '방책 9' }, ['1', '2']), null, '없는 방책 번호는 아님');
  assert.equal(approvedCoa({}, ['1', '2']), null);
  assert.equal(mainCoaOf({ dec: { approved: '2', decision: '방책 1' } }), '2', '칩이 결심 글보다 먼저');
  assert.equal(mainCoaOf({ dec: { recommend: '방책 2 건의' } }), '2');
  assert.equal(mainCoaOf({ war: { coa: '3' }, coa: { coas: ['1', '2', '3'] } }), '3');
  assert.equal(mainCoaOf({ coa: { coas: ['2', '3'] } }), '2', '아무것도 없으면 첫 방책');
  assert.equal(mainCoaOf({}, null, '4'), '4');
});

test('7단계 작전개념: 문서에서 뽑은 한 덩어리는 구성요소로 쪼개지 않는다', () => {
  assert.deepEqual(ordConcept(['전체 작전개념', '', ''], ['적지종심', '근접', '후방']), [[null, '전체 작전개념']]);
  assert.deepEqual(ordConcept(['가', '나', ''], ['적지종심', '근접', '후방']), [['적지종심', '가'], ['근접', '나'], ['후방', '']]);
  assert.deepEqual(ordConcept(['', '', '']), []);
  const t = item({ ord: { concept: ['1단계 돌파 후 2단계 목표 확보', '', ''] } }, 'ord.concept');
  assert.equal(t, '1단계 돌파 후 2단계 목표 확보');
  assert.doesNotMatch(t, /미기재/);
});
