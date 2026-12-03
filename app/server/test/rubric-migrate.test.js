// 켤 때 옮기기 (사용자 2026-12-03 — 개조식 수준 문장 · 최종보고서 가중치): server grading/rubrics.js toDefault1203 을 임시 DB 에서
//   템플릿은 모두 · 과제는 제출 · 채점이 없는 것만 · 가중치는 한 번만 (옮긴 뒤 교관이 옛 가중치로 되돌린 것을 다시 바꾸지 않는다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MDMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-rubric-test-'));
process.env.MDMP_LLM_URL = '';
const { RUBRIC_DEFAULT, RUBRIC_OLD_SETS, RUBRIC_W, RUBRIC_W_OLD } = await import('../../shared/mdmp.js');
const { one, run, J, P, now } = await import('../src/db.js');
const { setupRubricTemplates, toDefault1203 } = await import('../src/grading/rubrics.js');

const stored = (type, si) => { const d = RUBRIC_DEFAULT[type], set = RUBRIC_OLD_SETS[type][si]; return { areas: d.areas.map((a, i) => ({ name: a.name, w: RUBRIC_W_OLD[i], desc: i === 6 ? set.desc7 : a.desc, levels: { ...set.levels[i] } })), fatal: [...d.fatal] }; };
const tpl = (id) => P(one('SELECT rubric FROM rubric_templates WHERE id = ?', id).rubric, null);
const task = (id) => P(one('SELECT rubric FROM tasks WHERE id = ?', id).rubric, null);
const W = (rb) => rb.areas.map((a) => a.w);

test('toDefault1203: 옛 기본값 템플릿 · 손대지 않은 과제는 새 기본값 · 제출이 있는 과제와 교관이 고친 것은 그대로 · 가중치는 한 번만', () => {
  run("INSERT INTO users (id, serial, name, role, pw) VALUES (901, 'rb-stu', '학생', 'student', 'x')");
  const addTpl = (type, rb) => run('INSERT INTO rubric_templates (type, name, rubric, updated_at) VALUES (?, ?, ?, ?)', type, '기본 루브릭', J(rb), now()).lastInsertRowid;
  const addTask = (code, type, rb) => run("INSERT INTO tasks (code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, status, created_at) VALUES (?, '시험', ?, '', '보병대대(증강)', 60, '', '', '', '', '', '', ?, 'draft', ?)", code, type, J(rb), now()).lastInsertRowid; // 출제 중 (draft) — 2026-12-03 부터 배포한 과제는 옮기지 않는다 (배포 시점의 기준 · test/valid.test.js)
  const t0 = addTpl('def', stored('def', 0)), t1 = addTpl('atk', stored('atk', 1));
  const mine = stored('def', 1); mine.areas[2].levels.A = '교관이 쓴 A'; mine.areas[0].w = 20; mine.areas[1].w = 20;
  const t2 = addTpl('def', mine);
  const k0 = addTask('RB-1', 'def', stored('def', 1)), k1 = addTask('RB-2', 'def', stored('def', 1)), k2 = addTask('RB-3', 'atk', stored('atk', 0));
  run("INSERT INTO submissions (task_id, student_id, code, status, started_at, updated_at, submitted_at) VALUES (?, 901, 'S-1', 'submitted', ?, ?, ?)", k1, now(), now(), now());
  run("INSERT INTO submissions (task_id, student_id, code, status, started_at, updated_at) VALUES (?, 901, 'S-2', 'draft', ?, ?)", k2, now(), now()); // 쓰는 중 (제출 전) — 옮긴다

  setupRubricTemplates();
  for (const [id, type] of [[t0, 'def'], [t1, 'atk']]) assert.deepEqual(tpl(id).areas, RUBRIC_DEFAULT[type].areas);
  assert.deepEqual(task(k0).areas, RUBRIC_DEFAULT.def.areas);
  assert.deepEqual(task(k2).areas, RUBRIC_DEFAULT.atk.areas);
  assert.deepEqual(task(k1), stored('def', 1), '제출한 학생이 있는 과제는 그대로');
  const m = tpl(t2);
  assert.equal(m.areas[2].levels.A, '교관이 쓴 A'); assert.deepEqual(W(m), [20, 20, 20, 20, 5, 5, 10], '교관이 바꾼 가중치는 그대로');
  assert.deepEqual(m.areas[6], { ...RUBRIC_DEFAULT.def.areas[6], w: 10 }, '고치지 않은 영역은 새 문장 · 설명');

  // 두 번째: 바뀌는 것 없음 (updated_at 도 그대로)
  const snap = () => JSON.stringify([one('SELECT rubric, updated_at FROM rubric_templates WHERE id = ?', t0), task(k0), task(k1), tpl(t2)]);
  const s1 = snap(); toDefault1203(); setupRubricTemplates(); assert.equal(snap(), s1);

  // 옮긴 뒤 교관이 옛 가중치로 되돌린 템플릿 — 다시 바꾸지 않는다 (문장은 계속 본다)
  const back = tpl(t0); back.areas.forEach((a, i) => { a.w = RUBRIC_W_OLD[i]; }); back.areas[3].levels = { ...RUBRIC_OLD_SETS.def[1].levels[3] };
  run('UPDATE rubric_templates SET rubric = ? WHERE id = ?', J(back), t0);
  toDefault1203();
  assert.deepEqual(W(tpl(t0)), RUBRIC_W_OLD); assert.deepEqual(tpl(t0).areas[3].levels, RUBRIC_DEFAULT.def.areas[3].levels);
  assert.deepEqual(W(tpl(t1)), RUBRIC_W);
});
