import type { ShapeLabel, LonLat } from './types'

const DEFAULT_LABEL_FONT = '12px system-ui, sans-serif'
const DEFAULT_LABEL_COLOR = '#0f172a'

// 현재 라벨 배수(지상 고정 크기). 렌더 파이프라인(render.ts drawShape/drawPreset)이
// 셰이프마다 groundLabelScale 값을 세팅하고, drawLabel 이 이 값으로 텍스트를 스케일한다.
// → 공용 drawLabel 을 쓰는 대부분의 프리셋은 호출만으로 모든 라벨이 같은(지상 고정)
// 크기가 된다. 점 표지는 글리프가 symbolScale 로 감싸져 있어 보정값(gls/symbolScale)을
// 세팅한다. 단일 스레드 렌더 루프에서 set→사용이 동기적이라 전역이 안전하다.
let currentLabelScale = 1
export function setLabelScale(s: number): void { currentLabelScale = s }
export function getLabelScale(): number { return currentLabelScale }

// 선형 도식(통제선·이동로·전단·화력참조선) 라벨용 폰트 배수. 라벨을 "지상 고정 크기"로
// 만든다 — 기준점에서 동쪽 100m 지점을 투영해 pxPerM(축척)을 구하고 GROUND_M 미터에
// 해당하는 화면 px 로 그린다. 같은 줌이면 pxPerM 이 같아 라인 길이·위치와 무관하게 모든
// 라벨 크기가 동일하고(사용자 요구), 줌아웃하면 pxPerM 이 줄어 라벨도 함께 작아진다.
// 지오메트리와 같은 비율로 스케일하므로 라인을 압도하지 않는다. 극단 줌만 clamp.
export function groundLabelScale(
  project: (ll: LonLat) => { x: number; y: number },
  refLL: LonLat,
): number {
  const mPerDegLon = 111_111 * Math.cos((refLL[1] * Math.PI) / 180)
  const a = project(refLL)
  const b = project([refLL[0] + 100 / mPerDegLon, refLL[1]])
  const pxPerM = Math.hypot(b.x - a.x, b.y - a.y) / 100
  // MIN_PX: 편집기 기본 축척(작전지역 전체)에서 60m 는 4~6px 라 전투지경선 좌우 부대 표기·
  // 협조점 이름이 읽히지 않았다(운용자 지적 2026-09-03 "텍스트가 너무 작음"). 하한을 글자 크기
  // 기준 9px(12px 폰트의 0.8배)로 올린다 — 줌아웃해도 그 아래로는 안 줄어든다.
  const GROUND_M = 60, MIN_PX = 9, MAX_PX = 24, NOMINAL = 11
  return Math.max(MIN_PX, Math.min(MAX_PX, GROUND_M * pxPerM)) / NOMINAL
}

export function drawLabel(
  ctx: CanvasRenderingContext2D,
  at: { x: number; y: number },
  label: ShapeLabel,
) {
  ctx.save()
  // at 로 옮긴 뒤 currentLabelScale 로 스케일 → 텍스트·오프셋이 지상 고정 크기로 통일된다.
  ctx.translate(at.x, at.y)
  ctx.scale(currentLabelScale, currentLabelScale)
  ctx.font = label.font ?? DEFAULT_LABEL_FONT
  const text = label.text
  const m = ctx.measureText(text)
  const pad = 3
  const w = m.width + pad * 2
  const h = 14
  const off = label.offset ?? [0, -6]
  const x = off[0]
  const y = off[1]
  if (label.background) {
    ctx.fillStyle = label.background
    ctx.fillRect(x - w / 2, y - h + 2, w, h)
  }
  ctx.fillStyle = label.color ?? DEFAULT_LABEL_COLOR
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, x, y)
  ctx.restore()
}
