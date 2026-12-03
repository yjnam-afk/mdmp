// AI 비교 (답안 평가): 학생 답안이 평가 기준에 비추어 타당한지를 항목별로 판정한다 (shared answerItems 의 이름표 붙은 항목 + 도/서식 drawingItems), 사내 vLLM 으로
// (figureRead.js와 같은 서버 · 모델 — MDMP_LLM_URL '' = 끔). 사용자 2026-12-03 「모범답안은 참고사항이고. 다양한 답안지가 나올 수 있는거 아냐? 이거 객관식이 아니잖아」 ·
// 「내가 원하는것도 모범답안과 같은가가 아냐. 타당한가가 맞아」 — 전에는 교관 답안지 (모범답안) 와 같은가를 물었고, 달라도 타당한 답의 최고 판정이 「부분」 이었다.
// 기준은 넷: ① 과제 루브릭의 그 영역 설명 · 수준 기준 (A~D) ② 문제지 (상급부대 명령 · 적 상황 · 우리 부대) ③ 학생 자신의 앞 단계 답 (임무 ↔ 의도 ↔ 방책 ↔ 명령) ④ 교리.
// 모범답안 (is_key 답안 · 답안지 문서 key_bundle) 은 「참고 답안 (가능한 답의 한 예 — 달라도 감점 사유가 아님)」 으로만 준다 — 없어도 비교는 돈다.
// 항목 종류 (shared ITEM_KIND): 사실 = 문제지와 대조 · 판단 = 타당하면 참고 답안과 달라도 충족 · 형식 = 빠진 요소. 7단계는 교수님 명령 평가표의 채점하는 본문 줄 (shared rubricEval) 도 기준으로.
// One call per rubric tab (1 ~ 7단계 — at most 7), in parallel; each returns the items' verdicts (충족 · 부분 충족 · 미흡 · 누락 + 근거 ≤120자) and a one-line summary.
// 영역 등급은 AI 가 고르지 않는다 — 판정 × 항목 가중치 (shared verdictGrade · rubric.itemW) 로 계산해 같은 판정이면 늘 같은 등급 (교관 2026-11-01 「다 고쳐」).
// 한 번 더: 답안 전체를 훑어 루브릭의 치명적 오류 (의도–실시 불일치 · 필수과업 누락 …) 에 해당하는지 근거와 함께 제안.
// The result is a suggestion the instructor confirms ([확인]) — it never writes the grade itself.
import { GRADES, answerItems, verdictGrade, itemWeight, itemBase, levelsText, mainCoaOf, VERDICTS as VERDICT_LIST, AI_PROMPT_VERSION, itemKind, KIND_NAME, rubricEval } from '../../../shared/mdmp.js';
import { drawingItems } from './drawText.js';
import { echelonOf, isBattalion } from '../../../shared/echelon.js';

const LLM = (process.env.MDMP_LLM_URL ?? 'http://10.100.110.54:9020').replace(/\/$/, '');
const MODEL = process.env.MDMP_LLM_MODEL || 'gemma-4-26b';
export const compareEnabled = !!LLM;
// AI 비교 실행 조건 (학습용 검수 2026-11-20 「프롬프트 버전 · 루브릭 버전 · 설정값이 없어 같은 조건으로 다시 돌릴 수 없다」):
//   프롬프트 (아래 질문 글) 를 바꾸면 PROMPT_VERSION 을 올린다 — 결과 (grades.ai.run) 에 함께 남는다
//   2026-12-03 valid/…: 「모범답안과 같은가」 → 「평가 기준에 비추어 타당한가」 (판정 낱말 · 지시문 전부) — 값은 shared (교관 화면이 이전 방식 판정을 알아보게)
export const PROMPT_VERSION = AI_PROMPT_VERSION;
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

export const VERDICTS = VERDICT_LIST; // 충족 · 부분 충족 · 미흡 · 누락 (shared — 화면 · 점수와 같은 낱말)
const TAB_NAME = ['1단계 계획·명령수령', '2단계 임무분석', '3단계 방책수립', '4단계 방책분석', '5단계 방책비교', '6단계 방책승인', '7단계 명령완성'];
// 참고 답안의 머리말 — 지시문 · 질문 글이 같은 말을 쓴다 (사용자 2026-12-03 「모범답안은 참고사항이고」)
export const REF_NAME = '참고 답안 (가능한 답의 한 예 — 달라도 감점 사유가 아님)';
// 지시문의 「대대급」 은 과제의 작전 부대대로 — 중대급 · 대대급 · 연대급 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」)
export const compareSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP(군사의사결정과정) 교육의 채점 보조다.` + SYSTEM_REST;
const SYSTEM_REST = ' 학생장교의 답안이 평가 기준에 비추어 타당한지를 항목별로 판정해 교관이 확인할 초안을 만든다.\n'
  + '이 과목은 정답이 하나가 아니다. 「참고 답안」 은 교관이 쓴 가능한 답의 한 예일 뿐이다. 참고 답안과 다르다는 것은 감점 사유가 아니며, 근거에 「참고 답안과 다름」 이라고 쓰지 않는다.\n'
  + '판정 근거는 넷뿐이다: ① 평가 영역의 설명과 수준 기준 (A~D) ② 문제지 (상급부대 명령 · 적 상황 · 우리 부대) ③ 학생 자신의 앞 단계 답 (임무 · 지휘관 의도 · 방책 · 명령이 서로 이어지는가) ④ 교리.\n'
  + '항목 이름 뒤 〔 〕 가 그 항목의 종류다.\n'
  + '〔사실〕 상급부대 명령에서 정해진 것 (시간 · 부여된 과업 · 제한사항 · 통제수단 · 배속부대 · 피아 전력): 문제지와 대조한다. 문제지와 다르면 참고 답안이 무엇이든 미흡이다. 문제지에서 찾을 수 없는 값일 때만 참고 답안의 값을 문제지에서 옮긴 값으로 보고 대조한다.\n'
  + '〔판단〕 학생이 판단하는 것 (방책 · 작전개념 · 지휘관 의도 · 도식 · 전술 판단): 임무와 상급부대 의도를 달성하고, 문제지 상황에서 실행할 수 있고, 자신의 앞 단계와 모순이 없으면 참고 답안과 전혀 달라도 충족이다.\n'
  + '〔형식〕 갖춰야 할 요소가 있는지만 본다.\n'
  + '〔사실+판단〕 사실 부분은 문제지와 대조하고, 판단 부분은 타당성으로 본다.\n'
  + '판정: 충족 = 기준을 채움. 부분 충족 = 타당하지만 요소가 빠졌거나 일반적 · 모호해 구체성이 부족함. 미흡 = 문제지 · 자신의 앞 단계 · 교리와 어긋나거나 임무를 달성할 수 없음. 누락 = 쓰지 않았거나 (미기재). 부분 충족과 미흡의 경계: 빠졌거나 모호한 것은 부분 충족이고, 쓴 내용이 문제지나 자신의 앞 단계와 서로 다른 말을 하면 (작전 종류 · 목적 · 시간 · 장소 · 부대 · 건의한 방책이 다름) 미흡이다.\n'
  + '후하게 주지 않는다. 그럴듯한 문장이라도 부대 · 시간 · 장소 · 과업 · 목적 없이 어느 과제에나 쓸 수 있는 일반론이면 부분 충족이다. 문제지와 어긋나는 것은 글이 잘 쓰였어도 미흡이다. '
  + '「(핵심 항목)」 을 충족으로 판정하려면 무엇이 그 답을 타당하게 하는지 (문제지의 어느 내용에 맞는지 · 어느 기준을 채웠는지) 를 note 에 한 구절로 쓴다. 쓸 수 없으면 충족이 아니다.\n'
  + 'note (120자 이내) 는 모든 판정에 쓴다. 충족이면 어느 기준을 채웠는지 · 문제지의 무엇과 맞는지 한 구절, 그 밖에는 어느 기준 또는 문제지의 어느 부분에 비추어 무엇이 부족한지 · 어긋나는지를 쓴다 (예: 「상급부대 명령의 방어 준비 완료 시각과 다름」, 「작전개념에 경계지역 운용이 없음」). 누락만 빈 문자열이어도 된다.\n'
  + '「도/서식 · …」 항목은 지도에 그린 부호 · 통제수단 목록이다 (한 줄 = 종류 「이름」 @ MGRS 100 m 위치): 상급부대가 준 통제수단 · 배속부대를 반영했는지, 자신의 작전개념에 나온 부대 · 통제수단을 그렸는지, 엉뚱한 것이 없는지를 본다. '
  + '배치 위치는 참고 답안과 달라도 된다. 위치는 문제지에 좌표 · 지명으로 정해진 것과 뚜렷이 어긋날 때만 짚는다 (MGRS 숫자 차이 10 = 1 km) — 이름 · 표기가 조금 달라도 같은 것이면 같다고 본다.\n'
  + '반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';

const clip = (t, n) => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
// 7단계: 참고 답안이 답안지 문서 (key_bundle) 뿐일 때 — 문서는 한 번만 싣고 항목은 그 문서를 가리킨다
const DOC_REF = '(아래 「참고 답안 문서」 에서 이 항목에 해당하는 부분)';
// 머리줄 「작전 부대: 중대 (중대급)」 — 중대 · 연대 과제에만 · 문제지 글 (ai.js problemText) 에 이미 그 줄이 있으면 또 쓰지 않는다 (사용자 2026-12-03 작전 부대별)
export const unitLine = (ctx) => (ctx.unit && !isBattalion(ctx.unit) && !String(ctx.problem || '').includes('작전 부대: ') ? `작전 부대: ${ctx.unit} (${echelonOf(ctx.unit).level})\n` : '');
// 학생 자신의 앞 단계 답 (정합성 확인 재료): 이 단계보다 앞에서 정한 임무 · 의도 · 방책 · 결심. 전에는 탭마다 자기 탭 항목만 보아 「앞뒤 단계와 모순」 을 볼 수 없었다
//   stu = 학생 항목 전부 · tab = 지금 단계 · appr = 승인 방책 번호
const PRIOR = [
  [1, /^msn\.(mission|intent|essential)$/], [2, /^coa\.concept\./], [3, /^war\.revised\./], [4, /^dec\.recommend$/], [5, /^dec\.(approved|decision|adjust)$/]
];
export function priorItems(stu, tab, appr) {
  return stu.filter((x) => x.tab < tab && String(x.text || '').trim() && PRIOR.some(([t, re]) => x.tab === t && re.test(x.key)))
    // 7단계 명령은 승인한 방책 하나와 견준다 (다른 방책의 작전개념은 빼고)
    .filter((x) => !(tab === 6 && /^(coa\.concept|war\.revised)\./.test(x.key) && !x.key.endsWith('.' + appr)))
    .map((x) => `- [${x.label}] ${clip(x.text, 500)}`);
}
// {code, title, type, unit, problem, area (루브릭 영역), doc (참고 답안 문서), prior [앞 단계 줄], evalRows [평가표 줄]} · tab · items [{label, key, w, kind [종류, 기준], stu, ref}] → 질문 글
export function userPrompt(ctx, tab, items) {
  const a = ctx.area;
  // 도/서식 항목은 줄 목록 그대로 (줄바꿈 유지 · 길게)
  const cl = (t, n, draw) => (draw ? String(t || '').trim().slice(0, n * 2) : clip(t, n));
  const isDraw = (x) => /^도\/서식/.test(x.label);
  const head = (x, i) => `${i + 1}. [${x.label}]`;
  const lines = items.map((x, i) => `${head(x, i)} 〔${KIND_NAME[x.kind?.[0]] || '판단'}〕${x.w >= 3 ? ' (핵심 항목)' : ''}${x.kind?.[1] ? ` — 기준: ${x.kind[1]}` : ''}\n  학생: ${cl(x.stu, 1200, isDraw(x)) || '(미기재)'}`).join('\n');
  // 참고 답안은 학생 답 옆에 짝으로 두지 않고 따로 뗀다 — 짝으로 두면 계속 견주게 된다 (앵커링)
  const refs = items.map((x, i) => (x.ref ? `${head(x, i)} ${cl(x.ref, 1500, isDraw(x))}` : '')).filter(Boolean).join('\n');
  const ev = (ctx.evalRows || []).map((r) => `- [${r.group}${r.item ? ' · ' + r.item : ''}] (${r.pts}점) ${r.text}${r.deduct ? ` (${r.deduct})` : ''}`).join('\n');
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n` + unitLine(ctx)
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n\n` : '\n문제지: (글이 없음 — 수준 기준 · 학생의 앞 단계 · 교리로 판정)\n\n')
    + `평가 단계: ${TAB_NAME[tab]}\n평가 영역: ${a.name} — ${a.desc || ''}\n`
    + (levelsText(a) ? `수준 기준 (이 영역의 등급 기준 — 항목 판정의 잣대로 쓴다: A 의 줄을 채운 항목은 충족, B 의 줄에 해당하면 부분 충족, C · D 의 「어긋남 · 다름」 줄에 해당하면 미흡):\n${levelsText(a)}\n` : '')
    + (ev ? `\n명령 평가표 (7단계의 기준 — 줄마다 빠진 요소 · 문제지와 어긋난 요소가 있으면 해당 항목의 note 에 「구분: 무엇」 으로 적고, summary 에도 구분 이름으로 짚는다):\n${ev}\n` : '')
    + (ctx.prior?.length ? `\n학생의 앞 단계 답 (정합성 확인용 — 판정 대상이 아님. 아래 항목이 이것과 모순되면 미흡):\n${ctx.prior.join('\n')}\n` : '')
    + `\n항목 (학생 답안):\n${lines}\n`
    + (refs ? `\n${REF_NAME}:\n${refs}\n` : '')
    + (ctx.doc ? `\n참고 답안 문서 (가능한 답의 한 예 — 달라도 감점 사유가 아님):\n${String(ctx.doc).slice(0, 14000)}\n` : '')
    + (!refs && !ctx.doc ? '\n(참고 답안 없음 — 수준 기준 · 문제지 · 학생의 앞 단계 · 교리만으로 판정한다)\n' : '')
    + `\n출력 형식 (JSON만):\n{"items":[{"item":"항목 이름(위 [ ] 안 그대로)","verdict":"충족|부분 충족|미흡|누락","note":"근거 — 어느 기준 · 문제지의 어느 부분에 비추어 무엇이 부족한지 · 어긋나는지 (120자 이내)"}],`
    + `"summary":"어느 기준에 비추어 잘된 점 · 부족한 점 한 줄 (80자 이내)"}\n항목 ${items.length}개 모두 포함한다.`;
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
// 핵심 항목을 충족이라 하면서 근거를 쓰지 않았을 때 근거 칸에 넣는 말 (교관 화면에 그대로 보인다)
export const NO_EVIDENCE = 'AI가 충족 근거를 쓰지 않음 · 교관 확인 필요';
// 판정 말 정리 (「부분 일치」 · 「불일치」 처럼 오면 그 항목을 버려 영역 등급이 통째로 빠졌다 — AI 점검 2026-11-18).
//   옛 낱말 (일치 · 부분 · 상이) 로 답해도 새 낱말로. 차례가 중요하다: 「부분 충족」 · 「미충족」 이 「충족」 에 먼저 걸리지 않게 부분 → 미흡 → 누락 → 충족
export function verdictOf(v) {
  const s = norm(v);
  if (!s) return null;
  const exact = VERDICTS.find((x) => norm(x) === s);
  if (exact) return exact;
  if (/^부분|일부/.test(s)) return '부분 충족';
  if (/미충족|불충족|미흡|부적합|부적절|미달|불일치|다름|상이|틀림|오류|모순/.test(s)) return '미흡';
  if (/누락|없음|미기재|미작성|빠짐/.test(s)) return '누락';
  if (/충족|일치|같음|동일|적합|타당/.test(s)) return '충족';
  return null;
}

// 치명적 오류 (루브릭 fatal) — 답안 전체에서 단계 사이를 잇는 항목만 추려 한 번 더 묻는다
//   철수 기준 · 역습 조건 · 경계–주전투 연계 · 통제수단 은 기록표 · 작전의 틀 칸 · 조정 보완 · 모든 도/서식에 쓴다 (빠져 있어 AI 가 제안하기 어려웠다 — 2026-11-18)
const FATAL_KEYS = /^(msn\.(essential|mission|intent)|coa\.(concept|cells)|war\.(revised|rows)|dec\.(approved|decision|adjust)|ord\.|draw\.)/;
export const fatalSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP 교육의 채점 보조다. 학생장교 답안 전체를 보고, 교관이 정한 치명적 오류 목록 가운데 이 답안에 실제로 해당하는 것만 고른다. `
  + '확실한 근거 (어느 단계의 무엇이 무엇과 어긋나는지) 가 있을 때만 고르고, 애매하면 고르지 않는다. 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';
function fatalPrompt(ctx, fatal, stuItems, keyItems) {
  const line = (x) => `- [${x.label}] ${clip(x.text, /^도\/서식/.test(x.label) ? 900 : 500) || '(미기재)'}`;
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n` + unitLine(ctx)
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n` : '')
    + `\n치명적 오류 목록: ${fatal.map((f) => `「${f}」`).join(' · ')}\n`
    // 머리말은 전과 글자 그대로 (이미 「참고」 라고 써 있다) — 「참고 답안 (가능한 답의 한 예 …)」 로 바꿔 보니 사본 견주기에서 치명적 오류 제안이 줄었다 (2026-12-03 · 오류 답안 2건 → 1건 · 1건 → 0건)
    + (keyItems.length ? `\n답안지 (모범답안 · 참고):\n${keyItems.map(line).join('\n')}\n` : '')
    + `\n학생 답안:\n${stuItems.map(line).join('\n')}\n\n`
    + `출력 형식 (JSON만):\n{"fatal":[{"name":"목록의 이름 그대로","note":"근거 (120자 이내)"}]}\n해당 없으면 {"fatal":[]}.`;
}

// steps (student) · keySteps (참고 답안 — 모범답안, student form) · keyText (답안지 문서 — the 7단계 reference when the form is empty) · problem (문제지 글)
//   참고 답안은 없어도 된다 (셋 다 null · '') — 기준은 루브릭 · 문제지 · 학생의 앞 단계 · 교리 (사용자 2026-12-03 「모범답안은 참고사항이고」)
// → { items:[{tab, key, item, verdict, note}], areas:{i:{grade, gradeIndex, pct, counts, reason}}, fatal:[{name, note}], skipped:[], calls }
//   ask = 사내 AI 부르기 (기본 chat — 시험은 가짜를 넣는다 · 그때는 연결 확인을 건너뛴다)
export async function compareAnswer({ task, rubric, steps, coas, keySteps, keyCoas, keyText, draw = null, keyDraw = null, problem = '', ask = null }) {
  if (!ask) {
    if (!LLM) throw new Error('사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
    if (!(await llmUp())) throw new Error(LLM_DOWN);
    ask = chat;
  }
  const def = task.type === 'def';
  // 도/서식 (그린 부호 · 통제수단 · 전투편성) 도 3단계 항목으로 — draw = { overlays, orgs } (학생) · keyDraw (참고 답안)
  const stu = [...answerItems(steps, coas, def), ...(draw ? drawingItems(steps, draw.overlays, draw.orgs) : [])];
  const key = keySteps || keyDraw ? [...(keySteps ? answerItems(keySteps, keyCoas || coas, def) : []), ...(keyDraw ? drawingItems(keySteps || {}, keyDraw.overlays, keyDraw.orgs) : [])] : [];
  // 참고 답안이 방책 하나 (모범답안 = 승인 방책) 면 학생의 승인 방책 옆에 싣는다 — 「작전개념 (방책 1)」 → 「작전개념 (방책 n)」
  const kc = keyCoas || [];
  const appr = mainCoaOf(steps, coas); // 승인 방책 — 7단계 · 교관 보기와 같은 규칙 (shared/mdmp.js · 전에는 결심 글을 보지 않았다)
  const relabel = kc.length === 1 && kc[0] !== appr ? (l) => l.replace(`(방책 ${kc[0]})`, `(방책 ${appr})`) : (l) => l;
  const keyBy = new Map(key.map((x) => [relabel(x.label), x.text]));
  const ctx = { code: task.code, title: task.title, type: task.type, unit: task.unit, problem: String(problem || '').trim().slice(0, 6000) };
  const tabs = [0, 1, 2, 3, 4, 5, 6].filter((tab) => rubric.areas[tab]);
  const items = [], areas = {}, errors = [];
  let fatal = [], calls = 0;
  const fatalList = Array.isArray(rubric.fatal) ? rubric.fatal : [];
  const fatalCall = async () => {
    if (!fatalList.length) return;
    calls += 1;
    try {
      const j = parseJSON(await ask(fatalSystem(task.unit), fatalPrompt(ctx, fatalList, stu.filter((x) => FATAL_KEYS.test(x.key)), key.filter((x) => FATAL_KEYS.test(x.key) && x.text))));
      const seen = new Set();
      fatal = (Array.isArray(j.fatal) ? j.fatal : []).map((f) => ({ name: String(f?.name || '').trim(), note: clip(f?.note, 120) }))
        .map((f) => ({ ...f, name: fatalList.find((n) => norm(n) === norm(f.name)) || '' }))
        .filter((f) => f.name && !seen.has(f.name) && seen.add(f.name));
    } catch (e) { errors.push(`치명적 오류 확인: ${aiMsg(e)}`); }
  };
  await Promise.all([fatalCall(), ...tabs.map(async (tab) => {
    // 7단계: the 답안지 문서's order text stands as the reference for every item when the form has nothing for it
    const all = stu.filter((x) => x.tab === tab)
      .map((x) => ({ label: x.label, key: x.key, w: itemWeight(rubric, x.key), kind: itemKind(rubric, x.key), stu: x.text, ref: keyBy.get(x.label) || (tab === 6 && keyText ? DOC_REF : '') }))
      .filter((x) => x.w > 0); // 가중치 0 (체크 여부 · 칸 수만 세는 표 · 계산값 …) 은 묻지 않는다
    // 학생이 비워 둔 항목을 누락으로 셀 것인가 — 무엇을 요구하는지의 범위:
    //   이 단계에 참고 답안이 있으면 전과 같이 참고 답안에 있는 항목만 (둘 다 비어 있는 방책 3 · 기타 결과물 … 은 묻지도 세지도 않는다).
    //   참고 답안이 없으면 방책 · 사건 번호가 붙지 않은 글 항목 (임무진술 · 지휘관 의도 · 건의 방책 …) 은 모두 요구로 본다 — 쓰지 않은 방책 3 · 그리지 않은 층은 세지 않는다.
    //   전에는 참고 답안에 없는 단계는 통째로 건너뛰고 (skipped), 참고 답안에 그림이 없는 층은 묻지 않았다 — 「모범답안과 같은가」 가 기준이었기 때문. 이제는 기준 · 문제지로 판정한다
    const hasRef = all.some((x) => x.ref);
    const list = all.filter((x) => x.stu || x.ref || (!hasRef && x.key === itemBase(x.key) && !String(x.key).startsWith('draw.')));
    if (!list.length) return;
    calls += 1;
    try {
      // 참고 답안 문서 (7단계): 문서는 한 번만 (항목마다 앞 1500자로 잘려 「4. 지속지원」 옆에 「1. 상황」 앞부분만 갔다 — AI 점검 2026-11-18)
      const doc = list.some((x) => x.ref === DOC_REF) ? keyText : '';
      // 응답 한도 = 항목 수에 맞춰 (방책 셋 × 기록표면 30항목이 넘어 2500 에서 잘리면 단계 전체를 잃었다) · 근거를 항목마다 쓰게 되어 항목당 몫을 늘렸다
      const j = parseJSON(await ask(compareSystem(task.unit), userPrompt({ ...ctx, area: rubric.areas[tab], doc, prior: priorItems(stu, tab, appr), evalRows: tab === 6 ? rubricEval(rubric, task.type) : [] }, tab, list), Math.min(8000, 900 + list.length * 220)));
      const got = Array.isArray(j.items) ? j.items : [];
      const mine = [];
      list.forEach((x, i) => {
        // by name (「1. [지휘관 최초 계획지침]」 · spacing tolerated), else by position when the model answered every item in order
        const nl = norm(x.label);
        const m = got.find((g) => g && norm(g.item) === nl) || got.find((g) => g && nl && norm(g.item).includes(nl)) || (got.length === list.length ? got[i] : null);
        // 학생이 비워 둔 항목은 모델이 뭐라 하든 누락 (전에는 모델이 「일치 · 부분」 이라 하면 그대로 받았다)
        const blank = !String(x.stu || '').trim();
        const v = blank ? '누락' : m ? verdictOf(m.verdict) : null;
        if (!v) return;
        // 근거는 모든 판정에 남긴다 (전에는 일치면 지웠다). 핵심 항목을 근거 없이 충족이라 하면 판정은 두고 교관이 알아보게 표시한다 — 후한 판정 막기
        let note = blank ? '' : clip(m?.note, 120);
        if (v === '충족' && x.w >= 3 && !note) note = NO_EVIDENCE;
        mine.push({ tab, key: x.key, item: x.label, verdict: v, note });
      });
      items.push(...mine);
      if (!mine.length) { errors.push(`${TAB_NAME[tab]}: 항목을 읽지 못함 (${got.length}개 응답)`); return; }
      // 판정을 다 못 받은 항목이 있으면 등급은 내지 않는다 (빠진 항목 없이 센 등급만)
      if (mine.length < list.length) { errors.push(`${TAB_NAME[tab]}: 항목 ${list.length}개 중 ${mine.length}개만 판정 — 등급 제안 없음`); return; }
      const g = verdictGrade(mine, rubric);
      if (g && GRADES[g.gradeIndex]) {
        const c = g.counts;
        areas[tab] = { grade: GRADES[g.gradeIndex][0], gradeIndex: g.gradeIndex, pct: g.pct, counts: c,
          reason: `가중 득점 ${g.pct}% (${VERDICTS.map((k) => `${k} ${c[k]}`).join(' · ')})${j.summary ? ' — ' + clip(j.summary, 80) : ''}` };
      }
    } catch (e) { errors.push(`${TAB_NAME[tab]}: ${aiMsg(e)}`); }
  })]);
  if (!items.length && errors.length) throw new Error(errors[0]);
  items.sort((a, b) => a.tab - b.tab);
  // skipped 는 늘 빈 목록 (참고 답안이 없는 단계도 판정한다) — 옛 결과를 읽는 화면 때문에 자리는 둔다
  return { items, areas, fatal, skipped: [], errors, calls, model: MODEL };
}
