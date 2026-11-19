// 관리자 웹 · 반 관리 (사용자 2026-11-19 「어드민에서 반 이름을 설정하게 해주면 되잖아. 우리는 모르는 부분이니까」 ·
//   「학생들 반을 넣어주고, 반 담당 교관을 넣으면」 · 「교관이 무조건 한명이다..는 아니지?」):
//   반 = 이름만 (관리자가 정함) · 학생은 한 반 (users.class_id) · 반 하나에 담당 교관 여럿 · 교관 하나가 여러 반 (class_instructors)
import express from 'express';
import { one, all, run, tx, now } from '../db.js';
import { HttpError } from '../http.js';
import { needAdmin } from './guard.js';

export const adminClasses = express.Router();
const NAME_MAX = 30;
const classOut = (c) => ({
  id: c.id, name: c.name, createdAt: c.created_at, updatedAt: c.updated_at,
  students: one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND class_id = ?", c.id).n,
  instructors: all("SELECT u.id, u.name, u.serial AS sn, u.active FROM class_instructors ci JOIN users u ON u.id = ci.user_id WHERE ci.class_id = ? ORDER BY u.name", c.id).map((u) => ({ ...u, id: String(u.id), active: !!u.active }))
});
const classOf = (id) => { const c = one('SELECT * FROM classes WHERE id = ?', Number(id)); if (!c) throw new HttpError(404, '없는 반입니다'); return c; };
function checkName(name, exceptId = 0) {
  if (!name) throw new HttpError(400, '반 이름을 입력하세요.');
  if (name.length > NAME_MAX) throw new HttpError(400, `반 이름은 ${NAME_MAX}자 이내로 입력하세요.`);
  if (one('SELECT id FROM classes WHERE lower(name) = lower(?) AND id != ?', name, exceptId)) throw new HttpError(409, '이미 있는 반 이름입니다.');
}
// 담당 교관: 교관 계정만 (비활성도 둘 수 있다 — 다시 쓰면 그대로)
const setInstructors = (cid, ids) => {
  run('DELETE FROM class_instructors WHERE class_id = ?', cid);
  for (const id of [...new Set((ids || []).map(Number))]) if (one("SELECT 1 x FROM users WHERE id = ? AND role = 'instructor'", id)) run('INSERT INTO class_instructors (class_id, user_id) VALUES (?, ?)', cid, id);
};

adminClasses.get('/classes', needAdmin(), (_req, res) => res.json(all('SELECT * FROM classes ORDER BY name, id').map(classOut)));
adminClasses.post('/classes', needAdmin(), (req, res) => {
  const name = String(req.body?.name || '').trim();
  checkName(name);
  const t = now();
  const id = tx(() => { const r = run('INSERT INTO classes (name, created_at, updated_at) VALUES (?, ?, ?)', name, t, t); if (Array.isArray(req.body?.instructors)) setInstructors(r.lastInsertRowid, req.body.instructors); return r.lastInsertRowid; });
  res.json(classOut(classOf(id)));
});
adminClasses.put('/classes/:id', needAdmin(), (req, res) => {
  const c = classOf(req.params.id);
  const name = String(req.body?.name ?? c.name).trim();
  checkName(name, c.id);
  tx(() => {
    run('UPDATE classes SET name = ?, updated_at = ? WHERE id = ?', name, now(), c.id);
    if (Array.isArray(req.body?.instructors)) setInstructors(c.id, req.body.instructors);
  });
  res.json(classOut(classOf(c.id)));
});
// 지우기: 학생은 「반 없음」 · 담당 교관 줄 · 과제 대상의 그 반은 뺀다 (과제 · 답안은 그대로)
adminClasses.delete('/classes/:id', needAdmin(), (req, res) => {
  const c = classOf(req.params.id);
  tx(() => {
    run('UPDATE users SET class_id = NULL WHERE class_id = ?', c.id);
    run('DELETE FROM class_instructors WHERE class_id = ?', c.id);
    for (const t of all("SELECT id, target_classes FROM tasks WHERE target_classes != '[]'")) {
      let L = []; try { L = JSON.parse(t.target_classes); } catch { /* 깨진 값 */ }
      const keep = L.filter((x) => Number(x) !== c.id);
      if (keep.length !== L.length) run('UPDATE tasks SET target_classes = ? WHERE id = ?', JSON.stringify(keep), t.id);
    }
    run('DELETE FROM classes WHERE id = ?', c.id);
  });
  res.json({ ok: true });
});
// 학생 여럿의 반 바꾸기 (일괄 · 한 명) — classId null = 반 없음
adminClasses.post('/classes/assign', needAdmin(), (req, res) => {
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number))].filter(Boolean);
  if (!ids.length) throw new HttpError(400, '학생을 고르세요');
  const cid = req.body?.classId == null || req.body.classId === '' ? null : classOf(req.body.classId).id;
  const n = tx(() => ids.reduce((k, id) => k + Number(run("UPDATE users SET class_id = ?, updated_at = ? WHERE id = ? AND role = 'student'", cid, now(), id).changes || 0), 0));
  res.json({ done: n });
});
// 교관 한 명의 담당 반 (교관 계정 수정 창)
adminClasses.put('/instructors/:id/classes', needAdmin(), (req, res) => {
  const u = one("SELECT id FROM users WHERE id = ? AND role = 'instructor'", Number(req.params.id));
  if (!u) throw new HttpError(404, '없는 교관입니다');
  const want = new Set((Array.isArray(req.body?.classes) ? req.body.classes : []).map(Number));
  tx(() => {
    run('DELETE FROM class_instructors WHERE user_id = ?', u.id);
    for (const cid of want) if (one('SELECT 1 x FROM classes WHERE id = ?', cid)) run('INSERT INTO class_instructors (class_id, user_id) VALUES (?, ?)', cid, u.id);
  });
  res.json({ ok: true });
});
