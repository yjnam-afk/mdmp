// 보관함에 담아 둔 도형 — 지도 우클릭의 '보관', 그리고 레이어·그룹 옆칸의 ☆.
// 도구 핀(toolPins)이 "무엇을 그릴지"(자주 쓰는 것 — 위치 없음)를 담는다면 이쪽은
// "이미 그린 것"을 위치째 담는다(위치 있는 것). 브라우저 localStorage 에 둔다(서버 무관).
import { useSyncExternalStore } from 'react'
import type { OverlayShape } from '@geo/lib/overlay/types'

const KEY = 'overlay.archivedShapes'

// shapes: 한 벌 — 도형 하나일 수도, 그룹 식구 전원일 수도 있다(그룹째 보관).
// src: 담아 온 곳의 id — 도형 하나면 shape.id, 그룹이면 group id. ☆ 를 다시 눌러 빼는
// 토글의 열쇠다.
export type ArchivedShape = { key: string; name: string; shapes: OverlayShape[]; src?: string }

// 옛 저장본은 도형 하나를 `shape` 로 들고 있었다 — 읽을 때 한 벌짜리 목록으로 편다.
type Stored = Partial<ArchivedShape> & { shape?: OverlayShape }

function normalize(v: Stored | null): ArchivedShape | null {
  if (!v || typeof v.key !== 'string') return null
  const shapes = Array.isArray(v.shapes) ? v.shapes.filter(Boolean) : v.shape ? [v.shape] : []
  if (!shapes.length) return null
  return { key: v.key, name: typeof v.name === 'string' ? v.name : '보관', shapes, src: v.src }
}

function read(): ArchivedShape[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.map(normalize).filter((x): x is ArchivedShape => !!x) : []
  } catch { return [] }
}

let items: ArchivedShape[] = read()
const subscribers = new Set<() => void>()

function subscribe(fn: () => void): () => void {
  subscribers.add(fn)
  return () => { subscribers.delete(fn) }
}

function publish() {
  try { localStorage.setItem(KEY, JSON.stringify(items)) } catch { /* 시크릿 모드 등 — 세션 한정 */ }
  subscribers.forEach(fn => fn())
}

// 담는 것은 모양이자 자리다 — points 를 그대로 들고 있어 다시 그 위치에 앉힐 수 있다.
// id 는 붙일 때 새로 받는다.
export function keepShape(shapes: OverlayShape[], name: string, src?: string): void {
  if (!shapes.length) return
  items = [...items, { key: `${Date.now().toString(36)}_${items.length}`, name, shapes, src }]
  publish()
}

export function dropArchivedShape(key: string): void {
  items = items.filter(i => i.key !== key)
  publish()
}

export function getArchivedShape(key: string): ArchivedShape | undefined {
  return items.find(i => i.key === key)
}

// ☆ 토글 — 같은 곳(src)에서 담은 것이 이미 있으면 빼고, 없으면 담는다.
export function toggleKeep(shapes: OverlayShape[], name: string, src: string): void {
  const hit = items.find(i => i.src === src)
  if (hit) { dropArchivedShape(hit.key); return }
  keepShape(shapes, name, src)
}

export function useArchivedShapes(): ArchivedShape[] {
  return useSyncExternalStore(subscribe, () => items)
}

export function useIsKept(src: string): boolean {
  return useSyncExternalStore(subscribe, () => items.some(i => i.src === src))
}
