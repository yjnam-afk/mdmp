import { C } from '../common.jsx';
import { sidcOf, symOf, treeRows } from '../taskOrg/units.js';
import { Sym } from '../taskOrg/Sym.jsx';
import { coaLabel } from './doc.js';

// 편제 판 (aetem BlueOrbatPanel · 아군 편제 배치 도크): 이 방책의 전투편성 부대를 지도에 놓는다 — 「배치」 누르고 지도를 누르면 그 자리에
//   (부호는 전투편성의 제대 · 병과 · 본부, 라벨은 부대명, 도형에 oobId 링크) · 놓인 부대는 「재배치」 (지우고 다시) · 줄을 누르면 지도가 그 부대로 ·
//   「미배치 모두 놓기」 는 남은 부대를 지도 가운데에 격자로 놓는다 (학생이 「선택」 으로 옮긴다 — 교관 2026-10-29 「편제가 기본적으로 방책에 뿌려져야」)
function pickOf(u, by) {
  const p = u.parent && by.get(u.parent);
  return { id: u.id, sidc: sidcOf(u), name: u.name || '', higher_formation: p && p.name ? p.name : undefined };
}
export function OobPanel({ self, org, placed, ro, coa }) {
  const s = self.state, ed = self.ed;
  const units = org.units || [];
  const by = new Map(units.map((u) => [u.id, u]));
  const rows = treeRows(units, []);
  const nPlaced = units.filter((u) => placed[u.id]).length;
  const unplaced = units.filter((u) => !placed[u.id]);
  const arm = (u) => { if (ro) return; const p = pickOf(u, by); self.setState({ pick: p, dt: null, msg: `「${p.name || '부대'}」 · 지도를 눌러 놓습니다` }); };
  const rearm = (u) => { if (ro) return; ed.handle.current?.removeOob(u.id); arm(u); };
  const locate = (u) => { ed.handle.current?.locateOob(u.id); };
  const placeAll = () => {
    const el = self._mapEl && self._mapEl.querySelector('.maplibregl-map'), h = ed.handle.current;
    if (ro || !el || !h || !unplaced.length) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width * 0.55, cy = r.top + r.height * 0.5, cols = Math.min(4, unplaced.length);
    let n = 0;
    unplaced.forEach((u, i) => { const col = i % cols, row = Math.floor(i / cols); if (h.placeUnitAt(pickOf(u, by), cx + (col - (cols - 1) / 2) * 96, cy + (row - Math.floor((unplaced.length - 1) / cols) / 2) * 84)) n++; });
    self.setState({ pick: null, msg: `${n}개 부대를 지도 가운데에 놓았습니다 · 「선택」 으로 끌어 제자리에 옮기세요` });
  };
  const btn = { height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', flex: 'none' };
  const src = org.source === 'draft' ? '미저장 편집' : org.source === 'saved' ? `v${org.version}` : '기본 편성';
  return (
    <div className="ov-oob ov-dark" role="region" aria-label="편제 배치" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, boxSizing: 'border-box', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', fontFamily: 'inherit', color: C.ink }}>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderBottom: `1px solid ${C.line}`, fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}><b style={{ fontSize: 13, color: C.ink }}>{coaLabel(coa)}</b> · {src} · 배치 {nPlaced}/{units.length}</div>
        {ro ? <div style={{ padding: '6px 12px', fontSize: 12, color: C.sub, lineHeight: 1.4, borderBottom: `1px solid ${C.line}` }}>제출한 답안 · 보기 전용</div> : null}
        <div style={{ flex: 'none', display: 'flex', gap: 6, padding: '6px 10px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
          {!ro && <button type="button" onClick={placeAll} disabled={!unplaced.length} style={{ ...btn, opacity: unplaced.length ? 1 : 0.45 }}>미배치 모두 놓기{unplaced.length ? ` (${unplaced.length})` : ''}</button>}
        </div>
        {/* 목록만 스크롤 — 세로 화면 시트에서 마지막 줄 (화기중대 · 포병 「+배치」) 까지 닿게 (minHeight 0) */}
        <div role="list" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '4px 4px 16px' }}>
          {rows.map((r) => {
            const u = r.u, n = placed[u.id] || 0, armed = s.pick && s.pick.id === u.id, sy = symOf(u);
            return (
              <div key={u.id} role="listitem" data-oob={u.id} data-on={armed ? 1 : 0} onClick={() => { if (n) locate(u); }} title={n ? '지도의 이 부대로' : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 48, padding: `2px 6px 2px ${6 + r.depth * 14}px`, borderRadius: 8, background: armed ? '#E8F3FF' : 'transparent', cursor: n ? 'pointer' : 'default' }}>
                <Sym sidc={sidcOf(u)} size={28} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: n ? C.ink : C.sub }}>{u.name || '(부대명)'}</span>
                  <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap' }}>{sy.hq ? '지휘소 · ' : ''}{u.role || ''}{n > 1 ? ` · 배치 ${n}` : ''}</span>
                </span>
                {!ro && <button type="button" onClick={(e) => { e.stopPropagation(); (n ? rearm : arm)(u); }} aria-pressed={!!armed}
                  style={{ ...btn, height: 40, padding: '0 10px', fontSize: 13, background: armed ? '#3182F6' : n ? '#FFFFFF' : '#F2F4F6', color: armed ? '#FFFFFF' : n ? C.sub : '#194AA6', border: `1px solid ${armed ? '#3182F6' : n ? C.input : '#90C2FF'}` }}>{armed ? '지도 누르기' : n ? '재배치' : '＋배치'}</button>}
              </div>
            );
          })}
          {!units.length && <div style={{ padding: 12, fontSize: 12, color: C.sub }}>전투편성에 부대가 없습니다.</div>}
        </div>
    </div>
  );
}
