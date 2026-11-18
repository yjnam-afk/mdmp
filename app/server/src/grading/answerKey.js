// 답안지 문서 (평가용): the instructor's model order — never sent to students; editable until the results are released
//   (학생 화면 모양으로 쓰는 답안지는 answers/routes.js GET /tasks/:id/keysub)
import express from 'express';
import { run, now, J, P } from '../db.js';
import { HttpError } from '../http.js';
import { need } from '../accounts/session.js';
import { taskRow, taskOf } from '../tasks/model.js';
import { checkBundle, metaOf } from '../hq/bundle.js';
import { keyTouched } from '../answers/model.js';

export const answerKey = express.Router();
const keyEditable = (t) => { if (t.status === 'released') throw new HttpError(409, '결과가 공개된 과제의 답안지는 바꿀 수 없습니다'); };
answerKey.put('/tasks/:id/key', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  keyEditable(t);
  const b = checkBundle(req.body?.bundle);
  const meta = { ...metaOf(b, String(req.body?.name || P(t.key_meta, {})?.name || '답안지').slice(0, 120)), updatedAt: now() };
  run('UPDATE tasks SET key_bundle = ?, key_meta = ? WHERE id = ?', J(b), J(meta), t.id);
  keyTouched(t.id); // 답안지 문서가 바뀌면 AI 판정 다시
  res.json(taskRow(taskOf(t.id), true));
});
answerKey.delete('/tasks/:id/key', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  keyEditable(t);
  run('UPDATE tasks SET key_bundle = NULL, key_meta = NULL WHERE id = ?', t.id);
  keyTouched(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
answerKey.get('/tasks/:id/key', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!t.key_bundle) throw new HttpError(404, '답안지가 없습니다');
  res.json({ bundle: P(t.key_bundle, null) });
});
