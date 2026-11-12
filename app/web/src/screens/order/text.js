// 7단계 작전명령의 글 다루기: 상급부대 명령 · 지휘관 의도 글을 칸으로 가르기 · 작전의 틀 · 이 방책의 전투편성
// 상급부대 1항 글을 가 · 나 · 다 로 가른다 (「가. 적군 …  나. 아군 …  다. 배속 …」)
export function splitSituation(text) {
  const t = String(text || '');
  const at = (re) => { const m = t.match(re); return m ? m.index : -1; };
  const a = at(/가\.\s*적/), b = at(/나\.\s*(아|우)군/), c = at(/다\.\s*배속/);
  if (a < 0 && b < 0 && c < 0) return { sitEnemy: t.trim() };
  const cut = (s, e) => (s < 0 ? '' : t.slice(s, e < 0 ? undefined : e).replace(/^[가나다]\.\s*[^\s:：]*\s*[:：]?\s*/, '').trim());
  const ends = [b, c].filter((x) => x > a); const endsB = [c].filter((x) => x > b);
  return { sitEnemy: cut(a, ends.length ? Math.min(...ends) : -1), sitOwn: cut(b, endsB.length ? endsB[0] : -1), sitAttach: cut(c, -1) };
}

export const FW = {
  atk: [['시/공간적 구분', ['적지종심 작전', '근접 작전', '후방지역 작전']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]],
  def: [['시/공간적 구분', ['경계지역 작전', '주방어지역 작전', '예비진지 · 역습']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]]
};
export const filled = (x) => typeof x === 'string' && x.trim() !== '';

// 「목적: … · 핵심과업: … · 최종상태: …」 → parts (2단계 최초 지휘관 의도)
export function intentParts(text) {
  const t = String(text || '');
  const pick = (re) => { const m = t.match(re); return m ? m[1].trim() : ''; };
  return {
    purpose: pick(/목적\s*[:：]\s*(.+?)(?=\s*·\s*(?:핵심과업|주요과업|최종상태)\s*[:：]|$)/),
    key: pick(/(?:핵심과업|주요과업)\s*[:：]\s*(.+?)(?=\s*·\s*(?:목적|최종상태)\s*[:：]|$)/),
    end: pick(/최종상태\s*[:：]\s*(.+?)(?=\s*·\s*(?:목적|핵심과업|주요과업)\s*[:：]|$)/)
  };
}
// 상급부대 작전명령의 n항 본문
export function hqPara(order, n) {
  const line = String(order || '').split(/\n/).find((l) => l.trim().startsWith(n + '.'));
  return line ? line.replace(/^\s*\d\.\s*[^—]*—\s*/, '').trim() : '';
}
// latest 전투편성 for the COA (or any)
export function latestOrg(orgs = [], coa) {
  const newest = (a) => a.reduce((m, o) => (!m || o.version > m.version || (o.version === m.version && o.id > m.id) ? o : m), null);
  return (coa && newest(orgs.filter((o) => o.coa === coa || o.coa === 'common'))) || newest(orgs);
}
