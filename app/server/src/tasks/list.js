// 과제 목록 · 과제 하나 (학생: 내게 공개된 것 · 내 답안 진행 · 공개된 등급 / 교관: 모두 · 답안 · 질문 수)
import express from 'express';
import { one, all, P } from '../db.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { taskRow, syncStatus, taskOf, forStudent } from './model.js';
import { subRow } from '../answers/model.js';
import { gradeOf, queueCounts } from '../grading/model.js';

export const taskList = express.Router();
taskList.get('/tasks', need(), (req, res) => {
  let rows = all('SELECT * FROM tasks ORDER BY id').map(syncStatus);
  if (req.user.role === 'student') rows = rows.filter((t) => forStudent(t, req.user.id));
  rows = rows.map((t) => taskRow(t, req.user.role === 'instructor'));
  for (const t of rows) if (req.user.role === 'student') { t.questions = one("SELECT COUNT(*) total, SUM(answer IS NOT NULL) answered FROM questions WHERE task_id = ? AND student_id = ?", t.id, req.user.id); t.questions.answered = t.questions.answered || 0; }
  if (req.user.role === 'student') {
    for (const t of rows) {
      // 출제 교관 · 공개된 결과의 등급 (내 과제 카드)
      t.instructor = one('SELECT u.name FROM tasks t JOIN users u ON u.id = t.created_by WHERE t.id = ?', t.id)?.name || one("SELECT name FROM users WHERE role = 'instructor' ORDER BY id")?.name || null;
      const s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id); t.mine = s ? (() => { const r = subRow(s, { full: true }); return { id: s.id, code: s.code, status: s.status, progress: r.progress, startedAt: s.started_at, submittedAt: s.submitted_at, updatedAt: s.updated_at, resultSeenAt: s.result_seen_at, kinds: [...new Set([...r.overlays.map((o) => o.layer), ...(r.orgs.length ? ['org'] : [])])] }; })() : null;
      if (t.status === 'released' && t.mine?.status === 'submitted' && t.release?.items?.grade && !(t.release.excluded || []).includes(t.mine.id)) { const g = gradeOf(t.mine.id); if (g && g.done) { const r = computeGrade(P(g.scores, {}), P(g.tags, []), (t.rubric || RUBRIC_DEFAULT[t.type]).areas); t.grade = { total: r.total, grade: r.grade, pass: r.pass }; } }
    }
  } else {
    for (const t of rows) { t.counts = queueCounts(t.id); t.questions = one("SELECT COUNT(*) total, SUM(answer IS NULL) open FROM questions WHERE task_id = ?", t.id); t.questions.open = t.questions.open || 0; }
  }
  res.json(rows);
});
taskList.get('/tasks/:id', need(), (req, res) => {
  const t = taskOf(req.params.id);
  if (req.user.role === 'student' && !forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  res.json(taskRow(t, req.user.role === 'instructor'));
});
