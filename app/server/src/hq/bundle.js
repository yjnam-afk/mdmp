// 상급부대 계획 묶음 (oplan-bundle/1 — 작전계획 도구가 내보내는 파일: 작전명령 기본문 · 부록 · 투명도) 의 모양만 다룬다 (DB 없음):
//   검사 · 정리 (checkBundle) · 문제지 핵심 항목 (briefOf) · 한 줄 글 (orderText) · 예전 글 문제지 → 묶음 (bundleFromText) · 요약 (metaOf)
//   manual_opord { nodes (1 상황 … 5 지휘 및 통신), annexes, annexDocRich } · drawing { shapes [lng,lat], layers = 투명도 sheets }
import { HttpError } from '../http.js';

const MAX_SHAPES = 5000;
export const SEED_NO = /^\[연대\]\s*작전명령\s*제\s*\d*\s*호$/; // seed.js 의 예시 명령 번호
// accepted: the oplan-bundle export · the same without "format" · a bundle wrapped in { bundle } / { data } · a 투명도 file alone
// ({ shapes, layers }, overlay JSON) — anything else is refused with the keys that were found
// 별지 그림 지도 맞춤: { sheetId: { corners: [[lng, lat] × 4 — 왼위 · 오른위 · 오른아래 · 왼아래], opacity } }
export const okLL = (p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
export const geoOne = (g) => (g && Array.isArray(g.corners) && g.corners.length === 4 && g.corners.every(okLL) ? { corners: g.corners.map((p) => [+p[0], +p[1]]), opacity: Math.min(1, Math.max(0.1, Number(g.opacity) || 0.75)) } : null);
function geoIndex(x) {
  if (!x || typeof x !== 'object') return null;
  const out = Object.fromEntries(Object.entries(x).filter(([k]) => /^[\w-]{1,40}$/.test(k)).map(([k, v]) => [k, geoOne(v)]).filter(([, v]) => v).slice(0, 100));
  return Object.keys(out).length ? out : null;
}
export function checkBundle(raw) {
  let b = raw;
  if (b && typeof b === 'object' && !b.manual_opord && !b.drawing && !Array.isArray(b.shapes)) b = b.bundle || b.data || b.oplan || b;
  if (b && typeof b === 'object' && !b.manual_opord && !b.drawing && Array.isArray(b.shapes)) b = { format: 'oplan-bundle/1', kind: 'overlay', manual_opord: { nodes: [] }, drawing: b };
  if (!b || typeof b !== 'object' || Array.isArray(b) || (!b.manual_opord && !b.drawing)) {
    const keys = b && typeof b === 'object' ? Object.keys(b).slice(0, 6).join(', ') : typeof b;
    throw new HttpError(400, `작전계획 파일이 아닙니다 · 작전명령(manual_opord)이나 투명도(drawing)가 없습니다 (파일 항목: ${keys || '없음'})`);
  }
  const o = b.manual_opord && Array.isArray(b.manual_opord.nodes) ? b.manual_opord : { nodes: [] }, d = b.drawing;
  if (d && (!Array.isArray(d.shapes) || d.shapes.length > MAX_SHAPES)) throw new HttpError(400, '투명도 개체가 올바르지 않습니다');
  const pt = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  for (const s of d?.shapes || []) if (!s || typeof s.id !== 'string' || typeof s.type !== 'string' || !Array.isArray(s.points) || !s.points.every(pt)) throw new HttpError(400, '투명도 개체 좌표가 올바르지 않습니다');
  // every shape on a listed sheet (shapes without one, or on an unknown one, go to a 「투명도」 sheet)
  let layers = Array.isArray(d?.layers) ? d.layers.filter((l) => l && typeof l.id === 'string') : [];
  const ids = new Set(layers.map((l) => l.id));
  const shapes = (d?.shapes || []).map((x) => (x.layer && ids.has(x.layer) ? x : { ...x, layer: 'layer_default' }));
  if (shapes.some((x) => x.layer === 'layer_default') && !ids.has('layer_default')) layers = [...layers, { id: 'layer_default', name: '투명도', visible: true, opacity: 1 }];
  // 표제 (명령 번호 · 발령 부대 · 발령 위치 · 일시 · 작전명 · 참조 지도 · 구두 명령 변경 · 관련근거) — strings only
  const H = ['classification', 'order_number', 'issuing_unit', 'location', 'dtg', 'operation_name', 'map_ref', 'map_corners', 'oral_change', 'references'];
  const header = b.header && typeof b.header === 'object' ? Object.fromEntries(H.filter((k) => typeof b.header[k] === 'string' && b.header[k].trim()).map((k) => [k, b.header[k].trim().slice(0, 300)])) : null;
  // 별지 그림 (문서에서 가져온 그림 · data/hqimg/<task>/<sheet>.jpg): { sheetId: revision }
  const sheetImages = b.sheetImages && typeof b.sheetImages === 'object' ? Object.fromEntries(Object.entries(b.sheetImages).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && (typeof v === 'string' || typeof v === 'number')).slice(0, 100)) : null;
  const sheetGeo = geoIndex(b.sheetGeo);
  // 좌표 읽기용 문서 글 (표 포함 · import_order geoText) and the orderGeo version it was read with — reading again needs them
  const geoText = Array.isArray(b.geoText) ? b.geoText.filter((x) => Array.isArray(x) && x.length === 2).slice(0, 400).map((x) => x.map((v) => String(v).slice(0, 4000))) : null;
  const geoRev = Number.isInteger(b.geoRev) ? b.geoRev : null;
  // 그림 판독 (figureRead)이 맞춘 별지 그림 — 교관이 손으로 맞추면 빠진다 (그 맞춤은 다시 판독해도 그대로)
  const geoAuto = Array.isArray(b.geoAuto) ? b.geoAuto.filter((x) => sheetGeo?.[x]).slice(0, 100) : null;
  // 대대 작전지역 · 관심지역 (그림 판독: 작전투명도의 지경선) — [{ unit, ao, aoi }]
  const ring = (r) => Array.isArray(r) && r.length >= 3 && r.length <= 400 && r.every(okLL);
  const sectors = Array.isArray(b.sectors) ? b.sectors.filter((x) => x && typeof x.unit === 'string' && ring(x.ao)).slice(0, 12).map((x) => ({ unit: x.unit.slice(0, 40), ao: x.ao })) : null;
  return { format: b.format || 'oplan-bundle/1', kind: b.kind || null, exported_at: b.exported_at || null, ...(header && Object.keys(header).length ? { header } : {}), manual_opord: o, drawing: { overlay_id: d?.overlay_id || 'hq', shapes, layers }, ...(sheetImages && Object.keys(sheetImages).length ? { sheetImages } : {}), ...(sheetGeo ? { sheetGeo } : {}), ...(geoText?.length ? { geoText } : {}), ...(geoRev ? { geoRev } : {}), ...(geoAuto?.length ? { geoAuto } : {}), ...(sectors?.length ? { sectors } : {}), ...(b.aoZones && typeof b.aoZones === 'object' && JSON.stringify(b.aoZones).length < 20000 ? { aoZones: b.aoZones } : {}) };
}
// 문제지 핵심 항목 from the order's 기본문 (node ids / slots of the planning tool): 1 상황 가 적군 · 나 우군 · 2 임무 ·
// 3 실시 의도 · 작전개념 · 예하부대 과업 (each unit) · 협조지시
// py/opord/body_paragraphs.py DEFAULT_NODE_TEXT 와 같은 기본 글자
const STUB_TEXT = new Set(['적군', '적 가능성 높은 방책', '아군', '상급부대 의도', '아군 정보', '배속 및 파견', '가정', '지휘관 의도', '작전 목적', '최종상태', '작전개념', '예하부대 과업', '협조지시', '지휘', '통신']);
export function briefOf(b) {
  const all = []; const walk = (ns) => { for (const n of ns || []) { all.push(n); walk(n.children); } }; walk(b.manual_opord?.nodes);
  const find = (...ks) => all.find((n) => ks.includes(n.id) || ks.includes(n.slot));
  // 원문에 없어 뼈대가 채운 빈 칸 (본문 = 기본 글자 「작전 목적」 「아군 정보」 …, 아래 없음) 은 핵심 항목에 넣지 않는다
  const stub = (c) => !/^pdf/.test(c.id || '') && STUB_TEXT.has(String(c.body || '').trim()) && !(c.children || []).length;
  const text = (n) => { if (!n) return ''; const out = []; const go = (x, d) => { for (const c of x.children || []) { if (stub(c)) continue; const t = String(c.body || c.title || '').trim(); if (t) out.push('  '.repeat(d) + t); go(c, d + 1); } }; go(n, 0); return out.join('\n').slice(0, 8000); };
  const own = (n) => String(n?.body || '').trim();
  // 칸 본문 + 아래 글 — 본문 머리말 (「적군.」 「대대장의 의도.」) 은 빼고, 머리말뿐이면 아래 글만
  const whole = (n, head) => { if (!n || stub(n)) return ''; const b = own(n).replace(head, '').trim(); return [b, text(n)].filter(Boolean).join('\n'); };
  const tasks = find('exec-tasks');
  // 「3중대 3소대 : 대대 기동타격대로 운용한다.」 처럼 한 줄에 부대 · 과업 — 부대 이름은 콜론 앞 (짧을 때), 뒤는 과업 (사용자 2026-11-12 「우리 대대는 잘못 파싱도」)
  const units = (tasks?.children || []).map((u) => {
    const head = String(u.body || u.title || '').trim();
    const m = head.match(/^([^:：.]{1,40}?)\s*[:：]\s*([\s\S]*)$/);
    return m ? { unit: m[1].trim(), text: [m[2].trim(), text(u)].filter(Boolean).join('\n') } : { unit: head.replace(/[.:：]\s*$/, ''), text: text(u) };
  }).filter((u) => u.unit).slice(0, 30);
  // 의도 뒤에 형제로 적힌 「주요과업 · 핵심과업 · 최종상태 · 목적」 (미군식 3.a 의도 / 3.b 주요과업 / 3.c 최종상태) 도 의도
  const intentN = find('exec-intent');
  const execN = (b.manual_opord?.nodes || []).find((n) => (n.children || []).includes(intentN));
  const extra = [];
  if (execN) for (const s of execN.children.slice(execN.children.indexOf(intentN) + 1)) { if (s.slot) break; if (/^(?:주요\s*과업|핵심\s*과업|최종\s*상태|작전\s*목적|목적)/.test(own(s))) extra.push(whole(s, /^$/)); }
  return {
    enemy: whole(find('sit-enemy', 'enemy_situation'), /^적\s*(?:군|상황)?\s*[.:]?\s*/), friendly: whole(find('sit-friendly'), /^(?:아군|우군)\s*[.:]?\s*/),
    mission: own(find('mission')) || text(find('mission')),
    intent: [whole(intentN, /^\S*\s*의도\s*[.:]?\s*/), ...extra, whole(find('exec-concept'), /^작전\s*개념\s*[.:]?\s*/)].filter(Boolean).join('\n\n'),
    coord: text(find('exec-coord')), units
  };
}
// the order as the one-line-per-항 text the student 2·5단계 read (task.hqOrder): "1. 상황 — 가. 적군: … 나. 아군: …"
const SUB = '가나다라마바사아자차카타파하';
export function orderText(b) {
  const flat = (n) => { const out = []; const go = (x) => { for (const c of x.children || []) { const s = String(c.body || c.title || '').trim(); if (s) out.push(s); go(c); } }; go(n); return out.join(' ').replace(/\s+/g, ' '); };
  return (b.manual_opord?.nodes || []).map((n, i) => {
    const kids = (n.children || []).map((c, j) => { const head = String(c.body || c.title || '').trim(); const body = flat(c); return `${SUB[j] || ''}. ${head}${body ? ': ' + body : ''}`; });
    const body = [String(n.body || '').trim(), ...kids].filter(Boolean).join(' ');
    return `${i + 1}. ${String(n.title || '').trim() || '항'} — ${body}`;
  }).join('\n').slice(0, 20000);
}
// terrain · weather = 작전환경 영향 (IPB 2 — 지형 OAKOC · 기상): 교관이 문제지에 주는 선택 자료 (사용자 2026-12-03 — 학생 과업 · 채점 아님)
export const BRIEF_KEYS = ['enemy', 'friendly', 'mission', 'intent', 'ours', 'oursUnit', 'coord', 'aoiKm', 'terrain', 'weather'];
// fill the empty 핵심 항목 only (what the instructor wrote stays)
export const mergeBrief = (cur, from) => { const o = { ...cur }; for (const k of BRIEF_KEYS) if (!String(o[k] || '').trim() && from[k]) o[k] = from[k]; if (from.units?.length) o.units = from.units; if (from.enemyOob?.length) o.enemyOob = from.enemyOob; return o; };
// an order with text (작전명령서 편집기 · 문서): the 핵심 항목 students read are the order's — 우리 부대 · 적 투명도 choices stay
const DERIVED = ['enemy', 'friendly', 'mission', 'intent', 'coord'];
export const briefFromOrder = (cur, from) => {
  const o = { ...cur };
  for (const k of DERIVED) o[k] = from[k] || '';
  o.units = from.units || [];
  const u = o.units.find((x) => x.unit && x.unit === o.oursUnit);
  o.ours = u ? u.text : '';
  return o;
};
export const metaOf = (b, name) => {
  const count = (id) => b.drawing.shapes.filter((s) => s.layer === id).length;
  const enemy = JSON.stringify(b.manual_opord.nodes).includes('"enemy_situation"');
  return { name, kind: b.kind, exportedAt: b.exported_at, savedAt: new Date().toISOString(), header: b.header || null, hasOrder: b.manual_opord.nodes.length > 0, layers: b.drawing.layers.map((l) => ({ id: l.id, name: l.name || '투명도', count: count(l.id) })), enemy };
};
// 예전 문제지 (글 한 덩어리 tasks.hq_order — 「1. 상황 — 가. 적: … 나. 우군: …」 다섯 줄) → 작전명령서 묶음 (교관 2026-10-30 「학생 화면 문제지를
// 교관에서 수정한 것으로 — 다 과거꺼야」). 글은 그대로 칸만 나눈다: 항 (1 ~ 5) · 소항 (가 · 나 · 다) · 문장 / 「 · 」 · (1) (2) 줄.
const LEAF = (pre, list) => list.map((x, i) => ({ id: `${pre}-${i + 1}`, title: '', body: x, children: [] }));
const sentences = (t) => String(t || '').split(/(?<=다\.)\s+/).map((x) => x.trim()).filter(Boolean);
const dots = (t) => String(t || '').replace(/\.\s*$/, '').split(/\s+·\s+/).map((x) => x.trim()).filter(Boolean);
export function bundleFromText(text, { orderNo = '', area = '' } = {}) {
  const sec = {};
  for (const line of String(text || '').split('\n')) { const m = /^\s*(\d)\.\s*([^—]+?)\s*—\s*(.*)$/.exec(line); if (m) sec[m[1]] = m[3].trim(); }
  if (!Object.keys(sec).length) return null;
  const subs = (t) => { const o = []; const re = /(?:^|\s)([가-하])\.\s*([^:：]+?)\s*[:：]\s*/g; let m, last = null; while ((m = re.exec(t))) { if (last) last.text = t.slice(last.end, m.index).trim(); last = { head: m[2].trim(), end: re.lastIndex }; o.push(last); } if (last) last.text = t.slice(last.end).trim(); return o; };
  const find = (list, re) => list.find((x) => re.test(x.head));
  const s1 = subs(sec[1] || ''), s3 = subs(sec[3] || '');
  const enemy = find(s1, /^적/), own = find(s1, /^(우군|아군)/), attach = find(s1, /배속/);
  const concept = find(s3, /작전개념/), tasks = find(s3, /과업/), coord = find(s3, /협조/);
  // 예하부대 과업: 「귀 대대」 (작전개념의 「1대대(귀 대대)」 이름) 의 (1) (2) … · 작전개념에서 과업이 적힌 다른 대대 (「2대대는 … 고착한다」)
  const ours = (/(\S*대대)\s*\(귀 대대\)/.exec(concept?.text || '') || [])[1] || '귀 대대';
  const items = String(tasks?.text || '').split(/\s*\(\d+\)\s*/).map((x) => x.replace(/\.\s*$/, '').trim()).filter(Boolean);
  const others = [...String(concept?.text || '').matchAll(/(?:^|[\s,])(\d+대대)는\s+([^.]+?다)\./g)].filter((m) => m[1] !== ours).map((m) => [m[1], m[2]]);
  const nodes = [
    { id: 'sit', title: '상황', body: '', children: [
      { id: 'sit-enemy', title: '', body: '적군', slot: 'enemy_situation', children: LEAF('enemy', sentences(enemy?.text)) },
      { id: 'sit-friendly', title: '', body: '아군', children: [{ id: 'sit-friendly-info', title: '', body: '아군정보', slot: 'adjacent', children: LEAF('own', sentences(own?.text)) }] },
      { id: 'sit-attach', title: '', body: '배속 및 파견', slot: 'attachments', children: LEAF('attach', sentences(attach?.text)) }] },
    { id: 'mission', title: '임무', body: String(sec[2] || '').trim(), slot: 'mission', children: [] },
    { id: 'exec', title: '실시', body: '', children: [
      { id: 'exec-concept', title: '', body: '작전개념', slot: 'concept', children: LEAF('concept', sentences(concept?.text)) },
      { id: 'exec-tasks', title: '', body: '예하부대 과업', slot: 'sub_tasks', children: [
        ...(items.length ? [{ id: 'task-1', title: '', body: ours, children: LEAF('task-1', items) }] : []),
        ...others.map(([u, t], i) => ({ id: `task-${i + 2}`, title: '', body: u, children: LEAF(`task-${i + 2}`, [t]) }))] },
      { id: 'exec-coord', title: '', body: '협조지시', slot: 'coord', children: LEAF('coord', dots(coord?.text)) }] },
    { id: 'sustain', title: '지속지원', body: '', slot: 'sustainment', children: LEAF('sustain', dots(sec[4])) },
    { id: 'signal', title: '지휘 및 통신', body: '', children: [{ id: 'sig-cmd', title: '', body: '지휘', slot: 'command_signal', children: LEAF('cmd', dots(sec[5])) }] }
  ];
  const no = /^(\[[^\]]+\]|\S+)\s+(.+)$/.exec(String(orderNo || '').trim());
  const header = { ...(no ? { issuing_unit: no[1], order_number: no[2] } : {}), ...(String(area || '').trim() ? { map_ref: String(area).trim() } : {}) };
  return { ours: items.length ? ours : '', bundle: { format: 'oplan-bundle/1', kind: 'own', ...(Object.keys(header).length ? { header } : {}), manual_opord: { nodes }, drawing: { shapes: [], layers: [] } } };
}
