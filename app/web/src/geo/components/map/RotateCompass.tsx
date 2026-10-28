import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type maplibregl from 'maplibre-gl'
import { CLR } from '@geo/lib/theme'
import { bearingFromPointer, loadBearing, normalizeBearing, saveBearing, snapBearing } from '@geo/lib/map/mapBearing'

// 지도 회전 조종기 — 링 드래그(15° 스냅, Shift=자유) · 클릭=정북·평면 복귀 · 숫자 입력(Enter).
// 각도는 map 'rotate' 를 여기서 직접 구독한다 — 부모가 bearing 상태를 들면 회전 중 매 프레임
// 페이지 전체가 리렌더된다(플레이어). 돌려 둔 각도는 작전별로 기억한다(lib/map/mapBearing).
// 모양은 플레이어 MapStage 의 CompassRose(56px 원형, 빨간 N 바늘)를 옮겨 온 것.

interface Props {
  map: maplibregl.Map | null
  situationId: string
  style?: CSSProperties
}

const SIZE = 56
const HALF = SIZE / 2
const CLICK_SLOP_PX = 3   // 이 거리 안에서 떼면 드래그가 아니라 클릭

export default function RotateCompass({ map, situationId, style }: Props) {
  const [bearing, setBearing] = useState(0)
  const [draft, setDraft] = useState<string | null>(null)   // 숫자 입력 중인 글자(null=표시 모드)
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const suppressClickRef = useRef(false)
  const restoredRef = useRef<{ map: maplibregl.Map; id: string } | null>(null)

  // 저장된 각도 복원 — map·situationId 가 갖춰졌을 때 조합당 1회.
  useEffect(() => {
    if (!map || !situationId) return
    const done = restoredRef.current
    if (done && done.map === map && done.id === situationId) return
    restoredRef.current = { map, id: situationId }
    const b = loadBearing(situationId)
    if (b != null) map.jumpTo({ bearing: b })
  }, [map, situationId])

  // 각도 표시 구독 + 사용자가 돌린 회전이 끝날 때만 기억(originalEvent 있음 = 마우스·터치·키보드).
  // 프로그램 카메라 이동(fitBounds·도면 캡처의 임시 북위 등)은 저장하지 않는다. 나침반 조작은
  // 아래 핸들러가 직접 저장한다.
  useEffect(() => {
    if (!map) return
    const sync = () => setBearing(map.getBearing())
    // 놓은 뒤 MapLibre 가 ±7° 안을 도북으로 붙이는(resetNorth) 회전엔 originalEvent 가 없다 —
    // 멈춘 뒤(idle) 최종 각도로 한 번 더 덮어써 화면과 기억을 맞춘다.
    const settle = () => saveBearing(situationId, map.getBearing())
    const save = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return
      settle()
      map.off('idle', settle); map.once('idle', settle)
    }
    sync()
    map.on('rotate', sync)
    map.on('rotateend', save)
    return () => { map.off('rotate', sync); map.off('rotateend', save); map.off('idle', settle) }
  }, [map, situationId])

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!map || e.button !== 0) return
    e.stopPropagation()
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* unsupported */ }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!map || !d || e.pointerId !== d.id) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < CLICK_SLOP_PX) return
    d.moved = true
    // 회전해도 외접 사각형의 중심은 원의 중심 그대로다.
    const r = e.currentTarget.getBoundingClientRect()
    const raw = bearingFromPointer(r.left + r.width / 2, r.top + r.height / 2, e.clientX, e.clientY)
    map.setBearing(e.shiftKey ? raw : snapBearing(raw))
  }
  const endDrag = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d || e.pointerId !== d.id) return
    suppressClickRef.current = d.moved
    dragRef.current = null
    if (d.moved && map) saveBearing(situationId, map.getBearing())
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
  }
  // 클릭(이동 없음·키보드) = 정북·평면 복귀. 드래그 직후 따라오는 click 은 삼킨다.
  const onClick = () => {
    if (suppressClickRef.current) { suppressClickRef.current = false; return }
    if (!map) return
    map.easeTo({ bearing: 0, pitch: 0, duration: 400 })
    saveBearing(situationId, 0)
  }

  const applyDraft = () => {
    const v = Number(draft)
    if (map && draft !== null && draft.trim() !== '' && Number.isFinite(v)) {
      const target = normalizeBearing(Math.round(v))
      map.easeTo({ bearing: target, duration: 300 })
      saveBearing(situationId, target)
    }
    setDraft(null)
  }

  const labelStyle: CSSProperties = { position: 'absolute', fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, lineHeight: 1, color: 'rgba(184,196,214,0.85)' }
  return (
    <div
      style={{ position: 'absolute', top: 12, right: 12, zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, ...style }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
    >
      <button
        aria-label="compass — 클릭 시 정북·평면 복귀, 드래그로 회전"
        title="클릭: 정북·평면 복귀 · 드래그: 회전(15° 단위, Shift=자유)"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
        style={{
          position: 'relative',
          width: SIZE, height: SIZE,
          padding: 0,
          borderRadius: '50%',
          background: 'rgba(13,17,23,0.65)',
          border: '1px solid rgba(255,255,255,0.12)',
          backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)',
          cursor: 'grab',
          touchAction: 'none',
          // 지도 bearing 만큼 반대로 회전해 N 이 실제 북쪽을 가리키도록.
          transform: `rotate(${-bearing}deg)`,
        }}
      >
        {/* Cross-hair */}
        <div style={{ position: 'absolute', left: '50%', top: '22%', bottom: '22%', width: 1, transform: 'translateX(-50%)', background: 'rgba(184,196,214,0.18)' }} />
        <div style={{ position: 'absolute', top: '50%', left: '22%', right: '22%', height: 1, transform: 'translateY(-50%)', background: 'rgba(184,196,214,0.18)' }} />
        {/* Needle (N red, S muted) */}
        <svg width={SIZE} height={SIZE} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <polygon points={`${HALF},10 ${HALF - 5},${HALF} ${HALF + 5},${HALF}`} fill={CLR.DS_RED} />
          <polygon points={`${HALF},${SIZE - 10} ${HALF - 5},${HALF} ${HALF + 5},${HALF}`} fill="rgba(184,196,214,0.45)" />
        </svg>
        <span style={{ ...labelStyle, left: '50%', top: 4, transform: 'translateX(-50%)', color: CLR.DS_RED }}>N</span>
        <span style={{ ...labelStyle, left: '50%', bottom: 4, transform: 'translateX(-50%)' }}>S</span>
        <span style={{ ...labelStyle, right: 4, top: '50%', transform: 'translateY(-50%)' }}>E</span>
        <span style={{ ...labelStyle, left: 4, top: '50%', transform: 'translateY(-50%)' }}>W</span>
      </button>
      <label className="map-chip" title="지도 방위각(°) — 입력 후 Enter" style={{ padding: '2px 6px', cursor: 'text' }}>
        <input
          aria-label="지도 방위각(도)"
          inputMode="numeric"
          value={draft ?? String(Math.round(bearing))}
          onFocus={(e) => { setDraft(String(Math.round(bearing))); e.currentTarget.select() }}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { applyDraft(); e.currentTarget.blur() }
            else if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur() }
          }}
          onBlur={() => setDraft(null)}
          style={{ width: 32, padding: 0, border: 'none', outline: 'none', background: 'transparent', color: 'inherit', font: 'inherit', textAlign: 'right' }}
        />
        °
      </label>
    </div>
  )
}
