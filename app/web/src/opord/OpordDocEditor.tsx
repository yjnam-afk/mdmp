// OPLAN 노션형 단일 문서 에디터(운용자 지시 2026-08-14 "노션같은 느낌으로 자유롭게").
// 문서 전체(1~5항)가 TipTap 에디터 하나다 — 칸칸이 나뉜 입력 박스가 없고, 고정 항 헤딩
// (osec) 사이에 단락 블록(opara)이 종이 위 글처럼 이어진다. 부록 본문은 헤딩 없는
// sections=false 모드로 같은 에디터를 쓴다.
//
// 키 규칙(운용자 확정):
//   Enter        다음 단락 블록(새 pid, 슬롯 없음, 들여쓰기 유지) — MDMP 태블릿: 화면 키보드에는 Ctrl 이 없다
//   Shift+Enter  줄바꿈(단락 안 hardBreak)
//   Ctrl+Enter   다음 단락 (표 안에서는 표 뒤 문단으로)
//   Tab          ① 표 안 다음 칸 ② 커서 자리에 공백 4칸(한글 HWP 관례, 운용자 결정 2026-09-28)
//   Shift+Tab    표 안 이전 칸 / 커서 앞 공백을 4칸까지 지움
//   Ctrl+] / [   한 단계 내림/올림(번호 1.→가.→1) 연동, Mac 은 Cmd 도) — Google Docs 관례
//   Ctrl+B/U/I/Z/Y  서식·되돌리기(StarterKit)
//   Ctrl+N,T     표 만들기(한글 관례 순차 코드) — 브라우저 예약 대비 Ctrl+Alt+N 도 장전,
//                우상단 툴바 「표」 버튼이 최종 폴백
import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, Node, Extension, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TableKit, TableCell, TableHeader } from '@tiptap/extension-table'
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { Schema } from '@tiptap/pm/model'
import { CellSelection } from '@tiptap/pm/tables'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { paraNo, ga, SECTION_BODY_SUFFIX } from './opordDoc'
import { splitCellDir, type SplitDir } from './opordTableSplit'
import type { RichNode } from './richtext'
import { useUnitOptions } from '@geo/lib/overlay/unitOptions'
import { useSymbolRoster } from '@geo/lib/overlay/customBranchOptions'
import { drawMilitarySymbol } from '@geo/lib/editor/symbols'
import { measureMilsymbolUnit } from '@geo/lib/sidc/milsymbolAdapter'
import { amplifiersFromFields, type UnitAmplifierFields } from '@geo/lib/overlay/designation'
import { buildSidc } from '@geo/store/overlayEditor'

const CHORD_MS = 1500
const MAX_INDENT = 5
// Tab 한 번 = 공백 4칸. NBSP 와 공백을 번갈아 둔다 — 서버 조판(HTML)은 연속 공백을 한 칸으로
// 줄이고 문단 앞 공백을 버리는데, NBSP 는 줄지 않고 사이의 일반 공백이 줄바꿈 자리를 남긴다.
// 텍스트 처리(명시과업 파생 등)는 \s 로 공백을 다뤄 NBSP 도 같이 걸러진다.
const TAB_SPACES = '\u00a0 \u00a0 '

// ── 문서 스키마 ──────────────────────────────────────────────────────────────
// 최상위는 osec/opara/표/도면 임베드만 — StarterKit 의 paragraph 는 표 셀 안에서만 산다.
const makeDoc = (sections: boolean) => Node.create({
  name: 'doc',
  topNode: true,
  content: sections ? '(osec | opara | table | odrawing)+' : '(opara | table | odrawing)+',
})

// 도면 임베드 — 삽입한 자리에 블록으로 보인다(운용자 지적 2026-08-14 "삽입 시 표시").
// 그림 자체는 오버레이 편집기(모달)가 원본이고, 이 블록은 그 자리 표식 + 여는 문이다.
// 도면은 별지가 아니다(운용자 지적) — 부록·별지·부첨은 단락 계층(indent)이고,
// 도면은 표·부호처럼 어디든 끼우는 블록이다. sheetId 가 오버레이 키, title 이 도면명.
// noteOf(FP-081 W4) — 그림을 두지 않는 도면 블록이면 제목 대신 보일 글(없으면 제목). 블록·제목 attrs 는 그대로 둔다.
// imageUrl — 그 도면의 캡처 그림 주소(PDF 가 싣는 것과 같은 그림). 있으면 블록 안에 그림을 보인다 — 종전엔 편집 화면에서
// 도면이 제목 카드뿐이라 PDF 를 열어야 그림을 볼 수 있었다(운용자 2026-10-11). 캡처가 없으면(404) 카드만 남는다.
const ODrawing = Node.create<{ onOpen?: (sheetId: string) => void; noteOf?: (sheetId: string, title: string) => string | undefined; imageUrl?: (sheetId: string) => string | undefined }>({
  name: 'odrawing',
  group: 'block',
  atom: true,
  addOptions() { return { onOpen: undefined, noteOf: undefined, imageUrl: undefined } },
  // MDMP: kind 'picture' — 문서에서 온 표 · 조직도 그림 (전투편성표 …): 지도가 아니라 열지 않고 그림만 보인다
  addAttributes: () => ({ sheetId: { default: '' }, title: { default: '' }, kind: { default: null } }),
  parseHTML: () => [{ tag: 'div.odrawing' }],
  renderHTML: ({ node }) => [
    'div',
    { class: 'odrawing', contenteditable: 'false' },
    ['span', { class: 'odrawing-label' }, String(node.attrs.title || '무제 도면')],
    ['span', { class: 'odrawing-open' }, '열기 ▸'],
  ],
  // NodeView — contenteditable=false 블록은 클릭이 에디터 훅(handleClickOn)에 안 닿으므로
  // DOM 에 직접 리스너를 단다. 클릭 = 노드 선택 + 도면 모달.
  addNodeView() {
    const onOpen = () => this.options.onOpen
    const noteOf = () => this.options.noteOf
    const imageUrl = () => this.options.imageUrl
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('div')
      dom.contentEditable = 'false'
      dom.className = 'odrawing'
      const label = document.createElement('span')
      label.className = 'odrawing-label'
      const open = document.createElement('span')
      open.className = 'odrawing-open'
      open.textContent = '열기 ▸'
      // 그림은 받아진 뒤에만 보인다 — 캡처가 없으면(404) 깨진 그림 대신 카드만.
      const img = document.createElement('img')
      img.className = 'odrawing-img'
      img.alt = ''
      img.draggable = false
      img.hidden = true
      img.addEventListener('load', () => { img.hidden = false })
      img.addEventListener('error', () => { img.hidden = true })
      dom.append(label, open, img)
      let cur = node
      const sync = (n: typeof node) => {
        const sid = String(n.attrs.sheetId), title = String(n.attrs.title ?? '')
        const pic = n.attrs.kind === 'picture'
        open.hidden = pic
        dom.classList.toggle('is-picture', pic)
        const note = noteOf()?.(sid, title)
        label.textContent = note || title || '무제 도면'
        const url = note ? undefined : imageUrl()?.(sid)
        if (!url) { img.hidden = true; img.removeAttribute('src') } else if (img.getAttribute('src') !== url) { img.hidden = true; img.src = url }
      }
      sync(node)
      const resync = () => sync(cur)
      drawingSyncs.add(resync)
      dom.addEventListener('mousedown', (e) => e.preventDefault())
      dom.addEventListener('click', (e) => {
        e.preventDefault()
        const pos = getPos()
        if (typeof pos === 'number') editor.commands.setNodeSelection(pos)
        if (cur.attrs.kind !== 'picture') onOpen()?.(String(cur.attrs.sheetId))
      })
      return {
        dom,
        update: (n) => {
          if (n.type.name !== 'odrawing') return false
          cur = n
          sync(n)
          return true
        },
        destroy: () => { drawingSyncs.delete(resync) },
      }
    }
  },
})

// 단락 블록 — 번호는 플러그인 decoration(data-num)이 붙이고 CSS ::before 로 그린다.
// 부록 문서에선 indent 가 곧 계층(0=부록, 1=별지, 2=부첨)이고 첫 줄이 제목이다.
// 부록 문서의 body=true 단락은 제목이 아니라 **본문**이다(운용자 지시 2026-09-02 "별지 아래
// 본문은 1)·2)로, 부첨과 구분") — 바로 위 제목 아래에서 1.→가.→1)→가) 로 번호가 붙고,
// 이때 indent 는 계층이 아니라 본문 깊이다. 들여쓰기 픽셀은 번호 플러그인이 제목 기준으로 얹는다.
const OPara = Node.create({
  name: 'opara',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes: () => ({
    pid: { default: null },     // 안정 id — 파생 트리·워터마크(realBody)·슬롯의 키
    indent: { default: 0 },
    slot: { default: null },    // 파이프라인 소비 슬롯(씨앗 골격 단락에만)
    body: { default: false, parseHTML: (el) => el.getAttribute('data-body') === '1' },
  }),
  parseHTML: () => [{ tag: 'div.opara' }],
  renderHTML: ({ node }) => [
    'div',
    {
      class: 'opara',
      ...(node.attrs.body ? { 'data-body': '1' } : {}),
      style: `margin-left:${Math.min(Number(node.attrs.indent) || 0, MAX_INDENT) * 26}px`,
    },
    0,
  ],
})

// 고정 항 헤딩 — atom(내용 편집 불가), 삭제는 가드 플러그인이 막는다.
const OSec = Node.create({
  name: 'osec',
  group: 'block',
  atom: true,
  selectable: false,
  addAttributes: () => ({ secId: { default: '' }, title: { default: '' } }),
  parseHTML: () => [{ tag: 'div.osec' }],
  renderHTML: ({ node }) => [
    'div',
    { class: 'osec', 'data-sec': node.attrs.secId, contenteditable: 'false' },
    ['span', { class: 'osec-title' }, String(node.attrs.title)],
  ],
})


// ── 부대 부호 — 인라인 원자 노드(운용자 요청 2026-08-14 "표 안에 부대 부호도") ──────
// 표 셀·단락 어디든 글자처럼 들어간다. 부호는 캔버스(drawMilitarySymbol)로 그리고,
// 평문 파생(docToPlain)에서는 글자를 내지 않는다(그림은 파이프라인 계약 밖).
// 부호 상자(px). 26 일 때 milsymbol 실제 부호가 17.5×15.1px 로 상자를 3분의 1 남기고,
// 테두리가 0.84px(1픽셀 미만)라 회색으로 뭉개졌다 — "화질이 안 좋다"(운용자 보고
// 2026-09-02)의 실체는 해상도가 아니라 크기다(캔버스는 이미 dpr 배율로 그린다).
// 32 + 0.95 로 부호 29.3×25.3px·테두리 1.41px — 문서 글자(14px) 옆 두 줄 높이 안에 든다.
// 40: 커스텀 부호(틀 안 텍스트 4자 fontsize 28)가 32 에선 8.5px 로 뭉개져 올렸다(2026-09-14).
const SYM_CANVAS = 40
const SYM_SIZE = SYM_CANVAS * 0.95
// 단대호(부호 옆 번호) — 도형의 세 필드와 같은 이름·같은 규칙(lib/overlay/designation.ts):
// 왼쪽 위 임무 · 왼쪽 아래 부대번호 · 위 오른쪽 증강(+)/감편(-) · 아래 오른쪽 상급부대 · 아래 비고.
// 자유 텍스트, 비면 그 자리를 비운다.
type SymAmpAttrs = { left_text: string; designation: string; reinforced_reduced: string; higher_formation: string; note: string }
const EMPTY_AMP: SymAmpAttrs = { left_text: '', designation: '', reinforced_reduced: '', higher_formation: '', note: '' }
// eslint-disable-next-line react-refresh/only-export-components -- PDF 인쇄용 부호 PNG(opordSymbolUpload)가 칩과 같은 규칙으로 그린다; 둘로 가르면 칩과 인쇄가 어긋난다
export const ampAttrsOf = (attrs: Record<string, unknown>): SymAmpAttrs => ({
  left_text: String(attrs.left_text ?? ''),
  designation: String(attrs.designation ?? ''),
  reinforced_reduced: String(attrs.reinforced_reduced ?? ''),
  higher_formation: String(attrs.higher_formation ?? ''),
  note: String(attrs.note ?? ''),
})
// 요소의 계산 글자색 — 아직 문서에 안 붙은 요소는 빈 값이라 undefined.
const textColorOf = (el: Element): string | undefined => {
  const c = getComputedStyle(el).color
  return c && c !== 'rgba(0, 0, 0, 0)' ? c : undefined
}
// 살아 있는 인라인 부호들의 다시 그리기 — 테마 전환 때 단대호 글자색을 문서 글자색에 다시 맞춘다.
const symRedraws = new Set<() => void>()
// 살아 있는 도면 블록들의 그림 다시 맞추기 — 그림 주소(imageKey)가 바뀌면(별지를 새로 찍음) 다시 받는다.
const drawingSyncs = new Set<() => void>()
// 부호 라이브러리(milsymbol 청크·명부 spec)가 아직 안 온 채 그린 칩 — 어댑터가 못 그려 레거시
// 폴백(회색 원 + 둥근 틀, 단대호 없음)으로 나간다. 지도는 매 프레임 다시 그려 저절로 낫지만 문서
// 칩은 한 번 그리고 끝이라 그대로 남았다(운용자 보고 2026-09-14 "가끔 렌더링이 이상"). 준비될
// 때까지 하나의 타이머로 모아 다시 그린다(0.3초부터 두 배씩, 5초 상한 — 명부에 없는 코드는 영영
// 못 그리므로 상한이 있어야 한다).
const symPending = new Set<() => boolean>()
let symPendingTimer: number | null = null
let symPendingDelay = 300
const scheduleSymPending = () => {
  if (symPendingTimer !== null) return
  if (symPending.size === 0) { symPendingDelay = 300; return }
  symPendingTimer = window.setTimeout(() => {
    symPendingTimer = null
    for (const paint of [...symPending]) if (paint()) symPending.delete(paint)
    symPendingDelay = Math.min(symPendingDelay * 2, 5000)
    scheduleSymPending()
  }, symPendingDelay)
}
// dashed: 점선 틀(2525 계획/추정 부대 — 도형의 stroke_dasharray 와 같은 뜻).
// scale: 픽셀 배율 — 기본은 화면 dpr, PDF 인쇄용 PNG 는 SYM_PRINT_SCALE(opordSymbolUpload).
// 반환: 어댑터(milsymbol)가 그렸으면 true, 미준비로 레거시 폴백이면 false.
// eslint-disable-next-line react-refresh/only-export-components -- 인쇄용 부호 PNG 가 칩과 같은 함수로 그린다(ampAttrsOf 주석)
export const drawSym = (canvas: HTMLCanvasElement, side: string, echelon: string, branch: string, ampAttrs: UnitAmplifierFields = EMPTY_AMP, color?: string, dashed = false, scale?: number): boolean => {
  const sidc = buildSidc(side === 'red' ? 'red' : 'blue', echelon, branch)
  const fields = amplifiersFromFields(ampAttrs)
  // 번호 글자색은 문서 글자색을 따른다 — 다크 테마에서 기본 검정 번호는 배경에 묻힌다.
  const amp = fields && color ? { ...fields, color } : fields
  // 단대호가 붙으면 부호가 좌우로 넓어진다 — milsymbol 이 잰 상자로 캔버스 폭을 맞추고,
  // 앵커(옥타곤 중심) 높이는 번호 없는 칩과 같은 줄에 두어 글줄이 흔들리지 않게 한다.
  // 라이브러리 미로드면 null → 종전 정사각 상자(레거시 폴백은 번호를 못 그린다).
  // 단대호가 없어도 잰다 — 앵커(소수)를 알아야 아래서 기기 픽셀 격자에 맞출 수 있다.
  const box = measureMilsymbolUnit(SYM_SIZE, sidc, dashed, null, amp)
  const w = box && amp ? Math.ceil(box.width) : SYM_CANVAS
  // 앵커(옥타곤 중심)는 **항상 상자 세로 가운데** — 칩이 vertical-align: middle 이라 앵커가 가운데여야
  // 제대·단대호가 서로 다른 칩끼리도 프레임이 한 줄에 선다(운용자 지적 09-14 "정렬이 안 맞아").
  // 위·아래로 튀어나온 쪽만큼 반대쪽을 비워 대칭으로 키운다(가운데 고정+비대칭이면 윗부분이 잘렸다).
  const h = box && amp ? Math.max(SYM_CANVAS, 2 * Math.ceil(Math.max(box.anchorY, box.height - box.anchorY))) : SYM_CANVAS
  // 브라우저 확대율이 100%가 아니면 dpr 이 정수가 아니다(로컬 실측 90% → 0.9). 픽셀 수는
  // 정수로 잘리므로(32×0.9=28.8→28) 배율을 그대로 쓰면 그린 것과 실제 버퍼가 어긋나 한 번 더
  // 늘어난다 — 반올림한 버퍼 크기에서 배율을 되계산해 어긋남을 없앤다.
  const dpr = scale ?? (window.devicePixelRatio || 1)
  // 앵커를 기기 픽셀 격자에 맞춘다 — 래스터(앵커가 소수 px)를 소수 위치에 놓으면 drawImage 가
  // 재표본해 흐려진다(운용자 지적 09-14). 가운데(w/2·h/2)에서 정수 기기 px 만큼만 어긋나게 잡는다.
  const snap = (target: number, anchor: number) => anchor + Math.round((target - anchor) * dpr) / dpr
  const ax = box ? snap(box && amp ? box.anchorX : SYM_CANVAS / 2, box.anchorX) : SYM_CANVAS / 2
  const ay = box ? snap(h / 2, box.anchorY) : SYM_CANVAS / 2
  const pxW = Math.max(1, Math.round(w * dpr))
  const pxH = Math.max(1, Math.round(h * dpr))
  canvas.width = pxW
  canvas.height = pxH
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  ctx.setTransform(pxW / w, 0, 0, pxH / h, 0, 0)
  ctx.clearRect(0, 0, w, h)
  drawMilitarySymbol(ctx, ax, ay, SYM_SIZE, side, sidc, 'normal', dashed, null, amp)
  return box !== null
}

// 칩 복사·붙여넣기(운용자 요청 2026-09-14) — 클립보드엔 renderHTML 의 data-* 로 나가는데 tiptap 기본
// 파서는 attr 이름 그대로(`side`) 읽어서, 붙여넣은 칩이 전부 기본 보병 중대로 돌아왔다. 파서를 data-* 에 맞춘다.
const symAttr = (data: string, def: string) => ({ default: def, parseHTML: (el: HTMLElement) => el.getAttribute(data) ?? def })
const OSym = Node.create({
  name: 'osym',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({
    side: symAttr('data-side', 'blue'), echelon: symAttr('data-echelon', '16'), branch: symAttr('data-branch', '121100'),
    designation: symAttr('data-designation', ''), reinforced_reduced: symAttr('data-reinforced-reduced', ''),
    higher_formation: symAttr('data-higher-formation', ''), left_text: symAttr('data-left-text', ''), note: symAttr('data-note', ''),
    dashed: { default: false, parseHTML: (el: HTMLElement) => el.getAttribute('data-dashed') === '1' },
  }),
  parseHTML: () => [{ tag: 'span.osym' }],
  renderHTML: ({ node }) => [
    'span',
    {
      class: 'osym', 'data-side': node.attrs.side, 'data-echelon': node.attrs.echelon, 'data-branch': node.attrs.branch,
      'data-designation': node.attrs.designation, 'data-reinforced-reduced': node.attrs.reinforced_reduced,
      'data-higher-formation': node.attrs.higher_formation, 'data-left-text': node.attrs.left_text,
      'data-note': node.attrs.note, 'data-dashed': node.attrs.dashed ? '1' : null,
    },
  ],
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('span')
      dom.className = 'osym'
      dom.contentEditable = 'false'
      const canvas = document.createElement('canvas')
      dom.appendChild(canvas)
      let cur = node
      // 클릭 = 노드 선택을 **다시 dispatch** — 이미 선택된 부호를 또 누르면 ProseMirror 는 선택이
      // 같다고 트랜잭션을 안 내서 피커(「적용」)가 다시 안 열린다(odrawing 과 같은 처방).
      dom.addEventListener('click', () => {
        const pos = getPos()
        if (typeof pos === 'number') editor.commands.setNodeSelection(pos)
      })
      // 처음 그릴 땐 이 요소가 아직 문서에 붙기 전이라 계산 글자색이 없다 — 그러면 다음 프레임에
      // 한 번 더 그린다. (editor.view 는 이 시점에 아직 없어 tiptap 이 접근을 막는다.)
      const paint = () => drawSym(canvas, cur.attrs.side, cur.attrs.echelon, cur.attrs.branch, ampAttrsOf(cur.attrs), textColorOf(dom), !!cur.attrs.dashed)
      const redraw = () => {
        const color = textColorOf(dom)
        if (!paint()) { symPending.add(paint); scheduleSymPending() }
        return !!color
      }
      if (!redraw()) requestAnimationFrame(redraw)
      symRedraws.add(redraw)
      return {
        dom,
        update: (n) => {
          if (n.type.name !== 'osym') return false
          cur = n
          redraw()
          return true
        },
        destroy: () => { symRedraws.delete(redraw); symPending.delete(paint) },
      }
    }
  },
})

// 부호 피커의 미리보기 캔버스.
function SymPreview({ side, echelon, branch, amp, dashed }: { side: string; echelon: string; branch: string; amp: SymAmpAttrs; dashed: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { left_text, designation, reinforced_reduced, higher_formation, note } = amp
  useEffect(() => {
    if (ref.current) drawSym(ref.current, side, echelon, branch, { left_text, designation, reinforced_reduced, higher_formation, note }, textColorOf(ref.current), dashed)
  }, [side, echelon, branch, left_text, designation, reinforced_reduced, higher_formation, note, dashed])
  return <canvas ref={ref} />
}

// 커서 단락이 opara 인가 — Enter(줄바꿈)·Ctrl+Enter(단락) 분기.
const inOPara = (state: EditorState) => state.selection.$head.parent.type.name === 'opara'
const inTable = (state: EditorState): boolean => {
  const $h = state.selection.$head
  for (let d = $h.depth; d > 0; d--) if ($h.node(d).type.name === 'table') return true
  return false
}
// 커서를 감싸는 표 노드 — 표 제목 입력의 현재값을 읽는다.
const findTable = (state: EditorState) => {
  const $h = state.selection.$head
  for (let d = $h.depth; d > 0; d--) if ($h.node(d).type.name === 'table') return $h.node(d)
  return null
}
// 커서를 감싸는 셀 노드 — 정렬 버튼의 켜짐 표시를 읽는다.
const findCell = (state: EditorState) => {
  const $h = state.selection.$head
  for (let d = $h.depth; d > 0; d--) {
    const n = $h.node(d)
    if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') return n
  }
  return null
}

// 셀 정렬(운용자 요청 2026-09-14) — 가로 `align`(left|center|right, 기본 null=왼쪽)은 style="text-align",
// 세로 `valign`(top|middle|bottom, 기본 null=위)은 style="vertical-align" 으로 낸다. 셀 단위라
// CellSelection(끌어 고른 여러 칸)에 한 번에 먹고(TableKit setCellAttribute), 셀 안 문단·부호가
// 같이 따라간다. PDF(doc_pdf.py)도 같은 attr 를 읽는다.
type CellAlign = 'left' | 'center' | 'right'
type CellValign = 'top' | 'middle' | 'bottom'
const cellAlignAttr = {
  align: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const v = el.style.textAlign
      return v === 'center' || v === 'right' ? v : null
    },
    renderHTML: (attrs: Record<string, unknown>) => (attrs.align ? { style: `text-align: ${String(attrs.align)}` } : {}),
  },
  valign: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const v = el.style.verticalAlign
      return v === 'middle' || v === 'bottom' ? v : null
    },
    renderHTML: (attrs: Record<string, unknown>) => (attrs.valign ? { style: `vertical-align: ${String(attrs.valign)}` } : {}),
  },
}
const OTableCell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cellAlignAttr } } })
const OTableHeader = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cellAlignAttr } } })

// 표 바로 뒤의 이어 쓸 자리 — 없으면 빈 문단을 깔고 그 안쪽 위치를 돌려준다.
// 표 뒤에 문단이 없으면 그 자리엔 아무도 설 수 없다(운용자 보고 2026-09-08): 표 아래를
// 눌러도 커서는 다음 항 문단으로 넘어가고, 표가 문서 끝이면 표 위 문단으로 되돌아간다.
// 새 문단은 '단락'이 아니라 **번호 없는 본문 문단**이다(운용자 결정 2026-09-08) — 표
// 설명글이 가./나. 번호를 먹으면 항 번호가 밀린다. pid 의 #body 접미사가 그 표식이다.
// 들여쓰기는 표 앞 단락을 따라간다(표만 남은 자리면 0).
const paraAfterTable = (tr: Transaction, schema: Schema): number | null => {
  const $h = tr.selection.$head
  let depth = -1
  for (let d = $h.depth; d > 0; d--) if ($h.node(d).type.name === 'table') { depth = d; break }
  if (depth < 0) return null
  const after = $h.after(depth)
  const $after = tr.doc.resolve(after)
  if ($after.nodeAfter?.type.name === 'opara') return after + 1
  const prev = tr.doc.resolve($h.before(depth)).nodeBefore
  const indent = prev?.type.name === 'opara' ? Math.min(Number(prev.attrs.indent) || 0, MAX_INDENT) : 0
  tr.insert(after, schema.nodes.opara.create({
    pid: `n${Date.now()}${SECTION_BODY_SUFFIX}`, indent, slot: null,
  }))
  return after + 1
}

// 표 삽입 — 표와 그 뒤 문단 자리를 한 트랜잭션에 넣는다(되돌리기도 한 번).
const insertTableBlock = (ed: Editor) =>
  ed.chain().focus()
    .insertTable({ rows: 2, cols: 2, withHeaderRow: false })
    .command(({ tr, state, dispatch }) => { if (dispatch) paraAfterTable(tr, state.schema); return true })
    .run()

// 번호·헤딩 가드·빈 단락 보충을 한 Extension 으로 — sections 모드에 따라 구성이 갈린다.
const makeOpordPlugins = (sections: boolean) => Extension.create({
  name: 'opordDocPlugins',
  // 표 제목(운용자 요청 2026-08-14) — 표 노드에 title 속성을 붙이고 CSS 캡션으로 그린다.
  addGlobalAttributes() {
    return [{
      types: ['table'],
      attributes: {
        title: {
          default: '',
          parseHTML: (el: HTMLElement) => el.getAttribute('data-title') ?? '',
          renderHTML: (attrs: Record<string, unknown>) =>
            attrs.title ? { 'data-title': String(attrs.title) } : {},
        },
      },
    }]
  },
  addProseMirrorPlugins() {
    const plugins: Plugin[] = [
      // 자동 번호 — 문서를 걸어 opara 마다 data-num 을 붙인다(1.→가.→1)…, 얕아지면 리셋).
      // pid 가 #body 로 끝나는 단락(항 자체 슬롯의 임무 등·표 뒤 문단)은 번호 없이 흐른다
      // (명령서 관행) — 본문 5항·부록 문서 공통이고, PDF(doc_pdf.py)도 같은 규칙을 본다.
      new Plugin({
        props: {
          decorations(state) {
            const decos: Decoration[] = []
            let secNo = 0
            let counters: number[] = []
            const annexCnt = [0, 0, 0]   // 부록 문서의 부록·별지·부첨 번호
            let annexHead = -1           // 부록 문서: 직전 제목의 계층(본문 들여쓰기 기준)
            let bodyCnt: number[] = []   // 부록 문서: 직전 제목 아래 본문 번호(1.→가.→1)…)
            state.doc.forEach((node, offset) => {
              if (node.type.name === 'osec') {
                secNo += 1
                counters = []
                decos.push(Decoration.node(offset, offset + node.nodeSize, { 'data-num': `${secNo}.` }))
              } else if (node.type.name === 'table') {
                // 표 제목 — 표 위 캡션 위젯. 표는 NodeView(TableView)로 그려져 node
                // decoration 의 attrs 가 DOM 에 닿지 않으므로 위젯으로 끼운다.
                if (node.attrs.title) {
                  const title = String(node.attrs.title)
                  decos.push(Decoration.widget(offset, () => {
                    const el = document.createElement('div')
                    el.className = 'opord-table-title'
                    el.textContent = title
                    return el
                  }, { side: -1, key: `tbl-title:${offset}:${title}` }))
                }
              } else if (node.type.name === 'opara') {
                const pid = String(node.attrs.pid ?? '')
                if (pid.endsWith(SECTION_BODY_SUFFIX)) return
                // 부록 문서 — 단락 계층이 곧 부록(가.)→별지(1.)→부첨(1.)이다(운용자 지시).
                // 빈 단락은 번호를 미루되, **커서가 든 빈 단락은 바로 보여준다** —
                // Ctrl+Enter 로 만든 새 단락의 번호가 타이핑 전에 떠야 한다(운용자 지적).
                if (!sections) {
                  if (node.attrs.body) {
                    // 본문 단락 — 직전 제목 아래에서 1.→가.→1)→가), 들여쓰기는 제목 한 단 안쪽부터.
                    const d = Math.min(Number(node.attrs.indent) || 0, MAX_INDENT)
                    while (bodyCnt.length > d + 1) bodyCnt.pop()
                    while (bodyCnt.length < d + 1) bodyCnt.push(0)
                    bodyCnt[d] += 1
                    decos.push(Decoration.node(offset, offset + node.nodeSize, {
                      'data-num': paraNo(d, bodyCnt[d] - 1),
                      style: `margin-left:${(annexHead + 1 + d) * 26}px`,
                    }))
                    return
                  }
                  const head = state.selection.head
                  const cursorInside = head >= offset && head <= offset + node.nodeSize
                  if (node.content.size === 0 && !cursorInside) return
                  const k = Math.min(Number(node.attrs.indent) || 0, 2)
                  annexCnt[k] += 1
                  for (let d = k + 1; d < annexCnt.length; d++) annexCnt[d] = 0
                  annexHead = k
                  bodyCnt = []
                  const label = k === 0 ? `부록 ${ga(annexCnt[0] - 1)}.`
                    : k === 1 ? `별지 ${annexCnt[1]}.` : `부첨 ${annexCnt[2]}.`
                  decos.push(Decoration.node(offset, offset + node.nodeSize, { 'data-num': label }))
                  return
                }
                const k = Math.min(Number(node.attrs.indent) || 0, MAX_INDENT)
                while (counters.length > k + 1) counters.pop()
                while (counters.length < k + 1) counters.push(0)
                counters[k] += 1
                // 항이 depth 0 이므로 단락은 가.부터.
                decos.push(Decoration.node(offset, offset + node.nodeSize,
                  { 'data-num': paraNo(k + 1, counters[k] - 1) }))
              }
            })
            return DecorationSet.create(state.doc, decos)
          },
        },
      }),
      // 쓸 자리 보충 — 헤딩·도면 임베드 바로 뒤에 단락이 없으면(연속 임베드·문서 끝)
      // 빈 단락을 깐다. 임베드만 남은 문서에서도 커서 놓을 곳이 생긴다.
      new Plugin({
        appendTransaction(_trs, _old, state) {
          const structural = new Set(['osec', 'odrawing'])
          const inserts: { pos: number; indent: number }[] = []
          let lastIndent = 0   // 보충 단락은 앞선 단락의 계층을 잇는다(부록 번호가 새지 않게)
          state.doc.forEach((node, offset, index) => {
            if (node.type.name === 'opara') { lastIndent = Number(node.attrs.indent) || 0; return }
            if (!structural.has(node.type.name)) return
            if (node.type.name === 'osec') lastIndent = 0
            const next = state.doc.maybeChild(index + 1)
            if (!next || structural.has(next.type.name)) {
              inserts.push({ pos: offset + node.nodeSize, indent: lastIndent })
            }
          })
          if (!inserts.length) return null
          const tr = state.tr
          for (const { pos, indent } of inserts.reverse()) {
            tr.insert(pos, state.schema.nodes.opara.create({ pid: `n${Date.now()}${pos}`, indent }))
          }
          return tr
        },
      }),
    ]
    if (sections) {
      // 헤딩 가드 — 항 헤딩(osec)의 수·순서를 바꾸는 트랜잭션은 통째로 거부.
      plugins.push(new Plugin({
        filterTransaction(tr, state) {
          if (!tr.docChanged) return true
          const ids = (d: typeof tr.doc) => {
            const a: string[] = []
            d.forEach((n) => { if (n.type.name === 'osec') a.push(String(n.attrs.secId)) })
            return a.join(',')
          }
          return ids(tr.doc) === ids(state.doc)
        },
      }))
    }
    return plugins
  },
})

// 단락 근거 칩(FP-051 W12 ⑦) — 읽기 전용 미리보기에서 pid 별 "근거 n"·"결측 n" 칩을 단락 끝에 붙이고,
// 누르면 그 아래에 목록을 펼친다. 펼친 pid 는 플러그인 state. 근거 값은 getBasis(렌더마다 갱신되는 ref)에서 읽는다.
interface ParaBasis { basis: Record<string, string[]>; missing?: Record<string, string[]> }
const basisKey = new PluginKey<Set<string>>('opordBasis')
const makeBasisPlugin = (getBasis: () => ParaBasis | undefined) => Extension.create({
  name: 'opordBasis',
  addProseMirrorPlugins() {
    return [new Plugin<Set<string>>({
      key: basisKey,
      state: {
        init: () => new Set<string>(),
        apply(tr, open) {
          const pid = tr.getMeta(basisKey) as string | undefined
          if (!pid) return open                // 빈 meta = 근거 값 갱신 알림(장식만 다시 그림)
          const next = new Set(open)
          if (next.has(pid)) next.delete(pid); else next.add(pid)
          return next
        },
      },
      props: {
        decorations(state) {
          const pb = getBasis()
          if (!pb) return null
          const open = basisKey.getState(state) ?? new Set<string>()
          const decos: Decoration[] = []
          state.doc.forEach((node, offset) => {
            if (node.type.name !== 'opara') return
            const pid = String(node.attrs.pid ?? '')
            const basis = pb.basis[pid] ?? []
            const missing = pb.missing?.[pid] ?? []
            if (!basis.length && !missing.length) return
            const isOpen = open.has(pid)
            decos.push(Decoration.widget(offset + node.nodeSize - 1, (view) => {
              const wrap = document.createElement('span')
              wrap.className = 'opord-basis'
              const chip = (label: string, cls: string) => {
                const b = document.createElement('button')
                b.type = 'button'
                b.className = `opord-basis-chip${cls}${isOpen ? ' on' : ''}`
                b.textContent = label
                b.onclick = () => view.dispatch(view.state.tr.setMeta(basisKey, pid))
                wrap.appendChild(b)
              }
              if (basis.length) chip(`근거 ${basis.length}`, '')
              if (missing.length) chip(`결측 ${missing.length}`, ' miss')
              if (isOpen) {
                const list = document.createElement('span')
                list.className = 'opord-basis-list'
                for (const [txt, cls] of [...basis.map((t) => [t, ''] as const), ...missing.map((t) => [`결측 — ${t}`, ' miss'] as const)]) {
                  const li = document.createElement('span')
                  li.className = `opord-basis-item${cls}`
                  li.textContent = txt
                  list.appendChild(li)
                }
                wrap.appendChild(list)
              }
              return wrap
            }, { side: 1, ignoreSelection: true, stopEvent: () => true,
                 key: `basis:${pid}:${isOpen ? 1 : 0}:${basis.join('|')}:${missing.join('|')}` }))
          })
          return DecorationSet.create(state.doc, decos)
        },
      },
    })]
  },
})

const SPECIAL_CHARS: { label: string; chars: string }[] = [
  { label: '기호', chars: '※·○●◎□■◇◆△▲▽▼☆★▶◀▷◁☞' },
  { label: '화살표', chars: '→←↑↓↔⇒⇔' },
  { label: '원문자', chars: '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮㉮㉯㉰㉱㉲㉳㉴㉵㉶㉷㉸㉹㉺㉻' },
  { label: '괄호문자', chars: '⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽⑾⑿⒀⒁⒂㈎㈏㈐㈑㈒㈓㈔㈕㈖㈗㈘㈙㈚㈛' },
  { label: '따옴표', chars: '“”‘’「」『』〈〉《》【】〔〕' },
  { label: '로마숫자', chars: 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ' },
  { label: '단위', chars: '±×÷≒≠≤≥∼℃㎜㎝㎞㎡㎏㎖‰' },
]

export default function OpordDocEditor({ doc, sections = true, compact = false, light = false, readOnly = false, basisByPid, missingByPid, onDocChange, drawing, registerEditor, onReset }: {
  doc: RichNode
  sections?: boolean            // false = 부록 본문(항 헤딩 없음, 번호 1.부터)
  compact?: boolean             // 부록용 — 툴바는 포커스 중에만 보인다(시트마다 상시 노출은 소음)
  light?: boolean               // 카드 테마 — 값 자체는 안 쓰고, 바뀔 때 인라인 부호의 단대호 글자색만 다시 맞춘다
  readOnly?: boolean            // 읽기 전용(아방책 초안 미리보기, FP-051 W10b) — 편집 불가·툴바 없음·onDocChange 안 부름
  basisByPid?: Record<string, string[]>     // 단락 근거 칩(FP-051 W12 ⑦) — pid → 근거 줄. readOnly 일 때만 그린다
  missingByPid?: Record<string, string[]>   // 〃 결측 칩 — pid → 결측 사유
  onDocChange: (doc: RichNode) => void
  // 부록용 도면 연동 — 임베드 클릭·삽입 시 오버레이 모달을 연다. newId 는 새 별지의
  // 시트 id(오버레이 키)를 발급한다(시트 목록은 문서에서 파생되므로 여기서 만들면 끝).
  // note(FP-081 W4) = 그림을 두지 않는 도면 블록에 제목 대신 보일 글(소속부대 첩보수집계획 — '그림 없음 — 별지 2 사태분석도 참조').
  drawing?: { open: (sheetId: string) => void; newId: () => string; note?: (sheetId: string, title: string) => string | undefined
             imageUrl?: (sheetId: string) => string | undefined; imageKey?: string | number }   // imageKey 가 바뀌면 그림을 다시 받는다
  registerEditor?: (ed: Editor | null) => void
  // 툴바 우측 초기화(목업 oplan-btn-reset) — 상위가 확인창을 띄우고 문서를 기본 골격으로 되돌린다.
  onReset?: () => void
}) {
  const [chordArmed, setChordArmed] = useState(false)
  // 부대 부호 피커 — 피아·제대·병과를 고르면 커서 자리에 인라인 부호가 들어간다.
  const [symOpen, setSymOpen] = useState(false)
  const [symSide, setSymSide] = useState<'blue' | 'red'>('blue')
  const [symEch, setSymEch] = useState('16')
  const [symBranch, setSymBranch] = useState('121100')
  const [symAmp, setSymAmp] = useState<SymAmpAttrs>(EMPTY_AMP)
  const [symDashed, setSymDashed] = useState(false)
  // 본문의 부호를 클릭(노드 선택)하면 그 값이 피커로 올라오고 「삽입」이 「적용」이 된다 —
  // 노드 선택 위에서 insertContent 는 선택한 부호를 새 부호로 바꿔치기하므로 갈라 둔다.
  const [symSel, setSymSel] = useState(false)
  const { echelonOptions, branchOptions } = useUnitOptions()
  // 부호 라이브러리 등록분(99xxxx) — 도면 편집기 병과 select 와 같은 합류(customBranchOptions 주석 참조).
  const { customOptions } = useSymbolRoster()
  // 특수문자 피커 — 부호 피커와 번갈아 연다(서브바가 셋 겹치면 sticky 자리가 모자란다).
  const [chOpen, setChOpen] = useState(false)
  const [chGroup, setChGroup] = useState(0)
  // 표 안일 때만 표 도구(제목·병합·분할·행/열)를 툴바에 얹는다.
  const [tableOn, setTableOn] = useState(false)
  const [cellAlign, setCellAlign] = useState<CellAlign>('left')
  const [cellValign, setCellValign] = useState<CellValign>('top')
  const [bodyOn, setBodyOn] = useState(false)     // 부록 문서: 커서 단락이 본문(body)인가
  const [tableTitle, setTableTitle] = useState('')
  // 서식 버튼 on 표시 — shouldRerenderOnTransaction=false 라 트랜잭션에서 직접 읽어 둔다.
  const [fmt, setFmt] = useState({ bold: false, underline: false, italic: false })
  const chordAt = useRef(0)
  const lastDoc = useRef<RichNode | null>(doc)
  const cbRef = useRef({ onDocChange, drawing, readOnly, basisByPid, missingByPid })
  cbRef.current = { onDocChange, drawing, readOnly, basisByPid, missingByPid }

  const editor = useEditor({
    extensions: [
      makeDoc(sections),
      OPara,
      OSec,
      OSym,
      ODrawing.configure({ onOpen: (sid) => cbRef.current.drawing?.open(sid),
                           noteOf: (sid, title) => cbRef.current.drawing?.note?.(sid, title),
                           imageUrl: (sid) => cbRef.current.drawing?.imageUrl?.(sid) }),
      StarterKit.configure({
        document: false, heading: false, blockquote: false, codeBlock: false,
        bulletList: false, orderedList: false, listItem: false, listKeymap: false,
        horizontalRule: false, link: false, trailingNode: false,
      }),
      // 열 너비 조절 — 열 경계를 끌면 colwidth 가 셀 attrs 로 저장된다(운용자 요청 2026-08-21).
      // lastColumnResizable=false: 마지막 열은 표 전체 폭(100%)이 맡아 표가 종이 밖으로 안 나간다.
      TableKit.configure({ table: { resizable: true, cellMinWidth: 40, lastColumnResizable: false }, tableCell: false, tableHeader: false }),
      OTableCell,
      OTableHeader,
      makeOpordPlugins(sections),
      makeBasisPlugin(() => (cbRef.current.readOnly && (cbRef.current.basisByPid || cbRef.current.missingByPid)
        ? { basis: cbRef.current.basisByPid ?? {}, missing: cbRef.current.missingByPid } : undefined)),
    ],
    content: doc as object,
    editable: !readOnly,
    shouldRerenderOnTransaction: false,
    onUpdate({ editor }) {
      if (cbRef.current.readOnly) return
      const json = editor.getJSON() as RichNode
      lastDoc.current = json
      cbRef.current.onDocChange(json)
    },
    editorProps: {
      handleKeyDown(view, event) {
        if (cbRef.current.readOnly) return false
        // IME 조합 중(한글 등)에는 아무 키도 가로채지 않는다 — 조합 중의 preventDefault·
        // dispatch 는 조합을 끊어 "영어만 입력된다"가 된다(운용자 보고 2026-08-14).
        // keyCode 229 는 조합 키 이벤트의 관례 값(Chrome).
        if (event.isComposing || event.keyCode === 229 || view.composing) return false
        const st = view.state
        const ed = editorRef.current
        // Ctrl+N(,T) 순차 코드 — 장전 후 1.5초 안에 T 로 표. Ctrl+Alt+N 도 동일.
        const armed = chordAt.current && Date.now() - chordAt.current < CHORD_MS
        // Ctrl+F10 = 특수문자 문자표(한글 HWP 관례). 기능키라 한글 입력 모드에서도 먹는다 —
        // 순차 코드(Ctrl+N, S)의 두 번째 키는 한글 모드면 IME 조합으로 빠진다.
        if (event.ctrlKey && event.key === 'F10') {
          setChOpen((v) => !v)
          setSymOpen(false)
          event.preventDefault()
          return true
        }
        if ((event.ctrlKey || event.metaKey) && (event.key === 'n' || event.key === 'N')) {
          chordAt.current = Date.now()
          setChordArmed(true)
          event.preventDefault()
          return true
        }
        if (armed) {
          chordAt.current = 0
          setChordArmed(false)
          if (event.key === 't' || event.key === 'T') {
            if (ed) insertTableBlock(ed)
            event.preventDefault()
            return true
          }
          // S = 특수문자 문자표 — 내부망 리눅스 크롬이라 OS 입력기의 특수문자 입력(ㅁ+한자)이 없다.
          if (event.key === 's' || event.key === 'S') {
            setChOpen((v) => !v)
            setSymOpen(false)
            event.preventDefault()
            return true
          }
          if (!sections && (event.key === 'b' || event.key === 'B')) {
            if (ed) toggleBody(ed)
            event.preventDefault()
            return true
          }
        }
        // 셀 블록 선택(끌어서 여러 셀) 중 M=병합 · S=분할 — 한글(HWP) 관례.
        if (st.selection instanceof CellSelection && !event.ctrlKey && !event.metaKey && !event.altKey) {
          if (event.key === 'm' || event.key === 'M') {
            ed?.chain().focus().mergeCells().run()
            event.preventDefault()
            return true
          }
          if (event.key === 's' || event.key === 'S') {
            ed?.chain().focus().splitCell().run()
            event.preventDefault()
            return true
          }
        }
        if (event.key === 'Tab') {
          if (inTable(st)) return false        // ① 표 안 — TableKit 의 다음/이전 칸
          event.preventDefault()               // ② 본문 — 공백 4칸(들여쓰기는 Ctrl+]/[). 포커스는 안 뺏긴다
          if (!inOPara(st) || !(st.selection instanceof TextSelection)) return true
          if (!event.shiftKey) {
            view.dispatch(st.tr.insertText(TAB_SPACES).scrollIntoView())   // 선택이 있으면 대치
            return true
          }
          const { $from, empty } = st.selection
          if (!empty) return true
          // 커서 바로 앞 공백(일반·NBSP)만 센다 — 부호 등 잎 노드는 문자 하나로 자리만 채운다.
          const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 4), $from.parentOffset, undefined, '\ufffc')
          const n = /[ \u00a0]*$/.exec(before)?.[0].length ?? 0
          if (n) view.dispatch(st.tr.delete($from.pos - n, $from.pos))
          return true
        }
        // Ctrl+] / Ctrl+[ — 한 단계 내림/올림(번호가 따라온다). 한글 입력 상태에서도 잡히게 물리
        // 키(code)로도 본다. Mac 은 Cmd 도 받는다(Cmd+[ 의 '뒤로 가기'를 편집기 안에서만 막는다).
        if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
          const dir = event.key === ']' || event.code === 'BracketRight' ? 1
            : event.key === '[' || event.code === 'BracketLeft' ? -1 : 0
          if (dir) {
            event.preventDefault()
            if (ed) indentPara(ed, dir)
            return true
          }
        }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          if (ed && inOPara(st)) { splitPara(ed); event.preventDefault(); return true }
          // 표 안 — 표 뒤 문단으로 빠져나온다(없으면 만든다). 이미 있는 표에서도 쓸 자리를 연다.
          if (ed && inTable(st)) {
            ed.chain().focus().command(({ tr, state, dispatch }) => {
              const pos = paraAfterTable(tr, state.schema)
              if (pos != null && dispatch) tr.setSelection(TextSelection.near(tr.doc.resolve(pos)))
              return true
            }).run()
            event.preventDefault()
            return true
          }
          return false
        }
        // MDMP 태블릿: Enter = 새 단락 (화면 키보드에는 Ctrl 이 없다) · Shift+Enter = 단락 안 줄바꿈
        if (event.key === 'Enter' && event.shiftKey && inOPara(st)) {
          ed?.commands.setHardBreak()
          event.preventDefault()
          return true
        }
        if (event.key === 'Enter' && inOPara(st)) {
          if (ed) splitPara(ed)
          event.preventDefault()
          return true
        }
        if (event.key === 'Backspace') {
          // 단락 맨 앞에서 위가 헤딩이면 — 헤딩을 지우려는 것이니 막는다(고정 5항).
          const { $head, empty } = st.selection
          if (empty && $head.depth === 1 && $head.parent.type.name === 'opara' && $head.parentOffset === 0) {
            const idx = $head.index(0)
            if (idx === 0) return true
            if (st.doc.child(idx - 1).type.name === 'osec') return true
          }
          return false
        }
        return false
      },
    },
  })
  const editorRef = useRef<Editor | null>(null)
  editorRef.current = editor

  // Ctrl+Enter — 커서 자리에서 새 단락 블록(들여쓰기 유지, 새 pid, 슬롯 없음).
  const splitPara = (ed: Editor) =>
    ed.chain().splitBlock({ keepMarks: false })
      .updateAttributes('opara', { pid: `n${Date.now()}`, slot: null })
      .run()

  // Ctrl+]/Ctrl+[ · 도구 막대 내림/올림 — 들여쓰기 ±1. 이전 단락보다 한 단계까지만 들어간다(번호 건너뜀 방지).
  // 부록 문서의 제목 단락은 부첨(2)까지가 끝이고, 본문 단락은 직전 제목 아래에서 본문 깊이
  // (1.→가.→1)…)로 따로 센다 — 제목은 본문을, 본문은 다른 제목 아래 본문을 보지 않는다.
  const indentPara = (ed: Editor, dir: 1 | -1) => {
    const { $head } = ed.state.selection
    if ($head.depth < 1 || $head.node(1).type.name !== 'opara') return
    const cur = Number($head.node(1).attrs.indent) || 0
    const isBody = !sections && !!$head.node(1).attrs.body
    if (dir === -1) {
      if (cur > 0) ed.chain().focus().updateAttributes('opara', { indent: cur - 1 }).run()
      return
    }
    const myIdx = $head.index(0)
    let prevIndent = -1
    ed.state.doc.forEach((node, _offset, index) => {
      if (index >= myIdx) return
      if (node.type.name === 'osec') prevIndent = -1
      else if (node.type.name === 'opara') {
        const nodeBody = !sections && !!node.attrs.body
        if (nodeBody === isBody) prevIndent = Number(node.attrs.indent) || 0
        else if (isBody) prevIndent = -1          // 본문 앞의 제목 — 본문 깊이 리셋
      }
    })
    const next = Math.min(cur + 1, prevIndent + 1, sections || isBody ? MAX_INDENT : 2)
    if (next > cur) ed.chain().focus().updateAttributes('opara', { indent: next }).run()
  }
  // 부록 문서: 커서 단락을 제목(부록·별지·부첨) ↔ 본문으로 전환. 깊이는 0부터 다시.
  const toggleBody = (ed: Editor) => {
    if (sections || !inOPara(ed.state)) return
    const cur = !!ed.state.selection.$head.parent.attrs.body
    ed.chain().focus().updateAttributes('opara', { body: !cur, indent: 0 }).run()
  }

  useEffect(() => {
    if (!editor) return
    registerEditor?.(editor)
    const onTr = () => {
      const t = findTable(editor.state)
      setTableOn(!!t)
      setTableTitle(t ? String(t.attrs.title ?? '') : '')
      const cell = t ? findCell(editor.state) : null
      setCellAlign((cell?.attrs.align as CellAlign | null) ?? 'left')
      setCellValign((cell?.attrs.valign as CellValign | null) ?? 'top')
      setFmt({ bold: editor.isActive('bold'), underline: editor.isActive('underline'), italic: editor.isActive('italic') })
      setBodyOn(!sections && inOPara(editor.state) && !!editor.state.selection.$head.parent.attrs.body)
      const sel = editor.state.selection
      const sym = sel instanceof NodeSelection && sel.node.type.name === 'osym' ? sel.node : null
      setSymSel(!!sym)
      if (sym) {
        setSymSide(sym.attrs.side === 'red' ? 'red' : 'blue')
        setSymEch(String(sym.attrs.echelon))
        setSymBranch(String(sym.attrs.branch))
        setSymAmp(ampAttrsOf(sym.attrs))
        setSymDashed(!!sym.attrs.dashed)
        setSymOpen(true)
        setChOpen(false)
      }
    }
    editor.on('transaction', onTr)
    return () => { editor.off('transaction', onTr); registerEditor?.(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  // 테마 전환 — 캔버스에 구운 단대호 글자색은 CSS 를 못 따라가므로 손으로 다시 그린다.
  useEffect(() => { symRedraws.forEach((fn) => fn()) }, [light])
  // 별지를 새로 찍으면(imageKey) 도면 블록 그림을 다시 받는다.
  useEffect(() => { drawingSyncs.forEach((fn) => fn()) }, [drawing?.imageKey])

  // 외부 교체(모드 전환·스냅샷 복원) 반영 — 우리 손으로 낸 doc(참조 동일)은 건너뛴다.
  useEffect(() => {
    // 조합 중 setContent 는 조합을 끊는다 — 외부 교체는 조합이 아닐 때만.
    if (!editor || editor.view.composing || doc === lastDoc.current) return
    lastDoc.current = doc
    editor.commands.setContent(doc as object)
  }, [doc, editor])

  // 근거 값이 바뀌면 장식만 다시 그린다(빈 meta 트랜잭션 — 문서는 그대로).
  useEffect(() => {
    if (editor && readOnly) editor.view.dispatch(editor.state.tr.setMeta(basisKey, ''))
  }, [basisByPid, missingByPid, editor, readOnly])

  // LLM 인라인 이어쓰기(고스트 + Tab 수락)는 넣지 않는다 — 옛 편집기에서 제안 품질이
  // 실사용에 못 미쳐 제거됐다(운용자 지시 2026-08-14, b63b52fc).

  // 장전 표시는 시간이 지나면 스스로 꺼진다.
  useEffect(() => {
    if (!chordArmed) return
    const t = setTimeout(() => setChordArmed(false), CHORD_MS)
    return () => clearTimeout(t)
  }, [chordArmed])

  // 툴바 — 목업 .oed-toolbar: ⓘ 도움말 · 가/가/가 서식 · 표/부대/도면 · 우측 초기화.
  // 버튼은 mousedown 에서 preventDefault — 에디터 포커스(선택 범위)를 잃지 않게.
  const tb = (props: { title: string; on?: boolean; cls?: string; run: () => void; children: React.ReactNode }) => (
    <button type="button" onMouseDown={(e) => { e.preventDefault(); props.run() }} title={props.title}
      className={`oed-tb${props.cls ? ` ${props.cls}` : ''}${props.on ? ' on' : ''}`}>
      {props.children}
    </button>
  )
  const splitCell = (dir: SplitDir) => {
    const ed = editorRef.current
    const tr = ed && splitCellDir(ed.state, dir)
    if (tr) ed.view.dispatch(tr)
    ed?.commands.focus()
  }
  const setTitle = (t: string) => {
    setTableTitle(t)
    // 커서를 감싸는 표 노드에 직접 건다 — updateAttributes 의 선택 범위 해석에
    // 기대지 않는다(조상 노드는 갱신되지 않는 수가 있다).
    const ed = editorRef.current
    if (!ed) return
    const { $head } = ed.state.selection
    for (let d = $head.depth; d > 0; d--) {
      if ($head.node(d).type.name === 'table') {
        ed.view.dispatch(ed.state.tr.setNodeMarkup($head.before(d), undefined, { ...$head.node(d).attrs, title: t }))
        return
      }
    }
  }
  const symAttrs = () => ({ side: symSide, echelon: symEch, branch: symBranch, ...symAmp, dashed: symDashed })
  const insertSym = () => {
    editorRef.current?.chain().focus().insertContent({ type: 'osym', attrs: symAttrs() }).run()
  }
  // 선택한 부호 고치기 — 노드 선택 위에서 updateAttributes 는 그 부호 하나에만 닿는다.
  const applySym = () => {
    editorRef.current?.chain().focus().updateAttributes('osym', symAttrs()).run()
  }
  const commitSym = () => {
    if (symSel) applySym()
    else insertSym()
    setSymOpen(false)
  }
  const insertChar = (c: string) => {
    editorRef.current?.chain().focus().insertContent({ type: 'text', text: c }).run()
  }
  return (
    <div className={`opord-doc${compact ? ' opord-doc-compact' : ''}`} style={{ position: 'relative' }}>
      {!readOnly && <div className="opord-toolbar">
        <span className="ui-info oed-info" tabIndex={0} aria-label="문단 편집 도움말">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" width="11" height="11"><line x1="12" y1="10.5" x2="12" y2="17" /><line x1="12" y1="6.6" x2="12" y2="6.7" /></svg>
          <span className="ui-tip">
            <span className="tip-row"><b>Tab</b><i>공백 4칸 (표 안에서는 다음 칸)</i></span>
            <span className="tip-row"><b>Shift + Tab</b><i>앞 공백 4칸 지우기 (표 안에서는 이전 칸)</i></span>
            <span className="tip-row"><b>Ctrl + ] / Ctrl + [</b><i>한 단계 내림 / 올림 (번호가 따라옵니다)</i></span>
            <span className="tip-row"><b>Enter</b><i>다음 문단 (표 안에서는 Ctrl + Enter 로 표 뒤 문단)</i></span>
            <span className="tip-row"><b>Shift + Enter</b><i>문단 안 줄바꿈</i></span>
            <span className="tip-row"><b>Ctrl + N, T</b><i>표 만들기</i></span>
            <span className="tip-row"><b>Ctrl + F10</b><i>특수문자 문자표 열기/닫기 (Ctrl + N, S 도 동일)</i></span>
            {!sections && <span className="tip-row"><b>Ctrl + N, B</b><i>본문 단락 ↔ 제목(부록·별지·부첨) 전환</i></span>}
            <span className="tip-row"><b>셀 선택 후 M / S</b><i>셀 병합 / 분할</i></span>
          </span>
        </span>
        <span className="oed-sep" />
        {tb({ title: '굵게 (Ctrl+B)', cls: 'fmt', on: fmt.bold, run: () => editorRef.current?.chain().focus().toggleBold().run(), children: <span className="oed-gl b">가</span> })}
        {tb({ title: '밑줄 (Ctrl+U)', cls: 'fmt', on: fmt.underline, run: () => editorRef.current?.chain().focus().toggleUnderline().run(), children: <span className="oed-gl u">가</span> })}
        {tb({ title: '기울임 (Ctrl+I)', cls: 'fmt', on: fmt.italic, run: () => editorRef.current?.chain().focus().toggleItalic().run(), children: <span className="oed-gl i">가</span> })}
        <span className="oed-sep" />
        {/* 단계 내림/올림 — Tab 이 공백 4칸이 되며(2026-09-28) 들여쓰기의 눈에 보이는 통로 */}
        {tb({ title: '한 단계 내림 (Ctrl+]) — 하위 항목으로, 번호가 따라옵니다', run: () => { const ed = editorRef.current; if (ed) indentPara(ed, 1) }, children: <>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16M11 10h9M11 14h9M4 19h16M4 9l4 3-4 3" /></svg>
          <span className="oed-lbl">내림</span></> })}
        {tb({ title: '한 단계 올림 (Ctrl+[) — 상위 항목으로', run: () => { const ed = editorRef.current; if (ed) indentPara(ed, -1) }, children: <>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16M11 10h9M11 14h9M4 19h16M8 9l-4 3 4 3" /></svg>
          <span className="oed-lbl">올림</span></> })}
        <span className="oed-sep" />
        {tb({ title: '표 삽입 (Ctrl+N, T) — 표 뒤에 이어 쓸 문단이 함께 생깁니다', on: tableOn,
          run: () => { const ed = editorRef.current; if (ed) insertTableBlock(ed) }, children: <>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9.5h18M3 15h18M9.5 9.5V20M15 9.5V20" /></svg>
          <span className="oed-lbl">표</span></> })}
        {tb({ title: '부대 부호 삽입 — 표 셀·본문 어디든', on: symOpen, run: () => { setSymOpen((v) => !v); setChOpen(false) }, children: <>
          <svg viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 19 }}><rect x="3" y="5" width="18" height="12" rx="1" /><path d="M3 5l18 12M21 5L3 17" /></svg>
          <span className="oed-lbl">부대</span></> })}
        {tb({ title: '특수문자 삽입 (Ctrl+F10) — 커서 자리에 넣습니다', on: chOpen, run: () => { setChOpen((v) => !v); setSymOpen(false) }, children: <>
          <span className="oed-gl">※</span>
          <span className="oed-lbl">특문</span></> })}
        {!sections && tb({ title: '본문 단락 ↔ 제목(부록·별지·부첨) 전환 (Ctrl+N, B) — 본문은 1.→가.→1) 로 번호가 붙습니다', on: bodyOn,
          run: () => { const ed = editorRef.current; if (ed) toggleBody(ed) }, children: <>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h16M4 12h10M4 18h13" /></svg>
          <span className="oed-lbl">본문</span></> })}
        {drawing && tb({ title: '도면 삽입 — 커서 자리에 도면 블록을 넣고 편집기를 엽니다', run: () => {
          const id = drawing.newId()
          editorRef.current?.chain().focus().insertContent({ type: 'odrawing', attrs: { sheetId: id, title: '' } }).run()
          drawing.open(id)
        }, children: <>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4L3.5 6.2v13.3L9 17.3l6 2.5 5.5-2.2V4.3L15 6.5z" /><path d="M9 4v13.3M15 6.5V20" /></svg>
          <span className="oed-lbl">도면</span></> })}
        {onReset && (
          <span className="oed-tb-right">
            {tb({ title: '초기화 — 기본 골격으로 되돌립니다', cls: 'oed-tb-reset', run: onReset, children:
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v6h-6" /></svg> })}
          </span>
        )}
      </div>}
      {/* 표 서브 툴바 — 목업 oplan-tablebar. 커서가 표 안일 때만. */}
      {!readOnly && tableOn && (
        <div className="oed-subbar">
          <span className="ui-info oed-info" tabIndex={0} aria-label="표 편집 도움말">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" width="11" height="11"><line x1="12" y1="10.5" x2="12" y2="17" /><line x1="12" y1="6.6" x2="12" y2="6.7" /></svg>
            <span className="ui-tip">셀을 끌어 선택하면 여러 칸을 고를 수 있습니다 — M 병합 · S 병합 해제.
              {/* 「표 제목이 '좌표표'·'고가치표적'·'핵심표적'이면 저장 시 통제수단·IPB 로 연동됩니다.」 는 숨김 —
                  작전계획 도구에서 딸려 온 안내로 이 앱의 교관 · 학생이 알 필요 없다. 연동 동작은 그대로
                  (사용자 2026-12-03 「뭔 소린지도 모르겠는데 왜 여기저기 적혀 있는 거야」). */}
            </span>
          </span>
          <span className="oed-sublabel">표 제목</span>
          <input className="oed-mini" value={tableTitle} placeholder="표 제목" onChange={(e) => setTitle(e.target.value)} />
          <span className="oed-sep" />
          <button type="button" className="oed-btn" title="선택한 셀 병합 (셀 선택 후 M)" onMouseDown={(e) => { e.preventDefault(); editorRef.current?.chain().focus().mergeCells().run() }}>병합</button>
          {/* 셀 나누기(운용자 요청 2026-09-14) — 방향을 고른다. tiptap splitCell(끌어 고른 칸 S)은 병합 해제만. */}
          {([['sideways', '양옆 분할', '커서가 있는 칸을 왼쪽·오른쪽 두 칸으로'], ['stacked', '위아래 분할', '커서가 있는 칸을 위·아래 두 칸으로']] as const).map(([dir, label, what]) => (
            <button key={dir} type="button" className="oed-btn" title={`${what} — 병합한 칸이면 한 칸씩 되돌립니다`}
              onMouseDown={(e) => { e.preventDefault(); splitCell(dir) }}>{label}</button>
          ))}
          <span className="oed-sep" />
          {([
            ['left', '왼쪽 정렬', 'M4 6h16M4 12h10M4 18h16'],
            ['center', '가운데 정렬', 'M4 6h16M7 12h10M4 18h16'],
            ['right', '오른쪽 정렬', 'M4 6h16M10 12h10M4 18h16'],
          ] as const).map(([v, title, d]) => tb({
            title: `${title} — 선택한 칸(끌어 고른 여러 칸 포함)`, cls: 'fmt', on: cellAlign === v,
            run: () => editorRef.current?.chain().focus().setCellAttribute('align', v === 'left' ? null : v).run(),
            children: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={d} /></svg>,
          }))}
          {([
            ['top', '위 정렬', 'M4 4h16M8 9h8M8 13h8'],
            ['middle', '세로 가운데 정렬', 'M4 4h16M8 10h8M8 14h8M4 20h16'],
            ['bottom', '아래 정렬', 'M8 11h8M8 15h8M4 20h16'],
          ] as const).map(([v, title, d]) => tb({
            title: `${title} — 선택한 칸(끌어 고른 여러 칸 포함)`, cls: 'fmt', on: cellValign === v,
            run: () => editorRef.current?.chain().focus().setCellAttribute('valign', v === 'top' ? null : v).run(),
            children: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={d} /></svg>,
          }))}
          <span className="oed-sep" />
          <button type="button" className="oed-btn narrow" title="아래에 행 추가" onMouseDown={(e) => { e.preventDefault(); editorRef.current?.chain().focus().addRowAfter().run() }}>＋행</button>
          <button type="button" className="oed-btn narrow" title="행 삭제" onMouseDown={(e) => { e.preventDefault(); editorRef.current?.chain().focus().deleteRow().run() }}>－행</button>
          <button type="button" className="oed-btn narrow" title="오른쪽에 열 추가" onMouseDown={(e) => { e.preventDefault(); editorRef.current?.chain().focus().addColumnAfter().run() }}>＋열</button>
          <button type="button" className="oed-btn narrow" title="열 삭제" onMouseDown={(e) => { e.preventDefault(); editorRef.current?.chain().focus().deleteColumn().run() }}>－열</button>
          <span className="oed-sep" />
          <button type="button" className="oed-btn-red" title="표 전체 삭제" onMouseDown={(e) => { e.preventDefault(); editorRef.current?.chain().focus().deleteTable().run() }}>표삭제</button>
        </div>
      )}
      {/* 부대 부호 서브 툴바 — 목업 oplan-unitbar */}
      {!readOnly && symOpen && (
        <div className="oed-subbar">
          <span className="ui-info oed-info" tabIndex={0} aria-label="부대 부호 도움말">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" width="11" height="11"><line x1="12" y1="10.5" x2="12" y2="17" /><line x1="12" y1="6.6" x2="12" y2="6.7" /></svg>
            <span className="ui-tip">
              <span className="tip-row"><b>삽입 위치</b><i>본문에서 원하는 위치를 클릭한 뒤 삽입</i></span>
              <span className="tip-row"><b>아군 · 적군</b><i>아군은 사각형, 적군은 마름모 프레임</i></span>
              <span className="tip-row"><b>제대</b><i>부호 위에 분대~군단 표시가 붙습니다</i></span>
              <span className="tip-row"><b>단대호</b><i>왼쪽 위 임무(대기동·본부·155mm 등) · 왼쪽 아래 부대번호 · 위 오른쪽 증강(+)/감편(-) · 아래 오른쪽 상급부대(대대까지) · 아래 비고. 넣은 부호를 클릭하면 고칠 수 있습니다</i></span>
            </span>
          </span>
          <span className="oed-seg">
            <button type="button" className={`oed-chip${symSide === 'blue' ? ' sel-blue' : ''}`} onMouseDown={(e) => { e.preventDefault(); setSymSide('blue') }}>아군</button>
            <button type="button" className={`oed-chip${symSide === 'red' ? ' sel-red' : ''}`} onMouseDown={(e) => { e.preventDefault(); setSymSide('red') }}>적군</button>
          </span>
          <select value={symEch} onChange={(e) => setSymEch(e.target.value)} className="oed-mini">
            {echelonOptions.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
          </select>
          <select value={symBranch} onChange={(e) => setSymBranch(e.target.value)} className="oed-mini">
            {branchOptions.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            {customOptions.length > 0 && (
              <optgroup label="커스텀 부호">
                {customOptions.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
              </optgroup>
            )}
            {/* 본문 부호를 클릭해 올라온 코드가 목록에 없으면(비활성화된 커스텀 등) select 빈칸 방지 */}
            {!branchOptions.some((o) => o.code === symBranch)
              && !customOptions.some((o) => o.code === symBranch)
              && <option value={symBranch}>{symBranch} (미등록)</option>}
          </select>
          <button type="button" className={`oed-chip${symDashed ? ' sel-blue' : ''}`} title="점선 틀 — 계획/추정 부대"
            onMouseDown={(e) => { e.preventDefault(); setSymDashed((v) => !v) }}>점선</button>
          <span className="oed-sep" />
          {([
            ['left_text', '임무', '왼쪽 위 · 임무 (예: 대기동 · 본부 · 155mm)'],
            ['designation', '부대번호', '왼쪽 아래 · 부대번호 (예: 1 = 1중대)'],
            ['reinforced_reduced', '증강(+)/감편(-)', '위 오른쪽 · 증강(+)/감편(-) (예: -1 = 소대 하나 파견)'],
            ['higher_formation', '상급부대', '아래 오른쪽 · 상급부대, 대대까지 (예: 1-1 = 1대대 1중대)'],
            ['note', '비고', '아래 · 비고 한 줄 (예: 철수 후 1대대 전환)'],
          ] as const).map(([k, ph, title]) => (
            <input key={k} className={`oed-mini oed-amp${k === 'note' ? ' oed-amp-note' : ''}`} value={symAmp[k]} placeholder={ph} title={title}
              onChange={(e) => setSymAmp((a) => ({ ...a, [k]: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); commitSym() } }} />
          ))}
          <span className="oed-prev"><SymPreview side={symSide} echelon={symEch} branch={symBranch} amp={symAmp} dashed={symDashed} /></span>
          <button type="button" className="oed-btn primary" onMouseDown={(e) => { e.preventDefault(); commitSym() }}>{symSel ? '적용' : '삽입'}</button>
        </div>
      )}
      {/* 특수문자 서브 툴바 — 누를 때마다 커서 자리에 한 글자. 여러 개 이어 넣도록 열어 둔다. */}
      {!readOnly && chOpen && (
        <div className="oed-subbar">
          <span className="oed-seg">
            {SPECIAL_CHARS.map((g, i) => (
              <button key={g.label} type="button" className={`oed-chip${chGroup === i ? ' sel-blue' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); setChGroup(i) }}>{g.label}</button>
            ))}
          </span>
          <span className="oed-sep" />
          <span className="oed-chars">
            {[...SPECIAL_CHARS[chGroup].chars].map((c) => (
              <button key={c} type="button" className="oed-char" onMouseDown={(e) => { e.preventDefault(); insertChar(c) }}>{c}</button>
            ))}
          </span>
        </div>
      )}
      <EditorContent editor={editor} />
      {chordArmed && <span className="opord-rich-hint">표 만들기: T · 특수문자: S</span>}
    </div>
  )
}
