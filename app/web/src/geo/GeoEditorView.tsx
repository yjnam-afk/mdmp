// GeoEditorView — the AURON editor frame (tool rail · 레이어 · 좌표 검색 · 나침반 · 되돌리기 · UTM 자) as a READ-ONLY viewer
// for large maps (작전지역 지도, 겹쳐 보기, 제출 답안 · 결과 · 미리보기, 학습자료 비교).
//
//   <GeoEditorView area={scenario.area} overlays={[{ shapes, layers?, opacity?, key?, tint? }]} chip="보기 전용 · 제출된 답안" />
//
// · Same overlay list as GeoMapView (bottom first; `tint` recolours, e.g. 교관 주석 red). Every overlay becomes one LOCKED
//   plan layer of the editor document named `label` (else `key`), swatch `color` (else tint) — the 레이어 panel lists each
//   layer and its shapes with eye toggles (view-only state), a picked shape opens 세부 속성 정보 read-only. Nothing is
//   editable and nothing is ever saved (GeoEditor readOnly: select tool only, no 저장 button, no persistence).
// · Overlay changes (the page's toggles) add / remove those layers live; `docKey` changes remount (other scenario / answer).
// · Without an area the camera fits the shapes.
// Lazy-load it (components/Map.tsx GeoEditorMap) so maplibre stays out of the main bundle.
import { useMemo, type CSSProperties } from 'react'
import GeoEditor, { type GeoArea, type GeoReference, type GeoImage } from './GeoEditor'
import { shapesBounds, tintShape, type ViewArea, type ViewOverlay } from './lib/mapView'

export interface GeoEditorViewProps {
  area?: ViewArea | null
  overlays?: (ViewOverlay | null | undefined | false)[]
  /** CSS height (default 100% of the parent). */
  height?: number | string
  /** Header chip explaining why the drawing tools are absent. */
  chip?: string
  /** Identity of what is shown — changing it remounts the editor (new camera). */
  docKey?: string
  /** Bearing memory key. */
  memoryKey?: string
  /** Accessible name. */
  label?: string
  className?: string
  style?: CSSProperties
  /** MDMP: georeferenced pictures (별지 그림 맞춤) under the shapes. */
  images?: GeoImage[]
  /** MDMP: the maplibre map (e.g. to read a tap on it). */
  onMap?: (map: unknown) => void
}

// stable ids of shape arrays (memo signature without hashing the shapes)
const ids = new WeakMap<object, number>()
let nextId = 1
const idOf = (o: object) => { let n = ids.get(o); if (!n) { n = nextId++; ids.set(o, n) } return n }

const chipStyle: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 4, alignSelf: 'center', padding: '3px 10px', marginRight: 6, borderRadius: 999,
  background: '#E8EBE4', color: '#3D4640', border: '1px solid #C2C9BF', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', lineHeight: 1.4,
}

export default function GeoEditorView({ area, overlays, height = '100%', chip = '보기 전용', docKey = 'view', memoryKey = 'mdmp', label, className, style, images, onMap }: GeoEditorViewProps) {
  const list = (overlays ?? []).filter((o): o is ViewOverlay => !!o && Array.isArray(o.shapes) && o.shapes.length > 0)
  const sig = list.map((o) => `${idOf(o.shapes)}.${o.layers ? idOf(o.layers) : 0}:${o.tint ?? ''}:${o.opacity ?? 1}:${o.key ?? ''}:${o.label ?? ''}:${o.color ?? ''}`).join('|')
  const reference = useMemo<GeoReference[]>(() => list.map((o, i) => ({
    shapes: o.tint ? o.shapes.map((sh) => tintShape(sh, o.tint!)) : o.shapes,
    layers: o.layers,
    key: o.key ?? `ov${i}`,
    label: o.label ?? o.key ?? `도면 ${i + 1}`,
    color: o.color ?? o.tint,
    opacity: o.opacity ?? 1,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [sig])
  // camera: the scenario area, else the extent of what is shown
  const geoArea = useMemo<GeoArea | null>(() => {
    if (area && (area.bounds || area.center)) return { center: area.center ?? [0, 0], zoom: area.zoom ?? 12, bearing: area.bearing, bounds: area.bounds, region: area.region }
    // the shapes and the pictures laid on the map
    const pts = (images ?? []).flatMap((g) => g.corners)
    const b0 = shapesBounds(list)
    const b = pts.length ? [[Math.min(...pts.map((p) => p[0]), b0 ? b0[0][0] : 180), Math.min(...pts.map((p) => p[1]), b0 ? b0[0][1] : 90)], [Math.max(...pts.map((p) => p[0]), b0 ? b0[1][0] : -180), Math.max(...pts.map((p) => p[1]), b0 ? b0[1][1] : -90)]] as [[number, number], [number, number]] : b0
    return b ? { center: [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2], zoom: 12, bounds: b } : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(area ?? null), docKey, !!list.length, (images ?? []).length])
  return (
    <div className={'geo-view' + (className ? ' ' + className : '')} style={{ position: 'relative', width: '100%', height, ...style }} role="region" aria-label={label ? `${label} (${chip})` : chip}>
      <GeoEditor
        key={docKey}
        docKey={docKey}
        readOnly
        value={null}
        area={geoArea}
        reference={reference}
        memoryKey={memoryKey}
        height="100%"
        hideSave
        images={images}
        onMap={onMap as ((m: unknown) => void) | undefined}
        headerExtra={<span className="geo-ro-chip" style={chipStyle} title="제출 · 공개된 도/서식은 이 화면에서 고칠 수 없습니다 — 고르기 · 이동 · 확대만 됩니다">{chip}</span>}
      />
    </div>
  )
}
