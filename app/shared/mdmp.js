// MDMP rules shared by the server and the web app (one source for progress, grading and labels).
// Step data (submission.steps) — keys per step, written by the step screens (the 교관 답안지 · is_key 제출도 같은 모양):
//   rcv  1 계획·명령수령  { acts:{0..4: bool} (주요 활동 체크 — 0 현상황 고지 · 1 현행작전평가 · 2 최초 상황평가), guide, tRecv, tH, tIssue,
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
      { name: '준비명령', done: all(r.wnoMission, r.wnoOrder) },
      // 현행작전평가 · 최초 상황평가: 1단계 참모 활동 — 학생이 아군 현황 (문제지) 과 명령서를 보고 쓴다 (교관 2026-10-29 「1단계에서 입력했어야 · 5개잖아」).
      // 화면에서는 맨 앞 카드 둘이지만 여기서는 뒤 — 과제 설정 (config.outputs 의 '0-i' 키) 이 어긋나지 않게
      // 체크 목록 (rcv.acts — 2026-10-30 시안 캡처대로: 카드 없이 체크만)
      { name: '현행작전평가', done: r.acts && r.acts[1] != null ? !!r.acts[1] : filled(r.assess) },
      { name: '최초 상황평가', done: r.acts && r.acts[2] != null ? !!r.acts[2] : filled(r.initial) },
      // 참모 · 주요직위자 현상황 고지: 체크가 아니라 내용 (대상 · 요지) — 교관 2026-10-29 「체크박스가 전부야?」
      { name: '참모 · 주요직위자 현상황 고지', done: r.acts && r.acts[0] != null ? !!r.acts[0] : all(r.briefTo, r.briefNote) }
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
  // 1단계 — 체크 목록 다섯 (rcv.acts · 옛 답안의 글 칸이 있으면 그 글) · 지침 · 시간사용계획 · 준비명령
  // 3 · 4 는 손으로 정한 값이 없으면 지침 · 준비명령이 채워졌는지 (1단계 화면과 같은 규칙)
  const auto = [false, false, false, !!s_(r.guide), !!(s_(r.wnoMission) && s_(r.wnoOrder))];
  // 3 · 4 (지휘관 최초계획 · 준비명령) 는 글이 있으면 실시 — 진행률 (지침 · 준비명령 글) 과 같게. 체크를 꺼도 진행률은 완료인데 채점 줄만 빈칸이었다 (QA 2026-11-18)
  const act = (i) => (i >= 3 ? auto[i] || !!r.acts?.[i] : r.acts && r.acts[i] != null ? r.acts[i] : auto[i]) ? '실시' : '';
  // 현상황 고지 = 학생 화면처럼 체크 하나 (옛 시각 · 대상 · 요지 칸 글은 쓰지 않는다 — 사용자 2026-11-16 「체크박스 아녔어?」)
  out.push(it(0, 'rcv.brief', '참모·주요직위자 현상황 고지', act(0)));
  out.push(it(0, 'rcv.assess', '현행작전평가', r.assess || act(1)));
  out.push(it(0, 'rcv.initial', '최초 상황평가', r.initial || act(2)));
  out.push(it(0, 'rcv.plan', '지휘관 최초계획 작성', act(3)));
  out.push(it(0, 'rcv.wnoAct', '최초 준비명령 작성·하달', act(4)));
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
  // 표제 (발령 부대 · 명령 번호 · 발령 위치 · 일시 · 작전명 · 비밀 등급 · 참조 지도) — 7단계 문서의 header 에서 (OrderEditor fieldsOfDoc). 문서에만 남고 채점에 안 갔다 (QA 2026-11-18)
  if (s_(o.head)) out.push(it(6, 'ord.head', '표제', o.head));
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
    A: '명시 · 추정 · 필수과업을 구분해 도출하고, 필수과업으로 임무진술 (누가 · 무엇을 · 언제 · 어디서 · 왜) 을 완성했다. 준수 · 금지사항, 최초 지휘관 의도 (목적 · 핵심과업 · 최종상태), CCIR · EEFI 가 상급부대 의도와 이어진다',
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
const LV_PLAN_DEF = { ...LV_COMMON.plan, A: '계획지침 · 시간사용계획 · 준비명령을 모두 작성했고, 방어 준비 완료 시간을 기준으로 1/3 · 2/3 원칙에 맞게 시간을 나눴으며, 준비명령에 진지 점령 · 장애물 등 예하부대가 바로 준비할 과업이 들어 있다', C: '산출물 하나가 빠졌거나 시간사용계획이 방어 준비 완료 시간과 맞지 않는다' };
const levelsOf = (type) => [type === 'def' ? LV_PLAN_DEF : LV_COMMON.plan, LV_COMMON.mission, LV_COA[type], LV_COMMON.analysis, LV_COMMON.compare, LV_COMMON.approve, LV_COMMON.order];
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
      { name: '1 계획·명령수령', w: 10, desc: '지휘관 최초 계획지침 · 시간사용계획 · 준비명령 수령' },
      { name: '2 임무분석', w: 30, desc: '필수 산출물 6종 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI' },
      { name: '3 방책수립', w: 20, desc: '상대적 전투력 · 작전의 틀 · 작전개념 · 도/서식 7종' },
      { name: '4 방책분석', w: 20, desc: '아 행동–적 대응–아 역대응 · 통합전투력운용도표 · 보완된 방책' },
      { name: '5 방책비교', w: 5, desc: '장·단점 · 평가요소/가중치 · 총계/우선순위 · 건의 방책' },
      { name: '6 방책승인', w: 5, desc: '승인 방책 · 지휘관 결심 · 조정·보완 사항' },
      { name: '7 명령완성', w: 10, desc: '5개항 · 주요과업 · 작전개념 · 부록 7종' }
    ],
    fatal: ['의도–실시 불일치', '필수과업 누락', '통제수단 미설정', '도/서식 간 모순']
  },
  def: {
    areas: [
      { name: '1 계획·명령수령', w: 10, desc: '지휘관 최초 계획지침 · 시간사용계획(방어 준비 완료 기준) · 준비명령 수령' },
      { name: '2 임무분석', w: 30, desc: '필수 산출물 6종 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI' },
      { name: '3 방책수립', w: 20, desc: '상대적 전투력 · 작전의 틀(경계 · 주방어 · 예비/역습) · 작전개념 · 도/서식 7종' },
      { name: '4 방책분석', w: 20, desc: '아 행동–적 대응–아 역대응 · 통합전투력운용도표 · 보완된 방책' },
      { name: '5 방책비교', w: 5, desc: '장·단점 · 평가요소/가중치 · 총계/우선순위 · 건의 방책' },
      { name: '6 방책승인', w: 5, desc: '승인 방책 · 지휘관 결심 · 조정·보완 사항' },
      { name: '7 명령완성', w: 10, desc: '5개항 · 주요과업 · 작전개념 · 부록 7종' }
    ],
    fatal: ['경계–주전투 연계 부재', '철수 기준 미설정', '역습 조건 미설정', '도/서식 간 모순']
  }
};
for (const type of ['atk', 'def']) RUBRIC_DEFAULT[type].areas.forEach((a, i) => { a.levels = { ...levelsOf(type)[i] }; });
// ── AI 비교 등급 = 규칙 (교관 2026-11-01 「다 고쳐」): AI 는 항목 판정만 (일치 · 부분 · 누락 · 상이), 영역 등급은 판정 × 항목 가중치로 계산
//    — 같은 판정이면 늘 같은 등급. 항목 가중치: 핵심 항목 기본값 (아래) · 교관이 출제 › 채점 기준에서 바꿈 (rubric.itemW { 항목: 0~3 }, 0 = 등급에 안 넣음)
export const VERDICT_SCORE = { '일치': 1, '부분': 0.5, '누락': 0, '상이': 0 };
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
export function learnPoints(type, { items, common, tags } = {}, bad = false) {
  const t = type === 'def' ? 'def' : 'atk', P = LEARN_POINTS[t];
  const st = P.map(() => ({ n: 0, ok: 0 }));
  for (const x of items || []) {
    if (!x || !(x.verdict in VERDICT_SCORE)) continue;
    const m = LP_KEYS.find(([k]) => String(x.key || '').startsWith(k));
    if (m) { st[m[1]].n += 1; st[m[1]].ok += VERDICT_SCORE[x.verdict]; }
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
export const KEY_SKIP = new Set(['현행작전평가', '최초 상황평가', '참모 · 주요직위자 현상황 고지', '통합전투력운용도표', '통합화력운용도표', '통합지속지원도표']);
// 가중치 0 = 등급에 안 넣고 AI 비교도 하지 않는다: 체크 여부뿐 · 칸 수만 세는 표 · 계산값 · 번호뿐인 항목
export const ITEM_WEIGHT_ZERO = ['rcv.brief', 'rcv.assess', 'rcv.initial', 'rcv.plan', 'rcv.wnoAct', 'war.sync', 'war.fire', 'war.sust', 'war.etc', 'dec.total', 'dec.approved', 'ord.annex'];
export const ITEM_WEIGHT_DEFAULT = {
  ...Object.fromEntries(ITEM_WEIGHT_ZERO.map((k) => [k, 0])),
  'rcv.guide': 2, 'rcv.time': 2, 'rcv.wno': 2,
  'msn.essential': 3, 'msn.specified': 2, 'msn.mission': 3, 'msn.intent': 2, 'msn.must': 2, 'msn.mustNot': 2,
  'coa.concept': 3, 'coa.cells': 2, 'draw.friendly': 2, 'draw.fire': 2,
  'war.rows': 2, 'war.revised': 2, // war.sync 는 0 (칸 수만 세는 표 — 위 ZERO 를 2 로 덮어써 AI 가 칸 수만 견준 판정이 4단계 등급에 들어갔다, AI 점검 2026-11-18)
  'dec.crit': 2, 'dec.recommend': 2, 'dec.decision': 2,
  'ord.mission': 3, 'ord.concept': 3, 'ord.intent': 2, 'ord.keytasks': 2, 'ord.subTasks': 2
};
export const itemWeight = (rubric, key) => { const b = itemBase(key); const v = rubric?.itemW?.[b]; return Number.isInteger(v) && v >= 0 && v <= 3 ? v : ITEM_WEIGHT_DEFAULT[b] ?? 1; };
// 출제 › 채점 기준의 항목 가중치 목록: [{ tab, base, label }] (방책 · 사건 번호를 뗀 이름)
export function weightItems(def = false) {
  const seen = new Set(), out = [];
  const steps = { coa: { cp: [{ own: 'x' }] }, war: { rows: { 1: [{ own: 'x' }] }, revised: { 1: 'x' } } };
  for (const x of [...answerItems(steps, ['1'], def), ...STUDENT_LAYERS.map((l) => ({ tab: 2, key: `draw.${l.key}`, label: `도/서식 · ${LAYERS.find((y) => y.key === l.key)?.name || l.key}` }))]) {
    const base = itemBase(x.key);
    if (seen.has(base) || base === 'war.etc') continue;
    seen.add(base);
    out.push({ tab: x.tab, base, label: x.label.replace(/\s*\(방책 1\)/, '').replace(/\s*#1$/, '').replace(/^(상대적 전투력 비교 결과) 1$/, '$1') });
  }
  return out.sort((a, b) => a.tab - b.tab);
}
// [{tab, key, verdict}] (한 영역) → { pct, gradeIndex, counts } — 가중치 0 인 항목은 빼고, 남은 것이 없으면 null
export function verdictGrade(items, rubric) {
  let sum = 0, got = 0;
  const counts = { '일치': 0, '부분': 0, '누락': 0, '상이': 0 };
  for (const x of items) {
    if (!(x.verdict in VERDICT_SCORE)) continue;
    counts[x.verdict] += 1;
    const w = itemWeight(rubric, x.key);
    sum += w; got += w * VERDICT_SCORE[x.verdict];
  }
  if (!sum) return null;
  const pct = Math.round((got / sum) * 100);
  const name = CUTS.find((c) => pct >= c[0])[1];
  return { pct, gradeIndex: GRADES.findIndex((g) => g[0] === name), counts };
}

// ── 루브릭 매트릭스 (교관 2026-11-01 「루브릭은 매트릭스처럼」): 줄 = 평가 영역 (가중치 · 설명), 칸 = 등급 수준 — 영역마다 수준 설명
//    areas[i].levels = { A, B, C, D } (교관이 씀) · 채점 화면은 그 영역 줄을 답안 위에 · AI 비교는 판정 근거로 받는다
export const LEVELS = [['A', 'A+ · A', '우수'], ['B', 'B+ · B · B-', '보통'], ['C', 'C', '미흡'], ['D', 'D · F', '미달']]; // 합격 · 불합격 말 없음 (사용자 2026-11-18 「그냥 점수지」)
export const levelsText = (a) => LEVELS.filter(([k]) => String(a?.levels?.[k] || '').trim()).map(([k, g]) => `${k} (${g}): ${String(a.levels[k]).trim()}`).join('\n');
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
