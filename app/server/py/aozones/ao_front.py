"""작전지역 앞변(전단선)·정면 변 기하 — `opord/blue_placement.py` 에서 옮겨 온 순수 기하(FP-013 W8a).

DB 를 import 하지 않는 자리에 둔 이유: 시간지대선 계산(지형 계산 서버 `terrain_engine/time_phase.py`)과
차량 → 도보 접근로 라우터가 같은 함수를 쓴다. `blue_placement` 는 이 이름들을 계속 내보낸다(호출처 무변경).
"""
from __future__ import annotations

import math

_MPD_LAT = 110_540.0   # 위도 1도 ≈ 110.54km (coa/engine 과 동일 상수)


def _projector(ring: list):
    """AO 중심 기준 로컬 등거투영(equirectangular) — (lng,lat)↔meter 왕복 람다."""
    lat0 = sum(p[1] for p in ring) / len(ring)
    lon0 = sum(p[0] for p in ring) / len(ring)
    mx = 111_320.0 * math.cos(math.radians(lat0))

    def fwd(lng, lat):
        return ((lng - lon0) * mx, (lat - lat0) * _MPD_LAT)

    def inv(x, y):
        return (lon0 + x / mx, lat0 + y / _MPD_LAT)

    return fwd, inv


_FRONT_ACROSS_COS = math.cos(math.radians(45.0))   # 변이 축선과 이 각도보다 나란하면 측방 지경선 (coa 라우터에서 이관 2026-09-15 — 시간지대선·하이브리드 접근로 공용)


def _front_segments(chain: list, axis_lonlat: list) -> list[list]:
    """AO 적측 체인 → 실제 정면 변만(축선을 **가로지르는** 변). 없으면 체인 그대로.

    `_feba_of` 는 좌우 극단 정점 사이 체인을 통째로 준다. 축선에 비스듬한 AO 는 극단 정점이
    대각 모서리라 그 체인에 **측방 지경선 변**이 딸려 온다(s_inje_4 실측: 서쪽 변 + 남쪽 변).
    측방 변을 H선 소스로 넣으면 적이 옆구리에서도 들어오는 장이 된다 — 축선과 나란한 변은
    뺀다. 연속으로 살아남은 변은 한 폴리라인으로 잇는다.
    """
    (x0, y0), (x1, y1) = axis_lonlat[0], axis_lonlat[-1]
    kx = 111_320.0 * math.cos(math.radians((y0 + y1) / 2))
    ux, uy = (x1 - x0) * kx, (y1 - y0) * 110_540.0
    n = math.hypot(ux, uy)
    if n == 0:
        return [chain]
    ux, uy = ux / n, uy / n
    out: list[list] = []
    cur: list = []
    for p, q in zip(chain, chain[1:]):
        dx, dy = (q[0] - p[0]) * kx, (q[1] - p[1]) * 110_540.0
        d = math.hypot(dx, dy)
        across = d > 0 and abs(dx * ux + dy * uy) / d <= _FRONT_ACROSS_COS
        if across:
            if not cur:
                cur = [list(p)]
            cur.append(list(q))
        elif cur:
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return out or [chain]


def _feba_of(ao_ring: list, axis: list) -> dict:
    """전단선 = 적 예상 접근 방향을 마주한 작전지역 경계 체인 자체(운용자 정의 2026-07-13).

    접근축으로 AO 를 (종심 s, 정면 t)로 분해해, 정면축(t) 양 극단 정점 사이의 두 경계 체인
    중 종심(s) 평균이 작은(적 쪽) 체인을 취한다. 동률 t 는 s 가 작은(전방) 정점 우선 —
    직사각형 AO 의 앞모서리 2점이 정확히 잡힌다. s/t 는 상대 비교만 쓰므로 기준점 불요(순수 기하).
    """
    fwd, inv = _projector(ao_ring)
    ring_m = [fwd(px, py) for px, py in ao_ring]
    (ax0, ay0), (ax1, ay1) = fwd(*axis[0]), fwd(*axis[-1])
    ux, uy = ax1 - ax0, ay1 - ay0
    un = math.hypot(ux, uy) or 1.0
    ux, uy = ux / un, uy / un                 # 종심축(적 진행 방향)
    vx, vy = -uy, ux                          # 정면축(좌우)
    ss = [x * ux + y * uy for x, y in ring_m]
    ts = [x * vx + y * vy for x, y in ring_m]
    n = len(ring_m)
    i_lo = min(range(n), key=lambda i: (ts[i], ss[i]))
    i_hi = max(range(n), key=lambda i: (ts[i], -ss[i]))
    chain_a = [(i_lo + k) % n for k in range((i_hi - i_lo) % n + 1)]
    chain_b = [(i_hi + k) % n for k in range((i_lo - i_hi) % n + 1)]

    def _mean_s(ch: list[int]) -> float:
        return sum(ss[i] for i in ch) / len(ch)

    front = chain_a if _mean_s(chain_a) <= _mean_s(chain_b) else list(reversed(chain_b))
    return {"type": "LineString", "coordinates": [list(inv(*ring_m[i])) for i in front]}
