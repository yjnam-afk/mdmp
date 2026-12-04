// 예시 답안을 실제처럼: 학생 답안을 모범답안에서 몇 군데 바꾸고, AI 판정은 실제로 다른 곳에만 부분 · 누락 · 상이를 단다
//   (사용자 2026-11-16 「좀 리얼하게 답안지도 좀 다르게 해 놓고 다르다고 표시하면 안 되냐」 「모범답안 · 학생 답안 · 답안 평가 내 답안 다 싱크가 맞아야 해」)
//   varySteps → 바꾼 항목 { key: { verdict, note } } · aiCompare → grades.ai 와 같은 모양 · commentOf → 채점 코멘트
import { answerItems, verdictGrade, GRADES, fatalItemsOf, ITEM_WEIGHT_ZERO, ITEM_KIND, itemBase, verdictNew } from '../../../shared/mdmp.js';

// 영역 등급 (grades.ai.areas) = 항목 판정 × 가중치 (shared verdictGrade)
function areasOf(items, rubric, areas = {}) {
  rubric.areas.forEach((a, i) => {
    const g = verdictGrade(items.filter((x) => x.tab === i), rubric);
    if (g) areas[i] = { grade: GRADES[g.gradeIndex][0], gradeIndex: g.gradeIndex, pct: g.pct, counts: g.counts, reason: `충족 ${g.counts['충족']} · 부분 충족 ${g.counts['부분 충족']} · 누락 ${g.counts['누락']} · 미흡 ${g.counts['미흡']}` };
  });
  return areas;
}

const eul = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '을' : '를'; };

// [항목, 정도 (m 가벼움 · s 무거움), 바꾸기 (답안, 방어?) → [판정, 설명] · 없으면 모범답안과 비교해 빠진 내용으로]
const VARY = [
  ['rcv.guide', 'm', (s, def) => { s.rcv.guide = def ? '경계지역에서 적 전투력 약화 · 역습 시점은 대대장이 결심' : '목표 1 조기 확보 · 예비대는 도하 후 투입 준비'; }],
  ['rcv.time', 's', (s, def) => { s.rcv.tH = def ? 'D일 20:00' : 'D일 07:00'; return ['미흡', def ? 'H시(방어 준비 완료)를 D일 20:00으로 씀. 상급부대 명령은 D일 18:00' : 'H시를 D일 07:00으로 씀. 상급부대 명령은 D일 06:00']; }],
  ['rcv.wno', 'm', (s) => { s.rcv.wnoOrder = '각 중대 정찰조 운용'; }],
  ['msn.essential', 'm', (s) => { const t = s.msn.tasks[1]; t.essential = false; return ['부분 충족', `명시과업 「${t.text}」${eul(t.text)} 필수과업으로 고르지 않음`]; }, ['msn.specified']],
  ['msn.must', 'm', (s, def) => { s.msn.must = def ? 'D일 18:00까지 진지 편성 완료' : 'H시 준수 · FSCL 준수'; }],
  ['msn.mission', 'm', (s) => { s.msn.why = ''; return ['부분 충족', '임무진술에 목적(왜)이 빠짐']; }],
  ['msn.problem', 's', (s, def) => { s.msn.problem = def ? '적 포병을 먼저 무력화해야 한다' : '적 예비대를 먼저 격멸한 뒤 목표 1을 확보해야 한다'; return ['미흡', def ? '문제를 적 포병 무력화로 잡음. 모범답안은 EA 1 저지와 역습 시점 확보' : '문제를 적 예비대 격멸로 잡음. 모범답안은 도하 간 적 포병 대응과 목표 1 조기 확보']; }],
  ['msn.intent', 'm', (s) => { s.msn.intent = String(s.msn.intent).split(' · 최종상태')[0]; }],
  ['msn.ccir', 'm', (s) => { s.msn.ccir = String(s.msn.ccir).split(' / ')[0]; return ['부분 충족', 'EEFI(적에게 숨길 정보)가 빠짐']; }],
  ['coa.cp.0', 's', (s, def) => { s.coa.cp[0] = { ...s.coa.cp[0], ratio: def ? '1 : 1' : '2 : 1', eval: '대등' }; return ['미흡', def ? '전투력비를 1 : 1 대등으로 계산함. 문제지 전력으로는 1 : 2 열세' : '전투력비를 2 : 1 대등으로 계산함. 모범답안은 3 : 1 우세']; }],
  ['coa.concept.1', 'm', (s, def) => {
    s.coa.concept['1'] = def ? '1중대는 전초선에서 적 기계화부대의 전개를 강요한 뒤 철수하고, 2중대는 BP 1에서 접근로 A를 차단하여 적 주공을 EA 1에서 격멸한다.' : '주공 2중대는 우측 하천 도하 축선(B1)으로 공격하여 목표 1을 확보한다.';
    return ['부분 충족', def ? '3중대 · 전차소대의 역습과 FEBA 회복이 빠짐' : '조공 1중대의 적 전초 고착이 빠짐'];
  }],
  ['coa.concept.2', 's', (s) => { if (!s.coa.concept['3']) return null; s.coa.concept['2'] = s.coa.concept['3']; return ['미흡', '방책 3과 같은 내용이라 방책 간 차이가 없음']; }],
  ['war.rows.1.1', 'm', (s) => { s.war.rows['1'][1] = { ...s.war.rows['1'][1], counter: '' }; return ['부분 충족', '결정적 사건의 아군 역대응이 빠짐']; }],
  ['dec.recommend', 's', (s, def) => { s.dec.recommend = def ? '방책 3 — 통제가 단순함' : '방책 2 — 기습 효과가 큼'; return ['미흡', '비교표 1순위(방책 1)와 다른 방책을 건의했고 근거가 비교 결과와 이어지지 않음']; }],
  ['dec.decision', 'm', (s) => { s.dec.decision = '방책 1 승인'; }],
  ['ord.keytasks', 's', (s, def) => { s.ord.keytasks = def ? '진지 편성 · 적 격멸' : '목표 1 공격 · 적 격멸'; return ['미흡', def ? '주요과업에 경계지역 운용과 역습이 없음' : '주요과업에 하천 도하와 역습 격퇴가 없음']; }],
  ['ord.intent', 's', (s, def) => { s.ord.intent = def ? 'EA 1에서 적을 격멸하기 위해' : '목표 1을 확보하기 위해'; return ['미흡', def ? '목적을 EA 1 격멸로 씀. 상급부대 의도는 주방어지역 확보' : '목적을 목표 1 확보로 씀. 상급부대 의도는 사단 주공 북쪽 측방 보호']; }],
  ['ord.subTasks', 'm', (s) => { s.ord.subTasks = String(s.ord.subTasks).split(' / ').slice(0, 2).join(' / '); }],
  ['ord.coord', 'm', (s) => { s.ord.coord = ''; }],
  ['ord.endstate', 'm', (s, def) => { s.ord.endstate = def ? 'FEBA 회복' : '목표 1 확보'; }]
];
// 완성도가 낮은 답안 (weak) 이 원래 비우거나 줄인 항목 — 모범답안과 비교해 판정
const WEAK_KEYS = ['msn.intent', 'ord.endstate', 'ord.coord', 'dec.adjust', 'war.fire', 'war.sust', 'ord.annex'];

// 학생 답안 (steps) 을 그 자리에서 바꾼다: full = 가벼운 것 2~4 (네 명 중 한 명은 무거운 것 하나 더) · weak = 가벼운 것 3 + 무거운 것 2
export function varySteps(steps, type, k, quality, rnd) {
  const def = type === 'def', marks = {};
  if (quality === 'draft' || !steps.coa) return marks;
  const order = (list) => list.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const mild = order(VARY.filter((v) => v[1] === 'm')), heavy = order(VARY.filter((v) => v[1] === 's'));
  const pickN = quality === 'weak' ? [3, 2] : [2 + (k % 3), k % 4 === 1 ? 1 : 0];
  const chosen = [...mild.slice(0, pickN[0]), ...heavy.slice(0, pickN[1])];
  for (const [key, , fn, also] of chosen) {
    let r;
    try { r = fn(steps, def); } catch { continue; }
    if (r === null) continue;
    marks[key] = r ? { verdict: r[0], note: r[1] } : { verdict: '부분 충족', note: '' };
    for (const a of also || []) marks[a] = marks[key];
  }
  if (quality === 'weak') for (const key of WEAK_KEYS) if (!marks[key]) marks[key] = { verdict: '부분 충족', note: '' };
  return marks;
}

// 모범답안 글과 비교해 빠진 내용 (· / , — 로 나눈 조각)
const segs = (t) => String(t || '').split(/\s*(?:·|\/|,|—)\s*/).map((x) => x.trim()).filter(Boolean);
function diffNote(keyText, text) {
  const have = new Set(segs(text)), miss = segs(keyText).filter((x) => !have.has(x));
  if (!miss.length) return '요소는 있으나 구체성이 부족함'; // 근거에 「모범답안과 다름」 이라 쓰지 않는다 (사용자 2026-12-03 — 모범답안은 참고 답안)
  return `빠진 내용: ${miss.slice(0, 2).map((x) => `「${x}」`).join(' ')}${miss.length > 2 ? ` 외 ${miss.length - 2}개` : ''}`;
}

// AI 판정 (grades.ai 와 같은 모양): 바꾼 항목만 부분 · 상이 (설명 없으면 모범답안과 비교) · 빈 칸은 누락 · 나머지는 일치
// 시연용 AI 가 실제 AI 보다 후했다 (2026-12-04 실측 — 우수 · 보통 · 미흡 답안 24개를 사내 AI 로: 바꾸지 않은 칸에도 우수 약 15 % · 보통 · 미흡 약 30 % 를 부분 충족으로 판정).
//   extra = { tier, rnd } 를 주면 바꾸지 않은 칸 (가중치 있는 글 칸) 의 그만큼을 부분 충족으로 — 시연 DB 의 AI 예상 등급이 교관 등급대와 비슷하게
const LOOSE = { good: 0.2, mid: 0.45, poor: 0.45 }; // 판단 항목 (ITEM_KIND judge) 만 — 사실 항목은 문제지와 같으면 충족이다
const LOOSE_NOTE = ['요소는 있으나 구체성이 부족함 (부대 · 시간 · 장소 중 일부가 없음)', '근거가 앞 단계 결과와 분명히 이어지지 않음', '타당하나 조건 · 기준이 구체적이지 않음'];
export function aiCompare(type, steps, keySteps, quality, rubric, marks, at, extra = null) {
  const def = type === 'def';
  const keyText = Object.fromEntries(answerItems(keySteps || {}, keySteps?.coa?.coas || ['1'], def).map((x) => [x.key, x.text]));
  const items = answerItems(steps, steps.coa?.coas || ['1'], def).map((x) => {
    const m = marks[x.key];
    let verdict = '충족', note = '';
    if (!x.text) { verdict = '누락'; note = '학생 답안에 없음'; }
    else if (m) {
      const kt = keyText[x.key];
      if (!m.note && kt === x.text) verdict = '충족';
      else { verdict = m.verdict; note = m.note || (kt ? diffNote(kt, x.text) : '평가 기준에 비추어 내용이 부족함'); }
    }
    if (extra && verdict === '충족' && !m && ITEM_KIND[itemBase(x.key)]?.[0] === 'judge' && extra.rnd() < (LOOSE[extra.tier] || 0)) { verdict = '부분 충족'; note = LOOSE_NOTE[Math.floor(extra.rnd() * LOOSE_NOTE.length)]; }
    return { tab: x.tab, key: x.key, item: x.label, verdict, note };
  });
  const areas = areasOf(items, rubric);
  const fatal = quality === 'full' ? [] : [{ name: rubric.fatal[0], note: def ? '지휘관 의도에 방어 종료 시 상태가 없어 실시와 연결되지 않음' : '지휘관 의도에 최종상태가 없어 실시와 연결되지 않음' }];
  return { at, model: 'seed', items, areas, fatal, skipped: [], errors: [], calls: 7, source: 'keysub' };
}

// 채점 코멘트: AI 가 짚은 것 중 가중치 있는 항목 둘
const ZERO = new Set(ITEM_WEIGHT_ZERO);
export function commentOf(type, quality, ai) {
  const notes = (ai?.items || []).filter((x) => verdictNew(x.verdict) !== '충족' && !ZERO.has(itemBase(x.key)) && x.note)
    .sort((a, b) => (verdictNew(a.verdict) === '미흡' ? 0 : 1) - (verdictNew(b.verdict) === '미흡' ? 0 : 1)).slice(0, 2).map((x) => `${x.item}: ${x.note.replace(/\.?$/, '.')}`);
  const good = type === 'def' ? '잘한 점: 경계지역 · EA 1 · 역습이 하나의 흐름으로 이어짐.' : '잘한 점: 방책 간 차이가 도하 지점으로 분명함.';
  if (quality === 'full') return `${good}${notes.length ? ' 보완할 점: ' + notes.join(' ') : ''}`;
  return `보완할 점: ${notes.length ? notes.join(' ') : '지휘관 의도의 최종상태 누락.'}`;
}

// ── 치명적 오류에 맞게 답안을 바꾼다 (태그만 있고 답안은 멀쩡하던 예시 — 사용자 2026-11-16 「대체 어딘지를 모르겠네」)
//   [바꾸기 (답안, 방어?) → { 항목 key: [판정, 설명] }] — 관련 항목이 이미 부분 · 누락 · 상이면 바꾸지 않는다 (fixFatal)
const FATAL_FIX = {
  '필수과업 누락': (s) => { const t = s.msn.tasks[1]; t.essential = false; const n = `명시과업 「${t.text}」${eul(t.text)} 필수과업으로 고르지 않아 필수과업이 빠짐`; return { 'msn.essential': ['부분 충족', n], 'msn.specified': ['부분 충족', n] }; },
  '의도–실시 불일치': (s, def) => { s.ord.intent = def ? 'EA 1에서 적을 격멸하기 위해' : '목표 1을 확보하기 위해'; return { 'ord.intent': ['미흡', def ? '3항 지휘관 의도의 목적이 2단계 의도 (주방어지역 확보) 와 다름' : '3항 지휘관 의도의 목적이 2단계 의도 (사단 측방 보호) 와 다름'] }; },
  '통제수단 미설정': (s) => { s.ord.coord = ''; return { 'ord.coord': ['누락', '협조지시 (통제선 · 통과 시각) 가 없음'] }; },
  '도/서식 간 모순': (s, def) => { s.coa.concept['1'] = def ? '2중대는 접근로 B를 차단하고, 3중대는 측방에서 역습한다.' : '주공 2중대는 좌측 우회 축선으로 기동하여 목표 1을 확보한다.'; return { 'coa.concept.1': ['미흡', def ? '작전개념의 차단 접근로가 방책도 · 3항 실시 (접근로 A) 와 다름' : '작전개념의 주공 축선 (좌측 우회) 이 방책도 · 3항 실시 (우측 도하) 와 다름'] }; },
  '경계–주전투 연계 부재': (s) => { s.coa.concept['1'] = '2중대는 BP 1에서 접근로 A를 차단하여 적 주공을 EA 1에서 격멸하고, 3중대는 역습한다.'; return { 'coa.concept.1': ['부분 충족', '경계지역 (1중대 전초선) 에서 주방어지역으로 넘기는 과정이 없음'] }; },
  '철수 기준 미설정': (s) => { s.ord.coord = '장애물 지대 연대 계획 준수'; return { 'ord.coord': ['부분 충족', '철수 기준 (통제선 · 조건) 과 승인권이 없음'] }; },
  '역습 조건 미설정': (s) => { s.dec.decision = '방책 1 승인'; return { 'dec.decision': ['부분 충족', '역습 결심 조건이 없음'] }; }
};
// 답안 (steps) 과 grades.ai 를 함께 고친다 — 바꾸면 true
export function fixFatal(type, steps, ai, tags, rubric) {
  const def = type === 'def';
  let changed = false;
  for (const tag of tags || []) {
    const fn = FATAL_FIX[tag];
    if (!fn || !steps?.coa || !ai?.items) continue;
    const rel = fatalItemsOf(tag, ai.items);
    if (rel.some((x) => verdictNew(x.verdict) !== '충족')) continue; // 이미 어긋난 곳이 있다
    let marks;
    try { marks = fn(steps, def); } catch { continue; }
    ai.items = ai.items.map((x) => (marks[x.key] ? { ...x, verdict: marks[x.key][0], note: marks[x.key][1] } : x));
    ai.fatal = [...(ai.fatal || []).filter((f) => f.name !== tag), { name: tag, note: Object.values(marks)[0][1] }];
    changed = true;
  }
  if (changed) areasOf(ai.items, rubric, ai.areas);
  return changed;
}

// 샘플 채점 코멘트를 그 답안의 채점에서 만든다 (사용자 2026-11-16 「하드코딩 안되고 … 등록된대로 다 나와야해」): 전에는 「잘한 점: 방책 간 차이가 도하 지점으로 분명함 …」
//   한 문장이 모든 답안 (방어 과제에도) 에 똑같이 들어가, 학습자료 후보 카드가 전부 같은 글이었다.
//   잘한 점 = 등급이 가장 좋은 단계 + 그 단계에서 모범답안과 일치한 항목 · 보완할 점 = 등급이 가장 낮은 단계 + AI 가 짚은 항목 (누락 · 상이 · 부분)
export function commentFrom(rubric, scores, ai) {
  const areas = (rubric?.areas || []).map((a, i) => ({ i, name: a.name, g: scores?.[i] })).filter((a) => Number.isInteger(a.g) && GRADES[a.g]);
  if (!areas.length) return '';
  const best = areas.reduce((x, y) => (y.g < x.g ? y : x)), worst = areas.reduce((x, y) => (y.g > x.g ? y : x));
  const items = (ai?.items || []).filter((x) => !ZERO.has(itemBase(x.key)));
  const hit = items.filter((x) => x.tab === best.i && verdictNew(x.verdict) === '충족').map((x) => x.item)[0];
  const miss = items.filter((x) => x.tab === worst.i && verdictNew(x.verdict) !== '충족').sort((a, b) => (verdictNew(a.verdict) === '미흡' ? 0 : verdictNew(a.verdict) === '누락' ? 1 : 2) - (verdictNew(b.verdict) === '미흡' ? 0 : verdictNew(b.verdict) === '누락' ? 1 : 2))[0];
  const good = `잘한 점: ${best.name} (${GRADES[best.g][0]})${hit ? ` — ${hit} 항목이 모범답안과 맞습니다.` : '.'}`;
  const pass = best.g <= 4; // 가장 좋은 단계도 B- 아래면 「잘한 점」 은 쓰지 않는다 (「잘한 점: 1 계획·명령수령 (F)」 가 됐다)
  if (worst.g === best.g && pass) return good;
  const bad = `보완할 점: ${worst.name} (${GRADES[worst.g][0]})${miss ? ` — ${miss.item} ${miss.verdict}${miss.note ? `: ${String(miss.note).replace(/\.?$/, '.')}` : '.'}` : '.'}`;
  return pass ? `${good} ${bad}` : bad;
}
