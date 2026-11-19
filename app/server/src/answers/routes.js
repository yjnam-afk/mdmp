// 답안 쓰기 API: 학생의 내 답안 (처음 열 때 만듦) · 교관의 답안지 (학생 화면 모양) · 단계 입력 저장 · 방책 추가 · 삭제 ·
// 도/서식 · 전투편성 버전 · 제출
import express from 'express';
import { one, all, run, tx, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { DRAW_LAYERS, isEnemyLayer, coaAddSteps, coaDeleteSteps, pubOpt } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';
import { allowSecond } from '../accounts/scope.js';
import { taskRow, taskOf, forStudent } from '../tasks/model.js';
import { overlayRow, orgRow, overlaysOf, orgsOf, subRow, ownSub, writable, editable, checkGeo, autoSubmit } from './model.js';
import { startKeyFill, keyFillJobs, keyStale, readRefs } from '../grading/keyFill.js';

export const answers = express.Router();

// student: my answer for a task (created on first open — 작성 시작)
answers.get('/tasks/:id/mine', need('student'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!forStudent(t, req.user.id)) throw new HttpError(404, '과제가 없습니다');
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id);
  autoSubmit(s, t); // 제한시간이 지났으면 먼저 자동 제출
  if (!s && t.status === 'scheduled') throw new HttpError(403, '아직 공개되지 않은 과제입니다');
  if (!s && t.status !== 'open') throw new HttpError(409, '작성 기간이 끝나 답안을 새로 만들 수 없습니다');
  if (!s) {
    const n = (one('SELECT COUNT(*) n FROM submissions WHERE task_id = ? AND is_key = 0', t.id).n || 0) + 1;
    const code = String(n).padStart(3, '0'); // 답안 번호는 숫자만 — 과제 번호 (A-04 · D-04) 와 헷갈렸다 (사용자 2026-11-16 「과제 넘버링도 D고 답안 넘버링도 D야?」)
    run('INSERT INTO submissions (task_id, student_id, code, started_at, updated_at) VALUES (?, ?, ?, ?, ?)', t.id, req.user.id, code, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND student_id = ?', t.id, req.user.id);
  }
  res.json({ task: taskRow(t), submission: subRow(s, { full: true }) });
});
// instructor: the task's 답안지 in the student answer form (created on first open) — the AI compares answers with it
answers.get('/tasks/:id/keysub', need('instructor'), allowSecond, (req, res) => {
  const t = taskOf(req.params.id);
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  // ?peek=1: 조회만 (답안 목록의 「모범답안 없음」 안내) — 없으면 만들지 않는다. 열어서 쓸 때만 만든다 (빈 답안지가 생겨 AI 가 그것과 비교했다)
  if (req.query.peek === '1' && !s) return res.json({ submission: null, stale: false });
  if (!s && t.created_by !== req.user.id) return res.json({ submission: null, stale: false }); // 2차 채점관은 답안지를 만들지 않는다 (읽기만)
  if (!s) {
    run("INSERT INTO submissions (task_id, student_id, code, started_at, updated_at, is_key) VALUES (?, ?, '답안지', ?, ?, 1)", t.id, req.user.id, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  }
  // 모범답안은 방책 하나 (승인 방책 = 1) — 학생처럼 방책 셋을 쓰지 않는다 (교관 2026-11-01 「방책 1·2·3 을 다 써야 하나」).
  // 방책 목록을 아직 정하지 않은 답안지만 (이미 여러 방책을 쓴 답안지는 그대로)
  const st = P(s.steps, {});
  if (!Array.isArray(st.coa?.coas) || !st.coa.coas.length) {
    run('UPDATE submissions SET steps = ? WHERE id = ?', J({ ...st, coa: { ...(st.coa || {}), coas: ['1'] }, dec: { ...(st.dec || {}), approved: st.dec?.approved || '1' } }), s.id);
    s = one('SELECT * FROM submissions WHERE id = ?', s.id);
  }
  // stale: 명령서가 AI 가 채울 때와 달라짐 — 출제 화면만 쓴다 (peek 로 부르는 채점 화면은 ?stale=1 이 없으면 계산하지 않음)
  res.json({ task: taskRow(t, true), submission: subRow(s, { full: true }), ...(req.query.peek !== '1' || req.query.stale === '1' ? { stale: keyStale(t) } : {}) });
});
// 모범답안 AI 채우기 (grading/keyFill.js): 시작 · 상태 — 빈 칸만 채운다
answers.post('/tasks/:id/keysub/ai', need('instructor'), (req, res) => res.json(startKeyFill(req.params.id)));
// 참고 교범 (refs): 명령서가 바뀌어 다시 채워야 하면 (stale) 옛 교범이라 보내지 않는다
answers.get('/tasks/:id/keysub/ai', need('instructor'), (req, res) => { const t = taskOf(req.params.id), stale = keyStale(t); res.json({ ...(keyFillJobs.get(t.id) || { state: 'none' }), refs: stale ? null : readRefs(t.id), stale }); });

// student: save one step's inputs (merged); minutes adds to that step's time log; history keeps a light edit log
answers.put('/submissions/:id/steps', need(), (req, res) => {
  const s = writable(req);
  const { key, data, minutes } = req.body || {};
  if (!['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].includes(key)) throw new HttpError(400, '알 수 없는 단계입니다');
  // 7단계는 작전명령서 문서 (부록 투명도 그림 포함) 를 담는다 — 한도를 넉넉히 (교관 2026-10-30 7단계 = 작전명령서 편집기)
  if (!data || typeof data !== 'object' || JSON.stringify(data).length > (key === 'ord' ? 3000000 : 300000)) throw new HttpError(400, '입력이 올바르지 않습니다');
  const steps = P(s.steps, {});
  steps[key] = Object.assign({}, steps[key] || {}, data);
  // 작성 과정 기록 (배포 설정) 을 끈 과제는 단계별 소요시간 · 수정 이력을 남기지 않는다
  const rec = pubOpt(P(one('SELECT config FROM tasks WHERE id = ?', s.task_id)?.config, {}), 3); // 설정만 (자주 도는 저장 — 과제 줄 전체를 다시 읽지 않는다)
  const times = P(s.step_times, {});
  if (minutes && rec) times[key] = (times[key] || 0) + Math.min(5, Number(minutes) || 0);
  const hist = P(s.history, []);
  if (rec) hist.push({ at: now(), key, fields: Object.keys(data).slice(0, 8) });
  run('UPDATE submissions SET steps = ?, step_times = ?, history = ?, updated_at = ? WHERE id = ?', J(steps), J(times), J(hist.slice(-2000)), now(), s.id);
  const row = subRow(one('SELECT * FROM submissions WHERE id = ?', s.id));
  res.json({ ok: true, updatedAt: row.updatedAt, progress: row.progress, outputs: row.outputs });
});

// 방책 삭제 + 뒤 번호 당기기 (교관 2026-10-30 「2번을 지웠다고 1 다음에 3이 오는 게 이상」): 번호가 데이터 키라서 steps 의 방책 키 ·
//   도/서식 (overlays) · 전투편성 (orgs) 의 coa 를 한 트랜잭션으로 옮긴다. 지운 방책의 도/서식 · 전투편성은 지운다 (번호가 당겨지니 보관함에 남길 수 없다).
// 방책 추가: 그 번호에 남은 것 (예전에 지운 방책의 도/서식 · 전투편성 · 입력) 을 비우고 새로 — 교관 2026-10-30 「왜 새거가 없지」
// 추가 · 삭제 공통: 쓸 수 있는 답안 · 방책 번호 · 지금 방책 목록 · 다시 보낸 작업인지
//   (단말 전송 대기열: 응답을 못 받아 다시 보낸 작업은 두 번 하지 않는다 — opId)
function coaRequest(req) {
  const s = writable(req);
  const n = String(req.body?.coa || '');
  if (!/^[1-9]$/.test(n)) throw new HttpError(400, '방책 번호가 올바르지 않습니다');
  const steps = P(s.steps, {});
  const opId = String(req.body?.opId || '').slice(0, 64);
  const repeated = !!opId && P(s.history, []).some((h) => h.op === opId);
  const c = steps.coa || {};
  const coas = Array.isArray(c.coas) && c.coas.length ? c.coas.map(String) : ['1', '2', '3'];
  return { s, n, steps, opId, repeated, coas };
}
const repeatedReply = (steps) => ({ ok: true, coas: Array.isArray(steps.coa?.coas) ? steps.coa.coas : [], repeated: true });
// 방책 작업 기록 (history 의 op = opId) 과 바뀐 steps 저장 — 트랜잭션 안에서 부른다
function saveCoaOp(s, steps, field, opId) {
  const hist = P(s.history, []); hist.push({ at: now(), key: 'coa', fields: [field], ...(opId ? { op: opId } : {}) });
  run('UPDATE submissions SET steps = ?, history = ?, updated_at = ? WHERE id = ?', J(steps), J(hist.slice(-2000)), now(), s.id);
}
answers.post('/submissions/:id/coa/add', need(), (req, res) => {
  const { s, n, steps, opId, repeated, coas } = coaRequest(req);
  if (repeated) return res.json(repeatedReply(steps));
  if (coas.includes(n)) throw new HttpError(409, '이미 있는 방책입니다');
  if (coas.length >= 5) throw new HttpError(409, '방책은 최대 5개입니다');
  coaAddSteps(steps, n);
  tx(() => {
    run('DELETE FROM overlays WHERE submission_id = ? AND coa = ?', s.id, n);
    run('DELETE FROM orgs WHERE submission_id = ? AND coa = ?', s.id, n);
    // 새 방책의 전투편성은 첫 방책 편성을 복사해 시작 (같은 부대를 달리 배치하는 일이 많다 — 교관 2026-10-30 ㅇㅇ)
    const src = coas.slice().sort((a, b) => Number(a) - Number(b))[0];
    const o = src ? one('SELECT * FROM orgs WHERE submission_id = ? AND coa = ? ORDER BY version DESC, id DESC LIMIT 1', s.id, src) : null;
    if (o) run('INSERT INTO orgs (submission_id, coa, version, units, auto, created_at) VALUES (?, ?, ?, ?, ?, ?)', s.id, n, 1, o.units, 1, now());
    saveCoaOp(s, steps, 'add:' + n, opId);
  });
  res.json({ ok: true, coas: steps.coa.coas });
});
answers.post('/submissions/:id/coa/delete', need(), (req, res) => {
  const { s, n, steps, opId, repeated, coas } = coaRequest(req);
  if (repeated) return res.json(repeatedReply(steps));
  if (!coas.includes(n)) throw new HttpError(404, '없는 방책입니다');
  if (coas.length <= 2) throw new HttpError(409, '방책은 둘 이상 남겨야 합니다');
  coaDeleteSteps(steps, n);
  tx(() => {
    run('DELETE FROM overlays WHERE submission_id = ? AND coa = ?', s.id, n);
    run('DELETE FROM orgs WHERE submission_id = ? AND coa = ?', s.id, n);
    for (let x = Number(n) + 1; x <= 9; x++) {
      run('UPDATE overlays SET coa = ? WHERE submission_id = ? AND coa = ?', String(x - 1), s.id, String(x));
      run('UPDATE orgs SET coa = ? WHERE submission_id = ? AND coa = ?', String(x - 1), s.id, String(x));
    }
    saveCoaOp(s, steps, 'delete:' + n, opId);
  });
  res.json({ ok: true, coas: steps.coa.coas });
});

// 도/서식: list, save a new version (geo 모양은 model.js checkGeo)
answers.get('/submissions/:id/overlays', need(), allowSecond, (req, res) => { const s = ownSub(req); res.json(overlaysOf(s.id)); });
answers.post('/submissions/:id/overlays', need(), (req, res) => {
  const s = writable(req);
  const { layer, coa = 'common', name = '', strokes = [], format = 'svg', shapes = [], layers = [], auto = false } = req.body || {};
  if (!DRAW_LAYERS.includes(layer)) throw new HttpError(400, '도/서식 유형이 올바르지 않습니다');
  // 적 방책 (최유력 · 최위험) 은 모든 방책 공통 한 장씩
  if (isEnemyLayer(layer) && String(coa) !== 'common') throw new HttpError(400, '적 방책은 모든 방책 공통입니다');
  if (!/^(common|[1-9])$/.test(String(coa))) throw new HttpError(400, '연결 방책이 올바르지 않습니다');
  const geo = format === 'geo';
  if (geo) checkGeo(shapes, layers);
  else if (!Array.isArray(strokes) || JSON.stringify(strokes).length > 2000000) throw new HttpError(400, '도식이 올바르지 않습니다');
  const nm = String(name).slice(0, 80);
  const last = one('SELECT * FROM overlays WHERE submission_id = ? AND layer = ? AND coa = ? ORDER BY version DESC, id DESC LIMIT 1', s.id, layer, String(coa));
  let id;
  if (geo && last && last.auto) {
    // the open 자동 저장 version: keep it current; a manual save fixes it
    run('UPDATE overlays SET name = ?, format = ?, shapes = ?, layers = ?, auto = ?, created_at = ? WHERE id = ?', nm, 'geo', J(shapes), J(layers), auto ? 1 : 0, now(), last.id);
    id = last.id;
  } else {
    const v = (last?.version || 0) + 1;
    id = run('INSERT INTO overlays (submission_id, layer, coa, version, name, strokes, format, shapes, layers, auto, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', s.id, layer, String(coa), v, nm, J(geo ? [] : strokes), geo ? 'geo' : 'svg', geo ? J(shapes) : null, geo ? J(layers) : null, auto ? 1 : 0, now()).lastInsertRowid;
  }
  run('UPDATE submissions SET updated_at = ? WHERE id = ?', now(), s.id);
  res.json(overlayRow(one('SELECT * FROM overlays WHERE id = ?', id)));
});
// 내 계정이 그린 도/서식 전부 — 편집기 「가져오기」 후보: 과제 · 방책 · 유형마다 최신 geo 버전 (도형이 있는 것만), 최근 것부터.
//   그린 것은 따로 보관함에 넣지 않아도 모두 후보다 (교관 2026-10-29 「기존에 사용했던 거는 자동 저장하면 되는 거 아냐 · 미리 보고 적용」)
answers.get('/me/overlays', need(), (req, res) => {
  const rows = all(`SELECT o.*, s.task_id, s.status AS sub_status, t.status AS task_status, t.code AS task_code, t.title AS task_title, t.type AS task_type FROM overlays o
    JOIN submissions s ON s.id = o.submission_id JOIN tasks t ON t.id = s.task_id
    WHERE s.student_id = ? AND o.format = 'geo' ORDER BY o.version DESC, o.id DESC`, req.user.id);
  const seen = new Set(), out = [];
  const hidden = new Set(all('SELECT overlay_id FROM library_hidden WHERE user_id = ?', req.user.id).map((x) => x.overlay_id)); // 보관함에서 뺀 것 (편집기 서랍에도 안 보임)
  for (const o of rows) {
    const k = `${o.submission_id}:${o.layer}:${o.coa}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (hidden.has(o.id)) continue;
    const r = overlayRow(o);
    if (!r.shapes.length) continue;
    out.push({ ...r, submissionId: o.submission_id, taskId: o.task_id, taskCode: o.task_code, taskTitle: o.task_title, taskType: o.task_type, writable: o.sub_status === 'draft' && o.task_status === 'open' }); // writable: 도/서식 보관함 (이름 메뉴) 의 편집 · 삭제
  }
  out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  res.json(out);
});
// 보관함 사본 (db.js library_items): 목록 · 복제로 만들기 · 고치기 · 지우기 — 내 것만
const LIB_LAYERS = new Set(DRAW_LAYERS);
const libRow = (x) => ({ id: x.id, layer: x.layer, name: x.name, shapes: P(x.shapes, []), layers: P(x.layers, []), src: x.src || '', createdAt: x.created_at, updatedAt: x.updated_at });
const myItem = (req) => { const x = one('SELECT * FROM library_items WHERE id = ? AND user_id = ?', req.params.id, req.user.id); if (!x) throw new HttpError(404, '보관함에 없는 도/서식입니다'); return x; };
answers.get('/me/library', need(), (req, res) => res.json(all('SELECT * FROM library_items WHERE user_id = ? ORDER BY updated_at DESC, id DESC', req.user.id).map(libRow)));
answers.post('/me/library', need(), (req, res) => {
  const { layer, name = '', shapes = [], layers = [], src = '' } = req.body || {};
  if (!LIB_LAYERS.has(layer)) throw new HttpError(400, '도/서식 종류가 올바르지 않습니다');
  checkGeo(shapes, layers);
  if (one('SELECT COUNT(*) n FROM library_items WHERE user_id = ?', req.user.id).n >= 500) throw new HttpError(409, '보관함 사본은 500개까지입니다');
  const id = run('INSERT INTO library_items (user_id, layer, name, shapes, layers, src, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', req.user.id, layer, String(name).slice(0, 80), J(shapes), J(layers), String(src).slice(0, 120), now(), now()).lastInsertRowid;
  res.json(libRow(one('SELECT * FROM library_items WHERE id = ?', id)));
});
answers.put('/me/library/:id', need(), (req, res) => {
  const x = myItem(req);
  const b = req.body || {};
  const shapes = b.shapes ?? P(x.shapes, []), layers = b.layers ?? P(x.layers, []);
  checkGeo(shapes, layers);
  run('UPDATE library_items SET name = ?, shapes = ?, layers = ?, updated_at = ? WHERE id = ?', String(b.name ?? x.name).slice(0, 80), J(shapes), J(layers), now(), x.id);
  res.json(libRow(one('SELECT * FROM library_items WHERE id = ?', x.id)));
});
answers.delete('/me/library/:id', need(), (req, res) => { const x = myItem(req); run('DELETE FROM library_items WHERE id = ?', x.id); res.json({ ok: true }); });
// 보관함에서 빼기 (답안은 그대로) — 내 도/서식만
answers.post('/me/overlays/:id/hide', need(), (req, res) => {
  const o = one('SELECT o.id FROM overlays o JOIN submissions s ON s.id = o.submission_id WHERE o.id = ? AND s.student_id = ?', req.params.id, req.user.id);
  if (!o) throw new HttpError(404, '도/서식이 없습니다');
  run('INSERT OR IGNORE INTO library_hidden (user_id, overlay_id, at) VALUES (?, ?, ?)', req.user.id, o.id, now());
  res.json({ ok: true });
});
// 전투편성: list, save a new version — auto (자동 저장) rewrites the current auto version in place; a fixing save (auto:false) closes it
answers.get('/submissions/:id/orgs', need(), allowSecond, (req, res) => { const s = ownSub(req); res.json(orgsOf(s.id)); });
answers.post('/submissions/:id/orgs', need(), (req, res) => {
  const s = writable(req);
  const { coa = '1', units = [], auto = false } = req.body || {};
  if (!/^(common|[1-9])$/.test(String(coa))) throw new HttpError(400, '연결 방책이 올바르지 않습니다');
  if (!Array.isArray(units) || JSON.stringify(units).length > 500000) throw new HttpError(400, '편성이 올바르지 않습니다');
  const last = one('SELECT * FROM orgs WHERE submission_id = ? AND coa = ? ORDER BY version DESC, id DESC LIMIT 1', s.id, String(coa));
  let id;
  if (last && last.auto) {
    run('UPDATE orgs SET units = ?, auto = ?, created_at = ? WHERE id = ?', J(units), auto ? 1 : 0, now(), last.id);
    id = last.id;
  } else {
    const v = (last?.version || 0) + 1;
    id = run('INSERT INTO orgs (submission_id, coa, version, units, auto, created_at) VALUES (?, ?, ?, ?, ?, ?)', s.id, String(coa), v, J(units), auto ? 1 : 0, now()).lastInsertRowid;
  }
  run('UPDATE submissions SET updated_at = ? WHERE id = ?', now(), s.id);
  res.json(orgRow(one('SELECT * FROM orgs WHERE id = ?', id)));
});
// 도/서식 보관함 「삭제」: 그 방책의 그 도/서식 (모든 버전) 또는 그 방책의 전투편성 (사용자 2026-11-16 「보관함에서 편집, 삭제, 복제 등도 가능해야」 · 「그 자체에서도 편집 복제 삭제를 하라고」)
//   body { layer, coa } — layer 'org' = 전투편성. 쓸 수 있는 답안만 (제출 · 마감 뒤는 막힘)
answers.post('/submissions/:id/sheet/delete', need(), (req, res) => {
  const s = writable(req);
  const layer = String(req.body?.layer || ''), coa = String(req.body?.coa || '');
  if (!layer || !coa) throw new HttpError(400, '지울 도/서식을 고르세요');
  const n = layer === 'org' ? run('DELETE FROM orgs WHERE submission_id = ? AND coa = ?', s.id, coa).changes
    : run('DELETE FROM overlays WHERE submission_id = ? AND layer = ? AND coa = ?', s.id, layer, coa).changes;
  run('UPDATE submissions SET updated_at = ? WHERE id = ?', now(), s.id);
  res.json({ ok: true, deleted: n });
});
// 교관에게 제출 — fixes the version
answers.post('/submissions/:id/submit', need('student'), (req, res) => {
  const s = ownSub(req); editable(s);
  run("UPDATE submissions SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?", now(), now(), s.id);
  run("INSERT OR IGNORE INTO ai_jobs (submission_id, state, created_at, updated_at) VALUES (?, 'queued', ?, ?)", s.id, now(), now()); // 자동 AI 채점 (grading/ai.js)
  emit('submitted', { taskId: s.task_id, submissionId: s.id, code: s.code }, 'instructor');
  res.json(subRow(one('SELECT * FROM submissions WHERE id = ?', s.id), { full: true }));
});
