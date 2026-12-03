// 문제지 「지형분석」 탭 — aetem 결과를 우리 모양으로 줄이는 순수 함수 (map/terrainShape.js · 사용자 2026-12-03 「aetem의 지형분석을 … 조금이라도 비슷하긴 해야할 것 아냐」).
//   숫자를 지어내지 않는다 · 우리에게 없는 자료 (적 관측소 · 이동장애물) 에 기대는 줄은 뺀다 · 저장은 정해진 칸 · 크기만
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thin, lineKm, factsOf, peakNames, ktRows, bnRows, routeRows, routeFacts, terrainSave } from '../src/map/terrainShape.js';

test('thin: 처음 · 끝을 남기고 n 점으로', () => {
  const c = Array.from({ length: 1000 }, (_, i) => [128 + i / 1e4, 37.5]);
  const t = thin(c, 200);
  assert.equal(t.length, 200);
  assert.deepEqual(t[0], c[0]); assert.deepEqual(t[199], c[999]);
  assert.equal(thin([[128, 37], ['x', 1], [128.1, 37]], 10).length, 2); // 좌표가 아닌 것은 뺀다
  assert.ok(Math.abs(lineKm([[128, 37.5], [128, 37.6]]) - 11.12) < 0.05); // 위도 0.1° ≈ 11.1 km
});

const FACTS = {
  O: [{ label: '아군 관측소', value: 'OP 1(752m) · 691고지(669m)', note: null, pending: false }, { label: '적 관측소', value: null, note: '관측소(OP) 미배치', pending: false },
    { label: '접근로 1 사각 구간', value: '0.6 km (893고지~895고지)', note: null, pending: false }, { label: '접근로 1 화력우세/경합 구간', value: '1.4 km / 0.0 km', note: null, pending: false },
    { label: '적 관측 아래 아군 진지', value: '없음', note: null, pending: false }, { label: '접근로 2 관측 구간', value: null, note: null, pending: true }],
  C: [{ label: '접근로 1 최장 노출 구간', value: '0.4 km (산주골)', note: null, pending: false }],
  Ob: [{ label: '궤도 통행불가 면적', value: '10 km² / 작전지역 19 km²', note: null, pending: false }, { label: '이동장애물·도로 차단', value: '0건 / 0건', note: null, pending: false }],
  summary: { O: ['접근로 2개 중 사각 구간 최장은 접근로 2 6.3 km.', '적 관측 아래 아군 진지 없음.'], C: ['노출 구간 접근로 1 1.1 km.'], Ob: ['하천 도하 1회, 고개 통과 없음.', '궤도 통행불가 10 / 작전지역 19 km², 이동장애물 0건 · 도로 차단 0건.'] }
};
test('factsOf: aetem 줄을 그대로 옮기되 적 관측소 · 화력우세 · 이동장애물 · 값 없는 줄은 뺀다', () => {
  const f = factsOf(FACTS);
  // 「아군 관측소」 줄 (넘긴 관측소 후보 목록) 은 뺀다 — 화면이 번호 (OP1 …) 붙은 목록으로 따로 보인다 (사용자 2026-12-03 「제대로 식별되는 정보가 없어」)
  assert.deepEqual(f.O.rows, [{ label: '접근로 1 사각 구간', value: '0.6 km (893고지~895고지)' }]);
  assert.deepEqual(f.O.sum, ['접근로 2개 중 사각 구간 최장은 접근로 2 6.3 km.']);
  assert.deepEqual(f.Ob.rows, [{ label: '궤도 통행불가 면적', value: '10 km² / 작전지역 19 km²' }]);
  assert.deepEqual(f.Ob.sum, ['하천 도하 1회, 고개 통과 없음.', '궤도 통행불가 10 / 작전지역 19 km².']);
  assert.deepEqual(factsOf(null), { O: { sum: [], rows: [] }, C: { sum: [], rows: [] }, Ob: { sum: [], rows: [] } });
});
test('peakNames · ktRows: 지명 → 봉우리 이름 → 752고지 (이름 없는 봉우리 — 사용자 2026-12-03) → 빈 칸', () => {
  assert.deepEqual(peakNames(FACTS, 2), [{ name: '', elev: 752 }, { name: '691고지', elev: 669 }]);
  assert.deepEqual(peakNames(FACTS, 3), []); // 개수가 다르면 짝을 맞출 수 없다
  const fc = [{ geometry: { type: 'Point', coordinates: [128.4175155, 37.6106728] }, properties: { kt_id: 1, grade: 4, reason: '관측우세' } },
    { geometry: { type: 'Point', coordinates: [128.378, 37.5917] }, properties: { kt_id: 2, grade: 3, reason: '관측우세, 사격우세', name: '691고지' } },
    { geometry: { type: 'LineString', coordinates: [] }, properties: {} }];
  const rows = ktRows(fc, peakNames(FACTS, 2));
  assert.deepEqual(rows, [{ id: 'kt1', name: '752고지', note: '관측우세', grade: 4, ll: [128.41752, 37.61067], src: 'auto' }, { id: 'kt2', name: '691고지', note: '관측우세, 사격우세', grade: 3, ll: [128.378, 37.5917], src: 'auto' }]);
  assert.equal(ktRows(fc)[0].name, ''); // 이름도 해발도 모르면 지어내지 않는다
});
test('bnRows · routeRows · routeFacts: 병목 까닭 · 접근로 길이 (작전지역 안 / 전체)', () => {
  assert.deepEqual(bnRows([{ geometry: { type: 'Point', coordinates: [128.35, 37.6] }, properties: { candidat_1: 'road', reason_tex: '양측 압박 협소 도로(폭 10.0m)' } }]), [{ ll: [128.35, 37.6], kind: '도로', why: '양측 압박 협소 도로(폭 10.0m)' }]);
  const r = routeRows([{ geometry: { type: 'LineString', coordinates: [[128, 37.5], [128, 37.6]] }, properties: { route_clas: 'primary', path_lengt: 14.529 } },
    { geometry: { type: 'LineString', coordinates: [[128.1, 37.5], [128.1, 37.55]] }, properties: { route_clas: 'secondary' } }]);
  assert.equal(r[0].km, 11.1); assert.equal(r[0].main, true); assert.equal(r[1].name, '접근로 2');
  const f = routeFacts(r);
  assert.deepEqual(f.sum, ['접근로 2개 (주 접근로 1개 · 보조 1개).']);
  assert.deepEqual(f.rows[0], { label: '접근로 1 (주)', value: '작전지역 안 11.1 km / 전체 14.5 km' });
  assert.deepEqual(f.rows[1], { label: '접근로 2 (보조)', value: '작전지역 안 5.6 km' });
  assert.deepEqual(routeFacts([]), { sum: [], rows: [] });
});
test('terrainSave: 정해진 칸 · 크기만 (히트맵 그림 · 모르는 칸은 저장하지 않는다) · 다시 넣어도 같다', () => {
  const v = { kt: [{ id: 'kt1', name: 'ㄱ'.repeat(99), note: 'n', grade: 9, ll: [128.123456789, 37.5], mgrs: '52S DG 12345 67890', src: 'auto', ed: true, x: 1 }, ...Array.from({ length: 60 }, () => ({}))], ktGone: ['kt3', '<b>'],
    an: { at: '2026-12-03T00:00:00.000Z', ring: 'abc', v: 5, png: 'data:…', heat: { O: { title: '관측소 후보 가시권', b: [128, 37, 129, 38], png: 'x', legend: [{ color: 'rgb(1,2,3)', label: '완전가시' }, { color: 'url(x)"', label: 'x' }] }, Z: { b: [1, 2, 3, 4] }, C: { b: [3, 2, 1, 0] } },
      facts: { O: { sum: ['s'], rows: [{ label: 'l', value: 'v', note: 'n' }] } }, ops: [{ ll: [128, 37], name: 'a' }, { ll: null }], bn: [{ ll: [128, 37], kind: '도로', why: 'w' }],
      routes: [{ name: '접근로 1', main: 1, km: 2.2, pts: Array.from({ length: 400 }, (_, i) => [128 + i / 1e4, 37]) }, { pts: [[1, 2]] }] } };
  const o = terrainSave(v);
  assert.equal(o.kt.length, 40);
  assert.deepEqual(o.kt[0], { id: 'kt1', name: 'ㄱ'.repeat(40), note: 'n', grade: 0, mgrs: '52S DG 12345 67890', ll: [128.12346, 37.5], src: 'auto', ed: 1 });
  assert.equal(o.kt[1].src, 'hand');
  assert.deepEqual(o.ktGone, ['kt3', 'b']);
  assert.deepEqual(Object.keys(o.an.heat), ['O']);
  assert.deepEqual(o.an.heat.O, { title: '관측소 후보 가시권', b: [128, 37, 129, 38], legend: [{ color: 'rgb(1,2,3)', label: '완전가시' }] });
  assert.deepEqual(o.an.facts.O, { sum: ['s'], rows: [{ label: 'l', value: 'v' }] });
  assert.deepEqual(o.an.facts.A, { sum: [], rows: [] });
  assert.equal(o.an.ops.length, 1); assert.equal(o.an.routes.length, 1); assert.equal(o.an.routes[0].pts.length, 150);
  assert.equal(o.an.png, undefined);
  assert.deepEqual(terrainSave(o), o); // 저장한 것을 그대로 다시 보내면 같다 (진행 중 과제의 「문제지 바뀜」 검사가 이것에 기댄다)
  assert.deepEqual(terrainSave({}), {});
});
