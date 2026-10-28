export type LonLat = [number, number]

export type DecorMotif = 'slash_iii' | 'slash_ii' | 'slash_i' | 'zigzag' | 'barbs' | 'obstacle'

export type LabelAnchor = 'start' | 'mid' | 'end' | 'center'

export interface ShapeStyle {
  stroke?: string
  stroke_width?: number
  // 점 표지(1점 프리셋: 협조점·전단점·전투초·검문소 …) 크기 배율(0.5~3, 기본 1). 줌 배율 위에
  // 곱해지고 도형에 저장돼 재열람·타인 화면에서도 같다(운용자 요청 2026-09-03 "협조점 크기 조절").
  size?: number
  stroke_dasharray?: string | null
  outline?: string | null   // casing colour drawn under the line; null/absent = off
  fill?: string | null
  fill_opacity?: number
  motif?: DecorMotif | null
  // Stroke opacity for MapLibre-native line layers. Used to bake a plan layer's
  // opacity into draped geometry (see lib/overlay/layers.ts). 1/absent = opaque.
  line_opacity?: number
  // 도형 하나를 통째로 흐리게 하는 값(0.2~1, 기본 1). 그룹 옆칸의 '불투명도 %' 가 식구
  // 전원에게 이 값을 심는다 — 그룹은 도형의 `group` 필드 하나로만 표현되므로 흐림도
  // 도형이 들고 있어야 저장본(permissive overlays JSONB)에 그대로 실려 재열람·타인
  // 화면에서도 같다. 계획 레이어의 opacity 와는 곱해진다(layers.visibleGroups).
  opacity?: number
}

// A named "plan" grouping (e.g. 화력계획). Shapes reference it by id via
// ShapeBase.layer; the editor/players toggle visibility & opacity per layer.
export interface PlanLayer {
  id: string
  name: string
  visible: boolean
  opacity: number   // 0..1
  color?: string
  // 판독 명령서 통제수단 중 이 시트(작전투명도)가 맡은 것의 이름(FP-046) — 깔기·되쓰기가 채운다.
  // 여기 있는데 도형이 없으면 운용자가 도면에서 지운 것으로 보고 문서에서도 뺀다. 다시 깔지도 않는다.
  cm_owned?: string[]
  // 지도 그림 부호 깔기(FP-078 W4)가 이 시트에 깐 부호 key. 여기 있는데 도형이 없으면 운용자가 지운 것 — 다시 깔지 않는다.
  dg_owned?: string[]
}

export interface LineMarker {
  id: string
  t: number              // normalized arc-length fraction (0..1) along the line
  echelon: string
  leftLabel?: string
  rightLabel?: string
}

export interface ShapeLabel {
  text: string
  anchor?: LabelAnchor
  offset?: [number, number]
  font?: string
  color?: string
  background?: string | null
}

// 커스텀 부호의 revision 고정(과거 보존, Phase 2 단계 7) — 서버가 저장 시 스탬프.
// (code, version)은 배포 독립 식별자 — 옛 지도는 옛 revision spec 으로 렌더.
export interface SpecRev {
  code: string
  version: number
}

export type PresetId =
  | 'obj'
  | 'ea'
  | 'fire_mark'
  | 'combat_outpost'
  | 'nai'
  | 'tai'
  | 'aa'
  | 'checkpoint'
  | 'strongpoint'
  | 'frl'
  | 'dp'
  | 'decisive_point'
  | 'nfa'
  | 'pl'
  | 'linear_target'
  | 'rect_target'
  | 'circular_target'
  | 'trp'
  | 'feba'
  | 'route'
  | 'aoa'
  | 'avoap'
  | 'main_attack'
  | 'op'
  | 'bp'
  | 'gop'
  | 'cop'
  | 'feba_pt'
  | 'obstacle_zone'
  | 'move_block'
  | 'infil'
  | 'contain'
  | 'fix'
  | 'encirclement'   // 포위(2525D 25 15 18) — 중심 + 반지름 끝
  | 'destroy'        // 섬멸(2525D 25 34 09) — 중심 + 팔 끝
  // 장애물(FP-038 W0a) — 여단 장애물운용투명도를 편집기에 따라 그리는 부호. 속성은 shape.props.
  | 'minefield'        // 지뢰지대 — 다각형
  | 'obstacle_lane'    // 통로 — 2점(1번 → 2번 = 통과 방향)
  | 'remote_munition'  // 원격운용통제탄 지대 — 선 위 톱니 점 연쇄
  | 'obstacle_group'   // 장애물군 — 효과 부호(첫 점 → 끝 점 = 적 진행 방향)
  | 'at_ditch'         // 대전차호 — 선 + 톱니 삼각형 열
  | 'wire'             // 철조망 — 장식선 'obstacle' 모티프
  | 'mine'             // 지뢰 — 1점 부호
  | 'bridge'           // 교량 — 1점 부호(가로 고정)

// 장애물 프리셋 속성(FP-038 W0a). preset_id 별로 쓰는 칸만 싣는다 — 백엔드(여단 틀 파서)가 같은
// 이름을 읽는다. 라벨(3-1 등)은 여기가 아니라 도형 이름(shape.label.text)이다.
export type MineType = 'at' | 'ap' | 'mixed' | 'scatterable'
export type LaneStatus = 'open' | 'closed'
export type ObstacleEffect = 'turn' | 'fix' | 'block' | 'disrupt'
export type ObstacleOwner = 'brigade' | 'battalion'
export interface ObstacleProps {
  mine_type?: MineType          // minefield (기본 mixed)
  status?: LaneStatus           // obstacle_lane (기본 open)
  spacing_m?: number            // remote_munition 톱니 점 간격 m (기본 150)
  effect?: ObstacleEffect       // obstacle_group (기본 block)
  owner?: ObstacleOwner         // obstacle_group (기본 brigade)
}

// Shared fields across all shape variants
interface ShapeBase {
  id: string
  points: LonLat[]
  style?: ShapeStyle
  // Id of the PlanLayer this shape belongs to. Absent = treated as the default
  // layer on load (see lib/overlay/layers.ts reconcileLayers).
  layer?: string
  // Id of the move-group this shape belongs to (부대 그룹화). Shapes sharing a group
  // id select and move together; selecting any member selects the whole group.
  // Orthogonal to `layer` (visibility) — a shape can be in both. Absent = ungrouped.
  // Rides the permissive overlays JSONB verbatim like `layer` (no backend change).
  group?: string
  // 그룹 이름(운용자가 고친 명칭). 그룹은 `group` 필드 하나로만 표현되므로 이름도 식구
  // 전원이 같은 값을 들고 있어야 저장본에 실려 재열람·타인 화면에서도 같다(불투명도와
  // 같은 규칙 — groups.ts). 없으면 만든 순서로 매기는 '그룹 N'.
  group_name?: string
  // 도형 하나만 감춘다(레이어 옆칸의 눈). 레이어 숨김과 같은 규칙으로 그리기·클릭·마퀴에서
  // 빠진다. `layer`·`group` 과 같이 permissive overlays JSONB 에 그대로 실린다.
  hidden?: boolean
  // 오브젝트 고정 — 고르는 것은 되지만 옮기거나 정점을 고칠 수 없다(목업 오른쪽 단추 메뉴).
  // `hidden` 과 같이 permissive overlays JSONB 에 그대로 실린다.
  locked?: boolean
  // 문서 통제수단에서 만들어진 도형의 출처(명칭·종류). 왕복(도형 → 통제수단) 복원 키이며
  // **렌더에는 쓰지 않는다**. 없으면 '운용자가 직접 그린 도형' — 종전 규칙(라벨 + 아는
  // 프리셋)으로만 판정한다. 가는 길(controlMeasuresToShapes)이 미매칭 종류를 중립
  // 프리셋(checkpoint·aa)으로 떨구면서 종류를 지우는데, 그걸 오는 길에서 되찾을 방법이
  // 없어 12건이 좌표표 추출·중복 제거에서 통째로 빠졌다. 설계는
  // docs/architecture/control_measure_roundtrip.md.
  // `layer`·`group` 과 같이 permissive overlays JSONB 에 그대로 실린다(백엔드 변경 없음).
  cm_src?: { name: string; kind: string }
  // 판독 명령서 지도 그림 부호에서 깐 부대 도형의 출처(FP-078 W4) — key = 쪽·색·칩 차례('p14-r3'). 다시 깔기가 이 표식으로
  // 같은 부호를 알아본다(운용자가 옮겨도 덮지 않는다). 통제수단 왕복(cm_src)과 섞이지 않게 따로 둔다. 렌더에는 쓰지 않는다.
  dg_src?: { key: string; page: number }
  // MDMP port: 메모 핀 번호(도면마다 1, 2, 3…) — 'label' 도형에만 붙는다. 번호 동그라미 + 내용으로 그려지고
  // (render.ts drawMemoPin), 채점 화면·결과 화면이 「핀 n: 내용」으로 늘어놓는다(memoPins.ts).
  pin?: number
}

// Discriminated union — TypeScript enforces preset_id for 'preset' shapes
// and a required label for 'label' shapes.
// width_m: aoa/avoap band full width in meters (user-set). Absent = legacy
// stroke_width-derived width, so saved shapes render unchanged.
export type OverlayShape =
  // oobId·sidc(bp 전용, FP-038 W15): 소대 모드 전방 소대는 부호 없이 전투진지 호가 곧 그 소대 — 발행이 이 호를 부대로 읽는다.
  | (ShapeBase & { type: 'preset'; preset_id: PresetId; echelon?: string; width_m?: number; props?: ObstacleProps; label?: ShapeLabel | null; oobId?: string; sidc?: string })
  // role='reserve': 이 텍스트 라벨을 예비(전단 후방) 구역 표식으로 지정 — computeThreeWaySectors 가
  // 라벨이 든 종심 반쪽을 예비 섹터로 가른다(표시 신호일 뿐 부대 단위 role='예비'와는 별개 개념).
  | (ShapeBase & { type: 'label'; label: ShapeLabel; role?: 'reserve' })
  | (ShapeBase & { type: 'line'; markers?: LineMarker[]; label?: ShapeLabel | null })
  | (ShapeBase & { type: 'decorated_line' | 'arrow' | 'circle' | 'axis_arrow'; label?: ShapeLabel | null })
  // 방어지역: echelon이 있으면 외곽선 하단 중앙의 틈에 부대 제대(크기) 기호 표기. 없으면 일반 폴리곤.
  | (ShapeBase & { type: 'polygon'; echelon?: string; label?: ShapeLabel | null })
  // oobId: 이 부대 도형이 참조하는 편제(orbat) 노드 id. 오버레이 편집기에서 편제 트리
  // 노드를 골라 배치할 때 심는다(저작 시점 링크). 시나리오화로 scenarios.units 까지 흘러
  // 수동 말판이 실제 편제(CP·미관측)를 소비한다. 손으로 그린 부대엔 없음(무링크).
  // dir_style: 방향 표시 — 'arrow'(기본, 즉시공격 화살표) | 'stick'(지연공격 작대기).
  // designation·reinforced_reduced·higher_formation: 단대호 수식자(2525D 텍스트 amplifier).
  // 자유 텍스트라 그린 대로 부호 옆에 표시된다 — designation=T(왼쪽), reinforced_reduced=F
  // (위 오른쪽), higher_formation=M(아래 오른쪽). 없으면 그 자리를 그리지 않는다.
  // left_text: 왼쪽 위 자유 글(임무·명칭, 예: 대기동·본부·155mm) — 전투편성표 인쇄본처럼 번호 위에 놓인다.
  // note: 부호 아래 가운데 비고 한 줄(예: 철수 후 1대대 전환).
  | (ShapeBase & { type: 'unit'; sidc: string; side: 'blue' | 'red'; dir_style?: 'arrow' | 'stick'; unit_code?: string; oobId?: string; spec_rev?: SpecRev; label?: ShapeLabel | null; designation?: string; reinforced_reduced?: string; higher_formation?: string; left_text?: string; note?: string })
  | (ShapeBase & { type: 'boundary'; echelon: string; leftLabel: string; rightLabel: string; label?: ShapeLabel | null })
  // 부대 연결선(포병군 — 연포군·사포군 묶음, FP-015): unit_ids 순서로 부대 부호 중심을 잇는 꺾은선.
  // **points 는 저장하지 않는다(항상 [])** — 그릴 때 resolveUnitLinks 가 unit_ids → 부호 위치로
  // 푼 복사본을 만들므로 부대를 옮기면 따라오고 지우면 앵커가 빠진다(이동 전파 없음).
  // 해석된 앵커가 2개 미만이면 그리지도 잡히지도 않는다. side 는 생성 시 첫 멤버의 진영(선 색).
  | (ShapeBase & { type: 'unit_link'; unit_ids: string[]; side?: 'blue' | 'red'; label?: ShapeLabel | null })
  // Thin axis-of-advance line: echelon ticks at midpoint, end cap at the head.
  | (ShapeBase & { type: 'attack_axis'; echelon: string; cap: 'arrow' | 'bracket'; label?: ShapeLabel | null })
  // Live scenario path: waypoints a unit traverses at uniform speed (km/h — matches
  // roster speed_kmh; from-overlay materializes these into scenario_track_points).
  // Not a tactical graphic.
  | (ShapeBase & { type: 'movement_path'; unit_code?: string; speed?: number; label?: ShapeLabel | null })

export type ShapeType = OverlayShape['type']

export interface OverlayJSON {
  overlay_id: string
  scn?: string
  situation_id?: string
  created_at?: string
  updated_at?: string
  // PUT 전용(낙관적 잠금): 이 클라이언트가 읽은 시점의 updated_at. 서버 값과 다르면
  // 409 — 공유 오버레이(OPLAN 단일 도면)에서 낡은 화면의 자동저장이 남의 저장을
  // 통째로 덮던 사고 방지. 생략 시 무조건 덮어쓰기(스크립트 호환).
  base_updated_at?: string
  shapes: OverlayShape[]
  // Named plan layers. Absent = a single implicit default layer.
  layers?: PlanLayer[]
  // 출처 — 'upload'(파일을 올려 만듦) | 'draw'(편집기에서 그림) | ''(모름, 컬럼 이전 저장본).
  // 만든 시점에만 싣는다 — 저장 시 비면 서버가 기존 값을 지킨다(app/routers/overlays.py).
  source?: 'upload' | 'draw' | ''
  // 도면 캡처(overlay_snapshot)가 있는지 — 목록 썸네일이 요청 전에 판단한다(서버가 채운다).
  has_snapshot?: boolean
}

export type ProjectFn = (lonlat: LonLat) => { x: number; y: number }
