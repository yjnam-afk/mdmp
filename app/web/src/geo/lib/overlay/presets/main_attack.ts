// 주타격축선 — 접근로(avoap)와 같은 속 빈 넓은 화살표를 기본 굵기 2배로 그린다.
// 2525 도식에서 주공은 넓은 화살표, 조공은 가는 선 화살표라 "주공"은 속성이 아니라 부호다.
// 몸통 폭·화살촉·지형 드레이프·클릭 판정이 전부 굵기에서 파생되므로(aoa.ts·geometry.arrowWidthM·
// nativeLayer.axisArrowRing) 굵기 기본값만 바꾸면 셋이 어긋나지 않는다. 색은 aoa 기본값 그대로.
import type { LonLat } from '../types'
import type { PresetDefaults } from './index'
import { createDefault as aoaDefault } from './aoa'

export const MAIN_ATTACK_STROKE_WIDTH = 6   // 접근로 기본 3 의 2배 → 기본 밴드 폭 300m(접근로 150m)

export function createDefault(points: LonLat[]): PresetDefaults {
  const d = aoaDefault(points)
  return { ...d, style: { ...d.style, stroke_width: MAIN_ATTACK_STROKE_WIDTH } }
}

export { draw } from './aoa'
