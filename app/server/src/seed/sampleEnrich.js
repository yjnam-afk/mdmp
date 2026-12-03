// 샘플 채점 보강 (사용자 2026-11-20 「샘플데이터 만들어」 — 학습용 검수 「확인하지 못한 것」):
//   시연 데이터 (sampleSync isSample 과제) 의 채점에 비어 있던 것을 채운다 — 교관이 쓴 글은 그대로 (빈 칸 · 시드 문구만)
//   1) 단계별 교관 코멘트 (area_notes) — 영역 등급 · 그 영역 AI 항목 판정에서 (잘된 항목 · 빠진 항목 · 보완 방향)
//   2) 종합 코멘트 — 시드 문구 두 가지뿐이던 것을 답안마다 (총점 · 가장 잘된 영역 · 가장 약한 영역)
//   3) 학습 포인트 (learn_points) — 학습자료 후보 · 일부 답안: 자동 선택 (shared learnPoints) 에서 교관이 고친 것처럼 하나 빼거나 더함
//   4) AI 판정 이견 (item_notes + ai_feedback) — AI 가 매긴 답안의 약 12 %: 항목 하나에 교관이 다른 판정
//   5) 시연용 AI 판정에 도/서식 항목 판정 (draw.*) — 실제 AI 처럼 학생이 그린 도/서식마다 · 없어진 1단계 체크 항목 (rcv.brief …) 은 뺀다
//   6) 자동 표본 2차 — 마감 · 공개된 샘플 과제 일부에 표본 (config.sampled) 을 두고 하나는 2차 미채점 (「표본 2차는 기다리지 않는다」 확인용)
//   AI 영역 등급 (ai.areas) 은 바꾸지 않는다 — 교관 화면의 AI 제안 · 일치 통계가 바뀌지 않게. 시연 데이터는 학습에 쓰지 않는다 (내보내기 synthetic 표시)
//   쓰던 DB: 서버가 켜질 때 한 번 (데이터 폴더의 .sample-enrich-1) · node src/seed/sampleEnrich.js 로 직접
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, one, run, J, P, now } from '../db.js';
import { answerItems, computeGrade, GRADES, learnPoints, learnKind, LEARN_POINTS, verdictNew } from '../../../shared/mdmp.js';
import { drawingItems } from '../grading/drawText.js';
import { overlaysOf, orgsOf } from '../answers/model.js';
import { coasOf } from '../grading/ai.js';
import { isSample } from './sampleSync.js';

const GONE = new Set(['rcv.brief', 'rcv.assess', 'rcv.initial', 'rcv.plan', 'rcv.wnoAct']); // 1단계 주요 활동 체크 (2026-11-20 뺌)
// 영역 이름 → 보완 방향 (교관이 흔히 쓰는 말)
const ADVICE = [
  [/수령/, '가용시간 1/3 – 2/3 배분과 준비명령 하달 시점을 다시 점검할 것'],
  [/임무분석/, '필수과업을 골라 임무진술의 목적(왜)과 연결할 것'],
  [/방책수립/, '방책 간 차별점(주노력 · 기동 형태)을 분명히 할 것'],
  [/방책분석|워게임/, '결정적 사건마다 아군 행동 – 적 대응 – 조치를 기록할 것'],
  [/비교|승인/, '평가요소 가중치와 건의 방책의 근거를 연결할 것'],
  [/명령/, '지휘관 의도 · 작전개념 · 예하부대 과업이 서로 맞는지 확인할 것']
];
const adviceOf = (name) => (ADVICE.find(([re]) => re.test(name)) || [null, '근거를 더 구체적으로 제시할 것'])[1];
const GOOD = ['평가 기준을 빠짐없이 충족.', '상급부대 의도와 연결이 분명함.', '핵심 요소를 빠짐없이 씀.', '용어 · 부호 사용이 정확함.'];
const OPEN = ['', '전반적으로 단계 간 연계가 좋음. ', '제한시간 안에 단계별 산출물을 고르게 작성함. ', '도/서식과 글의 내용이 대체로 맞음. ', '작성 분량은 충분하나 근거 제시가 약함. '];
const DRAW_NOTE = { 'draw.org': '전투편성표에 배속 · 작전통제 구분이 빠짐', 'draw.c2': '통제선(PL) · 협조점 일부 누락', 'draw.maneuver': '주공 축선은 맞으나 예비대 위치가 없음', 'draw.fire': '표적 번호와 화력 협조선이 맞지 않음',
  'draw.intel': 'NAI 위치가 적 예상 접근로와 어긋남', 'draw.protect': '장애물 지대와 방호 대상이 연결되지 않음', 'draw.sustain': '보급로와 정비 지점 표시 누락' };
const q = (s) => `「${s}」`;
const short = (t, n = 70) => { const x = String(t || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
// 항목 이름의 끝 번호 (「… 결과 1」 · 「… (방책 1) #2」) 를 떼어 같은 항목은 한 번만
const base = (label) => String(label).replace(/(\s*(#\d+|\(방책 \d+\)|\d+))+$/, '');
const uniqBy = (xs) => xs.filter((x, i, a) => a.findIndex((y) => base(y.item) === base(x.item)) === i);
const nameOf = (a) => String(a.name || '').replace(/^\d+\s*/, ''); // 「1 계획·명령수령」 → 「계획·명령수령」
const hash = (n) => { let x = Number(n) * 2654435761 % 4294967296; x ^= x >>> 13; return Math.abs(x); };

function areaNote(name, gi, items, h) {
  const good = uniqBy(items.filter((x) => verdictNew(x.verdict) === '충족')).map((x) => base(x.item)), weak = uniqBy(items.filter((x) => verdictNew(x.verdict) !== '충족')).map((x) => ({ ...x, item: base(x.item), note: short(x.note) }));
  const w = weak[0];
  for (let i = good.length - 1; i >= 0; i--) if (weak.some((x) => x.item === good[i])) good.splice(i, 1); // 방책마다 갈린 항목은 보완 쪽에만
  if (gi <= 2) return `${good.length ? good.slice(0, 2).map(q).join(' · ') + ' ' : ''}${GOOD[h % GOOD.length]}${w ? ` 다만 ${q(w.item)} — ${w.note || '표현을 더 구체적으로'}.` : ''}`;
  if (gi <= 4) return `${good.length ? good.slice(0, 1).map(q).join('') + ' 적절함. ' : ''}보완: ${w ? `${q(w.item)} — ${w.note || '근거가 약함'}` : adviceOf(name)}.`;
  return `미흡: ${weak.length ? weak.slice(0, 2).map((x) => `${q(x.item)} ${x.note || x.verdict}`).join(' / ') : '핵심 항목 다수 누락'}. ${adviceOf(name)}.`;
}

export function enrichSample({ force = false } = {}) {
  const out = { notes: 0, comments: 0, points: 0, disagree: 0, drawItems: 0, sampled: 0, secondFix: 0, capped: 0 };
  const subs = all(`SELECT s.*, t.type, t.code AS task_code, t.rubric, t.status AS task_status FROM submissions s JOIN tasks t ON t.id = s.task_id
    WHERE s.is_key = 0 AND s.status = 'submitted' ORDER BY s.id`).filter((s) => isSample(s.task_id));
  const keyOf = new Map();
  // 시드가 만든 종합 코멘트 = 여러 답안에 똑같이 반복된 글 (교관이 쓴 글은 답안마다 다르다)
  const tmpl = new Set(all("SELECT comment FROM grades WHERE kind = 'first' AND COALESCE(comment, '') != '' GROUP BY comment HAVING count(*) >= 10").map((x) => String(x.comment).trim()));
  const keyItems = (tid, def) => {
    if (!keyOf.has(tid)) { const k = one('SELECT steps, id FROM submissions WHERE task_id = ? AND is_key = 1', tid); const st = P(k?.steps, {}); keyOf.set(tid, k ? answerItems(st, coasOf(st, overlaysOf(k.id)), def) : []); }
    return keyOf.get(tid);
  };
  for (const s of subs) {
    const g = one("SELECT * FROM grades WHERE submission_id = ? AND kind = 'first'", s.id);
    if (!g || !g.done) continue;
    const def = s.type === 'def', h = hash(s.id), areas = P(s.rubric, {}).areas || [], scores = P(g.scores, {}), tags = P(g.tags, []);
    let ai = P(g.ai, null);
    const steps = P(s.steps, {});
    // 5) 시연용 AI: 없어진 항목 빼고 도/서식 판정 더하기
    if (ai && ai.model === 'seed') {
      let items = (ai.items || []).filter((x) => !GONE.has(x.key));
      if (!items.some((x) => String(x.key || '').startsWith('draw.'))) {
        for (const d of drawingItems(steps, overlaysOf(s.id), orgsOf(s.id))) {
          const bad = (h + d.key.length) % 5 === 0;
          items.push({ tab: d.tab, key: d.key, item: d.label, verdict: bad ? '부분 충족' : '충족', note: bad ? DRAW_NOTE[d.key] || '도/서식 일부 요소 누락' : '' });
          out.drawItems++;
        }
      }
      if (items.length !== (ai.items || []).length) { ai = { ...ai, items }; run('UPDATE grades SET ai = ? WHERE id = ?', J(ai), g.id); }
    }
    const byTab = (i) => (ai?.items || []).filter((x) => x.tab === i && !GONE.has(x.key)); // 없어진 1단계 체크 항목은 코멘트에 쓰지 않는다
    // 1) 단계별 코멘트
    const notes = P(g.area_notes, {});
    if (force || !Object.keys(notes).length) {
      const n2 = {};
      areas.forEach((a, i) => { const gi = scores[i]; if (Number.isInteger(gi) && GRADES[gi]) n2[i] = areaNote(nameOf(a), gi, byTab(i), h + i); });
      run('UPDATE grades SET area_notes = ? WHERE id = ?', J(n2), g.id); out.notes++;
    }
    // 2) 종합 코멘트
    const r = computeGrade(scores, tags, areas);
    if (force || !String(g.comment || '').trim() || tmpl.has(String(g.comment).trim())) {
      const ranked = areas.map((a, i) => ({ a, i, gi: scores[i] })).filter((x) => Number.isInteger(x.gi)).sort((x, y) => x.gi - y.gi);
      const best = ranked[0], worst = ranked[ranked.length - 1];
      const bw = best && byTab(best.i).find((x) => verdictNew(x.verdict) === '충족'), ww = worst && byTab(worst.i).find((x) => verdictNew(x.verdict) !== '충족');
      const c = `${OPEN[h % OPEN.length]}잘한 점: ${best ? `${nameOf(best.a)}${bw ? ` — ${q(base(bw.item))}` : ''}` : '—'}. 보완할 점: ${worst && worst !== best ? `${nameOf(worst.a)} — ${ww ? `${q(base(ww.item))} ${short(ww.note) || ww.verdict}` : adviceOf(nameOf(worst.a))}` : '근거 제시'}.${r.capped ? ` 치명적 오류(${tags.join(', ')})로 등급 상한 적용.` : ''}`;
      run('UPDATE grades SET comment = ? WHERE id = ?', c, g.id); out.comments++;
    }
    // 3) 학습 포인트 — 후보 · 약 40 %
    if ((force || g.learn_points == null) && (g.candidate || h % 5 < 2)) {
      let lp = learnPoints(s.type, { items: ai?.items, common: P(g.common, {}), tags }, learnKind(r.total, tags) === 'bad');
      const all6 = LEARN_POINTS[def ? 'def' : 'atk'];
      if (h % 3 === 0 && lp.length > 1) lp = lp.slice(0, -1); // 교관이 하나 뺌
      else if (h % 3 === 1) { const add = all6.find((x) => !lp.includes(x)); if (add) lp = [...lp, add]; } // 하나 더함
      run('UPDATE grades SET learn_points = ? WHERE id = ?', J(lp), g.id); out.points++;
    }
    // 4) AI 판정 이견 — AI 가 매긴 답안의 약 12 %
    if (ai?.items?.length && (force || !Object.keys(P(g.item_notes, {})).length) && h % 8 === 0) {
      const weak = ai.items.find((x) => verdictNew(x.verdict) === '부분 충족' || verdictNew(x.verdict) === '누락'), okay = ai.items.find((x) => verdictNew(x.verdict) === '충족' && !String(x.key || '').startsWith('draw.'));
      const pickW = weak && (h % 2 === 0 || !okay);
      const it = pickW ? weak : okay;
      if (it) {
        const v = pickW ? '충족' : '부분 충족', note = pickW ? '표현만 다르고 핵심 요소(시간 · 장소 · 부대)는 갖춤' : '형식은 맞으나 목적(왜)이 빠짐';
        const sItem = answerItems(steps, coasOf(steps, overlaysOf(s.id)), def).find((x) => x.label === it.item), kItem = keyItems(s.task_id, def).find((x) => x.label === it.item);
        const x = { v, note, s: String(sItem?.text || '').slice(0, 1500), k: String(kItem?.text || '').slice(0, 1500) };
        run('UPDATE grades SET item_notes = ? WHERE id = ?', J({ [`${it.tab}|${it.item}`]: x }), g.id);
        run('DELETE FROM ai_feedback WHERE submission_id = ? AND kind = ?', s.id, 'first');
        run(`INSERT INTO ai_feedback (task_id, task_code, task_type, submission_id, sub_code, kind, area, area_name, item, ai_verdict, ai_note, ai_model, verdict, note, student_text, key_text, grader_id, at)
          VALUES (?, ?, ?, ?, ?, 'first', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, s.task_id, s.task_code, s.type, s.id, s.code, it.tab, areas[it.tab]?.name || '', it.item,
          it.verdict, it.note || '', ai.model || '', v, note, x.s, x.k, g.grader_id, g.updated_at || now());
        out.disagree++;
      }
    }
  }
  // 6) 자동 표본 2차 — 마감 · 공개된 샘플 과제 중 표본이 없는 것 일부에 둘 (하나는 2차 미채점)
  const tasks = all("SELECT id, config FROM tasks WHERE status IN ('closed', 'released') ORDER BY id").filter((t) => isSample(t.id));
  // 표본 둔 샘플 과제가 이미 14개 (시드 2 + 보강 12) 면 더 두지 않는다 — 몇 번 돌려도 같게
  const have = tasks.filter((t) => (P(t.config, {}).sampled || []).length).length;
  let n = Math.max(0, have - 2);
  for (const t of tasks) {
    if (n >= 12) break;
    const cfg = P(t.config, {});
    if ((cfg.sampled || []).length || hash(t.id) % 4) continue; // 이미 있음 · 약 1/4 과제만
    // 1차를 마쳤고 교관이 2차를 요청하지 않은 답안 — 하나는 2차가 없는 것 (표본 2차 미채점), 하나는 2차를 마친 것이 있으면 그것 (비교)
    const rows = all("SELECT s.id, (SELECT done FROM grades WHERE submission_id = s.id AND kind = 'second') AS d2 FROM submissions s JOIN grades g ON g.submission_id = s.id AND g.kind = 'first' AND g.done = 1 AND COALESCE(g.second_req, 0) = 0 WHERE s.task_id = ? AND s.is_key = 0 AND s.status = 'submitted' ORDER BY s.code", t.id);
    const none = rows.filter((x) => x.d2 == null), done2 = rows.filter((x) => x.d2);
    if (!none.length || rows.length < 3) continue;
    const pick = [none[hash(t.id) % none.length].id, ...(done2.length ? [done2[0].id] : none.length > 1 ? [none[(hash(t.id) + 1) % none.length].id] : [])].filter((x, i, a) => a.indexOf(x) === i);
    run('UPDATE tasks SET config = ? WHERE id = ?', J({ ...cfg, sampled: pick }), t.id);
    n++;
  }
  out.sampled = n; // 보강이 표본을 둔 과제 수 (이미 있던 것 포함)
  // 6-1) 1차 채점자 = 출제 교관 (재검수 2026-11-20 「1차를 두 교관이 나눠 함 — 서버는 출제 교관만 1차를 받는다」 · 규칙은 사용자 2026-11-19 「출제한 교관만」):
  //   옛 DB 의 1차 채점자를 과제의 출제 교관으로 · 그 1차의 AI 판정 이견 (ai_feedback) 도 같은 교관으로. 2차는 아래 7) 이 1차와 다른 교관으로 맞춘다
  for (const r of all("SELECT g.id, s.task_id, t.created_by AS owner FROM grades g JOIN submissions s ON s.id = g.submission_id JOIN tasks t ON t.id = s.task_id WHERE g.kind = 'first' AND t.created_by IS NOT NULL AND (g.grader_id IS NULL OR g.grader_id != t.created_by)")) {
    if (!isSample(r.task_id)) continue;
    run('UPDATE grades SET grader_id = ? WHERE id = ?', r.owner, r.id); out.firstFix = (out.firstFix || 0) + 1;
  }
  for (const r of all("SELECT f.id, f.task_id, t.created_by AS owner FROM ai_feedback f JOIN tasks t ON t.id = f.task_id WHERE f.kind = 'first' AND t.created_by IS NOT NULL AND f.grader_id != t.created_by")) {
    if (isSample(r.task_id)) run('UPDATE ai_feedback SET grader_id = ? WHERE id = ?', r.owner, r.id);
  }
  // 7) 2차 채점자 = 1차와 다른 교관 (학습용 재검수 2026-11-20 「123건 중 122건이 1차와 같은 교관」 — 시드를 고치기 (11-19) 전에 만든 DB 에 남은 것)
  for (const g2 of all("SELECT g2.id, g2.submission_id AS sid, g2.grader_id, g1.id AS g1id, g1.grader_id AS first FROM grades g2 JOIN grades g1 ON g1.submission_id = g2.submission_id AND g1.kind = 'first' JOIN submissions s ON s.id = g2.submission_id WHERE g2.kind = 'second' AND g2.grader_id = g1.grader_id")) {
    const sub = one('SELECT task_id FROM submissions WHERE id = ?', g2.sid); if (!sub || !isSample(sub.task_id)) continue;
    const other = one("SELECT id FROM users WHERE role = 'instructor' AND active = 1 AND id != ? ORDER BY (id IN (101, 102)) DESC, id LIMIT 1", g2.first)?.id;
    if (!other) continue;
    run('UPDATE grades SET grader_id = ? WHERE id = ?', other, g2.id);
    run('UPDATE grades SET second_to = ? WHERE id = ? AND (second_to IS NULL OR second_to = ?)', other, g2.g1id, g2.first);
    out.secondFix++;
  }
  // 7-1) 교관마다 남은 2차 채점 요청 (사용자 2026-11-20 「왜 샘플 데이터로 안 넣었지」 → 「ㅇㅇ」): 할 일의 「2차 채점 요청」 카드 · 과제 목록 맨 위 줄을 두 교관 모두 볼 수 있게.
  //   남은 요청이 하나도 없는 교관에게만, 상대 교관이 출제한 마감 (결과 공개 전) 샘플 과제 하나에서:
  //   ① 맡은 교관이 빈 2차 요청 (표본 · 2차 교관 지정 기능 전 DB) 이 있으면 그것을 이 교관에게 (출제 교관이 고른 것처럼)
  //   ② 없으면 1차를 마친 답안 2~3개를 「2차 요청 · 이 교관 · 미채점」 으로. 결과를 공개한 과제 · 이미 2차가 있는 답안은 건드리지 않는다
  out.secondPending = 0;
  const insts = all("SELECT id FROM users WHERE role = 'instructor' AND active = 1 AND id IN (SELECT DISTINCT created_by FROM tasks) ORDER BY id").map((x) => x.id);
  for (const me of insts) {
    const has = one(`SELECT 1 x FROM grades g JOIN submissions s ON s.id = g.submission_id JOIN tasks t ON t.id = s.task_id
      WHERE g.kind = 'first' AND g.second_req = 1 AND g.second_to = ? AND t.status IN ('open', 'closed', 'released')
      AND NOT EXISTS (SELECT 1 FROM grades g2 WHERE g2.submission_id = g.submission_id AND g2.kind = 'second' AND g2.done = 1)`, me);
    if (has) continue;
    for (const t of all("SELECT id, config FROM tasks WHERE status = 'closed' AND created_by != ? ORDER BY id", me)) {
      if (!isSample(t.id)) continue;
      const open = all(`SELECT g.id FROM grades g JOIN submissions s ON s.id = g.submission_id WHERE s.task_id = ? AND s.is_key = 0 AND s.status = 'submitted'
        AND g.kind = 'first' AND g.second_req = 1 AND g.second_to IS NULL AND COALESCE(g.grader_id, 0) != ?`, t.id, me);
      if (open.length) { for (const x of open) { run('UPDATE grades SET second_to = ? WHERE id = ?', me, x.id); out.secondPending++; } break; }
      const sampled = new Set(P(t.config, {}).sampled || []);
      const ids = all(`SELECT g.id, g.submission_id AS sid FROM grades g JOIN submissions s ON s.id = g.submission_id
        WHERE s.task_id = ? AND s.is_key = 0 AND s.status = 'submitted' AND g.kind = 'first' AND g.done = 1 AND COALESCE(g.second_req, 0) = 0
        AND NOT EXISTS (SELECT 1 FROM grades g2 WHERE g2.submission_id = g.submission_id AND g2.kind = 'second') ORDER BY s.code`, t.id).filter((x) => !sampled.has(x.sid));
      if (ids.length < 2) continue;
      for (const x of ids.slice(0, 2 + (hash(t.id + me) % 2))) { run('UPDATE grades SET second_req = 1, second_to = ? WHERE id = ?', me, x.id); out.secondPending++; }
      break;
    }
  }
  // 7-2) 2차를 맡겼는데 1차가 안 끝난 시연 답안 (사용자 2026-11-20 「2차 채점 안 보이는데」 — 2차 교관 화면에 「미채점」 으로만 나오고 「2차 필요」 가 0 이었다):
  //   마감 (결과 공개 전) 시연 과제에서 1차를 AI 예상 등급으로 마친다 (출제 교관이 1차를 마친 것처럼). 코멘트 · 학습 포인트는 sampleEnrichOnce 의 둘째 차례가 채운다
  out.firstDone = 0;
  for (const g of all(`SELECT g.id, g.ai, s.task_id FROM grades g JOIN submissions s ON s.id = g.submission_id JOIN tasks t ON t.id = s.task_id
    WHERE g.kind = 'first' AND COALESCE(g.done, 0) = 0 AND g.second_req = 1 AND g.second_to IS NOT NULL AND t.status = 'closed' AND s.status = 'submitted'`)) {
    if (!isSample(g.task_id)) continue;
    const ai = P(g.ai, null), sc = {};
    (ai?.areas ? Object.entries(ai.areas) : []).forEach(([i, a]) => { if (Number.isInteger(a?.gradeIndex) && a.gradeIndex >= 0) sc[i] = a.gradeIndex; });
    if (!Object.keys(sc).length) continue; // AI 예상도 없으면 그대로 (지어낸 점수를 넣지 않는다)
    run('UPDATE grades SET scores = ?, done = 1, updated_at = ? WHERE id = ?', J(sc), now(), g.id);
    out.firstDone++;
  }
  // 8) 치명적 오류 상한 확인용 (재검수 「상한이 걸린 경우가 한 건도 없음」): 점수는 높은데 (B+ 이상) 치명적 오류를 짚은 답안 몇 건 — 등급은 B- 로 묶인다
  // 이미 상한이 걸린 답안 (치명적 오류 + 점수 B+ 이상) 이 있으면 두 번 넣지 않는다
  const cappedNow = subs.some((s) => { const g = one("SELECT scores, tags FROM grades WHERE submission_id = ? AND kind = 'first' AND done = 1", s.id); return !!g && P(g.tags, []).length > 0 && computeGrade(P(g.scores, {}), P(g.tags, []), P(s.rubric, {}).areas || []).capped; });
  if (!cappedNow) {
    let c = 0;
    for (const s of subs) {
      if (c >= 8 || hash(s.id) % 7) continue;
      const g = one("SELECT * FROM grades WHERE submission_id = ? AND kind = 'first' AND done = 1", s.id); if (!g || P(g.tags, []).length) continue;
      const rb = P(s.rubric, {}), r0 = computeGrade(P(g.scores, {}), [], rb.areas || []);
      if (!r0.done || r0.total < 86 || !(rb.fatal || []).length) continue;
      const tag = rb.fatal[hash(s.id) % rb.fatal.length];
      run('UPDATE grades SET tags = ?, comment = ? WHERE id = ?', J([tag]), `${String(g.comment || '').trim()} 치명적 오류(${tag})로 등급 상한 적용.`.trim(), g.id);
      c++;
    }
    out.capped = c;
  }
  return out;
}

// 서버가 켜질 때 한 번 (시연 데이터에만)
export function sampleEnrichOnce(dataDir) {
  const mark = path.join(dataDir, '.sample-enrich-5'); // 5: 2차를 맡긴 답안의 1차 마침 · 4: 교관마다 남은 2차 요청 · 3: 1차 = 출제 교관 · 2: 2차 채점자 바로잡기 · 상한 확인 답안 (재검수 2026-11-20) — 1 을 거친 DB 도 다시 (앞 단계는 빈 칸만 채워 두 번 돌아도 같다)
  if (fs.existsSync(mark)) return;
  // 시연 DB 만 (sampleSync 와 같은 판별 — 시드 교관 홍길동 inst01) · 실제 운용 DB 는 건드리지 않는다
  if (!one("SELECT 1 x FROM users WHERE id = 101 AND serial = 'inst01' AND name = '홍길동'")) return;
  // 두 번: 둘째 차례가 첫째 차례에서 1차를 마친 답안 (7-2) 의 코멘트 · 학습 포인트를 채운다 (앞 단계는 빈 칸만 채워 두 번 돌아도 같다)
  try { const r = enrichSample(); const r2 = enrichSample(); console.log('샘플 채점 보강', JSON.stringify(r), '· 둘째', JSON.stringify(r2)); } catch (e) { console.error('샘플 채점 보강 실패', e.message); return; }
  fs.writeFileSync(mark, now());
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) console.log(enrichSample({ force: process.argv.includes('--force') }));
