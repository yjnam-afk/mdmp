// 타당성 채점 · 배포 시점 루브릭 (사용자 2026-12-03):
//   D1 「모범답안은 참고사항이고. 다양한 답안지가 나올 수 있는거 아냐? 이거 객관식이 아니잖아.」 · 「내가 원하는것도 모범답안과 같은가가 아냐. 타당한가가 맞아」
//      — 항목 종류 표가 모든 채점 항목을 덮는다 · 옛 판정 낱말 읽기 · 지시문의 참고 답안 · 모범답안 없이도 돈다
//   D2 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」 — 배포한 과제의 루브릭은 켤 때 옮기기가 건드리지 않는다 (출제 중인 과제는 전처럼 옮긴다)
//      (교관 편집 409 · 배포할 때 굳히기 · 되돌리면 풀기는 test/api.test.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MDMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-valid-test-'));
process.env.MDMP_LLM_URL = ''; // 시험 중에 사내 AI 로 나가지 않게
const M = await import('../../shared/mdmp.js');
const { answerItems, weightItems, itemBase, itemWeight, itemKind, ITEM_KIND, KIND_NAME, ITEM_WEIGHT_DEFAULT, ITEM_WEIGHT_ZERO, RUBRIC_DEFAULT, VERDICTS, VERDICT_SCORE, VERDICT_CORE_CAP, verdictScoring, verdictNew, verdictGrade, verdictCounts, verdictReason, aiResultNew, learnPoints,
  freezeRubric, unfreezeRubric, cleanRubric, rubricEval, orderEvalGraded, RUBRIC_OLD_SETS, RUBRIC_W, RUBRIC_W_OLD, ORDER_RUBRIC_OLD, RUBRIC_LEVELS_OLD, AI_PROMPT_VERSION, STUDENT_LAYERS } = M;
const { compareAnswer, compareSystem, userPrompt, priorItems, verdictOf, PROMPT_VERSION, REF_NAME, NO_EVIDENCE, fatalSystem, fatalPrompt, FATAL_DEF, marksVerdict, sheetVerdict } = await import('../src/grading/compare.js');
const { problemText, problemRev, ipbText, ipbTabText, oursTasks, IPB_LABEL, CUT_NOTE, PROBLEM_MAX } = await import('../src/grading/problem.js');
const { rubricOut, taskRow } = await import('../src/tasks/model.js');
const { drawingItems } = await import('../src/grading/drawText.js');
const { one, run, J, P, now } = await import('../src/db.js');
const { setupRubricTemplates, order7, levels16, toDefault1203, freezePublished } = await import('../src/grading/rubrics.js');
const { rubricHash } = await import('../src/grading/ai.js');

// 답이 다 찬 학생 답안 (방책 둘 · 기록표 · 표제 포함)
const full = () => ({
  rcv: { guide: '병행계획 · 1/3 시간 사용', tRecv: 'D-1일 09:00', tH: 'D일 18:00', wnoMission: '대대는 D일 18:00까지 방어 준비 완료', wnoOrder: '진지 점령 준비' },
  msn: { tasks: [{ text: '주방어지역 확보', kind: '명시', essential: true }, { text: '경계부대 수용', kind: '추정' }], tmtName: '방어', tmtPurpose: '여단 종심 보호', must: 'FEBA 고수', mustNot: '통제선 청룡 이남 사전 철수 금지', facts: '적 1개 연대 공격 예상',
    who: '대대는', when: 'D일 18:00', where: '주방어지역', what: '방어', why: '여단 종심 보호', problem: '접근로 A 차단', intent: '적 주공을 EA 1에서 격멸', guide2: '방책 2개', ccir: '적 주공 방향 / 아 예비대 위치' },
  coa: { coas: ['1', '2'], cp: [{ own: '보병 3개 중대', enemy: '보병 6개 중대', ratio: '1 : 2', eval: '열세' }], cells: { 1: ['경계', '주방어', '후방'], 2: ['경계', '주방어', '후방'] }, concept: { 1: '2중대 접근로 A 차단, 3중대 역습', 2: '종심 방어' } },
  war: { rows: { 1: [{ time: 'H+1', own: '경계부대 철수', enemy: '추격', counter: '화력 차단' }] }, revised: { 1: '철수 통제선 추가' } },
  dec: { pros: { 1: { pro: '집중', con: '측방 취약' }, 2: { pro: '융통성', con: '분산' } }, crit: [{ name: '임무 달성', w: 3, vals: { 1: '3', 2: '2' } }], recommend: '방책 1 — 임무 달성에 유리', approved: '1', decision: '방책 1 승인 · 역습 조건: 적 주공 EA 1 진입', adjust: '철수 통제선 청룡 추가' },
  ord: { head: '3급 비밀 · 제1보병대대 · 작전명령 제1호', mission: '대대는 D일 18:00 주방어지역에서 방어한다', intent: '적 주공 격멸', keytasks: '접근로 A 차단', endstate: 'FEBA 유지', concept: '2중대 주방어, 3중대 역습', subTasks: '1중대 경계, 2중대 주방어', coord: '통제선 청룡', sustain: '보급 · 정비 · 의무', c2: '주지휘소 123고지' }
});
const task = { code: 'D-T1', title: '시험', type: 'def', unit: '보병대대(증강)' };

test('항목 종류 표가 모든 채점 항목을 덮는다 (answerItems · 도/서식 층 · 가중치 표)', () => {
  const keys = new Set();
  for (const def of [false, true]) {
    for (const x of answerItems(full(), ['1', '2', '3'], def)) keys.add(itemBase(x.key));
    for (const x of answerItems({}, ['1'], def)) keys.add(itemBase(x.key)); // 빈 답안의 자리 표시 항목 (war.rows · war.revised)
    for (const x of answerItems({ war: { etc: { 1: [{ title: 'x', text: 'y' }] } }, ord: { doc: {} } }, ['1'], def)) keys.add(itemBase(x.key));
    for (const x of weightItems(def)) keys.add(x.base);
  }
  for (const l of STUDENT_LAYERS) keys.add(`draw.${l.key}`);
  for (const x of drawingItems({}, [], [])) keys.add(itemBase(x.key));
  for (const k of Object.keys(ITEM_WEIGHT_DEFAULT)) keys.add(k);
  const miss = [...keys].filter((k) => !ITEM_KIND[k]);
  assert.deepEqual(miss, [], '종류가 없는 항목');
  for (const [k, v] of Object.entries(ITEM_KIND)) {
    assert.ok(v[0] in KIND_NAME, k);
    assert.equal(v[0] === 'none', ITEM_WEIGHT_ZERO.includes(k), `${k}: 채점하지 않는 항목 = 가중치 0`);
    if (v[0] !== 'none') assert.ok(v[1].length > 5, `${k}: 기준 한 줄`);
  }
  assert.deepEqual(itemKind(null, 'coa.concept.2')[0], 'judge');
  assert.deepEqual(itemKind(null, 'rcv.time')[0], 'fact');
  assert.deepEqual(itemKind(null, 'ord.head')[0], 'form');
  assert.deepEqual(itemKind({ pub: { kind: { 'rcv.time': ['judge', '굳힌 기준'] } } }, 'rcv.time'), ['judge', '굳힌 기준'], '배포할 때 굳힌 표가 먼저');
});

test('판정 낱말: 충족 · 부분 충족 · 미흡 · 누락 — 옛 낱말로 저장된 판정은 읽을 때 옮긴다 (점수 같음) · 부분 충족 = B 대역 · 핵심 항목 미흡 = C 상한', () => {
  assert.deepEqual(VERDICTS, ['충족', '부분 충족', '미흡', '누락']);
  assert.deepEqual(['일치', '부분', '상이', '누락', '충족', '부분 충족', '미흡', '엉뚱', undefined].map(verdictNew), ['충족', '부분 충족', '미흡', '누락', '충족', '부분 충족', '미흡', '', '']);
  // 지시문 · 루브릭은 「B 수준 = 부분 충족」 — 전부 부분 충족이면 B 여야 한다 (0.5 일 때는 50% = F 였다 · 검수 2026-12-03)
  assert.deepEqual(VERDICT_SCORE, { '충족': 1, '부분 충족': 0.84, '미흡': 0, '누락': 0 });
  assert.equal(verdictGrade([{ key: 'dec.decision', verdict: '부분 충족' }, { key: 'dec.adjust', verdict: '부분 충족' }], RUBRIC_DEFAULT.def).gradeIndex, 3, '전부 부분 충족 = B');
  const rb = RUBRIC_DEFAULT.def;
  const oldItems = [{ key: 'msn.essential', verdict: '일치' }, { key: 'msn.mission', verdict: '부분' }, { key: 'msn.intent', verdict: '상이' }, { key: 'msn.ccir', verdict: '누락' }];
  const newItems = oldItems.map((x) => ({ ...x, verdict: verdictNew(x.verdict) }));
  const a = verdictGrade(oldItems, rb), b = verdictGrade(newItems, rb);
  assert.deepEqual(a, b);
  assert.deepEqual(a.counts, { '충족': 1, '부분 충족': 1, '미흡': 1, '누락': 1 });
  assert.equal(a.pct, Math.round(((3 + 3 * 0.84) / (3 + 3 + 2 + 1)) * 100)); assert.deepEqual(a.capped, []);
  // 핵심 항목 (가중치 3) 이 미흡 · 누락이면 다른 항목이 다 충족이어도 C 를 넘지 못한다 — 득점 % 는 그대로
  const ok = ['msn.essential', 'msn.specified', 'msn.must', 'msn.mustNot', 'msn.intent', 'msn.facts', 'msn.ccir'].map((key) => ({ key, verdict: '충족' }));
  const capd = verdictGrade([...ok, { key: 'msn.mission', verdict: '미흡' }], rb);
  assert.equal(VERDICT_CORE_CAP, 'C'); assert.ok(capd.pct >= 78, '득점은 합격선 위'); assert.equal(capd.gradeIndex, 5, 'C 상한'); assert.deepEqual(capd.capped, ['msn.mission']);
  assert.equal(verdictGrade([...ok, { key: 'msn.mission', verdict: '부분 충족' }], rb).gradeIndex < 5, true, '부분 충족은 상한이 아니다');
  assert.deepEqual(verdictGrade([...ok, { key: 'msn.problem', verdict: '미흡' }], rb).capped, [], '핵심이 아닌 항목은 상한이 아니다');
  // 배포할 때 굳힌 환산 (pub.score) 이 먼저 — 나중에 기본값을 바꿔도 그 과제는 그대로
  const frozen = { ...rb, pub: { score: { v: { '충족': 1, '부분 충족': 0.5, '미흡': 0, '누락': 0 }, coreCap: '' } } };
  assert.equal(verdictGrade([{ key: 'dec.decision', verdict: '부분 충족' }], frozen).pct, 50); assert.equal(verdictGrade([...ok, { key: 'msn.mission', verdict: '미흡' }], frozen).capped.length, 0);
  assert.deepEqual(verdictScoring(rb).v, VERDICT_SCORE);
  // 교관이 채점 기준에 적은 환산 (rubric.score — 사용자 2026-12-04 「채점 기준에 적도록」): 부분 충족 점수 · 핵심 항목 상한 · 배포하면 그 값으로 굳는다
  const mine = { ...rb, score: { partial: 50, coreCap: '' } };
  assert.equal(verdictGrade([{ key: 'dec.decision', verdict: '부분 충족' }], mine).pct, 50); assert.equal(verdictGrade([...ok, { key: 'msn.mission', verdict: '미흡' }], mine).capped.length, 0);
  assert.deepEqual(freezeRubric(mine, 'def', 'x').pub.score, { v: { ...VERDICT_SCORE, '부분 충족': 0.5 }, coreCap: '' });
  assert.deepEqual(cleanRubric({ ...RUBRIC_DEFAULT.def, score: { partial: 70, coreCap: 'D' } }).rubric.score, { partial: 70, coreCap: 'D' });
  assert.deepEqual(cleanRubric({ ...RUBRIC_DEFAULT.def, score: { partial: 'x', coreCap: 'Z' } }).rubric.score, { partial: 84, coreCap: 'C' }, '이상한 값은 기본값');
  assert.equal(cleanRubric(RUBRIC_DEFAULT.def).rubric.score, undefined, '적지 않으면 기본값 (저장하지 않음)');
  assert.deepEqual(verdictCounts({ '일치': 3, '부분': 1, '누락': 2, '상이': 4 }), { '충족': 3, '부분 충족': 1, '미흡': 4, '누락': 2 });
  assert.equal(verdictReason('가중 득점 80% (일치 3 · 부분 1 · 누락 0 · 상이 2) — 요약'), '가중 득점 80% (충족 3 · 부분 충족 1 · 미흡 2 · 누락 0) — 요약');
  const ai = aiResultNew({ model: 'gemma', items: [{ tab: 1, item: '임무진술', verdict: '상이', note: 'x' }], areas: { 1: { grade: 'B', counts: { '일치': 1, '부분': 0, '누락': 0, '상이': 1 }, reason: '가중 득점 50% (일치 1 · 부분 0 · 누락 0 · 상이 1)' } } });
  assert.equal(ai.items[0].verdict, '미흡'); assert.equal(ai.areas[1].counts['미흡'], 1); assert.match(ai.areas[1].reason, /충족 1 · 부분 충족 0 · 미흡 1 · 누락 0/);
  // 학습 포인트도 옛 낱말을 같이 센다
  const lp = (v) => learnPoints('def', { items: [{ key: 'msn.essential', verdict: v }, { key: 'msn.mission', verdict: v }], common: {}, tags: [] }, false);
  assert.deepEqual(lp('일치'), lp('충족')); assert.deepEqual(lp('충족'), ['임무분석']);
});

test('지시문: 모범답안은 「참고 답안 (가능한 답의 한 예 — 달라도 감점 사유가 아님)」 · 「같은가」 를 묻지 않는다', () => {
  assert.equal(PROMPT_VERSION, AI_PROMPT_VERSION); assert.match(PROMPT_VERSION, /^valid\//);
  const sys = compareSystem('보병대대(증강)');
  assert.match(sys, /평가 기준에 비추어 타당한지/);
  assert.match(sys, /참고 답안과 다르다 · 참고 답안에 있는 것이 없다는 것은 감점 사유가 아니/);
  assert.match(sys, /참고 답안과 전혀 달라도 충족/);
  assert.match(sys, /〔사실〕[^\n]*문제지와만 대조한다\. 문제지와 다르면 미흡/);
  // 검수 2026-12-03 에서 드러난 통로를 막는 문장들: 문제지에 없는 사실 · 목록 세기 · 요소 · 건의하지 않은 방책 · IPB · 그림에서 빠졌다고 할 수 있는 것
  assert.ok(!sys.includes('참고 답안의 값을 문제지에서 옮긴 값으로'), '참고 답안이 사실의 기준이 되는 문장은 없다');
  assert.match(sys, /문제지에 없음 — 교관 확인:[^\n]*판정은 부분 충족이다/); assert.match(sys, /임무진술 · 「2. 임무」 는 다섯 요소를 하나씩 본다/);
  assert.match(sys, /목록 항목[^\n]*하나씩 세어 대조[^\n]*문제지 n개 중 m개/);
  assert.match(sys, /충족은 항목 기준에 적힌 요소가 모두 있을 때만/);
  assert.match(sys, /건의 · 승인하지 않은 방책을 다른 방책보다 못하다는 이유로 낮추지 않는다/);
  assert.match(sys, /IPB\) 은 교관이 준 자료이고 채점 대상이 아니다/);
  assert.match(sys, /빠졌다고 짚을 수 있는 것은 문제지에 이름이 나온[^\n]*학생 자신의 작전개념/);
  assert.match(sys, /핵심 항목.*충족으로 판정하려면.*note 에 한 구절/s);
  for (const old of ['답안지(모범답안)와 학생장교의 답안을 항목별로 비교', '답안지와 다른 내용', '상이가 아니라 부분', '답안지에 있는데 학생에게 없는', '일치면 빈 문자열']) assert.ok(!sys.includes(old), `옛 지시: ${old}`);
  assert.equal(REF_NAME, '참고 답안 (가능한 답의 한 예 — 달라도 감점 사유가 아님)');
  const rb = RUBRIC_DEFAULT.def;
  const items = [{ label: '최초 시간사용계획', key: 'rcv.time', w: 2, kind: itemKind(rb, 'rcv.time'), stu: 'H시 D일 20:00', ref: 'H시 D일 18:00' },
    { label: '작전개념 (방책 1)', key: 'coa.concept.1', w: 3, kind: itemKind(rb, 'coa.concept.1'), stu: '종심 방어', ref: '' }];
  const u = userPrompt({ ...task, problem: '상급부대 명령: 방어 준비 완료 D일 18:00', area: rb.areas[0], prior: ['- [임무진술] 대대는 …'], evalRows: [] }, 0, items);
  assert.match(u, /1\. \[최초 시간사용계획\] 〔사실〕 — 기준: /);
  assert.match(u, /2\. \[작전개념 \(방책 1\)\] 〔판단〕 \(핵심 항목\)/);
  assert.ok(u.includes(REF_NAME + ':\n1. [최초 시간사용계획] H시 D일 18:00'));
  assert.ok(!/답안지:/.test(u) && !u.includes('일치'), '학생 답 옆에 답안지를 짝으로 두지 않는다 · 옛 낱말 없음');
  assert.match(u, /학생의 앞 단계 답 \(정합성 확인용/);
  assert.match(u, /"verdict":"충족\|부분 충족\|미흡\|누락"/);
  // 7단계: 명령 평가표의 채점하는 본문 줄 (IPB 줄은 없다)
  const ev = rubricEval(rb, 'def');
  assert.equal(ev.length, orderEvalGraded('def').rows.length); assert.equal(ev.reduce((n, r) => n + r.pts, 0), 90);
  assert.ok(!ev.some((r) => ['관심/작전지역', '지형', '기상'].includes(r.item)) && !ev.some((r) => /민간요소/.test(r.text)));
  const u7 = userPrompt({ ...task, problem: 'x', area: rb.areas[6], prior: [], evalRows: ev }, 6, [{ label: '표제', key: 'ord.head', w: 1, kind: itemKind(rb, 'ord.head'), stu: 'x', ref: '' }]);
  assert.match(u7, /명령 평가표 \(7단계의 기준/); assert.match(u7, /- \[머릿글\] \(10점\)/); assert.match(u7, /- \[실시 · 작전개념\] \(3점\)/);
  assert.ok(!u7.includes('대대의 관심지역과 작전지역을 명확히 식별'));
  assert.match(u7, /\(참고 답안 없음 — /);
});

test('모범답안이 없어도 AI 비교가 돈다 (기준 · 문제지만으로) — 가짜 AI', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full();
  steps.msn.ccir = ''; // 비워 둔 글 항목 → 누락
  const asked = [];
  const ask = async (system, user) => {
    asked.push({ system, user });
    if (/치명적 오류 목록/.test(user)) return JSON.stringify({ fatal: [{ name: rubric.fatal[0], note: '근거' }, { name: '없는 이름', note: 'x' }] });
    const labels = [...user.split('\n항목 (학생 답안):\n')[1].split('\n(참고 답안 없음')[0].matchAll(/^\d+\. \[(.+?)\] 〔/gm)].map((m) => m[1]);
    // 임무진술 (핵심) 은 근거 없이 충족 · 건의 방책은 「부분 충족」 · 나머지는 근거와 함께 충족 · 비워 둔 CCIR 도 충족이라 우긴다
    return JSON.stringify({ items: labels.map((l) => ({ item: l, verdict: l === '건의 방책 · 근거' ? '부분 충족' : '충족', note: l === '임무진술' ? '' : l === '건의 방책 · 근거' ? '건의 근거에 받아들이는 위험이 없음' : '문제지의 방어 준비 완료 시각과 같음' })), summary: '수준 기준 A 를 대부분 채움' });
  };
  const r = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: null, keyDraw: null, problem: '상급부대 명령: 방어 준비 완료 D일 18:00', ask });
  assert.deepEqual(r.skipped, []); assert.deepEqual(r.errors, []);
  assert.equal(r.calls, 8, '일곱 단계 + 치명적 오류'); assert.equal(asked.length, 8);
  assert.deepEqual(Object.keys(r.areas).map(Number), [0, 1, 2, 3, 4, 5, 6], '모든 영역에 등급 제안');
  assert.deepEqual(r.fatal.map((f) => f.name), [rubric.fatal[0]]);
  const by = (label) => r.items.find((x) => x.item === label);
  assert.deepEqual([by('최초 CCIR · EEFI').verdict, by('최초 CCIR · EEFI').note], ['누락', ''], '학생이 비운 항목은 AI 가 뭐라 하든 누락');
  assert.deepEqual([by('임무진술').verdict, by('임무진술').note], ['충족', NO_EVIDENCE], '핵심 항목을 근거 없이 충족 → 표시');
  assert.equal(by('건의 방책 · 근거').verdict, '부분 충족');
  assert.equal(by('명시과업').note, '문제지의 방어 준비 완료 시각과 같음', '충족도 근거를 남긴다');
  assert.ok(r.items.every((x) => VERDICTS.includes(x.verdict)));
  assert.ok(!r.items.some((x) => /^(war\.(sync|fire|sust)|dec\.(total|approved)|ord\.annex)/.test(x.key)), '가중치 0 항목은 묻지 않는다');
  assert.ok(!r.items.some((x) => x.key.startsWith('draw.')), '그림 재료를 주지 않으면 (draw null) 도/서식 항목은 없다');
  assert.ok(!r.items.some((x) => x.key === 'war.setup'), '학생이 고르지 않은 워게임 설정 (화면 기본값) 은 판정하지 않는다');
  assert.ok(!asked.some((x) => x.user.includes('[최초 CCIR · EEFI] 〔')), '비운 항목은 묻지 않는다'); assert.ok(asked.some((x) => /학생이 쓰지 않은 항목[^\n]*\[최초 CCIR · EEFI\]/.test(x.user)));
  assert.match(r.areas[1].reason, /^가중 득점 \d+% \(충족 \d+ · 부분 충족 0 · 미흡 0 · 누락 1\) — 수준 기준 A/);
  const tabs = asked.filter((x) => !/치명적 오류 목록/.test(x.user));
  assert.ok(tabs.every((x) => x.user.includes('(참고 답안 없음 — ') && !x.user.includes(REF_NAME)));
  // 뒤 단계는 앞 단계의 임무 · 의도 · 방책을 함께 받는다 (정합성) · 7단계는 승인한 방책 하나만
  const t7 = tabs.find((x) => x.user.includes('평가 단계: 7단계'));
  assert.match(t7.user, /학생의 앞 단계 답[^]*- \[임무진술\][^]*- \[작전개념 \(방책 1\)\]/); assert.ok(!t7.user.includes('- [작전개념 (방책 2)]'));
  assert.ok(!tabs.find((x) => x.user.includes('평가 단계: 2단계')).user.includes('학생의 앞 단계 답'));
  assert.deepEqual(priorItems([{ tab: 1, key: 'msn.intent', label: '최초 지휘관 의도', text: '의도' }, { tab: 1, key: 'msn.ccir', label: 'CCIR', text: 'x' }], 2, '1'), ['- [최초 지휘관 의도] 의도']);
});

test('참고 답안이 있으면 따로 떼어 싣고, 달라도 타당하다는 AI 판정 (충족) 을 그대로 받는다', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full(), key = full();
  key.coa.concept[1] = '전혀 다른 방책 — 지역방어 대신 기동방어'; key.coa.coas = ['1']; delete key.coa.concept[2]; delete key.coa.cells[2];
  let coaPrompt = '';
  const ask = async (system, user) => {
    if (/치명적 오류 목록/.test(user)) return '{"fatal":[]}';
    if (user.includes('평가 단계: 3단계')) coaPrompt = user;
    const labels = [...user.split('\n항목 (학생 답안):\n')[1].matchAll(/^\d+\. \[(.+?)\] 〔/gm)].map((m) => m[1]);
    return JSON.stringify({ items: labels.map((l) => ({ item: l, verdict: '충족', note: '임무 · 상급부대 의도를 달성함' })), summary: '' });
  };
  const r = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: key, keyCoas: ['1'], keyText: '', draw: null, keyDraw: null, problem: '문제지', ask });
  assert.equal(r.items.find((x) => x.key === 'coa.concept.1').verdict, '충족', '참고 답안과 달라도 최고 판정');
  assert.equal(r.areas[2].grade, 'A+');
  assert.ok(coaPrompt.includes(REF_NAME + ':\n'));
  assert.match(coaPrompt, /\] 전혀 다른 방책 — 지역방어 대신 기동방어/);
  assert.ok(coaPrompt.indexOf('전혀 다른 방책') > coaPrompt.indexOf('항목 (학생 답안):'), '참고 답안은 학생 항목 뒤 따로');
});

test('배포할 때 굳히기 (freezeRubric): 항목 가중치 · 항목 종류 · 평가표 줄 — 나중에 기본값이 바뀌어도 그대로', () => {
  const rb = { ...RUBRIC_DEFAULT.def, itemW: { 'msn.ccir': 3 } };
  const fz = freezeRubric(rb, 'def', '2026-12-03T00:00:00.000Z');
  assert.deepEqual(fz.areas, rb.areas); assert.deepEqual(fz.fatal, rb.fatal);
  assert.equal(fz.pub.at, '2026-12-03T00:00:00.000Z');
  assert.equal(fz.pub.itemW['msn.ccir'], 3); assert.equal(fz.pub.itemW['war.sync'], 0); assert.equal(fz.pub.itemW['coa.concept'], 3); assert.equal(fz.pub.itemW['msn.problem'], 1);
  assert.deepEqual(fz.pub.kind['rcv.time'], ITEM_KIND['rcv.time']);
  assert.deepEqual(fz.pub.score, { v: VERDICT_SCORE, coreCap: VERDICT_CORE_CAP }, '판정 → 점수 환산도 함께 굳는다');
  assert.equal(fz.pub.eval.length, orderEvalGraded('def').rows.length);
  // 굳힌 가중치가 먼저 (교관 값 · 기본값보다)
  assert.equal(itemWeight({ ...fz, itemW: { 'msn.ccir': 0 } }, 'msn.ccir'), 3);
  assert.equal(itemWeight({ pub: { itemW: { 'coa.concept': 1 } } }, 'coa.concept.2'), 1);
  assert.deepEqual(rubricEval({ pub: { eval: [{ id: 'x', group: '굳힌 줄', item: '', text: 't', pts: 1 }] } }, 'def')[0].group, '굳힌 줄');
  assert.deepEqual(unfreezeRubric(fz), rb);
  assert.deepEqual(freezeRubric(fz, 'def', 'x').pub.itemW, fz.pub.itemW, '다시 굳혀도 같은 값');
  // 루브릭 지문: 항목 가중치가 다르면 다른 값
  assert.notEqual(rubricHash(RUBRIC_DEFAULT.def), rubricHash(rb)); assert.equal(rubricHash(rb), rubricHash(fz));
});

test('켤 때 옮기기 (toDefault1203 · order7 · levels16) 는 배포한 과제를 건드리지 않는다 — 출제 중인 과제는 전처럼 옮긴다', () => {
  const addTask = (code, type, rb, status) => run("INSERT INTO tasks (code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, status, created_at) VALUES (?, '시험', ?, '', '보병대대(증강)', 60, '', '', '', '', '', '', ?, ?, ?)", code, type, J(rb), status, now()).lastInsertRowid;
  const get = (id) => P(one('SELECT rubric FROM tasks WHERE id = ?', id).rubric, null);
  // 앞선 기본값 그대로인 루브릭 (11-11 짧은 문장 = order7 · levels16 이 보는 글 · 12-03 긴 문단 = toDefault1203 이 보는 글) · 옛 가중치
  const stored = (type, si) => { const d = RUBRIC_DEFAULT[type], set = RUBRIC_OLD_SETS[type][si]; return { areas: d.areas.map((a, i) => ({ name: a.name, w: RUBRIC_W_OLD[i], desc: i === 6 ? set.desc7 : a.desc, levels: { ...set.levels[i] } })), fatal: [...d.fatal] }; };
  assert.equal(stored('def', 0).areas[6].desc, ORDER_RUBRIC_OLD.desc); assert.deepEqual(stored('def', 0).areas[0].levels, RUBRIC_LEVELS_OLD.def[0]);
  const ids = {};
  for (const st of ['draft', 'scheduled', 'open', 'closed', 'released']) for (const si of [0, 1]) ids[st + si] = addTask(`VF-${st}-${si}`, 'def', stored('def', si), st);
  const before = Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, get(id)]));
  // 하나씩 불러도 배포한 과제는 그대로
  order7(); levels16(); toDefault1203();
  for (const st of ['scheduled', 'open', 'closed', 'released']) for (const si of [0, 1]) assert.deepEqual(get(ids[st + si]), before[st + si], `${st} · 옛 기본값 ${si}: 배포한 과제는 그대로`);
  for (const si of [0, 1]) { const rb = get(ids['draft' + si]); assert.deepEqual(rb.areas, RUBRIC_DEFAULT.def.areas, `출제 중 · 옛 기본값 ${si}: 새 기본값으로`); assert.deepEqual(rb.areas.map((a) => a.w), RUBRIC_W); }
  // 서버를 켤 때 전체 (setupRubricTemplates): 배포한 과제는 지금 가진 루브릭 그대로 굳는다 (pub · late) · 출제 중인 과제는 굳지 않는다
  setupRubricTemplates();
  for (const st of ['scheduled', 'open', 'closed', 'released']) for (const si of [0, 1]) {
    const rb = get(ids[st + si]);
    assert.deepEqual(unfreezeRubric(rb), before[st + si], `${st}: 영역 · 가중치 · 수준 문장 그대로`);
    assert.equal(rb.pub.late, true); assert.equal(rb.pub.itemW['coa.concept'], 3); assert.ok(rb.pub.eval.length > 10); assert.equal(rb.pub.score.v['부분 충족'], VERDICT_SCORE['부분 충족']);
  }
  assert.equal(get(ids.draft0).pub, undefined);
  // 다시 켜도 같다 (굳힌 시각도 그대로)
  const snap = () => JSON.stringify(Object.values(ids).map(get));
  const s1 = snap(); freezePublished(); setupRubricTemplates(); assert.equal(snap(), s1);
  // 환산 (pub.score) 없이 굳은 것은 지금 값으로 한 번 채운다 — 다른 값은 그대로
  const rb0 = get(ids.open0), { score: _s, ...pubNo } = rb0.pub;
  run('UPDATE tasks SET rubric = ? WHERE id = ?', J({ ...rb0, pub: pubNo }), ids.open0); freezePublished();
  assert.deepEqual(get(ids.open0), rb0);
  // 학생에게 가는 과제 줄에는 굳힌 표가 없다 (항목 가중치 · 판정 기준 · 평가표 배점) — 교관에게는 시각 · 항목 가중치만
  const row = one('SELECT * FROM tasks WHERE id = ?', ids.open0);
  assert.equal(rubricOut(row).pub, undefined); assert.equal(taskRow(row).rubric.pub, undefined); assert.deepEqual(taskRow(row).rubric.areas, rb0.areas);
  assert.deepEqual(Object.keys(taskRow(row, true).rubric.pub).sort(), ['at', 'itemW', 'late', 'score']); // 환산 (score) 은 교관 채점 기준 화면이 보여 준다
});

// ── 검수 2026-12-03 뒤 (사용자 「모범답안은 참고사항이고」 「타당한가가 맞아」 · 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」)
const fakeAsk = (seen) => async (system, user, max) => {
  seen.push({ system, user, max });
  if (/치명적 오류 목록/.test(user)) return '{"fatal":[]}';
  const labels = [...user.split('\n항목 (학생 답안):\n')[1].matchAll(/^\d+\. \[(.+?)\] 〔/gm)].map((m) => m[1]);
  return JSON.stringify({ items: labels.map((l) => ({ item: l, verdict: '충족', note: '기준을 채움' })), summary: '' });
};

test('요구 범위는 과제가 정한다 — 참고 답안이 없어도 3 · 4단계를 비우면 누락 · 최저 등급 (AI 를 부르지 않는다) · 요구한 도/서식 층만 센다', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full();
  steps.coa = { coas: ['1', '2'] }; steps.war = {};
  const seen = [];
  const need = { layers: [true, true, false, true, false, false, false, false] }; // 적 방책 · 전투편성 · 기동 (방책도) 만 요구
  const r = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: { overlays: [], orgs: [] }, keyDraw: null, problem: '문제지', need, ask: fakeAsk(seen) });
  const t3 = r.items.filter((x) => x.tab === 2);
  assert.deepEqual(t3.map((x) => x.key).sort(), ['coa.cells.1', 'coa.cells.2', 'coa.concept.1', 'coa.concept.2', 'coa.cp', 'draw.enemy', 'draw.friendly', 'draw.org'].sort(), '방책마다의 글 · 전투력 비교 · 요구한 층');
  assert.ok(t3.every((x) => x.verdict === '누락'));
  assert.equal(r.areas[2].grade, 'F'); assert.equal(r.areas[2].pct, 0); assert.match(r.areas[2].reason, /이 단계에 쓴 것이 없음/);
  const t4 = r.items.filter((x) => x.tab === 3);
  assert.deepEqual(t4.map((x) => x.key).sort(), ['war.revised', 'war.rows'], '워게임 설정 (기본값) 한 항목으로 등급이 나지 않는다'); assert.equal(r.areas[3].grade, 'F');
  assert.ok(!seen.some((x) => /평가 단계: [34]단계/.test(x.user)), '쓴 것이 없는 단계는 묻지 않는다');
  assert.equal(r.calls, 6, '1 · 2 · 5 · 6 · 7단계 + 치명적 오류'); assert.deepEqual(r.errors, []);
  // 참고 답안이 있어도 같다 (참고 답안이 그린 층 · 쓴 방책이 범위를 정하지 않는다)
  const key = full();
  const r2 = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: key, keyCoas: ['1', '2'], keyText: '', draw: { overlays: [], orgs: [] }, keyDraw: { overlays: [], orgs: [] }, problem: '문제지', need, ask: fakeAsk([]) });
  assert.deepEqual(r2.items.filter((x) => x.tab === 2).map((x) => [x.key, x.verdict]).sort(), t3.map((x) => [x.key, x.verdict]).sort());
  // 학생이 워게임 설정을 골랐으면 판정한다 · 방책 하나의 작전개념만 비우면 그 항목만 누락 — 핵심 항목이라 C 상한
  const s3 = full(); s3.war.method = 2; s3.coa.concept[2] = '';
  const r3 = await compareAnswer({ task, rubric, steps: s3, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: null, keyDraw: null, problem: '문제지', ask: fakeAsk([]) });
  assert.equal(r3.items.find((x) => x.key === 'war.setup').verdict, '충족');
  assert.equal(r3.items.find((x) => x.key === 'coa.concept.2').verdict, '누락');
  assert.equal(r3.areas[2].grade, 'C');
  // 임무진술 (핵심) 만 비움: 가중 득점은 B 대역이지만 C 상한 — 까닭이 근거 글에 남는다
  const s4 = full(); s4.msn.who = s4.msn.when = s4.msn.where = s4.msn.what = s4.msn.why = '';
  const r4 = await compareAnswer({ task, rubric, steps: s4, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: null, keyDraw: null, problem: '문제지', ask: fakeAsk([]) });
  assert.ok(r4.areas[1].pct >= 82); assert.equal(r4.areas[1].grade, 'C'); assert.match(r4.areas[1].reason, /핵심 항목 「임무진술」 미흡 · 누락 — C 상한/);
});

test('참고 답안은 〔판단〕 글 항목에만 싣는다 — 〔사실〕 · 〔사실+판단〕 항목에는 없다 · 목록 항목에는 문제지의 우리 부대 과업을 다시 붙인다', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full(), key = full();
  key.rcv.tH = 'D일 19:00 참고답안시각'; key.msn.must = '참고답안준수사항'; key.msn.who = '참고답안부대는'; key.coa.concept[1] = '참고답안작전개념'; key.msn.intent = '참고답안의도';
  const seen = [];
  await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: key, keyCoas: ['1', '2'], keyText: '', draw: null, keyDraw: null, problem: '문제지', oursTasks: ['D일 18:00까지 진지 편성 완료', '전초선 운용'], ask: fakeAsk(seen) });
  const tab = (n) => seen.find((x) => x.user.includes(`평가 단계: ${n}단계`)).user;
  assert.ok(!tab(1).includes('참고답안시각'), '사실 항목 (시간사용계획)');
  assert.ok(!tab(2).includes('참고답안준수사항') && !tab(2).includes('참고답안부대는'), '사실 · 사실+판단 항목 (준수사항 · 임무진술)');
  assert.ok(tab(2).includes('참고답안의도') && tab(3).includes('참고답안작전개념'), '판단 항목에는 예로 싣는다');
  assert.match(tab(2), /문제지의 우리 부대 과업 \(2개 — 목록 항목은 이것과 하나씩 세어 대조한다\):\n① D일 18:00까지 진지 편성 완료\n② 전초선 운용/);
  assert.ok(!tab(3).includes('문제지의 우리 부대 과업 ('), '목록 항목이 없는 단계에는 붙이지 않는다');
  assert.match(tab(7), /문제지의 우리 부대 과업 \(2개/);
});

test('치명적 오류 확인: 모범답안을 싣지 않는다 · 오류마다 뜻 한 줄 · 한 결함에 하나만', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full(), key = full();
  key.ord.endstate = '모범답안에만있는최종상태';
  const seen = [];
  await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: key, keyCoas: ['1', '2'], keyText: '', draw: null, keyDraw: null, problem: '문제지글', ask: fakeAsk(seen) });
  const f = seen.find((x) => /치명적 오류 목록/.test(x.user));
  assert.ok(!f.user.includes('모범답안') && !f.user.includes('답안지 (') && !f.user.includes('참고 답안'), '모범답안 없음');
  assert.match(f.user, /문제지:\n문제지글/); assert.match(f.user, /- 「경계–주전투 연계 부재」 = /); assert.match(f.user, /학생 답안:\n- \[/);
  assert.match(f.system, /정답이 하나가 아니다/); assert.match(f.system, /한 가지 결함으로 오류를 둘 이상 고르지 않는다/); assert.match(f.system, /두 곳을 댈 수 없으면 고르지 않는다/);
  assert.equal(f.system, fatalSystem(task.unit));
  for (const n of [...RUBRIC_DEFAULT.def.fatal, ...RUBRIC_DEFAULT.atk.fatal]) assert.ok(FATAL_DEF[n], `뜻이 없는 기본 치명적 오류: ${n}`);
  assert.match(fatalPrompt({ code: 'X', title: 't', type: 'atk', problem: '' }, ['교관이 새로 쓴 오류'], []), /- 「교관이 새로 쓴 오류」\n/);
});

test('판정 말 정리: 부정 꼴을 먼저 읽는다', () => {
  assert.deepEqual(['충족', '부분 충족', '부분충족', '미충족', '충족하지 않음', '타당하지 않음', '일치하지 않음', '오류 없음', '모순 없음', '없음', '일치', '불일치', '엉뚱'].map(verdictOf),
    ['충족', '부분 충족', '부분 충족', '미흡', '미흡', '미흡', '미흡', '충족', '충족', '누락', '충족', '미흡', null]);
});

test('AI 에게 주는 문제지: 상급부대 명령 전문 · 적 편성 · 현재 평가 · 교관이 켠 IPB 자료 (채점 대상 아님) — 모양이 바뀌어도 읽는다', () => {
  const order = '1. 상황 — 시험 ' + '가'.repeat(5000) + ' H시는 D일 06:00 이다. 다. 협조지시: 철수 승인권 — 연대장';
  const brief = () => ({ oursUnit: '1대대', units: [{ unit: '1대대', text: 'D일 18:00까지 진지 편성 완료\n전초선 운용' }, { unit: '2대대', text: '다른 부대 과업' }],
    enemyOob: [{ unit: '기계화보병연대', count: 1, depth: 0, note: '상급' }, { unit: '보병중대', count: 3, depth: 1 }],
    ipb: {
      terrain: { on: true, obs: '691고지에서 접근로 A 관측 가능',
        an: { at: '2026-12-03T08:13:43.515Z', ring: '6-jfxeyu', heat: { O: { legend: '범례글' } }, facts: { O: { sum: ['원자료요약'], rows: [] } }, routes: [{ name: '원자료접근로', pts: [[128.1, 37.1], [128.2, 37.2]] }] },
        kt: [{ id: 'kt0', name: '691고지', note: '관측우세', grade: 3, mgrs: '52S DG 45091 60694', ll: [128.3, 37.5], src: 'auto', blue: '화력 유도', red: '감제 관측' }],
        tb: { O: { rows: [{ id: 'r0', k: 'op', src: 'auto', loc: '752고지', an: '접근로 1 의 1.9 km 관측', blue: '관측소 운용', red: '', use: '', ll: [128.4, 37.6] }], gone: ['지운행'] }, S: { A: { fact: '접근로 2개', blue: '주 접근로 차단', red: '' } }, mig: 1, ai: { O: 3 } } },
      avenue: { hq: '명령서원문축선', type: 'trk', widths: { trk: { co: 500 } }, rows: [{ id: 'A1', t: 'trk', g: 'g1', src: 'auto', cls: 'main', basis: 'ord', ech: '중대', name: '6번 도로 축선', repW: 420, minW: 60, chokeMgrs: 'DG 451 620', km: 2.2, from: '창동리', to: '평촌리', corridors: 2,
        b: [{ n: 'B1', w: 60, mgrs: 'DG 451 620', ll: [128.3, 37.6] }], facts: { o: '관측 양호', c: '', ob: '하천 1회' }, enemyUse: '주타격', blueCounter: 'EA 1 에서 격멸', pts: [[1, 2], [3, 4]] }] },
      weather: { on: true, date: '12. 4(금)', bmnt: '06:41', vis: '8 km', effect: '새벽 안개로 관측 제한' },
      hvt: { on: false, rows: [{ cat: '화력', name: '적 포병대대', loc: 'DG 418 616', note: '안켠자료' }] },
      civil: { on: true, struct: '봉평면사무소', newField: '새로 생긴 칸의 글', code: 'abc-123' } } });
  const mk = (br, more = {}) => ({ scenario: '주방어지역 편성', area: '도엽 [연천]', hq_order: order, hq_order_no: '제14호', enemy_info: '적 2개 대대', current_eval: '보병 3개 중대(95%) · 진지 공사 30%', unit: '보병대대(증강)', brief: J(br), ...more });
  const t = mk(brief()), p = problemText(t);
  // 상급부대 명령은 자르지 않는다 (전에는 3,500자 — H시 · 협조지시가 빠졌다)
  assert.ok(p.includes('H시는 D일 06:00') && p.includes('철수 승인권 — 연대장') && !p.includes(CUT_NOTE));
  assert.ok(problemText(mk(brief(), { hq_order: '나'.repeat(PROBLEM_MAX.order + 500) })).includes(CUT_NOTE), '한도를 넘으면 잘렸다고 알린다');
  assert.ok(p.includes('현재 평가 (아군 전투력 · 준비 상태): 보병 3개 중대(95%) · 진지 공사 30%'));
  assert.ok(p.includes('적 편성:\n- 기계화보병연대 (상급)\n  - 보병중대 × 3'));
  assert.ok(p.includes('우리 부대 (1대대) 과업:\nD일 18:00까지 진지 편성 완료\n전초선 운용'));
  assert.deepEqual(oursTasks(t), ['D일 18:00까지 진지 편성 완료', '전초선 운용']);
  // IPB: 켠 탭만 · 머리말 · 표는 한 행 한 줄
  const ipb = ipbText(brief());
  assert.ok(p.endsWith(ipb)); assert.ok(ipb.startsWith(IPB_LABEL + ':\n'));
  assert.equal(IPB_LABEL, '교관 제공 IPB 자료 (채점 대상 아님 — 답안이 이 자료와 어긋나지 않는지만 본다)');
  assert.match(ipb, /〈지형분석〉\n- 관측 · 사계: 691고지에서 접근로 A 관측 가능/);
  assert.ok(ipb.includes('[중요지형지물]\n1. 691고지 · 관측우세 · 아군 화력 유도 · 적 감제 관측'));
  assert.ok(ipb.includes('[관측 · 사계]\n1. 위치 752고지 · 분석 접근로 1 의 1.9 km 관측 · 아군 관측소 운용'));
  assert.ok(ipb.includes('[종합]\n- 접근로: 접근로 2개 · 아군 주 접근로 차단'));
  // 접근로 탭: 확인란이 없으면 지형분석을 따른다 (지형분석 안으로 들어갈 자료) · 끄면 싣지 않는다
  assert.match(ipb, /〈접근로〉\n1\. 6번 도로 축선 · 주 접근로 · 기갑 · 기계화 · 창동리 → 평촌리 · 수용 제대 중대 · 2\.2 km · 대표 폭 420 m · 최소 폭 60 m · 관측 · 사계 관측 양호 · 장애물 하천 1회 · 적 이용 주타격 · 아군 대응 EA 1 에서 격멸/);
  const off = brief(); off.ipb.avenue.on = false; assert.ok(!ipbText(off).includes('〈접근로〉'));
  assert.match(ipb, /〈기상〉\n- 일자: 12\. 4\(금\)\n- BMNT: 06:41\n- 시계: 8 km\n- 작전 영향: 새벽 안개로 관측 제한/);
  assert.ok(ipb.includes('〈민간요소〉\n- 시설: 봉평면사무소\n- 새로 생긴 칸의 글'), '모르는 칸도 한글 글이면 싣는다');
  // 싣지 않는 것: 끈 탭 · 좌표 · 열쇠 · 분석 원자료 · 명령서 원문 사본
  for (const no of ['안켠자료', '〈고가치표적〉', '128.3', '52S DG', 'DG 451 620', 'abc-123', '6-jfxeyu', '범례글', '원자료접근로', '원자료요약', '명령서원문축선', '지운행', 'kt0', 'auto']) assert.ok(!ipb.includes(no), `실리면 안 되는 것: ${no}`);
  // 표가 없는 옛 모양 (글 칸 + 분석 원자료) 은 분석 요약 줄을 싣는다
  const old = brief(); delete old.ipb.terrain.tb; delete old.ipb.terrain.kt; delete old.ipb.avenue;
  assert.ok(ipbText(old).includes('- 관측 · 사계 (분석): 원자료요약'));
  // 길이 한도 (긴 탭부터 줄인다) · 켠 것이 없으면 빈 글
  const big = brief(); big.ipb.terrain.tb.O.rows = Array.from({ length: 40 }, (_, i) => ({ loc: `고지 ${i}`, an: '긴 분석 글 '.repeat(30), blue: '아군 영향 '.repeat(20) }));
  const bt = ipbText(big); assert.ok(bt.length <= PROBLEM_MAX.ipb + 40, `IPB 글 ${bt.length}자`); assert.ok(bt.includes('… (줄임)') && bt.includes('〈기상〉') && bt.includes('〈민간요소〉'));
  assert.equal(ipbText({}), ''); assert.equal(ipbText({ ipb: { terrain: { on: false, obs: '끈 지형' }, weather: { date: '확인란 없음' } } }), '');
  assert.ok(!problemText(mk({ ...brief(), ipb: undefined })).includes('IPB'));
  // 작전지역 · 적 상황은 기본 켬 — 끄면 (학생 문제지에 없으면) 싣지 않는다
  const hid = brief(); hid.ipb.area = { on: false }; hid.ipb.enemy = { on: false };
  const ph = problemText(mk(hid)); assert.ok(!ph.includes('작전 지역:') && !ph.includes('적 상황:') && !ph.includes('적 편성:'));
  assert.ok(p.includes('작전 지역: 도엽 [연천]') && p.includes('적 상황:\n적 2개 대대'));
  // 모범답안 AI 초안의 「문제지가 바뀌었는가」 지문은 옛 식 그대로 (IPB · 현재 평가 · 3,500자 뒤가 바뀌어도 다시 채우지 않는다)
  const rev = problemRev(t);
  assert.ok(!rev.includes('IPB') && !rev.includes('현재 평가') && !rev.includes('H시는 D일 06:00') && rev.includes('우리 부대 (1대대) 과업:'));
  assert.equal(problemRev(mk({ ...brief(), ipb: undefined }, { current_eval: '다른 값' })), rev);
});

test('7단계 참고 답안 문서 + 긴 문제지: 모델 한도 안에 들어가게 문서를 줄인다 (문제지 · 평가표 · 학생 명령이 먼저)', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full(), seen = [];
  const problem = '상급부대 명령 ' + '가'.repeat(19000), keyText = '참고문서시작 ' + '나'.repeat(20000) + ' 참고문서끝';
  await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText, draw: null, keyDraw: null, problem, ask: fakeAsk(seen) });
  const t7 = seen.find((x) => x.user.includes('평가 단계: 7단계'));
  assert.ok(t7.user.includes('참고문서시작') && !t7.user.includes('참고문서끝') && t7.user.includes('(뒤 줄임)'));
  assert.ok((t7.system.length + t7.user.length) * 0.68 + t7.max < 32768, `7단계 질문 ${t7.system.length + t7.user.length}자`);
  assert.ok(t7.user.includes(problem), '문제지는 줄이지 않는다');
  for (const x of seen) assert.ok((x.system.length + x.user.length) * 0.68 + (x.max || 2500) < 32768);
});

test('임무진술 · 「2. 임무」: 근거의 다섯 요소 표시 (○ △ ✕) 로 판정을 맞춘다 — 표시는 △ 인데 판정은 미흡이던 흔들림', async () => {
  assert.equal(marksVerdict('누가 ○ · 언제 ○ · 어디서 ○ · 무엇을 ○ · 왜 △ (사단 주공 측방 보호는 문제지에 없음)'), '부분 충족');
  assert.equal(marksVerdict('누가 ○ · 언제 ○ · 어디서 ○ · 무엇을 ○ · 왜 ○'), '충족');
  assert.equal(marksVerdict('누가 ✕(2대대) · 언제 ✕(D+1일 06:00) · 어디서 ○ · 무엇을 ○ · 왜 △'), '미흡');
  assert.equal(marksVerdict('누가 ✕(2대대), 언제 ✕'), '미흡'); assert.equal(marksVerdict('누가 2대대(X) · 언제 D+1일 06:00(X) · 무엇을(O) · 왜(O)'), '미흡');
  // 표시가 넷보다 적으면 올리지 않는다 (다른 값을 글로만 적고 △ 하나를 붙인 근거 — 미흡을 부분 충족으로 올리면 안 된다) · 충족을 부분 충족으로 내리기만 한다
  const few = '누가 2대대 (문제지 1대대) · 언제 D+1일 06:00 (문제지 D일 18:00) · 왜 △ (문제지에 없음)';
  assert.equal(marksVerdict(few, '미흡'), null); assert.equal(marksVerdict(few, '충족'), '부분 충족'); assert.equal(marksVerdict(few), null);
  // 〔사실+판단〕 항목의 sheet: 다름 = 미흡 · 같음 = 모델의 판정 그대로 · 없음 · 빠짐 = 충족일 수 없다
  assert.deepEqual([['다름', '충족'], ['같음', '부분 충족'], ['같음', '미흡'], ['문제지에 없음', '충족'], ['문제지에 없음', '미흡'], ['일부 빠짐', '충족']].map(([s, v]) => sheetVerdict(s, v, true)), ['미흡', '부분 충족', '미흡', '부분 충족', '미흡', '부분 충족']);
  assert.equal(marksVerdict('누가 대대 · 왜 측방 보호 ○ (앞 단계와 일치)'), null, '○ 가 넷보다 적으면 모델의 판정 그대로');
  assert.equal(marksVerdict('요소 중 장소의 구체성이 부족함'), null);
  // 〔사실〕 항목: 문제지 대조 결과 (sheet) 가 판정을 정한다 — 「값은 같으나 …」 라며 미흡이라 하던 흔들림
  assert.deepEqual([['같음', '미흡'], ['다름', '충족'], ['문제지에 없음', '충족'], ['문제지에 없음', '미흡'], ['일부 빠짐', '충족'], ['일부 빠짐', '미흡'], ['', '미흡'], ['모르는 말', '부분 충족'], [undefined, '충족']].map(([s, v]) => sheetVerdict(s, v)),
    ['충족', '미흡', '부분 충족', '부분 충족', '부분 충족', '미흡', '미흡', '부분 충족', '충족']);
  const rubric = RUBRIC_DEFAULT.def, steps = full();
  const ask = async (system, user) => {
    if (/치명적 오류 목록/.test(user)) return '{"fatal":[]}';
    const labels = [...user.split('\n항목 (학생 답안):\n')[1].matchAll(/^\d+\. \[(.+?)\] 〔/gm)].map((m) => m[1]);
    return JSON.stringify({ items: labels.map((l) => ({ item: l, verdict: l === '임무진술' ? '미흡' : l === '준수사항' ? '미흡' : '충족', note: l === '임무진술' ? '누가 ○ · 언제 ○ · 어디서 ○ · 무엇을 ○ · 왜 △ (문제지에 없음)' : l === '준수사항' ? '○ ○ ○ ○ 표시가 있어도 다른 항목은 그대로' : '기준을 채움', ...(l === '금지사항' ? { sheet: '같음', verdict: '미흡', note: '값은 같으나 형식이 다름' } : l === '명시과업' ? { sheet: '문제지에 없음' } : {}) })), summary: '' });
  };
  const r = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: null, keyDraw: null, problem: '문제지', ask });
  assert.equal(r.items.find((x) => x.key === 'msn.mission').verdict, '부분 충족');
  assert.equal(r.items.find((x) => x.key === 'msn.must').verdict, '미흡', '임무진술 · 2. 임무에만');
  assert.equal(r.items.find((x) => x.key === 'msn.mustNot').verdict, '충족', '사실 항목: sheet 같음 → 충족');
  assert.equal(r.items.find((x) => x.key === 'msn.specified').verdict, '부분 충족', '사실 항목: 문제지에 없음 → 부분 충족');
  assert.equal(r.items.find((x) => x.key === 'msn.intent').verdict, '충족');
});

test('모델이 빠뜨린 항목은 그 항목만 한 번 더 묻는다 — 한둘이 빠져 단계 등급이 통째로 없어지지 않게', async () => {
  const rubric = RUBRIC_DEFAULT.def, steps = full();
  const labelsOf = (user) => [...user.split('\n항목 (학생 답안):\n')[1].matchAll(/^\d+\. \[(.+?)\] 〔/gm)].map((m) => m[1]);
  let n2 = 0;
  const ask = async (system, user) => {
    if (/치명적 오류 목록/.test(user)) return '{"fatal":[]}';
    const labels = labelsOf(user), two = user.includes('평가 단계: 2단계');
    if (two) n2 += 1;
    // 2단계 첫 응답은 두 항목을 빠뜨린다
    const give = two && n2 === 1 ? labels.filter((l) => l !== '임무진술' && l !== '문제규정') : labels;
    return JSON.stringify({ items: give.map((l) => ({ item: l, verdict: '충족', note: '기준을 채움' })), summary: '요약' });
  };
  const r = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: null, keyDraw: null, problem: '문제지', ask });
  assert.equal(n2, 2, '빠진 두 항목만 다시'); assert.equal(r.calls, 9); assert.deepEqual(r.errors, []);
  assert.equal(r.items.find((x) => x.key === 'msn.mission').verdict, '충족'); assert.ok(r.areas[1], '2단계 등급 제안이 있다');
  // 다시 물어도 못 받으면 전처럼 등급 없이 알린다
  const ask2 = async (system, user) => (/치명적 오류 목록/.test(user) ? '{"fatal":[]}' : JSON.stringify({ items: labelsOf(user).filter((l) => l !== '임무진술').map((l) => ({ item: l, verdict: '충족', note: 'x' })) }));
  const r2 = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: null, keyDraw: null, problem: '문제지', ask: ask2 });
  assert.equal(r2.areas[1], undefined); assert.match(r2.errors.join(' '), /2단계 임무분석: 항목 \d+개 중 \d+개만 판정/);
});
