// 서버를 켤 때 한 번 (index.js): 예전에 저장된 상급부대 계획을 지금 모양으로 맞춘다 — 이미 맞춘 과제는 그대로 지나간다
import { all, run, J, P } from '../db.js';
import { expandDoctrine } from '../../../shared/orbatDoctrine.js';
import { checkBundle, briefOf, mergeBrief, SEED_NO } from './bundle.js';
import { syncOrderText } from './store.js';
import { GEO_REV, readOrderGeo } from './importDoc.js';
import { figureEnabled } from './figureRead.js';
import { figureJob } from './figures.js';
import { enemySheetsOf, enemyFromDrawing } from './orderGeo.js';

export function runHqStartupFixes() {
  // tasks that got their 상급부대 계획 before the 문제지 핵심 항목 existed: fill them once from the order
  for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND (brief IS NULL OR brief = '{}')")) {
    const b = P(t.hq_bundle, null);
    if (b) run('UPDATE tasks SET brief = ? WHERE id = ?', J(mergeBrief({}, briefOf(b))), t.id);
  }
  // tasks whose order (문제지) predates syncOrderText: their 2·4·5단계 text follows the order (open ones only where it was empty)
  for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND (status IN ('draft', 'scheduled') OR TRIM(hq_order) = '')")) {
    const b = P(t.hq_bundle, null);
    if (b?.manual_opord?.nodes?.length) syncOrderText(t.id, b);
  }
  // 적 부대 표 (brief.enemyUnits) 가 비었는데 적 시트에 적 부호가 있는 과제 — 보관함 복사 · 샘플이 묶음을 UPDATE 로만 넣어 표가 비었다
  //   (문제지 검수 2026-11-12 A1) · 한 번 채운다 (빈 경우만)
  for (const t of all('SELECT id, hq_bundle, brief FROM tasks WHERE hq_bundle IS NOT NULL')) {
    const b = P(t.hq_bundle, null), br = P(t.brief, {});
    if (!b?.drawing || (br.enemyUnits || []).length) continue;
    const ids = new Set((b.drawing.layers || []).map((l) => l.id));
    const marked = (br.enemySheets || []).filter((x) => ids.has(x));
    const sheets = marked.length ? marked : enemySheetsOf(b);
    const units = enemyFromDrawing(b.drawing, sheets);
    if (!units.length) continue;
    br.enemyUnits = [...units, ...(Array.isArray(br.enemyUnplaced) ? br.enemyUnplaced : [])];
    if (!marked.length) br.enemySheets = sheets;
    run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  }
  // 예하부대 이름에 과업이 붙은 것 (「3중대 3소대 : 대대 기동타격대로 …」 — briefOf 가 콜론에서 나누기 전에 읽은 과제): 한 번 나눈다 · 우리 부대도
  const split = (s) => String(s || '').match(/^([^:：.]{1,40}?)\s*[:：]\s*([\s\S]*)$/);
  for (const t of all("SELECT id, brief FROM tasks WHERE brief LIKE '%\"units\"%'")) {
    const br = P(t.brief, {});
    if (!Array.isArray(br.units) || !br.units.some((u) => split(u?.unit))) continue;
    br.units = br.units.map((u) => { const m = split(u?.unit); return m ? { ...u, unit: m[1].trim(), text: [m[2].trim(), u.text].filter(Boolean).join('\n') } : u; });
    const o = split(br.oursUnit);
    if (o) br.oursUnit = o[1].trim();
    run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  }
  // 적 부대 이름이 aetem 내부 번호 (「RTP01」) 인 과제: 부호의 병과 · 제대 이름으로 한 번 다시 (orderGeo.enemyFromDrawing)
  for (const t of all("SELECT id, hq_bundle, brief FROM tasks WHERE hq_bundle IS NOT NULL AND brief LIKE '%\"unit\":\"RTP%'")) {
    const b = P(t.hq_bundle, null), br = P(t.brief, {});
    if (!b?.drawing) continue;
    const ids = new Set((b.drawing.layers || []).map((l) => l.id));
    const marked = (br.enemySheets || []).filter((x) => ids.has(x));
    br.enemyUnits = [...enemyFromDrawing(b.drawing, marked.length ? marked : enemySheetsOf(b)), ...(Array.isArray(br.enemyUnplaced) ? br.enemyUnplaced : [])];
    run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  }
  // 그림에서 읽은 전투편성표의 작업 표지 제목 「전투편성표(판독 — 확인 필요)」 → 「전투편성표」 (한 번: 제목이 그런 표만)
  for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle LIKE '%판독 — 확인 필요%'")) {
    const b = P(t.hq_bundle, null);
    const bl = b?.manual_opord?.annexDocRich?.content;
    if (!Array.isArray(bl)) continue;
    let n = 0;
    for (const x of bl) if (x.type === 'table' && /^전투편성표\s*\(판독/.test(String(x.attrs?.title || ''))) { x.attrs = { ...x.attrs, title: '전투편성표', read: true }; n++; }
    if (n) run('UPDATE tasks SET hq_bundle = ? WHERE id = ?', J(b), t.id);
  }
  // 적 편제 = 명령서의 적 + 주력 아래 교리 표준편제 (aetem doctrine_forest — 사용자 2026-11-19 「교리에 나오는 적 편제를 넣는거 아냐?」).
  //   예전 (2026-10-28 「적 상황에 왜 교리 표시하는겨」) 에 뺀 교리 줄을 출제 중 · 공개 예정 과제에 한 번 다시 채운다 (brief.oobDoctrineV2) — 교리 줄이 이미 있으면 그대로
  for (const t of all("SELECT id, brief FROM tasks WHERE status IN ('draft', 'scheduled')")) {
    const br = P(t.brief, {});
    if (br.oobDoctrineV2 || !Array.isArray(br.enemyOob) || !br.enemyOob.length) continue;
    br.enemyOob = expandDoctrine(br.enemyOob);
    br.oobDoctrineV2 = true;
    run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  }
  // 상급부대 명령 묶음은 있는데 명령 번호가 예시값 (「[연대] 작전명령 제n호」) 그대로인 과제: 묶음 이름으로 (1단계 카드 ↔ 문제지 일치)
  for (const t of all('SELECT id, hq_meta, hq_order_no FROM tasks WHERE hq_meta IS NOT NULL')) {
    const m = P(t.hq_meta, {});
    const cur = String(t.hq_order_no || '').trim();
    if (m.header?.order_number || !m.name || (cur && !SEED_NO.test(cur))) continue;
    run('UPDATE tasks SET hq_order_no = ? WHERE id = ?', String(m.name).slice(0, 60), t.id);
  }
  // orders read with an older orderGeo (draft · scheduled): read their coordinates again — 별지 투명도 · 적 편제 · 작전지역
  for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND status IN ('draft', 'scheduled')")) {
    const b = P(t.hq_bundle, null);
    if (!b?.manual_opord?.nodes?.length || b.geoRev === GEO_REV) continue;
    if (!JSON.stringify(b.drawing || {}).includes('"auto')) continue;
    try { readOrderGeo(t.id, checkBundle(b)); } catch (e) { console.error('orderGeo', t.id, e.message); }
    // 그림 판독을 한 적 있으면 (예전 판으로) 다시 판독 — 펜 선 · 대대 구역 · 적 편제 트리
    if (figureEnabled && b.sheetImages && b.geoAuto?.length) figureJob(t.id);
  }
}
