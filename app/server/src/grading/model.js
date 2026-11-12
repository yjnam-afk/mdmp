// 채점 (grades 줄) 공통: 1차 · 2차 채점 읽기 · 화면으로 보내는 모양 · 답안 목록의 채점 상태 · 모범답안을 충분히 썼는가
import { one, all, P } from '../db.js';
import { progress } from '../../../shared/mdmp.js';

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
