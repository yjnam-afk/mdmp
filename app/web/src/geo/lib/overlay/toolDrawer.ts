// 도구 서랍 표 — 목업 auron(3).html 의 Shape.TOOLS 를 이 저장소 도구 id 로 옮긴 것.
// 갈래(cat)와 영문 이름은 목업 값 그대로 쓴다. 담긴 것은 종전 팔레트가 세우던 도식 전부다.
import type { ToolId } from '@geo/store/overlayEditor'

// 선과 화살표는 한 서랍이다(운용자 결정 2026-09-09) — 전진축·이동로가 양쪽에 중복으로
// 들어 있었고, 화살표 쪽은 세 종뿐이라 레일 한 칸 값을 못 했다. 도형 타입(line/arrow/
// decorated_line/axis_arrow)은 그대로 두고 고르는 자리만 합친다.
export type DrawerKey = 'line' | 'polygon' | 'circle' | 'point' | 'unit'

export type DrawerItem = { tool: ToolId; label: string; en: string; cat: string }

export const DRAWER_TITLE: Record<DrawerKey, { ti: string; en: string }> = {
  line:    { ti: '선·화살표', en: 'Line & Arrow' },
  polygon: { ti: '다각형', en: 'Polygon' },
  circle:  { ti: '원',     en: 'Circle' },
  point:   { ti: '포인트', en: 'Point' },
  unit:    { ti: '부대',   en: 'Unit' },
}

export const DRAWER_ITEMS: Record<Exclude<DrawerKey, 'unit'>, DrawerItem[]> = {
  line: [
    { tool: 'boundary',      label: '전투지경선', en: 'Boundary',           cat: '기동' },
    { tool: 'movement_path', label: '기동경로',   en: 'Movement path',      cat: '기동' },
    { tool: 'preset:pl',     label: '통제선',     en: 'Control line',       cat: '기동' },
    { tool: 'preset:aoa',    label: '전진축',     en: 'Axis of advance',    cat: '기동' },
    { tool: 'preset:avoap',  label: '접근로',     en: 'Avenue of approach', cat: '기동' },
    { tool: 'preset:main_attack', label: '주타격축선', en: 'Axis of advance (main attack)', cat: '기동' },
    { tool: 'preset:route',  label: '이동로',     en: 'Route',              cat: '기동' },
    { tool: 'preset:infil',  label: '침투로',     en: 'Infiltration lane',  cat: '기동' },
    { tool: 'preset:fix',    label: '고착',       en: 'Fix',                cat: '기동' },
    // 아래 둘은 종전 '화살표' 서랍에서 온 것 — 겹치던 전진축(preset:aoa)·이동로는 위 것 하나로 둔다.
    { tool: 'attack_axis',   label: '공격 전진축', en: 'Attack axis',       cat: '기동' },
    { tool: 'axis_arrow',    label: '공격축선',   en: 'Axis of attack',     cat: '기동' },
    // 부대 부호를 순서대로 클릭해 잇는 선 — 포병군(연포군·사포군) 묶음 표기(FP-015). 좌표가 아니라
    // 부대 id 를 앵커로 가져 부대를 옮기면 따라온다.
    { tool: 'unit_link',     label: '부대 연결선', en: 'Unit link',          cat: '기동' },
    // 장애물(FP-038 W0a) — 여단 장애물운용투명도를 따라 그리는 부호. 속성은 편집 패널 「장애물 속성」.
    { tool: 'preset:remote_munition', label: '원격운용통제탄 지대', en: 'Remote munition zone', cat: '장애물' },
    { tool: 'preset:obstacle_group',  label: '장애물군',   en: 'Obstacle group',     cat: '장애물' },
    { tool: 'preset:obstacle_lane',   label: '통로',       en: 'Lane',               cat: '장애물' },
    { tool: 'preset:at_ditch',        label: '대전차호',   en: 'Antitank ditch',     cat: '장애물' },
    { tool: 'preset:wire',            label: '철조망',     en: 'Wire obstacle',      cat: '장애물' },
  ],
  polygon: [
    { tool: 'preset:aa',             label: '집결지',       en: 'Assembly area',          cat: '기동' },
    { tool: 'preset:ea',             label: '교전지역',     en: 'Engagement area',        cat: '화력표적' },
    { tool: 'preset:nfa',            label: '사격금지구역', en: 'No-fire area',           cat: '화력표적' },
    { tool: 'preset:decisive_point', label: '결정적 지점',  en: 'Decisive point',         cat: '정보·결심' },
    { tool: 'preset:nai',            label: '관심관측지역', en: 'Named area of interest', cat: '정보·결심' },
    { tool: 'preset:tai',            label: '관심타격지역', en: 'Target area of interest', cat: '정보·결심' },
    { tool: 'preset:move_block',     label: '이동장애물',   en: 'Mobile obstacle',        cat: '협조통제점' },
    { tool: 'preset:obstacle_zone',  label: '장애물지대',   en: 'Obstacle belt',          cat: '협조통제점' },
    { tool: 'preset:minefield',      label: '지뢰지대',     en: 'Minefield',              cat: '장애물' },
  ],
  circle: [
    { tool: 'preset:bp',      label: '전투진지', en: 'Battle position', cat: '기동' },
    { tool: 'preset:contain', label: '견제',     en: 'Contain',         cat: '기동' },
    { tool: 'preset:encirclement', label: '포위', en: 'Encirclement', cat: '기동' },
  ],
  point: [
    { tool: 'preset:obj',             label: '목표',       en: 'Objective',                 cat: '기동' },
    { tool: 'preset:destroy',         label: '섬멸',       en: 'Destroy',                   cat: '기동' },
    { tool: 'preset:trp',             label: '표적기준점', en: 'Target reference point',    cat: '화력표적' },
    { tool: 'preset:linear_target',   label: '선표적',     en: 'Linear target',             cat: '화력표적' },
    { tool: 'preset:rect_target',     label: '사각표적',   en: 'Rectangular target',        cat: '화력표적' },
    { tool: 'preset:circular_target', label: '원형표적',   en: 'Circular target',           cat: '화력표적' },
    { tool: 'preset:dp',              label: '결심지점',   en: 'Decision point',            cat: '정보·결심' },
    { tool: 'preset:op',              label: '관측소',     en: 'Observation post',          cat: '정보·결심' },
    { tool: 'preset:fire_mark',       label: '협조점',     en: 'Coordination point',        cat: '협조통제점' },
    { tool: 'preset:gop',             label: '일반초',     en: 'General outpost',           cat: '협조통제점' },
    { tool: 'preset:cop',             label: '전투초',     en: 'Combat outpost',            cat: '협조통제점' },
    { tool: 'preset:checkpoint',      label: '검문소',     en: 'Checkpoint',                cat: '협조통제점' },
    { tool: 'preset:mine',            label: '지뢰',       en: 'Mine',                      cat: '장애물' },
    { tool: 'preset:bridge',          label: '교량',       en: 'Bridge',                    cat: '장애물' },
  ],
}

// 포인트 서랍이 담는 도구들 — 레일의 포인트 단추는 이 중 하나를 고른 동안 켜진다.
export const POINT_TOOLS = new Set<ToolId>(DRAWER_ITEMS.point.map(it => it.tool))

// 지도로 끌어다 놓을 때 싣는 값의 종류. 도구 id 또는 'branch:<code>'.
export const DROP_MIME = 'application/x-aetem-tool'

// 레일에서 고른 도구 → 열어 줄 서랍.
export function drawerFor(tool: ToolId): DrawerKey | null {
  if (tool === 'unit') return 'unit'
  if (tool === 'line' || tool === 'boundary' || tool === 'decorated_line'
    || tool === 'arrow' || tool === 'attack_axis' || tool === 'axis_arrow'
    || tool === 'movement_path' || tool === 'unit_link') return 'line'
  if (tool === 'polygon') return 'polygon'
  if (tool === 'circle') return 'circle'
  return null
}
