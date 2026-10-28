// 20자리 부호 번호(MIL-STD-2525D SIDC) 만들기·읽기 정본 (FP-083 W1).
//
// 순수 모듈 — import 없음. 백엔드 짝 = app/services/infra/sidc_code.py, 두 쪽이 같은 기대값
// __fixtures__/sidc_cases.json 으로 대조된다(sidcCode.test.ts · tests/test_sidc_code.py).
// 기존 이름은 그대로 산다: store/overlayEditor.ts `buildSidc` 는 이 함수의 재수출,
// lib/editor/symbols.ts `parseSidcParts` 는 `parseSidc` 위의 얇은 층.
//
// 자리(0부터): 0-1 버전 '10' | 2 문맥 '0' | 3 피아(3=아군·6=적·0=미상) | 4-5 심볼 세트 '10' |
// 6 상태 '0'(만들 때 늘 '0' — 옛 데이터 '1' 은 피아 아님) | 7 type_role(2·6=본부, 3·7=가짜 본부) |
// 8-9 제대 | 10-15 병과 entity | 16-19 수식자(복합 키 'entity:mod4' 의 mod4, 없으면 '0000')

export type Side = 'blue' | 'red'

// 지휘소 type_role — 계산 뜻은 진짜 본부 {2,6}, 그림·도면은 2525D 대로 가짜 본부 {3,7} 까지(결정 E3).
export const HQ_TYPE_ROLES: ReadonlySet<string> = new Set(['2', '6'])
export const DUMMY_HQ_TYPE_ROLES: ReadonlySet<string> = new Set(['3', '7'])

const SIDC_RE = /^\d{20}$/

// side: blue 가 아니면 적('6'). type_role(idx7): hq 면 '2', 아니면 typeRole(기본 '0').
// branch 는 6자리 또는 복합 키 'XXXXXX:YYYY' — 본코드는 10~15, 수식자는 16~19 자리.
// 백엔드와 달리 자리 길이가 틀려도 던지지 않는다(종전 동작 — 화면 입력 도중 값을 그대로 둔다).
export function buildSidc(side: Side, echelon: string, branch: string, hq = false, typeRole = '0'): string {
  const stdId = side === 'blue' ? '3' : '6'
  // status(idx6)는 '0' 고정 — 피아는 idx3 identity가 담당. 과거의 side 프록시
  // ('1'=적)는 milsymbol에서 적 부대 전체에 점선(anticipated)을 씌워 폐지.
  const status = '0'
  // type_role(idx7) — '2'=지휘소(Headquarters, milsymbol staff 렌더 + 백엔드 is_hq→CP 0).
  const role = hq ? '2' : typeRole
  const [branchCode, modifier] = branch.includes(':') ? branch.split(':') : [branch, '0000']
  return `100${stdId}10${status}${role}${echelon}${branchCode}${modifier}`
}

export interface SidcParts {
  raw: string
  stdId: string        // idx3
  side: Side | null    // idx3 만 본다 — 3=blue · 6=red · 그 밖 null
  status: string       // idx6 — 읽기만(옛 데이터 '1' 은 피아가 아니다)
  typeRole: string     // idx7
  echelon: string      // idx8-9
  entity: string       // idx10-15
  modifier: string     // idx16-19 ('0000' = 없음)
  branchKey: string    // 수식자가 있으면 'entity:mod4', 없으면 entity
}

// 20자리 숫자 SIDC 를 자리별로 읽는다. 아니면 null.
export function parseSidc(sidc: string | null | undefined): SidcParts | null {
  if (!sidc || !SIDC_RE.test(sidc)) return null
  const stdId = sidc[3]
  const entity = sidc.slice(10, 16)
  const modifier = sidc.slice(16, 20)
  return {
    raw: sidc,
    stdId,
    side: stdId === '3' ? 'blue' : stdId === '6' ? 'red' : null,
    status: sidc[6],
    typeRole: sidc[7],
    echelon: sidc.slice(8, 10),
    entity,
    modifier,
    branchKey: modifier !== '0000' ? `${entity}:${modifier}` : entity,
  }
}

// 지휘소 부호인가 — 계산(기본)은 진짜 본부 {2,6}, includeDummy 면 그림 뜻 {2,3,6,7}. 20자리 숫자가 아니면 false.
export function isHeadquarters(sidc: string | null | undefined, opts: { includeDummy?: boolean } = {}): boolean {
  const p = parseSidc(sidc)
  if (!p) return false
  return HQ_TYPE_ROLES.has(p.typeRole) || (!!opts.includeDummy && DUMMY_HQ_TYPE_ROLES.has(p.typeRole))
}
