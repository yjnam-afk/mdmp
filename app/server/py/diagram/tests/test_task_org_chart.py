"""편성도(계통도 — 괘선 없이 연결선으로 위아래) 판독 (MDMP 추가, aetem 에 없다).

실물 여단 편성도 tests/data/friendly_org_chart.jpg(AETEM/TRR '여단 방어작전 계획(명령).hwpx' BinData/image1 — 과제 7 에 올렸던
data/hqimg/7/anx-a0.jpg 의 원본, 과제 7 그림은 2026-10-28 19:35 '상급부대 계획 복사'로 과제 6 것으로 바뀌어 사본을 둔다)로
칩 수 · 제대 · 겹친 칩(×3) · 위아래(꺾인 선 아래 자식) · 옆 글자 자리를 보고, VLM 응답은 고정본(가짜)으로 바꿔 2행 표 · tree ·
캐시 열쇠(c1-)를 본다. 네트워크 없음.
"""
from __future__ import annotations

import asyncio
import io
import json
from pathlib import Path

import pytest
from PIL import Image

from diagram import task_org_read as T

CHART = Path(__file__).resolve().parent / "data" / "friendly_org_chart.jpg"


@pytest.fixture(scope="module")
def raster() -> bytes:
    return CHART.read_bytes()


@pytest.fixture(scope="module")
def layout(raster) -> T.Layout:
    return T.analyze(raster)


def _by_x(layout: T.Layout, parent: int | None) -> list[T.Chip]:
    return sorted((c for c in layout.chips if c.parent == parent), key=lambda c: c.bbox[0])


def test_chart_chips_echelons_stacks(layout):
    assert layout.kind == "chart" and layout.method == T.CHART_METHOD
    assert len(layout.chips) == 10 and layout.dropped == 0 and layout.cells == [] and layout.headings == []
    roots = _by_x(layout, None)
    assert len(roots) == 1
    hq = roots[0]
    assert (hq.no, hq.echelon, hq.count, hq.dashed) == (1, "17", 1, False)          # ||| = 연대 코드(count_echelon_marks 그대로)
    subs = _by_x(layout, hq.no)
    assert [c.echelon for c in subs] == ["16", "15", "16", "16", "15", "13", "16", "16"]
    assert [c.count for c in subs] == [3, 3, 1, 1, 1, 1, 1, 1]
    assert all(not c.dashed for c in subs)
    child, = _by_x(layout, subs[0].no)                                              # 첫 예하부대 아래 꺾인 선으로 자식 하나
    assert (child.echelon, child.count, child.bbox[1] > subs[0].bbox[3]) == ("15", 3, True)
    assert all(_by_x(layout, c.no) == [] for c in subs[1:])
    assert [c.no for c in layout.chips] == list(range(1, 11)) and child.no == 3      # 번호 = 깊이 우선(본부 → 첫 예하 → 그 자식 → …)


def test_chart_text_slots(layout):
    subs = _by_x(layout, 1)
    assert (subs[2].right_lines, subs[3].right_lines) == (1, 1)                   # 105mm · 155mm 는 제 칩 오른쪽 한 줄
    assert subs[2].right_bottom and subs[2].right_bottom[2] < subs[3].bbox[0]
    assert all(c.left is None for c in subs)                                       # 낱말이 이웃 칩 왼쪽으로 갈라지지 않는다
    assert all(c.right_lines == 0 for c in subs[:2] + subs[4:])


def test_chart_tile_sheet(raster, layout):
    im = Image.open(io.BytesIO(T.tile_sheet(raster, layout)))
    assert im.format == "PNG" and im.width == 1800


def _readings() -> dict[str, dict]:
    r = {str(n): {"branch": "121100", "inner": "", "left": "", "right": []} for n in range(1, 11)}
    r["4"]["branch"] = "120500"
    r["5"].update(branch="130300", right=["105mm"])
    r["6"].update(branch="130300", right=["155mm"])
    r["8"].update(branch=None, inner="✪")
    r["9"].update(branch="130100", right=["(-)"])      # 증감은 속성으로 (오른쪽 글자 자리가 없어 버려진다 — 지어내기 막기)
    return r


def _inline(cell: dict) -> list[list[str]]:
    return [[f"{n['attrs']['branch']}/{n['attrs']['echelon']}" if n["type"] == "osym" else n["text"] for n in p.get("content") or []]
            for p in cell["content"]]


def test_chart_table_and_tree(layout):
    table, counts = T.build_table(layout, _readings())
    tree = counts.pop("tree")
    assert table["attrs"]["title"] == T.UNCONFIRMED_TITLE
    assert counts == {"units": 10, "read": 10, "cells": 9, "dropped": 0}
    top, second = table["content"]
    assert len(top["content"]) == 1 and top["content"][0]["attrs"]["colspan"] == 8
    assert _inline(top["content"][0]) == [["121100/17"]]
    cells = [_inline(c) for c in second["content"]]
    assert cells[0] == [["121100/16", " ×3"], ["└ ", "121100/15", " ×3"]]            # 자식은 둘째 단락
    assert cells[1] == [["120500/15", " ×3"]]
    assert cells[2] == [["130300/16", " 105mm"]] and cells[3] == [["130300/16", " 155mm"]]
    assert cells[5] == [[f"{T.UNKNOWN_BRANCH}/13"]]                                 # 명부에 없는 글자 부호 → 미상
    assert cells[6] == [["130100/16"]]
    sym = second["content"][2]["content"][0]["content"][0]["attrs"]
    assert (sym["reinforced_reduced"], sym["note"], sym["side"]) == ("", "", "blue")  # 장비 표기는 속성이 아니라 글
    assert [t["no"] for t in tree] == [1]
    kids = tree[0]["children"]
    assert [(k["no"], k["echelon"], k["count"], k["text"]) for k in kids] == [
        (2, "16", 3, ""), (4, "15", 3, ""), (5, "16", 1, "105mm"), (6, "16", 1, "155mm"),
        (7, "15", 1, ""), (8, "13", 1, ""), (9, "16", 1, ""), (10, "16", 1, "")]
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


def test_chart_read_caches_under_chart_method(monkeypatch, fake_store, raster):
    calls: list[str] = []

    async def fake_vlm(images, instruction, system_prompt, max_tokens=0, image_format="jpeg"):
        calls.append(image_format)
        assert "#1~#10" in instruction and "H1~" not in instruction and "R1~" not in instruction
        return json.dumps({"items": [{"no": k, **v} for k, v in _readings().items()]}), False
    monkeypatch.setattr(T, "call_extract_vision", fake_vlm)
    monkeypatch.setattr(T.settings, "LLM_ENABLED", True)
    first = asyncio.run(T.read_task_org(raster))
    assert (first["kind"], first["vlm_calls"], first["cached"], first["units"], first["read"]) == ("chart", 1, False, 10, 10)
    assert list(fake_store) == [f"opord-taskorg/{T.CHART_METHOD}-{T.raster_key(raster)}.json"]
    assert json.loads(fake_store[list(fake_store)[0]])["method"] == T.CHART_METHOD
    again = asyncio.run(T.read_task_org(raster))
    assert (again["vlm_calls"], again["cached"], again["tree"]) == (0, True, first["tree"]) and again["table"] == first["table"]
    assert calls == ["png"]


def test_blank_picture_still_422():
    buf = io.BytesIO()
    Image.new("RGB", (200, 100), "white").save(buf, format="PNG")
    with pytest.raises(T.TaskOrgReadError) as e:
        T.analyze(buf.getvalue())
    assert e.value.status == 422 and "괘선" in str(e.value)
