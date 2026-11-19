// 교관에게 질문 (stage 1~7 · 0 = 과제 전반): 학생이 묻고 · 고치고 · 지우고 (교관이 열기 전) / 교관이 답하고 · 열람 기록
import express from 'express';
import { one, all, run, now } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { need } from '../accounts/session.js';
import { taskOf, STUDENT_VISIBLE } from './model.js';

export const questions = express.Router();
const qRow = (q, withStudent) => ({ id: q.id, taskId: q.task_id, stage: q.stage, text: q.text, answer: q.answer, createdAt: q.created_at, answeredAt: q.answered_at, seenAt: q.seen_at || null, answerSeenAt: q.answer_seen_at || null, ...(withStudent ? (() => { const sub = one('SELECT id, code, status FROM submissions WHERE task_id = ? AND student_id = ? AND is_key = 0', q.task_id, q.student_id); const t = one('SELECT code, title, type FROM tasks WHERE id = ?', q.task_id);
  return { student: one('SELECT id, serial, name FROM users WHERE id = ?', q.student_id), code: sub?.code || null, subId: sub?.status === 'submitted' ? sub.id : null, task: t ? { code: t.code, title: t.title, type: t.type } : null }; })() : {}) });
// 질문 단계 · 글 검사 (새 질문 · 고치기 같이)
function checkQuestion(stage, text) {
  if (!(Number.isInteger(stage) && stage >= 0 && stage <= 7)) throw new HttpError(400, '질문 단계를 고르세요');
  if (text.length < 2 || text.length > 2000) throw new HttpError(400, '질문을 2~2000자로 입력하세요');
}
questions.get('/tasks/:id/questions', need(), (req, res) => {
  const t = taskOf(req.params.id);
  const rows = req.user.role === 'student'
    ? all('SELECT * FROM questions WHERE task_id = ? AND student_id = ? ORDER BY id DESC', t.id, req.user.id).map((q) => qRow(q))
    : all('SELECT * FROM questions WHERE task_id = ? ORDER BY (answer IS NOT NULL), id DESC', t.id).map((q) => qRow(q, true));
  res.json(rows);
});
// 교관 · 모든 과제의 질문 한곳에 (사용자 2026-11-11 「질문 한번에 보는 곳 필요」): 답변 대기 먼저 · 최신 순
//   내가 출제한 과제의 질문만 (사용자 2026-11-19 「출제한 교관만 봐야」 — 교관 모두의 과제 질문이 다 보였다)
questions.get('/questions', need('instructor'), (req, res) => res.json(all('SELECT q.* FROM questions q JOIN tasks t ON t.id = q.task_id WHERE t.created_by = ? ORDER BY (q.answer IS NOT NULL), q.id DESC', req.user.id).map((q) => qRow(q, true))));
questions.post('/tasks/:id/questions', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!STUDENT_VISIBLE.includes(t.status)) throw new HttpError(404, '과제가 없습니다');
  const stage = Number(req.body?.stage), text = String(req.body?.text || '').trim();
  checkQuestion(stage, text);
  const r = run('INSERT INTO questions (task_id, student_id, stage, text, created_at) VALUES (?, ?, ?, ?, ?)', t.id, req.user.id, stage, text, now());
  emit('question', { taskId: t.id, questionId: r.lastInsertRowid, stage }, 'instructor');
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', r.lastInsertRowid)));
});
questions.put('/questions/:id', need('instructor'), (req, res) => {
  const q = one('SELECT * FROM questions WHERE id = ?', req.params.id);
  if (!q) throw new HttpError(404, '질문이 없습니다');
  taskOf(q.task_id); // 출제 교관만 답한다 (다른 교관의 과제면 404)
  if (q.answer && q.answer_seen_at) throw new HttpError(409, '학생이 이미 읽은 답변은 고칠 수 없습니다');
  const answer = String(req.body?.answer ?? '').trim();
  if (answer.length > 4000) throw new HttpError(400, '답변이 너무 깁니다');
  run('UPDATE questions SET answer = ?, answered_by = ?, answered_at = ?, seen_at = COALESCE(seen_at, ?) WHERE id = ?', answer || null, answer ? req.user.id : null, answer ? now() : null, now(), q.id);
  emit('answer', { taskId: q.task_id, questionId: q.id, answered: !!answer }, { user: q.student_id });
  emit('answer', { taskId: q.task_id, questionId: q.id, answered: !!answer }, 'instructor');
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', q.id), true));
});

// 열람 기록: 교관이 질문을 펼침 → seen_at · 학생이 답변을 봄 → answer_seen_at (처음 한 번만). 상대 화면에 바로 알린다
questions.post('/questions/:id/seen', need(), (req, res) => {
  const q = one('SELECT * FROM questions WHERE id = ?', req.params.id);
  if (!q) throw new HttpError(404, '질문이 없습니다');
  if (req.user.role === 'instructor') {
    taskOf(q.task_id); // 출제 교관만
    if (!q.seen_at) { run('UPDATE questions SET seen_at = ? WHERE id = ?', now(), q.id); emit('question-seen', { taskId: q.task_id, questionId: q.id }, { user: q.student_id }); }
  } else {
    if (q.student_id !== req.user.id) throw new HttpError(404, '질문이 없습니다');
    if (q.answer && !q.answer_seen_at) { run('UPDATE questions SET answer_seen_at = ? WHERE id = ?', now(), q.id); emit('question-seen', { taskId: q.task_id, questionId: q.id }, 'instructor'); }
  }
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', q.id), req.user.role === 'instructor'));
});
// 학생: 내 질문 고치기 · 지우기 — 교관이 열기 전 (seen_at 없음) · 답변 전에만
const myOpenQuestion = (req) => {
  const q = one('SELECT * FROM questions WHERE id = ? AND student_id = ?', req.params.id, req.user.id);
  if (!q) throw new HttpError(404, '질문이 없습니다');
  if (q.seen_at || q.answer) throw new HttpError(409, '교관이 이미 확인한 질문은 고치거나 지울 수 없습니다');
  return q;
};
questions.patch('/questions/:id', need('student'), (req, res) => {
  const q = myOpenQuestion(req);
  const text = String(req.body?.text ?? q.text).trim(), stage = req.body?.stage === undefined ? q.stage : Number(req.body.stage);
  checkQuestion(stage, text);
  run('UPDATE questions SET text = ?, stage = ? WHERE id = ?', text, stage, q.id);
  emit('question', { taskId: q.task_id, questionId: q.id, stage, edited: true }, 'instructor'); // 고친 질문 — 목록만 다시 읽는다 (「새 질문」 알림 아님)
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', q.id)));
});
questions.delete('/questions/:id', need('student'), (req, res) => {
  const q = myOpenQuestion(req);
  run('DELETE FROM questions WHERE id = ?', q.id);
  emit('question', { taskId: q.task_id, questionId: q.id, deleted: true }, 'instructor');
  res.json({ ok: true });
});
