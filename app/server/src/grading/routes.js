// 교관 채점 API: 답안 목록 (큐) · 답안 하나 + 채점 · 1차 · 2차 채점 저장 · 과제의 루브릭 고치기
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { computeGrade, GRADES, cleanRubric, pubOpt, pubSample, topTenth, verdictNew } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { allowSecond, ownsTask, secondFor } from '../accounts/scope.js';
import { taskRow, taskOf, needOf, gradingStarted } from '../tasks/model.js';
import { subRow, ownSub } from '../answers/model.js';
import { gradeOf, gradeRow, statusOf, queueCounts, ensureSample, secondOf, shownToStudent, RELEASED_LOCK, rubricOf, rubricLocked, RUBRIC_LOCK } from './model.js';

// 블라인드 채점 (출제 배포 설정) 은 결과 공개 전까지만 이름을 가린다 (사용자 2026-11-16 「나중에 보고 싶으면 어캄?」)
const blindOf = (t, cfg) => pubOpt(cfg, 0) && t.status !== 'released';
export const grading = express.Router();
// 2차만 맡은 교관의 답안 목록 수 — 맡은 답안 안에서만 (과제 전체 수는 출제 교관 몫)
//   2차 상태로 센다 — 1차 상태로 세면 2차 전에 1차를 마쳤는지가 드러난다 (독립 채점 · 감사 2026-11-23 A2)
const mineCounts = (rows) => { const done = rows.filter((r) => r.second === 'done').length; return { submitted: rows.length, total: rows.length, done, grading: 0, second: rows.length - done, ungraded: 0, sampleLeft: 0, review: rows.filter((r) => r.review).length }; };
// 2차만 맡은 교관이 2차를 마치기 전: 1차 채점 · AI 결과를 보내지 않는다 (독립 채점 — 보고 맞추지 않게). 마친 뒤에는 비교할 수 있게 다 보낸다
const blindFirst = (g) => g && { id: g.id, kind: 'first', secondReq: !!g.secondReq, secondTo: g.secondTo, scores: {}, common: {}, tags: [], comment: '', areaNotes: {}, itemNotes: {}, annotations: {}, candidate: false, learnPoints: null, done: false, updatedAt: null, ai: null, hidden: true };
// 2차 채점을 맡길 수 있는 교관 (나를 뺀 쓰고 있는 교관 · 이름만)
//   반 (사용자 2026-11-19): 교관마다 담당 반 이름 · ?task= 이면 그 과제 대상 반 (없으면 내 담당 반) 을 맡은 교관을 위로 (same)
grading.get('/instructors', need('instructor'), (req, res) => {
  const t = req.query.task ? one('SELECT target_classes FROM tasks WHERE id = ? AND created_by = ?', Number(req.query.task), req.user.id) : null;
  let near = P(t?.target_classes, []);
  if (!near.length) near = all('SELECT class_id FROM class_instructors WHERE user_id = ?', req.user.id).map((x) => x.class_id);
  const rows = all("SELECT id, name FROM users WHERE role = 'instructor' AND active = 1 AND id != ? ORDER BY name, id", req.user.id).map((u) => {
    const cls = all('SELECT c.id, c.name FROM class_instructors ci JOIN classes c ON c.id = ci.class_id WHERE ci.user_id = ? ORDER BY c.name', u.id);
    return { id: u.id, name: u.name, classes: cls.map((c) => c.name), same: cls.some((c) => near.includes(c.id)) };
  });
  res.json(rows.sort((a, b) => Number(b.same) - Number(a.same)));
});
grading.get('/tasks/:id/queue', need('instructor'), allowSecond, (req, res) => {
  const t = taskOf(req.params.id);
  // 2차 채점만 맡은 교관: 맡은 답안만 (출제 교관이 아니면 — accounts/scope.js)
  const mineOnly = !ownsTask(t, req.user);
  const rubric = rubricOf(t);
  // 배포 설정: 2차 채점 표본 (마감 뒤 한 번 무작위로 골라 2차 요청) · 블라인드 채점 (이름을 보내지 않음)
  const cfg = P(t.config, {}), sampled = ensureSample(t), blind = blindOf(t, cfg), needCfg = needOf(cfg); // needCfg: 줄마다 과제 설정을 다시 읽지 않게 (need = 권한 함수와 겹치지 않게)
  const rows = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY code, id", t.id).filter((s) => !mineOnly || secondFor(s.id, req.user.id)).map((s) => {
    const r = subRow(s, { blind, need: needCfg });
    const g = gradeOf(s.id), g2 = gradeOf(s.id, 'second');
    const gr = g ? computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas) : null;
    const weak = r.progress.filter((p) => p.have < p.req);
    const sec = secondOf(s, sampled, rubric.areas, g, g2);
    if (mineOnly && !(g2 && g2.done)) return { ...r, outputs: undefined, status: '2차 필요', second: sec.state, review: false, score2: null, score: null, grade: null, candidate: false, secondReq: true, secondTo: g?.second_to || null, secondName: null, sample: sampled.has(s.id), weak: weak.map((p) => `${p.n}단계 ${p.name} ${p.req - p.have}종 미작성`), ai: null, hidden: true };
    return { ...r, outputs: undefined, status: statusOf(s, sampled, g, g2), second: sec.state, review: !!sec.cmp?.review, score2: sec.cmp ? sec.cmp.second.total : null, score: g && g.done ? gr.total : null, grade: g && g.done ? gr.grade + (gr.capped ? '(상한)' : '') : null, candidate: !!(g && g.candidate), secondReq: !!(g && g.second_req), secondTo: g?.second_to || null, secondName: g?.second_to ? one('SELECT name FROM users WHERE id = ?', g.second_to)?.name || null : null, sample: sampled.has(s.id), weak: weak.map((p) => `${p.n}단계 ${p.name} ${p.req - p.have}종 미작성`),
      ai: g?.ai ? 'done' : one('SELECT state FROM ai_jobs WHERE submission_id = ?', s.id)?.state || null }; // 답안 목록의 AI 채점 칸 (done · queued · running · wait_key · failed)
  });
  // 학습자료 후보 자동 추천 (배포 설정): 채점 마친 답안 상위 10%
  const top = pubOpt(cfg, 2) ? topTenth(rows) : new Set();
  for (const r of rows) r.topPick = !r.hidden && top.has(r.id);
  res.json({ task: taskRow(t, true), counts: mineOnly ? mineCounts(rows) : queueCounts(t.id), secondOnly: mineOnly, rows, blind, sampleN: pubSample(cfg), record: pubOpt(cfg, 3) });
});
// instructor: one answer in full + its grades
grading.get('/submissions/:id', need(), allowSecond, (req, res) => {
  const s = ownSub(req);
  if (req.user.role === 'student') return res.json(subRow(s, { full: true }));
  const t = taskOf(s.task_id);
  const ids = all("SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY code, id", t.id).map((x) => x.id).filter((id) => ownsTask(t, req.user) || secondFor(id, req.user.id)); // 2차만 맡은 교관: 앞 · 뒤 답안도 맡은 것 안에서
  const g2 = gradeOf(s.id, 'second'), hide = !ownsTask(t, req.user) && !(g2 && g2.done); // 2차만 맡은 교관 · 2차 전 — 1차 · AI 를 가린다 (A2)
  const cfg = P(t.config, {}), blind = blindOf(t, cfg), record = pubOpt(cfg, 3); // 배포 설정: 블라인드 채점 (결과 공개 전까지만 — 공개 뒤에는 이름을 볼 수 있다, 사용자 2026-11-16) · 작성 과정 기록
  res.json({ task: taskRow(t, req.user.role === 'instructor'), submission: { ...subRow(s, { full: true, history: record, blind }), statusLabel: hide ? '2차 필요' : statusOf(s), sample: ensureSample(t).has(s.id) }, blind, record, grade: hide ? blindFirst(gradeRow(gradeOf(s.id))) : gradeRow(gradeOf(s.id)), second: gradeRow(g2), aiJob: hide ? null : one('SELECT state, tries, error, next_at AS nextAt, updated_at AS updatedAt FROM ai_jobs WHERE submission_id = ?', s.id) || null, position: { index: ids.indexOf(s.id), total: ids.length, prev: ids[(ids.indexOf(s.id) - 1 + ids.length) % ids.length] ?? null, next: ids[(ids.indexOf(s.id) + 1) % ids.length] ?? null } });
});
// 단계 코멘트: { 영역 번호: 글 } — 빈 글은 뺀다
const cleanAreaNotes = (o, n) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {})
  .filter(([k, v]) => Number(k) >= 0 && Number(k) < n && String(v ?? '').trim()).map(([k, v]) => [String(Number(k)), String(v).slice(0, 2000)]));
// AI 판정 이견: { '영역|항목': { v: 교관 판정, note, s: 학생 답, k: 참고 답안 (모범답안) } } — 판정도 사유도 없으면 뺀다 (이견 취소)
//   v = 충족 · 부분 충족 · 미흡 · 누락 (shared VERDICTS). 옛 낱말 (일치 · 부분 · 상이) 로 저장된 이견은 다음 저장 때 같은 뜻의 새 낱말로 옮겨 적는다 — 지워지지 않게 (2026-12-03)
const cleanItemNotes = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, 300).map(([key, x]) => {
  const v = verdictNew(x?.v), note = String(x?.note ?? '').slice(0, 1000);
  return [String(key).slice(0, 200), { v, note, s: String(x?.s ?? '').slice(0, 1500), k: String(x?.k ?? '').slice(0, 1500) }];
}).filter(([key, x]) => /^\d+\|./.test(key) && (x.v || x.note.trim())));
// 관리자 누적 (ai_feedback): 이 답안 · 차수의 줄을 지금 이견으로 바꾼다 — 그때의 AI 판정 · 근거를 함께
function logFeedback(t, s, kind, items, g, rubric, user) {
  const ai = P(g?.ai, null), at = now();
  run('DELETE FROM ai_feedback WHERE submission_id = ? AND kind = ?', s.id, kind);
  for (const [key, x] of Object.entries(items)) {
    const i = key.indexOf('|'), area = Number(key.slice(0, i)), item = key.slice(i + 1);
    const a = (ai?.items || []).find((y) => y.tab === area && y.item === item);
    run(`INSERT INTO ai_feedback (task_id, task_code, task_type, submission_id, sub_code, kind, area, area_name, item, ai_verdict, ai_note, ai_model, verdict, note, student_text, key_text, grader_id, at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, t.id, t.code, t.type, s.id, s.code, kind, area, rubric.areas[area]?.name || '', item,
      verdictNew(a?.verdict) || a?.verdict || '', a?.note || '', ai?.model || '', x.v, x.note, x.s, x.k, user.id, at);
  }
}
// 결과를 공개한 과제: 채점 · 루브릭은 잠근다 — 고치면 학생이 이미 본 점수가 소리 없이 바뀌었다 (점검 2026-11-20 Q-17 · 사용자 「ㅇㅇ」).
//   고치려면 「결과 공개 취소」 → 고침 → 다시 공개. 학습자료는 공개 뒤에도 고쳐 「보내기」 하는 기능이라 열어 둔다 (grading/learn.js)
//   채점은 학생이 이미 본 점수만 잠근다 = 1차 채점을 마쳤고 공개에서 제외되지 않은 답안. 「공개 보류」 로 남긴 미채점 답안은
//   공개 뒤에 채점을 마치는 기능 (사용자 2026-11-12) 이라 열어 두고, 2차는 학생 결과에 쓰이지 않아 연다
//   (판단 shownToStudent · 문구 RELEASED_LOCK 은 grading/model.js — AI 다시 비교 (ai.js) 도 같은 규칙)
grading.put('/submissions/:id/grade', need('instructor'), allowSecond, (req, res) => {
  const s = ownSub(req);
  if (s.status !== 'submitted') throw new HttpError(409, '제출된 답안만 채점합니다');
  const t = taskOf(s.task_id);
  const rubric = rubricOf(t);
  const b = req.body || {};
  const kind = b.kind === 'second' ? 'second' : 'first';
  // 1차 = 출제 교관 · 2차 = 출제 교관이 맡긴 다른 교관 (사용자 2026-11-19 「2차 채점 요청을 다른 교관이 하게 해야하고」 — 원본 「평가자 간 일치도」)
  const owner = ownsTask(t, req.user);
  if (kind === 'first' && !owner) throw new HttpError(403, '1차 채점은 출제 교관이 합니다');
  // 학생이 본 답안도 2차 교관 지정 (secondTo) 만은 된다 — 2차는 학생 결과에 쓰이지 않고, 마감 때 고른 표본은 맡길 교관이 비어 있다 (감사 2026-11-23 A6)
  if (kind === 'first' && shownToStudent(t, s.id) && Object.keys(b).some((k) => k !== 'kind' && k !== 'secondTo')) throw new HttpError(409, RELEASED_LOCK);
  if (kind === 'second' && !secondFor(s.id, req.user.id)) throw new HttpError(403, owner ? '1차 채점관은 2차를 할 수 없습니다 · 맡긴 교관이 채점합니다' : '이 답안의 2차 채점을 맡지 않았습니다');
  // 2차 채점을 맡길 교관 (secondTo): 출제 교관이 아닌, 쓰고 있는 교관 · 요청을 끄면 지운다
  if (kind === 'first' && b.secondTo !== undefined && b.secondTo !== null) {
    const to = one("SELECT id FROM users WHERE id = ? AND role = 'instructor' AND active = 1", Number(b.secondTo));
    if (!to || to.id === req.user.id) throw new HttpError(400, '2차 채점은 다른 교관에게 맡기세요');
  }
  const cur = gradeOf(s.id, kind);
  const scores = b.scores ?? P(cur?.scores, {});
  for (const [k, v] of Object.entries(scores)) if (!(Number(k) >= 0 && Number(k) < rubric.areas.length) || !(v === null || (Number.isInteger(v) && v >= 0 && v < GRADES.length))) throw new HttpError(400, '등급이 올바르지 않습니다');
  const tags = (b.tags ?? P(cur?.tags, [])).filter((x) => rubric.fatal.includes(x));
  // 채점 마침 (done) 은 모든 영역 등급 · 단계마다 교관 코멘트가 있어야 — 답안 평가 화면의 「평가 저장」 막기와 같은 규칙 (감사 2026-11-23 A3).
  //   마침으로 바꿀 때 하나라도 빠지면 거절 · 이미 마친 채점은 빠진 것이 늘어나는 변경만 거절 (이 규칙 전에 마친 채점의 다른 칸 저장은 그대로 되게)
  const missOf = (sc, an) => { const notes = cleanAreaNotes(an, rubric.areas.length); return [rubric.areas.filter((_, i) => !(Number.isInteger(sc[i]) && GRADES[sc[i]])).length, rubric.areas.filter((_, i) => !notes[String(i)]).length]; };
  if (b.done ?? !!cur?.done) {
    const [noGrade, noNote] = missOf(scores, b.areaNotes ?? P(cur?.area_notes, {}));
    const [wasG, wasN] = cur?.done ? missOf(P(cur.scores, {}), P(cur.area_notes, {})) : [0, 0];
    if (noGrade > wasG || noNote > wasN) throw new HttpError(400, [noGrade && `${noGrade}개 영역 미채점`, noNote && `${noNote}개 단계 교관 코멘트 미입력`].filter(Boolean).join(' · ') + ' — 채점을 마칠 수 없습니다');
  }
  const row = [J(scores), J(b.common ?? P(cur?.common, {})), J(tags), String(b.comment ?? cur?.comment ?? '').slice(0, 5000), J(b.annotations ?? P(cur?.annotations, {})), (b.candidate ?? !!cur?.candidate) ? 1 : 0, (b.secondReq ?? !!cur?.second_req) ? 1 : 0, (b.done ?? !!cur?.done) ? 1 : 0, now()];
  if (cur) run('UPDATE grades SET scores = ?, common = ?, tags = ?, comment = ?, annotations = ?, candidate = ?, second_req = ?, done = ?, updated_at = ?, grader_id = ? WHERE id = ?', ...row, req.user.id, cur.id);
  else run('INSERT INTO grades (scores, common, tags, comment, annotations, candidate, second_req, done, updated_at, grader_id, submission_id, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...row, req.user.id, s.id, kind);
  if (kind === 'first' && b.secondTo !== undefined) run('UPDATE grades SET second_to = ? WHERE submission_id = ? AND kind = ?', b.secondTo == null ? null : Number(b.secondTo), s.id, kind);
  if (kind === 'first' && b.secondReq === false) run("UPDATE grades SET second_to = NULL WHERE submission_id = ? AND kind = 'first'", s.id);
  // 교관이 연 단계 (평가 저장 때 보낸다 — D1 2026-11-25): 지금까지 연 단계에 더한다 (다른 날 나눠 채점해도 누적)
  if (Array.isArray(b.checkedTabs)) {
    const was = P(gradeOf(s.id, kind)?.checked_tabs, []);
    const tabs = [...new Set([...was, ...b.checkedTabs.map(Number)])].filter((x) => Number.isInteger(x) && x >= 0 && x < rubric.areas.length).sort((x, y) => x - y);
    run('UPDATE grades SET checked_tabs = ? WHERE submission_id = ? AND kind = ?', J(tabs), s.id, kind);
  }
  // 단계 코멘트 · AI 판정 이견 (보낸 것만 — 예전 화면은 보내지 않는다)
  if (b.areaNotes !== undefined) run('UPDATE grades SET area_notes = ? WHERE submission_id = ? AND kind = ?', J(cleanAreaNotes(b.areaNotes, rubric.areas.length)), s.id, kind);
  if (b.itemNotes !== undefined) {
    const items = cleanItemNotes(b.itemNotes);
    run('UPDATE grades SET item_notes = ? WHERE submission_id = ? AND kind = ?', J(items), s.id, kind);
    logFeedback(t, s, kind, items, gradeOf(s.id, kind), rubric, req.user);
  }
  // 학습 포인트 (학습자료 후보와 함께): 배열이면 저장 · null 이면 지움 (채점 결과에서 다시 계산)
  if (Array.isArray(b.learnPoints) || b.learnPoints === null) run('UPDATE grades SET learn_points = ? WHERE submission_id = ? AND kind = ?', b.learnPoints ? J(b.learnPoints.map(String).slice(0, 6)) : null, s.id, kind);
  const g = gradeOf(s.id, kind);
  emit('graded', { taskId: s.task_id, submissionId: s.id, code: s.code, done: !!g.done }, 'instructor');
  res.json({ grade: gradeRow(g), result: computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas), statusLabel: !owner && !g.done ? '2차 필요' : statusOf(s) });
});
// rubric (과제 출제 › 채점 기준 · 답안 목록 › 루브릭 편집): 과제의 루브릭 (템플릿에서 복사한 것 · 이 과제에서 고친 것)
grading.put('/tasks/:id/rubric', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status === 'released') throw new HttpError(409, RELEASED_LOCK);
  // 배포한 과제의 채점 기준은 그때 것으로 굳는다 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」) — 전에는 진행 중 · 마감 과제도 교관이 채점을 시작하기 전이면 바꿀 수 있었다.
  //   공개 예정 과제는 「배포 되돌리기」 로 출제 중이 되면 다시 고칠 수 있다
  if (rubricLocked(t)) throw new HttpError(409, RUBRIC_LOCK + (t.status === 'scheduled' ? ' 공개 예정인 과제는 배포를 되돌리면 고칠 수 있습니다.' : ''));
  // 채점을 시작한 뒤 기준을 바꾸면 이미 매긴 점수가 알림 없이 다시 계산된다 (F1 — 검수 2026-11-20)
  if (gradingStarted(t.id)) throw new HttpError(409, '채점이 시작된 과제는 채점 기준을 바꿀 수 없습니다');
  const { rubric, error } = cleanRubric(req.body || {});
  if (error) throw new HttpError(400, error);
  run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rubric), t.id);
  emit('task', { taskId: t.id, status: t.status }, 'instructor');
  res.json(rubric);
});
