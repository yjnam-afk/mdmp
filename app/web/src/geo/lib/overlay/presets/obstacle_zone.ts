import type { OverlayShape, ProjectFn, LonLat } from '../types'
import type { PresetDefaults } from './index'
import { drawLabel } from '../labels'

// 장애물 지대: 사용자 정점을 통과하는 닫힌 Catmull-Rom 곡선 윤곽 위에, 바깥으로만
// 돌출하는 가는 가시를 불규칙(크기·간격·폭)하게 얹는다(대령님 확정 형상 2026-07-14).
// seed 고정 랜덤이라 같은 도형은 열 때마다·줌·드래그와 무관하게 항상 같은 모양.
// 표준상 장애물은 아/적 무관 초록색·채움 없음.
const GREEN = '#15803d'

export function createDefault(_points: LonLat[]): PresetDefaults {
  return {
    style: { stroke: GREEN, stroke_width: 2 },
    label: null,
  }
}

function knob(key: string, dflt: number): number {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    const n = raw == null ? NaN : Number(raw)
    return Number.isFinite(n) ? n : dflt
  } catch {
    return dflt
  }
}

// dev 튜닝 노브(localStorage, 새로고침 반영, 기본값=착수안) — 값 확정 후 상수화 예정
const AMP_SCALE = knob('overlay.obstacleZone.ampScale', 1) // 가시 진폭 배율
const SPIKE_COUNT = Math.max(0, Math.min(32, knob('overlay.obstacleZone.spikes', 8))) // 가시 평균 개수

// seed 고정 결정적 랜덤(shape.id 파생, Math.random 미사용)
function fnv1a(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// centripetal Catmull-Rom(Barry–Goldman, α=0.5) — p1→p2 구간을 u∈(0,1)로 보간
type Pt = { x: number; y: number }
function crPoint(p0: Pt, p1: Pt, p2: Pt, p3: Pt, u: number): Pt {
  const dist = (a: Pt, b: Pt) => Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)) || 1e-3
  const t0 = 0
  const t1 = t0 + dist(p0, p1)
  const t2 = t1 + dist(p1, p2)
  const t3 = t2 + dist(p2, p3)
  const t = t1 + (t2 - t1) * u
  const lerpT = (pa: Pt, pb: Pt, ta: number, tb: number): Pt => {
    const w = (tb - t) / (tb - ta), v = (t - ta) / (tb - ta)
    return { x: pa.x * w + pb.x * v, y: pa.y * w + pb.y * v }
  }
  const A1 = lerpT(p0, p1, t0, t1), A2 = lerpT(p1, p2, t1, t2), A3 = lerpT(p2, p3, t2, t3)
  const B1 = lerpT(A1, A2, t0, t2), B2 = lerpT(A2, A3, t1, t3)
  return lerpT(B1, B2, t1, t2)
}

const SAMPLES_PER_SEG = 16 // 곡선 tessellation 밀도(형상은 파라미터 공간 정의라 밀도와 무관)

export function draw(ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn) {
  if (shape.points.length < 3) return
  const pts = shape.points.map(project)
  const n = pts.length

  // 진폭 기준 반경(중심→정점 평균거리, px) — 중심은 라벨 위치로도 사용
  let cx = 0, cy = 0
  for (const p of pts) { cx += p.x; cy += p.y }
  cx /= n; cy /= n
  let R = 0
  for (const p of pts) R += Math.hypot(p.x - cx, p.y - cy)
  R /= n
  if (R <= 0) return

  // 감김 방향(부호 면적)으로 바깥 법선 결정 — 오목 도형에서도 항상 바깥(centroid 내적 판정은 반전 가능)
  let area2 = 0
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n]
    area2 += a.x * b.y - b.x * a.y
  }
  const wind = area2 >= 0 ? 1 : -1

  // 1) 곡선 베이스: 닫힌 Catmull-Rom을 조밀 샘플링(각 구간 시작점은 사용자 정점 그대로 — 정확 통과)
  const base: Pt[] = []
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    for (let k = 0; k < SAMPLES_PER_SEG; k++) {
      base.push(k === 0 ? p1 : crPoint(p0, p1, p2, p3, k / SAMPLES_PER_SEG))
    }
  }
  const M = base.length

  // 누적 호길이(arcs[j] = 샘플 j까지, total = 폐곡선 전체)
  const arcs: number[] = new Array(M)
  arcs[0] = 0
  for (let j = 1; j < M; j++) {
    arcs[j] = arcs[j - 1] + Math.hypot(base[j].x - base[j - 1].x, base[j].y - base[j - 1].y)
  }
  const total = arcs[M - 1] + Math.hypot(base[0].x - base[M - 1].x, base[0].y - base[M - 1].y)
  if (total <= 0) return

  // 2) 가시: 호길이 분율 공간에서 불규칙 간격(평균의 0.5~1.5배)·크기(10~22%R)·폭.
  // 기하와 무관한 분율 패턴이라 정점 드래그 시 가시는 연속적으로 미끄러질 뿐 재셔플되지 않는다.
  const vfs: number[] = [] // 사용자 정점의 호길이 분율 — 가시 배제 구간(정점은 선 위 유지)
  for (let i = 0; i < n; i++) vfs.push(arcs[i * SAMPLES_PER_SEG] / total)
  const spikes: { f: number; amp: number; w: number }[] = []
  if (SPIKE_COUNT > 0) {
    const rng = mulberry32(fnv1a(`${shape.id}:spikes`))
    let f = rng() / SPIKE_COUNT
    while (f < 1 - 0.4 / SPIKE_COUNT) {
      const amp = R * (0.1 + 0.12 * rng()) * AMP_SCALE
      const w = 0.008 + 0.008 * rng() // 밑변 반폭(호길이 분율)
      const nearVertex = vfs.some((v) => {
        const dv = Math.abs(v - f)
        return Math.min(dv, 1 - dv) < w + 0.002
      })
      if (!nearVertex) spikes.push({ f, amp, w })
      f += (0.5 + rng()) / SPIKE_COUNT
    }
  }

  const outwardNormal = (tx: number, ty: number) => {
    const tl = Math.hypot(tx, ty) || 1
    return { nx: (ty / tl) * wind, ny: (-tx / tl) * wind }
  }

  const tipPoint = (s: { f: number; amp: number }) => {
    const target = s.f * total
    let k = 0
    while (k < M - 1 && arcs[k + 1] < target) k++
    const a = base[k], b = base[(k + 1) % M]
    const segLen = ((k + 1) % M === 0 ? total : arcs[k + 1]) - arcs[k]
    const t = segLen > 0 ? (target - arcs[k]) / segLen : 0
    const bx = a.x + (b.x - a.x) * t, by = a.y + (b.y - a.y) * t
    const { nx, ny } = outwardNormal(b.x - a.x, b.y - a.y)
    return { x: bx + nx * s.amp, y: by + ny * s.amp, sharp: true }
  }

  // 3) 링 조립: 곡선 샘플(smooth) 순회, 가시 밑변 창 안 샘플은 스킵하고 tip(sharp) 삽입
  type RingPt = { x: number; y: number; sharp: boolean }
  const ring: RingPt[] = []
  let si = 0
  for (let j = 0; j < M; j++) {
    const fj = arcs[j] / total
    while (si < spikes.length && spikes[si].f <= fj) { ring.push(tipPoint(spikes[si])); si++ }
    if (spikes.some((s) => Math.abs(fj - s.f) < s.w)) continue
    ring.push({ x: base[j].x, y: base[j].y, sharp: false })
  }
  while (si < spikes.length) { ring.push(tipPoint(spikes[si])); si++ }

  // 4) 렌더: smooth 점은 quadratic 제어점(중점 통과, C1 연속)으로 매끈하게, sharp 점만 모서리
  ctx.save()
  ctx.strokeStyle = shape.style?.stroke ?? GREEN
  ctx.lineWidth = shape.style?.stroke_width ?? 2
  ctx.beginPath()
  const N = ring.length
  ctx.moveTo(ring[0].x, ring[0].y)
  for (let i = 1; i <= N; i++) {
    const cur = ring[i % N]
    if (cur.sharp) {
      ctx.lineTo(cur.x, cur.y)
    } else {
      const nxt = ring[(i + 1) % N]
      if (nxt.sharp) ctx.quadraticCurveTo(cur.x, cur.y, nxt.x, nxt.y)
      else ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) / 2, (cur.y + nxt.y) / 2)
    }
  }
  ctx.closePath()
  ctx.stroke()
  ctx.restore()

  if (shape.label) {
    drawLabel(ctx, { x: cx, y: cy }, { ...shape.label, offset: [0, 4] })
  }
}
