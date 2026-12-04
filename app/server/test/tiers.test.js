// 예시 답안 수준 (answerTiers — 사용자 2026-12-04 「예시 답안을 니가 똑같은 복사본으로 넣어서 그렇잖아」): 우수 · 보통 · 미흡이 실제로 다른 글이고, 시연용 판정이 그 차이를 따른다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MDMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-tiers-'));
const { stepsFor } = await import('../src/seed/seed.js');
const { tierSteps, tierOf } = await import('../src/seed/answerTiers.js');
const { aiCompare } = await import('../src/seed/answerVary.js');
const { answerItems, RUBRIC_DEFAULT } = await import('../../shared/mdmp.js');

const rng = (seed) => { let n = seed; return () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; }; };
const textOf = (st, def) => Object.fromEntries(answerItems(st, st.coa.coas, def).map((x) => [x.key, x.text]));

test('수준: 우수 · 보통 · 미흡 답안은 서로 다른 글 · 같은 수준 안에서도 답안마다 다르다', () => {
  for (const type of ['atk', 'def']) {
    const def = type === 'def', key = textOf(stepsFor(type, 0, 'full'), def);
    const make = (tier, k) => { const st = stepsFor(type, k, tier === 'poor' ? 'weak' : 'full'); const marks = tierSteps(st, type, k, tier, rng(k * 31 + 7)); return { st, marks, text: textOf(st, def) }; };
    const diff = (a) => Object.keys(key).filter((k) => a.text[k] !== key[k]).length;
    const g1 = make('good', 4), g2 = make('good', 5), m = make('mid', 6), p = make('poor', 7);
    assert.ok(diff(g1) >= 5, `${type} 우수 답안도 모범답안과 5칸 넘게 다르다 (${diff(g1)})`);
    assert.notDeepEqual(g1.text, g2.text, '같은 수준이라도 답안마다 다르다');
    assert.ok(Object.values(g1.marks).every((x) => x.verdict !== '미흡'), '우수 답안의 바꾼 글은 타당 (미흡 표시 없음)');
    assert.ok(Object.values(m.marks).filter((x) => x.verdict === '부분 충족').length >= 5, '보통 답안은 모호한 칸이 여럿');
    assert.ok(Object.values(p.marks).filter((x) => x.verdict === '미흡').length >= 3, '미흡 답안은 문제지와 어긋나는 칸이 셋 이상');
    assert.ok(Object.values(p.marks).some((x) => x.verdict === '누락'), '미흡 답안은 빈 칸이 있다');
    // 시연용 판정의 평균 등급: 우수 < 보통 < 미흡
    const rb = RUBRIC_DEFAULT[type], avg = (a, tier) => { const ai = aiCompare(type, a.st, stepsFor(type, 0, 'full', ['1']), tier === 'poor' ? 'weak' : 'full', rb, a.marks, 'x', { tier, rnd: rng(3) }); const gi = Object.values(ai.areas).map((x) => x.gradeIndex); return gi.reduce((x, y) => x + y, 0) / gi.length; };
    assert.ok(avg(g1, 'good') < avg(m, 'mid') && avg(m, 'mid') < avg(p, 'poor'), `${type} 시연용 AI 등급이 수준 차례대로`);
  }
});

test('수준 정하기: 시드 교관 등급대와 같은 규칙 · 방어 답안의 임무 목적은 방어 목적', () => {
  assert.equal(tierOf('weak', 1), 'poor'); assert.equal(tierOf('full', 4), 'good'); assert.equal(tierOf('full', 5), 'good'); assert.equal(tierOf('full', 6), 'mid');
  assert.equal(stepsFor('def', 1, 'full').msn.why, '주방어지역을 확보');
  assert.equal(stepsFor('atk', 1, 'full').msn.why, '사단 주공의 북쪽 측방을 보호');
});
