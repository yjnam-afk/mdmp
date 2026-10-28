// 노션형 단일 문서 에디터(OpordDocEditor)의 문서 JSON ↔ ManualNode 트리 변환 — 전부 순수
// JSON 워커(운용자 지시 2026-08-14 "노션같은 느낌으로 자유롭게").
//
// 저장·파이프라인 정본은 종전 그대로 ManualNode 트리다. 편집기는 문서 JSON(docRich)을
// 원본으로 쥐고, 키 입력마다 docJsonToTree 로 트리를 파생해 TOC·slotStats·
// manualToOpordDoc(opord_doc 계약)·subordinateTasks 가 전부 무수정으로 산다.
//
// 문서 블록 어휘:
//   osec  — 고정 항 헤딩(상황/임무/…): atom, 지울 수 없음. attrs { secId, title, hint }
//   opara — 단락 블록: attrs { pid(안정 id), indent(0~5), slot(파이프라인 소비 키) }
//           안 줄바꿈은 hardBreak. Ctrl+]/Ctrl+[ 가 indent 를 바꾸면 번호가 따라온다.
//   table — 표: 파생 트리에선 직전 단락 body 에 "셀 | 셀" 줄로 직렬화된다.
import type { RichNode } from './richtext'
import { cmKindLabel, cmKindStored } from './cmKind'
import type { ManualNode, ManualSheet, ManualCmRow, TaskOrgData } from './OpordManualEditor'

// 단락 번호 — 깊이별 한국군 명령서 관행: 1. → 가. → 1) → 가) → (1) → (가)
// (OpordManualEditor 에서 이관 — 편집기 번호 플러그인과 트리 렌더가 공용)
const GANADA = '가나다라마바사아자차카타파하'
export const ga = (i: number) => GANADA[i] ?? `${i + 1}`
export function paraNo(depth: number, idx: number): string {
  if (depth === 0) return `${idx + 1}.`
  if (depth === 1) return `${ga(idx)}.`
  if (depth === 2) return `${idx + 1})`
  if (depth === 3) return `${ga(idx)})`
  if (depth === 4) return `(${idx + 1})`
  return `(${ga(idx)})`
}

// 항 자체 슬롯(임무·지속지원)의 본문 단락 pid 접미사 — 이 단락은 번호 없이 흐른다
// (실제 명령서에서 임무는 "2. 임무" 아래 번호 없는 한 문단이다).
export const SECTION_BODY_SUFFIX = '#body'

const linesToInline = (body: string): RichNode[] | undefined => {
  const out: RichNode[] = []
  body.split('\n').forEach((ln, i) => {
    if (i > 0) out.push({ type: 'hardBreak' })
    if (ln) out.push({ type: 'text', text: ln })
  })
  return out.length ? out : undefined
}
const inlinePlain = (content?: RichNode[]): string =>
  (content ?? []).map((n) => n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? '\n' : '').join('')

// 트리 → 문서. sections=true(본문 5항): 최상위 노드가 osec 헤딩이 되고, 항 자체의
// body·slot(임무 등)은 번호 없는 #body 단락으로 흘러 나온다. sections=false(부록 본문):
// 전 노드를 단락으로만 편다.
export function treeToDocJson(
  nodes: ManualNode[],
  opts?: { sections?: boolean },
): RichNode {
  const sections = opts?.sections ?? true
  const content: RichNode[] = []
  const para = (nd: ManualNode, indent: number): RichNode => ({
    type: 'opara',
    attrs: { pid: nd.id, indent, slot: nd.slot ?? null },
    content: linesToInline(nd.body),
  })
  const emit = (nd: ManualNode, indent: number) => {
    content.push(para(nd, indent))
    nd.children.forEach((c) => emit(c, indent + 1))
  }
  if (!sections) {
    nodes.forEach((nd) => emit(nd, 0))
    // 빈 문서는 스키마((opara|table)+)가 거부한다 — 쓸 자리로 빈 단락 하나를 깐다.
    if (!content.length) content.push({ type: 'opara', attrs: { pid: 'p0', indent: 0, slot: null } })
    return { type: 'doc', content }
  }
  for (const sec of nodes) {
    content.push({ type: 'osec', attrs: { secId: sec.id, title: sec.title } })
    if (sec.slot || sec.body.trim()) {
      content.push({
        type: 'opara',
        attrs: { pid: `${sec.id}${SECTION_BODY_SUFFIX}`, indent: 0, slot: sec.slot ?? null },
        content: linesToInline(sec.body),
      })
    }
    sec.children.forEach((c) => emit(c, 0))
  }
  return { type: 'doc', content }
}

// 표 → 줄 목록. 제목이 있으면 첫 줄, 행마다 1줄, 셀은 " | " — lines() 분해(협조지시 등
// 줄=항목)와 충돌 없음.
const tableLines = (t: RichNode): string[] => [
  ...(t.attrs?.title ? [String(t.attrs.title)] : []),
  ...(t.content ?? []).map((row) =>
    (row.content ?? [])
      .map((cell) => (cell.content ?? []).map((p) => inlinePlain(p.content)).join(' ').replace(/\n/g, ' ').trim())
      .join(' | ')),
]

// ── 표적 목록 표 → IPB 고가치표적(HVT) 행 ─────────────────────────────────────
// OPLAN 문서(본문·부록 어디든)에 제목이 '고가치표적' / '핵심표적' 인 표를 쓰면 저장 시
// IPB hvt 레이어로 흘러간다(운용자 지시 2026-08-21 — 핵심표적도 같은 행 형식·같은 레이어,
// 출처 표식만 다르다). 열은 IPB 패널과 1:1 — 머리글이 있으면 이름으로, 없으면 순서로 읽는다.
export type OpordTargetKind = 'hvt' | 'hpt'
export type OpordTargetRow = {
  kind: OpordTargetKind; category: string; name: string; location: string
  sensor: string; observedAt: string; state: string; note: string
}
export const TARGET_TABLE_TITLE: Record<OpordTargetKind, string> = { hvt: '고가치표적', hpt: '핵심표적' }
// 권장 머리글: 번호 | 범주 | 표적명 | 위치(MGRS) | 탐지수단 | 관측시각 | 이동/고정 | 비고 (머리글 없으면 이 순서로 읽음)
const TARGET_COLS: (keyof OpordTargetRow | 'num')[] = ['num', 'category', 'name', 'location', 'sensor', 'observedAt', 'state', 'note']
// 머리글 칸 → 열 키. 부분 일치 — 실문서·교범 표기(우선순위·표적번호·식별수단·DTG·판단 …)를
// 넓게 받는다(운용자 요청 2026-08-21 "표 형식이 다르게 나올 수 있다"). 검사 순서가 곧 우선순위:
// '표적번호'는 번호, '식별수단'은 감시자산, '식별일시'는 식별일시로 가야 한다.
const headerKey = (h: string): keyof OpordTargetRow | 'num' | null => {
  const t = h.replace(/\s+/g, '')
  if (!t) return null
  if (/번호|^no\.?$|순번|^#$|우선순위|^순위$|연번|일련/i.test(t)) return 'num'
  if (/범주|구분|기능|유형|종류|카테고리/.test(t)) return 'category'
  if (/좌표|위치|mgrs|지점|소재/i.test(t)) return 'location'
  if (/탐지|수단|센서|출처|자산|획득|감시/.test(t)) return 'sensor'
  if (/시각|시간|관측|일시|dtg|날짜|일자/i.test(t)) return 'observedAt'
  if (/이동|고정|상태|^MT$|^ST$|기동성|MT\/ST/.test(t)) return 'state'
  if (/비고|참고|설명|판단|평가|근거|조치|특이/.test(t)) return 'note'
  if (/표적|명칭|이름|부대|제대|대상|목표/.test(t)) return 'name'
  return null
}
export const targetKindOfTitle = (title: string | undefined): OpordTargetKind | null => {
  const t = String(title ?? '').replace(/\s+/g, '')
  if (!t) return null
  if (t.includes('고가치')) return 'hvt'
  if (t.includes('핵심표적') || /^HPT/i.test(t)) return 'hpt'
  if (/^HVT/i.test(t)) return 'hvt'
  return null
}
export const targetRowsFromTable = (t: RichNode, kind: OpordTargetKind): OpordTargetRow[] => {
  const rows = (t.content ?? []).map((tr) => (tr.content ?? []).map(cellText))
  if (!rows.length) return []
  // 머리글 판정 — 첫 행 칸의 절반 이상이 열 이름으로 읽히면 머리글.
  const keys = rows[0].map(headerKey)
  const hasHeader = keys.filter(Boolean).length >= Math.max(2, Math.ceil(rows[0].length / 2))
  const cols: (keyof OpordTargetRow | 'num' | null)[] = hasHeader ? keys : TARGET_COLS
  const out: OpordTargetRow[] = []
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const row: OpordTargetRow = { kind, category: '', name: '', location: '', sensor: '', observedAt: '', state: '', note: '' }
    r.forEach((v, i) => { const k = cols[i]; if (k && k !== 'num' && k !== 'kind') row[k] = v })
    if (row.name.trim()) out.push(row)
  }
  return out
}
// 문서들(본문 docRich·부록 annexDocRich)에서 표적 표를 전부 모은다. 표 제목이 식별자이고,
// 제목 없는 표는 직전 단락의 첫 줄(별지 제목 — 예: "핵심 표적목록")로 판정한다(운용자 요청
// 2026-08-21). 다른 제목(좌표표 등)이 붙은 표는 건드리지 않는다.
export const targetRowsFromDocs = (docs: (RichNode | undefined | null)[]): OpordTargetRow[] =>
  docs.flatMap((d) => {
    let lastPara = ''
    return (d?.content ?? []).flatMap((b) => {
      if (b.type === 'opara') { lastPara = inlineFirstLine(b.content); return [] }
      if (b.type !== 'table') return []
      const title = String(b.attrs?.title ?? '').trim()
      const kind = title ? targetKindOfTitle(title) : targetKindOfTitle(lastPara)
      return kind ? targetRowsFromTable(b, kind) : []
    })
  })

// ── 부록 문서 ↔ 부록·별지·부첨 ──────────────────────────────────────────────
// 부록 영역 전체 = 에디터 하나(운용자 지시 2026-08-14 "부록 → 별지 → 부첨 단락 구분").
// 단락 계층이 곧 부록 구조다: indent 0 = 부록(가.), 1 = 별지(1.), 2 = 부첨(1.) —
// 본문 5항의 가.→1) 계층과 같은 조작(Ctrl+] 내리기·Ctrl+Enter 다음 단락)이고, 단락의
// 첫 줄이 제목이다. 도면은 별지가 아니라 어디든 끼우는 임베드(odrawing) 블록이며,
// 오버레이 id 는 임베드의 sheetId — 기존 별지 도면·IPB 시드와 호환된다.

export const docHasDrawing = (doc: RichNode | undefined | null): boolean =>
  (doc?.content ?? []).some((b) => b.type === 'odrawing')

type AnnexLike = { id: string; title: string; sheets?: AnnexLike[]; cms?: ManualCmRow[]; taskOrg?: TaskOrgData }

// 좌표표 — 옛 별지의 좌표표(통제수단 이름·종류·MGRS)는 문서 안 표 블록으로 산다
// (2026-08-21). 전용 UI 가 사라진 뒤에도 저장 시 통제수단으로 나가던 보이지 않는 데이터를
// 보이고 고칠 수 있는 자리로 옮긴 것. 표 제목이 식별자, 열 순서는 고정.
export const CMS_TABLE_TITLE = '좌표표'
const CMS_HEADER = ['통제수단', '종류', '중심좌표(MGRS)', '꼭짓점']
const cell = (t: string): RichNode =>
  ({ type: 'tableCell', content: [{ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : undefined }] })
export const row = (cells: string[]): RichNode => ({ type: 'tableRow', content: cells.map(cell) })
// 인라인 배열(글자·부호 osym)을 단락마다 받고 칸 병합(colspan·rowspan)을 싣는 칸 — 전투편성표(FP-051 W16-C). 빈 단락 목록이면 빈 단락 하나.
export const cellRich = (paras: RichNode[][], span?: { colspan?: number; rowspan?: number }): RichNode => ({
  type: 'tableCell',
  ...(span && ((span.colspan ?? 1) > 1 || (span.rowspan ?? 1) > 1) ? { attrs: { colspan: span.colspan ?? 1, rowspan: span.rowspan ?? 1 } } : {}),
  content: (paras.length ? paras : [[]]).map((inl) => ({ type: 'paragraph', content: inl.length ? inl : undefined })),
})
export const cmsToTable = (rows: ManualCmRow[]): RichNode => ({
  type: 'table', attrs: { title: CMS_TABLE_TITLE },
  content: [row(CMS_HEADER), ...rows.map((r) => row([r.name, cmKindLabel(r.kind), r.mgrs, (Array.isArray(r.vertices) ? r.vertices : [r.vertices ?? '']).filter(Boolean).join(', ')]))],
})
const cellText = (c: RichNode): string =>
  (c.content ?? []).map((p) => inlinePlain(p.content)).join(' ').replace(/\n/g, ' ').trim()
const isCmsTable = (t: RichNode): boolean => {
  if (String(t.attrs?.title ?? '').trim() === CMS_TABLE_TITLE) return true
  const first = (t.content?.[0]?.content ?? []).map(cellText)
  return first.length >= 3 && first[0] === CMS_HEADER[0] && first[1] === CMS_HEADER[1]
}
// 표 → 좌표표 행. 머리글 행·빈 행은 건너뛴다. 꼭짓점은 한 칸에 ", " 로 이어 적는다.
export const tableToCms = (t: RichNode, idPrefix: string): ManualCmRow[] => {
  const out: ManualCmRow[] = []
  ;(t.content ?? []).forEach((tr, i) => {
    const c = (tr.content ?? []).map(cellText)
    if (i === 0 && c[0] === CMS_HEADER[0]) return
    if (!c.some(Boolean)) return
    // 종류 칸은 표시 이름(교전지역)으로 보이고 적힌다 — 행에는 저장값(격멸지역)으로 담는다.
    out.push({ id: `${idPrefix}-${i}`, name: c[0] ?? '', kind: cmKindStored(c[1] ?? ''), mgrs: c[2] ?? '', vertices: c[3] ?? '' })
  })
  return out
}
const liveCms = (rows?: ManualCmRow[]) => (rows ?? []).filter((r) => (r.name || '').trim())

// 전투편성표 — 옛 편성표 편집기(목록 입력 → 표 자동생성, 2026-08-11~14)의 데이터를 옛 화면과
// 같은 모양의 표로 펼친다: 행=관계(주요부대·배속·…), 열=그룹, 칸=부대 명칭+첨자.
// 부대 부호(제대·병과 그림)는 글자로 옮길 수 없어 빠진다. 소비처가 없으므로 되읽기는 없다
// (문서 안 표가 곧 정본 — 운용자가 고쳐 쓴다).
export const TASK_ORG_TABLE_TITLE = '전투편성표'
const TASK_ORG_RELS = ['주요부대', '배속', '작전통제', '직접지원', '일반지원/기타']
export const taskOrgToTable = (t: TaskOrgData): RichNode | null => {
  const rows = (t.rows ?? []).filter((r) => (r.label || r.sub || '').trim())
  if (!rows.length) return null
  const groups = t.groups?.length ? t.groups : [...new Set(rows.map((r) => r.group))]
  const rels = [...TASK_ORG_RELS, ...rows.map((r) => r.rel)].filter((rel, i, a) => a.indexOf(rel) === i)
    .filter((rel) => rows.some((r) => r.rel === rel))
  const unit = (r: TaskOrgData['rows'][number]) => [r.label, r.sub].map((x) => (x ?? '').trim()).filter(Boolean).join(' ')
  return {
    type: 'table', attrs: { title: TASK_ORG_TABLE_TITLE },
    content: [
      row(['구분', ...groups]),
      ...rels.map((rel) => row([rel, ...groups.map((g) =>
        rows.filter((r) => r.rel === rel && r.group === g).map(unit).join(', '))])),
    ],
  }
}

const annexPara = (pid: string, indent: number, title: string): RichNode => ({
  type: 'opara',
  attrs: { pid, indent, slot: null },
  content: title ? [{ type: 'text', text: title }] : undefined,
})

// 기존 부록 트리(부록>별지>부첨) → 부록 문서. 계층은 indent 로 펴고, 별지·부첨의
// 기존 도면(오버레이)이 이어지도록 도면 임베드를 함께 깐다(그린 도형이 안 끊기게).
export function annexesToDocJson(annexes: AnnexLike[]): RichNode {
  const content: RichNode[] = []
  const emit = (s: AnnexLike, indent: number) => {
    content.push(annexPara(s.id, indent, s.title))
    if (indent > 0) content.push({ type: 'odrawing', attrs: { sheetId: s.id, title: s.title } })
    // 옛 좌표표는 도면 바로 아래 표로 — 표가 곧 정본이 된다(시트의 cms 는 표에서 파생).
    const cms = liveCms(s.cms)
    if (cms.length) content.push(cmsToTable(cms))
    const org = s.taskOrg ? taskOrgToTable(s.taskOrg) : null
    if (org) content.push(org)
    for (const sub of s.sheets ?? []) emit(sub, Math.min(indent + 1, 2))
  }
  annexes.forEach((a) => emit(a, 0))
  if (!content.length) content.push(annexPara('p0', 0, ''))
  return { type: 'doc', content }
}

// 부록 문서 → 부록 목록(파생). indent 0 단락(첫 줄=제목)이 부록이 되고, 도면 임베드는
// 그 부록의 시트 항목이 된다 — 소비자는 오버레이 키·도면 모달·좌표표(cms)뿐.
// 좌표표는 문서 안 표에서만 읽는다(옛 시트의 cms 는 승계하지 않는다 — 이중 집계 방지).
// 표는 직전 도면의 시트에 붙고, 부록 안에 도면이 없으면 부록 자체에 붙는다.
export function docJsonToAnnexes(doc: RichNode | undefined | null, prev: AnnexLike[]): { id: string; title: string; sheets: ManualSheet[]; cms?: ManualCmRow[] }[] {
  const byId = new Map<string, ManualSheet>()
  const walk = (list: AnnexLike[]) => list.forEach((s) => {
    const { cms: _legacy, taskOrg: _legacyOrg, ...rest } = s as ManualSheet
    byId.set(s.id, rest as ManualSheet)
    walk(s.sheets ?? [])
  })
  walk(prev)
  const out: { id: string; title: string; sheets: ManualSheet[]; cms?: ManualCmRow[] }[] = []
  let synth = 0
  let tbl = 0
  for (const blk of doc?.content ?? []) {
    // 본문 단락(body — 별지·부첨 아래 1.→가.→1) 서술)은 제목이 아니다: 부록으로 세지 않는다.
    if (blk.type === 'opara' && !blk.attrs?.body && (Number(blk.attrs?.indent) || 0) === 0) {
      const title = inlineFirstLine(blk.content)
      if (!title) continue   // 빈 단락은 아직 부록이 아니다(번호 규칙과 동일)
      const pid = String(blk.attrs?.pid ?? `a${++synth}`)
      out.push({ id: pid, title, sheets: [] })
    } else if (blk.type === 'odrawing') {
      const id = String(blk.attrs?.sheetId ?? '')
      if (!id) continue
      if (!out.length) out.push({ id: `a${++synth}`, title: '', sheets: [] })
      out[out.length - 1].sheets.push({
        ...(byId.get(id) ?? {}), id, title: String(blk.attrs?.title ?? ''), sheets: [],
      })
    } else if (blk.type === 'table' && isCmsTable(blk)) {
      const rows = tableToCms(blk, `t${++tbl}`)
      if (!rows.length) continue
      if (!out.length) out.push({ id: `a${++synth}`, title: '', sheets: [] })
      const annex = out[out.length - 1]
      const target: { cms?: ManualCmRow[] } = annex.sheets[annex.sheets.length - 1] ?? annex
      target.cms = [...(target.cms ?? []), ...rows]
    }
  }
  return out
}
const inlineFirstLine = (content?: RichNode[]): string => inlinePlain(content).split('\n')[0].trim()

// 문서 → 트리. osec 이 항 경계, opara 는 indent 스택으로 중첩을 복원한다.
// #body 단락의 body·slot 은 항 노드 자신에게 되돌린다(종전 트리 모양 보존 — 임무 항 등).
// osec 없는 문서(부록 본문)는 전부 최상위부터 쌓인다.
export function docJsonToTree(doc: RichNode | undefined | null): ManualNode[] {
  const out: ManualNode[] = []
  let sec: ManualNode | null = null
  let stack: { node: ManualNode; indent: number }[] = []
  let lastPara: ManualNode | null = null
  let synth = 0
  const appendLines = (nd: ManualNode, lines: string[]) => {
    const add = lines.join('\n')
    nd.body = nd.body ? `${nd.body}\n${add}` : add
  }
  for (const blk of doc?.content ?? []) {
    if (blk.type === 'osec') {
      sec = {
        id: String(blk.attrs?.secId ?? `sec${out.length}`),
        title: String(blk.attrs?.title ?? ''),
        body: '', fixed: true, children: [],
      }
      out.push(sec)
      stack = []
      lastPara = null
    } else if (blk.type === 'opara') {
      const pid = String(blk.attrs?.pid ?? `d${++synth}`)
      const body = inlinePlain(blk.content)
      const slot = blk.attrs?.slot ? String(blk.attrs.slot) : undefined
      if (sec && pid === `${sec.id}${SECTION_BODY_SUFFIX}`) {
        sec.body = body
        if (slot) sec.slot = slot
        lastPara = sec
        continue
      }
      const indent = Math.max(0, Number(blk.attrs?.indent ?? 0))
      const nd: ManualNode = { id: pid, title: '', body, children: [], ...(slot ? { slot } : {}) }
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop()
      const parent = stack[stack.length - 1]?.node ?? sec
      if (parent) parent.children.push(nd)
      else out.push(nd)
      stack.push({ node: nd, indent })
      lastPara = nd
    } else if (blk.type === 'table') {
      const lines = tableLines(blk)
      if (!lines.length) continue
      if (lastPara) appendLines(lastPara, lines)
      else {
        // 헤딩 직후·문서 첫머리의 표 — 담을 단락이 없으면 합성 단락에 싣는다(조용히 안 버림).
        const nd: ManualNode = { id: `tbl${++synth}`, title: '', body: lines.join('\n'), children: [] }
        if (sec) sec.children.push(nd)
        else out.push(nd)
        stack = [{ node: nd, indent: 0 }]
        lastPara = nd
      }
    }
    // 그 외 블록(스키마상 없음)은 무시
  }
  return out
}
