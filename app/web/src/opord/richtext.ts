// 리치텍스트(TipTap JSON) ↔ 평문 변환 — OPLAN 직접 작성 편집기의 저장 계약.
// 정본은 두 벌이다: bodyRich(편집기 재현용 JSON)와 body(평문). 파이프라인(임무분석·IPB)은
// 종전대로 body 평문만 읽으므로, 여기 변환이 "문단=1줄"을 보존해야 예하부대 과업의
// 첫 줄=부대명 규칙(subordinateTasks)이 산다.
// TipTap 의 generateJSON/generateHTML 은 DOMParser 가 필요해 node 환경(vitest)에서 못 쓴다 —
// 그래서 순수 JSON 워커로 직접 구현한다.

// @tiptap/core 의 JSONContent 와 구조 호환(런타임 의존 없음 — 테스트가 TipTap 을 안 끈다).
export type RichNode = {
  type?: string
  text?: string
  content?: RichNode[]
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

// 평문 → doc. 줄마다 paragraph 하나 — Enter(새 문단)로 친 줄바꿈과 같은 모양이라
// 구버전 저장본(body 만 있음)을 편집기에 그대로 올린다.
export function plainToDoc(text: string): RichNode {
  const lines = (text ?? '').split('\n')
  return {
    type: 'doc',
    content: lines.map((ln) => (ln ? { type: 'paragraph', content: [{ type: 'text', text: ln }] } : { type: 'paragraph' })),
  }
}

// 인라인 내용 → 한 줄(문단 내부). hardBreak(Shift+Enter)도 줄로 센다.
function inlineText(nodes: RichNode[] | undefined): string {
  return (nodes ?? []).map((n) => {
    if (n.type === 'text') return n.text ?? ''
    if (n.type === 'hardBreak') return '\n'
    return inlineText(n.content)
  }).join('')
}

// 블록 목록 → 줄 목록. 표는 행마다 1줄, 셀은 " | " 연결 — lines() 분해(협조지시 등
// 줄=항목 규칙)와 충돌하지 않게 표 1행 = 항목 1개로 나간다. 서식(굵게 등)은 평문에서 버린다.
function blockLines(nodes: RichNode[] | undefined): string[] {
  const out: string[] = []
  for (const n of nodes ?? []) {
    switch (n.type) {
      case 'paragraph':
      case 'heading':
        out.push(...inlineText(n.content).split('\n'))
        break
      case 'table':
        for (const row of n.content ?? []) {
          const cells = (row.content ?? []).map((cell) => blockLines(cell.content).join(' ').trim())
          out.push(cells.join(' | '))
        }
        break
      default:
        // 목록·인용 등 그 밖의 블록 — 하위 문단을 줄로 편다.
        if (n.content) out.push(...blockLines(n.content))
        else if (n.text) out.push(n.text)
    }
  }
  return out
}

export function docToPlain(doc: RichNode | undefined | null): string {
  if (!doc) return ''
  // 끝의 빈 문단(커서 자리)만 걷어낸다 — 중간 빈 줄은 운용자가 띄운 것이라 보존.
  const lines = blockLines(doc.content)
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  return lines.join('\n')
}

export const isDocEmpty = (doc: RichNode | undefined | null): boolean => !docToPlain(doc).trim()
