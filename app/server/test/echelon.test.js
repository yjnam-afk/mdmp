// 작전 부대 (중대 · 보병대대(증강) · 연대 — shared/echelon.js) 에 따라 갈리는 것 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」):
//   표 (echelonOf · orgDefault) · AI 지시문의 「○○급」 · 모범답안 질문의 예시 · 문제지 머리줄.
//   대대 과제 (보병대대(증강) · 빈 값 · 모르는 값) 는 전과 글자 하나 같아야 한다 — 바꾸기 전 문자열 (또는 그 지문) 을 여기 박아 견준다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MDMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-echelon-test-'));
process.env.MDMP_LLM_URL = ''; // 시험 중에 사내 AI 로 나가지 않게
const { ORG_DEFAULT } = await import('../../shared/mdmp.js');
const { UNITS, echelonOf, orgDefault, isBattalion } = await import('../../shared/echelon.js');
const { compareSystem, fatalSystem, unitLine } = await import('../src/grading/compare.js');
const { keyFillSystem, keyPrompts } = await import('../src/grading/keyFill.js');
const { placeSystem, sketchSystem, placeAsk } = await import('../src/grading/keyDraw.js');
const { problemText } = await import('../src/grading/ai.js');
const { enemySystem } = await import('../src/hq/enemyDraft.js');
const { ipbSystem } = await import('../src/hq/ipbDraft.js');

const BN = ['보병대대(증강)', '', null, undefined, '대대', 'u', '제1대대'];
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

test('작전 부대 표: 중대 · 대대 · 연대 — 모르는 값 · 빈 값은 대대', () => {
  assert.deepEqual(UNITS, ['중대', '보병대대(증강)', '연대']);
  const co = echelonOf('중대'), bn = echelonOf('보병대대(증강)'), rgt = echelonOf('연대');
  assert.deepEqual([co.key, co.self, co.sub, co.sub2, co.higher, co.code, co.subCode, co.hq, co.level], ['co', '중대', '소대', '분대', '대대', '15', '14', '중대본부', '중대급']);
  assert.deepEqual([bn.key, bn.self, bn.sub, bn.sub2, bn.higher, bn.code, bn.subCode, bn.hq, bn.level], ['bn', '대대', '중대', '소대', '연대', '16', '15', '대대본부', '대대급']);
  assert.deepEqual([rgt.key, rgt.self, rgt.sub, rgt.sub2, rgt.higher, rgt.code, rgt.subCode, rgt.hq, rgt.level], ['rgt', '연대', '대대', '중대', '사단', '17', '16', '연대본부', '연대급']);
  for (const u of BN) { assert.equal(echelonOf(u).key, 'bn', `「${u}」 = 대대`); assert.ok(isBattalion(u)); }
  assert.ok(!isBattalion('중대') && !isBattalion('연대'));
});

test('전투편성 기본 편성: 대대는 ORG_DEFAULT 그대로 · 중대는 소대 · 연대는 대대', () => {
  for (const u of BN) { assert.equal(orgDefault(u, 'atk'), ORG_DEFAULT.atk); assert.equal(orgDefault(u, 'def'), ORG_DEFAULT.def); }
  assert.equal(orgDefault('보병대대(증강)', '모름'), ORG_DEFAULT.atk, '모르는 유형 = 공격 (전과 같다)');
  for (const type of ['atk', 'def']) {
    const co = orgDefault('중대', type), rgt = orgDefault('연대', type);
    assert.deepEqual([co[0].name, co[0].echelon, co[0].hq, co[1].name, co[1].echelon], ['중대본부', '15', true, '1소대', '14']);
    assert.deepEqual([rgt[0].name, rgt[0].echelon, rgt[0].hq, rgt[1].name, rgt[1].echelon], ['연대본부', '17', true, '1대대', '16']);
    for (const L of [co, rgt]) { const ids = new Set(L.map((x) => x.id)); assert.ok(L.every((x) => x.parent === null || ids.has(x.parent)), '상위 부대가 목록에 있다'); }
  }
});

// 바꾸기 전 지시문 (2026-12-03 — 모듈 상수 SYSTEM 이던 글자 그대로)
const OLD = {
  // compare (AI 비교 지시문) 는 2026-12-03 에 「모범답안과 같은가」 → 「평가 기준에 비추어 타당한가」 로 바꿨다 (사용자 「타당한가가 맞아」) — 글자 고정은 풀고 아래에서 지금 글로 채운다.
  //   낱말 · 참고 답안 검사는 test/valid.test.js
  compare: null,
  fatal: '너는 한국군 대대급 MDMP 교육의 채점 보조다. 학생장교 답안 전체를 보고, 교관이 정한 치명적 오류 목록 가운데 이 답안에 실제로 해당하는 것만 고른다. '
    + '확실한 근거 (어느 단계의 무엇이 무엇과 어긋나는지) 가 있을 때만 고르고, 애매하면 고르지 않는다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).',
  keyFill: '너는 한국군 대대급 MDMP(군사의사결정과정) 교육의 교관 보조다. 문제지(상급부대 작전명령 · 적 상황 · 우리 부대 과업)를 읽고 '
    + '학생장교 답안을 채점할 기준이 되는 모범답안 초안을 쓴다. 문제지에 있는 부대 · 지명 · 좌표 · 시간을 그대로 쓰고, 없는 사실은 지어내지 않는다 '
    + '(필요하면 「가정:」 으로 표시). 한국군 교리 용어로 짧고 구체적으로, 개조식으로 쓴다. 값에는 항 번호나 칸 이름을 앞에 붙이지 않는다. '
    + '목록이 아닌 칸은 문자열 하나로 쓴다 (여러 줄은 줄바꿈). 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).',
  place: '너는 한국군 대대급 MDMP 교육의 교관 보조다. 작전개념에 맞게 부대를 놓을 곳을 목록에서만 고른다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).',
  sketch: '너는 한국군 대대급 MDMP 교육의 교관 보조다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).',
  placeAsk: '이 작전개념대로 우리 대대의 예하 부대를 지도에 놓는다. 놓을 곳은 아래 목록의 이름 중에서만 고른다 (목록에 없는 곳 금지):\n- 주방어지역\n- A고지\n\n'
    + '출력 형식 (JSON만):\n{"units":[{"name":"1중대","echelon":"중대","at":"놓을 곳 이름 그대로","role":"주방어 북측"}]}\n4~8개 (중대 · 예비 · 정찰 · 화기 등). echelon 은 중대 · 소대 · 대대 중 하나.',
  enemy: '너는 한국군 대대급 MDMP 교육의 교관 보조다. 교관이 학생장교에게 줄 「적 상황」 글의 초안을 쓴다. '
    + '상급부대 작전명령서 (적 상황 · 정보 부록) 와 적 부대 목록 · 적 편제 · 구역 정보를 근거로, 우리 부대 정면 수준에서 다시 정리해 쓴다. 자료에 없는 부대 · 지명 · 좌표 · 시각 · 장비는 지어내지 않는다 (장비 · 구경은 자료에 적힌 이름 그대로 — 예: 자료가 「122mm 자주포」 면 「122mm 곡사포」 라고 바꾸지 않는다). '
    + '명령서의 문장을 그대로 옮기지 않는다 — 명령서는 상급부대 전체의 적 상황이므로, 그 가운데 우리 부대 작전지역 · 관심지역에 걸리는 것을 골라 우리 부대 관점의 새 문장으로 쓴다 (발췌 금지). 한국군 교리 용어로 짧게, 개조식으로 쓴다. '
    + '예상 행동은 적 편제 · 배치 · 교리 (ATP 7-100.2) 로 추정한 것이며 문장 끝에 「(추정)」 을 붙인다. 반드시 JSON 객체만 출력한다 (설명 · 코드펜스 금지).',
  ipb: '너는 한국군 대대급 MDMP 교육의 교관 보조다. 교관이 학생장교에게 줄 문제지의 IPB (전장정보분석) 자료 초안을 쓴다. '
    + '주어진 자료에 있는 내용만 근거로 하고, 없는 지명 · 고지 번호 · 좌표 · 수치 · 시각은 지어내지 않는다 (모르면 빈 문자열). '
    + '한국군 교리 용어로 짧게, 개조식으로 쓴다. 반드시 JSON 객체만 출력한다 (설명 · 코드펜스 금지).'
};

test('AI 지시문: 대대 과제는 바꾸기 전 글자 그대로 · 중대 · 연대 과제는 「중대급 · 연대급」', () => {
  OLD.compare = compareSystem('보병대대(증강)');
  assert.match(OLD.compare, /^너는 한국군 대대급 MDMP/);
  OLD.fatal = fatalSystem('보병대대(증강)'); // 치명적 오류 지시문도 2026-12-03 검수에서 바뀌었다 (모범답안 없이 · 오류마다 뜻) — 제대 낱말만 바뀌는지 본다
  assert.match(OLD.fatal, /^너는 한국군 대대급 MDMP 교육의 채점 보조다/);
  const fns = { compare: compareSystem, fatal: fatalSystem, keyFill: keyFillSystem, place: placeSystem, sketch: sketchSystem, enemy: enemySystem, ipb: ipbSystem };
  for (const [k, fn] of Object.entries(fns)) {
    for (const u of BN) assert.equal(fn(u), OLD[k], `${k} · 작전 부대 「${u}」`);
    assert.equal(fn('중대'), OLD[k].replace('대대급', '중대급'), `${k} · 중대`);
    assert.equal(fn('연대'), OLD[k].replace('대대급', '연대급'), `${k} · 연대`);
  }
  for (const u of BN) assert.equal(placeAsk(u, ['주방어지역', 'A고지']), OLD.placeAsk);
  assert.match(placeAsk('중대', ['x']), /우리 중대의 예하 부대.*"name":"1소대","echelon":"소대".*echelon 은 소대 · 분대 · 중대 중 하나\.$/s);
  assert.match(placeAsk('연대', ['x']), /우리 연대의 예하 부대.*"name":"1대대","echelon":"대대".*echelon 은 대대 · 중대 · 연대 중 하나\.$/s);
});

test('모범답안 질문: 대대 과제는 전과 같은 글 (지문) · 중대 · 연대 과제는 예하 호칭이 바뀐다', () => {
  const a = { who: '대대는', when: 'D일 06:00', where: '목표 1', what: '공격', why: '측방 보호', essential: ['목표 1 확보'], intent: '의도' };
  const b = { concept: '개념', revised: '보완' };
  const d = { coas: ['1', '2'], rank: true, names: [], concepts: '방책 1: 개념\n방책 2: 대안' };
  // 바꾸기 전 keyFill.js 의 prompt1 · prompt2 · prompt3 가 같은 입력에 낸 글의 지문 (sha1 앞 16자 · 2026-12-03)
  const WAS = { atk: ['cdf9570a5c761eb6', 'ea620abbee4e8f95', '5d76268b29d01804'], def: ['95562562fd2cfadb', '137befa3f3a13f3e', '5d76268b29d01804'] };
  for (const def of [false, true]) for (const e of [echelonOf('보병대대(증강)'), echelonOf(''), undefined]) {
    const ctx = { def, problem: 'P', head: 'H', ...(e ? { e } : {}) };
    assert.deepEqual([sha(keyPrompts.prompt1(ctx)), sha(keyPrompts.prompt2(ctx, a)), sha(keyPrompts.prompt3(ctx, a, b, d))], WAS[def ? 'def' : 'atk']);
  }
  const bn3 = keyPrompts.prompt3({ def: true, problem: 'P', head: 'H', e: echelonOf('보병대대(증강)') }, a, b, d);
  assert.ok(bn3.endsWith('subTasks 는 우리 대대가 예하 중대 (1 · 2 · 3중대 · 화기중대 · 배속 부대 등) 에 주는 과업 — 줄마다 「부대: 과업」. 우리 대대 이름 (제1대대 등) 을 부대로 쓰지 말 것. 방책 1 의 작전의 틀 · 작전개념과 맞출 것.'));
  const rgt3 = keyPrompts.prompt3({ def: true, problem: 'P', head: 'H', e: echelonOf('연대') }, a, b, d);
  assert.ok(rgt3.includes('"subTasks":"1대대: 과업\\n2대대: 과업\\n3대대: 과업\\n…"'));
  assert.ok(rgt3.includes('우리 연대가 예하 대대 (') && rgt3.includes('우리 연대 이름 (제1연대 등) 을 부대로 쓰지 말 것'));
  assert.ok(!rgt3.includes('제1대대 등'), '연대 과제에서 「대대 이름을 부대로 쓰지 말 것」 이라 하지 않는다');
  const co2 = keyPrompts.prompt2({ def: false, problem: 'P', head: 'H', e: echelonOf('중대') }, a);
  assert.ok(co2.includes('own = 우리 중대의 가용 전투력 = 중대 편제') && co2.includes('보병 3개 소대') && co2.includes('(예: 「1소대: '));
  assert.ok(!co2.includes('우리 대대') && !co2.includes('보병 3개 중대'));
});

test('문제지 머리줄 「작전 부대: ○○ (○○급)」: 중대 · 연대 과제에만 — 대대 과제의 글은 전과 같다', () => {
  const t = { scenario: '상황', area: '도엽', hq_order: '상급부대 명령 글', hq_order_no: '제1호', enemy_info: '적', brief: '{}' };
  const was = '상황: 상황\n\n작전 지역: 도엽\n\n상급부대 계획 · 명령 (제1호):\n상급부대 명령 글\n\n적 상황:\n적';
  for (const u of BN) assert.equal(problemText({ ...t, unit: u }), was);
  assert.equal(problemText({ ...t, unit: '중대' }), `작전 부대: 중대 (중대급)\n\n${was}`);
  assert.equal(problemText({ ...t, unit: '연대' }), `작전 부대: 연대 (연대급)\n\n${was}`);
  assert.equal(problemText({ unit: '연대', brief: '{}' }), '', '빈 문제지는 빈 글 그대로 (「문제지가 비어 있습니다」)');
  // AI 비교 질문의 머리줄 (compare.js): 대대는 없음 · 문제지 글에 이미 있으면 또 쓰지 않는다
  for (const u of BN) assert.equal(unitLine({ unit: u, problem: '' }), '');
  assert.equal(unitLine({ unit: '중대', problem: '' }), '작전 부대: 중대 (중대급)\n');
  assert.equal(unitLine({ unit: '연대', problem: problemText({ ...t, unit: '연대' }) }), '');
});
