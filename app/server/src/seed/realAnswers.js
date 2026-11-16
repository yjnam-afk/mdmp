// 쓰던 DB 의 예시 답안을 실제처럼 (node src/seed/realAnswers.js · 한 번만 — 두 번 돌리면 또 바뀐다): 지우지 않고 그 자리에서
//   학생 답안 → 모범답안에서 몇 군데 바꿈 · AI 판정 (grades.ai) → 그 차이대로 · 채점 코멘트 → AI 가 짚은 것 (예시 코멘트였던 답안만)
//   교관 등급 · 학습자료 · 질문은 그대로. 옛 1단계 현상황 고지 글 칸 (briefTo · briefNote · briefAt) 은 지운다 (학생 화면은 체크 하나)
import { db, run, J } from '../db.js';
import { RUBRIC_DEFAULT } from '../../../shared/mdmp.js';
import { varySteps, aiCompare, commentOf } from './answerVary.js';

const OLD_COMMENT = ['잘한 점: 방책 간 차이가 도하 지점으로 분명함. 보완할 점: 예비대 투입 시점의 근거를 워게임 결과로 제시할 것.', '보완할 점: 지휘관 의도의 최종상태 누락 · 4단계 도표와 3단계 도/서식 일부 미제출.'];
const P = (x, d) => { try { return x ? JSON.parse(x) : d; } catch { return d; } };
const clean = (st) => { if (st?.rcv) { delete st.rcv.briefTo; delete st.rcv.briefNote; delete st.rcv.briefAt; } return st; };
let n = 0, g = 0;
for (const t of db.prepare('SELECT id, type, rubric FROM tasks').all()) {
  const rubric = P(t.rubric, null) || RUBRIC_DEFAULT[t.type];
  const keyRow = db.prepare('SELECT id, steps FROM submissions WHERE task_id = ? AND is_key = 1').get(t.id);
  const keySteps = keyRow ? clean(P(keyRow.steps, {})) : null;
  if (keyRow) run('UPDATE submissions SET steps = ? WHERE id = ?', J(keySteps), keyRow.id);
  for (const s of db.prepare('SELECT id, code, steps FROM submissions WHERE task_id = ? AND is_key = 0').all(t.id)) {
    const steps = clean(P(s.steps, {}));
    if (!keySteps || !steps.coa) { run('UPDATE submissions SET steps = ? WHERE id = ?', J(steps), s.id); continue; }
    // 예시 답안 = 모범답안 글 그대로였던 것: 줄인 답안 (weak) 은 협조지시가 비어 있다
    const quality = steps.ord?.coord ? 'full' : 'weak';
    const k = Number(String(s.code).split('-').pop()) || 1;
    let seedN = (s.id * 7919) % 2147483647 || 1;
    const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };
    const marks = varySteps(steps, t.type, k, quality, rnd);
    run('UPDATE submissions SET steps = ? WHERE id = ?', J(steps), s.id); n++;
    const gr = db.prepare("SELECT id, ai, comment FROM grades WHERE submission_id = ? AND kind = 'first'").get(s.id);
    if (!gr || !gr.ai) continue;
    const old = P(gr.ai, {});
    const ai = aiCompare(t.type, steps, keySteps, quality, rubric, marks, old.at || new Date().toISOString());
    const comment = OLD_COMMENT.includes(gr.comment) ? commentOf(t.type, quality, ai) : gr.comment;
    run('UPDATE grades SET ai = ?, comment = ? WHERE id = ?', J(ai), comment, gr.id); g++;
  }
}
console.log(`예시 답안 ${n}건 · AI 판정 ${g}건 다시 만듦`);
