// 문제지 「지형분석」 탭 — aetem 분석 결과를 우리 모양으로 줄이는 순수 함수 (express · DB 없음 — test/terrain.test.js).
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」
//    「aetem의 지형분석을 왜 그대로 못 가져와? … 조금이라도 비슷하긴 해야할 것 아냐」)
//   aetem 지형분석 카드와 같은 구성: 핵심지형 표 (지형명 · 고려사항 · 등급 · 좌표) + 탭마다 「지형 효과」 (요약 문장 · 세부 항목 줄) + 히트맵 범례.
//   숫자는 aetem 이 준 것만 옮긴다 — 지어내지 않는다. 우리에게 없는 것 (aetem 상황 DB 의 적 관측소 · 이동장애물 · 도로 차단) 에 기대는 줄은 뺀다.
import { hillName, ctlOf, inRing as inRingT, TB_TABS, S_KEYS, ROWS_V, MIG_V } from '../../../shared/terrainRows.js';
import { avenueSave } from '../../../shared/avenueRows.js';
// O = 관측소에서 보이는 곳 (아군 관측) · Or = 적 부대 자리에서 보이는 곳 (적 관측) · F = 사계 (3 km 가시선 — 아군만 / 양측 / 적만) — 뒤의 둘은 관측·사계 탭의 보기 나눔 단추로 본다 (aetem 관측·사계 탭의 세 보기 · 검수 2026-12-03)
export const HEAT = ['O', 'C', 'Ob', 'Or', 'F'];        // 히트맵이 있는 탭 (핵심지형 K 는 표식만 · 접근로 A 는 선만 — aetem 의 「접근로 밀도」 는 우리 접근로와 무관해 뺐다)
export const FACT_TABS = ['O', 'C', 'Ob'];   // 「지형 효과」 요약 문장이 있는 탭 (접근로는 표의 행에서 센다 — shared/terrainRows.js sumFacts)
export const AN_FORMAT = 3;                  // 저장된 분석의 모양 (an.f) — 다르면 화면이 옛 분석으로 보고 다시 돌린다
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const ll = (p) => Array.isArray(p) && p.length >= 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const str = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// 선을 n 점으로 솎는다 (처음 · 끝은 그대로) — aetem 접근로는 수백 ~ 수천 점
export function thin(coords, n) {
  const c = (Array.isArray(coords) ? coords : []).filter(ll);
  if (c.length <= n) return c.map((p) => [p[0], p[1]]);
  return Array.from({ length: n }, (_, i) => c[Math.round(i * (c.length - 1) / (n - 1))]).map((p) => [p[0], p[1]]);
}
// 선 길이 km (대권 거리)
export function lineKm(coords) {
  let m = 0;
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = coords[i - 1], [x2, y2] = coords[i], R = 6371.0088, d = Math.PI / 180;
    const a = Math.sin((y2 - y1) * d / 2) ** 2 + Math.cos(y1 * d) * Math.cos(y2 * d) * Math.sin((x2 - x1) * d / 2) ** 2;
    m += 2 * R * Math.asin(Math.sqrt(a));
  }
  return m;
}

// aetem /ocoka/terrain-facts 응답 → { O|C|Ob: { sum: [문장], rows: [{ label, value }] } }
//   뺀다: 값이 없는 줄 (pending · 미배치) · 적 관측소 / 화력우세·경합 / 적 관측 아래 아군 진지 (적 OP 를 우리가 넘기지 않는다) · 이동장애물·도로 차단 (aetem 상황 DB — 우리에겐 늘 0건)
//   「아군 관측소」 줄 (우리가 넘긴 관측소 후보 목록) 도 뺀다 — 화면이 번호 (OP1 …) 붙은 목록으로 따로 보인다 (사용자 2026-12-03 「제대로 식별되는 정보가 없어」)
const DROP_ROW = /적 관측|화력우세|이동장애물|도로 차단|^아군 관측소$/;
const DROP_SUM = /적 관측 아래|분석 후 요약/;
export function factsOf(body) {
  const out = {};
  for (const k of ['O', 'C', 'Ob']) {
    const rows = (Array.isArray(body?.[k]) ? body[k] : []).filter((r) => r && !r.pending && r.value != null && String(r.value).trim() && !DROP_ROW.test(String(r.label || '')))
      .slice(0, 30).map((r) => ({ label: str(r.label, 60), value: str(r.value, 200) }));
    const sum = (Array.isArray(body?.summary?.[k]) ? body.summary[k] : []).map((s) => str(s, 300).replace(/,\s*이동장애물 \d+건\s*·\s*도로 차단 \d+건/, '')).filter((s) => s && !DROP_SUM.test(s)).slice(0, 6);
    out[k] = { sum, rows };
  }
  return out;
}
// 「관측소 후보」 줄의 값 「OP 1(752m) · 691고지(669m)」 → [{ name, elev }] (넘긴 점 순서 그대로일 때만 — 개수가 다르면 빈 목록)
//   aetem 이 가장 가까운 봉우리 지명 · 해발을 붙여 준다. 지명이 없는 점 (「OP n」) 은 name '' — 해발만 쓴다
export function peakNames(body, n) {
  const row = (Array.isArray(body?.O) ? body.O : []).find((r) => r && /^아군 관측소$/.test(String(r.label || '')) && typeof r.value === 'string');
  const parts = row ? row.value.split(' · ') : [];
  if (!n || parts.length !== n) return [];
  return parts.map((p) => { const m = p.match(/^(.*?)\((\d+(?:\.\d+)?)\s*m\)$/); const name = (m ? m[1] : p).trim(); return { name: /^OP\s*\d+$/.test(name) ? '' : name.slice(0, 40), elev: m ? Number(m[2]) : null }; });
}
// 중요지형지물 후보 (analyze-region features.key_terrain) → 표 행. 지형명 = aetem 지명 · 없으면 봉우리 이름 (해발) · 이름 없는 봉우리는 「752고지」 (사용자 2026-12-03 — 「무명고지 (752 m)」 대신) · 모르면 빈 칸
//   선정 사유 (note) = aetem 이 준 까닭 (「관측우세, 사격우세」) — 교관이 고쳐 쓴다. 등급 = aetem 등급 (1 ~ 4 — 표에는 없다 · 저장만)
//   ring (작전지역) 을 주면 밖의 행에 out (「지역 밖」 꼬리표) · routes ([{ n: 'A1', pts }] — 새 접근로) 를 주면 ctl (통제 접근로 — 선에서 2 km 안 「A1 · A2」)
export function ktRows(features, names = [], ring = null, routes = []) {
  return (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'Point' && ll(f.geometry.coordinates)).slice(0, 30).map((f, i) => {
    const p = f.properties || {}, nm = names[i] || {}, at = [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])];
    // aetem 이 붙인 이름이 「691고지」 인데 그 점의 해발이 다르면 (669 m) 그 봉우리가 아니라 부근이다 (hillName)
    const name = hillName(str(p.name, 40) || nm.name, nm.elev) || str(p.name, 40);
    const g = Number(p.grade), ctl = ctlOf(at, routes);
    // 까닭 가운데 「접근로 통제」 는 aetem 이 지역에 미리 계산해 둔 옛 고정 경로 이야기다 (이 과제의 접근로가 아니다) — 싣지 않는다 (검수 2026-12-03)
    const note = str(p.reason, 200).split(/\s*,\s*/).filter((x) => x && !/접근로\s*통제/.test(x)).join(', ');
    return { id: 'kt' + (p.kt_id ?? i), name, note, grade: Number.isInteger(g) && g >= 1 && g <= 4 ? g : 0, ll: at, src: 'auto',
      ...(ctl ? { ctl } : {}), ...(Array.isArray(ring) && ring.length >= 3 && !inRingT(at, ring) ? { out: 1 } : {}) };
  });
}
// 병목 (애로지역) — shapefile 식으로 잘린 키 (candidat_1 · reason_tex · min_width_)
const BN_KIND = { road: '도로', structure: '구조물', terrain: '지형' };
export function bnRows(features) {
  return (Array.isArray(features) ? features : []).filter((f) => f?.geometry?.type === 'Point' && ll(f.geometry.coordinates)).slice(0, 60).map((f) => {
    const p = f.properties || {};
    return { ll: [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])], kind: BN_KIND[p.candidat_1] || '', why: str(p.reason_tex, 160) };
  });
}
// 저장 (brief.ipb.terrain 의 kt · ktGone · av · avGone · an) — 정해진 칸만 · 크기 제한 (server tasks/author.js ipbOf 가 부른다). 히트맵 그림은 여기 없다 (파일 — map/terrain.js)
const pt = (p) => (ll(p) ? [r5(Number(p[0])), r5(Number(p[1]))] : null);
// 표 저장: 행 40개 · 칸마다 길이 제한 · 고친 칸 (ed) 은 아는 이름만 · 모르는 것은 버린다
const SRC = ['auto', 'hand', 'ord'], CELL = 160, TB_ED = ['loc', 'an', 'blue', 'red', 'use'], KT_ED = ['name', 'note', 'ctl', 'mgrs', 'll', 'blue', 'red'];
const idOf = (x) => String(x ?? '').replace(/[^\w-]/g, '').slice(0, 32);
const edSave = (ed, all) => { if (ed === 1 || ed === true) return 1; const l = Array.isArray(ed) ? [...new Set(ed.filter((f) => all.includes(f)))] : []; return l.length ? l : null; };
const cut = (x, n) => String(x ?? '').slice(0, n);
export function tbSave(tb) {
  const out = {};
  for (const k of TB_TABS) {
    const t = tb?.[k];
    if (!t || typeof t !== 'object') continue;
    out[k] = {
      rows: (Array.isArray(t.rows) ? t.rows : []).slice(0, 40).map((r, i) => {
        const p = pt(r?.ll), ed = edSave(r?.ed, TB_ED);
        return { id: idOf(r?.id) || 'r' + i, k: ['op', 'rt', 'bn', 'x'].includes(r?.k) ? r.k : 'x', src: SRC.includes(r?.src) ? r.src : 'hand', loc: cut(r?.loc, 60), an: cut(r?.an, 240), blue: cut(r?.blue, CELL), red: cut(r?.red, CELL), use: cut(r?.use, CELL),
          ...(p ? { ll: p } : {}), ...(r?.out ? { out: 1 } : {}), ...(ed ? { ed } : {}) };
      }),
      gone: (Array.isArray(t.gone) ? t.gone : []).slice(0, 80).map(idOf).filter(Boolean)
    };
  }
  if (tb?.S && typeof tb.S === 'object') out.S = Object.fromEntries(S_KEYS.filter((k) => tb.S[k] && typeof tb.S[k] === 'object').map((k) => { const ed = edSave(tb.S[k].ed, ['fact', 'blue', 'red']); return [k, { fact: cut(tb.S[k].fact, 400), blue: cut(tb.S[k].blue, CELL), red: cut(tb.S[k].red, CELL), ...(ed ? { ed } : {}) }]; }));
  if (tb?.concl && typeof tb.concl === 'object') { const ed = edSave(tb.concl.ed, ['good', 'bad', 'key', 'etc']); out.concl = { good: cut(tb.concl.good, 200), bad: cut(tb.concl.bad, 200), key: cut(tb.concl.key, 200), etc: cut(tb.concl.etc, 1200), ...(ed ? { ed } : {}) }; }
  if (tb?.mig) out.mig = Number(tb.mig) >= MIG_V ? MIG_V : 1;
  // 행으로 옮기지 못한 명령서 서술 (원문 그대로 — 표 아래 읽기 전용 줄)
  if (tb?.ord && typeof tb.ord === 'object') { const o = Object.fromEntries([...TB_TABS, 'K'].filter((k) => String(tb.ord[k] ?? '').trim()).map((k) => [k, cut(tb.ord[k], 600)])); if (Object.keys(o).length) out.ord = o; }
  // AI 가 그 표를 채운 분석 (an.v) — 화면을 다시 열 때 또 부르지 않게
  if (tb?.ai && typeof tb.ai === 'object') out.ai = Object.fromEntries([...TB_TABS, 'K', 'S'].filter((k) => Number.isFinite(Number(tb.ai[k])) && Number(tb.ai[k]) > 0).map((k) => [k, Number(tb.ai[k])]));
  return out;
}
const factSave = (f) => ({ sum: (Array.isArray(f?.sum) ? f.sum : []).slice(0, 6).map((s) => String(s ?? '').slice(0, 300)), rows: (Array.isArray(f?.rows) ? f.rows : []).slice(0, 30).map((r) => ({ label: String(r?.label ?? '').slice(0, 60), value: String(r?.value ?? '').slice(0, 200) })) });
export function terrainSave(v) {
  const out = {};
  if (Array.isArray(v?.kt)) out.kt = v.kt.slice(0, 40).map((r, i) => {
    const g = Number(r?.grade), p = pt(r?.ll);
    const ed = edSave(r?.ed, KT_ED);
    return { id: String(r?.id ?? '').replace(/[^\w-]/g, '').slice(0, 24) || 'k' + i, name: String(r?.name ?? '').slice(0, 40), note: String(r?.note ?? '').slice(0, 200), grade: Number.isInteger(g) && g >= 0 && g <= 4 ? g : 0,
      mgrs: String(r?.mgrs ?? '').slice(0, 24), ...(p ? { ll: p } : {}), src: SRC.includes(r?.src) ? r.src : 'hand', ...(ed ? { ed } : {}),
      // 교관이 고른 등급 (aetem 중요지형 등급 3단계 — 1 다중·유일 접근로 감제 · 2 접근로 감제(점령) · 3 접근로 감제(관측)). 자동 값은 넣지 않는다 (aetem 의 감제 계산을 받지 못한다 — grade 는 옛 분기점 등급이라 화면에 쓰지 않는다)
      ...([1, 2, 3].includes(Number(r?.gr)) ? { gr: Number(r.gr) } : {}),
      // 표 칸 (사용자 2026-12-03 「서식 영역도 문제야」): 통제 접근로 · 아군 점령 시 · 적 점령 시 · 「지역 밖」
      ...(r?.ctl ? { ctl: String(r.ctl).slice(0, 40) } : {}), ...(r?.blue ? { blue: String(r.blue).slice(0, CELL) } : {}), ...(r?.red ? { red: String(r.red).slice(0, CELL) } : {}), ...(r?.out ? { out: 1 } : {}) };
  });
  // 표 (관측·사계 · 은폐·엄폐 · 장애물 의 행 + 지운 자동 행 · 종합 다섯 행 · 지형 평가 결론 · 메모를 옮겼는지) — shared/terrainRows.js
  if (v?.tb && typeof v.tb === 'object') out.tb = tbSave(v.tb);
  if (Array.isArray(v?.ktGone)) out.ktGone = v.ktGone.slice(0, 80).map((x) => String(x).replace(/[^\w-]/g, '').slice(0, 24)).filter(Boolean);
  // 접근로 (지형분석의 하위 탭 — 사용자 2026-12-03 「접근로를 왜 탭으로 뺐지..? 지형분석 안에 있어야지」): 표 행 · 목표 · 분석 지문 (shared/avenueRows.js avenueSave). 지도 도형은 파일 (map/avenues.js)
  if (v?.av && typeof v.av === 'object' && !Array.isArray(v.av)) out.av = avenueSave(v.av);
  const a = v?.an;
  if (a && typeof a === 'object') {
    const heat = {};
    for (const k of HEAT) {
      const h = a.heat?.[k], b = h?.b;
      if (!h || !Array.isArray(b) || b.length !== 4 || !b.every(num) || !(b[0] < b[2] && b[1] < b[3])) continue;
      const r = Array.isArray(h.r) && h.r.length === 4 && h.r.every(num) && h.r[0] < h.r[2] && h.r[1] < h.r[3] ? h.r.map(Number) : null; // 그림의 5186 사각형 (지도는 이 네 모서리에 편다 — shared/tm.js)
      heat[k] = { ...(h.title ? { title: String(h.title).slice(0, 30) } : {}), b: b.map(Number), ...(r ? { r } : {}), legend: (Array.isArray(h.legend) ? h.legend : []).slice(0, 8).filter((x) => x && typeof x.color === 'string' && /^[#\w(),.\s%]{1,40}$/.test(x.color)).map((x) => ({ color: x.color, label: String(x.label ?? '').slice(0, 40) })) };
    }
    out.an = {
      at: String(a.at ?? '').slice(0, 30), ring: String(a.ring ?? '').slice(0, 40), v: Number.isFinite(Number(a.v)) ? Number(a.v) : 0, f: Number(a.f) === AN_FORMAT ? AN_FORMAT : 0, heat,
      ...(Number(a.rv) === ROWS_V ? { rv: ROWS_V } : {}), ...(a.obLine ? { obLine: String(a.obLine).slice(0, 80) } : {}), // 표 행의 모양 · 장애물 표 위 한 줄
      facts: Object.fromEntries(FACT_TABS.map((k) => [k, factSave(a.facts?.[k])])),
      ops: (Array.isArray(a.ops) ? a.ops : []).slice(0, 12).map((o) => ({ ll: pt(o?.ll), name: String(o?.name ?? '').slice(0, 40) })).filter((o) => o.ll),
      bn: (Array.isArray(a.bn) ? a.bn : []).slice(0, 30).map((o) => ({ ll: pt(o?.ll), kind: String(o?.kind ?? '').slice(0, 10), why: String(o?.why ?? '').slice(0, 160) })).filter((o) => o.ll),
      ...(a.rt ? { rt: String(a.rt).replace(/[^A-Za-z0-9:.-]/g, '').slice(0, 40) } : {}),
      // 관측 그림 (O · Or · F) 의 판 (ov — 관측소 행이 바뀌면 그 그림만 다시 받는다) 과 그때의 관측소 지문 (ok)
      ...(Number(a.ov) > 0 ? { ov: Number(a.ov) } : {}), ...(a.ok ? { ok: String(a.ok).replace(/[^\w-]/g, '').slice(0, 24) } : {}) // 접근로 행 (관측 구간 · 은폐 / 노출 · 하천 도하) 을 만든 접근로 유형 · 그 분석 시각
    };
  }
  return out;
}
