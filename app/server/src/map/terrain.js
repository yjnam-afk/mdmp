// 문제지 「지형분석」 탭의 작전지역 분석 — aetem 지형분석 카드를 닮게 (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」
//   「aetem의 지형분석을 왜 그대로 못 가져와? 아니 그대로 안 가져와도 되는데, 조금이라도 비슷하긴 해야할 것 아냐」).
//   POST /api/tasks/:id/terrain/analyze { ring, aoi? } (출제 교관) — 작전지역 고리 하나로 aetem 을 차례로 부른다:
//     ① /ocoka/analyze-region (작전지역 · 히트맵 포함)  → 관측 · 은폐 · 장애물 · 접근로 히트맵 + 범례 · 관측소 후보 · 병목 · 접근로
//     ② /ocoka/analyze-region (관심지역 · 그림 없음)     → 핵심지형 후보 (대대 작전지역은 좁아 후보가 0 일 때가 많다 — 관심지역까지 본다)
//     ③ /ocoka/terrain-facts (작전지역 + 관측소 후보 + 접근로) → 탭마다 「지형 효과」 요약 문장 · 세부 항목
//     ④ /ocoka/terrain-facts (핵심지형 점) → 봉우리 지명 · 해발 (지형명 칸)
//     ⑤ /ocoka/observation (관측소 후보를 관측자로) → 관측·사계 탭의 히트맵 = 후보에서 보이는 곳 (aetem 관측·사계 탭도 이 가시권을 깐다 —
//        analyze-region 의 관측 층은 관측자 없이 거의 한 색이라 쓸모가 없다). 후보가 없거나 실패하면 analyze-region 의 관측 층 그대로
//     (aetem 의 situation_id 는 모양만 본다 — 우리 과제 번호로 만든 이름을 준다. /ocoka/key-terrain 은 aetem 상황 DB 의 책임지역이 있어야 해 못 쓴다)
//     → { ok: true, an, kt } | { ok: false, why: 'off' | 'nodata' | 'timeout' | 'down' | 'error' }  (화면은 저장할 것만 brief.ipb.terrain 에 넣는다 — tasks/author.js ipbOf)
//     히트맵 그림 (PNG) 은 문제지 글에 넣지 않고 파일로 둔다: <data>/terrain/<과제>/<O|C|Ob|A>.png
//   GET /api/tasks/:id/terrain/heat/:layer — 그 그림. 교관 (출제자) · 문제지를 읽을 수 있는 학생 (교관이 지형분석 탭을 「문제지에 넣기」 했을 때만)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, P } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { need } from '../accounts/session.js';
import { taskOf, syncStatus, canReadOrder, isBeforeOpen } from '../tasks/model.js';
import { aetemOn, aetemJson } from './aetem.js';
import { HEAT, thin, factsOf, peakNames, ktRows, bnRows, routeRows, routeFacts } from './terrainShape.js';
import { ROWS_V, opRows, routeObsRows, routeCoverRows, bnTable, obLine } from '../../../shared/terrainRows.js';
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
  return [Buffer.from(l.png.slice(PNG.length), 'base64'), { b: [b.lng_min, b.lat_min, b.lng_max, b.lat_max], legend: (Array.isArray(l.legend) ? l.legend : []).filter((x) => x && typeof x.color === 'string').map((x) => ({ color: x.color, label: String(x.label ?? '') })) }];
};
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
  for (const k of HEAT) {
    const l = layerOf(main.body.layers?.[k]);
    if (l) [files[k], heat[k]] = l;
  }
  // 자료 범위 밖인데 200 으로 빈 결과가 올 때가 있다 — 그림도 지형지물도 없으면 「자료 없음」
  if (!Object.keys(heat).length && !['key_terrain', 'ops', 'bottleneck', 'approach'].some((k) => feats(main.body, k).length)) return res.json({ ok: false, why: 'nodata' });
  // 핵심지형 · 관측소 후보: 관심지역이 있으면 거기까지 (실패하면 작전지역 것만)
  const wide = aoi ? await aetemJson('/ocoka/analyze-region', { polygon: poly(aoi), include_features: true, include_rasters: false }) : null;
  const src = wide?.ok ? wide.body : main.body;
  const ktF = feats(src, 'key_terrain').slice(0, 30), opF = feats(src, 'ops').filter((f) => f?.geometry?.type === 'Point').slice(0, 20);
  const routes = routeRows(feats(main.body, 'approach'));
  const [facts, names, view] = await Promise.all([
    aetemJson('/ocoka/terrain-facts', { situation_id: sid, polygon: poly(ring), polygon_label: '작전지역', ops: opF.map((f) => ({ side: 'blue', point: f.geometry.coordinates.slice(0, 2), name: null })),
      routes: feats(main.body, 'approach').filter((f) => f?.geometry?.type === 'LineString').slice(0, 6).map((f, i) => ({ label: '접근로 ' + (i + 1), coords: thin(f.geometry.coordinates, 200) })) }),
    ktF.length ? aetemJson('/ocoka/terrain-facts', { situation_id: sid, polygon: poly(aoi && wide?.ok ? aoi : ring), polygon_label: '작전지역', ops: ktF.filter((f) => f?.geometry?.type === 'Point').map((f) => ({ side: 'blue', point: f.geometry.coordinates.slice(0, 2), name: null })), routes: [] }) : null,
    opF.length ? aetemJson('/ocoka/observation', { situation_id: sid, polygon: poly(ring), observers: opF.map((f) => ({ side: 'blue', point: f.geometry.coordinates.slice(0, 2) })) }) : null
  ]);
  // 관측·사계 히트맵 = 관측소 후보의 가시권 (aetem 범례 「아군 관측」 은 피아를 정한 관측소 이야기라 우리 말로 고쳐 쓴다 — 후보는 지형상 후보일 뿐이다)
  const vl = view?.ok ? layerOf(view.body.O) : null;
  if (vl) { files.O = vl[0]; heat.O = { title: '관측소 후보 가시권', b: vl[1].b, legend: vl[1].legend.slice(0, 1).map((x) => ({ color: x.color, label: '후보에서 보이는 곳' })) }; }
  const opNames = facts.ok ? peakNames(facts.body, opF.length) : [];
  // 표의 행 (사용자 2026-12-03 「서식 영역도 문제야」 — 번호 · 위치 · 분석 은 여기서 aetem 숫자로 · 아군 영향 · 적 영향 · 활용 은 뒤에 사내 AI 가 — hq/terrainDraft.js)
  const labels = routes.map((r) => r.name), fb = facts.ok ? facts.body : null;
  const rows = { O: [...opRows(opF, opNames, ring, routes), ...routeObsRows(fb, labels)], C: routeCoverRows(fb, labels), Ob: bnTable(feats(main.body, 'bottleneck'), ring, routes) };
  const v = Date.now();
  const dir = terrainDir(t.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, buf] of Object.entries(files)) fs.writeFileSync(path.join(dir, k + '.png'), buf);
  res.json({
    ok: true,
    kt: ktRows(ktF, names?.ok ? peakNames(names.body, ktF.filter((f) => f?.geometry?.type === 'Point').length) : [], ring, routes),
    rows,
    an: {
      at: new Date(v).toISOString(), v, heat, rv: ROWS_V, obLine: obLine(fb),
      facts: { ...(facts.ok ? factsOf(facts.body) : { O: { sum: [], rows: [] }, C: { sum: [], rows: [] }, Ob: { sum: [], rows: [] } }), A: routeFacts(routes) },
      ops: opF.map((f, i) => ({ ll: f.geometry.coordinates.slice(0, 2), name: opNames[i] ? (opNames[i].name || '') + (num(opNames[i].elev) ? ` (${Math.round(opNames[i].elev)} m)` : '') : '' })),
      bn: bnRows(feats(main.body, 'bottleneck')),
      routes: routes.map(({ name, main: m, km, pts }) => ({ name, main: m, km, pts }))
    }
  });
}));
// 표의 AI 칸 (아군 영향 · 적 영향 · 활용 · 종합 결론 · 메모 → 행) — 하위 탭마다 한 번 · 저장하지 않는다 (화면이 빈 칸에만 넣는다). 사내 AI 가 꺼져 있으면 503 — 화면은 그 칸을 비워 둔다
terrain.post('/tasks/:id/terrain/draft', need('instructor'), asyncRoute(async (req, res) => res.json(await terrainDraft(req.params.id, req.body))));
terrain.get('/tasks/:id/terrain/heat/:layer', need(), (req, res) => {
  const t = syncStatus(taskOf(req.params.id));
  if (req.user.role !== 'instructor' && !(canReadOrder(t, req.user.id) && P(t.brief, {})?.ipb?.terrain?.on)) throw new HttpError(404, '과제가 없습니다');
  if (!HEAT.includes(req.params.layer)) throw new HttpError(404, '그림이 없습니다');
  const f = path.join(terrainDir(t.id), req.params.layer + '.png');
  if (!fs.existsSync(f)) throw new HttpError(404, '그림이 없습니다');
  res.set('cache-control', 'private, max-age=86400').type('png');
  res.sendFile(f);
});
