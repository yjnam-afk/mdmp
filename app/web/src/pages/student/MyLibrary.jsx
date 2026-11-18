// 학생 · 도/서식 보관함 (/s/library — 첫 화면 이름 메뉴, 교관 「루브릭 · 학생 명단」 처럼 따로 들어가는 화면)
//   (사용자 2026-11-16 「도서식 보관함은 따로 메뉴를 파야하지 않을까」 · 「설정 처럼 들어가야」 · 「보관함에서 편집, 삭제, 복제」 · 「복제가 그런 복제냐?」)
//   카드 두 가지 (원본 보관함처럼 격자 · 거르기 = 종류 하나 고르기 + 출처):
//     답안 도/서식 — 내가 과제에서 그린 것 (답안 · 방책 · 종류마다 마지막 버전, GET /me/overlays)
//       편집 / 보기 → 그 답안의 편집기 (쓰는 중인 답안만 고침) · 복제 → 보관함 사본 · 삭제 → 보관함에서만 뺌 (답안은 그대로)
//     보관함 사본 — 보관함에서 복제한 것 (GET /me/library) · 답안과 따로
//       편집 → 사본 편집기 (/s/library/:id) · 복제 → 사본 하나 더 · 삭제 → 사본 지움
//   방책을 그릴 때는 편집기 「보관함」 서랍 (screens/overlay/ImportPanel) 에서 둘 다 골라 넣는다
import { ask } from '../Dialog.jsx';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, when } from '../../data/api.js';
import { MAP_LAYERS } from '../../../../shared/mdmp.js';
import { TAB_NAME, LAYER_COLOR } from '../../map/layers.js';
import { coaLabel } from '../../screens/overlay/doc.js';
import { Thumb, copyOf } from '../../screens/overlay/ImportPanel.jsx';
import { C, Frame, Notice, Loading } from '../ui.jsx';
import { notify } from '../LiveNotice.jsx';

const TAG = { enemy: ['#F2F4F6', '#A51926'], enemyW: ['#F2F4F6', '#A51926'], friendly: ['#F2F4F6', '#194AA6'], intel: ['#F2F4F6', '#4B2E73'], fire: ['#F2F4F6', '#7A2E00'], obstacle: ['#F2F4F6', '#4A2E15'], sustain: ['#F2F4F6', '#025A37'], c2: ['#F2F4F6', '#333D4B'] }; // 바탕은 회색 · 글자색만 (화면 검수 2026-11-18)
const gray = (on = true) => ({ flex: 1, height: 44, border: 'none', borderRadius: 10, background: '#F2F4F6', color: on ? '#333D4B' : '#B0B8C1', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: on ? 'pointer' : 'default' });
const segBtn = (on) => ({ height: 40, padding: '0 14px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' });
const titleOf = (o) => o.name || `${TAB_NAME[o.layer]}${o.copy || o.coa === 'common' ? '' : ` (${coaLabel(o.coa)})`}`; // 공통 판은 「(공통)」 덧말 없이

export default function MyLibrary() {
  const nav = useNavigate();
  const [sheets, setSheets] = useState(null); // 답안 도/서식
  const [copies, setCopies] = useState(null); // 보관함 사본
  const [err, setErr] = useState('');
  const [kind, setKind] = useState('');
  const [adding, setAdding] = useState(false); // 「+ 새 도/서식」 종류 고르기
  const load = () => Promise.all([
    api.get('/me/overlays').then(setSheets),
    api.get('/me/library').then((r) => setCopies(r.map((x) => ({ ...x, copy: true }))))
  ]).catch((e) => { setErr(e.message); setSheets((x) => x || []); setCopies((x) => x || []); });
  useEffect(() => { load(); }, []);

  // 복제 = 보관함 안에 사본 하나 (답안은 그대로)
  const duplicate = async (o) => {
    try {
      const { shapes, layers } = copyOf(o, false);
      const name = `${titleOf(o)} 사본`;
      await api.post('/me/library', { layer: o.layer, name, shapes, layers, src: o.copy ? `사본 ${titleOf(o)}` : `[${o.taskCode}] ${coaLabel(o.coa)} ${TAB_NAME[o.layer]}` });
      notify(`「${name}」 만듦`); await load();
    } catch (e) { setErr(e.message); }
  };
  const remove = async (o) => {
    if (o.copy) {
      if (!(await ask(`「${titleOf(o)}」\n보관함 사본을 지웁니다. 되돌릴 수 없습니다.`, { ok: '삭제', danger: true }))) return;
      try { await api.delete(`/me/library/${o.id}`); notify('사본 삭제'); await load(); } catch (e) { setErr(e.message); }
      return;
    }
    // 답안 도/서식은 보관함에서만 뺀다 — 답안 (제출한 것 · 쓰는 중인 것) 의 도/서식은 그대로 (사용자 2026-11-16 「삭제 왜 안돼?」)
    if (!(await ask(`[${o.taskCode}] ${coaLabel(o.coa)} ${TAB_NAME[o.layer]}\n보관함에서 지웁니다. 답안의 도/서식은 그대로 남습니다.`, { ok: '삭제', danger: true }))) return;
    try { await api.post(`/me/overlays/${o.id}/hide`); notify('보관함에서 삭제'); await load(); } catch (e) { setErr(e.message); }
  };
  // + 새 도/서식 (사용자 2026-11-16 「도서식 보관함에서 새 도서식 추가 가능하게 해줘」): 종류를 고르면 빈 보관함 사본을 만들고 그 편집기로
  const create = async (layer) => {
    setAdding(false);
    try { const r = await api.post('/me/library', { layer, name: `새 ${TAB_NAME[layer]}`, shapes: [], layers: [], src: '새로 그림' }); nav(`/s/library/${r.id}`); } catch (e) { setErr(e.message); }
  };
  // 편집 = 그 도/서식 하나만 고치는 편집기 (사용자 2026-11-16 「해당 필터에 있는 것을 편집할 땐 딱 그거만」 · 「보기는 뭐야? 왜 편집이 안돼?」):
  //   사본 → 사본 편집기 · 쓰는 중인 답안 것 → 그 답안에 저장 · 제출한 답안 것 → 사본을 만들어 그 사본으로 (답안은 그대로)
  const edit = async (o) => {
    if (o.copy) return nav(`/s/library/${o.id}`);
    if (o.writable) return nav(`/s/library/a${o.id}`);
    try {
      const { shapes, layers } = copyOf(o, false);
      const r = await api.post('/me/library', { layer: o.layer, name: `${titleOf(o)} 사본`, shapes, layers, src: `[${o.taskCode}] ${coaLabel(o.coa)} ${TAB_NAME[o.layer]}` });
      notify('제출한 답안은 그대로, 사본으로 편집'); nav(`/s/library/${r.id}`);
    } catch (e) { setErr(e.message); }
  };

  const loading = sheets === null || copies === null;
  const all = [...(copies || []), ...(sheets || [])];
  // 거르기는 종류 하나 (출처 · 과제 거르기는 뺐다 — 사용자 2026-11-16 「도서식 보관함을 저렇게 필터 걸 이유가 있나」) · 카드에 「보관함 사본」 · 과제 번호가 보인다
  const shown = all.filter((o) => !kind || o.layer === kind || (kind === 'enemy' && o.layer === 'enemyW')); // 「적 방책」 = 최유력 · 최위험 두 판
  return (
    <Frame title="도/서식 보관함">
      <div style={{ columnSpan: 'all', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div role="group" aria-label="종류" style={{ display: 'inline-flex', flexWrap: 'wrap', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
            {[['', '전체'], ...MAP_LAYERS.map((k) => [k, TAB_NAME[k]])].map(([k, n]) => <button key={k || 'all'} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} style={segBtn(kind === k)}>{n}</button>)}
          </div>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 13, color: C.sub }}>{shown.length}개</span>
          {/* 이 화면의 주 단추 하나 (파랑) — 종류를 고르면 빈 사본이 만들어지고 편집기가 열린다 */}
          <span style={{ position: 'relative', flex: 'none' }}>
            <button type="button" aria-haspopup="menu" aria-expanded={adding} onClick={() => setAdding(!adding)} style={{ height: 44, padding: '0 18px', border: 'none', borderRadius: 10, background: '#3182F6', color: '#FFFFFF', fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>+ 새 도/서식</button>
            {adding && <>
              <div aria-hidden="true" onClick={() => setAdding(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
              <div role="menu" aria-label="새 도/서식 종류" style={{ position: 'absolute', right: 0, top: 50, zIndex: 41, width: 200, padding: 6, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
                {MAP_LAYERS.map((k) => <button key={k} type="button" role="menuitem" onClick={() => create(k)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', height: 44, padding: '0 12px', border: 'none', borderRadius: 8, background: 'transparent', fontSize: 14, fontFamily: 'inherit', color: C.ink, cursor: 'pointer', textAlign: 'left' }}><span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: LAYER_COLOR[k] }} />{TAB_NAME[k]}</button>)}
              </div>
            </>}
          </span>
        </div>
        {err && <Notice kind="error">{err}</Notice>}
        {loading ? <Loading /> : !shown.length ? <span style={{ fontSize: 14, color: C.sub, padding: '12px 4px' }}>{all.length ? '조건에 맞는 도/서식 없음' : '그린 도/서식 없음'}</span> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
            {shown.map((o) => {
              const [bg, fg] = TAG[o.layer] || ['#F2F4F6', '#333D4B'];
              return (
                <article key={(o.copy ? 'c' : 's') + o.id} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ borderRadius: 10, overflow: 'hidden', background: '#F2F4F6', aspectRatio: '3 / 2' }}><Thumb shapes={o.shapes} layers={o.layers} color={LAYER_COLOR[o.layer] || '#191F28'} w="100%" h="100%" /></div>
                  <b style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{titleOf(o)}</b>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ padding: '1px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: bg, color: fg }}>{TAB_NAME[o.layer]}</span>
                    <span style={{ fontSize: 12, color: o.copy || o.writable ? '#1957C2' : C.sub }}>{o.copy ? '보관함 사본' : o.writable ? '작성 중' : '제출함'}</span>
                  </span>
                  <span style={{ fontSize: 12, color: C.sub, lineHeight: 1.45, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.copy ? (o.src || '사본') : `[${o.taskCode}] ${coaLabel(o.coa)}`} | 객체 {(o.shapes || []).length} | {when(o.updatedAt || o.createdAt)}</span>
                  <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                    <button type="button" style={gray()} onClick={() => edit(o)}>편집</button>
                    <button type="button" style={gray()} onClick={() => duplicate(o)}>복제</button>
                    <button type="button" style={{ ...gray(), color: '#8A1420' }} onClick={() => remove(o)}>삭제</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </Frame>
  );
}
