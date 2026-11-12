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


GRID = re.compile(r"(?<![A-Za-z])[A-HJ-NP-Z]{2}\s?\d{4,10}")


def pdf_extras(pdf: Path, body_pages: list[int]) -> dict:
    """PDF → { header, annexDoc, annexes, images, geoText } (hwpx_draft 와 같은 이름 · 모양). 못 읽은 것은 뺀다."""
    from opord.body_paragraphs import _read_lines
    from opord.hwpx_body import hwpx_header, _jpeg_b64, _annex_id, _opara
    from opord.pages import classify_pages, render_pages
    from opord.page_kinds import classify_page_kinds
    from opord.annex_doc import annex_draft, FIGURE_KINDS
    import pypdfium2 as pdfium
    out: dict = {}
    doc = pdfium.PdfDocument(str(pdf))
    n_pages = len(doc)
    doc.close()
    pages = _read_lines(str(pdf), list(range(1, n_pages + 1)))
    texts = [[ln.text.strip() for ln in page if ln.text.strip()] for page in pages]
    # 표제: 본문 첫 쪽의 「1.」 앞 줄 (발령 부대 · 명령 번호 · 참조 지도)
    first = (body_pages[0] if body_pages else 1) - 1
    head_lines: list[str] = []
    for t in texts[first] if 0 <= first < len(texts) else []:
        if re.match(r"^\s*1\.\s*\S", t):
            break
        head_lines.append(t)
    head = hwpx_header(head_lines)
    if head:
        out["header"] = head
    # 좌표 글: 좌표가 든 줄 · 그 앞 줄 (본문 · 부록 · 좌표표 쪽 모두) — 작전지역 · 통제선 · 적 배치 (서버 orderGeo)
    flat = [t for page in texts for t in page]
    geo = [[flat[i - 1] if i else "", t] for i, t in enumerate(flat) if GRID.search(t)][:400]
    if geo:
        out["geoText"] = geo
    # 부록 서식 (부록 글 · 별지 목록 · 도면 자리) + 별지 그림 (지도 · 편성표 그림 쪽 → JPEG)
    #   그림 쪽의 소속 (부록 · 별지) 은 쪽 머리를 직접 읽는다 — 실물 명령서 (D:\mdmp-sample, 2026-11-12): 우리 군 서식
    #   「…, 부록“나”(정보), 별지“1”(적 작전예상도)」 (따옴표 “ ”) 은 page_kinds 가 별지 번호를 못 읽고, 미군식 「부록 B. 정보 /
    #   세부부록 1. 적 방책 / 별지 1. 작전투명도 / d. 적 상황판」 은 부록 자체를 못 읽어 그림이 한 장도 안 올라갔다
    annex_doc, _ = annex_draft(str(pdf))
    kinds = classify_page_kinds(classify_pages(str(pdf)))
    figs = []                  # [(page, 부록 글자, 별지 번호 | None, 부록 제목, 별지 제목, 그림 설명, 편성표?)]
    state = {"letter": None, "atitle": "", "n": None, "stitle": "", "cap": ""}
    titles: dict[str, str] = {}
    for k, lines in zip(kinds, texts):
        head = " ".join(lines[:4])
        m = _KR_HEAD.search(head)
        if m:  # 우리 군 서식: 쪽 머리에 부록 · 별지가 다 있다
            state.update(letter=m.group(1), atitle=m.group(2).strip(), n=int(m.group(3)) if m.group(3) else None, stitle=(m.group(4) or "").strip(), cap="")
        for t in lines:  # 미군식: 줄 머리 「부록 B. 정보」 · 「별지 1. 작전투명도」 · 「세부부록 1. 적 방책」 · 짧은 그림 설명 「d. 적 상황판」
            a = _US_ANNEX.match(t)
            if a:
                state.update(letter=a.group(1), atitle=a.group(2).strip(), n=None, stitle="", cap="")
                continue
            s = _US_SHEET.match(t)
            if s and state["letter"]:
                state.update(n=int(s.group(1)), stitle=s.group(2).strip(), cap="")
                continue
            c = _CAPTION.match(t)
            if c and state["letter"] and k.kind in FIGURE_KINDS:
                state["cap"] = c.group(1).strip()
        if state["letter"]:
            titles.setdefault(state["letter"], state["atitle"])
        if k.kind in FIGURE_KINDS and state["letter"]:
            figs.append((k.page, state["letter"], state["n"], state["atitle"], state["stitle"], state["cap"], k.kind == "편성표 그림"))
    sheets: list[tuple] = []   # [(부록 글자, 별지 id, 제목, 그림?)]
    images: dict[str, str] = {}
    if figs:
        raws = render_pages(str(pdf), [f[0] for f in figs], dpi=150)
        for (page, letter, n, atitle, stitle, cap, chart), raw in zip(figs, raws):
            aid = _annex_id(letter)
            base = f"{aid}{n if n is not None else 0}"
            sid, j = base, 1
            while sid in images:   # 별지 하나에 그림 쪽이 여럿 (적 상황판 · 임무 및 목적 …) — hwpx 와 같은 이름 <별지 id>p2 …
                j += 1
                sid = f"{base}p{j}"
            b = _jpeg_b64(raw)
            if not b:
                continue
            images[sid] = b
            title = " · ".join(x for x in [stitle or (atitle if n is None else f"별지 {n}"), cap] if x)
            sheets.append((letter, sid, title, chart))
    # 부록 서식 문서: annex_doc (부록 글 · 별지 제목) 이 있으면 거기에 그림 자리를 끼우고, 없으면 (미군식) 그림 자리로만 만든다
    content = list((annex_doc or {}).get("content") or [])
    have = {(n.get("attrs") or {}).get("sheetId") for n in content if n.get("type") == "odrawing"}
    pids = [(n.get("attrs") or {}).get("pid") for n in content]
    for letter, sid, title, chart in sheets:
        if sid in have:
            continue
        node = {"type": "odrawing", "attrs": {"sheetId": sid, "title": title, **({"kind": "picture"} if chart else {})}}
        aid = _annex_id(letter)
        if aid not in pids:   # 부록 제목 단락이 없으면 끝에 새로
            content.append(_opara(aid, 0, titles.get(letter, ""), False)); pids.append(aid)
        # 그 부록 블록의 끝 (다음 부록 제목 앞) 에 끼운다
        at = pids.index(aid) + 1
        while at < len(pids) and not re.fullmatch(r"anx-[a-z]", str(pids[at] or "")):
            at += 1
        content.insert(at, node); pids.insert(at, None)
    if content:
        out["annexDoc"] = {"type": "doc", "content": content}
        # 부록 목록 [{id, title, sheets: [{id, title}]}] (hwpx_annexes 와 같은 모양): 부록 제목 단락 (anx-x) · 그 아래 도면 자리 (odrawing)
        annexes, cur = [], None
        for node in content:
            a = node.get("attrs") or {}
            title = "".join(c.get("text", "") for c in node.get("content") or [] if c.get("type") == "text")
            if node.get("type") == "opara" and not a.get("body") and re.fullmatch(r"anx-[a-z]", str(a.get("pid") or "")):
                cur = {"id": a["pid"], "title": title, "sheets": []}
                annexes.append(cur)
            elif node.get("type") == "odrawing" and cur is not None:
                cur["sheets"].append({"id": a.get("sheetId"), "title": a.get("title") or title, "sheets": [], **({"kind": "picture"} if a.get("kind") == "picture" else {})})
        out["annexes"] = annexes
    if images:
        out["images"] = images
    return out


# 그림 쪽 머리 — 우리 군 서식 「작전계획 제1호, 부록“나”(정보), 별지“1”(적 작전예상도)」 (따옴표 있거나 없거나 · 공백은 _read_lines 가 지운다)
_Q = "\"'“”‘’"
_KR_HEAD = re.compile(rf"부록\s*[{_Q}]?\s*([가-하])\s*[{_Q}]?\s*\(([^)]{{1,30}})\)(?:\s*,\s*별지\s*[{_Q}]?\s*(\d{{1,2}})\s*[{_Q}]?\s*\(([^)]{{1,30}})\))?")
# 미군식 (FM 6-0 번역) 줄 머리 — 「부록 B. 정보」 · 「별지 1. 작전투명도」 · 「세부부록 1. 적 방책」 · 그림 설명 「d. 적 상황판」 「e. 임무 및 목적」
_US_ANNEX = re.compile(r"^부록\s*([A-Z가-하])\s*[.．]\s*(\S.{0,30})$")
_US_SHEET = re.compile(r"^(?:별지|세부\s*부록)\s*(\d{1,2})\s*[.．]\s*(\S.{0,30})$")
_CAPTION = re.compile(r"^[a-z가-하]\s*[.．]\s*(?:\(U\)\s*)?(\S.{0,16})$")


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
            # PDF 도 HWPX 처럼 표제 · 부록(별지) · 그림 · 좌표 글 (사용자 2026-11-12 「문서 업로드 시 표제와 도식이 안 올라간다 ·
            #   작전지역 지도 · 적 상황 다 올라가야」 — 전에는 PDF 계열이 본문 nodes 만 보냈다). 좌표 글 → 서버 orderGeo 가 작전지역 ·
            #   적 편제를, 별지 그림 → 사내 AI 판독 (figureJob) 이 지도 맞춤 · 부대 부호를 만든다 (HWPX 와 같은 길)
            out = {"nodes": nodes, **pdf_extras(pdf, j.get("pages") or [])}
            print(json.dumps(out, ensure_ascii=False))
            return 0
    except subprocess.TimeoutExpired:
        print(json.dumps({"error": "문서 변환 시간이 너무 오래 걸립니다"}, ensure_ascii=False)); return 2
    except Exception as e:  # noqa: BLE001 — every failure becomes a message for the instructor
        print(json.dumps({"error": str(e) or e.__class__.__name__}, ensure_ascii=False)); return 2


if __name__ == "__main__":
    sys.exit(main())
