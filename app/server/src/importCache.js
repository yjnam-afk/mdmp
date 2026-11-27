// Content-addressed artifacts only: no user IDs, task IDs, or mutable editor state.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const server = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const root = process.env.MDMP_IMPORT_CACHE_DIR || path.join(process.env.MDMP_DATA_DIR || path.join(server, 'data'), 'import-cache');
const TTL = 7 * 86400000, MAX_BYTES = 512 * 1024 * 1024, MAX_ENTRY = 64 * 1024 * 1024;
const pending = new Map();
export const digest = (data) => createHash('sha256').update(data).digest('hex');
let revision;
export function importRevision() {
  if (revision) return revision;
  const hash = createHash('sha256');
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (['__pycache__', 'tests', 'test'].includes(e.name)) continue;
      const file = path.join(dir, e.name);
      if (e.isDirectory()) walk(file);
      else if (/\.(js|py|json)$/.test(e.name)) hash.update(path.relative(server, file).replaceAll('\\', '/')).update(fs.readFileSync(file));
    }
  };
  for (const dir of ['src/hq', 'py', 'library', '../shared']) walk(path.join(server, dir));
  revision = hash.digest('hex');
  return revision;
}
function prune() {
  const files = fs.readdirSync(root).filter((x) => x.endsWith('.json')).map((name) => {
    const file = path.join(root, name), stat = fs.statSync(file);
    return { file, time: stat.mtimeMs, size: stat.size };
  }).sort((a, b) => b.time - a.time);
  let bytes = 0;
  files.forEach((f, i) => { bytes += f.size; if (i >= 128 || bytes > MAX_BYTES || Date.now() - f.time > TTL) fs.unlinkSync(f.file); });
}
export async function cachedImport(kind, input, produce, { cacheable = () => true, bypass = false } = {}) {
  const key = digest(JSON.stringify([kind, input]));
  const file = path.join(root, key + '.json');
  if (!bypass) try {
    const stat = await fs.promises.stat(file);
    if (stat.size <= MAX_ENTRY && Date.now() - stat.mtimeMs < TTL) {
      const value = JSON.parse(await fs.promises.readFile(file, 'utf8'));
      if (cacheable(value)) return { value, hit: true };
    }
  } catch { /* missing/corrupt cache must never prevent an import */ }
  if (pending.has(key)) return { value: structuredClone(await pending.get(key)), hit: true };
  const job = (async () => {
    const value = await produce();
    if (cacheable(value)) {
      const temp = file + '.' + randomUUID() + '.tmp';
      try {
        const json = JSON.stringify(value);
        if (Buffer.byteLength(json) <= MAX_ENTRY) {
          await fs.promises.mkdir(root, { recursive: true, mode: 0o700 });
          await fs.promises.writeFile(temp, json, { mode: 0o600 });
          await fs.promises.rename(temp, file);
          prune();
        }
      } catch { /* a full/read-only disk falls back to normal processing */ }
      finally { await fs.promises.unlink(temp).catch(() => {}); }
    }
    return value;
  })();
  pending.set(key, job);
  try { return { value: structuredClone(await job), hit: false }; } finally { if (pending.get(key) === job) pending.delete(key); }
}
