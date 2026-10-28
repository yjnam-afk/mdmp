"""도면 부호 클러스터 제대·병과 판독 — 픽셀 연결성분

MDMP 이식 — aetem app/services/opord/diagram_classify.py 에서 _components · count_echelon_marks(규모 CV 카운트 — task_org_read 가 쓴다)만 그대로 옮겼다(그 밖 aetem 기반 시설 의존은 없다)."""
from __future__ import annotations

from collections import deque

import numpy as np


def _components(mask: np.ndarray) -> list[tuple[int, int, int, int, int]]:
    """픽셀 8-연결성분 (x0,y0,x1,y1,npix) — 띠가 ~20×30px 로 작아 BFS 로 충분."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    out = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not seen[y, x]:
                q = deque([(y, x)])
                seen[y, x] = True
                ys, xs = [], []
                while q:
                    cy, cx = q.popleft()
                    ys.append(cy)
                    xs.append(cx)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                                seen[ny, nx] = True
                                q.append((ny, nx))
                out.append((min(xs), min(ys), max(xs) + 1, max(ys) + 1, len(ys)))
    return out


# ── 규모(제대) CV 카운트 ───────────────────────────────────────────────────────
# 부호 위 띠에서 어두운 획 성분을 센다. 규칙(실물 도면으로 캘리브레이션, 전부 칩 크기 비례):
#   띠 = 칩 위 0.6×높이, 가로는 [10%, 78%] — 오른쪽 부대번호 텍스트("12" 등) 배제
#   임계 = 띠 밝기 중앙값 - 25 (적응형 — 바탕지도 톤 무관)
#   제외 = 띠 바닥에 닿는 성분(부호 꼭짓점 프레임) · 가로로 긴 성분(도로·작도선) · 미세 노이즈
#   막대(세로 길쭉) n개 → I=중대/II=대대/III=연대 · 점(정방형) n개 → ●=분대/●●=반/●●●=소대
#   막대·점 혼재 또는 0/4개 이상 → 미판정(None) — 억지 판정 금지
_BAND_H_F = 0.6
_BAND_X0_F, _BAND_X1_F = 0.10, 0.22
_THR_DELTA, _THR_MIN = 25.0, 30.0
_MIN_NPIX = 5
_BAR_MIN_H_F, _BAR_ASPECT = 0.14, 1.3
_DOT_MAX_ASPECT, _DOT_MAX_H_F = 1.8, 0.4
_WIDE_F = 0.55
_BAR_CODES = {1: "15", 2: "16", 3: "17"}
_DOT_CODES = {1: "12", 2: "13", 3: "14"}


def count_echelon_marks(gray: np.ndarray, bbox: list[int]) -> str | None:
    """칩 1개의 규모 표시 카운트 → 제대 코드 또는 None(미판정)."""
    x0, y0, x1, y1 = bbox
    ch, cw = y1 - y0, x1 - x0
    bx0, bx1 = x0 + int(cw * _BAND_X0_F), x1 - int(cw * _BAND_X1_F)
    band = gray[max(0, y0 - int(ch * _BAND_H_F)):y0, bx0:bx1]
    if band.size < 12:
        return None
    thr = max(_THR_MIN, float(np.median(band)) - _THR_DELTA)
    dark = band < thr
    height = band.shape[0]
    min_bar_h = max(3, round(ch * _BAR_MIN_H_F))
    bars = dots = 0
    for cx0, cy0, cx1, cy1, npx in _components(dark):
        w_, h_ = cx1 - cx0, cy1 - cy0
        if npx < _MIN_NPIX:
            continue
        if cy1 >= height:                 # 띠 바닥에 닿음 = 원칙상 부호 꼭짓점(프레임) — 제외.
            # 예외: 좁은 단일 세로획은 '프레임에 붙은 막대'(실측: I 가 꼭짓점과 맞닿아
            # 통째로 잘리던 케이스) — 폭까지 좁아야 병합된 II 쌍(넓음)과 구분된다.
            # 문턱 1.6/0.25 는 굵은 획 실측(img_2, w5·ratio1.8) 포함하되 꼭짓점(ratio~0.6)
            # 과 병합 II 쌍(w≥0.3cw)에는 여유가 크다.
            if h_ / max(1, w_) >= 1.6 and h_ >= min_bar_h and w_ <= cw * 0.25:
                bars += 1
            continue
        if w_ > cw * _WIDE_F:             # 가로로 긴 성분 = 도로·작도선
            continue
        if h_ >= min_bar_h and h_ / max(1, w_) >= _BAR_ASPECT:
            bars += 1
        elif max(h_, w_) / max(1, min(h_, w_)) <= _DOT_MAX_ASPECT and 3 <= h_ <= ch * _DOT_MAX_H_F:
            dots += 1
    if bars and dots:
        return None
    if bars:
        return _BAR_CODES.get(bars)
    if dots:
        return _DOT_CODES.get(dots)
    return None
