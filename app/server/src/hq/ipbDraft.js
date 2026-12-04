// 문제지 IPB 탭 자동 작성 (③ 지형분석 · ④ 기상 · ⑤ 고가치표적 · ⑥ 민간요소 — 「자동 작성」, 사용자 2026-12-03 「자동 ai 기능도 들어가야 하는거 아냐?」).
//   적 상황 자동 작성 (enemyDraft.js) 과 달리 지형 · 기상은 명령서 (1. 상황 · 부록 정보) 에 적힌 것을 옮겨 정리하는 것이 맞다 — 명령서 글을 준다.
//   고가치표적은 적 편제 · 적 부대 표로 (범주 · 표적명칭). 저장하지 않는다: 화면이 빈 칸에만 넣고 교관이 고친다.
import { P } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { chat, parseJSON, compareEnabled, llmUp, LLM_DOWN } from '../grading/compare.js';
import { orderText } from './bundle.js';
import { hqEditable } from './store.js';
import { echelonOf } from '../../../shared/echelon.js';
import { toMgrs } from '../grading/drawText.js';

// 「대대급」 은 과제의 작전 부대대로 — 중대급 · 대대급 · 연대급 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」). 대대 과제는 글자 그대로
export const ipbSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP 교육의 교관 보조다. 교관이 학생장교에게 줄 문제지의 IPB (전장정보분석) 자료 초안을 쓴다. `
  + '주어진 자료에 있는 내용만 근거로 하고, 없는 지명 · 고지 번호 · 좌표 · 수치 · 시각은 지어내지 않는다 (모르면 빈 문자열). '
  + '한국군 교리 용어로 짧게, 개조식으로 쓴다. 반드시 JSON 객체만 출력한다 (설명 · 코드펜스 금지).';

const KINDS = {
  terrain: {
    fields: ['obs', 'cover', 'obst', 'key', 'avenue', 'sum'],
    ask: '지형분석 (OCOKA) 칸을 채운다 — 명령서의 지형 · 작전지역 서술에서.\n'
      + '- obs: 관측 · 사계 / - cover: 은폐 · 엄폐 / - obst: 장애물 (하천 · 산악 · 도로 · 인공 장애물) / - key: 핵심지형 (고지 · 교차로 등) / - avenue: 접근로 (적 · 아군) / - sum: 종합 (작전에 주는 영향)\n'
      + '출력 (JSON만): {"obs":"…","cover":"…","obst":"…","key":"…","avenue":"…","sum":"…"}',
  },
  weather: {
    fields: ['date', 'bmnt', 'rise', 'set', 'eent', 'mrise', 'mset', 'moon', 'vis', 'wind', 'temp', 'hum', 'rain', 'snow', 'cloud', 'effect'],
    ask: '기상 칸을 채운다 — 명령서의 기상 · 광명 서술에서 (적혀 있지 않은 값은 빈 문자열).\n'
      + '- date: 일자 / bmnt · rise (일출) · set (일몰) · eent · mrise (월출) · mset (월몰): "HH:MM" / moon: 월광 / vis: 시계 / wind: 바람 / temp: 기온 / hum: 습도 / rain: 강우 / snow: 강설 · 결빙 / cloud: 구름 / effect: 작전 영향 (개조식)\n'
      + '출력 (JSON만): {"date":"","bmnt":"","rise":"","set":"","eent":"","mrise":"","mset":"","moon":"","vis":"","wind":"","temp":"","hum":"","rain":"","snow":"","cloud":"","effect":""}',
  },
  hvt: {
    rows: true,
    ask: '적 편제 · 적 부대 목록에서 고가치표적 (HVT) 을 고른다 — 적 지휘관이 임무 수행에 꼭 필요한 자산 (지휘소 · 포병 · 방공 · 정찰 · 공병 · 예비대 · 군수 등).\n'
      // 위치는 표에 적지 않는다 — 줄을 지도의 적 부대에 잇고 (unit) 화면이 그 부대의 좌표를 보여 준다 (사용자 2026-12-04 「진짜 좌표 필요없어?」 → 지도와 한 곳에서)
      + '범주는 지휘통제 · 정보 · 기동 · 화력 · 방호 · 작전지속지원 중 하나. 적에게 중요한 차례대로 쓴다. unit 은 그 표적에 해당하는 「적 부대 목록」 줄의 번호 (U1 …) — 목록에 해당 부대가 없으면 빈 문자열 (지어내지 않는다). 5~12개.\n'
      + '출력 (JSON만): {"rows":[{"cat":"화력","name":"…","unit":"U3","note":"까닭 한 줄"}]}',
  },
};
// ⑥ 민간요소 (2026-12-03 「상급 작전명령서 기준으로 전체가 자동 작성」): 명령서에 적힌 것만 — 명령서에 없는 인구 · 시설 · 기관은 쓰지 않는다 (없으면 빈 칸)
KINDS.civil = {
  fields: ['area', 'struct', 'cap', 'org', 'people', 'event', 'effect'],
  ask: '민간요소 (ASCOPE) 칸을 채운다 — 명령서의 1. 상황 (민간 고려요소) · 협조지시 · 민사 · 지속지원 서술과 지명에서. 명령서에 적혀 있지 않은 인구 수 · 시설 · 기관 · 행사는 쓰지 않는다 (그 칸은 빈 문자열).\n'
    + '- area: 지역 (행정구역 · 주거 지역) / - struct: 시설 (관공서 · 경찰 · 병원 · 학교 · 교량 · 발전 · 통신) / - cap: 능력 (의료 · 급수 · 전력 · 수송) / - org: 조직 (지방자치단체 · 경찰 · 소방 · 민간 단체) / - people: 주민 (인구 · 분포 · 피난민) / - event: 사건 (작전에 영향을 주는 일) / - effect: 작전 영향 (개조식)\n'
    + '출력 (JSON만): {"area":"","struct":"","cap":"","org":"","people":"","event":"","effect":""}',
};
const CATS = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];

export function source(t) { // 지형분석 표의 AI 칸 (hq/terrainDraft.js) 도 같은 명령서 글을 쓴다
  const br = P(t.brief, {}), b = P(t.hq_bundle, {});
  const order = [t.hq_order, b.manual_opord ? orderText(b) : ''].filter(Boolean).join('\n').slice(0, 14000);
  const oob = (br.enemyOob || []).slice(0, 60).map((u) => `${'  '.repeat(Math.min(Number(u.depth) || 0, 5))}${u.unit}${u.count > 1 ? ` ×${u.count}` : ''}${u.echelon ? ` (${u.echelon})` : ''}${u.note ? ` — ${u.note}` : ''}`).join('\n');
  // 지도에 놓인 적 부대는 좌표 (MGRS) 도 함께 — 고가치표적의 위치 칸이 모두 비어 나왔다 (사용자 2026-12-03 「위치가 다 비어있네」)
  const mg = (u) => (Array.isArray(u.lnglat) && Number.isFinite(Number(u.lnglat[0])) ? toMgrs(Number(u.lnglat[0]), Number(u.lnglat[1])) : '');
  const list = (br.enemyUnits || []).slice(0, 60);
  const units = list.map((u, i) => `U${i + 1} ${u.unit}${u.echelon ? ` (${u.echelon})` : ''}${u.estimated ? ' 추정' : ''}${mg(u) ? ` @ ${mg(u)}` : ''}`).join('\n');
  const placed = list.map((u, i) => ({ n: 'U' + (i + 1), id: u.id, name: String(u.unit || ''), mgrs: mg(u) })).filter((u) => u.mgrs && u.id);
  return { placed, order, oob, units, enemy: String(t.enemy_info || br.enemy || '').slice(0, 4000), area: t.area || '', type: t.type === 'def' ? '방어' : '공격', ours: br.oursUnit || t.unit || '' };
}

export async function ipbDraft(id, kind) {
  const K = KINDS[kind];
  if (!K) throw new HttpError(400, '자동 작성할 수 없는 탭입니다');
  const t = taskOf(id);
  hqEditable(t);
  const s = source(t);
  if (kind === 'hvt' ? !s.oob && !s.units : !s.order) throw new HttpError(409, kind === 'hvt' ? '적 편제가 비어 있어 채울 자료가 없습니다.' : '명령서가 없어 채울 자료가 없습니다.');
  if (!compareEnabled || !(await llmUp(true))) throw new HttpError(503, LLM_DOWN);
  const prompt = `우리 부대: ${s.ours} (${s.type} 작전) · 작전지역: ${s.area || '—'}\n\n`
    + (kind === 'hvt' ? `적 편제 (들여쓰기 = 예하):\n${s.oob || '없음'}\n\n적 부대 목록:\n${s.units || '없음'}\n\n적 상황:\n${s.enemy || '없음'}\n\n${s.order ? `상급부대 작전명령서 (적 상황 · 위치 참고):\n${s.order.slice(0, 6000)}\n\n` : ''}`
      : `상급부대 작전명령서:\n${s.order}\n\n`)
    + K.ask;
  const j = parseJSON(await chat(ipbSystem(t.unit), prompt, 2000));
  if (!j || typeof j !== 'object') throw new HttpError(502, '자동 작성에 실패했습니다. 다시 시도하세요.');
  if (K.rows) {
    const byN = new Map(s.placed.map((u) => [u.n, u.id]));
    const rows = (Array.isArray(j.rows) ? j.rows : []).slice(0, 20).map((r) => ({ cat: CATS.includes(r?.cat) ? r.cat : '', name: String(r?.name || '').slice(0, 200), unit: byN.get(String(r?.unit || '').trim().toUpperCase()) || '', note: String(r?.note || '').slice(0, 200) })).filter((r) => r.name.trim());
    if (!rows.length) throw new HttpError(502, '자동 작성에 실패했습니다. 다시 시도하세요.');
    // 모델이 부대를 고르지 않아도: 표적 이름이 지도의 적 부대 이름을 품고 있으면 그 부대 (「적 122mm 포병대대」 ↔ 「122mm」)
    const key = (x) => String(x || '').replace(/^적\s*/, '').replace(/\s+/g, '').toLowerCase();
    for (const r of rows) {
      if (r.unit) continue;
      const n = key(r.name);
      const hit = s.placed.find((u) => key(u.name) === n) || s.placed.find((u) => key(u.name).length >= 3 && (n.includes(key(u.name)) || key(u.name).includes(n)));
      if (hit) r.unit = hit.id;
    }
    return { rows };
  }
  const out = Object.fromEntries(K.fields.map((f) => [f, String(j[f] ?? '').trim().slice(0, 4000)]).filter(([, v]) => v));
  if (!Object.keys(out).length) throw new HttpError(502, '명령서에서 채울 내용을 찾지 못했습니다.');
  return { fields: out };
}
