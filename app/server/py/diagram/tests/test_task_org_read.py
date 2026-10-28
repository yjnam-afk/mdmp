"""과업편성표 그림 → 부록 가 전투편성표 초안 (FP-078 W3c, ⑫ — 칸·제대는 CV, VLM 은 병과·글자만).

합성 그림(괘선 표 + 파란 부호 + 점·막대 + 옆 글자)으로 칸 격자·병합·칩 칸 배치·제대·점선·글자 자리·소제목을 보고,
VLM 응답은 고정본(가짜)으로 바꿔 단대호 나누기·표 모양·캐시를 본다.
"""
from __future__ import annotations

import asyncio
import io
import json

import pytest
from PIL import Image, ImageDraw, ImageFont

from diagram import task_org_read as T

BLUE, BLACK = (128, 224, 255), (0, 0, 0)
COLS = [10, 110, 230, 350, 470, 590, 710, 830]          # 구분 + 북·남·적지종심·전투전초·후방·예비대
ROWS = [10, 60, 140, 220, 300, 400, 500]                # 머리 · 주요부대 · 배속 · 작전통제 · 직접지원 · 일반지원/기타


def _hline(d, y, x0, x1):
    d.rectangle((x0, y - 1, x1, y + 1), fill=BLACK)


def _vline(d, x, y0, y1):
    d.rectangle((x - 1, y0, x + 1, y1), fill=BLACK)


def _chip(d, x0, y0, marks="", dashed=False, w=50, h=30):
    """파란 채움 + 검은 테두리 부호. marks: 'I'·'II' 막대, '.'·'..'·'...' 점(부호 위)."""
    d.rectangle((x0, y0, x0 + w, y0 + h), fill=BLUE)
    if dashed:
        for x in range(x0, x0 + w, 10):
            d.rectangle((x, y0 - 2, x + 4, y0), fill=BLACK)
        d.rectangle((x0 - 2, y0 - 2, x0, y0 + h + 2), fill=BLACK)
        d.rectangle((x0 + w, y0 - 2, x0 + w + 2, y0 + h + 2), fill=BLACK)
        d.rectangle((x0 - 2, y0 + h, x0 + w + 2, y0 + h + 2), fill=BLACK)
    else:
        d.rectangle((x0 - 2, y0 - 2, x0 + w + 2, y0 + h + 2), outline=BLACK, width=2)
    cx = x0 + w // 2
    if marks.startswith("I"):
        xs = [cx] if marks == "I" else [cx - 10, cx + 10]
        for x in xs:
            d.rectangle((x - 1, y0 - 14, x + 1, y0 - 2), fill=BLACK)
    elif marks:
        n = len(marks)
        for k in range(n):
            x = cx + (k - (n - 1) / 2) * 14
            d.ellipse((x - 4, y0 - 14, x + 4, y0 - 6), fill=BLACK)


def _sample() -> bytes:
    im = Image.new("RGB", (840, 510), "white")
    d = ImageDraw.Draw(im)
    f = ImageFont.load_default(size=16)
    _hline(d, ROWS[0], COLS[0], COLS[-1])
    _hline(d, ROWS[1], COLS[0], COLS[-1])
    _hline(d, ROWS[-1], COLS[0], COLS[-1])
    _hline(d, ROWS[5], COLS[0], COLS[-1])
    for x in COLS:                                     # 일반지원 행엔 데이터 열 사이 세로선이 없다
        _vline(d, x, ROWS[0], ROWS[-1] if x in (COLS[0], COLS[1], COLS[-1]) else ROWS[5])
    for r in (2, 3, 4):                                # 구분·북·남은 행마다 선
        _hline(d, ROWS[r], COLS[0], COLS[3])
    _hline(d, ROWS[2], COLS[4], COLS[6])               # 전투전초·후방 — 주요부대 아래
    _hline(d, 200, COLS[4], COLS[5])                   # 전투전초 — 어긋난 선(→ 작전통제 위 220)
    _hline(d, 290, COLS[4], COLS[5])                   # 전투전초 — 어긋난 선(→ 직접지원 위 300)
    _hline(d, 176, COLS[5], COLS[6])                   # 후방 — 소제목 칸 아래(→ 140 에 붙어 사라짐)
    _hline(d, ROWS[4], COLS[5], COLS[6])               # 후방 — 직접지원 위
    # 적지종심(열 2)·예비대(열 5)는 위 네 행에 가로선이 없다 — 네 행 합친 칸
    d.text((COLS[5] + 20, 148), "HQ HQ", fill=BLACK, font=ImageFont.load_default(size=20))    # 소제목
    _chip(d, 150, 85, "II")
    d.text((133, 100), "1", fill=BLACK, font=f, stroke_width=1, stroke_fill=BLACK)                                          # A 북 주요부대
    _chip(d, 150, 245, "..")
    d.text((133, 260), "2", fill=BLACK, font=f, stroke_width=1, stroke_fill=BLACK)
    d.text((206, 234), "-1", fill=BLACK, font=f, stroke_width=1, stroke_fill=BLACK)
    d.text((206, 266), "3", fill=BLACK, font=f, stroke_width=1, stroke_fill=BLACK)                                          # B 북 작전통제
    _chip(d, 390, 250, "...")                                                            # C 적지종심
    _chip(d, 630, 200, "I")                                                              # D 후방 배속~작전통제
    _chip(d, 750, 320, "I", dashed=True)                                                 # E 예비대(점선)
    _chip(d, 300, 440, "II")
    d.text((268, 455), "610", fill=BLACK, font=f, stroke_width=1, stroke_fill=BLACK)                                        # F 일반지원
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def sample() -> bytes:
    return _sample()


@pytest.fixture(scope="module")
def layout(sample) -> T.Layout:
    return T.analyze(sample)


def _near(layout: T.Layout, x: int, y: int) -> T.Chip:
    """그린 자리(왼쪽 위)에 가장 가까운 칩 — 채움 상자는 테두리·점선 때문에 1~2px 어긋난다."""
    return min(layout.chips, key=lambda c: abs(c.bbox[0] - x) + abs(c.bbox[1] - y))


def _cell_of(layout: T.Layout, chip: T.Chip) -> tuple[int, int, int, int]:
    c = layout.cells[chip.cell]
    return c.c0, c.c1, c.r0, c.r1


def test_grid_and_merges(layout):
    cells = {(c.c0, c.c1, c.r0, c.r1) for c in layout.cells}
    assert cells == {
        *((j, j, r, r) for j in (0, 1) for r in range(4)),       # 북·남 네 칸씩
        (2, 2, 0, 3), (5, 5, 0, 3),                              # 적지종심·예비대 네 행 합침
        *((3, 3, r, r) for r in range(4)),                       # 전투전초 — 어긋난 선을 행 경계에 붙여 네 칸
        (4, 4, 0, 0), (4, 4, 1, 2), (4, 4, 3, 3),                # 후방 — 소제목 선은 사라지고 배속~작전통제 합침
        (0, 5, 4, 4),                                            # 일반지원/기타 여섯 열 한 칸
    }


def test_chips_echelon_dashed_slots(layout):
    assert len(layout.chips) == 6 and layout.dropped == 0
    a, b, c, d_, e, f = (_near(layout, *p) for p in ((150, 85), (150, 245), (390, 250), (630, 200), (750, 320), (300, 440)))
    assert [_cell_of(layout, x) for x in (a, b, c, d_, e, f)] == [
        (0, 0, 0, 0), (0, 0, 2, 2), (2, 2, 0, 3), (4, 4, 1, 2), (5, 5, 0, 3), (0, 5, 4, 4)]
    assert [x.echelon for x in (a, b, c, d_, e, f)] == ["16", "13", "14", "15", "15", "16"]
    assert [x.dashed for x in (a, b, c, d_, e, f)] == [False, False, False, False, True, False]
    assert (a.left is not None, a.right_lines) == (True, 0)
    assert (b.left is not None, b.right_top is not None, b.right_bottom is not None, b.right_lines) == (True, True, True, 2)
    assert (c.left, c.right_lines) == (None, 0)
    assert f.left is not None
    assert [x.no for x in sorted(layout.chips, key=lambda x: x.no)] == list(range(1, 7))
    assert [(h.no, layout.cells[h.cell].c0, layout.cells[h.cell].r0) for h in layout.headings] == [("H1", 4, 1)]


def test_tile_sheet_is_png(sample, layout):
    im = Image.open(io.BytesIO(T.tile_sheet(sample, layout)))
    assert im.format == "PNG" and im.width == 1800


def _readings(layout: T.Layout) -> dict[str, dict]:
    by = {p: str(_near(layout, *p).no) for p in ((150, 85), (150, 245), (390, 250), (630, 200), (750, 320), (300, 440))}
    return {
        by[(150, 85)]: {"branch": "121100", "inner": "", "left": "1", "right": ["GSR"]},     # 오른쪽 글자 자리 없음 → 버림
        by[(150, 245)]: {"branch": "121100", "inner": "TOD", "left": "2", "right": ["– 1", "3"]},
        by[(390, 250)]: {"branch": None, "inner": "정찰", "left": "", "right": []},
        by[(630, 200)]: {"branch": "999999", "inner": "", "left": "10", "right": []},
        by[(750, 320)]: {"branch": "121100", "inner": "", "left": "9", "right": []},
        by[(300, 440)]: {"branch": "130301", "inner": "", "left": "610", "right": []},
        "H1": {"text": "기동타격대"},
    }


def _grid(table: dict) -> dict[tuple[int, int], dict]:
    out: dict[tuple[int, int], dict] = {}
    covered: set[tuple[int, int]] = set()
    for r, row in enumerate(table["content"]):
        c = 0
        for cell in row["content"]:
            while (r, c) in covered:
                c += 1
            out[(r, c)] = cell
            cs, rs = cell["attrs"]["colspan"], cell["attrs"]["rowspan"]
            covered |= {(r + i, c + j) for i in range(rs) for j in range(cs)}
            c += cs
    return out


def _syms(cell: dict) -> list[dict]:
    return [n["attrs"] for p in cell["content"] for n in (p.get("content") or []) if n["type"] == "osym"]


def test_build_table(layout):
    table, counts = T.build_table(layout, _readings(layout))
    assert table["attrs"]["title"] == T.UNCONFIRMED_TITLE
    assert counts == {"units": 6, "read": 6, "cells": 18, "dropped": 0}
    g = _grid(table)
    span = lambda rc: (g[rc]["attrs"]["rowspan"], g[rc]["attrs"]["colspan"])
    assert span((1, 3)) == (4, 1) and span((1, 6)) == (4, 1) and span((2, 5)) == (2, 1) and span((5, 1)) == (1, 6)
    a, = _syms(g[(1, 1)])
    assert (a["designation"], a["reinforced_reduced"], a["echelon"]) == ("1", "", "16")
    b, = _syms(g[(3, 1)])
    assert (b["branch"], b["designation"], b["reinforced_reduced"], b["higher_formation"], b["echelon"]) == ("990200", "2", "-1", "3", "13")
    c, = _syms(g[(1, 3)])
    assert c["branch"] == "990500"                                                    # 부호 안 글자가 병과
    rear = g[(2, 5)]
    assert rear["content"][0]["content"][0]["text"] == "기동타격대"                     # 소제목이 먼저
    d_, = _syms(rear)
    assert (d_["branch"], d_["designation"]) == (T.UNKNOWN_BRANCH, "")                # 명부에 없는 코드 → 미상, 왼쪽 글자 자리 없음 → 버림
    e, = _syms(g[(1, 6)])
    assert e["dashed"] is True
    f, = _syms(g[(5, 1)])
    assert (f["branch"], f["designation"], f["echelon"]) == ("130301", "610", "16")


def test_to_unit_text_rules():
    chip = T.Chip(1, (0, 0, 10, 10), 0, 0, "15", False, left=(0, 0, 1, 1), right_top=(0, 0, 1, 1), right_lines=1)
    css = T.to_unit(chip, {"branch": None, "inner": "CSS", "left": "군수지원", "right": ["( - )"]})
    assert (css.branch, css.left_text, css.designation, css.reinforced_reduced) == ("160600", "군수지원", "", "(-)")
    two = T.Chip(1, (0, 0, 10, 10), 0, 0, "15", False, right_top=(0, 0, 1, 1), right_bottom=(0, 5, 1, 6), right_lines=2)
    assert T.to_unit(two, {"right": ["전투초", "철수후"]}).note == "[전투초 철수후]"     # 한글은 비고
    one = T.to_unit(two, {"right": ["3"]})                                              # 두 줄 중 한 줄만 읽음 — 번호면 아래(M)
    assert (one.reinforced_reduced, one.higher_formation) == ("", "3")
    bottom = T.Chip(1, (0, 0, 10, 10), 0, 0, "14", False, left=(0, 0, 1, 1), right_bottom=(0, 5, 1, 6), right_lines=1)
    assert T.to_unit(bottom, {"left": "1", "right": ["10 - 3"]}).higher_formation == "10-3"
    assert T.to_unit(bottom, None).branch == T.UNKNOWN_BRANCH


def test_bad_response():
    with pytest.raises(T.TaskOrgReadError) as e:
        T.readings_from_response("표를 읽을 수 없습니다")
    assert e.value.status == 502
    assert T.readings_from_response(json.dumps({"items": [{"no": "#3", "branch": "121100"}]})) == {"3": {"no": "#3", "branch": "121100"}}


@pytest.fixture
def fake_store(monkeypatch):
    objs: dict[str, bytes] = {}

    def get(key, bucket=None):
        if key not in objs:
            raise KeyError(key)
        return objs[key]
    monkeypatch.setattr(T.storage, "get_object_bytes", get)
    monkeypatch.setattr(T.storage, "put_object", lambda key, data, ct, metadata=None, bucket=None: objs.__setitem__(key, data))
    return objs


def test_read_caches_by_method_and_raster(monkeypatch, fake_store, sample, layout):
    calls: list[tuple[str, int]] = []

    async def fake_vlm(images, instruction, system_prompt, max_tokens=0, image_format="jpeg"):
        calls.append((image_format, len(images)))
        assert "#1~#6" in instruction and "H1" in instruction
        return json.dumps({"items": [{"no": k, **v} for k, v in _readings(layout).items()]}), False
    monkeypatch.setattr(T, "call_extract_vision", fake_vlm)
    monkeypatch.setattr(T.settings, "LLM_ENABLED", True)

    first = asyncio.run(T.read_task_org(sample))
    assert (first["vlm_calls"], first["cached"], first["units"], first["read"], first["headings"]) == (1, False, 6, 6, 1)
    assert list(fake_store) == [f"opord-taskorg/{T.METHOD}-{T.raster_key(sample)}.json"]   # 1차(방식 없는 열쇠)와 안 겹친다
    again = asyncio.run(T.read_task_org(sample))
    assert (again["vlm_calls"], again["cached"]) == (0, True) and again["table"] == first["table"]
    assert calls == [("png", 1)]
    monkeypatch.setattr(T.settings, "LLM_ENABLED", False)                    # 꺼진 VLM — 보관본이면 그대로, 없으면 503
    assert asyncio.run(T.read_task_org(sample))["vlm_calls"] == 0
    fake_store.clear()
    with pytest.raises(T.TaskOrgReadError) as e:
        asyncio.run(T.read_task_org(sample))
    assert e.value.status == 503 and calls == [("png", 1)]


def test_bad_response_not_cached(monkeypatch, fake_store, sample):
    async def fake_vlm(*a, **k):
        return "모르겠다", False
    monkeypatch.setattr(T, "call_extract_vision", fake_vlm)
    monkeypatch.setattr(T.settings, "LLM_ENABLED", True)
    with pytest.raises(T.TaskOrgReadError):
        asyncio.run(T.read_task_org(sample))
    assert fake_store == {}


def test_no_table_grid():
    buf = io.BytesIO()
    Image.new("RGB", (200, 100), "white").save(buf, format="PNG")
    with pytest.raises(T.TaskOrgReadError) as e:
        T.analyze(buf.getvalue())
    assert e.value.status == 422


# aetem test_endpoint(POST /opord/{id}/task-org-read 라우터)는 옮기지 않았다 — MDMP 는 라우터 대신 taskorg.py CLI 로 부른다.
