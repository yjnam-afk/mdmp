// 핀(즐겨찾기) — 브라우저 localStorage 에 사용자별로 저장(서버 무관, 실패해도 무해).
// 키: 도구는 ToolId 그대로('preset:obj'), 병과는 'branch:<code>'.
// 도구 팔레트와 보관함이 같은 목록을 보므로 모듈 스토어 하나를 구독한다.
import { useSyncExternalStore } from 'react'

const PIN_KEY = 'toolPalette.pins'

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PIN_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}

let pins: string[] = read()
const subscribers = new Set<() => void>()

function subscribe(fn: () => void): () => void {
  subscribers.add(fn)
  return () => { subscribers.delete(fn) }
}

export function togglePin(key: string): void {
  pins = pins.includes(key) ? pins.filter(k => k !== key) : [...pins, key]
  try { localStorage.setItem(PIN_KEY, JSON.stringify(pins)) } catch { /* 시크릿 모드 등 — 세션 한정으로만 유지 */ }
  subscribers.forEach(fn => fn())
}

export function useToolPins(): string[] {
  return useSyncExternalStore(subscribe, () => pins)
}
