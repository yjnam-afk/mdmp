// 끌어다 놓기 — 떨군 자리에 기본 크기 도형을 앉힌다.
//
// 크기는 미터가 아니라 **화면 픽셀**로 잡고 지리 좌표로 되돌린다. 미터로 못 박으면 줌 15에서
// 알맞은 크기가 줌 11에선 점으로 보인다. 픽셀로 잡으면 어느 축척에서나 같은 크기로 떨어진다.
import type { LonLat } from '@geo/lib/overlay/types'
import { toolMinPoints, type ToolId } from '@geo/store/overlayEditor'

// 떨군 자리에서 재는 반지름(px). 편집기 기본 진입(인제 AO, 약 15 m/px)에서 지름 140px 이
// 2km 남짓 — 집결지·화력격멸지역이 교리상 쓰는 크기다.
const R = 70

// 작전지역을 가로지르는 선은 2km 로는 짧다(통제선·전진축은 5~20km). 지름 300px ≈ 4.5km.
// 견제·전투진지·고착은 실제로도 짧은 것이라 여기 넣지 않는다.
const R_LONG = 150
const CROSSING = new Set<ToolId>([
  'boundary', 'preset:pl', 'preset:aoa', 'preset:avoap', 'preset:main_attack', 'preset:route', 'preset:infil',
  'movement_path',
])

// 두 점이 중심과 가장자리인 것들 — 나머지 두 점짜리는 양 끝이다(통제선·견제 등).
const CENTER_EDGE = new Set<ToolId>(['preset:obj', 'preset:nai', 'preset:tai'])

// 화면 좌표(px)로 본뜬 뒤 unproject 로 지리 좌표를 만든다.
export function dropPoints(
  tool: ToolId,
  at: { x: number; y: number },
  unproject: (p: { x: number; y: number }) => LonLat,
): LonLat[] {
  const p = (dx: number, dy: number) => unproject({ x: at.x + dx, y: at.y + dy })
  const min = toolMinPoints(tool)

  if (min === 1) return [p(0, 0)]
  // 부대는 둘째 점이 방향 — 기본은 정북.
  if (tool === 'unit') return [p(0, 0), p(0, -R)]
  if (min >= 3) return [p(-R, -R), p(R, -R), p(R, R), p(-R, R)]
  if (CENTER_EDGE.has(tool)) return [p(0, 0), p(R, 0)]
  const half = CROSSING.has(tool) ? R_LONG : R
  return [p(-half, 0), p(half, 0)]
}
