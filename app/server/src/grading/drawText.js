// 도/서식 → AI 비교용 글 (교관 2026-10-30 「도식도 AI 평가해야」): 그림을 그대로 견주지 않고, 그린 부호 · 통제수단을 한 줄씩
// 「종류 이름 @ 위치 (MGRS 100 m)」 로 풀어 답안지 (모범답안) 의 같은 층과 항목별로 비교하게 한다 (compare.js — 3단계 방책수립 탭).
// 층: 학생이 그리는 도/서식 (기동 · 정보 · 화력 · 방호 · 지속지원 · 지휘통제) + 전투편성 (부대 · 역할 · 상급 부대 · 임무) · 방책은 승인 방책 (없으면 1).
import { LAYERS, STUDENT_LAYERS, latestOverlays, mainCoaOf } from '../../../shared/mdmp.js';

// 경위도 → MGRS (52S, 100 m — 4 + 4 자리) — web/src/geo/lib/utm.ts latLonToMgrs 와 같은 식 (WGS84 · UTM 52 존 · 중앙 경도 129°)
const A = 6378137, K0 = 0.9996, E2 = 0.00669438, EP2 = E2 / (1 - E2);
const COL = 'ABCDEFGH', ROW = 'ABCDEFGHJKLMNPQRSTUV';
// digits = 칸마다 자릿수 (3 = 100 m · 5 = 1 m) · full = 존 · 위도대 (52S) 를 앞에 — 도식 레이어 내보내기는 5 자리 full
export function toMgrs(lng, lat, digits = 3, full = false) {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return '';
  const phi = lat * Math.PI / 180, lam = (lng - 129) * Math.PI / 180;
  const N = A / Math.sqrt(1 - E2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = EP2 * Math.cos(phi) ** 2, Aa = Math.cos(phi) * lam;
  const M = A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * phi - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * E2 ** 3 / 3072) * Math.sin(6 * phi));
  const e = K0 * N * (Aa + (1 - T + C) * Aa ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * EP2) * Aa ** 5 / 120) + 500000;
  const n = K0 * (M + N * Math.tan(phi) * (Aa ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * Aa ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * EP2) * Aa ** 6 / 720));
  if (e < 100000 || e >= 900000 || n < 0) return '';
  const sq = COL[Math.floor(e / 100000) - 1] + ROW[(Math.floor(n / 100000) + 5) % 20];
  const d = (v) => String(Math.floor((v % 100000) / 10 ** (5 - digits))).padStart(digits, '0');
  const band = 'CDEFGHJKLMNPQRSTUVWX'[Math.min(19, Math.max(0, Math.floor((lat + 80) / 8)))];
  return `${full ? `52${band} ` : ''}${sq} ${d(e)} ${d(n)}`;
}

// 도형 종류 (편집기 preset_id · type) → 이름
const PRESET = { obj: '목표', pl: '통제선', ld: '공격개시선', frl: '최종공격진지', aa: '집결지', bp: '전투진지', sbf: '지원사격진지', ea: '교전지역', nai: 'NAI', tai: 'TAI',
  trp: 'TRP', op: '관측소', cop: '전투전초', gop: '일반전초', feba: '전투지역전단', avoap: '접근로', aoa: '전진축', main_attack: '주공 축선', route: '보급로', checkpoint: '통제점',
  dp: '결정적 지점', decisive_point: '결정적 지점', minefield: '지뢰지대', mine: '지뢰', obstacle_zone: '장애물지대', obstacle_group: '장애물군', obstacle_lane: '통로', wire: '철조망',
  at_ditch: '대전차호', bridge: '교량', strongpoint: '거점', move_block: '이동차단', circular_target: '원형표적', rect_target: '사각표적', linear_target: '선형표적', fire_mark: '화력표지',
  nfa: '사격금지구역', remote_munition: '원격살포탄', destroy: '격멸', fix: '고착', contain: '견제', encirclement: '포위', infil: '침투', avoap_pt: '접근로' };
const TYPE = { unit: '부대', line: '선', arrow: '화살표', polygon: '구역', circle: '원', label: '글', decorated_line: '선', rect: '사각' };
const nameOf = (s) => String(s?.label?.text || s?.designation || s?.name || s?.text || '').replace(/\s+/g, ' ').trim();
const center = (pts) => { const p = (pts || []).filter((x) => Array.isArray(x) && x.length >= 2); if (!p.length) return null; return [p.reduce((a, x) => a + x[0], 0) / p.length, p.reduce((a, x) => a + x[1], 0) / p.length]; };
function shapeLine(s) {
  const kind = s.type === 'preset' ? (PRESET[s.preset_id] || s.preset_id || '표지') : (TYPE[s.type] || s.type);
  const pts = (s.points || []).filter((x) => Array.isArray(x));
  // 원 (points = [중심, 가장자리]) · 부대 · 글 · 점 표지 = 첫 점 / 선 · 화살표 · 통제선 = 처음 → 끝 / 그 밖 (구역) = 중심
  const where = !pts.length ? '' : pts.length === 1 || ['unit', 'label', 'circle'].includes(s.type) || ['obj', 'circular_target'].includes(s.preset_id) ? toMgrs(...pts[0])
    : ['line', 'arrow', 'decorated_line'].includes(s.type) || ['pl', 'ld', 'feba', 'route', 'avoap', 'aoa', 'main_attack'].includes(s.preset_id) ? `${toMgrs(...pts[0])} → ${toMgrs(...pts[pts.length - 1])}`
    : `중심 ${toMgrs(...center(pts))}`;
  const nm = nameOf(s);
  return `${kind}${nm ? ' 「' + nm + '」' : ''}${s.type === 'unit' && s.side === 'red' ? ' (적)' : ''}${where ? ' @ ' + where : ''}`;
}
// 승인 방책 (shared/mdmp.js mainCoaOf — 7단계 · AI 비교 · 교관 보기와 같은 규칙) · 그것도 없으면 기동 층을 그린 첫 방책
const coaOf = (steps, overlays) => mainCoaOf(steps, null, overlays.find((o) => o.layer === 'friendly' && o.coa !== 'common')?.coa?.toString() || null);

// [{ tab: 2, key, label, text }] — 답안 항목 (shared answerItems) 과 같은 모양
export function drawingItems(steps = {}, overlays = [], orgs = []) {
  const coa = coaOf(steps, overlays);
  const lo = latestOverlays(overlays, coa);
  const out = [];
  for (const l of STUDENT_LAYERS) {
    if (l.key === 'org') {
      // 승인 방책 → 공통 → 아무 것 (7단계 · 미리보기 latestOrg 와 같게 — 공통 편성을 빼고 다른 방책 것을 읽었다, QA 2026-11-18)
      const newest = (list) => list.sort((a, b) => b.version - a.version)[0];
      const org = newest(orgs.filter((o) => String(o.coa) === coa)) || newest(orgs.filter((o) => o.coa === 'common')) || orgs[0];
      const units = org?.units || [];
      const by = new Map(units.map((u) => [u.id, u]));
      // 지휘관 · 병력 · 주요 장비도 (입력만 되고 어디에도 안 쓰였다)
      out.push({ tab: 2, key: 'draw.org', label: '도/서식 · 전투편성', text: units.length ? `(방책 ${coa})\n` + units.map((u) => `${u.name || '(부대)'}${u.role ? ' · ' + u.role : ''}${u.rel && u.rel !== '편성' ? ' · ' + u.rel : ''}${u.parent && by.get(u.parent) ? ' ← ' + by.get(u.parent).name : ''}${u.cmd ? ' · 지휘관 ' + u.cmd : ''}${u.strength ? ' · ' + u.strength : ''}${u.mission ? ' — ' + u.mission : ''}`).join('\n') : '' });
      continue;
    }
    const o = lo[l.key];
    const shapes = (o?.shapes || []).filter((s) => s && !String(s.id || '').startsWith('ref'));
    out.push({ tab: 2, key: `draw.${l.key}`, label: `도/서식 · ${LAYERS.find((x) => x.key === l.key)?.name || l.key}`, text: shapes.length ? `(방책 ${coa})\n` + shapes.slice(0, 60).map(shapeLine).join('\n') : '' });
  }
  // 적 방책 최위험 판 (enemyW — 4단계 루브릭 「가장 위험한 방책 고려」 의 근거 · 2026-11-18)
  const ow = overlays.filter((o) => o.layer === 'enemyW').sort((a, b) => b.version - a.version || b.id - a.id)[0];
  const sw = (ow?.shapes || []).filter((x) => x && !String(x.id || '').startsWith('ref'));
  out.push({ tab: 2, key: 'draw.enemyW', label: '도/서식 · 적 방책 (최위험)', text: sw.length ? sw.slice(0, 60).map(shapeLine).join('\n') : '' });
  return out;
}
