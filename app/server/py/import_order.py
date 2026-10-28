"""작전명령 문서 → 직접 작성 골격 (과제 출제 › 문제지 › 작전명령 문서 가져오기).

usage: python -I import_order.py <file> [soffice]
  .pdf                          read as is
  .hwpx                         read directly (ZIP + XML: the text as written — no conversion)
  .hwp .doc .docx .odt .rtf     LibreOffice (headless) → PDF first (HWP needs the H2Orestart extension)
prints one JSON object: { "nodes": [...], "header": {...} } (+ .hwpx: "annexDoc", "annexes", "images" {sheetId: JPEG base64})  (manual_opord.nodes — 1 상황 … 5 지휘 및 통신, ids/slots of the planning tool)
or { "error": "…" } with exit code 2.
"""
from __future__ import annotations

import json
import re
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

OFFICE = {".hwp", ".hwpx", ".doc", ".docx", ".odt", ".rtf"}
HWP = {".hwp", ".hwpx"}
HWP_HELP = "HWP는 이 서버에 한글 변환 확장(H2Orestart)이 없어 읽을 수 없습니다 · 한글에서 HWPX로 저장해 올려 주세요"
CONVERT_TIMEOUT_SEC = 180


def soffice_path(hint: str | None) -> str | None:
    for p in [hint, os.environ.get("MDMP_SOFFICE"), shutil.which("soffice"),
              r"C:\Program Files\LibreOffice\program\soffice.exe", "/usr/bin/soffice", "/usr/lib/libreoffice/program/soffice"]:
        if p and Path(p).exists():
            return p
    return None


def to_pdf(src: Path, work: Path, soffice: str) -> Path:
    # a private profile per run: a second LibreOffice (or one left open) would otherwise block the conversion
    profile = (work / "lo_profile").as_uri()
    r = subprocess.run([soffice, f"-env:UserInstallation={profile}", "--headless", "--norestore",
                        "--convert-to", "pdf", "--outdir", str(work), str(src)],
                       capture_output=True, timeout=CONVERT_TIMEOUT_SEC)
    out = work / (src.stem + ".pdf")
    if not out.exists():
        msg = (r.stderr or r.stdout or b"").decode("utf-8", "replace").strip()
        if src.suffix.lower() in HWP:
            raise RuntimeError(HWP_HELP)
        raise RuntimeError("문서를 PDF로 바꾸지 못했습니다" + (f" · {msg[:200]}" if msg else ""))
    # without the HWP filter LibreOffice opens an .hwp as plain text: the PDF is the raw file bytes (OLE 'Root Entry' …)
    if src.suffix.lower() in HWP and not readable(out):
        raise RuntimeError(HWP_HELP)
    return out


def readable(pdf: Path) -> bool:
    import pypdfium2 as pdfium
    doc = pdfium.PdfDocument(str(pdf))
    try:
        text = "".join(doc[i].get_textpage().get_text_range() for i in range(min(len(doc), 2)))
    finally:
        doc.close()
    return "R#o#o#t" not in text and "Root Entry" not in text and text.count("˙") < 50


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        print(json.dumps({"error": "파일이 없습니다"}, ensure_ascii=False)); return 2
    src = Path(sys.argv[1])
    ext = src.suffix.lower()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            if ext == ".hwpx":
                from opord.hwpx_body import hwpx_draft
                d = hwpx_draft(str(src))
                if not d["paragraphs"]:
                    raise RuntimeError("문서에서 작전명령 본문(1. 상황 … 5. 지휘 및 통신)을 찾지 못했습니다 · 부록만 있는 문서인지 확인하세요")
                # 좌표 읽기용 (표 포함): 좌표가 든 단락 · 그 앞 단락 — 「위치 A1 B1 … 좌표 DG… DG…」 같은 표는 본문(nodes)에 없다
                from opord.hwpx_body import hwpx_paragraphs
                paras = [p.strip() for p in hwpx_paragraphs(str(src), True) if p.strip()]
                grid = re.compile(r"(?<![A-Za-z])[A-HJ-NP-Z]{2}\s?\d{4,10}")
                geo = [[paras[i - 1] if i else "", p] for i, p in enumerate(paras) if grid.search(p)][:400]
                print(json.dumps({**{k: d[k] for k in ("nodes", "header", "annexDoc", "annexes", "images")}, "geoText": geo}, ensure_ascii=False))
                return 0
            if ext == ".pdf":
                pdf = src
            elif ext in OFFICE:
                soffice = soffice_path(sys.argv[2] if len(sys.argv) > 2 else None)
                if not soffice:
                    raise RuntimeError("LibreOffice가 설치되어 있지 않아 문서를 읽을 수 없습니다")
                # LibreOffice picks the filter by extension: copy under an ASCII name with the same one
                copy = work / ("in" + ext)
                shutil.copyfile(src, copy)
                pdf = to_pdf(copy, work, soffice)
            else:
                raise RuntimeError("PDF · HWP · HWPX · DOC · DOCX 문서만 가져올 수 있습니다")
            from opord.body_paragraphs import manual_draft
            d = manual_draft(str(pdf))
            j = d.model_dump() if hasattr(d, "model_dump") else d
            nodes = j.get("nodes") or []
            if not nodes or not j.get("paragraphs"):
                raise RuntimeError("문서에서 작전명령 본문(1. 상황 … 5. 지휘 및 통신)을 찾지 못했습니다 · 부록만 있는 문서인지 확인하세요")
            print(json.dumps({"nodes": nodes}, ensure_ascii=False))
            return 0
    except subprocess.TimeoutExpired:
        print(json.dumps({"error": "문서 변환 시간이 너무 오래 걸립니다"}, ensure_ascii=False)); return 2
    except Exception as e:  # noqa: BLE001 — every failure becomes a message for the instructor
        print(json.dumps({"error": str(e) or e.__class__.__name__}, ensure_ascii=False)); return 2


if __name__ == "__main__":
    sys.exit(main())
