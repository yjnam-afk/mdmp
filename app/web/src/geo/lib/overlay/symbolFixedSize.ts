// 부호 크기 고정 모드 — 부호·단일점 표지의 줌 연동(symbolZoomScale)을 끄고 기준
// 크기(z15 배수 1.0)로 화면 고정한다(지휘관 요청 2026-08: 축척 무관 일정 크기 보기).
//
// 값은 브라우저 단위로 기억한다(localStorage — usePlaybarVisible 과 같은 성격의
// 사용자 표시 설정). 렌더 루프(매 프레임)와 hitTest 가 symbolZoomScale 경유로
// 읽으므로 모듈 변수로 들고, setter 가 변수와 localStorage 를 함께 갱신한다 —
// sidc/flag.ts 의 '새로고침 전제' 1회 캐시와 달리 라이브 반영이다(토글 후
// triggerRepaint 는 UI 쪽 몫).

// MDMP 는 기본이 줌 연동 (교관 2026-10-29 「줌인 줌아웃할 때 단대부호나 모든 부호들을 확대 축소해줘」) — 옛 aetem 키에 남은 고정값은 안 읽는다
const KEY = 'mdmp.overlay.symbol-fixed-size'

let fixed: boolean = (() => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
})()

export function symbolFixedSize(): boolean {
  return fixed
}

export function setSymbolFixedSize(v: boolean): void {
  fixed = v
  try {
    if (v) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch { /* quota/private mode — 세션 한정으로만 동작 */ }
}
