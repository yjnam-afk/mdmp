// Runs the MDMP server and keeps it current: when GitHub has new commits it pulls them, rebuilds the web screens
// and restarts the server if server code changed. Tablets then pick up the new screens at their next launch.
// usage: node app/tools/auto-update.mjs   (start-server.cmd runs this) · MDMP_UPDATE_MS = check interval, default 60000
//
// Never overwrites local work: git pull --ff-only refuses when local changes collide, and the next check tries again.
// A failed build leaves the running screens untouched: it is built next to dist and swapped in only when complete.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(APP, 'web'), SERVER = path.join(APP, 'server');
const INTERVAL = Number(process.env.MDMP_UPDATE_MS || 60000);
const DATA = process.env.MDMP_DATA_DIR || path.join(SERVER, 'data');
fs.mkdirSync(DATA, { recursive: true });
const LOG = path.join(DATA, 'auto-update.log');
const log = (m) => { const line = `${new Date().toISOString()} ${m}`; console.log(line); fs.appendFileSync(LOG, line + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sh(cmd, cwd = APP) {
  return new Promise((ok) => {
    const c = spawn(cmd, { cwd, shell: true, windowsHide: true });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => ok({ code, out: out.trim() }));
  });
}

// ── the server process
let child = null, stopping = false;
function startServer() {
  child = spawn(process.execPath, ['src/index.js'], { cwd: SERVER, stdio: 'inherit', windowsHide: true });
  child.on('exit', (code) => {
    child = null;
    if (stopping) return;
    log(`server exited (${code}) · restarting`);
    setTimeout(startServer, 2000);
  });
}
async function restartServer() {
  stopping = true;
  if (child) { const c = child; const gone = new Promise((r) => c.once('exit', r)); c.kill(); await gone; }
  stopping = false;
  startServer();
  log('server restarted');
}

// ── the web build
async function renameRetry(a, b) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(a, b); return; } catch (e) { if (i >= 9) throw e; await sleep(500); } // a tile or page being served can hold a file briefly
  }
}
// 화면 묶음 셋 (web/vite.config.js · server/src/index.js): 학생 (브라우저 / · 학생 앱 화면 업데이트) · 교관 앱 (화면 업데이트) · 교관 브라우저 (/inst)
const TARGETS = [['student', 'dist-app/student'], ['instructor', 'dist-app/instructor'], ['instructor-web', 'dist-app/instructor-web']];
async function buildOne(mode, out) {
  const next = path.join(WEB, out + '.new'), live = path.join(WEB, out), old = path.join(WEB, out + '.old');
  fs.rmSync(next, { recursive: true, force: true });
  let r = await sh(`npx vite build --mode ${mode} --outDir ${out}.new --emptyOutDir`, WEB);
  if (r.code) { log(`web build (${mode}) FAILED: ` + r.out.slice(-600)); return false; }
  r = await sh(`node tools/bundle-manifest.cjs ${out}.new`, WEB);
  if (r.code) { log(`bundle manifest (${mode}) FAILED: ` + r.out.slice(-300)); return false; }
  fs.rmSync(old, { recursive: true, force: true });
  if (fs.existsSync(live)) await renameRetry(live, old);
  try { await renameRetry(next, live); } catch (e) { await renameRetry(old, live); throw e; }
  fs.rmSync(old, { recursive: true, force: true });
  log(`${mode}: ${r.out}`);
  return true;
}
async function buildWeb() {
  let ok = true;
  for (const [mode, out] of TARGETS) if (!(await buildOne(mode, out))) ok = false;
  return ok;
}

// ── one check
let needBuild = false, running = false;
async function check() {
  if (running) return;
  running = true;
  try {
    if (!(await sh('git fetch -q')).code) {
      const behind = await sh('git rev-list --count HEAD..@{u}');
      if (!behind.code && Number(behind.out) > 0) {
        const before = (await sh('git rev-parse HEAD')).out;
        const pull = await sh('git pull -q --ff-only');
        if (pull.code) log('pull refused, will retry: ' + pull.out.slice(0, 300));
        else {
          const head = (await sh('git rev-parse --short HEAD')).out;
          const changed = (await sh(`git diff --name-only ${before} HEAD`)).out.split(/\r?\n/);
          log(`pulled ${head}: ${changed.length} files`);
          if (changed.includes('app/web/package-lock.json')) await sh('npm install --no-audit --no-fund', WEB);
          if (changed.includes('app/server/package-lock.json')) await sh('npm install --no-audit --no-fund', SERVER);
          if (changed.some((f) => /^app\/(web\/(src|public|index\.html|tools|vite)|shared)/.test(f))) needBuild = true;
          if (changed.some((f) => /^app\/(server\/src|shared)/.test(f))) await restartServer();
        }
      }
    }
    if (needBuild && (await buildWeb())) needBuild = false;
  } catch (e) { log('check failed: ' + e.message); }
  running = false;
}

startServer();
log(`auto-update on · every ${Math.round(INTERVAL / 1000)}s`);
setInterval(check, INTERVAL);
setTimeout(check, 3000);
const quit = () => { stopping = true; if (child) child.kill(); process.exit(0); };
process.on('SIGINT', quit);
process.on('SIGTERM', quit);
