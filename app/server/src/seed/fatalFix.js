// 쓰던 DB 의 예시 답안: 치명적 오류 태그가 있는데 관련 항목이 모두 「일치」 인 답안을 오류에 맞게 고친다 (node src/seed/fatalFix.js)
//   답안 (steps) · AI 판정 (grades.ai) 만 · 교관 등급 · 태그는 그대로 (answerVary fixFatal)
import { db, run, J } from '../db.js';
import { RUBRIC_DEFAULT } from '../../../shared/mdmp.js';
import { fixFatal } from './answerVary.js';
const BAD_COMMENT = '보완할 점: 지휘관 의도의 최종상태가 실시와 연결되지 않음. 통제선과 도/서식을 다시 맞출 것.'; // seedLearn 이 오류 사례에 붙이던 예시 코멘트

import { fileURLToPath } from 'node:url';

const P = (x, d) => { try { return x ? JSON.parse(x) : d; } catch { return d; } };
export function fixFatalAll() {
let n = 0;
for (const r of db.prepare("SELECT s.id, s.steps, t.type, t.rubric, g.id gid, g.ai, g.tags, g.comment FROM submissions s JOIN tasks t ON t.id = s.task_id JOIN grades g ON g.submission_id = s.id AND g.kind = 'first' WHERE s.is_key = 0 AND g.tags != '[]' AND g.ai IS NOT NULL").all()) {
  const steps = P(r.steps, {}), ai = P(r.ai, null), tags = P(r.tags, []);
  const rubric = P(r.rubric, null) || RUBRIC_DEFAULT[r.type];
  if (!ai || !fixFatal(r.type, steps, ai, tags, rubric)) continue;
  run('UPDATE submissions SET steps = ? WHERE id = ?', J(steps), r.id);
  // 예시 코멘트였으면 고친 오류에 맞춰 (「보완할 점: …」)
  const note = (ai.fatal || []).find((x) => tags.includes(x.name))?.note;
  run("UPDATE grades SET ai = ?, comment = CASE WHEN comment = ? AND ? IS NOT NULL THEN ? ELSE comment END WHERE id = ?", J(ai), BAD_COMMENT, note ?? null, `보완할 점: ${note}.`, r.gid);
  n++;
}
return n;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) console.log(`치명적 오류에 맞게 고친 예시 답안 ${fixFatalAll()}건`);
