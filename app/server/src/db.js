// SQLite (node:sqlite) — one file DB under MDMP_DATA_DIR (default server/data).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.MDMP_DATA_DIR || path.join(here, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const DB_PATH = path.join(DATA_DIR, 'mdmp.sqlite');
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, serial TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student','instructor')), pw TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL);
-- a training task (과제) and its scenario (훈련 시나리오 · 상급부대 계획·명령 · 작전지역 · 적 상황)
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, title TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('atk','def')),
  school TEXT NOT NULL, unit TEXT NOT NULL, minutes INTEGER NOT NULL,
  scenario TEXT NOT NULL, hq_order_no TEXT NOT NULL, area TEXT NOT NULL,
  hq_order TEXT NOT NULL, enemy_info TEXT NOT NULL, current_eval TEXT NOT NULL,
  rubric TEXT NOT NULL,            -- JSON {areas:[{name,w,desc}], fatal:[…]} — 루브릭 편집
  open_at TEXT, created_at TEXT NOT NULL
);
-- one student's answer to a task: all step inputs (JSON per step key), times, submission
CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id), code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted')),
  steps TEXT NOT NULL DEFAULT '{}', step_times TEXT NOT NULL DEFAULT '{}', history TEXT NOT NULL DEFAULT '[]',
  started_at TEXT NOT NULL, updated_at TEXT NOT NULL, submitted_at TEXT,
  UNIQUE (task_id, student_id)
);
-- 도/서식 versions: pen strokes on the operation map (760×640 map coordinates)
CREATE TABLE IF NOT EXISTS overlays (
  id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  layer TEXT NOT NULL, coa TEXT NOT NULL, version INTEGER NOT NULL, name TEXT NOT NULL DEFAULT '',
  strokes TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL,
  UNIQUE (submission_id, layer, coa, version)
);
-- 전투편성 versions (units + command lines)
CREATE TABLE IF NOT EXISTS orgs (
  id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  coa TEXT NOT NULL, version INTEGER NOT NULL, units TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL,
  UNIQUE (submission_id, coa, version)
);
-- grading (1차 · 2차): area grades, common indicators, fatal tags, comment, annotations (instructor pen layer)
CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  grader_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL DEFAULT 'first' CHECK (kind IN ('first','second')),
  scores TEXT NOT NULL DEFAULT '{}', common TEXT NOT NULL DEFAULT '{}', tags TEXT NOT NULL DEFAULT '[]', comment TEXT NOT NULL DEFAULT '',
  annotations TEXT NOT NULL DEFAULT '{}', candidate INTEGER NOT NULL DEFAULT 0, second_req INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
  UNIQUE (submission_id, kind)
);
-- 학습자료 큐레이션 (per task): candidates, A/B comparison, tags, commentary, publication settings
CREATE TABLE IF NOT EXISTS learn (
  task_id INTEGER PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  data TEXT NOT NULL DEFAULT '{}', registered_by INTEGER REFERENCES users(id), registered_at TEXT, updated_at TEXT NOT NULL
);
`);

// v2: task lifecycle (출제 → 공개 → 마감 → 결과 공개), targets, release settings; 교관에게 질문
const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
const addCol = (t, c, def) => { if (!cols(t).includes(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
addCol('tasks', 'status', "TEXT NOT NULL DEFAULT 'open'");   // draft | scheduled | open | closed | released
addCol('tasks', 'close_at', 'TEXT');
addCol('tasks', 'targets', "TEXT NOT NULL DEFAULT '[]'");     // student ids; [] = every student
addCol('tasks', 'release', "TEXT NOT NULL DEFAULT '{}'");     // {items:{grade, areas, common, comment, ann, learn}, missing:'exclude'|'wait'}
addCol('tasks', 'released_at', 'TEXT');
if (!cols('submissions').includes('result_seen_at')) {
  // 학생이 평가 결과를 처음 연 시각 — 학생 과제 목록의 「새 결과」 표시가 꺼진다 (결과는 「지금 할 일」 카드에 없음 — 2026-11-18)
  //   처음 만들 때: 공개한 지 7일 지난 결과는 본 것으로 (전에는 7일 뒤 빠졌다 — 지난 결과가 한꺼번에 다시 올라오지 않게)
  db.exec('ALTER TABLE submissions ADD COLUMN result_seen_at TEXT');
  db.exec("UPDATE submissions SET result_seen_at = (SELECT released_at FROM tasks WHERE tasks.id = submissions.task_id) WHERE task_id IN (SELECT id FROM tasks WHERE status = 'released' AND released_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days'))");
}
addCol('tasks', 'created_by', 'INTEGER');
// 상급부대 계획 (oplan-bundle/1 JSON from the planning tool): the bundle, its summary, and the 투명도 sheets shown to students
addCol('tasks', 'hq_bundle', 'TEXT');
// 도/서식 on the geo map (overlay editor ported from ../참고/app): format 'geo' rows keep shapes [lng,lat] + editor layers;
// 'svg' rows are the older pixel strokes. auto = 자동 저장 version that later edits keep updating until 「새 버전으로 저장」
addCol('overlays', 'format', "TEXT NOT NULL DEFAULT 'svg'");
addCol('overlays', 'shapes', 'TEXT');
addCol('overlays', 'layers', 'TEXT');
addCol('overlays', 'auto', 'INTEGER NOT NULL DEFAULT 0');
// 전투편성도 같은 규칙: auto = 자동 저장 버전 (편집기를 닫을 때 버전으로 고정)
addCol('orgs', 'auto', 'INTEGER NOT NULL DEFAULT 0');
addCol('tasks', 'hq_meta', 'TEXT');
addCol('tasks', 'hq_show', "TEXT NOT NULL DEFAULT '[]'");
// 답안지 (평가용 · 학생 비공개): the instructor's model order, same oplan-bundle form (imported or written in the editor)
addCol('tasks', 'key_bundle', 'TEXT');
addCol('tasks', 'key_meta', 'TEXT');
// 과제 출제 (InstAuthor prototype): 교관 전용 메모 (출제 의도 · 모범 답안 요지 — 답안 평가 화면에 함께) and the step settings
// { outputs:{'stage-item':bool}, refs:{i:bool}, layers:[bool×8], opts:{i:bool}, sample:n, openAt?:'MM-DD HH:MM' }
addCol('tasks', 'inst_note', "TEXT NOT NULL DEFAULT ''");
addCol('tasks', 'config', "TEXT NOT NULL DEFAULT '{}'");
// 답안지 (교관 모범답안): a submission of the task written in the student screens — never counted, listed or graded
addCol('submissions', 'is_key', 'INTEGER NOT NULL DEFAULT 0');
// AI 비교 (답안 평가 › 「AI 비교」): the 답안지 ↔ 학생 답안 item verdicts and the suggested 등급 per rubric area —
// { at, model, items:[{tab, key, item, verdict, note}], areas:{i:{grade, gradeIndex, reason}}, skipped:[tab…] }. 교관 전용 (never sent to students);
// the instructor's own scores are never overwritten by it
addCol('grades', 'ai', 'TEXT');
addCol('grades', 'learn_points', 'TEXT'); // 학습자료 후보로 고를 때 교관이 정한 학습 포인트 (없으면 채점 결과에서 — shared learnPoints)
// 자동 AI 채점 대기열 (사용자 2026-11-10): 제출되면 한 줄 — queued · running · wait_key (모범답안 없음) · done · failed
db.exec(`CREATE TABLE IF NOT EXISTS ai_jobs (
  submission_id INTEGER PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  state TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, error TEXT, next_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);`);
// 문제지 핵심 항목 (학생 1단계): { enemy, friendly, mission, intent, ours, oursUnit, coord, units: [{ unit, text }] }
addCol('tasks', 'brief', "TEXT NOT NULL DEFAULT '{}'");
// 루브릭 관리 (교관 메인 › 루브릭 관리): 공격 · 방어 루브릭 템플릿 — 과제 출제 › 채점 기준에서 골라 과제에 복사 (tasks.rubric)
db.exec(`
CREATE TABLE IF NOT EXISTS rubric_templates (
  id INTEGER PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL, rubric TEXT NOT NULL, created_by INTEGER, updated_at TEXT NOT NULL
);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id), stage INTEGER NOT NULL, text TEXT NOT NULL,
  answer TEXT, answered_by INTEGER REFERENCES users(id), created_at TEXT NOT NULL, answered_at TEXT
);
`);

// 관리자 웹 (화면설계 ADM-01~08 · 계정관리정책): 관리자 권한 (교관 계정의 속성) · 사용/비활성 · 초기 비밀번호 상태 · 등록/수정 일시
// sessions.surface: 'app' 태블릿 · 'web' 관리자 콘솔 (웹은 한 계정 한 기기 — 새로 로그인하면 이전 웹 세션을 끊는다)
addCol('users', 'admin', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'active', 'INTEGER NOT NULL DEFAULT 1');
addCol('users', 'pw_temp', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'created_at', 'TEXT');
addCol('users', 'updated_at', 'TEXT');
addCol('sessions', 'surface', "TEXT NOT NULL DEFAULT 'app'");
// 로그인 정책 (accounts/policy.js): 세션 마지막 사용 · 접속 단말 · 계정 잠금 (틀린 횟수 · 잠김 끝 시각) · 접속 기록
addCol('sessions', 'last_seen', 'TEXT');
addCol('sessions', 'ip', 'TEXT');
addCol('sessions', 'ua', 'TEXT');
addCol('users', 'fail_count', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'locked_until', 'TEXT');
db.exec(`CREATE TABLE IF NOT EXISTS login_log (
  id INTEGER PRIMARY KEY, user_id INTEGER, serial TEXT, name TEXT, role TEXT, surface TEXT NOT NULL,
  result TEXT NOT NULL, reason TEXT, ip TEXT, ua TEXT, at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_log_at ON login_log (at);
-- 비밀번호 찾기 요청 (accounts/find.js): 초기화하면 닫힌다 (done)
CREATE TABLE IF NOT EXISTS account_requests (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, serial TEXT, name TEXT, role TEXT,
  status TEXT NOT NULL DEFAULT 'open', ip TEXT, created_at TEXT NOT NULL, handled_by INTEGER, handled_at TEXT
);`);

// 질문 열람 (사용자 2026-11-11 「상대가 열람하면 고치기는 불가」): seen_at = 교관이 질문을 연 시각 (그 뒤 학생은 질문을 못 고치고 못 지움) ·
// answer_seen_at = 학생이 답변을 본 시각 (그 뒤 교관은 답변을 못 고침). 목록을 받는 것 (오프라인 미리받기) 은 열람이 아니다 — 화면이 POST /questions/:id/seen
addCol('questions', 'seen_at', 'TEXT');
addCol('questions', 'answer_seen_at', 'TEXT');
// 학생 도/서식 보관함 (이름 메뉴) 에서 뺀 도/서식 — 답안은 그대로, 보관함 목록에서만 안 보인다 (사용자 2026-11-16 「삭제 왜 안돼?」)
//   그 버전 하나만 (그 도/서식을 다시 고치면 새 버전이 보관함에 다시 보인다)
// 보관함 사본 (사용자 2026-11-16 「도서식 보관함에 복제가 그런 복제냐?」): 보관함 안에서 복제한 도/서식 — 답안과 따로 고치고 지우고,
//   편집기 「보관함」 서랍에서 방책에 넣는다. src = 어디서 복제했는지 (보기용 글)
db.exec(`CREATE TABLE IF NOT EXISTS library_items (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, layer TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', shapes TEXT NOT NULL DEFAULT '[]', layers TEXT NOT NULL DEFAULT '[]', src TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
db.exec(`CREATE TABLE IF NOT EXISTS library_hidden (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, overlay_id INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, overlay_id))`);
// 답안 평가 코멘트 (사용자 2026-11-19 「단계 항목별 AI 코멘트가 보이고 교관 코멘트도 함께 세트로」 · 「항목은 옵션으로, 단계마다는 필수」):
//   area_notes = { 영역 번호: 교관 단계 코멘트 } (필수 — 평가 저장 전에 단계마다) ·
//   item_notes = { '영역|항목': { v: 교관 판정, note } } — AI 항목 판정 (일치 · 부분 …) 에 동의하지 않을 때 (선택). 학생에게 보이지 않는다 (데이터 수집)
addCol('grades', 'area_notes', "TEXT NOT NULL DEFAULT '{}'");
addCol('grades', 'item_notes', "TEXT NOT NULL DEFAULT '{}'");
// 평가 저장 때 교관이 AI 평가 보기로 연 단계 (영역 번호 배열) — 그 단계의 AI 항목 판정은 「확인 후 동의」, 안 연 단계는 미확인 (D1 2026-11-25)
addCol('grades', 'checked_tabs', "TEXT NOT NULL DEFAULT '[]'");
// 2차 채점을 맡은 교관 (1차 채점 줄에 — 출제 교관이 「2차 채점 요청」 때 고른다, 사용자 2026-11-19 「2차 채점 요청을 다른 교관이 하게」)
addCol('grades', 'second_to', 'INTEGER');
// 반 (사용자 2026-11-19 「어드민에서 반 이름을 설정하게 · 학생들 반을 넣어주고 · 반 담당 교관을 넣으면」): 반 이름은 관리자가 정한다 (현장 편성을 우리가 모른다)
//   학생은 한 반 (users.class_id) · 교관은 여러 반 · 반 하나에 여러 교관 (class_instructors) · 과제 대상을 반으로 (tasks.target_classes)
db.exec(`CREATE TABLE IF NOT EXISTS classes (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS class_instructors (class_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (class_id, user_id));`);
addCol('users', 'class_id', 'INTEGER');
addCol('tasks', 'target_classes', "TEXT NOT NULL DEFAULT '[]'");
// AI 판정 이견 누적 (관리자 — 「나중에 어드민에서도 누적으로 쌓여야」): 채점을 저장할 때마다 그 답안 · 차수의 이견을 지금 것으로 바꾼다.
//   AI 판정 · 근거는 그때의 것을 함께 적어 둔다 (AI 를 다시 돌려도 그때 무엇에 이견을 냈는지 남게). 답안이 지워져도 남는다 (참조 없음) · 교관 성명은 적지 않는다 (채점 학습 데이터 규칙)
db.exec(`CREATE TABLE IF NOT EXISTS ai_feedback (
  id INTEGER PRIMARY KEY, task_id INTEGER, task_code TEXT, task_type TEXT, submission_id INTEGER NOT NULL, sub_code TEXT, kind TEXT NOT NULL,
  area INTEGER NOT NULL, area_name TEXT, item TEXT NOT NULL, ai_verdict TEXT, ai_note TEXT, ai_model TEXT, verdict TEXT, note TEXT,
  student_text TEXT, key_text TEXT, grader_id INTEGER, at TEXT NOT NULL
)`);
db.exec('CREATE INDEX IF NOT EXISTS ai_feedback_sub ON ai_feedback (submission_id, kind)');
db.exec('CREATE INDEX IF NOT EXISTS ai_feedback_at ON ai_feedback (at)');

export const now = () => new Date().toISOString();
export const J = (v) => JSON.stringify(v ?? null);
export const P = (s, fb) => { try { return s == null ? fb : JSON.parse(s); } catch { return fb; } };
export const one = (sql, ...a) => db.prepare(sql).get(...a);
export const all = (sql, ...a) => db.prepare(sql).all(...a);
export const run = (sql, ...a) => db.prepare(sql).run(...a);
export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
