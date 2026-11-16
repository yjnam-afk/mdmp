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

export function emit(type, data, to = 'all') {
  const msg = `event: change\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  for (const c of clients) {
    const ok = to === 'all' || (typeof to === 'function' ? to(c.user) : typeof to === 'string' ? c.user.role === to : c.user.id === to.user);
    if (ok) { try { c.res.write(msg); } catch { clients.delete(c); } }
  }
}
