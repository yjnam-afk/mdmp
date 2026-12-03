// 도구 서랍 — 목업 auron(3).html 의 `#ov-drawer`. 그리기 도구를 고르면 그 도구의 종류가
// 여기 펼쳐진다. 부대 도구면 병과·등록 부호 카탈로그가 같은 자리에 선다.
import { useRef, useState } from 'react'
import type { ToolId, PrimitiveTool } from '@geo/store/overlayEditor'
import type { PresetId } from '@geo/lib/overlay/types'
import { DRAWER_TITLE, DRAWER_ITEMS, DROP_MIME, type DrawerKey, type DrawerItem } from '@geo/lib/overlay/toolDrawer'
import { useToolPins, togglePin } from '@geo/lib/overlay/toolPins'
import { useBoxWidth } from '@geo/lib/overlay/useBoxWidth'
import { PresetThumb, UnitThumb, ToolIconThumb } from './toolThumbs'
import './overlayEditorPane.css'

// 칸 내폭(248 - 좌우 10) - 카드 안쪽 여백(8×2) - 목업 .tool-th svg 여백(8×2)
// 그림 폭 = 옆칸 내폭 - 목록 좌우 여백(10×2) - 카드 여백(8×2) - 목업 .arch-th svg 여백(8×2).
// 옆칸은 전체화면 248 · 방책 카드 축소판 186 두 규격이라 실제 폭을 재서 쓴다.
// MDMP port: a list wider than a side pane is the 세로 태블릿 bottom sheet — cards sit in tiles (min 150px, gap 8,
// overlayEditorPane.css .ov-port), so the picture takes a tile's width, not the whole sheet's.
const thumbWidth = (paneW: number | null) => {
  const w = paneW ?? 248
  if (w <= 420) return Math.max(80, w - 20 - 16 - 16)
  const inner = w - 20, cols = Math.max(1, Math.floor((inner + 8) / (150 + 8)))
  return Math.max(80, Math.floor((inner - (cols - 1) * 8) / cols) - 16 - 16)
}

type BranchOption = { label: string; code: string; label_en?: string | null }

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, '')
}

function Star({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button" className={`ov-tool-star${on ? ' is-on' : ''}`}
      title={on ? '보관함에서 빼기' : '즐겨찾기 — 보관함에 담아 둡니다'}
      aria-label="즐겨찾기"
      onClick={e => { e.stopPropagation(); onToggle() }}
    >
      <svg viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
        <path d="m12 3.5 2.7 5.6 6.1.9-4.4 4.3 1 6.2-5.4-2.9-5.4 2.9 1-6.2-4.4-4.3 6.1-.9L12 3.5Z" />
      </svg>
    </button>
  )
}

export default function ToolDrawer({ which, tool, allow, branchOptions, customOptions, unitSide, onUnitSide, onClose, onSelect, onSelectBranch }: {
  unitSide?: 'blue' | 'red'
  // 부대 서랍 맨 위 「아군 | 적군」 전환 — 넘기지 않으면 전환을 그리지 않는다
  onUnitSide?: (side: 'blue' | 'red') => void
  which: DrawerKey
  tool: ToolId
  allow?: ToolId[]
  branchOptions?: BranchOption[]
  customOptions?: BranchOption[]
  onClose: () => void
  onSelect: (id: ToolId) => void
  onSelectBranch?: (code: string) => void
}) {
  const [query, setQuery] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const thumbW = thumbWidth(useBoxWidth(listRef))
  const pins = useToolPins()
  const allowSet = allow ? new Set(allow) : null
  const q = norm(query)
  const title = DRAWER_TITLE[which]

  const items: DrawerItem[] = which === 'unit'
    ? []
    : DRAWER_ITEMS[which].filter(it => !allowSet || allowSet.has(it.tool))
  const branches: BranchOption[] = which === 'unit' ? [...(branchOptions ?? []), ...(customOptions ?? [])] : []

  // 찾을 때는 이 서랍만 보지 않는다 — 이름을 알아도 어느 서랍인지는 모르기 때문에,
  // 종전 팔레트 검색처럼 도식·부대부호를 한 카탈로그로 훑는다.
  const unitAllowed = !allowSet || allowSet.has('unit')
  const allItems = Object.values(DRAWER_ITEMS).flat().filter(it => !allowSet || allowSet.has(it.tool))
  const allBranches = unitAllowed && onSelectBranch ? [...(branchOptions ?? []), ...(customOptions ?? [])] : []
  const shownItems = q
    ? allItems.filter(it => norm(it.label).includes(q) || norm(it.en).includes(q) || norm(it.tool).includes(q))
    : items
  const shownBranches = q
    ? allBranches.filter(o => norm(o.label).includes(q) || norm(o.code).includes(q) || norm(o.label_en ?? '').includes(q))
    : branches

  const total = items.length + branches.length
  const shown = shownItems.length + shownBranches.length

  return (
    <aside className="ov-pane">
      <div className="ov-pane-hd">
        <span className="ov-pane-ti">{title.ti}</span>
        <span className="ov-pane-en">{title.en}</span>
        <button className="ov-pane-x" onClick={onClose} title="닫기" aria-label="닫기">✕</button>
      </div>
      {/* 부대 서랍: 피아 전환을 목록 바로 위에 — 아군 · 적군이 다 필요한 도식에서 지도 위 작은 「부대 설정」 상자를
          찾지 않고 여기서 바꾼다. 목록 그림과 놓이는 부호가 함께 바뀐다
          (사용자 2026-12-03 「편집기에서 아군 적군 다 필요한 경우는 부대 아이콘이 두 개 다 들어가야 하는 거 아냐?」) */}
      {which === 'unit' && onUnitSide && total > 0 && (
        <div className="ov-pane-side" role="group" aria-label="피아">
          {([['blue', '아군'], ['red', '적군']] as const).map(([side, label]) => (
            <button
              key={side} type="button"
              className={`ov-pane-side-bt${(unitSide ?? 'blue') === side ? ' is-on' : ''}`}
              aria-pressed={(unitSide ?? 'blue') === side}
              onClick={() => onUnitSide(side)}
            >{label}</button>
          ))}
        </div>
      )}
      {total > 0 && (
        <input
          className="ov-pane-q" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="이름으로 찾기" spellCheck={false}
        />
      )}
      <div className="ov-pane-list" ref={listRef}>
        {/* MDMP port: a drawer with no allowed item says so (the 도구 menu avoids opening one) */}
        {shown === 0 && <div className="ov-pane-none">{total === 0 && !q ? '이 화면에서 쓸 수 있는 도구가 없습니다' : '찾는 것이 없습니다'}</div>}
        {shownItems.map(it => (
          <div
            key={it.tool} className={`ov-tool-it${tool === it.tool ? ' is-on' : ''}`}
            onClick={() => onSelect(it.tool)}
            draggable
            onDragStart={e => { e.dataTransfer.setData(DROP_MIME, it.tool); e.dataTransfer.effectAllowed = 'copy' }}
            title="눌러서 고르거나, 지도로 끌어다 놓습니다"
          >
            <div className="ov-tool-th">
              {it.tool.startsWith('preset:')
                ? <PresetThumb pid={it.tool.slice(7) as PresetId} width={thumbW} />
                : <ToolIconThumb id={it.tool as PrimitiveTool} width={thumbW} />}
            </div>
            <div className="ov-tool-nmrow">
              <span className="ov-tool-nm">{it.label}</span>
              {/* 영문명은 이름 옆으로 — 한 줄을 줄여 한 화면에 더 들어온다(운용자 지시 2026-09-09). */}
              <span className="ov-tool-en">{it.en}</span>
              <span className="ov-tool-tag">{it.cat}</span>
              <Star on={pins.includes(it.tool)} onToggle={() => togglePin(it.tool)} />
            </div>
          </div>
        ))}
        {shownBranches.map(o => (
          <div
            key={o.code} className="ov-tool-it"
            onClick={() => onSelectBranch?.(o.code)}
            draggable
            onDragStart={e => { e.dataTransfer.setData(DROP_MIME, `branch:${o.code}`); e.dataTransfer.effectAllowed = 'copy' }}
            title="눌러서 고르거나, 지도로 끌어다 놓습니다"
          >
            <div className="ov-tool-th"><UnitThumb code={o.code} width={thumbW} side={unitSide} /></div>
            <div className="ov-tool-nmrow">
              <span className="ov-tool-nm">{o.label}</span>
              {o.label_en && <span className="ov-tool-en">{o.label_en}</span>}
              <Star on={pins.includes(`branch:${o.code}`)} onToggle={() => togglePin(`branch:${o.code}`)} />
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}
