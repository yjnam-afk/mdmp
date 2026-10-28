// 단대호(부대 번호) 유도 — 2525D 텍스트 amplifier 세 자리 중 T(자기 번호)·M(상급부대).
//
// 규칙(교리 표기): 부호 왼쪽 T = 자기 번호, 아래 오른쪽 M = 상급부대(위→아래 하이픈).
// 상급 사슬은 **대대까지**만 센다 — 연대·여단·사단은 단대호에 넣지 않는다.
// 번호는 라벨 선두 숫자만 뽑는다('제1대대'·'1보병대대' 모두 1). 숫자 없는 라벨
// (본부중대·박격포중대)은 그 자리를 비운다 — 없는 번호를 지어내지 않는다.
// F(증편/감편)는 운용자가 직접 넣는 값이라 여기서 유도하지 않는다.

import type { UnitAmplifiers } from '@geo/lib/sidc/milsymbolAdapter'
import type { OverlayShape } from './types'

export interface UnitDesignation {
  designation?: string
  higher_formation?: string
}

// 선두 숫자 — '제' 접두와 앞뒤 공백을 건너뛴다.
const LEAD_NUM = /^\s*제?\s*(\d+)/

// 제대 접미로 끝나는 토큰만 사슬에 넣는다('대'는 한국군 커스텀 제대).
const ECHELON_SUFFIX = /(대대|중대|소대|분대|대)$/
// 대대 위(연대·여단·사단)는 버린다 — '연대'가 '대'로 끝나 위 판정에 걸리는 것을 막는다.
const ABOVE_BN_SUFFIX = /(연대|여단|사단)$/

function leadNum(label: string): string | undefined {
  const m = LEAD_NUM.exec(label)
  return m ? m[1] : undefined
}

/**
 * `[상급…, 자기]` 순 라벨 사슬 → 선두 숫자만 뽑아 T·M. 자기 라벨에 숫자가 없으면
 * designation 을 생략하고, 숫자 없는 상급은 건너뛴다. 상급이 하나도 없으면
 * higher_formation 을 생략한다.
 */
export function designationFromChain(labels: string[]): UnitDesignation {
  if (labels.length === 0) return {}
  const self = leadNum(labels[labels.length - 1])
  const higher = labels.slice(0, -1).map(leadNum).filter((n): n is string => !!n)
  return {
    ...(self ? { designation: self } : {}),
    ...(higher.length ? { higher_formation: higher.join('-') } : {}),
  }
}

/** "1대대 1중대 1소대" 같은 부대명 → 공백 분리 후 제대 접미 토큰만 취해 사슬로 본다. */
export function designationFromName(name: string): UnitDesignation {
  const tokens = name.split(/\s+/).filter(t => t && ECHELON_SUFFIX.test(t) && !ABOVE_BN_SUFFIX.test(t))
  return designationFromChain(tokens)
}

/** 단대호 필드 — 부대 도형과 문서 인라인 부호(osym)가 같은 이름으로 든다. left_text 는 왼쪽 위 자유 글(임무·명칭). */
export interface UnitAmplifierFields extends UnitDesignation {
  reinforced_reduced?: string
  left_text?: string
  note?: string
}

/** 필드 → milsymbol 옵션. 전부 비면 undefined(옵션 자체를 안 넘겨 종전 렌더). */
export function amplifiersFromFields(f: UnitAmplifierFields): UnitAmplifiers | undefined {
  const amp: UnitAmplifiers = {
    ...(f.designation ? { uniqueDesignation: f.designation } : {}),
    ...(f.reinforced_reduced ? { reinforcedReduced: f.reinforced_reduced } : {}),
    ...(f.higher_formation ? { higherFormation: f.higher_formation } : {}),
    ...(f.left_text ? { leftText: f.left_text } : {}),
    ...(f.note ? { note: f.note } : {}),
  }
  return Object.keys(amp).length ? amp : undefined
}

/** 부대 도형의 세 필드 → milsymbol 옵션. unit 이 아니거나 셋 다 비면 undefined. */
export function amplifiersOf(shape: OverlayShape): UnitAmplifiers | undefined {
  if (shape.type !== 'unit') return undefined
  return amplifiersFromFields(shape)
}

/**
 * 부대를 사람에게 보여 줄 때 쓰는 이름 — 단대호 우선, 없으면 이름, 그것도 없으면 fallback.
 *
 * 운용자가 적상황도의 부대 이름을 단대호("1-1"·"1")로만 쓰기로 했다(2026-09-15). 방책 카드·
 * 과업편성 표·고스트 라벨이 같은 규약을 써야 같은 부대가 화면마다 다른 이름으로 안 불린다.
 * 백엔드 정본은 `app/services/infra/unit_label.py` 이고 이 함수가 그 프론트 짝이다.
 *
 * **표시 전용이다.** 단대호는 자유 텍스트라 비거나 겹칠 수 있어 비교·조인 키로 쓰지 않는다 —
 * 그건 종전대로 `unit_uid` 다.
 */
export function unitLabel(rec: { designation?: string | null; name?: string | null } | null | undefined,
                          fallback = ''): string {
  return rec?.designation?.trim() || rec?.name?.trim() || fallback
}
