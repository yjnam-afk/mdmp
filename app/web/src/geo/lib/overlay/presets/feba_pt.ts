import type { LonLat } from '../types'
import type { PresetDefaults } from './index'
import { POINT_MARKER_MIN_STROKE } from './constants'

// 전단(점) — ⊗(동그라미+X) 점 마커. 글리프는 fire_mark 의 ⊗ 를 그대로 재사용하고
// 라벨만 "전단"으로 미리 채운다. (기존 feba 는 폴리라인(선) 버전으로 별개.)
export { draw } from './fire_mark'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: '#0f172a', stroke_width: POINT_MARKER_MIN_STROKE },
    label: { text: '전단', anchor: 'center', color: '#0f172a', font: 'bold 11px system-ui' },
  }
}
