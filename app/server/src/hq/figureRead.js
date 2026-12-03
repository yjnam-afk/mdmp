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
    cacheable: (r) => Array.isArray(r?.report) && r.report.length > 0 && r.report.every((x) => x.ok) && Array.isArray(r.shapes) && Array.isArray(r.layers) && Array.isArray(r.sectors) && !!r.sheetGeo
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
  // Prepare two pictures ahead; the shared request queue still permits only four AI calls.
  await pool(sids, 2, async (sid) => {
    const file = path.join(dir, sid + '.jpg');
    const progress = (value = {}) => { parts.set(sid, value); reportProgress(); };
    progress();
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
  });
  // 맞추지 못한 그림: 같은 크기 (같은 바탕 지도)의 맞춘 그림을 빌린다
  for (const sid of sids) if (!fits[sid].fwd) {
    const twin = sids.map((s) => fits[s]).filter((f) => f.fwd && f.W === fits[sid].W && f.H === fits[sid].H).sort((a, b) => a.rms - b.rms)[0];
    if (twin) fits[sid] = { ...twin, borrowed: true, why: fits[sid].error };
  }
  const sheetGeo = {}, shapes = [], layers = [], report = [];
  for (const sid of sids) {
    const f = fits[sid];
    if (!f.fwd) { report.push({ sid, title: titles.get(sid) || sid, ok: false, why: f.error }); continue; }
    sheetGeo[sid] = { corners: [[0, 0], [f.W, 0], [f.W, f.H], [0, f.H]].map(([x, y]) => f.fwd(x, y).map((v) => +v.toFixed(6))), opacity: 0.8 };
    const sym = await py('symbols.py', [path.join(dir, sid + '.jpg')]).catch(() => ({ symbols: [] }));
    const layer = 'sheet_' + sid;
    // 적 부호는 적 작전예상도 (정보 부록)에만, 아군 부호는 그 밖 시트에만 — 같은 바탕 그림 여러 장에 같은 부호가 겹쳐 있다
    const enemySheet = /적/.test(titles.get(sid) || '');
    sym.symbols = withShapes ? sym.symbols.filter((x) => (x.side === 'red') === enemySheet) : [];
    sym.symbols.forEach((s, i) => shapes.push({ id: `auto-fig-${sid}-${i}`, type: 'unit', side: s.side, sidc: SIDC[s.side], layer, points: [f.fwd(s.x, s.y).map((v) => +v.toFixed(6))] }));
    if (sym.symbols.length) layers.push({ id: layer, name: titles.get(sid) || sid, visible: true, opacity: 1 });
    report.push({ sid, title: titles.get(sid) || sid, ok: true, borrowed: !!f.borrowed, twin: f.twin || null, rms: f.rms, anchors: f.inliers?.length || 0, red: sym.symbols.filter((s) => s.side === 'red').length, blue: sym.symbols.filter((s) => s.side === 'blue').length });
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
  return { sheetGeo, shapes, layers, report, sectors };
}
