// AI 비교 (답안 평가): 학생 답안이 평가 기준에 비추어 타당한지를 항목별로 판정한다 (shared answerItems 의 이름표 붙은 항목 + 도/서식 drawingItems), 사내 vLLM 으로
// (figureRead.js와 같은 서버 · 모델 — MDMP_LLM_URL '' = 끔). 사용자 2026-12-03 「모범답안은 참고사항이고. 다양한 답안지가 나올 수 있는거 아냐? 이거 객관식이 아니잖아」 ·
// 「내가 원하는것도 모범답안과 같은가가 아냐. 타당한가가 맞아」 — 전에는 교관 답안지 (모범답안) 와 같은가를 물었고, 달라도 타당한 답의 최고 판정이 「부분」 이었다.
// 기준은 넷: ① 과제 루브릭의 그 영역 설명 · 수준 기준 (A~D) ② 문제지 (상급부대 명령 · 적 상황 · 우리 부대) ③ 학생 자신의 앞 단계 답 (임무 ↔ 의도 ↔ 방책 ↔ 명령) ④ 교리.
// 모범답안 (is_key 답안 · 답안지 문서 key_bundle) 은 「참고 답안 (가능한 답의 한 예 — 달라도 감점 사유가 아님)」 으로만 준다 — 없어도 비교는 돈다.
//   참고 답안은 〔판단〕 항목의 글에만 싣는다 (검수 2026-12-03): 〔사실〕 · 〔사실+판단〕 · 도/서식 항목에 실으면 문제지에 없는 값도 참고 답안과 같으면 충족, 참고 답안에만 그린 통제선이 없으면 감점이 됐다.
//   무엇을 누락으로 세는가 (요구 범위) 도 참고 답안이 아니라 과제가 정한다 — 글 항목 전부 · 방책마다의 작전의 틀 · 작전개념 · 과제가 요구한 도/서식 층 (아래 compareAnswer).
// 항목 종류 (shared ITEM_KIND): 사실 = 문제지와 대조 · 판단 = 타당하면 참고 답안과 달라도 충족 · 형식 = 빠진 요소. 7단계는 교수님 명령 평가표의 채점하는 본문 줄 (shared rubricEval) 도 기준으로.
// One call per rubric tab (1 ~ 7단계 — at most 7), in parallel; each returns the items' verdicts (충족 · 부분 충족 · 미흡 · 누락 + 근거 ≤120자) and a one-line summary.
// 영역 등급은 AI 가 고르지 않는다 — 판정 × 항목 가중치 (shared verdictGrade · rubric.itemW) 로 계산해 같은 판정이면 늘 같은 등급 (교관 2026-11-01 「다 고쳐」).
// 한 번 더: 답안 전체를 훑어 루브릭의 치명적 오류 (의도–실시 불일치 · 필수과업 누락 …) 에 해당하는지 근거와 함께 제안.
// The result is a suggestion the instructor confirms ([확인]) — it never writes the grade itself.
import { GRADES, answerItems, verdictGrade, verdictScoring, itemWeight, levelsText, mainCoaOf, VERDICTS as VERDICT_LIST, AI_PROMPT_VERSION, itemKind, KIND_NAME, rubricEval, needLayers } from '../../../shared/mdmp.js';
import { PROBLEM_MAX, CUT_NOTE } from './problem.js';
import { drawingItems } from './drawText.js';
import { echelonOf, isBattalion } from '../../../shared/echelon.js';

const LLM = (process.env.MDMP_LLM_URL ?? 'http://10.100.110.54:9020').replace(/\/$/, '');
const MODEL = process.env.MDMP_LLM_MODEL || 'gemma-4-26b';
export const compareEnabled = !!LLM;
// AI 비교 실행 조건 (학습용 검수 2026-11-20 「프롬프트 버전 · 루브릭 버전 · 설정값이 없어 같은 조건으로 다시 돌릴 수 없다」):
//   프롬프트 (아래 질문 글) 를 바꾸면 PROMPT_VERSION 을 올린다 — 결과 (grades.ai.run) 에 함께 남는다
//   2026-12-03 valid/…: 「모범답안과 같은가」 → 「평가 기준에 비추어 타당한가」 (판정 낱말 · 지시문 전부) — 값은 shared (교관 화면이 이전 방식 판정을 알아보게)
export const PROMPT_VERSION = AI_PROMPT_VERSION;
//   maxTokens 는 기본값 — 실제로는 단계마다 항목 수에 맞춰 보낸다 (900 + 항목 × 220, 최대 8000). 결과에는 그 답안에서 실제로 보낸 가장 큰 값을 남긴다 (ai.js run.maxTokens)
//   seed: 같은 답안을 다시 돌렸을 때 판정이 덜 흔들리게 (temperature 0 이어도 여덟 호출을 함께 보내면 항목 한둘이 뒤집혔다 — 검수 2026-12-03). 완전히 같아지지는 않는다
export const RUN_SETTINGS = { temperature: 0, seed: 7, maxTokens: 2500, timeoutSec: 120 };
// 사내 모델 한도 (max_model_len 32,768 토큰) 와 한글 글자 → 토큰 어림 (실측 0.63 토큰/자 · 2026-12-03 — 여유를 두어 0.68)
const MODEL_LIMIT = 32000, TOK_PER_CHAR = 0.68;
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
  + '이 과목은 정답이 하나가 아니다. 「참고 답안」 은 교관이 쓴 가능한 답의 한 예일 뿐이다. 참고 답안과 다르다 · 참고 답안에 있는 것이 없다는 것은 감점 사유가 아니며, 근거에 참고 답안을 들지 않는다.\n'
  + '판정 근거는 넷뿐이다: ① 평가 영역의 설명 · 수준 기준 (A~D) 과 항목마다 적힌 기준 ② 문제지 (상급부대 명령 · 적 상황 · 우리 부대 과업 · 현재 평가) ③ 학생 자신의 앞 단계 답 (임무 · 지휘관 의도 · 방책 · 명령이 서로 이어지는가) ④ 교리.\n'
  + '항목 이름 뒤 〔 〕 가 그 항목의 종류다.\n'
  + '〔사실〕 상급부대 명령에서 정해진 것 (시간 · 부여된 과업 · 제한사항 · 통제수단 · 배속부대 · 피아 전력): 문제지와만 대조한다. 문제지와 다르면 미흡이다. note 에는 대조한 문제지 구절과 학생의 글을 나란히 옮겨 적는다 (예: 문제지 「철수 승인권 — 연대장」 ↔ 학생 「철수 승인권 대대장」 — 다름). 뜻이 같으면 표현 · 형식이 달라도 맞는 것이고, 값 (시각 · 부대 · 승인권자 · 수량 · 장소) 이 다르면 다른 것이다 — 옮겨 적은 두 구절의 값이 실제로 같은지 확인한 뒤 판정한다. '
  + '문제지에서 해당 구절을 찾을 수 없는 값은 「문제지와 일치」 라고 쓰지 말고 note 를 「문제지에 없음 — 교관 확인:」 으로 시작하며 판정은 부분 충족이다 (충족도 미흡도 아니다). 사실 값의 미흡은 문제지가 같은 것에 다른 값을 적어 두었을 때뿐이다 (목록에서 빠진 것은 아래 목록 규칙) — 서로 다른 두 값을 note 에 댈 수 없으면 미흡이 아니다 (값이 같은데 형식 · 표현 · 중복을 이유로 미흡으로 하지 않는다).\n'
  + '〔사실〕 · 〔사실+판단〕 항목은 출력의 sheet 칸에 (사실 부분을) 문제지와 대조한 결과를 넷 가운데 하나로 적는다: 「같음」 (뜻 · 값이 같음 — 표현 · 형식 · 순서 · 묶는 방식이 달라도) · 「다름」 (문제지가 같은 것에 다른 값을 적어 둠) · 「문제지에 없음」 · 「일부 빠짐」 (문제지 목록에서 빠진 것이 있음). '
  + '〔사실〕 항목의 판정은 그 결과를 따른다: 같음 = 충족 · 다름 = 미흡 · 문제지에 없음 = 부분 충족 · 일부 빠짐 = 부분 충족 (절반 넘게 빠지면 미흡). 〔사실+판단〕 항목은 다름이면 미흡이고, 같음이면 판단 부분의 타당성으로 정한다.\n'
  + '목록 항목 (명시과업 · 필수과업 · 준수사항 · 금지사항 · 배속부대 · 「2. 임무」 의 과업): 문제지의 해당 목록을 하나씩 세어 대조하고 note 에 「문제지 n개 중 m개 — 빠진 것: …」 으로 적는다. 다 있으면 충족, 하나라도 빠지면 부분 충족, 절반 넘게 빠지거나 문제지와 다른 것을 넣으면 미흡이다. 표현이 달라도 같은 과업이면 같은 것으로 센다.\n'
  + '〔판단〕 학생이 판단하는 것 (방책 · 작전개념 · 지휘관 의도 · 도식 · 전술 판단): 임무와 상급부대 의도를 달성하고, 문제지 상황에서 실행할 수 있고, 자신의 앞 단계와 모순이 없으면 참고 답안과 전혀 달라도 충족이다. '
  + '다만 충족은 항목 기준에 적힌 요소가 모두 있을 때만이다 (기준의 「요소: …」). 요소 하나만 한 구절로 쓴 것 · 누가 · 어디서 · 무엇을 하는지 없는 한두 문장은 타당해도 부분 충족이다.\n'
  + '방책이 여럿이면 방책마다 따로 본다. 건의 · 승인하지 않은 방책을 다른 방책보다 못하다는 이유로 낮추지 않는다 (방책의 우열은 5단계에서 학생이 비교한다). '
  + '방책의 미흡은 상급부대가 준 과업 · 통제수단 · 시간을 어기거나 가용 부대로 실행할 수 없을 때뿐이다. 「달성이 불투명함 · 어려워 보임」 은 미흡의 근거가 아니다. 적의 다른 방책 (가장 위험한 방책 등) 에 대비해 주 위협 · 중점을 문제지의 판단과 달리 둔 방책도 그것만으로는 미흡이 아니다.\n'
  + '임무진술 · 「2. 임무」 는 다섯 요소를 하나씩 본다: 누가 · 언제 · 어디서 · 무엇을 (작전 종류 · 과업) 은 문제지의 값과 대조하고, 왜 (목적) 는 상급부대의 임무 · 의도 · 작전개념에서 나온 것이면 ○, 문제지에 근거가 없거나 모호하면 △ 다 (목적에는 빠졌을 때만 ✕ 를 쓴다). '
  + 'note 에 「누가 ○ · 언제 ○ · 어디서 ○ · 무엇을 ○ · 왜 △ (까닭)」 꼴로 다섯 요소 모두에 표시를 하나씩 붙여 적는다 (○ 문제지와 맞음 · △ 모호하거나 문제지에 근거가 없음 · ✕ 문제지의 값과 다르거나 빠짐 — 값이 다르면 반드시 ✕). 다섯이 모두 ○ 면 충족, ✕ 없이 △ 가 있으면 부분 충족, ✕ 가 하나라도 있으면 미흡이다.\n'
  + '〔형식〕 갖춰야 할 요소가 있는지만 본다.\n'
  + '〔사실+판단〕 사실 부분은 문제지와 대조하고 (위 〔사실〕 과 같게), 판단 부분은 타당성으로 본다.\n'
  + '판정: 충족 = 기준을 채움. 부분 충족 = 타당하지만 요소가 빠졌거나 일반적 · 모호해 구체성이 부족함. 미흡 = 문제지 · 자신의 앞 단계 · 교리와 어긋나거나 임무를 달성할 수 없음. 누락 = 쓰지 않음 (미기재). 부분 충족과 미흡의 경계: 빠졌거나 모호한 것은 (요소가 여럿 빠졌어도 쓴 내용이 틀리지 않았으면) 부분 충족이고, 쓴 내용이 문제지나 자신의 앞 단계와 서로 다른 말을 하면 (작전 종류 · 목적 · 시간 · 장소 · 부대 · 건의한 방책이 다름) 미흡이다.\n'
  + '같은 글에는 같은 판정을 한다. 후하게 주지 않는다. 그럴듯한 문장이라도 부대 · 시간 · 장소 · 과업 · 목적 없이 어느 과제에나 쓸 수 있는 일반론이면 부분 충족이다. 문제지와 어긋나는 것은 글이 잘 쓰였어도 미흡이다. '
  + '「(핵심 항목)」 을 충족으로 판정하려면 무엇이 그 답을 타당하게 하는지 (문제지의 어느 내용에 맞는지 · 어느 기준을 채웠는지) 를 note 에 한 구절로 쓴다. 쓸 수 없으면 충족이 아니다.\n'
  + 'note (120자 이내) 는 모든 판정에 쓴다. 충족이면 어느 기준을 채웠는지 · 문제지의 무엇과 맞는지 한 구절, 그 밖에는 어느 기준 또는 문제지의 어느 부분에 비추어 무엇이 부족한지 · 어긋나는지를 쓴다 (예: 「문제지 「D일 18:00」 과 다름 (학생 D+1일 06:00)」, 「요소 중 적의 상태가 없음」, 「작전개념에 경계지역 운용이 없음」). 누락만 빈 문자열이어도 된다.\n'
  + '지형 · 기상 · 민간요소 · 작전지역 분석 (IPB) 은 교관이 준 자료이고 채점 대상이 아니다. 학생 답안에 그 분석이 없거나 짧다는 이유로 낮추지 않는다. 문제지의 「교관 제공 IPB 자료」 는 답안이 그 자료와 뚜렷이 어긋나는지 볼 때만 쓴다. 명령 평가표에 민간역량 같은 말이 있어도 민간요소는 판정하지 않는다.\n'
  + '「도/서식 · …」 항목은 지도에 그린 부호 · 통제수단 목록이다 (한 줄 = 종류 「이름」 @ MGRS 100 m 위치): 상급부대가 준 통제수단 · 배속부대를 반영했는지, 자신의 작전개념에 나온 부대 · 통제수단을 그렸는지, 엉뚱한 것이 없는지를 본다. '
  + '빠졌다고 짚을 수 있는 것은 문제지에 이름이 나온 통제수단 · 부대, 또는 학생 자신의 작전개념 · 명령에 이름이 나온 부대 · 통제수단뿐이다 — note 에 그 이름과 출처 (문제지 / 작전개념) 를 적는다. '
  + '위치는 문제지에 좌표 · 지명으로 정해진 것과 뚜렷이 어긋날 때만 짚는다 (MGRS 숫자 차이 10 = 1 km) — 이름 · 표기가 조금 달라도 같은 것이면 같다고 본다.\n'
  + '문제지 글에 「(뒤가 잘렸음 …)」 이 있으면 그 뒤 내용은 주어지지 않은 것이다 — 거기 있을 값을 「문제지에 없다」 며 낮추지 않는다.\n'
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
// {code, title, type, unit, problem, area (루브릭 영역), doc (참고 답안 문서), prior [앞 단계 줄], evalRows [평가표 줄], oursTasks [문제지의 우리 부대 과업], blank [학생이 비운 항목 이름]} · tab · items [{label, key, w, kind [종류, 기준], stu, ref}] → 질문 글
// 목록 항목 (문제지의 우리 부대 과업과 하나씩 세어 대조하는 것) — 이 항목이 있는 단계에는 과업 목록을 번호와 함께 다시 붙인다 (명시과업 4개 중 2개만 써도 「정확히 반영」 충족이었다 — 검수 2026-12-03)
const LIST_KEYS = /^(msn\.(specified|essential)|ord\.(mission|keytasks))$/;
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫';
export function userPrompt(ctx, tab, items) {
  const a = ctx.area;
  // 도/서식 항목은 줄 목록 그대로 (줄바꿈 유지 · 길게)
  const cl = (t, n, draw) => (draw ? String(t || '').trim().slice(0, n * 2) : clip(t, n));
  const isDraw = (x) => /^도\/서식/.test(x.label);
  const head = (x, i) => `${i + 1}. [${x.label}]`;
  const lines = items.map((x, i) => `${head(x, i)} 〔${KIND_NAME[x.kind?.[0]] || '판단'}〕${x.w >= 3 ? ' (핵심 항목)' : ''}${x.kind?.[1] ? ` — 기준: ${x.kind[1]}` : ''}\n  학생: ${cl(x.stu, 1200, isDraw(x)) || '(미기재)'}`).join('\n');
  // 참고 답안은 학생 답 옆에 짝으로 두지 않고 따로 뗀다 — 짝으로 두면 계속 견주게 된다 (앵커링)
  const refs = items.map((x, i) => (x.ref ? `${head(x, i)} ${cl(x.ref, 1500, isDraw(x))}` : '')).filter(Boolean).join('\n');
  // 평가표 지속지원 줄의 「민간역량」 은 AI 에게 주지 않는다 — 민간요소는 교관이 주는 IPB 자료라 채점하지 않는다 (사용자 2026-12-03 「ipb는 채점에서 제외해야하는게 맞아」 · 평가표 원문과 굳힌 줄 (pub.eval) 은 그대로 둔다 —
  //   「민간역량 포함」 을 채점할지는 아직 사용자에게 묻지 못한 것). 지시문의 한 문장만으로는 「민간역량 기술이 없음」 이라는 감점 근거가 계속 나왔다 (실측 2026-12-03)
  const noCivil = (t) => String(t || '').replace(/(상급 및 인접부대 역량)과 민간역량을/, '$1을');
  const ev = (ctx.evalRows || []).map((r) => `- [${r.group}${r.item ? ' · ' + r.item : ''}] (${r.pts}점) ${noCivil(r.text)}${r.deduct ? ` (${r.deduct})` : ''}`).join('\n');
  const ours = (ctx.oursTasks || []).length && items.some((x) => LIST_KEYS.test(x.key)) ? ctx.oursTasks : [];
  const doc = ctx.doc ? String(ctx.doc) : '', docMax = Number.isFinite(ctx.docMax) ? ctx.docMax : 14000;
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n` + unitLine(ctx)
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n\n` : '\n문제지: (글이 없음 — 수준 기준 · 학생의 앞 단계 · 교리로 판정)\n\n')
    + `평가 단계: ${TAB_NAME[tab]}\n평가 영역: ${a.name} — ${a.desc || ''}\n`
    + (levelsText(a) ? `수준 기준 (이 영역의 등급 기준 — 항목 판정의 잣대로 쓴다: A 의 줄을 채운 항목은 충족, B 의 줄에 해당하면 부분 충족, C · D 의 「어긋남 · 다름」 줄에 해당하면 미흡):\n${levelsText(a)}\n` : '')
    + (ev ? `\n명령 평가표 (7단계의 기준 — 줄마다 빠진 요소 · 문제지와 어긋난 요소가 있으면 해당 항목의 note 에 「구분: 무엇」 으로 적고, summary 에도 구분 이름으로 짚는다):\n${ev}\n` : '')
    + (ctx.prior?.length ? `\n학생의 앞 단계 답 (정합성 확인용 — 판정 대상이 아님. 아래 항목이 이것과 모순되면 미흡):\n${ctx.prior.join('\n')}\n` : '')
    + (ours.length ? `\n문제지의 우리 부대 과업 (${ours.length}개 — 목록 항목은 이것과 하나씩 세어 대조한다):\n${ours.map((x, i) => `${CIRC[i] || i + 1 + '.'} ${x}`).join('\n')}\n` : '')
    + `\n항목 (학생 답안):\n${lines}\n`
    + ((ctx.blank || []).length ? `\n학생이 쓰지 않은 항목 (이미 누락으로 처리함 — 출력에 넣지 않는다 · summary 에는 반영): ${ctx.blank.map((l) => `[${l}]`).join(' ')}\n` : '')
    + (refs ? `\n${REF_NAME}:\n${refs}\n` : '')
    + (doc ? `\n참고 답안 문서 (가능한 답의 한 예 — 달라도 감점 사유가 아님):\n${doc.slice(0, docMax)}${doc.length > docMax ? '\n(뒤 줄임)' : ''}\n` : '')
    + (!refs && !doc ? '\n(참고 답안 없음 — 수준 기준 · 문제지 · 학생의 앞 단계 · 교리만으로 판정한다)\n' : '')
    + `\n출력 형식 (JSON만):\n{"items":[{"item":"항목 이름(위 [ ] 안 그대로)","sheet":"〔사실〕 · 〔사실+판단〕 항목에만 — 같음|다름|문제지에 없음|일부 빠짐","verdict":"충족|부분 충족|미흡|누락","note":"근거 — 어느 기준 · 문제지의 어느 구절에 비추어 무엇이 맞는지 · 부족한지 · 어긋나는지 (120자 이내)"}],`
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
      body: JSON.stringify({ model: MODEL, temperature: 0, seed: RUN_SETTINGS.seed, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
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
// 임무진술 · 「2. 임무」: 근거에 적은 다섯 요소 표시 (○ △ ✕) 로 판정을 맞춘다 — 지시문은 「모두 ○ = 충족 · ✕ 없이 △ = 부분 충족 · ✕ 하나라도 = 미흡」 인데,
//   표시는 「누가 ○ · 언제 ○ · 어디서 ○ · 무엇을 ○ · 왜 △」 로 적고 판정은 미흡이라 하거나 같은 글이 실행마다 부분 충족 ↔ 미흡으로 뒤집혔다 (실측 2026-12-03 — 핵심 항목이라 2단계 등급이 B+ ↔ C 로 갈렸다).
//   ✕ 가 하나라도 있으면 미흡 · 표시가 넷 이상이고 (다섯 요소를 하나씩 본 근거) ✕ 없이 △ 가 있으면 부분 충족, ○ 뿐이면 충족. 표시가 넷보다 적으면 모델의 판정을 올리지 않는다 —
//   「누가 2대대 (문제지 1대대) · 언제 … · 왜 △」 처럼 다른 값을 글로만 적은 근거를 △ 하나로 부분 충족으로 올리면 안 된다 (실측 2026-12-03). 그때는 충족을 부분 충족으로 내리기만 한다. 「(X)」 「(O)」 로 적는 일도 있어 함께 읽는다
const MARK_KEYS = /^(msn|ord)\.mission$/;
export function marksVerdict(note, v = null) {
  const s = String(note || '');
  if (/[✕×]|\(X\)/.test(s)) return '미흡';
  const tri = (s.match(/△/g) || []).length, ok = (s.match(/○|\(O\)/g) || []).length;
  if (tri + ok >= 4) return tri ? '부분 충족' : '충족';
  return tri && v === '충족' ? '부분 충족' : null;
}
// 〔사실〕 항목: 문제지와 대조한 결과를 따로 받아 (출력의 sheet 칸) 판정을 그 결과에 맞춘다 — 같음 = 충족 · 다름 = 미흡 · 문제지에 없음 = 부분 충족 · 일부 빠짐 = 충족일 수 없다 (부분 충족 · 미흡은 모델이 빠진 수로 정한 대로).
//   근거에는 「값은 같으나 …」 라고 적고 판정은 미흡이라 하는 일이 잦았다 (실측 2026-12-03 — 준수사항 「철수는 연대장 승인」 이 문제지 「철수 승인권 — 연대장」 과 값이 같은데 미흡 · 2단계 등급이 B+ ↔ D 로 갈렸다).
//   sheet 가 없거나 모르는 말이면 모델의 판정 그대로. 〔사실+판단〕 항목 (mixed) 은 사실 부분만 따른다: 다름 = 미흡 · 문제지에 없음 · 일부 빠짐 = 충족일 수 없다 · 같음 = 판단 부분에 달렸으니 모델의 판정 그대로
export function sheetVerdict(sheet, v, mixed = false) {
  const s = norm(sheet);
  if (!s) return v;
  if (/없음|없다/.test(s)) return mixed ? (v === '충족' ? '부분 충족' : v) : '부분 충족';
  if (/빠짐|빠진|누락/.test(s)) return v === '충족' ? '부분 충족' : v;
  if (/다름|다르|불일치|상이/.test(s)) return '미흡';
  if (/같음|같다|일치|동일/.test(s)) return mixed ? v : '충족';
  return v;
}
// 판정 말 정리 (「부분 일치」 · 「불일치」 처럼 오면 그 항목을 버려 영역 등급이 통째로 빠졌다 — AI 점검 2026-11-18).
//   옛 낱말 (일치 · 부분 · 상이) 로 답해도 새 낱말로. 차례가 중요하다: 「부분 충족」 · 「미충족」 이 「충족」 에 먼저 걸리지 않게 부분 → 미흡 → 누락 → 충족
export function verdictOf(v) {
  const s = norm(v);
  if (!s) return null;
  const exact = VERDICTS.find((x) => norm(x) === s);
  if (exact) return exact;
  if (/^부분|일부/.test(s)) return '부분 충족';
  // 부정 꼴 먼저 (검수 2026-12-03): 「충족하지 않음」 이 충족으로, 「오류 없음 · 모순 없음」 이 미흡으로 읽혔다
  if (/(충족|일치|적합|타당|동일|같)(하지|되지|지)?(않|못|안)/.test(s)) return '미흡';
  if (/(오류|모순|문제|이상|결함|틀린곳|다른점)(이|가|은|는)?없/.test(s)) return '충족';
  if (/미충족|불충족|미흡|부적합|부적절|미달|불일치|다름|상이|틀림|오류|모순/.test(s)) return '미흡';
  if (/누락|없음|미기재|미작성|빠짐/.test(s)) return '누락';
  if (/충족|일치|같음|동일|적합|타당/.test(s)) return '충족';
  return null;
}

// 치명적 오류 (루브릭 fatal) — 답안 전체에서 단계 사이를 잇는 항목만 추려 한 번 더 묻는다
//   철수 기준 · 역습 조건 · 경계–주전투 연계 · 통제수단 은 기록표 · 작전의 틀 칸 · 조정 보완 · 모든 도/서식에 쓴다 (빠져 있어 AI 가 제안하기 어려웠다 — 2026-11-18)
//   모범답안은 싣지 않는다 (사용자 2026-12-03 「모범답안은 참고사항이고」 「타당한가가 맞아」): 전에는 「답안지 (모범답안 · 참고)」 를 함께 주어, 모범답안의 최종상태 문구 · 모범답안 그림의 글자가
//   학생 답안에 없다는 것 하나로 치명적 오류 셋을 제안했다 (검수 2026-12-03). 근거는 학생 답안 안의 어긋남 · 문제지와의 어긋남뿐이다. 오류마다 뜻 한 줄을 붙인다 (아는 이름만 — 교관이 새로 쓴 오류는 이름만)
const FATAL_KEYS = /^(msn\.(essential|specified|mission|intent)|coa\.(concept|cells)|war\.(revised|rows)|dec\.(approved|decision|adjust)|ord\.|draw\.)/;
export const FATAL_DEF = {
  '의도–실시 불일치': '학생의 지휘관 의도 (목적 · 최종상태) 를 학생의 작전개념 · 예하부대 과업이 달성하지 않거나 서로 다른 말을 한다',
  '필수과업 누락': '문제지의 우리 부대 과업 가운데 학생의 과업 분석 · 임무진술 · 명령 (주요과업 · 작전개념 · 예하부대 과업) 어디에도 전혀 없는 것이 있다',
  '통제수단 미설정': '문제지가 준 통제수단 (통제선 · 전투지경선 · 목표 …) 이나 작전에 꼭 필요한 통제수단이 협조지시 · 도/서식 어디에도 없다',
  '도/서식 간 모순': '학생이 그린 도/서식 (전투편성 · 방책도 …) 과 학생의 작전개념 · 명령 글이 서로 다른 부대 · 역할 · 장소를 말한다 (그리지 않은 것은 모순이 아니다)',
  '경계–주전투 연계 부재': '경계부대의 철수 · 수용과 주전투 (주방어) 가 이어지는 계획이 작전개념 · 기록표 · 명령 어디에도 없다',
  '철수 기준 미설정': '경계부대 · 전초의 철수 조건 (시간 · 적 규모 · 통제선 · 승인권자) 이 답안 어디에도 없다',
  '역습 조건 미설정': '역습 (예비대 투입) 의 결심 조건이 답안 어디에도 없다'
};
export const fatalSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP 교육의 채점 보조다. 학생장교 답안 전체를 보고, 교관이 정한 치명적 오류 목록 가운데 이 답안에 실제로 해당하는 것만 고른다.\n`
  + '이 과목은 정답이 하나가 아니다. 근거가 될 수 있는 것은 둘뿐이다: (가) 학생 답안의 두 부분이 서로 어긋난다 (나) 문제지의 과업 · 제한사항 · 통제수단과 학생 답안이 어긋나거나, 문제지가 요구한 것이 답안 어디에도 없다.\n'
  + 'note 에는 어긋나는 두 곳의 이름과 글을 든다 (예: 「최초 지휘관 의도 「…」 ↔ 3.가 (4) 작전개념 「…」」, 「문제지 우리 부대 과업 「역습으로 FEBA 회복」 이 임무진술 · 명령 어디에도 없음」). 두 곳을 댈 수 없으면 고르지 않는다. 답안에 없는 글을 지어내 인용하지 않는다. 옮겨 적은 두 글이 실제로 서로 다른 말을 하는지 확인한다 — 같은 부대 · 같은 역할 · 같은 장소를 말하면 모순이 아니다.\n'
  + '「… 어디에도 없다」 는 오류는 답안의 모든 항목을 다 찾아본 뒤에만 고른다 — 다른 낱말로 쓴 것 (예: 「적 주공이 EA 1 에 들어오면 역습」 = 역습 조건) 도 있는 것으로 본다.\n'
  + '한 가지 결함으로 오류를 둘 이상 고르지 않는다 (가장 가까운 것 하나만). 글이 짧다 · 덜 구체적이다 · 한 칸이 비었다는 것만으로는 치명적 오류가 아니다. 애매하면 고르지 않는다.\n'
  + '반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';
export function fatalPrompt(ctx, fatal, stuItems) {
  const line = (x) => `- [${x.label}] ${clip(x.text, /^도\/서식/.test(x.label) ? 900 : 500) || '(미기재)'}`;
  return `과제: [${ctx.code}] ${ctx.title} (${ctx.type === 'def' ? '방어' : '공격'})\n` + unitLine(ctx)
    + (ctx.problem ? `\n문제지:\n${ctx.problem}\n` : '')
    + `\n치명적 오류 목록:\n${fatal.map((f) => `- 「${f}」${FATAL_DEF[f] ? ' = ' + FATAL_DEF[f] : ''}`).join('\n')}\n`
    + `\n학생 답안:\n${stuItems.map(line).join('\n')}\n\n`
    + `출력 형식 (JSON만):\n{"fatal":[{"name":"목록의 이름 그대로","note":"근거 — 어긋나는 두 곳의 이름과 글 (120자 이내)"}]}\n해당 없으면 {"fatal":[]}.`;
}

// steps (student) · keySteps (참고 답안 — 모범답안, student form) · keyText (답안지 문서 — the 7단계 reference when the form is empty) · problem (문제지 글)
//   참고 답안은 없어도 된다 (셋 다 null · '') — 기준은 루브릭 · 문제지 · 학생의 앞 단계 · 교리 (사용자 2026-12-03 「모범답안은 참고사항이고」)
//   need = 과제가 요구하는 도/서식 층 (task.need — shared needLayers) · oursTasks = 문제지의 우리 부대 과업 목록 (problem.js)
// → { items:[{tab, key, item, verdict, note}], areas:{i:{grade, gradeIndex, pct, counts, reason}}, fatal:[{name, note}], skipped:[], calls, maxTokens }
//   ask = 사내 AI 부르기 (기본 chat — 시험은 가짜를 넣는다 · 그때는 연결 확인을 건너뛴다)
export async function compareAnswer({ task, rubric, steps, coas, keySteps, keyCoas, keyText, draw = null, keyDraw = null, problem = '', need = null, oursTasks = [], ask = null }) {
  if (!ask) {
    if (!LLM) throw new Error('사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
    if (!(await llmUp())) throw new Error(LLM_DOWN);
    ask = chat;
  }
  const def = task.type === 'def';
  const filled = (x) => !!String(x?.text || '').trim();
  // 도/서식 (그린 부호 · 통제수단 · 전투편성) 도 3단계 항목으로 — draw = { overlays, orgs } (학생) · keyDraw (참고 답안)
  const stu = [...answerItems(steps, coas, def), ...(draw ? drawingItems(steps, draw.overlays, draw.orgs) : [])];
  const key = keySteps ? answerItems(keySteps, keyCoas || coas, def) : []; // 참고 답안은 글 항목만 쓴다 (도/서식 · 사실 항목에는 싣지 않는다 — 머리 주석)
  void keyDraw;
  // 참고 답안이 방책 하나 (모범답안 = 승인 방책) 면 학생의 승인 방책 옆에 싣는다 — 「작전개념 (방책 1)」 → 「작전개념 (방책 n)」
  const kc = keyCoas || [];
  const appr = mainCoaOf(steps, coas); // 승인 방책 — 7단계 · 교관 보기와 같은 규칙 (shared/mdmp.js · 전에는 결심 글을 보지 않았다)
  const relabel = kc.length === 1 && kc[0] !== appr ? (l) => l.replace(`(방책 ${kc[0]})`, `(방책 ${appr})`) : (l) => l;
  const keyBy = new Map(key.map((x) => [relabel(x.label), x.text]));
  const p0 = String(problem || '').trim();
  const ctx = { code: task.code, title: task.title, type: task.type, unit: task.unit, problem: p0.length > PROBLEM_MAX.all ? p0.slice(0, PROBLEM_MAX.all) + '\n' + CUT_NOTE : p0, oursTasks };
  const tabs = [0, 1, 2, 3, 4, 5, 6].filter((tab) => rubric.areas[tab]);
  const items = [], areas = {}, errors = [];
  let fatal = [], calls = 0, maxTokens = 0;
  const fatalList = Array.isArray(rubric.fatal) ? rubric.fatal : [];
  const fatalCall = async () => {
    if (!fatalList.length || !stu.some(filled)) return; // 아무것도 쓰지 않은 답안은 묻지 않는다
    calls += 1;
    try {
      const j = parseJSON(await ask(fatalSystem(task.unit), fatalPrompt(ctx, fatalList, stu.filter((x) => FATAL_KEYS.test(x.key)))));
      const seen = new Set();
      fatal = (Array.isArray(j.fatal) ? j.fatal : []).map((f) => ({ name: String(f?.name || '').trim(), note: clip(f?.note, 120) }))
        .map((f) => ({ ...f, name: fatalList.find((n) => norm(n) === norm(f.name)) || '' }))
        .filter((f) => f.name && !seen.has(f.name) && seen.add(f.name));
    } catch (e) { errors.push(`치명적 오류 확인: ${aiMsg(e)}`); }
  };
  // ── 무엇을 판정하고 무엇을 누락으로 세는가 (요구 범위) — 과제가 정한다 · 참고 답안과 무관 (검수 2026-12-03):
  //   전에는 참고 답안이 있으면 「참고 답안에 있는 항목만」, 없으면 번호 없는 글 항목만 요구로 보아 — 참고 답안이 없는 과제는 3단계 (작전의 틀 · 작전개념 — 모두 방책 번호가 붙는다) 를 한 글자도 안 써도 A 가 났고,
  //   참고 답안이 그린 층을 안 그리면 누락, 참고 답안이 비운 칸은 학생이 비워도 묻지 않았다.
  //   · 가중치 0 은 묻지 않는다 · 글 항목은 모두 요구 (방책마다의 작전의 틀 · 작전개념 · 장단점 포함 — 학생이 정한 방책 수만큼)
  //   · 전투력 비교 · 워게임 기록표는 줄마다가 아니라 「하나도 없으면」 누락 한 항목 · 도/서식은 과제가 요구한 층 (task.need) 을 안 그리면 누락 (최위험 적 방책은 그렸을 때만 본다)
  //   · 워게임 설정은 학생이 고르지 않았으면 (화면 기본값이 글로 만들어진 것) 판정하지 않는다 — 그 한 항목 「충족」 으로 4단계가 A+ 였다
  const w0 = (k) => itemWeight(rubric, k) > 0;
  const warTouched = steps?.war && (steps.war.method != null || steps.war.enemyCoa != null);
  const needDraw = new Set(draw ? needLayers(need).map((l) => `draw.${l.key}`) : []);
  const pool = stu.filter((x) => w0(x.key) && !(x.key === 'war.setup' && !warTouched));
  const anyFilled = (re) => pool.some((x) => re.test(x.key) && filled(x));
  if (w0('coa.cp') && !anyFilled(/^coa\.cp\./)) pool.push({ tab: 2, key: 'coa.cp', label: '상대적 전투력 비교 결과', text: '' });
  if (w0('war.rows') && !anyFilled(/^war\.rows\./) && !pool.some((x) => x.key === 'war.rows')) pool.push({ tab: 3, key: 'war.rows', label: '아군 행동–적 대응–아군 역대응 기록표', text: '' });
  const required = (x) => filled(x) || (x.key.startsWith('draw.') ? needDraw.has(x.key) : !/^(coa\.cp|war\.rows)\.\d/.test(x.key));
  await Promise.all([fatalCall(), ...tabs.map(async (tab) => {
    // 참고 답안은 〔판단〕 글 항목에만 (7단계: 답안지 문서가 있으면 그 문서를 가리킨다)
    const all = pool.filter((x) => x.tab === tab && required(x)).map((x) => {
      const kind = itemKind(rubric, x.key), refOk = kind[0] === 'judge' && !x.key.startsWith('draw.');
      return { label: x.label, key: x.key, w: itemWeight(rubric, x.key), kind, stu: x.text, ref: refOk ? keyBy.get(x.label) || (tab === 6 && keyText ? DOC_REF : '') : '' };
    });
    if (!all.length) return;
    const list = all.filter((x) => String(x.stu || '').trim()), blank = all.filter((x) => !String(x.stu || '').trim());
    const mine = blank.map((x) => ({ tab, key: x.key, item: x.label, verdict: '누락', note: '' })); // 학생이 비워 둔 항목은 묻지 않고 누락
    const grade = (summary) => {
      const g = verdictGrade(mine, rubric);
      if (!g || !GRADES[g.gradeIndex]) return;
      const c = g.counts;
      // 핵심 항목 (가중치 3) 이 미흡 · 누락이면 상한 (shared verdictGrade) — 어느 항목 때문인지 근거 글에 남긴다
      const cap = g.capped?.length ? ` · 핵심 항목 ${[...new Set(g.capped.map((k) => mine.find((m) => m.key === k)?.item).filter(Boolean))].map((n) => `「${n}」`).join(' ')} 미흡 · 누락 — ${verdictScoring(rubric).coreCap} 상한` : '';
      areas[tab] = { grade: GRADES[g.gradeIndex][0], gradeIndex: g.gradeIndex, pct: g.pct, counts: c,
        reason: `가중 득점 ${g.pct}% (${VERDICTS.map((k) => `${k} ${c[k]}`).join(' · ')})${cap}${summary ? ' — ' + clip(summary, 80) : ''}` };
    };
    // 이 단계에 쓴 것이 하나도 없다 — AI 를 부르지 않고 전부 누락 (전에는 등급 없이 조용히 빠졌다)
    if (!list.length) { items.push(...mine); grade('이 단계에 쓴 것이 없음'); return; }
    calls += 1;
    try {
      // 응답 한도 = 항목 수에 맞춰 (방책 셋 × 기록표면 30항목이 넘어 2500 에서 잘리면 단계 전체를 잃었다) · 근거를 항목마다 쓰게 되어 항목당 몫을 늘렸다
      const maxOut = Math.min(8000, 900 + list.length * 220);
      maxTokens = Math.max(maxTokens, maxOut);
      // 참고 답안 문서 (7단계): 문서는 한 번만 (항목마다 앞 1500자로 잘려 「4. 지속지원」 옆에 「1. 상황」 앞부분만 갔다 — AI 점검 2026-11-18)
      //   길이: 문제지 (상급부대 명령 전문) · 평가표 · 학생 명령이 먼저이고, 모델 한도에서 남는 만큼만 문서를 싣는다 (2,000자도 안 남으면 싣지 않는다)
      const sys = compareSystem(task.unit);
      const pctx = { ...ctx, area: rubric.areas[tab], prior: priorItems(stu, tab, appr), evalRows: tab === 6 ? rubricEval(rubric, task.type) : [], blank: blank.map((x) => x.label) };
      const roomChars = (extra) => Math.floor((MODEL_LIMIT - maxOut) / TOK_PER_CHAR) - sys.length - extra;
      let doc = list.some((x) => x.ref === DOC_REF) ? keyText : '', docMax = 0;
      if (doc) { docMax = Math.min(14000, roomChars(userPrompt(pctx, tab, list).length + 200)); if (docMax < 2000) { doc = ''; for (const x of list) if (x.ref === DOC_REF) x.ref = ''; } }
      // 그래도 넘치면 (아주 긴 답안) 문제지 뒤를 줄인다 — 줄였다는 표시를 남긴다
      let over = -roomChars(userPrompt({ ...pctx, doc, docMax }, tab, list).length);
      if (over > 0 && pctx.problem.length > over + 2000) pctx.problem = pctx.problem.slice(0, pctx.problem.length - over - CUT_NOTE.length - 1) + '\n' + CUT_NOTE;
      // 응답 → 판정 줄 (sub = 물은 항목들). 이름으로 맞추고 (「1. [지휘관 최초 계획지침]」 · 띄어쓰기 달라도), 물은 수만큼 차례대로 답했으면 자리로도 맞춘다
      const read = (j, sub) => {
        const got = Array.isArray(j.items) ? j.items : [], out = [];
        sub.forEach((x, i) => {
          const nl = norm(x.label);
          const m = got.find((g) => g && norm(g.item) === nl) || got.find((g) => g && nl && norm(g.item).includes(nl)) || (got.length === sub.length ? got[i] : null);
          let v = m ? verdictOf(m.verdict) : null;
          if (!v) return;
          // 임무진술 · 2. 임무는 다섯 요소 표시로 맞추고, 그 밖의 사실 · 사실+판단 항목은 문제지 대조 결과 (sheet) 로 맞춘다 — 둘을 겹쳐 쓰면 「왜 △」 하나를 sheet 「다름」 이 미흡으로 덮었다 (실측 2026-12-03)
          if (v !== '누락' && MARK_KEYS.test(x.key)) v = marksVerdict(m?.note, v) || v;
          else if (v !== '누락' && (x.kind?.[0] === 'fact' || x.kind?.[0] === 'mixed')) v = sheetVerdict(m?.sheet, v, x.kind[0] === 'mixed');
          // 근거는 모든 판정에 남긴다 (전에는 일치면 지웠다). 핵심 항목을 근거 없이 충족이라 하면 판정은 두고 교관이 알아보게 표시한다 — 후한 판정 막기
          let note = clip(m?.note, 120);
          if (v === '충족' && x.w >= 3 && !note) note = NO_EVIDENCE;
          out.push({ x, row: { tab, key: x.key, item: x.label, verdict: v, note } });
        });
        return out;
      };
      const j = parseJSON(await ask(sys, userPrompt({ ...pctx, doc, docMax }, tab, list), maxOut));
      let done = read(j, list);
      // 모델이 몇 항목을 빠뜨리면 그 항목만 한 번 더 묻는다 — 전에는 한둘만 빠져도 그 단계의 등급 제안이 통째로 없었다 (실측 2026-12-03 「항목 10개 중 8개만 판정」)
      const leftOf = () => list.filter((x) => !done.some((d) => d.x === x));
      if (done.length && leftOf().length) {
        calls += 1;
        try { const left = leftOf(); done = [...done, ...read(parseJSON(await ask(sys, userPrompt({ ...pctx, doc, docMax }, tab, left), Math.min(8000, 900 + left.length * 220))), left)]; } catch (e) { console.error('AI 비교 · 빠진 항목 다시 묻기', TAB_NAME[tab], e.message); }
      }
      const n = done.length;
      mine.push(...done.map((d) => d.row));
      items.push(...mine);
      if (!n) { errors.push(`${TAB_NAME[tab]}: 항목을 읽지 못함 (${Array.isArray(j.items) ? j.items.length : 0}개 응답)`); return; }
      // 그래도 판정을 다 못 받은 항목이 있으면 등급은 내지 않는다 (빠진 항목 없이 센 등급만)
      if (n < list.length) { errors.push(`${TAB_NAME[tab]}: 항목 ${list.length}개 중 ${n}개만 판정 — 등급 제안 없음`); return; }
      grade(j.summary);
    } catch (e) { errors.push(`${TAB_NAME[tab]}: ${aiMsg(e)}`); }
  })]);
  if (!items.length && errors.length) throw new Error(errors[0]);
  // 화면 차례대로 (단계 → 답안 항목 차례 · 자리 항목은 그 단계 끝)
  const pos = new Map(pool.map((x, i) => [x.key, i]));
  items.sort((a, b) => a.tab - b.tab || (pos.get(a.key) ?? 0) - (pos.get(b.key) ?? 0));
  // skipped 는 늘 빈 목록 (참고 답안이 없는 단계도 판정한다) — 옛 결과를 읽는 화면 때문에 자리는 둔다
  return { items, areas, fatal, skipped: [], errors, calls, maxTokens, model: MODEL };
}
