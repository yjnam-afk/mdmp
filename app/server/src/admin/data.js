// ADM-06 데이터 관리 — 무엇을 · 왜 내보내는지 기준을 화면에 그대로 보인다 (사용자 2026-11-11 「기준이 필요한거 아니야?」)
//   채점 학습 데이터 (LEARN_RULES) 와 도식 레이어 (LAYER_RULES) 는 같은 대상: 채점이 확정된 학생 답안 (finalGrade)
import express from 'express';
import { one, all, now, P } from '../db.js';
import { needAdmin } from './guard.js';
import { backupInfo, dayOf } from './backup.js';
import { secondBlocks } from '../grading/model.js';
import { mainCoaOf, answerItems, COMMON, computeGrade, pubOpt, STEPS } from '../../../shared/mdmp.js';
import { drawingItems, toMgrs } from '../grading/drawText.js';
import { problemText, coasOf, rubricHash } from '../grading/ai.js';
import { isSample as isSampleTask } from '../seed/sampleSync.js';
import { overlaysOf, orgsOf } from '../answers/model.js';
import { orderText } from '../hq/bundle.js';

export const adminData = express.Router();
// 채점 교관 익명 번호 (학습용 검수 2026-11-20 「교관마다 다른 채점 경향」 · 재검수 「이견 파일만 계정 번호 그대로」): 채점한 교관 id 순으로 교관1 · 교관2 …
//   학습 데이터와 AI 판정 이견 내보내기가 같은 번호를 쓴다 — 두 파일을 이어 볼 수 있게. 이름 · 아이디 · 계정 번호는 넣지 않는다
function graderAnon() {
  const ids = [...new Set([...all('SELECT grader_id AS id FROM grades WHERE grader_id IS NOT NULL ORDER BY grader_id'), ...all('SELECT grader_id AS id FROM ai_feedback WHERE grader_id IS NOT NULL ORDER BY grader_id')].map((x) => x.id))].sort((a, b) => a - b);
  // 질문에 답만 한 교관 (D5 2026-11-25) 은 채점 교관 뒤에 — 채점 교관의 번호가 바뀌지 않게
  for (const x of all('SELECT DISTINCT answered_by AS id FROM questions WHERE answered_by IS NOT NULL ORDER BY answered_by')) if (!ids.includes(x.id)) ids.push(x.id);
  return (id) => (id == null || !ids.includes(id) ? null : `교관${ids.indexOf(id) + 1}`);
}
//   채점 학습 데이터 기준 (LEARN_RULES): 제출한 학생 답안 (모범답안 · 미제출 제외) 중 채점이 확정된 것 (교관이 2차를 요청했으면 2차 확정까지 · 표본 2차는 기다리지 않음),
//   최종 등급 = 1차 (학생 결과 · 통계와 같다 — 2026-11-15, 예전에는 2차가 있으면 2차) · 2차 등급은 비교용으로 따로 (second), AI 판정이 있는 답안만 학습 대상, 비교는 AI · 교관 등급이 둘 다 있는 평가 영역만,
//   학생 · 교관 아이디 · 이름은 넣지 않는다 (답안 번호만)
export const LEARN_RULES = [
  '제출한 학생 답안만 포함합니다. 모범답안과 미제출 답안은 제외합니다.',
  '채점이 확정된 답안만 포함합니다. 교관이 2차 채점을 요청한 답안은 2차 채점까지 확정되어야 합니다. 자동 표본의 2차 채점은 기다리지 않습니다.',
  '최종 등급은 1차 채점 등급입니다. 학생 결과와 같습니다. 2차 채점 등급은 비교용으로 따로 기록합니다.',
  '답안마다 입력(학생 답안 글, 도/서식을 글로 옮긴 것)과 교관 평가 전부(영역 등급, 단계 코멘트, 치명적 오류, 공통 지표, 종합 코멘트, 학습자료 후보와 학습 포인트, 교관 주석)를 함께 기록합니다.',
  '과제마다 문제지, 채점 기준(루브릭), 모범답안을 한 번 기록합니다. 입력 글은 AI 채점이 읽는 글과 같습니다.',
  'AI 판정이 없는 답안도 포함합니다(교관 평가만). AI 판정이 있으면 영역 등급과 근거, 항목 판정, 교관 이견을 함께 기록합니다.',
  '평가 영역별로 AI 등급과 교관 등급이 모두 있는 경우만 비교합니다. 일치 여부와 함께 등급 차이(diff = AI 등급 순번 − 교관 등급 순번, 양수면 AI가 낮게 줌)를 기록합니다.',
  '1차·2차 채점마다 총점, 최종 등급, 치명적 오류 상한 적용 여부를 기록합니다. 학생이 받은 점수는 1차의 총점·등급입니다.',
  'AI 판정에는 모델, 프롬프트 판, 루브릭 지문, 설정값(run)을 함께 기록합니다. 이 기록이 생기기 전의 판정은 run 이 비어 있습니다.',
  '시연용 데이터에는 표시(synthetic)를 붙입니다. 샘플 과제의 답안(task)과 시연용으로 만든 AI 판정(ai, 모델 「seed」)을 따로 표시하며, 「실제 데이터만」 조건으로 빼고 내보낼 수 있습니다. 시연 과제의 교관 코멘트·학습 포인트·AI 판정 이견은 AI 항목 판정에서 만든 것이라 학습에 쓰지 않습니다.',
  '공통 지표에서 평가하지 않은 항목은 빈 값(null)입니다. 「양호」·「보완」만 값으로 기록합니다.',
  '학생과 교관의 아이디, 성명은 포함하지 않습니다. 과제 번호와 답안 번호만 기록하고, 채점 교관은 파일 안에서만 쓰는 익명 번호(교관1, 교관2 …)로 구분합니다.',
  'AI 항목 판정마다 교관 확인을 기록합니다. 이견을 낸 항목은 교관 판정, 평가 저장 때 교관이 연 단계의 항목은 「동의」, 열지 않은 단계는 빈 값(null, 미확인)입니다.',
  '답안마다 학습자료 선정 내용(선정 · 이유 · 학습 포인트 · 변형 조건 · 메모), 작성 과정(시작 · 제출 시각, 걸린 시간, 단계별 시간, 수정 기록), 2차 채점 요청 여부(교관 요청 · 자동 표본)를 함께 기록합니다. 학습자료 선정의 출처는 「학습자료 화면」(교관이 고친 것)과 「채점 후보」(채점 때 후보 표시만)로 나누며, 채점 후보만인 답안은 이유 · 학습 포인트 · 변형 조건 · 메모가 빈 값입니다. 작성 과정 기록을 끈 과제는 작성 과정이 빈 값입니다.'
];
const GRADE_N = ['A+', 'A', 'B+', 'B', 'B-', 'C', 'D', 'F'];
// 내보내기 조건 (사용자 2026-11-11 「필터 없이 그냥 쭈욱?」): 유형 · 결과 공개된 과제만 · AI · 교관 일치 여부 · 채점일 기간 · 과제 선택
//   표의 건수와 내보내는 파일이 같은 조건 — 파일에 조건 (filter) 을 같이 적는다
const learnFilter = (q = {}) => ({
  op: ['atk', 'def'].includes(q.op) ? q.op : '', released: q.released === '1' ? '1' : '', real: q.real === '1' ? '1' : '', agree: ['diff', 'same'].includes(q.agree) ? q.agree : '',
  from: /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : '', to: /^\d{4}-\d{2}-\d{2}$/.test(q.to || '') ? q.to : '',
  tasks: String(q.tasks || '').split(',').map((x) => x.trim()).filter(Boolean)
});
const localDay = (iso) => dayOf(new Date(iso));
// 제출한 학생 답안 (모범답안 제외) — 최신 과제 먼저 (시작일 — id 순은 옛 과제를 나중에 넣으면 위로 왔다)
const submittedAnswers = () => all(`SELECT s.id, s.code, s.steps, s.task_id, s.started_at, s.submitted_at, s.step_times, s.history, t.code AS task_code, t.title, t.type, t.status AS task_status, t.rubric, t.config
    FROM submissions s JOIN tasks t ON t.id = s.task_id WHERE s.is_key = 0 AND s.status = 'submitted' ORDER BY t.open_at DESC, t.id DESC, s.code`);
// 답안별 1차 · 2차 채점
const gradeMaps = () => [new Map(all("SELECT * FROM grades WHERE kind = 'first'").map((g) => [g.submission_id, g])), new Map(all("SELECT * FROM grades WHERE kind = 'second'").map((g) => [g.submission_id, g]))];
// 확정된 채점: 1차 완료 (교관이 2차를 요청했으면 2차도 완료 — 표본 2차는 기다리지 않는다) — 최종 = 1차 (grading/model.js 규칙). 확정 전이면 null
const isSample = (s) => (P(s.config, {}).sampled || []).includes(s.id);
const finalGrade = (a, b, sample = false) => (!a || !a.done || secondBlocks(a, b, sample) ? null : a);
// 2차 채점 등급 (마쳤을 때만) — 비교용
const secondGrades = (b, areas) => (b && b.done ? areas.map((ar, i) => { const v = P(b.scores, {})[i]; return { area: ar.name, grade: Number.isInteger(v) ? GRADE_N[v] : null }; }) : null);
function learnSet(F = learnFilter()) {
  const subs = submittedAnswers();
  const [g1, g2] = gradeMaps();
  const tasks = new Map(), rows = [];
  const anon = graderAnon(); // 채점 교관 익명 번호 (위 graderAnon)
  const learnOf = new Map(); // 과제의 학습자료 선정 (learn.data.items — 답안 id 마다)
  for (const s of subs) {
    if ((F.op && s.type !== F.op) || (F.released && s.task_status !== 'released')) continue;
    const T = tasks.get(s.task_id) || { task: s.task_code, title: s.title, op: s.type, status: s.task_status, submitted: 0, final: 0, rows: 0, withAi: 0, compared: 0, agree: 0 };
    tasks.set(s.task_id, T); T.submitted++;
    const a = g1.get(s.id), fin = finalGrade(a, g2.get(s.id), isSample(s));
    if (!fin) continue; // 확정 전
    const day = localDay(fin.updated_at);
    if ((F.from && day < F.from) || (F.to && day > F.to)) continue; // 채점일 기간 밖
    T.final++;
    const ai0 = P(a.ai, null), ai = ai0 && ai0.areas ? ai0 : null; // AI 판정 없음 — 교관 평가만으로 (사용자 2026-11-19 「교관의 평가도 다 데이터로」)
    // 시연용 표시 (학습용 검수 2026-11-20 「776건 중 720건이 seed」): 샘플 과제의 답안 · 시연용으로 만든 AI 판정 (모델 seed)
    const synthetic = { task: isSampleTask(s.task_id), ai: !!ai && ai.model === 'seed' };
    if (F.real && (synthetic.task || synthetic.ai)) continue; // 실제 데이터만
    const scores = P(fin.scores, {}), areas = P(s.rubric, {}).areas || [];
    // 교관 단계 코멘트 · AI 항목 판정 이견 (2026-11-19 — 이견은 학생에게 보이지 않는 데이터 수집용)
    const areaNotes = P(fin.area_notes, {}), itemNotes = P(fin.item_notes, {});
    // 교관 확인 (D1 2026-11-25): 이견 = 교관 판정 · 평가 저장 때 연 단계 = 「동의」 · 안 연 단계 = null (미확인)
    const checked = new Set(P(fin.checked_tabs, []));
    const out = areas.map((ar, i) => {
      const ag = ai?.areas?.[i], inst = scores[i];
      const aiIdx = ag && Number.isInteger(ag.gradeIndex) && ag.gradeIndex >= 0 ? ag.gradeIndex : null;
      const instIdx = Number.isInteger(inst) ? inst : null;
      const both = aiIdx !== null && instIdx !== null;
      return { area: i, name: ar.name, weight: ar.w, comment: areaNotes[i] || null, ai: aiIdx === null ? null : GRADE_N[aiIdx], aiReason: ag?.reason ?? null, instructor: instIdx === null ? null : GRADE_N[instIdx], compared: both, agree: both ? aiIdx === instIdx : null, diff: both ? aiIdx - instIdx : null };
    });
    const cmp = out.filter((x) => x.compared), diff = cmp.some((x) => !x.agree);
    if ((F.agree === 'diff' && !diff) || (F.agree === 'same' && (!cmp.length || diff))) continue; // 일치 조건
    T.rows++; // 학습 대상 (AI 판정이 없어도 — 교관 평가만으로)
    if (ai) { T.withAi++; T.compared += cmp.length; T.agree += cmp.filter((x) => x.agree).length; }
    if (F.tasks.length && !F.tasks.includes(s.task_code)) continue; // 내보낼 과제만 (표의 건수는 그대로)
    rows.push({ task: s.task_code, taskId: s.task_id, op: s.type, answer: s.code, synthetic,
      // 입력 = AI 채점이 읽는 글 (shared answerItems + 도/서식 drawingItems) · 승인 방책
      input: inputOf(s),
      // 정답 = 교관 평가 전부 (1차 = 학생 결과 · 2차 = 비교용)
      first: evalOf(fin, areas, anon), second: evalOf(g2.get(s.id), areas, anon),
      ai: ai ? { model: ai.model || null, at: ai.at || null, run: ai.run || null, areas: out.map((x) => ({ area: x.area, grade: x.ai, reason: x.aiReason })), fatal: ai.fatal || [],
        items: (ai.items || []).map((it) => { const x = itemNotes[`${it.tab}|${it.item}`], seen = checked.has(it.tab); return { tab: it.tab, item: it.item, verdict: it.verdict, note: it.note, instructor: x ? { verdict: x.v || (seen ? '동의' : null), note: x.note || null } : { verdict: seen ? '동의' : null, note: null } }; }) } : null,
      agreement: ai ? out.map((x) => ({ area: x.area, compared: x.compared, agree: x.agree, diff: x.diff })) : null,
      // D6: 2차 채점 요청 — 교관이 켠 것 · 마감 때 자동 표본
      secondRequested: !!a.second_req, secondRequestBy: a.second_req ? (isSample(s) ? '표본' : '교관') : null,
      // D3: 학습자료 선정 (학습자료 화면에서 교관이 정한 것 — 없으면 null)
      learn: learnRow(s, fin, learnOf),
      // D4: 작성 과정 (과제 설정 「작성 과정 기록」 을 끈 과제는 null)
      process: processOf(s) });
  }
  return { tasks: [...tasks.values()], rows };
}
// D3 학습자료 선정: 학습자료 화면의 답안 칸 (learn.data.items[답안 id]) — 선정 (on · 고르지 않았으면 채점 때 학습자료 후보) · 이유 · 학습 포인트 (tmt) · 변형 조건 · 메모.
//   칸이 없고 채점 때 「학습자료 후보」 면 학습자료 화면이 그대로 선정으로 쓴다 → source 「채점 후보」 · 교관이 쓰지 않은 이유 · 학습 포인트 등은 빈 값 (검수 2026-11-25)
function learnRow(s, fin, cache) {
  if (!cache.has(s.task_id)) cache.set(s.task_id, P(one('SELECT data FROM learn WHERE task_id = ?', s.task_id)?.data, {}));
  const d = cache.get(s.task_id), it = (d.items || {})[s.id];
  // 학생에게 보낸 학습자료에 들었는가 — 보낼 때의 칸 (sent.items) 의 선정, 칸이 없으면 후보 표시 (학습자료 화면 liveBook 과 같은 규칙)
  const sent = !!d.sent && !d.sent.none && ((d.sent.items || {})[s.id]?.on ?? !!fin.candidate);
  if (!it) return fin.candidate ? { source: '채점 후보', on: true, reason: null, tmt: null, vars: null, note: null, sent } : null;
  return { source: '학습자료 화면', on: it.on ?? !!fin.candidate, reason: String(it.reason || '').trim() || null, tmt: Array.isArray(it.tmt) && it.tmt.length ? it.tmt : null, vars: String(it.vars || '').trim() || null, note: String(it.note || '').trim() || null, sent };
}
// D4 작성 과정: 시작 · 제출 시각 · 걸린 분 (제출 − 시작) · 단계별 분 (step_times) · 수정 기록 (시각 · 단계 · 수정 항목 이름)
const STEP_OF = Object.fromEntries(STEPS.map((x) => [x.key, x.key === 'dec' ? '방책비교·승인' : x.name]));
function processOf(s) {
  if (!pubOpt(P(s.config, {}), 3)) return null;
  const st = s.started_at ? Date.parse(s.started_at) : NaN, sub = s.submitted_at ? Date.parse(s.submitted_at) : NaN;
  return { startedAt: s.started_at || null, submittedAt: s.submitted_at || null, minutes: Number.isFinite(st) && Number.isFinite(sub) ? Math.round((sub - st) / 60000) : null,
    stepMinutes: P(s.step_times, {}), edits: P(s.history, []).map((h) => ({ at: h.at || null, step: h.key || null, stepName: STEP_OF[h.key] || null, fields: Array.isArray(h.fields) ? h.fields : [] })) };
}
// 입력: 학생 답안을 AI 채점과 같은 글로 (항목마다 단계 · 이름 · 글) — 빈 항목은 뺀다
const itemsOf = (steps, ov, og, def) => [...answerItems(steps, coasOf(steps, ov), def), ...drawingItems(steps, ov, og)].filter((x) => String(x.text || '').trim()).map((x) => ({ tab: x.tab, label: x.label, key: x.key, text: x.text }));
function inputOf(s) { const steps = P(s.steps, {}); return { approvedCoa: String(mainCoaOf(steps) || '1'), items: itemsOf(steps, overlaysOf(s.id), orgsOf(s.id), s.type === 'def') }; }
// 교관 평가 한 벌 (마친 것만): 영역 등급 · 단계 코멘트 · 치명적 오류 · 공통 지표 · 종합 코멘트 · 학습자료 후보 · 학습 포인트 · 주석 (지도 · 글)
const COMMON_V = ['미평가', '양호', '보완'];
function evalOf(g, areas, anon = () => null) {
  if (!g || !g.done) return null;
  const sc = P(g.scores, {}), notes = P(g.area_notes, {}), cm = P(g.common, {});
  // 총점 · 최종 등급 (학생 결과와 같은 계산 — 치명적 오류면 상한) · 채점 교관 익명 번호 · 공통 지표의 미평가는 null (값으로 배우지 않게)
  const r = computeGrade(sc, P(g.tags, []), areas);
  return { grader: anon(g.grader_id), gradedAt: g.updated_at, total: r.done ? r.total : null, grade: r.grade, capped: r.capped, pass: r.pass, areas: areas.map((ar, i) => ({ area: i, name: ar.name, grade: Number.isInteger(sc[i]) ? GRADE_N[sc[i]] : null, comment: notes[i] || null })),
    fatal: P(g.tags, []), common: Object.fromEntries(COMMON.map((n, i) => [n, Number(cm[i]) ? COMMON_V[Number(cm[i])] || null : null])), comment: String(g.comment || '').trim() || null,
    learnCandidate: !!g.candidate, learnPoints: P(g.learn_points, null), annotations: P(g.annotations, {}) };
}
// 과제마다 한 번: 문제지 · 채점 기준 · 모범답안 (답안지 글 + 문서)
function taskCtx(id) {
  const t = one('SELECT * FROM tasks WHERE id = ?', id); if (!t) return null;
  const rb = P(t.rubric, {}), key = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', id), kb = P(t.key_bundle, null);
  return { title: t.title, op: t.type, unit: t.unit, problem: problemText(t),
    rubric: { hash: rubricHash(rb), areas: (rb.areas || []).map((a) => ({ name: a.name, weight: a.w, desc: a.desc || '', levels: a.levels || null })), fatal: rb.fatal || [] }, // hash = AI 판정 run.rubric 과 견준다
    key: key ? { approvedCoa: String(mainCoaOf(P(key.steps, {})) || '1'), items: itemsOf(P(key.steps, {}), overlaysOf(key.id), orgsOf(key.id), t.type === 'def') } : null,
    keyOrder: kb?.manual_opord?.nodes?.length ? orderText(kb) : null };
}
adminData.get('/data', needAdmin(), (req, res) => {
  const { tasks } = learnSet(learnFilter(req.query));
  res.json({ rules: LEARN_RULES, tasks, answers: one("SELECT COUNT(*) n FROM submissions WHERE is_key = 0 AND status = 'submitted'").n, feedback: one('SELECT COUNT(*) n FROM ai_feedback').n, questions: one('SELECT COUNT(*) n FROM questions').n, backup: backupInfo() });
});
// AI 판정 이견 누적 (ai_feedback — 답안 평가에서 교관이 AI 항목 판정에 동의하지 않은 것 · 사용자 2026-11-19 「어드민에서도 누적으로 쌓여야」):
//   과제 · 답안이 지워져도 남는다. 필터 없이 전부 (쌓인 순). 교관은 번호만 (성명 없음)
adminData.get('/data/ai-feedback', needAdmin(), (req, res) => {
  const anon = graderAnon();
  const rows = all('SELECT * FROM ai_feedback ORDER BY at, id').map((r) => ({ task: r.task_code, synthetic: isSampleTask(r.task_id), op: r.task_type, answer: r.sub_code, kind: r.kind === 'second' ? '2차' : '1차',
    area: r.area, areaName: r.area_name, item: r.item, ai: { verdict: r.ai_verdict || null, note: r.ai_note || null, model: r.ai_model || null },
    instructor: { verdict: r.verdict || null, note: r.note || null, grader: anon(r.grader_id) }, studentText: r.student_text || null, keyText: r.key_text || null, at: r.at }));
  res.json({ schema: 'mdmp-ai-feedback/2', exportedAt: now(), note: '교관이 AI 항목 판정에 이견을 낸 기록 (학생 비공개 · 데이터 수집용). 교관은 학습 데이터와 같은 익명 번호(교관1 …), 시연 과제는 synthetic', count: rows.length, rows });
});
// D5 질문 · 답변 (검수 2026-11-25): 과제 · 단계 · 질문 · 답변 · 시각 — 학생은 그 과제의 답안 번호로만 (아이디 · 성명 없음), 답한 교관은 익명 번호 (학습 데이터와 같은 번호)
adminData.get('/data/questions', needAdmin(), (req, res) => {
  const anon = graderAnon();
  const rows = all(`SELECT q.*, t.code AS task_code, t.type, (SELECT s.code FROM submissions s WHERE s.task_id = q.task_id AND s.student_id = q.student_id AND s.is_key = 0) AS sub_code
    FROM questions q JOIN tasks t ON t.id = q.task_id ORDER BY q.created_at, q.id`).map((q) => ({ task: q.task_code, synthetic: isSampleTask(q.task_id), op: q.type, stage: q.stage, stageName: STEPS[q.stage - 1]?.name || null,
    answer: q.sub_code || null, question: q.text, reply: q.answer ?? null, askedAt: q.created_at, repliedAt: q.answered_at || null, repliedBy: anon(q.answered_by) }));
  res.json({ schema: 'mdmp-questions/1', exportedAt: now(), note: '학생이 교관에게 한 질문과 답변. 학생은 답안 번호(answer)로만, 답한 교관은 학습 데이터와 같은 익명 번호(교관1 …), 시연 과제는 synthetic', count: rows.length, rows });
});
// AI 학습 데이터 (사용자 2026-11-19 「교관의 평가도 다 데이터로 · 왜 지금은 점수만 내보내냐」 · 「ai학습을 위한 데이터가 학습데이터」):
//   tasks = 과제마다 문제지 · 채점 기준 · 모범답안 (한 번) · rows = 답안마다 입력 · 교관 평가 (1차 · 2차) · AI 판정 · 일치
adminData.get('/data/learn', needAdmin(), (req, res) => {
  const F = learnFilter(req.query), { rows } = learnSet(F);
  const ctx = {}; for (const r of rows) if (!ctx[r.task]) ctx[r.task] = taskCtx(r.taskId);
  res.json({ schema: 'mdmp-grading-train/5', exportedAt: now(), rules: LEARN_RULES, filter: F, grades: GRADE_N, common: COMMON, count: rows.length, tasks: ctx, rows: rows.map(({ taskId, ...r }) => r) });
});


// 도식 레이어 내보내기 (사용자 2026-11-11 「도식은 어떻게 해결할래」) — 기준 (LAYER_RULES) 을 화면에 그대로:
//   대상 = 채점이 확정된 학생 답안 (학습 데이터와 같은 기준) · 범위 = 승인 방책의 도/서식 + 공통 레이어, 레이어마다 마지막 버전 ·
//   형식 = GeoJSON (저장된 도형이 이미 경위도 [lng, lat] — 변환 손실 없음) · 묶음 = 답안 하나에 레이어 · 교관 확정 등급 · AI 등급 ·
//   개인정보 = 답안 번호만. PNG 그림은 지도 배경이 있어야 해 이번에는 없음
export const LAYER_RULES = [
  '채점이 확정된 학생 답안만 포함합니다. 기준은 채점 학습 데이터와 같습니다.',
  '답안별로 승인 방책의 도/서식과 공통 레이어(정보, 지휘통제)를 포함하며, 레이어는 마지막 저장본을 사용합니다.',
  '도형 좌표는 GeoJSON 표준(경위도 WGS84)으로 변환 없이 그대로 내보내고, 도형마다 MGRS(1m, 예: 52S DG 44460 61454)를 함께 기록합니다.',
  '답안별로 레이어, 교관 확정 등급, AI 등급, 단계 코멘트, 교관 주석(지도 위에 그린 것), AI의 도/서식 항목 판정을 함께 기록합니다.',
  '과제마다 모범답안의 같은 레이어(승인 방책)를 한 번 기록합니다. 학생 도식과 견줄 기준입니다.',
  '시연용 데이터(샘플 과제의 답안)에는 표시(synthetic)를 붙이며, 「실제 데이터만」 조건으로 빼고 내보낼 수 있습니다.',
  '학생과 교관의 아이디, 성명은 포함하지 않습니다. 과제 번호와 답안 번호만 기록합니다.',
  'PNG 이미지는 지도 배경이 필요하여 포함하지 않습니다.'
];
const LAYER_NAMES = { friendly: '기동 (방책도)', intel: '정보', fire: '화력', obstacle: '방호', sustain: '지속지원', c2: '지휘통제', enemy: '적 방책', enemyW: '적 방책 (최위험)' }; // 이름은 web/src/map/layers.js TAB_NAME 과 같게
const toRad = (d) => (d * Math.PI) / 180;
const meters = ([a, b], [c, d]) => { const R = 6371000, x = toRad(c - a) * Math.cos(toRad((b + d) / 2)), y = toRad(d - b); return Math.round(Math.sqrt(x * x + y * y) * R); };
// 편집기 도형 → GeoJSON Feature (선 · 화살표 = LineString · 다각형 = Polygon · 원 = Point + 반지름 · 그 밖 (부호 · 글자 · 표적) = Point, 점이 여럿이면 LineString)
function feature(sh) {
  const pts = (Array.isArray(sh.points) ? sh.points : []).filter((p) => Array.isArray(p) && p.length >= 2);
  if (!pts.length) return null;
  let geometry;
  if (sh.type === 'polygon' && pts.length >= 3) geometry = { type: 'Polygon', coordinates: [[...pts, pts[0]]] };
  else if (sh.type === 'circle') geometry = { type: 'Point', coordinates: pts[0] };
  else if (pts.length >= 2 && sh.type !== 'label') geometry = { type: 'LineString', coordinates: pts };
  else geometry = { type: 'Point', coordinates: pts[0] };
  return { type: 'Feature', geometry, properties: { id: sh.id, shape: sh.type, mgrs: pts.map(([lng, lat]) => toMgrs(Number(lng), Number(lat), 5, true)), label: sh.label?.text || null, preset: sh.preset_id || null, sidc: sh.sidc || null, ...(sh.type === 'circle' && pts[1] ? { radius_m: meters(pts[0], pts[1]) } : {}), style: sh.style || null } };
}
function layerSet(F = learnFilter()) {
  const subs = submittedAnswers();
  const [g1, g2] = gradeMaps();
  const tasks = new Map(), rows = [];
  for (const s of subs) {
    if ((F.op && s.type !== F.op) || (F.released && s.task_status !== 'released')) continue;
    const T = tasks.get(s.task_id) || { task: s.task_code, title: s.title, op: s.type, status: s.task_status, submitted: 0, final: 0, drawn: 0, features: 0 };
    tasks.set(s.task_id, T); T.submitted++;
    const a = g1.get(s.id), fin = finalGrade(a, g2.get(s.id), isSample(s));
    if (!fin) continue; // 확정 전
    const day = localDay(fin.updated_at); // 학습 데이터와 같은 날짜 기준 (서버 시각) — 예전에는 UTC 날짜라 아침 9시 전 채점이 전날로 들어갔다
    if ((F.from && day < F.from) || (F.to && day > F.to)) continue;
    T.final++;
    const synthetic = { task: isSampleTask(s.task_id), ai: false }; // 시연용 표시 · 실제 데이터만 (학습 데이터와 같은 기준)
    if (F.real && synthetic.task) continue;
    const steps = P(s.steps, {}), coa = String(mainCoaOf(steps) || '1'); // 결심 글 · 건의까지 보는 같은 규칙 (QA 2026-11-18 — dec.approved 만 보았다)
    // 레이어마다 마지막 버전 (승인 방책 · 공통)
    const last = {};
    for (const o of all("SELECT layer, coa, version, shapes FROM overlays WHERE submission_id = ? AND format = 'geo' AND (coa = ? OR coa = 'common') ORDER BY version", s.id, coa)) last[o.layer] = o;
    const layers = layersOf(last);
    if (!layers.length) continue;
    T.drawn++; T.features += layers.reduce((n, l) => n + l.geojson.features.length, 0);
    if (F.tasks.length && !F.tasks.includes(s.task_code)) continue;
    const areas = P(s.rubric, {}).areas || [], sc = P(fin.scores, {}), ai = P(a.ai, null);
    const notes = P(fin.area_notes, {}), ann = P(fin.annotations, {});
    rows.push({ task: s.task_code, taskId: s.task_id, op: s.type, answer: s.code, synthetic, coa, finalBy: '1차', second: secondGrades(g2.get(s.id), areas),
      grades: areas.map((ar, i) => ({ area: ar.name, instructor: Number.isInteger(sc[i]) ? GRADE_N[sc[i]] : null, ai: ai?.areas?.[i]?.grade ?? null, comment: notes[i] || null })), layers,
      // 교관 주석 (지도 위 표시 — 편집기 도형과 같은 모양) · AI 의 도/서식 항목 판정 (그림 → 글 비교)
      annotation: { type: 'FeatureCollection', features: (Array.isArray(ann.geo?.shapes) ? ann.geo.shapes : []).map(feature).filter(Boolean) },
      aiDrawing: (ai?.items || []).filter((it) => /도\/서식|전투편성/.test(String(it.item))).map((it) => ({ item: it.item, verdict: it.verdict, note: it.note })) });
  }
  return { tasks: [...tasks.values()], rows };
}
// 레이어마다 마지막 버전 → GeoJSON (빈 레이어 뺌)
function layersOf(last) { return Object.entries(last).map(([k, o]) => ({ layer: k, name: LAYER_NAMES[k] || k, version: o.version, geojson: { type: 'FeatureCollection', features: P(o.shapes, []).map(feature).filter(Boolean) } })).filter((l) => l.geojson.features.length); }
// 과제의 모범답안 도식 (승인 방책 · 공통) — 학생 도식과 견줄 기준
function keyLayers(taskId) {
  const k = one('SELECT id, steps FROM submissions WHERE task_id = ? AND is_key = 1', taskId); if (!k) return null;
  const coa = String(mainCoaOf(P(k.steps, {})) || '1'), last = {};
  for (const o of all("SELECT layer, coa, version, shapes FROM overlays WHERE submission_id = ? AND format = 'geo' AND (coa = ? OR coa = 'common') ORDER BY version", k.id, coa)) last[o.layer] = o;
  return { coa, layers: layersOf(last) };
}
adminData.get('/data/layers', needAdmin(), (req, res) => { const { tasks } = layerSet(learnFilter(req.query)); res.json({ rules: LAYER_RULES, tasks }); });
adminData.get('/data/layers/export', needAdmin(), (req, res) => {
  const F = learnFilter(req.query), { rows } = layerSet(F);
  const keys = {}; for (const r of rows) if (!(r.task in keys)) keys[r.task] = keyLayers(r.taskId);
  res.json({ schema: 'mdmp-layers/geojson-3', exportedAt: now(), rules: LAYER_RULES, filter: F, crs: 'EPSG:4326 (경위도)', count: rows.length, keys, rows: rows.map(({ taskId, ...r }) => r) });
});
