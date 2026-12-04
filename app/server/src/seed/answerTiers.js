// 예시 답안을 수준별로 (사용자 2026-12-04 「예시 답안을 니가 똑같은 복사본으로 넣어서 그렇잖아. 변경해서 넣어보고 테스트해봐」):
//   전에는 모든 답안이 모범답안 글에서 두세 칸만 바꾼 거의 같은 글이라, AI 가 잘 쓴 답과 못 쓴 답을 가르는지 잴 수 없었다.
//   good (우수) = 모범답안과 표현 · 선택이 다르지만 타당한 글 (AI 는 충족이어야 한다 — 「타당한가」 를 보는지 재는 답) + 작은 빈틈 하나쯤
//   mid  (보통) = 틀리지는 않지만 일반론 · 요소가 빠진 글이 여러 칸 (부분 충족) + 어긋남 하나쯤
//   poor (미흡) = 문제지 (상급부대 명령) 와 어긋나는 사실 · 앞 단계와 이어지지 않는 판단 · 빈 칸 (미흡 · 누락) — 답안 바탕은 weak (일부 산출물 없음)
//   tierSteps → 바꾼 항목 { key: { verdict, note } } (answerVary aiCompare 가 시연용 AI 판정을 만든다 — 바꾸지 않은 칸은 충족 · 빈 칸은 누락)
//   글은 시드 과제의 문제지 (seed.js TEXT — 공격: 연대 작전명령 제12호 · 방어: 제14호) 에 맞춘다

// 답안 수준: 시드는 교관 등급 기준 (base) 과 같은 규칙으로, 쓰던 DB 는 교관 등급에서 (resample.js)
export const tierOf = (quality, k) => (quality === 'weak' ? 'poor' : k % 4 === 0 || k % 4 === 1 ? 'good' : 'mid');

const pick = (list, n) => list[((n % list.length) + list.length) % list.length];

// ── 우수: 다르지만 타당한 글 [항목 key, (답안, 방어?, n) → 바꿈] — 판정 표시 없음 (충족)
const ALT = [
  ['rcv.guide', (s, def, n) => { s.rcv.guide = pick(def ? [
    'EA 1에 장애물 · 화력을 집중하여 적 주공을 그곳에서 격멸 · 경계지역은 적 전개 강요까지만 · 역습은 적 주공이 장애물에 걸려 정지할 때',
    '경계지역에서 시간을 벌고 주방어지역 진지 편성을 D일 18:00 전에 마침 · 역습 부대(3중대 · 전차소대)는 끝까지 보존'
  ] : [
    'B1 도하 지점에 연막 · 화력 집중 · 적 예비대 역습 전 목표 1 확보 · 예비대는 PL 1 통과 후 투입 준비',
    '템포 유지가 핵심 — 도하는 한 지점에서 신속히, 적 포병 대응을 화력 우선순위 1로 · 예비대는 목표 1 돌입에 맞춰 대기'
  ], n); }],
  ['rcv.wno', (s, def) => { s.rcv.wnoOrder = def ? '각 중대 진지 정찰 D-1 14:00 · 장애물 자재 수령 · 탄약 1.5 기본휴대량 보충 · 전초선 운용 부대(1중대) 우선 준비' : '정찰조 D-1 14:00 출발 (도하 지점 B1 · B2 확인) · 탄약 · 연막탄 보충 · 도하 자재 점검'; }],
  ['msn.problem', (s, def, n) => { s.msn.problem = pick(def ? [
    '적 기계화보병 2개 대대가 D일 아침 공격하므로, 진지 공사가 30%인 상태에서 D일 18:00까지 EA 1의 장애물 · 화력을 갖춰야 한다',
    '1 : 2 열세에서 주방어지역을 지키려면 적 주공을 EA 1에 묶고, 역습 부대를 보존했다가 결정적 시점에 투입해야 한다'
  ] : [
    '적 예비 1개 중대가 2시간 안에 역습할 수 있으므로, 하천 도하를 빨리 끝내고 역습 전에 목표 1을 확보해야 한다',
    '하천선(PL 1)에서 적 포병에 노출되는 시간을 줄이면서 07:30까지 도하를 마쳐야 한다'
  ], n); }],
  ['msn.implied', (s, def, n) => { const t = s.msn.tasks.find((x) => x.kind === '추정'); if (t) t.text = pick(def ? ['EA 1 장애물 지대 구축', '역습 부대 보존 · 역습로 정찰'] : ['도하 지점 개척 · 확보', '목표 1 확보 후 적 예비대 역습 저지'], n); }],
  ['msn.ccir', (s, def, n) => { s.msn.ccir = pick(def ? [
    'PIR: 적 주공이 접근로 A · B 중 어디로 오는가 · 적 후속 대대 투입 시점 · FFIR: EA 1 장애물 구축 완료 여부 / EEFI: 3중대 · 전차소대 역습 진지',
    'PIR: 적 공격준비사격 개시 · 적 주공 접근로 · FFIR: 1중대 철수 완료 / EEFI: BP 1 위치 · 역습 부대'
  ] : [
    'PIR: 적 예비 중대 역습 개시 여부 · 적 포병 위치 · FFIR: 도하 자재 · 공병 가용 여부 / EEFI: 도하 지점 · 주공 축선',
    'PIR: 목표 1 적 진지 편성 상태 · 적 122mm 포병 사격 개시 · FFIR: 연막 차장 가용 / EEFI: B1 도하 시각'
  ], n); }],
  ['msn.intent', (s, def) => { s.msn.intent = def ? '목적: 주방어지역 확보 · 주요과업: 경계지역 운용으로 적 전개 강요, EA 1에서 적 주공 격멸, 역습으로 FEBA 회복 · 최종상태: FEBA 회복, 적 기계화부대 공격 기세 상실, 대대 전투력 재편성' : '목적: 사단 주공 북쪽 측방 보호 · 주요과업: 신속한 하천 도하, 적 예비대 역습 전 목표 1 확보 · 최종상태: 목표 1 확보, 적 역습 격퇴 준비 완료'; }],
  ['coa.concept.1', (s, def) => { s.coa.concept['1'] = def ? '1중대가 전초선에서 적 기계화부대를 조기에 전개시키며 시간을 버는 동안, 2중대는 BP 1에서 접근로 A를 막고 장애물과 포병 화력으로 적 주공을 EA 1에서 격멸한다. 3중대는 전차소대와 함께 예비진지에서 대기하다가 적 주공이 장애물에 걸려 정지하면 역습하여 FEBA를 회복한다.' : '조공 1중대가 좌측에서 적 전초를 고착하는 동안 주공 2중대는 연막 차장 아래 우측 B1 지점으로 도하하여 목표 1을 확보하고, 3중대는 예비로 PL 1 남쪽에서 적 예비대 역습에 대비한다.'; }],
  ['war.revised.1', (s, def) => { s.war.revised['1'] = def ? '1중대 철수 시 2중대가 엄호사격 · 역습 결심점을 적 주공이 EA 1 장애물에서 정지한 때로 명확화 · 접근로 B에 대전차 매복 1개 분대 추가' : '도하 지점 B2를 예비로 개척 · 예비대 투입 결심점을 2중대 목표 1 돌입 시로 명확화 · 적 포병 대응을 연대 포병 화력 우선순위 1로'; }],
  ['dec.crit', (s, def) => { const nm = def ? ['역습 시점 확보 (지휘관 계획지침)', '종심 · 융통성 (방어작전 원칙)', '화력 · 장애물 통합 (전투수행기능)'] : ['작전 템포 (지휘관 계획지침)', '집중 · 기습 (공격작전 원칙)', '화력 통합 (전투수행기능)']; s.dec.crit = (s.dec.crit || []).map((x, i) => ({ ...x, name: nm[i] || x.name })); }],
  ['dec.recommend', (s, def) => { s.dec.recommend = def ? '방책 1 — 평가요소 셋 모두에서 1순위, 경계지역에서 번 시간으로 EA 1 장애물을 완성하고 역습 부대를 보존할 수 있음' : '방책 1 — 평가요소 셋 모두에서 1순위, 도하 거리가 짧아 적 포병 노출 시간이 가장 짧음'; }],
  ['dec.decision', (s, def) => { s.dec.decision = def ? '방책 1 승인 · 감수할 위험: 1중대 철수 간 접촉 (2중대 엄호사격으로 보완) · 역습은 적 주공이 EA 1에서 정지할 때 대대장이 결심' : '방책 1 승인 · 감수할 위험: 도하 간 적 포병 관측 노출 (연막 · 대포병 사격으로 보완) · 예비대 투입은 목표 1 돌입 시 결심'; }],
  ['dec.adjust', (s, def, n) => { s.dec.adjust = pick(def ? ['접근로 B에 대전차 매복 1개 분대 추가 · 역습로 정찰을 D일 16:00까지', '조정 없음 — 원안대로 승인 (워게임에서 보완한 역습 결심점을 이미 반영)'] : ['개척 지점 B2 추가 · 예비대 투입 결심점을 목표 1 돌입 30분 전으로', '조정 없음 — 원안대로 승인 (워게임에서 보완한 도하 지점 B2를 이미 반영)'], n); }],
  ['ord.keytasks', (s, def) => { s.ord.keytasks = def ? '경계지역에서 적 전개 강요 · EA 1에서 적 주공 격멸 · 역습으로 FEBA 회복' : '신속한 하천 도하 · 목표 1 확보 · 적 역습 격퇴'; }],
  ['ord.endstate', (s, def) => { s.ord.endstate = def ? 'FEBA 회복, 적 기계화부대 공격 기세 상실, 대대 전투력 재편성 완료' : '목표 1 확보, 적 예비대 역습 격퇴 준비 완료, 전투력 재편성'; }],
  ['ord.coord', (s, def) => { s.ord.coord = def ? '철수 승인권 연대장 · 1중대 철수는 PL 2 통과 시 보고 · 장애물 지대 연대 계획 준수 · 역습 개시는 대대장 결심' : 'PL 1 07:30 통과 · FSCL 목표 1 북쪽 2km · B1 개척은 공병 소대 직접지원 · 예비대 투입은 대대장 승인'; }]
];

// ── 보통: 틀리지는 않지만 모호하거나 요소가 빠진 글 [key, (답안, 방어?) → [판정, 근거]]
const MID = [
  ['msn.problem', (s) => { s.msn.problem = '적을 격멸하고 부여된 임무를 완수해야 한다'; return ['부분 충족', '어느 과제에나 쓸 수 있는 일반론 — 이 상황에서 임무를 막는 문제가 없음']; }],
  ['msn.intent', (s) => { s.msn.intent = String(s.msn.intent).split(' · 최종상태')[0]; return ['부분 충족', '지휘관 의도에 최종상태가 빠짐']; }],
  ['msn.ccir', (s) => { s.msn.ccir = String(s.msn.ccir).split(' · FFIR')[0]; return ['부분 충족', 'FFIR · EEFI가 빠짐']; }],
  ['rcv.wno', (s) => { s.rcv.wnoOrder = '작전 준비 철저'; return ['부분 충족', '예하부대 준비 지시가 구체적이지 않음']; }],
  ['coa.concept.1', (s, def) => { s.coa.concept['1'] = def ? '2중대는 BP 1에서 접근로 A를 차단하여 적 주공을 EA 1에서 격멸하고, 3중대는 역습한다.' : '주공 2중대는 우측 하천 도하 축선(B1)으로 공격하여 목표 1을 확보한다.'; return ['부분 충족', def ? '경계지역(1중대 전초선) 운용과 역습 시점이 빠짐' : '조공 1중대의 적 전초 고착과 예비대 운용이 빠짐']; }],
  ['war.rows.1.1', (s) => { s.war.rows['1'][1] = { ...s.war.rows['1'][1], counter: '' }; return ['부분 충족', '결정적 사건의 아군 역대응이 빠짐']; }],
  ['war.revised.1', (s) => { s.war.revised['1'] = '예비대 운용 보완'; return ['부분 충족', '무엇을 어떻게 보완했는지 없음']; }],
  ['dec.recommend', (s) => { s.dec.recommend = '방책 1 — 가장 좋음'; return ['부분 충족', '비교 결과에서 나온 근거가 없음']; }],
  ['dec.decision', (s) => { s.dec.decision = '방책 1 승인'; return ['부분 충족', '결심의 근거 · 결심 조건이 없음']; }],
  ['dec.adjust', (s) => { s.dec.adjust = '일부 보완 필요'; return ['부분 충족', '무엇을 어떻게 조정 · 보완하는지 없음']; }],
  ['ord.endstate', (s, def) => { s.ord.endstate = def ? '방어 성공' : '목표 확보'; return ['부분 충족', '최종상태가 구체적이지 않음 (적 · 아군 · 지형의 상태 없음)']; }],
  ['ord.subTasks', (s) => { s.ord.subTasks = String(s.ord.subTasks).split(' / ').slice(0, 2).join(' / '); return ['부분 충족', '3중대(예비) 과업이 빠짐']; }],
  ['ord.coord', (s, def) => { s.ord.coord = def ? '철수 통제 · 장애물 계획 준수' : 'FSCL 준수'; return ['부분 충족', def ? '철수 승인권 · 통제선이 빠짐' : 'PL 1 통과 시각 · 개척 지원이 빠짐']; }]
];

// ── 미흡: 문제지와 어긋나는 사실 · 앞 단계와 이어지지 않는 판단 [key, (답안, 방어?) → [판정, 근거], 함께 바뀌는 항목]
const POOR = [
  ['rcv.time', (s, def) => { s.rcv.tH = def ? 'D일 20:00' : 'D일 07:00'; return ['미흡', def ? '방어 준비 완료(H시)를 D일 20:00으로 씀. 상급부대 명령은 D일 18:00' : 'H시를 D일 07:00으로 씀. 상급부대 명령은 D일 06:00']; }],
  ['msn.must', (s, def) => { s.msn.must = def ? 'D일 20:00까지 진지 편성 · 철수는 대대장 판단' : 'D일 07:00 LD 통과 · FSCL 준수'; return ['미흡', def ? '진지 편성 시한(문제지 D일 18:00)과 철수 승인권(문제지 연대장)이 문제지와 다름' : 'LD 통과 시각이 문제지(D일 06:00)와 다름']; }],
  ['msn.specified', (s, def) => { const t = s.msn.tasks[1]; t.text = def ? 'PL 2에서 적 지연' : '목표 2 확보 후 역습 대비'; return ['미흡', def ? '문제지에 없는 「PL 2에서 적 지연」 을 명시과업으로 씀 — 「EA 1 저지 · 격멸」 이 빠짐' : '문제지에 없는 「목표 2 확보」 를 명시과업으로 씀 — 「목표 1 확보 후 역습 대비」 가 빠짐']; }, ['msn.essential']],
  ['msn.facts', (s, def) => { s.msn.facts = def ? '사실: 적 보병 1개 대대 접근 · 진지 공사 완료 / 가정: 적은 야간에 공격하지 않음' : '사실: 적 기계화보병 2개 대대가 목표 1 방어 / 가정: 적 예비대는 없음'; return ['미흡', def ? '적 전력(문제지 기계화보병 2개 대대)과 진지 공사(문제지 30%)가 문제지와 다름' : '적 전력(문제지 1개 대대(-))이 문제지와 다르고, 문제지에 있는 적 예비 1개 중대를 없다고 가정함']; }],
  ['msn.mission', (s, def) => { if (def) { s.msn.where = 'PL 2 일대'; s.msn.what = '적을 지연'; } else { s.msn.where = '목표 2'; s.msn.when = 'D일 07:00'; } return ['미흡', def ? '어디서(문제지 FEBA 일대) · 무엇을(문제지 방어진지 편성 · 저지 · 격멸)이 상급부대 명령과 다름' : '언제(문제지 D일 06:00) · 어디서(문제지 목표 1)가 상급부대 명령과 다름']; }, ['ord.mission']],
  ['coa.cp.0', (s, def) => { s.coa.cp[0] = { ...s.coa.cp[0], ratio: def ? '2 : 1' : '1 : 1', eval: def ? '우세' : '대등' }; return ['미흡', def ? '보병 3개 중대 대 적 기계화보병 2개 대대를 2 : 1 우세로 계산함' : '보병 3개 중대 + 전차 대 적 1개 대대(-)를 1 : 1 대등으로 계산함']; }],
  ['coa.concept.2', (s) => { if (!s.coa.concept['3']) return null; s.coa.concept['2'] = s.coa.concept['3']; return ['미흡', '방책 2가 방책 3과 같은 내용이라 방책 간 차이가 없음']; }],
  ['dec.recommend', (s, def) => { s.dec.recommend = def ? '방책 3 — 통제가 단순함' : '방책 2 — 기습 효과가 큼'; return ['미흡', '비교표 1순위(방책 1)와 다른 방책을 건의했고 근거가 비교 결과와 이어지지 않음']; }],
  ['ord.intent', (s, def) => { s.ord.intent = def ? 'EA 1에서 적을 격멸하기 위해' : '목표 1을 확보하기 위해'; return ['미흡', def ? '목적을 EA 1 격멸로 씀. 상급부대 명령의 목적은 주방어지역 확보' : '목적을 목표 1 확보로 씀. 상급부대 명령의 목적은 사단 주공 북쪽 측방 보호']; }],
  ['ord.keytasks', (s, def) => { s.ord.keytasks = def ? '진지 편성 · 적 격멸' : '목표 1 공격 · 적 격멸'; return ['미흡', def ? '주요과업에 경계지역 운용과 역습이 없음' : '주요과업에 하천 도하와 역습 대비가 없음']; }]
];
// 미흡 답안이 비우는 칸 (누락) — weak 바탕이 이미 비운 것 (6단계 조정 · 7단계 협조지시) 에 더해
const BLANK = [
  ['msn.ccir', (s) => { s.msn.ccir = ''; }],
  ['war.revised.1', (s) => { s.war.revised['1'] = ''; }],
  ['ord.endstate', (s) => { s.ord.endstate = ''; }],
  ['msn.problem', (s) => { s.msn.problem = ''; }]
];

// 학생 답안 (steps) 을 그 자리에서 바꾼다 — 같은 수준 안에서도 답안마다 다르게 (rnd 로 고르고 n 으로 글을 고른다)
export function tierSteps(steps, type, k, tier, rnd) {
  const def = type === 'def', marks = {};
  if (!steps?.coa) return marks;
  const order = (list) => list.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const apply = (list, n, fixed) => {
    for (const [key, fn, also] of order(list).slice(0, n)) {
      if (marks[key]) continue;
      let r;
      try { r = fn(steps, def, k); } catch { continue; }
      if (r === null) continue;
      const m = fixed ? null : r ? { verdict: r[0], note: r[1] } : null;
      if (fixed === 'blank') { marks[key] = { verdict: '누락', note: '학생 답안에 없음' }; continue; }
      if (m) { marks[key] = m; for (const a of also || []) marks[a] = m; }
    }
  };
  if (tier === 'good') {
    // 우수: 다르지만 타당한 글 5 ~ 8칸 (모범답안 글 그대로인 칸은 남는다) · 넷 중 하나는 작은 빈틈 하나
    apply(ALT, 5 + (k % 4), 'alt');
    if (k % 4 === 2) apply(MID, 1);
  } else if (tier === 'mid') {
    apply(ALT, 2 + (k % 2), 'alt');
    apply(MID, 5 + (k % 3));
    if (k % 3 === 0) apply(POOR, 1);
  } else {
    // 미흡: weak 바탕 (지휘관 의도 · 최종상태 줄어듦 · 6단계 조정 · 7단계 협조지시 없음) + 어긋남 3 ~ 4 + 모호함 2 + 빈 칸 1 ~ 2
    if (String(steps.msn?.intent || '').trim() && !/최종상태/.test(steps.msn.intent)) marks['msn.intent'] = { verdict: '부분 충족', note: '지휘관 의도에 최종상태가 빠짐' };
    if (String(steps.ord?.endstate || '').trim()) marks['ord.endstate'] = { verdict: '부분 충족', note: '최종상태가 구체적이지 않음 (적 · 아군 · 지형의 상태 없음)' };
    apply(POOR, 3 + (k % 2));
    apply(MID.filter(([key]) => !['msn.intent', 'ord.endstate', 'dec.adjust', 'ord.coord'].includes(key)), 2);
    apply(BLANK.filter(([key]) => !marks[key]), 1 + (k % 2), 'blank');
  }
  return marks;
}
