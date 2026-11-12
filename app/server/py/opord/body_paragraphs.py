"""업로드 명령서 PDF 본문 단락 → 직접 작성 서식 초안 (FP-078 W1, 결정적·LLM 없음).

판독 요약(opord_doc)이 아니라 **PDF 본문 단락을 번호(1. 가. 1) 가) (1) (가))대로 원문 그대로** 옮긴다
(운용자 결정 ⑤ 2026-10-11) — 판독 요약은 사단장 의도를 지휘관 의도 칸에 넣고, 가정·작전지속지원을 버린다
(FP-078 W0 2.4). 읽기만 하고 DB 에 쓰지 않는다 — 초안을 저장하는 것은 프런트의 '직접 작성 초안 만들기' 흐름이다.

1) 본문 쪽 = pages.classify_pages + page_kinds.split_body(본문 종결 '수령 후 보고' 쪽까지, 그 문구가 없으면 부록 머리 단서 앞까지).
2) 글자 상자로 줄을 다시 짠다 — HWP 변환 PDF 의 텍스트 층은 글자 순서(따옴표가 줄 끝으로 밀림)와
   띄어쓰기(가짜 공백 '회 피하되', 빠진 공백)가 어긋나 있다. 공백 글자는 버리고, 줄 안 글자를 x 순으로 세운 뒤
   이웃 글자 상자(loose — 글꼴 진행폭) 틈이 글자 크기의 SPACE_GAP_RATIO 를 넘을 때만 띄운다.
   실측(inje_4 본문 1~11쪽, 2026-10-11): 붙은 글자 틈 ≤0.07, 한글↔숫자·영문 전환 0.20~0.25, 띄어쓰기 0.36~0.41.
   글자 크기는 pdfium 글꼴 크기 — 텍스트 행렬 배율로 부푼 PDF(KDEX 변환본: 크기 108 · 상자 높이 12.9 — 띄어쓰기가 전부
   빠졌다)는 글자 상자 높이로 대신한다(_glyph_size). pdfium 흐름이 위아래 두 줄을 한 줄로 내주면(줄바꿈 없이 이어진 글상자 —
   '실(D시G42806463…' 처럼 x 순으로 섞인다) 위 끝 y 로 다시 가른다(split_rows).
   줄 끝: 글자 단위 줄나눔 문서는 낱말 가운데서 줄이 바뀐다('최초부↵터'). 그런 문서는 낱말이 끝난 줄 끝에만 진짜 공백 글자를
   남긴다 — 꽉 찬 줄의 줄 끝 공백(Line.space_end)이 SPACE_END_RATIO 이상이면 공백 없이 끝난 줄은 다음 줄에 붙인다(_joiner).
3) 쪽마다 반복되는 머리·꼬리줄('(비 밀 등 급)', '제110여단 작전계획 제1호')과 쪽 번호를 지운다.
4) 번호 위계 → 단락 트리 → 직접 작성 골격(프런트 OpordManualEditor.defaultManual)의 슬롯 단락에 머리글로 붙인다
   (FP-078 W0 대응표 A). 짝 없는 단락은 그 자리에 자유 단락으로, 원문에 없는 골격 단락은 기본 글자로 끝에 남긴다.
"""
from __future__ import annotations

import math
import re
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from typing import Any

from pydantic import BaseModel, Field

from .page_kinds import _SIGN_LINE_RE, split_body
from .pages import _BASE_ORDER_END_RE, classify_pages
from .pdfium_lock import pdfium_lock

# 띄어쓰기 판정 — 이웃 글자 상자(loose) 틈 / 글자 크기. 실측 분포는 모듈 머리말 2).
SPACE_GAP_RATIO = 0.28
# 머리글만 있는 번호 줄('나. 작전개념')의 판정 — 쪽의 가장 긴 줄보다 글자 크기의 이 배수 이상 짧으면 머리글로 보고
# 뒤 본문을 줄바꿈('\n')으로 잇는다. 본문 줄은 양쪽 정렬이 아니라 들쭉날쭉하다(실측 최대 6.7배) — 그래서
# 단락 안의 줄 끝은 길이로 문단 끝을 가르지 않고 모두 이어 붙인다.
HEADING_GAP_RATIO = 10.0
# 줄 끝 공백 글자를 쓰는 문서로 보는 기준(_read_lines) — 꽉 찬 줄(글자로 끝남) 가운데 공백으로 끝난 줄이 이 수 · 이 비율 이상.
# 실측: 글자 단위 줄나눔 KDEX 변환본 0.29(59/203), 어절 단위 줄나눔 AETEM 번역본 0.08(5/65 — 우연한 공백)
SPACE_END_MIN = 5
SPACE_END_RATIO = 0.2
# 머리·꼬리줄 후보는 쪽 위·아래 이 줄 수 안에서만 찾는다(본문 줄이 우연히 되풀이돼도 지우지 않게).
EDGE_LINES = 3

_PAGE_NO_RE = re.compile(r"^[-–—\s]*\d{1,3}[-–—\s]*$|^\d{1,3}\s*/\s*\d{1,3}$")


@dataclass(frozen=True)
class Glyph:
    """글자 하나 — loose 상자의 좌우 x(pt)와 글자 크기(pt), 위 끝 y(쪽 위에서 잰 pt — 부록 표 자리 판정, FP-078 W3)."""
    ch: str
    left: float
    right: float
    size: float
    top: float = 0.0


@dataclass(frozen=True)
class Line:
    """다시 짠 줄 — 오른쪽 끝 x 는 문단 끝 판정에, 쪽 번호는 쪽별 오른쪽 끝 계산에, 위 끝 y 는 표 자리 판정에 쓴다."""
    text: str
    right: float
    size: float
    page: int
    top: float = 0.0
    space_end: bool | None = None   # 줄 끝에 진짜 공백 글자가 있었나 — None 은 모름(줄 끝 공백을 쓰지 않는 문서 · 흐름이 가른 윗줄)


def glyphs_to_line(glyphs: list[Glyph], page: int) -> Line:
    """한 줄 글자들 → 텍스트. x 순으로 세우고 상자 틈이 넓은 곳만 띄운다."""
    gs = sorted(glyphs, key=lambda g: g.left)
    parts = [gs[0].ch]
    for a, b in zip(gs, gs[1:]):
        size = max(a.size, b.size)
        if b.left - a.right > SPACE_GAP_RATIO * size:
            parts.append(" ")
        parts.append(b.ch)
    return Line("".join(parts), max(g.right for g in gs), max(g.size for g in gs), page, min(g.top for g in gs))


def _glyph_size(font_size: float, box_height: float) -> float:
    """글자 크기(pt). pdfium 글꼴 크기가 글자 상자 높이와 동떨어지면(텍스트 행렬 배율 — 크기 108 · 상자 12.9) 상자 높이."""
    if box_height > 0 and not (0.4 * box_height <= font_size <= 2.0 * box_height):
        return box_height
    return font_size


# 같은 줄로 보는 위 끝 y 차이 — 글자 크기의 이 배수까지(본문 · 머리글 크기 차와 첨자는 같은 줄, 아래 줄은 한 줄 높이만큼 떨어진다)
ROW_TOP_RATIO = 0.5


def split_rows(glyphs: list[Glyph]) -> list[list[Glyph]]:
    """pdfium 흐름의 한 줄 → 실제 줄들(위에서 아래로). 흐름에 줄바꿈이 빠져 위아래 두 줄이 한 덩이로 오면 위 끝 y 로 가른다."""
    rows: list[list[Glyph]] = []
    for g in glyphs:
        for r in rows:
            if abs(r[0].top - g.top) <= ROW_TOP_RATIO * max(r[0].size, g.size):
                r.append(g)
                break
        else:
            rows.append([g])
    return sorted(rows, key=lambda r: min(x.top for x in r))


def _read_lines(pdf_path: str, page_nos: list[int]) -> list[list[Line]]:  # pragma: no cover — pdfium 전용
    """쪽별 줄 목록. pdfium 텍스트 흐름의 줄바꿈으로 줄을 가르고, 공백·생성 글자는 버린다."""
    import pypdfium2 as pdfium  # 컨테이너 의존 — 지연 임포트(pages.py 와 같은 규칙)
    import pypdfium2.raw as pdfium_raw

    out: list[list[Line]] = []
    with pdfium_lock:   # pdfium 은 스레드 비안전 — 열고 닫기까지 락 안에서(pdfium_lock 참조)
        pdf = pdfium.PdfDocument(pdf_path)
        try:
            for n in page_nos:
                page = pdf[n - 1]
                height = page.get_height()
                tp = page.get_textpage()
                try:
                    groups: list[list[Glyph]] = [[]]
                    ends: list[bool] = [False]   # 흐름 줄마다 — 마지막 글자가 진짜 공백이었나
                    for i in range(tp.count_chars()):
                        code = pdfium_raw.FPDFText_GetUnicode(tp.raw, i)
                        ch = chr(code) if code else ""
                        if ch in ("\r", "\n"):
                            if groups[-1]:
                                groups.append([])
                                ends.append(False)
                            continue
                        if pdfium_raw.FPDFText_IsGenerated(tp.raw, i) == 1:
                            continue
                        if not ch.strip():
                            ends[-1] = bool(groups[-1])
                            continue
                        ends[-1] = False
                        left, bottom, right, top = tp.get_charbox(i, loose=True)
                        size = _glyph_size(pdfium_raw.FPDFText_GetFontSize(tp.raw, i), top - bottom)
                        groups[-1].append(Glyph(ch, left, right, size, height - top))
                    lines: list[Line] = []
                    for g, end in zip(groups, ends):
                        if not g:
                            continue
                        rows = split_rows(g)
                        lines += [glyphs_to_line(r, n) for r in rows[:-1]]
                        lines.append(replace(glyphs_to_line(rows[-1], n), space_end=end))
                    out.append(lines)
                finally:
                    tp.close()
                    page.close()
        finally:
            pdf.close()
    # 줄 끝 공백을 쓰지 않는 문서(어절 단위 줄나눔 — 낱말이 끝난 꽉 찬 줄에도 공백이 없다)면 모름으로 — 붙여 버리지 않게
    full = [ln for p in out if p for ln in p
            if ln.right >= max(x.right for x in p) - 1.5 * ln.size and ln.text[-1:].isalnum() and ln.space_end is not None]
    spaced = sum(1 for ln in full if ln.space_end)
    if spaced < SPACE_END_MIN or spaced < SPACE_END_RATIO * len(full):
        out = [[replace(ln, space_end=None) for ln in p] for p in out]
    return out


def drop_running_lines(pages: list[list[Line]]) -> list[list[Line]]:
    """쪽 위·아래(EDGE_LINES 줄 안)에서 절반 이상의 쪽에 되풀이되는 줄과 쪽 번호 줄을 지운다."""
    key = lambda ln: re.sub(r"\s+", "", ln.text)  # noqa: E731
    seen: dict[str, int] = {}
    for lines in pages:
        for k in {key(ln) for ln in lines[:EDGE_LINES] + lines[-EDGE_LINES:]}:
            seen[k] = seen.get(k, 0) + 1
    need = max(2, math.ceil(len(pages) / 2))
    running = {k for k, c in seen.items() if c >= need}
    out: list[list[Line]] = []
    for lines in pages:
        n = len(lines)
        out.append([
            ln for i, ln in enumerate(lines)
            if not ((i < EDGE_LINES or i >= n - EDGE_LINES)
                    and (key(ln) in running or _PAGE_NO_RE.match(ln.text)))
        ])
    return out


def body_lines(pages: list[list[Line]]) -> list[Line]:
    """쪽을 이어 한 줄 목록으로 — 본문 종결('수령 후 보고') 줄부터 뒤(서명·부록 목차)는 버린다.
    그 문구가 없는 문서는 서명 줄('여단장 대령 …'·작성관·주무관 — 줄 머리에 있을 때)에서 끊는다(FP-078 결정 ⑨) —
    본문 끝 쪽의 서명·부록 목차 줄이 5항 마지막 단락 꼬리에 붙지 않게. 서명은 종결 문구 뒤에 오므로 그 문구가 있는 문서는 그대로다."""
    out: list[Line] = []
    for lines in pages:
        for ln in lines:
            if _BASE_ORDER_END_RE.search(ln.text) or _SIGN_LINE_RE.match(ln.text):
                return out
            out.append(ln)
    return out


# ── 번호 위계 ────────────────────────────────────────────────────────────────
_GA = "가나다라마바사아자차카타파하"
# (종류, 정규식) — 1. 가. 1) 가) (1) (가). 최상위 'N.' 은 뒤에 숫자가 오면 날짜('7. 2(목)')라 뺀다.
_MARKERS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("1.", re.compile(r"^(\d{1,2})\.\s*(?=[^\d\s])")),
    ("가.", re.compile(rf"^([{_GA}])\.\s*")),
    ("1)", re.compile(r"^(\d{1,2})\)\s*")),
    ("가)", re.compile(rf"^([{_GA}])\)\s*")),
    ("(1)", re.compile(r"^\((\d{1,2})\)\s*")),
    ("(가)", re.compile(rf"^\(([{_GA}])\)\s*")),
)


@dataclass(frozen=True)
class TableCell:
    """부록 표 칸 하나 — 글과 병합(가로 colspan·세로 rowspan). 병합된 칸은 시작 행에만 있다(편집기 표 JSON 과 같은 규칙)."""
    text: str
    colspan: int = 1
    rowspan: int = 1


@dataclass(frozen=True)
class Table:
    """부록 표(FP-078 W3) — 쪽과 위·아래 y(쪽 위에서 잰 pt, 줄 흐름 안 자리)와 행별 칸."""
    page: int
    top: float
    bottom: float
    rows: tuple[tuple[TableCell, ...], ...]


@dataclass
class Para:
    """번호 단락 — head = 번호 줄의 번호 뒤 글, tail = 이어지는 줄들(앞의 이음 글자 포함),
    tables = 단락 글 뒤에 딸린 표(부록 표, FP-078 W3)."""
    kind: str
    ordinal: int
    head: str
    tail: str = ""
    children: list[Para] = field(default_factory=list)
    tables: list[Table] = field(default_factory=list)

    @property
    def text(self) -> str:
        return self.head + self.tail


def _marker(text: str) -> tuple[str, int, str] | None:
    for kind, rx in _MARKERS:
        m = rx.match(text)
        if m:
            g = m.group(1)
            return kind, (int(g) if g.isdigit() else _GA.index(g) + 1), text[m.end():].strip()
    return None


def _joiner(prev: Line, cur: Line) -> str:
    """앞 줄과 이 줄을 잇는 글자. 줄 끝에서 끊긴 낱말('1009↵고지', '술구네미↵(52S')은 붙이고, 나머지는 띄운다.
    줄 끝 공백을 쓰는 문서(space_end 가 None 이 아님)는 공백 없이 끝난 줄이 낱말 가운데서 끊긴 것('최초부↵터')이라 붙인다."""
    a, b = prev.text[-1:], cur.text[:1]
    if (a.isdigit() and "가" <= b <= "힣") or ("가" <= a <= "힣" and b == "("):
        return ""
    if prev.space_end is False and a.isalnum() and (b.isalnum() or b in "(“\""):
        return ""
    return " "


def parse_paragraphs(lines: Sequence[Line | Table]) -> list[Para]:
    """줄 목록 → 최상위 단락(1.~5.) 트리. 첫 '1.' 앞(문서 머리)은 버린다.

    번호 줄 판정: 최상위 'N.' 은 직전 최상위 + 1 일 때만. 아래 단계는 같은 종류가 위에 열려 있으면 그 형제
    (직전 번호 ~ +2 — 원문의 '다) 다) 마)' 같은 오기를 받아 준다), 아니면 1번일 때만 새 하위 목록.
    그 밖의 번호처럼 보이는 줄은 앞 단락에 이어 붙인다. 줄 사이에 끼인 표(부록 표)는 지금 열린 가장 깊은 단락에 딸린다.
    """
    margins: dict[int, float] = {}
    for ln in lines:
        if isinstance(ln, Line):
            margins[ln.page] = max(margins.get(ln.page, 0.0), ln.right)
    roots: list[Para] = []
    stack: list[Para] = []
    prev: Line | None = None
    for ln in lines:
        if isinstance(ln, Table):
            if stack:
                stack[-1].tables.append(ln)
            continue
        m = _marker(ln.text)
        # 번호 뒤에 글이 없으면 번호가 아니다 — 줄 끝에서 끊긴 말끝 「…추적하↵라.」 「…격멸한↵다.」 가 「라.」 「다.」 항으로 읽혀
        #   예하부대 과업이 제1대대 하나만 남았다 (실물 KDEX · KCTC PDF, 2026-11-12)
        if m and not m[2]:
            m = None
        # 앞 줄이 마침표 없이 한글로 끝났는데 「다.」 「라.」 로 시작 — 끊긴 말끝 (「…식별한↵다. 식별된 적 …」) 이지 항이 아니다
        #   앞 줄 끝이 「…한 · …된 · …있」 처럼 「다」 가 붙는 말끝일 때만 (「…참조↵라. 우군.」 은 진짜 항)
        if m and m[0] == "가." and m[1] in (3, 4) and isinstance(prev, Line) and prev.text and prev.text.rstrip()[-1:] in _VERB_TAIL:
            m = None
        para: Para | None = None
        if m:
            kind, k, rest = m
            if kind == "1.":
                if k == (roots[-1].ordinal if roots else 0) + 1:
                    para = Para(kind, k, rest)
                    roots.append(para)
                    stack = [para]
            else:
                at = next((i for i, p in enumerate(stack) if p.kind == kind), None)
                if at is not None and at > 0 and stack[at].ordinal <= k <= stack[at].ordinal + 2:
                    para = Para(kind, k, rest)
                    stack[at - 1].children.append(para)
                    stack = stack[:at] + [para]
                elif at is None and stack and k == 1:
                    para = Para(kind, k, rest)
                    stack[-1].children.append(para)
                    stack.append(para)
        if para is None and stack and prev is not None:
            cur = stack[-1]
            heading = not cur.tail and prev.right < margins[prev.page] - HEADING_GAP_RATIO * prev.size
            cur.tail += ("\n" if heading else _joiner(prev, ln)) + ln.text
        prev = ln
    return roots


# ── 직접 작성 골격 ────────────────────────────────────────────────────────────
class ManualNode(BaseModel):
    """프런트 ManualNode(OpordManualEditor.tsx) 와 같은 모양."""
    id: str
    title: str = ""
    body: str = ""
    slot: str | None = None
    fixed: bool | None = None
    children: list[ManualNode] = Field(default_factory=list)


class ManualDraft(BaseModel):
    """GET /opord/{id}/manual-draft 응답 — 직접 작성 문서의 본문(nodes)과 부록 서식 문서(annex_doc, FP-078 W3).
    도면 시트 연결(별지 id·이름을 도면 레이어에 맞추기)과 부록이 없을 때의 기본 부록 골격은 프런트가 붙인다(서버는 도면을 읽지 않는다)."""
    nodes: list[ManualNode]
    pages: list[int]            # 단락을 읽은 본문 쪽(1-based)
    paragraphs: int             # 읽은 번호 단락 수(0 이면 nodes 는 기본 골격뿐)
    annex_doc: dict[str, Any] | None = None    # 부록 서식 문서(편집기 rich JSON) — 부록 목차·부록 쪽이 없으면 None
    annex_pages: list[int] = []                # 부록 글·표를 읽은 쪽(1-based)


@dataclass(frozen=True)
class _Slot:
    """골격 단락 — id·slot 은 프런트 defaultManual 과 같다(tests/test_opord_body_paragraphs.py 가 대조).
    match = 원문 단락 머리글 정규식(None = 짝 못 찾은 첫 단락), last = 맞는 단락 중 마지막,
    in_text = 머리글 대신 단락 글 전체에서 찾기."""
    id: str
    slot: str | None = None
    match: str | None = None
    last: bool = False
    in_text: bool = False
    title: str = ""
    children: tuple[_Slot, ...] = ()


# 골격 기본 글자 — 프런트 DEFAULT_NODE_TEXT 와 같다(원문에 없는 골격 단락에만 쓴다).
DEFAULT_NODE_TEXT: dict[str, str] = {
    "sit-enemy": "적군", "sit-mlcoa": "적 가능성 높은 방책", "sit-friendly": "아군",
    "sit-bde-intent": "상급부대 의도", "sit-friendly-info": "아군 정보",
    "sit-attach": "배속 및 파견", "sit-assume": "가정",
    "exec-intent": "지휘관 의도", "exec-purpose": "작전 목적", "exec-endstate": "최종상태",
    "exec-concept": "작전개념", "exec-tasks": "예하부대 과업", "exec-coord": "협조지시",
    "sig-cmd": "지휘", "sig-net": "통신",
}

# 적 가능성 높은 방책 — '가장 가능성 있는 (적) 방책' / '최가능 방책'. 사단 판단 뒤에 여단 판단이 오므로 마지막 것.
_MLCOA = r"가능성\s*(?:이\s*)?(?:있는|높은)[^.]{0,12}방책|최\s*가능\s*방책"

SKELETON: tuple[_Slot, ...] = (
    _Slot("sit", match=r"^상황", title="상황", children=(
        _Slot("sit-enemy", "enemy_situation", r"^적", children=(
            _Slot("sit-mlcoa", "enemy_mlcoa", _MLCOA, last=True, in_text=True),
        )),
        _Slot("sit-friendly", None, r"^(?:아군|우군)", children=(
            _Slot("sit-bde-intent", "friendly_higher", r"의도"),
            _Slot("sit-friendly-info", "adjacent", None),
        )),
        _Slot("sit-attach", "attachments", r"지휘\s*및\s*지원|배속|파견"),
        _Slot("sit-assume", None, r"^가정"),
    )),
    _Slot("mission", "mission", r"^임무", title="임무"),
    _Slot("exec", match=r"^실시", title="실시", children=(
        # 지휘관 의도 = 여단장 의도(3.가). 사단장 의도(1.나.1))는 상급부대 의도 칸 — 판독 요약의 오기입을 되풀이하지 않는다.
        _Slot("exec-intent", "intent", r"의도", children=(
            _Slot("exec-purpose", None, r"목적"),
            _Slot("exec-endstate", None, r"종료|최종\s*상태"),
        )),
        _Slot("exec-concept", "concept", r"개념"),
        # 「주요과업」(미군식 3.b)은 예하부대 과업이 아니다
        _Slot("exec-tasks", "sub_tasks", r"예하\s*부대|^\s*과업"),
        _Slot("exec-coord", "coord", r"협조"),
    )),
    _Slot("sustain", "sustainment", r"지속\s*지원|근무\s*지원", title="지속지원"),
    _Slot("signal", match=r"^지휘", title="지휘 및 통신", children=(
        _Slot("sig-cmd", "command_signal", r"^지휘"),
        _Slot("sig-net", "signal_ops", r"^통신"),
    )),
)


def _default_node(spec: _Slot, depth: int) -> ManualNode:
    """원문에 짝이 없는 골격 단락 — 프런트 기본 골격과 같은 기본 글자."""
    return ManualNode(
        id=spec.id, title=spec.title if depth == 0 else "",
        body="" if depth == 0 else DEFAULT_NODE_TEXT.get(spec.id, ""),
        slot=spec.slot, fixed=True if depth == 0 else None,
        children=[_default_node(c, depth + 1) for c in spec.children],
    )


def _assign(paras: list[Para], specs: tuple[_Slot, ...]) -> dict[int, _Slot]:
    """원문 단락 번호 → 골격 단락. 머리글 정규식이 있는 골격부터, 그다음 match=None 골격이 남은 첫 단락."""
    got: dict[int, _Slot] = {}
    for spec in sorted(specs, key=lambda s: s.match is None):
        free = [i for i in range(len(paras)) if i not in got]
        if spec.match is not None:
            free = [i for i in free
                    if re.search(spec.match, paras[i].text if spec.in_text else paras[i].head)]
        if free:
            got[free[-1] if spec.last else free[0]] = spec
    return got


def _map(paras: list[Para], specs: tuple[_Slot, ...], path: str, depth: int) -> list[ManualNode]:
    got = _assign(paras, specs)
    out: list[ManualNode] = []
    for i, p in enumerate(paras):
        spec = got.get(i)
        # 최상위 5항은 제목이 고정이라 번호 줄(머리글)은 제목 자리, 본문은 그 뒤 글. 아래 단계는 단락 글 그대로.
        body = p.tail.strip() if depth == 0 else p.text.strip()
        sub = f"{path}-{i + 1}"
        out.append(ManualNode(
            id=spec.id if spec else f"pdf{sub}",
            title=(spec.title if spec else p.head) if depth == 0 else "",
            body=body, slot=spec.slot if spec else None, fixed=True if depth == 0 else None,
            children=_map(p.children, spec.children if spec else (), sub, depth + 1),
        ))
    used = set(got.values())
    out.extend(_default_node(s, depth) for s in specs if s not in used)
    return out


def to_manual_nodes(paras: list[Para]) -> list[ManualNode]:
    """단락 트리 → 직접 작성 nodes(골격 슬롯에 붙임)."""
    return _map(paras, SKELETON, "", 0)


def _count(paras: list[Para]) -> int:
    return sum(1 + _count(p.children) for p in paras)


def manual_draft(pdf_path: str) -> ManualDraft:
    """명령서 PDF → 직접 작성 본문 초안. 본문 단락을 못 찾으면 nodes 가 기본 골격뿐이다(paragraphs 0)."""
    body, _appendix = split_body(classify_pages(pdf_path))
    page_nos = [c.page_no for c in body if c.has_text]
    lines = body_lines(drop_running_lines(_read_lines(pdf_path, page_nos)))
    if sum(1 for ln in lines if isinstance(ln, Line) and _US_U.search(ln.text)) >= 3:
        lines = us_lines(lines)
    paras = parse_paragraphs(lines)
    return ManualDraft(nodes=to_manual_nodes(paras), pages=page_nos, paragraphs=_count(paras))


# ── 미군식 (FM 6-0 번역) 명령서 PDF → 우리 군 번호 (MDMP 2026-11-12, 실물 lnLex/old 「여단 · 대대 방어작전 계획(명령)」) ──
# 「1. (U) 상황 / a. (U) 관심지역 / (1) (U) 지형 / (a) (U) 제55군단 / 1. (U) 임무 / 2. (U) 의도」 를 그대로 읽으면 안쪽의
# 「2. (U) 의도」 가 최상위 2항이 되고 「(U) 상황」 이 골격과 안 맞아 1~5항이 두 번 생겼다 (문제지 검수 A2). HWPX 쪽 (hwpx_body)
# 과 같은 규칙: 최상위는 번호와 이름이 맞는 줄만 (1 상황 · 2 임무 · 3 실시 · 4 지속지원 · 5 지휘 및 통신) — 그 밖의 「N.」 은 (N),
# a. → 가. · (1) → 1) · (a) → 가) · (i) → (1), 「(U)」 는 뺀다. 「2. (U) 임무. 제1보병여단은 …」 처럼 제목과 본문이 한 줄이면 둘로.
_US_U = re.compile(r"\(\s*U\s*\)")
# 「다.」 가 붙어 문장이 끝나는 말끝 (줄바꿈으로 「…식별한↵다.」 처럼 끊긴 것 가리기)
_VERB_TAIL = set("한된있없었였했됐겠진킨린친운른하이니렸쳤졌냈갔왔줬춘")
_US_TOP = {1: r"상황", 2: r"임무", 3: r"실시", 4: r"(?:작전\s*)?지속\s*지원", 5: r"지휘\s*및\s*통신|지휘\s*통제"}
_US_ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10}
_GA_US = "가나다라마바사아자차카타파하"


def _us_line(text: str) -> list[str]:
    s = text.strip()
    m = re.match(r"^(\d{1,2})\.\s*(?:\(\s*U\s*\)\s*)?(.*)$", s)
    if m:
        n, rest = int(m.group(1)), m.group(2).strip()
        top = _US_TOP.get(n)
        t = re.match(rf"^({top})\s*[.:：]?\s*(.*)$", rest) if top else None
        if t:   # 최상위 항 — 제목 줄과 본문 줄로
            body = _US_U.sub("", t.group(2)).strip()
            return [f"{n}. {t.group(1)}"] + ([body] if body else [])
        return [f"({n}) {_US_U.sub('', rest).strip()}"]
    m = re.match(r"^([a-z])\.\s*(?:\(\s*U\s*\)\s*)?(.*)$", s)
    if m and ord(m.group(1)) - 97 < len(_GA_US):
        return [f"{_GA_US[ord(m.group(1)) - 97]}. {_US_U.sub('', m.group(2)).strip()}"]
    m = re.match(r"^\((\d{1,2})\)\s*(?:\(\s*U\s*\)\s*)?(.*)$", s)
    if m:
        return [f"{m.group(1)}) {_US_U.sub('', m.group(2)).strip()}"]
    m = re.match(r"^\(([ivx]{1,4})\)\s*(?:\(\s*U\s*\)\s*)?(.*)$", s)
    if m and m.group(1) in _US_ROMAN:
        return [f"({_US_ROMAN[m.group(1)]}) {_US_U.sub('', m.group(2)).strip()}"]
    m = re.match(r"^\(([a-z])\)\s*(?:\(\s*U\s*\)\s*)?(.*)$", s)
    if m and ord(m.group(1)) - 97 < len(_GA_US):
        return [f"{_GA_US[ord(m.group(1)) - 97]}) {_US_U.sub('', m.group(2)).strip()}"]
    return [_US_U.sub("", s).strip()]


def us_lines(lines: Sequence[Line | Table]) -> list[Line | Table]:
    out: list[Line | Table] = []
    for ln in lines:
        if not isinstance(ln, Line):
            out.append(ln)
            continue
        parts = [p for p in _us_line(ln.text) if p]
        for i, p in enumerate(parts):
            out.append(replace(ln, text=p, space_end=ln.space_end if i == len(parts) - 1 else True))
        # 미군식 본문 끝 = 「확인(Acknowledge)」 — 그 뒤 (서명 · 부록) 는 본문이 아니다
        if re.match(r"^확인\s*(?:\(\s*Acknowledge\s*\))?\s*[:：]", ln.text.strip()):
            out.pop()
            break
    return out
