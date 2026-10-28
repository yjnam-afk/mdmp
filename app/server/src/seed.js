// Demo data: 40 학생장교 (00-00001 … 00-00040), 교관 홍길동 (00-11111) · 김교관 (00-22222), password 1234.
// Tasks A-03 (대대 공격) and D-02 (대대 방어) with submitted answers in every grading state; 학생 03 starts both fresh.
// `node src/seed.js` wipes and reseeds the DB.
import { db, run, one, now, J, tx } from './db.js';
import { hashPw } from './api.js';
import { RUBRIC_DEFAULT, MAP_LAYERS, computeGrade } from '../../shared/mdmp.js';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { toGeo } from './seedGeo.js';
import { checkBundle, metaOf } from './flow.js';
// 상급부대 계획 of the 방어 demo task: a 여단 방어 작전계획 exported by the planning tool (oplan-bundle/1)
const HQ_FILE = new URL('../seed/hq-700-def.json', import.meta.url);

let seedN = 7;
const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const iso = (min) => new Date(Date.now() + min * 60000).toISOString();

const TASKS = {
  atk: {
    code: 'A-03', title: '대대 공격 작전명령', scenario: '하천 도하 후 목표 1(감악산 일대) 확보', unit: '보병대대(증강)', hqOrderNo: '[연대] 작전명령 제12호', area: '도엽 [양주 6626-II] · 1:25,000',
    hqOrder: '1. 상황 — 가. 적: 적 15기계화보병연대 예하 1개 대대가 목표 1 일대(감악산 남단)에 축차 진지를 편성하고, 예비 1개 중대를 북쪽 고지군에 두고 있다. 나. 우군: 사단은 D일 06:00 공격을 개시하여 OBJ 감악을 확보한다. 연대는 사단 주공으로 2개 대대를 병진 공격한다.\n2. 임무 — 연대는 D일 06:00 LD를 통과하여 목표 1을 공격 · 확보함으로써 사단 주공의 북쪽 측방을 보호한다.\n3. 실시 — 가. 작전개념: 1대대(귀 대대)는 우측 하천 도하 축선으로 공격하여 목표 1을 확보하고, 2대대는 좌측에서 적 전초를 고착한다. 나. 귀 대대 과업: (1) D일 06:00 LD 통과 (2) PL 1(하천선) 07:30까지 도하 (3) 목표 1 확보 후 역습 대비. 다. 협조지시: 사격지원협조선(FSCL) — 목표 1 북쪽 2km · 지뢰지대 개척은 공병 1개 소대 직접지원.\n4. 작전지속지원 — 탄약보급점: 집결지 남쪽 · 의무후송: 연대 의무중대.\n5. 지휘 및 통신 — 연대 지휘소: 집결지 · 보고: 목표 확보 시 즉시.',
    enemyInfo: '적 상황 — 적 1대대(-)는 목표 1 남단에 2개 중대 축차 진지(지뢰지대 · 대전차호 · 철조망)를 편성. 적 예비 1개 중대는 북쪽 고지군에서 2시간 이내 역습 가능. 적 포병(122mm) 1개 대대가 목표 1 북쪽 5km에서 지원. 예상 적 방책: 최유력 — 축차 방어 후 예비대로 역습 / 최위험 — 하천선에서 조기 역습으로 도하 부대 격멸.\n정보 — 하천(폭 40m, 수심 1.5m) 도섭 가능 지점 2개소(B1 · B2) · 교량 1개소(파괴 가능성 높음) · 기상: D일 06시 안개, 시정 500m.',
    currentEval: '아군 전투력 — 보병 3개 중대(90%) · 전차 1개 소대 배속 · 박격포 · 대전차 · 공병 1개 소대 직접지원.\n진행 중인 작전 — 대대는 집결지에서 공격 준비 중(정비 · 보급 완료율 80%).\n가용 자산 — 연대 포병 1개 대대 직접지원 · 공격헬기 1개 편대(연대 통제) · 연막 차장 1회분.'
  },
  def: {
    code: 'D-02', title: '대대 방어 작전명령', scenario: '주방어지역(MBA) 편성 · 적 기계화부대 저지', unit: '보병대대(증강)', hqOrderNo: '[연대] 작전명령 제14호', area: '도엽 [연천 6627-III] · 1:25,000',
    hqOrder: '1. 상황 — 가. 적: 적 2개 기계화보병대대가 D일 아침 북쪽에서 접근로 A · B로 공격할 것으로 판단. 나. 우군: 사단은 FEBA를 따라 방어하며, 연대는 2개 대대를 전방에 배치한다.\n2. 임무 — 연대는 D일 18:00까지 FEBA 일대에 방어진지를 편성하여 적의 공격을 저지 · 격멸하고 주방어지역을 확보한다.\n3. 실시 — 가. 작전개념: 1대대(귀 대대)는 접근로 A 정면에서 경계지역을 운용하고, 주방어지역에서 적을 EA 1에 유인 격멸한 뒤 예비대로 역습한다. 나. 귀 대대 과업: (1) D일 18:00까지 진지 편성 완료 (2) 전초선 운용 · 적 전투력 약화 (3) EA 1 저지 · 격멸 (4) 역습으로 FEBA 회복. 다. 협조지시: 철수 승인권 — 연대장 · 장애물 지대 — 연대 장애물 계획 준수.\n4. 작전지속지원 — 탄약 기본휴대량 1.5배 · 진지 공사 자재 연대 지원.\n5. 지휘 및 통신 — 대대 지휘소: 주방어지역 후방 고지 · 예비 지휘소 지정.',
    enemyInfo: '적 상황 — 적 기계화보병대대(BMP) 2개가 접근로 A(주) · B(조)로 축차 공격 예상. 적 포병 · 다연장이 공격준비사격 30분 실시 예상. 예상 적 방책: 최유력 — 접근로 A로 주공, B로 조공 / 최위험 — 야간 접근로 B 우회 후 측후방 공격.\n정보 — 접근로 A: 계곡 도로, 폭 600m · 접근로 B: 능선 소로, 기계화 기동 제한 · 하천선 도섭 불가.',
    currentEval: '아군 전투력 — 보병 3개 중대(95%) · 전차 1개 소대 배속(역습 지원) · 공병 1개 소대(장애물 구축).\n진행 중인 작전 — 대대는 진지 점령 중(공사 30%).\n가용 자산 — 연대 포병 1개 대대 · 대전차 지뢰 · 철조망 자재 2일분.'
  }
};

const STU_N = 40;
const COLORS = { enemy: '#B3261E', friendly: '#1F5FA8', intel: '#5B3A8C', fire: '#B8560F', obstacle: '#5B3A1E', sustain: '#2E6B3A', c2: '#3A4A5C' };
// a few map strokes per layer (760×640 map coordinates of the prototype map), jittered per student
function strokes(layer, type, k) {
  const j = (v) => Math.round(v + (rnd() - 0.5) * 30);
  const c = COLORS[layer];
  const S = [];
  if (layer === 'enemy') {
    S.push({ t: 'line', pts: [[j(280), 215], [j(420), 120], [j(560), 215]], c, w: 3, dash: true, label: '적 방어선' });
    S.push({ t: 'symbol', pts: [[j(420), 170]], c, w: 2, label: '적 1중대', sym: '적 부대' });
    S.push({ t: 'symbol', pts: [[j(620), 252]], c, w: 2, label: '적 예비', sym: '예비대' });
    S.push({ t: 'arrow', pts: [[600, 262], [j(490), j(322)]], c, w: 3, dash: true, label: '예상 역습' });
    if (k % 2) S.push({ t: 'ellipse', pts: [[420, 170], [j(560), j(260)]], c, w: 2, label: '위협범위' });
  } else if (layer === 'friendly') {
    S.push({ t: type === 'def' ? 'line' : 'line', pts: [[20, 565], [740, 565]], c: '#1A211D', w: 2.5, dash: true, label: type === 'def' ? 'FEBA' : '공격개시선' });
    S.push({ t: 'arrow', pts: [[j(380), 600], [j(400), 420], [420, 200]], c, w: 4, label: type === 'def' ? '역습축선' : '주공 축선' });
    S.push({ t: 'arrow', pts: [[j(180), 600], [j(220), 380], [j(330), 240]], c, w: 3, label: '조공 축선' });
    S.push({ t: 'ellipse', pts: [[420, 170], [j(500), j(220)]], c, w: 3, label: '목표 1' });
    S.push({ t: 'symbol', pts: [[j(560), 600]], c, w: 2, label: '예비 3중대', sym: '예비대' });
    if (k % 3 === 0) S.push({ t: 'line', pts: [[20, 350], [740, 350]], c: '#1A211D', w: 2, dash: true, label: 'PL 1' });
  } else if (layer === 'intel') {
    S.push({ t: 'symbol', pts: [[j(300), j(400)]], c, w: 2, label: 'OP 1', sym: '관측소' });
    S.push({ t: 'rect', pts: [[j(360), j(220)], [j(480), j(300)]], c, w: 2, label: 'NAI 1' });
    S.push({ t: 'arrow', pts: [[j(250), 560], [j(300), 420]], c, w: 2, dash: true, label: '정찰경로' });
  } else if (layer === 'fire') {
    S.push({ t: 'line', pts: [[20, 80], [740, 80]], c, w: 2, dash: true, label: '사격지원협조선 (FSCL)' });
    S.push({ t: 'symbol', pts: [[j(420), j(170)]], c, w: 2, label: 'AB1001', sym: '표적' });
    S.push({ t: 'symbol', pts: [[j(330), j(262)]], c, w: 2, label: 'AB1002', sym: '표적' });
    S.push({ t: 'rect', pts: [[j(610), j(500)], [j(654), j(528)]], c, w: 2, label: '포병 진지' });
  } else if (layer === 'obstacle') {
    S.push({ t: 'rect', pts: [[300, 285], [450, 319]], c, w: 2, label: '지뢰지대' });
    S.push({ t: 'symbol', pts: [[j(420), 302]], c, w: 2, label: '개척 B1', sym: '개척지점' });
    S.push({ t: 'pen', pts: [[150, 336], [170, 324], [190, 336], [210, 324], [230, 336], [250, 324]], c, w: 2, label: '철조망' });
  } else if (layer === 'sustain') {
    S.push({ t: 'symbol', pts: [[j(600), j(600)]], c, w: 2, label: '탄약보급점', sym: '탄약보급점' });
    S.push({ t: 'line', pts: [[600, 600], [j(420), j(460)]], c, w: 2, dash: true, label: '보급로' });
    S.push({ t: 'symbol', pts: [[j(520), j(610)]], c, w: 2, label: '의무지원소', sym: '의무지원소' });
  } else if (layer === 'c2') {
    S.push({ t: 'symbol', pts: [[j(480), j(600)]], c, w: 2, label: '대대 CP', sym: '지휘소' });
    S.push({ t: 'symbol', pts: [[j(300), j(610)]], c, w: 2, label: '예비 CP', sym: '예비지휘소' });
    S.push({ t: 'arrow', pts: [[480, 600], [j(440), j(420)]], c, w: 2, dash: true, label: 'CP 이동경로' });
  }
  return S;
}
const ORG = {
  atk: [['대대본부', '지휘', '편성', '대대장 중령 ○○○', '', '', ''], ['1중대', '조공', '편성', '중대장 대위', '90%', '적 전초 고착', 0], ['2중대', '주공', '편성', '중대장 대위', '90%', '목표 1 확보', 0], ['3중대', '예비', '편성', '중대장 대위', '95%', '예비 · 역습 대비', 0], ['전차소대', '주공 지원', '배속', '소대장 중위', 'K1 4대', '2중대 배속', 0], ['공병소대', '직접지원', '직접지원', '소대장 중위', '', '장애물 개척 B1', 0], ['박격포소대', '화력지원', '편성', '소대장 중위', '81mm 6문', '주공 지원 사격', 0]],
  def: [['대대본부', '지휘', '편성', '대대장 중령 ○○○', '', '', ''], ['1중대', '경계', '편성', '중대장 대위', '95%', '전초선 운용 · 접근로 A 감시', 0], ['2중대', '주전투', '편성', '중대장 대위', '95%', 'BP 1 · 접근로 A 차단', 0], ['3중대', '예비', '편성', '중대장 대위', '95%', '예비진지 · 역습', 0], ['전차소대', '역습 지원', '배속', '소대장 중위', 'K1 4대', '3중대 역습 지원', 0], ['공병소대', '장애물 구축', '직접지원', '소대장 중위', '', 'EA 1 장애물', 0], ['박격포소대', '화력지원', '편성', '소대장 중위', '81mm 6문', 'EA 1 저지사격', 0]]
};
const orgUnits = (type) => ORG[type].map((u, i) => ({ id: 'u' + i, name: u[0], role: u[1], rel: u[2], cmd: u[3], strength: u[4], mission: u[5], parent: i === 0 ? null : 'u0' }));

function stepsFor(type, k, complete) {
  const def = type === 'def';
  const s = {
    rcv: { acts: [true, true, true, k % 4 !== 0, true], guide: '목표 1 조기 확보 · 하천 도하 시 연막과 화력 집중 · 예비대는 도하 후 투입 준비', tRecv: 'D-1 08:00', tH: def ? 'D일 18:00' : 'D일 06:00', wnoMission: def ? '주방어지역 방어 · 적 저지 · 격멸' : '공격 · 목표 1 확보', wnoOrder: '각 중대 정찰조 운용 · 탄약 기본휴대량 보충 · 도하 장비 점검' },
    msn: {
      tasks: [{ kind: '명시', text: def ? 'D일 18:00까지 방어진지 편성' : 'D일 06:00 LD 통과', essential: true, tmt: def ? 0 : 1, purpose: '사단 주공 측방 보호' }, { kind: '명시', text: def ? 'EA 1에서 적 저지 · 격멸' : '목표 1 확보', essential: true, tmt: def ? 1 : 1 }, { kind: '추정', text: def ? '전초선 철수 통제' : '하천 도하 지점 확보', essential: k % 3 !== 0 }],
      must: 'H시 · PL 1 통과 시각 준수 · FSCL 준수', mustNot: '목표 북쪽 2km 이상 진출 금지 · 민가 지역 포병 사격 금지', facts: '사실: 적 예비 1개 중대 북쪽 고지 / 가정: 교량은 파괴되어 사용 불가',
      problem: def ? '적 기계화부대를 EA 1에서 저지하면서 역습 시점을 확보해야 한다' : '하천 도하 간 적 포병 대응을 최소화하면서 목표 1을 조기에 확보해야 한다',
      who: '대대는', when: def ? 'D일 18:00까지' : 'D일 06:00', where: def ? 'FEBA 일대' : '목표 1', what: def ? '방어진지를 편성하여 적 공격을 저지 · 격멸' : 'LD를 통과하여 공격 · 확보', why: '사단 주공의 북쪽 측방을 보호',
      intent: k % 5 === 1 ? '목적: 사단 측방 보호 · 핵심과업: 하천 도하, 목표 1 확보' : '목적: 사단 측방 보호 · 핵심과업: 하천 도하, 목표 1 확보 · 최종상태: 목표 1 확보, 역습 대비 완료',
      guide2: '방책은 도하 지점(B1 · B2)으로 구분하여 2~3개 발전', ccir: 'PIR: 적 예비대 이동 여부 · FFIR: 도하 장비 가용 여부 / EEFI: 도하 지점 · 시각'
    },
    coa: {
      cp: [{ own: '보병 3개 중대 + 전차 1개 소대', enemy: '보병 1개 중대(+)', ratio: '3 : 1', eval: '우세 · 주공 정면 집중 가능' }, { own: '박격포 · 포병 1개 대대 직접지원', enemy: '박격포 1개 소대', ratio: '2 : 1', eval: '우세' }, { own: '정찰대 · TOD', enemy: '전초 · 감시장비', ratio: '1 : 1', eval: '대등' }, { own: '도하 자재 1개 소대분', enemy: '하천 장애 · 지뢰', ratio: '—', eval: '열세 · 도하 지점 제한' }],
      coas: ['1', '2', '3'], fw: { 1: 0, 2: 1, 3: 0 },
      cells: { 1: ['포병 · 연막으로 적 예비 차단', '2중대 우측 도하 · 목표 1 확보', '집결지 · 보급로 방호'], 2: ['2중대 · 목표 1 확보', '1중대 · 적 전초 고착', '3중대 · 역습 대비'], 3: ['포병 · 적 포병 대응', '정면 돌파 · 목표 1', '예비 · 후방 경계'] },
      concept: { 1: '주공 2중대는 우측 하천 도하 축선(B1)으로 공격하여 목표 1을 확보하고, 조공 1중대는 좌측에서 적 전초를 고착한다.', 2: '주공은 좌측 우회 축선으로 기동하여 목표 1 서측으로 공격한다.', 3: complete ? '정면 돌파로 목표 1을 신속히 확보한다.' : '' }
    },
    war: {
      stage: 1, coa: '1', method: def ? 1 : 0, enemyCoa: 0,
      rows: { 1: [{ time: def ? '적 접근 · 전초선 접촉' : 'H시 · 공격개시선 통과', own: '연막 차장 · 주공 기동', enemy: '적 전초 사격', counter: '박격포 제압 · 기동 계속', key: false }, { time: def ? 'EA 1 저지사격' : 'PL 1 · 하천 도하', own: '도하 · 개척 B1', enemy: '적 포병 대응', counter: '대포병 사격 · 개척 완료', key: true }, { time: def ? '역습 결심' : '목표 1 · 진지 돌입', own: '진지 돌입', enemy: '적 역습', counter: '예비대 투입 · 목표 확보', key: false }] },
      sync: Object.fromEntries(Array.from({ length: complete ? 24 : 20 }, (_, i) => [`${Math.floor(i / 4)}-${i % 4}`, pick(['통제 · 보고', '감시 · 정찰', '기동 · 돌파', '집중 사격', '개척 · 방호', '탄약 보급'])])),
      revised: { 1: '예비대 투입 시점을 목표 1 돌입 30분 전으로 조정 · 개척 B2 추가' }
    },
    dec: {
      method: k % 2 ? 'score' : 'rank',
      pros: { 1: { pro: '도하 지점이 짧고 화력 지원 용이', con: '적 포병 관측에 노출' }, 2: { pro: '기습 효과', con: '기동로 길고 통제 복잡' }, 3: { pro: '통제 단순', con: '손실 큼' } },
      crit: [{ name: '지휘관 계획지침 — 작전 템포', w: 30, vals: { 1: k % 2 ? 9 : 1, 2: k % 2 ? 7 : 2, 3: k % 2 ? 5 : 3 } }, { name: '공격작전 원칙 — 집중 · 기습', w: 30, vals: { 1: k % 2 ? 8 : 1, 2: k % 2 ? 8 : 2, 3: k % 2 ? 4 : 3 } }, { name: '전투수행기능 — 화력 통합', w: 40, vals: { 1: k % 2 ? 9 : 1, 2: k % 2 ? 6 : 2, 3: k % 2 ? 6 : 3 } }],
      recommend: '방책 1 — 비교표 1순위, 하천 도하 지점이 짧고 화력 통합이 유리', decision: '방책 1 승인 · 예비대 투입 시점 명확화', adjust: complete ? '3중대 예비 투입 결심점: 목표 1 돌입 시' : ''
    },
    ord: {
      situation: '가. 적: 적 1대대(-) 목표 1 일대 축차 진지 · 예비 1개 중대 북쪽 고지 / 나. 우군: 연대 2개 대대 병진 공격',
      mission: '', intent: '사단 주공의 북쪽 측방을 보호하기 위해', keytasks: '하천 도하 · 목표 1 확보 · 역습 격퇴', endstate: k % 5 === 1 ? '' : '목표 1 확보, 예비대 역습 대비 완료', fw: 0,
      concept: ['포병 · 연막으로 적 예비 차단', '2중대 우측 도하 · 목표 1 확보, 1중대 적 전초 고착', '3중대 예비 · 역습 대비'],
      subTasks: '1중대: 적 전초 고착 / 2중대: 목표 1 확보 / 3중대: 예비', coord: complete ? 'PL 1 07:30 통과 · FSCL 준수 · 개척 B1 공병 직접지원' : '', sustain: '탄약보급점: 집결지 남쪽 · 의무후송: 연대 의무중대', c2: '대대 지휘소: 집결지 · 예비 지휘소: 3중대',
      annex: [true, true, true, true, complete, complete, complete]
    }
  };
  return s;
}

export function seedDemo() {
  tx(() => {
    for (const t of ['questions', 'learn', 'grades', 'orgs', 'overlays', 'submissions', 'tasks', 'sessions', 'users']) run(`DELETE FROM ${t}`);
    const pw = hashPw('1234');
    for (let i = 1; i <= STU_N; i++) run('INSERT INTO users (id, serial, name, role, pw) VALUES (?, ?, ?, ?, ?)', i, '00-' + String(i).padStart(5, '0'), '학생 ' + String(i).padStart(2, '0'), 'student', pw);
    run('INSERT INTO users (id, serial, name, role, pw) VALUES (101, ?, ?, ?, ?)', '00-11111', '홍길동', 'instructor', pw);
    run('INSERT INTO users (id, serial, name, role, pw) VALUES (102, ?, ?, ?, ?)', '00-22222', '김교관', 'instructor', pw);
    // 1 A-03 진행 중 · 2 D-02 진행 중 (학생 03은 둘 다 새로 작성) · 3 A-01 결과 공개 완료 (학생 03 포함 전원) · 4 D-01 출제 중(초안)
    const PLAN = [
      { id: 1, type: 'atk', status: 'open', open: -200, close: 14 * 1440, nSub: 38, skip3: true },
      { id: 2, type: 'def', status: 'open', open: -200, close: 14 * 1440, nSub: 30, skip3: true },
      { id: 3, type: 'atk', status: 'released', open: -7 * 1440, close: -7 * 1440 + 180, nSub: 40, skip3: false, code: 'A-01', title: '대대 공격 작전명령 (1차)', allDone: true },
      { id: 4, type: 'def', status: 'draft', nSub: 0, code: 'D-01', title: '대대 방어 작전명령 (2차)', draft: true }
    ];
    for (const P0 of PLAN) {
      const type = P0.type, T = TASKS[type], tid = P0.id;
      run('INSERT INTO tasks (id, code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, open_at, close_at, status, release, released_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        tid, P0.code || T.code, P0.title || T.title, type, '보병학교', T.unit, 180, P0.draft ? '' : T.scenario, P0.draft ? '' : T.hqOrderNo, T.area, P0.draft ? '' : T.hqOrder, P0.draft ? '' : T.enemyInfo, T.currentEval, J(RUBRIC_DEFAULT[type]),
        P0.open !== undefined ? iso(P0.open) : null, P0.close !== undefined ? iso(P0.close) : null, P0.status,
        P0.status === 'released' ? J({ items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true }, missing: 'exclude' }) : '{}', P0.status === 'released' ? iso(-5 * 1440) : null, 101, now());
      const nSub = P0.nSub;
      const base0 = P0.open ?? 0;
      let k = 0;
      for (let i = 1; i <= STU_N && k < nSub; i++) {
        if (i === 3 && P0.skip3) continue; // the demo student writes from scratch
        k += 1;
        const complete = !(k % 7 === 3);
        const started = iso(base0 + k), mins = 75 + Math.floor(rnd() * 45);
        const sub = iso(base0 + k + mins);
        const times = { rcv: 8, msn: Math.round(mins * 0.25), coa: Math.round(mins * 0.22), war: Math.round(mins * 0.18), dec: 8, ord: mins - 16 - Math.round(mins * 0.65) };
        const code = (type === 'def' ? 'D-' : 'A-') + String(k).padStart(3, '0');
        const r = run("INSERT INTO submissions (task_id, student_id, code, status, steps, step_times, history, started_at, updated_at, submitted_at) VALUES (?, ?, ?, 'submitted', ?, ?, '[]', ?, ?, ?)", tid, i, code, J(stepsFor(type, k, complete)), J(times), started, sub, sub);
        const sid = r.lastInsertRowid;
        // 도/서식 on the geo map — no 적 방책: the enemy is given by the instructor (상급부대 투명도)
        const layers = (complete ? MAP_LAYERS : MAP_LAYERS.slice(0, 4)).filter((L) => L !== 'enemy');
        const ov = (L, v, kk, at) => { const g = toGeo(strokes(L, type, kk), `${L}${v}`); run("INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, created_at) VALUES (?, ?, ?, ?, '', '[]', 'geo', ?, ?, ?)", sid, L, L === 'intel' || L === 'c2' ? 'common' : '1', v, J(g.shapes), J(g.layers), at); };
        layers.forEach((L, li) => {
          ov(L, 1, k, iso(-190 + k + li * 6));
          if (L === 'friendly' && k % 2) ov(L, 2, k + 1, iso(-150 + k));
        });
        run('INSERT INTO orgs (submission_id, coa, version, units, created_at) VALUES (?, ?, 1, ?, ?)', sid, '1', J(orgUnits(type)), iso(-160 + k));
        // grading states: done (with a few 2차 필요 / candidates), in progress, ungraded
        const state = P0.allDone || k <= 12 ? 'done' : k <= 15 ? 'progress' : 'none';
        if (state !== 'none') {
          const base = complete ? (k % 4 === 0 ? 1 : k % 4 === 1 ? 0 : 2) : 5;
          const scores = state === 'done' ? Object.fromEntries([0, 1, 2, 3, 4, 5].map((a) => [a, Math.min(7, Math.max(0, base + Math.floor(rnd() * 3) - 1))])) : { 0: 2, 1: 3 };
          const tags = state === 'done' && !complete ? [RUBRIC_DEFAULT[type].fatal[0]] : [];
          // 교관 주석 (geo): a red circle and memo pin 1
          const ann = k % 3 === 0 ? { geo: (() => { const g = toGeo([{ t: 'ellipse', pts: [[420, 170], [500, 220]], c: '#C62828', w: 3 }, { t: 'text', pts: [[520, 240]], c: '#1E4A78', w: 2, label: '예비대 투입 시점 근거?' }], 'ann'); g.shapes[1].pin = 1; return g; })() } : {};
          run('INSERT INTO grades (submission_id, grader_id, kind, scores, common, tags, comment, annotations, candidate, second_req, done, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            sid, k % 2 ? 101 : 102, 'first', J(scores), J({ 0: 1, 1: k % 3 ? 1 : 2, 2: 1 }), J(tags),
            state === 'done' ? (complete ? '잘한 점: 방책 간 차이가 도하 지점으로 분명함. 보완할 점: 예비대 투입 시점의 근거를 워게임 결과로 제시할 것.' : '보완할 점: 지휘관 의도의 최종상태 누락 · 3단계 도/서식 미제출.') : '',
            J(ann), state === 'done' && k % 4 === 1 ? 1 : 0, state === 'done' && !P0.allDone && (k === 5 || k === 9 || k === 11) ? 1 : 0, state === 'done' ? 1 : 0, sub);
        }
      }
      if (P0.status === 'released') seedLearn(tid, type);
      if (tid === 2 && fs.existsSync(HQ_FILE)) {
        const b = checkBundle(JSON.parse(fs.readFileSync(HQ_FILE, 'utf8')));
        const meta = metaOf(b, '700여단 작전명령 (방어)');
        run('UPDATE tasks SET hq_bundle = ?, hq_meta = ?, hq_show = ? WHERE id = ?', J(b), J(meta), J(meta.layers.filter((l) => l.count).map((l) => l.id)), tid);
      }
    }
    // 교관에게 질문
    const Q = [[3, 3, 2, '최초 지휘관 의도의 최종상태는 목표 확보까지만 쓰면 되나요, 역습 대비까지 포함해야 하나요?', '역습 대비까지 포함하세요. 최종상태는 작전 종료 시 아군 · 적 · 지형의 상태입니다. 「목표 1 확보, 예비대 역습 대비 완료」처럼 씁니다.'],
      [3, 3, 3, '방책도에서 예비대 투입 시점을 어디에 표시해야 하나요?', null],
      [1, 5, 4, '워게임 사건은 방책마다 따로 기록해야 하나요?', '네, 분석 대상 방책을 바꿔 가며 방책별로 기록합니다.'],
      [1, 8, 1, '시간사용계획의 H시는 상급부대 명령의 D일 06:00을 쓰면 되나요?', null]];
    for (const [task, stu, stage, text, answer] of Q) run('INSERT INTO questions (task_id, student_id, stage, text, answer, answered_by, created_at, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', task, stu, stage, text, answer, answer ? 101 : null, iso(-3000 + stu), answer ? iso(-2900 + stu) : null);
  });
  console.log('시연 데이터: 학생 40 · 교관 2 · 과제 A-03 · D-02 (진행 중) · A-01 (결과 공개) · D-01 (출제 중)');
}

// registered 학습 자료집 of a released task: the best clean answer (우수 사례) and a typical-error answer (전형적 오류)
function seedLearn(tid, type) {
  const rubric = RUBRIC_DEFAULT[type];
  const rows = db.prepare("SELECT s.id, s.code, s.submitted_at, g.scores, g.tags, g.comment, g.annotations FROM submissions s JOIN grades g ON g.submission_id = s.id AND g.kind = 'first' WHERE s.task_id = ? AND g.done = 1").all(tid)
    .map((r) => ({ ...r, scores: JSON.parse(r.scores), tags: JSON.parse(r.tags), annotations: JSON.parse(r.annotations), res: computeGrade(JSON.parse(r.scores), JSON.parse(r.tags), rubric.areas) }));
  const good = rows.filter((r) => !r.tags.length).sort((a, b) => b.res.total - a.res.total)[0];
  const bad = rows.filter((r) => r.tags.length).sort((a, b) => a.res.total - b.res.total)[0] || [...rows].sort((a, b) => a.res.total - b.res.total)[0];
  const mapOf = (sid) => {
    const m = {};
    for (const o of db.prepare("SELECT layer, coa, version, shapes, layers FROM overlays WHERE submission_id = ? AND coa IN ('1', 'common') ORDER BY version").all(sid)) m[o.layer] = { shapes: JSON.parse(o.shapes || '[]'), layers: JSON.parse(o.layers || '[]') };
    return m;
  };
  const item = (r, kind, points, reason, note) => ({ id: r.id, code: r.code, score: r.res.total, grade: r.res.grade, kind, points, reason, tmt: ['확보', '돌파'], vars: '예비대 1개 중대 감소 시 — 조공을 고착에 집중하고 주공 축선 유지', note, scores: r.scores, tags: r.tags, comment: r.comment, annotations: r.annotations, coa: '1', map: mapOf(r.id), submittedAt: r.submitted_at });
  const book = [good && item(good, '우수 사례', ['방책 차별성', '도/서식 정합'], '방책 간 결정적 차이를 하천 도하 지점으로 명확히 구분하고, 워게임 사건과 방책도 통제선이 일관됨', '2 임무분석에서 필수과업과 최종상태를 분명히 한 덕분에 3 방책수립의 작전개념이 목표 확보와 역습 대비로 이어진다.'),
    bad && bad !== good && item(bad, '전형적 오류', ['임무분석', '통제수단'], '지휘관 의도에 최종상태가 없고, 3단계 도/서식 일부가 빠져 실시와 연결되지 않음', '최종상태가 빠지면 방책 비교의 평가요소(목표 확보 후 상태)가 사라진다. 2 임무분석 산출물부터 확인할 것.')].filter(Boolean);
  run('INSERT INTO learn (task_id, data, registered_by, registered_at, updated_at) VALUES (?, ?, 101, ?, ?)', tid, J({ book, bookScope: 1, bookOpt: [true, true, true], scope: 1 }), iso(-4 * 1440), now());
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) seedDemo();
