// 답안 (submissions 줄) 공통: 화면으로 보내는 모양 · 도/서식 · 전투편성 버전 · 누가 읽고 쓸 수 있는가
import { one, all, run, now, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { progress, stepOutputs } from '../../../shared/mdmp.js';
import { needOf, taskOf } from '../tasks/model.js';
import { ownsTask, secondFor } from '../accounts/scope.js';

export const overlayRow = (o) => ({ id: o.id, layer: o.layer, coa: o.coa, version: o.version, name: o.name, format: o.format || 'svg', strokes: P(o.strokes, []), shapes: P(o.shapes, []), layers: P(o.layers, []), auto: !!o.auto, createdAt: o.created_at });
export const orgRow = (o) => ({ id: o.id, coa: o.coa, version: o.version, units: P(o.units, []), auto: !!o.auto, createdAt: o.created_at });
export const overlaysOf = (sid) => all('SELECT * FROM overlays WHERE submission_id = ? ORDER BY layer, coa, version', sid).map(overlayRow);
export const orgsOf = (sid) => all('SELECT * FROM orgs WHERE submission_id = ? ORDER BY coa, version', sid).map(orgRow);
const minutesOf = (s) => s.submitted_at ? Math.round((Date.parse(s.submitted_at) - Date.parse(s.started_at)) / 60000) : null;
export function subRow(s, opts = {}) {
  const steps = P(s.steps, {});
  const ov = overlaysOf(s.id), og = orgsOf(s.id);
  // opts.need = 부르는 쪽이 이미 구한 요구 산출물 (채점 목록 — 줄마다 과제 설정을 다시 읽지 않게) · 블라인드면 이름 조회도 하지 않는다
  const stu = opts.blind ? null : one('SELECT id, serial, name FROM users WHERE id = ?', s.student_id);
  const req = opts.need || needOf(P(one('SELECT config FROM tasks WHERE id = ?', s.task_id)?.config, {}));
  return {
    id: s.id, taskId: s.task_id, code: s.code, status: s.status, steps, stepTimes: P(s.step_times, {}), history: opts.history ? P(s.history, []) : undefined,
    startedAt: s.started_at, updatedAt: s.updated_at, submittedAt: s.submitted_at, minutes: minutesOf(s),
    // 모범답안도 학생과 같은 칸 · 같은 개수 (사용자 2026-11-12 「점수에 필요없어도 학생 답안과 동일하게」)
    progress: progress(steps, ov, og, req), outputs: stepOutputs(steps, ov, og, req),
    overlays: opts.full ? ov : undefined, orgs: opts.full ? og : undefined,
    student: stu
  };
}
export function ownSub(req) {
  const s = one('SELECT * FROM submissions WHERE id = ?', req.params.id);
  if (!s) throw new HttpError(404, '답안이 없습니다');
  if (req.user.role === 'student' && (s.student_id !== req.user.id || s.is_key)) throw new HttpError(403, '본인 답안만 볼 수 있습니다');
  // 교관: 출제한 과제의 답안 · 2차 채점을 맡은 답안만 (accounts/scope.js) — 모범답안 (답안지) 은 맡은 과제면 읽기만
  if (req.user.role === 'instructor') {
    const t = taskOf(s.task_id);
    if (!ownsTask(t, req.user) && !(s.is_key ? req.method === 'GET' : secondFor(s.id, req.user.id))) throw new HttpError(404, '답안이 없습니다');
  }
  return s;
}
// 모범답안이 바뀌면 그 과제의 제출 답안 AI 판정을 다시 (AI 점검 2026-11-18: 덜 된 모범답안으로 한 번 돈 판정이 「완료」 로 굳어 다시 돌지 않았다)
//   자동 저장이 잦으니 마지막 수정 2분 뒤 한 번 (그 사이 또 바뀌면 다시 2분) · 모범답안을 기다리던 답안도 이때 깨운다 (grading/ai.js aiTick)
export function keyTouched(taskId) {
  const later = new Date(Date.now() + 2 * 60000).toISOString();
  run("UPDATE ai_jobs SET state = 'queued', tries = 0, error = NULL, next_at = ?, updated_at = ? WHERE state != 'running' AND submission_id IN (SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted')", later, now(), taskId);
}
// writing: a student their own answer · an instructor only a task's 답안지 (editable until the results are released)
export const writable = (req) => {
  const s = ownSub(req);
  if (req.user.role === 'instructor') {
    if (!s.is_key) throw new HttpError(403, '학생 답안은 고칠 수 없습니다');
    if (taskOf(s.task_id).status === 'released') throw new HttpError(409, '결과가 공개된 과제의 답안지는 바꿀 수 없습니다');
    keyTouched(s.task_id);
    return s;
  }
  editable(s);
  return s;
};
// 제한시간 (과제 minutes — 학생이 시작한 때부터) 이 지난 작성 중 답안 = 쓴 데까지 자동 제출 (사용자 2026-11-16 「풀이 시간이 지나면 자동 마감 아냐?」)
//   제출 시각 = 제한시간이 끝난 때 · AI 채점 대기열 · 교관 화면 목록에 제출 (알림 없음) · 학생 화면에 「제한시간 끝」 (live timeup)
//   과제 마감 시각 (close_at) 에 남은 작성 중 답안은 전처럼 미제출
const timeUpAt = (s, t) => (s.started_at && Number(t.minutes) > 0 ? Date.parse(s.started_at) + Number(t.minutes) * 60000 : Infinity);
export function autoSubmit(s, t) {
  if (!s || s.is_key || s.status !== 'draft' || !t || t.status !== 'open') return false;
  const end = timeUpAt(s, t);
  if (end > Date.now()) return false;
  const at = new Date(end).toISOString();
  run("UPDATE submissions SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ? AND status = 'draft'", at, now(), s.id);
  run("INSERT OR IGNORE INTO ai_jobs (submission_id, state, created_at, updated_at) VALUES (?, 'queued', ?, ?)", s.id, now(), now());
  emit('submitted', { taskId: s.task_id, submissionId: s.id, code: s.code, auto: true }, 'instructor'); // auto: 교관 화면은 목록만 다시 받고 알림은 띄우지 않는다 (pages/LiveNotice)
  emit('timeup', { taskId: s.task_id, submissionId: s.id }, { user: s.student_id });
  s.status = 'submitted'; s.submitted_at = at;
  return true;
}
// 서버가 15초마다 (index.js) — 화면을 닫아 둔 학생 답안도
export function sweepTimeUp() {
  for (const t of all("SELECT id, status, minutes FROM tasks WHERE status = 'open'"))
    for (const s of all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'draft'", t.id)) autoSubmit(s, t);
}
export const editable = (s) => {
  if (s.status === 'submitted') throw new HttpError(409, '제출한 답안은 고칠 수 없습니다');
  const t = taskOf(s.task_id);
  if (autoSubmit(s, t)) throw new HttpError(409, '제한시간이 끝나 자동 제출했습니다');
  if (t.status !== 'open') throw new HttpError(409, t.status === 'scheduled' ? '아직 공개되지 않은 과제입니다' : '작성 기간이 끝난 과제입니다');
};
//   geo: { layer, coa, name, format:'geo', shapes, layers, auto } — auto (자동 저장) rewrites the current auto version in place;
//   a manual save fixes it as a version (the next edit starts a new one)
export function checkGeo(shapes, layers) {
  const pt = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  if (!Array.isArray(shapes) || shapes.length > 5000 || !Array.isArray(layers) || layers.length > 200) throw new HttpError(400, '도식이 올바르지 않습니다');
  for (const x of shapes) if (!x || typeof x.id !== 'string' || typeof x.type !== 'string' || !Array.isArray(x.points) || !x.points.every(pt)) throw new HttpError(400, '도식 좌표가 올바르지 않습니다');
  if (JSON.stringify(shapes).length > 2000000) throw new HttpError(400, '도식이 너무 큽니다');
}
