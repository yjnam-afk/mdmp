// MDMP 작전명령 태블릿 — server: REST API under /api and the built web app (web/dist).
// 이 파일은 미들웨어 · 라우터 연결 · 서버를 켤 때 할 일만. API 는 기능 폴더마다 (accounts · tasks · answers · grading · hq · map · admin)
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { one, all as allRows } from './db.js';
import { HttpError } from './http.js';
import { liveRoute } from './live.js';
import { accounts } from './accounts/routes.js';
import { find } from './accounts/find.js';
import { students } from './accounts/students.js';
import { syncStatus } from './tasks/model.js';
import { taskList } from './tasks/list.js';
import { author } from './tasks/author.js';
import { release } from './tasks/release.js';
import { questions } from './tasks/questions.js';
import { answers } from './answers/routes.js';
import { grading } from './grading/routes.js';
import { rubrics, setupRubricTemplates } from './grading/rubrics.js';
import { learn } from './grading/learn.js';
import { answerKey } from './grading/answerKey.js';
import { ai, startAiQueue } from './grading/ai.js';
import { hq } from './hq/routes.js';
import { upgradePlainOrders } from './hq/store.js';
import { runHqStartupFixes } from './hq/startupFixes.js';
import { geo, tileProxy } from './map/geo.js';
import { aetem } from './map/aetem.js';
import { seedDemo } from './seed/seed.js';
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
const accessLog = path.join(here, '..', 'data', 'access.log');
app.use((req, res, next) => { const t0 = Date.now(); res.on('finish', () => { if (req.path.startsWith('/tiles') || req.path.startsWith('/fonts') || req.path.startsWith('/assets')) return; fs.appendFile(accessLog, `${new Date().toISOString()} ${req.socket.remoteAddress} ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - t0}ms
`, () => {}); }); next(); });
// map tiles / glyphs for the overlay editor (before the JSON parser and the page fallback)
app.use(['/tiles', '/fonts'], tileProxy);
app.use(express.json({ limit: '4mb' }));
app.get('/api/live', liveRoute);
// the built web app's version (index.html time) — an open page that was loaded before a new build tells the user to reload
app.get('/api/build', (_req, res) => { let v = ''; try { v = String(fs.statSync(path.join(here, '..', '..', 'web', 'dist', 'index.html')).mtimeMs); } catch { /* no build */ } res.set('Cache-Control', 'no-store').json({ build: v }); });
app.use('/api/admin', admin); // 관리자 웹 콘솔 (/admin)
app.use('/api',
  accounts, taskList, answers, grading, rubrics, learn, find, // 로그인 · 과제 목록 · 답안 · 채점 · 루브릭 · 학습자료 · 아이디 · 비밀번호 찾기
  author, students, release, questions, hq, answerKey, ai,   // 출제 · 학생 명단 · 결과 공개 · 질문 · 상급부대 계획 · 답안지 · AI 비교
  geo, aetem);                                                // 지도 · 지형 분석
app.use('/api', (_req, _res, next) => next(new HttpError(404, '없는 API입니다')));
// 관리자 웹 콘솔 (PC) — 화면설계 ADM-01~08 · server/admin 의 정적 파일 (글꼴은 web 빌드의 /fonts/PretendardVariable.woff2)
app.use('/admin', express.static(path.join(here, '..', 'admin'), { setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
const dist = path.join(here, '..', '..', 'web', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false }));
  // app routes get the page; a missing file (e.g. an old app's asset) is a 404, not the page
  app.get('*', (req, res) => (/\.[a-z0-9]+$/i.test(req.path) ? res.status(404).end() : res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html'))));
}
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
if (!one('SELECT id FROM users LIMIT 1')) seedDemo();
ensureAdmin();
// 전체 백업: 하루 한 번 data/backups 에 DB 사본 (최근 MDMP_BACKUP_KEEP 개, 기본 14)
if (process.env.MDMP_AUTO_BACKUP !== '0') startAutoBackup();
// 예전 글 문제지 → 작전명령서 (교관 출제 · 학생 문제지가 같은 명령서)
upgradePlainOrders();
// 공개 예정 → 진행 중 · 진행 중 → 마감 by the clock, pushed to open pages even when nobody is asking
setInterval(() => { for (const t of allRows("SELECT * FROM tasks WHERE status IN ('scheduled', 'open')")) syncStatus(t); }, 15000).unref();
const port = Number(process.env.PORT || 8787);
app.listen(port, () => console.log(`MDMP server http://localhost:${port}`));
