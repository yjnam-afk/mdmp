"""작전지역 구역 파라미터·낱말 — `opord.ao_zones`(구역 파생)와 `coa.scene`(장면 종축)이 공유하는 정본.

여기 두는 이유는 레이어 규칙이다: `coa` 는 `infra`·`doctrine` 만 올려다볼 수 있어(`tests/test_invariants.py`
TestLayering) `opord.ao_zones` 를 직접 가져올 수 없다. 구역 깊이와 낱말은 DB 도 기하도 모르는 순수 값이라
infra 가 맞는 자리다. 근거: 방기선 위원 「센서-슈터 타격수단 추천」 대대 방어작전 지역 구분(적지종심 3km·근접 8km·후방 4km),
계획 `docs/exec-plans/active/ipb_ao_zones_w3b.md` §2 · `tactical_scene_zones_w3c.md` §2.1.

그림의 순서(앞→뒤)는 **[전투초선] 적지종심 3km | 경계 [전단] 주방어 | 후방 4km** 다 — 전투초선이 작전지역의
앞 끝이고 적지종심지역은 그 **뒤** 3km 다(pptx 도형 좌표로 확인, 운용자 결정 2026-09-14 "우리 대대 것만 보여야 한다").
처음 구현은 적지종심을 전투초선 앞에 붙여 대대 면이 3km 앞으로 나가 있었다.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, fields, replace


@dataclass(frozen=True)
class ZoneParams:
    """구역 깊이(km). 전부 v0 파라미터 — 운용자가 준다는 정면·종심 문서가 오면 교체."""

    deep_km: float = 3.0        # 적지종심지역 깊이(전투초선 **뒤**) — 전투초선 자체가 작전지역 전방 한계
    security_km: float = 5.0    # 전투초선이 없을 때 전단선 앞 대체 거리(700여단 실측 4.5~5.3) = 전방 한계 대체
    mba_km: float = 3.0         # 주방어지역 깊이(전단선 뒤). 그림의 근접 8 = 경계+주방어는 명목값 — 실거리 경계에
                                # 맞춰 8−경계 로 잡으면 도면 뒤 경계를 넘어 후방이 사라져(s_700_1) 고정값으로 둔다
    frame_margin_km: float = 2.0  # 울타리 = 선 전체 bbox 를 이만큼 키운 상자
    # 후방지역 깊이(자료 4km)는 파라미터가 아니다 — 후방은 작전지역(저장본 또는 파생 면) 자신의
    # 뒤 끝이 닫는다. 후방 경계선이 없으면 파생 면 자체가 안 나오므로 대체 깊이를 쓸 자리가 없다.
    company_cover_km: float = 2.0  # 관심지역 링 = 책임지역을 옆·앞·뒤 사방 이만큼 넓힌 것(중대 커버) — "관심지역은
                                # 책임지역보다 중대 커버만큼 커져야"·"딱 책임지역에서만 늘리면 된다"(운용자 결정 2026-09-25,
                                # FP-024). 교리 문단 없음 [미확인] — 파라미터 카드 후보(docs/doctrine/parameter_cards/company_cover_km.md).
    # 운용자 작전별 깊이(IPB 구역 경계선 끌기, 운용자 승인 2026-10-04) — 둘 다 전단선 앞 거리(km)이고, 주면 그 선은
    # 전단선을 적 방향으로 그만큼 평행 이동한 선이다. None = 종전 계산(도면 전투초선 기준).
    security_depth_km: float | None = None   # 경계지역 깊이 = 적지종심↔경계 선. None = 전투초선을 deep_km 뒤로 민 선
    forward_limit_km: float | None = None    # 전방 한계. None = 도면 전투초선(없으면 security_km)

    @property
    def front_km(self) -> float:
        """전단 앞 전방 한계 거리 — 운용자 값, 없으면 security_km(전투초선이 없을 때의 대체 거리)."""
        return self.forward_limit_km if self.forward_limit_km is not None else self.security_km

    @property
    def security_front_km(self) -> float:
        """전단 앞 적지종심↔경계 선 거리 — 운용자 값, 없으면 전방 한계 − deep_km."""
        return self.security_depth_km if self.security_depth_km is not None else self.front_km - self.deep_km


DEFAULT_ZONE_PARAMS = ZoneParams()   # frozen — 기본 인자로 공유해도 안전

# 운용자 낱말(ipb_layers 'zone_depths' 키) → ZoneParams 필드. 환산은 여기 한 곳(`with_zone_depths`).
ZONE_DEPTH_FIELDS = {"security_depth_km": "security_depth_km",   # 경계지역 깊이(전단 앞)
                     "mba_depth_km": "mba_km",                   # 주방어 깊이(전단 뒤)
                     "forward_limit_km": "forward_limit_km"}     # 전방 한계(전단 앞)
ZONE_DEPTH_LABELS = {"security_depth_km": "경계지역 깊이", "mba_depth_km": "주방어 깊이", "forward_limit_km": "전방 한계"}


def with_zone_depths(base: ZoneParams, raw: dict | None,
                     front_km: float | None = None) -> tuple[ZoneParams, dict[str, float], list[str]]:
    """운용자 작전별 깊이(`ZONE_DEPTH_FIELDS` 키)를 base 위에 덮는다 → (params, 받아들인 값, 경고).

    값은 0 보다 큰 유한 수여야 하고, 경계지역 깊이는 전방 한계보다 짧아야 한다. 전방 한계 기준 = front_km(구역을
    자르는 작전지역 앞 끝의 실제 거리 — 운용자 전방 한계·도면 전투초선·운용자 링 앞 끝이 이미 반영된 값, 호출측이
    기하로 잰다) → 운용자 전방 한계 → base.front_km. front_km 이 없으면 도면 전투초선이 8 km 여도 기준이
    security_km(5)이 되어 그 앞의 경계 깊이를 버렸다(리뷰 2026-10-06). 화면 정본 규칙: zoneDepths.ts frontOf.
    어긋난 값은 버리고(그 항목만 기본 계산) 경고한다 — 저장본이 망가져도 구역 파생은 산다.
    """
    vals: dict[str, float] = {}
    warns: list[str] = []
    for key in ZONE_DEPTH_FIELDS:
        v = (raw or {}).get(key) if isinstance(raw, dict) else None
        if v is None:
            continue
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v <= 0:
            warns.append(f"{ZONE_DEPTH_LABELS[key]} 저장값({v})이 잘못돼 기본 계산을 씀")
            continue
        vals[key] = float(v)
    front = front_km if front_km is not None else vals.get("forward_limit_km", base.front_km)
    if vals.get("security_depth_km", 0.0) >= front:
        warns.append(f"경계지역 깊이 {vals.pop('security_depth_km'):g}km 가 전방 한계 {front:g}km 이상이라 기본 계산을 씀")
    return replace(base, **{ZONE_DEPTH_FIELDS[k]: v for k, v in vals.items()}), vals, warns


def zone_params_of(d: dict | None) -> ZoneParams:
    """`zones_for_situation` 응답 params(dict) → ZoneParams — 구역을 자른 값과 같은 값을 다른 소비처가 읽게(두 벌 금지)."""
    names = {f.name for f in fields(ZoneParams)}
    return ZoneParams(**{k: v for k, v in (d or {}).items() if k in names})

# 구역 키 → 낱말. 순서 = 공자 쪽(전방)부터 = 장면 종축 낱말(`coa.scene.VOCAB["along"]`)의 작전지역 안 넷.
# 파생 관심지역 구역(interest)은 FP-024(2026-09-25)에서 지웠다 — 관심지역은 저장 링(ipb_areas 'aoi') 하나이고
# 그 시드는 `ao_zones.aoi_seed_ring` 이 만든다. 전투초선 너머의 종축 낱말은 거리 띠(`coa.scene._PRE`)가 붙인다.
AO_ZONE_ORDER = ("deep", "security", "mba", "rear")
ZONE_ORDER = AO_ZONE_ORDER
ZONE_LABELS = {"deep": "적지종심지역", "security": "경계지역", "mba": "주방어지역", "rear": "후방지역"}
