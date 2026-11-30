// 「AI로 빈 칸 채우기」: 문서에 있는 값만 복사하며 AI 서버를 호출하지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { one, run, now, J, P, DATA_DIR } from '../db.js';
import { HttpError } from '../http.js';
import { taskOf } from '../tasks/model.js';
import { fillDocumentFields } from './documentFill.js';
import { keyTouched } from '../answers/model.js';
import { refsFor, refsText } from './doctrine.js';

export const keyFillJobs = new Map();
// 답안지 칸 키 → 화면 이름 (참고 교범 「쓴 칸」)
const FIELD_NAME = { guide: '지휘관 최초 계획지침', wnoMission: '준비명령', wnoOrder: '준비명령', tRecv: '시간사용계획', tH: '시간사용계획',
  specified: '명시과업', implied: '추정과업', essential: '필수과업', must: '준수사항', mustNot: '금지사항', facts: '사실 및 가정', problem: '문제규정',
  who: '임무', when: '임무', where: '임무', what: '임무', why: '임무', intent: '지휘관 의도', guide2: '수정된 계획지침', ccir: 'CCIR · EEFI',
  cp: '상대적 전투력 비교', fw: '작전의 틀', cells: '작전의 틀', concept: '작전개념', rows: '워게임 기록', revised: '보완된 방책', sync: '통합전투력운용도표', sust: '통합지속지원도표',
  pros: '방책 장단점', crit: '평가요소 비교', recommend: '건의', decision: '지휘관 결심', adjust: '조정 · 보완 사항', ord: '작전명령',
  'ord.sitEnemy': '1. 상황 (적군)', 'ord.sitOwn': '1. 상황 (아군)', 'ord.sitAttach': '배속 및 파견', 'ord.mission': '2. 임무', 'ord.intent': '지휘관 의도', 'ord.keytasks': '핵심과업',
  'ord.endstate': '최종상태', 'ord.concept': '작전개념', 'ord.subTasks': '예하부대 과업', 'ord.coord': '협조지시', 'ord.sustain': '4. 지속지원', 'ord.c2': '5. 지휘 및 통신' };
const snapFile = (id) => path.join(DATA_DIR, 'keyai', `${Number(id)}.json`);
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const readSnap = (id) => { try { return JSON.parse(fs.readFileSync(snapFile(id), 'utf8')); } catch { return null; } };
const writeSnap = (id, s) => { fs.mkdirSync(path.dirname(snapFile(id)), { recursive: true }); fs.writeFileSync(snapFile(id), JSON.stringify(s)); };
// 참고 교범 (grading/doctrine.js — 사용자 2026-11-19 「aetem에서 사용하는 교리들」): 마지막 AI 채우기가 단계마다 참고한 조항 { at, steps: { rcv: [{ b, p, ko, why }] … } }
const refsFile = (id) => path.join(DATA_DIR, 'keyai', `${Number(id)}.refs.json`);
// 옛 기록의 시간사용계획 근거는 걸러 낸다 (2026-11-20 — 시간 칸에는 교범을 달지 않는다)
const NO_REF = '시간사용계획';
export const readRefs = (id) => { let r; try { r = JSON.parse(fs.readFileSync(refsFile(id), 'utf8')); } catch { return null; }
  if (r?.items?.rcv) delete r.items.rcv[NO_REF];
  for (const L of Object.values(r?.steps || {})) for (const x of Array.isArray(L) ? L : []) if (Array.isArray(x.used)) x.used = x.used.filter((n) => n !== NO_REF);
  return r; };
export const writeRefs = (id, r) => { fs.mkdirSync(path.dirname(refsFile(id)), { recursive: true }); fs.writeFileSync(refsFile(id), JSON.stringify(r)); };
// 과제를 새로 만들 때 (샘플 다시 넣기 — 같은 번호의 옛 과제) 남은 AI 기록 (지문 · 참고 교범) 지우기
export const dropKeyAi = (id) => { for (const f of [snapFile(id), refsFile(id)]) fs.rmSync(f, { force: true }); };

// 참고 교범 묶음: 단계마다 조항 3개 (refsFor) · 번호 (R1 …) 를 붙여 질문 끝에 (withRefs) · AI 가 칸마다 돌려준 근거 번호 (refs) 를 단계 · 칸으로 (useRefs)
//   → record() = 화면 「참고 교범」 이 읽는 기록 { at, steps: 단계 → 조항 (used = 쓴 칸), items: 단계 → 칸 이름 → 조항 키, dict: 조항 키 → 내용 }
//   (사용자 2026-11-19 「각각 항목에 참고한 교범」 · 「항목별 혹은 단계별 참고 교범을 분리」). 1단계 칸이 2단계에서 찾은 조항을 근거로 썼으면 1단계에 둔다
export const REF_FIELDS = { rcv: ['guide', 'wnoMission', 'wnoOrder', 'tRecv', 'tH'], msn: ['specified', 'implied', 'essential', 'must', 'mustNot', 'facts', 'problem', 'who', 'when', 'where', 'what', 'why', 'intent', 'guide2', 'ccir'],
  coa: ['cp', 'fw', 'cells', 'concept'], war: ['rows', 'revised', 'sync', 'sust'], dec: ['pros', 'crit', 'recommend', 'decision', 'adjust'],
  ord: Object.keys(FIELD_NAME).filter((k) => k.startsWith('ord.')) };
const stepOfField = (key) => (/^ord(\.|$)/.test(key) ? 'ord' : Object.keys(REF_FIELDS).find((k) => k !== 'ord' && REF_FIELDS[k].includes(key.split('.')[0])) || null);
export function refBook(def) {
  const R = Object.fromEntries(['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].map((k) => [k, refsFor(k, def, 3)]));
  let rn = 0; const byId = new Map();
  for (const k of Object.keys(R)) for (const r of R[k]) { r.id = `R${++rn}`; r.used = []; byId.set(r.id, { r, step: k }); }
  const keyOf = (r) => `${r.b} ${r.p}`.trim();
  const items = {}, dict = {};
  for (const k of Object.keys(R)) for (const r of R[k]) dict[keyOf(r)] = { b: r.b, p: r.p, ko: r.ko, why: r.why };
  const withRefs = (p, ...keys) => {
    const list = keys.flatMap((k) => R[k]);
    if (!list.length) return p;
    return `${p}\n\n${refsText(list)}`.replace(/^- \[(.+?)\]/gm, (m, x) => { const r = list.find((y) => `${y.b} ${y.p}` === x); return r ? `- ${r.id} [${x}]` : m; })
      + '\n근거: 출력 JSON 에 "refs" 를 더한다 — {"칸 키":["R1"]} (그 칸을 쓸 때 참고한 조항 번호만 · 참고하지 않은 칸은 쓰지 않는다).';
  };
  const useRefs = (j, ...steps) => { const ok = new Set(steps.flatMap((k) => R[k].map((r) => r.id))); for (const [key, ids] of Object.entries(j?.refs && typeof j.refs === 'object' ? j.refs : {})) {
    // 시간사용계획 (tRecv · tH) 은 명령서의 시각을 옮겨 쓰는 칸 — 교범 근거를 달지 않는다 (사용자 2026-11-20 「최초 시간사용계획에 교범 계속 붙일겨?」)
    const k0 = String(key).trim(), name = FIELD_NAME[k0] || FIELD_NAME[k0.split('.')[0]], st = stepOfField(k0); if (!name || !st || k0 === 'tRecv' || k0 === 'tH') continue;
    for (const id of Array.isArray(ids) ? ids : [ids]) { const x = byId.get(String(id).trim().toUpperCase()); if (!x || !ok.has(x.r.id)) continue; // 그 질문에 넣은 조항만
      const L = ((items[st] = items[st] || {})[name] = items[st][name] || []);
      if (!L.includes(keyOf(x.r))) L.push(keyOf(x.r));
      // 조항별 보기의 「쓴 칸」 (같은 문단이 두 단계에 걸리면 둘 다)
      for (const { r } of byId.values()) if (r.b === x.r.b && r.p === x.r.p && !r.used.includes(name)) r.used.push(name); } } };
  return { R, withRefs, useRefs, record: () => ({ at: now(), steps: R, items, dict }) };
}
// The compatibility endpoint and button name stay; filling itself is local.
const sourceRevision = (t) => hash(J([t.hq_bundle, t.brief, t.enemy_info]));
export function keyStale(t) {
  const s = readSnap(t.id);
  return !!s && s.rev !== sourceRevision(t);
}

function runFill(taskId) {
  const t = taskOf(taskId);
  if (t.status === 'released') throw new HttpError(409, '결과가 공개된 과제의 답안지는 바꿀 수 없습니다');
  let s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  if (!s) {
    run("INSERT INTO submissions (task_id, student_id, code, started_at, updated_at, is_key) VALUES (?, (SELECT id FROM users WHERE role = 'instructor' ORDER BY id LIMIT 1), '답안지', ?, ?, 1)", t.id, now(), now());
    s = one('SELECT * FROM submissions WHERE task_id = ? AND is_key = 1', t.id);
  }
  const result = fillDocumentFields(P(s.steps, {}), P(t.brief, {}), P(t.hq_bundle, {}), t.enemy_info);
  if (result.filled) {
    run('UPDATE submissions SET steps = ?, updated_at = ? WHERE id = ?', J(result.steps), now(), s.id);
    keyTouched(t.id);
  }
  // Track source changes without deleting previously written values or drawings.
  writeSnap(t.id, { rev: sourceRevision(t), at: now(), mode: 'document', st: {}, ov: [] });
  return { filled: result.filled, mode: 'document' };
}

export function startKeyFill(taskId) {
  const id = taskOf(taskId).id;
  if (keyFillJobs.get(id)?.state === 'running') return keyFillJobs.get(id);
  keyFillJobs.set(id, { state: 'running', at: now(), step: '문서 항목' });
  try {
    const result = runFill(id);
    keyFillJobs.set(id, { state: 'done', at: now(), ...result });
  } catch (e) {
    console.error('keyFill', id, e);
    keyFillJobs.set(id, { state: 'failed', at: now(), error: e.message || '빈 칸을 채우지 못했습니다' });
  }
  return keyFillJobs.get(id);
}
