// ── AI 비교 (답안 평가): this student's answer judged item by item against the task's 채점 기준 (루브릭 — 배포 시점에 굳힌 것) · 문제지, by the company LLM (compare.js).
// The 답안지 (is_key submission in the student form · else the 답안지 문서 key_bundle for 7단계) goes along as 「참고 답안」 only — 없어도 돈다 (사용자 2026-12-03 「모범답안은 참고사항이고」). Stored on the 1차 grade row (grades.ai) — a suggestion the
// instructor confirms on the screen; the instructor's own 등급 · 태그 are never written here. 교관 전용: the student result
// (GET /tasks/:id/result) picks its fields and never includes it.
import express from 'express';
import { one, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { itemWeight, ITEM_KIND } from '../../../shared/mdmp.js';
import { echelonOf, isBattalion } from '../../../shared/echelon.js';
import { need } from '../accounts/session.js';
import { ownsTask } from '../accounts/scope.js';
import { taskOf } from '../tasks/model.js';
import { overlaysOf, orgsOf } from '../answers/model.js';
import { orderText } from '../hq/bundle.js';
import crypto from 'node:crypto';
import { compareAnswer, compareEnabled, llmUp, LLM_DOWN, aiMsg, PROMPT_VERSION, RUN_SETTINGS } from './compare.js';
// 루브릭 지문 (영역 · 가중치 · 등급 기준 · 치명적 오류 · 항목 가중치) — 같은 루브릭이면 같은 값 (admin/data.js 도 같은 함수).
//   항목 가중치 (w — 등급 계산에 쓰이는 값 그대로: 굳힌 것 · 교관이 바꾼 것 · 기본값) 도 넣는다 (2026-12-03 — 전에는 빠져 있어 가중치만 바꾼 루브릭이 같은 지문이었다. 그래서 그 전 결과의 지문과는 값이 다르다)
export const rubricHash = (rb) => crypto.createHash('sha1').update(JSON.stringify({ a: (rb?.areas || []).map((x) => [x.name, x.w, x.desc || '', x.levels || null]), f: rb?.fatal || [], w: Object.keys(ITEM_KIND).sort().map((k) => itemWeight(rb, k)) })).digest('hex').slice(0, 12);
import { gradeOf, gradeRow, KEY_MIN, keyHave, shownToStudent, RELEASED_LOCK, rubricOf } from './model.js';
import { drawingItems } from './drawText.js';

export const ai = express.Router();
export const coasOf = (steps, overlays) => { const c = steps?.coa?.coas; const set = new Set(Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']); for (const o of overlays) if (o.coa !== 'common') set.add(String(o.coa)); return [...set].sort(); };
// 문제지 글 (AI 비교 · 치명적 오류 확인이 함께 본다): 상황 · 상급부대 명령 · 적 상황 · 우리 부대 과업
export const problemText = (t) => {
  const br = P(t.brief, {});
  const ours = (br.units || []).find((u) => u.unit && u.unit === br.oursUnit);
  const body = [
    t.scenario && `상황: ${t.scenario}`,
    t.area && `작전 지역: ${t.area}`,
    (t.hq_order || br.mission) && `상급부대 계획 · 명령 (${t.hq_order_no || ''}):\n${String(t.hq_order || br.mission).slice(0, 3500)}`,
    (t.enemy_info || br.enemy) && `적 상황:\n${String(t.enemy_info || br.enemy).slice(0, 1500)}`,
    ours && `우리 부대 (${ours.unit}) 과업:\n${String(ours.text || '').slice(0, 800)}`
  ].filter(Boolean).join('\n\n');
  // 작전 부대 한 줄을 맨 앞에 — 중대 · 연대 과제에만 (대대 과제의 문제지 글 · 그 지문 (keyFill rev) 은 전과 같게) · 문제지가 비어 있으면 넣지 않는다
  //   (빈 문제지 = 「문제지가 비어 있습니다」 그대로 — 사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야 하는 거 아녀?」)
  return body && t.unit && !isBattalion(t.unit) ? `작전 부대: ${t.unit} (${echelonOf(t.unit).level})\n\n${body}` : body;
};
async function runCompare(s, graderId) {
  if (s.status !== 'submitted') throw new HttpError(409, '제출된 답안만 비교합니다');
  const t = taskOf(s.task_id);
  const key = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  const keySteps = key ? P(key.steps, {}) : null;
  const keyFilled = !!key && keyHave(keySteps, overlaysOf(key.id), orgsOf(key.id)) >= KEY_MIN;
  const kb = t.key_bundle ? P(t.key_bundle, null) : null;
  const keyText = kb?.manual_opord?.nodes?.length ? orderText(kb) : '';
  // 도/서식만 그린 답안지도 비교한다 (그림 → 글, drawText.js)
  // 그림이 있다 = 실제로 비교할 그림 항목이 있다 (drawingItems 와 같은 기준 — 참고 도형 · 빈 편성만 있는 모범답안이 「완료 · 항목 0」 으로 굳었다)
  const keyDrawn = !!key && drawingItems(keySteps || {}, overlaysOf(key.id), orgsOf(key.id)).length > 0;
  // 모범답안이 없어도 돈다 (전에는 409 「답안지가 없습니다」 — 모범답안이 기준이었다). 기준 = 루브릭 · 문제지, 모범답안은 참고 답안 (사용자 2026-12-03)
  if (!compareEnabled) throw new HttpError(503, '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  if (!(await llmUp(true))) throw new HttpError(503, LLM_DOWN);
  const rubric = rubricOf(t);
  const steps = P(s.steps, {});
  const r = await compareAnswer({ task: t, rubric, steps, coas: coasOf(steps, overlaysOf(s.id)), keySteps: keyFilled ? keySteps : null, keyCoas: key ? coasOf(keySteps, overlaysOf(key.id)) : null, keyText,
    draw: { overlays: overlaysOf(s.id), orgs: orgsOf(s.id) }, keyDraw: key ? { overlays: overlaysOf(key.id), orgs: orgsOf(key.id) } : null, problem: problemText(t) });
  const ai = { at: now(), model: r.model, run: { prompt: PROMPT_VERSION, rubric: rubricHash(rubric), ...RUN_SETTINGS }, items: r.items, areas: r.areas, fatal: r.fatal, skipped: r.skipped, errors: r.errors, calls: r.calls, source: keyFilled ? 'keysub' : keyText ? 'key_bundle' : keyDrawn ? 'keydraw' : 'none' };
  const cur = gradeOf(s.id);
  if (cur) run('UPDATE grades SET ai = ? WHERE id = ?', J(ai), cur.id);
  else run("INSERT INTO grades (submission_id, grader_id, kind, updated_at, ai) VALUES (?, ?, 'first', ?, ?)", s.id, graderId, now(), J(ai));
  return ai;
}
ai.post(['/submissions/:id/compare', '/answers/:id/compare'], need('instructor'), async (req, res, next) => {
  try {
    const s = one('SELECT * FROM submissions WHERE id = ?', req.params.id);
    if (!s || s.is_key) throw new HttpError(404, '답안이 없습니다');
    // 권한 먼저 (출제 교관만 — 2차 교관 · 다른 교관은 없는 답안으로): 잠금 409 를 먼저 내면 남의 답안이 있는지 · 공개됐는지가 드러났다 (감사 2026-11-23 A7)
    const t = taskOf(s.task_id);
    if (!ownsTask(t, req.user)) throw new HttpError(404, '답안이 없습니다');
    if (shownToStudent(t, s.id)) throw new HttpError(409, RELEASED_LOCK); // 학생이 본 답안은 AI 결과도 그대로
    const ai = await runCompare(s, req.user.id);
    run("UPDATE ai_jobs SET state = 'done', error = NULL, next_at = NULL, updated_at = ? WHERE submission_id = ?", now(), s.id);
    res.json({ ai, grade: gradeRow(gradeOf(s.id)) });
  } catch (e) { next(e.status ? e : new HttpError(424, aiMsg(e))); }
});

// ── 자동 AI 채점 (사용자 2026-11-10 「교관이 모범답안과 루브릭을 가지고 자동 ai 채점」): 제출되면 ai_jobs 에 한 줄 (answers/routes.js) → 한 번에 한 답안씩 사내 AI 로 비교.
//   결과는 교관이 누른 「AI 비교」 와 똑같이 grades.ai — 제안일 뿐 등급은 교관이 확인해야 들어간다. 모범답안이 없으면 기다렸다가 생기면 시작 (wait_key),
//   AI 서버가 안 되면 간격을 늘려 다시 (AI_RETRY 분, 다 쓰면 failed — 교관의 「AI 비교」 는 그대로 쓸 수 있다)
const AI_RETRY = [1, 5, 15, 30, 60];
const aiLater = (min) => new Date(Date.now() + min * 60000).toISOString();
const setAiJob = (sid, state, f = {}) => run('UPDATE ai_jobs SET state = ?, tries = ?, error = ?, next_at = ?, updated_at = ? WHERE submission_id = ?', state, f.tries || 0, f.error || null, f.nextAt || null, now(), sid);
let aiRunning = false;
async function aiTick() {
  if (aiRunning || !compareEnabled) return;
  // AI 서버에 닿지 않는 동안에는 대기열을 건드리지 않는다 (재시도 횟수를 쓰지 않는다) · 다시 닿으면 연결 문제로 실패했던 답안을 대기열로 되돌린다
  if (!(await llmUp())) return;
  run("UPDATE ai_jobs SET state = 'queued', tries = 0, error = NULL, next_at = NULL, updated_at = ? WHERE state = 'failed' AND (error LIKE '%fetch failed%' OR error LIKE '%연결할 수 없습니다%')", now());
  // 바로 채점할 답안 먼저 — 모범답안을 기다리는 답안이 많으면 앞을 막아 다른 과제가 영영 「대기」 였다 (AI 점검 2026-11-18)
  const j = one("SELECT * FROM ai_jobs WHERE state IN ('queued', 'wait_key') AND (next_at IS NULL OR next_at <= ?) ORDER BY state = 'wait_key', COALESCE(next_at, created_at), submission_id LIMIT 1", now());
  if (!j) return;
  const s = one('SELECT * FROM submissions WHERE id = ?', j.submission_id);
  if (!s || s.status !== 'submitted') { run('DELETE FROM ai_jobs WHERE submission_id = ?', j.submission_id); return; }
  if (shownToStudent(one('SELECT * FROM tasks WHERE id = ?', s.task_id), s.id)) { setAiJob(s.id, 'done'); return; } // 학생이 본 답안은 자동 AI 도 다시 돌리지 않는다
  const prev = gradeOf(s.id)?.ai;
  if (prev && String(prev.at || '') >= String(j.updated_at || j.created_at || '')) { setAiJob(s.id, 'done'); return; } // 교관이 대기열 뒤에 「AI 비교」 를 먼저 눌렀다 (모범답안이 바뀌어 다시 넣은 줄은 다시 돈다)
  const tell = (state) => emit('ai', { taskId: s.task_id, submissionId: s.id, state }, 'instructor');
  aiRunning = true;
  setAiJob(s.id, 'running', { tries: j.tries });
  try {
    // 1차 채점 줄의 주인 = 출제 교관 (사용자 2026-11-19 「출제한 교관만」 — 전에는 첫 교관 계정이라 다른 교관이 출제한 답안의 1차 채점관처럼 보였다)
    const grader = one('SELECT grader_id AS id FROM grades WHERE submission_id = ? AND kind = ?', s.id, 'first') || one('SELECT created_by AS id FROM tasks WHERE id = ?', s.task_id) || one("SELECT id FROM users WHERE role = 'instructor' ORDER BY id LIMIT 1");
    const r = await runCompare(s, grader.id);
    // 단계 일부가 시간 초과 · 해석 실패면 결과는 두고 다시 시도 (전에는 「완료」 로 굳어 그 영역 AI 등급이 이유 없이 비었다)
    const tries = j.tries + 1;
    if (r.errors?.length && tries <= AI_RETRY.length) { setAiJob(s.id, 'queued', { tries, error: String(r.errors.join(' · ')).slice(0, 300), nextAt: aiLater(AI_RETRY[tries - 1]) }); tell('queued'); }
    else { setAiJob(s.id, 'done', r.errors?.length ? { tries, error: String(r.errors.join(' · ')).slice(0, 300) } : {}); tell('done'); }
  } catch (e) {
    if (e.status === 409 && /답안지/.test(e.message)) {
      setAiJob(s.id, 'wait_key', { nextAt: aiLater(10) }); // (2026-12-03 부터 모범답안 없이도 돌아 이 갈래로 오지 않는다 — 옛 대기 줄은 위에서 그냥 다시 돈다)
      if (j.state !== 'wait_key') tell('wait_key');
    } else {
      const tries = j.tries + 1;
      if (tries > AI_RETRY.length) { setAiJob(s.id, 'failed', { tries, error: aiMsg(e).slice(0, 300) }); tell('failed'); }
      else { setAiJob(s.id, 'queued', { tries, error: aiMsg(e).slice(0, 300), nextAt: aiLater(AI_RETRY[tries - 1]) }); tell('queued'); }
    }
  } finally { aiRunning = false; }
}
// 서버를 켤 때 (index.js): 채점 중에 꺼진 답안은 다시 대기열로 · 5초마다 한 답안
export function startAiQueue() {
  // Shared inference demo: manual AI remains available without draining seeded jobs.
  if (process.env.MDMP_AUTO_AI === '0') return;
  run("UPDATE ai_jobs SET state = 'queued' WHERE state = 'running'"); // 서버가 채점 중에 꺼졌으면 다시
  setInterval(() => { aiTick().catch((e) => console.error('자동 AI 채점', e)); }, 5000).unref();
}
