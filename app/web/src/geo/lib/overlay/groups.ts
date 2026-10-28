// 부대 그룹화(move-group) 헬퍼. 그룹은 shape 의 `group?: string` 필드 하나로 표현되고,
// 같은 group id 를 공유하는 도형들이 함께 선택·이동한다. 저장은 overlays JSONB 에 그대로
// 실려 리로드·다른 뷰어에도 유지된다(백엔드 무변경 — layer 필드와 같은 방식).
import type { OverlayShape } from '@geo/lib/overlay/types'

// makeId(store) 와 같은 형식의 그룹 id — 시각적 구분을 위해 접두만 다르게.
export function makeGroupId(): string {
  return `g_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

// 주어진 id 들을 그룹 단위로 확장한다: 어떤 id 가 그룹에 속하면 그 그룹 전원을 포함시킨다.
// 평범한 클릭·마퀴 선택에서 "멤버 하나를 고르면 그룹 전체가 선택"되도록 하는 단일 관문.
// (그룹을 편집하려 멤버 하나만 정밀 선택하는 경로는 toggleInSelection — 확장하지 않는다.)
export function expandGroups(shapes: OverlayShape[], ids: Iterable<string>): string[] {
  const idSet = new Set(ids)
  const groups = new Set<string>()
  for (const sh of shapes) if (idSet.has(sh.id) && sh.group) groups.add(sh.group)
  if (groups.size === 0) return [...idSet]
  const out = new Set(idSet)
  for (const sh of shapes) if (sh.group && groups.has(sh.group)) out.add(sh.id)
  return [...out]
}

// 식구가 둘 이상이어야 그룹이다 — 해제·삭제로 하나만 남은 묶음은 그룹 목록에서 뺀다
// (운용자 지시 2026-09-09 "그룹에는 진짜 그룹만"). 남은 하나는 그냥 도형 한 개로 선다.
export const MIN_GROUP_SIZE = 2

// 그룹이 만들어진 시각 — makeGroupId 의 `g_<ms>_<rand>` 에서 읽는다. 형식이 다른 옛 id 는
// 0 으로 보고 뒤(오래된 쪽)로 민다.
function createdAt(groupId: string): number {
  const t = Number(groupId.split('_')[1])
  return Number.isFinite(t) ? t : 0
}

export type GroupInfo = { id: string; n: number; name: string; members: OverlayShape[] }

// 그룹 이름 — 운용자가 고쳐 둔 이름(식구가 들고 있는 group_name)이 있으면 그것을, 없으면
// 만든 순서로 매기는 '그룹 N'. 레이어 옆칸·그룹 옆칸·보관함이 같은 이름을 부르게 하는 곳.
export function groupLabel(members: OverlayShape[], n: number): string {
  const named = members.find(m => m.group_name?.trim())?.group_name?.trim()
  return named || `그룹 ${n}`
}

// 그룹 목록 — 만든 순서대로 번호를 매기고(그룹 1 이 가장 먼저 만든 것), 새 그룹이 위로
// 오도록 최신 순으로 돌려준다(목업 auron.html 의 그룹 옆칸도 새 그룹을 위에 쌓는다).
// 레이어 옆칸과 그룹 옆칸이 같은 그룹을 같은 이름으로 부르게 하는 단일 정본이다.
export function collectGroups(shapes: OverlayShape[]): GroupInfo[] {
  const by = new Map<string, OverlayShape[]>()
  for (const s of shapes) {
    if (!s.group) continue
    const arr = by.get(s.group)
    if (arr) arr.push(s)
    else by.set(s.group, [s])
  }
  const real = [...by].filter(([, members]) => members.length >= MIN_GROUP_SIZE)
  // 번호는 만든 순(오래된 것이 1번) — 목록을 뒤집어도 이름은 그대로다.
  const byAge = [...real].sort((a, b) => createdAt(a[0]) - createdAt(b[0]))
  const ord = new Map(byAge.map(([id], i) => [id, i + 1]))
  return byAge
    .map(([id, members]) => ({ id, n: ord.get(id)!, name: groupLabel(members, ord.get(id)!), members }))
    .reverse()
}

export function groupOrdinals(shapes: OverlayShape[]): Map<string, number> {
  return new Map(collectGroups(shapes).map(g => [g.id, g.n]))
}

// 그룹 불투명도 — 식구 전원이 같은 값을 들고 있다(그룹 옆칸이 통째로 심는다). 아주 흐리면
// 지도에서 사라진 것과 구별되지 않아 계획 레이어와 같은 하한(0.2)을 지킨다.
export const MIN_SHAPE_OPACITY = 0.2

export function groupOpacityOf(members: OverlayShape[]): number {
  return members[0]?.style?.opacity ?? 1
}
