// 문제지 IPB 탭 자동 작성 (③ 지형분석 · ④ 기상 · ⑤ 고가치표적 — 「자동 작성」, 사용자 2026-12-03 「자동 ai 기능도 들어가야 하는거 아냐?」).
//   적 상황 자동 작성 (enemyDraft.js) 과 달리 지형 · 기상은 명령서 (1. 상황 · 부록 정보) 에 적힌 것을 옮겨 정리하는 것이 맞다 — 명령서 글을 준다.
//   고가치표적은 적 편제 · 적 부대 표로 (범주 · 표적명칭). 저장하지 않는다: 화면이 빈 칸에만 넣고 교관이 고친다.
import { P } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { chat, parseJSON, compareEnabled, llmUp, LLM_DOWN } from '../grading/compare.js';
import { orderText } from './bundle.js';
import { hqEditable } from './store.js';

const SYSTEM = '너는 한국군 대대급 MDMP 교육의 교관 보조다. 교관이 학생장교에게 줄 문제지의 IPB (전장정보분석) 자료 초안을 쓴다. '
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
      + '범주는 지휘통제 · 정보 · 기동 · 화력 · 방호 · 작전지속지원 중 하나. 위치는 자료에 MGRS 가 있을 때만. 5~12개.\n'
      + '출력 (JSON만): {"rows":[{"cat":"화력","name":"…","loc":"","note":"까닭 한 줄"}]}',
  },
};
const CATS = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];

function source(t) {
  const br = P(t.brief, {}), b = P(t.hq_bundle, {});
  const order = [t.hq_order, b.manual_opord ? orderText(b) : ''].filter(Boolean).join('\n').slice(0, 14000);
  const oob = (br.enemyOob || []).slice(0, 60).map((u) => `${'  '.repeat(Math.min(Number(u.depth) || 0, 5))}${u.unit}${u.count > 1 ? ` ×${u.count}` : ''}${u.echelon ? ` (${u.echelon})` : ''}${u.note ? ` — ${u.note}` : ''}`).join('\n');
  const units = (br.enemyUnits || []).slice(0, 60).map((u) => `${u.unit}${u.echelon ? ` (${u.echelon})` : ''}${u.estimated ? ' 추정' : ''}`).join('\n');
  return { order, oob, units, enemy: String(t.enemy_info || br.enemy || '').slice(0, 4000), area: t.area || '', type: t.type === 'def' ? '방어' : '공격', ours: br.oursUnit || t.unit || '' };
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
    + (kind === 'hvt' ? `적 편제 (들여쓰기 = 예하):\n${s.oob || '없음'}\n\n적 부대 목록:\n${s.units || '없음'}\n\n적 상황:\n${s.enemy || '없음'}\n\n`
      : `상급부대 작전명령서:\n${s.order}\n\n`)
    + K.ask;
  const j = parseJSON(await chat(SYSTEM, prompt, 2000));
  if (!j || typeof j !== 'object') throw new HttpError(502, '자동 작성에 실패했습니다. 다시 시도하세요.');
  if (K.rows) {
    const rows = (Array.isArray(j.rows) ? j.rows : []).slice(0, 20).map((r) => ({ cat: CATS.includes(r?.cat) ? r.cat : '', name: String(r?.name || '').slice(0, 200), loc: String(r?.loc || '').slice(0, 200), note: String(r?.note || '').slice(0, 200) })).filter((r) => r.name.trim());
    if (!rows.length) throw new HttpError(502, '자동 작성에 실패했습니다. 다시 시도하세요.');
    return { rows };
  }
  const out = Object.fromEntries(K.fields.map((f) => [f, String(j[f] ?? '').trim().slice(0, 4000)]).filter(([, v]) => v));
  if (!Object.keys(out).length) throw new HttpError(502, '명령서에서 채울 내용을 찾지 못했습니다.');
  return { fields: out };
}
