// AI 비교 (답안 평가): the task's 답안지 (교관 모범답안 — the is_key submission written in the student 1~7단계 screens, or the
// imported 답안지 문서 tasks.key_bundle as the 7단계 text) compared with one student's answer item by item (shared answerItems:
// the same labelled items both are read into), by the company's vLLM (figureRead.js와 같은 서버 · 모델 — MDMP_LLM_URL '' = 끔).
// One call per rubric tab (1 · 2 · 3 · 4 · 5~6 · 7단계 — at most 6), in parallel; each returns the items' verdicts
// (일치 · 부분 · 누락 · 상이 + what is missing or wrong, ≤120자) and a one-line summary. 영역 등급은 AI 가 고르지 않는다 —
// 판정 × 항목 가중치 (shared verdictGrade · rubric.itemW) 로 계산해 같은 판정이면 늘 같은 등급 (교관 2026-11-01 「다 고쳐」).
// 문제지 (상급부대 명령 · 적 상황 · 우리 부대) 도 함께 보낸다 — 답안지와 달라도 문제지 상황에서 타당한 방책 · 판단은 상이 대신 부분.
// 한 번 더 (7번째): 답안 전체를 훑어 루브릭의 치명적 오류 (의도–실시 불일치 · 필수과업 누락 …) 에 해당하는지 근거와 함께 제안.
// The result is a suggestion the instructor confirms ([확인]) — it never writes the grade itself.
import { GRADES, answerItems, verdictGrade, itemWeight, levelsText, mainCoaOf } from '../../../shared/mdmp.js';
import { drawingItems } from './drawText.js';

const LLM = (process.env.MDMP_LLM_URL ?? 'http://10.100.110.54:9020').replace(/\/$/, '');
const MODEL = process.env.MDMP_LLM_MODEL || 'gemma-4-26b';
export const compareEnabled = !!LLM;
// AI 비교 실행 조건 (학습용 검수 2026-11-20 「프롬프트 버전 · 루브릭 버전 · 설정값이 없어 같은 조건으로 다시 돌릴 수 없다」):
//   프롬프트 (아래 질문 글) 를 바꾸면 PROMPT_VERSION 을 올린다 — 결과 (grades.ai.run) 에 함께 남는다
export const PROMPT_VERSION = 'compare/2026-11-20';
export const RUN_SETTINGS = { temperature: 0, maxTokens: 2500, timeoutSec: 120 };
export const MODEL_NAME = MODEL;
// 사내 AI 서버에 닿는지 먼저 본다 (4초 · 30초 동안 기억) — 닿지 않으면 요청마다 긴 시간을 기다린 뒤 「fetch failed」 라는 뜻 모를 말로 끝났다
//   (전체 검수 2026-11-17: 사내망 밖에서 자동 AI 채점 20건이 그렇게 실패로 남았다). force = 기억한 값을 쓰지 않고 다시 묻는다
export const LLM_DOWN = '사내 AI 서버에 연결할 수 없습니다. 사내망에 연결된 뒤 다시 시도하세요.';
let upAt = 0, upOk = false;
export async function llmUp(force = false) {
  if (!LLM) return false;
  if (!force && Date.now() - upAt < 30000) return upOk;
  try { const r = await fetch(LLM + '/v1/models', { signal: AbortSignal.timeout(4000) }); upOk = r.ok; } catch { upOk = false; }
  upAt = Date.now();
  return upOk;
}

export const VERDICTS = ['일치', '부분', '누락', '상이'];
const TAB_NAME = ['1단계 계획·명령수령', '2단계 임무분석', '3단계 방책수립', '4단계 방책분석', '5단계 방책비교', '6단계 방책승인', '7단계 명령완성'];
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
const DOC_REF = '(위 「답안지 문서」 에서 이 항목에 해당하는 부분)';
function userPrompt(ctx, tab, items) {
  const a = ctx.area;
  // 도/서식 항목은 줄 목록 그대로 (줄바꿈 유지 · 길게)
  const cl = (t, n, draw) => (draw ? String(t || '').trim().slice(0, n * 2) : clip(t, n));
  const lines = items.map((x, i) => { const d = /^도\/서식/.test(x.label); return `${i + 1}. [${x.label}]${x.w >= 3 ? ' (핵심 항목)' : ''}\n  답안지: ${cl(x.ref, 1500, d) || '(미기재)'}\n  학생: ${cl(x.stu, 1200, d) || '(미기재)'}`; }).join('\n');
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n`
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n\n` : '')
    + `비교 단계: ${TAB_NAME[tab]}\n평가 영역: ${a.name} — ${a.desc || ''}\n`
    + (levelsText(a) ? `교관 루브릭 수준 (판정에 반영 — A 수준이면 일치, B · C 수준이면 부분, D 수준 · 어긋나면 상이):\n${levelsText(a)}\n` : '')
    + (ctx.doc ? `\n답안지 문서 (이 단계의 기준 — 항목마다 해당 항을 찾아 견준다):\n${String(ctx.doc).slice(0, 14000)}\n` : '')
    + `\n항목:\n${lines}\n\n`
    + `출력 형식 (JSON만):\n{"items":[{"item":"항목 이름(위 [ ] 안 그대로)","verdict":"일치|부분|누락|상이","note":"빠진 것 · 다른 것 (120자 이내, 일치면 \\"\\")"}],`
    + `"summary":"이 영역 답안의 잘된 점 · 부족한 점 한 줄 (80자 이내)"}\n항목 ${items.length}개 모두 포함한다.`;
}
// AI 오류 문구는 한국어로 (재검수 2026-11-20 「AI 연결이 꺼졌을 때만 한글 · 다른 오류는 원래 메시지 그대로」): 시간 초과 · 연결 실패 ·
//   그 밖에 한글이 없는 원문 (fetch failed · Unexpected token …) 은 화면에 맞는 말로. 원문은 서버 기록 (console) 에만
export function aiMsg(e) {
  const m = String(e?.message || e || '');
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError' || /timeout|timed out|aborted/i.test(m)) return 'AI 응답이 2분 안에 오지 않아 멈췄습니다. 잠시 뒤 다시 시도하세요.';
  if (/fetch failed|ECONNREFUSED|ECONNRESET|ENOTFOUND|EHOSTUNREACH|socket/i.test(m)) return LLM_DOWN;
  if (/[가-힣]/.test(m)) return m;
  console.error('AI 오류 (원문)', m);
  return 'AI 처리 중 오류가 났습니다. 잠시 뒤 다시 시도하세요.';
}
export async function chat(system, user, maxTokens = 2500) {
  let r;
  try {
    r = await fetch(LLM + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000),
      body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
  } catch (e) { throw new Error(aiMsg(e)); }
  if (!r.ok) throw new Error('사내 AI 응답 오류 (' + r.status + ')');
  const j = await r.json().catch(() => { throw new Error('AI 응답을 읽을 수 없습니다'); });
  return j.choices?.[0]?.message?.content || '';
}
// the model's text → the JSON object in it (code fences · leading prose tolerated)
// AI 응답 JSON 을 읽는다 — 깨진 꼴은 한 번 바로잡아 다시 (사용자 2026-11-19 「ai 채우기 실패」: 문제지의 「"가"접근로」 처럼 글 안 따옴표를
//   그대로 옮겨 JSON 이 깨졌다). 바로잡기: 글 안의 따옴표 (뒤가 , : } ] 가 아닌 것) · 글 안 줄바꿈 · 끝에 남은 쉼표 · 굽은 따옴표 밖 문자
export function repairJSON(s) {
  let out = '', inStr = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (!inStr) { if (ch === '"') inStr = true; out += ch; continue; }
    if (ch === '\\') { out += ch + (s[i + 1] ?? ''); i++; continue; }
    if (ch === '"') { const nx = s.slice(i + 1).match(/^\s*(\S)/); if (!nx || ',:}]'.includes(nx[1])) { inStr = false; out += ch; } else out += '\\"'; continue; }
    if (ch === '\n') { out += '\\n'; continue; }
    if (ch === '\r' || ch === '\t') { out += ' '; continue; }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}
export function parseJSON(t) {
  const s = String(t).replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI 응답을 읽을 수 없습니다');
  const body = s.slice(a, b + 1);
  try { return JSON.parse(body); } catch (e) {
    try { return JSON.parse(repairJSON(body)); } catch { console.error('AI 응답 JSON', e.message); throw new Error('AI 응답 형식이 깨졌습니다'); } // 영문 파서 문구는 기록에만
  }
}
const norm = (x) => String(x || '').replace(/[^0-9A-Za-z가-힣]/g, '');
// 판정 말 정리 (「부분 일치」 · 「불일치」 처럼 오면 그 항목을 버려 영역 등급이 통째로 빠졌다 — AI 점검 2026-11-18)
export function verdictOf(v) {
  const s = norm(v);
  if (!s) return null;
  if (VERDICTS.includes(s)) return s;
  if (/^부분|일부/.test(s)) return '부분';
  if (/불일치|다름|상이|틀림|오류/.test(s)) return '상이';
  if (/누락|없음|미기재|미작성|빠짐/.test(s)) return '누락';
  if (/일치|같음|동일|적합/.test(s)) return '일치';
  return null;
}

// 치명적 오류 (루브릭 fatal) — 답안 전체에서 단계 사이를 잇는 항목만 추려 한 번 더 묻는다
//   철수 기준 · 역습 조건 · 경계–주전투 연계 · 통제수단 은 기록표 · 작전의 틀 칸 · 조정 보완 · 모든 도/서식에 쓴다 (빠져 있어 AI 가 제안하기 어려웠다 — 2026-11-18)
const FATAL_KEYS = /^(msn\.(essential|mission|intent)|coa\.(concept|cells)|war\.(revised|rows)|dec\.(approved|decision|adjust)|ord\.|draw\.)/;
const FATAL_SYSTEM = '너는 한국군 대대급 MDMP 교육의 채점 보조다. 학생장교 답안 전체를 보고, 교관이 정한 치명적 오류 목록 가운데 이 답안에 실제로 해당하는 것만 고른다. '
  + '확실한 근거 (어느 단계의 무엇이 무엇과 어긋나는지) 가 있을 때만 고르고, 애매하면 고르지 않는다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';
function fatalPrompt(ctx, fatal, stuItems, keyItems) {
  const line = (x) => `- [${x.label}] ${clip(x.text, /^도\/서식/.test(x.label) ? 900 : 500) || '(미기재)'}`;
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n`
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n` : '')
    + `\n치명적 오류 목록: ${fatal.map((f) => `「${f}」`).join(' · ')}\n`
    + (keyItems.length ? `\n답안지 (모범답안 · 참고):\n${keyItems.map(line).join('\n')}\n` : '')
    + `\n학생 답안:\n${stuItems.map(line).join('\n')}\n\n`
    + `출력 형식 (JSON만):\n{"fatal":[{"name":"목록의 이름 그대로","note":"근거 (120자 이내)"}]}\n해당 없으면 {"fatal":[]}.`;
}

// steps (student) · keySteps (답안지, student form) · keyText (답안지 문서 — the 7단계 reference when the form is empty) · problem (문제지 글)
// → { items:[{tab, key, item, verdict, note}], areas:{i:{grade, gradeIndex, pct, counts, reason}}, fatal:[{name, note}], skipped:[tab…], calls }
export async function compareAnswer({ task, rubric, steps, coas, keySteps, keyCoas, keyText, draw = null, keyDraw = null, problem = '' }) {
  if (!LLM) throw new Error('사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  if (!(await llmUp())) throw new Error(LLM_DOWN);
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
  const tabs = [0, 1, 2, 3, 4, 5, 6].filter((tab) => rubric.areas[tab]);
  const items = [], areas = {}, skipped = [], errors = [];
  let fatal = [];
  const fatalList = Array.isArray(rubric.fatal) ? rubric.fatal : [];
  const fatalCall = async () => {
    if (!fatalList.length) return;
    try {
      const j = parseJSON(await chat(FATAL_SYSTEM, fatalPrompt(ctx, fatalList, stu.filter((x) => FATAL_KEYS.test(x.key)), key.filter((x) => FATAL_KEYS.test(x.key) && x.text))));
      const seen = new Set();
      fatal = (Array.isArray(j.fatal) ? j.fatal : []).map((f) => ({ name: String(f?.name || '').trim(), note: clip(f?.note, 120) }))
        .map((f) => ({ ...f, name: fatalList.find((n) => norm(n) === norm(f.name)) || '' }))
        .filter((f) => f.name && !seen.has(f.name) && seen.add(f.name));
    } catch (e) { errors.push(`치명적 오류 확인: ${aiMsg(e)}`); }
  };
  await Promise.all([fatalCall(), ...tabs.map(async (tab) => {
    // 학생 · 답안지 둘 다 비어 있는 항목 (쓰지 않은 방책 3 · 기타 결과물 …) 은 묻지도 세지도 않는다
    // 7단계: the 답안지 문서's order text stands for every item when the form has nothing for it
    const list = stu.filter((x) => x.tab === tab)
      .map((x) => ({ label: x.label, key: x.key, w: itemWeight(rubric, x.key), stu: x.text, ref: keyBy.get(x.label) || (tab === 6 && keyText ? DOC_REF : '') }))
      .filter((x) => (x.stu || x.ref) && x.w > 0) // 가중치 0 (체크 여부 · 칸 수만 세는 표 · 계산값 …) 은 묻지 않는다
      .filter((x) => !(String(x.key).startsWith('draw.') && !x.ref)); // 모범답안에 그 층 그림이 없으면 묻지 않는다 (기준 없이 「상이」 로 판정되어 3단계 등급을 깎았다)
    if (!list.some((x) => x.ref)) { skipped.push(tab); return; }
    try {
      // 답안지 문서를 기준으로 쓰는 7단계: 문서는 한 번만 (항목마다 앞 1500자로 잘려 「4. 지속지원」 등의 기준에 「1. 상황」 앞부분만 갔다 — AI 점검 2026-11-18)
      const doc = list.some((x) => x.ref === DOC_REF) ? keyText : '';
      // 응답 한도 = 항목 수에 맞춰 (방책 셋 × 기록표면 30항목이 넘어 2500 에서 잘리면 단계 전체를 잃었다)
      const j = parseJSON(await chat(SYSTEM, userPrompt({ ...ctx, area: rubric.areas[tab], doc }, tab, list), Math.min(8000, 900 + list.length * 170)));
      const got = Array.isArray(j.items) ? j.items : [];
      const mine = [];
      list.forEach((x, i) => {
        // by name (「1. [지휘관 최초 계획지침]」 · spacing tolerated), else by position when the model answered every item in order
        const nl = norm(x.label);
        const m = got.find((g) => g && norm(g.item) === nl) || got.find((g) => g && nl && norm(g.item).includes(nl)) || (got.length === list.length ? got[i] : null);
        // 학생이 비워 둔 항목은 모델이 뭐라 하든 누락 (전에는 모델이 「일치 · 부분」 이라 하면 그대로 받았다)
        const v = !String(x.stu || '').trim() ? '누락' : m ? verdictOf(m.verdict) : null;
        if (v) mine.push({ tab, key: x.key, item: x.label, verdict: v, note: v === '일치' ? '' : clip(m?.note, 120) });
      });
      items.push(...mine);
      if (!mine.length) { errors.push(`${TAB_NAME[tab]}: 항목을 읽지 못함 (${got.length}개 응답)`); return; }
      // 판정을 다 못 받은 항목이 있으면 등급은 내지 않는다 (빠진 항목 없이 센 등급만)
      if (mine.length < list.length) { errors.push(`${TAB_NAME[tab]}: 항목 ${list.length}개 중 ${mine.length}개만 판정 — 등급 제안 없음`); return; }
      const g = verdictGrade(mine, rubric);
      if (g && GRADES[g.gradeIndex]) {
        const c = g.counts;
        areas[tab] = { grade: GRADES[g.gradeIndex][0], gradeIndex: g.gradeIndex, pct: g.pct, counts: c,
          reason: `가중 득점 ${g.pct}% (일치 ${c['일치']} · 부분 ${c['부분']} · 누락 ${c['누락']} · 상이 ${c['상이']})${j.summary ? ' — ' + clip(j.summary, 80) : ''}` };
      }
    } catch (e) { errors.push(`${TAB_NAME[tab]}: ${aiMsg(e)}`); }
  })]);
  if (!items.length && errors.length) throw new Error(errors[0]);
  items.sort((a, b) => a.tab - b.tab);
  return { items, areas, fatal, skipped: skipped.sort(), errors, calls: tabs.length - skipped.length + (fatalList.length ? 1 : 0), model: MODEL };
}
