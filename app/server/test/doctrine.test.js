// 참고 교범 찾기 (grading/doctrine.js — aetem 조항 카드): 단계마다 맞는 교범에서 · 같은 입력이면 같은 조항
import test from 'node:test';
import assert from 'node:assert/strict';
import { refsFor, refsText } from '../src/grading/doctrine.js';

test('단계마다 그 단계 교범에서 고른다 (계획 수립 = FM 5-0 · ATP 5-0.2-1)', () => {
  for (const st of ['rcv', 'msn', 'dec']) assert.ok(refsFor(st, true).some((r) => ['FM 5-0', 'ATP 5-0.2-1'].includes(r.b)), st);
  assert.ok(refsFor('dec', false).some((r) => /평가기준|가중치/.test(r.ko)), '5단계 = 평가기준 · 가중치');
  assert.ok(refsFor('coa', true).some((r) => /방어/.test(r.ko)), '방어 과제의 방책수립에는 방어 조항');
});
test('같은 과제 · 단계면 같은 조항 · 글에는 출처가 붙는다', () => {
  assert.deepEqual(refsFor('war', false), refsFor('war', false));
  assert.match(refsText(refsFor('ord', true)), /^참고 교범[\s\S]*\[(FM|ATP) [\d.-]+ [\w.-]+\]/);
  assert.deepEqual(refsFor('없는단계', true), []);
});
