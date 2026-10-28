// 작전지역(AO) 레지스트리 — 카메라 범위·접근로 분석 extent 의 단일 정본.
// baseMapStyle 의 AO_BOUNDS/COST_COVERAGE_BOUNDS 와 플레이어 지역 선택 버튼이 여기서 읽는다.
export type AreaId = 'pyeongchang' | 'inje'
  | 'gangneung' | 'samcheok' | 'taebaek' | 'yongdam' | 'sancheong' | 'boseong' | 'yeongcheon'

export interface AreaDef {
  id: AreaId
  label: string
  cameraBounds: [[number, number], [number, number]]        // fitBounds 대상 (WGS84 [[SW],[NE]])
  costBounds: [[number, number], [number, number]] | null   // 접근로 분석(cost) 데이터 extent — 인제는 데이터 대기(null)
  overlaySuffix: string                                     // 지명/시설/도로 오버레이 파일 접미사 (평창='' · 인제='_inje')
}

export const AREAS: Record<AreaId, AreaDef> = {
  pyeongchang: {
    id: 'pyeongchang',
    label: '평창',
    cameraBounds: [[128.24, 37.47], [128.61, 37.69]],
    costBounds: [[128.2312, 37.5150], [128.5864, 37.6665]],
    overlaySuffix: '',
  },
  inje: {
    id: 'inje',
    // 뷰어 카메라는 타일(SAT/OSM)이 실제 깔린 상남면 박스로 프레이밍한다. 분석 AO 는 이보다
    // 큰 KCTC 기동장 박스(128.04,37.85,128.40,38.15)지만 그 확장부는 타일이 없어 화면이 빈다.
    label: '인제',
    cameraBounds: [[128.04, 37.85], [128.27, 37.97]],   // 상남면 타일 커버 박스 (exercise 가시영역)
    costBounds: null,                                    // 분석 산출 조달 후 채움
    overlaySuffix: '_inje',                              // placenames_inje/facilities_inje/roads_inje.geojson
  },
  // BCS 7구역(2026-10-08) — 카메라 = 분석 bbox(4326). 격자 정본은 regions/<slug>/region.json 의 ao_bounds
  // (작전 화면 지도는 SituationLayout 이 /api/regions 에서 그 값을 쓴다). cost extent 는 따로 없어 카메라 범위로 맞춘다.
  gangneung:  { id: 'gangneung',  label: '강릉',   cameraBounds: [[128.71595, 37.63215], [129.03433, 37.82113]], costBounds: null, overlaySuffix: '_gangneung' },
  samcheok:   { id: 'samcheok',   label: '삼척',   cameraBounds: [[128.90944, 37.29851], [129.22614, 37.48788]], costBounds: null, overlaySuffix: '_samcheok' },
  taebaek:    { id: 'taebaek',    label: '태백',   cameraBounds: [[128.88713, 37.10023], [129.20306, 37.28956]], costBounds: null, overlaySuffix: '_taebaek' },
  yongdam:    { id: 'yongdam',    label: '용담호', cameraBounds: [[127.40551, 35.67762], [127.71818, 35.86408]], costBounds: null, overlaySuffix: '_yongdam' },
  sancheong:  { id: 'sancheong',  label: '산청',   cameraBounds: [[127.6764, 35.35581], [127.99861, 35.55174]],  costBounds: null, overlaySuffix: '_sancheong' },
  boseong:    { id: 'boseong',    label: '보성',   cameraBounds: [[126.98648, 34.71673], [127.30729, 34.91131]], costBounds: null, overlaySuffix: '_boseong' },
  yeongcheon: { id: 'yeongcheon', label: '영천',   cameraBounds: [[128.81124, 35.85621], [129.13353, 36.04542]], costBounds: null, overlaySuffix: '_yeongcheon' },
}

export const DEFAULT_AREA: AreaId = 'pyeongchang'
