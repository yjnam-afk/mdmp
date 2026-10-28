// 명부 spec → ms.addIcons 주입 브리지 (Phase 2 단계 5, 단계 7 버전 pin, 단계 9 직결).
//
// GET /api/symbols?include=spec 로 재현 부호의 spec 을 받아 milsymbol 아이콘
// 테이블에 등록한다. 단계 9(코드 재매핑)로 저장 코드가 바로잡혀 별칭 계층
// (displayMap)은 소멸 — 명부가 유일 원천이다:
// - 6자리 순수 entity 코드(99xxxx 커스텀 대역 + 141200 등 표준 entity 오버라이드):
//   그 entity 에 직접 주입. 표준 테이블 실존 entity 도 내장 등록 후 콜백이
//   실행되므로 오버라이드가 된다(7/10 실측).
// - 복합 키 코드('entity:mod4' — 130300:4151 등): entity 를 순정 코드와 공유하므로
//   직접 오버라이드 불가 — 명부 응답 순서로 합성 entity(9800xx, 뒤 2자리 95~98
//   금지)를 배정하고 어댑터가 렌더 직전 (entity, mod) 일치 시 치환한다.
// 첫 필요 시점(ensureIconBridge)에 1회 fetch, 실패 시 10초 백오프 후 재시도 —
// 호출측이 60fps 렌더 루프라 즉시 재시도는 매 프레임 재fetch(404 스팸)가 된다.
// 부호 라이브러리(등록 화면)는 refreshIconBridge 로 재fetch+재주입(리로드 없이 반영),
// setPreviewSpec 으로 preview 전용 entity 994999 에 임시 spec 을 얹어 실물 미리보기.
//
// 등록 API 실측(milsymbol 3.0.4 — src/ms.js:185-207, src/numbersidc/geticons.js,
// src/symbolfunctions/icon.js:143-260):
// - 등록 키는 **entity 6자리만**(icon.js:252). symbolset 은 키에 없고 콜백이
//   symbolSet 마다 lazy 호출되므로 '10'(지상부대) 외에는 게이트 — 없으면 같은
//   entity 가 15·30 등 전 symbolset 에서 유효해진다(leak 실측).
// - ms.addIcons 는 내부 아이콘 캐시를 비우므로(ms.js:186) 등록 **이후 생성한**
//   Symbol 부터 반영. 준비 전 spec 대상 SIDC 는 어댑터가 false(레거시 폴백)를
//   반환해 물음표(undefinedIcon) 렌더가 화면에 나가지 않게 한다 — 99xxxx 는
//   명부 로드 전에도 대상으로 간주(커스텀 대역은 표준 테이블에 없어 물음표 확정),
//   명부 결손(spec 없는 행)은 영구 폴백. 어댑터 캔버스 캐시는 주입 세대
//   (iconBridgeGeneration)를 키에 넣어 주입 전 표준 글리프가 캐시에 눌어붙지
//   않게 한다.
//
// 버전 pin(단계 7, 과거 보존): 도형의 spec_rev {code, version} 이 현재 버전과
// 다르면 그 revision 의 spec 을 온디맨드 fetch 해 **런타임 로컬** 합성 entity
// (9890xx — 표시 대역, 뒤 2자리 95~98 금지 준수)에 주입하고 어댑터가 entity 를
// 치환해 그린다. entity 할당은 세션 밖 비영속 — 정본은 spec_rev 자체다.
// 콜백은 라이브 테이블(specByEntity)을 읽으므로 늦게 온 pin spec 은 같은
// 콜백 재등록(addIcons — 캐시 비움)만으로 반영된다.

import { getSymbolRevision, listSymbolsWithSpec } from '@geo/api/symbols'

type MsIconLib = {
  addIcons: (options: {
    type: 'number'
    icons: (sId: Record<string, unknown>, ...rest: [unknown, unknown, unknown, string]) => void
  }) => void
}

const RETRY_INTERVAL_MS = 10_000 // 실패 백오프 — 서버가 늦게 뜰 수 있어 재시도는 유지

const registered = new Set<string>() // spec 등록이 끝난 entity(직결·합성·pin)
const specByEntity: Record<string, Record<string, unknown>[]> = {} // 라이브 아이콘 테이블(콜백이 읽음)
const specCodes = new Set<string>() // 명부의 spec 보유 6자리 entity 코드(직접 주입 대상)
const synthByCode = new Map<string, string>() // 복합 키 코드('entity:mod4') → 배정된 합성 entity
const currentVersion: Record<string, number> = {} // 명부 code → current_version (pin 판정용)
let rosterLoaded = false
let synthSeq = 0 // 9800 + 01..94 (95~98 금지 대역) — 복합 키 코드용 배정 순번
let generation = 0 // addIcons 주입 세대 — 어댑터 캔버스 캐시 무효화 키
let msRef: MsIconLib | null = null
let loading = false
let nextRetryAt = 0 // 이 시각 전에는 재fetch 하지 않는다
let warned = false // 실패 warn 은 최초 1회만 (콘솔 스팸 방지)

// 옛 버전 pin — 'code@version' → 할당된 합성 entity. 로딩/백오프는 pin 별 관리.
const pinEntity = new Map<string, string>()
const pinLoading = new Set<string>()
const pinRetryAt = new Map<string, number>()
let pinSeq = 0 // 9890 + 01..94 (95~98 금지 대역)

function injectIcons(ms: MsIconLib): void {
  generation += 1
  ms.addIcons({
    type: 'number',
    icons: (sId, _sIdm1, _sIdm2, _bbox, symbolSet) => {
      if (symbolSet !== '10') return
      Object.assign(sId, specByEntity)
    },
  })
}

/** addIcons 주입 세대 — 주입 전 렌더 결과가 캐시에 남지 않도록 캐시 키에 넣는다. */
export function iconBridgeGeneration(): number {
  return generation
}

/** SIDC 가 명부 spec 렌더 대상인지 — 명부 로드 전엔 99xxxx(커스텀 대역)만 참. */
export function usesSpecIcon(sidc: string): boolean {
  if (sidc.length !== 20) return false
  const entity = sidc.slice(10, 16)
  return (
    entity.startsWith('99') ||
    specCodes.has(entity) ||
    synthByCode.has(`${entity}:${sidc.slice(16, 20)}`)
  )
}

/**
 * spec 렌더에 쓸 entity 해석 — 직접 주입 대상은 원본 entity 그대로, 복합 키
 * 코드는 배정된 합성 entity(9800xx). 주입 미완이면 null(호출측 레거시 폴백).
 */
export function resolveSpecEntity(sidc: string): string | null {
  const entity = sidc.slice(10, 16)
  const target = synthByCode.get(`${entity}:${sidc.slice(16, 20)}`) ?? entity
  return registered.has(target) ? target : null
}

// 명부 응답 → 라이브 테이블 병합. 재진입 안전 — refreshIconBridge 가 재fetch 할 때
// 이미 배정된 합성 entity 는 유지하고 spec 만 갱신한다(새 순번을 또 태우면 대역이 샌다).
function mergeRoster(symbols: Awaited<ReturnType<typeof listSymbolsWithSpec>>): void {
  for (const item of symbols) {
    if (item.current_version != null) currentVersion[item.code] = item.current_version
    if (!item.spec) continue
    if (item.code.includes(':')) {
      // 복합 키 — entity 공유(130300=순정 포병)라 직접 오버라이드 불가.
      const existing = synthByCode.get(item.code)
      if (existing) {
        specByEntity[existing] = item.spec
        continue
      }
      if (synthSeq >= 94) {
        console.warn(`[iconBridge] 합성 entity 대역 소진 — ${item.code} 는 레거시 폴백으로 렌더`)
        continue
      }
      synthSeq += 1
      const synth = `9800${String(synthSeq).padStart(2, '0')}`
      synthByCode.set(item.code, synth)
      specByEntity[synth] = item.spec
    } else {
      specCodes.add(item.code)
      specByEntity[item.code] = item.spec
    }
  }
}

async function loadMs(): Promise<MsIconLib> {
  if (msRef) return msRef
  const m = await import('milsymbol')
  msRef = ((m as { default?: unknown }).default ?? m) as MsIconLib
  return msRef
}

/** 첫 필요 시점에 호출 — spec fetch + addIcons 등록을 1회 시작한다. */
export function ensureIconBridge(): void {
  if (rosterLoaded || loading) return
  if (Date.now() < nextRetryAt) return // 백오프 중 — 렌더 루프의 매 프레임 재fetch 차단
  loading = true
  Promise.all([loadMs(), listSymbolsWithSpec()])
    .then(([ms, symbols]) => {
      mergeRoster(symbols)
      injectIcons(ms)
      for (const entity of Object.keys(specByEntity)) registered.add(entity)
      rosterLoaded = true
    })
    .catch(() => {
      loading = false // 재시도는 유지하되(서버가 늦게 뜰 수 있음) 백오프를 건다
      nextRetryAt = Date.now() + RETRY_INTERVAL_MS
      if (!warned) {
        warned = true
        console.warn(
          `[iconBridge] GET /api/symbols?include=spec 실패 — ${RETRY_INTERVAL_MS / 1000}초 간격으로 재시도`,
        )
      }
    })
}

/**
 * 등록/수정 직후 명부 재fetch + 재주입 — 새 부호가 리로드 없이 렌더되게 한다.
 * ensure 의 상위집합이므로 먼저 불려도 안전(rosterLoaded 를 세운다). 실패는 throw —
 * 호출측(부호 라이브러리)이 "리로드 시 반영" 안내로 강등 처리한다.
 */
export async function refreshIconBridge(): Promise<void> {
  const [ms, symbols] = await Promise.all([loadMs(), listSymbolsWithSpec()])
  mergeRoster(symbols)
  injectIcons(ms)
  for (const entity of Object.keys(specByEntity)) registered.add(entity)
  rosterLoaded = true
}

// preview 전용 휘발 슬롯 — 부호 라이브러리의 라이브 미리보기가 임시 spec 을 얹는다.
// 서버 번호 매기기는 런타임 대역(995000~)만 쓰고 사람이 고른 994999 는 거절하므로 충돌 없음.
// 백엔드 sidc/registry.py PREVIEW_CODE 와 같은 값(tests/test_invariants.py 가 대조).
export const PREVIEW_ENTITY = '994999'

/** 미리보기 spec 주입/해제 — null 이면 슬롯을 비운다. 세대가 올라 캔버스 캐시도 무효화. */
export async function setPreviewSpec(spec: Record<string, unknown>[] | null): Promise<void> {
  const ms = await loadMs()
  if (spec) {
    specByEntity[PREVIEW_ENTITY] = spec
    registered.add(PREVIEW_ENTITY)
  } else {
    delete specByEntity[PREVIEW_ENTITY]
    registered.delete(PREVIEW_ENTITY)
  }
  injectIcons(ms)
}

function ensurePinned(key: string, code: string, version: number): void {
  if (pinLoading.has(key) || Date.now() < (pinRetryAt.get(key) ?? 0)) return
  if (pinSeq >= 94) {
    // 표시 대역(9890 01..94) 소진 — 세션에 옛 pin 이 94종을 넘는 비정상 상황.
    pinRetryAt.set(key, Number.MAX_SAFE_INTEGER)
    console.warn(`[iconBridge] pin entity 대역 소진 — ${key} 는 레거시 폴백으로 렌더`)
    return
  }
  pinLoading.add(key)
  getSymbolRevision(code, version)
    .then((rev) => {
      pinLoading.delete(key)
      if (!rev.spec || !msRef) {
        pinRetryAt.set(key, Date.now() + RETRY_INTERVAL_MS)
        return
      }
      pinSeq += 1
      const entity = `9890${String(pinSeq).padStart(2, '0')}`
      specByEntity[entity] = rev.spec
      injectIcons(msRef) // 아이콘 캐시 비움 — 이후 생성 Symbol 부터 옛 spec 반영
      registered.add(entity)
      pinEntity.set(key, entity)
    })
    .catch(() => {
      pinLoading.delete(key)
      pinRetryAt.set(key, Date.now() + RETRY_INTERVAL_MS)
    })
}

/**
 * spec_rev pin 의 렌더 해석 — 현재 버전이면 'current'(치환 불요), 옛 버전이면
 * 주입 완료된 치환 entity, 준비 전이면 null(호출측 레거시 폴백 + fetch 시작).
 */
export function resolvePinnedEntity(code: string, version: number): string | null {
  if (currentVersion[code] === version) return 'current'
  const key = `${code}@${version}`
  const entity = pinEntity.get(key)
  if (entity) return entity
  ensurePinned(key, code, version)
  return null
}
