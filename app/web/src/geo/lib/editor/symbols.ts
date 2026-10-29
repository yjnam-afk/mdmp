import { milsymbolEnabled } from '../sidc/flag'
import { SIDC_BRANCH_TO_TOKEN } from '../overlay/unitCode'
import { drawMilsymbolUnit, type SpecRevRef, type UnitAmplifiers } from '../sidc/milsymbolAdapter'
import { resolveSkinImage } from '../sidc/symbolSkin'
import { parseSidc } from '../sidc/sidcCode'
import { CLR } from '../theme'

const UAV_RE = /\.UAV\d+$/
export function isUAV(unitId: string) { return UAV_RE.test(unitId) }

// 그림 쪽 읽기 — 자리 읽기는 정본 lib/sidc/sidcCode.ts parseSidc(FP-083 W1). branch = entity(10~15),
// branchKey = 수식자가 있으면 복합 키 'entity:mod4'(getBranchGlyph 가 같은 entity 의 하위 유형을 가른다).
export function parseSidcParts(sidc: string) {
  const p = parseSidc(sidc)
  if (!p) {
    if (sidc) console.warn(`parseSidcParts: unexpected SIDC ${JSON.stringify(sidc)} (expected 20 digits)`)
    return null
  }
  return { echelon: p.echelon, branch: p.entity, branchKey: p.branchKey }
}

// ── SIDC → glyph descriptor (single source of truth shared by canvas + DOM) ──
//
// canvas drawBranchIcon / drawEchelonMarker 와 DOM MiniSym 이 동일 descriptor 를
// 소비. 새 branch/echelon 코드 추가 시 본 매핑만 갱신하면 두 렌더러 모두 반영.
//
// 코드값은 파이썬 정본 app/services/infra/sidc_reference.py(SIDC_ECHELON_KO/
// SIDC_BRANCH_KO)의 별도 손-사본이다 — 언어 경계라 invariant 테스트가 닿지
// 못하니 정본 변경 시 본 매핑도 반드시 함께 갱신할 것.
export type BranchGlyph =
  | { kind: 'cross' }                              // 121100 — 보병 (×)
  | { kind: 'circle' }                             // 120500 — 기갑 (○ 타원)
  | { kind: 'slash' }                              // 121300 — 정찰 (/)
  | { kind: 'antitank' }                           // 120400 — 대전차 (∧ chevron)
  | { kind: 'dot' }                                // 130300 포병 — 점
  | { kind: 'text', ch: string }                   // 163400 보급·160600 지원(S), 151000 정보(MI)
  | { kind: 'lightning' }                          // 111000 — 통신 (Z zigzag)
  | { kind: 'arch' }                               // 160400 — 탄약 (Ω)
  | { kind: 'uav' }                                // 121900 — 드론 (wing chevron)
  | { kind: 'castle' }                             // 140700 — 공병 (┌┬┐)
  | { kind: 'mortar' }                             // 130800 — 박격포 (○+선+∧)
  | { kind: 'mortar_wheeled' }                     // 130802 — 차량화 박격포 (○+선+∧+바퀴)
  | { kind: 'mlrs_wheeled' }                       // 130300:4151 — 차량화 다연장로켓 (∧∧+●+바퀴)
  | { kind: 'dot_wheeled' }                        // 130300:0051 — 차량화 포병 (●+바퀴)
  | { kind: 'castle_cbt' }                         // 140700:0900 — 전투공병 (┌┬┐+CBT)
  | { kind: 'ad_gun' }                              // 130101 — 대공화기 (Ω+안테나3)
  | { kind: 'wheel' }                              // 163600 — 수송 (⊗)
  | { kind: 'sp_arty' }                            // 130301 — 자주포 (capsule+●)
  | { kind: 'mlrs' }                               // 130300:4100 — 다연장로켓포 (∧∧+●)
  | { kind: 'medical' }                            // 161300 — 의무 (+)
  | { kind: 'maintenance' }                        // 161100 — 정비 )—(
  | { kind: 'cbrn' }                               // 140100 — 화생방
  | { kind: 'aviation'; ch: string }               // 120600:0300/120600 — 항공 (bowtie+letter)
  | { kind: 'gun_system' }                         // 130100 — 주포체계 (bowl arc)
  | { kind: 'special' }                            // 121700 — 특수 (X + 특)
  | { kind: 'default' }                            // fallback

export type EchelonMark =
  | { kind: 'none' }                               // 11 팀 (미표기)
  | { kind: 'division' }                           // 21 사단 — ××
  | { kind: 'corps' }                              // 22 군단 — ×××
  | { kind: 'dots'; n: 1 | 2 | 3 }                 // 12 분대, 13 반, 14 소대
  | { kind: 'bars'; n: 1 | 2 | 3 }                 // 15 중대, 16 대대, 17 연대
  | { kind: 'squad' }                              // 18 여단 — ×
  | { kind: 'caret' }                              // 19 대 — ^ (한국군 커스텀, 중대/대대 사이)

// Pre-allocated glyph singletons — hot-path (canvas 60fps) 에서 매 호출 GC 방지.
const G_CROSS: BranchGlyph = { kind: 'cross' }
const G_CIRCLE: BranchGlyph = { kind: 'circle' }
const G_SLASH: BranchGlyph = { kind: 'slash' }
const G_ANTITANK: BranchGlyph = { kind: 'antitank' }
const G_DOT: BranchGlyph = { kind: 'dot' }
const G_TEXT_MI: BranchGlyph = { kind: 'text', ch: 'MI' }
const G_TEXT_EA: BranchGlyph = { kind: 'text', ch: 'EA' }
const G_TEXT_ES: BranchGlyph = { kind: 'text', ch: 'ES' }
const G_TEXT_TOD: BranchGlyph = { kind: 'text', ch: 'TOD' }
const G_TEXT_GSR: BranchGlyph = { kind: 'text', ch: 'GSR' }
const G_TEXT_CSS: BranchGlyph = { kind: 'text', ch: 'CSS' }
const G_TEXT_MP: BranchGlyph = { kind: 'text', ch: '헌병' }
const G_TEXT_TACP: BranchGlyph = { kind: 'text', ch: 'TACP' }
const G_TEXT_TG: BranchGlyph = { kind: 'text', ch: 'T/G' }
const G_TEXT_UAV: BranchGlyph = { kind: 'text', ch: 'UAV' }
const G_TEXT_MR: BranchGlyph = { kind: 'text', ch: '정찰' }
const G_TEXT_S: BranchGlyph = { kind: 'text', ch: 'S' }
const G_TEXT_UNK: BranchGlyph = { kind: 'text', ch: '미상' }
const G_TEXT_ROBOT: BranchGlyph = { kind: 'text', ch: '로봇' }
const G_TEXT_ADRN: BranchGlyph = { kind: 'text', ch: '공격드론' }
const G_TEXT_MG: BranchGlyph = { kind: 'text', ch: 'MG' }   // 기관총(커스텀 991000) — 2525D 지상부대에 없음
const G_TEXT_AC: BranchGlyph = { kind: 'text', ch: 'AC' }   // 기관포(커스텀 991100) — 2525D 지상부대에 없음
const G_TEXT_LI: BranchGlyph = { kind: 'text', ch: '경보' }   // 경보병(커스텀 992100) — 적 작전예상도 표기
const G_TEXT_ADR: BranchGlyph = { kind: 'text', ch: '포종' }  // 포병종심정찰대(커스텀 992000) — 적 작전예상도 표기
const G_LIGHTNING: BranchGlyph = { kind: 'lightning' }
const G_ARCH: BranchGlyph = { kind: 'arch' }
const G_UAV: BranchGlyph = { kind: 'uav' }
const G_CASTLE: BranchGlyph = { kind: 'castle' }
const G_MORTAR: BranchGlyph = { kind: 'mortar' }
const G_MORTAR_WH: BranchGlyph = { kind: 'mortar_wheeled' }
const G_MLRS_WH: BranchGlyph = { kind: 'mlrs_wheeled' }
const G_DOT_WH: BranchGlyph = { kind: 'dot_wheeled' }
const G_CASTLE_CBT: BranchGlyph = { kind: 'castle_cbt' }
const G_AD_GUN: BranchGlyph = { kind: 'ad_gun' }
const G_WHEEL: BranchGlyph = { kind: 'wheel' }
const G_SP_ARTY: BranchGlyph = { kind: 'sp_arty' }
const G_MLRS: BranchGlyph = { kind: 'mlrs' }
const G_MEDICAL: BranchGlyph = { kind: 'medical' }
const G_MAINTENANCE: BranchGlyph = { kind: 'maintenance' }
const G_CBRN: BranchGlyph = { kind: 'cbrn' }
const G_GUN_SYS: BranchGlyph = { kind: 'gun_system' }
const G_SPECIAL: BranchGlyph = { kind: 'special' }
const G_AVN_ATK: BranchGlyph = { kind: 'aviation', ch: 'A' }
const G_AVN_UTL: BranchGlyph = { kind: 'aviation', ch: 'U' }
const G_DEFAULT: BranchGlyph = { kind: 'default' }

// 전용 글리프가 없는 병과의 폴백 — 부대코드 토큰을 글자로 얹는다.
// 이 폴백이 생기기 전에는 전용 글리프가 드롭다운 등재 조건이었고(test_invariants
// TestFrontendSidcMirror), 그래서 병과 목록이 41개에서 멈춰 있었다. 지도 canvas 는
// milsymbol 이 표준 아이콘을 그리지만 MiniSym(DOM)은 이 descriptor 만 보므로,
// 글리프가 없으면 목록에서 전부 같은 점으로 보이는 게 그 조건의 이유였다.
// 위 G_* 들과 같은 이유로 모듈 로드 시 1회만 만든다(60fps 렌더 루프).
const G_TOKEN_TEXT: Record<string, BranchGlyph> = Object.fromEntries(
  Object.entries(SIDC_BRANCH_TO_TOKEN).map(([code, tok]) => [code, { kind: 'text', ch: tok }]),
)

export function getBranchGlyph(branch: string): BranchGlyph {
  switch (branch) {
    case '121100': return G_CROSS
    case '120500': return G_CIRCLE
    case '121300': return G_SLASH
    case '120400': return G_ANTITANK
    case '130300': return G_DOT             // 포병
    case '130300:4100': return G_MLRS       // 다연장로켓포
    case '130100': return G_GUN_SYS
    case '130101': return G_AD_GUN
    case '130300:4151': return G_MLRS_WH
    case '130300:0051': return G_DOT_WH
    case '130800': return G_MORTAR
    case '130802': return G_MORTAR_WH
    case '111000': return G_LIGHTNING
    case '140100': return G_CBRN
    case '150504': return G_TEXT_EA
    case '150500': return G_TEXT_ES
    case '990200': return G_TEXT_TOD
    case '990300': return G_TEXT_GSR
    case '151000': return G_TEXT_MI
    case '990400': return G_TEXT_TG
    case '990100': return G_TEXT_TACP
    case '140700': return G_CASTLE
    case '140700:0900': return G_CASTLE_CBT
    case '120600': return G_AVN_UTL
    case '120600:0300': return G_AVN_ATK
    case '160400': return G_ARCH
    case '141200': return G_TEXT_MP
    case '160600': return G_TEXT_CSS
    case '161100': return G_MAINTENANCE
    case '161300': return G_MEDICAL
    case '163400': return G_TEXT_S
    case '121700': return G_SPECIAL
    case '990500': return G_TEXT_MR
    case '990700': return G_TEXT_UNK
    case '990800': return G_TEXT_ROBOT
    case '990900': return G_TEXT_ADRN
    case '991000': return G_TEXT_MG
    case '991100': return G_TEXT_AC
    case '992100': return G_TEXT_LI
    case '992000': return G_TEXT_ADR
    case '121900': return G_UAV
    case '990600': return G_TEXT_UAV
    case '163600': return G_WHEEL
    case '130301': return G_SP_ARTY
    default:       return G_TOKEN_TEXT[branch] ?? G_DEFAULT
  }
}

const E_NONE: EchelonMark = { kind: 'none' }
const E_DOTS_1: EchelonMark = { kind: 'dots', n: 1 }
const E_DOTS_2: EchelonMark = { kind: 'dots', n: 2 }
const E_DOTS_3: EchelonMark = { kind: 'dots', n: 3 }
const E_BARS_1: EchelonMark = { kind: 'bars', n: 1 }
const E_BARS_2: EchelonMark = { kind: 'bars', n: 2 }
const E_BARS_3: EchelonMark = { kind: 'bars', n: 3 }
const E_SQUAD: EchelonMark = { kind: 'squad' }
const E_DIVISION: EchelonMark = { kind: 'division' }
const E_CORPS: EchelonMark = { kind: 'corps' }
const E_CARET: EchelonMark = { kind: 'caret' }

export function getEchelonMark(echelon: string): EchelonMark {
  switch (echelon) {
    case '12': return E_DOTS_1    // 분대
    case '13': return E_DOTS_2    // 반
    case '14': return E_DOTS_3    // 소대
    case '15': return E_BARS_1    // 중대
    case '19': return E_CARET     // 대 (^ — 한국군 커스텀)
    case '16': return E_BARS_2    // 대대
    case '17': return E_BARS_3    // 연대
    case '18': return E_SQUAD     // 여단 (×)
    case '21': return E_DIVISION  // 사단 (××)
    case '22': return E_CORPS     // 군단 (×××)
    default:   return E_NONE
  }
}

// ── Canvas renderers ─────────────────────────────────────────────────────────

// Half-width (px) the echelon mark occupies — used to lay out boundary clusters.
export function echelonMarkHalfWidth(mark: EchelonMark): number {
  if (mark.kind === 'dots') return mark.n === 1 ? 3 : mark.n === 2 ? 6 : 8
  if (mark.kind === 'bars') return mark.n === 1 ? 3 : mark.n === 2 ? 7 : 9
  if (mark.kind === 'squad') return 7
  if (mark.kind === 'division') return 14
  if (mark.kind === 'corps') return 21
  if (mark.kind === 'caret') return 7
  return 0
}

// Canonical echelon glyph, centered at (cx, cy). Single source for both the
// unit-symbol marker (drawn above the frame) and boundary-line clusters — keep
// the geometry here only.
export function drawEchelonGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, mark: EchelonMark, color: string) {
  ctx.save()
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.5
  switch (mark.kind) {
    case 'dots': {
      const positions = mark.n === 1 ? [0] : mark.n === 2 ? [-3, 3] : [-5, 0, 5]
      ctx.beginPath()
      for (const dx of positions) ctx.arc(cx + dx, cy, 2.2, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'bars': {
      const positions = mark.n === 1 ? [0] : mark.n === 2 ? [-4, 4] : [-6, 0, 6]
      ctx.beginPath()
      for (const dx of positions) { ctx.moveTo(cx + dx, cy - 3); ctx.lineTo(cx + dx, cy + 5) }
      ctx.stroke()
      break
    }
    case 'squad':
      ctx.beginPath()
      ctx.moveTo(cx - 6, cy + 4); ctx.lineTo(cx + 6, cy - 4)
      ctx.moveTo(cx + 6, cy + 4); ctx.lineTo(cx - 6, cy - 4)
      ctx.stroke()
      break
    case 'caret':
      ctx.beginPath()
      ctx.moveTo(cx - 6, cy + 4); ctx.lineTo(cx, cy - 4); ctx.lineTo(cx + 6, cy + 4)
      ctx.stroke()
      break
    case 'division':
      ctx.beginPath()
      ctx.moveTo(cx - 13, cy + 4); ctx.lineTo(cx - 1, cy - 4)
      ctx.moveTo(cx - 1, cy + 4); ctx.lineTo(cx - 13, cy - 4)
      ctx.moveTo(cx + 1, cy + 4); ctx.lineTo(cx + 13, cy - 4)
      ctx.moveTo(cx + 13, cy + 4); ctx.lineTo(cx + 1, cy - 4)
      ctx.stroke()
      break
    case 'corps':
      ctx.beginPath()
      ctx.moveTo(cx - 20, cy + 4); ctx.lineTo(cx - 8, cy - 4)
      ctx.moveTo(cx - 8, cy + 4); ctx.lineTo(cx - 20, cy - 4)
      ctx.moveTo(cx - 6, cy + 4); ctx.lineTo(cx + 6, cy - 4)
      ctx.moveTo(cx + 6, cy + 4); ctx.lineTo(cx - 6, cy - 4)
      ctx.moveTo(cx + 8, cy + 4); ctx.lineTo(cx + 20, cy - 4)
      ctx.moveTo(cx + 20, cy + 4); ctx.lineTo(cx + 8, cy - 4)
      ctx.stroke()
      break
    default: break
  }
  ctx.restore()
}

export function drawEchelonMarker(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, echelon: string, color: string) {
  drawEchelonGlyph(ctx, x, y - size * 0.62, getEchelonMark(echelon), color)
}

export function drawBranchIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, branch: string, color: string, side?: string) {
  const w = size * 0.34, h = size * 0.24
  const glyph = getBranchGlyph(branch)
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.6
  switch (glyph.kind) {
    case 'cross':
      ctx.beginPath()
      ctx.moveTo(x - w, y - h); ctx.lineTo(x + w, y + h)
      ctx.moveTo(x + w, y - h); ctx.lineTo(x - w, y + h)
      ctx.stroke()
      break
    case 'circle':
      ctx.beginPath(); ctx.ellipse(x, y, w * 0.75, h * 0.75, 0, 0, Math.PI * 2); ctx.stroke()
      break
    case 'slash':
      ctx.beginPath(); ctx.moveTo(x - w, y + h); ctx.lineTo(x + w, y - h); ctx.stroke()
      break
    case 'antitank': {
      // Large upward chevron spanning frame (2525D)
      if (side === 'red') {
        // Narrower/taller chevron fitted to diamond frame edges
        // Use frame dimensions (size*0.9 × size*0.58), not glyph w/h
        const dhh = size * 0.58 * 0.7, dhw = size * 0.9 * 0.55
        const baseOff = dhh * 0.44, peakOff = dhh * 0.97
        const baseHW = dhw * (1 - 0.44)
        ctx.beginPath()
        ctx.moveTo(x - baseHW, y + baseOff)
        ctx.lineTo(x, y - peakOff)
        ctx.lineTo(x + baseHW, y + baseOff)
        ctx.stroke()
      } else {
        const aw = size * 0.42, ah = size * 0.27
        ctx.beginPath()
        ctx.moveTo(x - aw, y + ah)
        ctx.lineTo(x, y - ah * 0.96)
        ctx.lineTo(x + aw, y + ah)
        ctx.stroke()
      }
      break
    }
    case 'dot':
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill()
      break
    case 'dot_wheeled': {
      // Filled dot (artillery) + wheeled modifier (axle + two wheels)
      ctx.beginPath(); ctx.arc(x, y - h * 0.3, 3.5, 0, Math.PI * 2); ctx.fill()
      // Axle
      const dwAxle = y + h * 0.5
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, dwAxle); ctx.lineTo(x + w * 0.8, dwAxle); ctx.stroke()
      // Wheels
      const dwr = Math.max(2, h * 0.22)
      ctx.beginPath(); ctx.arc(x - w * 0.8, dwAxle + dwr * 0.5, dwr, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.arc(x + w * 0.8, dwAxle + dwr * 0.5, dwr, 0, Math.PI * 2); ctx.stroke()
      break
    }
    case 'text': {
      const fs = glyph.ch.length > 1 ? 9 : 11
      ctx.font = `bold ${fs}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(glyph.ch, x, y + 0.5)
      break
    }
    case 'lightning': {
      // Z-shaped zigzag stroke (2525D signal/communications)
      const zw = size * 0.42, zh = size * 0.27
      const k = zh * 0.2
      ctx.beginPath()
      ctx.moveTo(x - zw, y - zh)
      ctx.lineTo(x, y + k)
      ctx.lineTo(x, y - k)
      ctx.lineTo(x + zw, y + zh)
      ctx.stroke()
      break
    }
    case 'arch': {
      // Ω — semicircle top + two legs
      const aw = w * 0.7, ah = h * 0.9
      ctx.beginPath()
      ctx.arc(x, y - ah * 0.1, aw, Math.PI, 0)
      ctx.stroke()
      // left leg
      ctx.beginPath(); ctx.moveTo(x - aw, y - ah * 0.1); ctx.lineTo(x - aw, y + ah); ctx.stroke()
      // right leg
      ctx.beginPath(); ctx.moveTo(x + aw, y - ah * 0.1); ctx.lineTo(x + aw, y + ah); ctx.stroke()
      break
    }
    case 'uav': {
      // Filled wing/chevron (2525D UAS) — land frame, not air frame
      const sw = w
      ctx.beginPath()
      ctx.moveTo(x - sw, y - h * 0.65)
      ctx.lineTo(x, y + h * 0.15)
      ctx.lineTo(x + sw, y - h * 0.65)
      ctx.lineTo(x + sw, y - h * 0.3)
      ctx.lineTo(x, y + h * 0.7)
      ctx.lineTo(x - sw, y - h * 0.3)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'castle': {
      // ┌┬┐ castle/engineer gate — horizontal top + 3 verticals
      const cw = w * 0.6, ch = h * 0.65
      ctx.beginPath()
      // top horizontal
      ctx.moveTo(x - cw, y - ch); ctx.lineTo(x + cw, y - ch)
      // left vertical
      ctx.moveTo(x - cw, y - ch); ctx.lineTo(x - cw, y + ch)
      // center vertical
      ctx.moveTo(x, y - ch); ctx.lineTo(x, y + ch)
      // right vertical
      ctx.moveTo(x + cw, y - ch); ctx.lineTo(x + cw, y + ch)
      ctx.stroke()
      break
    }
    case 'mortar': {
      // Stroked circle + vertical line + upward chevron (2525D)
      const mr = Math.max(2.5, h * 0.35)
      ctx.beginPath(); ctx.arc(x, y + h * 0.55, mr, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x, y + h * 0.55 - mr); ctx.lineTo(x, y - h * 0.5); ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(x - w * 0.35, y - h * 0.15)
      ctx.lineTo(x, y - h)
      ctx.lineTo(x + w * 0.35, y - h * 0.15)
      ctx.stroke()
      break
    }
    case 'mortar_wheeled': {
      // Mortar (circle+line+chevron) + wheeled modifier (axle+two wheels)
      const mr = Math.max(2.5, h * 0.3)
      const mortarY = y - h * 0.15
      // Circle
      ctx.beginPath(); ctx.arc(x, mortarY + h * 0.55, mr, 0, Math.PI * 2); ctx.stroke()
      // Vertical line
      ctx.beginPath(); ctx.moveTo(x, mortarY + h * 0.55 - mr); ctx.lineTo(x, mortarY - h * 0.5); ctx.stroke()
      // Chevron
      ctx.beginPath()
      ctx.moveTo(x - w * 0.35, mortarY - h * 0.15)
      ctx.lineTo(x, mortarY - h)
      ctx.lineTo(x + w * 0.35, mortarY - h * 0.15)
      ctx.stroke()
      // Axle (horizontal bar)
      const axleY = y + h * 0.7
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, axleY); ctx.lineTo(x + w * 0.8, axleY); ctx.stroke()
      // Wheels
      const wr = Math.max(2, h * 0.22)
      ctx.beginPath(); ctx.arc(x - w * 0.8, axleY + wr * 0.5, wr, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.arc(x + w * 0.8, axleY + wr * 0.5, wr, 0, Math.PI * 2); ctx.stroke()
      break
    }
    case 'wheel': {
      // ⊗ circle + 6 radial spokes at 60° intervals
      const wr = Math.min(w, h) * 1.1
      ctx.beginPath(); ctx.arc(x, y, wr, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(a) * wr, y + Math.sin(a) * wr)
      }
      ctx.stroke()
      break
    }
    case 'sp_arty': {
      // Horizontal capsule (stadium) + filled inner circle (2525D self-propelled)
      const cr = h * 0.62, cw = w * 0.48
      ctx.beginPath()
      ctx.moveTo(x - cw, y - cr)
      ctx.lineTo(x + cw, y - cr)
      ctx.arc(x + cw, y, cr, -Math.PI / 2, Math.PI / 2)
      ctx.lineTo(x - cw, y + cr)
      ctx.arc(x - cw, y, cr, Math.PI / 2, -Math.PI / 2)
      ctx.closePath(); ctx.stroke()
      ctx.beginPath(); ctx.arc(x, y, cr * 0.55, 0, Math.PI * 2); ctx.fill()
      break
    }
    case 'mlrs': {
      // ∧∧ double chevron (top) + filled dot (bottom)
      const mw = w * 0.7, mh = h * 0.5
      ctx.beginPath()
      // upper chevron
      ctx.moveTo(x - mw, y - mh * 0.2)
      ctx.lineTo(x, y - mh * 1.6)
      ctx.lineTo(x + mw, y - mh * 0.2)
      // lower chevron
      ctx.moveTo(x - mw, y + mh * 0.5)
      ctx.lineTo(x, y - mh * 0.9)
      ctx.lineTo(x + mw, y + mh * 0.5)
      ctx.stroke()
      // dot below
      ctx.beginPath(); ctx.arc(x, y + h * 0.6, 2.5, 0, Math.PI * 2); ctx.fill()
      break
    }
    case 'mlrs_wheeled': {
      // MLRS (double chevron + filled dot) + wheeled modifier (axle + two wheels)
      const mw2 = w * 0.7, mh2 = h * 0.5
      const mlrsY = y - h * 0.2
      // upper chevron
      ctx.beginPath()
      ctx.moveTo(x - mw2, mlrsY - mh2 * 0.2)
      ctx.lineTo(x, mlrsY - mh2 * 1.6)
      ctx.lineTo(x + mw2, mlrsY - mh2 * 0.2)
      // lower chevron
      ctx.moveTo(x - mw2, mlrsY + mh2 * 0.5)
      ctx.lineTo(x, mlrsY - mh2 * 0.9)
      ctx.lineTo(x + mw2, mlrsY + mh2 * 0.5)
      ctx.stroke()
      // filled dot
      ctx.beginPath(); ctx.arc(x, mlrsY + h * 0.4, 2.5, 0, Math.PI * 2); ctx.fill()
      // Axle
      const axleY2 = y + h * 0.7
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, axleY2); ctx.lineTo(x + w * 0.8, axleY2); ctx.stroke()
      // Wheels
      const wr2 = Math.max(2, h * 0.22)
      ctx.beginPath(); ctx.arc(x - w * 0.8, axleY2 + wr2 * 0.5, wr2, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.arc(x + w * 0.8, axleY2 + wr2 * 0.5, wr2, 0, Math.PI * 2); ctx.stroke()
      break
    }
    case 'special': {
      const fw = size * 0.45, fh = size * 0.29
      // Diagonal X spanning frame
      ctx.beginPath()
      ctx.moveTo(x - fw, y - fh); ctx.lineTo(x + fw, y + fh)
      ctx.moveTo(x - fw, y + fh); ctx.lineTo(x + fw, y - fh)
      ctx.stroke()
      // Clear center for text
      const tw = size * 0.16, th = size * 0.14
      ctx.fillStyle = side === 'red' ? 'rgba(254,226,226,0.92)' : 'rgba(219,234,254,0.92)'
      ctx.fillRect(x - tw, y - th, tw * 2, th * 2)
      // Text "특"
      ctx.fillStyle = color
      ctx.font = `bold 10px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText('특', x, y + 0.5)
      break
    }
    case 'gun_system': {
      const fw = size * 0.45, fh = size * 0.29
      ctx.beginPath()
      ctx.moveTo(x - fw, y + fh)
      ctx.bezierCurveTo(x - fw, y - fh * 0.2, x + fw, y - fh * 0.2, x + fw, y + fh)
      ctx.stroke()
      break
    }
    case 'aviation': {
      const bw = size * 0.32, bh = size * 0.12, by = size * 0.06
      // Left triangle (filled)
      ctx.beginPath()
      ctx.moveTo(x - bw, y + by - bh); ctx.lineTo(x, y + by); ctx.lineTo(x - bw, y + by + bh)
      ctx.closePath(); ctx.fill()
      // Right triangle (filled)
      ctx.beginPath()
      ctx.moveTo(x + bw, y + by - bh); ctx.lineTo(x, y + by); ctx.lineTo(x + bw, y + by + bh)
      ctx.closePath(); ctx.fill()
      // Letter above bowtie
      ctx.font = `bold 8px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(glyph.ch, x, y - size * 0.14)
      break
    }
    case 'cbrn': {
      const sw = size * 0.28, sh = size * 0.2
      // Curve 1: bottom-left → top-right
      ctx.beginPath()
      ctx.moveTo(x - sw * 0.7, y + sh)
      ctx.bezierCurveTo(x - sw * 0.7, y, x - sw * 0.35, y - sh * 0.6, x + sw, y - sh * 0.75)
      ctx.stroke()
      // Curve 2: bottom-right → top-left
      ctx.beginPath()
      ctx.moveTo(x + sw * 0.7, y + sh)
      ctx.bezierCurveTo(x + sw * 0.7, y, x + sw * 0.35, y - sh * 0.6, x - sw, y - sh * 0.75)
      ctx.stroke()
      // Dots at top ends
      ctx.beginPath(); ctx.arc(x - sw, y - sh * 0.75, 2.2, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.arc(x + sw, y - sh * 0.75, 2.2, 0, Math.PI * 2); ctx.fill()
      break
    }
    case 'maintenance': {
      const bx = size * 0.34, by = size * 0.19
      // Left bracket )
      ctx.beginPath()
      ctx.moveTo(x - bx, y - by)
      ctx.quadraticCurveTo(x - bx * 0.5, y, x - bx, y + by)
      ctx.stroke()
      // Right bracket (
      ctx.beginPath()
      ctx.moveTo(x + bx, y - by)
      ctx.quadraticCurveTo(x + bx * 0.5, y, x + bx, y + by)
      ctx.stroke()
      // Horizontal bar
      ctx.beginPath()
      ctx.moveTo(x - bx * 0.6, y)
      ctx.lineTo(x + bx * 0.6, y)
      ctx.stroke()
      break
    }
    case 'medical': {
      const fw = size * 0.45, fh = size * 0.29
      ctx.beginPath()
      ctx.moveTo(x, y - fh); ctx.lineTo(x, y + fh)
      ctx.moveTo(x - fw, y); ctx.lineTo(x + fw, y)
      ctx.stroke()
      break
    }
    case 'castle_cbt': {
      // Castle (┌┬┐) shifted down + "CBT" text above
      const cw2 = w * 0.6, ch2 = h * 0.65
      const castleY = y + h * 0.2
      ctx.beginPath()
      ctx.moveTo(x - cw2, castleY - ch2); ctx.lineTo(x + cw2, castleY - ch2)
      ctx.moveTo(x - cw2, castleY - ch2); ctx.lineTo(x - cw2, castleY + ch2)
      ctx.moveTo(x, castleY - ch2); ctx.lineTo(x, castleY + ch2)
      ctx.moveTo(x + cw2, castleY - ch2); ctx.lineTo(x + cw2, castleY + ch2)
      ctx.stroke()
      ctx.font = `bold 7px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText('CBT', x, y - h * 0.7)
      break
    }
    case 'ad_gun': {
      // gun_system bowl arc (scaled to fit) + 3 antenna lines on top
      const fw2 = size * 0.35, fh2 = size * 0.22
      const bowlCY = y + size * 0.1
      ctx.beginPath()
      ctx.moveTo(x - fw2, bowlCY + fh2)
      ctx.bezierCurveTo(x - fw2, bowlCY - fh2 * 0.2, x + fw2, bowlCY - fh2 * 0.2, x + fw2, bowlCY + fh2)
      ctx.stroke()
      const peakY = bowlCY - fh2 * 0.2
      const antLong = size * 0.24
      const antShort = size * 0.14
      const antSpread = fw2 * 0.45
      ctx.beginPath()
      ctx.moveTo(x - antSpread, peakY); ctx.lineTo(x - antSpread, peakY - antShort)
      ctx.moveTo(x, peakY); ctx.lineTo(x, peakY - antLong)
      ctx.moveTo(x + antSpread, peakY); ctx.lineTo(x + antSpread, peakY - antShort)
      ctx.stroke()
      break
    }
    case 'default':
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill()
      break
  }
  ctx.restore()
}

const SOLID_DASH: number[] = []

// ── 부대 그림 표시 스킨(FP-056 W2) ───────────────────────────────────────────
// 사용 중 그림 묶음에 이 부대의 그림이 준비돼 있으면 부호 대신 그림을 size 정사각에 비율 유지로
// 그리고, 제대 표지·단대호는 부호 때와 같은 자리에 얹는다. 그림+테두리는 (그림, size, side, dashed,
// status, dpr) 키의 오프스크린 캔버스로 구워 60fps 루프에서 매 프레임 확대·축소를 피한다.
// 테두리: 계획 부대(dashed)=점선 사각형, 교전·사격 중=기존 강조색 사각형, 그 밖=없음.
const SKIN_CACHE_LIMIT = 256
const skinCache = new Map<string, HTMLCanvasElement>()
const SKIN_PAD = 3 // 테두리 선이 잘리지 않게 둘레 여유(px)

function paintSkin(c: CanvasRenderingContext2D, cx: number, cy: number, size: number, img: HTMLImageElement, border: string | null, lineWidth: number, dashed: boolean) {
  const nw = img.naturalWidth || 1, nh = img.naturalHeight || 1 // 크기 없는 SVG 는 정사각으로 본다
  const k = size / Math.max(nw, nh)
  const w = nw * k, h = nh * k
  c.drawImage(img, cx - w / 2, cy - h / 2, w, h)
  if (!border) return
  c.save()
  c.strokeStyle = border; c.lineWidth = lineWidth
  if (dashed) c.setLineDash([5, 4])
  c.strokeRect(cx - size / 2, cy - size / 2, size, size)
  c.restore()
}

// 단대호 — milsymbolAdapter.composeAmplifiers 와 같은 자리(그림 상자를 프레임으로 본다)·같은 글자 크기.
// 그 함수는 milsymbol 프레임 메타데이터에 묶여 있어 그대로 못 쓴다.
function drawSkinAmplifiers(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, amp: UnitAmplifiers) {
  const unitPx = (size * 0.58) / 100 // 200-공간 1단위(어댑터 LEGACY_FRAME_H_RATIO·INFO_SIZE 60·AMP_GAP 20)
  const fontPx = 60 * unitPx, gap = 20 * unitPx
  const left = x - size / 2 - gap, right = x + size / 2 + gap
  const upperMid = y - size / 4, lowerBase = y + size / 2 + 10 * unitPx
  ctx.save()
  ctx.font = `${fontPx}px Arial`
  ctx.fillStyle = amp.color ?? '#000'
  const put = (text: string | undefined, tx: number, ty: number, align: CanvasTextAlign, base: CanvasTextBaseline) => {
    if (!text) return
    ctx.textAlign = align; ctx.textBaseline = base
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineJoin = 'round'   // 지형 바탕에서 읽히게 흰 테
    ctx.strokeText(text, tx, ty)
    ctx.fillText(text, tx, ty)
  }
  put(amp.reinforcedReduced, right, upperMid, 'left', 'middle')
  put(amp.leftText, left, upperMid, 'right', 'middle')
  put(amp.uniqueDesignation, left, lowerBase, 'right', 'alphabetic')
  put(amp.higherFormation, right, lowerBase, 'left', 'alphabetic')
  if (amp.note) {
    const below = amp.uniqueDesignation || amp.higherFormation ? lowerBase + fontPx * 0.2 : y + size / 2
    put(amp.note, x, below + fontPx * 0.15, 'center', 'top')
  }
  ctx.restore()
}

function drawSkinUnit(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, side: string, sidc: string, status: string, dashed: boolean, img: HTMLImageElement, amp?: UnitAmplifiers) {
  const strokeColor = side === 'blue' ? CLR.SIDE_BLUE_DEEPER : CLR.SYMBOL_RED_STROKE
  const hot = status === 'engaged' || status === 'firing'
  const border = hot ? (status === 'engaged' ? CLR.STATUS_ENGAGED : CLR.STATUS_FIRING) : dashed ? strokeColor : null
  const lineWidth = hot ? 3 : 2
  const dpr = Math.max((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2)
  const box = size + SKIN_PAD * 2
  const key = `${img.src}|${size}|${side}|${dashed}|${status}|${dpr}`
  let baked = skinCache.get(key)
  if (!baked && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(box * dpr); canvas.height = Math.ceil(box * dpr)
    const c = canvas.getContext('2d')
    if (c) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      paintSkin(c, box / 2, box / 2, size, img, border, lineWidth, dashed)
      if (skinCache.size >= SKIN_CACHE_LIMIT) skinCache.clear()
      skinCache.set(key, canvas)
      baked = canvas
    }
  }
  if (baked) ctx.drawImage(baked, x - box / 2, y - box / 2, box, box)
  else paintSkin(ctx, x, y, size, img, border, lineWidth, dashed) // 오프스크린 캔버스를 못 만드는 환경
  const parts = parseSidcParts(sidc)
  if (parts) drawEchelonMarker(ctx, x, y, size, parts.echelon, strokeColor)
  if (amp) drawSkinAmplifiers(ctx, x, y, size, amp)
}

// unitCode: 부대 코드 — 그림 묶음의 부대 코드 예외 줄을 찾을 때만 쓴다(없으면 병종 줄만 본다).
export function drawMilitarySymbol(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, side: string, sidc: string, status: string, dashed = false, specRev?: SpecRevRef | null, amp?: UnitAmplifiers, unitCode?: string): boolean {
  // 부대 그림 스킨(FP-056) — 그림이 준비돼 있을 때만. 로드 전·실패·그림 없음은 아래 부호 경로 그대로.
  const skin = resolveSkinImage(sidc, side, unitCode)
  if (skin) {
    drawSkinUnit(ctx, x, y, size, side, sidc, status, dashed, skin, amp)
    return true
  }
  // milsymbol 경로(피처 플래그, 기본 off — lib/sidc/flag.ts) — 미로드·실패 시 아래 레거시로 폴백
  // specRev: 커스텀 부호의 revision pin(과거 보존) — milsymbol 경로만 해석, 레거시는 명부 spec 미사용
  // amp: 단대호(부호 옆 번호) — milsymbol 경로만 그린다(레거시 벡터 경로는 무시)
  if (milsymbolEnabled() && drawMilsymbolUnit(ctx, x, y, size, sidc, dashed, specRev, amp)) return true
  const parts = parseSidcParts(sidc)
  if (!parts) return false
  const isBlue = side === 'blue'
  const strokeColor = isBlue ? CLR.SIDE_BLUE_DEEPER : CLR.SYMBOL_RED_STROKE
  const fillColor = isBlue ? 'rgba(219,234,254,0.92)' : 'rgba(254,226,226,0.92)'
  const accentColor = status === 'engaged' ? CLR.STATUS_ENGAGED : status === 'firing' ? CLR.STATUS_FIRING : strokeColor
  const outlineWidth = status === 'engaged' || status === 'firing' ? 3 : 2
  const w = size * 0.9, h = size * 0.58
  ctx.save()
  ctx.beginPath(); ctx.arc(x, y, size * 0.46, 0, Math.PI * 2)
  ctx.fillStyle = isBlue ? 'rgba(15,23,42,0.22)' : 'rgba(30,10,10,0.22)'; ctx.fill()
  ctx.lineWidth = outlineWidth; ctx.strokeStyle = accentColor; ctx.fillStyle = fillColor
  if (dashed) ctx.setLineDash([5, 4])   // 2525 planned/anticipated: dashed frame only
  if (side === 'red') {
    ctx.beginPath(); ctx.moveTo(x, y - h * 0.7); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x, y + h * 0.7); ctx.lineTo(x - w * 0.55, y); ctx.closePath(); ctx.fill(); ctx.stroke()
  } else {
    const left = x - w * 0.5, top = y - h * 0.5, r = 5
    ctx.beginPath(); ctx.moveTo(left + r, top); ctx.lineTo(left + w - r, top); ctx.quadraticCurveTo(left + w, top, left + w, top + r)
    ctx.lineTo(left + w, top + h - r); ctx.quadraticCurveTo(left + w, top + h, left + w - r, top + h)
    ctx.lineTo(left + r, top + h); ctx.quadraticCurveTo(left, top + h, left, top + h - r)
    ctx.lineTo(left, top + r); ctx.quadraticCurveTo(left, top, left + r, top); ctx.closePath(); ctx.fill(); ctx.stroke()
  }
  ctx.setLineDash(SOLID_DASH)   // interior glyphs stay solid
  drawBranchIcon(ctx, x, y, size, parts.branchKey, strokeColor, side)
  drawEchelonMarker(ctx, x, y, size, parts.echelon, strokeColor)
  ctx.restore()
  // 단대호·소속(부호 옆 글자) — 레거시 벡터 경로도 그린다(운용자 2026-10-21 「단대부호에 소속 표시 꼭」)
  if (amp) drawSkinAmplifiers(ctx, x, y, size, amp)
  return true
}
