// 관리자 웹 콘솔 스타일: html/어드민/MDMP_관리자_웹.html 의 <style> 을 src/admin/admin.css 로 옮긴다 (글꼴 경로만 /fonts/ 로).
// 시안이 바뀌면 다시 실행: node app/web/tools/admin-css.cjs
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..', '..');
const src = path.join(root, 'html', '어드민', 'MDMP_관리자_웹.html');
const out = path.join(__dirname, '..', 'src', 'admin', 'admin.css');
const L = fs.readFileSync(src, 'utf8').split(/\r?\n/);
const i = L.findIndex((l) => l.endsWith('<style>'));
const j = L.findIndex((l) => l.startsWith('</style>'));
if (i < 0 || j < i) throw new Error('<style> 을 찾지 못했습니다');
const css = L.slice(i + 1, j).join('\n').split('url("fonts/PretendardVariable.woff2")').join('url("/fonts/PretendardVariable.woff2")');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, '/* 자동 생성: html/어드민/MDMP_관리자_웹.html 의 <style> 그대로 (글꼴 경로만 /fonts/). 고치지 말고 시안을 고친 뒤\n   node app/web/tools/admin-css.cjs */\n' + css + '\n');
console.log(`admin.css ← ${path.basename(src)} lines ${i + 2}-${j} (${css.length} chars)`);
