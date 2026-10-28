"""PageKind (opord 쪽 종류) — the two types page_kinds.py needs from the planning tool's schema.py."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

PageKindName = Literal["본문", "서명", "부록 글", "부록 표", "지도 그림", "편성표 그림", "좌표표"]


class PageKind(BaseModel):
    """쪽 하나의 종류와 부록 소속(예: 19쪽 = 지도 그림 · 부록 라 화력 · 별지1 화력운용투명도)."""
    page: int
    kind: PageKindName
    annex: str | None = None
    annex_title: str | None = None
    sheet: int | None = None
    sheet_title: str | None = None
