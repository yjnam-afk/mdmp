// 별지 그림 판독 (사내 AI · 색): the order's 투명도 pictures (data/hqimg/<task>/<sheet>.jpg) become
//   · 지도 맞춤 (bundle.sheetGeo): the 지명 · 고지 이름 the AI reads on the picture (조각마다 · 글자 + 위치) matched with the places
//     the order's text gives coordinates for (orderGeo points) — RANSAC over triples (아핀: 그림이 돌아가 있거나 늘어나 있어도) ·
//     at least 4 맞는 점 · 평균 오차 < 800 m. A picture that fails takes the fit of another one of the same size (같은 바탕 지도).
//   · 부대 부호 (py/symbols.py — 색: 적 분홍 마름모 · 아군 하늘색 사각형) on the sheet's layer (sheet_<id>) at the fitted places:
//     the 적 부호 on 적 작전예상도 are the 적 부대 배치 (orderGeo.enemyFromDrawing). Shapes made here have ids 'auto-fig-…'.
// The AI is the company's vLLM (aetem의 판독과 같은 서버) — MDMP_LLM_URL ('' = 끔) · MDMP_LLM_MODEL.
import fs from 'node:fs';
import path from 'node:path';
import { orderGeo } from './orderGeo.js';
import { runPython } from '../python.js';
import { createQueue } from '../workQueue.js';
import { cachedImport, digest, importRevision } from '../importCache.js';
import { chat, parseJSON } from '../grading/compare.js';

const LLM = (process.env.MDMP_LLM_URL ?? 'http://10.100.110.54:9020').replace(/\/$/, '');
const MODEL = process.env.MDMP_LLM_MODEL || 'gemma-4-26b';
export const figureEnabled = !!LLM;
const imageRequest = createQueue(4);

const py = (script, args) => new Promise((resolve, reject) => {
  runPython(script, args, { timeout: 120000, maxBuffer: 128 * 1024 * 1024 },
    (err, stdout) => { try { resolve(JSON.parse(String(stdout).trim().split('\n').pop())); } catch { reject(err || new Error(script + ' 실패')); } });
});

const PROMPT = '이 지도 그림에 적힌 지명 · 고지 이름 · 마을 이름 글자를 모두 찾아라 (예: 진조리, 안흥동, C고지, 평촌리, 그린힐). 부대 부호 옆 숫자나 화살표는 빼라. '
  + '각 글자의 위치를 box_2d [ymin, xmin, ymax, xmax] (0~1000 정규화)로. JSON 배열만 출력: [{"text":"…","box_2d":[…]}]';
export async function readLabels(b64) {
  return imageRequest(() => requestLabels(b64));
}
async function requestLabels(b64) {
  const r = await fetch(LLM + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: 4000,
      ...(/qwen/i.test(MODEL) ? { chat_template_kwargs: { enable_thinking: false } } : {}),
      messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }, { type: 'text', text: PROMPT }] }] }) });
  if (!r.ok) throw new Error('사내 AI 응답 오류 (' + r.status + ')');
  const choice = (await r.json()).choices?.[0];
  const t = choice?.message?.content || '';
  if (!t.trim() || choice?.finish_reason === 'length') throw new Error('AI 판독 응답이 비어 있거나 중간에 잘렸습니다. 다시 시도하세요.');
  return [...t.matchAll(/"text"\s*:\s*"([^"]+)"\s*,\s*"box_2d"\s*:\s*\[([^\]]+)\]/g)].map((x) => ({ text: x[1], box: x[2].split(',').map(Number) }))
    .filter((l) => l.box.length === 4 && l.box.every(Number.isFinite));
}
// 4개씩 동시에
async function pool(items, n, fn) {
  const out = []; let i = 0, failure;
  // Wait for in-flight requests after a failure; do not start the next picture while old requests still report progress.
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length && !failure) {
      const k = i++;
      try { out[k] = await fn(items[k]); } catch (e) { failure ||= e; }
    }
  }));
  if (failure) throw failure;
  return out;
}

const norm = (s) => String(s || '').replace(/[\s●“”"'·()]/g, '');
// 3×3 normal equations: [px py 1] · a = y
function lsq(rows, ys) {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
  rows.forEach((r, k) => { for (let a = 0; a < 3; a++) { v[a] += r[a] * ys[k]; for (let c = 0; c < 3; c++) M[a][c] += r[a] * r[c]; } });
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  return Math.abs(D) < 1e-9 ? null : [0, 1, 2].map((c) => det(M.map((row, r) => row.map((x, cc) => (cc === c ? v[r] : x)))) / D);
}
const fitAff = (ps) => {
  const rows = ps.map((p) => [p.px, p.py, 1]);
  const ax = lsq(rows, ps.map((p) => p.m[0])), ay = lsq(rows, ps.map((p) => p.m[1]));
  return ax && ay ? (x, y) => [ax[0] * x + ax[1] * y + ax[2], ay[0] * x + ay[1] * y + ay[2]] : null;
};
const TOL = 600, MIN_IN = 4, MAX_RMS = 800;

// 그림 하나 → { fwd (px → [lng, lat]), W, H, inliers, rms } | { error }
async function fitPicture(file, gaz, lat0, progress = () => {}) {
  const { W, H, tiles } = await py('tiles.py', [file]);
  let completed = 0;
  progress({ completed, total: tiles.length });
  const labels = (await pool(tiles, 4, async (t) => {
    const labels = await readLabels(t.b64);
    progress({ completed: ++completed, total: tiles.length });
    return labels.map((l) => ({ text: l.text, px: t.x + ((l.box[1] + l.box[3]) / 2000) * t.w, py: t.y + ((l.box[0] + l.box[2]) / 2000) * t.h }));
  })).flat();
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
  const byName = new Map();
  for (const l of labels) { const ll = gaz.get(norm(l.text)); if (ll) (byName.get(norm(l.text)) || byName.set(norm(l.text), []).get(norm(l.text))).push({ ...l, m: [ll[0] * kx, ll[1] * ky] }); }
  const mid = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
  const pairs = [...byName.values()].map((ps) => ({ ...ps[0], px: mid(ps.map((p) => p.px)), py: mid(ps.map((p) => p.py)) }));
  if (pairs.length < MIN_IN) return { error: `맞출 지명 ${pairs.length}개 (읽은 글자 ${labels.length})`, W, H };
  let best = { n: 0, err: Infinity };
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) for (let k = j + 1; k < pairs.length; k++) {
    const tri = [pairs[i], pairs[j], pairs[k]];
    if (Math.abs((tri[1].px - tri[0].px) * (tri[2].py - tri[0].py) - (tri[2].px - tri[0].px) * (tri[1].py - tri[0].py)) < 2000) continue;
    const f = fitAff(tri); if (!f) continue;
    const d = pairs.map((p) => { const q = f(p.px, p.py); return Math.hypot(q[0] - p.m[0], q[1] - p.m[1]); });
    const inl = pairs.filter((_, n) => d[n] < TOL), err = d.filter((x) => x < TOL).reduce((a, x) => a + x, 0);
    if (inl.length > best.n || (inl.length === best.n && err < best.err)) best = { n: inl.length, inl, err };
  }
  if (best.n < MIN_IN) return { error: `맞는 지명 ${best.n}개`, W, H };
  const f = fitAff(best.inl);
  const res = best.inl.map((p) => { const q = f(p.px, p.py); return Math.hypot(q[0] - p.m[0], q[1] - p.m[1]); });
  const rms = Math.sqrt(res.reduce((a, r) => a + r * r, 0) / res.length);
  if (!f || rms > MAX_RMS) return { error: `오차 ${Math.round(rms)} m`, W, H };
  return { W, H, labels, inliers: best.inl.map((p) => p.text), rms: Math.round(rms), fwd: (x, y) => { const q = f(x, y); return [q[0] / kx, q[1] / ky]; } };
}

// ── 대대 작전지역 (책임지역) · 관심지역 from the 작전투명도 picture: its long black lines (py/lines.py) — 가로: 여단 경계 (맨 위 ·
// 맨 아래) · 대대 사이 지경선 (가운데), 세로: 대대 후방 경계 (가운데 지경선이 끝나는 곳) · 여단 후방 경계 — and the 전투초 글자
// (전방 한계; 없으면 맨 위 · 아래 선의 앞 끝). 대대 구역 = 두 가로선 사이 · 전방 한계 ~ 대대 후방 경계 (관심지역은 aoiOf). Which 대대 is which: the order's 「북측에 제1대대를, 남측에 제2대대를」 (동 · 서 · 좌 · 우도), else
// 예하부대 과업 order ↔ 그림 위 → 아래.
const lineY = (ln, x) => { const p = ln.pts; if (x <= p[0][0]) return p[0][1]; if (x >= p[p.length - 1][0]) return p[p.length - 1][1];
  for (let i = 1; i < p.length; i++) if (p[i][0] >= x) { const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1); return p[i - 1][1] + t * (p[i][1] - p[i - 1][1]); } return p[p.length - 1][1]; };
const lineX = (ln, y) => { const p = ln.pts.slice().sort((a, b) => a[1] - b[1]); if (y <= p[0][1]) return p[0][0]; if (y >= p[p.length - 1][1]) return p[p.length - 1][0];
  for (let i = 1; i < p.length; i++) if (p[i][1] >= y) { const t = (y - p[i - 1][1]) / (p[i][1] - p[i - 1][1] || 1); return p[i - 1][0] + t * (p[i][0] - p[i - 1][0]); } return p[p.length - 1][0]; };
const meanOf = (ln, k) => ln.pts.reduce((a, p) => a + p[k], 0) / ln.pts.length;
// 관심지역 = 작전지역을 사방 km 넓힌 고리 (aetem: 책임지역 + 옆 · 앞 · 뒤 여유 — 중대 커버, 기본 2 km)
export function aoiOf(ao, km = 2) {
  const lat0 = ao.reduce((a, p) => a + p[1], 0) / ao.length, kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540, r = km * 1000;
  const ring = hull(ao.flatMap(([lo, la]) => Array.from({ length: 16 }, (_, j) => [lo * kx + r * Math.cos(j * Math.PI / 8), la * ky + r * Math.sin(j * Math.PI / 8)])));
  return ring.map(([x, y]) => [+(x / kx).toFixed(6), +(y / ky).toFixed(6)]);
}
function hull(ps) {
  const p = ps.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
async function sectorsOf(file, fit) {
  const { W, H, lines } = await py('lines.py', [file]);
  const hs = lines.filter((l) => l.dir === 'h').sort((a, b) => meanOf(a, 1) - meanOf(b, 1));
  const vs = lines.filter((l) => l.dir === 'v' && l.len > H * 0.5);
  // 찾은 긴 선 (지경선 · 여단 경계 · 후방 경계): 작전투명도에 선으로 깐다
  const drawn = [...hs, ...vs].map((l) => l.pts.filter((_, i) => i % 3 === 0 || i === l.pts.length - 1).map(([x, y]) => fit.fwd(x, y).map((v) => +v.toFixed(6))));
  if (hs.length < 3) return { sectors: [], drawn };
  // 맨 위 · 맨 아래 (조각난 선은 잇는다) · 그 사이 지경선
  const join = (ls) => ({ pts: ls.flatMap((l) => l.pts).sort((a, b) => a[0] - b[0]), len: ls.reduce((a, l) => a + l.len, 0) });
  const band = H * 0.12;
  const top = join(hs.filter((l) => meanOf(l, 1) < meanOf(hs[0], 1) + band));
  const bot = join(hs.filter((l) => meanOf(l, 1) > meanOf(hs[hs.length - 1], 1) - band));
  const inner = hs.filter((l) => meanOf(l, 1) >= meanOf(hs[0], 1) + band && meanOf(l, 1) <= meanOf(hs[hs.length - 1], 1) - band);
  if (!inner.length) return { sectors: [], drawn };
  // 대대 후방 경계: 가운데 지경선의 뒤 끝에 가장 가까운 세로선 (적이 왼쪽 — 부호 판독이 그렇지 않으면 좌우를 바꿔야 하지만 투명도는 적을 앞에 둔다)
  const endX = Math.max(...inner.map((l) => l.pts[l.pts.length - 1][0]));
  const rear = vs.slice().sort((a, b) => Math.abs(meanOf(a, 0) - endX) - Math.abs(meanOf(b, 0) - endX))[0];
  const cop = (fit.labels || []).filter((l) => /전투초|저투초|전초/.test(l.text));
  const front = cop.length ? cop.reduce((a, l) => a + l.px, 0) / cop.length : Math.min(top.pts[0][0], bot.pts[0][0]);
  const rearX = (y) => (rear ? lineX(rear, y) : endX);
  const bounds = [top, ...inner, bot];
  const lat0 = fit.fwd(W / 2, H / 2)[1], kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110540;
  const out = [];
  for (let k = 0; k < bounds.length - 1; k++) {
    const a = bounds[k], b = bounds[k + 1], n = 24, ring = [];
    const xa = rearX(lineY(a, endX)), xb = rearX(lineY(b, endX));
    for (let i = 0; i <= n; i++) { const x = front + (xa - front) * i / n; ring.push([x, lineY(a, x)]); }
    for (let i = n; i >= 0; i--) { const x = front + (xb - front) * i / n; ring.push([x, lineY(b, x)]); }
    const ao = ring.map(([x, y]) => fit.fwd(x, y));
    const c = ao.reduce((s2, p) => [s2[0] + p[0] / ao.length, s2[1] + p[1] / ao.length], [0, 0]);
    out.push({ ao: ao.map((p) => p.map((v) => +v.toFixed(6))), c, order: k });
  }
  return { sectors: out, drawn };
}
// 「북측에 제1대대를, 남측에 제2대대를」 → sectors get their 대대
function nameSectors(sectors, bundle, units) {
  const txt = JSON.stringify(bundle.manual_opord?.nodes || []);
  const said = [...txt.matchAll(/(북|남|동|서)(?:쪽|측)(?:에|으로|은|는)?\s*(제?\s?\d+\s?대대)/g)].map((m) => ({ side: m[1], unit: m[2].replace(/\s/g, '') }));
  const pick = { 북: (a, b) => b.c[1] - a.c[1], 남: (a, b) => a.c[1] - b.c[1], 동: (a, b) => b.c[0] - a.c[0], 서: (a, b) => a.c[0] - b.c[0] };
  const used = new Set();
  for (const s of said) {
    const sec = sectors.filter((x) => !x.unit).sort(pick[s.side])[0];
    if (sec && !used.has(s.unit)) { sec.unit = s.unit; used.add(s.unit); }
  }
  const bns = (units || []).map((u) => u.unit).filter((u) => /^제?\d+대대$/.test(u.replace(/\s/g, '')) && !used.has(u.replace(/\s/g, '')));
  for (const sec of sectors.filter((x) => !x.unit).sort((a, b) => a.order - b.order)) { const u = bns.shift(); if (u) sec.unit = u.replace(/\s/g, ''); }
  return sectors.filter((x) => x.unit).map(({ unit, ao }) => ({ unit, ao }));
}

const SIDC = { red: '10061000001211000000', blue: '10031000001211000000' };

// ── 적 상황판의 적 부호 하나씩 읽기 (사용자 2026-12-04 「적은 상급작전명령서 기준이잖아? 거기에 좌표 없다고?」 → 「ㅇㅇ」 · 「한계를 이겨내야지」):
//   색으로 찾은 분홍 부호 (py/symbols.py) 둘레를 잘라 (py/crop.py) 사내 AI 에게 — 부호인지 · 마름모 안 그림 · 옆 글자 (152SP · 120MOT · 14.5mm — 명령서 그림의 표기 그대로).
//   제대 표시 (점 · 막대) 는 마름모 위만 크게 키운 세 조각에서 따로 센다 (한 조각에 다 물으면 21개 중 2개만 읽었다) · 옆 글자는 조각의 글자를 모두 위치와 함께 읽어 가장 가까운 부호에 (enemyLabels).
//   이름은 figures.js 가 명령서 적 편제와 맞춰 붙인다 (oobNames) — 맞는 편제가 없으면 「적 <옆 글자>」 · 「적 보병중대」 (그림 · 제대로) (지어내지 않는다)
const symRequest = createQueue(8); // 작은 그림 · 짧은 답 — 지도 맞춤 (imageRequest 4) 과 따로
async function vision(b64, text, max = 200) {
  return symRequest(async () => {
    const r = await fetch(LLM + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(60000),
      body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: max, ...(/qwen/i.test(MODEL) ? { chat_template_kwargs: { enable_thinking: false } } : {}),
        messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }, { type: 'text', text }] }] }) });
    if (!r.ok) throw new Error('사내 AI 응답 오류 (' + r.status + ')');
    return String((await r.json()).choices?.[0]?.message?.content || '');
  });
}
// 부호 안 그림은 마름모만 꼭 맞게 자른 조각으로 (py/crop.py — 한 조각에 함께 물으면 작은 그림에서 대전차 → 보병)
const ICON_PROMPT = '분홍 마름모 군대 부호 하나를 크게 키운 그림이다. 마름모 안에 그려진 검은 그림이 무엇인가? 고른다: X (두 대각선이 교차 — 보병) · X 와 그 둘레의 가로 타원이 함께 (기계화보병) · 가로 타원만, X 없음 (전차) · 타원 안 점 / 눈 모양 (자주포병) · 큰 점 (포병) · 위로 향한 화살 + 아래 원 두 개 (박격포) · 위로 향한 화살 여러 개 + 점 (방사포) · 꼭짓점에서 아래로 퍼지는 두세 개의 선 / Λ (대전차) · 지그재그로 꺾인 선 하나 ⚡ (번개 — 통신) · 둥근 지붕 (방공) · 곧은 사선 하나 (정찰) · 위가 막힌 다리 모양 m / M / ㅠ — 다리가 아래로 셋 (공병) · 기타 (모양을 짧게). 분홍 마름모 부호가 아니면 "아님". JSON만: {"icon":"…"}';
// 옆 글자: 부호 하나의 글자를 물으면 이웃 부호의 「CBT」 를 가져오고, 예시를 주면 예시 글자 (「122SP」 「30RL」) 를 글자 없는 부호에 지어냈다 (2026-12-04).
//   → 조각에 보이는 글자를 모두 위치와 함께 (예시 없이) 읽고, 코드가 장비 표기 모양만 골라 가장 가까운 부호에 붙인다 (enemyLabels)
const TEXT_PROMPT = '지도 그림의 일부다. 이 그림에 보이는 글자 (검은 글자 · 흰 글자 · 숫자) 를 모두 한 덩어리씩 그대로 읽고 위치를 box_2d [ymin, xmin, ymax, xmax] (0~1000) 로 쓴다. 글자가 없으면 빈 배열. JSON 배열만: [{"text":"…","box_2d":[…]}]';
const ECH_PROMPT = '군사 지도 부호의 윗부분을 크게 키운 그림이다. 아래 가운데에 분홍 마름모의 위쪽 꼭짓점이 있다. 그 꼭짓점 바로 위에 붙은 작은 검은 제대 표시만 센다 (멀리 떨어진 글자 · 선 · 다른 부호는 무시).\n'
  + '- dots: 검은 점 개수 (0~3)\n- bars: 검은 세로 막대 개수 (0~3)\n표시가 없으면 0. JSON만: {"dots":0,"bars":0}';
const num = (t, k) => Math.min(3, Math.max(0, Number((t.match(new RegExp(`"${k}"\\s*:\\s*(\\d)`)) || [])[1] || 0)));
const strOf = (t, k) => (t.match(new RegExp(`"${k}"\\s*:\\s*"([^"]*)"`)) || [])[1] || '';
// 점 1 분대 · 점 3 소대 · 막대 1 중대 · 2 대대 · 3 연대 (SIDC 8~9 자리 — orderGeo ECHELON_NAME)
const ECH = { d1: ['분대', '12'], d2: ['반', '13'], d3: ['소대', '14'], b1: ['중대', '15'], b2: ['대대', '16'], b3: ['연대', '17'] };
async function readSymbol(icons, echs, pair = null) {
  const all = await Promise.all([...icons.map((c) => vision(c, ICON_PROMPT, 120).catch(() => '')), ...echs.map((e) => vision(e, ECH_PROMPT, 80).catch(() => ''))]);
  const tis = all.slice(0, icons.length), es = all.slice(icons.length);
  // 막대는 세 조각 중 큰 값 (글자 옆 막대를 놓친다 — 21개 시험: 한 조각 18 · 셋 20) · 막대가 보이면 점은 무시 (막대 하나를 점으로 본 일이 있다)
  // 막대 하나로 읽었는데 그림에 좌우 대칭 막대 짝이 있으면 둘 (대대 — py/crop.py bar_pair · 지명 밑줄에 가린 막대)
  //   연대 (막대 셋) 는 그림에 가운데 막대와 짝이 다 있을 때만 — 작은 그림에서 이웃 부호의 막대까지 세어 「연대」 가 됐다 (짝만 보이면 대대 · 가운데만 보이면 중대). 그림에서 둘 다 못 찾으면 AI 그대로
  let bars = Math.max(...es.map((e) => num(e, 'bars')));
  const mk = pair && typeof pair === 'object' ? pair : { centre: false, pair: !!pair };
  if (bars === 1 && mk.pair && !mk.centre) bars = 2;
  //   그림에서 가운데 · 짝을 다 못 찾으면 대대로 (작은 그림 왼쪽 끝 보병대대가 옆 통신 부호의 막대까지 세어 「연대」 — 연대는 드물고, 그림에 셋이 보이면 그림 처리도 찾는다: 151연대)
  if (bars === 3 && !(mk.centre && mk.pair)) bars = mk.centre && !mk.pair ? 1 : 2;
  const dots = bars ? 0 : Math.max(...es.map((e) => num(e, 'dots')));
  const ech = ECH[bars ? 'b' + bars : dots ? 'd' + dots : ''] || null;
  // 그림: 크기가 다른 세 조각의 다수결 (병과로 묶어 센다 — 한 조각만 물으면 같은 부호를 장마다 다르게 봤다: 76.2mm 대전차 ↔ 정찰)
  const ics = tis.map((t) => strOf(t, 'icon').trim()).filter(Boolean);
  const kindOf = (t) => (/^아님/.test(t) ? '아님' : (ICON_KIND.find(([re]) => re.test(t)) || [])[2] || t);
  const votes = {};
  for (const t of ics) votes[kindOf(t)] = (votes[kindOf(t)] || 0) + 1;
  const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const ic = ics.find((t) => kindOf(t) === top) || '';
  return { unit: top !== '아님', icon: ic.slice(0, 40), echelon: ech ? ech[0] : '', ech: ech ? ech[1] : '00' };
}
// 장비 표기 모양 (「107mm」 「76.2mm」 「122SP」 「RPG」 「CBT」 「AT-3」) — 지명 (한글) · 도로 번호 · 깨진 글자는 아니다
const okLabel = (t) => /^(\d{2,3}(\.\d)?(mm|㎜)|\d{0,3}[A-Z]{2,6}(-?\d{1,2}[A-Z]?)?|\d{1,3}(\.\d)?[A-Z]{2,4})$/i.test(t);
// 조각마다 읽은 글자 (위치 포함) → 부호마다 글자 하나. 글자가 부호 안에 있으면 그 부호 (공병 마름모 안의 「CBT」), 아니면 부호 오른쪽 끝에서 글자 왼쪽 끝까지 가장 가까운 부호 — 부호 크기 2.2 배 안
async function enemyLabels(red, crops, boxes) {
  const found = [];
  await Promise.all(crops.map(async (c, i) => {
    const t = await vision(c, TEXT_PROMPT, 600).catch(() => '');
    const [bx0, by0, bx1, by1] = boxes[i];
    for (const m of t.matchAll(/"text"\s*:\s*"([^"]+)"\s*,\s*"box_2d"\s*:\s*\[([^\]]+)\]/g)) {
      // 흔한 오독: 「107min」 「122nm」 → 「…mm」
      const txt = m[1].replace(/\s+/g, '').replace(/^(\d{2,3}(?:\.\d)?)(?:min|rnm|nm|mn)$/i, '$1mm'), b = m[2].split(',').map(Number);
      if (!okLabel(txt) || b.length !== 4 || !b.every(Number.isFinite)) continue;
      found.push({ txt, lx: bx0 + (b[1] / 1000) * (bx1 - bx0), cx: bx0 + ((b[1] + b[3]) / 2000) * (bx1 - bx0), cy: by0 + ((b[0] + b[2]) / 2000) * (by1 - by0) });
    }
  }));
  // 이웃 조각들이 같은 글자를 여러 번 읽는다 — 같은 자리 (15 px 안) 는 하나로 · 가장 많이 읽힌 표기로
  const uniq = [];
  for (const f of found) {
    const u = uniq.find((x) => Math.hypot(x.cx - f.cx, x.cy - f.cy) < 15);
    if (u) { u.n++; u.alt[f.txt] = (u.alt[f.txt] || 0) + 1; } else uniq.push({ ...f, n: 1, alt: { [f.txt]: 1 } });
  }
  const labels = red.map(() => null);
  for (const u of uniq) {
    const txt = Object.entries(u.alt).sort((a, b) => b[1] - a[1])[0][0];
    let best = -1, bd = Infinity;
    red.forEach((s, i) => {
      const S = Math.max(s.w, s.h);
      // 찾은 상자가 마름모 일부만 잡을 때가 있다 (공병 부호 — 위쪽 「CBT」 글자 때문에 아래만) — 부호 크기 (긴 변) 로 본다
      const inside = Math.abs(u.cx - s.x) < S * 0.55 && Math.abs(u.cy - s.y) < S * 0.65;
      const dx = u.lx - (s.x + s.w / 2), d = inside ? 0 : dx < -S * 0.6 ? Infinity : Math.hypot(Math.max(0, dx), u.cy - s.y);
      if (d < bd && d < S * 2.2) { bd = d; best = i; }
    });
    if (best >= 0 && (!labels[best] || bd < labels[best].d)) labels[best] = { txt, d: bd };
  }
  // 한 글자만 다른 글자가 같은 그림에 더 많이 읽혔으면 그것 (「GBT」 → 「CBT」 — 같은 그림의 다른 공병 부호에서 「CBT」 가 여러 번 읽혔다)
  const freq = {};
  for (const f of found) freq[f.txt] = (freq[f.txt] || 0) + 1;
  const near1 = (a, b) => a.length === b.length && a !== b && [...a].filter((c, k) => c !== b[k]).length === 1;
  const fix = (t) => Object.keys(freq).filter((x) => near1(x, t) && freq[x] > (freq[t] || 0)).sort((a, b) => freq[b] - freq[a])[0] || t;
  return labels.map((l) => (l ? fix(l.txt) : ''));
}
// 병과 (SIDC 10~13 자리 — orderGeo.enemyFromDrawing BRANCH 와 같은 번호): 옆 글자에 장비 문자 (MOT · RL · SP · RPG …) 가 있으면 그것, 아니면 부호 안 그림.
//   「120mm」 처럼 숫자뿐인 글자로는 정하지 않는다 (박격포 그림인데 「120mm」 때문에 포병이 됐다 — 2026-12-04)
const LABEL_KIND = [[/MOT/i, '1308', '박격포'], [/14\.5|SA-?\d|고사/i, '1301', '방공'], [/RL/i, '1303', '방사포'], [/SP/i, '1303', '자주포병'], [/RPG|AT-?\d/i, '1204', '대전차']];
const ICON_KIND = [[/박격|화살표와 바퀴|원 두 개/, '1308', '박격포'], [/방사|화살 여러/, '1303', '방사포'], [/자주|타원 안 점|눈/, '1303', '자주포병'], [/둥근 지붕|방공/, '1301', '방공'],
  [/대전차|Λ|거꾸로 V|퍼지는/, '1204', '대전차'], [/X 와 가로 타원|기계화/, '1211', '기계화보병'], [/가로 타원|전차/, '1205', '전차'], [/번개|통신/, '1110', '통신'],
  [/다리|M 모양|^M$|^m$|ㅠ|공병/, '1407', '공병'], [/사선|정찰/, '1213', '정찰'], [/큰 점|포병/, '1303', '포병'], [/X|보병/i, '1211', '보병']];
// 이름: 병과를 알면 「적 자주포병대대 (152SP)」 (병과 · 제대 + 그림 표기), 모르면 「적 CBT」 · 「적 대대급 부대」
export const symbolUnit = ({ label, icon, echelon = '', ech = '00' }) => {
  const k = LABEL_KIND.find(([re]) => re.test(label || '')) || ICON_KIND.find(([re]) => re.test(icon || '')) || [null, '0000', ''];
  return { sidc: `10061000${ech || '00'}${k[1]}000000`, kind: k[2], name: k[2] ? `적 ${k[2]}${echelon}${label ? ` (${label})` : ''}` : label ? `적 ${label}` : `적 ${echelon ? echelon + '급 ' : ''}부대` }; // 버전 10 · 적 6 · 지상 부대 10 · 제대 · 병과
};
async function readEnemySymbols(file, sym, progress = () => {}) {
  const red = sym.filter((s) => s.side === 'red' && Math.min(s.w, s.h) >= 14); // 10 px 안팎의 빨간 표시 (✕ · 글자 조각) 는 부호가 아니다
  if (!red.length) return [];
  const { icon, label, lbox, ech, pair = [] } = await py('crop.py', [file, JSON.stringify(red.map((s) => [s.x, s.y, s.w, s.h]))]);
  let done = 0;
  progress({ completed: 0, total: red.length });
  const [read, labels] = await Promise.all([
    Promise.all(red.map((s, i) => readSymbol(icon[i], ech[i], pair[i] || null).catch(() => null).finally(() => progress({ completed: ++done, total: red.length })))),
    enemyLabels(red, label, lbox).catch(() => red.map(() => ''))
  ]);
  return red.map((s, i) => ({ s, ...(read[i] || { unit: true, icon: '', echelon: '', ech: '00' }), label: labels[i] || '' })).filter((x) => x.unit);
}
// 그림에서 읽은 적 부호 → 명령서 적 편제의 부대 (사용자 2026-12-04 「한계를 이겨내야지」 — 「적 부대 1」 · 「적 CBT」 · 제대 없는 「적 보병 3」 이 남았다).
//   사내 AI 가 부호마다 (옆 글자 · 마름모 안 그림 · 제대 표시) 편제 줄 하나를 고른다 — 장비 · 구경 · 제대 · 병과가 어긋나면 고르지 않는다 (지어내지 않는다).
//   read = [{ label, icon, echelon }] · oob = 적 편제 줄 [{ unit, echelon, note, depth }] → read 와 같은 길이의 [편제 줄 | null]
export const OOB_ECH = { 분대: '12', 반: '13', 소대: '14', 중대: '15', 대대: '16', 연대: '17', 사단: '18' };
export async function oobNames(read, oob) {
  const list = (oob || []).filter((u) => String(u?.unit || '').trim()).slice(0, 80);
  if (!read.length || !list.length) return read.map(() => null);
  const sys = '너는 한국군 교관 보조다. 적 상황판 그림에서 읽은 적 부대 부호를 상급부대 작전명령서의 적 편제 부대와 맞춘다. 확실한 것만 맞추고 지어내지 않는다. 반드시 JSON 객체만 출력한다.';
  const prompt = `적 편제 (번호 · 들여쓰기 = 예하 · 제대 · 비고/장비):\n${list.map((u, i) => `O${i + 1} ${'  '.repeat(Math.min(Number(u.depth) || 0, 5))}${u.unit}${u.echelon ? ` (${u.echelon})` : ''}${u.note ? ` — ${u.note}` : ''}`).join('\n')}\n\n`
    + `그림의 적 부호 (번호 · 옆 글자 · 마름모 안 그림 · 제대 표시):\n${read.map((r, i) => `S${i + 1} 글자=${r.label || '없음'} · 그림=${r.icon || '모름'} · 제대=${r.echelon || '모름'}`).join('\n')}\n\n`
    + '각 부호가 적 편제의 어느 부대인지 고른다. 규칙:\n'
    + '① 옆 글자의 구경 · 장비 (122 · 152 · 120MOT · 14.5mm · RL 방사포 · SP 자주포 · MOT 박격포) 가 편제 줄의 이름 · 장비와 맞아야 한다 — 구경이 다르면 고르지 않는다\n'
    + '② 제대 표시가 있으면 편제 줄의 제대와 같아야 한다 (막대 2 = 대대 · 막대 1 = 중대 · 점 3 = 소대 · 점 1 = 분대). 단, 제대 표시는 막대를 하나 덜 세어 한 단계 낮게 읽힐 때가 있다 — 옆 글자의 장비 · 구경과 병과가 분명히 맞으면 한 단계 낮게 읽힌 것은 고를 수 있다\n'
    + '③ 마름모 안 그림의 병과가 편제 줄의 병과와 맞아야 한다 (X 보병 · 가로 타원 전차 · 번개 통신 · 다리 모양 / M 공병 · 둥근 지붕 방공 · 타원 안 점 자주포병 …). SP = 자주포\n'
    + '④ 같은 편제 줄에 여러 부호가 갈 수 있다 (소총소대 여럿) ⑤ 확실하지 않으면 null — 억지로 고르지 않는다\n'
    + '출력 (JSON만): {"m":[{"s":"S1","o":"O3"},{"s":"S2","o":null}]}';
  const j = parseJSON(await chat(sys, prompt, 1500));
  const out = read.map(() => null);
  for (const x of Array.isArray(j?.m) ? j.m : []) {
    const si = Number(String(x?.s || '').replace(/\D/g, '')) - 1, oi = Number(String(x?.o || '').replace(/\D/g, '')) - 1;
    if (!(si >= 0 && si < out.length && oi >= 0 && oi < list.length)) continue;
    // 구경 · 숫자가 어긋나면 버린다 (AI 가 규칙 ① 을 어기고 「122RL」 을 「방사포중대(107mm)」 에 맞췄다 — 2026-12-04)
    const nums = (x) => new Set((String(x || '').match(/\d+(?:\.\d+)?/g) || []).filter((n) => Number(n) >= 10));
    const a = nums(read[si].label), b = nums(list[oi].unit + ' ' + (list[oi].note || ''));
    if (a.size && b.size && ![...a].some((n) => b.has(n))) continue;
    // 제대가 다르면 버린다 — 한 단계 높은 편제 줄은 옆 글자 (장비) 가 있는 부호만 (막대를 하나 덜 센 152SP). 글자 없는 보병대대들을 편제 맨 위 「보병연대」 에 맞췄다 (2026-12-04)
    const R = { 분대: 1, 반: 2, 소대: 3, 중대: 4, 대대: 5, 연대: 6, 사단: 7 };
    const re = R[read[si].echelon], ro = R[list[oi].echelon] || R[(String(list[oi].unit).match(/(분대|소대|중대|대대|연대|사단)/) || [])[1]];
    if (re && ro && ro !== re && !(ro === re + 1 && read[si].label)) continue;
    out[si] = list[oi];
  }
  return out;
}
// bundle (with sheetImages) · dir (data/hqimg/<task>) → { sheetGeo: { sid: corners }, shapes, layers (the sheets' own), report: [{ sid, title, ok, … }] }
// others: [{ file, corners }] — 별지 그림 already on the map (other orders · 교관이 맞춘 것 · 판독이 맞춘 것): a picture with no 지명 to
// match (본문에 좌표가 없다 · 그림에 지명이 없다) takes the corners of the one with the same 바탕 (py/likeness.py ≥ LIKE)
const LIKE = 0.9;
const fromCorners = (W, H, c) => (x, y) => [c[0][0] + (c[1][0] - c[0][0]) * x / W + (c[3][0] - c[0][0]) * y / H, c[0][1] + (c[1][1] - c[0][1]) * x / W + (c[3][1] - c[0][1]) * y / H];
async function twinOf(file, others) {
  if (!others?.length) return null;
  const { scores } = await py('likeness.py', [file, ...others.map((o) => o.file)]).catch(() => ({ scores: [] }));
  const i = scores.reduce((b, s, k) => (s > (scores[b] ?? -1) ? k : b), 0);
  return scores[i] >= LIKE ? { ...others[i], score: scores[i] } : null;
}
export async function readFigures(bundle, dir, units, options = {}) {
  const fileHash = (file) => { try { return digest(fs.readFileSync(file)); } catch { return null; } };
  const references = [...new Set((options.others || []).map((o) => JSON.stringify([fileHash(o.file), o.corners])))];
  const input = { revision: importRevision(), url: LLM, model: MODEL, header: bundle.header, document: bundle.manual_opord,
    text: bundle.geoText, units, shapes: options.shapes !== false,
    images: Object.keys(bundle.sheetImages || {}).map((sid) => [sid, fileHash(path.join(dir, sid + '.jpg'))]), references };
  const { value, hit } = await cachedImport('figures', input, () => readFiguresUncached(bundle, dir, units, options), {
    bypass: options.force === true,
    cacheable: (r) => Array.isArray(r?.report) && r.report.length > 0 && r.report.every((x) => x.ok) && Array.isArray(r.shapes) && Array.isArray(r.layers) && Array.isArray(r.sectors) && !!r.sheetGeo && Array.isArray(r.enemyRead)
  });
  if (hit) options.onProgress?.({ stage: 'cached' });
  return { ...value, cacheHit: hit };
}
async function readFiguresUncached(bundle, dir, units, { shapes: withShapes = true, others = [], onProgress = () => {} } = {}) {
  if (!LLM) throw new Error('사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  try { const r = await fetch(LLM + '/v1/models', { signal: AbortSignal.timeout(4000) }); if (!r.ok) throw new Error(); } catch { throw new Error('사내 AI 서버에 연결할 수 없습니다. 사내망에 연결된 뒤 다시 시도하세요.'); }
  const g = orderGeo(bundle, bundle.geoText || []);
  const gaz = new Map(g.points.filter((p) => p.name && norm(p.name).length >= 2).map((p) => [norm(p.name), p.ll]));
  const lat0 = g.points.length ? g.points.reduce((a, p) => a + p.ll[1], 0) / g.points.length : 37.6;
  const titles = new Map();
  const pictures = new Set();   // 표 · 조직도 그림 (kind: picture — 전투편성표 …): 지도가 아니다
  // 전투편성 부록의 그림은 지도가 아니다 (전투편성표 · 편성도 — figures.js taskOrgTable 이 표로 바꾼다)
  const walk = (l, org = false) => { for (const x of l || []) { const o = org || /편성/.test(String(x.title || '')); titles.set(x.id, String(x.title || x.id)); if (x.kind === 'picture' || o) pictures.add(x.id); walk(x.sheets, o); } };
  walk(bundle.manual_opord?.annexes);
  // 문서 목차에 없는 그림도 빼고 (사용자 2026-11-13 「anx-a0 맞춘 지명 0개 — 이건 뭐지?」): 전투편성 그림을 표로 바꾸면 목차에서 빠지는데
  //   그림 파일 (sheetImages) 은 남아 지도 맞춤을 다시 시도했다 — 지명이 없어 실패하고 이름 대신 내부 번호 (anx-a0) 로 보였다
  const listed = (sid) => !titles.size || titles.has(sid);
  const sids = Object.keys(bundle.sheetImages || {}).filter((sid) => listed(sid) && !pictures.has(sid) && fs.existsSync(path.join(dir, sid + '.jpg')));
  const fits = {}, parts = new Map();
  let picturesDone = 0;
  const reportProgress = () => onProgress({ stage: 'figures', picture: picturesDone, pictures: sids.length,
    completed: [...parts.values()].reduce((s, p) => s + (p.completed || 0), 0), total: [...parts.values()].reduce((s, p) => s + (p.total || 0), 0) });
  // 지도 맞춤은 그림 한 장에 35~45초 (지명 글자를 조각마다 AI 로 읽는다) — 별지 투명도는 대개 같은 바탕 지도라 (234번: 네 장이 한 바탕), 작전투명도
  //   (전투초 글자로 대대 구역의 전방을 정한다 — sectorsOf) 만 먼저 맞추고 나머지는 같은 바탕이면 그 맞춤을 빌린다 (py/likeness.py ≥ LIKE · 사용자 2026-12-04 「한계를 이겨내야지」).
  //   바탕이 다른 그림은 전처럼 따로 맞춘다
  const opsSid = sids.find((sid) => /작전\s*투명도/.test(titles.get(sid) || ''));
  const cornersOf = (f) => [[0, 0], [f.W, 0], [f.W, f.H], [0, f.H]].map(([x, y]) => f.fwd(x, y));
  const fitOne = async (sid, borrow) => {
    const file = path.join(dir, sid + '.jpg');
    const progress = (value = {}) => { parts.set(sid, value); reportProgress(); };
    progress();
    if (borrow) {
      const mine = Object.entries(fits).filter(([, f]) => f?.fwd && !f.borrowed && !f.twin).map(([s, f]) => ({ file: path.join(dir, s + '.jpg'), corners: cornersOf(f), f }));
      const tw = await twinOf(file, mine);
      if (tw) {
        const { W, H } = await py('tiles.py', [file, '--info']).catch(() => ({}));
        if (W) { fits[sid] = { W, H, rms: tw.f.rms, inliers: tw.f.inliers, twin: tw.score, fwd: fromCorners(W, H, tw.corners) }; picturesDone++; reportProgress(); return; }
      }
    }
    fits[sid] = gaz.size >= MIN_IN ? await fitPicture(file, gaz, lat0, progress).catch((e) => { const m = String(e?.message || e); if (!/Command failed|Traceback/.test(m)) return { error: m }; console.error('별지 그림 판독 오류 (원문)', sid, m); return { error: '그림을 읽지 못했습니다 · 「도식 다시 읽기」' }; }) : { error: `명령서에 좌표가 적힌 지명이 ${gaz.size}개뿐 (지도에 맞추려면 ${MIN_IN}개 이상 필요)` };
    if (!fits[sid].fwd) {
      // 같은 바탕의, 이미 지도에 맞춘 그림
      const twin = await twinOf(file, others);
      if (twin) {
        const { W, H } = await py('tiles.py', [file, '--info']).catch(() => ({}));
        if (W) fits[sid] = { W, H, rms: 0, inliers: [], twin: twin.score, fwd: fromCorners(W, H, twin.corners) };
      }
    }
    picturesDone++; reportProgress();
  };
  // 작전투명도 (없으면 첫 그림) 를 먼저 맞추고, 나머지는 빌릴 수 있으면 빌린다 (둘씩 — AI 요청은 넷까지)
  const first = opsSid ? [opsSid] : sids.slice(0, 1);
  await pool(first, 2, (sid) => fitOne(sid, false));
  await pool(sids.filter((sid) => !first.includes(sid)), 2, (sid) => fitOne(sid, true));
  // 맞추지 못한 그림: 같은 크기 (같은 바탕 지도)의 맞춘 그림을 빌린다
  for (const sid of sids) if (!fits[sid].fwd) {
    const twin = sids.map((s) => fits[s]).filter((f) => f.fwd && f.W === fits[sid].W && f.H === fits[sid].H).sort((a, b) => a.rms - b.rms)[0];
    if (twin) fits[sid] = { ...twin, borrowed: true, why: fits[sid].error };
  }
  const sheetGeo = {}, shapes = [], layers = [], report = [], enemyRead = [];
  for (const sid of sids) {
    const f = fits[sid];
    if (!f.fwd) { report.push({ sid, title: titles.get(sid) || sid, ok: false, why: f.error }); continue; }
    sheetGeo[sid] = { corners: [[0, 0], [f.W, 0], [f.W, f.H], [0, f.H]].map(([x, y]) => f.fwd(x, y).map((v) => +v.toFixed(6))), opacity: 0.8 };
    const file = path.join(dir, sid + '.jpg');
    const sym = await py('symbols.py', [file]).catch(() => ({ symbols: [] }));
    const layer = 'sheet_' + sid;
    // 적 부호는 적 작전예상도 (정보 부록)에만, 아군 부호는 그 밖 시트에만 — 같은 바탕 그림 여러 장에 같은 부호가 겹쳐 있다
    const enemySheet = /적/.test(titles.get(sid) || '');
    // 적 부호: 보관함 투명도가 있는 명령에서도 읽는다 (보관함에 없는 부호를 더하고 이름 없는 부호에 그림의 글자를 붙인다 — figures.js figureJob 이 합친다)
    let red = 0;
    if (enemySheet) {
      const read = await readEnemySymbols(file, sym.symbols, (p) => onProgress({ stage: 'symbols', ...p })).catch((e) => { console.error('적 부호 읽기 실패', sid, e.message); return []; });
      for (const x of read) enemyRead.push({ sid, layer, ll: f.fwd(x.s.x, x.s.y).map((v) => +v.toFixed(6)), label: x.label, icon: x.icon, echelon: x.echelon, ech: x.ech });
      red = read.length;
      if (read.length) layers.push({ id: layer, name: titles.get(sid) || sid, visible: true, opacity: 1 });
    }
    const blue = withShapes && !enemySheet ? sym.symbols.filter((x) => x.side === 'blue') : [];
    blue.forEach((s, i) => shapes.push({ id: `auto-fig-${sid}-${i}`, type: 'unit', side: s.side, sidc: SIDC[s.side], layer, points: [f.fwd(s.x, s.y).map((v) => +v.toFixed(6))] }));
    if (blue.length && !layers.some((l) => l.id === layer)) layers.push({ id: layer, name: titles.get(sid) || sid, visible: true, opacity: 1 });
    report.push({ sid, title: titles.get(sid) || sid, ok: true, borrowed: !!f.borrowed, twin: f.twin || null, rms: f.rms, anchors: f.inliers?.length || 0, red, blue: blue.length });
  }
  // 대대 작전지역 · 관심지역: the 작전투명도 picture (that was put on the map)
  let sectors = [];
  const ops = sids.find((sid) => /작전\s*투명도/.test(titles.get(sid) || '') && fits[sid].fwd);
  if (ops) {
    const r = await sectorsOf(path.join(dir, ops + '.jpg'), fits[ops]).catch(() => ({ sectors: [], drawn: [] }));
    sectors = nameSectors(r.sectors, bundle, units);
    // 찾은 긴 검은 선 (여단 경계 · 대대 지경선 · 후방 경계)만 작전투명도에 — 펜 선을 낱낱이 따면 토막 난 선이 된다
    if (withShapes) r.drawn.forEach((pts, i) => shapes.push({ id: `auto-fig-${ops}-ln${i}`, type: 'line', layer: 'sheet_' + ops, points: pts, style: { stroke: '#111111', stroke_width: 2.5 } }));
  }
  return { sheetGeo, shapes, layers, report, sectors, enemyRead };
}
