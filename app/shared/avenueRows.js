// 문제지 「접근로」 탭의 표 — 부대 유형 · 기준 폭 · 수용 제대 · 주 / 보조 · 행 합치기 · 저장 검증 (순수 함수 · 서버와 화면이 같이 쓴다 — server test/avenues.test.js).
//   (사용자 2026-12-03 「접근로는 저거로는 안될텐데」 「지도상 접근로는 정말 저거 하나일까」 「접근로의 개념을 봤을 땐 저거는 잘못 나온거 같음」
//    「접근로는 따로 보여줘야 하는 정보가 많지 않나? 다른 오코카랑 같이 탭으로 묶여도 되나」 「접근로는 여전히..」)
//   접근로 = 기동로 (통행불가 지형 사이의 틈) 의 묶음. 기동로의 폭이 수용 제대를 정한다.
//   (사용자 2026-12-03 「접근로는 보병 기계병 등등등 따로 해야지」) 접근로는 부대 유형마다 따로 찾는다 — 유형마다 장애물 분류 · 기동로 · 접근로 · 기준 폭 · 표가 따로다:
//     trk  「기갑 · 기계화 (궤도)」 = aetem 통합장애물도 (궤도차량 통행 기준)        · 번호 「기 A1」
//     foot 「도보 보병」            = 표고 경사 + 평지의 궤도 통행불가 (하천 · 저수지 · 건물) — 숲은 지난다 · 번호 「보 A1」 · 침투로는 여기에만
//   기준 폭: 궤도의 중대 ~ 사단은 미 FM 34-130 기동로 최소 폭, 소대 · 도보 값은 임시 기준 — 모두 교관이 고친다 (보병학교 값 미확정).
//     이 산악 지형에서는 FM 기준으로 모든 궤도 기동로가 「중대 미만」 이었다 → 표는 실측 폭 (대표 · 최소) 을 앞세우고 수용 제대는 기준에서 나온 꼬리표다. 기준에 못 미쳐도 접근로를 감추지 않는다.
//   주 / 보조 / 침투: 지형만으로는 적 의도가 나오지 않는다 (가장 넓은 골짜기 ≠ 명령서의 주타격방향) → 명령서의 타격방향 문장이 이름 붙인 도로 · 지명과 가까운 접근로가 그 구분을 받고 (basis 'ord'),
//     맞는 것이 없을 때만 지형 순위 (제대 → 대표 폭 합) 로 정하고 「지형 기준」 으로 표시한다 (basis 'ter'). 교관이 선택 상자로 고친다.
//   표 한 행 = { id (A1 … 유형마다), t (유형), g (지도 도형 열쇠), src (auto 분석 · hand 교관 · ord 명령서 축선), cls (main 주 · sub 보조 · inf 침투), basis, axis (맞은 명령서 축선 이름), ech (수용 제대), name,
//               repW (대표 폭 합 m) · minW (최소 폭 m) · chokeMgrs · km · from · to · corridors (기동로 수), b [애로 { n, w, mgrs, ll }], k [통제 지형 { n, name, ll }],
//               facts { o 관측·사계, c 은폐·엄폐, ob 장애물 }, enemyUse (적 이용), blueCounter (아군 대응), ed [교관이 고친 칸] }
//   숫자 (폭 · 길이 · 애로) 는 지형 자료에서 계산한 것만 — 지어내지 않는다.
export const AV_TYPES = [['trk', '기갑 · 기계화', '기'], ['foot', '도보 보병', '보']];
const TYPES = AV_TYPES.map(([k]) => k);
export const typeOf = (t) => (TYPES.includes(t) ? t : 'trk');
export const AV_PREFIX = Object.fromEntries(AV_TYPES.map(([k, , p]) => [k, p]));
// 표 · 지도 · 지형 표가 같이 쓰는 번호 글 — 「기 A1」 「보 A2」 (유형이 달라도 헷갈리지 않게)
export const avLabel = (r) => `${AV_PREFIX[typeOf(r?.t)]} ${r?.id || ''}`.trim();
// 기준 폭 m. 궤도: 중대 500 · 대대 1,500 · 연대 3,000 · 사단 6,000 = FM 34-130 · 소대 150 = 임시. 도보: 전부 임시.
export const AV_WIDTHS = { trk: { plt: 150, co: 500, bn: 1500, rgt: 3000, div: 6000 }, foot: { plt: 50, co: 150, bn: 500, rgt: 1500, div: 3000 } };
export const AV_W_KEYS = [['plt', '소대'], ['co', '중대'], ['bn', '대대'], ['rgt', '연대'], ['div', '사단']];
export const AV_W_NOTE = { trk: 'FM 34-130 · 소대는 임시 · 수정 가능', foot: '임시 기준 · 수정 가능' };
export const AV_ECH = ['소대 미만', '소대', '중대', '대대', '연대', '사단'];   // 작은 것부터
export const AV_CLS = [['main', '주'], ['sub', '보조'], ['inf', '침투']];
export const AV_CELL = 40;                                                       // 사내 AI 가 쓰는 칸 (적 이용 · 아군 대응) 길이
// 도보 통행 등급의 경사 기준 (%) — 임시 기준 · 수정 가능 (교리 값이 아니다): go 미만 = 양호 · go ~ no = 제한 · no 초과 = 통행불가
export const AV_SLOPE = { go: 30, no: 60 };
export function slopeOf(s) {
  const g = Math.round(Number(s?.go)), n = Math.round(Number(s?.no));
  const go = Number.isFinite(g) && g >= 5 && g <= 150 ? g : AV_SLOPE.go, no = Number.isFinite(n) && n >= 10 && n <= 200 ? n : AV_SLOPE.no;
  return { go: Math.min(go, no - 5), no };
}
export const slopeKey = (s) => { const v = slopeOf(s); return v.go + '-' + v.no; };
const CLS = AV_CLS.map(([k]) => k);
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const isLL = (p) => Array.isArray(p) && p.length >= 2 && num(Number(p[0])) && num(Number(p[1])) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(Number(x) * 1e5) / 1e5;
const cut = (x, n) => String(x ?? '').slice(0, n);
const idOf = (x, n = 24) => String(x ?? '').replace(/[^\w-]/g, '').slice(0, n);

// 한 유형의 기준 폭: 정수 m (5 ~ 30,000) · 작은 제대의 기준이 큰 제대보다 넓지 않게 (소대 ≤ 중대 ≤ 대대 ≤ 연대 ≤ 사단) · 모르는 값은 기본값
export function widthsOne(w, t = 'trk') {
  const out = {}, def = AV_WIDTHS[typeOf(t)]; let prev = 5;
  for (const [k] of AV_W_KEYS) { const v = Math.round(Number(w?.[k])); out[k] = Math.max(prev, Number.isFinite(v) && v >= 5 && v <= 30000 ? v : def[k]); prev = out[k]; }
  return out;
}
// 모든 유형의 기준 폭 { trk: {…}, foot: {…} }
export const widthsOf = (w) => Object.fromEntries(TYPES.map((t) => [t, widthsOne(w?.[t], t)]));
export const widthsKey = (w) => { const v = widthsOf(w); return TYPES.map((t) => AV_W_KEYS.map(([k]) => v[t][k]).join('-')).join('_'); };
// 폭 (m) → 수용 제대 (AV_ECH 의 순번 — 0 = 소대 미만). w = 한 유형의 기준 폭
export function echIndex(m, w = AV_WIDTHS.trk) { return m >= w.div ? 5 : m >= w.rgt ? 4 : m >= w.bn ? 3 : m >= w.co ? 2 : m >= w.plt ? 1 : 0; }
// 접근로의 수용 제대: 가장 넓은 기동로의 제대 · 같은 급 기동로가 둘 이상 나란하면 한 제대 위 (중대 기동로 둘 = 대대 접근로). 「소대 미만」 끼리는 올리지 않는다 (그 아래 기준 폭이 없다)
export function avenueEch(reps, w = AV_WIDTHS.trk) {
  const idx = (Array.isArray(reps) ? reps : []).map((m) => echIndex(Number(m) || 0, w));
  if (!idx.length) return 0;
  const best = Math.max(...idx);
  return Math.min(5, best + (best >= 1 && idx.filter((x) => x === best).length >= 2 ? 1 : 0));
}
// 한 유형의 묶음 [{ g, reps [기동로마다 대표 폭], foot? (침투로 한 줄), ord? { cls, name, share } (명령서 축선과 맞음) }] → 순서 · 구분 · 제대 [{ g, cls, basis, axis, ech, sumW }]
//   명령서가 가리킨 접근로가 그 구분을 받는다 (주 여럿 가능 — 「6번 및 424번 도로 축선」). 명령서의 주와 맞는 것이 없을 때만 지형 순위 1위 (제대 → 대표 폭 합) 가 주 「지형 기준」.
//   침투 축선은 도보 유형에서만 따른다 (inf = true). 침투로 한 줄 (foot) 은 맨 뒤 (구분 침투 · 제대 빈 칸)
export function labelGroups(groups, w = AV_WIDTHS.trk, inf = false) {
  const veh = (groups || []).filter((x) => !x.foot).map((x) => {
    const o = x.ord && CLS.includes(x.ord.cls) && (x.ord.cls !== 'inf' || inf) ? x.ord : null;
    return { g: x.g, e: avenueEch(x.reps, w), sumW: (x.reps || []).reduce((s, m) => s + (Number(m) || 0), 0), o };
  }).sort((p, q) => q.e - p.e || q.sumW - p.sumW);
  const named = veh.some((x) => x.o?.cls === 'main');
  const out = veh.map((x, i) => ({ g: x.g, cls: x.o ? x.o.cls : !named && i === 0 ? 'main' : 'sub', basis: x.o ? 'ord' : 'ter', axis: x.o ? cut(x.o.name, 40) : '', ech: AV_ECH[x.e], sumW: x.sumW, share: x.o?.share || 0 }));
  out.sort((p, q) => CLS.indexOf(p.cls) - CLS.indexOf(q.cls) || q.share - p.share);
  return [...out.map(({ share, ...x }) => x), ...(groups || []).filter((x) => x.foot).map((x) => ({ g: x.g, cls: 'inf', basis: x.ord?.cls === 'inf' ? 'ord' : 'ter', axis: x.ord?.cls === 'inf' ? cut(x.ord.name, 40) : '', ech: '', sumW: 0 }))];
}
// 번호 다시 매기기: 유형마다 (궤도 → 도보) 주 → 보조 → 침투 순으로 세우고 A1 … · 애로는 그 순서대로 B1 … (유형마다 따로 — 화면은 「기 A1」 「보 A1」 로 보인다)
export function renumber(rows) {
  const out = [];
  for (const t of TYPES) {
    const sorted = (rows || []).map((r, i) => [r, i]).filter(([r]) => typeOf(r.t) === t).sort((p, q) => CLS.indexOf(p[0].cls) - CLS.indexOf(q[0].cls) || p[1] - q[1]).map(([r]) => r);
    let b = 0;
    sorted.forEach((r, i) => out.push({ ...r, t, id: 'A' + (i + 1), ...(Array.isArray(r.b) ? { b: r.b.map((x) => ({ ...x, n: 'B' + (++b) })) } : {}) }));
  }
  return out;
}
// 분석 묶음 (서버 map/avenues.js 가 만든다 — 유형 · 폭 · 길이 · 애로 · 통제 지형 · 사실 · 명령서 축선) + 기준 폭 → 표 행 (유형마다 A1 … · 주 먼저)
export function autoRows(groups, w = AV_WIDTHS) {
  const W = widthsOf(w), by = new Map((groups || []).map((x) => [x.g, x])), rows = [];
  for (const t of TYPES) {
    const mine = (groups || []).filter((x) => typeOf(x.t) === t);
    for (const l of labelGroups(mine.map((x) => ({ g: x.g, reps: x.reps, foot: x.kind === 'line', ord: x.ord })), W[t], t === 'foot')) {
      const x = by.get(l.g), b = (x.b || []).slice(0, 3);
      rows.push({ id: '', t, g: x.g, src: 'auto', cls: l.cls, basis: l.basis, axis: l.axis, ech: l.ech, name: '', repW: Math.round(l.sumW), minW: Math.round(x.minW || 0), chokeMgrs: b[0]?.mgrs || '', km: Math.round((x.km || 0) * 10) / 10,
        from: x.from || '', to: x.to || '', corridors: x.n || (x.reps || []).length, b: b.map((c) => ({ n: '', w: Math.round(c.w), mgrs: c.mgrs || '', ll: c.ll })), k: (x.k || []).slice(0, 4),
        facts: { o: x.facts?.o || '', c: x.facts?.c || '', ob: x.facts?.ob || '' }, enemyUse: '', blueCounter: '' });
    }
  }
  return renumber(rows);
}
// 교관이 고칠 수 있는 칸 (고치면 ed 에 남는다 — 다시 분석해도 그대로)
export const AV_EDIT = ['cls', 'ech', 'name', 'from', 'to', 'o', 'c', 'ob', 'enemyUse', 'blueCounter'];
const getCell = (r, f) => (['o', 'c', 'ob'].includes(f) ? r.facts?.[f] : r[f]);
const setCell = (r, f, v) => (['o', 'c', 'ob'].includes(f) ? { ...r, facts: { ...(r.facts || {}), [f]: v } } : { ...r, [f]: v });
// 구분을 교관이 고르면 「명령서 · 지형 기준」 꼬리표는 뗀다 (교관 판단이다)
export const patchRow = (r, f, v) => ({ ...setCell(r, f, v), ...(f === 'cls' ? { basis: '', axis: '' } : {}), ...(r.src === 'auto' ? { ed: [...new Set([...(Array.isArray(r.ed) ? r.ed : []), f])] } : {}) });
// 새 분석을 표에 합친다 (핵심지형 표와 같은 방식): 교관이 고친 칸 (ed) 은 그대로 · 사내 AI 가 쓴 칸 (적 이용 · 아군 대응) 은 이미 있으면 그대로 ·
//   손으로 넣은 행 · 고친 뒤 도형이 없어진 행은 남긴다 · 지운 자동 행 (gone) 은 다시 넣지 않는다 ·
//   교관이 주로 정한 접근로가 있는 유형에서는 지형 기준으로 붙인 「주」 를 보조로 내린다 (명령서가 가리킨 주는 그대로)
export function mergeRows(old = [], gone = [], auto = []) {
  const prev = new Map((old || []).filter((r) => r && r.g).map((r) => [r.g, r])), used = new Set();
  let out = (auto || []).filter((r) => !(gone || []).includes(r.g)).map((r) => {
    const o = prev.get(r.g);
    if (!o) return r;
    used.add(r.g);
    let m = { ...r };
    for (const f of Array.isArray(o.ed) ? o.ed : []) if (AV_EDIT.includes(f)) { m = setCell(m, f, getCell(o, f)); if (f === 'cls') { m.basis = ''; m.axis = ''; } }
    for (const f of ['enemyUse', 'blueCounter']) if (!String(m[f] || '').trim() && String(o[f] || '').trim()) m[f] = o[f];
    return Array.isArray(o.ed) && o.ed.length ? { ...m, ed: o.ed } : m;
  });
  const rest = (old || []).filter((r) => r && !used.has(r.g) && (r.src !== 'auto' || (Array.isArray(r.ed) && r.ed.length)));
  for (const t of TYPES) {
    if ([...out, ...rest].some((r) => typeOf(r.t) === t && r.cls === 'main' && (r.src !== 'auto' || (r.ed || []).includes('cls'))))
      out = out.map((r) => (typeOf(r.t) === t && r.cls === 'main' && r.basis === 'ter' && !(r.ed || []).includes('cls') ? { ...r, cls: 'sub' } : r));
  }
  return renumber([...out, ...rest]);
}
// 사내 AI 가 쓴 칸을 빈 칸에만 넣는다 (교관이 쓴 것 · 이미 있는 것은 그대로). cells = { g: { enemyUse, blueCounter } } (행의 g 로 — 번호는 유형마다 겹친다)
export const cleanCell = (x, max = AV_CELL) => { const t = String(x ?? '').replace(/\s+/g, ' ').trim(); return t.length <= max ? t : t.slice(0, max).replace(/[\s,·]+\S*$/, '') || t.slice(0, max); };
export function fillCells(rows = [], cells = {}) {
  return rows.map((r) => {
    const c = cells?.[r.g]; if (!c) return r;
    const o = { ...r };
    for (const f of ['enemyUse', 'blueCounter']) if (!String(o[f] || '').trim() && String(c[f] || '').trim()) o[f] = cleanCell(c[f]);
    return o;
  });
}

// 명령서의 적 접근 방향 문장 (원문 그대로 · 최대 세 문장) — 주타격방향 · 보조타격방향 · 침투. 표 위 「상급부대 판단」 줄
export function hqQuote(text) {
  const seen = new Set(), sents = [];
  for (const s of String(text ?? '').split(/\n+|(?<=다\.)\s+/)) { const t = s.replace(/^\s*(?:[0-9가-하]{1,2}[).]|[①-⑳])\s*/, '').replace(/\s+/g, ' ').trim(); if (t.length >= 12 && t.length <= 400 && !seen.has(t)) { seen.add(t); sents.push(t); } }
  const pick = (re, also) => sents.find((s) => re.test(s) && (!also || also.test(s)));
  const main = pick(/주\s*타격\s*방향|주공\s*방향|주\s*접근로/, /적/), sub = pick(/보조\s*타격\s*방향|조공\s*방향|보조\s*접근로/, /적/);
  const inf = sents.find((s) => s !== main && s !== sub && /침투|우회대/.test(s) && /일대|축선|방향|접근로/.test(s) && /적|우회대/.test(s) && /것이다|판단|예상/.test(s));
  return [main, sub, inf].filter(Boolean).filter((s, i, l) => l.indexOf(s) === i).join('\n').slice(0, 1300);
}
// 명령서가 이름 붙인 축선 { main, sub, inf } (글 그대로). 「적 주타격방향: 6번 및 424번 도로 축선 / …」 꼴 · 「… 축선을 주타격방향으로」 꼴 · 「… 일대에서는 … 우회대가 … 침투」 꼴
export function axisNames(text) {
  const t = String(text ?? ''), out = {};
  for (const part of t.split(/\s*(?:\/|\n|;|,\s*(?=적\s))\s*/)) {
    const m = part.match(/(주\s*타격\s*방향|주공\s*방향|주\s*접근로|보조\s*타격\s*방향|조공\s*방향|보조\s*접근로|침투\s*방향|침투로)\s*[:：]\s*(.+)$/);
    if (m) { const k = /^주/.test(m[1]) ? 'main' : /^(보조|조공)/.test(m[1]) ? 'sub' : 'inf'; if (!out[k]) out[k] = m[2]; }
  }
  const tail = (s) => String(s || '').replace(/^.*인\s+/, '').replace(/\s+/g, ' ').trim();
  if (!out.main) { const m = t.match(/([가-힣0-9·\s]{2,30}?축선)[을를]\s*주\s*타격\s*방향/); if (m) out.main = tail(m[1]); }
  if (!out.sub) { const m = t.match(/보조\s*타격\s*방향은\s*(?:[가-힣0-9·\s]{2,30}?축선인\s+)?([가-힣0-9·\s]{2,40}?축선)/); if (m) out.sub = tail(m[1]); }
  if (!out.inf) { const m = t.match(/([가-힣0-9·]+(?:\s(?:및|과|와)\s[가-힣0-9·]+)?\s?(?:도로\s)?(?:일대|축선))에서는?[^.。]{0,80}?침투/); if (m) out.inf = tail(m[1]); }
  for (const k of Object.keys(out)) out[k] = cut(String(out[k]).replace(/\s+/g, ' ').trim(), 60);
  return out;
}
// 축선 글 → 도로 · 지명 낱말 (「6번 및 424번 도로 축선」 → 6번 · 424번 / 「후군동길 축선」 → 후군동길 / 「408번 및 6번 도로 일대(중대급 우회대)」 → 408번 · 6번)
export const axisKey = (s) => String(s ?? '').replace(/\([^)]*\)/g, '').replace(/도로|축선|일대|방향|지역/g, '').replace(/\s+/g, '');
export const axisTokens = (s) => String(s ?? '').replace(/\([^)]*\)/g, ' ').split(/\s*(?:및|·|,|~|와\s|과\s)\s*/).map(axisKey).filter((x) => x.length >= 2 && x.length <= 14);
// 명령서 축선 → 도형 없는 행 (지형 자료가 없을 때 교관이 채울 표의 첫 줄들 — 궤도 유형에 주 · 보조, 도보 유형에 침투)
export function axisRows(text) {
  const out = axisNames(text);
  return renumber(CLS.filter((k) => out[k]).map((k, i) => ({ id: '', t: k === 'inf' ? 'foot' : 'trk', g: 'o' + i + k, src: 'ord', cls: k, basis: 'ord', axis: '', ech: '', name: out[k], repW: 0, minW: 0, chokeMgrs: '', km: 0, from: '', to: '', corridors: 0, b: [], k: [], facts: { o: '', c: '', ob: '' }, enemyUse: '', blueCounter: '' })));
}

// 분석이 낡았는지 견줄 지문: 책임지역 고리 · 도착 구역 · 적 부대 자리 · 과제 유형 (5자리 = 약 1 m 로 반올림)
export function avenueFp({ rings = [], units = [], type = '' } = {}) {
  let h = 5381, cnt = 0;
  const eat = (s) => { for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; };
  for (const ring of rings) { eat('|'); for (const p of Array.isArray(ring) ? ring : []) if (isLL(p)) { eat(r5(p[0]).toFixed(5) + ',' + r5(p[1]).toFixed(5) + ';'); cnt++; } }
  eat('#');
  for (const u of Array.isArray(units) ? units : []) if (u && isLL(u.lnglat)) { eat(String(u.unit ?? '') + '@' + r5(u.lnglat[0]).toFixed(5) + ',' + r5(u.lnglat[1]).toFixed(5) + ';'); cnt++; }
  eat('#' + type);
  return cnt ? cnt + '-' + h.toString(36) : '';
}

// 저장 (brief.ipb.avenue) — 정해진 칸만 · 크기 제한 (server tasks/author.js ipbOf 가 부른다). 지도 도형은 여기 없다 (파일 — server map/avenues.js)
const pt = (p) => (isLL(p) ? [r5(p[0]), r5(p[1])] : null);
const nn = (x, max) => { const v = Number(x); return Number.isFinite(v) && v >= 0 ? Math.min(max, v) : 0; };
export function avenueSave(v) {
  const out = { hq: cut(v?.hq, 1300), widths: widthsOf(v?.widths), slope: slopeOf(v?.slope), type: typeOf(v?.type) };
  const rows = (Array.isArray(v?.rows) ? v.rows : []).slice(0, 24).map((r, i) => {
    const ed = [...new Set((Array.isArray(r?.ed) ? r.ed : []).filter((f) => AV_EDIT.includes(f)))];
    return {
      id: /^A\d{1,2}$/.test(String(r?.id)) ? String(r.id) : '', t: typeOf(r?.t), g: idOf(r?.g) || 'h' + i, src: ['auto', 'hand', 'ord'].includes(r?.src) ? r.src : 'hand',
      cls: CLS.includes(r?.cls) ? r.cls : 'sub', basis: ['ord', 'ter'].includes(r?.basis) ? r.basis : '', axis: cut(r?.axis, 40), ech: AV_ECH.includes(r?.ech) ? r.ech : '', name: cut(r?.name, 60),
      repW: Math.round(nn(r?.repW, 99999)), minW: Math.round(nn(r?.minW, 99999)), chokeMgrs: cut(r?.chokeMgrs, 24), km: Math.round(nn(r?.km, 999) * 10) / 10,
      from: cut(r?.from, 40), to: cut(r?.to, 40), corridors: Math.round(nn(r?.corridors, 20)),
      b: (Array.isArray(r?.b) ? r.b : []).slice(0, 4).map((x) => ({ n: /^B\d{1,2}$/.test(String(x?.n)) ? String(x.n) : '', w: Math.round(nn(x?.w, 99999)), mgrs: cut(x?.mgrs, 24), ll: pt(x?.ll) })).filter((x) => x.ll),
      k: (Array.isArray(r?.k) ? r.k : []).slice(0, 4).map((x) => ({ n: /^K\d{1,2}$/.test(String(x?.n)) ? String(x.n) : '', name: cut(x?.name, 40), ll: pt(x?.ll) })).filter((x) => x.ll),
      facts: { o: cut(r?.facts?.o, 160), c: cut(r?.facts?.c, 160), ob: cut(r?.facts?.ob, 160) }, enemyUse: cut(r?.enemyUse, 160), blueCounter: cut(r?.blueCounter, 160),
      ...(ed.length ? { ed } : {})
    };
  });
  // 번호가 없거나 유형 안에서 겹치면 다시 매긴다
  const seen = new Set(), bad = rows.some((r) => { const k = r.t + r.id; if (!r.id || seen.has(k)) return true; seen.add(k); return false; });
  out.rows = bad ? renumber(rows) : rows;
  out.gone = (Array.isArray(v?.gone) ? v.gone : []).slice(0, 40).map((x) => idOf(x)).filter(Boolean);
  out.miss = (Array.isArray(v?.miss) ? v.miss : []).slice(0, 6).map((x) => cut(x, 20)).filter(Boolean);
  const a = v?.an;
  if (a && typeof a === 'object') out.an = { ring: cut(a.ring, 40).replace(/[^\w-]/g, ''), v: Number.isFinite(Number(a.v)) ? Number(a.v) : 0, w: cut(a.w, 80).replace(/[^\d_-]/g, ''), s: cut(a.s, 12).replace(/[^\d-]/g, ''), at: cut(a.at, 30), by: ['units', 'edge', 'atk'].includes(a.by) ? a.by : '', geo: a.geo ? 1 : 0 };
  return out;
}
