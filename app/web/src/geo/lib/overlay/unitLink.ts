// 부대 연결선(unit_link, FP-015) 해석기. 링크는 좌표를 저장하지 않고 unit_ids 만 들고 있다 —
// 그리기·판정 직전에 이 함수로 부대 부호 중심을 모아 `points` 를 채운 복사본을 만든다.
// 그래서 부대를 옮기면 선이 따라오고(라이브 드래그가 접힌 목록을 넣으면 끌리는 중에도),
// 부대를 지우면 앵커가 빠진다. 이동 전파 코드가 없는 대신 매 프레임 O(n) 으로 푼다.
import type { OverlayShape } from './types'

// 선이 되려면 앵커가 둘은 있어야 한다 — 그 미만은 그리지도 잡히지도 않는다(소거는 W3 몫).
export const MIN_LINK_ANCHORS = 2

// `shapes` 의 unit_link 를 해석된 복사본으로 바꿔 돌려준다. 앵커는 `anchors` 에서 찾는다 —
// 편집기는 레이어별로 따로 그리므로 그 레이어 목록이 아니라 전체 목록을 넣어야 한다
// (링크와 멤버가 다른 레이어에 있을 수 있다). unit_ids 순서 유지, 없는 id·unit 이 아닌 id 는
// 건너뛴다. 원본 배열·도형은 손대지 않는다.
// 앵커가 셋 이상이면 **고리로 닫는다**(첫 점을 끝에 한 번 더) — 클릭 순서대로만 이으면 처음과
// 끝 부대가 안 이어져 "한쪽이 빠진" 묶음이 된다(운용자 지적 2026-09-15). 닫는 구간을 points 에
// 넣어 두면 그리기·판정·라벨(가장 긴 구간)이 따로 손볼 것 없이 같이 닫힌다.
export function resolveUnitLinks(shapes: OverlayShape[], anchors: OverlayShape[] = shapes): OverlayShape[] {
  if (!shapes.some(sh => sh.type === 'unit_link')) return shapes
  const byId = new Map<string, OverlayShape>()
  for (const sh of anchors) if (sh.type === 'unit' && sh.points.length >= 1) byId.set(sh.id, sh)
  const out: OverlayShape[] = []
  for (const sh of shapes) {
    if (sh.type !== 'unit_link') { out.push(sh); continue }
    const points = sh.unit_ids.flatMap(id => {
      const u = byId.get(id)
      return u ? [u.points[0]] : []
    })
    if (points.length < MIN_LINK_ANCHORS) continue
    out.push({ ...sh, points: points.length >= 3 ? [...points, points[0]] : points })
  }
  return out
}

// 배치 도형 — 지물(통제수단·전술 도식)이 아니라 부대가 놓인 상태다. 승인 발행 도면·조건 앵커·
// 실행 점검이 "지물만" 셀 때 부대와 같은 편에서 빠진다. 링크는 부대에 매인 것이라 부대와 함께 간다.
export function isPlacementShape(shape: OverlayShape): boolean {
  return shape.type === 'unit' || shape.type === 'movement_path' || shape.type === 'unit_link'
}

// 가지치기 — 도면에 없는 unit id 를 모든 링크에서 빼고, 앵커가 2개 미만이면 링크도 뺀다.
// 부대 삭제·레이어 교체 뒤에 돌려 유령 링크(보이지도 잡히지도 않는데 목록에 남는 것)를 막는다.
// 바뀐 게 없으면 같은 배열을 돌려준다.
export function pruneUnitLinks(shapes: OverlayShape[]): OverlayShape[] {
  if (!shapes.some(sh => sh.type === 'unit_link')) return shapes
  const units = new Set(shapes.filter(sh => sh.type === 'unit').map(sh => sh.id))
  let changed = false
  const out: OverlayShape[] = []
  for (const sh of shapes) {
    if (sh.type !== 'unit_link') { out.push(sh); continue }
    const kept = sh.unit_ids.filter(id => units.has(id))
    if (kept.length === sh.unit_ids.length) { out.push(sh); continue }
    changed = true
    if (kept.length >= MIN_LINK_ANCHORS) out.push({ ...sh, unit_ids: kept })
  }
  return changed ? out : shapes
}

// 재매핑 — 새 id 를 받은 복사 묶음(붙여넣기·복제·보관함·불러오기) 안에서 링크가 가리키는 멤버를
// 새 id 로 바꾼다. 묶음에 같이 안 온 멤버는 뺀다(원본을 계속 가리키게 두면 같은 부대 위에 링크가
// 겹쳐 쌓여 정리할 길이 없다) — 링크 혼자 복사하면 앵커 0 이라 링크가 생기지 않는다.
// idMap = 옛 id → 새 id. 링크가 아닌 도형은 그대로.
export function remapUnitLinks(batch: OverlayShape[], idMap: ReadonlyMap<string, string>): OverlayShape[] {
  if (!batch.some(sh => sh.type === 'unit_link')) return batch
  const out: OverlayShape[] = []
  for (const sh of batch) {
    if (sh.type !== 'unit_link') { out.push(sh); continue }
    const ids = sh.unit_ids.flatMap(id => { const n = idMap.get(id); return n ? [n] : [] })
    if (ids.length >= MIN_LINK_ANCHORS) out.push({ ...sh, unit_ids: ids })
  }
  return out
}
