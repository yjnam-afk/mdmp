// 불투명도 칸 — 목업 auron.html 의 `.pane-op` / `.pane-op-in`(숫자 + %).
// 다이얼(슬라이더)은 값을 눈으로만 어림잡아 여러 레이어·그룹을 같은 값으로 맞추기 어렵다
// (운용자 지시 2026-09-08). 레이어 옆칸과 그룹 옆칸이 같은 칸을 쓴다.
import { MIN_SHAPE_OPACITY } from '@geo/lib/overlay/groups'

const MIN_PCT = Math.round(MIN_SHAPE_OPACITY * 100)

export default function OpacityField({ id, value, title, onChange }: {
  id: string
  value: number          // 0.2 ~ 1
  title?: string
  onChange: (opacity: number) => void
}) {
  return (
    <div className="ov-pane-op" onClick={e => e.stopPropagation()} title={title}>
      <label htmlFor={id}>불투명도</label>
      <span className="ov-pane-op-in">
        <input
          id={id} type="number" min={MIN_PCT} max={100} step={5}
          value={Math.round(value * 100)}
          onChange={e => {
            const v = Number(e.target.value)
            if (!Number.isFinite(v)) return
            onChange(Math.min(100, Math.max(MIN_PCT, Math.round(v))) / 100)
          }}
        />
        <i>%</i>
      </span>
    </div>
  )
}
