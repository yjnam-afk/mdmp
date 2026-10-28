import type { OverlayJSON, OverlayShape, PlanLayer } from './types'
import { stripRefs } from './refLayers'

// 도면 주소 — 오버레이의 신원은 (작전, 장면, 도면 id) 셋이다(편집기 queryKey·PUT URL 과 같다).
export interface DrawingAddr {
  situationId: string
  scn: string
  overlayId: string
}

// 디바운스 대기 중인 자동 저장 — 예약할 때의 도면 주소와 낙관적 잠금 base 를 함께 든다.
export interface PendingSave extends DrawingAddr {
  payload: OverlayJSON
  base: string | null
}

export function sameDrawing(a: DrawingAddr, b: DrawingAddr): boolean {
  return a.situationId === b.situationId && a.scn === b.scn && a.overlayId === b.overlayId
}

// 내려갈 때 밀어 넣을 PUT — 대기분이 속한 도면 주소로 보낸다. base 는 편집기가 지금도 같은 도면을 보고 있으면 그
// 최신 값(예약 뒤 저장 성공으로 전진했을 수 있다), 다른 도면으로 넘어갔으면 예약 때 값이다.
export function flushRequest(p: PendingSave, cur: DrawingAddr & { base: string | null }): { url: string; body: OverlayJSON } {
  const base = sameDrawing(p, cur) ? cur.base : p.base
  return {
    url: `/api/overlays/${p.situationId}/${p.scn}/${p.overlayId}`,
    body: { ...p.payload, situation_id: p.situationId, base_updated_at: base ?? undefined },
  }
}

// 기준 판 — 이 편집기가 불러오거나(저장본·시드) 마지막으로 저장한 shapes·layers. 저장소에 실제로 들어간 배열 그대로다.
export interface DrawingState {
  shapes: OverlayShape[]
  layers: PlanLayer[]
}

// 자동 저장 판단(규칙 1·2) — 'wait': 이 편집기가 아직 불러오지 않았다(다른 편집기의 hydrated 는 보지 않는다),
// 'clean': 기준 판 그대로(불러오기·시드·저장 직후·편집을 되돌림), 'save': 기준 판과 다르다.
// 비교는 배열 참조다 — 저장소는 바꿀 때마다 새 배열을 만들고 되돌리기는 옛 배열을 그대로 돌려놓아, 참조가 같으면
// 내용도 같다. 내용이 같아도 새 배열이면(레이어를 껐다 켬) 'save' 다 — 종전 자동 저장과 같은 결과.
// MDMP: reference layers (refLayers.ts — view-only, never saved) are left out of the comparison, element by element
// (the store keeps the objects of untouched shapes / layers), so toggling a reference's eye is not an edit.
export function autoSaveDecision(base: DrawingState | null, cur: DrawingState): 'wait' | 'clean' | 'save' {
  if (base === null) return 'wait'
  if (base.shapes === cur.shapes && base.layers === cur.layers) return 'clean'
  const a = stripRefs(base), b = stripRefs(cur)
  const same = <T,>(x: T[], y: T[]) => x === y || (x.length === y.length && x.every((v, i) => v === y[i]))
  return same(a.shapes, b.shapes) && same(a.layers, b.layers) ? 'clean' : 'save'
}
