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

// 적 편제 = 명령서의 적 + 주력 아래 교리 표준편제 (aetem doctrine_forest — 사용자 2026-11-19 「교리에 나오는 적 편제를 넣는거 아냐?」)
test('적 편제 교리 펼치기: 주력 연대 아래 지휘 줄기 끝까지 · 지원대대 한 단계 · 두 번 해도 그대로', async () => {
  const { expandDoctrine } = await import('../../shared/orbatDoctrine.js');
  const o = [{ unit: '제50보병사단', echelon: '사단', depth: 0, note: '상급' }, { unit: '151연대', echelon: '연대', depth: 1, note: '주력' }, { unit: '전차 중대', echelon: '중대', depth: 2, note: '복종변경 · 배속' }];
  const r = expandDoctrine(o);
  assert.ok(r.length > 15, '교리 줄');
  assert.deepEqual(r.slice(0, 3).map((x) => x.unit), ['제50보병사단', '151연대', '전차 중대'], '명령서 줄은 그대로 · 배속 뒤에');
  assert.ok(r.some((x) => x.unit === '소총소대' && x.depth === 4), '보병대대 → 보병중대 → 소총소대');
  assert.ok(r.some((x) => /포병중대/.test(x.unit) && x.source === 'doctrine'), '포병대대 한 단계');
  assert.deepEqual(expandDoctrine(r), r, '이미 교리 줄이 있으면 그대로');
});
