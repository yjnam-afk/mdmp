// 쓰던 DB 의 예시 답안에 3단계 「적 방책」 그림을 더한다 (node src/seed/addEnemy.js): 기동 그림은 있는데 적 방책이 없는 답안 · 모범답안만
//   (예시 데이터에 적 방책이 없어 모든 답안이 「3단계 산출물 미작성」 이었다 — 사용자 2026-11-16 「답안 목록 … 누락 산출물 정보가」)
import { db } from '../db.js';
import { addDrawings } from './seed.js';

let n = 0;
for (const s of db.prepare(`SELECT s.id, s.code, t.type FROM submissions s JOIN tasks t ON t.id = s.task_id
  WHERE EXISTS (SELECT 1 FROM overlays o WHERE o.submission_id = s.id AND o.layer = 'friendly')
    AND NOT EXISTS (SELECT 1 FROM overlays o WHERE o.submission_id = s.id AND o.layer = 'enemy')`).all()) {
  const k = Number(String(s.code).split('-').pop()) || 0;
  const at = db.prepare("SELECT created_at FROM overlays WHERE submission_id = ? AND layer = 'friendly' ORDER BY version LIMIT 1").get(s.id)?.created_at || new Date().toISOString();
  addDrawings(s.id, s.type, k, 'full', () => at, ['enemy']);
  n++;
}
console.log(`적 방책 그림 ${n}건 더함`);
