export function calcGridStep(range: number) {
  if (range <= 0) return 1000
  const target = range / 8
  const mag = Math.pow(10, Math.floor(Math.log10(target)))
  const norm = target / mag
  if (norm < 2) return mag
  if (norm < 5) return 2 * mag
  return 5 * mag
}

// 군용 격자: 줌인 시 1km 고정 방안, 줌아웃 시에만 2/5/10km 로 폴백.
export function gridStep(range: number) {
  return Math.max(1000, calcGridStep(range))
}

// 군용 격자는 정방(1km×1km) — 등각 지도에선 가로·세로 간격이 같아야 한다.
// E·N range 로 step 을 따로 뽑으면 화면 종횡비가 버킷 경계를 가를 때 한 축이 2배
// 촘촘해져 "위도가 겹쳐" 보이므로, 더 큰 range 기준 단일 step 으로 통일한다.
export function gridStepFor(rangeE: number, rangeN: number) {
  return gridStep(Math.max(rangeE, rangeN))
}

// 선분을 화면 사각형(0..W, 0..H)에 자른다(Liang-Barsky). 지도가 회전하면 격자선이 대각선이
// 되므로 "화면 수직/수평선" 가정 대신 두 점 투영 선분을 그대로 자른다. 화면을 안 지나면 null.
type Pt = { x: number; y: number }
export function clipSegToRect(p1: Pt, p2: Pt, W: number, H: number): [Pt, Pt] | null {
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

// MGRS 군사지도 컨벤션: 격자선 라벨은 km 주요숫자 2자리.
// (상위 자리·100km 방안은 zone+방안부호 52SDG 가 담당하므로 km 두 자리만 표기)
export function gridLabel(meters: number) {
  const km = Math.round(meters / 1000)
  return String(((km % 100) + 100) % 100).padStart(2, '0')
}
