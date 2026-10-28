"""20자리 부호 번호(MIL-STD-2525D SIDC) 만들기·읽기 정본 (FP-083 W1).

순수 모듈 — 표준 라이브러리만 쓴다(app.database·다른 app.services 를 import 하지 않는다). infra 맨 아래 층이라
분류기(`unit_classification`)·서비스·지형 엔진 이미지가 모두 쓸 수 있다. 만들기 사본(`parser/sidc.build_sidc_string`·
`opord/vocabulary.build_sidc`·`own_seed._order_sidc`·`db_seed.populate_report_sidc`·`scripts/forces_yaml_to_overlay`)은
전부 `build` 를 부르고, 해석(`sidc/parse.parse`·`unit_classification.branch_echelon_from_sidc`)은 `parse` 를 부른다.
프론트 짝 = `frontend/src/lib/sidc/sidcCode.ts` — 두 쪽이 같은 기대값 파일
`frontend/src/lib/sidc/__fixtures__/sidc_cases.json` 으로 대조된다.

자리(0부터):
  0-1 버전 '10' | 2 문맥 '0' | 3 피아(std_id: 3=아군·6=적·0=미상) | 4-5 심볼 세트 '10'(지상부대) |
  6 상태 '0'(만들 때 늘 '0' — 옛 데이터의 '1' 은 피아 아님, 읽기는 그대로 된다) | 7 type_role(2·6=본부, 3·7=가짜 본부) |
  8-9 제대 | 10-15 병과 entity | 16-19 수식자(복합 키 'entity:mod4' 의 mod4, 없으면 '0000')
"""
from __future__ import annotations

import re

VERSION = "10"
CONTEXT = "0"
SYMBOL_SET = "10"   # 지상부대
# 상태(idx6)는 '0' 고정 — 피아는 idx3 가 맡는다. 옛 side 프록시('1'=적)는 milsymbol 에서 적 부대 전체에
# 점선(anticipated)을 씌워 폐지(Phase 2 단계 6). 저장 데이터 잔재 정리는 FP-083 W6.
STATUS = "0"
MODIFIER_NONE = "0000"

STD_ID_UNKNOWN = "0"
STD_ID_FRIEND = "3"
STD_ID_HOSTILE = "6"
SIDE_TO_STD_ID: dict[str, str] = {"blue": STD_ID_FRIEND, "red": STD_ID_HOSTILE}
STD_ID_TO_SIDE: dict[str, str] = {STD_ID_FRIEND: "blue", STD_ID_HOSTILE: "red"}

TYPE_ROLE_NONE = "0"
TYPE_ROLE_HQ = "2"
TYPE_ROLE_TASK_FORCE_HQ = "6"
# 명부 정본 app/services/parser/db_seed.py:103-105('2' Headquarters / '4' Task Force / '6' Task Force HQ).
# '4' 는 본부가 아니라 편성 형태라 뺀다.
HQ_TYPE_ROLES = frozenset({TYPE_ROLE_HQ, TYPE_ROLE_TASK_FORCE_HQ})
# 2525D idx7 '3' Feint/Dummy HQ · '7' Feint/Dummy TF HQ — 그림·도면 읽기에선 본부 깃대를 단다(FP-083 결정 E3).
DUMMY_HQ_TYPE_ROLES = frozenset({"3", "7"})

ECHELON_NONE = "00"
BRANCH_NONE = "000000"

_SIDC_RE = re.compile(r"^\d{20}$")


def build(
    identity: str,
    echelon: str = ECHELON_NONE,
    branch: str = BRANCH_NONE,
    *,
    type_role: str = TYPE_ROLE_NONE,
    hq: bool = False,
) -> str:
    """20자리 SIDC 를 만든다 — 만들기의 한 함수.

    identity: 피아 — side 단어('blue'|'red') 또는 std_id 한 자리('0'|'3'|'6' 등).
    echelon: 제대 두 자리('11'~'22', 한국군 '대'='19').
    branch: 병과 6자리 또는 복합 키 'entity:mod4'(예 '130300:4100') — entity 는 10~15, mod4 는 16~19 자리.
    type_role: idx7 그대로. hq=True 면 '2'(본부)로 덮는다.

    자리 길이가 맞지 않으면(= 20자리가 안 되면) ValueError — 하류(legacy_remap·프론트 usesSpecIcon 등)가 전부 len==20 을 전제로
    비대상 판정을 하므로 비정형 SIDC 는 조용히 누락된다. 조용한 통과보다 여기서 터뜨린다.
    """
    std_id = SIDE_TO_STD_ID.get(identity, identity)
    role = TYPE_ROLE_HQ if hq else type_role
    entity, _, mod = branch.partition(":")
    modifier = mod or MODIFIER_NONE
    if len(std_id) != 1 or len(role) != 1 or len(echelon) != 2 or len(entity) != 6 or len(modifier) != 4:
        raise ValueError(
            f"sidc_code.build: 자리 길이가 틀림 — identity={identity!r} type_role={role!r} "
            f"echelon={echelon!r} branch={branch!r}"
        )
    return f"{VERSION}{CONTEXT}{std_id}{SYMBOL_SET}{STATUS}{role}{echelon}{entity}{modifier}"
