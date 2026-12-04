// 결과 공개 (교관) · 평가 결과 (학생 — 공개 항목만) · 학습 자료집 읽기 (학생)
//   교관 GET /tasks/:id/release · POST /tasks/:id/release · POST /tasks/:id/unrelease
//   학생 GET /tasks/:id/result · GET /tasks/:id/learn/public
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT, GRADES } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { overlaysOf, orgsOf, subRow } from '../answers/model.js';
import { gradeOf, sampledOf, secondOf, statusOf, rubricOf } from '../grading/model.js';
import { taskRow, taskOf, changed, forStudent, targetStudents, toTask, rubricOut } from './model.js';
import { liveBook, studentHasLearn, myAnswerOf } from '../grading/learn.js';

export const release = express.Router();
const ITEMS = ['grade', 'areas', 'common', 'comment', 'ann', 'learn'];
function releaseState(t) {
  const subs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id);
  const total = targetStudents(t).length; // 대상 지정이 없으면 사용 중인 학생 전원 (비활성 제외)
  // 2차 채점: 교관이 직접 요청한 것만 「2차 필요」 로 센다 — 표본 2차는 남은 수 (sampleLeft) · 차이가 큰 답안 (review) 을 안내만 (grading/model.js 규칙)
  const sampled = sampledOf(t.id), areas = rubricOf(t).areas;
  // 상태는 답안 목록 · 홈 카드와 같은 statusOf 로 센다 — 따로 셌더니 AI 결과만 있는 답안 (교관이 손대지 않음) 이 여기서만 「채점 중」 이었다
  //   (D-02: 답안 목록 미채점 4 · 결과 공개 채점 중 4 — 사용자 2026-11-18 「채점 중. 여기... 지금 맞는거야?」)
  const n = { '완료': 0, '채점 중': 0, '2차 필요': 0, '미채점': 0 };
  let sampleLeft = 0, review = 0;
  for (const s of subs) {
    const g = gradeOf(s.id), g2 = gradeOf(s.id, 'second'), st = statusOf(s, sampled, g, g2);
    n[st]++;
    if (st !== '완료') continue;
    if (sampled.has(s.id) && !g2?.done) sampleLeft++;
    if (g2?.done && secondOf(s, sampled, areas, g, g2).cmp?.review) review++;
  }
  // 학습자료 = 지금 체크한 답안 수 (등록 단계 없음)
  return { total, submitted: subs.length, notSubmitted: total - subs.length, done: n['완료'], grading: n['채점 중'], second: n['2차 필요'], ungraded: n['미채점'], sampleLeft, review, learnCount: liveBook(t).book.length, learnSent: liveBook(t, true).book.length /* 고른 것 (초안) · 학생에게 보낸 것 — 「6건」 인데 학생은 「없음」 이었다 (재검수 2026-11-20) */ };
}
// 아직 안 낸 학생 (진행 중 — 작성 마감 화면, 사용자 2026-11-12 「지금 마감하기 화면은 왜 이렇게 비어 있냐」):
//   대상 학생 (지정이 없으면 사용 중인 학생 전원) 중 제출 안 한 사람 — 작성 중 (산출물 n/m · 마지막 저장) · 시작 안 함
function pendingOf(t) {
  const users = targetStudents(t);
  const subs = new Map(all('SELECT * FROM submissions WHERE task_id = ? AND is_key = 0', t.id).map((s) => [s.student_id, s]));
  return users.filter((u) => subs.get(u.id)?.status !== 'submitted').map((u) => {
    const s = subs.get(u.id);
    if (!s) return { ...u, state: 'none' };
    const p = subRow(s).progress;
    return { ...u, state: 'draft', have: p.reduce((a, x) => a + x.have, 0), req: p.reduce((a, x) => a + x.req, 0), updatedAt: s.updated_at };
  });
}
release.get('/tasks/:id/release', need('instructor'), (req, res) => { const t = taskOf(req.params.id); res.json({ task: taskRow(t, true), state: releaseState(t), pending: t.status === 'open' ? pendingOf(t) : undefined }); });
release.post('/tasks/:id/release', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!['closed', 'released'].includes(t.status)) throw new HttpError(409, '작성을 마감한 뒤에 결과를 공개합니다');
  const b = req.body || {};
  // 공개 항목은 모두 공개 · 비공개 중 하나로 (F5 — 검수 2026-11-20: 빠진 항목을 「공개」 로 보았다)
  if (!b.items || typeof b.items !== 'object' || ITEMS.some((k) => typeof b.items[k] !== 'boolean')) throw new HttpError(400, '공개 항목을 모두 정해 주세요');
  const items = Object.fromEntries(ITEMS.map((k) => [k, b.items[k]]));
  const missing = b.missing === 'wait' ? 'wait' : 'exclude';
  // 공개에서 제외: 지금 1차 채점을 마치지 않은 답안을 적어 둔다 — 그 학생은 「평가 결과 없음」 (나중에 채점해도, 공개 설정을 다시 저장할 때까지)
  //   공개 보류 (wait): 적지 않는다 — 채점을 마치는 대로 결과가 보인다 (사용자 2026-11-12 「공개항목은 학생과 연동 잘 되어 있는거 맞지?」 — 둘이 같게 동작했다)
  const excluded = missing === 'exclude' ? all("SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id).filter((x) => !gradeOf(x.id)?.done).map((x) => x.id) : [];
  run("UPDATE tasks SET status = 'released', release = ?, released_at = COALESCE(released_at, ?) WHERE id = ?", J({ items, missing, excluded }), now(), t.id);
  // 「평가 결과 공개」 알림은 낸 학생에게만 — 안 낸 학생은 목록만 새로 읽는다 (알림을 누르면 「제출한 답안 없음」 이었다 — 점검 2026-11-20 Q-31)
  //   공개 설정만 다시 저장하면 알림 없음
  const moved = t.status !== 'released', tt = one('SELECT id, status, targets, target_classes, created_by FROM tasks WHERE id = ?', t.id);
  const sent = new Set(all("SELECT student_id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id).map((x) => x.student_id));
  changed(t.id, (u) => toTask(tt)(u) && (u.role !== 'student' || sent.has(u.id)), moved);
  if (moved) changed(t.id, (u) => u.role === 'student' && toTask(tt)(u) && !sent.has(u.id), false);
  res.json({ task: taskRow(taskOf(t.id), true), state: releaseState(t) });
});
release.post('/tasks/:id/unrelease', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'released') throw new HttpError(409, '공개된 결과가 없습니다');
  run("UPDATE tasks SET status = 'closed', released_at = NULL WHERE id = ?", t.id);
  changed(t.id, undefined, true);
  res.json({ task: taskRow(taskOf(t.id), true), state: releaseState(t) });
});

// ── 학생 · 평가 결과 (what the release items allow)
release.get('/tasks/:id/result', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'released') throw new HttpError(403, '아직 결과가 공개되지 않았습니다');
  const s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id);
  if (!s || s.status !== 'submitted') throw new HttpError(404, '제출한 답안이 없습니다');
  const rel = P(t.release, {}), items = rel.items || {};
  const rubric = rubricOf(t);
  const excluded = (P(t.release, {}).excluded || []).includes(s.id); // 공개에서 제외된 답안 (위 POST)
  if (!s.result_seen_at) run('UPDATE submissions SET result_seen_at = ? WHERE id = ?', now(), s.id); // 결과를 열어 봄 → 학생 과제 목록의 「새 결과」 꺼짐
  const g = gradeOf(s.id);
  const graded = !excluded && g && g.done;
  const r = graded ? computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas) : null;
  // class distribution of finished grades (for 「내 위치」)
  const totals = all("SELECT s.id FROM submissions s WHERE s.task_id = ? AND s.is_key = 0 AND s.status = 'submitted'", t.id).map((x) => gradeOf(x.id)).filter((x) => x && x.done).map((x) => computeGrade(P(x.scores, {}), P(x.tags, []), rubric.areas).total);
  res.json({
    task: taskRow(t), releasedAt: t.released_at, items,
    graded: !!graded, excluded, missing: P(t.release, {}).missing || 'exclude',
    result: graded && items.grade ? r : null,
    areas: graded && items.areas ? rubric.areas.map((a, i) => { const gi = P(g.scores, {})[i]; return { ...a, grade: gi != null ? GRADES[gi][0] : null, points: gi != null ? GRADES[gi][1] : null }; }) : null,
    tags: graded && items.grade ? P(g.tags, []) : null,
    common: graded && items.common ? P(g.common, {}) : null,
    comment: graded && items.comment ? g.comment : null,
    // 단계별 교관 코멘트 (채점 화면의 필수 칸 — 사용자 2026-11-19 「학생 평가 결과에 교관 코멘트 들어가야 하는거 아냐?」 → 학생에게도) ·
    //   공개 항목 「교관 코멘트」 를 따른다. AI 판정 이견 (item_notes) 은 보내지 않는다 (데이터 수집용)
    areaNotes: graded && items.comment ? rubric.areas.map((a, i) => ({ name: a.name, note: String(P(g.area_notes, {})[i] || '').trim() })).filter((x) => x.note) : null,
    annotations: graded && items.ann ? P(g.annotations, {}) : null,
    stats: items.grade && totals.length ? { n: totals.length, avg: Math.round(totals.reduce((a, x) => a + x, 0) / totals.length), bins: [0, 60, 70, 80, 90].map((lo, i, arr) => totals.filter((x) => x >= lo && x < (arr[i + 1] ?? 101)).length) } : null,
    submission: { id: s.id, code: s.code, submittedAt: s.submitted_at, steps: P(s.steps, {}), overlays: overlaysOf(s.id), orgs: orgsOf(s.id) },
    learn: studentHasLearn(t)
  });
});

// ── 학생 · 학습자료: the registered 자료집 of a released task (공개 범위 학급 공유 이상) — 교관 큐레이션은 grading/learn.js
release.get('/tasks/:id/learn/public', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  // 대상 학생만 (과제 · 결과 조회와 같은 확인 — 코드 점검 2026-11-13: 대상이 아닌 학생도 과제 번호만 알면 자료집을 받았다)
  if (!forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  const items = P(t.release, {}).items || {};
  if (t.status !== 'released' || items.learn === false) throw new HttpError(403, '학습자료가 아직 공개되지 않았습니다');
  // 지금 체크한 답안 그대로 (등록 단계 없음) · 공개 범위 교관용이면 학생에게 없음
  const { book, scope } = liveBook(t, true); // 교관이 보낸 것
  if (!book.length || scope < 1) throw new HttpError(404, '공개된 학습자료가 없습니다');
  const mineRow = one('SELECT id, status FROM submissions WHERE task_id = ? AND student_id = ? AND is_key = 0', t.id, req.user.id), mine = mineRow?.id;
  res.json({ task: { ...taskRow(t), submitted: mineRow?.status === 'submitted' }, registeredAt: t.released_at, scope, book: book.map((x) => ({ ...x, mine: x.id === mine })), me: myAnswerOf(t, req.user.id, items), rubric: rubricOut(t) }); // task.submitted: 머리줄 「평가 결과」 를 보일지 · rubric: 굳힌 표 (pub — 항목 기준 · 평가표 배점) 는 학생에게 싣지 않는다 (검수 2026-12-03)
});
// 학습자료의 답안 하나를 학생 화면 그대로 (읽기 전용 · 이름 가림) — 사용자 2026-11-16 「학습 자료에서는 실제 답안지를 봐야하는거 아녀?」
//   공개된 학습자료에 든 답안만 (위와 같은 확인)
release.get('/tasks/:id/learn/answer/:sub', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  const items = P(t.release, {}).items || {};
  if (t.status !== 'released' || items.learn === false) throw new HttpError(403, '학습자료가 아직 공개되지 않았습니다');
  const { book, scope } = liveBook(t, true); // 교관이 보낸 것
  const sid = Number(req.params.sub);
  if (scope < 1 || !book.length || !book.some((x) => x.id === sid)) throw new HttpError(404, '학습자료에 없는 답안입니다');
  const s = one('SELECT * FROM submissions WHERE id = ? AND task_id = ?', sid, t.id);
  if (!s) throw new HttpError(404, '답안이 없습니다');
  // 왜 학습자료인지 (우수 사례 · 전형적 오류) 와 교관 해설을 답안 화면 위에 보여 준다 (사용자 2026-11-17 「우수 사례이든 전형적 오류이든 설명을 해야 할거 아녀」)
  const bk = book.find((x) => x.id === sid);
  res.json({ task: taskRow(t), submission: { ...subRow(s, { full: true, blind: s.student_id !== req.user.id }), learn: { kind: bk.kind, note: bk.note, points: bk.points || [], mine: s.student_id === req.user.id } } });
});
