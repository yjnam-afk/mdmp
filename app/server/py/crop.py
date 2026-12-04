"""별지 그림에서 부호 하나씩 둘레를 잘라 낸 조각 (사내 AI 가 부호 안 그림 · 옆 글자 · 제대 표시를 읽는다 — server/src/hq/figureRead.js).

usage: python -I crop.py <image> <boxes JSON: [[x, y, w, h], …]>
prints one JSON object: { "icon": [...], "label": [...], "ech": [[…3], …], "pair": [bool, …] } — 상자마다. 부호 가운데 (x, y) · 크기 (w, h) 는 그림 픽셀 (py/symbols.py).
  icon  = 마름모만 꼭 맞게 (가로세로 1.24 배) — 짧은 변 300 px. 부호 안 그림 (X · 타원 · Λ …)
  label = 부호 오른쪽 · 아래의 글자 자리 (왼쪽 0.2 · 오른쪽 3.6 · 위 1.3 · 아래 1.0 배) — 짧은 변 220 px. 「107mm」 「RPG」
          한 조각에 그림 · 글자를 함께 물으면 작은 그림 (1185 px — 부호 20 px) 에서 107mm 를 105mm 로 · 대전차 (Λ) 를 보병 (X) 으로 읽었다 (2026-12-04 — 따로: 글자 4/4 · 그림 9/10)
  ech   = 마름모 위 꼭짓점 둘레만 (제대 표시 — 점 · 막대). 넓은 것 (좌우 1.1 · 위 1.0) · 좁은 것 (좌우 0.75 · 위 0.7) · 꼭짓점 위 띠만 넓게 (좌우 1.4 · 위 0.85) — 폭 420 px.
          AI 가 막대 둘 (대대) 중 글자 옆의 하나를 자주 놓쳐 세 조각에서 센 값 중 큰 것을 쓴다 (21개 시험: 한 조각 18 → 셋 20)
  pair  = 꼭짓점 좌우 대칭 막대 짝이 그림에 있나 (bar_pair)
키울 때 LANCZOS + 선명하게 (작은 그림의 글자가 뭉개진다).
"""
import base64
import io
import json
import sys

from PIL import Image, ImageFilter


def enc(c: Image.Image, short: int = 0, wide: int = 0) -> str:
    k = (short / max(1, min(c.size))) if short else (wide / max(1, c.size[0]))
    if k > 1:
        c = c.resize((max(1, int(c.size[0] * k)), max(1, int(c.size[1] * k))), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 120, 2))
    buf = io.BytesIO()
    c.save(buf, "JPEG", quality=92)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def bar_pair(px, W, H, x, y, w, h) -> dict:
    """대대 표시 (꼭짓점을 사이에 두고 좌우 같은 거리의 막대 둘) 가 그림에 있나 — AI 가 둘 중 하나 (지명 밑줄에 가린 것) 를 놓칠 때 바로잡는다.
    → { centre: 꼭짓점 바로 위 막대, pair: 좌우 대칭 짝 (간격 1/4 이상) }. 대대 = 짝만 · 연대 = 가운데 + 짝 (figureRead.js 가 AI 의 막대 수를 바로잡는다)"""
    S = max(w, h)
    top = y - h / 2
    y0, y1 = int(top - S * 0.6), int(top - S * 0.03)

    def run(cx: int) -> int:
        if not 0 <= cx < W:
            return 0
        best = cur = 0
        for yy in range(max(0, y0), max(0, min(H, y1))):
            if max(px[cx, yy]) < 60:
                cur += 1
                best = max(best, cur)
            else:
                cur = 0
        return best

    lo, hi = S * 0.12, S * 0.55
    hit = lambda d: any(lo <= run(int(x + d + k)) <= hi for k in (-1, 0, 1))
    return {"centre": hit(0), "pair": any(hit(d) and hit(-d) for d in range(max(1, int(S * 0.25)), int(S * 0.42) + 1))}


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    im = Image.open(sys.argv[1]).convert("RGB")
    W, H = im.size
    px = im.load()
    out = {"icon": [], "label": [], "lbox": [], "ech": [], "pair": []}
    boxes = json.loads(sys.argv[2])
    for x, y, w, h in boxes:
        s = max(w, h, 16)
        # 그림: 크기가 다른 세 조각 (마름모만 · 조금 넓게 · 더 넓게) — 다수결 (figureRead.js)
        out["icon"].append([enc(im.crop((max(0, int(x - s * f)), max(0, int(y - s * f)), min(W, int(x + s * f)), min(H, int(y + s * f)))), short=300) for f in (0.62, 0.85, 1.1)])
        # 글자 자리 (왼쪽 0.2 · 오른쪽 3.6 · 위 1.3 · 아래 1.0 배) — AI 가 이 조각의 글자를 모두 위치와 함께 읽고, figureRead.js 가 장비 표기만 골라 가장 가까운 부호에 붙인다
        #   (한 부호의 글자를 물으면 이웃 부호의 「CBT」 를 가져오거나 · 질문의 예시 글자 「122SP」 「30RL」 을 지어냈다 — 2026-12-04). lbox = 조각의 그림 픽셀 범위
        lb = (max(0, int(x - s * 0.2)), max(0, int(y - s * 1.3)), min(W, int(x + s * 3.6)), min(H, int(y + s * 1.0)))
        out["label"].append(enc(im.crop(lb), short=220))
        out["lbox"].append(lb)
        top = y - h / 2
        out["ech"].append([enc(im.crop((max(0, int(x - s * fx)), max(0, int(top - s * fu)), min(W, int(x + s * fx)), min(H, int(top + s * fd)))), wide=420)
                           for fx, fu, fd in ((1.1, 1.0, 0.35), (0.75, 0.7, 0.15), (1.4, 0.85, 0.0))])
        out["pair"].append(bar_pair(px, W, H, x, y, w, h))
    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
