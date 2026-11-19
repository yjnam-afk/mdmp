// 샘플 과제를 지금 기능에 맞춘다 (사용자 2026-11-19 「새로 반영된 것에 맞춰서 샘플데이터도 다 맞춰줘」):
//   적 편제 (brief.enemyOob) = 명령서의 적 + 주력 아래 교리 표준편제 (가져오기와 같은 orderGeo → expandDoctrine · 명령서에서 못 읽으면 문제지 적 상황 글의 적)
//   모범답안 참고 교범 (data/keyai/<과제>.refs.json) = AI 작성과 같은 refBook — 칸마다 그 단계 조항 (항목 제목 옆 「교범 n」 · 단계 「참고 교범 n」)
//   seedDemo 가 과제마다 부른다 · 쓰던 DB: node src/seed/sampleSync.js (샘플 과제만 · 비어 있을 때만 — 교관이 고친 편제 · AI 가 쓴 참고 교범은 그대로, --force 는 다시)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, one, run, J, P } from '../db.js';
import { expandDoctrine } from '../../../shared/orbatDoctrine.js';
import { orderGeo } from '../hq/orderGeo.js';
import { refBook, REF_FIELDS, readRefs, writeRefs } from '../grading/keyFill.js';
import { drawArea } from '../hq/area.js';

// 문제지 적 상황 글 (seed.js TEXT) 과 같은 적 — 명령서 글에 부대 번호가 없을 때
const SAMPLE_OOB = {
  atk: [{ unit: '15기계화보병연대', echelon: '연대', count: 1, note: '상급', depth: 0 },
    { unit: '1대대(-)', echelon: '대대', count: 1, note: '주력 · 목표 1 남단 축차 진지', depth: 1 },
    { unit: '포병대대(122mm)', echelon: '대대', count: 1, note: '목표 1 북쪽 5km · 화력 지원', depth: 1 }],
  def: [{ unit: '기계화보병연대', echelon: '연대', count: 1, note: '상급', depth: 0 },
    { unit: '1기계화보병대대(BMP)', echelon: '대대', count: 1, note: '주력 · 접근로 A', depth: 1 },
    { unit: '2기계화보병대대(BMP)', echelon: '대대', count: 1, note: '조공 · 접근로 B', depth: 1 },
    { unit: '포병 · 다연장', echelon: '대대', count: 1, note: '공격준비사격 30분', depth: 1 }]
};
// 샘플 과제 번호 (seed.js PLAN 1~12 · --many 100~219) — 교관이 만든 과제는 건드리지 않는다
export const isSample = (id) => (id >= 1 && id <= 12) || (id >= 100 && id < 220);

// 실제 명령서 묶음 (투명도까지 있는 것 — D-01) 은 가져오기와 같은 판독 · 글만 있는 예시 명령은 문제지 적 상황 글의 적
function oobOf(t) {
  const b = P(t.hq_bundle, null);
  let o = [];
  try { if (b?.manual_opord?.nodes?.length && b.drawing?.shapes?.length) o = orderGeo(b, b.geoText || []).enemy.oob; } catch { /* 못 읽음 → 예시 */ }
  // 주력 (교리를 펼칠 연대 · 대대) 이 없으면 문제지 글의 적으로
  const ex = expandDoctrine(o);
  return ex.some((u) => u.source === 'doctrine') ? ex : expandDoctrine(SAMPLE_OOB[t.type === 'def' ? 'def' : 'atk']);
}

// 모범답안 AI 작성이 남기는 기록과 같은 모양 — 묶음 질문 셋 (1·2 / 3·4 / 5~7단계) 마다 칸에 그 단계 조항 한두 개
function keyRefs(tid, def) {
  const { R, useRefs, record } = refBook(def);
  for (const steps of [['rcv', 'msn'], ['coa', 'war'], ['dec', 'ord']]) {
    const refs = {};
    for (const st of steps) {
      const ids = R[st].map((r) => r.id);
      if (!ids.length) continue;
      REF_FIELDS[st].filter((f) => !['tRecv', 'tH'].includes(f)).forEach((f, i) => { refs[f] = i % 3 === 2 && ids.length > 1 ? [ids[i % ids.length], ids[(i + 1) % ids.length]] : [ids[i % ids.length]]; });
    }
    useRefs({ refs }, ...steps);
  }
  writeRefs(tid, record());
}

// 과제 하나 — { oob, refs } 바꾼 것
export function syncSample(tid, { force = false } = {}) {
  const t = one('SELECT id, type, status, brief, hq_bundle FROM tasks WHERE id = ?', tid);
  if (!t || t.status === 'draft') return {};
  const out = {};
  const br = P(t.brief, {});
  if (force || !(br.enemyOob || []).length) {
    br.enemyOob = oobOf(t); br.oobDoctrineV2 = true;
    run('UPDATE tasks SET brief = ? WHERE id = ?', J(br), t.id); out.oob = br.enemyOob.length;
  }
  if (one('SELECT id FROM submissions WHERE task_id = ? AND is_key = 1', t.id) && (force || !readRefs(t.id)?.items)) { keyRefs(t.id, t.type === 'def'); out.refs = true; }
  return out;
}

// 작전지역 · 관심지역 · 책임지역 구역 (drawArea — 상급부대 작전지역 참고 층이 읽는 ipb_ao): 투명도가 있는 샘플 명령 (D-01) 인데 아직 없을 때.
//   drawArea 는 공개 전 (작성 중 · 공개 예정) 과제만 그리므로 (공개 후 문제지 고정) 샘플은 잠깐 작성 중으로 두고 그린 뒤 되돌린다
export async function sampleAreas() {
  const n = [];
  for (const t of all('SELECT id, code, status, hq_bundle FROM tasks WHERE hq_bundle IS NOT NULL ORDER BY id')) {
    const d = P(t.hq_bundle, {}).drawing;
    if (!isSample(t.id) || !d?.shapes?.length || d.shapes.some((s) => s.layer === 'ipb_ao')) continue;
    const st = t.status, before = ['draft', 'scheduled'].includes(st);
    if (!before) run("UPDATE tasks SET status = 'draft' WHERE id = ?", t.id); // 공개 예정은 공개 시각이 지났으면 바로 진행 중으로 바뀐다 (syncStatus)
    try { await drawArea(t.id); } finally { if (!before) run('UPDATE tasks SET status = ? WHERE id = ?', st, t.id); }
    if (P(one('SELECT hq_bundle FROM tasks WHERE id = ?', t.id).hq_bundle, {}).drawing?.shapes?.some((s) => s.layer === 'ipb_ao')) n.push(t.code);
  }
  return n;
}

// 서버를 켤 때 한 번 (index.js — 시연 DB 에만 · 표시 파일 sample-sync-1): 다른 PC 의 쓰던 샘플 DB 도 같은 모양으로
export function sampleSyncOnce(dataDir) {
  const mark = path.join(dataDir, 'sample-sync-1');
  if (fs.existsSync(mark) || !one("SELECT 1 x FROM users WHERE id = 101 AND serial = 'inst01' AND name = '홍길동'")) return;
  for (const { id } of all('SELECT id FROM tasks ORDER BY id')) if (isSample(id)) syncSample(id);
  fs.writeFileSync(mark, new Date().toISOString());
  sampleAreas().catch((e) => console.error('sampleAreas', e.message));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const force = process.argv.includes('--force');
  for (const { id, code } of all('SELECT id, code FROM tasks ORDER BY id')) {
    if (!isSample(id)) continue;
    const r = syncSample(id, { force });
    if (r.oob || r.refs) console.log(`${code}: ${[r.oob && `적 편제 ${r.oob}줄`, r.refs && '참고 교범'].filter(Boolean).join(' · ')}`);
  }
  const a = await sampleAreas();
  if (a.length) console.log(`작전지역: ${a.join(', ')}`);
}
