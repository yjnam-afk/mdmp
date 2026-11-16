// 교관 채점 API: 답안 목록 (큐) · 답안 하나 + 채점 · 1차 · 2차 채점 저장 · 과제의 루브릭 고치기
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT, GRADES, cleanRubric, pubOpt, pubSample, topTenth } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { taskRow, taskOf, needOf } from '../tasks/model.js';
import { subRow, ownSub } from '../answers/model.js';
import { gradeOf, gradeRow, statusOf, queueCounts, ensureSample, secondOf } from './model.js';

export const grading = express.Router();
grading.get('/tasks/:id/queue', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  // 배포 설정: 2차 채점 표본 (마감 뒤 한 번 무작위로 골라 2차 요청) · 블라인드 채점 (이름을 보내지 않음)
  const cfg = P(t.config, {}), sampled = ensureSample(t), blind = pubOpt(cfg, 0), needCfg = needOf(cfg); // needCfg: 줄마다 과제 설정을 다시 읽지 않게 (need = 권한 함수와 겹치지 않게)
  const rows = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY submitted_at, id", t.id).map((s) => {
    const r = subRow(s, { blind, need: needCfg });
    const g = gradeOf(s.id), g2 = gradeOf(s.id, 'second');
    const gr = g ? computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas) : null;
    const weak = r.progress.filter((p) => p.have < p.req);
    const sec = secondOf(s, sampled, rubric.areas, g, g2);
    return { ...r, outputs: undefined, status: statusOf(s, sampled, g, g2), second: sec.state, review: !!sec.cmp?.review, score2: sec.cmp ? sec.cmp.second.total : null, score: g && g.done ? gr.total : null, grade: g && g.done ? gr.grade + (gr.capped ? '(상한)' : '') : null, candidate: !!(g && g.candidate), secondReq: !!(g && g.second_req), sample: sampled.has(s.id), // 빠진 산출물 이름까지 (사용자 2026-11-16 「단계 부실 작동 안 한다」 — 「3단계 산출물 1종 미작성」 만으로는 무엇이 빠졌는지 몰라 모든 답안이 같아 보였다)
      weak: weak.map((p) => { const miss = (r.outputs?.[p.n] || []).filter((x) => !x.done).map((x) => (x.lack?.length ? x.lack.join(' · ') : x.name)); return `${p.n}단계 ${miss.length ? miss.join(' · ') : p.name + ' ' + (p.req - p.have) + '종'} 미작성`; }),
      ai: g?.ai ? 'done' : one('SELECT state FROM ai_jobs WHERE submission_id = ?', s.id)?.state || null }; // 답안 목록의 AI 채점 칸 (done · queued · running · wait_key · failed)
  });
  // 학습자료 후보 자동 추천 (배포 설정): 채점 마친 답안 상위 10%
  const top = pubOpt(cfg, 2) ? topTenth(rows) : new Set();
  for (const r of rows) r.topPick = top.has(r.id);
  res.json({ task: taskRow(t, true), counts: queueCounts(t.id), rows, blind, sampleN: pubSample(cfg), record: pubOpt(cfg, 3) });
});
// instructor: one answer in full + its grades
grading.get('/submissions/:id', need(), (req, res) => {
  const s = ownSub(req);
  if (req.user.role === 'student') return res.json(subRow(s, { full: true }));
  const t = taskOf(s.task_id);
  const ids = all("SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY submitted_at, id", t.id).map((x) => x.id);
  const cfg = P(t.config, {}), blind = pubOpt(cfg, 0), record = pubOpt(cfg, 3); // 배포 설정: 블라인드 채점 · 작성 과정 기록
  res.json({ task: taskRow(t, req.user.role === 'instructor'), submission: { ...subRow(s, { full: true, history: record, blind }), statusLabel: statusOf(s), sample: ensureSample(t).has(s.id) }, blind, record, grade: gradeRow(gradeOf(s.id)), second: gradeRow(gradeOf(s.id, 'second')), aiJob: one('SELECT state, tries, error, next_at AS nextAt, updated_at AS updatedAt FROM ai_jobs WHERE submission_id = ?', s.id) || null, position: { index: ids.indexOf(s.id), total: ids.length, prev: ids[(ids.indexOf(s.id) - 1 + ids.length) % ids.length] ?? null, next: ids[(ids.indexOf(s.id) + 1) % ids.length] ?? null } });
});
grading.put('/submissions/:id/grade', need('instructor'), (req, res) => {
  const s = ownSub(req);
  if (s.status !== 'submitted') throw new HttpError(409, '제출된 답안만 채점합니다');
  const t = taskOf(s.task_id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const b = req.body || {};
  const kind = b.kind === 'second' ? 'second' : 'first';
  const cur = gradeOf(s.id, kind);
  const scores = b.scores ?? P(cur?.scores, {});
  for (const [k, v] of Object.entries(scores)) if (!(Number(k) >= 0 && Number(k) < rubric.areas.length) || !(v === null || (Number.isInteger(v) && v >= 0 && v < GRADES.length))) throw new HttpError(400, '등급이 올바르지 않습니다');
  const tags = (b.tags ?? P(cur?.tags, [])).filter((x) => rubric.fatal.includes(x));
  // AI 기본 등급을 그대로 두고 저장한 영역 번호 (없으면 지난 값 그대로)
  const kept = (Array.isArray(b.aiKept) ? b.aiKept : P(cur?.ai_kept, [])).map(Number).filter((k) => Number.isInteger(k) && k >= 0 && k < rubric.areas.length);
  const row = [J(scores), J(b.common ?? P(cur?.common, {})), J(tags), String(b.comment ?? cur?.comment ?? '').slice(0, 5000), J(b.annotations ?? P(cur?.annotations, {})), (b.candidate ?? !!cur?.candidate) ? 1 : 0, (b.secondReq ?? !!cur?.second_req) ? 1 : 0, (b.done ?? !!cur?.done) ? 1 : 0, J([...new Set(kept)]), now()];
  if (cur) run('UPDATE grades SET scores = ?, common = ?, tags = ?, comment = ?, annotations = ?, candidate = ?, second_req = ?, done = ?, ai_kept = ?, updated_at = ?, grader_id = ? WHERE id = ?', ...row, req.user.id, cur.id);
  else run('INSERT INTO grades (scores, common, tags, comment, annotations, candidate, second_req, done, ai_kept, updated_at, grader_id, submission_id, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...row, req.user.id, s.id, kind);
  const g = gradeOf(s.id, kind);
  emit('graded', { taskId: s.task_id, submissionId: s.id, code: s.code, done: !!g.done }, 'instructor');
  res.json({ grade: gradeRow(g), result: computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas), statusLabel: statusOf(s) });
});
// rubric (과제 출제 › 채점 기준 · 답안 목록 › 루브릭 편집): 과제의 루브릭 (템플릿에서 복사한 것 · 이 과제에서 고친 것)
grading.put('/tasks/:id/rubric', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const { rubric, error } = cleanRubric(req.body || {});
  if (error) throw new HttpError(400, error);
  run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rubric), t.id);
  emit('task', { taskId: t.id, status: t.status }, 'instructor');
  res.json(rubric);
});
