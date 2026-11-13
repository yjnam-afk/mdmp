// 답안 (submissions 줄) 공통: 화면으로 보내는 모양 · 도/서식 · 전투편성 버전 · 누가 읽고 쓸 수 있는가
import { one, all, P } from '../db.js';
import { HttpError } from '../http.js';
import { progress, stepOutputs } from '../../../shared/mdmp.js';
import { needOf, taskOf } from '../tasks/model.js';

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
  return s;
}
// writing: a student their own answer · an instructor only a task's 답안지 (editable until the results are released)
export const writable = (req) => {
  const s = ownSub(req);
  if (req.user.role === 'instructor') {
    if (!s.is_key) throw new HttpError(403, '학생 답안은 고칠 수 없습니다');
    if (taskOf(s.task_id).status === 'released') throw new HttpError(409, '결과가 공개된 과제의 답안지는 바꿀 수 없습니다');
    return s;
  }
  editable(s);
  return s;
};
export const editable = (s) => {
  if (s.status === 'submitted') throw new HttpError(409, '제출한 답안은 고칠 수 없습니다');
  const t = taskOf(s.task_id);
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
