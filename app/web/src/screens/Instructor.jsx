// 답안 평가 (Instructor / DefInstructor) — one submitted answer, graded with the task rubric.
//   which answer: ?sub=<id> (else the first 미채점 of the queue; the URL is then fixed to it so a reload stays on it)
//   blind: ?blind=1|0 (else localStorage 'mdmp.inst.blind', default 블라인드 — as the queue's 「블라인드 채점」 default)
//   header · 답안 이동: answer code · student (or 블라인드) · status · 제출 버전 고정 시각 · n / 전체 · ‹ › → prev / next answer
//   단계 tabs (rubric areas): the student's real answer per step, read-only; 3 방책수립 = the map with the student's
//     도/서식 (latest version per layer for the chosen 방책) + layer toggles, or the written 3단계 answer (「서술 보기」)
//   교관 펜 (펜 · 형광 · 메모 핀 · 지우개): on the map, the geo editor's 「교관 주석」 layer over 상급부대 투명도 + the student's
//     layers (map/GeoEditHost.jsx); on the text tabs a stylus / mouse draws over the answer lines (pen.js, a finger scrolls).
//     Saved in grade.annotations { geo:{shapes, layers}, text:{tab:[…]} }; memo pins numbered across the whole answer
//   단계별 소요시간 (stepTimes) · 「작성 과정 재생」 → player over the screen (history edits + 도/서식 / 전투편성 versions
//     in time order, the map as it was at each point)
//   루브릭: task.rubric areas (A+~F, 환산, 총점, 등급 · 합격 by computeGrade incl. 치명적 오류 → B- 상한), 공통 지표 6종,
//     치명적 오류 tags, 종합 코멘트, 학습자료 후보 · 2차 채점 요청 — autosaved (debounced PUT /submissions/:id/grade);
//     「평가 저장 · 다음 답안」 marks the grade done (all areas graded) and opens the next answer.
//   2차 채점: an answer whose 1차 grade asks for 2차 채점 opens, for another instructor, the 2차 grade (kind 'second').
//   AI 비교 (「AI 비교」 in the tab row): POST /submissions/:id/compare — the task's 답안지 ↔ this answer, item by item, by the
//     company LLM; the result (grade.ai) shows a verdict chip (일치 · 부분 · 누락 · 상이) + note next to each answer line and,
//     per rubric area, the AI-suggested 등급 with [확인] that copies it into the area's 등급 (the instructor can still change it).
//     No 답안지 → 「답안지가 없습니다 — 과제 출제 › 채점 기준 › 답안지 쓰기, 또는 답안 평가 › 모범답안」.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { register, AtkMap, DefMap } from './registry.jsx';
import GenInstructor from './gen/Instructor.jsx';
import GenDefInstructor from './gen/DefInstructor.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, HomeLink } from './common.jsx';
import { layerData } from './maps.jsx';
import { hqBundle } from '../data/hq.js';
import { hqOverlays } from '../map/geo.jsx';
import { LAYER_COLOR } from '../map/layers.js';
import { StrokeShape } from '../map/Strokes.jsx';
import { createPen } from '../map/pen.js';
import { api, hhmm, mdhm, getToken } from '../data/api.js';
import { computeGrade, GRADES, COMMON, RUBRIC_DEFAULT, LEVELS, answerItems } from '../../../shared/mdmp.js';
import { OrderPreviewBody } from './Order.jsx';

const TOOLS = [['펜', '#D22030', 'pen'], ['형광', '#FFCD80', 'hl'], ['메모 핀', '#194AA6', 'pin'], ['지우개', '#8B95A1', 'erase']];
const LAY = [['enemy', '적 방책'], ['friendly', '기동'], ['intel', '정보'], ['fire', '화력'], ['obstacle', '방호'], ['sustain', '지속지원'], ['c2', '지휘통제']];
const LAYER_NAME = Object.fromEntries(LAY);
const CHIP = { '완료': ['#DFF5EA', '#027648'], '채점 중': ['#FFE0B0', '#C24700'], '미채점': ['#F2F4F6', '#333D4B'], '2차 필요': ['#FFEEEE', '#8A1420'], '작성 중': ['#F2F4F6', '#333D4B'] };
// AI 비교 verdict chips
const VERDICT = { '일치': ['#DFF5EA', '#027648', '#3182F6'], '부분': ['#FFE0B0', '#C24700', '#ED6700'], '누락': ['#FFEEEE', '#8A1420', '#BC1B2A'], '상이': ['#E8E2F3', '#4A2E7A', '#6B4BA3'] };
// step-time bar segments (prototype order) ↔ stepTimes keys
const BARS = [['div#48', '1', 'rcv'], ['div#49', '2 임무분석', 'msn'], ['div#50', '3 방책수립', 'coa'], ['div#51', '4', 'war'], ['div#52', '5·6', 'dec'], ['div#53', '7 명령', 'ord']];
const BAR_BG = ['#3182F6', '#3182F6', '#1B64DA', '#027648', '#3182F6', '#3182F6'];
const STEP_LABEL = { rcv: '1단계 계획·명령수령', msn: '2단계 임무분석', coa: '3단계 방책수립', war: '4단계 방책분석', dec: '5·6단계 비교·승인', ord: '7단계 명령완성' };
const FIELD = {
  acts: '주요 활동', guide: '지휘관 최초 계획지침', tRecv: '시간사용계획', tH: '시간사용계획', wnoMission: '준비명령', wnoOrder: '준비명령',
  tasks: '과업 목록', must: '준수사항', mustNot: '금지사항', facts: '사실 및 가정', problem: '문제규정', who: '임무진술', when: '임무진술', where: '임무진술',
  what: '임무진술', why: '임무진술', guide2: '수정된 지휘관 계획지침', ccir: '최초 CCIR · EEFI',
  cp: '상대적 전투력', coas: '방책 목록', fw: '작전의 틀', cells: '작전의 틀',
  stage: '워게임 설정', coa: '워게임 설정', method: '방법 선택', enemyCoa: '워게임 설정', rows: '행동–대응–역대응', sync: '통합전투력운용도표', revised: '보완된 방책',
  pros: '장·단점', crit: '평가요소·가중치', recommend: '건의 방책', decision: '지휘관 결심', adjust: '조정·보완',
  situation: '1. 상황', mission: '2. 임무', keytasks: '주요과업', endstate: '최종상태', subTasks: '예하부대 과업', coord: '협조지시', sustain: '지속지원', c2: '지휘 및 통신', annex: '부록'
};
const FIELD_BY_STEP = { msn: { intent: '최초 지휘관 의도' }, coa: { concept: '작전개념' }, ord: { intent: '지휘관 의도', concept: '작전개념', fw: '작전의 틀' } };

const NA = '(미기재)';
const s = (x) => (typeof x === 'string' ? x.trim() : x == null ? '' : String(x));
const BLIND_KEY = 'mdmp.inst.blind';
const backupKey = (sid, kind) => `mdmp.grade.${sid}.${kind}`;
const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeJSON = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

// memo pins numbered 1… across the whole answer (the map's pins first — numbered by the editor —, then the text tabs in order)
function renumber(ann) {
  let n = (ann.geo?.shapes || []).filter((x) => x.pin).length;
  const num = (list) => (list || []).map((x) => (x.t === 'pin' ? { ...x, n: ++n } : x));
  const text = {};
  for (const k of Object.keys(ann.text || {}).sort((a, b) => a - b)) text[k] = num(ann.text[k]);
  return { ...ann, text };
}
const annCount = (ann) => (ann?.geo?.shapes || []).length + Object.values(ann?.text || {}).reduce((x, l) => x + (l || []).length, 0);

const coasOf = (sub) => {
  const c = sub.steps?.coa?.coas;
  const set = new Set(Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']);
  for (const o of sub.overlays || []) if (o.coa !== 'common') set.add(String(o.coa));
  return [...set].sort();
};
// the 방책 to show first: the approved one (「방책 n 승인」), else the war-gamed one, else 1
function mainCoa(sub) {
  const d = sub.steps?.dec || {};
  const m = s(d.decision).match(/방책\s*(\d)/) || s(d.recommend).match(/방책\s*(\d)/);
  return m ? m[1] : s(sub.steps?.war?.coa) || '1';
}

// ── the student's answer per tab (rubric area) as read-only lines [label, text] — shared answerItems: 학생 화면의 항목 이름
//    그대로 · AI 비교와 같은 항목 (교관 2026-10-30 「학생 답안과 다른 항목들이 왜 이리 많아 — 재기술 임무?」)
const PROD_STEPS = [[1], [2], [3], [4], [5, 6], [7]];
function stepLines(tab, sub, def) {
  const out = sub.outputs || {};
  const list = (PROD_STEPS[tab] || []).flatMap((n) => out[n] || []);
  const miss = list.filter((x) => !x.done).map((x) => x.name);
  const prod = ['산출물', `${list.length - miss.length} / ${list.length} 작성` + (miss.length ? ` · 미작성: ${miss.join(' · ')}` : ' · 모두 작성')];
  return [prod, ...answerItems(sub.steps || {}, coasOf(sub), def).filter((x) => x.tab === tab).map((x) => [x.label, x.text || NA])];
}

// ── 작성 과정: start, step edits (history), 도/서식 · 전투편성 versions, submit — in time order
function buildEvents(sub) {
  const ev = [];
  if (sub.startedAt) ev.push({ at: sub.startedAt, kind: 'start', label: '작성 시작' });
  for (const h of sub.history || []) {
    const names = [...new Set((h.fields || []).map((f) => FIELD_BY_STEP[h.key]?.[f] || FIELD[f] || f))];
    ev.push({ at: h.at, kind: 'edit', step: h.key, label: `${STEP_LABEL[h.key] || h.key} · ${names.join(' · ') || '입력'} 수정` });
  }
  for (const o of sub.overlays || []) ev.push({ at: o.createdAt, kind: 'overlay', step: 'coa', overlay: o, label: `도/서식 「${LAYER_NAME[o.layer] || o.layer}」 v${o.version} 저장 · ${o.coa === 'common' ? '공통' : '방책 ' + o.coa} · 객체 ${(o.strokes || []).length}` });
  for (const g of sub.orgs || []) ev.push({ at: g.createdAt, kind: 'org', step: 'coa', label: `전투편성 v${g.version} 저장 · 방책 ${g.coa} · 부대 ${(g.units || []).length}` });
  if (sub.submittedAt) ev.push({ at: sub.submittedAt, kind: 'submit', label: '교관에게 제출 · 버전 고정' });
  return ev.filter((e) => e.at).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.kind === 'submit') - (b.kind === 'submit'));
}

const btn = { height: 44, minWidth: 44, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, color: C.ink };
function Replay({ sub, def, coa0, onClose }) {
  const events = useMemo(() => buildEvents(sub), [sub]);
  const coas = useMemo(() => coasOf(sub), [sub]);
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [coa, setCoa] = useState(coa0);
  useEffect(() => {
    if (!play) return undefined;
    const t = setTimeout(() => { if (i < events.length - 1) setI(i + 1); else setPlay(false); }, 1400 / speed);
    return () => clearTimeout(t);
  }, [play, i, speed, events.length]);
  useEffect(() => {
    const el = document.getElementById('replay-ev-' + i);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [i]);
  const ev = events[i] || {};
  const at = Date.parse(ev.at || 0);
  const t0 = Date.parse(sub.startedAt || ev.at || 0);
  const ovs = (sub.overlays || []).filter((o) => Date.parse(o.createdAt) <= at);
  const data = layerData(ovs, coa);
  const nLayers = Object.keys(data).length;
  const Map = def ? DefMap : AtkMap;
  const onLayer = ev.overlay && (ev.overlay.coa === 'common' || ev.overlay.coa === coa) ? ev.overlay.layer : 'all';
  return (
    <div role="dialog" aria-label="작성 과정 재생" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(25,31,40,0.62)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '40px 0', boxSizing: 'border-box' }}>
      <div style={{ width: 760, maxHeight: '100%', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", color: C.ink }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>작성 과정 재생 <span style={{ fontSize: 13, fontWeight: 500, color: C.sub }}>· 답안 {sub.code} · 기록 {events.length}건</span></h2>
          <label style={{ fontSize: 12, color: C.sub, display: 'flex', alignItems: 'center', gap: 6 }}>지도 방책
            <select value={coa} onChange={(e) => setCoa(e.target.value)} style={{ height: 40, borderRadius: 10, border: `1px solid ${C.input}`, fontSize: 13, padding: '0 6px' }}>
              {coas.map((k) => <option key={k} value={k}>방책 {k}</option>)}
            </select>
          </label>
          <button onClick={onClose} style={btn}>닫기</button>
        </div>
        <div style={{ height: 380, flex: 'none', position: 'relative', border: `1px solid ${C.line}`, borderRadius: 10, overflow: 'hidden', background: '#D1D6DB' }}>
          <Map data={data} active={onLayer} showEnemy showFriendly showFire showObstacle showIntel showSustain showC2 />
          <div style={{ position: 'absolute', left: 8, top: 8, padding: '4px 10px', borderRadius: 999, background: 'rgba(25,31,40,0.92)', color: '#FFFFFF', fontSize: 12 }}>
            {hhmm(ev.at)} · 시작 +{Math.max(0, Math.round((at - t0) / 60000))}분 · 도/서식 {nLayers}종 표시
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].map((k, n) => (
            <span key={k} style={{ flex: 1, textAlign: 'center', padding: '4px 0', borderRadius: 8, fontSize: 11, fontWeight: 600, background: ev.step === k ? C.green : '#F2F4F6', color: ev.step === k ? '#FFFFFF' : C.sub }}>{BARS[n][1]}</span>
          ))}
        </div>
        <div style={{ padding: '8px 12px', borderRadius: 10, background: C.greenL, border: `1px solid ${C.green}`, fontSize: 14, fontWeight: 600 }}>
          {i + 1} / {events.length} · {ev.label || '기록이 없습니다'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button onClick={() => { setPlay(false); setI(0); }} aria-label="처음으로" style={btn}>⏮</button>
          <button onClick={() => { setPlay(false); setI(Math.max(0, i - 1)); }} aria-label="이전 기록" style={btn}>‹</button>
          <button onClick={() => { if (!play && i >= events.length - 1) setI(0); setPlay(!play); }} style={{ ...btn, minWidth: 92, background: C.green, color: '#FFFFFF', border: 'none', fontWeight: 700 }}>{play ? '일시정지' : '재생'}</button>
          <button onClick={() => { setPlay(false); setI(Math.min(events.length - 1, i + 1)); }} aria-label="다음 기록" style={btn}>›</button>
          <input type="range" min={0} max={Math.max(0, events.length - 1)} value={i} onChange={(e) => { setPlay(false); setI(Number(e.target.value)); }} aria-label="재생 위치" style={{ flex: 1, height: 44 }} />
          {[1, 2, 4].map((x) => <button key={x} onClick={() => setSpeed(x)} aria-pressed={speed === x} style={{ ...btn, padding: '0 8px', ...(speed === x ? { background: C.greenL, border: `1.5px solid ${C.green}`, fontWeight: 700 } : {}) }}>{x}×</button>)}
        </div>
        <div style={{ flex: 1, minHeight: 80, overflowY: 'auto', border: `1px solid ${C.line}`, borderRadius: 10 }}>
          {events.map((e, n) => (
            <button key={n} id={'replay-ev-' + n} onClick={() => { setPlay(false); setI(n); }} style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'center', minHeight: 40, padding: '0 12px', border: 'none', borderBottom: `1px solid #F2F4F6`, background: n === i ? C.greenL : n < i ? '#F9FAFB' : '#FFFFFF', textAlign: 'left', fontSize: 13, color: n <= i ? C.ink : C.sub }}>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, width: 92, flex: 'none' }}>{mdhm(e.at).slice(6)} +{Math.max(0, Math.round((Date.parse(e.at) - t0) / 60000))}분</span>
              <span style={{ fontWeight: n === i ? 700 : 400 }}>{e.label}</span>
            </button>
          ))}
          {!(sub.history || []).length && <div style={{ padding: '8px 12px', fontSize: 12, color: C.sub }}>단계 입력 기록이 없는 답안입니다 · 도/서식 · 전투편성 저장 기록으로 재생합니다.</div>}
        </div>
      </div>
    </div>
  );
}

// ── data: load the answer + its grade, autosave the grade
async function load(self) {
  const ctx = self.context;
  try {
    let id = ctx.params.sub;
    if (!id) {
      const q = await api.get(`/tasks/${ctx.task.id}/queue`);
      const row = q.rows.find((x) => x.status === '미채점') || q.rows[0];
      if (!row) { self.setState({ err: '제출된 답안이 없습니다' }); return; }
      id = row.id;
      try { const u = new URL(window.location.href); u.searchParams.set('sub', id); window.history.replaceState(window.history.state, '', u); } catch { /* keep URL */ }
    }
    const d = await api.get(`/submissions/${id}`);
    if (self.dead) return;
    if (d.submission.taskId !== ctx.task.id) { self.setState({ err: '이 과제의 답안이 아닙니다' }); return; }
    const kind = d.grade && d.grade.secondReq && d.grade.graderId !== ctx.user?.id ? 'second' : 'first';
    const g0 = (kind === 'second' ? d.second : d.grade) || {};
    let g = { scores: g0.scores || {}, common: g0.common || {}, tags: g0.tags || [], comment: g0.comment || '', annotations: renumber(g0.annotations || {}), candidate: !!g0.candidate, secondReq: !!g0.secondReq, done: !!g0.done };
    // an unsent change kept on this device (saved after the server's copy) wins
    const bk = readJSON(backupKey(d.submission.id, kind));
    let pending = false;
    if (bk && bk.g && (!g0.updatedAt || bk.at > Date.parse(g0.updatedAt))) { g = { ...g, ...bk.g }; pending = true; } else if (bk) writeJSON(backupKey(d.submission.id, kind), null);
    self.setState({ d, kind, g, coa: mainCoa(d.submission), statusLabel: d.submission.statusLabel, savedAt: g0.updatedAt || null, save: g0.updatedAt ? 'saved' : '' }, () => { if (pending) save(self); });
    // 모범답안 (답안지 — is_key 제출): 항목마다 학생 답안 아래에 함께 (교관 2026-10-30 「답안평가 화면 말이 되니 · 답안지가 보이나」)
    if (!self.state.key || self.state.keyTask !== ctx.task.id) api.get(`/tasks/${ctx.task.id}/keysub?peek=1`).then((r) => { if (!self.dead) self.setState({ key: r.submission || null, keyTask: ctx.task.id }); }).catch(() => {});
  } catch (e) {
    if (!self.dead) self.setState({ err: e.status === 404 ? '답안이 없습니다' : e.message });
  }
}
const DRAFT_MSG = '제출 전 답안입니다 · 제출된 답안만 채점할 수 있습니다';
function change(self, patch) {
  if (!self.state.d) return;
  if (self.state.d.submission.status !== 'submitted') { self.setState({ msg: DRAFT_MSG, msgWarn: true, draft: null, tdraft: null }); return; }
  self.setState((st) => ({ g: { ...st.g, ...patch }, msg: '', msgWarn: false }), () => schedule(self));
}
function schedule(self) {
  const st = self.state;
  writeJSON(backupKey(st.d.submission.id, st.kind), { at: Date.now(), g: st.g });
  clearTimeout(self.timer);
  self.timer = setTimeout(() => save(self), 700);
  if (st.save !== 'saving') self.setState({ save: 'pending' });
}
async function save(self, extra) {
  clearTimeout(self.timer); self.timer = null;
  const st = self.state;
  if (!st.d) return null;
  const g = { ...st.g, ...(extra || {}) };
  const seq = (self.seq = (self.seq || 0) + 1);
  if (!self.dead) self.setState({ save: 'saving' });
  try {
    const r = await api.put(`/submissions/${st.d.submission.id}/grade`, { kind: st.kind, ...g });
    if (seq === self.seq) writeJSON(backupKey(st.d.submission.id, st.kind), null);
    if (!self.dead && seq === self.seq) self.setState({ save: 'saved', savedAt: r.grade.updatedAt, statusLabel: r.statusLabel });
    return r;
  } catch (e) {
    if (!self.dead) self.setState({ save: 'error', msg: e.message });
    return null;
  }
}

function instructorOf(Gen, def) {
  const Base = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'instructor') return {};
    const { task } = ctx;
    const st = self.state;
    const d = st.d;
    const sub = d ? d.submission : { steps: {}, overlays: [], orgs: [], outputs: {}, stepTimes: {} };
    const rub = task.rubric && Array.isArray(task.rubric.areas) ? task.rubric : RUBRIC_DEFAULT[def ? 'def' : 'atk'];
    const areas = rub.areas;
    const fatal = rub.fatal || [];
    const g = st.g || { scores: {}, common: {}, tags: [], comment: '', annotations: {}, candidate: false, secondReq: false, done: false };
    const ann = g.annotations || {};
    const second = st.kind === 'second';
    const loaded = !!d;
    const tab = Math.min(st.tab, areas.length - 1);

    // header
    const blindQ = ctx.params.blind;
    const blind = blindQ !== undefined ? blindQ === '1' || blindQ === 'true' : (() => { try { const x = localStorage.getItem(BLIND_KEY); return x === null ? true : x === '1' || x === 'true'; } catch { return true; } })();
    const go = (id) => { if (id != null && d && id !== sub.id) ctx.nav('Instructor', { sub: id, ...(blindQ !== undefined ? { blind: blindQ } : {}) }); };
    const pos = d ? d.position : { index: -1, total: 0 };
    const status = st.statusLabel || sub.statusLabel || '';
    const cc = CHIP[status] || CHIP['미채점'];
    const totalMin = sub.minutes ?? Object.values(sub.stepTimes || {}).reduce((x, y) => x + y, 0);

    // grade
    const res = computeGrade(g.scores, g.tags, areas);
    const pass = res.pass;
    const gradeTxt = res.done === 0 ? '미채점' : res.grade + (res.capped ? '(상한)' : '') + (pass ? ' · 합격' : ' · 불합격');
    const gc = res.done === 0 ? ['#F2F4F6', '#333D4B'] : pass ? ['#DFF5EA', '#027648'] : ['#FFEEEE', '#8A1420'];
    // AI 비교 (grade.ai): verdict per answer line (tab + label) · suggested 등급 per rubric area (the row's second line, [확인] copies it)
    const ai = loaded && d.grade && d.grade.ai ? d.grade.ai : null;
    const aiArea = (i) => { const a = ai && ai.areas && ai.areas[i]; return a && GRADES[a.gradeIndex] ? a : null; };
    const rubric = areas.map((a, i) => {
      const sel = g.scores[i];
      const has = sel !== undefined && sel !== null && !!GRADES[sel];
      // 「[임시안] … 추후 제시」 문구 없음 — 영역마다 되풀이됐다 (모바일 검수 2026-10-30)
      const descTxt = has ? `${GRADES[sel][0]} (${GRADES[sel][1]}점) · 환산 ${(a.w * GRADES[sel][1] / 100).toFixed(1)} / ${a.w}` : a.desc;
      const s_ = aiArea(i);
      const on = s_ && sel === s_.gradeIndex;
      const cc = s_ && (s_.gradeIndex <= 4 ? ['#DFF5EA', '#027648', '#3182F6'] : ['#FFEEEE', '#8A1420', '#BC1B2A']);
      const desc = !s_ ? descTxt : (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }} title={`AI 제안 ${s_.grade} — ${s_.reason}\n${descTxt}`}>
          <span style={{ flex: 'none', color: C.sub }}>AI 제안</span>
          <span style={{ flex: 'none', padding: '1px 7px', borderRadius: 4, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, fontWeight: 700, background: cc[0], color: cc[1], border: `1px solid ${cc[2]}` }}>{s_.grade}</span>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: C.sub }}>{s_.reason}{has ? ` · 교관 ${GRADES[sel][0]} (환산 ${(a.w * GRADES[sel][1] / 100).toFixed(1)} / ${a.w})` : ''}</span>
          <button onClick={() => (second ? self.setState({ msg: '2차 채점은 AI 제안을 따로 확인합니다' }) : change(self, { scores: { ...g.scores, [i]: s_.gradeIndex } }))} aria-label={`${a.name} AI 제안 ${s_.grade} 확인`} aria-pressed={!!on}
            style={{ flex: 'none', height: 30, padding: '0 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, border: `1px solid ${on ? C.green : C.input}`, background: on ? C.green : '#FFFFFF', color: on ? '#FFFFFF' : C.ink }}>
            {on ? '확인됨' : '확인'}
          </button>
        </span>
      );
      return {
        name: a.name, w: a.w, desc, descColor: has ? '#191F28' : '#6B7684', aiIndex: s_ ? s_.gradeIndex : null,
        jump: () => self.setState({ tab: i }),
        opts: GRADES.map((G, gi) => ({
          v: G[0], aria: a.name + ' ' + G[0],
          pick: () => change(self, { scores: { ...g.scores, [i]: sel === gi ? null : gi } }),
          bg: sel === gi ? (gi <= 4 ? '#3182F6' : '#8A1420') : '#FFFFFF', fg: sel === gi ? '#FFFFFF' : '#191F28', bd: sel === gi ? (gi <= 4 ? '#3182F6' : '#8A1420') : '#D1D6DB'
        }))
      };
    });
    const common = COMMON.map((n, i) => {
      const x = Number(g.common[i]) || 0;
      return { name: n, st: ['', '· 양호', '· 보완'][x], pick: () => change(self, { common: { ...g.common, [i]: (x + 1) % 3 } }), bg: ['#FFFFFF', '#E8F3FF', '#FFE0B0'][x], fg: ['#191F28', '#027648', '#C24700'][x], bd: ['#D1D6DB', '#3182F6', '#ED6700'][x] };
    });
    // AI 가 짚은 치명적 오류 (grade.ai.fatal) — 교관이 눌러야 태그가 된다 (B- 상한)
    const aiFatal = new Map(((ai && ai.fatal) || []).map((f) => [f.name, f.note]));
    const tags = fatal.map((t) => {
      const on = g.tags.includes(t), sug = aiFatal.has(t);
      return { name: sug && !on ? `${t} · AI 제안` : t, on, pick: () => change(self, { tags: on ? g.tags.filter((x) => x !== t) : [...g.tags, t] }), bg: on ? '#FFEEEE' : sug ? '#F9FAFB' : '#FFFFFF', fg: on || sug ? '#8A1420' : '#191F28', bd: on || sug ? '#BC1B2A' : '#D1D6DB' };
    });
    const first = d && d.grade;
    const cand = second ? !!first?.candidate : g.candidate;
    const sec = second ? !!first?.secondReq : g.secondReq;
    const note = (t) => self.setState({ msg: t });

    // map (3 방책수립)
    const coas = coasOf(sub);
    const coa = st.coa || '1';
    const vis = st.vis;
    const tool = TOOLS[st.tool] || TOOLS[0];
    const drawOn = loaded && st.ann;

    // step-time bars
    const times = sub.stepTimes || {};
    const tsum = BARS.reduce((x, b) => x + (Number(times[b[2]]) || 0), 0);
    const bar = (i) => {
      const m = Number(times[BARS[i][2]]) || 0;
      return { m, flex: tsum ? Math.max(m, tsum * 0.05) : [1, 3, 2.5, 1.5, 1, 2][i] };
    };

    const saveTxt = !loaded ? (st.err || '불러오는 중…')
      : st.msg ? st.msg
      : st.save === 'saving' || st.save === 'pending' ? '저장 중…'
      : st.save === 'error' ? '저장 실패 · 단말에 보관됨'
      : st.savedAt ? `${second ? '2차 채점 · ' : ''}${g.done ? '평가 저장됨' : '자동 저장됨'} ${hhmm(st.savedAt)}` : (second ? '2차 채점 · 아직 저장 전' : '');
    const firstNote = second && first ? (() => { const r = computeGrade(first.scores, first.tags, areas); return `1차 ${r.grade ? r.grade + ' · ' + r.total + '점' : '미채점'} · `; })() : '';

    const lines = loaded ? stepLines(tab, sub, def) : [['', st.err || '불러오는 중…']];
    const keyLines = new Map(loaded && st.key ? stepLines(tab, st.key, def).filter(([, t]) => t && t !== NA) : []);

    const aiOf = (label) => ai && (ai.items || []).find((x) => x.tab === tab && x.item === label);
    const aiCount = (v) => (ai ? (ai.items || []).filter((x) => x.verdict === v).length : 0);
    // 자동 AI 채점 (제출되면 서버가 알아서): 아직 결과가 없을 때의 상태
    const aiJobText = !loaded || !d.aiJob ? '' : { queued: d.aiJob.tries ? 'AI 서버 연결 재시도 대기' : 'AI 채점 대기 중', running: 'AI 채점 중…', wait_key: '모범답안을 쓰면 AI 채점이 시작됩니다', failed: 'AI 채점 실패 · 버튼으로 다시' }[d.aiJob.state] || '';
    const runAi = async () => {
      if (!loaded || st.aiBusy) return;
      if (sub.status !== 'submitted') { self.setState({ msg: DRAFT_MSG, msgWarn: true }); return; }
      self.setState({ aiBusy: true, msg: 'AI 비교 중… (답안지와 항목별 비교)', msgWarn: false });
      try {
        const r = await api.post(`/submissions/${sub.id}/compare`);
        if (self.dead) return;
        const n = (r.ai.items || []).length, na = Object.keys(r.ai.areas || {}).length;
        const fz = (r.ai.fatal || []).length ? ` · 치명적 오류 제안: ${r.ai.fatal.map((f) => `${f.name} (${f.note})`).join(' / ')}` : '';
        const warn = (r.ai.errors || []).length ? ' · ' + r.ai.errors.join(' / ') : (r.ai.skipped || []).length ? ` · 답안지에 없는 ${r.ai.skipped.map((t) => ['1', '2', '3', '4', '5·6', '7'][t]).join('·')}단계는 비교하지 않음` : '';
        self.setState((x) => ({ aiBusy: false, msgWarn: !!(r.ai.errors || []).length, msg: `AI 비교 완료 · 항목 ${n} · 영역 제안 ${na}${fz} — 제안은 [확인] · 태그를 눌러야 등급에 들어갑니다${warn}`, d: { ...x.d, grade: x.d.grade ? { ...x.d.grade, ai: r.ai } : r.grade } }));
      } catch (e) {
        if (self.dead) return;
        const m = e.status === 409 && /답안지/.test(e.message) ? '답안지가 없습니다 — 과제 출제 › 채점 기준 › 답안지 쓰기, 또는 답안 평가 › 모범답안' : e.status === 503 ? '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)' : e.message;
        self.setState({ aiBusy: false, msg: m, msgWarn: true });
      }
    };
    const aiBtn = { height: 36, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.green}`, background: st.aiBusy ? '#E8F3FF' : '#FFFFFF', color: C.green, fontSize: 12, fontWeight: 700, flex: 'none', whiteSpace: 'nowrap' };

    return {
      cur: {
        name: !loaded ? (st.err ? '답안 없음' : '불러오는 중…') : blind ? '블라인드' : sub.student?.name || '—',
        code: sub.code || '—', time: sub.submittedAt ? hhmm(sub.submittedAt) : '—', min: totalMin || 0, status: status || '—', chipBg: cc[0], chipFg: cc[1]
      },
      prev: () => go(pos.prev), next: () => go(pos.next),
      tabs: areas.map((a, i) => ({ name: a.name, pick: () => self.setState({ tab: i }), bar: tab === i ? '#3182F6' : 'transparent', fw: tab === i ? '700' : '500', fg: tab === i ? '#191F28' : '#4E5968' })),
      // 왼쪽 칸: 「입력 화면」 (기본) 이면 항목 목록 · 도식 칸 대신 학생 화면 iframe (div#13 뒤)
      isLayer: st.view === 'items' && tab === 2 && !st.mapText, notLayer: st.view === 'items' && (tab !== 2 || st.mapText),
      // 학생 답안 + 그 아래 모범답안 (같은 이름의 항목 · 산출물 줄 빼고)
      lines: lines.map(([label, text]) => { const k = label && label !== '산출물' ? keyLines.get(label) : null;
        return { label, text: k ? <><span style={{ display: 'block' }}>{text}</span><span style={{ display: 'block', marginTop: 8, padding: '8px 12px', borderRadius: 8, background: '#F4F7FB', borderLeft: '3px solid #9DC2FF', color: '#4E5968', fontSize: 14, lineHeight: 1.55 }}><b style={{ display: 'block', fontSize: 12, color: '#194AA6', marginBottom: 2 }}>모범답안</b>{k}</span></> : text }; }),
      rubric, common, tags, total: res.total, done: res.done, grade: gradeTxt, gradeBg: gc[0], gradeFg: gc[1],
      cand, sec, candBox: cand ? '#3182F6' : '#FFFFFF', secBox: sec ? '#3182F6' : '#FFFFFF',
      toggleCand: () => (second ? note('학습자료 후보는 1차 채점관이 지정합니다') : change(self, { candidate: !g.candidate })),
      toggleSec: () => (second ? note('1차 채점관의 요청으로 2차 채점 중입니다') : change(self, { secondReq: !g.secondReq })),
      $t: texts({
        '· 영역별 A+~F · 단계 가중 합산 · 기준 문구는 임시안(추후 제시)': '· 영역별 A+~F · 단계 가중 합산',
        '교관 모드 · 과제 [A-03] 대대 공격': `교관 모드 · 과제 [${task.code}] ${String(task.title || '').replace(/\s*작전명령$/, '')}`,
        '교관 모드 · 과제 [D-02] 대대 방어': `교관 모드 · 과제 [${task.code}] ${String(task.title || '').replace(/\s*작전명령$/, '')}`,
        ...Object.fromEntries(BARS.map(([, label], i) => { const b = bar(i); return [label, b.m && tsum && (b.flex / tsum) * 720 > label.length * 9 + 40 ? `${label} · ${b.m}분` : label]; }))
      }),
      $el: (key, idx) => {
        if (key === 'main#6') return { className: 'g-grade' }; // 가로: 답안 | 루브릭 두 칸이 같은 높이로 화면을 채움 (styles.css — 두 단 흐름은 왼쪽 아래가 비었다)
        switch (key) {
          // 머리줄: 「답안 목록」 (돌아가기) · 닫기만 — 「답안 평가」 는 지금 화면, 「학습자료」 는 채점 뒤의 일 (사용자 2026-11-11 검수)
          case 'a:답안 평가': return { hidden: true };
          case 'a:학습자료': return { hidden: true };
          case 'span#40': return { hidden: true }; // 「학생 답안 · 읽기 전용 — 펜으로…」 — 보기 방식 줄이 같은 말을 한다
          case 'span#15': return { hidden: true }; // 「학생 원본은 수정되지 않음」 — 아래 「학생 답안 · 읽기 전용」 줄과 같은 말 · 좁은 칸에 네 줄로 접혔다
          case 'button#76': { const n = aiFatal.get(fatal[idx[0]]); return n ? { title: `AI 근거: ${n}` } : undefined; } // 치명적 오류 칩 — AI 가 짚은 근거
          case 'button:이전 답안': return { disabled: !loaded || pos.total < 2 };
          case 'button:다음 답안': return { disabled: !loaded || pos.total < 2 };
          case 'span#11': return { style: { display: 'none' } };
          case 'span#8': return blind && loaded ? { title: '블라인드 채점 · 학생 이름 숨김' } : undefined;
          case 'div#36': return { style: { display: 'none' } };
          case 'svg#28': return { style: { display: 'none' } };
          case 'button#22': return { disabled: !loaded };
          case 'dc-import#27': {
            // the student's layers of the chosen 방책 (+ 상급부대 투명도 with 적 방책 on) under the 교관 주석 layer
            const data = layerData(sub.overlays || [], coa);
            const bundle = task.hq && vis.enemy !== false ? hqBundle(task, () => self.forceUpdate()) : null;
            const reference = [
              ...(bundle ? hqOverlays(bundle).map((o) => ({ ...o, label: `상급부대 · ${o.label}`, opacity: 0.6 })) : []),
              ...LAY.filter(([k]) => k !== 'enemy' && vis[k] !== false && data[k]?.shapes?.length).map(([k, name]) => ({ key: `${k}:${data[k].coa}:v${data[k].version}`, label: `${name} (${data[k].coa === 'common' ? '공통' : '방책 ' + data[k].coa})`, color: LAYER_COLOR[k], shapes: data[k].shapes, layers: data[k].layers, opacity: 0.9 }))
            ];
            return {
              geoEdit: {
                key: `ann.${sub.id || 0}.${self.state.kind}.${st.ann ? 1 : 0}`, docKey: `ann.${sub.id || 0}.${self.state.kind}.${st.ann ? 1 : 0}`,
                value: st.ann ? ann.geo || { shapes: [], layers: [] } : null, reference, readOnly: !drawOn, workLayerName: '교관 주석', valueLabel: '교관 주석',
                memoryKey: `mdmp.task.${task.id}`, tool: drawOn ? tool[2] : null, item: null, color: tool[1], width: 3, dash: false, pressure: false, snap: false, palm: true,
                onChange: (json, dirty) => { if (dirty && drawOn) self.setAnn({ geo: { shapes: json.shapes, layers: json.layers } }); },
                onRelease: () => {}, handleRef: self.annHandle
              }
            };
          }
          // the map box: the geo editor (its own zoom · rotate · fit tools) — taller than the prototype's 196px sketch
          case 'div#25': return { style: { height: '420px', position: 'relative', border: '1px solid #E5E8EB', borderRadius: '10px', overflow: 'hidden', background: '#E5E8EB' } };
          case 'div#26': return { style: { position: 'absolute', inset: 0 } };
          case 'div#37': return { style: { display: 'none' } };
          case 'div#39': return { ref: self.textBoxRef, style: { padding: '10px 14px 12px', display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 auto', minHeight: 0, boxSizing: 'border-box', overflowY: 'auto', /* 칸 높이 가득 (300px 고정이라 다섯 줄만 보였다) */ position: 'relative' } };
          // 항목 한 칸 (사용자 2026-11-11 「왼쪽에는 각각 뭘 입력했는지 좀 보기 좋게」 — 이름 118 · 답 · AI 180 세 칸이라 답이 200px 에 네 줄로 접혔다):
          //   윗줄 = 항목 이름 (왼쪽) · AI 판정 (오른쪽) / 아래 = 학생 답 전체 폭 · 그 밑에 모범답안 전체 폭
          case 'div#41': return { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', columnGap: 12, rowGap: 6, padding: '12px 14px', border: '1px solid #E5E8EB', borderRadius: 12, background: '#FFFFFF' } };
          case 'span#42': return { style: { gridColumn: 1, gridRow: 1, fontSize: 13, fontWeight: 700, color: '#2272EB', minWidth: 0 } };
          case 'span#43': { const t = lines[idx[0]]; return { style: { gridColumn: '1 / -1', gridRow: 2, fontSize: 15, lineHeight: 1.6, color: t && t[1] === NA ? '#6B7684' : '#191F28', minWidth: 0, wordBreak: 'keep-all', overflowWrap: 'anywhere' } }; }
          case 'button:작성 과정 재생': return { onClick: () => loaded && self.setState({ replay: true }), disabled: !loaded };
          // the 소요시간 row holds the 「AI 비교」 button too: label left, buttons right
          case 'div#45': return { style: { display: 'flex', alignItems: 'center', gap: '8px' } };
          // with AI 제안 lines the rubric is taller: the section scrolls inside itself (the page does not)
          case 'section:루브릭': return ai ? { style: { flex: '1', minHeight: '0', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', padding: '8px 14px 10px', display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' } } : undefined;
          case 'span#46': return { style: { fontSize: '12px', fontWeight: '600', flex: '1', whiteSpace: 'nowrap' } };
          // the AI-suggested 등급 is outlined (dashed) until the instructor picks a grade for the area
          // 등급 단추 줄 (A+ ~ F 여덟 개): 칸 폭에 맞춰 줄어든다 — 이름 · 가중치 · 답안 보기와 한 줄에 다 넣어 가로 두 단 배치에서 루브릭 칸 밖으로 나갔다
          //   (사용자 2026-11-11 「답안평가도 막 화면을 삐져나오네」) · 좁으면 다음 줄로 내려간다
          //   (사용자 2026-11-11 「왼쪽으로 쏠렸어」 — 단추 줄이 최대 360px 로 왼쪽에 몰리고 오른쪽이 비었다):
          //   윗줄 = 영역 이름 · 가중치 … 「답안 보기」 (오른쪽 끝) / 아랫줄 = 등급 여덟 칸이 칸 폭을 다 쓴다
          case 'div#62': return { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', rowGap: '8px' } };
          case 'span#63': return { style: { fontSize: '15px', fontWeight: '700', flex: 'none' } };
          case 'div#65': return { hidden: true };
          case 'div#66': return { style: { order: 3, flex: '1 1 100%', display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: '6px', minWidth: 0 } };
          case 'button#67': { const r = rubric[idx[0]]; const o = r?.opts?.[idx[1]]; const aiPick = r && r.aiIndex === idx[1] && g.scores[idx[0]] !== idx[1];
            return { style: { width: '100%', minWidth: 0, height: '44px', padding: 0, borderRadius: '8px', fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', fontWeight: '600', ...(aiPick ? { background: '#E8F3FF', color: '#191F28', border: '2px dashed #3182F6' } : { background: o?.bg, color: o?.fg, border: `1px solid ${o?.bd}` }) }, ...(aiPick ? { title: 'AI 제안 등급' } : {}) }; }
          // the desc line carries the AI 제안 + [확인] (an element, not text) when a suggestion exists
          case 'span#68': return rubric[idx[0]] && rubric[idx[0]].aiIndex !== null ? { style: { fontSize: '11px', lineHeight: '1.35', color: rubric[idx[0]].descColor, display: 'block', minWidth: 0 } } : undefined;
          case 'textarea:잘한 점 · 보완할 점': return field(g.comment, (x) => change(self, { comment: x }), !loaded);
          case 'span#84': return { style: { flex: '1', textAlign: 'right', fontSize: '12px', color: st.save === 'error' || st.msgWarn ? C.warn : C.sub }, role: 'status', children: firstNote + saveTxt };
          case 'button:답안 보기': return { style: { order: 2, marginLeft: 'auto', height: '36px', padding: '0 12px', border: '1px solid #D1D6DB', borderRadius: '10px', background: '#FFFFFF', fontSize: '13px', color: '#191F28', cursor: 'pointer', flex: 'none' } }; // 밑줄 링크 → 단추 (모바일 검수 2026-10-30)
          case 'button:평가 저장 · 다음 답안': return {
            disabled: !loaded, ...(!loaded ? { style: { height: '48px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '700', opacity: 0.4 } } : {}),
            onClick: async () => {
              if (sub.status !== 'submitted') { self.setState({ msg: DRAFT_MSG, msgWarn: true }); return; }
              if (res.done < areas.length) { self.setState({ msg: `${areas.length - res.done}개 영역이 미채점입니다 — 모든 영역을 채점해야 평가를 저장할 수 있습니다`, msgWarn: true }); return; }
              self.setState((x) => ({ g: { ...x.g, done: true }, msgWarn: false }));
              const r = await save(self, { done: true });
              if (!r) return;
              if (pos.next != null && pos.next !== sub.id) go(pos.next);
              else self.setState({ msg: '평가 저장됨 · 다음 답안이 없습니다' });
            }
          };
          default:
            if (BARS.some((b) => b[0] === key)) {
              const i = BARS.findIndex((b) => b[0] === key);
              const b = bar(i);
              return { style: { flex: String(b.flex), background: BAR_BG[i], display: 'flex', alignItems: 'center', paddingLeft: '6px', overflow: 'hidden', whiteSpace: 'nowrap' }, title: `${STEP_LABEL[BARS[i][2]]} · ${b.m}분` };
            }
            return undefined;
        }
      },
      $after: (key, idx) => {
        switch (key) {
          // AI 가 짚은 치명적 오류의 근거 (칩만으로는 왜인지 모른다 · 태블릿은 마우스 올림이 없다)
          case 'div#73': return aiFatal.size ? <div key="aifatal" role="note" style={{ fontSize: 12, color: '#8A1420', lineHeight: 1.5, padding: '2px 0 4px' }}>{[...aiFatal].map(([n, t]) => <div key={n}>AI 근거 · {n}: {t}</div>)}</div> : null;
          case 'div#3': return <HomeLink key="home" />;
          // 7단계: 학생이 제출한 작전명령을 학생 「전체 미리보기」 와 같은 모양으로 (본문 · 부록 투명도 그림 · 전투편성표) — 교관 2026-10-30 「교관이 확인하게 만들어」
          // 루브릭 매트릭스의 이 영역 줄 (등급 수준 A · B · C · D·F — 교관이 루브릭에 쓴 것만) 을 답안 위에
          //   기본은 접힘 — 펼쳐 둔 수준 4칸이 학생 답안을 아래로 밀었다 (사용자 2026-11-11 「학생 답안 안 보고 평가 가능해???」). 한 줄 「루브릭 수준 보기 ▾」 로 연다
          // 학생 원본 보기: 지금 단계의 학생 화면 그대로 (읽기 전용 · /v/…) — 단계 탭 줄 오른쪽 끝 (답안 칸 안에 두었더니 교관 주석 판이 덮어 눌리지 않았다)
          // 왼쪽 칸 보기 (사용자 2026-11-11 「그냥 입력한대로 그대로 나오게」): 입력 화면 (기본 · 학생이 쓴 화면 그대로) | 항목 · AI 비교 (모범답안 · AI 판정 · 펜 주석)
          case 'span#15': return null;
          // 보기 방식은 단계 탭 아래 제 줄 (탭 줄에 넣었더니 「5~6 비교·승인」 이 세 줄로 접혔다)
          case 'div#13': return [
            <div key="viewrow" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px 0' }}>
            <span style={{ fontSize: 13, color: C.sub, flex: 1, minWidth: 0 }}>{(st.view || 'input') === 'input' ? '학생이 입력한 화면 그대로 · 읽기 전용' : '항목마다 학생 답 · 모범답안 · AI 판정 · 펜으로 교관 주석'}</span>
            <span role="group" aria-label="답안 보기 방식" style={{ flex: 'none', display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
              {[['input', '입력 화면'], ['items', '항목 · AI 비교']].map(([k, n]) => { const on = (st.view || 'input') === k;
                return <button key={k} type="button" aria-pressed={on} onClick={() => self.setState({ view: k })} style={{ height: 32, padding: '0 12px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{n}</button>; })}
            </span></div>,
          // 입력 화면: 지금 단계의 학생 화면 (읽기 전용 · /v/…?embed=1) 을 칸 안에 — 단계 탭을 바꾸면 그 단계 화면
          (st.view || 'input') === 'input' ? (
            loaded ? <iframe key={`v${sub.id}.${tab}`} title="학생 답안 — 입력한 화면 그대로" className="g-asis" src={`/v/${task.id}/${sub.id}/${['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Order'][tab] || 'Main'}?embed=1`} style={{ flex: '1 1 auto', width: '100%', minHeight: 0, border: 'none', display: 'block', background: '#F9FAFB' }} />
              : <div key="vload" style={{ padding: 24, color: C.sub, fontSize: 14 }}>{st.err ? '답안이 없습니다' : '불러오는 중…'}</div>
          ) : null];
          case 'span#40': return [
            LEVELS.some(([k]) => areas[tab]?.levels?.[k]) ? (
              <button key="lvt" type="button" aria-expanded={!!st.lvOpen} onClick={() => self.setState({ lvOpen: !st.lvOpen })}
                style={{ position: 'relative', zIndex: 3, alignSelf: 'flex-start', height: 32, padding: '0 12px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
                {areas[tab].name} 루브릭 수준 {st.lvOpen ? '접기 ▴' : '보기 ▾'}
              </button>
            ) : null,
            LEVELS.some(([k]) => areas[tab]?.levels?.[k]) && st.lvOpen ? (
              <div key="lv" role="note" aria-label={`${areas[tab].name} 루브릭 수준`} className="lv-row" style={{ position: 'relative', zIndex: 3, display: 'grid', gap: 6 }}>
                {LEVELS.map(([k, g]) => <div key={k} style={{ fontSize: 12, lineHeight: 1.45, whiteSpace: 'pre-wrap', padding: '6px 8px', borderRadius: 10, border: '1px solid #E5E8EB', background: { A: '#E8F3FF', B: '#F9FAFB', C: '#FFF3E0', D: '#F2F4F6' }[k], color: areas[tab].levels?.[k] ? C.ink : '#B0B8C1' }}><b>{k}</b> <span style={{ color: C.sub }}>{g}</span>{'\n'}{areas[tab].levels?.[k] || '—'}</div>)}
              </div>
            ) : null,
            tab === 2 && st.mapText ? <button key="maptext" onClick={() => self.setState({ mapText: false })} style={{ alignSelf: 'flex-start', height: 36, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 12, flex: 'none' }}>지도 보기 (도/서식 · 교관 펜)</button> : null,
            tab === 5 && loaded ? <button key="ordview" type="button" onClick={() => self.setState({ ordView: true })} style={{ height: 44, padding: '0 16px', borderRadius: 10, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', alignSelf: 'flex-start', marginTop: 6 }}>작전명령 보기</button> : null
          ];
          case 'button:작성 과정 재생':
            // 「AI 비교」 next to 작성 과정 재생 (the row is shown with the map and with the text) + the stored result's counts
            return (
              <Fragment>
                {!st.aiBusy && !ai && aiJobText && <span role="status" style={{ fontSize: 11, color: C.sub, flex: 'none', whiteSpace: 'nowrap' }} title={d.aiJob?.error || ''}>{aiJobText}</span>}
                {ai && !st.aiBusy && (
                  <span role="status" style={{ fontSize: 11, color: C.sub, flex: 'none', whiteSpace: 'nowrap' }} title={`AI 비교 ${hhmm(ai.at)} · ${ai.model || ''}`}>
                    AI {hhmm(ai.at)} · {['일치', '부분', '누락', '상이'].map((v) => <span key={v} style={{ color: VERDICT[v][1], fontWeight: 600 }}>{v} {aiCount(v)} </span>)}
                  </span>
                )}
                <button onClick={runAi} disabled={!loaded || st.aiBusy || d.aiJob?.state === 'running'} aria-busy={st.aiBusy} title="답안지(모범답안)와 항목별로 비교해 판정 · 등급 제안을 받습니다" style={{ ...aiBtn, opacity: !loaded ? 0.5 : 1 }}>
                  {st.aiBusy ? 'AI 비교 중…' : ai ? 'AI 다시 비교' : 'AI 비교'}
                </button>
              </Fragment>
            );
          case 'span#43': {
            const l = lines[idx[0]];
            const a = l && aiOf(l[0]);
            if (!a) return null;
            const cc = VERDICT[a.verdict] || VERDICT['부분'];
            return (
              <span style={{ gridColumn: 2, gridRow: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minWidth: 0 }} aria-label={`AI 판정 ${a.verdict}`}>
                {a.note && <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }} title={a.note}>{a.note}</span>}
                <span style={{ flex: 'none', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: cc[0], color: cc[1], border: `1px solid ${cc[2]}` }}>AI {a.verdict}</span>
              </span>
            );
          }
          case 'span#11':
            return <span style={{ fontSize: '12px', color: '#4E5968' }}>{!loaded ? '— / —' : pos.index < 0 ? `— / ${pos.total} · 제출 전 (버전 미고정)` : `${pos.index + 1} / ${pos.total} · 제출 버전 고정 ${hhmm(sub.submittedAt)}`}</span>;
          case 'div#36':
            return (
              <div style={{ position: 'absolute', left: '8px', bottom: '8px', zIndex: 3, padding: '4px 10px', borderRadius: '999px', background: 'rgba(25,31,40,0.92)', color: '#FFFFFF', fontSize: '12px', pointerEvents: 'none' }}>
                주석 {annCount(ann)}개 · 교관 레이어 별도 저장{st.savedAt ? ' ' + hhmm(st.savedAt) : ''} · {st.ann ? tool[0] : '숨김'}
              </div>
            );
          case 'button#19':
            if (idx[0] !== LAY.length - 1) return null;
            return (
              <Fragment>
                <select aria-label="지도 방책" value={coa} onChange={(e) => self.setState({ coa: e.target.value })} style={{ height: '40px', padding: '0 6px', borderRadius: '999px', fontSize: '13px', fontWeight: 600, border: '1.5px solid #D1D6DB', background: '#FFFFFF', color: C.ink }}>
                  {coas.map((k) => <option key={k} value={k}>방책 {k}</option>)}
                </select>
                <button onClick={() => self.setState({ mapText: true })} style={{ height: '40px', padding: '0 9px', borderRadius: '999px', fontSize: '13px', fontWeight: 600, border: '1.5px solid #D1D6DB', background: '#FFFFFF', color: C.ink }}>서술 보기</button>
              </Fragment>
            );
          case 'div#41': {
            if (!loaded || idx[0] !== lines.length - 1) return null;
            const strokes = (ann.text || {})[tab] || [];
            return (
              <svg ref={self.textPen.ref} width="100%" height={st.textH || 300} aria-label="교관 주석 (답안 위 필기)"
                style={{ position: 'absolute', left: 0, top: 0, display: st.ann ? 'block' : 'none', touchAction: 'pan-y', cursor: 'crosshair', overflow: 'visible' }}
                onPointerDown={(e) => { if (e.pointerType !== 'touch') self.textPen.down(e); }} onPointerMove={self.textPen.move} onPointerUp={self.textPen.up} onPointerCancel={self.textPen.up}>
                {strokes.map((x, i) => <StrokeShape key={i} s={x} i={i} />)}
                {st.tdraft && <StrokeShape s={st.tdraft} />}
              </svg>
            );
          }
          case 'div#1':
            if (st.ordView && d) return (
              <div role="dialog" aria-modal="true" aria-label="작전명령" style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(25,31,40,0.55)', display: 'flex', padding: 12 }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 16, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px 0 18px', height: 56, borderBottom: `1px solid ${C.line}` }}><b style={{ flex: 1, fontSize: 17 }}>작전명령 (학생 제출본)</b><button type="button" onClick={() => self.setState({ ordView: false })} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.line}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button></div>
                  <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 18px' }}><OrderPreviewBody task={ctx.task} sub={sub} def={def} /></div>
                </div>
              </div>
            );
            return st.replay && d ? <Replay sub={sub} def={def} coa0={coa} onClose={() => self.setState({ replay: false })} /> : null;
          default: return null;
        }
      }
    };
  }, (self) => {
    const toolOf = () => (self.state.ann && self.state.d ? (TOOLS[self.state.tool] || TOOLS[0])[2] : 'none');
    const setAnn = (patch) => change(self, { annotations: renumber({ ...(self.state.g?.annotations || {}), ...patch }) });
    self.setAnn = setAnn;
    self.annHandle = { current: null };
    self.textPen = createPen({
      get: () => ({ tool: toolOf(), color: (TOOLS[self.state.tool] || TOOLS[0])[1], width: 2.5 }),
      strokes: () => self.state.g?.annotations?.text?.[self.state.tab] || [],
      onChange: (next) => setAnn({ text: { ...(self.state.g?.annotations?.text || {}), [self.state.tab]: next } }),
      onDraft: (x) => self.setState({ tdraft: x })
    });
    self.textBoxRef = (el) => { self.textBox = el; };
    return { d: null, err: null, g: null, kind: 'first', coa: '1', draft: null, tdraft: null, replay: false, save: '', savedAt: null, msg: '', msgWarn: false, textH: 300, mapText: false, statusLabel: '', tab: 1, aiBusy: false };
  });

  class InstructorScreen extends Base {
    componentDidMount() {
      if (super.componentDidMount) super.componentDidMount();
      this.dead = false; // (StrictMode mounts the same instance twice)
      // a change still waiting for the debounce is sent when leaving (keepalive survives a page unload)
      this.onUnload = () => {
        if (!this.timer || !this.state.d) return;
        clearTimeout(this.timer); this.timer = null;
        const st = this.state;
        fetch(`/api/submissions/${st.d.submission.id}/grade`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getToken() }, body: JSON.stringify({ kind: st.kind, ...st.g }) })
          .then((r) => { if (r.ok) writeJSON(backupKey(st.d.submission.id, st.kind), null); }).catch(() => {});
      };
      window.addEventListener('beforeunload', this.onUnload);
      // 자동 AI 채점이 끝나면 쓰던 채점은 그대로 두고 AI 결과만 받아 온다
      this.onLive = async (e) => {
        const x = e.detail, sid = this.state.d?.submission?.id;
        if (x?.type !== 'ai' || !sid || String(x.submissionId) !== String(sid)) return;
        const r = await api.get(`/submissions/${sid}`).catch(() => null);
        if (r && !this.dead) this.setState((s) => ({ d: { ...s.d, aiJob: r.aiJob, grade: s.d.grade ? { ...s.d.grade, ai: r.grade?.ai } : r.grade } }));
      };
      window.addEventListener('mdmp:change', this.onLive);
      if (this.context && this.context.role === 'instructor') load(this);
      this.measure();
    }
    componentDidUpdate() { this.measure(); }
    componentWillUnmount() {
      this.dead = true;
      window.removeEventListener('beforeunload', this.onUnload);
      window.removeEventListener('mdmp:change', this.onLive);
      if (this.timer) this.onUnload();
    }
    // the text annotation layer covers the whole answer (scrolls with it)
    measure() {
      const box = this.textBox;
      if (!box) return;
      const items = box.querySelectorAll(':scope > div');
      const last = items[items.length - 1];
      const h = Math.max(box.clientHeight, last ? last.offsetTop + last.offsetHeight + 12 : 0);
      if (Math.abs(h - (this.state.textH || 0)) > 1) this.setState({ textH: h });
    }
  }
  InstructorScreen.displayName = def ? 'DefInstructorScreen' : 'InstructorScreen';
  return InstructorScreen;
}

register('Instructor', instructorOf(GenInstructor, false));
register('DefInstructor', instructorOf(GenDefInstructor, true));
