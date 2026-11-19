// 과제의 상급부대 계획 저장 (tasks.hq_bundle · hq_meta · hq_show) 과 별지 그림 파일 (data/hqimg/<task>/<sheet>.jpg)
import fs from 'node:fs';
import path from 'node:path';
import { all, run, J, P, DATA_DIR } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf, isBeforeOpen, changedTask } from '../tasks/model.js';
import { enemyFromDrawing, enemySheetsOf } from './orderGeo.js';
import { checkBundle, briefOf, orderText, mergeBrief, briefFromOrder, metaOf, bundleFromText, SEED_NO } from './bundle.js';

export const hqEditable = (t) => { if (!isBeforeOpen(t)) throw new HttpError(409, '공개된 과제의 상급부대 계획은 바꿀 수 없습니다'); };

// 별지 그림: data/hqimg/<task>/<sheetId>.jpg — written on import (base64 JPEG from py/import_order.py), the index (sheetId →
// revision) goes into the bundle; served to whoever may read the order (GET /tasks/:id/hq/img/:sheet)
export const imgDir = (taskId) => path.join(DATA_DIR, 'hqimg', String(Number(taskId)));
export function saveSheetImages(taskId, images) {
  if (!images || !Object.keys(images).length) return null;
  const dir = imgDir(taskId);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const rev = Date.now().toString(36), out = {};
  for (const [sid, b64] of Object.entries(images)) {
    if (!/^[\w-]{1,40}$/.test(sid) || typeof b64 !== 'string') continue;
    fs.writeFileSync(path.join(dir, sid + '.jpg'), Buffer.from(b64, 'base64'));
    out[sid] = rev;
  }
  return out;
}

// 적 상황 글 (enemy_info) 은 명령서에서 채우지 않는다 — 교관이 문제지 「적 상황 · 정보」 에 직접 쓴다
//   (사용자 2026-11-19 「적 상황은 빈 칸으로 놔둬야 할 것 같다. AI나 파싱으로 해결 못함」 → 「적 상황 텍스트 필드만」)
export function syncOrderText(id, b) {
  run('UPDATE tasks SET hq_order = ? WHERE id = ?', orderText(b), id);
}
// store a task's 상급부대 계획 (문제지): the bundle · its sheets (학생 공개 kept across saves) · 번호 · 지역 from the 표제 ·
// the 핵심 항목 it carries (empty ones only)
// keep: 'drawing' — replace the order text only (작전명령서 편집기) · 'order' — the 투명도 only (투명도 편집기): each editor
// saves without overwriting what the other one changed in the meantime
export function saveHq(t, raw, name, mergeDrawn = true, keep = null) {
  const b = checkBundle(raw);
  const stored = P(t.hq_bundle, null);
  if (stored && keep === 'drawing') b.drawing = checkBundle(stored).drawing;
  if (stored && keep === 'order') { b.manual_opord = stored.manual_opord || b.manual_opord; if (stored.header) b.header = stored.header; }
  if (stored?.sheetImages && !b.sheetImages && keep) b.sheetImages = stored.sheetImages;
  if (stored?.sheetGeo && !b.sheetGeo && keep) b.sheetGeo = stored.sheetGeo;
  // what the editors do not send: 좌표 읽기용 글 · 읽은 판 · 판독이 맞춘 그림
  if (keep) for (const k of ['geoText', 'geoRev', 'geoAuto', 'sectors', 'aoZones']) if (stored?.[k] !== undefined && b[k] === undefined) b[k] = stored[k];
  // an order imported onto 투명도 drawn without one (문제지 › 투명도 편집): the drawn sheets stay next to the order's
  const was = P(t.hq_bundle, null);
  if (mergeDrawn && was && !was.manual_opord?.nodes?.length && b.manual_opord.nodes.length && was.drawing?.shapes?.length) {
    const ids = new Set(b.drawing.layers.map((l) => l.id));
    b.drawing.layers = [...b.drawing.layers, ...was.drawing.layers.filter((l) => !ids.has(l.id))];
    b.drawing.shapes = [...b.drawing.shapes, ...was.drawing.shapes];
  }
  const meta = metaOf(b, String(name || P(t.hq_meta, {})?.name || '상급부대 계획').slice(0, 120));
  // 투명도 are the order's 별지: every sheet with something drawn is the students' (no separate 공개 choice)
  const show = meta.layers.filter((l) => l.count > 0).map((l) => l.id);
  run('UPDATE tasks SET hq_bundle = ?, hq_meta = ?, hq_show = ? WHERE id = ?', J(b), J(meta), J(show), t.id);
  // the order's 표제 is the task's 상급부대 계획 · 명령 번호 and 도엽 · 축척 (what students see in 1단계)
  const h = b.header || {};
  // 표제가 없는 묶음 (그림 투명도만 · 옛 변환) 은 묶음 이름이 곧 명령 이름 — 예시값 (「[연대] 작전명령 제n호」) 이나 빈 칸이면 그것으로
  // (교관 2026-10-29: 1단계 카드의 명령 번호가 문제지의 명령과 달랐다)
  const cur = String(t.hq_order_no || '').trim();
  const no = [h.issuing_unit, h.order_number].filter(Boolean).join(' ') || (!cur || SEED_NO.test(cur) ? meta.name : '');
  if (no) run('UPDATE tasks SET hq_order_no = ? WHERE id = ?', no.slice(0, 60), t.id);
  if (h.map_ref) run('UPDATE tasks SET area = ? WHERE id = ?', h.map_ref.slice(0, 80), t.id);
  const br = b.manual_opord.nodes.length ? briefFromOrder(P(t.brief, {}), briefOf(b)) : mergeBrief(P(t.brief, {}), briefOf(b));
  // 우리 부대를 안 골랐으면: 과제의 작전 부대 (「제1대대」 「1대대」) 와 같은 예하부대가 있으면 그것 (사용자 2026-11-12 배포 점검 「미입력」)
  if (!String(br.oursUnit || '').trim() && Array.isArray(br.units)) {
    const k = (s) => String(s || '').replace(/\s/g, '').replace(/^제/, '');
    const mine = k(t.unit);
    const hit = mine && br.units.find((u) => k(u.unit) === mine);
    if (hit) br.oursUnit = hit.unit;
  }
  // 적 상황분석 (적 부대 배치) = the 적 부호 on the 적 작전예상도 (적상황도) — the sheets the instructor marked, or the ones named 적…
  const ids = new Set(b.drawing.layers.map((l) => l.id));
  const marked = (br.enemySheets || []).filter((x) => ids.has(x));
  const sheets = marked.length ? marked : enemySheetsOf(b);
  br.enemyUnits = [...enemyFromDrawing(b.drawing, sheets), ...(Array.isArray(br.enemyUnplaced) ? br.enemyUnplaced : [])];
  if (!marked.length) br.enemySheets = sheets;
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  // the same order behind every 단계: 2단계 임무분석 · 5단계 명령 · 4단계 적 방책 read these texts
  if (b.manual_opord.nodes.length) syncOrderText(t.id, b);
  changedTask(t);
}
// 서버를 켤 때 한 번: 예전 글 문제지만 있는 과제 → 작전명령서 묶음 (교관 출제 화면 · 학생 문제지가 같은 명령서를 본다). 우리 부대 = 귀 대대
export function upgradePlainOrders() {
  for (const t of all("SELECT * FROM tasks WHERE hq_bundle IS NULL AND TRIM(hq_order) <> ''")) {
    const r = bundleFromText(t.hq_order, { orderNo: t.hq_order_no, area: t.area });
    if (!r) continue;
    if (r.ours) { const br = P(t.brief, {}); if (!br.oursUnit) run('UPDATE tasks SET brief = ? WHERE id = ?', J({ ...br, oursUnit: r.ours }), t.id); }
    saveHq(taskOf(t.id), r.bundle, t.hq_order_no || '상급부대 작전명령', false);
  }
}
