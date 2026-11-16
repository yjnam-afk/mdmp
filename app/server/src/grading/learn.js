// 학습자료 큐레이션 (과제마다 · 교관): 채점이 끝난 답안 후보 + 체크 · 해설 (learn.data) — 학생 학습자료는 지금 체크한 답안 그대로 (liveBook)
//   학생이 읽는 쪽은 tasks/release.js GET /tasks/:id/learn/public
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT, learnKind, learnPoints, mainCoaOf } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { taskRow, taskOf, toTask } from '../tasks/model.js';
import { overlaysOf } from '../answers/model.js';
import { gradeOf } from './model.js';

export const learn = express.Router();
// 학습자료 후보 = 채점을 마친 제출 답안 (점수순)
function candidatesOf(t) {
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const subs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id);
  return subs.map((s) => ({ s, g: gradeOf(s.id) })).filter(({ g }) => g && g.done).map(({ s, g }) => {
    const tags = P(g.tags, []), scores = P(g.scores, {}), r = computeGrade(scores, tags, rubric.areas);
    // autoPoints = 학습 포인트 기본값 (교관이 학습자료 화면에서 고치기 전): 답안 평가에서 후보로 고를 때 정한 값 · 없으면 채점 결과 (AI 항목 판정 · 공통 지표 · 치명적 오류) 에서
    const autoPoints = P(g.learn_points, null) || learnPoints(t.type, { items: P(g.ai, {})?.items, common: P(g.common, {}), tags }, learnKind(r.total, tags) === 'bad');
    return { id: s.id, code: s.code, score: r.total, grade: r.grade, scores, tags, comment: g.comment, candidate: !!g.candidate, autoPoints, overlays: overlaysOf(s.id), annotations: P(g.annotations, {}), steps: P(s.steps, {}), submittedAt: s.submitted_at, studentId: s.student_id };
  }).sort((a, b) => b.score - a.score);
}
// 학생 학습자료 = 지금 체크한 답안 (등록 단계 없음 — 사용자 2026-11-16 「학생 학습자료로 등록은 뭐냐」 → 「ㅇㅇ」: 체크하면 끝, 결과 공개 뒤 바꾸면 바로 반영)
//   항목: 학습 포인트 · 선정 사유 · 전술임무과업 태그 · 상황 변수 · 해설 · 승인 방책 도/서식 · 자료집 설정 (식별정보 · 코멘트 · 주석)
const KIND_LABEL = { good: '우수 사례', bad: '전형적 오류' };
function layerData(overlays, coa) {
  const m = {};
  for (const o of overlays) {
    if (coa && o.coa !== coa && o.coa !== 'common') continue;
    if (o.format !== 'geo') continue;
    if (!m[o.layer] || o.version > m[o.layer].version || (o.version === m[o.layer].version && o.id > m[o.layer].id)) m[o.layer] = o;
  }
  return Object.fromEntries(Object.entries(m).map(([k, o]) => [k, { shapes: o.shapes || [], layers: o.layers || [], coa: o.coa, version: o.version, name: o.name, id: o.id }]));
}
export function liveBook(t) {
  const d = P(one('SELECT data FROM learn WHERE task_id = ?', t.id)?.data, {});
  const items = d.items || {}, opt = Array.isArray(d.opt) && d.opt.length === 3 ? d.opt : [true, true, true];
  // 학생에게 나가는 사례 = 체크했고 (채점 때 「학습자료 후보」 면 처음부터 체크) 교관 해설을 쓴 것 — 해설 없는 사례는 나가지 않는다
  //   (사용자 2026-11-16 「학습 자료는 교관 해설이 추가되어야 학생에게 공개되는거네?」 → 해설 없이도 나가는 것은 「헷갈릴 것 같은데」)
  const book = candidatesOf(t).filter((c) => (items[c.id]?.on ?? c.candidate) && String(items[c.id]?.note || '').trim()).map((c) => {
    const it = items[c.id] || {}, coa = mainCoaOf(c.steps) || '1';
    const x = { id: c.id, code: c.code, score: c.score, grade: c.grade, kind: KIND_LABEL[learnKind(c.score, c.tags)], points: Array.isArray(it.points) ? it.points : c.autoPoints, reason: it.reason || '', tmt: Array.isArray(it.tmt) ? it.tmt : [], vars: it.vars || '', note: it.note || '', scores: c.scores, tags: c.tags, coa, map: layerData(c.overlays, coa), submittedAt: c.submittedAt };
    if (opt[1]) x.comment = c.comment;
    if (opt[2]) x.annotations = c.annotations;
    if (!opt[0]) x.student = { name: one('SELECT name FROM users WHERE id = ?', c.studentId)?.name || '' };
    return x;
  });
  return { book, scope: Number.isInteger(d.scope) ? d.scope : 1, opt };
}
// 교관 「학생 화면으로 보기」 — 학생이 받는 것과 같은 값 (지금 체크한 그대로)
learn.get('/tasks/:id/learn/preview', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const { book, scope } = liveBook(t);
  res.json({ task: taskRow(t), registeredAt: t.released_at, scope, book: book.map((x) => ({ ...x, mine: false })), rubric: P(t.rubric, RUBRIC_DEFAULT[t.type]) });
});
learn.get('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const candidates = candidatesOf(t).map(({ steps, studentId, ...c }) => c);
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  res.json({ task: taskRow(t, true), candidates, data: P(L?.data, {}), registeredAt: L?.registered_at || null });
});
learn.put('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const data = req.body?.data;
  if (!data || typeof data !== 'object' || JSON.stringify(data).length > 200000) throw new HttpError(400, '학습자료 정보가 올바르지 않습니다');
  const reg = req.body?.register ? now() : null;
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  if (L) run('UPDATE learn SET data = ?, updated_at = ?, registered_by = COALESCE(?, registered_by), registered_at = COALESCE(?, registered_at) WHERE task_id = ?', J(data), now(), reg ? req.user.id : null, reg, t.id);
  else run('INSERT INTO learn (task_id, data, updated_at, registered_by, registered_at) VALUES (?, ?, ?, ?, ?)', t.id, J(data), now(), reg ? req.user.id : null, reg);
  // 체크가 곧 학생 학습자료 — 결과 공개한 과제는 바꿀 때마다 학생 화면에 알린다 (등록 단계 없음)
  if (reg || t.status === 'released') emit('learn', { taskId: t.id }, toTask(t));
  res.json({ ok: true, registeredAt: one('SELECT registered_at r FROM learn WHERE task_id = ?', t.id).r });
});
