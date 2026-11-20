// 지도 타일 상태 (점검 2026-11-20 Q-13): 타일 서버가 설정돼 있는데 실제로 못 불러오면 (502 · 404 · 접속 불가) 배경만 비고 안내가 없었다.
//   모든 지도 (미리보기 · 정적 그림 · 편집기) 의 타일 성공 · 실패를 여기 모아, 실패가 이어지고 성공이 하나도 없을 때만 「못 불러옴」.
//   폐쇄망에서는 일부 배율의 타일이 원래 없어 낱개 404 는 흔하다 — 그래서 성공이 한 번이라도 있으면 알리지 않는다.
import { useEffect, useState } from 'react'
import type maplibregl from 'maplibre-gl'

export const TILE_FAIL_NOTE = '지도 타일을 불러오지 못했습니다 · 타일 서버 연결을 확인하세요'
const FAIL_MIN = 4
let ok = 0, fail = 0
const subs = new Set<(bad: boolean) => void>()
const bad = () => ok === 0 && fail >= FAIL_MIN
const tell = () => { const b = bad(); for (const f of subs) f(b) }

// 바탕 타일 소스만 (geojson 도 안에서 타일로 나뉘어 같은 이벤트가 온다 — 그것은 빼고). maplibre 는 404 타일 오류는 보내지 않는다 (tile_manager)
const BASE = new Set(['raster', 'vector', 'raster-dem'])
type TileEv = { dataType?: string; tile?: unknown; source?: { type?: string } }
const isBase = (d: TileEv) => !!d.tile && BASE.has(String(d.source?.type))
/** 지도에 붙인다 — 바탕 타일의 성공 · 실패만 센다 */
export function watchTiles(map: maplibregl.Map) {
  map.on('error', (e) => { if (isBase(e as TileEv)) { const was = bad(); fail++; if (bad() !== was) tell() } })
  map.on('data', (e) => {
    const d = e as TileEv
    if (d.dataType === 'source' && isBase(d) && ok === 0) { const was = bad(); ok++; if (bad() !== was) tell() }
  })
}

export function useTileFail(): boolean {
  const [b, setB] = useState(bad)
  useEffect(() => { subs.add(setB); setB(bad()); return () => { subs.delete(setB) } }, [])
  return b
}
