// 모범답안 AI 채우기 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」): 문제지 (상급부대 명령 · 적 상황 · 우리 부대 과업) 로 사내 AI 가
//   답안지 (is_key 제출, 학생 화면 모양) 의 글 칸을 채운다 — 세 번 묻는다 (1·2단계 → 3·4단계 → 5~7단계, 앞 결과를 뒤에 넘김).
//   비어 있는 칸만 (교관이 쓴 것은 그대로) · 시간사용계획은 명령서의 시각에서 (꼴이 맞을 때만) · 전투편성은 기본 편성 초안 ·
//   도/서식은 keyDraw (방책도). 7단계 명령서 문서는 열 때 앞 단계로 채워진다
//   (OrderEditor seedBundle) — 여기서는 채점이 읽는 7단계 항목 글만.
//   한 과제에 한 번에 하나 (keyFillJobs) — POST 가 시작 · GET 이 상태 (화면이 3초마다 묻는다). 1~3분.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { one, all, run, now, J, P, DATA_DIR } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { COA_FW, STEPS, filled, decRank } from '../../../shared/mdmp.js';
import { echelonOf, orgDefault } from '../../../shared/echelon.js';
import { chat, parseJSON, compareEnabled, llmUp, LLM_DOWN, aiMsg } from './compare.js';
import { problemText } from './ai.js';
import { problemRev } from './problem.js'; // 「문제지가 바뀌었는가」 지문은 옛 식 그대로 (problem.js — 문제지 글을 넓혀도 이미 채운 모범답안이 다시 채워지지 않게 · 2026-12-03)
import { drawKey } from './keyDraw.js';
import { keyTouched } from '../answers/model.js';
import { refsFor, refsText } from './doctrine.js';

export const keyFillJobs = new Map();
// 답안지 칸 키 → 화면 이름 (참고 교범 「쓴 칸」)
const FIELD_NAME = { guide: '지휘관 최초 계획지침', wnoMission: '준비명령', wnoOrder: '준비명령', tRecv: '시간사용계획', tH: '시간사용계획',
  specified: '명시과업', implied: '추정과업', essential: '필수과업', must: '준수사항', mustNot: '금지사항', facts: '사실 및 가정', problem: '문제규정',
  who: '임무', when: '임무', where: '임무', what: '임무', why: '임무', intent: '지휘관 의도', guide2: '수정된 계획지침', ccir: 'CCIR · EEFI',
  cp: '상대적 전투력 비교', fw: '작전의 틀', cells: '작전의 틀', concept: '작전개념', rows: '워게임 기록', revised: '보완된 방책', sync: '통합전투력운용도표', sust: '통합지속지원도표',
  pros: '방책 장단점', crit: '평가요소 비교', recommend: '건의', decision: '지휘관 결심', adjust: '조정 · 보완 사항', ord: '작전명령',
  'ord.sitEnemy': '1. 상황 (적군)', 'ord.sitOwn': '1. 상황 (아군)', 'ord.sitAttach': '배속 및 파견', 'ord.mission': '2. 임무', 'ord.intent': '지휘관 의도', 'ord.keytasks': '주요과업',
  'ord.endstate': '최종상태', 'ord.concept': '작전개념', 'ord.subTasks': '예하부대 과업', 'ord.coord': '협조지시', 'ord.sustain': '4. 지속지원', 'ord.c2': '5. 지휘 및 통신' };
// 작전 부대별 지시문 · 예시 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」): 전엔 모두 「대대급」 · 「우리 대대 · 보병 3개 중대 · 1중대: …」 고정이라
//   연대 과제에서 「우리 대대 이름을 부대로 쓰지 말 것」 이 정반대 지시가 됐다. 대대 과제 (bn) 의 글자는 전과 같다 — 중대 · 연대 예시는 일반 편제로 잡은 초안 (보병학교 확인 전)
export const keyFillSystem = (unit) => `너는 한국군 ${echelonOf(unit).level} MDMP(군사의사결정과정) 교육의 교관 보조다. 문제지(상급부대 작전명령 · 적 상황 · 우리 부대 과업)를 읽고 `
  + '학생장교 답안을 채점할 기준이 되는 모범답안 초안을 쓴다. 문제지에 있는 부대 · 지명 · 좌표 · 시간을 그대로 쓰고, 없는 사실은 지어내지 않는다 '
  + '(필요하면 「가정:」 으로 표시). 한국군 교리 용어로 짧고 구체적으로, 개조식으로 쓴다. 값에는 항 번호나 칸 이름을 앞에 붙이지 않는다. '
  + '목록이 아닌 칸은 문자열 하나로 쓴다 (여러 줄은 줄바꿈). 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';
// 질문 속 예시 글 (전투력 비교 줄 · 예하 부대 묶음 · 쓰지 말아야 할 우리 부대 이름) — 작전 부대별
const EX = {
  co: { man: '보병 3개 소대 (전투력 96%) · 공병 1개 분대(배속)', fire: '60밀리 박격포 1개 반 · 대대 81밀리 박격포 화력 할당 · 포병(요청 시)', enemy: '보병 2개 중대 · 전차 1개 소대', own: '보병 3개 소대 · …', enemyJ: '보병 2개 중대 · …',
    subs: '1 · 2 · 3소대 · 화기소대 · 배속 부대 등', ownName: '제1중대 등' },
  bn: { man: '보병 3개 중대 (전투력 96%) · 전차 1개 소대(배속)', fire: '81밀리 박격포 1개 소대 · 제100포병대대(여단 직접지원) 화력 할당 · CAS(요청 시)', enemy: '보병 2개 대대 · 전차 1개 중대', own: '보병 3개 중대 · …', enemyJ: '보병 2개 대대 · …',
    subs: '1 · 2 · 3중대 · 화기중대 · 배속 부대 등', ownName: '제1대대 등' },
  rgt: { man: '보병 3개 대대 (전투력 96%) · 전차 1개 중대(배속)', fire: '연대 박격포 · 직접지원 포병 1개 대대 · 사단 포병 화력 할당 · CAS(요청 시)', enemy: '보병 2개 연대 · 전차 1개 대대', own: '보병 3개 대대 · …', enemyJ: '보병 2개 연대 · …',
    subs: '1 · 2 · 3대대 · 직할 중대 · 배속 부대 등', ownName: '제1연대 등' }
};
const exOf = (ctx) => { const e = ctx.e || echelonOf(''); return { e, x: EX[e.key] }; };

// AI 값 → 글: 목록 · 객체로 와도 줄로 잇고, 앞에 붙인 칸 이름 (「1. 상황 가. 적군:」 「최종상태:」 「준비명령 —」) 은 뗀다
const HEAD = /^\s*(?:\d+\.\s*)?(?:\d?\.?[가-하]\.?\s*(?:\(\d\)\s*)?)?(?:상황\s*)?(?:[가-하]\.\s*)?(?:적군|아군|우군|배속\s*및\s*(?:파견|지원)|임무|지휘관\s*의도(?:\s*[—-]\s*목적)?|목적|핵심과업|주요과업|최종상태|작전개념|예하부대\s*과업|협조지시|지속지원|지휘\s*및\s*통신|준비명령(?:\s*[—-]\s*예상\s*임무[^:—-]*)?)\s*[:：—-]\s*/;
// 칸 이름만 있는 첫 줄 (「3.나 예하부대 과업」↵1중대: …) 도 뗀다 — 7단계 명령서에 「3.나 예하부대 과업」 이라는 부대가 생겼다
const HEAD_LINE = /^[^\n]{0,12}(?:예하부대\s*과업|작전개념|협조지시|지속지원|지휘\s*및\s*통신|상황|적군|아군)\s*(?:\([^)\n]{0,30}\))?[.:：]?\s*\n/;
const s_ = (x) => (typeof x === 'string' ? x.trim().replace(HEAD_LINE, '').replace(HEAD, '').trim()
  : Array.isArray(x) ? x.map(s_).filter(Boolean).join('\n')
    : x && typeof x === 'object' ? Object.values(x).map(s_).filter(Boolean).join('\n') : x == null ? '' : String(x));
const lines = (x) => (Array.isArray(x) ? x.map(s_).filter(Boolean) : s_(x).split(/\n+/).map((v) => v.replace(/^[-·•]\s*/, '').trim()).filter(Boolean));
const empty = (v) => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.some((x) => (typeof x === 'string' ? x.trim() : x)))
  || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
// 비어 있는 칸만 채운다
const fill = (dst, src) => { const o = { ...(dst || {}) }; for (const [k, v] of Object.entries(src)) if (empty(o[k]) && !empty(v)) o[k] = v; return o; };

// AI 가 쓴 것의 기록 (data/keyai/<task>.json = { rev: 문제지 글의 지문, st: AI 가 넣은 칸, ov: [{ id, h }] AI 가 그린 도/서식 }) —
// 명령서를 바꾸면 (rev 다름) AI 가 넣고 아무도 안 고친 칸 · 판을 지우고 새 문제지로 다시 채운다 (사용자 2026-11-12 「모범답안 잘못들어간거 같아」:
// 예전 명령서로 채운 답이 빈 칸만 채우는 규칙 때문에 그대로 남았다). 교관이 고친 칸은 그대로
const snapFile = (id) => path.join(DATA_DIR, 'keyai', `${Number(id)}.json`);
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const readSnap = (id) => { try { return JSON.parse(fs.readFileSync(snapFile(id), 'utf8')); } catch { return null; } };
const writeSnap = (id, s) => { fs.mkdirSync(path.dirname(snapFile(id)), { recursive: true }); fs.writeFileSync(snapFile(id), JSON.stringify(s)); };
// 참고 교범 (grading/doctrine.js — 사용자 2026-11-19 「aetem에서 사용하는 교리들」): 마지막 AI 채우기가 단계마다 참고한 조항 { at, steps: { rcv: [{ b, p, ko, why }] … } }
const refsFile = (id) => path.join(DATA_DIR, 'keyai', `${Number(id)}.refs.json`);
// 과제를 지울 때 · 새 과제를 만들 때 이 번호의 기록을 치운다 — 과제 번호는 「가장 큰 번호 + 1」 이라 맨 끝 과제를 지우고 새로 만들면 같은 번호가 다시 나와,
//   지운 과제의 기록 (rev) 을 물려받아 새 과제에 「명령서 변경됨」 이 떴다 (사용자 2026-12-04 「새 과제인데 왜 명령서 변경됨으로 뜨지?」)
export const forgetKeyAi = (id) => { keyFillJobs.delete(Number(id)); for (const f of [snapFile(id), refsFile(id)]) fs.rmSync(f, { force: true }); };
// 옛 기록의 시간사용계획 근거는 걸러 낸다 (2026-11-20 — 시간 칸에는 교범을 달지 않는다)
const NO_REF = '시간사용계획';
export const readRefs = (id) => { let r; try { r = JSON.parse(fs.readFileSync(refsFile(id), 'utf8')); } catch { return null; }
  if (r?.items?.rcv) delete r.items.rcv[NO_REF];
  for (const L of Object.values(r?.steps || {})) for (const x of Array.isArray(L) ? L : []) if (Array.isArray(x.used)) x.used = x.used.filter((n) => n !== NO_REF);
  return r; };
export const writeRefs = (id, r) => { fs.mkdirSync(path.dirname(refsFile(id)), { recursive: true }); fs.writeFileSync(refsFile(id), JSON.stringify(r)); };
// 과제를 새로 만들 때 (샘플 다시 넣기 — 같은 번호의 옛 과제) 남은 AI 기록 (지문 · 참고 교범) 지우기
export const dropKeyAi = (id) => { for (const f of [snapFile(id), refsFile(id)]) fs.rmSync(f, { force: true }); };

// 참고 교범 묶음: 단계마다 조항 3개 (refsFor) · 번호 (R1 …) 를 붙여 질문 끝에 (withRefs) · AI 가 칸마다 돌려준 근거 번호 (refs) 를 단계 · 칸으로 (useRefs)
//   → record() = 화면 「참고 교범」 이 읽는 기록 { at, steps: 단계 → 조항 (used = 쓴 칸), items: 단계 → 칸 이름 → 조항 키, dict: 조항 키 → 내용 }
//   (사용자 2026-11-19 「각각 항목에 참고한 교범」 · 「항목별 혹은 단계별 참고 교범을 분리」). 1단계 칸이 2단계에서 찾은 조항을 근거로 썼으면 1단계에 둔다
export const REF_FIELDS = { rcv: ['guide', 'wnoMission', 'wnoOrder', 'tRecv', 'tH'], msn: ['specified', 'implied', 'essential', 'must', 'mustNot', 'facts', 'problem', 'who', 'when', 'where', 'what', 'why', 'intent', 'guide2', 'ccir'],
  coa: ['cp', 'fw', 'cells', 'concept'], war: ['rows', 'revised', 'sync', 'sust'], dec: ['pros', 'crit', 'recommend', 'decision', 'adjust'],
  ord: Object.keys(FIELD_NAME).filter((k) => k.startsWith('ord.')) };
const stepOfField = (key) => (/^ord(\.|$)/.test(key) ? 'ord' : Object.keys(REF_FIELDS).find((k) => k !== 'ord' && REF_FIELDS[k].includes(key.split('.')[0])) || null);
export function refBook(def) {
  const R = Object.fromEntries(['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].map((k) => [k, refsFor(k, def, 3)]));
  let rn = 0; const byId = new Map();
  for (const k of Object.keys(R)) for (const r of R[k]) { r.id = `R${++rn}`; r.used = []; byId.set(r.id, { r, step: k }); }
  const keyOf = (r) => `${r.b} ${r.p}`.trim();
  const items = {}, dict = {};
  for (const k of Object.keys(R)) for (const r of R[k]) dict[keyOf(r)] = { b: r.b, p: r.p, ko: r.ko, why: r.why };
  const withRefs = (p, ...keys) => {
    const list = keys.flatMap((k) => R[k]);
    if (!list.length) return p;
    return `${p}\n\n${refsText(list)}`.replace(/^- \[(.+?)\]/gm, (m, x) => { const r = list.find((y) => `${y.b} ${y.p}` === x); return r ? `- ${r.id} [${x}]` : m; })
      + '\n근거: 출력 JSON 에 "refs" 를 더한다 — {"칸 키":["R1"]} (그 칸을 쓸 때 참고한 조항 번호만 · 참고하지 않은 칸은 쓰지 않는다).';
  };
  const useRefs = (j, ...steps) => { const ok = new Set(steps.flatMap((k) => R[k].map((r) => r.id))); for (const [key, ids] of Object.entries(j?.refs && typeof j.refs === 'object' ? j.refs : {})) {
    // 시간사용계획 (tRecv · tH) 은 명령서의 시각을 옮겨 쓰는 칸 — 교범 근거를 달지 않는다 (사용자 2026-11-20 「최초 시간사용계획에 교범 계속 붙일겨?」)
    const k0 = String(key).trim(), name = FIELD_NAME[k0] || FIELD_NAME[k0.split('.')[0]], st = stepOfField(k0); if (!name || !st || k0 === 'tRecv' || k0 === 'tH') continue;
    for (const id of Array.isArray(ids) ? ids : [ids]) { const x = byId.get(String(id).trim().toUpperCase()); if (!x || !ok.has(x.r.id)) continue; // 그 질문에 넣은 조항만
      const L = ((items[st] = items[st] || {})[name] = items[st][name] || []);
      if (!L.includes(keyOf(x.r))) L.push(keyOf(x.r));
      // 조항별 보기의 「쓴 칸」 (같은 문단이 두 단계에 걸리면 둘 다)
      for (const { r } of byId.values()) if (r.b === x.r.b && r.p === x.r.p && !r.used.includes(name)) r.used.push(name); } } };
  return { R, withRefs, useRefs, record: () => ({ at: now(), steps: R, items, dict }) };
}
const same = (a, b) => J(a ?? null) === J(b ?? null);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
// kept: AI 가 넣었다가 교관이 고친 칸 — 옛 명령서 기준이라 다시 채운 뒤 「직접 고친 칸」 으로 알린다 (사용자 2026-11-13 「응」)
const filledV = (v) => (isObj(v) ? Object.values(v).some(filledV) : filled(v)); // 공용 filled + 객체는 안의 값 하나라도
function unAi(cur, snap, kept = []) {
  const o = JSON.parse(J(cur || {}));
  for (const [k, sv] of Object.entries(snap || {})) {
    const cv = o[k];
    if (!isObj(cv) || !isObj(sv)) continue;
    for (const [f, v] of Object.entries(sv)) {
      // 과업 목록: AI 가 넣은 문장만 (교관이 형광펜으로 옮긴 것 — src — 은 늘 남긴다)
      if (f === 'tasks' && Array.isArray(v) && Array.isArray(cv[f])) { const ai = new Set(v.filter((x) => !x?.src).map((x) => x?.text)); cv[f] = cv[f].filter((x) => x?.src || !ai.has(x?.text)); }
      else if (same(cv[f], v)) delete cv[f];
      else if (isObj(v) && isObj(cv[f])) { for (const [g, w] of Object.entries(v)) if (same(cv[f][g], w)) delete cv[f][g]; else if (filledV(cv[f][g])) kept.push(k); }
      else if (filledV(cv[f])) kept.push(k);
    }
  }
  return o;
}
// 단계 키 → 이름 (dec 는 5 · 6단계가 함께 쓴다) — 공용 STEPS 에서
const STEP_N = STEPS.reduce((o, st) => ({ ...o, [st.key]: o[st.key] ? o[st.key].replace('단계', ` · ${st.n}단계`) : `${st.n}단계` }), {});
// 지금 문제지가 AI 가 채울 때의 것과 다른가 (화면이 저절로 다시 채운다)
export function keyStale(t) { // t = 과제 줄 (이미 읽은 것)
  const s = readSnap(t.id);
  return !!s && s.rev !== hash(problemRev(t));
}

function prompt1(ctx) {
  return `${ctx.head}\n\n문제지:\n${ctx.problem}\n\n1단계(계획 · 명령 수령)와 2단계(임무분석) 모범답안을 쓴다.\n`
    + '출력 형식 (JSON만):\n{"guide":"지휘관 최초 계획지침 (3~5줄)","wnoMission":"준비명령 — 예상 임무 · 작전 유형 (한 줄)","wnoOrder":"준비명령 — 예하 부대가 지금 시작할 준비 (3~5줄)",'
    + '"specified":["명시과업 — 상급부대 명령의 우리 부대 과업 문장에서"],"implied":["추정과업"],"essential":["필수과업 — specified · implied 문장 그대로 골라"],'
    + '"must":"준수사항","mustNot":"금지사항","facts":"사실 및 가정 (사실 · 가정 구분)","problem":"문제규정",'
    + '"who":"누가","when":"언제","where":"어디서","what":"무엇을","why":"왜",'
    + '"intent":"최초 지휘관 의도 — 목적 · 주요과업 · 최종상태","guide2":"수정된 지휘관 계획지침","ccir":"최초 CCIR (PIR · FFIR) · EEFI",'
    // 최초 시간사용계획 (사용자 2026-11-13 「왜 자동 채우기가 안 되는지」 — 시간 칸은 채우지 않게 되어 있어 배포가 늘 막혔다)
    + `"tRecv":"상급부대 계획 · 명령 수령 시각","tH":"${ctx.def ? '방어 준비 완료' : '작전 개시'} 시각 (H시)"}\n`
    + `tRecv · tH 는 「D-2 09:00」 「D일 18:00」 꼴로만 쓴다. D 는 H시가 있는 날. 문제지의 발령 일시 · ${ctx.def ? '방어 준비 완료' : '공격 개시'} 시한에서 셈하고, `
    + `없으면 교리대로 가정 (tRecv 는 D-7 ~ D일, tH 는 ${ctx.def ? 'D-5 ~ D+1' : 'D-1 ~ D+2'}, tRecv 가 tH 보다 앞).`;
}
// 「D-2 09:00」 · 「D일 18:00」 · 「D+1 06:00」 → 같은 꼴 (Main.jsx DTPick 이 읽는 꼴) · 날 범위 밖 · 틀린 꼴이면 '' / 분 (D일 00:00 = 0)
const DT_RE = /^D\s*(?:([+-])\s*(\d{1,2}))?\s*일?\s*(\d{1,2})\s*[:시]\s*(\d{2})/;
function dtOf(v, lo, hi) {
  const m = DT_RE.exec(String(v || '').trim().toUpperCase());
  if (!m) return null;
  const day = m[1] ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : 0, h = Number(m[3]), mi = Number(m[4]);
  if (day < lo || day > hi || h > 23 || mi > 59) return null;
  return { text: `${day === 0 ? 'D일' : day < 0 ? `D${day}` : `D+${day}`} ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`, min: day * 1440 + h * 60 + mi };
}
function prompt2(ctx, a) {
  const fw = COA_FW[ctx.def ? 'def' : 'atk'];
  const { e, x } = exOf(ctx);
  return `${ctx.head}\n\n문제지:\n${ctx.problem}\n\n임무분석 결과:\n- 임무: ${[a.who, a.when, a.where, a.what, a.why].map(s_).join(' ')}\n- 필수과업: ${lines(a.essential).join(' · ')}\n- 지휘관 의도: ${s_(a.intent)}\n\n`
    + `3단계(방책수립)와 4단계(방책분석)의 모범답안을 방책 하나(승인될 방책)로 쓴다.\n작전의 틀 종류 (fw 번호): ${fw.map((f, i) => `${i} = ${f[0]} (${f[1].join(' · ')})`).join(' / ')}\n`
    // 상대적 전투력 비교 (원본 COA: 구분 기동 · 화력 · 정보 · 방호 · 지속지원 | 아군 가용 전투력 | 적 예상 전투력 | 전투력비 1 : n | 평가 우세 · 대등 · 열세)
    + `1. 상대적 전투력 비교 (방책 공통) — 네 줄 기동 · 화력 · 정보 · 방호 · 지속지원. own = 우리 ${e.self}의 가용 전투력 = ${e.self} 편제 + 배속 + 상급부대가 주는 지원 `
    + `(문제지의 배속 및 전속 · 직접지원 포병 · 근접항공지원 · 공격헬기 · 전투력 수준 % 를 그 줄의 기능에 맞게 그대로 옮긴다; 화력 줄에 ${e.self} 박격포만 쓰지 말 것), `
    + `부대 종류 · 수량으로 (예: 기동 「${x.man}」, 화력 「${x.fire}」), enemy = 우리 ${e.self} 정면에 올 적의 예상 전투력을 부대 종류 · 수량으로 `
    + `(예: 「${x.enemy}」), ` + 'ratio = 아군 : 적 = 「1 : n」 (같은 단위로 환산한 비, 소수 한 자리), eval = 「우세」 「대등」 「열세」 중 하나로 시작하고 시사점 한 줄 — 전투력비와 맞게 (1 : n 에서 n 이 1 보다 크면 적이 많다; 방어는 1 : 3 까지 대등으로 볼 수 있다). '
    + '부대 이름만 늘어놓지 말 것. 문제지에 수량이 없으면 편제 기준으로 「가정:」.\n'
    + '2. 작전의 틀: fw 번호를 고르고 cells 는 그 틀의 세 구성요소 순서대로. 3. 작전개념도 같은 틀의 구성요소 이름으로 (다른 틀 · 공격 용어를 섞지 말 것).\n'
    + `출력 형식 (JSON만):\n{"cp":[{"fn":"기동","own":"${x.own}","enemy":"${x.enemyJ}",` + '"ratio":"1 : 2.5","eval":"열세 — 시사점"},{"fn":"화력",…},{"fn":"정보",…},{"fn":"방호 · 지속지원",…}],'
    + '"fw":0,"cells":["첫 구성요소에서 어느 부대가 어디서 무슨 과업을","둘째 구성요소 — 부대 · 위치 · 과업","셋째 구성요소 — 부대 · 위치 · 과업"],"concept":"작전개념 (5~8줄)",'
    + '"rows":[{"time":"시간 · 국면","own":"아군 행동","enemy":"적 대응","counter":"아군 역대응","key":true}],"revised":"워게임 결과로 보완된 방책 (3~5줄)",'
    + '"sync":[["지휘통제 — 사건 1 때 할 일","사건 2 때","사건 3 때"],["정보 …"],["기동 …"],["화력 …"],["방호 …"],["작전지속지원 …"]],'
    + '"sust":[["보급 — 사건 1 때 (품목 · 양)","사건 2 때","사건 3 때"],["수송 (수단 · 경로) …"],["정비 (우선순위) …"],["의무 (후송 · 구호소) …"]]}\n'
    + 'sync 는 통합전투력운용도표 — 여섯 줄 (지휘통제 · 정보 · 기동 · 화력 · 방호 · 작전지속지원) × rows 의 사건 수만큼, 칸마다 그 사건 때 그 기능이 할 일 한 줄. '
    + 'sust 는 통합지속지원도표 — 네 줄 (보급 · 수송 · 정비 · 의무) × rows 의 사건 수만큼. 칸 앞에 기능 이름을 붙이지 말 것.\ncells 는 고른 틀의 세 구성요소 순서대로, 구성요소 이름이 아니라 그 안에서 누가 어디서 무엇을 하는지 (예: 「' + `1${e.sub}` + ': 봉평 북쪽 고지 방어 · 적 주력 저지」). rows 는 결정적 사건 위주 3~5줄.';
}
// d = { coas: 답안지의 방책 번호들, rank: 순위법인가, names: 이미 있는 평가요소 이름, concepts: 방책마다 작전개념 }
function prompt3(ctx, a, b, d) {
  const n = d.coas.length;
  const { e, x } = exOf(ctx);
  return `${ctx.head}\n\n문제지:\n${ctx.problem}\n\n임무분석:\n- 임무: ${[a.who, a.when, a.where, a.what, a.why].map(s_).join(' ')}\n- 지휘관 의도: ${s_(a.intent)}\n방책 1 작전개념:\n${s_(b.concept)}\n보완된 방책:\n${s_(b.revised)}\n\n`
    + `비교할 방책 (${d.coas.map((k) => '방책 ' + k).join(' · ')}):\n${d.concepts}\n\n`
    + '5·6단계(방책비교 · 승인)와 7단계(작전명령) 모범답안을 쓴다. 방책은 하나(방책 1)를 승인한다.\n'
    + '출력 형식 (JSON만):\n{"pros":{"1":{"pro":"방책 1 장점","con":"방책 1 단점"},"2":{"pro":"…","con":"…"}},"crit":[{"name":"평가요소","w":30,"vals":{"1":4,"2":3}}],"recommend":"건의 방책 · 근거","decision":"지휘관 결심","adjust":"조정 · 보완된 방책 사항",'
    + '"ord":{"sitEnemy":"1. 상황 가. 적군","sitOwn":"나. 아군","sitAttach":"다. 배속 및 파견","mission":"2. 임무 (한 문장)","intent":"3.가 지휘관 의도 — 목적","keytasks":"주요과업","endstate":"최종상태",'
    + `"concept":"작전개념","subTasks":"1${e.sub}: 과업\\n2${e.sub}: 과업\\n3${e.sub}: 과업\\n…",` + '"coord":"3.다 협조지시","sustain":"4. 지속지원","c2":"5. 지휘 및 통신"}}\n'
    + `pros 는 방책마다 (${d.coas.join(', ')}). crit 는 ${d.names.length ? `이 평가요소를 이 순서 그대로: ${d.names.join(' / ')}` : '4~5개'}, w 합계 100. `
    + `vals 는 방책마다 (${d.coas.join(', ')}) ${d.rank ? `순위 1~${n} (1 = 가장 유리, 한 줄 안에서 같은 순위 없이)` : '점수 1~5 (클수록 유리)'}.\n`
    + `subTasks 는 우리 ${e.self}가 예하 ${e.sub} (${x.subs}) 에 주는 과업 — 줄마다 「부대: 과업」. 우리 ${e.self} 이름 (${x.ownName}) 을 부대로 쓰지 말 것. 방책 1 의 작전의 틀 · 작전개념과 맞출 것.`;
}

// 5단계 평가요소 비교표: 교관이 쓴 이름 · 가중치 · 점수는 그대로, 빈 칸만 AI 값으로.
//   가중치 = 이미 쓴 가중치를 뺀 나머지 (100 까지) 를 빈 줄에 AI 가중치 비율로 · 점수법 = 1~5 · 순위법 = 그 줄에서 아직 안 쓴 순위를 AI 순서대로
const nameKey = (x) => String(x || '').replace(/[^0-9A-Za-z가-힣]/g, '');
export function fillCrit(cur, ai, coas, rank) {
  const rows = Array.isArray(cur) && cur.some((x) => s_(x?.name)) ? cur.map((x) => ({ ...x, vals: { ...(x?.vals || {}) } })) : ai.map((x) => ({ name: x.name, w: '', vals: {} }));
  const pick = (r, i) => ai.find((x) => nameKey(x.name) === nameKey(r.name)) || ai[i] || {};
  const fixed = rows.reduce((n, r) => n + (empty(r.w) ? 0 : Number(r.w) || 0), 0);
  const open = rows.map((r, i) => (empty(r.w) ? i : -1)).filter((i) => i >= 0);
  if (open.length && fixed < 100) {
    const base = open.map((i) => pick(rows[i], i).w || 1), tot = base.reduce((x, y) => x + y, 0);
    let left = 100 - fixed;
    open.forEach((i, j) => { const v = j === open.length - 1 ? left : Math.round(((100 - fixed) * base[j]) / tot); rows[i].w = v; left -= v; });
  }
  rows.forEach((r, i) => {
    const a = pick(r, i).vals || {};
    if (rank) {
      const used = new Set(coas.map((k) => Number(r.vals[k])).filter((v) => v > 0));
      const free = coas.map((_, n) => n + 1).filter((v) => !used.has(v));
      coas.filter((k) => empty(r.vals[k])).sort((x, y) => (a[x] ?? 99) - (a[y] ?? 99)).forEach((k, n) => { if (free[n]) r.vals[k] = String(free[n]); });
    } else coas.forEach((k) => { if (empty(r.vals[k])) r.vals[k] = String(Math.min(5, Math.max(1, Math.round(a[k] || 3)))); });
  });
  return rows;
}

async function runFill(taskId) {
  if (!(await llmUp(true))) throw new Error(LLM_DOWN);
  const t = taskOf(taskId);
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  if (!s) {
    run("INSERT INTO submissions (task_id, student_id, code, started_at, updated_at, is_key) VALUES (?, (SELECT id FROM users WHERE role = 'instructor' ORDER BY id LIMIT 1), '답안지', ?, ?, 1)", t.id, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  }
  const problem = problemText(t);
  if (!problem.trim()) throw new Error('문제지가 비어 있습니다 · 먼저 상급부대 계획 · 명령을 넣으세요');
  const def = t.type === 'def';
  const ctx = { def, problem, e: echelonOf(t.unit), head: `과제: [${t.code}] ${t.title} (${def ? '방어' : '공격'}) · 작전 부대 ${t.unit || '대대'}` };
  const step = (n) => keyFillJobs.set(t.id, { ...keyFillJobs.get(t.id), step: n });
  const { withRefs, useRefs, record } = refBook(def);
  // 응답을 못 읽으면 한 번 더 묻는다 (같은 질문 · 「JSON 만」 다시 강조)
  const ask = async (p, max) => { try { return parseJSON(await chat(keyFillSystem(t.unit), p, max)); } catch (e) { console.error('keyFill 다시 묻기', t.id, e.message); return parseJSON(await chat(keyFillSystem(t.unit), `${p}

주의: 앞 응답이 올바른 JSON 이 아니었다. 글 안에 큰따옴표(")를 쓰지 말고 「」 를 쓴다. JSON 객체만 출력한다.`, max)); } };
  step('1 · 2단계');
  const a = await ask(withRefs(prompt1(ctx), 'rcv', 'msn'), 3000); useRefs(a, 'rcv', 'msn');
  step('3 · 4단계');
  const b = await ask(withRefs(prompt2(ctx, a), 'coa', 'war'), 6000); useRefs(b, 'coa', 'war');
  step('5 ~ 7단계');
  // 5단계 비교표: 답안지에 이미 있는 방책 · 비교 방법 · 평가요소 이름에 맞춰 묻는다 (빈 가중치 · 점수만 채운다 — 사용자 2026-11-13 「순위별, 점수별 가중치는 다 채워줘야」)
  const pre = P(s.steps, {});
  const coasK = Array.isArray(pre.coa?.coas) && pre.coa.coas.length ? pre.coa.coas.map(String) : ['1'];
  const rank = decRank(pre.dec); // 방법을 안 골랐으면 순위법 — 학생 화면 · 채점 글과 같은 규칙
  const names = (Array.isArray(pre.dec?.crit) ? pre.dec.crit : []).map((x) => s_(x?.name)).filter(Boolean);
  const concepts = coasK.map((k) => `방책 ${k}: ${s_(pre.coa?.concept?.[k]) || (k === '1' ? '위 방책 1 작전개념' : '작전개념 없음 (방책 1 과 다른 대안으로 가정)')}`).join('\n');
  const c = await ask(withRefs(prompt3(ctx, a, b, { coas: coasK, rank, names, concepts }), 'dec', 'ord'), 4500); useRefs(c, 'dec', 'ord');
  // 참고 교범 기록은 세 질문이 모두 끝난 뒤에만 (사용자 2026-11-19 「ai로 채우기도 전에 왜 참고교범이 떠버리냐」 — 시작할 때 써 두어 실패해도 남았다)
  writeRefs(t.id, record()); // 칸별 (items) · 조항 (dict) 까지

  // 지금 답안지 위에 (그 사이 교관이 쓴 것 · 빈 칸만)
  const rev = hash(problemRev(t)), snap = readSnap(t.id), stale = !!snap && snap.rev !== rev;
  const keptK = [];
  const cur = stale ? unAi(P(one('SELECT steps FROM submissions WHERE id = ?', s.id).steps, {}), snap.st, keptK) : P(one('SELECT steps FROM submissions WHERE id = ?', s.id).steps, {});
  // 다시 채운 뒤 화면에 알릴 「직접 고친 칸」 — 단계마다 칸 수 ([{ step, n }])
  if (stale) keyFillJobs.set(t.id, { ...keyFillJobs.get(t.id), refilled: true, kept: Object.entries(STEP_N).map(([k, step]) => ({ step, n: keptK.filter((x) => x === k).length })).filter((x) => x.n) });
  if (stale) for (const o of snap.ov || []) {
    const r = one('SELECT shapes FROM overlays WHERE id = ? AND submission_id = ?', o.id, s.id);
    if (r && hash(r.shapes) === o.h) run('DELETE FROM overlays WHERE id = ?', o.id);
  }
  const st = { ...cur };
  // 시간 칸: 꼴 · 날 범위가 맞고 수령이 H시보다 앞일 때만 (아니면 교관이 고른다)
  const tR = dtOf(a.tRecv, -7, 0), tH = dtOf(a.tH, def ? -5 : -1, def ? 1 : 2);
  const times = tR && tH && tR.min < tH.min ? { tRecv: tR.text, tH: tH.text } : {};
  st.rcv = fill(cur.rcv, { guide: s_(a.guide), wnoMission: s_(a.wnoMission), wnoOrder: s_(a.wnoOrder), ...times });
  const ess = new Set(lines(a.essential));
  const tasks = [...lines(a.specified).map((x) => ({ kind: '명시', text: x, essential: ess.has(x), purpose: '' })),
    ...lines(a.implied).map((x) => ({ kind: '추정', text: x, essential: ess.has(x), purpose: '' }))];
  st.msn = fill(cur.msn, { tasks, must: s_(a.must), mustNot: s_(a.mustNot), facts: s_(a.facts), problem: s_(a.problem), who: s_(a.who), when: s_(a.when),
    where: s_(a.where), what: s_(a.what), why: s_(a.why), intent: s_(a.intent), guide2: s_(a.guide2), ccir: s_(a.ccir) });
  // 교관이 형광펜으로 옮긴 과업 (src) 만 있으면 AI 과업을 앞에 붙인다
  const curT = Array.isArray(cur.msn?.tasks) ? cur.msn.tasks : [];
  // (형광펜 과업과 같은 문장 — 띄어쓰기 · 문장부호 · 「대대는」 차이 — 은 빼고 · 중대 과제는 「중대는」 · 연대 과제는 「연대는」, 사용자 2026-12-03 작전 부대별)
  const selfRe = new RegExp(`^\\s*(?:우리\\s*)?${ctx.e.self}는\\s*`);
  const nrm = (x) => String(x || '').replace(selfRe, '').replace(/[^0-9A-Za-z가-힣]/g, '');
  if (curT.length && curT.every((x) => x?.src) && tasks.length) {
    const have = curT.map((x) => nrm(x.text));
    st.msn.tasks = [...tasks.filter((x) => { const k = nrm(x.text); return !have.some((h) => h.includes(k) || k.includes(h)); }), ...curT];
  }
  // 평가 첫 말 (우세 · 대등 · 열세) 은 전투력비에서 — 「1 : 2.0 · 우세」 처럼 어긋나게 쓴다. 아군 : 적 = 1 : n,
  // 방어 n ≤ 0.67 우세 · ≤ 3 대등 · 그 위 열세 / 공격 n ≤ 0.34 (3 : 1) 우세 · ≤ 1 대등 · 그 위 열세
  const evalOf = (ratio, ev) => {
    const m = String(ratio).match(/([\d.]+)\s*[:：]\s*([\d.]+)/), n = m && Number(m[1]) > 0 ? Number(m[2]) / Number(m[1]) : NaN;
    if (!Number.isFinite(n)) return ev;
    const w = n <= (def ? 0.67 : 0.34) ? '우세' : n <= (def ? 3 : 1) ? '대등' : '열세';
    return `${w} — ${String(ev).replace(/^\s*(우세|대등|열세)\s*[—.:,·-]?\s*/, '')}`.replace(/ — $/, '');
  };
  const cp = (Array.isArray(b.cp) ? b.cp : []).slice(0, 4).map((x) => ({ own: s_(x?.own), enemy: s_(x?.enemy), ratio: s_(x?.ratio), eval: evalOf(s_(x?.ratio), s_(x?.eval)) }));
  const fwN = Number.isInteger(b.fw) && b.fw >= 0 && b.fw <= 2 ? b.fw : 0;
  const cc = cur.coa || {};
  st.coa = { ...cc, coas: Array.isArray(cc.coas) && cc.coas.length ? cc.coas : ['1'],
    cp: empty((cc.cp || []).flatMap((x) => [x?.own, x?.enemy, x?.ratio, x?.eval])) ? cp : cc.cp,
    fw: { ...(cc.fw || {}), ...(cc.fw?.['1'] == null ? { 1: fwN } : {}) },
    // 구성요소 이름만 돌려준 칸 (「근접 작전」) 은 빈 칸으로
    // 앞에 붙인 구성요소 이름 (「경계지역 작전: …」) 도 뗀다 — 칸 이름이 이미 위에 있다
    cells: { ...(cc.cells || {}), ...(empty(cc.cells?.['1']) ? { 1: lines(b.cells).slice(0, 3).map((x) => { const names = COA_FW[def ? 'def' : 'atk'].flatMap((f) => f[1]); const v = names.reduce((s, n) => s.replace(new RegExp('^' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:：—-]\\s*'), ''), x.trim()); return names.includes(v) ? '' : v; }) } : {}) },
    concept: { ...(cc.concept || {}), ...(empty(cc.concept?.['1']) ? { 1: s_(b.concept) } : {}) } };
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 8).map((x) => ({ time: s_(x?.time), own: s_(x?.own), enemy: s_(x?.enemy), counter: s_(x?.counter), key: !!x?.key }));
  const cw = cur.war || {};
  // 통합전투력운용도표 · 통합지속지원도표: { 'r-e사건': 글 } (screens/Wargame.jsx SYNC_FN · SUST_FN · COLS)
  const grid = (g, nr) => { const o = {}; (Array.isArray(g) ? g : []).slice(0, nr).forEach((row, ri) => (Array.isArray(row) ? row : []).slice(0, Math.max(rows.length, 1)).forEach((x, ei) => { const v = s_(x).replace(/^(지휘통제|정보|기동|화력|방호|작전지속지원|보급|수송|정비|의무)\s*[—:-]\s*/, ''); if (v) o[ri + '-e' + ei] = v; })); return o; };
  const syncN = grid(b.sync, 6), sustN = grid(b.sust, 4);
  st.war = { ...cw, ...(empty(cw.sync?.['1']) && Object.keys(syncN).length ? { sync: { ...(cw.sync || {}), 1: syncN } } : {}), ...(empty(cw.sust?.['1']) && Object.keys(sustN).length ? { sust: { ...(cw.sust || {}), 1: sustN } } : {}), rows: { ...(cw.rows || {}), ...(empty(cw.rows?.['1']) ? { 1: rows } : {}) }, revised: { ...(cw.revised || {}), ...(empty(cw.revised?.['1']) ? { 1: s_(b.revised) } : {}) } };
  const cd = cur.dec || {};
  const aiCrit = (Array.isArray(c.crit) ? c.crit : []).slice(0, 6).map((x) => ({ name: s_(x?.name), w: Number(x?.w) || 0,
    vals: Object.fromEntries(coasK.map((k) => [k, Number(x?.vals?.[k] ?? (k === '1' ? x?.score : undefined))]).filter(([, v]) => Number.isFinite(v) && v > 0)) })).filter((x) => x.name);
  const aiPro = (k) => (c.pros && typeof c.pros === 'object' ? c.pros[k] : null) || (k === '1' ? { pro: c.pro, con: c.con } : null) || {};
  st.dec = { ...fill(cd, { recommend: s_(c.recommend), decision: s_(c.decision), adjust: s_(c.adjust) }), approved: cd.approved || '1', method: cd.method || (rank ? 'rank' : 'score'),
    pros: { ...(cd.pros || {}), ...Object.fromEntries(coasK.map((k) => [k, fill(cd.pros?.[k], { pro: s_(aiPro(k).pro), con: s_(aiPro(k).con) })])) },
    crit: fillCrit(cd.crit, aiCrit, coasK, rank) };
  const o = c.ord || {};
  // 7단계: 명령서 문서 (doc) 를 이미 쓴 답안지는 그대로 — 문서가 없을 때만 항목 글
  if (!cur.ord?.doc) st.ord = fill(cur.ord, { sitEnemy: s_(o.sitEnemy), sitOwn: s_(o.sitOwn), sitAttach: s_(o.sitAttach), mission: s_(o.mission), intent: s_(o.intent),
    keytasks: s_(o.keytasks), endstate: s_(o.endstate), concept: [s_(o.concept), '', ''], subTasks: s_(o.subTasks), coord: s_(o.coord), sustain: s_(o.sustain), c2: s_(o.c2) });
  run('UPDATE submissions SET steps = ?, updated_at = ? WHERE id = ?', J(st), now(), s.id);
  keyTouched(s.task_id); // AI 채우기도 모범답안을 바꾼다 — 그림까지 다 그린 뒤 (2분 뒤) 학생 답안 AI 판정을 다시
  // 기록: 이번에 AI 가 넣은 칸 (앞서 넣은 것 중 남은 것과 함께)
  const mine = stale || !snap ? {} : JSON.parse(J(snap.st || {}));
  for (const k of ['rcv', 'msn', 'coa', 'war', 'dec', 'ord']) for (const [f, v] of Object.entries(st[k] || {})) if (!same(cur[k]?.[f], v)) (mine[k] = mine[k] || {})[f] = v;
  const ov = stale || !snap ? [] : (snap.ov || []);
  writeSnap(t.id, { rev, at: now(), st: mine, ov });
  // 전투편성: 비어 있으면 전투편성 화면의 기본 편성 (작전 부대별 orgDefault — 대대는 ORG_DEFAULT: 대대본부 · 1~3중대 · 화기중대 · 배속) 을 초안으로 (방책 1 · 자동 판 —
  //   교관이 전투편성 화면에서 고치면 그 판이 된다). 전에는 채우지 않아 「도/서식 8종 (전투편성 없음)」 으로 배포가 막혔다
  if (!one('SELECT id FROM orgs WHERE submission_id = ? LIMIT 1', s.id)) {
    run('INSERT INTO orgs (submission_id, coa, version, units, auto, created_at) VALUES (?, ?, ?, ?, ?, ?)', s.id, '1', 1, J(orgDefault(t.unit, t.type)), 1, now());
  }
  // 방책도 (적 방책 · 아군 기동 방책 1) — 실패해도 글 칸은 남는다
  step('방책도');
  try {
    const before = new Set(all('SELECT id FROM overlays WHERE submission_id = ?', s.id).map((x) => x.id));
    const r = await drawKey(t, s.id, { concept: s_(st.coa?.concept?.['1']), cells: lines(st.coa?.cells?.['1']), intent: s_(st.msn?.intent), sub: s_(st.ord?.subTasks) }, ctx);
    const drawn = all('SELECT id, shapes FROM overlays WHERE submission_id = ?', s.id).filter((x) => !before.has(x.id)).map((x) => ({ id: x.id, h: hash(x.shapes) }));
    if (drawn.length) writeSnap(t.id, { rev, at: now(), st: mine, ov: [...ov, ...drawn] });
    // 통합화력운용도표: 그린 표적의 타격 수단 · 우선순위 · 조건 (비어 있을 때)
    if (r?.fireAttr && Object.keys(r.fireAttr).length) {
      const now2 = P(one('SELECT steps FROM submissions WHERE id = ?', s.id).steps, {});
      if (empty(now2.war?.fire?.['1'])) {
        now2.war = { ...(now2.war || {}), fire: { ...(now2.war?.fire || {}), 1: r.fireAttr } };
        run('UPDATE submissions SET steps = ?, updated_at = ? WHERE id = ?', J(now2), now(), s.id);
        keyTouched(s.task_id);
        (mine.war = mine.war || {}).fire = now2.war.fire;
        writeSnap(t.id, { ...(readSnap(t.id) || { rev }), st: mine });
      }
    }
    keyFillJobs.set(t.id, { ...keyFillJobs.get(t.id), drew: r });
  } catch (e) { console.error('keyDraw', t.id, e.message); }
}

export function startKeyFill(taskId) {
  if (!compareEnabled) throw new HttpError(503, '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  const id = taskOf(taskId).id;
  if (keyFillJobs.get(id)?.state === 'running') return keyFillJobs.get(id);
  keyFillJobs.set(id, { state: 'running', at: now(), step: '시작' });
  runFill(id).then(() => { const { step, ...j } = keyFillJobs.get(id) || {}; keyFillJobs.set(id, { ...j, state: 'done', at: now() }); }) // 돌며 모은 것 (drew · refilled · kept) 은 그대로
    .catch((e) => { console.error('keyFill', id, e); keyFillJobs.set(id, { state: 'failed', at: now(), error: aiMsg(e).slice(0, 200) }); });
  return keyFillJobs.get(id);
}

// 시험용 (test/echelon.test.js — 대대 과제의 질문 글이 전과 같은지): 질문 글 만들기
export const keyPrompts = { prompt1, prompt2, prompt3 };
