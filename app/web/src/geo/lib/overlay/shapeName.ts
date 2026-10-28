// 도형 종류 이름 — 속성 칸 제목과 레이어·그룹 목록 줄이 같이 쓴다.
import type { OverlayShape } from '@geo/lib/overlay/types'
import { PRESET_META } from '@geo/lib/overlay/presets'

export function shapeTypeLabel(shape: OverlayShape): string {
  if (shape.type === 'label' && typeof shape.pin === 'number') return '메모 핀'   // MDMP port
  if (shape.type === 'preset') return PRESET_META[shape.preset_id]?.label ?? shape.preset_id
  const labels: Record<string, string> = {
    line: '선', decorated_line: '장식선', arrow: '화살표',
    polygon: '폴리곤', circle: '원', label: '라벨', unit: '부대',
    boundary: '경계선', axis_arrow: '공격축선', attack_axis: '공격 전진축',
    movement_path: '기동경로', unit_link: '부대 연결선',
  }
  return labels[shape.type] ?? shape.type
}

// 목록 줄에 적는 이름 — 라벨을 붙여 둔 도형은 그 글자를, 아니면 종류 이름을 쓴다.
export function shapeRowName(shape: OverlayShape): string {
  const text = 'label' in shape ? shape.label?.text : undefined
  // MDMP port: 메모 핀 — 「핀 n: 내용」 (same caption as the pin list under the map)
  if (shape.type === 'label' && typeof shape.pin === 'number') return `핀 ${shape.pin}: ${text?.trim() ?? ''}`
  return text?.trim() || shapeTypeLabel(shape)
}
