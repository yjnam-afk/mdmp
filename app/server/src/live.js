// 실시간 연동: one Server-Sent Events stream per logged-in page (GET /api/live?token=…).
// emit(type, data, to) pushes a change to the pages that should see it:
//   to = 'instructor' | 'student' | 'all' | { user: id } | (user) => bool (과제 대상 학생만 — tasks/model toTask)
// Events: submitted · graded · task · question · answer · learn (data carries taskId and what changed).
import { one } from './db.js';

const clients = new Set(); // { res, user }

export function liveRoute(req, res) {
  const t = String(req.query.token || '');
  const u = t && one('SELECT u.id, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', t);
  if (!u) return res.status(401).end();
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  const c = { res, user: u };
  clients.add(c);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(c); });
}

// 비활성화 · 삭제된 계정: 열린 스트림을 닫는다 (다시 붙으려 하면 401) — 원격 e18893e 에서 옮김
export function dropUser(id) {
  for (const c of clients) if (c.user.id === id) { try { c.res.end(); } catch { /* closed */ } clients.delete(c); }
}

// 교관에게 가는 알림이 과제를 말하면 (data.taskId) 그 과제의 교관에게만 — 출제 교관 · 2차 채점을 맡은 교관
//   (사용자 2026-11-19 「출제한 교관만 봐야하잖아」: 제출 · 채점 · 질문 · AI 알림이 교관 모두에게 갔다). 지운 과제 (줄 없음) 는 교관 모두
const taskInstructor = (taskId) => {
  const t = one('SELECT created_by FROM tasks WHERE id = ?', taskId);
  if (!t) return () => true;
  return (u) => Number(t.created_by) === Number(u.id) || !!one("SELECT 1 x FROM grades g JOIN submissions s ON s.id = g.submission_id WHERE s.task_id = ? AND g.kind = 'first' AND g.second_req = 1 AND g.second_to = ? LIMIT 1", taskId, u.id);
};
export function emit(type, data, to = 'all') {
  const msg = `event: change\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const mine = to === 'instructor' && data?.taskId != null ? taskInstructor(data.taskId) : null;
  for (const c of clients) {
    const ok = to === 'all' || (typeof to === 'function' ? to(c.user) : typeof to === 'string' ? c.user.role === to && (!mine || mine(c.user)) : c.user.id === to.user);
    if (ok) { try { c.res.write(msg); } catch { clients.delete(c); } }
  }
}
