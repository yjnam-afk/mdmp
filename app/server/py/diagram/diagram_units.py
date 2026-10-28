"""지도 그림 부호 → 도면 부대 초안 (FP-078 W4, 위치·제대·병과는 결정적, VLM 은 글자만 한 번).

업로드 명령서의 '지도 그림' 쪽(W2 쪽 가르기 — inje_4 14 적 작전예상도·15 작전투명도·19 화력·23 장애물)에서 부대 부호를 찾아
지도 좌표로 옮긴다. 화면이 이 결과를 직접 작성 도면(`opord_oplan`)의 시트에 깐다 — 여기서는 DB 에 쓰지 않는다.

1) 정합 — 한 번 맞춰 네 장이 같이 쓴다.
   기준점 부호(검은 십자 + 오른쪽으로 뻗은 이름 받침선, 'AA001' 류)를 CV 로 찾고(기준점이 가장 많이 잡히는 지도 쪽 = 기준 쪽),
   문서 통제수단 '기준점'(부록 좌표표)과 짝지어 사영변환(homography)을 맞춘다. 짝은 4) 의 VLM 1회에 이름표 글자를 같이 읽혀 이름으로
   짓는다(잘못 읽은 이름표는 변환에 안 맞아 빠진다). 글자를 못 읽으면 짝 모르는 점 집합 정합으로 — 두 점 짝 닮음 변환 후보 → 넷씩 사영변환
   후보 중 가장 많이 짝지어지는 것. 다만 그림 속 기준점이 좌표표 자리에서 수백 m 벗어나 그려져 있어(inje_4) 가까운 기준점끼리는
   짝이 바뀔 수 있다(inje_4: 24짝 중 2 — AA001·AA002 290 m).
   다른 지도 쪽은 같은 위성 바탕을 조금 어긋나게 캡처한 것이라(W0 실측 2~3 px) 위상 상관으로 기준 쪽까지의 평행 이동만 구해 같은 변환을 쓴다.
   잔차는 짝 하나씩 빼고 맞춰 그 짝을 재는 leave-one-out(m)으로 보고한다.
2) 부호 — 기존 칩 추출(diagram.extract_symbol_chips)에 붙은 부호 쌍 가르기(채움을 2px 닫아 아이콘 선을 메운 뒤 다시 성분)를 더한다.
   제대 = 부호 위 띠의 점·막대·X 세기(diagram_classify.count_echelon_marks 의 띠를 지도 부호에 맞게 손봄 — 아래 _echelon).
   병과 = 채움이 아이콘 선에 갈리는 모양(4-연결 성분): 위·아래·좌·우 넷 = 보병(X), 네 귀 = 의무(+), 안팎 둘 = 기갑(타원),
   대각 반쪽 둘 = 정찰(/)·통신(번개). 모르면 VLM 이 읽은 부호 안 글자(GSR·헌병·CSS 등 글자 부호), 그래도 없으면 미상.
3) 시트 — 적 작전예상도 쪽 빨강 = 적 시트, 작전투명도 쪽 파랑 = 작전투명도 시트 아군. 다른 지도 쪽 파랑은 작전투명도의 부분집합이라 버리고,
   다른 지도 쪽 빨강(그림 왼쪽 끝 적 포병 등)은 지도 좌표로 옮겨 적 작전예상도 부호와 겹치면 버리고 안 겹치는 것만 적 시트로(결정 ⑦).
   여러 쪽에 같은 자리로 나오는 빨강은 한 번만.
4) 글자(VLM 1회, 선택) — 남은 부호마다 번호를 붙여 잘라 모은 그림 한 장(기준점 이름표 조각 L1… 도 같이)으로
   부호 안 글자·왼쪽·오른쪽 글자(단대호)·이름표만 쓴다(병과 코드도 묻지만 쓰지 않는다 — unit_of). 위치·제대는 묻지 않는다.
   응답 원문을 객체 저장소 `opord-diagramunits/<METHOD>-<그림 sha256>.json` 에 두어 같은 그림은 다시 부르지 않는다(W3c 관례).
   VLM 이 꺼져 있으면 글자 없이(정합은 점 집합으로) CV 결과만 돌려준다.

부대마다 `key`(쪽·색·칩 번호)를 싣는다 — 화면이 도형 출처 표식으로 달아 다시 깔아도 늘지 않게 한다. 칩 번호는 CV 규칙이 정하므로
그 규칙을 바꾸면 METHOD 를 올린다(깔린 도형의 key 와 보관 응답 번호가 엇갈린다).
"""
from __future__ import annotations

import asyncio
import hashlib
import io
import json
import logging
import math
import re
import time
from collections import deque
from dataclasses import dataclass, field
from itertools import combinations
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# MDMP 이식: aetem app/services/opord/diagram_units.py 그대로 — app.* 기반 시설(설정·객체 저장소·VLM 호출·PageKind)만 shim 으로
from . import vocabulary as V
from .diagram import _color_mask, extract_symbol_chips
from .diagram_anchors import (
    _apply_h,
    _fit_affine,
    _fit_homography,
    _residual_m,
)
from .diagram_classify import _components
from .jsontext import parse_json_with_status
from .prompts import (
    TASK_ORG_SYSTEM_PROMPT,
    build_diagram_units_prompt,
)
from .shim import PageKind, call_extract_vision, settings, storage
from .task_org_read import TEXT_BRANCH, norm_text

logger = logging.getLogger(__name__)

METHOD = "v1"
UNKNOWN_BRANCH = "990700"            # 부호 명부 '미상'
UNKNOWN_ECHELON = "00"               # SIDC 제대 미지정
VLM_MAX_TOKENS = 8192
_OBJECT_PREFIX = "opord-diagramunits/"
FRIENDLY_SHEET = "작전투명도"

# ── 기준점 부호(십자 + 받침선) — inje_4 19쪽 실측: 받침선 51~52px·세로획 위 17~18·아래 5~7px, 십자는 받침선 왼끝 8px ──
_REF_INK = 45                        # 검정 문턱(채널 최댓값) — 위성 바탕 그늘(60~)보다 낮다
_REF_MIN_ARM, _REF_MAX_ARM = 28, 110  # 받침선 길이 창(px)
_REF_MIN_TICK = 4                    # 세로획이 받침선 위·아래로 각각 이만큼은 뻗는다
_REF_MAX_TICK = 40
# 점 집합 정합
_PAIR_MAX_ROT_DEG = 25.0             # 바탕 지도는 북쪽이 위 — 회전 후보를 이 안으로
_MIN_M_PER_PX, _MAX_M_PER_PX = 0.5, 200.0   # 배율 후보 창(작전 지도 캡처 — inje_4 ≈ 15 m/px)
_MATCH_TOL_F = 0.04                  # 겹침 허용 = 표 점 퍼짐(대각) × 이 값(inje_4 ≈ 650 m)
_REFINE_TOL_M = 700.0                # 사영변환 뒤 짝 허용 — 그림 속 기준점이 좌표표 자리에서 수백 m 벗어나 그려져 있다(inje_4 RMS 285 m)
_MAX_CAND = 30                       # 넷씩 고를 후보 짝 상한(C(30,4) ≈ 2.7만 번)
_MIN_PAIRS = 6                       # 사영변환 최소 짝(그 밑은 정합 실패)
# 쪽 사이 같은 부호(⑦·중복) 판정 — 기준 쪽 픽셀 거리, 두 칩 대각 평균 × 이 값
_SAME_SYMBOL_F = 0.8


class DiagramUnitsError(RuntimeError):
    """못 했다 — status 는 라우터가 쓸 HTTP 코드(404 = 지도 그림 없음, 422 = 정합 실패)."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


# ── 1) 정합 ────────────────────────────────────────────────────────────────────

def _runs(row: np.ndarray, min_len: int, gap: int = 2) -> list[tuple[int, int]]:
    d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    out: list[list[int]] = []
    for s, e in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
        if out and s - out[-1][1] <= gap:
            out[-1][1] = int(e)
        else:
            out.append([int(s), int(e)])
    return [(s, e) for s, e in out if e - s >= min_len]


def find_ref_marks(arr: np.ndarray) -> list[tuple[int, int]]:
    """기준점 부호(가는 검은 십자 + 오른쪽으로 길게 뻗은 받침선) → 십자 가운데 (x, y) 목록.

    받침선 = 검은 가로 구간(_REF_MIN_ARM~_REF_MAX_ARM, 위아래 3px 은 밝음 — 굵은 선·글자 띠 제외), 세로획 = 받침선 왼쪽 절반에서
    위·아래로 뻗는 가는 검은 세로 구간. 오른쪽 팔이 왼쪽 팔의 두 배 이상이어야 한다(의무 '+' 같은 대칭 십자 제외)."""
    dark = arr.max(axis=2) < _REF_INK
    h, w = dark.shape
    found: list[tuple[int, int]] = []
    for y in range(3, h - 3):
        for s, e in _runs(dark[y], _REF_MIN_ARM):
            if e - s > _REF_MAX_ARM:
                continue
            if dark[y - 3, s:e].mean() > 0.5 or dark[y + 3, s:e].mean() > 0.5:
                continue
            for x in range(s + 2, s + (e - s) // 2):
                col = dark[:, x]
                up = 0
                while y - up - 1 >= 0 and col[y - up - 1]:
                    up += 1
                dn = 0
                while y + dn + 1 < h and col[y + dn + 1]:
                    dn += 1
                if not (up >= _REF_MIN_TICK and dn >= _REF_MIN_TICK and up + dn <= _REF_MAX_TICK):
                    continue
                if dark[y - up:y + dn + 1, max(0, x - 3)].mean() >= 0.5 or dark[y - up:y + dn + 1, min(w - 1, x + 3)].mean() >= 0.5:
                    continue
                if e - x < max(20, 2 * (x - s)):
                    continue
                if all(abs(x - fx) > 6 or abs(y - fy) > 6 for fx, fy in found):
                    found.append((x, y))
                break
    return found


def _local_m(lnglat: np.ndarray, origin: tuple[float, float]) -> np.ndarray:
    kx = 111320.0 * math.cos(math.radians(origin[1]))
    return np.column_stack([(lnglat[:, 0] - origin[0]) * kx, (lnglat[:, 1] - origin[1]) * 110540.0])


def _similarity_votes(src: np.ndarray, dst: np.ndarray, tol: float) -> tuple[np.ndarray, np.ndarray] | None:
    """짝 모르는 점 집합 src(픽셀, y 위쪽 +) ↔ dst(m) — 두 점 짝마다 닮음 변환(배율·회전·이동) 후보를 세워
    src 를 옮겼을 때 dst 와 tol 안에서 겹치는 수가 가장 많은 변환 (A 2×2, t) 을 고른다."""
    ns, nd = len(src), len(dst)
    if ns < 2 or nd < 2:
        return None
    si, sj = np.array(list(combinations(range(ns), 2))).T
    di, dj = np.array([(a, b) for a in range(nd) for b in range(nd) if a != b]).T
    vs = src[sj] - src[si]
    vd = dst[dj] - dst[di]
    ls, ld = np.hypot(*vs.T), np.hypot(*vd.T)
    keep_s = ls >= 0.15 * ls.max()
    si, sj, vs, ls = si[keep_s], sj[keep_s], vs[keep_s], ls[keep_s]
    scale = ld[None, :] / ls[:, None]
    rot = np.arctan2(vd[:, 1], vd[:, 0])[None, :] - np.arctan2(vs[:, 1], vs[:, 0])[:, None]
    rot = (rot + np.pi) % (2 * np.pi) - np.pi
    ok = (np.abs(rot) <= math.radians(_PAIR_MAX_ROT_DEG)) & (scale >= _MIN_M_PER_PX) & (scale <= _MAX_M_PER_PX)
    a_idx, b_idx = np.nonzero(ok)
    if not len(a_idx):
        return None
    s, r = scale[a_idx, b_idx], rot[a_idx, b_idx]
    cos, sin = s * np.cos(r), s * np.sin(r)
    A = np.stack([np.stack([cos, -sin], -1), np.stack([sin, cos], -1)], -2)          # (n, 2, 2)
    t = dst[di[b_idx]] - np.einsum("nij,nj->ni", A, src[si[a_idx]])
    best: tuple[int, float, int] | None = None
    for c0 in range(0, len(A), 4096):                                                  # 후보를 묶어 한꺼번에 센다
        proj = np.einsum("nij,kj->nki", A[c0:c0 + 4096], src) + t[c0:c0 + 4096, None, :]   # (n, ns, 2)
        dd = np.sqrt(((proj[:, :, None, :] - dst[None, None, :, :]) ** 2).sum(-1))         # (n, ns, nd)
        d = dd.min(axis=2)
        hit = d <= tol
        # 겹친 수 = 맞은 부호 수와 맞은 표 점 수 중 작은 쪽 — 배율이 너무 작아 부호가 한 점에 몰리는 후보를 막는다
        n = np.minimum(hit.sum(axis=1), (dd.min(axis=1) <= tol).sum(axis=1))
        cost = np.where(hit, d, 0).sum(axis=1)
        for k in np.lexsort((cost, -n))[:1]:
            if best is None or n[k] > best[0] or (n[k] == best[0] and cost[k] < best[1]):
                best = (int(n[k]), float(cost[k]), c0 + int(k))
    return (A[best[2]], t[best[2]]) if best else None


def _mutual_pairs(proj: np.ndarray, dst: np.ndarray, tol: float) -> list[tuple[int, int]]:
    d = np.hypot(*(proj[:, None, :] - dst[None, :, :]).transpose(2, 0, 1))
    out = []
    for i in range(len(proj)):
        j = int(d[i].argmin())
        if d[i, j] <= tol and int(d[:, j].argmin()) == i:
            out.append((i, j))
    return out


@dataclass
class Registration:
    page: int                                  # 기준 쪽
    h: np.ndarray                              # 기준 쪽 픽셀 → (lng, lat)
    model: str
    marks: int                                 # 잡은 기준점 부호 수
    table: int                                 # 문서 기준점 수
    pairs: list[dict]                          # [{name, px, py, lng, lat, residual_m, loo_m}]
    matched_by: str = "geometry"               # labels = 이름표 판독으로 짝 · geometry = 점 집합 정합
    offsets: dict[int, tuple[int, int]] = field(default_factory=dict)   # 쪽 → 기준 쪽까지 (dx, dy)

    def to_lnglat(self, page: int, x: float, y: float) -> tuple[float, float]:
        dx, dy = self.offsets.get(page, (0, 0))
        return _apply_h(self.h, x + dx, y + dy)

    def summary(self) -> dict[str, Any]:
        res = [p["residual_m"] for p in self.pairs]
        loo = [p["loo_m"] for p in self.pairs]
        rms = lambda v: round(math.sqrt(sum(x * x for x in v) / len(v)), 1) if v else None
        return {"page": self.page, "model": self.model, "matched_by": self.matched_by, "marks": self.marks, "table": self.table, "anchors": len(self.pairs),
                "rms_m": rms(res), "loo_rms_m": rms(loo), "loo_max_m": round(max(loo), 1) if loo else None,
                "offsets": {str(k): list(v) for k, v in sorted(self.offsets.items())},
                "pairs": [{k: p[k] for k in ("name", "px", "py", "residual_m", "loo_m")} for p in self.pairs]}


def register_marks(marks: list[tuple[int, int]], table: list[dict], page: int = 0,
                   names: list[str | None] | None = None) -> Registration | None:
    """기준점 부호 픽셀 ↔ 문서 기준점(lng·lat, 이름) 정합. 짝이 _MIN_PAIRS 미만이면 None.

    names(부호 차례대로 읽은 이름표, 모르면 None)가 있으면 이름이 같은 것끼리만 짝 후보다. 없으면 짝 모르는 점 집합 정합 —
    그림 속 기준점은 좌표표 자리에서 수백 m 벗어나 그려져 있어(inje_4) 서로 가까운 기준점(AA001·AA002, 290 m)은 짝이 바뀔 수 있다."""
    if len(marks) < _MIN_PAIRS or len(table) < _MIN_PAIRS:
        return None
    ll = np.array([[t["lng"], t["lat"]] for t in table], dtype=float)
    origin = (float(ll[:, 0].mean()), float(ll[:, 1].mean()))
    dst = _local_m(ll, origin)
    by_label = names is not None
    if by_label:
        idx = {_label_key(t.get("name")): j for j, t in enumerate(table)}
        cand = [(i, idx[_label_key(n)]) for i, n in enumerate(names or []) if n and _label_key(n) in idx]
        if len({j for _, j in cand}) != len(cand):        # 같은 이름을 둘이 읽음 — 그 이름은 뺀다
            dup = {j for _, j in cand if sum(1 for _, k in cand if k == j) > 1}
            cand = [(i, j) for i, j in cand if j not in dup]
    else:
        src = np.array([[x, -y] for x, y in marks], dtype=float)
        spread = float(np.hypot(*(dst.max(axis=0) - dst.min(axis=0))))
        sim = _similarity_votes(src, dst, _MATCH_TOL_F * spread)
        if sim is None:
            return None
        A, t = sim
        cand = _mutual_pairs(src @ A.T + t, dst, _MATCH_TOL_F * spread)
    if len(cand) < 4:
        return None
    named = list(cand)

    def assign(h: np.ndarray) -> tuple[list[tuple[int, int]], float]:
        proj = _local_m(np.array([_apply_h(h, x, y) for x, y in marks]), origin)
        pr: list[tuple[int, int]] = []
        if by_label:                                       # 이름 짝 중 변환에 맞는 것(잘못 읽은 이름표는 빠진다)
            pr = [(i, j) for i, j in named if math.hypot(*(proj[i] - dst[j])) <= _REFINE_TOL_M]
        # 남은 부호·표 점(이름표를 못 읽었거나 잘못 읽은 것)은 서로 가장 가까운 짝으로 — 이름 짝으로 맞춘 변환이라 이웃과 덜 바뀐다
        ri = [i for i in range(len(marks)) if i not in {a for a, _ in pr}]
        rj = [j for j in range(len(dst)) if j not in {b for _, b in pr}]
        if ri and rj:
            pr += [(ri[a], rj[b]) for a, b in _mutual_pairs(proj[ri], dst[rj], _REFINE_TOL_M)]
        return pr, sum(math.hypot(*(proj[i] - dst[j])) for i, j in pr)

    # 닮음 변환은 비스듬한 캡처를 다 못 따라가 짝이 일부만 맞고 가장자리에서 이웃 기준점과 바뀐다(inje_4: 13짝 중 3 틀림).
    # 후보 짝 넷씩으로 사영변환을 모두 세워 가장 많이 짝지어지는 것을 고르고, 그 짝을 새 후보로 다시 한다 — 틀린 짝이 안 낀 넷이 이긴다.
    best: tuple[int, float, list[tuple[int, int]]] | None = None
    for _ in range(3):
        before = best[0] if best else 0
        for quad in combinations(cand[:_MAX_CAND], 4):
            h4 = _fit_homography([{"px": marks[i][0], "py": marks[i][1], "lng": ll[j, 0], "lat": ll[j, 1]} for i, j in quad])
            if h4 is None:
                continue
            pr, cost = assign(h4)
            if best is None or len(pr) > best[0] or (len(pr) == best[0] and cost < best[1]):
                best = (len(pr), cost, pr)
        if best is None or best[0] <= before:
            break
        cand = best[2]
    if best is None:
        return None
    pairs, h = best[2], None
    for _ in range(4):                          # 짝 전부로 다시 맞추고 짝이 그대로일 때까지
        if len(pairs) < _MIN_PAIRS:
            return None
        h = _fit_homography([{"px": marks[i][0], "py": marks[i][1], "lng": ll[j, 0], "lat": ll[j, 1]} for i, j in pairs])
        if h is None:
            return None
        nxt, _cost = assign(h)
        if nxt == pairs:
            break
        pairs = nxt
    if h is None or len(pairs) < _MIN_PAIRS:
        return None
    pts = [{"name": table[j].get("name"), "px": marks[i][0], "py": marks[i][1], "lng": float(ll[j, 0]), "lat": float(ll[j, 1])}
           for i, j in pairs]
    for k, p in enumerate(pts):
        p["residual_m"] = round(_residual_m(p, h), 1)
        rest = pts[:k] + pts[k + 1:]
        hk = _fit_homography(rest) if len(rest) >= _MIN_PAIRS else _fit_affine(rest)
        p["loo_m"] = round(_residual_m(p, hk), 1) if hk is not None else float("nan")
    return Registration(page=page, h=h, model="homography", marks=len(marks), table=len(table), pairs=pts,
                        matched_by="labels" if by_label else "geometry")


def _label_key(name: str | None) -> str:
    """이름표 비교 열쇠 — 'AA 003'·'aa003' → 'AA003'."""
    return re.sub(r"[^0-9A-Z가-힣]", "", (name or "").upper())


def page_offset(ref: np.ndarray, img: np.ndarray) -> tuple[int, int]:
    """같은 바탕을 조금 어긋나게 캡처한 두 그림 — img 의 점 (x, y) 가 ref 에서 (x+dx, y+dy) 인 정수 (dx, dy). 위상 상관."""
    h, w = min(ref.shape[0], img.shape[0]), min(ref.shape[1], img.shape[1])
    a, b = ref[:h, :w].astype(np.float64), img[:h, :w].astype(np.float64)
    win = np.outer(np.hanning(h), np.hanning(w))
    fa, fb = np.fft.fft2((a - a.mean()) * win), np.fft.fft2((b - b.mean()) * win)
    r = fa * np.conj(fb)
    r /= np.abs(r) + 1e-9
    c = np.fft.ifft2(r).real
    dy, dx = np.unravel_index(int(c.argmax()), c.shape)
    return (int(dx - w) if dx > w // 2 else int(dx)), (int(dy - h) if dy > h // 2 else int(dy))


# ── 2) 부호 ────────────────────────────────────────────────────────────────────

def _close(mask: np.ndarray, it: int) -> np.ndarray:
    def dil(x: np.ndarray) -> np.ndarray:
        y = x.copy()
        y[1:] |= x[:-1]
        y[:-1] |= x[1:]
        z = y.copy()
        z[:, 1:] |= y[:, :-1]
        z[:, :-1] |= y[:, 1:]
        return z
    m = np.pad(mask, it)
    for _ in range(it):
        m = dil(m)
    for _ in range(it):
        m = ~dil(~m)
    return m[it:-it, it:-it]


def split_chips(arr: np.ndarray, chips: list[dict], kind: str) -> list[tuple[int, int, int, int]]:
    """칩 상자 → 부호 상자. 붙어 그린 부호 쌍(코스 그리드가 한 칩으로 묶음 — inje_4 15쪽 3쌍)을 가른다:
    채움을 2px 닫아 아이콘 선(1~2px)은 메우고 부호 사이 테두리·틈은 남긴 뒤 픽셀 성분을 다시 센다."""
    out: list[tuple[int, int, int, int]] = []
    for c in chips:
        x0, y0, x1, y1 = c["bbox"]
        p = 3
        ax, ay = max(0, x0 - p), max(0, y0 - p)
        m = _close(_color_mask(arr[ay:y1 + p, ax:x1 + p], kind), 2)
        comps = [k for k in _components(m) if k[4] >= 60]
        if len(comps) <= 1:
            out.append((x0, y0, x1, y1))
            continue
        out.extend((ax + a, ay + b, ax + a2, ay + b2) for a, b, a2, b2, _n in sorted(comps))
    return out


def _echelon(gray: np.ndarray, bbox: tuple[int, int, int, int]) -> str:
    """부호 위 점·막대·X 세기 → 제대 코드(모르면 '00').

    count_echelon_marks 와 같은 띠(채움 위 0.6×높이)·적응 문턱(띠 중앙값 − 25)이되 지도 부호에 맞게 셋을 고쳤다(inje_4 실측):
    - 파란 사각 부호는 채움 위에 테두리선이 가로로 있다 — 그 줄(채움 폭 60% 이상 어두움)을 띠 바닥으로 삼아 테두리에 붙은 막대(I)를 살린다.
    - 막대는 세로/가로 1.8 이상 — 3×4 점이 막대로 세어져 점·막대 혼재(미판정)가 되던 것을 막는다.
    - 띠는 부호 폭 전체를 보되 가운데에서 폭의 0.33 넘게 떨어진 성분은 버린다 — 오른쪽 장비 글자('122RL')는 빼고 셋째 점은 남긴다.
    X(여단) 하나 = 18. 점·막대·X 가 섞이거나 0개면 '00'."""
    x0, y0, x1, y1 = bbox
    cw, ch = x1 - x0, y1 - y0
    top = max(0, y0 - round(ch * 0.6))
    if y0 - top < 3:
        return UNKNOWN_ECHELON
    thr = max(30.0, float(np.median(gray[top:y0, x0:x1])) - 25)
    bottom = y0
    for y in range(y0 - 1, max(0, y0 - 6), -1):
        if (gray[y, x0 + 2:x1 - 2] < thr).mean() > 0.6:
            bottom = y
    band = gray[max(0, bottom - round(ch * 0.6)):bottom, x0:x1]
    if band.size < 12:
        return UNKNOWN_ECHELON
    hb = band.shape[0]
    bars = dots = xs = 0
    for a, b, a2, b2, n in _components(band < thr):
        w_, h_ = a2 - a, b2 - b
        if n < 5 or w_ > cw * 0.55 or abs(a + w_ / 2 - cw / 2) > 0.33 * cw:
            continue
        tall = h_ >= 4 and h_ / max(1, w_) >= 1.8
        if b2 >= hb:                             # 띠 바닥에 닿음 — 좁은 세로획(테두리에 붙은 막대)만
            if tall and w_ <= cw * 0.25:
                bars += 1
            continue
        if b == 0 and h_ >= hb * 0.8:            # 위에서 내려오는 선
            continue
        if tall:
            bars += 1
        elif max(w_, h_) / max(1, min(w_, h_)) <= 1.6 and 2 <= h_ <= ch * 0.45:
            if n >= 0.5 * w_ * h_ and max(w_, h_) <= 5:
                dots += 1
            elif n < 0.6 * w_ * h_ and h_ >= 5:
                xs += 1
    if (bars > 0) + (dots > 0) + (xs > 0) != 1:
        return UNKNOWN_ECHELON
    if bars:
        return {1: "15", 2: "16", 3: "17"}.get(bars, UNKNOWN_ECHELON)
    if dots:
        return {1: "12", 2: "13", 3: "14"}.get(dots, UNKNOWN_ECHELON)
    return {1: "18", 2: "21"}.get(xs, UNKNOWN_ECHELON)


def _components4(mask: np.ndarray) -> list[tuple[int, int, int, int, int, float, float]]:
    """픽셀 4-연결 성분 (x0,y0,x1,y1,npix,무게중심 x,y) — 가는 대각선이 채움을 가르게(8-연결은 모서리로 건너 붙는다)."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    out = []
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        q = deque([(int(y), int(x))])
        seen[y, x] = True
        ys: list[int] = []
        xs: list[int] = []
        while q:
            cy, cx = q.popleft()
            ys.append(cy)
            xs.append(cx)
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        out.append((min(xs), min(ys), max(xs) + 1, max(ys) + 1, len(ys), sum(xs) / len(xs), sum(ys) / len(ys)))
    return out


def icon_branch(arr: np.ndarray, bbox: tuple[int, int, int, int], kind: str) -> str | None:
    """채움이 아이콘 선에 갈린 모양 → 병과 코드(모르면 None). 사각(아군)·마름모(적) 모두 같은 규칙:
    비슷한 크기 넷이 위·아래·좌·우 = 보병(X) · 네 귀 = 의무(+) · 하나가 다른 하나 안 = 기갑(타원 궤도) ·
    비슷한 크기 둘이 왼위·오른아래 = 정찰(/) · 오른위·왼아래 = 통신(번개)."""
    x0, y0, x1, y1 = bbox
    m = _color_mask(arr[y0:y1, x0:x1], kind)
    tot = int(m.sum())
    comps = [c for c in _components4(m) if c[4] >= max(6, 0.04 * tot)]
    cx, cy = (x1 - x0) / 2, (y1 - y0) / 2
    cents = [(mx + 0.5 - cx, my + 0.5 - cy, n, (a, b, a2, b2)) for a, b, a2, b2, n, mx, my in comps]

    def sector(u: float, v: float, base: float) -> int:     # 화면 위 = 북, base 도에서 시작한 90도 칸
        return int(((math.degrees(math.atan2(-v, u)) % 360 - base + 45) % 360) // 90)

    sizes = [n for _, _, n, _ in cents]
    if len(cents) == 4 and min(sizes) >= 0.6 * max(sizes):
        if sorted(sector(u, v, 0) for u, v, _, _ in cents) == [0, 1, 2, 3]:
            return "121100"
        if sorted(sector(u, v, 45) for u, v, _, _ in cents) == [0, 1, 2, 3]:
            return "161300"
    if len(cents) == 2:
        (u1, v1, n1, b1), (u2, v2, n2, b2) = cents

        def inside(p: tuple[int, int, int, int], q: tuple[int, int, int, int]) -> bool:
            return p[0] >= q[0] and p[1] >= q[1] and p[2] <= q[2] and p[3] <= q[3]

        if inside(b1, b2) or inside(b2, b1):
            return "120500"
        if min(n1, n2) >= 0.5 * max(n1, n2) and math.hypot(u1 - u2, v1 - v2) >= 0.25 * math.hypot(x1 - x0, y1 - y0):
            s = sector(u1 - u2, v1 - v2, 45)       # 0 북동 · 1 북서 · 2 남서 · 3 남동
            return "121300" if s in (1, 3) else "111000"
    return None


@dataclass
class Symbol:
    key: str                                    # 'p14-r3' — 쪽·색·칩 차례(도형 출처 표식)
    page: int
    kind: str                                   # red | blue
    bbox: tuple[int, int, int, int]
    echelon: str
    branch: str | None                          # CV 병과(모르면 None)
    no: int = 0                                 # VLM 그림 번호
    lng: float = 0.0
    lat: float = 0.0

    @property
    def center(self) -> tuple[float, float]:
        return (self.bbox[0] + self.bbox[2]) / 2, (self.bbox[1] + self.bbox[3]) / 2

    @property
    def diag(self) -> float:
        return math.hypot(self.bbox[2] - self.bbox[0], self.bbox[3] - self.bbox[1])


def page_symbols(raster: bytes, page: int, kind: str) -> list[Symbol]:
    """지도 그림 한 장의 한 색 부호 — 칩 추출 + 쌍 가르기 + 제대·병과(CV). 차례 = 위→아래(100px 띠), 왼→오."""
    arr = np.asarray(Image.open(io.BytesIO(raster)).convert("RGB"))
    gray = arr.astype(np.float32).mean(axis=2)
    boxes = split_chips(arr, extract_symbol_chips(raster, kind=kind)["chips"], kind)
    boxes.sort(key=lambda b: (b[1] // 100, b[0]))
    return [Symbol(f"p{page}-{kind[0]}{i}", page, kind, b, _echelon(gray, b), icon_branch(arr, b, kind))
            for i, b in enumerate(boxes)]


# ── 3) 시트 고르기 ─────────────────────────────────────────────────────────────

def _sheet_name(k: PageKind) -> str:
    return re.sub(r"\s+", "", k.sheet_title or k.annex_title or "")


def map_pages(kinds: list[PageKind]) -> tuple[int | None, int | None, list[int]]:
    """(적 작전예상도 쪽, 작전투명도 쪽, 지도 그림 쪽 전부). 별지 이름으로 고른다 — '적…예상도' / '작전투명도'."""
    maps = [k for k in kinds if k.kind == "지도 그림"]
    enemy = next((k.page for k in maps if "적" in _sheet_name(k) and "예상" in _sheet_name(k)), None)
    friendly = next((k.page for k in maps if _sheet_name(k) == FRIENDLY_SHEET), None)
    return enemy, friendly, [k.page for k in maps]


def pick_symbols(by_page: dict[int, dict[str, list[Symbol]]], offsets: dict[int, tuple[int, int]],
                 enemy: int | None, friendly: int | None) -> tuple[list[Symbol], list[Symbol], list[dict]]:
    """(적 시트 부호, 작전투명도 아군 부호, 버린 것[{key, reason}]) — 모듈 머리말 3).
    겹침은 기준 쪽 픽셀(쪽 사이 평행 이동 보정)로 잰다 — 네 장이 같은 지도 변환을 쓰므로 지도 좌표로 잰 것과 같다."""
    dropped: list[dict] = []
    enemy_syms = list(by_page.get(enemy, {}).get("red", [])) if enemy else []
    friendly_syms = list(by_page.get(friendly, {}).get("blue", [])) if friendly else []

    def ref_xy(s: Symbol) -> tuple[float, float]:
        dx, dy = offsets.get(s.page, (0, 0))
        return s.center[0] + dx, s.center[1] + dy

    def same(a: Symbol, b: Symbol) -> bool:
        (ax, ay), (bx, by) = ref_xy(a), ref_xy(b)
        return math.hypot(ax - bx, ay - by) <= _SAME_SYMBOL_F * (a.diag + b.diag) / 2

    extra: list[Symbol] = []
    order = [p for p in [friendly] if p] + sorted(p for p in by_page if p not in (enemy, friendly))
    for p in order:
        for s in by_page[p].get("red", []):
            hit = next((e for e in enemy_syms if same(s, e)), None)
            if hit:
                dropped.append({"key": s.key, "reason": f"적 작전예상도 {hit.key} 와 겹침"})
                continue
            dup = next((e for e in extra if same(s, e)), None)
            if dup:
                dropped.append({"key": s.key, "reason": f"{dup.key} 와 같은 자리(다른 쪽)"})
                continue
            extra.append(s)
    for p, syms in by_page.items():
        if p == friendly:
            continue
        for s in syms.get("blue", []):
            dropped.append({"key": s.key, "reason": "작전투명도 아닌 쪽의 아군 부호(작전투명도 부분집합)"})
    return enemy_syms + extra, friendly_syms, dropped


# ── 4) 글자(VLM 1회) ───────────────────────────────────────────────────────────

def tile_sheet(rasters: dict[int, bytes], syms: list[Symbol], labels: list[tuple[int, int]] = (), label_page: int = 0,
               scale: int = 2, width: int = 1800) -> bytes:
    """부호마다 부호·옆 글자 자리를 잘라 빨간 번호(#no)를, 기준점 부호마다 이름표 자리를 잘라 L1… 을 붙여 한 장으로(PNG).
    같은 그림·같은 규칙이면 같은 바이트(보관 열쇠)."""
    ims = {p: Image.open(io.BytesIO(b)).convert("RGB") for p, b in rasters.items()}
    font = ImageFont.load_default(size=26)
    items: list[tuple[str, int, tuple[int, int, int, int]]] = []
    for s in syms:
        im = ims[s.page]
        x0, y0, x1, y1 = s.bbox
        w, h = x1 - x0, y1 - y0
        items.append((f"#{s.no}", s.page, (max(0, x0 - round(1.3 * w)), max(0, y0 - round(0.5 * h)),
                                          min(im.width, x1 + round(1.8 * w)), min(im.height, y1 + round(0.6 * h)))))
    for k, (x, y) in enumerate(labels, 1):          # 이름표는 십자 오른쪽 위(받침선 위)에 쓰여 있다
        items.append((f"L{k}", label_page, (max(0, x - 10), max(0, y - 30), x + 60, y + 6)))
    tiles = []
    for tag, page, box in items:
        im = ims[page]
        box = (box[0], box[1], min(im.width, box[2]), min(im.height, box[3]))
        crop = im.crop(box).resize(((box[2] - box[0]) * scale, (box[3] - box[1]) * scale), Image.LANCZOS)
        t = Image.new("RGB", (crop.width + 16, crop.height + 44), "white")
        t.paste(crop, (8, 40))
        d = ImageDraw.Draw(t)
        d.text((8, 4), tag, fill=(220, 0, 0), font=font)
        d.rectangle((0, 0, t.width - 1, t.height - 1), outline=(160, 160, 160))
        tiles.append(t)
    rows: list[list[Image.Image]] = [[]]
    for t in tiles:
        if rows[-1] and sum(x.width for x in rows[-1]) + t.width > width:
            rows.append([])
        rows[-1].append(t)
    sheet = Image.new("RGB", (width, sum(max((t.height for t in r), default=0) for r in rows) or 1), "white")
    y = 0
    for r in rows:
        x = 0
        for t in r:
            sheet.paste(t, (x, y))
            x += t.width
        y += max((t.height for t in r), default=0)
    buf = io.BytesIO()
    sheet.save(buf, format="PNG")
    return buf.getvalue()


def readings_from_response(content: str) -> dict[str, dict] | None:
    obj, status = parse_json_with_status(content or "")
    items = obj.get("items") if isinstance(obj, dict) else None
    if status == "failed" or not isinstance(items, list):
        return None
    return {str(it["no"]).lstrip("#").strip(): it for it in items if isinstance(it, dict) and it.get("no") is not None}


def _object_key(sha: str) -> str:
    return f"{_OBJECT_PREFIX}{METHOD}-{sha}.json"


def _load_cached(sha: str) -> dict | None:
    try:
        return json.loads(storage.get_object_bytes(_object_key(sha)))
    except Exception as exc:  # noqa: BLE001 — 없음·저장소 장애 모두 '캐시 없음'
        logger.debug("지도 그림 글자 판독 캐시 없음 %s (%s)", sha[:12], type(exc).__name__)
        return None


_NUM_CHAIN_RE = re.compile(r"^\d+(?:-\d+)*$")
_RR_RE = re.compile(r"^\((?:-|\+|±)\)$")


def unit_of(s: Symbol, side: str, reading: dict | None) -> dict[str, Any]:
    """부호 + 글자 판독 → 부대 초안. 병과: CV → 부호 안 글자(글자 부호) → 미상. 글자는 화면이 '판독 — 확인 필요'로 보인다.
    왼쪽 = 번호면 단대호(T) 아니면 임무 글 · 오른쪽 줄 = '(-)'류는 증감(F), 번호 사슬은 상급부대(M), 그 밖은 비고."""
    r = reading or {}
    inner = norm_text(r.get("inner")).replace(" ", "")
    if s.branch:
        branch, src = s.branch, "cv"
    elif TEXT_BRANCH.get(inner.upper(), TEXT_BRANCH.get(inner)):
        branch, src = TEXT_BRANCH.get(inner.upper(), TEXT_BRANCH.get(inner)), "text"
    else:                                   # VLM 병과 코드는 쓰지 않는다 — inje_4 실측 59개를 거의 다 보병으로 읽었다(W4 기록)
        branch, src = UNKNOWN_BRANCH, "unknown"
    sidc = V.build_sidc(side, "15" if s.echelon == UNKNOWN_ECHELON else s.echelon, branch)
    if s.echelon == UNKNOWN_ECHELON:
        sidc = sidc[:8] + UNKNOWN_ECHELON + sidc[10:]
    u: dict[str, Any] = {"key": s.key, "page": s.page, "side": side, "lng": round(s.lng, 6), "lat": round(s.lat, 6),
                         "echelon": s.echelon, "branch": branch, "branch_src": src, "sidc": sidc,
                         "designation": "", "higher_formation": "", "reinforced_reduced": "", "left_text": "", "note": ""}
    left = norm_text(r.get("left"))
    if left:
        u["designation" if _NUM_CHAIN_RE.match(left) else "left_text"] = left
    rights = r.get("right")
    rights = [norm_text(x) for x in rights] if isinstance(rights, list) else [norm_text(rights)]
    notes = []
    for t in (x for x in rights if x):
        if _RR_RE.match(t) and not u["reinforced_reduced"]:
            u["reinforced_reduced"] = t
        elif _NUM_CHAIN_RE.match(t) and not u["higher_formation"]:
            u["higher_formation"] = t
        else:
            notes.append(t)
    if notes:
        u["note"] = f"[{' '.join(notes)}]"
    return u


# ── 오케스트레이션 ─────────────────────────────────────────────────────────────

def ref_table(control_measures: list[dict] | None) -> list[dict]:
    """문서 통제수단 중 '기준점' 점(부록 좌표표) → [{name, lng, lat}]."""
    out = []
    for cm in control_measures or []:
        g = cm.get("geometry") or {}
        c = g.get("coordinates") or []
        if cm.get("kind") == "기준점" and g.get("type") == "Point" and len(c) >= 2:
            out.append({"name": cm.get("name"), "lng": float(c[0]), "lat": float(c[1])})
    return out


def analyze(rasters: dict[int, bytes], kinds: list[PageKind]) -> dict[str, Any]:
    """지도 그림 래스터(쪽 → 바이트) + 쪽 가르기 → 기준 쪽·기준점 부호·쪽 사이 이동·시트별 부호(결정적, 지도 좌표 전).

    기준 쪽 = 기준점 부호가 가장 많이 잡힌 지도 쪽. 없으면 DiagramUnitsError(422)."""
    enemy, friendly, pages = map_pages(kinds)
    pages = [p for p in pages if p in rasters]
    if not pages:
        raise DiagramUnitsError(404, "지도 그림 쪽이 없습니다")
    arrs = {p: np.asarray(Image.open(io.BytesIO(rasters[p])).convert("RGB")) for p in pages}
    marks = {p: find_ref_marks(arrs[p]) for p in pages}
    anchor = max(pages, key=lambda p: (len(marks[p]), -p))
    if len(marks[anchor]) < _MIN_PAIRS:
        raise DiagramUnitsError(422, f"지도 그림에서 기준점 부호를 {len(marks[anchor])}개만 찾아 지도에 맞출 수 없습니다(최소 {_MIN_PAIRS})")
    ref_gray = arrs[anchor].astype(np.float32).mean(axis=2)
    offsets = {p: (0, 0) if p == anchor else page_offset(ref_gray, arrs[p].astype(np.float32).mean(axis=2)) for p in pages}
    by_page = {p: {k: page_symbols(rasters[p], p, k) for k in ("red", "blue")} for p in pages}
    ens, frs, dropped = pick_symbols(by_page, offsets, enemy, friendly)
    for i, s in enumerate(ens + frs, 1):
        s.no = i
    return {"anchor": anchor, "marks": marks[anchor], "offsets": offsets, "enemy": ens, "friendly": frs, "dropped": dropped,
            "pages": {"enemy": enemy, "friendly": friendly, "maps": pages}}


def register(cv: dict[str, Any], table: list[dict], labels: list[str | None] | None) -> Registration:
    """기준점 정합 — 읽은 이름표가 있으면 이름 짝으로, 그걸로 못 맞추면(이름 짝 부족) 점 집합 정합으로."""
    if len(table) < _MIN_PAIRS:
        raise DiagramUnitsError(422, f"문서 기준점이 {len(table)}개라 그림을 지도에 맞출 수 없습니다(최소 {_MIN_PAIRS})")
    reg = register_marks(cv["marks"], table, cv["anchor"], labels) if labels else None
    reg = reg or register_marks(cv["marks"], table, cv["anchor"])
    if reg is None:
        raise DiagramUnitsError(422, "지도 그림의 기준점 부호를 문서 기준점과 맞추지 못했습니다")
    reg.offsets = dict(cv["offsets"])
    return reg


async def read_diagram_units(rasters: dict[int, bytes], kinds: list[PageKind], table: list[dict],
                             read_text: bool = True) -> dict[str, Any]:
    """지도 그림 → {registration, pages, sheets: {enemy: [unit], friendly: [unit]}, dropped, vlm_calls, cached, text_read, counts}.

    정합·부호는 매번 다시(결정적). 글자(부호 옆 단대호·기준점 이름표)는 VLM 1회 — 같은 번호판 그림의 보관 응답이 있으면 부르지 않고,
    VLM 이 꺼져 있으면 글자 없이(정합은 점 집합으로) 돌려준다."""
    cv = await asyncio.to_thread(analyze, rasters, kinds)
    syms: list[Symbol] = cv["enemy"] + cv["friendly"]
    readings: dict[str, dict] = {}
    calls = 0
    cached = False
    text_read = False
    if read_text:
        sheet = await asyncio.to_thread(tile_sheet, rasters, syms, cv["marks"], cv["anchor"])
        sha = hashlib.sha256(sheet).hexdigest()
        saved = _load_cached(sha)
        if saved is not None:
            readings, cached, text_read = readings_from_response(saved.get("content") or "") or {}, True, True
        elif settings.LLM_ENABLED:
            content, truncated = await call_extract_vision(
                [sheet], build_diagram_units_prompt(len(syms), len(cv["marks"])), TASK_ORG_SYSTEM_PROMPT,
                max_tokens=VLM_MAX_TOKENS, image_format="png")
            calls = 1
            logger.info("opord: 지도 그림 글자 판독 VLM 호출 sheet=%s symbols=%d labels=%d truncated=%s",
                        sha[:12], len(syms), len(cv["marks"]), truncated)
            parsed = readings_from_response(content) if content else None
            if parsed is not None:                   # 못 읽은 응답은 저장하지 않는다
                readings, text_read = parsed, True
                storage.put_object(_object_key(sha), json.dumps(
                    {"content": content, "truncated": truncated, "model": settings.LLM_MODEL, "method": METHOD, "at": time.time()},
                    ensure_ascii=False).encode("utf-8"), "application/json")
    labels = [str((readings.get(f"L{k}") or {}).get("text") or "") or None for k in range(1, len(cv["marks"]) + 1)] \
        if text_read else None
    reg = await asyncio.to_thread(register, cv, table, labels)
    for s in syms:
        s.lng, s.lat = reg.to_lnglat(s.page, *s.center)
    enemy = [unit_of(s, "red", readings.get(str(s.no))) for s in cv["enemy"]]
    friendly = [unit_of(s, "blue", readings.get(str(s.no))) for s in cv["friendly"]]
    return {"registration": reg.summary(), "pages": cv["pages"], "sheets": {"enemy": enemy, "friendly": friendly},
            "dropped": cv["dropped"], "vlm_calls": calls, "cached": cached, "text_read": text_read,
            "counts": {"enemy": len(enemy), "friendly": len(friendly), "dropped": len(cv["dropped"])}}
