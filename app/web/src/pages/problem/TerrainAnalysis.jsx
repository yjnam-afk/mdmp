// 문제지 「지형분석」 탭 — 지도 + 표 (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」
//   「지도도 지도지만 나는 서식 영역도 문제야」 「메모는 왜 있는거지?」 「제대로 ipb 해주고 가독력도 올려주고」 「지형분석은 아직 갈길이 멀다」).
//   밑줄 탭 (종합 · 관측·사계 · 은폐·엄폐 · 장애물 · 중요지형지물 · 접근로 — 접근로는 AvenueTab.jsx · 사용자 2026-12-03 「접근로를 왜 탭으로 뺐지..? 지형분석 안에 있어야지」) → 탭마다 표 하나 (번호 · 위치 · 분석 · 아군 영향 · 적 영향 · 활용) · 탭을 바꾸면 지도의 히트맵 · 표식 · 범례가 같이 바뀐다.
//   분석은 단추 없이 자동 (사용자 2026-12-03 「무조건 자동 입력인데 왜 버튼을 만들어」): 탭을 열었을 때 작전지역이 있고 저장된 결과가 그 작전지역 것이 아니면 돌린다 ·
//   작전지역이 바뀌면 다시 · 머리줄의 작은 새로고침 단추로도. 도는 동안에는 고리 · 뼈대 그림만 (글자 로딩 없음).
//   「분석」 칸 = aetem 숫자로 서버가 만든 글 · 「아군 영향 · 적 영향 · 활용」 = 사내 AI 가 하위 탭마다 한 번 (빈 칸에만 · 교관이 고친 칸은 그대로 · AI 가 꺼져 있으면 빈 칸으로 둔다).
//   전에 글 칸 (메모) 에 있던 명령서의 지형 서술은 첫 열람 때 AI 가 행으로 나눠 같은 표에 넣는다 (번호 뒤 「명」) — 원문은 지우지 않고 저장해 둔다 (보이지만 않는다).
//   결과는 과제에 저장 (brief.ipb.terrain 의 an · kt · tb — server map/terrainShape.js terrainSave) — 다시 열 때 또 돌리지 않고, 학생 문제지도 같은 탭 · 표 · 히트맵을 읽기 전용으로 본다.
//   히트맵 그림은 서버 파일 (GET /api/tasks/:id/terrain/heat/:층 — 로그인 토큰으로 받아 blob 주소로 지도에 얹는다).
// 여기: useTerrain (문제지가 쥐는 상태 — 패널 · 작은 지도 · 큰 지도가 같이 쓴다) · useTerrainMap (지도에 그리기 — TacMap) · TerrainLegend · TerrainMapTabs (TacMap)
import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { api, getToken } from '../../data/api.js';
import { latLonToMgrs } from '@geo/lib/utm';
import { ROWS_V, MIG_V, TB_TABS, KT_DET, KT_LLM, S_KEYS, mergeRows, fillCells, needCells, hasBasis, rowsStamp, obsKey, numbered, sumFacts, fixHill, kmToLine } from '../../../../shared/terrainRows.js';
import { AV_NAME, clipToRing } from '../../../../shared/avenueRows.js';
import { tmRectOf, tmQuad, tmFrac } from '../../../../shared/tm.js';

// 「핵심지형」 → 「중요지형지물」 (사용자 2026-12-03 표 서식) · 기본 = 종합
export const TA_TABS = [['S', '종합'], ['O', '관측·사계'], ['C', '은폐·엄폐'], ['Ob', '장애물'], ['K', '중요지형지물'], ['A', '접근로']];
// 전에 탭마다 있던 메모 칸의 글 (명령서의 지형 서술 — 표의 행으로 옮긴다 · 못 옮겼을 때만 표 아래 읽기 전용 줄로)
export const TA_MEMO = { K: 'key', O: 'obs', C: 'cover', Ob: 'obst', A: 'avenue', S: 'sum' };
export const mgrsOf = (ll) => (ll ? latLonToMgrs(ll[1], ll[0]) || '' : '');
const filled = (x) => !!String(x || '').trim();

// 작전지역 고리 → 짧은 지문 (저장된 분석이 이 작전지역 것인지 견준다 — 5자리 (약 1 m) 로 반올림)
export function ringKeyOf(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return '';
  let h = 5381;
  for (const p of ring) for (const x of [p[0], p[1]]) { const s = (Math.round(x * 1e5) / 1e5).toFixed(5); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; }
  return ring.length + '-' + h.toString(36);
}
// 새 분석의 중요지형지물 후보를 표에 합친다 (shared mergeRows): 교관이 고친 칸 · 손으로 넣은 행은 그대로, 지운 후보 (ktGone) 는 다시 넣지 않는다. 전에 저장된 「무명고지 (752 m)」 는 「752고지」 로
export function mergeKt(old = [], gone = [], auto = []) {
  return mergeRows((old || []).map((r) => ({ ...r, name: fixHill(r.name) })), gone || [], (auto || []).map((r) => ({ ...r, mgrs: mgrsOf(r.ll) })), KT_DET, KT_LLM);
}
// 표의 행: 지금 작전지역의 분석이 없으면 (작전지역을 고친 뒤 · 새 분석 실패) 분석이 만든 행은 보이지 않는다 — 교관이 넣은 행 · 명령서에서 옮긴 행만
export const tbRows = (v, k, an) => { const rows = v?.tb?.[k]?.rows || []; return an ? rows : rows.filter((r) => r.src !== 'auto'); };
// 「종합」 다섯 행: 핵심 사실 (교관이 고쳤으면 그 글 · 아니면 지금 표에서 계산) · 아군 영향 · 적 영향
export function sumRows(v, an) {
  const calc = sumFacts({ an, tb: an ? v?.tb : null, kt: v?.kt, av: v?.av, avNames: AV_NAME }), S = v?.tb?.S || {};
  return S_KEYS.map((k) => { const o = S[k] || {}, ed = Array.isArray(o.ed) ? o.ed : []; return { id: k, fact: ed.includes('fact') ? o.fact || '' : calc[k], blue: o.blue || '', red: o.red || '', ed }; });
}

const WHY = {
  off: '자동 지형분석 서버가 연결되어 있지 않습니다. 표는 직접 입력합니다.',
  nodata: '이 지역은 지형 자료가 없어 명령서 서술만 넣었습니다. 표는 직접 입력합니다.',
  noring: '작전지역이 정해지면 지형분석이 자동으로 채워집니다.',
  down: '자동 지형분석 서버에 연결하지 못했습니다. 표는 직접 입력할 수 있습니다.'
};
// 표의 AI 칸을 채운 재료의 도장 (tb.ai — 저장된다): 그 표 행들의 id · 분석 글의 지문 (shared rowsStamp). 재료가 그대로면 화면을 다시 열어도 또 부르지 않고, 재료가 바뀐 표만 다시 부른다.
//   (전에는 분석 시각 + 접근로 행 지문 하나라 접근로 이름을 한 글자 고칠 때마다 네 표가 모두 다시 불렸다 — 검수 2026-12-03)
const obsPts = (v) => (v?.tb?.O?.rows || []).filter((r) => r.k !== 'rt' && Array.isArray(r.ll)).map((r) => r.ll);
const ran = new Set();     // 과제 · 작전지역마다 한 번만 저절로 돌린다 (실패해도 되풀이하지 않는다 — 새로고침 단추로 다시)
const drafted = new Set(); // 과제 · 분석 · 재료 · 하위 탭마다 AI 를 한 번만 부른다 (실패해도 되풀이하지 않는다 — 새로고침 뒤 다시)
const aiDown = new Set();  // 사내 AI 가 꺼져 있던 과제 · 분석 — 나머지 표도 부르지 않는다 (칸은 빈 채로 · 알림 없음)
const observed = new Set(); // 과제 · 관측소 지문마다 관측 그림을 한 번만 다시 받는다

// 문제지가 쥔다. v = brief.ipb.terrain · set(v) 저장 · ring = 작전지역 · aoi = 관심지역 (중요지형지물 후보를 거기까지 본다) · active = 지형분석 탭이 열렸다
//   hold = { current: bool } — 접근로 (기준 유형) 를 받는 동안은 표의 AI 칸을 채우지 않는다 (접근로 행이 들어온 뒤 한 번에 — AvenueTab useAvenue 가 세우고, 끝나면 kick 으로 깨운다)
export function useTerrain({ taskId, v, set, ring, aoi, editable, active, hold = null, holdS = null }) {
  const [tab, setTab] = useState('S');
  const [sel, setSel] = useState(null);   // 고른 행 (표 · 지도가 같이 쓴다) = 행 id
  const [fly, setFly] = useState(0);      // 표에서 골랐을 때만 지도가 그리로 간다
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState('');
  const [pick, setPick] = useState(null); // 지도에 자리 찍기 (TacMap pick): { label, onPick, onCancel }
  const [draft, setDraft] = useState({}); // AI 가 채우는 중인 표 { O: true … } — 그 표의 빈 칸에 뼈대 막대
  const [oView, setOView] = useState('O'); // 관측·사계 탭의 보기: O 아군 관측 · Or 적 관측 · F 사계 (aetem 관측·사계 탭의 세 보기)
  const live = useRef({}); live.current = { v, set, ring, aoi, active, editable, busy };
  // 기다리는 동안 교관이 고친 것 위에 합친다 — 잇달아 저장해도 앞의 것을 덮지 않게 그 자리에서 값을 바꿔 둔다
  const put = (nv) => { live.current.v = nv; live.current.set(nv); };
  const seq = useRef(0), running = useRef(false);
  const key = ringKeyOf(ring);
  const run = async () => {
    const { ring: rg, aoi: ai } = live.current;
    if (!rg || rg.length < 3) return;
    const my = ++seq.current, k = ringKeyOf(rg);
    running.current = true; // 곧바로 선다 (setBusy 는 다음 그림에야 보인다) — 같은 순간에 AI 칸 채우기가 옛 분석으로 먼저 돌지 않게
    setBusy(true); setWhy('');
    try {
      // ops = 지금 표의 관측소 자리 (명령서에서 옮긴 것 · 교관이 넣은 것) — 서버가 이번 후보와 합쳐 가시권을 만든다
      const r = await api.post(`/tasks/${taskId}/terrain/analyze`, { ring: rg, ...(ai && ai.length >= 3 ? { aoi: ai } : {}), ops: obsPts(live.current.v).slice(0, 24) });
      if (seq.current !== my) return;
      if (!r.ok) { setWhy(WHY[r.why] || WHY.down); return; }
      const cur = live.current.v || {}, tb = { ...(cur.tb || {}) };
      // 접근로 행 (k 'rt' — 접근로 표에서 온다) 은 이 분석이 만들지 않는다 → 있던 것을 그대로 둔다 (접근로가 바뀌면 AvenueTab 이 다시 맞춘다 — an.rt 를 비워 한 번 더 맞추게 한다)
      for (const t of TB_TABS) { const gone = cur.tb?.[t]?.gone || [], old = cur.tb?.[t]?.rows || []; tb[t] = { rows: mergeRows(old, gone, [...(r.rows?.[t] || []), ...old.filter((x) => x.k === 'rt' && x.src === 'auto')]), gone }; }
      // 접근로별 요약 문장 · 장애물 한 줄 (접근로 분석이 붙인 것) 은 같은 작전지역이면 남긴다
      // 작전지역이 바뀐 재분석: 종합 표 · 지형 평가 결론의 AI 칸 (교관이 고치지 않은 것) 은 옛 작전지역의 수치 · 지명이다 — 비워 다시 쓰게 한다 (검수 2026-12-03)
      if (cur.an?.ring && cur.an.ring !== k) {
        tb.S = Object.fromEntries(Object.entries(tb.S || {}).map(([x, o]) => { const ed = Array.isArray(o?.ed) ? o.ed : []; return [x, { ...o, blue: ed.includes('blue') ? o.blue : '', red: ed.includes('red') ? o.red : '' }]; }));
        if (tb.concl) { const ed = Array.isArray(tb.concl.ed) ? tb.concl.ed : []; tb.concl = { ...tb.concl, ...Object.fromEntries(['good', 'bad', 'key'].filter((x) => !ed.includes(x)).map((x) => [x, ''])) }; }
        tb.ai = {};
      }
      const same = cur.an?.ring === k, facts = Object.fromEntries(Object.entries(r.an.facts || {}).map(([x, f]) => [x, { ...f, sum: f.sum?.length || !same ? f.sum || [] : cur.an?.facts?.[x]?.sum || [] }]));
      put({ ...cur, an: { ...r.an, facts, obLine: r.an.obLine || (same ? cur.an?.obLine || '' : ''), ring: k, rt: '' }, kt: mergeKt(cur.kt, cur.ktGone, r.kt), tb });
      for (const x of [...ran]) if (x.startsWith(taskId + ':') && x !== taskId + ':' + k) ran.delete(x); // 작전지역을 A → B → A 로 되돌려도 다시 돈다
    } catch { if (seq.current === my) setWhy(WHY.down); } finally { if (seq.current === my) { running.current = false; setBusy(false); } }
  };
  useEffect(() => {
    // 저장된 분석이 이 작전지역 것이고 표 행 모양 (rv) 도 지금 것이면 다시 돌리지 않는다
    if (!active || !editable || !taskId || !key || (v?.an?.ring === key && v.an.rv === ROWS_V) || ran.has(taskId + ':' + key)) return;
    ran.add(taskId + ':' + key);
    run();
  }, [active, editable, taskId, key, v?.an?.ring]); // eslint-disable-line react-hooks/exhaustive-deps
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; seq.current++; }; }, []);

  // ── 사내 AI (server hq/terrainDraft.js) — 차례로 하나씩: 메모 → 행 · 관측·사계 · 은폐·엄폐 · 장애물 · 중요지형지물 · 종합. 단추 없음 · 실패해도 알림 없음 (칸이 빈 채로 남는다)
  const pumping = useRef(false), again = useRef(false);
  const anOk = (cur) => (cur?.an && (!ringKeyOf(live.current.ring) || !cur.an.ring || cur.an.ring === ringKeyOf(live.current.ring)) ? cur.an : null);
  const jobs = {
    memo: (cur) => {
      if (Number(cur.tb?.mig) >= MIG_V) return null;
      const has = ['obs', 'cover', 'obst', 'key'].some((f) => filled(cur[f]));
      if (!has && !filled(cur.sum)) return null;
      const done = (r) => {
        const c0 = live.current.v || {}, redo = Number(c0.tb?.mig) > 0;
        // 옛 규칙으로 옮긴 행 (이름뿐인 빈 행 · 한 문장을 쪼개 뜻이 바뀐 행) 은 걷고 다시 옮긴다 — 교관이 고친 행은 그대로 (검수 2026-12-03)
        const stale = (x) => redo && x.src === 'ord' && !(Array.isArray(x.ed) ? x.ed.length : x.ed);
        const c = redo ? { ...c0, kt: (c0.kt || []).filter((x) => !stale(x)), tb: { ...(c0.tb || {}), ...Object.fromEntries(TB_TABS.map((t) => [t, { gone: c0.tb?.[t]?.gone || [], rows: (c0.tb?.[t]?.rows || []).filter((x) => !stale(x)) }])) } } : c0, tb = { ...(c.tb || {}) };
        for (const t of TB_TABS) { const add = (r.rows?.[t] || []).filter((x) => !(tb[t]?.rows || []).some((y) => y.id === x.id)); if (add.length) tb[t] = { gone: tb[t]?.gone || [], rows: [...(tb[t]?.rows || []), ...add] }; }
        const addK = (r.rows?.K || []).filter((x) => !(c.kt || []).some((y) => y.id === x.id)).map((x) => ({ ...x, mgrs: mgrsOf(x.ll) })); // 통제 접근로는 접근로에 맞출 때 잰다 (an.rt 를 비워 다시 맞추게 — AvenueTab)
        // 행으로 못 나눈 글 · 「종합」 메모는 지형 평가 결론의 넷째 줄 (「명령서」) 로 — 잃지 않는다
        const etc = [c.sum, r.rest].map((x) => String(x || '').trim()).filter(Boolean).join('\n');
        put({ ...c, ...(c.an && addK.some((x) => x.ll) ? { an: { ...c.an, rt: '' } } : {}), kt: [...(c.kt || []), ...addK], tb: { ...tb, mig: MIG_V, ...(r.ord && Object.keys(r.ord).length ? { ord: r.ord } : {}), concl: { ...(tb.concl || {}), etc: filled(tb.concl?.etc) ? tb.concl.etc : etc } } });
      };
      return has ? { body: { kind: 'memo', ring: live.current.ring || undefined }, done } : { local: () => done({ rows: {}, rest: '' }) };
    },
    ...Object.fromEntries(TB_TABS.map((t) => [t, (cur) => {
      const rows = tbRows(cur, t, anOk(cur));
      if (!needCells(rows)) return null;
      const list = numbered(t, rows).filter((x) => hasBasis(x.row)), ids = Object.fromEntries(list.map((x) => [x.num, x.row.id]));
      return { stamp: rowsStamp(rows.filter(hasBasis)), body: { kind: t, rows: list.map((x) => ({ n: x.num, loc: [x.row.loc, x.row.out ? '(작전지역 밖)' : ''].filter(Boolean).join(' '), an: x.row.an })) },
        done: (r) => { const c = live.current.v || {}, cells = Object.fromEntries(Object.entries(r.cells || {}).filter(([n]) => ids[n]).map(([n, x]) => [ids[n], x])); put({ ...c, tb: { ...(c.tb || {}), [t]: { gone: c.tb?.[t]?.gone || [], rows: fillCells(c.tb?.[t]?.rows || [], cells) } } }); } };
    }])),
    K: (cur) => {
      const rows = cur.kt || [];
      if (!rows.length || !needCells(rows, KT_LLM)) return null;
      const ids = Object.fromEntries(rows.map((r, i) => ['K' + (i + 1), r.id]));
      return { stamp: rowsStamp(rows.filter(hasBasis), ['note', 'ctl']), body: { kind: 'K', rows: rows.map((r, i) => ({ n: 'K' + (i + 1), loc: [fixHill(r.name), r.out ? '(작전지역 밖)' : ''].filter(Boolean).join(' '), an: [r.note, r.note && r.ctl ? `2 km 안 접근로 ${r.ctl}` : ''].filter(Boolean).join(' · ') })).filter((r) => r.an) },
        done: (r) => { const c = live.current.v || {}, cells = Object.fromEntries(Object.entries(r.cells || {}).filter(([n]) => ids[n]).map(([n, x]) => [ids[n], x])); put({ ...c, kt: fillCells(c.kt || [], cells, KT_LLM) }); } };
    },
    S: (cur) => {
      const rows = sumRows(cur, anOk(cur)), cc = cur.tb?.concl || {}, ced = Array.isArray(cc.ed) ? cc.ed : [];
      if (!rows.some((r) => filled(r.fact))) return null;
      // 종합은 핵심 사실이 바뀌면 다시 쓴다 (전에는 한 번 채워지면 사실이 바뀌어도 그대로 — 작전지역을 바꾼 뒤 옛 수치 · 지명이 결론에 남았다 · 검수 2026-12-03). 교관이 고친 칸 (ed) 은 그대로 둔다
      const stamp = rowsStamp(rows, ['fact']), was = cur.tb?.ai?.S, redo = !!was && was !== stamp;
      const needRow = rows.some((r) => filled(r.fact) && ['blue', 'red'].some((f) => !r.ed.includes(f) && (redo || !filled(r[f]))));
      const needConcl = ['good', 'bad', 'key'].some((f) => !ced.includes(f) && (redo || !filled(cc[f])));
      if (!needRow && !needConcl) return null;
      return { stamp, body: { kind: 'S', rows: rows.map((r) => ({ n: r.id, an: r.fact })) },
        done: (r) => {
          const c = live.current.v || {}, S = { ...(c.tb?.S || {}) }, facts = sumRows(c, anOk(c));
          for (const k of S_KEYS) { const o = S[k] || {}, ed = Array.isArray(o.ed) ? o.ed : [], x = r.cells?.[k] || {}; if (!filled(facts.find((y) => y.id === k)?.fact)) continue; S[k] = { ...o, blue: ed.includes('blue') || (!redo && filled(o.blue)) ? o.blue || '' : x.blue || '', red: ed.includes('red') || (!redo && filled(o.red)) ? o.red || '' : x.red || '' }; }
          const o = c.tb?.concl || {}, ed = Array.isArray(o.ed) ? o.ed : [], concl = { ...o };
          for (const f of ['good', 'bad', 'key']) if (!ed.includes(f) && (redo || !filled(o[f]))) concl[f] = r.concl?.[f] || (redo ? '' : o[f] || '');
          put({ ...c, tb: { ...(c.tb || {}), S, concl } });
        } };
    }
  };
  const pass = async () => {
    for (const kind of ['memo', ...TB_TABS, 'K', 'S']) {
      const L = live.current;
      if (!alive.current || !L.active || !L.editable || L.busy || running.current) return;
      // 접근로 (기준 유형) 를 받는 동안은 접근로 행이 드는 표 (관측 · 은폐 · 장애물 · 중요지형지물 · 종합) 를 기다린다 — 명령서 서술 옮기기는 접근로와 무관하니 먼저 한다
      if (kind !== 'memo' && hold?.current) return;
      // 종합은 접근로를 모두 받은 뒤에 한 번 (유형이 하나 끝날 때마다 「접근로」 행의 핵심 사실이 바뀌어 여러 번 불렸다)
      if (kind === 'S' && holdS?.current) return;
      const cur = L.v || {}, job = jobs[kind](cur);
      if (aiDown.has(taskId + ':' + (cur.an?.v || 0))) return;
      if (!job) continue;
      if (job.local) { job.local(); continue; }
      // 이 분석에 대해 AI 가 이미 한 번 채운 표 (tb.ai — 저장된다) 는 화면을 다시 열어도 또 부르지 않는다 (빈 칸은 「근거 없음」 으로 남긴 것) — 새로고침으로 다시 분석하면 다시
      const stamp = job.stamp || 1, id = `${taskId}:${cur.an?.v || 0}:${stamp}:${kind}`;
      if (kind !== 'memo' && cur.tb?.ai?.[kind] === stamp) continue;
      if (drafted.has(id)) continue;
      drafted.add(id);
      setDraft((d) => ({ ...d, [kind]: true }));
      try { const r = await api.post(`/tasks/${taskId}/terrain/draft`, job.body); if (alive.current) { job.done(r); if (kind !== 'memo') { const c = live.current.v || {}; put({ ...c, tb: { ...(c.tb || {}), ai: { ...(c.tb?.ai || {}), [kind]: stamp } } }); } } }
      catch (e) { if (/사내 AI 서버|연결/.test(String(e?.message || ''))) { aiDown.add(taskId + ':' + (cur.an?.v || 0)); return; } /* AI 가 꺼져 있다 — 나머지도 부르지 않는다 (칸은 빈 채로 · 알림 없음) */ }
      finally { if (alive.current) setDraft((d) => ({ ...d, [kind]: false })); }
    }
  };
  const pump = async () => {
    if (pumping.current) { again.current = true; return; }
    pumping.current = true;
    try { do { again.current = false; await pass(); } while (again.current && alive.current); } finally { pumping.current = false; }
  };
  const memoKey = ['obs', 'cover', 'obst', 'key', 'sum'].map((f) => String(v?.[f] || '').length).join('.');
  // 표의 재료 (행의 분석 글 · 종합의 핵심 사실) 가 바뀌면 그 표의 AI 칸을 채우러 다시 깨운다
  const matKey = [...TB_TABS.map((t) => rowsStamp((v?.tb?.[t]?.rows || []).filter(hasBasis))), rowsStamp((v?.kt || []).filter(hasBasis), ['note', 'ctl']), (v?.av?.rows || []).length].join('.');
  useEffect(() => {
    if (!active || !editable || !taskId || busy) return;
    // 분석이 곧 돌 참이면 (작전지역은 있는데 이 작전지역의 표 행이 아직 없다) 그 뒤에 — 분석이 끝나면 busy 가 풀리며 다시 온다
    if (running.current || (key && !(v?.an?.ring === key && v.an.rv === ROWS_V) && !why && !ran.has(taskId + ':' + key))) return;
    pump();
  }, [active, editable, taskId, busy, v?.an?.v, v?.an?.rt, memoKey, v?.tb?.mig, why, matKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // 관측 그림 (아군 관측 · 적 관측 · 사계) 은 관측소 행이 바뀌면 다시 받는다 — 단추 없이 (입력이 1.5초 멈춘 뒤 한 번). 지도의 OP 표식 전부가 가시권을 만든다 (검수 2026-12-03 「관측소를 바꿔도 가시권이 다시 계산되지 않음」)
  const okNow = obsKey(obsPts(v));
  useEffect(() => {
    if (!active || !editable || !taskId || busy || !key || v?.an?.ring !== key || !okNow || okNow === (v.an.ok || '') || observed.has(taskId + ':' + key + ':' + okNow)) return undefined;
    const t = setTimeout(async () => {
      observed.add(taskId + ':' + key + ':' + okNow);
      try {
        const r = await api.post(`/tasks/${taskId}/terrain/observe`, { ring: live.current.ring, ops: obsPts(live.current.v).slice(0, 24) });
        const c = live.current.v || {};
        if (alive.current && r.ok && c.an && c.an.ring === key) put({ ...c, an: { ...c.an, ov: r.ov, ok: r.key, heat: { ...Object.fromEntries(Object.entries(c.an.heat || {}).filter(([x]) => !['O', 'Or', 'F'].includes(x))), ...r.heat } } });
      } catch { /* 지형분석 서버가 꺼져 있다 — 전의 그림 그대로 */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [active, editable, taskId, busy, key, v?.an?.ring, v?.an?.ok, okNow]); // eslint-disable-line react-hooks/exhaustive-deps

  // 저장된 분석이 지금 작전지역 것이 아니면 (작전지역을 고친 뒤 · 새 분석이 실패했을 때) 히트맵 · 분석이 만든 행 · 표식을 보이지 않는다 — 옛 작전지역의 결과가 새 작전지역 위에 남지 않게.
  //   교관이 고친 중요지형지물 표 (v.kt) · 손으로 넣은 행은 그대로. 패널 · 지도 · 범례 모두 v.an 대신 이 an 을 쓴다
  const an = v?.an && (!key || !v.an.ring || v.an.ring === key) ? v.an : null;
  return {
    an, ring: key ? ring : null,
    fresh: !!key && v?.an?.ring === key && v.an.rv === ROWS_V, // 지금 작전지역 · 지금 행 모양의 분석이 있다 (접근로 분석은 이 뒤에 — AvenueTab)
    oView: an?.heat?.[oView] ? oView : 'O', setOView, oViews: ['O', 'Or', 'F'].filter((k) => an?.heat?.[k]),
    tab, setTab: (k) => { setTab(k); setSel(null); }, sel, fly, busy, pick, setPick, draft,
    working: busy || Object.values(draft).some(Boolean), // 분석 중이거나 AI 가 칸을 채우는 중 — 새로고침 고리가 돈다
    select: (id, go) => { setSel(id); if (go) setFly((n) => n + 1); },
    put, cur: () => live.current.v || {}, kick: () => { if (live.current.active && live.current.editable && !live.current.busy) pump(); },
    note: !editable || busy ? '' : why || (!key ? WHY.noring : ''),
    refresh: editable && key ? run : null
  };
}

// ── 지도에 그리기 ──────────────────────────────────────────────────────────────────────────────
// 가독성 정리 (사용자 2026-12-03 「지형분석 폰트 정리, 디자인 정리, 가독성 얼릉 좀」 「지형분석 지도도 이상하게 나오는거 같고」 「제대로 식별되는 정보가 없어」):
//   이 지도에는 윤곽 · 고른 탭의 히트맵 (작전지역 모양으로 자른다) · 고른 탭의 번호 표식만. 구역 면 · 관심지역 · 통제수단 · 지명 점은 여기서 뺀다 (ProblemSheet 가 층을 넘기지 않는다).
//   윤곽 (사용자 2026-12-03 「아니 저 사각형은 뭐냐고」 — 각진 다섯 점 작전지역 선 하나만 굵게 그려 무엇인지 알 수 없었다):
//     굵은 실선 = 책임지역 (지경선을 따라가는 경계 — ipb_zones 의 auto-z-sector) · 가는 회색 점선 = 분석 범위 (작전지역 — 히트맵 · 분석이 본 넓이). 범례 띠가 둘의 이름을 말한다.
//     책임지역 도형이 없는 과제는 전처럼 작전지역이 굵은 실선.
//   표식은 이름 대신 번호 (K1 · OP1 · B1 · A1) — 표의 첫 칸과 같은 번호. 이름은 고른 표식만 작은 말풍선으로.
// 번호 표식의 정해진 색 (지도 · 표의 번호 조각 · 범례가 같이 쓴다 — 접근로 하위 탭 AvenueTab 도): 접근로 A 적색 (적 접근로 · 공격 과제의 아군 접근로는 cv 청색) · 애로지역 B 주황 · 관측소 후보 OP 초록 · 중요지형지물 K 갈색 · 은폐·엄폐 지점 C 파랑
//   옛 보라색 고정 경로 선은 없다 (사용자 2026-12-03 「접근로가 저게 맞냐? 왜 위에서 아래로 보라색 찍이냐」)
export const TA_COL = { route: '#D92D20', bn: '#C2410C', op: '#15803D', kt: '#B45309', cv: '#1D4ED8', ao: '#191F28', aoDash: '#6B7684' };
const COL = TA_COL;
const HEAT_SRC = 'pb-ta-heat', HEAT_LYR = 'pb-ta-heat-layer';
const GEO = [['pb-ta-ao', ['pb-ta-ao-casing', 'pb-ta-ao-line', 'pb-ta-ao-dash']], ['pb-ta-sec', ['pb-ta-sec-casing', 'pb-ta-sec-line']], ['pb-ta-route', ['pb-ta-route-casing', 'pb-ta-route-line']]];
const fc = (features) => ({ type: 'FeatureCollection', features });
const drawn = new WeakMap(); // map → { url } — 같은 그림을 다시 얹지 않는다
const moved = new WeakSet(); // 사용자가 손으로 옮기거나 확대한 지도 — 다시 맞추지 않는다

// 탭 → 히트맵 층과 남길 등급 (한 화면에 1종 · 2급 이하 · 불투명도 55 % 이하):
//   종합 · 장애물 = 통합장애물도 — 장애물 층에서 통행 불가 (NO-GO · 적 55 %) 와 통행 곤란 (SLOW-GO 고 · 주황 40 %) 만 · 나머지 등급은 투명
//   은폐·엄폐 = 비은폐 (적 50 %) · 취약은폐 (주황 35 %) 만 · 관측·사계 = 관측소 후보에서 보이는 곳 한 색 (그대로 · 55 %)
const HEAT_OF = { S: 'Ob', Ob: 'Ob', C: 'C', O: 'O' };
const KEEP = {
  // 접근로 선 (적색) 이 같은 붉은 면에 묻혀 따라갈 수 없었다 (검수 2026-12-03) → 면은 옅게 (통행 불가 40 % · 통행 곤란 30 % / 비은폐 36 % · 취약은폐 27 %), 선은 흰 테를 넓게 (draw)
  Ob: [[/NO-?GO/i, [205, 45, 45, 102], '통행 불가', /SLOW/i], [/SLOW-?GO\s*고/i, [240, 140, 45, 78], '통행 곤란']],
  C: [[/비은폐/, [220, 60, 55, 92], '비은폐'], [/취약은폐/, [240, 150, 45, 70], '취약은폐']]
};
const HEAT_TITLE = { S: '통합장애물도', Ob: '통합장애물도', C: '은폐·엄폐', O: '관측' };
export const O_VIEWS = { O: '아군 관측', Or: '적 관측', F: '사계' };
// 그림의 판: 관측 그림 (O · Or · F) 은 관측소 행이 바뀌면 따로 다시 받는다 (an.ov) · 나머지는 분석 시각 (an.v)
const heatVer = (an, k) => (['O', 'Or', 'F'].includes(k) && an?.ov ? an.ov : an?.v);
const rgbOf = (c) => { const m = String(c || '').match(/(\d+)\D+(\d+)\D+(\d+)/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
// 그 탭의 히트맵: { k (층), heat (저장된 범위 · 범례), cls (등급 줄이기 — 없으면 그대로), legend [{ color, label }] }
export function heatOf(an, tab, view = 'O') {
  const k = tab === 'O' && an?.heat?.[view] ? view : HEAT_OF[tab], heat = k && an?.heat?.[k];
  if (!heat) return null;
  const keep = KEEP[k];
  if (!keep) return { k, heat, cls: null, legend: heat.legend || [], title: heat.title || HEAT_TITLE[tab] };
  const cands = (heat.legend || []).map((g) => ({ rgb: rgbOf(g.color), label: g.label })).filter((g) => g.rgb);
  const cls = cands.map((g) => { const hit = keep.find(([re, , , not]) => re.test(g.label) && !(not && not.test(g.label))); return { rgb: g.rgb, to: hit ? hit[1] : null }; });
  if (!cls.some((c) => c.to)) return { k, heat, cls: null, legend: heat.legend || [], title: HEAT_TITLE[tab] };
  return { k, heat, cls, title: HEAT_TITLE[tab], legend: keep.filter(([re, , , not]) => cands.some((g) => re.test(g.label) && !(not && not.test(g.label)))).map(([, to, label]) => ({ color: `rgba(${to[0]},${to[1]},${to[2]},${Math.max(0.5, to[3] / 255)})`, label })) };
}

// 히트맵 그림: 토큰으로 받아 작전지역 고리 모양으로 자르고 (사각형이 작전지역 밖으로 번지지 않게) 같은 캔버스에서 안 쓰는 등급을 투명하게 → blob 주소 — 과제 · 층 · 분석 시각 · 고리마다 한 번
//   그림은 EPSG:5186 사각형이다 (aetem 이 주는 bounds 는 그 사각형의 경위도 외접 상자) → 작전지역 고리를 5186 좌표로 옮겨 그림 위에 놓고, 지도에는 사각형의 네 모서리에 편다 (shared/tm.js — 경위도 사각형에 그대로 펴면 모서리에서 100 m 넘게 어긋난다)
export const heatRect = (heat) => (Array.isArray(heat?.r) && heat.r.length === 4 ? heat.r : tmRectOf(heat?.b));
async function clipPng(blob, rect, ring, cls) {
  if ((!ring || ring.length < 3) && !cls) return URL.createObjectURL(blob);
  const img = await createImageBitmap(blob);
  // 작은 그림 (수백 픽셀) 을 그대로 자르면 가장자리가 계단 진다 — 정수배로 키운 뒤 (보간 없이) 자른다
  const k = Math.max(1, Math.min(8, Math.floor(1600 / Math.max(img.width, img.height))));
  const cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k;
  const ctx = cv.getContext('2d', { willReadFrequently: !!cls });
  ctx.imageSmoothingEnabled = false;
  if (ring && ring.length >= 3) {
    ctx.beginPath();
    ring.forEach((p, i) => { const [fx, fy] = tmFrac(rect, p[0], p[1]), x = fx * cv.width, y = fy * cv.height; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath(); ctx.clip();
  }
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  if (cls) {
    // 픽셀마다 가장 가까운 범례 색의 등급으로 — 남길 등급은 우리 색 · 투명도로, 나머지는 투명
    const im = ctx.getImageData(0, 0, cv.width, cv.height), d = im.data, memo = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 16) { d[i + 3] = 0; continue; }
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      let to = memo.get(key);
      if (to === undefined) {
        let best = null, bd = Infinity;
        for (const c of cls) { const dd = (c.rgb[0] - d[i]) ** 2 + (c.rgb[1] - d[i + 1]) ** 2 + (c.rgb[2] - d[i + 2]) ** 2; if (dd < bd) { bd = dd; best = c; } }
        to = best?.to || null; memo.set(key, to);
      }
      if (!to) { d[i + 3] = 0; continue; }
      d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; d[i + 3] = to[3];
    }
    ctx.putImageData(im, 0, 0);
  }
  const out = await new Promise((res) => cv.toBlob(res, 'image/png'));
  return out ? URL.createObjectURL(out) : URL.createObjectURL(blob);
}
// blob 주소는 층마다 지금 것 하나만 쥔다 — 새 분석 · 새 작전지역의 그림이 오면 옛 주소를 푼다 (1차 검수 지적 「blob 주소 해제 안 함」). 지도가 새 그림으로 바꿔 건 뒤에 풀리게 조금 기다린다
const heatUrls = new Map();
const heatUrl = (taskId, h, ver, ring) => {
  const slot = taskId + ':' + h.k + ':' + (h.cls ? 'c' : 'r'), id = slot + ':' + ver + ':' + ringKeyOf(ring), rect = heatRect(h.heat);
  if (!rect) return Promise.resolve(null);
  if (!heatUrls.has(id)) {
    for (const [old, p] of [...heatUrls]) if (old.startsWith(slot + ':')) { heatUrls.delete(old); p.then((u) => { if (u) setTimeout(() => URL.revokeObjectURL(u), 8000); }); }
    heatUrls.set(id, fetch(`/api/tasks/${taskId}/terrain/heat/${h.k}?v=${ver}`, { headers: getToken() ? { authorization: 'Bearer ' + getToken() } : {} })
      .then((r) => { if (!r.ok) throw new Error('heat ' + r.status); return r.blob(); }).then((bl) => clipPng(bl, rect, ring, h.cls)).catch(() => { heatUrls.delete(id); return null; }));
  }
  return heatUrls.get(id);
};

function clear(map) {
  try {
    for (const [src, lyrs] of GEO) { for (const id of lyrs) if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(src)) map.removeSource(src); }
    if (map.getLayer(HEAT_LYR)) map.removeLayer(HEAT_LYR);
    if (map.getSource(HEAT_SRC)) map.removeSource(HEAT_SRC);
  } catch { /* 지도가 먼저 걷혔다 */ }
  drawn.delete(map);
}
const okRing = (r) => Array.isArray(r) && r.length >= 3;
// 작전지역 (분석 범위) 이 책임지역과 사실상 같은 선인가 — 꼭짓점이 모두 책임지역 경계에서 150 m 안. 같으면 점선과 그 범례를 따로 보이지 않는다 (굵은 선 밑에 깔려 보이지 않는 선을 범례가 말하지 않게)
export const sameRing = (ring, sector) => okRing(ring) && okRing(sector) && ring.every((p) => kmToLine(p, [...sector, sector[0]]) < 0.15);
const lineOf = (r) => (okRing(r) ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [...r, r[0]] }, properties: {} }] : []);
// 소스 · 레이어를 (없으면) 얹고 자료를 넣는다 — 스타일이 다시 깔리면 (styledata) 또 불려도 이미 있는 것은 건드리지 않는다
//   아래부터: 히트맵 → 접근로 선 → 분석 범위 (작전지역) → 책임지역
function draw(map, an, tab, url, ring, sector, h, routes = [], routeCol = COL.route) {
  try {
    const sec = okRing(sector), same = sec && sameRing(ring, sector);
    const data = {
      'pb-ta-ao': fc(lineOf(ring)), 'pb-ta-sec': fc(lineOf(sector)),
      // 접근로: 접근로 하위 탭의 기준 유형 (기계화 — 없으면 접근로가 있는 첫 유형) 의 선을 가늘게 (작전지역 안 구간은 진하게) — 표의 「A1 …」 행 · 「통제 A1」 이 가리키는 그 선이다.
      //   aetem 이 지역에 미리 계산해 둔 옛 고정 경로는 그리지 않는다 (사용자 2026-12-03 「접근로가 저게 맞냐? 왜 위에서 아래로 보라색 찍이냐」 「기준이 어디야?」)
      'pb-ta-route': fc(routes.flatMap((r) => [{ type: 'Feature', geometry: { type: 'LineString', coordinates: r.pts }, properties: { k: 'out' } }, ...(okRing(sector || ring) ? clipToRing(r.pts, sector || ring).runs : []).map((c) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: { k: 'in' } }))]))
    };
    for (const [src] of GEO) { const s = map.getSource(src); if (!s) map.addSource(src, { type: 'geojson', data: data[src] }); else s.setData(data[src]); }
    const inside = ['==', ['get', 'k'], 'in'], round = { 'line-cap': 'round', 'line-join': 'round' };
    // 흰 테를 넓게 (안 구간 9 · 밖 6) — 붉은 히트맵 위에서도 선이 끊기지 않고 따라가진다
    if (!map.getLayer('pb-ta-route-casing')) map.addLayer({ id: 'pb-ta-route-casing', type: 'line', source: 'pb-ta-route', layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': ['case', inside, 9, 6], 'line-opacity': ['case', inside, 1, 0.85] } });
    if (!map.getLayer('pb-ta-route-line')) map.addLayer({ id: 'pb-ta-route-line', type: 'line', source: 'pb-ta-route', layout: round, paint: { 'line-color': routeCol, 'line-width': ['case', inside, 4.5, 2.5], 'line-opacity': ['case', inside, 1, 0.7] } });
    if (!map.getLayer('pb-ta-ao-casing')) map.addLayer({ id: 'pb-ta-ao-casing', type: 'line', source: 'pb-ta-ao', layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': 5, 'line-opacity': 0.85 } });
    if (!map.getLayer('pb-ta-ao-line')) map.addLayer({ id: 'pb-ta-ao-line', type: 'line', source: 'pb-ta-ao', layout: round, paint: { 'line-color': COL.ao, 'line-width': 2.5 } });
    if (!map.getLayer('pb-ta-ao-dash')) map.addLayer({ id: 'pb-ta-ao-dash', type: 'line', source: 'pb-ta-ao', paint: { 'line-color': COL.aoDash, 'line-width': 1.5, 'line-dasharray': [3, 2.5] } });
    if (!map.getLayer('pb-ta-sec-casing')) map.addLayer({ id: 'pb-ta-sec-casing', type: 'line', source: 'pb-ta-sec', layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': 5.5, 'line-opacity': 0.85 } });
    if (!map.getLayer('pb-ta-sec-line')) map.addLayer({ id: 'pb-ta-sec-line', type: 'line', source: 'pb-ta-sec', layout: round, paint: { 'line-color': COL.ao, 'line-width': 2.5 } });
    // 책임지역이 있으면 작전지역은 가는 점선 · 없으면 굵은 실선
    for (const [id, on] of [['pb-ta-ao-casing', !sec], ['pb-ta-ao-line', !sec], ['pb-ta-ao-dash', sec && !same]]) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    // 히트맵: 그림이 바뀌면 source 를 새로 만든다 (maplibre 는 같은 자리의 그림 갱신을 화면에 반영하지 못한다) · 선 아래에 깐다 · nearest · 등급을 줄인 그림은 색에 투명도가 들어 있다
    const b = url && h ? heatRect(h.heat) : null, was = drawn.get(map) || {}; // b = 그림의 5186 사각형 → 네 모서리
    if (!b) {
      if (map.getLayer(HEAT_LYR)) map.removeLayer(HEAT_LYR);
      if (map.getSource(HEAT_SRC)) map.removeSource(HEAT_SRC);
    } else if (was.url !== url || !map.getSource(HEAT_SRC) || !map.getLayer(HEAT_LYR)) {
      if (map.getLayer(HEAT_LYR)) map.removeLayer(HEAT_LYR);
      if (map.getSource(HEAT_SRC)) map.removeSource(HEAT_SRC);
      map.addSource(HEAT_SRC, { type: 'image', url, coordinates: tmQuad(b) });
      map.addLayer({ id: HEAT_LYR, type: 'raster', source: HEAT_SRC, paint: { 'raster-opacity': h.cls ? 1 : 0.55, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, 'pb-ta-route-casing');
    }
    drawn.set(map, { url: b ? url : null });
  } catch { /* 스타일을 아직 읽는 중 — styledata 에서 다시 */ }
}

// 번호 표식 (DOM — 지도 글꼴 없이도 나온다). 뿌리 = 진짜 자리 (크기 0) · 그 안에 번호 조각 (겹치면 옆으로 비켜 놓고 진짜 자리에 작은 점) · 고른 것만 이름 말풍선
//   모양: 중요지형지물 ▲K1 (갈색 알약) · 관측소 후보 OP1 (초록) · 애로지역 B1 (주황) · 접근로 A1 (보라). 높이 26 · 흰 테 2 (halo)
const CHIP_H = 26;
const chipW = (text) => Math.max(CHIP_H, 14 + [...text].reduce((w, c) => w + (c === '▲' ? 11 : /[\d+.]/.test(c) ? 7.5 : /[가-힣]/.test(c) ? 12.5 : 9), 0));
//   it.hollow = 속 빈 조각 (흰 바탕 · 색 테 — 적 출발 부대 E · 하차 · 진입 · 이탈) · it.small = 작은 조각 (높이 22 — 시간 눈금 · 진입 · 이탈) · it.dim = 흐리게 · it.off = [x, y] 진짜 자리에서 비켜 놓기
export function markEl(it, on) {
  const root = document.createElement('div');
  root.style.cssText = 'width:0;height:0;';
  const dot = document.createElement('i');
  dot.style.cssText = `position:absolute;left:-4px;top:-4px;width:8px;height:8px;box-sizing:border-box;border-radius:50%;background:${it.color};border:1.5px solid #FFFFFF;display:none;`;
  const chip = document.createElement(it.click ? 'button' : 'div');
  if (it.click) { chip.type = 'button'; chip.setAttribute('aria-label', it.text.replace('▲', '') + (it.name ? ' ' + it.name : '')); chip.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  const H = it.small ? 22 : CHIP_H;
  chip.style.cssText = `position:absolute;left:0;top:0;transform:translate(-50%,-50%);box-sizing:border-box;height:${H}px;min-width:${H}px;width:${chipW(it.text) - (it.small ? 4 : 0)}px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:999px;`
    + `font:700 13px/1 Pretendard,'Malgun Gothic',sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;color:${it.hollow ? it.color : '#FFFFFF'};background:${it.hollow ? '#FFFFFF' : it.color};border:2px solid ${it.hollow ? it.color : '#FFFFFF'};`
    + `box-shadow:0 1px 4px rgba(0,0,0,0.45)${on ? `,0 0 0 3px ${it.color}` : ''};opacity:${it.dim ? 0.5 : 1};cursor:${it.click ? 'pointer' : 'default'};`;
  if (on) chip.style.transform += ' scale(1.15)';
  chip.textContent = it.text;
  root.append(dot, chip);
  if (on && it.name && it.tip !== false) {
    const tip = document.createElement('div');
    tip.style.cssText = `position:absolute;left:50%;bottom:${CHIP_H + 6}px;transform:translateX(-50%);max-width:220px;padding:4px 8px;border-radius:8px;background:#191F28;color:#FFFFFF;font:600 12px/1.3 Pretendard,'Malgun Gothic',sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.35);pointer-events:none;`;
    tip.textContent = it.name;
    chip.style.overflow = 'visible'; chip.append(tip);
  }
  return { root, chip, dot };
}
// 겹치는 번호 조각을 비켜 놓는다 (지도가 움직일 때마다): 앞에 놓인 것과 닿으면 위 · 아래 · 옆 자리 가운데 처음 비는 곳으로
const SLOTS = [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -2], [0, 2], [2, 0], [-2, 0]];
export function spread(map, list) {
  const placed = [];
  // 비켜 놓을 자리는 지도 안쪽에서 먼저 찾는다 (가장자리의 눈금 띠 · 단추 밑으로 밀려 조각이 가려졌다 — 검수 2026-12-03 「OP5 가 지도 아래 가장자리에 걸려 잘림」)
  let W = 0, H = 0; try { const c = map.getContainer(); W = c.clientWidth; H = c.clientHeight; } catch { /* 크기를 모르면 가리지 않는다 */ }
  for (const m of list) {
    let p; try { p = map.project(m.it.ll); } catch { return; }
    if (m.it.off) p = { x: p.x + m.it.off[0], y: p.y + m.it.off[1] };
    const w = chipW(m.it.text);
    const free = (x, y) => !placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 3 && Math.abs(q.y - y) < CHIP_H + 3);
    const inside = (x, y) => !W || (x > w / 2 + 26 && x < W - w / 2 - 26 && y > CHIP_H / 2 + 26 && y < H - CHIP_H / 2 - 26);
    const at = ([dx, dy]) => [p.x + dx * (w + 4), p.y + dy * (CHIP_H + 4)];
    const s = (inside(p.x, p.y) && SLOTS.find((q) => free(...at(q)) && inside(...at(q)))) || SLOTS.find((q) => free(...at(q))) || SLOTS[0];
    const ox = s[0] * (w + 4) + (m.it.off?.[0] || 0), oy = s[1] * (CHIP_H + 4) + (m.it.off?.[1] || 0);
    placed.push({ x: p.x + s[0] * (w + 4), y: p.y + s[1] * (CHIP_H + 4), w });
    m.chip.style.transform = `translate(-50%,-50%) translate(${ox}px,${oy}px)` + (m.on ? ' scale(1.15)' : '');
    m.dot.style.display = s[0] || s[1] ? 'block' : 'none'; // 진짜 자리의 작은 점은 겹쳐서 비켜 놓았을 때만 (일부러 띄워 놓은 조각 — 진입 · 이탈 · H+n — 의 자리에는 지도에 이미 고리 · 점이 있다)
  }
}
// 지형분석 지도에 깔 접근로 = 접근로 하위 탭의 기준 유형 [{ n: 'A1', name, pts }] (도형을 아직 못 받았으면 빈 목록)
export const taRoutes = (a) => (a?.av?.rt?.rows || []).map((r) => ({ n: r.id, name: `${r.name || ''} (${AV_NAME[r.t] || ''})`, pts: a.av.rt.geo?.[r.g]?.pts })).filter((r) => Array.isArray(r.pts) && r.pts.length >= 2);
const ROW_COL = { O: COL.op, C: COL.cv, Ob: COL.bn };
// 고른 탭의 표식 목록 — 번호는 표의 첫 칸과 같다 (shared numbered · 패널도 같은 함수를 쓴다)
//   종합 = 통합장애물도: K · B · 접근로 / 관측·사계: OP / 은폐·엄폐: 좌표가 있는 행 / 장애물: B / 중요지형지물: K · 접근로는 모든 탭에 선 + 번호
export function taMarks(a) {
  const an = a?.ta.an, tab = a?.ta.tab, v = a?.v || {}, out = [];
  if (!a) return out;
  if (tab === 'K' || tab === 'S') (v.kt || []).forEach((r, i) => { if (r.ll) out.push({ id: r.id, ll: r.ll, text: '▲K' + (i + 1), name: fixHill(r.name) || '중요지형지물 ' + (i + 1), color: COL.kt, click: true }); });
  for (const t of tab === 'S' ? ['Ob'] : TB_TABS.includes(tab) ? [tab] : [])
    for (const { row, num } of numbered(t, tbRows(v, t, an))) if (row.ll && row.k !== 'rt') out.push({ id: row.id, ll: row.ll, text: num, name: row.loc || num, color: ROW_COL[t], click: true });
  // 접근로 번호 (기준 유형의 A1 …): 작전지역 안 구간의 가운데 (없으면 선의 가운데) — 표의 접근로 행 (id rt1 …) 과 같은 번호 · 그 행이 있는 탭에서는 눌러 고른다
  for (const r of taRoutes(a)) {
    const runs = okRing(a.sector || a.ta.ring) ? clipToRing(r.pts, a.sector || a.ta.ring).runs : [], long = runs.reduce((b, x) => (x.length > (b?.length || 0) ? x : b), null) || r.pts;
    const id = 'rt' + String(r.n).replace(/^A/, '');
    out.push({ id, ll: long[Math.floor(long.length / 2)], text: r.n, name: r.name, color: a.av?.color || COL.route, click: TB_TABS.includes(tab) && tbRows(v, tab, an).some((x) => x.id === id) });
  }
  return out;
}

// TacMap 이 부른다. a = { taskId, v, ta, enemy?, sector? } (없으면 아무것도 안 그린다) · n = 지도가 새로 뜬 횟수 (다시 그리게) · full = 큰 지도 (아래에 탭 단추 묶음이 있어 여백을 더 둔다)
export function useTerrainMap(map, a, n, full = false) {
  const an = a?.ta.an || null, tab = a?.ta.tab, taskId = a?.taskId, ring = a?.ta.ring || null, rk = ringKeyOf(ring), sector = okRing(a?.sector) ? a.sector : null, sk = ringKeyOf(sector);
  const [url, setUrl] = useState(null);
  const h = heatOf(an, tab, a?.ta.oView), hk = h ? h.k + (h.cls ? 'c' : 'r') : '', hv = h ? heatVer(an, h.k) : 0;
  const routes = taRoutes(a), routeKey = routes.map((r) => r.n + r.pts.length + r.pts[0].join()).join('|');
  useEffect(() => {
    setUrl(null);
    if (!h) return undefined;
    let alive = true;
    heatUrl(taskId, h, hv, ring).then((u) => alive && setUrl(u));
    return () => { alive = false; };
  }, [taskId, hk, hv, rk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!map || !a) return undefined;
    const re = () => draw(map, an, tab, url, ring, sector, h, routes, a.av?.color);
    re();
    map.on('styledata', re);
    return () => { try { map.off('styledata', re); } catch { /* 지도가 먼저 걷혔다 */ } };
  }, [map, n, !!a, an, tab, url, rk, sk, routeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // 탭을 떠나거나 지도가 새로 뜨면 지운다
  useEffect(() => () => { if (map) clear(map); }, [map, n]);
  // 맞추기: 탭을 열 때 · 하위 탭을 바꿀 때 책임지역 + 작전지역이 여백을 두고 다 보이게 — 사용자가 손으로 옮기거나 확대한 뒤에는 다시 맞추지 않는다
  useEffect(() => {
    if (!map || !a) return undefined;
    const on = (e) => { if (e?.originalEvent) moved.add(map); };
    try { map.on('movestart', on); map.on('zoomstart', on); } catch { return undefined; }
    return () => { try { map.off('movestart', on); map.off('zoomstart', on); } catch { /* 지도가 먼저 걷혔다 */ } };
  }, [map, n, !!a]);
  const marks = taMarks(a);
  useEffect(() => {
    if (!map || !a || !ring || ring.length < 3) return undefined;
    const fit = () => {
      if (moved.has(map)) return;
      // 작전지역 밖 (관심지역) 에 있는 그 탭의 표식 (중요지형지물 · 관측소 후보) 도 화면 안에 들게
      //   작은 지도 (학생 문제지 반쪽 — 높이 300 px 아래) 에서는 책임지역 · 작전지역만 맞춘다 (밖의 표식까지 넣으면 작전지역이 손톱만 해진다) · 여백도 지도 크기에 맞춰 줄인다
      let w = 400, h = 400; try { const c = map.getContainer(); w = c.clientWidth || w; h = c.clientHeight || h; } catch { /* 기본값 */ }
      // 여백: 번호 조각 (높이 26 · 겹치면 한 칸 비켜 놓는다) 이 가장자리에서 잘리지 않게 (검수 2026-12-03 「OP5 가 지도 아래 가장자리에 걸려 반쯤 잘림」)
      const small = Math.min(w, h) < 300, side = Math.round(Math.max(24, Math.min(64, w * 0.12))), tb = Math.round(Math.max(28, Math.min(64, h * 0.16)));
      const pts = [...ring, ...(sector || []), ...(small ? [] : marks.filter((x) => x.click).map((x) => x.ll))];
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      try { map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { top: full ? 40 : tb, left: side, right: side, bottom: full ? 130 : tb }, duration: 0, maxZoom: 15 }); } catch { /* 지도가 아직 작다 */ }
    };
    fit();
    const t = setTimeout(fit, 600); // 지도 편집기가 처음 뜨면서 스스로 잡는 화면 뒤에 한 번 더
    return () => clearTimeout(t);
  }, [map, n, !!a, tab, rk, sk, full, marks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // 번호 표식
  const sel = a?.ta.sel, select = a?.ta.select, enemy = a?.enemy;
  const selRef = useRef(select); selRef.current = select;
  const markKey = marks.map((m) => m.id + m.text + m.ll.join()).join('|');
  useEffect(() => {
    if (!map || !a) return undefined;
    const list = [];
    try {
      for (const it of marks) {
        const on = it.id === sel, el = markEl(it, on);
        if (it.click) el.chip.addEventListener('click', (e) => { e.stopPropagation(); selRef.current?.(it.id, false); });
        if (on) el.root.style.zIndex = '3';
        list.push({ it, on, ...el, m: new maplibregl.Marker({ element: el.root, anchor: 'center' }).setLngLat(it.ll).addTo(map) });
      }
    } catch { /* 지도가 먼저 걷혔다 */ }
    const lay = () => spread(map, list);
    lay();
    try { map.on('move', lay); } catch { /* 지도가 먼저 걷혔다 */ }
    return () => { try { map.off('move', lay); } catch { /* 이미 없다 */ } for (const x of list) try { x.m.remove(); } catch { /* 이미 없다 */ } };
  }, [map, n, !!a, markKey, sel, tab, enemy?.[0], enemy?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  // 표에서 행을 고르면 그 자리로 (easeTo 400 ms)
  const flyN = a?.ta.fly;
  useEffect(() => {
    if (!map || !flyN || !sel) return;
    const it = marks.find((x) => x.id === sel);
    if (it?.ll) try { map.easeTo({ center: it.ll, duration: 400 }); } catch { /* 지도가 먼저 걷혔다 */ }
  }, [flyN]); // eslint-disable-line react-hooks/exhaustive-deps
}

// 범례 — 윤곽 두 가지 (책임지역 · 분석 범위) + 고른 탭의 히트맵 등급 + 그 탭에 실제로 보이는 표식.
//   strip: 지도 아래 한 줄 띠 (지도를 가리지 않는다 — 사용자 2026-12-03 가독 · styles.css .ta-legend) · rel: 큰 지도에서는 탭 단추 묶음 위 어두운 덩어리
export function TerrainLegend({ a, rel = false, strip = false }) {
  if (!a) return null;
  const an = a.ta.an, tab = a.ta.tab, h = heatOf(an, tab, a.ta.oView), marks = taMarks(a), has = (c) => marks.some((m) => m.color === c);
  // 지도에 위치가 없는 행 (좌표 없는 명령서 행 · 교관이 넣은 행) 은 표에서 속 빈 번호로 보인다 — 범례가 그 뜻을 말한다
  const noLL = tab === 'K' ? (a.v?.kt || []).some((r) => !r.ll) : TB_TABS.includes(tab) ? tbRows(a.v, tab, an).some((r) => r.k !== 'rt' && !r.ll) : false;
  const sec = okRing(a.sector), ring = okRing(a.ta.ring), same = sec && sameRing(a.ta.ring, a.sector);
  const routes = taRoutes(a), rc = a.av?.color || COL.route, rtName = AV_NAME[a.av?.rt?.t] || '';
  const chips = [
    has(COL.kt) && ['▲K', COL.kt, '중요지형지물'], has(COL.op) && ['OP', COL.op, '관측소'], has(COL.bn) && ['B', COL.bn, '애로지역'], marks.some((m) => m.color === COL.cv && !/^rt/.test(m.id)) && ['C', COL.cv, '은폐·엄폐 지점'],
    routes.length > 0 && ['A', rc, `${rtName} 접근로`]
  ].filter(Boolean);
  if (!h && !chips.length && !ring) return null;
  const ink = strip ? COL.ao : '#FFFFFF', sub = strip ? COL.aoDash : '#B0B8C1';
  const lineIcon = (dash) => <svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true" style={{ flex: 'none' }}><path d="M1 5h20" stroke={dash ? sub : ink} strokeWidth={dash ? 1.5 : 2.5} strokeDasharray={dash ? '4 3' : undefined} strokeLinecap="round" /></svg>;
  const body = <>
    {ring && sec && <span>{lineIcon(false)}우리 작전지역</span>}
    {ring && !same && <span>{lineIcon(sec)}{sec ? '분석 범위' : '우리 작전지역'}</span>}
    {h && h.legend.map((g, i) => <span key={i}><i aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: g.color, flex: 'none', border: strip ? '1px solid rgba(0,0,0,0.12)' : '1px solid rgba(255,255,255,0.35)', boxSizing: 'border-box' }} />{g.label}</span>)}
    {chips.map(([m, color, name]) => <span key={name}><i aria-hidden="true" className="ta-num" style={{ background: color }}>{m}</i>{name}</span>)}
    {routes.length > 0 && (sec || ring) && <span><svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true" style={{ flex: 'none' }}><path d="M1 5h11" stroke={rc} strokeWidth="4.5" strokeLinecap="round" /><path d="M16 5h9" stroke={rc} strokeWidth="2" strokeLinecap="round" opacity="0.7" /></svg>굵은 선 = 작전지역 안 구간</span>}
    {noLL && <span><i aria-hidden="true" className="ta-num hollow" style={{ color: ink === '#FFFFFF' ? COL.ao : sub, borderColor: ink === '#FFFFFF' ? COL.ao : sub }}>1</i>속 빈 번호 = 지도에 위치 없음</span>}
  </>;
  if (strip) return <div className="ta-legend" aria-label="지형분석 지도 범례">{body}</div>;
  return (
    <div className="ta-legend dark" aria-label="지형분석 지도 범례" style={rel ? undefined : { position: 'absolute', left: 8, bottom: 8, zIndex: 5, maxWidth: 'calc(100% - 132px)' }}>{body}</div>
  );
}
// 도는 고리 (글자 로딩 없음)
export const Spin = ({ size = 22, label = '지형분석 중', track = '#E5E8EB' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label} style={{ flex: 'none' }}><circle cx="12" cy="12" r="9" fill="none" stroke={track} strokeWidth="3" /><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#3182F6" strokeWidth="3" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" /></path></svg>
);
// 큰 지도 (크게 보기) 에는 오른쪽 패널이 없다 — 하위 탭은 지도 위 선택 상자 하나로 고른다 (팝업 안에 탭 줄을 두지 않는다 — 사용자 결정 · 어두운 띠 석 줄이 지도 아래를 덮었다 · 검수 2026-12-03)
export const MAP_SELECT = { height: 40, padding: '0 30px 0 12px', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', color: '#FFFFFF', appearance: 'none', WebkitAppearance: 'none',
  background: 'rgba(25,31,40,0.9) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 12 12\'%3E%3Cpath d=\'M2.5 4.5L6 8l3.5-3.5\' fill=\'none\' stroke=\'%23FFFFFF\' stroke-width=\'1.6\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3C/svg%3E") no-repeat right 10px center' };
export function TerrainMapTabs({ a, tabs = null }) {
  if (!a) return null;
  const list = tabs || TA_TABS;
  return (
    <>
      <select aria-label="지형분석 보기" value={a.ta.tab} onChange={(e) => a.ta.setTab(e.target.value)} style={MAP_SELECT}>{list.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      {a.ta.tab === 'O' && a.ta.oViews.length > 1 && <select aria-label="관측·사계 보기" value={a.ta.oView} onChange={(e) => a.ta.setOView(e.target.value)} style={MAP_SELECT}>{a.ta.oViews.map((k) => <option key={k} value={k}>{O_VIEWS[k]}</option>)}</select>}
    </>
  );
}
