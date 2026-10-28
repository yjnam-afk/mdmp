// 옆칸의 오브젝트 한 줄 — 목업 auron(3).html 의 `.lay-it`(썸네일 · 이름 · 눈).
// 레이어 옆칸과 그룹 옆칸이 같은 줄을 쓴다(목업도 그룹 칸이 `Layers.row` 를 빌려 쓴다).
import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import type { OverlayShape } from '@geo/lib/overlay/types'
import { shapeRowName } from '@geo/lib/overlay/shapeName'
import { PresetThumb, ToolIconThumb } from './toolThumbs'
import { TOOL_ICON, type IconId } from './toolIcons'
import { drawMilitarySymbol } from '@geo/lib/editor/symbols'

// 줄 왼쪽 썸네일 — 프리셋은 지도와 같은 드로어로, 부대는 지도와 같은 부호로, 나머지는
// 도구 아이콘으로 그린다(목업 .lay-th 34×22 칸 · 그림 30×18).
const TH_W = 30
const TH_H = 18

function UnitRowThumb({ sidc, side }: { sidc: string; side: 'blue' | 'red' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = window.devicePixelRatio || 1
    cv.width = TH_W * dpr
    cv.height = TH_H * dpr
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    try { drawMilitarySymbol(ctx, TH_W / 2, TH_H / 2 + 1, 13, side, sidc, 'normal') } catch { /* 썸네일 실패는 치명이 아니다 */ }
  }, [sidc, side])
  return <canvas ref={ref} style={{ width: TH_W, height: TH_H, display: 'block' }} />
}

export function RowThumb({ s }: { s: OverlayShape }) {
  let inner
  if (s.type === 'preset') inner = <PresetThumb pid={s.preset_id} width={TH_W} height={TH_H} />
  else if (s.type === 'unit') inner = <UnitRowThumb sidc={s.sidc} side={s.side} />
  else inner = <ToolIconThumb id={(s.type in TOOL_ICON ? s.type : 'line') as IconId} height={TH_H} />
  return <span className="ov-lay-th">{inner}</span>
}

export function Eye({ off, onClick }: { off: boolean; onClick: () => void }) {
  return (
    <button
      type="button" className={`ov-lay-eye${off ? ' is-off' : ''}`}
      title={off ? '보이기' : '감추기'} aria-label={off ? '보이기' : '감추기'}
      onClick={e => { e.stopPropagation(); onClick() }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
        <circle cx="12" cy="12" r="2.8" />
        {off && <path d="M4 20 20 4" />}
      </svg>
    </button>
  )
}

// 오브젝트 한 줄. 상자(그룹) 안에 든 줄은 파란 표시를 쓰지 않는다 — 고른 표시는 상자
// 테두리가 맡는다(목업).
export const ROW_MIME = 'application/x-aetem-shaperows'

export function ShapeRow({ s, selected, dragIds, onSelect, onToggleHidden, star }: {
  s: OverlayShape
  selected: boolean
  dragIds: string[]
  onSelect: (additive: boolean) => void
  onToggleHidden: () => void
  star?: ReactNode
}) {
  return (
    <div
      className={`ov-lay-it${selected ? ' is-on' : ''}`}
      onClick={e => onSelect(e.shiftKey)}
      draggable
      title="그룹 상자로 끌어다 놓으면 그 그룹에 들어갑니다"
      onDragStart={e => {
        e.dataTransfer.setData(ROW_MIME, JSON.stringify(dragIds))
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <RowThumb s={s} />
      <span className="ov-lay-nm">{shapeRowName(s)}</span>
      <Eye off={!!s.hidden} onClick={onToggleHidden} />
      {star}
    </div>
  )
}

// 그룹 상자 머리 — 목업 auron.html 의 `.grp-it`(격자 아이콘 · 이름 · '몇 개 오브젝트').
// 레이어 옆칸과 그룹 옆칸이 같은 카드를 쓴다. right 는 칸 오른쪽에 붙는 것(레이어 칸의 눈).
const GROUP_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7.5" height="7.5" rx="1.6" />
    <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6" />
    <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6" />
    <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6" />
  </svg>
)

export function GroupIcon() { return GROUP_ICON }

export function StarBtn({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button" className={`ov-lay-eye ov-lay-star${on ? ' is-on' : ''}`} title={on ? '보관함에서 빼기' : '보관함에 담기'} aria-label={on ? '보관함에서 빼기' : '보관함에 담기'}
      onClick={e => { e.stopPropagation(); onClick() }}
    >
      <svg viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
        <path d="m12 3.5 2.7 5.6 6.1.9-4.4 4.3 1 6.2-5.4-2.9-5.4 2.9 1-6.2-4.4-4.3 6.1-.9L12 3.5Z" />
      </svg>
    </button>
  )
}

// 그룹 한 벌 더 만들기 — 목록 카드의 복사 단추.
export function CopyBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button" className="ov-lay-eye" title="그룹 복사 — 같은 그룹을 하나 더 만듭니다" aria-label="그룹 복사"
      onClick={e => { e.stopPropagation(); onClick() }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15V5a2 2 0 0 1 2-2h10" />
      </svg>
    </button>
  )
}

// name 은 groups.groupLabel 이 정한 이름 — 운용자가 고쳐 둔 이름이거나 '그룹 N'.
// editing 중이면 그 자리에서 이름을 친다(레이어 옆칸의 레이어 이름과 같은 문법).
export function GroupCard({ name, count, opacity, color, sub, right, editing, draft, onDraft, onRenameStart, onRenameEnd, onClick, onContextMenu }: {
  name: string
  count: number
  opacity: number
  color?: string
  sub?: string
  right?: ReactNode
  editing?: boolean
  draft?: string
  onDraft?: (v: string) => void
  onRenameStart?: () => void
  onRenameEnd?: () => void
  onClick: () => void
  onContextMenu?: (e: MouseEvent) => void
}) {
  const pct = Math.round(opacity * 100)
  return (
    <div className="ov-grp-it" onClick={onClick} onContextMenu={onContextMenu}>
      <span className="ov-grp-ic" style={color ? { color } : undefined}>{GROUP_ICON}</span>
      <span className="ov-grp-tx">
        {editing ? (
          <input
            className="ov-grp-nm is-edit" value={draft ?? ''} autoFocus
            placeholder={name}
            onClick={e => e.stopPropagation()}
            onChange={e => onDraft?.(e.target.value)}
            onBlur={() => onRenameEnd?.()}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
          />
        ) : (
          <span
            className="ov-grp-nm" title={`${name} — 두 번 누르면 이름을 고칩니다`}
            onDoubleClick={e => { e.stopPropagation(); onRenameStart?.() }}
          >{name}</span>
        )}
        {/* 카드에 단추가 둘(복사·눈)이라 설명줄이 좁다 — 흐림값은 숫자만 적고 온전한 말은
            툴팁이 들고 있는다. */}
        <span className="ov-grp-sub" title={pct === 100 ? undefined : `불투명도 ${pct}%`}>
          {sub ?? `${count}개 오브젝트`}{pct === 100 ? '' : ` · ${pct}%`}
        </span>
      </span>
      {right}
    </div>
  )
}
