"""HWPX(한글 XML) 본문 단락 직접 읽기 — LibreOffice(HWPX→PDF) 변환을 거치지 않는다.

PDF 경로는 글자 상자로 줄을 다시 짜며 띄어쓰기를 추정하는데(body_paragraphs 머리말 2), 변환 PDF 에 따라 띄어쓰기가
사라지거나 글이 잘린다. HWPX 는 ZIP+XML 이라 본문 글이 그대로 들어 있다: Contents/section*.xml 의 최상위 <p> 하나가
문단 하나다. 문단을 줄(Line)로 만들어 같은 번호 위계 파서(parse_paragraphs → to_manual_nodes)에 넣는다.

  · 표 안의 글(문서 머리 표 · 부록 목록 · 장애물표 · 좌표표)은 본문에서 뺀다.
  · <t> 안의 탭 · 전각 공백 · 줄바꿈 같은 자식 요소는 공백으로 바꾸고 그 뒤 글(tail)까지 잇는다
    ('여단은 12.<fwSpace/>2(수)…' 가 '여단은 12.' 에서 끊기지 않게).
  · 문단 하나가 줄 하나 — 번호 없는 문단은 열린 단락에 줄바꿈으로 잇는다(원문의 문단 나눔을 지킨다).
  · 표제: 발령 부대 · 명령 번호('제1보병여단 작전계획 제1호'), 참조 지도('참조 : MGRS 1:100,000 축척 지도 …').
  · 부록: 본문 끝('수령 후 보고') 뒤, 머리줄 '(비밀 등급)…작전계획 제1호, 부록"라"(화력)[, 별지"1"(화력운용투명도)]' 마다 한
    묶음 — 묶음의 글은 번호 단락으로, 그 묶음의 그림(<pic> → BinData)은 그 부록 · 별지의 그림으로. 서명 줄(작성관 · 주무관)과
    별지 목록 줄('별지"2"(통합화력운용도표):생략')은 글에서 빼고 별지 이름으로만 쓴다. 결과는 작전계획 도구의 부록 서식
    문서(annexDocRich: 부록 머리 단락 · 본문 단락 · 별지 머리 단락 · 도면 칸)와 같은 모양이다.
"""
from __future__ import annotations

import re
import zipfile
from xml.etree import ElementTree as ET

from . import body_paragraphs as bp
from .body_paragraphs import Line, parse_paragraphs, to_manual_nodes, _count
from .page_kinds import _SIGN_LINE_RE
from .pages import _BASE_ORDER_END_RE

_SECTION_RE = re.compile(r"Contents/section(\d+)\.xml$", re.IGNORECASE)
_SPACE_TAGS = {"tab", "fwSpace", "nbSpace", "hyphen", "lineBreak"}
_ORDER_NAME_RE = re.compile(r"^(제\s*\d+\s*\S{0,12}?(?:여단|사단|연대|대대|군단))\s*(작전(?:계획|명령)(?:\s*\(명령\))?\s*\([^)]{1,60}\))\s*$")
_ORDER_NO_RE = re.compile(r"(제\s*\d+\s*\S*?(?:여단|사단|연대|대대|군단)|\d+\S*?(?:여단|사단|연대|대대|군단))\s*(작전(?:계획|명령)\s*(?:\(명령\)\s*)?제\s*\d+(?:\s*-\s*\d+)?\s*호)")
_MAP_REF_RE = re.compile(r"(?:참조\s*[:：]|인용문헌[^M]*?(?=MGRS)|\(a\)\s*(?=MGRS))\s*(.+?)(?:;|$)")
# 참조 지도 범위: 참조 줄의 MGRS 모서리 좌표들 ('52S DG 32404 68498; 52S DG 63060 68439; …')
_MAP_CORNER_RE = re.compile(r"(?:52\s?S\s?)?[A-HJ-NP-Z]{2}\s?\d{3,5}\s?\d{3,5}")


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _t_text(t: ET.Element) -> str:
    out = [t.text or ""]
    for ch in t:
        out.append(" " if _local(ch.tag) in _SPACE_TAGS else "")
        out.append(ch.tail or "")
    return "".join(out)


def _para_text(p: ET.Element, tables: bool = False) -> str:
    """문단의 글 — 표(<tbl>) 안은 건너뛴다(tables=True: 표 안 글도 — 문서 머리 표의 표제)."""
    out: list[str] = []

    def walk(el: ET.Element) -> None:
        for ch in el:
            tag = _local(ch.tag)
            if tag == "tbl" and not tables:
                continue
            if tag == "t":
                out.append(_t_text(ch))
            else:
                walk(ch)
    walk(p)
    return "".join(out).replace(" ", " ").rstrip()


def _top_paragraphs(z: zipfile.ZipFile) -> list[ET.Element]:
    names = sorted((n for n in z.namelist() if _SECTION_RE.search(n)), key=lambda n: int(_SECTION_RE.search(n).group(1)))
    # 암호가 걸린 문서 (한글 「문서 암호」): 본문 XML 이 AES 로 잠겨 있고 manifest 에 encryption-data 가 든다 — 읽을 수 없다
    if "META-INF/manifest.xml" in z.namelist() and b"encryption-data" in z.read("META-INF/manifest.xml"):
        raise RuntimeError("암호가 걸린 한글 문서(HWPX)입니다 · 한글에서 문서 암호를 풀고 다시 저장한 파일을 올리세요")
    out: list[ET.Element] = []
    for n in names:
        try:
            out += [p for p in ET.fromstring(z.read(n)) if _local(p.tag) == "p"]
        except ET.ParseError as e:
            raise RuntimeError(f"HWPX 본문({n})을 XML 로 읽지 못했습니다 · 한글에서 다시 저장한 파일을 올리세요 ({e})") from e
    return out


def _pics(p: ET.Element) -> list[str]:
    """문단 안 그림의 BinData id(binaryItemIDRef)."""
    return [v for el in p.iter() if _local(el.tag) == "img" or _local(el.tag) == "pic" for k, v in el.attrib.items() if k.endswith("binaryItemIDRef")]


def hwpx_paragraphs(path: str, tables: bool = False) -> list[str]:
    return [_para_text(p, tables) for p in _top_paragraphs(zipfile.ZipFile(path))]


# 표제의 나머지 칸 (사용자 2026-12-03 「표제가 작전명령서 업로드할 때 왜 안 채워지는지」 — 발령 부대 · 명령 번호 · 참조 지도만 뽑았다):
#   비밀 등급 · 구두 명령 변경 · 발령 위치 · 발령 일시 · 작전명 · 관련근거. 머리 (첫 '1.' 앞) 의 짧은 줄에서 꼴이 분명한 것만 —
#   못 찾으면 비워 둔다 (교관이 표제 칸에서 채운다). 표 안에 여러 칸이 한 줄로 붙어 올 수 있어 줄 전체가 아니라 맞는 부분만 뽑는다.
_CLASS_RE = re.compile(r"((?:군사|훈련|연습)?\s*(?:[ⅠⅡⅢ]|[1-3I]{1,3})\s*급\s*비밀|대\s*외\s*비|평\s*문)")
_ORAL_RE = re.compile(r"(구두\s*명령[^.;\n]{0,24}?(?:없음|있음|변경[^.;\n]{0,10}))")
_DTG_RE = re.compile(r"((?:20)?\d{2}\s*[.년]\s*\d{1,2}\s*[.월]\s*\d{1,2}\s*[.일]?\s*(?:\([월화수목금토일]\))?\s*(?:\d{1,2}\s*[:시]\s*\d{0,2}\s*분?)?|\d{6}\s*[A-Z]?\s*(?:[A-Z]{3}|\d{1,2}\s*월)\s*(?:20)?\d{2})")
_OPNAME_RE = re.compile(r"작전\s*명\s*[:：]?\s*[「『\"']?([^」』\"'\n;]{1,30})")
_LOC_RE = re.compile(r"((?:대한민국|한국)\s*[,，]?\s*[가-힣 ,，]{2,30}(?:\(\s*(?:52\s?S\s?)?[A-HJ-NP-Z]{2}\s?\d{3,5}\s?\d{0,5}\s*□?\s*\))?)")
_REFS_RE = re.compile(r"(?:관련\s*근거|참고\s*문헌|근거\s*문서)\s*[:：]?\s*(.+)")
# 참조 지도의 좌표 묶음 (「MGRS 1:100,000 축척 지도 52S DG 32404 68498; …」) — 발령 위치 · 일시를 찾기 전에 걷어 낸다
_MAPREF_CHUNK_RE = re.compile(r"(?:참조\s*[:：]\s*)?(?:MGRS\s*)?(?:1\s*:\s*[\d,]+\s*축척\s*지도)?\s*(?:(?:52\s?S\s?)?[A-HJ-NP-Z]{2}\s?\d{5}\s?\d{5}\s*;?\s*)+")
# 「작전명:」 표기 없이 발령 일시 바로 뒤에 붙은 작전명 (「… 10:00격멸1호」)
_OPNAME_TAIL_RE = re.compile(r"\d{1,2}\s*[:시]\s*\d{2}\s*분?\s*([가-힣A-Za-z]{2,12}\s?\d{0,3}\s?호?)\s*$")


def _header_extras(head: dict[str, str], lines: list[str]) -> None:
    for text in lines:
        t = re.sub(r"\s+", " ", text).strip()
        if not t or len(t) > 600:
            continue
        # 표 칸이 한 줄로 붙어 오는 문서 (실제 올린 문서 2026-12-03: 「작전계획 제1호원본제1보병여단참조 : MGRS … 52746한국, 강원,
        #   평창군(DG5065□)2026. 12. 1.(화) 10:00격멸1호」) — 참조 지도의 좌표 묶음을 걷어 낸 글에서 발령 위치 · 일시 · 작전명을 찾는다
        t2 = _MAPREF_CHUNK_RE.sub(" ", t)
        for key, rx, cut in (("classification", _CLASS_RE, 20), ("oral_change", _ORAL_RE, 40), ("dtg", _DTG_RE, 40),
                             ("operation_name", _OPNAME_RE, 30), ("location", _LOC_RE, 60), ("references", _REFS_RE, 120)):
            if key in head:
                continue
            m = rx.search(t2 if key in ("location", "dtg") else t)
            if not m:
                continue
            v = m.group(1).strip(" ,;·")
            if v.count("(") != v.count(")"):
                v = v.strip("()")
            if len(v) >= 2:
                head[key] = v[:cut]
        if "operation_name" not in head:
            mo = _OPNAME_TAIL_RE.search(t2)
            if mo and not re.search(r"작전\s*(?:계획|명령)", mo.group(1)):
                head["operation_name"] = mo.group(1).strip()[:30]


def hwpx_header(paras: list[str]) -> dict[str, str]:
    """문서 머리(첫 '1.' 앞)의 발령 부대 · 명령 번호 · 참조 지도 (+ 비밀 등급 · 구두 명령 변경 · 발령 위치 · 일시 · 작전명 · 관련근거)."""
    head: dict[str, str] = {}
    seen: list[str] = []
    at = 0
    for text in paras:
        if re.match(r"^\s*1\.\s*\S", text):
            break
        m = _ORDER_NO_RE.search(text)
        if m and "order_number" not in head:
            head["issuing_unit"] = re.sub(r"\s+", "", m.group(1))
            head["order_number"] = re.sub(r"\s+", " ", m.group(2)).strip()
        # 미군식: 번호 대신 작전 이름 — 「제1대대 작전명령(강철 날개, Iron Wing)」 (번호 있는 것이 먼저)
        n = None if m or "order_number" in head or "named" in head else _ORDER_NAME_RE.match(text.strip())
        if n:
            head["named"] = "1"
            head["issuing_unit"] = re.sub(r"\s+", "", n.group(1))
            head["order_number"] = re.sub(r"\s+", " ", n.group(2)).strip()[:80]
        r = _MAP_REF_RE.search(text)
        if r and "map_ref" not in head:
            head["map_ref"] = re.sub(r"\s+", " ", r.group(1)).strip()[:120]
            at = len(seen)
        seen.append(text)
    _header_extras(head, seen)
    # 참조 지도 모서리: 참조 줄과 그다음 두 줄 (모서리가 줄을 넘는다)
    if "map_ref" in head:
        tail = " ".join(seen[at:at + 3])
        corners = [c for c in _MAP_CORNER_RE.findall(tail[tail.find("MGRS") if "MGRS" in tail else 0:]) if re.search(r"\d{4}", c)]
        if len(corners) >= 3:
            head["map_corners"] = "; ".join(re.sub(r"\s+", " ", c).strip() for c in corners[:8])
    head.pop("named", None)
    return head


# 미군식 (FM 6-0 번역) 번호 → 우리 군 번호: 1. → a. → (1) → (a) → (i) 를 1. → 가. → 1) → 가) → (1) 로, 「(U)」 표시는 뺀다
_US_ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10}


def _kr_numbering(s: str) -> str:
    s = re.sub(r"^((?:\d+|[a-z]|\(\w+\))\.?\s*)\(U\)\s*", lambda m: m.group(1), s)
    s = re.sub(r"^\(U\)\s*", "", s)
    m = re.match(r"^([a-z])\.\s+", s)
    if m and m.group(1) not in "iv":
        return f"{_GA[ord(m.group(1)) - ord('a')]}. " + s[m.end():]
    m = re.match(r"^\((\d+)\)\s+", s)
    if m:
        return f"{m.group(1)}) " + s[m.end():]
    m = re.match(r"^\(([ivx]+)\)\s+", s)
    if m and m.group(1) in _US_ROMAN:
        return f"({_US_ROMAN[m.group(1)]}) " + s[m.end():]
    m = re.match(r"^\(([a-z])\)\s+", s)
    if m:
        return f"{_GA[ord(m.group(1)) - ord('a')]}) " + s[m.end():]
    return re.sub(r"^(\d+\.\s*\S+?)\.$", lambda m: m.group(1), s)


def hwpx_draft(path: str) -> dict:
    """HWPX → { nodes, paragraphs, header } (manual_draft 와 같은 nodes 모양)."""
    paras = hwpx_paragraphs(path)
    head = hwpx_header(hwpx_paragraphs(path, tables=True))
    lines: list[Line] = []
    started = False
    for text in paras:
        s = text.strip()
        if not s:
            continue
        if not started:
            started = bool(re.match(r"^1\.\s*\S", s)) and not re.match(r"^1\.\s*\(U\)\s*인용", s)
            if not started:
                continue
        if _BASE_ORDER_END_RE.search(s) or _SIGN_LINE_RE.match(s) or _ACK_RE.match(s):
            break
        # 미군식 5단계는 다시 「1.」 — 들여 쓴 「N.」은 항이 아니라 (N)
        if re.match(r"^\s{4,}\d+\.\s", text):
            s = re.sub(r"^(\d+)\.\s", lambda m: f"({m.group(1)}) ", s)
        s = _kr_numbering(s)
        # 항 제목과 본문이 한 줄 (「2. 임무. 제1보병여단은 …」): 제목 줄 · 본문 줄로
        m = re.match(r"^(\d+\.\s*(?:상황|임무|실시|지속\s*지원|지휘\s*및\s*통신))[.:]?\s+(\S.*)$", s)
        if m and not re.match(r"^\s", text):
            lines.append(Line(text=m.group(1), right=0.0, size=0.0, page=1))
            s = m.group(2)
        lines.append(Line(text=s, right=0.0, size=0.0, page=1))
    # a paragraph is a line here: the ones without a number join the open 단락 with a line break, never a space
    join = bp._joiner
    bp._joiner = lambda prev, cur: "\n"
    try:
        roots = parse_paragraphs(lines)
    finally:
        bp._joiner = join
    annex_doc, annexes, images = hwpx_annexes(path)
    return {"nodes": [n.model_dump() for n in to_manual_nodes(roots)], "paragraphs": _count(roots), "header": head,
            "annexDoc": annex_doc, "annexes": annexes, "images": images}


# ── 부록 ─────────────────────────────────────────────────────────────────────
_GA = "가나다라마바사아자차카타파하"
_Q = "\"“”'‘’"
_ANNEX_HEAD_RE = re.compile(rf"작전(?:계획|명령)[^,]*,\s*부록\s*[{_Q}]([{_GA}])[{_Q}]\s*\(([^)]*)\)(?:\s*,\s*별지\s*[{_Q}](\d+)[{_Q}]\s*\(([^)]*)\))?")
_SHEET_LINE_RE = re.compile(rf"^별지\s*[{_Q}](\d+)[{_Q}]\s*\(([^)]*)\)\s*(?::\s*(생략))?")
# 미군식 서식 (FM 6-0 번역본): 줄 머리가 「부록 A. 전투 편성」 · 「별지 1. 작전투명도」 / 「세부부록 1. 적 방책」 (부록 글자는 A~Z 또는 가~하)
_ANNEX_LINE_RE = re.compile(r"^부록\s*([A-Z가-하])\s*[.．]\s*(\S.{0,40})$")
_SUB_LINE_RE = re.compile(r"^(?:별지|세부\s*부록)\s*(\d+)\s*[.．]\s*(\S.{0,40})$")
_ACK_RE = re.compile(r"^확인\s*(?:\(\s*Acknowledge\s*\))?\s*[:：]")
_STAFF_RE = re.compile(r"^(작성관|주무관)\s")
IMAGE_MAX_PX = 2400


def _annex_id(letter: str) -> str:
    return f"anx-{chr(ord('a') + (_GA.index(letter) if letter in _GA else ord(letter) - ord('A')))}"


def _inline(text: str):
    out = []
    for i, part in enumerate(text.split("\n")):
        if i:
            out.append({"type": "hardBreak"})
        if part:
            out.append({"type": "text", "text": part})
    return out or None


def _opara(pid: str, indent: int, text: str, body: bool) -> dict:
    node = {"type": "opara", "attrs": {"pid": pid, "indent": indent, "slot": None, "body": body}}
    c = _inline(text)
    if c:
        node["content"] = c
    return node


def _para_blocks(paras, base: str, depth: int) -> list[dict]:
    out = []
    for i, p in enumerate(paras):
        pid = f"{base}-{i + 1}"
        out.append(_opara(pid, depth, p.text.strip(), True))
        out += _para_blocks(p.children, pid, depth + 1)
    return out


def _unit_blocks(texts: list[str], base: str) -> list[dict]:
    """부록(별지) 글 → 번호 단락 블록 · 번호가 없으면 글 전체를 단락 하나로."""
    lines = [Line(text=t, right=0.0, size=0.0, page=1) for t in texts]
    join = bp._joiner
    bp._joiner = lambda prev, cur: "\n"
    try:
        paras = parse_paragraphs(lines)
    finally:
        bp._joiner = join
    if paras:
        return _para_blocks(paras, f"hwpx-{base}", 0)
    text = "\n".join(texts).strip()
    return [_opara(f"hwpx-{base}-1", 0, text, True)] if text else []


def _is_chart(raw: bytes) -> bool:
    """표 · 조직도 그림 (전투편성표 · 적 전투 편성 차트) — 바탕이 거의 흰색이다. 지도 (위성 사진 · 지형도)는 흰 칸이 적다."""
    from io import BytesIO
    try:
        from PIL import Image
        im = Image.open(BytesIO(raw)).convert("L")
        im.thumbnail((200, 200))
        px = im.tobytes()
        return sum(1 for v in px if v > 235) / max(1, len(px)) > 0.55
    except Exception:  # noqa: BLE001
        return False


def _jpeg_b64(raw: bytes) -> str | None:
    """그림 → JPEG(긴 변 IMAGE_MAX_PX 이하) base64. 읽지 못하면 None."""
    import base64
    from io import BytesIO
    try:
        from PIL import Image
        im = Image.open(BytesIO(raw))
        im = im.convert("RGB")
        im.thumbnail((IMAGE_MAX_PX, IMAGE_MAX_PX))
        buf = BytesIO()
        im.save(buf, "JPEG", quality=82, optimize=True)
        return base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:  # noqa: BLE001 — a picture that does not read is skipped
        return None


def hwpx_annexes(path: str):
    """HWPX → (부록 서식 문서 | None, 부록 목록 [{id, title, sheets}], 그림 {별지 id: JPEG base64})."""
    z = zipfile.ZipFile(path)
    tops = _top_paragraphs(z)
    start = next((i for i, p in enumerate(tops) if _BASE_ORDER_END_RE.search(_para_text(p)) or _ACK_RE.match(_para_text(p).strip())), None)
    if start is None:
        return None, [], {}
    order: list[str] = []
    annex: dict[str, dict] = {}       # letter → {title, sheets: {n: {title, omitted}}}
    texts: dict[tuple, list[str]] = {}
    pics: dict[tuple, list[str]] = {}
    caps: dict[str, str] = {}         # picture ref → the short line right before it (「d. 적 상황판」) — its 도면 title
    last = ""
    unit = None
    for p in tops[start + 1:]:
        t = _para_text(p).strip()
        tt = _para_text(p, True)
        m = _ANNEX_HEAD_RE.search(tt) if (t.startswith("(") or "부록" in tt) else None
        if m and not t.startswith("부록"):
            letter, a_title, n, s_title = m.group(1), m.group(2).strip(), m.group(3), (m.group(4) or "").strip()
            if letter not in annex:
                annex[letter] = {"title": a_title, "sheets": {}}
                order.append(letter)
            unit = (letter, int(n) if n else None)
            if n:
                annex[letter]["sheets"].setdefault(int(n), {"title": s_title, "omitted": False})
            pics.setdefault(unit, []).extend(_pics(p))
            continue
        al = _ANNEX_LINE_RE.match(t)
        if al:
            letter = al.group(1)
            if letter not in annex:
                annex[letter] = {"title": al.group(2).strip(), "sheets": {}}
                order.append(letter)
            unit = (letter, None)
            pics.setdefault(unit, []).extend(_pics(p))
            continue
        sub = _SUB_LINE_RE.match(t) if unit else None
        if sub:
            n = int(sub.group(1))
            # 세부부록 · 별지 번호가 겹치면 뒤엣것을 이어 번호
            while n in annex[unit[0]]["sheets"] and annex[unit[0]]["sheets"][n]["title"] != sub.group(2).strip():
                n += 1
            annex[unit[0]]["sheets"].setdefault(n, {"title": sub.group(2).strip(), "omitted": False})
            unit = (unit[0], n)
            pics.setdefault(unit, []).extend(_pics(p))
            continue
        if unit is None:
            continue
        for ref in _pics(p):
            pics.setdefault(unit, []).append(ref)
            if last:
                caps[ref] = last
        if t:
            last = re.sub(r"^[a-z가-하]\.\s*(?:\(U\)\s*)?", "", t).strip() if len(t) <= 24 else ""
        if not t or _STAFF_RE.match(t) or _SIGN_LINE_RE.match(t):
            continue
        sl = _SHEET_LINE_RE.match(t)
        if sl:
            sh = annex[unit[0]]["sheets"].setdefault(int(sl.group(1)), {"title": sl.group(2).strip(), "omitted": False})
            sh["omitted"] = sh["omitted"] or bool(sl.group(3))
            continue
        texts.setdefault(unit, []).append(t)
    if not order:
        return None, [], {}
    bins = {n.split("/")[-1].split(".")[0]: n for n in z.namelist() if n.startswith("BinData/")}
    images: dict[str, str] = {}

    def picture(key, sid):
        """the unit's pictures → sid (the first) · sid + 'p2', 'p3' … (more pictures under one 별지 — 전투 편성 · 적 상황판 …)
        → [(sid, caption)] of the ones read"""
        out = []
        for ref in pics.get(key, []):
            if ref in bins:
                b = _jpeg_b64(z.read(bins[ref]))
                if b:
                    k = sid if not out else f"{sid}p{len(out) + 1}"
                    images[k] = b
                    out.append((k, caps.get(ref, ""), _is_chart(z.read(bins[ref]))))
        return out

    content: list[dict] = []
    annexes: list[dict] = []
    for letter in order:
        a = annex[letter]
        aid = _annex_id(letter)
        content.append(_opara(aid, 0, a["title"], False))
        content += _unit_blocks(texts.get((letter, None), []), aid)
        sheets = []
        # a picture on the 부록 page itself (e.g. 전투편성표): a 도면 칸 right under the 부록
        # 그림 칸: 지도면 도면 (지도 편집기로 연다), 표 · 조직도면 그림 (kind: picture — 열지 않는다 · 판독하지 않는다)
        for k, cap, chart in picture((letter, None), aid + "0"):
            title = cap if k != aid + "0" and cap else a["title"]
            content.append({"type": "odrawing", "attrs": {"sheetId": k, "title": title, **({"kind": "picture"} if chart else {})}})
            sheets.append({"id": k, "title": title, "sheets": [], **({"kind": "picture"} if chart else {})})
        for n in sorted(a["sheets"]):
            sh = a["sheets"][n]
            sid = f"{aid}{n}"
            content.append(_opara(sid, 1, sh["title"] + (" : 생략" if sh["omitted"] else ""), False))
            if not sh["omitted"]:
                got = picture((letter, n), sid) or [(sid, "", False)]
                for k, cap, chart in got:
                    title = f"{sh['title']} · {cap}" if k != sid and cap else sh["title"] if k == sid else f"{sh['title']} ({k[len(sid) + 1:]})"
                    content.append({"type": "odrawing", "attrs": {"sheetId": k, "title": title, **({"kind": "picture"} if chart else {})}})
                    sheets.append({"id": k, "title": title, "sheets": [], **({"kind": "picture"} if chart else {})})
            content += _unit_blocks(texts.get((letter, n), []), sid)
        annexes.append({"id": aid, "title": a["title"], "sheets": sheets})
    return {"type": "doc", "content": content}, annexes, images
