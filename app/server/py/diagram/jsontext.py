"""LLM JSON 응답 파싱 — strict 먼저, 실패 시 truncation 복구.

순수 모듈(표준 라이브러리만 사용) — 앱/모델 의존성이 없어 단독 테스트가 쉽다.
feature/opord analyzer 의 salvage 로직을 참고해 새로 작성했다.
"""
from __future__ import annotations

import json
import logging
import re

logger = logging.getLogger(__name__)

# 모델이 ```json … ``` 펜스를 두르는 경우 제거.
_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.MULTILINE)


def parse_json_with_status(raw: str) -> tuple[dict, str]:
    """(parsed_dict, status) 반환.

    status:
      - "ok"       : json.loads 가 그대로 성공
      - "salvaged" : 잘리거나 깨졌지만 top-level 키를 ≥1 복구
      - "failed"   : 파싱 불가
    """
    cleaned = _FENCE_RE.sub("", raw).strip()
    try:
        obj = json.loads(cleaned)
        if isinstance(obj, dict):
            return obj, "ok"
        # JSON 은 맞지만 dict 가 아니면(배열·스칼라) 추출 결과로는 쓸 수 없다.
        return {}, "failed"
    except json.JSONDecodeError:
        pass

    recovered = _salvage_truncated_json(cleaned)
    if recovered:
        logger.warning(
            "opord: JSON parse 실패했지만 %d개 키 복구 (len=%d)",
            len(recovered), len(cleaned),
        )
        return recovered, "salvaged"

    logger.warning("opord: JSON parse 실패 + 복구 불가, raw 앞부분: %s", raw[:300])
    return {}, "failed"


def looks_truncated(raw: str) -> bool:
    """응답이 닫는 괄호로 안 끝나면 잘린 것으로 추정.

    salvage 가 안 걸려도(파싱은 됐지만 분명히 잘린 경우) 절단 플래그를 세우는 데 쓴다.
    """
    s = raw.rstrip()
    if not s:
        return False
    return not (s.endswith("}") or s.endswith("]"))


def _salvage_truncated_json(s: str) -> dict:
    """뒤쪽 깨진 부분을 잘라내고 균형 맞는 최대 prefix 를 파싱한다.

    뒤에서부터 한 글자씩 줄여가며 괄호 균형이 맞고 json.loads 가 통과하는 길이를 찾는다.
    잘린 꼬리는 버린다. (괄호를 문자열 내부 것까지 세는 한계가 있지만 truncation 복구엔
    대체로 충분 — feature/opord 와 동일한 절충.)
    """
    if not s.startswith("{"):
        return {}
    for end in range(len(s), 0, -1):
        candidate = s[:end]
        depth_obj = candidate.count("{") - candidate.count("}")
        depth_arr = candidate.count("[") - candidate.count("]")
        if depth_obj < 0 or depth_arr < 0:
            continue
        patched = candidate.rstrip().rstrip(",") + "]" * depth_arr + "}" * depth_obj
        try:
            obj = json.loads(patched)
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict):
            return obj
    return {}
