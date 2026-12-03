// 채점 (grades 줄) 공통: 1차 · 2차 채점 읽기 · 화면으로 보내는 모양 · 답안 목록의 채점 상태 · 모범답안을 충분히 썼는가
import { one, all, run, now, J, P } from '../db.js';
import { progress, pubSample, secondCompare, RUBRIC_DEFAULT } from '../../../shared/mdmp.js';
import { targetStudents } from '../tasks/model.js';
import { HttpError } from '../http.js';
// 과제의 채점 기준 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」): 과제마다 가진 사본 (tasks.rubric) 하나만 읽는다 — 배포할 때 굳힌 것 (rubric.pub · shared freezeRubric).
//   AI 채점 · 교관 채점 · 통계 · 결과 공개 · 학습자료가 모두 이것 하나. 지금의 기본 루브릭 (RUBRIC_DEFAULT) 으로 대신하는 것은 출제 중인 과제 · 값이 비어 있는 옛 줄뿐 —
//   배포한 과제의 루브릭을 읽지 못하면 다른 기준으로 채점하지 않고 멈춘다
export const RUBRIC_LOCK = '배포한 과제의 채점 기준은 바꿀 수 없습니다. 학생에게 문제지를 낸 시점의 기준으로 채점합니다.';
// 배포한 과제 (공개 예정 · 진행 중 · 마감 · 결과 공개) = 채점 기준이 굳은 과제. 출제 중 (draft) 만 고칠 수 있다 — 공개 예정은 「배포 되돌리기」 로 출제 중이 되면 다시 열린다
export const rubricLocked = (t) => !!t && t.status !== 'draft';
export const rubricOf = (t) => {
  const rb = P(t.rubric, null);
  if (rb && Array.isArray(rb.areas)) return rb;
  if (!String(t.rubric || '').trim() || String(t.rubric).trim() === 'null' || t.status === 'draft') return RUBRIC_DEFAULT[t.type] || RUBRIC_DEFAULT.atk;
  throw new HttpError(500, '이 과제의 채점 기준을 읽을 수 없습니다. 관리자에게 알려 주세요');
};

export const gradeOf = (sid, kind = 'first') => one('SELECT * FROM grades WHERE submission_id = ? AND kind = ?', sid, kind);
// 학생이 이미 본 점수 = 결과 공개 · 1차 채점 마침 · 공개에서 제외 안 됨 — 채점 · AI 다시 비교를 잠근다 (점검 2026-11-20 Q-17 · 재검수 「AI 다시 비교」)
export const shownToStudent = (t, sid) => t.status === 'released' && !!gradeOf(sid)?.done && !(P(t.release, {}).excluded || []).includes(sid);
export const RELEASED_LOCK = '결과를 공개한 과제입니다. 고치려면 결과 공개를 취소하세요';
// ai = the AI 비교 result (grading/ai.js POST /submissions/:id/compare) — instructor screens only; students get their results through tasks/release.js's own picked fields
export const gradeRow = (g) => g && ({ id: g.id, kind: g.kind, graderId: g.grader_id, scores: P(g.scores, {}), common: P(g.common, {}), tags: P(g.tags, []), comment: g.comment, areaNotes: P(g.area_notes, {}), itemNotes: P(g.item_notes, {}), annotations: P(g.annotations, {}), candidate: !!g.candidate, learnPoints: P(g.learn_points, null), secondReq: !!g.second_req, secondTo: g.second_to || null, checkedTabs: P(g.checked_tabs, []), done: !!g.done, updatedAt: g.updated_at, ai: P(g.ai, null) });
// 2차 채점 규칙 (사용자 2026-11-15 — 원본 「2차 채점 표본 · 평가자 간 일치도 계산에 사용」 대로 일치도 확인용):
//   · 학생 점수 · 통계 · 내보내기의 최종 등급은 늘 1차 채점 (2차는 비교용으로 따로)
//   · 교관이 직접 켠 「2차 채점 요청」 은 2차가 끝날 때까지 「2차 필요」 (결과 공개 전에 끝낼 일)
//   · 마감 때 자동으로 고른 표본 (config.sampled) 은 막지 않는다 — 1차만 마치면 「완료」, 2차는 남은 일로만 센다 (sampleLeft). 교관이 한 명이면 2차를 할 사람이 없다
//   · 둘 다 마친 답안은 비교 (shared secondCompare) — 차이가 크면 「협의 필요」 (review · 막지 않음, 1차 채점관이 보고 고친다)
const sampledSet = (config) => new Set(P(config, {}).sampled || []);
export const sampledOf = (taskId) => sampledSet(one('SELECT config FROM tasks WHERE id = ?', taskId)?.config);
// 교관이 직접 켠 2차 요청이 아직 안 끝났다 (표본은 막지 않는다) — 상태 · 결과 공개 · 내보내기가 같은 규칙
export const secondBlocks = (g, g2, sampled) => !!g?.second_req && !sampled && !g2?.done;
// g · g2: 이미 읽은 1차 · 2차 채점 줄 (목록에서 한 번에 읽어 넘긴다 — 없으면 여기서 읽는다)
export function statusOf(s, sampled = sampledOf(s.task_id), g = gradeOf(s.id), g2 = gradeOf(s.id, 'second')) {
  if (s.status !== 'submitted') return '작성 중';
  // AI 채점 결과만 있는 줄은 아직 교관이 손대지 않은 답안이다
  if (!g || (!g.done && !g.comment && !Object.keys(P(g.scores, {})).length && !P(g.tags, []).length)) return '미채점';
  if (secondBlocks(g, g2, sampled.has(s.id))) return '2차 필요';
  return g.done ? '완료' : '채점 중';
}
// 답안의 2차 채점 상태: state = null (2차 대상 아님) · 'wait' (2차 남음) · 'done' · cmp = 둘 다 마쳤을 때 비교 (secondCompare)
export function secondOf(s, sampled, areas, g = gradeOf(s.id), g2 = gradeOf(s.id, 'second')) {
  const asked = !!(g && g.second_req) || sampled.has(s.id);
  if (!asked && !(g2 && g2.done)) return { state: null, cmp: null };
  if (!(g2 && g2.done)) return { state: 'wait', cmp: null };
  return { state: 'done', cmp: g && g.done ? secondCompare({ scores: P(g.scores, {}), tags: P(g.tags, []) }, { scores: P(g2.scores, {}), tags: P(g2.tags, []) }, areas) : null };
}
export function queueCounts(taskId) {
  const subs = all('SELECT * FROM submissions WHERE task_id = ? AND is_key = 0', taskId);
  const tk = one('SELECT type, rubric, config, targets, target_classes FROM tasks WHERE id = ?', taskId) || {};
  const sampled = sampledSet(tk.config), areas = rubricOf(tk).areas;
  // 채점 줄은 과제 하나에 한 번 읽는다 (답안마다 1차 · 2차를 여러 번 읽었다 — 과제 목록 · 채점 목록이 자주 부른다)
  const gs = { first: new Map(), second: new Map() };
  for (const g of all('SELECT g.* FROM grades g JOIN submissions s ON s.id = g.submission_id WHERE s.task_id = ? AND s.is_key = 0', taskId)) gs[g.kind]?.set(g.submission_id, g);
  const g1 = (s) => gs.first.get(s.id), g2 = (s) => gs.second.get(s.id);
  const st = subs.map((s) => statusOf(s, sampled, g1(s), g2(s)));
  const sec = subs.filter((s) => s.status === 'submitted').map((s) => secondOf(s, sampled, areas, g1(s), g2(s)));
  // the task's 대상 학생 (none chosen = every student)
  const total = targetStudents(tk).length; // 대상 지정이 없으면 사용 중인 학생 전원 (비활성 제외)
  return { submitted: subs.filter((s) => s.status === 'submitted').length, total, done: st.filter((x) => x === '완료').length, grading: st.filter((x) => x === '채점 중').length, second: st.filter((x) => x === '2차 필요').length, ungraded: st.filter((x) => x === '미채점').length,
    // 표본 2차가 남은 수 (막지 않음 — 안내만) · 1차 · 2차 차이가 커 협의가 필요한 수
    sampleLeft: subs.filter((s, i) => s.status === 'submitted' && sampled.has(s.id) && st[i] === '완료' && !g2(s)?.done).length, review: sec.filter((x) => x.cmp?.review).length,
    // 그중 2차 교관을 아직 맡기지 않은 표본 (마감 때 자동으로 골라 맡길 교관이 비어 있다 — 감사 2026-11-23 A6)
    sampleNoGrader: subs.filter((s) => s.status === 'submitted' && sampled.has(s.id) && !g2(s)?.done && !g1(s)?.second_to).length };
}
// 모범답안을 AI 비교에 쓸 만큼 썼는가 — 필수 산출물 KEY_MIN 개 이상 (전체 33 중 ¼). 조회 때 생기는 빈 답안지 (방책 기본값만) 로 비교해 「완료」 가 찍혔다 (2026-11-11)
export const KEY_MIN = 8;
export const keyHave = (steps, overlays, orgs) => progress(steps || {}, overlays || [], orgs || []).reduce((n, p) => n + p.have, 0);
// 2차 채점 표본 (배포 설정 · 원본 답안 채점 목록 「2차 채점 표본 3건 · 평가자 간 일치도 계산에 사용」): 마감되는 순간에만 고른다 (pick — tasks/model
//   onClosed) — 제출 답안 중 표본 수만큼 무작위로 골라 1차 채점 줄에 2차 요청 (채점 줄이 없으면 빈 줄을 만든다 — 1차 채점이 그 줄을 이어 쓴다). 고른 답안은 config.sampled.
//   조회 (채점 목록 · 답안) 는 읽기만 — 이 기능 전에 마감된 과제 · 결과 공개를 되돌린 과제의 끝난 채점이 「2차 필요」 로 바뀌지 않게.
//   마감을 연장했다가 다시 마감할 때, 지난번에 고를 답안이 없었으면 (빈 표본) 그때 다시 고른다
export function ensureSample(t, pick = false) {
  const cfg = P(t.config, {});
  if (Array.isArray(cfg.sampled) && (cfg.sampled.length || !pick)) return new Set(cfg.sampled);
  if (!pick || t.status !== 'closed' || t.released_at) return new Set();
  const n = pubSample(cfg);
  const ids = all("SELECT id FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id).map((x) => x.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const chosen = ids.slice(0, n);
  for (const id of chosen) {
    const g = gradeOf(id);
    if (g) run('UPDATE grades SET second_req = 1 WHERE id = ?', g.id);
    else run("INSERT INTO grades (submission_id, grader_id, kind, second_req, updated_at) VALUES (?, ?, 'first', 1, ?)", id, t.created_by || one("SELECT id FROM users WHERE role = 'instructor' ORDER BY id")?.id, now());
  }
  run('UPDATE tasks SET config = ? WHERE id = ?', J({ ...cfg, sampled: chosen }), t.id);
  t.config = J({ ...cfg, sampled: chosen });
  return new Set(chosen);
}
