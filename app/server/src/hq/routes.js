// 상급부대 계획 API (교관 문제지 · 학생 읽기): 묶음 저장 · 문서 가져오기 · 지우기 · 시나리오 보관함 · 별지 그림 판독 ·
// 적 부대 배치 고치기 · 별지 그림 지도 맞춤 · 그림 · 명령서 읽기
//   PUT/DELETE /tasks/:id/hq (oplan-bundle JSON) · PUT /tasks/:id/hq/show · GET /tasks/:id/hq
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { all, run, J, P } from '../db.js';
import { HttpError, asyncRoute } from '../http.js';
import { need } from '../accounts/session.js';
import { allowSecond } from '../accounts/scope.js';
import { taskRow, taskOf, taskRaw, syncStatus, canReadOrder, changedTask } from '../tasks/model.js';
import { enemySheetsOf } from './orderGeo.js';
import { figureEnabled } from './figureRead.js';
import { okLL, geoOne, mergeBrief } from './bundle.js';
import { hqEditable, imgDir, saveSheetImages, saveHq } from './store.js';
import { drawArea } from './area.js';
import { readOrderGeo, DOC_EXT, parseDoc, gatherPart, importReport } from './importDoc.js';
import { figJobs, figureJob, figReset } from './figures.js';
import { enemyDraft } from './enemyDraft.js';
import { ipbDraft } from './ipbDraft.js';

export const hq = express.Router();
hq.put('/tasks/:id/hq', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  saveHq(t, req.body?.bundle, req.body?.name, true, ['drawing', 'order'].includes(req.body?.keep) ? req.body.keep : null);
  // 투명도를 고쳤으면 작전지역 분석을 다시 (경계선 · 전단 · 전투초가 바뀌었을 수 있다)
  if (req.body?.keep !== 'drawing') drawArea(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// 작전명령 문서 가져오기 (importDoc.js): .json 묶음 그대로 · 문서는 py/import_order.py 로 읽어 명령서 · 별지 그림 · 좌표 투명도
hq.post('/tasks/:id/hq/import', need('instructor'), express.raw({ type: () => true, limit: '40mb' }), async (req, res, next) => {
  try {
    const t = taskOf(req.params.id);
    hqEditable(t);
    const name = String(req.query.name || '문서').slice(0, 120);
    const ext = path.extname(name).toLowerCase();
    const body = gatherPart(req);
    if (body === null) return res.json({ pending: true });
    req.body = body;
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, '파일이 비어 있습니다');
    if (ext === '.json') {
      let raw;
      try { raw = JSON.parse(req.body.toString('utf8')); } catch { throw new HttpError(400, 'JSON 파일을 읽지 못했습니다'); }
      saveHq(t, raw, name);
    } else if (DOC_EXT.has(ext)) {
      const { nodes, header, annexDoc, annexes, images, geoText } = await parseDoc(req.body, ext);
      const was = P(taskOf(t.id).hq_bundle, null);
      figReset(t.id); // 돌던 도식 판독은 옛 문서의 것
      const sheetImages = saveSheetImages(t.id, images);
      const bundle = { format: 'oplan-bundle/1', kind: 'higher', ...(header && Object.keys(header).length ? { header } : {}),
        manual_opord: { nodes, ...(annexDoc ? { annexDocRich: annexDoc, annexes: annexes || [] } : {}) }, ...(sheetImages ? { sheetImages } : {}) };
      if (Array.isArray(geoText) && geoText.length) bundle.geoText = geoText;
      bundle.drawing = was?.drawing || { shapes: [], layers: [] };
      // 작전지역 · 관심지역까지 그린 뒤 답한다 — 읽기 결과 창이 그것까지 알려 준다
      await readOrderGeo(t.id, bundle, name);
      // 별지 그림 판독 (사내 AI): 지도 맞춤 · 부대 부호 — 뒤에서 (1~2분), 끝나면 화면이 다시 받는다
      const fig = !!(figureEnabled && sheetImages);
      if (fig) figureJob(t.id);
      return res.json({ ...taskRow(taskOf(t.id), true), importReport: { name, figure: fig, rows: importReport(t.id, { figure: fig }) } });
    } else throw new HttpError(400, 'PDF · HWP · HWPX · DOC · DOCX · JSON 파일만 가져올 수 있습니다');
    res.json(taskRow(taskOf(t.id), true));
  } catch (e) { next(e); }
});
hq.delete('/tasks/:id/hq', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  // 그 문서에서 읽었거나 그 지도 위에 정한 것도 같이 — 적 편제 · 미배치 적 부대 · 작전지역 · 관심지역 · 우리 부대 · 적 시트
  //   (사용자 2026-11-12 「아무것도 안 넣은 상태에서 적 상황 편제 4개는 뭐지?」 — 뺀 문서의 적 편제가 남아 있었다) · 깊이 · 관심지역 폭 같은 설정은 둔다
  const br = P(t.brief, {});
  for (const k of ['enemyOob', 'enemyUnplaced', 'aoManual', 'aoiManual', 'oursUnit', 'enemySheets']) delete br[k];
  run("UPDATE tasks SET hq_bundle = NULL, hq_meta = NULL, hq_show = '[]', brief = ? WHERE id = ?", J(br), t.id);
  figReset(t.id);
  fs.rmSync(imgDir(t.id), { recursive: true, force: true });
  changedTask(t);
  res.json(taskRow(taskOf(t.id), true));
});
hq.put('/tasks/:id/hq/show', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  if (!t.hq_meta) throw new HttpError(404, '상급부대 계획이 없습니다');
  const ids = new Set(P(t.hq_meta, {}).layers.map((l) => l.id));
  const show = Array.isArray(req.body?.layers) ? req.body.layers.filter((x) => ids.has(x)) : [];
  run('UPDATE tasks SET hq_show = ? WHERE id = ?', J(show), t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// ── 시나리오 보관함: the 상급부대 계획 · 명령 already put in tasks (the same order in several tasks = one entry, used by …)
hq.get('/scenarios', need('instructor'), (req, res) => {
  const map = new Map();
  for (const t of all('SELECT id, code, title, type, unit, scenario, area, hq_order_no, hq_bundle, hq_meta, hq_show, status, created_by FROM tasks WHERE hq_bundle IS NOT NULL ORDER BY id DESC')) {
    const k = t.hq_bundle;
    const m = P(t.hq_meta, {});
    if (!map.has(k)) map.set(k, { from: t.id, name: m.name, type: t.type, unit: t.unit, scenario: t.scenario, area: t.area, hqOrderNo: t.hq_order_no, header: m.header || null, sheets: m.layers.filter((l) => l.count).map((l) => l.name), usedBy: [] });
    if (t.created_by === req.user.id) map.get(k).usedBy.push({ id: t.id, code: t.code, status: t.status }); // 쓰는 과제는 내 과제만 (다른 교관 과제 번호 · 상태는 보이지 않게)
  }
  res.json([...map.values()]);
});
// 보관함에서 가져오기: the order, its 투명도 and the 학생 공개 choice · 시나리오명 · 명령 번호 · 지역 when this task has none
hq.post('/tasks/:id/hq/from/:src', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  const s = taskRaw(req.params.src); // 시나리오 보관함은 교관끼리 같이 쓴다 (다른 교관 과제의 상급부대 명령도 가져온다 — 학생 답안 · 채점은 아님)
  if (!s.hq_bundle) throw new HttpError(404, '상급부대 계획이 없습니다');
  // the 별지 그림 come along (their own copy — the source task may change its document later)
  figReset(t.id);
  fs.rmSync(imgDir(t.id), { recursive: true, force: true });
  if (fs.existsSync(imgDir(s.id))) fs.cpSync(imgDir(s.id), imgDir(t.id), { recursive: true });
  run('UPDATE tasks SET scenario = ?, hq_order_no = ?, area = ? WHERE id = ?', t.scenario.trim() ? t.scenario : s.scenario, s.hq_order_no || t.hq_order_no, s.area || t.area, t.id);
  // 문서에서 다시 못 만드는 것 (적 편제 · 미배치 적 부대 · 작전지역 · 관심지역 · 깊이 · 우리 부대 · 적 시트) 은 원본에서 그대로, 나머지는
  //   saveHq 가 다시 만든다 — 묶음을 UPDATE 로만 옮겨 적 부대 표 (enemyUnits) · 명령 본문 (hq_order · 임무 · 의도) 이 비었다
  //   (문제지 검수 2026-11-12 A1: 「지도 위 15개」 → 「0개」, 사본 배포가 「상급부대 임무 누락」 으로 막힘)
  const sb = P(s.brief, {}), br = mergeBrief(P(t.brief, {}), sb);
  for (const k of ['enemyOob', 'enemyUnplaced', 'aoManual', 'aoiManual', 'zoneDepths', 'aoiKm', 'oursUnit', 'enemySheets']) if (sb[k] !== undefined) br[k] = sb[k];
  run('UPDATE tasks SET brief = ?, hq_bundle = NULL WHERE id = ?', J(br), t.id);
  saveHq(taskOf(t.id), P(s.hq_bundle, null), P(s.hq_meta, {}).name, false);
  res.json(taskRow(taskOf(t.id), true));
});
hq.post('/tasks/:id/hq/figures', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  if (!figureEnabled) throw new HttpError(503, '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  if (!P(t.hq_bundle, null)?.sheetImages) throw new HttpError(404, '별지 그림이 없습니다 · 그림이 든 작전명령 문서 (HWPX)를 가져오세요');
  figureJob(t.id, { force: req.body?.force === true });
  res.json(figJobs.get(t.id));
});
hq.get('/tasks/:id/hq/figures', need('instructor'), (req, res) => res.json(figJobs.get(taskOf(req.params.id).id) || { state: 'none' }));
// 가져오기 결과 (도식 판독이 끝난 뒤 다시 — 문제지 「작전명령서 입력 완료」 창)
hq.get('/tasks/:id/hq/report', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  res.json({ name: P(t.hq_meta, {}).name || '', rows: importReport(t.id, { fig: figJobs.get(t.id) }) });
});
// 적 부대 배치 고치기 (적 상황 편집 — 표): { units: [{ id?, unit, lnglat, estimated }] } — the 적 부호 on the 적 sheets (적 작전예상도)
// become these: listed ones keep their 부호 (이름 · 위치 · 추정 바뀜), missing ones are removed, new ones (no id) are added as
// 부호 (u.sidc — 병과, 없으면 적 보병 중대) on the first 적 sheet. 적 부대 배치 is read back from the drawing (saveHq).
// 위치가 없는 부대 (lnglat null — aetem 상황판의 「미배치」: 적 편제에서 「＋ 적 부대 목록에 추가」한 부대) 는 부호 없이 brief.enemyUnplaced
// 에 남고 (id pend-…), 위치를 찍으면 부호가 된다.
const ECH_CODE = { 군단: '22', 사단: '21', 여단: '18', 연대: '17', 대대: '16', 중대: '15', 소대: '14', 분대: '12' };
// 적 상황 자동 작성 (enemyDraft.js — 명령서 글 없이 적 부대 표 · 적 편제로) · 저장하지 않고 글만 돌려준다
hq.post('/tasks/:id/hq/enemy-draft', need('instructor'), asyncRoute(async (req, res) => res.json(await enemyDraft(req.params.id))));
// 문제지 IPB 탭 자동 작성 (ipbDraft.js — terrain · weather · hvt) · 저장하지 않고 돌려준다 (화면이 빈 칸에만)
hq.post('/tasks/:id/hq/ipb-draft/:kind', need('instructor'), asyncRoute(async (req, res) => res.json(await ipbDraft(req.params.id, req.params.kind))));
hq.put('/tasks/:id/hq/enemy', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  // 명령서가 없어도 적 부대를 넣을 수 있게 — 빈 문제지 묶음을 새로 (전에는 404 「상급부대 계획이 없습니다」, 사용자 2026-11-12 「적 부대 추가하는 거 뭐가 잘 안 되는데」)
  const b = P(t.hq_bundle, null) || { format: 'oplan-bundle/1', kind: 'higher', manual_opord: { nodes: [] }, drawing: { shapes: [], layers: [] } };
  const list = Array.isArray(req.body?.units) ? req.body.units.slice(0, 200) : null;
  if (!list || !list.every((u) => u?.lnglat == null || okLL(u.lnglat))) throw new HttpError(400, '적 부대 위치가 올바르지 않습니다');
  let sheets = enemySheetsOf(b).length ? enemySheetsOf(b) : P(t.brief, {}).enemySheets || [];
  // 적 시트가 없으면 (예전에 가져온 문서 · 별지 시트를 만들기 전) 지금 만든다 — 부록 정보의 첫 별지 (그림 칸 빼고), 없으면 「적 작전예상도」
  //   (사용자 2026-11-12 「적상황도 고장」: 저장이 409 로 막혔다)
  if (!sheets.length) {
    const ax = (b.manual_opord?.annexes || []).find((a) => a.id === 'anx-b' || /정보/.test(a.title || ''));
    const leaf = (ax?.sheets || []).find((x) => x.kind !== 'picture') || ax?.sheets?.[0];
    const id = leaf ? 'sheet_' + leaf.id : 'sheet_enemy';
    b.drawing = b.drawing || { shapes: [], layers: [] };
    if (!(b.drawing.layers || []).some((l) => l.id === id)) b.drawing.layers = [...(b.drawing.layers || []), { id, name: String(leaf?.title || '적 작전예상도').trim(), opacity: 1, visible: true }];
    sheets = [id];
  }
  const on = new Set(sheets);
  const isRed = (x) => on.has(x.layer) && x.type === 'unit' && (x.side === 'red' || String(x.sidc || '')[3] === '6');
  const isPend = (u) => /^pend-/.test(String(u.id || ''));
  const placed = list.filter((u) => u.lnglat != null);
  const byId = new Map(placed.filter((u) => u.id && !isPend(u)).map((u) => [String(u.id), u]));
  // 새 부대의 부호 (적 편제에서 배치한 부대 — 병과를 담은 2525D 20자리, 적으로 고정) · 없으면 적 보병 중대
  const redSidc = (x) => (/^\d{20}$/.test(String(x || '')) ? String(x).slice(0, 3) + '6' + String(x).slice(4) : '10061000151211000000');
  const sidcWith = (sidc, est, ech) => { const s = String(sidc || '10061000151211000000').padEnd(20, '0'); return s.slice(0, 6) + (est ? '1' : '0') + s[7] + (ech || s.slice(8, 10)) + s.slice(10); };
  // 저장 뒤 id: 그대로 · 위치를 찍은 미배치 / 새 부대는 새 부호 id · 새 미배치는 새 pend id
  const stamp = Date.now().toString(36);
  let nNew = 0, nPend = 0;
  const finalId = list.map((u) => (u.lnglat != null ? (u.id && !isPend(u) ? String(u.id) : `enemy-edit-${stamp}-${nNew++}`) : isPend(u) ? String(u.id).slice(0, 40) : `pend-${stamp}-${nPend++}`));
  // 상위 부대 (적 부대 나무 — 사용자 2026-11-19): 바뀐 id 로 옮기고, 없는 부대 · 고리 (A→B→A) 는 끊는다
  const moved = new Map(list.map((u, i) => [String(u.id || ''), finalId[i]]).filter(([k]) => k));
  const parent = new Map(list.map((u, i) => { const p = moved.get(String(u.parent || '')) || ''; return [finalId[i], p && p !== finalId[i] ? p : ''] }));
  for (const id of parent.keys()) { let p = parent.get(id), n = 0; while (p && n++ < 200) { if (p === id) { parent.set(id, ''); break; } p = parent.get(p); } }
  const parentOf = (id) => parent.get(id) || undefined;
  const shapes = [];
  for (const x of b.drawing?.shapes || []) {
    if (!isRed(x)) { shapes.push(x); continue; }
    const u = byId.get(x.id);
    if (!u) continue;   // 표에서 지운 부대
    shapes.push({ ...x, designation: String(u.unit || '').split(' · ')[0].slice(0, 40), note: undefined, points: [u.lnglat.map(Number)], sidc: sidcWith(x.sidc, !!u.estimated, ECH_CODE[u.echelon]), parent_unit: parentOf(x.id) });
  }
  list.forEach((u, i) => { if (u.lnglat != null && (!u.id || isPend(u))) shapes.push({ id: finalId[i], type: 'unit', side: 'red', layer: sheets[0], points: [u.lnglat.map(Number)],
    designation: String(u.unit || '적 부대').slice(0, 40), sidc: sidcWith(redSidc(u.sidc), !!u.estimated, ECH_CODE[u.echelon]), parent_unit: parentOf(finalId[i]) }); });
  const br = P(t.brief, {});
  br.enemyUnplaced = list.map((u, i) => [u, finalId[i]]).filter(([u]) => u.lnglat == null).slice(0, 60).map(([u, id]) => ({ id, unit: String(u.unit || '적 부대').slice(0, 60),
    echelon: String(u.echelon || '').slice(0, 6), sidc: sidcWith(redSidc(u.sidc), !!u.estimated, ECH_CODE[u.echelon]), estimated: !!u.estimated, lnglat: null, parent: parentOf(id) || null }));
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  saveHq(taskOf(t.id), { ...b, drawing: { ...b.drawing, shapes } }, null, false);
  res.json(taskRow(taskOf(t.id), true));
});
// 별지 그림 지도에 맞추기: { sheet, corners | null (풀기), opacity }
hq.put('/tasks/:id/hq/geo', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  const b = P(t.hq_bundle, null);
  const sid = String(req.body?.sheet || '');
  if (!b || !b.sheetImages?.[sid]) throw new HttpError(404, '그 별지 그림이 없습니다');
  const g = req.body?.corners ? geoOne({ corners: req.body.corners, opacity: req.body.opacity }) : null;
  if (req.body?.corners && !g) throw new HttpError(400, '맞춘 위치가 올바르지 않습니다');
  const sheetGeo = { ...(b.sheetGeo || {}) };
  if (g) sheetGeo[sid] = g; else delete sheetGeo[sid];
  b.sheetGeo = sheetGeo;
  b.geoAuto = (b.geoAuto || []).filter((x) => x !== sid);
  run('UPDATE tasks SET hq_bundle = ?, hq_meta = ? WHERE id = ?', J(b), J({ ...P(t.hq_meta, {}), savedAt: new Date().toISOString() }), t.id);
  changedTask(t);
  res.json(taskRow(taskOf(t.id), true));
});
// a 별지 그림 — the same readers as the order below
hq.get('/tasks/:id/hq/img/:sheet', need(), allowSecond, (req, res) => {
  const t = syncStatus(taskOf(req.params.id));
  if (req.user.role !== 'instructor' && !canReadOrder(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  const f = path.join(imgDir(t.id), String(req.params.sheet).replace(/[^\w-]/g, '') + '.jpg');
  if (!fs.existsSync(f)) throw new HttpError(404, '그림이 없습니다');
  res.set('cache-control', 'private, max-age=86400');
  res.sendFile(f);
});
// instructor: the whole bundle · student (task visible and open to read): the order and only the shown 투명도 sheets
hq.get('/tasks/:id/hq', need(), allowSecond, (req, res) => {
  const t = syncStatus(taskOf(req.params.id));
  if (!t.hq_bundle) throw new HttpError(404, '상급부대 계획이 없습니다');
  const b = P(t.hq_bundle, null);
  // 그림 파일이 없는 별지는 목록에서 뺀다 — 시연 과제 (seed hq-700-def.json) 는 목록만 있고 파일이 없어 화면마다 404 가 났다 (감사 2026-11-23 B10)
  if (b?.sheetImages) b.sheetImages = Object.fromEntries(Object.entries(b.sheetImages).filter(([sid]) => fs.existsSync(path.join(imgDir(t.id), String(sid).replace(/[^\w-]/g, '') + '.jpg'))));
  const show = P(t.hq_show, []);
  if (req.user.role === 'instructor') return res.json({ bundle: b, show });
  if (!canReadOrder(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  const on = new Set(show);
  const layers = b.drawing.layers.filter((l) => on.has(l.id)).map((l) => ({ ...l, visible: true }));
  res.json({ bundle: { ...b, drawing: { ...b.drawing, layers, shapes: b.drawing.shapes.filter((s) => on.has(s.layer)) } }, show });
});
