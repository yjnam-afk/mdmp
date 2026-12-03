// 도구 섬네일 — 도구 팔레트와 보관함이 같이 쓴다. 프리셋은 지도 렌더와 같은 드로어
// (PRESET_DRAW), 부대부호는 지도와 같은 진입점(drawMilitarySymbol)을 작은 캔버스에 재사용한다.
// 합성 점을 "가상 픽셀 좌표"로 주고 project 를 항등 함수로 두면 지도 없이 그려진다.

import { useEffect, useRef } from 'react'
import { PRESET_META, PRESET_DRAW, PRESET_CREATE_DEFAULT } from '@geo/lib/overlay/presets'
import { drawMilitarySymbol } from '@geo/lib/editor/symbols'
import { renderOverlay } from '@geo/lib/overlay/render'
import { buildSidc, buildShape, type PrimitiveTool } from '@geo/store/overlayEditor'
import type { PresetId, OverlayShape, LonLat } from '@geo/lib/overlay/types'
import { TOOL_ICON, type IconId } from './toolIcons'

export const THUMB_W = 138        // 팔레트 카드 내폭(140 - 테두리 2) — 폭을 안 주면 이 값
export const THUMB_H = 40         // 목업 .tool-th svg 높이
const THUMB_SCALE = 0.65          // 가상 좌표 → 표시 픽셀 축소율 (라벨 글꼴도 함께 축소)
// 밝은 칸 위에 어두운 획으로 그린다 — 칸 바탕은 CSS(.ov-tool-th)가 준다 (사용자 2026-12-03 「배경이 검은색이라 별로」 — 전엔 어두운 칸 · 흰 획).
const INK = '#191F28'

// 점 개수 규칙(1점=중앙, 2점=가로선, 3점+=사각 루프)이 안 맞는 프리셋만 명시 오버라이드.
function thumbPoints(pid: PresetId, vw: number, vh: number): LonLat[] {
  const cx = vw / 2
  const cy = vh / 2
  const overrides: Partial<Record<PresetId, LonLat[]>> = {
    obj: [[cx, cy], [cx + 28, cy]],            // 중심+가장자리(장축) — 가로선이면 화면 밖 타원
    nai: [[cx, cy], [cx + 28, cy]],            // 중심+가장자리(반지름)
    tai: [[cx, cy], [cx + 28, cy]],            // 중심+가장자리(반지름)
    decisive_point: [[cx - 60, cy - 20], [cx + 60, cy - 20], [cx + 60, cy + 20], [cx - 60, cy + 20]],
    contain: [[cx - 28, cy], [cx + 28, cy]],   // 두 점=반원 지름 — 전폭이면 반원이 캔버스를 벗어남
    encirclement: [[cx, cy], [cx + 16, cy]],   // 중심+반지름 — 가로선이면 원이 캔버스를 벗어남
    destroy: [[cx, cy], [cx + 12, cy - 12]],   // 중심+팔 끝 — X 가 칸 안에 들어오게
    bp: [[cx - 60, cy + 22], [cx - 60, cy - 18], [cx + 60, cy - 18], [cx + 60, cy + 22]], // 아래가 열린 진지
    pl: [[34, cy], [vw - 34, cy]],             // 양 끝 라벨("통제선")이 가장자리에서 잘리지 않게 여유
    route: [[26, cy], [vw - 26, cy]],          // 양 끝 SP/RP 라벨 여유
    obstacle_lane: [[cx - 55, cy], [cx + 55, cy]],   // 통로 폭(0.4L)이 칸 높이 안에
    obstacle_group: [[cx - 45, cy], [cx + 45, cy]],  // 차단 수직선(0.6L)이 칸 높이 안에
  }
  const o = overrides[pid]
  if (o) return o
  const meta = PRESET_META[pid]
  if (meta.maxPoints === 1) return [[cx, cy]]
  if (meta.minPoints <= 2) return [[16, cy], [vw - 16, cy]]
  return [[18, 14], [vw - 18, 14], [vw - 18, vh - 14], [18, vh - 14]]
}

function canvasStyle(w: number, h: number = THUMB_H): React.CSSProperties {
  return { width: w, height: h, display: 'block', flexShrink: 0 }
}

// 프리셋이 아닌 도형(선·화살표·부대…)의 썸네일 — 도구 아이콘을 키워 쓴다. 아이콘 표에 없는
// 서랍 전용 도구(공격축선·공격 전진축·경계선)는 지도 드로어로 그린다 — 종전엔 빈 svg 가 나와
// 서랍 카드 그림칸이 비었다(운용자 보고 2026-09-11).
export function ToolIconThumb({ id, height = 56, width = THUMB_W }: { id: IconId; height?: number; width?: number }) {
  if (!TOOL_ICON[id]) return <PrimitiveThumb tool={id as PrimitiveTool} width={width} height={Math.min(height, THUMB_H)} />
  return (
    <svg viewBox="0 0 24 24" width={height} height={height} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
      {TOOL_ICON[id]}
    </svg>
  )
}

// 도구 기본 도형(buildShape)을 가로선 두 점으로 만들어 지도와 같은 드로어(renderOverlay)로 그린다.
// 꼬리 갈매기·촉이 캔버스 밖으로 나가지 않게 양끝을 넉넉히 띄운다.
function PrimitiveThumb({ tool, width, height }: { tool: PrimitiveTool; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = window.devicePixelRatio || 1
    cv.width = width * dpr
    cv.height = height * dpr
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr * THUMB_SCALE, 0, 0, dpr * THUMB_SCALE, 0, 0)
    const vw = width / THUMB_SCALE, vh = height / THUMB_SCALE
    const base = buildShape(tool, [[34, vh / 2], [vw - 18, vh / 2]])
    if (!base) return
    const shape = { ...base, id: `thumb:${tool}`, style: { ...base.style, stroke: INK } } as OverlayShape
    try {
      renderOverlay(ctx, { overlay_id: 'thumb', shapes: [shape] }, p => ({ x: p[0], y: p[1] }))
    } catch { /* 섬네일 실패는 치명이 아님 */ }
  }, [tool, width, height])
  return <canvas ref={ref} style={canvasStyle(width, height)} />
}

export function PresetThumb({ pid, width = THUMB_W, height = THUMB_H }: { pid: PresetId; width?: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = window.devicePixelRatio || 1
    cv.width = width * dpr
    cv.height = height * dpr
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr * THUMB_SCALE, 0, 0, dpr * THUMB_SCALE, 0, 0)
    const points = thumbPoints(pid, width / THUMB_SCALE, height / THUMB_SCALE)
    const base = PRESET_CREATE_DEFAULT[pid](points)
    const shape = {
      id: `thumb:${pid}`, type: 'preset', preset_id: pid, points, ...base,
      style: { ...base.style, stroke: INK },
      ...(base.label ? { label: { ...base.label, color: INK } } : {}),
    } as OverlayShape
    try {
      PRESET_DRAW[pid](ctx, shape, p => ({ x: p[0], y: p[1] }))
    } catch { /* 섬네일 실패는 치명이 아님 — 라벨 텍스트만 남긴다 */ }
  }, [pid, width, height])
  return <canvas ref={ref} style={canvasStyle(width, height)} />
}

// side = 지금 놓일 피아 (사용자 2026-12-03 「적방책 때 왜 아군 아이콘만 나와? 근데 누르면 적군 아이콘」 — 미리보기가 'blue' 고정이었다)
export function UnitThumb({ code, width = THUMB_W, side = 'blue' }: { code: string; width?: number; side?: 'blue' | 'red' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = window.devicePixelRatio || 1
    cv.width = width * dpr
    cv.height = THUMB_H * dpr
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, THUMB_H)
    drawMilitarySymbol(ctx, width / 2, THUMB_H / 2 + 2, side === 'red' ? 20 : 24, side, buildSidc(side, '16', code), 'normal') // 적 마름모는 세로로 커서 조금 작게
  }, [code, width, side])
  return <canvas ref={ref} style={canvasStyle(width)} />
}
