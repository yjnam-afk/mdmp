// 상급부대 계획 of a task (oplan-bundle/1 — GET /tasks/:id/hq; students get only the shown 투명도 sheets), cached per task
// and file: hqBundle(task, rerender) → the bundle, or null while loading (rerender() runs once it arrives).
import { useState } from 'react';
import { api, getToken } from './api.js';

const cache = new Map();
const last = new Map(); // 과제 → 마지막으로 받은 묶음
export function hqBundle(task, rerender) {
  if (!task?.hq) return null;
  const key = `${task.id}:${task.hq.name}:${task.hq.exportedAt}:${task.hq.savedAt || ''}`;
  let c = cache.get(key);
  if (!c) {
    c = { b: null };
    c.p = api.get(`/tasks/${task.id}/hq`).then((r) => { c.b = r.bundle; }).catch(() => { cache.delete(key); });
    cache.set(key, c);
  }
  if (!c.b && rerender) c.p.then(rerender);
  // 새 묶음을 받는 동안에는 바로 앞의 묶음을 그대로 보여 준다 — 저장할 때마다 (구역 깊이 · 관심지역 여유 …) 화면이 「불러오는 중」 으로
  //   비워져 맨 위로 올라갔다 (사용자 2026-12-03 「바꿀 때마다 화면 리셋되면서 맨 위로 스크롤이 올라가」)
  if (c.b) last.set(task.id, c.b);
  return c.b || last.get(task.id) || null;
}

// 적 상황 is given as 투명도: the sheets the instructor marked (task.brief.enemySheets), else the sheets of the 정보 부록
// (적 작전예상도 …), else sheets named 적…
export function enemySheets(bundle, task) {
  if (Array.isArray(task?.brief?.enemySheets)) return task.brief.enemySheets;
  const ax = (bundle?.manual_opord?.annexes || []).find((a) => a.id === 'anx-b' || a.title === '정보');
  const ids = new Set();
  const walk = (ss) => (ss || []).forEach((s) => { ids.add('sheet_' + s.id); walk(s.sheets); });
  if (ax) walk(ax.sheets);
  const layers = bundle?.drawing?.layers || [];
  const hit = layers.filter((l) => ids.has(l.id));
  return (hit.length ? hit : layers.filter((l) => /^적/.test(l.name || ''))).map((l) => l.id);
}
// 작전지역 · 관심지역 층 (적 상황 투명도는 빼고): 1단계 작전지역 지도 · 방책도 편집기 밑그림
export const aoSheets = (bundle, enemyIds) => (bundle.drawing?.layers || []).filter((l) => !enemyIds.includes(l.id) && (l.id === 'ipb_ao' || /작전지역|관심지역|책임지역/.test(l.name || ''))).map((l) => l.id);

// 별지 그림 (문서에서 가져온 투명도 그림 · bundle.sheetImages { sheetId: rev }): fetched with the login token (an <img> can't
// send it) into object URLs, cached per task · sheet · revision. hqImages(taskId, bundle, rerender) → { sheetId: url } of the
// ones loaded so far (rerender() runs as each arrives) · useHqImages(taskId, bundle) for function components.
const imgCache = new Map();
export function hqImages(taskId, bundle, rerender) {
  const out = {};
  for (const [sid, rev] of Object.entries(bundle?.sheetImages || {})) {
    const key = `${taskId}:${sid}:${rev}`;
    let c = imgCache.get(key);
    if (!c) {
      c = { url: null };
      c.p = fetch(`/api/tasks/${taskId}/hq/img/${encodeURIComponent(sid)}`, { headers: { authorization: 'Bearer ' + getToken() } })
        .then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) c.url = URL.createObjectURL(b); }).catch(() => {});
      imgCache.set(key, c);
    }
    if (c.url) out[sid] = c.url;
    else if (rerender) c.p.then(rerender);
  }
  return out;
}
export function useHqImages(taskId, bundle) {
  const [, tick] = useState(0);
  return hqImages(taskId, bundle, () => tick((n) => n + 1));
}
// the 정보 부록's 별지 that have a picture (적 작전예상도 …) — 적 상황 · 정보
export function enemyImageSheets(bundle) {
  const ax = (bundle?.manual_opord?.annexes || []).find((a) => a.id === 'anx-b' || a.title === '정보');
  const ids = new Set();
  const walk = (ss) => (ss || []).forEach((s) => { ids.add(s.id); walk(s.sheets); });
  if (ax) walk(ax.sheets);
  return Object.keys(bundle?.sheetImages || {}).filter((sid) => ids.has(sid));
}
