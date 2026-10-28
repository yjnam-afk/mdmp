import type { ReactNode } from 'react'

// 디자인 시스템 07 카드영역 헤더의 React 진입점 — 목업 .opord-ca-head.
// 좌우로 나란히 놓인 카드(지도 ↔ 내용)의 본문 상단선을 맞추려면 헤더 높이가
// 내용물과 무관하게 같아야 한다. 높이는 --ca-head-h 가 고정하므로 확장 버튼이
// 있든 없든 47px 이다. 스타일은 styles/design-system.css 가 정본이다.

export default function CardAreaHead({ title, sub, actions }: {
  /** 제목 — 14px/700. */
  title: ReactNode
  /** 제목 뒤에 흐리게 잇는 보조 문구. " · IPB 확정 배치" 처럼 구분점까지 포함해 넘긴다. */
  sub?: ReactNode
  /** 우측 액션 — 확장 버튼·링크 등. 여럿이면 8px 간격으로 늘어놓는다. */
  actions?: ReactNode
}) {
  return (
    <div className="opord-ca-head">
      <span className="opord-ca-title">
        {title}
        {sub != null && <span className="opord-ca-sub">{sub}</span>}
      </span>
      {actions != null && <span className="opord-ca-actions">{actions}</span>}
    </div>
  )
}
