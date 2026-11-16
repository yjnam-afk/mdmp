// 쓰던 DB 의 답안 번호를 숫자만으로 (node src/seed/codeNumbers.js): A-004 · D-004 → 004 — 학습자료 등록본 (learn.data.book) 의 번호도 함께
//   (사용자 2026-11-16 「과제 넘버링도 D고 답안 넘버링도 D야?」 → 「ㅇㅇ」 · 새 답안은 answers/routes.js 가 숫자만 매긴다)
import { db, run, J } from '../db.js';

const strip = (c) => String(c).replace(/^[AD]-(?=\d+$)/, '');
let n = 0, b = 0;
for (const s of db.prepare("SELECT id, code FROM submissions WHERE code GLOB '[AD]-[0-9]*'").all()) { run('UPDATE submissions SET code = ? WHERE id = ?', strip(s.code), s.id); n++; }
for (const l of db.prepare('SELECT task_id, data FROM learn').all()) {
  let d; try { d = JSON.parse(l.data || '{}'); } catch { continue; }
  if (!Array.isArray(d.book) || !d.book.some((x) => /^[AD]-\d+$/.test(x?.code || ''))) continue;
  d.book = d.book.map((x) => (x && x.code ? { ...x, code: strip(x.code) } : x));
  run('UPDATE learn SET data = ? WHERE task_id = ?', J(d), l.task_id); b++;
}
console.log(`답안 번호 ${n}건 · 학습자료 등록본 ${b}건 바꿈`);
