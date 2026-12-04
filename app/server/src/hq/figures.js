// 별지 그림 판독 작업 (figureRead · 사내 AI) 과 그림 → 표 (전투편성표 · 적 편제) 판독 (py/diagram/taskorg.py)
import fs from 'node:fs';
import path from 'node:path';
import { all, run, now, J, P } from '../db.js';
import { expandDoctrine, DOCTRINE, weaponsText } from '../../../shared/orbatDoctrine.js';
import { HttpError } from '../http.js';
import { runPython } from '../python.js';
import { taskOf, isBeforeOpen, changed } from '../tasks/model.js';
import { readFigures, symbolUnit, oobNames, OOB_ECH } from './figureRead.js';
import { libraryFor } from './library.js';
import { checkBundle } from './bundle.js';
import { imgDir, saveHq } from './store.js';
import { drawArea } from './area.js';

// 전투편성 그림 → 전투편성표: 부록 문서에서 전투편성 부록 (anx-a · 제목 전투 편성) 의 그림 (odrawing kind picture) 을 찾아 py/diagram/taskorg.py
// (aetem task_org_read 포팅 — 칸 · 제대는 CV, 병과 · 글자는 사내 AI 1회) 로 읽고, 그 자리에 표 (제목 「전투편성표(판독 — 확인 필요)」) 를 넣는다.
// 이미 전투편성표 표가 있으면 (보관함 · 이미 판독) 그대로. 못 읽으면 그림을 그대로 두고 사유만 (report.why)
// 적 편제도 (부록 정보의 붉은 조직도 그림) 도 같은 판독기 (--side red) 로 읽어 「적 편제」 표로 바꾸고, 그 나무를 적 편제 (brief.enemyOob) 에
// 넣는다 — 명령서 본문에서 읽은 상급 · 주력 이름은 남기고, 편제도의 뿌리가 그 주력과 같은 제대면 이름을 잇는다.
const TASK_ORG_RE = /전투\s*편성/;
const ENEMY_ORG_RE = /적.*(편제|편성|방책)|편제.*적/;
const BR_NAME = { 121100: '보병', 121102: '기계화보병', 120500: '전차', 130300: '포병', 130301: '자주포', 130800: '박격포', 121300: '정찰', 140700: '공병', 111000: '통신', 130100: '방공', 140100: '화생방', 120400: '대전차', 992300: '방사포', 992100: '경보병', 121700: '특수', 161300: '의무', 161100: '정비', 163400: '보급' };
const ECH_NAME = { 22: '군단', 21: '사단', 18: '여단', 17: '연대', 16: '대대', 15: '중대', 14: '소대', 13: '반', 12: '분대', 11: '조' };
// 편제도 부호 옆 글자 (구경 · 장비 — 「122mm」 「RPG」) 와 제대가 교리 표준편제 줄 하나와 맞으면 그 이름으로 (shared/orbatDoctrine.js — ATP 7-100.2).
//   편제도 판독 (diagram/taskorg.py) 이 빨간 마름모 안 그림을 잘못 봐 「전차대대 (122mm)」 · 「보병중대 (RPG)」 · 「보병중대 (76.2mm)」 로 적었다 (26-01호 · 2026-12-04).
//   맞는 교리 줄이 둘 이상이거나 없으면 그대로 (지어내지 않는다)
const DOC_ROWS = Object.values(DOCTRINE).flat();
const tokOf = (t) => String(t || '').toUpperCase().replace(/\s+/g, '').match(/\d+(?:\.\d+)?MM|RPG|AT-?\d|SA-?\d+B?|AGS/g) || [];
function doctrineName(text, echelon) {
  const toks = tokOf(text);
  if (!toks.length || !echelon) return null;
  const hits = DOC_ROWS.filter((d) => d.echelon === echelon && toks.some((k) => tokOf(`${d.label} ${Object.keys(d.weapons || {}).join(' ')}`).includes(k)));
  const uniq = [...new Map(hits.map((d) => [d.label, d])).values()];
  return uniq.length === 1 ? uniq[0] : null;
}
const treeRows = (nodes, depth) => (nodes || []).flatMap((n) => {
  const ech = ECH_NAME[n.echelon] || '', doc = doctrineName(n.text, ech);
  return [{ unit: doc ? doc.label : `${BR_NAME[n.branch] || '부대'}${ech}${n.text ? ` (${n.text})` : ''}`, echelon: ech, count: Math.max(1, Number(n.count) || 1), note: doc ? weaponsText(doc.weapons) || n.text || '' : n.text || '', depth: Math.min(4, depth), source: 'chart' }, ...treeRows(n.children, depth + 1)];
});
function readOrgPicture(file, side) {
  return new Promise((resolve) => {
    runPython('diagram/taskorg.py', [file, '--side', side], { timeout: 180000, maxBuffer: 32 * 1024 * 1024 },
      (err, stdout, stderr) => { let j = null; try { j = JSON.parse(String(stdout || '').trim().split('\n').pop()); } catch { /* below */ } resolve(j || { error: (err && err.message) || String(stderr || '').slice(-300) || '판독 실패' }); });
  });
}
async function taskOrgTable(id, b, fitted = new Set(), force = false) {
  const doc = b.manual_opord?.annexDocRich;
  let blocks = doc?.content;
  if (!Array.isArray(blocks)) return null;
  const isHead = (x) => x.type === 'opara' && x.attrs?.indent === 0 && /^anx-[a-z]$/.test(String(x.attrs?.pid || ''));
  const headText = (x) => String(x.content?.[0]?.text || '');
  // 그림 (표 · 조직도) = kind picture, 또는 (옛 가져오기) 그림은 있는데 지도에 맞춘 적 없는 것 · 지도 그림 제목 (상황판 · 예상도 · 투명도) 은 아님
  const isPic = (x) => x.type === 'odrawing' && !fitted.has(x.attrs?.sheetId) && !/상황판|예상도|지도|투명도/.test(String(x.attrs?.title || ''))
    && (x.attrs?.kind === 'picture' || (b.sheetImages?.[x.attrs?.sheetId] && !b.sheetGeo?.[x.attrs?.sheetId]));
  // 부록마다 (전투편성 → 아군 표 · 정보 → 적 편제도) 그림 하나씩
  const jobs = [];
  for (let i = 0; i < blocks.length; i++) {
    if (!isHead(blocks[i])) continue;
    let end = blocks.findIndex((x, k) => k > i && isHead(x));
    if (end < 0) end = blocks.length;
    const part = blocks.slice(i, end);
    const blue = TASK_ORG_RE.test(headText(blocks[i])), red = /정보/.test(headText(blocks[i]));
    if (!blue && !red) continue;
    const title = blue ? '전투편성표' : '적 편제';
    // 이미 그림에서 읽어 표로 바꾼 것 (attrs.read): 「도식 다시 읽기」 (force) 면 부록 목차의 그 그림 (kind picture) 으로 다시 읽어 표를 바꾼다
    //   (편제도 판독을 고친 뒤 옛 표 · 옛 적 편제가 그대로 남았다 — 2026-12-04). 교관이 만든 표 (read 없음) 는 그대로
    const done = part.find((x) => x.type === 'table' && x.attrs?.read && (blue ? TASK_ORG_RE : /적\s*편제/).test(String(x.attrs?.title || '')));
    if (part.some((x) => x.type === 'table' && (blue ? TASK_ORG_RE : /적\s*편제/).test(String(x.attrs?.title || ''))) && !(force && done)) continue;
    let pic = part.find((x) => isPic(x) && (blue || ENEMY_ORG_RE.test(String(x.attrs?.title || ''))));
    if (!pic && force && done) {
      const ax = (b.manual_opord?.annexes || []).find((x) => x.id === blocks[i].attrs?.pid);
      const sh = (ax?.sheets || []).find((s) => s.kind === 'picture' && b.sheetImages?.[s.id] && (blue || ENEMY_ORG_RE.test(String(s.title || ''))));
      if (sh) pic = { attrs: { sheetId: sh.id }, replace: done };
    }
    if (pic) jobs.push({ pic, side: blue ? 'blue' : 'red', title });
  }
  if (!jobs.length) return null;
  const reports = [];
  let enemyTree = null;
  for (const j of jobs) {
    const file = path.join(imgDir(id), j.pic.attrs.sheetId + '.jpg');
    if (!fs.existsSync(file)) continue;
    // 판독이 어떻게 실패해도 그림 판독 (지도 맞춤) 결과는 살린다 — 표만 못 넣고 사유를 남김
    try {
      const r = await readOrgPicture(file, j.side);
      if (!r.table?.content?.length) { reports.push({ sid: j.pic.attrs.sheetId, side: j.side, ok: false, why: r.error || '표가 비어 있음' }); continue; }
      const at = blocks.indexOf(j.pic.replace || j.pic);
      // 제목은 문서의 말로 — aetem 의 작업 표지 「(판독 — 확인 필요)」는 학생도 보는 문서에 넣지 않는다 (교관: 2026-10-28).
      // 그림에서 읽었다는 표시는 attrs.read (화면에 안 보임) 와 판독 결과 줄에만
      const table = { ...r.table, attrs: { ...(r.table.attrs || {}), title: j.title, read: true } };
      blocks = [...blocks.slice(0, at), table, ...blocks.slice(at + 1)];
      if (j.side === 'red' && r.report?.tree?.length) enemyTree = r.report.tree;
      reports.push({ sid: j.pic.attrs.sheetId, side: j.side, ok: true, ...(r.report || {}), tree: undefined });
    } catch (e) {
      reports.push({ sid: j.pic.attrs.sheetId, side: j.side, ok: false, why: e.message || String(e) });
    }
  }
  if (!reports.length) return null;
  return { doc: { ...doc, content: blocks }, report: reports.length === 1 ? reports[0] : reports[0], reports, enemyTree };
}
// 편제도의 나무 → 적 편제 줄 (본문에서 읽은 상급 · 주력 이름 유지: 뿌리가 주력과 같은 제대면 그 이름)
function mergeEnemyTree(oob, tree) {
  const rows = treeRows(tree, 0);
  if (!rows.length) return oob;
  const text = (oob || []).filter((u) => u.source !== 'chart' && u.source !== 'doctrine');
  const root = rows[0];
  const main = text.find((u) => u.echelon === root.echelon && /주력|상급/.test(u.note || ''));
  if (main) {
    const top = text.filter((u) => (u.depth || 0) <= (main.depth || 0));
    return [...top.map((u) => (u === main ? { ...u, note: root.note ? `${u.note} · ${root.note}` : u.note } : u)), ...rows.slice(1).map((u) => ({ ...u, depth: Math.min(4, (main.depth || 0) + u.depth) }))].slice(0, 80);
  }
  return [...text.filter((u) => (u.depth || 0) === 0 && u !== main), ...rows].slice(0, 80);
}
// ── 별지 그림 판독 (figureRead · 사내 AI): 그림마다 지도 맞춤 (교관이 손으로 맞춘 것은 그대로) · 부대 부호 (ids auto-fig-…) — one job per
// task at a time, its state in memory (GET /tasks/:id/hq/figures: none | running | done (report) | failed (error))
export const figJobs = new Map();
// 문서가 바뀌면 (다시 가져오기 · 빼기 · 보관함에서 가져오기) 돌던 판독은 낡은 것 — 그 사이 그림 파일이 지워져 python 「No such file」 이 가져오기 결과 창에 그대로 떴고,
//   새 문서의 판독은 「이미 도는 중」 이라 시작도 안 됐다 (사용자 2026-12-03 「오류났네」). 세대 번호로 낡은 결과 · 오류를 버리고, 끝나면 새 문서로 다시 돈다
const figGen = new Map(), figAgain = new Map();
export const figReset = (id) => { figGen.set(id, (figGen.get(id) || 0) + 1); if (figJobs.get(id)?.state !== 'running') figJobs.delete(id); };
export async function figureJob(id, { force = false } = {}) {
  if (figJobs.get(id)?.state === 'running') { figAgain.set(id, { force }); return; }
  const gen = figGen.get(id) || 0, stale = () => (figGen.get(id) || 0) !== gen;
  figAgain.delete(id);
  figJobs.set(id, { state: 'running', at: now() });
  const onProgress = (progress) => { const job = figJobs.get(id); if (job?.state === 'running') job.progress = progress; };
  changed(id, 'instructor');
  try {
    const b0 = P(taskOf(id).hq_bundle, null);
    if (!b0?.sheetImages) throw new HttpError(404, '별지 그림이 없습니다');
    // 보관함 투명도가 깔린 명령은 그림 판독이 도형을 더하지 않는다 (지도 맞춤 · 대대 구역만)
    // 다른 과제의 지도에 맞춘 별지 그림 (같은 바탕이면 그 맞춤을 쓴다)
    const others = [];
    for (const o of all('SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND id != ?', id)) {
      const ob = P(o.hq_bundle, null);
      for (const [sid, g] of Object.entries(ob?.sheetGeo || {})) { const file = path.join(imgDir(o.id), sid + '.jpg'); if (fs.existsSync(file)) others.push({ file, corners: g.corners }); }
    }
    const r = await readFigures(checkBundle(b0), imgDir(id), P(taskOf(id).brief, {}).units, { shapes: !libraryFor(b0.header), others: others.slice(0, 60), onProgress, force });
    if (stale()) throw new Error('stale');
    // onto the order as it is now (the editors may have saved meanwhile)
    const t = taskOf(id);
    if (!isBeforeOpen(t) || !t.hq_bundle) throw new HttpError(409, '그 사이 과제가 바뀌었습니다');
    const b = checkBundle(P(t.hq_bundle, null));
    // 부록 가 전투편성의 그림 (표 · 조직도) → 전투편성표 (aetem 과업편성표 판독 — 부호 osym 칸). 교관: 「편제 이미지로 넣지 말라」
    //   적 부호 이름을 적 편제와 맞추려고 먼저 읽는다 (2026-12-04)
    onProgress({ stage: 'tables' });
    const org = await taskOrgTable(id, b, new Set([...Object.keys(r.sheetGeo || {}), ...Object.keys(b.sheetGeo || {})]), force);
    if (stale()) throw new Error('stale');
    // 적 상황판에서 읽은 적 부호 (figureRead readEnemySymbols) = 명령서 그림 그대로의 적 부대 배치 (사용자 2026-12-04 「적은 상급작전명령서 기준이잖아? 거기에 좌표 없다고?」 → 「ㅇㅇ」).
    //   그 시트의 보관함 적 부호 (auto-lib — aetem 에서 사람이 따로 놓은 것) 는 그림과 0.3~3.5 km 어긋나고 그림의 152SP · 120MOT · 14.5mm 가 없어, 그림을 3개 이상 읽었으면 그것으로 바꾼다.
    //   교관이 그린 적 부호는 그대로 — 250 m 안이면 같은 부대로 보고 더하지 않는다 (이름이 없으면 그림의 글자를 붙인다)
    const read = r.enemyRead || [], readLayers = new Set(read.length >= 3 ? read.map((e) => e.layer) : []);
    const isHostile = (x) => x.type === 'unit' && (x.side === 'red' || String(x.sidc || '')[3] === '6') && Array.isArray(x.points?.[0]);
    const shapes = [...b.drawing.shapes.filter((x) => !/^auto-fig-/.test(x.id) && !(/^auto-lib-/.test(x.id) && readLayers.has(x.layer) && isHostile(x))), ...r.shapes];
    const km = (a, c) => Math.hypot((a[0] - c[0]) * 88, (a[1] - c[1]) * 111);
    const hostile = shapes.filter(isHostile);
    // 같은 적 부호가 적 그림 여러 장 (적 상황판 · 적 방책도 …) 에 같은 자리로 있으면 한 부대 — 장마다 읽은 글자 · 그림 · 제대를 모아 정한다 (2026-12-04 — 26-01호: 두 장에서 분대/중대 ·
    //   107mm 있음/없음처럼 갈려 같은 부대가 둘로 남았다). 글자 = 가장 많이 나온 것 (없음보다 있음) · 제대 = 가장 많이 나온 것 (같으면 막대 쪽 — 점 하나 「분대」 를 잘못 볼 때가 있다) · 그림 = 병과로 센 다수
    const groups = [];
    for (const e of read) {
      const g = groups.find((x) => !x.some((y) => y.layer === e.layer) && x.some((y) => km(y.ll, e.ll) < 0.15));
      if (g) g.push(e); else groups.push([e]);
    }
    const most = (vals, tie = () => 0) => { const c = new Map(); for (const v of vals) if (v) c.set(v, (c.get(v) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1] || tie(b[0]) - tie(a[0]))[0]?.[0] || ''; };
    // 글자가 장마다 갈리면 (「76.2mm」 · 「76Zmm」) 적 편제에 나오는 숫자 · 반듯한 표기 쪽
    const oobText = JSON.stringify(org?.enemyTree?.length ? treeRows(org.enemyTree, 0) : P(t.brief, {}).enemyOob || []);
    const numOf = (l) => (String(l).match(/\d+(\.\d+)?/) || [''])[0];
    const labelScore = (l) => (numOf(l) && oobText.includes(numOf(l)) ? 2 : 0) + (/^\d{2,3}(\.\d)?mm$|^\d{2,3}(SP|RL|MOT)$|^[A-Z]{2,4}(-\d)?$/.test(l) ? 1 : 0);
    const one = groups.map((g) => {
      const ech = most(g.map((x) => x.ech !== '00' ? x.ech : ''), (v) => (Number(v) >= 15 ? 1 : 0));
      const kind = most(g.map((x) => symbolUnit(x).kind));
      const base = g.find((x) => symbolUnit(x).kind === kind) || g[0];
      return { ...base, label: most(g.map((x) => x.label), labelScore), ech: ech || '00', echelon: (g.find((x) => x.ech === ech) || {}).echelon || '', members: g };
    });
    // 이름 = 명령서 적 편제의 부대 (사용자 2026-12-04 「한계를 이겨내야지」 — 「적 부대 1」 · 「적 CBT」 처럼 남던 것): 편제 (전투편성 그림을 읽었으면 그것 · 아니면 지금 적 편제) 와
    //   그림에서 읽은 글자 · 그림 · 제대를 사내 AI 가 맞춘다 (oobNames — 장비 · 제대가 어긋나면 맞추지 않는다). 맞는 편제가 없으면 그림으로 지은 이름 (symbolUnit)
    const oob = org?.enemyTree?.length ? treeRows(org.enemyTree, 0) : P(t.brief, {}).enemyOob || [];
    onProgress({ stage: 'names' });
    const byOob = await oobNames(one, oob).catch((e) => { console.error('적 부호 이름 맞추기 실패', e.message); return one.map(() => null); });
    const named = one.map((e, i) => {
      const u = symbolUnit(e), o = byOob[i];
      if (!o) return { e, u, name: u.name };
      const ech = OOB_ECH[o.echelon] || OOB_ECH[(String(o.unit).match(/(분대|소대|중대|대대|연대)/) || [])[1]] || e.ech || '00';
      return { e, u: { ...u, sidc: u.sidc.slice(0, 8) + ech + u.sidc.slice(10) }, name: `적 ${o.unit}${e.label && !String(o.unit).replace(/\s/g, '').includes(e.label.replace(/\s/g, '')) ? ` (${e.label})` : ''}` };
    });
    // 같은 이름이 여럿이면 번호 (「적 소총소대 1」 …)
    const many = {}, seq = {};
    for (const x of named) many[x.name] = (many[x.name] || 0) + 1;
    const used = new Set();
    named.forEach(({ e, u, name }, i) => {
      const nm = many[name] > 1 ? `${name} ${(seq[name] = (seq[name] || 0) + 1)}` : name;
      // 장마다 같은 이름 · 부호로 놓는다 (orderGeo.enemyFromDrawing 이 같은 부호 · 150 m 안을 하나로 센다)
      e.members.forEach((m, k) => {
        // 같은 시트 안에서만 견준다 (다른 투명도에 같은 자리의 부호가 겹쳐 있다)
        const near = hostile.filter((x) => x.layer === m.layer && !used.has(x.id) && km(x.points[0].map(Number), m.ll) < 0.25).sort((x, y) => km(x.points[0].map(Number), m.ll) - km(y.points[0].map(Number), m.ll))[0];
        if (near) { used.add(near.id); if (!String(near.designation || near.label?.text || '').trim()) near.designation = nm; return; }
        shapes.push({ id: `auto-fig-${m.sid}-e${i}${k ? '-' + k : ''}`, type: 'unit', side: 'red', sidc: u.sidc, layer: m.layer, points: [k ? m.ll : e.members[0].ll], designation: nm });
      });
    });
    const layers = [...b.drawing.layers];
    for (const l of r.layers) if (!layers.some((x) => x.id === l.id)) layers.push(l);
    const auto = new Set(b.geoAuto || []), sheetGeo = { ...(b.sheetGeo || {}) };
    for (const [sid, g] of Object.entries(r.sheetGeo)) if (!sheetGeo[sid] || auto.has(sid)) { sheetGeo[sid] = g; auto.add(sid); }
    // 보관함 (사람이 그린 투명도)이 있으면 작전지역도 그 그림의 것만 — 그림 판독이 자른 구역은 그 투명도와 기준이 달라 어긋난다.
    // 보관함 작전지역은 위치가 가장 가까운 판독 구역의 대대 이름을 받는다
    const libAo = libraryFor(b.header)?.areas?.find((x) => x.kind === 'ao' && x.points?.length >= 3);
    if (libAo && r.sectors.length) {
      const mid = (ps) => ps.reduce((m, p) => [m[0] + p[0] / ps.length, m[1] + p[1] / ps.length], [0, 0]);
      const c = mid(libAo.points);
      const near = r.sectors.slice().sort((x, y) => Math.hypot(...mid(x.ao).map((v, k) => v - c[k])) - Math.hypot(...mid(y.ao).map((v, k) => v - c[k])))[0];
      r.sectors = r.sectors.map((x) => (x === near ? { unit: near.unit, ao: libAo.points.map((p) => [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]) } : x)); // 나머지 대대의 판독 구역은 남긴다 (전엔 하나만 남겨 제2대대를 고르면 작전지역이 사라졌다 — 2026-12-03)
    }
    const manual_opord = org ? { ...b.manual_opord, annexDocRich: org.doc } : b.manual_opord;
    saveHq(t, { ...b, manual_opord, drawing: { ...b.drawing, shapes, layers }, sheetGeo, geoAuto: [...auto], sectors: r.sectors }, null, false);
    // 적 편제도의 나무 → 적 편제 (saveHq 가 brief 를 다시 쓴 뒤에 — 교관이 손으로 넣은 줄이 있으면 그대로)
    if (org?.enemyTree) {
      const br = P(taskOf(id).brief, {});
      // 교관이 고친 줄이 없을 때만 — 교리 줄 (자동) 은 교관 손이 아니다. 전투편성 그림이 실제 편제라 교리 줄은 빼고 합친다 · 그림에 편제가 없으면 교리로 다시
      const hand = (br.enemyOob || []).filter((u) => u.source !== 'chart' && u.source !== 'doctrine' && !/주력|상급|복종변경/.test(u.note || ''));
      if (!hand.length) { const m = mergeEnemyTree((br.enemyOob || []).filter((u) => u.source !== 'doctrine'), org.enemyTree); br.enemyOob = m.some((u) => u.source === 'chart') ? m : expandDoctrine(m); run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), id); }
    }
    drawArea(id);
    figJobs.set(id, { state: 'done', at: now(), cached: !!r.cacheHit, report: r.report, sectors: r.sectors.map((x) => x.unit), library: !!libraryFor(b.header), taskOrg: org ? org.report : null });
  } catch (e) {
    if (stale()) figJobs.delete(id); // 낡은 판독의 오류는 알리지 않는다
    else figJobs.set(id, { state: 'failed', at: now(), error: plain(e.message || String(e)) });
  }
  const again = figAgain.get(id); figAgain.delete(id);
  changed(id, 'instructor');
  // 도는 사이 문서가 바뀌었으면 새 문서로 다시 (그림이 있을 때만)
  if (again || stale()) { const b = P(taskOf(id)?.hq_bundle, null); if (b?.sheetImages) return figureJob(id, again || {}); }
}
// 화면에 내는 오류 글: 프로그램 오류 원문 (Command failed … Traceback) 은 서버 기록에만
function plain(m) { if (!/Command failed|Traceback|\.py\b/.test(m)) return m; console.error('도식 판독 오류 (원문)', m); return '그림을 읽는 중 오류가 났습니다. 「도식 다시 읽기」 를 눌러 주세요.'; }
