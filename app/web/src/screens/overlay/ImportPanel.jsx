import { useEffect, useState } from 'react';
import { C } from '../common.jsx';
import { LAYER_COLOR, TAB_NAME } from '../../map/layers.js';
import { MAP_LAYERS } from '../../../../shared/mdmp.js';
import { api, when } from '../../data/api.js';
import { coaLabel, AUTOSAVE_MS, saveNow } from './doc.js';

// ── 가져오기 (레일 「가져오기」 옆칸): 내 계정이 그린 방책도 전부 (이 과제의 다른 방책 · 다른 과제) — 그린 것은 따로 저장하지 않아도 모두 후보다
//   (교관 2026-10-29 「기존에 사용했던 거는 자동 저장하면 되는 거 아냐 · 미리 보고 적용」). 줄을 누르면 지도에 반투명으로 미리 보이고,
//   「넣기 / 겹쳐 넣기」 「바꾸기」 로 이 방책도에 복사한다 (새 id · 다른 답안 · 방책의 편제 링크는 떼고). 도/서식 보관함 화면을 대신한다
export const importLabel = (o) => `${o.taskCode || ''} ${coaLabel(o.coa)} ${TAB_NAME[o.layer] || o.layer}`.trim();
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export function copyOf(o, keepOob) {
  const lm = new Map((o.layers || []).map((l) => [l.id, 'L' + uid()]));
  const sm = new Map((o.shapes || []).map((sh) => [sh.id, uid()]));
  const layers = (o.layers || []).map((l) => ({ ...l, id: lm.get(l.id) }));
  const shapes = (o.shapes || []).map((sh) => {
    const x = { ...sh, id: sm.get(sh.id), layer: lm.get(sh.layer) || sh.layer };
    if (!keepOob) delete x.oobId;
    if (Array.isArray(x.unit_ids)) x.unit_ids = x.unit_ids.map((i) => sm.get(i) || i);
    return x;
  });
  return { shapes, layers };
}
// a small still of the drawing (lon/lat → box, no map tiles — cheap enough for a long list)
export function Thumb({ shapes, color }) {
  const pts = [];
  for (const sh of shapes || []) for (const p of sh.points || []) if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) pts.push(p);
  const W = 84, H = 56, pad = 5;
  if (!pts.length) return <svg width={W} height={H} aria-hidden="true" style={{ display: 'block', background: '#F2F4F6', borderRadius: 4 }} />;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const kx = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const sx = (x1 - x0) * kx || 1e-6, sy = (y1 - y0) || 1e-6, sc = Math.min((W - pad * 2) / sx, (H - pad * 2) / sy);
  const ox = (W - sx * sc) / 2, oy = (H - sy * sc) / 2;
  const X = (x) => ox + (x - x0) * kx * sc, Y = (y) => H - oy - (y - y0) * sc;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block', background: '#F2F4F6', borderRadius: 4, flex: 'none' }}>
      {(shapes || []).map((sh, i) => {
        const ps = (sh.points || []).filter((p) => Array.isArray(p)).map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`);
        if (!ps.length) return null;
        if (ps.length === 1) { const [cx, cy] = ps[0].split(','); return <circle key={i} cx={cx} cy={cy} r={2.4} fill={color} />; }
        return sh.type === 'polygon' ? <polygon key={i} points={ps.join(' ')} fill={color} fillOpacity={0.15} stroke={color} strokeWidth={1.3} /> : <polyline key={i} points={ps.join(' ')} fill="none" stroke={color} strokeWidth={1.3} />;
      })}
    </svg>
  );
}
export function ImportPanel({ self }) {
  const s = self.state, ed = self.ed, ctx = self.context;
  const [list, setList] = useState(ed.imports || null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState(s.type);
  useEffect(() => {
    if (ed.imports) return undefined;
    let on = true;
    api.get('/me/overlays').then((r) => { ed.imports = r; if (on) setList(r); }).catch((e) => { if (on) setErr(e.message); });
    return () => { on = false; };
  }, []);
  // 이름 메뉴 › 도/서식 보관함과 같은 목록 · 같은 종류 (적 방책도 — 사용자 2026-11-16 「도서식 보관함 메뉴의 내용은 방책을 위한 도식에디터에서도 활용가능해야」)
  const sheets = MAP_LAYERS;
  const mine = (o) => o.submissionId === ctx.sub.id && String(o.coa) === String(s.coa);
  const rows = (list || []).filter((o) => o.layer === kind && !(mine(o) && o.layer === s.type));
  const cur = () => ed.handle.current?.getValue?.() || ed.last || s.value || { shapes: [], layers: [] };
  const empty = cur().shapes.length === 0;
  const preview = (o) => self.setState({ pv: s.pv && s.pv.id === o.id ? null : o });
  const apply = (o, replace) => {
    const c = cur();
    const { shapes, layers } = copyOf(o, mine(o));
    const value = replace ? { shapes, layers, name: s.name } : { shapes: [...c.shapes, ...shapes], layers: [...(c.layers || []), ...layers], name: s.name };
    ed.last = value; ed.changed = true;
    self.setState({ value, count: value.shapes.length, nonce: s.nonce + 1, pv: null, msg: `${importLabel(o)} ${replace ? '바꿔 넣음' : '겹쳐 넣음'}` });
    clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS);
  };
  const btn = { height: 30, padding: '0 8px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 11, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', flex: 'none', cursor: 'pointer' };
  return (
    <div className="ov-oob ov-dark" role="region" aria-label="가져오기" style={{ display: 'flex', flexDirection: 'column', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, fontFamily: 'inherit', color: C.ink }}>{/* overflow hidden 이면 아래 넣기 줄이 붙지 않는다 */}
      {/* 종류 = 하나 고르기 회색 묶음 (보관함 메뉴와 같은 모양 · 단추 규칙 ①) */}
      <div style={{ padding: '8px 8px 6px', borderBottom: `1px solid ${C.line}` }}><div role="group" aria-label="종류" style={{ display: 'flex', flexWrap: 'wrap', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
        {sheets.map((k) => { const cnt = (list || []).filter((o) => o.layer === k).length; const on = kind === k; return <button key={k} type="button" aria-pressed={on} onClick={() => setKind(k)} style={{ height: 34, padding: '0 10px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : cnt ? '#4E5968' : '#B0B8C1', fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{TAB_NAME[k]}{cnt ? <span style={{ opacity: 0.6 }}> {cnt}</span> : ''}</button>; })}
      </div></div>
      <div role="list" style={{ overflowY: 'auto', padding: 4 }}>
        {err && <div style={{ padding: 12, fontSize: 12, color: C.warn }}>{err}</div>}
        {!err && !list && <div style={{ padding: 12, fontSize: 12, color: C.sub }}>불러오는 중…</div>}
        {list && !rows.length && <div style={{ padding: 12, fontSize: 12, color: C.sub, lineHeight: 1.5 }}>가져올 {TAB_NAME[kind]} 도/서식 없음</div>}
        {rows.map((o) => {
          const on = s.pv && s.pv.id === o.id;
          return (
            <div key={o.id} role="listitem" data-on={on ? 1 : 0} onClick={() => preview(o)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 6, borderRadius: 8, background: on ? '#E8F3FF' : 'transparent', border: `1px solid ${on ? '#3182F6' : 'transparent'}`, cursor: 'pointer' }}>
              <Thumb shapes={o.shapes} color={LAYER_COLOR[o.layer] || '#191F28'} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.taskCode} · {coaLabel(o.coa)}{mine(o) ? '' : ''}</span>
                <span style={{ fontSize: 10, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.taskTitle}</span>
                <span style={{ fontSize: 10, color: on ? '#027648' : C.sub }}>{(o.shapes || []).length}개 · {when(o.createdAt)}{on ? ' · 지도에 미리 보는 중' : ''}</span>
              </span>
            </div>
          );
        })}
      </div>
      {/* 넣기 줄: 보관함 아래에 붙어 있다 (sticky) — 목록 맨 끝에 있어 줄을 눌러도 36줄을 내려야 보였다 (사용자 2026-11-16 「도서식 보관함에서 누르고 지도에 옮길 수가 없다」) */}
      {s.pv && (
        <div style={{ position: 'sticky', bottom: -10, zIndex: 2, display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderTop: `1px solid ${C.line}`, background: '#F9FAFB', boxShadow: '0 -4px 12px rgba(0,0,0,0.08)' }}>
          <span style={{ fontSize: 12, color: C.sub }}>지도에 미리 보는 중 <b style={{ color: C.ink }}>{importLabel(s.pv)}</b></span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => apply(s.pv, false)} style={{ ...btn, flex: 1, height: 44, fontSize: 14, background: '#3182F6', color: '#FFFFFF', border: 'none' }}>{empty ? '넣기' : '겹쳐 넣기'}</button>
            {!empty && <button type="button" onClick={() => { if (window.confirm(`그려 둔 도형 ${cur().shapes.length}개를 지우고 「${importLabel(s.pv)}」로 바꿀까요?`)) apply(s.pv, true); }} style={{ ...btn, flex: 1, height: 44, fontSize: 14, background: '#F2F4F6', border: 'none' }}>바꾸기</button>}
            <button type="button" onClick={() => self.setState({ pv: null })} style={{ ...btn, height: 44, fontSize: 14, background: '#F2F4F6', border: 'none' }}>취소</button>
          </div>
        </div>
      )}
    </div>
  );
}
