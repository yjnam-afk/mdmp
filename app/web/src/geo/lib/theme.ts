// Central color and size tokens for aetem_adapter frontend.
// All hardcoded hex values and magic numbers should reference these.
//
// UI chrome 색(배경·글자·선·강조·상태·버튼·배지)은 styles/tokens.css 의
// JS 미러다 — canvas fillStyle·maplibre paint 처럼 var() 를 못 쓰는 자리가
// 있어 리터럴로 두되, 값은 반드시 토큰과 같아야 한다. 주석의 "→ --token" 이
// 대응 관계다. 한쪽만 바꾸지 말 것.
//
// 반면 맵/교리 색(AOA_* · AXIS_* · SECTOR_* · OCOKA_* · THREAT_* · BRANCH_* ·
// ROLE_* · REGION_* · SIDE_*)은 디자인 시스템 관할이 아니다.
// 지도 판독성과 교리 표기가 정본이므로 토큰에 맞춰 바꾸지 않는다.

// ── COLORS ──────────────────────────────────────────────────────────────────
export const CLR = {
  // Side: Blue (friendly)
  SIDE_BLUE:        '#3b82f6',  // 맵 마커 fill(canvas), UnitList 사이드 닷, 버튼 배경/테두리
  SIDE_BLUE_LIGHT:  '#60a5fa',  // 드론 SVG body, HUD Blue 카운트 텍스트, 마커 stroke
  SIDE_BLUE_DARK:   '#1f6feb',  // RegionDrawer 뷰포인트 선택 버튼 배경
  SIDE_BLUE_DEEP:   '#2563eb',  // TimelineBar·HeaderHUD·Dashboard active 버튼 배경, region fill
  SIDE_BLUE_DEEPER: '#1d4ed8',  // 에디터 군사 심볼 stroke

  // Side: Red (enemy)
  SIDE_RED:         '#ef4444',  // 맵 마커 fill(canvas), UnitList 사이드 닷, AoaInspector corridor#1 범례 점, HUD 에러 dot
  SIDE_RED_DEEPER:  '#dc2626',
  SIDE_RED_LIGHT:   '#f87171',  // 마커 stroke, HUD Red 카운트, UnitPinCard ID 텍스트, 드론 SVG body, 오류 메시지 텍스트
  SIDE_RED_LIGHTER: '#fca5a5',  // Delete/Stop 버튼 텍스트, 에러 패널 텍스트
  SIDE_RED_VIVID:   '#f85149',  // ROLE_MAIN(주타격 방향) · OBJ_PRIMARY · BRANCH_ARTY와 동일값으로 공유
  SIDE_RED_VIVID2:  '#ff7b72',  // OBJ_RED와 동일값으로 공유

  // Neutral / ghost
  GHOST:            '#6e7681',  // ghost·미식별 유닛 마커, BRANCH_UNK와 동일값
  NEUTRAL:          '#8b949e',  // 중립 유닛 마커, ROLE_RESERVE·REGION_NEUTRAL 보조

  // AOA map layers
  AOA_MAIN:         '#A855F7',  // 주 접근로 라인 (line-width 4, opacity 0.95) — 빨강은 적 부대 색과 겹쳐 보라(접근로 범례 계열)로(방위원 지적 2026-10-07)
  AOA_SUPPORT:      '#FB923C',  // 보조 접근로 라인 (dashed, opacity 0.9)
  AOA_VARIANT:      '#E11D8F',  // 관통 열거 변형 라인 — 진한 마젠타(연보라는 지형 음영·구역 면 위에서 묻혀 09-25 교체)
  AOA_CASING:       '#0B1220',  // 접근로 라인 아래 어두운 테두리(구역 면·지형 음영 위 대비)
  AOA_WHEELED:      '#FF6100',  // 지형 접근로 화살표 — 차륜(주황). 주=실선/조=점선
  AOA_PEDESTRIAN:   '#F7F008',  // 지형 접근로 화살표 — 보병(노랑). 주=실선/조=점선.
                                // 어두운 지형 배경에서 안 보이던 연보라를 교체
                                // (운용자 지정 2026-07-29).
  AOA_BOTTLENECK:   '#F97316',  // 병목지점 원 (circle-radius 6)
  AOA_OPS:          '#22C55E',  // 관측 유리 고지 원 (circle-radius 7)

  // Roads (비전술 참조 레이어) — 갈색 계열. 군용 지형도의 도로 관례색이라 전술색
  // (빨강·주황=축선/접근로)·아군 파랑·OPLAN 지명 파랑 어느 것과도 안 겹친다
  // (운용자 지정 2026-09-02: 파랑 → 갈색). 등고선도 갈색·지형 바탕도 황갈이라 연한 갈색은
  // 셋이 한 덩어리로 묻혔다(수동말판 운용자 보고 2026-09-09) → 선은 진하게, 흰 테두리(casing)로 분리.
  ROAD_LINE:        '#5c3a1e',  // 명명도로 선 (진한 갈색 — 등고선 #8a5a2b 계열보다 어둡게)
  ROAD_TEXT:        '#6b4423',  // 도로명 라벨 글자
  ROAD_DETAIL:      '#8a5a2b',  // 상세도로(무명 잔길) 선 — 명명도로보다 연하게(종전 명명도로 색)
  ROAD_CASING:      '#ffffff',  // 도로 테두리 — 지형·등고선과 분리하는 흰 띠
  // 도로 통행 등급(폭 기준, 관리자 도로 화면 표시 전용) — 주황은 전술 주황(축선)과 헷갈리지 않게 갈색 기운
  ROAD_GRADE_TRACKED: '#2e9e4f',  // 궤도까지 전부 (폭 ≥ 3.6 m)
  ROAD_GRADE_WHEELED: '#8fcf3f',  // 2½톤까지(폭 ≥ 2.48 m)
  ROAD_GRADE_LIGHT:   '#e3c318',  // 1¼톤까지 (= DS_YELLOW)
  ROAD_GRADE_FOOT:    '#d9822b',  // 보병만

  // Axis / echelon lines
  AXIS_SOUTH:       '#22c55e',  // 남부 축선 라인 (AX_남측)
  AXIS_NORTH_TK:    '#ef4444',  // 북부 전차 축선 라인 (AX_북측)
  ECHELON_LINE:     '#FACC15',  // 제대 구분선 (dashed, opacity 0.9), 제대 꼭짓점 원
  ECHELON_TICK:     '#FDE047',  // 제대 tick 선 (opacity 1.0)

  // 주공/조공/예비 섹터 색 (attackSectorLayers·keyTerrainLayers 공용 정본)
  SECTOR_MAIN:      '#f59e0b',  // 주공 섹터 fill·라인 (amber)
  SECTOR_SUP:       '#22d3ee',  // 조공 섹터 fill (cyan)
  SECTOR_SUP_LINE:  '#06b6d4',  // 조공 섹터 라인 (약간 짙은 cyan)
  SECTOR_RESERVE:      '#34d399',  // 예비(전단 후방) 섹터 fill (emerald) — amber/cyan 과 구분
  SECTOR_RESERVE_LINE: '#10b981',  // 예비 섹터 라인 (약간 짙은 emerald)

  // OCOKA entity kinds
  OCOKA_KT:         '#fde68a',  // 주요 지형지물(key terrain) 원·라벨
  OCOKA_KT_LINE:    '#facc15',  // 주요 지형지물 굵은 외곽선(IPB) — 구역 면·지형 음영 위에서 또렷하게
  OCOKA_OPS:        '#86efac',  // 관측 유리 지형(observation) 원·라벨
  OCOKA_BN:         '#fca5a5',  // 병목지점(bottleneck) 원·라벨
  OCOKA_FCP:        '#fb923c',  // 화력통제점(fire control point) 원·라벨
  OCOKA_DEFAULT:    '#94a3b8',  // 기타 OCOKA 엔티티

  // Threat levels
  THREAT_CRITICAL:  '#991b1b',  // 위협 확률 ≥ 0.55 (HVT 마커 fill)
  THREAT_HIGH:      '#c2410c',  // 위협 확률 ≥ 0.35
  THREAT_MEDIUM:    '#78716c',  // 위협 확률 ≥ 0.18
  THREAT_LOW:       '#1e293b',  // 위협 확률 < 0.18

  // COA intent
  INTENT_MAIN:      '#f87171',  // CoaDrawer 주타격 방향 레이블·행
  INTENT_SUPPORT:   '#fbbf24',  // CoaDrawer 양공 레이블·행, TimelineBar 일시정지 텍스트
  INTENT_FOLLOWON:  '#fb923c',  // CoaDrawer 후속파 레이블·행, TAI 텍스트

  // Intel categories
  INTEL_KT:         '#fde68a',  // CoaDrawer 주요 지형 항목 불릿
  INTEL_VULN:       '#86efac',  // CoaDrawer 취약점 항목 불릿, OcokaDrawer 양수 변화율
  INTEL_THREAT:     '#fca5a5',  // CoaDrawer 위협·HVT·적 대안·적 능력 항목 불릿
  INTEL_PIR:        '#67e8f9',  // CoaDrawer 우선정보요구(PIR) 항목 불릿

  // Unit identification state
  ID_SUSPECTED:     '#fbbf24',  // 의심 식별 상태 배지
  ID_CONFIRMED:     '#3fb950',  // 확인 식별 상태 배지

  // Unit status
  STATUS_ENGAGED:   '#ff6b6b',  // 교전 중 유닛 상태 표시
  STATUS_FIRING:    '#00ff64',  // 사격 중 유닛 상태 표시

  // Connection status
  CONN_LIVE:        '#22c55e',  // WebSocket 연결 완료 dot, 타일 로컬 가용 텍스트
  CONN_CONNECTING:  '#eab308',  // WebSocket 연결 중 dot
  CONN_NEUTRAL:     '#6b7280',  // WebSocket 연결 없음 dot

  // Branch (부대 유형)
  BRANCH_TK:        '#e3a008',  // 전차(기갑) 병과 배지
  BRANCH_INF:       '#3fb950',  // 보병 병과 배지
  BRANCH_ARTY:      '#f85149',  // 포병 병과 배지
  BRANCH_RCN:       '#a371f7',  // 정찰 병과 배지
  BRANCH_ENG:       '#79c0ff',  // 공병 병과 배지
  BRANCH_AA:        '#56d364',  // 방공 병과 배지
  BRANCH_SUST:      '#8b949e',  // 지원 병과 배지
  BRANCH_UNK:       '#6e7681',  // 미상 병과 배지

  // Role
  ROLE_MAIN:        '#f85149',  // 주타격 방향 역할 배지
  ROLE_SUPPORT:     '#fbbf24',  // 지원 역할 배지
  ROLE_RESERVE:     '#8b949e',  // 예비 역할 배지

  // Objective / cluster
  OBJ_PRIMARY:      '#f85149',  // 1순위 목표 마커·바 fill
  OBJ_SECONDARY:    '#4DA8FF',  // 2순위 목표 마커·바 fill
  OBJ_BLUE:         '#79c0ff',  // 블루 목표 마커
  OBJ_RED:          '#ff7b72',  // 레드 목표 마커

  // ── 디자인 시스템 (styles/tokens.css 미러) ────────────────────────
  // 상태 전달 전용. 장식으로 쓰지 않는다. 배경은 *_WASH(불투명), 테두리는
  // *_BORDER, 글자·아이콘은 원색을 쓴다.
  DS_GREEN:         '#4fae6a',  // --green         확정됨
  DS_GREEN_BORDER:  '#397348',  // --green-border  배지 테두리
  DS_GREEN_WASH:    '#1f302c',  // --green-wash    저장됨·확정·검증 통과 배경
  DS_YELLOW:        '#e3c318',  // --yellow        변경 반영 필요·미저장·관심지역 AOI
  DS_YELLOW_BORDER: '#8a6620',  // --yellow-border 노란 계열 테두리 전반
  DS_YELLOW_WASH:   '#363320',  // --yellow-wash   추정값·재확인 필요·변경 경고 배경
  DS_RED:           '#ef4444',  // --red           삭제·로그아웃·적 요소
  DS_RED_BORDER:    '#c0392b',  // --red-border    삭제 버튼 테두리
  DS_RED_WASH:      '#352026',  // --red-wash      삭제·닫기 호버 배경
  DS_BLUE:          '#3aa8ff',  // --blue          작전지역 AO·추가 버튼 글자
  DS_BLUE_BORDER:   '#2b6da8',  // --blue-border   추가 버튼·작전지역 테두리
  DS_BLUE_WASH:     '#263a4d',  // --blue-wash     1순위·선택된 태그·순번 배경
  DS_ACCENT_WASH:   '#192b42',  // --accent-wash   작전지역·협조 과업 배경

  // UI accent (mint) — chrome 전용(활성/선택/포커스·버튼·토글·진행바·글로우). 소속색 아님.
  ACCENT:           '#248aff',  // 주 강조 (활성/선택/포커스 테두리·버튼·토글)
  ACCENT_BRIGHT:    '#248aff',  // 활성 텍스트/라벨 (목업과 동일 톤)
  ACCENT_DEEP:      '#192b42',  // 진행 바 gradient 시작 / pressed
  ACCENT_BORDER:    '#1a5bad',  // --accent-border  상태 태그 테두리(계획 진행중 등)
  // 도구줄 버튼 두 갈래(목업 .op-btn) — ghost 는 채운 회색, soft 는 반투명 강조.
  BTN_GHOST_BG:     '#2b2e34',  // --btn-fill      외곽선 버튼 바닥
  BTN_GHOST_BG_HOV: '#3d414a',  // --btn-fill-hover 외곽선 버튼 호버 바닥
  BTN_GHOST_BORDER: '#5b616a',  // --btn-line      외곽선 버튼 테두리
  BTN_GHOST_TEXT:   '#c9ccd2',  // --btn-text      외곽선 버튼 글자
  BORDER_HOVER:     '#565a62',  // --hover-border  외곽선 버튼 호버 테두리
  ACCENT_TAG_TEXT:  '#8cc2ff',  // --accent-text   의미색 바닥 위 상태 태그 글자(목업 .pc-st.plan)
  // Section accent
  ACCENT_COA:       '#248aff',  // COA 섹션 강조 (OcokaDrawer 진행 바)
  ACCENT_ACTIVE:    '#3aa8ff',  // 현재 위치 강조 (AoaInspector corridor#3, OcokaDrawer 진행 바)

  // Region layers
  REGION_BLUE_LINE:   '#2563EB',  // 블루 점령 지역 경계선
  REGION_RED_LINE:    '#EF4444',  // 레드 점령 지역 경계선
  REGION_NEUTRAL_LINE:'#94A3B8',  // 중립 지역 경계선
  REGION_DEFAULT_LINE:'#607080',  // 기본 지역 경계선 (속성값 없을 때 fallback)
  REGION_LABEL:       '#E6EDF7',  // 지역 라벨 텍스트
  REGION_ARROW:       '#F59E0B',  // 주타격 방향 진격 화살표 (echelon 진격축 샤프트 + 화살촉)

  // Place / PL line
  PLACE_LINE:       '#fbbf24',  // 위상선(PL) 맵 라인

  // UI background
  BG_ROOT:          '#0b0f17',  // 최상위 앱 배경, 제대 원 stroke
  BG_PAGE:          '#181b20',  // 페이지 배경
  BG_HUB:           '#1e2229',  // 홈·허브 진입 카드 배경
  BG_INPUT:         'rgba(255,255,255,.05)',  // 입력 바닥(반투명 흰색)  → 디자인 시스템 .ctrl
  BG_DARK:          '#171a21',  // 어두운 섹션 배경
  BG_CARD:          '#23272e',  // 카드 배경
  BG_PANEL:         '#0b0f17',  // 사이드 패널 배경
  BG_SELECTION:     '#192b42',  // 선택 행 배경, 속도 버튼 비활성 배경

  // UI border
  BORDER_STRONG:    '#2e3036',  // 강조 테두리
  BORDER_DEFAULT:   '#3d3f45',  // 기본 테두리
  BORDER_MUTED:     '#3d3f45',  // 흐린 테두리

  // UI text
  TEXT_PRIMARY:     '#f1f5f9',  // 주요 텍스트 (값, 제목)
  TEXT_BODY:        '#d2d2d6',  // 본문 텍스트
  TEXT_SECONDARY:   '#d2d2d6',  // 보조 텍스트 (목업 --text-slate)
  TEXT_MUTED:       '#9a9aa0',  // 흐린 텍스트 (목업 --text-mute)
  TEXT_LABEL:       '#6a6a71',  // 레이블 텍스트 (필드명, 목업 --text-label)
  TEXT_FAINT:       '#54545b',  // 최소 강조 텍스트 (목업 --text-faint)

  // Progress bar
  BAR_BG:           '#23272e',  // 진행 바 배경

  // Pure white (stroke fallback, overlay text)
  WHITE:            '#ffffff',

  // Status / active state
  STATUS_PLAYING:   '#4fae6a',  // 재생 중·성공 상태 텍스트, 진행 바 fill (green-400)
  STATUS_DONE:      '#4fae6a',  // 계획 단계 사이드바 '완료' 상태 텍스트 (목업 .sp-node.done)
  STATUS_UNSAVED:   '#e3c318',  // '변경사항 미저장' 상태 텍스트 (앰버)
  STATUS_SIGNED:    '#4fae6a',  // '확정됨' 상태 텍스트 (그린)

  // Dashboard action button variants
  BTN_SUCCESS_BG:   '#1f302c',  // Start/Run 버튼 배경 (green-900)
  BTN_DANGER_BG:    '#352026',  // Delete/Stop 버튼 배경 (red-900)
  BTN_INFO_BG:      '#192b42',  // Activate 버튼 배경 (blue-800)
  BTN_INFO_TEXT:    '#248aff',  // Activate 버튼 텍스트 (blue-300)
  BTN_WARN_BG:      '#363320',  // Paused 버튼 배경 (amber-800)
  BTN_TEAL_BG:      '#192b42',  // Preview 버튼 배경 (teal-900)
  BTN_TEAL_TEXT:    '#3aa8ff',  // Preview 버튼 텍스트 (teal-300)
  BTN_VIOLET_BG:    '#192b42',  // Connect 버튼 배경 (violet-800)
  BTN_VIOLET_TEXT:  '#248aff',  // Connect 버튼 텍스트 (violet-300)
  BTN_SAVE:         '#4fae6a',  // Save 버튼 (emerald-600)
  BTN_INSERT:       '#248aff',  // Insert 버튼 (indigo-500)
  BTN_PROGRESS:     '#4fae6a',  // 진행 바 fill (green-600)

  // Error / warning panels
  ERR_BG:           '#352026',  // 에러 패널 배경
  ERR_BORDER:       '#c0392b',  // 에러 패널 테두리 (BTN_DANGER_BG와 동일)
  WARN_BG:          '#363320',  // 경고 패널 배경
  WARN_BORDER:      '#8a6620',  // 경고 패널 테두리

  // Selection / panel highlight backgrounds
  SELECTION_BLUE:   '#192b42',  // UnitList·Landing 선택 항목 배경
  SELECTION_DEEP:   '#192b42',  // OcokaMiniBar 선택 탭 배경
  PANEL_BLUE:       '#192b42',  // 중간 순위 행 배경
  PANEL_BLUE_STRONG:'#263a4d',  // 최상위 순위 행 배경

  // UI chip / github-dark bg
  BG_CHIP:          '#1a1d22',  // 칩·배지 배경

  // Map badge (MapSettingsModal local/remote indicator)
  BADGE_LOCAL_BG:   '#1f302c',  // 로컬 타일 배지 배경
  BADGE_LOCAL_TEXT: '#4fae6a',  // 로컬 타일 배지 텍스트
  BADGE_REMOTE_BG:  '#192b42',  // 원격 타일 배지 배경
  BADGE_REMOTE_TEXT:'#248aff',  // 원격 타일 배지 텍스트

  // Input / form text
  TEXT_INPUT:       '#f1f5f9',  // 입력 필드·비활성 버튼 텍스트

  // Terrain / map labels
  CONTOUR_LABEL:    '#6b3a10',  // 등고선 텍스트 (갈색)

  // Land-cover palette (AxisPathsInspector LC_COLOR)
  LC_URBAN:         '#f59e0b',  // 도시 지역
  LC_FOREST:        '#16a34a',  // 산림
  LC_GRASS:         '#84cc16',  // 초지
  LC_WETLAND:       '#06b6d4',  // 습지
  LC_BARE:          '#a3a3a3',  // 나지(裸地)

  // Bottleneck candidate groups
  BN_ROAD:          '#dc2626',  // 도로 병목 후보
  BN_OTHER:         '#ea580c',  // 기타 병목 후보

  // Inspector waypoint markers
  WAYPOINT_ORIGIN:  '#10b981',  // 출발지 마커
  WAYPOINT_DEST:    '#8b5cf6',  // 목적지 마커

  // AxisPathsInspector display axis colors (intentionally ≠ main AXIS_* tokens)
  INSP_AXIS_SOUTH:  '#f43f5e',  // 인스펙터 남부 축선 (맵 레이어 토큰과 의도적으로 분리)
  INSP_AXIS_CENTRAL:'#22d3ee',  // 인스펙터 중앙 축선 (맵 레이어 토큰과 의도적으로 분리)

  // Pulse ring (selected unit marker)
  PULSE_BLUE:       '#00E5FF',  // 선택 부대 펄스 링 (청군)
  PULSE_RED:        '#FF5C5C',  // 선택 부대 펄스 링 (홍군)
  // 상황판 드래그 중 부대(FP-052) — 굵은 테두리·옅은 꼬리. 펄스 링(선택)과 다른 색이어야 한다.
  DRAG_HIGHLIGHT:   '#ff8c1a',  // --etc-orange

  // OCOKA drawer highlight pin
  OCOKA_PIN:        '#00E5FF',  // OcokaDrawer 선택 핀 원 (circle-opacity 0.08, stroke)

  // Military symbol stroke (editor)
  SYMBOL_RED_STROKE:'#dc2626',  // 에디터 레드 군사 심볼 stroke

  // SituationBoard info text
  TEXT_CONTRAST:    '#d2d2d6',  // SituationBoard 정보 텍스트

  // Deception warning border
  DECEPTION_BORDER: '#3d3f45',  // 기만 경고 패널 테두리

  // Contact / battle line (MergedPlayerV2 canvas)
  CONTACT_LINE:     '#caa519',  // 전투선(접촉 arc) stroke
  CONTACT_LABEL:    '#eac83c',  // 전투선 적 부대코드 라벨
  DETACH_LINE:      '#a855f7',  // 떼어 낸 무리→원래 부대 귀속선(FP-050) — 교전 빨강·접촉 앰버·피아색과 겹치지 않는 보라

  // Cool light-slate panel text (jugang 패널, 알파만 다르게 재사용)
  TEXT_COOL:        '#f2f2f4',

  // 지도 위 교량·지뢰 등 통제수단 부호의 기본 잉크색. UI 테마와 무관하게 유지한다.
  OVERLAY_INK:      '#0f172a',

  // Plan layer palette (lib/overlay/layers.ts) — 편집기 레이어 색. 지도 위 도형 색이라 리터럴.
  LAYER_BLUE:       '#3aa8ff',  // 기본 레이어
  LAYER_RED:        '#ef4444',  // 추가 레이어 1번째부터 이 순서로 돈다
  LAYER_YELLOW:     '#e3c318',
  LAYER_GREEN:      '#4fae6a',
  LAYER_PURPLE:     '#a855f7',
  LAYER_PINK:       '#ec4899',
} as const

export type ColorToken = keyof typeof CLR

// ── SIZES ────────────────────────────────────────────────────────────────────
export const SZ = {
  // Circle radius (px)
  CIRCLE_XS:  3.5,
  CIRCLE_SM:  5,
  CIRCLE_MD:  6,
  CIRCLE_LG:  7,

  // Line width (px)
  LINE_HAIRLINE: 0.5,
  LINE_THIN:     1,
  LINE_SM:       1.5,
  LINE_MD:       2,
  LINE_LG:       2.5,
  LINE_XL:       3,
  LINE_XXL:      4,

  // Opacity
  OPACITY_FILL_WEAK:   0.05,
  OPACITY_FILL:        0.08,
  OPACITY_FAINT:       0.22,
  OPACITY_OVERLAY:     0.55,
  OPACITY_VISIBLE:     0.85,
  OPACITY_STRONG:      0.9,
  OPACITY_EMPHASIS:    0.95,

  // Circle segments (polygon approximation smoothness)
  SEG_STANDARD:  48,
  SEG_SMOOTH:    24,
  SEG_FINE:      64,

  // Font size (px)
  FONT_XS:  10,
  FONT_SM:  11,
  FONT_MD:  12,
  FONT_LG:  13,
  FONT_XL:  14,

  // Stroke width (circle outline)
  STROKE_DEFAULT: 2,
} as const

export type SizeToken = keyof typeof SZ

// ── OVERLAY RGBA ─────────────────────────────────────────────────────────────
// Used by cell-based viewshed/EZ overlays (Uint8ClampedArray pixel fill).
export const OVERLAY_RGBA = {
  // 아군 가시권 — 시안은 NO-GO 초록(배치가능)과 섞여 안 보여 아군 파랑(#3b82f6)으로. 빨강·초록 둘 다와 대비.
  VIEWSHED:    [59, 130, 246, 102] as [number, number, number, number],
  TEAM_BLUE:   [59, 130, 246, 102] as [number, number, number, number],
  TEAM_RED:    [255,  60, 144, 102] as [number, number, number, number],  // alpha 102/255 ≈ 0.40
  EZ_DIRECT:   [125,  60, 255,  77] as [number, number, number, number],
  EZ_INDIRECT: [125,  60, 255,  77] as [number, number, number, number],
  DEAD_SPACE:  [185,  28,  28, 100] as [number, number, number, number],  // 관측 사각(아군 미관측) — 짙은 빨강, 적 가시권 핑크와 구분
} as const

// EZ(교전지대) 오버레이 알파. 직사화기는 래스터 cell overlay(EZ_DIRECT 튜플
// 알파 77/255 ≈ 0.30 그대로), 간접화기는 canvas 벡터 fill+stroke(선택 부대 상세,
// 단일 → 잘 보이게 진하게) 로 그린다.
export const EZ_ALPHA = {
  DIRECT_RASTER:           OVERLAY_RGBA.EZ_DIRECT[3] / 255,  // ≈ 0.30
  INDIRECT_DETAIL_FILL:    0.15,
  INDIRECT_DETAIL_STROKE:  0.75,
} as const

// [r,g,b,a(0-255)] → "rgba(r,g,b,a01)". Pass alpha (0-1) to override the
// tuple's alpha — used by canvas fill/stroke which need a CSS string, not the
// pixel-buffer tuple that paintCellOverlay consumes.
export function rgbaCss(c: readonly [number, number, number, number], alpha?: number): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha ?? c[3] / 255})`
}

// hex("#rrggbb") + alpha(0-1) → "rgba(r,g,b,a)". CLR 토큰을 알파 포함 canvas/CSS
// 문자열로 쓸 때 사용 (CLR은 전부 6자리 hex).
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}
