// 모범답안 방책도 (AI 채우기의 마지막 — 사용자 2026-11-12 「방책도 그려줘야지 · aetem 참고」 「방책수립에 적방책, 아방책 다 들어가야지」).
//   aetem 원칙 (coa/variant_sketch): 사실은 그대로, 추정만 옮기고, 지어내지 않는다.
//   · 적 방책 (최유력, 모든 방책 공통): 상급부대 적 작전예상도 (적 시트) 의 부호 · 축선 · 선 중 우리 관심지역 (없으면 작전지역) 근처의 것
//   · 아군 방책 (기동, 방책 1): 작전투명도의 통제수단 (지경선 · 전단 · 통제선) 그대로 + 중대 배치 — 사내 AI 가 작전개념대로
//     부대마다 「놓을 곳」 을 명령서 지명 · 책임지역 구역 이름 중에서만 고른다 (좌표를 지어내지 않게). 지형 계산은 하지 않는다 (개략)
//   이미 그린 도/서식은 건드리지 않는다 (그 층 · 방책에 판이 있으면 건너뜀).
import { one, run, now, J, P } from '../db.js';
import { orderGeo, enemySheetsOf } from '../hq/orderGeo.js';
import { chat, parseJSON } from './compare.js';
import { keyTouched } from '../answers/model.js';
import { echelonOf } from '../../../shared/echelon.js';

const inRing = ([x, y], ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const centerOf = (ring) => [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length];
const grow = (ring, k = 0.15) => { const [cx, cy] = centerOf(ring); return ring.map(([x, y]) => [cx + (x - cx) * (1 + k), cy + (y - cy) * (1 + k)]); };
const ptsOf = (sh) => (Array.isArray(sh.points) ? sh.points.filter((p) => Array.isArray(p) && Number.isFinite(+p[0])) : []);
const isCm = (s) => s.type === 'boundary' || s.preset_id === 'pl' || (s.preset_id === 'feba_pt' && !!String(s.label?.text || s.designation || '').trim());
// 연대 (17) 추가 · 제대를 모를 때의 기본 = 작전 부대의 예하 제대 (dflt — 대대 과제는 전과 같이 중대 15) (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」)
const ECH = { 분대: '12', 반: '13', 소대: '14', 중대: '15', 대대: '16', 연대: '17' };
const ENT = [[/전차|기갑/, '120500'], [/기계화/, '121102'], [/정찰|수색/, '121300'], [/공병/, '140700'], [/박격포|화기/, '130800'], [/포병|포대/, '130300'], [/방공/, '130100'], [/저격/, '121700']];
const blueSidc = (name, ech, dflt = '15') => `10031000${ECH[ech] || dflt}${(ENT.find(([re]) => re.test(name)) || [null, '121100'])[1]}0000`;
const LAYER = (name) => [{ id: 'L1', name, visible: true, opacity: 1 }];

function hasOverlay(sid, layer, coa) { return !!one('SELECT id FROM overlays WHERE submission_id = ? AND layer = ? AND coa = ? LIMIT 1', sid, layer, String(coa)); }
function putOverlay(sid, layer, coa, name, shapes) {
  if (!shapes.length || hasOverlay(sid, layer, coa)) return 0;
  run("INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, auto, created_at) VALUES (?, ?, ?, 1, ?, '[]', 'geo', ?, ?, 0, ?)",
    sid, layer, String(coa), name, J(shapes), J(LAYER(name)), now());
  const tid = one('SELECT task_id FROM submissions WHERE id = ?', sid)?.task_id; if (tid) keyTouched(tid); // 모범답안 그림이 생기면 AI 판정 다시 (2분 뒤)
  return shapes.length;
}

// t = task row · sid = 답안지 (is_key) id · ai = { concept, cells, intent } (앞 단계 AI 결과) · ctx = { head, problem }
// 지시문 (시험 test/echelon.test.js 가 대대 과제의 글자를 견준다) — 「대대급」 은 작전 부대대로
export const placeSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP 교육의 교관 보조다. 작전개념에 맞게 부대를 놓을 곳을 목록에서만 고른다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).`;
export const sketchSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP 교육의 교관 보조다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).`;
// 부대 놓기 질문의 끝 (우리 부대 · 예하 호칭 · 출력 예시) — 대대: 우리 대대 · 1중대 · 「중대 · 소대 · 대대」 / 중대: 1소대 · 「소대 · 분대 · 중대」 / 연대: 1대대 · 「대대 · 중대 · 연대」
export const placeAsk = (unit, names) => { const e = echelonOf(unit); return `이 작전개념대로 우리 ${e.self}의 예하 부대를 지도에 놓는다. 놓을 곳은 아래 목록의 이름 중에서만 고른다 (목록에 없는 곳 금지):\n${names.map((x) => '- ' + x).join('\n')}\n\n`
  + `출력 형식 (JSON만):\n{"units":[{"name":"1${e.sub}","echelon":"${e.sub}","at":"놓을 곳 이름 그대로","role":"주방어 북측"}]}\n4~8개 (${e.sub} · 예비 · 정찰 · 화기 등). echelon 은 ${e.sub} · ${e.sub2} · ${e.self} 중 하나.`; };
export async function drawKey(t, sid, ai, ctx) {
  const e = echelonOf(t.unit);
  const b = P(t.hq_bundle, null), br = P(t.brief, {});
  const d = b?.drawing;
  if (!d?.shapes?.length) return { enemy: 0, friendly: 0, why: '상급부대 투명도 없음' };
  const ao = d.shapes.filter((x) => x.layer === 'ipb_ao' && x.type === 'polygon');
  const aoi = ao.find((x) => /관심지역/.test(x.label?.text || ''))?.points, aoR = ao.find((x) => /작전지역/.test(x.label?.text || ''))?.points;
  const area = aoi?.length >= 3 ? grow(aoi, 0.1) : aoR?.length >= 3 ? grow(aoR, 0.5) : null;
  const near = (sh) => !area || ptsOf(sh).some((p) => inRing(p, area));
  let n = 0;
  const copy = (sh, pre) => ({ ...JSON.parse(JSON.stringify(sh)), id: `${pre}-${++n}`, layer: 'L1' });

  // 적 방책: 적 시트의 것 (관심지역 근처)
  const ids = new Set((d.layers || []).map((l) => l.id));
  const marked = (br.enemySheets || []).filter((x) => ids.has(x));
  const eSheets = new Set(marked.length ? marked : enemySheetsOf(b));
  const enemy = d.shapes.filter((x) => eSheets.has(x.layer) && near(x)).map((x) => copy(x, 'key-e'));

  // 아군: 작전투명도 통제수단
  const opsL = new Set((d.layers || []).filter((l) => /작전\s*투명도/.test(l.name || '')).map((l) => l.id));
  const cms = d.shapes.filter((x) => opsL.has(x.layer) && isCm(x) && near(x)).map((x) => copy(x, 'key-cm'));

  // 놓을 곳: 책임지역 구역 (구역 이름) + 명령서 지명 (작전지역 근처)
  const places = new Map();
  for (const z of d.shapes.filter((x) => x.layer === 'ipb_zones' && x.type === 'polygon' && /^auto-z-(?!sector)/.test(x.id) && !/label/.test(x.id))) {
    const lab = d.shapes.find((y) => y.id === z.id.replace(/-\d+$/, '-label'))?.label?.text || '';
    const nm = lab.replace(/\s*[\d.]+\s*km².*$/, '').trim();
    if (nm && !places.has(nm)) places.set(nm, centerOf(z.points));
  }
  if (!places.size && aoR?.length >= 3) places.set('작전지역 한가운데', centerOf(aoR));
  try {
    for (const p of orderGeo(b, b.geoText || []).points || []) {
      if (!p.name || !Array.isArray(p.ll) || (area && !inRing(p.ll, area))) continue;
      if (!places.has(p.name)) places.set(p.name, p.ll);
      if (places.size > 60) break;
    }
  } catch { /* 지명 없음 */ }

  let friendly = [...cms];
  // 놓을 곳이 셋 미만이면 (좌표가 가려진 명령서 — 「DG0000□」) 부대를 한 점에 몰아 놓게 되니 그리지 않는다
  if (places.size >= 3) {
    const prompt = `${ctx.head}\n\n문제지:\n${ctx.problem.slice(0, 3500)}\n\n모범답안 방책 1:\n- 작전의 틀: ${(ai.cells || []).join(' / ')}\n- 작전개념: ${ai.concept || ''}\n- 지휘관 의도: ${ai.intent || ''}\n\n`
      + placeAsk(t.unit, [...places.keys()]);
    const j = parseJSON(await chat(placeSystem(t.unit), prompt, 1500));
    const used = {};
    for (const u of (Array.isArray(j.units) ? j.units : []).slice(0, 10)) {
      const at = places.get(String(u?.at || '').trim());
      const name = String(u?.name || '').trim().slice(0, 30);
      if (!at || !name) continue;
      const k = String(u.at), m = (used[k] = (used[k] || 0) + 1) - 1;
      const ll = [at[0] + (m % 3) * 0.004 - 0.004 * (m > 0 ? 1 : 0), at[1] - Math.floor(m / 3) * 0.003];
      friendly.push({ id: `key-u-${++n}`, type: 'unit', side: 'blue', layer: 'L1', sidc: blueSidc(name, String(u.echelon || ''), e.subCode), designation: name, ...(u.role ? { note: String(u.role).slice(0, 40) } : {}), points: [ll] });
    }
  }
  // 개략 배치 (좌표 없는 명령서 · 명령서 그림을 지도에 못 맞춘 경우 — 사용자 2026-11-12 「도면 안 그려줄거야? 적방책 포함 기동 정보 화력 방호 지속지원 지휘통제」):
  //   우리 작전지역 가운데에 대대 정면 (폭 5km · 깊이 6km) 을 두고 교리 배치 틀로 그린다 — 적 방향만 사내 AI 가 명령서에서 고른다. 판 이름에 「개략」
  // 개략 틀은 방어 배치 (FEBA · 주방어 · 역습축선 …) — 공격 과제에는 그리지 않는다 (공격 답안이 방어 기준과 견줘져 도/서식이 「상이」 였다, AI 점검 2026-11-18)
  const sk = t.type === 'def' && aoR?.length >= 3 ? await sketch(t, ai, ctx, aoR).catch((e) => { console.error('keySketch', t.id, e.message); return null; }) : null;
  const rough = !!sk;
  if (sk && !enemy.length) enemy.push(...sk.enemy);
  if (sk && places.size < 3) friendly = [...cms, ...sk.friendly];
  const out = {
    enemy: putOverlay(sid, 'enemy', 'common', rough && !d.shapes.some((x) => eSheets.has(x.layer)) ? '적 방책 (최유력 · 개략)' : '적 방책 (최유력)', enemy),
    friendly: putOverlay(sid, 'friendly', '1', places.size < 3 && rough ? '기동 방책도 (방책 1 · 개략)' : '기동 방책도 (방책 1)', friendly)
  };
  if (sk) for (const k of ['intel', 'fire', 'obstacle', 'sustain', 'c2']) out[k] = putOverlay(sid, k, '1', `${SK_NAME[k]} (방책 1 · 개략)`, sk[k]);
  if (sk && out.fire) out.fireAttr = sk.fireAttr;
  return out;
}

const SK_NAME = { intel: '정보', fire: '화력', obstacle: '방호', sustain: '지속지원', c2: '지휘통제' };
const COL = { blue: '#1F5FA8', feba: '#1A211D', red: '#C0392B', intel: '#5B3A8C', fire: '#B8560F', obstacle: '#5B3A1E', sustain: '#2E6B3A', c2: '#3A4A5C' };
const redSidc = (name, ech) => blueSidc(name, ech).replace(/^1003/, '1006');
// 교리 배치 틀: (u 정면 0~1 · v 깊이 — 0 = 적 쪽 전단 앞, 1 = 후방) → 경위도
async function sketch(t, ai, ctx, ring) {
  const center = centerOf(ring);
  // 작전 부대별 호칭 (우리 부대 · 예하 · 지휘소 · 보급소 이름) — 정면 폭 · 깊이 · 적 규모 같은 수치는 그대로 (학교 기준 없음, 사용자 2026-12-03 작전 부대별)
  const e = echelonOf(t.unit);
  const j = parseJSON(await chat(sketchSystem(t.unit),
    `${ctx.head}\n\n문제지:\n${ctx.problem.slice(0, 3500)}\n\n우리 ${e.self} 정면에서 적이 오는 방향을 고른다 (지도 위 북 · 남 · 동 · 서 중 하나). 출력: {"dir":"북"}`, 200).catch(() => ({})));
  const dir = { 북: [0, 1], 남: [0, -1], 동: [1, 0], 서: [-1, 0] }[String(j?.dir || '').trim()[0]] || [0, 1];
  const r = [-dir[0], -dir[1]], l = [-r[1], r[0]];
  const kx = 111 * Math.cos((center[1] * Math.PI) / 180), ky = 111;
  // 크기: 작전지역에 맞춘다 (5km 고정이면 지도 한 장 크기 작전지역에서 점처럼 보였다 — 사용자 2026-11-12 「도면은 어떻게 안되는거야?」).
  //   정면 폭 = 작전지역 폭의 55% · 깊이 v -1.5 ~ 1.25 가 작전지역 깊이의 90% (폭 3~10km · 깊이 단위 1.5~4km)
  const km = ring.map(([x, y]) => [(x - center[0]) * kx, (y - center[1]) * ky]);
  const span = (a) => Math.max(...km.map((p) => p[0] * a[0] + p[1] * a[1])) - Math.min(...km.map((p) => p[0] * a[0] + p[1] * a[1]));
  const W = Math.min(10, Math.max(3, span(l) * 0.55)), D = Math.min(4, Math.max(1.5, (span(r) * 0.9) / 2.75));
  const P = (u, v) => { const x = (u - 0.5) * W * l[0] + (v + 0.125) * D * r[0], y = (u - 0.5) * W * l[1] + (v + 0.125) * D * r[1]; return [+(center[0] + x / kx).toFixed(6), +(center[1] + y / ky).toFixed(6)]; };
  const preset = (k, pid, pts, text, color, w = 2) => ({ id: id(k), type: 'preset', preset_id: pid, layer: 'L1', points: pts, style: { stroke: color, stroke_width: w }, label: { text, color, anchor: 'center' } });
  let n = 0;
  const id = (k) => `key-${k}-${++n}`;
  const line = (k, pts, text, color, dash = false, w = 2) => ({ id: id(k), type: 'line', layer: 'L1', points: pts, style: { stroke: color, stroke_width: w, ...(dash ? { stroke_dasharray: '8 6' } : {}) }, label: { text, color } });
  const arrow = (k, pts, text, color, w = 3, dash = false) => ({ ...line(k, pts, text, color, dash, w), type: 'arrow' });
  const poly = (k, pts, text, color) => ({ id: id(k), type: 'polygon', layer: 'L1', points: pts, style: { stroke: color, stroke_width: 2, fill: color, fill_opacity: 0.12 }, label: { text, color } });
  const box = (k, u0, v0, u1, v1, text, color) => poly(k, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], text, color);
  const label = (k, u, v, text, color) => ({ id: id(k), type: 'label', layer: 'L1', points: [P(u, v)], label: { text, color } });
  const unit = (side, name, ech, u, v, note) => ({ id: id(side), type: 'unit', side, layer: 'L1', sidc: (side === 'red' ? redSidc : blueSidc)(name, ech), designation: name, ...(note ? { note: String(note).slice(0, 40) } : {}), points: [P(u, v)] });

  // 예하 중대: 7단계 예하부대 과업 (부대: 과업) — 예비 · 전투전초 · 화기를 가려 앞 둘은 전방
  const subs = String(ai.sub || '').split('\n').map((x) => x.match(/^\s*([^:：]{1,14})[:：]\s*(.*)$/)).filter(Boolean).map((m) => ({ name: m[1].trim(), task: m[2] }));
  const co = subs.filter((x) => x.name.includes(e.sub) && !/화기|본부/.test(x.name)); // 기동부대 = 예하 호칭 (대대 과제는 「중대」 — 전과 같다)
  const reserve = co.find((x) => /예비|역습|기동타격/.test(x.task)) || co[2];
  const outpost = co.find((x) => x !== reserve && /전투전초|경계/.test(x.task));
  const fwd = co.filter((x) => x !== reserve).slice(0, 2);
  while (fwd.length < 2) fwd.push({ name: `${fwd.length + 1}${e.sub}`, task: '' });
  const ea = (String(ctx.problem).match(/화력격멸지역\s*([가-힣]{2})?\s*[“"'‘]\s*([^”"'’\s]{1,6})\s*[”"'’]/) || []).slice(1).filter(Boolean).join(' ') || 'EA 1';

  const friendly = [
    preset('f', 'feba', [P(-0.05, 0.3), P(1.05, 0.3)], 'FEBA', COL.feba, 2.5),
    line('f', [P(0, -0.35), P(0, 1.05)], `${e.self} 전투지경선`, COL.feba, false, 1.5),
    line('f', [P(1, -0.35), P(1, 1.05)], `${e.self} 전투지경선`, COL.feba, false, 1.5),
    line('f', [P(0.5, 0.3), P(0.5, 0.68)], `${e.sub} 전투지경선`, COL.blue, false, 1.5),
    unit('blue', fwd[0].name, e.sub, 0.25, 0.42, '전방 · 주방어'),
    unit('blue', fwd[1].name, e.sub, 0.75, 0.42, '전방 · 주방어'),
    ...(reserve ? [unit('blue', reserve.name, e.sub, 0.5, 0.8, '예비 · 역습'), arrow('f', [P(0.5, 0.76), P(0.38, 0.58), P(0.3, 0.46)], '역습축선', COL.blue, 4)] : []),
    // 전투전초 = 예하 부대(-) · 한 단계 아래 제대 부호 · 없으면 상급부대 것 (대대 과제의 「전투전초 (여단)」 은 전과 같게)
    ...(outpost ? [unit('blue', outpost.name.endsWith(e.sub) ? `${outpost.name}(-)` : outpost.name, e.sub2, 0.5, -0.12, '전투전초 · 철수 후 주방어')] : [label('f', 0.5, -0.12, e.key === 'bn' ? '전투전초 (여단)' : `전투전초 (${e.higher})`, COL.blue)]),
    ...subs.filter((x) => /화기/.test(x.name)).slice(0, 1).map((x) => unit('blue', x.name, e.sub, 0.5, 0.62, '화력지원'))
  ];
  const enemy = [
    unit('red', '적 보병대대 (1제대)', '대대', 0.3, -0.75, '주공'),
    unit('red', '적 보병대대 (1제대)', '대대', 0.75, -0.75, '조공'),
    unit('red', '적 전차중대', '중대', 0.42, -0.95, '주공 증원'),
    unit('red', '적 보병대대 (2제대)', '대대', 0.5, -1.45, '2제대 · 전과확대'),
    arrow('e', [P(0.32, -1.25), P(0.36, -0.4), P(0.4, 0.38)], '적 주공', COL.red, 5),
    arrow('e', [P(0.78, -1.25), P(0.76, -0.4), P(0.72, 0.38)], '적 조공', COL.red, 3),
    arrow('e', [P(0.05, -0.9), P(-0.05, 0.2), P(0.1, 0.75)], '침투 · 우회 (특수전부대)', COL.red, 2, true)
  ];
  const intel = [
    box('i', 0.28, -0.7, 0.44, -0.55, 'NAI 1 (적 주공)', COL.intel),
    box('i', 0.68, -0.7, 0.84, -0.55, 'NAI 2 (적 조공)', COL.intel),
    box('i', 0.3, -0.05, 0.5, 0.08, 'TAI 1', COL.intel),
    preset('i', 'op', [P(0.3, 0.24)], 'OP 1', COL.intel), preset('i', 'op', [P(0.72, 0.24)], 'OP 2', COL.intel),
    arrow('i', [P(0.5, 0.3), P(0.45, -0.1), P(0.36, -0.5)], '정찰경로', COL.intel, 2, true)
  ];
  const fire = [
    preset('fi', 'ea', [P(0.22, 0.02), P(0.58, 0.02), P(0.6, 0.2), P(0.2, 0.2)], `화력격멸지역 ${ea}`, COL.fire),
    preset('fi', 'circular_target', [P(0.36, -0.5)], 'AB1001', COL.fire), preset('fi', 'circular_target', [P(0.76, -0.45)], 'AB1002', COL.fire), preset('fi', 'circular_target', [P(0.4, 0.11)], 'AB1003', COL.fire), preset('fi', 'trp', [P(0.62, 0.05)], 'TRP 1', COL.fire),
    line('fi', [P(0.1, 0.26), P(0.9, 0.26)], '최후방어사격 (FPF)', COL.fire, true),
    line('fi', [P(-0.1, -1.0), P(1.1, -1.0)], '화력지원협조선 (FSCL)', COL.fire, true)
  ];
  const obstacle = [
    preset('o', 'minefield', [P(0.25, 0.1), P(0.55, 0.1), P(0.55, 0.16), P(0.25, 0.16)], '지뢰지대', COL.obstacle),
    preset('o', 'wire', [P(0.12, 0.27), P(0.88, 0.27)], '철조망', COL.obstacle),
    label('o', 0.75, 0.12, '대전차 장애물', COL.obstacle),
    label('o', 0.5, 0.55, '방호 · 화생방 제독소', COL.obstacle)
  ];
  const sustain = [
    label('s', 0.4, 0.95, `${e.self} 보급소`, COL.sustain), label('s', 0.62, 0.95, `${e.self} 치료소`, COL.sustain),
    line('s', [P(0.5, 1.25), P(0.5, 0.95), P(0.5, 0.7)], '보급로 (MSR)', COL.sustain, true),
    line('s', [P(0.6, 0.95), P(0.75, 1.25)], '환자 후송로', COL.sustain, true)
  ];
  const c2 = [
    label('c', 0.45, 0.88, `${e.self} 지휘소 (주)`, COL.c2), label('c', 0.5, 0.52, '전방 지휘소 (TAC)', COL.c2),
    label('c', 0.8, 0.9, '예비 지휘소', COL.c2), label('c', 0.5, 0.35, '통신 중계소', COL.c2)
  ];
  const tg = fire.filter((x) => x.preset_id === 'circular_target');
  const fireAttr = Object.fromEntries(tg.map((x, i) => [x.id, [
    { means: '제100포병대대 (여단 직접지원)', prio: '2', cond: '적 주공이 NAI 1 통과 시' },
    { means: '81밀리 박격포 · 포병', prio: '3', cond: '적 조공이 NAI 2 통과 시' },
    { means: '포병 · CAS · 공격헬기 통합', prio: '1', cond: '적 주력이 화력격멸지역 진입 시' }][i] || {}]));
  return { enemy, friendly, intel, fire, obstacle, sustain, c2, fireAttr };
}
