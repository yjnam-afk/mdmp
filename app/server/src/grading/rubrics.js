// 루브릭 관리 (교관 메인 › 설정 › 루브릭): 공격 · 방어 템플릿. 처음엔 기본 루브릭 둘 (RUBRIC_DEFAULT)
import express from 'express';
import { one, all, run, now, J, P } from '../db.js';
import { HttpError } from '../http.js';
import { RUBRIC_DEFAULT, cleanRubric } from '../../../shared/mdmp.js';
import { need } from '../accounts/session.js';

// 서버를 켤 때 (index.js): 템플릿이 하나도 없으면 기본 둘 · 기본 루브릭의 수준 설명 채우기
export function setupRubricTemplates() {
  if (!one('SELECT id FROM rubric_templates LIMIT 1')) for (const type of ['atk', 'def']) run('INSERT INTO rubric_templates (type, name, rubric, updated_at) VALUES (?, ?, ?, ?)', type, `기본 루브릭 · ${type === 'def' ? '방어' : '공격'}`, J(RUBRIC_DEFAULT[type]), now());
  // 루브릭 기본 수준 설명 (2026-11-11): 이름이 「기본 루브릭」 인 템플릿이 수준 설명을 한 칸도 안 가졌으면 기본값으로 채운다 — 교관이 쓴 템플릿 · 과제 루브릭은 건드리지 않는다
  for (const r of all("SELECT * FROM rubric_templates WHERE name LIKE '기본 루브릭%'")) {
    const rb = P(r.rubric, null); const def = RUBRIC_DEFAULT[r.type];
    if (!rb || !Array.isArray(rb.areas) || !def || rb.areas.some((x) => x.levels && Object.keys(x.levels).length)) continue;
    rb.areas = rb.areas.map((x, i) => ({ ...x, levels: { ...def.areas[i].levels } }));
    run('UPDATE rubric_templates SET rubric = ?, updated_at = ? WHERE id = ?', J(rb), now(), r.id);
  }
}
const tplRow = (r) => ({ id: r.id, type: r.type, name: r.name, rubric: P(r.rubric, RUBRIC_DEFAULT[r.type]), updatedAt: r.updated_at });
const tplOf = (id) => { const r = one('SELECT * FROM rubric_templates WHERE id = ?', id); if (!r) throw new HttpError(404, '없는 루브릭입니다'); return r; };
// 새 과제 · 유형을 바꾼 과제가 받는 루브릭 = 그 유형의 첫 템플릿 (없으면 기본)
export const defaultRubric = (type) => { const r = one('SELECT * FROM rubric_templates WHERE type = ? ORDER BY id LIMIT 1', type); return r ? { ...P(r.rubric, RUBRIC_DEFAULT[type]), from: { id: r.id, name: r.name } } : RUBRIC_DEFAULT[type]; };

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
