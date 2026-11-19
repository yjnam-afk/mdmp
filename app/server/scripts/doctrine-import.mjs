// 참고 교범 가져오기 (사용자 2026-11-19 「모범답안 작성할 때, aetem에서 사용하는 교리들 사용하면 안돼?」):
//   aetem app/config/doctrine_seed 의 조항 카드 (교범 문단마다 한국어 요약 · 출처) 에서 MDMP 에 쓰는 교범만 골라
//   server/doctrine/cards.json 으로 — 앱은 이 파일만 읽는다 (aetem 서버에 붙지 않음 · 폐쇄망).
//   node scripts/doctrine-import.mjs <aetem>/app/config/doctrine_seed
//   주의: 미군 교범 (FM · ATP) 과 북한군 전술 (ATP 7-100.2) — 한국군 야전교범이 아니다 (화면은 「참고 교범」).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = process.argv[2];
if (!SRC || !fs.existsSync(SRC)) { console.error('aetem doctrine_seed 폴더를 주세요'); process.exit(1); }
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'doctrine', 'cards.json');
// 교범 · 쓰임 (계획 수립 · 참모 업무 · IPB · 전술 · 보병대대 · 북한군)
const BOOKS = [
  ['rules_FM_5-0.codex.json', 'FM 5-0', '작전 계획 수립 (MDMP)'],
  ['rules_ATP_5-0.2-1.codex.json', 'ATP 5-0.2-1', '참모 업무 참고'],
  ['rules_ATP_2-01.3.codex.json', 'ATP 2-01.3', '전장정보분석 (IPB)'],
  ['rules_FM_3-90.v2.json', 'FM 3-90', '전술 (공격 · 방어)'],
  ['rules_ATP_3-21.20.codex.json', 'ATP 3-21.20', '보병대대'],
  ['rules_NK_ATP7-100.2_full.v2.json', 'ATP 7-100.2', '북한군 전술'],
];
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cards = [], seen = new Set();
for (const [file, book, title] of BOOKS) {
  const j = JSON.parse(fs.readFileSync(path.join(SRC, file), 'utf8'));
  const list = Array.isArray(j) ? j : j.rules || Object.values(j).find(Array.isArray) || [];
  let n = 0;
  for (const r of list) {
    const ko = clean(r.output?.description), src = clean(r.source);
    if (!ko || !src) continue;
    const key = src + '|' + ko;
    if (seen.has(key)) continue;
    seen.add(key);
    // 출처 「FM 5-0, Ch 1, para 1-10」 → 교범 · 문단
    const para = (src.match(/para\s+([\w.-]+)/i) || [])[1] || '';
    cards.push({ b: book, p: para, ko, why: clean(r.explanation || r.output?.emphasis || '').slice(0, 200) });
    n++;
  }
  console.log(book, title, n);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ from: 'aetem app/config/doctrine_seed', at: new Date().toISOString().slice(0, 10), books: BOOKS.map(([, b, t]) => ({ b, t })), cards }));
console.log('cards', cards.length, '→', OUT, Math.round(fs.statSync(OUT).size / 1024) + 'KB');
