"""aetem 의 DB · 원문 저장소 자리 — read.py 가 입력 JSON 을 여기 둔다 (상황 하나, situation_id 는 무시).

aetem 원본 함수(ao_zones · blue_placement · oplan_drawing)는 situation_id 로 DB 를 읽는다. 이식본은 같은 이름 · 같은
인자로 이 dict 를 읽는다 — 그래야 aetem 시험(monkeypatch 로 그 함수들을 바꿔 끼우는)이 그대로 돈다.

키 (모두 선택):
  shapes · layers        상급부대 명령 도면 (aetem opord_oplan — 편집기 도형 형식)
  doc_measures           명령서 문서 통제수단 (opord_doc.control_measures — 도면에 지경선 · 전단이 없을 때)
  ao                     저장된 IPB 작전지역 {points, seed_points?} (ipb_areas kind 'ao')
  sector                 운용자가 고친 책임지역 링 (ipb_areas kind 'sector')
  zone_depths            운용자 작전별 구역 깊이 {security_depth_km, mba_depth_km, forward_limit_km}
  aoi_params             운용자 관심지역 파라미터 {company_cover_km}
  main_sector_axis       대대 주공 축선 [[lng,lat]…] (ipb_layers 'main_sector'.axis)
  approach_axes          OPORD 접근로 FC (gazetteer.approach_axes_for_situation)
  approach               저장 접근로 FC (ipb_layers 'approach')
  battalion_ao           원문 파생 대대 AO FC (gazetteer.battalion_ao_for_situation)
  feba_chain             원문 전단 체인 [{lng, lat, …}] (gazetteer.feba_chain_for_situation)
  battalion_names        대대 과업 지명 (gazetteer.battalion_defense_names_for_situation)
  gazetteer              원문 지명 좌표 [{name, lng, lat}] (gazetteer.gazetteer_for_situation)
"""
from __future__ import annotations

from typing import Any

CURRENT: dict[str, Any] = {}


def get(key: str, default: Any = None) -> Any:
    v = CURRENT.get(key)
    return default if v is None else v
