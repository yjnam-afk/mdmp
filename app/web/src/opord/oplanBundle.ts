// 직접 작성 OPLAN 의 파일 번들 — 내보내기·가져오기(운용자 요청 2026-09-03).
//
// 문서(5항 + 부록·별지 구조)와 부록 도면(공용 OPLAN 오버레이의 도형·레이어)을 한 파일에
// 묶는다. 도면을 빼면 반쪽이라 같이 싣는다 — 도면 단일화(2026-08-31) 뒤로는 모든 시트가
// 오버레이 하나에 레이어로 살아 `drawing` 하나로 끝난다.
//
// 넣지 않는 것: 작전 id·문서 id·지명 좌표(gazetteer)·명시과업 파생값·updated_at. 가져온 쪽에서
// 저장할 때 서버가 다시 만든다(`POST /opord/manual` 이 opord_doc 에서 결정적으로 파생) — 파일에
// 실어 두면 옮긴 작전의 값과 어긋난 채 남는다.
//
// 순수 모듈 — DOM·React 무의존. 정규화 함수는 호출자가 넘긴다(`normalizeManual` 은 편집기
// 모듈에 있어 여기서 import 하면 지도 편집기까지 끌려온다).
import type { OverlayJSON, OverlayShape, PlanLayer } from '@geo/lib/overlay/types'
import type { ManualOpord } from './OpordManualEditor'

export const OPLAN_BUNDLE_FORMAT = 'oplan-bundle/1'

export type OplanKind = 'higher' | 'own'

export interface OplanBundleDrawing {
  overlay_id: string
  shapes: OverlayShape[]
  layers?: PlanLayer[]
}

export interface OplanBundle {
  format: typeof OPLAN_BUNDLE_FORMAT
  kind: OplanKind
  exported_at: string            // ISO
  manual_opord: ManualOpord
  drawing: OplanBundleDrawing | null   // 도면이 없어도 문서는 내보낸다
}

export function buildOplanBundle(kind: OplanKind, manual: ManualOpord, drawing: OverlayJSON | null,
                                 at: Date = new Date()): OplanBundle {
  return {
    format: OPLAN_BUNDLE_FORMAT,
    kind,
    exported_at: at.toISOString(),
    manual_opord: manual,
    drawing: drawing
      ? { overlay_id: drawing.overlay_id, shapes: drawing.shapes ?? [],
          ...(drawing.layers ? { layers: drawing.layers } : {}) }
      : null,
  }
}

// `oplan_<작전id>_<higher|own>_<YYYYMMDD_HHMMSS>.json` — 시나리오 번들 파일명과 같은 타임스탬프 표기.
export function oplanBundleFilename(situationId: string, kind: OplanKind, at: Date = new Date()): string {
  const ts = at.toISOString().slice(0, 19).replaceAll(':', '').replaceAll('-', '').replace('T', '_')
  return `oplan_${situationId}_${kind}_${ts}.json`
}

// 파일 → 번들. 형식이 어긋나면 한국어 메시지의 Error — 호출자가 그대로 화면에 띄운다.
// manual_opord 는 넘겨받은 정규화 함수로 구형 저장본(별지 없는 부록 등)을 현행 형태로 맞춘다.
export function parseOplanBundle(text: string, normalize: (m: ManualOpord) => ManualOpord): OplanBundle {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('명령서 번들 파일이 아닙니다(JSON 해석 실패)')
  }
  if (!raw || typeof raw !== 'object') throw new Error('명령서 번들 파일이 아닙니다(객체가 아님)')
  const b = raw as Record<string, unknown>
  if (b.format !== OPLAN_BUNDLE_FORMAT) {
    throw new Error(`지원하지 않는 형식입니다(format=${String(b.format ?? '없음')}, 기대 ${OPLAN_BUNDLE_FORMAT})`)
  }
  const kind: OplanKind = b.kind === 'own' ? 'own' : 'higher'
  const m = b.manual_opord as Partial<ManualOpord> | undefined
  if (!m || typeof m !== 'object' || !Array.isArray(m.nodes)) {
    throw new Error('번들에 직접 작성 문서(manual_opord)가 없습니다')
  }
  let drawing: OplanBundleDrawing | null = null
  if (b.drawing != null) {
    const d = b.drawing as Partial<OplanBundleDrawing>
    if (typeof d !== 'object' || !Array.isArray(d.shapes)) throw new Error('번들의 도면(drawing) 형식이 잘못됐습니다')
    drawing = { overlay_id: String(d.overlay_id ?? ''), shapes: d.shapes,
                ...(Array.isArray(d.layers) ? { layers: d.layers } : {}) }
  }
  const manual = normalize({ subTasks: [], annexes: [], ...(m as ManualOpord) })
  return { format: OPLAN_BUNDLE_FORMAT, kind, exported_at: String(b.exported_at ?? ''), manual_opord: manual, drawing }
}
