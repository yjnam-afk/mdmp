// milsymbol 어댑터 — 표준 부대부호를 milsymbol(3.0.4 고정)로 캔버스에 그린다.
//
// 표준 부호 재현성은 라이브러리 버전에 걸린다: package.json 정확 버전(3.0.4,
// --save-exact) + package-lock.json 무결성 해시가 고정 지점이다(docs/DESIGN.md
// §1-3). 버전을 올릴 때는 시각 QA 를 다시 거칠 것.
//
// 설계(docs/DESIGN.md §2 층②):
// - milsymbol 은 **동적 import** — 플래그 off 면 런타임 로드가 없고 프로드
//   번들에선 별도 청크로 분리된다. 단 Vite 는 dev/빌드 모두 transform 시점에
//   specifier 를 정적으로 해석하므로 **패키지 설치는 모든 환경에서 필수**
//   (미설치 컨테이너에선 dev 오버레이 에러 — 2026-07-09 실측. 신규 의존성
//   일반 규칙: pull 후 npm install). 미로드 프레임은 false → 레거시 폴백.
// - status 자리(idx 6) 정규화: 저장 SIDC 는 red→'1' 레거시 side 프록시를 갖고
//   있어(write-only 실증 7/8) 그대로 그리면 적군에 점선(anticipated) 오버레이가
//   생긴다. 렌더 직전 '0'으로 씻고, planned 표현(dashed)일 때만 '1'을 넣는다.
// - 명부 spec 렌더(iconBridge): 커스텀·재현 부호(단계 9 신 코드 직결)는 spec
//   주입이 준비돼야 그린다 — 미준비면 false → 레거시 폴백(물음표 렌더 금지).
//   복합 키 코드(130300:4151 등)만 렌더 직전 합성 entity(9800xx)로 치환.
// - 캐시: map.on('render') 60fps immediate-mode 루프이므로 렌더 결과(canvas)를
//   `SIDC|size|dpr|주입세대` 키로 캐시. 실사용 조합은 수십 개 수준이라 상한은
//   방어용. 주입세대(iconBridgeGeneration)는 spec 주입 전 표준 글리프가 주입
//   후에도 캐시로 남는 것을 막는다.

import type { Symbol as MsSymbol } from 'milsymbol'

import {
  ensureIconBridge,
  iconBridgeGeneration,
  resolvePinnedEntity,
  resolveSpecEntity,
  usesSpecIcon,
} from './iconBridge'

/** 도형/로스터의 spec_rev — 커스텀 부호 revision 고정(과거 보존, 단계 7). */
export interface SpecRevRef {
  code: string
  version: number
}

/**
 * 단대호(2525D 텍스트 amplifier) — T(왼쪽 아래)·F(오른쪽 위)·M(오른쪽 아래) + 왼쪽 위 임무 글 + 아래 비고.
 * 배치는 어댑터가 직접 한다(composeAmplifiers — milsymbol 텍스트 필드는 행 간격이 글자 크기에 묶여 못 쓴다).
 */
export interface UnitAmplifiers {
  uniqueDesignation?: string
  reinforcedReduced?: string
  higherFormation?: string
  // 왼쪽 위 자유 글(임무·명칭, 예: 대기동) — 프레임 위쪽 절반 옆. 부대번호(T)는 왼쪽 아래라
  // 둘이 위·아래로 나뉜다(전투편성표 인쇄본 배치).
  leftText?: string
  // 비고 — 부호 **아래 가운데** 한 줄(인쇄본 `[철수후 1대대 전환]` 자리).
  note?: string
  // 단대호 글자색. 지도는 기본(검정), 문서 인라인 칩은 테마 글자색을 넘긴다.
  color?: string
}

type MsModule = {
  Symbol: new (
    sidc: string,
    options?: {
      size?: number
      strokeWidth?: number
    },
  ) => MsSymbol
  BBox?: new () => { merge: (b: { y1?: number }) => void }
  addSymbolPart?: (part: (this: DaeCaretPartThis, ms: MsModule) => DaeCaretPartResult) => unknown
}

let msLib: MsModule | null = null
let msLoading = false

function ensureLibLoaded(): void {
  if (msLib || msLoading) return
  msLoading = true
  import('milsymbol')
    .then((m) => {
      const lib = (m.default ?? m) as unknown as MsModule
      // '대' 캐럿 파트는 msLib 대입(=첫 렌더 가능 시점) 전에 등록 — addSymbolPart 에는
      // iconBridge 의 세대 캐시 무효화가 없어, 늦게 등록하면 캐럿 없는 캔버스가 캐시에 남는다.
      registerDaeCaretPart(lib)
      msLib = lib
    })
    .catch(() => {
      msLoading = false // 로드 실패 시 다음 프레임에 재시도 여지를 남긴다
    })
}

// ── '대'(제대 코드 '19') 캐럿 심볼 파트 ─────────────────────────────────────
// 한국군 커스텀 제대 '대'(중대와 대대 사이, 표기 ^)는 2525D amplifier 에 없어
// milsymbol 이 제대 표식을 조용히 생략한다(미정의 코드 → metadata.echelon undefined,
// modifier.js hasOwnProperty 가드). 공식 확장점 ms.addSymbolPart 로 프레임 위에
// 캐럿을 그린다. 반환 규약(src/ms/symbol/setoptions.js): 항상 { pre, post, bbox } —
// 비대상 SIDC 도 빈 pre/post 배열 필수(`if (!m.pre) continue`), bbox 는 pre/post 가
// 비어있지 않을 때만 병합되어 getSize()/getAnchor() 에 자동 반영된다.

export const DAE_ECHELON_DIGITS = '19'

interface DaeCaretPartResult {
  pre: Record<string, unknown>[]
  post: Record<string, unknown>[]
  bbox: unknown
}

interface DaeCaretPartThis {
  options: { sidc?: unknown }
  metadata: { affiliation: string; baseGeometry?: { bbox?: { y1?: unknown } } }
  style: { frameColor?: Record<string, string> | false; strokeWidth: number }
  colors: { iconColor: Record<string, string> }
}

export function daeCaretSymbolPart(this: DaeCaretPartThis, ms: MsModule): DaeCaretPartResult {
  const BBox = ms.BBox as NonNullable<MsModule['BBox']>
  const empty: DaeCaretPartResult = { pre: [], post: [], bbox: new BBox() }
  const sidc = typeof this.options.sidc === 'string' ? this.options.sidc : ''
  if (sidc.length !== 20 || sidc.slice(8, 10) !== DAE_ECHELON_DIGITS) return empty
  const frameY1 = this.metadata.baseGeometry?.bbox?.y1
  if (typeof frameY1 !== 'number') return empty
  // 색 선택은 내장 제대 마크와 동일(src/symbolfunctions/modifier.js).
  const color = this.style.frameColor
    ? this.style.frameColor[this.metadata.affiliation]
    : this.colors.iconColor[this.metadata.affiliation]
  // 세로 대역도 내장 마크와 정렬 — 중대 막대는 y1-10~y1-35, 상단 여백은 y1-40.
  const caret = {
    type: 'path',
    d: `M82,${frameY1 - 12} L100,${frameY1 - 33} L118,${frameY1 - 12}`,
    fill: false,
    stroke: color,
    strokewidth: this.style.strokeWidth,
  }
  const bbox = new BBox()
  bbox.merge({ y1: frameY1 - 40 })
  return { pre: [], post: [caret], bbox }
}

let daeCaretRegistered = false

export function registerDaeCaretPart(lib: MsModule): void {
  // 테스트 mock 등 addSymbolPart/BBox 가 없는 모듈은 건너뛴다(실 라이브러리 3.0.4 에는 존재).
  if (daeCaretRegistered || typeof lib.addSymbolPart !== 'function' || typeof lib.BBox !== 'function') return
  lib.addSymbolPart(daeCaretSymbolPart)
  daeCaretRegistered = true
}

/**
 * 앱 부팅 시 1회 호출 — milsymbol 청크와 명부 spec 을 미리 로드한다. 첫 부호 렌더가
 * async 로드(import('milsymbol') + /api/symbols)를 기다리며 레거시 폴백으로 한두
 * 프레임 깜빡이는 것을 없앤다. 플래그 on 일 때만 의미가 있어 호출측이 게이트한다.
 * 두 호출 모두 idempotent — 로드 후 no-op.
 */
export function preloadMilsymbol(): void {
  ensureLibLoaded()
  ensureIconBridge()
}

interface CacheEntry {
  canvas: HTMLCanvasElement
  width: number
  height: number
  anchorX: number
  anchorY: number
}

const cache = new Map<string, CacheEntry>()
const CACHE_LIMIT = 512

// 레거시 물리 크기 정합 보정: 레거시 프레임 높이는 0.58·size(lib/editor/symbols.ts
// 의 h = size*0.58), milsymbol 은 렌더 프레임 높이 == size 실측(3.0.4, size:48 →
// 프레임 72×48, path 'M25,50 l150,0 0,100 -150,0 z' = 150×100 유닛). 0.58 을 곱해
// 프레임 높이를 레거시와 일치시킨다(폭은 0.87·size vs 0.9·size — −3.33% 차이 허용).
const LEGACY_FRAME_H_RATIO = 0.58

// 프레임 선 굵기(200-공간 단위) — ms 기본 4는 지도 크기(size 24~48) 렌더에서
// 스케일 다운되어 sub-pixel(~0.8px)로 흐려진다. 실화면 튜닝으로 8 확정(7/10).
// 내장 아이콘 인스트럭션도 strokewidth 미지정분은 이 값을 상속해 같이 굵어진다
// (canvasdraw.js: strokewidth || style.strokeWidth — 실측).
const FRAME_STROKE_WIDTH = 8

// 단대호 글자 크기(200-공간 단위) — milsymbol 기본 40 은 200-공간 상대값이라 44px 부호
// (프레임 0.58·size)에서 ~10px 로 작다. 60 으로 시작하고 실화면에서 다시 튜닝한다.
// 위치는 이 값과 무관하다(composeAmplifiers 가 프레임 상자에 붙여 놓는다).
const INFO_SIZE = 60
// 프레임↔단대호 글자 간격(200-공간 단위) — milsymbol spaceTextIcon 과 같은 값.
const AMP_GAP = 20

/** idx 6(status)을 정규화 — side 프록시 제거, planned(dashed)만 '1'. */
export function normalizeStatusDigit(sidc: string, dashed: boolean): string {
  if (sidc.length !== 20) return sidc
  return sidc.slice(0, 6) + (dashed ? '1' : '0') + sidc.slice(7)
}

/** 부호 렌더 상자(px)와 앵커(옥타곤 중심) — 캔버스를 부호 크기에 맞출 때 쓴다. */
export interface UnitSymbolBox {
  width: number
  height: number
  anchorX: number
  anchorY: number
}

// 부호 1개의 래스터 캐시 엔트리를 찾거나 굽는다. 라이브러리 미로드·명부 미준비·생성 실패면
// null — 그리기(drawMilsymbolUnit)와 재기(measureMilsymbolUnit)가 같은 경로·같은 캐시를 탄다.
function resolveEntry(
  size: number,
  sidc: string,
  dashed: boolean,
  specRev: SpecRevRef | null | undefined,
  amp: UnitAmplifiers | undefined,
): CacheEntry | null {
  if (!msLib) {
    ensureLibLoaded()
    return null
  }
  // 명부는 첫 부호 렌더에서 eager 로드(idempotent — 로드 후 no-op). 표준 entity
  // 오버라이드(헌병 141200 등)는 명부 로드 전 spec 대상 판별이 불가능해, 99xxxx
  // 렌더 트리거에만 기대면 화면에 99 계열이 없을 때 과도 렌더가 끝나지 않는다
  // (7/20 실화면 증상 — 트리거 기아).
  ensureIconBridge()
  // 명부 spec 렌더 대상(단계 9 — 저장 코드 = 신 코드 직결)인데 브리지 미준비면
  // false — 물음표(undefinedIcon) 렌더가 화면에 나가면 안 된다.
  let norm = normalizeStatusDigit(sidc, dashed)
  if (usesSpecIcon(norm)) {
    const specEntity = resolveSpecEntity(norm)
    if (specEntity === null) {
      ensureIconBridge()
      return null
    }
    // 복합 키 코드만 합성 entity 로 치환(직접 주입 대상은 원본 코드 그대로).
    if (specEntity !== norm.slice(10, 16)) norm = norm.slice(0, 10) + specEntity + '0000'
    if (specRev) {
      // 버전 pin(과거 보존): 옛 버전이면 그 revision spec 이 주입된 entity 로 치환.
      // 준비 전(fetch 중)은 false — 최신 spec 으로 잘못 그리지 않는다.
      const pin = resolvePinnedEntity(specRev.code, specRev.version)
      if (pin === null) return null
      // modifier 는 보존한다 — 복합 키 코드는 바로 위에서 이미 '0000' 으로 씻겼고(합성
      // entity 가 (entity,mod) 쌍을 인코딩), 직결 코드(99xxxx·141200 등)는 mod4 를 그대로
      // 들고 있다. '0000' 하드코딩이면 pin 걸린 옛 revision 만 modifier 없이 그려져
      // 현행 revision 과 모양이 갈린다. legacy_remap 이 "6자리 타깃은 기존 modifier 보존"
      // 을 3곳(백엔드·프론트·046)에서 불변식으로 지키므로 직결 코드+mod4 는 유효한 상태다.
      if (pin !== 'current') norm = norm.slice(0, 10) + pin + norm.slice(16, 20)
    }
  }
  // 1x 화면에서도 2배로 굽고 내려 그린다 — 작은 부호의 계단 현상을 줄인다.
  const dpr = Math.max((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2)
  // 단대호는 캔버스에 구워지므로 캐시 키에 들어가야 한다 — 빠뜨리면 첫 번호가 캐시에
  // 박혀 같은 SIDC 의 모든 부호가 같은 번호를 달고 나온다.
  const key = `${norm}|${size}|${dpr}|${iconBridgeGeneration()}`
    + `|${amp?.uniqueDesignation ?? ''}|${amp?.reinforcedReduced ?? ''}|${amp?.higherFormation ?? ''}`
    + `|${amp?.leftText ?? ''}|${amp?.note ?? ''}|${amp?.color ?? ''}`
  let entry = cache.get(key)
  if (!entry) {
    let sym: MsSymbol
    try {
      // 단대호는 milsymbol 텍스트 필드로 넘기지 않는다 — 어댑터가 구운 뒤 직접 얹는다(composeAmplifiers).
      sym = new msLib.Symbol(norm, {
        size: size * LEGACY_FRAME_H_RATIO,
        strokeWidth: FRAME_STROKE_WIDTH,
      })
      const { width, height } = sym.getSize()
      const anchor = sym.getAnchor()
      entry = {
        canvas: sym.asCanvas(dpr), // dpr 배율로 래스터화 → HiDPI 에서 선명 (DOM 없으면 throw → null)
        width,
        height,
        anchorX: anchor.x,
        anchorY: anchor.y,
      }
    } catch {
      return null
    }
    if (amp && hasAmpText(amp)) {
      entry = composeAmplifiers(entry, sym, size, amp, dpr) ?? entry
    }
    if (cache.size >= CACHE_LIMIT) cache.clear()
    cache.set(key, entry)
  }
  return entry
}

const hasAmpText = (a: UnitAmplifiers): boolean =>
  !!(a.uniqueDesignation || a.reinforcedReduced || a.higherFormation || a.leftText || a.note)

// 단대호 4칸 + 비고를 부호 래스터에 직접 얹은 새 엔트리 — milsymbol 텍스트 필드를 쓰지 않는다.
// milsymbol 은 행 baseline 을 100 ± k·infoSize 로 잡아(textfields.js) 글자를 60 으로 키우면
// (-)가 제대 마크보다 40단위 위로, 부대번호·상급부대는 프레임 아래 40단위로 벌어졌다
// (운용자 지적 2026-09-14). 프레임 상자(metadata.baseGeometry.bbox, 200-공간)에 붙인다:
//   왼쪽 위 임무 글·오른쪽 위 증강/감편(F)  세로 중심 = 프레임 위쪽 절반 가운데(인쇄본 배치)
//     — F 는 처음엔 2525D 대로 프레임 위 − 10(제대 막대 아랫선)이었는데, 임무 글·부대번호처럼
//       프레임 옆에 위·아래로 줄 맞춰 달라는 운용자 요청(2026-09-14)으로 상급부대(M) 바로 위로.
//   왼쪽 아래 부대번호(T)·오른쪽 아래 상급부대(M)  baseline = 프레임 아래 + 10 (2525D 4행 — 아랫선에 걸침)
//   비고                       부호(단대호 포함) 아래 가운데 한 줄
// 글자 크기·서체는 종전 milsymbol 단대호와 같다(INFO_SIZE, Arial) — 200-공간 1단위 =
// (size·LEGACY_FRAME_H_RATIO)/100 px. 상자는 글자까지 감싸도록 넓히고 앵커를 같이 옮긴다.
// 캔버스를 못 만들면 null(호출측은 단대호 없는 부호로 폴백).
const NOTE_GAP_RATIO = 0.15
function composeAmplifiers(base: CacheEntry, sym: MsSymbol, size: number, amp: UnitAmplifiers, dpr: number): CacheEntry | null {
  if (typeof document === 'undefined') return null
  const frame = sym.getMetadata?.()?.baseGeometry?.bbox
  const oct = sym.getOctagonAnchor?.()
  if (!frame || !oct) return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const unitPx = (size * LEGACY_FRAME_H_RATIO) / 100
  const fontPx = INFO_SIZE * unitPx
  const font = `${fontPx}px Arial`
  ctx.font = font
  const ux = (u: number) => oct.x + (u - 100) * unitPx
  const uy = (v: number) => oct.y + (v - 100) * unitPx

  type Placed = { text: string; x: number; baseline: number; left: number; right: number; top: number; bottom: number }
  const items: Placed[] = []
  // 상자는 advance 폭이 아니라 **잉크 경계**로 잡고 1px 여유를 둔다 — advance 폭+ceil 만으로는
  // 오른쪽 여유가 0~1px 라 레티나(dpr 2)에서 힌팅 차이로 마지막 글자 끝이 잘렸다('-2', 09-14).
  const PAD = 2
  const measure = (text: string) => {
    const m = ctx.measureText(text)
    // actualBoundingBox* 미지원 브라우저 폴백 — Arial 대략값
    const asc = (m.actualBoundingBoxAscent ?? fontPx * 0.72) + PAD
    const desc = (m.actualBoundingBoxDescent ?? fontPx * 0.2) + PAD
    const inkL = (m.actualBoundingBoxLeft ?? 0) + PAD
    const inkR = (m.actualBoundingBoxRight ?? m.width) + PAD
    return { w: m.width, asc, desc, inkL, inkR }
  }
  type Measured = ReturnType<typeof measure>
  // at(): 글자 원점(x)·baseline — 오른쪽 정렬은 원점을 advance 폭만큼 왼쪽으로 잡는다.
  const put = (text: string | undefined, at: (m: Measured) => { x: number; baseline: number }) => {
    if (!text) return
    const m = measure(text)
    const { x, baseline } = at(m)
    items.push({ text, x, baseline, left: x - m.inkL, right: x + m.inkR, top: baseline - m.asc, bottom: baseline + m.desc })
  }
  const upperMid = (m: Measured) => uy((frame.y1 + 100) / 2) + (m.asc - m.desc) / 2
  put(amp.reinforcedReduced, (m) => ({ x: ux(frame.x2 + AMP_GAP), baseline: upperMid(m) }))
  put(amp.leftText, (m) => ({ x: ux(frame.x1 - AMP_GAP) - m.w, baseline: upperMid(m) }))
  put(amp.uniqueDesignation, (m) => ({ x: ux(frame.x1 - AMP_GAP) - m.w, baseline: uy(frame.y2 + 10) }))
  put(amp.higherFormation, () => ({ x: ux(frame.x2 + AMP_GAP), baseline: uy(frame.y2 + 10) }))
  if (amp.note) {
    const bottomSoFar = Math.max(base.height, ...items.map((i) => i.bottom))
    put(amp.note, (m) => ({ x: oct.x - m.w / 2, baseline: bottomSoFar + fontPx * NOTE_GAP_RATIO + m.asc }))
  }

  const x1 = Math.floor(Math.min(0, ...items.map((i) => i.left)))
  const y1 = Math.floor(Math.min(0, ...items.map((i) => i.top)))
  const x2 = Math.ceil(Math.max(base.width, ...items.map((i) => i.right)))
  const y2 = Math.ceil(Math.max(base.height, ...items.map((i) => i.bottom)))
  const width = x2 - x1
  const height = y2 - y1
  canvas.width = Math.max(1, Math.round(width * dpr))
  canvas.height = Math.max(1, Math.round(height * dpr))
  // 부호 래스터는 기기 픽셀 1:1 로 복사한다 — CSS 크기(소수)로 다시 그리면 재표본돼 흐려진다
  // (운용자 지적 09-14 "몇몇 기호가 흐릿"). x1·y1 은 정수라 정수 dpr 에선 오프셋도 정수.
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(base.canvas, Math.round(-x1 * dpr), Math.round(-y1 * dpr))
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.font = font
  ctx.fillStyle = amp.color ?? '#000'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  for (const i of items) ctx.fillText(i.text, i.x - x1, i.baseline - y1)
  return { canvas, width, height, anchorX: base.anchorX - x1, anchorY: base.anchorY - y1 }
}

/**
 * 부대부호 1개를 milsymbol 로 그린다. 앵커(옥타곤 중심)를 (x, y)에 정렬.
 * 라이브러리 미로드 등으로 못 그리면 false — 호출측은 레거시 렌더러로 폴백.
 */
export function drawMilsymbolUnit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  sidc: string,
  dashed = false,
  specRev?: SpecRevRef | null,
  amp?: UnitAmplifiers,
): boolean {
  const entry = resolveEntry(size, sidc, dashed, specRev, amp)
  if (!entry) return false
  // 목적지를 장치 픽셀에 맞춘다 — 비트맵은 dpr 배율 정수 픽셀인데 앵커·크기가 소수라
  // 그대로 그리면 반 픽셀씩 재표본돼 테두리가 번진다(편제 트리 44px 에서 눈에 띔).
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const sx = t?.a || 1, sy = t?.d || 1, ex = t?.e ?? 0, ey = t?.f ?? 0
  const dx = (Math.round((x - entry.anchorX) * sx + ex) - ex) / sx
  const dy = (Math.round((y - entry.anchorY) * sy + ey) - ey) / sy
  ctx.drawImage(entry.canvas, dx, dy, entry.width, entry.height)
  return true
}

/**
 * 같은 인자로 그렸을 때의 상자 크기와 앵커. 단대호가 붙으면 부호가 좌우로 넓어지므로
 * 고정 상자(문서 인라인 칩 등)는 이 값으로 캔버스를 맞춘다. 못 그리는 상태면 null.
 */
export function measureMilsymbolUnit(
  size: number,
  sidc: string,
  dashed = false,
  specRev?: SpecRevRef | null,
  amp?: UnitAmplifiers,
): UnitSymbolBox | null {
  const e = resolveEntry(size, sidc, dashed, specRev, amp)
  return e ? { width: e.width, height: e.height, anchorX: e.anchorX, anchorY: e.anchorY } : null
}
