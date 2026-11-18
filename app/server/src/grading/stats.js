// 과제 통계 (교관) — GET /tasks/:id/stats (사용자 2026-11-12 「채점 완료 후 통계」): 1차 채점을 마친 답안 기준
//   점수 (평균 · 중앙값 · 최고 · 최저 · 합격) · 등급 분포 · 영역별 평균 (교관 · AI) · 치명적 오류 빈도 · AI 예상과 교관 점수 차이
//   점수 계산은 학생 결과 화면 (tasks/release.js GET /tasks/:id/result) 과 같다 — computeGrade (1차 채점 · 치명적 오류 상한)
import express from 'express';
import { all, P } from '../db.js';
import { computeGrade, RUBRIC_DEFAULT, GRADES, CUTS } from '../../../shared/mdmp.js';
// AI 예상 점수: 판정이 빠진 영역이 있으면 있는 영역의 비중으로 100점 환산 (전에는 있는 영역만 더해 그만큼 낮게 나와 「교관–AI 차이」 가 틀렸다 — AI 점검 2026-11-18)
function aiOf(aiScores, areas) {
  const keys = Object.keys(aiScores);
  if (!keys.length) return null;
  const r = computeGrade(aiScores, [], areas);
  const wSum = areas.reduce((a, x, i) => a + (keys.includes(String(i)) ? x.w : 0), 0);
  if (keys.length >= areas.length || !wSum) return r;
  const total = Math.round(r.total * 100 / wSum), gi = CUTS.findIndex((x) => total >= x[0]);
  return { ...r, total, gradeIndex: gi, grade: CUTS[gi]?.[1] || null, partial: keys.length };
}
import { need } from '../accounts/session.js';
import { gradeOf, queueCounts, sampledOf, secondOf } from './model.js';
import { taskRow, taskOf } from '../tasks/model.js';

export const stats = express.Router();
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : null);
const pts = (g) => (g != null && GRADES[g] ? GRADES[g][1] : null);

stats.get('/tasks/:id/stats', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const rubric = P(t.rubric, RUBRIC_DEFAULT[t.type]);
  const areas = rubric.areas;
  const rows = all("SELECT id, code FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id)
    .map((s) => ({ s, g: gradeOf(s.id) })).filter((x) => x.g && x.g.done)
    .map(({ s, g }) => {
      const scores = P(g.scores, {}), tags = P(g.tags, []), ai = P(g.ai, null);
      // AI 예상: 영역 판정 등급 (grades.ai.areas) 으로 같은 계산 — AI 는 치명적 오류를 고르지 않으니 상한 없이
      const aiScores = ai?.areas ? Object.fromEntries(Object.entries(ai.areas).filter(([, a]) => a && a.gradeIndex != null).map(([i, a]) => [i, a.gradeIndex])) : {};
      return { id: s.id, code: s.code, scores, tags, r: computeGrade(scores, tags, areas), aiScores, air: aiOf(aiScores, areas) };
    });
  const totals = rows.map((x) => x.r.total).sort((a, b) => a - b);
  const n = totals.length, mid = n >> 1;
  const withAi = rows.filter((x) => x.air);
  const tagNames = [...new Set([...(rubric.fatal || []), ...rows.flatMap((x) => x.tags)])];
  let areaPairs = 0, areaSame = 0;
  for (const x of withAi) for (const [i, g] of Object.entries(x.scores)) { if (x.aiScores[i] == null) continue; areaPairs += 1; if (Number(x.aiScores[i]) === Number(g)) areaSame += 1; }
  // 1차 · 2차 일치도 (2차까지 마친 답안): 영역 등급 일치율 · 같은 종합 등급 · 평균 총점 차이 · 협의 필요 (차이 큰 답안)
  const sampled = sampledOf(t.id);
  const pairs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id)
    .map((s) => ({ s, c: secondOf(s, sampled, areas).cmp })).filter((x) => x.c);
  const cmpN = pairs.reduce((n, x) => n + x.c.compared, 0);
  res.json({
    task: taskRow(t, true),
    counts: queueCounts(t.id),
    second: pairs.length ? {
      n: pairs.length,
      areaAgree: cmpN ? Math.round((pairs.reduce((n, x) => n + x.c.same, 0) / cmpN) * 100) : null,
      sameGrade: pairs.filter((x) => x.c.first.grade === x.c.second.grade).length,
      diff: avg(pairs.map((x) => x.c.gap)),
      rows: pairs.map((x) => ({ id: x.s.id, code: x.s.code, total: x.c.first.total, grade: x.c.first.grade, total2: x.c.second.total, grade2: x.c.second.grade, d: x.c.first.total - x.c.second.total, passDiff: x.c.passDiff, review: x.c.review }))
        .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 10)
    } : null,
    n,
    score: n ? { avg: avg(totals), median: n % 2 ? totals[mid] : (totals[mid - 1] + totals[mid]) / 2, min: totals[0], max: totals[n - 1], pass: rows.filter((x) => x.r.pass).length, capped: rows.filter((x) => x.r.capped).length } : null,
    grades: CUTS.map(([lo, name]) => ({ name, lo, n: rows.filter((x) => x.r.grade === name).length })),
    areas: areas.map((a, i) => {
      const p = rows.map((x) => pts(x.scores[i])).filter((v) => v != null);
      return { name: a.name, w: a.w, avg: avg(p), ai: avg(withAi.map((x) => pts(x.aiScores[i])).filter((v) => v != null)), low: p.filter((v) => v < 80).length, n: p.length };
    }),
    fatal: tagNames.map((name) => ({ name, n: rows.filter((x) => x.tags.includes(name)).length })),
    ai: withAi.length ? {
      n: withAi.length,
      diff: avg(withAi.map((x) => Math.abs(x.r.total - x.air.total))),
      sameGrade: withAi.filter((x) => x.r.grade === x.air.grade).length,
      areaAgree: areaPairs ? Math.round((areaSame / areaPairs) * 100) : null,
      // 차이가 큰 답안 (교관 점수 − AI 예상) — 다시 볼 후보
      gaps: withAi.map((x) => ({ id: x.id, code: x.code, total: x.r.total, grade: x.r.grade, ai: x.air.total, aiGrade: x.air.grade, d: x.r.total - x.air.total }))
        .filter((x) => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5)
    } : null
  });
});
