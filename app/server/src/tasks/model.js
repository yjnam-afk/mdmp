// 과제 (tasks 줄) 공통: 화면으로 보내는 모양 · 시각에 따른 상태 · 학생에게 보이는지 · 바뀌었음 알림
import { one, all, run, now, P } from '../db.js';
import { emit } from '../live.js';
import { ensureSample } from '../grading/model.js';
import { HttpError } from '../http.js';
import { canSee, ownsTask, secondInTask } from '../accounts/scope.js';
import { RUBRIC_DEFAULT, pubOpt } from '../../../shared/mdmp.js';

export const needOf = (c) => ({ outputs: null, // 요구 산출물은 모두 (고르는 기능 없앰 — 교관 2026-11-01 「없애」 · 옛 과제의 config.outputs 는 무시)
  // 적 방책 (0번): 예전 출제 화면은 끌 수만 있었다 (교관 제공이라 늘 false 로 저장) — 교관이 새로 고른 적 (enemyLayer) 이 없으면 요구로 본다
  layers: Array.isArray(c.layers) ? c.layers.map((x, i) => (i === 0 && !c.enemyLayer ? true : x !== false)) : null });
// full = instructor view: adds 교관 전용 메모 · 출제 설정 · 답안지 정보 (never sent to students)
// 채점이 시작된 과제 (F1 — 검수 2026-11-20): 1차 채점에 교관이 무엇이든 남겼으면 (점수 · 마침 · 코멘트 · 단계 코멘트) — 채점 기준을 잠근다.
//   AI 비교만 저장된 줄 (grades.ai — 교관이 손대기 전) 은 채점으로 보지 않는다
export const gradingStarted = (taskId) => !!one(`SELECT 1 x FROM grades g JOIN submissions s ON s.id = g.submission_id WHERE s.task_id = ? AND s.is_key = 0 AND g.kind = 'first'
  AND (g.done = 1 OR COALESCE(g.scores, '{}') NOT IN ('{}', 'null', '') OR TRIM(COALESCE(g.comment, '')) != '' OR COALESCE(g.area_notes, '{}') NOT IN ('{}', 'null', '')) LIMIT 1`, taskId);
// 화면으로 보내는 루브릭: 과제의 사본 그대로 · 배포할 때 굳힌 것 (pub) 은 시각과 항목 가중치만 (항목 종류 표 · 평가표 줄은 서버 AI 채점만 쓴다 — 과제 목록마다 싣기엔 크다)
//   학생에게 가는 루브릭 (full 아님) 에는 굳힌 것을 아예 싣지 않는다 — 항목 가중치 (어느 항목이 핵심인지 · 0 인지) · 항목 판정 기준 · 평가표의 배점 · 감점 규칙이 학생 응답에 실려 나갔다 (검수 2026-12-03). 학생 화면은 영역만 쓴다
export const rubricOut = (t, full = false) => { const rb = P(t.rubric, null) || RUBRIC_DEFAULT[t.type]; if (!rb?.pub) return rb; const { pub, ...rest } = rb; return full ? { ...rest, pub: { at: pub.at, itemW: pub.itemW, ...(pub.score ? { score: pub.score } : {}), ...(pub.late ? { late: true } : {}) } } : rest; };
// 학생에게 가는 문제지 자료 (brief): 교관이 「문제지에 넣기」 하지 않은 IPB 탭의 내용은 싣지 않는다 — 전에는 화면에서만 숨겨 과제 자료에는 그대로 내려갔다 (인수인계 2026-12-03 「서버에서 걸러야 한다」).
//   켠 탭도 교관만 쓰는 것 (지운 자동 행 목록 · 고친 칸 표시) 은 뺀다. 작전지역 · 적 상황 (내용이 brief.ipb 밖에 있는 탭) 은 켜고 끔만 그대로 간다. 히트맵 그림 · 접근로 도형은 그 경로가 따로 막는다 (map/terrain.js · map/avenues.js)
const IPB_DEFAULT_ON = new Set(['area', 'enemy']); // web pages/problem/IpbTabs.jsx ipbOn 과 같은 규칙
const noEd = (r) => { if (!r || typeof r !== 'object') return r; const { ed, ...x } = r; return x; };
export function studentBrief(brief) {
  const ipb = brief?.ipb;
  if (!ipb || typeof ipb !== 'object') return brief || {};
  const out = {};
  for (const [k, v] of Object.entries(ipb)) {
    if (!v || typeof v !== 'object') continue;
    const on = v.on == null ? IPB_DEFAULT_ON.has(k) : !!v.on;
    if (!on) { out[k] = { on: false }; continue; }
    if (k !== 'terrain') { out[k] = v; continue; }
    const { ktGone, tb, av, kt, ...rest } = v, t2 = { ...rest };
    // 표로 옮긴 뒤 화면에서 숨기는 옛 메모 원문 (obs · cover · obst · key · avenue · sum) 은 싣지 않는다 — 교관이 표에서 지운 행의 글이 화면에 안 보이는 채로 학생에게 내려갔다 (검수 2026-12-03). 못 옮긴 서술은 tb.ord 에 따로 있다
    if (tb && typeof tb === 'object' && tb.mig) for (const f of ['obs', 'cover', 'obst', 'key', 'avenue', 'sum']) delete t2[f];
    if (Array.isArray(kt)) t2.kt = kt.map(noEd);
    if (tb && typeof tb === 'object') t2.tb = Object.fromEntries(Object.entries(tb).filter(([x]) => x !== 'ai' && x !== 'mig').map(([x, y]) => [x, y && Array.isArray(y.rows) ? { rows: y.rows.map(noEd) } : x === 'S' && y && typeof y === 'object' ? Object.fromEntries(Object.entries(y).map(([a, b]) => [a, noEd(b)])) : x === 'concl' ? noEd(y) : y]));
    if (av && typeof av === 'object') { const { gone, ned, ...a2 } = av; t2.av = { ...a2, rows: (Array.isArray(av.rows) ? av.rows : []).map(noEd) }; }
    out[k] = t2;
  }
  return { ...brief, ipb: out };
}
export const taskRow = (t, full = false) => t && ({
  id: t.id, code: t.code, title: t.title, type: t.type, school: t.school, unit: t.unit, minutes: t.minutes,
  scenario: t.scenario, hqOrderNo: t.hq_order_no, area: t.area, hqOrder: t.hq_order, enemyInfo: t.enemy_info, currentEval: t.current_eval,
  rubric: rubricOut(t, full), openAt: t.open_at,
  status: t.status, closeAt: t.close_at, targets: P(t.targets, []), targetClasses: P(t.target_classes, []), release: P(t.release, {}), releasedAt: t.released_at,
  hq: t.hq_meta ? { ...P(t.hq_meta, {}), show: P(t.hq_show, []) } : null,
  brief: full ? P(t.brief, {}) : studentBrief(P(t.brief, {})),
  // 요구 산출물 · 요구 도/서식 (what the steps count) — the one part of the 출제 설정 students get
  need: needOf(P(t.config, {})),
  ...(full ? { gradingStarted: gradingStarted(t.id), rubricLocked: t.status !== 'draft', // 배포한 과제 = 채점 기준이 굳음 (grading/model.js rubricLocked 와 같은 규칙 · 사용자 2026-12-03)
     targetClassNames: P(t.target_classes, []).map((id) => one('SELECT name FROM classes WHERE id = ?', id)?.name).filter(Boolean), key: t.key_meta ? P(t.key_meta, {}) : null, note: t.inst_note || '', config: P(t.config, {}) } : {})
});
// 학생에게 보내는 과제 줄: 공개 예정이면서 사전 열람이 아니면 문제지 내용 (상급부대 명령 · 적 상황 · 작전지역 · 핵심 항목) 은 빼고 · preview = 미리 볼 수 있음
export const studentTaskRow = (t) => {
  const r = taskRow(t);
  if (t.status !== 'scheduled') return r;
  if (canPreview(t)) return { ...r, preview: true };
  return { ...r, hqOrder: '', enemyInfo: '', area: '', currentEval: '', scenario: '', hq: null, brief: {}, preview: false };
};
// time-driven status: 공개 예정 → 진행 중 at open_at, 진행 중 → 마감 at close_at
export function syncStatus(t) {
  if (!t) return t;
  const n = now();
  let st = t.status;
  if (st === 'scheduled' && t.open_at && t.open_at <= n) st = 'open';
  if (st === 'open' && t.close_at && t.close_at <= n) st = 'closed';
  if (st !== t.status) { run('UPDATE tasks SET status = ? WHERE id = ?', st, t.id); t.status = st; if (st === 'closed') onClosed(t); emit('task', { taskId: t.id, status: st, moved: true }, toTask(t)); }
  return t;
}
// 마감된 순간 한 번: 2차 채점 표본 고르기 (배포 설정) — 마감 시각이 지나서 (위) · 「지금 마감하기」 (author close)
export const onClosed = (t) => ensureSample(t, true);
// 과제 읽기 = 볼 수 있는지 확인 (accounts/scope.js — 교관은 출제한 과제 · 맡은 2차 채점만, 다른 교관의 과제는 없는 과제로)
export const taskOf = (id) => { const t = taskRaw(id); if (!canSee(t)) throw new HttpError(404, '과제가 없습니다'); return t; };
// 확인 없이 (시나리오 보관함에서 상급부대 명령 가져오기처럼 교관끼리 같이 쓰는 것 · 배경 작업)
export const taskRaw = (id) => { const t = syncStatus(one('SELECT * FROM tasks WHERE id = ?', id)); if (!t) throw new HttpError(404, '과제가 없습니다'); return t; };

export const STUDENT_VISIBLE = ['scheduled', 'open', 'closed', 'released'];
// 학생에게 보이는 과제: 공개된 것 중 대상이면 (대상 지정이 없으면 모두)
// 대상 (사용자 2026-11-19 반): 반 지정 (target_classes — 그 반 학생 · 나중에 반에 들어온 학생도) · 학생 지정 (targets) · 둘 다 비면 전체
export const inTargets = (t, uid) => {
  const ids = P(t.targets, []), cls = P(t.target_classes, []);
  if (!ids.length && !cls.length) return true;
  if (ids.includes(uid)) return true;
  if (!cls.length) return false;
  const c = one('SELECT class_id FROM users WHERE id = ?', uid)?.class_id;
  return c != null && cls.includes(c);
};
// 대상 학생 (사용 중인 학생만) — 수 · 미제출 명단이 쓴다
export const targetStudents = (t) => all("SELECT id, serial, name, class_id FROM users WHERE role = 'student' AND active = 1 ORDER BY serial").filter((u) => inTargets(t, u.id));
export const forStudent = (t, uid) => STUDENT_VISIBLE.includes(t.status) && inTargets(t, uid);
// 실시간 알림 받는 사람: 출제 교관 (+ 2차 채점을 맡은 교관) + 이 과제 대상 학생 (대상이 아닌 학생에게 「새 과제 공개」 가 떴다 ·
//   교관 모두에게 가던 것 — 사용자 2026-11-19 「출제한 교관만 봐야」)
export const toOwner = (t) => (u) => u.role === 'instructor' && (ownsTask(t, u) || secondInTask(t.id, u.id));
export const toTask = (t) => (u) => (u.role === 'student' ? forStudent(t, u.id) : toOwner(t)(u));
// 학생이 상급부대 계획 (명령서 · 별지 그림) 을 읽을 수 있는가 — 공개 예정인 과제는 아직
// 사전 열람 허용 (배포 설정) 이면 공개 예정 과제도 문제지는 읽을 수 있다 (작성은 공개 뒤 — answers 가 막는다)
export const canPreview = (t) => t.status === 'scheduled' && pubOpt(P(t.config, {}), 1);
export const canReadOrder = (t, uid) => forStudent(t, uid) && (t.status !== 'scheduled' || canPreview(t));
// 출제 중 · 공개 예정 (학생이 아직 쓰지 않음): 시나리오 · 상급부대 계획을 바꿀 수 있다
export const isBeforeOpen = (t) => ['draft', 'scheduled'].includes(t.status);

// 과제가 바뀌었음을 열린 화면에 알린다 (live 'task')
//   moved = 상태가 바뀜 (공개 · 마감 · 결과 공개) — 학생 알림은 이때만 (고치기만 했는데 「새 과제 공개」 가 다시 떴다)
export const changed = (id, to, moved = false) => { const t = one('SELECT id, status, targets, target_classes, created_by FROM tasks WHERE id = ?', id); emit('task', { taskId: id, status: t?.status || 'deleted', moved }, to || (t ? toTask(t) : 'all')); };
// 출제 중인 과제는 출제 교관 화면에만
export const changedTask = (t) => changed(t.id, t.status === 'draft' ? toOwner(t) : undefined);
