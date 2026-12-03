// 문제지 「지형분석」 탭의 표 (종합 · 관측·사계 · 은폐·엄폐 · 장애물 · 중요지형지물) — 행 만들기 · 합치기 · AI 응답 읽기 (순수 함수 · 서버와 화면이 같이 쓴다 — server test/terrainRows.test.js).
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」 「지도도 지도지만 나는 서식 영역도 문제야」 「메모는 왜 있는거지?」
//    「제대로 ipb 해주고 가독력도 올려주고」 「지형분석은 아직 갈길이 멀다」)
//   표 한 행 = { id, k (op 관측소 후보 · rt 접근로 · bn 애로지역 · x 그 밖), src (auto 분석 · ord 명령서 서술 · hand 교관), loc (위치), an (분석), blue · red · use (아군 영향 · 적 영향 · 활용), ll?, out? (작전지역 밖), ed? [교관이 고친 칸] }
//   「분석」 은 aetem 숫자로 만든 정해진 글 (지어내지 않는다) · 「아군 영향 · 적 영향 · 활용」 은 사내 AI 가 빈 칸에만 · 교관이 고친 칸 (ed) 은 다시 분석해도 남는다.
export const ROWS_V = 3;                       // 저장된 분석 (an.rv) 이 이 모양이 아니면 화면이 다시 분석한다
export const TB_TABS = ['O', 'C', 'Ob'];
export const TB_DET = ['loc', 'an'];           // 분석이 다시 쓰는 칸
export const TB_LLM = ['blue', 'red', 'use'];  // 사내 AI 가 채우는 칸
export const KT_DET = ['name', 'note', 'ctl', 'mgrs', 'll'];
export const KT_LLM = ['blue', 'red'];
export const S_KEYS = ['O', 'C', 'Ob', 'K', 'A'];
export const S_NAMES = { O: '관측·사계', C: '은폐·엄폐', Ob: '장애물', K: '중요지형지물', A: '접근로' };
export const CELL_MAX = 40;                    // AI 가 쓰는 칸의 길이 (사용자 2026-12-03 가독 — 말줄임 대신 짧게 쓰게 한다)

const num = (x) => typeof x === 'number' && Number.isFinite(x);
const isLL = (p) => Array.isArray(p) && p.length >= 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const str = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const km1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const R = 6371.0088, D2R = Math.PI / 180;
export const kmBetween = (a, b) => 2 * R * Math.asin(Math.sqrt(Math.sin((b[1] - a[1]) * D2R / 2) ** 2 + Math.cos(a[1] * D2R) * Math.cos(b[1] * D2R) * Math.sin((b[0] - a[0]) * D2R / 2) ** 2));
export function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// 점에서 선까지 km (선분마다 — 평면 근사 · 수 km 안에서 충분하다)
export function kmToLine(p, pts) {
  if (!isLL(p) || !Array.isArray(pts) || !pts.length) return Infinity;
  const k = Math.cos(p[1] * D2R) * 111.32, ky = 110.57;
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[i + 1] || a;
    const ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * ky, bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
const ringOk = (r) => Array.isArray(r) && r.filter(isLL).length >= 3;
const outOf = (p, ring) => (ringOk(ring) && !inRing(p, ring) ? { out: 1 } : {});

// 지형명: 이름 없는 봉우리 = 「752고지」 (사용자 2026-12-03 — 「무명고지 (752 m)」 대신) · 이름이 「691고지」 꼴이면 그대로 · 그 밖의 이름 = 「태기산 (1,258 m)」 · 아무것도 모르면 ''
export function hillName(name, elev) {
  const n = str(name, 40), e = num(elev) ? Math.round(elev) : null;
  if (!n) return e == null ? '' : `${e}고지`;
  if (/\d+\s*고지/.test(n) || e == null) return n;
  return `${n} (${e.toLocaleString('en-US')} m)`;
}
// 전에 저장된 「무명고지 (752 m)」 · 「 (752 m)」 → 「752고지」
export const fixHill = (t) => String(t ?? '').replace(/^\s*(?:무명고지\s*)?\((\d[\d,]*)\s*m\)\s*$/, (_, e) => e.replace(/,/g, '') + '고지');

// 관측소 후보 (analyze-region features.ops) → 관측·사계 표의 OP 행. names = terrain-facts 가 붙여 준 봉우리 지명 · 해발 (peakNames)
//   분석 = aetem 이 준 후보 종류 (봉우리 / 접근로 인접 고지) + 표고 — 그 밖의 값은 쓰지 않는다
export const opKind = (c) => (/peak/i.test(String(c ?? '')) ? '봉우리' : /route|approach|road|avenue/i.test(String(c ?? '')) ? '접근로 인접 고지' : '');
const idAt = (pre, p) => `${pre}${Math.round(p[0] * 1e3)}_${Math.round(p[1] * 1e3)}`; // 자리로 만든 id (약 100 m 칸) — 작전지역이 바뀌어 다른 봉우리가 같은 순번을 받아도 섞이지 않는다
//   routes 를 주면 가장 가까운 접근로까지의 거리 (3 km 안일 때 「접근로 1에서 0.8 km」 — 우리가 잰 값)
export function opRows(features, names = [], ring = null, routes = []) {
  return (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'Point' && isLL(f.geometry.coordinates)).slice(0, 12).map((f, i) => {
    const p = [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])], nm = names[i] || {}, e = num(nm.elev) ? Math.round(nm.elev) : null;
    const near = routes.map((r, j) => [kmToLine(p, r.pts), j + 1]).sort((a, b) => a[0] - b[0])[0];
    const an = [opKind(f.properties?.candidate_), e != null ? `표고 ${e.toLocaleString('en-US')} m` : '', near && near[0] <= 3 ? `접근로 ${near[1]}에서 ${km1(near[0])} km` : ''].filter(Boolean).join(' · ');
    return { id: idAt('op', p), k: 'op', src: 'auto', loc: hillName(nm.name, nm.elev), an, blue: '', red: '', use: '', ll: p, ...outOf(p, ring) };
  });
}
// terrain-facts 의 접근로별 줄 → 접근로 행. labels = 넘긴 접근로 이름 (「접근로 1」 …) 순서. 값이 없는 (pending) 줄은 쓰지 않고, 쓸 줄이 하나도 없는 접근로는 행을 만들지 않는다
const factOf = (body, k, lb, re) => { const r = (Array.isArray(body?.[k]) ? body[k] : []).find((x) => x && !x.pending && x.value != null && String(x.value).trim() && String(x.label || '').startsWith(lb + ' ') && re.test(String(x.label))); return r ? str(r.value, 80) : ''; };
export function routeObsRows(body, labels = []) {
  return labels.map((lb, i) => {
    const see = factOf(body, 'O', lb, /관측 구간/), dead = factOf(body, 'O', lb, /사각 구간/);
    const m = see.match(/^([\d.]+\s*km)\s*\/\s*([\d.]+\s*km)$/);
    const an = [see && (m ? `관측 구간 ${m[1]} / 전체 ${m[2]}` : `관측 구간 ${see}`), dead && `사각 구간 ${dead}`].filter(Boolean).join(' · ');
    return an ? { id: 'rt' + (i + 1), k: 'rt', src: 'auto', loc: lb, an, blue: '', red: '', use: '' } : null;
  }).filter(Boolean);
}
export function routeCoverRows(body, labels = []) {
  return labels.map((lb, i) => {
    const cov = factOf(body, 'C', lb, /은폐 구간\s*\/\s*노출 구간/), long = factOf(body, 'C', lb, /최장 노출/);
    const m = cov.match(/^([\d.]+\s*km)\s*\/\s*([\d.]+\s*km)$/);
    const an = [cov && (m ? `은폐 ${m[1]} / 노출 ${m[2]}` : `은폐 / 노출 ${cov}`), long && `최장 노출 구간 ${long}`].filter(Boolean).join(' · ');
    return an ? { id: 'rt' + (i + 1), k: 'rt', src: 'auto', loc: lb, an, blue: '', red: '', use: '' } : null;
  }).filter(Boolean);
}
// 애로지역 (analyze-region features.bottleneck — shapefile 식으로 잘린 키) 의 유형을 우리말로: 교량 · 도로 협소 · 구조물 · 계곡·고개
export function bnType(p = {}) {
  const c = String(p.candidat_1 ?? ''), d = String(p.dominant_c ?? '');
  if (p.bridge_fla === true || /BRIDGE/i.test(d)) return '교량';
  if (c === 'road' || /^ROAD/i.test(d)) return '도로 협소';
  if (c === 'structure' || /^STRUCTURE/i.test(d)) return '구조물';
  if (c === 'terrain' || /VALLEY|RIDGE|PASS/i.test(d)) return '계곡·고개';
  return '';
}
// aetem 까닭 글 「양측 압박 협소 도로(폭 10.0m, 최소 10.0m) — 양측 4면 제약, 압박도 0.87」 → 「양측 압박 협소 도로 · 양측 4면 제약」 (폭은 제원에 따로 · 내부 점수는 뺀다)
export const tidyReason = (t) => str(t, 200).replace(/\([^)]*\)/g, '').replace(/,?\s*압박도\s*[\d.]+/g, '').replace(/NO_GO/g, '통행 불가').replace(/\s*[—–-]\s*/g, ' · ').replace(/\s*,\s*/g, ' · ').replace(/\s+/g, ' ').replace(/(?:\s*·\s*)+$/, '').trim();
// 애로지역 표: 작전지역 안이거나 접근로에서 nearKm (300 m) 안인 것 가운데 점수 (score_tota) 높은 8개 (원본은 스무 개 남짓 — 사용자 2026-12-03 「제대로 식별되는 정보가 없어」)
//   위치 = 유형 · 분석 = 「최소 폭 n m · 우회 n배 · 까닭 · 접근로 n 위」 — 모두 aetem 값
export function bnTable(features, ring = null, routes = [], { top = 8, nearKm = 0.3 } = {}) {
  const list = (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'Point' && isLL(f.geometry.coordinates)).map((f) => {
    const p = f.properties || {}, at = [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])];
    const on = routes.map((r, i) => (kmToLine(at, r.pts) <= nearKm ? i + 1 : 0)).filter(Boolean), inside = !ringOk(ring) || inRing(at, ring);
    return { p, at, on, inside, score: num(p.score_tota) ? p.score_tota : 0 };
  }).filter((x) => x.inside || x.on.length).sort((a, b) => b.score - a.score).slice(0, top);
  return list.map(({ p, at, on, inside }) => {
    const w = num(p.min_width_) && p.min_width_ > 0 ? `최소 폭 ${Math.round(p.min_width_ * 10) / 10} m` : '', det = num(p.detour_rat) && p.detour_rat > 1 ? `우회 ${km1(p.detour_rat)}배` : '';
    return { id: idAt('bn', at), k: 'bn', src: 'auto', loc: bnType(p), an: [w, det, tidyReason(p.reason_tex), on.length ? `접근로 ${on.join(' · ')} 위` : ''].filter(Boolean).join(' · ').slice(0, 200), blue: '', red: '', use: '', ll: at, ...(inside ? {} : { out: 1 }) };
  });
}
// 장애물 표 위 한 줄: 「하천 도하 n회 · 궤도 통행불가 n / n km²」 (값이 없는 쪽은 뺀다)
export function obLine(body) {
  const rows = Array.isArray(body?.Ob) ? body.Ob : [];
  const cross = rows.filter((r) => r && !r.pending && /하천 도하/.test(String(r.label || ''))).map((r) => Number(String(r.value ?? '').match(/(\d+)\s*회/)?.[1] ?? NaN));
  const area = String(rows.find((r) => r && !r.pending && /궤도 통행불가/.test(String(r.label || '')))?.value ?? '').match(/([\d.]+)\s*km²\s*\/\s*\D*([\d.]+)\s*km²/);
  return [cross.some(Number.isFinite) ? `하천 도하 ${cross.filter(Number.isFinite).reduce((s, n) => s + n, 0)}회` : '', area ? `궤도 통행불가 ${area[1]} / ${area[2]} km²` : ''].filter(Boolean).join(' · ');
}
// 중요지형지물의 「통제 접근로」: 선에서 nearKm (2 km) 안인 접근로 번호 「A1 · A2」
export const ctlOf = (p, routes = [], nearKm = 2) => (isLL(p) ? routes.map((r, i) => (kmToLine(p, r.pts) <= nearKm ? 'A' + (i + 1) : '')).filter(Boolean).join(' · ') : '');

// 새 분석의 행 (auto) 을 저장된 행 (old) 에 합친다 — 표마다 같은 규칙:
//   · 교관이 고친 칸 (ed) 은 그대로 · 지운 자동 행 (gone) 은 다시 넣지 않는다 · 손으로 넣은 행 (hand) · 명령서에서 옮긴 행 (ord) 은 그대로
//   · AI 가 쓴 칸 (llm) 은 그 행의 분석 글이 그대로일 때만 남긴다 (근거가 바뀌면 비워 다시 쓰게 한다)
//   · 같은 id 인데 자리가 200 m 넘게 다르면 다른 지형이다 — 새 행을 넣고, 고친 옛 행은 id 를 바꿔 남긴다
const edOf = (r, all) => (r?.ed === 1 || r?.ed === true ? all : Array.isArray(r?.ed) ? r.ed.filter((f) => all.includes(f)) : []);
export function mergeRows(old = [], gone = [], auto = [], det = TB_DET, llm = TB_LLM) {
  const all = [...det, ...llm], by = new Map((Array.isArray(old) ? old : []).map((r) => [r.id, r])), moved = [];
  const out = (Array.isArray(auto) ? auto : []).filter((r) => !gone.includes(r.id)).map((r) => {
    const o = by.get(r.id);
    if (!o) return r;
    by.delete(r.id);
    if (isLL(o.ll) && isLL(r.ll) && !edOf(o, all).includes('ll') && kmBetween(o.ll, r.ll) > 0.2) { if (edOf(o, all).length) moved.push({ ...o, id: o.id + 'e', src: 'hand' }); return r; }
    const ed = edOf(o, all), n = { ...r }, same = det.filter((f) => f !== 'll' && f !== 'mgrs').every((f) => ed.includes(f) || String(o[f] ?? '') === String(r[f] ?? ''));
    for (const f of llm) if (!ed.includes(f) && same && o[f]) n[f] = o[f];
    for (const f of ed) { if (o[f] === undefined) delete n[f]; else n[f] = o[f]; }
    if (ed.length) n.ed = ed;
    return n;
  });
  return [...out, ...[...by.values()].filter((r) => r.src !== 'auto' || edOf(r, all).length), ...moved];
}
// AI 가 돌려준 칸 { id: { blue, red, use } } 을 빈 칸에만 넣는다 (교관이 고친 칸 · 이미 글이 있는 칸은 그대로)
export function fillCells(rows = [], cells = {}, llm = TB_LLM) {
  return rows.map((r) => {
    const c = cells?.[r.id];
    if (!c) return r;
    const ed = edOf(r, [...TB_DET, ...KT_DET, ...llm]), add = Object.fromEntries(llm.filter((f) => !String(r[f] ?? '').trim() && !ed.includes(f) && String(c[f] ?? '').trim()).map((f) => [f, c[f]]));
    return Object.keys(add).length ? { ...r, ...add } : r;
  });
}
// 채울 칸이 남았는가 (AI 를 부를지)
export const needCells = (rows = [], llm = TB_LLM) => rows.some((r) => llm.some((f) => !String(r[f] ?? '').trim() && !edOf(r, [...TB_DET, ...KT_DET, ...llm]).includes(f)));

// 표의 번호 (지도 표식과 같다): 관측·사계 = OP1 … · 접근로 행 = A1 … (행 id 의 순번) · 은폐·엄폐 = C1 … · 장애물 = B1 … · 중요지형지물 = K1 …
const PRE = { O: 'OP', C: 'C', Ob: 'B', K: 'K' };
export function numbered(tab, rows = []) {
  const list = [...rows.filter((r) => r.k !== 'rt'), ...rows.filter((r) => r.k === 'rt')];
  let n = 0;
  return list.map((r) => ({ row: r, num: r.k === 'rt' ? 'A' + (String(r.id).match(/(\d+)$/)?.[1] || '') : PRE[tab] + (++n) }));
}

// 「종합」 표의 다섯 행 「핵심 사실」 — 분석의 요약 문장 + 지금 표에서 센 것 (지어내지 않는다 · 재료가 없으면 '')
export function sumFacts({ an = null, tb = {}, kt = [] } = {}) {
  const s = (k) => (Array.isArray(an?.facts?.[k]?.sum) ? an.facts[k].sum : []).join(' ');
  const cnt = (rows, k) => (Array.isArray(rows) ? rows : []).filter((r) => r.k === k).length;
  const ops = cnt(tb?.O?.rows, 'op'), bns = cnt(tb?.Ob?.rows, 'bn'), ks = (Array.isArray(kt) ? kt : []), names = ks.map((r) => fixHill(r.name)).filter(Boolean);
  const join = (...a) => a.filter(Boolean).join(' ');
  return {
    O: join(ops ? `관측소 후보 ${ops}곳.` : '', s('O')),
    C: s('C'),
    Ob: join(bns ? `애로지역 ${bns}곳.` : '', an?.obLine ? an.obLine + '.' : s('Ob')),
    K: ks.length ? `중요지형지물 ${ks.length}곳${names.length ? ` (${names.slice(0, 4).join(' · ')}${names.length > 4 ? ' 등' : ''})` : ''}${ks.some((r) => r.out) ? ` · 작전지역 밖 ${ks.filter((r) => r.out).length}곳` : ''}.` : '',
    A: s('A')
  };
}

// ── 사내 AI 응답 읽기 ─────────────────────────────────────────────────────────────────────────────
// 칸 하나: 한 줄 · 40자 안 (넘으면 마지막 「·」 · 「,」 · 빈칸에서 자른다) · 끝의 마침표 빼기 · 「없음」 「-」 같은 빈 답은 ''
export function cleanCell(x, max = CELL_MAX) {
  let t = String(x ?? '').replace(/\s+/g, ' ').replace(/^[-–•·\s]+/, '').trim().replace(/[.。]+$/, '');
  if (/^(없음|해당\s*없음|근거\s*없음|미상|N\/A|-|—)$/i.test(t)) return '';
  if (t.length > max) { const cut = t.slice(0, max), at = Math.max(cut.lastIndexOf(' · '), cut.lastIndexOf(', '), cut.lastIndexOf(' ')); t = (at > max * 0.5 ? cut.slice(0, at) : cut).replace(/[\s·,]+$/, ''); }
  return t;
}
// { 번호: { blue, red, use } } → { 행 id: { … } } — 보낸 번호만 받는다 (모르는 번호 · 객체가 아닌 값은 버린다)
//   same = { 번호: [그 행의 위치 · 분석 글] } 을 주면 그 글을 그대로 되풀이한 칸은 빈 칸으로 (영향이 아니라 사실의 반복이다)
export function draftCells(json, keyToId = {}, fields = TB_LLM, same = {}) {
  const out = {}, sq = (t) => String(t ?? '').replace(/[\s·.,]/g, '');
  if (!json || typeof json !== 'object') return out;
  for (const [k, id] of Object.entries(keyToId)) {
    const c = json[k];
    if (!c || typeof c !== 'object') continue;
    const dup = (same[k] || []).map(sq).filter(Boolean);
    const o = Object.fromEntries(fields.map((f) => { const t = cleanCell(c[f]); return [f, dup.includes(sq(t)) ? '' : t]; }));
    if (fields.some((f) => o[f])) out[id] = o;
  }
  return out;
}
// 「종합」 응답 { rows: { O: { blue, red } … }, concl: { good, bad, key } } → 같은 모양 (칸은 cleanCell · 결론 줄은 60자)
export function draftSum(json) {
  const rows = draftCells(json?.rows, Object.fromEntries(S_KEYS.map((k) => [k, k])), ['blue', 'red']);
  const c = json?.concl && typeof json.concl === 'object' ? json.concl : {};
  return { rows, concl: Object.fromEntries(['good', 'bad', 'key'].map((f) => [f, cleanCell(c[f], 60)])) };
}
// 명령서의 지형 서술 (전에 글 칸에 있던 메모) 을 행으로 나눈 응답 { rows: [{ tab, name, grid, text }], rest } → { rows: { O, C, Ob, K }, rest }
//   memo = { obs, cover, obst, key } 원문 · toLL(좌표 글) → [lng, lat] | null (서버 · 화면이 넘긴다).
//   좌표는 원문에 적힌 것만 (AI 가 준 좌표의 글자 · 숫자가 원문에 그대로 있어야 표식을 찍는다) · 이름도 원문에 있는 것만 (없으면 그 행을 버린다) · 행 id = 'm' + 표 + 순번
const TABS_OF = { O: 'obs', C: 'cover', Ob: 'obst', K: 'key' };
const squash = (t) => String(t ?? '').replace(/[\s□]/g, '');
const GENERIC = /^(관측\s*[·ㆍ]?\s*사계|은폐\s*[·ㆍ]?\s*엄폐|장애물|중요\s*지형\s*지물|핵심\s*지형|접근로|지형|일대)$/; // 표 이름만 되풀이한 글은 서술이 아니다
export function memoRows(json, memo = {}, toLL = () => null, ring = null) {
  const out = { O: [], C: [], Ob: [], K: [] };
  for (const r of (Array.isArray(json?.rows) ? json.rows : []).slice(0, 60)) {
    const tab = ['O', 'C', 'Ob', 'K'].find((k) => k === r?.tab), src = squash(memo[TABS_OF[tab]]);
    const name = str(r?.name, 40), t0 = cleanCell(r?.text, 80), text = GENERIC.test(t0) ? '' : t0;
    // 이름의 낱말이 모두 원문에 있어야 한다 (「창동리 일대 고지군」 처럼 원문의 낱말을 이어 붙인 이름은 받는다 · 원문에 없는 낱말이 든 이름은 버린다)
    if (!tab || !src || (!name && !text) || (name && !name.split(/[\s,·]+/).filter(Boolean).every((w) => src.includes(squash(w))))) continue;
    // 좌표: 글자 · 숫자가 원문에 그대로 있는 첫 좌표만
    const g = (String(r?.grid ?? '').toUpperCase().replace(/[□\s]/g, '').match(/[A-HJ-NP-Z]{2}\d{4,10}/g) || []).find((x) => src.toUpperCase().includes(x)), p = g ? toLL(g) : null, ll = isLL(p) ? [r5(p[0]), r5(p[1])] : null;
    const id = 'm' + tab + (out[tab].length + 1), at = ll ? { ll, ...outOf(ll, ring) } : {};
    if (out[tab].length >= 12) continue;
    if (tab === 'K') out.K.push({ id, name, note: text, ctl: '', blue: '', red: '', grade: 0, mgrs: '', src: 'ord', ...at });
    else out[tab].push({ id, k: 'x', src: 'ord', loc: name, an: text, blue: '', red: '', use: '', ...at });
  }
  return { rows: out, rest: str(json?.rest, 600) };
}
