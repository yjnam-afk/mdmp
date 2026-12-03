// 보관함 패널 — 목업 auron(3).html 의 `#ov-arch` 옆칸.
//
// 담기는 것이 두 갈래다(기능 보고서 4항).
//  · 위치 있는 것 — 지도에서 담은 도형·그룹(shapeArchive). 누르면 담을 때의 그 자리에 앉는다.
//  · 자주 쓰는 것 — 도구 서랍에서 ☆ 를 단 도구·병과(toolPins). 자리가 없어 지도 가운데 앉는다.
import { useRef, useState } from 'react'
import { PRESET_META } from '@geo/lib/overlay/presets'
import type { ToolId } from '@geo/store/overlayEditor'
import type { PlanLayer, PresetId } from '@geo/lib/overlay/types'
import { layerColor } from '@geo/lib/overlay/layers'
import { GroupIcon, RowThumb } from './layerRow'
import { shapeRowName } from '@geo/lib/overlay/shapeName'
import { useToolPins, togglePin } from '@geo/lib/overlay/toolPins'
import { useArchivedShapes, dropArchivedShape } from '@geo/lib/overlay/shapeArchive'
import { DROP_MIME, DRAWER_ITEMS } from '@geo/lib/overlay/toolDrawer'
import { useBoxWidth } from '@geo/lib/overlay/useBoxWidth'
import { PresetThumb, UnitThumb, ToolIconThumb } from './toolThumbs'
import { TOOL_ICON, type IconId } from './toolIcons'
import './overlayEditorPane.css'

// 그림 폭 = 옆칸 내폭 - 목록 좌우 여백(10×2) - 카드 안쪽 여백(8×2) - 목업 .tool-th svg 여백(8×2).
// 옆칸은 전체화면 248 · 방책 카드 축소판 186 두 규격이라 실제 폭을 재서 쓴다.
// MDMP port: a list wider than a side pane is the 세로 태블릿 bottom sheet — cards sit in tiles (min 150px, gap 8,
// overlayEditorPane.css .ov-port), so the picture takes a tile's width, not the whole sheet's.
const thumbWidth = (paneW: number | null) => {
  const w = paneW ?? 248
  if (w <= 420) return Math.max(80, w - 20 - 16 - 16)
  const inner = w - 20, cols = Math.max(1, Math.floor((inner + 8) / (150 + 8)))
  return Math.max(80, Math.floor((inner - (cols - 1) * 8) / cols) - 16 - 16)
}

// 도구 이름 — 서랍이 세우는 것과 같은 이름표. 프리셋이 아닌 도구(전투지경선·전진축·
// 공격축선)도 ☆ 를 달 수 있으므로 서랍 표를 정본으로 삼는다.
const TOOL_LABEL = new Map(Object.values(DRAWER_ITEMS).flat().map(it => [it.tool, it.label]))

function toolLabel(id: ToolId): string {
  return TOOL_LABEL.get(id) ?? (id.startsWith('preset:') ? PRESET_META[id.slice(7) as PresetId]?.label ?? id : id)
}

// 서랍 경유로만 쓰는 도구는 아이콘 표에 없다(toolIcons 의 Partial) — 결이 가장 가까운
// 것으로 대신 그린다. 안 그러면 ☆ 를 단 공격축선·전진축이 빈 칸으로 선다.
const ICON_FALLBACK: Record<string, IconId> = { attack_axis: 'arrow', axis_arrow: 'arrow', decorated_line: 'line' }

const iconFor = (t: string): IconId => (t in TOOL_ICON ? t as IconId : ICON_FALLBACK[t] ?? 'line')

type BranchOption = { label: string; code: string; label_en?: string | null }

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, '')
}

function Star({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button" className="ov-tool-star is-on" title="보관함에서 빼기" aria-label="보관함에서 빼기"
      onClick={e => { e.stopPropagation(); onClick() }}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
        <path d="m12 3.5 2.7 5.6 6.1.9-4.4 4.3 1 6.2-5.4-2.9-5.4 2.9 1-6.2-4.4-4.3 6.1-.9L12 3.5Z" />
      </svg>
    </button>
  )
}

export default function ArchivePanel({ allow, layers, branchOptions, customOptions, unitSide, onClose, onPlaceKept, onPlaceTool, onPlaceBranch }: {
  unitSide?: 'blue' | 'red'
  allow?: ToolId[]
  layers?: PlanLayer[]
  branchOptions?: BranchOption[]
  customOptions?: BranchOption[]
  onClose: () => void
  // 담아 둔 자리에 그대로 앉히고 그 자리를 비춘다.
  onPlaceKept: (key: string) => void
  // 자리가 없는 것 — 지금 보는 지도의 가운데에 앉힌다.
  onPlaceTool: (id: ToolId) => void
  onPlaceBranch?: (code: string) => void
}) {
  const [query, setQuery] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const thumbW = thumbWidth(useBoxWidth(listRef))
  const pins = useToolPins()
  const kept = useArchivedShapes()
  const allowSet = allow ? new Set(allow) : null
  const unitAllowed = !allowSet || allowSet.has('unit')
  const branchByCode = new Map([...(branchOptions ?? []), ...(customOptions ?? [])].map(o => [o.code, o]))

  // 이 화면에서 못 쓰는 도구나 카탈로그에 없는 병과 코드는 건너뛴다(도구 서랍과 같은 규칙).
  const tools = pins
    .filter((k): k is ToolId => !k.startsWith('branch:'))
    .filter(id => !allowSet || allowSet.has(id))
  const branches = unitAllowed && onPlaceBranch
    ? pins.filter(k => k.startsWith('branch:')).map(k => branchByCode.get(k.slice(7))).filter((o): o is BranchOption => !!o)
    : []

  const q = norm(query)
  const shownTools = q ? tools.filter(id => norm(toolLabel(id)).includes(q) || norm(id).includes(q)) : tools
  const shownBranches = q
    ? branches.filter(o => norm(o.label).includes(q) || norm(o.code).includes(q) || norm(o.label_en ?? '').includes(q))
    : branches
  const shownKept = q ? kept.filter(k => norm(k.name).includes(q)) : kept
  const total = tools.length + branches.length + kept.length
  const shown = shownTools.length + shownBranches.length + shownKept.length
  // 두 갈래가 다 있을 때만 제목을 세운다 — 한 갈래뿐이면 목록이 곧 그 갈래다.
  const bothKinds = shownKept.length > 0 && shownTools.length + shownBranches.length > 0

  return (
    <aside className="ov-pane">
      <div className="ov-pane-hd">
        <span className="ov-pane-ti">보관함{total > 0 && <b>{total}</b>}</span>
        <button className="ov-pane-x" onClick={onClose} title="닫기" aria-label="닫기">✕</button>
      </div>
      {total > 0 && (
        <input
          className="ov-pane-q" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="이름으로 찾기" spellCheck={false}
        />
      )}
      <div className="ov-pane-list" ref={listRef}>
        {total === 0 && <div className="ov-pane-none">보관함이 비어 있습니다</div>}
        {total > 0 && shown === 0 && <div className="ov-pane-none">찾는 것이 없습니다</div>}
        {/* 지도에서 담은 도형·그룹 — 누르면 담을 때의 자리로, 끌어다 놓으면 떨군 자리로. */}
        {bothKinds && <div className="ov-pane-sec">위치 있는 것</div>}
        {shownKept.filter(k => k.shapes.length > 1).map(k => (
          <div
            key={k.key} className="ov-grp-wrap ov-arch-grp"
            onClick={() => onPlaceKept(k.key)}
            draggable
            onDragStart={e => { e.dataTransfer.setData(DROP_MIME, `kept:${k.key}`); e.dataTransfer.effectAllowed = 'copy' }}
            title="눌러서 담아 둔 자리에 놓거나, 지도로 끌어다 놓습니다"
          >
            <div className="ov-lay-grp-hd">
              <span className="ov-grp-ic" style={{ color: layerColor(layers ?? [], k.shapes[0].layer) }}><GroupIcon /></span>
              <span className="ov-lay-grp-nm">{k.name}</span>
              <Star onClick={() => dropArchivedShape(k.key)} />
            </div>
            <div className="ov-grp-sep" />
            <div className="ov-grp-mem">
              {k.shapes.map(sh => (
                <div key={sh.id} className="ov-lay-it"><RowThumb s={sh} /><span className="ov-lay-nm">{shapeRowName(sh)}</span></div>
              ))}
            </div>
          </div>
        ))}
        {shownKept.filter(k => k.shapes.length === 1).map(k => (
          <div
            key={k.key} className="ov-tool-it"
            onClick={() => onPlaceKept(k.key)}
            draggable
            onDragStart={e => { e.dataTransfer.setData(DROP_MIME, `kept:${k.key}`); e.dataTransfer.effectAllowed = 'copy' }}
            title="눌러서 담아 둔 자리에 놓거나, 지도로 끌어다 놓습니다"
          >
            <div className="ov-tool-th">
              {k.shapes[0].type === 'preset'
                ? <PresetThumb pid={k.shapes[0].preset_id} width={thumbW} />
                : k.shapes[0].type === 'unit'
                  ? <UnitThumb code={k.shapes[0].sidc.slice(10, 16)} width={thumbW} side={k.shapes[0].side} />
                  : <ToolIconThumb id={iconFor(k.shapes[0].type)} />}
            </div>
            <div className="ov-tool-nmrow">
              <span className="ov-tool-nm">{k.name}</span>
              <Star onClick={() => dropArchivedShape(k.key)} />
            </div>
          </div>
        ))}
        {/* 자리가 없는 것 — 도구 서랍에서 ☆ 를 단 도구·병과. 지도 가운데에 앉는다. */}
        {bothKinds && <div className="ov-pane-sec">자주 쓰는 것</div>}
        {shownTools.map(id => (
          <div
            key={id} className="ov-tool-it"
            onClick={() => onPlaceTool(id)}
            draggable
            onDragStart={e => { e.dataTransfer.setData(DROP_MIME, id); e.dataTransfer.effectAllowed = 'copy' }}
            title="눌러서 지도 가운데에 놓거나, 지도로 끌어다 놓습니다"
          >
            <div className="ov-tool-th">
              {id.startsWith('preset:')
                ? <PresetThumb pid={id.slice(7) as PresetId} width={thumbW} />
                : <ToolIconThumb id={iconFor(id)} />}
            </div>
            <div className="ov-tool-nmrow">
              <span className="ov-tool-nm">{toolLabel(id)}</span>
              <Star onClick={() => togglePin(id)} />
            </div>
          </div>
        ))}
        {shownBranches.map(o => (
          <div
            key={o.code} className="ov-tool-it"
            onClick={() => onPlaceBranch?.(o.code)}
            draggable
            onDragStart={e => { e.dataTransfer.setData(DROP_MIME, `branch:${o.code}`); e.dataTransfer.effectAllowed = 'copy' }}
            title="눌러서 지도 가운데에 놓거나, 지도로 끌어다 놓습니다"
          >
            <div className="ov-tool-th"><UnitThumb code={o.code} width={thumbW} side={unitSide} /></div>
            <div className="ov-tool-nmrow">
              <span className="ov-tool-nm">{o.label}</span>
              <Star onClick={() => togglePin(`branch:${o.code}`)} />
            </div>
            {o.label_en && <span className="ov-tool-en">{o.label_en}</span>}
          </div>
        ))}
      </div>
    </aside>
  )
}
