// 요소의 실제 폭을 재서 돌려준다. 옆칸은 전체화면 248 · 방책 카드 축소판 186 두 규격이라
// 그림 폭을 상수로 박아 두면 좁은 쪽에서 잘린다(운용자 보고 2026-09-09).
import { useEffect, useState, type RefObject } from 'react'

export function useBoxWidth(ref: RefObject<HTMLElement | null>): number | null {
  const [w, setW] = useState<number | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setW(el.clientWidth || null)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}
