// ADM-06 데이터 관리 — 무엇을 · 왜 내보내는지 기준을 화면에 그대로 보인다 (사용자 2026-11-11 「기준이 필요한거 아니야?」)
//   채점 학습 데이터 (LEARN_RULES) 와 도식 레이어 (LAYER_RULES) 는 같은 대상: 채점이 확정된 학생 답안 (finalGrade)
import express from 'express';
import { one, all, now, P } from '../db.js';
import { needAdmin } from './guard.js';
import { backupInfo, dayOf } from './backup.js';
import { secondBlocks } from '../grading/model.js';
import { mainCoaOf } from '../../../shared/mdmp.js';

export const adminData = express.Router();
//   채점 학습 데이터 기준 (LEARN_RULES): 제출한 학생 답안 (모범답안 · 미제출 제외) 중 채점이 확정된 것 (교관이 2차를 요청했으면 2차 확정까지 · 표본 2차는 기다리지 않음),
//   최종 등급 = 1차 (학생 결과 · 통계와 같다 — 2026-11-15, 예전에는 2차가 있으면 2차) · 2차 등급은 비교용으로 따로 (second), AI 판정이 있는 답안만 학습 대상, 비교는 AI · 교관 등급이 둘 다 있는 평가 영역만,
//   학생 · 교관 아이디 · 이름은 넣지 않는다 (답안 번호만)
export const LEARN_RULES = [
  '제출한 학생 답안만 포함합니다. 모범답안과 미제출 답안은 제외합니다.',
  '채점이 확정된 답안만 포함합니다. 교관이 2차 채점을 요청한 답안은 2차 채점까지 확정되어야 합니다. 자동 표본의 2차 채점은 기다리지 않습니다.',
  '최종 등급은 1차 채점 등급입니다. 학생 결과와 같습니다. 2차 채점 등급은 비교용으로 따로 기록합니다.',
  'AI 판정이 있는 답안만 학습 대상입니다. 교관만 채점한 답안은 건수에만 포함합니다.',
  '평가 영역별로 AI 등급과 교관 등급이 모두 있는 경우만 비교하며, 두 등급이 같으면 일치로 봅니다.',
  '학생과 교관의 아이디, 성명은 포함하지 않습니다. 과제 번호와 답안 번호만 기록합니다.'
];
const GRADE_N = ['A+', 'A', 'B+', 'B', 'B-', 'C', 'D', 'F'];
// 내보내기 조건 (사용자 2026-11-11 「필터 없이 그냥 쭈욱?」): 유형 · 결과 공개된 과제만 · AI · 교관 일치 여부 · 채점일 기간 · 과제 선택
//   표의 건수와 내보내는 파일이 같은 조건 — 파일에 조건 (filter) 을 같이 적는다
const learnFilter = (q = {}) => ({
  op: ['atk', 'def'].includes(q.op) ? q.op : '', released: q.released === '1' ? '1' : '', agree: ['diff', 'same'].includes(q.agree) ? q.agree : '',
  from: /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : '', to: /^\d{4}-\d{2}-\d{2}$/.test(q.to || '') ? q.to : '',
  tasks: String(q.tasks || '').split(',').map((x) => x.trim()).filter(Boolean)
});
const localDay = (iso) => dayOf(new Date(iso));
// 제출한 학생 답안 (모범답안 제외) — 최신 과제 먼저 (시작일 — id 순은 옛 과제를 나중에 넣으면 위로 왔다)
const submittedAnswers = () => all(`SELECT s.id, s.code, s.steps, s.task_id, t.code AS task_code, t.title, t.type, t.status AS task_status, t.rubric, t.config
    FROM submissions s JOIN tasks t ON t.id = s.task_id WHERE s.is_key = 0 AND s.status = 'submitted' ORDER BY t.open_at DESC, t.id DESC, s.code`);
// 답안별 1차 · 2차 채점
const gradeMaps = () => [new Map(all("SELECT * FROM grades WHERE kind = 'first'").map((g) => [g.submission_id, g])), new Map(all("SELECT * FROM grades WHERE kind = 'second'").map((g) => [g.submission_id, g]))];
// 확정된 채점: 1차 완료 (교관이 2차를 요청했으면 2차도 완료 — 표본 2차는 기다리지 않는다) — 최종 = 1차 (grading/model.js 규칙). 확정 전이면 null
const isSample = (s) => (P(s.config, {}).sampled || []).includes(s.id);
const finalGrade = (a, b, sample = false) => (!a || !a.done || secondBlocks(a, b, sample) ? null : a);
// 2차 채점 등급 (마쳤을 때만) — 비교용
const secondGrades = (b, areas) => (b && b.done ? areas.map((ar, i) => { const v = P(b.scores, {})[i]; return { area: ar.name, grade: Number.isInteger(v) ? GRADE_N[v] : null }; }) : null);
function learnSet(F = learnFilter()) {
  const subs = submittedAnswers();
  const [g1, g2] = gradeMaps();
  const tasks = new Map(), rows = [];
  for (const s of subs) {
    if ((F.op && s.type !== F.op) || (F.released && s.task_status !== 'released')) continue;
    const T = tasks.get(s.task_id) || { task: s.task_code, title: s.title, op: s.type, status: s.task_status, submitted: 0, final: 0, withAi: 0, compared: 0, agree: 0 };
    tasks.set(s.task_id, T); T.submitted++;
    const a = g1.get(s.id), fin = finalGrade(a, g2.get(s.id), isSample(s));
    if (!fin) continue; // 확정 전
    const day = localDay(fin.updated_at);
    if ((F.from && day < F.from) || (F.to && day > F.to)) continue; // 채점일 기간 밖
    T.final++;
    const ai = P(a.ai, null);
    if (!ai || !ai.areas) continue; // AI 판정 없음 — 세기만
    const scores = P(fin.scores, {}), areas = P(s.rubric, {}).areas || [];
    // 교관 단계 코멘트 · AI 항목 판정 이견 (2026-11-19 — 이견은 학생에게 보이지 않는 데이터 수집용)
    const areaNotes = P(fin.area_notes, {}), itemNotes = P(fin.item_notes, {});
    const out = areas.map((ar, i) => {
      const ag = ai.areas?.[i], inst = scores[i];
      const aiIdx = ag && Number.isInteger(ag.gradeIndex) && ag.gradeIndex >= 0 ? ag.gradeIndex : null;
      const instIdx = Number.isInteger(inst) ? inst : null;
      const both = aiIdx !== null && instIdx !== null;
      return { area: i, name: ar.name, weight: ar.w, comment: areaNotes[i] || null, ai: aiIdx === null ? null : GRADE_N[aiIdx], aiReason: ag?.reason ?? null, instructor: instIdx === null ? null : GRADE_N[instIdx], compared: both, agree: both ? aiIdx === instIdx : null };
    });
    const cmp = out.filter((x) => x.compared), diff = cmp.some((x) => !x.agree);
    if ((F.agree === 'diff' && !diff) || (F.agree === 'same' && (!cmp.length || diff))) continue; // 일치 조건
    T.withAi++; T.compared += cmp.length; T.agree += cmp.filter((x) => x.agree).length;
    if (F.tasks.length && !F.tasks.includes(s.task_code)) continue; // 내보낼 과제만 (표의 건수는 그대로)
    rows.push({ task: s.task_code, op: s.type, answer: s.code, finalBy: '1차', second: secondGrades(g2.get(s.id), areas), aiModel: ai.model || null, aiAt: ai.at || null,
      areas: out, aiItems: (ai.items || []).map((it) => { const x = itemNotes[`${it.tab}|${it.item}`]; return { tab: it.tab, item: it.item, verdict: it.verdict, note: it.note, ...(x ? { instructor: { verdict: x.v || null, note: x.note || null } } : {}) }; }), fatalByAi: ai.fatal || null, gradedAt: fin.updated_at });
  }
  return { tasks: [...tasks.values()], rows };
}
adminData.get('/data', needAdmin(), (req, res) => {
  const { tasks } = learnSet(learnFilter(req.query));
  res.json({ rules: LEARN_RULES, tasks, answers: one("SELECT COUNT(*) n FROM submissions WHERE is_key = 0 AND status = 'submitted'").n, feedback: one('SELECT COUNT(*) n FROM ai_feedback').n, backup: backupInfo() });
});
// AI 판정 이견 누적 (ai_feedback — 답안 평가에서 교관이 AI 항목 판정에 동의하지 않은 것 · 사용자 2026-11-19 「어드민에서도 누적으로 쌓여야」):
//   과제 · 답안이 지워져도 남는다. 필터 없이 전부 (쌓인 순). 교관은 번호만 (성명 없음)
adminData.get('/data/ai-feedback', needAdmin(), (req, res) => {
  const rows = all('SELECT * FROM ai_feedback ORDER BY at, id').map((r) => ({ task: r.task_code, op: r.task_type, answer: r.sub_code, kind: r.kind === 'second' ? '2차' : '1차',
    area: r.area, areaName: r.area_name, item: r.item, ai: { verdict: r.ai_verdict || null, note: r.ai_note || null, model: r.ai_model || null },
    instructor: { verdict: r.verdict || null, note: r.note || null, grader: r.grader_id }, studentText: r.student_text || null, keyText: r.key_text || null, at: r.at }));
  res.json({ schema: 'mdmp-ai-feedback/1', exportedAt: now(), note: '교관이 AI 항목 판정에 이견을 낸 기록 (학생 비공개 · 데이터 수집용)', count: rows.length, rows });
});
adminData.get('/data/learn', needAdmin(), (req, res) => {
  const F = learnFilter(req.query), { rows } = learnSet(F);
  res.json({ schema: 'mdmp-grading-feedback/server-2', exportedAt: now(), rules: LEARN_RULES, filter: F, grades: GRADE_N, count: rows.length, rows });
});


// 도식 레이어 내보내기 (사용자 2026-11-11 「도식은 어떻게 해결할래」) — 기준 (LAYER_RULES) 을 화면에 그대로:
//   대상 = 채점이 확정된 학생 답안 (학습 데이터와 같은 기준) · 범위 = 승인 방책의 도/서식 + 공통 레이어, 레이어마다 마지막 버전 ·
//   형식 = GeoJSON (저장된 도형이 이미 경위도 [lng, lat] — 변환 손실 없음) · 묶음 = 답안 하나에 레이어 · 교관 확정 등급 · AI 등급 ·
//   개인정보 = 답안 번호만. PNG 그림은 지도 배경이 있어야 해 이번에는 없음
export const LAYER_RULES = [
  '채점이 확정된 학생 답안만 포함합니다. 기준은 채점 학습 데이터와 같습니다.',
  '답안별로 승인 방책의 도/서식과 공통 레이어(정보, 지휘통제)를 포함하며, 레이어는 마지막 저장본을 사용합니다.',
  '좌표는 경위도(WGS84) GeoJSON 형식이며, 저장된 도형을 변환 없이 그대로 내보냅니다.',
  '답안별로 레이어, 교관 확정 등급, AI 등급을 함께 기록합니다.',
  '학생과 교관의 아이디, 성명은 포함하지 않습니다. 과제 번호와 답안 번호만 기록합니다.',
  'PNG 이미지는 지도 배경이 필요하여 포함하지 않습니다.'
];
const LAYER_NAMES = { friendly: '기동 (방책도)', intel: '정보', fire: '화력', obstacle: '방호', sustain: '지속지원', c2: '지휘통제', enemy: '적 방책' };
const toRad = (d) => (d * Math.PI) / 180;
const meters = ([a, b], [c, d]) => { const R = 6371000, x = toRad(c - a) * Math.cos(toRad((b + d) / 2)), y = toRad(d - b); return Math.round(Math.sqrt(x * x + y * y) * R); };
// 편집기 도형 → GeoJSON Feature (선 · 화살표 = LineString · 다각형 = Polygon · 원 = Point + 반지름 · 그 밖 (부호 · 글자 · 표적) = Point, 점이 여럿이면 LineString)
function feature(sh) {
  const pts = (Array.isArray(sh.points) ? sh.points : []).filter((p) => Array.isArray(p) && p.length >= 2);
  if (!pts.length) return null;
  let geometry;
  if (sh.type === 'polygon' && pts.length >= 3) geometry = { type: 'Polygon', coordinates: [[...pts, pts[0]]] };
  else if (sh.type === 'circle') geometry = { type: 'Point', coordinates: pts[0] };
  else if (pts.length >= 2 && sh.type !== 'label') geometry = { type: 'LineString', coordinates: pts };
  else geometry = { type: 'Point', coordinates: pts[0] };
  return { type: 'Feature', geometry, properties: { id: sh.id, shape: sh.type, label: sh.label?.text || null, preset: sh.preset_id || null, sidc: sh.sidc || null, ...(sh.type === 'circle' && pts[1] ? { radius_m: meters(pts[0], pts[1]) } : {}), style: sh.style || null } };
}
function layerSet(F = learnFilter()) {
  const subs = submittedAnswers();
  const [g1, g2] = gradeMaps();
  const tasks = new Map(), rows = [];
  for (const s of subs) {
    if ((F.op && s.type !== F.op) || (F.released && s.task_status !== 'released')) continue;
    const T = tasks.get(s.task_id) || { task: s.task_code, title: s.title, op: s.type, status: s.task_status, submitted: 0, final: 0, drawn: 0, features: 0 };
    tasks.set(s.task_id, T); T.submitted++;
    const a = g1.get(s.id), fin = finalGrade(a, g2.get(s.id), isSample(s));
    if (!fin) continue; // 확정 전
    const day = localDay(fin.updated_at); // 학습 데이터와 같은 날짜 기준 (서버 시각) — 예전에는 UTC 날짜라 아침 9시 전 채점이 전날로 들어갔다
    if ((F.from && day < F.from) || (F.to && day > F.to)) continue;
    T.final++;
    const steps = P(s.steps, {}), coa = String(mainCoaOf(steps) || '1'); // 결심 글 · 건의까지 보는 같은 규칙 (QA 2026-11-18 — dec.approved 만 보았다)
    // 레이어마다 마지막 버전 (승인 방책 · 공통)
    const last = {};
    for (const o of all("SELECT layer, coa, version, shapes FROM overlays WHERE submission_id = ? AND format = 'geo' AND (coa = ? OR coa = 'common') ORDER BY version", s.id, coa)) last[o.layer] = o;
    const layers = Object.entries(last).map(([k, o]) => ({ layer: k, name: LAYER_NAMES[k] || k, version: o.version, geojson: { type: 'FeatureCollection', features: P(o.shapes, []).map(feature).filter(Boolean) } })).filter((l) => l.geojson.features.length);
    if (!layers.length) continue;
    T.drawn++; T.features += layers.reduce((n, l) => n + l.geojson.features.length, 0);
    if (F.tasks.length && !F.tasks.includes(s.task_code)) continue;
    const areas = P(s.rubric, {}).areas || [], sc = P(fin.scores, {}), ai = P(a.ai, null);
    rows.push({ task: s.task_code, op: s.type, answer: s.code, coa, finalBy: '1차', second: secondGrades(g2.get(s.id), areas),
      grades: areas.map((ar, i) => ({ area: ar.name, instructor: Number.isInteger(sc[i]) ? GRADE_N[sc[i]] : null, ai: ai?.areas?.[i]?.grade ?? null })), layers });
  }
  return { tasks: [...tasks.values()], rows };
}
adminData.get('/data/layers', needAdmin(), (req, res) => { const { tasks } = layerSet(learnFilter(req.query)); res.json({ rules: LAYER_RULES, tasks }); });
adminData.get('/data/layers/export', needAdmin(), (req, res) => {
  const F = learnFilter(req.query), { rows } = layerSet(F);
  res.json({ schema: 'mdmp-layers/geojson-1', exportedAt: now(), rules: LAYER_RULES, filter: F, crs: 'EPSG:4326 (경위도)', count: rows.length, rows });
});
