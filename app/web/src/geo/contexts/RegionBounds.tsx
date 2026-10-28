// 현재 작전(situation.region)의 지도 bounds 를 하위 지도 컴포넌트에 공급하는 컨텍스트.
// SituationLayout 이 /api/regions 프로파일에서 값을 계산해 Provider 로 감싼다. 지도 표면
// (작전지역·투명도편집기·IPB지형·적상황)은 AO_BOUNDS 상수 대신 useRegionBounds() 를 쓴다.
// Provider 밖(비-작전 경로)에선 기본값 = 평창 상수.
import { createContext, useContext, type ReactNode } from 'react'
import { AO_BOUNDS, COST_COVERAGE_BOUNDS } from '@geo/lib/maplibre/baseMapStyle'

export type Bounds = [[number, number], [number, number]]

export interface RegionBounds {
  region: string
  aoBounds: Bounds
  costBounds: Bounds
}

const DEFAULT: RegionBounds = {
  region: 'pyeongchang',
  aoBounds: AO_BOUNDS,
  costBounds: COST_COVERAGE_BOUNDS,
}

const Ctx = createContext<RegionBounds>(DEFAULT)

export function RegionBoundsProvider({ value, children }: { value: RegionBounds; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- context file exports Provider + hook by design
export const useRegionBounds = () => useContext(Ctx)
