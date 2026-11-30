import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fillDocumentFields } from '../src/grading/documentFill.js';

test('document filling copies source values, preserves edits, and is idempotent', () => {
  const input = { msn: { who: 'edited' }, ord: { coord: 'edited note' }, dec: { decision: 'existing' } };
  const before = structuredClone(input);
  const brief = { oursUnit: 'Team A', ours: 'Existing document text', enemy: 'Source A', friendly: 'Source B', coord: 'Source C' };
  const r = fillDocumentFields(input, brief);
  assert.deepEqual(input, before);
  assert.equal(r.steps.msn.who, 'edited');
  assert.equal(r.steps.msn.tasks[0].text, brief.ours);
  assert.equal(r.steps.rcv.wnoMission, brief.ours);
  assert.equal(r.steps.ord.sitEnemy, 'Source A');
  assert.equal(r.steps.ord.coord, 'edited note');
  assert.deepEqual(r.steps.dec, input.dec);
  assert.equal(fillDocumentFields(r.steps, brief).filled, 0);
  assert.deepEqual(fillDocumentFields(r.steps, { ...brief, ours: 'changed source' }).steps, r.steps);
});

test('missing sources stay empty and saved documents are preserved', () => {
  assert.deepEqual(fillDocumentFields({}, { mission: 'Higher-level source', intent: 'Higher-level source' }), { steps: {}, filled: 0 });
  const input = { ord: { doc: { manual_opord: { nodes: [] } } }, msn: { tasks: [{ text: 'Manual value' }] } };
  const r = fillDocumentFields(input, { oursUnit: 'Team A', units: [{ unit: 'Team A', text: 'Exact match' }], enemy: 'Source' });
  assert.deepEqual(r.steps.ord, input.ord);
  assert.deepEqual(r.steps.msn.tasks, input.msn.tasks);
  assert.equal(r.steps.rcv.wnoMission, 'Exact match');
  assert.equal(r.steps.coa, undefined);
  assert.equal(r.steps.war, undefined);
});

test('fill endpoint logic works with AI disabled, persists values, and protects released tasks', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-document-fill-'));
  process.env.MDMP_DATA_DIR = dir;
  process.env.MDMP_LLM_URL = '';
  const { db, run, one, P } = await import('../src/db.js');
  const { startKeyFill, keyStale } = await import('../src/grading/keyFill.js');
  const oldFetch = globalThis.fetch;
  globalThis.fetch = () => { throw Error('No network request is allowed'); };
  t.after(() => { globalThis.fetch = oldFetch; db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  run("INSERT INTO users (id, serial, name, role, pw) VALUES (9101, 'copy-test', 'Test', 'instructor', 'x')");
  run("INSERT INTO tasks (id, code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, created_at, brief) VALUES (9101, 'COPY', 'Test', 'def', '', '', 60, '', '', '', '', '', '', '{}', 'now', ?)", JSON.stringify({ oursUnit: 'Team A', ours: 'Source text' }));
  const r = startKeyFill(9101);
  assert.equal(r.state, 'done');
  assert.equal(r.filled, 3);
  assert.equal(r.mode, 'document');
  assert.equal(P(one('SELECT steps FROM submissions WHERE task_id = 9101').steps).rcv.wnoMission, 'Source text');
  assert.equal(keyStale(one('SELECT * FROM tasks WHERE id = 9101')), false);
  assert.equal(startKeyFill(9101).filled, 0);
  assert.equal(one('SELECT COUNT(*) n FROM overlays').n, 0);
  assert.equal(one('SELECT COUNT(*) n FROM orgs').n, 0);
  run("UPDATE tasks SET status = 'released' WHERE id = 9101");
  assert.equal(startKeyFill(9101).state, 'failed');
});
