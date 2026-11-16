// 과제 통계 (교관) — GET /tasks/:id/stats (사용자 2026-11-12 「채점 완료 후 통계」): 1차 채점을 마친 답안 기준
//   점수 (평균 · 중앙값 · 최고 · 최저 · 합격) · 등급 분포 · 영역별 평균 (교관 · AI) · 치명적 오류 빈도 · AI 예상과 교관 점수 차이
//   점수 계산은 학생 결과 화면 (tasks/release.js GET /tasks/:id/result) 과 같다 — computeGrade (1차 채점 · 치명적 오류 상한)
import express from 'express';
import { all, P } from '../db.js';
import { computeGrade, RUBRIC_DEFAULT, GRADES, CUTS } from '../../../shared/mdmp.js';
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
      return { id: s.id, code: s.code, scores, tags, kept: new Set(P(g.ai_kept, [])), r: computeGrade(scores, tags, areas), aiScores, air: Object.keys(aiScores).length ? computeGrade(aiScores, [], areas) : null };
    });
  const totals = rows.map((x) => x.r.total).sort((a, b) => a - b);
  const n = totals.length, mid = n >> 1;
  const withAi = rows.filter((x) => x.air);
  const tagNames = [...new Set([...(rubric.fatal || []), ...rows.flatMap((x) => x.tags)])];
  // AI 평가 확인 (사용자 2026-11-16): 등급 기본값이 AI 라 「같음」 은 일치도가 아니다 — 영역마다 교관이 바꿨나 (올림 · 내림) · 그대로 뒀나 (ai_kept) · 직접 같은 등급을 골랐나
  let areaPairs = 0, areaSame = 0, kept = 0, up = 0, down = 0;
  const byArea = areas.map(() => ({ n: 0, changed: 0, up: 0, down: 0 }));
  for (const x of withAi) for (const [i, g] of Object.entries(x.scores)) {
    if (x.aiScores[i] == null || g == null) continue;
    areaPairs += 1; const A = byArea[i]; if (A) A.n += 1;
    const d = Number(g) - Number(x.aiScores[i]); // 등급 번호: 작을수록 높은 등급 → d < 0 = 교관이 올림
    if (!d) { areaSame += 1; if (x.kept.has(Number(i))) kept += 1; continue; }
    if (A) { A.changed += 1; if (d < 0) A.up += 1; else A.down += 1; }
    if (d < 0) up += 1; else down += 1;
  }
  // 1차 · 2차 일치도 (2차까지 마친 답안): 영역 등급 일치율 · 같은 종합 등급 · 평균 총점 차이 · 협의 필요 (차이 큰 답안)
  const sampled = sampledOf(t.id);
  const pairs = all("SELECT * FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted'", t.id)
    .map((s) => ({ s, c: secondOf(s, sampled, areas).cmp, g2: gradeOf(s.id, 'second'), ai: P(gradeOf(s.id)?.ai, null) })).filter((x) => x.c);
  // AI 와 2차 채점 (AI 기본값 없이 매긴 채점) 영역 등급 일치 — 기본값에 끌리지 않은 비교
  let a2n = 0, a2same = 0;
  for (const x of pairs) { const s2 = P(x.g2?.scores, {}); for (const [i, a] of Object.entries(x.ai?.areas || {})) { if (a?.gradeIndex == null || s2[i] == null) continue; a2n += 1; if (Number(s2[i]) === a.gradeIndex) a2same += 1; } }
  const cmpN = pairs.reduce((n, x) => n + x.c.compared, 0);
  res.json({
    task: taskRow(t, true),
    counts: queueCounts(t.id),
    second: pairs.length ? {
      n: pairs.length,
      areaAgree: cmpN ? Math.round((pairs.reduce((n, x) => n + x.c.same, 0) / cmpN) * 100) : null,
      sameGrade: pairs.filter((x) => x.c.first.grade === x.c.second.grade).length,
      diff: avg(pairs.map((x) => x.c.gap)),
      aiAgree: a2n ? Math.round((a2same / a2n) * 100) : null,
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
      areaN: areaPairs, changed: areaPairs - areaSame, kept, up, down,
      byArea: areas.map((a, i) => ({ name: a.name, ...byArea[i] })),
      // 차이가 큰 답안 (교관 점수 − AI 예상) — 다시 볼 후보
      gaps: withAi.map((x) => ({ id: x.id, code: x.code, total: x.r.total, grade: x.r.grade, ai: x.air.total, aiGrade: x.air.grade, d: x.r.total - x.air.total }))
        .filter((x) => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5)
    } : null
  });
});
