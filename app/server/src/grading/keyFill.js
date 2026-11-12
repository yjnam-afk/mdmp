// 모범답안 AI 채우기 (사용자 2026-11-12 「모범답안은 ai가 한번 채워줘」): 문제지 (상급부대 명령 · 적 상황 · 우리 부대 과업) 로 사내 AI 가
//   답안지 (is_key 제출, 학생 화면 모양) 의 글 칸을 채운다 — 세 번 묻는다 (1·2단계 → 3·4단계 → 5~7단계, 앞 결과를 뒤에 넘김).
//   비어 있는 칸만 (교관이 쓴 것은 그대로) · 도/서식 · 전투편성 (그림) 과 시간 칸은 채우지 않는다. 7단계 명령서 문서는 열 때 앞 단계로 채워진다
//   (OrderEditor seedBundle) — 여기서는 채점이 읽는 7단계 항목 글만.
//   한 과제에 한 번에 하나 (keyFillJobs) — POST 가 시작 · GET 이 상태 (화면이 3초마다 묻는다). 1~3분.
import { one, run, now, J, P } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { COA_FW } from '../../../shared/mdmp.js';
import { chat, parseJSON, compareEnabled } from './compare.js';
import { problemText } from './ai.js';
import { drawKey } from './keyDraw.js';

export const keyFillJobs = new Map();
const SYSTEM = '너는 한국군 대대급 MDMP(군사의사결정과정) 교육의 교관 보조다. 문제지(상급부대 작전명령 · 적 상황 · 우리 부대 과업)를 읽고 '
  + '학생장교 답안을 채점할 기준이 되는 모범답안 초안을 쓴다. 문제지에 있는 부대 · 지명 · 좌표 · 시간을 그대로 쓰고, 없는 사실은 지어내지 않는다 '
  + '(필요하면 「가정:」 으로 표시). 한국군 교리 용어로 짧고 구체적으로, 개조식으로 쓴다. 값에는 항 번호나 칸 이름을 앞에 붙이지 않는다. '
  + '목록이 아닌 칸은 문자열 하나로 쓴다 (여러 줄은 줄바꿈). 반드시 JSON 객체만 출력한다(설명 · 코드펜스 금지).';

// AI 값 → 글: 목록 · 객체로 와도 줄로 잇고, 앞에 붙인 칸 이름 (「1. 상황 가. 적군:」 「최종상태:」 「준비명령 —」) 은 뗀다
const HEAD = /^\s*(?:\d+\.\s*)?(?:\d?\.?[가-하]\.?\s*(?:\(\d\)\s*)?)?(?:상황\s*)?(?:[가-하]\.\s*)?(?:적군|아군|우군|배속\s*및\s*(?:파견|지원)|임무|지휘관\s*의도(?:\s*[—-]\s*목적)?|목적|핵심과업|주요과업|최종상태|작전개념|예하부대\s*과업|협조지시|지속지원|지휘\s*및\s*통신|준비명령(?:\s*[—-]\s*예상\s*임무[^:—-]*)?)\s*[:：—-]\s*/;
// 칸 이름만 있는 첫 줄 (「3.나 예하부대 과업」↵1중대: …) 도 뗀다 — 7단계 명령서에 「3.나 예하부대 과업」 이라는 부대가 생겼다
const HEAD_LINE = /^[^\n]{0,12}(?:예하부대\s*과업|작전개념|협조지시|지속지원|지휘\s*및\s*통신|상황|적군|아군)[.:：]?\s*\n/;
const s_ = (x) => (typeof x === 'string' ? x.trim().replace(HEAD_LINE, '').replace(HEAD, '').trim()
  : Array.isArray(x) ? x.map(s_).filter(Boolean).join('\n')
    : x && typeof x === 'object' ? Object.values(x).map(s_).filter(Boolean).join('\n') : x == null ? '' : String(x));
const lines = (x) => (Array.isArray(x) ? x.map(s_).filter(Boolean) : s_(x).split(/\n+/).map((v) => v.replace(/^[-·•]\s*/, '').trim()).filter(Boolean));
const empty = (v) => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.some((x) => (typeof x === 'string' ? x.trim() : x)))
  || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
// 비어 있는 칸만 채운다
const fill = (dst, src) => { const o = { ...(dst || {}) }; for (const [k, v] of Object.entries(src)) if (empty(o[k]) && !empty(v)) o[k] = v; return o; };

function prompt1(ctx) {
  return `${ctx.head}\n\n문제지:\n${ctx.problem}\n\n1단계(계획 · 명령 수령)와 2단계(임무분석) 모범답안을 쓴다.\n`
    + '출력 형식 (JSON만):\n{"guide":"지휘관 최초 계획지침 (3~5줄)","wnoMission":"준비명령 — 예상 임무 · 작전 유형 (한 줄)","wnoOrder":"준비명령 — 예하 부대가 지금 시작할 준비 (3~5줄)",'
    + '"specified":["명시과업 — 상급부대 명령의 우리 부대 과업 문장에서"],"implied":["추정과업"],"essential":["필수과업 — specified · implied 문장 그대로 골라"],'
    + '"must":"준수사항","mustNot":"금지사항","facts":"사실 및 가정 (사실 · 가정 구분)","problem":"문제규정",'
    + '"who":"누가","when":"언제","where":"어디서","what":"무엇을","why":"왜",'
    + '"intent":"최초 지휘관 의도 — 목적 · 핵심과업 · 최종상태","guide2":"수정된 지휘관 계획지침","ccir":"최초 CCIR (PIR · FFIR) · EEFI"}';
}
function prompt2(ctx, a) {
  const fw = COA_FW[ctx.def ? 'def' : 'atk'];
  return `${ctx.head}\n\n문제지:\n${ctx.problem}\n\n임무분석 결과:\n- 임무: ${[a.who, a.when, a.where, a.what, a.why].map(s_).join(' ')}\n- 필수과업: ${lines(a.essential).join(' · ')}\n- 지휘관 의도: ${s_(a.intent)}\n\n`
    + `3단계(방책수립)와 4단계(방책분석)의 모범답안을 방책 하나(승인될 방책)로 쓴다.\n작전의 틀 종류 (fw 번호): ${fw.map((f, i) => `${i} = ${f[0]} (${f[1].join(' · ')})`).join(' / ')}\n`
    + '출력 형식 (JSON만):\n{"cp":[{"fn":"기동","own":"아군 가용 전투력","enemy":"적 예상 전투력","ratio":"1 : 3","eval":"우세 · 대등 · 열세와 시사점"},{"fn":"화력",…},{"fn":"정보",…},{"fn":"방호 · 지속지원",…}],'
    + '"fw":0,"cells":["작전의 틀 첫 칸","둘째 칸","셋째 칸"],"concept":"작전개념 (5~8줄)",'
    + '"rows":[{"time":"시간 · 국면","own":"아군 행동","enemy":"적 대응","counter":"아군 역대응","key":true}],"revised":"워게임 결과로 보완된 방책 (3~5줄)"}\nrows 는 결정적 사건 위주 3~5줄.';
}
function prompt3(ctx, a, b) {
  return `${ctx.head}\n\n문제지:\n${ctx.problem}\n\n임무분석:\n- 임무: ${[a.who, a.when, a.where, a.what, a.why].map(s_).join(' ')}\n- 지휘관 의도: ${s_(a.intent)}\n방책 1 작전개념:\n${s_(b.concept)}\n보완된 방책:\n${s_(b.revised)}\n\n`
    + '5·6단계(방책비교 · 승인)와 7단계(작전명령) 모범답안을 쓴다. 방책은 하나(방책 1)를 승인한다.\n'
    + '출력 형식 (JSON만):\n{"pro":"방책 1 장점","con":"방책 1 단점","crit":[{"name":"평가요소","w":30,"score":4}],"recommend":"건의 방책 · 근거","decision":"지휘관 결심","adjust":"조정 · 보완된 방책 사항",'
    + '"ord":{"sitEnemy":"1. 상황 가. 적군","sitOwn":"나. 아군","sitAttach":"다. 배속 및 파견","mission":"2. 임무 (한 문장)","intent":"3.가 지휘관 의도 — 목적","keytasks":"핵심과업","endstate":"최종상태",'
    + '"concept":"작전개념","subTasks":"3.나 예하부대 과업 (부대: 과업 — 줄마다)","coord":"3.다 협조지시","sustain":"4. 지속지원","c2":"5. 지휘 및 통신"}}\ncrit 는 4~5개, w 합계 100, score 1~5.';
}

async function runFill(taskId) {
  const t = taskOf(taskId);
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  if (!s) {
    run("INSERT INTO submissions (task_id, student_id, code, started_at, updated_at, is_key) VALUES (?, (SELECT id FROM users WHERE role = 'instructor' ORDER BY id LIMIT 1), '답안지', ?, ?, 1)", t.id, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  }
  const problem = problemText(t);
  if (!problem.trim()) throw new Error('문제지가 비어 있습니다 · 먼저 상급부대 계획 · 명령을 넣으세요');
  const def = t.type === 'def';
  const ctx = { def, problem, head: `과제: [${t.code}] ${t.title} (${def ? '방어' : '공격'}) · 작전 부대 ${t.unit || '대대'}` };
  const step = (n) => keyFillJobs.set(t.id, { ...keyFillJobs.get(t.id), step: n });
  step('1 · 2단계');
  const a = parseJSON(await chat(SYSTEM, prompt1(ctx), 3000));
  step('3 · 4단계');
  const b = parseJSON(await chat(SYSTEM, prompt2(ctx, a), 3500));
  step('5 ~ 7단계');
  const c = parseJSON(await chat(SYSTEM, prompt3(ctx, a, b), 3500));

  // 지금 답안지 위에 (그 사이 교관이 쓴 것 · 빈 칸만)
  const cur = P(one('SELECT steps FROM submissions WHERE id = ?', s.id).steps, {});
  const st = { ...cur };
  st.rcv = fill(cur.rcv, { guide: s_(a.guide), wnoMission: s_(a.wnoMission), wnoOrder: s_(a.wnoOrder) });
  if (empty(cur.rcv?.acts)) st.rcv.acts = { 0: true, 1: true, 2: true, 3: true, 4: true };
  const ess = new Set(lines(a.essential));
  const tasks = [...lines(a.specified).map((x) => ({ kind: '명시', text: x, essential: ess.has(x), purpose: '' })),
    ...lines(a.implied).map((x) => ({ kind: '추정', text: x, essential: ess.has(x), purpose: '' }))];
  st.msn = fill(cur.msn, { tasks, must: s_(a.must), mustNot: s_(a.mustNot), facts: s_(a.facts), problem: s_(a.problem), who: s_(a.who), when: s_(a.when),
    where: s_(a.where), what: s_(a.what), why: s_(a.why), intent: s_(a.intent), guide2: s_(a.guide2), ccir: s_(a.ccir) });
  const cp = (Array.isArray(b.cp) ? b.cp : []).slice(0, 4).map((x) => ({ own: s_(x?.own), enemy: s_(x?.enemy), ratio: s_(x?.ratio), eval: s_(x?.eval) }));
  const fwN = Number.isInteger(b.fw) && b.fw >= 0 && b.fw <= 2 ? b.fw : 0;
  const cc = cur.coa || {};
  st.coa = { ...cc, coas: Array.isArray(cc.coas) && cc.coas.length ? cc.coas : ['1'],
    cp: empty((cc.cp || []).flatMap((x) => [x?.own, x?.enemy, x?.ratio, x?.eval])) ? cp : cc.cp,
    fw: { ...(cc.fw || {}), ...(cc.fw?.['1'] == null ? { 1: fwN } : {}) },
    cells: { ...(cc.cells || {}), ...(empty(cc.cells?.['1']) ? { 1: lines(b.cells).slice(0, 3) } : {}) },
    concept: { ...(cc.concept || {}), ...(empty(cc.concept?.['1']) ? { 1: s_(b.concept) } : {}) } };
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 8).map((x) => ({ time: s_(x?.time), own: s_(x?.own), enemy: s_(x?.enemy), counter: s_(x?.counter), key: !!x?.key }));
  const cw = cur.war || {};
  st.war = { ...cw, rows: { ...(cw.rows || {}), ...(empty(cw.rows?.['1']) ? { 1: rows } : {}) }, revised: { ...(cw.revised || {}), ...(empty(cw.revised?.['1']) ? { 1: s_(b.revised) } : {}) } };
  const cd = cur.dec || {};
  const crit = (Array.isArray(c.crit) ? c.crit : []).slice(0, 6).map((x) => ({ name: s_(x?.name), w: Number(x?.w) || 20, vals: { 1: String(Number(x?.score) || 3) } })).filter((x) => x.name);
  st.dec = { ...fill(cd, { recommend: s_(c.recommend), decision: s_(c.decision), adjust: s_(c.adjust) }), approved: cd.approved || '1', method: cd.method || 'score',
    pros: { ...(cd.pros || {}), ...(empty(cd.pros?.['1']?.pro) && empty(cd.pros?.['1']?.con) ? { 1: { pro: s_(c.pro), con: s_(c.con) } } : {}) },
    crit: (cd.crit || []).some((x) => s_(x?.name)) ? cd.crit : crit };
  const o = c.ord || {};
  // 7단계: 명령서 문서 (doc) 를 이미 쓴 답안지는 그대로 — 문서가 없을 때만 항목 글
  if (!cur.ord?.doc) st.ord = fill(cur.ord, { sitEnemy: s_(o.sitEnemy), sitOwn: s_(o.sitOwn), sitAttach: s_(o.sitAttach), mission: s_(o.mission), intent: s_(o.intent),
    keytasks: s_(o.keytasks), endstate: s_(o.endstate), concept: [s_(o.concept), '', ''], subTasks: s_(o.subTasks), coord: s_(o.coord), sustain: s_(o.sustain), c2: s_(o.c2) });
  run('UPDATE submissions SET steps = ?, updated_at = ? WHERE id = ?', J(st), now(), s.id);
  // 방책도 (적 방책 · 아군 기동 방책 1) — 실패해도 글 칸은 남는다
  step('방책도');
  try {
    const r = await drawKey(t, s.id, { concept: s_(st.coa?.concept?.['1']), cells: lines(st.coa?.cells?.['1']), intent: s_(st.msn?.intent) }, ctx);
    keyFillJobs.set(t.id, { ...keyFillJobs.get(t.id), drew: r });
  } catch (e) { console.error('keyDraw', t.id, e.message); }
}

export function startKeyFill(taskId) {
  if (!compareEnabled) throw new HttpError(503, '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  const id = taskOf(taskId).id;
  if (keyFillJobs.get(id)?.state === 'running') return keyFillJobs.get(id);
  keyFillJobs.set(id, { state: 'running', at: now(), step: '시작' });
  runFill(id).then(() => keyFillJobs.set(id, { state: 'done', at: now(), drew: keyFillJobs.get(id)?.drew }))
    .catch((e) => { console.error('keyFill', id, e); keyFillJobs.set(id, { state: 'failed', at: now(), error: String(e.message || e).slice(0, 200) }); });
  return keyFillJobs.get(id);
}
