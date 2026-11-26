"""aetem 기반 시설 자리 — 설정 · 객체 저장소 · VLM 호출 · 쪽 종류 (MDMP 이식, 나머지 모듈은 aetem 그대로).

  settings      app.config.settings 의 LLM 항목 — 환경 변수 MDMP_LLM_URL('' = 끔) · MDMP_LLM_MODEL · MDMP_LLM_TIMEOUT
  storage       app.services.infra.object_store 의 get_object_bytes · put_object — 디렉터리(MDMP_DIAGRAM_CACHE,
                기본 app/server/data/diagram-cache) 안 파일
  call_extract_vision  app.services.opord.client 와 같은 요청(OpenAI 호환 · temperature 0 · json_object · 일시 실패 1회 재시도)
  PageKind      app.services.opord.schema.PageKind 의 필드만
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

logger = logging.getLogger(__name__)
_SERVER = Path(__file__).resolve().parents[2]


class _Settings:
    LLM_BASE_URL = os.environ.get("MDMP_LLM_URL", "http://10.100.110.54:9020").rstrip("/")
    LLM_MODEL = os.environ.get("MDMP_LLM_MODEL", "gemma-4-26b")
    LLM_ENABLED = bool(LLM_BASE_URL)
    LLM_TIMEOUT_SEC = int(os.environ.get("MDMP_LLM_TIMEOUT", "120"))
    LLM_JSON_MODE = True


settings = _Settings()


class _Storage:
    @staticmethod
    def _path(key: str) -> Path:
        root = Path(os.environ.get("MDMP_DIAGRAM_CACHE") or _SERVER / "data" / "diagram-cache")
        return root / key.replace("/", os.sep)

    def get_object_bytes(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def put_object(self, key: str, data: bytes, _content_type: str = "") -> None:
        p = self._path(key)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)


storage = _Storage()

EXTRACT_TEMPERATURE = 0.0
_RETRYABLE_STATUS = frozenset({429, 500, 502, 503, 504})
_MAX_ATTEMPTS = 2
_RETRY_BACKOFF_SEC = 0.5


def _post_chat(messages: list[dict], max_tokens: int) -> tuple[str | None, bool]:
    url = f"{settings.LLM_BASE_URL}/v1/chat/completions"
    payload: dict = {"model": settings.LLM_MODEL, "messages": messages, "max_tokens": max_tokens,
                     "temperature": EXTRACT_TEMPERATURE, "stream": False}
    if "qwen" in settings.LLM_MODEL.lower():
        payload["chat_template_kwargs"] = {"enable_thinking": False}
    if settings.LLM_JSON_MODE:
        payload["response_format"] = {"type": "json_object"}
    body = json.dumps(payload).encode("utf-8")
    for attempt in range(1, _MAX_ATTEMPTS + 1):
        retryable = False
        try:
            req = urllib.request.Request(url, data=body, headers={"content-type": "application/json"})
            with urllib.request.urlopen(req, timeout=settings.LLM_TIMEOUT_SEC) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            choices = data.get("choices") or []
            if not choices:
                logger.warning("diagram: LLM choices 비어있음")
                return None, False
            choice = choices[0]
            truncated = choice.get("finish_reason") == "length"
            msg = choice.get("message", {})
            content = (msg.get("content") or "").strip() or (msg.get("reasoning") or "").strip()
            return (content or None, truncated)
        except urllib.error.HTTPError as e:
            if e.code in _RETRYABLE_STATUS:
                retryable = True
            else:
                logger.error("diagram: LLM %s 응답 %s", url, e.code)
                return None, False
        except (urllib.error.URLError, TimeoutError, OSError):
            retryable = True
        except (KeyError, ValueError, AttributeError) as exc:
            logger.error("diagram: LLM 응답 파싱 오류: %s", exc)
            return None, False
        if not retryable or attempt == _MAX_ATTEMPTS:
            return None, False
        time.sleep(_RETRY_BACKOFF_SEC * attempt)
    return None, False


async def call_extract_vision(images: list[bytes], instruction: str, system_prompt: str,
                              max_tokens: int = 16384, image_format: str = "jpeg") -> tuple[str | None, bool]:
    """도면 이미지(들)로 추출 1회 호출 (멀티모달). (content, truncated) — aetem client.call_extract_vision 과 같은 메시지."""
    parts: list[dict] = [{"type": "text", "text": instruction}]
    for img in images:
        parts.append({"type": "image_url", "image_url": {"url": f"data:image/{image_format};base64,{base64.b64encode(img).decode()}"}})
    messages = [{"role": "system", "content": system_prompt}, {"role": "user", "content": parts}]
    return await asyncio.to_thread(_post_chat, messages, max_tokens)


@dataclass
class PageKind:
    """쪽 하나의 종류와 부록 소속 — aetem schema.PageKind 의 필드(검증 없음)."""
    page: int
    kind: str
    annex: str | None = None
    annex_title: str | None = None
    sheet: int | None = None
    sheet_title: str | None = None
