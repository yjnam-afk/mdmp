import { useEffect, useRef, useState } from 'react'
import type { OverlayShape, PlanLayer } from '@geo/lib/overlay/types'
import { renderOverlay } from '@geo/lib/overlay/render'
import { layerColor } from '@geo/lib/overlay/layers'
import LayerSelect from './LayerSelect'
import './overlayEditorPane.css'

const TH_W = 264
const TH_H = 96
const INK = '#ffffff'

function GroupThumb({ members }: { members: OverlayShape[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = window.devicePixelRatio || 1
    cv.width = TH_W * dpr
    cv.height = TH_H * dpr
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const pts = members.flatMap(m => m.points)
    if (!pts.length) return
    const lat0 = pts.reduce((a, p) => a + p[1], 0) / pts.length
    const kx = Math.cos((lat0 * Math.PI) / 180)
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const p of pts) {
      const x = p[0] * kx, y = -p[1]
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    const pad = 18
    const sc = Math.min((TH_W - pad * 2) / Math.max(maxX - minX, 1e-9), (TH_H - pad * 2) / Math.max(maxY - minY, 1e-9))
    const ox = (TH_W - (maxX - minX) * sc) / 2, oy = (TH_H - (maxY - minY) * sc) / 2
    const project = (p: [number, number]) => ({ x: (p[0] * kx - minX) * sc + ox, y: (-p[1] - minY) * sc + oy })
    const shapes = members.map(m => ({ ...m, hidden: false, style: { ...m.style, stroke: INK }, ...(m.label ? { label: { ...m.label, color: INK } } : {}) }) as OverlayShape)
    try { renderOverlay(ctx, { overlay_id: 'thumb', shapes }, project, { skipNativeTypes: false }) } catch { /* 썸네일 실패는 치명이 아니다 */ }
  }, [members])
  return <canvas ref={ref} style={{ width: TH_W, height: TH_H, display: 'block' }} />
}

export default function GroupEditPanel({ name, members, layers, onLayerChange, onRename, onClose }: {
  name: string
  members: OverlayShape[]
  layers: PlanLayer[]
  onLayerChange: (layerId: string) => void
  onRename: (name: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const lc = layerColor(layers, members[0]?.layer)
  return (
    <aside className="ov-pane at-right">
      <div className="ov-pane-hd">
        <span className="ov-pane-ti">세부 속성 정보</span>
        <button className="ov-pane-x" onClick={onClose} title="닫기" aria-label="닫기">✕</button>
      </div>
      <div className="ov-prop-hd">
        <div className="ov-prop-th is-grp" style={{ '--lc': lc } as React.CSSProperties}><GroupThumb members={members} /></div>
        <div className="ov-prop-nmrow">
          <input
            className="ov-prop-gnm" value={draft ?? name} spellCheck={false} title="눌러서 그룹명을 고칩니다"
            onFocus={() => setDraft(name)}
            onChange={e => setDraft(e.target.value)}
            onBlur={() => { if (draft !== null) onRename(draft); setDraft(null) }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
          />
        </div>
        <div className="ov-prop-sub"><span className="ov-prop-en">그룹 · {members.length}개 오브젝트</span></div>
      </div>
      <div className="ov-prop-body">
        <div className="ov-prop-f">
          <label>레이어</label>
          <LayerSelect layers={layers} value={members[0]?.layer ?? layers[0]?.id} onChange={onLayerChange} />
        </div>
      </div>
    </aside>
  )
}
