// Production bootstrap must not expose the development password or URL tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../src/index.js', import.meta.url));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function start(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-deploy-'));
  const port = 22000 + Math.floor(Math.random() * 5000);
  const env = { ...process.env, NODE_ENV: 'production', PORT: String(port), MDMP_INST_PORT: '0', MDMP_DATA_DIR: dir,
    MDMP_AUTO_AI: '0', MDMP_AUTO_BACKUP: '0', MDMP_LLM_URL: '', MDMP_ACCESS_LOG: '1', MDMP_DEMO_LOGIN: '0', ...extra };
  if (!Object.hasOwn(extra, 'MDMP_DEMO_PASSWORD')) delete env.MDMP_DEMO_PASSWORD;
  const proc = spawn(process.execPath, [entry], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  proc.stdout.on('data', (d) => { output += d; });
  proc.stderr.on('data', (d) => { output += d; });
  const done = new Promise((resolve) => proc.once('exit', resolve));
  return { dir, proc, done, base: `http://127.0.0.1:${port}`, output: () => output };
}
async function clean(s) {
  if (s.proc.exitCode === null) s.proc.kill();
  await s.done;
  fs.rmSync(s.dir, { recursive: true, force: true });
}

test('production refuses a new demo database without an explicit password', { timeout: 20000 }, async () => {
  const s = start();
  try {
    for (let i = 0; i < 80 && s.proc.exitCode === null; i++) await pause(100);
    assert.notEqual(s.proc.exitCode, null, 'bootstrap should fail promptly');
    assert.notEqual(s.proc.exitCode, 0);
    assert.match(s.output(), /requires MDMP_DEMO_PASSWORD/);
  } finally { await clean(s); }
});

test('production uses configured credentials, disables quick login, and redacts URL tokens', { timeout: 60000 }, async () => {
  const password = 'DeploymentTest42';
  const s = start({ MDMP_DEMO_PASSWORD: password });
  try {
    let ready = false;
    for (let i = 0; i < 200; i++) {
      try { const r = await fetch(s.base + '/api/public'); if (r.ok) { ready = true; break; } } catch { /* starting */ }
      if (s.proc.exitCode !== null) break;
      await pause(150);
    }
    assert.ok(ready, s.output());
    const post = (url, body) => fetch(s.base + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await post('/api/login', { serial: 'inst01', password: '1234' })).status, 401);
    assert.equal((await post('/api/login', { serial: 'inst01', password })).status, 200);
    assert.equal((await post('/api/admin/login', { serial: 'inst01', password })).status, 200);
    assert.equal((await post('/api/login/demo', { serial: 'stu03' })).status, 403);
    await fetch(s.base + '/api/live?token=DO-NOT-LOG-THIS-TOKEN');
    await pause(150);
    const log = fs.readFileSync(path.join(s.dir, 'access.log'), 'utf8');
    assert.match(log, /\/api\/live/);
    assert.doesNotMatch(log, /DO-NOT-LOG-THIS-TOKEN/);
  } finally { await clean(s); }
});
