// aetem 지형 분석 레이어 — 「크게」 편집기 (전체 화면) 의 지도 위 단추 「지형 분석」 (작은 칸 · 문제지 지도에는 없다: GeoEditor.analysis).
//   관측 영역  관측 유리 고지 · 주요 지형 (OCOKA)            POST /api/aetem/observation { bbox }
//   가시권     관측 지점에서 보이는 곳 · 사각               POST /api/aetem/viewshed    { bbox, observers }
//              관측 지점 = 고른 도형 → 그린 관측소 (OP) · 아군 부대 → 없으면 화면 가운데
//   접근로     기동 회랑 · 주 / 조 접근로 · 병목             POST /api/aetem/avenues     { bbox }
// 범위는 켤 때의 화면 (지도를 옮긴 뒤 「이 화면 다시 분석」). 서버가 aetem 응답을 경위도 GeoJSON 으로 바꿔 준다 (server/src/map/aetem.js).
// 색은 aetem IPB 범례 (lib/theme CLR · OVERLAY_RGBA) 그대로 — 보는 것만, 도면에 저장하지 않는다.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type maplibregl from 'maplibre-gl'
import { api, apiJson } from './api/client'
import { CLR, OVERLAY_RGBA, rgbaCss } from './lib/theme'

type Kind = 'observation' | 'viewshed' | 'avenues'
type FC = { type: 'FeatureCollection'; features: GeoJSON.Feature[] }
type LngLat = [number, number]
const KINDS: { kind: Kind; label: string; note: string }[] = [
  { kind: 'observation', label: '관측 영역', note: '관측 유리 고지 · 주요 지형' },
  { kind: 'viewshed', label: '가시권', note: '관측 지점에서 보이는 곳 · 사각' },
  { kind: 'avenues', label: '접근로', note: '기동 회랑 · 주 / 조 접근로 · 병목' },
]
const SRC = (k: Kind) => `aetem-${k}`
const EMPTY: FC = { type: 'FeatureCollection', features: [] }
const FONT = ['Noto Sans Regular']

// 속성 이름은 aetem 쪽 표기 몇 가지를 받는다 (visible · dead · rank · mobility · name)
const isDead: maplibregl.ExpressionSpecification = ['any', ['==', ['get', 'visible'], false], ['==', ['get', 'dead'], true],
  ['in', ['coalesce', ['get', '_group'], ''], ['literal', ['dead', 'dead_space', 'deadspace', 'hidden']]], ['in', ['coalesce', ['get', 'kind'], ''], ['literal', ['dead', 'dead_space']]]]
const isSupport: maplibregl.ExpressionSpecification = ['any', ['in', ['coalesce', ['get', 'rank'], ['get', 'role'], ''], ['literal', ['support', 'secondary', '조', '보조']]], ['==', ['get', 'main'], false]]
const poly: maplibregl.FilterSpecification = ['==', ['geometry-type'], 'Polygon']
const line: maplibregl.FilterSpecification = ['==', ['geometry-type'], 'LineString']
const point: maplibregl.FilterSpecification = ['==', ['geometry-type'], 'Point']
const nameOf: maplibregl.ExpressionSpecification = ['coalesce', ['get', 'name'], ['get', 'label'], ['get', 'title'], '']

function layersOf(k: Kind): maplibregl.LayerSpecification[] {
  const source = SRC(k), id = (x: string) => `${source}-${x}`
  const label = (_color: string): maplibregl.LayerSpecification => ({ id: id('label'), type: 'symbol', source, filter: point,
    layout: { 'text-field': nameOf, 'text-size': 12, 'text-font': FONT, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-allow-overlap': false },
    paint: { 'text-color': '#1A211D', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 } }) // 지도 바탕이 밝다 — 진한 글자 · 흰 테두리
  if (k === 'viewshed') return [
    { id: id('fill'), type: 'fill', source, filter: poly, paint: { 'fill-color': ['case', isDead, rgbaCss(OVERLAY_RGBA.DEAD_SPACE, 1), rgbaCss(OVERLAY_RGBA.VIEWSHED, 1)], 'fill-opacity': ['case', isDead, OVERLAY_RGBA.DEAD_SPACE[3] / 255, OVERLAY_RGBA.VIEWSHED[3] / 255] } },
    { id: id('edge'), type: 'line', source, filter: poly, paint: { 'line-color': ['case', isDead, CLR.SIDE_RED_LIGHT, CLR.SIDE_BLUE_LIGHT], 'line-width': 1, 'line-opacity': 0.7 } },
    { id: id('obs'), type: 'circle', source, filter: point, paint: { 'circle-radius': 6, 'circle-color': CLR.SIDE_BLUE_LIGHT, 'circle-stroke-color': '#0f172a', 'circle-stroke-width': 2 } },
    label(CLR.SIDE_BLUE_LIGHT),
  ]
  if (k === 'avenues') return [
    { id: id('fill'), type: 'fill', source, filter: poly, paint: { 'fill-color': CLR.AOA_MAIN, 'fill-opacity': 0.12 } },
    { id: id('casing'), type: 'line', source, filter: line, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': CLR.AOA_CASING, 'line-width': ['case', isSupport, 5, 7], 'line-opacity': 0.8 } },
    { id: id('line'), type: 'line', source, filter: line, layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['case', isSupport, CLR.AOA_SUPPORT, ['==', ['get', 'mobility'], 'pedestrian'], CLR.AOA_PEDESTRIAN, ['==', ['get', 'mobility'], 'wheeled'], CLR.AOA_WHEELED, CLR.AOA_MAIN], 'line-width': ['case', isSupport, 3, 4], 'line-opacity': 0.95 } },
    { id: id('pt'), type: 'circle', source, filter: point, paint: { 'circle-radius': 6, 'circle-color': CLR.AOA_BOTTLENECK, 'circle-stroke-color': '#0f172a', 'circle-stroke-width': 1.5 } },
    label(CLR.AOA_BOTTLENECK),
  ]
  return [
    { id: id('fill'), type: 'fill', source, filter: poly, paint: { 'fill-color': CLR.OCOKA_OPS, 'fill-opacity': 0.22 } },
    { id: id('edge'), type: 'line', source, filter: poly, paint: { 'line-color': CLR.OCOKA_KT_LINE, 'line-width': 1.5 } },
    { id: id('ln'), type: 'line', source, filter: line, paint: { 'line-color': CLR.OCOKA_KT_LINE, 'line-width': 2, 'line-dasharray': [2, 1] } },
    { id: id('pt'), type: 'circle', source, filter: point, paint: { 'circle-radius': 7, 'circle-color': CLR.AOA_OPS, 'circle-opacity': 0.85, 'circle-stroke-color': '#0f172a', 'circle-stroke-width': 1.5 } },
    label(CLR.OCOKA_OPS),
  ]
}

// 소스 · 레이어를 (없으면) 얹고 데이터 · 보이기를 맞춘다 — 스타일이 바뀌면 (위성 3D 등) 다시 부른다
function apply(map: maplibregl.Map, k: Kind, data: FC | null, on: boolean) {
  if (!map.isStyleLoaded() && !map.getSource(SRC(k))) return false
  try {
    const src = map.getSource(SRC(k)) as maplibregl.GeoJSONSource | undefined
    if (!src) map.addSource(SRC(k), { type: 'geojson', data: data ?? EMPTY })
    else if (data) src.setData(data)
    for (const l of layersOf(k)) {
      if (!map.getLayer(l.id)) map.addLayer(l)
      map.setLayoutProperty(l.id, 'visibility', on ? 'visible' : 'none')
    }
    return true
  } catch { return false }
}

type St = { on: boolean; busy: boolean; data: FC | null; err: string; n: number }
const ST0: St = { on: false, busy: false, data: null, err: '', n: 0 }

export function AetemAnalysis({ map, observers, top = 172, right = 32 }: { map: maplibregl.Map; observers: () => LngLat[]; top?: number; right?: number }) {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [open, setOpen] = useState(false)
  const [st, setSt] = useState<Record<Kind, St>>({ observation: ST0, viewshed: ST0, avenues: ST0 })
  const stRef = useRef(st); stRef.current = st
  const seq = useRef<Record<Kind, number>>({ observation: 0, viewshed: 0, avenues: 0 })
  const [obsNote, setObsNote] = useState('')

  useEffect(() => { let alive = true; api<{ enabled: boolean }>('/api/aetem/status').then((r) => alive && setEnabled(!!r?.enabled)).catch(() => alive && setEnabled(false)); return () => { alive = false } }, [])
  // 스타일이 다시 깔리면 (위성 3D · 숲 바탕) 켜 둔 분석을 다시 얹는다
  useEffect(() => {
    const re = () => { for (const { kind } of KINDS) { const s = stRef.current[kind]; if (s.data || s.on) apply(map, kind, s.data, s.on) } }
    map.on('styledata', re)
    return () => { map.off('styledata', re) }
  }, [map])
  useEffect(() => () => { for (const { kind } of KINDS) { try { for (const l of layersOf(kind)) if (map.getLayer(l.id)) map.removeLayer(l.id); if (map.getSource(SRC(kind))) map.removeSource(SRC(kind)) } catch { /* 지도가 먼저 걷혔다 */ } } }, [map])

  const put = (k: Kind, p: Partial<St>) => setSt((s) => ({ ...s, [k]: { ...s[k], ...p } }))
  const run = async (k: Kind) => {
    const b = map.getBounds()
    const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((x) => Math.round(x * 1e5) / 1e5)
    const body: Record<string, unknown> = { bbox }
    if (k === 'viewshed') {
      let pts = observers()
      if (!pts.length) { const c = map.getCenter(); pts = [[c.lng, c.lat]]; setObsNote('관측 지점: 화면 가운데 (관측소 · 아군 부대를 그리거나 골라 두면 그 자리)') }
      else setObsNote(`관측 지점 ${pts.length}곳 (고른 도형 · 관측소 · 아군 부대)`)
      body.observers = pts
    }
    const my = ++seq.current[k]
    put(k, { on: true, busy: true, err: '' })
    apply(map, k, null, true)
    try {
      const fc = await apiJson<FC>(`/api/aetem/${k}`, { method: 'POST', body })
      if (seq.current[k] !== my) return
      const data = { type: 'FeatureCollection' as const, features: Array.isArray(fc?.features) ? fc.features : [] }
      apply(map, k, data, true)
      put(k, { busy: false, data, n: data.features.length })
    } catch (e) {
      if (seq.current[k] !== my) return
      put(k, { busy: false, on: false, err: (e as Error).message || '분석 실패' })
      apply(map, k, null, false)
    }
  }
  const toggle = (k: Kind) => {
    const s = st[k]
    if (s.on) { seq.current[k]++; put(k, { on: false, busy: false }); apply(map, k, null, false); return }
    if (s.data) { put(k, { on: true, err: '' }); apply(map, k, s.data, true); return }
    run(k)
  }
  const nOn = KINDS.filter(({ kind }) => st[kind].on).length

  if (enabled === null) return null
  const btn: React.CSSProperties = { minHeight: 44, padding: '0 12px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', color: '#1A211D', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }
  return createPortal(
    <div style={{ position: 'absolute', top, right, zIndex: 22, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, maxWidth: 'calc(100% - 24px)' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} title="aetem 지형 분석 레이어 (관측 영역 · 가시권 · 접근로)"
        style={{ ...btn, fontWeight: 600, boxShadow: '0 2px 8px rgba(0,0,0,0.18)', background: nOn ? '#F1F5EC' : '#FFFFFF', borderColor: nOn ? '#4A6B2F' : '#C2C9BF' }}>
        지형 분석{nOn ? ` ${nOn}` : ''} {open ? '▴' : '▾'}
      </button>
      {open && (
        <div role="group" aria-label="aetem 지형 분석" style={{ width: 280, maxWidth: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, background: '#FFFFFF', border: '1px solid #D3D8D0', boxShadow: '0 6px 20px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {!enabled && <span style={{ fontSize: 13, color: '#8C1D17', lineHeight: 1.5, wordBreak: 'keep-all' }}>aetem 지형 분석 서버가 연결되지 않았습니다 — 서버 설정 MDMP_AETEM_SERVER</span>}
          {KINDS.map(({ kind, label, note }) => {
            const s = st[kind]
            return (
              <div key={kind} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <button type="button" role="switch" aria-checked={s.on} disabled={!enabled} onClick={() => toggle(kind)} title={note}
                  style={{ ...btn, display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between', width: '100%', textAlign: 'left', opacity: enabled ? 1 : 0.5, borderColor: s.on ? '#4A6B2F' : '#C2C9BF', background: s.on ? '#F1F5EC' : '#FFFFFF' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><b style={{ fontSize: 14 }}>{label}</b><span style={{ fontSize: 12, color: '#59625C', overflow: 'hidden', textOverflow: 'ellipsis' }}>{note}</span></span>
                  <span style={{ fontSize: 13, color: s.on ? '#2A3F1A' : '#59625C', flex: 'none' }}>{s.busy ? '분석 중…' : s.on ? `켬 · ${s.n}` : '끔'}</span>
                </button>
                {s.err && <span role="alert" style={{ fontSize: 12, color: '#8C1D17', lineHeight: 1.4, wordBreak: 'keep-all' }}>{s.err}</span>}
                {kind === 'viewshed' && s.on && obsNote && <span style={{ fontSize: 12, color: '#59625C', lineHeight: 1.4, wordBreak: 'keep-all' }}>{obsNote}</span>}
              </div>
            )
          })}
          {nOn > 0 && <button type="button" onClick={() => KINDS.forEach(({ kind }) => { if (stRef.current[kind].on) run(kind) })} style={{ ...btn, fontWeight: 600 }}>이 화면 다시 분석</button>}
        </div>
      )}
    </div>,
    map.getContainer(),
  )
}
