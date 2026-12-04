// MDMP 작전명령 태블릿 — server: REST API under /api and the built web app (web/dist).
// 이 파일은 미들웨어 · 라우터 연결 · 서버를 켤 때 할 일만. API 는 기능 폴더마다 (accounts · tasks · answers · grading · hq · map · admin)
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { one, all as allRows, DATA_DIR } from './db.js';
import { HttpError } from './http.js';
import { liveRoute } from './live.js';
import { accounts } from './accounts/routes.js';
import { find } from './accounts/find.js';
import { students } from './accounts/students.js';
import { syncStatus } from './tasks/model.js';
import { taskList } from './tasks/list.js';
import { author } from './tasks/author.js';
import { release } from './tasks/release.js';
import { stats } from './grading/stats.js';
import { questions } from './tasks/questions.js';
import { answers } from './answers/routes.js';
import { sweepTimeUp } from './answers/model.js';
import { grading } from './grading/routes.js';
import { rubrics, setupRubricTemplates, freezePublished } from './grading/rubrics.js';
import { learn, setupLearnSent } from './grading/learn.js';
import { answerKey } from './grading/answerKey.js';
import { ai, startAiQueue } from './grading/ai.js';
import { hq } from './hq/routes.js';
import { upgradePlainOrders } from './hq/store.js';
import { runHqStartupFixes } from './hq/startupFixes.js';
import { geo, tileProxy } from './map/geo.js';
import { aetem } from './map/aetem.js';
import { terrain } from './map/terrain.js';
import { avenues } from './map/avenues.js';
import { seedDemo, sampleClassesOnce } from './seed/seed.js';
import { sampleSyncOnce } from './seed/sampleSync.js';
import { sampleEnrichOnce } from './seed/sampleEnrich.js';
import { resampleOnce, markResampled } from './seed/resample.js';
import { admin, ensureAdmin, startAutoBackup } from './admin/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
// 안드로이드 앱: 화면은 단말 안 (http://localhost) 에서 뜨고 이 서버와 통신한다 — 그 출처만 허용 (로그인은 쿠키가 아니라 Bearer 토큰)
const APP_ORIGINS = new Set(['http://localhost', 'https://localhost', 'capacitor://localhost']);
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && APP_ORIGINS.has(o)) { res.set('Access-Control-Allow-Origin', o); res.set('Vary', 'Origin'); res.set('Access-Control-Allow-Headers', 'content-type, authorization'); res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS'); res.set('Access-Control-Max-Age', '86400'); }
  if (req.method === 'OPTIONS' && o && APP_ORIGINS.has(o)) return res.status(204).end();
  next();
});
// 접속 기록 (다른 PC 에서 안 열릴 때 서버까지 닿는지 보려고): data/access.log 에 시각 · 접속 IP · 요청 · 응답 코드 · 걸린 시간
const accessLog = path.join(DATA_DIR, 'access.log');
app.use((req, res, next) => { const t0 = Date.now(); res.on('finish', () => { if (process.env.MDMP_ACCESS_LOG === '0' || req.path.startsWith('/tiles') || req.path.startsWith('/fonts') || req.path.startsWith('/assets')) return; fs.appendFile(accessLog, `${new Date().toISOString()} ${req.socket.remoteAddress} ${req.method} ${req.path} ${res.statusCode} ${Date.now() - t0}ms
`, () => {}); }); next(); });
// map tiles / glyphs for the overlay editor (before the JSON parser and the page fallback)
app.use(['/tiles', '/fonts'], tileProxy);
app.use(express.json({ limit: '4mb' }));
app.get('/api/live', liveRoute);
// the built web app's version (index.html time) — an open page that was loaded before a new build tells the user to reload
//   ?app=inst 교관 브라우저 (/inst) · 그 밖 학생 (/) — pages/NewBuild.jsx
app.get('/api/build', (req, res) => { let v = ''; try { v = String(fs.statSync(path.join(here, '..', '..', 'web', 'dist-app', req.query.app === 'inst' ? 'instructor-web' : 'student', 'index.html')).mtimeMs); } catch { /* no build */ } res.set('Cache-Control', 'no-store').json({ build: v }); });
app.use('/api/admin', admin); // 관리자 웹 콘솔 (/admin)
app.use('/api',
  accounts, taskList, answers, grading, rubrics, learn, find, // 로그인 · 과제 목록 · 답안 · 채점 · 루브릭 · 학습자료 · 아이디 · 비밀번호 찾기
  author, students, release, stats, questions, hq, answerKey, ai, // 출제 · 학생 명단 · 결과 공개 · 통계 · 질문 · 상급부대 계획 · 답안지 · AI 비교
  geo, terrain, avenues, aetem);                                       // 지도 · 문제지 지형분석 (aetem) · 지형 분석
app.use('/api', (_req, _res, next) => next(new HttpError(404, '없는 API입니다')));
// 관리자 웹 콘솔 (PC) — 화면설계 ADM-01~08 · server/admin 의 정적 파일 (글꼴은 web 빌드의 /fonts/PretendardVariable.woff2)
app.use('/admin', express.static(path.join(here, '..', 'admin'), { setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
// 화면 묶음 (web/dist-app — tools/auto-update.mjs · web npm run build 가 만든다 · 사용자 2026-11-12 「학생 앱과 교관 앱을 분리」 「브라우저도」):
//   /                학생 (학생 앱과 같은 묶음). 맨 위의 bundle.json 도 학생 것 — 앱을 나누기 전의 APK 는 화면 업데이트를 여기서 찾으므로
//                    다시 설치하지 않아도 학생 앱 화면으로 바뀐다
//   /inst/           교관 (브라우저 — 교관 앱과 같은 화면, 주소만 /inst 아래)
//   /app/student · /app/instructor   앱의 화면 자동 업데이트 (android WebUpdater — bundle.json 과 그 파일들)
const appDist = (name) => path.join(here, '..', '..', 'web', 'dist-app', name);
for (const role of ['student', 'instructor']) app.use(`/app/${role}`, express.static(appDist(role), { index: false, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
// 브라우저에서 학생 · 교관을 다른 포트로 (사용자 2026-11-13 「나눠」 — 같은 주소 (…:8787) 라 브라우저가 저장한 아이디를 학생 · 교관 로그인에 서로 채웠다):
//   학생 http://<서버>:8787/ · 교관 http://<서버>:8788/inst/ (MDMP_INST_PORT, 0 = 나누지 않음). 화면 주소 (아래 page) 만 옮긴다 —
//   API · 앱 화면 묶음 (/app) · 관리자 웹 · 그림 · 글꼴은 두 포트 모두 그대로. 포트가 없는 주소 (터널 등) 는 옮기지 않는다
const PORT = Number(process.env.PORT || 8787);
const INST_PORT = Number(process.env.MDMP_INST_PORT ?? PORT + 1) === PORT ? 0 : Number(process.env.MDMP_INST_PORT ?? PORT + 1); // 같은 포트면 나누지 않음
let instUp = false; // 교관 포트가 실제로 열렸을 때만 옮긴다 (열지 못하면 교관 화면이 사라지지 않게)
// 나누기 전 주소 (교관 화면도 맨 위에 있었다 — 즐겨찾기 · 열린 탭): /i · /k · /v → /inst 아래로 (거기서 교관 포트로)
app.get(/^\/(i|k|v)\//, (req, res) => res.redirect(302, '/inst' + req.originalUrl));
// 화면 주소는 그 묶음의 index.html · 없는 파일 (예: 예전 화면의 조각) 은 404 · 다른 쪽 포트로 들어온 화면 주소는 제 포트로 (other = [포트, 주소])
const page = (dir, other) => (req, res) => {
  if (/\.[a-z0-9]+$/i.test(req.path)) return res.status(404).end();
  const m = instUp && /^(.+):(\d+)$/.exec(req.headers.host || '');
  if (m && req.socket.localPort === other[0]) return res.redirect(302, `${req.protocol}://${m[1]}:${INST_PORT}${other[1](req)}`);
  const f = path.join(dir, 'index.html');
  if (!fs.existsSync(f)) return res.status(503).type('text/plain; charset=utf-8').send('화면을 아직 빌드하지 않았습니다 (app/web 에서 npm run build)');
  res.set('Cache-Control', 'no-cache').sendFile(f);
};
app.use('/inst', express.static(appDist('instructor-web'), { index: false }), page(appDist('instructor-web'), [PORT, (req) => req.originalUrl]));
app.use(express.static(appDist('student'), { index: false }));
app.get('*', page(appDist('student'), [INST_PORT, () => '/inst/']));
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(err);
  // 서버가 일부러 낸 오류 (HttpError — 예: 「Python이 설치되어 있지 않아 문서를 읽을 수 없습니다」) 는 500 이어도 그 문구를 보낸다
  res.status(status).json({ error: status >= 500 && !(err instanceof HttpError) ? '서버 오류가 발생했습니다' : err.message, ...(err.role ? { role: err.role } : {}) });
});

// ── 서버를 켤 때 (순서대로): 기본 루브릭 · 자동 AI 채점 대기열 · 예전 상급부대 계획 맞추기 · 빈 DB 면 개발용 샘플 · 첫 관리자 · 자동 백업 ·
//   예전 글 문제지 → 작전명령서 · 시각에 따른 과제 상태
setupRubricTemplates();
startAiQueue();
runHqStartupFixes();
if (!one('SELECT id FROM users LIMIT 1')) { seedDemo(); markResampled(DATA_DIR); } // 새로 채운 시연 DB 는 이미 수준별 답안 — 다시 만들지 않는다
sampleClassesOnce(DATA_DIR); // 반 샘플 (시연 데이터에만 · 한 번)
sampleSyncOnce(DATA_DIR); // 샘플 과제 적 편제 (교리) · 참고 교범 · 작전지역 (시연 데이터에만 · 한 번)
freezePublished(); // 빈 DB 에 방금 넣은 샘플 · 샘플 맞추기가 다시 배포 상태로 돌린 과제도 이번 기동에 굳힌다 (전에는 굳히기가 샘플보다 먼저 돌아 다음 기동까지 굳지 않았다 — 검수 2026-12-03). 아래 보강은 루브릭을 쓰지 않는다
sampleEnrichOnce(DATA_DIR); // 샘플 채점 보강: 단계 코멘트 · 종합 코멘트 · 학습 포인트 · AI 판정 이견 · 도/서식 판정 · 자동 표본 (시연 데이터에만 · 한 번)
resampleOnce(DATA_DIR); // 예시 답안을 수준별 (우수 · 보통 · 미흡) 로 다시 (시연 데이터에만 · 한 번 — seed/resample.js)
ensureAdmin();
// 전체 백업: 하루 한 번 data/backups 에 DB 사본 (최근 MDMP_BACKUP_KEEP 개, 기본 14)
if (process.env.MDMP_AUTO_BACKUP !== '0') startAutoBackup();
// 예전 글 문제지 → 작전명령서 (교관 출제 · 학생 문제지가 같은 명령서)
upgradePlainOrders();
setupLearnSent(); // 학습자료 「보내기」 가 생기기 전에 공개된 과제 — 지금 체크한 것을 보낸 것으로
// 공개 예정 → 진행 중 · 진행 중 → 마감 by the clock, pushed to open pages even when nobody is asking
setInterval(() => { for (const t of allRows("SELECT * FROM tasks WHERE status IN ('scheduled', 'open')")) syncStatus(t); sweepTimeUp(); }, 15000).unref(); // 공개 · 마감 시각 · 학생 제한시간 (자동 제출)
app.listen(PORT, () => console.log(`MDMP server http://localhost:${PORT}`));
if (INST_PORT) app.listen(INST_PORT, () => { instUp = true; console.log(`MDMP 교관 브라우저 http://localhost:${INST_PORT}/inst/`); }).on('error', (e) => console.error('교관 포트', INST_PORT, e.message, '— 교관 화면은 학생 포트의 /inst 그대로'));
