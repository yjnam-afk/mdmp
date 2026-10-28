// 추출된 OPORD 통제수단(좌표 표) → 편집 가능한 OverlayShape[].
// FriendlyCoaStep 이 새 방책 오버레이 첫 방문 시 seedShapes 로 주입 → 사용자가 편집기에서
// 그대로 옮기고 저장한다. geometry 가 도형 종류(점/선)를 결정하고, kind 로 프리셋을 고른다.
import type { OverlayShape, PresetId, LonLat } from '@geo/lib/overlay/types'
import { PRESET_CREATE_DEFAULT } from '@geo/lib/overlay/presets'

export interface CMGeometry {
  type: string
  coordinates: number[] | number[][] | number[][][]   // Point | LineString | Polygon(ring[])
}
export interface ControlMeasureLike {
  name: string
  kind?: string | null
  geometry?: CMGeometry | null
  description?: string | null
  boundary_left?: string | null   // 전투지경선 좌측 부대(사용자 편집, 있으면 서술 파싱보다 우선)
  boundary_right?: string | null  // 전투지경선 우측 부대
  echelon?: string | null         // 전투지경선 제대(도면 파생분이 실어 온다 — 없으면 대대 16)
}

// kind → 단일점 프리셋 (모두 minPoints=maxPoints=1). 미매칭은 중립 점 프리셋(검문소 checkpoint)로 —
// 화력 프리셋(fire_mark 협조점)으로 폴백하면 발행 '화력계획' 레이어로 오분류된다(운용자 결정 2026-07-25).
const POINT_PRESET: Record<string, PresetId> = {
  기준점: 'trp',
  표정점: 'trp',
  저지진지: 'strongpoint',   // 저지진지는 점 기호로 통용(운용자 결정 2026-07-21 — 면 전환 보류)
  전투전초: 'combat_outpost',
  전단: 'feba_pt',
  표적: 'circular_target',   // 화력 부록 표적(비룡-1 …) — 원형표적 + 명칭 라벨(2026-09-02)
}
// kind → **면(面) 프리셋** (운용자 결정 2026-07-21: 편집기 표준 도형으로 그린다).
// OPLAN 좌표 표는 이 진지·지역에 중심 좌표 1개만 싣는다 — 표준 면 도형은 2~3점이
// 필요하므로 중심 주위에 교리 기본 크기의 초안 면을 생성한다(외곽은 운용자가 조정).
const AREA_PRESET: Record<string, PresetId> = {
  전투진지: 'bp',          // 개방 호(2~64점) — 첫·끝 간격이 후방 개방측
  격멸지역: 'ea',          // 화력격멸지역 폐합 폴리곤(3~64점)
  교전지역: 'ea',          // 표시 이름(cmKind) — 원문·입력이 그렇게 적은 경우
  장애물지대: 'obstacle_zone',  // 장애물지대 폐합 곡선(3~64점)
  지뢰지대: 'obstacle_zone',    // 장애물운용계획 표기 — 같은 장애물지대 도형(2026-09-02)
  화력금지지역: 'nfa',      // NFA 빗금 면 — 중심만 있으면 초안 박스
  사격금지구역: 'nfa',      // 표시 이름(cmKind)
  화력제한지역: 'nfa',      // RFA — 전용 프리셋이 없어 NFA 면으로 그리고 명칭(RFA …)으로 구분
}
// kind → 중심+가장자리 2점 프리셋(정다각형) — 감시지역(NAI 오각형)·표적지역(TAI 육각형).
// 중심만 있으면 반경 RADIAL_DEFAULT_M 초안, 꼭짓점 면이 오면 무게중심·최대거리로 환산.
const RADIAL_PRESET: Record<string, PresetId> = {
  감시지역: 'nai',
  표적지역: 'tai',
}
const RADIAL_DEFAULT_M = 500
// kind → 선 프리셋. 미매칭은 단계선(pl)로.
const LINE_PRESET: Record<string, PresetId> = {
  통제선: 'pl',
  전단: 'feba',
  사격협조선: 'pl',        // CFL — 단계선 도형에 명칭 라벨(2026-09-02)
}

// 중심점 위에 깔 초안 면의 기본 반경(m) — OPLAN 에 외곽 좌표가 없어 placeholder.
// 1:25,000 중대급 진지 근사(운용자가 꼭짓점을 실제 모양으로 끈다).
const AREA_DEFAULT_HALF_M = 250

// OPLAN 시드 면 도형의 제대 표기 강제 — 프리셋 기본(bp='16' 대대)과 달리 OPLAN 전투진지는
// 대대 방어 안의 **중대급 진지**(전투진지-1~6)다(운용자 지정 2026-07-22 "대대가 아닌 중대").
const AREA_ECHELON: Record<string, string> = { 전투진지: '15' }

function _offsetM(center: LonLat, dxM: number, dyM: number): LonLat {
  const dLng = dxM / (111320 * Math.cos((center[1] * Math.PI) / 180))
  const dLat = dyM / 110540
  return [center[0] + dLng, center[1] + dLat]
}

// 폐합 면(격멸지역·장애물지대): 중심 기준 정사각 4점(닫힘은 draw 가 처리).
function _boxAround(center: LonLat, halfM = AREA_DEFAULT_HALF_M): LonLat[] {
  return [
    _offsetM(center, -halfM, -halfM), _offsetM(center, halfM, -halfM),
    _offsetM(center, halfM, halfM), _offsetM(center, -halfM, halfM),
  ]
}

// 전투진지 개방 호(3점): 볼록(닫힌 면)이 서쪽=적 방향으로, 개방면은 동쪽=아군 후방으로.
// 적은 서→동 진출이므로 방자는 서를 마주본다(운용자 보고 2026-07-21). 꼭짓점은 북→남
// 순서(개방면 북단 → 서쪽 볼록 → 개방면 남단). 방향은 placeholder — 운용자가 접근로로 회전.
function _arcAround(center: LonLat, halfM = AREA_DEFAULT_HALF_M): LonLat[] {
  return [
    _offsetM(center, halfM * 0.5, halfM),  // 북단(동측 개방면)
    _offsetM(center, -halfM, 0),           // 서쪽 볼록(닫힌 면 = 적 방향)
    _offsetM(center, halfM * 0.5, -halfM),  // 남단(동측 개방면)
  ]
}

// 면 프리셋별 중심 → 초안 꼭짓점. bp 는 호, 그 외(ea·obstacle_zone·nfa)는 폐합 박스.
function _areaPoints(preset: PresetId, center: LonLat): LonLat[] {
  return preset === 'bp' ? _arcAround(center) : _boxAround(center)
}

// 중심+가장자리 2점 프리셋(nai·tai) 도형 — 프리셋 기본 스타일, 라벨은 OPLAN 명칭(NAI#1 …).
function _radialShape(id: string, preset: PresetId, center: LonLat, edge: LonLat, label: OverlayShape['label']): OverlayShape {
  const pts: LonLat[] = [center, edge]
  const def = PRESET_CREATE_DEFAULT[preset](pts)
  return { id, type: 'preset', preset_id: preset, points: pts, style: def.style ?? STYLE, label }
}

const STYLE = { stroke: '#0f172a', stroke_width: 2 }
// 선 색 규약(OPORD 도면) — 검정 선=전투지경선, 빨강 선=통제선. 오버레이도 같은 색으로 그린다.
const STROKE_BY_KIND: Record<string, string> = {
  통제선: '#dc2626',   // 빨강
  전투지경선: '#0f172a', // 검정(경계선 기호는 별도 boundary 렌더)
}
function strokeFor(kind: string): string {
  return STROKE_BY_KIND[kind] ?? STYLE.stroke
}

let _seq = 0
function makeId(): string {
  return `s_${Date.now()}_${(_seq++).toString(36)}`
}

// GeoJSON Point/LineString → OverlayShape('preset'). 지원 밖 geometry 는 건너뛴다(null).
function toShape(cm: ControlMeasureLike): OverlayShape | null {
  const g = cm.geometry
  if (!g) return null
  const kind = cm.kind ?? ''
  const stroke = strokeFor(kind)
  const label = { text: cm.name, color: stroke, font: '13px system-ui' }
  // id 는 명칭 기반(안정적) — 편집기가 도형↔통제수단 역매핑에 쓴다. 명칭 없으면 임의.
  const id = cm.name || makeId()
  // 면(진지·지역) 실제 외곽 — OPLAN '꼭짓점' 열에서 추출된 Polygon(운용자 요청 2026-07-21).
  // 꼭짓점을 그대로 프리셋에 넣는다: 격멸→ea·장애물→obstacle_zone(draw 가 스스로 닫아
  // 면), 전투진지→bp(열린 호로 그려 후방 개방). OPLAN 전투진지 꼭짓점은 이미 열린 호
  // (첫·끝 점 = 후방 개방측, 그 사이가 개방면)라 링을 닫지 않는다 — 닫으면 진지가
  // 막혀버린다(운용자 보고 2026-07-21).
  if (g.type === 'Polygon') {
    const ring = (((g.coordinates as number[][][])[0]) || []).map((c) => [c[0], c[1]] as LonLat)
    if (ring.length < 3) return null
    const isClosed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    const pts = isClosed ? ring.slice(0, -1) : ring   // GeoJSON 닫힘점 제거 — bp 는 열린 호, ea·obstacle 은 draw 가 닫음
    const radial = RADIAL_PRESET[kind]
    if (radial) {
      // 꼭짓점 면 → 중심(무게중심) + 가장 먼 꼭짓점을 가장자리로.
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length
      const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length
      const far = pts.reduce((best, p) => (Math.hypot(p[0] - cx, p[1] - cy) > Math.hypot(best[0] - cx, best[1] - cy) ? p : best), pts[0])
      return _radialShape(id, radial, [cx, cy], far, label)
    }
    // 미매칭 면 kind(집결지·면으로 온 저지진지 등)는 중립 면 프리셋(집결지 aa)로 — 'ea'(화력격멸지역)로
    // 폴백하면 발행 '화력계획' 레이어로 오분류된다(운용자 결정 2026-07-25).
    const preset = AREA_PRESET[kind] ?? 'aa'
    const def = PRESET_CREATE_DEFAULT[preset](pts)
    return {
      id, type: 'preset', preset_id: preset, points: pts,
      style: def.style ?? { stroke, stroke_width: STYLE.stroke_width },
      echelon: AREA_ECHELON[kind] ?? def.echelon, label,   // OPLAN 명칭 표시(식별)
    }
  }
  if (g.type === 'Point') {
    const c = g.coordinates as number[]
    const center: LonLat = [c[0], c[1]]
    // 면(전투진지·격멸지역·장애물지대) — 중심 위에 표준 면 도형을 초안 크기로 생성.
    // 프리셋 기본 스타일(채움·제대 글리프)을 적용하되 라벨은 OPLAN 명칭 유지(식별용).
    const radial = RADIAL_PRESET[kind]
    if (radial) return _radialShape(id, radial, center, _offsetM(center, RADIAL_DEFAULT_M, 0), label)
    const areaPreset = AREA_PRESET[kind]
    if (areaPreset) {
      const pts = _areaPoints(areaPreset, center)
      const def = PRESET_CREATE_DEFAULT[areaPreset](pts)
      return {
        id, type: 'preset', preset_id: areaPreset, points: pts,
        style: def.style ?? { stroke, stroke_width: STYLE.stroke_width },
        // 라벨은 항상 OPLAN 명칭 — 프리셋 기본이 무라벨(bp 등)이어도 버리면 익명 초안
        // 호만 남아 무엇의 진지인지 알 수 없다(운용자 보고 2026-08-12 "전투진지 이상함").
        echelon: AREA_ECHELON[kind] ?? def.echelon, label,
      }
    }
    return {
      id, type: 'preset', preset_id: POINT_PRESET[kind] ?? 'checkpoint',
      points: [center], style: { stroke, stroke_width: STYLE.stroke_width }, label,
    }
  }
  if (g.type === 'LineString') {
    const cs = (g.coordinates as number[][]).map((c) => [c[0], c[1]] as LonLat)
    if (cs.length < 2) return null
    // 전투지경선 → boundary 기호(대대 제대 글리프 II + 좌우 부대 라벨). 서술에서 부대번호 파싱.
    if (kind === '전투지경선') {
      const [pl, pr] = boundaryLabels(cm.description)
      // 사용자 편집(boundary_left/right)이 있으면 서술 파싱보다 우선.
      const l = cm.boundary_left ?? pl
      const r = cm.boundary_right ?? pr
      // label = 통제수단 명칭 보존(왕복 키) — 지경선 렌더는 제대 글리프·좌우 부대만 그리므로
      // 화면 표기는 안 바뀌고, 재파생(shapesToControlMeasures) 때 이름이 유지된다.
      // 제대는 통제수단이 실어 온 값(도면의 중대 지경선 15 등) — 없을 때만 대대 16(운용자 지적
      // 2026-09-03 "1/2 중대 전투지경선이 왜 대대 전투지경선으로").
      return { id, type: 'boundary', echelon: cm.echelon?.trim() || '16', leftLabel: l, rightLabel: r, points: cs,
               label: { text: cm.name }, style: { stroke, stroke_width: STYLE.stroke_width } }
    }
    // 선은 명칭('선2 (빨강·25 점)' 등 내부 표기)을 라벨로 붙이지 않는다 — 지도에서 노이즈.
    return {
      id, type: 'preset', preset_id: LINE_PRESET[kind] ?? 'pl',
      points: cs, style: { stroke, stroke_width: STYLE.stroke_width },
    }
  }
  return null
}

// 전투지경선 서술('제1대대와 제2대대 간의…')에서 좌우 부대번호. 못 찾으면 빈 문자열.
function boundaryLabels(desc?: string | null): [string, string] {
  const nums = (desc ?? '').match(/제?\s*(\d+)\s*대대/g)?.map((s) => s.replace(/\D/g, '')) ?? []
  return [nums[0] ?? '', nums[1] ?? '']
}

// 통제수단 대표점(면=꼭짓점 평균, 선=중점, 점=그대로) — AO 스코핑 판정용. 없으면 null.
export function cmCentroid(cm: ControlMeasureLike): LonLat | null {
  const g = cm.geometry
  if (!g) return null
  if (g.type === 'Point') { const c = g.coordinates as number[]; return [c[0], c[1]] }
  if (g.type === 'Polygon') {
    const ring = ((g.coordinates as number[][][])[0]) || []
    if (!ring.length) return null
    let x = 0, y = 0
    for (const p of ring) { x += p[0]; y += p[1] }
    return [x / ring.length, y / ring.length]
  }
  if (g.type === 'LineString') {
    const cs = g.coordinates as number[][]
    if (!cs.length) return null
    const m = cs[Math.floor(cs.length / 2)]
    return [m[0], m[1]]
  }
  return null
}

// ray-cast point-in-polygon (경위도 평면 근사) — AO(1대대 범위) 판정.
export function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false, j = ring.length - 1
  for (let i = 0; i < ring.length; i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]
    if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside
    j = i
  }
  return inside
}

export function controlMeasuresToShapes(cms: ControlMeasureLike[] | undefined | null): OverlayShape[] {
  if (!Array.isArray(cms)) return []
  return cms.flatMap((cm) => {
    const s = toShape(cm)
    if (!s) return []
    // 출처 표식 — 중립 폴백(checkpoint·aa)이 종류를 지워도, 선에 이름표를 안 붙여도
    // 원본이 도형에 남아 통제수단으로 되돌아온다(shapesToControlMeasures).
    const name = cm.name?.trim()
    const kind = cm.kind?.trim()
    return [name && kind ? { ...s, cm_src: { name, kind } } : s]
  })
}
