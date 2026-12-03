// 7 명령완성 채점 기준 (2026-12-03): 공격 · 방어 수준 문장이 따로 · 저장 한도 안 · 표제 새 칸 (구두 명령 변경 · 관련근거) 이 묶음 검사에서 남는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { RUBRIC_DEFAULT, ORDER_RUBRIC_OLD, RUBRIC_LEVELS_OLD, RUBRIC_OLD_SETS, RUBRIC_W, RUBRIC_W_OLD, ORDER_EVAL, orderEvalGraded, orderEvalScore, cleanRubric, weightItems, answerItems, rubricFor, rubricEditMisses, rubricToDefault, levelsText } from '../../shared/mdmp.js';
import { echelonOf, UNITS } from '../../shared/echelon.js';
import { checkBundle } from '../src/hq/bundle.js';

test('7 명령완성 기본 문장: 공격 · 방어가 다르고 저장해도 잘리지 않는다', () => {
  const a = RUBRIC_DEFAULT.atk.areas[6], d = RUBRIC_DEFAULT.def.areas[6];
  assert.notEqual(a.desc, d.desc);
  for (const k of ['A', 'B', 'C', 'D']) { assert.notEqual(a.levels[k], d.levels[k], k); assert.notEqual(a.levels[k], ORDER_RUBRIC_OLD.levels[k], k); }
  // 평가표의 낱말 (최종보고서 p.40–43): 머릿글 · 명시된/추정된 과업 · 공격 = 주공/조공/예비별 · 방어 = 경계/주방어/후방지역별
  for (const x of [a, d]) { assert.match(x.levels.A, /머릿글/); assert.match(x.levels.A, /명시된 과업 · 추정된 과업/); assert.match(x.levels.D, /5개항 중 빈 항/); assert.match(x.desc, /머릿글 10 .* 임무 15 .* 실시 25.* 지속지원 10 · 지휘 및 통신 15/); }
  assert.match(a.levels.A, /주공 · 조공 · 예비별/); assert.match(a.levels.C, /공격개시선/); assert.doesNotMatch(a.levels.A, /경계 · 주방어/);
  assert.match(d.levels.A, /경계 · 주방어 · 후방지역별/); assert.doesNotMatch(JSON.stringify(d.levels), /공격개시선/);
  for (const type of ['atk', 'def']) {
    const r = cleanRubric(RUBRIC_DEFAULT[type]).rubric;
    assert.deepEqual(r.areas[6].levels, RUBRIC_DEFAULT[type].areas[6].levels, `${type}: 수준 문장 400자 한도`);
    assert.equal(r.areas[6].desc, RUBRIC_DEFAULT[type].areas[6].desc, `${type}: 설명 300자 한도`);
    assert.doesNotMatch(JSON.stringify(RUBRIC_DEFAULT[type].areas[6]), /지형|기상|민간|관심지역/, 'IPB 는 교관 자료 — 채점 기준에 넣지 않는다');
  }
  // 가중치 = 최종보고서 평가표 기준 (2026-12-03)
  assert.deepEqual(RUBRIC_DEFAULT.atk.areas.map((x) => x.w), [5, 20, 40, 10, 5, 5, 15]);
  assert.ok(weightItems(false).some((x) => x.base === 'ord.head'), '항목 가중치 목록에 표제');
});

test('표제 새 칸: 구두 명령 변경 · 관련근거가 묶음 검사 뒤에도 남는다', () => {
  const b = checkBundle({ format: 'oplan-bundle/1', manual_opord: { nodes: [] }, header: { issuing_unit: '제1대대', oral_change: '구두 명령 변경 없음', references: '제1보병여단 작전명령 제1호', junk: 'x' } });
  assert.equal(b.header.oral_change, '구두 명령 변경 없음');
  assert.equal(b.header.references, '제1보병여단 작전명령 제1호');
  assert.ok(!('junk' in b.header));
});

// 표제 누락 (사용자 2026-12-03 「표제는 필수값이어야 해?」): 작전명령서 편집기로 쓴 답안은 표제를 모두 비워도 채점 항목이 나온다 (빈 글 → 누락)
test('표제: 문서가 있는 답안은 빈 표제도 항목 · 문서 없는 답안은 항목 없음', () => {
  const head = (ord) => answerItems({ ord }, ['1'], false).filter((x) => x.key === 'ord.head');
  assert.deepEqual(head({ doc: { manual_opord: { nodes: [] }, header: {} }, head: '' }), [{ tab: 6, key: 'ord.head', label: '표제', text: '' }]);
  assert.equal(head({ doc: { manual_opord: { nodes: [] } } }).length, 1, '문서가 있으면 head 칸이 없어도');
  assert.equal(head({ doc: { header: {} }, head: '발령 부대 제1대대' })[0].text, '발령 부대 제1대대');
  assert.equal(head({ mission: '옛 서식 답안' }).length, 0, '문서 없는 옛 서식 답안');
  assert.equal(head({}).length, 0);
  assert.equal(answerItems({}, ['1'], true).filter((x) => x.key === 'ord.head').length, 0);
  assert.equal(head({ head: '명령 번호 제1호' }).length, 1, '문서 없이 표제 글만 있는 답안 (전과 같음)');
});

// 1~6단계 수준 문장 구체화 (사용자 2026-12-03 「루브릭은 왜 아무 얘기 없어」)
test('1~6단계 기본 문장: 400자 안 · 옛 문장과 다름 · 영역 7개 · 가중치 · 이름 · 설명', () => {
  const NAMES = ['1 계획·명령수령', '2 임무분석', '3 방책수립', '4 방책분석', '5 방책비교', '6 방책승인', '7 명령완성'];
  for (const type of ['atk', 'def']) {
    const rb = RUBRIC_DEFAULT[type];
    assert.equal(rb.areas.length, 7);
    assert.deepEqual(rb.areas.map((x) => x.w), [5, 20, 40, 10, 5, 5, 15]);
    assert.deepEqual(rb.areas.map((x) => x.w), RUBRIC_W); assert.equal(RUBRIC_W.reduce((a, b) => a + b, 0), 100);
    assert.deepEqual(rb.areas.map((x) => x.name), NAMES);
    assert.equal(RUBRIC_LEVELS_OLD[type].length, 6);
    const clean = cleanRubric(rb).rubric;
    rb.areas.slice(0, 6).forEach((a, i) => {
      for (const k of ['A', 'B', 'C', 'D']) {
        const s = a.levels[k];
        assert.ok(s && s.length <= 400, `${type} ${i} ${k}: ${s.length}자`);
        assert.doesNotMatch(s, /[?？]|인가|는가/, `${type} ${i} ${k}: 물음꼴`);
        for (const o of RUBRIC_OLD_SETS[type]) assert.notEqual(s, o.levels[i][k], `${type} ${i} ${k}: 옛 문장`);
      }
      assert.deepEqual(clean.areas[i].levels, a.levels, `${type} ${i}: 저장해도 잘리지 않는다`);
      assert.doesNotMatch(JSON.stringify(a.levels), /지형|기상|민간/, 'IPB 는 교관 자료');
    });
    assert.match(rb.areas[1].levels.A, /주요과업/); assert.doesNotMatch(JSON.stringify(rb), /핵심과업/);
  }
  // 공격 · 방어가 달라야 하는 영역 (1 · 3단계) 은 따로 · 나머지는 같다
  for (const i of [0, 2]) assert.notEqual(RUBRIC_DEFAULT.atk.areas[i].levels.A, RUBRIC_DEFAULT.def.areas[i].levels.A);
  for (const i of [1, 3, 4, 5]) assert.deepEqual(RUBRIC_DEFAULT.atk.areas[i].levels, RUBRIC_DEFAULT.def.areas[i].levels);
  assert.equal(RUBRIC_DEFAULT.atk.areas[1].desc, '필수 산출물 6종 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI');
  assert.equal(RUBRIC_DEFAULT.def.areas[2].desc, '상대적 전투력 · 작전의 틀(경계 · 주방어 · 예비/역습) · 작전개념 · 도/서식 7종');
});

// 작전 부대별 채점 기준 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 … 그거에 따라 바뀌는 게 있어야」)
test('rubricFor: 대대는 기본값 그대로 · 중대 · 연대는 문장이 다르고 저장 한도 안', () => {
  for (const type of ['atk', 'def']) {
    for (const u of ['보병대대(증강)', '', undefined, null, '모르는 값', echelonOf('보병대대(증강)')]) assert.deepEqual(rubricFor(type, u), RUBRIC_DEFAULT[type]);
    const before = JSON.stringify(RUBRIC_DEFAULT[type]);
    const co = rubricFor(type, '중대'), rgt = rubricFor(type, '연대');
    assert.equal(JSON.stringify(RUBRIC_DEFAULT[type]), before, '기본값을 건드리지 않는다');
    assert.deepEqual(rubricFor(type, echelonOf('중대')), co, '글자로 주나 echelonOf 결과로 주나 같다');
    assert.deepEqual(rubricFor(type, echelonOf('연대')), rgt);
    for (const r of [co, rgt]) {
      assert.notDeepEqual(r, RUBRIC_DEFAULT[type]);
      assert.deepEqual(r.areas.map((x) => [x.name, x.w]), RUBRIC_DEFAULT[type].areas.map((x) => [x.name, x.w]));
      assert.deepEqual(r.fatal, RUBRIC_DEFAULT[type].fatal);
      const c = cleanRubric(r).rubric;
      r.areas.forEach((a, i) => { assert.deepEqual(c.areas[i].levels, a.levels, `${type} ${i}: 400자 한도`); assert.equal(c.areas[i].desc, a.desc, `${type} ${i}: 설명 300자 한도`); });
    }
    const d = RUBRIC_DEFAULT[type].areas;
    // 중대: 3 · 5 · 7단계 A 요구를 낮춤 (방책 하나 인정 · 부록 7종 대신 도식 · 통제수단) · 예하 = 소대
    for (const i of [2, 4, 6]) assert.notEqual(co.areas[i].levels.A, d[i].levels.A, `중대 ${i}`);
    assert.match(co.areas[2].levels.A, /방책은 하나여도 됨/); assert.match(co.areas[2].levels.A, /판단 위주/); assert.doesNotMatch(co.areas[2].levels.A, /뚜렷이/);
    assert.match(co.areas[2].levels.B, /방책이 둘 이상인데/); assert.match(co.areas[2].levels.C, /평가 판단이 없음/);
    assert.match(co.areas[4].levels.A, /방책이 하나면/);
    assert.match(co.areas[6].levels.A, /도식 · 통제수단과 맞음/); assert.doesNotMatch(co.areas[6].levels.A, /부록/); assert.match(co.areas[6].levels.B, /도식 · 통제수단 일부/);
    assert.doesNotMatch(co.areas[6].desc, /부록/);
    assert.match(co.areas[0].levels.A, /예하부대\(소대\)/); assert.match(rgt.areas[0].levels.A, /예하부대\(대대\)/);
    // 연대: 3 · 4단계 A 에 두 단계 아래 (중대)
    for (const i of [2, 3]) assert.match(rgt.areas[i].levels.A, /두 단계 아래 \(중대\)/);
    assert.ok(rgt.areas[3].levels.A.startsWith(d[3].levels.A + '\n· '), '4단계는 줄 하나를 덧붙임');
    assert.equal(rgt.areas[6].levels.A.replace('예하부대(대대)', '예하부대'), d[6].levels.A, '연대 7단계는 낱말만');
  }
  // mdmp.js 안의 제대 가르기가 shared/echelon.js echelonOf 와 같다 (순환 import 를 피해 다시 둔 것)
  for (const u of [...UNITS, '보병 중대', '전차대대', '기갑여단', '제3연대', '']) assert.deepEqual(rubricFor('atk', u), rubricFor('atk', echelonOf(u)), u);
});

// ── 최종보고서 평가표 · 개조식 수준 문장 · 가중치 (사용자 2026-12-03)
test('ORDER_EVAL: 본문 100 · 부록 100 · IPB 4줄 (10점) 제외 → 90점을 100점으로', () => {
  for (const type of ['def', 'atk']) {
    const ev = ORDER_EVAL[type], sum = (l) => l.reduce((n, r) => n + r.pts, 0);
    assert.equal(sum(ev.body), 100, type); assert.equal(sum(ev.annex), 100, type);
    const grp = (g) => sum(ev.body.filter((r) => r.group === g));
    assert.deepEqual(['머릿글', '상황', '임무', '실시', '지속지원', '지휘 및 통신'].map(grp), [10, 25, 15, 25, 10, 15]);
    assert.deepEqual([...new Set(ev.body.map((r) => r.group))], ['머릿글', '상황', '임무', '실시', '지속지원', '지휘 및 통신']);
    assert.deepEqual(ev.annex.map((r) => [r.group, r.pts, r.minus]), [['부록 #1 전투편성', 20, 1], ['부록 #2 정보', 20, 1], ['부록 #3 작전', 20, 1], ['부록 #4 화력', 20, 1], ['부록 #5 방호', 20, 1]]);
    assert.equal(ev.body.find((r) => r.id === 'mission').minus, 0.5);
    assert.ok(ev.body.every((r) => r.text && r.pts > 0 && (r.minus === null || r.minus === 0.1 || r.id === 'mission')));
    assert.ok(ev.annex.every((r) => r.checks.length >= 2 && r.checks.every((c) => c.text && /-1$/.test(c.deduct))));
    // IPB 제외: 관심/작전지역 2 · 지형 3 · 기상 2 · 민간요소 3 — 글은 방어 평가표 그대로 · 표시만
    const g = orderEvalGraded(type);
    assert.deepEqual(g.skipped.map((r) => [r.id, r.pts, r.skip]), [['aoi', 2, 'ipb'], ['terrain', 3, 'ipb'], ['weather', 2, 'ipb'], ['civil', 3, 'ipb']]);
    assert.deepEqual(g.skipped.map((r) => r.text), orderEvalGraded('def').skipped.map((r) => r.text));
    assert.equal(g.total, 90); assert.equal(g.full, 100); assert.equal(g.rows.length + g.skipped.length, ev.body.length);
    assert.ok(g.rows.every((r) => !r.skip && Number.isInteger(r.step)) && g.skipped.every((r) => r.step === null));
    assert.equal(orderEvalScore(type, 90), 100); assert.equal(orderEvalScore(type, 45), 50); assert.equal(orderEvalScore(type, 81), 90);
    assert.equal(orderEvalScore(type, 0), 0); assert.equal(orderEvalScore(type, 999), 100); assert.equal(orderEvalScore(type, -3), 0); assert.equal(orderEvalScore(type, 89.9), 99.9);
    // 가중치의 근거: 채점하는 본문 90점을 MDMP 단계로 — 2 임무분석 45 · 3 방책수립 10 · 7 명령완성 35
    const by = {}; for (const r of g.rows) by[r.step] = (by[r.step] || 0) + r.pts;
    assert.deepEqual(by, { 1: 45, 2: 10, 6: 35 });
  }
  assert.equal(ORDER_EVAL.def.draft, false); assert.equal(ORDER_EVAL.atk.draft, true, '공격 평가표는 초안');
  assert.equal(ORDER_EVAL.def.body.find((r) => r.id === 'keytask').item, '주요 임무', '평가표의 구분 이름은 표 안에서만');
  assert.match(ORDER_EVAL.def.body.find((r) => r.id === 'conceptArea').text, /^경계지역, 주방어지역, 후방지역별로/);
  assert.match(ORDER_EVAL.atk.body.find((r) => r.id === 'conceptArea').text, /^주공, 조공, 예비별로/);
  assert.equal(ORDER_EVAL.def.annex[2].checks[1].points.length, 13);
});

test('개조식: 모든 기본 수준 문장 (공격 · 방어 × 대대 · 중대 · 연대) 이 「· 」 줄 2~5개 · 220자 안 · IPB 를 묻지 않는다', () => {
  for (const type of ['atk', 'def']) for (const unit of ['보병대대(증강)', '중대', '연대']) {
    const rb = rubricFor(type, unit), bn = unit.includes('대대');
    assert.equal(rb.areas.length, 7);
    const clean = cleanRubric(rb).rubric;
    rb.areas.forEach((a, i) => {
      assert.ok(a.desc.length <= 300, `${type} ${unit} ${i} 설명`);
      for (const k of ['A', 'B', 'C', 'D']) {
        const s = a.levels[k], lines = s.split('\n'), at = `${type} ${unit} ${i} ${k}`;
        assert.ok(s.length <= 220, `${at}: ${s.length}자`);
        assert.ok(lines.length >= 2 && lines.length <= 5, `${at}: ${lines.length}줄`);
        for (const l of lines) { assert.ok(l.startsWith('· ') && l.length > 4, `${at}: ${l}`); assert.ok(l.length <= (bn ? 47 : 55), `${at}: ${l.length}자 — ${l}`); }
        assert.doesNotMatch(s, /지형|기상|민간|관심지역|작전지역|접근로|고가치표적/, `${at}: IPB 는 채점에서 제외`);
        assert.doesNotMatch(s, /[?？]|인가|는가|주요 임무|핵심과업/, at);
      }
      assert.deepEqual(clean.areas[i].levels, a.levels, `${type} ${unit} ${i}: 저장해도 그대로 (줄바꿈 포함)`);
    });
  }
  // 평가표 기준을 쓰는 영역: 2 임무분석 (명시된 · 추정된 과업 · 간결 · 명확) · 3 방책수립 (지역별 작전개념 · 기능별 계획 · 부록 도식)
  for (const type of ['atk', 'def']) {
    const a = RUBRIC_DEFAULT[type].areas;
    assert.match(a[1].levels.A, /명시된 과업 · 추정된 과업이 모두 있고 간결 · 명확/);
    assert.match(a[2].levels.A, /기동 · 화력 · 전자전 · 공병 · 정보/); assert.match(a[2].levels.A, /군대부호/);
  }
  assert.match(RUBRIC_DEFAULT.def.areas[2].levels.A, /경계 · 주방어 · 후방지역별/); assert.match(RUBRIC_DEFAULT.atk.areas[2].levels.A, /주공 · 조공 · 예비별/);
  // AI 비교 프롬프트: 여러 줄 수준은 등급 줄 아래에 · 한 줄짜리는 전과 같다
  const t = levelsText(RUBRIC_DEFAULT.def.areas[6]).split('\n');
  assert.equal(t[0], 'A (A+ · A):'); assert.match(t[1], /^  · 머릿글/); assert.equal(t.filter((x) => /^[ABCD] \(/.test(x)).length, 4);
  assert.equal(levelsText({ levels: { A: '한 줄', C: ' ' } }), 'A (A+ · A): 한 줄');
});

test('RB_EDITS: 중대 · 연대 바꿀 글을 기본 문장에서 모두 찾는다', () => {
  assert.deepEqual(rubricEditMisses(), []);
});

test('rubricToDefault: 앞선 기본값 두 벌 (짧은 문장 · 긴 문단) → 개조식 · 가중치 · 교관이 고친 것은 그대로 · 두 번 돌려도 같다', () => {
  const G = ['A', 'B', 'C', 'D'];
  for (const type of ['atk', 'def']) {
    const d = RUBRIC_DEFAULT[type];
    assert.equal(RUBRIC_OLD_SETS[type].length, 2);
    RUBRIC_OLD_SETS[type].forEach((set, si) => {
      assert.equal(set.levels.length, 7);
      const stored = { areas: d.areas.map((a, i) => ({ name: a.name, w: RUBRIC_W_OLD[i], desc: i === 6 ? set.desc7 : a.desc, levels: { ...set.levels[i] } })), fatal: [...d.fatal], from: { id: 1, name: '기본 루브릭' } };
      for (const i of [0, 1, 2, 3, 4, 5, 6]) for (const k of G) assert.ok(!stored.areas[i].levels[k].startsWith('· '), `옛 ${si} ${i} ${k}`);
      const before = JSON.stringify(stored);
      const out = rubricToDefault(stored, type, { weights: true });
      assert.equal(JSON.stringify(stored), before, '받은 것을 고치지 않는다');
      assert.deepEqual(out.areas, d.areas, `${type} 옛 ${si}: 수준 문장 · 설명 · 가중치 모두 새 기본값`);
      assert.deepEqual(out.fatal, d.fatal); assert.deepEqual(out.from, stored.from);
      assert.equal(rubricToDefault(out, type, { weights: true }), null, '두 번째는 바꿀 것 없음');
      // 가중치를 보지 않을 때 (한 번 옮긴 뒤): 문장만
      const noW = rubricToDefault(stored, type);
      assert.deepEqual(noW.areas.map((a) => a.w), RUBRIC_W_OLD); assert.deepEqual(noW.areas.map((a) => a.levels), d.areas.map((a) => a.levels));
      // 교관이 고친 영역 · 가중치는 그대로
      const edited = JSON.parse(before);
      edited.areas[2].levels.A += ' (교관 수정)'; edited.areas[6].desc = '교관이 쓴 설명'; edited.areas[0].w = 15; edited.areas[1].w = 25;
      const e = rubricToDefault(edited, type, { weights: true });
      assert.deepEqual(e.areas[2].levels, edited.areas[2].levels); assert.equal(e.areas[6].desc, '교관이 쓴 설명');
      assert.deepEqual(e.areas.map((a) => a.w), [15, 25, 20, 20, 5, 5, 10], '하나라도 바꾼 가중치는 그대로');
      for (const i of [0, 1, 3, 4, 5, 6]) assert.deepEqual(e.areas[i].levels, d.areas[i].levels);
    });
    // 2 임무분석 A 가 「핵심과업」 이던 옛 글도 옮긴다
    const old0 = RUBRIC_OLD_SETS[type][0], term = { areas: d.areas.map((a, i) => ({ ...a, levels: { ...old0.levels[i] } })), fatal: [] };
    term.areas[1].levels.A = term.areas[1].levels.A.replace('주요과업', '핵심과업'); assert.match(term.areas[1].levels.A, /핵심과업/);
    assert.deepEqual(rubricToDefault(term, type).areas[1].levels, d.areas[1].levels);
    // 이미 새 기본값 · 영역 수가 다른 것 · 빈 값
    assert.equal(rubricToDefault(JSON.parse(JSON.stringify(d)), type, { weights: true }), null);
    assert.equal(rubricToDefault({ areas: d.areas.slice(0, 6) }, type, { weights: true }), null);
    assert.equal(rubricToDefault(null, type), null);
  }
});

