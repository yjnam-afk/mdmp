// 실시간 연동: the server's change stream (GET /api/live, Server-Sent Events) → window event 'mdmp:change'
// with detail { type: 'submitted'|'graded'|'task'|'question'|'answer'|'learn', taskId, … }.
// The stream reconnects by itself (EventSource retry); startLive / stopLive follow login / logout.
import { useEffect, useRef } from 'react';
import { getToken } from './api.js';
import { serverBase } from './offline.js';

let es = null;
let wanted = false;
// a page leaving (or kept in the back/forward cache) must release its stream — the browser allows only ~6 open
// connections per server, and leftover streams would stall the next pages
window.addEventListener('pagehide', () => { if (es) { es.close(); es = null; } });
window.addEventListener('pageshow', (e) => { if (e.persisted && wanted) startLive(); });
export function startLive() {
  if (es) { es.close(); es = null; }
  wanted = true;
  const t = getToken();
  if (!t || typeof EventSource === 'undefined') return;
  es = new EventSource(serverBase() + '/api/live?token=' + encodeURIComponent(t));
  es.addEventListener('change', (e) => {
    let d = null;
    try { d = JSON.parse(e.data); } catch { return; }
    window.dispatchEvent(new CustomEvent('mdmp:change', { detail: d }));
  });
}
export function stopLive() { wanted = false; if (es) { es.close(); es = null; } }

// run fn(detail) on every change (latest fn, no resubscribe per render)
export function useLive(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = (e) => ref.current(e.detail);
    window.addEventListener('mdmp:change', h);
    return () => window.removeEventListener('mdmp:change', h);
  }, []);
}
