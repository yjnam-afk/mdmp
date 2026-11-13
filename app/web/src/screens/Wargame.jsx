// 4단계 방책분석 (Wargame / DefWargame) → steps.war { stage, coa, method, enemyCoa, rows:{coa:[…]}, sync:{'r-c'}, revised:{coa} }
//   aetem 틀 (교관 2026-10-30): 지도는 왼쪽 「지도 칸」 (App.jsx StudentPage · MapPane — 편집기 그대로, 3단계와 같은 칸) · 이 화면은 오른쪽 서식 칸만: 방책 · 절차 탭 · 카드 하나
//   판: 방책 고르기 · 절차 탭 4 · 카드 하나 — 1. 준비 (방법 · 적 방책) · 2. 기록표 (사건 한 장씩) ·
//     3. 통합전투력운용도표 (결과물 칩: 화력 · 지속지원 → 전체 화면 작성 창 steps.war.fire[coa][shapeId] · sust[coa]['r-e사건']) · 4. 보완된 방책. 시안의 절차 탭 (준비 · 실시 · 결과물 · 보완) 과 단계 테두리는 없앴다 (stage 는 저장만 남음)
//   방책 1~3 = the student's COAs (steps.coa.coas) · 방법 (공격 지대별 / 방어 국면별 기본) · 적 방책 최유력/최위험 → stored
//   참조 도/서식: the selected COA's latest 기동 + 적 방책 (최유력/최위험 by the overlay name, else the latest) on the map;
//     the thumbnail opens a large view, 「지도 열기」 → 도/서식 편집기 (기동 · 그 방책)
//   행동–대응–역대응 기록표 per COA (「+ 사건 추가」, 결정적 지점) · 통합전투력운용도표 6×4 · 결과물 칩 = saved 화력 / 지속지원 도/서식
//   보완된 방책 per COA · 「방책수립 도/서식에 반영」 → 방책수립 (그 방책)
import { createPortal } from 'react-dom';
import { register, AtkMap, DefMap } from './registry.jsx';
import { layerData } from './maps.jsx';
import { latLonToMgrs } from '@geo/lib/utm';
import GenWargame from './gen/Wargame.jsx';
import GenDefWargame from './gen/DefWargame.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';
import { latestOverlays, LAYERS } from '../../../shared/mdmp.js';

// 절차 탭 없음 — 카드 네 장 (1 준비 · 2 기록표 · 3 결과물 · 4 보완) 을 세로로, 서식 칸 안에서 스크롤 (교관 2026-10-30 「여기 스텝이 필요해?」 → 없어도 됨)
const STAGE_NOTE = [
  '분석할 방책 · 워게임 방법 · 적 방책을 정하고, 참조 도/서식(기동 · 적 방책)을 확인합니다.',
  '사건 순서대로 아군 행동 → 적 대응 → 아군 역대응을 기록하고 결정적 지점을 표시합니다.',
  '통합전투력운용도표를 채우고 통합화력 · 통합지속지원 도표(도/서식)를 작성합니다.',
  '워게임 결과로 방책을 수정 · 보완하고 방책수립 도/서식에 반영합니다.'
];
const METHOD_NOTE = [
  '지대별 — 작전지역을 지대(종심 · 근접 · 후방 등)로 나누어 지대마다 행동–대응–역대응을 분석합니다.',
  '국면별 — 작전을 시간 순서의 국면으로 나누어 국면마다 행동–대응–역대응을 분석합니다.',
  '혼합형 — 지대별과 국면별을 함께 적용하여 결정적 지대 · 국면을 집중 분석합니다.'
];
const EMPTY_ROW = { time: '', own: '', enemy: '', counter: '', key: false };
const filled = (x) => typeof x === 'string' && x.trim() !== '';
const card = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '8px 10px' };

// latest 적 방책 도/서식 for the COA: one named 최유력 / 최위험 if there is one, else the latest
// 「최유력 — …」 / 「최위험 — …」 (명령서: 「가능성 높은 방책: …」 / 「위험한 방책: …」) from the task's enemy information
function enemyLine(info, worst) {
  const m = String(info || '').match(worst ? /(?:최위험|위험한\s*방책)\s*[—\-:：]\s*([^\n]+)/ : /(?:최유력|가능성\s*높은\s*방책)\s*[—\-:：]\s*([^/\n]+)/);
  return m ? m[1].trim() : '';
}

function wargameOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub, store, readOnly, nav } = ctx;
    const w = sub.steps.war || {};
    const cs = sub.steps.coa || {};
    const coas = Array.isArray(cs.coas) && cs.coas.length ? cs.coas.map(String) : ['1', '2', '3'];
    const save = (p) => store.saveStep('war', p);
    // view choices are stored (steps.war); a submitted answer only changes the view
    const get = (k, d) => (readOnly ? self.state[k] ?? w[k] ?? d : w[k] ?? d);
    const put = (p) => { if (readOnly) self.setState(p); else { self.setState(p); save(p); } };


    const method = Number(get('method', def ? 1 : 0)) || 0;
    const worst = Number(get('enemyCoa', 0)) === 1;
    let coa = String(get('coa', coas[0]));
    if (!coas.includes(coa)) coa = coas[0];
    const coaLabel = (k) => `방책 ${k}`;

    // 참조 도/서식
    const lo = latestOverlays(sub.overlays || [], coa);
    const fr = lo.friendly;
    // 적 방책 (최유력) = 학생이 그린 적 방책 (모든 방책 공통) · 그 위에 이 방책의 기동 …
    // 저장된 층 (적 방책 빼고) 의 이름 · 판 — 「기동 v7」 만이 아니라 겹친 층 모두 (교관 2026-10-30 「왜 기동?」)
    const savedLayers = LAYERS.filter((l) => l.key !== 'org' && lo[l.key]).map((l) => `${l.name.replace(' (방책도)', '')} v${lo[l.key].version}`);
    const refNote = savedLayers.length
      ? `${coaLabel(coa)}의 저장된 층 (${savedLayers.join(' · ')}) 을 겹쳐 봅니다. 보기만 — 수정은 3단계 방책수립.`
      : `${coaLabel(coa)}에 저장된 층이 없습니다. 3단계 방책수립에서 그립니다.`;

    // 행동–대응–역대응
    const allRows = w.rows && typeof w.rows === 'object' ? w.rows : {};
    const rows = Array.isArray(allRows[coa]) ? allRows[coa] : [];
    const n = Math.max(4, rows.length); // 기본 4줄 — 결과물 표의 열 1 · 2 · 3 · 4 와 같은 수 (교관 2026-10-30)
    const padded = () => Array.from({ length: n }, (_, j) => ({ ...EMPTY_ROW, ...(rows[j] || {}) }));
    const setRow = (i, p) => { if (readOnly) return; const a = padded(); a[i] = { ...a[i], ...p }; save({ rows: { ...allRows, [coa]: a } }); };
    const addRow = () => { if (readOnly) return; save({ rows: { ...allRows, [coa]: [...padded(), { ...EMPTY_ROW }] } }); };
    const row = (i) => rows[i] || EMPTY_ROW;
    // 사건 삭제 (교관 2026-10-30 「추가는 있는데 삭제는 없냐」): 줄을 빼고, 그 사건 열 (e{j}) 에 적은 결과물은 한 칸씩 당긴다
    // 줄 삭제: 확인 없이 지우고 「되돌리기」 띠 (모바일 방식 — App.jsx ctx.snack)
    const delRow = (i) => {
      if (readOnly) return;
      const prev = { rows: allRows, sync: w.sync, sust: w.sust };
      const a = padded(); a.splice(i, 1);
      const shift = (m) => { if (!m || typeof m !== 'object') return m; const out = {}; for (const [k, v] of Object.entries(m)) { const mm = k.match(/^(\d+)-e(\d+)$/); if (!mm) { out[k] = v; continue; } const j = Number(mm[2]); if (j === i) continue; out[`${mm[1]}-e${j > i ? j - 1 : j}`] = v; } return out; };
      const sy = w.sync && typeof w.sync === 'object' ? w.sync : {}, su = w.sust && typeof w.sust === 'object' ? w.sust : {};
      save({ rows: { ...allRows, [coa]: a }, sync: { ...sy, [coa]: shift(sy[coa]) }, sust: { ...su, [coa]: shift(su[coa]) } });
      ctx.snack?.(`사건 ${i + 1} 삭제됨`, () => save(prev));
    };
    const written = rows.filter((r) => r && (filled(r.time) || filled(r.own) || filled(r.enemy) || filled(r.counter))).length;
    const keys = rows.filter((r) => r && r.key).length;

    // 통합전투력운용도표
    // 방책마다 따로 (교관 2026-10-30): w.sync = { [coa]: { 'r-c': text } } — 옛 평평한 모양 { 'r-c': text } 은 첫 방책 것으로 읽는다
    const syncStore = w.sync && typeof w.sync === 'object' ? w.sync : {};
    const syncLegacy = Object.values(syncStore).some((v) => typeof v === 'string');
    const syncOf = (k) => (syncLegacy ? (k === coas[0] ? syncStore : {}) : (syncStore[k] && typeof syncStore[k] === 'object' ? syncStore[k] : {}));
    const sync = syncOf(coa);
    const PHASES = def ? ['적 접근', '전초 · 저지', '주전투 교전', '역습 · 재편성'] : ['접적 이동', '돌파', '목표 확보', '재편성'];
    // 결과물 표의 열 = 기록표의 시간 · 사건 (워게임을 사건 순서로 돌렸으니 결과물도 사건별로) — 사건이 하나도 없으면 국면 4개
    const evCols = padded().map((r, i) => ({ key: 'e' + i, label: filled(r.time) ? r.time.trim() : filled(r.own) ? r.own.trim() : '', i })).filter((e) => e.label);
    // 결과물 표의 열 = 기록표의 줄 (1 · 2 · 3 · 4 …) — 사건을 적으면 「1. 그 사건」 (국면 이름 기본값 없음 — 교관 2026-10-30 「기본값은 일단 1,2,3,4」)
    const COLS = padded().map((rw, i) => { const t = filled(rw.time) ? rw.time.trim() : filled(rw.own) ? rw.own.trim() : ''; return { key: 'e' + i, label: t ? `${i + 1}. ${t}` : String(i + 1) }; });
    const colsNote = evCols.length ? `열 = 2. 기록표의 사건 ${evCols.length}개` : '기록표에 사건을 적으면 열이 그 사건으로 바뀝니다 (지금은 국면 4개)';

    const putSync = (next) => save({ sync: { ...(syncLegacy ? { [coas[0]]: syncStore } : syncStore), [coa]: next } });
    const syncCount = Object.entries(sync).filter(([k, v]) => filled(v) && COLS.some((c) => k.endsWith('-' + c.key))).length;
    const cellKeys = def ? ['input:적 접근', 'input:전초 · 저지', 'input:주전투 교전', 'input:역습 · 재편성'] : ['input:접적 이동', 'input:돌파', 'input:목표 확보', 'input:재편성'];

    // 결과물 칩 (시안대로): 화력 · 지속지원 → 전체 화면 작성 창 (교관 2026-10-30 「팝업 열어서 작성 완료하고 내려오는 구조」) · 「기타 결과물 +」 는 뺌 (학교 서식 확인 전)
    const OUT = [['sync', '통합전투력운용도표'], ['fire', '통합화력운용도표'], ['sust', '통합지속지원도표'], ['etc', '기타 결과물']];
    // 기타 결과물 (교관 2026-10-30 「다른 기타 결과물도 작업해야」 — 학교 서식 확인 전까지 제목 + 글 여러 장): steps.war.etc[coa] = [{ title, text }]
    const etcAll = w.etc && typeof w.etc === 'object' ? w.etc : {};
    const etcList = Array.isArray(etcAll[coa]) ? etcAll[coa] : [];
    const setEtc = (list) => { if (!readOnly) save({ etc: { ...etcAll, [coa]: list } }); };
    // 서식 칸 폭 (ResizeObserver) ≥ 600px 이면 기록표를 시안의 매트릭스로, 좁으면 사건 한 장씩 세로
    const panelPx = Number(self.state.panelPx) || 0;
    const wide = true; // 기록표는 늘 매트릭스 (교관 2026-10-30 「이거 왜 매트릭스가 아냐」 — 태블릿에서 서식 칸이 600px 아래라 사건 카드로 바뀌었다)
    const panelRef = (el) => { if (!el || self._ro) return; self._ro = new ResizeObserver((es) => { const px = Math.round(es[0].contentRect.width); if (px !== self.state.panelPx) self.setState({ panelPx: px }); }); self._ro.observe(el); };
    const mp = ctx.mapPane || null; // 지도 칸 (있으면 편집기 창 대신 칸이 그 층으로)
    // 그리기는 전체 화면 편집기에서만 (왼쪽 칸은 보기 — 교관 2026-10-30 「작은 화면으로는 못 그리게」): 칸도 그 층으로 맞춰 두고 연다
    const toLayer = (layer) => { if (mp) mp.setLayer(layer); nav('Overlay', { layer, coa, back: 'Wargame' }); };
    const sheet = self.state.sheet || null; // 열린 작성 창 (지금은 안 씀 — 도표는 카드에 그대로)
    const openSheet = (k) => self.setState({ sheet: k });
    const closeSheet = () => self.setState({ sheet: null });

    // 결과물 표 (교리: 통합화력운용도표 = 표적 표 (표적 · 위치 · 타격 수단 · 우선순위 · 결심지점/국면 · 결심 조건), 통합지속지원도표 = 기능 × 국면 표) — 방책마다 따로
    const fireAll = w.fire && typeof w.fire === 'object' ? w.fire : {};
    const fireAttr = fireAll[coa] && typeof fireAll[coa] === 'object' && !Array.isArray(fireAll[coa]) ? fireAll[coa] : {}; // { [shapeId]: { means, prio, dp, cond } }
    const TGT = { circular_target: '원형표적', rect_target: '사각표적', linear_target: '선표적', trp: '표적기준점' };
    const fireShapes = ((lo.fire && lo.fire.shapes) || []).filter((sh) => sh && sh.type === 'preset' && TGT[sh.preset_id] && Array.isArray(sh.points) && sh.points[0]);
    const fireRows = fireShapes.map((sh, i) => { const [lng, lat] = sh.points[0]; let mgrs = ''; try { mgrs = latLonToMgrs(lat, lng) || ''; } catch { mgrs = ''; } return { id: sh.id, no: (sh.label && sh.label.text) || `표적 ${i + 1}`, kind: TGT[sh.preset_id], mgrs, ...(fireAttr[sh.id] || {}) }; });
    const FIRE_COLS = [['no', '표적번호', 84], ['kind', '종류', 72], ['mgrs', '위치 (MGRS)', 118], ['means', '타격 수단', 1], ['prio', '우선순위', 70], ['dp', '결심지점 · 국면', 1], ['cond', '결심 조건', 1]];
    const setFire = (id, k, x) => { if (readOnly) return; save({ fire: { ...fireAll, [coa]: { ...fireAttr, [id]: { ...(fireAttr[id] || {}), [k]: x } } } }); };
    const fireCount = fireRows.length;
    const sustAll = w.sust && typeof w.sust === 'object' ? w.sust : {};
    const sust = sustAll[coa] && typeof sustAll[coa] === 'object' ? sustAll[coa] : {};
    const SUST_FN = ['보급', '수송', '정비', '의무'];
    const SUST_PH = { 보급: '품목 · 양', 수송: '수단 · 경로', 정비: '우선순위', 의무: '후송 · 구호소' }; // 칸이 좁아 짧게 (태블릿 점검) // 칸은 국면마다의 운용 (글) — 위치 좌표가 아니다 (교관 2026-10-30 「접적 이동에 위치값 들어가는 거야?」)
    const SYNC_FN = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];
    const syncGrid = (
      <div key="sync-grid" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `100px repeat(${COLS.length}, minmax(0, 1fr))` /* 96px 로 시작하면 반 가르기 CSS 가 시안의 4열로 덮어쓴다 */, gap: 6, alignItems: 'stretch', overflowX: 'auto' }}>
          <span style={{ fontSize: 12, color: C.sub, alignSelf: 'end' }}>기능</span>{COLS.map((c) => <span key={c.key} style={{ fontSize: 12, color: C.sub, lineHeight: 1.3, alignSelf: 'end', wordBreak: 'keep-all' }} title={c.label}>{c.label}</span>)}
          {SYNC_FN.map((fn, r) => [<b key={fn} style={{ fontSize: 13, alignSelf: 'center' }}>{fn}</b>, ...COLS.map((c) => <textarea rows={1} key={fn + c.key} aria-label={`${fn} · ${c.label}`} value={sync[`${r}-${c.key}`] || ''} readOnly={readOnly} onChange={(e) => putSync({ ...sync, [`${r}-${c.key}`]: e.target.value })} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', minHeight: 40, padding: '9px 8px', lineHeight: 1.4, resize: 'none', fieldSizing: 'content', overflow: 'hidden', border: '1px solid #D1D6DB', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', color: C.ink, background: readOnly ? '#F2F4F6' : '#FFFFFF' }} />)])}
        </div>
      </div>
    );
    const setSust = (k, x) => { if (readOnly) return; save({ sust: { ...sustAll, [coa]: { ...sust, [k]: x } } }); };
    const sustCount = Object.values(sust).filter(filled).length;
    const chipOf = (o, cnt, max) => (cnt >= max && max > 0 ? { ...o, st: '작성 완료', bg: C.greenL, bd: C.green, sc: '#2272EB' } : cnt > 0 ? { ...o, st: '작성 중', bg: '#F9FAFB', bd: '#FFBD51', sc: '#E45600' } : { ...o, st: '미작성', bg: '#FFFFFF', bd: '#D1D6DB', sc: '#4E5968' });
    const fireFilled = fireRows.filter((r) => ['means', 'prio', 'dp', 'cond'].some((k) => filled(r[k]))).length;
    const outs = OUT.map(([k, name]) => (k === 'sync' ? chipOf({ name }, syncCount, SYNC_FN.length * COLS.length) : k === 'fire' ? chipOf({ name }, fireCount ? fireFilled : 0, fireCount) : k === 'sust' ? chipOf({ name }, sustCount, SUST_FN.length * COLS.length) : { name, st: etcList.length ? `${etcList.length}장` : '없음', bg: etcList.length ? C.greenL : '#FFFFFF', bd: etcList.length ? C.green : '#D1D6DB', sc: etcList.length ? '#2272EB' : '#4E5968' }));
    // minmax(0, 1fr): 칸이 글 길이만큼 늘어 카드 밖으로 밀리지 않게 · 삭제 칸은 작은 회색 ✕ (교관 2026-10-30 「삭제 버튼 이게 뭐냐」)
    // 사건 하나 = 한 표 (사용자 2026-11-13 「아군 행동의 각 텍스트 필드」 → 「묶음 유지, 왼쪽 제목 칸」): 줄마다 제목 칸 (회색 바탕 · 오른쪽 선) | 입력 칸.
    //   네 칸을 한 줄에 두면 칸이 좁아 글이 5~6줄씩 접혔고, 위아래 두 줄 묶음은 머리줄과 칸이 따로 놀았다. 번호는 왼쪽, 결정적은 오른쪽 (네 줄 높이). 줄 삭제 × 는 시간 · 사건 칸 안 오른쪽
    const matCols = '28px 104px minmax(0, 1fr) 64px';
    const EV_ROWS = ['시간 · 사건', '아군 행동', '적 대응', '역대응 · 결과'];
    const LINE = '1px solid #E5E8EB';
    const evCell = (r) => ({ gridRow: r, gridColumn: 3, width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '8px 10px', border: LINE, borderLeft: 'none', borderTop: r === 1 ? LINE : 'none', borderRadius: r === 1 ? '0 10px 0 0' : r === 4 ? '0 0 10px 0' : 0, fontSize: 13, lineHeight: 1.5, fontFamily: 'inherit', resize: 'none', color: C.ink, background: readOnly ? '#F9FAFB' : '#FFFFFF' });
    const evHead = (r) => <span key={'evh' + r} style={{ gridRow: r, gridColumn: 2, display: 'flex', alignItems: 'center', padding: '8px 10px', background: '#F7F8FA', border: LINE, borderTop: r === 1 ? LINE : 'none', borderRadius: r === 1 ? '10px 0 0 0' : r === 4 ? '0 0 0 10px' : 0, fontSize: 12, fontWeight: 600, color: r === 3 ? '#BC1B2A' : '#4E5968', whiteSpace: 'nowrap' }}>{EV_ROWS[r - 1]}</span>;
    const EV_KEY = { 'textarea:시간 및 사건': 1, 'textarea:아군 행동': 2, 'textarea:적 대응': 3, 'textarea:아군 역대응 및 결과': 4 };
    const evIn = (enemy) => ({ gridColumn: wide ? 'auto' : '1 / -1', width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '8px', border: `1px solid ${enemy ? '#FEAFB4' : '#D1D6DB'}`, borderRadius: 10, fontSize: 13, fontFamily: 'inherit', resize: 'none', color: C.ink, background: readOnly ? '#F2F4F6' : enemy ? '#F9FAFB' : '#FFFFFF' });
    const tIn = { width: '100%', minWidth: 0, boxSizing: 'border-box', minHeight: 40, padding: '9px 8px', lineHeight: 1.4, resize: 'none', fieldSizing: 'content', overflow: 'hidden', border: '1px solid #D1D6DB', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', color: C.ink, background: readOnly ? '#F2F4F6' : '#FFFFFF' };
    const tHead = { fontSize: 12, color: C.sub, padding: '0 2px' };
    // 작성 창의 본문 — 표적 찍기는 창 안이 아니라 칩 옆 (창 위에 편집기가 또 뜨지 않게)
    const fireBody = (
      <div key="fire" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* 표적 하나에 한 줄 · 머리는 한 번 (교관 2026-10-30 「한줄로 넣기엔..」 「더 이상한데」): 표적 (번호 / 종류 · 위치) · 타격 수단 · 우선순위 (좁게) · 결심지점 · 국면 · 결심 조건 */}
        {(() => { const cols = 'minmax(96px, 0.9fr) minmax(0, 1.2fr) 64px minmax(0, 1.2fr) minmax(0, 1.2fr)'; const ins = FIRE_COLS.filter(([k]) => !['no', 'kind', 'mgrs'].includes(k)); return (
          <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '6px 8px', alignItems: 'stretch' }}>
            <span style={tHead}>표적</span>{ins.map(([k, n]) => <span key={k} style={tHead}>{n}</span>)}
            {!fireRows.length && <div style={{ gridColumn: '1 / -1', padding: '10px 12px', border: `1px dashed ${C.input}`, borderRadius: 10, fontSize: 13, color: C.sub }}>{coaLabel(coa)} 화력 층에 그린 표적이 없습니다</div>}
            {fireRows.map((r) => [
              <div key={r.id + 'no'} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, lineHeight: 1.3 }}><b style={{ fontSize: 13 }}>{r.no}</b><span style={{ fontSize: 12, color: C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${r.kind} · ${r.mgrs}`}>{r.kind} · {r.mgrs}</span></div>,
              ...ins.map(([k, n]) => (k === 'dp' && evCols.length
                ? <select key={r.id + k} aria-label={`${r.no} ${n}`} value={r[k] || ''} disabled={readOnly} onChange={(e) => setFire(r.id, k, e.target.value)} style={tIn}><option value="">사건 고르기</option>{evCols.map((e) => <option key={e.key} value={`${e.i + 1}. ${e.label}`}>{e.i + 1}. {e.label}</option>)}{r[k] && !evCols.some((e) => `${e.i + 1}. ${e.label}` === r[k]) && <option value={r[k]}>{r[k]}</option>}</select>
                : <textarea rows={1} key={r.id + k} aria-label={`${r.no} ${n}`} value={r[k] || ''} readOnly={readOnly} onChange={(e) => setFire(r.id, k, e.target.value)} style={{ ...tIn, ...(k === 'prio' ? { textAlign: 'center' } : {}) }} />))
            ])}
          </div>
        ); })()}
      </div>
    );
    const sustBody = (
      <div key="sust" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* 안내 · 작성 수 없음 */}
        <div style={{ display: 'grid', gridTemplateColumns: `72px repeat(${COLS.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'stretch', overflowX: 'auto' }}>
          <span style={tHead}>기능</span>{COLS.map((c) => <span key={c.key} style={{ ...tHead, lineHeight: 1.3, alignSelf: 'end', wordBreak: 'keep-all' }} title={c.label}>{c.label}</span>)}
          {SUST_FN.map((fn, r) => [<b key={fn} style={{ fontSize: 13, alignSelf: 'center' }}>{fn}</b>, ...COLS.map((c, ci) => <textarea rows={1} key={fn + c.key} aria-label={`${fn} · ${c.label}`} value={sust[`${r}-${c.key}`] || ''} readOnly={readOnly} placeholder={ci === 0 ? SUST_PH[fn] : ''} onChange={(e) => setSust(`${r}-${c.key}`, e.target.value)} style={tIn} />)])}
        </div>
      </div>
    );

    const etcBody = (
      <div key="etc" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 13, color: C.sub }}>결심지원형판 · 결심지원매트릭스 · 정보수집계획 · 통제수단 수정 등</span>
        {etcList.map((it, i) => (
          <div key={i} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input aria-label={`기타 결과물 ${i + 1} 제목`} value={it.title || ''} readOnly={readOnly} placeholder="제목 (예: 결심지원매트릭스)" onChange={(e) => setEtc(etcList.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} style={{ ...tIn, flex: 1, fontWeight: 700 }} />
              {!readOnly && <button type="button" onClick={() => setEtc(etcList.filter((_, j) => j !== i))} aria-label={`기타 결과물 ${i + 1} 삭제`} style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid #FEAFB4', background: '#FFFFFF', color: '#8A1420', fontSize: 15, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>✕</button>}
            </div>
            <textarea aria-label={`기타 결과물 ${i + 1} 내용`} rows={6} value={it.text || ''} readOnly={readOnly} placeholder="내용" onChange={(e) => setEtc(etcList.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} style={{ ...evIn(false), gridColumn: 'auto', minHeight: 120 }} />
          </div>
        ))}
        {!readOnly && <button type="button" onClick={() => setEtc([...etcList, { title: '', text: '' }])} style={{ height: 44, borderRadius: 10, border: '1px dashed #B0B8C1', background: 'transparent', fontSize: 14, color: C.sub, fontFamily: 'inherit', cursor: 'pointer' }}>+ 결과물 추가</button>}
      </div>
    );
    // 결과물 카드 (3 결과물 안에 네 개 — 번호 · 제목 · 상태 칩)
    const resCard = (k, body) => { const o = outs[OUT.findIndex(([x]) => x === k)] || {}; const no = OUT.findIndex(([x]) => x === k) + 1; return (
      <div key={'rc' + k} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '8px 12px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ fontSize: 14 }}>{o.name}</b>{/* 작성 상태 칩 (미작성 · 작성 중 …) 없음 — 교관 2026-10-30 「미작성이라 왜 표시하냐」 */}</div>
        {body}
      </div>
    ); };
    const MapV = def ? DefMap : AtkMap;
    const bigMap = (k) => <MapV key={'big' + k} data={layerData(sub.overlays || [], k)} lite showEnemy showFriendly showIntel showFire showObstacle showSustain showC2 />;
    const sheetTitle = sheet === 'map' ? '방책도 보기' : (OUT.find(([k]) => k === sheet) || [])[1];
    const sheetEl = sheet && (sheet === 'map' || OUT.some(([k]) => k === sheet)) ? createPortal(
      <div role="dialog" aria-modal="true" aria-label={sheet === 'map' ? '방책도 보기' : `${sheetTitle} 작성`} className="war-sheet" style={{ position: 'fixed', inset: 0, zIndex: 400, background: '#F2F4F6', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', height: 56, borderBottom: '1px solid #E5E8EB', background: '#FFFFFF', color: '#191F28' }}>
          <b style={{ fontSize: 16 }}>{sheetTitle}</b>
          <span style={{ fontSize: 13, color: '#6B7684' }}>{coaLabel(coa)} · {sheet === 'map' ? '저장된 층을 겹친 모습 · 보기만 (수정은 3단계 방책수립)' : '자동 저장'}</span>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={closeSheet} aria-label={sheet === 'map' ? '닫기 · 워게임으로' : '닫기 · 결과물 작성으로'} style={{ height: 40, padding: '0 14px', borderRadius: 10, border: '1px solid #6B7684', background: 'transparent', color: '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button>
        </div>
        {sheet === 'map' ? <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>{bigMap(coa)}</div> : <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 16 }}>
          <div style={{ ...card, padding: '12px 16px' }}>{sheet === 'sync' ? syncGrid : sheet === 'fire' ? fireBody : sheet === 'etc' ? etcBody : sustBody}</div>
        </div>}
      </div>, document.body) : null;

    // 보완된 방책
    const revised = w.revised && typeof w.revised === 'object' ? w.revised : {};
    const conceptAll = cs.concept && typeof cs.concept === 'object' ? cs.concept : {};
    // 반영 묶음: 작전개념 (3단계 것 · 여기서 고침) + 「방책수립으로」 (방책도는 3단계 편집기에서 — 판 기록이 남는다)
    // 「방책수립 도/서식에 반영」 묶음 없음 — 방책도는 옆 편집기 (「크게 · 그리기」) 에서 고친다 (교관 2026-10-30)
    const reflectBox = null;

    const coaBtn = (i) => {
      const k = coas[i];
      const on = k !== undefined && k === coa;
      const base = { height: '44px', padding: '0 14px', border: 'none', borderLeft: i ? '1px solid #D1D6DB' : 'none', fontSize: '14px' };
      if (k === undefined) return { disabled: true, title: '방책수립에서 만든 방책이 없습니다', style: { ...base, background: '#F2F4F6', color: '#B0B8C1' } };
      return { onClick: () => { put({ coa: k }); if (mp) mp.setCoa(k); }, 'aria-pressed': on, style: { ...base, background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', fontWeight: on ? '600' : '400' } };
    };
    const enemyBtn = (b) => {
      const on = worst === b;
      return { onClick: () => { if (!readOnly) put({ enemyCoa: b ? 1 : 0 }); }, 'aria-pressed': on, style: { height: '44px', padding: '0 14px', border: 'none', borderLeft: b ? '1px solid #D1D6DB' : 'none', background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', fontSize: '14px', fontWeight: on ? '600' : '400' } };
    };
    // the stage's card: outlined (no layout shift) · cards with flex:1 keep their content height when the page scrolls
    const secStyle = (key, base) => ({ style: base });
    const SEC = { padding: '10px 18px 12px', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', display: 'flex' };

    // 1. 준비 카드의 머리 (order -1 로 맨 앞) · 참조 방책도 메모 (지도는 왼쪽)
    const dot = (ok) => <span aria-label={ok ? '작성함' : '아직'} title={ok ? '작성함' : '아직'} style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: ok ? '#15C47E' : '#FFBD51', margin: '0 6px 2px 2px', verticalAlign: 'middle' }} />;
    const prepHead = <div key="prep-head" style={{ order: -1, flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}><h2 style={{ margin: 0, fontSize: 16 }}>워게임 준비 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>({coaLabel(coa)})</span></h2></div>;
    const refBlock = <div key="ref" style={{ fontSize: 12, color: C.sub, padding: '8px 10px', background: '#F9FAFB', border: `1px solid ${C.line}`, borderRadius: 10 }}><b style={{ color: C.ink }}>참조 방책도</b> — 왼쪽 칸에서 층을 겹쳐 봅니다 (그리기는 「크게 · 그리기」) · 적 방책({worst ? '최위험' : '최유력'}){enemyLine(task.enemyInfo, worst) ? ` · ${enemyLine(task.enemyInfo, worst)}` : ''}<br />{refNote}</div>;

    // 마법사 (교관 2026-10-30 「(가)로 가」): 방책 하나에 대해 1 준비 → 2 실시 → 3 결과물 → 4 보완 을 한 번에 하나씩 · 탭에 그 방책의 진행 (점)
    const STAGES = ['워게임 준비', '워게임 실시', '결과물 작성', '보완된 방책'];
    const doneOf = [true, written > 0, syncCount > 0 || fireCount > 0 || sustCount > 0, filled(revised[coa])]; // eslint-disable-line no-use-before-define
    const goStage = (i) => { put({ stage: i }); setTimeout(() => { const m = document.querySelector('.split-main main') || document.querySelector('main'); if (m) m.scrollTop = 0; }, 0); };
    // 지도 (왼쪽 · 전체 높이): 고른 방책의 저장된 층 모두 + 교관의 적 상황 · 구석에 「크게 보기」 (좁을 때)
    const STAGE_SHORT = ['준비', '실시', '결과물', '보완'];
    if (mp?.hooks) mp.hooks.onPick = (k) => { if (String(k) !== coa) put({ coa: String(k) }); }; // 편집기 머리줄 탭이 워게임 방책도 바꾼다
    const stageBar = mp ? null : (
      <div key="stages" ref={panelRef} className="war-bar" aria-label="워게임 방책 고르기" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '6px 10px', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 16 }}>
        {/* 방책 탭: 3단계 방책수립의 탭과 같은 모양 (gen/COA button#20) — 두 단계가 이어져 보이게 (교관 2026-10-30) */}
        <div role="group" aria-label="워게임 방책" style={{ display: 'flex', gap: 6, flex: 'none' }}>
          {coas.map((k) => { const on = k === coa; return <button key={k} type="button" aria-pressed={on} onClick={() => { put({ coa: k }); if (mp) mp.setCoa(k); }} style={{ height: 44, padding: '0 18px', borderRadius: 10, fontSize: 15, fontWeight: on ? 700 : 500, background: on ? '#E8F3FF' : '#FFFFFF', border: on ? '2px solid #3182F6' : '1px solid #D1D6DB', color: '#191F28', fontFamily: 'inherit', cursor: 'pointer' }}>{coaLabel(k)}</button>; })}
        </div>
        
      </div>
    );
    const navBtn = (label, fn, primary) => <button type="button" onClick={fn} style={{ height: 42, padding: '0 12px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', borderRadius: 10, border: primary ? 'none' : `1px solid ${C.input}`, background: primary ? C.green : '#FFFFFF', color: primary ? '#FFFFFF' : C.ink, fontSize: 14, fontWeight: primary ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer' }}>{label}</button>;
    const stageNav = (i) => (
      <div key="stage-nav" style={{ flexBasis: '100%', display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
        {i > 0 && navBtn(`← ${i}. ${STAGES[i - 1]}`, () => goStage(i - 1), false)}
        <span style={{ flex: 1 }} />
        {i < 3 && navBtn(`${i + 2}. ${STAGES[i + 1]} →`, () => goStage(i + 1), true)}
      </div>
    );

    return {
      steps: v.steps,
      methods: v.methods.map((m, i) => ({ ...m, pick: () => { if (!readOnly) put({ method: i }); }, bg: method === i ? '#3182F6' : '#FFFFFF', fg: method === i ? '#FFFFFF' : '#191F28', fw: method === i ? '600' : '400' })),
      events: Array.from({ length: n }, (_, i) => ({ n: wide ? i + 1 : `사건 ${i + 1}`, ev: v.events[i] ? v.events[i].ev : '시간 · 사건' })),
      outs,
      $t: texts({
        // 카드 번호는 「n. 제목」 — 화면마다 같은 규칙 (교관 2026-10-29)
        '통합전투력운용도표': '결과물 작성', // 카드 제목 번호 없음 (교관 2026-10-30) // 기록표는 시안 제목 그대로 (교관 2026-10-30 「이거 어디갔냐고」)
        '방책수립 도/서식에 반영': `방책수립으로 (${coaLabel(coa)} 수정)`,
        1: coas[0], 2: coas[1] ?? '—', 3: coas[2] ?? '—',
        [`참조 도/서식 · 적 방책(최유력) + ${def ? '방어' : '아군'} 방책 1`]: `참조 도/서식 · 적 방책(${worst ? '최위험' : '최유력'}) + ${def ? '방어' : '아군'} 방책 ${coa}`,
        '저장된 버전을 겹쳐 보며 작성합니다. 수정은 편집기에서 합니다.': refNote,
        '방책 1 워게임 · 3개 사건 기록': readOnly ? `제출한 답안 · 읽기 전용 · 방책 ${coa} ${written}개 사건` : `방책 ${coa} 워게임 · ${written}개 사건 기록${keys ? ` · 결정적 지점 ${keys}` : ''}`
      }),
      $el: (key, idx) => {
        const i = idx && idx[0];
        switch (key) {
          case 'main#3': return { style: { flex: '1', minHeight: '0', boxSizing: 'border-box', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto' } };
          case 'div#4': return { style: { display: 'none' }, 'aria-hidden': true }; // 제목 · 절차 탭 — 단계 바에 있다
          case 'div#10': return { style: { display: 'none' }, 'aria-hidden': true }; // 방책 묶음 — 맨 위 줄로
          case 'section#20': return { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 작은 참조 썸네일 — 1. 워게임 준비 안의 큰 지도로
          case 'button#8': return { title: STAGE_NOTE[i] };
          case 'button:1': return coaBtn(0);
          case 'button:2': return coaBtn(1);
          case 'button:3': return coaBtn(2);
          case 'button#16': return { 'aria-pressed': method === i, title: METHOD_NOTE[i] };
          case 'button:최유력': return enemyBtn(false);
          case 'button:최위험': return enemyBtn(true);
          case 'section#9': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: '10px 24px' }); // 방법 · 적 방책 한 줄 (교관 2026-10-30) — 제목은 prepHead (100 %)
          case 'div#13': case 'div#17': return { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } };
          case 'div#15': case 'div#19': return { style: { display: 'flex', flex: '0 0 auto', border: '1px solid #D1D6DB', borderRadius: '10px', overflow: 'hidden' } }; // 시안처럼 버튼 크기만큼 (칸 끝까지 늘이면 오른쪽이 빈 상자 — 교관 2026-10-30)
          case 'section#26': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '8px' });
          case 'div#39': return { style: { display: 'flex', flexDirection: 'column', gap: '10px' } };
          case 'h2#40': return { style: { margin: 0, fontSize: '16px' } };
          case 'section#38': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '8px' });
          case 'section#52': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '8px' });
          case 'div#53': return { style: { display: 'flex', flexDirection: 'column', gap: '2px' } };
          case 'h2#54': return { style: { margin: 0, fontSize: '16px' } };
          case 'div#21': return { style: { display: 'none' } };
          case 'dc-import#22': return { data: {}, still: true, lite: true };
          case 'a:지도 열기': return { onClick: (e) => { e.preventDefault(); toLayer('friendly'); } };
          // 사건 한 장: 머리줄 (사건 n · 결정적 · ✕) 아래 네 칸 세로 (판 폭 440px — 시안의 가로 4칸은 안 들어간다)
          case 'textarea:시간 및 사건': return { ...field(row(i).time, (x) => setRow(i, { time: x }), readOnly), rows: 1, placeholder: '예: 5월 7일 20:00 적 공격 개시', style: { ...evCell(1), fontWeight: 600, ...(!readOnly && n > 4 ? { paddingRight: 34 } : {}) }, title: '시간 · 사건' };
          case 'textarea:아군 행동': return { ...field(row(i).own, (x) => setRow(i, { own: x }), readOnly), rows: 2, placeholder: '', style: evCell(2), title: '아군 행동' };
          case 'textarea:적 대응': return { ...field(row(i).enemy, (x) => setRow(i, { enemy: x }), readOnly), rows: 2, placeholder: '', style: evCell(3), title: '적 대응' };
          case 'textarea:아군 역대응 및 결과': return { ...field(row(i).counter, (x) => setRow(i, { counter: x }), readOnly), rows: 2, placeholder: '재대응 · 잔존 전투력', style: evCell(4), title: '아군 역대응 · 결과' };
          // 기록표 줄: 삭제 ✕ 칸 하나 더 (머리줄도)
          // 판이 넓으면 (≥ 640px) 시안의 매트릭스 (# · 시간·사건 · 아군 행동 · 적 대응 · 역대응 · 결정적 [· ✕]) — 좁으면 사건 한 장씩 세로 (교관 2026-10-30 「기록표는 매트릭스가 맞는 것 같다」)
          // 머리 줄 글자는 시안 그대로 12px · 굵게 · 회색 (style 을 통째로 바꾸며 빠져 칸 글자보다 큰 16px 보통으로 보였다 — 사용자 2026-11-13 「폰트 정리」)
          case 'div#28': return { style: { display: 'none' }, 'aria-hidden': true }; // 머리줄 없음 · 칸 이름은 묶음 안 왼쪽 제목 칸
          case 'div#35': return { className: 'war-row', style: { position: 'relative', display: 'grid', gridTemplateColumns: matCols, gridTemplateRows: 'repeat(4, auto)', gap: 0, alignItems: 'stretch', padding: '6px 0' } };
          case 'span#36': return { style: { fontSize: '13px', fontWeight: 700, color: C.ink, gridRow: '1 / 5', gridColumn: 1, alignSelf: 'start', paddingTop: '10px' } };
          case 'label#37': return { style: { gridRow: '1 / 5', gridColumn: 4, marginLeft: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, border: `1px solid ${row(i).key ? C.green : '#E5E8EB'}`, borderRadius: '10px', background: row(i).key ? C.greenL : 'transparent', fontSize: 12, color: '#4E5968', cursor: readOnly ? 'default' : 'pointer' } };
          case 'input:결정적 지점': return { checked: !!row(i).key, readOnly, onChange: () => setRow(i, { key: !row(i).key }), disabled: readOnly };
          case 'button:+ 사건 추가': return { onClick: addRow, disabled: readOnly, style: { height: '40px', borderRadius: '10px', border: '1px dashed #B0B8C1', background: 'transparent', fontSize: '14px', color: '#4E5968', opacity: readOnly ? 0.5 : 1 } };
          case 'span#41': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#44': case 'div#50': return { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 국면 4열 — 사건 열 표로
          case 'a#42': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 }; // 칩 없음 — 도표를 카드에 그대로 (교관 「입력은 다 팝업을 여나」)
          case 'a#42_': {
            const oc = outs[i] || {};
            const chipSt = { height: '40px', padding: '0 12px', boxSizing: 'border-box', borderRadius: '999px', fontSize: '12px', fontWeight: '600', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#191F28', background: oc.bg, border: `1.5px solid ${oc.bd}`, flex: '1 1 150px', minWidth: 0 };
            return { href: '#', role: 'button', 'aria-haspopup': 'dialog', onClick: (e) => { e.preventDefault(); openSheet(OUT[i][0]); }, title: `${OUT[i][1]} 작성 창 열기 (${coaLabel(coa)})`, style: { ...chipSt, flex: 'none', height: '46px', borderRadius: '12px', justifyContent: 'space-between', padding: '0 14px', fontSize: '13px' } };
          }
          case 'textarea:보완된 방책': return { ...field(revised[coa], (x) => save({ revised: { ...revised, [coa]: x } }), readOnly), 'aria-label': `방책 ${coa} 보완된 방책`, rows: 6, style: { ...evIn(false), minHeight: 120 } };
          case 'a:방책수립 도/서식에 반영': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 }; // 아래 반영 묶음의 단추로
          default: {
            const c = cellKeys.indexOf(key);
            if (c >= 0) { const k = `${i}-${c}`; return field(sync[k], (x) => putSync({ ...sync, [k]: x }), readOnly); }
            return undefined;
          }
        }
      },
      $after: (key, idx) => {
        if (key === 'div#4') return [stageBar, sheetEl];
        if (key === 'div#17') return prepHead; // 참조 방책도 안내 상자 없음 (교관 2026-10-30 ✕ — 왼쪽 칸에 방책도가 늘 있다)
        if (key === 'input:결정적 지점') return <span key="kl">결정적</span>;
        if (EV_KEY[key]) return evHead(EV_KEY[key]);
        // 빈 서식 3줄이 바탕 — 4줄째부터만 ✕ (교관 2026-10-30)
        if (key === 'label#37' && !readOnly && n > 4) { const ri = idx && idx[0]; return <button key={'del' + ri} type="button" className="war-del" onClick={() => delRow(ri)} aria-label={`사건 ${ri + 1} 삭제`} style={{ position: 'absolute', top: 9, left: 'calc(100% - 64px - 38px)', width: 36, height: 36, padding: 0, borderRadius: 8, border: 'none', background: 'transparent', color: '#8B95A1', fontSize: 18, lineHeight: 1, fontFamily: 'inherit', cursor: 'pointer' }}>×</button>; }

        if (key === 'div#39') return [
          resCard('sync', syncGrid), resCard('fire', fireBody), resCard('sust', sustBody) // 기타 결과물 없음 — 학교 서식이 정해지면 그 이름으로 (교관 2026-10-30 「기타 결과물이 뭔지도 모르겠고」)
        ];
        if (key === 'a#42__' && idx && idx[0] === 1) return <button key="tgt" type="button" onClick={() => nav('Overlay', { layer: 'fire', coa, back: 'Wargame' })} title="지도에 표적을 찍습니다 (화력 층) — 찍은 표적이 통합화력운용도표의 줄이 됩니다" style={{ height: 36, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.green}`, background: '#FFFFFF', color: C.ink, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', alignSelf: 'flex-end', marginTop: -2 }}>↳ 표적 찍기 · 화력 층 편집기{fireCount ? ` (${fireCount})` : ''}</button>;
        if (key === 'textarea:보완된 방책') return reflectBox;
        if (key === 'h2#27') return [
        ];
        return null;
      }
    };
  }, () => ({}));
}

register('Wargame', wargameOf(GenWargame, false));
register('DefWargame', wargameOf(GenDefWargame, true));
