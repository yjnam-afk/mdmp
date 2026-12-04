// 루브릭 관리 (교관 메인 › 설정 › 루브릭): 공격 · 방어 템플릿. 처음엔 기본 루브릭 둘 (RUBRIC_DEFAULT)
import express from 'express';
import { one, all, run, tx, now, J, P } from '../db.js';
import { HttpError } from '../http.js';
import { RUBRIC_DEFAULT, ORDER_RUBRIC_OLD, RUBRIC_LEVELS_OLD, rubricFor, rubricToDefault, cleanRubric, splitRubric56, splitScores56, splitTab56, freezeRubric, VERDICT_SCORE, VERDICT_CORE_CAP } from '../../../shared/mdmp.js';
import { echelonOf } from '../../../shared/echelon.js';
import { gradingStarted } from '../tasks/model.js';
import { need } from '../accounts/session.js';

// 서버를 켤 때 (index.js): 템플릿이 하나도 없으면 기본 둘 · 기본 루브릭의 수준 설명 채우기
export function setupRubricTemplates() {
  if (!one('SELECT id FROM rubric_templates LIMIT 1')) for (const type of ['atk', 'def']) run('INSERT INTO rubric_templates (type, name, rubric, updated_at) VALUES (?, ?, ?, ?)', type, `기본 루브릭 · ${type === 'def' ? '방어' : '공격'}`, J(RUBRIC_DEFAULT[type]), now());
  // 루브릭 기본 수준 설명 (2026-11-11): 이름이 「기본 루브릭」 인 템플릿이 수준 설명을 한 칸도 안 가졌으면 기본값으로 채운다 — 교관이 쓴 템플릿 · 과제 루브릭은 건드리지 않는다
  split56(); // 먼저 7개로 — 영역 6개짜리 옛 템플릿에 7영역 기본값을 같은 번호로 넣으면 「7 명령완성」 이 「6 방책승인」 문장을 받는다 (검토 2026-12-03)
  for (const r of all("SELECT * FROM rubric_templates WHERE name LIKE '기본 루브릭%'")) {
    const rb = P(r.rubric, null); const def = RUBRIC_DEFAULT[r.type];
    if (!rb || !Array.isArray(rb.areas) || !def || rb.areas.length !== def.areas.length || rb.areas.some((x) => x.levels && Object.keys(x.levels).length)) continue;
    rb.areas = rb.areas.map((x, i) => ({ ...x, levels: { ...def.areas[i].levels } }));
    run('UPDATE rubric_templates SET rubric = ?, updated_at = ? WHERE id = ?', J(rb), now(), r.id);
  }
  order7();
  levels16();
  toDefault1203();
  freezePublished();
}
// 배포 시점의 채점 기준 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」): 배포한 과제 (출제 중이 아닌 것) 의 루브릭은 그때 것으로 굳는다.
//   ① 아래 옮기기 셋 (order7 · levels16 · toDefault1203) 은 출제 중 (draft) 과제만 본다 — 전에는 배포했어도 제출 · 채점이 없으면 수준 문장 · 설명 · 가중치를 바꿨다.
//   ② 이 규칙 전에 배포된 과제는 지금 가진 루브릭을 그대로 굳힌다 (한 번 — pub 이 없는 것만 · pub.late = 배포 뒤에 굳힘). 새로 배포하는 과제는 배포할 때 굳는다 (tasks/author.js publish).
//   split56 (영역 6 → 7개) 은 배포한 과제에도 한다 — 화면 · 채점이 영역 7개를 전제로 하는 구조 옮기기이고 총점은 그대로다 (이미 7개면 아무것도 하지 않는다)
export function freezePublished() {
  for (const t of all("SELECT id, type, rubric FROM tasks WHERE status != 'draft' AND rubric IS NOT NULL")) {
    const rb = P(t.rubric, null);
    if (!rb || !Array.isArray(rb.areas)) continue;
    // ③ 굳힌 것에 판정 → 점수 환산 (pub.score) 이 없으면 지금 값으로 한 번 채운다 (2026-12-03 검수에서 환산을 굳히는 값에 넣기 전에 굳은 것 — 다른 값은 건드리지 않는다)
    if (rb.pub) { if (!rb.pub.score) run('UPDATE tasks SET rubric = ? WHERE id = ?', J({ ...rb, pub: { ...rb.pub, score: { v: { ...VERDICT_SCORE }, coreCap: VERDICT_CORE_CAP } } }), t.id); continue; }
    const fz = freezeRubric(rb, t.type, now());
    run('UPDATE tasks SET rubric = ? WHERE id = ?', J({ ...fz, pub: { ...fz.pub, late: true } }), t.id);
  }
}
// 7 명령완성 기본 문장을 공격 · 방어로 나눔 (2026-12-03): 7번째 영역의 설명 · 수준 문장이 옛 기본값과 글자가 같은 것만 새 기본값으로 — 교관이 고친 것은 그대로.
//   (2026-12-03 부터 과제는 출제 중인 것만 — 배포한 과제의 기준은 굳는다 · 위 freezePublished)
//   템플릿은 모두 · 과제는 아직 아무도 제출하지 않았고 채점 · AI 비교도 없는 것만 — 제출한 학생은 새 표제 칸 (구두 명령 변경 · 관련근거) 을 쓸 수 없었고,
//   저장된 AI 판정은 옛 문장으로 낸 것이다 (검토 2026-12-03). 수준 문장만 이미 새 기본값인 것 (위 채우기가 넣은 것) 은 설명도 맞춘다
export function order7() {
  const old = ORDER_RUBRIC_OLD, lv = (a, to) => ['A', 'B', 'C', 'D'].every((k) => String(a.levels?.[k] || '').trim() === to[k]);
  const same = (a, d) => a && String(a.desc || '').trim() === old.desc && (lv(a, old.levels) || lv(a, d.levels));
  const touched = (id) => !!one("SELECT 1 x FROM submissions s WHERE s.task_id = ? AND s.is_key = 0 AND (s.status = 'submitted' OR EXISTS (SELECT 1 FROM grades g WHERE g.submission_id = s.id)) LIMIT 1", id);
  const up = (rb, type) => { const d = RUBRIC_DEFAULT[type]?.areas?.[6]; if (!rb || !Array.isArray(rb.areas) || rb.areas.length !== 7 || !d || !same(rb.areas[6], d)) return null; rb.areas[6] = { ...rb.areas[6], desc: d.desc, levels: { ...d.levels } }; return rb; };
  for (const r of all('SELECT id, type, rubric FROM rubric_templates')) { const rb = up(P(r.rubric, null), r.type); if (rb) run('UPDATE rubric_templates SET rubric = ?, updated_at = ? WHERE id = ?', J(rb), now(), r.id); }
  for (const t of all("SELECT id, type, rubric FROM tasks WHERE rubric IS NOT NULL AND status = 'draft'")) { const rb = up(P(t.rubric, null), t.type); if (rb && !gradingStarted(t.id) && !touched(t.id)) run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rb), t.id); }
}
// 1~6단계 기본 수준 문장 구체화 (사용자 2026-12-03 「루브릭은 왜 아무 얘기 없어」): order7 과 같은 규칙 — 영역 (0~5) 마다 수준 문장 A~D 가 옛 기본값 (shared RUBRIC_LEVELS_OLD) 과
//   글자가 같을 때만 새 기본값으로 · 교관이 고친 영역은 그대로 · 이름 · 가중치 · 설명은 건드리지 않는다. 템플릿은 모두 · 과제는 아무도 제출하지 않았고 채점 · AI 비교도 없는 것만.
//   2 임무분석 A 문장은 「핵심과업」 이던 옛 글 (「주요과업」 으로 옮기기 전) 도 옛 기본값으로 본다 — 따로 있던 낱말 옮기기 (term) 는 이것으로 대신한다.
//   과제는 대대 기본 문장으로 옮긴다 (중대 · 연대 과제의 문장 맞추기는 새 과제 · 유형을 바꿀 때 — 아래 defaultRubric)
export function levels16() {
  const G = ['A', 'B', 'C', 'D'], lv = (a, to) => G.every((k) => String(a?.levels?.[k] || '').trim() === to[k]);
  const touched = (id) => !!one("SELECT 1 x FROM submissions s WHERE s.task_id = ? AND s.is_key = 0 AND (s.status = 'submitted' OR EXISTS (SELECT 1 FROM grades g WHERE g.submission_id = s.id)) LIMIT 1", id);
  const up = (rb, type) => {
    const old = RUBRIC_LEVELS_OLD[type], d = RUBRIC_DEFAULT[type];
    if (!rb || !Array.isArray(rb.areas) || rb.areas.length !== 7 || !old || !d) return null;
    let n = 0;
    old.forEach((o, i) => {
      const a = rb.areas[i];
      if (!a || !(lv(a, o) || (i === 1 && lv(a, { ...o, A: o.A.replace('주요과업', '핵심과업') })))) return;
      rb.areas[i] = { ...a, levels: { ...d.areas[i].levels } }; n += 1;
    });
    return n ? rb : null;
  };
  for (const r of all('SELECT id, type, rubric FROM rubric_templates')) { const rb = up(P(r.rubric, null), r.type); if (rb) run('UPDATE rubric_templates SET rubric = ?, updated_at = ? WHERE id = ?', J(rb), now(), r.id); }
  for (const t of all("SELECT id, type, rubric FROM tasks WHERE rubric IS NOT NULL AND status = 'draft'")) { const rb = up(P(t.rubric, null), t.type); if (rb && !gradingStarted(t.id) && !touched(t.id)) run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rb), t.id); }
}
// 개조식 수준 문장 · 최종보고서 가중치 (사용자 2026-12-03 — 근거 = 최종보고서 p.40–43 평가표 · shared ORDER_EVAL): 위 order7 · levels16 과 같은 규칙.
//   수준 문장 · 7 명령완성 설명 — 앞선 기본값 (shared RUBRIC_OLD_SETS: 11-11 짧은 문장 · 12-03 긴 문단 초안) 과 글자가 같은 영역만 새 기본값으로 (shared rubricToDefault). 켤 때마다 봐도 같다.
//   가중치 — 일곱 가중치가 모두 앞선 기본값 (10 · 30 · 20 · 20 · 5 · 5 · 10) 인 것만 5 · 20 · 40 · 10 · 5 · 5 · 15 로. 한 번만 한다 (app_meta 표시) —
//     옮긴 뒤에 교관이 일부러 옛 가중치로 되돌린 루브릭을 다음에 켤 때 또 바꾸지 않게.
//   템플릿은 모두 · 과제는 아직 아무도 제출하지 않았고 채점 · AI 비교도 없는 것만. 중대 · 연대 과제의 문장 (rubricFor 로 바뀐 글) 은 옮기지 않는다 (가중치만)
export function toDefault1203() {
  run('CREATE TABLE IF NOT EXISTS app_meta (k TEXT PRIMARY KEY, v TEXT)');
  const weights = !one("SELECT 1 x FROM app_meta WHERE k = 'rubric_w_1203'");
  const touched = (id) => !!one("SELECT 1 x FROM submissions s WHERE s.task_id = ? AND s.is_key = 0 AND (s.status = 'submitted' OR EXISTS (SELECT 1 FROM grades g WHERE g.submission_id = s.id)) LIMIT 1", id);
  tx(() => {
    for (const r of all('SELECT id, type, rubric FROM rubric_templates')) { const rb = rubricToDefault(P(r.rubric, null), r.type, { weights }); if (rb) run('UPDATE rubric_templates SET rubric = ?, updated_at = ? WHERE id = ?', J(rb), now(), r.id); }
    for (const t of all("SELECT id, type, rubric FROM tasks WHERE rubric IS NOT NULL AND status = 'draft'")) { const rb = rubricToDefault(P(t.rubric, null), t.type, { weights }); if (rb && !gradingStarted(t.id) && !touched(t.id)) run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rb), t.id); }
    if (weights) run("INSERT OR REPLACE INTO app_meta (k, v) VALUES ('rubric_w_1203', ?)", now());
  });
}
// 평가 영역 6개 → 7개 (2026-11-16 「5 · 6단계 따로」 — shared splitRubric56): 템플릿 · 과제 루브릭, 그리고 그 과제의 채점 (등급 · AI 영역 판정 · AI 항목 탭 · 글 위 주석 탭).
//   가중치는 반씩 · 등급은 두 단계에 같은 값이라 총점은 그대로. 영역이 이미 7개면 건드리지 않는다 (한 번만) · 과제 하나씩 묶어서 (tx)
export function split56() {
  for (const r of all('SELECT id, rubric FROM rubric_templates')) { const rb = splitRubric56(P(r.rubric, null)); if (rb) run('UPDATE rubric_templates SET rubric = ?, updated_at = ? WHERE id = ?', J(rb), now(), r.id); }
  for (const t of all('SELECT id, rubric FROM tasks')) {
    const rb = splitRubric56(P(t.rubric, null));
    if (!rb) continue;
    tx(() => {
      run('UPDATE tasks SET rubric = ? WHERE id = ?', J(rb), t.id);
      for (const g of all('SELECT g.id, g.scores, g.ai, g.annotations FROM grades g JOIN submissions s ON s.id = g.submission_id WHERE s.task_id = ?', t.id)) {
        const ai = P(g.ai, null), ann = P(g.annotations, {});
        if (ai) {
          if (ai.areas) ai.areas = splitScores56(ai.areas);
          if (Array.isArray(ai.items)) ai.items = ai.items.map((x) => ({ ...x, tab: splitTab56(x.tab, x.item) }));
          if (Array.isArray(ai.skipped)) ai.skipped = [...new Set(ai.skipped.flatMap((x) => (x === 4 ? [4, 5] : x === 5 ? [6] : [x])))].sort();
        }
        if (ann.text && typeof ann.text === 'object') {
          const tx2 = {};
          for (const [k, list] of Object.entries(ann.text)) for (const st of list || []) { const nk = splitTab56(Number(k), st.it); (tx2[nk] = tx2[nk] || []).push(st); }
          ann.text = tx2;
        }
        run('UPDATE grades SET scores = ?, ai = ?, annotations = ? WHERE id = ?', J(splitScores56(P(g.scores, {}))), ai ? J(ai) : g.ai, J(ann), g.id);
      }
    });
  }
}
const tplRow = (r) => ({ id: r.id, type: r.type, name: r.name, rubric: P(r.rubric, RUBRIC_DEFAULT[r.type]), updatedAt: r.updated_at });
const tplOf = (id) => { const r = one('SELECT * FROM rubric_templates WHERE id = ?', id); if (!r) throw new HttpError(404, '없는 루브릭입니다'); return r; };
// 새 과제 · 유형을 바꾼 과제가 받는 루브릭 = 그 유형의 첫 템플릿 (없으면 기본)
//   unit (tasks.unit — 작전 부대) 이 중대 · 연대면 템플릿의 영역 가운데 수준 문장 · 설명이 대대 기본값과 글자가 같은 것만 그 제대의 문장 (shared rubricFor) 으로 바꾼다 —
//   교관이 템플릿에서 고친 영역은 그대로. unit 이 없거나 대대면 전과 같다 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 … 그거에 따라 바뀌는 게 있어야」)
export const defaultRubric = (type, unit) => {
  const r = one('SELECT * FROM rubric_templates WHERE type = ? ORDER BY id LIMIT 1', type);
  const rb = r ? { ...P(r.rubric, RUBRIC_DEFAULT[type]), from: { id: r.id, name: r.name } } : RUBRIC_DEFAULT[type];
  const e = echelonOf(unit), d = RUBRIC_DEFAULT[type];
  if (e.key === 'bn' || !d || !rb || !Array.isArray(rb.areas)) return rb;
  const u = rubricFor(type, e), same = (a, b) => ['A', 'B', 'C', 'D'].every((k) => String(a?.[k] || '').trim() === String(b?.[k] || '').trim());
  return { ...rb, areas: rb.areas.map((a, i) => {
    const da = d.areas[i], ua = u.areas[i];
    if (!a || !da || !ua) return a;
    return { ...a, ...(String(a.desc || '').trim() === da.desc ? { desc: ua.desc } : {}), ...(same(a.levels, da.levels) ? { levels: { ...ua.levels } } : {}) };
  }) };
};

export const rubrics = express.Router();
rubrics.get('/rubrics', need('instructor'), (_req, res) => res.json(all('SELECT * FROM rubric_templates ORDER BY type, id').map(tplRow)));
rubrics.post('/rubrics', need('instructor'), (req, res) => {
  const b = req.body || {};
  const type = b.type === 'def' ? 'def' : 'atk';
  const { rubric, error } = cleanRubric(b.rubric || RUBRIC_DEFAULT[type]);
  if (error) throw new HttpError(400, error);
  const name = String(b.name || '').trim().slice(0, 60) || '새 루브릭';
  const r = run('INSERT INTO rubric_templates (type, name, rubric, created_by, updated_at) VALUES (?, ?, ?, ?, ?)', type, name, J({ ...rubric, from: undefined }), req.user.id, now());
  res.json(tplRow(tplOf(r.lastInsertRowid)));
});
rubrics.put('/rubrics/:id', need('instructor'), (req, res) => {
  const r0 = tplOf(req.params.id);
  const b = req.body || {};
  const name = b.name !== undefined ? String(b.name).trim().slice(0, 60) : r0.name;
  if (!name) throw new HttpError(400, '루브릭 이름을 입력하세요');
  let rubric = P(r0.rubric, RUBRIC_DEFAULT[r0.type]);
  if (b.rubric !== undefined) { const c = cleanRubric(b.rubric); if (c.error) throw new HttpError(400, c.error); rubric = { ...c.rubric, from: undefined }; }
  run('UPDATE rubric_templates SET name = ?, rubric = ?, updated_at = ? WHERE id = ?', name, J(rubric), now(), r0.id);
  res.json(tplRow(tplOf(r0.id)));
});
rubrics.delete('/rubrics/:id', need('instructor'), (req, res) => {
  const r0 = tplOf(req.params.id);
  if (one('SELECT COUNT(*) AS n FROM rubric_templates WHERE type = ?', r0.type).n <= 1) throw new HttpError(409, `${r0.type === 'def' ? '방어' : '공격'} 루브릭이 하나뿐이라 지울 수 없습니다`);
  run('DELETE FROM rubric_templates WHERE id = ?', r0.id);
  res.json({ ok: true });
});
