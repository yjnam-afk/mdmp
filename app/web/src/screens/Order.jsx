// 7단계 명령 완성 · 하달 (Order / DefOrder) → steps.ord { situation, mission, intent, keytasks, endstate, fw, concept:[3],
//   subTasks, coord, sustain, c2, annex:[7] }
//   5개 항 tabs with 작성 상태 dots from the data (done · doing = 일부 · todo); each 항 has its own input card (3. 실시 = 가/나/다)
//   linked from earlier steps (copied once when empty, editable; 「다시 불러오기」 overwrites after a confirm):
//     2. 임무 ← 2단계 임무진술 · 3.가 의도/주요과업/최종상태 ← 2단계 최초 지휘관 의도 · 필수과업,
//     작전개념 구분 + 3칸 ← 승인 방책 (5·6단계 결심)의 작전의 틀 · 3.나 / 3.다 ← 전투편성 부대 목록 (넣기 버튼)
//   부록 7종: latest saved version of each 도/서식 / 전투편성 for the 승인 방책 (미작성 → 편집기), 첨부 n / 7
//   「전체 미리보기」 = the whole order (5개 항 + 부록) in a full-screen sheet · 「교관에게 제출」 = confirm listing the
//   unfinished outputs → store.submit() → read-only
import { register } from './registry.jsx';
import GenOrder from './gen/Order.jsx';
import GenDefOrder from './gen/DefOrder.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, sansKR } from './common.jsx';
import { approvedCoa } from './Decision.jsx';
import OrderEditor, { fieldsOfDoc } from '../pages/student/OrderEditor.jsx';
import { GeoMap } from '../map/geo.jsx';
import { Sym, sidcOf } from './TaskOrg.jsx';
import { ANNEXES, SIT, STEPS, latestOverlays, missionSentence, situationText } from '../../../shared/mdmp.js';
const SYNC_FN = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];
// 상급부대 1항 글을 가 · 나 · 다 로 가른다 (「가. 적군 …  나. 아군 …  다. 배속 …」)
function splitSituation(text) {
  const t = String(text || '');
  const at = (re) => { const m = t.match(re); return m ? m.index : -1; };
  const a = at(/가\.\s*적/), b = at(/나\.\s*(아|우)군/), c = at(/다\.\s*배속/);
  if (a < 0 && b < 0 && c < 0) return { sitEnemy: t.trim() };
  const cut = (s, e) => (s < 0 ? '' : t.slice(s, e < 0 ? undefined : e).replace(/^[가나다]\.\s*[^\s:：]*\s*[:：]?\s*/, '').trim());
  const ends = [b, c].filter((x) => x > a); const endsB = [c].filter((x) => x > b);
  return { sitEnemy: cut(a, ends.length ? Math.min(...ends) : -1), sitOwn: cut(b, endsB.length ? endsB[0] : -1), sitAttach: cut(c, -1) };
}

const FW = {
  atk: [['시/공간적 구분', ['적지종심 작전', '근접 작전', '후방지역 작전']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]],
  def: [['시/공간적 구분', ['경계지역 작전', '주방어지역 작전', '예비진지 · 역습']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]]
};
const DEF_CELLS = ['textarea:경계부대 운용 · 적 전투력 약화', 'textarea:주방어지역 부대 운용 · 화력 · 장애물', 'textarea:예비진지 점령 · 역습 조건 · 방향'];
const DOT = { done: ['#3182F6', '#3182F6'], doing: ['#FFBD51', '#ED6700'], todo: ['transparent', '#B0B8C1'] };
const STATE_NAME = { done: '작성됨', doing: '일부 작성', todo: '미작성' };
const filled = (x) => typeof x === 'string' && x.trim() !== '';
const TA = { boxSizing: 'border-box', padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, color: C.ink, resize: 'none', fontFamily: 'inherit', width: '100%' };
const BTN = { height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 13, color: C.ink };

// 「목적: … · 핵심과업: … · 최종상태: …」 → parts (2단계 최초 지휘관 의도)
function intentParts(text) {
  const t = String(text || '');
  const pick = (re) => { const m = t.match(re); return m ? m[1].trim() : ''; };
  return {
    purpose: pick(/목적\s*[:：]\s*(.+?)(?=\s*·\s*(?:핵심과업|주요과업|최종상태)\s*[:：]|$)/),
    key: pick(/(?:핵심과업|주요과업)\s*[:：]\s*(.+?)(?=\s*·\s*(?:목적|최종상태)\s*[:：]|$)/),
    end: pick(/최종상태\s*[:：]\s*(.+?)(?=\s*·\s*(?:목적|핵심과업|주요과업)\s*[:：]|$)/)
  };
}
// 상급부대 작전명령의 n항 본문
function hqPara(order, n) {
  const line = String(order || '').split(/\n/).find((l) => l.trim().startsWith(n + '.'));
  return line ? line.replace(/^\s*\d\.\s*[^—]*—\s*/, '').trim() : '';
}
// latest 전투편성 for the COA (or any)
function latestOrg(orgs = [], coa) {
  const newest = (a) => a.reduce((m, o) => (!m || o.version > m.version || (o.version === m.version && o.id > m.id) ? o : m), null);
  return (coa && newest(orgs.filter((o) => o.coa === coa || o.coa === 'common'))) || newest(orgs);
}

// 전투편성표 (미리보기 부록 1) — 교관이 보여 준 실제 양식 (교관 2026-10-30 「전투편성은 이렇게 생겼어」): 열 = 임무부대 (대대본부 아래 기동부대 · 역할 이름),
//   행 = 주요부대 · 배속 · 작전통제 · 직접지원, 맨 아래 「일반지원 / 기타」 (본부 · 그 밖의 부대) — 칸마다 부대부호 + 부대 이름
const MANEUVER = ['주공', '조공', '예비', '경계', '주전투'];
function OrgTable({ units }) {
  const list = units.filter((u) => u && filled(u.name));
  if (!list.length) return null;
  const root = list.find((u) => !u.parent) || list[0];
  const kids = (id) => list.filter((u) => u.parent === id);
  const relOf = (u) => u.rel || '편성';
  let cols = kids(root.id).filter((u) => relOf(u) === '편성' && MANEUVER.includes(u.role));
  if (!cols.length) cols = kids(root.id).filter((u) => relOf(u) === '편성');
  const used = new Set([...cols.map((c) => c.id)]);
  const ROWS = [['주요부대', (c) => [c]], ['배속', (c) => kids(c.id).filter((u) => relOf(u) === '배속')], ['작전통제', (c) => kids(c.id).filter((u) => relOf(u) === '작전통제')], ['직접지원', (c) => list.filter((u) => relOf(u) === '직접지원' && (u.support === c.id || u.parent === c.id))]];
  const grid = ROWS.map(([, pick]) => cols.map((c) => { const xs = pick(c); xs.forEach((u) => used.add(u.id)); return xs; }));
  // 기동부대의 제 편성 예하 (소대 등) 는 그 부대 안 — 표에 따로 안 낸다
  cols.forEach((c) => kids(c.id).filter((u) => relOf(u) === '편성').forEach((u) => used.add(u.id)));
  const etc = list.filter((u) => !used.has(u.id));
  const td = { border: '1.5px solid #191F28', padding: '8px 6px', fontSize: 13, verticalAlign: 'middle', textAlign: 'center' };
  const cell = (xs) => <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start', gap: 8 }}>{xs.map((u) => <div key={u.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 48 }}><Sym sidc={sidcOf(u)} size={42} /><span style={{ fontSize: 12, lineHeight: 1.2 }}>{u === root ? '본부' : u.name}</span></div>)}</div>;
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', maxWidth: 980, tableLayout: 'fixed' }}>
      <thead><tr><th style={{ ...td, width: 92, fontWeight: 700 }}>구 분</th>{cols.map((c) => <th key={c.id} style={{ ...td, fontWeight: 700 }}>{c.role || c.name}</th>)}</tr></thead>
      <tbody>
        {ROWS.map(([name], r) => <tr key={name}><th style={{ ...td, fontWeight: 700 }}>{name}</th>{cols.map((c, j) => <td key={c.id} style={td}>{cell(grid[r][j])}</td>)}</tr>)}
        <tr><th style={{ ...td, fontWeight: 700 }}>일반지원 / 기타</th><td colSpan={Math.max(1, cols.length)} style={td}>{cell(etc)}</td></tr>
      </tbody>
    </table>
  );
}

function Sheet({ title, children, actions, full }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(25,31,40,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: full ? 12 : 24, boxSizing: 'border-box', fontFamily: sansKR, color: C.ink }}>
      <div style={{ width: full ? '100%' : 600, maxWidth: '100%', height: full ? '100%' : 'auto', maxHeight: '100%', display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 16, overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${C.line}`, fontSize: 17, fontWeight: 700 }}>{title}</div>
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 18px' }}>{children}</div>
        <div style={{ padding: '12px 18px', borderTop: `1px solid ${C.line}`, display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>{actions}</div>
      </div>
    </div>
  );
}
const Linked = ({ title, children }) => (
  <div style={{ border: '1px solid #C9E2FF', background: '#F2F4F6', borderRadius: 10, padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
    <span style={{ fontSize: 12, color: '#2272EB', fontWeight: 600 }}>{title}</span>
    {children}
  </div>
);
const Card = ({ title, children }) => (
  <section style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, display: 'flex', flexDirection: 'column', padding: '12px 18px', gap: 8 }}>
    <h2 style={{ margin: 0, fontSize: 16 }}>{title}</h2>
    {children}
  </section>
);

// 7단계 작전명령 전체 미리보기 본문 — 학생 「전체 미리보기」 · 교관 답안 평가 (7단계 탭 「작전명령 보기」) 가 같이 쓴다
export function OrderPreviewBody({ task, sub, def = task?.type === 'def' }) {
  // 문서가 있으면 항목은 늘 문서에서 다시 뽑는다 (예전에 저장된 항목에 골격 기본 글자가 남아 있어도 바르게)
  const o0 = sub.steps?.ord || {};
  const o = o0.doc ? { ...o0, ...fieldsOfDoc(o0.doc) } : o0;
  const msn = sub.steps?.msn || {}, dec = sub.steps?.dec || {}, cs = sub.steps?.coa || {}, rcv = sub.steps?.rcv || {};
  const coas = Array.isArray(cs.coas) && cs.coas.length ? cs.coas.map(String) : ['1', '2', '3'];
  const FWS = FW[def ? 'def' : 'atk'];
  const appr = approvedCoa(dec, coas);
  const ms = missionSentence(msn).replace(/([은는])은\(는\)/, '$1');
  const org = latestOrg(sub.orgs || [], appr);
  const concept = Array.isArray(o.concept) ? o.concept : ['', '', ''];
  const fwi = def ? 0 : Math.min(2, Math.max(0, Number(o.fw) || 0));
  const mission = o.mission ?? ms;
  const lo = latestOverlays(sub.overlays || [], appr || undefined);
  const annexDoc = ANNEXES.map(([, kind]) => (kind === 'org' ? org : lo[kind]) || null);
  const annexOn = ANNEXES.map((_, i) => !!annexDoc[i] && (o.annex?.[i] ?? true) !== false);
  const wnoText = filled(rcv.wnoMission) || filled(rcv.wnoOrder) ? `${filled(rcv.wnoMission) ? rcv.wnoMission.trim() : '(미기재)'} — ${filled(rcv.wnoOrder) ? rcv.wnoOrder.trim() : '(미기재)'}` : '';
  const P = ({ t, children }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}><div style={{ fontSize: 15, fontWeight: 700 }}>{t}</div>{children}</div>;
  const body = (x, pad = 14) => <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, paddingLeft: pad, color: filled(x) ? C.ink : C.warn }}>{filled(x) ? x : '(미작성)'}</div>;
  return (
    <>
        <div style={{ fontSize: 12, color: C.sub, marginBottom: 10 }}>[{task.code}] {task.title} · 근거: {task.hqOrderNo} · 지도: {task.area}</div>
        <P t="준비명령 (1단계 · 예상 임무 — 준비 지시)">{body(wnoText)}</P>
        <P t="1. 상황">{body(situationText(o))}</P>
        <P t="2. 임무">{body(mission)}</P>
        <P t="3. 실시">
          <div style={{ fontSize: 14, fontWeight: 600, paddingLeft: 14 }}>가. 작전개념{appr ? ` (승인 방책: 방책 ${appr})` : ''}</div>
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(1) 지휘관 의도 · 목적</div>{body(o.intent, 42)}
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(2) 주요과업</div>{body(o.keytasks, 42)}
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(3) 최종상태</div>{body(o.endstate, 42)}
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(4) 작전개념 — {FWS[fwi][0]}</div>
          {FWS[fwi][1].map((n, i) => <div key={n} style={{ paddingLeft: 42 }}><span style={{ fontSize: 13, fontWeight: 600 }}>{n}</span>{body(concept[i], 0)}</div>)}
          {filled(dec.adjust) && <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>지휘관 조정 · 보완 사항 — {dec.adjust}</div>}
          <div style={{ fontSize: 14, fontWeight: 600, paddingLeft: 14, marginTop: 6 }}>나. 예하부대 과업</div>{body(o.subTasks, 28)}
          <div style={{ fontSize: 14, fontWeight: 600, paddingLeft: 14, marginTop: 6 }}>다. 협조지시</div>{body(o.coord, 28)}
        </P>
        <P t="4. 지속지원">{body(o.sustain)}</P>
        <P t="5. 지휘 및 통신">{body(o.c2)}</P>
        <P t={`부록 · 도/서식 (${annexOn.filter(Boolean).length} / ${ANNEXES.length} 첨부)`}>
          {ANNEXES.map(([n, kind], i) => {
            const d = annexDoc[i];
            const head = <div style={{ display: 'flex', gap: 8, fontSize: 13, fontWeight: 600 }}><span style={{ width: 70, flex: 'none' }}>부록 {i + 1}</span><span style={{ flex: 1 }}>{n}</span>{!d && <span style={{ color: C.warn, fontWeight: 400 }}>미작성</span>}{d && !annexOn[i] && <span style={{ color: C.sub, fontWeight: 400 }}>미첨부</span>}</div>;
            if (!d || !annexOn[i] || kind === 'sync') return <div key={n} style={{ padding: '6px 0 6px 14px', borderBottom: '1px solid #F2F4F6' }}>{head}</div>;
            if (kind === 'org') return <div key={n} style={{ padding: '6px 0 10px 14px', borderBottom: '1px solid #F2F4F6', display: 'flex', flexDirection: 'column', gap: 6 }}>{head}<OrgTable units={d.units || []} /></div>; // 전투편성표 = 표 (교관 2026-10-30)
            // 도/서식 = 그 층을 지도 위에 그린 그림 (투명도 캡처)
            return <div key={n} style={{ padding: '6px 0 10px 14px', borderBottom: '1px solid #F2F4F6', display: 'flex', flexDirection: 'column', gap: 6 }}>{head}<div style={{ height: 320, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}><GeoMap static overlays={[{ key: kind, shapes: d.shapes || [], layers: d.layers || [] }]} height={320} label={`부록 ${i + 1} ${n}`} /></div></div>;
          })}
        </P>
    </>
  );
}

function orderOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub, store, readOnly, nav } = ctx;
    const o = sub.steps.ord || {};
    const msn = sub.steps.msn || {}, dec = sub.steps.dec || {}, cs = sub.steps.coa || {}, war = sub.steps.war || {}, rcv = sub.steps.rcv || {};
    const coas = Array.isArray(cs.coas) && cs.coas.length ? cs.coas.map(String) : ['1', '2', '3'];
    const save = (p) => { if (!readOnly) store.saveStep('ord', p); };
    const FWS = FW[def ? 'def' : 'atk'];
    const appr = approvedCoa(dec, coas);
    const ms = missionSentence(msn).replace(/([은는])은\(는\)/, '$1'); // 「대대는」 + 은(는)
    const ip = intentParts(msn.intent);
    const essential = (msn.tasks || []).filter((t) => t && t.essential && filled(t.text)).map((t) => t.text.trim()).join(' · ');
    const org = latestOrg(sub.orgs || [], appr);
    const units = (org?.units || []).filter((u) => u && filled(u.name) && u.parent);

    // 승인 방책 → 작전개념 구분 + 3칸 (방어: 시/공간적 구분 칸 고정 — 다른 구분이면 원래 칸 이름을 붙여 옮김)
    const coaFw = appr ? Number(cs.fw?.[appr] ?? 0) || 0 : 0;
    const coaCells = appr && Array.isArray(cs.cells?.[appr]) && cs.cells[appr].some(filled) ? cs.cells[appr] : null;
    const fromCoa = () => {
      if (!coaCells) return null;
      const cells = [0, 1, 2].map((i) => String(coaCells[i] || ''));
      return def && coaFw ? { fw: 0, concept: cells.map((c, i) => (filled(c) ? `[${FWS[coaFw][1][i]}] ${c}` : '')) } : { fw: coaFw, concept: cells };
    };
    const derived = {
      mission: ms,
      intent: ip.purpose || (ip.key || ip.end ? '' : String(msn.intent || '').trim()),
      keytasks: ip.key || essential,
      endstate: ip.end
    };

    // copy linked values once (empty fields only) so the order holds them and the progress counts them
    if (!readOnly && !self._seeding) {
      const patch = {};
      for (const [k, x] of Object.entries(derived)) if (o[k] === undefined && filled(x)) patch[k] = x;
      const fc = fromCoa();
      if (fc && o.concept === undefined) { patch.concept = fc.concept; if (o.fw === undefined) patch.fw = fc.fw; }
      if (Object.keys(patch).length) { self._seeding = true; setTimeout(() => { store.saveStep('ord', patch); self._seeding = false; }, 0); }
    }

    const concept = Array.isArray(o.concept) ? o.concept : ['', '', ''];
    const fwi = def ? 0 : Math.min(2, Math.max(0, Number(o.fw) || 0));
    const mission = o.mission ?? ms;
    const setConcept = (i, x) => { const a = [0, 1, 2].map((j) => concept[j] || ''); a[i] = x; save({ concept: a }); };

    // 작성 상태
    const p3 = [filled(o.intent) && filled(o.keytasks) && filled(o.endstate) && concept.some(filled), filled(o.subTasks), filled(o.coord)];
    const any3 = [o.intent, o.keytasks, o.endstate, ...concept, o.subTasks, o.coord].some(filled);
    const status = [
      filled(situationText(o)) ? 'done' : 'todo',
      filled(mission) ? 'done' : 'todo',
      p3.every(Boolean) ? 'done' : any3 ? 'doing' : 'todo',
      filled(o.sustain) ? 'done' : 'todo',
      filled(o.c2) ? 'done' : 'todo'
    ];
    const item = self.state.item;
    const part = self.state.part || 0;
    const ask = (q) => self.setState({ ask: q });

    // 부록 7종
    const lo = latestOverlays(sub.overlays || [], appr || undefined);
    // 부록 8 동시통합도 · 결심지원형판 = 4단계 워게임 산출물 (승인 방책의 행동–대응–역대응 · 동시통합 24칸) — 편집기 대신 4단계 화면
    const rowsOf = (k) => (Array.isArray(war.rows?.[k]) ? war.rows[k] : []).filter((r) => r && (filled(r.time) || filled(r.own) || filled(r.enemy) || filled(r.counter)));
    const syncCoa = appr || coas.find((k) => rowsOf(k).length) || null; // 승인 방책이 아직 없으면 사건이 적힌 첫 방책
    const syncRows = rowsOf(syncCoa);
    const syncNested = war.sync && Object.values(war.sync).some((v) => v && typeof v === 'object');
    const syncMat = syncNested ? (war.sync[syncCoa] || {}) : (war.sync || {});
    const syncCells = Object.values(syncMat).filter(filled).length;
    // 열: 셀 키 `행-열키` 의 열키 — 'e3' = 기록표 사건 4, 숫자 = 옛 국면 4개
    const syncColKeys = [...new Set(Object.keys(syncMat).map((k) => k.slice(k.indexOf('-') + 1)))].sort((a, b) => (a.startsWith('e') ? Number(a.slice(1)) : Number(a) + 100) - (b.startsWith('e') ? Number(b.slice(1)) : Number(b) + 100));
    const syncColLabel = (ck) => { if (ck.startsWith('e')) { const r = (Array.isArray(war.rows?.[syncCoa]) ? war.rows[syncCoa] : [])[Number(ck.slice(1))] || {}; return `${Number(ck.slice(1)) + 1}. ${(r.time || r.own || '').trim()}`; } return ['접적 이동', '돌파', '목표 확보', '재편성'][Number(ck)] || `국면 ${Number(ck) + 1}`; };
    const syncDoc = syncRows.length || syncCells ? { version: `4단계 · 사건 ${syncRows.length} · 동시통합 ${syncCells}칸`, sync: true } : null;
    const annexDoc = ANNEXES.map(([, kind]) => (kind === 'org' ? org : kind === 'sync' ? syncDoc : lo[kind]) || null);
    const annexOn = ANNEXES.map((_, i) => !!annexDoc[i] && (o.annex?.[i] ?? true) !== false);
    const openEditor = (i) => {
      const kind = ANNEXES[i][1];
      if (kind === 'org') nav('TaskOrg', appr ? { coa: appr } : undefined);
      else if (kind === 'sync') nav('Wargame', appr ? { coa: appr } : undefined);
      else nav('Overlay', { layer: kind, coa: appr || coas[0] });
    };
    const toggleAnnex = (i) => {
      if (!annexDoc[i]) {
        if (readOnly) return;
        const what = ANNEXES[i][1] === 'org' ? '전투편성' : ANNEXES[i][1] === 'sync' ? '4단계 방책분석 (워게임) 결과' : '도/서식';
        ask({ title: `부록 ${i + 1} · ${ANNEXES[i][0]}`, text: `「${ANNEXES[i][0]}」 ${what}이(가) ${appr ? `승인 방책(방책 ${appr})에 ` : ''}아직 없습니다. ${ANNEXES[i][1] === 'sync' ? '4단계 화면에서' : '편집기에서'} 작성할까요?`, ok: ANNEXES[i][1] === 'sync' ? '4단계 열기' : '편집기 열기', run: () => openEditor(i) });
        return;
      }
      if (readOnly) return;
      const a = ANNEXES.map((_, j) => (o.annex?.[j] === undefined || o.annex?.[j] === null ? null : !!o.annex[j]));
      a[i] = !annexOn[i];
      save({ annex: a });
    };

    // 넣기 helpers (append, no duplicates)
    const insert = (k, text) => {
      if (readOnly || !filled(text)) return;
      const cur = String(o[k] ?? (k === 'mission' ? mission : '') ?? '');
      if (cur.includes(text.trim())) { self.setState({ note: '이미 들어 있습니다' }); return; }
      save({ [k]: cur.trim() ? `${cur.replace(/\s+$/, '')}\n${text.trim()}` : text.trim() });
      self.setState({ note: '' });
    };
    const subTaskText = units.map((u) => `${u.name}${filled(u.role) ? `(${u.role})` : ''}: ${filled(u.mission) ? u.mission : '과업 기입'}`).join('\n');
    const relUnits = units.filter((u) => filled(u.rel) && u.rel !== '편성');
    const orgText = units.length ? `전투편성${org ? ` (방책 ${org.coa === 'common' ? '공통' : org.coa} · v${org.version})` : ''} — ${(relUnits.length ? relUnits : units).map((u) => `${u.name}: ${u.rel || '편성'}${filled(u.mission) ? ` · ${u.mission}` : ''}`).join(' / ')}` : '';
    const mustText = [filled(msn.must) ? `준수사항: ${msn.must.trim()}` : '', filled(msn.mustNot) ? `금지사항: ${msn.mustNot.trim()}` : ''].filter(Boolean).join('\n');
    const enemyText = String(task.enemyInfo || '').split(/\n/)[0].trim();
    const brief = task.brief || {};
    // 1. 상황 넣기 거리: 문제지 핵심 항목 (적군 · 아군) 이 있으면 그것, 없으면 상급부대 1항 글을 가 · 나 · 다 로 갈라서
    const hq1 = splitSituation(hqPara(task.hqOrder, 1));
    const sitSrc = { sitEnemy: String(brief.enemy || '').trim() || hq1.sitEnemy || enemyText, sitOwn: String(brief.friendly || '').trim() || hq1.sitOwn || '', sitAttach: hq1.sitAttach || '' };
    // 2단계 CCIR · 1단계 시간계획 → 3.다 협조지시 · 5. 지휘통신 (교관 2026-10-29 「학생이 쓰는 내용이 명령서에 부합해야」)
    const ccirText = filled(msn.ccir) ? `CCIR · EEFI: ${msn.ccir.trim()}` : '';
    const timeText = filled(rcv.tRecv) || filled(rcv.tH) ? `시간계획: 상급부대 명령 수령 ${filled(rcv.tRecv) ? rcv.tRecv.trim() : '(미기재)'}${filled(rcv.tIssue) ? ` · 대대 작전명령 하달 ${rcv.tIssue.trim()}` : ''} · ${def ? '방어 준비 완료' : '작전 개시'}(H시) ${filled(rcv.tH) ? rcv.tH.trim() : '(미기재)'}` : '';
    const wnoText = filled(rcv.wnoMission) || filled(rcv.wnoOrder) ? `${filled(rcv.wnoMission) ? rcv.wnoMission.trim() : '(미기재)'} — ${filled(rcv.wnoOrder) ? rcv.wnoOrder.trim() : '(미기재)'}` : '';
    // 작전명령서 편집기 (교관 2026-10-30): 처음 열 때 채울 거리 — 7단계에 이미 쓴 칸이 먼저, 없으면 앞 단계 입력
    const SUST_ROWS = ['보급', '수송', '정비', '의무'];
    const sustOf = (() => { const m = war.sust?.[appr || coas[0]]; if (!m || typeof m !== 'object') return ''; return SUST_ROWS.map((fn, r) => { const v = Object.entries(m).filter(([k, x]) => k.startsWith(r + '-') && filled(x)).map(([, x]) => x.trim()); return v.length ? `${fn}: ${v.join(' / ')}` : ''; }).filter(Boolean).join('\n'); })();
    const conceptLines = (() => { const c = Array.isArray(o.concept) && o.concept.some(filled) ? o.concept : (fromCoa()?.concept || []); const fw = Array.isArray(o.concept) && o.concept.some(filled) ? (def ? 0 : Number(o.fw) || 0) : (fromCoa()?.fw || 0); return c.map((x, i) => (filled(x) ? `${FWS[fw]?.[1]?.[i] || ''}: ${x.trim()}` : '')).filter(Boolean).join('\n'); })();
    const unitsSrc = filled(o.subTasks) ? o.subTasks.split(/\n/).filter(filled).map((l) => { const i = l.indexOf(':'); return i > 0 ? { name: l.slice(0, i).trim(), task: l.slice(i + 1).trim() } : { name: l.trim(), task: '' }; }) : units.map((u) => ({ name: `${u.name}${filled(u.role) ? ` (${u.role})` : ''}`, task: filled(u.mission) ? u.mission.trim() : '' }));
    const drawSrc = (() => { const shapes = []; for (const kind of ['friendly', 'c2']) { const d = lo[kind]; for (const sh of (d?.shapes || [])) if (sh && sh.id) shapes.push({ ...sh, id: `${kind}-${sh.id}`, layer: 'sheet_anx-c1' }); } return shapes.length ? { shapes, layers: [{ id: 'sheet_anx-c1', name: '작전 투명도', visible: true, opacity: 1 }] } : null; })();
    const orderSources = {
      sitEnemy: o.sitEnemy || sitSrc.sitEnemy, sitOwn: o.sitOwn || sitSrc.sitOwn, sitAttach: o.sitAttach || sitSrc.sitAttach,
      mission: filled(o.mission) ? o.mission : ms, purpose: filled(o.intent) ? o.intent : derived.intent, keytasks: filled(o.keytasks) ? o.keytasks : derived.keytasks, endstate: filled(o.endstate) ? o.endstate : derived.endstate,
      concept: conceptLines, units: unitsSrc, coord: filled(o.coord) ? o.coord : [mustText, ccirText, timeText].filter(filled).join('\n'),
      sustain: filled(o.sustain) ? o.sustain : sustOf, c2: o.c2 || '', drawing: drawSrc,
      header: { issuing_unit: String(brief.oursUnit || '').trim(), map_ref: String(task.area || '').trim() } // 표제 (명령 번호 · 일시 · 작전명은 학생이)
    };
    const saveDoc = (b) => { if (readOnly) return; store.saveStep('ord', { doc: b, ...fieldsOfDoc(b) }); };
    const editor = <div key="opord" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '12px 16px', boxSizing: 'border-box' }}><OrderEditor key={sub.id} doc={o.doc || null} sources={orderSources} onSave={saveDoc} readOnly={readOnly} /></div>;

    const reimport = () => {
      const fc = fromCoa();
      const p = {};
      for (const [k, x] of Object.entries(derived)) if (k !== 'mission' && filled(x)) p[k] = x;
      if (fc) { p.concept = fc.concept; p.fw = fc.fw; }
      ask({ title: '승인 방책 다시 불러오기', text: `지휘관 의도 · 주요과업 · 최종상태${fc ? ' · 작전개념' : ''}을(를) 2단계 · 승인 방책(방책 ${appr || '미지정'}) 내용으로 바꿉니다. 지금 입력한 내용은 덮어씁니다.`, ok: '불러오기', run: () => save(p) });
    };
    const tbtn = (label, onClick, dis) => <button key={label} onClick={onClick} disabled={readOnly || dis} style={{ ...BTN, opacity: readOnly || dis ? 0.5 : 1 }}>{label}</button>;
    const area = (k, rows, ph) => <textarea aria-label={ph} rows={rows} placeholder={ph} style={TA} {...field(k === 'mission' ? mission : o[k], (x) => save({ [k]: x }), readOnly)} />;
    const doc = (kind) => { const d = lo[kind]; return d ? `v${d.version} · 저장됨` : '미작성'; };
    const note = self.state.note ? <span role="status" style={{ fontSize: 12, color: C.warn }}>{self.state.note}</span> : null;

    // the input card of the selected 항 (3.가 = the prototype card)
    let panel = null;
    if (item === 0) panel = (
      <Card title="1. 상황">
        <Linked title="상급부대 작전명령 1항 (문제지) 에서 넣기 — 대대 수준으로 고쳐 씁니다">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {SIT.map(([k, n]) => tbtn(`${n} 넣기`, () => insert(k, sitSrc[k]), !filled(sitSrc[k])))}
            {filled(o.situation) && !SIT.some(([k]) => filled(o[k])) && tbtn('옛 한 칸 글을 가 · 나 · 다 로 가르기', () => save(splitSituation(o.situation)))}
          </div>
        </Linked>
        {SIT.map(([k, n]) => <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span style={{ fontSize: 13, fontWeight: 600 }}>{n}</span>{area(k, 4, k === 'sitEnemy' ? '적 편성 · 배치 · 능력 · 예상 방책' : k === 'sitOwn' ? '상급부대 임무 · 의도 · 인접부대' : '배속 · 파견 · 지원 부대 (전투편성 참조)')}</div>)}
        {filled(o.situation) && !SIT.some(([k]) => filled(o[k])) && <span style={{ fontSize: 12, color: C.sub }}>옛 답안 (한 칸): {o.situation.trim().slice(0, 120)}</span>}
        {note}
      </Card>
    );
    else if (item === 1) panel = (
      <Card title="2. 임무">
        <Linked title="2단계 임무진술에서 연결됨">
          <span style={{ fontSize: 14 }}>{ms || '2단계 임무진술(누가 · 언제 · 어디서 · 무엇을 · 왜)이 아직 완성되지 않았습니다.'}</span>
          {ms && mission !== ms && <div>{tbtn('2단계 임무진술로 되돌리기', () => save({ mission: ms }))}</div>}
        </Linked>
        {area('mission', 5, '임무 (누가 · 언제 · 어디서 · 무엇을 · 왜)')}
        <span style={{ fontSize: 12, color: C.sub }}>상급부대 임무 — {hqPara(task.hqOrder, 2) || '없음'}</span>
      </Card>
    );
    else if (item === 2 && part === 1) panel = (
      <Card title="3. 실시 · 나. 예하부대 과업">
        <Linked title={`전투편성${org ? ` (방책 ${org.coa === 'common' ? '공통' : org.coa} · v${org.version})` : ''}에서 부대 목록`}>
          <span style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{subTaskText || '저장된 전투편성이 없습니다 — 전투편성 편집기에서 작성합니다.'}</span>
          <div style={{ display: 'flex', gap: 6 }}>{tbtn('부대별 과업 넣기', () => insert('subTasks', subTaskText), !subTaskText)}{tbtn('전투편성 편집기', () => nav('TaskOrg', appr ? { coa: appr } : undefined))}</div>
        </Linked>
        {area('subTasks', 10, '부대별 과업 (예: 1중대: … / 2중대: … / 예비: …)')}{note}
      </Card>
    );
    else if (item === 2 && part === 2) panel = (
      <Card title="3. 실시 · 다. 협조지시">
        <Linked title="전투편성 · 2단계 준수/금지사항 · 상급부대 협조지시에서 넣기">
          <span style={{ fontSize: 13 }}>{orgText || '저장된 전투편성이 없습니다.'}</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {tbtn('전투편성 부대 넣기', () => insert('coord', orgText), !orgText)}
            {tbtn('준수 · 금지사항 넣기', () => insert('coord', mustText), !mustText)}
            {tbtn('상급부대 협조지시 넣기', () => { const m = String(task.hqOrder || '').match(/다\.\s*협조지시\s*[:：]\s*([^\n]+)/); insert('coord', m ? m[1].trim() : ''); })}
            {tbtn('시간계획 넣기 (1단계)', () => insert('coord', timeText), !timeText)}
            {tbtn('CCIR · EEFI 넣기 (2단계)', () => insert('coord', ccirText), !ccirText)}
          </div>
        </Linked>
        {area('coord', 10, '통제수단 · 시간계획 (H시 · 준비 완료) · CCIR · 협조 사항 (PL 통과 시각, FSCL, 철수 승인 등)')}{note}
      </Card>
    );
    else if (item === 3 || item === 4) {
      const k = item === 3 ? 'sustain' : 'c2', layer = item === 3 ? 'sustain' : 'c2';
      panel = (
        <Card title={item === 3 ? '4. 지속지원' : '5. 지휘통신'}>
          <Linked title={`${item === 3 ? '지속지원' : '지휘통제'} 도/서식 (${appr ? `방책 ${appr}` : '전체'}) · 상급부대 ${item + 1}항`}>
            <span style={{ fontSize: 13 }}>{hqPara(task.hqOrder, item + 1) || '상급부대 명령 없음'}</span>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              {tbtn(`상급부대 ${item + 1}항 넣기`, () => insert(k, hqPara(task.hqOrder, item + 1)), !hqPara(task.hqOrder, item + 1))}
              {item === 4 && tbtn('CCIR · EEFI 넣기 (2단계)', () => insert(k, ccirText), !ccirText)}
              <button onClick={() => nav('Overlay', { layer, coa: appr || coas[0] })} style={BTN}>{item === 3 ? '지속지원' : '지휘통제'} 도/서식 · {doc(layer)}</button>
            </div>
          </Linked>
          {area(k, 10, item === 3 ? '보급 · 정비 · 의무 · 수송 (탄약보급점, 후송 등)' : '지휘소 위치 · 예비 지휘소 · 통신 · 보고')}{note}
        </Card>
      );
    }

    // 전체 미리보기
    const P = ({ t, children }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}><div style={{ fontSize: 15, fontWeight: 700 }}>{t}</div>{children}</div>;
    const body = (x, pad = 14) => <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, paddingLeft: pad, color: filled(x) ? C.ink : C.warn }}>{filled(x) ? x : '(미작성)'}</div>;
    const preview = (
      <Sheet full title={`작전명령 전체 미리보기 · ${task.unit || ''}`} actions={<>
        <span style={{ flex: 1, fontSize: 12, color: C.sub }}>{readOnly ? '제출한 명령 · 버전 고정' : '미작성 항목은 주황색으로 표시됩니다'}</span>
        <button onClick={() => self.setState({ preview: false })} style={{ ...BTN, height: 44 }}>닫기</button>
        {!readOnly && <button onClick={() => self.setState({ preview: false, confirm: true })} style={{ ...BTN, height: 44, background: C.green, color: '#FFFFFF', border: 'none', fontWeight: 700 }}>교관에게 제출</button>}
      </>}>
        <OrderPreviewBody task={task} sub={sub} def={def} />
      </Sheet>
    );

    // 교관에게 제출 — unfinished outputs
    const outs = sub.outputs || {};
    const missing = STEPS.filter((s, i, a) => a.findIndex((x) => x.n === s.n) === i).map((s) => ({ s, list: (outs[s.n] || []).filter((x) => !x.done).map((x) => x.name) })).filter((x) => x.list.length);
    const unattached = ANNEXES.filter((_, i) => !annexOn[i]).map(([n]) => n);
    const doSubmit = async () => {
      self.setState({ busy: true, err: '' });
      try {
        save({ annex: annexOn.slice() }); // the attached set as submitted
        await store.submit();
        self.setState({ busy: false, confirm: false, done: true });
      } catch (e) { self.setState({ busy: false, err: e.message || '제출하지 못했습니다' }); }
    };
    const confirm = (
      <Sheet title="교관에게 제출" actions={<>
        {self.state.err && <span role="alert" style={{ flex: 1, fontSize: 12, color: C.red }}>{self.state.err}</span>}
        <button onClick={() => self.setState({ confirm: false, err: '' })} disabled={self.state.busy} style={{ ...BTN, height: 44 }}>계속 작성</button>
        <button onClick={doSubmit} disabled={self.state.busy} style={{ ...BTN, height: 44, background: C.green, color: '#FFFFFF', border: 'none', fontWeight: 700 }}>{self.state.busy ? '제출 중…' : missing.length ? '미완료 상태로 제출' : '제출'}</button>
      </>}>
        <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.6 }}>제출하면 답안 · 도/서식 버전이 고정되어 더 고칠 수 없습니다. 단계별 산출물과 작성 이력이 함께 전송됩니다.</p>
        {missing.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: C.warn }}>미완료 산출물 {missing.reduce((n, x) => n + x.list.length, 0)}건</span>
            {missing.map(({ s, list }) => (
              <div key={s.n} style={{ fontSize: 13, lineHeight: 1.5 }}>
                <b>{s.n}단계 {s.name}</b> <span style={{ color: C.sub }}>({(sub.progress?.[s.n - 1]?.have ?? 0)} / {(sub.progress?.[s.n - 1]?.req ?? 0)})</span> — {list.join(' · ')}
              </div>
            ))}
          </div>
        ) : <span style={{ fontSize: 13, fontWeight: 700, color: '#2272EB' }}>모든 단계의 산출물이 작성되었습니다.</span>}
        {unattached.length > 0 && <div style={{ marginTop: 8, fontSize: 13 }}><b>첨부되지 않은 부록</b> — {unattached.join(' · ')}</div>}
      </Sheet>
    );
    const q = self.state.ask;
    const askSheet = q ? (
      <Sheet title={q.title} actions={<>
        <button onClick={() => self.setState({ ask: null })} style={{ ...BTN, height: 44 }}>취소</button>
        <button onClick={() => { self.setState({ ask: null }); q.run(); }} style={{ ...BTN, height: 44, background: C.green, color: '#FFFFFF', border: 'none', fontWeight: 700 }}>{q.ok}</button>
      </>}><p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{q.text}</p></Sheet>
    ) : null;

    const pill = (on) => ({ height: '44px', padding: '0 16px', borderRadius: '22px', border: on ? '1.5px solid #3182F6' : '1px solid #D1D6DB', background: on ? '#E8F3FF' : '#FFFFFF', fontSize: '14px', fontWeight: on ? '700' : '400' });
    const subBtn = (i) => ({ onClick: () => self.setState({ item: 2, part: i, note: '' }), 'aria-pressed': item === 2 && part === i, style: pill(item === 2 && part === i) });
    const linkedText = (
      <>
        {ms ? `임무: ${mission}` : '임무: 2단계 임무진술 미완성'}
        <br />
        {appr ? `승인 방책: 방책 ${appr}${filled(cs.concept?.[appr]) ? ` — ${cs.concept[appr].trim()}` : ''}` : '승인 방책: 5·6단계에서 지휘관 결심(승인 방책)을 지정하세요'}
        {appr && filled(war.revised?.[appr]) && <><br />워게임 보완: {war.revised[appr].trim()}</>}
        {filled(dec.adjust) && <><br />조정 · 보완: {dec.adjust.trim()}</>}
      </>
    );
    const cellField = (i) => ({ ...field(concept[i], (x) => setConcept(i, x), readOnly), 'aria-label': `${FWS[fwi][1][i]} 개념` });
    const submitted = sub.submittedAt ? new Date(sub.submittedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

    return {
      count: annexOn.filter(Boolean).length,
      items: v.items.map((x, i) => ({ ...x, pick: () => self.setState({ item: i, note: '' }), dot: DOT[status[i]][0], dotB: DOT[status[i]][1] })),
      fw: v.fw.map((f, i) => ({ ...f, pick: () => save({ fw: i }), bg: fwi === i ? '#E8F3FF' : '#FFFFFF', bd: fwi === i ? '#3182F6' : '#D1D6DB', fw: fwi === i ? '700' : '400' })),
      cells: FWS[fwi][1],
      // 시안의 7종 + 부록 8 (동시통합도 · 결심지원형판 — 4단계에서)
      attach: ANNEXES.map(([name], i) => {
        const d = annexDoc[i], a = v.attach[i] || { n: i + 1, name };
        return { ...a, n: i + 1, name, on: annexOn[i], box: annexOn[i] ? '#3182F6' : '#FFFFFF', note: d ? (d.sync ? d.version : `v${d.version} · 작성됨`) : '미작성', noteColor: d ? '#4E5968' : '#E45600', pick: () => toggleAnnex(i) };
      }),
      $t: texts({
        '2단계 임무진술 · 3~6단계 조정 · 보완된 방책에서 연결됨': '', // 설명 줄 없음 (모바일 검수 2026-10-30)
        // 꼬리줄 단추는 다른 단계와 같은 꼴 「이전 · 단계 이름」 (교관 2026-10-29 통일성)
        '이전': ctx.keyMode ? '이전 · 방책비교 · 승인' : '이전 · 방책승인', // 모범답안은 5 · 6 한 화면
        '[임무진술과 승인된 방책이 자동으로 표시됩니다]': linkedText,
        '단계별 산출물과 작성 이력이 함께 전송됩니다.': readOnly ? `제출 완료${submitted ? ` · ${submitted}` : ''} · 버전 고정 (읽기 전용)` : undefined,
        '교관에게 제출': ctx.keyMode ? (ctx.embed ? '모범답안 완료 · 채점 기준' : '모범답안 완료 · 돌아가기') : readOnly ? '제출 완료' : undefined
      }),
      $el: (key, idx) => {
        if (key === 'a:이전') return { href: ctx.keyMode ? 'Decision.dc.html' : 'Approve.dc.html' }; // 6단계 방책승인 화면 (모범답안은 5단계 한 화면)
        const i = idx && idx[0];
        switch (key) {
          case 'h1#4': return { style: { display: 'none' }, 'aria-hidden': true }; // 단계 제목은 단계 바에 있다 (1~6단계와 같게)
          case 'main#3': return { style: { display: 'none' }, 'aria-hidden': true }; // 서식 칸 대신 작전명령서 편집기 ($after)
          case 'main#3__old': return { style: { flex: '1', minHeight: '0', boxSizing: 'border-box', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto' } };
          case 'nav:작전명령 항': return { className: 'ord-nav' }; // 문단 다섯을 한 줄 탭으로 (모바일 검수 — 두 줄로 크게 쌓여 옆이 비었다)
          case 'button#6': return { 'aria-pressed': item === i, title: `${['1. 상황', '2. 임무', '3. 실시', '4. 지속지원', '5. 지휘통신'][i]} · ${STATE_NAME[status[i]]}` };
          case 'button:가. 작전개념': return subBtn(0);
          case 'button:나. 예하부대 과업': return subBtn(1);
          case 'button:다. 협조지시': return subBtn(2);
          case 'section#11': return item === 2 && part === 0 ? undefined : { style: { display: 'none' } };
          // 시안의 「n / 7 첨부」 는 글자에 7 이 박혀 있다 — 숨기고 $after 가 부록 수 (8) 로 다시 쓴다
          case (def ? 'span#33' : 'span#32'): return { hidden: true };
          case (def ? 'section#30' : 'section#29'): return { style: { background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', display: 'flex', flexDirection: 'column', padding: '10px 18px 12px', gap: '2px', flex: '1 0 auto' } };
          case 'textarea#17': return { ...field(o.intent, (x) => save({ intent: x }), readOnly), 'aria-label': '지휘관 의도 · 목적' };
          case 'textarea#19': return { ...field(o.keytasks, (x) => save({ keytasks: x }), readOnly), 'aria-label': '주요과업' };
          case 'textarea#21': return { ...field(o.endstate, (x) => save({ endstate: x }), readOnly), 'aria-label': '최종상태' };
          case 'button#24': return { 'aria-pressed': fwi === i, disabled: readOnly };
          case 'textarea#28': return cellField(i);
          case 'button:전체 미리보기': return { onClick: () => self.setState({ preview: true }) };
          case 'button:교관에게 제출': return ctx.keyMode
            // 과제 출제 안 (embed): 출제의 다음 단계 (채점 기준) 로 — 출제 화면에 알림
            ? { onClick: async () => { await store.flush(); if (ctx.embed) window.parent.postMessage({ type: 'mdmp-key-next' }, window.location.origin); else ctx.home(); } }
            : readOnly
            ? { disabled: true, style: { height: '48px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#B0B8C1', color: '#FFFFFF', fontSize: '16px', fontWeight: '700' } }
            : { onClick: () => self.setState({ confirm: true, err: '' }) };
          default: {
            const c = def ? DEF_CELLS.indexOf(key) : -1;
            if (c >= 0) return cellField(c);
            return undefined;
          }
        }
      },
      $after: (key) => {
        if (key === 'section#11') return panel;
        if (key === (def ? 'span#33' : 'span#32')) return <span key="annex-count" style={{ fontSize: 12, color: '#4E5968' }}>{annexOn.filter(Boolean).length} / {ANNEXES.length} 첨부 · 제출 시 버전 고정</span>;
        if (key === 'span#14' && !readOnly && appr) return <div><button onClick={reimport} style={{ ...BTN, height: 36, fontSize: 12, marginTop: 4 }}>승인 방책 · 2단계 내용 다시 불러오기</button></div>;
        if (key === 'main#3') return editor;
        if (key === 'div#1') return <>{self.state.preview && preview}{self.state.confirm && !readOnly && confirm}{askSheet}</>;
        return null;
      }
    };
  }, () => ({ item: 2, part: 0, preview: false, confirm: false, ask: null, note: '' }));
}
register('Order', orderOf(GenOrder, false));
register('DefOrder', orderOf(GenDefOrder, true));
