"""작전지역 구역 파생 — 경계선으로 대대 면을 자르고, 전단·전투초선 거리로 구역 넷을 나눈다.

(MDMP 이식) aetem app/services/opord/ao_zones.py 를 그대로 옮긴 것 — 바꾼 것은 import 와 `_layer_data`(DB 대신
source 입력)뿐이다. 도면 · 저장 작전지역 · 운용자 깊이는 read.py 가 source 에 둔다.

무엇을(계획 `docs/exec-plans/active/ipb_ao_zones_w3b.md` §0). 작전투명도의 **경계선(좌우 부대명)** 으로
대대 면을 자르고, **전단선·전투초선과의 거리**로 그 면을 네 구역으로 나눠 IPB ① 지도에 읽기 전용
파생 층으로 그린다. 같은 함수가 나중에 장면 종축(W3c)·제파 판정·타격수단 추천의 입력이 된다.

왜 저장하지 않는가. **구역은 저장하지 않는다 — 틀리면 선을 옮긴다(운용자 결정 2026-09-14).**
저장하면 도면의 선과 구역이 따로 논다. 고치는 방법은 작전투명도의 전단·전투초 점·경계선을
옮기는 것 하나뿐이다.

규칙 v0(§2, 전부 `ZoneParams` 파라미터 — 정면·종심 문서가 오면 교체):

| 구역 | 앞 경계 | 뒤 경계 | 선 없을 때 |
|---|---|---|---|
| 적지종심 `deep` | 전투초선(= 전방 한계) | 전투초선 뒤 `deep_km` | 전투초선 = 전단선 앞 `security_km` |
| 경계 `security` | 전투초선 뒤 `deep_km` | 전단선 | 같음 |
| 주방어 `mba` | 전단선 | 전단선 뒤 `mba_km` | — |
| 후방 `rear` | 주방어 뒤 | 작전지역 뒤 끝 | — |

전투초선이 작전지역의 **앞 끝**이다(자료 그림 순서, 운용자 결정 2026-09-14 "우리 대대 것만") — 처음 구현은
적지종심을 전투초선 앞에 붙여 대대 면이 3km 앞으로 나가 있었다. 운용자가 그린 작전지역이 전투초선 앞으로
나가 있으면 그 앞부분도 적지종심으로 친다(자르지 않는다 — "그린 게 정본").

관심지역은 구역이 아니라 저장 링(ipb_areas kind 'aoi') **하나**다(FP-024, 운용자 결정 2026-09-25 "보라 파생은
지워야 해"). 여기서는 그 링의 **시드**만 만든다(`aoi_seed_ring`, FC 피처 kind 'aoi_seed'): 책임지역(없으면 운용자
작전지역) 면을 옆·앞·뒤 사방 `company_cover_km` mitre 버퍼한 한 링 — 작전지역을 빼지 않는다(구멍 없음).
적 방향으로 쓸지 않는다(운용자 결정 2026-09-25 저녁 "딱 책임지역에서만 늘리면 된다").

좌우·후방은 **거리로 정하지 않는다** — 경계선의 제대(21 사단·18 여단·16 대대·15 중대)와
좌·우 부대 표기로 자른다. 자르기 알고리즘(끝점 군집·첫 벽에서 멈추는 늘리기·둘레 공유 이웃)은
700여단 s_700_1 작전투명도로 실측 검증한 시험 코드 `assets/ao_zones_sector_cut_poc.py` 를 옮긴 것이다.

좌표는 밖으로는 `[lng, lat]`, 안에서는 **km 평면**(등장방형, 기준점 = 입력 전체의 평균)을 쓴다.
`approach_plan._plane` 은 단위가 도(度)라 면적·거리 임계가 섞이는 이 모듈에서는 쓰지 않는다.
"""
from __future__ import annotations

import math
import re
from dataclasses import asdict, dataclass, field, replace
from typing import Any

from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union
from shapely.ops import split as shp_split

from aozones import source
from aozones.zone_params import (  # noqa: F401 — ZoneParams·ZONE_* 는 종전 이름으로 재수출
    AO_ZONE_ORDER,
    DEFAULT_ZONE_PARAMS,
    ZONE_LABELS,
    ZONE_ORDER,
    ZoneParams,
    with_zone_depths,
)
from aozones.blue_placement import (
    _threat_line,
    cop_line_for_situation,
    feba_for_situation,
    opord_control_measures,
    stored_ao_area,
    stored_sector_ring,
)
from aozones.oplan_drawing import oplan_drawing_measures, prefer_drawing

# 구역 깊이·낱말 정본은 infra(`zone_params`) — `coa.scene` 도 같은 값을 쓰는데 레이어 규칙상 coa 는
# opord 를 가져올 수 없다. 여기서는 종전 이름으로 다시 내보낸다(호출측·테스트 호환).
_DEFAULT_PARAMS = DEFAULT_ZONE_PARAMS
ZONE_COLORS = {"deep": "#dc2626", "security": "#d97706", "mba": "#16a34a", "rear": "#2563eb"}
SECTOR_COLOR = "#b91c1c"

_ONE_DIGIT = re.compile(r"^\d$")   # 대대 번호 표기(한 자리) — '251'·'700'·'250사' 는 상급 경계
_JOINT_KM = 0.3       # 끝점 군집 반경 = 이웃 판정 최소 공유 둘레(세 대대 경계선 접합점 흡수)
_TOUCH_KM = 0.05      # 면 둘레 버퍼 · 벽을 지나치는 여유(부동소수 틈 방지)
_RAY_KM = 30.0        # 안 닿은 끝을 늘리는 최대 길이
_CUT_KM = 40.0        # 구역 자르는 선을 작전지역 밖까지 늘리는 길이
_MIN_FACE_KM2 = 0.2   # 이보다 작은 조각은 자르기 부산물
_FORWARD_ECH = 99     # 전방 한계선의 가짜 제대 — 라벨 검사에서 빠지고 울타리로만 쓰인다


# ── km 평면 ─────────────────────────────────────────────────────────────────
class _Plane:
    """등장방형 km 평면. x=(lng−lng0)·111.32·cos(lat0), y=(lat−lat0)·110.57."""

    def __init__(self, lng0: float, lat0: float) -> None:
        self.lng0, self.lat0 = lng0, lat0
        self.kx = 111.32 * math.cos(math.radians(lat0))
        self.ky = 110.57

    @classmethod
    def of(cls, coords: list[list[float]]) -> _Plane:
        pts = [c for c in coords if c is not None and len(c) >= 2]
        n = len(pts) or 1
        return cls(sum(float(c[0]) for c in pts) / n, sum(float(c[1]) for c in pts) / n)

    def fwd(self, lng: float, lat: float) -> tuple[float, float]:
        return ((float(lng) - self.lng0) * self.kx, (float(lat) - self.lat0) * self.ky)

    def inv(self, x: float, y: float) -> list[float]:
        return [round(x / self.kx + self.lng0, 6), round(y / self.ky + self.lat0, 6)]

    def line(self, coords: list[list[float]]) -> LineString:
        return LineString([self.fwd(c[0], c[1]) for c in coords])

    def coords(self, line: LineString) -> list[list[float]]:
        return [self.inv(x, y) for x, y in line.coords]


def _polygons(geom) -> list[Polygon]:
    """어떤 기하든 면적 있는 Polygon 목록으로 — 자르기 결과의 GeometryCollection 대응."""
    return [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon" and g.area > 0]


def _ring_of(poly: Polygon, plane: _Plane) -> list[list[float]] | None:
    """면 → 닫힌 `[lng,lat]` 링. 자기교차면 buffer(0) 후 가장 큰 조각(가시 제거)."""
    if not poly.is_valid:
        poly = poly.buffer(0)
    parts = _polygons(poly)
    if not parts:
        return None
    ring = [plane.inv(x, y) for x, y in max(parts, key=lambda g: g.area).exterior.coords]
    if ring[0] != ring[-1]:
        ring.append(list(ring[0]))
    return ring


def _ring_area_km2(ring: list[list[float]], plane: _Plane) -> float:
    return round(Polygon([plane.fwd(c[0], c[1]) for c in ring]).area, 1)


def _step(p: tuple[float, float], q: tuple[float, float], d: float) -> tuple[float, float]:
    """p 에서 q→p 방향으로 d 만큼 더 간 점."""
    n = math.hypot(p[0] - q[0], p[1] - q[1]) or 1.0
    return (p[0] + (p[0] - q[0]) / n * d, p[1] + (p[1] - q[1]) / n * d)


def _extend(line: LineString, d: float) -> LineString:
    """양끝을 끝 구간 방향으로 d km 늘린다(중간 꼭짓점 보존)."""
    c = list(line.coords)
    return LineString([_step(c[0], c[1], d), *c, _step(c[-1], c[-2], d)])


# ── 경계선 ──────────────────────────────────────────────────────────────────
@dataclass(frozen=True)
class BoundaryLine:
    """전투지경선 하나. coords 는 `[lng,lat]`, echelon 은 21 사단·18 여단·16 대대·15 중대."""

    left: str
    right: str
    echelon: int | None
    coords: list[list[float]]


def boundary_lines(measures: list[dict]) -> list[BoundaryLine]:
    """통제수단 목록 → 전투지경선. `_bnd_lines` 와 같은 입력 검사(좌표 2개 미만 제외).

    제대는 도면 boundary 도형의 `echelon` 을 `shapes_to_measures` 가 문자열로 넘긴 것이다.
    빈 문자열·해석 불가면 라벨로 추정한다 — 한 자리 숫자(대대 번호)가 한쪽에 있으면 16,
    아니면 상급('700'·'250사') 으로 보고 18. 추정이라도 넣는 이유는 제대가 자르기 계층의
    유일한 키이기 때문이다(제대 없음 = 아무 층에도 안 쓰임 = 면이 샌다).
    """
    out: list[BoundaryLine] = []
    for cm in measures or []:
        if not isinstance(cm, dict) or cm.get("kind") != "전투지경선":
            continue
        g = cm.get("geometry")
        if not isinstance(g, dict) or g.get("type") != "LineString":
            continue
        coords = [[float(c[0]), float(c[1])] for c in (g.get("coordinates") or []) if len(c) >= 2]
        if len(coords) < 2:
            continue
        left = str(cm.get("boundary_left") or "").strip()
        right = str(cm.get("boundary_right") or "").strip()
        try:
            ech: int | None = int(str(cm.get("echelon") or "").strip())
        except ValueError:
            ech = None
        if ech is None:
            ech = 16 if (_ONE_DIGIT.match(left) or _ONE_DIGIT.match(right)) else 18
        out.append(BoundaryLine(left=left, right=right, echelon=ech, coords=coords))
    return out


@dataclass
class _Seg:
    """km 평면으로 옮긴 자르는 선 하나(라벨 포함)."""

    ech: int | None
    left: str
    right: str
    geom: LineString = field(repr=False)


def _side_label(seg: _Seg, pt: tuple[float, float]) -> str:
    """점 pt 가 있는 쪽의 부대 표기.

    면 대표점이 선 진행방향 **왼쪽**(외적 > 0)이면 `right`, 아니면 `left` — 표시 규약이
    그렇다: `frontend/src/lib/overlay/render.ts:437,478` 이 `leftLabel` 을 진행방향
    오른손 쪽(지도 y-up 기준)에 그린다.
    """
    line = seg.geom
    d = line.project(Point(pt))
    p = line.interpolate(d)
    p2 = line.interpolate(min(d + _TOUCH_KM, line.length))
    if p2.equals(p):
        p2, p = p, line.interpolate(max(d - _TOUCH_KM, 0))
    cross = (p2.x - p.x) * (pt[1] - p.y) - (p2.y - p.y) * (pt[0] - p.x)
    return seg.right if cross > 0 else seg.left


def _extend_free_ends(geom: LineString, others: list[LineString], region: Polygon) -> LineString:
    """끝점 처리 두 가지(손그림 보정).

    ① 다른 선/구역 경계에 `_JOINT_KM` 안으로 닿은 끝은 그 선 위로 붙인다(30m 틈으로 면이
    새는 것 방지). ② 안 닿은 끝은 마지막 구간 방향으로 늘리되 **처음 만나는 선/경계에서
    멈춘다**(끝까지 늘리면 옆 구역을 가른다). 붙이든 멈추든 50m 지나치게 해 확실히
    교차시킨다(부동소수 틈 방지 — 남는 꼬리는 면이 되지 않는다).
    """
    c = list(geom.coords)
    walls = [*others, region.exterior]

    def snap_or_extend(end_pt, prev_pt):
        p = Point(end_pt)
        n = math.hypot(end_pt[0] - prev_pt[0], end_pt[1] - prev_pt[1]) or 1.0
        ux, uy = (end_pt[0] - prev_pt[0]) / n, (end_pt[1] - prev_pt[1]) / n
        near = [w for w in walls if w.distance(p) < _JOINT_KM]
        if near:
            w = min(near, key=lambda w: w.distance(p))
            q = w.interpolate(w.project(p))
            return [(q.x, q.y), (q.x + ux * _TOUCH_KM, q.y + uy * _TOUCH_KM)]
        far = (end_pt[0] + ux * _RAY_KM, end_pt[1] + uy * _RAY_KM)
        ray = LineString([end_pt, far])
        hits = []
        for w in walls:
            x = ray.intersection(w)
            if x.is_empty:
                continue
            for g in getattr(x, "geoms", [x]):
                for pt in (g.coords if hasattr(g, "coords") else []):
                    if math.hypot(pt[0] - end_pt[0], pt[1] - end_pt[1]) > 1e-6:
                        hits.append(pt)
        if not hits:
            return [far]
        stop = min(hits, key=lambda pt: math.hypot(pt[0] - end_pt[0], pt[1] - end_pt[1]))
        return [stop, (stop[0] + ux * _TOUCH_KM, stop[1] + uy * _TOUCH_KM)]

    head = snap_or_extend(c[0], c[1])
    tail = snap_or_extend(c[-1], c[-2])
    return LineString([*reversed(head), *c, *tail])


def _faces(region: Polygon, cands: list[_Seg]) -> list[tuple[Polygon, list[tuple[int | None, str]]]]:
    """cands 로 region 을 면으로 가르고, 면마다 [(제대, 이쪽 라벨)] 을 붙인다.

    이웃 = 면 둘레와 `_JOINT_KM` 이상 겹치는 선. 끝점만 닿는 선은 이웃이 아니다 —
    상급 경계에서 끝나는 선이 그 너머 면의 이웃으로 잡히면 남의 면을 제 것으로 고른다.
    """
    # 끝점 군집 붙이기: 가까이 모인 끝점(세 대대 경계선이 만나는 접합점 등)을 한 점으로 —
    # 서로 다른 선 위로 따로 붙이면 수십 m 삼각형 틈이 남아 면이 샌다.
    geoms = [list(c.geom.coords) for c in cands]
    ends = [(i, k) for i in range(len(geoms)) for k in (0, -1)]
    for i, k in ends:
        p = geoms[i][k]
        grp = [(j, m) for j, m in ends
               if math.hypot(geoms[j][m][0] - p[0], geoms[j][m][1] - p[1]) < _JOINT_KM]
        if len(grp) > 1:
            cx = sum(geoms[j][m][0] for j, m in grp) / len(grp)
            cy = sum(geoms[j][m][1] for j, m in grp) / len(grp)
            for j, m in grp:
                geoms[j][m] = (cx, cy)
    segs = [_extend_free_ends(LineString(g), [LineString(o) for j, o in enumerate(geoms) if j != i], region)
            for i, g in enumerate(geoms)]
    out: list[tuple[Polygon, list[tuple[int | None, str]]]] = []
    for raw in polygonize(unary_union([*segs, region.exterior])):
        for f in _polygons(raw.intersection(region)):
            if f.area <= _MIN_FACE_KM2:
                continue
            rp = f.representative_point()
            c = (rp.x, rp.y)
            labels = [(seg.ech, _side_label(seg, c)) for seg, sg in zip(cands, segs)
                      if f.exterior.buffer(_TOUCH_KM).intersection(sg).length > _JOINT_KM]
            out.append((f, labels))
    return out


def sector_from_boundaries(lines: list[BoundaryLine], battalion: int, *,
                           forward_line: list[list[float]] | None,
                           params: ZoneParams = _DEFAULT_PARAMS) -> tuple[list[list[float]] | None, list[str]]:
    """전투지경선 → 제{battalion}대대 작전지역 링(파생). 못 닫으면 (None, 경고).

    두 계층으로 자른다. ① 제대 ≥ 18 선 + 전방 한계선 + 울타리로 여단 면 — 그 대대의 제대 16
    선 중점을 가장 많이 품는 면을 고른다(상급 경계는 라벨을 검사하지 않고 울타리로만 쓴다).
    ② 그 안을 제대 == 16 선으로 다시 갈라, 이웃한 16 선의 이쪽 라벨이 **모두** 그 대대인 면.
    제대 15(중대) 선은 두 단계 모두에서 쓰지 않는다.
    """
    warns: list[str] = []
    usable = [ln for ln in lines or [] if len(ln.coords) >= 2]
    if not usable:
        return None, ["전투지경선이 없어 대대 면을 파생하지 못함"]
    bn = str(battalion)
    fwd_coords = forward_line if forward_line and len(forward_line) >= 2 else None
    plane = _Plane.of([c for ln in usable for c in ln.coords] + list(fwd_coords or []))
    segs = [_Seg(ln.echelon, ln.left, ln.right, plane.line(ln.coords)) for ln in usable]
    frame_pts = [p for s in segs for p in s.geom.coords]
    if fwd_coords:
        fwd = _Seg(_FORWARD_ECH, "", "", _extend(plane.line(fwd_coords), _RAY_KM))
        frame_pts += list(plane.line(fwd_coords).coords)
    else:
        fwd = None
        warns.append("전방 한계선이 없어 대대 면 앞쪽을 울타리로 닫음")
    m = params.frame_margin_km
    xs = [p[0] for p in frame_pts]
    ys = [p[1] for p in frame_pts]
    frame = box(min(xs) - m, min(ys) - m, max(xs) + m, max(ys) + m)

    bn16 = [s for s in segs if s.ech == 16 and bn in (s.left.strip(), s.right.strip())]
    higher = [s for s in segs if s.ech is not None and s.ech >= 18]
    if higher:
        # 여단 면 = 그 대대 경계선의 중점(길이 절반 지점)을 가장 많이 품는 면, 동률이면 넓은 쪽.
        mids = [s.geom.interpolate(0.5, normalized=True) for s in bn16]
        cand_faces = _faces(frame, higher + ([fwd] if fwd else []))
        picked = max(((sum(1 for p in mids if f.contains(p)), f.area, f) for f, _ in cand_faces),
                     key=lambda t: (t[0], t[1]), default=None)
        bde = picked[2] if picked else frame
    else:
        bde = frame
        warns.append("여단·사단 경계선이 없어 여단 면을 울타리로 대신함")

    cands16 = [s for s in segs if s.ech == 16] + ([fwd] if fwd else [])
    scored = [(sum(1 for e, lb in labels if e == 16 and lb.strip() == bn), f.area, f)
              for f, labels in _faces(bde, cands16)
              if any(e == 16 for e, _ in labels) and all(lb.strip() == bn for e, lb in labels if e == 16)]
    if not scored:
        warns.append(f"대대 경계선으로 닫히는 면이 없음(제{bn}대대)")
        return None, warns
    best = max(scored, key=lambda t: (t[0], t[1]))[2]
    ring = _ring_of(best, plane)
    if ring is None:
        warns.append(f"파생 면이 유효한 다각형이 아님(제{bn}대대)")
        return None, warns
    return ring, warns


# ── 구역 넷 ─────────────────────────────────────────────────────────────────
def _unit(vx: float, vy: float) -> tuple[float, float] | None:
    n = math.hypot(vx, vy)
    return (vx / n, vy / n) if n > 1e-9 else None


def _enemy_side(piece: Polygon, cutter: LineString, enemy_dir: tuple[float, float]) -> bool:
    """조각이 선 cutter 의 적 쪽인가 — 대표점에서 선까지의 최근접 벡터를 적 방향에 투영.

    폴리라인 전단선에도 맞게 '선 너머'가 아니라 '선에서 적 쪽으로 나아간 쪽'으로 본다.
    """
    p = piece.representative_point()
    q = cutter.interpolate(cutter.project(p))
    return (p.x - q.x) * enemy_dir[0] + (p.y - q.y) * enemy_dir[1] > 0


def _point_offset_km(c: Point, feba_l: LineString, e: tuple[float, float]) -> float:
    """점이 전단선에서 적 방향 e 로 얼마나 앞(+)·뒤(−)인가(km) — 점에서 e 방향 직선이 전단선(연장)과 만나는 곳까지."""
    ray = LineString([(c.x - e[0] * _CUT_KM, c.y - e[1] * _CUT_KM), (c.x + e[0] * _CUT_KM, c.y + e[1] * _CUT_KM)])
    hit = ray.intersection(_extend(feba_l, _CUT_KM))
    pts = [g for g in getattr(hit, "geoms", [hit]) if isinstance(g, Point) and not g.is_empty]
    p = min(pts, key=c.distance) if pts else feba_l.interpolate(feba_l.project(c))
    return (c.x - p.x) * e[0] + (c.y - p.y) * e[1]


def _offset_km(line: LineString, feba_l: LineString, e: tuple[float, float]) -> float:
    """선 중점이 전단선에서 적 방향 e 로 얼마나 앞(+)·뒤(−)인가(km) — 전단선 평행 이동선이면 그 이동 거리 그대로."""
    return round(_point_offset_km(line.interpolate(0.5, normalized=True), feba_l, e), 2)


def front_edge_km(ao_ring: list[list[float]], feba: list[list[float]] | None, cop: list[list[float]] | None,
                  enemy_dir: tuple[float, float] | None, params: ZoneParams = _DEFAULT_PARAMS, *,
                  derived: bool) -> float | None:
    """경계지역 깊이 검증의 실제 전방 한계(km, 전단 앞) — `with_zone_depths` front_km·응답 params.front_edge_km.

    ① 파생 면(derived)이면 전방 한계 컷 = `cut_zones` 의 'forward_limit_km' 선과 같은 선·같은 자(선 중점 거리)라
    범례·손잡이에 보이는 전방 한계 값 그대로. ② 아니면(운용자 링·책임지역 — 전방 한계 고정) 전단선 중점에서 적 방향
    직선이 작전지역 링을 처음 빠져나가는 거리. 링 꼭짓점 최대는 쓰지 않는다 — 굽은 전단·여러 각 파생 면에서 부풀어
    (s_700_1 전방 한계 5.0 인데 8.88) 경계 깊이를 적지종심이 가운데부터 사라지는 데까지 허용했다(2026-10-06).
    전단·적 방향이 없으면 None(구역도 못 자른다).
    """
    if not feba or len(feba) < 2 or len(ao_ring) < 3:
        return None
    plane = _Plane.of(list(ao_ring) + list(feba) + list(cop or []))   # cut_zones 와 같은 평면
    feba_l = plane.line(feba)
    cop_l = plane.line(cop) if cop and len(cop) >= 2 else None
    if enemy_dir is None and cop_l is not None:
        enemy_dir = _unit(cop_l.centroid.x - feba_l.centroid.x, cop_l.centroid.y - feba_l.centroid.y)
    if enemy_dir is None:
        return None
    ao = _km_polygon(ao_ring, plane)
    if derived:
        clip = _longest(_extend(_forward_line(feba_l, cop_l, enemy_dir, params), _CUT_KM).intersection(ao.buffer(0.05)))
        if clip is not None:
            return _offset_km(clip, feba_l, enemy_dir)
    c = feba_l.interpolate(0.5, normalized=True)
    ray = LineString([(c.x, c.y), (c.x + enemy_dir[0] * _CUT_KM, c.y + enemy_dir[1] * _CUT_KM)])
    hit = ray.intersection(ao)
    parts = [g for g in getattr(hit, "geoms", [hit]) if isinstance(g, LineString) and not g.is_empty]
    if not parts:
        return None
    first = next((g for g in parts if g.distance(c) < 1e-6), min(parts, key=c.distance))
    return round(max(c.distance(Point(p)) for p in first.coords), 2)


def _forward_line(feba_l: LineString, cop_l: LineString | None, e: tuple[float, float], params: ZoneParams) -> LineString:
    """전방 한계 선 — 운용자 전방 한계(전단선 평행 이동) → 도면 전투초선 → 전단 앞 security_km 대체선."""
    if params.forward_limit_km is not None:
        return translate(feba_l, e[0] * params.forward_limit_km, e[1] * params.forward_limit_km)
    if cop_l is not None:
        return cop_l
    return translate(feba_l, e[0] * params.security_km, e[1] * params.security_km)


def _km_polygon(ring: list[list[float]], plane: _Plane) -> Polygon:
    """경위도 링 → km 평면 다각형(꼬였으면 buffer(0) 로 편다)."""
    poly = Polygon([plane.fwd(c[0], c[1]) for c in ring])
    return poly if poly.is_valid else poly.buffer(0)


def _longest(geom) -> LineString | None:
    """교차 결과(선·여러 선) 중 가장 긴 선 — 없으면 None."""
    parts = [g for g in (getattr(geom, "geoms", None) or [geom]) if isinstance(g, LineString) and not g.is_empty]
    return max(parts, key=lambda g: g.length) if parts else None


def cut_zones(ao_ring: list[list[float]], feba: list[list[float]] | None, cop: list[list[float]] | None,
              enemy_dir: tuple[float, float] | None,
              params: ZoneParams = _DEFAULT_PARAMS) -> tuple[dict[str, list[list[list[float]]]], list[str],
                                                          dict[str, Any]]:
    """작전지역을 적지종심 뒤 경계선·전단선·주방어 뒤 경계선으로 잘라 구역 넷 → 조각 링 목록.

    반환 (구역별 링 목록(빈 구역은 키 없음), 경고, 실제로 쓴 선 {'feba','cop','cuts','frame'}).
    전단선이 없으면 자르지 않는다(전투초선만으로는 종축 원점이 없다). 전투초선이 없으면
    전단선을 적 쪽으로 `security_km` 평행 이동한 것으로 대신하고 경고한다. 적지종심의 뒤 경계는
    전투초선을 아군 쪽으로 `deep_km` 평행 이동한 선이고, 전투초선 자체는 자르지 않는다 —
    작전지역 앞 끝이 전투초선이라(파생 면) 그 앞엔 조각이 없고, 운용자 작전지역이 더 나가
    있으면 그 앞부분도 적지종심이다. 후방은 작전지역 자신의 뒤 끝이 닫는다.
    운용자 작전별 깊이(params.security_depth_km·forward_limit_km, 2026-10-04)가 있으면 그 선은 전단선을 적 방향으로
    그만큼 평행 이동한 선이다(전방 한계는 도면 전투초선 대신). 'cuts' = 끌 수 있는 선 셋(작전지역에 잘린 선,
    전단 기준 거리 offset_km — 적 쪽 +), 'frame' = 끌기 환산(적 방향 단위벡터·도당 km).
    """
    warns: list[str] = []
    if not feba or len(feba) < 2:
        return {}, ["전단이 없어 구역을 자르지 못함"], {}
    plane = _Plane.of(list(ao_ring) + list(feba) + list(cop or []))
    feba_l = plane.line(feba)
    cop_l = plane.line(cop) if cop and len(cop) >= 2 else None
    if enemy_dir is None and cop_l is not None:
        enemy_dir = _unit(cop_l.centroid.x - feba_l.centroid.x, cop_l.centroid.y - feba_l.centroid.y)
    if enemy_dir is None:
        return {}, ["적 방향을 정할 수 없어 구역을 자르지 못함"], {}
    ex, ey = enemy_dir
    if params.forward_limit_km is None and cop_l is None:
        warns.append(f"전투초 점이 없어 전단 앞 {params.security_km:g}km 로 대신함")
    cop_l = _forward_line(feba_l, cop_l, enemy_dir, params)
    deep_rear = (translate(feba_l, ex * params.security_depth_km, ey * params.security_depth_km)
                 if params.security_depth_km is not None
                 else translate(cop_l, -ex * params.deep_km, -ey * params.deep_km))
    mba_rear = translate(feba_l, -ex * params.mba_km, -ey * params.mba_km)
    # 전투초선이 전단선에 deep_km 보다 가까우면 적지종심 뒤 경계가 전단선 뒤로 떨어진다 — 적지종심은
    # 전단선을 넘지 못하므로 그 선은 자르지 않고(주방어를 괜히 두 조각 내지 않게) 전단선 앞 전부를 적지종심으로 친다.
    q = feba_l.interpolate(feba_l.project(deep_rear.centroid))
    deep_line_ok = (deep_rear.centroid.x - q.x) * ex + (deep_rear.centroid.y - q.y) * ey > 0
    if not deep_line_ok:
        warns.append(f"전투초선↔전단 거리가 적지종심 깊이 {params.deep_km:g}km 보다 짧아 경계지역 없음")

    ao = _km_polygon(ao_ring, plane)
    cutters = [_extend(line, _CUT_KM) for line in ((deep_rear,) if deep_line_ok else ()) + (feba_l, mba_rear)]
    pieces = [g for g in _polygons(ao)]
    for cutter in cutters:
        nxt: list[Polygon] = []
        for g in pieces:
            nxt.extend(_polygons(shp_split(g, cutter)) if g.intersects(cutter) else [g])
        pieces = nxt
    feba_cut, mba_cut = cutters[-2:]
    deep_cut = cutters[0] if deep_line_ok else None

    zones: dict[str, list[list[list[float]]]] = {}
    for g in pieces:
        if _enemy_side(g, feba_cut, enemy_dir):
            key = "deep" if deep_cut is None or _enemy_side(g, deep_cut, enemy_dir) else "security"
        elif _enemy_side(g, mba_cut, enemy_dir):
            key = "mba"
        else:
            key = "rear"
        ring = _ring_of(g, plane)
        if ring is not None:
            zones.setdefault(key, []).append(ring)
    warns += [f"{ZONE_LABELS[k]}이 작전지역 밖" for k in AO_ZONE_ORDER
              if k not in zones and not (k == "security" and not deep_line_ok)]
    near = ao.buffer(0.05)   # 앞 끝 선은 작전지역 테두리 위라 살짝 넓혀 자른다
    cuts = []
    for key, line in (("security_depth_km", deep_cut), ("mba_depth_km", mba_cut),
                      ("forward_limit_km", _extend(cop_l, _CUT_KM))):
        clip = _longest(line.intersection(near)) if line is not None else None
        if clip is not None:
            cuts.append({"cut": key, "coords": plane.coords(clip), "offset_km": _offset_km(clip, feba_l, enemy_dir)})
    frame = {"enemy_dir": [round(ex, 6), round(ey, 6)], "km_per_deg": [round(plane.kx, 6), plane.ky]}
    return zones, warns, {"feba": plane.coords(feba_l), "cop": plane.coords(cop_l), "cuts": cuts, "frame": frame}


def aoi_seed_ring(base_ring: list[list[float]] | None,
                  params: ZoneParams = _DEFAULT_PARAMS) -> list[list[float]] | None:
    """관심지역 링 시드 — 책임지역(또는 작전지역) 면을 옆·앞·뒤 사방 `company_cover_km` 넓힌 **한 링**.

    반환 = 닫힌 `[lng,lat]` 외곽 링(구멍 없음 — 작전지역을 포함한다) | None(면 없음).
    적 방향으로 쓸지 않는다(운용자 결정 2026-09-25 저녁). 여유는 mitre 버퍼(모서리 각 유지)라 직사각형은
    직사각형으로 남는다(FP-024 W4).
    """
    if not base_ring or len(base_ring) < 3:
        return None
    plane = _Plane.of(list(base_ring))
    ao = Polygon([plane.fwd(c[0], c[1]) for c in base_ring])
    if not ao.is_valid:
        ao = ao.buffer(0)
    if ao.is_empty:
        return None
    if params.company_cover_km > 0:
        ao = ao.buffer(params.company_cover_km, join_style=2, cap_style=3)   # mitre·square — 각을 살린다
    return _ring_of(ao, plane)   # 가장 큰 조각의 외곽


# ── 상황 어댑터 ─────────────────────────────────────────────────────────────
_AOI_PARAM_KEYS = ("company_cover_km",)


def _layer_data(situation_id: str, layer: str):
    """ipb_layers 한 층의 data — 없으면 None. (이식) DB 대신 입력 ('zone_depths' · 'aoi_params')."""
    return source.get(layer)


def _zone_depths(situation_id: str) -> dict:
    """운용자 작전별 구역 깊이(ipb_layers 'zone_depths' {security_depth_km, mba_depth_km, forward_limit_km}, 2026-10-04).

    IPB 지도에서 구역 경계선을 끌거나 범례 숫자로 넣은 값의 저장본. 검증·환산은 `with_zone_depths`. 없거나 읽기 실패는 빈 dict.
    """
    try:
        data = _layer_data(situation_id, "zone_depths")
    except Exception:   # noqa: BLE001 — 보조 입력, 실패 = 기본값
        return {}
    return data if isinstance(data, dict) else {}


def _aoi_params(situation_id: str) -> dict[str, float]:
    """운용자 관심지역 파라미터(ipb_layers 'aoi_params' {company_cover_km}, FP-024 W5).

    화면 "옆·앞·뒤 여유(중대 커버)" 입력의 저장본. 없거나·읽기 실패·음수/숫자 아님은 기본값(빈 dict).
    """
    try:
        data = _layer_data(situation_id, "aoi_params") or {}
    except Exception:   # noqa: BLE001 — 보조 입력, 실패 = 기본값
        return {}
    out: dict[str, float] = {}
    for k in _AOI_PARAM_KEYS:
        v = data.get(k) if isinstance(data, dict) else None
        if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v >= 0:
            out[k] = float(v)
    return out


def zones_for_situation(situation_id: str, battalion: int = 1, params: ZoneParams | None = None) -> dict:
    """상황 → 대대 면 + 구역 넷 + 관심지역 링 시드(kind 'aoi_seed') FeatureCollection(조회 전용, 저장 안 함).

    자료가 없어도 예외를 내지 않는다 — 빈 features + warnings 로 알린다(DB 오류 같은 인프라
    예외는 그대로 전파). 작전지역 원천은 **저장된** 작전지역(ipb_areas kind='ao' — 운용자가
    그렸거나 채택한 것, `ao_source='operator'`) → 파생 대대 면(`'derived'`) 순이고 둘 다 없으면
    `'none'`(운용자 결정 2026-09-03 "그린 게 정본"). `_ao_polygon` 을 쓰지 않는 이유: 그 함수는
    저장본이 없으면 옛 파생("지경선 끝까지" — 전방 구역이 밖으로 떨어지는 링)으로 폴백해
    저장본이 있는 것처럼 보인다(검수 2026-09-14 s_700_1: 적지종심지역이 통째로 밖).
    기존 시드 경로(`gazetteer.battalion_ao_for_situation`)는 호출하지 않는다 — 두 파생은
    독립이고 수렴은 프론트 "작전지역으로 채택" 버튼이 한다(계획 §5-6).
    전투지경선은 도면이 정본이고, 도면에 하나도 없으면 명령서 문서 통제수단(`opord_control_measures`)을 읽는다.
    params 를 주지 않으면 기본값에 운용자 관심지역 파라미터(`_aoi_params`)를 덮는다(FP-024 W5).
    운용자가 IPB '책임지역 편집'으로 고친 책임지역(ipb_areas kind='sector')이 있으면 지경선 파생 대신 그것이
    책임지역(`sector_source='operator'`, 없으면 `'boundary'`|`'none'`)이고 구역 넷도 그 면으로 자른다
    (`ao_source='sector'` — 저장 작전지역 링보다 우선, 운용자 결정 2026-10-04).
    """
    warns: list[str] = []
    depths: dict[str, float] = {}
    raw_depths: dict | None = None
    w0: list[str] = []
    if params is None:
        # 1차 — 면 파생용(전방 한계·주방어). 경계 깊이 검증은 작전지역 앞 끝을 잰 뒤 2차에서 다시 한다.
        base_params = replace(_DEFAULT_PARAMS, **_aoi_params(situation_id))
        raw_depths = _zone_depths(situation_id)
        params, depths, w0 = with_zone_depths(base_params, raw_depths)
    # 운용자가 고친 책임지역(ipb_areas 'sector', 2026-10-04)이 있으면 그것이 정본 — 지경선은 읽지도 않는다.
    op_sector = stored_sector_ring(situation_id)
    lines: list[BoundaryLine] = []
    if op_sector is None:
        try:
            cms = oplan_drawing_measures(situation_id)
        except Exception:   # noqa: BLE001 — 도면 조회 실패 = 도면 없음(자료 부재는 예외가 아니라 경고)
            cms = []
        lines = boundary_lines(cms)
        if not lines:
            # 명령서를 업로드 판독한 작전은 편집기 도면이 없다 — 지경선은 명령서 문서 통제수단에만 있다(전단 폴백과 같은 원천).
            lines = boundary_lines(prefer_drawing(cms, opord_control_measures(situation_id), ("전투지경선",)))
            if lines:
                warns.append("도면에 지경선이 없어 명령서 통제수단의 지경선을 읽음")
    feba = (feba_for_situation(situation_id) or {}).get("coordinates")
    cop = (cop_line_for_situation(situation_id) or {}).get("coordinates")
    if feba and len(feba) == 2:
        warns.append("여단급 전단 점 2개뿐 — 대대 정면 안 오차 ≤ 1km")

    # 적 방향(km 평면 단위벡터): 두 선이 있으면 전단선 법선을 전투초선 쪽으로, 없으면 접근축.
    # 접근축은 적 출발점 → 우리 쪽 순이라 적 쪽은 **시작점 방향**이다.
    base_pts = list(feba or []) + list(cop or [])
    plane = _Plane.of(base_pts) if base_pts else None
    enemy_dir: tuple[float, float] | None = None
    if plane is not None and feba and len(feba) >= 2 and cop and len(cop) >= 2:
        (x0, y0), (x1, y1) = plane.fwd(*feba[0]), plane.fwd(*feba[-1])
        n = _unit(-(y1 - y0), x1 - x0)
        if n is not None:
            cx, cy = plane.line(cop).centroid.x, plane.line(cop).centroid.y
            fx, fy = plane.line(feba).centroid.x, plane.line(feba).centroid.y
            enemy_dir = n if (cx - fx) * n[0] + (cy - fy) * n[1] >= 0 else (-n[0], -n[1])
    if enemy_dir is None:
        try:
            axis = _threat_line(situation_id)
        except Exception:   # noqa: BLE001 — 접근축은 보조 입력, 원문 저장소(MinIO) 불통이 구역 파생을 죽이면 안 된다
            axis = None
            warns.append("접근축 조회 실패 — 적 방향은 전단·전투초선으로만 정함")
        if axis and len(axis) >= 2:
            ap = _Plane.of(list(axis))
            (sx, sy), (tx, ty) = ap.fwd(*axis[0]), ap.fwd(*axis[-1])
            enemy_dir = _unit(sx - tx, sy - ty)

    sector: list[list[float]] | None
    if op_sector is not None:
        sector, sector_source = op_sector + ([op_sector[0]] if op_sector[0] != op_sector[-1] else []), "operator"
    else:
        # 전방 한계 = 전투초선 자체(없으면 전단선 앞 security_km 대체선). 적지종심은 그 뒤 deep_km.
        forward: list[list[float]] | None = None
        if params.forward_limit_km is not None and plane is not None and enemy_dir is not None and feba:
            forward = plane.coords(translate(   # 운용자 전방 한계 — 도면 전투초선 대신(2026-10-04)
                plane.line(feba), enemy_dir[0] * params.forward_limit_km, enemy_dir[1] * params.forward_limit_km))
        elif cop and len(cop) >= 2:
            forward = [[float(c[0]), float(c[1])] for c in cop]
        elif plane is not None and enemy_dir is not None and feba:
            forward = plane.coords(translate(
                plane.line(feba), enemy_dir[0] * params.security_km, enemy_dir[1] * params.security_km))
        elif enemy_dir is None and (cop or feba):
            warns.append("적 방향(전투초선·접근축)이 없어 전방 한계를 울타리로 대신함")
        else:
            warns.append("전단·전투초 점이 없어 전방 한계를 울타리로 대신함")

        sector, w = sector_from_boundaries(lines, battalion, forward_line=forward, params=params)
        warns += w
        if sector is None and lines and not any(str(battalion) in (ln.left, ln.right) for ln in lines):
            warns.append(f"지경선 좌·우 부대 표기에 '{battalion}'(제{battalion}대대)이 없어 대대 면을 고르지 못함"
                          " — 통제수단 편집에서 표기 입력")
        sector_source = "boundary" if sector is not None else "none"

    # 운용자 책임지역이 있으면 구역도 그 면으로 자른다 — 운용자 작전지역 링보다 우선(운용자 결정 2026-10-04,
    # 작전지역 링은 지도 표시만). 그 밖에는 저장본이 손대지 않은 첫 진입 시드(points == seed_points)면 운용자
    # 것이 아니다 — 그 시드는 옛 파생("지경선 끝까지")이라 전방 구역이 밖으로 떨어진다. 파생 면이 있으면 그것을 쓴다.
    stored = (stored_ao_area(situation_id) or {}) if sector_source != "operator" else {}
    ao_ring = [[p[0], p[1]] for p in (stored.get("points") or []) if isinstance(p, (list, tuple)) and len(p) >= 2]
    untouched_seed = bool(ao_ring) and stored.get("seed_points") == stored.get("points")
    if sector_source == "operator":
        ao_ring, ao_source = sector, "sector"
    elif ao_ring and len(ao_ring) >= 3 and untouched_seed and sector is not None:
        warns.append("저장된 작전지역은 손대지 않은 자동 생성값이라 파생 대대 면으로 자름")
        ao_ring, ao_source = sector, "derived"
    elif ao_ring and len(ao_ring) >= 3:
        ao_source = "operator"
        if untouched_seed:
            warns.append("저장된 작전지역은 손대지 않은 자동 생성값(파생 면 없음)")
        if sector is None:
            warns.append("대대 경계선이 없어 파생 면 없음(운용자 작전지역만 자름)")
    elif sector is not None:
        ao_ring, ao_source = sector, "derived"
    else:
        ao_ring, ao_source = None, "none"
        warns.append("운용자 작전지역도 파생 대대 면도 없어 구역을 자르지 못함")

    # 실제 전방 한계 — 경계지역 깊이 검증 기준(2차)이자 화면 검증 기준(params.front_edge_km, 리뷰 2026-10-06).
    front_edge = (front_edge_km(ao_ring, feba, cop, enemy_dir, params, derived=ao_source == "derived")
                  if ao_ring is not None else None)
    if raw_depths is not None and front_edge is not None:
        params, depths, w0 = with_zone_depths(base_params, raw_depths, front_km=front_edge)
    warns[:0] = w0
    zones: dict[str, list[list[list[float]]]] = {}
    used: dict[str, Any] = {}
    if ao_ring is not None:
        zones, w2, used = cut_zones(ao_ring, feba, cop, enemy_dir, params)
        warns += w2
    # 관심지역 링 시드(FP-024 W4) — 책임지역(운용자 수정본 또는 파생 면), 없으면 운용자 작전지역 링 기준. 저장·판정은 ipb_areas 'aoi'.
    seed_base, seed_from = (sector, "sector") if sector is not None else (ao_ring, "ao")   # sector 없으면 ao_ring = 운용자 링|None
    aoi_seed = aoi_seed_ring(seed_base, params) if seed_base is not None else None

    area_plane = _Plane.of(list(ao_ring or sector or feba or [[128.0, 37.9]]))
    features: list[dict] = []
    if sector is not None:
        features.append({"type": "Feature",
                         "properties": {"kind": "battalion_sector", "label": f"{battalion}대대 책임지역",
                                        "stroke": SECTOR_COLOR, "area_km2": _ring_area_km2(sector, area_plane),
                                        "source": sector_source},
                         "geometry": {"type": "Polygon", "coordinates": [sector]}})
    # 구역 피처 순서 = ZONE_ORDER(공자 쪽부터) — 작전지역 안 넷.
    for key in AO_ZONE_ORDER:
        rings = zones.get(key)
        if not rings:
            continue
        geom = ({"type": "Polygon", "coordinates": [rings[0]]} if len(rings) == 1
                else {"type": "MultiPolygon", "coordinates": [[r] for r in rings]})
        features.append({"type": "Feature",
                         "properties": {"kind": "zone", "zone": key, "label": ZONE_LABELS[key],
                                        "stroke": ZONE_COLORS[key],
                                        "area_km2": round(sum(_ring_area_km2(r, area_plane) for r in rings), 1)},
                         "geometry": geom})
    for name, key, drawn in (("전단선", "feba", feba), ("전투초선", "cop", cop)):
        if used.get(key):
            src = ("operator" if key == "cop" and params.forward_limit_km is not None
                   else "drawn" if drawn else "fallback")
            features.append({"type": "Feature",
                             "properties": {"kind": "line", "name": name, "source": src},
                             "geometry": {"type": "LineString", "coordinates": used[key]}})
    # 끌 수 있는 구역 경계선(2026-10-04) — 전방 한계는 파생 책임지역으로 자를 때만(운용자 링이면 링의 앞 끝이 이긴다).
    for c in used.get("cuts") or []:
        if c["cut"] == "forward_limit_km" and ao_source != "derived":
            continue
        d = c["offset_km"]
        features.append({"type": "Feature",
                         "properties": {"kind": "zone_cut", "cut": c["cut"], "offset_km": d,
                                        "label": f"전단 {'앞' if d >= 0 else '뒤'} {abs(d):.1f} km",
                                        "edited": c["cut"] in depths, **used["frame"]},
                         "geometry": {"type": "LineString", "coordinates": c["coords"]}})
    if aoi_seed is not None:
        features.append({"type": "Feature",
                         "properties": {"kind": "aoi_seed",
                                        "company_cover_km": params.company_cover_km, "base": seed_from,
                                        "area_km2": _ring_area_km2(aoi_seed, area_plane)},
                         "geometry": {"type": "Polygon", "coordinates": [aoi_seed]}})
    return {"type": "FeatureCollection", "battalion": battalion, "ao_source": ao_source,
            "sector_source": sector_source,
            "params": {**{k: v for k, v in asdict(params).items() if v is not None},   # 운용자 깊이는 준 것만
                       **({"front_edge_km": front_edge} if front_edge is not None else {})},   # 실제 전방 한계(km)
            **({"zone_depths": depths} if depths else {}),   # 받아들인 운용자 작전별 깊이(ipb_layers 'zone_depths')
            "warnings": warns, "features": features}
