"""작전지역 분석 (aetem IPB ① — ao_zones.zones_for_situation) CLI — server/src 가 부른다.

usage: app/server/.venv/Scripts/python.exe -I app/server/py/aozones/read.py <input.json>

input  { shapes, layers                      상급부대 명령 도면 (편집기 도형 — aetem opord_oplan 과 같은 형식)
         battalion                           우리 대대 번호 (int)
         params?   { deep_km, security_km, mba_km, frame_margin_km,     구역 깊이 기본값 바꾸기 (aetem ZoneParams)
                     company_cover_km,                                   관심지역 여유 (aetem ipb_layers 'aoi_params')
                     security_depth_km, mba_depth_km, forward_limit_km } 운용자 작전별 깊이 (aetem 'zone_depths')
         doc_measures? ao? sector? main_sector_axis? approach_axes? approach? battalion_ao? feba_chain? battalion_names?
         gazetteer?                          aetem 이 DB · 원문에서 읽는 보조 입력 (source.py) — 없으면 비어 있다 }
output (stdout 마지막 줄 JSON)
       { sector     우리 대대 책임지역 링 [[lng,lat]…] | null
         ao_source  zones 를 자른 작전지역 원천 (derived · operator · sector · none)
         zones      [{ kind: deep|security|mba|rear, label, rings: [[[lng,lat]…]…], area_km2, color }]
         aoi        관심지역 링 (책임지역을 company_cover_km 넓힌 것) | null
         lines      [{ name: 전단선|전투초선, source, coords }]  ·  cuts [{ cut, offset_km, label, coords }]
         params     구역을 자른 값 (+ front_edge_km)
         sectors    { "<대대 번호>": 책임지역 링 } — 지경선 좌 · 우 표기에 나오는 대대마다 (우리 부대를 바꿔도 다시 안 돌린다)
         per_battalion { "<대대 번호>": { sector, aoi, zones, warnings } }
         warnings   [...]  ·  fc  aetem 응답 그대로 (FeatureCollection) }
"""
from __future__ import annotations

import json
import re
import sys
from dataclasses import replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aozones import ao_zones, source  # noqa: E402
from aozones.zone_params import DEFAULT_ZONE_PARAMS, ZONE_DEPTH_FIELDS  # noqa: E402

_BASE_KEYS = ("deep_km", "security_km", "mba_km", "frame_margin_km")
_ONE_DIGIT = re.compile(r"^\d$")


def _summary(fc: dict) -> dict:
    out = {"sector": None, "aoi": None, "zones": [], "lines": [], "cuts": [],
           "ao_source": fc.get("ao_source"), "sector_source": fc.get("sector_source"),
           "params": fc.get("params"), "warnings": fc.get("warnings") or []}
    for f in fc.get("features") or []:
        p, g = f.get("properties") or {}, f.get("geometry") or {}
        k = p.get("kind")
        if k == "battalion_sector":
            out["sector"] = g["coordinates"][0]
            out["sector_area_km2"] = p.get("area_km2")
        elif k == "zone":
            rings = [g["coordinates"][0]] if g["type"] == "Polygon" else [c[0] for c in g["coordinates"]]
            out["zones"].append({"kind": p["zone"], "label": p["label"], "rings": rings, "area_km2": p.get("area_km2"), "color": p.get("stroke")})
        elif k == "aoi_seed":
            out["aoi"] = g["coordinates"][0]
            out["company_cover_km"] = p.get("company_cover_km")
        elif k == "line":
            out["lines"].append({"name": p.get("name"), "source": p.get("source"), "coords": g["coordinates"]})
        elif k == "zone_cut":
            out["cuts"].append({"cut": p.get("cut"), "offset_km": p.get("offset_km"), "label": p.get("label"), "coords": g["coordinates"]})
    return out


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    inp = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    params = inp.get("params") or {}
    source.CURRENT.clear()
    source.CURRENT.update({k: v for k, v in inp.items() if k not in ("battalion", "params")})
    # 관심지역 여유 · 운용자 작전별 깊이 = aetem 이 ipb_layers 에서 읽는 값 (zones_for_situation 이 검증해 덮는다)
    if "company_cover_km" in params:
        source.CURRENT["aoi_params"] = {"company_cover_km": params["company_cover_km"]}
    depths = {k: params[k] for k in ZONE_DEPTH_FIELDS if k in params}
    if depths:
        source.CURRENT["zone_depths"] = {**(source.CURRENT.get("zone_depths") or {}), **depths}
    base = {k: float(params[k]) for k in _BASE_KEYS if k in params}
    if base:
        ao_zones._DEFAULT_PARAMS = replace(DEFAULT_ZONE_PARAMS, **base)

    bn = int(inp.get("battalion") or 1)
    fc = ao_zones.zones_for_situation("mdmp", battalion=bn)
    out = _summary(fc)

    # 지경선 좌 · 우 표기에 나오는 대대마다 — 우리 부대를 바꾸면 다시 돌리지 않고 고른다
    try:
        cms = ao_zones.oplan_drawing_measures("mdmp")
        lines = ao_zones.boundary_lines(cms) or ao_zones.boundary_lines(
            ao_zones.prefer_drawing(cms, ao_zones.opord_control_measures("mdmp"), ("전투지경선",)))
    except Exception:  # noqa: BLE001
        lines = []
    nums = sorted({int(x) for ln in lines for x in (ln.left.strip(), ln.right.strip()) if _ONE_DIGIT.match(x)} | {bn})
    per = {}
    for n in nums:
        s = out if n == bn else _summary(ao_zones.zones_for_situation("mdmp", battalion=n))
        per[str(n)] = {"sector": s["sector"], "aoi": s["aoi"], "zones": s["zones"], "warnings": s["warnings"]}
    out["sectors"] = {k: v["sector"] for k, v in per.items() if v["sector"]}
    out["per_battalion"] = per
    out["battalion"] = bn
    out["fc"] = fc
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
