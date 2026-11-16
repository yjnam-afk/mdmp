// 작전 투명도 편집기 좌측 도구 레일 — 목업 auron(3).html 의 `.rail` 규격(폭 70, 버튼 42×42).
// 아이콘만 두고 이름·단축키는 툴팁으로 넘겨 지도 폭을 아낀다.
//
// 도구를 고르면 그 도구의 종류가 옆 서랍(ToolDrawer)에 펼쳐진다. 포인트는 이 저장소에
// 대응하는 도구가 없고 전부 프리셋이라, 단추가 서랍만 연다.
import { Fragment } from 'react'
import type { ToolId, PrimitiveTool } from '@geo/store/overlayEditor'
import { TOOL_ICON, type IconId } from './toolIcons'
import { POINT_TOOLS } from '@geo/lib/overlay/toolDrawer'
import './overlayEditorRail.css'

// MDMP port: a tablet has no hover tooltip — each button carries its short name under the icon (.rail-lbl).
function Btn({ id, on, title, onClick }: { id: IconId; on: boolean; title: string; onClick: () => void }) {
  const name = title.replace(/\s*\(.*\)\s*$/, '')
  return (
    <button type="button" className={`rail-btn${on ? ' is-on' : ''}`} title={title} aria-label={title} onClick={onClick}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {TOOL_ICON[id]}
      </svg>
      <span className="rail-lbl" aria-hidden>{name}</span>
    </button>
  )
}

// 레일에 세우는 기본 도구 — 순서는 목업(고르는 도구 → 구분선 → 그리는 도구)을 따른다.
// 선과 화살표는 한 단추다(운용자 결정 2026-09-09) — 서랍도 하나로 합쳤다(toolDrawer).
// 화살표 도구(arrow)는 그대로 남아 있고, 서랍에서 고르면 그 도구로 바뀐다.
const DRAW_TOOLS: { id: PrimitiveTool; label: string; key: string }[] = [
  { id: 'line', label: '선·화살표', key: 'L' },
  { id: 'polygon', label: '다각형', key: 'P' },
  { id: 'circle', label: '원', key: 'C' },
  { id: 'label', label: '라벨', key: 'T' },
  { id: 'unit', label: '부대', key: 'U' },
]

export default function ToolRail({ tool, allow, canDraw = true, pointActive, layersOpen, groupsOpen, archiveOpen, orbatOpen = false, hasOrbat = false, importOpen = false, hasImport = false, simple = false, onSelect, onOpenPoint, onToggleLayers, onToggleGroups, onToggleArchive, onToggleOrbat, onToggleImport }: {
  tool: ToolId
  allow?: ToolId[]                 // 화면이 도구를 제한하면(IPB 등) 그 목록만 세운다
  // MDMP port: false = nothing can be drawn or placed here (보기 전용 · 선택만) — 그룹 · 보관함 are not offered
  canDraw?: boolean
  // 포인트 계열 도구를 고른 상태인가 — 레일은 '지금 무엇을 그리는가'를 하나만 밝힌다.
  pointActive: boolean
  layersOpen: boolean
  groupsOpen: boolean
  archiveOpen: boolean
  // MDMP: 편제 옆칸 (전투편성 → 지도 배치) — the host passes the panel; without one the button is not offered
  orbatOpen?: boolean
  hasOrbat?: boolean
  onToggleOrbat?: () => void
  // MDMP 가져오기 옆칸 (내가 그린 방책도 → 이 방책도): the host passes the panel
  importOpen?: boolean
  hasImport?: boolean
  onToggleImport?: () => void
  // MDMP 학생 편집기: 선택 · 편제 · 레이어 · 그리기 도구만 (그룹 · 부호 보관함 없음)
  simple?: boolean
  onSelect: (id: PrimitiveTool) => void
  onOpenPoint: () => void
  onToggleLayers: () => void
  onToggleGroups: () => void
  onToggleArchive: () => void
}) {
  const usable = (id: ToolId) => !allow || allow.includes(id)
  const draw = DRAW_TOOLS.filter((t) => usable(t.id))
  // MDMP port: 포인트 shows whenever a point preset is allowed (it used to ride on 'circle' being allowed); it keeps
  // the mockup's place right after 원, or after the last draw tool before 라벨 when 원 is filtered out.
  const pointOn = !allow || allow.some((id) => POINT_TOOLS.has(id))
  const ORDER = DRAW_TOOLS.map((t) => t.id)
  const pointAfter = pointOn ? (draw.filter((t) => ORDER.indexOf(t.id) <= ORDER.indexOf('circle')).pop()?.id ?? null) : null
  return (
    <div className="rail">
      {usable('select') && (
        <Btn id="select" on={tool === 'select'} title="선택 (V)" onClick={() => onSelect('select')} />
      )}
      {hasOrbat && simple && <Btn id="orbat" on={orbatOpen} title="편제" onClick={() => onToggleOrbat?.()} />}
      {/* MDMP: 보기 전용 (그릴 수 없는 지도) 에는 레이어 단추도 없다 (사용자 2026-11-16 「레이어도」) */}
      {canDraw && <Btn id="layers" on={layersOpen} title="레이어" onClick={onToggleLayers} />}
      {hasImport && simple && <Btn id="import" on={importOpen} title="가져오기" onClick={() => onToggleImport?.()} />}
      {hasOrbat && !simple && <Btn id="orbat" on={orbatOpen} title="편제" onClick={() => onToggleOrbat?.()} />}
      {canDraw && !simple && (<>
        <div className="rail-sep" />
        <Btn id="groups" on={groupsOpen} title="그룹 (G)" onClick={onToggleGroups} />
        <Btn id="archive" on={archiveOpen} title="보관함" onClick={onToggleArchive} />
      </>)}
      {(draw.length > 0 || pointOn) && <div className="rail-sep" />}
      {draw.map((t) => (
        <Fragment key={t.id}>
          <Btn id={t.id} on={tool === t.id} title={`${t.label} (${t.key})`} onClick={() => onSelect(t.id)} />
          {/* 목업은 원 다음이 포인트다. 이 저장소엔 point 도구가 없어(전부 프리셋)
              단추가 도구를 바꾸지 않고 포인트 서랍만 연다. */}
          {t.id === pointAfter && <Btn id="point" on={pointActive} title="포인트 (O)" onClick={onOpenPoint} />}
        </Fragment>
      ))}
      {pointOn && pointAfter === null && <Btn id="point" on={pointActive} title="포인트 (O)" onClick={onOpenPoint} />}
    </div>
  )
}
