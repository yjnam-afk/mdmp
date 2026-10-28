// MDMP port: 메모 핀 (교관 펜 · 펜 도구) — a 'label' shape with a pin number (ShapeBase.pin), drawn as a numbered circle
// plus its text (render.ts drawMemoPin). Pins are numbered per drawing (1, 2, 3…), like the legacy sheet pins (핀 n).
// Pure helpers (no map / store imports) so non-geo pages can list the pins of a saved drawing.
import type { OverlayShape } from './types'

/** Colour of a memo pin (same as the legacy sheet pins). */
export const PIN_COLOR = '#1E4A78'
/** Prefix of memo pins saved before they were numbered (「📌 내용」 labels). */
const OLD_PIN = '📌 '

export type MemoPin = { id: string; n: number | null; text: string }

const isPin = (s: OverlayShape): boolean => s.type === 'label' && typeof s.pin === 'number'
const isOldPin = (s: OverlayShape): boolean => s.type === 'label' && typeof s.pin !== 'number' && !!s.label?.text?.startsWith(OLD_PIN)

/** Memo pins of a drawing in number order — older unnumbered 「📌」 labels come last (n = null). */
export function memoPins(shapes?: OverlayShape[] | null): MemoPin[] {
  const list = Array.isArray(shapes) ? shapes : []
  const numbered = list.filter(isPin).map((s) => ({ id: s.id, n: s.pin as number, text: s.type === 'label' ? s.label.text : '' }))
  numbered.sort((a, b) => a.n - b.n)
  const old = list.filter(isOldPin).map((s) => ({ id: s.id, n: null, text: s.type === 'label' ? s.label.text.slice(OLD_PIN.length) : '' }))
  return [...numbered, ...old]
}

/** Number of the next pin of a drawing (max + 1). */
export function nextPinNumber(shapes?: OverlayShape[] | null): number {
  return (Array.isArray(shapes) ? shapes : []).reduce((m, s) => (isPin(s) ? Math.max(m, s.pin as number) : m), 0) + 1
}

/** 「핀 n: 내용」 (「핀: 내용」 for an unnumbered one). */
export const pinCaption = (p: MemoPin): string => `핀${p.n != null ? ' ' + p.n : ''}: ${p.text}`
