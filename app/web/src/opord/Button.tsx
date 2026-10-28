import type { ButtonHTMLAttributes, ReactNode } from 'react'

// 디자인 시스템 03 버튼의 React 진입점.
// 스타일을 여기서 다시 정의하지 않는다 — styles/design-system.css 의 클래스를 고르기만
// 한다. 정본이 CSS 한 곳에 남아야 문서·회귀 검사(tests/test_invariants.py)와 어긋나지
// 않고, 인라인 style 로 규격이 화면마다 갈리는 일이 다시 생기지 않는다.

export type ButtonVariant =
  | 'confirm'   // 주 행동 — accent 채움. 페이지 머리 '확정'
  | 'next'      // 다음 단계 — 연한 파랑. 마지막 단계면 confirm 처럼 채운다(is-confirm)
  | 'save'      // 보조 — 외곽선
  | 'prev'      // 이전 — 외곽선
  | 'close'     // 모달 닫기 — 외곽선 + 빨강 호버. 저장하지 않고 나가는 dismiss 다
  | 'add'       // 카드 안 ＋추가 계열 — 28px 외곽선. 파랑이 기본
  | 'remove'    // 카드 안 삭제 — 28px 외곽선 빨강
  | 'run'       // 재도출·자동 계산 등 실행 — 반투명 흰 바닥
  | 'edit'      // 편집 진입 — 연한 파랑
  | 'icon'      // 42px 정사각 아이콘 버튼

const CLASS: Record<ButtonVariant, string> = {
  confirm: 'btn-confirm',
  next: 'btn-next',
  save: 'btn-save',
  prev: 'btn-prev',
  close: 'btn-close',
  add: 'ipb-add blue',
  remove: 'ipb-add red',
  run: 'ipb-run-btn',
  edit: 'ipb-edit-btn',
  icon: 'icon-btn',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant: ButtonVariant
  /** next 전용 — 마지막 단계라 '확정'으로 동작할 때 accent 채움으로 올린다. */
  isConfirm?: boolean
  /** add 전용 — "지도에서 지정" 대기 상태. 채움으로 현재 모드를 알린다. */
  armed?: boolean
  children?: ReactNode
}

export default function Button({
  variant, isConfirm, armed, className, children, ...rest
}: ButtonProps) {
  const cls = [
    CLASS[variant],
    variant === 'next' && isConfirm ? 'is-confirm' : '',
    variant === 'add' && armed ? 'armed' : '',
    className ?? '',
  ].filter(Boolean).join(' ')
  return <button className={cls} {...rest}>{children}</button>
}
