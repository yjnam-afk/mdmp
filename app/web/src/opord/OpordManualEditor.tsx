import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import Modal from './Modal'
import Button from './Button'
import OpordDocEditor from './OpordDocEditor'
import type { Editor } from '@tiptap/react'
import { treeToDocJson, docJsonToTree, annexesToDocJson, docJsonToAnnexes, ga } from './opordDoc'
import type { RichNode } from './richtext'
import './opordTokens.css'
import './opordShared.css'
import './opordPaper.css'
// the canvas' styles are scoped to .geo-root (GeoEditor) — the 도면 modal wraps it the same way
import '@geo/styles/geo.css'
import OverlayEditorCanvas, { type OverlayPersistence } from '@geo/components/overlay/OverlayEditorCanvas'
import type { OverlayShape } from '@geo/lib/overlay/types'
import type { GazetteerEntry } from '@geo/lib/overlay/fromGazetteer'
import { controlMeasuresToShapes, type ControlMeasureLike } from './fromControlMeasures'
import { cmKindStored } from './cmKind'
import type { LayerSource, OverlayEditorStore } from '@geo/store/overlayEditor'
import { mgrsToLngLat } from '@geo/lib/utm'
import { useRegionBounds } from '@geo/contexts/RegionBounds'
import { previewGazetteer } from './api'
import type { AreaId } from '@geo/lib/maplibre/areas'

// ① OPLAN 직접 작성 편집기(운용자 요청 2026-07-24 "업로드 말고 별도 편집: 서식+도면").
// 서식 = 교범 고정 5항 뼈대(상황/임무/실시/작전지속지원/지휘 및 통신) 아웃라인 —
// 단락 번호(1.→가.→1)→가))는 깊이·순서에서 자동 부여, 자유 단락 추가 가능.
// 슬롯 = 파이프라인이 소비하는 자리(임무·의도·적 최가능방책·예하부대 과업·협조지시 등)만
// 고정 단락에 묶고, 나머지 단락은 저장·표시만 하고 해석하지 않는다(파싱 재도입 방지).
// 도면 = 부록 여러 개(운용자 요청 "부록은 여러개 추가 가능"), 각각 투명도 편집기
// (OverlayEditorCanvas) 오버레이 — 이름 붙은 프리셋 도형이 통제수단 좌표로 추출된다.

export type ManualNode = {
  id: string
  title: string
  body: string           // 평문(파이프라인 정본) — 문서 편집기(docRich)에서 파생 동기화
  slot?: string          // 파이프라인 소비 슬롯 키 (manualToOpordDoc 매핑)
  fixed?: boolean        // 교범 고정 단락 — 제목 수정·삭제 불가
  children: ManualNode[]
}
export type SubTaskRow = { unit: string; tasks: string }   // 레거시(구 표 편집기) — 로드 시 아웃라인으로 이관
// 도면 한 장. 3계층 — 부록(가·나·다) > 별지(1·2·3) > 부첨(1·2·3). 계층만 다르고 다 도면이다.
// 좌표표 한 줄 — 도면을 그리지 않고도 통제수단 좌표를 넣는 길(운용자 요청 2026-08-10).
// 명령서 부록의 좌표표를 그대로 옮겨 적는 자리다.
// mgrs = 대표점(문서의 '중심'), vertices = 꼭짓점 목록(있으면 이어서 면·선으로 낸다).
// 배열인 이유: 입력 중인 빈 점("")을 담아야 한다 — 한 줄 문자열로 두면 빈 점이 사라져
// "＋ 점"이 먹지 않는다(운용자 보고 2026-08-10). 옛 저장본의 문자열도 그대로 읽는다.
export type ManualCmRow = { id: string; name: string; kind: string; mgrs: string; vertices?: string[] | string }
export const vtxList = (v: string[] | string | undefined): string[] =>
  Array.isArray(v) ? v : (v ?? '').split(/[·,;\n]/).map((x) => x.trim()).filter(Boolean)
// 도면 시트 — 오버레이 키(id)·도면명(title)·옛 좌표표(cms)·편성표(taskOrg) 데이터 승계용.
export type ManualSheet = { id: string; title: string; sheets?: ManualSheet[]; cms?: ManualCmRow[]; taskOrg?: TaskOrgData }

// 전투편성표(운용자 요청 2026-08-11 — 목록 입력 + 표 자동생성, 적 편성 포함).
// 데이터는 "부대 + 속성 2개(그룹=열, 관계=행)" 목록이고 표는 렌더 시 자동 조립한다.
// sub 는 첨자 자유 표기(수량·-2·(-)·10-3 등), label 은 텍스트 라벨(GSR·TOD·헌병…).
export type TaskOrgRow = { id: string; echelon: string; branch: string; label?: string; sub?: string; group: string; rel: string }
export type TaskOrgData = { side: 'blue' | 'red'; groups: string[]; rows: TaskOrgRow[] }
export const TASK_ORG_RELS = ['주요부대', '배속', '작전통제', '직접지원', '일반지원/기타']
// 기본 열 — 아군은 운용자 제시 편성표 골격, 적은 제파 편성(enemy_coa task_org_waves 용어).
export const defaultTaskOrg = (title: string): TaskOrgData =>
  /적/.test(title)
    ? { side: 'red', groups: ['1제파', '2제파', '포병', '예비'], rows: [] }
    : { side: 'blue', groups: ['주방어지역(북)', '주방어지역(남)', '적지종심지역', '전투전초', '후방지역', '예비대'], rows: [] }
// 부록 목록 — 부록 영역 문서(ManualOpord.annexDocRich)의 indent 0 단락·도면 임베드에서
// 파생된다(오버레이 키·도면 모달·옛 좌표표 데이터 승계용).
export type ManualAnnex = { id: string; title: string; sheets: ManualSheet[]; cms?: ManualCmRow[] }
export const SHEET_LEVEL = ['부록', '별지', '부첨']
// docRich = 본문(1~5항) 문서 편집기의 원본 JSON, annexDocRich = 부록 영역 문서의 원본.
// nodes·annexes 는 각각 문서에서 파생되어 TOC·파이프라인·구버전 로드가 종전 그대로 읽는다.
export type ManualOpord = { nodes: ManualNode[]; subTasks: SubTaskRow[]; annexes: ManualAnnex[]; docRich?: RichNode; annexDocRich?: RichNode
  // 이 문서에서 뺀 기본 별지 id — ensureOwnSheets 가 다시 넣지 않는다(운용자 2026-10-21 「사태분석도 우리 안쓰는데」)
  omitSheets?: string[] }

// 도면 한 장 = 부록 또는 별지. 오버레이 id 는 둘 다 같은 규칙(id 가 서로 겹치지 않는다).
// 소속부대(own) 문서는 별도 접두사 — 기본 부록 id(anx-a…)가 고정이라 구분 없이 쓰면
// 상급/소속 두 문서의 부록 작도가 같은 오버레이(캔버스)를 공유하게 된다.
export const ANNEX_OVERLAY_PREFIX = 'opord_annex_'
export const annexOverlayId = (a: { id: string }, kind: 'higher' | 'own' = 'higher') =>
  `${kind === 'own' ? 'opord_own_annex_' : ANNEX_OVERLAY_PREFIX}${a.id}`
// OPLAN 도면 단일화(운용자 지시 2026-08-31): 부록·별지 도면은 이제 **문서당 오버레이 하나**를
// 공유하고, 각 시트는 그 안의 계획 레이어 하나다(적 작전예상도 = 레이어 1개). annexOverlayId
// 는 구 저장본 수집(폴백)과 마이그레이션 스크립트만 쓴다.
export const oplanOverlayId = (kind: 'higher' | 'own' = 'higher') =>
  kind === 'own' ? 'opord_own_oplan' : 'opord_oplan'
// 부록·별지·부첨을 평평하게 — 저장 시 통제수단 수집·캔버스 flush 가 이 목록을 돈다.
export function allDrawings(m: ManualOpord): ManualSheet[] {
  const walk = (list: ManualSheet[]): ManualSheet[] =>
    list.flatMap((d) => [{ id: d.id, title: d.title }, ...walk(d.sheets ?? [])])
  return walk(m.annexes)
}

// 도면 트리 조작 — 계층이 셋이라 id 로 찾아 들어간다(부록/별지/부첨 구분 없이 같은 코드).
const mapSheet = (list: ManualSheet[], id: string, fn: (d: ManualSheet) => ManualSheet): ManualSheet[] =>
  list.map((d) => d.id === id ? fn(d) : { ...d, sheets: mapSheet(d.sheets ?? [], id, fn) })
// 라벨용 경로 — [부록 index, 별지 index, …]. 못 찾으면 null.
const sheetPath = (list: ManualSheet[], id: string): number[] | null => {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return [i]
    const sub = sheetPath(list[i].sheets ?? [], id)
    if (sub) return [i, ...sub]
  }
  return null
}
// 옛 저장본(별지 없는 부록 / sheets 없는 별지)에 빈 배열을 채워 넣는다.
const backfillSheets = (list: ManualSheet[]): ManualSheet[] =>
  list.map((d) => ({ ...d, sheets: backfillSheets(d.sheets ?? []) }))
// "부록 가." / "별지 2." / "부첨 3."
const sheetLabel = (depth: number, idx: number) =>
  depth === 0 ? `부록 ${ga(idx)}.` : `${SHEET_LEVEL[depth]} ${idx + 1}.`
// 시트가 도면에서 차지하는 두 레이어의 원천 — 동일성은 시트 id 이고 이름은 표시용이라
// 운용자가 레이어 이름을 고쳐도 다음 열람이 같은 레이어를 찾는다.
const sheetLayer = (sheet: ManualSheet): LayerSource =>
  ({ id: `sheet_${sheet.id}`, name: (sheet.title ?? '').trim() || sheet.id })
const sheetCmsLayer = (sheet: ManualSheet): LayerSource =>
  ({ id: `sheet_cms_${sheet.id}`, name: `좌표표·${(sheet.title ?? '').trim() || sheet.id}` })
// 문서 본문에서 불러온 통제수단이 모이는 레이어.
const DOC_CM_LAYER: LayerSource = { id: 'doc_cm', name: '문서 통제수단' }

const findSheet = (list: ManualSheet[], id: string): ManualSheet | null => {
  for (const d of list) {
    if (d.id === id) return d
    const r = findSheet(d.sheets ?? [], id)
    if (r) return r
  }
  return null
}

// 교범 고정 뼈대 — 항(1~5) 고정, 하위 고정 단락에 슬롯 결속. 여기 없는 단락은 자유 추가.
// 골격 기본 텍스트 — 제목 필드 없이(운용자 지시 2026-08-11 "타이틀 자꾸 왜 유지")
// 이름을 **편집 가능한 기본 본문**으로 깐다("가나다라 다 수정 가능 + 디폴트 입력 유지").
// 파생(임무분석 등)에선 이 워터마크 그대로면 빈 것으로 취급한다 — 워터마크 글자가
// 지휘관 의도 등 실제 필드로 새는 오염 방지.
export const DEFAULT_NODE_TEXT: Record<string, string> = {
  'sit-enemy': '적군', 'sit-mlcoa': '적 가능성 높은 방책', 'sit-friendly': '아군',
  'sit-bde-intent': '상급부대 의도', 'sit-friendly-info': '아군 정보',
  'sit-attach': '배속 및 파견', 'sit-assume': '가정',
  'exec-intent': '지휘관 의도', 'exec-purpose': '작전 목적', 'exec-endstate': '최종상태',
  'exec-concept': '작전개념', 'exec-tasks': '예하부대 과업', 'exec-coord': '협조지시',
  'sig-cmd': '지휘', 'sig-net': '통신',
  // 소속부대 초안이 더하는 지휘관 의도 줄(FP-051 W2, ownDraftSeed) — 핵심과업 라벨과, 지휘관 칸이 비었을 때의 빈칸 표시.
  'exec-keytasks': '주요과업', 'own-exec-purpose': '지휘관 입력', 'own-exec-keytasks': '지휘관 입력',
}
// 워터마크 제거한 실제 본문 — 기본 텍스트를 그대로 두면 빈 것으로 본다.
// 옛 워터마크('대대장 의도' → 2026-08-18 '지휘관 의도' 개칭)가 남은 저장본도 빈 것으로.
// '여단장 의도'는 소속부대 초안 병합(ownDraftSeed)이 라벨로 채우는 값 — 라벨 줄이
// friendly_higher 파생에 새지 않게 워터마크와 동급으로 취급한다.
function realBody(nd: ManualNode): string {
  const b = nd.body.trim()
  if (!b || b === DEFAULT_NODE_TEXT[nd.id]) return ''
  if (nd.id === 'exec-intent' && b === '대대장 의도') return ''
  if (nd.id === 'sit-mlcoa' && b === '적 최가능 방책') return ''   // 옛 워터마크(2026-09-28 교범 표기 통일)
  if (nd.id === 'sit-attach' && b === '지휘 및 지원관계') return ''  // 옛 워터마크(2026-10-08 '배속 및 파견', FP-051 W16-A)
  if (nd.id === 'sit-bde-intent' && b === '여단장 의도') return ''
  if (nd.id === 'exec-keytasks' && b === '핵심과업') return ''   // 옛 줄 이름 (2026-12-03 「주요과업」 으로 통일)
  return b
}

export function defaultManual(): ManualOpord {
  const n = (id: string, title: string, opts?: Partial<ManualNode>): ManualNode =>
    ({ id, title, body: '', children: [], ...opts })
  // 하위 골격 — 제목 없이 기본 본문(DEFAULT_NODE_TEXT)으로 깐다. 전부 수정·삭제 가능.
  const d = (id: string, opts?: Partial<ManualNode>): ManualNode =>
    n(id, '', { body: DEFAULT_NODE_TEXT[id] ?? '', ...opts })
  return {
    nodes: [
      // 고정은 교범 상위 5항 헤딩뿐 — 하위 단락은 기본 본문으로 깔되 전부 수정·삭제 가능.
      // 슬롯은 단락에 붙어 다니며, 지우면 그 필드는 비워진다.
      n('sit', '상황', { fixed: true, children: [
        d('sit-enemy', { slot: 'enemy_situation', children: [
          d('sit-mlcoa', { slot: 'enemy_mlcoa' }),
        ] }),
        d('sit-friendly', { children: [
          d('sit-bde-intent', { slot: 'friendly_higher' }),
          d('sit-friendly-info', { slot: 'adjacent' }),
        ] }),
        d('sit-attach', { slot: 'attachments' }),
        d('sit-assume'),
      ] }),
      n('mission', '임무', { fixed: true, slot: 'mission' }),
      n('exec', '실시', { fixed: true, children: [
        d('exec-intent', { slot: 'intent', children: [
          d('exec-purpose'),
          d('exec-endstate'),
        ] }),
        d('exec-concept', { slot: 'concept' }),
        // 예하부대 과업은 뼈대를 깔지 않는다 — 실측(s_hihello)에서 미리 깐 중대·소대 30여 개를
        // 통째로 지우고 대대 6개로 다시 만들었다. 부대 편성은 문서마다 달라 미리 못 맞춘다.
        d('exec-tasks', { slot: 'sub_tasks' }),
        d('exec-coord', { slot: 'coord' }),
      ] }),
      n('sustain', '지속지원', { fixed: true, slot: 'sustainment' }),
      n('signal', '지휘 및 통신', { fixed: true, children: [
        d('sig-cmd', { slot: 'command_signal' }),
        d('sig-net', { slot: 'signal_ops' }),
      ] }),
    ],
    subTasks: [],
    // 부록 편성 — 운용자 제시 목록(2026-08-07). 기본 도면(별지)은 적 작전 예상도·작전
    // 투명도 둘만 깐다(운용자 지시 2026-08-18) — 나머지는 필요 시 문서에서 추가.
    annexes: [
      sh('anx-a', '전투편성'),
      sh('anx-b', '정보', [
        sh('anx-b2', '적 작전 예상도'),
      ]),
      sh('anx-c', '작전', [
        sh('anx-c1', '작전 투명도'),
      ]),
      sh('anx-d', '화력'),
      sh('anx-e', '지속지원'),
      sh('anx-f', '통신'),
    ],
  }
}
const sh = (id: string, title: string, sheets: ManualSheet[] = []): ManualAnnex => ({ id, title, sheets })

// 소속부대(own) 명령서에만 있는 별지 — 기본 골격(defaultManual)·저장본 정규화(normalizeManual)는 여단(상급) 문서도 쓰므로 넣지 않고,
// 소속부대 초안 로드(useOwnDraft.loadOwnDraft)가 ensureOwnSheets 로 더한다. 승인 별지 캡처(planSheetCapture PLAN_SHEETS)가 같은 id 로 찍는다.
// 정보 부록(anx-b) 별지 2 — 사태분석도·결심지원도(초안)(FP-051 W19, 제목은 W22 — 결심점·볼 곳이 같이 실린다, FM 5-0 ¶F-3).
export const SITEMP_SHEET = { id: 'anx-b3', title: '사태분석도·결심지원도(초안)' } as const
// 화력 부록(anx-d) 별지 1 — 화력계획도(FP-051 W22): 타격할 곳·교전지역·사격 부대.
export const FIRE_SHEET = { id: 'anx-d1', title: '화력계획도' } as const
// 작전 부록(anx-c) 별지 2 — 장애물운용계획(FP-081 W1): 여단 원문 표·대대 장애물군·대조. id 는 판독본 깔기(FP-046)의
// '장애물운용계획 투명도' 레이어(sheet_anx-c2)와 같은 자리 — 별지 그림(W2)이 이 id 로 맞물린다.
export const OBSTACLE_SHEET = { id: 'anx-c2', title: '장애물운용계획' } as const
// 정보 부록(anx-b) 별지 3 — 첩보수집계획(FP-081 W3): 사태분석표 볼 곳별 지표·시간창·관련 결심·방책 + CCIR·여단 감시 원문.
export const COLLECTION_SHEET = { id: 'anx-b4', title: '첩보수집계획' } as const
// 첩보수집계획 별지는 그림을 두지 않는다(운용자 결정 2026-10-11, FP-081 W4) — 도면 블록은 둔 채(별지 보충이 도면 블록으로 별지를 알아본다)
// 소속부대 편집기 블록 글을 이것으로 보인다. PDF 는 doc_pdf._OWN_NO_DRAWING 이 같은 글(같은 별지 id·제목일 때만).
export const COLLECTION_NO_DRAWING = '그림 없음 — 별지 2 사태분석도 참조'
export const ownDrawingNote = (sheetId: string, title: string): string | undefined =>
  sheetId === COLLECTION_SHEET.id && title === COLLECTION_SHEET.title ? COLLECTION_NO_DRAWING : undefined
// 보충 규칙 — annex = 들어갈 부록, after = 이 별지 바로 뒤(없으면 부록 끝), oldTitles = 옛 기본 제목(정확히 같을 때만 새 제목으로 바꾼다).
const OWN_SHEETS: { id: string; title: string; annex: string; after?: string; oldTitles?: string[] }[] = [
  { ...SITEMP_SHEET, annex: 'anx-b', after: 'anx-b2', oldTitles: ['사태분석도(초안)'] },
  { ...COLLECTION_SHEET, annex: 'anx-b', after: 'anx-b3' },
  { ...OBSTACLE_SHEET, annex: 'anx-c', after: 'anx-c1' },
  { ...FIRE_SHEET, annex: 'anx-d' },
]
const hasSheet = (list: ManualSheet[], id: string): boolean => list.some((d) => d.id === id || hasSheet(d.sheets ?? [], id))

// FP-051 W19·W22 보충(소속부대 명령서 전용) — 별지(OWN_SHEETS)를 넣는다: 그 부록이 있는데 별지가 없을 때만, after 별지 바로 뒤에
// (없으면 끝에). 기본 골격(초안 다시 만들기)·별지가 생기기 전 저장본(s_review 등) 둘 다 이 함수로 얻는다.
// 부록 문서(annexDocRich)가 있으면 부록 목록은 그 문서에서 파생되므로 문서에도 별지 단락·도면을 같은 자리(그 부록 끝, 다음 부록
// 단락 앞)에 넣는다 — 목록에만 넣으면 다음 편집 때 사라진다. 이미 있으면 같은 객체를 돌려준다.
// 이미 있는 별지의 제목이 옛 기본 제목과 정확히 같으면 새 제목으로 바꾼다(목록·문서의 별지 단락·도면 title) — 운용자가 고친 제목은 둔다.
// 한계: '넣었음' 표시를 저장본에 두지 않으므로 운용자가 이 별지를 지워도 다음 로드에서 다시 생긴다.
export function ensureOwnSheets(m: ManualOpord): ManualOpord {
  let annexes = m.annexes
  let doc = m.annexDocRich
  for (const def of OWN_SHEETS) {
    if (m.omitSheets?.includes(def.id)) continue
    ;({ annexes, doc } = backfillOwnSheet(def, annexes, doc))
  }
  if (annexes === m.annexes && doc === m.annexDocRich) return m
  return { ...m, annexes, ...(doc ? { annexDocRich: doc } : {}) }
}
function backfillOwnSheet(def: typeof OWN_SHEETS[number], annexes: ManualAnnex[], doc: RichNode | undefined): { annexes: ManualAnnex[]; doc: RichNode | undefined } {
  if (hasSheet(annexes, def.id)) return retitleOwnSheet(def, annexes, doc)
  const b = annexes.find((a) => a.id === def.annex)
  if (!b) return { annexes, doc }
  const sheet: ManualSheet = { id: def.id, title: def.title, sheets: [] }
  const at = def.after ? b.sheets.findIndex((d) => d.id === def.after) : -1
  const sheets = at < 0 ? [...b.sheets, sheet] : [...b.sheets.slice(0, at + 1), sheet, ...b.sheets.slice(at + 1)]
  const out = annexes.map((a) => (a === b ? { ...a, sheets } : a))
  const blocks = doc?.content ?? []
  const start = blocks.findIndex((x) => x.type === 'opara' && x.attrs?.pid === def.annex)
  if (!doc || start < 0 || blocks.some((x) => x.type === 'odrawing' && x.attrs?.sheetId === def.id)) return { annexes: out, doc }
  // 다음 부록 단락 = indent 0·본문 아님·글자 있음(opordDoc.docJsonToAnnexes 의 부록 판정과 같은 규칙)
  const next = blocks.findIndex((x, i) => i > start && x.type === 'opara' && !x.attrs?.body && (Number(x.attrs?.indent) || 0) === 0
    && (x.content ?? []).some((c) => c.type === 'text' && !!c.text?.trim()))
  const end = next < 0 ? blocks.length : next
  const add: RichNode[] = [
    { type: 'opara', attrs: { pid: def.id, indent: 1, slot: null }, content: [{ type: 'text', text: def.title }] },
    { type: 'odrawing', attrs: { sheetId: def.id, title: def.title } },
  ]
  return { annexes: out, doc: { ...doc, content: [...blocks.slice(0, end), ...add, ...blocks.slice(end)] } }
}
// 옛 기본 제목 → 새 제목. 목록 시트 title, 문서의 별지 단락(pid = 별지 id, 글이 옛 제목 한 덩이)·도면(odrawing title) 각각 옛 제목과 같을 때만.
function retitleOwnSheet(def: typeof OWN_SHEETS[number], annexes: ManualAnnex[], doc: RichNode | undefined): { annexes: ManualAnnex[]; doc: RichNode | undefined } {
  const old = new Set(def.oldTitles ?? [])
  if (!old.size) return { annexes, doc }
  let hit = false
  const walk = (list: ManualSheet[]): ManualSheet[] => list.map((d) => {
    if (d.id === def.id && old.has(d.title)) { hit = true; return { ...d, title: def.title } }
    return d.sheets?.length ? { ...d, sheets: walk(d.sheets) } : d
  })
  const outAnnexes = walk(annexes) as ManualAnnex[]
  let docHit = false
  const content = (doc?.content ?? []).map((x) => {
    if (x.type === 'odrawing' && x.attrs?.sheetId === def.id && old.has(String(x.attrs?.title ?? ''))) {
      docHit = true
      return { ...x, attrs: { ...x.attrs, title: def.title } }
    }
    const only = x.content?.length === 1 ? x.content[0] : null
    if (x.type === 'opara' && x.attrs?.pid === def.id && only?.type === 'text' && old.has(only.text ?? '')) {
      docHit = true
      return { ...x, content: [{ ...only, text: def.title }] }
    }
    return x
  })
  return { annexes: hit ? outAnnexes : annexes, doc: docHit && doc ? { ...doc, content } : doc }
}

// 저장본 정규화 — 고정 플래그를 "상위 5항만" 규칙으로 맞춘다(초기 구현은 하위 단락도
// fixed 로 저장했었다). 로드 시 한 번 적용.
// 아울러 두 가지를 이관한다(2026-08-07): 구 표 편집기(subTasks)의 부대·과업을 예하부대
// 과업 하위 단락으로, 별지 없는 부록에 빈 sheets 를. 저장본은 다음 저장 때 새 형태로 나간다.
export function normalizeManual(m: ManualOpord): ManualOpord {
  const walk = (nodes: ManualNode[], depth: number): ManualNode[] => nodes.map((nd) => ({
    ...nd, fixed: depth === 0, children: walk(nd.children ?? [], depth + 1),
    // 「1항 나. 2) 아군 정보」는 처음에 슬롯 없이 깔려 나가 쓴 글이 opord_doc 으로
    // 넘어가지 않았다(2026-08-10). 그때 저장된 초안에 슬롯을 되붙인다.
    ...(nd.id === 'sit-friendly-info' && !nd.slot ? { slot: 'adjacent' } : {}),
  }))
  let nodes = walk(m.nodes, 0)
  const legacy = (m.subTasks ?? []).filter((r) => r.unit.trim() || r.tasks.trim())
  if (legacy.length) {
    const migrate = (list: ManualNode[]): ManualNode[] => list.map((nd) => nd.slot === 'sub_tasks'
      ? { ...nd, children: [...nd.children, ...legacy.map((r, i) => ({
          id: `mig${i}`, title: r.unit.trim(), body: r.tasks, children: [],
        }))] }
      : { ...nd, children: migrate(nd.children) })
    nodes = migrate(nodes)
  }
  // 제목 개념 폐지(운용자 지시 2026-08-11) — 옛 저장본의 하위 단락 제목을 본문 첫 줄로
  // 이관한다(제목만 있으면 그대로 본문이 되고, 둘 다 있으면 제목이 첫 줄로 앞선다).
  // 최상위 5항(fixed) 헤딩만 제목을 유지한다.
  const detitle = (list: ManualNode[], depth: number): ManualNode[] => list.map((nd) => {
    const t = nd.title.trim()
    const moved = depth === 0 || !t ? nd
      : { ...nd, title: '', body: nd.body.trim() ? `${t}\n${nd.body}` : t }
    return { ...moved, children: detitle(moved.children, depth + 1) }
  })
  nodes = detitle(nodes, 0)
  // MDMP: a document read without any 부록 (PDF · 일부 HWPX) gets the default 부록 가~바 with their 도면 — otherwise there is
  // nowhere to draw the 투명도 (the annex document is rebuilt from the list)
  if (!m.annexes?.length) return { ...m, nodes, subTasks: [], annexes: defaultManual().annexes, annexDocRich: undefined }
  return {
    ...m, nodes, subTasks: [],
    annexes: backfillSheets(m.annexes ?? []) as ManualAnnex[],
  }
}

// 단락 번호(1.→가.→1)…)는 opordDoc 으로 이관 — 문서 편집기 번호 플러그인과 공용.
export { paraNo } from './opordDoc'

// ── 통제수단 추출: 부록 도면의 이름 붙은 프리셋 도형 → NamedControlMeasure ──
// preset → OPLAN kind (fromControlMeasures forward 매핑의 역방향 + 선형 프리셋).
const KIND_BY_PRESET: Record<string, string> = {
  ea: '격멸지역', obstacle_zone: '장애물지대', bp: '전투진지',
  strongpoint: '저지진지', combat_outpost: '전투전초',
  trp: '기준점', pl: '통제선', feba: '전단',
  // 전단 **점** 프리셋(⊗)도 전단 — 작전투명도에 전단점만 찍은 도면(지레이·영와대)이 통제수단으로
  // 안 나가 전단선이 AO 경계로 폴백되던 문제(운용자 지적 2026-09-03 "전단은 도면을 이으면 되지
  // 왜 좌표표로"). 서버(_feba_line_from_measures)는 점 여러 개를 북→남으로 이어 전단선을 만든다.
  feba_pt: '전단',
  // 화력·정보 통제수단(2026-09-02 — 화력 부록 좌표표로 도면 초안을 깔기 위해 추가).
  // 정방향(fromControlMeasures)엔 별칭도 있다: 지뢰지대→obstacle_zone, 화력제한지역→nfa,
  // 사격협조선→pl. 역방향은 대표 이름 하나로 돌아오며, 좌표표가 있으면 표가 이긴다.
  circular_target: '표적', nfa: '화력금지지역', nai: '감시지역', tai: '표적지역',
}
// 면(폐합 링)으로 내보낼 프리셋 — 소비자(_oplan_battle_positions 등)가 Point|Polygon 만
// 읽으므로 bp(개방 호)도 링을 닫아 Polygon 으로 낸다.
// aa(집결지)는 중립 면 폴백이기도 하다 — cm_src 이전엔 이 함수까지 닿지 못해 빠져 있었다.
// 면으로 온 저지진지가 aa 로 떨어지는데, 여기 없으면 되돌릴 때 LineString 이 돼버린다.
const POLYGON_PRESETS = new Set(['ea', 'obstacle_zone', 'bp', 'aa', 'nfa'])
// 중심+가장자리 2점 프리셋 — 되돌릴 땐 중심 한 점(반경은 좌표표에 싣지 않는다).
const RADIAL_PRESETS = new Set(['nai', 'tai'])

// boundary_left/right = 전투지경선 좌우 부대 표기(fromControlMeasures 복원 시 사용).
export type ManualCm = { name: string; kind: string; geometry: { type: string; coordinates: unknown }; boundary_left?: string; boundary_right?: string; echelon?: string }

// 좌표표에서 고를 수 있는 통제수단 종류 — 도형 프리셋과 같은 어휘를 쓴다(소비자 동일).
// 도형 프리셋에 없지만 명령서 좌표표에 실제로 나오는 종류(집결지·목표)도 고를 수 있게 둔다.
export const CM_KINDS = [...new Set([...Object.values(KIND_BY_PRESET), '집결지', '목표'])]

// 좌표 문자열 ↔ 칸 3개(사각형·동거리·북거리). 저장은 문서 표기 그대로 "52S DG 263 980".
export function splitMgrs(s: string): { sq: string; ee: string; nn: string } {
  const m = (s ?? '').toUpperCase().match(/D([GH])\s*(\d*)\s*(\d*)/)
  if (!m) return { sq: 'DG', ee: '', nn: '' }
  // 공백 없이 붙여 저장된 경우(52SDG263980) 뒤 숫자를 반으로 가른다.
  if (m[2] && !m[3]) {
    const d = m[2], h = Math.floor(d.length / 2)
    return { sq: `D${m[1]}`, ee: d.slice(0, h), nn: d.slice(h) }
  }
  return { sq: `D${m[1]}`, ee: m[2] ?? '', nn: m[3] ?? '' }
}
export const joinMgrs = (sq: string, ee: string, nn: string) =>
  (ee || nn) ? `52S ${sq} ${ee} ${nn}`.trim() : ''

// 꼭짓점 칸 — 점 하나에 사각형을 매번 쓰지 않는다. 행의 사각형(DG/DH)을 물려받아
// 숫자만 적으면 되고(226 985), 사각형이 바뀌는 점만 앞에 붙인다(DH 210 001).
// 구분은 가운뎃점·쉼표·줄바꿈. 명령서에서 통째로 붙여넣은 "52S DG 226 985 · …" 도 그대로 읽는다.
export function parseVertices(v: string[] | string | undefined, sq = 'DG'): [number, number][] {
  return vtxList(v)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => mgrsToLngLat(/D[GH]/i.test(x) ? x : `${sq} ${x}`))
    .filter((p): p is [number, number] => !!p)
}
// 면으로 낼 종류 — 진지·지역은 폴리곤, 그 외 여러 점은 선.
const AREA_KINDS = new Set(['전투진지', '저지진지', '격멸지역', '장애물지대', '지뢰지대', '집결지', '목표',
  '화력금지지역', '화력제한지역', '감시지역', '표적지역'])

// 부록·별지·부첨의 좌표표 → 통제수단. 좌표가 해석되는 행만 나간다(못 읽은 행은 버리되
// 화면에 붉게 남아 눈에 띈다 — 조용히 사라지지 않게).
// 꼭짓점을 적었으면 그 점들을 이어 면(진지·지역) 또는 선(통제선·전투지경선)으로 낸다.
// 중심 좌표만 있으면 점 하나 — 소비자가 중심 위에 교리 기본 크기의 초안 면을 깐다.
// 행 묶음 → 통제수단(시트 한 장 분량) — 전체 수집(tableControlMeasures)과 도면 자동 표시
// ('좌표표' 레이어, 열린 시트 것만)가 같은 변환을 쓴다.
export function rowsToCms(rows: ManualCmRow[]): ManualCm[] {
  const out: ManualCm[] = []
  for (const r of rows) {
    const name = r.name.trim()
    if (!name) continue
    // 종류 칸은 자유 입력 — 표시 이름(교전지역·사격금지구역)으로 적었으면 저장값으로 되돌린다.
    const kind = cmKindStored(r.kind || '기준점')
    const pts = parseVertices(r.vertices, splitMgrs(r.mgrs).sq)
    let geometry: ManualCm['geometry'] | null = null
    if (pts.length >= 3 && AREA_KINDS.has(kind)) {
      const ring = [...pts]
      const [f, l] = [ring[0], ring[ring.length - 1]]
      if (f[0] !== l[0] || f[1] !== l[1]) ring.push(f)
      geometry = { type: 'Polygon', coordinates: [ring] }
    } else if (pts.length >= 2) {
      geometry = { type: 'LineString', coordinates: pts }
    } else {
      const c = mgrsToLngLat(r.mgrs) ?? pts[0]
      if (c) geometry = { type: 'Point', coordinates: c }
    }
    if (geometry) out.push({ name, kind, geometry })
  }
  return out
}
export function tableControlMeasures(m: ManualOpord): ManualCm[] {
  const out: ManualCm[] = []
  const walk = (list: ManualSheet[]) => list.forEach((d) => {
    out.push(...rowsToCms(d.cms ?? []))
    walk(d.sheets ?? [])
  })
  walk(m.annexes)
  return out
}

// 통제수단이 사는 시트 — 공용 OPLAN 도면(시트 = 계획 레이어)에 이 이름의 레이어가 있으면 그 시트의
// 도형만 통제수단으로 뽑는다. 첩보수집·적 작전예상도·화력·장애물 시트에도 지경선·진지 사본이 있어
// 전부 뽑으면 문서 통제수단이 시트 수만큼 불고(개발서버 실측: 지경선 29·전투진지 11) IPB 지도에
// 그대로 올라왔다(운용자 지적 2026-09-03 "다른 도면꺼도 다 올라와있는데"). 서버 시드
// (app/services/opord/oplan_drawing.py)와 같은 규칙. 레이어 정보가 없거나 이 시트가 없는
// 구 저장본·시트별 오버레이는 종전대로 전부.
export const OPS_SHEET_NAME = '작전투명도'

export function shapesToControlMeasures(
  shapes: OverlayShape[], layers?: ReadonlyArray<{ id: string; name?: string }> | null,
): ManualCm[] {
  const opsIds = new Set((layers ?? []).filter((l) => (l.name ?? '').trim() === OPS_SHEET_NAME).map((l) => String(l.id)))
  if (opsIds.size) {
    // 출처 표식(cm_src)이 있는 도형은 시트를 가리지 않는다(FP-078 ⑥, 운용자 결정 2026-10-11) — 판독 문서 통제수단을
    // 종류별 시트(장애물지대·기준점)에 깐 것이라(parsedOplanDrawing.layDocCms), 작전투명도만 읽으면 직접 작성 저장이
    // 그것들을 문서에서 지운다. 같은 출처가 여러 시트에 있으면 하나만(작전투명도 것이 먼저).
    const onOps = (s: OverlayShape) => opsIds.has(String(s.layer ?? ''))
    const seen = new Set(shapes.filter(onOps).flatMap((s) => (s.cm_src ? [s.cm_src.name] : [])))
    shapes = shapes.filter((s) => {
      if (onOps(s)) return true
      if (!s.cm_src || seen.has(s.cm_src.name)) return false
      seen.add(s.cm_src.name)
      return true
    })
  }
  const out: ManualCm[] = []
  let bseq = 0
  for (const sh of shapes) {
    // 전투지경선(boundary) — 프리셋이 아니라 별도 도형이라 종전엔 파생에서 빠져, 직접작성
    // 문서의 통제수단 목록·'통제수단 불러오기'에 지경선이 안 실렸다(운용자 요청 2026-08-12).
    // 무명 지경선은 '지경선 N' 폴백으로 내보낸다(이름이 문서 병합·불러오기 dedup 키).
    if (sh.type === 'boundary') {
      if (sh.points.length < 2) continue
      bseq += 1
      out.push({
        name: sh.label?.text?.trim() || `지경선 ${bseq}`, kind: '전투지경선',
        geometry: { type: 'LineString', coordinates: sh.points },
        ...(sh.leftLabel ? { boundary_left: sh.leftLabel } : {}),
        ...(sh.rightLabel ? { boundary_right: sh.rightLabel } : {}),
        // 제대도 실어 보낸다 — 되돌릴 때(fromControlMeasures) 대대 16 으로 굳어 중대 지경선이
        // 대대 지경선으로 바뀌었다(운용자 지적 2026-09-03).
        ...(sh.echelon ? { echelon: sh.echelon } : {}),
      })
      continue
    }
    if (sh.type !== 'preset') continue
    // 문서에서 온 도형은 출처 표식(cm_src)이 정본 — 중립 폴백 프리셋(checkpoint·aa)이나
    // 이름표를 안 붙이는 선도 되돌린다. 표식이 없으면(운용자가 손으로 그린 도형·구 저장본)
    // 종전 규칙 그대로: 이름이 있고 아는 프리셋인 것만. 이름은 운용자가 이긴다 — 불러온
    // 뒤 라벨을 고쳤으면 그 이름으로 나간다.
    const kind = cmKindStored(sh.cm_src?.kind || KIND_BY_PRESET[sh.preset_id] || '')
    const name = sh.label?.text?.trim() || sh.cm_src?.name
    if (!kind || !name || !sh.points.length) continue
    let geometry: ManualCm['geometry']
    if (sh.points.length === 1 || RADIAL_PRESETS.has(sh.preset_id)) {
      geometry = { type: 'Point', coordinates: sh.points[0] }
    } else if (POLYGON_PRESETS.has(sh.preset_id)) {
      const ring = [...sh.points]
      const [f, l] = [ring[0], ring[ring.length - 1]]
      if (f[0] !== l[0] || f[1] !== l[1]) ring.push(f)
      geometry = { type: 'Polygon', coordinates: [ring] }
    } else {
      geometry = { type: 'LineString', coordinates: sh.points }
    }
    out.push({ name, kind, geometry })
  }
  return out
}

// 통제수단 도형 후보 중 도면에 아직 없는 것만 — 도면 '통제수단 불러오기'와 판독본 깔기 공용.
// 문서에서 온 도형은 출처 표식(cm_src)이 있어 이름으로 걸린다 — 운용자가 옮겨도
// 막힌다. 기하 서명(프리셋+좌표)은 표식이 없는 **구 저장본**용 폴백이다: 그 시절
// 도형은 shapesToControlMeasures 가 라벨 없는 선·중립 폴백 프리셋을 되돌려주지
// 못해 have 에 안 들어가고, mergeShapes 가 매번 id 를 재발번하므로 id 로도 못
// 잡는다 — 버튼을 두 번 누르면 그만큼 복제됐다. 서명은 좌표 일치가 조건이라
// 도형을 조금이라도 옮기면 뚫리므로, 표식이 붙은 뒤에는 이름이 주 방어선이다.
export function newCmShapes(existing: OverlayShape[], candidates: OverlayShape[]): OverlayShape[] {
  const sig = (sh: OverlayShape) =>
    `${sh.type}:${sh.type === 'preset' ? sh.preset_id : ''}:` +
    (sh.points ?? []).map((pt) => `${pt[0].toFixed(6)},${pt[1].toFixed(6)}`).join(';')
  const have = new Set<string>([
    ...shapesToControlMeasures(existing).map((c) => c.name),
    ...existing.map(sig),
  ])
  return candidates.filter((s) => !have.has(String(s.id)) && !have.has(sig(s)))
}

// ── 예하부대 과업 아웃라인 → subordinate_tasks ────────────────────────────
// 규칙(운용자 확정 2026-08-07): 「다. 예하부대 과업」의 **최상위 자식 = 부대**, 그 아래
// 모든 하위 단락의 본문 = 그 부대의 과업. 깊은 편성(박격포중대 → 박격포 1소대)은 과업 줄
// 앞에 상위 제목을 붙여 누가 하는 과업인지 남긴다. 서버는 이 목록에서 명시과업을 파생한다.
function subordinateTasks(m: ManualOpord): { unit: string; tasks: string[] }[] {
  const bodyLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
  // 부대 행 = 텍스트 하나(제목 개념 없음) — **첫 줄이 부대명**이고 나머지 줄과 하위 단락
  // 본문이 과업이다. 옛 저장본의 제목 부대명은 normalizeManual 이 첫 줄로 이관해 준다
  // (title 은 이관 전 데이터 방어용 폴백).
  const collect = (unit: ManualNode, skipFirst: boolean): string[] => {
    const own = bodyLines(unit.body)
    const out = skipFirst ? own.slice(1) : [...own]
    const walk = (x: ManualNode, prefix: string) => {
      const label = [prefix, x.title.trim()].filter(Boolean).join(' ')
      for (const ln of bodyLines(x.body)) out.push(label ? `${label}: ${ln}` : ln)
      x.children.forEach((c) => walk(c, label))
    }
    unit.children.forEach((c) => walk(c, ''))
    return out
  }
  let root: ManualNode | null = null
  const find = (nodes: ManualNode[]) => nodes.forEach((nd) => {
    if (nd.slot === 'sub_tasks') root = nd
    find(nd.children)
  })
  find(m.nodes)
  if (!root) return []
  return (root as ManualNode).children
    .map((u) => {
      const fromBody = !u.title.trim()
      const unit = u.title.trim() || bodyLines(u.body)[0] || ''
      return { unit, tasks: collect(u, fromBody && !!unit) }
    })
    .filter((r) => r.unit && r.tasks.length)
}

// ── 슬롯 → opord_doc (파이프라인 계약 스키마, app/services/opord/schema.py) ──
// 도형(도면)+좌표표 합성 — 같은 이름이면 표가 이긴다(서버 추출기 join_table_cms 와 같은 규칙).
export function composeControlMeasures(m: ManualOpord, drawn: ManualCm[]): ManualCm[] {
  const table = tableControlMeasures(m)
  const names = new Set(table.map((c) => c.name))
  return [...drawn.filter((c) => !names.has(c.name)), ...table]
}

export function manualToOpordDoc(m: ManualOpord, cms: ManualCm[]): Record<string, unknown> {
  const slots: Record<string, string> = {}
  // 슬롯 단락의 본문 + **그 아래 자유 하위 단락 본문**을 함께 담는다. 종전엔 슬롯 노드의
  // body 만 읽어, 「가. 적군」을 1)2)3) 으로 나눠 쓰면 쓴 글이 통째로 opord_doc 에서
  // 빠졌다(운용자 보고 2026-08-10 "상황을 다 적었는데 안 나온다"). 하위가 제 슬롯을
  // 가지면 자기 필드로 가므로 그 가지는 건너뛴다(중복 방지).
  const sub = (nd: ManualNode): string[] => nd.children.flatMap((c) => {
    if (c.slot) return []
    const body = realBody(c)   // 골격 기본 텍스트(워터마크)는 안 쓴 것으로 취급
    const t = c.title.trim()
    const head = body ? (t ? `${t}: ${body}` : body) : (t ? `${t}:` : '')
    return [...(head ? [head] : []), ...sub(c)]
  })
  const walk = (nodes: ManualNode[]) => nodes.forEach((nd) => {
    if (nd.slot) {
      // realBody — 골격 기본 텍스트(워터마크) 그대로면 빈 것으로 취급해 '대대장 의도'
      // 같은 글자가 지휘관 의도 필드로 새지 않게 한다.
      const text = [realBody(nd), ...sub(nd)].filter(Boolean).join('\n')
      if (text) slots[nd.slot] = text
    }
    walk(nd.children)
  })
  walk(m.nodes)
  const lines = (s?: string) => (s ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
  return {
    enemy_situation: slots.enemy_situation ?? null,
    enemy_most_likely_coa: slots.enemy_mlcoa ?? null,
    friendly_higher: slots.friendly_higher ?? null,
    adjacent_units: lines(slots.adjacent),
    attachments_detachments: lines(slots.attachments),
    mission_full: slots.mission ?? null,
    mission_bluf: slots.mission ?? null,
    commander_intent: slots.intent ?? null,
    concept_of_operation: slots.concept ?? null,
    coordinating_instructions: lines(slots.coord),
    sustainment: slots.sustainment ?? null,
    // 5항은 가.지휘 / 나.통신 두 단락이지만 계약 필드는 하나 — 순서대로 이어 붙인다.
    command_signal: [slots.command_signal, slots.signal_ops].filter(Boolean).join('\n') || null,
    subordinate_tasks: subordinateTasks(m),
    // 도형(도면) + 좌표표. 같은 이름이면 **표가 이긴다** — 서버 추출기의 join_table_cms 와
    // 같은 규칙이다(표가 좌표 정본).
    control_measures: composeControlMeasures(m, cms),
    model: 'manual',                    // 직접 작성 표식 — 추출 메타 자리 재사용
    parse_status: 'ok',
  }
}

// ── 편집기 UI ──
// 흰 "종이" 팔레트(운용자 요청 2026-08-14) — 문서 영역(.opord-paper-page 안)만 라이트.
// 키는 CLR 과 같은 이름을 써서 어느 다크 토큰의 짝인지 바로 보이게 한다. 목차 레일·부록
// 다크 크롬(부록 도면 모달)용 입력칸 — 종이 밖에서는 종전 톤을 유지한다. 색은 토큰이라 카드 라이트에서는 함께 뒤집힌다.
const darkInputStyle = {
  padding: '6px 9px', fontSize: 13, borderRadius: 6,
  background: 'var(--bg-app)', border: '1px solid var(--line-2)', color: 'var(--text)',
  outline: 'none',
} as const

// 목차 레일 칩 — 항 번호+제목, 좌측 점이 작성 여부(찬 초록 / 빈 테두리), 활성은 강조 테두리.
const ANNEX_SECTION_ID = 'annex'

// 단락 입력칸은 OpordDocEditor(TipTap 단일 문서) 로 대체됐다(2026-08-14 전면 개편) —
// 서식(Ctrl+B/U/I)·본문 안 표(Ctrl+N,T)·단락 내리기(Ctrl+])를 그쪽이 맡는다.
// LLM 인라인 이어쓰기(고스트 + Tab 수락)는 제거 — 제안 품질이 실사용에 못 미쳤다
// (운용자 지시 2026-08-14, b63b52fc). 서버 POST /opord/complete 는 호출자가 없다.


// ── 목차 레일 보조 계산 ────────────────────────────────────────────────────
// 한 항이 "작성됨"인지 — 하위 어디든 본문이 있으면 됨(예하부대 과업은 표에서 본다).
function sectionFilled(nd: ManualNode, _m: ManualOpord): boolean {
  let hit = false
  const walk = (x: ManualNode) => {
    // 워터마크(골격 기본 텍스트) 그대로면 아직 안 쓴 것 — 예하부대 과업은 부대 행(하위)이
    // 실제로 채워졌는지로 본다(옛 subTasks 표는 normalizeManual 이 항상 비운다).
    if (x.slot === 'sub_tasks') { if (x.children.some((u) => realBody(u) || u.title.trim())) hit = true }
    else if (realBody(x)) hit = true
    x.children.forEach(walk)
  }
  walk(nd)
  return hit
}

// 슬롯 충족도 — 명령서는 진행률보다 "빈 항이 어디인가"가 중요해서 채운 수/전체로 낸다.
function slotStats(m: ManualOpord): { filled: number; total: number } {
  let filled = 0, total = 0
  const walk = (nodes: ManualNode[]) => nodes.forEach((nd) => {
    if (nd.slot) {
      total++
      const ok = nd.slot === 'sub_tasks'
        ? nd.children.some((u) => realBody(u) || u.title.trim())
        : !!realBody(nd)
      if (ok) filled++
    }
    walk(nd.children)
  })
  walk(m.nodes)
  return { filled, total }
}

// 부록 도면 편집기의 신원과 저장소 — 상위(임무분석 화면)가 만들어 넘기고 저장(flushAnnex)도 같은 저장소를 읽는다.
// key 가 같으면 같은 편집기·같은 저장소다(부록을 갈아 열어도 편집기는 그대로 남는다).
export interface AnnexCanvas {
  key: string
  store: OverlayEditorStore
}

export default function OpordManualEditor({ value, onChange, situationId, openAnnex, onOpenAnnex, annexCanvas, opordKind = 'higher', head, docCms, gazetteer, light = false, drawingPersistence, sheetImage, sheetImageKey }: {
  value: ManualOpord
  onChange: (m: ManualOpord) => void
  situationId: string
  openAnnex: string | null                 // 열린 부록 id — 저장 시 상위가 캔버스를 flush
  onOpenAnnex: (id: string | null) => void
  annexCanvas: AnnexCanvas
  opordKind?: 'higher' | 'own'             // 문서 구분 — 부록 오버레이 id 분리(annexOverlayId)
  light?: boolean                          // 편집기 카드 라이트 테마(목업 oplan-theme) — 상위 헤더 버튼이 쥔다
  head?: React.ReactNode                  // 문서 맨 위 (스크롤 안) 에 놓는 것 — MDMP 앱의 표제 (본문과 함께 스크롤된다)
  docCms?: ControlMeasureLike[]            // 문서 통제수단(추출분) — 도면 '통제수단 불러오기' 원천
  gazetteer?: GazetteerEntry[]             // 문서 지명 좌표(contents.gazetteer) — 도면 「OPLAN 지명」 참조 레이어
  drawingPersistence?: OverlayPersistence  // MDMP port — the drawing loads / saves through the host (the plan file), not /api/overlays
  sheetImage?: (sheetId: string) => string | undefined   // MDMP port — 도면 block picture drawn by the host (no snapshot server)
  sheetImageKey?: number
}) {
  // 도면을 열 때 편집 중인 본문에서 지명을 새로 뽑아온다(저장 없이, 서버 규칙 한 벌) —
  // 저장본(gazetteer prop)은 미리보기가 오기 전·실패 시 폴백.
  const [livePlaces, setLivePlaces] = useState<GazetteerEntry[] | null>(null)
  useEffect(() => {
    if (!openAnnex) { setLivePlaces(null); return }
    let cancelled = false
    previewGazetteer(situationId, value)
      .then((g) => { if (!cancelled) setLivePlaces(g) })
      .catch(() => { /* 폴백: 저장본 */ })
    return () => { cancelled = true }
    // value 는 편집마다 바뀐다 — 도면이 열리는 순간만 뽑는다(열려 있는 동안 본문은 못 고친다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAnnex, situationId])

  const { region } = useRegionBounds()      // 빈 부록 도면의 초기 카메라 지역
  // 좌표표 → 도면 자동 표시(운용자 선택 2026-08-12) — 도면을 열 때 그 시트의 좌표표를
  // '좌표표' 레이어로 다시 깐다(행 수정·삭제가 따라온다). 이 레이어의 도형을 손으로 고쳐도
  // 다음 열람 때 표 값으로 되돌아간다 — 좌표 정본은 표("같은 이름은 표가 이긴다" 저장 규칙).
  const canvasHydrated = useStore(annexCanvas.store, (s) => s.hydrated)
  // 공용 OPLAN 도면에서 연 시트의 레이어를 보장·활성화 — 새로 그리는 도형이 그 시트
  // 레이어(예: 「적 작전예상도」)로 들어간다. 이름이 같은 레이어가 있으면 재사용.
  useEffect(() => {
    if (!openAnnex || !canvasHydrated) return
    // MDMP: 문서에 새로 끼운 도면 (부록 목록에 아직 없거나 제목이 없는 것)도 자기 레이어만 — 다른 도면이 같이 보이지 않게
    const sheet = findSheet(value.annexes, openAnnex) ?? ({ id: openAnnex, title: '' } as ManualSheet)
    if (!sheet.title?.trim()) sheet.title = '무제 도면'
    annexCanvas.store.getState().ensureLayer(sheetLayer(sheet))
    // 시트를 열면 그 시트 레이어(와 그 좌표표)만 체크 — 나머지 시트 레이어는 끈다
    // (운용자 지시 2026-09-02 "각 도면 클릭 시 해당 레이어만 체크"). 그리기 대상(활성
    // 레이어)과 별개인 "보이는 것"의 규칙이며, 레이어 패널에서 수동으로 다시 켤 수 있다.
    // visible 은 저장본에 함께 굳으므로 마지막으로 연 시트가 다음 열람의 초기 표시가 된다.
    const cur = annexCanvas.store.getState()
    const mine = new Set([sheetLayer(sheet).id, sheetCmsLayer(sheet).id])
    for (const l of cur.layers) {
      // MDMP: 참고 층 (ref~ — 작전지역 · 관심지역) 은 늘 켠다 (사용자 2026-11-19 「편집기내 투명도들이.. 상급부대 작전지역 표시가 왜 없지?」)
      const on = mine.has(l.id) || l.id.startsWith('ref~')
      if (l.visible !== on) cur.setLayerVisible(l.id, on)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAnnex, canvasHydrated])
  useEffect(() => {
    if (!openAnnex || !canvasHydrated) return
    const sheet = findSheet(value.annexes, openAnnex)
    if (!sheet) return
    // 좌표표 레이어도 시트별 — 공용 도면에서 시트끼리 좌표표가 서로를 덮지 않게 한다.
    annexCanvas.store.getState().replaceLayerShapes(
      controlMeasuresToShapes(rowsToCms(sheet.cms ?? []) as ControlMeasureLike[]),
      sheetCmsLayer(sheet))
    // value 는 의존성에서 뺀다 — 모달이 좌표표 패널을 덮어 열린 동안 행이 바뀌지 않으므로
    // 열 때 1회면 충분하다(편집마다 도는 동기화는 과함).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAnnex, canvasHydrated])
  // 도면 '통제수단 불러오기' 결과 안내 — 모달을 닫으면 지운다.
  const [cmImportMsg, setCmImportMsg] = useState<string | null>(null)

  // ── 노션형 단일 문서 편집기(운용자 지시 2026-08-14 "노션같은 느낌으로 자유롭게") ──
  // 문서 JSON(docRich)이 편집기 원본이고, 키 입력마다 docJsonToTree 로 nodes 트리를
  // 파생해 TOC·slotStats·저장(manualToOpordDoc 파이프라인)이 종전 그대로 돈다.
  // 구버전 저장본(docRich 없음)은 트리에서 문서를 만들어 연다. 초기 문서는 ref 에 고정 —
  // 참조가 렌더마다 흔들리면 편집기 내용이 리셋된다.
  const initialDoc = useRef<RichNode | null>(null)
  if (initialDoc.current === null) {
    initialDoc.current = value.docRich ?? treeToDocJson(value.nodes)
  }
  const mainDoc = value.docRich ?? initialDoc.current
  const onMainDoc = (doc: RichNode) => onChange({ ...value, docRich: doc, nodes: docJsonToTree(doc) })
  // 부록 문서 — 부록 영역 전체가 에디터 하나다(운용자 지시 "부록→별지→부첨 단락 구분").
  // annexDocRich 가 원본, annexes 목록(오버레이 키·옛 좌표표 승계용)은 문서에서 파생.
  // 구버전(annexDocRich 없음)은 저장된 부록 트리에서 문서를 만들어 연다.
  const initialAnnexDoc = useRef<RichNode | null>(null)
  if (initialAnnexDoc.current === null) {
    initialAnnexDoc.current = value.annexDocRich ?? annexesToDocJson(value.annexes)
  }
  const annexDoc = value.annexDocRich ?? initialAnnexDoc.current
  const onAnnexDoc = (doc: RichNode) =>
    onChange({ ...value, annexDocRich: doc, annexes: docJsonToAnnexes(doc, value.annexes) as ManualAnnex[] })
  const annexEditorRef = useRef<Editor | null>(null)
  // 도면 블록 그림(PDF 와 같은 캡처) — 도면 모달을 닫으면(저장하며 캡처가 올라온다) 판을 올려 다시 받는다.
  const [drawRev, setDrawRev] = useState(0)
  useEffect(() => { if (!openAnnex) setDrawRev((r) => r + 1) }, [openAnnex])
  // MDMP port: the picture comes from the host (rendered from the document's drawing), never /api/overlays/…/snapshot
  const annexImageUrl = (sheetId: string) => sheetImage?.(sheetId)
  // 초기화(목업 oplan-btn-reset) — 확인창 뒤 기본 골격으로. 문서 JSON 도 같이 새로 만든다
  // (docRich 가 비면 ref 에 고정된 첫 문서로 되돌아가 버린다).
  const [resetAsk, setResetAsk] = useState(false)
  const doReset = () => {
    const d = defaultManual()
    initialDoc.current = treeToDocJson(d.nodes)
    initialAnnexDoc.current = annexesToDocJson(d.annexes)
    onChange({ ...d, docRich: initialDoc.current, annexDocRich: initialAnnexDoc.current })
    setResetAsk(false)
  }

  // ── 목차 레일 — 연속 문서라 항 접기/펼치기는 없다: 클릭 = 해당 항 헤딩으로 스크롤 ──
  const [active, setActive] = useState<string>(value.nodes[0]?.id ?? '')
  const scrollerRef = useRef<HTMLDivElement>(null)
  const annexRef = useRef<HTMLDivElement | null>(null)
  const gotoSection = (id: string) => {
    setActive(id)
    const el = id === ANNEX_SECTION_ID
      ? annexRef.current
      : scrollerRef.current?.querySelector(`.osec[data-sec="${id}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  // 스크롤스파이 — 스크롤러 상단을 지난 마지막 항 헤딩이 "현재 항".
  const onScroll = () => {
    const c = scrollerRef.current
    if (!c) return
    const top = c.getBoundingClientRect().top
    let cur = value.nodes[0]?.id ?? ''
    c.querySelectorAll('.osec[data-sec]').forEach((el) => {
      if (el.getBoundingClientRect().top - top <= 16) cur = el.getAttribute('data-sec') ?? cur
    })
    if (annexRef.current && annexRef.current.getBoundingClientRect().top - top <= 16) cur = ANNEX_SECTION_ID
    // 끝까지 내렸으면 부록 — 부록이 짧으면 헤딩이 상단에 닿지 못해 영영 활성이 안 됐다.
    if (c.scrollTop + c.clientHeight >= c.scrollHeight - 2) cur = ANNEX_SECTION_ID
    setActive(cur)
  }
  const activeId = active

  const stats = slotStats(value)

  // ── 부록 편집 — 부록 영역 전체 = 에디터 하나. 단락 계층이 곧 부록(가.)→별지(1.)→
  // 부첨(1.)이고(Ctrl+] 내리기·Ctrl+Enter 다음 단락, 첫 줄=제목), 도면·표·부호는 어디든
  // 삽입 블록이다. 우측 버튼 없음(운용자 지시).
  const patchSheet = (id: string, patch: Partial<ManualSheet>) =>
    onChange({ ...value, annexes: mapSheet(value.annexes, id, (d) => ({ ...d, ...patch })) as ManualAnnex[] })
  // 도면명(임베드 attrs)이 정본 — 모달에서 제목을 고치면 임베드를 고치고, 시트 목록은
  // 문서에서 파생으로 따라온다. 임베드가 없는 옛 데이터만 시트를 직접 고친다.
  const setDrawingTitle = (sheetId: string, t: string) => {
    const ed = annexEditorRef.current
    if (ed) {
      let hit = false
      ed.state.doc.descendants((node, pos) => {
        if (hit) return false
        if (node.type.name === 'odrawing' && String(node.attrs.sheetId) === sheetId) {
          ed.view.dispatch(ed.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, title: t }))
          hit = true
          return false
        }
        return true
      })
      if (hit) return
    }
    patchSheet(sheetId, { title: t })
  }

  // ── 좌측 목차 레일(목업 .oed-toc) — 항 + 부록. dot: 채움=작성됨, 강조=현재 항. 클릭 = 스크롤 ──
  const tocItem = (id: string, label: string, filled: boolean) => (
    <button key={id} type="button" onClick={() => gotoSection(id)} title={label}
      className={`oed-toc-item${activeId === id ? ' active' : ''}`}>
      <span className={`oed-toc-dot${filled ? ' filled' : ''}`} />
      <span className="oed-toc-text">{label}</span>
    </button>
  )
  const toc = (
    <aside className="oed-toc">
      <div className="oed-toc-head" title={`${stats.filled}/${stats.total} 단락 작성`}>
        <span className="oed-toc-title">목차</span>
        <span className="oed-toc-total">{value.nodes.length + 1}항</span>
      </div>
      <nav className="oed-toc-list">
        {value.nodes.map((nd, i) => tocItem(nd.id, `${i + 1}. ${nd.title}`, sectionFilled(nd, value)))}
        {tocItem(ANNEX_SECTION_ID, '부록', value.annexes.length > 0)}
      </nav>
    </aside>
  )

  return (
    <>
    {/* 목업 .oed-work — 좌측 목차 레일 + 우측 문서 셸(툴바는 셸 안 스크롤러 상단에 sticky).
        부록 모달은 형제(스크롤 폼 안에 fixed 오버레이를 넣으면 스택·클리핑이 스크롤 위치에
        얽힌다). 테마 클래스는 이 루트에 건다. */}
    <div className={`oed${light ? ' oed-light' : ''} oed-work`}
      style={{ borderTop: `1px solid var(--line)` }}>
      {toc}
      <div className="oed-shell">
      <div ref={scrollerRef} onScroll={onScroll} className="oed-scroll">
      {head ? <div className="oed-head" style={{ padding: '12px 16px 0' }}>{head}</div> : null}
      {/* 본문 1~5항 — 노션형 단일 문서 편집기 하나. 항 헤딩(osec)은 문서 안 고정 블록. */}
      <OpordDocEditor doc={mainDoc} light={light} onDocChange={onMainDoc} onReset={() => setResetAsk(true)} />

      {/* 부록 — 본문과 같은 종이에 이어 쓰는 백지(운용자 지시 2026-08-21). 번호 없는 항 헤딩
          아래 같은 편집기로 바로 타이핑한다. 빈 줄의 들여쓰기 0 단락이 곧 부록(가.)이라
          별도 추가 버튼이 필요 없다. 도면·표·부호는 어디든 삽입 블록. */}
      <div ref={annexRef} className="oed-annex" style={{ flexShrink: 0 }}>
        <div className="oed-annex-head">부록</div>
        <OpordDocEditor sections={false} compact light={light} doc={annexDoc}
          drawing={{ open: (sid) => onOpenAnnex(sid), newId: () => `${Date.now()}`,
                     note: opordKind === 'own' ? ownDrawingNote : undefined,
                     imageUrl: annexImageUrl, imageKey: sheetImageKey ?? drawRev }}
          registerEditor={(ed) => { annexEditorRef.current = ed }}
          onDocChange={onAnnexDoc} />
      </div>
      </div>
      </div>
    </div>

      {/* 초기화 확인 — 목업 oplan-reset-modal */}
      {resetAsk && (
        <Modal bare onClose={() => setResetAsk(false)} width={360}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>초기화를 하시겠습니까?</div>
            <div className="oed-modal-desc">작성한 내용이 모두 사라지며 되돌릴 수 없습니다.</div>
            <div className="oed-modal-btns">
              <button type="button" className="oed-cancel" onClick={() => setResetAsk(false)}>취소</button>
              <button type="button" className="oed-ok" onClick={doReset}>초기화</button>
            </div>
          </div>
        </Modal>
      )}

      {/* 부록 도면 — 대형 모달(운용자 요청 2026-07-24 "인라인은 너무 작다"). 닫기는
          상위(onOpenAnnex(null))가 캔버스를 오버레이로 flush 한 뒤 처리한다. */}
      {(() => {
        // 열린 도면은 부록·별지·부첨 어느 계층이든 될 수 있다 — 라벨만 갈리고 캔버스는 같다.
        const path = openAnnex ? sheetPath(value.annexes, openAnnex) : null
        const a = path && openAnnex ? findSheet(value.annexes, openAnnex) : null
        if (!path || !a) return null
        // 도면은 별지가 아니라 부록 문서 안 임베드 — 라벨은 소속 부록까지만.
        const label = sheetLabel(0, path[0])
        const setTitle = (t: string) => setDrawingTitle(a.id, t)
        // 문서 통제수단(추출분 + 좌표표 작성분, 표가 이김)을 도형으로 변환해 현재 도면에
        // 덧붙인다 — 전투지경선·통제선을 매번 다시 그리지 않게(운용자 요청 2026-08-11).
        // 이미 도면에 있는 같은 이름의 통제수단 도형은 건너뛴다(중복 작도 방지).
        const importDocCms = () => {
          const st = annexCanvas.store.getState()
          if (!st.hydrated) return
          const table = tableControlMeasures(value)
          const names = new Set(table.map((c) => c.name))
          const cms = [...(docCms ?? []).filter((c) => !names.has(c.name)), ...table]
          const add = newCmShapes(st.shapes, controlMeasuresToShapes(cms as ControlMeasureLike[]))
          if (add.length) st.mergeShapes(add, DOC_CM_LAYER)
          setCmImportMsg(add.length ? `${add.length}개 불러옴` : '새로 불러올 통제수단 없음')
        }
        const cmCandidates = (docCms?.length ?? 0) + tableControlMeasures(value).length
        // 「통제수단 불러오기」 단추 · 결과 안내 · 「좌표표로 추출」 안내 글을 화면에서 숨긴다 —
        // 작전계획 도구에서 딸려 온 것으로 이 앱의 교관 · 학생이 알 필요 없다. 기능 코드와
        // 저장 때 좌표표로 뽑는 동작은 그대로 (사용자 2026-12-03 「통제수단이 부록의 편집기에
        // 왜 있느냐」 「뭔 소린지도 모르겠는데 왜 여기저기 적혀 있는 거야」). 되살리려면 true.
        const showCmImport: boolean = false
        return (
          <Modal
            title={<span style={{ whiteSpace: 'nowrap' }}>{`${label} 도면`}</span>}
            actions={<>
              <input value={a.title} placeholder="제목 (예: 작전투명도)"
                onChange={(e) => setTitle(e.target.value)}
                className="odr-title" style={{ ...darkInputStyle, width: 240 }} />
              {showCmImport && <>
                <span className="fs-xs t-faint odr-hint">이름 붙은 통제수단 도형이 저장 시 좌표표로 추출됩니다</span>
                <Button variant="run" onClick={importDocCms} disabled={cmCandidates === 0}
                  title="문서의 통제수단(추출분·좌표표 작성분)을 도형으로 변환해 이 도면에 덧붙입니다 — 같은 이름은 건너뜁니다.">
                  통제수단 불러오기{cmCandidates ? ` ${cmCandidates}` : ''}
                </Button>
                {cmImportMsg && <span className="fs-xs t-accent">{cmImportMsg}</span>}
              </>}
            </>}
            onClose={() => { setCmImportMsg(null); onOpenAnnex(null) }}
            width="92vw" height="88vh"
            closeOnEsc={false}
          >
            {/* 지역을 넘겨야 빈 도면이 작전의 지역으로 열린다 — 안 넘기면 기본값(평창)
                으로 카메라가 잡혀 인제 작전인데 평창이 보인다(운용자 보고 2026-08-10). */}
            <div className="geo-root" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <OverlayEditorCanvas key={annexCanvas.key} store={annexCanvas.store}
                scn="round1" overlayId={oplanOverlayId(opordKind)} situationId={situationId}
                area={region as AreaId} oplanPlaces={livePlaces ?? gazetteer} persistence={drawingPersistence} />
            </div>
          </Modal>
        )
      })()}
    </>
  )
}

