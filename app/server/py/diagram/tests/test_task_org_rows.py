"""괘선 표의 관계 행 수 완화 (MDMP — aetem 은 5행만 받았다): 2~6행이면 받고, 5행이 아니면 첫 열 행 머리 조각(R1…)을
VLM 이 읽은 글자를 행 이름으로, 못 읽은 행은 '행 n'. 합성 4행 표로 본다(실물 대대급 그림 data/hqimg/95 는 디스크에 없다).
"""
from __future__ import annotations

import io

import pytest
from PIL import Image, ImageDraw, ImageFont

from diagram import task_org_read as T
from diagram.prompts import build_task_org_prompt
from diagram.tests.test_task_org_read import BLACK, COLS, _chip, _hline, _vline

ROWS4 = [10, 60, 140, 220, 300, 400]                    # 머리 · 행 1~3 · 마지막 행(일반지원 꼴)


def _sample(n_rows: int = 4) -> bytes:
    rows = ROWS4 if n_rows == 4 else [10, 60, *range(140, 140 + 80 * n_rows, 80)]
    im = Image.new("RGB", (840, rows[-1] + 10), "white")
    d = ImageDraw.Draw(im)
    _hline(d, rows[0], COLS[0], COLS[-1])
    _hline(d, rows[1], COLS[0], COLS[-1])
    for y in rows[2:]:
        _hline(d, y, COLS[0], COLS[-1])
    for x in COLS:                                      # 마지막 행엔 데이터 열 사이 세로선이 없다
        _vline(d, x, rows[0], rows[-1] if x in (COLS[0], COLS[1], COLS[-1]) else rows[-2])
    f = ImageFont.load_default(size=18)
    for r in range(len(rows) - 2):                      # 첫 열 행 머리 글자 — 셋째 행은 비워 둔다('행 3')
        if r != 2:
            d.text((COLS[0] + 12, (rows[r + 1] + rows[r + 2]) // 2 - 9), f"ROW{r + 1}", fill=BLACK, font=f)
    _chip(d, 150, rows[1] + 25, "II")                   # 북 · 행 1
    _chip(d, 390, rows[3] + 25, "I")                    # 적지종심 · 행 3
    _chip(d, 300, rows[-2] + 40, "...")                 # 마지막 행
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def layout() -> T.Layout:
    return T.analyze(_sample())


def test_four_rows_grid(layout):
    assert (layout.kind, layout.n_rows) == ("table", 4)
    assert [(h.no, h.cell) for h in layout.row_tiles] == [("R1", 0), ("R2", 1), ("R4", 3)]       # 셋째 행 머리는 글자 없음
    assert sorted((c.c0, c.c1, c.r0, c.r1) for c in layout.cells) == sorted([
        *((j, j, r, r) for j in range(6) for r in range(3)), (0, 5, 3, 3)])
    assert sorted((layout.cells[c.cell].c0, layout.cells[c.cell].r0, c.echelon) for c in layout.chips) == [
        (0, 0, "16"), (0, 3, "14"), (2, 2, "15")]


def test_four_rows_table_heads(layout):
    readings = {"R1": {"text": "주요부대"}, "R2": {"text": "배속"}, "R4": {"text": "일반지원 / 기타"},
                **{str(c.no): {"branch": "121100"} for c in layout.chips}}
    table, counts = T.build_table(layout, readings)
    assert counts == {"units": 3, "read": 3, "cells": 19, "dropped": 0}
    rows = table["content"]
    assert len(rows) == 1 + 4
    heads = [r["content"][0]["content"][0]["content"][0]["text"] for r in rows[1:]]
    assert heads == ["주요부대", "배속", "행 3", "일반지원 / 기타"]
    assert rows[4]["content"][1]["attrs"]["colspan"] == 6
    table2, _ = T.build_table(layout, {})
    assert [r["content"][0]["content"][0]["content"][0]["text"] for r in table2["content"][1:]] == ["행 1", "행 2", "행 3", "행 4"]


def test_five_rows_unchanged():
    from diagram.tests.test_task_org_read import _sample as five
    layout = T.analyze(five())
    assert (layout.n_rows, layout.row_tiles) == (5, [])
    table, _ = T.build_table(layout, {})
    assert [r["content"][0]["content"][0]["content"][0]["text"] for r in table["content"][1:]] == T.REL_HEADS


def test_prompt_mentions_row_heads():
    assert "R1~R4" in build_task_org_prompt(3, 0, 4) and '"R1"' in build_task_org_prompt(3, 0, 4)
    assert "R1" not in build_task_org_prompt(3, 1)


def test_row_count_limits():
    assert T.analyze(_sample(2)).n_rows == 2
    assert T.analyze(_sample(6)).n_rows == 6
    with pytest.raises(T.TaskOrgReadError) as e:
        T.analyze(_sample(7))
    assert e.value.status == 422 and "7행" in str(e.value)
