// 문제지 「접근로」 탭 — 지형분석 다음의 독립 탭 (사용자 2026-12-03 「접근로는 저거로는 안될텐데」 「지도상 접근로는 정말 저거 하나일까」
//   「접근로의 개념을 봤을 땐 저거는 잘못 나온거 같음」 「접근로는 따로 보여줘야 하는 정보가 많지 않나? 다른 오코카랑 같이 탭으로 묶여도 되나」 「접근로는 여전히..」).
//   접근로는 최소 비용 선이 아니다 — 통합장애물도 (통행불가 · 제한) 에서 찾은 기동로 (통행불가 지형 사이의 틈 · 폭이 수용 제대를 정한다) 를 묶은 것이고,
//   지도에는 적 쪽에서 목표로 가는 「넓은 화살표」 로 그린다 (주 = 진하게 · 보조 = 옅게 · 침투 = 가는 점선). 계산은 서버 (map/avenues.js · map/corridor.js).
//   여기: useAvenue (문제지가 쥐는 상태 — 패널 · 작은 지도 · 큰 지도가 같이 쓴다) · useAvenueMap (지도에 그리기 — TacMap) · AvenueLegend (지도 아래 범례 띠) · AvenueTab (오른쪽 패널).
//   분석은 단추 없이 자동 (사용자 2026-12-03 「무조건 자동 입력인데 왜 버튼을 만들어」): 탭을 열었을 때 저장된 결과가 지금 책임지역 · 적 부대 · 기준 폭의 것이 아니면 돌린다 · 머리줄의 작은 새로고침 아이콘으로도.
//   도는 동안에는 고리 · 뼈대 그림만 (글자 로딩 없음). 표의 숫자 (폭 · 길이 · 애로) 는 지형 자료에서 계산한 것만 — 구분 · 수용 제대는 지형 기준 추정이라 교관이 선택 상자로 고친다.
//   교관이 고친 칸 · 손으로 넣은 행은 다시 분석해도 남는다 (shared/avenueRows.js mergeRows). 학생 문제지는 같은 화면을 읽기 전용으로 (교관이 「문제지에 넣기」 한 과제만).
//   (사용자 2026-12-03 「접근로는 보병 기계병 등등등 따로 해야지」) 부대 유형마다 따로다 — 탭 맨 위의 나눔 단추 「기갑 · 기계화 | 도보 보병」 이 지도 밑그림 (그 유형의 통합장애물도) · 접근로 · 표 · 기준 폭을 함께 바꾼다.
//   번호는 유형 머리글자를 붙여 「기 A1」 「보 A1」 (표 · 지도 조각 · 상세가 같다). 표는 실측 폭 (대표 · 최소) 이 먼저고 수용 제대는 기준 폭에서 나온 꼬리표다 (기준에 못 미쳐도 접근로를 감추지 않는다).
//   주 / 보조 / 침투는 명령서의 타격방향 문장이 먼저 (「명령서」) · 맞는 축선이 없을 때만 지형 순위 (「지형 기준」) — 교관이 선택 상자로 고친다.
import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { api, getToken } from '../../data/api.js';
import { C } from '../ui.jsx';
import { Shell } from './IpbTabs.jsx';
import { AV_TYPES, AV_W_KEYS, AV_W_NOTE, AV_ECH, AV_CLS, AV_WIDTHS, AV_SLOPE, avLabel, typeOf, widthsOf, widthsOne, widthsKey, slopeOf, slopeKey, mergeRows, fillCells, patchRow, renumber, avenueFp } from '../../../../shared/avenueRows.js';
import './avenue.css';

const CLS_NAME = Object.fromEntries(AV_CLS);
// 접근로 적색 (아군 접근로 = 공격 과제는 청색) · 애로 주황 · 통제 지형 호박색 · 적 부대 적색 테
export const AV_COL = { red: '#D92D20', redD: '#912018', blue: '#1D4ED8', blueD: '#1E3A8A', bn: '#C2410C', kt: '#B45309', ink: '#191F28' };
const WHY = {
  off: '자동 지형분석 서버가 연결되어 있지 않아 접근로를 계산하지 못했습니다. 표는 직접 채웁니다.',
  nodata: '이 지역은 지형 자료가 없어 접근로를 계산하지 못했습니다. 표는 직접 채웁니다.',
  noring: '책임지역 (작전지역) 이 정해지면 접근로가 자동으로 채워집니다.',
  noenemy: '적 부대 위치가 없어 접근로를 만들지 못했습니다. 적 상황 탭에서 적 부대를 지도에 놓으면 채워집니다.',
  noroute: '적 쪽에서 목표까지 이어지는 통행 가능한 틈을 찾지 못했습니다. 표는 직접 채웁니다.',
  down: '자동 지형분석 서버에 연결하지 못했습니다. 표는 직접 채울 수 있습니다.',
  nodem: '표고 자료를 받지 못해 도보 통행 등급을 만들지 못했습니다. 표는 직접 채웁니다.'
};
const TYPE_NAME = Object.fromEntries(AV_TYPES.map(([k, n]) => [k, n]));
const ran = new Set(); // 과제 · 입력 지문 · 기준 폭마다 한 번만 저절로 돌린다 (실패해도 되풀이하지 않는다 — 새로고침 아이콘으로 다시)
const blobs = new Map(); // 밑그림 (과제 · 분석 시각 · 유형마다 한 번 받는다)
const underlayOf = (taskId, ver, kind) => {
  const id = taskId + ':' + ver + ':' + kind;
  if (!blobs.has(id)) blobs.set(id, fetch(`/api/tasks/${taskId}/avenues/underlay?t=${kind}&v=${ver}`, { headers: getToken() ? { authorization: 'Bearer ' + getToken() } : {} })
    .then((r) => { if (!r.ok) throw new Error('underlay ' + r.status); return r.blob(); }).then((b) => URL.createObjectURL(b)).catch(() => { blobs.delete(id); return null; }));
  return blobs.get(id);
};
const shapesOf = (bundle) => (bundle?.drawing?.shapes || []).filter((s) => s && s.type === 'polygon' && /^ipb_/.test(String(s.layer || '')) && Array.isArray(s.points) && s.points.length >= 3);
// 문제지의 도형에서: 책임지역 (지경선을 따라간 면 — 없으면 작전지역) · 구역 고리들 (주방어 · 경계 · 적지종심 · 후방)
export function avenueArea(bundle) {
  const ps = shapesOf(bundle);
  const sector = ps.find((s) => s.id === 'auto-z-sector') || ps.find((s) => s.id === 'auto-z-ao') || ps.find((s) => /^auto-fig-ao/.test(s.id) && !/aoi/.test(s.id));
  return { sector: sector?.points || null, zones: ps.filter((s) => /^auto-z-(mba|rear|deep|security)-\d+$/.test(s.id)).map((s) => s.points) };
}

// 문제지가 쥔다. v = brief.ipb.avenue · set(v) 저장 · bundle = 문제지 도형 · units = brief.enemyUnits · type = 과제 유형 · active = 접근로 탭이 열렸다
export function useAvenue({ taskId, v, set, bundle, units, type, editable, active }) {
  const [kind, setKindState] = useState('trk'); // 보고 있는 부대 유형 (trk 기갑 · 기계화 | foot 도보 보병)
  const [sel, setSel] = useState(null);   // 고른 접근로 (행의 g)
  const [fly, setFly] = useState(0);      // 표에서 골랐을 때만 지도가 그 접근로에 맞춘다
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [why, setWhy] = useState('');
  const [geo, setGeo] = useState(null);
  const [under, setUnder] = useState(null);
  const area = avenueArea(bundle);
  const fp = area.sector ? avenueFp({ rings: [area.sector, ...area.zones], units, type }) : '';
  const widths = widthsOf(v?.widths), wk = widthsKey(widths), slope = slopeOf(v?.slope), sk = slopeKey(slope);
  const live = useRef({}); live.current = { v, set, fp, widths, slope };
  const seq = useRef(0);
  const draft = async (rows) => {
    const need = rows.filter((r) => r.src === 'auto' && !String(r.enemyUse || '').trim() && !String(r.blueCounter || '').trim());
    if (!need.length) return;
    setDrafting(true);
    try {
      const r = await api.post(`/tasks/${taskId}/avenues/draft`, { rows: need.map(({ id, t, g, cls, basis, axis, ech, repW, minW, km, corridors, b, k, facts }) => ({ id, t, g, cls, basis, axis, ech, repW, minW, km, corridors, b, k, facts })) });
      const cur = live.current.v || {};
      if (r.cells && Object.keys(r.cells).length) live.current.set({ ...cur, rows: fillCells(cur.rows || [], r.cells) });
    } catch { /* 사내 AI 가 꺼져 있다 — 칸은 비워 둔다 (교관이 쓴다) */ } finally { setDrafting(false); }
  };
  const run = async (force) => {
    const { fp: k, widths: w, slope: sl } = live.current;
    if (!k) return;
    const my = ++seq.current;
    setBusy(true); setWhy('');
    try {
      const r = await api.post(`/tasks/${taskId}/avenues/analyze`, { widths: w, slope: sl, ...(force ? { force: true } : {}) });
      if (seq.current !== my) return;
      const cur = live.current.v || {}; // 기다리는 동안 교관이 고친 것 위에 합친다
      if (!r.ok) {
        setWhy(WHY[r.why] || WHY.down);
        // 지형 자료가 없어도: 명령서의 타격방향 문장 · 명령서가 이름 붙인 축선 (도형 없는 행) 은 넣는다 — 표가 비어 있을 때만
        if ((r.hq && !cur.hq) || (!(cur.rows || []).length && (r.axes || []).length)) live.current.set({ ...cur, hq: cur.hq || r.hq || '', rows: (cur.rows || []).length ? cur.rows : r.axes || [] });
        return;
      }
      const rows = mergeRows((cur.rows || []).filter((x) => x.src !== 'ord'), cur.gone, r.rows);
      live.current.set({ ...cur, hq: r.hq || cur.hq || '', widths: w, slope: sl, rows, miss: r.miss || [], an: { ring: k, v: r.v, w: widthsKey(w), s: slopeKey(sl), by: r.by, at: new Date().toISOString(), geo: 1 } });
      setSel((s) => (rows.some((x) => x.g === s) ? s : null));
      draft(rows);
    } catch { if (seq.current === my) setWhy(WHY.down); } finally { if (seq.current === my) setBusy(false); }
  };
  useEffect(() => {
    const key = taskId + ':' + fp + ':' + wk + ':' + sk;
    if (!active || !editable || !taskId || !fp || (v?.an?.ring === fp && v?.an?.w === wk && v?.an?.s === sk) || ran.has(key)) return;
    ran.add(key);
    run(false);
  }, [active, editable, taskId, fp, wk, sk, v?.an?.ring, v?.an?.w, v?.an?.s]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { seq.current++; }, []);
  // 지도 도형 (서버 파일) — 분석 시각이 바뀌면 다시. 파일이 없으면 (서버 자료가 지워졌다) 교관 화면은 한 번 다시 분석한다
  const ver = v?.an?.geo ? v.an.v : 0;
  useEffect(() => {
    setGeo(null);
    if (!active || !taskId || !ver) return undefined;
    let alive = true;
    api.get(`/tasks/${taskId}/avenues/geo?v=${ver}`).then((g) => { if (alive) setGeo(g); })
      .catch(() => { if (alive && editable && !ran.has(taskId + ':geo:' + ver)) { ran.add(taskId + ':geo:' + ver); run(true); } });
    return () => { alive = false; };
  }, [active, taskId, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  // 밑그림 = 보고 있는 유형의 통합장애물도
  useEffect(() => {
    setUnder(null);
    if (!active || !taskId || !ver) return undefined;
    let alive = true;
    underlayOf(taskId, ver, kind).then((u) => { if (alive) setUnder(u); });
    return () => { alive = false; };
  }, [active, taskId, ver, kind]);
  const rows = v?.rows || [], rowsT = rows.filter((r) => typeOf(r.t) === kind), geoT = geo?.types?.[kind] || null;
  const put = (next, more) => { const cur = live.current.v || {}; live.current.set({ ...cur, rows: next, ...more }); };
  const miss = (v?.miss || []).filter(Boolean);
  return {
    kind, setKind: (k) => { if (k !== kind) { setKindState(typeOf(k)); setSel(null); } },
    rows, rowsT, hq: v?.hq || '', miss, widths, slope, geo, geoT, under, area, sel: rowsT.some((r) => r.g === sel) ? sel : null, fly, busy, drafting, by: v?.an?.by || '',
    select: (g, go) => { setSel(g); if (go) setFly((x) => x + 1); },
    patch: (g, f, val) => put((live.current.v?.rows || []).map((r) => (r.g === g ? patchRow(r, f, val) : r))),
    remove: (g) => { const cur = live.current.v || {}, r = (cur.rows || []).find((x) => x.g === g); put(renumber((cur.rows || []).filter((x) => x.g !== g)), r?.src === 'auto' ? { gone: [...new Set([...(cur.gone || []), g])] } : {}); if (sel === g) setSel(null); },
    add: () => { const g = 'h' + Date.now().toString(36), cur = live.current.v || {}; put(renumber([...(cur.rows || []), { id: '', t: kind, g, src: 'hand', cls: 'sub', basis: '', axis: '', ech: '', name: '', repW: 0, minW: 0, chokeMgrs: '', km: 0, from: '', to: '', corridors: 0, b: [], k: [], facts: { o: '', c: '', ob: '' }, enemyUse: '', blueCounter: '' }])); setSel(g); },
    setWidths: (k, w) => { const cur = live.current.v || {}; live.current.set({ ...cur, widths: widthsOf({ ...live.current.widths, [k]: w }) }); },
    setSlope: (s) => { const cur = live.current.v || {}; live.current.set({ ...cur, slope: slopeOf(s) }); },
    // 회색 한 줄: 분석 전체가 안 됐을 때 · 이 유형만 안 됐을 때
    note: !editable || busy ? '' : why || (!fp ? WHY.noring : geoT && !geoT.ok ? `${TYPE_NAME[kind]}: ${WHY[geoT.why] || WHY.noroute}` : ''),
    refresh: editable && fp ? () => run(true) : null
  };
}

// ── 지도에 그리기 ──────────────────────────────────────────────────────────────────────────────
//   아래부터: 밑그림 (통행불가 · 제한 2색 — 왜 거기가 틈인지 보이게) → 접근로 띠 (넓은 화살표) → 기동로 중심선 (가는 선) → 침투로 점선 → 구역 윤곽 (면 없음) → 책임지역 실선.
//   표식: 접근로 번호 「A1 대대」 (적 쪽 끝) · 적 출발 부대 E1 … · 고른 접근로의 애로 ◆B# · 통제 지형 ▲K# 만. 고른 접근로는 진하게 (나머지 35 %) 하고 지도를 그 띠에 맞춘다.
const SRC = { zone: 'pb-av-zone', band: 'pb-av-band', line: 'pb-av-line' }, UNDER = 'pb-av-under';
const LAYERS = ['pb-av-under-l', 'pb-av-band-fill', 'pb-av-band-edge', 'pb-av-mc', 'pb-av-inf-casing', 'pb-av-inf', 'pb-av-head', 'pb-av-zone-l', 'pb-av-sec-casing', 'pb-av-sec'];
const fc = (features) => ({ type: 'FeatureCollection', features });
const drawn = new WeakMap(), moved = new WeakSet();
function clear(map) {
  try {
    for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id);
    for (const id of [...Object.values(SRC), UNDER]) if (map.getSource(id)) map.removeSource(id);
  } catch { /* 지도가 먼저 걷혔다 */ }
  drawn.delete(map);
}
const closed = (r) => [...r, r[0]];
// 행 (구분 · 고름) + 도형 → 그릴 것. 지운 행의 도형은 그리지 않는다
function featuresOf(a) {
  const av = a.av, rowBy = new Map(av.rowsT.map((r) => [r.g, r])), band = [], line = [];
  for (const s of av.geoT?.avenues || []) {
    const r = rowBy.get(s.g); if (!r) continue;
    const p = { g: s.g, cls: r.cls, dim: av.sel && av.sel !== s.g ? 1 : 0, sel: av.sel === s.g ? 1 : 0, blue: s.side === 'blue' ? 1 : 0 };
    if (s.kind === 'band' && r.cls !== 'inf') {
      band.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [closed(s.band)] }, properties: p });
      for (const l of s.lines || []) line.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: l }, properties: { ...p, k: 'mc' } });
    } else {
      const pts = s.kind === 'band' ? s.axis : s.line;
      line.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: { ...p, k: r.cls === 'inf' ? 'inf' : 'solid' } });
      if (s.head?.length === 3) band.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [closed(s.head)] }, properties: { ...p, k: 'head' } });
    }
  }
  const zone = [...(a.area.zones || []).map((z) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: closed(z) }, properties: { k: 'zone' } })),
    ...(a.area.sector ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: closed(a.area.sector) }, properties: { k: 'sector' } }] : [])];
  return { [SRC.zone]: fc(zone), [SRC.band]: fc(band), [SRC.line]: fc(line) };
}
function draw(map, a) {
  try {
    const data = featuresOf(a), av = a.av;
    for (const src of Object.values(SRC)) { const s = map.getSource(src); if (!s) map.addSource(src, { type: 'geojson', data: data[src] }); else s.setData(data[src]); }
    const is = (k, val) => ['==', ['get', k], val], round = { 'line-cap': 'round', 'line-join': 'round' };
    const col = ['case', is('blue', 1), AV_COL.blue, AV_COL.red], colD = ['case', is('blue', 1), AV_COL.blueD, AV_COL.redD];
    const add = (l) => { if (!map.getLayer(l.id)) map.addLayer(l); };
    add({ id: 'pb-av-band-fill', type: 'fill', source: SRC.band, filter: ['!=', ['get', 'k'], 'head'], paint: { 'fill-color': col, 'fill-opacity': ['case', is('dim', 1), 0.1, is('cls', 'main'), 0.42, 0.24] } });
    add({ id: 'pb-av-band-edge', type: 'line', source: SRC.band, filter: ['!=', ['get', 'k'], 'head'], layout: { 'line-join': 'round' }, paint: { 'line-color': colD, 'line-width': ['case', is('cls', 'main'), 3.2, 1.8], 'line-opacity': ['case', is('dim', 1), 0.35, 1] } });
    add({ id: 'pb-av-mc', type: 'line', source: SRC.line, filter: is('k', 'mc'), layout: round, paint: { 'line-color': colD, 'line-width': 1.2, 'line-opacity': ['case', is('dim', 1), 0.15, is('sel', 1), 0.8, 0.45], 'line-dasharray': [4, 3] } });
    add({ id: 'pb-av-inf-casing', type: 'line', source: SRC.line, filter: ['!=', ['get', 'k'], 'mc'], layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': 5.5, 'line-opacity': ['case', is('dim', 1), 0.3, 0.85] } });
    add({ id: 'pb-av-inf', type: 'line', source: SRC.line, filter: is('k', 'inf'), paint: { 'line-color': colD, 'line-width': 2.6, 'line-dasharray': [2.2, 1.6], 'line-opacity': ['case', is('dim', 1), 0.35, 1] } });
    add({ id: 'pb-av-head', type: 'fill', source: SRC.band, filter: is('k', 'head'), paint: { 'fill-color': colD, 'fill-opacity': ['case', is('dim', 1), 0.35, 1] } });
    add({ id: 'pb-av-zone-l', type: 'line', source: SRC.zone, filter: is('k', 'zone'), paint: { 'line-color': '#1957C2', 'line-width': 1.4, 'line-dasharray': [4, 3], 'line-opacity': 0.85 } });
    add({ id: 'pb-av-sec-casing', type: 'line', source: SRC.zone, filter: is('k', 'sector'), layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': 5.5, 'line-opacity': 0.85 } });
    add({ id: 'pb-av-sec', type: 'line', source: SRC.zone, filter: is('k', 'sector'), layout: round, paint: { 'line-color': AV_COL.ink, 'line-width': 2.5 } });
    // 밑그림: 그림이 바뀌면 source 를 새로 만든다 (maplibre 는 같은 자리의 그림 갱신을 반영하지 못한다) · 띠 아래 · 알파는 그림에 들어 있다 (≤ 45 %)
    const quad = av.under && av.geo?.quad?.length === 4 ? av.geo.quad : null, was = drawn.get(map) || {};
    if (!quad) { if (map.getLayer('pb-av-under-l')) map.removeLayer('pb-av-under-l'); if (map.getSource(UNDER)) map.removeSource(UNDER); }
    else if (was.url !== av.under || !map.getSource(UNDER) || !map.getLayer('pb-av-under-l')) {
      if (map.getLayer('pb-av-under-l')) map.removeLayer('pb-av-under-l'); if (map.getSource(UNDER)) map.removeSource(UNDER);
      map.addSource(UNDER, { type: 'image', url: av.under, coordinates: quad });
      map.addLayer({ id: 'pb-av-under-l', type: 'raster', source: UNDER, paint: { 'raster-opacity': 1, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, 'pb-av-band-fill');
    }
    drawn.set(map, { url: quad ? av.under : null });
  } catch { /* 스타일을 아직 읽는 중 — styledata 에서 다시 */ }
}
// 번호 표식 (DOM): 뿌리 = 진짜 자리 (크기 0) · 그 안에 조각 — 겹치면 옆 자리로 비켜 놓고 진짜 자리에 작은 점
const CHIP_H = 26;
const chipW = (t) => Math.max(CHIP_H, 16 + [...t].reduce((w, c) => w + (/[\d ]/.test(c) ? 7 : /[A-Z◆▲]/.test(c) ? 9.5 : 12.5), 0));
function markEl(it) {
  const root = document.createElement('div'); root.style.cssText = 'width:0;height:0;';
  const dot = document.createElement('i'); dot.style.cssText = `position:absolute;left:-4px;top:-4px;width:8px;height:8px;box-sizing:border-box;border-radius:50%;background:${it.color};border:1.5px solid #FFFFFF;display:none;`;
  const chip = document.createElement(it.click ? 'button' : 'div');
  if (it.click) { chip.type = 'button'; chip.setAttribute('aria-label', it.aria || it.text); chip.setAttribute('aria-pressed', it.on ? 'true' : 'false'); }
  const out = it.hollow; // 적 부대: 흰 바탕 + 적색 테 (접근로 조각과 헷갈리지 않게)
  chip.style.cssText = `position:absolute;left:0;top:0;transform:translate(-50%,-50%);box-sizing:border-box;height:${CHIP_H}px;width:${chipW(it.text)}px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:${out ? 6 : 999}px;`
    + `font:700 12px/1 Pretendard,'Malgun Gothic',sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;color:${out ? it.color : '#FFFFFF'};background:${out ? '#FFFFFF' : it.color};border:2px solid ${out ? it.color : '#FFFFFF'};`
    + `box-shadow:0 1px 4px rgba(0,0,0,0.45)${it.on ? `,0 0 0 3px ${it.color}` : ''};opacity:${it.dim ? 0.55 : 1};cursor:${it.click ? 'pointer' : 'default'};`;
  chip.textContent = it.text;
  root.append(dot, chip);
  return { root, chip, dot };
}
const SLOTS = [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -2], [0, 2], [2, 0], [-2, 0]];
function spread(map, list) {
  const placed = [];
  for (const m of list) {
    let p; try { p = map.project(m.it.ll); } catch { return; }
    const w = chipW(m.it.text);
    const free = (x, y) => !placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 3 && Math.abs(q.y - y) < CHIP_H + 3);
    const s = SLOTS.find(([dx, dy]) => free(p.x + dx * (w + 4), p.y + dy * (CHIP_H + 4))) || SLOTS[0];
    const ox = s[0] * (w + 4), oy = s[1] * (CHIP_H + 4);
    placed.push({ x: p.x + ox, y: p.y + oy, w });
    m.chip.style.transform = `translate(-50%,-50%) translate(${ox}px,${oy}px)`;
    m.dot.style.display = ox || oy ? 'block' : 'none';
  }
}
const chipText = (r) => avLabel(r) + (r.cls === 'inf' ? ' 침투' : r.ech ? ' ' + r.ech : '');
function marks(a) {
  const av = a.av, out = [], shapeBy = new Map((av.geoT?.avenues || []).map((s) => [s.g, s]));
  for (const r of av.rowsT) {
    const s = shapeBy.get(r.g); if (!s) continue;
    const pts = s.kind === 'band' ? s.axis : s.line, at = pts[Math.min(pts.length - 1, Math.max(1, Math.round(pts.length * 0.14)))];
    out.push({ id: 'a:' + r.g, g: r.g, ll: at, text: chipText(r), aria: `${avLabel(r)} ${CLS_NAME[r.cls]} 접근로`, color: s.side === 'blue' ? AV_COL.blue : AV_COL.red, click: true, on: av.sel === r.g, dim: !!av.sel && av.sel !== r.g });
  }
  const selRow = av.rowsT.find((r) => r.g === av.sel);
  if (selRow && shapeBy.has(selRow.g)) {
    for (const b of selRow.b || []) if (b.ll) out.push({ id: 'b:' + b.n, ll: b.ll, text: '◆' + b.n, color: AV_COL.bn });
    for (const k of selRow.k || []) if (k.ll) out.push({ id: 'k:' + k.n, ll: k.ll, text: '▲' + k.n, color: AV_COL.kt });
  }
  for (const e of av.geoT?.starts || []) out.push({ id: 'e:' + e.n, ll: e.ll, text: e.n, color: AV_COL.red, hollow: true });
  return out;
}
const boundsOf = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]; };

// TacMap 이 부른다. a = { av (useAvenue), area } (없으면 아무것도 안 그린다) · n = 지도가 새로 뜬 횟수 · full = 큰 지도
export function useAvenueMap(map, a, n, full = false) {
  const av = a?.av || null;
  useEffect(() => {
    if (!map || !a) return undefined;
    const re = () => draw(map, a);
    re();
    map.on('styledata', re);
    return () => { try { map.off('styledata', re); } catch { /* 지도가 먼저 걷혔다 */ } };
  }, [map, n, !!a, av?.geo, av?.kind, av?.under, av?.rows, av?.sel, a?.area?.sector]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (map) clear(map); }, [map, n]);
  useEffect(() => {
    if (!map || !a) return undefined;
    const on = (e) => { if (e?.originalEvent) moved.add(map); };
    try { map.on('movestart', on); map.on('zoomstart', on); } catch { return undefined; }
    return () => { try { map.off('movestart', on); map.off('zoomstart', on); } catch { /* 지도가 먼저 걷혔다 */ } };
  }, [map, n, !!a]);
  // 처음 맞추기: 접근로 전부 + 책임지역이 다 보이게 (사용자가 손으로 옮긴 뒤에는 다시 맞추지 않는다)
  const pad = { top: full ? 40 : 52, left: 36, right: 36, bottom: full ? 90 : 56 };
  const geoV = av?.geo?.v || 0, secN = a?.area?.sector?.length || 0;
  useEffect(() => {
    if (!map || !a) return undefined;
    const fit = () => {
      if (moved.has(map)) return;
      const pts = [...(a.area.sector || []), ...(av.geoT?.avenues || []).flatMap((s) => s.band || s.line || []), ...(av.geoT?.starts || []).map((e) => e.ll)];
      if (pts.length < 2) return;
      try { map.fitBounds(boundsOf(pts), { padding: pad, duration: 0, maxZoom: 15 }); } catch { /* 지도가 아직 작다 */ }
    };
    fit();
    const t = setTimeout(fit, 600); // 지도 편집기가 처음 뜨면서 스스로 잡는 화면 뒤에 한 번 더
    return () => clearTimeout(t);
  }, [map, n, !!a, geoV, secN, full]); // eslint-disable-line react-hooks/exhaustive-deps
  // 표에서 접근로를 고르면 그 띠에 맞춘다
  const flyN = av?.fly;
  useEffect(() => {
    if (!map || !flyN || !av?.sel) return;
    const s = (av.geoT?.avenues || []).find((x) => x.g === av.sel), r = av.rowsT.find((x) => x.g === av.sel);
    if (!s) return;
    const pts = [...(s.band || s.line), ...(r?.k || []).map((k) => k.ll).filter(Boolean)];
    try { map.fitBounds(boundsOf(pts), { padding: { top: 64, left: 56, right: 56, bottom: 64 }, duration: 400, maxZoom: 15 }); } catch { /* 지도가 먼저 걷혔다 */ }
  }, [flyN]); // eslint-disable-line react-hooks/exhaustive-deps
  // 표식
  const selRef = useRef(null); selRef.current = av?.select;
  useEffect(() => {
    if (!map || !a) return undefined;
    const list = [];
    try {
      for (const it of marks(a)) {
        const el = markEl(it);
        if (it.click) el.chip.addEventListener('click', (e) => { e.stopPropagation(); selRef.current?.(it.g, false); });
        if (it.on) el.root.style.zIndex = '3';
        list.push({ it, ...el, m: new maplibregl.Marker({ element: el.root, anchor: 'center' }).setLngLat(it.ll).addTo(map) });
      }
    } catch { /* 지도가 먼저 걷혔다 */ }
    const lay = () => spread(map, list);
    lay();
    try { map.on('move', lay); } catch { /* 지도가 먼저 걷혔다 */ }
    return () => { try { map.off('move', lay); } catch { /* 이미 없다 */ } for (const x of list) try { x.m.remove(); } catch { /* 이미 없다 */ } };
  }, [map, n, !!a, av?.geo, av?.kind, av?.rows, av?.sel]); // eslint-disable-line react-hooks/exhaustive-deps
}

// 범례 — 지도 아래 한 줄 띠 (지도를 가리지 않는다). dark = 큰 지도 위 어두운 조각
export function AvenueLegend({ a, dark = false }) {
  const av = a?.av;
  if (!av) return null;
  const has = (k) => av.rowsT.some((r) => r.cls === k), blue = av.geoT?.side === 'blue', col = blue ? AV_COL.blue : AV_COL.red, colD = blue ? AV_COL.blueD : AV_COL.redD;
  return (
    <div className={'av-legend' + (dark ? ' dark' : '')} aria-label="접근로 지도 범례">
      {has('main') && <span><span className="av-sw" style={{ background: `color-mix(in srgb, ${col} 45%, transparent)`, border: `2.5px solid ${colD}` }} />주 접근로</span>}
      {has('sub') && <span><span className="av-sw" style={{ background: `color-mix(in srgb, ${col} 24%, transparent)`, border: `1.5px solid ${colD}` }} />보조</span>}
      {has('inf') && <span><span className="av-sw" style={{ height: 0, borderTop: `2.5px dashed ${colD}`, borderRadius: 0 }} />침투</span>}
      {(av.geoT?.legend || []).map((g) => <span key={g.label}><span className="av-sw" style={{ background: g.color, opacity: 0.45 }} />{g.label}</span>)}
      {av.rowsT.some((r) => (r.b || []).length) && <span><b style={{ color: AV_COL.bn }}>◆</b>애로</span>}
      {av.rowsT.some((r) => (r.k || []).length) && <span><b style={{ color: AV_COL.kt }}>▲</b>통제 지형</span>}
    </div>
  );
}

// ── 오른쪽 패널 ────────────────────────────────────────────────────────────────────────────────
const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const Spin = ({ size = 22, label = '접근로 분석 중' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label} style={{ flex: 'none' }}><circle cx="12" cy="12" r="9" fill="none" stroke="#E5E8EB" strokeWidth="3" /><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#3182F6" strokeWidth="3" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" /></path></svg>
);
const filled = (x) => !!String(x || '').trim();
const meters = (m) => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} km` : `${Math.round(m)} m`);
// 자동 높이 글칸 (테두리 없이 — 들어가면 그 칸만 파란 안쪽 테). 글이 길면 행이 자란다 (말줄임 없음)
function Cell({ value, onChange, label, ph }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [value]);
  return <textarea ref={ref} className="av-cell" rows={1} value={value || ''} placeholder={ph} aria-label={label} onChange={(e) => onChange(e.target.value)} />;
}
// 숫자 한 칸 (기준 폭 · 경사 기준): 치는 동안은 그대로 두고, 칸을 떠나거나 Enter 에서 반영한다 (값마다 다시 계산하지 않게)
function NumInput({ value, onCommit, label, min = 5, max = 30000 }) {
  const [t, setT] = useState(String(value));
  useEffect(() => { setT(String(value)); }, [value]);
  const commit = () => { const n = Math.round(Number(t)); if (Number.isFinite(n) && n >= min && n <= max && n !== value) onCommit(n); else setT(String(value)); };
  return <input className="av-w" inputMode="numeric" value={t} aria-label={label} onChange={(e) => setT(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}
const Num = ({ r, blue }) => <span className={'av-num ' + r.cls} style={{ '--c': blue ? AV_COL.blue : AV_COL.red }}>{avLabel(r)}</span>;
const BASIS = { ord: '명령서', ter: '지형 기준' };

// 부대 유형 나눔 단추 (패널 맨 위 · 큰 지도 위) — 지도 밑그림 · 접근로 · 표 · 기준 폭이 함께 바뀐다. 유형마다 접근로 수를 옅게 붙인다
export function AvenueTypes({ av, dark = false }) {
  if (!av) return null;
  return (
    <div role="tablist" aria-label="부대 유형" className={'av-seg' + (dark ? ' dark' : '')}>
      {AV_TYPES.map(([k, n]) => { const c = av.rows.filter((r) => typeOf(r.t) === k).length; return <button key={k} type="button" role="tab" aria-selected={av.kind === k} onClick={() => av.setKind(k)}>{n}{c > 0 && <i>{c}</i>}</button>; })}
    </div>
  );
}

export function AvenueTab({ v = {}, set, editable, av }) {
  const rows = av.rowsT, sel = rows.find((r) => r.g === av.sel) || null, blue = av.geoT?.side === 'blue', kind = av.kind, W = av.widths[kind];
  const hasGeo = (r) => (av.geoT?.avenues || []).some((s) => s.g === r.g);
  const quote = String(av.hq || '').split('\n').filter(Boolean);
  // 학생 문제지: 첫 화면 · 유형을 바꾼 뒤에는 그 유형의 첫 접근로 (주) 가 골라져 있다
  useEffect(() => { if (!editable && !av.sel && rows.length) av.select(rows[0].g, false); }, [editable, rows.length, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const fact = (k, name, ph) => {
    if (!sel || (!editable && !filled(sel.facts?.[k]))) return null;
    return <><b>{name}</b><div>{editable ? <Cell value={sel.facts?.[k]} label={`${avLabel(sel)} ${name}`} ph={ph} onChange={(x) => av.patch(sel.g, k, x)} /> : <span className="av-ro">{sel.facts[k]}</span>}</div></>;
  };
  const text = (k, name, ph, wait) => {
    if (!sel || (!editable && !filled(sel[k]))) return null;
    return <><b>{name}{wait && <Spin size={14} label="자동 입력 중" />}</b><div>{editable ? <Cell value={sel[k]} label={`${avLabel(sel)} ${name}`} ph={ph} onChange={(x) => av.patch(sel.g, k, x)} /> : <span className="av-ro">{sel[k]}</span>}</div></>;
  };
  const anyAuto = rows.some((r) => r.src === 'auto');
  return (
    <Shell title="접근로" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}
      tools={editable && <>
        {av.busy && <Spin />}
        {av.refresh && <button type="button" className="av-refresh" aria-label="접근로 다시 분석" title="다시 분석" disabled={av.busy} onClick={av.refresh}><svg {...ICON}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg></button>}
      </>}>
      <div className="av-wrap">
        <AvenueTypes av={av} />
        {quote.length > 0 && (
          <figure className="av-hq" aria-label="상급부대 판단 (명령서 원문)">
            <figcaption>상급부대 판단 · 명령서 원문</figcaption>
            {quote.map((q, i) => <blockquote key={i}>{q}</blockquote>)}
          </figure>
        )}
        {av.note && <span className="av-note">{av.note}</span>}
        {editable && anyAuto && av.miss.length > 0 && <span className="av-note">명령서 축선 {av.miss.map((n) => `「${n}」`).join(' · ')} 은 명령서에 좌표가 없어 접근로와 맞추지 못했습니다. 구분은 직접 고릅니다.</span>}
        {!rows.length ? (av.busy ? <div className="av-skel" aria-hidden="true"><i /><i /><i /></div> : !editable ? <span className="av-note">{TYPE_NAME[kind]} 접근로 자료 없음</span> : null) : (
          <div role="table" aria-label={`${TYPE_NAME[kind]} 접근로 비교`} className={'av-tb' + (editable ? '' : ' ro')} data-noclear="">
            <div role="row" className="av-r hd">
              <span role="columnheader" className="c-num">번호</span><span role="columnheader" className="c-cls">구분</span>
              <span role="columnheader" className="c-w">대표 폭</span><span role="columnheader" className="c-min">최소 폭</span><span role="columnheader" className="c-km">길이</span><span role="columnheader" className="c-mc">기동로</span><span role="columnheader" className="c-b">애로</span>
              <span role="columnheader" className="c-ech">수용 제대</span>
              {editable && <span role="columnheader" className="c-del" aria-label="지우기" />}
            </div>
            {rows.map((r) => {
              const on = av.sel === r.g, pick = () => { av.select(r.g, true); }, lb = avLabel(r);
              return (
                <div role="row" key={r.g} className={'av-r' + (on ? ' on' : '')} onClick={() => { if (!on) pick(); }}>
                  <span role="cell" className="c-num"><button type="button" className="av-numbtn" aria-label={`${lb} ${CLS_NAME[r.cls]} 접근로 지도에서 보기`} aria-pressed={on} onClick={(e) => { e.stopPropagation(); pick(); }}><Num r={r} blue={blue} /></button></span>
                  <span role="cell" className="c-cls">{editable
                    ? <select className="av-sel" value={r.cls} aria-label={`${lb} 구분`} onClick={(e) => e.stopPropagation()} onChange={(e) => av.patch(r.g, 'cls', e.target.value)}>{AV_CLS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                    : <span className="av-txt">{CLS_NAME[r.cls]}</span>}
                    {BASIS[r.basis] && <small className={'av-basis ' + r.basis}>{BASIS[r.basis]}</small>}</span>
                  {r.repW > 0
                    ? <><span role="cell" className="c-w"><b className="av-txt">{meters(r.repW)}</b></span><span role="cell" className="c-min"><span className="av-txt">{r.minW > 0 ? meters(r.minW) : '—'}</span></span></>
                    : <span role="cell" className="c-w wide"><span className="av-txt mute">{r.name || '—'}</span></span>}
                  <span role="cell" className="c-km"><span className="av-txt">{r.km > 0 ? `${r.km.toFixed(1)} km` : '—'}</span></span>
                  <span role="cell" className="c-mc"><span className="av-txt">{r.corridors > 0 ? r.corridors : '—'}</span></span>
                  <span role="cell" className="c-b"><span className="av-txt">{(r.b || []).length ? r.b.map((b) => b.n).join(' · ') : '—'}</span></span>
                  <span role="cell" className="c-ech">{editable
                    ? <select className="av-sel" value={r.ech || ''} aria-label={`${lb} 수용 제대`} onClick={(e) => e.stopPropagation()} onChange={(e) => av.patch(r.g, 'ech', e.target.value)}><option value="">—</option>{AV_ECH.map((n) => <option key={n} value={n}>{n}</option>)}</select>
                    : <span className="av-txt">{r.ech || '—'}</span>}</span>
                  {editable && <span role="cell" className="c-del"><button type="button" className="av-ico" aria-label={`${lb} 지우기`} title="지우기" onClick={(e) => { e.stopPropagation(); av.remove(r.g); }}><svg {...ICON}><path d="M6 6l12 12M18 6L6 18" /></svg></button></span>}
                </div>
              );
            })}
          </div>
        )}
        {editable && <div className="av-under">
          <button type="button" className="av-add" onClick={av.add}>+ 접근로 추가</button>
          {anyAuto && <span className="av-cap">폭 · 길이 · 애로는 지형 자료에서 잰 값 · 구분과 수용 제대는 고칠 수 있습니다</span>}
        </div>}
        {sel && (
          <section className="av-det" aria-label={`${avLabel(sel)} 상세`}>
            <header>
              <Num r={sel} blue={blue} /><b>{TYPE_NAME[kind]} · {CLS_NAME[sel.cls]} 접근로</b>
              {sel.basis === 'ord' && <span className="av-kv">명령서 축선{sel.axis ? ` 「${sel.axis}」` : ''}</span>}
              {sel.basis === 'ter' && <span className="av-kv">지형 기준 (명령서 축선과 맞지 않음)</span>}
              {sel.repW > 0 && <span className="av-kv">대표 폭 <b>{meters(sel.repW)}</b> · 최소 폭 <b>{meters(sel.minW)}</b> · 기동로 <b>{sel.corridors}</b>개{sel.ech ? <> · 수용 {sel.ech}</> : null}</span>}
              {!hasGeo(sel) && av.geoT && sel.src === 'auto' && <span className="av-kv">지도 도형 없음</span>}
            </header>
            <div className="av-grid">
              {(editable || filled(sel.name)) && <><b>이름</b><div>{editable ? <Cell value={sel.name} label={`${avLabel(sel)} 이름`} ph="예: 후군동길 축선" onChange={(x) => av.patch(sel.g, 'name', x)} /> : <span className="av-ro">{sel.name}</span>}</div></>}
              {(editable || filled(sel.from) || filled(sel.to)) && <><b>구간</b><div className="av-ft">{editable
                ? <><Cell value={sel.from} label={`${avLabel(sel)} 출발`} ph="출발 (적 부대)" onChange={(x) => av.patch(sel.g, 'from', x)} /><span aria-hidden="true">→</span><Cell value={sel.to} label={`${avLabel(sel)} 도착`} ph="도착 (목표)" onChange={(x) => av.patch(sel.g, 'to', x)} />{sel.km > 0 && <span className="av-km">{sel.km.toFixed(1)} km</span>}</>
                : <span className="av-ro">{[sel.from, sel.to].filter(filled).join(' → ')}{sel.km > 0 ? ` · ${sel.km.toFixed(1)} km` : ''}</span>}</div></>}
              {fact('o', '관측 · 사계', '관측 · 사각 구간')}
              {fact('c', '은폐 · 엄폐', '은폐 · 노출 구간')}
              {fact('ob', '장애물', '하천 · 통과 장애물')}
              {(sel.b || []).length > 0 && <><b>애로</b><div><ul className="av-list">{sel.b.map((b) => <li key={b.n}><span className="av-tag" style={{ background: AV_COL.bn }}>◆{b.n}</span>폭 {meters(b.w)}<span className="av-mgrs">{b.mgrs}</span></li>)}</ul></div></>}
              {(sel.k || []).length > 0 && <><b>통제 지형</b><div><ul className="av-list">{sel.k.map((k) => <li key={k.n}><span className="av-tag" style={{ background: AV_COL.kt }}>▲{k.n}</span>{k.name}</li>)}</ul></div></>}
              {text('enemyUse', '적 이용', '적이 이 접근로를 쓰는 방법', av.drafting && !filled(sel.enemyUse))}
              {text('blueCounter', '아군 대응', '아군의 대응', false)}
            </div>
          </section>
        )}
        {(editable || anyAuto) && (
          <div className="av-set" role="group" aria-label={`${TYPE_NAME[kind]} 기준`}>
            <div className="av-widths">
              <b>기준 폭{editable ? <small> ({AV_W_NOTE[kind]})</small> : null}</b>
              {AV_W_KEYS.map(([k, n]) => (
                <label key={k}>{n}{editable ? <><NumInput value={W[k]} label={`${TYPE_NAME[kind]} ${n} 기준 폭 (m)`} onCommit={(x) => av.setWidths(kind, { ...W, [k]: x })} /><span>m</span></> : <span className="av-wv">{meters(W[k])}</span>}</label>
              ))}
              {editable && widthsKey({ [kind]: W }) !== widthsKey({ [kind]: widthsOne(AV_WIDTHS[kind], kind) }) && <button type="button" className="av-reset" onClick={() => av.setWidths(kind, AV_WIDTHS[kind])}>기본값</button>}
            </div>
            {kind === 'foot' && (
              <div className="av-widths">
                <b>도보 경사 기준{editable ? <small> (임시 기준 · 수정 가능)</small> : null}</b>
                <label>양호{editable ? <><NumInput value={av.slope.go} min={5} max={150} label="도보 양호 경사 상한 (%)" onCommit={(x) => av.setSlope({ ...av.slope, go: Math.min(x, av.slope.no - 5) })} /><span>% 미만</span></> : <span className="av-wv">{av.slope.go} % 미만</span>}</label>
                <label>통행불가{editable ? <><NumInput value={av.slope.no} min={10} max={200} label="도보 통행불가 경사 하한 (%)" onCommit={(x) => av.setSlope({ ...av.slope, no: Math.max(x, av.slope.go + 5) })} /><span>% 초과</span></> : <span className="av-wv">{av.slope.no} % 초과</span>}</label>
                {editable && (av.slope.go !== AV_SLOPE.go || av.slope.no !== AV_SLOPE.no) && <button type="button" className="av-reset" onClick={() => av.setSlope(AV_SLOPE)}>기본값</button>}
              </div>
            )}
          </div>
        )}
      </div>
    </Shell>
  );
}
