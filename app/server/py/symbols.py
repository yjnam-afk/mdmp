"""별지 그림의 부대 부호 찾기 (색) — 적 = 분홍 · 빨강 채움 마름모, 아군 = 하늘색 채움 사각형 (server/src/hq/figureRead.js).

usage: python -I symbols.py <image>
prints one JSON object: { "W", "H", "symbols": [{ "side": "red" | "blue", "x", "y", "w", "h" }] } — 그림 픽셀 (부호 상자의 가운데 ·
크기). 그림을 반으로 줄여 색 칸을 이어 붙인 덩어리 가운데 부호 크기 · 꽉 참인 것만 — 글자 · 선 · 넓은 땅빛은 빠진다.
"""
import json
import sys

from PIL import Image

SCALE = 2                      # 반으로 줄여 센다 — 작은 그림 (폭 SMALL_W 아래 · 부호 20 px 안팎) 은 줄이지 않는다 (맞닿은 부호 둘이 한 덩어리가 되고 눈 모양 부호를 놓쳤다 — 2026-12-04)
SMALL_W = 1600
MIN_SIDE, MAX_SIDE = 5, 40     # 줄인 그림에서 부호 상자 한 변 (px)
MIN_FILL = 0.30                 # 상자 안 색 칸 비율 — 선 · 글자는 낮다 (눈 모양 부호는 가운데 검은 타원 때문에 0.33 — 진조리 152SP · 2026-12-04)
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
    scale = 1 if w0 < SMALL_W else SCALE
    sm = im.resize((max(1, w0 // scale), max(1, h0 // scale)), Image.BILINEAR)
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
                    u = [a[0], min(a[1], b[1]), min(a[2], b[2]), max(a[3], b[3]), max(a[4], b[4]), a[5] + b[5]]
                    # 합친 상자도 부호다워야 합친다 — 부호 옆 지명의 빨간 밑줄 (번진 분홍 칸) 이 붙어 상자가 커지고 듬성해져 부호를 통째로 놓쳤다 (진조리 152SP · 2026-12-04)
                    uw, uh = u[3] - u[1] + 1, u[4] - u[2] + 1
                    if max(uw, uh) <= MAX_SIDE and u[5] / (uw * uh) < MIN_FILL and max(a[5], b[5]) >= 20 and min(a[5], b[5]) < max(a[5], b[5]) / 3:
                        continue
                    parts[i] = u
                    parts.pop(j)
                    merged = True
                    break
            if merged:
                break
    rest = []
    for s, x0, y0, x1, y1, n in parts:
        bw, bh = x1 - x0 + 1, y1 - y0 + 1
        if not (MIN_SIDE <= bw <= MAX_SIDE * 2 and MIN_SIDE <= bh <= MAX_SIDE * 2):
            continue
        if bw > MAX_SIDE or bh > MAX_SIDE or max(bw, bh) / min(bw, bh) > MAX_ASPECT or n / (bw * bh) < MIN_FILL:
            rest.append((s, x0, y0, x1, y1))
            continue
        out.append({"side": s, "x": (x0 + x1 + 1) / 2 * scale, "y": (y0 + y1 + 1) / 2 * scale, "w": bw * scale, "h": bh * scale})
    # 맞닿은 부호 둘 (분홍 칸이 이어져 한 덩어리 — 상자가 크고 듬성하다): 다른 부호보다 1.3~2.6 배 큰 덩어리는 가장자리를 깎아 (침식) 붙은 데를 끊고
    #   부호 크기 조각으로 나눈다 (2026-12-04 — 적 상황판 왼쪽 끝의 보병 · 통신 부호 둘이 한 덩어리로 빠졌다)
    sizes = sorted(max(o["w"], o["h"]) / scale for o in out)
    med = sizes[len(sizes) // 2] if sizes else 0
    for s, x0, y0, x1, y1 in rest:
        bw, bh = x1 - x0 + 1, y1 - y0 + 1
        if not med or not (1.3 * med <= max(bw, bh) <= 2.6 * med):
            continue
        cells = {(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1) if lab[y][x] == s}
        for it in (1, 2, 3):
            cells = {(x, y) for (x, y) in cells if all((x + dx, y + dy) in cells for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))}
            seen2, comps = set(), []
            for c in cells:
                if c in seen2:
                    continue
                st, pts = [c], []
                seen2.add(c)
                while st:
                    p = st.pop()
                    pts.append(p)
                    for q in ((p[0] + 1, p[1]), (p[0] - 1, p[1]), (p[0], p[1] + 1), (p[0], p[1] - 1)):
                        if q in cells and q not in seen2:
                            seen2.add(q)
                            st.append(q)
                if len(pts) >= 3:
                    comps.append(pts)
            # 부호 안 X 선에 갈린 조각은 다시 묶는다 (원래 조각 합치기와 같게 — 깎은 만큼 간격을 넓혀)
            g = GAP + it
            #   상자가 아니라 칸 사이 거리로 (대각선으로 맞닿은 두 마름모는 상자가 겹친다)
            near = lambda A, B: any(abs(p[0] - q[0]) <= g and abs(p[1] - q[1]) <= g for p in A for q in B)
            joined = True
            while joined:
                joined = False
                for i in range(len(comps)):
                    for j in range(i + 1, len(comps)):
                        if near(comps[i], comps[j]):
                            comps[i] = comps[i] + comps[j]
                            comps.pop(j)
                            joined = True
                            break
                    if joined:
                        break
            big = [c for c in comps if (max(p[0] for p in c) - min(p[0] for p in c) + 1 + 2 * it) >= 0.6 * med]
            # 끊긴 조각 가운데 부호 크기이고 이미 찾은 부호와 겹치지 않는 것 (붙어 있던 이웃 부호의 일부는 그 부호로 이미 찾았다)
            new = []
            for c in big:
                cx0, cx1 = min(p[0] for p in c) - it, max(p[0] for p in c) + it
                cy0, cy1 = min(p[1] for p in c) - it, max(p[1] for p in c) + it
                bw2, bh2 = cx1 - cx0 + 1, cy1 - cy0 + 1
                cx, cy = (cx0 + cx1 + 1) / 2 * scale, (cy0 + cy1 + 1) / 2 * scale
                if not (0.6 * med <= max(bw2, bh2) <= 1.4 * med) or max(bw2, bh2) / min(bw2, bh2) > MAX_ASPECT:
                    continue
                if any(o["side"] == s and abs(o["x"] - cx) < 0.6 * med * scale and abs(o["y"] - cy) < 0.6 * med * scale for o in out):
                    continue
                new.append({"side": s, "x": cx, "y": cy, "w": bw2 * scale, "h": bh2 * scale})
            if new:
                out.extend(new)
                break
    print(json.dumps({"W": w0, "H": h0, "symbols": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
