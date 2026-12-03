import { C } from '../common.jsx';
import { approvedCoa } from '../Decision.jsx';
import { fieldsOfDoc } from '../../pages/student/OrderEditor.jsx';
import { GeoMap } from '../../map/geo.jsx';
import { Sym, sidcOf } from '../TaskOrg.jsx';
import { ANNEXES, latestOverlays, missionSentence, situationText, ordConcept } from '../../../../shared/mdmp.js';
import { FW, filled, latestOrg } from './text.js';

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

// 7단계 작전명령 전체 미리보기 본문 — 학생 「전체 미리보기」 · 교관 답안 평가 (7단계 탭 「작전명령 보기」) 가 같이 쓴다
export function OrderPreviewBody({ task, sub, def = task?.type === 'def' }) {
  // 문서가 있으면 항목은 늘 문서에서 다시 뽑는다 (예전에 저장된 항목에 골격 기본 글자가 남아 있어도 바르게)
  const o0 = sub.steps?.ord || {};
  const o = o0.doc ? { ...o0, ...fieldsOfDoc(o0.doc) } : o0;
  const msn = sub.steps?.msn || {}, dec = sub.steps?.dec || {}, cs = sub.steps?.coa || {};
  const coas = Array.isArray(cs.coas) && cs.coas.length ? cs.coas.map(String) : ['1', '2', '3'];
  const FWS = FW[def ? 'def' : 'atk'];
  const appr = approvedCoa(dec, coas);
  const ms = missionSentence(msn).replace(/([은는])은\(는\)/, '$1');
  const org = latestOrg(sub.orgs || [], appr);
  const concept = Array.isArray(o.concept) ? o.concept : ['', '', ''];
  const fwi = def ? 0 : Math.min(2, Math.max(0, Number(o.fw) || 0));
  const mission = filled(o.mission) ? o.mission : ms; // 문서의 임무 칸이 비면 2단계 임무진술 (진행률 · 채점 글과 같게 — 빈 글이면 「미작성」 이었다)
  const lo = latestOverlays(sub.overlays || [], appr || undefined);
  const annexDoc = ANNEXES.map(([, kind]) => (kind === 'org' ? org : lo[kind]) || null);
  const annexOn = ANNEXES.map((_, i) => !!annexDoc[i] && (o.annex?.[i] ?? true) !== false);
  // 표제 (명령서 편집기 OpordHost 의 bundle.header — pages/OrderDoc HeadingBlock 과 같은 자리): 실제 작전명령서처럼 맨 위.
  //   비어 있어도 자리를 보이고 「미작성」 (검수 Q-33 2026-11-20 「표제는 입력했을 때만 표시 · 출처 줄 · 준비명령이 맨 위」)
  const H = o0.doc?.header || {};
  const hv = (k) => String(H[k] || '').trim();
  const sent = sub?.status === 'submitted'; // 제출본: 새 표제 칸 (구두 명령 변경 · 관련근거, 2026-12-03) 은 값이 있을 때만
  const miss = (label) => <span style={{ fontSize: 13, fontWeight: 400, color: C.warn }}>{label} 미작성</span>;
  const P =({ t, children }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}><div style={{ fontSize: 15, fontWeight: 700 }}>{t}</div>{children}</div>;
  const body = (x, pad = 14) => <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, paddingLeft: pad, color: filled(x) ? C.ink : C.warn }}>{filled(x) ? x : '미작성'}</div>;
  return (
    <>
        {/* 순서 = 작전명령서: 표제 → 1~5항 → 부록 · 출처 줄은 맨 아래 · 준비명령은 1단계 산출물이라 뺐다 (사용자 2026-11-20 「빼」) */}
        <section aria-label="표제" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 0 12px', borderBottom: `1px solid ${C.line}`, marginBottom: 12 }}>
          <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 700 }}>{hv('classification') || miss('비밀 등급')}</div>
          {(hv('oral_change') || !sent) && <div style={{ fontSize: 14 }}>{hv('oral_change') || miss('구두 명령 변경')}</div>}
          <div style={{ alignSelf: 'flex-end', textAlign: 'right', fontSize: 14, lineHeight: 1.6 }}>
            {[['issuing_unit', '발령 부대'], ['location', '발령 위치'], ['dtg', '발령 일시']].map(([k, n]) => <div key={k}>{hv(k) || miss(n)}</div>)}
          </div>
          <div style={{ textAlign: 'center', fontSize: 17, fontWeight: 700 }}>{hv('order_number') || miss('명령 번호')} {hv('operation_name') ? `(${hv('operation_name')})` : miss('작전명')}</div>
          <div style={{ fontSize: 14 }}>참조: {hv('map_ref') || miss('참조 지도')}</div>
          {(hv('references') || !sent) && <div style={{ fontSize: 14 }}>관련근거: {hv('references') || miss('관련근거')}</div>}
        </section>
        <P t="1. 상황">{body(situationText(o))}</P>
        <P t="2. 임무">{body(mission)}</P>
        <P t="3. 실시">
          <div style={{ fontSize: 14, fontWeight: 600, paddingLeft: 14 }}>가. 작전개념{appr ? ` · 승인 방책 ${appr}` : ''}</div>
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(1) 지휘관 의도 · 목적</div>{body(o.intent, 42)}
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(2) 주요과업</div>{body(o.keytasks, 42)}
          <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(3) 최종상태</div>{body(o.endstate, 42)}
          {/* 작전명령서 문서에서 뽑은 작전개념은 글 한 덩어리 — 구성요소로 쪼개지 않는다 (shared ordConcept · 채점 글과 같게) */}
          {(() => { const oc = ordConcept(concept, FWS[fwi][1]); return oc.length === 1 && !oc[0][0]
            ? <><div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(4) 작전개념</div>{body(oc[0][1], 42)}</>
            : <><div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>(4) 작전개념 · {FWS[fwi][0]}</div>
              {FWS[fwi][1].map((n, i) => <div key={n} style={{ paddingLeft: 42 }}><span style={{ fontSize: 13, fontWeight: 600 }}>{n}</span>{body(concept[i], 0)}</div>)}</>; })()}
          {filled(dec.adjust) && <div style={{ paddingLeft: 28, fontSize: 13, color: C.sub }}>지휘관 조정 · 보완 사항: {dec.adjust}</div>}
          <div style={{ fontSize: 14, fontWeight: 600, paddingLeft: 14, marginTop: 6 }}>나. 예하부대 과업</div>{body(o.subTasks, 28)}
          <div style={{ fontSize: 14, fontWeight: 600, paddingLeft: 14, marginTop: 6 }}>다. 협조지시</div>{body(o.coord, 28)}
        </P>
        <P t="4. 지속지원">{body(o.sustain)}</P>
        <P t="5. 지휘 및 통신">{body(o.c2)}</P>
        <P t={`부록 · 도/서식 ${annexOn.filter(Boolean).length} / ${ANNEXES.length} 첨부`}>
          {ANNEXES.map(([n, kind], i) => {
            const d = annexDoc[i];
            const head = <div style={{ display: 'flex', gap: 8, fontSize: 13, fontWeight: 600 }}><span style={{ width: 70, flex: 'none' }}>부록 {i + 1}</span><span style={{ flex: 1 }}>{n}</span>{!d && <span style={{ color: C.warn, fontWeight: 400 }}>미작성</span>}{d && !annexOn[i] && <span style={{ color: C.sub, fontWeight: 400 }}>미첨부</span>}</div>;
            if (!d || !annexOn[i] || kind === 'sync') return <div key={n} style={{ padding: '6px 0 6px 14px', borderBottom: '1px solid #F2F4F6' }}>{head}</div>;
            if (kind === 'org') return <div key={n} style={{ padding: '6px 0 10px 14px', borderBottom: '1px solid #F2F4F6', display: 'flex', flexDirection: 'column', gap: 6 }}>{head}<OrgTable units={d.units || []} /></div>; // 전투편성표 = 표 (교관 2026-10-30)
            // 도/서식 = 그 층을 지도 위에 그린 그림 (투명도 캡처)
            return <div key={n} style={{ padding: '6px 0 10px 14px', borderBottom: '1px solid #F2F4F6', display: 'flex', flexDirection: 'column', gap: 6 }}>{head}<div style={{ height: 320, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}><GeoMap static overlays={[{ key: kind, shapes: d.shapes || [], layers: d.layers || [] }]} height={320} label={`부록 ${i + 1} ${n}`} /></div></div>;
          })}
        </P>
        <div style={{ fontSize: 12, color: C.sub, marginTop: 4 }}>[{task.code}] {task.title} · 근거: {task.hqOrderNo} · 지도: {task.area}</div>
    </>
  );
}
