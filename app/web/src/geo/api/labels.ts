// SIDC → 한글 라벨 fetch + 모듈 캐시.
// 백엔드 GET /labels/units 는 앱 라이프타임 1회만 호출(성공했을 때. 실패는 다음 호출이 재시도).
//
// NOTE: UnitLabels 타입은 백엔드 재기동 후 `scripts/generate-api-types.sh` 로
// types.ts 가 재생성되면 `components["schemas"]["UnitLabels"]` 로 교체 가능.

import { api } from './client'
import type { SymbolMeaning } from './symbols'
import { setUnitMeanings } from '@geo/lib/sidc/meaning'

// 관측 센서 부호의 규격 — 백엔드 정본 infra/sensors.OBSERVER_SPECS (FP-083 W4b).
export interface SensorSpec {
  agl_m: number    // 센서 높이(m)
  range_m: number  // 관측거리(m)
}

// 제대 표 한 행 — 백엔드 시드 `echelons` 절(FP-088 W1). 배열 순서 = 서열 순서, rank 클수록 상급.
export interface EchelonRow {
  code: string     // SIDC 제대 코드('15')
  word: string     // 계산 단어('company')
  name_ko: string  // 한글 이름('중대')
  rank: number     // 서열 — '대'(19)는 중대(15)와 대대(16) 사이
}

export interface UnitLabels {
  echelon: Record<string, string>
  echelons?: EchelonRow[] // 제대 표(서열 포함) — 서열 비교는 lib/overlay/echelonRank
  branch: Record<string, string>
  meaning?: Record<string, SymbolMeaning> // 부대 부호 → 계산 뜻(FP-083 W2)
  branch_words?: Record<string, string> // 계산 단어 → 그 단어로 굽는 부호 — 뜻 고르기 목록
  sensors?: Record<string, SensorSpec> // 관측 센서 부호(entity) → 규격(FP-083 W4b)
}

let _cache: UnitLabels | null = null
let _inflight: Promise<UnitLabels> | null = null

export async function fetchUnitLabels(): Promise<UnitLabels> {
  if (_cache) return _cache
  if (_inflight) return _inflight
  // 성공만 캐시한다. 종전엔 실패해도 거절된 promise 가 _inflight 에 남아, 이후 모든
  // 호출(react-query 재시도·창 포커스 재조회 포함)이 같은 거절을 즉시 돌려받았다 —
  // 백엔드가 잠깐 못 뜬 새 라벨을 못 받으면 그 탭이 죽을 때까지 회복하지 못했고,
  // 병과 드롭다운이 한글 대신 코드('130800')로 굳었다(useUnitOptions 의 코드 폴백).
  // MDMP port: the MDMP server may answer [] or a partial table — fall back to built-in Korean labels
  // (and to them as well when the call fails) so the unit palette always has names.
  _inflight = api<unknown>('/labels/units')
    .catch(() => null)
    .then(raw => normalizeUnitLabels(raw))
    .then(d => { _cache = d; setUnitMeanings(d); return d })   // 부호 뜻 저장소(lib/sidc/meaning)에도 꽂는다
    .finally(() => { _inflight = null })
  return _inflight
}

// ── MDMP port: built-in fallback labels (codes = lib/overlay/unitOptions ECHELON_CODES/BRANCH_CODES) ──
const FALLBACK_ECHELON: Record<string, string> = { '12': '분대', '13': '반', '14': '소대', '15': '중대', '19': '대', '16': '대대', '17': '연대', '18': '여단', '21': '사단', '22': '군단' }
const FALLBACK_BRANCH: Record<string, string> = {
  '121100': '보병', '121102': '기보', '120500': '기갑', '121300': '정찰', '120400': '대전차', '130300': '포병', '130301': '자주포',
  '130300:4100': '다연장로켓포', '130800': '박격포병', '130802': '차량화 박격포', '130300:4151': '차량화 다연장로켓', '130300:0051': '차량화 포병',
  '111000': '통신', '110200': '민사', '110600': '심리전', '151000': '정보', '140700': '공병', '140700:0900': '전투공병', '140700:0600': '도하',
  '163400': '보급', '160400': '탄약', '163200': '보충', '163600': '수송', '121900': '드론', '150504': '전자전공격', '150500': '전자전지원',
  '990200': '열상장비', '990300': '지상감시레이더', '990100': '전술항공통제', '990400': '기동타격', '990600': 'UAV', '990500': '군사정찰',
  '990700': '미상', '990800': '로봇', '990900': '공격드론', '991000': '기관총', '991100': '기관포', '992100': '경보병', '992000': '포병종심정찰대',
  '992300': '방사포', '130100': '방공', '130101': '대공화기', '120600': '항공', '120600:0300': '공격헬기', '140100': '화생방', '140200': '전투지원',
  '141200': '헌병', '141700': '경비', '160600': '전투근무지원', '160900': '근로', '161100': '정비', '161300': '의무', '161300:7500': '의무후송', '121700': '특수',
}

function normalizeUnitLabels(raw: unknown): UnitLabels {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Partial<UnitLabels> : {}
  return {
    ...r,
    echelon: { ...FALLBACK_ECHELON, ...(r.echelon ?? {}) },
    branch: { ...FALLBACK_BRANCH, ...(r.branch ?? {}) },
  }
}
