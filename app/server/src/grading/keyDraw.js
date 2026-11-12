// 모범답안 방책도 (AI 채우기의 마지막 — 사용자 2026-11-12 「방책도 그려줘야지 · aetem 참고」 「방책수립에 적방책, 아방책 다 들어가야지」).
//   aetem 원칙 (coa/variant_sketch): 사실은 그대로, 추정만 옮기고, 지어내지 않는다.
//   · 적 방책 (최유력, 모든 방책 공통): 상급부대 적 작전예상도 (적 시트) 의 부호 · 축선 · 선 중 우리 관심지역 (없으면 작전지역) 근처의 것
//   · 아군 방책 (기동, 방책 1): 작전투명도의 통제수단 (지경선 · 전단 · 통제선) 그대로 + 중대 배치 — 사내 AI 가 작전개념대로
//     부대마다 「놓을 곳」 을 명령서 지명 · 책임지역 구역 이름 중에서만 고른다 (좌표를 지어내지 않게). 지형 계산은 하지 않는다 (개략)
//   이미 그린 도/서식은 건드리지 않는다 (그 층 · 방책에 판이 있으면 건너뜀).
import { one, run, now, J, P } from '../db.js';
import { orderGeo, enemySheetsOf } from '../hq/orderGeo.js';
import { chat, parseJSON } from './compare.js';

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
const ECH = { 분대: '12', 반: '13', 소대: '14', 중대: '15', 대대: '16' };
const ENT = [[/전차|기갑/, '120500'], [/기계화/, '121102'], [/정찰|수색/, '121300'], [/공병/, '140700'], [/박격포|화기/, '130800'], [/포병|포대/, '130300'], [/방공/, '130100'], [/저격/, '121700']];
const blueSidc = (name, ech) => `10031000${ECH[ech] || '15'}${(ENT.find(([re]) => re.test(name)) || [null, '121100'])[1]}0000`;
const LAYER = (name) => [{ id: 'L1', name, visible: true, opacity: 1 }];

function hasOverlay(sid, layer, coa) { return !!one('SELECT id FROM overlays WHERE submission_id = ? AND layer = ? AND coa = ? LIMIT 1', sid, layer, String(coa)); }
function putOverlay(sid, layer, coa, name, shapes) {
  if (!shapes.length || hasOverlay(sid, layer, coa)) return 0;
  run("INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, auto, created_at) VALUES (?, ?, ?, 1, ?, '[]', 'geo', ?, ?, 0, ?)",
    sid, layer, String(coa), name, J(shapes), J(LAYER(name)), now());
  return shapes.length;
}

// t = task row · sid = 답안지 (is_key) id · ai = { concept, cells, intent } (앞 단계 AI 결과) · ctx = { head, problem }
export async function drawKey(t, sid, ai, ctx) {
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
      + `이 작전개념대로 우리 대대의 예하 부대를 지도에 놓는다. 놓을 곳은 아래 목록의 이름 중에서만 고른다 (목록에 없는 곳 금지):\n${[...places.keys()].map((x) => '- ' + x).join('\n')}\n\n`
      + '출력 형식 (JSON만):\n{"units":[{"name":"1중대","echelon":"중대","at":"놓을 곳 이름 그대로","role":"주방어 북측"}]}\n4~8개 (중대 · 예비 · 정찰 · 화기 등). echelon 은 중대 · 소대 · 대대 중 하나.';
    const j = parseJSON(await chat('너는 한국군 대대급 MDMP 교육의 교관 보조다. 작전개념에 맞게 부대를 놓을 곳을 목록에서만 고른다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).', prompt, 1500));
    const used = {};
    for (const u of (Array.isArray(j.units) ? j.units : []).slice(0, 10)) {
      const at = places.get(String(u?.at || '').trim());
      const name = String(u?.name || '').trim().slice(0, 30);
      if (!at || !name) continue;
      const k = String(u.at), m = (used[k] = (used[k] || 0) + 1) - 1;
      const ll = [at[0] + (m % 3) * 0.004 - 0.004 * (m > 0 ? 1 : 0), at[1] - Math.floor(m / 3) * 0.003];
      friendly.push({ id: `key-u-${++n}`, type: 'unit', side: 'blue', layer: 'L1', sidc: blueSidc(name, String(u.echelon || '')), designation: name, ...(u.role ? { note: String(u.role).slice(0, 40) } : {}), points: [ll] });
    }
  }
  return {
    enemy: putOverlay(sid, 'enemy', 'common', '적 방책 (최유력)', enemy),
    friendly: putOverlay(sid, 'friendly', '1', '기동 방책도 (방책 1)', friendly)
  };
}
