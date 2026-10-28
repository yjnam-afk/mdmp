"""과업편성표 그림 → 전투편성표 (aetem 과업편성표 판독 task_org_read 그대로).

usage: <venv python> -I taskorg.py <image> [--no-vlm] [--side red|blue|auto]
prints one JSON object (last line):
  { table: { type: 'table', attrs: { title }, content: [tableRow…] }   ← 부록 문서(annexDocRich) rich JSON 표 노드 —
           칸 = osym 부호(side · branch · echelon · designation · reinforced_reduced · higher_formation · left_text · note ·
           dashed), 합친 칸 colspan · rowspan,
    report: { raster_sha256, cached, vlm_calls, truncated, headings, units, read, cells, dropped,
              kind: 'table' | 'chart', side: 'blue' | 'red', tree } }
  | { error, status }
aetem 과 같은 규칙: 칸 · 제대 · 글자 자리는 CV(괘선 · 파란 칩 · 칩 위 점 · 막대), 병과 · 글자는 VLM 1회(같은 그림은 캐시).
MDMP 추가:
  kind 'chart' — 괘선이 없는 편성도(계통도): 칩 · 제대 · 겹친 칩(×n) · 연결선 위아래는 CV, 병과 · 옆 글자는 같은 VLM 1회
      (캐시 열쇠 c1-<sha>). table = 2행(1행 본부, 2행 예하부대 왼→오 한 칸씩 — 그 아래 부대는 같은 칸 다음 단락 '└ '),
      tree = [{no, branch, echelon, count, designation, text, children}] (서버가 나무로도 쓴다). 표 그림이면 tree = [].
  side 'red' — 적 편제도(빨간 마름모): 같은 길(칩 추출 kind='red' · 마름모 제대 띠 · 대각선 겹침 수), osym side 'red',
      캐시 열쇠 c1r-<sha>. --side 가 없으면(auto) 채움색 픽셀 수로 가른다(빨강 > 파랑이면 red).
  관계 행 2~6개 — 5행이 아니면 첫 열 행 머리를 VLM 이 읽은 글자(못 읽으면 '행 n')로.
--no-vlm: VLM 을 부르지 않는다 — 캐시가 있으면 그 판독, 없으면 칸 · 제대만(병과 미상 · 글자 없음).
"""
from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from diagram import task_org_read as T  # noqa: E402


def cv_only(raster: bytes, side: str = "auto") -> dict:
    """read_task_org 의 VLM 없는 길 — 저장된 응답이 있으면 쓰고, 없으면 판독 없이 표를 짠다."""
    layout = T.analyze(raster, side)
    sha = T.raster_key(raster)
    saved = T._load_cached(sha, layout.method)
    readings = T.readings_from_response(saved.get("content") or "") if saved else {}
    table, counts = T.build_table(layout, readings)
    return {"raster_sha256": sha, "cached": saved is not None, "vlm_calls": 0, "truncated": bool(saved and saved.get("truncated")),
            "table": table, "headings": len(layout.headings), "kind": layout.kind, "side": layout.side, "tree": [], **counts}


def _side(argv: list[str]) -> str:
    """--side red|blue|auto (없으면 auto) — '--side=red' 도 받는다."""
    for i, a in enumerate(argv):
        if a == "--side" and i + 1 < len(argv):
            return argv[i + 1]
        if a.startswith("--side="):
            return a.split("=", 1)[1]
    return "auto"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    side = _side(sys.argv[1:])
    args = [a for i, a in enumerate(sys.argv[1:]) if not a.startswith("--") and not (i > 0 and sys.argv[i] == "--side")]
    if side not in ("red", "blue", "auto"):
        print(json.dumps({"error": f"--side 는 red|blue|auto ({side!r})", "status": 400}, ensure_ascii=False))
        return 0
    raster = Path(args[0]).read_bytes()
    try:
        res = cv_only(raster, side) if "--no-vlm" in sys.argv else asyncio.run(T.read_task_org(raster, side))
    except T.TaskOrgReadError as e:
        print(json.dumps({"error": str(e), "status": e.status}, ensure_ascii=False))
        return 0
    table = res.pop("table")
    print(json.dumps({"table": table, "report": res}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
