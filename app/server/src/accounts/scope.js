// 교관이 볼 수 있는 과제 (사용자 2026-11-19 「출제한 교관만 봐야하잖아 원래는」 · 「2차 채점 요청을 다른 교관이 하게 해야하고」):
//   · 출제한 교관 (tasks.created_by) — 그 과제의 모든 것
//   · 2차 채점을 맡은 교관 (grades.second_to — 1차 채점 줄에 적힘) — 맡은 답안의 2차 채점에 쓰는 것만 (allowSecond 를 붙인 길)
//   need() 가 요청마다 로그인한 사람을 여기에 넣고, taskOf (tasks/model.js) 가 과제를 읽을 때마다 확인한다 — 길마다 따로 확인하지 않게.
//   요청 밖 (배경 작업 · 서버 시작) 은 확인하지 않는다.
import { AsyncLocalStorage } from 'node:async_hooks';
import { one } from '../db.js';

export const scope = new AsyncLocalStorage();
export const viewer = () => scope.getStore()?.user || null;
// 2차 채점관도 쓰는 길 (과제 · 답안 목록 · 답안 · 채점 저장 · 모범답안 · 답안 그림) 앞에
export const allowSecond = (_req, _res, next) => { const s = scope.getStore(); if (s) s.second = true; next(); };
export const ownsTask = (t, u = viewer()) => !!t && !!u && Number(t.created_by) === Number(u.id);
// 이 과제에 내게 맡겨진 2차 채점이 있나 · 이 답안의 2차가 내게 맡겨졌나
export const secondInTask = (taskId, uid) => !!one("SELECT 1 x FROM grades g JOIN submissions s ON s.id = g.submission_id WHERE s.task_id = ? AND g.kind = 'first' AND g.second_req = 1 AND g.second_to = ? LIMIT 1", taskId, uid);
export const secondFor = (subId, uid) => !!one("SELECT 1 x FROM grades WHERE submission_id = ? AND kind = 'first' AND second_req = 1 AND second_to = ?", subId, uid);
// 과제를 읽을 때 (taskOf): 교관이 출제자가 아니면 — 2차 채점 길에서 맡은 답안이 있을 때만, 아니면 없는 과제로
export function canSee(t) {
  const st = scope.getStore(), u = st?.user;
  if (!u || u.role !== 'instructor' || ownsTask(t, u)) return true;
  return !!st.second && secondInTask(t.id, u.id);
}
