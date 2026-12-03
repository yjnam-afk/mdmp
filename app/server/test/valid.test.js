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
const { answerItems, weightItems, itemBase, itemWeight, itemKind, ITEM_KIND, KIND_NAME, ITEM_WEIGHT_DEFAULT, ITEM_WEIGHT_ZERO, RUBRIC_DEFAULT, VERDICTS, VERDICT_SCORE, verdictNew, verdictGrade, verdictCounts, verdictReason, aiResultNew, learnPoints,
  freezeRubric, unfreezeRubric, rubricEval, orderEvalGraded, RUBRIC_OLD_SETS, RUBRIC_W, RUBRIC_W_OLD, ORDER_RUBRIC_OLD, RUBRIC_LEVELS_OLD, AI_PROMPT_VERSION, STUDENT_LAYERS } = M;
const { compareAnswer, compareSystem, userPrompt, priorItems, verdictOf, PROMPT_VERSION, REF_NAME, NO_EVIDENCE } = await import('../src/grading/compare.js');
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

test('판정 낱말: 충족 · 부분 충족 · 미흡 · 누락 — 옛 낱말로 저장된 판정은 읽을 때 옮긴다 (점수 같음)', () => {
  assert.deepEqual(VERDICTS, ['충족', '부분 충족', '미흡', '누락']);
  assert.deepEqual(['일치', '부분', '상이', '누락', '충족', '부분 충족', '미흡', '엉뚱', undefined].map(verdictNew), ['충족', '부분 충족', '미흡', '누락', '충족', '부분 충족', '미흡', '', '']);
  assert.deepEqual(VERDICT_SCORE, { '충족': 1, '부분 충족': 0.5, '미흡': 0, '누락': 0 });
  const rb = RUBRIC_DEFAULT.def;
  const oldItems = [{ key: 'msn.essential', verdict: '일치' }, { key: 'msn.mission', verdict: '부분' }, { key: 'msn.intent', verdict: '상이' }, { key: 'msn.ccir', verdict: '누락' }];
  const newItems = oldItems.map((x) => ({ ...x, verdict: verdictNew(x.verdict) }));
  const a = verdictGrade(oldItems, rb), b = verdictGrade(newItems, rb);
  assert.deepEqual(a, b);
  assert.deepEqual(a.counts, { '충족': 1, '부분 충족': 1, '미흡': 1, '누락': 1 });
  assert.equal(a.pct, Math.round(((3 + 1.5) / (3 + 3 + 2 + 1)) * 100));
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
  assert.match(sys, /참고 답안과 다르다는 것은 감점 사유가 아니/);
  assert.match(sys, /참고 답안과 전혀 달라도 충족/);
  assert.match(sys, /문제지와 다르면 참고 답안이 무엇이든 미흡/);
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
  const r = await compareAnswer({ task, rubric, steps, coas: ['1', '2'], keySteps: null, keyCoas: null, keyText: '', draw: { overlays: [], orgs: [] }, keyDraw: null, problem: '상급부대 명령: 방어 준비 완료 D일 18:00', ask });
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
  assert.ok(!r.items.some((x) => x.key.startsWith('draw.')), '그리지 않은 층은 세지 않는다 (참고 답안 없음)');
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
    assert.equal(rb.pub.late, true); assert.equal(rb.pub.itemW['coa.concept'], 3); assert.ok(rb.pub.eval.length > 10);
  }
  assert.equal(get(ids.draft0).pub, undefined);
  // 다시 켜도 같다 (굳힌 시각도 그대로)
  const snap = () => JSON.stringify(Object.values(ids).map(get));
  const s1 = snap(); freezePublished(); setupRubricTemplates(); assert.equal(snap(), s1);
});
