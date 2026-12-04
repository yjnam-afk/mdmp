// 작전지역 분석 (aetem IPB 1/5 — py/aozones: aetem ao_zones 그대로): 작전투명도의 경계선 (제대 · 좌우 부대 표기)으로 우리 대대 면
// (책임지역)을 자르고 전단선 · 전투초선 거리로 적지종심 · 경계 · 주방어 · 후방 구역을 나눈다 · 관심지역 = 책임지역을 옆 · 앞 · 뒤
// 여유 km (중대 커버) 넓힌 고리. 깊이 (경계지역 · 주방어 · 전방 한계)는 교관이 문제지에서 고친 값 (brief.zoneDepths), 없으면 aetem 기본.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { P } from '../db.js';
import { runPython } from '../python.js';
import { taskOf, isBeforeOpen } from '../tasks/model.js';
import { aoiOf } from './figureRead.js';
import { gridPoints } from './orderGeo.js';
import { saveHq } from './store.js';

const aoZonesRun = (input) => new Promise((resolve) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-aoz-'));
  const file = path.join(dir, 'in.json');
  fs.writeFileSync(file, JSON.stringify(input));
  runPython('aozones/read.py', [file], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 },
    (err, stdout, stderr) => {
      fs.rm(dir, { recursive: true, force: true }, () => {});
      try { resolve(JSON.parse(String(stdout).trim().split('\n').pop())); } catch {
        // 말없이 넘어가지 않는다 (사용자 2026-11-13 「적지종심지역 같은 게 표시가 안 되잖아」 — 서버 Python 에 shapely 가 없어 구역이 하나도 안 나왔다)
        const why = /No module named '?(\w+)/.exec(String(stderr))?.[1];
        const error = why ? `작전지역 분석을 하지 못했습니다: 서버 Python 에 ${why} 가 없습니다 (app/server/py/requirements.txt 설치 필요)` : `작전지역 분석을 하지 못했습니다${err ? ` (${String(err.message || err).split('\n')[0].slice(0, 120)})` : ''}`;
        console.error('aozones', error, String(stderr).slice(-400));
        resolve({ error });
      }
    });
});
export const DEPTH_KEYS = ['security_depth_km', 'mba_depth_km', 'forward_limit_km'];
// IPB 1 작전지역 분석 (aetem IpbDashboard ① 그대로 — ipb_ao · ipb_zones 의 자동 도형 auto-…만 바꾼다, 교관이 그린 건 그대로):
//   책임지역 = 작전투명도의 지경선 (좌·우 대대 표기) 로 자른 대대 면 — 검붉은 실선, 채움 · 이름 없음 (aetem ao-sector) · 구역 넷은 이 면에서
//   작전지역 (AO) = 따로 있는 단순 고리 (aetem areas 'ao': 처음엔 대대 면을 단순화한 시드, 교관이 「작전지역 편집」으로 고치면 그것 = brief.aoManual)
//     — 하늘색 점선. 고친 작전지역이 있으면 구역도 그 고리로 자른다 (aetem ao_source operator)
//   관심지역 (AOI) = 책임지역을 옆·앞·뒤 여유 km 넓힌 고리 (노란 점선) · 교관이 고치면 brief.aoiManual
//   면이 안 나오면 (그 대대 표기가 지경선에 없음 · 지경선 없음): aetem 처럼 아무것도 그리지 않고 경고문을 그대로 (bundle.aoZones.warnings)
//   · 투명도에 지경선이 없는 명령서는 그림 판독이 자른 대대 구역 (bundle.sectors)
// 고리의 넓이 중심 (경위도 그대로 — 구역은 몇 km 라 충분)
const ringCenter = (ring) => {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length], k = x0 * y1 - x1 * y0;
    a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
  }
  return Math.abs(a) < 1e-12 ? ring[0] : [cx / (3 * a), cy / (3 * a)];
};
const openRing = (ring) => (ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring);
// 작전지역 시드: 대대 면 (지경선을 따라 수백 점) 을 Ramer–Douglas–Peucker 로 단순화 — 교관이 정점을 끌어 고칠 수 있는 고리 (aetem 의
// 「작전지역 10지점」처럼). tol m
const simplifyRing = (ring, tol = 80) => {
  const pts = openRing(ring);
  if (pts.length <= 8) return pts;
  const lat0 = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
  const xy = pts.map((p) => [p[0] * kx, p[1] * ky]);
  const far = (lo, hi) => {
    const [ax, ay] = xy[lo], [bx, by] = xy[hi], L = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, bi = -1;
    for (let i = lo + 1; i < hi; i++) { const [x, y] = xy[i]; const d = Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L; if (d > best) { best = d; bi = i; } }
    return [best, bi];
  };
  const keep = new Set([0, pts.length - 1]);
  const rdp = (lo, hi) => { const [best, bi] = far(lo, hi); if (best > tol) { keep.add(bi); rdp(lo, bi); rdp(bi, hi); } };
  rdp(0, pts.length - 1);
  const [best, bi] = far(0, pts.length - 1);   // 닫는 변 (끝 ↔ 처음) 쪽도
  if (best > tol && bi > 0) keep.add(bi);
  const out = [...keep].sort((p, q) => p - q).map((i) => pts[i]);
  return out.length >= 3 ? out : pts;
};
const unitKey = (u) => String(u || '').replace(/\s/g, '').replace(/^제/, '');
// 볼록 껍질 (monotone chain) — [[lng, lat] …] → 고리 (닫는 점 없음)
const hull = (pts) => {
  const p = [...new Map(pts.map((q) => [q.map((v) => v.toFixed(5)).join(), q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return null;
  const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && x(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && x(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const r = [...lo.slice(0, -1), ...up.slice(0, -1)];
  return r.length >= 3 ? r : null;
};
// 지경선 · 그림 판독 구역 · 「작전지역은 …을 연하는」 이 다 없을 때 (aetem 작전지역 시드 사슬 — approach_plan.battalion_ao_fc · gazetteer.derive_ao):
//   ③ 우리 부대 과업 글에 적힌 좌표들의 볼록 껍질 (3점 이상) ④ 표제의 지도 네 모서리 (5+5 자리 3점 이상) — 둘 다 근사라 교관이 「작전지역 편집」으로 고친다
function aoGuess(b, br, bn) {
  const want = unitKey(br.oursUnit || `제${bn}대대`);
  const u = (br.units || []).find((x) => unitKey(x.unit) === want) || (br.units || []).find((x) => unitKey(x.unit).startsWith(want));
  const task = hull(gridPoints([u?.unit, u?.text, u?.tasks].filter(Boolean).join(' ')));
  if (task) return { pts: task, src: 'task', note: `${u.unit} 과업 좌표 기준 임시 작성` };
  const corners = gridPoints(b.header?.map_corners || '', true);
  const c = corners.length >= 3 ? hull(corners) : null;
  return c ? { pts: c, src: 'corners', note: '지도 모서리 기준 임시 작성' } : null;
}
export async function drawArea(id) {
  const t0 = taskOf(id);
  const b0 = P(t0.hq_bundle, null);
  if (!b0 || !isBeforeOpen(t0)) return;
  const br = P(t0.brief, {});
  const bn = Number(String(br.oursUnit || '').match(/(\d+)\s*대대/)?.[1]) || 1;
  const km = Math.min(20, Math.max(0, Number(br.aoiKm ?? 2) || 0));
  const depths = Object.fromEntries(DEPTH_KEYS.map((k) => [k, Number(br.zoneDepths?.[k])]).filter(([, v]) => Number.isFinite(v) && v > 0));
  // aetem 은 시트 이름이 정확히 「작전투명도」인 것을 읽는다
  const layers0 = (b0.drawing?.layers || []).map((l) => (/^작전\s*투명도$/.test(String(l.name || '').trim()) ? { ...l, name: '작전투명도' } : l));
  const shapes0 = (b0.drawing?.shapes || []).filter((x) => !(['ipb_ao', 'ipb_zones'].includes(x.layer) && /^auto-/.test(x.id)));
  const z0 = await aoZonesRun({ shapes: shapes0, layers: layers0, battalion: bn, params: { company_cover_km: km || 0.01, ...depths }, ...(br.aoManual?.length >= 3 ? { ao: { points: br.aoManual } } : {}) });
  const runError = z0?.error || null;
  const z = runError ? null : z0;
  // 지경선 면이 없는 부대: 그림에서 읽은 구역 (bundle.sectors) 이나 교관이 그린 작전지역을 책임지역으로 주고 한 번 더 — 구역 넷을 그 면에서 자른다
  //   (전엔 작전지역 · 관심지역만 그리고 구역은 없었다 — 사용자 2026-12-03 「자동 가능한 모든 대대에 … 주방어지역, 경계지역, 적지종심지역」)
  const noBn0 = !!String(br.oursUnit || '').trim() && !/(\d+)\s*대대/.test(String(br.oursUnit));
  const fig0 = (b0.sectors || []).find((x) => unitKey(x.unit) === unitKey(br.oursUnit));
  const ring0 = z && !(!noBn0 && z.sector?.length >= 3) ? (br.aoManual?.length >= 3 ? br.aoManual : fig0?.ao?.length >= 3 ? fig0.ao : null) : null;
  let z2 = null;
  if (ring0) {
    const r2 = await aoZonesRun({ shapes: shapes0, layers: layers0, battalion: bn, params: { company_cover_km: km || 0.01, ...depths }, sector: { points: ring0 } });
    if (r2 && !r2.error && (r2.zones || []).some((q) => q.rings?.length)) z2 = r2;
  }
  if (z && br.aoiManual?.length >= 3) z.aoi = br.aoiManual;
  // 그 사이 바뀐 과제 위에
  const t = taskOf(id);
  const b = P(t.hq_bundle, null);
  if (!b || !isBeforeOpen(t)) return;
  const unit = br.oursUnit || `제${bn}대대`;
  // aetem 색: 작전지역 #3aa8ff 점선 · 관심지역 #e3c318 점선 · 책임지역 #b91c1c 실선
  const AO_ST = { stroke: '#3aa8ff', stroke_width: 3, stroke_dasharray: '10 5', fill_opacity: 0 };
  const AOI_ST = { stroke: '#e3c318', stroke_width: 3, stroke_dasharray: '8 5', fill_opacity: 0 };
  const SEC_ST = { stroke: '#b91c1c', stroke_width: 2.5, fill_opacity: 0 };
  const lb = (text, color) => ({ text, color, font: 'bold 12px system-ui', background: 'rgba(255,255,255,0.8)' });
  let area = [], zones = [], guess = null;
  // 책임지역 면 (이름 없음 — aetem) 과 구역 넷 · 구역 이름은 한가운데 글자 도형으로
  const zoneShapes = (zz, ring) => [{ id: 'auto-z-sector', type: 'polygon', layer: 'ipb_zones', points: ring, style: SEC_ST },
    ...(zz.zones || []).flatMap((q) => [...(q.rings || []).map((r, i) => ({ id: `auto-z-${q.kind}-${i}`, type: 'polygon', layer: 'ipb_zones', points: r,
      style: { stroke: q.color, stroke_width: 2, fill: q.color, fill_opacity: 0.22 } })),
      ...(q.rings?.[0]?.length >= 3 ? [{ id: `auto-z-${q.kind}-label`, type: 'label', layer: 'ipb_zones', points: [ringCenter(q.rings[0])], label: lb(`${q.label} ${q.area_km2} km²`, q.color) }] : [])])];
  // 우리 부대를 골랐는데 이름에 「n대대」 가 없으면 (정보중대 · 포병대대 · 본부중대 …) 지경선의 대대 면을 쓰지 않는다 — 제1대대 면이 그 부대 이름표를 달고 그려져
  //   「바꿔도 안 바뀐다」 로 보였다 (사용자 2026-12-03). 그런 부대는 그림 판독 구역 · 교관이 그린 작전지역만
  const noBn = !!String(br.oursUnit || '').trim() && !/(\d+)\s*대대/.test(String(br.oursUnit));
  // 우리 부대를 고르기 전에는 작전지역을 그리지 않는다 (사용자 2026-12-04 「우리 부대 선택하기 전에 왜 1대대로 작전지역이 나오지?」 → 「ㅇㅇ」) —
  //   전엔 「제1대대 기준」 으로 1대대 면을 작전지역 · 구역으로 그려, 지형분석 · 접근로도 그 면으로 먼저 돌았다. 지경선이 나눈 대대 면은 모두 회색 후보로만
  const picked = !!String(br.oursUnit || '').trim();
  const sector = picked && !noBn && z?.sector?.length >= 3 ? openRing(z.sector) : null;
  const cand = (ring, i, name, how) => ({ id: 'auto-cand' + i, type: 'polygon', layer: 'ipb_ao', points: ring, style: { stroke: '#6b7280', stroke_width: 2, stroke_dasharray: '6 4', fill_opacity: 0 }, label: lb(`${name} 구역 (${how} — 우리 부대를 고르세요)`, '#4b5563') });
  const oursFig = (b.sectors || []).find((x) => unitKey(x.unit) === unitKey(br.oursUnit));
  if (sector) {
    const ao = br.aoManual?.length >= 3 ? br.aoManual : simplifyRing(sector);
    area = [{ id: 'auto-z-aoi', type: 'polygon', layer: 'ipb_ao', points: openRing(z.aoi || aoiOf(sector, km || 0.01)), style: AOI_ST, label: lb(`${unit} 관심지역 (AOI)`, '#8a6620') },
      { id: 'auto-z-ao', type: 'polygon', layer: 'ipb_ao', points: ao, style: AO_ST, label: lb(`${unit} 작전지역 (AO)`, '#2b6da8') }];
    zones = zoneShapes(z, sector);
  } else if (!picked && !(br.aoManual?.length >= 3) && Object.keys(z?.sectors || {}).length) {
    area = Object.entries(z.sectors).filter(([, r]) => r?.length >= 3).map(([n, r], i) => cand(openRing(r), i, `제${n}대대`, '지경선'));
  } else if (b.sectors?.length && (oursFig || !picked || !(br.aoManual?.length >= 3))) {
    const ours = oursFig;
    area = ours
      ? [{ id: 'auto-fig-aoi', type: 'polygon', layer: 'ipb_ao', points: aoiOf(ours.ao, km || 0.01), style: AOI_ST, label: lb(`${ours.unit} 관심지역 (AOI)`, '#8a6620') },
        { id: 'auto-fig-ao', type: 'polygon', layer: 'ipb_ao', points: br.aoManual?.length >= 3 ? br.aoManual : ours.ao, style: AO_ST, label: lb(`${ours.unit} 작전지역 (AO)`, '#2b6da8') }]
      // 우리 부대를 아직 안 골랐으면 그림 판독이 자른 대대 구역을 모두 후보로 (회색 점선 · 대대 이름) — 고르면 그 대대 것만 작전지역이 된다.
      // 골랐는데 그 대대 구역이 없으면 아무것도 그리지 않는다 (다른 대대 면을 우리 것처럼 보이지 않게)
      : !String(br.oursUnit || '').trim()
        ? b.sectors.map((x, i) => cand(x.ao, i, x.unit, '그림 판독'))
        : [];
  } else if (br.aoManual?.length >= 3) {
    // 경계선 (작전투명도 선 · 그림 판독 구역) 이 없고 작전지역 꼭짓점만 있을 때 — 명령서 글 「작전지역은 …을 연하는」 (importDoc · aoFromText) 이나
    //   교관의 「작전지역 편집」: 작전지역과 그 둘레 관심지역만 (구역 넷은 전단선 · 경계선이 있어야 나눈다) — 사용자 2026-11-12 「작전지역 해결 방법」
    area = [{ id: 'auto-t-aoi', type: 'polygon', layer: 'ipb_ao', points: br.aoiManual?.length >= 3 ? br.aoiManual : aoiOf(br.aoManual, km || 0.01), style: AOI_ST, label: lb(`${unit} 관심지역 (AOI)`, '#8a6620') },
      { id: 'auto-t-ao', type: 'polygon', layer: 'ipb_ao', points: br.aoManual, style: AO_ST, label: lb(`${unit} 작전지역 (AO)`, '#2b6da8') }];
  // 우리 부대를 골랐으면 「지도 모서리 기준」 근사 (지도 전체 네모) 는 쓰지 않는다 — 구역이 없는 부대를 고르면 지도 전체가 그 부대 작전지역으로 그려지고
  //   「작전지역 그리기」 단추도 안 나왔다 (사용자 2026-12-03 「1대대 외 직접 그리기 지역들은 제대로 작동을 안 하는데」). 과업 좌표 기준 근사만 남긴다
  } else if (picked && !noBn && (guess = aoGuess(b, br, bn)) && (guess.src !== 'corners' || (guess = null))) { // 근사는 고른 부대의 과업 좌표로만 (지도 모서리 네모는 쓰지 않는다)
    area = [{ id: 'auto-t-aoi', type: 'polygon', layer: 'ipb_ao', points: br.aoiManual?.length >= 3 ? br.aoiManual : aoiOf(guess.pts, km || 0.01), style: AOI_ST, label: lb(`${unit} 관심지역 (AOI)`, '#8a6620') },
      { id: 'auto-t-ao', type: 'polygon', layer: 'ipb_ao', points: guess.pts, style: AO_ST, label: lb(`${unit} 작전지역 (AO · 근사)`, '#2b6da8') }];
  }
  const usedRing = area.find((x) => x.id === 'auto-fig-ao' || x.id === 'auto-t-ao')?.points;
  const zx = z2 && usedRing && !guess && JSON.stringify(usedRing) === JSON.stringify(ring0) ? z2 : null;
  if (zx) zones = zoneShapes(zx, openRing(zx.sector?.length >= 3 ? zx.sector : usedRing));
  const d = b.drawing || { shapes: [], layers: [] };
  d.shapes = [...(d.shapes || []).filter((x) => !(['ipb_ao', 'ipb_zones'].includes(x.layer) && /^auto-/.test(x.id))), ...area, ...zones];
  for (const [lid, name, color, n] of [['ipb_ao', '작전지역 · 관심지역', '#3aa8ff', area.length], ['ipb_zones', '책임지역 구역', '#b91c1c', zones.length]]) {
    if (n && !(d.layers || []).some((l) => l.id === lid)) d.layers = [...(d.layers || []), { id: lid, name, color, opacity: 1, visible: true }];
  }
  d.layers = (d.layers || []).filter((l) => l.id !== 'ipb_zones' || d.shapes.some((x) => x.layer === 'ipb_zones'));
  // 늘 남긴다 (면이 없어도 — 경고문 · 면이 닫히는 대대 목록을 화면이 보여 준다)
  const aoZones = zx ? { battalion: picked ? bn : null, source: 'operator', aoSource: zx.ao_source, aoiSource: br.aoiManual ? 'operator' : 'auto', aoPts: usedRing.length, sectorPts: usedRing.length, sectorKm2: zx.sector_area_km2 ?? null, aoiPts: 0,
    params: zx.params, zones: (zx.zones || []).map((q) => ({ kind: q.kind, label: q.label, area_km2: q.area_km2, color: q.color })), warnings: zx.warnings || [], battalions: Object.keys(z?.sectors || {}), guess: null }
    : z ? { battalion: picked ? bn : null, source: sector ? z.sector_source : 'none', aoSource: z.ao_source, aoiSource: br.aoiManual ? 'operator' : 'auto',
    aoPts: area.find((x) => x.id === 'auto-z-ao')?.points.length ?? 0, sectorPts: sector ? sector.length : 0, sectorKm2: sector ? z.sector_area_km2 : null, aoiPts: sector ? (z.aoi || []).length : 0,
    params: z.params, zones: sector ? (z.zones || []).map((q) => ({ kind: q.kind, label: q.label, area_km2: q.area_km2, color: q.color })) : [], warnings: z.warnings || [], battalions: Object.keys(z.sectors || {}), guess: guess ? { src: guess.src, note: guess.note } : null }
    : runError ? { battalion: bn, source: 'none', zones: [], warnings: [], battalions: [], error: runError, guess: guess ? { src: guess.src, note: guess.note } : null } : null;
  saveHq(t, { ...b, drawing: d, aoZones }, null, false);
}
