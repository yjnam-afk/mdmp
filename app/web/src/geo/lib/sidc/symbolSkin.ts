// 부대 그림 표시 스킨 — 사용 중 그림 묶음을 받아 그림을 미리 읽어 둔다 (FP-056 W2).
//
// 그리기 입구(lib/editor/symbols.ts:drawMilitarySymbol)가 매 프레임 resolveSkinImage 로 묻는다.
// 그림이 준비돼 있으면 부호 대신 그림을 그리고, 아니면(로드 전·실패·그림 없음) null —
// 호출측은 기존 부호 경로 그대로 간다. 편제·부호 명부·분류는 읽지도 쓰지도 않는다
// (분석 산출물 불변 — FP-056 3절 지표 1). 이 모듈이 아는 것은 SIDC 의 6자리 병종 코드 조각과 부대 코드뿐이다.
//
// 열쇠 순서: 부대 코드 예외 줄(있으면 그것 — 그림 없음이면 표준 부호) → 6자리 병종 줄 → 없으면 null.
// 첫 필요 시점에 GET /api/symbol-skins/active 1회, 실패 시 10초 백오프(iconBridge.ensureIconBridge 와 같은 이유 —
// 호출측이 60fps 루프라 즉시 재시도는 매 프레임 재fetch). 설정 화면은 refreshSymbolSkin 으로 다시 받는다.

import { getActiveSymbolSkin, type ActiveSymbolSkin } from '@geo/api/symbolSkins'

const RETRY_INTERVAL_MS = 10_000

interface SkinEntry {
  img: HTMLImageElement | null // null = 그림 없는 예외 줄(표준 부호로 둔다)
  ready: boolean
}

let byUnit = new Map<string, SkinEntry>() // `${unit_code}|${side}`
let byBranch = new Map<string, SkinEntry>() // `${branch6 | entity:mod4}|${side}`
let byObstacle = new Map<string, SkinEntry>() // `${obstacle key}|${side}` — 녹화 재생 장애물(FP-059 W13)
const imageByUrl = new Map<string, SkinEntry>() // 같은 그림 주소는 다시 읽지 않는다(?v= 가 바뀌면 새 주소)
let loaded = false
let loading = false
let nextRetryAt = 0
let warned = false

function entryFor(url: string | null): SkinEntry {
  if (!url) return { img: null, ready: false }
  const hit = imageByUrl.get(url)
  if (hit) return hit
  const entry: SkinEntry = { img: null, ready: false }
  if (typeof Image !== 'undefined') {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => { entry.ready = true }
    img.onerror = () => { imageByUrl.delete(url) } // 실패는 영구 폴백(표준 부호) — 다음 refresh 에서 다시 시도
    img.src = url
    entry.img = img
  }
  imageByUrl.set(url, entry)
  return entry
}

function apply(skin: ActiveSymbolSkin): void {
  const unit = new Map<string, SkinEntry>()
  const branch = new Map<string, SkinEntry>()
  const obstacle = new Map<string, SkinEntry>()
  for (const it of skin.set ? skin.items : []) {
    const entry = entryFor(it.has_image ? it.image_url : null)
    ;(it.key_kind === 'unit_code' ? unit : it.key_kind === 'obstacle' ? obstacle : branch).set(`${it.key}|${it.side}`, entry)
  }
  byUnit = unit
  byBranch = branch
  byObstacle = obstacle
  loaded = true
}

/** 첫 필요 시점에 호출 — 사용 중 묶음 fetch 를 1회 시작한다(실패는 10초 백오프). */
export function ensureSymbolSkin(): void {
  if (loaded || loading) return
  if (Date.now() < nextRetryAt) return
  loading = true
  getActiveSymbolSkin()
    .then((skin) => {
      apply(skin)
      loading = false
    })
    .catch(() => {
      loading = false
      nextRetryAt = Date.now() + RETRY_INTERVAL_MS
      if (!warned) {
        warned = true
        console.warn(`[symbolSkin] GET /api/symbol-skins/active 실패 — ${RETRY_INTERVAL_MS / 1000}초 간격으로 재시도`)
      }
    })
}

/** 설정 화면에서 그림을 올리거나 지운 뒤 다시 받는다. 실패는 throw(호출측이 안내). */
export async function refreshSymbolSkin(): Promise<void> {
  apply(await getActiveSymbolSkin())
}

// 화면 게이트 — 실행화면(MergedPlayerV2)만 켠다(운용자 결정 2026-10-07). 꺼져 있으면 묶음이 켜져 있어도
// 표준 부호를 그리고 /active 도 부르지 않는다. 미리보기 슬롯은 게이트와 무관하다.
let screenEnabled = false

export function setSkinScreenEnabled(on: boolean): void {
  screenEnabled = on
}

// 설정 화면 미리보기 슬롯 — 사용 중이 아닌 묶음의 그림도 실제 drawMilitarySymbol 로 그려 보게 한다.
// 이 부대 코드로 부를 때만 슬롯을 보고 병종 줄로 넘어가지 않는다(실제 부대 코드와 겹치지 않는 값).
export const SKIN_PREVIEW_UNIT = '\u0000skin-preview'
const preview = new Map<string, SkinEntry>() // side → 그림(img null = 표준 부호)

/** 미리보기 그림을 얹는다(url null = 표준 부호). 그림을 다 읽으면(또는 실패하면) 풀린다. */
export function setSkinPreview(side: string, url: string | null): Promise<void> {
  const entry = entryFor(url)
  preview.set(side, entry)
  const img = entry.img
  if (!img || entry.ready) return Promise.resolve()
  return new Promise((done) => {
    img.addEventListener('load', () => done(), { once: true })
    img.addEventListener('error', () => done(), { once: true })
  })
}

export function clearSkinPreview(): void {
  preview.clear()
}

/**
 * 이 부대를 그릴 그림 — 준비 안 됐거나 그림이 없으면 null(호출측은 표준 부호).
 * 부대 코드 예외 줄이 있으면 병종 줄은 보지 않는다(예외 줄의 그림 없음 = 표준 부호).
 */
export function resolveSkinImage(sidc: string, side: string, unitCode?: string): HTMLImageElement | null {
  if (unitCode === SKIN_PREVIEW_UNIT) {
    const p = preview.get(side)
    return p && p.ready ? p.img : null
  }
  if (!screenEnabled) return null
  ensureSymbolSkin()
  if (!loaded) return null
  if (unitCode) {
    const ex = byUnit.get(`${unitCode.trim()}|${side}`)
    if (ex) return ex.ready ? ex.img : null
  }
  if (!sidc || sidc.length !== 20) return null
  const entity = sidc.slice(10, 16)
  const e = byBranch.get(`${entity}:${sidc.slice(16, 20)}|${side}`) ?? byBranch.get(`${entity}|${side}`)
  return e && e.ready ? e.img : null
}

/** 장애물(지뢰지대·도로 대화구) 그림 — 사용 중 묶음의 '장애물' 줄(FP-059 W13). 준비 안 됐거나 없으면 null(호출측은 표준 부호). */
export function resolveObstacleSkinImage(key: string, side: string): HTMLImageElement | null {
  if (!screenEnabled) return null
  ensureSymbolSkin()
  if (!loaded) return null
  const e = byObstacle.get(`${key}|${side}`)
  return e && e.ready ? e.img : null
}
