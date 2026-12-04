// 문제지 「지형분석 › 접근로」 — 순수 함수 (shared/avenueRows.js · shared/tm.js · map/avenues.js 의 계산 없는 부분) 와 학생에게 가는 문제지 자료 거르기 (tasks/model.js studentBrief).
//   사용자 결정 (2026-12-03): 접근로는 aetem 방식 · 기준 그대로 · 이동 수단마다 따로 · 목표는 상급부대 수준 · 우리 작전지역을 지나는 구간을 따로 · 주 / 보조는 명령서가 먼저 (없으면 aetem 규칙) · 교관이 고친 것은 다시 분석해도 남는다.
//   여기서는 aetem 을 부르지 않는다 (길은 aetem 이 만든다 — 우리는 자르고 · 이름 붙이고 · 합치고 · 등급을 매길 뿐이다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AV_TYPES, AV_ROUTE, AV_PROFILE, AV_CRIT, AV_BASIS, AV_BASIS_STUDENT, noAetem, typeOf, clipToRing, overlap, lineKm, simplify, resample, hullRing, nearHills, isHill, inRing, factsOf, rankGrades, autoGrades, gradeOf, renumber, mergeRows, patchRow, fillCells, needDraft, cleanCell, routeRows, hqQuote, axisNames, axisTokens, avenueFp, avenueSave, hoursText, kmText } from '../../shared/avenueRows.js';
import { toTM, fromTM, tmRectOf, tmQuad, tmFrac } from '../../shared/tm.js';
import { relinkRoutes } from '../../shared/terrainRows.js';
import { isManeuver, unitKind, unitGroups, startsFor, situationOf, objectiveOf, orderPlaces, orderAxes, axisShare, matchAxis, classify, dismountPoint, candidatesOf, draftPrompt, draftCells, draftRows, vetDraft, geoOut, inExtent, axisCover, fenceOf, detourKm, kmInside, infilTargets, objGap, roadNotes } from '../src/map/avenues.js';
import { studentBrief } from '../src/tasks/model.js';
import { terrainSave } from '../src/map/terrainShape.js';

const SQ = [[128.30, 37.60], [128.40, 37.60], [128.40, 37.66], [128.30, 37.66]]; // 우리 작전지역 (네모)
const near = (a, b, e = 1e-4) => Math.abs(a - b) <= e;

test('좌표 (shared/tm.js): 5186 ↔ 경위도 왕복 · 외접 상자에서 5186 사각형을 되찾는다 · 그림 안의 자리', () => {
  const [x, y] = toTM(128.3776, 37.6345), back = fromTM(x, y);
  assert.ok(near(back[0], 128.3776, 1e-7) && near(back[1], 37.6345, 1e-7));
  assert.ok(x > 300000 && x < 340000 && y > 540000 && y < 580000); // 중부원점 (127E 38N · 20만 · 60만) 에서 동쪽 약 120 km · 남쪽 약 40 km
  // 5186 사각형 → 네 모서리의 경위도 외접 상자 → 다시 사각형 (1 cm 안)
  const rect = [320000, 555000, 329000, 561000], q = tmQuad(rect);
  const box = [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
  const got = tmRectOf(box);
  assert.ok(got.every((v, i) => Math.abs(v - rect[i]) < 0.6), JSON.stringify(got)); // 모서리 좌표를 여섯 자리로 반올림한 만큼 (0.1 m 쯤) 만 다르다
  // 경위도 사각형에 그대로 폈다면 모서리가 수십 m 어긋난다 — 그래서 네 모서리 (quad) 에 편다
  const nw = fromTM(rect[0], rect[3]);
  assert.ok(Math.abs(nw[0] - box[0]) * 88000 > 20 || Math.abs(nw[1] - box[3]) * 111000 > 20);
  const f = tmFrac(rect, ...fromTM(322250, 559500));
  assert.ok(near(f[0], 0.25, 1e-6) && near(f[1], 0.25, 1e-6)); // 왼쪽 위가 (0, 0)
  assert.equal(tmRectOf([1, 2, 3]), null); assert.equal(tmRectOf([129, 37, 128, 38]), null);
});

test('clipToRing: 우리 작전지역 안 구간 · 진입 · 이탈점 (경계에서 보간) — 구역 안에서 출발하면 진입점이 없다', () => {
  const through = clipToRing([[128.25, 37.63], [128.35, 37.63], [128.45, 37.63]], SQ);
  assert.equal(through.runs.length, 1);
  assert.deepEqual(through.ent, [128.3, 37.63]); assert.deepEqual(through.ext, [128.4, 37.63]);
  assert.ok(near(through.km, lineKm([[128.3, 37.63], [128.4, 37.63]]), 0.02));
  const inside = clipToRing([[128.32, 37.61], [128.35, 37.63], [128.45, 37.63]], SQ);
  assert.equal(inside.ent, null); assert.deepEqual(inside.ext, [128.4, 37.63]);
  const ends = clipToRing([[128.25, 37.63], [128.35, 37.63]], SQ);
  assert.deepEqual(ends.ent, [128.3, 37.63]); assert.equal(ends.ext, null); // 구역 안에서 끝난다
  // 나갔다가 다시 들어오는 길: 구간 둘 · 첫 진입 · 마지막 이탈
  const twice = clipToRing([[128.25, 37.61], [128.35, 37.61], [128.35, 37.58], [128.38, 37.58], [128.38, 37.62], [128.45, 37.62]], SQ);
  assert.equal(twice.runs.length, 2); assert.deepEqual(twice.ent, [128.3, 37.61]); assert.deepEqual(twice.ext, [128.4, 37.62]);
  // 경계를 넘는 모든 점 (지도의 고리는 이 점마다 — 검수 2026-12-03 「구역을 여러 번 넘나드는 접근로의 고리가 하나만」) · 구간마다 길이
  assert.equal(twice.gates.length, 4); assert.deepEqual(twice.gates[0], [128.3, 37.61]); assert.deepEqual(twice.gates[3], [128.4, 37.62]); assert.equal(twice.kms.length, 2); assert.ok(twice.kms[0] > 4 && twice.kms[1] > 3);
  assert.equal(detourKm(twice.runs.flat().length ? [[128.25, 37.61], [128.35, 37.61], [128.35, 37.58], [128.38, 37.58], [128.38, 37.62], [128.45, 37.62]] : [], SQ) > 2, true); // 나갔다 다시 들어온다 (밖 구간 약 4.8 km)
  assert.equal(detourKm([[128.25, 37.63], [128.45, 37.63]], SQ), 0); assert.equal(detourKm([[128.35, 37.63], [128.45, 37.63]], SQ), 0); // 지나가기만 · 나가기만 하는 길은 우회가 아니다
  assert.deepEqual(clipToRing([[128.1, 37.5], [128.2, 37.5]], SQ), { runs: [], km: 0, ent: null, ext: null, gates: [], kms: [] }); // 지나지 않는다
  assert.deepEqual(clipToRing([[128.35, 37.63]], SQ).runs, []); assert.deepEqual(clipToRing([[128.25, 37.63], [128.45, 37.63]], null).runs, []);
});

test('overlap: 150 m 안으로 겹치는 비율 (aetem 후보 겹침 판정 폭)', () => {
  const a = Array.from({ length: 50 }, (_, i) => [128.30 + i * 0.002, 37.60]);
  assert.equal(overlap(a, a), 1);
  assert.equal(overlap(a, a.map((p) => [p[0], p[1] + 0.0005])), 1);   // 55 m 옆 = 같은 길
  assert.equal(overlap(a, a.map((p) => [p[0], p[1] + 0.01])), 0);     // 1.1 km 옆 = 다른 길
  assert.equal(overlap([], a), 0);
});

const FACTS = {
  O: [{ label: '궤도 이동로 1 관측 구간', value: '3.1 km / 8.7 km', note: null, pending: false }, { label: '궤도 이동로 1 사각 구간', value: '2.5 km (701고지)', pending: false },
    { label: '궤도 이동로 1 화력우세/경합 구간', value: '0.6 km / 0.0 km', pending: false }, { label: '궤도 이동로 2 관측 구간', value: null, note: '관측소(OP) 미배치', pending: false }],
  C: [{ label: '궤도 이동로 1 은폐 구간 / 노출 구간', value: '0.2 km / 8.5 km', pending: false }, { label: '궤도 이동로 1 최장 노출 구간', value: '8.0 km', pending: false },
    { label: '궤도 이동로 2 은폐 구간 / 노출 구간', value: '0.3 km / 9.0 km', pending: false }, { label: '궤도 이동로 10 은폐 구간 / 노출 구간', value: '9.9 km / 0.1 km', pending: false }],
  Ob: [{ label: '궤도 이동로 1 하천 도하', value: '2회', pending: false }, { label: '궤도 이동로 1 고개 통과', value: '갈정지재(734m) · 무명고개', pending: false }, { label: '궤도 이동로 2 하천 도하', value: '1회', note: '하천 자료 결측', pending: false }, { label: '궤도 이동로 2 고개 통과', value: '없음', pending: false }]
};
test('factsOf: aetem terrain-facts 의 접근로별 줄 → 평가 재료 (숫자) 와 표의 글 — 값이 없는 줄은 뺀다 · 화력 줄은 쓰지 않는다', () => {
  const a = factsOf(FACTS, '궤도 이동로 1');
  assert.deepEqual(a.nums, { see: 3.1, len: 8.7, hid: 0.2, exp: 8.5, long: 8, river: 2, pass: 2 });
  assert.deepEqual(a.facts, { o: '관측 3.1 / 8.7 km · 사각 2.5 km (701고지)', c: '은폐 0.2 / 노출 8.5 km · 최장 노출 8.0 km', ob: '하천 도하 2회 · 고개 갈정지재(734m) · 무명고개' });
  const b = factsOf(FACTS, '궤도 이동로 2');
  assert.deepEqual(b.nums, { hid: 0.3, exp: 9, pass: 0 }); // 관측소 미배치 → 관측 없음 · 하천 자료 결측 → 도하 횟수를 세지 않는다
  assert.equal(b.facts.o, ''); assert.equal(b.facts.ob, '하천 도하 1회 · 고개 통과 없음');
  assert.deepEqual(factsOf(null, '궤도 이동로 1'), { nums: {}, facts: { o: '', c: '', ob: '' } });
});

test('평가 등급 (aetem aoaAutoGrades.ts 그대로): 상대 순위 ≤ 0.34 양호 · ≤ 0.67 보통 · 그 위 불량 · 차이가 임계 이하면 모두 보통', () => {
  assert.deepEqual(rankGrades([1, 2, 3]).grades, ['good', 'fair', 'poor']);
  assert.deepEqual(rankGrades([3, 1]).grades, ['poor', 'good']);
  assert.deepEqual(rankGrades([5]).grades, ['good']);
  assert.deepEqual(rankGrades([1, 1, 2]).grades, ['good', 'good', 'poor']);                // 동률은 같은 등급
  assert.deepEqual(rankGrades([1, 1, 2], [9, 3, 0]).grades, ['fair', 'good', 'poor']);     // 동률은 보조 지표로
  assert.deepEqual(rankGrades([0.50, 0.54], null, { min: 0.05 }), { grades: ['fair', 'fair'], flat: true }); // 5 %p 이하
  assert.deepEqual(rankGrades([10, 10.4], null, { min: 0.05, relative: true }).flat, true);                    // 최댓값의 5 % 이하
  assert.deepEqual(rankGrades([10, 12], null, { min: 0.05, relative: true }).grades, ['good', 'poor']);
  const rows = [
    { g: 'a', km: 8.7, h: 0.19, nums: { see: 3.1, len: 8.7, hid: 0.2, exp: 8.5, long: 8, river: 0, pass: 0 } },
    { g: 'b', km: 12, h: 0.4, nums: { see: 1, len: 12, hid: 6, exp: 6, long: 2, river: 2, pass: 1 } },
    { g: 'c', km: 0, h: 0, nums: {} } // 재료가 없는 접근로 (손으로 넣은 빈 행) 는 등급이 없다
  ];
  const g = autoGrades(rows);
  assert.deepEqual(g.a, { goal: 'good', mob: 'good', obs: 'poor', cov: 'poor', obst: 'good' }); // 짧고 빠르다 · 많이 관측되고 많이 노출된다 (적에게 불리) · 장애물 없음
  assert.deepEqual(g.b, { goal: 'poor', mob: 'poor', obs: 'good', cov: 'good', obst: 'poor' });
  assert.deepEqual(g.c, {});
  assert.equal(gradeOf({ g: 'a', gr: { obs: 'fair' } }, g, 'obs'), 'fair');  // 교관이 고른 등급이 먼저
  assert.equal(gradeOf({ g: 'a' }, g, 'obs'), 'poor'); assert.equal(gradeOf({ g: 'c' }, g, 'sw'), '');
});

const row = (g, t, cls, more = {}) => ({ g, t, id: '', src: 'auto', cls, basis: 'aetem', axis: '', name: g, from: '', to: '', km: 5, h: 1, inKm: 2, inH: 0.4, ent: '', ext: '', k: [], nums: {}, facts: { o: '', c: '', ob: '' }, enemyUse: '', blueCounter: '', ...more });
test('renumber · mergeRows: 유형마다 주 → 보조 → 침투 순 A1 … · 교관이 고친 칸 · 손으로 넣은 행 · 다른 유형은 그대로 · 지운 행은 돌아오지 않는다', () => {
  assert.deepEqual(renumber([row('x', 'trk', 'sub'), row('y', 'trk', 'main'), row('z', 'foot', 'main')]).map((r) => r.t + r.id + r.g), ['trkA1y', 'trkA2x', 'footA1z']);
  const old = renumber([
    patchRow(patchRow(row('t1', 'trk', 'main', { enemyUse: 'AI 가 쓴 글' }), 'name', '교관이 붙인 이름'), 'obs', 'fair'),
    row('t2', 'trk', 'sub', { blueCounter: 'AI' }), { ...row('h1', 'trk', 'sub'), src: 'hand' }, row('f1', 'foot', 'main')]);
  const fresh = [row('t1', 'trk', 'main', { name: '궤도 이동로 1', roadW: 4 }), row('t2', 'trk', 'sub', { km: 7 }), row('t3', 'trk', 'sub'), row('t9', 'trk', 'sub')];
  const m = mergeRows(old, ['t9'], fresh, 'trk');
  const by = Object.fromEntries(m.map((r) => [r.g, r]));
  assert.deepEqual(m.map((r) => r.t + r.id + r.g), ['trkA1t1', 'trkA2t2', 'trkA3t3', 'trkA4h1', 'footA1f1']);
  assert.equal(by.t1.name, '교관이 붙인 이름'); assert.equal(by.t1.roadW, 4); assert.equal(by.t1.gr.obs, 'fair'); assert.equal(by.t1.enemyUse, 'AI 가 쓴 글'); // 고친 칸은 남고 · AI 칸은 수치가 그대로일 때 남고 · 숫자는 새 것
  assert.equal(by.t2.blueCounter, ''); assert.equal(by.t2.km, 7); // 수치가 바뀐 행 (5 → 7 km) 의 AI 칸은 비운다 — 옛 수치로 쓴 문장이다 (검수 2026-12-03 「우리 부대를 바꾼 뒤 AI 문장이 옛 수치 그대로」)
  // 자동 이름의 연번은 번호를 따라간다 (구분을 바꿔 번호가 다시 매겨질 때 「A2 도보 이동로 3」 처럼 엇갈리지 않게) · 교관이 고친 이름은 그대로
  assert.deepEqual(renumber([row('x', 'foot', 'sub', { name: '도보 이동로 3' }), row('y', 'foot', 'main', { name: '도보 이동로 2' }), row('z', 'foot', 'sub', { name: '도보 이동로 9', ed: ['name'] }), row('w', 'hyb', 'sub', { name: '2½톤 + 도보 이동로 4' })]).map((r) => r.id + ' ' + r.name),
    ['A1 도보 이동로 1', 'A2 도보 이동로 2', 'A3 도보 이동로 9', 'A1 2½톤 + 도보 이동로 1']);
  assert.equal(by.t9, undefined); assert.equal(by.h1.src, 'hand'); assert.equal(by.f1.t, 'foot');
  // 그 유형을 다시 분석했는데 길이 없으면: 고치지 않은 자동 행은 사라지고 고친 행 · 손으로 넣은 행은 남는다
  assert.deepEqual(mergeRows(old, [], [], 'trk').map((r) => r.g), ['t1', 'h1', 'f1']);
  // 재료 (목표 · 적 부대 · 작전지역) 가 바뀌어 다시 받았으면 (keep = false): 새 결과에 없는 자동 행은 고친 것이라도 버린다 — 손으로 넣은 행은 남는다
  assert.deepEqual(mergeRows(old, [], [row('n1', 'trk', 'main')], 'trk', false).map((r) => r.g), ['n1', 'h1', 'f1']);
  // 교관이 주로 정한 접근로가 있으면 aetem 규칙의 주는 보조로 내린다 (명령서가 가리킨 주는 그대로)
  const picked = [patchRow(row('t2', 'trk', 'sub'), 'cls', 'main')];
  assert.equal(picked[0].basis, ''); // 교관 판단 — 꼬리표를 뗀다
  assert.deepEqual(mergeRows(picked, [], [row('t1', 'trk', 'main'), row('t2', 'trk', 'sub')], 'trk').map((r) => r.g + r.cls), ['t2main', 't1sub']);
  assert.deepEqual(mergeRows(picked, [], [row('t1', 'trk', 'main', { basis: 'ord', axis: '424번' }), row('t2', 'trk', 'sub')], 'trk').map((r) => r.g + r.cls), ['t1main', 't2main']);
});

test('fillCells · needDraft · cleanCell: 사내 AI 는 빈 칸에만 (교관이 쓴 칸 · 비워 둔 칸은 그대로) · 40자 · 「없음」 은 빈 칸', () => {
  const rows = [row('a', 'trk', 'main', { enemyUse: '교관 글' }), patchRow(row('b', 'trk', 'sub'), 'blueCounter', ''), row('c', 'trk', 'sub', { km: 0 })];
  const out = fillCells(rows, { a: { enemyUse: '덮으면 안 됨', blueCounter: '701고지에서 감제 사격' }, b: { enemyUse: '424번 도로로 전차 투입.', blueCounter: '비운 칸' } });
  assert.equal(out[0].enemyUse, '교관 글'); assert.equal(out[0].blueCounter, '701고지에서 감제 사격');
  assert.equal(out[1].enemyUse, '424번 도로로 전차 투입'); assert.equal(out[1].blueCounter, ''); // 교관이 비운 칸
  assert.deepEqual(needDraft(rows).map((r) => r.g), ['a', 'b']); // 숫자가 없는 행 (c) 은 부르지 않는다
  assert.equal(cleanCell('없음'), ''); assert.ok(cleanCell('가'.repeat(60)).length <= 40);
});

test('routeRows: 관측·사계 · 은폐·엄폐 · 장애물 표에 넣을 접근로 행 — 기본 = 기계화 유형 (없으면 접근로가 있는 첫 유형) · 번호는 접근로 표와 같다', () => {
  const rows = renumber([row('f', 'foot', 'main', { name: '도보 이동로 1', facts: { o: '관측 1.0 / 5.0 km', c: '', ob: '' } }),
    row('t', 'trk', 'main', { name: '궤도 이동로 1', facts: { o: '관측 3.1 / 8.7 km', c: '은폐 0.2 / 노출 8.5 km', ob: '하천 도하 2회' } }), row('u', 'trk', 'sub', { name: '궤도 이동로 2' })]);
  const r = routeRows(rows);
  assert.equal(r.t, 'trk');
  assert.deepEqual(r.O, [{ id: 'rt1', k: 'rt', src: 'auto', loc: '궤도 이동로 1 (기계화)', an: '관측 3.1 / 8.7 km', blue: '', red: '', use: '' }]);
  assert.equal(r.C[0].an, '은폐 0.2 / 노출 8.5 km'); assert.equal(r.Ob[0].id, 'rt1');
  assert.equal(routeRows(rows.filter((x) => x.t === 'foot')).t, 'foot');
  assert.deepEqual(routeRows([]), { t: '', O: [], C: [], Ob: [] });
});

test('relinkRoutes: 지형 표를 새 접근로에 맞춘다 — 접근로 행 · 「A1에서 0.8 km」 · 「A1 위」 · 통제 접근로 (교관이 고친 칸은 그대로 · 옛 「접근로 1」 글은 지운다)', () => {
  const v = {
    kt: [{ id: 'kt1', name: '752고지', ll: [128.35, 37.605], src: 'auto', ctl: 'A9' }, { id: 'kt2', name: '먼 고지', ll: [128.6, 37.9], src: 'auto', ctl: 'A1' }, { id: 'kt3', name: '교관', ll: [128.35, 37.605], src: 'auto', ctl: '교관이 씀', ed: ['ctl'] }],
    tb: {
      O: { gone: [], rows: [{ id: 'op1', k: 'op', src: 'auto', loc: '752고지', an: '봉우리 · 표고 752 m · 접근로 2에서 1.5 km', blue: 'AI', red: '', use: '', ll: [128.35, 37.61] },
        { id: 'rt1', k: 'rt', src: 'auto', loc: '접근로 1', an: '관측 구간 4.8 km / 전체 14.5 km', blue: '옛 경로의 AI 글', red: '', use: '' }, { id: 'rt2', k: 'rt', src: 'auto', loc: '접근로 2', an: 'x', blue: '', red: '', use: '' },
        { id: 'h1', k: 'x', src: 'hand', loc: '교관 행', an: '', blue: '', red: '', use: '' }] },
      Ob: { gone: [], rows: [{ id: 'bn1', k: 'bn', src: 'auto', loc: '도로 협소', an: '최소 폭 10 m · 접근로 1 위', blue: '', red: '', use: '', ll: [128.36, 37.6001] }, { id: 'bn2', k: 'bn', src: 'auto', loc: '교량', an: '교관이 고친 글 · 접근로 1 위', blue: '', red: '', use: '', ll: [128.36, 37.6001], ed: ['an'] }] }
    }
  };
  const routes = [{ n: 'A1', pts: [[128.30, 37.60], [128.40, 37.60]] }];
  const rt = { O: [{ id: 'rt1', k: 'rt', src: 'auto', loc: '궤도 이동로 1 (기계화)', an: '관측 3.1 / 8.7 km', blue: '', red: '', use: '' }], C: [{ id: 'rt1', k: 'rt', src: 'auto', loc: '궤도 이동로 1 (기계화)', an: '은폐 0.2 / 노출 8.5 km', blue: '', red: '', use: '' }], Ob: [] };
  const o = relinkRoutes(v, routes, rt);
  assert.deepEqual(o.kt.map((r) => r.ctl), ['A1', undefined, '교관이 씀']);
  assert.deepEqual(o.tb.O.rows.map((r) => r.id), ['op1', 'h1', 'rt1']); // 옛 접근로 행 rt2 는 사라지고 교관 행은 남는다 (접근로 행은 뒤에)
  assert.equal(o.tb.O.rows[0].an, '봉우리 · 표고 752 m · A1에서 1.1 km'); assert.equal(o.tb.O.rows[0].blue, ''); // 근거 (분석 글) 가 바뀌었다 — AI 칸을 비워 다시 쓰게 한다
  assert.equal(o.tb.O.rows[2].an, '관측 3.1 / 8.7 km'); assert.equal(o.tb.O.rows[2].blue, '');
  // 접근로 이름만 바뀐 것 (위치 칸) 으로는 AI 칸을 비우지 않는다 — 분석 글이 바뀔 때만 (검수 2026-12-03 「이름을 고치면 세 표의 AI 칸이 지워진다」)
  const filled = { ...o, tb: { ...o.tb, O: { ...o.tb.O, rows: o.tb.O.rows.map((r) => (r.id === 'rt1' ? { ...r, blue: 'AI 가 쓴 글' } : r)) } } };
  const renamed = relinkRoutes(filled, routes, { ...rt, O: [{ ...rt.O[0], loc: '교관이 고친 이름 (기계화)' }] }).tb.O.rows.find((r) => r.id === 'rt1');
  assert.equal(renamed.loc, '교관이 고친 이름 (기계화)'); assert.equal(renamed.blue, 'AI 가 쓴 글');
  assert.equal(relinkRoutes(filled, routes, { ...rt, O: [{ ...rt.O[0], an: '관측 1.0 / 8.7 km' }] }).tb.O.rows.find((r) => r.id === 'rt1').blue, '');
  // 중요지형지물의 「2 km 안 접근로」 는 고지에만 붙는다 (골짜기의 시설은 접근로를 내려다보는 지형이 아니다)
  assert.equal(relinkRoutes({ kt: [{ id: 'm1', name: '봉평정비공장', ll: [128.35, 37.605], src: 'ord' }, { id: 'm2', name: '창동리 일대 고지군', ll: [128.35, 37.605], src: 'ord' }], tb: {} }, routes, {}).kt.map((r) => r.ctl || '').join('|'), '|A1');
  assert.equal(o.tb.C.rows[0].loc, '궤도 이동로 1 (기계화)');
  assert.equal(o.tb.Ob.rows[0].an, '최소 폭 10 m · A1 위'); assert.equal(o.tb.Ob.rows[1].an, '교관이 고친 글 · 접근로 1 위');
  // 접근로가 없어지면: 접근로에 기댄 글 · 행이 사라진다
  const none = relinkRoutes(o, [], {});
  assert.equal(none.tb.O.rows[0].an, '봉우리 · 표고 752 m'); assert.deepEqual(none.tb.O.rows.map((r) => r.id), ['op1', 'h1']); assert.equal(none.kt[0].ctl, undefined); assert.equal(none.tb.Ob.rows[0].an, '최소 폭 10 m');
  assert.deepEqual(relinkRoutes(o, routes, rt), o); // 같은 접근로로 다시 맞추면 그대로
});

const ORDER = '1. 상황 — 가. 적군: 적 151연대는 6번·408번 도로 일대, 진조리(DG4258□), 안흥동(DG4060□) 일대에서 공격을 준비하고 있다.\n'
  + '여단에서 판단한 적 151연대의 가장 가능성 있는 방책은 여단의 북쪽 축선인 6번 및 424번 도로 축선을 주타격방향으로 공격하여, 덕거(DG4666□) ~ 기운동길(DG4764□) ~ 그린힐(DG48236410□) ~ 평창이야기(DG48956230□)를 연하는 연대 최근임무계선을 점령할 것이다.\n'
  + '또한 적의 보조타격방향은 여단의 중앙 축선인 후군동길 축선으로 남쪽에서는 견제행동을 실시할 것이다.\n'
  + '424번 도로(DG4262□~DG4665□)와 방축동길(DG4563□~DG4863□) 일대를 감시한다.\n5. 지휘 및 통신 — 가. 지휘: 주지휘소 : 집결지 “가”(DG505656□) 전술지휘소 : 평창 태동농원 일대 무명고지(DG47026429□)';
test('objectiveOf: 목표 = 상급부대 수준의 적 목표 — 최근임무계선 (선) → 상급부대 주지휘소 → 후방지역 → 없음 · 교관이 찍은 점이 먼저', () => {
  const o = objectiveOf(ORDER, {});
  assert.equal(o.by, 'line'); assert.equal(o.name, '적 최근임무계선 (덕거 ~ 평창이야기)'); assert.equal(o.line.length, 4);
  assert.ok(o.line.every((p) => p[0] > 128.38 && p[0] < 128.43 && p[1] > 37.6 && p[1] < 37.65), JSON.stringify(o.line));
  const cp = objectiveOf(ORDER.replace('최근임무계선', '○○선'), {});
  assert.equal(cp.by, 'cp'); assert.equal(cp.name, '상급부대 주지휘소'); assert.ok(cp.pt[0] > 128.43 && cp.pt[0] < 128.45); // 전술지휘소가 아니라 주지휘소
  const rear = objectiveOf('목표를 적지 않은 명령서', { zones: { rear: [[[128.40, 37.61], [128.41, 37.61], [128.41, 37.62], [128.40, 37.62]]] } });
  assert.equal(rear.by, 'rear'); assert.deepEqual(rear.pt, [128.405, 37.615]);
  assert.equal(objectiveOf('목표를 적지 않은 명령서', { zones: {} }), null); // 지어내지 않는다 — 교관이 지도에서 찍는다
  assert.deepEqual(objectiveOf(ORDER, {}, [128.4, 37.6]), { by: 'hand', name: '교관 지정 목표', pt: [128.4, 37.6] });
  // 지형 자료 범위 밖의 점은 쓰지 않는다 (선은 범위 안의 점이 둘 이상일 때만)
  assert.equal(objectiveOf(ORDER, { zones: {} }, null, [128.0, 37.0, 128.40, 37.7]), null); // 선의 점이 하나만 범위 안 · 주지휘소도 밖
  assert.equal(objectiveOf(ORDER, { zones: {} }, null, [127.0, 36.0, 127.5, 36.5]), null);
  assert.equal(inExtent([128.4, 37.6]), true); assert.equal(inExtent([127.0, 37.6]), false);
});

const U = (unit, echelon, lng, lat, sidc = '') => ({ unit, echelon, sidc, lnglat: [lng, lat] });
test('출발 부대: 유형마다 그 종류의 적 부대 묶음 — 기계화 · 차량 = 궤도 · 보병 · 트럭 + 도보 = 보병 · 침투 = 경보병 · 정찰 (없으면 보병) · 그 종류가 없으면 모든 기동부대', () => {
  const us = [U('적 전차대대 1', '대대', 128.3471, 37.5982), U('적 보병소대 1', '소대', 128.3708, 37.5985), U('적 보병소대 2', '소대', 128.3712, 37.5990), U('적 보병소대 3', '소대', 128.36, 37.61),
    U('적 정찰조', '분대', 128.35, 37.62), U('적 122mm 포병대대', '대대', 128.30, 37.59), U('적 연대 지휘소', '연대', 128.31, 37.59)];
  assert.deepEqual(us.map(unitKind), ['trk', 'foot', 'foot', 'foot', 'lt', null, null]);
  assert.equal(isManeuver(us[5]), false); assert.equal(isManeuver(us[6]), false);
  const en = us.filter(isManeuver);
  assert.deepEqual(startsFor('trk', en).map((g) => g.name), ['적 전차대대 1']);
  assert.deepEqual(startsFor('whl', en).map((g) => g.name), ['적 전차대대 1']);
  const foot = startsFor('foot', en);
  assert.equal(foot.length, 2); assert.equal(foot[0].name, '적 보병소대 1 등 2개'); // 가까운 부대끼리 묶는다 · 무거운 묶음부터 · 최대 둘
  assert.ok(en.some((u) => u.lnglat[0] === foot[0].ll[0] && u.lnglat[1] === foot[0].ll[1])); // 출발점은 부대가 실제로 있는 자리
  assert.deepEqual(startsFor('inf', en).map((g) => g.name), ['적 정찰조']);
  assert.deepEqual(startsFor('inf', en.filter((u) => unitKind(u) !== 'lt')).length, 2);            // 경보병이 없으면 보병
  assert.deepEqual(startsFor('trk', en.filter((u) => unitKind(u) !== 'trk')).length, 2);           // 궤도 부대가 없으면 모든 기동부대
  assert.deepEqual(startsFor('trk', []), []);
  assert.equal(unitGroups([U('가', '소대', 128.3, 37.6), U('나', '소대', 128.5, 37.6)]).length, 2);
});

test('situationOf: 우리 작전지역 · 구역 · 적 부대 · 적 작전예상도의 축선 (주타격 · 보조 · 침투) · 교관이 옮긴 목표', () => {
  const bundle = { drawing: { shapes: [
    { id: 'auto-z-sector', type: 'polygon', layer: 'ipb_zones', points: SQ }, { id: 'auto-z-ao', type: 'polygon', layer: 'ipb_ao', points: [[1, 1], [2, 1], [2, 2]] },
    { id: 'auto-z-mba-0', type: 'polygon', layer: 'ipb_zones', points: SQ }, { id: 'auto-z-aoi', type: 'polygon', layer: 'ipb_ao', points: SQ },
    { id: 'm', type: 'preset', preset_id: 'main_attack', label: { text: '주타격' }, points: [[128.3, 37.61], [128.4, 37.63]] }, { id: 's', type: 'preset', preset_id: 'aoa', label: { text: '보조' }, points: [[128.3, 37.6], [128.4, 37.6]] },
    { id: 'r', type: 'preset', preset_id: 'infil', label: { text: '습격대' }, points: [[128.3, 37.62], [128.39, 37.64]] }, { id: 'x', type: 'preset', preset_id: 'pl', label: { text: '최근임무계선' }, points: [[1, 1], [2, 2]] }
  ] } };
  const S = situationOf({ type: 'def', hq_bundle: JSON.stringify(bundle), brief: JSON.stringify({ enemyUnits: [U('적 전차대대 1', '대대', 128.3471, 37.5982), U('포병', '대대', 128.3, 37.59), { unit: '좌표 없음' }],
    ipb: { terrain: { kt: [{ name: 'k', ll: [128.35, 37.6] }], an: { ops: [{ ll: [128.36, 37.61] }] }, av: { obj: { by: 'hand', ll: [128.41, 37.62] } } } } }) });
  assert.deepEqual(S.sector, SQ); assert.equal(S.zones.mba.length, 1); assert.deepEqual(S.aoi, SQ);
  assert.equal(S.enemy.length, 1); assert.equal(S.all.length, 2); assert.equal(S.atk, false);
  assert.deepEqual(S.drawn.map((d) => d.cls + ':' + d.name), ['main:주타격', 'sub:보조', 'inf:습격대']);
  assert.equal(S.kt.length, 1); assert.equal(S.ops.length, 1); assert.deepEqual(S.hand, [128.41, 37.62]);
  assert.equal(situationOf({ type: 'atk', hq_bundle: '{}', brief: '{}' }).sector, null);
});

test('주 / 보조: 명령서가 먼저 (적 작전예상도의 축선 · 명령서가 좌표를 적은 도로) — 맞는 것이 없으면 aetem 규칙 (후보1 = 주)', () => {
  assert.deepEqual([...orderPlaces(ORDER).keys()].sort(), ['424번', '덕거', '방축동길', '안흥동', '진조리', '그린힐', '기운동길', '평창이야기', '무명고지'].filter((k) => orderPlaces(ORDER).has(k)).sort());
  assert.equal(orderPlaces(ORDER).get('424번').length, 2);
  const hq = hqQuote(ORDER);
  assert.ok(/주타격방향/.test(hq) && /보조타격방향/.test(hq));
  assert.deepEqual(axisTokens(axisNames(hq).main), ['6번', '424번']); assert.deepEqual(axisTokens(axisNames(hq).sub), ['후군동길']);
  const drawn = [{ cls: 'sub', name: '보조', pts: [[128.30, 37.60], [128.40, 37.60]] }];
  const axes = orderAxes(ORDER, hq, drawn);
  assert.deepEqual(axes.map((a) => a.cls + ':' + a.name), ['sub:작전예상도 보조', 'main:424번']); // 후군동길 · 6번은 명령서에 좌표가 없어 맞출 수 없다
  const r424 = orderPlaces(ORDER).get('424번'), onMain = Array.from({ length: 30 }, (_, i) => [r424[0][0] + (r424[1][0] - r424[0][0]) * i / 29, r424[0][1] + (r424[1][1] - r424[0][1]) * i / 29]);
  const onSub = Array.from({ length: 30 }, (_, i) => [128.30 + i * 0.0034, 37.6005]), off = onSub.map((p) => [p[0], p[1] - 0.05]);
  assert.equal(axisShare(onMain, r424), 1); assert.equal(axisShare(off, r424), 0);
  assert.deepEqual(matchAxis(onSub, axes), { cls: 'sub', name: '작전예상도 보조', share: 1 }); assert.equal(matchAxis(off, axes), null);
  // 명령서의 주와 맞는 후보가 있으면 그것이 주 · 나머지는 보조
  assert.deepEqual(classify([{ pts: off }, { pts: onMain }, { pts: onSub }], axes, 'trk'), [{ cls: 'sub', basis: 'aetem', axis: '' }, { cls: 'main', basis: 'ord', axis: '424번' }, { cls: 'sub', basis: 'ord', axis: '작전예상도 보조' }]);
  // 같은 주 축선을 두 갈래가 따라가면 더 많이 겹치는 하나만 주
  const half = [...onMain.slice(0, 18), ...off.slice(0, 12)];
  assert.deepEqual(classify([{ pts: half }, { pts: onMain }], axes, 'trk').map((c) => c.cls + c.basis), ['subaetem', 'mainord']);
  // 맞는 것이 없으면 aetem 규칙: 찾은 순서의 첫 후보가 주 (「aetem 기준」)
  assert.deepEqual(classify([{ pts: off }, { pts: off.map((p) => [p[0], p[1] - 0.02]) }], axes, 'foot').map((c) => c.cls + c.basis), ['mainaetem', 'subaetem']);
  // 침투 유형은 모두 침투 · 그려진 침투로에서 온 것만 「명령서」
  assert.deepEqual(classify([{ pts: off, drawn: '습격대' }, { pts: off }], axes, 'inf'), [{ cls: 'inf', basis: 'ord', axis: '습격대' }, { cls: 'inf', basis: '', axis: '' }]);
});

test('dismountPoint (트럭 + 도보 — aetem 규칙): 경계지역 앞선 (적지종심과 맞닿은 변) 에서 도보 접근로가 주방어 앞선을 넘는 곳에 가장 가까운 점', () => {
  // 서쪽부터 적지종심 | 경계지역 | 주방어지역 (세로 띠) — 경계지역 앞선 = 경도 128.32
  const band = (w, e) => [[w, 37.60], [e, 37.60], [e, 37.66], [w, 37.66]];
  const zones = { deep: [band(128.30, 128.32)], security: [band(128.32, 128.35)], mba: [band(128.35, 128.40)] };
  const foot = [[128.31, 37.61], [128.33, 37.62], [128.36, 37.63], [128.39, 37.63]];
  const d = dismountPoint(foot, zones);
  assert.ok(near(d[0], 128.32, 1e-4), JSON.stringify(d));   // 경계지역 앞선 위
  assert.ok(near(d[1], 37.6267, 2e-3), JSON.stringify(d));  // 도보 접근로가 주방어 앞선 (128.35) 을 넘는 위도 근처
  assert.equal(dismountPoint(foot, { ...zones, security: [] }), null);                         // 경계지역이 없으면 정하지 못한다 (지어내지 않는다)
  assert.equal(dismountPoint([[128.36, 37.61], [128.39, 37.63]], zones), null);                // 주방어지역 안에서 출발하는 길
  assert.equal(dismountPoint(foot, { deep: [], security: [band(128.32, 128.35)], mba: [band(128.35, 128.40)] })?.length, 2); // 적지종심이 없으면 주방어지역에서 먼 변
});

test('candidatesOf: aetem 응답 (FeatureCollection) → 후보 — 길이 · 시간 · 최소 도로 폭 · 도로 이용 · 정시 시간 눈금만', () => {
  const body = { features: [
    { geometry: { type: 'LineString', coordinates: Array.from({ length: 1200 }, (_, i) => [128.3 + i * 1e-4, 37.6]) }, properties: { kind: 'approach', lane: '후보1', route_class: 'main', length_km: 8.74, travel_time_h: 0.194, road_min_width_m: 4.5, road_share: 0.693 } },
    { geometry: { type: 'Point', coordinates: [128.35, 37.6] }, properties: { kind: 'phase_line_point', lane: '후보1', hour: 1, label: 'H+1' } },
    { geometry: { type: 'Point', coordinates: [128.3, 37.6] }, properties: { kind: 'phase_line_point', lane: '후보1', hour: 0, label: 'H+0' } },
    { geometry: { type: 'Point', coordinates: [128.41, 37.6] }, properties: { kind: 'phase_line_point', lane: '후보1', hour: 1.3, label: 'H+1.3' } },
    { geometry: { type: 'Point', coordinates: [128.5, 37.6] }, properties: { kind: 'phase_line_point', lane: '후보2', hour: 1, label: 'H+1' } },
    { geometry: { type: 'LineString', coordinates: [[128.3, 37.6], [128.31, 37.6]] }, properties: { kind: 'phase_line', lane: '후보1' } },
    { geometry: { type: 'LineString', coordinates: [[128.3, 37.61], [128.4, 37.61]] }, properties: { kind: 'approach', lane: '후보2', route_class: 'supporting' } }
  ] };
  const c = candidatesOf(body);
  assert.equal(c.length, 2);
  assert.equal(c[0].pts.length, 2); assert.deepEqual(c[0].pts[0], [128.3, 37.6]); assert.deepEqual(c[0].pts[1], [128.4199, 37.6]); // 곧은 선은 두 끝점으로 줄어든다 (허용오차 5 m — 길이는 그대로)
  assert.deepEqual({ km: c[0].km, h: c[0].h, cls: c[0].cls, roadW: c[0].roadW, road: c[0].road }, { km: 8.7, h: 0.19, cls: 'main', roadW: 4.5, road: 69 });
  assert.deepEqual(c[0].ticks, [{ ll: [128.35, 37.6], label: 'H+1' }]);
  assert.equal(c[1].cls, 'sub'); assert.ok(c[1].km > 8 && c[1].h === 0); assert.equal(c[1].roadW, undefined); // aetem 이 주지 않은 값은 없다 (길이는 선에서 잰다)
  assert.deepEqual(candidatesOf(null), []);
});

test('nearHills: 접근로에서 2 km 안의 고지 (가까운 것부터 넷 · K 번호는 표의 지금 순서 · 시설은 뺀다 · 지역 밖 표시) — 화면이 그릴 때마다 계산한다', () => {
  const kt = [{ name: '먼 고지', ll: [128.5, 37.9], src: 'auto' }, { name: '752고지', ll: [128.35, 37.61], src: 'auto', out: 1 }, { name: '좌표 없음', src: 'auto' }, { name: '691고지', ll: [128.36, 37.603], src: 'hand' }, { name: '봉평정비공장', ll: [128.36, 37.601], src: 'ord' }];
  assert.deepEqual(nearHills(kt, [[128.30, 37.60], [128.40, 37.60]]), [{ n: 'K4', name: '691고지' }, { n: 'K2', name: '752고지', out: 1 }]);
  assert.deepEqual(nearHills(kt.slice(1), [[128.30, 37.60], [128.40, 37.60]]).map((x) => x.n), ['K3', 'K1']); // 표의 행을 지우면 번호가 따라 바뀐다
  assert.deepEqual(nearHills([], [[128.30, 37.60], [128.40, 37.60]]), []); assert.deepEqual(nearHills(kt, null), []);
  assert.equal(isHill({ name: '봉평성당', src: 'ord' }), false); assert.equal(isHill({ name: '창동리 일대 고지군', src: 'ord' }), true); assert.equal(isHill({ name: '', src: 'auto' }), true);
});

test('선 줄이기 · 같은 간격 · 울타리: 굽은 길의 길이를 지킨다 (허용오차 5 m) · 도보 울타리 = 우리 작전지역 + 목표 + 출발점의 볼록 껍질 (600 m 여유)', () => {
  // 지그재그 길 (진폭 30 m): 고르게 솎으면 짧아지지만 5 m 허용오차로는 길이가 거의 그대로
  const zig = Array.from({ length: 400 }, (_, i) => [128.3 + i * 2e-4, 37.6 + (i % 2 ? 3e-4 : 0)]);
  const s = simplify(zig); assert.ok(Math.abs(lineKm(s) - lineKm(zig)) / lineKm(zig) < 0.01, lineKm(s) + ' / ' + lineKm(zig));
  assert.equal(simplify(Array.from({ length: 300 }, (_, i) => [128.3 + i * 1e-4, 37.6])).length, 2);
  assert.ok(simplify(zig, 0.005, 50).length <= 50); assert.deepEqual(simplify([[128.3, 37.6]]), [[128.3, 37.6]]);
  const rs = resample([[128.3, 37.6], [128.31, 37.6], [128.4, 37.6]], 11); assert.equal(rs.length, 11); assert.ok(near(rs[5][0], 128.35, 1e-6));
  const hull = hullRing([...SQ, [128.35, 37.63], [128.45, 37.70]], 0.6);
  assert.ok(inRing([128.35, 37.63], hull) && inRing([128.45, 37.70], hull) && inRing([128.295, 37.63], hull)); // 여유 600 m 안
  assert.ok(!inRing([128.28, 37.63], hull) && !inRing([128.30, 37.75], hull)); // 서쪽 · 북서쪽으로 크게 도는 길은 밖이다
  assert.equal(hullRing([[128.3, 37.6], [128.4, 37.6]]), null);
  const f = fenceOf(SQ, [[128.45, 37.70]]); assert.deepEqual(f.confine_polygon[0], f.confine_polygon[f.confine_polygon.length - 1]); assert.deepEqual(fenceOf(null, []), {});
  // 트럭 구간이 주방어지역 안을 지나는 길이
  assert.ok(kmInside([[128.25, 37.63], [128.45, 37.63]], [SQ]) > 7); assert.equal(kmInside([[128.25, 37.70], [128.45, 37.70]], [SQ]), 0);
});

test('명령서의 침투 목표 · 목표선 차이 · 분석결과 안내 줄: 적 방책을 판단한 문장의 정밀 좌표만 (아군 과업 문장 · 1 km 칸 좌표는 아니다)', () => {
  const o = '여단 작전지역 남측 408번 및 6번 도로 일대에서는 중대급 우회대가 종심 깊에 침투하여 그린힐(DG48236410□) 일대 방축동길 좌우에 차후진지를 점령하여 포위소멸전투에 참가할 것이다. '
    + '적 침투부대의 예상 접근로는 추적 감시하고 F고지(DG44096209□), G고지(DG44956073□) 일대는 감시부대를 운용하여 침투를 거부 및 식별한다. 적은 덕거(DG4666□) 일대로 침투할 것이다.';
  const t = infilTargets(o);
  assert.deepEqual(t.map((x) => x.name), ['그린힐']); assert.ok(t[0].pt[0] > 128.40 && t[0].pt[0] < 128.43);
  assert.deepEqual(infilTargets(''), []);
  // 명령서 좌표로 만든 목표선과 적 작전예상도에 그려진 계선이 1 km 넘게 다르면 그 차이 (교관에게 알린다)
  assert.equal(objGap({ line: [[128.40, 37.64], [128.42, 37.60]] }, [[128.38, 37.64], [128.40, 37.60]]) > 1, true);
  assert.equal(objGap({ line: [[128.40, 37.64], [128.42, 37.60]] }, [[128.401, 37.64], [128.421, 37.60]]), 0); assert.equal(objGap({ pt: [128.4, 37.6] }, [[128.38, 37.64], [128.40, 37.60]]), 0);
  assert.deepEqual(roadNotes({ method: 'road_graph', min_width_m: 3.6, cost_overlay: 'road_pref', warnings: ['후보1 도로 이용 69 % < 70 %', '다른 경고'] }, 2), ['도로망 (폭 3.6 m 이상) 전체 탐색 · 후보 2개', '도로 우선 (도로 칸 비용 × 0.3)', '후보1 도로 이용 69 % < 70 %']);
  assert.deepEqual(roadNotes(null, 2), []);
  // 학생 문제지에는 내부 시스템 이름을 쓰지 않는다
  assert.equal(AV_BASIS_STUDENT.aetem, '지형 기준'); assert.equal(AV_BASIS.aetem, 'aetem 기준'); assert.ok(AV_TYPES.every(([k]) => AV_CRIT[k].every((x) => !/aetem/.test(noAetem(x)))));
  assert.ok(/0\.76/.test(AV_CRIT.inf[0]) && !/0\.75/.test(AV_CRIT.inf.join(' ')) && !/38 km/.test(AV_CRIT.hyb.join(' '))); // 실제 호출하는 비용면의 값만 (검수 2026-12-03)
});

test('주 / 보조 (검수 2026-12-03): 그려진 축선이 먼저 (축선의 60 % 이상을 따라갈 때) · 구역 밖으로 돌아 들어오는 길은 주가 아니다 · 기준 유형 = 우리 구역을 지나는 접근로가 있는 첫 유형', () => {
  const main = { cls: 'main', name: '주타격', pts: [[128.32, 37.61], [128.36, 37.61]] }; // 그려진 주타격 축선 (접근로보다 짧다)
  const axes = orderAxes(ORDER, hqQuote(ORDER), [main]);
  assert.deepEqual(axes.map((a) => a.cls + ':' + a.name), ['main:작전예상도 주타격']); // 주 축선이 그려져 있으면 명령서 글의 도로 좌표 (424번 — 곧은 선) 는 쓰지 않는다
  const along = Array.from({ length: 60 }, (_, i) => [128.30 + i * 0.002, 37.6102]), away = along.map((p) => [p[0], p[1] + 0.03]);
  assert.equal(axisCover(along, main.pts), 1); assert.equal(axisCover(away, main.pts), 0);
  assert.deepEqual(classify([{ pts: away }, { pts: along }], axes, 'foot').map((c) => c.cls + c.basis), ['subaetem', 'mainord']);
  // 축선을 따라가도 구역 밖으로 1 km 넘게 돌아 들어오는 길 (detour) 은 주로 삼지 않는다 — 돌지 않는 후보가 있을 때
  assert.deepEqual(classify([{ pts: along, detour: 3.2 }, { pts: away }], axes, 'foot').map((c) => c.cls + c.basis), ['subaetem', 'mainaetem']);
  assert.deepEqual(classify([{ pts: along, detour: 3.2 }, { pts: away, detour: 1.5 }], axes, 'foot').map((c) => c.cls + c.basis), ['mainord', 'subaetem']); // 모두 도는 길이면 가리지 않는다
  assert.deepEqual(classify([{ pts: away, alt: 1 }], axes, 'inf'), [{ cls: 'inf', basis: 'alt', axis: '' }]); // 명령서에 침투 목표가 없어 은밀 비용으로 받은 경로
  // 이름표 없는 짧은 부호 (주타격 화살표의 종심 연장) 는 축선으로 세지 않는다
  assert.deepEqual(orderAxes('', '', [{ cls: 'sub', name: '', pts: [[128.39, 37.635], [128.395, 37.637]] }]), []);
  const R = (t, id, inKm, o = '관측 1 / 2 km') => ({ t, id, g: t + id, name: 'n', inKm, facts: { o, c: '', ob: '' } });
  assert.equal(routeRows([R('trk', 'A1', 0), R('foot', 'A1', 3.2)]).t, 'foot'); // 기계화 접근로가 우리 구역을 안 지나면 보병이 기준
  assert.equal(routeRows([R('trk', 'A1', 0), R('foot', 'A1', 0)]).t, 'trk'); assert.equal(routeRows([R('trk', 'A1', 1), R('foot', 'A1', 3)]).t, 'trk');
});

test('사내 AI 칸 (적 이용 · 아군 대응): 프롬프트에 행의 숫자와 명령서 · 빈말 금지 · 응답은 보낸 행만 40자', () => {
  const rows = draftRows([{ g: 'trk1', t: 'trk', id: 'A1', name: '궤도 이동로 1', cls: 'main', basis: 'ord', axis: '424번', from: '적 전차대대 1', to: '적 최근임무계선', km: 8.7, h: 0.19, inKm: 7.3, inH: 0.17, roadW: 4, k: [{ n: 'K2', name: '691고지' }, { n: 'K3', name: '668고지', out: 1 }], facts: { o: '관측 3.1 / 8.7 km', c: '은폐 0.2 / 노출 8.5 km', ob: '' } },
    { g: 'hyb1', t: 'hyb', id: 'A1', name: '2½톤 + 도보 이동로 1', cls: 'sub', dis: '52S DG 44398 62847', vKm: 3.2, fKm: 4.3, road: 91, km: 7.5, h: 1.41 }, { g: 'bad id', id: 'A1' }, { g: 'x', id: 'B1' }]);
  assert.equal(rows.length, 2);
  const p = draftPrompt(rows, { ours: '제1대대', type: '방어', area: '평창', order: ORDER });
  assert.ok(p.includes('R1 | 기계화 A1 궤도 이동로 1 | 주 (명령서 축선: 424번) | 적 전차대대 1 → 적 최근임무계선 | 전체 8.7 km · 11분 · 우리 작전지역 안 7.3 km · 10분 · 최소 도로 폭 4 m | 691고지, 668고지 (작전지역 밖) | 관측 3.1 / 8.7 km / 은폐 0.2 / 노출 8.5 km'));
  assert.ok(p.includes('관측거리가 아니다') && p.includes('「통제」 「차단」 「감제」 의 근거로 쓰지 않는다')); // 뜻이 뒤집히지 않게
  // 응답 거르기: 행에 없는 수치 (2.6 km) · 그 행의 지명 · 수치가 없는 칸은 비운다
  assert.deepEqual(vetDraft({ trk1: { enemyUse: '424번 도로로 8.7 km 전차 종대 투입', blueCounter: '2.6km 관측거리 활용' }, hyb1: { enemyUse: '신속한 기동 가능', blueCounter: '하차 지점 일대 3.2 km 구간 화력 계획' } }, rows, ORDER),
    { trk1: { enemyUse: '424번 도로로 8.7 km 전차 종대 투입', blueCounter: '' }, hyb1: { enemyUse: '', blueCounter: '하차 지점 일대 3.2 km 구간 화력 계획' } });
  assert.ok(p.includes('하차 지점 52S DG 44398 62847 (트럭 3.2 km → 도보 4.3 km)') && p.includes('도로 이용 91 %'));
  assert.ok(p.includes('최근임무계선') && p.includes('40자') && p.includes('근거가 없으면 그 칸은 빈 문자열'));
  assert.ok(p.includes('그 행에 적힌 지명') && p.includes('기동 정체 및 화력 집중 취약')); // 빈말을 쓰지 말라는 지시
  assert.deepEqual(draftCells({ R1: { enemyUse: '424번 도로로 전차 종대 투입. ', blueCounter: '없음' }, R2: { enemyUse: '', blueCounter: '' }, R9: { enemyUse: 'x' } }, rows), { trk1: { enemyUse: '424번 도로로 전차 종대 투입', blueCounter: '' } });
  assert.deepEqual(draftCells(null, rows), {});
});

test('geoOut: 지도 도형 — 학생에게는 표에 남아 있는 접근로의 선만 (교관이 지운 접근로의 선은 주지 않는다)', () => {
  const file = { v: 7, obj: { by: 'line', name: '적 최근임무계선', line: [[128.39, 37.64], [128.42, 37.6]] }, types: { trk: { ok: true, v: 7, hash: 'h', rows: [{ g: 'a' }], starts: [{ n: 'E1', name: '적 전차대대 1', ll: [128.34, 37.59] }], routes: { a: { pts: [[128.3, 37.6], [128.4, 37.6]] }, b: { pts: [[128.3, 37.61], [128.4, 37.61]] } } } } };
  const stu = geoOut(file, [{ g: 'a' }]);
  assert.deepEqual(Object.keys(stu.types.trk.routes), ['a']); assert.equal(stu.types.trk.hash, undefined); assert.equal(stu.types.trk.rows, undefined);
  assert.deepEqual(stu.obj, { by: 'line', name: '적 최근임무계선', line: [[128.39, 37.64], [128.42, 37.6]] });
  assert.deepEqual(Object.keys(geoOut(file, null).types.trk.routes), ['a', 'b']); // 교관 — 모두
  assert.deepEqual(geoOut(file, []).types.trk.routes, {});
  assert.deepEqual(geoOut(null, null), { v: 0, obj: null, types: {} });
});

test('avenueSave · terrainSave: 접근로는 지형분석 안 (terrain.av) — 정해진 칸 · 크기만 · 다시 넣어도 같다 · 번호가 겹치면 다시 매긴다', () => {
  const big = 'x'.repeat(999);
  const v = { hq: big.repeat(3), junk: 1, gone: ['a b', 7], obj: { by: 'hand', name: '교관 지정 목표', ll: [128.412345678, 37.6], x: 1 },
    rows: [{ g: 'trk<1>', t: 'trk', id: 'A1', src: 'auto', cls: 'main', basis: 'ord', axis: '424번', name: big, from: 'f', to: 't', km: 8.74, h: 0.194, inKm: 7.3, inH: 0.17, ent: '', ext: '52S DG 46388 65449', roadW: 4, k: [{ n: 'K2', name: '691고지', ll: [1, 2] }, { n: 'x' }],
      nums: { see: 3.1, len: 8.7, bad: 9, river: 0 }, gr: { obs: 'fair', cov: 'evil' }, facts: { o: big, c: '', ob: '' }, enemyUse: 'e', blueCounter: '', ed: ['obs', 'hack'], pts: [[1, 2]] },
    { g: 'h1', t: 'zzz', id: 'A1', cls: 'x', dis: '52S DG 1 2', vKm: 3.2, fKm: 4.3 }, ...Array.from({ length: 60 }, (_, i) => ({ g: 'r' + i, t: 'foot' }))],
    an: { fp: 'f-1<>', v: 5, at: '2026-12-03T00:00:00.000Z', types: { trk: { ok: 1, why: '', fp: 'f-1', note: big, ai: 5 }, zzz: { ok: 1 }, hyb: { ok: 0, why: 'nozone!', fp: 'f-1' } } } };
  const o = avenueSave(v);
  assert.equal(o.hq.length, 1300); assert.equal(o.junk, undefined); assert.deepEqual(o.gone, ['ab', '7']);
  assert.deepEqual(o.obj, { by: 'hand', name: '교관 지정 목표', ll: [128.41235, 37.6] });
  assert.equal(o.rows.length, 40);
  const r = o.rows.find((x) => x.g === 'trk1');
  assert.equal(r.name.length, 60); assert.equal(r.km, 8.7); assert.equal(r.h, 0.19); assert.equal(r.roadW, 4); assert.equal(r.k, undefined); // 2 km 안 고지는 저장하지 않는다 (화면이 지금 표로 계산한다)
  assert.deepEqual(r.nums, { see: 3.1, len: 8.7, river: 0 }); assert.deepEqual(r.gr, { obs: 'fair' }); assert.deepEqual(r.ed, ['obs']); assert.equal(r.pts, undefined); assert.equal(r.facts.o.length, 160);
  assert.deepEqual(o.rows.filter((x) => x.t === 'trk').map((x) => x.id), ['A1', 'A2']); // 모르는 유형 (zzz) 은 기계화로 — 번호가 겹쳐 다시 매겼다
  assert.equal(o.rows.find((x) => x.g === 'h1').dis, '52S DG 1 2');
  assert.deepEqual(o.an.types, { trk: { ok: 1, why: '', fp: 'f-1', note: big.slice(0, 200), ai: 5 }, hyb: { ok: 0, why: 'nozone', fp: 'f-1', note: '' } }); assert.equal(o.an.fp, 'f-1');
  assert.deepEqual(avenueSave(o), o);
  // 지형분석 저장이 접근로를 함께 싣는다 · 옛 모양 (배열) 은 버린다
  assert.deepEqual(terrainSave({ av: v }).av, o); assert.equal(terrainSave({ av: [{ id: 'a1', pts: [[1, 2], [3, 4]] }] }).av, undefined);
  assert.deepEqual(avenueSave({}), { hq: '', rows: [], gone: [] });
  // 새 칸: 구역 안 구간마다 길이 · 「은밀 경로」 근거 · 목표선 차이 · 유형마다 분석 결과 글 (교관이 고친 유형 표시)
  const n = avenueSave({ rows: [{ g: 'i1', t: 'inf', id: 'A1', cls: 'inf', basis: 'alt', inRuns: [1.2, 6.14, 'x'], warn: '구역 밖 우회 2.9 km' }], obj: { by: 'line', name: '적 최근임무계선', gap: 2.14 }, narr: { trk: '기계화 접근로 2개', zz: 'x', foot: '' }, ned: ['trk', 'zz'] });
  assert.equal(n.rows[0].basis, 'alt'); assert.deepEqual(n.rows[0].inRuns, [1.2, 6.1, 0]); assert.equal(n.rows[0].warn, '구역 밖 우회 2.9 km'); assert.equal(n.obj.gap, 2.1); assert.deepEqual(n.narr, { trk: '기계화 접근로 2개' }); assert.deepEqual(n.ned, ['trk']);
});

test('유형 · 지문 · 글: aetem 프로파일 그대로 · 지문은 작전지역 · 적 부대 · 목표가 바뀌면 달라진다', () => {
  assert.deepEqual(AV_TYPES.map(([k, n]) => k + ':' + n), ['trk:기계화', 'whl:차량', 'foot:보병', 'inf:침투로', 'hyb:트럭 + 도보']);
  assert.deepEqual(AV_PROFILE.trk, { profile: 'tracked', tactical: 'speed' }); assert.deepEqual(AV_PROFILE.inf, { profile: 'pedestrian', tactical: 'dismounted_infiltration' }); assert.equal(AV_PROFILE.hyb.profile, 'wheeled_2_5t');
  assert.equal(AV_ROUTE.trk, '궤도 이동로'); assert.equal(AV_ROUTE.foot, '도보 이동로'); // aetem 이름 규칙 (approachName.ts)
  assert.ok(AV_TYPES.every(([k]) => AV_CRIT[k].length >= 1)); assert.ok(/ATP 2-01\.3/.test(AV_CRIT.trk.join(' ')) && /TC 3-97\.61/.test(AV_CRIT.foot.join(' ')));
  assert.equal(typeOf('nope'), 'trk');
  const a = avenueFp({ rings: [SQ], units: [U('적 전차대대 1', '대대', 128.3471, 37.5982)], type: 'def' });
  assert.ok(a); assert.equal(a, avenueFp({ rings: [SQ], units: [U('적 전차대대 1', '대대', 128.34710001, 37.5982)], type: 'def' }));
  assert.notEqual(a, avenueFp({ rings: [SQ], units: [U('적 전차대대 1', '대대', 128.35, 37.5982)], type: 'def' }));
  assert.notEqual(a, avenueFp({ rings: [SQ], units: [U('적 전차대대 1', '대대', 128.3471, 37.5982)], type: 'def', obj: [128.4, 37.6] }));
  assert.equal(avenueFp({}), '');
  assert.equal(hoursText(0.19), '11분'); assert.equal(hoursText(3.65), '3시간 39분'); assert.equal(hoursText(2), '2시간'); assert.equal(hoursText(0), ''); assert.equal(kmText(8.74), '8.7 km'); assert.equal(kmText(0), '');
});

test('studentBrief: 「문제지에 넣기」 하지 않은 IPB 탭은 학생에게 내려가지 않는다 · 켠 탭도 교관만 쓰는 것 (지운 행 목록 · 고친 칸 표시) 은 뺀다', () => {
  const brief = { mission: '임무', enemyUnits: [{ unit: '적' }], ipb: {
    terrain: { on: false, kt: [{ id: 'kt1', name: '752고지' }], an: { v: 1 }, av: { rows: [{ g: 'a' }] }, obs: '메모' },
    weather: { on: true, date: '12.3.' }, hvt: { rows: [{ name: '표적' }] }, civil: { on: false, area: '읍내' }, area: {}, enemy: { on: false } } };
  const s = studentBrief(brief);
  assert.deepEqual(s.ipb.terrain, { on: false }); assert.deepEqual(s.ipb.hvt, { on: false }); assert.deepEqual(s.ipb.civil, { on: false }); // 끈 탭 · 켠 적 없는 탭
  assert.deepEqual(s.ipb.weather, { on: true, date: '12.3.' }); assert.deepEqual(s.ipb.area, {}); assert.deepEqual(s.ipb.enemy, { on: false }); // 작전지역 · 적 상황은 켜고 끔만
  assert.equal(s.mission, '임무'); assert.equal(brief.ipb.terrain.kt.length, 1); // 원본은 건드리지 않는다
  const on = studentBrief({ ipb: { terrain: { on: true, ktGone: ['kt9'], kt: [{ id: 'kt1', name: '752고지', ed: ['name'] }], an: { v: 1, ring: 'r' },
    obs: '옛 메모 원문', key: '옛 메모', sum: '종합 메모',
    tb: { O: { rows: [{ id: 'op1', loc: 'a', ed: ['loc'] }], gone: ['op2'] }, S: { O: { fact: 'f', ed: ['fact'] } }, concl: { good: 'g', ed: ['good'] }, ord: { Ob: '6번 도로, 424번 도로' }, mig: 2, ai: { O: 5 } },
    av: { hq: 'q', gone: ['x'], ned: ['trk'], narr: { trk: '기계화 접근로 2개' }, rows: [{ g: 'a', name: 'n', ed: ['name'] }], obj: { by: 'line', name: '목표' }, an: { v: 3 } } } } });
  // 표로 옮긴 뒤 화면에서 숨기는 옛 메모 원문 · 옮김 표시 (mig) 는 내려가지 않는다 (검수 2026-12-03) — 못 옮긴 서술의 원문 (tb.ord) 은 화면에 보이므로 간다
  assert.deepEqual(on.ipb.terrain, { on: true, an: { v: 1, ring: 'r' }, kt: [{ id: 'kt1', name: '752고지' }],
    tb: { O: { rows: [{ id: 'op1', loc: 'a' }] }, S: { O: { fact: 'f' } }, concl: { good: 'g' }, ord: { Ob: '6번 도로, 424번 도로' } }, av: { hq: 'q', narr: { trk: '기계화 접근로 2개' }, rows: [{ g: 'a', name: 'n' }], obj: { by: 'line', name: '목표' }, an: { v: 3 } } });
  // 아직 옮기지 못한 메모 (사내 AI 가 꺼져 있었다) 는 화면이 표 아래에 보이므로 그대로 간다
  assert.equal(studentBrief({ ipb: { terrain: { on: true, obs: '메모', tb: { O: { rows: [] } } } } }).ipb.terrain.obs, '메모');
  assert.deepEqual(studentBrief({}), {}); assert.deepEqual(studentBrief(null), {});
});
