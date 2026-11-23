// 과제 목록 · 과제 하나 (학생: 내게 공개된 것 · 내 답안 진행 · 공개된 등급 / 교관: 모두 · 답안 · 질문 수)
import express from 'express';
import { one, all, P } from '../db.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { allowSecond, ownsTask, secondInTask } from '../accounts/scope.js';
import { publishMissing } from './author.js';
import { taskRow, studentTaskRow, syncStatus, taskOf, forStudent } from './model.js';
import { subRow, autoSubmit } from '../answers/model.js';
import { gradeOf, queueCounts } from '../grading/model.js';
import { studentHasLearn } from '../grading/learn.js';

export const taskList = express.Router();
taskList.get('/tasks', need(), (req, res) => {
  let rows = all('SELECT * FROM tasks ORDER BY id').map(syncStatus);
  if (req.user.role === 'student') rows = rows.filter((t) => forStudent(t, req.user.id));
  // 교관: 내가 출제한 과제 + 2차 채점을 맡은 과제 (사용자 2026-11-19 「출제한 교관만 봐야하잖아 원래는」 — 교관 모두가 모든 과제를 봤다)
  const secondOnly = new Set();
  if (req.user.role === 'instructor') rows = rows.filter((t) => ownsTask(t, req.user) || (secondInTask(t.id, req.user.id) && secondOnly.add(t.id)));
  // 교관: 출제 중 카드는 서버 출제 점검 그대로 (빠진 필수 항목 — 다 됐으면 「배포」 단추) · 이미 읽은 과제 줄로 (다시 조회하지 않음)
  rows = rows.map((t) => (req.user.role === 'instructor' ? { ...taskRow(t, true), ...(t.status === 'draft' ? { missing: publishMissing(t) } : {}) } : { ...studentTaskRow(t), learn: studentHasLearn(t) })); // 학생: 공개 예정 과제는 사전 열람일 때만 문제지 내용
  for (const t of rows) if (req.user.role === 'student') { t.questions = one("SELECT COUNT(*) total, SUM(answer IS NOT NULL) answered, SUM(answer IS NOT NULL AND answer_seen_at IS NULL) unread, MIN(CASE WHEN answer IS NOT NULL AND answer_seen_at IS NULL THEN id END) unreadId, MAX(answered_at) lastAnsweredAt FROM questions WHERE task_id = ? AND student_id = ?", t.id, req.user.id); t.questions.answered = t.questions.answered || 0; t.questions.unread = t.questions.unread || 0; } // 알림: 아직 안 읽은 답변
  if (req.user.role === 'student') {
    for (const t of rows) {
      // 출제 교관 · 공개된 결과의 등급 (내 과제 카드)
      t.instructor = one('SELECT u.name FROM tasks t JOIN users u ON u.id = t.created_by WHERE t.id = ?', t.id)?.name || one("SELECT name FROM users WHERE role = 'instructor' ORDER BY id")?.name || null;
      const s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id); autoSubmit(s, t); t.mine = s ? (() => { const r = subRow(s, { full: true }); return { id: s.id, code: s.code, status: s.status, progress: r.progress, startedAt: s.started_at, submittedAt: s.submitted_at, updatedAt: s.updated_at, resultSeenAt: s.result_seen_at, kinds: [...new Set([...r.overlays.map((o) => o.layer), ...(r.orgs.length ? ['org'] : [])])] }; })() : null;
      if (t.status === 'released' && t.mine?.status === 'submitted' && t.release?.items?.grade && !(t.release.excluded || []).includes(t.mine.id)) { const g = gradeOf(t.mine.id); if (g && g.done) { const r = computeGrade(P(g.scores, {}), P(g.tags, []), (t.rubric || RUBRIC_DEFAULT[t.type]).areas); t.grade = { total: r.total, grade: r.grade, pass: r.pass }; } }
    }
  } else {
    for (const t of rows) {
      // 2차 채점만 맡은 과제: 출제 · 질문 · 결과 공개는 출제 교관 몫 — 맡은 답안 수 · 남은 수만
      if (secondOnly.has(t.id)) { const n = one("SELECT COUNT(*) n, SUM(COALESCE(g2.done, 0) = 0) pending FROM grades g JOIN submissions s ON s.id = g.submission_id LEFT JOIN grades g2 ON g2.submission_id = s.id AND g2.kind = 'second' WHERE s.task_id = ? AND g.kind = 'first' AND g.second_req = 1 AND g.second_to = ?", t.id, req.user.id); t.secondOnly = { n: n.n, left: n.pending || 0 }; t.instructor = one('SELECT u.name FROM tasks t JOIN users u ON u.id = t.created_by WHERE t.id = ?', t.id)?.name || null; continue; }
      t.counts = queueCounts(t.id); t.questions = one("SELECT COUNT(*) total, SUM(answer IS NULL) open FROM questions WHERE task_id = ?", t.id); t.questions.open = t.questions.open || 0;
    }
  }
  res.json(rows);
});
taskList.get('/tasks/:id', need(), allowSecond, (req, res) => {
  const t = taskOf(req.params.id);
  if (req.user.role === 'student' && !forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  // 학생: 공개 예정 과제는 사전 열람 (배포 설정) 일 때만 문제지 내용 · preview 표시
  // 교관: 2차 채점만 맡은 과제면 secondOnly — 화면이 채점 화면 밖 (출제 · 학습자료) 을 열지 않는다 (감사 2026-11-23 A4)
  res.json(req.user.role === 'instructor' ? { ...taskRow(t, true), secondOnly: !ownsTask(t, req.user) } : { ...studentTaskRow(t), learn: studentHasLearn(t), submitted: !!one("SELECT 1 x FROM submissions WHERE task_id = ? AND student_id = ? AND is_key = 0 AND status = 'submitted'", t.id, req.user.id) }); // learn = 학생이 볼 학습자료가 있음 · submitted = 낸 답안이 있음 (「평가 결과」 단추를 보일지 — 미제출이면 「제출한 답안 없음」 화면뿐이었다)
});
