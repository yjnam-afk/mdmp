// The logged-in student's answer to one task, shared by every screen of that task.
// 자동 저장: each change is applied at once, kept on this device (localStorage) and sent to the server after a short pause;
// when the server can't be reached the change waits on the device and is sent on the next change / when back online
// (「단말 저장됨 · 동기화 대기」). Step time: the minutes spent on a step are sent with that step's saves.
// key: the task's 답안지 (교관 모범답안, GET /tasks/:id/keysub) — same form, same screens, same autosave.
import { useEffect, useState } from 'react';
import { api, getToken } from './api.js';
import { progress, stepOutputs, coaAddSteps, coaDeleteSteps, coaRenumber, mainCoaOf } from '../../../shared/mdmp.js';
import { offlineOn, isNetError, enqueue, outboxAll, outboxFor, outboxCount, outboxDelete, outboxReject, putCache } from './offline.js';
import { taskDone } from './appNotify.js';

const stores = new Map();
const PENDING = (sid) => 'mdmp.pending.' + sid;
const readPending = (sid) => { try { return JSON.parse(localStorage.getItem(PENDING(sid)) || '{}'); } catch { return {}; } };
// 이 단말에 저장만 되고 아직 서버로 못 간 답안 변경 수 (학생 메인 머리줄 「동기화 대기 n건」 — 로그인 화면에서 옮김)
export const pendingCount = (sids) => sids.reduce((n, sid) => n + Object.keys(readPending(sid)).length + outboxCount(sid), 0);
// 이 단말의 보낼 것 전부 (과제 화면 밖 · 로그아웃 확인)
const pendingSids = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('mdmp.pending.')) out.push(k.slice(13)); } } catch { /* 저장 불가 */ } return out; };
export const totalPending = () => pendingSids().reduce((n, sid) => n + Object.keys(readPending(sid)).length, 0) + outboxCount();
// 답안의 방책 번호들 (3단계 steps.coa.coas · 없으면 1 · 2 · 3) — 도/서식 편집기 · 보관함 · 지도 칸 머리줄
export const coasOf = (sub) => { const c = sub?.steps?.coa?.coas; return Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; };
// 방책 번호 전부: 3단계 방책 + 도/서식을 그린 방책 (공통 빼고), 차례대로 — 답안 평가 · 평가 결과의 방책 고르기
// 승인된 방책 (승인 칩 → 결심 → 건의 → 4단계 분석 방책 → 첫 방책) — 답안 목록 · 학습자료 · 학생 평가 결과 · 학습자료집
//   규칙은 shared/mdmp.js mainCoaOf 하나 (7단계 · AI 비교 · 교관 답안 보기와 같게 — 전에는 승인 칩을 보지 않았다)
export const approvedCoaOf = (steps = {}) => mainCoaOf(steps);
export const coasAll = (sub) => {
  const c = sub.steps?.coa?.coas;
  const set = new Set(Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']);
  for (const o of sub.overlays || []) if (o.coa !== 'common') set.add(String(o.coa));
  return [...set].sort();
};
const writePending = (sid, p) => { try { Object.keys(p).length ? localStorage.setItem(PENDING(sid), JSON.stringify(p)) : localStorage.removeItem(PENDING(sid)); } catch { /* storage blocked */ } };

// view: 교관이 학생 답안을 학생 화면 그대로 연다 (읽기 전용, GET /submissions/:id — 답안 평가 「학생 원본 보기」)
function createStore(taskId, key = false, view = null) {
  let state = { loading: true, error: null, task: null, sub: null, save: 'saved' };
  const subs = new Set();
  const emit = () => subs.forEach((f) => f(state));
  const set = (p) => { state = { ...state, ...p }; emit(); };
  let timer = null;
  let lastTick = Date.now();

  // counted against the task's 요구 산출물 · 도/서식 (task.need)
  const recompute = (sub, task = state.task) => ({ ...sub, progress: progress(sub.steps, sub.overlays, sub.orgs, task?.need), outputs: stepOutputs(sub.steps, sub.overlays, sub.orgs, task?.need) });
  async function flush() {
    clearTimeout(timer); timer = null;
    const sub = state.sub;
    if (!sub || sub.status === 'submitted') return;
    if (offlineOn() && outboxCount(sub.id)) { await drainOutbox(); if (outboxCount(sub.id)) { set({ save: 'offline' }); return; } }
    const pend = readPending(sub.id);
    const keys = Object.keys(pend);
    if (!keys.length) return;
    set({ save: 'saving' });
    try {
      for (const key of keys) {
        const { data, minutes } = pend[key];
        await api.put(`/submissions/${sub.id}/steps`, { key, data, minutes });
        const cur = readPending(sub.id);
        if (cur[key] && JSON.stringify(cur[key].data) === JSON.stringify(data)) { delete cur[key]; writePending(sub.id, cur); }
      }
      set({ save: Object.keys(readPending(sub.id)).length ? 'saving' : 'saved' });
      snapshot();
    } catch {
      set({ save: 'offline' });
    }
  }
  async function load() {
    try {
      // view 'L<번호>' = 학생이 학습자료의 답안을 연다 (GET /tasks/:id/learn/answer/:sub — 이름 가림)
      const r = await api.get(view ? (String(view).startsWith('L') ? `/tasks/${taskId}/learn/answer/${String(view).slice(1)}` : `/submissions/${view}`) : key ? `/tasks/${taskId}/keysub` : `/tasks/${taskId}/mine`);
      if (view) { set({ loading: false, task: r.task, sub: recompute(r.submission, r.task), save: 'saved' }); return; } // 보기만 — 대기열 · 단말 저장 없음
      // a change made offline earlier is laid over the server copy, then sent
      const pend = readPending(r.submission.id);
      // 전송 대기열의 작업 (도/서식 · 방책 추가 · 제출 …) 도 순서대로 얹는다 — 앱을 껐다 켜도 작성한 그대로
      const ops = offlineOn() ? await outboxFor(r.submission.id) : [];
      const base = ops.reduce(applyOp, r.submission);
      const steps = { ...base.steps };
      for (const [k, p] of Object.entries(pend)) steps[k] = { ...(steps[k] || {}), ...p.data };
      const waiting = Object.keys(pend).length || ops.length;
      set({ loading: false, task: r.task, sub: recompute({ ...base, steps }, r.task), save: waiting ? 'offline' : 'saved' });
      if (waiting) flush();
    } catch (e) { set({ loading: false, error: e }); }
  }
  // 단말에 둘 지금 모습 (대기열이 비었을 때만 — 대기열 작업은 load 가 얹으므로 두 번 적용되지 않게)
  const mineUrl = () => (key ? `/api/tasks/${taskId}/keysub` : `/api/tasks/${taskId}/mine`);
  const snapshot = async () => { if (!offlineOn() || !state.sub) return; if ((await outboxFor(state.sub.id)).length) return; await putCache(mineUrl(), { task: state.task, submission: state.sub }); };
  // 서버에 닿지 못한 쓰기를 대기열로: 첫 작업 전에 지금 모습을 남기고, 화면에는 바로 반영한다
  async function queue(kind, url, method, body, opKey) {
    await snapshot();
    const op = { sid: state.sub.id, kind, url, method, body, key: opKey, storeKey: (key ? 'key:' : '') + taskId, reload: mineUrl() };
    await enqueue(op);
    set({ sub: recompute(applyOp(state.sub, op)), save: 'offline' });
    clearTimeout(timer); timer = setTimeout(flush, 3000);
    return op;
  }
  // 안 보낸 글 답안을 대기열로 옮긴다 — 방책 번호가 바뀌거나 제출하기 전의 내용이 그 작업보다 먼저 가도록
  async function pendingToOutbox() {
    const sid = state.sub.id, pend = readPending(sid);
    for (const [k, p] of Object.entries(pend)) await queue('step', `/submissions/${sid}/steps`, 'PUT', { key: k, data: p.data, minutes: p.minutes });
    writePending(sid, {});
  }
  // 먼저 서버로, 닿지 않으면 대기열로. 앞선 작업이 남아 있으면 순서를 지키려고 바로 대기열로
  async function write(kind, url, method, body, opKey, online) {
    if (offlineOn() && outboxCount(state.sub.id)) return queue(kind, url, method, body, opKey);
    try { return await online(); }
    catch (e) { if (!offlineOn() || !isNetError(e)) throw e; return queue(kind, url, method, body, opKey); }
  }
  const opId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  window.addEventListener('online', () => flush());
  window.addEventListener('mdmp:change', (e) => { if (e.detail?.type === 'task' && String(e.detail.taskId) === String(taskId)) load(); });
  return {
    get: () => state,
    key: (key ? 'key:' : '') + taskId,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    load,
    reload: load,
    // merge a patch into one step's data (rcv | msn | coa | war | dec | ord)
    saveStep(key, patch) {
      const sub = state.sub;
      if (!sub || sub.status === 'submitted') return;
      const steps = { ...sub.steps, [key]: { ...(sub.steps[key] || {}), ...patch } };
      set({ sub: recompute({ ...sub, steps }), save: 'saving' });
      const pend = readPending(sub.id);
      const mins = Math.min(5, Math.round((Date.now() - lastTick) / 60000));
      if (mins >= 1) lastTick = Date.now();
      pend[key] = { data: { ...(pend[key]?.data || {}), ...patch }, minutes: (pend[key]?.minutes || 0) + mins };
      writePending(sub.id, pend);
      clearTimeout(timer);
      timer = setTimeout(flush, 600);
    },
    // 도/서식 · 전투편성 versions
    // geo: { layer, coa, name, format:'geo', shapes, layers, auto } — an 자동 저장 version comes back with the same id (updated)
    async saveOverlay(body) {
      const url = `/submissions/${state.sub.id}/overlays`;
      const r = await write('overlay', url, 'POST', body, `ov:${body.layer}:${body.coa}`, async () => {
        const o = await api.post(url, body);
        set({ sub: recompute({ ...state.sub, overlays: [...state.sub.overlays.filter((x) => x.id !== o.id), o] }) });
        snapshot();
        return o;
      });
      return r.kind ? latestOf(state.sub.overlays, (x) => x.layer === body.layer && String(x.coa) === String(body.coa)) : r;
    },
    async saveOrg({ coa, units, auto = false }) {
      const url = `/submissions/${state.sub.id}/orgs`, body = { coa, units, auto };
      const r = await write('org', url, 'POST', body, `org:${coa}`, async () => {
        const o = await api.post(url, body);
        set({ sub: recompute({ ...state.sub, orgs: [...state.sub.orgs.filter((x) => x.id !== o.id), o] }) });
        snapshot();
        return o;
      });
      return r.kind ? latestOf(state.sub.orgs, (x) => String(x.coa) === String(coa)) : r;
    },
    // 도/서식 보관함 「삭제」: 그 방책의 그 도/서식 (모든 버전) · layer 'org' = 전투편성 — 연결이 있을 때만 (지우기는 대기열에 두지 않는다)
    async deleteSheet({ layer, coa }) {
      await flush();
      await api.post(`/submissions/${state.sub.id}/sheet/delete`, { layer, coa: String(coa) });
      if (layer !== 'org') { try { localStorage.removeItem(`mdmp.ovgeo.${state.sub.id}.${layer}.${coa}`); } catch { /* blocked */ } } // 이 기기의 임시 저장 (screens/overlay/doc.js DKEY) 도
      set({ sub: recompute(layer === 'org' ? { ...state.sub, orgs: state.sub.orgs.filter((x) => String(x.coa) !== String(coa)) } : { ...state.sub, overlays: state.sub.overlays.filter((x) => !(x.layer === layer && String(x.coa) === String(coa))) }) });
      snapshot();
    },
    // 방책 추가: 서버가 그 번호에 남은 것을 비우고 더한다 · 이 기기의 안 보낸 도/서식 (지운 방책 것) 도 버린다
    async addCoa(coa) {
      await flush();
      const url = `/submissions/${state.sub.id}/coa/add`, body = { coa: String(coa), opId: opId() };
      const offline = async () => { await pendingToOutbox(); moveDrafts(state.sub.id, (k) => (k === String(coa) ? null : k)); await queue('coa-add', url, 'POST', body); return { ok: true, coas: state.sub.steps.coa.coas }; };
      if (offlineOn() && (outboxCount(state.sub.id) || Object.keys(readPending(state.sub.id)).length)) return offline();
      try {
        const r = await api.post(url, body);
        moveDrafts(state.sub.id, (k) => (k === String(coa) ? null : k));
        await load();
        return r;
      } catch (e) { if (!offlineOn() || !isNetError(e)) throw e; return offline(); }
    },
    // 방책 삭제 (뒤 번호 당김 — 서버가 steps · 도/서식 · 전투편성을 한 번에 옮긴다) → 다시 읽기 · 이 기기의 안 보낸 도/서식도 같이 당긴다
    async deleteCoa(coa) {
      await flush();
      const n = Number(coa);
      const url = `/submissions/${state.sub.id}/coa/delete`, body = { coa: String(coa), opId: opId() };
      const shift = () => moveDrafts(state.sub.id, (k) => (Number(k) === n ? null : /^[1-9]$/.test(k) && Number(k) > n ? String(Number(k) - 1) : k));
      const offline = async () => { await pendingToOutbox(); shift(); await queue('coa-delete', url, 'POST', body); return { ok: true, coas: state.sub.steps.coa.coas }; };
      if (offlineOn() && (outboxCount(state.sub.id) || Object.keys(readPending(state.sub.id)).length)) return offline();
      try {
        const r = await api.post(url, body);
        shift();
        await load();
        return r;
      } catch (e) { if (!offlineOn() || !isNetError(e)) throw e; return offline(); }
    },
    async submit() {
      await flush();
      if (!key && !view) taskDone(taskId); // 마감 예약 알림 지움 (앱 알림 — 오프라인 대기 제출도)
      const url = `/submissions/${state.sub.id}/submit`;
      const offline = async () => { await pendingToOutbox(); await queue('submit', url, 'POST', {}); return state.sub; };
      if (offlineOn() && (outboxCount(state.sub.id) || Object.keys(readPending(state.sub.id)).length)) return offline();
      try {
        const s = await api.post(url);
        set({ sub: recompute(s) });
        snapshot();
        return s;
      } catch (e) { if (!offlineOn() || !isNetError(e)) throw e; return offline(); }
    },
    flush,
    snapshot
  };
}
// 이 기기의 안 보낸 도/서식 (screens/overlay/doc.js DKEY: mdmp.ovgeo.<답안>.<층>.<방책>) — 방책 번호가 바뀌면 같이 옮기고, null 이면 버린다
function moveDrafts(sid, to) {
  try {
    const pre = `mdmp.ovgeo.${sid}.`; const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre)) keys.push(k); }
    const moved = [];
    for (const k of keys.sort()) { const i = k.lastIndexOf('.'); const coa = k.slice(i + 1); const nk = to(coa); if (nk === coa) continue; const v = localStorage.getItem(k); localStorage.removeItem(k); if (nk != null) moved.push([k.slice(0, i + 1) + nk, v]); }
    for (const [k, v] of moved) localStorage.setItem(k, v);
  } catch { /* 비공개 창 */ }
}

export function answerStore(taskId, key = false, view = null) {
  const k = view ? 'view:' + view : (key ? 'key:' : '') + taskId;
  if (!stores.has(k)) { const s = createStore(String(taskId), key, view); stores.set(k, s); s.load(); }
  return stores.get(k);
}
export const dropAnswers = () => stores.clear();

// ── 대기열 작업이 답안에 하는 일 (서버가 할 일과 같은 규칙): 화면에 바로 반영 · 다시 켤 때 얹기
const latestOf = (rows, match) => rows.filter(match).sort((a, b) => (a.version || 0) - (b.version || 0)).pop() || null;
// 자동 저장본이 열려 있으면 그것을 고치고, 아니면 새 버전 (서버 POST overlays · orgs 와 같다)
function saveRow(rows, match, data) {
  const last = latestOf(rows, match), createdAt = new Date().toISOString();
  if (last && last.auto) return rows.map((x) => (x === last ? { ...x, ...data, createdAt } : x));
  return [...rows, { ...data, id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), version: (last?.version || 0) + 1, createdAt }];
}
function applyOp(sub, op) {
  const b = op.body || {};
  if (op.kind === 'step') return { ...sub, steps: { ...sub.steps, [b.key]: { ...(sub.steps?.[b.key] || {}), ...b.data } } };
  if (op.kind === 'overlay') return { ...sub, overlays: saveRow(sub.overlays || [], (x) => x.layer === b.layer && String(x.coa) === String(b.coa), { layer: b.layer, coa: String(b.coa ?? 'common'), name: b.name || '', format: b.format || 'geo', strokes: b.strokes || [], shapes: b.shapes || [], layers: b.layers || [], auto: !!b.auto }) };
  if (op.kind === 'org') return { ...sub, orgs: saveRow(sub.orgs || [], (x) => String(x.coa) === String(b.coa), { coa: String(b.coa), units: b.units || [], auto: !!b.auto }) };
  if (op.kind === 'coa-add') {
    const n = String(b.coa), coas = sub.steps?.coa?.coas?.map(String) || ['1', '2', '3'];
    if (coas.includes(n)) return sub;
    const first = coas.slice().sort((x, y) => Number(x) - Number(y))[0];
    const src = latestOf(sub.orgs || [], (x) => String(x.coa) === first);
    const orgs = (sub.orgs || []).filter((x) => String(x.coa) !== n);
    return { ...sub, steps: coaAddSteps(JSON.parse(JSON.stringify(sub.steps || {})), n), overlays: (sub.overlays || []).filter((x) => String(x.coa) !== n),
      orgs: src ? [...orgs, { ...src, id: 'local-' + n + '-org', coa: n, version: 1, auto: true }] : orgs };
  }
  if (op.kind === 'coa-delete') {
    const n = String(b.coa), ren = coaRenumber(n), move = (x) => ({ ...x, coa: ren(x.coa) });
    return { ...sub, steps: coaDeleteSteps(JSON.parse(JSON.stringify(sub.steps || {})), n), overlays: (sub.overlays || []).filter((x) => String(x.coa) !== n).map(move), orgs: (sub.orgs || []).filter((x) => String(x.coa) !== n).map(move) };
  }
  if (op.kind === 'submit') return { ...sub, status: 'submitted', submittedAt: new Date().toISOString() };
  return sub;
}

// ── 연결되면 보내기: 대기열을 순서대로, 다음에 글 답안. 서버가 거절한 작업 (마감 등) 은 지우지 않고 따로 표시한다
let draining = null;
export function drainOutbox() { return (draining ||= runDrain().finally(() => { draining = null; })); }
async function runDrain() {
  if (!offlineOn() || !getToken()) return;
  const reload = new Map();
  for (const op of await outboxAll()) {
    if (op.rejected) continue;
    try {
      if (op.method === 'PUT') await api.put(op.url, op.body); else await api.post(op.url, op.body);
    } catch (e) {
      if (op.kind === 'submit' && e.status === 409 && /제출한/.test(e.message)) { /* 앞서 보낸 제출의 응답만 못 받은 경우 */ }
      else if (isNetError(e) || e.status === 401) break;
      else { await outboxReject(op, e.message); continue; }
    }
    await outboxDelete(op.seq);
    reload.set(op.storeKey, op.reload);
  }
  // 보낸 뒤 서버 모습을 다시 받아 단말에 둔다 (열린 화면은 load, 아니면 캐시만)
  for (const [k, url] of reload) {
    if (await outboxCountFor(url)) continue;
    const s = stores.get(k);
    if (s) await s.load(); else await fetch(url, { headers: { authorization: 'Bearer ' + getToken() } }).catch(() => {});
  }
}
const outboxCountFor = async (url) => (await outboxAll()).filter((o) => o.reload === url && !o.rejected).length;
// 과제 화면이 없을 때의 글 답안 (앱을 켜 두기만 한 때)
async function sendPendingSid(sid) {
  const pend = readPending(sid);
  for (const [key, { data, minutes }] of Object.entries(pend)) {
    await api.put(`/submissions/${sid}/steps`, { key, data, minutes });
    const cur = readPending(sid);
    if (cur[key] && JSON.stringify(cur[key].data) === JSON.stringify(data)) { delete cur[key]; writePending(sid, cur); }
  }
}
// 브라우저 (오프라인 모드 아님) 도 — 글 답안 대기 (localStorage) 는 있다. 전에는 오프라인 모드에서만 돌아, 서버만 잠깐 꺼졌다 켜지면
//   학생이 그 과제를 다시 열어 고칠 때까지 「동기화 대기 n건」 이 남았다 (사용자 2026-11-18 「동기화 대기 처리되어있지?」)
export async function syncAll() {
  if (!getToken() || !totalPending()) return;
  if (offlineOn()) await drainOutbox();
  for (const s of stores.values()) await s.flush();
  const open = new Set([...stores.values()].map((s) => String(s.get().sub?.id)));
  for (const sid of pendingSids()) { if (open.has(sid) || outboxCount(sid)) continue; try { await sendPendingSid(sid); } catch { return; } }
  window.dispatchEvent(new Event('mdmp:sync'));
}
window.addEventListener('online', () => { syncAll().catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAll().catch(() => {}); });
setInterval(() => { syncAll().catch(() => {}); }, 15000);
export function useAnswer(taskId, key = false, view = null) {
  const store = answerStore(taskId, key, view);
  const [st, setSt] = useState(store.get());
  useEffect(() => { setSt(store.get()); return store.subscribe(setSt); }, [store]);
  return { ...st, store };
}
