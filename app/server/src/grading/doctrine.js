// 참고 교범 찾기 (사용자 2026-11-19 「모범답안 작성할 때, aetem에서 사용하는 교리들 사용하면 안돼?」 → 단계마다 「참고 교범 n」):
//   doctrine/cards.json (scripts/doctrine-import.mjs — aetem 조항 카드: 교범 · 문단 · 한국어 요약) 에서 단계마다 맞는 조항을
//   BM25 (한국어 낱말 + 두 글자 묶음) 로 고른다. 결정론적 — 같은 과제 · 단계면 같은 조항.
//   모범답안 AI 채우기 (keyFill) 가 단계 묶음 질문에 붙이고, 고른 조항을 단계마다 기록한다 (화면 「참고 교범」).
//   미군 교범 (FM · ATP) · 북한군 전술이다 — 한국군 야전교범이 아니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'doctrine', 'cards.json');
let DB = null;
const toks = (s) => {
  const out = [];
  for (const w of String(s || '').toLowerCase().match(/[0-9a-z가-힣]+/g) || []) {
    out.push(w);
    if (/[가-힣]/.test(w) && w.length > 2) for (let i = 0; i + 2 <= w.length; i++) out.push(w.slice(i, i + 2));
  }
  return out;
};
function load() {
  if (DB) return DB;
  let j = { cards: [], books: [] };
  try { j = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* 교범 파일 없음 — 참고 없이 */ }
  const docs = j.cards.map((c) => { const t = toks(c.ko + ' ' + (c.why || '')); const tf = new Map(); for (const x of t) tf.set(x, (tf.get(x) || 0) + 1); return { c, tf, len: t.length }; });
  const df = new Map();
  for (const d of docs) for (const x of d.tf.keys()) df.set(x, (df.get(x) || 0) + 1);
  const avg = docs.reduce((n, d) => n + d.len, 0) / Math.max(1, docs.length);
  DB = { docs, df, avg, N: docs.length, books: j.books || [] };
  return DB;
}
const bm25 = (db, d, q) => {
  let s = 0;
  for (const x of q) {
    const f = d.tf.get(x); if (!f) continue;
    const idf = Math.log(1 + (db.N - db.df.get(x) + 0.5) / (db.df.get(x) + 0.5));
    s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.len / db.avg));
  }
  return s;
};
// 단계마다 찾을 말 · 교범 (계획 수립 = FM 5-0 · ATP 5-0.2-1 · 방책 = FM 3-90 · ATP 3-21.20 · 적 = ATP 2-01.3 · ATP 7-100.2)
const PLAN = ['FM 5-0', 'ATP 5-0.2-1'];
const QUERY = {
  rcv: [[PLAN, '임무 수령 준비명령 최초 계획지침 가용시간 시간 계획 지휘관 최초 평가 참모 판단']],
  msn: [[PLAN, '임무분석 명시과업 추정과업 필수과업 제한사항 준수 금지 사실 가정 문제 지휘관 핵심정보요구 임무 재진술 지휘관 의도'], [['ATP 2-01.3'], '전장정보분석 적 방책 작전환경 지형 기상 위협 평가']],
  coa: [[['FM 5-0'], '방책 수립 상대적 전투력 비교 방책 개발 작전 틀 결정적 작전 형성 작전 지속 작전 주노력 예비대'], [['FM 3-90', 'ATP 3-21.20'], '{TYPE}']],
  war: [[PLAN, '워게임 방책분석 행동 대응 역대응 결정적 사건 동시통합 결정지점 위험 평가'], [['ATP 7-100.2'], '{ENEMY}']],
  dec: [[PLAN, '방책 비교 평가기준 가중치 장점 단점 방책 승인 지휘관 결심 건의']],
  ord: [[PLAN, '작전명령 상황 임무 실시 지휘관 의도 작전개념 예하부대 과업 협조지시 지속지원 지휘 통신'], [['ATP 3-21.20'], '대대 작전명령 예하 중대 과업 협조']],
};
const TYPE = { atk: '공격 돌파 포위 우회 침투 목표 확보 공격 개시선 예비대', def: '방어 지역방어 기동방어 전투진지 주방어지역 경계지역 역습 예비대' };
const ENEMY = { atk: '적 방어 진지 대전차 장애물 역습', def: '적 공격 돌파 제대 포병 준비사격 침투' };
// 한 단계의 참고 조항 (같은 문단은 하나 · 교범마다 n 개까지)
export function refsFor(step, def, n = 4) {
  const db = load();
  if (!db.N || !QUERY[step]) return [];
  const out = [], seenP = new Set();
  const parts = QUERY[step];
  const per = Math.max(1, Math.ceil(n / parts.length));
  for (const [books, q0] of parts) {
    const q = toks(q0.replace('{TYPE}', TYPE[def ? 'def' : 'atk']).replace('{ENEMY}', ENEMY[def ? 'def' : 'atk']));
    const hits = db.docs.filter((d) => books.includes(d.c.b)).map((d) => [bm25(db, d, q), d.c]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
    let k = 0;
    for (const [, c] of hits) {
      const key = c.b + ' ' + c.p;
      if (seenP.has(key)) continue;
      seenP.add(key); out.push({ b: c.b, p: c.p, ko: c.ko, why: c.why || '' });
      if (++k >= per) break;
    }
  }
  return out.slice(0, n);
}
// AI 질문에 붙이는 글 (근거로 삼되 그대로 옮기지 말 것)
export const refsText = (refs) => (refs.length ? '참고 교범 (미군 교범 · 북한군 전술 — 원칙으로만 참고하고 문장을 옮기지 말 것, 문제지 사실이 우선):\n'
  + refs.map((r) => `- [${r.b} ${r.p}] ${r.ko}`).join('\n') : '');
export const doctrineBooks = () => load().books;
