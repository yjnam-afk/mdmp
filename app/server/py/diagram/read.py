"""별지 그림 → 지도 맞춤 · 부대 부호 (aetem 지도 그림 판독 diagram_units 그대로 — server/src/hq/figureRead.js 가 부른다).

usage: <venv python> -I read.py <input.json>
input  { images: [{ id, file, kind }], table: [{ name, lng, lat }], vlm: true | false }
         kind: 'enemy'(적 작전예상도 · 적 상황판) · 'ops'(작전투명도) · 'fire'(화력) · 'obstacle'(장애물) — 지도 그림 쪽.
         'other'(전투편성표 등)는 지도 그림이 아니라 뺀다. table = 문서 기준점(부록 좌표표 · 표적 목록 — 'AA001' 류).
prints one JSON object (last line):
  { registration: { ok, residual_m, loo_rms_m, pairs, matched_by, anchor, per_image: { id: { corners: [[lng, lat] × 4 — 왼위 ·
    오른위 · 오른아래 · 왼아래] } } } | null,
    units: [{ image, side, sidc, lnglat, echelon, branch, branch_src, designation, higher_formation, reinforced_reduced,
              left_text, note, key }],
    report: { pages, dropped, counts, vlm_calls, cached, text_read } | { error, status } }
aetem 과 같은 규칙: 기준점 부호(십자 + 받침선)를 표 기준점과 짝지어 사영변환 — 이름표 글자(VLM 1회)가 있으면 이름 짝, 없으면 점 집합 정합 ·
다른 지도 쪽은 위상 상관 평행 이동 · 적 작전예상도 빨강 = 적, 작전투명도 파랑 = 아군, 다른 쪽 빨강은 겹치지 않는 것만(결정 ⑦).
"""
from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from diagram import diagram_units as D  # noqa: E402
from diagram.shim import PageKind  # noqa: E402

# 우리 kind → aetem 쪽 가르기의 별지 이름 (map_pages 는 '적…예상' · '작전투명도' 로 고른다)
SHEET = {"enemy": "적 작전예상도", "ops": "작전투명도", "fire": "화력운용투명도", "obstacle": "장애물운용투명도"}


def cv_only(rasters: dict[int, bytes], kinds: list[PageKind], images: list[dict], read_text: bool) -> tuple[list[dict], dict]:
    """정합 없이 부호만 — read_diagram_units 의 2)~4) 를 그대로(쪽 이동 기준 = 작전투명도 · 없으면 적 쪽 · 첫 지도 쪽),
    부대마다 자기 그림의 픽셀 가운데(px)를 싣는다. lnglat 은 없다."""
    import hashlib
    import io

    import numpy as np
    from PIL import Image

    enemy, friendly, pages = D.map_pages(kinds)
    pages = [p for p in pages if p in rasters]
    if not pages:
        return [], {}
    gray = {p: np.asarray(Image.open(io.BytesIO(rasters[p])).convert("RGB")).astype(np.float32).mean(axis=2) for p in pages}
    anchor = friendly if friendly in pages else enemy if enemy in pages else pages[0]
    offsets = {p: (0, 0) if p == anchor else D.page_offset(gray[anchor], gray[p]) for p in pages}
    by_page = {p: {k: D.page_symbols(rasters[p], p, k) for k in ("red", "blue")} for p in pages}
    ens, frs, dropped = D.pick_symbols(by_page, offsets, enemy, friendly)
    for i, s in enumerate(ens + frs, 1):
        s.no = i
    readings: dict[str, dict] = {}
    calls, cached = 0, False
    if read_text and ens + frs:
        sheet = D.tile_sheet(rasters, ens + frs)
        sha = hashlib.sha256(sheet).hexdigest()
        saved = D._load_cached(sha)
        if saved is not None:
            readings, cached = D.readings_from_response(saved.get("content") or "") or {}, True
        elif D.settings.LLM_ENABLED:
            content, truncated = asyncio.run(D.call_extract_vision([sheet], D.build_diagram_units_prompt(len(ens + frs), 0),
                                                                   D.TASK_ORG_SYSTEM_PROMPT, max_tokens=D.VLM_MAX_TOKENS, image_format="png"))
            calls = 1
            parsed = D.readings_from_response(content) if content else None
            if parsed is not None:
                readings = parsed
                D.storage.put_object(D._object_key(sha), json.dumps({"content": content, "truncated": truncated, "model": D.settings.LLM_MODEL,
                                                                     "method": D.METHOD}, ensure_ascii=False).encode("utf-8"), "application/json")
    units = []
    for side, syms in (("red", ens), ("blue", frs)):
        for s in syms:
            u = D.unit_of(s, side, readings.get(str(s.no)))
            units.append({"image": images[s.page - 1]["id"], "side": side, "sidc": u["sidc"], "lnglat": None,
                          "px": [round(s.center[0], 1), round(s.center[1], 1)],
                          **{k: u[k] for k in ("echelon", "branch", "branch_src", "designation", "higher_formation", "reinforced_reduced",
                                                "left_text", "note", "key")}})
    return units, {"offsets": {images[p - 1]["id"]: list(v) for p, v in offsets.items()}, "dropped": dropped, "vlm_calls": calls, "cached": cached}


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    inp = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    images = inp.get("images") or []
    table = [t for t in inp.get("table") or [] if t.get("name") and t.get("lng") is not None and t.get("lat") is not None]
    rasters: dict[int, bytes] = {}
    kinds: list[PageKind] = []
    sizes: dict[int, tuple[int, int]] = {}
    from PIL import Image
    for k, im in enumerate(images, 1):
        if im.get("kind") not in SHEET:
            continue
        raw = Path(im["file"]).read_bytes()
        rasters[k] = raw
        with Image.open(im["file"]) as pic:
            sizes[k] = pic.size
        kinds.append(PageKind(page=k, kind="지도 그림", sheet_title=SHEET[im["kind"]]))
    captured: dict = {}
    register = D.register

    def keep(*a, **kw):                           # 변환 행렬(h · 쪽 이동)을 받아 둔다 — 요약에는 없다
        reg = register(*a, **kw)
        captured["reg"] = reg
        return reg

    D.register = keep
    try:
        res = asyncio.run(D.read_diagram_units(rasters, kinds, table, read_text=bool(inp.get("vlm", True))))
    except D.DiagramUnitsError as e:
        # 정합 실패(기준점 부호 · 문서 기준점 부족) — 부호는 그래도 읽어 그림 픽셀로 돌려준다(부르는 쪽이 다른 맞춤으로 옮긴다)
        units, report = (cv_only(rasters, kinds, images, bool(inp.get("vlm", True))) if e.status == 422 else ([], {}))
        print(json.dumps({"registration": None, "units": units,
                          "report": {"error": str(e), "status": e.status, "cv_only": bool(units), **report}}, ensure_ascii=False))
        return 0
    reg = captured["reg"]
    per_image = {}
    for k, (w, h) in sizes.items():
        if k not in reg.offsets:
            continue
        corners = [reg.to_lnglat(k, x, y) for x, y in ((0, 0), (w, 0), (w, h), (0, h))]
        per_image[images[k - 1]["id"]] = {"corners": [[round(a, 6), round(b, 6)] for a, b in corners]}
    s = res["registration"]
    registration = {"ok": True, "residual_m": s["rms_m"], "loo_rms_m": s["loo_rms_m"], "loo_max_m": s["loo_max_m"], "pairs": s["pairs"],
                    "matched_by": s["matched_by"], "marks": s["marks"], "table": s["table"],
                    "anchor": images[s["page"] - 1]["id"], "per_image": per_image}
    units = []
    for u in res["sheets"]["enemy"] + res["sheets"]["friendly"]:
        units.append({"image": images[u["page"] - 1]["id"], "side": u["side"], "sidc": u["sidc"], "lnglat": [u["lng"], u["lat"]],
                      **{k: u[k] for k in ("echelon", "branch", "branch_src", "designation", "higher_formation", "reinforced_reduced",
                                            "left_text", "note", "key")}})
    report = {"pages": res["pages"], "dropped": res["dropped"], "counts": res["counts"], "vlm_calls": res["vlm_calls"],
              "cached": res["cached"], "text_read": res["text_read"]}
    print(json.dumps({"registration": registration, "units": units, "report": report}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
