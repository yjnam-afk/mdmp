// 커스텀 부호(부호 라이브러리 등록분) → 병과 선택지 공급.
//
// BRANCH_CODES(하드코딩 병과 목록)는 백엔드 sidc_reference 와의 미러 불변식
// (tests/test_invariants.py TestFrontendSidcMirror)이 리터럴을 정적으로 검사하므로
// 런타임 등록 코드를 거기에 넣을 수 없다 — 등록부(DB)가 소스인 **별도 목록**으로
// 팔레트 커스텀 섹션과 병과 select(optgroup)에 합류한다. 라벨은 등록부 name_ko
// 직접 사용(/labels/units 도 등록분을 내지만 앱 기동 때 1회만 받아 등록 직후엔 없다).
//
// 시드 99대역 11종(990100..991100)은 이미 BRANCH_CODES 에 있어 중복 노출을 막으려
// 제외한다. 복합 키('entity:mod4')·비활성·unit 외 카테고리도 제외.
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { listSymbolsWithSpec, type SymbolListItem } from '@geo/api/symbols'
import { BRANCH_CODES } from '@geo/lib/overlay/unitOptions'

export interface CustomBranchOption { code: string; label: string; label_en?: string | null }

export function toCustomBranchOptions(
  items: SymbolListItem[], excludeCodes: Iterable<string>,
): CustomBranchOption[] {
  const excl = new Set(excludeCodes)
  return items
    .filter(s => s.custom && s.enabled && s.category === 'unit'
      && /^99\d{4}$/.test(s.code) && !excl.has(s.code))
    .map(s => ({ code: s.code, label: s.name_ko ?? s.code, label_en: s.name_en }))
}

/** 부호 명부 1회 fetch(라이브러리 화면과 같은 캐시 키 — 등록 직후 invalidate 가 여기도 미친다). */
export function useSymbolRoster(): { symbols: SymbolListItem[]; customOptions: CustomBranchOption[] } {
  const { data: symbols = [] } = useQuery({
    queryKey: ['symbols', 'spec'], queryFn: listSymbolsWithSpec, staleTime: Infinity,
  })
  const customOptions = useMemo(() => toCustomBranchOptions(symbols, BRANCH_CODES), [symbols])
  return { symbols, customOptions }
}
