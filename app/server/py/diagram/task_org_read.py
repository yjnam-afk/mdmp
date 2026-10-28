"""과업편성표 그림 → 부록 가 전투편성표 초안 (FP-078 W3c, 결정 ④·⑫: 칸·제대는 결정적, VLM 은 병과·글자만 한 번).

업로드 명령서의 '편성표 그림' 쪽(W2 쪽 가르기 — inje_4 13쪽) 래스터에서 직접 작성 부록 문서(`manual_opord.annexDocRich`)에
넣을 전투편성표(rich JSON 표)를 만든다. 칸 모양은 직접 그린 작전(s_700_1)의 부록 가 표와 같다 — 칸 = 부대 부호(osym: 병과·
제대·부대 번호 T·증감 F·상급부대 M·임무 글·비고·점선), 칸 병합 colspan·rowspan.

나누어 맡는다(⑫ — 1차 'VLM 한 번에 칸까지'는 부호 든 칸 0/11 로 기각):
1) 표 격자(CV) — 검은 괘선(가로·세로 긴 선)을 찾아 머리 줄의 세로선으로 열(구분 + 여섯 열), 구분 열의 가로선으로 행
   (주요부대·배속·작전통제·직접지원·일반지원/기타)을 정한다. 열마다 그 열을 지나는 가로선을 가장 가까운 행 경계로 붙여
   (어긋나게 그은 선 — 전투전초 열·후방지역 소제목) 합친 칸(rowspan)을 만들고, 행 띠에 세로선이 없으면 옆 칸과 합친다(colspan).
   부호 없는 작은 칸에 글자가 있으면 소제목(기동타격대 등)으로 보고 바로 아래 칸에 붙인다.
2) 부호(CV) — 파란 채움 칩(diagram.extract_symbol_chips), 제대는 칩 위 점·막대 세기(diagram_classify.count_echelon_marks —
   칩 상자는 채움만 감싸므로 위 테두리선까지 올리고, 셋째 점이 잘리지 않게 오른쪽을 넓혀 넘긴다), 점선 테두리, 칩 왼쪽·오른쪽
   작은 글자 줄의 자리(왼쪽 / 오른쪽 위 / 오른쪽 아래)를 상자로 잡는다.
3) VLM 한 번 — 칩마다 번호(#1…)·소제목(H1…)을 붙여 잘라 모은 그림 한 장을 보내 병과 코드·부호 안 글자·왼쪽·오른쪽 글자만 읽힌다.
   칸·제대는 VLM 이 정하지 않는다. 글자가 있다고 CV 가 본 자리만 쓴다(없는 자리의 글자는 버린다 — 지어내기 막기).

비용 통제: 운용자가 버튼을 누를 때만 부르고, VLM 응답 원문을 객체 저장소 `opord-taskorg/<METHOD>-<래스터 sha256>.json` 에 둔다
(부호 그림 보관 `opord-symbol/` 과 같은 공용 영역 관례, 마이그레이션 없음). 칩 번호는 CV 규칙이 정하므로 그 규칙을 바꾸면 METHOD 를
올린다(옛 응답과 번호가 엇갈린다). 못 읽은 응답은 저장하지 않는다.

판독값은 확정이 아니다 — 표 제목에 '판독 — 확인 필요'를 달아 넣고, 운용자가 편집기에서 고친 뒤 제목을 '전투편성표'로 바꾼다.

MDMP 추가(aetem 에 없다):
- 편성도(계통도 — 괘선 없이 본부 아래 연결선으로 예하부대): 괘선을 못 찾으면 _analyze_chart 로 — 칩 · 제대 · 점선은 같은 CV,
  겹친 칩(×n)은 뒤 칩 아래 테두리 수, 위아래는 칩을 지운 검은 가는 선 성분(_link_chips), 병과 · 옆 글자는 같은 VLM 1회
  (캐시 열쇠 CHART_METHOD). 표는 2행(본부 / 예하부대) + report.tree.
- 괘선 표의 관계 행 수 2~6(_MIN_ROWS~_MAX_ROWS) — 5행이 아니면 첫 열 행 머리 조각(R1…)을 VLM 이 읽은 글자로 행 이름.
- 적 편제도(side 'red' — 빨간 마름모, 2525D 적 틀): 피아는 채움색 픽셀 수로(detect_side — 파랑 > 빨강이면 blue, 기본값),
  칩은 같은 추출기(extract_symbol_chips kind='red' — 지도 적 부호와 같은 길). 마름모라 사각 칩과 다른 셋만 따로:
    · 제대 — 띠(0.6h) 안 어두운 줄 묶음 중 칩에 가장 가까운 것만 세고 그 위는 지운다(_mark_rows · _echelon_red — 버스 선 꼬리 ·
      이웃 칩 꼭짓점이 띠에 들어와 점·막대 혼재(미판정)가 되던 것, 실측 anx-b1). 칩 몸통 상자 위끝(Chip.band)도 그 묶음 위까지만
      (0.75h 로 올리면 버스 선을 지워 연결이 끊긴다).
    · 겹친 칩(×n) — 앞 마름모 가운데서 오른쪽 아래 대각선을 따라 테두리(검은 구간) 수(_stack_count_red — 뒤 칩은 오른쪽 아래로
      밀려 아래오른쪽 테두리가 다 보인다).
    · 점선 — 앞 마름모 왼쪽 위 변을 따라 테두리가 끊기는가(_dashed_red).
  연결선 · 번호 · 글자 자리 · VLM(번호판 그림 · 지시문에 '마름모' 한 줄) 은 같다. 캐시 열쇠 c1r-<sha>(표면 v2r-), osym side 'red'.
"""
from __future__ import annotations

import hashlib
import io
import json
import logging
import re
import time
from collections import deque
from dataclasses import dataclass, field
from itertools import pairwise
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# MDMP 이식 — aetem 그대로. 기반 시설만 바꿨다: 설정·객체 저장소·VLM 호출 = shim, 병과 명부 = vocabulary(시드, DB 없음).
from .diagram import extract_symbol_chips
from .diagram_classify import _components, count_echelon_marks
from .jsontext import parse_json_with_status
from .prompts import TASK_ORG_SYSTEM_PROMPT, build_task_org_prompt
from .shim import call_extract_vision, settings, storage
from .vocabulary import is_known_branch

logger = logging.getLogger(__name__)

METHOD = "v2"
CHART_METHOD = "c1"        # 편성도(괘선 없는 계통도) 칩 번호 규칙 — 표 그림과 캐시 열쇠를 나눈다
TABLE_TITLE = "전투편성표"
UNCONFIRMED_TITLE = "전투편성표(판독 — 확인 필요)"
# 열 머리 = 직접 작성 편성표 기본 열(OpordManualEditor.defaultTaskOrg 아군) · 행 = TASK_ORG_RELS.
COL_HEADS = ["주방어지역(북)", "주방어지역(남)", "적지종심지역", "전투전초", "후방지역", "예비대"]
REL_HEADS = ["주요부대", "배속", "작전통제", "직접지원", "일반지원/기타"]
GENERAL_ROW = len(REL_HEADS) - 1                             # 일반지원/기타
_MIN_ROWS, _MAX_ROWS = 2, 6                                  # 받아들이는 관계 행 수(MDMP 완화 — 5행이 아니면 행 이름은 VLM)
UNKNOWN_BRANCH = "990700"                                    # 부호 명부 '미상'
UNKNOWN_ECHELON = "00"                                       # SIDC 제대 미지정
# 부호 안 글자 → 병과(글자 부호는 글자가 곧 병과 — VLM 병과 판독보다 앞선다)
TEXT_BRANCH = {"GSR": "990300", "TOD": "990200", "MI": "151000", "CSS": "160600", "헌병": "141200",
               "TACP": "990100", "정찰": "990500"}
VLM_MAX_TOKENS = 8192
_OBJECT_PREFIX = "opord-taskorg/"

_INK = 110                 # 괘선·글자 '검정' 문턱(밝기)
_LINE_TOL = 4              # 선이 한 점을 지나는가 — 허용 px
_HEADING_INK = 150         # 부호 없는 작은 칸의 글자 픽셀 수 문턱(점선 안내선은 칸당 수십 px)
_TEXT_MIN_NPIX = 4         # 글자 성분 최소 크기(안내선 점 제외)
_TEXT_GAP_F = 1.3          # 칩 옆 글자로 볼 가로 거리(칩 폭 배수)
# 편성도(계통도) 연결선 — 가는 안티에일리어스 검은 선(실측 50~90)·칩 위 제대 표시(~210)는 빼고
_CONN_INK = 150
_CONN_GAP_F = 0.5          # 연결선 끝과 칩(제대 띠·테두리 포함) 사이 빈틈 허용 — 칩 높이 배수(최소 _CONN_GAP_MIN px)
_CONN_GAP_MIN = 12
_STACK_WIDE_F = 0.8        # 겹친 칩(×n) — 앞 칩 폭의 80% 넘는 가로 검은 줄(뒤 칩 아래 테두리)을 센다

_DASH_RE = re.compile(r"[‐‑‒–—―−]")
_NUM_CHAIN_RE = re.compile(r"^\d+(?:-\d+)*$")
_HANGUL_RE = re.compile(r"[가-힣]")


class TaskOrgReadError(RuntimeError):
    """판독을 못 했다 — status 는 라우터가 쓸 HTTP 코드(422 = 표 격자를 못 찾음, 503 = VLM 꺼짐·응답 없음, 502 = 응답을 못 읽음)."""

    def __init__(self, status: int, message: str, code: str = ""):
        super().__init__(message)
        self.status = status
        self.code = code                      # 'no_grid' = 괘선이 아예 없다(→ 편성도로 읽어 본다)


# ── CV: 표 격자 ───────────────────────────────────────────────────────────────

@dataclass
class _Line:
    first: int          # 선 두께의 첫 줄·마지막 줄(가로선이면 y, 세로선이면 x)
    a: int              # 선이 걸친 범위(가로선 x0·세로선 y0)
    b: int
    last: int

    @property
    def pos(self) -> float:
        return (self.first + self.last) / 2

    def covers(self, along: float, across: float) -> bool:
        return abs(across - self.pos) <= _LINE_TOL and self.a - 2 <= along <= self.b + 2


def _runs(row: np.ndarray, min_len: int) -> list[tuple[int, int]]:
    """검은 구간(3px 안 끊김은 잇는다 — 안티에일리어스로 선이 한 점 밝아지는 곳) 중 min_len 이상."""
    d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    merged: list[list[int]] = []
    for s, e in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
        if merged and s - merged[-1][1] <= 3:
            merged[-1][1] = int(e)
        else:
            merged.append([int(s), int(e)])
    return [(s, e) for s, e in merged if e - s >= min_len]


def _long_lines(dark: np.ndarray, min_len: int) -> list[_Line]:
    """줄마다 긴 검은 구간 → 이웃 줄(2px 안)·겹치는 구간끼리 묶은 선. dark 를 전치하면 세로선."""
    lines: list[_Line] = []
    for i in range(dark.shape[0]):
        for a, b in _runs(dark[i], min_len):
            for ln in lines:
                if i - ln.last <= 2 and a <= ln.b and ln.a <= b:
                    ln.a, ln.b, ln.last = min(ln.a, a), max(ln.b, b), i
                    break
            else:
                lines.append(_Line(i, a, b, i))
    return lines


@dataclass
class Cell:
    """표 칸(합친 칸 포함) — 데이터 열 c0..c1(0=북 … 5=예비대) · 행 r0..r1(0=주요부대 … 4=일반지원/기타), 양끝 포함."""
    c0: int
    c1: int
    r0: int
    r1: int


@dataclass
class Chip:
    no: int                                   # VLM 그림 번호(#no) = 읽기 차례 1부터
    bbox: tuple[int, int, int, int]           # 채움 상자
    top: int                                  # 위 테두리선 위끝
    cell: int
    echelon: str
    dashed: bool
    left: tuple[int, int, int, int] | None = None
    right_top: tuple[int, int, int, int] | None = None
    right_bottom: tuple[int, int, int, int] | None = None
    right_lines: int = 0
    count: int = 1                            # 편성도 — 겹쳐 그린 칩 수(×n)
    parent: int | None = None                 # 편성도 — 연결선으로 이어진 위 칩의 번호(no)
    band: int = 0                             # 몸통 상자 위끝(제대 표시까지) — 파랑 top - 0.75h · 빨강 제대 표시 묶음 위 - 3


@dataclass
class Heading:
    no: str                                   # 'H1'…
    bbox: tuple[int, int, int, int]
    cell: int


@dataclass
class Layout:
    width: int
    height: int
    cells: list[Cell]
    chips: list[Chip]
    headings: list[Heading]
    lines: list[tuple[int, int, int, int]]    # 괘선 상자(번호판 그림에서 지운다) — 편성도면 연결선 조각 상자
    dropped: int = 0                          # 표 칸 밖 칩
    kind: str = "table"                       # 'table' = 괘선 표 · 'chart' = 편성도(계통도, 연결선으로 위아래)
    n_rows: int = len(REL_HEADS)              # 표 — 관계 행 수(2~6). 5가 아니면 행 이름은 row_tiles(R1…)를 VLM 이 읽은 글자
    row_tiles: list[Heading] = field(default_factory=list)   # 표 — 첫 열 행 머리 글자 조각(5행이 아닐 때만, cell = 행 번호)
    side: str = "blue"                        # 'blue' = 아군(파란 사각) · 'red' = 적(빨간 마름모)

    @property
    def method(self) -> str:
        return (CHART_METHOD if self.kind == "chart" else METHOD) + ("r" if self.side == "red" else "")


def _grid(gray: np.ndarray) -> tuple[list[float], list[float], list[_Line], list[_Line]]:
    """(열 경계 x 8개, 행 경계 y 6개 — 머리 아래부터 표 아래까지, 가로선, 세로선)."""
    h, w = gray.shape
    dark = gray < _INK
    hl = _long_lines(dark, max(100, w // 12))
    vl = _long_lines(dark.T, max(60, h // 12))
    wide = sorted((ln for ln in hl if ln.b - ln.a >= 0.6 * w), key=lambda ln: ln.pos)
    if len(wide) < 3:
        raise TaskOrgReadError(422, "편성표 괘선을 찾지 못했습니다", code="no_grid")
    top, head = wide[0].pos, wide[1].pos
    head_mid = (top + head) / 2
    cols = sorted(ln.pos for ln in vl if ln.covers(head_mid, ln.pos))
    if len(cols) != len(COL_HEADS) + 2:
        raise TaskOrgReadError(422, f"편성표 열을 {len(COL_HEADS) + 1}개로 못 읽었습니다({max(0, len(cols) - 1)}열)")
    gubun_mid = (cols[0] + cols[1]) / 2
    rows = sorted(ln.pos for ln in hl if ln.pos >= head - _LINE_TOL and ln.covers(gubun_mid, ln.pos))
    # MDMP 완화 — aetem 은 관계 행 5개(REL_HEADS)만 받았다. 대대급 편성표는 4행 등 — 2~6행이면 받고, 5행이 아니면 행 이름은
    # 첫 열 글자를 VLM 이 읽은 것(R1…)으로 한다(build_table._row_heads).
    if not _MIN_ROWS + 1 <= len(rows) <= _MAX_ROWS + 1:
        raise TaskOrgReadError(422, f"편성표 행을 {_MIN_ROWS}~{_MAX_ROWS}개로 못 읽었습니다({max(0, len(rows) - 1)}행)")
    return cols, rows, hl, vl


def _cells(cols: list[float], rows: list[float], hl: list[_Line], vl: list[_Line]) -> tuple[list[Cell], list[list[float]]]:
    """칸 목록 + 열마다 위 행들 안의 실제 가로선(머리 아래·마지막 행 위 포함 — 소제목 칸 찾기용).

    마지막 행(5행이면 일반지원/기타)은 GENERAL_ROW 가 아니라 실제 행 수로 — 행 수 2~6 모두 같은 규칙."""
    general = len(rows) - 2                                  # 마지막 관계 행
    upper_bottom = rows[general]
    cells: list[Cell] = []
    raw_by_col: list[list[float]] = []
    for j in range(len(COL_HEADS)):
        mid = (cols[j + 1] + cols[j + 2]) / 2
        raw = sorted(ln.pos for ln in hl if rows[0] + _LINE_TOL < ln.pos < upper_bottom - _LINE_TOL and ln.covers(mid, ln.pos))
        raw_by_col.append([rows[0], *raw, upper_bottom])
        # 어긋나게 그은 선은 가장 가까운 행 경계에 붙인다 — 같은 경계에 붙은 선은 하나.
        inner = {min(range(1, general), key=lambda k: abs(rows[k] - y)) for y in raw} if general > 1 else set()
        snapped = sorted({0, general} | inner)
        cells.extend(Cell(j, j, a, b - 1) for a, b in pairwise(snapped))
    # 마지막 행(일반지원/기타) — 데이터 열 사이 세로선이 없으면 한 칸
    gs_mid = (rows[general] + rows[general + 1]) / 2
    cuts = [j for j in range(1, len(COL_HEADS)) if any(ln.covers(gs_mid, ln.pos) for ln in vl if abs(ln.pos - cols[j + 1]) <= _LINE_TOL)]
    for a, b in zip([0, *cuts], [*cuts, len(COL_HEADS)]):
        cells.append(Cell(a, b - 1, general, general))
    # 위 행들 — 같은 행 범위의 이웃 칸 사이에 세로선이 없으면 합친다
    merged = True
    while merged:
        merged = False
        for i, a in enumerate(cells):
            for k, b in enumerate(cells):
                if b.c0 != a.c1 + 1 or (a.r0, a.r1) != (b.r0, b.r1) or a.r0 == general:
                    continue
                y_mid = (rows[a.r0] + rows[a.r1 + 1]) / 2
                x = cols[b.c0 + 1]
                if not any(abs(ln.pos - x) <= _LINE_TOL and ln.covers(y_mid, ln.pos) for ln in vl):
                    cells[i] = Cell(a.c0, b.c1, a.r0, a.r1)
                    del cells[k]
                    merged = True
                    break
            if merged:
                break
    return cells, raw_by_col


def _cell_at(cells: list[Cell], cols: list[float], rows: list[float], x: float, y: float) -> int | None:
    j = next((j for j in range(len(COL_HEADS)) if cols[j + 1] <= x < cols[j + 2]), None)
    r = next((r for r in range(len(rows) - 1) if rows[r] <= y < rows[r + 1]), None)
    if j is None or r is None:
        return None
    return next((i for i, c in enumerate(cells) if c.c0 <= j <= c.c1 and c.r0 <= r <= c.r1), None)


def _cell_rect(c: Cell, cols: list[float], rows: list[float]) -> tuple[int, int, int, int]:
    return int(cols[c.c0 + 1]), int(rows[c.r0]), int(cols[c.c1 + 2]), int(rows[c.r1 + 1])


# ── CV: 부호·글자 자리 ─────────────────────────────────────────────────────────

def _frame_top(gray: np.ndarray, bbox: tuple[int, int, int, int]) -> int:
    """채움 상자 위 테두리선의 위끝 — 안티에일리어스 줄까지(바탕 흰색 기준 230 문턱)."""
    x0, y0, x1, _y1 = bbox
    y = y0 - 1
    while y > 0 and (gray[y, x0 + 2:x1 - 2] < 230).mean() > 0.6:
        y -= 1
    return y + 1


def _echelon(gray: np.ndarray, bbox: tuple[int, int, int, int], top: int) -> str:
    """칩 위 점·막대 세기. 위끝은 테두리선 위로 올리고(띠 바닥에 테두리가 끼면 막대가 한 덩이로 붙는다),
    오른쪽을 칩 폭 30% 넓혀 넘긴다(count_echelon_marks 가 지도 부대번호를 피하려 오른쪽 22% 를 잘라 셋째 점이 막대로 보인다)."""
    x0, _y0, x1, y1 = bbox
    return count_echelon_marks(gray, [x0, top, x1 + round((x1 - x0) * 0.3), y1]) or UNKNOWN_ECHELON


def _dashed(gray: np.ndarray, bbox: tuple[int, int, int, int]) -> bool:
    """채움 바로 위 테두리선(검정)이 끊겨 있으면 점선 테두리(2525 계획·추정 부대)."""
    x0, y0, x1, _y1 = bbox
    rows = gray[max(0, y0 - 4):y0 + 1, x0 + 3:x1 - 3]
    return bool(rows.size) and float((rows < _INK).any(axis=0).mean()) < 0.85


def _text_slots(gray: np.ndarray, chips: list[Chip], rects: list[tuple[int, int, int, int]], hl: list[_Line], vl: list[_Line]) -> None:
    """칩 왼쪽·오른쪽 작은 글자 줄 → chip.left / right_top / right_bottom 상자. 칸마다 글자 성분을 찾아 가장 가까운 칩에 붙인다."""
    ink = gray < _INK
    for ln in hl:
        ink[max(0, int(ln.pos) - 3):int(ln.pos) + 4, max(0, ln.a - 2):ln.b + 3] = False
    for ln in vl:
        ink[max(0, ln.a - 2):ln.b + 3, max(0, int(ln.pos) - 3):int(ln.pos) + 4] = False
    for c in chips:                                         # 부호 몸통(테두리선 포함)·제대 표시
        x0, _y0, x1, y1 = c.bbox
        ink[max(0, c.band):y1 + 6, max(0, x0 - 6):x1 + 6] = False
    by_cell: dict[int, list[Chip]] = {}
    for c in chips:
        by_cell.setdefault(c.cell, []).append(c)
    for ci, members in by_cell.items():
        cx0, cy0, cx1, cy1 = rects[ci]
        sub = ink[cy0:cy1, cx0:cx1]
        boxes = [(cx0 + a, cy0 + b, cx0 + a2, cy0 + b2) for a, b, a2, b2, npx in _components(sub) if npx >= _TEXT_MIN_NPIX]
        _assign_text(members, boxes)


def _assign_text(members: list[Chip], boxes: list[tuple[int, int, int, int]]) -> None:
    """글자 상자들을 가장 가까운 칩의 왼쪽(L)·오른쪽(R) 자리에 붙인다 — 칩 세로 범위(위 테두리 - 0.35h ~ 아래 + 0.25h) 안,
    가로 빈틈 ≤ 칩 폭 × _TEXT_GAP_F. 오른쪽은 줄로 묶어 위(right_top)·아래(right_bottom)."""
    sides: dict[tuple[int, str], list[tuple[int, int, int, int]]] = {}
    for bx in boxes:
        best: tuple[float, int, str] | None = None
        for c in members:
            x0, y0, x1, y1 = c.bbox
            ch, cw = y1 - y0, x1 - x0
            if bx[3] < c.top - 0.35 * ch or bx[1] > y1 + 0.25 * ch:
                continue
            if bx[2] <= x0 + 2:
                gap, side = x0 - bx[2], "L"
            elif bx[0] >= x1 - 2:
                gap, side = bx[0] - x1, "R"
            else:
                continue
            if gap <= _TEXT_GAP_F * cw and (best is None or gap < best[0]):
                best = (gap, c.no, side)
        if best:
            sides.setdefault((best[1], best[2]), []).append(bx)
    for c in members:
        c.left = _union(sides.get((c.no, "L"), []))
        lines = _text_lines(sides.get((c.no, "R"), []))
        c.right_lines = len(lines)
        mid = (c.bbox[1] + c.bbox[3]) / 2
        if len(lines) == 1:
            if (lines[0][1] + lines[0][3]) / 2 < mid:
                c.right_top = lines[0]
            else:
                c.right_bottom = lines[0]
        elif lines:
            c.right_top, c.right_bottom = _union(lines[:-1]), lines[-1]


def _union(boxes: list[tuple[int, int, int, int]]) -> tuple[int, int, int, int] | None:
    if not boxes:
        return None
    return min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)


def _text_lines(boxes: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int]]:
    """글자 성분 → 줄(세로로 겹치는 것끼리), 위에서 아래로."""
    lines: list[list[tuple[int, int, int, int]]] = []
    for b in sorted(boxes, key=lambda b: (b[1] + b[3]) / 2):
        for ln in lines:
            u = _union(ln)
            assert u
            if b[1] < u[3] and u[1] < b[3]:
                ln.append(b)
                break
        else:
            lines.append([b])
    return [u for ln in lines if (u := _union(ln))]


SIDES = ("blue", "red")


def detect_side(arr: np.ndarray) -> str:
    """피아 — 채움색 픽셀 수가 많은 쪽(빨강이 파랑보다 많아야 'red', 같거나 없으면 'blue')."""
    from .diagram import _color_mask

    return "red" if int(_color_mask(arr, "red").sum()) > int(_color_mask(arr, "blue").sum()) else "blue"


def _chip(gray: np.ndarray, fill: np.ndarray, bbox: tuple[int, int, int, int], cell: int, side: str, chart: bool) -> Chip:
    """칩 하나 — 테두리 위끝 · 제대 · 점선 · 몸통 상자 위끝(band), 편성도면 겹친 수(×n)까지. 파랑(사각)은 aetem 그대로, 빨강은 마름모 규칙."""
    top = _frame_top(gray, bbox)
    if side == "red":
        ax, s = _diamond(fill, bbox)
        marks = _mark_rows(gray, bbox, top)
        c = Chip(0, bbox, top, cell, _echelon_red(gray, bbox, top, marks), _dashed_red(gray, fill, bbox, s),
                 band=(marks[0] if marks else top) - 3)
        if chart:
            c.count = _stack_count_red(gray, bbox, ax, s)
        return c
    c = Chip(0, bbox, top, cell, _echelon(gray, bbox, top), _dashed(gray, bbox), band=top - round((bbox[3] - bbox[1]) * 0.75))
    if chart:
        fx0, fx1 = _front_extent(fill, bbox)
        c.dashed = _dashed(gray, (fx0, bbox[1], fx1, bbox[3]))
        c.count = _stack_count(gray, bbox, (fx0, fx1))
    return c


def analyze(raster: bytes, side: str = "auto") -> Layout:
    """편성표 그림 → 칸·부호·제대·글자 자리·소제목(결정적, VLM 없음). side = 'blue' | 'red' | 'auto'(채움색으로 — detect_side).

    괘선 표(aetem 그대로)가 아니면 편성도(계통도 — 괘선 없이 연결선으로 위아래)로 읽어 본다(_analyze_chart). 둘 다 아니면 422."""
    from .diagram import _color_mask

    if side not in (*SIDES, "auto"):
        raise ValueError(f"side: {side!r}")
    im = Image.open(io.BytesIO(raster)).convert("RGB")
    arr = np.asarray(im)
    gray = arr.astype(np.float32).mean(axis=2)
    if side == "auto":
        side = detect_side(arr)
    fill = _color_mask(arr, side)
    try:
        cols, rows, hl, vl = _grid(gray)
    except TaskOrgReadError as grid_err:
        if grid_err.code != "no_grid":          # 괘선은 있는데 열·행 수가 안 맞는 표는 표 오류 그대로
            raise
        chart = _analyze_chart(raster, im, gray, fill, side)
        if chart is None:
            raise grid_err
        return chart
    cells, raw_by_col = _cells(cols, rows, hl, vl)
    rects = [_cell_rect(c, cols, rows) for c in cells]
    chips: list[Chip] = []
    dropped = 0
    found = sorted(extract_symbol_chips(raster, kind=side)["chips"], key=lambda c: (c["bbox"][1], c["bbox"][0]))
    for c in found:
        bbox = tuple(int(v) for v in c["bbox"])
        ci = _cell_at(cells, cols, rows, c["cx"], c["cy"])
        if ci is None:
            dropped += 1
            continue
        chips.append(_chip(gray, fill, bbox, ci, side, chart=False))  # type: ignore[arg-type]
    # 번호 = 칸 차례(행·열) → 칸 안 읽기 차례(위→아래, 왼→오)
    chips.sort(key=lambda c: (cells[c.cell].r0, cells[c.cell].c0, (c.bbox[1] + c.bbox[3]) // 40, c.bbox[0]))
    for i, c in enumerate(chips, 1):
        c.no = i
    _text_slots(gray, chips, rects, hl, vl)
    headings = _headings(gray, cells, cols, rows, raw_by_col, chips)
    lines = [(ln.a, ln.first, ln.b, ln.last) for ln in hl] + [(ln.first, ln.a, ln.last, ln.b) for ln in vl]
    n_rows = len(rows) - 1
    row_tiles = _row_tiles(gray, cols, rows) if n_rows != len(REL_HEADS) else []
    return Layout(im.width, im.height, cells, chips, headings, lines, dropped, n_rows=n_rows, row_tiles=row_tiles, side=side)


def _row_tiles(gray: np.ndarray, cols: list[float], rows: list[float]) -> list[Heading]:
    """첫 열(구분) 행마다 글자 상자 → 'R1'… 조각(VLM 이 행 이름으로 읽는다). 글자가 없는 행은 조각 없음 → '행 n'."""
    out: list[Heading] = []
    x0, x1 = int(cols[0]), int(cols[1])
    for r, (ya, yb) in enumerate(pairwise(rows)):
        sub = gray[int(ya) + 6:int(yb) - 5, x0 + 6:x1 - 5] < _INK
        if sub.sum() < _HEADING_INK:
            continue
        ys_, xs_ = np.where(sub)
        box = (x0 + 6 + int(xs_.min()), int(ya) + 6 + int(ys_.min()), x0 + 6 + int(xs_.max()) + 1, int(ya) + 6 + int(ys_.max()) + 1)
        out.append(Heading(f"R{r + 1}", box, r))
    return out


def _headings(gray: np.ndarray, cells: list[Cell], cols: list[float], rows: list[float],
              raw_by_col: list[list[float]], chips: list[Chip]) -> list[Heading]:
    """부호 없는 작은 칸(열 안 실제 가로선 사이)에 글자가 있으면 소제목 — 바로 아래 칸이 속한 표 칸에 붙인다."""
    out: list[Heading] = []
    for j, ys in enumerate(raw_by_col):
        x0, x1 = int(cols[j + 1]), int(cols[j + 2])
        bands = list(pairwise(ys))
        for k, (ya, yb) in enumerate(bands):
            if any(x0 <= (c.bbox[0] + c.bbox[2]) / 2 < x1 and ya <= (c.bbox[1] + c.bbox[3]) / 2 < yb for c in chips):
                continue
            sub = gray[int(ya) + 8:int(yb) - 7, x0 + 8:x1 - 7] < _INK
            if sub.sum() < _HEADING_INK:
                continue
            ys_, xs_ = np.where(sub)
            box = (x0 + 8 + int(xs_.min()), int(ya) + 8 + int(ys_.min()), x0 + 8 + int(xs_.max()) + 1, int(ya) + 8 + int(ys_.max()) + 1)
            below = bands[k + 1] if k + 1 < len(bands) else (ya, yb)
            ci = _cell_at(cells, cols, rows, (x0 + x1) / 2, (below[0] + below[1]) / 2)
            if ci is not None:
                out.append(Heading(f"H{len(out) + 1}", box, ci))
    return out


# ── CV: 편성도(계통도 — 괘선 없이 연결선으로 위아래) ──────────────────────────────
# MDMP 추가(aetem 에 없다). 칩 · 제대 · 점선 · 옆 글자 자리는 표 그림과 같은 CV, 거기에
#   겹친 칩(×n) = 앞 칩 아래로 보이는 뒤 칩 아래 테두리(가로 긴 검은 줄) 수,
#   위아래 = 칩 몸통(제대 띠 포함)을 지운 검은 가는 선 성분 — 한 성분이 어느 칩 아래(또는 오른쪽)에서 나와 어느 칩 위(또는
#   왼쪽)에 닿으면 앞이 부모, 뒤가 자식(버스 선 하나가 부모 하나 · 자식 여럿을 잇는다 — 꺾인 선(elbow)도 같은 규칙).
# 병과 · 글자는 표 그림과 같은 VLM 1회(같은 번호판 그림 규칙) — 번호는 뿌리(가장 위) → 자식 왼→오 차례(깊이 우선).

def _front_extent(blue: np.ndarray, bbox: tuple[int, int, int, int]) -> tuple[int, int]:
    """겹친 칩에서 맨 앞 칩의 채움 가로 범위 — 뒤 칩은 오른쪽 아래로 밀려 있어 채움 맨 윗줄엔 앞 칩만 있다."""
    x0, y0, x1, _y1 = bbox
    xs = np.where(blue[y0:y0 + 3, x0:x1].any(axis=0))[0]
    if not len(xs):
        return x0, x1
    return x0 + int(xs.min()), x0 + int(xs.max()) + 1


def _stack_count(gray: np.ndarray, bbox: tuple[int, int, int, int], front: tuple[int, int]) -> int:
    """겹쳐 그린 칩 수 — 앞 칩 아래 절반부터 상자 아래까지, 앞 칩 폭 80% 넘는 가로 검은 줄 묶음(테두리) 수. 최소 1."""
    x0, y0, x1, y1 = bbox
    fw = front[1] - front[0]
    sub = gray[y0 + round(fw * 0.5):min(gray.shape[0], y1 + 4), max(0, x0 - 3):x1 + 4] < _INK
    wide = [max((e - s for s, e in _runs(row, 1)), default=0) >= _STACK_WIDE_F * fw for row in sub]
    groups = sum(1 for k, v in enumerate(wide) if v and (k == 0 or not wide[k - 1]))
    return max(1, groups)


# ── 적 마름모(빨간 칩) — 사각 칩과 다른 셋: 제대 띠 · 겹친 수 · 점선 ───────────────

def _diamond(fill: np.ndarray, bbox: tuple[int, int, int, int]) -> tuple[int, int]:
    """앞 마름모의 (꼭짓점 x, 반 대각 s — 꼭짓점에서 왼쪽 꼭짓점까지 세로 거리). 겹친 칩은 오른쪽 아래로 밀려 있어
    채움 맨 윗줄 · 맨 왼쪽 열은 앞 칩 것이다."""
    x0, y0, x1, y1 = bbox
    xs = np.where(fill[y0:y0 + 2, x0:x1].any(axis=0))[0]
    ax = x0 + (int(xs.min()) + int(xs.max())) // 2 if len(xs) else (x0 + x1) // 2
    ys = np.where(fill[y0:y1, x0:x0 + 2].any(axis=1))[0]
    s = (int(ys.min()) + int(ys.max())) // 2 if len(ys) else (y1 - y0) // 2
    return ax, max(4, s)


def _groups(mask: np.ndarray) -> list[tuple[int, int]]:
    """1차원 참 구간 [a, b) 목록 — _runs 와 달리 빈 칸 하나로도 가른다(겹친 마름모 테두리는 4~5px 간격, 제대 표시와 꼭짓점은 몇 줄 차이)."""
    d = np.diff(np.concatenate([[0], mask.astype(np.int8), [0]]))
    return [(int(a), int(b)) for a, b in zip(np.where(d == 1)[0], np.where(d == -1)[0])]


def _stack_count_red(gray: np.ndarray, bbox: tuple[int, int, int, int], ax: int, s: int) -> int:
    """겹친 마름모 수 — 앞 칩 가운데서 오른쪽 아래 대각선(1,1)을 따라 앞 칩 테두리 조금 앞(s/2 − 1)부터 상자 끝까지 검은 구간 수.
    뒤 칩은 오른쪽 아래로 밀려 아래오른쪽 테두리(대각선과 직교)가 다 보인다(실측 anx-b1: 테두리 t = s/2 + 2~3, 5px 간격).
    병과 그림(기갑 타원 아래 변)은 t ≤ s/2 − 3 안쪽. 최소 1."""
    x0, y0, x1, y1 = bbox
    cx, cy = ax, y0 + s
    t_max = min(gray.shape[1] - 1 - cx, gray.shape[0] - 1 - cy, x1 + 4 - cx, y1 + 4 - cy)
    t = np.arange(max(0, s // 2 - 1), t_max + 1)
    if not len(t):
        return 1
    return max(1, len(_groups(gray[cy + t, cx + t] < _INK)))


def _dashed_red(gray: np.ndarray, fill: np.ndarray, bbox: tuple[int, int, int, int], s: int) -> bool:
    """앞 마름모 왼쪽 위 변(꼭짓점 ~ 왼쪽 꼭짓점, 겹친 칩이 덮지 않는 변)을 따라 채움 왼끝 바로 바깥에 테두리(검정)가 있는 줄의
    비율이 85% 미만이면 점선."""
    x0, y0, x1, _y1 = bbox
    hits = total = 0
    for y in range(y0 + 4, y0 + s - 3):
        xs = np.where(fill[y, x0:x1])[0]
        if not len(xs):
            continue
        xl = x0 + int(xs.min())
        total += 1
        hits += bool((gray[y, max(0, xl - 5):xl + 1] < _INK).any())
    return total > 0 and hits / total < 0.85


def _mark_rows(gray: np.ndarray, bbox: tuple[int, int, int, int], top: int) -> tuple[int, int] | None:
    """칩 위 띠(0.6h — count_echelon_marks 와 같다)에서 제대 표시 줄 묶음 (y0, y1) — 어두운 줄을 빈 줄로 가른 묶음 중
    칩에 가장 가까운 것. 채움 위끝(top)에 붙은 묶음(마름모 꼭짓점 테두리 — 채움 위로 3~5줄, 제대 표시와는 빈 줄 몇 개 차이)과
    띠 맨 윗줄에 닿는 묶음(버스 선 꼬리 · 위 칩 꼭짓점)은 버린다. 없으면 None."""
    x0, y0, x1, y1 = bbox
    cw, ch = x1 - x0, y1 - y0
    ya = max(0, top - int(ch * 0.6))
    if top <= ya:
        return None
    rows = (gray[ya:top, x0 + round(cw * 0.1):x1 - round(cw * 0.1)] < _CONN_INK).any(axis=1)
    groups = [(ya + a, ya + b) for a, b in _groups(rows)]
    if groups and groups[-1][1] == top:
        groups.pop()
    if groups and groups[0][0] == ya and ya > 0:
        groups.pop(0)
    return groups[-1] if groups else None


def _echelon_red(gray: np.ndarray, bbox: tuple[int, int, int, int], top: int, marks: tuple[int, int] | None) -> str:
    """마름모 제대 — 띠에서 제대 표시 묶음 위를 지운 뒤 count_echelon_marks(사각 칩과 같은 호출 — _echelon)."""
    if marks is None:
        return UNKNOWN_ECHELON
    x0, _y0, x1, y1 = bbox
    xb = x1 + round((x1 - x0) * 0.3) + 1
    ya = top - int((y1 - top) * 0.6)                  # count_echelon_marks 띠 시작(그림 위로 벗어나면 흰 줄로 채운다)
    sub = np.full((y1 - ya, xb - x0), 255.0, dtype=np.float32)
    src = gray[max(0, ya):y1, x0:xb]
    sub[max(0, ya) - ya:, :src.shape[1]] = src
    sub[:max(0, marks[0] - 2 - ya)] = 255.0
    return count_echelon_marks(sub, [0, top - ya, xb - x0 - 1, y1 - ya]) or UNKNOWN_ECHELON


def _ink_components(mask: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """검은 픽셀 8-연결성분 → (ys, xs) 목록. 선·글자 픽셀만 돌므로(전체 화소 아님) 큰 그림도 빠르다."""
    ys, xs = np.nonzero(mask)
    todo = set(zip(ys.tolist(), xs.tolist()))
    out: list[tuple[np.ndarray, np.ndarray]] = []
    while todo:
        start = todo.pop()
        q = deque([start])
        comp = [start]
        while q:
            cy, cx = q.popleft()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    p = (cy + dy, cx + dx)
                    if p in todo:
                        todo.remove(p)
                        q.append(p)
                        comp.append(p)
        arr = np.array(comp, dtype=np.int32)
        out.append((arr[:, 0], arr[:, 1]))
    return out


def _body_box(c: Chip) -> tuple[int, int, int, int]:
    """칩 몸통 + 제대 띠 + 테두리 — 연결선 · 글자를 찾을 때 지우는 상자(_text_slots 와 같은 여유)."""
    x0, _y0, x1, y1 = c.bbox
    return max(0, x0 - 6), max(0, c.band), x1 + 6, y1 + 6


def _attach_sides(ys: np.ndarray, xs: np.ndarray, c: Chip) -> set[str]:
    """선 성분이 칩의 어느 쪽에 닿는가 — 몸통 상자 바로 위('top') · 아래('bottom') · 왼쪽('left') · 오른쪽('right') 빈틈 안의 픽셀."""
    bx0, by0, bx1, by1 = _body_box(c)
    gap = max(_CONN_GAP_MIN, round((c.bbox[3] - c.top) * _CONN_GAP_F))
    sides: set[str] = set()
    in_x = (xs >= bx0) & (xs < bx1)              # 몸통 상자 폭 — 꺾인 선은 테두리 바깥 모서리를 타고 내려간다
    in_y = (ys >= c.top) & (ys < c.bbox[3])
    if np.any(in_x & (ys >= by0 - gap) & (ys < by0)):
        sides.add("top")
    if np.any(in_x & (ys >= by1) & (ys < by1 + gap)):
        sides.add("bottom")
    if np.any(in_y & (xs >= bx0 - _CONN_GAP_MIN) & (xs < bx0)):
        sides.add("left")
    if np.any(in_y & (xs >= bx1) & (xs < bx1 + _CONN_GAP_MIN)):
        sides.add("right")
    return sides


def _link_chips(gray: np.ndarray, chips: list[Chip]) -> list[tuple[np.ndarray, np.ndarray]]:
    """연결선 성분으로 chip.parent(칩 목록 인덱스 — 번호는 아직 없다) 를 정한다. 반환 = 연결선으로 쓴 성분(픽셀)."""
    ink = gray < _CONN_INK
    for c in chips:
        bx0, by0, bx1, by1 = _body_box(c)
        ink[by0:by1, bx0:bx1] = False
    used: list[tuple[np.ndarray, np.ndarray]] = []
    best: dict[int, tuple[float, int]] = {}                 # 자식 → (부모 cy, 부모)
    for ys, xs in _ink_components(ink):
        if len(ys) < 8:
            continue
        att = {i: _attach_sides(ys, xs, c) for i, c in enumerate(chips)}
        parents = [i for i, s in att.items() if s & {"bottom", "right"}]
        children = [i for i, s in att.items() if s & {"top", "left"} and i not in parents]
        if not parents or not children:
            continue
        used.append((ys, xs))
        for k in children:
            cy = (chips[k].bbox[1] + chips[k].bbox[3]) / 2
            above = [(chips[p].bbox[1] + chips[p].bbox[3]) / 2 for p in parents]
            cand = [(pcy, p) for pcy, p in zip(above, parents) if pcy < cy]
            if cand:
                pick = max(cand)                            # 바로 위(가장 가까운) 부모
                if k not in best or pick[0] > best[k][0]:
                    best[k] = pick
    for k, (_cy, p) in best.items():
        chips[k].parent = p
    return used


def _analyze_chart(raster: bytes, im: Image.Image, gray: np.ndarray, fill: np.ndarray, side: str) -> Layout | None:
    """편성도 그림 → 칩(제대 · 점선 · ×n · 부모) · 글자 자리 · 연결선 조각. 칩이 없으면 None(괘선 오류를 그대로 낸다).
    fill = 그 쪽 채움색 마스크(겹친 칩의 앞 칩 범위), side = 'blue' | 'red'."""
    found = sorted(extract_symbol_chips(raster, kind=side)["chips"], key=lambda c: (c["bbox"][1], c["bbox"][0]))
    if not found:
        return None
    chips = [_chip(gray, fill, tuple(int(v) for v in c["bbox"]), 0, side, chart=True) for c in found]  # type: ignore[arg-type]
    used = _link_chips(gray, chips)
    # 번호 = 뿌리(위 → 왼쪽) 부터 깊이 우선, 자식은 왼 → 오
    kids: dict[int | None, list[int]] = {}
    for i, c in enumerate(chips):
        kids.setdefault(c.parent, []).append(i)
    order: list[int] = []

    def walk(i: int) -> None:
        order.append(i)
        for k in sorted(kids.get(i, []), key=lambda k: (chips[k].bbox[0], chips[k].bbox[1])):
            walk(k)
    for r in sorted(kids.get(None, []), key=lambda k: (chips[k].bbox[1], chips[k].bbox[0])):
        walk(r)
    no_of = {i: n for n, i in enumerate(order, 1)}
    for i, c in enumerate(chips):
        c.no = no_of[i]
        c.parent = None if c.parent is None else no_of[c.parent]
    chips.sort(key=lambda c: c.no)
    # 옆 글자 자리 — 연결선을 지운 그림에서 표 한 칸(그림 전체)으로 찾는다
    clean = gray.copy()
    lines: list[tuple[int, int, int, int]] = []
    for ys, xs in used:
        clean[ys, xs] = 255.0
        for y in np.unique(ys):                                        # 줄마다 구간 → 번호판 그림에서 지울 상자
            row = np.sort(xs[ys == y])
            for a, b in _runs(np.isin(np.arange(row.min(), row.max() + 1), row), 1):
                lines.append((int(row.min()) + a, int(y), int(row.min()) + b - 1, int(y)))
    _chart_text_slots(clean, chips)
    return Layout(im.width, im.height, [], chips, [], lines, 0, kind="chart", side=side)


def _words(boxes: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int]]:
    """글자 성분 → 낱말(세로로 겹치고 가로 빈틈이 글자 높이 80%(최소 8px) 안이면 한 낱말 — 'm' 의 옅은 첫 획이 문턱에
    걸려 7px 빈틈이 생긴다, 실측). 왼쪽부터."""
    out: list[tuple[int, int, int, int]] = []
    for b in sorted(boxes, key=lambda b: b[0]):
        for i, w in enumerate(out):
            if b[1] < w[3] and w[1] < b[3] and b[0] - w[2] <= max(8, 0.8 * max(w[3] - w[1], b[3] - b[1])):
                out[i] = _union([w, b])  # type: ignore[list-item]
                break
        else:
            out.append(b)
    return out


def _chart_text_slots(gray: np.ndarray, chips: list[Chip]) -> None:
    """편성도 칩 옆 글자 자리 — 그림 전체를 한 칸으로 보되 글자 성분을 낱말로 묶은 뒤 붙인다(칩 사이 '105mm' 가 이웃 칩에
    글자 하나씩 갈라져 붙지 않게). 연결선은 이미 지워져 있어야 한다."""
    ink = gray < _INK
    for c in chips:
        bx0, by0, bx1, by1 = _body_box(c)
        ink[by0:by1, bx0:bx1] = False
    boxes = [(int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
             for ys, xs in _ink_components(ink) if len(ys) >= _TEXT_MIN_NPIX]
    _assign_text(chips, _words(boxes))


# ── VLM 그림(칩 번호판) ────────────────────────────────────────────────────────

def _tile_box(c: Chip) -> tuple[int, int, int, int]:
    """칩 + 옆 글자 상자. 제대 표시는 VLM 이 읽지 않으므로 위 테두리선 바로 위까지만."""
    boxes = [(c.bbox[0], c.top, c.bbox[2], c.bbox[3]), *(b for b in (c.left, c.right_top, c.right_bottom) if b)]
    return (min(b[0] for b in boxes) - 10, min(b[1] for b in boxes) - 8,
            max(b[2] for b in boxes) + 10, max(b[3] for b in boxes) + 8)


def tile_sheet(raster: bytes, layout: Layout, scale: int = 2, width: int = 1800) -> bytes:
    """칩·소제목을 잘라 번호(#n·Hn)를 붙여 한 장으로(PNG). 같은 래스터·같은 규칙이면 같은 그림."""
    im = Image.open(io.BytesIO(raster)).convert("RGB")
    clean = ImageDraw.Draw(im)
    for a, b, a2, b2 in layout.lines:                          # 괘선은 지운다 — 조각 가장자리에 걸려 글자로 읽히지 않게
        clean.rectangle((a - 2, b - 2, a2 + 2, b2 + 2), fill="white")
    items = [(f"#{c.no}", _tile_box(c), c.no) for c in layout.chips] \
        + [(h.no, (h.bbox[0] - 8, h.bbox[1] - 6, h.bbox[2] + 8, h.bbox[3] + 6), 0) for h in layout.headings + layout.row_tiles]
    font = ImageFont.load_default(size=26)
    tiles = []
    for label, (a, b, a2, b2), own in items:
        box = (max(0, a), max(0, b), min(im.width, a2), min(im.height, b2))
        crop = im.crop(box)
        d = ImageDraw.Draw(crop)
        for o in layout.chips:                                 # 이웃 부호(몸통·제대·옆 글자)는 지운다
            if o.no == own:
                continue
            for ob in ((o.bbox[0] - 6, o.band, o.bbox[2] + 6, o.bbox[3] + 6),
                       *(t for t in (o.left, o.right_top, o.right_bottom) if t)):
                d.rectangle((ob[0] - box[0] - 1, ob[1] - box[1] - 1, ob[2] - box[0] + 1, ob[3] - box[1] + 1), fill="white")
        mine = next((c for c in layout.chips if c.no == own), None)
        if mine:                                               # 이웃을 지우다 덮인 제 몸통·글자는 되살린다
            for ob in ((mine.bbox[0] - 6, mine.top, mine.bbox[2] + 6, mine.bbox[3] + 6),
                       *(t for t in (mine.left, mine.right_top, mine.right_bottom) if t)):
                crop.paste(im.crop(ob), (ob[0] - box[0], ob[1] - box[1]))
        crop = crop.resize((crop.width * scale, crop.height * scale), Image.LANCZOS)
        t = Image.new("RGB", (crop.width + 16, crop.height + 44), "white")
        t.paste(crop, (8, 40))
        d = ImageDraw.Draw(t)
        d.text((8, 4), label, fill=(220, 0, 0), font=font)
        d.rectangle((0, 0, t.width - 1, t.height - 1), outline=(160, 160, 160))
        tiles.append(t)
    rows_: list[list[Image.Image]] = [[]]
    for t in tiles:
        if rows_[-1] and sum(x.width for x in rows_[-1]) + t.width > width:
            rows_.append([])
        rows_[-1].append(t)
    sheet = Image.new("RGB", (width, sum(max((t.height for t in r), default=0) for r in rows_) or 1), "white")
    y = 0
    for r in rows_:
        x = 0
        for t in r:
            sheet.paste(t, (x, y))
            x += t.width
        y += max((t.height for t in r), default=0)
    buf = io.BytesIO()
    sheet.save(buf, format="PNG")
    return buf.getvalue()


# ── 판독 → 표 ─────────────────────────────────────────────────────────────────

def norm_text(v: Any) -> str:
    """판독 글자 다듬기 — 대시 변종은 '-', 공백 하나, '( - )' → '(-)', '10 - 3' → '10-3'."""
    s = _DASH_RE.sub("-", str(v or "")).strip()
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\(\s*-\s*\)", "(-)", s)
    return re.sub(r"\s*-\s*(?=\d)", "-", s)


@dataclass
class Unit:
    branch: str
    echelon: str
    designation: str = ""
    reinforced_reduced: str = ""
    higher_formation: str = ""
    left_text: str = ""
    note: str = ""
    dashed: bool = False
    side: str = "blue"

    def attrs(self) -> dict[str, Any]:
        return {"side": self.side, "branch": self.branch, "echelon": self.echelon, "designation": self.designation,
                "reinforced_reduced": self.reinforced_reduced, "higher_formation": self.higher_formation,
                "left_text": self.left_text, "note": self.note, "dashed": self.dashed}


def to_unit(chip: Chip, reading: dict | None, side: str = "blue") -> Unit:
    """칩(CV: 제대·점선·글자 자리) + VLM 판독(병과·부호 안 글자·왼쪽·오른쪽 글자) → osym 속성(side = 그림의 피아).

    병과: 부호 안 글자가 글자 부호면 그 병과, 아니면 VLM 코드(명부에 없으면 미상). 글자는 CV 가 본 자리만 쓴다.
    왼쪽 글자는 번호면 부대 번호(T), 아니면 임무 글(본부·군수지원). 오른쪽 위 = 증감(F), 아래 = 상급부대(M) — 한글이면 비고.
    """
    r = reading or {}
    inner = norm_text(r.get("inner")).replace(" ", "")
    branch = TEXT_BRANCH.get(inner.upper(), TEXT_BRANCH.get(inner)) or str(r.get("branch") or "").strip()
    if not branch or not is_known_branch(branch):
        branch = UNKNOWN_BRANCH
    u = Unit(branch=branch, echelon=chip.echelon, dashed=chip.dashed, side=side)
    if chip.left:
        left = norm_text(r.get("left"))
        if _NUM_CHAIN_RE.match(left):
            u.designation = left
        else:
            u.left_text = left
    right = [norm_text(x) for x in (r.get("right") or []) if norm_text(x)] if isinstance(r.get("right"), list) \
        else [t for t in [norm_text(r.get("right"))] if t]
    if chip.right_lines and right:
        if chip.right_lines == 1:
            slots = [("top" if chip.right_top else "bottom", " ".join(right))]
        elif len(right) == 1:                     # CV 는 두 줄, VLM 은 한 줄만 읽음 — 번호 사슬이면 아래(M), 아니면 위(F)
            slots = [("bottom" if _NUM_CHAIN_RE.match(right[0]) else "top", right[0])]
        else:
            slots = [("top", " ".join(right[:-1])), ("bottom", right[-1])]
        notes: list[str] = []
        for slot, txt in slots:
            if _HANGUL_RE.search(txt):
                notes.append(txt)
            elif slot == "bottom" and _NUM_CHAIN_RE.match(txt):
                u.higher_formation = txt
            elif not u.reinforced_reduced:
                u.reinforced_reduced = txt
            else:
                notes.append(txt)
        if notes:
            u.note = f"[{' '.join(notes)}]"
    return u


def _cell(paras: list[list[dict]], colspan: int = 1, rowspan: int = 1, bold: bool = False) -> dict[str, Any]:
    def para(inl: list[dict]) -> dict[str, Any]:
        if bold:
            inl = [{**n, "marks": [{"type": "bold"}]} if n.get("type") == "text" else n for n in inl]
        return {"type": "paragraph", "content": inl} if inl else {"type": "paragraph"}
    return {"type": "tableCell",
            "attrs": {"align": "center", "valign": "middle", "colspan": colspan, "rowspan": rowspan, "colwidth": None},
            "content": [para(p) for p in (paras or [[]])]}


def _txt(t: str) -> dict[str, Any]:
    return {"type": "text", "text": t}


def _cell_paras(items: list[tuple[str, Unit | str]]) -> list[list[dict]]:
    """칸 안 차례대로 — 소제목은 제 단락, 이어지는 부호들은 한 단락에 띄어 늘어놓는다(직접 작성 표와 같은 모양)."""
    out: list[list[dict]] = []
    run: list[dict] = []
    for kind, v in items:
        if kind == "heading":
            if run:
                out.append(run)
                run = []
            out.append([_txt(str(v))])
        else:
            if run:
                run.append(_txt(" "))
            run.append({"type": "osym", "attrs": v.attrs()})  # type: ignore[union-attr]
    if run:
        out.append(run)
    return out


_PLUS_MINUS_RE = re.compile(r"^\(?[+\-]\)?$")


def to_chart_unit(chip: Chip, reading: dict | None, side: str = "blue") -> tuple[Unit, str]:
    """편성도 칩 → (osym 속성, 부호 옆에 글로 둘 것). 표 칩과 같은 규칙(to_unit)인데 오른쪽 글자가 증감 (+)·(-) 이 아니면
    (105mm 같은 장비 표기) 속성이 아니라 부호 옆 글(text)로 둔다 — 비고([…])도 글로."""
    u = to_unit(chip, reading, side)
    extra: list[str] = []
    if u.reinforced_reduced and not _PLUS_MINUS_RE.match(u.reinforced_reduced):
        extra.append(u.reinforced_reduced)
        u.reinforced_reduced = ""
    if u.note:
        extra.append(u.note[1:-1] if u.note.startswith("[") and u.note.endswith("]") else u.note)
        u.note = ""
    return u, " ".join(extra)


def _chart_inline(u: Unit, count: int, text: str) -> list[dict]:
    run: list[dict] = [{"type": "osym", "attrs": u.attrs()}]
    if count > 1:
        run.append(_txt(f" ×{count}"))
    if text:
        run.append(_txt(f" {text}"))
    return run


def _build_chart_table(layout: Layout, readings: dict[str, dict], title: str) -> tuple[dict[str, Any], dict[str, int]]:
    """편성도 → 2행 표: 1행 = 본부(뿌리) 한 칸(열 병합), 2행 = 예하부대(본부의 자식 + 이어지지 않은 뿌리) 왼→오 한 칸씩,
    그 아래 부대(손자…)는 같은 칸의 다음 단락에 '└ '(깊이만큼 들여) 로. report.tree 도 같이 만든다."""
    units = {c.no: to_chart_unit(c, readings.get(str(c.no)), layout.side) for c in layout.chips}
    kids: dict[int | None, list[Chip]] = {}
    for c in layout.chips:
        kids.setdefault(c.parent, []).append(c)
    for v in kids.values():
        v.sort(key=lambda c: (c.bbox[0], c.bbox[1]))
    roots = sorted(kids.get(None, []), key=lambda c: (c.bbox[1], c.bbox[0]))

    def node(c: Chip) -> dict[str, Any]:
        u, text = units[c.no]
        return {"no": c.no, "branch": u.branch, "echelon": u.echelon, "count": c.count, "designation": u.designation,
                "text": text, "children": [node(k) for k in kids.get(c.no, [])]}

    def paras(c: Chip, depth: int = 0) -> list[list[dict]]:
        u, text = units[c.no]
        run = _chart_inline(u, c.count, text)
        if depth:
            run.insert(0, _txt("　" * (depth - 1) + "└ "))
        out = [run]
        for k in kids.get(c.no, []):
            out.extend(paras(k, depth + 1))
        return out

    tree = [node(r) for r in roots]
    if not roots:
        rows: list[dict] = []
        second: list[Chip] = []
    else:
        hq = roots[0]
        second = sorted(kids.get(hq.no, []) + roots[1:], key=lambda c: (c.bbox[0], c.bbox[1]))
        hq_u, hq_text = units[hq.no]
        rows = [{"type": "tableRow", "content": [_cell([_chart_inline(hq_u, hq.count, hq_text)], colspan=max(1, len(second)))]}]
        if second:
            rows.append({"type": "tableRow", "content": [_cell(paras(c)) for c in second]})
    read = sum(1 for c in layout.chips if str(c.no) in readings)
    counts = {"units": len(layout.chips), "read": read, "cells": (1 if roots else 0) + len(second), "dropped": 0}
    table = {"type": "table", "attrs": {"title": title}, "content": rows}
    return table, {**counts, "tree": tree}             # type: ignore[dict-item]


def _row_heads(layout: Layout, readings: dict[str, dict]) -> list[str]:
    """행 이름 — 5행이면 aetem 그대로 REL_HEADS, 아니면 첫 열 조각(R1…)을 VLM 이 읽은 글자, 못 읽었으면 '행 n'."""
    if layout.n_rows == len(REL_HEADS) and not layout.row_tiles:
        return REL_HEADS
    return [norm_text((readings.get(f"R{k + 1}") or {}).get("text")) or f"행 {k + 1}" for k in range(layout.n_rows)]


def build_table(layout: Layout, readings: dict[str, dict], title: str = UNCONFIRMED_TITLE) -> tuple[dict[str, Any], dict[str, int]]:
    """칸(CV) + 판독(VLM, 번호 → 글자) → 표 노드·셈. 머리(구분 + 여섯 열) + 관계 행(5행이 기본, 2~6행), 합친 칸은 왼쪽 위 자리에 한 번.

    편성도(layout.kind == 'chart')면 _build_chart_table(2행 표 + tree)."""
    if layout.kind == "chart":
        return _build_chart_table(layout, readings, title)
    content: dict[int, list[tuple[float, float, tuple[str, Unit | str]]]] = {}
    for c in layout.chips:
        content.setdefault(c.cell, []).append((c.bbox[1], c.bbox[0], ("unit", to_unit(c, readings.get(str(c.no)), layout.side))))
    for h in layout.headings:
        text = norm_text((readings.get(h.no) or {}).get("text"))
        if text:
            content.setdefault(h.cell, []).append((h.bbox[1], h.bbox[0], ("heading", text)))
    starts = {(c.r0, c.c0): (i, c) for i, c in enumerate(layout.cells)}
    covered = {(r, j) for c in layout.cells for r in range(c.r0, c.r1 + 1) for j in range(c.c0, c.c1 + 1)} - set(starts)
    rows = [{"type": "tableRow", "content": [_cell([[_txt(h)]], bold=True) for h in ["구분", *COL_HEADS]]}]
    for r, head in enumerate(_row_heads(layout, readings)):
        row = [_cell([[_txt(head)]], bold=True)]
        for j in range(len(COL_HEADS)):
            if (r, j) in covered:
                continue
            if (r, j) not in starts:
                row.append(_cell([[]]))
                continue
            i, c = starts[(r, j)]
            items = [it for _y, _x, it in sorted(content.get(i, []), key=lambda t: (t[0] // 40, t[1]))]
            row.append(_cell(_cell_paras(items), c.c1 - c.c0 + 1, c.r1 - c.r0 + 1))
        rows.append({"type": "tableRow", "content": row})
    read = sum(1 for c in layout.chips if str(c.no) in readings)
    counts = {"units": len(layout.chips), "read": read, "cells": len(layout.cells), "dropped": layout.dropped}
    return {"type": "table", "attrs": {"title": title}, "content": rows}, counts


def readings_from_response(content: str) -> dict[str, dict]:
    """VLM 응답 원문 → 번호('1'·'H1') → 판독. 못 읽으면 TaskOrgReadError(502)."""
    obj, status = parse_json_with_status(content or "")
    items = obj.get("items") if isinstance(obj, dict) else None
    if status == "failed" or not isinstance(items, list):
        raise TaskOrgReadError(502, "그림 판독 응답을 읽지 못했습니다")
    out: dict[str, dict] = {}
    for it in items:
        if isinstance(it, dict) and it.get("no") is not None:
            out[str(it["no"]).lstrip("#").strip()] = it
    return out


# ── 판독(캐시 → VLM 1회) ──────────────────────────────────────────────────────

def raster_key(raster: bytes) -> str:
    return hashlib.sha256(raster).hexdigest()


def _object_key(sha: str, method: str = METHOD) -> str:
    return f"{_OBJECT_PREFIX}{method}-{sha}.json"


def _load_cached(sha: str, method: str = METHOD) -> dict | None:
    try:
        return json.loads(storage.get_object_bytes(_object_key(sha, method)))
    except Exception as exc:  # noqa: BLE001 — 없음·저장소 장애 모두 '캐시 없음'
        logger.debug("과업편성표 판독 캐시 없음 %s (%s)", sha[:12], type(exc).__name__)
        return None


async def read_task_org(raster: bytes, side: str = "auto") -> dict[str, Any]:
    """편성표 그림 래스터 → {raster_sha256, cached, vlm_calls, truncated, table, units, read, cells, dropped, headings, kind, side, tree}.

    칸·제대·글자 자리는 CV(매번 다시 — 결정적), 병과·글자는 VLM 1회. 같은 래스터의 저장된 응답이 있으면 VLM 을 부르지 않는다
    (캐시 열쇠에 피아가 든다 — layout.method). side = 'blue' | 'red' | 'auto'.
    """
    import asyncio

    layout = await asyncio.to_thread(analyze, raster, side)
    sha = raster_key(raster)
    saved = _load_cached(sha, layout.method)
    calls = 0
    if saved is None:
        if not settings.LLM_ENABLED:
            raise TaskOrgReadError(503, "그림 판독(VLM)이 꺼져 있습니다")
        sheet = await asyncio.to_thread(tile_sheet, raster, layout)
        content, truncated = await call_extract_vision(
            [sheet], build_task_org_prompt(len(layout.chips), len(layout.headings), len(layout.row_tiles), side=layout.side),
            TASK_ORG_SYSTEM_PROMPT, max_tokens=VLM_MAX_TOKENS, image_format="png")
        calls = 1
        logger.info("opord: 과업편성표 그림 판독 VLM 호출 raster=%s chips=%d truncated=%s", sha[:12], len(layout.chips), truncated)
        if not content:
            raise TaskOrgReadError(503, "그림 판독(VLM) 응답이 없습니다")
        readings = readings_from_response(content)            # 못 읽는 응답은 저장하지 않는다
        saved = {"content": content, "truncated": truncated, "model": settings.LLM_MODEL, "method": layout.method, "at": time.time()}
        storage.put_object(_object_key(sha, layout.method), json.dumps(saved, ensure_ascii=False).encode("utf-8"), "application/json")
    else:
        readings = readings_from_response(saved.get("content") or "")
    table, counts = build_table(layout, readings)
    return {"raster_sha256": sha, "cached": calls == 0, "vlm_calls": calls, "truncated": bool(saved.get("truncated")),
            "table": table, "headings": len(layout.headings), "kind": layout.kind, "side": layout.side, "tree": [], **counts}
