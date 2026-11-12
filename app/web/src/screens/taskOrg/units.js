// 전투편성 (TaskOrg) 의 부대 자료: 2525D 부호 (제대 · 병과) · 기본 편성 · 저장 형태 · 편제 트리 줄 · 이 단말의 미저장 편집
import { buildSidc } from '@geo/lib/sidc/sidcCode';
import { ECH_WORD, BR_WORD } from '../../data/unitWords.js';

// ── 부호: 제대 · 병과 (2525D 코드 — 편집기 unitOptions 의 부분집합 · 대대급 전투편성에 쓰는 것)
export const ECHS = [['12', '분대'], ['14', '소대'], ['15', '중대'], ['16', '대대'], ['17', '연대'], ['18', '여단'], ['21', '사단']];
export const BRS = [['121100', '보병'], ['121102', '기계화보병'], ['120500', '기갑 (전차)'], ['121300', '정찰'], ['120400', '대전차'], ['130300', '포병'], ['130301', '자주포'], ['130800', '박격포'],
  ['140700', '공병'], ['111000', '통신'], ['130100', '방공'], ['140100', '화생방'], ['120600', '항공'], ['121900', '드론'], ['151000', '정보'], ['141200', '헌병'], ['161300', '의무'], ['161100', '정비'], ['163400', '보급'], ['163600', '수송']];
export const ECH_NAME = Object.fromEntries(ECHS), BR_NAME = Object.fromEntries(BRS);
// 안 적은 제대 · 병과는 부대명에서 (OrderDoc 전투편성표 칸과 같은 규칙 — data/unitWords.js)
const echOfName = (n) => (ECH_WORD.find(([w]) => (n || '').includes(w)) || [null, '15'])[1];
const brOfName = (n) => (BR_WORD.find(([re]) => re.test(n || '')) || [null, '121100'])[1];
export const symOf = (u) => ({ echelon: u.echelon || echOfName(u.name), branch: u.branch || brOfName(u.name), hq: typeof u.hq === 'boolean' ? u.hq : /본부/.test(u.name || '') });
export const sidcOf = (u) => { const s = symOf(u); return buildSidc('blue', s.echelon, s.branch, s.hq); };
export const REL = ['편성', '배속', '작전통제', '직접지원'];
export const ROLES = {
  atk: ['지휘', '주공', '조공', '예비', '화력지원', '직접지원'],
  def: ['지휘', '경계', '주전투', '예비', '화력지원', '역습 지원']
};
const ROLE_COLOR = { '주공': ['#191F28', '#FFFFFF'], '주전투': ['#191F28', '#FFFFFF'], '조공': ['#C9E2FF', '#194AA6'], '경계': ['#C9E2FF', '#194AA6'], '예비': ['#F2F4F6', '#027648'], '화력지원': ['#F7E3CF', '#7A2E00'], '지휘': ['#F2F4F6', '#027648'] };
export const chip = (role) => ROLE_COLOR[role] || ['#EADFCF', '#4A2E15'];

// the prototype's organization (공격 / 방어)
const U = (id, name, role, rel, parent, support = '', echelon = '15', branch = '121100', hq = false) => ({ id, name, role, rel, cmd: '', strength: '', mission: '', parent, support, echelon, branch, hq });
export const DEFAULT = {
  atk: [U('u0', '대대본부', '지휘', '편성', null, '', '16', '121100', true), U('u1', '1중대', '조공', '편성', 'u0'), U('u2', '2중대', '주공', '편성', 'u0'), U('u3', '3중대', '예비', '편성', 'u0'), U('u4', '화기중대', '화력지원', '편성', 'u0', '', '15', '130800'),
    U('u5', '전차소대', '주공 지원', '배속', 'u2', 'u2', '14', '120500'), U('u6', '공병소대', '장애물 개척', '배속', 'u2', 'u2', '14', '140700'), U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0', '', '16', '130300')],
  def: [U('u0', '대대본부', '지휘', '편성', null, '', '16', '121100', true), U('u1', '1중대', '경계', '편성', 'u0'), U('u2', '2중대', '주전투', '편성', 'u0'), U('u3', '3중대', '예비', '편성', 'u0'), U('u4', '화기중대', '화력지원', '편성', 'u0', '', '15', '130800'),
    U('u5', '전차소대', '역습 지원', '배속', 'u3', 'u3', '14', '120500'), U('u6', '공병소대', '장애물 구축', '배속', 'u2', 'u2', '14', '140700'), U('u7', '포병 [ ]대대', '직접지원', '직접지원', 'u0', '', '16', '130300')]
};

export const isAtt = (u) => (u.rel || '편성') !== '편성';
export const num = (v) => typeof v === 'number' && Number.isFinite(v);
export const isFree = (units) => units.some((u) => num(u.x) && num(u.y));
// a unit as saved (fixed key order, no empty position) — also the dirty comparison
export const clean = (u) => {
  const o = { id: u.id, name: u.name || '', role: u.role || '', rel: u.rel || '편성', cmd: u.cmd || '', strength: u.strength || '', mission: u.mission || '', parent: u.parent || null, support: u.support || '' };
  if (u.echelon) o.echelon = String(u.echelon);
  if (u.branch) o.branch = String(u.branch);
  if (typeof u.hq === 'boolean') o.hq = u.hq;
  if (u.pers && PERS.some(([k]) => u.pers[k] !== '' && u.pers[k] != null)) o.pers = Object.fromEntries(PERS.map(([k]) => [k, u.pers[k] === '' || u.pers[k] == null ? '' : String(u.pers[k])]));
  if (num(u.x) && num(u.y)) { o.x = Math.round(u.x); o.y = Math.round(u.y); }
  return o;
};
// 인원 (aetem 편제 관리: 장교 · 부사관 · 병 → 계; 빈 칸 = 미설정)
export const PERS = [['off', '장교'], ['nco', '부사관'], ['enl', '병']];
export const persTotal = (u) => { const p = u.pers || {}; const v = PERS.map(([k]) => p[k]).filter((x) => x !== '' && x != null && Number.isFinite(Number(x))); return v.length ? v.reduce((a, x) => a + Number(x), 0) : null; };

// ── 편제 트리 줄 (aetem blueOrbat buildRows): 뿌리 (상급 없음) 부터 배열 순서대로, 접힌 줄의 예하는 건너뛴다
// 이 방책의 전투편성 (방책도 편제 판 · TaskOrg 첫 화면과 같은 순서): 이 단말의 미저장 편집 → 저장본 → 기본 편성
export function orgUnitsOf(sub, coa, def, readOnly) {
  const c = String(coa);
  const saved = latestOrg(sub?.orgs, c);
  const draft = !readOnly && sub ? readDraft(sub.id, c) : null;
  if (draft && Array.isArray(draft.units) && (!saved || !sameUnits(draft.units, saved.units))) return { units: draft.units, source: 'draft', version: saved?.version || 0 };
  if (saved) return { units: saved.units || [], source: 'saved', version: saved.version };
  return { units: DEFAULT[def ? 'def' : 'atk'], source: 'default', version: 0 };
}
export function treeRows(units, collapsed) {
  const by = new Map(units.map((u) => [u.id, u]));
  const kids = new Map(units.map((u) => [u.id, []]));
  const roots = [];
  for (const u of units) { const p = u.parent && u.parent !== u.id ? by.get(u.parent) : null; if (p) kids.get(p.id).push(u); else roots.push(u); }
  const out = [], seen = new Set();
  const walk = (list, depth, guides) => {
    list.forEach((u, i) => {
      if (seen.has(u.id)) return;
      seen.add(u.id);
      const ch = kids.get(u.id), last = i === list.length - 1, col = collapsed.includes(u.id);
      out.push({ u, depth, guides, last, hasKids: ch.length > 0, collapsed: col });
      if (ch.length && !col) walk(ch, depth + 1, depth === 0 ? [] : [...guides, !last]);
      else if (ch.length) { const hide = (l) => l.forEach((k) => { if (!seen.has(k.id)) { seen.add(k.id); hide(kids.get(k.id)); } }); hide(ch); } // 접힘: 예하는 보이지 않되 뿌리로 올라오지 않는다
    });
  };
  walk(roots, 0, []);
  for (const u of units) if (!seen.has(u.id)) walk([u], 0, []); // a cycle: show its units at the root
  return out;
}
// the index after `id` and all its 예하 (where a new 같은 급 부대 goes)
export function subtreeEnd(units, id) {
  const under = new Set([id]);
  let grew = true;
  while (grew) { grew = false; for (const u of units) if (!under.has(u.id) && under.has(u.parent)) { under.add(u.id); grew = true; } }
  let end = 0;
  units.forEach((u, i) => { if (under.has(u.id)) end = i + 1; });
  return end;
}
export const sameUnits = (a, b) => JSON.stringify((a || []).map(clean)) === JSON.stringify((b || []).map(clean));
export const latestOrg = (orgs, coa) => (orgs || []).filter((o) => String(o.coa) === coa).reduce((m, o) => (!m || o.version > m.version || (o.version === m.version && o.id > m.id) ? o : m), null);
const DKEY = (sid, coa) => `mdmp.taskorg.${sid}.${coa}`;
export const readDraft = (sid, coa) => { try { return JSON.parse(localStorage.getItem(DKEY(sid, coa)) || 'null'); } catch { return null; } };
export const writeDraft = (sid, coa, units) => { try { if (units) localStorage.setItem(DKEY(sid, coa), JSON.stringify({ units: units.map(clean), at: Date.now() })); else localStorage.removeItem(DKEY(sid, coa)); } catch { /* storage blocked */ } };
export const PALM = 'mdmp.taskorg.palm';
export const readPalm = () => { try { return localStorage.getItem(PALM) !== 'off'; } catch { return true; } };

// is `a` below `b` in the 상급 chain (b an ancestor of a)?
export function isBelow(units, a, b) {
  const by = new Map(units.map((u) => [u.id, u]));
  let p = by.get(a)?.parent, n = 0;
  while (p && n++ < 200) { if (p === b) return true; p = by.get(p)?.parent; }
  return false;
}
