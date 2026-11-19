// 글이 명령서 문장을 옮겼는지 (적 상황 AI 초안 — enemyDraft.js): 공백 · 문장부호를 빼고 글자 10개 묶음으로 잰다. DB 를 쓰지 않는다 (시험에서 바로 부름)
const norm = (s) => String(s || '').replace(/[\s·.,:;()\[\]「」'"\-—–]/g, '');
const N = 10;
export function grams(s) { const t = norm(s), out = new Set(); for (let i = 0; i + N <= t.length; i++) out.add(t.slice(i, i + N)); return out; }
// 명령서와 겹치는 문장: 글자 10개 묶음 절반 넘게가 명령서에 있다 (짧은 부대 이름 하나 겹친 것은 괜찮다)
export function copied(line, corpusGrams) {
  const g = grams(line);
  if (g.size < 3) return false;
  let hit = 0; for (const x of g) if (corpusGrams.has(x)) hit++;
  return hit / g.size > 0.5;
}

