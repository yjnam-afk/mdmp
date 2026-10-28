import LibSelect from '@geo/components/ui/LibSelect'
import type { PlanLayer } from '@geo/lib/overlay/types'
import { layerColor } from '@geo/lib/overlay/layers'

export default function LayerSelect({ layers, value, disabled, onChange }: {
  layers: PlanLayer[]
  value?: string
  disabled?: boolean
  onChange: (layerId: string) => void
}) {
  return (
    <LibSelect
      value={value} disabled={disabled} onChange={onChange}
      options={layers.map(l => ({ value: l.id, label: <><i className="ov-lay-dot" style={{ background: layerColor(layers, l.id) }} />{l.name}</> }))}
    />
  )
}
