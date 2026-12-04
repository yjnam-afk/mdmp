// 문제지 「지형분석」 탭의 작전지역 분석 — aetem 지형분석 카드를 닮게 (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」
//   「aetem의 지형분석을 왜 그대로 못 가져와? 아니 그대로 안 가져와도 되는데, 조금이라도 비슷하긴 해야할 것 아냐」).
//   POST /api/tasks/:id/terrain/analyze { ring, aoi? } (출제 교관) — 작전지역 고리 하나로 aetem 을 차례로 부른다:
//     ① /ocoka/analyze-region (작전지역 · 히트맵 포함)  → 관측 · 은폐 · 장애물 히트맵 + 범례 · 관측소 후보 · 병목
//        (aetem 이 지역에 미리 계산해 둔 고정 경로 features.approach 는 쓰지 않는다 — 이 과제의 접근로가 아니다 · 사용자 2026-12-03 「접근로가 저게 맞냐? 왜 위에서 아래로 보라색 찍이냐」.
//         접근로는 map/avenues.js 가 aetem 방식으로 따로 만들고, 그 뒤에 화면이 「A1에서 0.8 km」 「통제 A1」 「A1 위」 를 그 접근로 (기본 = 기계화 유형) 로 잰다)
//     ② /ocoka/analyze-region (관심지역 · 그림 없음)     → 핵심지형 후보 (대대 작전지역은 좁아 후보가 0 일 때가 많다 — 관심지역까지 본다)
//     ③ /ocoka/terrain-facts (작전지역 + 관측소 후보) → 관측소 후보의 봉우리 지명 · 해발 · 궤도 통행불가 면적 (접근로별 줄은 접근로 분석이 받는다 — map/avenues.js addFacts)
//     ④ /ocoka/terrain-facts (핵심지형 점) → 봉우리 지명 · 해발 (지형명 칸)
//     ⑤ /ocoka/observation (관측소 후보를 관측자로) → 관측·사계 탭의 히트맵 = 후보에서 보이는 곳 (aetem 관측·사계 탭도 이 가시권을 깐다 —
//        analyze-region 의 관측 층은 관측자 없이 거의 한 색이라 쓸모가 없다). 후보가 없거나 실패하면 analyze-region 의 관측 층 그대로
//     (aetem 의 situation_id 는 모양만 본다 — 우리 과제 번호로 만든 이름을 준다. /ocoka/key-terrain 은 aetem 상황 DB 의 책임지역이 있어야 해 못 쓴다)
//     → { ok: true, an, kt } | { ok: false, why: 'off' | 'nodata' | 'timeout' | 'down' | 'error' }  (화면은 저장할 것만 brief.ipb.terrain 에 넣는다 — tasks/author.js ipbOf)
//     히트맵 그림 (PNG) 은 문제지 글에 넣지 않고 파일로 둔다: <data>/terrain/<과제>/heat.<분석 시각>.<O|C|Ob>.png
//       분석 시각을 파일 이름에 넣는다 — 화면이 새 분석을 저장하기 전에 (또는 저장에 실패했을 때) 저장된 분석의 범위에 새 그림이 깔리지 않게 (1차 검수 지적). 바로 앞 분석의 그림까지 남긴다.
//       그림은 EPSG:5186 사각형이다 — 그 사각형 (heat.r) 을 함께 준다 (지도가 네 모서리에 편다 · shared/tm.js)
//   GET /api/tasks/:id/terrain/heat/:layer?v=<분석 시각> — 그 그림. 교관 (출제자) · 문제지를 읽을 수 있는 학생 (교관이 지형분석 탭을 「문제지에 넣기」 했을 때만)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, P } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { need } from '../accounts/session.js';
import { taskOf, syncStatus, canReadOrder, isBeforeOpen } from '../tasks/model.js';
import { aetemOn, aetemJson } from './aetem.js';
import { HEAT, factsOf, peakNames, ktRows, bnRows } from './terrainShape.js';
import { ROWS_V, opRows, bnTable, obLine, obsKey } from '../../../shared/terrainRows.js';
import { isManeuver } from './avenues.js';
import { tmRectOf } from '../../../shared/tm.js';
import { terrainDraft } from '../hq/terrainDraft.js';

export const terrainDir = (taskId) => path.join(DATA_DIR, 'terrain', String(Number(taskId)));
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const ringOf = (x) => {
  const pts = (Array.isArray(x) ? x : []).filter((p) => Array.isArray(p) && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90).map((p) => [Number(p[0]), Number(p[1])]);
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  if (pts.length < 3 || pts.length > 600) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return Math.max(...xs) - Math.min(...xs) > 1.5 || Math.max(...ys) - Math.min(...ys) > 1.5 ? null : pts;
};
const poly = (pts) => ({ type: 'Polygon', coordinates: [[...pts, pts[0]]] });
// aetem 층 ({ png (data URL), bounds, legend }) → [그림, { b: [서, 남, 동, 북], legend }] (못 읽으면 null)
const PNG = 'data:image/png;base64,';
const layerOf = (l) => {
  const b = l?.bounds;
  if (typeof l?.png !== 'string' || !l.png.startsWith(PNG) || !b || ![b.lng_min, b.lng_max, b.lat_min, b.lat_max].every(num)) return null;
  const box = [b.lng_min, b.lat_min, b.lng_max, b.lat_max], r = tmRectOf(box);
  return [Buffer.from(l.png.slice(PNG.length), 'base64'), { b: box, ...(r ? { r } : {}), legend: (Array.isArray(l.legend) ? l.legend : []).filter((x) => x && typeof x.color === 'string').map((x) => ({ color: x.color, label: String(x.label ?? '') })) }];
};
// 관측 그림 세 장 (aetem /ocoka/observation — 상황 DB 없이 관측자만 넘긴다): O 아군 관측 (관측소 → 8 km) · Or 적 관측 (적 부대 자리 → 8 km) · F 사계 (3 km 가시선 — 아군만 / 양측 / 적만).
//   blue = 관측·사계 표의 관측소 자리 · red = 지도에 놓인 적 기동부대 자리 (aetem 관측·사계 탭의 아군 OP · 적 OP 자리에 해당). 범례 글은 우리 말로 — 후보는 지형상 후보일 뿐 배치된 관측소가 아니다
const OBS_NAME = { O: ['관측소 가시권', ['관측소에서 보이는 곳']], Or: ['적 관측', ['적 부대 자리에서 보이는 곳']], F: ['사계 (3 km 가시선)', null] };
const FIRE_LABEL = [[/아군/, '아군만 사격 가능'], [/경합|양측/, '양측 사격 가능'], [/적/, '적만 사격 가능']];
async function observe(t, ring, blue) {
  const red = (Array.isArray(P(t.brief, {})?.enemyUnits) ? P(t.brief, {}).enemyUnits : []).filter((u) => u && Array.isArray(u.lnglat) && num(u.lnglat[0]) && num(u.lnglat[1]) && isManeuver(u)).slice(0, 24).map((u) => u.lnglat.slice(0, 2));
  if (!blue.length) return null;
  const r = await aetemJson('/ocoka/observation', { situation_id: 'mdmp_task_' + t.id, polygon: poly(ring), observers: [...blue.map((p) => ({ side: 'blue', point: p })), ...red.map((p) => ({ side: 'red', point: p }))] });
  if (!r.ok) return null;
  const files = {}, heat = {};
  for (const [k, src] of [['O', 'O'], ['Or', 'O_red'], ['F', 'A']]) {
    if (k !== 'O' && !red.length) continue;
    const l = layerOf(r.body[src]); if (!l) continue;
    const [title, fixed] = OBS_NAME[k];
    const legend = fixed ? l[1].legend.slice(0, 1).map((x) => ({ color: x.color, label: fixed[0] })) : l[1].legend.slice(0, 3).map((x) => ({ color: x.color, label: FIRE_LABEL.find(([re]) => re.test(x.label))?.[1] || x.label }));
    files[k] = l[0]; heat[k] = { title, b: l[1].b, ...(l[1].r ? { r: l[1].r } : {}), legend };
  }
  return Object.keys(heat).length ? { files, heat } : null;
}
// 그림 파일: 층마다 가장 새 두 판만 남긴다 (접근로 도형 파일 avenues.json 은 건드리지 않는다)
function writeHeat(taskId, v, files) {
  const dir = terrainDir(taskId);
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, buf] of Object.entries(files)) fs.writeFileSync(path.join(dir, `heat.${v}.${k}.png`), buf);
  const names = fs.readdirSync(dir);
  for (const k of HEAT) for (const n of names.filter((x) => new RegExp('^heat\\.\\d+\\.' + k + '\\.png$').test(x)).sort((a, b) => Number(b.split('.')[1]) - Number(a.split('.')[1])).slice(2)) fs.rmSync(path.join(dir, n), { force: true });
  for (const n of names) if (/^[A-Za-z]{1,2}\.png$/.test(n)) fs.rmSync(path.join(dir, n), { force: true });
}
const feats = (body, k) => (Array.isArray(body?.features?.[k]?.features) ? body.features[k].features : []);

export const terrain = express.Router();
terrain.post('/tasks/:id/terrain/analyze', need('instructor'), asyncRoute(async (req, res) => {
  const t = taskOf(req.params.id);
  if (!isBeforeOpen(t)) throw new HttpError(409, '진행 중인 과제는 문제지를 고칠 수 없습니다');
  const ring = ringOf(req.body?.ring), aoi = ringOf(req.body?.aoi);
  if (!ring) throw new HttpError(400, '작전지역이 있어야 분석합니다');
  if (!aetemOn()) return res.json({ ok: false, why: 'off' });
  const sid = 'mdmp_task_' + t.id;
  const main = await aetemJson('/ocoka/analyze-region', { polygon: poly(ring), include_features: true, include_rasters: true });
  if (!main.ok) return res.json({ ok: false, why: main.why });
  const heat = {}, files = {};
  for (const k of ['O', 'C', 'Ob']) {
    const l = layerOf(main.body.layers?.[k]);
    if (l) [files[k], heat[k]] = l;
  }
  // 자료 범위 밖인데 200 으로 빈 결과가 올 때가 있다 — 그림도 지형지물도 없으면 「자료 없음」
  if (!Object.keys(heat).length && !['key_terrain', 'ops', 'bottleneck'].some((k) => feats(main.body, k).length)) return res.json({ ok: false, why: 'nodata' });
  // 핵심지형 · 관측소 후보: 관심지역이 있으면 거기까지 (실패하면 작전지역 것만)
  const wide = aoi ? await aetemJson('/ocoka/analyze-region', { polygon: poly(aoi), include_features: true, include_rasters: false }) : null;
  const src = wide?.ok ? wide.body : main.body;
  const ktF = feats(src, 'key_terrain').slice(0, 30), opF = feats(src, 'ops').filter((f) => f?.geometry?.type === 'Point').slice(0, 20);
  // 접근로와 이어지는 글 (관측소 후보의 「A1에서 0.8 km」 · 애로지역의 「A1 위」 · 중요지형지물의 통제 접근로) 은 접근로 분석 뒤에 화면이 맞춘다 (shared/terrainRows.js relinkRoutes) — 여기서는 접근로 없이
  const routes = [];
  // 관측자 = 화면이 넘긴 관측·사계 표의 관측소 자리 (명령서에서 옮긴 것 · 교관이 넣은 것 포함) + 이번 후보 — 지도의 OP 표식 전부가 가시권을 만든다 (전에는 자동 후보 3곳만 — 검수 2026-12-03)
  const blue = [...opF.map((f) => f.geometry.coordinates.slice(0, 2)), ...(Array.isArray(req.body?.ops) ? req.body.ops : []).filter((p) => Array.isArray(p) && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90).map((p) => [Number(p[0]), Number(p[1])])].filter((p, i, l) => l.findIndex((q) => Math.abs(q[0] - p[0]) < 2e-5 && Math.abs(q[1] - p[1]) < 2e-5) === i).slice(0, 24);
  const [facts, names, view] = await Promise.all([
    aetemJson('/ocoka/terrain-facts', { situation_id: sid, polygon: poly(ring), polygon_label: '작전지역', ops: opF.map((f) => ({ side: 'blue', point: f.geometry.coordinates.slice(0, 2), name: null })), routes: [] }),
    ktF.length ? aetemJson('/ocoka/terrain-facts', { situation_id: sid, polygon: poly(aoi && wide?.ok ? aoi : ring), polygon_label: '작전지역', ops: ktF.filter((f) => f?.geometry?.type === 'Point').map((f) => ({ side: 'blue', point: f.geometry.coordinates.slice(0, 2), name: null })), routes: [] }) : null,
    observe(t, ring, blue)
  ]);
  // 관측·사계 히트맵 = 관측소의 가시권 · 적 관측 · 사계 (aetem 범례 「아군 관측」 은 피아를 정한 관측소 이야기라 우리 말로 고쳐 쓴다)
  if (view) { Object.assign(files, view.files); Object.assign(heat, view.heat); }
  const opNames = facts.ok ? peakNames(facts.body, opF.length) : [];
  // 표의 행 (사용자 2026-12-03 「서식 영역도 문제야」 — 번호 · 위치 · 분석 은 여기서 aetem 숫자로 · 아군 영향 · 적 영향 · 활용 은 뒤에 사내 AI 가 — hq/terrainDraft.js)
  //   접근로별 행 (관측 구간 · 은폐 / 노출 · 하천 도하) 은 접근로 표에서 온다 — 화면이 합친다 (shared/avenueRows.js routeRows)
  const fb = facts.ok ? facts.body : null;
  const rows = { O: opRows(opF, opNames, ring, routes), C: [], Ob: bnTable(feats(main.body, 'bottleneck'), ring, routes) };
  const v = Date.now();
  // 이 분석의 그림을 새 이름으로 쓰고, 층마다 바로 앞 판까지 남긴다
  writeHeat(t.id, v, files);
  res.json({
    ok: true,
    kt: ktRows(ktF, names?.ok ? peakNames(names.body, ktF.filter((f) => f?.geometry?.type === 'Point').length) : [], ring, routes),
    rows,
    an: {
      at: new Date(v).toISOString(), v, heat, rv: ROWS_V, obLine: obLine(fb), ...(view ? { ov: v, ok: obsKey(blue) } : {}),
      facts: facts.ok ? factsOf(facts.body) : { O: { sum: [], rows: [] }, C: { sum: [], rows: [] }, Ob: { sum: [], rows: [] } },
      ops: opF.map((f, i) => ({ ll: f.geometry.coordinates.slice(0, 2), name: opNames[i] ? (opNames[i].name || '') + (num(opNames[i].elev) ? ` (${Math.round(opNames[i].elev)} m)` : '') : '' })),
      bn: bnRows(feats(main.body, 'bottleneck'))
    }
  });
}));
// 관측 그림만 다시 (교관이 관측소 행을 넣거나 지우거나 옮겼다 — 단추 없이 화면이 부른다): POST /api/tasks/:id/terrain/observe { ring, ops: [[lng, lat] …] } → { ok, ov, key, heat: { O, Or, F } }
terrain.post('/tasks/:id/terrain/observe', need('instructor'), asyncRoute(async (req, res) => {
  const t = taskOf(req.params.id);
  if (!isBeforeOpen(t)) throw new HttpError(409, '진행 중인 과제는 문제지를 고칠 수 없습니다');
  const ring = ringOf(req.body?.ring), blue = (Array.isArray(req.body?.ops) ? req.body.ops : []).filter((p) => Array.isArray(p) && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90).slice(0, 24).map((p) => [Number(p[0]), Number(p[1])]);
  if (!ring) throw new HttpError(400, '작전지역이 있어야 분석합니다');
  if (!aetemOn() || !blue.length) return res.json({ ok: false });
  const view = await observe(t, ring, blue);
  if (!view) return res.json({ ok: false });
  const ov = Date.now();
  writeHeat(t.id, ov, view.files);
  res.json({ ok: true, ov, key: obsKey(blue), heat: view.heat });
}));
// 표의 AI 칸 (아군 영향 · 적 영향 · 활용 · 종합 결론 · 메모 → 행) — 하위 탭마다 한 번 · 저장하지 않는다 (화면이 빈 칸에만 넣는다). 사내 AI 가 꺼져 있으면 503 — 화면은 그 칸을 비워 둔다
terrain.post('/tasks/:id/terrain/draft', need('instructor'), asyncRoute(async (req, res) => res.json(await terrainDraft(req.params.id, req.body))));
terrain.get('/tasks/:id/terrain/heat/:layer', need(), (req, res) => {
  const t = syncStatus(taskOf(req.params.id));
  if (req.user.role !== 'instructor' && !(canReadOrder(t, req.user.id) && P(t.brief, {})?.ipb?.terrain?.on)) throw new HttpError(404, '과제가 없습니다');
  if (!HEAT.includes(req.params.layer)) throw new HttpError(404, '그림이 없습니다');
  // 저장된 분석 시각 (v) 의 그림 — 없으면 (옛 파일 이름 · 지워짐) 가장 새 그림
  const dir = terrainDir(t.id), k = req.params.layer, want = /^\d{1,16}$/.test(String(req.query.v || '')) ? path.join(dir, `heat.${req.query.v}.${k}.png`) : '';
  let f = want && fs.existsSync(want) ? want : '';
  if (!f) { let names = []; try { names = fs.readdirSync(dir); } catch { /* 폴더 없음 */ } const last = names.filter((n) => n.startsWith('heat.') && n.endsWith('.' + k + '.png')).sort().pop(); f = last ? path.join(dir, last) : path.join(dir, k + '.png'); }
  if (!fs.existsSync(f)) throw new HttpError(404, '그림이 없습니다');
  res.set('cache-control', 'private, max-age=86400').type('png');
  res.sendFile(f);
});
