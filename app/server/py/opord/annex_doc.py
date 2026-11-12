"""(MDMP: aetem_adapter app/services/opord/annex_doc.py 에서 옮김 — import 경로 · pdfplumber 없을 때만 바꿈)
업로드 명령서 PDF 부록 글·표 → 직접 작성 부록 서식 문서 초안 (FP-078 W3, 결정적·LLM/VLM 없음).

여단 틀(higher_frame)·명령서 PDF·편집기가 읽는 부록 서식 문서(`manual_opord.annexDocRich`, 편집기 rich JSON)를
판독 PDF 의 부록 쪽에서 만든다. 모양은 직접 그린 작전(s_700_1)의 부록 문서와 같다:
  부록 제목 단락(opara indent 0·body false·pid 'anx-<a…>') → 부록 본문 단락(opara body true·indent = 번호 깊이 1.→가.→1)…)과
  표(table — 칸 병합 colspan·rowspan) → 별지 제목 단락(indent 1·pid = 별지 id) + 도면 자리(odrawing).
읽기만 하고 DB 에 쓰지 않는다 — 초안 저장은 프런트의 '판독본으로 직접 작성 초안 만들기' 흐름이다.

1) 부록·별지 차례 = 본문 끝 부록 목차 + 부록 글 끝의 별지 목록('별지“2”(통합화력운용도표) : 생략') + 쪽 가르기(page_kinds)의
   그림 쪽 소속. 별지 id 는 '<부록 id><번호>'(부록 id = 'anx-' + 부록 글자 차례 a·b·c…). 도면 자리는 지도·편성표 그림 쪽이
   있는 별지에만 둔다. 도면 레이어와의 연결(별지 id·이름 맞추기)은 프런트(lib/planning/manualDraft.ts)가 한다.
   생략된 별지는 제목 단락에 ' : 생략' 을 붙여 자리만 남긴다(지어내지 않는다).
2) 부록 글·표 쪽('부록 글'·'부록 표') 줄 = 본문과 같은 줄 다시 짜기(body_paragraphs._read_lines). 머리·꼬리 반복 줄은
   본문 쪽과 함께 세어 지운다(부록 쪽만으로는 쪽 수가 적어 반복을 못 센다). 표는 pdfplumber 로 찾아 칸 상자에서 병합을
   되살리고, 표 안 글자 줄은 줄 흐름에서 빼고 그 자리에 표를 끼운다(표는 바로 앞 번호 단락에 딸린다).
3) 부록 글 묶음은 서명 줄(작성관·주무관 — 줄 머리)에서 끝난다. 그 뒤 줄은 별지 목록으로만 읽는다.
4) 번호 위계는 본문과 같은 parse_paragraphs. 번호 단락이 하나도 없는 묶음은 글 전체를 단락 하나로 둔다.
편성표 그림(부록 가 과업편성표)은 옮기지 않는다(FP-078 미결 ④ — 부록 제목만 남는다). 좌표표 쪽은 도면 깔기(FP-046)가 맡아 넣지 않는다.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from .body_paragraphs import (
    Line,
    Para,
    Table,
    TableCell,
    _joiner,
    _read_lines,
    drop_running_lines,
    parse_paragraphs,
)
from .page_kinds import (
    _GA,
    _SIGN_LINE_RE,
    _TOC_START_RE,
    _TOC_TOKEN_RE,
    classify_page_kinds,
    split_body,
)
from .pages import _BASE_ORDER_END_RE, classify_pages
from .schema import PageKind

TEXT_KINDS = ("부록 글", "부록 표")
FIGURE_KINDS = ("지도 그림", "편성표 그림")
# 칸 상자 모서리를 같은 격자선으로 묶는 거리(pt) — 이웃 칸 모서리가 소수점 아래로 어긋난다(실측 inje_4 21쪽 ≤0.1).
EDGE_TOL = 1.0


@dataclass
class _Sheet:
    number: int
    title: str
    omitted: bool = False
    figure: bool = False


@dataclass
class _Annex:
    letter: str
    title: str = ""
    sheets: dict[int, _Sheet] = field(default_factory=dict)

    def sheet(self, number: int, title: str | None) -> _Sheet:
        if number not in self.sheets:
            self.sheets[number] = _Sheet(number, (title or "").strip())
        elif title and not self.sheets[number].title:
            self.sheets[number].title = title.strip()
        return self.sheets[number]


def annex_id(letter: str) -> str:
    """부록 글자 → 부록 단락 id('가'→'anx-a', '마'→'anx-e') — 직접 작성 기본 부록 id 와 같은 규칙(차례 a·b·c…)."""
    return f"anx-{chr(ord('a') + _GA.index(letter))}"


# ── 표 ───────────────────────────────────────────────────────────────────────

def _grid(values: list[float]) -> list[float]:
    """칸 모서리 좌표 → 격자선(EDGE_TOL 안은 같은 선)."""
    out: list[float] = []
    for v in sorted(values):
        if not out or v - out[-1] > EDGE_TOL:
            out.append(v)
    return out


def _at(grid: list[float], v: float) -> int:
    return min(range(len(grid)), key=lambda i: abs(grid[i] - v))


def table_from_cells(page: int, cells: list[tuple[tuple[float, float, float, float], str]]) -> Table:
    """칸 상자(x0, top, x1, bottom)·글 → 표. 상자가 덮는 격자 칸 수가 병합 수, 칸은 시작 행에 왼쪽부터 놓는다."""
    xs = _grid([v for (x0, _t, x1, _b), _ in cells for v in (x0, x1)])
    ys = _grid([v for (_x0, t, _x1, b), _ in cells for v in (t, b)])
    placed: dict[int, list[tuple[int, TableCell]]] = {}
    for (x0, top, x1, bottom), text in cells:
        col, row = _at(xs, x0), _at(ys, top)
        placed.setdefault(row, []).append((col, TableCell(
            re.sub(r"\s+", " ", text or "").strip(),
            max(1, _at(xs, x1) - col), max(1, _at(ys, bottom) - row))))
    rows = tuple(tuple(c for _, c in sorted(placed[r], key=lambda x: x[0])) for r in sorted(placed))
    return Table(page, ys[0], ys[-1], rows)


def _read_tables(pdf_path: str, page_nos: list[int]) -> dict[int, list[Table]]:  # pragma: no cover — pdfplumber 전용
    """쪽별 표(pdfplumber find_tables). 칸 글은 extract() 값을 칸 상자 자리에 붙인다(병합으로 가려진 자리는 None)."""
    try:
        import pdfplumber  # 지연 임포트(coord_tables 와 같은 규칙)
    except ImportError:  # MDMP: pdfplumber 가 없는 서버 — 표는 글 줄로 남는다 (부록 글 · 별지 · 그림 자리는 그대로)
        return {}

    out: dict[int, list[Table]] = {}
    with pdfplumber.open(pdf_path) as doc:
        for n in page_nos:
            page = doc.pages[n - 1]
            for t in page.find_tables():
                texts = t.extract()
                cells = [(bbox, texts[i][j] or "")
                         for i, r in enumerate(t.rows) for j, bbox in enumerate(r.cells) if bbox is not None]
                if cells:
                    out.setdefault(n, []).append(table_from_cells(n, cells))
    return out


def with_tables(lines: list[Line], tables: list[Table]) -> list[Line | Table]:
    """한 쪽 줄 흐름에 표를 끼운다 — 표 높이 안의 줄(글자 가운데 기준)은 빼고, 표 위 끝보다 아래에서 시작하는 첫 줄 앞에 표."""
    def inside(ln: Line) -> bool:
        mid = ln.top + ln.size / 2
        return any(t.top <= mid <= t.bottom for t in tables)

    out: list[Line | Table] = []
    pending = sorted(tables, key=lambda t: t.top)
    for ln in lines:
        if inside(ln):
            continue
        while pending and ln.top > pending[0].top:
            out.append(pending.pop(0))
        out.append(ln)
    out.extend(pending)
    return out


# ── 부록·별지 차례 ──────────────────────────────────────────────────────────

def _tokens(text: str) -> list[tuple[str, str, str, bool]]:
    """목차·별지 목록 토큰 차례 — ('annex', 글자, 이름, False) 또는 ('sheet', 번호, 이름, 생략 여부)."""
    out: list[tuple[str, str, str, bool]] = []
    for m in _TOC_TOKEN_RE.finditer(text):
        if m.group(1):
            out.append(("sheet", m.group(1), m.group(2).strip(), bool(m.group(3))))
        else:
            out.append(("annex", m.group(4), m.group(5).strip(), False))
    return out


def toc_annexes(text: str) -> list[_Annex]:
    """본문 끝 부록 목차 → 부록 차례(목차에 적힌 별지 포함). '부록' 으로 시작하는 첫 줄부터 읽는다."""
    m = _TOC_START_RE.search(text)
    if not m:
        return []
    annexes: list[_Annex] = []
    for kind, key, name, omitted in _tokens(text[m.start():]):
        if kind == "annex":
            annexes.append(_Annex(key, name))
        elif annexes:
            annexes[-1].sheet(int(key), name).omitted |= omitted
    return annexes


def split_signature(items: list[Line | Table]) -> tuple[list[Line | Table], list[Line]]:
    """부록 글 묶음 → (서명 줄 앞 본문, 서명 줄부터 뒤 줄). 서명 뒤 줄은 별지 목록 재료다."""
    for i, it in enumerate(items):
        if isinstance(it, Line) and _SIGN_LINE_RE.match(it.text):
            return items[:i], [x for x in items[i:] if isinstance(x, Line)]
    return items, []


# ── rich JSON ────────────────────────────────────────────────────────────────

def _inline(text: str) -> list[dict[str, Any]] | None:
    out: list[dict[str, Any]] = []
    for i, part in enumerate(text.split("\n")):
        if i:
            out.append({"type": "hardBreak"})
        if part:
            out.append({"type": "text", "text": part})
    return out or None


def _opara(pid: str, indent: int, text: str, body: bool) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "opara", "attrs": {"pid": pid, "indent": indent, "slot": None, "body": body}}
    content = _inline(text)
    if content:
        node["content"] = content
    return node


def _table_node(t: Table) -> dict[str, Any]:
    def cell(c: TableCell) -> dict[str, Any]:
        para: dict[str, Any] = {"type": "paragraph"}
        if c.text:
            para["content"] = [{"type": "text", "text": c.text}]
        return {"type": "tableCell", "attrs": {"align": None, "valign": None, "colspan": c.colspan,
                                               "rowspan": c.rowspan, "colwidth": None}, "content": [para]}
    return {"type": "table", "attrs": {"title": ""},
            "content": [{"type": "tableRow", "content": [cell(c) for c in r]} for r in t.rows]}


def _para_blocks(paras: list[Para], base: str, depth: int) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for i, p in enumerate(paras):
        pid = f"{base}-{i + 1}"
        out.append(_opara(pid, depth, p.text.strip(), body=True))
        out.extend(_table_node(t) for t in p.tables)
        out.extend(_para_blocks(p.children, pid, depth + 1))
    return out


def unit_blocks(items: list[Line | Table], base: str) -> list[dict[str, Any]]:
    """부록(별지) 글 묶음 → 본문 단락·표 블록. 번호 단락이 없으면 글 전체(표는 그 뒤)를 단락 하나로."""
    paras = parse_paragraphs(items)
    if paras:
        return _para_blocks(paras, f"pdf-{base}", 0)
    lines = [x for x in items if isinstance(x, Line)]
    text = "".join((_joiner(a, b) if a else "") + b.text for a, b in zip([None, *lines], lines))
    out = [_opara(f"pdf-{base}-1", 0, text, body=True)] if text.strip() else []
    return out + [_table_node(t) for t in items if isinstance(t, Table)]


# ── 조립 ─────────────────────────────────────────────────────────────────────

def build_annex_doc(toc_text: str, kinds: list[PageKind],
                    units: dict[tuple[str, int | None], list[Line | Table]]) -> dict[str, Any] | None:
    """부록 목차 글 + 쪽 가르기 + 부록(별지) 글 묶음(줄·표, 쪽 순) → 부록 서식 문서. 부록이 하나도 없으면 None.

    units 키 = (부록 글자, 별지 번호 | None). 묶음의 서명 줄 뒤 별지 목록은 그 부록의 별지로 읽는다.
    """
    annexes = toc_annexes(toc_text)
    by = {a.letter: a for a in annexes}

    def annex(letter: str, title: str | None) -> _Annex:
        if letter not in by:
            by[letter] = _Annex(letter, title or "")
            annexes.append(by[letter])
        elif title and not by[letter].title:
            by[letter].title = title
        return by[letter]

    for k in kinds:
        if not k.annex or k.annex not in _GA or k.kind not in (*TEXT_KINDS, *FIGURE_KINDS):
            continue
        a = annex(k.annex, k.annex_title)
        if k.sheet is not None:
            s = a.sheet(k.sheet, k.sheet_title)
            s.figure |= k.kind in FIGURE_KINDS
    bodies: dict[tuple[str, int | None], list[Line | Table]] = {}
    for (letter, sheet), items in units.items():
        if not letter or letter not in _GA:
            continue
        body, tail = split_signature(items)
        bodies[(letter, sheet)] = body
        a = annex(letter, None)
        for kind, key, name, omitted in _tokens("\n".join(ln.text for ln in tail)):
            if kind == "sheet":
                a.sheet(int(key), name).omitted |= omitted
    if not annexes:
        return None
    content: list[dict[str, Any]] = []
    for a in annexes:
        aid = annex_id(a.letter)
        content.append(_opara(aid, 0, a.title, body=False))
        content += unit_blocks(bodies.get((a.letter, None), []), aid)
        for n in sorted(a.sheets):
            s = a.sheets[n]
            sid = f"{aid}{n}"
            content.append(_opara(sid, 1, s.title + (" : 생략" if s.omitted else ""), body=False))
            if s.figure and not s.omitted:
                content.append({"type": "odrawing", "attrs": {"sheetId": sid, "title": s.title}})
            content += unit_blocks(bodies.get((a.letter, n), []), sid)
    return {"type": "doc", "content": content}


def annex_draft(pdf_path: str) -> tuple[dict[str, Any] | None, list[int]]:
    """명령서 PDF → (부록 서식 문서, 부록 글·표를 읽은 쪽). 부록이 없으면 (None, [])."""
    classes = classify_pages(pdf_path)
    if not classes:
        return None, []
    kinds = classify_page_kinds(classes)
    body, _appendix = split_body(classes)
    end_text = body[-1].text or ""
    m = _BASE_ORDER_END_RE.search(end_text)
    toc_text = end_text[m.end():] if m else end_text
    annex_pages = [k.page for k in kinds if k.kind in TEXT_KINDS and k.annex]
    body_pages = [c.page_no for c in body if c.has_text]
    read = body_pages + annex_pages
    lines = dict(zip(read, drop_running_lines(_read_lines(pdf_path, read)))) if annex_pages else {}
    tables = _read_tables(pdf_path, annex_pages) if annex_pages else {}
    units: dict[tuple[str, int | None], list[Line | Table]] = {}
    for k in kinds:
        if k.page in annex_pages and k.annex:
            units.setdefault((k.annex, k.sheet), []).extend(with_tables(lines[k.page], tables.get(k.page, [])))
    return build_annex_doc(toc_text, kinds, units), annex_pages
