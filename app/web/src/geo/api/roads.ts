// 도로 API(백엔드 app/routers/roads.py 와 1:1) — 지역 단위 도로 차단 등록부(FP-003). 도로명(FP-004)은 W3 에서 여기에 붙는다.
import { api, apiJson } from './client'

// 차단 적용 대상(FP-003 W7·103) = 이동주체 레지스트리의 차단 토큰. 선택지는 서버(GET /api/roads/closures/targets)가
// 레지스트리에서 준다 — 그룹 all·vehicle·wheeled(차륜 전체) + 개별 이동주체(보병·1¼톤·2½톤·궤도). 새 이동주체는 JSON 한 장.
export interface ClosureTarget { value: string; label: string; short: string; members: string[] }   // members = 이 토큰이 막는 이동주체(정식 이름) — 화면이 포함 관계로 트리를 그린다
export function getClosureTargets(): Promise<{ targets: ClosureTarget[]; profiles: string[] }> {
  return api('/api/roads/closures/targets')
}
// 목록·지도 라벨용 꼬리표 — 서버가 계산한 profiles_label(전체 적용이면 빈 문자열)을 "[…]" 로
export const closureProfileTag = (label: string | undefined): string => (label ? `[${label}]` : '')

export interface RoadClosure {
  id: number
  region: string
  label: string
  road_ref: string | null
  reason: string
  geometry: GeoJSON.Polygon
  profiles: string[]          // 차단 토큰
  profiles_label: string      // 꼬리표("궤도·2½톤"), 전체 적용이면 ""
  active: boolean
  created_by: string | null
  created_at: string
  released_at: string | null
}

export interface RoadClosurePreview {
  geometry: GeoJSON.Polygon
  label: string
  road_ref: string
  length_m: number
  half_width_m: number
  segments: string[]
  start?: [number, number]   // 도로에 붙은 실제 시작·끝 지점(두 점 모드) — 마커를 여기로 옮긴다
  end?: [number, number]
}

export interface RoadClosureFromRoadBody {
  region: string
  // 둘 중 하나: start+end = 도로 위 두 지점 사이 도로망 최단 경로(화면 기본), ufids = 맞닿은 세그먼트 목록(API 호환)
  ufids?: string[]
  half_width_m?: number
  start?: { lng: number; lat: number }
  end?: { lng: number; lat: number }
  label?: string                       // 비우면 자동 라벨("446번도로 신남-진부선 910 m 구간")
  reason?: string
  profiles?: string[]                  // 적용 대상 차단 토큰(기본 ["all"])
}

export function listRoadClosures(region: string, includeReleased = false): Promise<RoadClosure[]> {
  return api<RoadClosure[]>(`/api/roads/closures?region=${encodeURIComponent(region)}&include_released=${includeReleased}`)
}

export function previewRoadClosure(body: Omit<RoadClosureFromRoadBody, 'label' | 'reason'>): Promise<RoadClosurePreview> {
  return apiJson<RoadClosurePreview>('/api/roads/closures/preview', { method: 'POST', body })
}

export function createRoadClosureFromRoad(body: RoadClosureFromRoadBody): Promise<RoadClosure> {
  return apiJson<RoadClosure>('/api/roads/closures/from-road', { method: 'POST', body })
}

// 다각형 직접 등록(POST /api/roads/closures) — 관리 화면 가져오기(다른 환경에서 내보낸 차단)가 쓴다
export type RoadClosureCreateBody = Pick<RoadClosure, 'region' | 'label' | 'geometry' | 'road_ref' | 'reason' | 'profiles'>
export function createRoadClosure(body: RoadClosureCreateBody): Promise<RoadClosure> {
  return apiJson<RoadClosure>('/api/roads/closures', { method: 'POST', body })
}

export function releaseRoadClosure(id: number): Promise<RoadClosure> {
  return api<RoadClosure>(`/api/roads/closures/${id}/release`, { method: 'POST' })
}

// ── 도로명 등록부(FP-004) — /api/roads/names ──────────────────────────────────

export type RoadNameKind = 'official' | 'map' | 'auto' | 'manual'
export const ROAD_NAME_KIND_KO: Record<RoadNameKind, string> = { official: '도로명주소', map: '지도 표기', auto: '자동', manual: '수동' }

export interface RoadNameEntry { name: string; kind: RoadNameKind }
export type RoadNameMap = Record<string, RoadNameEntry>   // seg_id(NGII ufid) → 이름

export interface RoadNameSummary { name: string; kind: RoadNameKind; segments: number; length_m: number }

export function getRoadNames(region: string): Promise<{ region: string; names: RoadNameMap }> {
  return api(`/api/roads/names?region=${encodeURIComponent(region)}`)
}

export function listRoadNames(region: string): Promise<RoadNameSummary[]> {
  return api(`/api/roads/names/list?region=${encodeURIComponent(region)}`)
}

export function setRoadNameSegments(region: string, seg_ids: string[], name: string): Promise<{ updated: number }> {
  return apiJson('/api/roads/names/segments', { method: 'PUT', body: { region, seg_ids, name } })
}

export function renameRoadName(region: string, old: string, next: string): Promise<{ updated: number }> {
  return apiJson('/api/roads/names/rename', { method: 'POST', body: { region, old, new: next } })
}

export function deleteRoadName(region: string, name: string): Promise<{ deleted: number }> {
  return api(`/api/roads/names?region=${encodeURIComponent(region)}&name=${encodeURIComponent(name)}`, { method: 'DELETE' })
}

// 이름별로 이어 붙인 선(가지 포함) — 지도 라벨은 세그먼트가 아니라 이 긴 선을 따라 반복한다. 자동 사슬 이름은 제외.
export function getRoadNameLines(region: string): Promise<GeoJSON.FeatureCollection> {
  return api(`/api/roads/names/lines?region=${encodeURIComponent(region)}`)
}
