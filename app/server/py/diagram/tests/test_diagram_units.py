"""(MDMP 이식 — aetem tests/test_opord_diagram_units.py 그대로, 라우터 시험 test_endpoint 만 뺐다)

지도 그림 부호 → 도면 부대 초안 (FP-078 W4 — 정합·위치·제대·병과는 CV, VLM 은 글자만 한 번).

합성 지도(어두운 바탕 + 기준점 십자 + 파란·빨간 부호)로 기준점 찾기·점 집합/이름표 정합·쪽 사이 이동·부호 쌍 가르기·제대·병과·
시트 고르기(결정 ⑦)를 보고, VLM 응답은 고정본(가짜)으로 바꿔 글자 규칙·보관(캐시)·엔드포인트를 본다.
"""
from __future__ import annotations

import asyncio
import io
import json
import math

import numpy as np
import pytest
from PIL import Image, ImageDraw

from diagram import diagram_units as D
from diagram.shim import PageKind

BG, BLACK, BLUE, RED = (90, 105, 80), (0, 0, 0), (128, 224, 255), (255, 128, 128)
# 기준점 픽셀 자리와 진짜 변환(픽셀 → lng·lat, 약간 비스듬한 사영) — 표 좌표는 이 변환으로 만든다.
MARKS = [(120, 90), (430, 140), (760, 110), (1040, 170), (200, 330), (520, 300), (880, 360), (1100, 420), (330, 520), (700, 560),
         (980, 600)]
H_TRUE = np.array([[1.4e-4, 1.0e-5, 128.05], [-6.0e-6, -1.2e-4, 37.95], [2.0e-8, 1.0e-8, 1.0]])


def _to_ll(x: float, y: float) -> tuple[float, float]:
    v = H_TRUE @ np.array([x, y, 1.0])
    return float(v[0] / v[2]), float(v[1] / v[2])


TABLE = [{"name": f"AA{k + 1:03d}", "lng": _to_ll(x, y)[0], "lat": _to_ll(x, y)[1]} for k, (x, y) in enumerate(MARKS)]


def _cross(d: ImageDraw.ImageDraw, x: int, y: int) -> None:
    d.line((x - 8, y, x + 44, y), fill=BLACK, width=1)        # 받침선(오른쪽으로 길게)
    d.line((x, y - 17, x, y + 6), fill=BLACK, width=1)        # 세로획


def _blue(d: ImageDraw.ImageDraw, x0: int, y0: int, icon: str = "", marks: str = "", w: int = 28, h: int = 18) -> None:
    """파란 사각 부호 — icon: X(보병)·/(정찰)·+(의무)·o(기갑 타원), marks: '..'·'...' 점·'I'·'II' 막대(테두리 위)."""
    d.rectangle((x0 - 1, y0 - 1, x0 + w, y0 + h), outline=BLACK, width=1)
    d.rectangle((x0, y0, x0 + w - 1, y0 + h - 1), fill=BLUE)
    if icon == "X":
        d.line((x0, y0, x0 + w - 1, y0 + h - 1), fill=BLACK, width=2)
        d.line((x0, y0 + h - 1, x0 + w - 1, y0), fill=BLACK, width=2)
    elif icon == "/":
        d.line((x0, y0 + h - 1, x0 + w - 1, y0), fill=BLACK, width=2)
    elif icon == "+":
        d.line((x0 + w // 2, y0, x0 + w // 2, y0 + h), fill=BLACK, width=2)
        d.line((x0, y0 + h // 2, x0 + w, y0 + h // 2), fill=BLACK, width=2)
    elif icon == "o":
        d.ellipse((x0 + 6, y0 + 5, x0 + w - 7, y0 + h - 6), outline=BLACK, width=2)
    cx = x0 + w // 2
    if marks.startswith("I"):
        for x in ([cx] if marks == "I" else [cx - 4, cx + 4]):
            d.line((x, y0 - 9, x, y0 - 1), fill=BLACK, width=1)
    elif marks:
        n = len(marks)
        for k in range(n):
            x = round(cx + (k - (n - 1) / 2) * 7)
            d.rectangle((x - 1, y0 - 7, x + 1, y0 - 5), fill=BLACK)


def _red(d: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 12) -> None:
    """빨간 마름모(적) 보병 — X 는 변에 나란한 두 선."""
    d.polygon([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)], fill=RED, outline=BLACK)
    d.line((cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2), fill=BLACK, width=1)
    d.line((cx + r // 2, cy - r // 2, cx - r // 2, cy + r // 2), fill=BLACK, width=1)


def _png(im: Image.Image) -> bytes:
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def _map(shift: tuple[int, int] = (0, 0), crosses: bool = False, draw=None) -> bytes:
    """바탕 무늬(위상 상관용) + 선택 요소. shift = 같은 바탕을 (dx, dy) 옮겨 캡처한 것."""
    rng = np.random.default_rng(7)
    base = rng.integers(90, 135, size=(700, 1200)).astype(np.uint8)
    base = np.repeat(np.repeat(base[::4, ::4], 4, 0), 4, 1)[:700, :1200]
    base = np.roll(np.roll(base, shift[1], 0), shift[0], 1)
    im = Image.fromarray(np.stack([base, base + 10, base], -1).astype(np.uint8))
    d = ImageDraw.Draw(im)
    if crosses:
        for x, y in MARKS:
            _cross(d, x, y)
    if draw:
        draw(d)
    return _png(im)


def _arr(png: bytes) -> np.ndarray:
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB"))


# ── 정합 ──────────────────────────────────────────────────────────────────────

def test_find_ref_marks_skips_symmetric_cross():
    def extra(d):
        d.line((600, 250, 620, 250), fill=BLACK)              # 대칭 십자(의무 '+' 같은) — 기준점 아님
        d.line((610, 240, 610, 262), fill=BLACK)
    found = D.find_ref_marks(_arr(_map(crosses=True, draw=extra)))
    assert sorted(found) == sorted(MARKS)


@pytest.mark.parametrize("names", [None, [t["name"] for t in TABLE]])
def test_register_marks_recovers_transform(names):
    reg = D.register_marks(list(MARKS), TABLE, 19, names)
    assert reg is not None and len(reg.pairs) == len(MARKS)
    assert reg.matched_by == ("labels" if names else "geometry")
    assert all(p["name"] == f"AA{MARKS.index((p['px'], p['py'])) + 1:03d}" for p in reg.pairs)
    assert max(p["residual_m"] for p in reg.pairs) < 1 and max(p["loo_m"] for p in reg.pairs) < 1
    lng, lat = reg.to_lnglat(19, 600, 400)
    assert math.isclose(lng, _to_ll(600, 400)[0], abs_tol=1e-6) and math.isclose(lat, _to_ll(600, 400)[1], abs_tol=1e-6)


def test_register_by_labels_recovers_misread_label():
    names = [t["name"] for t in TABLE]
    names[0], names[1] = names[1], names[0]                    # 이름표 둘을 바꿔 읽음 — 변환에 안 맞아 이름 짝에서 빠지고,
    names[2] = None                                            # 못 읽은 것과 함께 이름 짝으로 맞춘 변환의 가장 가까운 짝으로 채운다
    reg = D.register_marks(list(MARKS), TABLE, 19, names)
    assert reg is not None and len(reg.pairs) == len(MARKS)
    assert all(p["name"] == f"AA{MARKS.index((p['px'], p['py'])) + 1:03d}" for p in reg.pairs)
    assert D.register_marks(list(MARKS[:4]), TABLE) is None    # 짝 부족


def test_page_offset_sign():
    ref, moved = _arr(_map()), _arr(_map(shift=(5, 3)))
    gray = lambda a: a.astype(np.float32).mean(axis=2)
    assert D.page_offset(gray(ref), gray(moved)) == (-5, -3)   # moved 의 (x, y) = ref 의 (x-5, y-3)


# ── 부호 ──────────────────────────────────────────────────────────────────────

def test_split_echelon_branch():
    def draw(d):
        _blue(d, 100, 100, "X", "...")
        _blue(d, 200, 100, "/", "..")
        _blue(d, 300, 100, "+", "I")
        _blue(d, 400, 100, "o", "II")
        _blue(d, 500, 100, "", "")                             # 아이콘 없음 — 병과 미상, 제대 미상
        _blue(d, 600, 100, "X", "I")                           # 붙은 쌍(사이 4px) — 둘로 가른다
        _blue(d, 635, 100, "/", "..")
        _red(d, 150, 300)
    png = _map(draw=draw)
    blue = D.page_symbols(png, 15, "blue")
    got = [(s.key, s.echelon, s.branch) for s in blue]
    assert got == [("p15-b0", "14", "121100"), ("p15-b1", "13", "121300"), ("p15-b2", "15", "161300"),
                   ("p15-b3", "16", "120500"), ("p15-b4", "00", None), ("p15-b5", "15", "121100"), ("p15-b6", "13", "121300")]
    red = D.page_symbols(png, 14, "red")
    assert [(s.key, s.branch) for s in red] == [("p14-r0", "121100")]


def _sym(page: int, kind: str, i: int, x: int, y: int) -> D.Symbol:
    return D.Symbol(f"p{page}-{kind[0]}{i}", page, kind, (x - 11, y - 11, x + 11, y + 11), "15", "121100")


def test_pick_symbols_rule7():
    by_page = {
        14: {"red": [_sym(14, "red", 0, 100, 100)], "blue": [_sym(14, "blue", 0, 500, 500)]},
        15: {"red": [_sym(15, "red", 0, 103, 99), _sym(15, "red", 1, 300, 300)], "blue": [_sym(15, "blue", 0, 400, 400)]},
        19: {"red": [_sym(19, "red", 0, 301, 302)], "blue": [_sym(19, "blue", 0, 400, 400)]},
        23: {"red": [_sym(23, "red", 0, 700, 100)], "blue": []},
    }
    offsets = {14: (0, 0), 15: (0, 0), 19: (-1, -2), 23: (0, 0)}
    enemy, friendly, dropped = D.pick_symbols(by_page, offsets, 14, 15)
    assert [s.key for s in enemy] == ["p14-r0", "p15-r1", "p23-r0"]
    assert [s.key for s in friendly] == ["p15-b0"]
    assert {d["key"] for d in dropped} == {"p15-r0", "p19-r0", "p14-b0", "p19-b0"}


def test_map_pages_by_sheet_name():
    kinds = [PageKind(page=13, kind="편성표 그림", annex="가"),
             PageKind(page=14, kind="지도 그림", annex="나", sheet=1, sheet_title="적 작전예상도"),
             PageKind(page=15, kind="지도 그림", annex="다", sheet=1, sheet_title="작전투명도"),
             PageKind(page=19, kind="지도 그림", annex="라", sheet=1, sheet_title="화력운용투명도")]
    assert D.map_pages(kinds) == (14, 15, [14, 15, 19])


def test_unit_of_text_rules():
    s = D.Symbol("p15-b3", 15, "blue", (0, 0, 28, 18), "00", None)
    u = D.unit_of(s, "blue", {"inner": "헌병", "left": "1", "right": ["(-)", "3", "철수후"], "branch": "121100"})
    assert (u["branch"], u["branch_src"], u["designation"], u["reinforced_reduced"], u["higher_formation"], u["note"]) == \
        ("141200", "text", "1", "(-)", "3", "[철수후]")
    assert u["sidc"][8:10] == "00" and u["sidc"][10:16] == "141200"
    v = D.unit_of(s, "red", {"branch": "130800", "left": "본부"})          # VLM 병과 코드는 쓰지 않는다
    assert (v["branch"], v["branch_src"], v["left_text"], v["designation"]) == (D.UNKNOWN_BRANCH, "unknown", "본부", "")
    w = D.unit_of(D.Symbol("k", 14, "red", (0, 0, 9, 9), "16", "121100"), "red", None)
    assert (w["branch"], w["branch_src"], w["sidc"][3], w["sidc"][8:10]) == ("121100", "cv", "6", "16")


# ── 읽기·보관 ─────────────────────────────────────────────────────────────────

def _pages() -> tuple[dict[int, bytes], list[PageKind]]:
    kinds = [PageKind(page=14, kind="지도 그림", annex="나", sheet=1, sheet_title="적 작전예상도"),
             PageKind(page=15, kind="지도 그림", annex="다", sheet=1, sheet_title="작전투명도"),
             PageKind(page=19, kind="지도 그림", annex="라", sheet=1, sheet_title="화력운용투명도")]
    rasters = {
        14: _map(shift=(2, -1), draw=lambda d: _red(d, 300, 450)),
        15: _map(shift=(1, -1), draw=lambda d: _blue(d, 600, 250, "X", "...")),
        19: _map(crosses=True, draw=lambda d: _blue(d, 600, 250, "X", "...")),
    }
    return rasters, kinds


@pytest.fixture
def fake_store(monkeypatch):
    objs: dict[str, bytes] = {}

    def get(key, bucket=None):
        if key not in objs:
            raise KeyError(key)
        return objs[key]
    monkeypatch.setattr(D.storage, "get_object_bytes", get)
    monkeypatch.setattr(D.storage, "put_object", lambda key, data, ct, metadata=None, bucket=None: objs.__setitem__(key, data))
    return objs


def test_read_uses_labels_and_caches(monkeypatch, fake_store):
    rasters, kinds = _pages()
    calls: list[str] = []

    async def fake_vlm(images, instruction, system_prompt, max_tokens=0, image_format="jpeg"):
        calls.append(instruction)
        items = [{"no": "1", "branch": None, "inner": "", "left": "", "right": ["122RL"]},
                 {"no": "2", "branch": "121100", "inner": "", "left": "1", "right": ["3"]}]
        found = D.find_ref_marks(_arr(rasters[19]))           # 이름표 번호 = 찾은 차례
        items += [{"no": f"L{k}", "text": f"AA{MARKS.index(m) + 1:03d}"} for k, m in enumerate(found, 1)]
        return json.dumps({"items": items}), False
    monkeypatch.setattr(D, "call_extract_vision", fake_vlm)
    monkeypatch.setattr(D.settings, "LLM_ENABLED", True)

    first = asyncio.run(D.read_diagram_units(rasters, kinds, TABLE))
    assert (first["vlm_calls"], first["cached"], first["text_read"]) == (1, False, True)
    assert first["registration"]["matched_by"] == "labels" and first["registration"]["anchors"] == len(MARKS)
    assert first["registration"]["offsets"] == {"14": [-2, 1], "15": [-1, 1], "19": [0, 0]}
    assert "#1~#2" in calls[0] and f"L1~L{len(MARKS)}" in calls[0]
    (e,), (f,) = first["sheets"]["enemy"], first["sheets"]["friendly"]
    assert (e["key"], e["note"], f["key"], f["designation"], f["higher_formation"], f["echelon"]) == \
        ("p14-r0", "[122RL]", "p15-b0", "1", "3", "14")
    # 적 부호 자리 = 14쪽 픽셀을 19쪽 기준으로 옮겨 진짜 변환으로 — 이름표 정합이라 거의 정확
    assert math.isclose(e["lng"], _to_ll(300 - 2, 450 + 1)[0], abs_tol=2e-4)   # 1.5 px 안
    assert [d["key"] for d in first["dropped"]] == ["p19-b0"]
    assert len(fake_store) == 1 and next(iter(fake_store)).startswith(f"opord-diagramunits/{D.METHOD}-")

    again = asyncio.run(D.read_diagram_units(rasters, kinds, TABLE))
    assert (again["vlm_calls"], again["cached"]) == (0, True) and again["sheets"] == first["sheets"] and len(calls) == 1

    monkeypatch.setattr(D.settings, "LLM_ENABLED", False)                   # 꺼진 VLM + 보관본 없음 — 글자 없이, 점 집합 정합
    fake_store.clear()
    off = asyncio.run(D.read_diagram_units(rasters, kinds, TABLE))
    assert (off["vlm_calls"], off["text_read"], off["registration"]["matched_by"]) == (0, False, "geometry")
    assert off["sheets"]["friendly"][0]["designation"] == "" and len(calls) == 1


def test_read_errors():
    rasters, kinds = _pages()
    with pytest.raises(D.DiagramUnitsError) as e:
        asyncio.run(D.read_diagram_units(rasters, kinds, TABLE[:3], read_text=False))
    assert e.value.status == 422
    with pytest.raises(D.DiagramUnitsError) as e:
        asyncio.run(D.read_diagram_units({}, kinds, TABLE, read_text=False))
    assert e.value.status == 404

