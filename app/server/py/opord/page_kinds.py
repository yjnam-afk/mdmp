"""명령서 PDF 쪽 가르기 — 쪽마다 종류 하나와 부록 소속 (FP-078 W2, 결정적·LLM/VLM 없음).

본문 판독(LLM 텍스트 레인)은 부록을 걷어낸다(b3f1672e — 부록의 상황·임무·실시가 되풀이돼 중복 추출·응답 잘림).
그 규칙은 그대로 두고, 여기서는 부록 쪽을 버리지 않고 종류를 붙여 남긴다 — 부록 글·표 → 부록 서식(W3),
지도 그림 → 도면(W4)의 입력이다.

1) 본문 경계 = '수령 후 보고' 쪽(pages.strip_appendix_pages 와 같은 규칙). 그 문구가 없는 문서는 부록 머리 단서
   (그림 쪽·좌표표·서명만 있는 쪽·쪽 머리의 '부록 X'·'1.' 번호 다시 시작)가 처음 나오는 쪽 앞까지 — split_body.
2) 본문 뒤 쪽의 종류 — 단서는 쪽 머리·꼬리 반복 줄(비밀등급·문서 번호)을 뺀 글로 본다.
   그림: 쪽 면적의 FIGURE_MIN_AREA 이상인 배치 이미지 + 서명 줄 밖 글이 FIGURE_MAX_CHARS 미만.
         부록·별지 이름에 '편성'이 있거나 그림이 지도보다 덜 납작하면(가로/세로 < MAP_MIN_ASPECT) 편성표 그림, 아니면 지도 그림.
         실측(inje_4): 지도 2125×864~868(2.45), 과업편성표 1802×1200(1.50), 배치 면적 0.28~0.39, 서명 밖 글 0자.
   좌표표: 'D[GH] ddd ddd' 좌표가 COORD_MIN_COUNT 이상이고 '좌표목록' 머리가 있거나 글 100자당 COORD_MIN_DENSITY 이상.
           실측: 좌표표 4~78개·100자당 1.7~6.5, 부록 글 0~2개·0.2 이하.
   서명: 서명 줄(작성관·주무관·○○장 계급)만 있는 쪽. 부록 표: 벡터 path 가 pages.GRAPHIC_DRAWING_THRESHOLD 초과(괘선).
   그 밖은 부록 글. (실측: 장애물 표 21쪽 path 52, 표 한 개 끼인 18쪽 11·글 쪽 0.)
3) 부록 소속 — 쪽 머리에 '…(별지 다-1)'·'부록 X' 가 있으면 그대로. 없으면 본문 끝의 부록 목차
   ('부록 가(전투편성) 나(정보), 별지1(적 작전예상도) …')를 순서대로 따라간다:
   글 묶음(작성관 줄이 나오는 쪽까지)은 부록 본문 — 끝에 적힌 별지(생략 뺌)가 뒤 그림 쪽 몫이 된다.
   그림 쪽은 지금 부록에 남은 별지를 하나씩 받고, 남은 게 없으면 다음 부록으로 — 그 부록에 목차 별지가 있으면 그 별지,
   없으면 부록 자체(예: 부록 가 전투편성 = 과업편성표 그림). 목차가 없는 문서는 쪽 머리 단서가 없는 쪽의 소속을 비운다.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

_TBL_COORD = re.compile(r"D([GH])\s*(\d{3})\s*(\d{3})")  # (coord_tables.py — the table-cell coordinate pattern only)
from .pages import (
    _BASE_ORDER_END_RE,
    GRAPHIC_DRAWING_THRESHOLD,
    PageClass,
    PlacedImage,
    strip_appendix_pages,
)
from .schema import PageKind, PageKindName

# 그림 쪽 판정 — 배치 이미지 면적(쪽 대비)과 서명 줄 밖 글자 수. 실측 분포는 모듈 머리말 2).
FIGURE_MIN_AREA = 0.15
FIGURE_MAX_CHARS = 200
# 지도 그림과 편성표 그림을 가르는 가로/세로 비.
MAP_MIN_ASPECT = 1.8
# 좌표표 판정 — 좌표 수 하한과 글 100자당 좌표 수 하한.
COORD_MIN_COUNT = 3
COORD_MIN_DENSITY = 1.5
# 머리·꼬리 반복 줄은 쪽 위·아래 이 줄 수 안에서만 찾는다(body_paragraphs.EDGE_LINES 와 같은 값).
EDGE_LINES = 3

_GA = "가나다라마바사아자차카타파하"
_SIGN_LINE_RE = re.compile(r"작성관|주무관|[가-힣]{1,4}장\s*(?:대령|중령|소령|준장|소장|중장|대장)")
_COORD_HEAD_RE = re.compile(r"좌표\s*목록")
# 쪽 머리 단서 — '◈ 작전투명도(별지 다-1) 좌표목록' / '…작전계획 제1호, 부록 "라"'.
_SHEET_HEAD_RE = re.compile(rf"(\S*)\s*\(\s*별지\s*([{_GA}])\s*-\s*(\d{{1,2}})\s*\)")
_ANNEX_HEAD_RE = re.compile(rf"부록[\s\"“”']*([{_GA}])(?![가-힣])")
# 부록 목차·부록 끝의 별지 목록 토큰 — 별지“1”(적 작전예상도) / “ ” 가 (전투편성). 왼쪽부터 차례로 읽는다.
_TOC_TOKEN_RE = re.compile(
    r"별지[\s\"“”']*(\d{1,2})[\s\"“”']*\(([^()]{1,30})\)(\s*:?\s*생략)?"
    rf"|(?<![가-힣])([{_GA}])[\s\"“”']*\(([^()]{{1,30}})\)"
)
_TOC_START_RE = re.compile(r"(?m)^\s*부록")
# 최상위 번호 줄('1. 상황') — 뒤에 한글이 와야 한다(날짜 '7. 1(수)' 제외).
_TOP_NUM_RE = re.compile(r"(?m)^\s*(\d{1,2})\.\s*[가-힣]")


@dataclass
class _Annex:
    """부록 목차 한 항목 — 글자·이름·목차/부록 끝에 적힌 별지(번호, 이름)."""
    letter: str
    title: str | None = None
    sheets: list[tuple[int, str]] = field(default_factory=list)


def _norm(line: str) -> str:
    return re.sub(r"\s+", "", line)


def _running_keys(classes: list[PageClass]) -> set[str]:
    """쪽 위·아래 EDGE_LINES 줄 안에서 절반 이상의 쪽에 되풀이되는 줄(공백 뺀 글) — 비밀등급·문서 번호."""
    seen: dict[str, int] = {}
    for c in classes:
        lines = [ln for ln in (c.text or "").splitlines() if ln.strip()]
        for k in {_norm(ln) for ln in lines[:EDGE_LINES] + lines[-EDGE_LINES:]}:
            seen[k] = seen.get(k, 0) + 1
    need = max(2, math.ceil(len(classes) / 2))
    return {k for k, n in seen.items() if n >= need}


def _content(c: PageClass, running: set[str]) -> list[str]:
    """쪽 글에서 반복 줄을 뺀 줄들."""
    return [ln.strip() for ln in (c.text or "").splitlines() if ln.strip() and _norm(ln) not in running]


def _figure(c: PageClass, lines: list[str]) -> PlacedImage | None:
    """그림 쪽이면 가장 큰 배치 이미지. 글이 많은 쪽(본문에 끼인 약도)은 그림 쪽이 아니다."""
    if sum(len(ln) for ln in lines if not _SIGN_LINE_RE.search(ln)) >= FIGURE_MAX_CHARS:
        return None
    big = [im for im in c.images if im.area_ratio >= FIGURE_MIN_AREA]
    return max(big, key=lambda im: im.area_ratio) if big else None


def _is_coord_table(lines: list[str]) -> bool:
    text = "\n".join(lines)
    n = len(_TBL_COORD.findall(text))
    if n < COORD_MIN_COUNT:
        return False
    return bool(_COORD_HEAD_RE.search(text)) or n * 100 / max(len(text), 1) >= COORD_MIN_DENSITY


def _is_signature(c: PageClass, lines: list[str]) -> bool:
    """서명 줄만 있는 쪽(글이 하나도 없는 빈 쪽도 여기 든다)."""
    return not c.images and all(_SIGN_LINE_RE.search(ln) for ln in lines)


def _annex_head(lines: list[str]) -> tuple[str, int | None, str | None] | None:
    """쪽 머리(첫 두 줄)의 부록 소속 단서 → (부록 글자, 별지 번호, 별지 이름)."""
    head = " ".join(lines[:2])
    m = _SHEET_HEAD_RE.search(head)
    if m:
        return m.group(2), int(m.group(3)), m.group(1).lstrip("◈").strip() or None
    m = _ANNEX_HEAD_RE.search(head)
    if m:
        return m.group(1), None, None
    return None


def _is_annex_start(c: PageClass, lines: list[str], top_seen: int) -> bool:
    """'수령 후 보고' 없는 문서의 본문 경계 단서 — 이 쪽부터 부록이다."""
    if _figure(c, lines) or _is_coord_table(lines) or _is_signature(c, lines):
        return True
    if _ANNEX_HEAD_RE.search(" ".join(lines[:2])):
        return True
    m = _TOP_NUM_RE.search("\n".join(lines))
    return bool(m) and int(m.group(1)) == 1 and top_seen >= 3


def _body_end(classes: list[PageClass], running: set[str]) -> int:
    """본문 마지막 쪽의 index. '수령 후 보고' 쪽이 정본이고, 없으면 부록 머리 단서 앞 쪽, 그것도 없으면 끝 쪽."""
    for i, c in enumerate(classes):
        if _BASE_ORDER_END_RE.search(c.text or ""):
            return i
    top_seen = 0
    for i, c in enumerate(classes):
        lines = _content(c, running)
        if i > 0 and _is_annex_start(c, lines, top_seen):
            return i - 1
        top_seen = max([top_seen] + [int(n) for n in _TOP_NUM_RE.findall("\n".join(lines))])
    return len(classes) - 1


def split_body(classes: list[PageClass]) -> tuple[list[PageClass], list[int]]:
    """본문 쪽과 부록 쪽 번호. '수령 후 보고' 가 있으면 strip_appendix_pages 와 같은 결과, 없으면 부록 머리 단서로."""
    body, appendix = strip_appendix_pages(classes)
    if appendix or not classes:
        return body, appendix
    end = _body_end(classes, _running_keys(classes))
    return classes[: end + 1], [c.page_no for c in classes[end + 1:]]


def _sheet_tokens(text: str) -> list[tuple[str, str | None, str]]:
    """목차 토큰 차례 — ('sheet', 번호, 이름) 또는 ('annex', 글자, 이름). 생략된 별지는 뺀다."""
    out: list[tuple[str, str | None, str]] = []
    for m in _TOC_TOKEN_RE.finditer(text):
        if m.group(1):
            if not m.group(3):
                out.append(("sheet", m.group(1), m.group(2).strip()))
        else:
            out.append(("annex", m.group(4), m.group(5).strip()))
    return out


def _parse_toc(text: str) -> list[_Annex]:
    """본문 끝 부록 목차 → 부록 차례. '부록' 으로 시작하는 첫 줄부터 읽는다."""
    m = _TOC_START_RE.search(text)
    if not m:
        return []
    annexes: list[_Annex] = []
    for kind, key, name in _sheet_tokens(text[m.start():]):
        if kind == "annex":
            annexes.append(_Annex(key or "", name))
        elif annexes:
            annexes[-1].sheets.append((int(key or 0), name))
    return annexes


class _Walker:
    """부록 목차를 따라 본문 뒤 쪽에 소속을 붙인다(모듈 머리말 3)."""

    def __init__(self, toc: list[_Annex]) -> None:
        self.toc = toc
        self.idx = -1                       # 지금 부록(toc index), -1 = 아직 없음
        self.body_seen = False              # 지금 부록의 본문(글 묶음·그림) 쪽을 받았나
        self.sheets: list[tuple[int, str]] = []
        self.sheet_used = False
        self.open_text = False              # 글 묶음이 열려 있나(작성관 줄 쪽에서 닫힌다)
        self.unit_text = ""

    def _cur(self) -> _Annex | None:
        return self.toc[self.idx] if 0 <= self.idx < len(self.toc) else None

    def _enter(self, idx: int) -> None:
        self.idx = idx
        cur = self._cur()
        self.body_seen = False
        self.sheet_used = False
        self.sheets = list(cur.sheets) if cur else []

    def _place(self, sheet: tuple[int, str] | None) -> dict:
        cur = self._cur()
        return {"annex": cur.letter if cur else None, "annex_title": cur.title if cur else None,
                "sheet": sheet[0] if sheet else None, "sheet_title": sheet[1] if sheet else None}

    def _title_of(self, letter: str) -> str | None:
        return next((a.title for a in self.toc if a.letter == letter), None)

    def head(self, letter: str, sheet: int | None, sheet_title: str | None) -> dict:
        """쪽 머리 단서가 있는 쪽 — 그대로 쓰고 목차 위치를 그 부록으로 맞춘다."""
        self.open_text = False
        idx = next((i for i, a in enumerate(self.toc) if a.letter == letter), None)
        if idx is None:                     # 목차에 없는 부록 — 쪽 머리 단서로만 안다
            self.toc.append(_Annex(letter))
            idx = len(self.toc) - 1
        if idx != self.idx:
            self._enter(idx)
        if sheet is None:
            self.body_seen = True
        else:
            self.sheet_used = True
            self.sheets = [s for s in self.sheets if s[0] != sheet]
        return {"annex": letter, "annex_title": self._title_of(letter), "sheet": sheet, "sheet_title": sheet_title}

    def open_unit(self) -> None:
        self.open_text = True
        self.unit_text = ""

    def add_text(self, text: str, closes: bool) -> None:
        """열린 글 묶음에 쪽 글을 잇는다. 작성관 줄 쪽에서 닫히면 끝에 적힌 별지(생략 뺌)를 뒤 그림 쪽 몫으로 받는다."""
        self.unit_text += "\n" + text
        if closes:
            self.open_text = False
            listed = [(int(k or 0), n) for kind, k, n in _sheet_tokens(self.unit_text) if kind == "sheet"]
            if listed:
                self.sheets = listed

    def text_page(self, text: str, closes: bool) -> dict:
        """머리 단서 없는 부록 글·표 쪽 — 열린 글 묶음에 잇거나, 지금 부록이 아직 아무 쪽도 안 받았으면 그 본문,
        아니면 다음 부록 본문을 연다."""
        if not self.open_text:
            if not (self._cur() and not self.body_seen and not self.sheet_used):
                self._enter(self.idx + 1)
            self.body_seen = True
            self.open_unit()
        out = self._place(None)
        self.add_text(text, closes)
        return out

    def figure_page(self) -> dict:
        """그림 쪽 — 지금 부록에 남은 별지를 받고, 없으면 다음 부록의 목차 별지나 그 부록 자체."""
        self.open_text = False
        if not self.sheets:
            self._enter(self.idx + 1)
            if not self.sheets:
                self.body_seen = True
                return self._place(None)
        self.sheet_used = True
        return self._place(self.sheets.pop(0))


def _figure_kind(c: PageClass, lines: list[str], place: dict) -> PageKindName:
    names = f"{place.get('annex_title') or ''} {place.get('sheet_title') or ''}"
    if "편성" in names:
        return "편성표 그림"
    im = _figure(c, lines)
    if im is not None and im.height_px and im.width_px / im.height_px < MAP_MIN_ASPECT and not names.strip():
        return "편성표 그림"
    return "지도 그림"


def classify_page_kinds(classes: list[PageClass]) -> list[PageKind]:
    """전 쪽(부록 포함)의 종류·부록 소속. 본문 쪽은 '본문', 그 뒤는 모듈 머리말 2)·3) 규칙."""
    if not classes:
        return []
    running = _running_keys(classes)
    end = len(split_body(classes)[0]) - 1
    body_end_text = classes[end].text or ""
    m = _BASE_ORDER_END_RE.search(body_end_text)
    toc_text = body_end_text[m.end():] if m else body_end_text
    out = [PageKind(page=c.page_no, kind="본문") for c in classes[: end + 1]]
    walker = _Walker(_parse_toc(toc_text))
    for c in classes[end + 1:]:
        lines = _content(c, running)
        figure = _figure(c, lines) is not None
        if not figure and _is_signature(c, lines):
            out.append(PageKind(page=c.page_no, kind="서명"))
            continue
        head = _annex_head(lines)
        if figure:
            place = walker.head(*head) if head else walker.figure_page()
            out.append(PageKind(page=c.page_no, kind=_figure_kind(c, lines, place), **place))
            continue
        kind: PageKindName = ("좌표표" if _is_coord_table(lines)
                              else "부록 표" if c.n_path > GRAPHIC_DRAWING_THRESHOLD else "부록 글")
        closes = "작성관" in (c.text or "")         # 반복 줄로 지워졌어도 묶음은 닫는다
        if head:
            place = walker.head(*head)
            if kind != "좌표표" and head[1] is None:      # '부록 X' 머리 글 쪽 — 그 부록 본문 묶음을 연다
                walker.open_unit()
                walker.add_text("\n".join(lines), closes)
        elif kind == "좌표표":
            place = {}
        else:
            place = walker.text_page("\n".join(lines), closes)
        out.append(PageKind(page=c.page_no, kind=kind, **place))
    return out
