// 부호 명부 API — 백엔드 GET/POST/PATCH/DELETE /api/symbols · POST /api/symbols/import (app/routers/symbols.py).
//
// include=spec 이면 목록 항목에 spec(현재 revision 의 milsymbol draw 명령 배열,
// 표준 부호는 null)이 동봉된다. 소비처: lib/sidc/iconBridge.ts, pages/SymbolLibrary.tsx.
// 쓰기 규칙(등록부 계약): 수정은 항상 새 revision(append-only), 삭제는 soft
// (enabled=false, 재활성화 API 없음), 표준(custom=false) 부호는 불가침(403).

import { api, apiJson } from './client'

// 부대 부호의 계산 뜻(symbol_meanings, FP-083 W2) — 없으면(null) 계산에서 '모름'.
export type SymbolMobility = 'tracked' | 'wheeled' | 'infantry' | 'uav'

export interface SymbolMeaning {
  branch: string // 계산 단어(armor·artillery·…) — /labels/units 의 branch_words 키
  mobility: SymbolMobility
  enemy_type: string | null // 효과도 병종 — 없으면 효과도에서 빠짐
  traits: string[] // 성격 표지(symbol_traits)
}

// 등록·수정 때 고르는 뜻 — 병과만 필수. 빠진 칸은 서버가 그 병과 단어의 지금 뜻으로 채운다.
export interface SymbolMeaningInput {
  branch: string
  mobility?: SymbolMobility
}

export interface SymbolListItem {
  code: string // 6자리 entity 또는 복합 'entity:mod4'
  name_ko: string | null
  name_en: string | null
  category: string
  render_source: string
  custom: boolean
  enabled: boolean
  current_version: number | null
  standard_ref: string | null
  hierarchy: string | null
  remarks: string | null
  external_code?: string | null // 바깥 목록의 코드(FP-079, 마이그 143 — 그 전 서버 응답엔 없음)
  spec: Record<string, unknown>[] | null
  meaning?: SymbolMeaning | null // 부대 부호의 계산 뜻(FP-083 W2 — 그 전 서버 응답엔 없음)
}

export const listSymbolsWithSpec = () => api<SymbolListItem[]>('/api/symbols?include=spec')

// spec 없는 경량 목록 — 이름(name_ko/name_en) 조회용 (도구 팔레트 영문 병기).
export const listSymbols = () => api<SymbolListItem[]>('/api/symbols')

// 특정 revision 의 옛 spec — spec_rev {code, version} pin 렌더용 (Phase 2 단계 7).
export interface SymbolRevision {
  version: number
  spec: Record<string, unknown>[] | null
  note: string | null
  created_at: string
}

export const getSymbolRevision = (code: string, version: number) =>
  api<SymbolRevision>(`/api/symbols/${encodeURIComponent(code)}/revisions/${version}`)

// ── 쓰기 — 부호 라이브러리 화면용 ────────────────────────────────────────────
// 오류 계약: 409 코드 충돌(SymbolExists)·번호대 소진, 422 spec 검증 실패(detail=목록)·
// 고른 번호가 런타임 대역 밖, 403 표준 부호 수정 시도(SymbolImmutable). ApiError.status 로 분기한다.

export interface SymbolCreateRequest {
  code?: string // 빼면 서버가 런타임 대역(995000~998990, 10 간격)에서 매긴다 — 응답의 code 를 쓴다
  name_ko: string
  spec: Record<string, unknown>[]
  category?: string // 기본 'unit'
  remarks?: string | null // 등록 시에만 — PATCH 로는 못 바꾼다
  note?: string | null // revision v1 비고
  external_code?: string | null
  meaning?: SymbolMeaningInput // 안 보내면 뜻 없음 = 계산에서 '모름'
}

export const createSymbol = (body: SymbolCreateRequest) =>
  apiJson<SymbolListItem>('/api/symbols', { method: 'POST', body })

export interface SymbolUpdateRequest {
  spec: Record<string, unknown>[]
  name_ko?: string | null
  note?: string | null // 개정 사유
  meaning?: SymbolMeaningInput // 보내면 뜻을 바꾼다(그림 revision 과 별개)
}

export const updateSymbol = (code: string, body: SymbolUpdateRequest) =>
  apiJson<SymbolListItem>(`/api/symbols/${encodeURIComponent(code)}`, { method: 'PATCH', body })

// soft delete — enabled=false 만. 재활성화 API 는 없다(등록부 규칙).
export const deactivateSymbol = (code: string) =>
  api<{ ok: boolean }>(`/api/symbols/${encodeURIComponent(code)}`, { method: 'DELETE' })

// ── 일괄 가져오기 — POST /api/symbols/import (FP-079 W0c) ──────────────────────
// 줄마다 이미 있나 찾고(바깥 코드 → 번호 → 이름) 새 것만 등록한다. dry_run=true 면 아무것도 안 쓰고
// 결과표만(새 줄 code 는 예정 번호). 줄 하나가 틀려도 요청은 받고 그 줄만 rejected + reason.

export interface SymbolImportRow {
  name_ko?: string
  spec?: unknown // draw 명령 배열 — text 와 둘 중 하나
  text?: string // 짧은 글자 — "새 부호" 화면과 같은 글자 그림(makeTextSpec)
  code?: string // 없으면 서버가 매긴다
  external_code?: string
  remarks?: string
}

export type SymbolImportStatus = 'new' | 'exists' | 'spec_differs' | 'rejected'

export interface SymbolImportResult {
  index: number // 보낸 rows 의 0-기준 순번
  status: SymbolImportStatus
  code: string | null
  reason: string | null
}

export interface SymbolImportResponse {
  dry_run: boolean
  counts: Record<SymbolImportStatus, number>
  rows: SymbolImportResult[]
}

export const importSymbols = (rows: SymbolImportRow[], dryRun: boolean) =>
  apiJson<SymbolImportResponse>('/api/symbols/import', { method: 'POST', body: { rows, dry_run: dryRun } })
