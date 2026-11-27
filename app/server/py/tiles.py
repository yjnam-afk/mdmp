"""별지 그림 → 겹치는 정사각 조각 (사내 AI 판독용 · server/src/hq/figureRead.js).

usage: python -I tiles.py <image> [side]
prints one JSON object: { "W", "H", "tiles": [{ "x", "y", "w", "h", "b64" (JPEG) }] } — 조각은 side px (기본 700) · 3/4 간격으로
겹친다. 그림이 작으면 조각 하나.
"""
import base64
import io
import json
import sys

from PIL import Image


def starts(length: int, side: int, stride: int) -> list[int]:
    xs = list(range(0, max(1, length - side) + 1, stride))
    if xs[-1] + side < length:
        xs.append(length - side)
    return xs


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    im = Image.open(sys.argv[1]).convert("RGB")
    w, h = im.size
    if len(sys.argv) > 2 and sys.argv[2] == "--info":
        print(json.dumps({"W": w, "H": h}))
        return 0
    side = min(int(sys.argv[2]) if len(sys.argv) > 2 else 700, w, h)
    stride = max(1, int(side * 0.75))
    out = []
    for y in starts(h, side, stride):
        for x in starts(w, side, stride):
            t = im.crop((x, y, x + side, y + side))
            buf = io.BytesIO()
            t.save(buf, "JPEG", quality=90)
            out.append({"x": x, "y": y, "w": t.size[0], "h": t.size[1], "b64": base64.b64encode(buf.getvalue()).decode()})
    print(json.dumps({"W": w, "H": h, "tiles": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
