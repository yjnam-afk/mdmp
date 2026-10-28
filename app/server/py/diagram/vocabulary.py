"""부호 어휘 — SIDC 만들기 (MDMP 이식).

aetem app/services/opord/vocabulary.py 의 build_sidc 와 같은 검증: 피아 · 제대는 data/overlay_vocabulary.json,
병과는 부호 명부 시드(data/symbol_registry_seed.json — aetem sidc_reference.SIDC_BRANCH_KO 의 근원, DB 등록분은 없다).
자리 조립은 sidc_code.build.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from . import sidc_code

_DATA = Path(__file__).resolve().parent / "data"


@lru_cache(maxsize=1)
def _vocab() -> dict[str, Any]:
    with (_DATA / "overlay_vocabulary.json").open(encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def _known_branches() -> frozenset[str]:
    rows = json.loads((_DATA / "symbol_registry_seed.json").read_text(encoding="utf-8"))["symbols"]
    return frozenset(r["code"] for r in rows if r["category"] == "unit" and r["name_ko"])


def is_valid_side(value: str | None) -> bool:
    return value in _vocab()["sides"]


def is_valid_echelon(value: str | None) -> bool:
    return value in _vocab()["echelons"]


def is_known_branch(code: str | None) -> bool:
    return bool(code) and code in _known_branches()


def build_sidc(side: str, echelon: str, branch: str, hq: bool = False) -> str:
    """Build a 20-char MIL-STD-2525D SIDC. Raises ValueError if any input fails enum validation."""
    if not is_valid_side(side):
        raise ValueError(f"invalid side: {side!r}")
    if not is_valid_echelon(echelon):
        raise ValueError(f"invalid echelon: {echelon!r}")
    if not is_known_branch(branch):
        raise ValueError(f"invalid branch: {branch!r}")
    return sidc_code.build(side, echelon, branch, hq=hq)
