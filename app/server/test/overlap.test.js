// 적 상황 AI 초안의 명령서 겹침 거르기 (hq/overlap.js): 명령서 문장을 옮긴 줄은 걸리고, 부대 이름 하나 겹친 새 문장은 통과
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grams, copied } from '../src/hq/overlap.js';

const order = '1. 상황 가. 적군: 적 제50보병사단 151연대는 현 접촉선 일대에서 축차 방어진지를 편성하고 있으며, 예비 1개 대대는 북쪽 고지군에 위치한다.';
const g = grams(order);

test('명령서 문장을 그대로 · 띄어쓰기만 바꿔 옮기면 걸린다', () => {
  assert.equal(copied('적 제50보병사단 151연대는 현 접촉선 일대에서 축차 방어진지를 편성하고 있으며', g), true);
  assert.equal(copied('적제50보병사단151연대는 현접촉선 일대에서 축차방어진지를 편성', g), true);
});
test('부대 이름만 같은 새 문장은 통과', () => {
  assert.equal(copied('적 151연대 예하 보병중대가 남서쪽 약 2km 지점에서 전차 지원 아래 역습할 가능성 (추정)', g), false);
});
test('아주 짧은 줄은 판단하지 않는다', () => {
  assert.equal(copied('적 151연대', g), false);
});
