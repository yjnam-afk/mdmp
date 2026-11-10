// Writes <dir>/bundle.json after a web build: every file with its size and sha256, plus a version derived from them.
// The Android app compares it with the server's copy and downloads a new screen bundle (android WebUpdater.java).
// usage: node tools/bundle-manifest.cjs [dir=dist]
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Raise this when a web change needs new native code: older APKs then keep their screens until the APK is reinstalled.
// It is compared with versionCode in android/app/build.gradle.
const MIN_NATIVE = 2; // 2: 지도 작전지역 저장 (/_offline/configure · prefetch)

const dir = path.resolve(__dirname, '..', process.argv[2] || 'dist');
const NAME = 'bundle.json';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const files = walk(dir)
  .map((p) => path.relative(dir, p).split(path.sep).join('/'))
  .filter((p) => p !== NAME)
  .sort()
  .map((p) => {
    const b = fs.readFileSync(path.join(dir, p));
    return { path: p, size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
  });
const version = crypto.createHash('sha256').update(files.map((f) => `${f.path}:${f.sha256}`).join('\n')).digest('hex').slice(0, 16);
fs.writeFileSync(path.join(dir, NAME), JSON.stringify({ version, minNative: MIN_NATIVE, files }));
console.log(`bundle ${version}: ${files.length} files, ${(files.reduce((n, f) => n + f.size, 0) / 1048576).toFixed(1)} MB`);
