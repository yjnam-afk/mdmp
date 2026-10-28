"""OPLAN 도면(공용 오버레이 `opord_oplan`)의 작전투명도 레이어 → 통제수단.

aetem app/services/opord/oplan_drawing.py 에서 작전지역 분석이 쓰는 부분만 옮긴 것 (shapes_to_measures · prefer_drawing ·
oplan_drawing_measures). 도면은 DB 대신 source (read.py 입력)에서 읽는다.

IPB 첫 시드(대대 작전지역·전단선)는 문서 저장 시 파생되는 control_measures 가 아니라
**도면을 직접** 읽는다(운용자 결정 2026-09-03 "IPB 시드는 작전투명도 레이어를 직접 읽으면
되지"). 운용자가 지경선·전단점을 그리고 도면만 저장해도 문서 저장 여부와 무관하게 IPB 가
같은 기준을 본다. 변환 규칙은 프론트 저장 경로(OpordManualEditor.shapesToControlMeasures)와
같다 — boundary 도형 → 전투지경선(좌·우 부대 표기), 전단 선/점 프리셋(feba/feba_pt) → 전단,
전초 점 프리셋 cop/combat_outpost → 전투초, gop → 일반초.
"""
from __future__ import annotations

from typing import Any

from aozones import source

OPLAN_OVERLAY_ID = "opord_oplan"     # frontend OpordManualEditor.oplanOverlayId('higher')
OPLAN_SCN = "round1"
OPS_LAYER_NAMES = ("작전투명도",)      # 지경선·전단이 사는 시트(계획 레이어) — 이름이 정본


def _label(s: dict) -> str:
    lab = s.get("label")
    return str((lab or {}).get("text") or "").strip() if isinstance(lab, dict) else ""


def _pts(s: dict) -> list[list[float]]:
    out = []
    for p in s.get("points") or []:
        if isinstance(p, (list, tuple)) and len(p) >= 2:
            try:
                out.append([float(p[0]), float(p[1])])
            except (TypeError, ValueError):
                continue
    return out


def shapes_to_measures(shapes: list[dict], layers: list[dict] | None,
                       layer_names: tuple[str, ...] = OPS_LAYER_NAMES) -> list[dict]:
    """도면 도형 → 통제수단(dict) 목록. layer_names 에 든 레이어의 도형만(레이어 정보가 없는 구
    저장본은 전부). 전투지경선은 무명이면 '지경선 N' 폴백(프론트와 동일 — 이름이 병합 키)."""
    name_of = {str(l.get("id")): str(l.get("name") or "") for l in (layers or []) if isinstance(l, dict)}
    out: list[dict[str, Any]] = []
    bseq = 0
    for s in shapes or []:
        if not isinstance(s, dict):
            continue
        if name_of and name_of.get(str(s.get("layer") or ""), "") not in layer_names:
            continue
        pts = _pts(s)
        t = s.get("type")
        if t == "boundary" and len(pts) >= 2:
            bseq += 1
            out.append({
                "name": _label(s) or f"지경선 {bseq}", "kind": "전투지경선",
                "geometry": {"type": "LineString", "coordinates": pts},
                "boundary_left": str(s.get("leftLabel") or "").strip(),
                "boundary_right": str(s.get("rightLabel") or "").strip(),
                "echelon": str(s.get("echelon") or ""),      # 중대 지경선(15)이 대대(16)로 굳지 않게
            })
        elif t == "preset" and s.get("preset_id") == "feba" and len(pts) >= 2:
            out.append({"name": _label(s) or "전단", "kind": "전단",
                        "geometry": {"type": "LineString", "coordinates": pts}})
        elif t == "preset" and s.get("preset_id") == "feba_pt" and len(pts) >= 1:
            out.append({"name": _label(s) or "전단", "kind": "전단",
                        "geometry": {"type": "Point", "coordinates": pts[0]}})
        elif t == "preset" and s.get("preset_id") in ("cop", "combat_outpost") and len(pts) >= 1:
            out.append({"name": _label(s) or "전투초", "kind": "전투초",
                        "geometry": {"type": "Point", "coordinates": pts[0]}})
        elif t == "preset" and s.get("preset_id") == "gop" and len(pts) >= 1:
            out.append({"name": _label(s) or "일반초", "kind": "일반초",
                        "geometry": {"type": "Point", "coordinates": pts[0]}})
    return out


def _load_overlay(situation_id: str) -> tuple[list, list] | None:
    """(이식) 도면 = 입력 shapes · layers — 없으면 None."""
    shapes = source.get("shapes")
    return (shapes, source.get("layers", [])) if shapes is not None else None


def oplan_drawing_measures(situation_id: str, layer_names: tuple[str, ...] = OPS_LAYER_NAMES) -> list[dict]:
    """상황의 OPLAN 도면(opord_oplan/round1)에서 통제수단을 읽는다. 도면이 없으면 빈 목록."""
    row = _load_overlay(situation_id)
    return shapes_to_measures(row[0], row[1], layer_names) if row else []


def prefer_drawing(drawing: list[dict], stored: list[dict], kinds: tuple[str, ...]) -> list[dict]:
    """kinds 에 대해 도면 통제수단이 하나라도 있으면 도면 것을, 없으면 저장본을 쓴다.
    나머지 종류는 저장본 그대로 — 좌표표(표가 이김)로 적은 진지·격멸지역 등은 건드리지 않는다."""
    draw_k = [c for c in drawing if c.get("kind") in kinds]
    if not draw_k:
        return stored
    return draw_k + [c for c in stored if c.get("kind") not in kinds]
