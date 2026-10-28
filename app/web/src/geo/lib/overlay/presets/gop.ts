import type { LonLat } from '../types'
import type { PresetDefaults } from './index'
import { POINT_MARKER_MIN_STROKE } from './constants'

// 일반초 — ⊗(동그라미+X) 점 마커. 글리프는 fire_mark 의 ⊗ 를 그대로 재사용하고
// 라벨만 "일반초"로 미리 채운다 (buildShape 가 label 을 심으면 fire_mark.draw 가 렌더).
export { draw } from './fire_mark'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: POINT_MARKER_MIN_STROKE },
    label: { text: '일반초', anchor: 'center', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}
