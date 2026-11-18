// 답안 평가 (Instructor) 가 보는 학생 답안: 단계별 답 줄 · 방책 · 단계별 소요시간 칸 · 교관 주석 메모 핀 번호 · 작성 과정 (재생) 기록
import { answerItems, mainCoaOf, latestOverlays, LAYERS } from '../../../../shared/mdmp.js';
import { coasAll } from '../../data/answer.js';

export const LAY = [['enemy', '적 방책'], ['friendly', '기동'], ['intel', '정보'], ['fire', '화력'], ['obstacle', '방호'], ['sustain', '지속지원'], ['c2', '지휘통제']];
const LAYER_NAME = Object.fromEntries(LAY);
// step-time bar segments (prototype order) ↔ stepTimes keys
export const BARS = [['div#48', '1', 'rcv'], ['div#49', '2 임무분석', 'msn'], ['div#50', '3 방책수립', 'coa'], ['div#51', '4', 'war'], ['div#52', '5·6', 'dec'], ['div#53', '7 명령', 'ord']];
export const STEP_LABEL = { rcv: '1단계 계획·명령수령', msn: '2단계 임무분석', coa: '3단계 방책수립', war: '4단계 방책분석', dec: '5·6단계 방책비교·승인', ord: '7단계 명령완성' };
const FIELD = {
  acts: '주요 활동', guide: '지휘관 최초 계획지침', tRecv: '시간사용계획', tH: '시간사용계획', wnoMission: '준비명령', wnoOrder: '준비명령',
  tasks: '과업 목록', must: '준수사항', mustNot: '금지사항', facts: '사실 및 가정', problem: '문제규정', who: '임무진술', when: '임무진술', where: '임무진술',
  what: '임무진술', why: '임무진술', guide2: '수정된 지휘관 계획지침', ccir: '최초 CCIR · EEFI',
  cp: '상대적 전투력', coas: '방책 목록', fw: '작전의 틀', cells: '작전의 틀',
  stage: '워게임 설정', coa: '워게임 설정', method: '방법 선택', enemyCoa: '워게임 설정', rows: '행동–대응–역대응', sync: '통합전투력운용도표', revised: '보완된 방책',
  pros: '장·단점', crit: '평가요소·가중치', recommend: '건의 방책', decision: '지휘관 결심', adjust: '조정·보완',
  tmtName: '전술임무과업', tmtPurpose: '과업 목적', fire: '통합화력운용도표', sust: '통합지속지원도표', etc: '기타 결과물', approved: '방책승인', doc: '작전명령서',
  sitEnemy: '1. 상황 · 적군', sitOwn: '1. 상황 · 아군', sitAttach: '1. 상황 · 배속 및 파견', // 이름표가 없어 수정 기록에 영어 key 가 그대로 나왔다 (QA 2026-11-18)
  situation: '1. 상황', mission: '2. 임무', keytasks: '주요과업', endstate: '최종상태', subTasks: '예하부대 과업', coord: '협조지시', sustain: '지속지원', c2: '지휘 및 통신', annex: '부록'
};
const FIELD_BY_STEP = { msn: { intent: '최초 지휘관 의도' }, coa: { concept: '작전개념' }, ord: { intent: '지휘관 의도', concept: '작전개념', fw: '작전의 틀' } };

export const NA = '(미기재)';
const s = (x) => (typeof x === 'string' ? x.trim() : x == null ? '' : String(x));

// memo pins numbered 1… across the whole answer (the map's pins first — numbered by the editor —, then the text tabs in order)
export function renumber(ann) {
  let n = (ann.geo?.shapes || []).filter((x) => x.pin).length;
  const num = (list) => (list || []).map((x) => (x.t === 'pin' ? { ...x, n: ++n } : x));
  const text = {};
  for (const k of Object.keys(ann.text || {}).sort((a, b) => a - b)) text[k] = num(ann.text[k]);
  return { ...ann, text };
}
export const annCount = (ann) => (ann?.geo?.shapes || []).length + Object.values(ann?.text || {}).reduce((x, l) => x + (l || []).length, 0);

// the 방책 to show first: shared/mdmp.js mainCoaOf (승인 칩 → 결심 → 건의 → 분석 방책 — 전에는 승인 칩을 보지 않았다)
export const mainCoa = (sub) => mainCoaOf(sub?.steps || {});

// ── the student's answer per tab (rubric area) as read-only lines [label, text] — shared answerItems: 학생 화면의 항목 이름
//    그대로 · AI 비교와 같은 항목 (교관 2026-10-30 「학생 답안과 다른 항목들이 왜 이리 많아 — 재기술 임무?」)
const PROD_STEPS = [[1], [2], [3], [4], [5], [6], [7]]; // 영역 = 7단계 하나씩 (2026-11-16 — 예전 [5, 6] 한 영역)
// part (5 · 6): 「5~6 비교·승인」 영역을 단계 탭 둘로 나눠 볼 때 — 5단계 = 장단점 · 비교표 · 총계 · 건의, 6단계 = 방책승인 · 지휘관 결심 · 조정 사항 (학생 화면 Decision · Approve 와 같은 나눔)
const STEP6_KEYS = new Set(['dec.approved', 'dec.decision', 'dec.adjust']);
export function stepLines(tab, sub, def, part = null) {
  const out = sub.outputs || {};
  const list = (PROD_STEPS[tab] || []).flatMap((n) => out[n] || []);
  const miss = list.filter((x) => !x.done).map((x) => x.name);
  const prod = ['산출물', `${list.length - miss.length} / ${list.length} 작성` + (miss.length ? ` · 미작성: ${miss.join(' · ')}` : ' · 모두 작성')];
  return [prod, ...answerItems(sub.steps || {}, coasAll(sub), def).filter((x) => x.tab === tab).map((x) => [x.label, x.text || NA]), ...(tab === 2 ? drawLines(sub) : [])];
}
// 3단계 도/서식 줄 — AI 의 「도/서식 · …」 판정이 붙을 자리 (서버 drawingItems 와 같은 이름 · 같은 방책). 전에는 판정이 3단계 등급에 들어가는데 화면 어디에도 없었다 (AI 점검 2026-11-18)
function drawLines(sub) {
  const ovs = sub.overlays || [];
  const coa = mainCoaOf(sub.steps || {}, null, ovs.find((o) => o.layer === 'friendly' && o.coa !== 'common')?.coa?.toString() || null);
  const lo = latestOverlays(ovs, coa);
  const shapesOf = (o) => (o?.shapes || []).filter((x) => x && !String(x.id || '').startsWith('ref')).length;
  const lines = LAYERS.map((l) => {
    if (l.key === 'org') {
      const orgs = sub.orgs || []; const org = orgs.filter((o) => String(o.coa) === coa).sort((a, b) => b.version - a.version)[0] || orgs.filter((o) => o.coa === 'common').sort((a, b) => b.version - a.version)[0] || orgs[0];
      const n = (org?.units || []).length;
      return ['도/서식 · 전투편성', n ? `부대 ${n}개 (방책 ${coa})` : NA];
    }
    const n = shapesOf(lo[l.key]);
    return [`도/서식 · ${l.name}`, n ? `도형 ${n}개 (방책 ${coa}) · 지도에서 확인` : NA];
  });
  const w = ovs.filter((o) => o.layer === 'enemyW').sort((a, b) => b.version - a.version || b.id - a.id)[0];
  lines.push(['도/서식 · 적 방책 (최위험)', shapesOf(w) ? `도형 ${shapesOf(w)}개 · 지도에서 확인` : NA]);
  return lines;
}

// ── 작성 과정: start, step edits (history), 도/서식 · 전투편성 versions, submit — in time order
export function buildEvents(sub) {
  const ev = [];
  if (sub.startedAt) ev.push({ at: sub.startedAt, kind: 'start', label: '작성 시작' });
  for (const h of sub.history || []) {
    const names = [...new Set((h.fields || []).map((f) => FIELD_BY_STEP[h.key]?.[f] || FIELD[f] || f))];
    ev.push({ at: h.at, kind: 'edit', step: h.key, label: `${STEP_LABEL[h.key] || h.key} · ${names.join(' · ') || '입력'} 수정` });
  }
  for (const o of sub.overlays || []) ev.push({ at: o.createdAt, kind: 'overlay', step: 'coa', overlay: o, label: `도/서식 「${LAYER_NAME[o.layer] || o.layer}」 v${o.version} 저장 · ${o.coa === 'common' ? '공통' : '방책 ' + o.coa} · 객체 ${(o.strokes || []).length}` });
  for (const g of sub.orgs || []) ev.push({ at: g.createdAt, kind: 'org', step: 'coa', label: `전투편성 v${g.version} 저장 · 방책 ${g.coa} · 부대 ${(g.units || []).length}` });
  if (sub.submittedAt) ev.push({ at: sub.submittedAt, kind: 'submit', label: '답안 제출' });
  return ev.filter((e) => e.at).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.kind === 'submit') - (b.kind === 'submit'));
}
