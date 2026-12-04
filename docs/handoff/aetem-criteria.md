# aetem 기준값 조사 — 병종별 접근로(궤도 / 도보 / 차륜)

기준 트리: `A = C:/Users/aistudio/Downloads/aetem_adapter-feature-llm` (VERSION 1.0.1, 가장 새롭고 완전). 아래 경로는 모두 A 기준.
- 20261130/pull_1b7f436f(0.9.6)는 terrain_engine 중 `dynamic_aoa.py`·`hybrid_approach.py` 둘뿐이고 A 와 41줄·1줄 차이. 이 두 파일의 상수 정의는 같음.
- 20261109/pull_59526a11(0.9.1)은 `_vendor/`·`road_avenues.py`·`time_front.py`·profiles JSON 이 없는 옛 구조라 A 만 정본으로 봄.
- 한계: 비용면·히트맵을 굽는 생성기(urban_obstacle_v2 · urban_traversability · costmap5)는 지형정보팀 상류 저장소에 있고 aetem 에는 없음. aetem 은 구워진 `cost_{profile}_{tactical}.tif`, `obstacle_heatmap.tif` 등을 읽기만 함. 따라서 임계값이 래스터에 실제로 어떻게 적용됐는지는 확인 못 했고, 아래는 프로파일 JSON·벤더 설정에 적힌 값임.

## 0. 먼저 알아야 할 것
- **한국군 야전교범·교참 인용은 없음.** 지형 기준의 출처는 전부 미군 교범(ATP 2-01.3, ATP 5-0.2-1, ATP 3-21.18, TC 3-97.61, FM 5-33, FM 5-102, FM 90-5, ATP 3-90.1, 적은 ATP 7-100.2)임. "전장정보분석 p.38"(시간지대선 영점) 한 군데만 한글 문헌 표기 (`terrain_engine/spatial/dynamic_aoa.py:939`).
- 교범이 준 값은 **경사 임계, 표 4-2 회랑 폭, 표 D-5 접적 속도, 도보 행군 속도, 식생 장애 기준** 정도임. 나머지는 코드가 스스로 "미검증 기본값 / v0 / 실험값 / [미확인]"이라고 적어 둠.
- `docs/doctrine/`, `docs/architecture/`, 파라미터 카드는 CLAUDE.md:71 등에서 가리키지만 어느 스냅샷에도 들어 있지 않음.

## 1. 통행성(GO / SLOW-GO / NO-GO) — 병종별
이동주체 프로파일 정본 = `app/services/spatial/profiles/*.json` (상류 원문 그대로, `app/services/spatial/_vendor/VENDOR.md`).

| 항목 | tracked 궤도(K-1 기준) | wheeled 차륜(K808) | wheeled_1_25t(K311) | wheeled_2_5t(K511) | pedestrian 도보 |
|---|---|---|---|---|---|
| 제한 경사 soft | 17° (30 %) | 15° | 14° | 12° | 17° |
| 불가 경사 hard | 24° (45 %) | 22° | 20° | 18° | 35° (중간 27°) |
| 절벽(경사 + 기복 30 m) | 24° | 22° | — | — | 24° |
| 차폭 min / comfort (m) | 3.6 / 5.5 | 2.7 / 4.2 | 2.18 / 3.6 | 2.48 / 4.0 | 0.6 / 1.2 |
| 도섭 깊이 (m) | 1.2 | 1.2 | 0.76 | 0.76 | 1.0 |
| 수직 장애 (m) | 1.0 | 0.5 | 0.4 | 0.4 | 0.4 |
| 하드 수계 폭 (m, 이상이면 교량 의존) | 10 | 8 | 6 | 5 | 없음 |
| 연약 습지 벌점 | 0.6 | 0.75 | 0.75 | 0.85 | floor 0.35 |
| 야지 벌점 offroad_penalty | 0.15 | 0.25 | 0.25 | 0.30 | — |

- 위치: tracked.json:17-53, wheeled.json:16-60, wheeled_1_25t.json:36-56, wheeled_2_5t.json:36-56, pedestrian.json:16-43.
- 궤도 경사 출처 (tracked.json:12): "ATP 2-01.3 IPB §3-12 — mounted Restricted 30% (~17°), Severely Restricted 45% (~24°)". 같은 값이 `_vendor/utils/mobility.py:95-96` ("ATP 2-01.3 Table B-2 mounted Restricted 30%" / "Severely Restricted 45%"), `_vendor/utils/config.py:145-147, 274-279` 에도 있음.
- 차륜 경사 (wheeled.json:35): "ATP 2-01.3 mounted 기준. tracked(24°) 대비 hard_slope를 22°로 낮춰 급경사 회피 강화". 즉 15° / 22° 와 트럭 값은 교범 수치가 아니라 aetem 조정값임.
- 도보 경사 (pedestrian.json:31, 38): "TC 3-97.61 Class 1 (soft, sustained) / Class 3 (hard, absolute climbing limit)", "slope thresholds — TC 3-97.61 mountain Class 1/2/3 + ATP 3-21.18". 주의 17° / 곤란 27° / 절대 35°. 참고 문헌 목록은 pedestrian.json:9-15 (ATP 3-21.18, TC 3-97.61, ATTP 3-21.50, ATP 2-01.3, Tobler 1993).
- 도보 하천: 시간장 계산에서 교량 없는 하천 칸은 속도 0 (`terrain_engine/spatial/time_front.py:107-109`). 침투 비용면은 반대로 급경사 35° 초과만 차단하고 소하천은 무시 (`terrain_engine/infil/conceal_cost.py:25, 53`, "도보는 소하천 도섭 가능" :14).
- 히트맵 4분류 경계 (제한도 점수 0~1): GO ≤ 0.25, SLOW-GO 저 ≤ 0.50, SLOW-GO 고 ≤ 0.75, 초과 NO-GO (tracked.json:88-92, config.py:375-377). 주석: "개념 출처: FM 34-130 GO/SLOW-GO/NO-GO, FM 5-33 restricted terrain. 점수 경계값 자체는 미검증 기본값 — 교범은 정량 경계를 제시하지 않음" (config.py:373-374).
- 래스터 코드: `obstacle_heatmap.tif` 1 = go, 2 = slow_low, 3 = slow_high, 4 = no_go (`app/services/region_analysis/ocoka_region_analysis.py:154-155`, "ATP 2-01.3 Table B-2 기반").
- 제한도 가중치: 궤도 경사 0.25 / 피복 0.20 / 야지 0.15 / 근접 0.20 (tracked.json:75-80). 차륜 0.20 / 0.30 / 0.25 / 0.20 (wheeled.json:74-79). 벤더는 "미검증 기본값"이라고 적음 (config.py:255-262).

**토지피복 저항표** (`terrain_engine/spatial/_vendor/utils/landcover.py:133-184`, 환경부 세분류 코드, 0~1, 궤도 기준)
- 도로 154 = 0.0. 시가화 0.2~0.3. 논 0.35~0.4, 밭 0.2~0.3, 과수원 0.35. 산림 311/321/331 = 0.65. 초지 0.1~0.15. 내륙습지 0.65, 갯벌 0.7. 암벽 0.9. 하천·호소·해양 = 1.0 (NO_GO).
- 각 줄 주석에 차륜("장륜") 원값이 병기돼 있음: 산림 0.75, 논 0.5 / 0.6, 내륙습지 0.9, 갯벌 0.95, 해변 0.6 등.
- 머리말 (:126-130): "궤도차량(K-1/K-21/K-200) 기준 보정 … 연약 지반 ×0.7 (궤도 접지압 ~0.87 kg/cm²) … ※ 미검증 기본값 — 상대 순서는 교범 개념 부합, 개별 수치는 접지압 비례 추정".
- 비용 배수표 `DEFAULT_MOBILITY_PENALTY` (:197-250): 산림 1.4 (차륜 1.5), 내륙습지 2.4 (3.0), 갯벌 3.1 (4.0), 암벽 4.0, 소규모 수계(500 m² 미만) 5.0.
- **도보용 피복 저항표는 없음.** 도보는 경사만으로 4구간을 나누고 Tobler 속도를 씀 (pedestrian.json:8 "slope-only 4구간 분류 + Tobler hiking").

**식생(산림)이 차량 장애가 되는 기준** — 교범 근거가 명시된 부분 (tracked.json:117-136)
- "FM 5-102 §4 obstacles — 20~25cm 직경 + 5m 이하 간격 = 전차 장애물", "FM 5-33 §6 vegetation — VRF(0~1) 기반 속도저하".
- 임상도 속성으로 환산: 경급 DMCLS 1 = DBH ≤ 16 cm, 2 = 18~28 cm, 3 = ≥ 30 cm. 소밀도 DNST 1 = 수관 < 40 %, 2 = 40~70 %, 3 = ≥ 71 %.
- 제한도 바닥값(궤도): 중경목 0.30, 대경목 0.55, 중경목 + 밀 0.65, 대경목 + 밀 0.85 (0.75 초과라 NO-GO). 차륜 0.35 / 0.60 / 0.70 / 0.85, 밀 판정 문턱 0.60 (wheeled.json:124-130). 1¼톤 0.40 / 0.65 / 0.75 / 0.90, 2½톤 0.45 / 0.70 / 0.80 / 0.95.

**접근로 비용면 계수** (JSON `aoa`): 제한도 기울기 α / 도로 할인 / 야지 가산
- 궤도 2.5 / 0.15 / 0.10 (tracked.json:112-114). 차륜 2.0 / 0.25 / 0.15 (wheeled.json:106-108). 2½톤 2.0 / 0.28 / 0.18. 도보 1.5 / 0.05 / 0.05 (pedestrian.json:56-58).
- 도보 전용 (pedestrian.json:69-78): 30° 초과 시 비용 ×4, 산림 보너스 0.30, 도로 노출 벌점 0.20.

**비용면 이름과 병종 탭**
- 파일 = `cost_{profile}_{tactical}.tif`. tactical = speed / balance / stealth / defensive / dismounted_infiltration(보병 전용). 없으면 `cost_tracked.tif` 로 폴백 (`dynamic_aoa.py:759-781`).
- IPB 탭 (`frontend/src/pages/planning/IpbDashboard.tsx:174-181`): 기계화 = tracked + speed, 차량 = wheeled + speed, 보병 = pedestrian + speed, 침투로 = pedestrian + dismounted_infiltration, 1¼톤 + 도보, 2½톤 + 도보(하이브리드).
- 2클래스 회랑: 차량 = tracked + speed, 도보 = pedestrian + balance (`dynamic_aoa.py:923-926`).
- 주의: K200 을 `wheeled` 별칭으로 묶음 (wheeled.json:3, mobility.py:352). K-200/K-21 전용 프로파일은 없고 궤도는 K-1 하나로 대표함.
- 도로 폭 필터: 궤도 접근로는 차폭 3.6 m 이상 도로만 씀. 보병은 폭 필터 없음 (`app/services/spatial/mobility_registry.py:42-48`, `dynamic_aoa.py:1206`).

## 2. 기동회랑 · 접근로 기준
- **회랑 폭 (aetem 에 있는 유일한 제대별 표)**: `app/services/coa/echelons.py:43-48`
  "차선 반폭(km) — ATP 2-01.3 Table 4-2 접근로 폭(중대 0.5 / 대대 1.5 / 연대 3km)의 절반. 여단(18)은 표에 없어 연대 값을 승계한다"
  `DEFAULT_HALFWIDTH_KM = {"15": 0.25, "16": 0.75, "17": 1.5, "18": 1.5}`, 제대 미상 0.75.
  - 쓰임: 적 부대를 축선에 귀속시키는 반폭. 장애물 표시 띠 반폭 750 m (`app/services/coa/engagement.py:70`). 협로 문턱 500 m (아래 4). 능선 사슬 회랑 반폭 1.5 km (`app/services/region_analysis/foot_chains.py:68`).
  - **소대·사단 폭은 없음.** 표 4-2 는 교범 스스로 기계화 부대용이라고 함 (`app/config/doctrine_seed/paragraphs/ATP2-01.3.json` ¶4-27 "typical widths of mobility corridors for a mechanized force"). **도보 회랑 폭 기준은 없음.**
- **회랑 → 접근로 묶기**: 지형에서 회랑 폭을 재서 묶는 로직은 없음. 도로망 경로 열거 뒤 "가족"으로 접음.
  - 가족 = 주방어 앞선 통과점이 500 m 안 (`dynamic_aoa.py:1098`). 길이 상한 = 최단 × 2.5 (:1099). 대표 = 가족 최단, 우회비 1.8 초과면 교체 (:1106). 정면 변 반각 60° (:1104).
  - 주석 (:1093-1094): "두 상수는 SME 카드 없는 v0".
  - 지원 병종: `_AO_PROFILES = ("tracked", "pedestrian")` + 하이브리드 트럭 (:1108, :1199-1202). **차륜 단독(wheeled)은 책임지역 열거 대상이 아니고** 점-대-점 래스터 탐색에서만 됨.
  - 다후보(점-대-점): 최대 5개, 겹침 ≤ 60 % (150 m 버퍼), 길이 ≤ 후보1 × 1.5, 경계 300 m 안 비율 ≤ 30 % (:409-417). 주석: "교리 수치가 아니라 탐색 조정값이다" (:408).
  - 같은 회랑 판정: 서로 표본의 80 % 이상이 150 m 안 (`app/services/coa/candidates.py:62-69`).
- **주 / 보조**: 폭이나 제대가 아니라 순위로 정함. 최단 가족(family 1) = main, 나머지 = supporting (`dynamic_aoa.py:1250`). 적 → 아군 다회랑은 "cost 최저 회랑을 주타격 방향(main), 나머지를 보조타격 방향(supporting)" (`dynamic_aoa.py:10`).
- **침투로**: 별도 탭(infil). 도보 은폐 비용면 = 1 + 6 × (1 − suit), suit = 0.75 은폐 + 0.10 엄폐 + 0.15 사각, 35° 초과 차단 (`terrain_engine/infil/conceal_cost.py:25-53`). **단, 이 면은 핵심지형 사슬(kt_infiltration) 전용이라 `/approach/dynamic` 에서 고를 수 없다.** 침투로 탭과 우리 문제지가 실제로 부르는 것은 `pedestrian` + `dismounted_infiltration` 비용 래스터(`cost_pedestrian_dismounted_infiltration.tif`)이고 aetem 이 적은 가중치는 0.05 / 0.14 / 0.05 / 0.76(은폐 0.76)이다 (`app/routers/ocoka_region.py:449-452`, `frontend/src/pages/planning/IpbDashboard.tsx:167`). 문제지의 침투로 기준 줄은 이 값만 쓴다 (2026-12-03 검수에서 바로잡음).
- 보병 도로 우선: 도로 10 m 안 칸 비용 × 0.3, 도보 후보의 도로 이용 비율 ≥ 70 % (`terrain_engine/spatial/road_pref.py:24-27`).
- **접근로가 수용하는 제대 판정: 없음.** 접근로 폭으로 "대대급 / 연대급 접근로"를 정하는 코드가 없음. `road_min_width_m`(도로 최소 폭)만 속성으로 실림.
- 정면 · 종심 (지형 기준이 아니라 배치 기준):
  - 전개 정면 반폭 `{"15": 1.1, "16": 2.25, "17": 4.5, "18": 4.5}` km — "ATP 7-100.2 ¶7-40 의 방어 정면(전방연대 8~10km, 전방대대는 그 절반)을 공격 전개에 준용한 v0 — 공격 정면 수치는 코퍼스에 없다" (`app/services/coa/scene.py:143-148`).
  - 아군 방어: 소대 정면 400 m, 분대 100 m, 중대 정면 1,500 m, 중대 종심 1,000 m — 전부 "[미확인] 구판 FM 3-21.8(2007)·FM 7-10 통념값" (`app/services/coa/defense_plan.py:75-82`).
  - 대대 배치: 예비 2.0 km, 화기 2.5 km, CP 3.5 km — "ATP 3-21.20 계열 … 조정가능 기본값" (`app/services/opord/blue_placement.py:47-54`).
  - 구역 깊이: 적지종심 3 km, 경계 5 km, 주방어 3 km — "방기선 위원 … 대대 방어작전 지역 구분", "전부 v0 파라미터" (`app/services/infra/zone_params.py:5, 20-24`).
  - 적 제대 이격: 1제대 1.0, 2제대 3.0, 지휘소 4.5, 포병 6.0 km — "교리 미근거 v0" (`app/services/coa/echelons.py:33-41`).

## 3. 이동 속도
- **무저항(지형) 속도** (`_vendor/utils/mobility.py:52-58`, `terrain_engine/spatial/time_front.py:33-37`)
  - 궤도 최대 12.5 m/s (45 km/h), 최소 2.5 m/s (9 km/h). 주석: "K-1 전차 도로 지속속도 ~45km/h = 12.5 m/s, 제한 ~9km/h = 2.5 m/s 기준".
  - 차륜 8.3 / 1.0 m/s. 1¼톤 7.5 / 1.0, 2½톤 6.0 / 0.8. 도보 1.4 / 0.3 m/s.
  - 도로 지속속도(도로 접근로 시간 = 길이 ÷ 이 값): 궤도 45, 차륜 35, 1¼톤 45, 2½톤 38, 도보 4.0 km/h (각 JSON `sustained_speed_kph`, `mobility_registry.py:51-56`).
  - 도보 출처 (pedestrian.json:10): "ATP 3-21.18 Foot Marches (Apr 2022) — sustained 4 km/h, max 5 km/h". 궤도 출처는 K-1 제원 (tracked.json:13, 108 "on-road 45km/h, off-road 30km/h"). 차륜은 K808 / K200 제원 (wheeled.json:11-12).
  - 칸 속도식: 차량 = min + (max − min) × (1 − 제한도), 도로 칸은 max, 결측은 0 (time_front.py:125-139). 도보 = Tobler 등방 근사 × 1.4 m/s (time_front.py:106).
  - 차륜 한계: 차륜·트럭 속도장은 **궤도 기동제한도 래스터를 그대로** 보간한 근사임 (time_front.py:128-130 "이동주체별 기동제한도 래스터는 아직 지역 세트에 없다").
  - time_front.py:35 는 "교범 재보정은 별건(이번 범위 밖)"이라고 적음.
- **접적 진출속도** — 교범 표를 그대로 옮긴 유일한 속도표: `app/services/doctrine/advance_rates.py:1, 29, 35-72` "ATP 5-0.2-1 표 D-5 Brigade and below opposed rates of advance … 표 D-5(p.219) 전사".
  - 키 = (전투력비 행 1~6, prepared | hasty, open | restricted | severely_restricted) → (승차, 도보) km/h.
  - 예 3:1 prepared: open 1.2 / 0.7, restricted 0.75 / 0.5, severely 0.5 / 0.3. 3:1 hasty: 2.0 / 1.2, 1.3 / 0.9, 0.8 / 0.5. 6:1 hasty open 3.0 / 1.7. 1:1 prepared severely 0.15 / 0.1.
  - 야간 × 0.5 (각주 1). 행은 내림. 1:1 미만은 속도를 만들지 않음. 기본 준비도는 prepared (:21-23, :76-79, :113-115).
  - 지형 3분류: NO-GO 면적 비율 ≥ 0.60 severely, ≥ 0.35 restricted, 미만 open (`app/services/terrain/terrain_classifier.py:33-37`). 인제 실측 분포로 정한 값이고 교범 수치가 아님.
  - 시간지대선 기본 속도 기준은 opposed (`app/routers/ocoka_dynamic.py:741`). 하이브리드는 하차점까지 트럭 지속속도, 그 뒤 도보 (`app/services/time_phase/spec.py:78-80, 97-102`).

## 4. 병목 · 애로, 핵심지형 등급
- **애로** (`app/services/region_analysis/defiles.py:5, 46-60`): "폭 = 통로를 이루는 지형지물 사이 거리(ATP 2-01.3 ¶4-27, 표 4-2 중대 통로 500 m), 우회 가능하면 핵심지형 아님(ATP 3-90.1 ¶B-59), 교량 통제 = 접근로 통제(¶4-29)".
  - 협로: 폭 < 500 m 가 300 m 이상 이어지고, 최협 폭 ≤ 앞뒤 2 km 폭 중앙값 × 0.6. 벽 = 표본보다 50 m 이상 높은 지형 또는 하천. 횡단선 한쪽 750 m.
  - 교량: 좌우 25 m 안 양쪽 모두 하천. 고갯목: 앞뒤 1 km 최저점보다 30 m 이상 높고 양쪽에 벽. 우회로 탐색 2 km.
  - 점수 = 0.5 × (1 − 폭 / 500) + 0.3 × (길이 / 1,000 m). 우회 가중치는 0 (미결) (:35-39).
- 벤더 병목(차량 통과 폭 수준): 통로 폭 기준 = comfort 폭 × 2.0 (궤도 11 m), 압박 반경 50 m, 가중 좁음 0.40 / 압박 0.35 / 횡단 0.25, 효과 폭 궤도 8 m · 차륜 6 m (tracked.json:63-71, config.py:288-293 "미검증 기본값"). aetem 은 이 원천을 "전술적 애로 근거가 없어" defiles.py 로 바꿨음 (defiles.py:3-4).
- 기갑 살상지대 후보 (`terrain_engine/infil/tank_hunter.py:42-57`): 협곡 = 양쪽 150 m 가 40 m 이상 높음, 급커브 60°, 오르막 12 %, RPG 사거리 400~1,000 m. 가중 병목 · 교량 3.0, 협곡 2.5, 급커브 1.5, 오르막 1.0.
- **핵심지형 등급 — 현행(접근로 감제)** (`app/services/region_analysis/key_terrain_avenue.py:12-19, 62-82`)
  - 1 = "다중·유일 접근로 감제": 유의 감제(≥ 0.3 km) 접근로 2개 이상, 또는 접근로가 하나뿐일 때 그 하나 (ATP 3-90.1 ¶B-59).
  - 2 = "접근로 감제(점령)": 유의 접근로 1개. 3 = "접근로 감제(관측)": 감제는 있으나 유의 접근로 0.
  - 조건: 사계 2,000 m, 비고 ≥ 60 m, 상한 24개, 관측자 · 표적 높이 +2 m. "교범 수치 없음 [미확인]" (:63).
  - 프론트 `KT_GRADES` 도 같은 3단계 (`frontend/src/lib/ipb/keyTerrain.ts:25-27`). "결정적"은 지형 계산 등급에서 뺐음 (운용자 몫).
  - **4등급은 정의가 없음.** `app/services/advisor/llm_advisor.py:1317` 주석 "1=결정적 … 4=보통"만 남아 있음. Important / Minor 영문 라벨 표도 없음.
- 옛 방식(분기점 감제): 1 결정적(유일 감제), 2 중요(점령), 3 관측(화력통제) (`ocoka_region_analysis.py:484`).

## 5. 관측(O) · 은폐(C) 4분류
- 라벨만 있음 (`app/services/region_analysis/region_rasters.py:129-140`)
  - O `visibility_heatmap.tif`: 1 완전가시, 2 부분가시, 3 부분차폐, 4 완전사각.
  - C `concealment_heatmap.tif`: 1 완전은폐, 2 부분은폐, 3 취약은폐, 4 비은폐.
  - Ob `obstacle_heatmap.tif`: GO / SLOW-GO 저 / SLOW-GO 고 / NO-GO.
- 분류 임계: 관측은 벤더 설정에 절대 임계 0.75 (1 / 2 경계), 0.5 (2 / 3 경계), 최대 관측거리 3,000 m, 관측자 1.7 m 만 있음 (config.py:173-192). **은폐 4분류의 경계값은 aetem 에 없음** (상류 생성기 소관).
- 산림 은폐 가중: 밀도 0.45 / 영급 0.20 / 경급 0.15 / 임상 0.20 (landcover.py:309-314). 출처 주석 (:285-307): "FM 5-33 Ch.4 Vegetation · ATP 2-01.3 Table B-3 (수관밀도 >50% = 엄폐 Good, <50% = Fair) · FM 90-5 Ch.2". 영급은 "출처 미상"이라고 적혀 있음.
- 불일치: `conceal_cost.py:42` 는 concealment_heatmap 을 "1..4 (高 = 은폐 좋음)"으로 읽고, region_rasters.py:133 은 "1 완전은폐 → 4 비은폐"로 적음. 방향이 반대라 그대로 따르면 안 되고 확인이 필요함.
- 접근로 평가표의 관측 · 은엄폐 · 장애물 등급(○ △ ×)은 절대 기준이 아니라 접근로 간 상대 순위임 (`frontend/src/lib/ipb/aoaAutoGrades.ts:3, 16-19`, 편차 임계는 "근거 없는 실험값").

## 6. 지형분석이 따르는 교범을 밝힌 문서
- 통합 선언 문서는 없음. CLAUDE.md 에는 교범 이름이 없고 docs 진입점만 안내함 (CLAUDE.md:71).
- 코드 주석으로 흩어진 출처: ATP 2-01.3 (Table B-2 경사, Table B-3 식생 엄폐, 표 4-2 회랑 폭, ¶4-22~4-27 · ¶4-44~4-46), ATP 5-0.2-1 표 D-5, ATP 3-21.18, TC 3-97.61, ATTP 3-21.50, FM 5-33, FM 5-102, FM 90-5, ATP 3-90.1 ¶B-55 · ¶B-59, ATP 3-21.50 ¶1-27 (산악 = 500 m 넘게 솟음, `ocoka_region_analysis.py:206-209`), ATP 7-100.2.
- 교범 원문 시드: `app/config/doctrine_seed/paragraphs/` — ATP2-01.3, ATP3-21.10, ATP3-21.20, ATP3-21.50, ATP3-21.8, ATP3-90.1, ATP7-100.2, FM3-0ko, FM3-90. 표 4-2 · 표 B-2 본문은 시드에 없고 문단만 있음.

## 7. aetem 에 기준이 없는 것 (따를 수 없음)
1. 도보(보병) 회랑 폭, 소대 · 사단 회랑 폭. 표 4-2 의 중대 0.5 / 대대 1.5 / 연대 3 km 뿐이고 기계화용임.
2. 접근로가 수용하는 제대를 판정하는 규칙. 회랑 폭을 지형에서 재는 로직도 없음.
3. 차륜 단독의 책임지역 관통 접근로 열거와 차륜 전용 기동제한도 래스터. 차륜은 궤도 래스터 근사임.
4. 도보용 토지피복 저항표, 도보 GO / SLOW-GO / NO-GO 점수 경계. 경사 17° / 27° / 35° 와 Tobler 뿐임.
5. K-21 · K-200 별도 궤도 프로파일.
6. GO / SLOW-GO / NO-GO 점수 경계 0.25 / 0.50 / 0.75 의 교범 근거 (코드가 미검증이라고 명시).
7. 은폐 4분류 경계값, 핵심지형 4등급 정의.
8. 주 / 보조 접근로의 교리 기준. 최단 · 최저비용 순위일 뿐임.
9. 한국군 교범 인용 전부.
