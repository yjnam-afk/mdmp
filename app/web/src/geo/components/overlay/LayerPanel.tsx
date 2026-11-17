// 레이어 옆칸 — 레이어 ▸ 그룹 ▸ 도형을 한 트리로 편다(운용자 결정 2026-09-08 "트리처럼
// 안에 묶일 수 있어야 정배"). 계층은 상자 중첩이 아니라 들여쓰기 + 왼쪽 안내선으로
// 보인다 — 목록 자체는 목업 auron.html 의 카드 문법(썸네일 · 이름 · 눈)을 그대로 쓴다.
// 계획 레이어의 눈은 묶음째 껐다 켜고(layer.visible), 도형의 눈은 하나만 감춘다(shape.hidden).
// @ts-ignore — MDMP 공용 묻는 창 (pages/Dialog.jsx)
import { ask } from '../../../pages/Dialog.jsx'
import { Fragment, useEffect, useRef, useState, type DragEvent } from 'react'
import type { OverlayShape, PlanLayer } from '@geo/lib/overlay/types'
import { DEFAULT_LAYER_ID, layerColor } from '@geo/lib/overlay/layers'
import { collectGroups, groupOpacityOf } from '@geo/lib/overlay/groups'
import { shapeRowName } from '@geo/lib/overlay/shapeName'
import { Eye, ROW_MIME, ShapeRow, StarBtn } from './layerRow'
import { dropArchivedShape, useArchivedShapes } from '@geo/lib/overlay/shapeArchive'
import OpacityField from './OpacityField'
import { isRefId, isRefLayer } from '@geo/lib/overlay/refLayers'
import './overlayEditorPane.css'

type Row =
  | { kind: 'shape'; shape: OverlayShape }
  | { kind: 'group'; id: string; members: OverlayShape[] }

// 그린 순서를 지키되, 그룹은 첫 식구가 나온 자리에 상자 하나로 접는다. 식구가 하나뿐인
// 묶음은 그룹으로 치지 않고(groups.MIN_GROUP_SIZE) 도형 한 줄로 세운다.
function toRows(shapes: OverlayShape[], realGroups: Set<string>): Row[] {
  const rows: Row[] = []
  const seen = new Set<string>()
  for (const s of shapes) {
    if (!s.group || !realGroups.has(s.group)) { rows.push({ kind: 'shape', shape: s }); continue }
    if (seen.has(s.group)) continue
    seen.add(s.group)
    rows.push({ kind: 'group', id: s.group, members: shapes.filter(x => x.group === s.group) })
  }
  return rows
}

// 찾기 — 줄 이름으로 거른다. 그룹 상자는 제 이름이나 식구 이름이 걸리면 남는다.
function rowHit(r: Row, name: string, q: string): boolean {
  if (r.kind === 'shape') return shapeRowName(r.shape).toLowerCase().includes(q)
  return name.toLowerCase().includes(q) || r.members.some(m => shapeRowName(m).toLowerCase().includes(q))
}

// 그룹에 걸린 불투명도는 이름 옆에 조용히 적는다(목업 그룹 칸의 설명줄과 같은 정보).
const opPct = (members: OverlayShape[]) => Math.round(groupOpacityOf(members) * 100)

function Caret({ open }: { open: boolean }) {
  return <span className={`ov-tree-caret${open ? ' is-open' : ''}`} aria-hidden>▶</span>
}

export default function LayerPanel({
  shapes, layers, activeLayerId, selectedIds, onClose, onSelect, onSelectShape, onDropIntoGroup, onDropOutOfGroup, onToggleHidden,
  onSetActive, onAddLayer, onRenameLayer, onRemoveLayer, onSetLayerVisible, onSetLayerOpacity, onKeep, viewOnly,
}: {
  shapes: OverlayShape[]
  layers: PlanLayer[]
  activeLayerId: string
  selectedIds: string[]
  onClose: () => void
  onSelect: (ids: string[]) => void
  onSelectShape: (id: string, additive: boolean) => void
  onDropIntoGroup: (groupId: string, ids: string[]) => void
  onDropOutOfGroup: (layerId: string, ids: string[]) => void
  onToggleHidden: (ids: string[], hidden: boolean) => void
  onSetActive: (id: string) => void
  onAddLayer: () => void
  onRenameLayer: (id: string, name: string) => void
  onRemoveLayer: (id: string) => void
  onSetLayerVisible: (id: string, visible: boolean) => void
  onSetLayerOpacity: (id: string, opacity: number) => void
  onKeep: (ids: string[]) => void
  // MDMP: read-only map — every layer is a reference layer; no '+ 레이어', all layers open.
  viewOnly?: boolean
}) {
  const selected = new Set(selectedIds)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  // 접힘은 화면 상태다(저장본에 넣지 않는다). 기본은 해당되는 것만 편다 — 지금 그리는
  // 레이어 하나(찾는 중이면 걸린 레이어)만 열고 나머지는 접는다. 손으로 여닫은 것은 그
  // 값을 지키되, 그리는 레이어가 바뀌면 다시 기본으로 돌아간다.
  const [openLayers, setOpenLayers] = useState<Map<string, boolean>>(new Map())
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set())
  const [dropGroup, setDropGroup] = useState<string | null>(null)
  const [dropLayer, setDropLayer] = useState<string | null>(null)
  const [ctx, setCtx] = useState<{ id: string; x: number; y: number } | null>(null)
  const ctxRef = useRef<HTMLDivElement>(null)
  const nameRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const kept = useArchivedShapes()
  const keptKey = (src: string) => kept.find(k => k.src === src)?.key

  useEffect(() => {
    if (!ctx) return
    const away = (e: MouseEvent) => { if (!ctxRef.current?.contains(e.target as Node)) setCtx(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setCtx(null) }
    window.addEventListener('mousedown', away)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('keydown', esc) }
  }, [ctx])

  const groupDrop = (groupId: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(ROW_MIME)) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
      setDropGroup(groupId)
      setDropLayer(null)
    },
    onDragLeave: () => setDropGroup(c => (c === groupId ? null : c)),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setDropGroup(null)
      const raw = e.dataTransfer.getData(ROW_MIME)
      if (raw) onDropIntoGroup(groupId, JSON.parse(raw) as string[])
    },
  })

  const layerDrop = (layerId: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(ROW_MIME)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setDropLayer(layerId)
    },
    onDragLeave: () => setDropLayer(c => (c === layerId ? null : c)),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropLayer(null)
      const raw = e.dataTransfer.getData(ROW_MIME)
      if (raw) onDropOutOfGroup(layerId, JSON.parse(raw) as string[])
    },
  })
  // 새로 만든 레이어는 곧장 이름을 치게 한다 — 기본 이름('레이어 2')을 그대로 두면 뜻은
  // 없고 이름만 있는 레이어가 쌓인다.
  const [renameNext, setRenameNext] = useState(false)
  useEffect(() => {
    if (!renameNext) return
    setRenameNext(false)
    const inp = nameRefs.current[activeLayerId]
    if (inp) { inp.focus(); inp.select() }
  }, [renameNext, activeLayerId])
  useEffect(() => { setOpenLayers(new Map()) }, [activeLayerId])

  const active = layers.find(l => l.id === activeLayerId) ?? layers[0]
  const groups = collectGroups(shapes)
  // 이름은 그룹 옆칸과 같은 정본(groups.groupLabel)을 쓴다 — 두 칸이 같은 그룹을 같은
  // 이름으로 부른다.
  const gname = new Map(groups.map(g => [g.id, g.name]))
  // 식구가 하나 남은 묶음은 그룹이 아니다 — 도형 한 줄로 센다(groups.MIN_GROUP_SIZE).
  const realGroups = new Set(groups.map(g => g.id))
  const layerIdx = (id: string) => layers.filter(l => l.id !== DEFAULT_LAYER_ID).findIndex(l => l.id === id) + 1

  const toggleGroup = (id: string) => setOpenGroups(s => {
    const next = new Set(s)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  const shapeRow = (s: OverlayShape, boxOn: boolean) => {
    const lit = !boxOn && selected.has(s.id)
    const inGroup = !!s.group && realGroups.has(s.group)
    const k = inGroup ? undefined : keptKey(s.id)
    return (
      <ShapeRow
        key={s.id} s={s} selected={lit}
        dragIds={lit ? selectedIds.filter(id => id !== s.id).concat(s.id) : [s.id]}
        onSelect={add => onSelectShape(s.id, add)}
        onToggleHidden={() => onToggleHidden([s.id], !s.hidden)}
        star={inGroup ? undefined : <StarBtn on={!!k} onClick={() => (k ? dropArchivedShape(k) : onKeep([s.id]))} />}
      />
    )
  }

  const groupBox = (r: Row & { kind: 'group' }, name: string) => {
    const on = r.members.every(m => selected.has(m.id))
    const allHidden = r.members.every(m => m.hidden)
    const open = openGroups.has(r.id)
    const ids = r.members.map(m => m.id)
    const k = keptKey(r.id)
    return (
      <div
        key={r.id}
        className={`ov-grp-wrap${on ? ' is-on' : ''}${dropGroup === r.id ? ' is-drop' : ''}`}
        {...groupDrop(r.id)}
      >
        {/* 목업은 두 줄 카드(아이콘 · 이름 · N개 오브젝트)를 그룹 옆칸에서만 쓰고, 레이어
            칸에서는 같은 그룹을 한 줄로 눕힌다 — 목록이 도형 줄과 같은 리듬으로 흐른다. */}
        <div
          className="ov-lay-grp-hd"
          onClick={() => { onSelect(ids); toggleGroup(r.id) }}
        >
          <span className="ov-lay-grp-nm">
            {name}
            {opPct(r.members) !== 100 && <i> · 불투명도 {opPct(r.members)}%</i>}
          </span>
          <Eye off={allHidden} onClick={() => onToggleHidden(ids, !allHidden)} />
          <StarBtn on={!!k} onClick={() => (k ? dropArchivedShape(k) : onKeep(ids))} />
        </div>
        {open && <>
          <div className="ov-grp-sep" />
          <div className="ov-grp-mem">{r.members.map(m => shapeRow(m, on))}</div>
        </>}
      </div>
    )
  }

  // MDMP: reference layers (locked, view only — refLayers.ts) are listed after the editable ones in an editor.
  const ordered = viewOnly ? layers : [...layers.filter(l => !isRefLayer(l)), ...layers.filter(isRefLayer)]
  const firstRef = viewOnly ? null : ordered.find(isRefLayer)?.id ?? null
  // read-only map: every layer starts open while the list is short (or there is one layer), else all start closed so
  // each layer header (name · count · eye) is in view — a caret opens one
  const viewOpen = layers.length <= 1 || shapes.length <= 12
  const sections = ordered.map(l => {
    const mine = shapes.filter(s => (s.layer ?? DEFAULT_LAYER_ID) === l.id)
    const byName = !q || l.name.toLowerCase().includes(q)
    const rows = toRows(mine, realGroups).filter(r => byName || rowHit(r, r.kind === 'group' ? (gname.get(r.id) ?? '') : '', q))
    return { l, mine, rows, hit: !q || byName || rows.length > 0 }
  })

  return (
    <aside className="ov-pane">
      <div className="ov-pane-hd">
        <span className="ov-pane-ti">레이어{shapes.length > 0 && <b>{shapes.length}</b>}</span>
        {/* 이 저장소에서 레이어는 '계획 종류'가 아니라 '어디서 온 묶음인가'다(자동 생성분이
            '문서 통제수단' · '좌표표·부록2' 인 것과 같은 축) — 라벨도 그렇게 부른다. */}
        {!viewOnly && <button
          className="ov-lay-add" title="레이어 추가 — 만들고 바로 이름을 칩니다"
          onClick={() => { setRenameNext(true); onAddLayer() }}
        >+ 레이어</button>}
        <button className="ov-pane-x" onClick={onClose} title="닫기" aria-label="닫기">✕</button>
      </div>
      {shapes.length > 0 && (
        <input
          className="ov-pane-q" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="이름으로 찾기" spellCheck={false}
        />
      )}
      {/* 지금 그리는 레이어에 걸리는 불투명도. 표시/숨김은 트리의 각 줄이, 삭제는 머리의 오른쪽 단추 메뉴가 맡는다. */}
      {active && (
        <div className="ov-lay-ctl">
          <OpacityField
            id={`ov-op-${active.id}`} value={active.opacity}
            title={`'${active.name}' 레이어 불투명도`}
            onChange={v => onSetLayerOpacity(active.id, v)}
          />
        </div>
      )}
      <div className="ov-pane-list is-layers">
        {sections.map(({ l, mine, rows, hit }) => {
          if (!hit) return null
          const isActive = l.id === activeLayerId
          const ref = isRefLayer(l)
          const open = openLayers.get(l.id) ?? (q ? true : viewOnly ? viewOpen : isActive || l.id === DEFAULT_LAYER_ID)
          const lc = layerColor(layers, l.id)
          return (
            <Fragment key={l.id}>
            {l.id === firstRef && <div className="ov-tree-sec" title="다른 도/서식 · 시나리오 등 함께 보이는 도면 — 잠겨 있어 고칠 수 없고, 이 도면과 함께 저장되지 않습니다">참고 레이어 · 보기 전용</div>}
            <div
              className={`ov-tree${isActive ? ' is-on' : ''}${l.visible ? '' : ' is-hid'}${ref ? ' is-ref' : ''}`}
              style={{ '--lc': lc } as React.CSSProperties}
            >
              <div
                className="ov-tree-hd"
                title={ref ? '참고 레이어 — 잠겨 있어 고칠 수 없고 저장되지 않습니다 (눈으로 보이기 · 감추기)' : undefined}
                // a reference layer never becomes the working layer — its header only opens / closes the list
                onClick={() => { if (ref) setOpenLayers(m => new Map(m).set(l.id, !open)); else if (!isActive) onSetActive(l.id); else if (!open) setOpenLayers(m => new Map(m).set(l.id, true)) }}
                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setCtx({ id: l.id, x: e.clientX, y: e.clientY }) }}
              >
                <button
                  type="button" className="ov-tree-caret-btn" title="펼치기 / 접기" aria-label="펼치기 / 접기"
                  onClick={e => { e.stopPropagation(); setOpenLayers(m => new Map(m).set(l.id, !open)) }}
                >
                  <Caret open={open} />
                </button>
                <i className="ov-tree-dot" />
                <input
                  ref={el => { nameRefs.current[l.id] = el }}
                  className="ov-tree-nm" value={l.name} spellCheck={false} title={ref ? l.name : '눌러서 이름을 고칩니다'}
                  readOnly={ref} tabIndex={ref ? -1 : undefined}
                  onClick={e => { if (!ref) e.stopPropagation() }}
                  onChange={e => onRenameLayer(l.id, e.target.value)}
                  onBlur={() => { if (!l.name.trim()) onRenameLayer(l.id, l.id === DEFAULT_LAYER_ID ? '기본' : `레이어 ${layerIdx(l.id)}`) }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
                />
                {isActive && !ref && <span className="ov-tree-cur">작업 중</span>}
                {ref && <span className="ov-tree-ref">잠금</span>}
                <span className="ov-tree-n">{mine.length}{l.opacity !== 1 && !ref ? ` · ${Math.round(l.opacity * 100)}%` : ''}</span>
                <Eye off={!l.visible} onClick={() => onSetLayerVisible(l.id, !l.visible)} />
              </div>
              {open && (
                <div className={`ov-tree-kids${dropLayer === l.id ? ' is-drop' : ''}`} {...(ref ? {} : layerDrop(l.id))}>
                  {mine.length === 0 && <div className="ov-pane-none">비어 있습니다</div>}
                  {rows.map(r => (
                    r.kind === 'shape' ? shapeRow(r.shape, false) : groupBox(r, gname.get(r.id) ?? '그룹')
                  ))}
                </div>
              )}
            </div>
            </Fragment>
          )
        })}
        {q && sections.every(s => !s.hit) && <div className="ov-pane-none">찾는 것이 없습니다</div>}
      </div>
      {ctx && (
        <div ref={ctxRef} className="ov-ctx" style={{ left: ctx.x, top: ctx.y }} onContextMenu={e => e.preventDefault()}>
          <button type="button" disabled={viewOnly} onClick={() => { setCtx(null); setRenameNext(true); onAddLayer() }}>새 레이어</button>
          <button type="button" disabled={isRefId(ctx.id)} onClick={() => { const inp = nameRefs.current[ctx.id]; setCtx(null); if (inp) { inp.focus(); inp.select() } }}>이름 바꾸기</button>
          <div className="ov-ctx-sep" />
          <button
            type="button" disabled={ctx.id === DEFAULT_LAYER_ID || isRefId(ctx.id) || layers.filter(x => !isRefLayer(x)).length <= 1}
            onClick={async () => {
              const l = layers.find(x => x.id === ctx.id)
              setCtx(null)
              if (!l) return
              const n = shapes.filter(s => (s.layer ?? DEFAULT_LAYER_ID) === l.id).length
              // 방책 화면은 자동 저장이라 지우는 즉시 서버에 굳는다 — 한 번 묻는다.
              // MDMP port: the working layer may carry another name (e.g. 「교관 주석」)
              const home = layers.find(x => x.id === DEFAULT_LAYER_ID)?.name
              if (!(await ask(`'${l.name}' 레이어를 지울까요?\n안에 있는 도형 ${n}개는 ${home && home !== '기본' ? `'${home}' 레이어` : '기본 레이어'}로 옮겨집니다.`, { ok: '삭제', danger: true }))) return
              onRemoveLayer(l.id)
            }}
          >레이어 삭제</button>
        </div>
      )}
    </aside>
  )
}
