"""그림이 같은 바탕 지도인가 — 별지 그림과 (이미 지도에 맞춘) 다른 그림들의 닮음 (server/src/hq/figureRead.js).

usage: python -I likeness.py <image> <candidate> [<candidate> …]
prints one JSON object: { "scores": [0~1, …] } — 가로세로 비가 많이 다르면 0. 둘 다 회색조 96×N 으로 줄이고 흐리게 한 뒤
정규화 상관 (그 위에 그린 선 · 부호가 달라도 같은 위성 사진 · 지도 바탕이면 높다).
"""
import json
import sys

from PIL import Image, ImageFilter

W = 96


def vec(path: str, h: int):
    im = Image.open(path).convert("L").resize((W, h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(1.2))
    v = list(im.tobytes())
    m = sum(v) / len(v)
    d = [x - m for x in v]
    n = sum(x * x for x in d) ** 0.5 or 1.0
    return [x / n for x in d]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    a = Image.open(sys.argv[1])
    ra = a.size[0] / a.size[1]
    h = max(8, round(W / ra))
    va = vec(sys.argv[1], h)
    scores = []
    for c in sys.argv[2:]:
        try:
            rc = Image.open(c).size
            if abs(rc[0] / rc[1] - ra) / ra > 0.04:
                scores.append(0.0)
                continue
            vc = vec(c, h)
            scores.append(round(sum(x * y for x, y in zip(va, vc)), 4))
        except Exception:  # noqa: BLE001 — a file that does not read scores 0
            scores.append(0.0)
    print(json.dumps({"scores": scores}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
