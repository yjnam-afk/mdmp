// 그룹 목록 패널 — 목업 auron.html 의 `#ov-group` 옆칸.
// 이름으로 찾기 → 불투명도 % → 그룹 상자. 상자 하나가 그룹 하나이고, 머리에 격자 아이콘 ·
// 이름 · '몇 개 오브젝트', 누르면 구분선 아래로 식구가 레이어 옆칸과 같은 줄로 펴진다.
import { useState, type MouseEvent } from 'react'
import type { OverlayShape, PlanLayer } from '@geo/lib/overlay/types'
import { DEFAULT_LAYER_ID, layerColor } from '@geo/lib/overlay/layers'
import { dropArchivedShape, useArchivedShapes } from '@geo/lib/overlay/shapeArchive'
import { collectGroups, groupOpacityOf } from '@geo/lib/overlay/groups'
import { shapeRowName } from '@geo/lib/overlay/shapeName'
import { Eye, GroupCard, ROW_MIME, ShapeRow, StarBtn } from './layerRow'
import OpacityField from './OpacityField'
import './overlayEditorPane.css'

export default function GroupPanel({
  shapes, layers, selectedIds, expandedId, onClose, onSelectShape, onDropIntoGroup, onSelectGroup, onToggleHidden, onToggleExpand,
  onSetOpacity, onRenameGroup, onKeep, onContextMenu,
}: {
  shapes: OverlayShape[]
  layers: PlanLayer[]
  selectedIds: string[]
  expandedId: string | null
  onClose: () => void
  onSelectShape: (id: string, additive: boolean) => void
  onDropIntoGroup: (groupId: string, ids: string[]) => void
  onSelectGroup: (memberIds: string[]) => void
  onToggleHidden: (ids: string[], hidden: boolean) => void
  onToggleExpand: (groupId: string) => void
  onSetOpacity: (ids: string[], opacity: number) => void
  // 그룹 이름 고치기 — 식구 전원의 group_name 에 심는다(빈 이름이면 '그룹 N' 으로 되돌아간다).
  onRenameGroup: (ids: string[], name: string) => void
  onKeep: (ids: string[]) => void
  // 지도 도형과 같은 오른쪽 단추 메뉴를 이 카드에서도 연다(복사·삭제·그룹 해제·보관 …).
  onContextMenu: (e: MouseEvent, memberIds: string[]) => void
}) {
  const [query, setQuery] = useState('')
  // 이름을 고치는 동안은 친 글자를 그대로 들고 있는다 — 저장본에 곧장 심으면 한 글자마다
  // 도면이 바뀌고, 다 지운 순간 '그룹 N' 으로 되돌아가 이어 칠 수가 없다.
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [dropGroup, setDropGroup] = useState<string | null>(null)
  const groups = collectGroups(shapes)
  const selected = new Set(selectedIds)
  const kept = useArchivedShapes()

  // 찾기 — 그룹 이름으로 거른다. 이름 없는 그룹은 '그룹 N' 뿐이라 식구 이름도 같이 본다.
  const q = query.trim().toLowerCase()
  const shown = q
    ? groups.filter(g => g.name.toLowerCase().includes(q) || g.members.some(m => shapeRowName(m).toLowerCase().includes(q)))
    : groups

  // 불투명도가 걸리는 곳 — 마지막으로 짚은(펼친·고른) 그룹. 짚은 것이 없으면 목록의 모든
  // 그룹에 걸린다(목업 그대로).
  const current = groups.find(g => g.id === expandedId)
    ?? groups.find(g => g.members.some(m => selected.has(m.id)))
  const target = current ? current.members : groups.flatMap(g => g.members)

  return (
    <aside className="ov-pane">
      <div className="ov-pane-hd">
        <span className="ov-pane-ti">그룹{groups.length > 0 && <b>{groups.length}</b>}</span>
        <button className="ov-pane-x" onClick={onClose} title="닫기" aria-label="닫기">✕</button>
      </div>
      {groups.length > 0 && (<>
        <input
          className="ov-pane-q" value={query} onChange={e => setQuery(e.target.value)}
          placeholder="이름으로 찾기" spellCheck={false}
        />
        <OpacityField
          id="ov-group-op"
          value={current ? groupOpacityOf(current.members) : 1}
          title={current ? `${current.name} 에 걸립니다` : '그룹을 고르지 않으면 모든 그룹에 걸립니다'}
          onChange={v => onSetOpacity(target.map(m => m.id), v)}
        />
      </>)}
      <div className="ov-pane-list">
        {groups.length === 0 && <div className="ov-pane-none">그룹 생성시 표시됩니다</div>}
        {groups.length > 0 && shown.length === 0 && <div className="ov-pane-none">찾는 것이 없습니다</div>}
        {shown.map((g) => {
          const on = g.members.some((m) => selected.has(m.id))
          const open = expandedId === g.id
          const ids = g.members.map((m) => m.id)
          // 그룹 눈은 식구 전원을 한꺼번에 여닫는다 — 다 감춰져 있을 때만 꺼진 것으로 본다.
          const allHidden = g.members.every((m) => m.hidden)
          const lid = g.members[0].layer ?? DEFAULT_LAYER_ID
          const keptKey = kept.find(k => k.src === g.id)?.key
          return (
            <div
              key={g.id}
              className={`ov-grp-wrap${on ? ' is-on' : ''}${dropGroup === g.id ? ' is-drop' : ''}`}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(ROW_MIME)) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setDropGroup(g.id)
              }}
              onDragLeave={() => setDropGroup((c) => (c === g.id ? null : c))}
              onDrop={(e) => {
                e.preventDefault()
                setDropGroup(null)
                const raw = e.dataTransfer.getData(ROW_MIME)
                if (raw) onDropIntoGroup(g.id, JSON.parse(raw) as string[])
              }}
            >
              <GroupCard
                name={g.name} count={g.members.length} opacity={groupOpacityOf(g.members)}
                color={layerColor(layers, lid)} sub={/* MDMP port: a renamed working layer (e.g. 「교관 주석」) shows its name */ (lid === DEFAULT_LAYER_ID && (layers.find(l => l.id === lid)?.name ?? '기본') === '기본') ? '기본 레이어' : (layers.find(l => l.id === lid)?.name ?? '기본 레이어')}
                editing={renaming === g.id}
                draft={draft}
                onDraft={setDraft}
                onRenameStart={() => { setDraft(g.name); setRenaming(g.id) }}
                onRenameEnd={() => { onRenameGroup(ids, draft); setRenaming(null) }}
                onClick={() => { onSelectGroup(ids); onToggleExpand(g.id) }}
                onContextMenu={(e) => { onSelectGroup(ids); onContextMenu(e, ids) }}
                right={<>
                  <Eye off={allHidden} onClick={() => onToggleHidden(ids, !allHidden)} />
                  <StarBtn on={!!keptKey} onClick={() => (keptKey ? dropArchivedShape(keptKey) : onKeep(ids))} />
                </>}
              />
              {open && <div className="ov-grp-sep" />}
              {open && (
                <div className="ov-grp-mem">
                  {g.members.map((m) => (
                    <ShapeRow
                      key={m.id} s={m} selected={selected.has(m.id)}
                      dragIds={selected.has(m.id) ? selectedIds : [m.id]}
                      onSelect={add => onSelectShape(m.id, add)}
                      onToggleHidden={() => onToggleHidden([m.id], !m.hidden)}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
