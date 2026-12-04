// 작전명령 문서 가져오기 (POST /tasks/:id/hq/import 가 쓴다): 문서 읽기 (py/import_order.py) · 조각 올리기 모으기 ·
// 명령서 좌표 → 별지 투명도 (orderGeo · 투명도 보관함)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, J, P } from '../db.js';
import { expandDoctrine } from '../../../shared/orbatDoctrine.js';
import { HttpError } from '../http.js';
import { runPython } from '../python.js';
import { taskOf } from '../tasks/model.js';
import { orderGeo, aoFromText } from './orderGeo.js';
import { libraryFor, libraryDrawing } from './library.js';
import { saveHq } from './store.js';
import { drawArea } from './area.js';
import { cachedImport, digest, importRevision } from '../importCache.js';

// 명령서 좌표 → 그 명령서의 별지 투명도 (orderGeo): what an earlier reading put there (ids auto-…) is replaced, what was drawn
// by hand stays · 적 편제 (문제지 › 적 상황 · 학생 1단계 IPB 3). 적 부대 배치 follows the 적 작전예상도 (saveHq).
export const GEO_REV = 15; // 15: 보관함 제1보병여단 작전계획 제1호에 여단 남측 경계 · 제2대대 후방 경계 보충 (제2대대 면이 지경선으로 닫히게 — 2026-12-03) · 14: 별지에 없는 보관함 층 (시연 추가) 뺌
export function readOrderGeo(id, bundle, name) {
  const geo = orderGeo(bundle, bundle.geoText || []);
  // 투명도 보관함에 사람이 그린 이 명령의 투명도가 있으면 그것 (명령서 좌표로 찍는 계선 · 좌표표 대신)
  const lib = libraryFor(bundle.header);
  // 보관함의 부록 문서 (계획 도구에서 사람이 정리한 것 — 전투편성표 · 표적번호 할당 · 장애물 표 …): 그림 · 글 대신 그대로
  if (lib?.annexDocRich?.content?.length && Array.isArray(lib.annexes)) bundle.manual_opord = { ...bundle.manual_opord, annexDocRich: lib.annexDocRich, annexes: lib.annexes };
  const put = lib ? libraryDrawing(lib, bundle) : geo;
  // 보관함의 작전지역 · 관심지역 (사람이 그린 것): 가져오자마자 — 그림 판독이 대대 구역을 자르면 우리 부대 것으로 바뀐다 (drawArea)
  if (lib?.areas?.length && !(bundle.drawing?.shapes || []).some((x) => x.layer === 'ipb_ao')) {
    for (const a of lib.areas) put.shapes.push({ id: 'auto-lib-' + a.kind, type: 'polygon', layer: 'ipb_ao', points: a.points.map((p) => [+p[0], +p[1]]),
      style: a.kind === 'ao' ? { stroke: '#1d4ed8', stroke_width: 2.5, fill: '#1d4ed8', fill_opacity: 0.12 } : { stroke: '#eab308', stroke_width: 2.5, stroke_dasharray: '10 6', fill_opacity: 0 },
      label: { text: a.kind === 'ao' ? '작전지역' : '관심지역', color: a.kind === 'ao' ? '#1d4ed8' : '#a16207', font: 'bold 12px system-ui', background: 'rgba(255,255,255,0.8)' } });
    put.layers.push({ id: 'ipb_ao', name: '작전지역 · 관심지역', color: '#1d4ed8', opacity: 1, visible: true });
  }
  const d = bundle.drawing || { shapes: [], layers: [] };
  const shapes = [...(d.shapes || []).filter((x) => !/^auto-(?!fig-)/.test(x.id) && !(lib && /^auto-fig-/.test(x.id) && x.layer !== 'ipb_ao')), ...put.shapes];
  const used = new Set(shapes.map((x) => x.layer));
  const layers = (d.layers || []).filter((l) => used.has(l.id) || !(l.auto || /^auto_/.test(l.id) || /^lib_/.test(l.id)));
  for (const l of put.layers) { const i = layers.findIndex((x) => x.id === l.id); if (i < 0) layers.push(l); else if (lib) layers[i] = { ...layers[i], ...l }; }
  // 별지마다 빈 시트라도 (sheet_<별지 id> · 별지 이름) — 시트는 그 위에 무엇이 그려져야 생겼다. 보관함 · 좌표가 없는 문서 (실물 ①)는
  //   적 작전예상도 시트가 아예 없어 적 상황 편집 저장이 409 「적 작전예상도 (적 시트)가 없습니다」 로 막혔다 (사용자 2026-11-12 「적상황도 고장」)
  //   · 그림 칸 (kind picture — 전투편성표 같은 표 그림) 은 지도 시트가 아니라 뺀다
  const leaves = [];
  const walkS = (l, depth) => { for (const x of l || []) { if (depth && !(x.sheets || []).length && x.kind !== 'picture') leaves.push(x); walkS(x.sheets, depth + 1); } };
  walkS(bundle.manual_opord?.annexes, 0);
  for (const s of leaves) if (!layers.some((l) => l.id === 'sheet_' + s.id)) layers.push({ id: 'sheet_' + s.id, name: String(s.title || '별지').trim(), opacity: 1, visible: true });
  const br = P(taskOf(id).brief, {});
  // 적 편제: 문서를 새로 가져왔을 때 (name) 와 비어 있을 때만 — 다시 읽기 (geoRev 보충) 가 교관이 고친 나무를 덮지 않게
  //   + 주력 아래 교리 표준편제 (shared expandDoctrine — aetem doctrine_forest 와 같은 규칙, 사용자 2026-11-19)
  if (name || !(br.enemyOob?.length)) br.enemyOob = expandDoctrine(geo.enemy.oob);
  // 작전지역: 명령서 글의 「작전지역은 …을 연하는」 꼭짓점 (orderGeo.aoFromText) — 새 문서를 가져올 때와 비어 있을 때만 (교관이 「작전지역 편집」 으로 고친 것은 두기)
  //   → 아래 drawArea 가 이 고리로 구역 · 관심지역을 나눈다 (보관함 투명도가 있으면 그것이 먼저)
  if (!lib?.areas?.length && (name || !(br.aoManual?.length >= 3))) { const ao = aoFromText(bundle, bundle.geoText || []); if (ao) br.aoManual = ao; }
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), id);
  saveHq(taskOf(id), { ...bundle, drawing: { ...d, shapes, layers }, geoRev: GEO_REV }, name, false);
  return drawArea(id).catch((e) => console.error('drawArea', id, e.message));
}

// 가져오기 결과 (문제지 「명령서 읽기 결과」 창 — 사용자 2026-11-12 「업로드할 때 뭐가 더 필요한지 명확히 안내」): 항목마다
//   { label, ok: 'ok' | 'warn' | 'no', value, fix (직접 넣는 곳), tab (문제지 탭 0 명령 · 1 작전지역 · 2 적 상황) }
export function importReport(id, { figure = false, fig = null } = {}) {
  const t = taskOf(id), b = P(t.hq_bundle, {}), br = P(t.brief, {});
  const h = b.header || {}, nodes = b.manual_opord?.nodes || [];
  const top = ['상황', '임무', '실시', '지속지원', '지휘'].filter((k) => nodes.some((n) => String(n.title || '').replace(/\s/g, '').includes(k)));
  const filled = (s) => String(s || '').trim().length > 0;
  const ao = (b.drawing?.shapes || []).filter((x) => x.layer === 'ipb_ao' && x.type === 'polygon');
  const aoS = ao.find((x) => /작전지역/.test(x.label?.text || '')), aoiS = ao.find((x) => /관심지역/.test(x.label?.text || ''));
  const az = b.aoZones || {};
  // 문구 (사용자 2026-11-12): 창은 「항목 : 사유」 만 — value = 사유, fix '-' = 교관이 할 일 (빈 값 = 알림뿐이라 창에 안 나옴)
  const aoHow = !aoS ? '' : /^auto-lib/.test(aoS.id) ? '투명도 보관함' : aoS.id === 'auto-z-ao' ? '작전투명도 지경선 기준' : /^auto-fig/.test(aoS.id) ? '별지 그림 판독' : az.guess ? az.guess.note : '명령서 작전지역 문구 기준';
  const placed = (br.enemyUnits || []).filter((u) => Array.isArray(u.lnglat)).length;
  const row = (label, ok, value, fix, tab) => ({ label, ok, value: String(value).replace(/\s+/g, ' ').trim(), ...(fix ? { fix } : {}), ...(tab != null ? { tab } : {}) });
  const has = filled(h.issuing_unit) && filled(h.order_number);
  const imgs = Object.keys(b.sheetImages || {}).length;
  const lib = libraryFor(h);
  return [
    row('표제', has ? 'ok' : 'no', '발행 부대, 명령 번호를 문서에서 찾지 못함', '-', 0),
    row('본문 1~5항', top.length >= 5 ? 'ok' : 'no', ['상황', '임무', '실시', '지속지원', '지휘'].filter((k) => !top.includes(k)).join(', ') + ' 항을 문서에서 찾지 못함', '-', 0),
    row('임무', filled(br.mission) ? 'ok' : 'no', '문서에서 찾지 못함', '-', 0),
    row('지휘관 의도', filled(br.intent) ? 'ok' : 'no', '문서에서 찾지 못함', '-', 0),
    row('예하부대 과업', (br.units || []).length ? 'ok' : 'no', '문서에서 찾지 못함', '-', 0),
    row('적군', filled(br.enemy) ? 'ok' : 'no', '문서에서 찾지 못함', '-', 0),
    // 적 상황 글은 문서에서 채우지 않는다 — 교관이 직접 (사용자 2026-11-19)
    // 적 상황 글은 문제지가 자동으로 채운다 (2026-12-03 「자동 작성은 디폴트」) — 교관이 할 일이 아니므로 「직접 입력」 목록에 넣지 않는다
    //   (사용자 2026-12-03 「작전명령서 입력 완료 팝업에서 자동으로 작성되는 적 상황은 왜 포함돼?」)
    row('적 상황', 'ok', '자동 작성', '-', 2),
    row('우리 부대', filled(br.oursUnit) ? 'ok' : 'warn', '작전지역 지도 탭에서 선택 필요', '-', 0),
    row('적 부대 배치', placed ? 'ok' : 'no', '지도에 표시된 적 부대 없음', '-', 2),
    // 작전지역 · 관심지역은 우리 부대를 고른 뒤에 그린다 (hq/area.js) — 고르기 전에는 줄을 내지 않는다 (위 「우리 부대」 줄이 할 일을 말한다).
    //   전에는 막 가져온 뒤 늘 「지경선, 작전지역 좌표 없음」 이 떠 문제처럼 보였다 (사용자 2026-12-04 「아직 선택이 안되었으니. 저거 왜 나와」)
    ...(filled(br.oursUnit) ? [
      row('작전지역', !aoS ? 'no' : az.guess ? 'warn' : 'ok', aoS ? aoHow + ', 조정 필요' : '지경선, 작전지역 좌표 없음', '-', 1),
      // 관심지역은 작전지역을 넓혀 자동 — 작전지역이 있는데 없을 때만 알린다
      row('관심지역', aoiS || !aoS ? 'ok' : 'no', '작전지역은 있으나 관심지역 미작성', '-', 1)
    ] : []),
    row('별지 그림', imgs ? 'ok' : 'warn', '없음', '', null),
    row('투명도 보관함', lib ? 'ok' : 'warn', '해당 없음', '', null),
    // 도식 판독 (끝난 뒤 — 가져오기 완료는 도식까지, 사용자 2026-11-12 「도식까지 완료되어야 완료 아냐? 따로 처리하지마」)
    ...(fig?.state === 'failed' ? [row('도식', 'no', '지도에 맞추지 못함 (' + String(fig.error || '').slice(0, 60) + ')', '-', null)] : []),
    ...(fig?.state === 'done' ? (fig.report || []).filter((r) => !r.ok).map((r) => row(String(r.title || '별지 그림'), 'no', r.why || '지도에 맞추지 못함', '-', null)) : []),
    ...(fig?.state === 'done' && fig.taskOrg && !fig.taskOrg.ok ? [row('전투편성 그림', 'no', fig.taskOrg.why || '읽지 못함', '-', null)] : []),
  ];
}

// 작전명령 문서 가져오기: the file itself (raw body · ?name=파일명) — .json (작전계획 도구 bundle) as is · .pdf .hwp .hwpx .doc
// .docx .odt .rtf through py/import_order.py (LibreOffice → PDF → 본문 단락: the planning tool's parser). A document brings the
// order text · its 별지 그림 · and the 투명도 its coordinates give (orderGeo: 작전지역 · 적 상황 · 작전 · 화력 · 장애물 sheets, 적 편제 ·
// 적 부대 배치) — sheets drawn by hand stay, the ones an earlier document gave are replaced.
export const DOC_EXT = new Set(['.pdf', '.hwp', '.hwpx', '.doc', '.docx', '.odt', '.rtf']);
export async function parseDoc(buf, ext) {
  return (await cachedImport('document', { revision: importRevision(), ext, hash: digest(buf) }, () => parseDocUncached(buf, ext),
    { cacheable: (value) => Array.isArray(value?.nodes) })).value;
}
function parseDocUncached(buf, ext) {
  return new Promise((resolve, reject) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-doc-'));
    const file = path.join(dir, 'order' + ext);
    fs.writeFileSync(file, buf);
    const done = (e, v) => { fs.rm(dir, { recursive: true, force: true }, () => {}); e ? reject(e) : resolve(v); };
    runPython('import_order.py', [file], { timeout: 240000, maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
      let j = null;
      try { j = JSON.parse(String(stdout || '').trim().split('\n').pop()); } catch { /* below */ }
      if (j?.nodes) return done(null, j);
      if (j?.error) return done(new HttpError(422, j.error));
      done(new HttpError(500, err?.code === 'ENOENT' ? 'Python이 설치되어 있지 않아 문서를 읽을 수 없습니다' : '문서를 읽지 못했습니다'));
    });
  });
}
// 조각 올리기 (?upload=<id>&part=<i>&parts=<n>): 앞단 프록시 (Codespaces nginx · 학교 프록시) 가 큰 요청을 413 으로 막는다 — 화면이 1 MB 씩
// 나눠 보내고 여기서 모아 마지막 조각에서 한 번에 읽는다 (교관 2026-10-30 「요청에 실패했습니다 (HTTP 413 … nginx)」)
const UPLOADS = new Map(); // upload id → { parts: Buffer[], at }
export function gatherPart(req) {
  const id = String(req.query.upload || ''), parts = Number(req.query.parts), part = Number(req.query.part);
  if (!id) return req.body;
  if (!/^[\w-]{6,40}$/.test(id) || !(parts >= 1 && parts <= 64) || !(part >= 0 && part < parts)) throw new HttpError(400, '파일 조각이 올바르지 않습니다');
  for (const [k, v] of UPLOADS) if (Date.now() - v.at > 10 * 60000) UPLOADS.delete(k);
  const u = UPLOADS.get(id) || { parts: [], at: Date.now() };
  u.parts[part] = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0); u.at = Date.now();
  UPLOADS.set(id, u);
  if (part < parts - 1) return null;
  UPLOADS.delete(id);
  if (u.parts.length !== parts || u.parts.some((x) => !x)) throw new HttpError(400, '파일 조각이 빠졌습니다 · 다시 올려 주세요');
  return Buffer.concat(u.parts);
}
