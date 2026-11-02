// The logged-in student's answer to one task, shared by every screen of that task.
// 자동 저장: each change is applied at once, kept on this device (localStorage) and sent to the server after a short pause;
// when the server can't be reached the change waits on the device and is sent on the next change / when back online
// (「단말 저장됨 · 동기화 대기」). Step time: the minutes spent on a step are sent with that step's saves.
// key: the task's 답안지 (교관 모범답안, GET /tasks/:id/keysub) — same form, same screens, same autosave.
import { useEffect, useState } from 'react';
import { api } from './api.js';
import { progress, stepOutputs } from '../../../shared/mdmp.js';

const stores = new Map();
const PENDING = (sid) => 'mdmp.pending.' + sid;
const readPending = (sid) => { try { return JSON.parse(localStorage.getItem(PENDING(sid)) || '{}'); } catch { return {}; } };
// 이 단말에 저장만 되고 아직 서버로 못 간 답안 변경 수 (학생 메인 머리줄 「동기화 대기 n건」 — 로그인 화면에서 옮김)
export const pendingCount = (sids) => sids.reduce((n, sid) => n + Object.keys(readPending(sid)).length, 0);
const writePending = (sid, p) => { try { Object.keys(p).length ? localStorage.setItem(PENDING(sid), JSON.stringify(p)) : localStorage.removeItem(PENDING(sid)); } catch { /* storage blocked */ } };

function createStore(taskId, key = false) {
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
    } catch {
      set({ save: 'offline' });
    }
  }
  async function load() {
    try {
      const r = await api.get(key ? `/tasks/${taskId}/keysub` : `/tasks/${taskId}/mine`);
      // a change made offline earlier is laid over the server copy, then sent
      const pend = readPending(r.submission.id);
      const steps = { ...r.submission.steps };
      for (const [k, p] of Object.entries(pend)) steps[k] = { ...(steps[k] || {}), ...p.data };
      set({ loading: false, task: r.task, sub: recompute({ ...r.submission, steps }, r.task), save: Object.keys(pend).length ? 'offline' : 'saved' });
      if (Object.keys(pend).length) flush();
    } catch (e) { set({ loading: false, error: e }); }
  }
  window.addEventListener('online', () => flush());
  window.addEventListener('mdmp:change', (e) => { if (e.detail?.type === 'task' && String(e.detail.taskId) === String(taskId)) load(); });
  return {
    get: () => state,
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
      const o = await api.post(`/submissions/${state.sub.id}/overlays`, body);
      set({ sub: recompute({ ...state.sub, overlays: [...state.sub.overlays.filter((x) => x.id !== o.id), o] }) });
      return o;
    },
    async saveOrg({ coa, units, auto = false }) {
      const o = await api.post(`/submissions/${state.sub.id}/orgs`, { coa, units, auto });
      set({ sub: recompute({ ...state.sub, orgs: [...state.sub.orgs.filter((x) => x.id !== o.id), o] }) });
      return o;
    },
    // 방책 추가: 서버가 그 번호에 남은 것을 비우고 더한다 · 이 기기의 안 보낸 도/서식 (지운 방책 것) 도 버린다
    async addCoa(coa) {
      await flush();
      moveDrafts(state.sub.id, (k) => (k === String(coa) ? null : k));
      const r = await api.post(`/submissions/${state.sub.id}/coa/add`, { coa });
      await load();
      return r;
    },
    // 방책 삭제 (뒤 번호 당김 — 서버가 steps · 도/서식 · 전투편성을 한 번에 옮긴다) → 다시 읽기 · 이 기기의 안 보낸 도/서식도 같이 당긴다
    async deleteCoa(coa) {
      await flush();
      const n = Number(coa);
      const r = await api.post(`/submissions/${state.sub.id}/coa/delete`, { coa });
      moveDrafts(state.sub.id, (k) => (Number(k) === n ? null : /^[1-9]$/.test(k) && Number(k) > n ? String(Number(k) - 1) : k));
      await load();
      return r;
    },
    async submit() {
      await flush();
      const s = await api.post(`/submissions/${state.sub.id}/submit`);
      set({ sub: recompute(s) });
      return s;
    },
    flush
  };
}
// 이 기기의 안 보낸 도/서식 (screens/Overlay.jsx DKEY: mdmp.ovgeo.<답안>.<층>.<방책>) — 방책 번호가 바뀌면 같이 옮기고, null 이면 버린다
function moveDrafts(sid, to) {
  try {
    const pre = `mdmp.ovgeo.${sid}.`; const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre)) keys.push(k); }
    const moved = [];
    for (const k of keys.sort()) { const i = k.lastIndexOf('.'); const coa = k.slice(i + 1); const nk = to(coa); if (nk === coa) continue; const v = localStorage.getItem(k); localStorage.removeItem(k); if (nk != null) moved.push([k.slice(0, i + 1) + nk, v]); }
    for (const [k, v] of moved) localStorage.setItem(k, v);
  } catch { /* 비공개 창 */ }
}

export function answerStore(taskId, key = false) {
  const k = (key ? 'key:' : '') + taskId;
  if (!stores.has(k)) { const s = createStore(String(taskId), key); stores.set(k, s); s.load(); }
  return stores.get(k);
}
export const dropAnswers = () => stores.clear();
export function useAnswer(taskId, key = false) {
  const store = answerStore(taskId, key);
  const [st, setSt] = useState(store.get());
  useEffect(() => { setSt(store.get()); return store.subscribe(setSt); }, [store]);
  return { ...st, store };
}
