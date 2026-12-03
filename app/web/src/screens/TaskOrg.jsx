// 전투편성 편집기 (TaskOrg / DefTaskOrg) — 편집기 전체 화면 (단계 바 없음 · 꼬리줄의 「방책수립으로」 로 돌아간다)
//   편제 트리 (기본 · aetem BlueOrbatPanel / OrbatTree 처럼): the units of the latest saved version for the COA (?coa=,
//           default '1') — or the unsaved edits kept on this device (localStorage per answer · COA), or the prototype's
//           default organization when nothing is saved yet. 줄마다 연결선 (├ └) · ▶/▼ 접기 · 2525D 아군 부호 (제대 · 병과 ·
//           본부 → buildSidc, 안 적었으면 부대명에서 읽는다 — OrderDoc 의 전투편성표 칸과 같은 규칙) · 부대명 · 역할 · 편성
//           관계 · 병력. 줄을 누르면 고른다 (태블릿: 끌기 없음 — 교관 2026-10-29). 고른 줄 아래 단추: ＋ 예하 부대 · ＋ 같은 급 ·
//           ▲ ▼ (형제 순서) · ✕ 삭제 (예하는 한 단계 올라감) · 되돌리기 / 다시.
//   (편성도 상자 그림은 없다 — 교관 2026-10-29 「전투편성표 이게 뭐야」 · 좁은 칸에서 잘림; 편제 트리 하나)
//   부대 정보: 부대 부호 (제대 · 병과 · 본부) · 부대명 · 지휘관 · 병력 · 주요 장비 · 역할 · 상급 부대 · 편성 관계 · 지원 대상 부대 · 부여 임무
//   저장: 「방책 n 전투편성으로 저장」 → store.saveOrg({coa, units}) (sub.orgs — the 7단계 부록 전투편성표 reads it)
//   꼬리줄: 방책수립으로 · 방책도 편집기 (이 방책의 아군 방책도) · 도/서식 보관함 · 방책 n 전투편성으로 저장
// Unit: { id, name, role, rel, cmd, strength, mission, parent, support?, echelon?, branch?, hq?, x?, y? }
import { register } from './registry.jsx';
import GenTaskOrg from './gen/TaskOrg.jsx';
import GenDefTaskOrg from './gen/DefTaskOrg.jsx';
import { wire, texts } from '../dc/wire.js';
import { C, roText } from './common.jsx';
import { when } from '../data/api.js';
import { ECHS, BRS, ECH_NAME, BR_NAME, symOf, sidcOf, REL, ROLES, defaultUnits, isAtt, PERS, persTotal, sameUnits, latestOrg, readDraft, PALM, readPalm, isBelow } from './taskOrg/units.js';
import { Sym } from './taskOrg/Sym.jsx';
import { layout } from './taskOrg/layout.js';
import { engine } from './taskOrg/engine.js';
import { echelonOf } from '../../../shared/echelon.js';
import { TBTN, Tree } from './taskOrg/Tree.jsx';
// 방책도 편집기 (Overlay 편제 판) · 7단계 (Order 전투편성표) 가 여기서 가져간다
export { symOf, sidcOf, orgUnitsOf, treeRows } from './taskOrg/units.js';
export { Sym } from './taskOrg/Sym.jsx';

const CARD = { border: '1px solid #E5E8EB', borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, background: '#FFFFFF' };
const CARD_H = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, color: C.ink };
const LBL = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub, minWidth: 0 };
const RL = { ...LBL, flex: '1 1 120px' }; // a label in a row (flex-basis is width there, not height)
const INP = { height: 42, boxSizing: 'border-box', padding: '0 10px', border: '1px solid #D1D6DB', borderRadius: 10, fontSize: 14, color: '#191F28', background: '#FFFFFF', fontFamily: 'inherit', minWidth: 0, width: '100%' };

const BTN = { height: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: '13px' };

function orgOf(Gen, def) {
  const W = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student' || !self.state.units) return {};
    const { sub, store, readOnly } = ctx;
    const coa = String(ctx.params?.coa || '1');
    const s = self.state;
    const E = (self._eng ||= engine(self));
    const saved = latestOrg(sub.orgs, coa);
    const units = s.units;
    // 작전 부대 (중대 · 보병대대(증강) · 연대) — 기본 편성 · 예시 글자 · 새 부대의 제대가 따른다 (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야」)
    const unit = ctx.task?.unit;
    self._info = { sid: sub.id, coa, saved, readOnly, def, unit };
    const L = layout(units);
    const vh = Math.round(Math.min(420, Math.max(160, L.contentH)));
    L.vh = vh;
    self._lay = L;
    const selId = units.some((u) => u.id === s.selId) ? s.selId : units[0]?.id || null;
    self._selId = selId;
    const cur = units.find((u) => u.id === selId) || null;
    const dirty = !saved || !sameUnits(units, saved.units);
    const isDefault = !saved && sameUnits(units, defaultUnits(unit, def));
    const auto = !L.free;
    const sw = { snap: auto, palm: s.palm };
    const sBg = {}, sBd = {}, sText = {};
    Object.keys(sw).forEach((k) => { sBg[k] = sw[k] ? '#E8F3FF' : '#FFFFFF'; sBd[k] = sw[k] ? '#3182F6' : '#D1D6DB'; sText[k] = sw[k] ? '켬' : '끔'; });
    const roles = ROLES[def ? 'def' : 'atk'];
    const roleList = cur && cur.role && !roles.includes(cur.role) ? [...roles, cur.role] : roles;
    const coas = (() => { const c = sub.steps?.coa?.coas; const l = Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; return l.includes(coa) ? l : [...l, coa]; })();
    const hint = readOnly ? roText(ctx) : ''; // 조작 안내 문장 없음 (모바일 검수 2026-10-30)
    const canUndo = !readOnly && E.past.length > 0, canRedo = !readOnly && E.future.length > 0;
    const sy = cur ? symOf(cur, unit) : null;
    const setSym = (k, val) => cur && E.commit(units.map((u) => (u.id === cur.id ? { ...u, ...symOf(u, unit), [k]: val } : u)), null, { selId: cur.id });
    const parentOpts = cur ? units.filter((u) => u.id !== cur.id && !isBelow(units, u.id, cur.id)) : [];
    const sibs = cur ? units.filter((u) => (u.parent || null) === (cur.parent || null)) : [], si = cur ? sibs.indexOf(cur) : -1;
    const sel = { height: 44, boxSizing: 'border-box', padding: '0 8px', border: '1px solid #D1D6DB', borderRadius: 10, fontSize: 14, color: '#191F28', background: '#FFFFFF', minWidth: 0, flex: '1 1 120px' };
    const canSave = !readOnly && !s.saving;
    const close = () => (ctx.params?.back === 'Overlay' ? ctx.nav('Overlay', { coa, layer: ctx.params.layer || 'friendly', back: ['COA', 'Wargame'].includes(ctx.params.oback) ? ctx.params.oback : 'COA' }) : ctx.nav(['COA', 'Wargame', 'Decision', 'Approve'].includes(ctx.params?.back) ? ctx.params.back : 'COA', { coa })); // 연 단계로 (지도 칸 머리줄의 「전투편성표」)
    // ✕ 닫기 → 자동 저장 버전을 이 방책의 전투편성으로 고정하고 3단계로 (저장 단추 없음 — 도/서식 편집기와 같은 규칙, 교관 2026-10-29 「닫기 버튼 위치 통일성」)
    const closeNow = async () => { if (canSave) { self.setState({ saving: true }); await E.autoSave(true); self.setState({ saving: false }); } close(); };
    const save = closeNow;
    const status = readOnly ? roText(ctx) : s.saving || E.saving ? '저장 중…' : !saved && isDefault ? '기본 편성' : dirty ? '저장 대기' : `자동 저장됨 ${when(saved.createdAt)}`;
    // 창의 머리줄 (과제 상단 바 · 도/서식 편집기와 같은 규칙): 제목 왼쪽 · 상태 · ✕ 닫기 오른쪽
    const bar = (
      <div key="bar" className="ed-bar">
        <div className="ed-bar-ti"><b>방책 {coa} 전투편성</b></div>
        <span className="ed-bar-sp" />
        <span className="ed-bar-st">부대 {units.length} · {status}</span>
        <button type="button" className="ed-bar-x" onClick={closeNow} aria-label="닫기 · 방책수립으로"><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </div>
    );
    const noop = () => {};

    return {
      chipText: s.saving ? '저장 중…' : !dirty ? `저장됨 v${saved.version}` : isDefault ? '기본 편성 · 저장 안 됨' : '수정됨 · 저장 안 됨',
      chipBg: dirty ? '#FFE0B0' : '#DFF5EA',
      chipFg: dirty ? '#C24700' : '#027648',
      modeHint: s.msg || hint || v.modeHint,
      snap: auto, sBg, sBd, sText,
      toggleSnap: readOnly ? noop : E.toggleAuto,
      togglePalm: () => { const p = !s.palm; try { localStorage.setItem(PALM, p ? 'on' : 'off'); } catch { /* ignore */ } self.setState({ palm: p }); E.msg(p ? '손바닥 방지 켬' : '손바닥 방지 끔'); },
      zoomIn: () => E.zoomTo(s.zoom + 0.1),
      zoomOut: () => E.zoomTo(s.zoom - 0.1),
      fit: E.fit,
      zoomText: s.zoom.toFixed(1),
      ...(readOnly ? { setBox: noop, setLink: noop, setWrite: noop, setMove: noop, setErase: noop } : {}),
      sel: { name: '부대 편집' },
      save,
      $t: texts({
        ' 정보': '',
        '전투편성 (방책 1)': `방책 ${coa} 전투편성`,
        '부대명 (펜으로 쓰기)': '부대명',
        '새 버전으로 저장': s.saving ? '저장 중…' : `방책 ${coa} 전투편성으로 저장`,
        '방책수립으로': '닫기'
      }),
      $el: (key, idx) => {
        switch (key) {
          // 펜 도구 없음 (태블릿: 끌기 · 그리기 대신 트리 단추) · 확대 줄은 편성도 보기에서만
          case 'section:펜 도구': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#30': return { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 확대 · 축소 줄 — 숨김 (위 주석: 편성도 보기에서만)
          case 'footer#67': return { style: { display: 'none' }, 'aria-hidden': true }; // 꼬리줄 없음 — 닫기는 머리줄, 저장은 자동
          case 'section:편성도': return { className: 'to-tree' };
          case 'section:부대 정보': return { className: 'to-info' };
          case 'div#4': return { className: 'to-head', style: { display: 'none' }, 'aria-hidden': true }; // 시안의 제목 줄 — 머리줄 (bar) 로
          case 'h2#55': case 'div#56': case 'div#62': case 'label#66': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#33': return { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 편성도 확대 · 상급부대 표시 줄 — 숨김: 트리 편집에서는 쓰지 않는다
          case 'button:새 버전으로 저장': return { disabled: !canSave, style: { height: '48px', padding: '0 22px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '600', opacity: canSave || s.saving ? 1 : 0.5 }, title: readOnly ? '제출한 답안은 저장할 수 없습니다' : !dirty ? '바뀐 내용 없음' : undefined };
          default: return undefined;
        }
      },
      $after: (key) => {
        switch (key) {
          case 'dc-import#2': return bar; // 머리줄 (단계 바 자리)
          // 꼬리줄: 방책도 편집기 (이 방책의 아군 방책도) · 도/서식 보관함 — 편집기끼리 오간다 (Overlay 와 짝)
          // 꼬리줄에 다른 편집기 · 보관함 단추 없음 — 3단계에서 열렸다 닫히는 창 (교관 2026-10-29)
          // 방책 선택 (header, beside the title)
          case 'div#5': return null;
          // 방책 목록 없음 — 전투편성은 방책도처럼 그 방책 것 하나만 연다 (교관 2026-10-30 「방책도는 방책별로 그리면서 왜 전투편성은 방책 모두를 하지 · 일관성 없음」)
          case 'div#4': return null;
          // 편제 트리 머리줄: 제목 · 부대 수 · 되돌리기 · 다시 · 안내 (알림)
          case 'div#30': return (
            <div key="head" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <style>{'@media (orientation: landscape) and (min-width: 1100px) { .screen.scr-TaskOrg main, .screen.scr-DefTaskOrg main { grid-template-columns: minmax(0, 1fr) minmax(420px, 48%) !important; } }'}</style>
              <span style={{ fontSize: 15, fontWeight: 700, marginRight: 4 }}>편제 트리 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>부대 {units.length}{(() => { const t = units.map(persTotal).filter((x) => x != null); return t.length ? ` · 인원 ${t.reduce((a, x) => a + x, 0)}` : ''; })()}</span></span>
              {!readOnly && <button type="button" onClick={E.undo} disabled={!canUndo} style={{ ...BTN, color: '#191F28', opacity: canUndo ? 1 : 0.45 }}>되돌리기</button>}
              {!readOnly && <button type="button" onClick={E.redo} disabled={!canRedo} style={{ ...BTN, color: '#191F28', opacity: canRedo ? 1 : 0.45 }}>다시</button>}
              <span role="status" style={{ flex: '1 1 240px', fontSize: 12, color: s.msg ? '#C24700' : '#4E5968', lineHeight: 1.4 }}>{s.msg || hint}</span>
            </div>
          );
          case 'div#33': return <Tree key="tree" self={self} units={units} selId={selId} collapsed={s.collapsed || []} />;
          // 부대 편집 (aetem 편제 관리 오른쪽 칸): 단추 줄 · 부대 정보 (부호 · SIDC · 제대 · 병과 · 부대명 · 지휘소 · 상급 부대) · 편성 · 인원
          case 'h2#55': {
            const setP = (k, val) => cur && E.setField(cur.id, 'pers', { ...(cur.pers || {}), [k]: val });
            const tot = cur ? persTotal(cur) : null;
            const kidsTot = cur ? units.filter((u) => u.parent === cur.id).map(persTotal).filter((x) => x != null) : [];
            const pbtn = (label, on, fn, dis) => <button key={label} type="button" disabled={dis} aria-pressed={on} onClick={fn} style={{ ...TBTN(dis), height: 38, background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', border: `1px solid ${on ? '#3182F6' : '#D1D6DB'}` }}>{label}</button>;
            return [<h2 key="hd" style={{ margin: 0, fontSize: 16 }}>부대 편집</h2>, ...(!cur ? [<div key="empty" style={{ padding: 20, textAlign: 'center', fontSize: 13, color: C.sub }}>부대 미선택</div>] : [
              !readOnly && <div key="act" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {pbtn('＋ 예하 부대', false, () => E.addUnit(cur.id, true), false)}
                {pbtn('＋ 같은 급 부대', false, () => E.addUnit(cur.id, false), false)}
                <button type="button" aria-label="위로" disabled={si <= 0} onClick={() => E.moveSib(cur.id, -1)} style={{ ...TBTN(si <= 0), height: 38, width: 42, padding: 0 }}>▲</button>
                <button type="button" aria-label="아래로" disabled={si < 0 || si >= sibs.length - 1} onClick={() => E.moveSib(cur.id, 1)} style={{ ...TBTN(si < 0 || si >= sibs.length - 1), height: 38, width: 42, padding: 0 }}>▼</button>
              </div>,
              <div key="info" style={CARD}>
                <div style={CARD_H}><span>부대 정보</span></div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Sym sidc={sidcOf(cur, unit)} size={44} />
                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cur.name || '부대명 없음'}</span>
                    <span style={{ fontSize: 12, color: C.sub }}>{['아', ECH_NAME[sy.echelon] || sy.echelon, BR_NAME[sy.branch] || sy.branch, sy.hq ? '지휘소' : null].filter(Boolean).join(' · ')}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <label style={RL}>제대
                    <select value={sy.echelon} disabled={readOnly} onChange={(e) => setSym('echelon', e.target.value)} style={INP}>
                      {ECHS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                      {!ECH_NAME[sy.echelon] && <option value={sy.echelon}>{sy.echelon}</option>}
                    </select>
                  </label>
                  <label style={RL}>병과
                    <select value={sy.branch} disabled={readOnly} onChange={(e) => setSym('branch', e.target.value)} style={INP}>
                      {BRS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                      {!BR_NAME[sy.branch] && <option value={sy.branch}>{sy.branch}</option>}
                    </select>
                  </label>
                </div>
                <label style={LBL}>부대명
                  <input ref={E.nameRef} aria-label="부대명" value={cur.name || ''} readOnly={readOnly} placeholder={`예: 1${echelonOf(unit).sub}`} onChange={(e) => { if (!readOnly) E.setField(cur.id, 'name', e.target.value); }} style={INP} />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div style={{ ...LBL, flex: '0 0 auto' }}>지휘소
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, height: 42, fontSize: 14, color: C.ink }}><input type="checkbox" checked={!!sy.hq} disabled={readOnly} onChange={(e) => setSym('hq', e.target.checked)} style={{ width: 20, height: 20 }} />본부</label>
                  </div>
                  <label style={RL}>상급 부대
                    <select aria-label="상급 부대" value={cur.parent || ''} disabled={readOnly} onChange={(e) => E.setParent(cur.id, e.target.value || null)} style={INP}>
                      <option value="">최상급</option>
                      {parentOpts.map((u) => <option key={u.id} value={u.id}>{u.name || '부대명 없음'}</option>)}
                    </select>
                  </label>
                </div>
              </div>,
              <div key="org" style={CARD}>
                <div style={CARD_H}><span>편성</span></div>
                <div style={{ ...LBL, flex: 'none' }}>역할
                  <div role="group" aria-label="역할" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {roleList.map((r) => pbtn(r, cur.role === r, () => { if (cur.role !== r) E.commit(units.map((u) => (u.id === cur.id ? { ...u, role: r } : u))); }, readOnly))}
                  </div>
                </div>
                <div style={{ ...LBL, flex: 'none' }}>편성 관계
                  <div role="group" aria-label="편성 관계" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {REL.map((n) => pbtn(n, (cur.rel || '편성') === n, () => { if (cur.rel !== n) E.commit(units.map((u) => (u.id === cur.id ? { ...u, rel: n } : u))); }, readOnly))}
                  </div>
                </div>
                {isAtt(cur) && <label style={LBL}>지원 대상 부대
                  <select value={cur.support || ''} disabled={readOnly} onChange={(e) => E.commit(units.map((u) => (u.id === cur.id ? { ...u, support: e.target.value } : u)))} style={INP}>
                    <option value="">없음</option>
                    {units.filter((u) => u.id !== cur.id).map((u) => <option key={u.id} value={u.id}>{u.name || '부대명 없음'}</option>)}
                  </select>
                </label>}
                <label style={LBL}>지휘관<input value={cur.cmd || ''} readOnly={readOnly} placeholder="계급 · 성명" onChange={(e) => E.setField(cur.id, 'cmd', e.target.value)} style={INP} /></label>
                <label style={LBL}>부여 임무 · 비고<textarea value={cur.mission || ''} readOnly={readOnly} placeholder={def ? '예: BP 1 · 접근로 A 차단' : '예: 주공 · 목표 1 확보'} onChange={(e) => E.setField(cur.id, 'mission', e.target.value)} style={{ ...INP, height: 72, padding: '8px 10px', resize: 'vertical' }} /></label>
              </div>,
              <div key="pers" style={CARD}>
                <div style={CARD_H}><span>인원</span></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {PERS.map(([k, n]) => <label key={k} style={RL}>{n}<input type="number" min={0} step={1} inputMode="numeric" value={cur.pers?.[k] ?? ''} readOnly={readOnly} onChange={(e) => setP(k, e.target.value)} style={INP} /></label>)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: C.sub }}>계</span><b>{tot == null ? '미설정' : `${tot}명`}</b></div>
                {kidsTot.length > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.sub }}><span>예하 합</span><span>{kidsTot.reduce((a, x) => a + x, 0)}명</span></div>}
                <label style={LBL}>병력 · 주요 장비<input value={cur.strength || ''} readOnly={readOnly} placeholder="인원 / 장비" onChange={(e) => E.setField(cur.id, 'strength', e.target.value)} style={INP} /></label>
              </div>,
              // 부대 삭제는 편집 칸 맨 아래 (위쪽 편집 단추 옆이면 잘못 누른다 — 모바일 검수 2026-10-30) · 지운 뒤 머리줄 「되돌리기」
              !readOnly && units.length > 1 && <button key="del" type="button" onClick={() => { E.erase(new Set([cur.id]), new Set()); self.setState({ msg: `「${cur.name || '부대'}」 삭제됨` }); }} style={{ ...TBTN(false), height: 44, marginTop: 8, color: '#8A1420', border: '1px solid #FEAFB4', background: '#FFFFFF' }}>부대 삭제</button>
            ])];
          }
          default: return null;
        }
      }
    };
  }, (self, props, ctx) => {
    if (!ctx || ctx.role !== 'student' || !ctx.sub) return {};
    const coa = String(ctx.params?.coa || '1');
    const saved = latestOrg(ctx.sub.orgs, coa);
    const draft = !ctx.readOnly ? readDraft(ctx.sub.id, coa) : null;
    const restore = draft && Array.isArray(draft.units) && (!saved || !sameUnits(draft.units, saved.units));
    const units = restore ? draft.units : saved ? saved.units : defaultUnits(ctx.task.unit, ctx.task.type === 'def'); // 저장본 · 단말 초안이 없을 때만 — 작전 부대의 기본 편성 (사용자 2026-12-03)
    const pick = units[2] || units[0];
    return {
      units: units.map((u) => ({ ...u })), selId: pick ? pick.id : null, multi: [], pan: { x: 0, y: 0 }, zoom: 1, mode: 'view', collapsed: [], palm: readPalm(), editing: null, saving: false, nameFocus: false,
      msg: restore ? '단말에 남은 편집 내용 불러옴' : null
    };
  });
  class Org extends W {
    componentDidMount() { super.componentDidMount?.(); if (this.state.msg) { const E = (this._eng ||= engine(this)); E.timer = setTimeout(() => this.setState({ msg: null }), 6000); } }
    componentWillUnmount() { if (this._eng) { clearTimeout(this._eng.timer); if (this._eng.autoT) this._eng.autoSave(false); } super.componentWillUnmount?.(); }
  }
  return Org;
}
register('TaskOrg', orgOf(GenTaskOrg, false));
register('DefTaskOrg', orgOf(GenDefTaskOrg, true));
