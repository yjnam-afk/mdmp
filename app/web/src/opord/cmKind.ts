// 통제수단 종류(kind) — 저장값과 표시 이름.
// 저장값('격멸지역'·'화력금지지역')은 서버 계약이라 그대로 둔다(app/routers/coa.py 의
// `kind != "격멸지역"`, fromControlMeasures 매핑). 화면에는 편집기 도구 이름과 같은 표시 이름을
// 쓴다(문구 감사 L008 후속, 운용자 승인 2026-09-28). 여기 없는 종류는 저장값 그대로 보인다.
const CM_KIND_LABEL: Record<string, string> = {
  격멸지역: '교전지역',
  화력금지지역: '사격금지구역',
}
const CM_KIND_STORED: Record<string, string> = Object.fromEntries(
  Object.entries(CM_KIND_LABEL).map(([stored, label]) => [label, stored]),
)

// 저장값 → 표시 이름.
export const cmKindLabel = (kind: string): string => CM_KIND_LABEL[kind] ?? kind

// 표시 이름(운용자가 직접 적었거나 문서에서 그렇게 읽힌 것) → 저장값. 서버로 나가기 전에 거친다.
export const cmKindStored = (kind: string): string => CM_KIND_STORED[kind] ?? kind
