// 문제지 「지형분석」 탭 표의 AI 칸 (사내 AI) — 표의 「아군 영향 · 적 영향 · 활용」 · 「종합」 의 영향 칸과 지형 평가 결론 · 전에 글 칸에 있던 메모를 표의 행으로 옮기기.
//   (사용자 2026-12-03 「지형분석은 지도는 들어갔으나. 가장 중요한 영역은 여전히 텍스트필드잖아」 「메모는 왜 있는거지?」 「제대로 ipb 해주고 가독력도 올려주고」)
//   POST /api/tasks/:id/terrain/draft { kind, rows? } (map/terrain.js) — 하위 탭마다 한 번:
//     kind O · C · Ob · K   rows = [{ n (번호), loc (위치 · 지형명), an (분석 — aetem 숫자로 만든 글) }] → { cells: { n: { blue, red, use } } }  (K 는 blue = 아군 점령 시 · red = 적 점령 시)
//     kind S                rows = [{ n (O · C · Ob · K · A), an (핵심 사실) }] → { cells: { n: { blue, red } }, concl: { good, bad, key } }
//     kind memo             (rows 없음 — 저장된 brief.ipb.terrain 의 obs · cover · obst · key 글) → { rows: { O, C, Ob, K }, rest }
//   주는 것 = 그 행의 번호 · 위치 · 수치 + 명령서 글뿐. 근거가 없으면 빈 칸 (지어내지 않는다). 칸마다 40자 · 명사형 종결. 저장하지 않는다 — 화면이 빈 칸에만 넣는다 (교관이 고친 칸은 그대로).
//   순수 부분 (프롬프트 · 응답 읽기) 은 chat 을 넘겨받아 시험한다 (test/terrainRows.test.js)
import { P } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { chat, parseJSON, compareEnabled, llmUp, LLM_DOWN } from '../grading/compare.js';
import { hqEditable } from './store.js';
import { ipbSystem, source } from './ipbDraft.js';
import { gridPoints } from './orderGeo.js';
import { draftCells, draftSum, memoRows, vetCells, S_KEYS, S_NAMES, CELL_MAX } from '../../../shared/terrainRows.js';

const TAB_NAME = { O: '관측·사계', C: '은폐·엄폐', Ob: '장애물', K: '중요지형지물' };
const RULE = `- 칸마다 ${CELL_MAX}자 이내, 개조식 1~2개, 명사형으로 끝낸다 (「~ 가능」 「~ 제한」 「~ 필요」 「~ 유리」).\n`
  + '- 근거는 그 행의 위치 · 유형 · 수치와 위 명령서 글이다. 행의 수치 · 유형에서 전술적으로 따라오는 영향은 쓴다 (예: 협소 도로 → 기동 정체 · 장애물 설치 적지 / 표고 높은 봉우리 → 감시 · 화력유도 유리 / 긴 노출 구간 → 관측 · 사격에 취약).\n'
  + '- 「(작전지역 밖)」 이라고 적힌 지형도 같은 방법으로 쓴다 (작전지역 가까이의 지형이다). 칸마다 그 행의 지형 이름 · 번호를 주어로 쓴다 (「752고지 점령 시 …」 「A1 의 3.1 km 구간 …」 「도로 협소 구간 …」) — 「작전지역 인접 지형」 처럼 이름 없이 가리키지 않는다.\n'
  + '- blue 를 쓴 행은 red 도 쓴다 (같은 지형을 적이 쓰면 아군이 받는 불리 · 그 지형이 적에게 주는 제한).\n'
  + '- 행에 위치도 분석도 없고 (「—」) 명령서에도 그 지형 이야기가 없으면 그 칸은 빈 문자열로 둔다.\n'
  + '- 행과 명령서에 없는 지명 · 고지 번호 · 좌표 · 거리 · 시간을 새로 쓰지 않는다. 행의 분석 글을 그대로 되풀이하지 않는다 (영향 · 쓰임을 쓴다). 여러 행에 같은 문장을 되풀이하지 않는다.\n'
  // 빈말 막기 (사용자 2026-12-03 인수인계 「AI가 쓴 영향·활용 문장이 빈말 (「기동 정체 및 화력 집중 취약」 류) 인지」): 칸마다 그 행의 지명 · 번호 · 수치를 하나 이상 넣게 한다
  + '- 칸마다 그 행에 적힌 지명 (고지 · 도로 · 마을 이름) · 접근로 번호 (A1 …) · 수치 (표고 · 폭 · 거리) 가운데 하나 이상을 넣어 쓴다. 어느 지형에나 들어맞는 말만으로 된 칸 (「기동 정체 및 화력 집중 취약」 「관측 및 감시 가능」 「작전지역 인접 지형 활용 가능」) 은 쓰지 않는다 — 그렇게밖에 쓸 수 없으면 빈 문자열로 둔다.\n';
// 뜻이 뒤집히지 않게 (검수 2026-12-03 — 적 접근로를 아군 기동로로 쓰거나, 적이 노출되는 것을 아군의 취약으로 쓰거나, 표고 숫자로 없는 고지 이름을 만든 일)
const RULE_RT = '- 번호가 A 로 시작하는 행은 적이 쓰는 접근로다 (아군의 기동로가 아니다). 「관측 a / b km」 = 전체 b km 가운데 아군 관측소에서 보이는 구간 a km · 「사각」 = 안 보이는 구간 · 「노출」 = 가려지지 않는 구간이다. blue = 아군이 그 구간을 관측 · 사격할 수 있는 정도 (적이 노출될수록 아군에 유리) · red = 적이 받는 노출 · 속도 제한 · use = 아군의 감시 · 화력 · 장애물 계획. 아군이 그 길로 기동한다고 쓰지 않는다.\n'
  + '- 표고 숫자로 「669m 고지」 같은 새 이름을 만들지 않는다 (지형 이름은 행의 위치 칸에 적힌 그대로). 「2 km 안 접근로」 는 거리만 잰 것이다 — 「통제」 「차단」 의 근거로 쓰지 않는다.\n';
const line = (x, n) => String(x ?? '').replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const head = (s) => `우리 부대: ${s.ours || '—'} (${s.type} 작전) · 작전지역: ${s.area || '—'}\n\n상급부대 작전명령서:\n${String(s.order || '').slice(0, 9000) || '없음'}\n\n`;

// 하위 탭 하나의 프롬프트 (rows = [{ n, loc, an }] — 번호가 열쇠)
export function cellsPrompt(kind, rows, s) {
  const k = kind === 'K';
  return head(s) + `지형분석 「${TAB_NAME[kind]}」 표의 행 (번호 | ${k ? '지형명' : '위치'} | ${k ? '선정 사유 · 2 km 안 접근로' : '분석'}):\n`
    + rows.map((r) => `${r.n} | ${r.loc || '—'} | ${r.an || '—'}`).join('\n') + '\n\n'
    + (k ? `행마다 blue (아군이 점령했을 때 ${s.type} 작전에 주는 이점) · red (적이 점령했을 때 아군에 주는 위협) 를 쓴다.\n` : `행마다 blue (아군 ${s.type} 작전에 주는 영향) · red (적에게 주는 영향) · use (아군이 이 지형을 쓰는 방법) 를 쓴다.\n`)
    + RULE + RULE_RT + `출력 (JSON만): {${rows.slice(0, 2).map((r) => `"${r.n}":{"blue":"","red":""${k ? '' : ',"use":""'}}`).join(',')}${rows.length > 2 ? ', …' : ''}}`;
}
export function sumPrompt(rows, s) {
  const w = s.type === '방어' ? '방어' : '공격';
  return head(s) + '지형분석 종합 — 요소별 핵심 사실 (지형 자료에서 계산한 것):\n'
    + S_KEYS.map((k) => `${k} ${S_NAMES[k]} | ${line(rows.find((r) => r.n === k)?.an, 400) || '—'}`).join('\n') + '\n\n'
    + '1) rows: 요소마다 blue (아군 영향) · red (적 영향). 핵심 사실이 「—」 이고 명령서에도 근거가 없으면 빈 문자열.\n'
    + `2) concl: 지형 평가 결론 세 줄 — good (${w}에 유리한 점) · bad (${w}에 불리한 점) · key (결정적 지형 — 위 사실 · 명령서에 나온 지형 이름으로). 줄마다 60자 이내.\n`
    + '- 「노출 구간 n km」 는 적이 가려지지 않고 드러나는 길이다 — 은폐에 유리하다고 쓰지 않는다 (아군의 관측 · 사격에 유리 · 적에게 불리).\n'
    + '- 접근로 · 도로의 쓰임 (주타격 · 보조타격 · 침투) 은 명령서가 그렇게 적은 것만 쓴다 (다른 축선의 도로를 주타격에 붙이지 않는다). 핵심 사실에 「도하 0회」 면 도하를 근거로 쓰지 않는다.\n'
    + RULE + RULE_RT + '출력 (JSON만): {"rows":{"O":{"blue":"","red":""},"C":{"blue":"","red":""},"Ob":{"blue":"","red":""},"K":{"blue":"","red":""},"A":{"blue":"","red":""}},"concl":{"good":"","bad":"","key":""}}';
}
export function memoPrompt(memo) {
  return '아래는 상급부대 명령서에서 옮겨 적은 지형 서술이다 (표 이름: 글). 글을 지형 하나에 한 행씩 나눈다.\n'
    + ['O 관측·사계: ' + (memo.obs || '—'), 'C 은폐·엄폐: ' + (memo.cover || '—'), 'Ob 장애물: ' + (memo.obst || '—'), 'K 중요지형지물: ' + (memo.key || '—')].join('\n') + '\n\n'
    + '- tab: 그 글이 있던 표 (O · C · Ob · K) / name: 지형 이름 (글에 적힌 그대로 — 「A고지」 「6번 도로 교차점」) / grid: 이름 바로 뒤 괄호의 좌표 (글에 적힌 글자 그대로 「DG43235868」 — 없으면 빈 문자열, □ 는 뺀다) / text: 그 지형에 대해 글이 말한 것 (30자 이내 · 명사형 · 글에 없는 말은 덧붙이지 않는다 · 표 이름 「장애물」 「중요지형지물」 을 되풀이하지 않는다 · 이름만 나열된 지형은 빈 문자열)\n'
    + '- 글에 나온 지형을 빠뜨리지 않는다 (「창동리(DG4562), 평촌리(DG4561) 일대 고지군」 은 「창동리 일대 고지군」 「평촌리 일대 고지군」 두 행). 글에 없는 지형 · 좌표를 만들지 않는다. 「—」 인 표는 행을 만들지 않는다.\n'
    // 뜻을 바꾸지 않는다 (검수 2026-12-03): 여러 지형을 묶어 한 번에 말한 글을 지형마다 되풀이해 붙이면 원문에 없는 말이 된다 — 응답에서도 같은 글이 여러 행이면 비운다 (shared memoRows)
    + '- 여러 지형을 묶어 한 번에 말한 글 (「A고지, B고지, C고지 일대 관측 가능」) 은 지형마다 되풀이해 붙이지 않는다 — 그 지형들의 text 는 빈 문자열로 둔다 (이름 · 좌표만).\n'
    + '- rest: 어느 행에도 넣지 못한 문장 (없으면 빈 문자열).\n'
    + '출력 (JSON만): {"rows":[{"tab":"O","name":"","grid":"","text":""}],"rest":""}';
}
const toLL = (g) => gridPoints(g)[0] || null;

// 순수 (chat 을 넘겨받는다): kind · rows · source · memo → 응답 모양. 모델이 JSON 을 못 주면 502
export async function terrainDraftWith(ask, { kind, rows = [], s, memo = {}, unit = '', ring = null }) {
  const sys = ipbSystem(unit);
  const run = async (prompt, max) => { const j = parseJSON(await ask(sys, prompt, max)); if (!j || typeof j !== 'object') throw new HttpError(502, '자동 작성에 실패했습니다.'); return j; };
  if (kind === 'memo') {
    if (!['obs', 'cover', 'obst', 'key'].some((k) => String(memo[k] || '').trim())) return { rows: { O: [], C: [], Ob: [], K: [] }, rest: '' };
    return memoRows(await run(memoPrompt(memo), 2500), memo, toLL, ring);
  }
  if (kind === 'S') {
    const d = draftSum(await run(sumPrompt(rows, s), 1200)), all = rows.map((r) => r.an).join(' ');
    // 응답 거르기 (shared vetCells — 검수 2026-12-03): 요소 칸은 그 요소의 핵심 사실에 없는 수치가 들면 비우고, 결론 줄은 다섯 요소 어디에도 없는 수치가 들면 비운다
    const cells = vetCells(d.rows, Object.fromEntries(rows.map((r) => [r.n, r.an + ' ' + S_NAMES[r.n]])), s.order, ['blue', 'red']);
    const concl = vetCells({ c: d.concl }, { c: all }, s.order, ['good', 'bad', 'key']).c || {};
    return { cells, concl: Object.fromEntries(['good', 'bad', 'key'].map((f) => [f, concl[f] || ''])) };
  }
  if (!TAB_NAME[kind]) throw new HttpError(400, '채울 수 없는 표입니다');
  // 분석 글이 없는 행 (이름만 있는 명령서 행) 은 쓸 근거가 없다 — 넘기지 않는다 (검수 2026-12-03 「분석 칸이 빈 채로 근거 없는 AI 문장」)
  const list = rows.filter((r) => r.n && r.an).slice(0, 40), fields = kind === 'K' ? ['blue', 'red'] : ['blue', 'red', 'use'];
  if (!list.length) return { cells: {} };
  const cells = draftCells(await run(cellsPrompt(kind, list, s), 2500), Object.fromEntries(list.map((r) => [r.n, r.n])), fields, Object.fromEntries(list.map((r) => [r.n, [r.loc, r.an]])));
  return { cells: vetCells(cells, Object.fromEntries(list.map((r) => [r.n, r.n + ' ' + r.loc + ' ' + r.an])), s.order, fields) };
}

export async function terrainDraft(id, body) {
  const t = taskOf(id);
  hqEditable(t);
  const kind = String(body?.kind || '');
  const rows = (Array.isArray(body?.rows) ? body.rows : []).slice(0, 40).map((r) => ({ n: String(r?.n ?? '').replace(/[^\w]/g, '').slice(0, 8), loc: line(r?.loc, 60), an: line(r?.an, kind === 'S' ? 400 : 240) }));
  const tr = P(t.brief, {})?.ipb?.terrain || {};
  const ring = (Array.isArray(body?.ring) ? body.ring : []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).slice(0, 600);
  if (!compareEnabled || !(await llmUp(true))) throw new HttpError(503, LLM_DOWN);
  // MDMP_DEBUG_AI=1: 사내 AI 가 준 글을 거르기 전 그대로 서버 기록에 남긴다 (응답 거르기를 맞출 때 본다 — 평소에는 꺼 둔다)
  const ask = process.env.MDMP_DEBUG_AI ? async (...a) => { const r = await chat(...a); console.log('[terrain/draft ' + kind + '] ' + String(r).slice(0, 3000)); return r; } : chat;
  return terrainDraftWith(ask, { kind, rows, s: source(t), memo: { obs: tr.obs, cover: tr.cover, obst: tr.obst, key: tr.key }, unit: t.unit, ring: ring.length >= 3 ? ring : null });
}
