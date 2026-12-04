// MDMP rules shared by the server and the web app (one source for progress, grading and labels).
// Step data (submission.steps) — keys per step, written by the step screens (the 교관 답안지 · is_key 제출도 같은 모양):
//   rcv  1 계획·명령수령  { guide, tRecv, tH, tIssue,   (옛 답안의 acts — 주요 활동 체크 — 는 읽지 않는다: 답이 아니라 안내로 바뀜)
//                          wnoMission, wnoOrder }   (옛 답안: briefAt · briefTo · briefNote · assess · initial 글 칸도 읽는다)
//   msn  2 임무분석      { tasks:[{kind:'명시'|'추정', text, essential, purpose}], must, mustNot, facts,
//                          problem, who, when, where, what, why, intent, guide2, ccir }
//   coa  3 방책수립      { cp:[{own, enemy, ratio, eval}×4], coas:['1'…'5'], fw:{coa:idx (COA_FW)}, cells:{coa:[3]}, concept:{coa:text} }
//   war  4 방책분석      { stage, coa, method, enemyCoa, rows:{coa:[{time, own, enemy, counter, key}]}, sync:{coa:{'r-e':text}},
//                          fire:{coa:{shapeId:{means, prio, dp, cond}}}, sust:{coa:{'r-e':text}}, etc:{coa:[{title, text}]}, revised:{coa:text} }
//   dec  5·6 비교·승인   { method:'rank'|'score', pros:{coa:{pro, con}}, crit:[{name, w, vals:{coa:n}}], recommend, approved, decision, adjust }
//   ord  7 명령 완성     { doc (작전명령서 편집기 묶음), sitEnemy, sitOwn, sitAttach, mission, intent, keytasks, endstate, concept:[3],
//                          subTasks, coord, sustain, c2 }   (doc 에서 뽑은 칸 — pages/student/OrderEditor fieldsOfDoc · 옛 답안: situation 한 칸)

export const STEPS = [
  { n: 1, key: 'rcv', name: '계획·명령수령', screen: 'Main' },
  { n: 2, key: 'msn', name: '임무분석', screen: 'Mission' },
  { n: 3, key: 'coa', name: '방책수립', screen: 'COA' },
  { n: 4, key: 'war', name: '방책분석', screen: 'Wargame' },
  { n: 5, key: 'dec', name: '방책비교', screen: 'Decision' },
  { n: 6, key: 'dec', name: '방책승인', screen: 'Approve' },
  { n: 7, key: 'ord', name: '명령완성·하달', screen: 'Order' }
];
// 3단계 작전의 틀 — coa.fw[coa] = 이 표의 번호, coa.cells[coa][0..2] = 그 구분의 세 칸 (screens/COA.jsx · Order.jsx 와 같은 표)
export const COA_FW = {
  atk: [['시/공간적 구분', ['적지종심 작전', '근접 작전', '후방지역 작전']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]],
  def: [['시/공간적 구분', ['경계지역 작전', '주방어지역 작전', '예비진지 · 역습']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]]
};
// 도/서식 8종 (layer keys) — 'org' is the 전투편성 (separate editor)
export const LAYERS = [
  { key: 'enemy', name: '적 방책' }, { key: 'org', name: '전투편성' }, { key: 'intel', name: '정보' }, { key: 'friendly', name: '기동 (방책도)' },
  { key: 'fire', name: '화력' }, { key: 'obstacle', name: '방호' }, { key: 'sustain', name: '지속지원' }, { key: 'c2', name: '지휘통제' }
];
// what the student draws: all 8 — 적 방책 (최유력) 도 학생이 그린다 (시안 · 사용자 2026-11-12). 상급부대 적 상황 투명도는 그 밑의 참고
export const STUDENT_LAYERS = LAYERS;
export const MAP_LAYERS = ['enemy', 'friendly', 'intel', 'fire', 'obstacle', 'sustain', 'c2'];
// 적 방책 두 판 (사용자 2026-11-18 「적방책에 최유력은 있는데 최위험이 누락」): 'enemy' = 최유력 · 'enemyW' = 최위험 — 둘 다 모든 방책 공통 (coa 'common')
//   적 방책 편집기에서 두 판을 고르고 (4단계 「최유력 · 최위험」 과 같은 단추), 4단계에서 최위험을 고르면 지도에 최위험 판이 깔린다.
//   MAP_LAYERS (탭 · 목록) 에는 넣지 않는다 — 「적 방책」 탭 안의 두 번째 판. 저장 · 보관함 검사는 DRAW_LAYERS
export const ENEMY_BOARDS = [['enemy', '최유력'], ['enemyW', '최위험']];
export const isEnemyLayer = (k) => k === 'enemy' || k === 'enemyW';
export const DRAW_LAYERS = [...MAP_LAYERS, 'enemyW'];
// 부록 7종 (7단계) ↔ 도/서식
export const ANNEXES = [['전투편성표', 'org'], ['정보', 'intel'], ['기동', 'friendly'], ['화력', 'fire'], ['방호', 'obstacle'], ['지속지원', 'sustain'], ['지휘 · 통제', 'c2']]; // 시안의 부록 7종 (부록 8 「동시통합도 · 결심지원형판」 은 뺌 — 교관 2026-10-30 ㅇㅇ)
// 7단계 1. 상황 — 가. 적군 · 나. 아군 · 다. 배속 및 파견 세 칸 (sitEnemy · sitOwn · sitAttach); 옛 답안의 한 칸 (situation) 도 읽는다
//   라. 가정 (sitAssume) 은 7단계 문서에서 — 문서에만 남고 채점 · 미리보기에 안 갔다 (QA 2026-11-18) · 비어 있으면 줄을 쓰지 않는다
export const SIT = [['sitEnemy', '가. 적군'], ['sitOwn', '나. 아군'], ['sitAttach', '다. 배속 및 파견'], ['sitAssume', '라. 가정']];
export function situationText(o = {}) {
  const parts = SIT.filter(([k]) => String(o[k] || '').trim());
  if (!parts.length) return String(o.situation || '').trim();
  return SIT.filter(([k]) => k !== 'sitAssume' || String(o[k] || '').trim()).map(([k, n]) => `${n}\n${String(o[k] || '').trim() || '(미작성)'}`).join('\n\n');
}
// recommended object count per layer (도/서식 편집기 「권장 lo–hi · 현재 n」)
export const LAYER_COUNTS = { enemy: [6, 12], enemyW: [6, 12], friendly: [8, 16], intel: [3, 8], fire: [4, 10], obstacle: [3, 8], sustain: [3, 6], c2: [3, 6] };

export const filled = (v) => typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) ? v.length > 0 : v != null && v !== false;
// 전투편성 기본 편성 (공격 / 방어 — 원본 시안의 대대 편성): 전투편성 화면 (screens/taskOrg/units.js) 의 처음 모습 · 모범답안 AI 채우기의 전투편성 초안
const ORG_U = (id, name, role, rel, parent, support = '', echelon = '15', branch = '121100', hq = false) => ({ id, name, role, rel, cmd: '', strength: '', mission: '', parent, support, echelon, branch, hq });
export const ORG_DEFAULT = {
  atk: [ORG_U('u0', '대대본부', '지휘', '편성', null, '', '16', '121100', true), ORG_U('u1', '1중대', '조공', '편성', 'u0'), ORG_U('u2', '2중대', '주공', '편성', 'u0'), ORG_U('u3', '3중대', '예비', '편성', 'u0'), ORG_U('u4', '화기중대', '화력지원', '편성', 'u0', '', '15', '130800'),
    ORG_U('u5', '전차소대', '주공 지원', '배속', 'u2', 'u2', '14', '120500'), ORG_U('u6', '공병소대', '장애물 개척', '배속', 'u2', 'u2', '14', '140700'), ORG_U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0', '', '16', '130300')],
  def: [ORG_U('u0', '대대본부', '지휘', '편성', null, '', '16', '121100', true), ORG_U('u1', '1중대', '경계', '편성', 'u0'), ORG_U('u2', '2중대', '주전투', '편성', 'u0'), ORG_U('u3', '3중대', '예비', '편성', 'u0'), ORG_U('u4', '화기중대', '화력지원', '편성', 'u0', '', '15', '130800'),
    ORG_U('u5', '전차소대', '역습 지원', '배속', 'u3', 'u3', '14', '120500'), ORG_U('u6', '공병소대', '장애물 구축', '배속', 'u2', 'u2', '14', '140700'), ORG_U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0', '', '16', '130300')]
};
// 5단계 방책비교: 방법을 고르지 않았으면 순위법 (학생 화면 기본값) · 총계 = Σ 가중치 × 값 (순위법은 작을수록 · 점수법은 클수록 앞)
//   학생 화면 · AI 비교 글 · 교관 보기가 같이 쓴다 (코드 점검 2026-11-13 — 화면과 채점이 서로 다른 방법 · 총계로 읽었다)
export const decRank = (d) => d?.method !== 'score';
// 승인 방책 (6단계): 「승인 방책」 칩 → 결심 글의 「방책 n」 — 둘 다 없으면 null (7단계는 「아직 승인 안 함」 으로 본다)
// 보여 줄 방책 (mainCoaOf): 승인 방책 → 건의 글 → 4단계 분석 방책 → last (기본 첫 방책 · 1)
//   7단계 · AI 비교 · 도식 글 · 교관 답안 보기 · 학습자료 · 학생 결과가 같이 쓴다 (코드 점검 2026-11-13 — 화면마다 규칙이 넷이라
//   칩과 결심 글이 다르면 서로 다른 방책을 띄우고 비교했다). coas 를 주면 그 안의 번호만
const coaIn = (k, coas) => (k && (!coas || !coas.length || coas.includes(k)) ? k : null);
const coaInText = (s, coas) => coaIn(String(s || '').match(/방책\s*(\d+)/)?.[1], coas);
export function approvedCoa(dec = {}, coas = null) {
  return coaIn(dec?.approved != null && dec.approved !== '' ? String(dec.approved) : null, coas) || coaInText(dec?.decision, coas);
}
// 7단계 작전개념 → [[구성요소 이름 | null, 글] …]: 작전명령서 문서에서 뽑은 것은 글 한 덩어리 (concept = [전체, '', ''] — OrderEditor
//   fieldsOfDoc) 라 구성요소로 쪼개지 않는다 ([[null, 전체]]). 세 칸에 나눠 쓴 예전 답안 · 3단계에서 넘어온 것은 구성요소마다
//   (코드 점검 2026-11-13 — 전체가 첫 구성요소 이름 밑으로 들어가고 나머지 둘은 「(미기재)」로 AI 에 갔다)
export function ordConcept(concept, names = []) {
  const c = (Array.isArray(concept) ? concept : []).map((x) => String(x ?? '').trim());
  if (!c.some(Boolean)) return [];
  if (c[0] && !c.slice(1).some(Boolean)) return [[null, c[0]]];
  return [0, 1, 2].map((i) => [names[i] || String(i + 1), c[i] || '']);
}
export function mainCoaOf(steps = {}, coas = null, last = null) {
  const list = coas || (Array.isArray(steps?.coa?.coas) ? steps.coa.coas.map(String) : null);
  return approvedCoa(steps?.dec || {}, list) || coaInText(steps?.dec?.recommend, list) || coaIn(steps?.war?.coa != null ? String(steps.war.coa) : null, list) || last || list?.[0] || '1';
}
const decNum = (x) => { const n = Number(String(x ?? '').trim()); return String(x ?? '').trim() !== '' && Number.isFinite(n) ? n : 0; };
export const decTotal = (crit, k) => (Array.isArray(crit) ? crit : []).reduce((s, r) => s + decNum(r?.w) * decNum(r?.vals?.[k]), 0);
const all = (...v) => v.every(filled);
// 방책마다 따지는 산출물: { done, miss: 빈 방책 번호 } (miss 는 방책이 둘 이상이고 빈 것이 있을 때만)
const per = (coas, ok) => { const miss = coas.filter((k) => !ok(k)); return { done: !miss.length, ...(miss.length && coas.length > 1 ? { miss } : {}) }; };

// latest version per (layer, coa) of saved 도/서식; 'common' counts for every COA
export function latestOverlays(overlays = [], coa) {
  const m = {};
  for (const o of overlays) {
    if (coa && o.coa !== coa && o.coa !== 'common') continue;
    const k = o.layer;
    if (!m[k] || o.version > m[k].version || (o.version === m[k].version && o.id > m[k].id)) m[k] = o;
  }
  return m;
}

// Required outputs per step: [{name, done}] — the counts shown as 「n / m」 on the steps, the queue dots and 「단계 부실」.
// need = what the task asks for (task.need, 교관 과제 출제 › 세부 설정):
//   outputs { '<step-1>-<i>': false } drops that item · layers [bool × 8, LAYERS order] = the 도/서식 the 3단계 「도/서식」 counts
export const needLayers = (need) => STUDENT_LAYERS.filter((l) => !Array.isArray(need?.layers) || need.layers[LAYERS.indexOf(l)] !== false);
export function stepOutputs(steps = {}, overlays = [], orgs = [], need = null) {
  const out = allOutputs(steps, overlays, orgs, needLayers(need));
  const req = need?.outputs;
  if (!req) return out;
  for (const n of [1, 2, 3, 4, 5, 6, 7]) out[n] = out[n].filter((_, i) => req[n - 1 + '-' + i] !== false);
  return out;
}
function allOutputs(steps, overlays, orgs, layers = STUDENT_LAYERS) {
  const r = steps.rcv || {}, m = steps.msn || {}, c = steps.coa || {}, w = steps.war || {}, d = steps.dec || {}, o = steps.ord || {};
  const coas = Array.isArray(c.coas) && c.coas.length ? c.coas : ['1', '2', '3'];
  // 그린 것이 있는 도/서식만 (방책 · 층마다 마지막 판에 부호 · 선이 하나라도) — 전에는 빈 판도 「있음」 으로 셌다
  //   (사용자 2026-11-13 「배포 단계에서 도식도 확인 안 되는 듯」: 3단계 화면은 「현재 0 (부족)」 인데 배포 점검은 통과)
  const lastOv = new Map();
  for (const x of overlays) { const k = x.layer + '|' + x.coa; const p = lastOv.get(k); if (!p || (x.version || 0) >= (p.version || 0)) lastOv.set(k, x); }
  const drawn = (x) => (Array.isArray(x.shapes) && x.shapes.length > 0) || (Array.isArray(x.strokes) && x.strokes.length > 0);
  const lastOrg = new Map();
  for (const x of orgs) { const p = lastOrg.get(x.coa); if (!p || (x.version || 0) >= (p.version || 0)) lastOrg.set(x.coa, x); }
  const kinds = new Set([...[...lastOv.values()].filter(drawn).map((x) => x.layer), ...([...lastOrg.values()].some((x) => Array.isArray(x.units) && x.units.length) ? ['org'] : [])]);
  const cp = Array.isArray(c.cp) ? c.cp : [];
  const rows = Object.values(w.rows || {}).flat();
  // 통합전투력운용도표: 방책마다 { [coa]: { 'r-c': text } } (옛 평평한 모양도 읽는다) — 한 방책이라도 24칸을 다 채우면 됨
  const syncCells = (sy) => Object.values(sy || {}).map((v) => (v && typeof v === 'object' ? Object.values(v).filter(filled).length : filled(v) ? 1 : 0));
  const syncMax = (sy) => { const c = syncCells(sy); const nested = Object.values(sy || {}).some((v) => v && typeof v === 'object'); return nested ? Math.max(0, ...c) : c.reduce((a, b) => a + b, 0); };
  const sync = w.sync || {};
  const crit = Array.isArray(d.crit) ? d.crit : [];
  // 부록 = 그린 도/서식 (끄지 않은 것) — 7단계 화면 (screens/Order.jsx annexOn) 과 같은 규칙. 전에는 o.annex 만 세어 제출 전까지 늘 0 이었다
  //   (부록 켜고 끄기 단추가 숨어 있어 학생이 값을 넣을 수 없다 — QA 2026-11-18)
  const annexOn = ANNEXES.filter(([, kind], i) => kinds.has(kind) && (o.annex?.[i] ?? true) !== false).length;
  return {
    1: [
      { name: '지휘관 최초 계획지침', done: filled(r.guide) },
      { name: '최초 시간사용계획', done: all(r.tRecv, r.tH) },
      { name: '준비명령', done: all(r.wnoMission, r.wnoOrder) }
      // 주요 활동 (현상황 고지 · 현행작전평가 · 최초 상황평가) 은 산출물이 아니다 — 답안 위 안내 줄로만 (사용자 2026-11-20 「답안에 체크를 하는게 너무 이상해」)
    ],
    2: [
      { name: '문제규정', done: filled(m.problem) },
      { name: '과업 목록', done: (m.tasks || []).some((t) => filled(t.text)) && (m.tasks || []).some((t) => t.essential) },
      { name: '사실·가정·제한사항', done: all(m.must, m.mustNot, m.facts) },
      { name: '임무진술', done: all(m.who, m.when, m.where, m.what, m.why) },
      { name: '최초 지휘관 의도', done: filled(m.intent) },
      { name: 'CCIR · EEFI', done: filled(m.ccir) }
    ],
    3: [
      { name: '상대적 전투력 비교', done: cp.length >= 4 && cp.slice(0, 4).every((x) => x && all(x.own, x.enemy, x.ratio, x.eval)) },
      // miss = 빈 방책 번호 (배포 단계 출제 점검 「작전의 틀 — 방책 2」)
      { name: '작전의 틀', ...per(coas, (k) => (c.cells?.[k] || []).filter(filled).length === 3) },
      { name: '작전개념', ...per(coas, (k) => filled(c.concept?.[k])) },
      { name: `도/서식 ${layers.length}종`, done: layers.every((l) => kinds.has(l.key)), lack: layers.filter((l) => !kinds.has(l.key)).map((l) => l.name) }
    ],
    4: [
      { name: '행동–대응–역대응 기록표', done: rows.some((x) => x && all(x.time, x.own, x.enemy, x.counter)) },
      { name: '통합전투력운용도표', done: syncMax(sync) >= 6 }, // 열이 사건 수에 따라 다르다 — 기능마다 한 칸은 적어야 (6)
      // 결과물 표 (방책마다): 어느 방책이든 한 줄 · 한 칸이라도 적으면 (2026-10-30 — 편집기 그림이 아니라 표)
      { name: '통합화력운용도표', done: Object.values(w.fire || {}).some((v) => v && typeof v === 'object' && Object.values(v).some((r) => r && typeof r === 'object' && Object.values(r).some(filled))) },
      { name: '통합지속지원도표', done: Object.values(w.sust || {}).some((m) => m && typeof m === 'object' && Object.values(m).some(filled)) },
      { name: '보완된 방책', done: Object.values(w.revised || {}).some(filled) }
    ],
    5: [
      { name: '방책별 장 · 단점', ...per(coas, (k) => all(d.pros?.[k]?.pro, d.pros?.[k]?.con)) },
      // 방책이 하나 (모범답안) 면 견줄 칸이 없다 — 평가요소 이름 · 가중치만
      { name: '평가요소 · 가중치 비교표', done: crit.length > 0 && crit.every((x) => filled(x.name) && (coas.length === 1 ? filled(String(x.w ?? '')) : coas.every((k) => filled(String(x.vals?.[k] ?? ''))))),
        ...(crit.length ? { miss: per(coas, (k) => crit.every((x) => filled(String(x.vals?.[k] ?? '')))).miss } : {}) },
      { name: '건의 방책 · 근거', done: filled(d.recommend) }
    ],
    6: [
      { name: '지휘관 결심', done: filled(d.decision) },
      { name: '조정 · 보완된 방책 사항', done: filled(d.adjust) }
    ],
    7: [
      { name: '1. 상황', done: filled(situationText(o)) },
      { name: '2. 임무', done: filled(o.mission) || all(m.who, m.when, m.where, m.what, m.why) },
      { name: '3.가 작전개념', done: all(o.intent, o.keytasks, o.endstate) && (o.concept || []).some(filled) },
      { name: '3.나 예하부대 과업', done: filled(o.subTasks) },
      { name: '3.다 협조지시', done: filled(o.coord) },
      { name: '4. 지속지원', done: filled(o.sustain) },
      { name: '5. 지휘통신', done: filled(o.c2) }
    ],
    annex: annexOn
  };
}
// [{n, name, have, req}] per MDMP step
// key = 모범답안: KEY_SKIP 산출물은 세지 않는다
export function progress(steps, overlays, orgs, need = null, key = false) {
  const out = stepOutputs(steps, overlays, orgs, need);
  const keep = (x) => !key || !KEY_SKIP.has(x.name);
  return STEPS.map((s) => ({ n: s.n, name: s.name, have: out[s.n].filter((x) => x.done && keep(x)).length, req: out[s.n].filter(keep).length }));
}
// the item names per step (교관 요구 산출물 list = what the student steps count)
export const OUTPUT_NAMES = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [n, allOutputs({}, [], [])[n].map((x) => x.name)]));
// mission statement sentence from the 5W (2단계 → 7단계 2항). Particles the student already typed are not doubled
// (「대대는」 → 「대대는」, 「목표 1에서」 → 「목표 1에서」, 「확보하여」 → 「확보하여」).
const strip = (v, re) => v.trim().replace(re, '');
const josa = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '은' : '는'; };
export function missionSentence(m = {}) {
  if (!all(m.who, m.when, m.where, m.what, m.why)) return '';
  const who = strip(m.who, /s*(은|는|이|가)$/), where = strip(m.where, /s*(에서|에)$/), what = strip(m.what, /s*(하여|해서|하고|함으로써)$/), why = strip(m.why, /s*(한다|함|하기 위해|하기 위하여).?$/);
  return `${who}${josa(who)} ${m.when.trim()} ${where}에서 ${what}하여 ${why}한다.`;
}

// ── the answer as labelled items per rubric tab (0 1단계 … 5 7단계) — what the 답안 평가 screen lists and what the AI
//    compares with the 답안지 item by item: [{ tab, key, label, text }] (text '' = 미기재). Same shape for a student's answer
//    and the task's 답안지 (is_key submission), so the comparison is made on equal labels.
const s_ = (x) => (typeof x === 'string' ? x.trim() : x == null ? '' : String(x));
// 4단계 워게임 분석 방법 (screens/Wargame.jsx 고르기 · 기록표 사건 묶음 이름)
export const WAR_METHODS = ['지대별', '국면별', '혼합형'];
export function answerItems(steps = {}, coas = ['1', '2', '3'], def = false) {
  const r = steps.rcv || {}, m = steps.msn || {}, c = steps.coa || {}, w = steps.war || {}, d = steps.dec || {}, o = steps.ord || {};
  const it = (tab, key, label, text) => ({ tab, key, label, text: s_(text) });
  const out = [];
  // 항목 이름 = 학생 화면의 카드 · 칸 이름 그대로 (교관 2026-10-30 「학생 답안과 다른 항목들이 왜 이리 많아 — 재기술 임무?」)
  // 1단계 — 지침 · 시간사용계획 · 준비명령 (주요 활동 체크 다섯은 답이 아니라 뺐다 — 사용자 2026-11-20 「답안에 체크를 하는게 너무 이상해」)
  out.push(it(0, 'rcv.guide', '지휘관 최초 계획지침', r.guide));
  // 시간사용계획: 시안대로 수령 · H시 두 칸 (2026-11-12 — 하달 칸 뺌)
  out.push(it(0, 'rcv.time', '최초 시간사용계획', s_(r.tRecv) || s_(r.tH) ? `상급부대 계획 · 명령 수령 ${s_(r.tRecv) || '(미기재)'} → ${def ? '방어 준비 완료' : '작전 개시'}(H시) ${s_(r.tH) || '(미기재)'}` : ''));
  out.push(it(0, 'rcv.wno', '준비명령', s_(r.wnoMission) || s_(r.wnoOrder) ? `${s_(r.wnoMission) || '(미기재)'} — ${s_(r.wnoOrder) || '(미기재)'}` : ''));
  // 2단계 — 화면 차례: 과업 분석 (필수 · 명시 · 추정) · 준수 · 금지 · 사실 및 가정 · 임무진술 · 문제규정 · 의도 · 계획지침 · CCIR
  const tasks = (Array.isArray(m.tasks) ? m.tasks : []).filter((t) => t && s_(t.text));
  const fmt = (list) => list.map((t) => s_(t.text) + (t.essential ? ' ★' : '')).join(' · ');
  const w5 = [m.who, m.when, m.where, m.what, m.why].map(s_);
  out.push(it(1, 'msn.essential', '필수과업', fmt(tasks.filter((t) => t.essential))));
  out.push(it(1, 'msn.specified', '명시과업', fmt(tasks.filter((t) => t.kind !== '추정'))));
  out.push(it(1, 'msn.implied', '추정과업', fmt(tasks.filter((t) => t.kind === '추정'))));
  // 전술임무과업 · 과업 목적 (과업 목록 아래 고르기 · 글) — 저장만 되고 교관 보기 · AI · 채점 어디에도 안 갔다 (QA 2026-11-18)
  if (s_(m.tmtName) || s_(m.tmtPurpose)) out.push(it(1, 'msn.tmt', '전술임무과업 · 과업 목적', `${s_(m.tmtName) || '(미기재)'} — 목적: ${s_(m.tmtPurpose) || '(미기재)'}`));
  out.push(it(1, 'msn.must', '준수사항', m.must));
  out.push(it(1, 'msn.mustNot', '금지사항', m.mustNot));
  out.push(it(1, 'msn.facts', '사실 및 가정', m.facts));
  out.push(it(1, 'msn.mission', '임무진술', w5.every(Boolean) ? missionSentence(m) : w5.some(Boolean) ? ['누가', '언제', '어디서', '무엇을', '왜'].map((n, i) => `${n} ${w5[i] || '(미기재)'}`).join(' / ') : ''));
  out.push(it(1, 'msn.problem', '문제규정', m.problem));
  out.push(it(1, 'msn.intent', '최초 지휘관 의도', m.intent));
  out.push(it(1, 'msn.guide2', '수정된 지휘관 계획지침', m.guide2));
  out.push(it(1, 'msn.ccir', '최초 CCIR · EEFI', m.ccir));
  // 3단계 — 상대적 전투력 비교 결과 (방책 공통) · 방책마다 작전의 틀 · 작전개념
  const cp = Array.isArray(c.cp) ? c.cp : [];
  const FWS = COA_FW[def ? 'def' : 'atk'];
  cp.slice(0, 4).forEach((x, i) => out.push(it(2, `coa.cp.${i}`, `상대적 전투력 비교 결과 ${i + 1}`, x && [x.own, x.enemy, x.ratio, x.eval].some(s_) ? `아군 ${s_(x.own) || '(미기재)'} : 적 ${s_(x.enemy) || '(미기재)'} · ${s_(x.ratio) || '(미기재)'} · ${s_(x.eval) || '(미기재)'}` : '')));
  for (const k of coas) {
    const cells = Array.isArray(c.cells?.[k]) ? c.cells[k] : [];
    const fw = FWS[Number.isInteger(c.fw?.[k]) && FWS[c.fw[k]] ? c.fw[k] : 0];
    out.push(it(2, `coa.cells.${k}`, `작전의 틀 (방책 ${k})`, cells.some(s_) ? `${fw[0]} — ` + cells.map((x, i) => `${fw[1][i] || i + 1}: ${s_(x) || '(미기재)'}`).join(' / ') : ''));
    out.push(it(2, `coa.concept.${k}`, `작전개념 (방책 ${k})`, c.concept?.[k]));
  }
  // 4단계 — 워게임 설정 (분석 방법 · 분석한 적 방책) · 기록표 · 통합전투력운용도표 · 통합화력운용도표 · 통합지속지원도표 · 보완된 방책
  //   설정은 고르기만 하고 아무 데도 안 쓰였다 (QA 2026-11-18 「지대별 국면별 혼합형 이것도 사용 안하고 있는거 아녀?」) — 화면 기본값과 같은 규칙 (screens/Wargame.jsx)
  const wMethod = Number.isInteger(Number(w.method)) && WAR_METHODS[Number(w.method)] ? Number(w.method) : def ? 1 : 0;
  out.push(it(3, 'war.setup', '워게임 설정', `분석 방법 ${WAR_METHODS[wMethod]} · 분석한 적 방책 ${Number(w.enemyCoa) === 1 ? '최위험' : '최유력'}`));
  for (const [k, list] of Object.entries(w.rows || {})) (Array.isArray(list) ? list : []).forEach((x, i) => out.push(it(3, `war.rows.${k}.${i}`, `아군 행동–적 대응–아군 역대응 (방책 ${k}) #${i + 1}`, x && [x.time, x.own, x.enemy, x.counter].some(s_) ? `${s_(x.time) || '(미기재)'} · ${s_(x.own) || '(미기재)'} → ${s_(x.enemy) || '(미기재)'} → ${s_(x.counter) || '(미기재)'}` + (x.key ? ' · 결정적 사건' : '') : '')));
  if (!out.some((x) => x.tab === 3)) out.push(it(3, 'war.rows', '아군 행동–적 대응–아군 역대응 기록표', ''));
  const syncBy = w.sync && Object.values(w.sync).some((v) => v && typeof v === 'object') ? Object.entries(w.sync).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => [k, Object.values(v).filter((x) => s_(x)).length]) : [['1', Object.values(w.sync || {}).filter((x) => s_(x)).length]];
  const syncText = syncBy.filter(([, n]) => n).map(([k, n]) => `방책 ${k}: ${n}칸`).join(' · ');
  out.push(it(3, 'war.sync', '통합전투력운용도표', syncText));
  // 통합화력운용도표 (화력 층의 표적 줄마다 타격 수단 · 우선순위 · 결심지점 · 결심 조건) · 통합지속지원도표 (기능 × 사건 칸) · 기타 결과물
  const FIRE_F = [['means', '타격'], ['prio', '우선'], ['dp', '결심지점'], ['cond', '조건']];
  const fireText = Object.entries(w.fire || {}).map(([k, v]) => {
    const rows = Object.values(v && typeof v === 'object' ? v : {}).filter((x) => x && typeof x === 'object' && FIRE_F.some(([f]) => s_(x[f])));
    return rows.length ? `방책 ${k}: ` + rows.map((x) => FIRE_F.filter(([f]) => s_(x[f])).map(([f, n]) => `${n} ${s_(x[f])}`).join(', ')).join(' / ') : '';
  }).filter(Boolean).join(' · ');
  out.push(it(3, 'war.fire', '통합화력운용도표', fireText));
  const SUST_FN = ['보급', '수송', '정비', '의무'];
  const sustText = Object.entries(w.sust || {}).map(([k, v]) => {
    const cells = Object.entries(v && typeof v === 'object' ? v : {}).filter(([, x]) => s_(x));
    return cells.length ? `방책 ${k}: ` + cells.map(([rc, x]) => `${SUST_FN[Number(rc.split('-')[0])] || rc} ${s_(x)}`).join(', ') : '';
  }).filter(Boolean).join(' · ');
  out.push(it(3, 'war.sust', '통합지속지원도표', sustText));
  const etc = Object.entries(w.etc || {}).flatMap(([k, list]) => (Array.isArray(list) ? list : []).filter((x) => x && (s_(x.title) || s_(x.text))).map((x) => `방책 ${k} ${s_(x.title) || '(제목 없음)'}: ${s_(x.text)}`));
  if (etc.length) out.push(it(3, 'war.etc', '기타 결과물', etc.join(' · ')));
  const rev = Object.entries(w.revised || {}).filter(([, x]) => s_(x));
  if (rev.length) for (const [k, x] of rev) out.push(it(3, `war.revised.${k}`, `보완된 방책 (방책 ${k})`, x));
  else out.push(it(3, 'war.revised', '보완된 방책', ''));
  // 5·6단계 — 방책별 장점 · 단점 · 평가요소 · 가중치 비교표 · 총계 · 우선순위 · 건의 방책 · 근거 · 방책승인 · 지휘관 결심 · 조정 · 보완
  const crit = Array.isArray(d.crit) ? d.crit : [];
  for (const k of coas) out.push(it(4, `dec.pros.${k}`, `장점 · 단점 (방책 ${k})`, s_(d.pros?.[k]?.pro) || s_(d.pros?.[k]?.con) ? `장점: ${s_(d.pros?.[k]?.pro) || '(미기재)'} / 단점: ${s_(d.pros?.[k]?.con) || '(미기재)'}` : ''));
  // 비교 방법 · 총계는 학생 화면 (Decision.jsx) 과 같은 규칙 (decRank · decTotal) — 전에는 방법을 안 고른 답안을 점수법으로 읽어 우선순위가 반대였다
  const rank = decRank(d);
  out.push(it(4, 'dec.crit', '평가요소 · 가중치 비교표', crit.length ? `${rank ? '순위법' : '점수법'} · ` + crit.map((x) => `${s_(x.name) || '(미기재)'}${x.w != null && s_(String(x.w)) ? ` (가중치 ${x.w})` : ''}` + (coas.some((k) => s_(x.vals?.[k])) ? ' [' + coas.map((k) => `방책${k}:${s_(x.vals?.[k]) || '-'}`).join(' ') + ']' : '')).join(' · ') : ''));
  if (crit.some((x) => coas.some((k) => s_(x.vals?.[k])))) {
    const tot = Object.fromEntries(coas.map((k) => [k, decTotal(crit, k)]));
    const order = [...coas].sort((a, b) => (rank ? tot[a] - tot[b] : tot[b] - tot[a]));
    out.push(it(4, 'dec.total', '총계 · 우선순위', coas.map((k) => `방책 ${k}: ${tot[k]} (${order.indexOf(k) + 1}순위)`).join(' · ')));
  } else out.push(it(4, 'dec.total', '총계 · 우선순위', ''));
  out.push(it(4, 'dec.recommend', '건의 방책 · 근거', d.recommend));
  out.push(it(5, 'dec.approved', '방책승인', d.approved && coas.includes(String(d.approved)) ? `방책 ${d.approved}` : ''));
  out.push(it(5, 'dec.decision', '지휘관 결심', d.decision));
  out.push(it(5, 'dec.adjust', '조정 · 보완된 방책 사항', d.adjust));
  // 7단계 — 작전명령 5개항 (학생 미리보기와 같은 번호 · 이름)
  const an = Array.isArray(o.annex) ? o.annex : [];
  const ms = w5.every(Boolean) ? missionSentence(m) : '';
  const ofw = FWS[def ? 0 : Math.min(2, Math.max(0, Number(o.fw) || 0))];
  // 표제 (발령 부대 · 명령 번호 · 발령 위치 · 일시 · 작전명 · 비밀 등급 · 참조 지도 · 구두 명령 변경 · 관련근거) — 7단계 문서의 header 에서 (OrderEditor fieldsOfDoc). 문서에만 남고 채점에 안 갔다 (QA 2026-11-18)
  //   표제 9칸을 모두 비워도 작전명령서 편집기로 쓴 답안 (o.doc 있음) 이면 빈 항목을 낸다 — 전에는 항목이 없어 누락으로 안 잡혔다 (사용자 2026-12-03 「표제는 필수값이어야 해?」 → 누락으로 잡기).
  //   문서가 없는 옛 서식 답안 · 예시 답안은 그대로 (표제 칸이 없던 답안 — 항목 없음)
  if (s_(o.head) || (o.doc && typeof o.doc === 'object')) out.push(it(6, 'ord.head', '표제', o.head));
  out.push(it(6, 'ord.situation', '1. 상황', situationText(o)));
  out.push(it(6, 'ord.mission', '2. 임무', s_(o.mission) || (ms ? `${ms} (2단계 임무진술 연결)` : '')));
  out.push(it(6, 'ord.intent', '3.가 (1) 지휘관 의도 · 목적', o.intent));
  out.push(it(6, 'ord.keytasks', '3.가 (2) 주요과업', o.keytasks));
  out.push(it(6, 'ord.endstate', '3.가 (3) 최종상태', o.endstate));
  const oc = ordConcept(o.concept, ofw[1]);
  out.push(it(6, 'ord.concept', '3.가 (4) 작전개념', oc.length ? (oc.length === 1 && !oc[0][0] ? s_(oc[0][1]) : `${ofw[0]} — ` + oc.map(([n, x]) => `${n}: ${s_(x) || '(미기재)'}`).join(' / ')) : ''));
  out.push(it(6, 'ord.subTasks', '3.나 예하부대 과업', o.subTasks));
  out.push(it(6, 'ord.coord', '3.다 협조지시', o.coord));
  out.push(it(6, 'ord.sustain', '4. 지속지원', o.sustain));
  out.push(it(6, 'ord.c2', '5. 지휘 및 통신', o.c2));
  out.push(it(6, 'ord.annex', '부록 · 도/서식', an.some(Boolean) ? `${an.filter(Boolean).length} / ${ANNEXES.length} · ` + ANNEXES.filter((_, i) => an[i]).map((x) => x[0]).join(' · ') : ''));
  return out;
}

// ── grading (답안 평가)
export const GRADES = [['A+', 98], ['A', 94], ['B+', 88], ['B', 84], ['B-', 80], ['C', 72], ['D', 62], ['F', 40]];
export const CUTS = [[96, 'A+'], [92, 'A'], [86, 'B+'], [82, 'B'], [78, 'B-'], [70, 'C'], [60, 'D'], [0, 'F']];
export const PASS_INDEX = 4; // B- 이상 합격
export const COMMON = ['용어 · 부호', '단계 간 연계', '적합성', '효율성', '차별성', '실현가능성'];
// 루브릭 기본 수준 설명 (사용자 2026-11-11 「루브릭 기본값 넣어줘」): 영역마다 A (A+ · A) · B (B+ · B · B-) · C · D (D · F) 가 어떤 답안인지.
//   교관 채점 화면이 답안 위에 보이고, AI 비교가 판정 근거로 받는다 (compare.js levelsText). 교관이 출제 › 채점 기준 · 설정 › 루브릭에서 고친다
const LV_COMMON = {
  plan: {
    A: '계획지침 · 시간사용계획 · 준비명령을 모두 작성했고, 상급부대 명령의 시간 기준으로 1/3 · 2/3 원칙에 맞게 시간을 나눴으며, 준비명령에 예하부대가 바로 준비할 과업이 들어 있다',
    B: '세 산출물을 모두 작성했으나 시간 배분 근거나 준비명령의 과업 일부가 빠지거나 모호하다',
    C: '산출물 하나가 빠졌거나 시간사용계획이 상급부대 시간과 맞지 않는다',
    D: '계획지침 · 준비명령이 없거나 상급부대 명령과 어긋난다'
  },
  mission: {
    A: '명시 · 추정 · 필수과업을 구분해 도출하고, 필수과업으로 임무진술 (누가 · 무엇을 · 언제 · 어디서 · 왜) 을 완성했다. 준수 · 금지사항, 최초 지휘관 의도 (목적 · 주요과업 · 최종상태), CCIR · EEFI 가 상급부대 의도와 이어진다',
    B: '필수 산출물을 대부분 작성했으나 추정과업 · 제한사항 일부가 빠지거나 의도 · CCIR 이 일반적인 수준이다',
    C: '필수과업 선정이나 임무진술 요소 (언제 · 어디서 · 왜) 가 빠졌고, 의도 · CCIR 이 임무와 따로 논다',
    D: '임무진술이 상급부대 과업과 다르거나 필수과업을 잘못 정했다'
  },
  analysis: {
    A: '결정적 사건마다 아 행동 – 적 대응 – 아 역대응을 구체적으로 분석했고, 통합전투력운용도표에 시간 · 장소 · 기능별 동시통합이 드러나며, 분석 결과를 반영해 방책을 보완했다',
    B: '전쟁게임은 했으나 일부 사건의 적 대응이 단순하거나 통합전투력운용도표 일부가 비었다',
    C: '적의 가장 위험한 방책을 고려하지 않았거나 분석 결과가 보완된 방책에 반영되지 않았다',
    D: '전쟁게임이 없거나 형식만 있다'
  },
  compare: {
    A: '평가요소가 지휘관 지침 · 작전 원칙에서 나왔고 가중치 · 총계 계산이 맞으며, 장 · 단점과 우선순위로 건의 방책을 논리적으로 제시했다',
    B: '비교는 했으나 평가요소 일부의 근거가 약하거나 장 · 단점이 일반적이다',
    C: '가중치 · 총계 계산이 틀렸거나 건의 근거가 비교 결과와 맞지 않는다',
    D: '장 · 단점 · 평가요소 없이 방책을 골랐다'
  },
  approve: {
    A: '비교 결과와 지휘관 지침에 맞는 방책을 승인하고, 결심의 근거를 밝혔으며 조정 · 보완 사항을 명령에 반영할 수 있게 정리했다',
    B: '승인 방책과 결심은 있으나 근거가 일반적이거나 조정 · 보완 사항이 구체적이지 않다',
    C: '승인 방책이 비교 결과와 맞지 않는데 까닭이 없거나 조정 · 보완 사항이 없다',
    D: '승인 방책 또는 지휘관 결심이 없다'
  },
  order: {
    A: '5개항 (상황 · 임무 · 실시 · 전투근무지원 · 지휘 및 통신) 이 승인 방책과 일치하고, 작전개념 · 예하부대 과업 · 협조지시가 구체적이며 부록 7종이 본문과 맞는다',
    B: '명령은 완성했으나 예하부대 과업 · 협조지시 일부가 모호하거나 부록 일부가 빠졌다',
    C: '실시항이 승인 방책과 일부 다르거나 예하부대 과업이 빠졌다',
    D: '명령이 미완성이거나 승인 방책 · 지휘관 의도와 어긋난다'
  }
};
const LV_COA = {
  atk: {
    A: '상대적 전투력 분석으로 결정적 지점과 주공 · 조공을 정하고, 작전의 틀과 작전개념이 방책마다 뚜렷이 다르다. 도/서식 7종이 작전개념과 맞고 통제수단 (목표 · 공격진지 · 통제선 · 경계선) 이 빠짐없다',
    B: '방책은 실현 가능하나 방책 사이의 차이가 작거나 도/서식 일부가 작전개념과 조금 어긋난다',
    C: '상대적 전투력 분석 근거가 약하고 작전의 틀 · 통제수단이 부족해 방책을 실행하기 어렵다',
    D: '방책이 임무 · 의도를 달성하지 못하거나 방책 · 도/서식이 없다'
  },
  def: {
    A: '상대적 전투력 분석으로 적 접근로와 결정적 지점을 판단하고, 경계 · 주방어 · 예비/역습의 틀과 작전개념이 방책마다 뚜렷이 다르다. 전투진지 · 장애물 · 역습 계획이 도/서식 7종에 빠짐없이 그려져 있다',
    B: '방책은 실현 가능하나 방책 사이의 차이가 작거나 장애물 · 역습 계획 일부가 작전개념과 조금 어긋난다',
    C: '적 접근로 판단 근거가 약하고 경계 · 주방어 · 역습의 연계나 통제수단이 부족하다',
    D: '방책이 방어 임무를 달성하지 못하거나 방책 · 도/서식이 없다'
  }
};
// 7 명령완성 수준 문장 — 공격 · 방어 따로 (사용자 2026-12-03 「공격도 넣어」 · 초안): 표제 · 5개항 · 유형 고유 요소 (공격 = 주공/조공 · 공격개시선 · 공격개시시간 · 목표 /
//   방어 = 경계 · 주방어 · 예비/역습 · 철수 기준 · 역습 조건). 요소 = 사내 보고서 「대대 방어작전 명령 평가표」 + 교범 카드 (FM 5-0 1-6 · 5-203 · 5-206 · D-50, FM 3-90 5-8,
//   ATP 3-21.20 2-304 · 3-127 · 3-134 · 3-135). 표제의 구두 명령 변경 · 관련근거, 교전규칙, 통신 대책은 평가표 근거 (교범 카드에 없음). 지형 · 기상 · 민간요소는 넣지 않는다 (IPB 는 교관 자료).
//   「전투인계」 는 교범 카드의 말 — 보병학교 용어 (전투이양) 확인 필요
const LV_ORDER_P = {
  atk: {
    A: '표제 (발령 부대 · 명령 번호 · 발령 위치 · 발령 일시 · 작전명 · 비밀 등급 · 참조 지도 · 구두 명령 변경 여부 · 관련근거) 가 빠짐없고, 5개항 (상황 · 임무 · 실시 · 지속지원 · 지휘 및 통신) 이 승인 방책과 일치한다. 지휘관 의도 · 주요과업 · 최종상태가 임무와 이어지고, 작전개념에 주공 · 조공 · 예비대 운용, 화력 우선순위, 목표 확보 뒤 행동 (진지강화 · 재편성 · 후속 임무 준비) 이 구체적이다. 예하부대 과업마다 과업과 목적이 있고, 협조지시에 공격개시선 · 공격개시시간 · 목표와 CCIR · 상급부대가 준 교전규칙이 있다. 지속지원은 주공 우선이고 지휘 및 통신에 지휘소 위치 · 통신 대책이 있으며, 부록 7종이 본문과 맞는다',
    B: '5개항을 모두 썼고 승인 방책과 맞으며 공격개시선 · 공격개시시간 · 목표도 있으나, 표제 일부 (구두 명령 변경 여부 · 관련근거 등) 가 빠졌거나 예비대 운용 · 화력 우선순위 · 목표 확보 뒤 행동이 모호하다. 또는 예하부대 과업에 목적이 없거나, CCIR · 교전규칙 · 지속지원 우선순위 · 지휘소 위치 가운데 빠진 것이 있거나, 부록 일부가 빠졌다',
    C: '실시항이 승인 방책과 일부 다르다 (주공 · 조공 지정이나 공격 방향이 바뀜). 또는 과업이 없는 예하부대가 있거나, 공격개시선 · 공격개시시간 · 목표 가운데 빠진 것이 있어 공격을 통제하기 어렵거나, 임무에 필수과업이 빠졌거나, 상황항이 상급부대 명령의 적 상황 · 상급부대 의도와 맞지 않거나, 작전개념과 부록 (기동 · 화력) 이 서로 어긋난다',
    D: '명령이 미완성이거나 (5개항 가운데 빈 항이 있음 · 실시항에 작전개념이나 예하부대 과업이 통째로 없음 · 공격개시선 · 공격개시시간 · 목표가 모두 없음) 승인 방책 · 지휘관 의도와 어긋난다 (승인하지 않은 방책으로 썼거나 목표 · 최종상태가 상급부대 의도와 다름)'
  },
  def: {
    A: '표제 (발령 부대 · 명령 번호 · 발령 위치 · 발령 일시 · 작전명 · 비밀 등급 · 참조 지도 · 구두 명령 변경 여부 · 관련근거) 가 빠짐없고, 5개항 (상황 · 임무 · 실시 · 지속지원 · 지휘 및 통신) 이 승인 방책 · 상급부대 의도와 일치한다. 지휘관 의도 · 주요과업 · 최종상태가 임무와 이어지고, 작전개념이 경계 · 주방어 · 예비/역습으로 이어진다. 예하부대 과업에 전투진지 · 교전지역 · 장애물 · 화력이, 예하부대 과업이나 협조지시에 경계부대 철수 기준 · 전투인계 · 역습 조건과 CCIR · 상급부대가 준 교전규칙이 구체적으로 들어 있다. 지속지원과 지휘 및 통신 (지휘소 위치 · 통신 대책) 이 방어 계획과 맞고 부록 7종이 본문과 맞는다',
    B: '5개항을 모두 썼고 승인 방책과 맞으며 철수 기준 · 역습 조건도 있으나, 표제 일부 (구두 명령 변경 여부 · 관련근거 등) 가 빠졌거나 경계 · 주방어 · 예비/역습 가운데 한 부분의 작전개념이 일반적이다. 또는 철수 기준 · 역습 조건이 측정할 수 없게 모호하거나, 예하부대 과업에 전투진지 · 교전지역이 모호하거나, CCIR · 교전규칙 · 지속지원 우선순위 · 지휘소 위치 가운데 빠진 것이 있거나, 부록 일부가 빠졌다',
    C: '실시항이 승인 방책과 일부 다르거나 과업이 없는 예하부대가 있다. 또는 경계 · 주방어 · 예비/역습이 서로 이어지지 않거나, 경계부대 철수 기준이나 역습 조건이 아예 없거나, 임무에 필수과업이 빠졌거나, 상황항이 상급부대 명령의 적 상황 · 상급부대 의도와 맞지 않거나, 장애물과 화력 계획 · 부록이 본문과 서로 어긋난다',
    D: '명령이 미완성이거나 (5개항 가운데 빈 항이 있음 · 실시항에 작전개념이나 예하부대 과업이 통째로 없음) 승인 방책 · 지휘관 의도와 어긋난다 (승인하지 않은 방책으로 썼거나 임무 · 최종상태가 상급부대가 준 방어 과업 · 의도와 다름)'
  }
};
const ORDER_DESC_P = { atk: '표제 · 5개항 · 지휘관 의도 · 주요과업 · 작전개념(주공/조공 · 예비대 · 목표 확보 뒤 행동) · 통제수단(공격개시선 · 공격개시시간 · 목표) · 부록 7종', def: '표제 · 5개항 · 지휘관 의도 · 주요과업 · 작전개념(경계 · 주방어 · 예비/역습) · 예하부대 과업 · 협조지시(철수 기준 · 역습 조건 · 교전규칙) · 부록 7종' };
// 옛 7 명령완성 기본값 (공격 · 방어 공통) — 저장된 루브릭이 이것과 글자가 같을 때만 새 기본값으로 옮긴다 (교관이 고친 것은 그대로)
export const ORDER_RUBRIC_OLD = { desc: '5개항 · 주요과업 · 작전개념 · 부록 7종', levels: LV_COMMON.order };
const LV_PLAN_DEF = { ...LV_COMMON.plan, A: '계획지침 · 시간사용계획 · 준비명령을 모두 작성했고, 방어 준비 완료 시간을 기준으로 1/3 · 2/3 원칙에 맞게 시간을 나눴으며, 준비명령에 진지 점령 · 장애물 등 예하부대가 바로 준비할 과업이 들어 있다', C: '산출물 하나가 빠졌거나 시간사용계획이 방어 준비 완료 시간과 맞지 않는다' };
// 옛 1~6단계 기본 수준 문장 (영역 0~5 · 위 LV_COMMON · LV_COA · LV_PLAN_DEF 그대로) — 저장된 루브릭이 이것과 글자가 같을 때만 새 기본값으로 옮긴다 (server grading/rubrics.js levels16 · 교관이 고친 것은 그대로)
export const RUBRIC_LEVELS_OLD = {
  atk: [LV_COMMON.plan, LV_COMMON.mission, LV_COA.atk, LV_COMMON.analysis, LV_COMMON.compare, LV_COMMON.approve],
  def: [LV_PLAN_DEF, LV_COMMON.mission, LV_COA.def, LV_COMMON.analysis, LV_COMMON.compare, LV_COMMON.approve]
};
// 1~6단계 수준 문장 구체화 (사용자 2026-12-03 「루브릭은 왜 아무 얘기 없어」 · 초안 — 보병학교 확인 전): 7단계 문장처럼 무엇이 있으면 A · 모호하거나 일부 빠지면 B ·
//   어긋나거나 빠지면 C · 없거나 상급부대 명령과 어긋나면 D 가 채점 항목 이름 (answerItems 의 label — 학생이 실제로 쓰는 칸) 으로 드러나게. 지형 · 기상 · 민간요소는 넣지 않는다 (IPB 는 교관 자료).
//   근거 교범 카드 (server/doctrine/cards.json):
//   1단계 — FM 5-0 5-22 (가용 시간의 1/3 은 자기 부대 · 2/3 는 예하부대) · 5-27 (초기 계획지침: 시간 배분 · 계획 방식) · 5-28 (준비명령에 최소한 작전 유형 · 대략적 위치 · 초기 일정 · 착수할 이동/정보수집)
//   2단계 — FM 5-0 5-39 · 5-41 · 5-43 (명시 · 추정과업 식별, 필수과업을 임무진술에) · 5-45 (제약 식별) · 5-48 (가정) · 5-60 · 5-61 (CCIR · EEFI) · 5-68 (문제진술) · 5-71 (임무진술 다섯 요소) · 5-81
//   3단계 — FM 5-0 5-92 (실행가능성 · 수용성 · 적합성 · 구별성 · 완전성) · 5-102~5-105 (전투력 비교 — 수치만으로 정하지 않는다) · 5-111 · 5-112 (주노력 지정) · 5-119 (방어 계획비율) · 5-132 (약도에 통제수단)
//   4단계 — FM 5-0 5-138 (주요사건마다 행동 · 반응 · 대응) · 5-146 (사건 선정) · 5-156 (기록에 강점 · 약점) · 5-167 (결과에 따라 방책 · 통제수단 수정) · 5-190 (기록을 명령 작성에 활용)
//   5단계 — FM 5-0 5-82 · 5-84 · 5-85 (평가기준 · 가중치와 그 근거) · 5-192 (방책별 장단점) · 5-198 (건의에 평가기준별 결과 · 장단점 · 위험), ATP 5-0.2-1 2-102 · 2-104
//   6단계 — FM 5-0 5-198 · 5-199 (결심 · 방책 수정) · 5-200 (승인 뒤 최종 계획지침) · 5-201 (위험 수용)
//   「상급부대 명령과 같은지」 · 치명적 오류 (필수과업 누락 · 통제수단 미설정 · 도/서식 간 모순 · 경계–주전투 연계 부재) 는 앱의 채점 규칙 (RUBRIC_DEFAULT.fatal · FATAL_ITEMS) 에서 — 교범 카드 근거가 아니다
const LV_PLAN_P = {
  atk: {
    A: '지휘관 최초 계획지침 · 최초 시간사용계획 · 준비명령을 모두 썼다. 계획지침에 계획 방식과 시간 배분 (가용 시간의 1/3 은 자기 부대 계획 · 2/3 는 예하부대 준비) 이 있고, 시간사용계획의 명령 수령 시각 · 작전 개시(H시) 가 상급부대 명령과 같다. 준비명령에 임무 (작전 종류 · 대략적 위치 · 일정) 와 예하부대가 바로 착수할 준비 지시 (이동 · 정찰 등) 가 있다',
    B: '세 항목을 모두 썼고 시간사용계획이 상급부대 명령과 같으나, 계획지침에 시간 배분이 없거나 어느 과제에나 쓸 수 있는 일반적인 글이다. 또는 준비명령의 임무 · 준비 지시 가운데 한쪽이 모호해 예하부대가 무엇을 준비할지 알기 어렵다',
    C: '세 항목 가운데 하나가 빠졌다. 또는 시간사용계획의 명령 수령 시각 · 작전 개시(H시) 가운데 빈 칸이 있거나 상급부대 명령의 시간과 다르거나, 준비명령에 임무나 준비 지시 한쪽이 통째로 없다',
    D: '지휘관 최초 계획지침과 준비명령이 둘 다 없다. 또는 준비명령의 작전 종류 · 시간 · 장소가 상급부대 명령과 어긋난다'
  },
  def: {
    A: '지휘관 최초 계획지침 · 최초 시간사용계획 · 준비명령을 모두 썼다. 계획지침에 계획 방식과 시간 배분 (가용 시간의 1/3 은 자기 부대 계획 · 2/3 는 예하부대 준비) 이 있고, 시간사용계획의 명령 수령 시각 · 방어 준비 완료(H시) 가 상급부대 명령과 같다. 준비명령에 임무 (작전 종류 · 대략적 위치 · 일정) 와 예하부대가 바로 착수할 준비 지시 (진지 점령 · 장애물 준비 · 정찰 등) 가 있다',
    B: '세 항목을 모두 썼고 시간사용계획이 상급부대 명령과 같으나, 계획지침에 시간 배분이 없거나 어느 과제에나 쓸 수 있는 일반적인 글이다. 또는 준비명령의 임무 · 준비 지시 가운데 한쪽이 모호해 예하부대가 무엇을 준비할지 알기 어렵다',
    C: '세 항목 가운데 하나가 빠졌다. 또는 시간사용계획의 명령 수령 시각 · 방어 준비 완료(H시) 가운데 빈 칸이 있거나 상급부대 명령의 방어 준비 완료 시간과 다르거나, 준비명령에 임무나 준비 지시 한쪽이 통째로 없다',
    D: '지휘관 최초 계획지침과 준비명령이 둘 다 없다. 또는 준비명령의 작전 종류 · 시간 · 장소가 상급부대 명령과 어긋난다'
  }
};
const LV_MISSION_P = {
  A: '명시과업 · 추정과업을 상급부대 명령에서 빠짐없이 뽑고 그 가운데 필수과업을 가려냈으며, 임무진술 (누가 · 언제 · 어디서 · 무엇을 · 왜) 에 필수과업과 목적이 들어 있다. 준수사항 · 금지사항, 사실 및 가정, 문제규정을 썼고, 최초 지휘관 의도 (목적 · 주요과업 · 최종상태) 가 상급부대 의도와 이어진다. 수정된 지휘관 계획지침과 최초 CCIR · EEFI 가 이 임무에 맞게 구체적이다',
  B: '필수과업과 임무진술의 다섯 요소는 맞으나, 추정과업 · 준수사항 · 금지사항 · 사실 및 가정 가운데 일부가 빠졌다. 또는 문제규정 · 최초 지휘관 의도 · 수정된 지휘관 계획지침 · CCIR · EEFI 가 어느 임무에나 쓸 수 있는 일반적인 글이다',
  C: '필수과업 일부가 빠졌거나 명시과업과 가려 쓰지 않았다. 또는 임무진술에 빈 요소 (언제 · 어디서 · 왜) 가 있거나, 최초 지휘관 의도 · CCIR 이 임무진술과 이어지지 않거나, 준수사항 · 금지사항이 통째로 없다',
  D: '필수과업이나 임무진술이 없다. 또는 임무진술의 과업 · 목적이 상급부대가 준 과업 · 의도와 다르거나, 상급부대 명령에 없는 과업을 필수과업으로 정했다'
};
const LV_COA2_P = {
  atk: {
    A: '상대적 전투력 비교 결과 (아군 · 적 · 비율 · 평가) 를 근거로 결정적 지점과 주공 · 조공 · 예비를 정했다. 방책마다 작전의 틀 칸을 모두 채웠고 작전개념이 임무 · 지휘관 의도를 달성하며, 방책끼리 주공 방향 · 부대 운용이 뚜렷이 다르다. 도/서식 7종이 작전개념과 맞고 통제수단 (목표 · 공격진지 · 통제선 · 경계선) 이 빠짐없다',
    B: '방책이 실현 가능하고 작전의 틀 · 작전개념 · 도/서식이 있으나, 방책 사이의 차이가 작거나 (부대 이름 · 순서만 다름) 상대적 전투력 비교의 평가가 주공 · 조공 결정으로 이어지지 않는다. 또는 도/서식 일부가 비었거나 작전개념과 조금 어긋난다',
    C: '상대적 전투력 비교 결과가 비었거나 비율만 있고 평가가 없다. 또는 작전의 틀에 빈 칸이 있거나, 작전개념에 주공 · 조공 구분이 없거나, 통제수단 (목표 · 통제선 등) 이 빠져 방책을 실행하기 어렵거나, 도/서식이 작전개념과 서로 어긋난다',
    D: '작전개념이나 도/서식이 없다. 또는 방책이 임무 · 지휘관 의도를 달성하지 못하거나 상급부대 명령 (목표 · 경계선 · 시간) 과 어긋난다'
  },
  def: {
    A: '상대적 전투력 비교 결과 (아군 · 적 · 비율 · 평가) 를 근거로 적 접근로와 결정적 지점을 판단했다. 방책마다 작전의 틀 (경계 · 주방어 · 예비/역습) 칸을 모두 채웠고 작전개념이 방어 임무 · 지휘관 의도를 달성하며, 방책끼리 방어 중점 · 예비대 운용이 뚜렷이 다르다. 도/서식 7종에 전투진지 · 장애물 · 화력 · 역습 계획이 작전개념과 맞게 그려져 있다',
    B: '방책이 실현 가능하고 작전의 틀 · 작전개념 · 도/서식이 있으나, 방책 사이의 차이가 작거나 (부대 이름 · 순서만 다름) 상대적 전투력 비교의 평가가 방어 중점 결정으로 이어지지 않는다. 또는 장애물 · 역습 계획 등 도/서식 일부가 비었거나 작전개념과 조금 어긋난다',
    C: '상대적 전투력 비교 결과가 비었거나 비율만 있고 평가가 없다. 또는 작전의 틀에 빈 칸이 있거나, 경계 · 주방어 · 예비/역습이 서로 이어지지 않거나, 통제수단 (전투진지 · 경계선 등) 이 빠졌거나, 도/서식이 작전개념과 서로 어긋난다',
    D: '작전개념이나 도/서식이 없다. 또는 방책이 방어 임무 · 지휘관 의도를 달성하지 못하거나 상급부대 명령 (책임지역 · 방어 준비 완료 시간) 과 어긋난다'
  }
};
const LV_ANALYSIS_P = {
  A: '결정적 사건마다 아 행동 – 적 대응 – 아 역대응을 시간 · 부대 · 장소가 드러나게 기록했고, 적 대응이 워게임 설정에서 고른 적 방책 (최유력 또는 최위험) 과 맞는다. 통합전투력운용도표에 사건별 · 기능별 운용이 채워져 있고, 워게임에서 찾은 약점을 보완된 방책에 반영했다',
  B: '기록표와 보완된 방책이 있으나, 일부 사건의 적 대응 · 아 역대응이 한두 낱말로 단순하거나 결정적 사건 표시가 없다. 또는 통합전투력운용도표 일부가 비었거나 보완된 방책이 어느 방책에나 쓸 수 있는 일반적인 글이다',
  C: '기록표에 적 대응이나 아 역대응이 빈 사건이 여럿이다. 또는 적 대응이 고른 적 방책과 맞지 않거나, 보완된 방책이 없거나 워게임 결과와 이어지지 않는다',
  D: '아 행동–적 대응–아 역대응 기록표가 없거나 한 줄뿐이다. 또는 기록한 아 행동이 3단계 방책 · 상급부대 명령과 어긋난다'
};
const LV_COMPARE_P = {
  A: '방책마다 장점 · 단점을 워게임 결과에 근거해 썼고, 평가요소가 지휘관 계획지침 · 임무에서 나왔으며 가중치와 방책별 값이 모두 채워져 있다. 건의 방책이 총계 · 우선순위와 맞고 건의 근거에 장점 · 단점과 위험이 들어 있다',
  B: '장점 · 단점, 평가요소 · 가중치 비교표, 건의 방책 · 근거가 모두 있으나, 장점 · 단점이 어느 방책에나 쓸 수 있는 일반적인 글이거나 평가요소 일부가 임무 · 지휘관 계획지침과 관계가 약하다. 또는 건의 근거가 「총계가 높다」 수준이다',
  C: '비교표에 빈 칸 (가중치 · 방책별 값) 이 있다. 또는 일부 방책의 장점 · 단점이 빠졌거나, 건의 방책이 총계 · 우선순위와 다른데 까닭이 없거나, 건의 근거가 없다',
  D: '장점 · 단점과 평가요소 · 가중치 비교표가 모두 없거나 건의 방책이 없다. 또는 건의 방책이 상급부대 명령 · 지휘관 계획지침과 어긋난다'
};
const LV_APPROVE_P = {
  A: '5단계 건의 · 우선순위에 맞는 방책을 승인했고 (다른 방책이면 까닭을 밝힘), 지휘관 결심에 승인 방책과 결심 근거 · 받아들이는 위험이 있다. 조정 · 보완된 방책 사항이 워게임 · 비교에서 나온 약점을 고친 것이고, 부대 · 시간 · 장소가 있어 7단계 명령에 그대로 옮길 수 있다',
  B: '방책승인 · 지휘관 결심 · 조정 · 보완된 방책 사항이 모두 있고 5단계 건의와 맞으나, 결심 근거가 일반적이거나 조정 · 보완 사항에 부대 · 시간 · 장소가 없어 명령에 옮기기 어렵다',
  C: '승인 방책이 5단계 건의 · 우선순위와 다른데 까닭이 없다. 또는 지휘관 결심에 근거가 없거나, 조정 · 보완된 방책 사항이 없거나 워게임 · 비교 결과와 이어지지 않는다',
  D: '방책승인이나 지휘관 결심이 없다. 또는 승인한 방책 · 결심 내용이 상급부대 명령 · 지휘관 의도와 어긋난다'
};
// ── 명령 평가표 (사용자 2026-12-03 「근거는 교수님 평가표」): 최종보고서 p.40–43 「대대 방어작전 명령 평가표」 (본문 100점) + 「대대 방어작전 명령 부록 평가표」 (부록 100점) 를 글자 그대로.
//   body 줄 = { id, group (구분), item (세부 구분), text (내용), pts (배점), minus (감점 한 건), deduct (감점 문구 그대로 · 평가표에 없으면 ''), step (그 항목을 학생이 처음 만드는 MDMP 단계 = 루브릭 영역 번호 0~6), skip }
//   annex 줄 = { id, group, pts, minus, checks: [{ text, deduct, points (딸린 확인 항목) }] }
//   skip: 'ipb' — 채점에서 뺀다 (사용자 2026-12-03 「ipb는 채점에서 제외해야하는게 맞아」): 관심/작전지역 · 지형 · 기상 · 민간요소는 교관이 문제지로 준다. 평가표 글은 그대로 두고 표시만 —
//     본문 100점 가운데 2 + 3 + 2 + 3 = 10점. 채점하는 본문은 90점이고 점수는 얻은 점수 / 90 을 100점으로 환산한다 (아래 orderEvalGraded · orderEvalScore).
//   「주요 임무」 는 평가표의 구분 이름 — 화면 · 수준 문장에서는 「주요과업」 (지휘관 의도의 주요과업).
//   머릿글의 「시간 관련근거」 는 평가표에서 줄이 바뀌는 자리 — 「시간, 관련근거」 로 읽었다 (표제 칸이 발령 일시 · 관련근거 따로). 기상 · 민간요소 줄은 평가표에 감점 문구가 없다 (minus null).
//   atk = 초안 (draft: true · 사용자 2026-12-03 「공격평가표도 임의로 만들어봐」): 최종보고서에 공격 평가표 없음 — 방어 평가표의 틀 (구분 · 배점 · 감점) 로 만든 임의안. 보병학교 확인 전
const EV_HEAD = '비밀등급, 구두 명령 변경 여부, 부대고유명칭, 부대주지휘소 위치(대한민국, 00도, 00시, 좌표), 시간, 관련근거, 임무편성 등이 모두 포함되었는가?';
const evBody = (x) => [
  { id: 'head', group: '머릿글', item: '', text: EV_HEAD, pts: 10, minus: 0.1, deduct: '요소 누락 시 -0.1', step: 6 },
  { id: 'aoi', group: '상황', item: '관심/작전지역', text: '대대의 관심지역과 작전지역을 명확히 식별하였는가?', pts: 2, minus: 0.1, deduct: '상급부대 명령과 불일치 시 -0.1', step: null, skip: 'ipb' },
  { id: 'terrain', group: '상황', item: '지형', text: '대대 관심/작전지역의 지형을 구체적으로 분석하였는가?', pts: 3, minus: 0.1, deduct: '상급부대 명령과 불일치 시 -0.1', step: null, skip: 'ipb' },
  { id: 'weather', group: '상황', item: '기상', text: '관심/작전지역의 기상을 최신화하여 포함하였는가?', pts: 2, minus: null, deduct: '', step: null, skip: 'ipb' },
  { id: 'enemy', group: '상황', item: '적 상황', text: x.enemy, pts: 5, minus: 0.1, deduct: '상급부대 판단과 불일치시 항목당 -0.1', step: 1 },
  { id: 'higher', group: '상황', item: '아군 상황', text: '1,2단계 상급부대의 임무와 지휘관의 의도를 포함하였는가?', pts: 3, minus: 0.1, deduct: '상급부대 임무와 지휘관 의도 미포함시 각 항목당 -0.1', step: 1 },
  { id: 'attached', group: '상황', item: '아군 상황', text: '작전 참여하는 예배속 및 파견부대를 포함하였는가?', pts: 5, minus: 0.1, deduct: '예배속 및 파견부대 누락 시 각 항목당 -0.1', step: 1 },
  { id: 'civil', group: '상황', item: '아군 상황', text: '인구, 관공서, 경찰, 시설 등 작전지역내 민간요소를 포함하였는가?', pts: 3, minus: null, deduct: '', step: null, skip: 'ipb' },
  { id: 'assume', group: '상황', item: '아군 상황', text: '(작전계획)적 방책과 아군 상황에 관한 가정은 상급부대의 판단과 부합하는가?', pts: 2, minus: 0.1, deduct: '미부합 시 -0.1', step: 1 },
  { id: 'mission', group: '임무', item: '', text: x.mission, pts: 15, minus: 0.5, deduct: '명시된 과업과 미부합 시 -0.5, 간결성과 명확성 부족시 -0.5', step: 1 },
  { id: 'hintent', group: '실시', item: '차상급 지휘관의도', text: x.hintent, pts: 5, minus: 0.1, deduct: '미일치 시 -0.1', step: 1 },
  { id: 'keytask', group: '실시', item: '주요 임무', text: x.keytask, pts: 5, minus: 0.1, deduct: '주어(적 위협)과 서술어(전술적 처리)가 상급부대 의도와 불일치 시 -0.1', step: 1 },
  { id: 'endstate', group: '실시', item: '최종상태', text: x.endstate, pts: 3, minus: 0.1, deduct: '미부합 시 -0.1', step: 1 },
  { id: 'conceptArea', group: '실시', item: '작전개념', text: x.conceptArea, pts: 3, minus: 0.1, deduct: '요소 누락 시 -0.1', step: 2 },
  { id: 'conceptWff', group: '실시', item: '작전개념', text: x.conceptWff, pts: 5, minus: 0.1, deduct: '요소 누락 시 -0.1', step: 2 },
  { id: 'subunits', group: '실시', item: '예하부대', text: '예하, 배속, 파견 부대의 임무는 명확하며 상호 협조할 사항을 명시하였는가?', pts: 2, minus: 0.1, deduct: '부대 누락 시 -0.1', step: 2 },
  { id: 'coord', group: '실시', item: '협조지침', text: x.coord, pts: 2, minus: 0.1, deduct: '요소 누락 시 -0.1', step: 1 },
  { id: 'sustain', group: '지속지원', item: '', text: x.sustain, pts: 10, minus: 0.1, deduct: '요소 누락 시 -0.1', step: 6 },
  { id: 'c2', group: '지휘 및 통신', item: '', text: x.c2, pts: 15, minus: 0.1, deduct: '요소 누락 시 -0.1', step: 6 }
];
const evCk = (text, deduct, points) => ({ text, deduct, ...(points ? { points } : {}) });
const EV_ORG = { id: 'org', group: '부록 #1 전투편성', pts: 20, minus: 1, checks: [
  evCk('상급부대 명령과 일치하며 군대부호를 정확히 사용하였는가?', '미일치 및 부정확 시 -1'),
  evCk('예하부대 및 배속 및 파견부대를 빠짐없이 전투편성에 포함하였는가?', '누락 시 -1')
] };
export const ORDER_EVAL = {
  def: {
    title: '대대 방어작전 명령 평가표', source: '최종보고서 p.40–43', draft: false,
    body: evBody({
      enemy: '여단 명령과 부록에서 제시한 적 상황 및 적 방책과 일치하며 대대 방어작전 명령에 부합되도록 구체화 되었는가?',
      mission: '대대의 임무는 상급부대에서 부여한 명시된 과업과 추정된 과업을 모두 포함하고 있으며 간결하고 명확하게 기술되었는가? (예) 1) 적 공격 격퇴, 2) 주요 지형지물 확보, 3) 시간 확보, 4) 공격 또는 안정화작전 여건 조성',
      hintent: '여단장의 작전 목표와 의도는 여단 방어작전명령과 일치하는가?',
      keytask: '적의 위협을 우선순위에 따라 어떻게 처리할 지 명확히 기술하였는가?',
      endstate: '작전이 종료되었을 때 적과 아군의 상태는 상급부대 의도와 부합하는가?',
      conceptArea: '경계지역, 주방어지역, 후방지역별로 구체화된 작전개념을 제시하였는가?',
      conceptWff: '기동, 화력, 전자전, 공병작전, 정보 계획은 할당된 전투력과 상급부대 지원 능력을 고려하여 구체화 되었는가?',
      coord: '지휘관 우선정보요구와 우군 첩보, 교전규칙 등을 포함하였는가?',
      sustain: '경계, 주방어, 후방지역을 포함한 지속지원 계획을 작성하였는가? 상급 및 인접부대 역량과 민간역량을 포함하였는가?',
      c2: '주지휘소 및 예비지휘소 위치, 예하부대와 연락수단, 통신전자운용지시, 유무선 통신대책과 우발계획을 포함하였는가?'
    }),
    annex: [
      EV_ORG,
      { id: 'intel', group: '부록 #2 정보', pts: 20, minus: 1, checks: [
        evCk('적 편성과 전투력은 정확하게 기술되었는가?', '부정확 시 -1'),
        evCk('적의 의도와 목적은 기술되었는가?', '부정확 시 -1'),
        evCk('적 방책은 적전술에 맞게 작성되었는가?', '적전술과 미일치 시 -1')
      ] },
      { id: 'ops', group: '부록 #3 작전', pts: 20, minus: 1, checks: [
        evCk('부여받은 작전지역을 정확히 도식하였는가?', '부정확시 -1'),
        evCk('군대부호를 알맞게 활용하여 아군의 강점을 최대로 이용할 수 있도록 도식하였는가?', '누락 및 미흡 시 -1', [
          '적의 정찰을 격퇴하거나 기만했는가?', '적의 기동을 지연시키는가?', '적 예비대를 와해시키는가?', '적의 화력지원을 무력화시키는가?', '적의 지휘 통제를 방해하는가?',
          '적의 공격을 둔화시키기 위해 역습과 대화력전을 수행하는가?', '전자전 공격을 포함하였는가?', '주요지형지물을 방어하기 위해 장애물을 효과적으로 이용하는가?',
          '협조된 방어에 필요한 최신화된 아군의 첩보를 활용하고 있는가?', '사이버공간을 방어작전에 활용하고 있는가?',
          '적의 가장 가능성 있는 방책을 기반으로 전투력을 배분하여 상대적 이점을 달성하고 있는가?', '경계지역과 지원지역의 기동계획도 작성되었는가?',
          '감시, 수색, 경계자산과 전투전초와 감시소와 청음초 등 예하 및 배속부대의 역량을 통합하였는가?'
        ]),
        evCk('공세행동 등 예비대 활용계획을 도식하였는가?', '누락 시 -1')
      ] },
      { id: 'fires', group: '부록 #4 화력', pts: 20, minus: 1, checks: [
        evCk('전투편성에 포함된 모든 화력이 사거리의 이점을 활용할 수 있게 도식되었는가?', '미흡 시 -1', [
          '화력의 우선권을 선정하였는가?', '주노력 방향에 병력을 집중하고 다른 지역은 장애물, 경계부대, 화력지원을 통해 보강하였는가?'
        ]),
        evCk('적의 강점을 축차적으로 약화시키도록 화력계획을 수립하였는가?', '미흡 시 -1'),
        evCk('장애물 계획과 부합하는가?', '미흡 시 -1')
      ] },
      { id: 'protect', group: '부록 #5 방호', pts: 20, minus: 1, checks: [
        evCk('화력계획과 부합하는가?', '미흡 시 -1'),
        evCk('적의 강점을 회피할 수 있도록 장애물은 배치되었는가?', '미흡 시 -1'),
        evCk('자연장애물과 인공장애물을 상황에 맞게 조합하였는가?', '미흡 시 -1')
      ] }
    ]
  },
  // 초안 — 최종보고서에 공격 평가표 없음. 방어 평가표의 틀로 만든 임의안 (구분 · 배점 · 감점은 방어와 같고 내용만 대대 공격작전으로: 공격개시선 · 목표 · 주공/조공 · 돌파/우회 · 화력 준비 · 장애물 개척 · 예비대 투입 · 목표 확보 후 재편성)
  atk: {
    title: '대대 공격작전 명령 평가표 (초안)', source: '최종보고서 p.40–43 방어 평가표의 틀로 만든 임의안', draft: true,
    body: evBody({
      enemy: '여단 명령과 부록에서 제시한 적 상황 및 적 방책과 일치하며 대대 공격작전 명령에 부합되도록 구체화 되었는가?',
      mission: '대대의 임무는 상급부대에서 부여한 명시된 과업과 추정된 과업을 모두 포함하고 있으며 간결하고 명확하게 기술되었는가? (예) 1) 적 격멸, 2) 목표 확보, 3) 적 방어체계 와해, 4) 후속 작전 여건 조성',
      hintent: '여단장의 작전 목표와 의도는 여단 공격작전명령과 일치하는가?',
      keytask: '적의 방어 편성(경계부대, 주방어부대, 예비대)을 우선순위에 따라 어떻게 처리할 지 명확히 기술하였는가?',
      endstate: '작전이 종료되었을 때(목표 확보 후 재편성) 적과 아군의 상태는 상급부대 의도와 부합하는가?',
      conceptArea: '주공, 조공, 예비별로 구체화된 작전개념(공격개시선 통과, 돌파 또는 우회, 예비대 투입, 목표 확보 후 재편성)을 제시하였는가?',
      conceptWff: '기동, 화력(공격준비사격), 전자전, 공병작전(장애물 개척), 정보 계획은 할당된 전투력과 상급부대 지원 능력을 고려하여 구체화 되었는가?',
      coord: '지휘관 우선정보요구와 우군 첩보, 교전규칙, 통제수단(공격개시선, 공격개시시간, 목표) 등을 포함하였는가?',
      sustain: '주공, 조공, 예비를 포함한 지속지원 계획(공격 기세 유지를 위한 재보급, 후송)을 작성하였는가? 상급 및 인접부대 역량과 민간역량을 포함하였는가?',
      c2: '주지휘소 및 예비지휘소 위치와 이동 계획, 예하부대와 연락수단, 통신전자운용지시, 유무선 통신대책과 우발계획을 포함하였는가?'
    }),
    annex: [
      EV_ORG,
      { id: 'intel', group: '부록 #2 정보', pts: 20, minus: 1, checks: [
        evCk('적 방어 편성과 전투력은 정확하게 기술되었는가?', '부정확 시 -1'),
        evCk('적의 의도와 목적은 기술되었는가?', '부정확 시 -1'),
        evCk('적 방책(방어 편성, 예비대 운용, 역습)은 적전술에 맞게 작성되었는가?', '적전술과 미일치 시 -1')
      ] },
      { id: 'ops', group: '부록 #3 작전', pts: 20, minus: 1, checks: [
        evCk('부여받은 작전지역(전투지경선, 공격개시선, 목표)을 정확히 도식하였는가?', '부정확시 -1'),
        evCk('군대부호를 알맞게 활용하여 아군의 강점을 최대로 이용할 수 있도록 도식하였는가?', '누락 및 미흡 시 -1', [
          '적의 경계부대를 격퇴하거나 우회하는가?', '주공 방향에 전투력을 집중하였는가?', '조공으로 적을 고착하거나 기만하는가?', '돌파구를 형성하고 확장하거나 적의 강점을 우회하는가?',
          '적 예비대의 역습을 차단하는가?', '적의 화력지원을 무력화시키는가?', '적의 지휘 통제를 방해하는가?', '전자전 공격을 포함하였는가?',
          '적 장애물을 개척하거나 우회하는 통로를 도식하였는가?', '협조된 공격에 필요한 최신화된 적과 아군의 첩보를 활용하고 있는가?', '사이버공간을 공격작전에 활용하고 있는가?',
          '적의 가장 가능성 있는 방책을 기반으로 전투력을 배분하여 상대적 이점을 달성하고 있는가?', '집결지에서 공격개시선까지의 이동과 목표 확보 후 재편성 계획도 작성되었는가?',
          '감시, 수색, 경계자산 등 예하 및 배속부대의 역량을 통합하였는가?'
        ]),
        evCk('예비대 투입 계획(투입 시기, 방향)을 도식하였는가?', '누락 시 -1')
      ] },
      { id: 'fires', group: '부록 #4 화력', pts: 20, minus: 1, checks: [
        evCk('전투편성에 포함된 모든 화력이 사거리의 이점을 활용할 수 있게 도식되었는가?', '미흡 시 -1', [
          '화력의 우선권을 선정하였는가?', '공격준비사격과 주공 방향에 화력을 집중하고 다른 지역은 조공, 연막, 화력지원을 통해 보강하였는가?'
        ]),
        evCk('적의 강점을 축차적으로 약화시키도록 화력계획을 수립하였는가?', '미흡 시 -1'),
        evCk('장애물 개척 계획과 부합하는가?', '미흡 시 -1')
      ] },
      { id: 'protect', group: '부록 #5 방호', pts: 20, minus: 1, checks: [
        evCk('화력계획과 부합하는가?', '미흡 시 -1'),
        evCk('적의 강점을 회피할 수 있도록 장애물 개척 지점과 우회로를 선정하였는가?', '미흡 시 -1'),
        evCk('적의 자연장애물과 인공장애물을 상황에 맞게 개척 또는 우회하도록 조합하였는가?', '미흡 시 -1')
      ] }
    ]
  }
};
// 채점하는 본문 줄과 분모: { rows (skip 없는 줄), skipped (뺀 줄), total (채점 배점 합 — 90), full (평가표 배점 합 — 100) }
export function orderEvalGraded(type) {
  const ev = ORDER_EVAL[type === 'atk' ? 'atk' : 'def'];
  const rows = ev.body.filter((r) => !r.skip), skipped = ev.body.filter((r) => r.skip), sum = (l) => l.reduce((n, r) => n + r.pts, 0);
  return { rows, skipped, total: sum(rows), full: sum(ev.body) };
}
// 얻은 점수 (채점하는 줄의 합) → 100점 환산 (소수 첫째 자리 · 0~100)
export function orderEvalScore(type, earned) {
  const { total } = orderEvalGraded(type), e = Math.min(total, Math.max(0, Number(earned) || 0));
  return Math.round((e / total) * 1000) / 10;
}
// ── 수준 문장 = 개조식 (사용자 2026-12-03 — 200~400자 문단 대신 「· 」 로 시작하는 짧은 줄 2~5개 · 줄바꿈 \n · 한 수준 220자 안):
//   1 · 4 · 5 · 6단계는 위 문단 (LV_*_P) 의 뜻을 줄여 옮겼고, 2 임무분석 · 3 방책수립 · 7 명령완성은 명령의 내용이라 위 평가표 (ORDER_EVAL) 의 기준 · 낱말을 따른다 —
//   임무 = 명시된 과업 + 추정된 과업 모두 · 간결 · 명확 / 작전개념 = 경계 · 주방어 · 후방지역별 (공격 초안 = 주공 · 조공 · 예비별) + 기동 · 화력 · 전자전 · 공병 · 정보 / 부록 = 군대부호 · 전투편성 · 화력–장애물 부합.
//   IPB (관심/작전지역 · 지형 · 기상 · 민간요소) 를 학생에게 묻는 줄은 없다 — 그래서 평가표 지속지원의 「민간역량」 도 수준 문장에는 넣지 않았다.
//   접근로 판단도 지형분석 (교관 자료) 이라 3 방책수립 방어 A 는 「방어 중점과 결정적 지점」 으로 쓴다 (검토 2026-12-03 — 사용자 「ipb는 채점에서 제외해야하는게 맞아」).
//   7 명령완성 B 의 「기능별 계획」 = 평가표 실시의 기동 · 화력 · 전자전 · 공병작전 · 정보 계획 (5점), A 의 「배속/파견」 = 평가표 「예배속 및 파견부대」 (5점).
const BL = (...lines) => lines.map((x) => `· ${x}`).join('\n');
const LV_PLAN = {
  atk: {
    A: BL('최초 계획지침 · 시간사용계획 · 준비명령을 모두 작성함', '계획지침에 계획 방식과 시간 배분(1/3 · 2/3)이 있음', '명령 수령 시각 · 작전 개시(H시)가 상급부대 명령과 같음', '준비명령에 임무와 예하부대 준비 지시(이동 · 정찰 등)가 있음'),
    B: BL('세 항목을 모두 썼고 시간이 상급부대 명령과 같음', '계획지침에 시간 배분이 없거나 일반적인 글임', '또는 준비명령의 임무 · 준비 지시 한쪽이 모호함'),
    C: BL('세 항목 가운데 하나가 빠짐', '또는 명령 수령 시각 · 작전 개시(H시)가 비었거나 상급부대와 다름', '또는 준비명령에 임무나 준비 지시 한쪽이 통째로 없음'),
    D: BL('최초 계획지침과 준비명령이 둘 다 없음', '또는 준비명령의 작전 종류 · 시간 · 장소가 상급부대 명령과 어긋남')
  },
  def: {
    A: BL('최초 계획지침 · 시간사용계획 · 준비명령을 모두 작성함', '계획지침에 계획 방식과 시간 배분(1/3 · 2/3)이 있음', '명령 수령 시각 · 방어 준비 완료(H시)가 상급부대 명령과 같음', '준비명령에 임무와 예하부대 준비 지시(진지 점령 · 장애물 등)가 있음'),
    B: BL('세 항목을 모두 썼고 시간이 상급부대 명령과 같음', '계획지침에 시간 배분이 없거나 일반적인 글임', '또는 준비명령의 임무 · 준비 지시 한쪽이 모호함'),
    C: BL('세 항목 가운데 하나가 빠짐', '또는 명령 수령 시각 · 방어 준비 완료(H시)가 비었거나 상급부대와 다름', '또는 준비명령에 임무나 준비 지시 한쪽이 통째로 없음'),
    D: BL('최초 계획지침과 준비명령이 둘 다 없음', '또는 준비명령의 작전 종류 · 시간 · 장소가 상급부대 명령과 어긋남')
  }
};
const LV_MISSION = {
  A: BL('임무진술에 명시된 과업 · 추정된 과업이 모두 있고 간결 · 명확함', '필수과업을 가려냈고 임무진술에 누가 · 언제 · 어디서 · 무엇을 · 왜가 있음', '지휘관 의도 · 주요과업 · 최종상태가 상급부대(1 · 2단계 위) 의도와 맞음', '준수 · 금지사항과 사실 및 가정이 상급부대 판단과 맞음', '문제규정 · 수정된 계획지침 · CCIR · EEFI가 이 임무에 맞게 구체적임'),
  B: BL('필수과업과 임무진술의 다섯 요소는 맞음', '추정된 과업 · 준수/금지사항 · 사실 및 가정 일부가 빠짐', '또는 지휘관 의도 · 주요과업 · 계획지침 · CCIR이 일반적인 글임'),
  C: BL('필수과업 일부가 빠졌거나 명시된 과업과 가려 쓰지 않음', '또는 임무진술에 빈 요소(언제 · 어디서 · 왜)가 있거나 장황함', '또는 지휘관 의도 · 최종상태가 상급부대 의도와 이어지지 않음', '또는 준수 · 금지사항이 통째로 없음'),
  D: BL('필수과업이나 임무진술이 없음', '또는 임무진술의 과업 · 목적이 상급부대가 준 과업 · 의도와 다름', '또는 상급부대 명령에 없는 과업을 필수과업으로 정함')
};
const LV_COA2 = {
  atk: {
    A: BL('상대적 전투력 비교로 결정적 지점과 주공 · 조공 · 예비를 정함', '작전개념이 주공 · 조공 · 예비별로 구체적이고 방책끼리 뚜렷이 다름', '기동 · 화력 · 전자전 · 공병 · 정보 계획이 가용 전투력에 맞게 구체적임', '도/서식에 전투편성 · 통제수단(공격개시선 · 목표)이 군대부호로 정확함', '화력과 장애물 개척 도/서식이 서로 맞고 화력 우선순위가 있음'),
    B: BL('방책이 실현 가능하고 작전개념 · 도/서식이 있음', '방책 사이의 차이가 작거나 전투력 비교가 주공 · 조공 결정으로 안 이어짐', '또는 주공 · 조공 · 예비별 작전개념이나 기능별 계획 일부가 일반적임', '또는 도/서식 일부가 비었거나 작전개념과 조금 어긋남'),
    C: BL('상대적 전투력 비교가 비었거나 비율만 있고 평가가 없음', '또는 작전개념에 주공 · 조공 구분이나 예비대 운용이 없음', '또는 과업이 없는 예하부대가 있거나 전투편성에 빠진 부대가 있음', '또는 통제수단(목표 · 통제선)이 빠졌거나 도/서식끼리 어긋남'),
    D: BL('작전개념이나 도/서식이 없음', '또는 방책이 임무 · 지휘관 의도를 달성하지 못함', '또는 상급부대 명령(목표 · 경계선 · 시간)과 어긋남')
  },
  def: {
    A: BL('상대적 전투력 비교로 방어 중점과 결정적 지점을 정함', '작전개념이 경계 · 주방어 · 후방지역별로 구체적이고 방책끼리 뚜렷이 다름', '기동 · 화력 · 전자전 · 공병 · 정보 계획이 가용 전투력에 맞게 구체적임', '도/서식에 전투편성 · 전투진지 · 예비대(역습) 운용이 군대부호로 정확함', '화력과 장애물 도/서식이 서로 맞고 화력 우선순위가 있음'),
    B: BL('방책이 실현 가능하고 작전개념 · 도/서식이 있음', '방책 사이의 차이가 작거나 전투력 비교가 방어 중점 결정으로 안 이어짐', '또는 경계 · 주방어 · 후방지역별 작전개념이나 기능별 계획 일부가 일반적임', '또는 장애물 · 역습 등 도/서식 일부가 비었거나 작전개념과 조금 어긋남'),
    C: BL('상대적 전투력 비교가 비었거나 비율만 있고 평가가 없음', '또는 경계 · 주방어 · 후방지역(예비/역습)이 서로 이어지지 않음', '또는 과업이 없는 예하부대가 있거나 전투편성에 빠진 부대가 있음', '또는 화력과 장애물 도/서식이 어긋나거나 군대부호가 틀림'),
    D: BL('작전개념이나 도/서식이 없음', '또는 방책이 방어 임무 · 지휘관 의도를 달성하지 못함', '또는 상급부대 명령(책임지역 · 방어 준비 완료 시간)과 어긋남')
  }
};
const LV_ANALYSIS = {
  A: BL('결정적 사건마다 아 행동–적 대응–아 역대응에 시간 · 부대 · 장소가 드러남', '적 대응이 워게임 설정의 적 방책(최유력 또는 최위험)과 맞음', '통합전투력운용도표에 사건별 · 기능별 운용이 채워져 있음', '워게임에서 찾은 약점을 보완된 방책에 반영함'),
  B: BL('기록표와 보완된 방책이 있음', '일부 사건의 적 대응 · 아 역대응이 단순하거나 결정적 사건 표시가 없음', '또는 통합전투력운용도표 일부가 비었거나 보완된 방책이 일반적임'),
  C: BL('적 대응이나 아 역대응이 빈 사건이 여럿임', '또는 적 대응이 고른 적 방책과 맞지 않음', '또는 보완된 방책이 없거나 워게임 결과와 이어지지 않음'),
  D: BL('아 행동–적 대응–아 역대응 기록표가 없거나 한 줄뿐임', '또는 기록한 아 행동이 3단계 방책 · 상급부대 명령과 어긋남')
};
const LV_COMPARE = {
  A: BL('방책마다 장점 · 단점을 워게임 결과에 근거해 씀', '평가요소가 지휘관 계획지침 · 임무에서 나옴', '가중치와 방책별 값이 모두 채워져 있음', '건의 방책이 총계 · 우선순위와 맞고 근거에 장단점 · 위험이 있음'),
  B: BL('장점 · 단점, 비교표, 건의 방책 · 근거가 모두 있음', '장점 · 단점이 일반적이거나 평가요소 일부가 임무와 관계가 약함', '또는 건의 근거가 「총계가 높다」 수준임'),
  C: BL('비교표에 빈 칸(가중치 · 방책별 값)이 있음', '또는 일부 방책의 장점 · 단점이 빠짐', '또는 건의 방책이 총계 · 우선순위와 다른데 까닭이 없음', '또는 건의 근거가 없음'),
  D: BL('장점 · 단점과 비교표가 모두 없거나 건의 방책이 없음', '또는 건의 방책이 상급부대 명령 · 지휘관 계획지침과 어긋남')
};
const LV_APPROVE = {
  A: BL('5단계 건의 · 우선순위에 맞는 방책을 승인함(다르면 까닭을 밝힘)', '지휘관 결심에 결심 근거와 받아들이는 위험이 있음', '조정 · 보완 사항이 워게임 · 비교에서 나온 약점을 고친 것임', '조정 · 보완 사항에 부대 · 시간 · 장소가 있어 명령에 그대로 옮길 수 있음'),
  B: BL('방책승인 · 지휘관 결심 · 조정 · 보완 사항이 모두 있고 건의와 맞음', '결심 근거가 일반적임', '또는 조정 · 보완 사항에 부대 · 시간 · 장소가 없어 명령에 옮기기 어려움'),
  C: BL('승인 방책이 5단계 건의 · 우선순위와 다른데 까닭이 없음', '또는 지휘관 결심에 근거가 없음', '또는 조정 · 보완 사항이 없거나 워게임 · 비교 결과와 이어지지 않음'),
  D: BL('방책승인이나 지휘관 결심이 없음', '또는 승인 방책 · 결심이 상급부대 명령 · 지휘관 의도와 어긋남')
};
// 7 명령완성 — 평가표 본문의 구분 그대로: 머릿글 · 상황 (IPB 4줄 제외) · 임무 · 실시 · 지속지원 · 지휘 및 통신 + 부록이 본문과 맞는지. 공격은 초안 평가표 (ORDER_EVAL.atk)
const LV_ORDER = {
  atk: {
    A: BL('머릿글 · 지속지원 · 지휘 및 통신에 빠진 요소가 없음', '상황(적 · 상급부대 임무/의도 · 배속/파견 · 가정)이 상급부대 명령과 일치함', '임무에 명시된 과업 · 추정된 과업이 모두 있고 간결 · 명확함', '의도 · 주요과업 · 최종상태가 상급부대 의도와 맞음', '주공 · 조공 · 예비별 작전개념과 예하부대 과업이 부록과 맞음'),
    B: BL('5개항을 모두 썼고 승인 방책 · 상급부대 명령과 맞음', '머릿글 · 지속지원 · 지휘 및 통신 요소 일부가 빠짐', '또는 주공 · 조공 · 예비별 작전개념이나 기능별 계획이 일반적임', '또는 협조지시(우선정보요구 · 교전규칙 등)나 부록 일부가 빠짐'),
    C: BL('상황이 상급부대 명령(적 상황 · 상급부대 의도)과 맞지 않음', '또는 임무에 명시된 과업이 빠졌거나 장황하고 모호함', '또는 실시가 승인 방책과 일부 다르거나 과업 없는 예하부대가 있음', '또는 공격개시선 · 공격개시시간 · 목표 가운데 빠진 것이 있음'),
    D: BL('5개항 중 빈 항이 있거나 작전개념 · 예하부대 과업이 통째로 없음', '또는 승인하지 않은 방책으로 씀', '또는 목표 · 최종상태가 상급부대가 준 과업 · 의도와 다름')
  },
  def: {
    A: BL('머릿글 · 지속지원 · 지휘 및 통신에 빠진 요소가 없음', '상황(적 · 상급부대 임무/의도 · 배속/파견 · 가정)이 상급부대 명령과 일치함', '임무에 명시된 과업 · 추정된 과업이 모두 있고 간결 · 명확함', '의도 · 주요과업 · 최종상태가 상급부대 의도와 맞음', '경계 · 주방어 · 후방지역별 작전개념과 예하부대 과업이 부록과 맞음'),
    B: BL('5개항을 모두 썼고 승인 방책 · 상급부대 명령과 맞음', '머릿글 · 지속지원 · 지휘 및 통신 요소 일부가 빠짐', '또는 경계 · 주방어 · 후방지역별 작전개념이나 기능별 계획이 일반적임', '또는 협조지시(우선정보요구 · 교전규칙 등)나 부록 일부가 빠짐'),
    C: BL('상황이 상급부대 명령(적 상황 · 상급부대 의도)과 맞지 않음', '또는 임무에 명시된 과업이 빠졌거나 장황하고 모호함', '또는 실시가 승인 방책과 일부 다르거나 과업 없는 예하부대가 있음', '또는 작전개념과 부록(작전 · 화력 · 방호)이 서로 어긋남'),
    D: BL('5개항 중 빈 항이 있거나 작전개념 · 예하부대 과업이 통째로 없음', '또는 승인하지 않은 방책으로 씀', '또는 임무 · 최종상태가 상급부대가 준 방어 과업 · 의도와 다름')
  }
};
// 7 명령완성 설명 = 평가표 본문의 구분과 배점 (채점하는 90점 — 상황 25 가운데 IPB 10 제외) · 300자 안
const ORDER_DESC = {
  atk: '머릿글 10 · 상황 15(적 상황 · 아군 상황 · 가정 — 교관이 주는 IPB 10 제외) · 임무 15 · 실시 25(의도 · 주요과업 · 최종상태 · 주공/조공/예비별 작전개념 · 예하부대 · 협조지시) · 지속지원 10 · 지휘 및 통신 15 · 부록(도/서식)과 본문 일치 — 공격 평가표 초안',
  def: '머릿글 10 · 상황 15(적 상황 · 아군 상황 · 가정 — 교관이 주는 IPB 10 제외) · 임무 15 · 실시 25(의도 · 주요과업 · 최종상태 · 경계/주방어/후방지역별 작전개념 · 예하부대 · 협조지시) · 지속지원 10 · 지휘 및 통신 15 · 부록(도/서식)과 본문 일치 — 대대 방어작전 명령 평가표'
};
const levelsOf = (type) => [LV_PLAN[type], LV_MISSION, LV_COA2[type], LV_ANALYSIS, LV_COMPARE, LV_APPROVE, LV_ORDER[type]];
// 가중치 = 최종보고서 평가표 기준 (사용자 2026-12-03 「가중치는 최종보고 기준으로 정해볼래?」) — 평가표 항목을 학생이 처음 만드는 MDMP 단계에 붙였다 (ORDER_EVAL body 의 step):
//   본문 (채점 90점): 2 임무분석 = 적 상황 5 + 상급부대 임무 · 의도 3 + 예배속 · 파견 5 + 가정 2 + 임무 15 + 차상급 지휘관의도 5 + 주요 임무 5 + 최종상태 3 + 협조지침 2 = 45
//                     3 방책수립 = 작전개념 3 + 5 + 예하부대 2 = 10 / 7 명령완성 = 머릿글 10 + 지속지원 10 + 지휘 및 통신 15 = 35
//   부록 평가표 (100점 — 전투편성 · 정보 · 작전 · 화력 · 방호 도식) = 모두 3 방책수립. 본문과 부록을 같은 비중으로 보면 평가표가 재는 것의 2단계 ≈ 25% · 3단계 ≈ 55% · 7단계 ≈ 20%.
//   1 · 4 · 5 · 6단계는 평가표가 재지 않는 과정 단계 — 과정도 채점하도록 작은 몫을 남긴다. 그래서 1 = 5 · 2 = 20 · 3 = 40 · 4 = 10 · 5 = 5 · 6 = 5 · 7 = 15 (공격 · 방어 · 모든 제대 같음).
//   RUBRIC_W_OLD = 바로 앞 기본 가중치 — 저장된 루브릭의 일곱 가중치가 모두 이것과 같을 때만 새 가중치로 옮긴다 (아래 rubricToDefault)
export const RUBRIC_W = [5, 20, 40, 10, 5, 5, 15];
export const RUBRIC_W_OLD = [10, 30, 20, 20, 5, 5, 10];
// 앞선 기본값 모음 (영역 7개의 수준 문장 + 7 명령완성 설명) — 저장된 루브릭이 이 가운데 하나와 글자가 같을 때만 지금 기본값으로 옮긴다:
//   [0] 2026-11-11 짧은 문장 (RUBRIC_LEVELS_OLD · ORDER_RUBRIC_OLD) · [1] 2026-12-03 긴 문단 초안 (LV_*_P · ORDER_DESC_P)
export const RUBRIC_OLD_SETS = ['atk', 'def'].reduce((o, t) => ({ ...o, [t]: [
  { levels: [...RUBRIC_LEVELS_OLD[t], ORDER_RUBRIC_OLD.levels], desc7: ORDER_RUBRIC_OLD.desc },
  { levels: [LV_PLAN_P[t], LV_MISSION_P, LV_COA2_P[t], LV_ANALYSIS_P, LV_COMPARE_P, LV_APPROVE_P, LV_ORDER_P[t]], desc7: ORDER_DESC_P[t] }
] }), {});
// 평가 영역 = MDMP 7단계 하나씩 (사용자 2026-11-16 「루브릭에 묶여 있다고?」 → 「따로 해 따로」): 원본 시안은 5 · 6단계를 「5~6 비교·승인」 한 영역 (가중치 10) 으로
//   채점했다 — 화면은 7단계인데 채점만 6칸이라 곳곳에 「5~6」 이 나왔다. 이제 5 방책비교 · 6 방책승인 을 따로 (기본 가중치 5 · 5).
//   저장된 6영역 루브릭 · 채점은 서버를 켤 때 7영역으로 옮긴다 (splitRubric56 · splitScores56 — server grading/rubrics.js): 가중치는 반씩 · 등급은 두 단계에 같은 값 (총점 그대로)
export const AREA_56_OLD = '5~6 비교·승인';
export const AREA_56 = '5·6 방책비교·승인';
const STEP6_LABELS = new Set(['방책승인', '지휘관 결심', '조정 · 보완된 방책 사항']); // answerItems 의 6단계 항목 이름 (예전에는 5 · 6단계가 탭 4 하나)
// 6영역 루브릭 → 7영역 (아니면 null)
export function splitRubric56(rb) {
  if (!rb || !Array.isArray(rb.areas) || rb.areas.length !== 6) return null;
  const a = rb.areas[4] || {}, w = Number.isInteger(a.w) ? a.w : 10, w5 = Math.ceil(w / 2);
  const std = a.name === AREA_56 || a.name === AREA_56_OLD || !String(a.name || '').trim();
  const five = { ...a, name: std ? '5 방책비교' : `${a.name} (비교)`, w: w5, ...(std ? { desc: '장·단점 · 평가요소/가중치 · 총계/우선순위 · 건의 방책' } : {}) };
  const six = { ...a, name: std ? '6 방책승인' : `${a.name} (승인)`, w: w - w5, ...(std ? { desc: '승인 방책 · 지휘관 결심 · 조정·보완 사항', levels: { ...LV_COMMON.approve } } : {}) };
  return { ...rb, areas: [...rb.areas.slice(0, 4), five, six, rb.areas[5]] };
}
// 영역 번호로 적힌 값 (등급 · AI 영역 판정) 을 옮긴다: 0~3 그대로 · 4 → 4 와 5 · 5 → 6
export function splitScores56(o) {
  const out = {};
  for (const [k, v] of Object.entries(o || {})) { const i = Number(k); if (i < 4) out[i] = v; else if (i === 4) { out[4] = v; out[5] = v; } else if (i === 5) out[6] = v; }
  return out;
}
// 항목이 적힌 탭 번호 (AI 항목 판정 · 글 위 주석): 탭 5 (7단계) → 6 · 탭 4 의 6단계 항목 → 5
export const splitTab56 = (tab, label) => (tab === 5 ? 6 : tab === 4 && STEP6_LABELS.has(String(label || '')) ? 5 : tab);
export const RUBRIC_DEFAULT = {
  atk: {
    areas: [
      { name: '1 계획·명령수령', w: 5, desc: '지휘관 최초 계획지침 · 시간사용계획 · 준비명령 수령' },
      { name: '2 임무분석', w: 20, desc: '필수 산출물 6종 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI' },
      { name: '3 방책수립', w: 40, desc: '상대적 전투력 · 작전의 틀 · 작전개념 · 도/서식 7종' },
      { name: '4 방책분석', w: 10, desc: '아 행동–적 대응–아 역대응 · 통합전투력운용도표 · 보완된 방책' },
      { name: '5 방책비교', w: 5, desc: '장·단점 · 평가요소/가중치 · 총계/우선순위 · 건의 방책' },
      { name: '6 방책승인', w: 5, desc: '승인 방책 · 지휘관 결심 · 조정·보완 사항' },
      { name: '7 명령완성', w: 15, desc: '5개항 · 주요과업 · 작전개념 · 부록 7종' }
    ],
    fatal: ['의도–실시 불일치', '필수과업 누락', '통제수단 미설정', '도/서식 간 모순']
  },
  def: {
    areas: [
      { name: '1 계획·명령수령', w: 5, desc: '지휘관 최초 계획지침 · 시간사용계획(방어 준비 완료 기준) · 준비명령 수령' },
      { name: '2 임무분석', w: 20, desc: '필수 산출물 6종 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI' },
      { name: '3 방책수립', w: 40, desc: '상대적 전투력 · 작전의 틀(경계 · 주방어 · 예비/역습) · 작전개념 · 도/서식 7종' },
      { name: '4 방책분석', w: 10, desc: '아 행동–적 대응–아 역대응 · 통합전투력운용도표 · 보완된 방책' },
      { name: '5 방책비교', w: 5, desc: '장·단점 · 평가요소/가중치 · 총계/우선순위 · 건의 방책' },
      { name: '6 방책승인', w: 5, desc: '승인 방책 · 지휘관 결심 · 조정·보완 사항' },
      { name: '7 명령완성', w: 15, desc: '5개항 · 주요과업 · 작전개념 · 부록 7종' }
    ],
    fatal: ['경계–주전투 연계 부재', '철수 기준 미설정', '역습 조건 미설정', '도/서식 간 모순']
  }
};
for (const type of ['atk', 'def']) { RUBRIC_DEFAULT[type].areas.forEach((a, i) => { a.levels = { ...levelsOf(type)[i] }; }); RUBRIC_DEFAULT[type].areas[6].desc = ORDER_DESC[type]; }
// ── 작전 부대별 채점 기준 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 … 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」 · 초안 — 보병학교 확인 전):
//    rubricFor(type, unit) — unit = tasks.unit 글자 또는 shared/echelon.js echelonOf(unit) 결과 ({ key }). 대대 (빈 값 · 모르는 값) 는 RUBRIC_DEFAULT[type] 그대로.
//    중대 · 연대는 영역 이름 · 가중치 · 치명적 오류는 같고 수준 문장 · 설명만 다르다: 문장마다 처음 나오는 「예하부대」 에 그 제대의 예하 (소대 · 대대) 를 붙이고, 아래 표의 글을 바꾸거나 덧붙인다.
//    중대 — FM 5-0 7-23 (제약이 있으면 통상 방책 하나) · 7-26 (대대 미만은 전투력 비교를 수치보다 판단으로) · 7-34 (방책이 여럿일 때 비교) · 7-39 (구두 명령 5개항 + 도식 · 통제수단): 3 · 5 · 7단계 요구를 낮춘다.
//    연대 — FM 5-0 1-28 (두 단계 아래 부대의 능력까지 고려) · 5-102 (두 제대 아래 전투력비) · 5-144 (워게임에 두 제대 아래 부대 목록): 3 · 4단계 A 에 덧붙인다.
//    shared/echelon.js 가 이 파일을 import 하므로 여기서 echelon.js 를 import 하지 않는다 (순환) — 제대 가르기 (echelonOf 와 같은 규칙) 와 호칭만 작게 다시 둔다 (server/test/order7.test.js 가 둘이 같은지 본다)
const RB_ECH = { co: { sub: '소대', sub2: '분대' }, rgt: { sub: '대대', sub2: '중대' } };
const rbKey = (unit) => {
  if (unit && typeof unit === 'object') return unit.key;
  const u = String(unit || '').replace(/\s+/g, '');
  return /대대/.test(u) ? 'bn' : /중대/.test(u) ? 'co' : /연대|여단/.test(u) ? 'rgt' : 'bn';
};
// [영역 번호 (0~6), 'A' | 'B' | 'C' | 'D' | 'desc', 유형 ('atk' | 'def' | null = 둘 다), 찾을 글 (null = 수준 문장 끝에 「· 」 줄 하나를 덧붙임), 바꿀 글]
//   찾을 글은 대대 기본 문장 (개조식) 안에 꼭 있어야 한다 — 없으면 그 줄은 건너뛰고 (화면은 죽지 않는다) rubricEditMisses() 가 알려 준다 (server/test/order7.test.js 가 빈 목록인지 본다).
//   지금은 대대 작전명령서만 쓴다 (사용자 2026-12-03 「나는 지금 대대작전명령서 밖에 없어」) — 중대 · 연대는 돌아가게만 둔다
const RB_EDITS = {
  co: [
    [2, 'A', null, '상대적 전투력 비교로', '전투력 비교(개략 비율 · 판단 위주)로'],
    [2, 'A', null, '방책끼리 뚜렷이 다름', '방책은 하나여도 됨'],
    [2, 'B', null, '방책 사이의 차이가 작거나', '방책이 둘 이상인데 차이가 작거나'],
    [2, 'C', null, '비율만 있고 평가가 없음', '평가 판단이 없음'],
    [4, 'A', null, null, '방책이 하나면 비교표 대신 장점 · 단점 · 위험과 건의 근거로 봄'],
    // 방책 하나로 비교표를 비운 답안이 A 와 C · D 에 함께 걸리지 않게 (검토 2026-12-03)
    [4, 'C', null, '비교표에 빈 칸(가중치 · 방책별 값)이 있음', '방책이 둘 이상인데 비교표에 빈 칸이 있음'],
    [4, 'D', null, '장점 · 단점과 비교표가 모두 없거나', '장점 · 단점이 없거나(방책이 둘 이상이면 비교표도 없거나)'],
    [6, 'A', null, '부록과 맞음', '도식 · 통제수단과 맞음'],
    [6, 'B', null, '부록 일부가 빠짐', '도식 · 통제수단 일부가 빠짐'],
    [6, 'desc', null, '부록(도/서식)과 본문 일치', '도식 · 통제수단과 본문 일치']
  ],
  rgt: [
    [2, 'A', null, '상대적 전투력 비교로', '두 단계 아래 (중대) 까지 본 전투력 비교로'],
    [3, 'A', null, null, '기록표에 두 단계 아래 (중대) 부대의 운용까지 드러남']
  ]
};
// miss (있으면) 에 못 찾은 줄을 모은다
function rbApply(t, k, miss) {
  const base = RUBRIC_DEFAULT[t], e = RB_ECH[k];
  const word = (s) => String(s || '').replace('예하부대', `예하부대(${e.sub})`); // 문장마다 처음 한 번만
  const areas = base.areas.map((a) => ({ ...a, desc: word(a.desc), levels: Object.fromEntries(Object.entries(a.levels || {}).map(([g, s]) => [g, word(s)])) }));
  for (const [i, g, ty, from, to] of RB_EDITS[k]) {
    if (ty && ty !== t) continue;
    const a = areas[i], cur = String((g === 'desc' ? a?.desc : a?.levels?.[g]) || '');
    if (!a || (from !== null && !cur.includes(from))) { if (miss) miss.push(`${k} ${t} ${i} ${g}: ${from}`); continue; }
    const next = from === null ? `${cur}\n· ${to}` : cur.replace(from, to);
    if (g === 'desc') a.desc = next; else a.levels[g] = next;
  }
  return { ...base, areas, fatal: [...base.fatal] };
}
export function rubricFor(type, unit) {
  const t = type === 'def' ? 'def' : 'atk', k = rbKey(unit);
  if (!RB_ECH[k]) return RUBRIC_DEFAULT[t]; // 대대 · 빈 값 · 모르는 값 — 글자 하나 다르지 않게
  return rbApply(t, k);
}
// RB_EDITS 가운데 기본 문장에서 찾지 못한 줄 (기본 문장을 고치고 표를 안 고쳤을 때) — 비어 있어야 한다
export function rubricEditMisses() {
  const miss = [];
  for (const k of Object.keys(RB_EDITS)) for (const t of ['atk', 'def']) rbApply(t, k, miss);
  return miss;
}
// 저장된 루브릭 → 지금 기본값 (2026-12-03 개조식 · 최종보고서 가중치). 순수 함수 — 바뀐 것이 있으면 새 루브릭, 없으면 null (두 번 돌려도 같다).
//   수준 문장: 영역마다 A~D 가 앞선 기본값 (RUBRIC_OLD_SETS · 2 임무분석은 「핵심과업」 이던 옛 글도) 과 글자가 같을 때만 · 교관이 고친 영역은 그대로.
//   7 명령완성 설명: 수준 문장이 기본값이고 설명이 앞선 기본 설명과 같을 때만.
//   가중치 (opt.weights 일 때만): 일곱 가중치가 모두 앞선 기본값 (10 · 30 · 20 · 20 · 5 · 5 · 10) 일 때만 — 교관이 하나라도 바꿨으면 그대로.
//   과제에 제출 · 채점이 있는지는 부르는 쪽 (server grading/rubrics.js toDefault1203) 이 가린다. 중대 · 연대 문장 (rubricFor) 은 다루지 않는다
const RB_OLD_56 = {"A": "평가요소가 지휘관 지침 · 작전 원칙에서 나왔고 가중치 · 총계 계산이 맞으며, 장 · 단점과 우선순위로 건의 방책을 논리적으로 제시하고 조정 · 보완 사항을 정리했다", "B": "비교는 했으나 평가요소 일부의 근거가 약하거나 장 · 단점이 일반적이다", "C": "가중치 · 총계 계산이 틀렸거나 건의 근거가 비교 결과와 맞지 않는다", "D": "비교 없이 방책을 골랐거나 승인 방책이 없다"};
const RB_OLD_7B = "5개항을 모두 썼고 승인 방책과 맞으며 철수 기준 · 역습 조건도 있으나, 표제 일부 (구두 명령 변경 여부 · 관련근거 등) 가 빠졌거나 경계 · 주방어 · 예비/역습 가운데 한 부분의 작전개념이 일반적이다. 또는 철수 기준 · 역습 조건이 측정할 수 없게 모호하거나, 예하부대 과업 · CCIR · 교전규칙 · 지속지원 · 지휘소 위치 가운데 빠지거나 모호한 것이 있거나, 부록 일부가 빠졌다";
export function rubricToDefault(rb, type, opt = {}) {
  const sets = RUBRIC_OLD_SETS[type], d = RUBRIC_DEFAULT[type];
  if (!rb || !Array.isArray(rb.areas) || rb.areas.length !== 7 || !sets || !d) return null;
  const lv = (a, to) => ['A', 'B', 'C', 'D'].every((g) => String(a?.levels?.[g] || '').trim() === String(to?.[g] || '').trim());
  const olds = (i) => [...sets.map((s) => s.levels[i]), ...(i === 1 ? [{ ...sets[0].levels[1], A: sets[0].levels[1].A.replace('주요과업', '핵심과업') }] : []),
    // 저장된 자료에서 찾은 옛 기본값 두 가지 (2026-12-03 시험 서버 과제 234 — 위 두 벌로는 5 · 7영역이 옮겨지지 않았다):
    //   5 방책비교 = 「5~6 비교·승인」 을 둘로 나눌 때 5영역에 남은 옛 합친 문장 · 7 명령완성 (방어) B = 12-03 긴 문단의 앞선 판본
    ...(i === 4 ? [RB_OLD_56] : []), ...(i === 6 && type === 'def' ? [{ ...sets[1].levels[6], B: RB_OLD_7B }] : [])];
  let n = 0;
  const areas = rb.areas.map((a, i) => {
    if (!a || typeof a !== 'object') return a;
    let x = a;
    if (olds(i).some((o) => lv(x, o))) { x = { ...x, levels: { ...d.areas[i].levels } }; n += 1; }
    if (i === 6 && lv(x, d.areas[6].levels) && sets.some((s) => String(x.desc || '').trim() === s.desc7)) { x = { ...x, desc: d.areas[6].desc }; n += 1; }
    return x;
  });
  if (opt.weights && areas.every((a, i) => a && a.w === RUBRIC_W_OLD[i])) { areas.forEach((a, i) => { areas[i] = { ...a, w: RUBRIC_W[i] }; }); n += 1; }
  return n ? { ...rb, areas } : null;
}
// ── AI 비교 등급 = 규칙 (교관 2026-11-01 「다 고쳐」): AI 는 항목 판정만 (일치 · 부분 · 누락 · 상이), 영역 등급은 판정 × 항목 가중치로 계산
//    — 같은 판정이면 늘 같은 등급. 항목 가중치: 핵심 항목 기본값 (아래) · 교관이 출제 › 채점 기준에서 바꿈 (rubric.itemW { 항목: 0~3 }, 0 = 등급에 안 넣음)
//    판정 낱말 (사용자 2026-12-03 「내가 원하는것도 모범답안과 같은가가 아냐. 타당한가가 맞아」): 「모범답안과 같은가」 를 묻던 일치 · 부분 · 상이 대신
//    평가 기준을 채웠는가 — 충족 (기준을 채움 · 모범답안과 달라도) · 부분 충족 (타당하나 빠진 요소가 있거나 모호함) · 미흡 (문제지 · 자기 앞 단계 · 교리와 어긋남) · 누락 (쓰지 않음).
//    저장된 옛 판정 (grades.ai · item_notes · ai_feedback 의 일치 · 부분 · 상이) 은 DB 를 고치지 않고 읽을 때 verdictNew 한 곳에서 새 낱말로 옮긴다
export const VERDICTS = ['충족', '부분 충족', '미흡', '누락'];
export const VERDICT_OLD = { '일치': '충족', '부분': '부분 충족', '상이': '미흡' };
export const verdictNew = (v) => VERDICT_OLD[v] || (VERDICTS.includes(v) ? v : '');
//    점수 (2026-12-03 검수): 부분 충족 = 0.84 — 지시문 · 루브릭이 「B 수준 = 부분 충족」 이라 하는데 0.5 면 전부 부분 충족인 영역이 50% = F 였다 (옛 「부분 일치」 의 점수를 새 낱말에 그대로 붙인 모순).
//    0.84 = 전부 부분 충족이면 B (CUTS 82 ~ 85). 핵심 항목 (가중치 3) 이 미흡 · 누락이면 그 영역은 C 를 넘지 못한다 (VERDICT_CORE_CAP — 루브릭 C · D 줄 「임무진술이 상급부대 과업과 다르거나 …」 「방책 · 도/서식이 없다」:
//    임무진술을 통째로 틀려도 다른 항목 점수로 B 가 나왔다). 이 두 값은 배포할 때 과제 루브릭에 함께 굳는다 (rubric.pub.score — 아래 freezeRubric · 사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야」).
//    교수님 기준 확인 전의 값이다 (인수인계 문서 「사용자에게 물어야 하는 것」)
export const VERDICT_SCORE = { '충족': 1, '부분 충족': 0.84, '미흡': 0, '누락': 0 };
export const VERDICT_CORE_CAP = 'C';
// 과제 루브릭의 점수 환산: 굳힌 것 (rubric.pub.score) 이 있으면 그것, 없으면 지금 값
// 교관이 채점 기준에 적는 환산 (사용자 2026-12-04 「이것도 채점 기준에 적어야 해? 그럼 적도록 하면 안되나?」): rubric.score = { partial: 부분 충족 점수 (충족 = 100 의 몇 %, 0 ~ 100 정수), coreCap: 핵심 항목 미흡 · 누락 때 영역 상한 ('' = 없음 · B · C · D) }.
//   없으면 위 기본값. 배포할 때 pub.score 로 굳는다 (freezeRubric)
export const SCORE_CAPS = ['', 'B', 'C', 'D'];
export const rubricScore = (rubric) => {
  const s = rubric?.score, p = Number(s?.partial);
  return { partial: s && Number.isInteger(p) && p >= 0 && p <= 100 ? p : Math.round(VERDICT_SCORE['부분 충족'] * 100), coreCap: s && SCORE_CAPS.includes(s.coreCap) ? s.coreCap : VERDICT_CORE_CAP };
};
const scoreOf = (rubric) => { const r = rubricScore(rubric); return { v: { ...VERDICT_SCORE, '부분 충족': r.partial / 100 }, coreCap: r.coreCap }; };
export const verdictScoring = (rubric) => { const s = rubric?.pub?.score; const ok = s && s.v && VERDICTS.every((k) => Number.isFinite(s.v[k])); return ok ? { v: s.v, coreCap: CUTS.some((c) => c[1] === s.coreCap) ? s.coreCap : '' } : scoreOf(rubric); };
// 저장된 영역 판정 수 { 일치: 3, … } → 새 낱말 · 저장된 근거 글 「가중 득점 80% (일치 3 · 부분 1 · 누락 0 · 상이 0)」 → 새 낱말 (화면 · 내보내기가 쓴다)
export const verdictCounts = (c) => { const o = Object.fromEntries(VERDICTS.map((k) => [k, 0])); for (const [k, n] of Object.entries(c || {})) { const v = verdictNew(k); if (v) o[v] += Number(n) || 0; } return o; };
export const verdictReason = (t) => String(t || '').replace(/\(일치 (\d+) · 부분 (\d+) · 누락 (\d+) · 상이 (\d+)\)/, '(충족 $1 · 부분 충족 $2 · 미흡 $4 · 누락 $3)');
// 저장된 AI 결과 (grades.ai) 를 새 낱말로 — 판정 · 영역의 판정 수 · 근거 글. 화면 · 내보내기가 읽을 때 한 번 (DB 는 그대로)
export const aiResultNew = (ai) => (ai && typeof ai === 'object' ? { ...ai,
  items: (ai.items || []).map((x) => ({ ...x, verdict: verdictNew(x.verdict) || x.verdict })),
  areas: Object.fromEntries(Object.entries(ai.areas || {}).map(([k, a]) => [k, a && typeof a === 'object' ? { ...a, ...(a.counts ? { counts: verdictCounts(a.counts) } : {}), ...(a.reason != null ? { reason: verdictReason(a.reason) } : {}) } : a])) } : ai);
// AI 비교 지시문의 판 (server grading/compare.js 가 결과 grades.ai.run.prompt 에 남긴다) — 지시문을 바꾸면 올린다. 교관 채점 화면이 이 값과 다른 결과를 「이전 방식 판정」 으로 알린다
export const AI_PROMPT_VERSION = 'valid/2026-12-03b';
// ── 채점 항목의 종류 (사용자 2026-12-03 「다양한 답안지가 나올 수 있는거 아냐? 이거 객관식이 아니잖아」): 항목마다 무엇에 비추어 판정하는가 — [종류, 기준 한 줄]
//    fact = 상급부대 명령에서 정해진 것 (문제지와 대조 — 다르면 미흡) · judge = 학생이 판단하는 것 (타당하면 모범답안과 달라도 충족) · form = 형식 요소 (빠진 요소) ·
//    mixed = 사실 부분은 문제지와, 판단 부분은 타당성으로 · none = 채점하지 않음 (가중치 0 — 칸 수만 세는 표 · 계산값 · 번호뿐인 항목).
//    키 = answerItems 의 key 에서 방책 · 사건 번호를 뗀 이름 (itemBase) + 도/서식 층 (draw.*). 배포할 때 과제 루브릭에 함께 굳는다 (rubric.pub.kind — 아래 freezeRubric)
export const ITEM_KIND = {
  'rcv.guide': ['judge', '문제지 상황 · 가용 시간에 맞는 계획 방식 · 시간 배분'],
  'rcv.time': ['fact', '명령 수령 시각 · H시가 상급부대 명령의 시각과 같은가'],
  'rcv.wno': ['mixed', '상급부대가 준 임무 (작전 종류 · 시간 · 장소) 를 그대로 반영 · 예하부대 준비 지시가 있는가'],
  'msn.essential': ['mixed', '상급부대 명령의 명시 · 추정 과업에서 나왔고 상급부대 의도를 달성하는 과업인가 · 임무의 핵심 과업이 빠지지 않았는가'],
  'msn.specified': ['fact', '상급부대 명령이 우리 부대에 준 과업을 빠짐없이 옮겼는가 — 문제지의 우리 부대 과업을 하나씩 세어 대조 (빠진 과업 · 문제지에 없는 과업)'],
  'msn.implied': ['judge', '임무 · 상황에서 타당하게 추정한 과업인가'],
  'msn.tmt': ['judge', '전술임무과업 · 목적이 임무와 맞는가'],
  'msn.must': ['fact', '상급부대 명령이 반드시 하라고 정한 것 (시간 제한 · 승인권 · 통제 — 명령의 어느 항에 있든) 에서 나왔는가 — 문제지에 그 근거가 있으면 같은 것으로 본다'],
  'msn.mustNot': ['fact', '상급부대 명령이 금지 · 제한한 것 (명령의 어느 항에 있든) 에서 나왔는가 — 문제지에 그 근거가 있으면 같은 것으로 본다'],
  'msn.facts': ['mixed', '사실은 문제지와 같은가 · 가정은 상황에 비추어 타당한가'],
  'msn.mission': ['mixed', '누가 · 언제 · 어디서 · 무엇을 · 왜 다섯 요소가 있는가 · 부대 · 시간 · 장소 · 과업이 상급부대 명령과 같은가'],
  'msn.problem': ['judge', '임무 달성을 막는 문제를 상황에 맞게 짚었는가'],
  'msn.intent': ['judge', '요소: 목적 · 주요과업 · 최종상태 — 셋이 다 있고 상급부대 지휘관 의도 안에서 임무와 이어지는가'],
  'msn.guide2': ['judge', '임무분석 결과에 맞는 계획지침인가'],
  'msn.ccir': ['judge', '결심에 필요한 정보요구가 상황에 맞는가'],
  'coa.cp': ['mixed', '피아 전력이 문제지 (우리 부대 · 적 상황) 와 같은가 · 비율 계산과 평가가 타당한가'],
  'coa.cells': ['judge', '임무 · 지휘관 의도를 달성하는 틀인가 · 실행 가능한가'],
  'coa.concept': ['judge', '요소: 누가 (어느 부대) · 어디서 · 무엇을 하는지 — 임무 · 지휘관 의도를 달성하는가 · 문제지 상황에서 실행 가능한가 · 다른 방책과 뚜렷이 다른가'],
  'draw.org': ['mixed', '배속 · 파견 부대가 상급부대 명령과 같은가 · 빠진 예하부대가 없는가 · 편성이 작전개념과 맞는가'],
  'draw.friendly': ['judge', '기동 도식이 작전개념과 맞는가 · 작전지역 안인가'],
  'draw.fire': ['judge', '화력 계획이 작전개념 · 적 상황과 맞는가'],
  'draw.intel': ['judge', '정보 수집 계획이 적 상황 · CCIR 과 맞는가'],
  'draw.obstacle': ['judge', '장애물 · 방호 계획이 작전개념과 맞는가'],
  'draw.sustain': ['judge', '지속지원 계획이 작전개념과 맞는가'],
  'draw.c2': ['mixed', '상급부대가 준 통제수단 (전투지경선 · 통제선 · 목표) 을 반영했는가 · 자체 통제수단이 타당한가'],
  'draw.enemy': ['mixed', '적 부대 · 배치가 문제지 적 상황과 같은가 · 가장 유력한 적 방책이 타당한가'],
  'draw.enemyW': ['judge', '가장 위험한 적 방책이 적 상황에 비추어 타당한가'],
  'war.setup': ['form', '분석 방법 · 분석한 적 방책을 골랐는가'],
  'war.rows': ['judge', '아군 행동 – 적 대응 – 아군 역대응이 논리적으로 이어지고 그 방책의 작전개념과 맞는가'],
  'war.revised': ['judge', '워게임에서 드러난 약점을 고쳤는가'],
  'war.sync': ['none', ''], 'war.fire': ['none', ''], 'war.sust': ['none', ''], 'war.etc': ['none', ''],
  'dec.pros': ['judge', '장점 · 단점이 그 방책 · 워게임 결과에서 나온 것인가'],
  'dec.crit': ['judge', '평가요소가 임무 · 계획지침에서 나왔는가 · 값이 채워졌는가'],
  'dec.total': ['none', ''],
  'dec.recommend': ['judge', '건의 방책이 비교 결과와 이어지고 근거가 있는가'],
  'dec.approved': ['none', ''],
  'dec.decision': ['judge', '요소: 승인한 방책 + 결심의 근거 (+ 받아들이는 위험 · 결심 조건) — 4 · 5단계 결과와 이어지는가'],
  'dec.adjust': ['judge', '조정 · 보완 사항이 워게임 · 비교에서 나온 약점을 고치는가 — 고칠 것이 없으면 「없음」 과 그 까닭을 쓴 것도 충족 (빈 칸은 누락)'],
  'ord.head': ['form', '표제 요소 (비밀등급 · 구두 명령 변경 · 부대 · 지휘소 위치 · 일시 · 관련근거 · 참조 지도) 가 빠지지 않았는가'],
  'ord.situation': ['fact', '적 상황 · 상급부대 임무와 의도 · 배속/파견 부대가 상급부대 명령과 같은가'],
  'ord.mission': ['mixed', '요소: 누가 · 언제 · 어디서 · 무엇을 · 왜 — 2단계 임무진술과 같은가 · 부대 · 시간 · 장소 · 과업이 상급부대 명령과 맞는가'],
  'ord.intent': ['judge', '요소: 작전의 목적 (왜 · 상급부대 의도와의 관계) — 승인한 방책 · 상급부대 의도와 맞는가'],
  'ord.keytasks': ['judge', '요소: 임무 달성에 꼭 해야 할 과업들 (적 위협마다 어떻게 처리하는지) — 상급부대 의도 · 승인한 방책과 맞는가'],
  'ord.endstate': ['judge', '요소: 적의 상태 + 아군의 상태 (+ 지형) — 둘 다 있고 상급부대 의도와 맞는가'],
  'ord.concept': ['judge', '승인한 방책의 작전개념을 구체화했는가 · 지역별 (또는 주공 · 조공 · 예비별) · 기능별 계획이 있는가'],
  'ord.subTasks': ['judge', '모든 예하 · 배속 부대에 과업이 있고 작전개념과 맞는가'],
  'ord.coord': ['mixed', '상급부대가 준 통제수단 · 시간과 같은가 · CCIR · 교전규칙 등 협조 사항이 있는가'],
  'ord.sustain': ['mixed', '지속지원 요소가 빠지지 않았는가 · 작전개념에 맞는가'],
  'ord.c2': ['mixed', '지휘소 위치 · 연락수단 · 통신 대책 요소가 빠지지 않았는가'],
  'ord.annex': ['none', '']
};
export const KIND_NAME = { fact: '사실', judge: '판단', form: '형식', mixed: '사실+판단', none: '' };
// [종류, 기준] — 배포된 과제는 그때 굳힌 것 (rubric.pub.kind), 없으면 지금 표 · 표에 없는 항목은 판단
export const itemKind = (rubric, key) => { const b = String(key || '').replace(/(\.\d+)+$/, ''); const k = rubric?.pub?.kind?.[b] || ITEM_KIND[b]; return Array.isArray(k) && k[0] in KIND_NAME ? k : ['judge', '']; };
// 치명적 오류마다 관련 채점 항목 (answerItems 의 key 앞부분) — 답안 평가에서 「어디인지」 보여 주고, 예시 데이터가 오류에 맞게 답안을 바꿀 때 쓴다 (사용자 2026-11-16 「치명적 오류 의도 실시 불일치는 보이는데 대체 어딘지를 모르겠네」)
export const FATAL_ITEMS = {
  '의도–실시 불일치': ['msn.intent', 'ord.intent', 'ord.endstate'],
  '필수과업 누락': ['msn.essential', 'msn.specified', 'ord.keytasks'],
  '통제수단 미설정': ['ord.coord', 'war.sync'],
  '도/서식 간 모순': ['coa.concept', 'ord.concept', 'ord.annex'],
  '경계–주전투 연계 부재': ['coa.concept', 'coa.cells', 'ord.concept'],
  '철수 기준 미설정': ['ord.coord', 'war.rows'],
  '역습 조건 미설정': ['dec.decision', 'dec.adjust', 'war.rows']
};
// 학습자료 등록본의 서명 (등록 뒤 바뀐 내용 확인) — 교관 학습자료 화면과 예시 데이터가 같은 값을 내야 한다
export const hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
export const fatalItemsOf = (tag, items = []) => (items || []).filter((x) => (FATAL_ITEMS[tag] || []).some((k) => String(x.key || '').startsWith(k)));

// ── 학습자료 (교관 학습자료 화면 · 학생 학습자료): 분류 둘 · 학습 포인트 여섯 (원본 InstLearn · DefInstLearn)
//    분류: 치명적 오류 태그 또는 B- 미만 → 전형적 오류 · 그 밖 → 우수 사례
export function learnKind(score, tags) {
  const gi = CUTS.findIndex(([c]) => score >= c);
  return (tags || []).length || gi > PASS_INDEX ? 'bad' : 'good';
}
export const LEARN_POINTS = {
  atk: ['임무분석', '방책 차별성', '전술임무과업', '용어 · 부호', '통제수단', '도/서식 정합'],
  def: ['임무분석', '종심 · 지형 활용', '전술임무과업', '용어 · 부호', '철수 · 역습 통제', '도/서식 정합']
};
// 채점 항목 → 학습 포인트 자리 (위 배열 번호 · 공격 · 방어 같은 자리)
//   도/서식 판정 (draw.*) · 전술임무과업 (msn.tmt) 도 — 전에는 그림 판정에서 「도/서식 정합」 · 「통제수단」 이 나오지 않았다 (AI 점검 2026-11-18). 앞에서부터 처음 맞는 것
const LP_KEYS = [['msn.tmt', 2], ['draw.c2', 4], ['draw.', 5], ['msn.', 0], ['ord.mission', 0], ['ord.intent', 0], ['ord.endstate', 0], ['coa.cells', 1], ['coa.concept', 1], ['dec.pros', 1], ['dec.crit', 1], ['dec.total', 1],
  ['ord.keytasks', 2], ['ord.subTasks', 2], ['ord.coord', 4], ['war.sync', 4], ['war.rows', 4], ['dec.decision', 4], ['ord.annex', 5], ['ord.concept', 5], ['war.revised', 5], ['dec.adjust', 5]];
const LP_TAG = { '의도–실시 불일치': 0, '필수과업 누락': 0, '통제수단 미설정': 4, '도/서식 간 모순': 5, '경계–주전투 연계 부재': 1, '철수 기준 미설정': 4, '역습 조건 미설정': 4 };
// 공통 지표 (COMMON 번호 → 학습 포인트 자리): 용어 · 부호 → 용어 · 부호 · 단계 간 연계 → 도/서식 정합 · 차별성 → 방책 차별성 (공격만)
const LP_COMMON = { atk: [[0, 3], [1, 5], [4, 1]], def: [[0, 3], [1, 5]] };
// 학습 포인트 (학습자료 후보가 달고 오는 값): 채점 결과에서 — 우수 사례는 잘한 주제 (AI 항목이 거의 일치 · 공통 지표 양호) 둘까지,
//   전형적 오류는 틀린 주제 (치명적 오류 태그 · AI 항목 부분 · 누락이 많은 주제 · 공통 지표 보완) 셋까지 (사용자 2026-11-16 「어디서 걸러졌으니 학습포인트를 달고 오는 거잖아」)
// 학습 포인트의 주제별 잘함 · 못함 비율은 전과 같은 셈 (부분 충족 = 절반) — 영역 등급 환산 (VERDICT_SCORE) 과 따로다
const LP_SCORE = { '충족': 1, '부분 충족': 0.5, '미흡': 0, '누락': 0 };
export function learnPoints(type, { items, common, tags } = {}, bad = false) {
  const t = type === 'def' ? 'def' : 'atk', P = LEARN_POINTS[t];
  const st = P.map(() => ({ n: 0, ok: 0 }));
  for (const x of items || []) {
    const v = x && verdictNew(x.verdict); // 옛 낱말 (일치 · 부분 · 상이) 로 저장된 판정도 같이 센다
    if (!v) continue;
    const m = LP_KEYS.find(([k]) => String(x.key || '').startsWith(k));
    if (m) { st[m[1]].n += 1; st[m[1]].ok += LP_SCORE[v]; }
  }
  const out = [];
  if (bad) for (const g of tags || []) if (g in LP_TAG) out.push(LP_TAG[g]);
  const rate = st.map((x, i) => ({ i, r: x.n >= 2 ? x.ok / x.n : null })).filter((x) => x.r !== null).sort((a, b) => (bad ? a.r - b.r : b.r - a.r) || a.i - b.i);
  for (const x of rate) if (bad ? x.r < 0.75 : x.r >= 0.9) out.push(x.i);
  for (const [ci, pi] of LP_COMMON[t]) if (Number((common || {})[ci]) === (bad ? 2 : 1)) out.push(pi);
  return [...new Set(out)].slice(0, bad ? 3 : 2).map((i) => P[i]);
}
// 방책마다 · 사건마다 같은 항목 (coa.concept.1 · war.rows.2.0) 은 한 이름 (coa.concept · war.rows)
export const itemBase = (key) => String(key || '').replace(/(\.\d+)+$/, '');
// 모범답안에 쓰지 않아도 되는 산출물 (채점에 안 씀 — 사용자 2026-11-12 「모범답안은 모두 기입 필요하냐」): 1단계 체크 셋 · 4단계 결과물 표 셋
export const KEY_SKIP = new Set(['통합전투력운용도표', '통합화력운용도표', '통합지속지원도표']);
// 가중치 0 = 등급에 안 넣고 AI 비교도 하지 않는다: 체크 여부뿐 · 칸 수만 세는 표 · 계산값 · 번호뿐인 항목
export const ITEM_WEIGHT_ZERO = ['war.sync', 'war.fire', 'war.sust', 'war.etc', 'dec.total', 'dec.approved', 'ord.annex'];
export const ITEM_WEIGHT_DEFAULT = {
  ...Object.fromEntries(ITEM_WEIGHT_ZERO.map((k) => [k, 0])),
  'rcv.guide': 2, 'rcv.time': 2, 'rcv.wno': 2,
  'msn.essential': 3, 'msn.specified': 2, 'msn.mission': 3, 'msn.intent': 2, 'msn.must': 2, 'msn.mustNot': 2,
  'coa.concept': 3, 'coa.cells': 2, 'draw.friendly': 2, 'draw.fire': 2,
  'war.rows': 2, 'war.revised': 2, // war.sync 는 0 (칸 수만 세는 표 — 위 ZERO 를 2 로 덮어써 AI 가 칸 수만 견준 판정이 4단계 등급에 들어갔다, AI 점검 2026-11-18)
  'dec.crit': 2, 'dec.recommend': 2, 'dec.decision': 2,
  'ord.mission': 3, 'ord.concept': 3, 'ord.intent': 2, 'ord.keytasks': 2, 'ord.subTasks': 2
};
//   배포된 과제는 배포할 때 굳힌 가중치 (rubric.pub.itemW — 아래 freezeRubric) 가 먼저 — 나중에 위 기본값을 바꿔도 그 과제의 AI 등급 계산은 그대로 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야」)
export const itemWeight = (rubric, key) => { const b = itemBase(key); const p = rubric?.pub?.itemW?.[b]; if (Number.isInteger(p) && p >= 0 && p <= 3) return p; const v = rubric?.itemW?.[b]; return Number.isInteger(v) && v >= 0 && v <= 3 ? v : ITEM_WEIGHT_DEFAULT[b] ?? 1; };
// ── 배포 시점의 채점 기준 굳히기 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」): 과제를 배포하는 순간 (server tasks/author.js publish) 과제 루브릭에
//    pub = { at, itemW (모든 항목의 가중치 — 기본값을 풀어 쓴 것), kind (항목 종류 · 기준 표), eval (7단계 AI 가 기준으로 받는 명령 평가표 본문 줄), score (판정 → 점수 환산 · 핵심 항목 상한) } 을 붙인다.
//    영역 · 가중치 · 설명 · 수준 문장 · 치명적 오류는 원래 과제마다 따로 가진 사본이고, 코드에 있던 기준 (위 표들) 까지 함께 굳혀 나중에 코드 기본값 · 템플릿을 바꿔도 이 과제의 채점은 그대로다.
//    pub 이 있는 루브릭은 고칠 수 없다 (서버 PUT /tasks/:id/rubric · 켤 때 옮기기가 건너뜀). 배포를 되돌리면 (unpublish) pub 을 떼어 다시 고칠 수 있다
export const orderEvalRows = (type) => orderEvalGraded(type).rows.map((r) => ({ id: r.id, group: r.group, item: r.item, text: r.text, pts: r.pts, deduct: r.deduct || '' }));
export const unfreezeRubric = (rb) => { const { pub: _pub, ...rest } = rb || {}; return rest; };
export function freezeRubric(rb, type, at) {
  const rest = unfreezeRubric(rb);
  const bases = [...new Set([...Object.keys(ITEM_KIND), ...Object.keys(ITEM_WEIGHT_DEFAULT), ...Object.keys(rest.itemW || {})])];
  return { ...rest, pub: { at, itemW: Object.fromEntries(bases.map((b) => [b, itemWeight(rest, b)])), kind: Object.fromEntries(Object.entries(ITEM_KIND).map(([k, v]) => [k, [...v]])), eval: orderEvalRows(type), score: scoreOf(rest) } };
}
// 7단계 AI 비교가 기준으로 받는 평가표 줄: 굳힌 것이 있으면 그것, 없으면 (출제 중 · 굳히기 전) 지금 평가표
export const rubricEval = (rb, type) => (Array.isArray(rb?.pub?.eval) ? rb.pub.eval : orderEvalRows(type));
// 출제 › 채점 기준의 항목 가중치 목록: [{ tab, base, label }] (방책 · 사건 번호를 뗀 이름)
export function weightItems(def = false) {
  const seen = new Set(), out = [];
  const steps = { coa: { cp: [{ own: 'x' }] }, war: { rows: { 1: [{ own: 'x' }] }, revised: { 1: 'x' } }, ord: { head: 'x' } };
  for (const x of [...answerItems(steps, ['1'], def), ...STUDENT_LAYERS.map((l) => ({ tab: 2, key: `draw.${l.key}`, label: `도/서식 · ${LAYERS.find((y) => y.key === l.key)?.name || l.key}` }))]) {
    const base = itemBase(x.key);
    if (seen.has(base) || base === 'war.etc') continue;
    seen.add(base);
    out.push({ tab: x.tab, base, label: x.label.replace(/\s*\(방책 1\)/, '').replace(/\s*#1$/, '').replace(/^(상대적 전투력 비교 결과) 1$/, '$1') });
  }
  return out.sort((a, b) => a.tab - b.tab);
}
// [{tab, key, verdict}] (한 영역) → { pct, gradeIndex, counts, capped } — 가중치 0 인 항목은 빼고, 남은 것이 없으면 null
//   capped = 미흡 · 누락인 핵심 항목 (가중치 3) 의 key 들 — 하나라도 있으면 등급은 상한 (verdictScoring coreCap · 기본 C) 을 넘지 못한다. pct 는 가중 득점 그대로
export function verdictGrade(items, rubric) {
  let sum = 0, got = 0;
  const counts = Object.fromEntries(VERDICTS.map((k) => [k, 0]));
  const sc = verdictScoring(rubric), capped = [];
  for (const x of items) {
    const v = verdictNew(x.verdict); // 옛 낱말로 저장된 판정도 같은 점수로
    if (!v) continue;
    counts[v] += 1;
    const w = itemWeight(rubric, x.key);
    sum += w; got += w * sc.v[v];
    if (w >= 3 && (v === '미흡' || v === '누락')) capped.push(x.key);
  }
  if (!sum) return null;
  const pct = Math.round((got / sum) * 100);
  const name = CUTS.find((c) => pct >= c[0])[1];
  let gi = GRADES.findIndex((g) => g[0] === name);
  const capI = capped.length && sc.coreCap ? GRADES.findIndex((g) => g[0] === sc.coreCap) : -1;
  const hit = capI >= 0 && gi < capI;
  if (hit) gi = capI;
  return { pct, gradeIndex: gi, counts, capped: hit ? capped : [] };
}

// ── 루브릭 매트릭스 (교관 2026-11-01 「루브릭은 매트릭스처럼」): 줄 = 평가 영역 (가중치 · 설명), 칸 = 등급 수준 — 영역마다 수준 설명
//    areas[i].levels = { A, B, C, D } (교관이 씀) · 채점 화면은 그 영역 줄을 답안 위에 · AI 비교는 판정 근거로 받는다
export const LEVELS = [['A', 'A+ · A', '우수'], ['B', 'B+ · B · B-', '보통'], ['C', 'C', '미흡'], ['D', 'D · F', '미달']]; // 합격 · 불합격 말 없음 (사용자 2026-11-18 「그냥 점수지」)
// 개조식 (여러 줄) 수준 문장은 등급 줄 아래에 들여 쓴다 — 한 줄짜리는 전과 같다 (AI 비교 프롬프트 — server grading/compare.js)
export const levelsText = (a) => LEVELS.filter(([k]) => String(a?.levels?.[k] || '').trim()).map(([k, g]) => { const t = String(a.levels[k]).trim(); return t.includes('\n') ? `${k} (${g}):\n${t.split(/\r?\n/).map((x) => '  ' + x.trim()).filter((x) => x.trim()).join('\n')}` : `${k} (${g}): ${t}`; }).join('\n');
// 루브릭 본문 검사 · 정리 (과제 루브릭 · 루브릭 관리 템플릿 같은 규칙) → { rubric } 또는 { error }
export function cleanRubric(b = {}) {
  const areas = Array.isArray(b.areas) ? b.areas : [];
  if (areas.length !== 7 || areas.some((a) => !a || !String(a.name || '').trim() || !(Number.isInteger(a.w) && a.w >= 0))) return { error: '평가 영역 7개와 가중치를 입력하세요' };
  if (areas.reduce((x, a) => x + a.w, 0) !== 100) return { error: '가중치 합계는 100이어야 합니다' };
  const fatal = [...new Set((Array.isArray(b.fatal) ? b.fatal : []).map((x) => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  // AI 비교 항목 가중치 { 항목 (itemBase): 0~3 } — 기본값과 다른 것만
  const itemW = Object.fromEntries(Object.entries(b.itemW && typeof b.itemW === 'object' ? b.itemW : {}).filter(([k, v]) => /^[a-z]+\.[A-Za-z]+$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 3 && v !== (ITEM_WEIGHT_DEFAULT[k] ?? 1)).slice(0, 80));
  const lv = (a) => { const o = {}; for (const [k] of LEVELS) { const t = String(a?.levels?.[k] || '').trim().slice(0, 400); if (t) o[k] = t; } return Object.keys(o).length ? { levels: o } : {}; };
  return { rubric: {
    areas: areas.map((a) => ({ name: String(a.name).trim().slice(0, 30), w: a.w, desc: String(a.desc || '').trim().slice(0, 300), ...lv(a) })), fatal,
    ...(Object.keys(itemW).length ? { itemW } : {}),
    ...(b.score && typeof b.score === 'object' ? { score: rubricScore(b) } : {}),
    ...(b.from && typeof b.from === 'object' && Number.isInteger(b.from.id) ? { from: { id: b.from.id, name: String(b.from.name || '').slice(0, 60), edited: !!b.from.edited } } : {})
  } };
}

// {total, done, gradeIndex, grade, capped, pass} from area grade indexes {areaIdx: gradeIdx} and fatal tags
export function computeGrade(scores = {}, tags = [], areas = RUBRIC_DEFAULT.atk.areas) {
  let total = 0, done = 0;
  areas.forEach((a, i) => { const g = scores[i]; if (g !== undefined && g !== null && GRADES[g]) { total += a.w * GRADES[g][1] / 100; done += 1; } });
  total = Math.round(total);
  let gi = CUTS.findIndex((x) => total >= x[0]);
  let capped = false;
  if (done > 0 && tags.length > 0 && gi < PASS_INDEX) { gi = PASS_INDEX; capped = true; }
  return { total, done, gradeIndex: done ? gi : -1, grade: done ? CUTS[gi][1] : null, capped, pass: done > 0 && gi <= PASS_INDEX };
}

// 1차 · 2차 채점 비교 (사용자 2026-11-15 「2차 채점은 일치도 확인용 · 학생 점수는 1차」): 둘 다 채점을 마친 답안에서
//   영역 등급이 같은 수 (same / compared) · 총점 차이 (gap) · 합격 여부가 갈리는가 (passDiff) · 협의 필요 (review = 총점 SECOND_GAP 점 이상 차이 또는 합격이 갈림).
//   점수를 바꾸지는 않는다 — 학생 결과 · 통계는 1차 점수. a · b = { scores, tags }
export const SECOND_GAP = 10;
export function secondCompare(a, b, areas) {
  const r1 = computeGrade(a.scores || {}, a.tags || [], areas), r2 = computeGrade(b.scores || {}, b.tags || [], areas);
  let compared = 0, same = 0;
  areas.forEach((_, i) => { const x = a.scores?.[i], y = b.scores?.[i]; if (x == null || y == null) return; compared += 1; if (Number(x) === Number(y)) same += 1; });
  const gap = Math.abs(r1.total - r2.total), passDiff = r1.pass !== r2.pass;
  return { first: r1, second: r2, compared, same, gap, passDiff, review: gap >= SECOND_GAP || passDiff };
}

// 방책 추가 · 삭제가 답안 steps 에 하는 일 — 서버 (server/src/answers/routes.js) 와 인터넷 없는 단말 (data/answer.js) 이 같은 규칙을 쓴다. steps 를 직접 고친다.
const COA_KEYED = { coa: ['fw', 'cells', 'concept'], war: ['rows', 'fire', 'sust', 'etc', 'revised'], dec: ['pros'] };
export const coaList = (steps) => { const c = steps?.coa?.coas; return Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; };
export function coaAddSteps(steps, n) {
  const c = steps.coa || {}, coas = coaList(steps);
  const drop = (o) => { if (o && typeof o === 'object' && !Array.isArray(o)) delete o[n]; };
  for (const [step, keys] of Object.entries(COA_KEYED)) { if (!steps[step]) continue; for (const key of keys) drop(steps[step][key]); }
  const w = steps.war || null;
  if (w && w.sync && typeof w.sync === 'object' && !Object.values(w.sync).some((v) => typeof v === 'string')) drop(w.sync);
  const d = steps.dec || null;
  if (d && Array.isArray(d.crit)) d.crit.forEach((r) => drop(r && r.vals));
  steps.coa = { ...c, coas: [...coas, n].sort((a, b) => Number(a) - Number(b)) };
  return steps;
}
export const coaRenumber = (n) => (k) => (/^[1-9]$/.test(String(k)) && Number(k) > Number(n) ? String(Number(k) - 1) : String(k));
export function coaDeleteSteps(steps, n) {
  const c = steps.coa || {}, coas = coaList(steps), ren = coaRenumber(n);
  const mapObj = (o) => { if (!o || typeof o !== 'object' || Array.isArray(o)) return o; const out = {}; for (const [k, v] of Object.entries(o)) { if (k === n) continue; out[ren(k)] = v; } return out; };
  const w = steps.war || null;
  if (w && w.sync && typeof w.sync === 'object' && Object.values(w.sync).some((v) => typeof v === 'string')) { if (n === '1') w.sync = {}; } // 옛 평평한 통합전투력운용 = 방책 1 것
  else if (w && w.sync) w.sync = mapObj(w.sync);
  for (const [step, keys] of Object.entries(COA_KEYED)) { if (!steps[step]) continue; for (const key of keys) if (steps[step][key] && typeof steps[step][key] === 'object') steps[step][key] = mapObj(steps[step][key]); }
  steps.coa = { ...c, coas: coas.filter((k) => k !== n).map(ren) };
  if (w) { if (String(w.coa) === n) delete w.coa; else if (w.coa) w.coa = ren(w.coa); }
  const d = steps.dec || null;
  if (d) { if (String(d.approved) === n) delete d.approved; else if (d.approved) d.approved = ren(d.approved); if (Array.isArray(d.crit)) d.crit = d.crit.map((r) => (r && r.vals && typeof r.vals === 'object' ? { ...r, vals: mapObj(r.vals) } : r)); }
  return steps;
}

// 배포 설정 (과제 출제 › 배포): 옵션 넷 · 2차 채점 표본 — 출제 화면 · 서버가 같은 기본값 (사용자 2026-11-13 「살려」 — 저장만 되고 아무 데도 쓰이지 않았다)
//   0 블라인드 채점 (채점 화면에 이름 대신 답안 코드 · 서버도 이름을 보내지 않음) · 1 학생 사전 열람 (공개 예정 과제의 문제지 보기 · 작성은 공개 뒤)
//   2 학습자료 후보 자동 추천 (채점 마친 답안 상위 10%) · 3 작성 과정 기록 (단계별 소요시간 · 수정 이력 · 평가 화면 재생)
export const PUB_OPTS_DEFAULT = { 0: true, 1: false, 2: true, 3: true };
export const PUB_SAMPLE_DEFAULT = 3;
export const pubOpt = (config, i) => { const v = config?.opts?.[i]; return v === undefined || v === null ? PUB_OPTS_DEFAULT[i] : !!v; };
export const pubSample = (config) => { const n = Number(config?.sample); return Number.isInteger(n) && n >= 0 ? Math.min(10, n) : PUB_SAMPLE_DEFAULT; };
// 상위 10% (적어도 1건): 채점 마친 답안 [{ id, score }] → 후보 id 집합
export const topTenth = (rows) => { const done = rows.filter((r) => Number.isFinite(r.score)).sort((a, b) => b.score - a.score); return new Set(done.slice(0, done.length ? Math.max(1, Math.ceil(done.length / 10)) : 0).map((r) => r.id)); };
