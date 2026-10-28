// 부호 번호의 계산 뜻 — `/labels/units` 의 meaning(병과 단어·기동성·효과도 병종·성격 표지)과 sensors(센서 규격)를
// 받아 두는 저장소와 동기 조회 (FP-083 W4b, 설계 docs/architecture/sidc-design.md §2 원칙 5). 제대 표(echelons —
// 서열)도 여기 둔다(FP-088 W1); 서열 비교는 lib/overlay/echelonRank 가 이 표를 읽는다.
//
// 프론트는 뜻의 사본을 갖지 않는다 — 정본은 서버 명부(symbol_meanings, 시드 json 이 채움). 받기는 api/labels.ts
// `fetchUnitLabels` 가 성공할 때 여기 꽂는다(앱 기동 때 main.tsx 가 한 번, 화면들이 useUnitOptions 로 다시 — 캐시).
// 아직 못 받았으면 '모름': 뜻 없음 · 기동성 foot(최소 제한) · 표지 없음 · 센서 규격 없음.
// 조회 순서는 백엔드 `unit_classification.code_meaning` 과 같다 — 20자리면 복합 키('entity:mod4') 행 먼저, 없으면 entity.

import type { SensorSpec, UnitLabels } from '@geo/api/labels'
import type { SymbolMeaning } from '@geo/api/symbols'
import { parseSidc } from './sidcCode'

// 백엔드 MOBILITY_* 와 같은 어휘 — 단 서버의 'infantry'(도보)를 화면에선 'foot' 로 부른다.
export type Mobility = 'tracked' | 'wheeled' | 'foot' | 'uav'

let meanings: Record<string, SymbolMeaning> = {}
let sensors: Record<string, SensorSpec> = {}
let echelonRankByCode: Record<string, number> | null = null
let loaded = false

/** 받은 라벨 표를 꽂는다(null = 비우기 → '모름'). api/labels.ts 가 부르고, 테스트는 기대값 파일로 부른다. */
export function setUnitMeanings(labels: Pick<UnitLabels, 'meaning' | 'sensors' | 'echelons'> | null): void {
  meanings = labels?.meaning ?? {}
  sensors = labels?.sensors ?? {}
  echelonRankByCode = labels?.echelons?.length ? Object.fromEntries(labels.echelons.map((e) => [e.code, e.rank])) : null
  loaded = !!labels
}

/** 받은 제대 서열표(코드 → rank) — 못 받았으면(옛 서버 포함) null. 비교는 lib/overlay/echelonRank 로. */
export function echelonRanks(): Readonly<Record<string, number>> | null {
  return echelonRankByCode
}

/** 뜻을 받았나 — 받기 전 결과를 붙잡아 두는 캐시(사격 일정 등)가 이걸 보고 담지 않는다. */
export function unitMeaningsLoaded(): boolean {
  return loaded
}

const CODE_RE = /^\d{6}(?::\d{4})?$/

// 20자리 SIDC 또는 부호 번호('entity'·'entity:mod4') → 찾을 키(복합 키 먼저, entity 다음). 둘 다 아니면 빈 목록.
function keysOf(sidcOrCode: string | null | undefined): string[] {
  const p = parseSidc(sidcOrCode)
  if (p) return p.branchKey === p.entity ? [p.entity] : [p.branchKey, p.entity]
  if (!sidcOrCode || !CODE_RE.test(sidcOrCode)) return []
  const entity = sidcOrCode.split(':')[0]
  return entity === sidcOrCode ? [entity] : [sidcOrCode, entity]
}

/** 부호의 계산 뜻 — 없으면 null('모름'). */
export function meaningOf(sidcOrCode: string | null | undefined): SymbolMeaning | null {
  for (const k of keysOf(sidcOrCode)) {
    const m = meanings[k]
    if (m) return m
  }
  return null
}

/** 기동성 — 뜻이 없으면 foot(최소 제한: 과잉 차단 방지). */
export function mobilityOf(sidcOrCode: string | null | undefined): Mobility {
  const mob = meaningOf(sidcOrCode)?.mobility
  return !mob || mob === 'infantry' ? 'foot' : mob
}

/** 성격 표지(artillery·maneuver·sensor·infiltration·fire_kind:mortar …)를 가졌나. */
export function hasTrait(sidcOrCode: string | null | undefined, trait: string): boolean {
  return !!meaningOf(sidcOrCode)?.traits.includes(trait)
}

/** 그 표지를 가진 부호 번호들(복합 키 행 포함). */
export function codesWithTrait(trait: string): Set<string> {
  return new Set(Object.keys(meanings).filter((c) => meanings[c].traits.includes(trait)))
}

/** 센서 규격(높이·관측거리) — 규격 표는 entity 로 찾는다. 없으면 null. */
export function sensorSpec(sidcOrCode: string | null | undefined): SensorSpec | null {
  const entity = keysOf(sidcOrCode).at(-1)
  return (entity && sensors[entity]) || null
}
