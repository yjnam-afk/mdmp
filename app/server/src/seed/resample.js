// 쓰던 시연 DB 의 예시 답안을 수준별로 다시 만든다 (사용자 2026-12-04 「예시 답안을 니가 똑같은 복사본으로 넣어서 그렇잖아. 변경해서 넣어보고 테스트해봐」 「그럼 샘플 데이터 다시 만들어」):
//   샘플 과제 (sampleSync isSample) 의 제출한 학생 답안만 — 모범답안 · 교관이 만든 과제 · 작성 중 답안은 그대로.
//   수준 = 그 답안의 교관 1차 등급에서 (등급과 답안이 어긋나지 않게 — 교관 등급 · 2차 · 태그는 그대로) · 등급이 없으면 시드와 같은 규칙 (answerTiers tierOf)
//   답안 = 시드 답안 (seed stepsFor) → 수준별로 바꿈 (answerTiers) · 시연용 AI 판정 (grades.ai) = 그 차이대로 다시 (옛 방식 실제 AI 결과도 이것으로 바뀐다)
//   · 단계 코멘트 · 종합 코멘트 · 학습 포인트 · AI 판정 이견 = 새 답안 · 판정에서 다시 (sampleEnrich force) · 학습자료 예시 = 다시 (seedLearn force)
//   서버가 켜질 때 한 번 (시연 DB 에만 · 표시 파일 .sample-resample-1) · 손으로: node src/seed/resample.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, one, run, J, P, now } from '../db.js';
import { RUBRIC_DEFAULT } from '../../../shared/mdmp.js';
import { stepsFor } from './seed.js';
import { tierSteps, tierOf } from './answerTiers.js';
import { aiCompare, fixFatal } from './answerVary.js';
import { isSample } from './sampleSync.js';
import { enrichSample } from './sampleEnrich.js';
import { seedLearnSample } from './seedLearn.js';

// 교관 1차 등급 (영역 등급 번호 평균 · 0 = A+ … 7 = F) → 수준. 치명적 오류 태그가 있으면 미흡
function tierFromGrade(g) {
  if (!g || !g.done) return null;
  const sc = Object.values(P(g.scores, {})).filter(Number.isInteger);
  if (!sc.length) return null;
  const avg = sc.reduce((a, b) => a + b, 0) / sc.length;
  // 치명적 오류 태그: 등급이 낮으면 미흡 · 등급은 높은데 태그가 붙은 답안 (상한 확인용 — sampleEnrich 8) 은 보통 + 그 오류 하나 (fixFatal 이 심는다)
  if (P(g.tags, []).length) return avg <= 2.5 ? 'mid' : 'poor';
  return avg <= 1.6 ? 'good' : avg <= 4.2 ? 'mid' : 'poor';
}
const WRONG_WHY = '사단 주공의 북쪽 측방을 보호'; // 방어 답안 · 모범답안에 들어가 있던 공격 목적 (seed stepsFor 를 고침)

export function resample({ only = null, except = [] } = {}) { // except = 건너뛸 과제 (실제 AI 로 다시 채점한 과제) // only = 답안 id 목록 (그 답안만 · 코멘트 · 학습자료는 다시 만들지 않는다)
  const out = { answers: 0, ai: 0, keys: 0, tiers: { good: 0, mid: 0, poor: 0 } };
  for (const t of all('SELECT id, type, rubric, status FROM tasks ORDER BY id').filter((x) => isSample(x.id) && !except.includes(x.id))) {
    const def = t.type === 'def', rubric = P(t.rubric, null) || RUBRIC_DEFAULT[t.type];
    const keyRow = one('SELECT id, steps FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
    const keySteps = keyRow ? P(keyRow.steps, {}) : stepsFor(t.type, 0, 'full', ['1']);
    // 모범답안: 방어 목적 바로잡기 · 명시과업을 문제지 과업 모두로 (시드 모범답안 글 그대로인 것만 — 교관이 고친 것은 그대로)
    if (keyRow && keySteps.msn) {
      let ch = false;
      if (def && keySteps.msn.why === WRONG_WHY) { keySteps.msn.why = '주방어지역을 확보'; ch = true; }
      const oldT = (keySteps.msn.tasks || []).map((x) => x.text).join('|');
      if (oldT === (def ? 'D일 18:00까지 방어진지 편성|EA 1에서 적 저지 · 격멸|전초선 철수 통제' : 'D일 06:00 LD 통과|목표 1 확보|하천 도하 지점 확보')) { keySteps.msn.tasks = stepsFor(t.type, 0, 'full', ['1']).msn.tasks; ch = true; }
      if (ch) { run('UPDATE submissions SET steps = ? WHERE id = ?', J(keySteps), keyRow.id); out.keys++; }
    }
    for (const s of all("SELECT id, code, steps FROM submissions WHERE task_id = ? AND is_key = 0 AND status = 'submitted' ORDER BY id", t.id)) {
      if (only && !only.includes(s.id)) continue;
      const old = P(s.steps, {});
      if (!old.coa) continue;
      const k = Number(String(s.code).split('-').pop()) || 1;
      const g = one("SELECT id, ai, scores, tags, done FROM grades WHERE submission_id = ? AND kind = 'first'", s.id);
      const tier = tierFromGrade(g) || tierOf(k % 5 === 4 ? 'weak' : 'full', k);
      const quality = tier === 'poor' ? 'weak' : 'full';
      const coas = Array.isArray(old.coa.coas) && old.coa.coas.length ? old.coa.coas : ['1', '2', '3'];
      // 시드 답안이 만드는 칸은 새로 · 그 밖의 칸 (나중에 생긴 칸) 은 그대로
      const base = stepsFor(t.type, k, quality, coas), full = stepsFor(t.type, k, 'full', coas), steps = {};
      for (const sec of new Set([...Object.keys(old), ...Object.keys(full)])) {
        if (!full[sec]) { steps[sec] = old[sec]; continue; }
        const keep = Object.fromEntries(Object.entries(old[sec] || {}).filter(([f]) => !(f in full[sec])));
        steps[sec] = { ...keep, ...(base[sec] || {}) };
      }
      let n = (s.id * 7919) % 2147483647 || 1;
      const rnd = () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
      const marks = tierSteps(steps, t.type, k, tier, rnd);
      out.tiers[tier]++;
      if (g && g.ai) {
        const was = P(g.ai, {});
        const ai = aiCompare(t.type, steps, keySteps, quality, rubric, marks, was.at || now(), { tier, rnd });
        fixFatal(t.type, steps, ai, P(g.tags, []), rubric); // 치명적 오류 태그에 맞게 답안 · 판정을 함께 (관련 항목이 이미 어긋났으면 그대로)
        run("UPDATE grades SET ai = ?, item_notes = '{}' WHERE id = ?", J(ai), g.id);
        run("DELETE FROM ai_feedback WHERE submission_id = ? AND kind = 'first'", s.id);
        out.ai++;
      }
      run('UPDATE submissions SET steps = ? WHERE id = ?', J(steps), s.id);
      out.answers++;
    }
  }
  if (only) return out;
  out.enrich = enrichSample({ force: true });
  out.learn = all("SELECT id, type FROM tasks WHERE status = 'released'").filter((t) => isSample(t.id)).filter((t) => seedLearnSample(t.id, t.type, { force: true })).length;
  return out;
}

// 서버가 켜질 때 한 번 (시연 DB 만 — sampleEnrich 와 같은 판별)
const markOf = (dataDir) => path.join(dataDir, '.sample-resample-1');
export const markResampled = (dataDir) => { try { fs.writeFileSync(markOf(dataDir), now()); } catch { /* 다음에 켤 때 다시 — 같은 답안이 다시 만들어질 뿐 */ } };
export function resampleOnce(dataDir) {
  const mark = markOf(dataDir);
  if (fs.existsSync(mark)) return;
  if (!one("SELECT 1 x FROM users WHERE id = 101 AND serial = 'inst01' AND name = '홍길동'")) return;
  try { console.log('예시 답안 수준별로 다시 만듦', JSON.stringify(resample())); } catch (e) { console.error('예시 답안 다시 만들기 실패', e.message); return; }
  fs.writeFileSync(mark, now());
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) { const a = process.argv.slice(2), ex = a.indexOf('--except'), except = ex >= 0 ? String(a[ex + 1] || '').split(',').map(Number) : [], ids = a.filter((x, i) => i !== ex && i !== ex + 1).map(Number).filter(Boolean); console.log(resample({ ...(ids.length ? { only: ids } : {}), except })); }
