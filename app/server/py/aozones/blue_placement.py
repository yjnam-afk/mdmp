"""전단선 · 전투초선 · 저장 작전지역 · 적 접근 축 — aetem app/services/opord/blue_placement.py 에서 작전지역 분석
(ao_zones)이 쓰는 함수만 옮긴 것. 본문은 그대로이고, DB (ipb_areas · ipb_layers) · 원문 저장소 (gazetteer · store) 읽기만
source (read.py 입력)로 바꿨다. 아군 배치 (_place · _slots …)는 옮기지 않았다.
"""
from __future__ import annotations

from shapely.geometry import Point, Polygon

from aozones import source
from aozones.ao_front import _feba_of  # noqa: F401 — aetem 과 같은 자리에서 내보낸다
from aozones.oplan_drawing import oplan_drawing_measures, prefer_drawing


# ── (이식) 원문 저장소 · gazetteer 자리 — 입력에 없으면 비어 있다 ─────────────────
def battalion_defense_names_for_situation(situation_id: str, battalion: int = 1) -> list[str]:
    return list(source.get("battalion_names", []))


def gazetteer_for_situation(situation_id: str) -> list[dict]:
    return list(source.get("gazetteer", []))


def feba_chain_for_situation(situation_id: str, battalion: int | None = 1) -> list[dict]:
    return list(source.get("feba_chain", []))


def approach_axes_for_situation(situation_id: str) -> dict:
    return source.get("approach_axes", {"type": "FeatureCollection", "features": []})


def battalion_ao_for_situation(situation_id: str, battalion: int = 1) -> dict:
    return source.get("battalion_ao", {"type": "FeatureCollection", "features": []})


_BN_SPAN_MARGIN = 0.003   # 과업 양끝 지명 위도 구간 여유(~300m) — 전단점이 끝점 부근일 때 포함


def _feba_line_from_measures(cms: list[dict], keep=None, kind: str = "전단") -> dict | None:
    """부록 좌표 표에서 결정적으로 추출된 '전단' 통제수단(coord_tables) → LineString.

    실전 형식 OPORD 는 본문 좌표를 가리고(CD0000□) 부록 표에만 싣는다 — 표 추출분이
    전단점의 1정본(운용자 확인 2026-07-15). keep([lng,lat])->bool 선별자가 주어지면
    그에 맞는 전단만(전단 1·3 등 대대 몫 — AO 교차/과업 구간 기준, 번호 의미 아님),
    선별 뒤 2점 미만이면 None — 호출측이 원문 체인 → 작전지역 변 파생(_feba_of)으로 폴백.
    전체 폴백은 작전지역 5 km 밖 점을 되살려 11 km 전단선을 만들었다(dev s_700_1 2026-09-17).
    LineString 1건이면 표 순서(꼭짓점) 그대로, 여러 건/점이면 병합 후 북→남 정렬(방어선 관례).
    없으면 None.
    kind 로 전투초선도 같은 방식(같은 자)으로 잇는다 — 두 선이 평행하게 나와야 한다.
    """
    raw_lines: list[list[list[float]]] = []
    raw_points: list[list[float]] = []
    for cm in cms or []:
        if (cm.get("kind") or "") != kind:
            continue
        geom = cm.get("geometry") or {}
        if geom.get("type") == "LineString" and len(geom.get("coordinates") or []) >= 2:
            raw_lines.append([list(c) for c in geom["coordinates"]])
        elif geom.get("type") == "Point" and geom.get("coordinates"):
            raw_points.append(list(geom["coordinates"]))

    def _build(lines: list, points: list) -> dict | None:
        if len(lines) == 1 and not points:
            return {"type": "LineString", "coordinates": lines[0]}
        merged = [c for ln in lines for c in ln] + points
        seen: set[tuple] = set()
        uniq = []
        for c in merged:
            k = (round(c[0], 6), round(c[1], 6))
            if k not in seen:
                seen.add(k)
                uniq.append(c)
        if len(uniq) < 2:
            return None
        uniq.sort(key=lambda c: -c[1])
        return {"type": "LineString", "coordinates": uniq}

    if keep is not None:
        lines = [[c for c in ln if keep(c)] for ln in raw_lines]
        lines = [ln for ln in lines if len(ln) >= 2]
        points = [c for c in raw_points if keep(c)]
        return _build(lines, points)
    return _build(raw_lines, raw_points)


def _bn_feba_span(situation_id: str, cms: list[dict], battalion: int = 1) -> tuple[float, float] | None:
    """제N대대 과업 지명(무명고지·995고지 등) → 위도 구간 — 전단 CM 의 대대 몫 선별 키.

    실전 형식은 본문 좌표가 가려져 지명만 남는다 — 부록 표의 Point 통제수단(기준점 등)
    또는 지명사전에서 이름 매칭으로 좌표화. 2점 미만 해석이면 None(클립 생략)."""
    try:
        names = battalion_defense_names_for_situation(situation_id, battalion)
    except Exception:
        return None
    if len(names) < 2:
        return None
    by_name: dict[str, float] = {}
    for cm in cms or []:
        geom = cm.get("geometry") or {}
        if geom.get("type") == "Point" and cm.get("name") and geom.get("coordinates"):
            by_name[str(cm["name"]).replace(" ", "")] = float(geom["coordinates"][1])
    try:
        for g in gazetteer_for_situation(situation_id):
            if g.get("name"):
                by_name.setdefault(str(g["name"]).replace(" ", ""), float(g["lat"]))
    except Exception:
        pass
    lats = []
    for n in names:
        flat = n.replace(" ", "")
        hit = next((lat for k, lat in by_name.items() if flat and (flat in k or k in flat)), None)
        if hit is not None:
            lats.append(hit)
    if len(lats) < 2:
        return None
    return min(lats) - _BN_SPAN_MARGIN, max(lats) + _BN_SPAN_MARGIN


def opord_control_measures(situation_id: str) -> list[dict]:
    """상급 작전명령서(최신 1건) 문서의 통제수단 — 도면에 없는 종류의 폴백 원천. 명령서가 없으면 빈 목록."""
    return list(source.get("doc_measures", []))


def _feba_from_opord(situation_id: str) -> dict | None:
    """OPORD 전단점 → LineString. 없으면 None.

    ① 부록 좌표 표의 '전단' 통제수단(coord_tables 결정적 추출 — 본문 좌표 가림 형식의
      유일한 좌표원) → ② 원문 명시 체인("A(MGRS) ~ … 연하는 선", 좌표 인라인 판 +
      1대대 과업 클립). 명시가 정본, AO 경계 파생(_feba_of)은 호출측 폴백."""
    try:
        cms = opord_control_measures(situation_id)
        # 전단은 도면(작전투명도 레이어의 전단 점·선)을 직접 읽는다 — 저장본 통제수단은 폴백
        # (운용자 결정 2026-09-03 "IPB 시드는 작전투명도 레이어를 직접 읽으면 되지").
        try:
            cms = prefer_drawing(oplan_drawing_measures(situation_id), cms, ("전단",))
        except Exception:
            pass
        # 대대 몫 선별자 — ① AO(시드/운용자 확정 1대대 작전지역) 버퍼 교차: 버퍼 1.7km 는
        # 전단점의 AO 작도 이탈(실측 0.9km, s_phase-34 전단 1)을 흡수하되 인접 대대 정면
        # (실측 3.6km, 전단 2)은 배제 ② 과업 지명 위도 구간(AO 미확정 시 폴백 — 전단은
        # 방어 고지 전방(서측)이라 위도대가 어긋나는 사례 확인 2026-07-15, 그래서 2순위).
        keep = None
        ao = _ao_polygon(situation_id)
        if ao and len(ao) >= 3:
            poly = Polygon(ao).buffer(0.015)
            keep = lambda c: poly.contains(Point(float(c[0]), float(c[1])))  # noqa: E731
        else:
            span = _bn_feba_span(situation_id, cms)
            if span:
                keep = lambda c: span[0] <= float(c[1]) <= span[1]  # noqa: E731
        line = _feba_line_from_measures(cms, keep)
        if line is not None:
            return line
        pts = feba_chain_for_situation(situation_id)
    except Exception:
        return None
    if len(pts) < 2:
        return None
    return {"type": "LineString", "coordinates": [[p["lng"], p["lat"]] for p in pts]}


def feba_for_situation(situation_id: str) -> dict | None:
    """전단선만(배치 계산 없이) — 적방책 등 다른 화면의 아군 전단선 공용 정본.

    ① OPORD 명시 전단 체인(정본) → ② AO 경계 파생(폴백 — AO·적 접근축 필요) → ③ None
    (호출측이 폴백 표시 결정)."""
    opord_feba = _feba_from_opord(situation_id)
    if opord_feba is not None:
        return opord_feba
    ao = _ao_polygon(situation_id)
    if ao is None:
        return None
    axis = _threat_line(situation_id)
    return _feba_of(ao, axis) if axis else None


def cop_line_for_situation(situation_id: str) -> dict | None:
    """아군 전투초선 = 도면 전투초 점(cop·combat_outpost) 체인, 대대 몫 선별은 전단선과
    동일(AO 버퍼). 둘 다 없으면 None — 호출측(ao_zones)이 전단 앞 security_km 로
    대신하고 경고한다.

    도면에 전투초 점이 없으면 명령서 문서 통제수단(전단과 같은 원천)의 kind '전투전초' 중 이름이
    '전투초' 로 시작하는 점을 읽는다 — 업로드 판독 작전은 도면이 없다. '일반초' 는 전투초선이 아니라 뺀다.
    원문 체인 폴백은 없다.
    """
    try:
        drawing = oplan_drawing_measures(situation_id)
    except Exception:
        drawing = []
    try:
        doc = [{**c, "kind": "전투초"} for c in opord_control_measures(situation_id)
               if c.get("kind") == "전투전초" and str(c.get("name") or "").strip().startswith("전투초")]
    except Exception:
        doc = []
    cms = prefer_drawing(drawing, doc, ("전투초",))
    keep = None
    ao = _ao_polygon(situation_id)
    if ao and len(ao) >= 3:
        poly = Polygon(ao).buffer(0.015)
        keep = lambda c: poly.contains(Point(float(c[0]), float(c[1])))  # noqa: E731
    return _feba_line_from_measures(cms, keep, kind="전투초")


# ── 입력(AO·접근축) ─────────────────────────────────────────────────────────────
def stored_ao_area(situation_id: str) -> dict | None:
    """저장된 IPB 작전지역(ipb_areas kind='ao') 원본 dict — 없으면 None(파생 폴백 없음).

    `seed_points` 가 `points` 와 같으면 운용자가 손대지 않은 첫 진입 시드다(프론트 areaLayers.ts
    의 표식 규약) — '저장본 있음/없음'과 '운용자가 정한 것인지'를 구분해야 하는 호출측(ao_zones)용.
    """
    return _stored_area(situation_id, "ao")


def _stored_area(situation_id: str, kind: str) -> dict | None:
    """(이식) 저장된 IPB 영역 = 입력 'ao' · 'sector' — 없으면 None."""
    a = source.get(kind)
    if isinstance(a, list):
        a = {"kind": kind, "points": a}
    return a if isinstance(a, dict) and a.get("points") else None


def stored_sector_ring(situation_id: str) -> list | None:
    """운용자가 고친 책임지역 링(ipb_areas kind='sector', list[[lng,lat]], 꼭짓점 3개 이상) — 없으면 None.

    IPB '책임지역 편집'의 저장본이다(2026-10-04). 있으면 `ao_zones` 가 지경선 파생 대신 이것을 책임지역으로 쓴다.
    """
    area = _stored_area(situation_id, "sector")
    ring = [[p[0], p[1]] for p in (area or {}).get("points") or [] if isinstance(p, (list, tuple)) and len(p) >= 2]
    return ring if len(ring) >= 3 else None


def stored_ao_ring(situation_id: str) -> list | None:
    """저장된 IPB 작전지역 링(list[[lng,lat]], 꼭짓점 3개 이상) — 없으면 None."""
    ao = stored_ao_area(situation_id)
    if ao:
        ring = [[p[0], p[1]] for p in ao["points"] if isinstance(p, (list, tuple)) and len(p) >= 2]
        if len(ring) >= 3:
            return ring
    return None


def _ao_polygon(situation_id: str) -> list | None:
    """저장된 IPB AO(kind='ao') 우선 → 없으면 OPORD 원문 파생 1대대 근사 AO. 링(list[[lng,lat]])."""
    ring = stored_ao_ring(situation_id)
    if ring:
        return ring
    for f in battalion_ao_for_situation(situation_id).get("features", []):
        g = f.get("geometry") or {}
        if g.get("type") == "Polygon" and g.get("coordinates"):
            ring = [[c[0], c[1]] for c in g["coordinates"][0]]
            if len(ring) >= 2 and ring[0] == ring[-1]:
                ring = ring[:-1]   # GeoJSON 닫힘점 제거 — _feba_of 체인 평균에 이중 가중 방지
            if len(ring) >= 3:
                return ring
    return None


# 폴백 시 부대유형 합침 우선순위 — 방어 정면·종심축 결정엔 기계화 축이 표준(도보는 보조).
# _threat_line 의 main-우선 정렬이 stable 이라, 이 순서로 합치면 기계화 주타격 방향이 맨 앞에 선다.
# 침투조(infil)는 제외 — 침투로는 아군 배치(대대 CP·화기중대)에서 파생되므로 배치 입력으로
# 되먹이면 순환이다.
_FORCE_PRIORITY = ("mech", "foot")


def _approach_fc_from_layer(data: dict | None) -> dict | None:
    """저장 'approach' 레이어 data → 접근로 FeatureCollection (순수 파서, DB 무관).

    OPORD 축선이 없는 작전의 **폴백 전용** — 초기 배치의 정본은 여단(OPORD) 접근로 방향이다
    (_threat_line 참조). 정본 포맷은 프론트(IpbDashboard)가 저장하는
    {byForce: {force: {fc: FC, sig}}} — 종전 코드는 data 최상위가 FC 이길 기대해 어떤
    실저장본과도 일치하지 않았다(코드점검 E1). 레거시 단일 회랑({fc, sig})·FC 원형도
    방어적으로 수용한다. 접근로 아닌 피처(진출선·시간축선)와 침투조 회랑은 걸러낸다.
    회랑 없으면 None.
    """
    if not data:
        return None
    by_force = data.get("byForce") or {}
    order = [f for f in _FORCE_PRIORITY if f in by_force] \
        + [f for f in by_force if f not in _FORCE_PRIORITY and f != "infil"]
    feats = [f for force in order
             for f in ((by_force.get(force) or {}).get("fc") or {}).get("features") or []
             if (f.get("properties") or {}).get("kind") == "approach"]
    if feats:
        return {"type": "FeatureCollection", "features": feats}
    fc = data.get("fc") or (data if data.get("type") == "FeatureCollection" else None)
    return fc if isinstance(fc, dict) and fc.get("features") else None


def _stored_approach(situation_id: str) -> dict | None:
    return _approach_fc_from_layer(source.get("approach"))


def _main_sector_axis(situation_id: str) -> list | None:
    """대대 주공 축선 [[lng, lat], [lng, lat]] — main_sector.axis 가 점 2개 이상이면 그것, 아니면 None."""
    axis = source.get("main_sector_axis")
    if not isinstance(axis, list) or len(axis) < 2:
        return None
    pts = [[float(p[0]), float(p[1])] for p in axis if isinstance(p, (list, tuple)) and len(p) >= 2]
    return pts if len(pts) >= 2 else None


def _threat_line(situation_id: str) -> list | None:
    """여단(OPORD) 접근로 축선 우선, 주타격(main) 우선 — 저장 분석 회랑은 폴백.

    운용자 워크플로상 초기 배치는 **상급(여단) 판단 방향으로 대략 잡는 것**이고, 그 배치가
    이후 ⑤ 접근로/침투로 계산의 입력이 된다 — 분석 회랑을 배치 입력으로 앞세우면
    배치→회랑→배치 순환이 생긴다. 저장 회랑은 OPORD 축선이 없는 작전(수동 시나리오)에서
    배치 기능이 죽지 않게 하는 폴백일 뿐이다.

    대대 주공 축선(ipb_layers 'main_sector'.axis, 2026-09-15 P3′)이 있으면 그것이 종심축이다 —
    운용자가 고른 반쪽을 공격 방향으로 관통하는 [꼬리(적 쪽), 촉(아군 쪽)] 선(프론트
    lib/ipb/mainSector.mainAxisLine)이라 대대 결정이 여단 축선보다 앞선다. 접근로(저장 회랑)는
    이 결정과 무관하게 그대로다(운용자 반려 2026-09-15 "접근로는 접근로대로"). 축선 없는 선택
    (공격 방향을 못 정한 경우)은 종전 순서."""
    axis = _main_sector_axis(situation_id)
    if axis is not None:
        return axis
    for fc in (approach_axes_for_situation(situation_id), _stored_approach(situation_id)):
        # 접근로(주/보조타격)만 — OPORD FC 에는 임무계선(objective)도 LineString 으로 실려
        # 있어 무필터면 축과 수직인 계선이 종심축이 될 수 있다(ipb_seed._threat_points 와
        # 동일 필터, 점검 2026-07-13).
        feats = [f for f in (fc or {}).get("features", [])
                 if (f.get("geometry") or {}).get("type") == "LineString"
                 and (f.get("properties") or {}).get("route_class") in ("main", "supporting")]
        if not feats:
            continue
        feats.sort(key=lambda f: 0 if (f.get("properties") or {}).get("route_class") == "main" else 1)
        coords = feats[0]["geometry"]["coordinates"]
        if len(coords) >= 2:
            return coords
    return None
