"""페이지 분류 + 선택 렌더링 (pypdfium2).

한 70페이지 디지털 OPORD 에서 본문 텍스트 페이지와 도면(작전투명도/별지) 페이지를
가른다. 텍스트-우선 추출은 텍스트 페이지만 LLM 에 보내고, 도면/스캔 페이지는
`has_text=False` 로 표시돼 호출자가 "이 페이지는 JSON 에 안 들어갔다" 를 알 수 있다.

`render_pages` 는 후속 단계(도면 페이지만 골라 VLM 으로 명명 엔티티 추출)를 위한
씨앗 — v1 추출 경로에서는 호출하지 않지만, 도면 경로를 붙일 때 그대로 쓰면 된다.
"""
from __future__ import annotations

import io
import logging
import math
import re
from dataclasses import dataclass

import pypdfium2 as pdfium
from pypdfium2.raw import FPDF_PAGEOBJ_IMAGE, FPDF_PAGEOBJ_PATH

from .pdfium_lock import pdfium_lock

logger = logging.getLogger(__name__)

# 본문(base order) 종결 표준 문구 — 이 뒤에 지휘관 서명 + 부록 목차가 오고, 다음 페이지부터
# 부록(가/나/다/라/마)이 시작된다. PDF 텍스트 재배열로 '…작전계획 제N호, 부록"X"' 형태의 부록
# 헤더가 페이지 안에서 흩어지므로(러닝 헤더 '작전계획 제N호'는 매 페이지 반복), 부록 헤더 대신
# 본문 종결 문구로 경계를 잡는다(한국군 작전명령 표준: 수령 후 보고).
_BASE_ORDER_END_RE = re.compile(r"수령\s*후\s*보고")

# 이 글자 수 이상이면 "텍스트 레이어가 있는 디지털 페이지" 로 본다. 미만(보통 0)은
# 스캔/도면으로 간주해 텍스트 경로에서 제외한다. (feature/opord transcriber 와 동일 기준.)
MIN_TEXT_LAYER_CHARS = 30
# 벡터 드로잉(path 객체)이 이 개수를 넘으면 도면 페이지로 본다. 본문에 머리말/표 괘선 정도가 있는
# 페이지가 오탐되지 않게 보수적으로 잡았다 — pypdfium2 의 PATH 객체 수는 PyMuPDF get_drawings()
# 수와 실측상 페이지별로 정확히 일치하므로 임계값은 그대로 둔다.
GRAPHIC_DRAWING_THRESHOLD = 24


@dataclass(frozen=True)
class PlacedImage:
    """쪽에 실제 배치된 이미지 하나 — 원본 픽셀 크기와 쪽 면적 대비 배치 상자 비율(쪽 가르기 단서)."""
    width_px: int
    height_px: int
    area_ratio: float


@dataclass
class PageClass:
    page_no: int          # 1-based, 문서 페이지 순서
    text: str             # 정리된 텍스트 레이어 내용 ("" if none)
    has_text: bool        # 텍스트 레이어 ≥ MIN_TEXT_LAYER_CHARS
    has_graphic: bool     # 임베디드 이미지 or 다수 벡터 드로잉 (도면 후보)
    n_path: int = 0                          # 벡터 path 객체 수(표 괘선·벡터 도면)
    images: tuple[PlacedImage, ...] = ()     # 실제 배치된 이미지들


def classify_pages(
    pdf_path: str, min_text_chars: int = MIN_TEXT_LAYER_CHARS
) -> list[PageClass]:
    """각 페이지를 (텍스트/도면) 관점으로 분류한다.

    한 페이지가 텍스트와 도면을 *둘 다* 가질 수 있다(본문 + 인라인 약도). 두 플래그는
    상호배타가 아니다.

    `has_graphic` 은 그 페이지에 *실제 배치된* 이미지 객체 유무로 판단한다 — PyMuPDF
    get_images() 는 (LibreOffice 변환본에서) 공유 리소스로 등록된 이미지를 모든 페이지에
    보고해 전 페이지 True 로 오판했으나, pypdfium2 페이지 객체는 실배치만 센다.
    """
    with pdfium_lock:   # pdfium 은 스레드 비안전 — 동시 파싱은 워커를 죽인다(pdfium_lock 참조)
        pdf = pdfium.PdfDocument(pdf_path)
        try:
            out: list[PageClass] = []
            for i in range(len(pdf)):
                page = pdf[i]
                textpage = page.get_textpage()
                text = textpage.get_text_bounded().strip()
                textpage.close()
                has_text = len(text) >= min_text_chars
                page_w, page_h = page.get_size()
                images: list[PlacedImage] = []
                n_path = 0
                for obj in page.get_objects(max_depth=1):
                    if obj.type == FPDF_PAGEOBJ_IMAGE:
                        w_px, h_px = obj.get_px_size()
                        x0, y0, x1, y1 = obj.get_bounds()
                        area = abs((x1 - x0) * (y1 - y0)) / (page_w * page_h) if page_w * page_h else 0.0
                        images.append(PlacedImage(w_px, h_px, area))
                    elif obj.type == FPDF_PAGEOBJ_PATH:
                        n_path += 1
                has_graphic = bool(images) or (n_path > GRAPHIC_DRAWING_THRESHOLD)
                page.close()
                out.append(PageClass(i + 1, text, has_text, has_graphic, n_path, tuple(images)))
            return out
        finally:
            pdf.close()


def strip_appendix_pages(
    classes: list[PageClass],
) -> tuple[list[PageClass], list[int]]:
    """본문 뒤 부록을 걷어낸다 — 본문 종결('수령 후 보고') 페이지 *다음*부터 끝까지 제외.

    부록은 본문 뒤에 연속으로 붙는다. 종결 문구가 있는 페이지(서명·부록 목차 포함)까지는
    본문으로 남기고(4·5단락이 같은 페이지에 있을 수 있으므로), 그 다음 페이지부터를 부록으로
    제외한다. 종결 문구가 없으면 (원본, []) 을 그대로 돌려준다(안전 폴백). 제외 페이지 번호도
    함께 반환해 호출자가 투명성(어떤 페이지가 빠졌나)을 유지하게 한다.
    """
    for i, c in enumerate(classes):
        if _BASE_ORDER_END_RE.search(c.text or ""):
            return classes[: i + 1], [c.page_no for c in classes[i + 1:]]
    return classes, []


# 단일 페이지 렌더 픽셀 상한. MediaBox(페이지 치수)는 문서 작성자가 제어하므로(PDF 스펙상
# 변당 최대 14400pt) 거대 페이지를 요청 DPI 로 그대로 렌더하면 수 GB 비트맵을 할당하다 워커가
# OOM 으로 죽는다. 상한을 넘는 페이지는 면적이 상한에 맞도록 scale 을 낮춰 렌더한다(라벨 판독엔
# 충분·크래시 방지). 40MP ≈ RGB 120MB — 일반 문서 페이지(A4 300DPI ≈ 9MP)는 영향 없다.
MAX_RENDER_PIXELS = 40_000_000


def _fit_scale(width_pt: float, height_pt: float, scale: float) -> float:
    """요청 scale 로 렌더할 때 픽셀 수가 MAX_RENDER_PIXELS 를 넘으면 상한에 맞춰 축소한 scale.

    정상 크기 페이지는 요청 scale 을 그대로 돌려준다. width_pt/height_pt 는 PDF 포인트 단위.
    """
    pixels = (width_pt * scale) * (height_pt * scale)
    if pixels <= MAX_RENDER_PIXELS or pixels <= 0:
        return scale
    return scale * math.sqrt(MAX_RENDER_PIXELS / pixels)


def render_pages(pdf_path: str, page_nos: list[int], dpi: int = 300) -> list[bytes]:
    """주어진 1-based 페이지들만 JPEG 로 렌더 (순서 보존).

    도면 페이지는 소수라서 고DPI(300)를 감당할 수 있다 — 좌표/심볼 가독성을 높이려는
    후속 VLM 경로용. 전 페이지를 렌더하는 게 아니다. 페이지 치수가 비정상적으로 커서 렌더
    픽셀이 MAX_RENDER_PIXELS 를 넘으면 그 페이지만 scale 을 낮춰(=실효 DPI 하향) OOM 을 막는다.
    """
    with pdfium_lock:   # pdfium 은 스레드 비안전 — 동시 렌더는 워커를 죽인다(pdfium_lock 참조)
        pdf = pdfium.PdfDocument(pdf_path)
        try:
            base_scale = dpi / 72
            out: list[bytes] = []
            for n in page_nos:
                page = pdf[n - 1]
                width_pt, height_pt = page.get_size()
                scale = _fit_scale(width_pt, height_pt, base_scale)
                if scale < base_scale:
                    logger.warning(
                        "opord: 페이지 p%d 치수 과대 — 렌더 DPI %d→%d 로 축소 (픽셀 상한 %dMP)",
                        n, dpi, max(1, round(dpi * scale / base_scale)),
                        MAX_RENDER_PIXELS // 1_000_000,
                    )
                bitmap = page.render(scale=scale)
                pil = bitmap.to_pil().convert("RGB")
                buf = io.BytesIO()
                pil.save(buf, format="JPEG")
                out.append(buf.getvalue())
                bitmap.close()
                page.close()
            return out
        finally:
            pdf.close()
