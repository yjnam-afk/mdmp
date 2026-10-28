// 표 셀 나누기(운용자 요청 2026-09-14) — 커서가 있는 칸을 양옆(왼쪽·오른쪽) 또는 위아래 두 칸으로.
// tiptap 의 splitCell 은 병합한 칸을 원래 칸들로 되돌리기만 해서 보통 칸은 못 나눈다.
// 규칙(한글 HWP 셀 나누기와 같게):
//  · 병합한 칸(colspan/rowspan>1)이면 그 방향으로 한 칸을 떼어낸다 — 표는 안 자란다.
//  · 보통 칸이면 그 칸 오른쪽(아래)에 열(행)을 하나 끼우되, 다른 행(열)의 칸들은
//    colspan(rowspan)을 하나 늘려 이어진 채로 둔다 — 나뉘는 건 그 칸 하나뿐.
// 끌어 고른 여러 칸이면 맨 앞 칸 하나만 나눈다.
import type { EditorState, Transaction } from '@tiptap/pm/state'
import { addColSpan, isInTable, removeColSpan, selectionCell, TableMap } from '@tiptap/pm/tables'

export type SplitDir = 'sideways' | 'stacked'   // 양옆 | 위아래

type CellAttrs = { colspan: number; rowspan: number; colwidth: number[] | null }

export function splitCellDir(state: EditorState, dir: SplitDir): Transaction | null {
  if (!isInTable(state)) return null
  const $cell = selectionCell(state)
  const cell = $cell.nodeAfter
  if (!cell) return null
  const table = $cell.node(-1)
  const tableStart = $cell.start(-1)
  const map = TableMap.get(table)
  const rect = map.findCell($cell.pos - tableStart)
  const attrs = cell.attrs as CellAttrs
  const tr = state.tr
  // 새 칸 — 정렬 등 attr 는 원래 칸을 따르되 span·열 너비는 따로 준다.
  const fresh = (over: Partial<CellAttrs>) => cell.type.createAndFill({ ...cell.attrs, ...over })!

  if (dir === 'sideways') {
    if (attrs.colspan > 1) {
      tr.setNodeMarkup($cell.pos, null, removeColSpan(attrs, attrs.colspan - 1))
      tr.insert($cell.pos + cell.nodeSize, fresh({ colspan: 1, colwidth: attrs.colwidth ? [attrs.colwidth[attrs.colspan - 1]] : null }))
      return tr
    }
    // 다른 행에서 새 열 자리(rect.right)를 덮게 될 칸들 — 폭을 하나씩 늘린다(같은 칸은 한 번만).
    const seen = new Set<number>()
    for (let row = 0; row < map.height; row++) {
      if (row >= rect.top && row < rect.bottom) continue
      const pos = map.map[row * map.width + rect.right - 1]
      if (seen.has(pos)) continue
      seen.add(pos)
      const n = table.nodeAt(pos)!
      tr.setNodeMarkup(tableStart + pos, null, addColSpan(n.attrs as CellAttrs, rect.right - map.colCount(pos)))
    }
    tr.insert($cell.pos + cell.nodeSize, fresh({ colspan: 1, colwidth: null }))
    return tr
  }

  if (attrs.rowspan > 1) {
    tr.setNodeMarkup($cell.pos, null, { ...attrs, rowspan: attrs.rowspan - 1 })
    tr.insert(tableStart + map.positionAt(rect.bottom - 1, rect.left, table), fresh({ rowspan: 1 }))
    return tr
  }
  // 다른 열에서 새 행 자리(rect.bottom)를 덮게 될 칸들 — 높이를 하나씩 늘린다.
  const seen = new Set<number>()
  for (let col = 0; col < map.width; col++) {
    if (col >= rect.left && col < rect.right) continue
    const pos = map.map[(rect.bottom - 1) * map.width + col]
    if (seen.has(pos)) continue
    seen.add(pos)
    const n = table.nodeAt(pos)!
    tr.setNodeMarkup(tableStart + pos, null, { ...n.attrs, rowspan: (n.attrs as CellAttrs).rowspan + 1 })
  }
  let rowPos = tableStart
  for (let i = 0; i < rect.bottom; i++) rowPos += table.child(i).nodeSize
  tr.insert(rowPos, table.child(rect.top).type.create(null, fresh({ rowspan: 1 })))
  return tr
}
