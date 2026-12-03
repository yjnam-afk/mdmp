import { useEffect, useRef, useState, type ReactNode } from 'react'

// 라이브러리 화면 공용 드롭다운(.select 규격). 메뉴는 fixed 라 카드 스크롤에 안 잘리고,
// 아래 자리가 좁으면 위로 연다. groups 를 주면 소제목으로 묶는다.
// keep=false 는 고른 값을 트리거에 남기지 않는 동작형 — 한 번 긁어오고 문구로 돌아간다.
// placeholderInMenu=false 는 placeholder 를 트리거 문구(빈 값 표시)로만 쓰고 목록엔 안 넣는다
// (예: 값이 항상 채워져 있어야 하는 select — 빈 값으로 되돌리는 선택지가 필요 없을 때).
export type Opt = { value: string; label: ReactNode }
export default function LibSelect({ value, options, groups, placeholder, onChange, className, keep = true, disabled, placeholderInMenu = true }: {
  value?: string
  options?: Opt[]
  groups?: readonly (readonly [string, Opt[]])[]
  placeholder?: string
  onChange: (v: string) => void
  className?: string
  keep?: boolean
  disabled?: boolean
  placeholderInMenu?: boolean
}) {
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    const onScroll = (e: Event) => { if (!(e.target instanceof Node && ref.current?.contains(e.target))) close() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close)
    }
  }, [pos])
  const toggle = () => {
    if (pos) { setPos(null); return }
    // 화면 전체가 확대돼 있으면 (html zoom — main.jsx fit) getBoundingClientRect 는 확대된 값인데 fixed 메뉴의 left · top 은 확대 전 값이라,
    //   메뉴가 오른쪽 아래로 밀려 칸 밖에서 잘렸다 (사용자 2026-12-03 「짤린다」). 배율로 나눠 맞춘다
    const z = Number(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1
    const q = ref.current!.getBoundingClientRect()
    const r = { left: q.left / z, top: q.top / z, bottom: q.bottom / z, width: q.width / z }
    const vh = window.innerHeight / z
    const up = vh - r.bottom < 260 && r.top > vh - r.bottom
    setPos(up ? { left: r.left, bottom: vh - r.top + 6, width: r.width }
      : { left: r.left, top: r.bottom + 6, width: r.width })
  }
  const flat = groups ? groups.flatMap(([, os]) => os) : options ?? []
  const picked = keep ? flat.find((o) => o.value === value) : undefined
  const rows = (os: Opt[]) => os.map((o) => (
    <div key={o.value} role="option" aria-selected={keep && o.value === value}
      className={`select-opt${keep && o.value === value ? ' sel' : ''}`}
      onClick={() => { onChange(o.value); setPos(null) }}>{o.label}</div>
  ))
  return (
    <div ref={ref} className={`select${pos ? ' open' : ''}${className ? ` ${className}` : ''}`}>
      <button type="button" className="select-trigger" aria-haspopup="listbox" aria-expanded={!!pos} disabled={disabled} onClick={toggle}>
        <span className={picked ? undefined : 'ph'}>{picked?.label ?? placeholder ?? ''}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {pos && (
        <ul className="select-menu" role="listbox" style={{ position: 'fixed', left: pos.left, right: 'auto', top: pos.top ?? 'auto', bottom: pos.bottom ?? 'auto', minWidth: pos.width }}>
          {placeholder && keep && placeholderInMenu && <li role="presentation">{rows([{ value: '', label: placeholder }])}</li>}
          {groups
            ? groups.map(([g, os]) => <li key={g} role="presentation"><div className="select-grp">{g}</div>{rows(os)}</li>)
            : <li role="presentation">{rows(options ?? [])}</li>}
        </ul>
      )}
    </div>
  )
}
