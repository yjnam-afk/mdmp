// 교관 · 과제 출제: 만들기 · 고치기 · 배포 전 점검 · 공개 (배포) · 공개 예정 되돌리기 · 마감 · 지우기
//   POST /tasks · PUT /tasks/:id · GET /tasks/:id/checks · POST /tasks/:id/publish · /unpublish · /close · DELETE /tasks/:id (draft)
import express from 'express';
import fs from 'node:fs';
import { one, all, run, now, J, P } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { need } from '../accounts/session.js';
import { defaultRubric } from '../grading/rubrics.js';
import { BRIEF_KEYS, okLL } from '../hq/bundle.js';
import { imgDir } from '../hq/store.js';
import { drawArea, DEPTH_KEYS } from '../hq/area.js';
import { importReport } from '../hq/importDoc.js';
import { taskRow, taskOf, isBeforeOpen, changed, changedTask, onClosed } from './model.js';
import { subRow } from '../answers/model.js';

export const author = express.Router();

const TEXT = { title: 40, scenario: 120, unit: 60, hqOrderNo: 60, area: 80, hqOrder: 20000, enemyInfo: 20000, currentEval: 20000 };
const COLS = { title: 'title', scenario: 'scenario', unit: 'unit', hqOrderNo: 'hq_order_no', area: 'area', hqOrder: 'hq_order', enemyInfo: 'enemy_info', currentEval: 'current_eval' };
function taskFields(b, t) {
  const out = {};
  for (const [k, max] of Object.entries(TEXT)) if (b[k] !== undefined) {
    const v = String(b[k] ?? '').trim();
    if (v.length > max) throw new HttpError(400, `${k} 입력이 너무 깁니다`);
    out[COLS[k]] = v;
  }
  if (b.type !== undefined) {
    if (!['atk', 'def'].includes(b.type)) throw new HttpError(400, '작전 유형은 공격 또는 방어입니다');
    if (t && t.type !== b.type && one('SELECT id FROM submissions WHERE task_id = ? AND is_key = 0', t.id)) throw new HttpError(409, '답안이 있는 과제는 작전 유형을 바꿀 수 없습니다');
    out.type = b.type;
  }
  if (b.minutes !== undefined) {
    const m = Number(b.minutes);
    if (!Number.isInteger(m) || m < 30 || m > 1440) throw new HttpError(400, '제한시간은 30분 ~ 24시간입니다');
    out.minutes = m;
  }
  if (b.targets !== undefined) {
    if (!Array.isArray(b.targets) || b.targets.some((x) => !Number.isInteger(x))) throw new HttpError(400, '대상 학생이 올바르지 않습니다');
    const ok = new Set(all("SELECT id FROM users WHERE role = 'student' AND active = 1").map((u) => u.id));
    out.targets = J(b.targets.filter((x) => ok.has(x)));
  }
  if (b.targetClasses !== undefined) {
    if (!Array.isArray(b.targetClasses) || b.targetClasses.some((x) => !Number.isInteger(x))) throw new HttpError(400, '대상 반이 올바르지 않습니다');
    const ok = new Set(all('SELECT id FROM classes').map((c) => c.id));
    out.target_classes = J([...new Set(b.targetClasses)].filter((x) => ok.has(x)));
  }
  return out;
}
// 문제지 IPB 자료: 정해진 칸만 · 글 4000자 · 고가치표적 행 60개 (칸마다 200자)
const IPB_FIELDS = { area: [], enemy: [], terrain: ['obs', 'cover', 'obst', 'key', 'avenue', 'sum'], weather: ['date', 'bmnt', 'rise', 'set', 'eent', 'mrise', 'mset', 'moon', 'vis', 'wind', 'temp', 'hum', 'rain', 'snow', 'cloud', 'effect'], hvt: [] };
const ipbOf = (x) => {
  if (!x || typeof x !== 'object') throw new HttpError(400, 'IPB 자료가 올바르지 않습니다');
  const out = {};
  for (const [k, fs] of Object.entries(IPB_FIELDS)) {
    const v = x[k];
    if (!v || typeof v !== 'object') continue;
    const o = { on: !!v.on };
    for (const f of fs) if (v[f] != null) o[f] = String(v[f]).slice(0, 4000);
    if (k === 'hvt') o.rows = (Array.isArray(v.rows) ? v.rows : []).slice(0, 60).map((r) => Object.fromEntries(['cat', 'name', 'loc', 'note'].map((f) => [f, String(r?.[f] ?? '').slice(0, 200)])));
    out[k] = o;
  }
  return out;
};
const CODE_PREFIX = { def: 'D-', atk: 'A-' };
const DEFAULT_TITLE = { def: '대대 방어 작전명령', atk: '대대 공격 작전명령' };
const nextCode = (type) => {
  const used = new Set(all('SELECT code FROM tasks').map((x) => x.code));
  for (let i = 1; ; i++) { const c = CODE_PREFIX[type === 'def' ? 'def' : 'atk'] + String(i).padStart(2, '0'); if (!used.has(c)) return c; }
};
author.post('/tasks', need('instructor'), (req, res) => {
  const b = req.body || {};
  const type = b.type === 'def' ? 'def' : 'atk';
  const f = taskFields({ ...b, type }, null);
  const r = run(`INSERT INTO tasks (code, title, type, school, unit, minutes, scenario, hq_order_no, area, hq_order, enemy_info, current_eval, rubric, status, targets, created_by, created_at)
    VALUES (?, ?, ?, '보병학교', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
  nextCode(type), f.title || DEFAULT_TITLE[type], type, f.unit || '보병대대(증강)', f.minutes || 180,
  f.scenario || '', f.hq_order_no || '', f.area || '', f.hq_order || '', f.enemy_info || '', f.current_eval || '', J(defaultRubric(type)), f.targets || '[]', req.user.id, now());
  changed(r.lastInsertRowid, 'instructor');
  res.json(taskRow(taskOf(r.lastInsertRowid), true));
});
author.put('/tasks/:id', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  const b = req.body || {};
  // once students write, the scenario is fixed; only the deadline / limit / targets can change
  const live = !isBeforeOpen(t);
  // 공개 뒤 (진행 중 · 마감 · 공개) 고칠 수 있는 것: 제한시간 늘리기 · 대상 · 마감 시각 · 메모 · 출제 설정 (요구 산출물 · 도/서식 빼고) 뿐.
  //   그 밖의 항목을 지금 값과 다르게 보내면 409 (F2 — 검수 2026-11-20: 200 을 주고 조용히 버려 화면은 「저장됨」 이었다)
  if (live) {
    const LOCK_N = { title: '과제명', scenario: '시나리오명', unit: '작전 부대', hqOrderNo: '상급부대 명령 번호', area: '작전 지역', hqOrder: '상급부대 명령', enemyInfo: '적 상황', currentEval: '현행작전평가' };
    const bad = Object.entries(LOCK_N).filter(([k]) => b[k] !== undefined && String(b[k] ?? '').trim() !== String(t[COLS[k]] ?? '')).map(([, n]) => n);
    if (b.type !== undefined && b.type !== t.type) bad.push('작전 유형');
    if (b.brief !== undefined) {
      const cur = P(t.brief, {});
      const same = (k) => (typeof b.brief?.[k] === 'string' ? String(b.brief[k]).slice(0, 8000) === String(cur[k] ?? '') : JSON.stringify(b.brief?.[k] ?? null) === JSON.stringify(cur[k] ?? null));
      if (!b.brief || typeof b.brief !== 'object' || Object.keys(b.brief).some((k) => !same(k))) bad.push('문제지');
    }
    if (bad.length) throw new HttpError(409, `진행 중인 과제는 이 항목을 고칠 수 없습니다: ${bad.join(', ')}`);
  }
  const f = taskFields(live ? { minutes: b.minutes, targets: b.targets, targetClasses: b.targetClasses } : b, t);
  // 마감 · 결과 공개 뒤: 제한시간 · 대상 학생 · 대상 반은 그대로 (지금 값과 같으면 통과 — 화면이 한 번에 보내는 값) ·
  //   결과 공개 뒤에는 마감 시각도 (마감한 과제의 마감 연장은 다시 여는 기능이라 둔다) — 감사 2026-11-23 A5
  if (t.status === 'closed' || t.status === 'released') {
    const bad = [];
    if (f.minutes !== undefined && f.minutes !== t.minutes) bad.push('제한시간');
    if (f.targets !== undefined && JSON.stringify(P(f.targets, []).slice().sort()) !== JSON.stringify(P(t.targets, []).slice().sort())) bad.push('대상 학생');
    if (f.target_classes !== undefined && JSON.stringify(P(f.target_classes, []).slice().sort()) !== JSON.stringify(P(t.target_classes, []).slice().sort())) bad.push('대상 반');
    if (t.status === 'released' && b.closeAt !== undefined && (b.closeAt ? Date.parse(b.closeAt) : null) !== (t.close_at ? Date.parse(t.close_at) : null)) bad.push('마감 시각');
    if (bad.length) throw new HttpError(409, `${t.status === 'released' ? '결과를 공개한' : '마감한'} 과제는 이 항목을 고칠 수 없습니다: ${bad.join(', ')}`);
  }
  // 진행 중 제한시간: 늘리기만 (줄이면 이미 시간을 넘긴 학생이 지난 시각으로 곧바로 자동 제출된다 — 점검 2026-11-20 Q-26).
  //   늘리면 마감 (close_at) 도 같은 만큼 뒤로 — 아니면 늘린 시간을 마감에서 잘린다
  if (live && f.minutes !== undefined && f.minutes !== t.minutes) {
    if (f.minutes < t.minutes) throw new HttpError(409, '진행 중인 과제는 제한시간을 줄일 수 없습니다');
    if (t.close_at && b.closeAt === undefined) f.close_at = new Date(Date.parse(t.close_at) + (f.minutes - t.minutes) * 60000).toISOString();
  }
  // 교관 전용 메모 and the 출제 settings — instructor-only, editable at any time
  if (b.note !== undefined) f.inst_note = String(b.note ?? '').slice(0, 5000);
  // 문제지 핵심 항목 — students read them, so they are fixed once the task is open like the rest of the scenario
  let oursChanged = false;
  if (b.brief !== undefined && !live) {
    if (!b.brief || typeof b.brief !== 'object') throw new HttpError(400, '문제지 항목이 올바르지 않습니다');
    const o = { ...P(t.brief, {}) };
    for (const k of BRIEF_KEYS) if (b.brief[k] !== undefined) o[k] = String(b.brief[k] ?? '').slice(0, 8000);
    // 적 상황 투명도: the sheets the instructor marked (ids) — students see them under 적 상황 · 정보
    // 적 편제 (적 상황 편집 — 표에서 고친 것): [{ unit, echelon, count, note, depth, source }]
    if (b.brief.enemyOob !== undefined) o.enemyOob = (Array.isArray(b.brief.enemyOob) ? b.brief.enemyOob : []).slice(0, 80).map((u) => ({ unit: String(u?.unit ?? '').slice(0, 60), echelon: String(u?.echelon ?? '').slice(0, 6),
      count: Math.max(1, Math.min(99, Number(u?.count) || 1)), note: String(u?.note ?? '').slice(0, 120), depth: Math.max(0, Math.min(4, Number(u?.depth) || 0)), ...(u?.source === 'doctrine' ? { source: 'doctrine' } : {}) })).filter((u) => u.unit.trim());
    // 책임지역 구역 깊이 (작전지역 분석 — aetem zone_depths): { security_depth_km, mba_depth_km, forward_limit_km } (빈 값 = 기본 계산)
    // 운용자 작전지역 · 관심지역 (전술 지도에서 정점을 끌어 고친 것 — aetem 작전지역 편집 · 관심지역 편집): [[lng, lat]…] | null (자동 계산으로)
    for (const k of ['aoManual', 'aoiManual']) if (b.brief[k] !== undefined) {
      const r = b.brief[k];
      if (r === null || (Array.isArray(r) && r.length >= 3 && r.length <= 600 && r.every(okLL))) o[k] = r; else throw new HttpError(400, '작전지역 모양이 올바르지 않습니다');
    }
    if (b.brief.zoneDepths !== undefined) o.zoneDepths = Object.fromEntries(DEPTH_KEYS.map((k) => [k, Number(b.brief.zoneDepths?.[k])]).filter(([, v]) => Number.isFinite(v) && v > 0 && v < 50));
    // IPB ③ 지형분석 · ④ 기상 · ⑤ 고가치표적 (문제지 선택 자료 — web pages/problem/IpbTabs): { terrain|weather|hvt: { on, 글 칸…, rows? } }
    if (b.brief.ipb !== undefined) o.ipb = ipbOf(b.brief.ipb);
    if (b.brief.enemySheets !== undefined) o.enemySheets = Array.isArray(b.brief.enemySheets) ? b.brief.enemySheets.map(String).slice(0, 100) : null;
    // 3. 실시 · 예하부대 과업: [{ unit, text }] · 우리 부대 = oursUnit (one of them) — ours keeps that unit's 과업 text
    if (b.brief.units !== undefined) o.units = (Array.isArray(b.brief.units) ? b.brief.units : []).slice(0, 40).map((u) => ({ unit: String(u?.unit ?? '').slice(0, 80), text: String(u?.text ?? '').slice(0, 8000) }));
    if (Array.isArray(o.units) && o.units.length) { const u = o.units.find((x) => x.unit && x.unit === o.oursUnit); o.ours = u ? u.text : ''; }
    f.brief = J(o);
    const wb = P(t.brief, {});
    oursChanged = o.oursUnit !== wb.oursUnit || o.aoiKm !== wb.aoiKm || ['zoneDepths', 'aoManual', 'aoiManual'].some((k) => JSON.stringify(o[k] || null) !== JSON.stringify(wb[k] || null));
  }
  if (b.config !== undefined) { if (!b.config || typeof b.config !== 'object' || JSON.stringify(b.config).length > 20000) throw new HttpError(400, '출제 설정이 올바르지 않습니다');
    // 요구 산출물 · 도/서식 = what students' steps count: fixed once they write
    const was = P(t.config, {});
    f.config = J({ ...(live ? { ...b.config, outputs: was.outputs, layers: was.layers } : b.config), ...(was.sampled ? { sampled: was.sampled } : {}) }); // 고른 2차 채점 표본은 그대로
  }
  if (b.type && !live && b.type !== t.type) {
    const nt = b.type === 'def' ? 'def' : 'atk';
    f.rubric = J(defaultRubric(nt));
    // 유형을 바꾸면 기본 제목 · 번호도 따라간다 (D-06 이 공격인데 「대대 방어 작전명령」 이던 버그 — 사용자 2026-11-13). 교관이 고친 제목 · 번호는 그대로
    if (b.title === undefined && t.title === DEFAULT_TITLE[t.type]) f.title = DEFAULT_TITLE[nt];
    if (t.code.startsWith(CODE_PREFIX[t.type])) f.code = nextCode(nt);
  }
  if (b.closeAt !== undefined) {
    if (b.closeAt !== null && Number.isNaN(Date.parse(b.closeAt))) throw new HttpError(400, '마감 시각이 올바르지 않습니다');
    f.close_at = b.closeAt;
    if (t.status === 'closed' && b.closeAt && b.closeAt > now()) f.status = 'open'; // 마감 연장
  }
  const keys = Object.keys(f);
  if (keys.length) { run(`UPDATE tasks SET ${keys.map((k) => k + ' = ?').join(', ')} WHERE id = ?`, ...keys.map((k) => f[k]), t.id); changedTask(t); }
  // 우리 부대가 바뀌면 작전지역 · 관심지역도 그 대대 구역으로
  if (oursChanged) drawArea(t.id);
  res.json(taskRow(taskOf(t.id), true));
});
// check list shown by 과제 출제 before 배포
// step = 고치는 출제 단계 (0 과제 · 1 문제지) — 화면이 이름으로 가르지 않게 (출제 점검 · 과제 현황 카드 · 배포 막기가 같은 목록)
export function authorChecks(t) {
  const br = P(t.brief, {});
  return [
    // 훈련 시나리오명은 배포를 막지 않는다 (과제명이 있으면 됨 — 2026-10-28)
    ['과제명', !!t.title.trim(), null, 0], ['작전 부대', !!t.unit.trim(), null, 0],
    ['상급부대 계획 · 명령 번호', !!t.hq_order_no.trim()], ['작전 지역', !!t.area.trim()],
    ['상급부대 임무', !!String(br.mission || '').trim() || t.hq_order.trim().length >= 20], 
    // 적 상황 글: 교관이 직접 (명령서에서 채우지 않음 — 2026-11-19) · 비면 미입력 → 문제지 「적 상황 · 정보」 탭 (tab 2)
    ['적 상황', !!t.enemy_info.trim(), null, 1, 2],
    // with an imported order the student's unit must be picked from its 예하부대 과업
    //   (이름이 「우리 부대 (예하부대 과업)」 이라 명령서에서 과업이 빠진 것처럼 읽혔다 — 사용자 2026-11-12) → 「우리 부대 선택」 · 고르지 않음 / 고른 부대
    ...(br.units?.length ? [['우리 부대 선택', br.units.some((u) => u.unit && u.unit === br.oursUnit), br.oursUnit || '고르지 않음 · 문제지 › 작전지역 지도']] : []),
    ['제한시간', t.minutes >= 30, null, 0],
    ...docChecks(t)
  ].map(([name, ok, note, step = 1, tab]) => ({ name, ok, step, ...(note ? { note } : {}), ...(tab != null ? { tab } : {}) }));
}
// 명령서를 가져온 과제: 문제지에 있어야 하는 것 (명령서에서 못 읽었으면 교관이 넣는다) 도 필수 — 출제 점검은 입력 / 미입력 둘만
//   (사용자 2026-11-13 「입력 / 미입력만 보이면 되지, 확인 필요는 뭐지? 필수는 다 필수 아니야?」). 작전지역 근사 (warn) 는 입력된 것으로 본다.
//   표제 · 임무 · 적군 · 우리 부대는 위 줄과 같은 것이라 뺀다. 별지 그림 지도 맞춤 · 명령서 변경 같은 알림은 점검이 아니다
const DOC_CHECK = { '본문 1~5항': '본문 1~5항', '지휘관 의도': '지휘관 의도', '예하부대 과업': '예하부대 과업', '적 부대 배치': '적 부대 배치', 작전지역: '작전지역 경계', 관심지역: '관심지역 경계' };
function docChecks(t) {
  if (!t.hq_bundle) return [];
  return importReport(t.id).filter((r) => DOC_CHECK[r.label]).map((r) => [DOC_CHECK[r.label], r.ok !== 'no', r.ok === 'no' ? r.value : null, 1, r.tab ?? 1]);
}
// 모범답안 (is_key 답안) 이 다 써졌는가: 출제 화면 머리줄 「모범답안 작성 n/m」 과 같은 셈 (subRow.progress)
export function keyComplete(t) {
  const s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  return !!s && subRow(s, { blind: true }).progress.every((p) => p.have >= p.req);
}
// 배포를 막는 것 모두 (과제 현황 출제 중 카드 · 출제 화면 배포 단계 · 배포 요청이 같은 기준): 서버 필수 항목 + 루브릭 (가중치 합계 100% · 치명적 오류 하나 이상)
//   + 모범답안 다 쓰기 (사용자 2026-11-13 「아직 작성 안 된 상태에서 배포가 되네???」 — 모범답안이 비어 AI 비교 · 채점 기준이 없는 과제가 나갔다)
export function publishMissing(t) {
  const rub = P(t.rubric, defaultRubric(t.type));
  return [...authorChecks(t).filter((k) => !k.ok).map((k) => k.name),
    ...((rub.areas || []).reduce((n, x) => n + (Number(x.w) || 0), 0) === 100 ? [] : ['루브릭 가중치']), ...((rub.fatal || []).length ? [] : ['치명적 오류 기준']),
    ...(keyComplete(t) ? [] : ['모범답안'])];
}
author.get('/tasks/:id/checks', need('instructor'), (req, res) => res.json(authorChecks(taskOf(req.params.id))));
author.post('/tasks/:id/publish', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (!isBeforeOpen(t)) throw new HttpError(409, '이미 공개된 과제입니다');
  const miss = publishMissing(t);
  if (miss.length) throw new HttpError(400, '배포할 수 없습니다. 채우지 않은 항목: ' + miss.join(', '));
  const b = req.body || {};
  const iso = (v) => { const ms = Date.parse(v); if (Number.isNaN(ms)) throw new HttpError(400, '공개 · 마감 시각을 확인하세요 (마감은 공개 뒤)'); return new Date(ms).toISOString(); };
  const openAt = b.openAt ? iso(b.openAt) : now();
  // 마감 = 공개 + 제한시간 (배포 화면이 보여 주는 「배포 후 n시간」 그대로) — 전에는 마감 시각을 비워 두어 교관이 「지금 마감」을 누를
  //   때까지 학생이 계속 쓰고 낼 수 있었다 (코드 점검 2026-11-13). 따로 준 마감이 있으면 그것
  const closeAt = b.closeAt ? iso(b.closeAt) : new Date(Date.parse(openAt) + Math.max(30, Number(t.minutes) || 0) * 60000).toISOString();
  if (closeAt <= openAt) throw new HttpError(400, '공개 · 마감 시각을 확인하세요 (마감은 공개 뒤)');
  run('UPDATE tasks SET status = ?, open_at = ?, close_at = ? WHERE id = ?', openAt <= now() ? 'open' : 'scheduled', openAt, closeAt, t.id);
  changed(t.id, undefined, true);
  res.json(taskRow(taskOf(t.id), true));
});
author.post('/tasks/:id/unpublish', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'scheduled') throw new HttpError(409, '공개 예정인 과제만 되돌릴 수 있습니다');
  run("UPDATE tasks SET status = 'draft' WHERE id = ?", t.id);
  changed(t.id, 'all'); // 출제 중으로 돌아감 — 학생 목록에서 빠지게
  res.json(taskRow(taskOf(t.id), true));
});
author.post('/tasks/:id/close', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  if (t.status !== 'open') throw new HttpError(409, '진행 중인 과제만 마감합니다');
  run("UPDATE tasks SET status = 'closed', close_at = ? WHERE id = ?", now(), t.id);
  onClosed({ ...t, status: 'closed' });
  changed(t.id, undefined, true);
  res.json(taskRow(taskOf(t.id), true));
});
// 지우기: 결과 공개 전 (출제 중 · 공개 예정 · 진행 중 · 마감)이면 — 학생 답안 · 채점 · 질문 · 교관의 답안지 · 별지 그림도 같이 (화면이
// 몇 건인지 묻고 지운다). 결과가 공개된 과제는 학생 기록이라 지우지 않는다
author.delete('/tasks/:id', need('instructor'), (req, res) => {
  const t = taskOf(req.params.id);
  // 학생에게 열린 과제 (진행 중 · 마감 · 결과 공개) 는 지우지 않는다 — 학생 답안 · 질문 · 채점이 기록으로 남아야 한다 (사용자 2026-11-11 「이미 진행 중인 과제는 삭제 불가능해야지」)
  if (!isBeforeOpen(t)) throw new HttpError(409, '학생에게 열린 과제는 지울 수 없습니다');
  if (one('SELECT 1 x FROM submissions WHERE task_id = ? AND is_key = 0 LIMIT 1', t.id)) throw new HttpError(409, '학생 답안이 있는 과제는 지울 수 없습니다');
  run('DELETE FROM questions WHERE task_id = ?', t.id);
  run('DELETE FROM tasks WHERE id = ?', t.id);
  fs.rmSync(imgDir(t.id), { recursive: true, force: true });
  emit('task', { taskId: t.id, status: 'deleted' }, t.status === 'draft' ? 'instructor' : 'all');
  res.json({ ok: true });
});
