// 학습자료 큐레이션 (과제마다 · 교관): 채점이 끝난 답안 후보 + 체크 · 해설 (learn.data) — 학생 학습자료는 지금 체크한 답안 그대로 (liveBook)
//   학생이 읽는 쪽은 tasks/release.js GET /tasks/:id/learn/public
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { computeGrade, RUBRIC_DEFAULT, learnKind, learnPoints, mainCoaOf } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { taskRow, taskOf, toTask, rubricOut } from '../tasks/model.js';
import { overlaysOf } from '../answers/model.js';
import { gradeOf, rubricOf } from './model.js';

export const learn = express.Router();
// 학습자료 후보 = 채점을 마친 제출 답안 (점수순)
function candidatesOf(t) {
  const rubric = rubricOf(t);
  const subs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id);
  return subs.map((s) => ({ s, g: gradeOf(s.id) })).filter(({ g }) => g && g.done).map(({ s, g }) => {
    const tags = P(g.tags, []), scores = P(g.scores, {}), r = computeGrade(scores, tags, rubric.areas);
    // autoPoints = 학습 포인트 기본값 (교관이 학습자료 화면에서 고치기 전): 답안 평가에서 후보로 고를 때 정한 값 · 없으면 채점 결과 (AI 항목 판정 · 공통 지표 · 치명적 오류) 에서
    const autoPoints = P(g.learn_points, null) || learnPoints(t.type, { items: P(g.ai, {})?.items, common: P(g.common, {}), tags }, learnKind(r.total, tags) === 'bad');
    return { id: s.id, code: s.code, score: r.total, grade: r.grade, scores, tags, comment: g.comment, candidate: !!g.candidate, autoPoints, overlays: overlaysOf(s.id), annotations: P(g.annotations, {}), steps: P(s.steps, {}), submittedAt: s.submitted_at, studentId: s.student_id };
  }).sort((a, b) => b.score - a.score);
}
// 학생 학습자료 = 지금 체크한 답안 (등록 단계 없음 — 사용자 2026-11-16 「학생 학습자료로 등록은 뭐냐」 → 「ㅇㅇ」: 체크하면 끝, 결과 공개 뒤 바꾸면 바로 반영)
//   항목: 학습 포인트 · 선정 사유 · 전술임무과업 태그 · 상황 변수 · 해설 · 승인 방책 도/서식 · 자료집 설정 (식별정보 · 코멘트 · 주석)
const KIND_LABEL = { good: '우수 사례', bad: '전형적 오류' };
function layerData(overlays, coa) {
  const m = {};
  for (const o of overlays) {
    if (coa && o.coa !== coa && o.coa !== 'common') continue;
    if (o.format !== 'geo') continue;
    if (!m[o.layer] || o.version > m[o.layer].version || (o.version === m[o.layer].version && o.id > m[o.layer].id)) m[o.layer] = o;
  }
  return Object.fromEntries(Object.entries(m).map(([k, o]) => [k, { shapes: o.shapes || [], layers: o.layers || [], coa: o.coa, version: o.version, name: o.name, id: o.id }]));
}
// 보내기 (사용자 2026-11-16 「이거 저장해서 학생한테 보내는 버튼은 있어야 하지 않나」 · 「학습자료의 교관-학생 연결점을 모르겠어」): 교관이 고르고 쓰는 것은 초안 (data.items · opt · scope),
//   「학생에게 보내기」 를 누르면 그때의 초안이 data.sent = { items, opt, scope, at } 로 굳고 — 학생은 그것만 받는다 (sent = true). 보낸 뒤 고친 것은 다시 보내야 나간다.
//   교관 「학생 화면으로 보기」 는 초안 (보내면 이렇게 보인다). 같은 날 앞서 「등록 단계 없음 — 체크하면 바로」 로 바꿨던 것을 되돌린 것이다: 언제 학생에게 가는지 알 수 없었다
export function liveBook(t, sent = false) {
  const d0 = P(one('SELECT data FROM learn WHERE task_id = ?', t.id)?.data, {});
  const d = sent ? d0.sent || { items: {}, scope: d0.scope, none: true } : d0;
  const items = d.items || {}, opt = Array.isArray(d.opt) && d.opt.length === 3 ? d.opt : [true, true, true];
  // 학생에게 나가는 사례 = 체크했고 (채점 때 「학습자료 후보」 면 처음부터 체크) 교관 해설을 쓴 것 — 해설 없는 사례는 나가지 않는다
  //   (사용자 2026-11-16 「학습 자료는 교관 해설이 추가되어야 학생에게 공개되는거네?」 → 해설 없이도 나가는 것은 「헷갈릴 것 같은데」)
  const noteOf = (c) => String(items[c.id]?.note || '').trim(); // 교관 해설 (없어도 체크한 답안은 나간다 — 2026-11-17)
  const cands = d.none ? [] : candidatesOf(t);
  const book = cands.filter((c) => (items[c.id]?.on ?? c.candidate)).map((c) => {
    const it = items[c.id] || {}, coa = mainCoaOf(c.steps) || '1';
    const x = { id: c.id, code: c.code, score: c.score, grade: c.grade, kind: KIND_LABEL[learnKind(c.score, c.tags)], points: Array.isArray(it.points) ? it.points : c.autoPoints, reason: it.reason || '', tmt: Array.isArray(it.tmt) ? it.tmt : [], vars: it.vars || '', note: noteOf(c), scores: c.scores, tags: c.tags, coa, map: layerData(c.overlays, coa), submittedAt: c.submittedAt };
    if (opt[1]) x.comment = c.comment;
    if (opt[2]) x.annotations = c.annotations;
    if (!opt[0]) x.student = { name: one('SELECT name FROM users WHERE id = ?', c.studentId)?.name || '' };
    return x;
  });
  // 나란히 비교 (사용자 2026-11-17 「학생에게 보여줘야 하는거 아녀?」): 교관이 고른 두 답안 (A · B) 의 방책 지도 · 단계별 등급을 학생 학습자료 맨 위에 —
  //   교관 화면에만 있고 학생에게는 가지 않았다. 교관이 고른 비교는 늘 간다 (켜고 끄는 확인란 없음 — 「교관이 골라서 학생에게는 가야지」) · 둘 다 채점된 답안이고 서로 달라야 한다
  //   여러 쌍 (사용자 2026-11-17 「한개만 나란히 비교냐..?」): 교관이 「비교 담기」 로 담은 쌍 (d.pairs = [[a, b] …]) 이 모두 간다 · 담은 것이 없으면 지금 고른 A · B 한 쌍
  const cmpObj = (c) => { const coa = mainCoaOf(c.steps) || '1'; return { id: c.id, code: c.code, score: c.score, grade: c.grade, kind: KIND_LABEL[learnKind(c.score, c.tags)], scores: c.scores, coa, map: layerData(c.overlays, coa), ...(opt[2] ? { annotations: c.annotations } : {}) }; };
  const pairList = Array.isArray(d.pairs) && d.pairs.length ? d.pairs : [[d.a, d.b]];
  const compares = pairList.map((p) => (Array.isArray(p) ? p.map((id) => cands.find((c) => c.id === id)) : [])).filter((p) => p.length === 2 && p[0] && p[1] && p[0].id !== p[1].id).map((p) => p.map(cmpObj));
  return { book, compares, scope: Number.isInteger(d.scope) ? d.scope : 1, opt };
}
// 학생 학습자료의 「내 답안과 나란히」 (사용자 2026-11-17 「그래. 학생 쪽으로 옮겨」): 이 학생의 채점된 답안 — 방책 지도 · 단계별 등급.
//   공개 항목에서 끈 것은 빼고 준다 (등급 · 총점 / 영역별 등급). 채점되지 않았으면 null
export function myAnswerOf(t, studentId, items = {}) {
  const c = candidatesOf(t).find((x) => x.studentId === studentId);
  if (!c) return null;
  const coa = mainCoaOf(c.steps) || '1';
  return { id: c.id, code: c.code, ...(items.grade === false ? {} : { score: c.score, grade: c.grade }), ...(items.areas === false ? {} : { scores: c.scores }), coa, map: layerData(c.overlays, coa) };
}
// 학생이 지금 이 과제의 학습자료를 볼 수 있는가 (GET /tasks/:id/learn/public 이 200 을 주는 조건 그대로): 결과 공개 · 공개 항목 「학습자료」 켬 ·
//   공개 범위 교관용 아님 · 나가는 사례 하나 이상. 학생 화면의 「학습자료」 단추 (과제 목록 · 평가 결과) 가 이것을 본다 — 없으면 단추도 없다
//   (2026-11-16 연결 점검: 공개 범위가 교관용인데 평가 결과가 「학습자료 있음」 이라 단추를 누르면 「공개된 학습자료가 없습니다」 였다)
export function studentHasLearn(t) {
  if (t.status !== 'released' || (P(t.release, {}).items || {}).learn === false) return false;
  const { book, scope } = liveBook(t, true);
  return scope >= 1 && book.length > 0;
}
// 교관 「학생 화면으로 보기」 — 학생이 받는 것과 같은 값 (지금 체크한 그대로)
learn.get('/tasks/:id/learn/preview', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const { book, compares, scope } = liveBook(t);
  res.json({ task: taskRow(t), registeredAt: t.released_at, scope, book: book.map((x) => ({ ...x, mine: false })), compares, rubric: rubricOut(t) }); // 학생이 받는 것과 같게 — 굳힌 표 (pub) 없이 (검수 2026-12-03)
});
learn.get('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const candidates = candidatesOf(t).map(({ steps, studentId, ...c }) => c);
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  res.json({ task: taskRow(t, true), candidates, data: P(L?.data, {}), registeredAt: L?.registered_at || null });
});
learn.put('/tasks/:id/learn', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const data = req.body?.data;
  if (!data || typeof data !== 'object' || JSON.stringify(data).length > 200000) throw new HttpError(400, '학습자료 정보가 올바르지 않습니다');
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  // 보낸 것 (sent) 은 화면이 보내 온 값이 아니라 서버에 있는 것을 지킨다 — 자동 저장이 덮어쓰지 못하게. 「학생에게 보내기」 (send) 일 때만 지금 초안으로 바꾼다
  const send = !!req.body?.send;
  delete data.sent;
  const was = P(L?.data, {}).sent;
  if (send) data.sent = { items: data.items || {}, opt: data.opt, scope: data.scope, a: data.a, b: data.b, pairs: data.pairs, at: now(), by: req.user.id };
  else if (was) data.sent = was;
  const reg = send || req.body?.register ? now() : null;
  if (L) run('UPDATE learn SET data = ?, updated_at = ?, registered_by = COALESCE(?, registered_by), registered_at = COALESCE(?, registered_at) WHERE task_id = ?', J(data), now(), reg ? req.user.id : null, reg, t.id);
  else run('INSERT INTO learn (task_id, data, updated_at, registered_by, registered_at) VALUES (?, ?, ?, ?, ?)', t.id, J(data), now(), reg ? req.user.id : null, reg);
  // 체크가 곧 학생 학습자료 — 결과 공개한 과제는 바꿀 때마다 학생 화면에 알린다 (등록 단계 없음)
  if (send && t.status === 'released') emit('learn', { taskId: t.id }, toTask(t)); // 학생 화면에 알림은 보냈을 때만
  res.json({ ok: true, registeredAt: one('SELECT registered_at r FROM learn WHERE task_id = ?', t.id).r, sent: data.sent || null });
});

// 서버를 켤 때 (index.js): 「보내기」 가 생기기 전에 결과 공개된 과제는 지금 체크한 것을 보낸 것으로 삼는다 — 학생이 보던 학습자료가 사라지지 않게 (한 번만: sent 가 없을 때)
export function setupLearnSent() {
  for (const L of all('SELECT l.task_id, l.data FROM learn l JOIN tasks t ON t.id = l.task_id WHERE t.status = ?', 'released')) {
    const d = P(L.data, {});
    if (d.sent || !d.items) continue;
    run('UPDATE learn SET data = ? WHERE task_id = ?', J({ ...d, sent: { items: d.items, opt: d.opt, scope: d.scope, a: d.a, b: d.b, pairs: d.pairs, at: now() } }), L.task_id);
  }
}
