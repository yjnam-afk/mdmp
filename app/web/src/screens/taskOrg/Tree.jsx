import { C } from '../common.jsx';
import { sidcOf, chip, isAtt, persTotal, treeRows } from './units.js';
import { Sym } from './Sym.jsx';

// ── 편제 트리 (aetem OrbatTree: 연결선 ├ └ · 접기 · 부호) — 줄을 누르면 고른다
const IND = 20, GUIDE = '#B0B8C1';
const Guide = ({ on }) => <span style={{ width: IND, flex: 'none', alignSelf: 'stretch', position: 'relative' }}>{on && <span style={{ position: 'absolute', left: IND / 2, top: 0, bottom: 0, borderLeft: `1px solid ${GUIDE}` }} />}</span>;
const Elbow = ({ cont }) => (
  <span style={{ width: IND, flex: 'none', alignSelf: 'stretch', position: 'relative' }}>
    <span style={{ position: 'absolute', left: IND / 2, top: 0, height: cont ? '100%' : '50%', borderLeft: `1px solid ${GUIDE}` }} />
    <span style={{ position: 'absolute', left: IND / 2, top: '50%', width: IND / 2, borderTop: `1px solid ${GUIDE}` }} />
  </span>
);
export const TBTN = (dis) => ({ height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', opacity: dis ? 0.45 : 1, flex: 'none' });
export function Tree({ self, units, selId, collapsed }) {
  const E = self._eng, by = new Map(units.map((u) => [u.id, u]));
  const rows = treeRows(units, collapsed);
  const flip = (id) => self.setState({ collapsed: collapsed.includes(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id] });
  return (
    <div role="tree" aria-label="편제 트리" style={{ border: '1px solid #E5E8EB', borderRadius: 10, padding: 4, background: '#F9FAFB' }}>
      {rows.map((r) => {
        const u = r.u, on = u.id === selId, c = chip(u.role), att = isAtt(u), sup = u.support && by.get(u.support), pt = persTotal(u);
        return (
          <div key={u.id} role="treeitem" aria-selected={on} aria-level={r.depth + 1} data-unit={u.id} onClick={() => E.select(u.id, { editing: null })}
            style={{ display: 'flex', alignItems: 'stretch', minHeight: 46, borderRadius: 10, background: on ? '#E8F3FF' : 'transparent', boxShadow: on ? 'inset 0 0 0 2px #3182F6' : 'none', cursor: 'pointer' }}>
            {r.guides.map((g, i) => <Guide key={i} on={g} />)}
            {r.depth > 0 && <Elbow cont={!r.last} />}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, padding: '2px 10px 2px 2px' }}>
              {r.hasKids
                ? <button type="button" aria-label={r.collapsed ? '펼치기' : '접기'} onClick={(e) => { e.stopPropagation(); flip(u.id); }} style={{ width: 28, height: 28, padding: 0, border: 'none', background: 'transparent', color: '#4E5968', fontSize: 10, flex: 'none' }}>{r.collapsed ? '▶' : '▼'}</button>
                : <span style={{ width: 28, flex: 'none' }} />}
              <Sym sidc={sidcOf(u)} size={36} />
              <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: u.name ? C.ink : '#8B95A1', flex: '1 1 80px', minWidth: 0 }}>{u.name || '(부대명)'}</span>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4, flexWrap: 'wrap', flex: '0 1 auto', minWidth: 0 }}>
                {u.role && <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: c[0], color: c[1], whiteSpace: 'nowrap' }}>{u.role}</span>}
                {att && !(u.rel === u.role && !sup) && <span style={{ fontSize: 12, color: '#C24700', background: '#FFE0B0', padding: '2px 8px', borderRadius: 999, whiteSpace: 'nowrap' }}>{u.rel}{sup ? ` · ${sup.name || '부대'}` : ''}</span>}
                {(pt != null || u.strength) && <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', minWidth: 48, textAlign: 'right' }}>{pt != null ? `${pt}명` : u.strength}</span>}
              </span>
            </div>
          </div>
        );
      })}
      {!rows.length && <div style={{ padding: 12, fontSize: 13, color: C.sub }}>부대가 없습니다 — 「＋ 예하 부대」 로 더합니다.</div>}
    </div>
  );
}
