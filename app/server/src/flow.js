// Screens added around the prototypes so the app flows end to end:
//   교관 · 과제 출제   POST /tasks · PUT /tasks/:id · POST /tasks/:id/publish · POST /tasks/:id/close · DELETE /tasks/:id (draft)
//   교관 · 결과 공개   GET /tasks/:id/release · POST /tasks/:id/release · POST /tasks/:id/unrelease
//   학생 · 평가 결과   GET /tasks/:id/result
//   질문 · 답변        GET/POST /tasks/:id/questions · PUT /questions/:id
//   학생 · 학습자료    GET /tasks/:id/learn/public
//   상급부대 계획      PUT/DELETE /tasks/:id/hq (oplan-bundle JSON) · PUT /tasks/:id/hq/show · GET /tasks/:id/hq
import express from 'express';
import { idKey, idOk, ID_ERR } from '../../shared/account.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { one, all, run, now, J, P, DATA_DIR } from './db.js';
import { HttpError, taskOf, taskRow, syncStatus, STUDENT_VISIBLE, need, overlaysOf, orgsOf, gradeOf, gradeRow, defaultRubric, hashPw, INIT_PW } from './api.js';
import { computeGrade, RUBRIC_DEFAULT, GRADES, progress } from '../../shared/mdmp.js';
// 모범답안을 AI 비교에 쓸 만큼 썼는가 — 필수 산출물 KEY_MIN 개 이상 (전체 33 중 ¼). 조회 때 생기는 빈 답안지 (방책 기본값만) 로 비교해 「완료」 가 찍혔다 (2026-11-11)
export const KEY_MIN = 8;
export const keyHave = (steps, overlays, orgs) => progress(steps || {}, overlays || [], orgs || []).reduce((n, p) => n + p.have, 0);
import { emit } from './live.js';
import { orderGeo, enemyFromDrawing, enemySheetsOf } from './orderGeo.js';
import { readFigures, figureEnabled, aoiOf } from './figureRead.js';
import { compareAnswer, compareEnabled } from './compare.js';
import { libraryFor, libraryDrawing } from './library.js';
const changed = (id, to = 'all') => { const t = one('SELECT id, status FROM tasks WHERE id = ?', id); emit('task', { taskId: id, status: t?.status || 'deleted' }, to); };

export const flow = express.Router();

// ── 과제 출제
const TEXT = { title: 80, scenario: 120, unit: 60, hqOrderNo: 60, area: 80, hqOrder: 20000, enemyInfo: 20000, currentEval: 20000 };
const SEED_NO = /^\[연대\]\s*작전명령\s*제\s*\d*\s*호$/; // seed.js 의 예시 명령 번호
const COLS = { title: 'title', scenario: 'scenario', unit: 'unit', hqOrderNo: 'hq_order_no', area: 'area', hqOrder: 'hq_order', enemyInfo: 'enemy_info', currentEval: 'current_eval' };
function taskFields(b, t) {
  const out = {};
  for (const [k, max] of Object.entries(TEXT)) if (b[k] !== undefined) {
    const v = String(b[k] ?? '').trim();
    if (v.length > max) throw new HttpError(400, `${k} 입력이 너무 깁니다`);
    out[COLS[k]] = v;
  }
  if (b.type !== undefined) {
    if (!['atk', 'def'].includes(b.type)) throw new HttpError(400, '작전 유형은 공격 또는 방어입니다');
    if (t && t.type !== b.type && one('SELECT id FROM submissions WHERE task_id = ? AND is_key = 0', t.id)) throw new HttpError(409, '답안이 있는 과제는 작전 유형을 바꿀 수 없습니다');
    out.type = b.type;
  }
  if (b.minutes !== undefined) {
    const m = Number(b.minutes);
    if (!Number.isInteger(m) || m < 30 || m > 1440) throw new HttpError(400, '제한시간은 30분 ~ 24시간입니다');
    out.minutes = m;
  }
  if (b.targets !== undefined) {
    if (!Array.isArray(b.targets) || b.targets.some((x) => !Number.isInteger(x))) throw new HttpError(400, '대상 학생이 올바르지 않습니다');
    const ok = new Set(all("SELECT id FROM users WHERE role = 'student' AND active = 1").map((u) => u.id));
    out.targets = J(b.targets.filter((x) => ok.has(x)));
  }
  return out;
}
const nextCode = (type) => {
  const used = new Set(all('SELECT code FROM tasks').map((x) => x.code));
  for (let i = 1; ; i++) { const c = (type === 'def' ? 'D-' : 'A-') + String(i).padStart(2, '0'); if (!used.has(c)) return c; }
};
flow.post('/tasks', need('instructor'), (req, res) => {
  const b = req.body || {};
  const type = b.type === 'def' ? 'def' : 'atk';
  const f = taskFields({ ...b, type }, null);
  const r = run(`INSERT INTO tasks (code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, status, targets, created_by, created_at)
    VALUES (?, ?, ?, '보병학교', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
  nextCode(type), f.title || (type === 'def' ? '대대 방어 작전명령' : '대대 공격 작전명령'), type, f.unit || '보병대대(증강)', f.minutes || 180,
  f.scenario || '', f.hq_order_no || '', f.area || '', f.hq_order || '', f.enemy_info || '', f.current_eval || '', J(defaultRubric(type)), f.targets || '[]', req.user.id, now());
  changed(r.lastInsertRowid, 'instructor');
  res.json(taskRow(taskOf(r.lastInsertRowid), true));
});
flow.put('/tasks/:id', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const b = req.body || {};
  // once students write, the scenario is fixed; only the deadline / limit / targets can change
  const live = !['draft', 'scheduled'].includes(t.status);
  const f = taskFields(live ? { minutes: b.minutes, targets: b.targets } : b, t);
  // 교관 전용 메모 and the 출제 settings — instructor-only, editable at any time
  if (b.note !== undefined) f.inst_note = String(b.note ?? '').slice(0, 5000);
  // 문제지 핵심 항목 — students read them, so they are fixed once the task is open like the rest of the scenario
  let oursChanged = false;
  if (b.brief !== undefined && !live) {
    if (!b.brief || typeof b.brief !== 'object') throw new HttpError(400, '문제지 항목이 올바르지 않습니다');
    const o = { ...P(t.brief, {}) };
    for (const k of BRIEF_KEYS) if (b.brief[k] !== undefined) o[k] = String(b.brief[k] ?? '').slice(0, 8000);
    // 적 상황 투명도: the sheets the instructor marked (ids) — students see them under 적 상황 · 정보
    // 적 편제 (적 상황 편집 — 표에서 고친 것): [{ unit, echelon, count, note, depth, source }]
    if (b.brief.enemyOob !== undefined) o.enemyOob = (Array.isArray(b.brief.enemyOob) ? b.brief.enemyOob : []).slice(0, 80).map((u) => ({ unit: String(u?.unit ?? '').slice(0, 60), echelon: String(u?.echelon ?? '').slice(0, 6),
      count: Math.max(1, Math.min(99, Number(u?.count) || 1)), note: String(u?.note ?? '').slice(0, 120), depth: Math.max(0, Math.min(4, Number(u?.depth) || 0)), ...(u?.source === 'doctrine' ? { source: 'doctrine' } : {}) })).filter((u) => u.unit.trim());
    // 책임지역 구역 깊이 (작전지역 분석 — aetem zone_depths): { security_depth_km, mba_depth_km, forward_limit_km } (빈 값 = 기본 계산)
    // 운용자 작전지역 · 관심지역 (전술 지도에서 정점을 끌어 고친 것 — aetem 작전지역 편집 · 관심지역 편집): [[lng, lat]…] | null (자동 계산으로)
    for (const k of ['aoManual', 'aoiManual']) if (b.brief[k] !== undefined) {
      const r = b.brief[k];
      if (r === null || (Array.isArray(r) && r.length >= 3 && r.length <= 600 && r.every(okLL))) o[k] = r; else throw new HttpError(400, '작전지역 모양이 올바르지 않습니다');
    }
    if (b.brief.zoneDepths !== undefined) o.zoneDepths = Object.fromEntries(DEPTH_KEYS.map((k) => [k, Number(b.brief.zoneDepths?.[k])]).filter(([, v]) => Number.isFinite(v) && v > 0 && v < 50));
    if (b.brief.enemySheets !== undefined) o.enemySheets = Array.isArray(b.brief.enemySheets) ? b.brief.enemySheets.map(String).slice(0, 100) : null;
    // 3. 실시 · 예하부대 과업: [{ unit, text }] · 우리 부대 = oursUnit (one of them) — ours keeps that unit's 과업 text
    if (b.brief.units !== undefined) o.units = (Array.isArray(b.brief.units) ? b.brief.units : []).slice(0, 40).map((u) => ({ unit: String(u?.unit ?? '').slice(0, 80), text: String(u?.text ?? '').slice(0, 8000) }));
    if (Array.isArray(o.units) && o.units.length) { const u = o.units.find((x) => x.unit && x.unit === o.oursUnit); o.ours = u ? u.text : ''; }
    f.brief = J(o);
    const wb = P(t.brief, {});
    oursChanged = o.oursUnit !== wb.oursUnit || o.aoiKm !== wb.aoiKm || ['zoneDepths', 'aoManual', 'aoiManual'].some((k) => JSON.stringify(o[k] || null) !== JSON.stringify(wb[k] || null));
  }
  if (b.config !== undefined) { if (!b.config || typeof b.config !== 'object' || JSON.stringify(b.config).length > 20000) throw new HttpError(400, '출제 설정이 올바르지 않습니다');
    // 요구 산출물 · 도/서식 = what students' steps count: fixed once they write
    const was = P(t.config, {});
    f.config = J(live ? { ...b.config, outputs: was.outputs, layers: was.layers } : b.config);
  }
  if (b.type && !live && b.type !== t.type) f.rubric = J(defaultRubric(b.type === 'def' ? 'def' : 'atk'));
  if (b.closeAt !== undefined) {
    if (b.closeAt !== null && Number.isNaN(Date.parse(b.closeAt))) throw new HttpError(400, '마감 시각이 올바르지 않습니다');
    f.close_at = b.closeAt;
    if (t.status === 'closed' && b.closeAt && b.closeAt > now()) f.status = 'open'; // 마감 연장
  }
  const keys = Object.keys(f);
  if (keys.length) { run(`UPDATE tasks SET ${keys.map((k) => k + ' = ?').join(', ')} WHERE id = ?`, ...keys.map((k) => f[k]), t.id); changed(t.id, t.status === 'draft' ? 'instructor' : 'all'); }
  // 우리 부대가 바뀌면 작전지역 · 관심지역도 그 대대 구역으로
  if (oursChanged) drawArea(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// check list shown by 과제 출제 before 배포
export function authorChecks(t) {
  return [
    // 훈련 시나리오명은 배포를 막지 않는다 (과제명이 있으면 됨 — 2026-10-28)
    ['과제명', !!t.title.trim()], ['작전 부대', !!t.unit.trim()],
    ['상급부대 계획 · 명령 번호', !!t.hq_order_no.trim()], ['작전 지역', !!t.area.trim()],
    ['상급부대 임무', !!String(P(t.brief, {}).mission || '').trim() || t.hq_order.trim().length >= 20], ['적 상황', !!String(P(t.brief, {}).enemy || '').trim() || !!t.hq_bundle || t.enemy_info.trim().length >= 10],
    // with an imported order the student's unit must be picked from its 예하부대 과업
    ...(P(t.brief, {}).units?.length ? [['우리 부대 (예하부대 과업)', P(t.brief, {}).units.some((u) => u.unit && u.unit === P(t.brief, {}).oursUnit)]] : []),
    ['제한시간', t.minutes >= 30]
  ].map(([name, ok]) => ({ name, ok }));
}
flow.get('/tasks/:id/checks', need('instructor'), (req, res) => res.json(authorChecks(taskOf(req.params.id))));
flow.post('/tasks/:id/publish', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!['draft', 'scheduled'].includes(t.status)) throw new HttpError(409, '이미 공개된 과제입니다');
  const miss = authorChecks(t).filter((c) => !c.ok).map((c) => c.name);
  if (miss.length) throw new HttpError(400, '입력하지 않은 항목이 있습니다: ' + miss.join(', '));
  const b = req.body || {};
  const openAt = b.openAt ? new Date(b.openAt).toISOString() : now();
  const closeAt = b.closeAt ? new Date(b.closeAt).toISOString() : null;
  if (Number.isNaN(Date.parse(openAt)) || (closeAt && (Number.isNaN(Date.parse(closeAt)) || closeAt <= openAt))) throw new HttpError(400, '공개 · 마감 시각을 확인하세요 (마감은 공개 뒤)');
  run('UPDATE tasks SET status = ?, open_at = ?, close_at = ? WHERE id = ?', openAt <= now() ? 'open' : 'scheduled', openAt, closeAt, t.id);
  changed(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
flow.post('/tasks/:id/unpublish', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'scheduled') throw new HttpError(409, '공개 예정인 과제만 되돌릴 수 있습니다');
  run("UPDATE tasks SET status = 'draft' WHERE id = ?", t.id);
  changed(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
flow.post('/tasks/:id/close', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'open') throw new HttpError(409, '진행 중인 과제만 마감합니다');
  run("UPDATE tasks SET status = 'closed', close_at = ? WHERE id = ?", now(), t.id);
  changed(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// 지우기: 결과 공개 전 (출제 중 · 공개 예정 · 진행 중 · 마감)이면 — 학생 답안 · 채점 · 질문 · 교관의 답안지 · 별지 그림도 같이 (화면이
// 몇 건인지 묻고 지운다). 결과가 공개된 과제는 학생 기록이라 지우지 않는다
flow.delete('/tasks/:id', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  // 학생에게 열린 과제 (진행 중 · 마감 · 결과 공개) 는 지우지 않는다 — 학생 답안 · 질문 · 채점이 기록으로 남아야 한다 (사용자 2026-11-11 「이미 진행 중인 과제는 삭제 불가능해야지」)
  if (!['draft', 'scheduled'].includes(t.status)) throw new HttpError(409, '학생에게 열린 과제는 지울 수 없습니다');
  if (one('SELECT 1 x FROM submissions WHERE task_id = ? AND is_key = 0 LIMIT 1', t.id)) throw new HttpError(409, '학생 답안이 있는 과제는 지울 수 없습니다');
  run('DELETE FROM questions WHERE task_id = ?', t.id);
  run('DELETE FROM tasks WHERE id = ?', t.id);
  fs.rmSync(imgDir(t.id), { recursive: true, force: true });
  emit('task', { taskId: t.id, status: 'deleted' }, t.status === 'draft' ? 'instructor' : 'all');
  res.json({ ok: true });
});
// 비활성 학생은 새 과제 대상에 넣지 않는다 (관리자 웹 ADM-02)
// pwRequestAt: 비밀번호 찾기 요청 (열린 것) — 설정 › 학생 명단이 표시 · 초기화하면 닫힌다
flow.get('/students', need('instructor'), (_req, res) => res.json(all(`SELECT u.id, u.serial, u.name, (SELECT max(r.created_at) FROM account_requests r WHERE r.user_id = u.id AND r.kind = 'pw' AND r.status = 'open') AS pwRequestAt
  FROM users u WHERE u.role = 'student' AND u.active = 1 ORDER BY u.serial`)));
flow.get('/students/requests', need('instructor'), (_req, res) => res.json({ count: one("SELECT count(*) AS n FROM account_requests r JOIN users u ON u.id = r.user_id WHERE r.kind = 'pw' AND r.status = 'open' AND u.role = 'student' AND u.active = 1").n }));
// 설정 › 학생 명단 (교관 2026-11-01): 학생장교 계정 추가 · 이름 고침 · 비밀번호 초기화 — 지우기는 없음 (답안이 남는다)
//   추가 · 초기화한 계정은 관리자 웹과 같이 공통 초기 비밀번호 (INIT_PW) + 초기 비밀번호 상태 → 첫 로그인 때 새 비밀번호 (2026-11-11)
// 아이디 규칙은 shared/account.js (실제 군번은 받지 않는다 — 개인정보 보호)
flow.post('/students', need('instructor'), (req, res) => {
  const serial = idKey(req.body?.serial), name = String(req.body?.name || '').trim().slice(0, 30);
  if (!idOk(serial)) throw new HttpError(400, ID_ERR);
  if (!name) throw new HttpError(400, '이름을 입력하세요');
  if (one('SELECT id FROM users WHERE lower(serial) = ?', serial)) throw new HttpError(409, '이미 있는 아이디입니다');
  const r = run("INSERT INTO users (serial, name, role, pw, pw_temp, created_at, updated_at) VALUES (?, ?, 'student', ?, 1, ?, ?)", serial, name, hashPw(INIT_PW), now(), now());
  res.json({ ...one('SELECT id, serial, name FROM users WHERE id = ?', r.lastInsertRowid), initPw: INIT_PW });
});
flow.put('/students/:id', need('instructor'), (req, res) => {
  const u = one("SELECT * FROM users WHERE id = ? AND role = 'student'", req.params.id);
  if (!u) throw new HttpError(404, '없는 학생입니다');
  if (req.body?.name !== undefined) { const name = String(req.body.name).trim().slice(0, 30); if (!name) throw new HttpError(400, '이름을 입력하세요'); run('UPDATE users SET name = ?, updated_at = ? WHERE id = ?', name, now(), u.id); }
  if (req.body?.resetPassword) { run('UPDATE users SET pw = ?, pw_temp = 1, updated_at = ? WHERE id = ?', hashPw(INIT_PW), now(), u.id); run('DELETE FROM sessions WHERE user_id = ?', u.id); run('UPDATE users SET fail_count = 0, locked_until = NULL WHERE id = ?', u.id);
    run("UPDATE account_requests SET status = 'done', handled_by = ?, handled_at = ? WHERE user_id = ? AND kind = 'pw' AND status = 'open'", req.user.id, now(), u.id); } // 로그인 정책: 초기화는 모든 기기 로그아웃 · 잠금도 풂
  res.json({ ...one('SELECT id, serial, name FROM users WHERE id = ?', u.id), initPw: INIT_PW });
});

// ── 결과 공개
const ITEMS = ['grade', 'areas', 'common', 'comment', 'ann', 'learn'];
function releaseState(t) {
  const subs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id);
  const targets = P(t.targets, []);
  const total = targets.length || one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND active = 1").n; // 대상 지정이 없으면 사용 중인 학생 전원 (비활성 제외)
  let done = 0, grading = 0, second = 0;
  for (const s of subs) {
    const g = gradeOf(s.id), g2 = gradeOf(s.id, 'second');
    if (!g || !g.done) { if (g) grading++; continue; }
    if (g.second_req && !(g2 && g2.done)) second++; else done++;
  }
  const L = one('SELECT registered_at FROM learn WHERE task_id = ?', t.id);
  return { total, submitted: subs.length, notSubmitted: total - subs.length, done, grading, second, ungraded: subs.length - done - grading - second, learnRegistered: L?.registered_at || null };
}
flow.get('/tasks/:id/release', need('instructor'), (req, res) => { const t = taskOf(req.params.id); res.json({ task: taskRow(t, true), state: releaseState(t) }); });
flow.post('/tasks/:id/release', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!['closed', 'released'].includes(t.status)) throw new HttpError(409, '작성을 마감한 뒤에 결과를 공개합니다');
  const b = req.body || {};
  const items = Object.fromEntries(ITEMS.map((k) => [k, b.items?.[k] !== false]));
  const missing = b.missing === 'wait' ? 'wait' : 'exclude';
  run("UPDATE tasks SET status = 'released', release = ?, released_at = COALESCE(released_at, ?) WHERE id = ?", J({ items, missing }), now(), t.id);
  changed(t.id);
  res.json({ task: taskRow(taskOf(t.id), true), state: releaseState(t) });
});
flow.post('/tasks/:id/unrelease', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'released') throw new HttpError(409, '공개된 결과가 없습니다');
  run("UPDATE tasks SET status = 'closed', released_at = NULL WHERE id = ?", t.id);
  changed(t.id);
  res.json({ task: taskRow(taskOf(t.id), true), state: releaseState(t) });
});

// ── 학생 · 평가 결과 (what the release items allow)
flow.get('/tasks/:id/result', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'released') throw new HttpError(403, '아직 결과가 공개되지 않았습니다');
  const s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id);
  if (!s || s.status !== 'submitted') throw new HttpError(404, '제출한 답안이 없습니다');
  const rel = P(t.release, {}), items = rel.items || {};
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const g = gradeOf(s.id);
  const graded = g && g.done;
  const r = graded ? computeGrade(P(g.scores, {}), P(g.tags, []), rubric.areas) : null;
  // class distribution of finished grades (for 「내 위치」)
  const totals = all("SELECT s.id FROM submissions s WHERE s.task_id = ? AND s.is_key = 0 AND s.status = 'submitted'", t.id).map((x) => gradeOf(x.id)).filter((x) => x && x.done).map((x) => computeGrade(P(x.scores, {}), P(x.tags, []), rubric.areas).total);
  res.json({
    task: taskRow(t), releasedAt: t.released_at, items,
    graded: !!graded,
    result: graded && items.grade ? r : null,
    areas: graded && items.areas ? rubric.areas.map((a, i) => { const gi = P(g.scores, {})[i]; return { ...a, grade: gi != null ? GRADES[gi][0] : null, points: gi != null ? GRADES[gi][1] : null }; }) : null,
    tags: graded && items.grade ? P(g.tags, []) : null,
    common: graded && items.common ? P(g.common, {}) : null,
    comment: graded && items.comment ? g.comment : null,
    annotations: graded && items.ann ? P(g.annotations, {}) : null,
    stats: items.grade && totals.length ? { n: totals.length, avg: Math.round(totals.reduce((a, x) => a + x, 0) / totals.length), bins: [0, 60, 70, 80, 90].map((lo, i, arr) => totals.filter((x) => x >= lo && x < (arr[i + 1] ?? 101)).length) } : null,
    submission: { id: s.id, code: s.code, submittedAt: s.submitted_at, steps: P(s.steps, {}), overlays: overlaysOf(s.id), orgs: orgsOf(s.id) },
    learn: !!(items.learn && one('SELECT registered_at FROM learn WHERE task_id = ?', t.id)?.registered_at)
  });
});

// ── 교관에게 질문 (stage 1~7 · 0 = 과제 전반)
const qRow = (q, withStudent) => ({ id: q.id, taskId: q.task_id, stage: q.stage, text: q.text, answer: q.answer, createdAt: q.created_at, answeredAt: q.answered_at, seenAt: q.seen_at || null, answerSeenAt: q.answer_seen_at || null, ...(withStudent ? (() => { const sub = one('SELECT id, code, status FROM submissions WHERE task_id = ? AND student_id = ? AND is_key = 0', q.task_id, q.student_id); const t = one('SELECT code, title, type FROM tasks WHERE id = ?', q.task_id);
  return { student: one('SELECT id, serial, name FROM users WHERE id = ?', q.student_id), code: sub?.code || null, subId: sub?.status === 'submitted' ? sub.id : null, task: t ? { code: t.code, title: t.title, type: t.type } : null }; })() : {}) });
flow.get('/tasks/:id/questions', need(), (req, res) => {
  const t = taskOf(req.params.id);
  const rows = req.user.role === 'student'
    ? all('SELECT * FROM questions WHERE task_id = ? AND student_id = ? ORDER BY id DESC', t.id, req.user.id).map((q) => qRow(q))
    : all('SELECT * FROM questions WHERE task_id = ? ORDER BY (answer IS NOT NULL), id DESC', t.id).map((q) => qRow(q, true));
  res.json(rows);
});
// 교관 · 모든 과제의 질문 한곳에 (사용자 2026-11-11 「질문 한번에 보는 곳 필요」): 답변 대기 먼저 · 최신 순
flow.get('/questions', need('instructor'), (_req, res) => res.json(all('SELECT * FROM questions ORDER BY (answer IS NOT NULL), id DESC').map((q) => qRow(q, true))));
flow.post('/tasks/:id/questions', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!STUDENT_VISIBLE.includes(t.status)) throw new HttpError(404, '과제가 없습니다');
  const stage = Number(req.body?.stage), text = String(req.body?.text || '').trim();
  if (!(Number.isInteger(stage) && stage >= 0 && stage <= 7)) throw new HttpError(400, '질문 단계를 고르세요');
  if (text.length < 2 || text.length > 2000) throw new HttpError(400, '질문을 2~2000자로 입력하세요');
  const r = run('INSERT INTO questions (task_id, student_id, stage, text, created_at) VALUES (?, ?, ?, ?, ?)', t.id, req.user.id, stage, text, now());
  emit('question', { taskId: t.id, questionId: r.lastInsertRowid, stage }, 'instructor');
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', r.lastInsertRowid)));
});
flow.put('/questions/:id', need('instructor'), (req, res) => {
  const q = one('SELECT * FROM questions WHERE id = ?', req.params.id);
  if (!q) throw new HttpError(404, '질문이 없습니다');
  if (q.answer && q.answer_seen_at) throw new HttpError(409, '학생이 이미 읽은 답변은 고칠 수 없습니다');
  const answer = String(req.body?.answer ?? '').trim();
  if (answer.length > 4000) throw new HttpError(400, '답변이 너무 깁니다');
  run('UPDATE questions SET answer = ?, answered_by = ?, answered_at = ?, seen_at = COALESCE(seen_at, ?) WHERE id = ?', answer || null, answer ? req.user.id : null, answer ? now() : null, now(), q.id);
  emit('answer', { taskId: q.task_id, questionId: q.id, answered: !!answer }, { user: q.student_id });
  emit('answer', { taskId: q.task_id, questionId: q.id, answered: !!answer }, 'instructor');
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', q.id), true));
});

// 열람 기록: 교관이 질문을 펼침 → seen_at · 학생이 답변을 봄 → answer_seen_at (처음 한 번만). 상대 화면에 바로 알린다
flow.post('/questions/:id/seen', need(), (req, res) => {
  const q = one('SELECT * FROM questions WHERE id = ?', req.params.id);
  if (!q) throw new HttpError(404, '질문이 없습니다');
  if (req.user.role === 'instructor') {
    if (!q.seen_at) { run('UPDATE questions SET seen_at = ? WHERE id = ?', now(), q.id); emit('question-seen', { taskId: q.task_id, questionId: q.id }, { user: q.student_id }); }
  } else {
    if (q.student_id !== req.user.id) throw new HttpError(404, '질문이 없습니다');
    if (q.answer && !q.answer_seen_at) { run('UPDATE questions SET answer_seen_at = ? WHERE id = ?', now(), q.id); emit('question-seen', { taskId: q.task_id, questionId: q.id }, 'instructor'); }
  }
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', q.id), req.user.role === 'instructor'));
});
// 학생: 내 질문 고치기 · 지우기 — 교관이 열기 전 (seen_at 없음) · 답변 전에만
const myOpenQuestion = (req) => {
  const q = one('SELECT * FROM questions WHERE id = ? AND student_id = ?', req.params.id, req.user.id);
  if (!q) throw new HttpError(404, '질문이 없습니다');
  if (q.seen_at || q.answer) throw new HttpError(409, '교관이 이미 확인한 질문은 고치거나 지울 수 없습니다');
  return q;
};
flow.patch('/questions/:id', need('student'), (req, res) => {
  const q = myOpenQuestion(req);
  const text = String(req.body?.text ?? q.text).trim(), stage = req.body?.stage === undefined ? q.stage : Number(req.body.stage);
  if (!(Number.isInteger(stage) && stage >= 0 && stage <= 7)) throw new HttpError(400, '질문 단계를 고르세요');
  if (text.length < 2 || text.length > 2000) throw new HttpError(400, '질문을 2~2000자로 입력하세요');
  run('UPDATE questions SET text = ?, stage = ? WHERE id = ?', text, stage, q.id);
  emit('question', { taskId: q.task_id, questionId: q.id, stage }, 'instructor');
  res.json(qRow(one('SELECT * FROM questions WHERE id = ?', q.id)));
});
flow.delete('/questions/:id', need('student'), (req, res) => {
  const q = myOpenQuestion(req);
  run('DELETE FROM questions WHERE id = ?', q.id);
  emit('question', { taskId: q.task_id, questionId: q.id, deleted: true }, 'instructor');
  res.json({ ok: true });
});

// ── 학생 · 학습자료: the registered 자료집 of a released task (공개 범위 학급 공유 이상)
flow.get('/tasks/:id/learn/public', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  const items = P(t.release, {}).items || {};
  if (t.status !== 'released' || items.learn === false) throw new HttpError(403, '학습자료가 아직 공개되지 않았습니다');
  const L = one('SELECT * FROM learn WHERE task_id = ?', t.id);
  const d = P(L?.data, {});
  if (!L?.registered_at || !(d.book || []).length || (d.bookScope ?? d.scope ?? 1) < 1) throw new HttpError(404, '공개된 학습 자료집이 없습니다');
  const mine = one('SELECT id FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id)?.id;
  res.json({ task: taskRow(t), registeredAt: L.registered_at, scope: d.bookScope ?? d.scope ?? 1, book: d.book.map((x) => ({ ...x, mine: x.id === mine, student: d.bookOpt?.[0] === false ? x.student : undefined })), rubric: P(t.rubric, RUBRIC_DEFAULT[t.type]) });
});

// ── 상급부대 계획: the oplan-bundle/1 file exported by the planning tool (작전명령 기본문 · 부록 · 투명도)
//   manual_opord { nodes (1 상황 … 5 지휘 및 통신), annexes, annexDocRich } · drawing { shapes [lng,lat], layers = 투명도 sheets }
const MAX_SHAPES = 5000;
// accepted: the oplan-bundle export · the same without "format" · a bundle wrapped in { bundle } / { data } · a 투명도 file alone
// ({ shapes, layers }, overlay JSON) — anything else is refused with the keys that were found
// 별지 그림 지도 맞춤: { sheetId: { corners: [[lng, lat] × 4 — 왼위 · 오른위 · 오른아래 · 왼아래], opacity } }
const okLL = (p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
const geoOne = (g) => (g && Array.isArray(g.corners) && g.corners.length === 4 && g.corners.every(okLL) ? { corners: g.corners.map((p) => [+p[0], +p[1]]), opacity: Math.min(1, Math.max(0.1, Number(g.opacity) || 0.75)) } : null);
function geoIndex(x) {
  if (!x || typeof x !== 'object') return null;
  const out = Object.fromEntries(Object.entries(x).filter(([k]) => /^[\w-]{1,40}$/.test(k)).map(([k, v]) => [k, geoOne(v)]).filter(([, v]) => v).slice(0, 100));
  return Object.keys(out).length ? out : null;
}
export function checkBundle(raw) {
  let b = raw;
  if (b && typeof b === 'object' && !b.manual_opord && !b.drawing && !Array.isArray(b.shapes)) b = b.bundle || b.data || b.oplan || b;
  if (b && typeof b === 'object' && !b.manual_opord && !b.drawing && Array.isArray(b.shapes)) b = { format: 'oplan-bundle/1', kind: 'overlay', manual_opord: { nodes: [] }, drawing: b };
  if (!b || typeof b !== 'object' || Array.isArray(b) || (!b.manual_opord && !b.drawing)) {
    const keys = b && typeof b === 'object' ? Object.keys(b).slice(0, 6).join(', ') : typeof b;
    throw new HttpError(400, `작전계획 파일이 아닙니다 · 작전명령(manual_opord)이나 투명도(drawing)가 없습니다 (파일 항목: ${keys || '없음'})`);
  }
  const o = b.manual_opord && Array.isArray(b.manual_opord.nodes) ? b.manual_opord : { nodes: [] }, d = b.drawing;
  if (d && (!Array.isArray(d.shapes) || d.shapes.length > MAX_SHAPES)) throw new HttpError(400, '투명도 개체가 올바르지 않습니다');
  const pt = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  for (const s of d?.shapes || []) if (!s || typeof s.id !== 'string' || typeof s.type !== 'string' || !Array.isArray(s.points) || !s.points.every(pt)) throw new HttpError(400, '투명도 개체 좌표가 올바르지 않습니다');
  // every shape on a listed sheet (shapes without one, or on an unknown one, go to a 「투명도」 sheet)
  let layers = Array.isArray(d?.layers) ? d.layers.filter((l) => l && typeof l.id === 'string') : [];
  const ids = new Set(layers.map((l) => l.id));
  const shapes = (d?.shapes || []).map((x) => (x.layer && ids.has(x.layer) ? x : { ...x, layer: 'layer_default' }));
  if (shapes.some((x) => x.layer === 'layer_default') && !ids.has('layer_default')) layers = [...layers, { id: 'layer_default', name: '투명도', visible: true, opacity: 1 }];
  // 표제 (명령 번호 · 발령 부대 · 발령 위치 · 일시 · 작전명 · 참조 지도) — strings only
  const H = ['classification', 'order_number', 'issuing_unit', 'location', 'dtg', 'operation_name', 'map_ref', 'map_corners'];
  const header = b.header && typeof b.header === 'object' ? Object.fromEntries(H.filter((k) => typeof b.header[k] === 'string' && b.header[k].trim()).map((k) => [k, b.header[k].trim().slice(0, 300)])) : null;
  // 별지 그림 (문서에서 가져온 그림 · data/hqimg/<task>/<sheet>.jpg): { sheetId: revision }
  const sheetImages = b.sheetImages && typeof b.sheetImages === 'object' ? Object.fromEntries(Object.entries(b.sheetImages).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && (typeof v === 'string' || typeof v === 'number')).slice(0, 100)) : null;
  const sheetGeo = geoIndex(b.sheetGeo);
  // 좌표 읽기용 문서 글 (표 포함 · import_order geoText) and the orderGeo version it was read with — reading again needs them
  const geoText = Array.isArray(b.geoText) ? b.geoText.filter((x) => Array.isArray(x) && x.length === 2).slice(0, 400).map((x) => x.map((v) => String(v).slice(0, 4000))) : null;
  const geoRev = Number.isInteger(b.geoRev) ? b.geoRev : null;
  // 그림 판독 (figureRead)이 맞춘 별지 그림 — 교관이 손으로 맞추면 빠진다 (그 맞춤은 다시 판독해도 그대로)
  const geoAuto = Array.isArray(b.geoAuto) ? b.geoAuto.filter((x) => sheetGeo?.[x]).slice(0, 100) : null;
  // 대대 작전지역 · 관심지역 (그림 판독: 작전투명도의 지경선) — [{ unit, ao, aoi }]
  const ring = (r) => Array.isArray(r) && r.length >= 3 && r.length <= 400 && r.every(okLL);
  const sectors = Array.isArray(b.sectors) ? b.sectors.filter((x) => x && typeof x.unit === 'string' && ring(x.ao)).slice(0, 12).map((x) => ({ unit: x.unit.slice(0, 40), ao: x.ao })) : null;
  return { format: b.format || 'oplan-bundle/1', kind: b.kind || null, exported_at: b.exported_at || null, ...(header && Object.keys(header).length ? { header } : {}), manual_opord: o, drawing: { overlay_id: d?.overlay_id || 'hq', shapes, layers }, ...(sheetImages && Object.keys(sheetImages).length ? { sheetImages } : {}), ...(sheetGeo ? { sheetGeo } : {}), ...(geoText?.length ? { geoText } : {}), ...(geoRev ? { geoRev } : {}), ...(geoAuto?.length ? { geoAuto } : {}), ...(sectors?.length ? { sectors } : {}), ...(b.aoZones && typeof b.aoZones === 'object' && JSON.stringify(b.aoZones).length < 20000 ? { aoZones: b.aoZones } : {}) };
}
// 문제지 핵심 항목 from the order's 기본문 (node ids / slots of the planning tool): 1 상황 가 적군 · 나 우군 · 2 임무 ·
// 3 실시 의도 · 작전개념 · 예하부대 과업 (each unit) · 협조지시
export function briefOf(b) {
  const all = []; const walk = (ns) => { for (const n of ns || []) { all.push(n); walk(n.children); } }; walk(b.manual_opord?.nodes);
  const find = (...ks) => all.find((n) => ks.includes(n.id) || ks.includes(n.slot));
  const text = (n) => { if (!n) return ''; const out = []; const go = (x, d) => { for (const c of x.children || []) { const t = String(c.body || c.title || '').trim(); if (t) out.push('  '.repeat(d) + t); go(c, d + 1); } }; go(n, 0); return out.join('\n').slice(0, 8000); };
  const own = (n) => String(n?.body || '').trim();
  const tasks = find('exec-tasks');
  const units = (tasks?.children || []).map((u) => ({ unit: String(u.body || u.title || '').trim(), text: text(u) })).filter((u) => u.unit).slice(0, 30);
  return {
    enemy: text(find('sit-enemy', 'enemy_situation')), friendly: text(find('sit-friendly')),
    mission: own(find('mission')) || text(find('mission')), intent: [text(find('exec-intent')), text(find('exec-concept'))].filter(Boolean).join('\n\n'),
    coord: text(find('exec-coord')), units
  };
}
// the order as the one-line-per-항 text the student 2·5단계 read (task.hqOrder): "1. 상황 — 가. 적군: … 나. 아군: …"
const SUB = '가나다라마바사아자차카타파하';
export function orderText(b) {
  const flat = (n) => { const out = []; const go = (x) => { for (const c of x.children || []) { const s = String(c.body || c.title || '').trim(); if (s) out.push(s); go(c); } }; go(n); return out.join(' ').replace(/\s+/g, ' '); };
  return (b.manual_opord?.nodes || []).map((n, i) => {
    const kids = (n.children || []).map((c, j) => { const head = String(c.body || c.title || '').trim(); const body = flat(c); return `${SUB[j] || ''}. ${head}${body ? ': ' + body : ''}`; });
    const body = [String(n.body || '').trim(), ...kids].filter(Boolean).join(' ');
    return `${i + 1}. ${String(n.title || '').trim() || '항'} — ${body}`;
  }).join('\n').slice(0, 20000);
}
// 명령서 좌표 → 그 명령서의 별지 투명도 (orderGeo): what an earlier reading put there (ids auto-…) is replaced, what was drawn
// by hand stays · 적 편제 (문제지 › 적 상황 · 학생 1단계 IPB 3). 적 부대 배치 follows the 적 작전예상도 (saveHq).
const GEO_REV = 13;
function readOrderGeo(id, bundle, name) {
  const geo = orderGeo(bundle, bundle.geoText || []);
  // 투명도 보관함에 사람이 그린 이 명령의 투명도가 있으면 그것 (명령서 좌표로 찍는 계선 · 좌표표 대신)
  const lib = libraryFor(bundle.header);
  // 보관함의 부록 문서 (계획 도구에서 사람이 정리한 것 — 전투편성표 · 표적번호 할당 · 장애물 표 …): 그림 · 글 대신 그대로
  if (lib?.annexDocRich?.content?.length && Array.isArray(lib.annexes)) bundle.manual_opord = { ...bundle.manual_opord, annexDocRich: lib.annexDocRich, annexes: lib.annexes };
  const put = lib ? libraryDrawing(lib, bundle) : geo;
  // 보관함의 작전지역 · 관심지역 (사람이 그린 것): 가져오자마자 — 그림 판독이 대대 구역을 자르면 우리 부대 것으로 바뀐다 (drawArea)
  if (lib?.areas?.length && !(bundle.drawing?.shapes || []).some((x) => x.layer === 'ipb_ao')) {
    for (const a of lib.areas) put.shapes.push({ id: 'auto-lib-' + a.kind, type: 'polygon', layer: 'ipb_ao', points: a.points.map((p) => [+p[0], +p[1]]),
      style: a.kind === 'ao' ? { stroke: '#1d4ed8', stroke_width: 2.5, fill: '#1d4ed8', fill_opacity: 0.12 } : { stroke: '#eab308', stroke_width: 2.5, stroke_dasharray: '10 6', fill_opacity: 0 },
      label: { text: a.kind === 'ao' ? '작전지역' : '관심지역', color: a.kind === 'ao' ? '#1d4ed8' : '#a16207', font: 'bold 12px system-ui', background: 'rgba(255,255,255,0.8)' } });
    put.layers.push({ id: 'ipb_ao', name: '작전지역 · 관심지역', color: '#1d4ed8', opacity: 1, visible: true });
  }
  const d = bundle.drawing || { shapes: [], layers: [] };
  const shapes = [...(d.shapes || []).filter((x) => !/^auto-(?!fig-)/.test(x.id) && !(lib && /^auto-fig-/.test(x.id) && x.layer !== 'ipb_ao')), ...put.shapes];
  const used = new Set(shapes.map((x) => x.layer));
  const layers = (d.layers || []).filter((l) => used.has(l.id) || !(l.auto || /^auto_/.test(l.id) || /^lib_/.test(l.id)));
  for (const l of put.layers) { const i = layers.findIndex((x) => x.id === l.id); if (i < 0) layers.push(l); else if (lib) layers[i] = { ...layers[i], ...l }; }
  const br = P(taskOf(id).brief, {});
  // 적 편제: 문서를 새로 가져왔을 때 (name) 와 비어 있을 때만 — 다시 읽기 (geoRev 보충) 가 교관이 고친 나무를 덮지 않게
  if (name || !(br.enemyOob?.length)) br.enemyOob = geo.enemy.oob;
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), id);
  saveHq(taskOf(id), { ...bundle, drawing: { ...d, shapes, layers }, geoRev: GEO_REV }, name, false);
  drawArea(id);
}
function syncOrderText(id, b) {
  const enemy = briefOf(b).enemy;
  run('UPDATE tasks SET hq_order = ? WHERE id = ?', orderText(b), id);
  if (enemy) run('UPDATE tasks SET enemy_info = ? WHERE id = ?', enemy.slice(0, 20000), id);
}
const BRIEF_KEYS = ['enemy', 'friendly', 'mission', 'intent', 'ours', 'oursUnit', 'coord', 'aoiKm'];
// fill the empty 핵심 항목 only (what the instructor wrote stays)
const mergeBrief = (cur, from) => { const o = { ...cur }; for (const k of BRIEF_KEYS) if (!String(o[k] || '').trim() && from[k]) o[k] = from[k]; if (from.units?.length) o.units = from.units; if (from.enemyOob?.length) o.enemyOob = from.enemyOob; return o; };
// an order with text (작전명령서 편집기 · 문서): the 핵심 항목 students read are the order's — 우리 부대 · 적 투명도 choices stay
const DERIVED = ['enemy', 'friendly', 'mission', 'intent', 'coord'];
const briefFromOrder = (cur, from) => {
  const o = { ...cur };
  for (const k of DERIVED) o[k] = from[k] || '';
  o.units = from.units || [];
  const u = o.units.find((x) => x.unit && x.unit === o.oursUnit);
  o.ours = u ? u.text : '';
  return o;
};
export const metaOf = (b, name) => {
  const count = (id) => b.drawing.shapes.filter((s) => s.layer === id).length;
  const enemy = JSON.stringify(b.manual_opord.nodes).includes('"enemy_situation"');
  return { name, kind: b.kind, exportedAt: b.exported_at, savedAt: new Date().toISOString(), header: b.header || null, hasOrder: b.manual_opord.nodes.length > 0, layers: b.drawing.layers.map((l) => ({ id: l.id, name: l.name || '투명도', count: count(l.id) })), enemy };
};
const hqEditable = (t) => { if (!['draft', 'scheduled'].includes(t.status)) throw new HttpError(409, '공개된 과제의 상급부대 계획은 바꿀 수 없습니다'); };
// store a task's 상급부대 계획 (문제지): the bundle · its sheets (학생 공개 kept across saves) · 번호 · 지역 from the 표제 ·
// the 핵심 항목 it carries (empty ones only)
// keep: 'drawing' — replace the order text only (작전명령서 편집기) · 'order' — the 투명도 only (투명도 편집기): each editor
// saves without overwriting what the other one changed in the meantime
function saveHq(t, raw, name, mergeDrawn = true, keep = null) {
  const b = checkBundle(raw);
  const stored = P(t.hq_bundle, null);
  if (stored && keep === 'drawing') b.drawing = checkBundle(stored).drawing;
  if (stored && keep === 'order') { b.manual_opord = stored.manual_opord || b.manual_opord; if (stored.header) b.header = stored.header; }
  if (stored?.sheetImages && !b.sheetImages && keep) b.sheetImages = stored.sheetImages;
  if (stored?.sheetGeo && !b.sheetGeo && keep) b.sheetGeo = stored.sheetGeo;
  // what the editors do not send: 좌표 읽기용 글 · 읽은 판 · 판독이 맞춘 그림
  if (keep) for (const k of ['geoText', 'geoRev', 'geoAuto', 'sectors', 'aoZones']) if (stored?.[k] !== undefined && b[k] === undefined) b[k] = stored[k];
  // an order imported onto 투명도 drawn without one (문제지 › 투명도 편집): the drawn sheets stay next to the order's
  const was = P(t.hq_bundle, null);
  if (mergeDrawn && was && !was.manual_opord?.nodes?.length && b.manual_opord.nodes.length && was.drawing?.shapes?.length) {
    const ids = new Set(b.drawing.layers.map((l) => l.id));
    b.drawing.layers = [...b.drawing.layers, ...was.drawing.layers.filter((l) => !ids.has(l.id))];
    b.drawing.shapes = [...b.drawing.shapes, ...was.drawing.shapes];
  }
  const meta = metaOf(b, String(name || P(t.hq_meta, {})?.name || '상급부대 계획').slice(0, 120));
  // 투명도 are the order's 별지: every sheet with something drawn is the students' (no separate 공개 choice)
  const show = meta.layers.filter((l) => l.count > 0).map((l) => l.id);
  run('UPDATE tasks SET hq_bundle = ?, hq_meta = ?, hq_show = ? WHERE id = ?', J(b), J(meta), J(show), t.id);
  // the order's 표제 is the task's 상급부대 계획 · 명령 번호 and 도엽 · 축척 (what students see in 1단계)
  const h = b.header || {};
  // 표제가 없는 묶음 (그림 투명도만 · 옛 변환) 은 묶음 이름이 곧 명령 이름 — 예시값 (「[연대] 작전명령 제n호」) 이나 빈 칸이면 그것으로
  // (교관 2026-10-29: 1단계 카드의 명령 번호가 문제지의 명령과 달랐다)
  const cur = String(t.hq_order_no || '').trim();
  const no = [h.issuing_unit, h.order_number].filter(Boolean).join(' ') || (!cur || SEED_NO.test(cur) ? meta.name : '');
  if (no) run('UPDATE tasks SET hq_order_no = ? WHERE id = ?', no.slice(0, 60), t.id);
  if (h.map_ref) run('UPDATE tasks SET area = ? WHERE id = ?', h.map_ref.slice(0, 80), t.id);
  const br = b.manual_opord.nodes.length ? briefFromOrder(P(t.brief, {}), briefOf(b)) : mergeBrief(P(t.brief, {}), briefOf(b));
  // 적 상황분석 (적 부대 배치) = the 적 부호 on the 적 작전예상도 (적상황도) — the sheets the instructor marked, or the ones named 적…
  const ids = new Set(b.drawing.layers.map((l) => l.id));
  const marked = (br.enemySheets || []).filter((x) => ids.has(x));
  const sheets = marked.length ? marked : enemySheetsOf(b);
  br.enemyUnits = [...enemyFromDrawing(b.drawing, sheets), ...(Array.isArray(br.enemyUnplaced) ? br.enemyUnplaced : [])];
  if (!marked.length) br.enemySheets = sheets;
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  // the same order behind every 단계: 2단계 임무분석 · 5단계 명령 · 4단계 적 방책 read these texts
  if (b.manual_opord.nodes.length) syncOrderText(t.id, b);
  changed(t.id, t.status === 'draft' ? 'instructor' : 'all');
}
// 예전 문제지 (글 한 덩어리 tasks.hq_order — 「1. 상황 — 가. 적: … 나. 우군: …」 다섯 줄) → 작전명령서 묶음 (교관 2026-10-30 「학생 화면 문제지를
// 교관에서 수정한 것으로 — 다 과거꺼야」). 글은 그대로 칸만 나눈다: 항 (1 ~ 5) · 소항 (가 · 나 · 다) · 문장 / 「 · 」 · (1) (2) 줄.
const LEAF = (pre, list) => list.map((x, i) => ({ id: `${pre}-${i + 1}`, title: '', body: x, children: [] }));
const sentences = (t) => String(t || '').split(/(?<=다\.)\s+/).map((x) => x.trim()).filter(Boolean);
const dots = (t) => String(t || '').replace(/\.\s*$/, '').split(/\s+·\s+/).map((x) => x.trim()).filter(Boolean);
export function bundleFromText(text, { orderNo = '', area = '' } = {}) {
  const sec = {};
  for (const line of String(text || '').split('\n')) { const m = /^\s*(\d)\.\s*([^—]+?)\s*—\s*(.*)$/.exec(line); if (m) sec[m[1]] = m[3].trim(); }
  if (!Object.keys(sec).length) return null;
  const subs = (t) => { const o = []; const re = /(?:^|\s)([가-하])\.\s*([^:：]+?)\s*[:：]\s*/g; let m, last = null; while ((m = re.exec(t))) { if (last) last.text = t.slice(last.end, m.index).trim(); last = { head: m[2].trim(), end: re.lastIndex }; o.push(last); } if (last) last.text = t.slice(last.end).trim(); return o; };
  const find = (list, re) => list.find((x) => re.test(x.head));
  const s1 = subs(sec[1] || ''), s3 = subs(sec[3] || '');
  const enemy = find(s1, /^적/), own = find(s1, /^(우군|아군)/), attach = find(s1, /배속/);
  const concept = find(s3, /작전개념/), tasks = find(s3, /과업/), coord = find(s3, /협조/);
  // 예하부대 과업: 「귀 대대」 (작전개념의 「1대대(귀 대대)」 이름) 의 (1) (2) … · 작전개념에서 과업이 적힌 다른 대대 (「2대대는 … 고착한다」)
  const ours = (/(\S*대대)\s*\(귀 대대\)/.exec(concept?.text || '') || [])[1] || '귀 대대';
  const items = String(tasks?.text || '').split(/\s*\(\d+\)\s*/).map((x) => x.replace(/\.\s*$/, '').trim()).filter(Boolean);
  const others = [...String(concept?.text || '').matchAll(/(?:^|[\s,])(\d+대대)는\s+([^.]+?다)\./g)].filter((m) => m[1] !== ours).map((m) => [m[1], m[2]]);
  const nodes = [
    { id: 'sit', title: '상황', body: '', children: [
      { id: 'sit-enemy', title: '', body: '적군', slot: 'enemy_situation', children: LEAF('enemy', sentences(enemy?.text)) },
      { id: 'sit-friendly', title: '', body: '아군', children: [{ id: 'sit-friendly-info', title: '', body: '아군정보', slot: 'adjacent', children: LEAF('own', sentences(own?.text)) }] },
      { id: 'sit-attach', title: '', body: '배속 및 파견', slot: 'attachments', children: LEAF('attach', sentences(attach?.text)) }] },
    { id: 'mission', title: '임무', body: String(sec[2] || '').trim(), slot: 'mission', children: [] },
    { id: 'exec', title: '실시', body: '', children: [
      { id: 'exec-concept', title: '', body: '작전개념', slot: 'concept', children: LEAF('concept', sentences(concept?.text)) },
      { id: 'exec-tasks', title: '', body: '예하부대 과업', slot: 'sub_tasks', children: [
        ...(items.length ? [{ id: 'task-1', title: '', body: ours, children: LEAF('task-1', items) }] : []),
        ...others.map(([u, t], i) => ({ id: `task-${i + 2}`, title: '', body: u, children: LEAF(`task-${i + 2}`, [t]) }))] },
      { id: 'exec-coord', title: '', body: '협조지시', slot: 'coord', children: LEAF('coord', dots(coord?.text)) }] },
    { id: 'sustain', title: '지속지원', body: '', slot: 'sustainment', children: LEAF('sustain', dots(sec[4])) },
    { id: 'signal', title: '지휘 및 통신', body: '', children: [{ id: 'sig-cmd', title: '', body: '지휘', slot: 'command_signal', children: LEAF('cmd', dots(sec[5])) }] }
  ];
  const no = /^(\[[^\]]+\]|\S+)\s+(.+)$/.exec(String(orderNo || '').trim());
  const header = { ...(no ? { issuing_unit: no[1], order_number: no[2] } : {}), ...(String(area || '').trim() ? { map_ref: String(area).trim() } : {}) };
  return { ours: items.length ? ours : '', bundle: { format: 'oplan-bundle/1', kind: 'own', ...(Object.keys(header).length ? { header } : {}), manual_opord: { nodes }, drawing: { shapes: [], layers: [] } } };
}
// 서버를 켤 때 한 번: 예전 글 문제지만 있는 과제 → 작전명령서 묶음 (교관 출제 화면 · 학생 문제지가 같은 명령서를 본다). 우리 부대 = 귀 대대
export function upgradePlainOrders() {
  for (const t of all("SELECT * FROM tasks WHERE hq_bundle IS NULL AND TRIM(hq_order) <> ''")) {
    const r = bundleFromText(t.hq_order, { orderNo: t.hq_order_no, area: t.area });
    if (!r) continue;
    if (r.ours) { const br = P(t.brief, {}); if (!br.oursUnit) run('UPDATE tasks SET brief = ? WHERE id = ?', J({ ...br, oursUnit: r.ours }), t.id); }
    saveHq(taskOf(t.id), r.bundle, t.hq_order_no || '상급부대 작전명령', false);
  }
}
flow.put('/tasks/:id/hq', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  saveHq(t, req.body?.bundle, req.body?.name, true, ['drawing', 'order'].includes(req.body?.keep) ? req.body.keep : null);
  // 투명도를 고쳤으면 작전지역 분석을 다시 (경계선 · 전단 · 전투초가 바뀌었을 수 있다)
  if (req.body?.keep !== 'drawing') drawArea(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// 작전명령 문서 가져오기: the file itself (raw body · ?name=파일명) — .json (작전계획 도구 bundle) as is · .pdf .hwp .hwpx .doc
// .docx .odt .rtf through py/import_order.py (LibreOffice → PDF → 본문 단락: the planning tool's parser). A document brings the
// order text · its 별지 그림 · and the 투명도 its coordinates give (orderGeo: 작전지역 · 적 상황 · 작전 · 화력 · 장애물 sheets, 적 편제 ·
// 적 부대 배치) — sheets drawn by hand stay, the ones an earlier document gave are replaced.
const DOC_EXT = new Set(['.pdf', '.hwp', '.hwpx', '.doc', '.docx', '.odt', '.rtf']);
const PY_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'py');
function parseDoc(buf, ext) {
  return new Promise((resolve, reject) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-doc-'));
    const file = path.join(dir, 'order' + ext);
    fs.writeFileSync(file, buf);
    const done = (e, v) => { fs.rm(dir, { recursive: true, force: true }, () => {}); e ? reject(e) : resolve(v); };
    execFile(process.env.MDMP_PYTHON || 'python', ['-I', path.join(PY_DIR, 'import_order.py'), file], { timeout: 240000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }, (err, stdout) => {
      let j = null;
      try { j = JSON.parse(String(stdout || '').trim().split('\n').pop()); } catch { /* below */ }
      if (j?.nodes) return done(null, j);
      if (j?.error) return done(new HttpError(422, j.error));
      done(new HttpError(500, err?.code === 'ENOENT' ? 'Python이 설치되어 있지 않아 문서를 읽을 수 없습니다' : '문서를 읽지 못했습니다'));
    });
  });
}
// 별지 그림: data/hqimg/<task>/<sheetId>.jpg — written on import (base64 JPEG from py/import_order.py), the index (sheetId →
// revision) goes into the bundle; served to whoever may read the order (GET /tasks/:id/hq/img/:sheet)
const imgDir = (taskId) => path.join(DATA_DIR, 'hqimg', String(Number(taskId)));
function saveSheetImages(taskId, images) {
  if (!images || !Object.keys(images).length) return null;
  const dir = imgDir(taskId);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const rev = Date.now().toString(36), out = {};
  for (const [sid, b64] of Object.entries(images)) {
    if (!/^[\w-]{1,40}$/.test(sid) || typeof b64 !== 'string') continue;
    fs.writeFileSync(path.join(dir, sid + '.jpg'), Buffer.from(b64, 'base64'));
    out[sid] = rev;
  }
  return out;
}
// 조각 올리기 (?upload=<id>&part=<i>&parts=<n>): 앞단 프록시 (Codespaces nginx · 학교 프록시) 가 큰 요청을 413 으로 막는다 — 화면이 1 MB 씩
// 나눠 보내고 여기서 모아 마지막 조각에서 한 번에 읽는다 (교관 2026-10-30 「요청에 실패했습니다 (HTTP 413 … nginx)」)
const UPLOADS = new Map(); // upload id → { parts: Buffer[], at }
function gatherPart(req) {
  const id = String(req.query.upload || ''), parts = Number(req.query.parts), part = Number(req.query.part);
  if (!id) return req.body;
  if (!/^[\w-]{6,40}$/.test(id) || !(parts >= 1 && parts <= 64) || !(part >= 0 && part < parts)) throw new HttpError(400, '파일 조각이 올바르지 않습니다');
  for (const [k, v] of UPLOADS) if (Date.now() - v.at > 10 * 60000) UPLOADS.delete(k);
  const u = UPLOADS.get(id) || { parts: [], at: Date.now() };
  u.parts[part] = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0); u.at = Date.now();
  UPLOADS.set(id, u);
  if (part < parts - 1) return null;
  UPLOADS.delete(id);
  if (u.parts.length !== parts || u.parts.some((x) => !x)) throw new HttpError(400, '파일 조각이 빠졌습니다 · 다시 올려 주세요');
  return Buffer.concat(u.parts);
}
flow.post('/tasks/:id/hq/import', need('instructor'), express.raw({ type: () => true, limit: '40mb' }), async (req, res, next) => {
  try {
    const t = taskOf(req.params.id);
    hqEditable(t);
    const name = String(req.query.name || '문서').slice(0, 120);
    const ext = path.extname(name).toLowerCase();
    const body = gatherPart(req);
    if (body === null) return res.json({ pending: true });
    req.body = body;
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, '파일이 비어 있습니다');
    if (ext === '.json') {
      let raw;
      try { raw = JSON.parse(req.body.toString('utf8')); } catch { throw new HttpError(400, 'JSON 파일을 읽지 못했습니다'); }
      saveHq(t, raw, name);
    } else if (DOC_EXT.has(ext)) {
      const { nodes, header, annexDoc, annexes, images, geoText } = await parseDoc(req.body, ext);
      const was = P(taskOf(t.id).hq_bundle, null);
      const sheetImages = saveSheetImages(t.id, images);
      const bundle = { format: 'oplan-bundle/1', kind: 'higher', ...(header && Object.keys(header).length ? { header } : {}),
        manual_opord: { nodes, ...(annexDoc ? { annexDocRich: annexDoc, annexes: annexes || [] } : {}) }, ...(sheetImages ? { sheetImages } : {}) };
      if (Array.isArray(geoText) && geoText.length) bundle.geoText = geoText;
      bundle.drawing = was?.drawing || { shapes: [], layers: [] };
      readOrderGeo(t.id, bundle, name);
      // 별지 그림 판독 (사내 AI): 지도 맞춤 · 부대 부호 — 뒤에서 (1~2분), 끝나면 화면이 다시 받는다
      if (figureEnabled && sheetImages) figureJob(t.id);
    } else throw new HttpError(400, 'PDF · HWP · HWPX · DOC · DOCX · JSON 파일만 가져올 수 있습니다');
    res.json(taskRow(taskOf(t.id), true));
  } catch (e) { next(e); }
});
flow.delete('/tasks/:id/hq', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  run("UPDATE tasks SET hq_bundle = NULL, hq_meta = NULL, hq_show = '[]' WHERE id = ?", t.id);
  fs.rmSync(imgDir(t.id), { recursive: true, force: true });
  changed(t.id, t.status === 'draft' ? 'instructor' : 'all');
  res.json(taskRow(taskOf(t.id), true));
});
flow.put('/tasks/:id/hq/show', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  if (!t.hq_meta) throw new HttpError(404, '상급부대 계획이 없습니다');
  const ids = new Set(P(t.hq_meta, {}).layers.map((l) => l.id));
  const show = Array.isArray(req.body?.layers) ? req.body.layers.filter((x) => ids.has(x)) : [];
  run('UPDATE tasks SET hq_show = ? WHERE id = ?', J(show), t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// ── 시나리오 보관함: the 상급부대 계획 · 명령 already put in tasks (the same order in several tasks = one entry, used by …)
flow.get('/scenarios', need('instructor'), (_req, res) => {
  const map = new Map();
  for (const t of all('SELECT id, code, title, type, unit, scenario, area, hq_order_no, hq_bundle, hq_meta, hq_show, status FROM tasks WHERE hq_bundle IS NOT NULL ORDER BY id DESC')) {
    const k = t.hq_bundle;
    const m = P(t.hq_meta, {});
    if (!map.has(k)) map.set(k, { from: t.id, name: m.name, type: t.type, unit: t.unit, scenario: t.scenario, area: t.area, hqOrderNo: t.hq_order_no, header: m.header || null, sheets: m.layers.filter((l) => l.count).map((l) => l.name), usedBy: [] });
    map.get(k).usedBy.push({ id: t.id, code: t.code, status: t.status });
  }
  res.json([...map.values()]);
});
// 보관함에서 가져오기: the order, its 투명도 and the 학생 공개 choice · 시나리오명 · 명령 번호 · 지역 when this task has none
flow.post('/tasks/:id/hq/from/:src', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  const s = taskOf(req.params.src);
  if (!s.hq_bundle) throw new HttpError(404, '상급부대 계획이 없습니다');
  // the 별지 그림 come along (their own copy — the source task may change its document later)
  fs.rmSync(imgDir(t.id), { recursive: true, force: true });
  if (fs.existsSync(imgDir(s.id))) fs.cpSync(imgDir(s.id), imgDir(t.id), { recursive: true });
  run('UPDATE tasks SET hq_bundle = ?, hq_meta = ?, hq_show = ?, scenario = ?, hq_order_no = ?, area = ? WHERE id = ?',
    s.hq_bundle, s.hq_meta, s.hq_show, t.scenario.trim() ? t.scenario : s.scenario, s.hq_order_no || t.hq_order_no, s.area || t.area, t.id);
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(mergeBrief(P(t.brief, {}), P(s.brief, {}))), t.id);
  changed(t.id, t.status === 'draft' ? 'instructor' : 'all');
  res.json(taskRow(taskOf(t.id), true));
});
// 작전지역 분석 (aetem IPB 1/5 — py/aozones: aetem ao_zones 그대로): 작전투명도의 경계선 (제대 · 좌우 부대 표기)으로 우리 대대 면
// (책임지역)을 자르고 전단선 · 전투초선 거리로 적지종심 · 경계 · 주방어 · 후방 구역을 나눈다 · 관심지역 = 책임지역을 옆 · 앞 · 뒤
// 여유 km (중대 커버) 넓힌 고리. 깊이 (경계지역 · 주방어 · 전방 한계)는 교관이 문제지에서 고친 값 (brief.zoneDepths), 없으면 aetem 기본.
const VENV_PY = path.join(PY_DIR, '..', '.venv', 'Scripts', 'python.exe');
const aoZonesRun = (input) => new Promise((resolve) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-aoz-'));
  const file = path.join(dir, 'in.json');
  fs.writeFileSync(file, JSON.stringify(input));
  execFile(fs.existsSync(VENV_PY) ? VENV_PY : (process.env.MDMP_PYTHON || 'python'), ['-I', path.join(PY_DIR, 'aozones', 'read.py'), file], { timeout: 60000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } },
    (err, stdout) => { fs.rm(dir, { recursive: true, force: true }, () => {}); try { resolve(JSON.parse(String(stdout).trim().split('\n').pop())); } catch { resolve(null); } });
});
const DEPTH_KEYS = ['security_depth_km', 'mba_depth_km', 'forward_limit_km'];
// IPB 1 작전지역 분석 (aetem IpbDashboard ① 그대로 — ipb_ao · ipb_zones 의 자동 도형 auto-…만 바꾼다, 교관이 그린 건 그대로):
//   책임지역 = 작전투명도의 지경선 (좌·우 대대 표기) 로 자른 대대 면 — 검붉은 실선, 채움 · 이름 없음 (aetem ao-sector) · 구역 넷은 이 면에서
//   작전지역 (AO) = 따로 있는 단순 고리 (aetem areas 'ao': 처음엔 대대 면을 단순화한 시드, 교관이 「작전지역 편집」으로 고치면 그것 = brief.aoManual)
//     — 하늘색 점선. 고친 작전지역이 있으면 구역도 그 고리로 자른다 (aetem ao_source operator)
//   관심지역 (AOI) = 책임지역을 옆·앞·뒤 여유 km 넓힌 고리 (노란 점선) · 교관이 고치면 brief.aoiManual
//   면이 안 나오면 (그 대대 표기가 지경선에 없음 · 지경선 없음): aetem 처럼 아무것도 그리지 않고 경고문을 그대로 (bundle.aoZones.warnings)
//   · 투명도에 지경선이 없는 명령서는 그림 판독이 자른 대대 구역 (bundle.sectors)
// 고리의 넓이 중심 (경위도 그대로 — 구역은 몇 km 라 충분)
const ringCenter = (ring) => {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length], k = x0 * y1 - x1 * y0;
    a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
  }
  return Math.abs(a) < 1e-12 ? ring[0] : [cx / (3 * a), cy / (3 * a)];
};
const openRing = (ring) => (ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring);
// 작전지역 시드: 대대 면 (지경선을 따라 수백 점) 을 Ramer–Douglas–Peucker 로 단순화 — 교관이 정점을 끌어 고칠 수 있는 고리 (aetem 의
// 「작전지역 10지점」처럼). tol m
const simplifyRing = (ring, tol = 80) => {
  const pts = openRing(ring);
  if (pts.length <= 8) return pts;
  const lat0 = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
  const xy = pts.map((p) => [p[0] * kx, p[1] * ky]);
  const far = (lo, hi) => {
    const [ax, ay] = xy[lo], [bx, by] = xy[hi], L = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, bi = -1;
    for (let i = lo + 1; i < hi; i++) { const [x, y] = xy[i]; const d = Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L; if (d > best) { best = d; bi = i; } }
    return [best, bi];
  };
  const keep = new Set([0, pts.length - 1]);
  const rdp = (lo, hi) => { const [best, bi] = far(lo, hi); if (best > tol) { keep.add(bi); rdp(lo, bi); rdp(bi, hi); } };
  rdp(0, pts.length - 1);
  const [best, bi] = far(0, pts.length - 1);   // 닫는 변 (끝 ↔ 처음) 쪽도
  if (best > tol && bi > 0) keep.add(bi);
  const out = [...keep].sort((p, q) => p - q).map((i) => pts[i]);
  return out.length >= 3 ? out : pts;
};
const unitKey = (u) => String(u || '').replace(/\s/g, '').replace(/^제/, '');
async function drawArea(id) {
  const t0 = taskOf(id);
  const b0 = P(t0.hq_bundle, null);
  if (!b0 || !['draft', 'scheduled'].includes(t0.status)) return;
  const br = P(t0.brief, {});
  const bn = Number(String(br.oursUnit || '').match(/(\d+)\s*대대/)?.[1]) || 1;
  const km = Math.min(20, Math.max(0, Number(br.aoiKm ?? 2) || 0));
  const depths = Object.fromEntries(DEPTH_KEYS.map((k) => [k, Number(br.zoneDepths?.[k])]).filter(([, v]) => Number.isFinite(v) && v > 0));
  // aetem 은 시트 이름이 정확히 「작전투명도」인 것을 읽는다
  const layers0 = (b0.drawing?.layers || []).map((l) => (/^작전\s*투명도$/.test(String(l.name || '').trim()) ? { ...l, name: '작전투명도' } : l));
  const shapes0 = (b0.drawing?.shapes || []).filter((x) => !(['ipb_ao', 'ipb_zones'].includes(x.layer) && /^auto-/.test(x.id)));
  const z = await aoZonesRun({ shapes: shapes0, layers: layers0, battalion: bn, params: { company_cover_km: km || 0.01, ...depths }, ...(br.aoManual?.length >= 3 ? { ao: { points: br.aoManual } } : {}) });
  if (z && br.aoiManual?.length >= 3) z.aoi = br.aoiManual;
  // 그 사이 바뀐 과제 위에
  const t = taskOf(id);
  const b = P(t.hq_bundle, null);
  if (!b || !['draft', 'scheduled'].includes(t.status)) return;
  const unit = br.oursUnit || `제${bn}대대`;
  // aetem 색: 작전지역 #3aa8ff 점선 · 관심지역 #e3c318 점선 · 책임지역 #b91c1c 실선
  const AO_ST = { stroke: '#3aa8ff', stroke_width: 3, stroke_dasharray: '10 5', fill_opacity: 0 };
  const AOI_ST = { stroke: '#e3c318', stroke_width: 3, stroke_dasharray: '8 5', fill_opacity: 0 };
  const SEC_ST = { stroke: '#b91c1c', stroke_width: 2.5, fill_opacity: 0 };
  const lb = (text, color) => ({ text, color, font: 'bold 12px system-ui', background: 'rgba(255,255,255,0.8)' });
  let area = [], zones = [];
  const sector = z?.sector?.length >= 3 ? openRing(z.sector) : null;
  if (sector) {
    const ao = br.aoManual?.length >= 3 ? br.aoManual : simplifyRing(sector);
    area = [{ id: 'auto-z-aoi', type: 'polygon', layer: 'ipb_ao', points: openRing(z.aoi || aoiOf(sector, km || 0.01)), style: AOI_ST, label: lb(`${unit} 관심지역 (AOI)`, '#8a6620') },
      { id: 'auto-z-ao', type: 'polygon', layer: 'ipb_ao', points: ao, style: AO_ST, label: lb(`${unit} 작전지역 (AO)`, '#2b6da8') }];
    // 책임지역 면 (이름 없음 — aetem) 과 구역 넷 · 구역 이름은 한가운데 글자 도형으로
    zones = [{ id: 'auto-z-sector', type: 'polygon', layer: 'ipb_zones', points: sector, style: SEC_ST },
      ...(z.zones || []).flatMap((q) => [...(q.rings || []).map((ring, i) => ({ id: `auto-z-${q.kind}-${i}`, type: 'polygon', layer: 'ipb_zones', points: ring,
        style: { stroke: q.color, stroke_width: 2, fill: q.color, fill_opacity: 0.22 } })),
        ...(q.rings?.[0]?.length >= 3 ? [{ id: `auto-z-${q.kind}-label`, type: 'label', layer: 'ipb_zones', points: [ringCenter(q.rings[0])], label: lb(`${q.label} ${q.area_km2} km²`, q.color) }] : [])])];
  } else if (b.sectors?.length) {
    const ours = b.sectors.find((x) => unitKey(x.unit) === unitKey(br.oursUnit));
    area = ours
      ? [{ id: 'auto-fig-aoi', type: 'polygon', layer: 'ipb_ao', points: aoiOf(ours.ao, km || 0.01), style: AOI_ST, label: lb(`${ours.unit} 관심지역 (AOI)`, '#8a6620') },
        { id: 'auto-fig-ao', type: 'polygon', layer: 'ipb_ao', points: br.aoManual?.length >= 3 ? br.aoManual : ours.ao, style: AO_ST, label: lb(`${ours.unit} 작전지역 (AO)`, '#2b6da8') }]
      // 우리 부대를 아직 안 골랐으면 그림 판독이 자른 대대 구역을 모두 후보로 (회색 점선 · 대대 이름) — 고르면 그 대대 것만 작전지역이 된다.
      // 골랐는데 그 대대 구역이 없으면 아무것도 그리지 않는다 (다른 대대 면을 우리 것처럼 보이지 않게)
      : !String(br.oursUnit || '').trim()
        ? b.sectors.map((x, i) => ({ id: 'auto-fig-cand' + i, type: 'polygon', layer: 'ipb_ao', points: x.ao, style: { stroke: '#6b7280', stroke_width: 2, stroke_dasharray: '6 4', fill_opacity: 0 }, label: lb(`${x.unit} 구역 (그림 판독 — 우리 부대를 고르세요)`, '#4b5563') }))
        : [];
  }
  const d = b.drawing || { shapes: [], layers: [] };
  d.shapes = [...(d.shapes || []).filter((x) => !(['ipb_ao', 'ipb_zones'].includes(x.layer) && /^auto-/.test(x.id))), ...area, ...zones];
  for (const [lid, name, color, n] of [['ipb_ao', '작전지역 · 관심지역', '#3aa8ff', area.length], ['ipb_zones', '책임지역 구역', '#b91c1c', zones.length]]) {
    if (n && !(d.layers || []).some((l) => l.id === lid)) d.layers = [...(d.layers || []), { id: lid, name, color, opacity: 1, visible: true }];
  }
  d.layers = (d.layers || []).filter((l) => l.id !== 'ipb_zones' || d.shapes.some((x) => x.layer === 'ipb_zones'));
  // 늘 남긴다 (면이 없어도 — 경고문 · 면이 닫히는 대대 목록을 화면이 보여 준다)
  const aoZones = z ? { battalion: bn, source: sector ? z.sector_source : 'none', aoSource: z.ao_source, aoiSource: br.aoiManual ? 'operator' : 'auto',
    aoPts: area.find((x) => x.id === 'auto-z-ao')?.points.length ?? 0, sectorPts: sector ? sector.length : 0, sectorKm2: sector ? z.sector_area_km2 : null, aoiPts: sector ? (z.aoi || []).length : 0,
    params: z.params, zones: sector ? (z.zones || []).map((q) => ({ kind: q.kind, label: q.label, area_km2: q.area_km2, color: q.color })) : [], warnings: z.warnings || [], battalions: Object.keys(z.sectors || {}) } : null;
  saveHq(t, { ...b, drawing: d, aoZones }, null, false);
}
// 전투편성 그림 → 전투편성표: 부록 문서에서 전투편성 부록 (anx-a · 제목 전투 편성) 의 그림 (odrawing kind picture) 을 찾아 py/diagram/taskorg.py
// (aetem task_org_read 포팅 — 칸 · 제대는 CV, 병과 · 글자는 사내 AI 1회) 로 읽고, 그 자리에 표 (제목 「전투편성표(판독 — 확인 필요)」) 를 넣는다.
// 이미 전투편성표 표가 있으면 (보관함 · 이미 판독) 그대로. 못 읽으면 그림을 그대로 두고 사유만 (report.why)
// 적 편제도 (부록 정보의 붉은 조직도 그림) 도 같은 판독기 (--side red) 로 읽어 「적 편제」 표로 바꾸고, 그 나무를 적 편제 (brief.enemyOob) 에
// 넣는다 — 명령서 본문에서 읽은 상급 · 주력 이름은 남기고, 편제도의 뿌리가 그 주력과 같은 제대면 이름을 잇는다.
const TASK_ORG_RE = /전투\s*편성/;
const ENEMY_ORG_RE = /적.*(편제|편성|방책)|편제.*적/;
const BR_NAME = { 121100: '보병', 121102: '기계화보병', 120500: '전차', 130300: '포병', 130301: '자주포', 130800: '박격포', 121300: '정찰', 140700: '공병', 111000: '통신', 130100: '방공', 140100: '화생방', 120400: '대전차', 992300: '방사포', 992100: '경보병', 121700: '특수', 161300: '의무', 161100: '정비', 163400: '보급' };
const ECH_NAME = { 22: '군단', 21: '사단', 18: '여단', 17: '연대', 16: '대대', 15: '중대', 14: '소대', 13: '반', 12: '분대', 11: '조' };
const treeRows = (nodes, depth) => (nodes || []).flatMap((n) => [{ unit: `${BR_NAME[n.branch] || '부대'}${ECH_NAME[n.echelon] || ''}${n.text ? ` (${n.text})` : ''}`, echelon: ECH_NAME[n.echelon] || '', count: Math.max(1, Number(n.count) || 1), note: n.text || '', depth: Math.min(4, depth), source: 'chart' }, ...treeRows(n.children, depth + 1)]);
function readOrgPicture(file, side) {
  return new Promise((resolve) => {
    execFile(fs.existsSync(VENV_PY) ? VENV_PY : (process.env.MDMP_PYTHON || 'python'), ['-I', path.join(PY_DIR, 'diagram', 'taskorg.py'), file, '--side', side], { timeout: 180000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } },
      (err, stdout, stderr) => { let j = null; try { j = JSON.parse(String(stdout || '').trim().split('\n').pop()); } catch { /* below */ } resolve(j || { error: (err && err.message) || String(stderr || '').slice(-300) || '판독 실패' }); });
  });
}
async function taskOrgTable(id, b, fitted = new Set()) {
  const doc = b.manual_opord?.annexDocRich;
  let blocks = doc?.content;
  if (!Array.isArray(blocks)) return null;
  const isHead = (x) => x.type === 'opara' && x.attrs?.indent === 0 && /^anx-[a-z]$/.test(String(x.attrs?.pid || ''));
  const headText = (x) => String(x.content?.[0]?.text || '');
  // 그림 (표 · 조직도) = kind picture, 또는 (옛 가져오기) 그림은 있는데 지도에 맞춘 적 없는 것 · 지도 그림 제목 (상황판 · 예상도 · 투명도) 은 아님
  const isPic = (x) => x.type === 'odrawing' && !fitted.has(x.attrs?.sheetId) && !/상황판|예상도|지도|투명도/.test(String(x.attrs?.title || ''))
    && (x.attrs?.kind === 'picture' || (b.sheetImages?.[x.attrs?.sheetId] && !b.sheetGeo?.[x.attrs?.sheetId]));
  // 부록마다 (전투편성 → 아군 표 · 정보 → 적 편제도) 그림 하나씩
  const jobs = [];
  for (let i = 0; i < blocks.length; i++) {
    if (!isHead(blocks[i])) continue;
    let end = blocks.findIndex((x, k) => k > i && isHead(x));
    if (end < 0) end = blocks.length;
    const part = blocks.slice(i, end);
    const blue = TASK_ORG_RE.test(headText(blocks[i])), red = /정보/.test(headText(blocks[i]));
    if (!blue && !red) continue;
    const title = blue ? '전투편성표' : '적 편제';
    if (part.some((x) => x.type === 'table' && (blue ? TASK_ORG_RE : /적\s*편제/).test(String(x.attrs?.title || '')))) continue;
    const pic = part.find((x) => isPic(x) && (blue || ENEMY_ORG_RE.test(String(x.attrs?.title || ''))));
    if (pic) jobs.push({ pic, side: blue ? 'blue' : 'red', title });
  }
  if (!jobs.length) return null;
  const reports = [];
  let enemyTree = null;
  for (const j of jobs) {
    const file = path.join(imgDir(id), j.pic.attrs.sheetId + '.jpg');
    if (!fs.existsSync(file)) continue;
    // 판독이 어떻게 실패해도 그림 판독 (지도 맞춤) 결과는 살린다 — 표만 못 넣고 사유를 남김
    try {
      const r = await readOrgPicture(file, j.side);
      if (!r.table?.content?.length) { reports.push({ sid: j.pic.attrs.sheetId, side: j.side, ok: false, why: r.error || '표가 비어 있음' }); continue; }
      const at = blocks.indexOf(j.pic);
      // 제목은 문서의 말로 — aetem 의 작업 표지 「(판독 — 확인 필요)」는 학생도 보는 문서에 넣지 않는다 (교관: 2026-10-28).
      // 그림에서 읽었다는 표시는 attrs.read (화면에 안 보임) 와 판독 결과 줄에만
      const table = { ...r.table, attrs: { ...(r.table.attrs || {}), title: j.title, read: true } };
      blocks = [...blocks.slice(0, at), table, ...blocks.slice(at + 1)];
      if (j.side === 'red' && r.report?.tree?.length) enemyTree = r.report.tree;
      reports.push({ sid: j.pic.attrs.sheetId, side: j.side, ok: true, ...(r.report || {}), tree: undefined });
    } catch (e) {
      reports.push({ sid: j.pic.attrs.sheetId, side: j.side, ok: false, why: e.message || String(e) });
    }
  }
  if (!reports.length) return null;
  return { doc: { ...doc, content: blocks }, report: reports.length === 1 ? reports[0] : reports[0], reports, enemyTree };
}
// 편제도의 나무 → 적 편제 줄 (본문에서 읽은 상급 · 주력 이름 유지: 뿌리가 주력과 같은 제대면 그 이름)
function mergeEnemyTree(oob, tree) {
  const rows = treeRows(tree, 0);
  if (!rows.length) return oob;
  const text = (oob || []).filter((u) => u.source !== 'chart' && u.source !== 'doctrine');
  const root = rows[0];
  const main = text.find((u) => u.echelon === root.echelon && /주력|상급/.test(u.note || ''));
  if (main) {
    const top = text.filter((u) => (u.depth || 0) <= (main.depth || 0));
    return [...top.map((u) => (u === main ? { ...u, note: root.note ? `${u.note} · ${root.note}` : u.note } : u)), ...rows.slice(1).map((u) => ({ ...u, depth: Math.min(4, (main.depth || 0) + u.depth) }))].slice(0, 80);
  }
  return [...text.filter((u) => (u.depth || 0) === 0 && u !== main), ...rows].slice(0, 80);
}
// ── 별지 그림 판독 (figureRead · 사내 AI): 그림마다 지도 맞춤 (교관이 손으로 맞춘 것은 그대로) · 부대 부호 (ids auto-fig-…) — one job per
// task at a time, its state in memory (GET /tasks/:id/hq/figures: none | running | done (report) | failed (error))
const figJobs = new Map();
async function figureJob(id) {
  if (figJobs.get(id)?.state === 'running') return;
  figJobs.set(id, { state: 'running', at: now() });
  changed(id, 'instructor');
  try {
    const b0 = P(taskOf(id).hq_bundle, null);
    if (!b0?.sheetImages) throw new HttpError(404, '별지 그림이 없습니다');
    // 보관함 투명도가 깔린 명령은 그림 판독이 도형을 더하지 않는다 (지도 맞춤 · 대대 구역만)
    // 다른 과제의 지도에 맞춘 별지 그림 (같은 바탕이면 그 맞춤을 쓴다)
    const others = [];
    for (const o of all('SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND id != ?', id)) {
      const ob = P(o.hq_bundle, null);
      for (const [sid, g] of Object.entries(ob?.sheetGeo || {})) { const file = path.join(imgDir(o.id), sid + '.jpg'); if (fs.existsSync(file)) others.push({ file, corners: g.corners }); }
    }
    const r = await readFigures(checkBundle(b0), imgDir(id), P(taskOf(id).brief, {}).units, { shapes: !libraryFor(b0.header), others: others.slice(0, 60) });
    // onto the order as it is now (the editors may have saved meanwhile)
    const t = taskOf(id);
    if (!['draft', 'scheduled'].includes(t.status) || !t.hq_bundle) throw new HttpError(409, '그 사이 과제가 바뀌었습니다');
    const b = checkBundle(P(t.hq_bundle, null));
    const shapes = [...b.drawing.shapes.filter((x) => !/^auto-fig-/.test(x.id)), ...r.shapes];
    const layers = [...b.drawing.layers];
    for (const l of r.layers) if (!layers.some((x) => x.id === l.id)) layers.push(l);
    const auto = new Set(b.geoAuto || []), sheetGeo = { ...(b.sheetGeo || {}) };
    for (const [sid, g] of Object.entries(r.sheetGeo)) if (!sheetGeo[sid] || auto.has(sid)) { sheetGeo[sid] = g; auto.add(sid); }
    // 보관함 (사람이 그린 투명도)이 있으면 작전지역도 그 그림의 것만 — 그림 판독이 자른 구역은 그 투명도와 기준이 달라 어긋난다.
    // 보관함 작전지역은 위치가 가장 가까운 판독 구역의 대대 이름을 받는다
    const libAo = libraryFor(b.header)?.areas?.find((x) => x.kind === 'ao' && x.points?.length >= 3);
    if (libAo && r.sectors.length) {
      const mid = (ps) => ps.reduce((m, p) => [m[0] + p[0] / ps.length, m[1] + p[1] / ps.length], [0, 0]);
      const c = mid(libAo.points);
      const near = r.sectors.slice().sort((x, y) => Math.hypot(...mid(x.ao).map((v, k) => v - c[k])) - Math.hypot(...mid(y.ao).map((v, k) => v - c[k])))[0];
      r.sectors = [{ unit: near.unit, ao: libAo.points.map((p) => [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]) }];
    }
    // 부록 가 전투편성의 그림 (표 · 조직도) → 전투편성표 (aetem 과업편성표 판독 — 부호 osym 칸). 교관: 「편제 이미지로 넣지 말라」
    const org = await taskOrgTable(id, b, new Set([...Object.keys(r.sheetGeo || {}), ...Object.keys(b.sheetGeo || {})]));
    const manual_opord = org ? { ...b.manual_opord, annexDocRich: org.doc } : b.manual_opord;
    saveHq(t, { ...b, manual_opord, drawing: { ...b.drawing, shapes, layers }, sheetGeo, geoAuto: [...auto], sectors: r.sectors }, null, false);
    // 적 편제도의 나무 → 적 편제 (saveHq 가 brief 를 다시 쓴 뒤에 — 교관이 손으로 넣은 줄이 있으면 그대로)
    if (org?.enemyTree) {
      const br = P(taskOf(id).brief, {});
      const hand = (br.enemyOob || []).filter((u) => u.source !== 'chart' && !/주력|상급|복종변경/.test(u.note || ''));
      if (!hand.length) { br.enemyOob = mergeEnemyTree(br.enemyOob, org.enemyTree); run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), id); }
    }
    drawArea(id);
    figJobs.set(id, { state: 'done', at: now(), report: r.report, sectors: r.sectors.map((x) => x.unit), library: !!libraryFor(b.header), taskOrg: org ? org.report : null });
  } catch (e) {
    figJobs.set(id, { state: 'failed', at: now(), error: e.message || String(e) });
  }
  changed(id, 'instructor');
}
flow.post('/tasks/:id/hq/figures', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  if (!figureEnabled) throw new HttpError(503, '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  if (!P(t.hq_bundle, null)?.sheetImages) throw new HttpError(404, '별지 그림이 없습니다 · 그림이 든 작전명령 문서 (HWPX)를 가져오세요');
  figureJob(t.id);
  res.json(figJobs.get(t.id));
});
flow.get('/tasks/:id/hq/figures', need('instructor'), (req, res) => res.json(figJobs.get(taskOf(req.params.id).id) || { state: 'none' }));
// 적 부대 배치 고치기 (적 상황 편집 — 표): { units: [{ id?, unit, lnglat, estimated }] } — the 적 부호 on the 적 sheets (적 작전예상도)
// become these: listed ones keep their 부호 (이름 · 위치 · 추정 바뀜), missing ones are removed, new ones (no id) are added as
// 부호 (u.sidc — 병과, 없으면 적 보병 중대) on the first 적 sheet. 적 부대 배치 is read back from the drawing (saveHq).
// 위치가 없는 부대 (lnglat null — aetem 상황판의 「미배치」: 적 편제에서 「＋ 적 부대 목록에 추가」한 부대) 는 부호 없이 brief.enemyUnplaced
// 에 남고 (id pend-…), 위치를 찍으면 부호가 된다.
const ECH_CODE = { 군단: '22', 사단: '21', 여단: '18', 연대: '17', 대대: '16', 중대: '15', 소대: '14' };
flow.put('/tasks/:id/hq/enemy', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  const b = P(t.hq_bundle, null);
  if (!b) throw new HttpError(404, '상급부대 계획이 없습니다');
  const list = Array.isArray(req.body?.units) ? req.body.units.slice(0, 200) : null;
  if (!list || !list.every((u) => u?.lnglat == null || okLL(u.lnglat))) throw new HttpError(400, '적 부대 위치가 올바르지 않습니다');
  const sheets = enemySheetsOf(b).length ? enemySheetsOf(b) : P(t.brief, {}).enemySheets || [];
  if (!sheets.length) throw new HttpError(409, '적 작전예상도 (적 시트)가 없습니다');
  const on = new Set(sheets);
  const isRed = (x) => on.has(x.layer) && x.type === 'unit' && (x.side === 'red' || String(x.sidc || '')[3] === '6');
  const isPend = (u) => /^pend-/.test(String(u.id || ''));
  const placed = list.filter((u) => u.lnglat != null);
  const byId = new Map(placed.filter((u) => u.id && !isPend(u)).map((u) => [String(u.id), u]));
  // 새 부대의 부호 (적 편제에서 배치한 부대 — 병과를 담은 2525D 20자리, 적으로 고정) · 없으면 적 보병 중대
  const redSidc = (x) => (/^\d{20}$/.test(String(x || '')) ? String(x).slice(0, 3) + '6' + String(x).slice(4) : '10061000151211000000');
  const sidcWith = (sidc, est, ech) => { const s = String(sidc || '10061000151211000000').padEnd(20, '0'); return s.slice(0, 6) + (est ? '1' : '0') + s[7] + (ech || s.slice(8, 10)) + s.slice(10); };
  const shapes = [];
  for (const x of b.drawing?.shapes || []) {
    if (!isRed(x)) { shapes.push(x); continue; }
    const u = byId.get(x.id);
    if (!u) continue;   // 표에서 지운 부대
    shapes.push({ ...x, designation: String(u.unit || '').split(' · ')[0].slice(0, 40), note: undefined, points: [u.lnglat.map(Number)], sidc: sidcWith(x.sidc, !!u.estimated, ECH_CODE[u.echelon]) });
  }
  const stamp = Date.now().toString(36);
  placed.filter((u) => !u.id || isPend(u)).forEach((u, i) => shapes.push({ id: `enemy-edit-${stamp}-${i}`, type: 'unit', side: 'red', layer: sheets[0], points: [u.lnglat.map(Number)],
    designation: String(u.unit || '적 부대').slice(0, 40), sidc: sidcWith(redSidc(u.sidc), !!u.estimated, ECH_CODE[u.echelon]) }));
  const br = P(t.brief, {});
  br.enemyUnplaced = list.filter((u) => u.lnglat == null).slice(0, 60).map((u, i) => ({ id: isPend(u) ? String(u.id).slice(0, 40) : `pend-${stamp}-${i}`, unit: String(u.unit || '적 부대').slice(0, 60),
    echelon: String(u.echelon || '').slice(0, 6), sidc: sidcWith(redSidc(u.sidc), !!u.estimated, ECH_CODE[u.echelon]), estimated: !!u.estimated, lnglat: null }));
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
  saveHq(taskOf(t.id), { ...b, drawing: { ...b.drawing, shapes } }, null, false);
  res.json(taskRow(taskOf(t.id), true));
});
// 별지 그림 지도에 맞추기: { sheet, corners | null (풀기), opacity }
flow.put('/tasks/:id/hq/geo', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  hqEditable(t);
  const b = P(t.hq_bundle, null);
  const sid = String(req.body?.sheet || '');
  if (!b || !b.sheetImages?.[sid]) throw new HttpError(404, '그 별지 그림이 없습니다');
  const g = req.body?.corners ? geoOne({ corners: req.body.corners, opacity: req.body.opacity }) : null;
  if (req.body?.corners && !g) throw new HttpError(400, '맞춘 위치가 올바르지 않습니다');
  const sheetGeo = { ...(b.sheetGeo || {}) };
  if (g) sheetGeo[sid] = g; else delete sheetGeo[sid];
  b.sheetGeo = sheetGeo;
  b.geoAuto = (b.geoAuto || []).filter((x) => x !== sid);
  run('UPDATE tasks SET hq_bundle = ?, hq_meta = ? WHERE id = ?', J(b), J({ ...P(t.hq_meta, {}), savedAt: new Date().toISOString() }), t.id);
  changed(t.id, t.status === 'draft' ? 'instructor' : 'all');
  res.json(taskRow(taskOf(t.id), true));
});
// a 별지 그림 — the same readers as the order below
flow.get('/tasks/:id/hq/img/:sheet', need(), (req, res) => {
  const t = syncStatus(taskOf(req.params.id));
  if (req.user.role !== 'instructor') {
    const visible = STUDENT_VISIBLE.includes(t.status) && t.status !== 'scheduled' && (P(t.targets, []).length === 0 || P(t.targets, []).includes(req.user.id));
    if (!visible) throw new HttpError(404, '과제가 없습니다');
  }
  const f = path.join(imgDir(t.id), String(req.params.sheet).replace(/[^\w-]/g, '') + '.jpg');
  if (!fs.existsSync(f)) throw new HttpError(404, '그림이 없습니다');
  res.set('cache-control', 'private, max-age=86400');
  res.sendFile(f);
});
// instructor: the whole bundle · student (task visible and open to read): the order and only the shown 투명도 sheets
flow.get('/tasks/:id/hq', need(), (req, res) => {
  const t = syncStatus(taskOf(req.params.id));
  if (!t.hq_bundle) throw new HttpError(404, '상급부대 계획이 없습니다');
  const b = P(t.hq_bundle, null);
  const show = P(t.hq_show, []);
  if (req.user.role === 'instructor') return res.json({ bundle: b, show });
  const visible = STUDENT_VISIBLE.includes(t.status) && t.status !== 'scheduled' && (P(t.targets, []).length === 0 || P(t.targets, []).includes(req.user.id));
  if (!visible) throw new HttpError(404, '과제가 없습니다');
  const on = new Set(show);
  const layers = b.drawing.layers.filter((l) => on.has(l.id)).map((l) => ({ ...l, visible: true }));
  res.json({ bundle: { ...b, drawing: { ...b.drawing, layers, shapes: b.drawing.shapes.filter((s) => on.has(s.layer)) } }, show });
});

// ── 답안지 (평가용): the instructor's model order — never sent to students; editable until the results are released
const keyEditable = (t) => { if (t.status === 'released') throw new HttpError(409, '결과가 공개된 과제의 답안지는 바꿀 수 없습니다'); };
flow.put('/tasks/:id/key', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  keyEditable(t);
  const b = checkBundle(req.body?.bundle);
  const meta = { ...metaOf(b, String(req.body?.name || P(t.key_meta, {})?.name || '답안지').slice(0, 120)), updatedAt: now() };
  run('UPDATE tasks SET key_bundle = ?, key_meta = ? WHERE id = ?', J(b), J(meta), t.id);
  res.json(taskRow(taskOf(t.id), true));
});
flow.delete('/tasks/:id/key', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  keyEditable(t);
  run('UPDATE tasks SET key_bundle = NULL, key_meta = NULL WHERE id = ?', t.id);
  res.json(taskRow(taskOf(t.id), true));
});
flow.get('/tasks/:id/key', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!t.key_bundle) throw new HttpError(404, '답안지가 없습니다');
  res.json({ bundle: P(t.key_bundle, null) });
});

// ── AI 비교 (답안 평가): the 답안지 (is_key submission in the student form · else the 답안지 문서 key_bundle for 7단계) ↔ this
// student's answer, item by item, by the company LLM (compare.js). Stored on the 1차 grade row (grades.ai) — a suggestion the
// instructor confirms on the screen; the instructor's own 등급 · 태그 are never written here. 교관 전용: the student result
// (GET /tasks/:id/result) picks its fields and never includes it.
const coasOf = (steps, overlays) => { const c = steps?.coa?.coas; const set = new Set(Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']); for (const o of overlays) if (o.coa !== 'common') set.add(String(o.coa)); return [...set].sort(); };
// 문제지 글 (AI 비교 · 치명적 오류 확인이 함께 본다): 상황 · 상급부대 명령 · 적 상황 · 우리 부대 과업
const problemText = (t) => {
  const br = P(t.brief, {});
  const ours = (br.units || []).find((u) => u.unit && u.unit === br.oursUnit);
  return [
    t.scenario && `상황: ${t.scenario}`,
    t.area && `작전 지역: ${t.area}`,
    (t.hq_order || br.mission) && `상급부대 계획 · 명령 (${t.hq_order_no || ''}):\n${String(t.hq_order || br.mission).slice(0, 3500)}`,
    (br.enemy || t.enemy_info) && `적 상황:\n${String(br.enemy || t.enemy_info).slice(0, 1500)}`,
    ours && `우리 부대 (${ours.unit}) 과업:\n${String(ours.text || '').slice(0, 800)}`
  ].filter(Boolean).join('\n\n');
};
async function runCompare(s, graderId) {
  if (s.status !== 'submitted') throw new HttpError(409, '제출된 답안만 비교합니다');
  const t = taskOf(s.task_id);
  const key = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  const keySteps = key ? P(key.steps, {}) : null;
  const keyFilled = !!key && keyHave(keySteps, overlaysOf(key.id), orgsOf(key.id)) >= KEY_MIN;
  const kb = t.key_bundle ? P(t.key_bundle, null) : null;
  const keyText = kb?.manual_opord?.nodes?.length ? orderText(kb) : '';
  // 도/서식만 그린 답안지도 비교한다 (그림 → 글, drawText.js)
  const keyDrawn = !!key && (overlaysOf(key.id).some((o) => (o.shapes || []).length) || orgsOf(key.id).length > 0);
  if (!keyFilled && !keyText && !keyDrawn) throw new HttpError(409, '답안지가 없습니다');
  if (!compareEnabled) throw new HttpError(503, '사내 AI 연결이 꺼져 있습니다 (MDMP_LLM_URL)');
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const steps = P(s.steps, {});
  const r = await compareAnswer({ task: t, rubric, steps, coas: coasOf(steps, overlaysOf(s.id)), keySteps: keyFilled ? keySteps : null, keyCoas: key ? coasOf(keySteps, overlaysOf(key.id)) : null, keyText,
    draw: { overlays: overlaysOf(s.id), orgs: orgsOf(s.id) }, keyDraw: key ? { overlays: overlaysOf(key.id), orgs: orgsOf(key.id) } : null, problem: problemText(t) });
  const ai = { at: now(), model: r.model, items: r.items, areas: r.areas, fatal: r.fatal, skipped: r.skipped, errors: r.errors, calls: r.calls, source: keyFilled ? 'keysub' : 'key_bundle' };
  const cur = gradeOf(s.id);
  if (cur) run('UPDATE grades SET ai = ? WHERE id = ?', J(ai), cur.id);
  else run("INSERT INTO grades (submission_id, grader_id, kind, updated_at, ai) VALUES (?, ?, 'first', ?, ?)", s.id, graderId, now(), J(ai));
  return ai;
}
flow.post(['/submissions/:id/compare', '/answers/:id/compare'], need('instructor'), async (req, res, next) => {
  try {
    const s = one('SELECT * FROM submissions WHERE id = ?', req.params.id);
    if (!s || s.is_key) throw new HttpError(404, '답안이 없습니다');
    const ai = await runCompare(s, req.user.id);
    run("UPDATE ai_jobs SET state = 'done', error = NULL, next_at = NULL, updated_at = ? WHERE submission_id = ?", now(), s.id);
    res.json({ ai, grade: gradeRow(gradeOf(s.id)) });
  } catch (e) { next(e.status ? e : new HttpError(424, e.message)); }
});

// ── 자동 AI 채점 (사용자 2026-11-10 「교관이 모범답안과 루브릭을 가지고 자동 ai 채점」): 제출되면 ai_jobs 에 한 줄 (api.js) → 한 번에 한 답안씩 사내 AI 로 비교.
//   결과는 교관이 누른 「AI 비교」 와 똑같이 grades.ai — 제안일 뿐 등급은 교관이 확인해야 들어간다. 모범답안이 없으면 기다렸다가 생기면 시작 (wait_key),
//   AI 서버가 안 되면 간격을 늘려 다시 (AI_RETRY 분, 다 쓰면 failed — 교관의 「AI 비교」 는 그대로 쓸 수 있다)
const AI_RETRY = [1, 5, 15, 30, 60];
const aiLater = (min) => new Date(Date.now() + min * 60000).toISOString();
const setAiJob = (sid, state, f = {}) => run('UPDATE ai_jobs SET state = ?, tries = ?, error = ?, next_at = ?, updated_at = ? WHERE submission_id = ?', state, f.tries || 0, f.error || null, f.nextAt || null, now(), sid);
run("UPDATE ai_jobs SET state = 'queued' WHERE state = 'running'"); // 서버가 채점 중에 꺼졌으면 다시
let aiRunning = false;
async function aiTick() {
  if (aiRunning || !compareEnabled) return;
  const j = one("SELECT * FROM ai_jobs WHERE state IN ('queued', 'wait_key') AND (next_at IS NULL OR next_at <= ?) ORDER BY created_at, submission_id LIMIT 1", now());
  if (!j) return;
  const s = one('SELECT * FROM submissions WHERE id = ?', j.submission_id);
  if (!s || s.status !== 'submitted') { run('DELETE FROM ai_jobs WHERE submission_id = ?', j.submission_id); return; }
  if (gradeOf(s.id)?.ai) { setAiJob(s.id, 'done'); return; } // 교관이 먼저 눌렀다
  const tell = (state) => emit('ai', { taskId: s.task_id, submissionId: s.id, state }, 'instructor');
  aiRunning = true;
  setAiJob(s.id, 'running', { tries: j.tries });
  try {
    const grader = one('SELECT grader_id AS id FROM grades WHERE submission_id = ? AND kind = ?', s.id, 'first') || one("SELECT id FROM users WHERE role = 'instructor' ORDER BY id LIMIT 1");
    await runCompare(s, grader.id);
    setAiJob(s.id, 'done');
    tell('done');
  } catch (e) {
    if (e.status === 409 && /답안지/.test(e.message)) {
      setAiJob(s.id, 'wait_key', { nextAt: aiLater(1) });
      if (j.state !== 'wait_key') tell('wait_key');
    } else {
      const tries = j.tries + 1;
      if (tries > AI_RETRY.length) { setAiJob(s.id, 'failed', { tries, error: String(e.message).slice(0, 300) }); tell('failed'); }
      else { setAiJob(s.id, 'queued', { tries, error: String(e.message).slice(0, 300), nextAt: aiLater(AI_RETRY[tries - 1]) }); tell('queued'); }
    }
  } finally { aiRunning = false; }
}
setInterval(() => { aiTick().catch((e) => console.error('자동 AI 채점', e)); }, 5000).unref();

// tasks that got their 상급부대 계획 before the 문제지 핵심 항목 existed: fill them once from the order
for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND (brief IS NULL OR brief = '{}')")) {
  const b = P(t.hq_bundle, null);
  if (b) run('UPDATE tasks SET brief = ? WHERE id = ?', J(mergeBrief({}, briefOf(b))), t.id);
}
// tasks whose order (문제지) predates syncOrderText: their 2·4·5단계 text follows the order (open ones only where it was empty)
for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND (status IN ('draft', 'scheduled') OR TRIM(hq_order) = '')")) {
  const b = P(t.hq_bundle, null);
  if (b?.manual_opord?.nodes?.length) syncOrderText(t.id, b);
}
// 그림에서 읽은 전투편성표의 작업 표지 제목 「전투편성표(판독 — 확인 필요)」 → 「전투편성표」 (한 번: 제목이 그런 표만)
for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle LIKE '%판독 — 확인 필요%'")) {
  const b = P(t.hq_bundle, null);
  const bl = b?.manual_opord?.annexDocRich?.content;
  if (!Array.isArray(bl)) continue;
  let n = 0;
  for (const x of bl) if (x.type === 'table' && /^전투편성표\s*\(판독/.test(String(x.attrs?.title || ''))) { x.attrs = { ...x.attrs, title: '전투편성표', read: true }; n++; }
  if (n) run('UPDATE tasks SET hq_bundle = ? WHERE id = ?', J(b), t.id);
}
// 적 편제에 가져오기가 자동으로 채워 넣던 교리 예하부대 (source doctrine) 를 뺀다 — 한 번만 (brief.oobDoctrineCleared). 2026-10-28 교관:
// 「적 상황에 왜 교리 표시하는겨」 · aetem 처럼 교리 예하부대는 교관이 누를 때만
for (const t of all("SELECT id, brief FROM tasks WHERE status IN ('draft', 'scheduled') AND brief LIKE '%\"doctrine\"%'")) {
  const br = P(t.brief, {});
  if (br.oobDoctrineCleared || !Array.isArray(br.enemyOob)) continue;
  br.enemyOob = br.enemyOob.filter((u) => u?.source !== 'doctrine');
  br.oobDoctrineCleared = true;
  run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id);
}
// 상급부대 명령 묶음은 있는데 명령 번호가 예시값 (「[연대] 작전명령 제n호」) 그대로인 과제: 묶음 이름으로 (1단계 카드 ↔ 문제지 일치)
for (const t of all('SELECT id, hq_meta, hq_order_no FROM tasks WHERE hq_meta IS NOT NULL')) {
  const m = P(t.hq_meta, {});
  const cur = String(t.hq_order_no || '').trim();
  if (m.header?.order_number || !m.name || (cur && !SEED_NO.test(cur))) continue;
  run('UPDATE tasks SET hq_order_no = ? WHERE id = ?', String(m.name).slice(0, 60), t.id);
}
// orders read with an older orderGeo (draft · scheduled): read their coordinates again — 별지 투명도 · 적 편제 · 작전지역
for (const t of all("SELECT id, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL AND status IN ('draft', 'scheduled')")) {
  const b = P(t.hq_bundle, null);
  if (!b?.manual_opord?.nodes?.length || b.geoRev === GEO_REV) continue;
  if (!JSON.stringify(b.drawing || {}).includes('"auto')) continue;
  try { readOrderGeo(t.id, checkBundle(b)); } catch (e) { console.error('orderGeo', t.id, e.message); }
  // 그림 판독을 한 적 있으면 (예전 판으로) 다시 판독 — 펜 선 · 대대 구역 · 적 편제 트리
  if (figureEnabled && b.sheetImages && b.geoAuto?.length) figureJob(t.id);
}
