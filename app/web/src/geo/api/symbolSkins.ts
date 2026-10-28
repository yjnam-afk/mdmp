// 부대 그림 표시 스킨 API — 백엔드 /api/symbol-skins (app/routers/symbol_skins.py, FP-056).
//
// 그림 묶음(set) 여럿 중 '사용 중'(active) 하나를 화면이 그린다. 줄 열쇠는
// key_kind='branch'(6자리 병종 코드)·'unit_code'(부대 코드 예외 줄)·'obstacle'(장애물 종류, FP-059 W13) × side(blue/red).
// 예외 줄의 has_image=false = "이 부대는 표준 부호로 둔다".
// 소비처: lib/sidc/symbolSkin.ts(화면 — getActiveSymbolSkin 하나만), components/symbols/SymbolSkinPanel.tsx,
// pages/AdminSettings.tsx(켜기).

import { api, apiJson } from './client'

export type SkinKeyKind = 'branch' | 'unit_code' | 'obstacle'
export type SkinSide = 'blue' | 'red'

export interface SymbolSkinSet {
  id: number
  name: string
  active: boolean
  item_count: number
  updated_at: string
}

export interface SymbolSkinItem {
  key_kind: SkinKeyKind
  key: string
  side: SkinSide
  has_image: boolean
  content_type: string | null
  updated_at: string
}

export interface ActiveSymbolSkin {
  set: { id: number; name: string } | null
  items: { key_kind: SkinKeyKind; key: string; side: SkinSide; has_image: boolean; image_url: string | null }[]
}

const BASE = '/api/symbol-skins'
const itemPath = (setId: number, kind: SkinKeyKind, key: string, side: SkinSide) =>
  `${BASE}/${setId}/items/${kind}/${encodeURIComponent(key)}/${side}`

/** 그림 바이트 주소 — 표 썸네일용. v 는 그림을 바꿀 때 브라우저 캐시를 넘긴다. */
export const skinImageUrl = (setId: number, kind: SkinKeyKind, key: string, side: SkinSide, v?: string) =>
  `${itemPath(setId, kind, key, side)}/image${v ? `?v=${encodeURIComponent(v)}` : ''}`

export const getActiveSymbolSkin = () => api<ActiveSymbolSkin>(`${BASE}/active`)

export const listSymbolSkinSets = () => api<SymbolSkinSet[]>(BASE)

export const createSymbolSkinSet = (name: string) =>
  apiJson<SymbolSkinSet>(BASE, { method: 'POST', body: { name } })

export const patchSymbolSkinSet = (id: number, body: { name?: string; active?: boolean }) =>
  apiJson<SymbolSkinSet>(`${BASE}/${id}`, { method: 'PATCH', body })

export const deleteSymbolSkinSet = (id: number) => api<{ status: string }>(`${BASE}/${id}`, { method: 'DELETE' })

export const listSymbolSkinItems = (setId: number) => api<SymbolSkinItem[]>(`${BASE}/${setId}/items`)

/** 그림 올리기(PNG·SVG, 2 MB 이하) — 같은 열쇠는 덮어쓴다. 413 크기 초과 · 415 형식. */
export const uploadSymbolSkinImage = (setId: number, kind: SkinKeyKind, key: string, side: SkinSide, file: File) => {
  const form = new FormData()
  form.append('file', file)
  return api<SymbolSkinItem>(itemPath(setId, kind, key, side), { method: 'PUT', body: form })
}

/** 그림 없는 예외 줄 — 이 열쇠는 표준 부호로 둔다(같은 열쇠의 그림은 지워진다). */
export const setSymbolSkinNone = (setId: number, kind: SkinKeyKind, key: string, side: SkinSide) =>
  api<SymbolSkinItem>(`${itemPath(setId, kind, key, side)}/none`, { method: 'PUT' })

export const deleteSymbolSkinItem = (setId: number, kind: SkinKeyKind, key: string, side: SkinSide) =>
  api<{ status: string }>(itemPath(setId, kind, key, side), { method: 'DELETE' })
