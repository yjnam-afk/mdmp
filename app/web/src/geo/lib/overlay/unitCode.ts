// unit_code 자동 생성 — 라이브 편성 테이블의 binding 키.
// 편집기는 SIDC 코드(echelon 2자리 / branch 6자리)를 들고 있고,
// forces_live_*.yaml 은 사람이 읽는 짧은 토큰(INF/BN ...)을 쓴다.
// 아래 역맵은 unitOptions.ts 의 ECHELON_CODES / BRANCH_CODES 를 전부 커버하며,
// app/services/infra/unit_classification.py 의 forward 맵을 미러한다.
// 정합은 tests/test_invariants.py(TestFrontendSidcMirror)가 강제한다.

const FORMATION = '2' // 기존 forces corpus(B2/R2) 정합. unit_code 는 편집 가능.

export const SIDC_ECHELON_TO_TOKEN: Record<string, string> = {
  '12': 'SQD', // 분대
  '13': 'SEC', // 반
  '14': 'PLT', // 소대
  '15': 'CO',  // 중대
  '19': 'DAE', // 대 (한국군 커스텀 — 'DT'는 파견대(/^\d*DT$/)와 충돌해 불가)
  '16': 'BN',  // 대대
  '17': 'RGT', // 연대
  '18': 'BDE', // 여단
  '21': 'DIV', // 사단
  '22': 'CORPS', // 군단
}

export const SIDC_BRANCH_TO_TOKEN: Record<string, string> = {
  '121100': 'INF',   // 보병
  '120500': 'TK',    // 기갑
  '121300': 'RCN',   // 정찰
  '120400': 'AT',    // 대전차
  '130300': 'ARTY',  // 포병
  '130800': 'MOR',   // 박격포병
  '130802': 'WMOR',  // 차량화 박격포
  '130300:4151': 'WMLRS', // 차량화 다연장로켓
  '130300:0051': 'WARTY', // 차량화 포병
  '140700': 'ENG',   // 공병
  '140700:0900': 'CENG', // 전투공병
  '163400': 'SUST',  // 보급
  '111000': 'SIG',   // 통신
  '151000': 'MI',    // 정보
  '163600': 'TRANS', // 수송
  '130301': 'SPA',   // 자주포
  '130300:4100': 'MLRS',  // 다연장로켓포
  '121900': 'UAV',   // 드론
  '150504': 'EA',    // 전자전공격
  '150500': 'ES',    // 전자전지원
  '990200': 'TOD',   // 열상장비
  '990300': 'GSR',   // 지상감시레이더
  '990400': 'TG',    // 기동타격
  '990600': 'UAVT',  // UAV
  '990100': 'TACP',  // 전술항공통제
  '121700': 'SF',    // 특수
  '990500': 'MR',    // 군사정찰
  '990700': 'UNK',   // 미상
  '990800': 'ROBOT', // 로봇
  '990900': 'ADRN',  // 공격드론
  '991000': 'MG',    // 기관총
  '991100': 'AC',    // 기관포
  '992100': 'LI',    // 경보병 (커스텀, 2026-09-03)
  '992000': 'ADR',   // 포병종심정찰대 (커스텀, 2026-09-03)
  '992300': 'MRL',   // 방사포 (커스텀, 2026-09-15)
  '130100': 'GUN',   // 방공
  '130101': 'ADG',   // 대공화기
  '120600': 'AVN',   // 항공
  '120600:0300': 'ATK',   // 공격헬기
  '140100': 'NBC',   // 화생방
  '141200': 'MP',    // 헌병
  '160600': 'CSS',   // 전투근무지원
  '161100': 'MNT',   // 정비
  '161300': 'MED',   // 의무
  // 아래 10종은 백엔드가 이미 분류하던 병과인데 편집기 드롭다운에만 없었다.
  // 토큰 값은 unit_classification.py:_BRANCH_RULES 의 패턴을 그대로 미러한다 —
  // classify_unit 이 unit_code 에서 이 토큰을 정규식으로 되읽으므로, 새 값을
  // 지어내면 백엔드가 보병(BRANCH_INFANTRY)으로 조용히 폴백한다.
  '110200': 'CIV',   // 민사 (\.CIV\.)
  '110600': 'PSY',   // 심리전 (\.PSY\.)
  '121102': 'MEC',   // 기보 (\.MEC\.)
  '140200': 'CS',    // 전투지원 (\.CS\.)
  '140700:0600': 'FB',  // 도하 (\.FB\. — 대안 PB=부교)
  '141700': 'GD',    // 경비 (\.GD\. — 대안 GUD)
  '160400': 'AMMO',  // 탄약 (\.AMMO\. — 대안 ATP/ASP=탄약보급소)
  '160900': 'LAB',   // 근로 (\.LAB\.)
  '161300:7500': 'AMB', // 의무후송 (\.AMB\.)
  '163200': 'REPL',  // 보충 (\.REPL\.)
}

export function echelonToken(sidc: string): string {
  return SIDC_ECHELON_TO_TOKEN[sidc.slice(8, 10)] ?? 'DET'
}

export function branchToken(sidc: string): string {
  const branch = sidc.slice(10, 16)
  const modifier = sidc.slice(16, 20)
  if (modifier !== '0000') {
    const composite = `${branch}:${modifier}`
    if (SIDC_BRANCH_TO_TOKEN[composite]) return SIDC_BRANCH_TO_TOKEN[composite]
  }
  const tok = SIDC_BRANCH_TO_TOKEN[branch]
  if (tok) return tok
  // 커스텀 대역(부호 라이브러리 등록 99xxxx) — INF 폴백은 LLM·분류기가 보병으로
  // "오해"하게 만든다. 자기서술 토큰 C+코드로 내보내면 백엔드 번역(_labels)이
  // 등록부 name_ko 로 풀고, 분류기(classify_unit)는 미지 토큰 폴백에 머문다(오인 없음).
  if (/^99\d{4}$/.test(branch)) return `C${branch}`
  return 'INF'
}

// 심볼(side/echelon/branch)이 바뀌면 부대코드의 토큰을 새 심볼에 맞춰 재기록한다.
// formation 자리는 보존, 카운터(N)는 유지하되 existingCodes 와 충돌하면 증가시킨다
// (generateUnitCode 와 동일한 충돌 회피). 자동 생성 규칙
// (`{SIDE}{FORM}.{BRANCH}.{N}{ECH}` — SIDE=[BR], FORM=숫자)에 들어맞는 코드만 갱신하고,
// 사용자가 손으로 바꾼 비정형 코드는 그대로 둔다.
const BRANCH_TOKENS = new Set(Object.values(SIDC_BRANCH_TO_TOKEN))
// 커스텀 부호 토큰(branchToken 의 C+99xxxx)도 자동 생성 규칙의 일부다 — resync 대상.
const isBranchToken = (t: string) => BRANCH_TOKENS.has(t) || /^C99\d{4}$/.test(t)

export function resyncUnitCode(
  code: string,
  side: 'blue' | 'red',
  sidc: string,
  existingCodes: string[] = [],
): string {
  const segs = code.split('.')
  if (segs.length !== 3) return code
  const tail = segs[2].match(/^(\d+)([A-Z]+)$/) // 카운터 + 제대 토큰
  if (!/^[BR]\d+$/.test(segs[0]) || !isBranchToken(segs[1]) || !tail) return code
  const prefix = `${side === 'blue' ? 'B' : 'R'}${segs[0].slice(1)}.${branchToken(sidc)}.`
  const ech = echelonToken(sidc)
  const taken = new Set(existingCodes)
  let n = Number(tail[1])
  while (taken.has(`${prefix}${n}${ech}`)) n++
  return `${prefix}${n}${ech}`
}

// `{SIDE}{FORM}.{BRANCH}.{N}{ECH}` — N 은 같은 (side, branch) 접두 내 증가 카운터.
// existingCodes 중 동일 접두를 세어 충돌 없는 다음 번호를 부여한다.
export function generateUnitCode(
  side: 'blue' | 'red',
  sidc: string,
  existingCodes: string[],
): string {
  const sidePrefix = side === 'blue' ? 'B' : 'R'
  const br = branchToken(sidc)
  const ech = echelonToken(sidc)
  const prefix = `${sidePrefix}${FORMATION}.${br}.`
  const taken = new Set(existingCodes)
  let n = 1
  while (taken.has(`${prefix}${n}${ech}`)) n++
  return `${prefix}${n}${ech}`
}
