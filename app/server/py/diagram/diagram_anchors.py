"""도면 지명 라벨 자동 앵커 — 정합 변환 맞추기

MDMP 이식 — aetem app/services/opord/diagram_anchors.py 에서 _fit_affine · _fit_homography · _apply_h · _residual_m 만 그대로 옮겼다(그 밖 aetem 기반 시설 의존은 없다)."""
from __future__ import annotations

import math

import numpy as np


# 합의 6쌍 이상이면 homography(Hartley 정규화 DLT/SVD), 미만은
# affine LS(잔차 신호 유지 — homography 는 4쌍에서 정확해가 돼 검증력이 없다).


def _fit_affine(pairs: list[dict]) -> np.ndarray | None:
    if len(pairs) < 3:
        return None
    a = np.array([[p["px"], p["py"], 1.0] for p in pairs])
    h = np.zeros((3, 3))
    h[2, 2] = 1.0
    for row, key in ((0, "lng"), (1, "lat")):
        sol, _, rank, _ = np.linalg.lstsq(a, np.array([p[key] for p in pairs], dtype=float), rcond=None)
        if rank < 3:
            return None
        h[row] = sol
    return h


def _norm_t(pts: np.ndarray) -> np.ndarray:
    """Hartley 정규화 행렬 — centroid 평행이동 + 평균거리 √2 스케일."""
    c = pts.mean(axis=0)
    d = np.hypot(*(pts - c).T).mean()
    s = math.sqrt(2) / d if d > 1e-12 else 1.0
    return np.array([[s, 0, -s * c[0]], [0, s, -s * c[1]], [0, 0, 1.0]])


def _fit_homography(pairs: list[dict]) -> np.ndarray | None:
    if len(pairs) < 4:
        return None
    src = np.array([[p["px"], p["py"]] for p in pairs], dtype=float)
    dst = np.array([[p["lng"], p["lat"]] for p in pairs], dtype=float)
    t1, t2 = _norm_t(src), _norm_t(dst)
    sn = (t1 @ np.column_stack([src, np.ones(len(src))]).T).T
    dn = (t2 @ np.column_stack([dst, np.ones(len(dst))]).T).T
    rows = []
    for (x, y, _), (u, v, _) in zip(sn, dn):
        rows.append([-x, -y, -1, 0, 0, 0, u * x, u * y, u])
        rows.append([0, 0, 0, -x, -y, -1, v * x, v * y, v])
    _, _, vt = np.linalg.svd(np.array(rows))
    hn = vt[-1].reshape(3, 3)
    if abs(hn[2, 2]) < 1e-12:
        return None
    h = np.linalg.inv(t2) @ hn @ t1
    return h / h[2, 2]


def _apply_h(h: np.ndarray, px: float, py: float) -> tuple[float, float]:
    v = h @ np.array([px, py, 1.0])
    return float(v[0] / v[2]), float(v[1] / v[2])


def _residual_m(p: dict, h: np.ndarray) -> float:
    lng, lat = _apply_h(h, p["px"], p["py"])
    kx = 111320.0 * math.cos(math.radians(p["lat"]))
    return math.hypot((lng - p["lng"]) * kx, (lat - p["lat"]) * 110540.0)
