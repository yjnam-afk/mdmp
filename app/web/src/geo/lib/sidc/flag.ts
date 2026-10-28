// milsymbol 렌더러 피처 플래그 (Phase 2) — 기본 on.
//
// 표준 부대부호는 milsymbol(2525 표준 아이콘), 커스텀·재현 부호는 명부 spec 으로
// 렌더한다. 저장 코드 재매핑(legacyRemap/046)은 이 플래그와 무관하게 항상 적용된다 —
// 플래그가 바꾸는 것은 렌더링 방식뿐이다.
//
// 강제 off(레거시 벡터 렌더러로 회귀): 콘솔에서 localStorage.setItem('sidc.milsymbol', '0') 후 새로고침.
// 되돌리기: localStorage.removeItem('sidc.milsymbol')(또는 '1') 후 새로고침.
// off 면 부대부호 렌더링은 기존 벡터 렌더러(lib/editor/symbols.ts) 경로 그대로다.

const KEY = 'sidc.milsymbol'

let cached: boolean | null = null

export function milsymbolEnabled(): boolean {
  // 60fps 렌더 루프에서 매 draw 마다 불리므로 모듈 수명 동안 1회만 읽는다
  // (토글은 새로고침 전제 — 위 사용법 주석).
  if (cached === null) {
    try {
      // 기본 on — 명시적 '0' opt-out 일 때만 off. localStorage 없으면(SSR/test) on.
      cached = typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== '0'
    } catch {
      cached = true
    }
  }
  return cached
}
