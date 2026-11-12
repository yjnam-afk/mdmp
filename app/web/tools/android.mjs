// 학생 앱 · 교관 앱 APK 만들기 (사용자 2026-11-12 「학생 앱과 교관 앱을 분리하자」)
//   usage: node tools/android.mjs [student] [instructor]   (없으면 둘 다) — npm run android · android:student · android:instructor
//   1. 그 역할의 화면 묶음 빌드: vite build --mode <역할> → dist-app/<역할> + bundle.json (학생 묶음에는 교관 화면이 없다 — vite.config.js)
//   2. npx cap sync android (플러그인 · 앱 설정 — capacitor.config.json webDir = dist-app/student)
//   3. 앱에 넣는 화면 (android/app/src/main/assets/public) 을 그 역할 묶음으로 바꾸고 gradlew assemble<Student|Instructor>Release
//      → android/app/build/outputs/apk/<역할>/release/app-<역할>-release.apk
//   서명은 android/keystore.properties 가 있을 때만 (열쇠 · 비밀번호는 저장소에 넣지 않는다 — build.gradle)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = path.join(WEB, 'android');
const PUBLIC = path.join(ANDROID, 'app', 'src', 'main', 'assets', 'public');
const ROLES = ['student', 'instructor'];
const want = process.argv.slice(2).filter((x) => ROLES.includes(x));
const roles = want.length ? want : ROLES;
const run = (cmd, cwd = WEB) => {
  console.log(`\n> ${cmd}`);
  const r = spawnSync(cmd, { cwd, shell: true, stdio: 'inherit' });
  if (r.status !== 0) { console.error(`실패: ${cmd}`); process.exit(r.status || 1); }
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);

for (const role of roles) {
  run(`npx vite build --mode ${role} --outDir dist-app/${role} --emptyOutDir`);
  run(`node tools/bundle-manifest.cjs dist-app/${role}`);
}
if (!fs.existsSync(path.join(WEB, 'dist-app', 'student'))) run('npx vite build --mode student --outDir dist-app/student --emptyOutDir'); // cap sync 의 webDir
run('npx cap sync android');
const gradlew = `"${path.join(ANDROID, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')}"`;
const out = [];
for (const role of roles) {
  fs.rmSync(PUBLIC, { recursive: true, force: true });
  fs.cpSync(path.join(WEB, 'dist-app', role), PUBLIC, { recursive: true });
  run(`${gradlew} assemble${cap(role)}Release`, ANDROID);
  out.push(path.join(ANDROID, 'app', 'build', 'outputs', 'apk', role, 'release', `app-${role}-release.apk`));
}
console.log('\n만든 APK:');
for (const f of out) console.log(`  ${f}${fs.existsSync(f) ? '' : '  (없음 — 서명 설정이 없으면 app-<역할>-release-unsigned.apk)'}`);
