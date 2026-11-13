// 채점 (grades 줄) 공통: 1차 · 2차 채점 읽기 · 화면으로 보내는 모양 · 답안 목록의 채점 상태 · 모범답안을 충분히 썼는가
import { one, all, run, now, J, P } from '../db.js';
import { progress, pubSample } from '../../../shared/mdmp.js';

export const gradeOf = (sid, kind = 'first') => one('SELECT * FROM grades WHERE submission_id = ? AND kind = ?', sid, kind);
// ai = the AI 비교 result (grading/ai.js POST /submissions/:id/compare) — instructor screens only; students get their results through tasks/release.js's own picked fields
export const gradeRow = (g) => g && ({ id: g.id, kind: g.kind, graderId: g.grader_id, scores: P(g.scores, {}), common: P(g.common, {}), tags: P(g.tags, []), comment: g.comment, annotations: P(g.annotations, {}), candidate: !!g.candidate, secondReq: !!g.second_req, done: !!g.done, updatedAt: g.updated_at, ai: P(g.ai, null) });
export function statusOf(s) {
  if (s.status !== 'submitted') return '작성 중';
  const g = gradeOf(s.id), g2 = gradeOf(s.id, 'second');
  // AI 채점 결과만 있는 줄은 아직 교관이 손대지 않은 답안이다
  if (!g || (!g.done && !g.comment && !Object.keys(P(g.scores, {})).length && !P(g.tags, []).length)) return '미채점';
  if (g.second_req && !(g2 && g2.done)) return '2차 필요';
  return g.done ? '완료' : '채점 중';
}
export function queueCounts(taskId) {
  const subs = all('SELECT * FROM submissions WHERE task_id = ? AND is_key = 0', taskId);
  const st = subs.map(statusOf);
  // the task's 대상 학생 (none chosen = every student)
  const targets = P(one('SELECT targets FROM tasks WHERE id = ?', taskId)?.targets, []);
  const total = targets.length || one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND active = 1").n; // 대상 지정이 없으면 사용 중인 학생 전원 (비활성 제외)
  return { submitted: subs.filter((s) => s.status === 'submitted').length, total, done: st.filter((x) => x === '완료').length, grading: st.filter((x) => x === '채점 중').length, second: st.filter((x) => x === '2차 필요').length, ungraded: st.filter((x) => x === '미채점').length };
}
// 모범답안을 AI 비교에 쓸 만큼 썼는가 — 필수 산출물 KEY_MIN 개 이상 (전체 33 중 ¼). 조회 때 생기는 빈 답안지 (방책 기본값만) 로 비교해 「완료」 가 찍혔다 (2026-11-11)
export const KEY_MIN = 8;
export const keyHave = (steps, overlays, orgs) => progress(steps || {}, overlays || [], orgs || []).reduce((n, p) => n + p.have, 0);
// 2차 채점 표본 (배포 설정 · 원본 답안 채점 목록 「2차 채점 표본 3건 · 평가자 간 일치도 계산에 사용」): 마감되는 순간 (tasks/model onClosed) 한 번,
//   이 기능 전에 마감된 과제는 채점 목록을 열 때 — 제출 답안 중 표본 수만큼
//   무작위로 골라 1차 채점 줄에 2차 요청 (채점 줄이 없으면 빈 줄을 만든다 — 1차 채점이 그 줄을 이어 쓴다). 고른 답안은 config.sampled.
//   결과를 공개한 과제 (지난 과제) 는 고르지 않는다 — 이미 끝난 채점의 상태가 바뀌지 않게
export function ensureSample(t) {
  const cfg = P(t.config, {});
  if (Array.isArray(cfg.sampled)) return new Set(cfg.sampled);
  if (t.status !== 'closed' || t.released_at) return new Set();
  const n = pubSample(cfg);
  const ids = all("SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id).map((x) => x.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const pick = ids.slice(0, n);
  for (const id of pick) {
    const g = gradeOf(id);
    if (g) run('UPDATE grades SET second_req = 1 WHERE id = ?', g.id);
    else run("INSERT INTO grades (submission_id, grader_id, kind, second_req, updated_at) VALUES (?, ?, 'first', 1, ?)", id, t.created_by || one("SELECT id FROM users WHERE role = 'instructor' ORDER BY id")?.id, now());
  }
  run('UPDATE tasks SET config = ? WHERE id = ?', J({ ...cfg, sampled: pick }), t.id);
  t.config = J({ ...cfg, sampled: pick });
  return new Set(pick);
}
