// 도구 아이콘 표 — 레일 단추와 썸네일이 같이 쓴다. 목업과 같은 선 아이콘(stroke, 24 뷰박스).
import type { PrimitiveTool } from '@geo/store/overlayEditor'

export type IconId = PrimitiveTool | 'point' | 'layers' | 'groups' | 'archive' | 'orbat' | 'import'

// 아이콘 — 목업과 같은 선 아이콘(stroke 1.8, 20px). 서랍 경유로만 쓰이는 도구
// (decorated_line·axis_arrow·attack_axis)는 레일에 두지 않는다 — 그래서 Partial 이다.
export const TOOL_ICON: Partial<Record<IconId, React.ReactNode>> = {
  select: <path d="M4 3l7.5 17 2.2-6.6L20 11.2z" />,
  line: <path d="M4 20L20 4" />,
  arrow: <><path d="M4 20L20 4" /><path d="M13 4h7v7" /></>,
  polygon: <path d="M12 3l8 6-3 9H7l-3-9z" />,
  circle: <circle cx="12" cy="12" r="8" />,
  label: <><path d="M5 7V5h14v2" /><path d="M12 5v14" /><path d="M9 19h6" /></>,
  unit: <><rect x="3" y="6" width="18" height="12" rx="1" /><path d="M3 6l18 12M21 6L3 18" /></>,
  movement_path: <><path d="M4 18c4 0 4-12 8-12s4 12 8 12" /><path d="M17 15l3 3-3 3" /></>,
  // 부대 연결선 — 부호(네모) 둘을 잇는 선.
  unit_link: <><rect x="3" y="13" width="6" height="5" /><rect x="15" y="6" width="6" height="5" /><path d="M9 15.5l6-7" /></>,
  boundary: <><path d="M12 3v18" /><path d="M8 8h8M8 16h8" /></>,
  point: <><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></>,
  layers: <><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></>,
  groups: <><rect x="3" y="3" width="7.5" height="7.5" rx="1.6" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6" /></>,
  archive: <path d="m12 3.5 2.7 5.6 6.1.9-4.4 4.3 1 6.2-5.4-2.9-5.4 2.9 1-6.2-4.4-4.3 6.1-.9L12 3.5Z" />,
  // MDMP: 편제 (전투편성 트리 → 지도 배치) — 상급 상자 아래 예하 둘
  orbat: <><rect x="8" y="3" width="8" height="5" rx="1" /><rect x="2.5" y="15" width="8" height="5" rx="1" /><rect x="13.5" y="15" width="8" height="5" rx="1" /><path d="M12 8v3.5M6.5 15v-3.5h11V15" /></>,
  // MDMP 가져오기 (내가 그린 방책도 → 이 방책도): 아래로 내려 담는 화살표
  import: <><path d="M12 3v11" /><path d="m8 10 4 4 4-4" /><path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" /></>,
}
