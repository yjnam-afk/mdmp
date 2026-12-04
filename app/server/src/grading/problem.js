// AI 에게 주는 「문제지」 글 (AI 채점 compare.js · 치명적 오류 확인 · 모범답안 초안 keyFill.js · 관리자 내보내기 admin/data.js 가 같이 쓴다).
//   기준은 「학생이 문제지에서 실제로 보는 것」: 상황 · 작전 지역 · 상급부대 명령 (전문) · 적 상황 · 적 편성 · 우리 부대 과업 · 현재 평가 + 교관이 「문제지에 넣기」 를 켠 IPB 자료.
//   (사용자 2026-12-03 「내가 원하는것도 모범답안과 같은가가 아냐. 타당한가가 맞아」 — 〔사실〕 항목은 문제지와 대조한다. 그런데 전에는 상급부대 명령을 3,500자에서 잘라
//    9,040자짜리 실제 명령서의 H시 · 협조지시 · 지속지원 · 지휘통신이 빠졌고 (검수 2026-12-03), 현재 평가 (아군 전투력) · 적 편성 · IPB 가 없어 AI 가 대조할 글이 없었다)
//   IPB (지형 · 기상 · 민간 · 작전지역 분석) 는 교관이 주는 자료이고 채점 대상이 아니다 (사용자 2026-12-03 「ipb는 채점에서 제외해야하는게 맞아」) — 답안이 그 자료와 어긋나지 않는지 볼 때만 쓴다.
import { P } from '../db.js';
import { echelonOf, isBattalion } from '../../../shared/echelon.js';
import { toMgrs } from './drawText.js';

// 길이 한도 (글자). 사내 모델 한도 32,768 토큰 ≈ 한글 5만 자 (실측 0.63 토큰/자 · 2026-12-03) — 7단계는 명령 평가표 · 학생 명령 · 참고 답안 문서가 함께 들어가므로 문제지는 2만 자 안쪽으로 둔다
export const PROBLEM_MAX = { order: 12000, enemy: 2500, oob: 900, ours: 1500, current: 600, ipb: 2500, all: 20000 };
export const CUT_NOTE = '(뒤가 잘렸음 — 여기에 없는 값을 「문제지에 없다」 고 단정하지 않는다)';
const cut = (t, n) => { const x = String(t || '').trim(); return x.length > n ? x.slice(0, n) + '\n' + CUT_NOTE : x; };
// 「문제지에 넣기」 (brief.ipb.<탭>.on): 작전지역 · 적 상황은 기본 켬, 나머지는 켠 것만 (web pages/problem/IpbTabs.jsx ipbOn 과 같은 규칙)
const DEFAULT_ON = new Set(['area', 'enemy']);
export const ipbOn = (brief, k) => { const v = brief?.ipb?.[k]?.on; return v == null ? DEFAULT_ON.has(k) : !!v; };

// ── 교관 제공 IPB 자료 → 글. 저장 모양은 지형분석 개편으로 바뀌는 중이라 (2026-12-03) 칸 이름에 기대지 않고 읽는다:
//    글 칸은 「이름: 값」, 표 (객체 배열) 는 한 행 한 줄 「n. 이름 · 위치 … · 분석 …」. 좌표 배열 · 도형 · 열쇠 · 분석 원자료 (an · heat) 는 뺀다. 모르는 칸은 한글이 든 글만 싣는다
export const IPB_LABEL = '교관 제공 IPB 자료 (채점 대상 아님 — 답안이 이 자료와 어긋나지 않는지만 본다)';
const TAB_NAME = { terrain: '지형분석', avenue: '접근로', weather: '기상', hvt: '고가치표적', civil: '민간요소' };
const F = { // 아는 칸 이름
  obs: '관측 · 사계', cover: '은폐 · 엄폐', obst: '장애물', key: '핵심지형', avenue: '접근로', sum: '종합',
  date: '일자', bmnt: 'BMNT', rise: '일출', set: '일몰', eent: 'EENT', mrise: '월출', mset: '월몰', moon: '월광', vis: '시계', wind: '바람', temp: '기온', hum: '습도', rain: '강수', snow: '적설', cloud: '운량', effect: '작전 영향',
  area: '지역', struct: '시설', cap: '능력', org: '조직', people: '주민', event: '사건',
  O: '관측 · 사계', C: '은폐 · 엄폐', Ob: '장애물', K: '중요지형지물', A: '접근로', S: '종합', kt: '중요지형지물', av: '접근로', tb: '', rows: '', concl: '지형 평가', good: '유리', bad: '불리', etc: '기타',
  loc: '위치', an: '분석', blue: '아군', red: '적', use: '활용', fact: '', note: '', ctl: '통제', name: '', cat: '', enemyUse: '적 이용', blueCounter: '아군 대응', ech: '수용 제대', axis: '축선',
  facts: '', o: '관측 · 사계', c: '은폐 · 엄폐', ob: '장애물', river: '하천 도하', label: '', value: '' };
const NUM = { km: ['', ' km'], repW: ['대표 폭 ', ' m'], minW: ['최소 폭 ', ' m'], w: ['폭 ', ' m'] }; // 싣는 숫자 칸 (0 은 뺀다)
const CODE = { cls: { main: '주 접근로', sub: '보조 접근로', inf: '침투로' }, t: { trk: '기갑 · 기계화', foot: '도보 보병' } };
const SKIP = new Set(['on', 'id', 'g', 'src', 'ed', 'll', 'pts', 'heat', 'v', 'f', 'at', 'ring', 'rv', 'gone', 'ktGone', 'avGone', 'widths', 'slope', 'type', 'hq', 'basis', 'prof', 'mgrs', 'chokeMgrs', 'corridors', 'grade', 'mig', 'ai', 'out', 'k', 'b', 'min', 'cost', 'sidc', 'lnglat', 'k0']);
const ROW_ORDER = ['cat', 'name', 'label', 'value', 'cls', 't', 'loc', 'from', 'to', 'ech', 'axis', 'km', 'repW', 'minW', 'w', 'an', 'fact', 'note', 'ctl', 'facts', 'blue', 'red', 'use', 'enemyUse', 'blueCounter'];
const one = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();
const hangul = (s) => /[가-힣]/.test(s);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const part = (k, v) => {                                                             // 한 칸 → 「이름 값」 ('' = 싣지 않음)
  if (SKIP.has(k) || v == null) return '';
  if (typeof v === 'number') return NUM[k] && v > 0 ? `${NUM[k][0]}${v}${NUM[k][1]}` : '';
  if (typeof v === 'string') { const s = one(v); if (!s) return ''; if (CODE[k]) return CODE[k][s] || ''; if (!(k in F) && !hangul(s)) return ''; return F[k] ? `${F[k]} ${s}` : s; }
  if (isObj(v)) { const inner = Object.entries(v).map(([kk, x]) => part(kk, x)).filter(Boolean).join(' · '); return inner ? (F[k] ? `${F[k]} (${inner})` : inner) : ''; }
  return '';
};
const rowLine = (r) => {
  const keys = [...ROW_ORDER.filter((k) => k in r), ...Object.keys(r).filter((k) => !ROW_ORDER.includes(k))];
  const from = one(r.from), to = one(r.to);
  const out = [];
  for (const k of keys) {
    if (k === 'to') continue;
    if (k === 'from') { if (from || to) out.push(`${from || '?'} → ${to || '?'}`); continue; }
    const p = part(k, r[k]); if (p) out.push(p);
  }
  const s = out.join(' · ');
  return s.length > 260 ? s.slice(0, 260) + '…' : s;
};
function walk(k, v, depth, lines) {
  if (SKIP.has(k) || v == null || depth > 4) return;
  const name = k in F ? F[k] : '';
  if (typeof v === 'string') { const p = part(k, v); if (p) lines.push(`- ${F[k] ? `${F[k]}: ${one(v)}` : p}`); return; }
  if (Array.isArray(v)) {
    const rows = v.filter(isObj).map(rowLine).filter(Boolean);
    const strs = v.filter((x) => typeof x === 'string').map(one).filter((x) => x && hangul(x));
    if (rows.length) { if (name) lines.push(`[${name}]`); rows.forEach((r, i) => lines.push(`${i + 1}. ${r}`)); }
    else if (strs.length) lines.push(`- ${name ? name + ': ' : ''}${strs.join(' / ')}`);
    return;
  }
  if (isObj(v)) {
    // 글 칸만 든 작은 묶음 (종합 표의 한 줄 { fact, blue, red }) 은 한 줄로 · 표가 든 묶음은 안으로 들어간다
    const vals = Object.entries(v).filter(([kk]) => !SKIP.has(kk));
    if (vals.length && vals.every(([, x]) => typeof x === 'string' || typeof x === 'number')) { const p = vals.map(([kk, x]) => part(kk, x)).filter(Boolean).join(' · '); if (p) lines.push(`- ${name ? name + ': ' : ''}${p}`); return; }
    const sub = [];
    for (const [kk, x] of vals) walk(kk, x, depth + 1, sub);
    if (sub.length) { if (name) lines.push(`[${name}]`); lines.push(...sub); }
  }
}
// 한 탭의 글 ('' = 실을 것 없음). 지형분석의 분석 원자료 (an) 는 표 (tb · kt · av) 가 없을 때만 요약 줄 (facts 의 sum) 을 싣는다
export function ipbTabText(k, v) {
  if (!isObj(v)) return '';
  const lines = [];
  const { an, ...rest } = v;
  for (const [kk, x] of Object.entries(rest)) walk(kk, x, 0, lines);
  if (k === 'terrain' && isObj(an) && !lines.some((l) => /^\d+\. /.test(l)) && isObj(an.facts)) {
    for (const [fk, fv] of Object.entries(an.facts)) { const sum = (Array.isArray(fv?.sum) ? fv.sum : []).map(one).filter(Boolean).join(' '); if (sum) lines.push(`- ${F[fk] || fk} (분석): ${sum}`); }
  }
  return lines.join('\n');
}
// brief → 「교관 제공 IPB 자료 …」 글 ('' = 켠 자료 없음). 학생에게 보이게 켠 탭만 · 전체 limit 자 안쪽 (긴 탭부터 줄인다)
//   접근로는 지형분석 안으로 들어갈 예정이라 (사용자 2026-12-03) 접근로 탭의 확인란이 없으면 지형분석의 것을 따른다
export function ipbText(brief, limit = PROBLEM_MAX.ipb) {
  const ipb = brief?.ipb;
  if (!isObj(ipb)) return '';
  const on = (k) => (k === 'avenue' && ipb.avenue?.on == null ? ipb.terrain?.on === true : ipb[k]?.on === true);
  // 고가치표적의 위치 = 그 줄이 가리키는 지도의 적 부대 좌표 (표에는 적지 않는다 — IpbTabs.jsx HvtTab)
  const unitAt = new Map((brief.enemyUnits || []).filter((u) => u?.id && Array.isArray(u.lnglat)).map((u) => [u.id, toMgrs(Number(u.lnglat[0]), Number(u.lnglat[1]))]));
  const tabOf = (k) => (k === 'hvt' && Array.isArray(ipb.hvt?.rows) ? { ...ipb.hvt, rows: ipb.hvt.rows.map(({ unit, ...r }) => ({ ...r, loc: (unit && unitAt.get(unit)) || r.loc || '' })) } : ipb[k]);
  let tabs = Object.keys(TAB_NAME).filter((k) => isObj(ipb[k]) && on(k)).map((k) => [TAB_NAME[k], ipbTabText(k, tabOf(k))]).filter(([, t]) => t);
  if (!tabs.length) return '';
  const head = (n) => `〈${n}〉\n`;
  const room = Math.max(400, limit - IPB_LABEL.length - 2 - tabs.reduce((n, [nm]) => n + head(nm).length + 1, 0));
  // 고르게 나누되 짧은 탭이 남긴 몫은 긴 탭이 쓴다
  let left = room, todo = [...tabs].sort((a, b) => a[1].length - b[1].length);
  const cap = new Map();
  todo.forEach(([nm, t], i) => { const share = Math.floor(left / (todo.length - i)); const n = Math.min(t.length, share); cap.set(nm, n); left -= n; });
  tabs = tabs.map(([nm, t]) => { const n = cap.get(nm); return [nm, t.length > n ? t.slice(0, Math.max(0, n - 12)).replace(/\n[^\n]*$/, '') + '\n… (줄임)' : t]; });
  return `${IPB_LABEL}:\n` + tabs.map(([nm, t]) => head(nm) + t).join('\n');
}

const oobText = (oob) => (Array.isArray(oob) ? oob : []).filter((x) => x && one(x.unit)).slice(0, 30)
  .map((x) => `${'  '.repeat(Math.min(4, Number(x.depth) || 0))}- ${one(x.unit)}${Number(x.count) > 1 ? ' × ' + Number(x.count) : ''}${one(x.note) ? ' (' + one(x.note) + ')' : ''}`).join('\n');
// 우리 부대 과업 (문제지의 예하부대 과업 가운데 우리 부대 줄) → 과업 목록 (한 줄 = 한 과업). 목록 항목 (명시과업 · 필수과업 · 2. 임무) 을 하나씩 세어 대조할 때 쓴다 (compare.js)
export function oursTasks(t) {
  const br = P(t.brief, {});
  const ours = (br.units || []).find((u) => u.unit && u.unit === br.oursUnit);
  return ours ? String(ours.text || '').split(/\r?\n/).map(one).filter(Boolean).slice(0, 12) : [];
}
export const problemText = (t) => {
  const br = P(t.brief, {});
  const ours = (br.units || []).find((u) => u.unit && u.unit === br.oursUnit);
  const enemyOn = ipbOn(br, 'enemy'), oob = enemyOn ? oobText(br.enemyOob) : '';
  const ipb = ipbText(br);
  const body = [
    t.scenario && `상황: ${t.scenario}`,
    t.area && ipbOn(br, 'area') && `작전 지역: ${t.area}`,
    (t.hq_order || br.mission) && `상급부대 계획 · 명령 (${t.hq_order_no || ''}):\n${cut(t.hq_order || br.mission, PROBLEM_MAX.order)}`,
    enemyOn && (t.enemy_info || br.enemy) && `적 상황:\n${cut(t.enemy_info || br.enemy, PROBLEM_MAX.enemy)}`,
    oob && `적 편성:\n${cut(oob, PROBLEM_MAX.oob)}`,
    ours && `우리 부대 (${ours.unit}) 과업:\n${cut(ours.text, PROBLEM_MAX.ours)}`,
    String(t.current_eval || '').trim() && `현재 평가 (아군 전투력 · 준비 상태): ${cut(t.current_eval, PROBLEM_MAX.current)}`,
    ipb
  ].filter(Boolean).join('\n\n');
  // 작전 부대 한 줄을 맨 앞에 — 중대 · 연대 과제에만 · 문제지가 비어 있으면 넣지 않는다
  //   (빈 문제지 = 「문제지가 비어 있습니다」 그대로 — 사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」)
  return body && t.unit && !isBattalion(t.unit) ? `작전 부대: ${t.unit} (${echelonOf(t.unit).level})\n\n${body}` : body;
};
// 모범답안 AI 초안이 「문제지가 바뀌었는가」 를 볼 때 쓰는 글 (keyFill.js 의 rev 지문) — 2026-12-03 까지의 문제지 글 식 그대로 둔다.
//   위 problemText 를 넓히면서 이 지문까지 바꾸면 이미 채운 모든 모범답안이 「문제지가 바뀜」 이 되어 출제 화면을 열 때 저절로 다시 채워진다 — 그래서 지문은 옛 식으로 고정
//   (상황 · 작전 지역 · 상급부대 명령 앞 3,500자 · 적 상황 1,500자 · 우리 부대 과업 800자). IPB · 현재 평가만 바뀐 것은 다시 채우기를 일으키지 않는다
export const problemRev = (t) => {
  const br = P(t.brief, {});
  const ours = (br.units || []).find((u) => u.unit && u.unit === br.oursUnit);
  const body = [
    t.scenario && `상황: ${t.scenario}`,
    t.area && `작전 지역: ${t.area}`,
    (t.hq_order || br.mission) && `상급부대 계획 · 명령 (${t.hq_order_no || ''}):\n${String(t.hq_order || br.mission).slice(0, 3500)}`,
    (t.enemy_info || br.enemy) && `적 상황:\n${String(t.enemy_info || br.enemy).slice(0, 1500)}`,
    ours && `우리 부대 (${ours.unit}) 과업:\n${String(ours.text || '').slice(0, 800)}`
  ].filter(Boolean).join('\n\n');
  return body && t.unit && !isBattalion(t.unit) ? `작전 부대: ${t.unit} (${echelonOf(t.unit).level})\n\n${body}` : body;
};
