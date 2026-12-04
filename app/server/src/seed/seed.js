// 개발용 샘플 데이터 (사용자 2026-11-11 「다 지우고, 개발에 필요한 케이스들을 하나씩 다시 만들어서 채워놔줘」).
//   `node src/seed/seed.js` (npm run seed) = DB 를 비우고 다시 채움 · `node src/seed/seed.js --many` = 과제 120개 더 (목록 · 페이지 확인) · 서버는 계정이 하나도 없을 때 한 번 채운다 (index.js). 비밀번호는 모두 1234 (첫 로그인 전 계정은 초기 비밀번호).
//
// 계정
//   교관 inst01 홍길동 (관리자) · inst02 김정훈 (일반) · inst03 박성민 (비활성) · inst04 이신임 (첫 로그인 전 — 초기 비밀번호 mdmp2026)
//   학생 stu01 ~ stu30 (이름 있음) · stu03 = 시연 학생 (진행 중 과제를 처음부터 씀) · stu29 비활성 · stu30 첫 로그인 전
// 과제 — 상태마다 하나
//   1 A-01 공격 · 결과 공개   전원 제출 · 채점 완료 (2차 3건) · AI 판정 · 학습자료 등록 · 질문 답변 완료
//   2 A-02 공격 · 진행 중     모범답안 있음 · 미제출 / 작성 중 / 미채점 / 채점 중 / 2차 필요 / 완료 · AI 완료 · 실패 · 질문 읽음 상태 넷
//   3 D-01 방어 · 진행 중     상급부대 작전명령 (지도 · seed/hq-700-def.json) · 미채점 위주 (AI 완료)
//   출제 중을 뺀 모든 과제에 모범답안 (방책 하나) — AI 비교가 실제로 돌아가는 데이터 (사용자 「db 샘플이 필요하다고」)
//   4 D-02 방어 · 마감        전원 제출 · 미채점 몇 건 남음 (결과 공개 직전)
//   5 A-03 공격 · 공개 예정   대상 학생 지정 (10명) · 이틀 뒤 공개 · 과제명 40자 (최대 — 카드 제목 두 줄 확인용)
//   6 D-03 방어 · 작성 중     초안 (시나리오 미입력)
//   8 D-04 방어 · 결과 공개   어제 공개 — 학생 과제 목록 「새 결과」 · 학습자료
//   9 A-05 공격 · 진행 중     오늘 마감 (5시간 뒤) — stu03 은 절반쯤 쓰다 멈춤 (학생 「지금 할 일」 · 사용자 2026-11-12 「내 할 일에 샘플 더」)
//  10 D-05 방어 · 결과 공개   2시간 전 공개 — stu03 은 미채점이라 공개에서 제외 (「평가 결과 없음」)
//  11 A-06 공격 · 공개 예정   사전 열람 허용 (학생 「문제지 미리 보기」)
//  12 D-06 방어 · 결과 공개   학습자료를 보내지 않음 (학생 「학습자료」 메뉴 없음)
//   7 A-04 공격 · 마감        제출한 답안 모두 채점함 (교관 첫 화면 「모두 채점함 · 결과 공개」 카드 — 사용자 2026-11-12 「채점 완료도 샘플 하나」)
// 시연 학생 stu03 의 학생 화면 (사용자 2026-11-12 「학생장교쪽에도 샘플데이터」): D-01 2단계 임무분석 작성 중 (시작 50분 전) · D-04 결과 (어제) ·
//   질문 넷 (답변 완료 · 학생 안 읽음 / 답변 대기 / 결과 과제에 답변 완료 · 읽음 / 공개 예정 과제에 답변 대기). A-02 는 처음부터 쓰는 시연용으로 비워 둔다 (test/api.test.js 도 stu03 의 A-02 를 처음부터 쓴다)
// 답안 품질: full (모든 단계 산출물) · weak (4단계 도표 · 일부 도/서식 · 6단계 조정 · 7단계 협조지시 빠짐) · draft (1 · 2단계만, 미제출)
import { run, one, now, J, tx } from '../db.js';
import { hashPw, INIT_PW } from '../accounts/password.js';
import { RUBRIC_DEFAULT, MAP_LAYERS, rubricFor } from '../../../shared/mdmp.js';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { toGeo } from './seedGeo.js';
import { seedLearnSample } from './seedLearn.js';
import { syncSample, sampleAreas } from './sampleSync.js';
import { dropKeyAi } from '../grading/keyFill.js';
import { aiCompare, commentFrom } from './answerVary.js';
import { tierSteps, tierOf } from './answerTiers.js';
import { fixFatalAll } from './fatalFix.js';
import { checkBundle, metaOf } from '../hq/bundle.js';
const HQ_FILE = new URL('../../seed/hq-700-def.json', import.meta.url); // 700여단 방어 작전계획 (oplan-bundle/1)

let seedN = 7;
const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };

const iso = (min) => new Date(Date.now() + min * 60000).toISOString();
const DAY = 1440;

const NAMES = '김민준 이서준 박도윤 최예준 정시우 강하준 조주원 윤지호 장서연 임준우 한도현 오건우 서우진 신선우 권연우 황유찬 안민재 송현우 류지환 전승현 홍준서 고은우 문시윤 양태윤 손재원 배하람 백지성 허윤호 유승민 남정우'.split(' ');
const STU_N = 30;

const TEXT = {
  atk: {
    scenario: '하천 도하 후 목표 1(감악산 일대) 확보', unit: '보병대대(증강)', hqOrderNo: '[연대] 작전명령 제12호', area: '도엽 [양주 6626-II] · 1:25,000',
    hqOrder: '1. 상황 — 가. 적: 적 15기계화보병연대 예하 1개 대대가 목표 1 일대(감악산 남단)에 축차 진지를 편성하고, 예비 1개 중대를 북쪽 고지군에 두고 있다. 나. 우군: 사단은 D일 06:00 공격을 개시하여 OBJ 감악을 확보한다.\n2. 임무 — 연대는 D일 06:00 LD를 통과하여 목표 1을 공격 · 확보함으로써 사단 주공의 북쪽 측방을 보호한다.\n3. 실시 — 가. 작전개념: 1대대(귀 대대)는 우측 하천 도하 축선으로 공격하여 목표 1을 확보하고, 2대대는 좌측에서 적 전초를 고착한다. 나. 귀 대대 과업: (1) D일 06:00 LD 통과 (2) PL 1(하천선) 07:30까지 도하 (3) 목표 1 확보 후 역습 대비. 다. 협조지시: FSCL — 목표 1 북쪽 2km · 지뢰지대 개척은 공병 1개 소대 직접지원.\n4. 작전지속지원 — 탄약보급점: 집결지 남쪽 · 의무후송: 연대 의무중대.\n5. 지휘 및 통신 — 연대 지휘소: 집결지.',
    enemy: '적 1대대(-)는 목표 1 남단에 2개 중대 축차 진지(지뢰지대 · 대전차호 · 철조망)를 편성. 적 예비 1개 중대는 북쪽 고지군에서 2시간 이내 역습 가능. 적 포병(122mm) 1개 대대가 목표 1 북쪽 5km에서 지원.\n예상 적 방책: 최유력 — 축차 방어 후 예비대로 역습 / 최위험 — 하천선에서 조기 역습으로 도하 부대 격멸.',
    current: '아군 전투력 — 보병 3개 중대(90%) · 전차 1개 소대 배속 · 박격포 · 대전차 · 공병 1개 소대 직접지원. 가용 자산 — 연대 포병 1개 대대 직접지원 · 연막 차장 1회분.',
    brief: { friendly: '사단은 D일 06:00 공격을 개시하여 OBJ 감악을 확보한다. 연대는 2개 대대를 병진 공격한다.', mission: '연대는 D일 06:00 LD를 통과하여 목표 1을 공격 · 확보함으로써 사단 주공의 북쪽 측방을 보호한다.', intent: '하천 도하 간 템포를 유지하여 적 예비대 투입 전에 목표 1을 확보한다.', ours: '(1) D일 06:00 LD 통과 (2) PL 1(하천선) 07:30까지 도하 (3) 목표 1 확보 후 역습 대비', oursUnit: '1대대', coord: 'FSCL — 목표 1 북쪽 2km · 지뢰지대 개척은 공병 1개 소대 직접지원' }
  },
  def: {
    scenario: '주방어지역(MBA) 편성 · 적 기계화부대 저지', unit: '보병대대(증강)', hqOrderNo: '[연대] 작전명령 제14호', area: '도엽 [연천 6627-III] · 1:25,000',
    hqOrder: '1. 상황 — 가. 적: 적 2개 기계화보병대대가 D일 아침 북쪽에서 접근로 A · B로 공격할 것으로 판단. 나. 우군: 사단은 FEBA를 따라 방어한다.\n2. 임무 — 연대는 D일 18:00까지 FEBA 일대에 방어진지를 편성하여 적의 공격을 저지 · 격멸하고 주방어지역을 확보한다.\n3. 실시 — 가. 작전개념: 1대대(귀 대대)는 접근로 A 정면에서 경계지역을 운용하고, 주방어지역에서 적을 EA 1에 유인 격멸한 뒤 예비대로 역습한다. 나. 귀 대대 과업: (1) D일 18:00까지 진지 편성 완료 (2) 전초선 운용 (3) EA 1 저지 · 격멸 (4) 역습으로 FEBA 회복. 다. 협조지시: 철수 승인권 — 연대장.\n4. 작전지속지원 — 탄약 기본휴대량 1.5배.\n5. 지휘 및 통신 — 대대 지휘소: 주방어지역 후방 고지.',
    enemy: '적 기계화보병대대(BMP) 2개가 접근로 A(주) · B(조)로 축차 공격 예상. 적 포병 · 다연장이 공격준비사격 30분 실시 예상.\n예상 적 방책: 최유력 — 접근로 A로 주공, B로 조공 / 최위험 — 야간 접근로 B 우회 후 측후방 공격.',
    current: '아군 전투력 — 보병 3개 중대(95%) · 전차 1개 소대 배속(역습 지원) · 공병 1개 소대(장애물 구축). 진지 공사 30%.',
    brief: { friendly: '사단은 FEBA를 따라 방어하며, 연대는 2개 대대를 전방에 배치한다.', mission: '연대는 D일 18:00까지 FEBA 일대에 방어진지를 편성하여 적의 공격을 저지 · 격멸한다.', intent: '경계지역에서 적 전투력을 약화시키고 EA 1에서 격멸한 뒤 역습으로 FEBA를 회복한다.', ours: '(1) D일 18:00까지 진지 편성 (2) 전초선 운용 (3) EA 1 저지 · 격멸 (4) 역습으로 FEBA 회복', oursUnit: '1대대', coord: '철수 승인권 — 연대장 · 연대 장애물 계획 준수' }
  }
};

const COLORS = { enemy: '#B3261E', friendly: '#1F5FA8', intel: '#5B3A8C', fire: '#B8560F', obstacle: '#5B3A1E', sustain: '#2E6B3A', c2: '#3A4A5C' };
// 레이어마다 몇 개의 도형 (760×640 지도 공간 → seedGeo 가 인제 일대 경위도로), 학생마다 조금씩 흔든다
function strokes(layer, type, k) {
  const j = (v) => Math.round(v + (rnd() - 0.5) * 30);
  const c = COLORS[layer], S = [];
  if (layer === 'enemy') {
    // 적 방책 (최유력) — 학생이 그리는 3단계 도/서식 (없으면 모든 답안이 「3단계 산출물 미작성」 이었다)
    if (type === 'def') {
      S.push({ t: 'arrow', pts: [[j(420), 30], [j(420), 120], [420, 190]], c, w: 4, label: '적 주공 (접근로 A)' });
      S.push({ t: 'arrow', pts: [[j(180), 30], [j(220), 140], [j(270), 220]], c, w: 3, label: '적 조공 (접근로 B)' });
      S.push({ t: 'symbol', pts: [[j(420), 40]], c, w: 2, label: '적 기계화보병대대' });
      S.push({ t: 'symbol', pts: [[j(200), 40]], c, w: 2, label: '적 기계화보병대대(-)' });
      S.push({ t: 'symbol', pts: [[j(620), 50]], c, w: 2, label: '적 포병' });
      S.push({ t: 'ellipse', pts: [[420, 170], [j(500), j(215)]], c, w: 2, dash: true, label: '적 목표' });
    } else {
      S.push({ t: 'line', pts: [[280, 215], [420, 140], [560, 215]], c, w: 3, dash: true, label: '적 방어선' });
      S.push({ t: 'symbol', pts: [[j(360), j(230)]], c, w: 2, label: '적 1중대' });
      S.push({ t: 'symbol', pts: [[j(480), j(230)]], c, w: 2, label: '적 2중대' });
      S.push({ t: 'symbol', pts: [[j(620), j(250)]], c, w: 2, label: '적 예비' });
      S.push({ t: 'arrow', pts: [[600, 262], [j(490), j(322)]], c, w: 3, dash: true, label: '예상 역습' });
      S.push({ t: 'symbol', pts: [[j(420), 60]], c, w: 2, label: '적 포병' });
    }
  } else if (layer === 'friendly') {
    S.push({ t: 'line', pts: [[20, 565], [740, 565]], c: '#1A211D', w: 2.5, dash: true, label: type === 'def' ? 'FEBA' : '공격개시선' });
    S.push({ t: 'arrow', pts: [[j(380), 600], [j(400), 420], [420, 200]], c, w: 4, label: type === 'def' ? '역습축선' : '주공 축선' });
    S.push({ t: 'arrow', pts: [[j(180), 600], [j(220), 380], [j(330), 240]], c, w: 3, label: '조공 축선' });
    S.push({ t: 'ellipse', pts: [[420, 170], [j(500), j(220)]], c, w: 3, label: type === 'def' ? 'EA 1' : '목표 1' });
    S.push({ t: 'symbol', pts: [[j(560), 600]], c, w: 2, label: '예비 3중대' });
    if (k % 3 === 0) S.push({ t: 'line', pts: [[20, 350], [740, 350]], c: '#1A211D', w: 2, dash: true, label: 'PL 1' });
  } else if (layer === 'intel') {
    S.push({ t: 'symbol', pts: [[j(300), j(400)]], c, w: 2, label: 'OP 1' });
    S.push({ t: 'rect', pts: [[j(360), j(220)], [j(480), j(300)]], c, w: 2, label: 'NAI 1' });
    S.push({ t: 'arrow', pts: [[j(250), 560], [j(300), 420]], c, w: 2, dash: true, label: '정찰경로' });
  } else if (layer === 'fire') {
    S.push({ t: 'line', pts: [[20, 80], [740, 80]], c, w: 2, dash: true, label: 'FSCL' });
    S.push({ t: 'symbol', pts: [[j(420), j(170)]], c, w: 2, label: 'AB1001' });
    S.push({ t: 'symbol', pts: [[j(330), j(262)]], c, w: 2, label: 'AB1002' });
  } else if (layer === 'obstacle') {
    S.push({ t: 'rect', pts: [[300, 285], [450, 319]], c, w: 2, label: '지뢰지대' });
    S.push({ t: 'pen', pts: [[150, 336], [170, 324], [190, 336], [210, 324], [230, 336]], c, w: 2, label: '철조망' });
  } else if (layer === 'sustain') {
    S.push({ t: 'symbol', pts: [[j(600), j(600)]], c, w: 2, label: '탄약보급점' });
    S.push({ t: 'line', pts: [[600, 600], [j(420), j(460)]], c, w: 2, dash: true, label: '보급로' });
  } else if (layer === 'c2') {
    S.push({ t: 'symbol', pts: [[j(480), j(600)]], c, w: 2, label: '대대 CP' });
    S.push({ t: 'symbol', pts: [[j(300), j(610)]], c, w: 2, label: '예비 CP' });
  }
  return S;
}
const ORG = {
  atk: [['대대본부', '지휘', '편성', '대대장 중령', '', ''], ['1중대', '조공', '편성', '중대장 대위', '90%', '적 전초 고착'], ['2중대', '주공', '편성', '중대장 대위', '90%', '목표 1 확보'], ['3중대', '예비', '편성', '중대장 대위', '95%', '예비 · 역습 대비'], ['전차소대', '주공 지원', '배속', '소대장 중위', 'K1 4대', '2중대 배속'], ['공병소대', '직접지원', '직접지원', '소대장 중위', '', '장애물 개척 B1']],
  def: [['대대본부', '지휘', '편성', '대대장 중령', '', ''], ['1중대', '경계', '편성', '중대장 대위', '95%', '전초선 운용'], ['2중대', '주전투', '편성', '중대장 대위', '95%', 'BP 1 · 접근로 A 차단'], ['3중대', '예비', '편성', '중대장 대위', '95%', '예비진지 · 역습'], ['전차소대', '역습 지원', '배속', '소대장 중위', 'K1 4대', '3중대 역습 지원'], ['공병소대', '장애물 구축', '직접지원', '소대장 중위', '', 'EA 1 장애물']]
};
const orgUnits = (type) => ORG[type].map((u, i) => ({ id: 'u' + i, name: u[0], role: u[1], rel: u[2], cmd: u[3], strength: u[4], mission: u[5], parent: i === 0 ? null : 'u0' }));

// 방어 과제 답안 글 — 공격 글 (하천 도하 · 목표 1) 이 방어 과제에 들어갔다 (2026-11-11 검수)
function applyDef(s, coas, full) {
  s.msn.must = 'D일 18:00까지 진지 편성 완료 · 철수는 연대장 승인';
  s.msn.mustNot = '연대 승인 없는 철수 금지 · 연대 장애물 지대 밖 지뢰 매설 금지';
  s.msn.facts = '사실: 적 기계화보병 2개 대대 접근 · 진지 공사 30% / 가정: 하천선은 도섭 불가';
  s.msn.intent = full ? '목적: 주방어지역 확보 · 주요과업: 경계지역에서 적 약화, EA 1에서 격멸, 역습 · 최종상태: FEBA 회복, 적 기계화부대 격멸' : '목적: 주방어지역 확보 · 주요과업: EA 1에서 적 격멸';
  if (s.msn.ccir) s.msn.ccir = 'PIR: 적 주공 접근로 (A · B) · 공격준비사격 시각 · FFIR: 장애물 구축 진척 / EEFI: 역습 부대 위치';
  if (!s.coa) return;
  const cells = { 1: ['1중대 · 전초선 운용, 적 전투력 약화', '2중대 · BP 1에서 접근로 A 차단, EA 1 격멸', '3중대 · 예비진지, 역습 준비'], 2: ['1중대 · 접근로 B 감시', '2중대 · 종심 방어', '3중대 · 측방 역습'], 3: ['정찰대 · 전방 감시', '전 중대 선형 방어', '전차소대 · 역습'] };
  const concept = { 1: '1중대는 전초선에서 적 기계화부대의 전개를 강요한 뒤 철수하고, 2중대는 BP 1에서 접근로 A를 차단하여 적 주공을 EA 1에서 격멸하며, 3중대는 전차소대와 함께 역습하여 FEBA를 회복한다.', 2: '접근로 B를 주 위협으로 보고 2중대를 종심에 배치하여 측방 역습으로 격멸한다.', 3: '전 중대를 FEBA를 따라 선형으로 배치하고 전차소대로 역습한다.' };
  s.coa.cells = Object.fromEntries(coas.map((c) => [c, cells[c]]));
  s.coa.concept = Object.fromEntries(coas.map((c) => [c, concept[c]]));
  s.coa.cp[0] = { own: '보병 3개 중대 + 전차 1개 소대', enemy: '기계화보병 2개 대대', ratio: '1 : 2', eval: '열세 · 진지 · 장애물로 보완' };
  s.coa.cp[3] = { own: '공병 1개 소대 · 장애물 자재 2일분', enemy: '적 개척 장비', ratio: '—', eval: '대등 · EA 1 장애물 집중' };
  s.war.rows = { 1: [
    { time: '적 접근 · 전초선 접촉', own: '1중대 전초선 사격 · 적 전개 강요', enemy: '적 공격준비사격 · 전초 소탕', counter: '1중대 철수 · 엄호사격', key: false },
    { time: 'EA 1 저지사격', own: '2중대 BP 1 · 장애물 연계 집중 사격', enemy: '적 주공 장애물 개척 시도', counter: '개척 지점 집중 포병 사격', key: true },
    { time: '역습 결심', own: '3중대 · 전차소대 역습', enemy: '적 후속 대대 투입', counter: '포병 차단 사격 · FEBA 회복', key: false }] };
  s.war.revised = { 1: '역습 결심점을 적 주공이 EA 1 장애물에 걸려 정지한 시점으로 조정 · 1중대 철수로 엄호사격 추가' };
  s.dec.pros = Object.fromEntries(coas.map((c) => [c, { 1: { pro: '경계 · 주방어 · 역습이 이어져 적을 EA 1에 묶음', con: '1중대 철수 통제가 어려움' }, 2: { pro: '접근로 B 위협 대응', con: '접근로 A 정면이 약함' }, 3: { pro: '통제 단순', con: '종심이 없어 돌파에 취약' } }[c]]));
  s.dec.crit = s.dec.crit.map((x, i) => ({ ...x, name: ['지휘관 계획지침 — 역습 시점', '방어작전 원칙 — 종심 · 융통성', '전투수행기능 — 화력 · 장애물 통합'][i] }));
  s.dec.recommend = '방책 1 — 비교표 1순위, 경계지역 · EA 1 · 역습이 하나의 흐름으로 이어짐';
  s.dec.decision = '방책 1 승인 · 역습 결심 조건 명확화';
  s.dec.adjust = full ? '역습 결심점: 적 주공이 EA 1 장애물에 걸려 정지할 때' : '';
  Object.assign(s.ord, {
    sitEnemy: '적 기계화보병 2개 대대가 접근로 A(주) · B(조)로 공격 예상 · 공격준비사격 30분', sitOwn: '사단 FEBA 방어 · 연대 2개 대대 전방 배치', sitAttach: '전차 1개 소대 배속 · 공병 1개 소대 직접지원',
    intent: '주방어지역을 확보하기 위해', keytasks: '경계지역 운용 · EA 1 격멸 · 역습', endstate: full ? 'FEBA 회복, 적 기계화부대 격멸, 역습 부대 재편성 완료' : 'FEBA 회복',
    concept: ['1중대 전초선 운용 · 적 전개 강요', '2중대 BP 1에서 접근로 A 차단 · EA 1 격멸', '3중대 · 전차소대 역습으로 FEBA 회복'],
    subTasks: '1중대: 전초선 운용 후 철수 / 2중대: BP 1 · EA 1 / 3중대: 예비 · 역습', coord: full ? '철수 승인권 연대장 · 장애물 지대 연대 계획 준수 · 역습 개시는 대대장 결심' : '',
    sustain: '탄약 기본휴대량 1.5배 · 진지 공사 자재 연대 지원 · 의무후송: 대대 구호소 → 연대 의무중대', c2: '대대 지휘소: 주방어지역 후방 고지 · 예비 지휘소: 3중대'
  });
}

// 2단계 수정된 지휘관 계획지침 (모범답안 · 학생 답안 같은 글 — 비어 있으면 모든 답안이 「누락」 이었다)
const GUIDE2 = { atk: '도하는 B1 한 지점에 집중 · 예비대는 PL 1 통과 후 투입 준비 · 적 포병 대응을 화력 우선순위 1로', def: '경계지역은 PL 2까지 운용 · EA 1에 장애물과 화력 집중 · 역습은 적 주공이 장애물에 걸려 정지할 때' };
// ── 답안 (steps) — shared/mdmp.js stepOutputs 의 필수 산출물 기준에 맞춘다
export function stepsFor(type, k, quality, coas = ['1', '2', '3']) {
  const def = type === 'def', full = quality === 'full', draft = quality === 'draft';
  const rcv = {
    guide: def ? '경계지역에서 적 전투력 약화 · EA 1 장애물과 화력 통합 · 역습 시점은 대대장이 결심' : '목표 1 조기 확보 · 하천 도하 시 연막과 화력 집중 · 예비대는 도하 후 투입 준비',
    tRecv: 'D-1 08:00', tH: def ? 'D일 18:00' : 'D일 06:00',
    wnoMission: def ? '주방어지역 방어 · 적 저지 · 격멸' : '공격 · 목표 1 확보', wnoOrder: '각 중대 정찰조 운용 · 탄약 기본휴대량 보충 · 장비 점검'
  };
  const msn = {
    problem: def ? '적 기계화부대를 EA 1에서 저지하면서 역습 시점을 확보해야 한다' : '하천 도하 간 적 포병 대응을 최소화하면서 목표 1을 조기에 확보해야 한다',
    // 문제지 「나. 귀 대대 과업」 을 모두 (2026-12-04 — 둘만 적어 모든 답안 · 모범답안이 명시과업 「문제지 4개 중 2개」 였다)
    tasks: def ? [{ kind: '명시', text: 'D일 18:00까지 방어진지 편성', essential: true }, { kind: '명시', text: 'EA 1에서 적 저지 · 격멸', essential: true }, { kind: '명시', text: '전초선 운용', essential: false }, { kind: '명시', text: '역습으로 FEBA 회복', essential: true }, { kind: '추정', text: '전초선 철수 통제', essential: false }]
      : [{ kind: '명시', text: 'D일 06:00 LD 통과', essential: true }, { kind: '명시', text: '목표 1 확보 후 역습 대비', essential: true }, { kind: '명시', text: 'PL 1(하천선) 07:30까지 도하', essential: true }, { kind: '추정', text: '하천 도하 지점 확보', essential: false }],
    must: 'H시 · PL 1 통과 시각 준수 · FSCL 준수', mustNot: '목표 북쪽 2km 이상 진출 금지 · 민가 지역 포병 사격 금지', facts: '사실: 적 예비 1개 중대 북쪽 고지 / 가정: 교량은 파괴되어 사용 불가',
    who: '대대는', when: def ? 'D일 18:00까지' : 'D일 06:00', where: def ? 'FEBA 일대' : '목표 1', what: def ? '방어진지를 편성하여 적 공격을 저지 · 격멸' : 'LD를 통과하여 공격 · 확보', why: def ? '주방어지역을 확보' : '사단 주공의 북쪽 측방을 보호', // 방어 답안에 공격 목적이 들어가 있었다 (2026-12-04 — 문제지 「주방어지역을 확보한다」)
    intent: full ? '목적: 사단 측방 보호 · 주요과업: 하천 도하, 목표 1 확보 · 최종상태: 목표 1 확보, 역습 대비 완료' : '목적: 사단 측방 보호 · 주요과업: 하천 도하, 목표 1 확보',
    ccir: 'PIR: 적 예비대 이동 여부 · FFIR: 도하 장비 가용 여부 / EEFI: 도하 지점 · 시각',
    guide2: GUIDE2[def ? 'def' : 'atk']
  };
  if (draft) { const d = { rcv, msn: { ...msn, ccir: '', intent: '' } }; if (def) { applyDef(d, coas, false); d.msn.ccir = ''; d.msn.intent = ''; } return d; }
  const cells = { 1: ['포병 · 연막으로 적 예비 차단', '2중대 우측 도하 · 목표 1 확보', '집결지 · 보급로 방호'], 2: ['2중대 · 목표 1 확보', '1중대 · 적 전초 고착', '3중대 · 역습 대비'], 3: ['포병 · 적 포병 대응', '정면 돌파 · 목표 1', '예비 · 후방 경계'] };
  const concept = { 1: '주공 2중대는 우측 하천 도하 축선(B1)으로 공격하여 목표 1을 확보하고, 조공 1중대는 좌측에서 적 전초를 고착한다.', 2: '주공은 좌측 우회 축선으로 기동하여 목표 1 서측으로 공격한다.', 3: '정면 돌파로 목표 1을 신속히 확보한다.' };
  const coa = {
    cp: [{ own: '보병 3개 중대 + 전차 1개 소대', enemy: '보병 1개 중대(+)', ratio: '3 : 1', eval: '우세 · 주공 정면 집중 가능' }, { own: '박격포 · 포병 1개 대대 직접지원', enemy: '박격포 1개 소대', ratio: '2 : 1', eval: '우세' }, { own: '정찰대 · TOD', enemy: '전초 · 감시장비', ratio: '1 : 1', eval: '대등' }, { own: '도하 자재 1개 소대분', enemy: '하천 장애 · 지뢰', ratio: '—', eval: '열세 · 도하 지점 제한' }],
    coas, fw: Object.fromEntries(coas.map((c) => [c, c === '2' ? 1 : 0])),
    cells: Object.fromEntries(coas.map((c) => [c, cells[c]])), concept: Object.fromEntries(coas.map((c) => [c, concept[c]]))
  };
  const SYNC = ['통제 · 보고', '감시 · 정찰', '기동 · 돌파', '집중 사격', '개척 · 방호', '탄약 보급'];
  const syncOf = () => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`${Math.floor(i / 3)}-e${i % 3}`, SYNC[(i * 5) % 6]])); // 모범답안과 같게 (다른 곳은 answerVary 가 바꾼다)
  const war = {
    stage: 1, coa: '1', method: def ? 1 : 0, enemyCoa: 0,
    rows: { 1: [{ time: def ? '적 접근 · 전초선 접촉' : 'H시 · 공격개시선 통과', own: '연막 차장 · 주공 기동', enemy: '적 전초 사격', counter: '박격포 제압 · 기동 계속', key: false }, { time: def ? 'EA 1 저지사격' : 'PL 1 · 하천 도하', own: '도하 · 개척 B1', enemy: '적 포병 대응', counter: '대포병 사격 · 개척 완료', key: true }, { time: def ? '역습 결심' : '목표 1 · 진지 돌입', own: '진지 돌입', enemy: '적 역습', counter: '예비대 투입 · 목표 확보', key: false }] },
    sync: { 1: syncOf() },
    ...(full ? { fire: { 1: { t1: { means: '연대 포병', prio: '1', dp: '도하 국면', cond: '적 포병 사격 시작 시' } } }, sust: { 1: { '0-e0': '탄약 1.5 기본휴대량', '1-e1': '보급로 B 사용', '3-e2': '대대 구호소 → 연대 의무중대' } } } : {}),
    revised: { 1: '예비대 투입 시점을 목표 1 돌입 30분 전으로 조정 · 개척 B2 추가' }
  };
  const dec = {
    method: 'rank',
    pros: Object.fromEntries(coas.map((c) => [c, { 1: { pro: '도하 지점이 짧고 화력 지원 용이', con: '적 포병 관측에 노출' }, 2: { pro: '기습 효과', con: '기동로 길고 통제 복잡' }, 3: { pro: '통제 단순', con: '손실 큼' } }[c]])),
    crit: [{ name: '지휘관 계획지침 — 작전 템포', w: 30 }, { name: '공격작전 원칙 — 집중 · 기습', w: 30 }, { name: '전투수행기능 — 화력 통합', w: 40 }].map((x, i) => ({ ...x, vals: Object.fromEntries(coas.map((c, j) => [c, j + 1])) })),
    recommend: '방책 1 — 비교표 1순위, 하천 도하 지점이 짧고 화력 통합이 유리', decision: '방책 1 승인 · 예비대 투입 시점 명확화', approved: '1',
    adjust: full ? '3중대 예비 투입 결심점: 목표 1 돌입 시' : ''
  };
  const ord = {
    sitEnemy: '적 1대대(-) 목표 1 일대 축차 진지 · 예비 1개 중대 북쪽 고지', sitOwn: '연대 2개 대대 병진 공격 · 2대대는 좌측에서 적 전초 고착', sitAttach: '전차 1개 소대 배속 · 공병 1개 소대 직접지원',
    mission: '', intent: '사단 주공의 북쪽 측방을 보호하기 위해', keytasks: '하천 도하 · 목표 1 확보 · 역습 격퇴', endstate: full ? '목표 1 확보, 예비대 역습 대비 완료' : '목표 1 확보', fw: 0,
    concept: ['포병 · 연막으로 적 예비 차단', '2중대 우측 도하 · 목표 1 확보, 1중대 적 전초 고착', '3중대 예비 · 역습 대비'],
    subTasks: '1중대: 적 전초 고착 / 2중대: 목표 1 확보 / 3중대: 예비', coord: full ? 'PL 1 07:30 통과 · FSCL 준수 · 개척 B1 공병 직접지원' : '',
    sustain: '탄약보급점: 집결지 남쪽 · 의무후송: 연대 의무중대', c2: '대대 지휘소: 집결지 · 예비 지휘소: 3중대',
    annex: [true, true, true, true, full, full, full]
  };
  const out = { rcv, msn, coa, war, dec, ord };
  if (def) applyDef(out, coas, full);
  return out;
}

// 최유력 적 방책 → 최위험 적 방책 (문제지 「최위험 — 야간 접근로 B 우회 후 측후방 공격」)
function worstBoard(shapes) {
  return shapes.map((sh) => {
    const t = sh.label?.text || '', x = { ...sh, id: String(sh.id).replace(/^enemy/, 'enemyW') };
    if (/접근로 B/.test(t)) { const p = sh.points || []; const last = p[p.length - 1]; return { ...x, points: last ? [...p, [last[0] + 0.03, last[1] - 0.012]] : p, style: { ...sh.style, stroke_width: 4 }, label: { ...sh.label, text: '적 주공 (접근로 B · 야간 우회)' } }; }
    if (/접근로 A/.test(t)) return { ...x, style: { ...sh.style, stroke_width: 3 }, label: { ...sh.label, text: '적 조공 (접근로 A · 고착)' } };
    return x;
  });
}
// 도/서식 (지도) · 전투편성: full = 적 방책 포함 7종 모두 · weak = 적 방책 · 기동 · 정보만 (3단계 「도/서식 8종」 미완)
export function addDrawings(sid, type, k, quality, at, only = null) {
  if (quality === 'draft') return;
  const layers = (only || MAP_LAYERS.slice(0, quality === 'full' ? 7 : 3));
  layers.forEach((L, li) => {
    const g = toGeo(strokes(L, type, k), `${L}${k}`);
    run("INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, created_at) VALUES (?, ?, ?, 1, '', '[]', 'geo', ?, ?, ?)", sid, L, L === 'intel' || L === 'c2' || L === 'enemy' ? 'common' : '1', J(g.shapes), J(g.layers), at(li));
    // 적 방책 최위험 판 (enemyW — 사용자 2026-11-18): 최유력 판에서 접근로 B 를 주공으로 (야간 우회 · 측후방까지 늘림) · 접근로 A 는 조공 (고착)
    if (L === 'enemy') run("INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, created_at) VALUES (?, 'enemyW', 'common', 1, '', '[]', 'geo', ?, ?, ?)", sid, J(worstBoard(g.shapes)), J(g.layers), at(li));
  });
  if (!only) run('INSERT INTO orgs (submission_id, coa, version, units, created_at) VALUES (?, ?, 1, ?, ?)', sid, '1', J(orgUnits(type)), at(7));
}

// opts.only = [과제 id …]: 지우지 않고 그 샘플 과제만 더한다 (이미 있으면 건너뜀) — 쓰던 DB 에 새 샘플 하나 넣을 때 (node src/seed/seed.js --only=7)
// 반 샘플: 고군반 1반 (학생 1~10 · 홍길동 · 김정훈) · 2반 (11~20 · 김정훈 · 이신임) · 3반 (21~30 · 홍길동) — 있는 반은 그대로
export const SAMPLE_CLASSES = [['고군반 1반', 1, 10, [101, 102]], ['고군반 2반', 11, 20, [102, 104]], ['고군반 3반', 21, 30, [101]]];
export function seedClasses(at = new Date().toISOString()) {
  for (const [name, lo, hi, insts] of SAMPLE_CLASSES) {
    if (one('SELECT id FROM classes WHERE name = ?', name)) continue;
    const cid = run('INSERT INTO classes (name, created_at, updated_at) VALUES (?, ?, ?)', name, at, at).lastInsertRowid;
    run("UPDATE users SET class_id = ? WHERE role = 'student' AND id BETWEEN ? AND ? AND class_id IS NULL", cid, lo, hi);
    for (const u of insts) if (one("SELECT 1 x FROM users WHERE id = ? AND role = 'instructor'", u)) run('INSERT OR IGNORE INTO class_instructors (class_id, user_id) VALUES (?, ?)', cid, u);
  }
}
// 이미 있는 시연 데이터 (반이 생기기 전에 만든 것) 에 반 샘플을 한 번 — 시연 계정 (stu01 첫 이름 · inst01 홍길동) 일 때만 ·
//   한 번 넣으면 표시 파일을 남겨 관리자가 반을 지워도 다시 넣지 않는다. 실제 운용 데이터에는 넣지 않는다
export function sampleClassesOnce(dataDir) {
  const mark = path.join(dataDir, '.sample-classes');
  if (fs.existsSync(mark)) return;
  const demo = one("SELECT 1 x FROM users WHERE serial = 'stu01' AND name = ?", NAMES[0]) && one("SELECT 1 x FROM users WHERE id = 101 AND serial = 'inst01' AND name = '홍길동'");
  if (demo && !one('SELECT id FROM classes LIMIT 1')) tx(() => seedClasses());
  if (demo) fs.writeFileSync(mark, new Date().toISOString());
}
export function seedDemo(opts = {}) {
  const only = opts.only?.length ? new Set(opts.only) : null;
  tx(() => {
    if (!only) {
    for (const t of ['ai_jobs', 'questions', 'learn', 'grades', 'orgs', 'overlays', 'submissions', 'tasks', 'rubric_templates', 'sessions', 'class_instructors', 'classes', 'users']) run(`DELETE FROM ${t}`);
    const demoPassword = process.env.MDMP_DEMO_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : '1234');
    if (!demoPassword || (process.env.NODE_ENV === 'production' && (demoPassword.length < 12 || demoPassword === '1234'))) {
      throw new Error('Production demo initialization requires MDMP_DEMO_PASSWORD (at least 12 characters).');
    }
    const pw = hashPw(demoPassword), pwInit = hashPw(INIT_PW), made = iso(-30 * DAY);
    const user = (id, serial, name, role, o = {}) => run('INSERT INTO users (id, serial, name, role, pw, admin, active, pw_temp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, serial, name, role, o.temp ? pwInit : pw, o.admin ? 1 : 0, o.inactive ? 0 : 1, o.temp ? 1 : 0, o.at || made, o.at || made);
    for (let i = 1; i <= STU_N; i++) user(i, 'stu' + String(i).padStart(2, '0'), NAMES[i - 1], 'student', { inactive: i === 29, temp: i === 30, at: i >= 29 ? iso(-2 * DAY) : made });
    user(101, 'inst01', '홍길동', 'instructor', { admin: true });
    user(102, 'inst02', '김정훈', 'instructor');
    user(103, 'inst03', '박성민', 'instructor', { inactive: true });
    user(104, 'inst04', '이신임', 'instructor', { temp: true, at: iso(-DAY) });
    // 반 샘플 (사용자 2026-11-19 「어드민에 반도 샘플을 넣어서 데이터 만들어줘」): 세 반 · 반마다 학생 10명 · 담당 교관 (한 반에 여럿 · 한 교관이 여러 반)
    seedClasses(made);
    for (const type of ['atk', 'def']) run('INSERT INTO rubric_templates (type, name, rubric, updated_at) VALUES (?, ?, ?, ?)', type, `기본 루브릭 · ${type === 'def' ? '방어' : '공격'}`, J(RUBRIC_DEFAULT[type]), now());
    }

    const active = Array.from({ length: 28 }, (_, i) => i + 1); // 학생 1~28 (29 비활성 · 30 첫 로그인 전은 대상 밖)
    const PLAN = [
      { id: 1, code: 'A-01', title: '대대 공격 작전명령 (1차)', type: 'atk', status: 'released', open: -10 * DAY, close: -10 * DAY + 180, released: -8 * DAY, key: true, students: active, plan: () => ({ quality: 'full', grade: 'done' }) },
      { id: 2, code: 'A-02', title: '대대 공격 작전명령 (2차)', type: 'atk', status: 'open', open: -300, close: 3 * DAY, key: true, students: active.filter((i) => i !== 3),
        plan: (k) => (k > 24 ? { quality: 'none' } : k > 21 ? { quality: 'draft' } : { quality: k % 5 === 4 ? 'weak' : 'full', grade: k <= 6 ? 'done' : k <= 8 ? 'progress' : k <= 10 ? 'second' : 'none', ai: k <= 14 ? 'done' : k === 15 ? 'failed' : 'queued' }) },
      { id: 3, code: 'D-01', title: '대대 방어 작전명령 (1차)', type: 'def', status: 'open', open: -200, close: 5 * DAY, hq: true, key: true, students: active.filter((i) => i !== 3),
        plan: (k) => (k > 16 ? { quality: k > 20 ? 'none' : 'draft' } : { quality: k % 4 === 3 ? 'weak' : 'full', grade: k <= 2 ? 'progress' : 'none', ai: 'done' }) },
      { id: 4, code: 'D-02', title: '대대 방어 작전명령 (2차)', type: 'def', status: 'closed', open: -4 * DAY, close: -DAY, key: true, students: active,
        plan: (k) => ({ quality: k % 6 === 5 ? 'weak' : 'full', grade: k <= 24 ? 'done' : 'none' }) },
      { id: 5, code: 'A-03', title: '대대 공격 작전명령 (3차) 임진강 도하 후 목표 확보 및 역습 대비계획', type: 'atk', status: 'scheduled', open: 2 * DAY, close: 2 * DAY + 180, key: true, targets: active.slice(0, 10), students: [] },
      { id: 6, code: 'D-03', title: '대대 방어 작전명령 (3차)', type: 'def', status: 'draft', draft: true, students: [] },
      { id: 7, code: 'A-04', title: '대대 공격 작전명령 (4차)', type: 'atk', status: 'closed', open: -6 * DAY, close: -3 * DAY, key: true, students: active,
        plan: (k) => ({ quality: k % 7 === 6 ? 'weak' : 'full', grade: 'done' }) },
      { id: 8, code: 'D-04', title: '대대 방어 작전명령 (4차)', type: 'def', status: 'released', open: -3 * DAY, close: -3 * DAY + 180, released: -DAY, key: true, students: active,
        plan: (k) => ({ quality: k % 5 === 4 ? 'weak' : 'full', grade: 'done' }) },
      { id: 9, code: 'A-05', title: '대대 공격 작전명령 (5차)', type: 'atk', status: 'open', open: -2 * DAY, close: 300, key: true, students: active,
        plan: (k) => (k === 3 ? { quality: 'weak', unsubmitted: true } : k > 20 ? { quality: k > 24 ? 'none' : 'draft' } : { quality: k % 4 === 3 ? 'weak' : 'full', grade: k <= 10 ? 'done' : 'none', ai: 'done' }) },
      { id: 10, code: 'D-05', title: '대대 방어 작전명령 (5차)', type: 'def', status: 'released', open: -DAY, close: -DAY + 180, released: -120, key: true, students: active,
        plan: (k) => ({ quality: k === 3 || k % 6 === 5 ? 'weak' : 'full', grade: 'done' }) },
      // QA 상태 조합 (app/qa/QA-checklist.md 2-1 · 사용자 2026-11-18 「QA」): 사전 열람 공개 예정 · 학습자료를 보내지 않은 결과 공개
      { id: 11, code: 'A-06', title: '대대 공격 작전명령 (6차)', type: 'atk', status: 'scheduled', open: 4 * DAY, close: 4 * DAY + 180, key: true, preview: true, students: [] },
      { id: 12, code: 'D-06', title: '대대 방어 작전명령 (6차)', type: 'def', status: 'released', open: -5 * DAY, close: -5 * DAY + 180, released: -4 * DAY, key: true, noLearn: true, students: active,
        plan: (k) => ({ quality: k % 5 === 4 ? 'weak' : 'full', grade: 'done' }) },
      // 작전 부대별 예시 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」): 중대 · 연대 과제 하나씩 — 출제 중 · 문서 없음 (unit 을 주지 않은 과제는 전과 같이 보병대대(증강))
      { id: 13, code: 'A-07', title: '중대 공격 작전명령', type: 'atk', unit: '중대', status: 'draft', draft: true, students: [] },
      { id: 14, code: 'D-07', title: '연대 방어 작전명령', type: 'def', unit: '연대', status: 'draft', draft: true, students: [] }
    ];
    // --many: 과제가 100개 넘게 쌓인 화면 확인용 — 지난 2년의 결과 공개 과제 120개. 껍데기가 아니라 본 샘플과 같은 경로
    //   (모범답안 · 답안 6건 · 교관 채점 완료 · AI 판정 · 학습자료) — 답안 없는 과제를 열면 「모범답안 없음」 이 떴다 (2026-11-11)
    if (opts.many) for (let i = 0; i < 120; i++) {
      const type = i % 3 ? 'atk' : 'def', open = -(15 + i * 6) * DAY;
      PLAN.push({ id: 100 + i, code: `${type === 'def' ? 'D' : 'A'}-${100 + i}`, title: `대대 ${type === 'def' ? '방어' : '공격'} 작전명령 (지난 과정 ${i + 1})`, type, status: 'released',
        open, close: open + 180, released: open + 2 * DAY, key: true, students: active.slice((i * 6) % 24, (i * 6) % 24 + 6), plan: (k) => ({ quality: k % 5 === 4 ? 'weak' : 'full', grade: 'done' }) });
    }
    for (const P0 of PLAN) {
      if (only && (!only.has(P0.id) || one('SELECT id FROM tasks WHERE id = ?', P0.id))) continue;
      const { type, id: tid } = P0, T = TEXT[type], rubric = P0.unit ? rubricFor(type, P0.unit) : RUBRIC_DEFAULT[type]; // 중대 · 연대 예시 과제는 그 작전 부대의 채점 기준 (검토 2026-12-03)
      run(`INSERT INTO tasks (id, code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, open_at, close_at, status, targets, release, released_at, created_by, created_at, brief, config, inst_note)
        VALUES (?, ?, ?, ?, '보병학교', ?, 180, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
        tid, P0.code, P0.title, type, P0.unit || T.unit, P0.draft ? '' : T.scenario, P0.draft ? '' : T.hqOrderNo, T.area, P0.draft ? '' : T.hqOrder, P0.draft ? '' : T.enemy, P0.unit ? '' : T.current, J(rubric), // 중대 · 연대 예시는 현행작전평가 (대대 전투력 글) 도 비운다
        P0.open != null ? iso(P0.open) : null, P0.close != null ? iso(P0.close) : null, P0.status, J(P0.targets || []),
        P0.status === 'released' ? J({ items: { grade: true, areas: true, common: true, comment: true, ann: true, learn: true }, missing: 'exclude' }) : '{}', P0.released != null ? iso(P0.released) : null,
        tid % 2 ? 101 : 102, iso(-12 * DAY + tid), J(P0.draft ? {} : { ...T.brief, enemy: T.enemy }), P0.draft ? '' : '방책은 도하 지점 · 접근로로 차이가 나야 한다. 예비대 투입 시점의 근거를 본다.');
      if (P0.hq && fs.existsSync(HQ_FILE)) {
        const b = checkBundle(JSON.parse(fs.readFileSync(HQ_FILE, 'utf8')));
        const meta = metaOf(b, '700여단 작전명령 (방어)');
        run('UPDATE tasks SET hq_bundle = ?, hq_meta = ?, hq_show = ? WHERE id = ?', J(b), J(meta), J(meta.layers.filter((l) => l.count).map((l) => l.id)), tid);
      }
      // 모범답안 (교관이 학생 화면으로 쓴 답안지 · 방책 하나)
      if (P0.key) {
        const steps = stepsFor(type, 0, 'full', ['1']);
        const r = run("INSERT INTO submissions (task_id, student_id, code, status, steps, step_times, history, started_at, updated_at, is_key) VALUES (?, 101, '답안지', 'draft', ?, '{}', '[]', ?, ?, 1)", tid, J(steps), iso(P0.open - 600), iso(P0.open - 60));
        addDrawings(r.lastInsertRowid, type, 0, 'full', (i) => iso(P0.open - 120 + i));
      }
      const keySteps = stepsFor(type, 0, 'full', ['1']); // AI 비교 기준 (모범답안과 같은 글)
      let k = 0;
      for (const sid0 of P0.students) {
        k += 1;
        const p = P0.plan(k);
        if (p.quality === 'none') continue; // 아직 시작 안 함
        const mins = 70 + Math.floor(rnd() * 60), start = p.unsubmitted ? -60 : P0.open + k * 2, end = start + mins; // 쓰다 멈춘 답안 = 1시간 전 시작 (남은 시간이 보이게)
        const submitted = p.quality !== 'draft' && !p.unsubmitted; // unsubmitted: 많이 썼지만 아직 안 냄
        const code = String(k).padStart(3, '0'); // 답안 번호는 숫자만 (answers/routes.js 와 같은 규칙)
        const steps = stepsFor(type, k, p.quality);
        const marks = p.quality === 'draft' ? {} : tierSteps(steps, type, k, tierOf(p.quality, k), rnd); // 수준별 (우수 · 보통 · 미흡) 로 바꿈 — AI 판정은 그 차이대로 (answerTiers)
        const times = { rcv: 8, msn: Math.round(mins * 0.25), coa: Math.round(mins * 0.22), war: Math.round(mins * 0.18), dec: 8, ord: Math.max(5, mins - 16 - Math.round(mins * 0.65)) };
        const r = run('INSERT INTO submissions (task_id, student_id, code, status, steps, step_times, history, started_at, updated_at, submitted_at) VALUES (?, ?, ?, ?, ?, ?, \'[]\', ?, ?, ?)',
          tid, sid0, code, submitted ? 'submitted' : 'draft', J(steps), J(times), iso(start), iso(submitted ? end : -30), submitted ? iso(end) : null);
        const sid = r.lastInsertRowid;
        addDrawings(sid, type, k, p.quality, (i) => iso(start + 20 + i * 5));
        if (!submitted) continue;
        // AI 채점: 완료 (grades.ai) · 실패 · 모범답안 대기 — 큐 (ai_jobs) 에 상태
        const ai = (p.ai === 'done' || P0.status === 'released' || P0.status === 'closed') ? aiCompare(type, steps, keySteps, p.quality, rubric, marks, now(), { tier: tierOf(p.quality, k), rnd }) : null;
        if (p.ai || ai) run('INSERT INTO ai_jobs (submission_id, state, tries, error, next_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', sid, ai ? 'done' : p.ai,
          p.ai === 'failed' ? 6 : 0, p.ai === 'failed' ? '사내 AI 서버에 연결할 수 없습니다 (ECONNREFUSED)' : null, p.ai === 'wait_key' ? iso(1) : null, iso(end), iso(end + 5));
        // 교관 채점: done 완료 · progress 채점 중 · second 2차 필요 (1차 완료 + 2차 요청) · none 미채점 (AI 만 있으면 grades 줄에 ai 만)
        if (p.grade && p.grade !== 'none') {
          const base = { good: k % 4 === 0 ? 1 : 0, mid: 3, poor: 5 }[tierOf(p.quality, k)]; // 답안 수준 (answerTiers) 과 같은 등급대
          const scores = p.grade === 'progress' ? { 0: 2, 1: 3 } : Object.fromEntries(rubric.areas.map((_, a) => [a, Math.min(7, Math.max(0, base + (rnd() < 0.6 ? 0 : rnd() < 0.5 ? 1 : -1)))]));
          const tags = p.quality === 'weak' && p.grade !== 'progress' ? [rubric.fatal[0]] : [];
          const done = p.grade !== 'progress';
          const second = p.grade === 'second' || (P0.status === 'released' && k % 9 === 2);
          const ann = k % 3 === 0 ? { geo: (() => { const g = toGeo([{ t: 'ellipse', pts: [[420, 170], [500, 220]], c: '#C62828', w: 3 }, { t: 'text', pts: [[520, 240]], c: '#1E4A78', w: 2, label: '예비대 투입 시점 근거?' }], 'ann'); g.shapes[1].pin = 1; return g; })() } : {};
          // 1차 = 출제 교관 · 2차 = 다른 교관 (second_to — 사용자 2026-11-19 「출제한 교관만」 · 「2차 채점 요청을 다른 교관이」)
          const owner = tid % 2 ? 101 : 102, other = owner === 101 ? 102 : 101;
          run('INSERT INTO grades (submission_id, grader_id, kind, scores, common, tags, comment, annotations, candidate, second_req, done, updated_at, ai, second_to) VALUES (?, ?, \'first\', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            sid, owner, J(scores), J({ 0: 1, 1: k % 3 ? 1 : 2, 2: 1 }), J(tags),
            done ? commentFrom(rubric, scores, ai) : '', // 그 답안의 등급 · AI 판정에서 (answerVary commentFrom — 모든 답안이 같은 문장이었다)
            J(ann), done && k % 5 === 1 ? 1 : 0, second ? 1 : 0, done ? 1 : 0, iso(end + 60), ai ? J(ai) : null, second ? other : null);
          if (second && P0.status === 'released') {
            const s2 = Object.fromEntries(Object.entries(scores).map(([a, g]) => [a, Math.min(7, Math.max(0, g + (rnd() < 0.7 ? 0 : 1)))]));
            run('INSERT INTO grades (submission_id, grader_id, kind, scores, common, tags, comment, annotations, done, updated_at) VALUES (?, ?, \'second\', ?, \'{}\', ?, \'2차 채점: 1차와 대체로 같음\', \'{}\', 1, ?)', sid, other, J(s2), J(tags), iso(end + 120));
          }
        } else if (ai) {
          run("INSERT INTO grades (submission_id, grader_id, kind, updated_at, ai) VALUES (?, 101, 'first', ?, ?)", sid, iso(end + 10), J(ai));
        }
      }
      if (P0.status === 'released' && !P0.noLearn) seedLearnSample(tid, type);
      dropKeyAi(tid); // 같은 번호의 옛 과제가 남긴 AI 기록 (지문 · 참고 교범)
      syncSample(tid); // 적 편제 (교리 표준편제) · 모범답안 참고 교범
      if (P0.preview) run('UPDATE tasks SET config = ? WHERE id = ?', J({ opts: { 1: true } }), tid); // 배포 설정 「사전 열람」
    }

    // 질문 — 읽음 상태 넷 (A-02): 답변 대기 · 교관 안 읽음 (학생이 고칠 수 있음) / 답변 대기 · 교관 읽음 / 답변 완료 · 학생 안 읽음 (교관이 고칠 수 있음) / 답변 완료 · 학생 읽음
    //   + 다른 과제 몇 건 (교관 「질문 답변」 모든 과제 화면)
    const Q = [
      [2, 4, 1, '시간사용계획의 H시는 상급부대 명령의 D일 06:00을 쓰면 되나요?', null, null, null],
      [2, 5, 2, '추정과업도 필수과업으로 고를 수 있나요?', null, -40, null],
      [2, 6, 3, '방책도에서 예비대 투입 시점을 어디에 표시해야 하나요?', '방책도 기동 레이어에 예비대 대기 위치와 투입 축선을 그리고, 투입 결심 조건은 작전개념 글에 씁니다.', -90, null],
      [2, 7, 4, '워게임 사건은 방책마다 따로 기록해야 하나요?', '네, 분석 대상 방책을 바꿔 가며 방책별로 기록합니다.', -200, -150],
      [1, 2, 2, '최초 지휘관 의도의 최종상태는 목표 확보까지만 쓰면 되나요?', '역습 대비까지 포함하세요. 최종상태는 작전 종료 시 아군 · 적 · 지형의 상태입니다.', -9 * DAY, -9 * DAY + 60],
      [3, 8, 0, '상급부대 투명도의 EA 1 위치가 명령서와 조금 달라 보입니다. 어느 것을 따르나요?', null, null, null]
    ];
    const addQ = ([task, stu, stage, text, answer, seen, aSeen]) => {
      // 질문 시각은 교관이 읽은 · 답한 시각보다 앞 (시연 질문 1건이 9일 전 답변 · 5시간 전 질문이었다 — 검수 2026-11-25)
      const at = iso(Math.min(-300 + stu, seen != null ? seen - 30 : Infinity));
      run('INSERT INTO questions (task_id, student_id, stage, text, answer, answered_by, created_at, answered_at, seen_at, answer_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        task, stu, stage, text, answer, answer ? 101 : null, at, answer ? iso((seen ?? -100) + 10) : null, answer || seen != null ? iso(seen ?? -100) : null, aSeen != null ? iso(aSeen) : null);
    };
    if (!only) Q.forEach(addQ);
    // 공개한 지 7일 지난 결과는 학생이 본 것으로 (학생 과제 목록의 「새 결과」 는 열어 보지 않은 결과만 — db.js result_seen_at)
    run("UPDATE submissions SET result_seen_at = (SELECT released_at FROM tasks WHERE tasks.id = submissions.task_id) WHERE result_seen_at IS NULL AND task_id IN (SELECT id FROM tasks WHERE status = 'released' AND released_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days'))");
    if (!only || opts.student) seedStudent(addQ);
  });
  fixFatalAll(); // 치명적 오류 태그가 있는 예시 답안은 답안 · AI 판정도 그 오류에 맞게
  if (!only || opts.student) studentKinds();
  console.log(only ? `개발용 샘플: 과제 ${[...only].join(', ')} 만 더함 (이미 있으면 건너뜀)` : '개발용 샘플: 교관 4 (관리자 · 일반 · 비활성 · 첫 로그인 전) · 학생 30 · 과제 14 (결과 공개 4 · 진행 중 3 · 마감 2 · 공개 예정 2 · 작성 중 3 — 중대 · 연대 예시 포함) · 시연 학생 stu03 샘플');
}

// 시연 학생 stu03 첫 화면에 과제 상태가 다 보이게 (사용자 2026-11-16 「학생 메인에 샘플 종류 별로 다 넣어봐」):
//   작성 중 (D-01) · 작성 전 (A-02) · 제한시간 끝 (A-05 — 시작이 제한시간보다 오래 전) · 제출 완료 (D-02) · 공개 예정 (A-03)
//   결과 (D-04 96 A+) · 결과 공개에서 제외 (D-05) · 학습자료 없는 결과 (D-06) · 미제출 (A-04 — 쓰다 만 답안, 마감) · 결과 공개됐는데 미제출 (A-01)
function studentKinds() {
  const S = 3;
  const sub = (task) => one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ? AND is_key = 0', task, S);
  const a5 = sub(9), t9 = one('SELECT minutes FROM tasks WHERE id = 9');
  if (a5 && a5.status === 'draft' && t9) run('UPDATE submissions SET started_at = ? WHERE id = ?', iso(-(t9.minutes + 20)), a5.id);
  // D-05: 결과 공개 때 미채점이라 공개에서 제외된 답안 (평가 결과 「평가 결과 없음」 — QA 2-1)
  const d5 = sub(10);
  if (d5) {
    run('DELETE FROM grades WHERE submission_id = ?', d5.id);
    const rel = JSON.parse(one('SELECT release FROM tasks WHERE id = 10')?.release || '{}');
    if (!(rel.excluded || []).includes(d5.id)) run('UPDATE tasks SET release = ? WHERE id = 10', J({ ...rel, missing: 'exclude', excluded: [...(rel.excluded || []), d5.id] }));
  }
  const a4 = sub(7);
  if (a4 && a4.status === 'submitted') { run('DELETE FROM grades WHERE submission_id = ?', a4.id); run("UPDATE submissions SET status = 'draft', submitted_at = NULL WHERE id = ?", a4.id); }
  // 작성 중 D-01 (사용자 2026-11-16 「학생 샘플 데이터 넣어줘」): 시작 50분 전으로 되돌리고 (제한시간이 지나면 자동 제출되므로 — 시연 전에
  //   `node src/seed/seed.js --student` 로 다시) · 방책 1 도/서식 넷 (적 방책 · 기동 · 정보 · 화력) + 전투편성 — 도/서식 보관함 · 3단계가 비지 않게
  const d1 = sub(3);
  if (d1) {
    run("UPDATE submissions SET status = 'draft', submitted_at = NULL, started_at = ?, updated_at = ? WHERE id = ?", iso(-50), iso(-5), d1.id);
    run('DELETE FROM ai_jobs WHERE submission_id = ?', d1.id);
    if (!one('SELECT id FROM overlays WHERE submission_id = ?', d1.id)) addDrawings(d1.id, 'def', 30, 'full', (i) => iso(-40 + i * 3), ['enemy', 'friendly', 'intel', 'fire']);
    if (!one('SELECT id FROM orgs WHERE submission_id = ?', d1.id)) run('INSERT INTO orgs (submission_id, coa, version, units, created_at) VALUES (?, ?, 1, ?, ?)', d1.id, '1', J(orgUnits('def')), iso(-20));
  }
  // 결과 공개된 과제를 안 낸 경우 (A-01 — 평가 결과 「제출한 답안 없음」 확인용, 사용자 2026-11-18 「샘플 만들어봐」): 쓰다 만 답안 · 채점 없음
  const a1 = sub(1);
  if (a1 && a1.status === 'submitted') { run('DELETE FROM grades WHERE submission_id = ?', a1.id); run('DELETE FROM ai_jobs WHERE submission_id = ?', a1.id); run("UPDATE submissions SET status = 'draft', submitted_at = NULL, result_seen_at = NULL WHERE id = ?", a1.id); }
  run('DELETE FROM library_hidden WHERE user_id = ?', S);
  // 새 결과 카드 (D-04 합격 · D-05 불합격) 는 아직 안 본 것으로 — 목록에 「새 결과」 · 열어 보면 꺼진다
  run('UPDATE submissions SET result_seen_at = NULL WHERE student_id = ? AND task_id IN (8, 10, 12)', S);
}

// 시연 학생 stu03 (위 머리말) — 이미 있는 것은 건너뛴다 (쓰던 DB 에 더할 때: node src/seed/seed.js --student)
function seedStudent(addQ) {
  const S = 3;
  if (one('SELECT id FROM tasks WHERE id = 3') && !one('SELECT id FROM submissions WHERE task_id = 3 AND student_id = ?', S)) {
    const start = -50; // 50분 전에 시작 → 남은 시간 2시간 10분쯤
    const r = run("INSERT INTO submissions (task_id, student_id, code, status, steps, step_times, history, started_at, updated_at) VALUES (3, ?, '030', 'draft', ?, ?, '[]', ?, ?)",
      S, J(stepsFor('def', 30, 'draft')), J({ rcv: 8, msn: 30 }), iso(start), iso(-5));
    addDrawings(r.lastInsertRowid, 'def', 30, 'draft', (i) => iso(start + 10 + i * 3));
  }
  const has = (task, text) => one('SELECT id FROM questions WHERE task_id = ? AND student_id = ? AND text = ?', task, S, text);
  for (const q of [
    [3, S, 2, '임무분석에서 명시과업과 추정과업을 한 표에 써도 되나요?', '한 표에 쓰되 구분 칸을 두세요. 필수과업은 둘 중에서 고릅니다.', -40, null],
    [3, S, 3, '방책은 최소 몇 개를 만들어야 하나요?', null, null, null],
    [8, S, 6, '예비대 투입 결심 조건은 명령의 어느 항에 쓰나요?', '3항 실시의 작전개념에 쓰고, 세부는 협조지시에 둡니다.', -2 * DAY, -2 * DAY + 30],
    [5, S, 0, '공개 전에 상급부대 명령을 미리 볼 수 있나요?', null, null, null]
  ]) if (one('SELECT id FROM tasks WHERE id = ?', q[0]) && !has(q[0], q[3])) addQ(q);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  seedDemo({ many: process.argv.includes('--many'), only: process.argv.includes('--student') ? [8, 9, 10] : (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean).map(Number), student: process.argv.includes('--student') });
  await sampleAreas(); // 투명도가 있는 샘플 명령 (D-01) 의 작전지역 · 구역 (python — 트랜잭션 밖)
}
// --many: 과제 120개 더 · --only=7: 그 과제만 더함 · --student: 시연 학생 stu03 샘플만 더함 (D-04 · 작성 중 답안 · 질문)
