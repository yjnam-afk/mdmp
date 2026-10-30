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
import { C, parseDT, fmtDur, HomeLink, InstLinks } from './common.jsx';
import { layerData } from './maps.jsx';
import { hqBundle } from '../data/hq.js';
import { hqOverlays } from '../map/geo.jsx';
import { LAYER_COLOR } from '../map/layers.js';
import { StrokeShape } from '../map/Strokes.jsx';
import { createPen } from '../map/pen.js';
import { api, hhmm, mdhm, getToken } from '../data/api.js';
import { computeGrade, GRADES, COMMON, RUBRIC_DEFAULT, ANNEXES } from '../../../shared/mdmp.js';
import { OrderPreviewBody } from './Order.jsx';

const TOOLS = [['펜', '#C62828', 'pen'], ['형광', '#F2D94E', 'hl'], ['메모 핀', '#1E4A78', 'pin'], ['지우개', '#8B948C', 'erase']];
const LAY = [['enemy', '적 방책'], ['friendly', '기동'], ['intel', '정보'], ['fire', '화력'], ['obstacle', '방호'], ['sustain', '지속지원'], ['c2', '지휘통제']];
const LAYER_NAME = Object.fromEntries(LAY);
const CHIP = { '완료': ['#DCE7D0', '#2A3F1A'], '채점 중': ['#F6E7C8', '#7A4700'], '미채점': ['#E2E6DF', '#3D4640'], '2차 필요': ['#FBE9E7', '#8C1D17'], '작성 중': ['#E2E6DF', '#3D4640'] };
// AI 비교 verdict chips
const VERDICT = { '일치': ['#DCE7D0', '#2A3F1A', '#4A6B2F'], '부분': ['#F6E7C8', '#7A4700', '#B8860B'], '누락': ['#FBE9E7', '#8C1D17', '#B3261E'], '상이': ['#E8E2F3', '#4A2E7A', '#6B4BA3'] };
const ACTS = ['참모·주요직위자 현상황 고지', '현행작전평가', '최초 상황평가', '지휘관 최초계획 작성', '최초 준비명령 작성·하달'];
// step-time bar segments (prototype order) ↔ stepTimes keys
const BARS = [['div#48', '1', 'rcv'], ['div#49', '2 임무분석', 'msn'], ['div#50', '3 방책수립', 'coa'], ['div#51', '4', 'war'], ['div#52', '5·6', 'dec'], ['div#53', '7 명령', 'ord']];
const BAR_BG = ['#6E8A55', '#4A6B2F', '#3A5525', '#2A3F1A', '#6E8A55', '#4A6B2F'];
const STEP_LABEL = { rcv: '1단계 계획·명령수령', msn: '2단계 임무분석', coa: '3단계 방책수립', war: '4단계 방책분석', dec: '5·6단계 비교·승인', ord: '7단계 명령완성' };
const FIELD = {
  acts: '주요 활동', guide: '지휘관 최초 계획지침', tRecv: '시간사용계획', tH: '시간사용계획', wnoMission: '준비명령', wnoOrder: '준비명령',
  tasks: '과업 목록', must: '준수사항', mustNot: '금지사항', facts: '사실·가정', problem: '문제규정', who: '임무진술', when: '임무진술', where: '임무진술',
  what: '임무진술', why: '임무진술', guide2: '계획지침', ccir: 'CCIR·EEFI',
  cp: '상대적 전투력', coas: '방책 목록', fw: '작전의 틀', cells: '작전의 틀',
  stage: '워게임 설정', coa: '워게임 설정', method: '방법 선택', enemyCoa: '워게임 설정', rows: '행동–대응–역대응', sync: '통합전투력운용도표', revised: '보완된 방책',
  pros: '장·단점', crit: '평가요소·가중치', recommend: '건의 방책', decision: '지휘관 결심', adjust: '조정·보완',
  situation: '1. 상황', mission: '2. 임무', keytasks: '주요과업', endstate: '최종상태', subTasks: '예하부대 과업', coord: '협조지시', sustain: '지속지원', c2: '지휘통신', annex: '부록'
};
const FIELD_BY_STEP = { msn: { intent: '최초 지휘관 의도' }, coa: { concept: '작전개념' }, ord: { intent: '지휘관 의도', concept: '작전개념', fw: '작전의 틀' } };

const NA = '(미기재)';
const s = (x) => (typeof x === 'string' ? x.trim() : x == null ? '' : String(x));
const or = (x) => s(x) || NA;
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

// 재기술 임무 from the 5W — like shared missionSentence, without doubling a particle the student already wrote (「대대는」)
const mission5W = (m = {}) => {
  const w = [m.who, m.when, m.where, m.what, m.why].map(s);
  if (!w.every(Boolean)) return '';
  const who = /[은는이가]$/.test(w[0]) ? w[0] : `${w[0]}은(는)`;
  const where = /에서$/.test(w[2]) ? w[2] : `${w[2]}에서`;
  const what = /하여$/.test(w[3]) ? w[3] : `${w[3]}하여`;
  const why = /(한다|함)\.?$/.test(w[4]) ? w[4].replace(/\.?$/, '.') : `${w[4]}한다.`;
  return `${who} ${w[1]} ${where} ${what} ${why}`;
};

// ── the student's answer per tab (rubric area) as read-only lines [label, text]
function decTotals(d, coas) {
  const crit = Array.isArray(d.crit) ? d.crit : [];
  if (!crit.length) return null;
  const rank = d.method === 'rank';
  const tot = Object.fromEntries(coas.map((k) => [k, crit.reduce((x, c) => x + (rank ? Number(c.vals?.[k]) || 0 : (Number(c.w) || 0) * (Number(c.vals?.[k]) || 0)), 0)]));
  const order = [...coas].sort((a, b) => (rank ? tot[a] - tot[b] : tot[b] - tot[a]));
  return { rank, tot, pos: (k) => order.indexOf(k) + 1 };
}
function stepLines(tab, sub, def) {
  const S = sub.steps || {};
  const r = S.rcv || {}, m = S.msn || {}, c = S.coa || {}, w = S.war || {}, d = S.dec || {}, o = S.ord || {};
  const out = sub.outputs || {};
  const coas = coasOf(sub);
  const prod = (ns) => {
    const list = ns.flatMap((n) => out[n] || []);
    const miss = list.filter((x) => !x.done).map((x) => x.name);
    return ['산출물', `${list.length - miss.length} / ${list.length} 작성` + (miss.length ? ` · 미작성: ${miss.join(' · ')}` : ' · 모두 작성')];
  };
  switch (tab) {
    case 0: {
      const a = Array.isArray(r.acts) ? r.acts : [];
      const rv = parseDT(r.tRecv), h = parseDT(r.tH);
      const avail = rv !== null && h !== null && h > rv ? h - rv : null;
      const time = s(r.tRecv) || s(r.tH)
        ? `수령 ${or(r.tRecv)} → ${def ? '방어 준비 완료' : '작전 개시'}(H시) ${or(r.tH)}` + (avail ? ` · 가용 ${fmtDur(avail)} → 대대 1/3 ${fmtDur(avail / 3)} · 예하 중대 2/3 ${fmtDur(avail * 2 / 3)}` : '')
        : NA;
      return [
        prod([1]),
        ['주요 활동', `${a.filter(Boolean).length} / ${ACTS.length} 수행` + (a.some(Boolean) ? ' · ' + ACTS.filter((_, i) => a[i]).join(' · ') : '')],
        ['지휘관 최초 계획지침', or(r.guide)],
        ['최초 시간사용계획', time],
        ['준비명령', s(r.wnoMission) || s(r.wnoOrder) ? `${or(r.wnoMission)} — ${or(r.wnoOrder)}` : NA]
      ];
    }
    case 1: {
      const tasks = (m.tasks || []).filter((t) => s(t.text));
      const fmt = (list) => (list.length ? list.map((t) => s(t.text) + (t.essential ? ' ★' : '')).join(' · ') : NA);
      return [
        prod([2]),
        ['재기술 임무', mission5W(m) || ([m.who, m.when, m.where, m.what, m.why].some(s) ? [m.who, m.when, m.where, m.what, m.why].map(or).join(' / ') + ' (5W 일부 미기재)' : NA)],
        ['문제규정', or(m.problem)],
        ['필수과업', fmt(tasks.filter((t) => t.essential))],
        ['명시과업', fmt(tasks.filter((t) => t.kind !== '추정'))],
        ['묵시과업', fmt(tasks.filter((t) => t.kind === '추정'))],
        ['제한사항', s(m.must) || s(m.mustNot) ? `준수: ${or(m.must)} / 금지: ${or(m.mustNot)}` : NA],
        ['사실 · 가정', or(m.facts)],
        ['최초 지휘관 의도', or(m.intent)],
        ['계획지침', or(m.guide2)],
        ['CCIR · EEFI', or(m.ccir)]
      ];
    }
    case 2: {
      const cp = Array.isArray(c.cp) ? c.cp : [];
      const FW = def ? ['경계', '주방어', '예비/역습'] : ['결정적 작전', '형성 작전', '지속 작전'];
      return [
        prod([3]),
        ...cp.slice(0, 4).map((x, i) => [`상대적 전투력 ${i + 1}`, x ? `아 ${or(x.own)} : 적 ${or(x.enemy)} · ${or(x.ratio)} · ${or(x.eval)}` : NA]),
        ...coas.flatMap((k) => [
          [`방책 ${k} 작전의 틀`, (c.cells?.[k] || []).some(s) ? (c.cells[k] || []).map((x, i) => `${FW[i] || i + 1}: ${or(x)}`).join(' / ') : NA],
          [`방책 ${k} 작전개념`, or(c.concept?.[k])]
        ])
      ];
    }
    case 3: {
      const rows = Object.entries(w.rows || {}).flatMap(([k, list]) => (list || []).map((x, i) => [`방책 ${k} · 사건 ${i + 1}`, `${or(x.time)} · ${or(x.own)} → ${or(x.enemy)} → ${or(x.counter)}` + (x.key ? ' · 결정적 사건' : '')]));
      const sync = Object.values(w.sync || {}).reduce((n, v) => n + (v && typeof v === 'object' ? Object.values(v).filter((x) => s(x)).length : s(v) ? 1 : 0), 0);
      const rev = Object.entries(w.revised || {}).filter(([, x]) => s(x));
      return [
        prod([4]),
        ...(rows.length ? rows : [['행동–대응–역대응', NA]]),
        ['동시통합', `6개 기능 × 4개 국면 중 ${sync}/24칸 작성`],
        ...(rev.length ? rev.map(([k, x]) => [`보완된 방책 ${k}`, x]) : [['보완된 방책', NA]])
      ];
    }
    case 4: {
      const T = decTotals(d, coas);
      const crit = Array.isArray(d.crit) ? d.crit : [];
      return [
        prod([5, 6]),
        ...coas.map((k) => [`방책 ${k}`, (T ? `${T.rank ? '순위 합계' : '가중 합계'} ${T.tot[k]} · ${T.pos(k)}순위 · ` : '') + `장점: ${or(d.pros?.[k]?.pro)} / 단점: ${or(d.pros?.[k]?.con)}`]),
        ['평가요소', crit.length ? `${d.method === 'rank' ? '순위법' : '점수법'} · ` + crit.map((x) => `${or(x.name)}${x.w != null && d.method !== 'rank' ? ` (${x.w})` : ''}`).join(' · ') : NA],
        ['건의 근거', or(d.recommend)],
        ['지휘관 결심', or(d.decision)],
        ['조정 · 보완', or(d.adjust)]
      ];
    }
    case 5: {
      const an = Array.isArray(o.annex) ? o.annex : [];
      const ms = mission5W(m);
      return [
        prod([7]),
        ['1. 상황', or(o.situation)],
        ['2. 임무', s(o.mission) || (ms ? `${ms} (2단계 재기술 임무 연결)` : NA)],
        ['지휘관 의도', s(o.intent) || s(o.keytasks) || s(o.endstate) ? `목적: ${or(o.intent)} · 핵심과업: ${or(o.keytasks)} · 최종상태: ${or(o.endstate)}` : NA],
        ['3.가 작전개념', (o.concept || []).some(s) ? (o.concept || []).map((x, i) => `${i + 1}) ${or(x)}`).join(' / ') : NA],
        ['3.나 예하부대 과업', or(o.subTasks)],
        ['3.다 협조지시', or(o.coord)],
        ['4. 지속지원', or(o.sustain)],
        ['5. 지휘통신', or(o.c2)],
        ['부록', `${an.filter(Boolean).length} / ${ANNEXES.length} · ` + (an.some(Boolean) ? ANNEXES.filter((_, i) => an[i]).map((x) => x[0]).join(' · ') : '없음')]
      ];
    }
    default: return [];
  }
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

const btn = { height: 44, minWidth: 44, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, color: C.ink };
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
    <div role="dialog" aria-label="작성 과정 재생" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(15,20,17,0.62)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '40px 0', boxSizing: 'border-box' }}>
      <div style={{ width: 760, maxHeight: '100%', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontFamily: "'IBM Plex Sans KR', sans-serif", color: C.ink }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>작성 과정 재생 <span style={{ fontSize: 13, fontWeight: 500, color: C.sub }}>· 답안 {sub.code} · 기록 {events.length}건</span></h2>
          <label style={{ fontSize: 12, color: C.sub, display: 'flex', alignItems: 'center', gap: 6 }}>지도 방책
            <select value={coa} onChange={(e) => setCoa(e.target.value)} style={{ height: 40, borderRadius: 8, border: `1px solid ${C.input}`, fontSize: 13, padding: '0 6px' }}>
              {coas.map((k) => <option key={k} value={k}>방책 {k}</option>)}
            </select>
          </label>
          <button onClick={onClose} style={btn}>닫기</button>
        </div>
        <div style={{ height: 380, flex: 'none', position: 'relative', border: `1px solid ${C.line}`, borderRadius: 8, overflow: 'hidden', background: '#D5D9CE' }}>
          <Map data={data} active={onLayer} showEnemy showFriendly showFire showObstacle showIntel showSustain showC2 />
          <div style={{ position: 'absolute', left: 8, top: 8, padding: '4px 10px', borderRadius: 999, background: 'rgba(31,42,36,0.92)', color: '#FFFFFF', fontSize: 12 }}>
            {hhmm(ev.at)} · 시작 +{Math.max(0, Math.round((at - t0) / 60000))}분 · 도/서식 {nLayers}종 표시
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].map((k, n) => (
            <span key={k} style={{ flex: 1, textAlign: 'center', padding: '4px 0', borderRadius: 6, fontSize: 11, fontWeight: 600, background: ev.step === k ? C.green : '#E2E6DF', color: ev.step === k ? '#FFFFFF' : C.sub }}>{BARS[n][1]}</span>
          ))}
        </div>
        <div style={{ padding: '8px 12px', borderRadius: 8, background: C.greenL, border: `1px solid ${C.green}`, fontSize: 14, fontWeight: 600 }}>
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
        <div style={{ flex: 1, minHeight: 80, overflowY: 'auto', border: `1px solid ${C.line}`, borderRadius: 8 }}>
          {events.map((e, n) => (
            <button key={n} id={'replay-ev-' + n} onClick={() => { setPlay(false); setI(n); }} style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'center', minHeight: 40, padding: '0 12px', border: 'none', borderBottom: `1px solid #EEF0EB`, background: n === i ? C.greenL : n < i ? '#FAFBF9' : '#FFFFFF', textAlign: 'left', fontSize: 13, color: n <= i ? C.ink : C.sub }}>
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
    if (!self.state.key || self.state.keyTask !== ctx.task.id) api.get(`/tasks/${ctx.task.id}/keysub`).then((r) => { if (!self.dead) self.setState({ key: r.submission || null, keyTask: ctx.task.id }); }).catch(() => {});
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
    const gc = res.done === 0 ? ['#E2E6DF', '#3D4640'] : pass ? ['#DCE7D0', '#2A3F1A'] : ['#FBE9E7', '#8C1D17'];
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
      const cc = s_ && (s_.gradeIndex <= 4 ? ['#DCE7D0', '#2A3F1A', '#4A6B2F'] : ['#FBE9E7', '#8C1D17', '#B3261E']);
      const desc = !s_ ? descTxt : (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }} title={`AI 제안 ${s_.grade} — ${s_.reason}\n${descTxt}`}>
          <span style={{ flex: 'none', color: C.sub }}>AI 제안</span>
          <span style={{ flex: 'none', padding: '1px 7px', borderRadius: 4, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, fontWeight: 700, background: cc[0], color: cc[1], border: `1px solid ${cc[2]}` }}>{s_.grade}</span>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: C.sub }}>{s_.reason}{has ? ` · 교관 ${GRADES[sel][0]} (환산 ${(a.w * GRADES[sel][1] / 100).toFixed(1)} / ${a.w})` : ''}</span>
          <button onClick={() => (second ? self.setState({ msg: '2차 채점은 AI 제안을 따로 확인합니다' }) : change(self, { scores: { ...g.scores, [i]: s_.gradeIndex } }))} aria-label={`${a.name} AI 제안 ${s_.grade} 확인`} aria-pressed={!!on}
            style={{ flex: 'none', height: 30, padding: '0 10px', borderRadius: 6, fontSize: 12, fontWeight: 700, border: `1px solid ${on ? C.green : C.input}`, background: on ? C.green : '#FFFFFF', color: on ? '#FFFFFF' : C.ink }}>
            {on ? '확인됨' : '확인'}
          </button>
        </span>
      );
      return {
        name: a.name, w: a.w, desc, descColor: has ? '#1A211D' : '#6B736D', aiIndex: s_ ? s_.gradeIndex : null,
        jump: () => self.setState({ tab: i }),
        opts: GRADES.map((G, gi) => ({
          v: G[0], aria: a.name + ' ' + G[0],
          pick: () => change(self, { scores: { ...g.scores, [i]: sel === gi ? null : gi } }),
          bg: sel === gi ? (gi <= 4 ? '#4A6B2F' : '#8C1D17') : '#FFFFFF', fg: sel === gi ? '#FFFFFF' : '#1A211D', bd: sel === gi ? (gi <= 4 ? '#4A6B2F' : '#8C1D17') : '#C2C9BF'
        }))
      };
    });
    const common = COMMON.map((n, i) => {
      const x = Number(g.common[i]) || 0;
      return { name: n, st: ['', '· 양호', '· 보완'][x], pick: () => change(self, { common: { ...g.common, [i]: (x + 1) % 3 } }), bg: ['#FFFFFF', '#E4EDD8', '#F6E7C8'][x], fg: ['#1A211D', '#2A3F1A', '#7A4700'][x], bd: ['#C2C9BF', '#4A6B2F', '#B8860B'][x] };
    });
    const tags = fatal.map((t) => {
      const on = g.tags.includes(t);
      return { name: t, on, pick: () => change(self, { tags: on ? g.tags.filter((x) => x !== t) : [...g.tags, t] }), bg: on ? '#FBE9E7' : '#FFFFFF', fg: on ? '#8C1D17' : '#1A211D', bd: on ? '#B3261E' : '#C2C9BF' };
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
    const runAi = async () => {
      if (!loaded || st.aiBusy) return;
      if (sub.status !== 'submitted') { self.setState({ msg: DRAFT_MSG, msgWarn: true }); return; }
      self.setState({ aiBusy: true, msg: 'AI 비교 중… (답안지와 항목별 비교)', msgWarn: false });
      try {
        const r = await api.post(`/submissions/${sub.id}/compare`);
        if (self.dead) return;
        const n = (r.ai.items || []).length, na = Object.keys(r.ai.areas || {}).length;
        const warn = (r.ai.errors || []).length ? ' · ' + r.ai.errors.join(' / ') : (r.ai.skipped || []).length ? ` · 답안지에 없는 ${r.ai.skipped.map((t) => ['1', '2', '3', '4', '5·6', '7'][t]).join('·')}단계는 비교하지 않음` : '';
        self.setState((x) => ({ aiBusy: false, msgWarn: !!(r.ai.errors || []).length, msg: `AI 비교 완료 · 항목 ${n} · 영역 제안 ${na} — 제안은 [확인]을 눌러야 등급에 들어갑니다${warn}`, d: { ...x.d, grade: x.d.grade ? { ...x.d.grade, ai: r.ai } : r.grade } }));
      } catch (e) {
        if (self.dead) return;
        const m = e.status === 409 && /답안지/.test(e.message) ? '답안지가 없습니다 — 과제 출제 › 채점 기준 › 답안지 쓰기, 또는 답안 평가 › 모범답안' : e.status === 503 ? '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)' : e.message;
        self.setState({ aiBusy: false, msg: m, msgWarn: true });
      }
    };
    const aiBtn = { height: 36, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.green}`, background: st.aiBusy ? '#F1F5EC' : '#FFFFFF', color: C.green, fontSize: 12, fontWeight: 700, flex: 'none', whiteSpace: 'nowrap' };

    return {
      cur: {
        name: !loaded ? (st.err ? '답안 없음' : '불러오는 중…') : blind ? '블라인드' : sub.student?.name || '—',
        code: sub.code || '—', time: sub.submittedAt ? hhmm(sub.submittedAt) : '—', min: totalMin || 0, status: status || '—', chipBg: cc[0], chipFg: cc[1]
      },
      prev: () => go(pos.prev), next: () => go(pos.next),
      tabs: areas.map((a, i) => ({ name: a.name, pick: () => self.setState({ tab: i }), bar: tab === i ? '#4A6B2F' : 'transparent', fw: tab === i ? '700' : '500', fg: tab === i ? '#1A211D' : '#59625C' })),
      isLayer: tab === 2 && !st.mapText, notLayer: tab !== 2 || st.mapText,
      // 학생 답안 + 그 아래 모범답안 (같은 이름의 항목 · 산출물 줄 빼고)
      lines: lines.map(([label, text]) => { const k = label && label !== '산출물' ? keyLines.get(label) : null;
        return { label, text: k ? <><span style={{ display: 'block' }}>{text}</span><span style={{ display: 'block', marginTop: 6, padding: '6px 8px', borderRadius: 6, background: '#EEF4FB', color: '#1E4A78', fontSize: 13, lineHeight: 1.5 }}><b style={{ fontSize: 12 }}>모범답안</b> · {k}</span></> : text }; }),
      rubric, common, tags, total: res.total, done: res.done, grade: gradeTxt, gradeBg: gc[0], gradeFg: gc[1],
      cand, sec, candBox: cand ? '#4A6B2F' : '#FFFFFF', secBox: sec ? '#4A6B2F' : '#FFFFFF',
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
          case 'a:답안 평가': return { onClick: (e) => e.preventDefault(), 'aria-current': 'page' };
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
          case 'div#25': return { style: { height: '420px', position: 'relative', border: '1px solid #D3D8D0', borderRadius: '8px', overflow: 'hidden', background: '#E6EAE0' } };
          case 'div#26': return { style: { position: 'absolute', inset: 0 } };
          case 'div#37': return { style: { display: 'none' } };
          case 'div#39': return { ref: self.textBoxRef, style: { padding: '10px 14px 12px', display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 auto', minHeight: 300, boxSizing: 'border-box', overflowY: 'auto', /* 칸 높이 가득 (300px 고정이라 다섯 줄만 보였다) */ position: 'relative' } };
          case 'span#43': { const t = lines[idx[0]]; return t && t[1] === NA ? { style: { flex: '1', fontSize: '14px', lineHeight: '1.5', color: '#6B736D' } } : undefined; }
          case 'button:작성 과정 재생': return { onClick: () => loaded && self.setState({ replay: true }), disabled: !loaded };
          // the 소요시간 row holds the 「AI 비교」 button too: label left, buttons right
          case 'div#45': return { style: { display: 'flex', alignItems: 'center', gap: '8px' } };
          // with AI 제안 lines the rubric is taller: the section scrolls inside itself (the page does not)
          case 'section:루브릭': return ai ? { style: { flex: '1', minHeight: '0', background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: '12px', padding: '8px 14px 10px', display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' } } : undefined;
          case 'span#46': return { style: { fontSize: '12px', fontWeight: '600', flex: '1', whiteSpace: 'nowrap' } };
          // the AI-suggested 등급 is outlined (dashed) until the instructor picks a grade for the area
          case 'button#67': { const r = rubric[idx[0]]; return r && r.aiIndex === idx[1] && g.scores[idx[0]] !== idx[1] ? { style: { width: '38px', height: '44px', borderRadius: '6px', fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', fontWeight: '600', background: '#F1F5EC', color: '#1A211D', border: '2px dashed #4A6B2F' }, title: 'AI 제안 등급' } : undefined; }
          // the desc line carries the AI 제안 + [확인] (an element, not text) when a suggestion exists
          case 'span#68': return rubric[idx[0]] && rubric[idx[0]].aiIndex !== null ? { style: { fontSize: '11px', lineHeight: '1.35', color: rubric[idx[0]].descColor, display: 'block', minWidth: 0 } } : undefined;
          case 'textarea:잘한 점 · 보완할 점': return field(g.comment, (x) => change(self, { comment: x }), !loaded);
          case 'span#84': return { style: { flex: '1', textAlign: 'right', fontSize: '12px', color: st.save === 'error' || st.msgWarn ? C.warn : C.sub }, role: 'status', children: firstNote + saveTxt };
          case 'button:답안 보기': return { style: { height: '44px', padding: '0 12px', border: '1px solid #C2C9BF', borderRadius: '8px', background: '#FFFFFF', fontSize: '13px', color: '#1A211D', cursor: 'pointer', flex: 'none' } }; // 밑줄 링크 → 단추 (모바일 검수 2026-10-30)
          case 'button:평가 저장 · 다음 답안': return {
            disabled: !loaded, ...(!loaded ? { style: { height: '48px', padding: '0 24px', borderRadius: '8px', border: 'none', background: '#4A6B2F', color: '#FFFFFF', fontSize: '16px', fontWeight: '700', opacity: 0.4 } } : {}),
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
          case 'div#3': return [<InstLinks key="lead" id={ctx.task.id} part="lead" />, <HomeLink key="home" />];
          case 'a:학습자료': return <InstLinks key="tail" id={ctx.task.id} part="tail" />;
          // 7단계: 학생이 제출한 작전명령을 학생 「전체 미리보기」 와 같은 모양으로 (본문 · 부록 투명도 그림 · 전투편성표) — 교관 2026-10-30 「교관이 확인하게 만들어」
          case 'span#40': return tab === 5 && loaded ? <button key="ordview" type="button" onClick={() => self.setState({ ordView: true })} style={{ height: 44, padding: '0 16px', borderRadius: 8, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', alignSelf: 'flex-start', marginTop: 6 }}>작전명령 보기</button> : null;
          case 'button:작성 과정 재생':
            // 「AI 비교」 next to 작성 과정 재생 (the row is shown with the map and with the text) + the stored result's counts
            return (
              <Fragment>
                {ai && !st.aiBusy && (
                  <span role="status" style={{ fontSize: 11, color: C.sub, flex: 'none', whiteSpace: 'nowrap' }} title={`AI 비교 ${hhmm(ai.at)} · ${ai.model || ''}`}>
                    AI {hhmm(ai.at)} · {['일치', '부분', '누락', '상이'].map((v) => <span key={v} style={{ color: VERDICT[v][1], fontWeight: 600 }}>{v} {aiCount(v)} </span>)}
                  </span>
                )}
                <button onClick={runAi} disabled={!loaded || st.aiBusy} aria-busy={st.aiBusy} title="답안지(모범답안)와 항목별로 비교해 판정 · 등급 제안을 받습니다" style={{ ...aiBtn, opacity: !loaded ? 0.5 : 1 }}>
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
              <span style={{ flex: 'none', width: 180, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }} aria-label={`AI 판정 ${a.verdict}`}>
                <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: cc[0], color: cc[1], border: `1px solid ${cc[2]}` }}>AI {a.verdict}</span>
                {a.note && <span style={{ fontSize: 11, lineHeight: 1.3, color: C.sub }}>{a.note}</span>}
              </span>
            );
          }
          case 'span#11':
            return <span style={{ fontSize: '12px', color: '#59625C' }}>{!loaded ? '— / —' : pos.index < 0 ? `— / ${pos.total} · 제출 전 (버전 미고정)` : `${pos.index + 1} / ${pos.total} · 제출 버전 고정 ${hhmm(sub.submittedAt)}`}</span>;
          case 'div#36':
            return (
              <div style={{ position: 'absolute', left: '8px', bottom: '8px', zIndex: 3, padding: '4px 10px', borderRadius: '999px', background: 'rgba(31,42,36,0.92)', color: '#FFFFFF', fontSize: '12px', pointerEvents: 'none' }}>
                주석 {annCount(ann)}개 · 교관 레이어 별도 저장{st.savedAt ? ' ' + hhmm(st.savedAt) : ''} · {st.ann ? tool[0] : '숨김'}
              </div>
            );
          case 'button#19':
            if (idx[0] !== LAY.length - 1) return null;
            return (
              <Fragment>
                <select aria-label="지도 방책" value={coa} onChange={(e) => self.setState({ coa: e.target.value })} style={{ height: '40px', padding: '0 6px', borderRadius: '999px', fontSize: '13px', fontWeight: 600, border: '1.5px solid #C2C9BF', background: '#FFFFFF', color: C.ink }}>
                  {coas.map((k) => <option key={k} value={k}>방책 {k}</option>)}
                </select>
                <button onClick={() => self.setState({ mapText: true })} style={{ height: '40px', padding: '0 9px', borderRadius: '999px', fontSize: '13px', fontWeight: 600, border: '1.5px solid #C2C9BF', background: '#FFFFFF', color: C.ink }}>서술 보기</button>
              </Fragment>
            );
          case 'span#40':
            if (tab === 2 && st.mapText) return <button onClick={() => self.setState({ mapText: false })} style={{ alignSelf: 'flex-start', height: 36, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 12, flex: 'none' }}>지도 보기 (도/서식 · 교관 펜)</button>;
            return null;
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
              <div role="dialog" aria-modal="true" aria-label="작전명령" style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(20,28,24,0.55)', display: 'flex', padding: 12 }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 12, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px 0 18px', height: 56, borderBottom: `1px solid ${C.line}` }}><b style={{ flex: 1, fontSize: 17 }}>작전명령 (학생 제출본)</b><button type="button" onClick={() => self.setState({ ordView: false })} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.line}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button></div>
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
      if (this.context && this.context.role === 'instructor') load(this);
      this.measure();
    }
    componentDidUpdate() { this.measure(); }
    componentWillUnmount() {
      this.dead = true;
      window.removeEventListener('beforeunload', this.onUnload);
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
