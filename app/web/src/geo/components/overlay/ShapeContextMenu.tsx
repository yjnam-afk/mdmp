// 오른쪽 단추 메뉴 — 목업 auron(3).html 의 `.ctx`. 지도 위 도형에서 부른다.
import { useEffect, useRef } from 'react'
import type { PlanLayer } from '@geo/lib/overlay/types'
import './overlayEditorPane.css'

export type CtxAction = 'copy' | 'paste' | 'del' | 'group' | 'ungroup' | 'keep' | 'lock'

export default function ShapeContextMenu({
  x, y, locked, reference, canPaste, canGroup, canUngroup, layers, shapeLayerId, onClose, onAction, onSendToLayer,
}: {
  x: number
  y: number
  locked: boolean
  // MDMP: a reference-layer shape (view only) — copy / keep only.
  reference?: boolean
  canPaste: boolean
  canGroup: boolean
  canUngroup: boolean
  // 레이어로 보내기 — 세부 속성 칸의 레이어 칸은 도형 하나만 옮긴다. 여러 개·그룹째
  // 옮기는 길이 여기뿐이라 오른쪽 단추 메뉴에 단다.
  layers: PlanLayer[]
  shapeLayerId?: string
  onClose: () => void
  onAction: (a: CtxAction) => void
  onSendToLayer: (layerId: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('mousedown', away)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('keydown', esc) }
  }, [onClose])

  const item = (a: CtxAction, label: string, disabled = false) => (
    <button type="button" disabled={disabled} onClick={() => { onAction(a); onClose() }}>{label}</button>
  )

  return (
    <div ref={ref} className="ov-ctx" style={{ left: x, top: y }} onContextMenu={e => e.preventDefault()}>
      {item('copy', '복사')}
      {item('paste', '붙여넣기', !canPaste)}
      {item('del', '삭제', reference)}
      <div className="ov-ctx-sep" />
      {item('group', '그룹', !canGroup || reference)}
      {item('ungroup', '그룹 해제', !canUngroup || reference)}
      <div className="ov-ctx-sep" />
      {item('keep', '보관')}
      {item('lock', reference ? '참고 레이어 · 고정됨' : locked ? '고정 해제' : '오브젝트 고정', reference)}
      {!reference && layers.length > 1 && <>
        <div className="ov-ctx-sep" />
        <div className="ov-ctx-hd">레이어로 보내기</div>
        {layers.map(l => (
          <button
            key={l.id} type="button" disabled={l.id === shapeLayerId}
            onClick={() => { onSendToLayer(l.id); onClose() }}
          >{l.name}</button>
        ))}
      </>}
    </div>
  )
}
