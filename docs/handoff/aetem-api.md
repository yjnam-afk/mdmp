## aetem 지형분석 카드 백엔드 API — 실측 결과 (http://10.0.120.22:8000, 2026-12-03)

**결론: 폴리곤만으로 aetem 지형 카드의 대부분을 재현할 수 있다.** `situation_id` 는 형식 검사(`^[A-Za-z0-9_-]{1,64}$`)만 하고 존재 여부는 확인하지 않아, 가짜 id(`mdmp_probe`)로 `/ocoka/terrain-facts` 와 `/ocoka/observation` 이 200 으로 돈다. 못 쓰는 것은 `/ocoka/key-terrain` 하나다.

조건과 한계:
- 인증 없이 호출됐고 경로에 `/api` 접두사가 없다.
- `/openapi.json`, `/docs`, `/redoc` 은 SPA HTML 을 돌려줘서 라우트 목록은 못 얻었다. 경로는 소스와 직접 호출로 확인했다.
- 라우터 소스는 20261109 사본에 없고 `C:/Users/aistudio/Downloads/aetem_backup_20261117/pull_4d299b70/app/routers/ocoka_region.py` 에 있다. 클라이언트는 `C:/Users/aistudio/Downloads/aetem_backup_20261109/pull_59526a11/frontend/src/api/ocoka.ts`.
- 시험 폴리곤은 두 개다: 작은 것(과제 지시의 ring, 약 12 km²)과 큰 것(128.30~128.50 / 37.55~37.70, 약 230 km²).

### 쓸 수 있는 엔드포인트

**1. POST `/ocoka/analyze-region`** — 폴리곤만 필요. 0.09 s(작은 것, 31 KB), 0.45 s(큰 것 226 KB, 래스터 포함 시 1.4 MB).

요청: `{"polygon":{"type":"Polygon","coordinates":[ring]},"include_features":true,"include_rasters":true}`

응답 키: `letters, labels, values, thresholds{red:0.33,yellow:0.66}, bbox, features{key_terrain,ops,bottleneck,approach}`. `include_rasters` 면 `axes, dem, cost, layers{O,C,Ob,A}` 가 더 온다.

```json
"values":{"O":{"score":0.853,"label":"관측","components":["non_visible_frac"]},
 "C":{"score":0.273,"label":"은폐·엄폐"},
 "K":{"score":1.0,"label":"중요지형/지물","raw":{"kt_grade_sum":23.0,"kt_count":6,"ops_count":4,"bn_count":22}},
 "Ob":{"score":0.342,"label":"장애물"},"A":{"score":0.019,"label":"접근로"}}
"axes":{"axes":["AX_NORTH_TK"],"labels":{"AX_NORTH_TK":"북측 기갑 축"},"values":{"AX_NORTH_TK":{"O":{"score":1.0},"C":{"score":0.139}}}}
```

`layers[X]` = `{png(data URL), bounds{lng_min,lng_max,lat_min,lat_max}, legend[{color,label}], kind, source, width_px, height_px}`. 범례:
- O: 완전가시 / 부분가시 / 부분차폐 / 완전사각
- C: 완전은폐 / 부분은폐 / 취약은폐 / 비은폐
- Ob: GO / SLOW-GO 저 / SLOW-GO 고 / NO-GO
- A: 밀도 낮음 / 밀도 높음

`dem` 에는 `elev_min_m`, `elev_max_m`, `width_m` 이 있다(작은 폴리곤 534.7~789.9 m). `dem.png` 0.44 MB, `cost.png` 0.8 MB.

**feature properties (실제 값)**

- `key_terrain` (Point): 고도 속성은 없고 `name` 은 일부에만 있다. 작은 폴리곤에서는 0개, 큰 폴리곤에서 6개.
```json
{"kt_id":2,"obs":1,"fire":1,"ctrl":0,"obst":0,"pass_cnt":2,"grade":3,"grd_label":"Important","comp_score":0.3855,"reason":"관측우세, 사격우세","name":"691고지"}
{"kt_id":4,"obs":0,"fire":0,"ctrl":1,"obst":0,"pass_cnt":1,"grade":4,"grd_label":"Minor","comp_score":0.125,"reason":"접근로 통제"}
```
- `ops` (Point, 관측소 후보): 이름과 고도가 없다. 큰 폴리곤에서 4개.
```json
{"op_id":"OP_000","sel_score":1.0,"candidate_":"dem_peak"}
{"op_id":"OP_002","sel_score":0.98,"candidate_":"elevated_near_route"}
```
- `bottleneck` (Point, 애로지역): shapefile 식 10자 잘린 키 약 45개. 쓸 만한 것은 `candidat_1`(road | structure | terrain), `dominant_c`, `reason_tex`, `score_tota`, `min_width_`, `mean_width`, `bridge_fla`, `narrow_roa`, `valley_fla`, `ridge_pass`, `detour_rat`, `confidence`. 큰 폴리곤 22개 중 `dominant_c` 분포: ROAD_BILATERAL_SQUEEZE 6, STRUCTURE_CONFINED 6, DETOUR_PARTIAL_DISCONNECT 3, STRUCTURE_BILATERAL_SQUEEZE 3, VALLEY_RIDGE_PASS 3, STRUCTURE_MULTI_SIDE 1.
```json
{"candidate_":"BN_0000","candidat_1":"structure","min_width_":10.0,"mean_width":19.58,"score_tota":0.4797,"dominant_c":"DETOUR_PARTIAL_DISCONNECT","reason_tex":"차단 시 2개 경로 단절(우회비 2.0배) — 연결성 심각 저하","confidence":0.69}
```
- `approach` (LineString, 약 2,500점): 폴리곤과 무관하게 미리 계산된 지역 고정 경로를 잘라 준 것이다(두 폴리곤에서 `start_x`/`end_x` 가 같다). 이름은 없다.
```json
{"route_id":"R00000","route_clas":"primary","corridor_r":1,"path_lengt":14.529,"travel_tim":0.33,"vehicle_sp":45.0,"mean_restr":0.2873,"riqs":0.4818,"riqs_nogo":0.08}
{"route_id":"R00001","route_clas":"secondary","corridor_r":2,"path_lengt":14.686,"travel_tim":0.33,"riqs":0.4941}
```

**2. POST `/ocoka/terrain-facts`** — aetem 카드의 요약 문장과 O/C/Ob 표. 가짜 `situation_id` 로 동작한다. 0.08 s(ops·routes 없음), 2.3 s(OP 4개 + 접근로 2개, 230 km²).

요청: `{"situation_id":"mdmp_probe","polygon":{…},"ops":[{"side":"blue","point":[lng,lat],"name":null}],"routes":[{"label":"접근로 1","coords":[[lng,lat],…]}],"polygon_label":"작전지역"}`

응답: `{O:[row], C:[row], Ob:[row], summary:{O:[str],C:[str],Ob:[str]}}`, row = `{label,value,note,pending}`.

analyze-region 의 `ops` 좌표와 `approach` 선(200점으로 솎음)을 그대로 넣은 결과:
```json
"O":[{"label":"아군 관측소","value":"OP 1(752m) · 691고지(669m) · OP 3(670m)","note":null,"pending":false},
     {"label":"접근로 1 사각 구간","value":"2.6 km (산주골~691고지)","note":null,"pending":false}, …]
"C":[{"label":"접근로 1 은폐 구간 / 노출 구간","value":"2.2 km / 11.9 km"},{"label":"접근로 1 최장 노출 구간","value":"5.5 km (수리봉골~둔지골)"}]
"Ob":[{"label":"접근로 1 하천 도하","value":"2회"},{"label":"궤도 통행불가 면적","value":"165 km² / 작전지역 230 km²"}]
"summary":{"O":["접근로 2개 중 사각 구간 최장은 접근로 2 3.7 km (삼구골~690고지). 관측 구간 접근로 1 4.8 km / 접근로 2 6.0 km.","적 관측 아래 아군 진지 없음."],
 "C":["노출 구간 접근로 1 11.9 km / 접근로 2 12.2 km, 최장 노출 접근로 1 5.5 km (수리봉골~둔지골)."],
 "Ob":["하천 도하 3회, 고개 통과 없음.","궤도 통행불가 165 / 작전지역 230 km², 이동장애물 0건 · 도로 차단 0건."]}
```
- O 행 전체: 아군 관측소, 적 관측소, 접근로별 관측 구간·사각 구간·화력우세/경합 구간, 적 관측 아래 아군 진지.
- OP 이름과 해발은 서버가 최근접 봉우리 지명으로 채운다.
- `ops`·`routes` 가 비면 해당 행은 `pending:true` 또는 `note:"관측소(OP) 미배치"` 이고, summary 는 "접근로 분석 후 요약이 나옵니다." 가 된다. 이때도 "궤도 통행불가 면적" 은 나온다.
- "이동장애물·도로 차단" 과 "적 관측 아래 아군 진지" 는 aetem 상황 DB 를 읽으므로 우리에겐 늘 0건 / 없음이다. 숨기는 편이 낫다.

**3. POST `/ocoka/observation`** — 관측·사계 뷰셰드(O 하위 보기). 가짜 `situation_id` 와 `observers` 가 필요하다. 0.16 s(12 km², 60×57 px), 2.2 s(230 km², 302×287 px, 26 KB).

요청: `{"situation_id":"mdmp_probe","polygon":{…},"observers":[{"side":"blue","point":[lng,lat]},{"side":"red","point":[…]}]}`

응답: `O`, `O_red`, `A` 는 analyze-region 의 layer 와 같은 모양이다.
```json
{"o_score":0.1428,"o_red_score":0.066,"a_score":0.0459,
 "O":{"legend":[{"color":"rgb(37,99,235)","label":"아군 관측"}],"kind":"coverage","source":"viewshed(DEM)"},
 "A":{"legend":[{"label":"아군우세"},{"label":"경합"},{"label":"적우세"}]},
 "meta":{"n_obs_blue":3,"n_obs_red":1,"target_m":60.0,"rows":287,"cols":302}}
```
- `O_red` 범례는 "적 관측"(rgb(220,70,50)).
- 사거리는 서버 상수다: 관측 8 km, 사계 3 km.
- `observers` 를 빼면 422 "아군(blue) 부대 배치가 없습니다" 가 난다(aetem DB 의 `ipb_units` 를 찾는다).

**4. POST `/ocoka/approach/dynamic`** — 상황 없이 점 대 점 접근로. 약 2 s, 69 KB.

요청: `{"profile":"tracked","tactical":null,"n_divisions":5,"origin":{"lng":128.3354,"lat":37.5860},"destination":{"lng":128.4551,"lat":37.5939}}`

응답: FeatureCollection + `meta{engine:"pathfinding4",cost_profile,snap_m:14}`.
```json
{"kind":"approach","profile":"tracked","total_cost":224.3,"length_km":17.67,"travel_time_h":0.4}
{"kind":"phase_line_point","label":"H+0.4","hour":0.4,"dist_3d_m":17925.5}
```
자료 밖 좌표를 주면 200 에 `{"ok":false,"reason":"out_of_bounds"}` 가 온다. 내가 처음 넣은 (128.36,37.69)→(128.40,37.57) 이 그랬다.

**5. GET `/ocoka/profiles`** — 0.14 s. `{"profiles":[{"value":"pedestrian","label":"pedestrian (보병)"},{"value":"wheeled",…},{"value":"wheeled_1_25t",…},{"value":"wheeled_2_5t",…},{"value":"tracked","label":"tracked (장갑)"}]}`

### 못 쓰는 엔드포인트

- **POST `/ocoka/key-terrain`** `{situation_id}`: 책임지역·관심지역 링과 저장된 접근로를 aetem DB 에서 읽는다. 가짜 id 로는 200 이지만 `features:[]` 에 `warnings:["책임지역(파생 대대 면)이 없음","관심지역 링이 없음",…]` 이다. 접근로 감제 고지(`covers`, `prominence_m`, `longest_km`)는 얻을 수 없으니 analyze-region 의 `features.key_terrain` 으로 대신한다.
- 호출하지 않고 소스로만 판단한 것: `/ocoka/foot-chains`, `/ocoka/approach/enumerate-ao`, `/ocoka/approach/enemy-to-friendly`(od 미지정 시), `/ocoka/approach/hybrid`, `/ocoka/approach-narrative`. 모두 aetem 상황의 구역·배치·저장 레이어를 읽거나 LLM 서술용이다.

### 우리 화면에 쓰는 순서 (폴리곤만)

1. analyze-region(`include_rasters:true`)으로 5요소 점수, 히트맵 4종과 범례, 핵심지형·관측소 후보·애로지역·접근로 목록을 받는다.
2. 그 `ops` 좌표와 `approach` 선을 terrain-facts 에 넣어 요약 문장과 O/C/Ob 표를 받는다.
3. 같은 `ops` 를 observation 에 넣어 관측·사계 뷰셰드를 받는다.

전체 3~5 s 다. 주의할 점:
- 12 km² 정도의 작은 작전지역에서는 `key_terrain` 과 `ops` 가 0개였다. OP 가 없으면 O 표가 빈다. 폴리곤을 넓혀 분석하거나 교관이 OP 를 찍게 해야 한다.
- analyze-region 의 `ops` 에는 아군·적 구분이 없다. 위 시험에서는 임의로 3개를 blue, 1개를 red 로 넣었다.
- 현재 프록시 `C:/Users/aistudio/Downloads/MDMP_tablet_UX_standalone/app/server/src/map/aetem.js` 는 analyze-region 하나만 연결돼 있고 `dem`·`cost`·`axes` 를 버린다. terrain-facts 와 observation 프록시를 추가해야 한다.

탐침 스크립트와 원본 응답 JSON 은 `C:/Users/aistudio/AppData/Local/Temp/claude/72a3bb5129d2dc3a/d0e3240b-e2a0-4179-a421-4c7cfa3b41ef/scratchpad/probe/` 에 있다(`region_big.json`, `region_r.json`, `facts_full.json`, `obs_big.json`, `dyn2.json` 등). 저장소는 건드리지 않았다.