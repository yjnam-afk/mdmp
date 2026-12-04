// 문제지 「지형분석」 탭의 표 — 행 만들기 · 합치기 · AI 응답 읽기 (shared/terrainRows.js · hq/terrainDraft.js 의 순수 부분).
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」 「메모는 왜 있는거지?」 「지형분석은 아직 갈길이 멀다」)
//   분석 칸은 aetem 숫자만 · 이름 없는 봉우리는 「752고지」 · 작전지역 밖은 out · 교관이 고친 칸은 다시 분석해도 남는다 · AI 는 빈 칸에만 · 메모는 원문에 있는 이름 · 좌표만 행으로
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hillName, fixHill, opKind, opRows, relinkRoutes, bnType, tidyReason, bnTable, obLine, ctlOf, kmToLine, mergeRows, fillCells, needCells, hasBasis, rowsStamp, obsKey, vetCells, numbered, sumFacts, cleanCell, draftCells, draftSum, memoRows, KT_DET, KT_LLM, ROWS_V, MIG_V } from '../../shared/terrainRows.js';
import { ktRows, terrainSave, tbSave } from '../src/map/terrainShape.js';
import { terrainDraftWith, cellsPrompt } from '../src/hq/terrainDraft.js';
import { gridPoints } from '../src/hq/orderGeo.js';

const RING = [[128.30, 37.55], [128.40, 37.55], [128.40, 37.65], [128.30, 37.65]];
const pt = (x, y, properties = {}) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x, y] }, properties });

test('hillName: 이름 없는 봉우리 = 752고지 · 「691고지」 는 해발이 같을 때만 그대로 (다르면 「691고지 부근」) · 그 밖의 이름은 (표고)', () => {
  assert.equal(hillName('', 752.4), '752고지');
  assert.equal(hillName('691고지', 669), '691고지 부근'); // 가까운 봉우리의 이름 + 그 점의 해발 (검수 2026-12-03 「691고지 · 표고 669 m」)
  assert.equal(hillName('691고지', 690), '691고지'); assert.equal(hillName('691고지', null), '691고지');
  assert.equal(hillName('태기산', 1258), '태기산 (1,258 m)');
  assert.equal(hillName('태기산', null), '태기산');
  assert.equal(hillName('', null), '');
  assert.equal(fixHill('무명고지 (752 m)'), '752고지');
  assert.equal(fixHill(' (1,258 m)'), '1258고지');
  assert.equal(fixHill('태기산 (1,258 m)'), '태기산 (1,258 m)');
});

test('opRows: 번호 없는 행 (id 는 자리로) · 분석 = 후보 종류 + 표고 · 작전지역 밖이면 out', () => {
  const rows = opRows([pt(128.35, 37.6, { candidate_: 'dem_peak' }), pt(128.45, 37.6, { candidate_: 'route_adjacent' }), pt(128.36, 37.61, {})], [{ name: '', elev: 752 }, { name: '691고지', elev: 669 }], RING);
  assert.deepEqual(rows[0], { id: 'op128350_37600', k: 'op', src: 'auto', loc: '752고지', an: '봉우리 · 표고 752 m', blue: '', red: '', use: '', ll: [128.35, 37.6] });
  // 옛 고정 경로 기준의 「접근로 인접」 은 쓰지 않는다 · 이름의 봉우리가 아니면 「부근 · 이 지점 표고」
  assert.equal(rows[1].loc, '691고지 부근'); assert.equal(rows[1].an, '고지 · 이 지점 표고 669 m'); assert.equal(rows[1].out, 1);
  assert.equal(rows[2].loc, ''); assert.equal(rows[2].an, ''); // 모르는 것은 빈 칸
  assert.equal(opKind('something_else'), '');
});

const FACTS = {
  O: [{ label: '접근로 1 관측 구간', value: '4.8 km / 14.1 km', pending: false }, { label: '접근로 1 사각 구간', value: '2.6 km (산주골~691고지)', pending: false }, { label: '접근로 2 관측 구간', value: null, pending: true },
    { label: '접근로 1 화력우세/경합 구간', value: '4.4 km / 0.1 km', pending: false }],
  C: [{ label: '접근로 1 은폐 구간 / 노출 구간', value: '2.2 km / 11.9 km', pending: false }, { label: '접근로 1 최장 노출 구간', value: '5.5 km (수리봉골~둔지골)', pending: false }],
  Ob: [{ label: '접근로 1 하천 도하', value: '2회', pending: false }, { label: '접근로 2 하천 도하', value: '1회', pending: false }, { label: '접근로 1 고개 통과', value: '없음', pending: false },
    { label: '궤도 통행불가 면적', value: '165 km² / 작전지역 230 km²', pending: false }, { label: '이동장애물·도로 차단', value: '0건 / 0건', pending: false }]
};
test('obLine: 장애물 표 위 한 줄 (접근로별 행은 접근로 표에서 온다 — shared/avenueRows.js routeRows · relinkRoutes)', () => {
  assert.equal(obLine(FACTS), '하천 도하 3회 · 궤도 통행불가 165 / 230 km²');
  assert.equal(obLine({ Ob: [] }), '');
});

test('bnType · tidyReason: aetem 칸을 우리말 유형으로 · 까닭 글에서 폭 · 내부 점수를 뺀다', () => {
  assert.equal(bnType({ candidat_1: 'road', dominant_c: 'ROAD_BILATERAL_SQUEEZE' }), '도로 협소');
  assert.equal(bnType({ candidat_1: 'structure' }), '구조물');
  assert.equal(bnType({ candidat_1: 'terrain', dominant_c: 'VALLEY_RIDGE_PASS' }), '계곡·고개');
  assert.equal(bnType({ candidat_1: 'road', bridge_fla: true }), '교량');
  assert.equal(bnType({}), '');
  assert.equal(tidyReason('양측 압박 협소 도로(폭 10.0m, 최소 10.0m) — 양측 4면 제약, 압박도 0.87'), '양측 압박 협소 도로 · 양측 4면 제약');
  assert.equal(tidyReason('계곡-능선 교차점(폭 10.0m) — 양측 급경사+NO_GO, 압박도 0.90'), '계곡 · 능선 교차점 · 양측 급경사+통행 불가');
});

test('bnTable: 작전지역 안이거나 접근로 300 m 안 · 점수 높은 8개 · 분석 = 폭 · 우회 · 까닭 · 걸친 접근로', () => {
  const route = { pts: [[128.41, 37.60], [128.45, 37.60]] };
  const fs = [
    pt(128.35, 37.60, { candidat_1: 'road', min_width_: 10, detour_rat: 3, score_tota: 0.44, reason_tex: '양측 압박 협소 도로(폭 10.0m, 최소 10.0m) — 양측 4면 제약, 압박도 0.87' }),
    pt(128.43, 37.6005, { candidat_1: 'structure', min_width_: 14.14, detour_rat: 1, score_tota: 0.9, reason_tex: '건물 양측 압착 통로(폭 14.1m) — 4면 건물 제약, 압박도 0.61' }), // 밖 · 접근로 위
    pt(128.48, 37.70, { candidat_1: 'road', score_tota: 0.99 }), // 밖 · 접근로에서 멀다 → 뺀다
    ...Array.from({ length: 9 }, (_, i) => pt(128.31 + i / 100, 37.56, { candidat_1: 'terrain', score_tota: 0.1 + i / 100 }))
  ];
  const rows = bnTable(fs, RING, [route]);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows[0], { id: 'bn128430_37601', k: 'bn', src: 'auto', loc: '구조물', an: '최소 폭 14.1 m · 건물 양측 압착 통로 · 4면 건물 제약 · A1 위', blue: '', red: '', use: '', ll: [128.43, 37.6005], out: 1 });
  assert.equal(rows[1].an, '최소 폭 10 m · 우회 3.0배 · 양측 압박 협소 도로 · 양측 4면 제약');
  assert.ok(!rows.some((r) => r.ll[0] === 128.48));
  assert.ok(kmToLine([128.43, 37.6005], route.pts) < 0.1);
});

test('ktRows: 752고지 · 2 km 안 접근로 · 지역 밖 · 옛 고정 경로의 「접근로 통제」 는 싣지 않는다', () => {
  const rows = ktRows([pt(128.35, 37.6, { kt_id: 0, grade: 4, reason: '관측우세' }), pt(128.45, 37.6, { kt_id: 2, grade: 3, reason: '접근로 통제, 사격우세' })], [{ name: '', elev: 752 }, { name: '태기산', elev: 1258 }], RING, [{ pts: [[128.44, 37.60], [128.47, 37.60]] }]);
  assert.deepEqual(rows[0], { id: 'kt0', name: '752고지', note: '관측우세', grade: 4, ll: [128.35, 37.6], src: 'auto' });
  assert.deepEqual(rows[1], { id: 'kt2', name: '태기산 (1,258 m)', note: '사격우세', grade: 3, ll: [128.45, 37.6], src: 'auto', ctl: 'A1', out: 1 });
  assert.equal(ctlOf([128.45, 37.6], []), '');
});

test('mergeRows: 고친 칸은 남고 · 지운 행은 안 돌아오고 · AI 칸은 분석 글이 같을 때만 남는다', () => {
  const old = [
    { id: 'a', k: 'op', src: 'auto', loc: '752고지', an: '봉우리 · 표고 752 m', blue: 'AI 글', red: '교관 글', use: '', ed: ['red'] },
    { id: 'b', k: 'op', src: 'auto', loc: '691고지', an: '옛 분석', blue: 'AI 글 2', red: '', use: '' },
    { id: 'c', k: 'op', src: 'auto', loc: '고친 이름', an: 'x', blue: '', red: '', use: '', ed: ['loc'] },      // 새 분석에 없지만 고친 행 → 남는다
    { id: 'd', k: 'op', src: 'auto', loc: '사라질 행', an: 'x', blue: 'AI', red: '', use: '' },                   // 새 분석에 없고 고치지 않았다 → 사라진다
    { id: 'h1', k: 'x', src: 'hand', loc: '손으로', an: '', blue: '', red: '', use: '' }, { id: 'mO1', k: 'x', src: 'ord', loc: 'A고지', an: '관측 가능', blue: '', red: '', use: '' }
  ];
  const auto = [{ id: 'a', k: 'op', src: 'auto', loc: '752고지', an: '봉우리 · 표고 752 m', blue: '', red: '', use: '' }, { id: 'b', k: 'op', src: 'auto', loc: '691고지', an: '새 분석', blue: '', red: '', use: '' },
    { id: 'g', k: 'op', src: 'auto', loc: '지운 행', an: '', blue: '', red: '', use: '' }, { id: 'n', k: 'op', src: 'auto', loc: '새 행', an: '', blue: '', red: '', use: '' }];
  const out = mergeRows(old, ['g'], auto);
  assert.deepEqual(out.map((r) => r.id), ['a', 'b', 'n', 'c', 'h1', 'mO1']);
  assert.deepEqual(out[0], { id: 'a', k: 'op', src: 'auto', loc: '752고지', an: '봉우리 · 표고 752 m', blue: 'AI 글', red: '교관 글', use: '', ed: ['red'] });
  assert.equal(out[1].an, '새 분석'); assert.equal(out[1].blue, ''); // 근거가 바뀌었다 — AI 칸을 비워 다시 쓰게
  // 중요지형지물: 전에 저장된 행 (ed: 1 = 행 전체를 고쳤다) 은 그대로 · 같은 id 인데 자리가 다르면 다른 지형
  const kt = mergeRows([{ id: 'kt0', name: '내가 고친 이름', note: 'n', ll: [128.35, 37.6], src: 'auto', ed: 1 }, { id: 'kt2', name: 'x', note: 'y', ll: [128.0, 37.0], src: 'auto', blue: 'AI' }],
    [], [{ id: 'kt0', name: '752고지', note: '관측우세', ll: [128.35, 37.6], src: 'auto' }, { id: 'kt2', name: '691고지', note: '사격우세', ll: [128.378, 37.59], src: 'auto' }], KT_DET, KT_LLM);
  assert.equal(kt[0].name, '내가 고친 이름'); assert.equal(kt[1].name, '691고지'); assert.equal(kt[1].blue, undefined); assert.equal(kt.length, 2);
});

test('fillCells · needCells: AI 는 빈 칸에만 — 글이 있는 칸 · 교관이 비운 칸 (ed) 은 건드리지 않는다', () => {
  const rows = [{ id: 'a', an: '봉우리', blue: '', red: '교관', use: '', ed: ['use'] }, { id: 'b', an: '', blue: '', red: '', use: '' }];
  assert.equal(needCells(rows), true);
  // 분석 글이 없는 행 (이름만 있는 명령서 행) 은 AI 를 부를 까닭이 아니다
  assert.equal(needCells([rows[1]]), false); assert.equal(hasBasis({ note: '관측우세' }), true); assert.equal(hasBasis({ an: ' ' }), false);
  // 표의 재료 지문: 분석 글이 바뀌면 달라지고, 이름 (위치) 만 바뀌면 같다
  assert.equal(rowsStamp([{ id: 'a', loc: 'x', an: '1' }]), rowsStamp([{ id: 'a', loc: 'y', an: '1' }])); assert.notEqual(rowsStamp([{ id: 'a', an: '1' }]), rowsStamp([{ id: 'a', an: '2' }]));
  assert.equal(obsKey([[128.4, 37.6], [128.3, 37.5]]), obsKey([[128.3, 37.5], [128.4, 37.6]])); assert.equal(obsKey([]), '');
  const out = fillCells(rows, { a: { blue: 'B', red: 'R', use: 'U' }, zz: { blue: 'x' } });
  assert.deepEqual(out[0], { id: 'a', an: '봉우리', blue: 'B', red: '교관', use: '', ed: ['use'] });
  assert.equal(out[1], rows[1]); // 응답에 없는 행은 그대로
  assert.equal(needCells([{ id: 'a', an: '봉우리', blue: 'x', red: 'y', use: '', ed: ['use'] }]), false);
});

test('numbered: 관측·사계 = OP1 … 뒤에 접근로 A1 … · 장애물 = B1 …', () => {
  const n = numbered('O', [{ id: 'rt1', k: 'rt' }, { id: 'op1', k: 'op' }, { id: 'mO1', k: 'x' }]);
  assert.deepEqual(n.map((x) => x.num), ['OP1', 'OP2', 'A1']);
  assert.deepEqual(numbered('Ob', [{ id: 'x', k: 'bn' }, { id: 'y', k: 'bn' }]).map((x) => x.num), ['B1', 'B2']);
});

test('sumFacts: 종합 다섯 행의 핵심 사실 — 분석 요약 문장 + 표에서 센 것 · 재료가 없으면 빈 칸', () => {
  const f = sumFacts({ an: { obLine: '하천 도하 1회 · 궤도 통행불가 12 / 17 km²', facts: { O: { sum: ['접근로 1 사각 구간 0.3 km (박사골).'] }, C: { sum: [] }, Ob: { sum: ['x'] }, A: { sum: ['접근로 1개.'] } } },
    tb: { O: { rows: [{ k: 'op' }, { k: 'op' }, { k: 'rt' }] }, Ob: { rows: [{ k: 'bn' }] } }, kt: [{ name: '무명고지 (752 m)', out: 1 }, { name: '691고지' }] });
  assert.deepEqual(f, { O: '관측소 2곳. 접근로 1 사각 구간 0.3 km (박사골).', C: '', Ob: '애로지역 1곳. 하천 도하 1회 · 궤도 통행불가 12 / 17 km².', K: '중요지형지물 2곳 (752고지 · 691고지) · 작전지역 밖 1곳.', A: '' });
  // 접근로 줄은 접근로 표에서 센다: 이동 수단마다 몇 개 · 주 접근로
  const av = { rows: [{ t: 'trk', id: 'A1', cls: 'main', axis: '424번', km: 8.7, inKm: 7.3 }, { t: 'trk', id: 'A2', cls: 'sub', km: 9.3 }, { t: 'foot', id: 'A1', cls: 'main', km: 12.1, inKm: 0 }] };
  assert.equal(sumFacts({ av, avNames: { trk: '기계화', foot: '보병' } }).A, '접근로 기계화 2 · 보병 1개 (우리 작전지역 통과 1개). 주 접근로: 기계화 A1 (424번) 8.7 km · 작전지역 안 7.3 km / 보병 A1 12.1 km.');
  // 접근로별 요약 문장은 기준 유형 (an.rt 의 앞 글자) 것이다 — 어느 유형 기준인지 앞에 밝힌다 (검수 2026-12-03 「종합이 마지막에 받은 유형 값으로 덮인다」)
  assert.equal(sumFacts({ an: { rt: 'trk:abc', facts: { O: { sum: ['A1 사각 2.7 km.'] } } }, tb: {}, avNames: { trk: '기계화' } }).O, '기계화 기준 — A1 사각 2.7 km.');
  assert.deepEqual(sumFacts({}), { O: '', C: '', Ob: '', K: '', A: '' });
});

test('cleanCell · draftCells: 40자 · 마침표 빼기 · 「없음」 은 빈 칸 · 보낸 번호만 받는다', () => {
  assert.equal(cleanCell(' - 주방어 전면 감제 가능. '), '주방어 전면 감제 가능');
  assert.equal(cleanCell('없음'), ''); assert.equal(cleanCell(null), '');
  const long = cleanCell('도로 축선 관측 및 화력 유도 가능 · 적 기동로 조기 식별 가능 · 야간 감시장비 운용 필요');
  assert.ok(long.length <= 40 && !/[·,\s]$/.test(long));
  const c = draftCells({ OP1: { blue: '관측 유리.', red: '없음', use: 'OP 운용' }, OP9: { blue: '모르는 행' }, A1: 'x' }, { OP1: 'op1', A1: 'rt1' });
  assert.deepEqual(c, { op1: { blue: '관측 유리', red: '', use: 'OP 운용' } });
  assert.deepEqual(draftSum({ rows: { O: { blue: 'a', red: 'b', use: 'c' }, Z: { blue: 'x' } }, concl: { good: '횡격실 능선 방어 유리.', key: '691고지' } }), { rows: { O: { blue: 'a', red: 'b' } }, concl: { good: '횡격실 능선 방어 유리', bad: '', key: '691고지' } });
});

const MEMO = { obs: '휘닉스평창 일대 A고지(DG43235868□), B고지(DG44095820□) 일대 관측 가능', cover: '후군동길 종심으로 이어지는 도로상 좌우에 발달한 횡격실 능선', obst: '6번 도로, 424번 도로', key: '창동리(DG4562□) 일대 고지군, 봉평정비공장(DG45116203□)' };
const toLL = (g) => gridPoints(g)[0] || null;
test('memoRows: 메모를 행으로 — 이름 · 좌표는 원문에 있는 것만 (지어낸 좌표는 표식 없음 · 지어낸 이름은 버린다)', () => {
  const j = { rows: [{ tab: 'O', name: 'A고지', grid: 'DG43235868', text: '관측 가능' }, { tab: 'O', name: 'B고지', grid: 'DG99999999', text: '관측 가능.' }, { tab: 'O', name: 'Z고지', grid: '', text: '없는 지형' },
    { tab: 'K', name: '봉평정비공장', grid: '52S DG 4511 6203', text: '' }, { tab: 'K', name: '창동리', grid: 'DG4562', text: '일대 고지군' }, { tab: 'Ob', name: '6번 도로', grid: '', text: '' }, { tab: 'X', name: 'A고지' }, { tab: 'C', name: '', text: '횡격실 능선 발달' }], rest: '남은 문장' };
  const { rows, rest, ord } = memoRows(j, MEMO, toLL, null);
  assert.equal(rest, '남은 문장');
  // 두 행에 같은 글 「관측 가능」 = 한 지형의 서술이 아니다 → 분석 칸을 비우고 (이름 · 좌표만) · 좌표도 글도 없는 B고지 (지어낸 좌표) 는 행으로 만들지 않는다 · 원문은 표 아래 줄 (ord) 에
  assert.deepEqual(rows.O.map((r) => [r.id, r.loc, r.an, !!r.ll, r.src]), [['mO1', 'A고지', '', true, 'ord']]);
  assert.equal(ord.O, MEMO.obs); assert.equal(ord.Ob, MEMO.obst); assert.equal(ord.K, MEMO.key); assert.equal(ord.C, undefined); // K: 「봉평정비공장」 행의 사유가 비어 있다 → 원문을 표 아래에
  assert.ok(Math.abs(rows.O[0].ll[0] - 128.36) < 0.02 && Math.abs(rows.O[0].ll[1] - 37.566) < 0.02);
  assert.deepEqual(rows.K.map((r) => [r.id, r.name, r.note, !!r.ll]), [['mK1', '봉평정비공장', '', true], ['mK2', '창동리', '일대 고지군', true]]);
  assert.deepEqual(rows.Ob, []); // 이름뿐인 행 (「6번 도로」) 은 만들지 않는다 — 빈 행이 표를 채웠다 (검수 2026-12-03)
  assert.deepEqual(rows.C.map((r) => [r.loc, r.an]), [['', '횡격실 능선 발달']]);
  assert.deepEqual(memoRows(null, MEMO, toLL), { rows: { O: [], C: [], Ob: [], K: [] }, rest: '', ord: {} });
  assert.equal(MIG_V, 2);
});

test('terrainDraftWith (사내 AI 를 흉내 낸 chat): 메모 옮기기 · 표 칸 · 종합 — 프롬프트에 행과 명령서가 들어가고 응답은 걸러진다', async () => {
  const s = { ours: '제1대대', type: '방어', area: '평창', order: '1. 상황 … 6번 도로 축선' }, seen = [];
  const fake = (reply) => async (sys, prompt) => { seen.push(prompt); return typeof reply === 'string' ? reply : '```json\n' + JSON.stringify(reply) + '\n```'; };
  const m = await terrainDraftWith(fake({ rows: [{ tab: 'O', name: 'A고지', grid: 'DG43235868', text: '관측 가능' }, { tab: 'K', name: '없는 곳', grid: 'DG11112222', text: '' }], rest: '' }), { kind: 'memo', memo: MEMO, s });
  assert.equal(m.rows.O.length, 1); assert.equal(m.rows.K.length, 0); assert.ok(m.rows.O[0].ll);
  assert.ok(seen[0].includes('A고지(DG43235868□)'));
  // 메모가 비어 있으면 AI 를 부르지 않는다
  const none = await terrainDraftWith(async () => { throw new Error('부르면 안 된다'); }, { kind: 'memo', memo: {}, s });
  assert.deepEqual(none.rows, { O: [], C: [], Ob: [], K: [] });
  const rows = [{ n: 'OP1', loc: '752고지', an: '봉우리 · 표고 752 m' }, { n: 'A1', loc: '접근로 1', an: '관측 구간 1.8 km / 전체 2.6 km' }];
  // 응답 거르기: 그 행의 지명 · 수치가 없는 칸 (「OP 운용」) · 행에 없는 수치가 든 칸 (「3.0 km」) 은 비운다
  const c = await terrainDraftWith(fake({ OP1: { blue: '752고지에서 6번 도로 축선 관측 가능.', red: '752고지 반경 3.0 km 감제', use: 'OP 운용' }, B7: { blue: 'x' } }), { kind: 'O', rows, s });
  assert.deepEqual(c, { cells: { OP1: { blue: '752고지에서 6번 도로 축선 관측 가능', red: '', use: '' } } });
  assert.ok(seen[1].includes('적이 쓰는 접근로') && seen[1].includes('주어로 쓴다'));
  // 분석 글이 없는 행은 AI 에 넘기지 않는다
  await terrainDraftWith(fake({}), { kind: 'O', rows: [{ n: 'OP4', loc: 'A고지', an: '' }, rows[0]], s });
  assert.ok(!seen[2].includes('OP4 |'));
  assert.ok(seen[1].includes('OP1 | 752고지 | 봉우리 · 표고 752 m') && seen[1].includes('6번 도로 축선') && seen[1].includes('40자'));
  assert.ok(cellsPrompt('K', rows, s).includes('"blue":"","red":""}') && !cellsPrompt('K', rows, s).includes('"use"'));
  const sum = await terrainDraftWith(fake({ rows: { O: { blue: 'A1 사각 2.7 km 구간 감시 필요', red: '빈말' } }, concl: { good: '701고지 감제 유리', bad: '9.9 km 노출', key: '701고지' } }), { kind: 'S', rows: [{ n: 'O', an: '기계화 기준 — A1 사각 2.7 km (701고지).' }], s });
  assert.deepEqual(sum, { cells: { O: { blue: 'A1 사각 2.7 km 구간 감시 필요', red: '' } }, concl: { good: '701고지 감제 유리', bad: '', key: '701고지' } });
  await assert.rejects(terrainDraftWith(fake('죄송합니다'), { kind: 'O', rows, s }));
  assert.deepEqual(await terrainDraftWith(fake({}), { kind: 'C', rows: [], s }), { cells: {} });
});

test('가까운 접근로까지의 거리 · 되풀이한 칸 버리기 · 이어 붙인 이름과 첫 좌표', () => {
  // 관측소 후보: 3 km 안의 가장 가까운 접근로 (우리가 잰 값) — 멀면 쓰지 않는다
  const routes = [{ pts: [[128.30, 37.50], [128.31, 37.50]] }, { pts: [[128.35, 37.61], [128.40, 37.61]] }];
  assert.equal(opRows([pt(128.35, 37.6, { candidate_: 'dem_peak' })], [{ name: '', elev: 752 }], RING, routes)[0].an, '봉우리 · 표고 752 m · A2에서 1.1 km');
  assert.equal(opRows([pt(128.35, 37.6, { candidate_: 'dem_peak' })], [{ name: '', elev: 752 }], RING, [{ n: 'A3', pts: routes[1].pts }])[0].an, '봉우리 · 표고 752 m · A3에서 1.1 km');
  assert.equal(opRows([pt(128.35, 37.6, {})], [], RING, [routes[0]])[0].an, '');
  // AI 가 그 행의 분석 · 위치를 그대로 돌려준 칸은 영향이 아니다 — 빈 칸
  assert.deepEqual(draftCells({ OP4: { blue: '휘닉스평창 일대 관측 가능.', red: 'A고지', use: '화력유도' } }, { OP4: 'm1' }, ['blue', 'red', 'use'], { OP4: ['A고지', '휘닉스평창 일대 관측 가능'] }), { m1: { blue: '', red: '', use: '화력유도' } });
  // 메모: 「창동리 일대 고지군」 (원문의 낱말을 이어 붙인 이름) 은 받고 · 좌표 여럿이면 원문에 있는 첫 좌표 · 표 이름만 되풀이한 글은 뺀다
  const { rows } = memoRows({ rows: [{ tab: 'K', name: '창동리 일대 고지군', grid: 'DG4562, DG4561', text: '중요지형지물' }, { tab: 'K', name: '창동리 북방 고지', grid: '', text: '' }, { tab: 'Ob', name: '6번 도로', grid: '', text: '장애물' }] }, MEMO, toLL);
  assert.deepEqual(rows.K.map((r) => [r.name, r.note, !!r.ll]), [['창동리 일대 고지군', '', true]]);
  assert.deepEqual(rows.Ob, []);
  // vetCells: 세 행 이상이 같은 틀이면 비운다 (두 접근로의 나란한 문장은 받는다) · 표고 숫자로 만든 없는 이름은 비운다
  const text = { a: 'OP1 A고지 관측', b: 'OP2 B고지 관측', c: 'OP3 C고지 관측' };
  assert.deepEqual(vetCells({ a: { blue: 'A고지 활용 휘닉스평창 관측' }, b: { blue: 'B고지 활용 휘닉스평창 관측' }, c: { blue: 'C고지 활용 휘닉스평창 관측' } }, text, '', ['blue']), {});
  assert.deepEqual(vetCells({ a: { blue: 'A고지 활용 휘닉스평창 관측' }, b: { blue: 'B고지 활용 휘닉스평창 관측' } }, text, '', ['blue']), { a: { blue: 'A고지 활용 휘닉스평창 관측' }, b: { blue: 'B고지 활용 휘닉스평창 관측' } });
  assert.deepEqual(vetCells({ x: { blue: '669m 고지 점령 시 A1 감시' } }, { x: 'OP2 691고지 부근 이 지점 표고 669 m · A1에서 2.3 km' }, '', ['blue']), {});
  assert.deepEqual(vetCells({ x: { blue: '408번 도로 주타격 가능' } }, { x: 'A 접근로 기계화 2' }, '6번 및 424번 도로 축선', ['blue']), {});
});

test('terrainSave: 표 (tb) · 중요지형지물의 새 칸 — 아는 칸만 · 길이 제한 · 고친 칸 이름만', () => {
  const big = 'x'.repeat(999);
  const out = terrainSave({ kt: [{ id: 'kt0', name: '752고지', note: '관측우세', ctl: 'A1', blue: big, red: 'r', out: true, src: 'auto', ed: ['blue', 'hack'], ll: [128.4, 37.6] }, { id: 'mK1', name: '봉평정비공장', src: 'ord' }, { id: 'old', src: 'auto', ed: 1 }],
    tb: { O: { rows: [{ id: 'op<1>', k: 'op', src: 'auto', loc: big, an: big, blue: 'b', red: '', use: 'u', ll: [128.4, 37.6], out: 1, ed: ['blue', 'evil'], junk: 1 }, { id: 'm1', k: 'zz', src: 'ord', loc: 'A고지' }], gone: ['a b', 7] }, Zz: { rows: [] },
      S: { O: { fact: big, blue: 'b', red: 'r', ed: ['fact'] }, Q: { fact: 'x' } }, concl: { good: 'g', bad: big, key: 'k', etc: 'e', ed: ['good'] }, mig: true, ai: { O: 1733200000000, K: 'x', Zz: 3 }, extra: 1 },
    an: { at: 'x', ring: 'r', v: 1, rv: ROWS_V, obLine: '하천 도하 1회', heat: {}, facts: {} } });
  assert.equal(out.kt[0].blue.length, 160); assert.deepEqual(out.kt[0].ed, ['blue']); assert.equal(out.kt[0].ctl, 'A1'); assert.equal(out.kt[0].out, 1);
  assert.equal(out.kt[1].src, 'ord'); assert.equal(out.kt[2].ed, 1);
  assert.deepEqual(Object.keys(out.tb), ['O', 'S', 'concl', 'mig', 'ai']); assert.deepEqual(out.tb.ai, { O: 1733200000000 });
  const r = out.tb.O.rows[0];
  assert.equal(r.id, 'op1'); assert.equal(r.loc.length, 60); assert.equal(r.an.length, 240); assert.deepEqual(r.ed, ['blue']); assert.equal(r.junk, undefined); assert.equal(r.out, 1);
  assert.equal(out.tb.O.rows[1].k, 'x'); assert.deepEqual(out.tb.O.gone, ['ab', '7']);
  assert.deepEqual(Object.keys(out.tb.S), ['O']); assert.equal(out.tb.S.O.fact.length, 400);
  assert.equal(out.tb.concl.bad.length, 200); assert.deepEqual(out.tb.concl.ed, ['good']); assert.equal(out.tb.mig, 1);
  assert.equal(tbSave({ mig: 2, ord: { Ob: '6번 도로, 424번 도로', Zz: 'x', C: ' ' } }).mig, 2); assert.deepEqual(tbSave({ ord: { Ob: '6번 도로', Zz: 'x' } }).ord, { Ob: '6번 도로' });
  assert.equal(terrainSave({ kt: [{ id: 'k', gr: 2 }, { id: 'j', gr: 9 }] }).kt[0].gr, 2); assert.equal(terrainSave({ kt: [{ id: 'j', gr: 9 }] }).kt[0].gr, undefined);
  assert.equal(out.an.rv, ROWS_V); assert.equal(out.an.obLine, '하천 도하 1회');
  assert.deepEqual(tbSave({}), {});
});
