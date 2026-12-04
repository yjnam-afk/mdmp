import type maplibregl from 'maplibre-gl'
import { latLonToUtm, utmToLatLon } from './utm'
import { gridStepFor, gridLabel } from './grid'

// UTM km 격자 + 눈금자 띠 — 작전 투명도 편집기(components/overlay/OverlayEditorCanvas)가 그리던 것을 그대로 떼어 낸
// 공용 캔버스 그리기. 도로 관리 화면(pages/AdminRoadClosures)도 같은 격자를 쓴다(운용자 지적 2026-09-15 "오버레이에서
// 쓰는 격자가 있는데 왜 혼자 만드노" — MapLibre 심볼 층으로 따로 만든 판을 버리고 이걸로 통일). 호출자는 지도 위 2D
// 캔버스의 render 콜백에서 clearRect 뒤에 부른다. 3D(pitch≠0)에선 직선이 어긋나므로 호출자가 건너뛴다.
// 플레이어(MergedPlayerV2)의 격자는 눈금자 없는 가벼운 판이라 아직 별도다.

export const RULER_PX = 22
// 카드 안 축소판(chromeless)의 눈금자 — 목업 auron.html 의 `html[data-embed]` 규격
// (띠 22→14 · 글자 9.5→8 · 눈금 11/4→7/3). 좁은 카드에서 22px 띠는 사방으로 44px 을
// 먹어 지도가 그만큼 좁아진다.
export const RULER_MINI_PX = 14

export function drawUtmGrid(ctx: CanvasRenderingContext2D, map: maplibregl.Map, W: number, H: number, chromeless = false): void {
  // 시야 범위는 캔버스 네 귀퉁이를 역투영해 잡는다 — map.getBounds() 는 지형(terrain)이
  // 켜져 있으면 실제 화면보다 훨씬 큰 보수적 범위를 돌려줘 격자 간격이 2km 로 튄다.
  const corners = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => { const ll = map.unproject([x, y]); return latLonToUtm(ll.lat, ll.lng) })
  const sw = { easting: Math.min(...corners.map(c => c.easting)), northing: Math.min(...corners.map(c => c.northing)) }
  const ne = { easting: Math.max(...corners.map(c => c.easting)), northing: Math.max(...corners.map(c => c.northing)) }
  const midN = (sw.northing + ne.northing) / 2, midE = (sw.easting + ne.easting) / 2
  // 위도 클램프: 카메라가 지역에 앉기 전 프레임(월드뷰 등)엔 역투영 UTM 이 폭주해
  // utmToLatLon 이 위도 ±90 밖을 내고 map.project 가 던진다 — 이 예외가 render 루프를
  // 통째로 죽여 지도가 영영 안 그려졌다(간헐 먹통의 실체, 2026-08-31 실측).
  // 위도 클램프는 NaN 을 못 막는다 — 폭주한 UTM 은 utmToLatLon 에서 NaN 이 되고,
  // map.project(NaN) 이 다시 예외를 던진다. 화면 밖 점으로 돌려 그리기만 건너뛴다.
  const OFFSCREEN = { x: -1e4, y: -1e4 }
  const toScreen = (e: number, n: number) => {
    const ll = utmToLatLon(e, n)
    if (!Number.isFinite(ll.lat) || !Number.isFinite(ll.lon)) return OFFSCREEN
    return map.project([ll.lon, Math.max(-89.9, Math.min(89.9, ll.lat))])
  }
  ctx.save()
  // 밝은 지형 타일 위라 흰 반투명 선은 안 보인다(로컬 확인 2026-08-26) — 어두운 선, 10km 선은 굵게.
  // 라벨은 지도 여백처럼 어두운 칩 위에 얹는다(그림자만으론 위쪽 가장자리에서 안 읽힘).
  // 눈금자 띠 — 지도 사방을 두르는 어두운 띠(목업 auron(3) 의 .ov-rul-*). 격자선이 이 띠를
  // 가로지르며 눈금이 되고, 방안 번호는 띠 안에 앉는다. 종전엔 번호마다 칩을 깔았는데,
  // 칩이 지도 위 여기저기 흩어져 어디가 가장자리인지 읽히지 않았다.
  // 규격은 목업 그대로: 두께 22, 바닥 #22252b, 지도 쪽 경계선 #14161a, 글자 #c9ccd2 9.5px.
  // 눈금은 방안선이 지나는 자리에 세운다(목업은 40px 고정 간격이지만, 여기선 실제 격자와
  // 어긋나면 자가 거짓말을 한다) — 길이는 목업의 3단(큰 11 / 중 7 / 작은 4)을 쓴다.
  const RULER = chromeless ? RULER_MINI_PX : RULER_PX
  const rulFont = chromeless ? 8 : 9.5          // 목업 .rul / html[data-embed] .rul
  const rulTick = chromeless ? [7, 3] : [11, 4] // 큰 눈금 · 작은 눈금
  const rulTagT = chromeless ? 8 : 13           // 위쪽 방안 번호 — 띠 아래 변에서 띄우는 값
  const rulTagB = chromeless ? 12 : 18          // 아래쪽 방안 번호 — 띠 위 변에서 띄우는 값
  ctx.fillStyle = '#F2F4F6' // 밝은 띠 (사용자 2026-11-13 「편집기 테두리는 검은색이 안 어울린다」 — 앱의 회색 바탕 · 선 색)
  ctx.fillRect(0, 0, W, RULER); ctx.fillRect(0, H - RULER, W, RULER)
  ctx.fillRect(0, 0, RULER, H); ctx.fillRect(W - RULER, 0, RULER, H)
  ctx.strokeStyle = '#D1D6DB'; ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, RULER + 0.5); ctx.lineTo(W, RULER + 0.5)
  ctx.moveTo(0, H - RULER - 0.5); ctx.lineTo(W, H - RULER - 0.5)
  ctx.moveTo(RULER + 0.5, 0); ctx.lineTo(RULER + 0.5, H)
  ctx.moveTo(W - RULER - 0.5, 0); ctx.lineTo(W - RULER - 0.5, H)
  ctx.stroke()
  // 눈금 한 개 — 지도 쪽 변에서 자란다(목업 background-position 과 같은 방향).
  const tick = (x: number, y: number, side: 't' | 'b' | 'l' | 'r', len: number, alpha: number) => {
    ctx.strokeStyle = `rgba(78,89,104,${alpha})`; ctx.lineWidth = 1
    ctx.beginPath()
    if (side === 't') { ctx.moveTo(Math.round(x) + 0.5, RULER); ctx.lineTo(Math.round(x) + 0.5, RULER - len) }
    else if (side === 'b') { ctx.moveTo(Math.round(x) + 0.5, H - RULER); ctx.lineTo(Math.round(x) + 0.5, H - RULER + len) }
    else if (side === 'l') { ctx.moveTo(RULER, Math.round(y) + 0.5); ctx.lineTo(RULER - len, Math.round(y) + 0.5) }
    else { ctx.moveTo(W - RULER, Math.round(y) + 0.5); ctx.lineTo(W - RULER + len, Math.round(y) + 0.5) }
    ctx.stroke()
  }
  const tag = (text: string, x: number, y: number, align: CanvasTextAlign, bold: boolean) => {
    ctx.font = `${bold ? 'bold ' : ''}${rulFont}px monospace`
    ctx.fillStyle = bold ? '#333D4B' : 'rgba(78,89,104,0.85)'
    ctx.textAlign = align; ctx.fillText(text, align === 'center' ? x : align === 'left' ? x + 3 : x - 3, y)
  }
  // 격자선을 화면 사각형에 클립(Liang-Barsky) — 회전 시 선이 대각선이 되므로
  // "화면 수직/수평선" 가정 대신 두 점 투영 선분을 그대로 자른다.
  const clipToScreen = (p1: { x: number; y: number }, p2: { x: number; y: number }): [{ x: number; y: number }, { x: number; y: number }] | null => {
    const dx = p2.x - p1.x, dy = p2.y - p1.y
    let t0 = 0, t1 = 1
    const clip = (pp: number, q: number): boolean => {
      if (pp === 0) return q >= 0
      const r = q / pp
      if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r } else { if (r < t0) return false; if (r < t1) t1 = r }
      return true
    }
    if (clip(-dx, p1.x) && clip(dx, W - p1.x) && clip(-dy, p1.y) && clip(dy, H - p1.y))
      return [{ x: p1.x + t0 * dx, y: p1.y + t0 * dy }, { x: p1.x + t1 * dx, y: p1.y + t1 * dy }]
    return null
  }
  // 클립 끝점이 놓인 변(상/하/좌/우)에 맞춰 라벨 칩 배치 — 회전하면 같은 easting 선도
  // 임의의 변으로 나가므로 "위아래=동거리, 좌우=북거리" 고정 배치를 버린다.
  // MDMP: 눈금 글자는 모아 두었다가 끝에 놓는다 — 굵은 (1km) 글자 먼저, 이미 놓인 글자와 겹치거나 모서리 (다른 띠) 에 걸리면
  // 건너뛴다 (세로 태블릿에서 「965 · 262」 「95 · 946」 이 겹쳤다 — 2026-10-30)
  type Pend = { text: string; x: number; y: number; align: CanvasTextAlign; bold: boolean; side: 't' | 'b' | 'l' | 'r' }
  const pend: Pend[] = []
  // axis: 'e' 동거리 선 (세로선) · 'n' 북거리 선 (가로선). 지도를 돌리지 않았을 때 (격자가 화면과 20° 안으로 나란할 때) 는 군용 지도처럼
  //   동거리 숫자는 위 · 아래 변에만, 북거리 숫자는 좌 · 우 변에만 놓는다 — 격자 수렴각 때문에 모서리 가까운 세로선이 옆 변으로 나가면서
  //   북거리 눈금 줄 (64 · 63 · 62) 사이에 동거리 숫자 (40) 가 끼어 찍혔다 (문제지 지형분석 지도 검수 2026-12-03). 돌린 지도에서는 전처럼 선이 나가는 변에 놓는다
  let aligned = false
  const edgeTag = (text: string, pt: { x: number; y: number }, bold: boolean, axis?: 'e' | 'n') => {
    const eps = 1.5
    if (aligned && axis) {
      const horiz = pt.y <= eps || pt.y >= H - eps
      if (axis === 'e' ? !horiz : horiz) return
    }
    const len = bold ? rulTick[0] : rulTick[1], alpha = bold ? 0.62 : 0.26
    if (pt.y <= eps) { tick(pt.x, 0, 't', len, alpha); pend.push({ text, x: pt.x, y: RULER - rulTagT, align: 'center', bold, side: 't' }) }
    else if (pt.y >= H - eps) { tick(pt.x, 0, 'b', len, alpha); pend.push({ text, x: pt.x, y: H - RULER + rulTagB, align: 'center', bold, side: 'b' }) }
    else if (pt.x <= eps) { tick(0, pt.y, 'l', len, alpha); pend.push({ text, x: 1, y: pt.y - 5, align: 'left', bold, side: 'l' }) }
    else if (pt.x >= W - eps) { tick(0, pt.y, 'r', len, alpha); pend.push({ text, x: W - 1, y: pt.y - 5, align: 'right', bold, side: 'r' }) }
    // 화면 안쪽에서 끝나면(투영 범위 가장자리) 라벨 생략
  }
  const flushTags = () => {
    const placed: { side: string; a: number; b: number }[] = []
    const GAP = 3
    for (const p of [...pend.filter((q) => q.bold), ...pend.filter((q) => !q.bold)]) {
      ctx.font = `${p.bold ? 'bold ' : ''}${rulFont}px monospace`
      const w = ctx.measureText(p.text).width
      // 띠를 따라 차지하는 구간 (위 · 아래 띠: 가로, 좌 · 우 띠: 세로)
      const horiz = p.side === 't' || p.side === 'b'
      const a = horiz ? p.x - w / 2 : p.y - rulFont, b = horiz ? p.x + w / 2 : p.y + 1
      // 모서리 (두 띠가 만나는 칸) 에 걸리면 생략
      if (horiz ? (a < RULER + 2 || b > W - RULER - 2) : (a < RULER + 2 || b > H - RULER - 2)) continue
      if (placed.some((q) => q.side === p.side && a < q.b + GAP && b > q.a - GAP)) continue
      placed.push({ side: p.side, a, b })
      tag(p.text, p.x, p.y, p.align, p.bold)
    }
  }
  const gridSeg = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
  }
  const rangeE = ne.easting - sw.easting, rangeN = ne.northing - sw.northing
  // 간격은 화면상 1km 칸 크기(CSS px) 기준 — 군용 지도처럼 1km 칸이 읽히는 한(≥40px) 1km 를
  // 유지하고, 그보다 줌아웃했을 때만 2/5/10km 로 폴백. 확대하면 500/200/100m 보조 격자를
  // 1km 칸 안에 추가(운용자 요청 2026-08-26). 보조선 라벨은 km 두 자리 + 소수(예: 25.3).
  // px/km 는 실측(1km 떨어진 두 점의 화면 거리) — 외접 bbox 폭 나눗셈은 회전 시 부풀어 간격이 튄다.
  const pxA = toScreen(midE, midN), pxB = toScreen(midE + 1000, midN)
  const pxPerKm = Math.hypot(pxB.x - pxA.x, pxB.y - pxA.y) || 1
  { const deg = Math.abs(Math.atan2(pxB.y - pxA.y, pxB.x - pxA.x)) * 180 / Math.PI; aligned = deg < 20 }
  const step = pxPerKm >= 40 ? 1000 : gridStepFor(rangeE, rangeN)
  // 축당 격자선 상한. 줌이 튀는 프레임에선 귀퉁이 역투영이 폭주해 범위가 수천 km 로
  // 잡히는데, 그때 1km 격자를 곧이곧대로 돌면 한 축에 수십만 줄 → 프레임 하나가 몇 초씩
  // 걸려 지도가 멈춘 것처럼 보인다(운용자 보고 2026-09-02 "스크롤 튀면 멈춤").
  // 정상 화면은 축당 최대 수십 줄이라 이 상한에 절대 안 걸린다.
  const MAX_LINES = 200
  const fine = step !== 1000 ? 0 : pxPerKm >= 300 ? 100 : pxPerKm >= 120 ? 200 : pxPerKm >= 70 ? 500 : 0
  if (fine) {
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 0.5
    // MGRS 관례: 소수점 대신 자릿수 확장 — 100m 정밀도 3자리(97km+200m → 972).
    const fineLabel = (m: number) => `${gridLabel(Math.floor(m / 1000) * 1000)}${Math.round((m % 1000) / 100)}`
    // 보조선 라벨은 선 간격이 넉넉할 때만(≥36px) — 아니면 가장자리가 숫자 띠로 메워진다.
    const labelFine = pxPerKm * fine / 1000 >= 36
    for (let e = Math.ceil(sw.easting / fine) * fine, i = 0; e <= ne.easting && i < MAX_LINES; e += fine, i++) {
      if (e % 1000 === 0) continue
      const seg = clipToScreen(toScreen(e, sw.northing), toScreen(e, ne.northing))
      if (!seg) continue
      gridSeg(seg[0], seg[1])
      if (labelFine) { edgeTag(fineLabel(e), seg[0], false, 'e'); edgeTag(fineLabel(e), seg[1], false, 'e') }
    }
    for (let n = Math.ceil(sw.northing / fine) * fine, i = 0; n <= ne.northing && i < MAX_LINES; n += fine, i++) {
      if (n % 1000 === 0) continue
      const seg = clipToScreen(toScreen(sw.easting, n), toScreen(ne.easting, n))
      if (!seg) continue
      gridSeg(seg[0], seg[1])
      if (labelFine) { edgeTag(fineLabel(n), seg[0], false, 'n'); edgeTag(fineLabel(n), seg[1], false, 'n') }
    }
  }
  const line = (major: boolean) => { ctx.strokeStyle = major ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.4)'; ctx.lineWidth = major ? 1.6 : 0.8 }
  for (let e = Math.ceil(sw.easting / step) * step, i = 0; e <= ne.easting && i < MAX_LINES; e += step, i++) {
    const seg = clipToScreen(toScreen(e, sw.northing), toScreen(e, ne.northing))
    if (!seg) continue
    line(e % 10000 === 0)
    gridSeg(seg[0], seg[1])
    edgeTag(gridLabel(e), seg[0], true, 'e'); edgeTag(gridLabel(e), seg[1], true, 'e')
  }
  for (let n = Math.ceil(sw.northing / step) * step, i = 0; n <= ne.northing && i < MAX_LINES; n += step, i++) {
    const seg = clipToScreen(toScreen(sw.easting, n), toScreen(ne.easting, n))
    if (!seg) continue
    line(n % 10000 === 0)
    gridSeg(seg[0], seg[1])
    edgeTag(gridLabel(n), seg[0], true, 'n'); edgeTag(gridLabel(n), seg[1], true, 'n')
  }
  flushTags()
  ctx.restore()
}
