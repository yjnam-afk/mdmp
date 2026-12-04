// 적 상황 자동 작성 (문제지 「적 상황 · 정보」 의 「자동 작성」 — 화면에 「AI」 라고 쓰지 않는다, 사용자 2026-11-19 「ai로 적상황을 더 채울 수 있는 방안」 · 「거기는 일단 상급 작전명령서의 내용이
//   담기면 안됨」 → 「예상행동까지」):
//   AI 에게 주는 것 = 이 과제에 이미 정리된 자료만 — 적 부대 표 (부대 · 제대 · 상위 부대 · 추정 · 위치를 우리 작전지역 기준 구역 · 방향 · 거리로) ·
//   적 편제 (교리 표준편제 포함) · 우리 부대 · 구역 이름. 명령서 글 (본문 · 부록) 도 근거로 준다 (2026-12-03 「발췌가 아니라 명령서 기반으로 작성」 — 전엔 주지 않았다).
//   돌려받은 문장은 명령서 글과 다시 대 보고 (글자 10개 묶음이 절반 넘게 겹치면) 뺀다 — 모델이 지시를 어겨도 명령서 글이 들어가지 않게.
//   저장하지 않는다: 화면이 빈 칸에 넣고 교관이 고친다 (배포 점검은 글이 있어야 — 그대로)
import { P } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { chat, parseJSON, compareEnabled, llmUp, LLM_DOWN } from '../grading/compare.js';
import { orderText } from './bundle.js';
import { hqEditable } from './store.js';
import { grams, copied } from './overlap.js';
import { echelonOf } from '../../../shared/echelon.js';

// 「대대급」 은 과제의 작전 부대대로 — 중대급 · 대대급 · 연대급 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」). 대대 과제는 글자 그대로
export const enemySystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP 교육의 교관 보조다. 교관이 학생장교에게 줄 「적 상황」 글의 초안을 쓴다. `
  + '상급부대 작전명령서 (적 상황 · 정보 부록) 와 적 부대 목록 · 적 편제 · 구역 정보를 근거로, 우리 부대 정면 수준에서 다시 정리해 쓴다. 자료에 없는 부대 · 지명 · 좌표 · 시각 · 장비는 지어내지 않는다 (장비 · 구경은 자료에 적힌 이름 그대로 — 예: 자료가 「122mm 자주포」 면 「122mm 곡사포」 라고 바꾸지 않는다). '
  + '명령서의 문장을 그대로 옮기지 않는다 — 명령서는 상급부대 전체의 적 상황이므로, 그 가운데 우리 부대 작전지역 · 관심지역에 걸리는 것을 골라 우리 부대 관점의 새 문장으로 쓴다 (발췌 금지). 한국군 교리 용어로 짧게, 개조식으로 쓴다. '
  + '예상 행동은 적 편제 · 배치 · 교리 (ATP 7-100.2) 로 추정한 것이며 문장 끝에 「(추정)」 을 붙인다. 반드시 JSON 객체만 출력한다 (설명 · 코드펜스 금지).';

// 점이 다각형 안에 있나 ([lng, lat] 고리)
function inside(pt, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const center = (ring) => ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length], [0, 0]);
const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
// 작전지역 가운데에서 방향 · 거리 (km) — 좌표 대신 (명령서 좌표를 그대로 옮기지 않게)
function where(pt, c) {
  const dx = (pt[0] - c[0]) * 88.0, dy = (pt[1] - c[1]) * 111.0, km = Math.hypot(dx, dy);
  if (km < 0.5) return '작전지역 가운데';
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return `작전지역 가운데에서 ${DIRS[Math.round(((deg + 360) % 360) / 45) % 8]}쪽 약 ${km < 10 ? km.toFixed(1) : Math.round(km)}km`;
}

// AI 에게 줄 자료 (명령서 글 없음)
function facts(t) {
  const br = P(t.brief, {}), b = P(t.hq_bundle, {});
  const shapes = b.drawing?.shapes || [];
  const ao = shapes.find((x) => x.layer === 'ipb_ao' && x.type === 'polygon' && /작전지역/.test(x.label?.text || ''));
  const aoi = shapes.find((x) => x.layer === 'ipb_ao' && x.type === 'polygon' && /관심지역/.test(x.label?.text || ''));
  const zoneName = Object.fromEntries((b.aoZones?.zones || []).map((q) => [q.kind, q.label]));
  const zones = shapes.filter((x) => x.layer === 'ipb_zones' && x.type === 'polygon' && /^auto-z-(.+)-\d+$/.test(x.id) && !/^auto-z-sector/.test(x.id))
    .map((x) => ({ name: zoneName[x.id.match(/^auto-z-(.+)-\d+$/)[1]] || '', ring: x.points })).filter((z) => z.name);
  const c = ao?.points?.length >= 3 ? center(ao.points) : null;
  const nameById = new Map((br.enemyUnits || []).map((u) => [u.id, String(u.unit || '').slice(0, 80)]));
  const units = (br.enemyUnits || []).slice(0, 60).map((u) => {
    const pt = Array.isArray(u.lnglat) ? u.lnglat.map(Number) : null;
    const area = !pt ? '위치 미상' : ao && inside(pt, ao.points) ? '우리 작전지역 안' : aoi && inside(pt, aoi.points) ? '관심지역' : '관심지역 밖';
    const zone = pt ? zones.find((z) => inside(pt, z.ring))?.name || '' : '';
    return { 부대: String(u.unit || '').slice(0, 80), 제대: u.echelon || '', ...(nameById.get(u.parent) ? { 상위: nameById.get(u.parent) } : {}), 추정: !!u.estimated, 구역: area + (zone ? ` · ${zone}` : ''), ...(pt && c ? { 위치: where(pt, c) } : {}) };
  });
  const oob = (br.enemyOob || []).slice(0, 60).map((u) => `${'  '.repeat(Math.min(Number(u.depth) || 0, 5))}${u.unit}${u.count > 1 ? ` ×${u.count}` : ''}${u.echelon ? ` (${u.echelon})` : ''}${u.note ? ` — ${u.note}` : ''}${u.source === 'doctrine' ? ' [교리 표준편제]' : ''}`);
  return { ours: br.oursUnit || t.unit || '', type: t.type === 'def' ? '방어' : '공격', units, oob, zones: [...new Set(zones.map((z) => z.name))] };
}

// 명령서 글 (본문 · 부록 · 핵심 항목) — 겹침 검사용
function orderCorpus(t) {
  const b = P(t.hq_bundle, {}), br = P(t.brief, {});
  const parts = [t.hq_order, b.manual_opord ? orderText(b) : '', br.enemy, br.friendly, br.mission, br.intent, br.coord,
    ...(b.geoText || []).map((x) => (Array.isArray(x) ? x.join(' ') : '')), ...(br.units || []).map((u) => `${u.unit} ${u.text || ''}`)];
  return parts.filter(Boolean).join('\n');
}
const SECTIONS = [['inAo', '가. 작전지역 내 적'], ['aoi', '나. 관심지역의 적 (증원 · 예비대)'], ['capability', '다. 적 능력'], ['likely', '라. 예상 행동']];

export async function enemyDraft(id) {
  const t = taskOf(id);
  hqEditable(t);
  const f = facts(t);
  const b0 = P(t.hq_bundle, {});
  const order = [t.hq_order, b0.manual_opord ? orderText(b0) : ''].filter(Boolean).join('\n').slice(0, 12000);
  if (!f.units.length && !f.oob.length && !order) throw new HttpError(409, '명령서 · 적 부대 표 · 적 편제가 모두 비어 있어 채울 자료가 없습니다.');
  if (!compareEnabled || !(await llmUp(true))) throw new HttpError(503, LLM_DOWN);
  const prompt = `우리 부대: ${f.ours} (${f.type} 작전)\n구역: ${f.zones.join(', ') || '없음'}\n\n`
    + `적 부대 목록 (지도 위 적 부호 — 위치는 우리 작전지역 가운데 기준):\n${JSON.stringify(f.units, null, 1)}\n\n`
    + `적 편제 (들여쓰기 = 예하):\n${f.oob.join('\n') || '없음'}\n\n`
    + (order ? `상급부대 작전명령서 (근거 자료 — 문장을 옮기지 말고 내용만 쓴다):\n${order}\n\n` : '')
    + '위 자료로 우리 부대 정면의 적 상황 초안을 쓴다. 칸마다 개조식 문장 1~4개 (자료가 없으면 빈 목록).\n'
    + '- inAo: 우리 작전지역 안의 적 — 규모 · 배치 (방향 · 거리) · 진지 · 추정 여부\n'
    + '- aoi: 관심지역 · 그 밖의 적 — 증원 · 예비대 · 화력 지원 부대\n'
    + '- capability: 적 편제 · 주요 화기로 본 능력 (화력 · 기동 · 장애물 · 정찰)\n'
    + '- likely: 예상 행동 1~2개, 끝에 「(추정)」\n'
    + '출력 형식 (JSON만): {"inAo":["…"],"aoi":["…"],"capability":["…"],"likely":["… (추정)"]}';
  const j = parseJSON(await chat(enemySystem(t.unit), prompt, 1800));
  if (!j || typeof j !== 'object') throw new HttpError(502, '자동 작성에 실패했습니다. 다시 시도하세요.');
  const corpus = grams(orderCorpus(t));
  // 장비 · 구경은 자료에 있는 것만 (사용자 2026-12-04 「해결해」 — 「122mm 곡사포」 처럼 명령서 · 편제 · 그림 어디에도 없는 장비를 썼다):
  //   「122mm 곡사포」 꼴의 말마다 그 숫자와 장비 이름이 함께 든 자료 줄 (명령서 문장 · 편제 줄 · 적 부대 이름) 이 있어야 한다. 없으면 그 말만 뺀다
  const br0 = P(t.brief, {});
  const facts0 = [...orderCorpus(t).split(/[.\n]/), ...(br0.enemyOob || []).map((u) => `${u.unit} ${u.note || ''}`), ...(br0.enemyUnits || []).map((u) => String(u.unit || ''))].map((x) => x.replace(/\s+/g, ''));
  const known = (n, w) => facts0.some((x) => x.includes(n) && x.includes(w));
  const ground = (x) => x.replace(/(\d+(?:\.\d+)?)\s*(?:mm|㎜|밀리)\s*([가-힣]{2,6})/g, (m, n, w) => (known(n, w) ? m : '\u0000'))
    .replace(/\s*[,·]\s*\u0000|\u0000\s*[,·]\s*/g, '').replace(/\u0000/g, '').replace(/\s{2,}/g, ' ').trim();
  let dropped = 0;
  const blocks = SECTIONS.map(([k, head]) => {
    const lines = (Array.isArray(j[k]) ? j[k] : typeof j[k] === 'string' ? [j[k]] : []).map((x) => ground(String(x || '').replace(/^[-•·\s]+/, '').trim())).filter((x) => /[가-힣]{2}/.test(x) && x.length >= 8).slice(0, 4) /* 장비를 빼고 「보유」 만 남은 줄은 버린다 */
      .map((x) => (k === 'likely' && !/추정\)?\s*$/.test(x) ? `${x} (추정)` : x));
    const kept = lines.filter((x) => { const c = copied(x, corpus); if (c) dropped++; return !c; });
    return kept.length ? `${head}\n${kept.map((x) => `  - ${x}`).join('\n')}` : '';
  }).filter(Boolean);
  if (!blocks.length) throw new HttpError(502, dropped ? '만든 글이 모두 명령서 문장과 겹쳐 뺐습니다. 다시 시도하세요.' : '자동 작성에 실패했습니다. 다시 시도하세요.');
  return { text: blocks.join('\n\n').slice(0, 4000), dropped, units: f.units.length };
}
