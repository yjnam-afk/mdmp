// 문제지 「지형분석 › 접근로」 — 지형분석의 마지막 하위 탭 (사용자 2026-12-03 「접근로를 왜 탭으로 뺐지..? 지형분석 안에 있어야지」).
//   접근로는 aetem 이 만드는 방식 · 기준 그대로 (사용자 2026-12-03 「접근로도 aetem과 기준이 다르고」 「기준값은 aetem에서 잡아놓은거 기준으로 가줘. 만약 aetem에서 교범교리 기준으로 갔다고 하면. 그대로 따라줘」)
//   — 계산은 서버가 aetem 을 불러서 (server map/avenues.js). 여기서는 길을 만들지 않는다.
//   이동 수단마다 따로 (사용자 2026-12-03 「접근로는 보병 기계병 등등등 따로 해야지」 「그래서 접근로는 걸어가냐 차타고 가냐.. 여러 개의 기준마다 따로 보여줘야 하는거고」
//   「차를 타고 가다가 중간에 내려서 걸어갈 수도 있고」): 나눔 단추 「기계화 | 차량 | 보병 | 침투로 | 트럭 + 도보」 가 지도 · 표 · 기준을 함께 바꾼다.
//   목표는 상급부대 수준의 적 목표이고, 지도와 표는 우리 작전지역을 지나는 구간을 따로 보인다 (사용자 2026-12-03 「우리 대대의 본부가 아니라 만약 여단이면 여단 본부가 목표고
//   우리 작전지역내 지나가는 길을 표시하는거잖아?」): 굵은 선 = 작전지역 안 구간 · 가는 선 = 그 밖 · 경계를 넘는 곳마다 고리 · 표의 「작전지역 안」 열.
//   자료 = brief.ipb.terrain.av (지형분석과 함께 「문제지에 넣기」 하나) · 지도 도형은 서버 파일 (GET /api/tasks/:id/avenues/geo).
//   분석은 단추 없이 자동 (사용자 2026-12-03 「무조건 자동 입력인데 왜 버튼을 만들어」): 지형분석 탭을 열면 지형 분석 뒤에 유형을 하나씩 (보병 · 침투는 수십 초 — 도는 동안 그 유형 칸에 고리 · 표 자리에 뼈대 · 글자 로딩 없음).
//   교관은 모든 칸을 고친다 (구분 · 이름 · 출발 · 목표 · 평가 등급 · 사실 · 적 이용 · 아군 대응 · 분석 결과 글) · 접근로를 지우고 지도에서 출발 · 도착을 찍어 넣고 · 목표와 하차 지점을 옮긴다 — 고친 것은 다시 분석해도 남는다 (shared/avenueRows.js mergeRows).
//   학생 문제지는 같은 화면을 읽기 전용으로 (입력 없음 · 빈 열 · 빈 표 · 자료 없는 유형은 숨긴다 · 내부 시스템 이름 「aetem」 은 쓰지 않는다).
//   배치 (검수 2026-12-03 「디자인 검수 — 폰트 · 줄간격 · 색 · 정렬」): 다른 하위 탭과 같은 좌우 나눔 — 왼쪽 지도는 그대로 있고 오른쪽에서 유형 · 목표 · 접근로 표 · 평가 표를 세로로 넘긴다 (지도와 표가 늘 한 화면).
//   접근로 표 = 한 행 두 줄 (이름 · 수치 / 근거 · 출발 → 목표 · 시간) · 평가 표 = 접근로 하나가 등급 조각 한 줄 (aetem 평가표처럼 한눈에 견준다) + 적 이용 · 아군 대응 한 줄. 고른 행 아래에 상세 (진입 · 이탈 · 하차 · 2 km 안 고지 · 평가 사실 글).
// 여기: useAvenue (문제지가 쥐는 상태) · useAvenueMap (지도에 그리기 — TacMap) · AvenueLegend · AvenueTypes · AvenueTypeSelect (큰 지도) · AvenuePanel (하위 탭의 몸)
import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { api } from '../../data/api.js';
import { TA_COL, MAP_SELECT, markEl, spread, Spin } from './TerrainAnalysis.jsx';
import { AV_TYPES, AV_NAME, AV_ROUTE, AV_CRIT, AV_GRADE_NOTE, AV_CLS, AV_CLS_NAME, AV_BASIS, AV_BASIS_STUDENT, AV_GRADES, AV_GRADE_NAME, AV_EVAL, noAetem, typeOf, clipToRing, autoGrades, gradeOf, mergeRows, fillCells, needDraft, patchRow, renumber, routeRows, avenueFp, hoursText, kmText, nearHills } from '../../../../shared/avenueRows.js';
import { fixHill, relinkRoutes } from '../../../../shared/terrainRows.js';
import './avenue.css';

const TYPES = AV_TYPES.map(([k]) => k);
const filled = (x) => !!String(x || '').trim();
// 접근로 색: 적 접근로 = 적색 · 아군 접근로 (공격 과제) = 청색 — 지도 선 · 번호 조각 · 범례 · 다른 하위 탭의 A 표식이 같은 색 (TerrainAnalysis TA_COL)
export const avColor = (atk) => (atk ? TA_COL.cv : TA_COL.route);
const WHY = {
  off: '자동 지형분석 서버가 연결되어 있지 않아 접근로를 받지 못했습니다. 지도에서 출발 · 도착을 찍어 직접 넣습니다.',
  down: '자동 지형분석 서버에 연결하지 못했습니다. 새로고침으로 다시 받거나 직접 넣습니다.',
  timeout: '자동 지형분석 서버의 응답이 늦어 접근로를 받지 못했습니다. 새로고침으로 다시 받습니다.',
  error: '접근로를 받지 못했습니다. 새로고침으로 다시 받거나 직접 넣습니다.',
  nodata: '이 지역은 지형 자료가 없어 접근로를 계산하지 못했습니다. 지도에서 출발 · 도착을 찍어 직접 넣습니다.',
  noring: '작전지역이 정해지면 접근로가 자동으로 채워집니다.',
  noenemy: '지도에 놓인 적 부대가 없어 접근로를 만들지 못했습니다. 적 상황 탭에서 적 부대를 놓거나 직접 넣습니다.',
  noobj: '명령서에서 적의 목표 (최근임무계선 · 상급부대 지휘소) 를 찾지 못했습니다. 지도에서 목표를 찍으면 접근로가 채워집니다.',
  noroute: '출발 부대에서 목표까지 이 이동 수단으로 가는 길을 받지 못했습니다. 직접 넣을 수 있습니다.',
  nozone: '경계지역을 거쳐 주방어지역으로 들어오는 도보 접근로가 없어 하차 지점을 정하지 못했습니다. 지도에서 출발 · 도착을 찍어 직접 넣습니다.',
  atk: '공격 과제는 접근로를 자동으로 만들지 않습니다. 지도에서 출발 · 목표를 찍어 넣습니다.',
  nomap: '명령서의 투명도가 없어 지도에서 찍을 수 없습니다. 「+ 접근로 추가」 로 빈 행을 넣어 직접 씁니다.',
  stale: '작전지역 · 적 부대 · 목표가 바뀌어 이 이동 수단의 접근로를 다시 받아야 합니다. 새로고침으로 다시 받습니다.'
};
const TRANSIENT = ['off', 'down', 'timeout', 'error'];
const tried = new Set();   // 과제 · 지문 · 유형마다 한 번만 저절로 돌린다 (실패해도 되풀이하지 않는다 — 새로고침으로 다시)
const drafted = new Set(); // 과제 · 분석 · 유형마다 AI 를 한 번만
const shapesOf = (bundle) => (bundle?.drawing?.shapes || []).filter((s) => s && Array.isArray(s.points));
// 문제지의 도형에서: 우리 작전지역 (지경선을 따라간 책임지역 — 없으면 작전지역 고리) · 구역 고리들 · 상급부대 지경선 (연대 · 여단 이상 — 제대 부호 17 이상)
export function avenueArea(bundle) {
  const all = shapesOf(bundle), ps = all.filter((s) => s.type === 'polygon' && /^ipb_/.test(String(s.layer || '')) && s.points.length >= 3);
  const sector = ps.find((s) => s.id === 'auto-z-sector') || ps.find((s) => s.id === 'auto-z-ao') || ps.find((s) => /^auto-fig-ao/.test(s.id) && !/aoi/.test(s.id));
  return { sector: sector?.points || null, zones: ps.filter((s) => /^auto-z-(mba|rear|deep|security)-\d+$/.test(s.id)).map((s) => s.points),
    higher: all.filter((s) => s.type === 'boundary' && Number(s.echelon) >= 17 && s.points.length >= 2).map((s) => s.points) };
}
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

// 문제지가 쥔다. v = brief.ipb.terrain (접근로는 v.av) · ta = useTerrain (저장 · 지형 분석 상태) · bundle = 문제지 도형 · units = brief.enemyUnits · type = 과제 유형 · active = 지형분석 탭이 열렸다 · hasMap = 찍을 지도가 있다
export function useAvenue({ taskId, v, ta, bundle, units, type, editable, active, hasMap = true }) {
  const av = v?.av && !Array.isArray(v.av) ? v.av : {};
  const [kind, setKindState] = useState('trk');
  const [sel, setSel] = useState(null);     // 고른 접근로 (행의 g)
  const [fly, setFly] = useState(0);        // 표에서 골랐을 때만 지도가 그 접근로에 맞춘다
  const [busy, setBusy] = useState({});     // 분석 중인 유형 { trk: true … }
  const [tmp, setTmp] = useState({});       // 잠깐의 실패 (서버 꺼짐 · 시간 초과 — 저장하지 않는다) { 유형: 까닭 }
  const [geo, setGeo] = useState(null);     // 지도 도형 { obj, types: { 유형: { starts, sum, obLine, routes: { g: … } } } }
  const [pick, setPick] = useState(null);   // 지도에 자리 찍기 (TacMap pick)
  const [drafting, setDrafting] = useState(false);
  const [adding, setAdding] = useState(false);
  const area = avenueArea(bundle), atk = type !== 'def';
  const handLL = av.obj?.by === 'hand' && Array.isArray(av.obj.ll) ? av.obj.ll : null;
  const fp = area.sector ? avenueFp({ rings: [area.sector, ...area.zones], units, type, obj: handLL }) : '';
  const live = useRef({}); live.current = { fp, handLL, active, editable, kind, geo };
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const curAv = () => { const a = ta.cur().av; return a && !Array.isArray(a) ? a : {}; };
  const putAv = (fn) => { const c = ta.cur(); ta.put({ ...c, av: fn(c.av && !Array.isArray(c.av) ? c.av : {}) }); };
  const mergeGeo = (t, g, obj) => setGeo((o) => ({ v: Date.now(), obj: obj === undefined ? o?.obj || null : obj, types: { ...(o?.types || {}), ...(g ? { [t]: { ...(o?.types?.[t] || {}), ...g, routes: { ...(o?.types?.[t]?.routes || {}), ...(g.routes || {}) } } } : {}) } }));
  // 접근로에서 2 km 안의 고지 — 지금 중요지형지물 표와 지금 도형으로 그릴 때마다 계산한다 (행에 저장해 두면 표의 행을 지우거나 넣을 때 번호 · 이름이 어긋났다 — 검수 2026-12-03)
  const kOf = (r, g = live.current.geo) => nearHills((ta.cur().kt || []).map((x) => ({ ...x, name: fixHill(x.name) })), g?.types?.[typeOf(r.t)]?.routes?.[r.g]?.pts);

  // only = 그 행들만 (손으로 넣은 접근로 · 하차 지점을 옮긴 접근로 — 유형 전체를 이미 채웠어도 그 행은 한 번 쓴다)
  const draft = async (t, only = null) => {
    const a = curAv(), stamp = a.an?.v || 0, id = `${taskId}:${stamp}:${t}:${only ? only.join() : ''}`;
    const need = needDraft((a.rows || []).filter((r) => typeOf(r.t) === t && (!only || only.includes(r.g))));
    if (!need.length || (!only && a.an?.types?.[t]?.ai === stamp) || drafted.has(id)) return;
    drafted.add(id); setDrafting(true);
    try {
      const r = await api.post(`/tasks/${taskId}/avenues/draft`, { rows: need.map((x) => ({ g: x.g, t: x.t, id: x.id, name: x.name, cls: x.cls, basis: x.basis, axis: x.axis, from: x.from, to: x.to, km: x.km, h: x.h, inKm: x.inKm, inH: x.inH, roadW: x.roadW, road: x.road, dis: x.dis, vKm: x.vKm, fKm: x.fKm, k: kOf(x), facts: x.facts })) });
      if (alive.current && r.ok) putAv((c) => ({ ...c, rows: fillCells(c.rows || [], r.cells || {}), an: c.an && !only ? { ...c.an, types: { ...(c.an.types || {}), [t]: { ...(c.an.types?.[t] || {}), ai: stamp } } } : c.an }));
    } catch { /* 사내 AI 가 꺼져 있다 — 칸은 비워 둔다 (교관이 쓴다) */ } finally { if (alive.current) setDrafting(false); }
  };
  const runType = async (t, force) => {
    const { fp: k, handLL: hand } = live.current;
    if (!k) return;
    setBusy((b) => ({ ...b, [t]: true })); setTmp((m) => ({ ...m, [t]: '' }));
    try {
      const c = ta.cur();
      // 관측소 후보는 화면의 지금 값으로 넘긴다 (방금 분석한 것이 아직 저장되기 전일 수 있다)
      const r = await api.post(`/tasks/${taskId}/avenues/analyze`, { type: t, ...(force ? { force: true } : {}), obj: hand || null, ops: (c.an?.ops || []).map((o) => o.ll).filter(Boolean) });
      if (!alive.current || live.current.fp !== k) return;
      if (r.geo) mergeGeo(t, { ...r.geo, sum: r.sum || null, obLine: r.obLine || '' }, r.objGeo || null);
      if (!r.ok && TRANSIENT.includes(r.why)) { setTmp((m) => ({ ...m, [t]: r.why })); return; }
      const at = new Date().toISOString();
      // 종합 · 장애물 표의 요약 문장은 여기서 넣지 않는다 — 기준 유형의 것만 아래 「다시 맞추기」 가 넣는다 (전에는 유형마다 덮어써 마지막 유형 (트럭 + 도보) 의 값이 남았다 — 검수 2026-12-03)
      putAv((a) => ({ ...a, hq: r.hq || a.hq || '', obj: a.obj?.by === 'hand' ? a.obj : r.obj || undefined, rows: mergeRows(a.rows || [], a.gone || [], r.ok ? r.rows || [] : [], t, !a.an?.types?.[t]?.fp || a.an.types[t].fp === k),
        narr: (a.ned || []).includes(t) ? a.narr : { ...(a.narr || {}), [t]: r.ok ? r.narr || '' : '' },
        an: { fp: k, v: r.v || Date.now(), at, types: { ...(a.an?.types || {}), [t]: { ok: r.ok ? 1 : 0, why: r.ok ? '' : r.why || 'error', fp: k, note: r.note || '' } } } }));
      if (r.ok) draft(t);
    } catch { if (alive.current) setTmp((m) => ({ ...m, [t]: 'down' })); } finally { if (alive.current) setBusy((b) => ({ ...b, [t]: false })); }
  };
  // 차례로 하나씩 (aetem 을 한꺼번에 여러 번 부르지 않는다)
  const pumping = useRef(false), again = useRef(false);
  const pump = async (force = false) => {
    if (pumping.current) { again.current = true; return; }
    pumping.current = true;
    try {
      do {
        again.current = false;
        // 유형끼리 함께 (aetem 이 경로 하나에 4~13초 — 차례로 하면 1분 가까이 걸렸다 · 사용자 2026-12-04 「지형분석 왜이리 느려?」). 트럭 + 도보만 보병 (도보) 뒤에 —
        //   하차 지점을 보병 유형에서 받은 도보 접근로로 정한다 (server avenues.js hybridFrom)
        const one = async (t) => {
          const L = live.current;
          if (!alive.current || !L.active || !L.editable || !L.fp) return;
          const key = `${taskId}:${L.fp}:${t}`;
          if (!force && (curAv().an?.types?.[t]?.fp === L.fp || tried.has(key))) return;
          tried.add(key);
          await runType(t, force);
        };
        await Promise.all(TYPES.filter((t) => t !== 'hyb').map(one));
        if (TYPES.includes('hyb')) await one('hyb');
        force = false;
      } while (again.current && alive.current);
    } finally { pumping.current = false; setTimeout(() => ta.kick?.(), 0); } // 다 받았다 — 종합 표의 AI 칸을 깨운다 (useTerrain holdS)
  };
  // 지형 분석이 끝난 뒤에 (관측소 후보를 넘긴다 — 지금 작전지역 · 지금 행 모양의 분석이 있어야 한다. 옛 형식 분석이 저장된 과제에서 지형 분석과 동시에 나가지 않게 — 검수 2026-12-03) · 지문 (작전지역 · 구역 · 적 부대 · 목표) 이 바뀌면 다시
  const terrainDone = !ta.busy && (ta.fresh || !!ta.note);
  const pendingT = fp && editable ? TYPES.filter((t) => av.an?.types?.[t]?.fp !== fp && !tried.has(`${taskId}:${fp}:${t}`)) : [];
  useEffect(() => {
    if (!active || !editable || !taskId || !fp || !terrainDone || !pendingT.length) return;
    pump();
  }, [active, editable, taskId, fp, terrainDone, pendingT.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // 지도 도형 (서버 파일) — 분석 시각이 바뀌면 다시 (학생 문제지도 같은 도형)
  const ver = av.an?.v || 0;
  useEffect(() => {
    if (!active || !taskId || !ver) return undefined;
    let on = true;
    api.get(`/tasks/${taskId}/avenues/geo?v=${ver}`).then((g) => { if (on) setGeo((o) => ({ v: g.v, obj: g.obj || o?.obj || null, types: Object.fromEntries(TYPES.map((t) => [t, { ...(o?.types?.[t] || {}), ...(g.types?.[t] || {}), routes: { ...(o?.types?.[t]?.routes || {}), ...(g.types?.[t]?.routes || {}) } }])) })); }).catch(() => { /* 도형 파일이 없다 — 표만 */ });
    return () => { on = false; };
  }, [active, taskId, ver]);
  // 지문이 지금 것이 아닌 유형의 자동 행은 보이지 않는다 (작전지역 · 적 부대 · 목표가 바뀐 뒤 — 옛 작전지역의 「작전지역 안 7.3 km」 가 새 작전지역 위에 남지 않게 · 지형 표와 같은 규칙 · 검수 2026-12-03).
  //   교관이 손으로 넣은 행은 그대로. 학생 · 배포된 과제 (고칠 수 없다) 에서는 저장된 것 그대로
  const staleT = (t) => !!editable && !!fp && !!av.an?.types?.[t] && av.an.types[t].fp !== fp;
  const rows = (av.rows || []).filter((r) => !(r.src === 'auto' && staleT(typeOf(r.t))));
  // 다른 하위 탭의 표를 새 접근로에 맞춘다 (관측·사계 · 은폐·엄폐 · 장애물의 접근로 행 · 관측소 후보의 「A1에서 0.8 km」 · 애로지역의 「A1 위」 · 중요지형지물의 인접 접근로 · 종합 · 장애물의 요약 문장):
  //   기준 = 우리 작전지역을 지나는 접근로가 있는 첫 유형 (기계화부터 — shared routeRows). 기준 유형을 받으면 바로 (다른 유형을 기다리지 않는다 — 전에는 다섯 유형이 다 끝나야 지형 표의 AI 칸이 시작했다 · 검수 2026-12-03) ·
  //   기준 접근로가 바뀌었을 때만 (an.rt 지문) · 교관이 고친 칸은 그대로 (shared/terrainRows.js relinkRoutes)
  const rt = routeRows(rows), rtRows = rows.filter((r) => rt.t && typeOf(r.t) === rt.t);
  const rtGeo = rt.t ? geo?.types?.[rt.t]?.routes : null, rtOk = !!rt.t && rtRows.every((r) => rtGeo?.[r.g]?.pts);
  const rtSum = rt.t ? geo?.types?.[rt.t]?.sum : null, rtLine = rt.t ? geo?.types?.[rt.t]?.obLine || '' : '';
  const rtKey = rt.t ? rt.t + ':' + hash(JSON.stringify([rtRows.map((r) => [r.g, r.id, r.name]), rt.O, rt.C, rt.Ob, rtSum, rtLine])) : '';
  // 기준이 될 수 있는 앞 유형을 아직 받는 중이면 기다린다 (기계화를 받는 중인데 다른 유형으로 먼저 맞추지 않는다)
  const lead = TYPES.slice(0, rt.t ? TYPES.indexOf(rt.t) + 1 : TYPES.length).some((t) => busy[t] || pendingT.includes(t)) && !!fp && !!editable && terrainDone;
  useEffect(() => {
    if (!active || !editable || !ta.an || ta.busy || lead || (v?.an?.rt || '') === rtKey || (rt.t && !rtOk)) return;
    const c = ta.cur();
    if (!c.an) return;
    const n = relinkRoutes(c, rtRows.map((r) => ({ n: r.id, pts: rtGeo[r.g].pts })), rt);
    const facts = Object.fromEntries(['O', 'C', 'Ob'].map((x) => [x, { ...(c.an.facts?.[x] || { rows: [] }), sum: rt.t ? rtSum?.[x] || [] : [] }]));
    // 장애물 표 위 한 줄의 「하천 도하 n회」 는 기준 유형의 접근로 것 · 「궤도 통행불가 n / n km²」 는 지형 분석 것 (접근로와 무관)
    const area = String(c.an.obLine || '').split(' · ').find((x) => /통행불가/.test(x)) || '', cross = String(rtLine).split(' · ').find((x) => /도하/.test(x)) || '';
    ta.put({ ...n, an: { ...c.an, rt: rtKey, facts, obLine: [cross, area || String(rtLine).split(' · ').find((x) => /통행불가/.test(x)) || ''].filter(Boolean).join(' · ') } });
  }, [active, editable, !!ta.an, ta.busy, lead, rtKey, rtOk, v?.an?.rt]); // eslint-disable-line react-hooks/exhaustive-deps

  const rowsT = rows.filter((r) => typeOf(r.t) === kind);
  const has = (t) => rows.some((r) => typeOf(r.t) === t);
  const state = (t) => (busy[t] ? 'busy' : tmp[t] ? 'fail' : !editable || av.an?.types?.[t]?.fp === fp ? (has(t) ? 'ok' : av.an?.types?.[t]?.why ? 'fail' : 'none') : pendingT.includes(t) && terrainDone ? 'busy' : staleT(t) ? 'fail' : has(t) ? 'ok' : 'none');
  const whyOf = (t) => tmp[t] || (av.an?.types?.[t]?.fp === fp ? av.an.types[t].why : staleT(t) && !pendingT.includes(t) ? 'stale' : '') || '';
  const setRows = (fn, more = () => ({})) => putAv((a) => ({ ...a, rows: fn(a.rows || []), ...more(a) }));
  const blank = (t) => ({ id: '', t, g: 'h' + Date.now().toString(36), src: 'hand', cls: t === 'inf' ? 'inf' : 'sub', basis: '', axis: '', name: '', from: '', to: '', km: 0, h: 0, inKm: 0, inH: 0, ent: '', ext: '', nums: {}, facts: { o: '', c: '', ob: '' }, enemyUse: '', blueCounter: '' });
  // 지도에서 두 점을 찍어 접근로 하나를 넣는다 (출발 → 도착) — 서버가 aetem 으로 그 길을 받는다 (못 받으면 두 점을 잇는 곧은 선 · 길이만). 찍을 지도가 없으면 빈 행 (교관이 직접 쓴다)
  const add = () => {
    const t = live.current.kind, cancel = () => setPick(null);
    if (!hasMap || !area.sector) { const b = blank(t); setRows((l) => renumber([...l, b])); setSel(b.g); return; }
    setPick({ label: `${AV_NAME[t]} 접근로 출발점`, onCancel: cancel, onPick: (o) => setPick({ label: `${AV_NAME[t]} 접근로 도착점`, onCancel: cancel, onPick: async (d) => {
      setPick(null); setAdding(true);
      try {
        const r = await api.post(`/tasks/${taskId}/avenues/route`, { type: t, origin: o, destination: d });
        if (!alive.current) return;
        mergeGeo(t, { routes: { [r.g]: r.geo } });
        setRows((l) => renumber([...l, { ...blank(t), g: r.g, name: `${AV_ROUTE[t]} (추가)`, ...r.row }]));
        setSel(r.g);
        if (!r.straight) draft(t, [r.g]); // 손으로 넣은 접근로도 적 이용 · 아군 대응 초안을 한 번 (받은 수치가 있을 때)
      } catch { setTmp((m) => ({ ...m, [t]: 'error' })); } finally { if (alive.current) setAdding(false); }
    } }) });
  };
  // 목표 옮기기: 지도에서 찍으면 모든 유형을 그 목표로 다시 받는다 (지문이 바뀐다) · 「명령서 목표로」 = 되돌리기
  const moveObj = () => setPick({ label: '적의 목표', onCancel: () => setPick(null), onPick: (p) => { setPick(null); putAv((a) => ({ ...a, obj: { by: 'hand', name: '교관 지정 목표', ll: [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5] } })); } });
  const resetObj = () => putAv((a) => { const { obj, ...x } = a; return x; });
  // 하차 지점 옮기기 (트럭 + 도보): 그 접근로만 다시 받는다 — 교관이 정한 길이라 손으로 넣은 행이 된다 (다시 분석해도 남는다 · 「명령서 · aetem 기준」 근거는 뗀다 · AI 칸은 새 수치로 다시)
  const moveDis = (g) => {
    const old = geo?.types?.hyb?.routes?.[g];
    if (!old?.o) return;
    setPick({ label: '하차 지점', onCancel: () => setPick(null), onPick: async (p) => {
      setPick(null); setAdding(true);
      try {
        const r = await api.post(`/tasks/${taskId}/avenues/route`, { type: 'hyb', origin: old.o, dismount: p });
        if (!alive.current) return;
        if (r.straight) { setTmp((m) => ({ ...m, hyb: 'noroute' })); return; }
        mergeGeo('hyb', { routes: { [r.g]: r.geo } });
        setRows((l) => l.map((x) => (x.g === g ? { ...x, ...r.row, to: x.to, g: r.g, src: 'hand', basis: '', axis: '', warn: '', ...Object.fromEntries(['enemyUse', 'blueCounter'].filter((f) => !(x.ed || []).includes(f)).map((f) => [f, ''])) } : x)), (a) => ({ gone: [...new Set([...(a.gone || []), g])] }));
        setSel(r.g);
        draft('hyb', [r.g]);
      } catch { setTmp((m) => ({ ...m, hyb: 'error' })); } finally { if (alive.current) setAdding(false); }
    } });
  };
  const fail = state(kind) === 'fail';
  const note = !editable ? '' : !hasMap ? WHY.nomap : !fp ? (atk ? WHY.atk : WHY.noring) : fail ? WHY[whyOf(kind)] || WHY.error : '';
  return {
    kind, setKind: (k) => { if (k !== kind) { setKindState(typeOf(k)); setSel(null); } }, state, whyText: (t) => WHY[whyOf(t)] || '',
    rows, rowsT, av, hq: av.hq || '', obj: av.obj || null, geo, geoT: geo?.types?.[kind] || null, area, atk, color: avColor(atk), sel: rowsT.some((r) => r.g === sel) ? sel : null, fly, pick, kOf: (r) => kOf(r, geo),
    working: Object.values(busy).some(Boolean) || drafting || adding, drafting, adding, busyKind: !!busy[kind] || state(kind) === 'busy',
    hold: lead, // 기준 유형을 받을 때까지 지형 표의 AI 칸을 기다리게 한다 (useTerrain hold)
    holdS: !!fp && !!editable && terrainDone && (Object.values(busy).some(Boolean) || pendingT.length > 0), // 접근로를 모두 받을 때까지 종합 표의 AI 를 기다리게 한다
    rt: { t: rt.t, rows: rtRows, geo: rtGeo },
    aiNote: av.an?.types?.[kind]?.fp === fp || !editable ? av.an?.types?.[kind]?.note || '' : '',
    narr: staleT(kind) && !(av.ned || []).includes(kind) ? '' : av.narr?.[kind] || '', setNarr: (text) => putAv((a) => ({ ...a, narr: { ...(a.narr || {}), [kind]: text }, ned: [...new Set([...(a.ned || []), kind])] })),
    select: (g, go) => { setSel(g); if (go) setFly((x) => x + 1); },
    patch: (g, f, val) => setRows((l) => { const n = l.map((r) => (r.g === g ? patchRow(r, f, val) : r)); return f === 'cls' ? renumber(n) : n; }),
    remove: (g) => { setRows((l) => renumber(l.filter((x) => x.g !== g)), (a) => ((a.rows || []).find((x) => x.g === g)?.src === 'auto' ? { gone: [...new Set([...(a.gone || []), g])] } : {})); if (sel === g) setSel(null); },
    add: editable ? add : null, moveObj: editable && hasMap && area.sector ? moveObj : null, resetObj: editable && handLL ? resetObj : null, moveDis: editable && hasMap ? moveDis : null,
    note, refresh: editable && fp ? () => { for (const t of TYPES) tried.delete(`${taskId}:${fp}:${t}`); pump(true); } : null
  };
}

// ── 지도에 그리기 ──────────────────────────────────────────────────────────────────────────────
//   aetem 접근로 지도처럼: 주 = 실선 · 보조 = 긴 점선 · 침투 = 짧은 점선 + 화살촉 · 트럭 + 도보는 트럭 구간 실선 → 하차 지점 → 도보 구간 점선.
//   우리 작전지역 안 구간은 굵고 진하게 · 밖은 가늘게 (흰 테는 그대로 — 음영 위에서도 따라가진다) · 경계를 넘는 곳마다 작은 고리. 고른 접근로만 진하게 (나머지 옅게) 하고 그 접근로의 시간 눈금 (H+n) · 2 km 안 고지 (▲K) 를 보인다.
//   우리 작전지역 = 굵은 실선 · 상급부대 지경선 = 가는 점선 · 목표 = 「목표」 조각 (선 목표면 그 선) · 적 작전예상도에 그려진 최근임무계선 = 가는 회색 점선 · 적 출발 부대 = E1 … (속 빈 조각) — 범례 띠가 모두 말한다.
const SRC = { area: 'pb-av-area', line: 'pb-av-line', pt: 'pb-av-pt' };
const LAYERS = ['pb-av-hi', 'pb-av-pl', 'pb-av-obj', 'pb-av-out-case', 'pb-av-out', 'pb-av-in-case', 'pb-av-in', 'pb-av-sec-case', 'pb-av-sec', 'pb-av-dot', 'pb-av-head'];
const fc = (features) => ({ type: 'FeatureCollection', features });
const moved = new WeakSet();
function clear(map) {
  try {
    for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id);
    for (const id of Object.values(SRC)) if (map.getSource(id)) map.removeSource(id);
  } catch { /* 지도가 먼저 걷혔다 */ }
}
const closed = (r) => [...r, r[0]];
const lineF = (coordinates, properties) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties });
const bearing = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI + 360) % 360;
// 행 (구분 · 고름) + 도형 → 그릴 것. 지운 행의 도형은 그리지 않는다. 선 모양 st: s 실선 · d 긴 점선 · i 짧은 점선
export function avFeatures(a) {
  const av = a.av, line = [], pt = [], sector = a.area.sector;
  for (const r of av.rowsT) {
    const s = av.geoT?.routes?.[r.g]; if (!s?.pts || s.pts.length < 2) continue;
    const base = { g: r.g, dim: av.sel && av.sel !== r.g ? 1 : 0, sel: av.sel === r.g ? 1 : 0, w: r.cls === 'main' ? 2 : 1 };
    // 트럭 + 도보: 트럭 구간 (실선) | 도보 구간 (점선) · 그 밖: 구분의 선 모양. 곧은 선 (aetem 이 길을 못 준 손 입력) 은 짧은 점선
    const legs = Number.isInteger(s.cut) && s.cut > 0 && s.cut < s.pts.length - 1 ? [[s.pts.slice(0, s.cut + 1), 's'], [s.pts.slice(s.cut), 'd']] : [[s.pts, s.straight ? 'i' : r.cls === 'main' ? 's' : r.cls === 'inf' ? 'i' : 'd']];
    for (const [pts, st] of legs) {
      line.push(lineF(pts, { ...base, k: 'out', st }));
      if (sector) for (const run of clipToRing(pts, sector).runs) line.push(lineF(run, { ...base, k: 'in', st }));
    }
    const n = s.pts.length; pt.push({ type: 'Feature', geometry: { type: 'Point', coordinates: s.pts[n - 1] }, properties: { ...base, k: 'head', rot: bearing(s.pts[Math.max(0, n - 4)], s.pts[n - 1]) } });
    // 경계를 넘는 모든 점에 고리 (구역을 여러 번 드나드는 접근로 — 전에는 첫 진입 · 마지막 이탈 하나씩만 찍혀 「작전지역 안 4.9 km」 가 어느 구간인지 알 수 없었다 · 검수 2026-12-03)
    for (const p of sector ? clipToRing(s.pts, sector).gates : []) pt.push({ type: 'Feature', geometry: { type: 'Point', coordinates: p }, properties: { ...base, k: 'gate' } });
    // 하차 지점: 선 위의 점 (흰 바탕 · 짙은 테 — 진입 · 이탈 고리보다 크다). 이름 조각 「하차」 는 접근로가 하나이거나 그 접근로를 골랐을 때만 (둘 다 붙이면 서로 밀려 어느 점의 것인지 알 수 없었다)
    if (s.dis) pt.push({ type: 'Feature', geometry: { type: 'Point', coordinates: s.dis }, properties: { ...base, k: 'dis' } });
    if (av.sel === r.g) for (const t of s.ticks || []) pt.push({ type: 'Feature', geometry: { type: 'Point', coordinates: t.ll }, properties: { ...base, k: 'tick' } });
  }
  const o = av.geo?.obj, areaF = [...(a.area.higher || []).map((l) => lineF(l, { k: 'hi' })), ...(sector ? [lineF(closed(sector), { k: 'sec' })] : []), ...(o?.line ? [lineF(o.line, { k: 'obj' })] : []), ...(o?.line && o?.pl ? [lineF(o.pl, { k: 'pl' })] : [])];
  return { [SRC.area]: fc(areaF), [SRC.line]: fc(line), [SRC.pt]: fc(pt) };
}
// 화살촉 그림 (지도 글꼴 · 그림 묶음 없이 — 캔버스로 그려 얹는다). 색은 접근로 색
function arrowImage(color) {
  const n = 36, cv = document.createElement('canvas'); cv.width = n; cv.height = n;
  const c = cv.getContext('2d');
  c.beginPath(); c.moveTo(n / 2, 3); c.lineTo(n - 7, n - 6); c.lineTo(n / 2, n - 13); c.lineTo(7, n - 6); c.closePath();
  c.fillStyle = color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#FFFFFF'; c.lineJoin = 'round'; c.stroke(); c.fill();
  return c.getImageData(0, 0, n, n);
}
function draw(map, a) {
  try {
    const data = avFeatures(a), col = a.av.color;
    for (const src of Object.values(SRC)) { const s = map.getSource(src); if (!s) map.addSource(src, { type: 'geojson', data: data[src] }); else s.setData(data[src]); }
    const is = (k, val) => ['==', ['get', k], val], round = { 'line-cap': 'round', 'line-join': 'round' }, add = (l) => { if (!map.getLayer(l.id)) map.addLayer(l); };
    const img = 'pb-av-arrow-' + col.replace('#', '');
    if (!map.hasImage(img)) map.addImage(img, arrowImage(col), { pixelRatio: 2 });
    const op = (on, off) => ['case', is('dim', 1), off, on];
    add({ id: 'pb-av-hi', type: 'line', source: SRC.area, filter: is('k', 'hi'), paint: { 'line-color': TA_COL.ao, 'line-width': 1.5, 'line-dasharray': [5, 2, 1, 2] } });
    add({ id: 'pb-av-pl', type: 'line', source: SRC.area, filter: is('k', 'pl'), paint: { 'line-color': TA_COL.aoDash, 'line-width': 1.5, 'line-dasharray': [2, 2] } });
    add({ id: 'pb-av-obj', type: 'line', source: SRC.area, filter: is('k', 'obj'), layout: round, paint: { 'line-color': TA_COL.ao, 'line-width': 3, 'line-dasharray': [0.4, 1.8] } });
    // 작전지역 밖 구간: 가늘게 · 안 구간: 굵고 진하게 (둘 다 흰 테) — 선 모양마다 층을 나눈다 (점선은 층의 속성이다)
    add({ id: 'pb-av-out-case', type: 'line', source: SRC.line, filter: is('k', 'out'), layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': 5.5, 'line-opacity': op(0.9, 0.3) } });
    for (const [st, dash] of [['s', null], ['d', [2.4, 1.6]], ['i', [0.9, 1.5]]]) {
      const id = 'pb-av-out' + (st === 's' ? '' : '-' + st);
      if (st !== 's' && !LAYERS.includes(id)) LAYERS.push(id);
      add({ id, type: 'line', source: SRC.line, filter: ['all', is('k', 'out'), is('st', st)], layout: dash ? { 'line-join': 'round' } : round, paint: { 'line-color': col, 'line-width': 2.5, 'line-opacity': op(0.8, 0.25), ...(dash ? { 'line-dasharray': dash } : {}) } });
    }
    add({ id: 'pb-av-in-case', type: 'line', source: SRC.line, filter: is('k', 'in'), layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': ['case', is('w', 2), 8.5, 7], 'line-opacity': op(0.95, 0.3) } });
    for (const [st, dash] of [['s', null], ['d', [1.6, 1.1]], ['i', [0.5, 1.2]]]) {
      const id = 'pb-av-in' + (st === 's' ? '' : '-' + st);
      if (st !== 's' && !LAYERS.includes(id)) LAYERS.push(id);
      add({ id, type: 'line', source: SRC.line, filter: ['all', is('k', 'in'), is('st', st)], layout: dash ? { 'line-join': 'round' } : round, paint: { 'line-color': col, 'line-width': ['case', is('w', 2), 5.5, 4], 'line-opacity': op(1, 0.3), ...(dash ? { 'line-dasharray': dash } : {}) } });
    }
    add({ id: 'pb-av-sec-case', type: 'line', source: SRC.area, filter: is('k', 'sec'), layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': 5.5, 'line-opacity': 0.85 } });
    add({ id: 'pb-av-sec', type: 'line', source: SRC.area, filter: is('k', 'sec'), layout: round, paint: { 'line-color': TA_COL.ao, 'line-width': 2.5 } });
    add({ id: 'pb-av-dot', type: 'circle', source: SRC.pt, filter: ['in', ['get', 'k'], ['literal', ['gate', 'tick', 'dis']]], paint: { 'circle-radius': ['case', is('k', 'dis'), 6.5, is('k', 'gate'), 5, 3.5], 'circle-color': ['case', is('k', 'tick'), TA_COL.ao, '#FFFFFF'], 'circle-stroke-color': ['case', is('k', 'gate'), col, is('k', 'dis'), TA_COL.ao, '#FFFFFF'], 'circle-stroke-width': ['case', is('k', 'dis'), 3, is('k', 'gate'), 2.5, 1.5], 'circle-opacity': op(1, 0.35), 'circle-stroke-opacity': op(1, 0.35) } });
    add({ id: 'pb-av-head', type: 'symbol', source: SRC.pt, filter: is('k', 'head'), layout: { 'icon-image': img, 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true }, paint: { 'icon-opacity': op(1, 0.3) } });
  } catch { /* 스타일을 아직 읽는 중 — styledata 에서 다시 */ }
}
const midOf = (pts) => pts[Math.floor(pts.length / 2)];
// 번호 표식 (지형분석의 다른 하위 탭과 같은 조각 — TerrainAnalysis markEl): 접근로 A1 … (작전지역 안 구간의 가운데) · 적 출발 부대 E1 … · 목표 · 하차 (접근로가 둘 이상이면 「A1 하차」) · 고른 접근로의 진입 · 이탈 · H+n · ▲K
//   tip = 고른 조각의 이름 말풍선 — 작은 지도에서는 띄우지 않는다 (이름은 옆 표의 강조된 행에 있다 · 말풍선이 하차 · 이탈 · 목표 표식을 가렸다 — 검수 2026-12-03). 큰 지도에는 표가 없어 띄운다
export function avMarks(a, full = false) {
  const av = a.av, out = [], col = av.color, sector = a.area.sector, nDis = av.rowsT.filter((r) => av.geoT?.routes?.[r.g]?.dis).length;
  for (const r of av.rowsT) {
    const s = av.geoT?.routes?.[r.g]; if (!s?.pts || s.pts.length < 2) continue;
    // 번호 조각의 자리 = 작전지역 안 구간의 가운데 (트럭 + 도보는 도보 구간에서 — 하차 지점 표식을 덮지 않게)
    const body = Number.isInteger(s.cut) && s.cut > 0 && s.cut < s.pts.length - 1 ? s.pts.slice(s.cut) : s.pts;
    const runs = sector ? clipToRing(body, sector).runs : [], long = runs.reduce((b, x) => (x.length > (b?.length || 0) ? x : b), null);
    out.push({ id: 'a:' + r.g, g: r.g, ll: midOf(long || body), text: r.id, name: `${r.name || AV_ROUTE[typeOf(r.t)]} · ${AV_CLS_NAME[r.cls]}`, color: col, click: true, dim: !!av.sel && av.sel !== r.g, tip: full });
    if (s.dis && (nDis === 1 || av.sel === r.g)) out.push({ id: 'd:' + r.g, ll: s.dis, text: '하차', color: TA_COL.ao, hollow: true, small: true, off: [0, 20] });
    if (av.sel === r.g) {
      if (s.ent) out.push({ id: 'in:' + r.g, ll: s.ent, text: '진입', color: col, hollow: true, small: true, off: [0, -20] });
      if (s.ext) out.push({ id: 'ex:' + r.g, ll: s.ext, text: '이탈', color: col, hollow: true, small: true, off: [0, -20] });
      for (const t of s.ticks || []) out.push({ id: 't:' + t.label + r.g, ll: t.ll, text: t.label, color: TA_COL.ao, hollow: true, small: true, off: [0, -18] });
      for (const k of av.kOf(r)) { const i = Number(String(k.n).slice(1)) - 1, ll = a.kt?.[i]?.ll; if (ll) out.push({ id: 'k:' + k.n, ll, text: '▲' + k.n, name: k.name, color: TA_COL.kt }); }
    }
  }
  for (const e of av.geoT?.starts || []) if (e.ll) out.push({ id: 'e:' + e.n, ll: e.ll, text: e.n, name: e.name, color: col, hollow: true });
  const o = av.geo?.obj;
  if (o?.pt || o?.line) out.push({ id: 'obj', ll: o.pt || midOf(o.line), text: '목표', name: o.name, color: TA_COL.ao });
  return out;
}
const boundsOf = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]; };

// TacMap 이 부른다. a = { av (useAvenue), area, kt (중요지형지물 표 — 2 km 안 고지 표식의 자리) } (없으면 아무것도 안 그린다) · n = 지도가 새로 뜬 횟수 · full = 큰 지도
export function useAvenueMap(map, a, n, full = false) {
  const av = a?.av || null;
  useEffect(() => {
    if (!map || !a) return undefined;
    const re = () => draw(map, a);
    re();
    map.on('styledata', re);
    return () => { try { map.off('styledata', re); } catch { /* 지도가 먼저 걷혔다 */ } };
  }, [map, n, !!a, av?.geo, av?.kind, av?.rows, av?.sel, a?.area?.sector]); // eslint-disable-line react-hooks/exhaustive-deps
  // 하위 탭을 떠나거나 (같은 지도가 다른 하위 탭의 그림으로 바뀐다) 지도가 새로 뜨면 지운다
  useEffect(() => () => { if (map) clear(map); }, [map, n]);
  useEffect(() => {
    if (!map || !a) return undefined;
    const on = (e) => { if (e?.originalEvent) moved.add(map); };
    try { map.on('movestart', on); map.on('zoomstart', on); } catch { return undefined; }
    return () => { try { map.off('movestart', on); map.off('zoomstart', on); } catch { /* 지도가 먼저 걷혔다 */ } };
  }, [map, n, !!a]);
  // 맞추기: 그 유형의 접근로 전부 + 우리 작전지역 + 목표가 다 보이게 (사용자가 손으로 옮긴 뒤에는 다시 맞추지 않는다). 여백 = 지도 크기에 맞춰 (번호 조각 · 「목표」 조각이 가장자리에서 잘리지 않게)
  const geoV = av?.geo?.v || 0, secN = a?.area?.sector?.length || 0, kind = av?.kind, cnt = av?.rowsT?.length || 0;
  const pad = (extra = 0) => { let w = 400, h = 400; try { const c = map.getContainer(); w = c.clientWidth || w; h = c.clientHeight || h; } catch { /* 기본값 */ } const side = Math.round(Math.max(28, Math.min(64, w * 0.1))) + extra, tb = Math.round(Math.max(28, Math.min(64, h * 0.12))); return { top: (full ? 48 : tb + 16) + extra, left: side, right: side + extra, bottom: full ? 96 : tb + 28 }; };
  useEffect(() => {
    if (!map || !a) return undefined;
    const fit = () => {
      if (moved.has(map)) return;
      const o = av.geo?.obj, pts = [...(a.area.sector || []), ...av.rowsT.flatMap((r) => av.geoT?.routes?.[r.g]?.pts || []), ...(av.geoT?.starts || []).map((e) => e.ll).filter(Boolean), ...(o?.line || []), ...(o?.pt ? [o.pt] : [])];
      if (pts.length < 2) return;
      try { map.fitBounds(boundsOf(pts), { padding: pad(), duration: 0, maxZoom: 15 }); } catch { /* 지도가 아직 작다 */ }
    };
    fit();
    const t = setTimeout(fit, 600); // 지도 편집기가 처음 뜨면서 스스로 잡는 화면 뒤에 한 번 더
    return () => clearTimeout(t);
  }, [map, n, !!a, geoV, secN, full, kind, cnt]); // eslint-disable-line react-hooks/exhaustive-deps
  // 표에서 접근로를 고르면 그 선에 맞춘다 (나침반 · 2D / 3D 단추 · 「크게 보기」 에 표식이 가리지 않게 여백을 더 둔다)
  const flyN = av?.fly;
  useEffect(() => {
    if (!map || !flyN || !av?.sel) return;
    const s = av.geoT?.routes?.[av.sel];
    if (!s?.pts) return;
    try { map.fitBounds(boundsOf(s.pts), { padding: pad(24), duration: 400, maxZoom: 15 }); } catch { /* 지도가 먼저 걷혔다 */ }
  }, [flyN]); // eslint-disable-line react-hooks/exhaustive-deps
  const selRef = useRef(null); selRef.current = av?.select;
  useEffect(() => {
    if (!map || !a) return undefined;
    const list = [];
    try {
      for (const it of avMarks(a, full)) {
        const on = it.g && it.g === av.sel, el = markEl(it, on);
        if (it.click) el.chip.addEventListener('click', (e) => { e.stopPropagation(); selRef.current?.(it.g, false); });
        if (on) el.root.style.zIndex = '3';
        list.push({ it, on, ...el, m: new maplibregl.Marker({ element: el.root, anchor: 'center' }).setLngLat(it.ll).addTo(map) });
      }
    } catch { /* 지도가 먼저 걷혔다 */ }
    const lay = () => spread(map, list);
    lay();
    try { map.on('move', lay); } catch { /* 지도가 먼저 걷혔다 */ }
    return () => { try { map.off('move', lay); } catch { /* 이미 없다 */ } for (const x of list) try { x.m.remove(); } catch { /* 이미 없다 */ } };
  }, [map, n, !!a, av?.geo, av?.kind, av?.rows, av?.sel, a?.kt, full]); // eslint-disable-line react-hooks/exhaustive-deps
}

// 범례 — 지도 아래 한 줄 띠 (지도를 가리지 않는다 · 지형분석의 다른 하위 탭과 같은 띠 .ta-legend). dark = 큰 지도 위 어두운 조각. 지도에 실제로 있는 것만 말한다
const LineIcon = ({ color, w = 3, dash, op = 1 }) => <svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true" style={{ flex: 'none' }}><path d="M1 5h24" stroke={color} strokeWidth={w} strokeDasharray={dash} strokeLinecap={dash ? 'butt' : 'round'} opacity={op} /></svg>;
export function AvenueLegend({ a, dark = false }) {
  const av = a?.av;
  if (!av) return null;
  const col = av.color, ink = dark ? '#FFFFFF' : TA_COL.ao, sub = dark ? '#B0B8C1' : TA_COL.aoDash, drawn = av.rowsT.filter((r) => av.geoT?.routes?.[r.g]?.pts), has = (k) => drawn.some((r) => r.cls === k), hyb = av.kind === 'hyb' && drawn.some((r) => av.geoT.routes[r.g].dis);
  const o = av.geo?.obj, gate = !!a.area.sector && drawn.some((r) => clipToRing(av.geoT.routes[r.g].pts, a.area.sector).gates.length > 0), ticks = av.sel && (av.geoT?.routes?.[av.sel]?.ticks || []).length > 0, selRow = av.sel && av.rowsT.find((r) => r.g === av.sel), ks = !!selRow && av.kOf(selRow).length > 0;
  // 속 빈 조각 (하차 · E · H+n) 은 지도 표식과 같은 모양 — 흰 바탕 · 짙은 글자. 어두운 범례에서도 같다 (전에는 흰 바탕에 흰 글자라 빈 알약으로 보였다 — 검수 2026-12-03)
  const chip = (text, color, hollow) => <i aria-hidden="true" className={'ta-num' + (hollow ? ' hollow' : '')} style={hollow ? { color, borderColor: color } : { background: color }}>{text}</i>;
  return (
    <div className={'ta-legend' + (dark ? ' dark' : '')} aria-label="접근로 지도 범례">
      {a.area.sector && <span><LineIcon color={ink} w={2.5} />우리 작전지역</span>}
      {(a.area.higher || []).length > 0 && <span><LineIcon color={ink} w={1.5} dash="6 2 1.5 2" />상급부대 지경선</span>}
      {hyb ? <><span><LineIcon color={col} w={4} />트럭 구간</span><span><LineIcon color={col} w={4} dash="5 3" />도보 구간</span><span><i aria-hidden="true" style={{ width: 13, height: 13, boxSizing: 'border-box', borderRadius: '50%', border: `3px solid ${TA_COL.ao}`, background: '#FFFFFF', flex: 'none' }} />하차 지점</span></>
        : <>{has('main') && <span><LineIcon color={col} w={4.5} />주 접근로</span>}{has('sub') && <span><LineIcon color={col} w={3.5} dash="6 4" />보조</span>}{has('inf') && <span><LineIcon color={col} w={3.5} dash="2 3.5" />침투</span>}</>}
      {drawn.length > 0 && a.area.sector && <span><svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true" style={{ flex: 'none' }}><path d="M1 5h11" stroke={col} strokeWidth="4.5" strokeLinecap="round" /><path d="M16 5h9" stroke={col} strokeWidth="2" strokeLinecap="round" opacity="0.7" /></svg>굵은 선 = 작전지역 안 구간</span>}
      {gate && <span><i aria-hidden="true" style={{ width: 10, height: 10, boxSizing: 'border-box', borderRadius: '50%', border: `2.5px solid ${col}`, background: '#FFFFFF', flex: 'none' }} />작전지역 진입 · 이탈</span>}
      {(av.geoT?.starts || []).length > 0 && <span>{chip('E', col, true)}적 출발 부대</span>}
      {o && <span>{chip('목표', TA_COL.ao)}{o.line ? <LineIcon color={ink} w={3} dash="1 4" /> : null}적의 목표</span>}
      {o?.line && o?.pl && <span><LineIcon color={sub} w={1.5} dash="3 3" />작전예상도의 최근임무계선</span>}
      {ticks && <span>{chip('H+1', TA_COL.ao, true)}출발 뒤 시간</span>}
      {ks && <span>{chip('▲K', TA_COL.kt)}2 km 안 고지</span>}
    </div>
  );
}

// 이동 수단 나눔 단추 (하위 탭 맨 위) — 흔한 모양 (회색 묶음 · 고른 칸 흰색 · 문제지 탭 줄과 같다). 유형마다 접근로 수 · 받는 중이면 고리.
//   자료가 없는 유형은 흐리게 보이고 고르면 아래에 까닭 한 줄 (교관은 그 유형에 직접 넣을 수 있어야 해 누를 수는 있다) — 학생에게는 자료 없는 유형이 보이지 않는다
export function AvenueTypes({ av, editable = true }) {
  if (!av) return null;
  const list = AV_TYPES.filter(([k]) => editable || av.rows.some((r) => typeOf(r.t) === k));
  if (!list.length) return null;
  return (
    <div role="tablist" aria-label="이동 수단" className="av-seg">
      {list.map(([k, n]) => {
        const c = av.rows.filter((r) => typeOf(r.t) === k).length, st = av.state(k);
        return <button key={k} type="button" role="tab" aria-selected={av.kind === k} className={st === 'fail' || (st === 'none' && !c) ? 'off' : ''} title={st === 'fail' ? av.whyText(k) : undefined} onClick={() => av.setKind(k)}>{n}
          {st === 'busy' ? <Spin size={14} label={`${n} 접근로 받는 중`} /> : c > 0 ? <i>{c}</i> : null}</button>;
      })}
    </div>
  );
}
// 큰 지도: 이동 수단은 선택 상자 하나 (팝업 안에 탭 줄을 두지 않는다 — 사용자 결정 · TerrainAnalysis TerrainMapTabs 와 같은 모양)
export function AvenueTypeSelect({ av, editable = true }) {
  if (!av) return null;
  const list = AV_TYPES.filter(([k]) => editable || av.rows.some((r) => typeOf(r.t) === k));
  if (!list.length) return null;
  return <select aria-label="이동 수단" value={av.kind} onChange={(e) => av.setKind(e.target.value)} style={MAP_SELECT}>{list.map(([k, n]) => { const c = av.rows.filter((r) => typeOf(r.t) === k).length; return <option key={k} value={k}>{n}{c ? ` ${c}` : ''}</option>; })}</select>;
}

// ── 하위 탭의 몸 ────────────────────────────────────────────────────────────────────────────────
const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const XICON = <svg {...ICON}><path d="M6 6l12 12M18 6L6 18" /></svg>;
const PIN = <svg {...ICON}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
const Hd = ({ children, cls = '' }) => <span role="columnheader" className={'tt-c ' + cls}>{children}</span>;
// 글 칸: 교관 = 테두리 없는 글칸 (글만큼 자란다) · 학생 = 글
const Cell = ({ value, onChange, label, ph, bold, editable, wait, cls = '' }) => (!editable ? <div className={'tt-t' + (bold ? ' tt-name' : '') + (cls ? ' ' + cls : '')}>{value}</div>
  : <div className={wait && !filled(value) ? 'tt-wait' : ''} style={{ position: 'relative', minWidth: 0 }}><textarea className={'tt-in' + (bold ? ' b' : '') + (cls ? ' ' + cls : '')} rows={1} value={value || ''} placeholder={wait ? '' : ph} aria-label={label} onClick={(e) => e.stopPropagation()} onChange={(e) => onChange(e.target.value)} /></div>);
// 평가 등급의 색: 앱에 이미 있는 색만 (검수 2026-12-03 「색깔이 이상하거나 … 전부 안됨」 — 전에는 어디에도 없는 세 색이었다) — 양호 = 관측소 표식의 녹색 · 보통 = 중요지형지물 표식의 갈색 · 불량 = 접근로의 적색 · 없음 = 입력 테 회색
const GR_COL = { good: TA_COL.op, fair: TA_COL.kt, poor: TA_COL.route };
// 평가 등급: 교관 = 선택 상자 (자동 등급이 기본 · 고르면 그 값) · 학생 = 점 + 글
function Grade({ value, onChange, label, editable }) {
  const dot = <i aria-hidden="true" className="av-gdot" style={{ background: GR_COL[value] || '#D1D6DB' }} />;
  if (!editable) return value ? <span className="av-grade">{dot}{AV_GRADE_NAME[value]}</span> : <span className="av-grade none">{dot}–</span>;
  return (
    <label className="av-grade ed">{dot}
      <select value={value || ''} aria-label={label} onClick={(e) => e.stopPropagation()} onChange={(e) => onChange(e.target.value)}>
        <option value="">–</option>{AV_GRADES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
      </select>
    </label>
  );
}
const Skeleton = () => <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{[0, 1, 2].map((i) => <div key={i} className="ta-skel" style={{ height: 44 }} />)}</div>;
const short = (m) => String(m || '').replace(/^\d{1,2}[A-Z]\s/, '');
// 평가 칸의 짧은 수치 (등급 아래 한 줄 — 평가표를 한눈에 견주게): aetem 이 잰 값에서. 값이 없으면 ''
const FIG = {
  goal: (r) => kmText(r.km),
  mob: (r) => (r.km > 0 && r.h > 0 ? `${(r.km / r.h).toFixed(r.km / r.h < 10 ? 1 : 0)} km/h` : ''),
  obs: (r) => (Number.isFinite(r.nums?.see) && r.nums?.len > 0 ? `관측 ${r.nums.see.toFixed(1)} / ${r.nums.len.toFixed(1)} km` : ''),
  cov: (r) => (Number.isFinite(r.nums?.exp) && Number.isFinite(r.nums?.hid) ? `노출 ${r.nums.exp.toFixed(1)} / ${(r.nums.exp + r.nums.hid).toFixed(1)} km` : ''),
  obst: (r) => [Number.isFinite(r.nums?.river) ? `도하 ${r.nums.river}` : '', Number.isFinite(r.nums?.pass) ? `고개 ${r.nums.pass}` : ''].filter(Boolean).join(' · '),
  sw: () => ''
};
const EVAL_HEAD = { goal: '목표 접근', obs: '관측·사계', cov: '은폐·엄폐', obst: '장애물', mob: '기동', sw: '접근로 간 전환' };
const FACT = { obs: 'o', cov: 'c', obst: 'ob' };

// av = useAvenue · student = 학생 문제지 (내부 시스템 이름을 쓰지 않는다) · kt = 중요지형지물 표 (2 km 안 고지의 이름 · 지역 밖 표시)
export function AvenuePanel({ av, editable, student = false }) {
  const rows = av.rowsT, kind = av.kind, auto = autoGrades(rows), col = av.color;
  const quote = String(av.hq || '').split('\n').filter(Boolean);
  const [swOn, setSwOn] = useState(false); // 「접근로 간 전환」 열 펴기 (자동 값이 없는 열 — 교관이 넣을 때만 편다)
  // 학생 문제지: 자료가 있는 유형만 — 지금 유형에 없으면 있는 첫 유형으로
  useEffect(() => { if (!editable && !rows.length) { const t = TYPES.find((k) => av.rows.some((r) => typeOf(r.t) === k)); if (t && t !== kind) av.setKind(t); } }, [editable, rows.length, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const any = (f) => rows.some(f);
  // 유형마다 있는 열: 최소 도로 폭 (기계화 — aetem road_min_width_m) · 도로 이용 (보병 · 트럭 + 도보 — aetem road_share)
  const showW = any((r) => r.roadW > 0), showRoad = any((r) => r.road > 0);
  const cols = ['52px', editable ? '84px' : '56px', 'minmax(0, 1fr)', '80px', '92px', (showW || showRoad) && '84px'].filter(Boolean).join(' ');
  const hasSw = any((r) => filled(r.gr?.sw));
  const evalCols = AV_EVAL.filter(([f]) => (f === 'sw' ? hasSw || (editable && swOn) : editable || rows.some((r) => gradeOf(r, auto, f) || filled(FIG[f](r)))));
  const B2 = [['enemyUse', '적 이용'], ['blueCounter', '아군 대응']].filter(([f]) => editable || rows.some((r) => filled(r[f])));
  const ecols = `52px repeat(${evalCols.length}, minmax(0, 1fr))`;
  const o = av.obj, objBy = o?.by === 'hand' ? '교관 지정' : o?.by === 'rear' ? '명령서에 목표 없음 · 후방지역' : o?.by === 'line' ? '명령서 좌표' : o?.by ? '명령서' : '';
  const busy = av.busyKind && !rows.length;
  const basisName = student ? AV_BASIS_STUDENT : AV_BASIS, txt = (s) => (student ? noAetem(s) : s);
  const narr = String(av.narr || '');
  return (
    <div className="av-wrap">
      <AvenueTypes av={av} editable={editable} />
      {av.note && <div role="status" className="av-note"><svg {...ICON} style={{ flex: 'none', marginTop: 2 }}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>{av.note}</div>}
      {/* 목표 · 분석 결과 — 이름표 | 값 두 줄 (종합의 「지형 평가 결론」 과 같은 틀). 분석 결과 = aetem 접근로 카드의 「분석결과」 줄 (그 유형의 접근로 수 · 주 접근로의 거리 · 시간) — 교관이 고쳐 쓴다 */}
      {(o?.name || editable || filled(narr)) && <div className="ta-concl av-info" data-noclear="">
        {(o?.name || editable) && <><b>목표</b>
          <div className="av-obj"><span className="av-obj-t">{o?.name ? <>{o.name}{objBy && <span className="tt-tag">{objBy}</span>}</> : <span className="av-mute">없음</span>}</span>
            {av.moveObj && <button type="button" className="av-btn" onClick={av.moveObj} disabled={!!av.pick}>{PIN}목표 옮기기</button>}
            {av.resetObj && <button type="button" className="av-btn" onClick={av.resetObj}>명령서 목표로</button>}</div></>}
        {(filled(narr) || (editable && rows.length > 0)) && <><b>분석 결과</b>
          <div>{editable ? <textarea className="tt-in" rows={1} value={narr} placeholder="이 이동 수단의 접근로 요약" aria-label={`${AV_NAME[kind]} 접근로 분석 결과`} onChange={(e) => av.setNarr(e.target.value)} /> : <div className="tt-t">{narr}</div>}</div></>}
      </div>}
      {(rows.length > 0 || busy || editable) && <div className="av-sec">
        {!rows.length ? (busy ? <Skeleton /> : <span className="av-mute">접근로 없음</span>) : (
          <div className="tt-wrap"><div role="table" aria-label={`${AV_NAME[kind]} 접근로`} className={'tt av-t1' + (editable ? ' ed' : '')} data-noclear="">
            <div role="row" className="tt-r hd">
              <div className="av-r" style={{ gridTemplateColumns: cols }}><Hd cls="num">번호</Hd><Hd>구분</Hd><Hd>접근로 · 출발 → 목표</Hd><div className="av-nums"><Hd cls="r">전체</Hd><Hd cls="r">작전지역 안</Hd>{(showW || showRoad) && <Hd cls="r">{showW ? '도로 최소 폭' : '도로 이용'}</Hd>}</div></div>
              {editable && <span className="tt-x" aria-hidden="true" />}
            </div>
            {rows.map((r) => {
              const on = av.sel === r.g, pick = () => av.select(r.g, true), g = av.geoT?.routes?.[r.g], has = !!g?.pts, ks = on ? av.kOf(r) : [];
              const toShown = filled(r.to) && r.to !== o?.name ? r.to : '목표'; // 목표가 위 「목표」 줄과 같으면 되풀이하지 않는다
              return (
                <div role="row" key={r.g} data-row={r.g} className={'tt-r av-row' + (on ? ' on' : '') + (!editable ? ' pick' : '')} onClick={() => { if (!on) pick(); }}>
                  <div className="av-r" style={{ gridTemplateColumns: cols }}>
                    <span role="cell" className="tt-c num"><button type="button" className="tt-numbtn" aria-label={`${r.id} ${r.name} 지도에서 보기`} aria-pressed={on} onClick={(e) => { e.stopPropagation(); pick(); }}><span className={'ta-num' + (has ? '' : ' hollow')} style={has ? { background: col } : { color: col, borderColor: col }}>{r.id}</span></button></span>
                    <div role="cell" className="tt-c">
                      {editable ? <select className="tt-sel b" value={r.cls} aria-label={`${r.id} 구분`} onClick={(e) => e.stopPropagation()} onChange={(e) => av.patch(r.g, 'cls', e.target.value)}>{AV_CLS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select> : <div className="tt-t tt-name">{AV_CLS_NAME[r.cls]}</div>}
                    </div>
                    <div role="cell" className="tt-c">
                      <Cell editable={editable} bold value={r.name} label={`${r.id} 이름`} ph="이름" onChange={(x) => av.patch(r.g, 'name', x)} />
                      {/* 둘째 줄 (보조 글 13): 구분의 근거 꼬리표 · 출발 → 목표 · 경고 — 한 줄로 흐른다 (전에는 근거 글이 좁은 구분 칸을 넘쳐 옆 칸과 겹쳤다 — 검수 2026-12-03) */}
                      {(basisName[r.basis] || filled(r.from) || filled(r.warn) || filled(r.dis)) && <div className="av-sub">
                        {basisName[r.basis] && <span className={'tt-tag' + (r.basis === 'ord' ? ' ord' : '')} title={r.basis === 'aetem' ? '비용이 가장 낮은 후보가 주, 나머지는 보조 (명령서 축선과 맞는 접근로가 없을 때)' : r.basis === 'ord' ? '명령서의 타격방향 · 적 작전예상도의 축선과 겹치는 접근로' : undefined}>{basisName[r.basis]}{r.axis ? ` · ${r.axis}` : ''}</span>}
                        {filled(r.from) && <span>{r.from} → {toShown}</span>}
                        {filled(r.warn) && <span className="tt-tag">{r.warn}</span>}
                        {filled(r.dis) && <span>하차 {short(r.dis)} · 트럭 {kmText(r.vKm)} → 도보 {kmText(r.fKm)}</span>}
                      </div>}
                    </div>
                    <div className="av-nums">
                      <div role="cell" className="tt-c av-n"><i>전체</i><b>{kmText(r.km) || '—'}</b><span>{hoursText(r.h)}</span></div>
                      <div role="cell" className="tt-c av-n"><i>작전지역 안</i><b>{kmText(r.inKm) || '—'}</b><span>{r.inKm > 0 ? hoursText(r.inH) : ''}</span></div>
                      {(showW || showRoad) && <div role="cell" className="tt-c av-n"><i>{showW ? '도로 최소 폭' : '도로 이용'}</i><b>{showW ? (r.roadW > 0 ? `${r.roadW} m` : '—') : r.road > 0 ? `${r.road} %` : '—'}</b></div>}
                    </div>
                  </div>
                  {editable && <span className="tt-x"><button type="button" className="tt-ico del" aria-label={`${r.id} ${r.name} 지우기`} title="지우기" onClick={(e) => { e.stopPropagation(); av.remove(r.g); }}>{XICON}</button></span>}
                  {/* 고른 접근로의 상세: 출발 · 목표 (교관 입력) · 진입 · 이탈 · 하차 · 2 km 안 고지 · 평가 사실 글 — 모든 유형에서 같은 순서 */}
                  {on && <dl className="av-det" onClick={(e) => e.stopPropagation()}>
                    {editable && <><dt>출발 → 목표</dt><dd className="av-ft"><Cell editable value={r.from} label={`${r.id} 출발`} ph="출발 (적 부대)" onChange={(x) => av.patch(r.g, 'from', x)} /><span aria-hidden="true">→</span><Cell editable value={r.to} label={`${r.id} 목표`} ph="목표" onChange={(x) => av.patch(r.g, 'to', x)} /></dd></>}
                    {(filled(r.ent) || filled(r.ext) || r.inKm > 0) && <><dt>작전지역</dt><dd>{filled(r.ent) ? `진입 ${short(r.ent)}` : '구역 안에서 출발'} · {filled(r.ext) ? `이탈 ${short(r.ext)}` : '구역 안에서 끝남'}{(r.inRuns || []).length > 1 ? ` · 안 구간 ${r.inRuns.length}곳 (${r.inRuns.map((x) => Number(x).toFixed(1)).join(' + ')} km)` : ''}</dd></>}
                    {filled(r.dis) && <><dt>하차</dt><dd>{short(r.dis)} · 트럭 {kmText(r.vKm)} {hoursText(r.vH)} → 도보 {kmText(r.fKm)} {hoursText(r.fH)}
                      {editable && av.moveDis && g?.o && <button type="button" className="av-btn" onClick={() => av.moveDis(r.g)} disabled={!!av.pick}>{PIN}하차 지점 옮기기</button>}</dd></>}
                    {ks.length > 0 && <><dt>2 km 안 고지</dt><dd>{ks.map((k) => <span key={k.n} className="av-k"><i className="ta-num" style={{ background: TA_COL.kt }}>▲{k.n}</i>{k.name}{k.out ? <span className="tt-tag">지역 밖</span> : null}</span>)}</dd></>}
                    {[['obs', '관측·사계'], ['cov', '은폐·엄폐'], ['obst', '장애물']].filter(([f]) => editable || filled(r.facts?.[FACT[f]])).map(([f, n]) => [<dt key={f + 't'}>{n}</dt>, <dd key={f}><Cell editable={editable} value={r.facts?.[FACT[f]]} label={`${r.id} ${n}`} ph={n} onChange={(x) => av.patch(r.g, FACT[f], x)} /></dd>])}
                  </dl>}
                </div>
              );
            })}
          </div></div>
        )}
        {editable && <div className="av-under">
          {av.add && <button type="button" className="tt-add" onClick={av.add} disabled={!!av.pick || av.adding}>+ 접근로 추가</button>}
          {av.adding && <Spin size={22} label="접근로 받는 중" />}
        </div>}
      </div>}
      {rows.length > 0 && (evalCols.length > 0 || B2.length > 0) && <div className="av-sec">
        <div className="av-sech">접근로 평가</div>
        <div className="tt-wrap"><div role="table" aria-label={`${AV_NAME[kind]} 접근로 평가`} className={'tt av-t2' + (editable ? ' ed' : '')} data-noclear="">
          {evalCols.length > 0 && <div role="row" className="tt-r hd"><div className="av-r" style={{ gridTemplateColumns: ecols }}><Hd cls="num">번호</Hd>{evalCols.map(([f]) => <Hd key={f} cls="tt-sub">{EVAL_HEAD[f]}</Hd>)}</div></div>}
          {rows.map((r) => {
            const on = av.sel === r.g;
            return (
              <div role="row" key={r.g} className={'tt-r av-erow' + (on ? ' on' : '')} onClick={() => { if (!on) av.select(r.g, true); }}>
                {evalCols.length > 0 && <div className="av-r" style={{ gridTemplateColumns: ecols }}>
                  <span role="cell" className="tt-c num"><span className="tt-numbtn" style={{ cursor: 'default' }}><span className="ta-num" style={{ background: col }}>{r.id}</span></span></span>
                  {evalCols.map(([f, n]) => (
                    <div role="cell" key={f} className="tt-c tt-sub av-ev">
                      <Grade editable={editable} value={gradeOf(r, auto, f)} label={`${r.id} ${n} 등급`} onChange={(x) => av.patch(r.g, f, x)} />
                      {filled(FIG[f](r)) && <span className="av-fig">{FIG[f](r)}</span>}
                    </div>
                  ))}
                </div>}
                {B2.length > 0 && <div className="av-ai" style={{ gridTemplateColumns: `repeat(${B2.length}, minmax(0, 1fr))` }}>{B2.map(([f, n]) => <div role="cell" key={f} className="tt-c"><b>{n}</b><Cell editable={editable} value={r[f]} label={`${r.id} ${n}`} ph={n} wait={av.drafting} onChange={(x) => av.patch(r.g, f, x)} /></div>)}</div>}
              </div>
            );
          })}
        </div></div>
        <span className="av-cap">{txt(AV_GRADE_NOTE)} · 등급 아래 수치의 풀이는 접근로를 고르면 표 아래 상세에 나옵니다.</span>
        {editable && !hasSw && !swOn && <button type="button" className="tt-add" onClick={() => setSwOn(true)}>+ 「접근로 간 전환」 열</button>}
      </div>}
      {quote.length > 0 && <figure className="av-hq" aria-label="상급부대 판단 (명령서 원문)">
        <figcaption>상급부대 판단 · 명령서 원문</figcaption>
        {quote.map((q, i) => <blockquote key={i}>{q}</blockquote>)}
      </figure>}
      {(rows.length > 0 || editable) && <div className="ta-crit" aria-label={`${AV_NAME[kind]} 기준`}>
        <b>{AV_NAME[kind]} 기준</b>
        {AV_CRIT[kind].map((s, i) => <span key={i}>{txt(s)}</span>)}
        {editable && av.aiNote && <span>{av.aiNote}</span>}
        {/* 명령서 좌표로 만든 목표선과 작전예상도에 그려진 계선이 다르다 — 교관에게만 (어느 쪽을 쓸지는 교관이 「목표 옮기기」 로 정한다) */}
        {editable && o?.by === 'line' && o.gap > 0 && <span>목표선 = 명령서 좌표 (네 자리 좌표는 1 km 칸의 한가운데) — 적 작전예상도에 그려진 최근임무계선 (지도의 회색 점선) 과 최대 {Number(o.gap).toFixed(1)} km 다름</span>}
        {rows.some((r) => av.geoT?.routes?.[r.g]?.straight) && <span>곧은 점선 = 길을 받지 못해 두 점을 이은 선 (길이만 · 시간 없음)</span>}
      </div>}
    </div>
  );
}
