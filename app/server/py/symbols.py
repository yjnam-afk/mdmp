"""별지 그림의 부대 부호 찾기 (색) — 적 = 분홍 · 빨강 채움 마름모, 아군 = 하늘색 채움 사각형 (server/src/hq/figureRead.js).

usage: python -I symbols.py <image>
prints one JSON object: { "W", "H", "symbols": [{ "side": "red" | "blue", "x", "y", "w", "h" }] } — 그림 픽셀 (부호 상자의 가운데 ·
크기). 그림을 반으로 줄여 색 칸을 이어 붙인 덩어리 가운데 부호 크기 · 꽉 참인 것만 — 글자 · 선 · 넓은 땅빛은 빠진다.
"""
import json
import sys

from PIL import Image

SCALE = 2                      # 반으로 줄여 센다
MIN_SIDE, MAX_SIDE = 5, 40     # 줄인 그림에서 부호 상자 한 변 (px)
MIN_FILL = 0.35                # 상자 안 색 칸 비율 — 선 · 글자는 낮다
MAX_ASPECT = 2.6
GAP = 3                        # 부호 안 선 (X · 십자)에 갈린 조각: 상자 사이가 이만큼 (줄인 px) 이하면 한 부호


def side_of(r: int, g: int, b: int) -> str | None:
    # 적 부호 채움: 분홍 · 연한 빨강 (빨간 선 255,0,0 은 G·B 가 낮아 빠진다)
    if r > 200 and 80 < g < 190 and 80 < b < 190 and r - g > 50 and abs(g - b) < 45:
        return "red"
    # 아군 부호 채움: 하늘색
    if b > 200 and g > 170 and r < 180 and b - r > 60:
        return "blue"
    return None


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    im = Image.open(sys.argv[1]).convert("RGB")
    w0, h0 = im.size
    sm = im.resize((max(1, w0 // SCALE), max(1, h0 // SCALE)), Image.BILINEAR)
    w, h = sm.size
    px = sm.load()
    lab = [[None] * w for _ in range(h)]
    for y in range(h):
        row = lab[y]
        for x in range(w):
            row[x] = side_of(*px[x, y])
    seen = [[False] * w for _ in range(h)]
    out, parts = [], []
    for y in range(h):
        for x in range(w):
            s = lab[y][x]
            if not s or seen[y][x]:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            n, x0, x1, y0, y1 = 0, x, x, y, y
            while stack:
                cx, cy = stack.pop()
                n += 1
                x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and lab[ny][nx] == s:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            if n >= 3:
                parts.append([s, x0, y0, x1, y1, n])
    # 조각 합치기 (같은 편 · 상자가 GAP 안)
    merged = True
    while merged:
        merged = False
        for i in range(len(parts)):
            for j in range(i + 1, len(parts)):
                a, b = parts[i], parts[j]
                if a[0] == b[0] and a[1] - GAP <= b[3] and b[1] - GAP <= a[3] and a[2] - GAP <= b[4] and b[2] - GAP <= a[4]:
                    parts[i] = [a[0], min(a[1], b[1]), min(a[2], b[2]), max(a[3], b[3]), max(a[4], b[4]), a[5] + b[5]]
                    parts.pop(j)
                    merged = True
                    break
            if merged:
                break
    for s, x0, y0, x1, y1, n in parts:
        bw, bh = x1 - x0 + 1, y1 - y0 + 1
        if not (MIN_SIDE <= bw <= MAX_SIDE and MIN_SIDE <= bh <= MAX_SIDE):
            continue
        if max(bw, bh) / min(bw, bh) > MAX_ASPECT or n / (bw * bh) < MIN_FILL:
            continue
        out.append({"side": s, "x": (x0 + x1 + 1) / 2 * SCALE, "y": (y0 + y1 + 1) / 2 * SCALE, "w": bw * SCALE, "h": bh * SCALE})
    print(json.dumps({"W": w0, "H": h0, "symbols": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
