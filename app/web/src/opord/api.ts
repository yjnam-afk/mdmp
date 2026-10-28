// The planning tool's /opord/gazetteer/preview (place names harvested from the order text for the drawing modal) —
// not served here: the drawing modal opens without the place-name list.
import type { GazetteerEntry } from '@geo/lib/overlay/fromGazetteer'
export const previewGazetteer = async (_situationId: string, _manual: unknown): Promise<GazetteerEntry[]> => []
