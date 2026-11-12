"""별지 그림의 긴 검은 선 (지경선 · 전단 · 전투초선 …) 찾기 — 작전지역 자르기용 (server/src/hq/figureRead.js).

usage: python -I lines.py <image>
prints one JSON object: { "W", "H", "lines": [{ "dir": "h" | "v", "pts": [[x, y], …], "len" }] } — 그림 픽셀. 검은 칸을 가로 · 세로로 길게
이어지는 것끼리 나눠 (지형 그늘 · 글자 · 부호는 짧다) 이은 덩어리 가운데 그림 폭 · 높이의 1/4 넘게 뻗은 것만, 축을 따라 15 px 마다
가운데 점을 찍은 꺾은선으로.
"""
import json
import sys

from PIL import Image

SCALE = 2
DARK = 25            # 검은 선: R · G · B 모두 이 아래 (지형 그늘은 35 넘는다)
RUN = 7              # 한 방향으로 이만큼 (줄인 px) 이어져야 그 방향의 선 칸
STEP = 8             # 꺾은선 점 간격 (줄인 px)
MIN_SPAN = 0.18      # 그림 폭 (가로선) · 높이 (세로선) 대비
GAP = 12             # 선 방향으로 이만큼 (줄인 px) 끊겨도 한 선


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    im = Image.open(sys.argv[1]).convert("RGB")
    w0, h0 = im.size
    # 원 크기에서 검은 칸을 고르고 2×2 칸 중 하나라도 검으면 줄인 칸도 검다 (줄이며 섞으면 가는 선이 옅어진다)
    px = im.load()
    w, h = w0 // SCALE, h0 // SCALE
    dark = [[False] * w for _ in range(h)]
    for y in range(h * SCALE):
        row = dark[y // SCALE]
        for x in range(w * SCALE):
            if max(px[x, y]) < DARK:
                row[x // SCALE] = True
    # 칸마다 가로 · 세로로 이어진 검은 칸 수
    hr = [[0] * w for _ in range(h)]
    vr = [[0] * w for _ in range(h)]
    for y in range(h):
        x = 0
        while x < w:
            if not dark[y][x]:
                x += 1
                continue
            e = x
            while e < w and dark[y][e]:
                e += 1
            for k in range(x, e):
                hr[y][k] = e - x
            x = e
    for x in range(w):
        y = 0
        while y < h:
            if not dark[y][x]:
                y += 1
                continue
            e = y
            while e < h and dark[e][x]:
                e += 1
            for k in range(y, e):
                vr[k][x] = e - y
            y = e
    out = []
    for d in ("h", "v"):
        m = [[(hr[y][x] >= RUN and vr[y][x] < RUN) if d == "h" else (vr[y][x] >= RUN and hr[y][x] < RUN) for x in range(w)] for y in range(h)]
        seen = [[False] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                if not m[y][x] or seen[y][x]:
                    continue
                stack, cells = [(x, y)], []
                seen[y][x] = True
                while stack:
                    cx, cy = stack.pop()
                    cells.append((cx, cy))
                    # 선 방향으로는 GAP 칸 띄어 있어도 잇는다 (부호 · 글자 · 교차가 선을 끊는다)
                    xs_ = range(cx - GAP, cx + GAP + 1) if d == "h" else range(cx - 2, cx + 3)
                    ys_ = range(cy - 2, cy + 3) if d == "h" else range(cy - GAP, cy + GAP + 1)
                    for nx in xs_:
                        for ny in ys_:
                            if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and m[ny][nx]:
                                seen[ny][nx] = True
                                stack.append((nx, ny))
                if d == "v":
                    cells = [(cy, cx) for cx, cy in cells]
                xs = [c[0] for c in cells]
                span = max(xs) - min(xs)
                if span < MIN_SPAN * (w if d == "h" else h):
                    continue
                buckets = {}
                for a, b in cells:
                    buckets.setdefault(a // STEP, []).append(b)
                pts = []
                for k in sorted(buckets):
                    bs = sorted(buckets[k])
                    a, b = k * STEP + STEP / 2, bs[len(bs) // 2]
                    pts.append([a * SCALE, b * SCALE] if d == "h" else [b * SCALE, a * SCALE])
                out.append({"dir": d, "pts": pts, "len": span * SCALE})
    print(json.dumps({"W": w0, "H": h0, "lines": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
