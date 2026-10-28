"""적 편제도(빨간 마름모 — 2525D 적 틀) 판독 (MDMP 추가, aetem 에 없다).

실물 적 편제도 tests/data/enemy_org_chart.jpg(AETEM/TRR '여단 방어작전 계획(명령).hwpx' BinData/image2 — 과제 7 에 올렸던
data/hqimg/7/anx-b1.jpg 의 원본 1124×457, test_task_org_chart 와 같은 사정으로 사본)로 피아 가르기 · 칩 수 · 제대(||| · || · ••• · |) ·
겹친 칩(×3) · 첫 예하부대 아래 꺾인 선의 자식 · 옆 글자 자리(122mm 등)를 보고, VLM 응답은 고정본(가짜)으로 바꿔 2행 표 · tree ·
osym side · 캐시 열쇠(c1r-)를 본다. 네트워크 없음. 아군 편성도는 test_task_org_chart 그대로 — 여기서는 피아 판정만 같이 본다.
"""
from __future__ import annotations

import asyncio
import io
import json
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from diagram import task_org_read as T
from diagram.prompts import build_task_org_prompt

DATA = Path(__file__).resolve().parent / "data"
RED = DATA / "enemy_org_chart.jpg"
BLUE = DATA / "friendly_org_chart.jpg"


@pytest.fixture(scope="module")
def raster() -> bytes:
    return RED.read_bytes()


@pytest.fixture(scope="module")
def layout(raster) -> T.Layout:
    return T.analyze(raster)


def _by_x(layout: T.Layout, parent: int | None) -> list[T.Chip]:
    return sorted((c for c in layout.chips if c.parent == parent), key=lambda c: c.bbox[0])


def test_side_detection(raster):
    assert T.detect_side(np.asarray(Image.open(io.BytesIO(raster)).convert("RGB"))) == "red"
    assert T.detect_side(np.asarray(Image.open(BLUE).convert("RGB"))) == "blue"
    assert T.detect_side(np.full((20, 20, 3), 255, dtype=np.uint8)) == "blue"            # 빈 그림은 기본값
    assert T.analyze(raster, "red").side == "red" and T.analyze(raster).side == "red"
    with pytest.raises(ValueError):
        T.analyze(raster, "green")


def test_red_chart_chips_echelons_stacks(layout):
    assert (layout.kind, layout.side, layout.method) == ("chart", "red", T.CHART_METHOD + "r")
    assert len(layout.chips) == 9 and layout.dropped == 0 and layout.cells == [] and layout.headings == []
    roots = _by_x(layout, None)
    assert len(roots) == 1
    hq = roots[0]
    assert (hq.no, hq.echelon, hq.count, hq.dashed) == (1, "17", 1, False)          # ||| = 연대 코드(count_echelon_marks 그대로)
    subs = _by_x(layout, hq.no)
    assert [c.echelon for c in subs] == ["16", "14", "16", "16", "15", "15", "15"]   # || · ••• · || · || · | · | · |
    assert [c.count for c in subs] == [3, 3, 1, 1, 1, 1, 1]
    assert all(not c.dashed for c in subs)
    child, = _by_x(layout, subs[0].no)                                              # 첫 예하부대 왼쪽 아래 꺾인 선으로 자식 하나
    assert (child.echelon, child.count, child.bbox[1] > subs[0].bbox[3]) == ("15", 3, True)
    assert all(_by_x(layout, c.no) == [] for c in subs[1:])
    assert [c.no for c in layout.chips] == list(range(1, 10)) and child.no == 3      # 번호 = 깊이 우선(본부 → 첫 예하 → 그 자식 → …)
    for c in layout.chips:                                                          # 몸통 상자 위끝은 제대 표시 위, 버스 선(y≈183) 아래
        assert c.top - 30 <= c.band < c.top
    assert all(c.band > 190 for c in subs)


def test_red_chart_text_slots(layout):
    subs = _by_x(layout, 1)
    assert [c.right_lines for c in subs] == [0, 0, 1, 1, 1, 1, 1]                   # 122mm · 120mm · 107mm · 76.2mm · RPG
    for a, b in zip(subs[2:], subs[3:]):
        assert a.right_bottom and a.right_bottom[2] < b.bbox[0]                      # 제 칩 오른쪽 한 줄, 이웃 칩 왼쪽으로 안 간다
    assert all(c.left is None for c in layout.chips)


def test_red_tile_sheet_and_prompt(raster, layout):
    im = Image.open(io.BytesIO(T.tile_sheet(raster, layout)))
    assert im.format == "PNG" and im.width == 1800
    red, blue = build_task_org_prompt(9, 0, side="red"), build_task_org_prompt(9, 0)
    assert "마름모" in red and "130300:4100" in red and "마름모" not in blue and "130300:4100" not in blue


def _readings() -> dict[str, dict]:
    r = {str(n): {"branch": "121100", "inner": "", "left": "", "right": []} for n in range(1, 10)}
    r["5"].update(branch="120500", right=["122mm"])
    r["6"].update(branch="130800", right=["120mm"])
    r["7"].update(branch="130300:4100", right=["107mm"])
    r["8"].update(branch="120400", right=["76.2mm"])
    r["9"].update(branch=None, right=["RPG"])
    return r


def _inline(cell: dict) -> list[list[str]]:
    return [[f"{n['attrs']['branch']}/{n['attrs']['echelon']}" if n["type"] == "osym" else n["text"] for n in p.get("content") or []]
            for p in cell["content"]]


def test_red_chart_table_and_tree(layout):
    table, counts = T.build_table(layout, _readings())
    tree = counts.pop("tree")
    assert table["attrs"]["title"] == T.UNCONFIRMED_TITLE
    assert counts == {"units": 9, "read": 9, "cells": 8, "dropped": 0}
    top, second = table["content"]
    assert len(top["content"]) == 1 and top["content"][0]["attrs"]["colspan"] == 7
    assert _inline(top["content"][0]) == [["121100/17"]]
    cells = [_inline(c) for c in second["content"]]
    assert cells[0] == [["121100/16", " ×3"], ["└ ", "121100/15", " ×3"]]
    assert cells[1] == [["121100/14", " ×3"]]
    assert cells[2] == [["120500/16", " 122mm"]] and cells[3] == [["130800/16", " 120mm"]]
    assert cells[4] == [["130300:4100/15", " 107mm"]] and cells[5] == [["120400/15", " 76.2mm"]]
    assert cells[6] == [[f"{T.UNKNOWN_BRANCH}/15", " RPG"]]
    syms = [n["attrs"] for row in table["content"] for c in row["content"] for p in c["content"] for n in p.get("content") or []
            if n["type"] == "osym"]
    assert len(syms) == 9 and all(s["side"] == "red" for s in syms)
    assert syms[3]["reinforced_reduced"] == "" and syms[3]["note"] == ""              # 장비 표기는 속성이 아니라 글
    assert [t["no"] for t in tree] == [1]
    kids = tree[0]["children"]
    assert [(k["no"], k["echelon"], k["count"], k["text"]) for k in kids] == [
        (2, "16", 3, ""), (4, "14", 3, ""), (5, "16", 1, "122mm"), (6, "16", 1, "120mm"),
        (7, "15", 1, "107mm"), (8, "15", 1, "76.2mm"), (9, "15", 1, "RPG")]
    assert [(k["no"], k["branch"], k["children"]) for k in kids[0]["children"]] == [(3, "121100", [])]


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


def test_red_chart_read_caches_under_red_method(monkeypatch, fake_store, raster):
    seen: list[str] = []

    async def fake_vlm(images, instruction, system_prompt, max_tokens=0, image_format="jpeg"):
        seen.append(instruction)
        assert "#1~#9" in instruction and "H1~" not in instruction
        return json.dumps({"items": [{"no": k, **v} for k, v in _readings().items()]}), False
    monkeypatch.setattr(T, "call_extract_vision", fake_vlm)
    monkeypatch.setattr(T.settings, "LLM_ENABLED", True)
    first = asyncio.run(T.read_task_org(raster))
    assert (first["kind"], first["side"], first["vlm_calls"], first["cached"], first["units"]) == ("chart", "red", 1, False, 9)
    assert list(fake_store) == [f"opord-taskorg/{T.CHART_METHOD}r-{T.raster_key(raster)}.json"]
    assert json.loads(fake_store[list(fake_store)[0]])["method"] == T.CHART_METHOD + "r"
    assert len(seen) == 1 and "마름모" in seen[0]
    again = asyncio.run(T.read_task_org(raster, "red"))
    assert (again["vlm_calls"], again["cached"], again["tree"]) == (0, True, first["tree"]) and again["table"] == first["table"]
    assert len(seen) == 1
