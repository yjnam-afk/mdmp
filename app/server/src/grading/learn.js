// 학습자료 큐레이션 (과제마다 · 교관): 채점이 끝난 답안 후보 + 저장한 자료집 · 등록하면 학생에게 알림
//   학생이 읽는 쪽은 tasks/release.js GET /tasks/:id/learn/public
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT, learnKind, learnPoints } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { taskRow, taskOf } from '../tasks/model.js';
import { overlaysOf } from '../answers/model.js';
import { gradeOf } from './model.js';

export const learn = express.Router();
learn.get('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const subs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id);
  const candidates = subs.map((s) => ({ s, g: gradeOf(s.id) })).filter(({ g }) => g && g.done).map(({ s, g }) => {
    const tags = P(g.tags, []), r = computeGrade(P(g.scores, {}), tags, rubric.areas);
    // autoPoints = 학습 포인트 기본값 (교관이 학습자료 화면에서 고치기 전) — 채점 결과 (AI 항목 판정 · 공통 지표 · 치명적 오류) 에서
    // 답안 평가에서 학습자료 후보로 고를 때 정한 학습 포인트가 있으면 그것 · 없으면 채점 결과에서
    const autoPoints = P(g.learn_points, null) || learnPoints(t.type, { items: P(g.ai, {})?.items, common: P(g.common, {}), tags }, learnKind(r.total, tags) === 'bad');
    return { id: s.id, code: s.code, score: r.total, grade: r.grade, scores: P(g.scores, {}), tags, comment: g.comment, candidate: !!g.candidate, autoPoints, overlays: overlaysOf(s.id), annotations: P(g.annotations, {}) };
  }).sort((a, b) => b.score - a.score);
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
  if (reg) emit('learn', { taskId: t.id });
  res.json({ ok: true, registeredAt: one('SELECT registered_at r FROM learn WHERE task_id = ?', t.id).r });
});
