import type maplibregl from 'maplibre-gl'

// 숲·개활지 바탕(지형 분석 바탕지도) — 엔진 계산의 숲/비숲 래스터를 구운 전국 타일(/tiles/forest-korea, scripts/gen_forest_tiles.py)을
// 바탕 타일 위·음영기복 아래에 깔고, 켠 동안은 공통 등고선(갈색, z15 부터 20 m)과 음영기복을 숨기고 같은 DEM 프로토콜로
// 촘촘한 회색 등고선(z14 이상 20 m, 100 m 진하게)을 얹는다. 100 m 라벨(contour-labels)은 공통 그대로. 공통 스타일은 안 고친다.
// 자료 밖(타일 404·투명)은 그냥 기존 배경이 비친다.

const SRC = 'forest-base'
const CONTOUR_SRC = 'forest-base-contours'
import { serverBase, offlinePack } from '../../../data/offline.js'
const TILES = '/tiles/forest-korea/{z}/{x}/{y}.png'   // 상대 주소 — 공통 osm 배경(로컬 '/tiles/osm/...')과 같다

// 타일셋 반입 여부. z5/27/12 는 남한 전체(경도 123.75~135, 위도 32~41)를 덮는 타일 — 저장은 z6 부터라 서버가 자식 4장을
// 모아 합성하므로 남한 어디에든 자료가 있으면 200, 파일이 없으면 합성 없이 404(tiles.py _get_db). 없으면 false + 콘솔 warn 1줄.
let forestLocal = false // 태블릿에 복사한 지도 파일에 숲 바탕이 있다
export async function hasForestBaseTiles(): Promise<boolean> {
  const pack = await offlinePack()
  if (pack?.['forest-korea']) { forestLocal = true; return true }
  try {
    const r = await fetch('/tiles/forest-korea/5/27/12.png')
    if (!r.ok) throw new Error(`${r.status}`)
    return true
  } catch (e) {
    console.warn(`숲·개활지 바탕 없음 — /tiles/forest-korea (${e instanceof Error ? e.message : e})`)
    return false
  }
}

// 등록(멱등). 스타일 로드 전이면 addSource 가 던진다 — 호출 쪽이 재시도(roadLayers 와 같은 규약).
// false = 공통 'contours' 소스가 아직 타일 URL 을 안 받아(소스 로드 전) 회색 등고선을 못 얹음 — 호출 쪽이 다시 부른다.
export function ensureForestBaseLayers(map: maplibregl.Map): boolean {
  if (!map.getSource(SRC)) {
    // maxzoom 15 = 저장 최대. 그 위는 MapLibre 가 z15 타일을 직접 확대(nearest) — 서버 확대 합성은 경계가 번진다.
    map.addSource(SRC, { type: 'raster', tiles: [forestLocal ? location.origin + '/_offline' + TILES : serverBase() + TILES], tileSize: 256, minzoom: 6, maxzoom: 15 })
    map.addLayer({ id: SRC, type: 'raster', source: SRC, layout: { visibility: 'none' },
      paint: { 'raster-opacity': 1, 'raster-resampling': 'nearest' } },
      map.getLayer('hillshade') ? 'hillshade' : undefined)
  }
  if (!map.getSource(CONTOUR_SRC)) {
    // 공통 등고선 소스(buildBaseMapStyle 'contours')의 프로토콜 URL 을 thresholds 만 바꿔 재사용 — 같은 DemSource(워커·캐시).
    const base = (map.getSource('contours') as maplibregl.VectorTileSource | undefined)?.tiles?.[0]
    if (!base) return false
    const th = encodeURIComponent('8*500~10*200*1000~12*100*500~13*40*200~14*20*100')
    map.addSource(CONTOUR_SRC, { type: 'vector', tiles: [base.replace(/thresholds=[^&]*/, `thresholds=${th}`)], maxzoom: 16 })
    const major = ['==', ['get', 'level'], 1] as maplibregl.ExpressionSpecification
    map.addLayer({ id: CONTOUR_SRC, type: 'line', source: CONTOUR_SRC, 'source-layer': 'contours', layout: { visibility: 'none' },
      paint: { 'line-color': ['case', major, 'rgba(90,90,90,0.6)', 'rgba(90,90,90,0.35)'], 'line-width': ['case', major, 1.0, 0.5] } },
      map.getLayer('contour-lines') ? 'contour-lines' : undefined)
  }
  return true
}

// 숲 레이어·회색 등고선만 켜고 끈다 — 공통 hillshade·contour-lines 는 안 건드린다. 실행화면(MergedPlayerV2)은 공통 레이어를
// 자기 layerVis 효과 한 곳에서 정하므로 이것만 부른다. 등록 전이면 아무 일 없음.
export function setForestBaseLayerVisibility(map: maplibregl.Map, forest: boolean, contours: boolean): void {
  if (map.getLayer(SRC)) map.setLayoutProperty(SRC, 'visibility', forest ? 'visible' : 'none')
  if (map.getLayer(CONTOUR_SRC)) map.setLayoutProperty(CONTOUR_SRC, 'visibility', contours ? 'visible' : 'none')
}

// 편집기용. 켬 = 숲·회색 등고선 보임 + 공통 등고선·음영기복 숨김, 끔 = 그 반대(공통 기본 상태). 등록 전이면 공통 레이어도 안 건드린다.
export function setForestBaseVisibility(map: maplibregl.Map, on: boolean): void {
  setForestBaseLayerVisibility(map, on, on)
  if (map.getLayer(SRC) && map.getLayer('hillshade')) map.setLayoutProperty('hillshade', 'visibility', on ? 'none' : 'visible')   // 평면 도면처럼
  if (map.getLayer(CONTOUR_SRC) && map.getLayer('contour-lines')) map.setLayoutProperty('contour-lines', 'visibility', on ? 'none' : 'visible')
}
