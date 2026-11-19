// 명령서 좌표 (AI 없이): the MGRS grids written in the order's text — 「그린힐(DG48236410)」, 「덕거(DG4666) ~ 기운동길
// (DG4764) ~ …」, 「위치 A1 B1 … 좌표 DG… DG…」 tables, the 참조 지도 corners — go onto the order's own 별지 (the sheets its 부록
// name, the layer the 작전명령 편집기 draws them on: sheet_<별지 id>) — nothing separate is made up:
//   적 작전예상도 (부록 나 정보): 1. 상황 가. 적군 — 적 계선. This is the 적상황도: its 적 부호 (read from the figure —
//                figureRead) are the 적 부대 배치 (enemyFromDrawing), like aetem's 「적상황도 다시 가져오기」
//   작전투명도 (부록 다 작전) · 화력운용투명도 (부록 라 화력) · 장애물운용투명도 (부록 마 장애물 운용): the rest, by 부록 · 낱말
// Shapes made here have ids 'auto-…': reading the order again replaces them only (what was drawn by hand stays). 적 편제
// (enemyOob) is read from 1. 상황 가. 적군.


// ── MGRS (zone 52, 한반도) → [lng, lat] — the same rules as web/src/geo/lib/utm.ts
const A = 6378137.0, K0 = 0.9996, E2 = 0.00669437999014, EP2 = E2 / (1 - E2), LON0 = (52 - 1) * 6 - 180 + 3;
function utmToLngLat(easting, northing) {
  const M = northing / K0;
  const mu = M / (A * (1 - E2 / 4 - 3 * E2 * E2 / 64 - 5 * E2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
  const N1 = A / Math.sqrt(1 - E2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = EP2 * Math.cos(p1) ** 2;
  const R1 = A * (1 - E2) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = (easting - 500000) / (N1 * K0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return [lon * 180 / Math.PI + LON0, lat * 180 / Math.PI];
}
const COL = 'ABCDEFGH', ROW = 'ABCDEFGHJKLMNPQRSTUV';
// 칸 두 글자 + 칸 안 숫자 (짝수 2~10자리) → [lng, lat] of the cell's middle (DG4666 = the 1 km cell around it)
export function mgrsLngLat(square, digits) {
  if (digits.length % 2 || digits.length < 2 || digits.length > 10) return null;
  const col = COL.indexOf(square[0]), row = ROW.indexOf(square[1]);
  if (col < 0 || row < 0) return null;
  let n = (((row - 5) % 20) + 20) % 20 * 100000;
  while (n + 100000 <= 3540000) n += 2000000;
  if (n > 4440000) return null;
  const half = digits.length / 2, scale = 10 ** (5 - half);
  return utmToLngLat((col + 1) * 100000 + (+digits.slice(0, half) + 0.5) * scale, n + (+digits.slice(half) + 0.5) * scale);
}
// 「DG48236410」 · 「DG 4823 6410」 · 「52S DG 63182 52664」 (not inside a word)
const GRID = /(?<![A-Za-z])(?:52\s?S\s?)?([A-HJ-NP-Z]{2})\s?(\d{2,5})\s?(\d{2,5})(?!\d)/g;
const toLL = (sq, a, b) => (a.length === b.length ? mgrsLngLat(sq, a + b) : null);
// PDF 줄바꿈이 숫자를 끊는다 (「C고지(DG423260 68□)」): 칸 글자 뒤 숫자 묶음을 이어 붙인다 — 짝수 4~10자리가 될 때만
const joinDigits = (s) => String(s || '').replace(/(?<![A-Za-z])((?:52\s?S\s?)?[A-HJ-NP-Z]{2})\s?(\d[\d ]{2,14}\d)(?=\s*(?:□|\)|[^\d\s]|$))/g,
  (m, sq, d) => { const j = d.replace(/ /g, ''); return j.length % 2 === 0 && j.length >= 4 && j.length <= 10 ? sq + j.slice(0, j.length / 2) + ' ' + j.slice(j.length / 2) : m; });
const grids = (s) => [...joinDigits(s).matchAll(GRID)];
// 글 속 좌표 → [[lng, lat] …] (full: 5+5 자리만 — 표제의 지도 네 모서리처럼 정확히 적힌 점)
export const gridPoints = (s, full = false) => grids(s).filter((m) => !full || (m[2].length === 5 && m[3].length === 5)).map((m) => toLL(m[1], m[2], m[3])).filter(Boolean);

// the order as [{ text, path }] — path: the 항 · 부록 titles above it (what the sentence is about)
function textsOf(bundle, extra) {
  const out = [];
  const walk = (ns, path, enemy) => {
    for (const n of ns || []) {
      const head = String(n.title || '').trim(), body = String(n.body || '').trim();
      const isEnemy = enemy || n.id === 'sit-enemy' || n.slot === 'enemy_situation' || n.id === 'sit-mlcoa';
      if (head || body) out.push({ text: [head, body].filter(Boolean).join(' '), path, enemy: isEnemy });
      walk(n.children, path + ' ' + (head || body).slice(0, 30), isEnemy);
    }
  };
  walk(bundle.manual_opord?.nodes, '', false);
  // 부록 (annexDocRich: opara paragraphs · indent 0 = 부록 제목 — 정보 · 작전 · 화력 · 장애물 운용 …)
  let annex = '', sub = '';
  for (const p of bundle.manual_opord?.annexDocRich?.content || []) {
    const t = (p.content || []).map((c) => c.text || '').join('').trim();
    if (!t) continue;
    if (p.attrs?.body === false && !p.attrs?.indent) { annex = t; sub = ''; } else if (p.attrs?.body === false) sub = t;
    out.push({ text: t, path: '부록 ' + annex + ' ' + sub, enemy: false });
  }
  // 문서의 표 (import_order geoText: [앞 단락, 단락]) — places the text above has not given yet
  for (const [prev, t] of extra || []) out.push({ text: String(t).slice(0, 4000), path: '', hint: String(prev).slice(0, 300), enemy: false });
  return out;
}

const SENT = /(?<=[다음함임됨])\.\s+|\n/;
// the place name right before 「(」: 「집결지 “라”」 · 「6번 도로 교차점」 · 「그린힐」
// 띄어쓰기 없는 PDF 본문 (「전투전초철수후에는평창하늘공원」 · 「주요접근로상견부인봉평정비공장」): 긴 덩어리는 마지막 조사 · 어미
// 글자 뒤만 — 5자 넘으면 분명한 조사 (에 · 터 · 는 · 은 · 를 · 을 · 서 · 하여), 그래도 8자 넘으면 흔한 글자 (인 · 대 · 하 · 로 · 의 …)까지
const STRONG = '에터는은를을서여', WEAK = STRONG + '인대한하로의및와과상지';
function trimName(name) {
  const cut = (n, set) => { for (let i = n.length - 3; i > 0; i--) if (set.includes(n[i])) return n.slice(i + 1); return n; };
  let n = name.length > 5 ? cut(name, STRONG) : name;
  if (n.length > 8) n = cut(n, WEAK);
  return n;
}
function nameBefore(s) {
  const m = s.match(/([^\s(),.~·:;“”"]+(?:\s*[“"][^”"]{1,6}[”"])?)\s*$/);
  if (!m) return '';
  let name = m[1];
  // 「A고 지」: PDF가 낱말 가운데를 띄운 것
  if (name.length === 1) { const w = s.slice(0, s.length - m[0].length).trim().split(/\s+/).pop() || ''; name = (w + name).slice(-12); }
  const q = name.search(/\s*[“"]/);
  name = q > 0 ? trimName(name.slice(0, q)) + name.slice(q).trim() : trimName(name);
  if (/^(일대|교차점|지점|합류지점|일원|부근|고지|도로|전방)$/.test(name)) { const w = s.slice(0, s.length - m[0].length).trim().split(/\s+/).slice(-2).join(' '); name = (w + ' ' + name).trim(); }
  return name.replace(/^(및|또는|~|에서|의)\s*/, '').slice(0, 24);
}
// 적: 1. 상황 가. 적군 (and 부록 정보의 적 문단) only — 「적 접근로를 관측하는 A고지」 in 3. 실시 is ours.
// 부록 화력 · 장애물 운용 go to their sheets whatever the sentence says
const kindOf = (s, path, enemy, hint = '') => {
  if (enemy || /부록 정보/.test(path) && /^\s*적/.test(s)) return 'enemy';
  if (/부록 장애물/.test(path)) return 'obst';
  if (/부록 화력/.test(path)) return 'fire';
  if (/지뢰|장애물|철조망|대전차호/.test(s + hint)) return 'obst';
  if (/격멸|화력|표적|사격/.test(s + hint)) return 'fire';
  return 'ops';
};
const PRESET = [[/관측|첩보|감시/, 'op'], [/지휘소/, 'strongpoint'], [/방공|진지|신궁/, 'strongpoint'], [/지뢰/, 'mine'], [/격멸/, 'trp']];
const LINE = [[/보급로/, 'route'], [/계선|전초|저지|통제선|선을/, 'pl']];
const COLOR = { enemy: '#dc2626', fire: '#b45309', obst: '#7c3aed', ops: '#1d4ed8' };

// 작전지역 (명령서 글): 「작전지역은 52SDG 256988~279987(지레이)~289949(웃버덩)~260957(996고지서측)을 연하는 …」 — 적힌 꼭짓점을
//   적힌 차례로 이은 고리 [[lng, lat] …] (3개 이상) · 없으면 null. aetem approach_plan._exact_ao 와 같은 규칙 (공백 지운 글 · 6자리 좌표만 —
//   앞 칸 글자 DG 를 뒤 좌표가 물려받는다). 사용자 2026-11-12 「작전지역 · 적 상황 해결 방법」: 그림 속 경계선은 선으로 읽히지 않아
//   보관함에 사람이 그린 투명도가 없는 새 문서는 작전지역이 비었다
export function aoFromText(bundle, extra) {
  const flat = textsOf(bundle, extra).map((x) => x.text).join('\n').replace(/\s+/g, '');
  const m = flat.match(/작전지역(?:은|:)(?:52S)?D([GH])(.{6,160}?)연하는/);
  if (!m) return null;
  const pts = (m[2].match(/(?<!\d)\d{6}(?!\d)/g) || []).map((t) => mgrsLngLat('D' + m[1], t)).filter(Boolean);
  return pts.length >= 3 ? pts : null;
}

export function orderGeo(bundle, extra) {
  const points = new Map(), lines = [], seen = new Set();
  const addPt = (kind, name, ll, ctx, hint = '', table = false) => {
    const k = ll.map((v) => v.toFixed(4)).join(',');
    if (points.has(k)) { const p = points.get(k); if (!p.name && name) p.name = name; if (table) Object.assign(p, { kind, name, ctx, hint, table }); return; }
    points.set(k, { kind, name, ll, ctx, hint, table });
  };
  let corners = [];
  const hc = bundle.header?.map_corners || '';
  for (const m of grids(hc)) { const ll = toLL(m[1], m[2], m[3]); if (ll) corners.push(ll); }
  for (const { text, path, enemy, hint } of textsOf(bundle, extra)) {
    for (const s of joinDigits(text).split(SENT)) {
      const hits = grids(s).map((m) => ({ m, ll: toLL(m[1], m[2], m[3]) })).filter((h) => h.ll);
      if (!hits.length) continue;
      // 참조 지도 (표제가 없는 문서): the corners
      if (/참조/.test(s) && hits.length >= 3 && !corners.length) { corners = hits.map((h) => h.ll); continue; }
      const ctx = path + ' ' + s;
      const kind = kindOf(s, path, enemy, hint);
      // 「위치 A1 B1 C1 … 좌표 DG… DG…」 (표): the labels in the same order
      const tab = s.match(/위치\s*((?:[A-Z가-힣]?\d+(?:-\d+)?\s*){2,12})좌표/);
      const tabNames = tab ? tab[1].match(/[A-Z가-힣]?\d+(?:-\d+)?/g) : null;
      const named = hits.map((h, i) => {
        const before = s.slice(0, h.m.index);
        const inParen = /\(\s*$/.test(before);
        return { ...h, name: inParen ? nameBefore(before.replace(/\(\s*$/, '')) : tabNames && tabNames.length === hits.length ? tabNames[i] : '' };
      });
      // 「A(DG…) ~ B(DG…) ~ C(…)」: a line through them
      let run = [named[0]];
      const flush = () => {
        if (run.length >= 2) {
          const key = run.map((r) => r.ll.join()).join(';');
          if (!seen.has(key)) { seen.add(key); lines.push({ kind, pts: run, ctx: s }); }
        }
        run = [];
      };
      for (let i = 1; i < named.length; i++) {
        const gap = s.slice(named[i - 1].m.index + named[i - 1].m[0].length, named[i].m.index);
        if (/~/.test(gap) && gap.length < 40) run.push(named[i]); else { flush(); run = [named[i]]; }
      }
      flush();
      const isTable = !!(tabNames && tabNames.length === hits.length);
      for (const h of named) addPt(kind, h.name, h.ll, s, hint, isTable);
    }
  }
  // shapes — only what the order gives as a 통제수단 with coordinates: 이름 붙은 계선 (「…를 연하는 최근임무계선」) · 좌표표의 지점
  // (「위치 A1 … 좌표 DG…」). The other places in sentences (「A고지 ~ B고지 일대에서 첩보수집」) are not 투명도 — they are the
  // 지명 the figures are put on the map with (figureRead); the 투명도 itself is read from the figures.
  const shapes = [], label = (text, kind) => (text ? { text, color: COLOR[kind], font: 'bold 12px system-ui', background: 'rgba(255,255,255,0.8)' } : null);
  let i = 0;
  for (const l of lines) {
    if (!/계선|통제선/.test(l.ctx)) continue;
    const preset = LINE.find(([re]) => re.test(l.ctx))?.[1];
    const name = (l.ctx.match(/([가-힣]{0,6}(?:임무계선|계선|보급로|전초선|저지선|통제선))/) || [])[1] || '';
    const style = { stroke: COLOR[l.kind], stroke_width: 2.5, ...(l.kind === 'enemy' ? { stroke_dasharray: '8 5' } : {}) };
    shapes.push({ id: 'auto-l' + i++, layer: 'auto_' + l.kind, points: l.pts.map((p) => p.ll), style, label: label(name, l.kind), ...(preset ? { type: 'preset', preset_id: preset } : { type: 'line' }) });
  }
  for (const p of points.values()) {
    if (p.kind === 'enemy' || !p.table) continue;
    const at = p.name ? p.ctx.indexOf(p.name) : -1;
    const near = (at >= 0 ? p.ctx.slice(Math.max(0, at - 30), at + 60) : p.ctx) + ' ' + p.hint;
    const preset = PRESET.find(([re]) => re.test(near))?.[1];
    if (!p.name && !preset) { shapes.push({ id: 'auto-p' + i++, type: 'preset', preset_id: 'trp', layer: 'auto_' + p.kind, points: [p.ll], style: { stroke: COLOR[p.kind], stroke_width: 2 } }); continue; }
    shapes.push(preset
      ? { id: 'auto-p' + i++, type: 'preset', preset_id: preset, layer: 'auto_' + p.kind, points: [p.ll], style: { stroke: COLOR[p.kind], stroke_width: 2 }, label: label(p.name, p.kind) }
      : { id: 'auto-p' + i++, type: 'label', layer: 'auto_' + p.kind, points: [p.ll], label: label('● ' + p.name, p.kind) });
  }
  // 적 부대 (부호)는 적 작전예상도 그림에서 읽는다 (figureRead) — 본문으로 짐작해 찍지 않는다
  const enemy = enemyOf(bundle);
  // onto the order's 별지 sheets
  const sheets = sheetsOf(bundle);
  for (const x of shapes) if (sheets[x.layer]) x.layer = sheets[x.layer].id;
  const layers = [...Object.entries(sheets).map(([k, v]) => ({ ...v, color: COLOR[k.slice(5)] }))]
    .filter((l) => shapes.some((x) => x.layer === l.id)).map((l) => ({ ...l, opacity: 1, visible: true }));
  return { shapes, layers, points: [...points.values()], enemy };
}

// 적 편제 from 1. 상황 가. 적군: 「제50보병사단 151연대」 · 「전차 1개 중대」 · 「3개 포병대대」
const ECH = ['군단', '사단', '여단', '연대', '대대', '중대', '소대'];
// 적 편제 (aetem 「적 편제 (작전명령서 전투편성)」 트리): 명령서가 부른 적 부대 (상급 → 주력) · 복종변경 · 배속된 부대.
// 주력 아래 교리 예하편제는 가져오기 (importDoc expandDoctrine) 가 붙인다. 행 = { unit, echelon, count, note, depth, source? }
function enemyOf(bundle) {
  // 1. 상황 가. 적군 · 부록 정보 (적군 항이 「부록 B 참조」인 명령서)
  const txt = textsOf(bundle).filter((t) => t.enemy || /부록 정보/.test(t.path))
    .map((t) => (t.enemy ? t.text : t.text.split(SENT).filter((x) => /적|북한/.test(x)).join(' '))).join('\n');
  const named = [], seen = new Set(), attached = [];
  // 우리 쪽 부대 (발령 부대 · 예하부대 과업의 부대)는 적 편제가 아니다 — 「제1보병여단의 방어지역을 돌파」 같은 적 문장에 나온다
  const tasks = [];
  const walk = (ns) => { for (const n of ns || []) { if (n.slot === 'sub_tasks') tasks.push(...(n.children || []).map((c) => String(c.body || c.title || '').split(/[:：(]/)[0])); walk(n.children); } };
  walk(bundle.manual_opord?.nodes);
  for (const u of [bundle.header?.issuing_unit, ...tasks]) if (u) seen.add(String(u).replace(/^제/, '').replace(/\s+/g, ''));
  const known = (unit) => { const k = unit.replace(/^제/, '').replace(/\s+/g, ''); if (seen.has(k) || [...seen].some((x) => x.endsWith(k) || k.endsWith(x))) return true; seen.add(k); return false; };
  for (const m of txt.matchAll(/(제\s?)?(\d+)\s?([가-힣]{0,6}?)(군단|사단|여단|연대|대대)(?![가-힣]*지역)/g)) {
    const unit = `${m[1] ? '제' : ''}${m[2]}${m[3]}${m[4]}`;
    if (!known(unit)) named.push({ unit, echelon: m[4] });
  }
  // 번호 없이 부른 적 부대 (「적 보병연대는 …」)
  if (!named.length) for (const m of txt.matchAll(/적\s?(보병|기계화|전차|포병)?\s?(사단|여단|연대|대대)(?![가-힣]*지역)/g)) {
    const unit = `${m[1] || ''}${m[2]}`;
    if (!known(unit)) named.push({ unit, echelon: m[2] });
  }
  for (const m of txt.matchAll(/([가-힣]{1,6})\s?(\d+)\s?개\s?([가-힣]{0,4}?)(중대|대대|소대|연대)/g)) {
    // 「100보병사단으로 3개 보병연대와 …」 = 편성 설명 (조사로 끝나는 앞말) — 배속 부대가 아니다 (「보병사단으로 보병연대」 줄이 생겼다)
    if (m[1] !== '및' && /(으로|로|는|은|이|가|을|를|의|와|과|에)$/.test(m[1])) continue;
    const unit = `${m[1] === '및' ? '' : m[1]} ${m[3]}${m[4]}`.trim();
    if (!known(unit)) attached.push({ unit, echelon: m[4], count: +m[2] });
  }
  named.sort((a, b) => ECH.indexOf(a.echelon) - ECH.indexOf(b.echelon));
  // 제대마다 한 층 — 같은 제대 (「31보병연대와 32보병연대 · 33보병연대」) 는 나란히 (예전엔 31 → 32 → 33 상하로 겹쳤다).
  //   주력 = 가장 낮은 제대의 처음 부른 부대 · 배속은 주력 바로 아래 (교리 펼치기 expandDoctrine 도 주력 아래)
  const levels = [...new Set(named.map((u) => u.echelon))], low = levels[levels.length - 1];
  const main = named.find((u) => u.echelon === low);
  const oob = [];
  for (const u of named) {
    oob.push({ unit: u.unit, echelon: u.echelon, count: 1, note: u.echelon !== low ? '상급' : u === main ? '주력' : '', depth: levels.indexOf(u.echelon) });
    if (u === main) for (const a of attached) oob.push({ unit: a.unit, echelon: a.echelon, count: a.count, note: '복종변경 · 배속', depth: levels.length });
  }
  if (!main) oob.push(...attached.map((a) => ({ ...a, note: '복종변경 · 배속', depth: 0 })));
  return { oob: oob.slice(0, 60) };
}

// the order's 별지 sheets (부록 · 별지 제목) for each kind — the layer the 작전명령 편집기 draws a 별지 on is sheet_<id>
const SHEET_RE = { auto_enemy: [/적.*예상도|적\s*상황/, '적 작전예상도'], auto_ops: [/작전\s*투명도/, '작전투명도'], auto_fire: [/화력/, '화력운용투명도'], auto_obst: [/장애물/, '장애물운용투명도'] };
function sheetsOf(bundle) {
  const leaves = [];
  const walk = (l, depth) => { for (const x of l || []) { if (depth && !(x.sheets || []).length) leaves.push(x); walk(x.sheets, depth + 1); } };
  walk(bundle.manual_opord?.annexes, 0);
  return Object.fromEntries(Object.entries(SHEET_RE).map(([k, [re, name]]) => {
    const sh = leaves.find((x) => re.test(String(x.title || '')));
    return [k, sh ? { id: 'sheet_' + sh.id, name: String(sh.title).trim() } : { id: k, name }];
  }));
}
// 적 부대 배치 (적 상황분석) = the 적 부호 on the 적 sheets (적 작전예상도) — whoever drew them (명령서 · 교관)
const ECHELON_NAME = { 11: '팀', 12: '분대', 13: '반', 14: '소대', 15: '중대', 16: '대대', 17: '연대', 18: '여단', 21: '사단', 22: '군단', 23: '군' };
// the 적 sheets: 부록 나 (정보)의 별지 — web data/hq.js enemySheets 와 같은 규칙 — or, without them, the sheets named 「적…」
export function enemySheetsOf(bundle) {
  const ax = (bundle?.manual_opord?.annexes || []).find((a) => a.id === 'anx-b' || a.title === '정보');
  const ids = new Set();
  const walk = (ss) => (ss || []).forEach((x) => { ids.add('sheet_' + x.id); walk(x.sheets); });
  if (ax) walk(ax.sheets);
  const layers = bundle?.drawing?.layers || [];
  const hit = layers.filter((l) => ids.has(l.id));
  return (hit.length ? hit : layers.filter((l) => /^적/.test(l.name || ''))).map((l) => l.id);
}
export function enemyFromDrawing(drawing, sheetIds) {
  const on = new Set(sheetIds);
  // 같은 적 부호가 적 시트 여러 장 (적 상황판 · 적 방책도 …)에 있으면 하나로 — 150 m 안 · 같은 부호
  const kept = [];
  const near = (a, b) => Math.hypot((a[0] - b[0]) * 88000, (a[1] - b[1]) * 111000) < 150;
  for (const x of drawing?.shapes || []) {
    if (!on.has(x.layer) || x.type !== 'unit' || !(x.side === 'red' || String(x.sidc || '')[3] === '6') || !Array.isArray(x.points?.[0])) continue;
    if (kept.some((k) => k.sidc === x.sidc && near(k.points[0], x.points[0]))) continue;
    kept.push(x);
  }
  // 이름이 없고 aetem 내부 번호 (unit_code 「RTP01」) 만 있는 부호: 부호의 병과 · 제대로 「적 보병소대 1」 (사용자 2026-11-12 「적상황은 저게 맞아?」)
  const BRANCH = { 1211: '보병', 1205: '전차', 1204: '대전차', 1213: '정찰', 1217: '특수작전', 1303: '포병', 1308: '박격포', 1301: '방공', 1407: '공병', 1401: '화생방', 1110: '통신' };
  const seq = {};
  const nameOf = (x) => {
    const own = String(x.designation || x.label?.text || x.left_text || '').trim();
    if (own) return own;
    const code = String(x.unit_code || '').trim();
    if (code && !/^[A-Z]{2,4}\d+$/.test(code)) return code;
    const s = String(x.sidc || ''), kind = `${BRANCH[s.slice(10, 14)] || ''}${ECHELON_NAME[s.slice(8, 10)] || '부대'}`;
    seq[kind] = (seq[kind] || 0) + 1;
    return `적 ${kind} ${seq[kind]}`;
  };
  return kept
    .slice(0, 200).map((x) => ({ id: x.id, unit: nameOf(x).slice(0, 120) + (x.note ? ` · ${x.note}` : ''),
      echelon: ECHELON_NAME[String(x.sidc || '').slice(8, 10)] || '', lnglat: x.points[0].map(Number), estimated: String(x.sidc || '')[6] === '1', sidc: String(x.sidc || ''),
      parent: x.parent_unit ? String(x.parent_unit) : null }));   // 상위 적 부대 (적 부대 나무 — 교관이 고른 것)
}
