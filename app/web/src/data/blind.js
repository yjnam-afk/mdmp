// 블라인드 채점 (교관): 학생 이름 대신 답안 코드 — 답안 목록 「이름 보기」 가 정하고 답안 평가 · 질문 답변이 따른다 (없으면 블라인드)
export const BLIND_KEY = 'mdmp.inst.blind';
export const readBlind = () => { try { const v = localStorage.getItem(BLIND_KEY); return v === null ? true : v === '1'; } catch { return true; } };
export const writeBlind = (on) => { try { localStorage.setItem(BLIND_KEY, on ? '1' : '0'); } catch { /* storage blocked */ } };
