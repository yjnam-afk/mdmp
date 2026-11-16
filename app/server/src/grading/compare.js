// AI 비교 (답안 평가): the task's 답안지 (교관 모범답안 — the is_key submission written in the student 1~7단계 screens, or the
// imported 답안지 문서 tasks.key_bundle as the 7단계 text) compared with one student's answer item by item (shared answerItems:
// the same labelled items both are read into), by the company's vLLM (figureRead.js와 같은 서버 · 모델 — MDMP_LLM_URL '' = 끔).
// One call per rubric tab (1 · 2 · 3 · 4 · 5~6 · 7단계 — at most 6), in parallel; each returns the items' verdicts
// (일치 · 부분 · 누락 · 상이 + what is missing or wrong, ≤120자) and a one-line summary. 영역 등급은 AI 가 고르지 않는다 —
// 판정 × 항목 가중치 (shared verdictGrade · rubric.itemW) 로 계산해 같은 판정이면 늘 같은 등급 (교관 2026-11-01 「다 고쳐」).
// 문제지 (상급부대 명령 · 적 상황 · 우리 부대) 도 함께 보낸다 — 답안지와 달라도 문제지 상황에서 타당한 방책 · 판단은 상이 대신 부분.
// 한 번 더 (7번째): 답안 전체를 훑어 루브릭의 치명적 오류 (의도–실시 불일치 · 필수과업 누락 …) 에 해당하는지 근거와 함께 제안.
// 루브릭 수준 판단 (사용자 2026-11-16 「답안 평가에는 모범답안만 활용된 듯한 느낌」): 영역마다 교관이 쓴 수준 문구 (A · B · C · D) 로 이 답안이
//   어느 수준인지와 근거도 받는다 (level · levelWhy). 등급은 그대로 판정 × 가중치로 계산하고 (같은 판정 = 같은 등급), 수준 판단은 화면에
//   나란히 보여 둘이 다르면 교관이 확인한다. 7번째 호출에서 공통 지표 6개 (용어 · 부호 …) 의 양호 · 보완 제안도 받는다 (common).
// The result is a suggestion the instructor confirms ([확인]) — it never writes the grade itself.
import { GRADES, COMMON, answerItems, verdictGrade, itemWeight, levelsText, mainCoaOf } from '../../../shared/mdmp.js';
import { drawingItems } from './drawText.js';

const LLM = (process.env.MDMP_LLM_URL ?? 'http://10.100.110.54:9020').replace(/\/$/, '');
const MODEL = process.env.MDMP_LLM_MODEL || 'gemma-4-26b';
export const compareEnabled = !!LLM;

export const VERDICTS = ['일치', '부분', '누락', '상이'];
const TAB_NAME = ['1단계 계획·명령수령', '2단계 임무분석', '3단계 방책수립', '4단계 방책분석', '5·6단계 방책비교·승인', '7단계 명령완성'];
const SYSTEM = '너는 한국군 대대급 MDMP(군사의사결정과정) 교육의 채점 보조다. 교관이 쓴 답안지(모범답안)와 학생장교의 답안을 항목별로 비교해 교관이 확인할 초안을 만든다. '
  + '표현이 달라도 핵심 내용(부대 · 시간 · 장소 · 과업 · 목적 · 수치)이 같으면 일치, 일부만 같거나 빠진 요소가 있으면 부분, 학생이 쓰지 않았거나 (미기재)이면 누락, '
  + '썼지만 답안지와 다른 내용 · 틀린 내용이면 상이. note에는 무엇이 빠졌는지 · 무엇이 다른지만 120자 이내로 쓰고 일치면 빈 문자열. '
  + '답안지에 (미기재)인 항목은 학생 답안의 타당성만 보고 판정한다. '
  + '문제지 (상급부대 명령 · 적 상황 · 우리 부대) 가 주어지면 함께 본다: 방책 · 작전개념 · 도/서식 · 전술 판단처럼 정답이 하나가 아닌 항목은 답안지와 달라도 '
  + '문제지 상황 · 교리에 비추어 타당하면 상이가 아니라 부분으로 보고 note 에 「답안지와 다르나 타당: …」 이라 쓴다. 문제지 · 상급부대 명령과 어긋나는 것은 상이. '
  + '「도/서식 · …」 항목은 지도에 그린 부호 · 통제수단 목록이다 (한 줄 = 종류 「이름」 @ MGRS 100 m 위치): 답안지에 있는데 학생에게 없는 부대 · 통제수단, '
  + '위치가 1 km 넘게 다른 것 (MGRS 숫자 차이 10 = 1 km), 학생에게만 있는 엉뚱한 것을 짚는다 — 이름 · 표기가 조금 달라도 같은 것이면 같다고 본다. '
  + '반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';

const clip = (t, n) => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
// {task, area, areaIndex, items:[{label, key:text, stu:text}]} → prompt text
function userPrompt(ctx, tab, items) {
  const a = ctx.area;
  // 도/서식 항목은 줄 목록 그대로 (줄바꿈 유지 · 길게)
  const cl = (t, n, draw) => (draw ? String(t || '').trim().slice(0, n * 2) : clip(t, n));
  const lines = items.map((x, i) => { const d = /^도\/서식/.test(x.label); return `${i + 1}. [${x.label}]${x.w >= 3 ? ' (핵심 항목)' : ''}\n  답안지: ${cl(x.ref, 1500, d) || '(미기재)'}\n  학생: ${cl(x.stu, 1200, d) || '(미기재)'}`; }).join('\n');
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n`
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n\n` : '')
    + `비교 단계: ${TAB_NAME[tab]}\n평가 영역: ${a.name} — ${a.desc || ''}\n`
    + (levelsText(a) ? `교관 루브릭 수준 (판정에 반영 — A 수준이면 일치, B · C 수준이면 부분, D 수준 · 어긋나면 상이):\n${levelsText(a)}\n` : '')
    + `\n항목:\n${lines}\n\n`
    + `출력 형식 (JSON만):\n{"items":[{"item":"항목 이름(위 [ ] 안 그대로)","verdict":"일치|부분|누락|상이","note":"빠진 것 · 다른 것 (120자 이내, 일치면 \\"\\")"}],`
    + `"summary":"이 영역 답안의 잘된 점 · 부족한 점 한 줄 (80자 이내)"`
    + (levelsText(a) ? `,"level":"A|B|C|D (위 교관 루브릭 수준 문구 가운데 이 답안 전체에 가장 맞는 것)","levelWhy":"그 수준으로 본 근거 — 수준 문구의 어느 부분에 해당하는지 (100자 이내)"` : '')
    + `}\n항목 ${items.length}개 모두 포함한다.`;
}
export async function chat(system, user, maxTokens = 2500) {
  const r = await fetch(LLM + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
  if (!r.ok) throw new Error('사내 AI 응답 오류 (' + r.status + ')');
  return (await r.json()).choices?.[0]?.message?.content || '';
}
// the model's text → the JSON object in it (code fences · leading prose tolerated)
export function parseJSON(t) {
  const s = String(t).replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI 응답을 읽을 수 없습니다');
  return JSON.parse(s.slice(a, b + 1));
}
const norm = (x) => String(x || '').replace(/[^0-9A-Za-z가-힣]/g, '');

// 치명적 오류 (루브릭 fatal) — 답안 전체에서 단계 사이를 잇는 항목만 추려 한 번 더 묻는다
const FATAL_KEYS = /^(msn\.(essential|mission|intent)|coa\.concept|war\.revised|dec\.(approved|decision)|ord\.|draw\.(friendly|fire|obstacle|c2))/;
const FATAL_SYSTEM = '너는 한국군 대대급 MDMP 교육의 채점 보조다. 학생장교 답안 전체를 보고, 교관이 정한 치명적 오류 목록 가운데 이 답안에 실제로 해당하는 것만 고른다. '
  + '확실한 근거 (어느 단계의 무엇이 무엇과 어긋나는지) 가 있을 때만 고르고, 애매하면 고르지 않는다. '
  + '공통 지표는 답안 전체를 보고 지표마다 양호 또는 보완을 고르고 근거를 쓴다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';
// 공통 지표 (루브릭 · 가중치 없음 — 교관이 양호 · 보완 표시): AI 가 볼 뜻
const COMMON_MEAN = {
  '용어 · 부호': '군사 용어 · 작전 부호를 교리대로 정확히 썼는가', '단계 간 연계': '앞 단계 결과 (과업 · 의도 · 방책 · 워게임) 가 다음 단계와 명령에 이어지는가',
  '적합성': '방책이 임무 · 지휘관 의도를 달성하는가', '효율성': '가용 전투력 · 시간을 낭비 없이 쓰는가',
  '차별성': '방책들이 서로 뚜렷이 다른가', '실현가능성': '가용 자원 · 시간 · 지형으로 실제 수행할 수 있는가'
};
function fatalPrompt(ctx, fatal, stuItems, keyItems) {
  const line = (x) => `- [${x.label}] ${clip(x.text, /^도\/서식/.test(x.label) ? 900 : 500) || '(미기재)'}`;
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n`
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n` : '')
    + (fatal.length ? `\n치명적 오류 목록: ${fatal.map((f) => `「${f}」`).join(' · ')}\n` : '')
    + `\n공통 지표: ${COMMON.map((c) => `「${c}」 ${COMMON_MEAN[c] || ''}`).join(' / ')}\n`
    + (keyItems.length ? `\n답안지 (모범답안 · 참고):\n${keyItems.map(line).join('\n')}\n` : '')
    + `\n학생 답안:\n${stuItems.map(line).join('\n')}\n\n`
    + `출력 형식 (JSON만):\n{"fatal":[{"name":"목록의 이름 그대로","note":"근거 (120자 이내)"}],"common":[{"name":"공통 지표 이름 그대로","mark":"양호|보완","note":"근거 (80자 이내)"}]}\n치명적 오류가 없으면 "fatal":[] · 공통 지표는 ${COMMON.length}개 모두.`;
}

// steps (student) · keySteps (답안지, student form) · keyText (답안지 문서 — the 7단계 reference when the form is empty) · problem (문제지 글)
// → { items:[{tab, key, item, verdict, note}], areas:{i:{grade, gradeIndex, pct, counts, reason}}, fatal:[{name, note}], skipped:[tab…], calls }
export async function compareAnswer({ task, rubric, steps, coas, keySteps, keyCoas, keyText, draw = null, keyDraw = null, problem = '' }) {
  if (!LLM) throw new Error('사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  const def = task.type === 'def';
  // 도/서식 (그린 부호 · 통제수단 · 전투편성) 도 3단계 항목으로 — draw = { overlays, orgs } (학생) · keyDraw (답안지)
  const stu = [...answerItems(steps, coas, def), ...(draw ? drawingItems(steps, draw.overlays, draw.orgs) : [])];
  const key = keySteps || keyDraw ? [...(keySteps ? answerItems(keySteps, keyCoas || coas, def) : []), ...(keyDraw ? drawingItems(keySteps || {}, keyDraw.overlays, keyDraw.orgs) : [])] : [];
  // 답안지가 방책 하나 (모범답안 = 승인 방책) 면 학생의 승인 방책과 견준다 — 「작전개념 (방책 1)」 → 「작전개념 (방책 n)」
  const kc = keyCoas || [];
  const appr = mainCoaOf(steps, coas); // 승인 방책 — 7단계 · 교관 보기와 같은 규칙 (shared/mdmp.js · 전에는 결심 글을 보지 않았다)
  const relabel = kc.length === 1 && kc[0] !== appr ? (l) => l.replace(`(방책 ${kc[0]})`, `(방책 ${appr})`) : (l) => l;
  const keyBy = new Map(key.map((x) => [relabel(x.label), x.text]));
  const ctx = { code: task.code, title: task.title, type: task.type, problem: String(problem || '').trim().slice(0, 6000) };
  const tabs = [0, 1, 2, 3, 4, 5].filter((tab) => rubric.areas[tab]);
  const items = [], areas = {}, skipped = [], errors = [];
  let fatal = [], common = [];
  const fatalList = Array.isArray(rubric.fatal) ? rubric.fatal : [];
  const fatalCall = async () => {
    try {
      const j = parseJSON(await chat(FATAL_SYSTEM, fatalPrompt(ctx, fatalList, stu.filter((x) => FATAL_KEYS.test(x.key)), key.filter((x) => FATAL_KEYS.test(x.key) && x.text))));
      const seen = new Set();
      fatal = (Array.isArray(j.fatal) ? j.fatal : []).map((f) => ({ name: String(f?.name || '').trim(), note: clip(f?.note, 120) }))
        .map((f) => ({ ...f, name: fatalList.find((n) => norm(n) === norm(f.name)) || '' }))
        .filter((f) => f.name && !seen.has(f.name) && seen.add(f.name));
      // 공통 지표 제안: COMMON 순서 (화면 · 교관 표시와 같은 칸) · 양호 = 1 · 보완 = 2 (교관 표시 값과 같은 수)
      common = COMMON.map((c, i) => { const m = (Array.isArray(j.common) ? j.common : []).find((x) => norm(x?.name) === norm(c));
        const v = m && ['양호', '보완'].includes(String(m.mark || '').trim()) ? String(m.mark).trim() : null;
        return v ? { i, name: c, mark: v === '양호' ? 1 : 2, note: clip(m.note, 80) } : null; }).filter(Boolean);
    } catch (e) { errors.push(`치명적 오류 · 공통 지표 확인: ${e.message}`); }
  };
  await Promise.all([fatalCall(), ...tabs.map(async (tab) => {
    // 학생 · 답안지 둘 다 비어 있는 항목 (쓰지 않은 방책 3 · 기타 결과물 …) 은 묻지도 세지도 않는다
    // 7단계: the 답안지 문서's order text stands for every item when the form has nothing for it
    const list = stu.filter((x) => x.tab === tab)
      .map((x) => ({ label: x.label, key: x.key, w: itemWeight(rubric, x.key), stu: x.text, ref: keyBy.get(x.label) || (tab === 5 && keyText ? '(답안지 문서 전문 참조) ' + keyText : '') }))
      .filter((x) => (x.stu || x.ref) && x.w > 0); // 가중치 0 (체크 여부 · 칸 수만 세는 표 · 계산값 …) 은 묻지 않는다
    if (!list.some((x) => x.ref)) { skipped.push(tab); return; }
    try {
      const j = parseJSON(await chat(SYSTEM, userPrompt({ ...ctx, area: rubric.areas[tab] }, tab, list)));
      const got = Array.isArray(j.items) ? j.items : [];
      const mine = [];
      list.forEach((x, i) => {
        // by name (「1. [지휘관 최초 계획지침]」 · spacing tolerated), else by position when the model answered every item in order
        const nl = norm(x.label);
        const m = got.find((g) => g && norm(g.item) === nl) || got.find((g) => g && nl && norm(g.item).includes(nl)) || (got.length === list.length ? got[i] : null);
        const v = m && VERDICTS.includes(String(m.verdict || '').trim()) ? String(m.verdict).trim() : (x.stu ? null : '누락');
        if (v) mine.push({ tab, key: x.key, item: x.label, verdict: v, note: v === '일치' ? '' : clip(m?.note, 120) });
      });
      items.push(...mine);
      if (!mine.length) { errors.push(`${TAB_NAME[tab]}: 항목을 읽지 못함 (${got.length}개 응답)`); return; }
      // 판정을 다 못 받은 항목이 있으면 등급은 내지 않는다 (빠진 항목 없이 센 등급만)
      if (mine.length < list.length) { errors.push(`${TAB_NAME[tab]}: 항목 ${list.length}개 중 ${mine.length}개만 판정 — 등급 제안 없음`); return; }
      const g = verdictGrade(mine, rubric);
      if (g && GRADES[g.gradeIndex]) {
        const c = g.counts;
        const lv = String(j.level || '').trim().toUpperCase().slice(0, 1);
        areas[tab] = { grade: GRADES[g.gradeIndex][0], gradeIndex: g.gradeIndex, pct: g.pct, counts: c,
          ...(levelsText(rubric.areas[tab]) && ['A', 'B', 'C', 'D'].includes(lv) ? { level: lv, levelWhy: clip(j.levelWhy, 100) } : {}),
          reason: `가중 득점 ${g.pct}% (일치 ${c['일치']} · 부분 ${c['부분']} · 누락 ${c['누락']} · 상이 ${c['상이']})${j.summary ? ' — ' + clip(j.summary, 80) : ''}` };
      }
    } catch (e) { errors.push(`${TAB_NAME[tab]}: ${e.message}`); }
  })]);
  if (!items.length && errors.length) throw new Error(errors[0]);
  items.sort((a, b) => a.tab - b.tab);
  return { items, areas, fatal, common, skipped: skipped.sort(), errors, calls: tabs.length - skipped.length + 1, model: MODEL };
}
