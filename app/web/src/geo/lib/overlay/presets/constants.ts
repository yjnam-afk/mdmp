// Shared radius (px) for single-click point-marker presets — fire_mark,
// combat_outpost, checkpoint, strongpoint — so the markers stay visually uniform.
// 14px: 종전 10px 은 줌 축소 배율(symbolZoomScale 0.5~0.7)과 곱해져 편집기 기본 축척에서
// 지름 14px 안팎이라 너무 작았다(운용자 지적 2026-09-03). 부대 부호 44px 와 비례를 맞춘다.
export const POINT_MARKER_RADIUS = 16

// 점 표지(1점 프리셋)의 줌 축소 배율 하한 — 부대 부호는 줌아웃 시 0.5배까지 줄여 과밀을 피하지만
// 협조점·전투초 같은 점 표지는 그만큼 줄면 안 보인다(운용자 지적 2026-09-03). 확대 배율은 공용대로.
export const POINT_SYMBOL_MIN_SCALE = 0.85

// 점 표지 선 굵기 하한 — 줌아웃(0.85배)에서 2px 선은 멀리서 안 읽힌다(운용자 2026-10-08).
export const POINT_MARKER_MIN_STROKE = 3
