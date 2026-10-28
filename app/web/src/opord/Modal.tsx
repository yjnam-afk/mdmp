import type { CSSProperties, ReactNode } from 'react'
import { useEffect } from 'react'
import CardAreaHead from './CardAreaHead'
import Button from './Button'

// 모달 — 어두운 막 위에 뜨는 상자. 머리는 카드영역 헤더(CardAreaHead)를 그대로 써서
// 계획 화면 카드와 같은 47px·10px 14px 규격을 지킨다. 막을 누르거나 Esc 로 닫힌다.
// title 을 주지 않으면 머리 없는 작은 대화상자(확인창)가 된다.

export default function Modal({
  title, sub, actions, onClose, width, height, closeLabel = '닫기', bare, closeOnEsc = true, children,
}: {
  title?: ReactNode
  sub?: ReactNode
  /** 머리 우측, 닫기 버튼 왼쪽에 놓을 것 — 상태 배지·보조 버튼 등. */
  actions?: ReactNode
  onClose: () => void
  width?: CSSProperties['width']
  height?: CSSProperties['height']
  closeLabel?: string
  /** 머리 없이 본문만 — 확인창. */
  bare?: boolean
  /** false 면 Esc 로 닫지 않는다 — 본문이 Esc 를 자체 키로 쓰는 경우(도면 캔버스의 그리기 취소). */
  closeOnEsc?: boolean
  children?: ReactNode
}) {
  useEffect(() => {
    if (!closeOnEsc) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, closeOnEsc])

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div
        className={`modal-box${bare || title == null ? ' bare' : ''}`}
        style={{ width, height }}
        role="dialog" aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {title != null && (
          <CardAreaHead
            title={title} sub={sub}
            actions={<>{actions}<Button variant="close" onClick={onClose}>{closeLabel}</Button></>}
          />
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}
