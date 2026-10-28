"""OPORD 도면(예상도 캡처 래스터) 부호 칩 추출 — 색분할 위치추출 + 형상 클러스터링.

opord_overlay_import.md §2 파이프라인의 정식 이식 (PoC: opord_overlay_import_assets/
extract_chips.py·match_chips.py, 실물 여단 명령서 36/36 클러스터 검증, 2026-07-03).
전자동 인식이 아니라 L3 pre-fill: CV는 위치(칩)와 동일형 그룹(클러스터)까지만 —
명명·확정은 운용자(또는 후속 SIDC 카탈로그 매칭) 몫이다.

  (MDMP 이식: placed_raster(PDF 쪽 래스터 꺼내기)는 빼고 칩 추출만 — 입력이 별지 그림 파일이다.)
  extract_symbol_chips(image_bytes, kind) → {width, height, chips[], clusters[]}
      chips: {id, cx, cy, bbox, cluster} (픽셀 좌표) — 지도 좌표 변환은 diagram_seed 가 한다.

순수 numpy+PIL (cv2 불필요). aetem app/services/opord/diagram.py 이식.
"""
from __future__ import annotations

import io
from collections import deque

import numpy as np
from PIL import Image

_CELL = 8            # 코스 그리드 셀(px) — 연결성분은 bbox 용도라 이 해상도면 충분
_MIN_W, _MAX_W = 14, 140   # 부호 bbox 크기 창 — 미만=노이즈/글자, 초과=작도 선형
_MIN_H, _MAX_H = 10, 140
_MIN_NPIX = 120            # 최소 채움 픽셀
_MIN_SOLIDITY = 0.25       # 채움비 — 가는 획(작도 선)은 탈락
_CLUSTER_THRESH = 0.62     # fill+icon 이중 IoU 클러스터 임계 (PoC 검증값)


def _color_mask(arr: np.ndarray, kind: str) -> np.ndarray:
    """2525 부호 채움색 마스크 — blue=아군(~RGB 128,224,255), red=적(~살몬 255,128,128)."""
    r = arr[:, :, 0].astype(int)
    g = arr[:, :, 1].astype(int)
    b = arr[:, :, 2].astype(int)
    if kind == "blue":
        return (b >= 190) & (g >= 160) & (r <= 180) & (b - r >= 50)
    if kind == "red":
        return (r >= 210) & (g >= 80) & (g <= 190) & (b >= 80) & (b <= 190) & (r - g >= 50) & (abs(g - b) <= 45)
    raise ValueError(kind)


def _coarse_components(mask: np.ndarray, cell: int = _CELL) -> list[tuple[int, int, int, int, int]]:
    """코스 그리드 연결성분 → (x0, y0, x1, y1, npix) 목록. cell=그리드 셀 크기(px)."""
    h, w = mask.shape
    gh, gw = h // cell + 1, w // cell + 1
    grid = np.zeros((gh, gw), dtype=bool)
    ys, xs = np.where(mask)
    grid[ys // cell, xs // cell] = True
    seen = np.zeros_like(grid)
    comps = []
    for gy, gx in zip(*np.where(grid)):
        if seen[gy, gx]:
            continue
        q = deque([(gy, gx)])
        seen[gy, gx] = True
        cells = []
        while q:
            cy, cx = q.popleft()
            cells.append((cy, cx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < gh and 0 <= nx < gw and grid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
        cys = [c[0] for c in cells]
        cxs = [c[1] for c in cells]
        # np.where 산출은 numpy int64 — JSON 직렬화를 위해 파이썬 int 로 고정.
        y0, y1 = int(min(cys)) * cell, (int(max(cys)) + 1) * cell
        x0, x1 = int(min(cxs)) * cell, (int(max(cxs)) + 1) * cell
        npix = int(mask[y0:y1, x0:x1].sum())
        comps.append((x0, y0, x1, y1, npix))
    return comps


def _keep_symbol_boxes(mask: np.ndarray, comps, max_chips: int) -> list[tuple[int, int, int, int]]:
    """크기·채움비 필터로 부호 후보만 남기고 대략 읽기순 정렬.

    그리드 정렬 bbox 는 실제보다 커서 채움비를 과소평가한다(JPEG 실물에서 부호 절반이
    solidity 탈락, 실측 2026-07-05) → 마스크 실범위로 bbox 를 타이트닝 후 필터링.
    """
    keep = []
    for x0, y0, x1, y1, _ in comps:
        sub = mask[y0:y1, x0:x1]
        ys, xs = np.where(sub)
        if not len(ys):
            continue
        tx0, ty0 = x0 + int(xs.min()), y0 + int(ys.min())
        tx1, ty1 = x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1
        npix = int(sub.sum())
        bw, bh = tx1 - tx0, ty1 - ty0
        if not (_MIN_W <= bw <= _MAX_W and _MIN_H <= bh <= _MAX_H):
            continue
        if npix < _MIN_NPIX or npix / (bw * bh) < _MIN_SOLIDITY:
            continue
        keep.append((tx0, ty0, tx1, ty1))
    keep.sort(key=lambda c: (c[1] // 100, c[0]))
    return keep[:max_chips]


def _row_col_spans(mask: np.ndarray) -> np.ndarray:
    """채움 외곽 경계로 둘러싸인 영역 근사 (행/열 스팬 교집합)."""
    rows = np.zeros_like(mask)
    for i in range(mask.shape[0]):
        xs = np.where(mask[i])[0]
        if len(xs):
            rows[i, xs[0]:xs[-1] + 1] = True
    cols = np.zeros_like(mask)
    for j in range(mask.shape[1]):
        ys = np.where(mask[:, j])[0]
        if len(ys):
            cols[ys[0]:ys[-1] + 1, j] = True
    return rows & cols


def _norm64(mask: np.ndarray) -> np.ndarray:
    """정사각 패딩 후 64×64 이진 마스크로 정규화 (종횡비 보존)."""
    h, w = mask.shape
    s = max(h, w)
    canvas = np.zeros((s, s), dtype=bool)
    canvas[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = mask
    return np.array(Image.fromarray((canvas * 255).astype(np.uint8)).resize((64, 64), Image.NEAREST)) > 127


def _iou(a: np.ndarray, b: np.ndarray) -> float:
    return float((a & b).sum() / max(1, (a | b).sum()))


def _similarity(m1, m2) -> float:
    """fill IoU + 내부 아이콘(음영 획) IoU 평균 — 프레임/제대는 배제돼 유형만 비교."""
    f1, i1 = m1
    f2, i2 = m2
    s_fill = _iou(f1, f2)
    if i1.sum() < 40 and i2.sum() < 40:   # 둘 다 사실상 아이콘 없음
        s_icon = 1.0
    else:
        s_icon = _iou(i1, i2)
    return 0.5 * s_fill + 0.5 * s_icon


def extract_symbol_chips(image_bytes: bytes, kind: str = "red", max_chips: int = 64) -> dict:
    """도면 래스터 → 부호 칩 위치 + 동일형 클러스터.

    반환: {width, height, chips: [{id, cx, cy, bbox, cluster}], clusters: [{id, count}]}
    좌표는 이미지 픽셀 — 지도 좌표 변환(픽셀→지도)은 diagram_seed 가 앵커 변환으로 수행한다.
    """
    im = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    arr = np.array(im)
    mask = _color_mask(arr, kind)
    boxes = _keep_symbol_boxes(mask, _coarse_components(mask), max_chips)

    masks = []
    for x0, y0, x1, y1 in boxes:
        pad = 6
        sub = arr[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad]
        f = _color_mask(sub, kind)
        ys, xs = np.where(f)
        f = f[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        icon = _row_col_spans(f) & ~f   # 채움을 가르는 검은 획 = 병과 아이콘 음영
        masks.append((_norm64(f), _norm64(icon)))

    clusters: list[list[int]] = []   # 대표 = 첫 멤버 (greedy single-link)
    for i in range(len(masks)):
        for cl in clusters:
            if _similarity(masks[i], masks[cl[0]]) >= _CLUSTER_THRESH:
                cl.append(i)
                break
        else:
            clusters.append([i])
    cluster_of = {m: k for k, cl in enumerate(clusters) for m in cl}

    chips = [
        {
            "id": i,
            "cx": (x0 + x1) // 2,
            "cy": (y0 + y1) // 2,
            "bbox": [x0, y0, x1, y1],
            "cluster": cluster_of[i],
        }
        for i, (x0, y0, x1, y1) in enumerate(boxes)
    ]
    return {
        "width": im.width,
        "height": im.height,
        "chips": chips,
        "clusters": [{"id": k, "count": len(cl)} for k, cl in enumerate(clusters)],
    }

