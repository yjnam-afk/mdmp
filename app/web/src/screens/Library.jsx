// 도/서식 보관함 (Library / DefLibrary) — every saved 도/서식 of the answer as a card.
//   cards: per layer × 연결 방책 the latest version (객체 수, a geo map thumbnail of the drawing), 적 상황 (교관 제공 —
//   the 상급부대 투명도, view only),
//   전투편성 per 방책 from sub.orgs (부대 수), 「미작성」 for a kind with nothing saved, 합성 · 방책 n 전체 (all layers of a COA
//   overlaid, read only) · type filter chips (prototype) · thumbnail tap → large read-only view
//   편집 → 도/서식 편집기 (?layer=&coa=) / 전투편성 편집기 (?coa=) / 합성 → 방책수립 · 복제 → choose a 연결 방책, saved there as a
//   new version (합성: every layer of that 방책) · + 새 도/서식 → choose type + 연결 방책, then the editor opens
import { ask } from '../pages/Dialog.jsx';
import { register, AtkMap, DefMap } from './registry.jsx';
import GenLibrary from './gen/Library.jsx';
import GenDefLibrary from './gen/DefLibrary.jsx';
import { wire, texts } from '../dc/wire.js';
import { C, pressed } from './common.jsx';
import { layerData } from './maps.jsx';
import { MAP_LAYERS } from '../../../shared/mdmp.js';
import { coasOf } from '../data/answer.js';
import { coaLabel, defaultName, versionsOf, readDraft, dropDraft } from './overlay/doc.js';
import { copyOf as copyShapes, Thumb, importLabel } from './overlay/ImportPanel.jsx';
import { api, when } from '../data/api.js';
import { LAYER_COLOR, TAB_NAME } from '../map/layers.js';

const TC = { '적 방책': ['#F2F4F6', '#A51926'], '기동': ['#F2F4F6', '#194AA6'], '전투편성': ['#F2F4F6', '#027648'], '정보': ['#F2F4F6', '#4B2E73'], '화력': ['#F2F4F6', '#7A2E00'], '방호': ['#F2F4F6', '#4A2E15'], '지속지원': ['#F2F4F6', '#025A37'], '지휘통제': ['#F2F4F6', '#333D4B'], '합성': ['#F2F4F6', '#191F28'] };
const KINDS = ['enemy', 'friendly', 'org', 'intel', 'fire', 'obstacle', 'sustain', 'c2'];
const SHOW = { enemy: 'se', friendly: 'sf', fire: 'sfi', obstacle: 'so', intel: 'si', sustain: 'ss', c2: 'sc' };
const PROP = { enemy: 'showEnemy', friendly: 'showFriendly', fire: 'showFire', obstacle: 'showObstacle', intel: 'showIntel', sustain: 'showSustain', c2: 'showC2' };
const typeName = (k) => (k === 'org' ? '전투편성' : TAB_NAME[k]);
const coaOrder = (coas) => (a, b) => (a === 'common' ? -1 : b === 'common' ? 1 : coas.indexOf(a) - coas.indexOf(b) || String(a).localeCompare(String(b)));

// all cards of an answer
function buildCards(sub) {
  const coas = coasOf(sub);
  const ord = coaOrder(coas);
  const cards = [];
  for (const k of KINDS) {
    if (k === 'org') {
      const per = {};
      for (const o of sub.orgs || []) { const c = String(o.coa); if (!per[c] || o.version > per[c].version || (o.version === per[c].version && o.id > per[c].id)) per[c] = o; }
      const cs = Object.keys(per).sort(ord);
      if (!cs.length) cards.push({ key: 'org:none', kind: 'org', coa: coas[0] || '1', missing: true, name: `전투편성 (${coaLabel(coas[0] || '1')})`, meta: `${coaLabel(coas[0] || '1')} · 미작성` });
      for (const c of cs) { const o = per[c]; cards.push({ key: `org:${c}`, kind: 'org', coa: c, o, name: `전투편성 (${coaLabel(c)})`, meta: `${coaLabel(c)} · v${o.version} · 부대 ${(o.units || []).length}` }); }
      continue;
    }
    // 적 방책 (최유력): 학생이 그린 한 장 (모든 방책 공통) — 다른 층과 같은 카드 (사용자 2026-11-12, 시안)
    const cset = new Set((sub.overlays || []).filter((o) => o.layer === k).map((o) => String(o.coa)));
    for (const c of ['common', ...coas]) if (readDraft(sub.id, k, c)) cset.add(c);
    const cs = [...cset].sort(ord);
    if (!cs.length) { const c = coas[0] || '1'; cards.push({ key: `${k}:none`, kind: k, coa: c, missing: true, name: defaultName(k, c), meta: `${coaLabel(c)} · 미작성` }); continue; }
    for (const c of cs) {
      const o = versionsOf(sub.overlays, k, c)[0];
      const d = readDraft(sub.id, k, c);
      const geo = o && o.format === 'geo';
      const meta = o ? `${coaLabel(c)} · v${o.version}${o.auto ? ' 자동' : ''} · 객체 ${(geo ? o.shapes : o.strokes || []).length}${geo ? '' : ' · 이전 형식'}${d ? ' · 서버 저장 대기' : ''}` : `${coaLabel(c)} · 미작성 · 단말 임시 저장`;
      cards.push({ key: `${k}:${c}`, kind: k, coa: c, o, missing: !o, name: (o && o.name) || defaultName(k, c), meta, doc: geo ? { shapes: o.shapes || [], layers: o.layers || [], coa: c, version: o.version } : null });
    }
  }
  for (const c of coas) {
    const data = layerData(sub.overlays, c);
    const n = Object.keys(data).length;
    cards.push({ key: `comp:${c}`, kind: 'comp', coa: c, name: `합성 · ${coaLabel(c)} 전체`, meta: `도/서식 ${n}종 · 보기 전용`, data });
  }
  return cards;
}
const mapData = (c) => (c.kind === 'comp' ? c.data : c.kind === 'org' || c.given || !c.doc ? {} : { [c.kind]: c.doc });
const showProps = (c) => Object.fromEntries(MAP_LAYERS.map((k) => [PROP[k], c.kind === 'comp' ? true : c.kind === k]));

const btn = { height: 44, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 13, color: C.ink };
const btnDark = { ...btn, border: 'none', background: C.green, color: '#FFFFFF', fontWeight: 600 };
const chip = (on) => ({ height: 44, padding: '0 14px', borderRadius: 999, fontSize: 13, border: `1.5px solid ${on ? '#191F28' : C.input}`, background: on ? '#191F28' : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, fontWeight: on ? 700 : 500 });
const Modal = ({ title, onClose, children, width = 640 }) => (
  <div role="dialog" aria-label={title} onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
    <div onClick={(e) => e.stopPropagation()} style={{ width, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', background: '#FFFFFF', borderRadius: 16, border: `1px solid ${C.line}`, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", color: C.ink }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 17, flex: 1 }}>{title}</h2>
        <button aria-label="닫기" style={btn} onClick={onClose}>닫기</button>
      </div>
      {children}
    </div>
  </div>
);

// a saved version copied to another 연결 방책 (as a fixed version)
const copyOf = (o, from, to) => ({ layer: o.layer, coa: to, name: o.name ? o.name.replace(coaLabel(from), coaLabel(to)) : '', ...(o.format === 'geo' ? { format: 'geo', shapes: o.shapes, layers: o.layers } : { strokes: o.strokes }) });
async function duplicate(self, c, to) {
  const { store, sub } = self.context;
  self.setState({ busy: c.key });
  try {
    let note;
    if (c.kind === 'org') { const o = await store.saveOrg({ coa: to, units: c.o.units }); note = `${coaLabel(to)} v${o.version}로 복제됨`; }
    else if (c.kind === 'comp') {
      const src = MAP_LAYERS.filter((k) => k !== 'enemy').map((k) => versionsOf(sub.overlays, k, c.coa)[0]).filter(Boolean);
      if (!src.length) note = `${coaLabel(c.coa)}에만 속한 도/서식이 없습니다.`;
      else { for (const o of src) await store.saveOverlay(copyOf(o, c.coa, to)); note = `도/서식 ${src.length}종 ${coaLabel(to)}로 복제됨`; }
    } else {
      const o = await store.saveOverlay(copyOf(c.o, c.coa, to));
      note = `${coaLabel(to)} v${o.version}로 복제됨`;
    }
    self.setState({ busy: null, dup: null, note: { key: c.key, text: note } });
  } catch (e) { self.setState({ busy: null, note: { key: c.key, text: `복제하지 못했습니다. ${e.message}` } }); }
}

async function removeSheet(self, c) {
  const what = c.kind === 'org' ? `${coaLabel(c.coa)} 전투편성` : c.name;
  if (!(await ask(`${what}
모든 버전을 지웁니다. 되돌릴 수 없습니다.`, { ok: '삭제', danger: true }))) return;
  self.setState({ busy: c.key, note: null });
  try { await self.context.store.deleteSheet({ layer: c.kind === 'org' ? 'org' : c.kind, coa: c.coa }); self.setState({ busy: null, dup: null, note: null }); }
  catch (e) { self.setState({ busy: null, note: { key: c.key, text: `지우지 못했습니다. ${e.message}` } }); }
}

function libraryOf(Gen, def) {
  const MapC = def ? DefMap : AtkMap;
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { sub, readOnly: ro, nav } = ctx;
    const s = self.state;
    const coas = coasOf(sub);
    const all = buildCards(sub);
    const saved = all.filter((c) => c.kind !== 'comp' && !c.missing).length;
    const missing = KINDS.filter((k) => k !== 'enemy' && all.every((c) => c.kind !== k || c.missing)).length;
    const hrefOf = (c) => (c.given ? 'Overlay.dc.html?layer=enemy' : c.kind === 'org' ? `TaskOrg.dc.html?coa=${c.coa}` : c.kind === 'comp' ? `COA.dc.html?coa=${c.coa}` : `Overlay.dc.html?layer=${c.kind}&coa=${c.coa}`);
    const targets = (c) => (c.kind === 'org' ? coas : c.kind === 'comp' ? coas.filter((x) => x !== c.coa) : ['common', ...coas]);

    // + 새 도/서식
    const nw = s.nw;
    const nwCoas = nw ? (nw.kind === 'org' ? coas : ['common', ...coas]) : [];
    const nwHave = nw && nw.coa && (nw.kind === 'org' ? (sub.orgs || []).filter((o) => String(o.coa) === nw.coa).length : versionsOf(sub.overlays, nw.kind, nw.coa).length);
    const newModal = nw && (
      <Modal title="새 도/서식" onClose={() => self.setState({ nw: null })}>
        <div style={{ fontSize: 13, color: C.sub }}>유형</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {KINDS.filter((k) => k !== 'enemy').map((k) => <button key={k} style={chip(nw.kind === k)} aria-pressed={nw.kind === k} onClick={() => self.setState({ nw: { kind: k, coa: k === 'org' && nw.coa === 'common' ? null : nw.coa } })}>{typeName(k)}</button>)}
        </div>
        <div style={{ fontSize: 13, color: C.sub }}>연결 방책</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {nwCoas.map((c) => <button key={c} style={chip(nw.coa === c)} aria-pressed={nw.coa === c} onClick={() => self.setState({ nw: { ...nw, coa: c } })}>{coaLabel(c)}</button>)}
        </div>
        <div style={{ fontSize: 13, color: nwHave ? C.warn : C.sub, minHeight: 20 }}>
          {!nw.kind || !nw.coa ? '' : nwHave ? `저장된 ${typeName(nw.kind)}에 이어서 작성` : ''}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button style={btn} onClick={() => self.setState({ nw: null })}>취소</button>
          <button style={{ ...btnDark, opacity: nw.kind && nw.coa ? 1 : 0.45 }} disabled={!nw.kind || !nw.coa}
            onClick={() => (nw.kind === 'org' ? nav('TaskOrg', { coa: nw.coa }) : nav('Overlay', { layer: nw.kind, coa: nw.coa }))}>편집기 열기</button>
        </div>
      </Modal>
    );
    const vc = s.view && all.find((c) => c.key === s.view);
    const viewModal = vc && (
      <Modal title={vc.name} width={780} onClose={() => self.setState({ view: null })}>
        <div style={{ fontSize: 13, color: C.sub }}>{vc.meta}{vc.o && vc.o.createdAt ? ` · ${when(vc.o.createdAt)} 저장` : ''}</div>
        <div style={{ position: 'relative', height: 600, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}>
          {vc.kind === 'org'
            ? <div style={{ padding: 12, fontSize: 14, lineHeight: 1.8 }}>{(vc.o?.units || []).map((u, i) => <div key={i}>{Array.isArray(u) ? u.filter(Boolean).slice(0, 3).join(' · ') : [u.name, u.role, u.rel, u.mission].filter(Boolean).join(' · ')}</div>)}</div>
            : <MapC data={mapData(vc)} {...showProps(vc)} />}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <a href={hrefOf(vc)} style={{ ...btnDark, display: 'flex', alignItems: 'center', textDecoration: 'none', padding: '0 20px' }}>편집</a>
        </div>
      </Modal>
    );

    // ── 목록 (교관 2026-10-29 「보관함 UI/UX 이상 · 편집 안 먹힘」): 시안의 카드 격자 대신 방책별 묶음 — 줄마다 썸네일 · 이름 · 상태 · 「열기」 (링크가 아니라 단추로
    //    바로 이동) · 「복제 ▾」 (복제할 방책 고르기). 맨 위 적 상황 (교관 제공) · 맨 아래 공통
    const openCard = (c) => (c.given ? nav('Overlay', { layer: 'enemy' }) : c.kind === 'org' ? nav('TaskOrg', { coa: c.coa }) : c.kind === 'comp' ? nav('COA', { coa: c.coa }) : nav('Overlay', { layer: c.kind, coa: c.coa }));
    const ORDER = ['enemy', 'org', 'friendly', 'intel', 'fire', 'obstacle', 'sustain', 'c2']; // 학생이 그린 적 방책 (공통) 도 — 교관 제공 적 상황 카드는 맨 위 따로
    const groups = [...coas.map((c) => ({ coa: c, label: coaLabel(c) })), { coa: 'common', label: '공통' }];
    // 저장한 것만 (미작성 줄을 방책마다 7개씩 늘어놓지 않는다 — 교관 2026-10-29 「보관함 계속 이상함」); 새로 만들기는 「+ 새 도/서식」 하나
    const rowsOf = (coa) => ORDER.map((k) => all.find((c) => c.kind === k && String(c.coa) === String(coa) && !c.missing)).filter(Boolean);
    const nSaved = all.filter((c) => c.kind !== 'comp' && !c.given && !c.missing).length;
    const enemyCard = all.find((c) => c.given);
    const row = (c) => (
      <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', borderRadius: 10, background: c.missing ? '#F9FAFB' : '#FFFFFF', border: `1px solid ${c.missing ? '#E5E8EB' : C.line}` }}>
        <div role="button" aria-label={`${c.name} 크게 보기`} onClick={() => !c.missing && self.setState({ view: c.key })} style={{ flex: 'none', width: 96, height: 64, borderRadius: 8, overflow: 'hidden', border: '1px solid #F2F4F6', position: 'relative', background: '#F2F4F6', cursor: c.missing ? 'default' : 'pointer' }}>
          {c.kind === 'org'
            ? <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: C.sub }}>{c.missing ? '' : `부대 ${(c.o?.units || []).length}`}</div>
            : !c.missing && <MapC data={mapData(c)} still hq={!!c.given} {...showProps(c)} />}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <b style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: c.missing ? C.sub : C.ink }}>{c.name}</b>
          <span style={{ fontSize: 12, color: c.missing ? '#E45600' : C.sub }}>{c.meta}</span>
        </div>
        <button type="button" onClick={() => openCard(c)} disabled={ro && c.missing} style={{ ...btn, height: 44, padding: '0 14px', opacity: ro && c.missing ? 0.45 : 1 }}>{c.given ? '보기' : c.missing ? '작성' : '열기'}</button>
        {!c.given && !c.missing && !ro && <button type="button" onClick={() => self.setState({ dup: s.dup === c.key ? null : c.key, note: null })} aria-expanded={s.dup === c.key} style={{ ...btn, height: 44 }}>복제 ▾</button>}
      </div>
    );
    const dupBox = (c) => (s.dup === c.key ? (
      <div key={c.key + ':dup'} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: '2px 10px 6px 118px', fontSize: 12, color: C.sub }}>
        <span>복제할 방책</span>
        {targets(c).map((to) => <button key={to} type="button" disabled={!!s.busy} onClick={() => duplicate(self, c, to)} style={{ ...btn, height: 36, padding: '0 10px' }}>{coaLabel(to)}</button>)}
        {s.busy === c.key && <span>복제 중…</span>}
      </div>
    ) : null);
    const noteOf = (c) => (s.note && s.note.key === c.key ? <div key={c.key + ':note'} role="status" style={{ fontSize: 12, color: /못했/.test(s.note.text) ? C.red : C.green, padding: '0 10px 6px 118px' }}>{s.note.text}</div> : null);
    // ── 내 방책도 가져오기 (편집기 레일에 있던 「가져오기」 — 교관 2026-10-30 「툴 안에 있어야 하는가의 문제」): 내 계정이 그린 같은 종류의 투명도
    //    (이 과제의 다른 방책 · 다른 과제) 를 골라 이 과제의 방책에 「넣기」 (덧붙임) / 「바꾸기」 (갈아 끼움) — 새 버전으로 저장되고, 편집기에서 이어 그린다
    if (!ro && !s.imports && !s.importsErr && !self._importsReq) { self._importsReq = true; api.get('/me/overlays').then((rr) => self.setState({ imports: rr })).catch((e) => self.setState({ importsErr: e.message })); }
    const SHEETS = MAP_LAYERS.filter((k) => k !== 'enemy');
    const ikind = SHEETS.includes(s.ikind) ? s.ikind : 'friendly';
    const itarget = coas.includes(s.itarget) ? s.itarget : (coas.includes(String(ctx.params?.coa)) ? String(ctx.params.coa) : coas[0]);
    const isSelf = (o) => o.submissionId === sub.id && String(o.coa) === itarget && o.layer === ikind;
    const irows = (s.imports || []).filter((o) => o.layer === ikind && !isSelf(o));
    const importOne = async (o, replace) => {
      if (ro || s.busy) return;
      self.setState({ busy: 'import:' + o.id, inote: null });
      try {
        const latest = versionsOf(sub.overlays, ikind, itarget)[0];
        const base = latest && latest.format === 'geo' ? { shapes: latest.shapes || [], layers: latest.layers || [] } : { shapes: [], layers: [] };
        const { shapes, layers } = copyShapes(o, o.submissionId === sub.id && String(o.coa) === itarget);
        const next = replace ? { shapes, layers } : { shapes: [...base.shapes, ...shapes], layers: [...base.layers, ...layers] };
        const saved = await ctx.store.saveOverlay({ layer: ikind, coa: itarget, name: (latest && latest.name) || defaultName(ikind, itarget), format: 'geo', shapes: next.shapes, layers: next.layers, auto: false });
        dropDraft(sub.id, ikind, itarget);
        self.setState({ busy: null, inote: `${coaLabel(itarget)} ${TAB_NAME[ikind]} v${saved.version}에 ${replace ? '바꿔 넣음' : '넣음'}` });
      } catch (e) { self.setState({ busy: null, inote: `넣지 못했습니다. ${e.message}` }); }
    };
    const ichip = (on) => ({ ...btn, height: 36, padding: '0 10px', background: on ? '#191F28' : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, border: `1px solid ${on ? '#191F28' : C.input}`, fontWeight: on ? 700 : 500 });
    const importBlock = !ro && (
      <div key="lib-import" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '10px 10px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15 }}>내 방책도 가져오기</b>

        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12, color: C.sub }}>
          <span>투명도</span>{SHEETS.map((k) => <button key={k} type="button" aria-pressed={ikind === k} onClick={() => self.setState({ ikind: k, inote: null })} style={ichip(ikind === k)}>{TAB_NAME[k]}{s.imports ? ` ${s.imports.filter((o) => o.layer === k).length}` : ''}</button>)}
          <span role="group" aria-label="넣을 방책" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginLeft: 8 }}><span>넣을 방책</span>{coas.map((c) => <button key={c} type="button" aria-pressed={itarget === c} onClick={() => self.setState({ itarget: c, inote: null })} style={ichip(itarget === c)}>{coaLabel(c)}</button>)}</span>{/* 한 묶음으로 줄바꿈 — 세로 화면에서 「방책 3」 만 다음 줄로 떨어졌다 */}
        </div>
        {s.importsErr && <div style={{ fontSize: 12, color: C.red }}>{s.importsErr}</div>}
        {!s.imports && !s.importsErr && <div style={{ fontSize: 12, color: C.sub }}>불러오는 중…</div>}
        {s.imports && !irows.length && <div style={{ fontSize: 12, color: C.sub, padding: '4px 2px' }}>가져올 {TAB_NAME[ikind]} 투명도 없음</div>}
        {irows.map((o) => (
          <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', borderRadius: 10, border: `1px solid ${C.line}` }}>
            <Thumb shapes={o.shapes} layers={o.layers} color={LAYER_COLOR[o.layer] || '#191F28'} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <b style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.taskCode} · {coaLabel(o.coa)} {TAB_NAME[o.layer]}{o.submissionId === sub.id ? ' · 이 과제' : ''}</b>
              <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.taskTitle} · 객체 {(o.shapes || []).length} · {when(o.createdAt)}</span>
            </div>
            <button type="button" disabled={!!s.busy} onClick={() => importOne(o, false)} style={{ ...btn, height: 44, padding: '0 12px', opacity: s.busy ? 0.5 : 1 }}>{coaLabel(itarget)}에 넣기</button>
            <button type="button" disabled={!!s.busy} onClick={() => importOne(o, true)} style={{ ...btn, height: 44, padding: '0 12px', opacity: s.busy ? 0.5 : 1 }}>바꾸기</button>
          </div>
        ))}
        {s.inote && <div role="status" style={{ fontSize: 12, color: /못했/.test(s.inote) ? C.red : C.green }}>{s.inote}</div>}
      </div>
    );
    // 거르기 (원본 「전체 · 적 방책 · 기동 · 전투편성 · 정보 · 화력 · 방호 · 지속지원 · 지휘통제 · 합성」 — 사용자 2026-11-16 「원본 도/서식 보관함 보면 필터가 많은데」): 하나 고르기 회색 묶음
    const F = ['전체', '적 방책', '기동', '전투편성', '정보', '화력', '방호', '지속지원', '지휘통제', '합성'];
    const fsel = F.includes(s.f) ? s.f : '전체';
    const fit = (c) => fsel === '전체' || (c.kind === 'comp' ? '합성' : typeName(c.kind)) === fsel;
    const shown = all.filter((c) => !c.given && fit(c));
    const filterBar = (
      <div key="lib-filter" role="group" aria-label="도/서식 종류" style={{ alignSelf: 'flex-start', display: 'flex', flexWrap: 'wrap', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
        {F.map((n) => { const on = fsel === n; return <button key={n} type="button" aria-pressed={on} onClick={() => self.setState({ f: n })} style={{ height: 40, padding: '0 14px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{n}</button>; })}
      </div>
    );
    const list = (
      <div key="lib-list" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filterBar}
        {importBlock}
        {enemyCard && fit(enemyCard) && <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: 8 }}>{row(enemyCard)}</div>}
        {nSaved === 0 && <div style={{ padding: '18px 14px', borderRadius: 16, border: `1px dashed ${C.input}`, background: '#FFFFFF', fontSize: 14, color: C.sub, lineHeight: 1.6 }}>저장한 도/서식 없음</div>}
        {groups.map((g) => {
          const comp = all.find((c) => c.kind === 'comp' && String(c.coa) === String(g.coa));
          const rows = fsel === '합성' ? (comp ? [comp] : []) : rowsOf(g.coa).filter(fit);
          if (!rows.length) return null;
          return (
            <div key={g.coa} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '8px 8px 6px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 4px' }}>
                <b style={{ fontSize: 15 }}>{g.label}</b>
                <span style={{ fontSize: 12, color: C.sub }}>저장 {rows.length}종</span>
                {comp && <button type="button" onClick={() => self.setState({ view: comp.key })} style={{ ...btn, height: 36, marginLeft: 'auto' }}>전체 겹쳐 보기</button>}
              </div>
              {rows.map((c) => [row(c), dupBox(c), noteOf(c)])}
            </div>
          );
        })}
      </div>
    );

    return {
      cards: shown.map((c) => {
        const t = c.kind === 'comp' ? '합성' : typeName(c.kind);
        return { name: c.name, type: t, meta: c.meta, href: hrefOf(c), isMap: c.kind !== 'org', isOrg: c.kind === 'org', tagBg: TC[t][0], tagFg: TC[t][1], ...Object.fromEntries(MAP_LAYERS.map((k) => [SHOW[k], c.kind === 'comp' || c.kind === k])) };
      }),
      $t: texts({
        // 설명 · 상태 문장 없음 (모바일 검수 2026-10-30)
        '저장 7개 · 미작성 2개 · 단말 저장 후 교내망 동기화': '',
        '교관 제출 시 도/서식의 현재 버전이 고정됩니다.': ro ? '제출한 뒤에는 고칠 수 없습니다' : ''
      }),
      $el: (key, idx) => {
        const c = idx && shown[idx[0]];
        switch (key) {
          case 'section#10': return { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px', alignContent: 'start' } }; // 원본 카드 격자 (방책별 묶음 목록이었다)
          case 'div#8': return { hidden: true }; // 시안의 유형 칩 자리 — 거르기는 목록 위 회색 묶음 (filterBar)
          case 'div#4': return { hidden: true }; // 본문 제목 「도/서식 보관함 공격작전」 — 상단 바 제목 (Rail FrameTitle) 과 같은 말 (사용자 2026-11-12 「탑바 … 일관성있게」)
          case 'div#12': {
            if (!c) return undefined;
            const open = { onClick: () => self.setState({ view: c.key }), role: 'button', 'aria-label': `${c.name} 크게 보기`, title: '크게 보기' };
            if (c.kind === 'org') return { ...open, style: { height: '96px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #F2F4F6', position: 'relative', cursor: 'pointer', opacity: c.missing ? 0.45 : 1 } };
            return { ...open, style: { height: '96px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #F2F4F6', position: 'relative', cursor: 'pointer', opacity: c.missing ? 0.45 : 1 } };
          }
          case 'dc-import#13': return c ? { data: mapData(c), still: true, hq: !!c.given, ...showProps(c) } : undefined;
          // 편집 = 그 편집기로 바로 (링크 대신 — 「편집 안 먹힘」 2026-10-29) · 회색 동작 단추 (파랑은 「+ 새 도/서식」 하나)
          case 'a:편집': return c ? { onClick: (e) => { e.preventDefault(); if (!(ro && c.missing)) openCard(c); }, style: { flex: '1', height: '44px', boxSizing: 'border-box', borderRadius: '10px', background: '#F2F4F6', color: '#333D4B', fontSize: '13px', fontWeight: '600', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: ro && c.missing ? 0.45 : 1 } } : undefined;
          case 'button:복제': {
            if (!c) return undefined;
            const ok = !ro && !c.missing && !c.given && (c.kind !== 'comp' || targets(c).length > 0);
            return { onClick: () => ok && self.setState({ dup: s.dup === c.key ? null : c.key, note: null }), disabled: !ok, 'aria-expanded': s.dup === c.key, title: ro ? '제출한 답안은 복제할 수 없습니다' : c.missing ? '저장된 내용 없음' : undefined, style: { flex: '1', height: '44px', borderRadius: '10px', border: s.dup === c.key ? '1.5px solid #3182F6' : 'none', background: '#F2F4F6', color: '#333D4B', fontSize: '13px', fontWeight: '600', ...(ok ? {} : { opacity: 0.45 }) } };
          }
          case 'button:+ 새 도/서식': return { onClick: () => !ro && self.setState({ nw: { kind: null, coa: null } }), disabled: ro, style: { height: '48px', padding: '0 20px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '15px', fontWeight: '600', /* 이 화면의 주 버튼 하나 */ ...(ro ? { opacity: 0.45 } : {}) } };
          default: return undefined;
        }
      },
      $after: (key, idx) => {
        const c = idx && shown[idx[0]];
        if (key === 'div#8') return filterBar;
        if (key === 'section#10') return importBlock || null;
        if (key === 'button:복제' && c) {
          const ok = !ro && !c.missing && !c.given && c.kind !== 'comp';
          return <button type="button" disabled={!ok || !!s.busy} onClick={() => removeSheet(self, c)} title={ok ? undefined : c.kind === 'comp' ? '합성은 지울 수 없습니다' : undefined} style={{ flex: 1, height: 44, borderRadius: 10, border: 'none', background: '#F2F4F6', color: ok ? '#8A1420' : '#B0B8C1', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: ok ? 'pointer' : 'default' }}>삭제</button>;
        }
        if (key === 'div#24' && c) {
          const note = s.note && s.note.key === c.key ? <div role="status" style={{ fontSize: 12, color: /못했/.test(s.note.text) ? C.red : C.green, lineHeight: 1.4 }}>{s.note.text}</div> : null;
          if (s.dup !== c.key) return note;
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: `1px solid ${C.line}`, paddingTop: 6 }}>
              <span style={{ fontSize: 12, color: C.sub }}>{c.kind === 'comp' ? `${coaLabel(c.coa)}의 도/서식을 복제할 방책` : '복제할 연결 방책'}</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {targets(c).map((to) => <button key={to} disabled={!!s.busy} onClick={() => duplicate(self, c, to)} style={{ ...btn, padding: '0 10px', opacity: s.busy ? 0.5 : 1 }}>{coaLabel(to)}</button>)}
              </div>
              {s.busy === c.key && <span style={{ fontSize: 12, color: C.sub }}>복제 중…</span>}
              {note}
            </div>
          );
        }
        if (key === 'div#1') return <>{newModal}{viewModal}</>;
        return null;
      }
    };
  }, () => ({ dup: null, note: null, busy: null, nw: null, view: null, imports: null, importsErr: null, ikind: 'friendly', itarget: null, inote: null }));
}

register('Library', libraryOf(GenLibrary, false));
register('DefLibrary', libraryOf(GenDefLibrary, true));
