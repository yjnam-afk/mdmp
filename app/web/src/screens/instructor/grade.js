// 답안 평가의 채점 자료: 답안 · 채점 불러오기 · 바뀐 채점은 이 단말에 먼저 두고 잠시 뒤 서버로 (PUT /submissions/:id/grade) — 화면 (self) 을 받는다
import { api } from '../../data/api.js';
import { renumber, mainCoa } from './answer.js';

export const backupKey = (sid, kind) => `mdmp.grade.${sid}.${kind}`;
const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
export const writeJSON = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

// ── data: load the answer + its grade, autosave the grade
export async function load(self) {
  const ctx = self.context;
  try {
    let id = ctx.params.sub;
    if (!id) {
      const q = await api.get(`/tasks/${ctx.task.id}/queue`);
      const row = q.rows.find((x) => x.status === '미채점') || q.rows[0];
      if (!row) { self.setState({ err: '제출된 답안이 없습니다' }); return; }
      id = row.id;
      try { const u = new URL(window.location.href); u.searchParams.set('sub', id); window.history.replaceState(window.history.state, '', u); } catch { /* keep URL */ }
    }
    const d = await api.get(`/submissions/${id}`);
    if (self.dead) return;
    if (d.submission.taskId !== ctx.task.id) { self.setState({ err: '이 과제의 답안이 아닙니다' }); return; }
    // 2차 = 출제 교관이 이 답안의 2차를 내게 맡겼을 때만 (서버 accounts/scope.js · 사용자 2026-11-19 「2차 채점 요청을 다른 교관이 하게」)
    const kind = d.grade && d.grade.secondReq && d.grade.secondTo != null && d.grade.secondTo === ctx.user?.id ? 'second' : 'first';
    const g0 = (kind === 'second' ? d.second : d.grade) || {};
    let g = { scores: g0.scores || {}, common: g0.common || {}, tags: g0.tags || [], comment: g0.comment || '', areaNotes: g0.areaNotes || {}, itemNotes: g0.itemNotes || {}, annotations: renumber(g0.annotations || {}), candidate: !!g0.candidate, secondReq: !!g0.secondReq, done: !!g0.done, ...(kind === 'first' ? { secondTo: g0.secondTo ?? null } : {}) }; // secondTo = 2차 채점을 맡긴 교관
    // an unsent change kept on this device (saved after the server's copy) wins
    const bk = readJSON(backupKey(d.submission.id, kind));
    let pending = false;
    if (bk && bk.g && (!g0.updatedAt || bk.at > Date.parse(g0.updatedAt))) { g = { ...g, ...bk.g }; pending = true; } else if (bk) writeJSON(backupKey(d.submission.id, kind), null);
    // 학생이 이미 본 점수 (결과 공개 · 1차 채점 마침 · 공개에서 제외 안 됨) 는 잠금 — 서버 grading/routes.js shownToStudent 와 같은 규칙 (Q-17)
    const rel = ctx.task?.status === 'released' ? ctx.task.release || {} : null;
    const shown = !!rel && kind === 'first' && !!g0.done && !(rel.excluded || []).includes(d.submission.id);
    if (shown && pending) { writeJSON(backupKey(d.submission.id, kind), null); pending = false; }
    self.setState({ shown, d, kind, g, coa: mainCoa(d.submission), statusLabel: d.submission.statusLabel, savedAt: g0.updatedAt || null, save: g0.updatedAt ? 'saved' : '' }, () => { if (pending) save(self); });
    // 모범답안 (답안지 — is_key 제출): 항목마다 학생 답안 아래에 함께 (교관 2026-10-30 「답안평가 화면 말이 되니 · 답안지가 보이나」)
    if (!self.state.key || self.state.keyTask !== ctx.task.id) api.get(`/tasks/${ctx.task.id}/keysub?peek=1`).then((r) => { if (!self.dead) self.setState({ key: r.submission || null, keyTask: ctx.task.id }); }).catch(() => {});
  } catch (e) {
    if (!self.dead) self.setState({ err: e.status === 404 ? '답안이 없습니다' : e.message });
  }
}
export const DRAFT_MSG = '제출 전 답안은 채점할 수 없습니다.';
// 결과를 공개한 과제는 서버가 채점 저장을 막는다 (Q-17) — 고치기 전에 알려 주고, 「저장 실패 · 단말에 보관됨」 으로 계속 다시 보내지 않게
export const RELEASED_MSG = '결과를 공개한 과제입니다. 고치려면 결과 공개를 취소하세요.';
export function change(self, patch) {
  if (!self.state.d) return;
  if (self.state.d.submission.status !== 'submitted') { self.setState({ msg: DRAFT_MSG, msgWarn: true, draft: null, tdraft: null }); return; }
  if (self.state.shown) { self.setState({ msg: RELEASED_MSG, msgWarn: true, draft: null, tdraft: null }); return; }
  self.setState((st) => ({ g: { ...st.g, ...patch }, msg: '', msgWarn: false }), () => schedule(self));
}
function schedule(self) {
  const st = self.state;
  writeJSON(backupKey(st.d.submission.id, st.kind), { at: Date.now(), g: st.g });
  clearTimeout(self.timer);
  self.timer = setTimeout(() => save(self), 700);
  if (st.save !== 'saving') self.setState({ save: 'pending' });
}
export async function save(self, extra) {
  clearTimeout(self.timer); self.timer = null;
  const st = self.state;
  if (!st.d) return null;
  const g = { ...st.g, ...(extra || {}) };
  const seq = (self.seq = (self.seq || 0) + 1);
  if (!self.dead) self.setState({ save: 'saving' });
  try {
    const r = await api.put(`/submissions/${st.d.submission.id}/grade`, { kind: st.kind, ...g });
    if (seq === self.seq) writeJSON(backupKey(st.d.submission.id, st.kind), null);
    if (!self.dead && seq === self.seq) self.setState({ save: 'saved', savedAt: r.grade.updatedAt, statusLabel: r.statusLabel });
    return r;
  } catch (e) {
    if (e.status === 409) writeJSON(backupKey(st.d.submission.id, st.kind), null); // 잠긴 답안 (공개 · 미제출) — 단말 보관본으로 다시 보내지 않는다
    if (!self.dead) self.setState({ save: 'error', msg: e.message, msgWarn: e.status === 409 });
    return null;
  }
}
