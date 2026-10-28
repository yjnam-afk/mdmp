"""(MDMP 이식) aetem tests/test_ao_zones.py — import 경로와 DB 자리(get_db → _layer_data)만 바꿨고, 라우터 시험은 뺐다.

작전지역 구역 파생 — 경계선 → 대대 면, 전단·전투초선 거리 → 구역 넷 (FP-013 W3b).

실측 픽스처는 700여단 s_700_1 작전투명도(`sheet_anx-d1`)의 전투지경선 8개와 전단·전투초 점을
**상수로** 박은 것이다(2026-09-14 조회) — 테스트는 DB 를 읽지 않는다. 기대값 근거는 계획
`docs/exec-plans/active/ipb_ao_zones_w3b.md` §2 와 시험 그림 `assets/ao_zones_sector_cut_poc.py`.
"""
import math

import pytest
from shapely.geometry import Point, Polygon

from aozones.ao_zones import (
    ZoneParams,
    aoi_seed_ring,
    boundary_lines,
    cut_zones,
    sector_from_boundaries,
    zones_for_situation,
)


def _bnd(left, right, coords, echelon="16"):
    """통제수단 dict 하나(`tests/test_approach_plan.py:175` 의 `_bnd` 서식 + echelon)."""
    return {"kind": "전투지경선", "name": f"{left}/{right}", "boundary_left": left,
            "boundary_right": right, "echelon": echelon,
            "geometry": {"type": "LineString", "coordinates": coords}}


def _km_plane(ring):
    """링 평균을 기준점으로 한 km 평면 변환기 — 면적·거리는 여기서 잰다."""
    lng0 = sum(c[0] for c in ring) / len(ring)
    lat0 = sum(c[1] for c in ring) / len(ring)
    kx = 111.32 * math.cos(math.radians(lat0))
    return lambda c: ((c[0] - lng0) * kx, (c[1] - lat0) * 110.57)


def _area_km2(ring):
    fwd = _km_plane(ring)
    return Polygon([fwd(c) for c in ring]).area


# ── 실측 픽스처(s_700_1 작전투명도) ─────────────────────────────────────────
DIV = [[128.00380823107082, 37.97358512808361], [128.06157623106998, 37.95890513721611],
       [128.12884723107038, 37.94883651484561], [128.15477623106892, 37.940438663635774],
       [128.1730442310701, 37.9370011338132], [128.2185062310707, 37.932149797306266],
       [128.24591923106846, 37.92623760578887], [128.27336723106987, 37.91972549618647],
       [128.29165523106957, 37.91550307344676], [128.32000523106842, 37.90896696690963]]
BDE_W = [[128.0734329366831, 37.95711689404932], [128.0730948225625, 37.95651354886347],
         [128.0727459662226, 37.95612173992954], [128.07253621121572, 37.95603694753376],
         [128.07204488923946, 37.95589616726521], [128.07145763839918, 37.95593826162869],
         [128.07023140484642, 37.95568485501664], [128.06964662292916, 37.954212577885585],
         [128.06942357590805, 37.95357672610656], [128.06918337142423, 37.95291381094481],
         [128.06890144035322, 37.95125306615981], [128.06880716609652, 37.950156109138945],
         [128.06802138846172, 37.94951169959786], [128.0644459981496, 37.9465252354514],
         [128.06388263015145, 37.94585341919644], [128.0634291876222, 37.94496487858598],
         [128.06323877297825, 37.94467736339344], [128.06318441691565, 37.94431729267785],
         [128.0632822578292, 37.94400865923194], [128.06361887144476, 37.943558031352566],
         [128.06347863111927, 37.94305745162312], [128.0631053600939, 37.94186992057139],
         [128.06253753521264, 37.940850188137375], [128.06235947513778, 37.94002571387222],
         [128.0624401113497, 37.9393579724492], [128.06148840171556, 37.9377351406294],
         [128.05999505446647, 37.935167913418596], [128.06082631487692, 37.93220444761327],
         [128.0599603672821, 37.92657017147552], [128.05554644322342, 37.922268079626406],
         [128.05132144322414, 37.91640308465777], [128.03985444322194, 37.902322096731666],
         [128.03693393492972, 37.89534739050998], [128.0286787675184, 37.8866293022771],
         [128.02556535893672, 37.885765516224865], [128.02275797497185, 37.88296075059259],
         [128.02357517656822, 37.875650213840046], [128.02084617904342, 37.86841864497595],
         [128.0114912611752, 37.86402071475534], [128.0081913246808, 37.85577321265454]]
BDE_S = [[128.00839355399842, 37.8561691666186], [128.0355759669788, 37.85064443816117],
         [128.06709602470255, 37.84689913015811], [128.09788846805463, 37.8412206073949],
         [128.12335987385683, 37.839202031263596], [128.1283746931444, 37.83843594125517],
         [128.14572554008674, 37.836806783862485], [128.16815297739868, 37.833486525737825],
         [128.207384799639, 37.82913882842658], [128.23142606066938, 37.827018456752185]]
BN1_REAR = [[128.12980063346868, 37.94775461690807], [128.12358017660904, 37.9348642501473],
            [128.12222263378038, 37.93093821668437], [128.12290140519377, 37.91933734750215],
            [128.12041257667425, 37.9114834127093], [128.1183762624304, 37.908448713320865],
            [128.1187071324141, 37.89857758103335]]
BN12 = [[128.11861878452356, 37.898606475901985], [128.1306081183668, 37.89972748017216],
        [128.14449542582827, 37.89972329103534], [128.1554506934571, 37.89801151807217],
        [128.16272919575255, 37.89357268291441], [128.16749519248611, 37.8918826535688],
        [128.17850943782037, 37.89018437267394]]
BN2_REAR = [[128.11835708121106, 37.89864839152314], [128.10050259495955, 37.88951021814843],
            [128.09560522988704, 37.881669224655624], [128.091957807001, 37.87065471085535],
            [128.08916044574784, 37.86389864049899], [128.0844492698244, 37.85827191926322],
            [128.08179541249524, 37.856481947590126], [128.0797149273476, 37.853441487348405],
            [128.07719197095196, 37.848068313356265], [128.07538374147617, 37.84530392396141],
            [128.07632556683637, 37.84622208424666]]
CO65 = [[128.1168271487818, 37.88305226479031], [128.12367036949985, 37.88252033440935],
        [128.1290619979411, 37.88096543895958], [128.13144675667672, 37.87973786673086],
        [128.13575935176885, 37.87842768939156], [128.1369783600549, 37.878125389809725],
        [128.1385641032365, 37.87767949842615], [128.14037246401432, 37.877131824836624],
        [128.14377669774484, 37.8771119712533], [128.14852399428918, 37.87737240503728]]
CO21 = [[128.15839002442414, 37.91383373164312], [128.1664207236562, 37.91266116031558],
        [128.1748607937513, 37.914635367950936], [128.18256377659537, 37.91325365927443],
        [128.1878343349003, 37.91049594191868]]

FEBA = [[128.180755, 37.93659], [128.1249016886103, 37.83888463786276]]
COP = [[128.2426988126506, 37.92696974976208], [128.17856950122916, 37.83183063926927]]
CP_HANGBYEONG = [128.16626329447632, 37.89220992350616]     # 협조점(항병고개) — 1·2대대 경계 위
FORWARD = COP           # 전방 한계 = 전투초 현 자체(적지종심은 그 뒤 3km — 규칙 정정 2026-09-14)


def _field(bn12_start=None, bn1_rear_head=None):
    """실측 8선. 인자를 주면 그 끝점만 옮긴다(손그림 어긋남 재현)."""
    bn12 = [bn12_start or BN12[0], *BN12[1:]]
    bn1 = [bn1_rear_head or BN1_REAR[0], *BN1_REAR[1:]]
    return [_bnd("250", "251", DIV, "21"), _bnd("250사", "700", BDE_W, "18"),
            _bnd("701", "700", BDE_S, "18"), _bnd("700여단", "1", bn1, "16"),
            _bnd("2", "1", bn12, "16"), _bnd("700 여단", "2", BN2_REAR, "16"),
            _bnd("6", "5", CO65, "15"), _bnd("2", "1", CO21, "15")]


# ── boundary_lines ─────────────────────────────────────────────────────────
def test_boundary_lines_reads_echelon_and_infers_when_missing():
    cms = [_bnd("2", "1", BN12, "16"),
           _bnd("2", "1", BN12, ""),          # 제대 없음 + 한 자리 라벨 → 대대(16)
           _bnd("700", "701", BDE_S, ""),     # 제대 없음 + 상급 라벨 → 여단(18)
           _bnd("2", "1", [[128.1, 37.9]], "16"),   # 좌표 1개 — 제외
           {"kind": "전단", "geometry": {"type": "LineString", "coordinates": BN12}}]
    out = boundary_lines(cms)
    assert [b.echelon for b in out] == [16, 16, 18]
    assert (out[0].left, out[0].right) == ("2", "1")
    assert out[0].coords[0] == BN12[0]


# ── sector_from_boundaries ─────────────────────────────────────────────────
def test_sector_synthetic_closes_with_parent_and_forward_frame():
    """합성 4선(`tests/test_approach_plan.py:183~188`)+2대대 후방선 → 1대대 면이
    사단선(북)·후방선(서)·2|1(남)·전방 한계(동)로 닫힌다.

    후방선 두 개는 **남→북**으로 적어 둔다. 그 파일의 좌우 표기(`1|""`·`2|""`)를 그대로 쓰되
    표시 규약(leftLabel = 진행방향 오른손 쪽)에 맞추려면 방향이 그래야 한다 — 북→남으로
    적으면 '1' 이 서쪽을 가리켜 대대 면이 후방선 너머(서쪽)로 잡힌다.
    """
    cms = [
        _bnd("251", "250", [[128.00, 37.95], [128.10, 37.94], [128.20, 37.93], [128.30, 37.92]], "21"),
        _bnd("1", "", [[128.12, 37.90], [128.118, 37.92], [128.12, 37.942]], "16"),
        _bnd("2", "1", [[128.12, 37.90], [128.15, 37.899], [128.18, 37.892]], "16"),
        _bnd("700", "701", [[128.00, 37.85], [128.30, 37.83]], "18"),
        _bnd("2", "", [[128.09, 37.846], [128.10, 37.87], [128.12, 37.90]], "16"),
    ]
    ring, warns = sector_from_boundaries(boundary_lines(cms), 1,
                                         forward_line=[[128.25, 37.96], [128.25, 37.82]])
    assert ring is not None and ring[0] == ring[-1], warns
    xs = [c[0] for c in ring]
    ys = [c[1] for c in ring]
    assert 128.115 < min(xs) < 128.125          # 서 = 1대대 후방 경계
    assert abs(max(xs) - 128.25) < 0.01         # 동 = 전방 한계
    assert 37.93 < max(ys) < 37.945             # 북 = 사단선
    assert 37.87 < min(ys) < 37.905             # 남 = 1·2대대 경계(동쪽으로 늘린 것)


def test_sector_field_700_brigade_three_faces():
    """700여단 실측 — 1·2대대 면이 나오고 협조점(항병고개)이 1대대 면 둘레 위에 있다.

    계획 §2 의 실측 기대값(1대대 69·2대대 102·여단 후방 70)은 시험 그림이 전방 한계를
    **남북 직선**(전투초 동쪽 끝 + 3km)으로 잡은 값이다. 규칙 정정(2026-09-14) 뒤 전방 한계는
    전투초 현 **자체**라 앞 3km 띠가 빠진다 — 여단 후방 면은 70.1 로 그대로이고(한계선이
    안 닿는다) 1대대·2대대는 종전(61.4·77.6)보다 각각 3km 띠만큼 작다.
    """
    lines = boundary_lines(_field())
    bn1, w1 = sector_from_boundaries(lines, 1, forward_line=FORWARD)
    bn2, w2 = sector_from_boundaries(lines, 2, forward_line=FORWARD)
    assert bn1 is not None, w1
    assert bn2 is not None, w2
    assert 40.0 <= _area_km2(bn1) <= 55.0, _area_km2(bn1)
    assert 50.0 <= _area_km2(bn2) <= 70.0, _area_km2(bn2)
    fwd = _km_plane(bn1)
    d = Polygon([fwd(c) for c in bn1]).exterior.distance(Point(fwd(CP_HANGBYEONG)))
    assert d <= 0.05, d


def test_sector_tolerates_junction_gap_and_short_lateral():
    """손그림 어긋남 — 접합점 30m 벌어짐·상급선 250m 못 미침에도 면적이 ±5% 안."""
    base = _area_km2(sector_from_boundaries(boundary_lines(_field()), 1, forward_line=FORWARD)[0])
    moved = [BN12[0][0] + 30.0 / 111320.0 / math.cos(math.radians(37.9)), BN12[0][1]]
    short = [BN1_REAR[0][0], BN1_REAR[0][1] - 164.0 / 110570.0]     # 사단선까지 86m → 250m
    ring, warns = sector_from_boundaries(boundary_lines(_field(moved, short)), 1, forward_line=FORWARD)
    assert ring is not None, warns
    assert abs(_area_km2(ring) - base) / base < 0.05


def test_sector_parent_ending_line_is_not_neighbor():
    """상급(사단)선에서 끝나는 대대 경계선이 그 너머 면의 이웃으로 잡히면 안 된다."""
    ring, _ = sector_from_boundaries(boundary_lines(_field()), 1, forward_line=FORWARD)
    # 사단선은 1대대 경계선 접점(128.1298)에서 위도 37.9485 — 면 북단이 그보다 위면 너머 면이다.
    assert max(c[1] for c in ring) <= 37.9485 + 0.002


# ── cut_zones ──────────────────────────────────────────────────────────────
_KX = 111.32 * math.cos(math.radians(37.9))


def _rect(west=128.00, south=37.87, km_e=15.0, km_n=6.0):
    e, n = west + km_e / _KX, south + km_n / 110.57
    return [[west, south], [e, south], [e, n], [west, n], [west, south]]


def _ns_line(lng, south=37.86, north=37.94):
    return [[lng, south], [lng, north]]


def test_cut_zones_rectangle_order_and_area_sum():
    ao = _rect()
    feba = _ns_line(128.00 + 9.5 / _KX)        # AO 중앙(7.5km)에서 동쪽 2km
    cop = _ns_line(128.00 + 14.5 / _KX)        # 전단 동쪽 5km
    zones, warns, used = cut_zones(ao, feba, cop, (1.0, 0.0))
    assert set(zones) == {"deep", "security", "mba", "rear"}, warns
    total = sum(_area_km2(r) for rs in zones.values() for r in rs)
    assert abs(total - _area_km2(ao)) / _area_km2(ao) < 0.01
    def east(k):
        return max(c[0] for c in zones[k][0])

    def west(k):
        return min(c[0] for c in zones[k][0])

    assert east("deep") > east("security") > east("mba") > east("rear")
    assert abs(west("deep") - (128.00 + 11.5 / _KX)) < 1e-4      # deep = 전투초선 뒤 3km 부터(앞은 AO 끝까지)
    assert abs(west("security") - (128.00 + 9.5 / _KX)) < 1e-4   # security = 전단선 ~ 적지종심 뒤 경계
    assert abs(west("rear") - 128.00) < 1e-4                     # rear = AO 서쪽 끝
    assert used["feba"] and used["cop"]


def test_cut_zones_falls_back_without_cop_and_warns():
    ao = _rect()
    feba = _ns_line(128.00 + 9.5 / _KX)
    zones, warns, used = cut_zones(ao, feba, None, (1.0, 0.0))
    assert any("전투초" in w for w in warns), warns
    # 대체 전투초선 = 전단 앞 5km, 적지종심 = 그 뒤 3km → 경계지역 폭 2km (AO 남북 6km)
    assert abs(sum(_area_km2(r) for r in zones["security"]) / 6.0 - 2.0) < 0.05
    assert abs(sum(_area_km2(r) for r in zones["deep"]) / 6.0 - 3.5) < 0.05     # 3km + AO 앞 여유 0.5
    assert abs(max(c[0] for c in used["cop"]) - (128.00 + 14.5 / _KX)) < 1e-3


def test_cut_zones_cop_closer_than_deep_has_no_security_and_warns():
    """전투초선이 전단 앞 2km 뿐이면 적지종심 뒤 경계(3km)가 전단 뒤로 떨어진다 — 전단 앞 전부가
    적지종심, 경계지역 없음, 주방어는 한 조각(괜히 자르지 않음), 경고 1건."""
    ao = _rect()
    feba = _ns_line(128.00 + 9.5 / _KX)
    cop = _ns_line(128.00 + 11.5 / _KX)
    zones, warns, _ = cut_zones(ao, feba, cop, (1.0, 0.0))
    assert set(zones) == {"deep", "mba", "rear"}, warns
    assert len(zones["mba"]) == 1
    assert abs(sum(_area_km2(r) for r in zones["deep"]) / 6.0 - 5.5) < 0.05
    assert any("경계지역 없음" in w for w in warns) and not any("작전지역 밖" in w for w in warns), warns


def test_cut_zones_without_feba_returns_empty_and_warns():
    zones, warns, used = cut_zones(_rect(), None, _ns_line(128.1), (1.0, 0.0))
    assert zones == {} and used == {}
    assert any("전단이 없어" in w for w in warns), warns


# ── zones_for_situation · 라우터 ────────────────────────────────────────────
_SYN = [
    _bnd("251", "250", [[128.00, 37.95], [128.10, 37.94], [128.20, 37.93], [128.30, 37.92]], "21"),
    _bnd("1", "", [[128.12, 37.90], [128.118, 37.92], [128.12, 37.942]], "16"),
    _bnd("2", "1", [[128.12, 37.90], [128.15, 37.899], [128.22, 37.883]], "16"),
    _bnd("700", "701", [[128.00, 37.85], [128.30, 37.83]], "18"),
    _bnd("2", "", [[128.09, 37.846], [128.10, 37.87], [128.12, 37.90]], "16"),
]


def test_aoi_seed_ring_buffers_all_sides():
    """관심지역 링 시드(FP-024 W4) = 면을 옆·앞·뒤 사방 company_cover_km 넓힌 한 링 — 구멍 없음, AO 포함, 적 방향 무관."""
    ao = _rect()                                   # 동서 15km × 남북 6km
    fwd = _km_plane(ao)
    ao_poly = Polygon([fwd(c) for c in ao])
    ring = aoi_seed_ring(ao, ZoneParams(company_cover_km=2.0))
    assert ring and ring[0] == ring[-1]            # 닫힌 외곽 링 하나(구멍 링 없음)
    xs, ys = [c[0] for c in ring], [c[1] for c in ring]
    # 19 × 10 km — 동·서·남·북 모두 2 km 씩, 각 ±5 %.
    def near(got_deg, want_deg, span_km, k):
        return abs(got_deg - want_deg) * k <= 0.05 * span_km
    assert near(max(xs), 128.00 + 17.0 / _KX, 2.0, _KX)      # 앞(동) 2 km — 앞으로 쓸지 않는다
    assert near(min(xs), 128.00 - 2.0 / _KX, 2.0, _KX)       # 뒤(서) 2 km
    assert near(min(ys), 37.87 - 2.0 / 110.57, 2.0, 110.57)  # 옆 2 km
    assert near(max(ys), 37.87 + 8.0 / 110.57, 2.0, 110.57)
    assert abs((max(xs) - min(xs)) * _KX - 19.0) / 19.0 < 0.05
    assert abs((max(ys) - min(ys)) * 110.57 - 10.0) / 10.0 < 0.05
    seed = Polygon([fwd(c) for c in ring])
    assert abs(seed.area - 190.0) / 190.0 < 0.05              # 19 × 10 (mitre — 모서리 각 유지)
    assert seed.covers(ao_poly.buffer(-1e-3))                 # 작전지역 포함(구멍 없음)
    assert seed.covers(Point(*fwd([128.05, 37.89])))          # 작전지역 안 점도 링 안
    # 여유 0 → 면 그대로.
    ring0 = aoi_seed_ring(ao, ZoneParams(company_cover_km=0.0))
    assert abs(Polygon([fwd(c) for c in ring0]).area - 90.0) / 90.0 < 0.01
    # 면 없음 → 없음.
    assert aoi_seed_ring(None) is None
    assert aoi_seed_ring(ao[:2]) is None


def _patch_sources(monkeypatch, ao=None, untouched_seed=False, sector=None, depths=None):
    import aozones.ao_zones as az
    monkeypatch.setattr(az, "oplan_drawing_measures", lambda sid: _SYN)
    monkeypatch.setattr(az, "opord_control_measures", lambda sid: [])   # 명령서 문서 통제수단 없음(DB 안 읽음)
    monkeypatch.setattr(az, "feba_for_situation",
                        lambda sid: {"type": "LineString", "coordinates": [[128.20, 37.94], [128.20, 37.88]]})
    monkeypatch.setattr(az, "cop_line_for_situation",   # 전단 동쪽 ≈5.3km(적지종심 3km 뒤에 경계지역이 남는 거리)
                        lambda sid: {"type": "LineString", "coordinates": [[128.26, 37.94], [128.26, 37.88]]})
    # 저장본만(옛 파생 폴백 없음). untouched_seed=True 면 프론트 시드 표식(points == seed_points).
    area = None if ao is None else {"id": "area_ao", "kind": "ao", "points": ao,
                                     **({"seed_points": ao} if untouched_seed else {})}
    monkeypatch.setattr(az, "stored_ao_area", lambda sid: area)
    monkeypatch.setattr(az, "stored_sector_ring", lambda sid: sector)   # 운용자 책임지역(ipb_areas 'sector')
    monkeypatch.setattr(az, "_threat_line", lambda sid: None)
    monkeypatch.setattr(az, "_aoi_params", lambda sid: {})   # 운용자 관심지역 파라미터 없음(DB 안 읽음)
    monkeypatch.setattr(az, "_zone_depths", lambda sid: depths or {})   # 운용자 작전별 구역 깊이(ipb_layers 'zone_depths')


def test_zones_for_situation_assembles_fc(monkeypatch):
    _patch_sources(monkeypatch)
    fc = zones_for_situation("s_x", battalion=1)
    assert fc["type"] == "FeatureCollection" and fc["battalion"] == 1
    assert fc["ao_source"] == "derived", fc["warnings"]
    assert {"deep_km", "security_km", "mba_km", "company_cover_km"} <= set(fc["params"])
    kinds = {f["properties"]["kind"] for f in fc["features"]}
    assert kinds == {"battalion_sector", "zone", "line", "aoi_seed", "zone_cut"}
    zone_feats = [f for f in fc["features"] if f["properties"]["kind"] == "zone"]
    assert [f["properties"]["zone"] for f in zone_feats] == ["deep", "security", "mba", "rear"]   # 파생 관심지역 없음(FP-024 W2)
    assert not any("관심지역" in w for w in fc["warnings"]), fc["warnings"]
    # 관심지역 링 시드 — 책임지역(파생 면) 기준, 책임지역을 통째로 덮는 구멍 없는 한 링.
    seeds = [f for f in fc["features"] if f["properties"]["kind"] == "aoi_seed"]
    assert len(seeds) == 1
    sp = seeds[0]["properties"]
    assert sp == {"kind": "aoi_seed", "company_cover_km": 2.0, "base": "sector", "area_km2": sp["area_km2"]}
    assert seeds[0]["geometry"]["type"] == "Polygon" and len(seeds[0]["geometry"]["coordinates"]) == 1
    sector = next(f for f in fc["features"] if f["properties"]["kind"] == "battalion_sector")
    seed_poly = Polygon(seeds[0]["geometry"]["coordinates"][0])
    assert seed_poly.buffer(1e-6).covers(Polygon(sector["geometry"]["coordinates"][0]))
    assert sp["area_km2"] > sector["properties"]["area_km2"]
    assert all(f["properties"]["source"] == "drawn"
               for f in fc["features"] if f["properties"]["kind"] == "line")
    # 운용자 AO 가 있으면 그것으로 자른다(파생 면은 채택 버튼용으로 그대로 동봉).
    _patch_sources(monkeypatch, ao=[[128.13, 37.88], [128.26, 37.88], [128.26, 37.93], [128.13, 37.93]])
    fc2 = zones_for_situation("s_x", battalion=1)
    assert fc2["ao_source"] == "operator"
    assert any(f["properties"]["kind"] == "battalion_sector" for f in fc2["features"])
    # 손대지 않은 첫 진입 시드(points == seed_points)는 운용자 것이 아니다 — 파생 면으로 자르고 경고.
    _patch_sources(monkeypatch, ao=[[128.13, 37.88], [128.26, 37.88], [128.26, 37.93], [128.13, 37.93]],
                   untouched_seed=True)
    fc3 = zones_for_situation("s_x", battalion=1)
    assert fc3["ao_source"] == "derived"
    assert any("자동 생성값" in w for w in fc3["warnings"]), fc3["warnings"]


def test_aoi_seed_falls_back_to_operator_ao_even_without_front_lines(monkeypatch):
    """책임지역이 없으면(경계선 없음 — 인제 꼴) 운용자 작전지역 링 기준. 적 방향이 없어도 시드한다."""
    import aozones.ao_zones as az
    op_ao = [[128.13, 37.88], [128.26, 37.88], [128.26, 37.93], [128.13, 37.93]]
    _patch_sources(monkeypatch, ao=op_ao)
    monkeypatch.setattr(az, "oplan_drawing_measures", lambda sid: [])   # 경계선 없음 → 파생 면 없음
    fc = zones_for_situation("s_x", battalion=1)
    assert fc["ao_source"] == "operator"
    assert not any(f["properties"]["kind"] == "battalion_sector" for f in fc["features"])
    seed = next(f for f in fc["features"] if f["properties"]["kind"] == "aoi_seed")
    assert seed["properties"]["base"] == "ao"
    assert Polygon(seed["geometry"]["coordinates"][0]).buffer(1e-6).covers(Polygon(op_ao))
    # 적 방향 없음(전단·전투초·접근축 전부 없음) → 그래도 같은 링 시드, 관심지역 경고 없음.
    monkeypatch.setattr(az, "feba_for_situation", lambda sid: None)
    monkeypatch.setattr(az, "cop_line_for_situation", lambda sid: None)
    fc2 = zones_for_situation("s_x", battalion=1)
    seed2 = next(f for f in fc2["features"] if f["properties"]["kind"] == "aoi_seed")
    assert seed2["properties"]["base"] == "ao"
    assert seed2["geometry"] == seed["geometry"]
    assert not any("관심지역" in w for w in fc2["warnings"]), fc2["warnings"]


# 운용자가 고친 책임지역(ipb_areas 'sector', 2026-10-04) — 파생 면(128.12~128.26)과 다른 열린 링.
_OP_SECTOR = [[128.14, 37.885], [128.27, 37.885], [128.27, 37.925], [128.14, 37.925]]


def test_operator_sector_replaces_derived_and_skips_boundaries(monkeypatch):
    """저장 'sector' 가 있으면 파생 대신 그것이 책임지역(source operator) — 지경선은 읽지도 않고 그 경고도 없다."""
    import aozones.ao_zones as az
    _patch_sources(monkeypatch, sector=_OP_SECTOR)
    monkeypatch.setattr(az, "oplan_drawing_measures",
                        lambda sid: (_ for _ in ()).throw(AssertionError("읽으면 안 됨")))
    monkeypatch.setattr(az, "opord_control_measures",
                        lambda sid: (_ for _ in ()).throw(AssertionError("읽으면 안 됨")))
    fc = zones_for_situation("s_x", battalion=1)
    assert fc["sector_source"] == "operator" and fc["ao_source"] == "sector", fc["warnings"]
    sec = [f for f in fc["features"] if f["properties"]["kind"] == "battalion_sector"]
    assert len(sec) == 1 and sec[0]["properties"]["source"] == "operator"
    assert sec[0]["geometry"]["coordinates"][0] == [*_OP_SECTOR, _OP_SECTOR[0]]   # 닫힌 링
    assert not any("지경선" in w or "울타리" in w for w in fc["warnings"]), fc["warnings"]
    seed = next(f for f in fc["features"] if f["properties"]["kind"] == "aoi_seed")
    assert seed["properties"]["base"] == "sector"
    assert Polygon(seed["geometry"]["coordinates"][0]).buffer(1e-6).covers(Polygon(_OP_SECTOR))


def test_operator_sector_cuts_zones_over_operator_ao(monkeypatch):
    """구역 넷은 운용자 책임지역으로 잘린다 — 운용자 작전지역 링이 있어도(지도 표시만)."""
    op_ao = [[128.13, 37.88], [128.26, 37.88], [128.26, 37.93], [128.13, 37.93]]
    _patch_sources(monkeypatch, ao=op_ao, sector=_OP_SECTOR)
    fc = zones_for_situation("s_x", battalion=1)
    assert fc["ao_source"] == "sector"
    zones = [f for f in fc["features"] if f["properties"]["kind"] == "zone"]
    assert [f["properties"]["zone"] for f in zones] == ["deep", "security", "mba", "rear"], fc["warnings"]
    sector_poly = Polygon(_OP_SECTOR)
    union = None
    for f in zones:
        g = f["geometry"]
        polys = [Polygon(g["coordinates"][0])] if g["type"] == "Polygon" else [Polygon(p[0]) for p in g["coordinates"]]
        for p in polys:
            assert sector_poly.buffer(1e-6).covers(p)
            union = p if union is None else union.union(p)
    assert abs(union.area - sector_poly.area) / sector_poly.area < 0.01     # 넷의 합 = 책임지역
    rear = next(f for f in zones if f["properties"]["zone"] == "rear")
    assert abs(min(c[0] for c in rear["geometry"]["coordinates"][0]) - 128.14) < 1e-6   # 후방 = 책임지역 뒤 끝까지
    assert max(c[0] for c in rear["geometry"]["coordinates"][0]) < 128.20              # 주방어(전단 128.20 뒤 3km) 뒤


def test_without_operator_sector_unchanged(monkeypatch):
    """저장 'sector' 가 없으면 종전과 같다 — 파생 면(source boundary)·ao_source derived."""
    _patch_sources(monkeypatch)
    fc = zones_for_situation("s_x", battalion=1)
    assert fc["sector_source"] == "boundary" and fc["ao_source"] == "derived"
    sec = next(f for f in fc["features"] if f["properties"]["kind"] == "battalion_sector")
    assert sec["properties"]["source"] == "boundary"
    import aozones.ao_zones as az
    monkeypatch.setattr(az, "oplan_drawing_measures", lambda sid: [])
    assert zones_for_situation("s_x", battalion=1)["sector_source"] == "none"


# ── 운용자 작전별 구역 깊이(구역 경계선 끌기, 2026-10-04) ─────────────────────────
def _zone_areas(fc):
    return {f["properties"]["zone"]: f["properties"]["area_km2"] for f in fc["features"]
            if f["properties"]["kind"] == "zone"}


def _cuts(fc):
    return {f["properties"]["cut"]: f["properties"] for f in fc["features"] if f["properties"]["kind"] == "zone_cut"}


def test_with_zone_depths_maps_operator_words_and_validates():
    from aozones.zone_params import with_zone_depths
    p, vals, warns = with_zone_depths(ZoneParams(), {"security_depth_km": 3, "mba_depth_km": 2.5, "forward_limit_km": 6})
    assert (p.security_depth_km, p.mba_km, p.forward_limit_km) == (3.0, 2.5, 6.0) and not warns
    assert (p.front_km, p.security_front_km) == (6.0, 3.0)
    assert vals == {"security_depth_km": 3.0, "mba_depth_km": 2.5, "forward_limit_km": 6.0}
    # 기본 — 경계 선 = 전방 한계 5 − 적지종심 3.
    assert (ZoneParams().front_km, ZoneParams().security_front_km) == (5.0, 2.0)
    # 0·음수·숫자 아님·순서 뒤집힘(경계 깊이 ≥ 전방 한계)은 그 항목만 버리고 경고.
    p, vals, warns = with_zone_depths(ZoneParams(), {"mba_depth_km": 0, "forward_limit_km": "x", "security_depth_km": 5})
    assert p == ZoneParams() and vals == {} and len(warns) == 3, warns
    p, vals, warns = with_zone_depths(ZoneParams(), {"security_depth_km": 4, "forward_limit_km": 3.5})
    assert vals == {"forward_limit_km": 3.5} and p.security_depth_km is None and len(warns) == 1


def test_zone_depths_move_cut_lines_and_zone_areas(monkeypatch):
    """경계 깊이↑ → 경계↑·적지종심↓(주방어·후방 불변), 주방어 깊이↓ → 주방어↓·후방↑, 전방 한계↑ → 책임지역·적지종심↑."""
    _patch_sources(monkeypatch)
    base = zones_for_situation("s_x")
    a0, c0 = _zone_areas(base), _cuts(base)
    assert "zone_depths" not in base and "security_depth_km" not in base["params"]
    assert set(c0) == {"security_depth_km", "mba_depth_km", "forward_limit_km"}
    assert abs(c0["mba_depth_km"]["offset_km"] + 3.0) < 0.02 and not c0["mba_depth_km"]["edited"]
    assert c0["mba_depth_km"]["label"] == "전단 뒤 3.0 km"
    assert c0["security_depth_km"]["enemy_dir"][0] > 0.99   # 적 = 동쪽

    _patch_sources(monkeypatch, depths={"security_depth_km": 3.0})
    fc = zones_for_situation("s_x")
    a1, c1 = _zone_areas(fc), _cuts(fc)
    assert fc["zone_depths"] == {"security_depth_km": 3.0} and fc["params"]["security_depth_km"] == 3.0
    assert abs(c1["security_depth_km"]["offset_km"] - 3.0) < 0.02 and c1["security_depth_km"]["edited"]
    assert a1["security"] > a0["security"] and a1["deep"] < a0["deep"]
    assert (a1["mba"], a1["rear"]) == (a0["mba"], a0["rear"])

    _patch_sources(monkeypatch, depths={"mba_depth_km": 2.0})
    a2 = _zone_areas(zones_for_situation("s_x"))
    assert a2["mba"] < a0["mba"] and a2["rear"] > a0["rear"]
    assert (a2["deep"], a2["security"]) == (a0["deep"], a0["security"])

    _patch_sources(monkeypatch, depths={"forward_limit_km": 6.0})
    fc3 = zones_for_situation("s_x")
    a3, c3 = _zone_areas(fc3), _cuts(fc3)
    sec = lambda fc: next(f for f in fc["features"] if f["properties"]["kind"] == "battalion_sector")["properties"]["area_km2"]
    assert sec(fc3) > sec(base) and a3["deep"] > a0["deep"]
    assert abs(c3["forward_limit_km"]["offset_km"] - 6.0) < 0.02
    cop = next(f for f in fc3["features"] if f["properties"].get("name") == "전투초선")
    assert cop["properties"]["source"] == "operator"


def test_zone_depths_forward_limit_not_draggable_on_operator_ring(monkeypatch):
    """운용자 작전지역 링으로 자르면 링의 앞 끝이 이기므로 전방 한계 선은 내지 않는다."""
    _patch_sources(monkeypatch, ao=[[128.13, 37.88], [128.26, 37.88], [128.26, 37.93], [128.13, 37.93]],
                   depths={"mba_depth_km": 2.0})
    fc = zones_for_situation("s_x")
    assert fc["ao_source"] == "operator"
    assert set(_cuts(fc)) == {"security_depth_km", "mba_depth_km"}
    assert abs(_cuts(fc)["mba_depth_km"]["offset_km"] + 2.0) < 0.02


def test_with_zone_depths_security_checked_against_actual_front():
    """경계 깊이 기준 = front_km(실제 작전지역 앞 끝) → 운용자 전방 한계 → security_km(리뷰 2026-10-06)."""
    from aozones.zone_params import with_zone_depths
    p, vals, warns = with_zone_depths(ZoneParams(), {"security_depth_km": 5.5}, front_km=8.0)
    assert p.security_depth_km == 5.5 and vals == {"security_depth_km": 5.5} and not warns
    p, vals, warns = with_zone_depths(ZoneParams(), {"security_depth_km": 8.0}, front_km=8.0)
    assert p.security_depth_km is None and vals == {} and len(warns) == 1
    p, vals, warns = with_zone_depths(ZoneParams(), {"security_depth_km": 5.5})   # front_km 없음 = 종전(security_km 5)
    assert p.security_depth_km is None and len(warns) == 1


@pytest.mark.parametrize("cop_km", [8.0, 9.0])
def test_zone_depths_security_beyond_5km_when_drawn_cop_far(monkeypatch, cop_km):
    """도면 전투초선이 전단 앞 8·9 km 면 실제 전방 한계가 그 거리다 — 기본 경계 선(전투초선 − 3 km)이 5 km 를 넘고,
    운용자 경계 깊이도 5 km 넘게(전투초선 앞까지) 받는다. 응답 params.front_edge_km 이 화면 검증 기준."""
    import aozones.ao_zones as az
    lng = 128.20 + cop_km / _KX
    def patch(depths=None):
        _patch_sources(monkeypatch, depths=depths)
        monkeypatch.setattr(az, "cop_line_for_situation",
                            lambda sid: {"type": "LineString", "coordinates": [[lng, 37.94], [lng, 37.88]]})
    patch()
    base = zones_for_situation("s_x")
    assert base["ao_source"] == "derived", base["warnings"]
    assert abs(base["params"]["front_edge_km"] - cop_km) < 0.05, base["params"]
    assert base["params"]["front_edge_km"] == _cuts(base)["forward_limit_km"]["offset_km"]   # 범례·손잡이 값과 같은 자
    assert abs(_cuts(base)["security_depth_km"]["offset_km"] - (cop_km - 3.0)) < 0.05   # 기본값 = 전투초선 − 3 km(> 5)
    assert base["params"]["front_edge_km"] > _cuts(base)["security_depth_km"]["offset_km"]   # 기본값이 화면 검증을 통과
    patch({"security_depth_km": cop_km - 2.5})
    fc = zones_for_situation("s_x")
    assert fc["zone_depths"] == {"security_depth_km": cop_km - 2.5}, fc["warnings"]
    assert abs(_cuts(fc)["security_depth_km"]["offset_km"] - (cop_km - 2.5)) < 0.05
    assert not any("기본 계산" in w for w in fc["warnings"]), fc["warnings"]
    patch({"security_depth_km": cop_km + 0.5})   # 전투초선보다 앞 = 버림
    fc = zones_for_situation("s_x")
    assert "zone_depths" not in fc and sum("기본 계산" in w for w in fc["warnings"]) == 1, fc["warnings"]


def test_zone_depths_security_checked_against_operator_ring_front(monkeypatch):
    """운용자 링(전방 한계 고정)이면 기준 = 링 앞 끝(전단 앞 ≈8.8 km) — 저장된 옛 전방 한계 값과 무관."""
    ring = [[128.13, 37.88], [128.30, 37.88], [128.30, 37.93], [128.13, 37.93]]
    _patch_sources(monkeypatch, ao=ring, depths={"security_depth_km": 7.0, "forward_limit_km": 6.0})
    fc = zones_for_situation("s_x")
    assert fc["ao_source"] == "operator"
    assert abs(fc["params"]["front_edge_km"] - 0.10 * _KX) < 0.05, fc["params"]
    assert fc["zone_depths"]["security_depth_km"] == 7.0, fc["warnings"]
    assert abs(_cuts(fc)["security_depth_km"]["offset_km"] - 7.0) < 0.05


def test_front_edge_is_forward_cut_on_derived_sector_with_fallback_5km(monkeypatch):
    """s_700_1 꼴 — 파생 면 + 전투초선 없음(전단 앞 security_km 5 대체선) + 굽은 전단: 실제 전방 한계 = 전방 한계 컷
    거리 5.0(범례 값). 링 꼭짓점 최대로 재면 부풀었다(라이브 8.88, 2026-10-06)."""
    import aozones.ao_zones as az
    _patch_sources(monkeypatch)
    monkeypatch.setattr(az, "feba_for_situation", lambda sid: {"type": "LineString", "coordinates":
                        [[128.20, 37.94], [128.215, 37.91], [128.20, 37.88]]})   # 적 쪽으로 굽은 전단
    monkeypatch.setattr(az, "cop_line_for_situation", lambda sid: None)
    monkeypatch.setattr(az, "_threat_line", lambda sid: [[128.40, 37.91], [128.15, 37.91]])   # 적 = 동쪽
    fc = zones_for_situation("s_x")
    assert fc["ao_source"] == "derived", fc["warnings"]
    assert fc["params"]["front_edge_km"] == 5.0 == _cuts(fc)["forward_limit_km"]["offset_km"], (fc["params"], _cuts(fc))


def test_front_edge_on_slanted_operator_ring_is_ray_exit_not_vertex_max(monkeypatch):
    """운용자 링(전방 한계 고정)의 앞 끝이 비스듬하면 실제 전방 한계 = 전단 중점에서 적 방향으로 링을 빠져나가는 거리
    (≈7.4 km) — 꼭짓점 최대(≈10.5 km)가 아니다. 그 사이 경계 깊이는 버린다."""
    ring = [[128.13, 37.88], [128.32, 37.88], [128.26, 37.93], [128.13, 37.93]]   # 앞 끝이 남→북으로 물러나는 사선
    _patch_sources(monkeypatch, ao=ring, depths={"security_depth_km": 9.0})
    fc = zones_for_situation("s_x")
    assert fc["ao_source"] == "operator"
    exit_km = (128.32 - 0.06 * 0.6 - 128.20) * _KX                      # 전단 중점 위도 37.91 에서 사선의 경도
    assert abs(fc["params"]["front_edge_km"] - exit_km) < 0.1, fc["params"]
    assert fc["params"]["front_edge_km"] < (128.32 - 128.20) * _KX - 2   # 꼭짓점 최대보다 확연히 작다
    assert "zone_depths" not in fc and sum("기본 계산" in w for w in fc["warnings"]) == 1, fc["warnings"]


def test_invalid_zone_depths_fall_back_with_warning(monkeypatch):
    _patch_sources(monkeypatch)
    base = zones_for_situation("s_x")
    _patch_sources(monkeypatch, depths={"security_depth_km": 7.0, "mba_depth_km": -1})
    fc = zones_for_situation("s_x")
    assert _zone_areas(fc) == _zone_areas(base) and "zone_depths" not in fc
    assert sum("기본 계산" in w for w in fc["warnings"]) == 2, fc["warnings"]


# 명령서 문서 판독본 꼴 — 제대 없음(None), 표기는 IPB '통제수단 편집'이 채운다.
_DOC = [{**c, "echelon": None} for c in _SYN]
_DOC_BLANK = [{**c, "echelon": None, "boundary_left": None, "boundary_right": None} for c in _SYN]


def test_boundaries_fall_back_to_opord_doc_without_drawing(monkeypatch):
    """도면이 없는 작전(업로드 판독) — 문서 지경선에 표기가 있으면 대대 면이 나오고 폴백 경고 한 줄."""
    import aozones.ao_zones as az
    _patch_sources(monkeypatch)
    monkeypatch.setattr(az, "oplan_drawing_measures", lambda sid: [])
    monkeypatch.setattr(az, "opord_control_measures", lambda sid: _DOC)
    fc = zones_for_situation("s_x", battalion=1)
    assert fc["ao_source"] == "derived", fc["warnings"]
    assert any(f["properties"]["kind"] == "battalion_sector" for f in fc["features"])
    assert "도면에 지경선이 없어 명령서 통제수단의 지경선을 읽음" in fc["warnings"]
    assert not any("표기 입력" in w for w in fc["warnings"]), fc["warnings"]


def test_doc_boundaries_without_labels_warn_what_to_do(monkeypatch):
    """문서 지경선에 좌·우 표기가 비면 대대 면을 못 고른다 — 운용자가 할 일을 경고로."""
    import aozones.ao_zones as az
    _patch_sources(monkeypatch)
    monkeypatch.setattr(az, "oplan_drawing_measures", lambda sid: [])
    monkeypatch.setattr(az, "opord_control_measures", lambda sid: _DOC_BLANK)
    fc = zones_for_situation("s_x", battalion=1)
    assert not any(f["properties"]["kind"] == "battalion_sector" for f in fc["features"])
    assert "도면에 지경선이 없어 명령서 통제수단의 지경선을 읽음" in fc["warnings"]
    assert any("통제수단 편집에서 표기 입력" in w for w in fc["warnings"]), fc["warnings"]


def test_drawing_boundaries_win_over_opord_doc(monkeypatch):
    """도면에 지경선이 있으면 문서 것은 읽지도 않는다."""
    import aozones.ao_zones as az
    _patch_sources(monkeypatch)
    monkeypatch.setattr(az, "opord_control_measures",
                        lambda sid: (_ for _ in ()).throw(AssertionError("읽으면 안 됨")))
    fc = zones_for_situation("s_x", battalion=1)
    assert any(f["properties"]["kind"] == "battalion_sector" for f in fc["features"])
    assert not any("명령서 통제수단" in w or "표기 입력" in w for w in fc["warnings"]), fc["warnings"]


def test_cop_line_falls_back_to_doc_combat_outposts_only(monkeypatch):
    """도면에 전투초 점이 없으면 문서 '전투전초' 중 '전투초 N' 만 — '일반초' 는 전투초선이 아니다."""
    import aozones.blue_placement as bp

    def _pt(name, lng, lat):
        return {"kind": "전투전초", "name": name, "geometry": {"type": "Point", "coordinates": [lng, lat]}}

    doc = [_pt("일반초 1", 128.105, 37.943), _pt("일반초 2", 128.101, 37.891),
           _pt("전투초 1", 128.126, 37.941), _pt("전투초 2", 128.119, 37.888)]
    monkeypatch.setattr(bp, "oplan_drawing_measures", lambda sid: [])
    monkeypatch.setattr(bp, "opord_control_measures", lambda sid: doc)
    monkeypatch.setattr(bp, "_ao_polygon", lambda sid: None)
    assert bp.cop_line_for_situation("s_x")["coordinates"] == [[128.126, 37.941], [128.119, 37.888]]
    # 도면에 전투초가 있으면 도면 것.
    drawn = [{"kind": "전투초", "geometry": {"type": "Point", "coordinates": c}}
             for c in ([128.2, 37.94], [128.2, 37.88])]
    monkeypatch.setattr(bp, "oplan_drawing_measures", lambda sid: drawn)
    assert bp.cop_line_for_situation("s_x")["coordinates"] == [[128.2, 37.94], [128.2, 37.88]]


def test_aoi_params_layer_overrides_seed_ring(monkeypatch):
    """화면 파라미터(ipb_layers 'aoi_params', FP-024 W5)가 기본값을 덮는다 — 여유가 줄면 링도 준다."""
    import aozones.ao_zones as az
    _patch_sources(monkeypatch)
    base = next(f for f in zones_for_situation("s_x")["features"] if f["properties"]["kind"] == "aoi_seed")
    monkeypatch.setattr(az, "_aoi_params", lambda sid: {"company_cover_km": 1.0})
    fc = zones_for_situation("s_x")
    assert fc["params"]["company_cover_km"] == 1.0
    seed = next(f for f in fc["features"] if f["properties"]["kind"] == "aoi_seed")
    assert seed["properties"]["company_cover_km"] == 1.0
    assert seed["properties"]["area_km2"] < base["properties"]["area_km2"]
    # params 를 직접 주면 저장본을 읽지 않는다.
    monkeypatch.setattr(az, "_aoi_params", lambda sid: (_ for _ in ()).throw(AssertionError("읽으면 안 됨")))
    assert zones_for_situation("s_x", params=ZoneParams())["params"]["company_cover_km"] == 2.0


def test_aoi_params_reader_keeps_only_valid_numbers(monkeypatch):
    # (MDMP 이식) DB(get_db) 대신 이식본의 저장소 자리(_layer_data)를 바꿔 끼운다 — 단언은 aetem 그대로.
    import aozones.ao_zones as az

    monkeypatch.setattr(az, "_layer_data", lambda sid, layer: {"interest_km": 12, "company_cover_km": 1.5, "junk": 3})
    assert az._aoi_params("s_x") == {"company_cover_km": 1.5}     # 모르는 키(옛 interest_km 포함)는 버림
    monkeypatch.setattr(az, "_layer_data", lambda sid, layer: (_ for _ in ()).throw(RuntimeError("db down")))
    assert az._aoi_params("s_x") == {}                              # 읽기 실패 = 기본값


# (MDMP 이식) test_zones_endpoint_returns_fc_and_rejects_bad_battalion — 라우터(app.routers.ipb)는 옮기지 않아 뺐다.


def test_params_are_frozen_defaults():
    p = ZoneParams()
    assert (p.deep_km, p.security_km, p.mba_km) == (3.0, 5.0, 3.0)
