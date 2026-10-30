// 4단계 방책분석 (Wargame / DefWargame) → steps.war { stage, coa, method, enemyCoa, rows:{coa:[…]}, sync:{'r-c'}, revised:{coa} }
//   지도 중심 (교관 2026-10-30 「지도가 중심이어야」 「같이 봐야 — 입력은 팝업이 아니라」): main = 지도 (위 · 고른 방책의 층 겹침 · 「크게 보기」) + 경계 (끌어서 지도 높이) + 워게임 판 (아래 · 전체 폭) (styles.css .war-main)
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
import { C, Panel } from './common.jsx';
import { latestOverlays, LAYERS } from '../../../shared/mdmp.js';

const STAGE_SECS = [['section#9', 'section#20'], ['section#26'], ['section#38'], ['section#52']];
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
const card = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 10, padding: '8px 10px' };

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

    const stage = Math.min(3, Math.max(0, Number(get('stage', 0)) || 0));
    const method = Number(get('method', def ? 1 : 0)) || 0;
    const worst = Number(get('enemyCoa', 0)) === 1;
    let coa = String(get('coa', coas[0]));
    if (!coas.includes(coa)) coa = coas[0];
    const coaLabel = (k) => `방책 ${k}`;

    // 참조 도/서식
    const lo = latestOverlays(sub.overlays || [], coa);
    const fr = lo.friendly;
    // the enemy is the instructor's 상급부대 투명도 (the map draws it); the student's 기동 of this COA on top
    // 저장된 층 (적 방책 빼고) 의 이름 · 판 — 「기동 v7」 만이 아니라 겹친 층 모두 (교관 2026-10-30 「왜 기동?」)
    const savedLayers = LAYERS.filter((l) => l.key !== 'enemy' && l.key !== 'org' && lo[l.key]).map((l) => `${l.name.replace(' (방책도)', '')} v${lo[l.key].version}`);
    const refNote = savedLayers.length
      ? `상급부대 투명도(적 상황) 위에 ${coaLabel(coa)}의 저장된 층 (${savedLayers.join(' · ')}) 을 겹쳐 봅니다. 보기만 — 수정은 3단계 방책수립.`
      : `${coaLabel(coa)}에 저장된 층이 없습니다. 3단계 방책수립에서 그립니다.`;

    // 행동–대응–역대응
    const allRows = w.rows && typeof w.rows === 'object' ? w.rows : {};
    const rows = Array.isArray(allRows[coa]) ? allRows[coa] : [];
    const n = Math.max(3, rows.length);
    const padded = () => Array.from({ length: n }, (_, j) => ({ ...EMPTY_ROW, ...(rows[j] || {}) }));
    const setRow = (i, p) => { if (readOnly) return; const a = padded(); a[i] = { ...a[i], ...p }; save({ rows: { ...allRows, [coa]: a } }); };
    const addRow = () => { if (readOnly) return; save({ rows: { ...allRows, [coa]: [...padded(), { ...EMPTY_ROW }] } }); };
    const row = (i) => rows[i] || EMPTY_ROW;
    // 사건 삭제 (교관 2026-10-30 「추가는 있는데 삭제는 없냐」): 줄을 빼고, 그 사건 열 (e{j}) 에 적은 결과물은 한 칸씩 당긴다
    const delRow = (i) => {
      if (readOnly) return;
      const a = padded(); a.splice(i, 1);
      const shift = (m) => { if (!m || typeof m !== 'object') return m; const out = {}; for (const [k, v] of Object.entries(m)) { const mm = k.match(/^(\d+)-e(\d+)$/); if (!mm) { out[k] = v; continue; } const j = Number(mm[2]); if (j === i) continue; out[`${mm[1]}-e${j > i ? j - 1 : j}`] = v; } return out; };
      const sy = w.sync && typeof w.sync === 'object' ? w.sync : {}, su = w.sust && typeof w.sust === 'object' ? w.sust : {};
      save({ rows: { ...allRows, [coa]: a }, sync: { ...sy, [coa]: shift(sy[coa]) }, sust: { ...su, [coa]: shift(su[coa]) } });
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
    const COLS = evCols.length ? evCols.map((e) => ({ key: e.key, label: `${e.i + 1}. ${e.label}` })) : PHASES.map((p, c) => ({ key: String(c), label: p }));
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
    const lsH = (() => { try { const n = Number(localStorage.getItem('mdmp.war.h')); return n >= 160 ? n : 0; } catch { return 0; } })();
    const warH = Number(self.state.warH) || lsH;                 // 지도 높이 (px) — 0 이면 CSS 기본 (42 %)
    const wide = true;                                           // 판이 전체 폭 — 기록표는 늘 시안의 매트릭스
    const handleDown = (e) => {
      if (e.button) return; const main = e.currentTarget.parentElement; if (!main) return; e.preventDefault();
      const r = main.getBoundingClientRect(); let last = null;
      const move = (ev) => { if (ev.pointerId !== e.pointerId) return; last = Math.round(Math.min(r.height - 240, Math.max(160, ev.clientY - r.top - 13))); main.style.setProperty('--war-h', last + 'px'); };
      const up = (ev) => { if (ev.pointerId !== e.pointerId) return; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (last != null) { try { localStorage.setItem('mdmp.war.h', String(last)); } catch { /* 비공개 창 */ } self.setState({ warH: last }); } };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    };
    const sheet = self.state.sheet || null; // 'fire' | 'sust' | null — 열린 작성 창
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
    const SUST_PH = { 보급: '품목 · 양 · 어느 보급소에서', 수송: '수단 · 경로 · 시기', 정비: '우선순위 · 정비소', 의무: '후송 경로 · 구호소' }; // 칸은 국면마다의 운용 (글) — 위치 좌표가 아니다 (교관 2026-10-30 「접적 이동에 위치값 들어가는 거야?」)
    const SYNC_FN = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];
    const syncGrid = (
      <div key="sync-grid" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 12, color: C.sub }}>{colsNote} · 칸 = 그 사건에서 그 기능이 할 일</span>
        <div style={{ display: 'grid', gridTemplateColumns: `100px repeat(${COLS.length}, minmax(0, 1fr))` /* 96px 로 시작하면 반 가르기 CSS 가 시안의 4열로 덮어쓴다 */, gap: 6, alignItems: 'center', overflowX: 'auto' }}>
          <span style={{ fontSize: 12, color: C.sub }}>기능</span>{COLS.map((c) => <span key={c.key} style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={c.label}>{c.label}</span>)}
          {SYNC_FN.map((fn, r) => [<b key={fn} style={{ fontSize: 13 }}>{fn}</b>, ...COLS.map((c) => <input key={fn + c.key} aria-label={`${fn} · ${c.label}`} value={sync[`${r}-${c.key}`] || ''} readOnly={readOnly} onChange={(e) => putSync({ ...sync, [`${r}-${c.key}`]: e.target.value })} style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', height: 40, padding: '0 8px', border: '1px solid #C2C9BF', borderRadius: 6, fontSize: 13, fontFamily: 'inherit', color: C.ink, background: readOnly ? '#F4F5F2' : '#FFFFFF' }} />)])}
        </div>
        <span style={{ fontSize: 12, color: syncCount ? '#3E5A27' : C.sub }}>작성 {syncCount} / {SYNC_FN.length * COLS.length} 칸</span>
      </div>
    );
    const setSust = (k, x) => { if (readOnly) return; save({ sust: { ...sustAll, [coa]: { ...sust, [k]: x } } }); };
    const sustCount = Object.values(sust).filter(filled).length;
    const chipOf = (o, cnt, max) => (cnt >= max && max > 0 ? { ...o, st: '작성 완료', bg: C.greenL, bd: C.green, sc: '#3E5A27' } : cnt > 0 ? { ...o, st: '작성 중', bg: '#FFFBF2', bd: '#E4C98A', sc: '#9A5B00' } : { ...o, st: '미작성', bg: '#FFFFFF', bd: '#C2C9BF', sc: '#59625C' });
    const fireFilled = fireRows.filter((r) => ['means', 'prio', 'dp', 'cond'].some((k) => filled(r[k]))).length;
    const outs = OUT.map(([k, name]) => (k === 'sync' ? chipOf({ name }, syncCount, SYNC_FN.length * COLS.length) : k === 'fire' ? chipOf({ name }, fireCount ? fireFilled : 0, fireCount) : k === 'sust' ? chipOf({ name }, sustCount, SUST_FN.length * COLS.length) : { name, st: etcList.length ? `${etcList.length}장` : '없음', bg: etcList.length ? C.greenL : '#FFFFFF', bd: etcList.length ? C.green : '#C2C9BF', sc: etcList.length ? '#3E5A27' : '#59625C' }));
    const matCols = readOnly || n <= 3 ? '28px 1fr 1fr 1fr 1fr 52px' : '28px 1fr 1fr 1fr 1fr 52px 36px';
    const evIn = (enemy) => ({ gridColumn: wide ? 'auto' : '1 / -1', width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '8px', border: `1px solid ${enemy ? '#E4B9B4' : '#C2C9BF'}`, borderRadius: 8, fontSize: 13, fontFamily: 'inherit', resize: 'none', color: C.ink, background: readOnly ? '#F4F5F2' : enemy ? '#FFFAF9' : '#FFFFFF' });
    const tIn = { width: '100%', minWidth: 0, boxSizing: 'border-box', height: 40, padding: '0 8px', border: '1px solid #C2C9BF', borderRadius: 6, fontSize: 13, fontFamily: 'inherit', color: C.ink, background: readOnly ? '#F4F5F2' : '#FFFFFF' };
    const tHead = { fontSize: 12, color: C.sub, padding: '0 2px' };
    // 작성 창의 본문 — 표적 찍기는 창 안이 아니라 칩 옆 (창 위에 편집기가 또 뜨지 않게)
    const fireBody = (
      <div key="fire" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: C.sub, flex: '1 1 260px' }}>표적은 지도에서 찍습니다 (화력 층 · 원형 · 사각 · 선 표적 · TRP) — 찍은 표적이 줄로 오고, 타격 수단 · 우선순위 · 결심지점 · 결심 조건을 여기서 적습니다</span>
          <span style={{ fontSize: 12, color: fireCount ? '#3E5A27' : C.sub }}>표적 {fireCount}{lo.fire ? ` · 화력 층 v${lo.fire.version}` : ''}</span>
          <button type="button" onClick={() => nav('Overlay', { layer: 'fire', coa, back: 'Wargame' })} title="지도에 표적을 찍습니다 (화력 층) — 찍은 표적이 줄이 됩니다 · 닫으면 여기로" style={{ height: 36, padding: '0 12px', borderRadius: 8, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>표적 찍기 · 화력 층 편집기</button>
        </div>
        {fireRows.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: FIRE_COLS.map(([, , w]) => (w === 1 ? 'minmax(0, 1fr)' : w + 'px')).join(' '), gap: 6, alignItems: 'center' }}>
            {FIRE_COLS.map(([k, n]) => <span key={k} style={tHead}>{n}</span>)}
            {fireRows.map((r) => FIRE_COLS.map(([k, n]) => (k === 'no' || k === 'kind' || k === 'mgrs'
              ? <span key={r.id + k} style={{ fontSize: 13, fontWeight: k === 'no' ? 700 : 400, color: k === 'no' ? C.ink : C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r[k]}>{r[k]}</span>
              : k === 'dp' && evCols.length
                ? <select key={r.id + k} aria-label={`${r.no} ${n}`} value={r[k] || ''} disabled={readOnly} onChange={(e) => setFire(r.id, k, e.target.value)} style={tIn}><option value="">사건 고르기</option>{evCols.map((e) => <option key={e.key} value={`${e.i + 1}. ${e.label}`}>{e.i + 1}. {e.label}</option>)}{r[k] && !evCols.some((e) => `${e.i + 1}. ${e.label}` === r[k]) && <option value={r[k]}>{r[k]}</option>}</select>
                : <input key={r.id + k} aria-label={`${r.no} ${n}`} value={r[k] || ''} readOnly={readOnly} placeholder={k === 'dp' ? '사건 · 결심지점' : ''} onChange={(e) => setFire(r.id, k, e.target.value)} style={tIn} />)))}
          </div>
        ) : <div style={{ padding: '10px 4px', fontSize: 13, color: C.sub }}>{coaLabel(coa)} 화력 층에 찍은 표적이 아직 없습니다. 「표적 찍기」로 지도에 표적을 놓으면 여기 줄이 생깁니다 (닫으면 여기로 돌아옵니다).</div>}
      </div>
    );
    const sustBody = (
      <div key="sust" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: C.sub }}>기능마다 사건 · 국면별 운용 (보급로 · 보급소 · 수송 · 정비 · 환자 후송) — 글로 적습니다</span>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: sustCount ? '#3E5A27' : C.sub }}>작성 {sustCount} / {SUST_FN.length * COLS.length}</span>

        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `72px repeat(${COLS.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'center', overflowX: 'auto' }}>
          <span style={tHead}>기능</span>{COLS.map((c) => <span key={c.key} style={{ ...tHead, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={c.label}>{c.label}</span>)}
          {SUST_FN.map((fn, r) => [<b key={fn} style={{ fontSize: 13 }}>{fn}</b>, ...COLS.map((c, ci) => <input key={fn + c.key} aria-label={`${fn} · ${c.label}`} value={sust[`${r}-${c.key}`] || ''} readOnly={readOnly} placeholder={ci === 0 ? SUST_PH[fn] : ''} onChange={(e) => setSust(`${r}-${c.key}`, e.target.value)} style={tIn} />)])}
        </div>
      </div>
    );

    const etcBody = (
      <div key="etc" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 13, color: C.sub }}>통합전투력운용 · 화력 · 지속지원 말고 더 내는 결과물 (결심지원형판 · 결심지원매트릭스 · 정보수집계획 갱신 · 통제수단 수정 …) — 한 장에 제목과 내용 · 그림은 방책도 편집기의 층에</span>
        {etcList.map((it, i) => (
          <div key={i} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input aria-label={`기타 결과물 ${i + 1} 제목`} value={it.title || ''} readOnly={readOnly} placeholder="제목 (예: 결심지원매트릭스)" onChange={(e) => setEtc(etcList.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} style={{ ...tIn, flex: 1, fontWeight: 700 }} />
              {!readOnly && <button type="button" onClick={() => setEtc(etcList.filter((_, j) => j !== i))} aria-label={`기타 결과물 ${i + 1} 삭제`} style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid #E3C9C5', background: '#FFFFFF', color: '#8C1D17', fontSize: 15, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>✕</button>}
            </div>
            <textarea aria-label={`기타 결과물 ${i + 1} 내용`} rows={6} value={it.text || ''} readOnly={readOnly} placeholder="내용" onChange={(e) => setEtc(etcList.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} style={{ ...evIn(false), gridColumn: 'auto', minHeight: 120 }} />
          </div>
        ))}
        {!readOnly && <button type="button" onClick={() => setEtc([...etcList, { title: '', text: '' }])} style={{ height: 44, borderRadius: 8, border: '1px dashed #A9B1A6', background: 'transparent', fontSize: 14, color: C.sub, fontFamily: 'inherit', cursor: 'pointer' }}>+ 결과물 추가</button>}
      </div>
    );
    // 결과물 카드 (3 결과물 안에 네 개 — 번호 · 제목 · 상태 칩)
    const resCard = (k, body) => { const o = outs[OUT.findIndex(([x]) => x === k)] || {}; const no = OUT.findIndex(([x]) => x === k) + 1; return (
      <div key={'rc' + k} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: '8px 12px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ fontSize: 14 }}>3-{no}. {o.name}</b><span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: o.bg, border: `1px solid ${o.bd}`, color: o.sc }}>{o.st}</span></div>
        {body}
      </div>
    ); };
    const MapV = def ? DefMap : AtkMap;
    const bigMap = (k) => <MapV key={'big' + k} data={layerData(sub.overlays || [], k)} lite showEnemy showFriendly showIntel showFire showObstacle showSustain showC2 />;
    const sheetTitle = sheet === 'map' ? '방책도 보기' : (OUT.find(([k]) => k === sheet) || [])[1];
    const sheetEl = sheet && (sheet === 'map' || OUT.some(([k]) => k === sheet)) ? createPortal(
      <div role="dialog" aria-modal="true" aria-label={sheet === 'map' ? '방책도 보기' : `${sheetTitle} 작성`} className="war-sheet" style={{ position: 'fixed', inset: 0, zIndex: 400, background: '#EEF1EA', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', height: 56, background: '#1F2A24', color: '#FFFFFF' }}>
          <b style={{ fontSize: 16 }}>{sheetTitle}</b>
          <span style={{ fontSize: 13, color: '#C9D1C6' }}>{coaLabel(coa)} · {sheet === 'map' ? '저장된 층을 겹친 모습 · 보기만 (수정은 3단계 방책수립)' : '자동 저장'}</span>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={closeSheet} aria-label={sheet === 'map' ? '닫기 · 워게임으로' : '닫기 · 결과물 작성으로'} style={{ height: 40, padding: '0 14px', borderRadius: 8, border: '1px solid #6B7A6E', background: 'transparent', color: '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button>
        </div>
        {sheet === 'map' ? <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>{bigMap(coa)}</div> : <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 16 }}>
          <div style={{ ...card, padding: '12px 16px' }}>{sheet === 'sync' ? syncGrid : sheet === 'fire' ? fireBody : sheet === 'etc' ? etcBody : sustBody}</div>
        </div>}
      </div>, document.body) : null;

    // 보완된 방책
    const revised = w.revised && typeof w.revised === 'object' ? w.revised : {};
    const conceptAll = cs.concept && typeof cs.concept === 'object' ? cs.concept : {};
    // 반영 묶음: 작전개념 (3단계 것 · 여기서 고침) + 「방책수립으로」 (방책도는 3단계 편집기에서 — 판 기록이 남는다)
    const reflectBox = (
      <div key="concept" style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: `1px solid ${C.line}`, paddingTop: 8, marginTop: 4 }}>
        <b style={{ fontSize: 13 }}>방책수립 도/서식에 반영</b>
        <span style={{ fontSize: 12, color: C.sub }}>{coaLabel(coa)} 작전개념 — 3단계 것과 같은 글 · 여기서 바로 고칩니다</span>
        <textarea aria-label={`${coaLabel(coa)} 작전개념`} rows={4} placeholder="방책수립에서 아직 작전개념을 쓰지 않았습니다" {...field(conceptAll[coa], (x) => store.saveStep('coa', { concept: { ...conceptAll, [coa]: x } }), readOnly)}
          style={{ boxSizing: 'border-box', width: '100%', minHeight: 88, padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 8, fontSize: 14, fontFamily: 'inherit', color: C.ink, background: readOnly ? '#F4F5F2' : '#FFFFFF' }} />
        <span style={{ fontSize: 12, color: C.sub }}>방책도 — 편집기에서 고칩니다 (자동 저장 · 닫으면 여기로 돌아옴 · 판 기록은 편집기에)</span>
        <button type="button" onClick={() => nav('Overlay', { layer: 'friendly', coa, back: 'Wargame' })} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', alignSelf: 'flex-start' }}>{coaLabel(coa)} 방책도 편집기 열기</button>
      </div>
    );

    const coaBtn = (i) => {
      const k = coas[i];
      const on = k !== undefined && k === coa;
      const base = { height: '44px', padding: '0 14px', border: 'none', borderLeft: i ? '1px solid #C2C9BF' : 'none', fontSize: '14px' };
      if (k === undefined) return { disabled: true, title: '방책수립에서 만든 방책이 없습니다', style: { ...base, background: '#F4F5F2', color: '#A9B1A6' } };
      return { onClick: () => put({ coa: k }), 'aria-pressed': on, style: { ...base, background: on ? '#4A6B2F' : '#FFFFFF', color: on ? '#FFFFFF' : '#1A211D', fontWeight: on ? '600' : '400' } };
    };
    const enemyBtn = (b) => {
      const on = worst === b;
      return { onClick: () => { if (!readOnly) put({ enemyCoa: b ? 1 : 0 }); }, 'aria-pressed': on, style: { height: '44px', padding: '0 14px', border: 'none', borderLeft: b ? '1px solid #C2C9BF' : 'none', background: on ? '#4A6B2F' : '#FFFFFF', color: on ? '#FFFFFF' : '#1A211D', fontSize: '14px', fontWeight: on ? '600' : '400' } };
    };
    // the stage's card: outlined (no layout shift) · cards with flex:1 keep their content height when the page scrolls
    const secStyle = (key, base) => ({ style: { ...base, ...(STAGE_SECS[stage].includes(key) ? {} : { display: 'none' }) }, 'aria-hidden': STAGE_SECS[stage].includes(key) ? undefined : true });
    const SEC = { padding: '10px 18px 12px', background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: '12px', display: 'flex' };

    // 1. 준비 카드의 머리 (order -1 로 맨 앞) · 참조 방책도 메모 (지도는 왼쪽)
    const prepHead = <div key="prep-head" style={{ order: -1, display: 'flex', flexDirection: 'column', gap: 2 }}><h2 style={{ margin: 0, fontSize: 16 }}>1. 워게임 준비 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>({coaLabel(coa)})</span></h2><span style={{ fontSize: 12, color: C.sub }}>{STAGE_NOTE[0]}</span></div>;
    const refBlock = <div key="ref" style={{ fontSize: 12, color: C.sub, padding: '8px 10px', background: '#F7F8F5', border: `1px solid ${C.line}`, borderRadius: 8 }}><b style={{ color: C.ink }}>참조 방책도</b> — 왼쪽 지도 · 적 방책({worst ? '최위험' : '최유력'}){enemyLine(task.enemyInfo, worst) ? ` · ${enemyLine(task.enemyInfo, worst)}` : ''}<br />{refNote}</div>;

    // 마법사 (교관 2026-10-30 「(가)로 가」): 방책 하나에 대해 1 준비 → 2 실시 → 3 결과물 → 4 보완 을 한 번에 하나씩 · 탭에 그 방책의 진행 (점)
    const STAGES = ['워게임 준비', '워게임 실시', '결과물 작성', '보완된 방책'];
    const doneOf = [true, written > 0, syncCount > 0 || fireCount > 0 || sustCount > 0, filled(revised[coa])]; // eslint-disable-line no-use-before-define
    const goStage = (i) => { put({ stage: i }); setTimeout(() => { const m = document.querySelector('.split-main main') || document.querySelector('main'); if (m) m.scrollTop = 0; }, 0); };
    // 지도 (왼쪽 · 전체 높이): 고른 방책의 저장된 층 모두 + 교관의 적 상황 · 구석에 「크게 보기」 (좁을 때)
    const mapEl = (
      <div key="map" className="war-map" style={{ position: 'relative', minHeight: 0, borderRadius: 12, overflow: 'hidden', border: '1px solid #D3D8D0', background: '#E6EAE0' }}>
        {def ? <DefMap key={'wm' + coa} data={layerData(sub.overlays || [], coa)} lite showEnemy showFriendly showIntel showFire showObstacle showSustain showC2 /> : <AtkMap key={'wm' + coa} data={layerData(sub.overlays || [], coa)} lite showEnemy showFriendly showIntel showFire showObstacle showSustain showC2 />}
        <div style={{ position: 'absolute', left: 8, top: 8, zIndex: 5, display: 'flex', gap: 6, alignItems: 'center', pointerEvents: 'none' }}>
          <span style={{ padding: '4px 10px', borderRadius: 999, background: '#1F2A24DD', color: '#FFFFFF', fontSize: 12, fontWeight: 700 }}>{coaLabel(coa)} 방책도</span>
          <span style={{ padding: '4px 10px', borderRadius: 999, background: '#FFFFFFDD', color: C.sub, fontSize: 11 }}>{savedLayers.length ? savedLayers.join(' · ') : '저장된 층 없음'}</span>
        </div>
        <button type="button" onClick={() => openSheet('map')} aria-haspopup="dialog" title="전체 화면으로 봅니다 (보기만)" style={{ position: 'absolute', right: 8, bottom: 8, zIndex: 5, height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid #4A6B2F', background: '#FFFFFFEE', color: C.ink, fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>크게 보기</button>
      </div>
    );
    const STAGE_SHORT = ['준비', '실시', '결과물', '보완'];
    const stageBar = (
      <div key="stages" className="war-bar" role="tablist" aria-label="워게임 절차" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '6px 10px', background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: 12 }}>
        <div role="group" aria-label="워게임 방책" style={{ display: 'flex', border: '1px solid #C2C9BF', borderRadius: 8, overflow: 'hidden', flex: 'none' }}>
          {coas.map((k, i) => { const on = k === coa; return <button key={k} type="button" aria-pressed={on} onClick={() => put({ coa: k })} style={{ height: 38, padding: '0 14px', border: 'none', borderLeft: i ? '1px solid #C2C9BF' : 'none', background: on ? '#4A6B2F' : '#FFFFFF', color: on ? '#FFFFFF' : '#1A211D', fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer' }}>{coaLabel(k)}</button>; })}
        </div>
        <div role="group" aria-label="절차" style={{ display: 'flex', gap: 6, flex: '1 1 360px', minWidth: 0 }}>
        {STAGES.map((nm, i) => { const on = stage === i; return (
          <button key={i} type="button" role="tab" aria-selected={on} title={nm} onClick={() => goStage(i)} style={{ flex: '1 1 0', minWidth: 0, height: 38, padding: '0 6px', borderRadius: 8, border: `1px solid ${on ? '#1F2A24' : '#C2C9BF'}`, background: on ? '#1F2A24' : '#FFFFFF', color: on ? '#FFFFFF' : '#1A211D', fontSize: 12, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, whiteSpace: 'nowrap' }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: doneOf[i] ? '#8DB86B' : on ? '#FFFFFF55' : '#E4C98A', flex: 'none' }} />{i + 1} {nm}
          </button>
        ); })}
        </div>
      </div>
    );
    const navBtn = (label, fn, primary) => <button type="button" onClick={fn} style={{ height: 42, padding: '0 12px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', borderRadius: 8, border: primary ? 'none' : `1px solid ${C.input}`, background: primary ? C.green : '#FFFFFF', color: primary ? '#FFFFFF' : C.ink, fontSize: 14, fontWeight: primary ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer' }}>{label}</button>;
    const stageNav = (i) => (
      <div key="stage-nav" style={{ flexBasis: '100%', display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
        {i > 0 && navBtn(`← ${i}. ${STAGES[i - 1]}`, () => goStage(i - 1), false)}
        <span style={{ flex: 1 }} />
        {i < 3 && navBtn(`${i + 2}. ${STAGES[i + 1]} →`, () => goStage(i + 1), true)}
      </div>
    );

    return {
      steps: v.steps.map((s, i) => ({ ...s, on: stage === i, pick: () => { put({ stage: i }); focus(i); }, bg: stage === i ? '#1F2A24' : '#FFFFFF', fg: stage === i ? '#FFFFFF' : '#1A211D', bd: stage === i ? '#1F2A24' : '#C2C9BF', fw: stage === i ? '700' : '500' })),
      methods: v.methods.map((m, i) => ({ ...m, pick: () => { if (!readOnly) put({ method: i }); }, bg: method === i ? '#4A6B2F' : '#FFFFFF', fg: method === i ? '#FFFFFF' : '#1A211D', fw: method === i ? '600' : '400' })),
      events: Array.from({ length: n }, (_, i) => ({ n: wide ? i + 1 : `사건 ${i + 1}`, ev: v.events[i] ? v.events[i].ev : '시간 · 사건' })),
      outs,
      $t: texts({
        // 카드 번호는 「n. 제목」 — 화면마다 같은 규칙 (교관 2026-10-29)
        '아군 행동 – 적 대응 – 아군 역대응 기록표': '2. 워게임 기록표', '통합전투력운용도표': '3. 결과물 작성', '보완된 방책': '4. 보완된 방책', 
        '방책수립 도/서식에 반영': `방책수립으로 (${coaLabel(coa)} 수정)`,
        1: coas[0], 2: coas[1] ?? '—', 3: coas[2] ?? '—',
        [`참조 도/서식 · 적 방책(최유력) + ${def ? '방어' : '아군'} 방책 1`]: `참조 도/서식 · 적 방책(${worst ? '최위험' : '최유력'}) + ${def ? '방어' : '아군'} 방책 ${coa}`,
        '저장된 버전을 겹쳐 보며 작성합니다. 수정은 편집기에서 합니다.': refNote,
        '방책 1 워게임 · 3개 사건 기록': readOnly ? `제출한 답안 · 읽기 전용 · 방책 ${coa} ${written}개 사건` : `방책 ${coa} 워게임 · ${written}개 사건 기록${keys ? ` · 결정적 지점 ${keys}` : ''}`
      }),
      $el: (key, idx) => {
        const i = idx && idx[0];
        switch (key) {
          case 'main#3': return { className: 'war-main', style: { ...(warH ? { '--war-h': warH + 'px' } : {}), flex: '1', minHeight: '0', boxSizing: 'border-box', padding: '8px 10px', display: 'grid', gap: '10px', overflow: 'hidden' } };
          case 'div#4': return { style: { display: 'none' }, 'aria-hidden': true }; // 제목 · 절차 탭 — 단계 바에 있다
          case 'div#10': return { style: { display: 'none' }, 'aria-hidden': true }; // 방책 묶음 — 맨 위 줄로
          case 'section#20': return { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 작은 참조 썸네일 — 1. 워게임 준비 안의 큰 지도로
          case 'button#8': return { 'aria-pressed': stage === i, title: STAGE_NOTE[i] };
          case 'button:1': return coaBtn(0);
          case 'button:2': return coaBtn(1);
          case 'button:3': return coaBtn(2);
          case 'button#16': return { 'aria-pressed': method === i, title: METHOD_NOTE[i] };
          case 'button:최유력': return enemyBtn(false);
          case 'button:최위험': return enemyBtn(true);
          case 'section#9': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '10px' });
          case 'div#13': case 'div#17': return { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } };
          case 'div#15': case 'div#19': return { style: { display: 'flex', flex: '1 1 auto', border: '1px solid #C2C9BF', borderRadius: '8px', overflow: 'hidden' } };
          case 'section#20': return secStyle(key, { ...SEC, padding: '8px 14px', flexDirection: 'row', alignItems: 'center', gap: '12px', flexWrap: 'wrap' });
          case 'section#26': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '8px' });
          case 'div#39': return { style: { display: 'flex', flexDirection: 'column', gap: '10px' } };
          case 'h2#40': return { style: { margin: 0, fontSize: '16px' } };
          case 'section#38': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '8px' });
          case 'section#52': return secStyle(key, { ...SEC, padding: '10px 14px 12px', flexDirection: 'column', gap: '8px' });
          case 'div#53': return { style: { display: 'flex', flexDirection: 'column', gap: '2px' } };
          case 'h2#54': return { style: { margin: 0, fontSize: '16px' } };
          case 'div#21': return { style: { display: 'none' } };
          case 'dc-import#22': return { data: {}, still: true, lite: true };
          case 'a:지도 열기': return { onClick: (e) => { e.preventDefault(); openSheet('map'); } };
          // 사건 한 장: 머리줄 (사건 n · 결정적 · ✕) 아래 네 칸 세로 (판 폭 440px — 시안의 가로 4칸은 안 들어간다)
          case 'textarea:시간 및 사건': return { ...field(row(i).time, (x) => setRow(i, { time: x }), readOnly), rows: wide ? 2 : 1, style: evIn(false), title: '시간 · 사건' };
          case 'textarea:아군 행동': return { ...field(row(i).own, (x) => setRow(i, { own: x }), readOnly), rows: 2, style: evIn(false), title: '아군 행동' };
          case 'textarea:적 대응': return { ...field(row(i).enemy, (x) => setRow(i, { enemy: x }), readOnly), rows: 2, style: evIn(true), title: '적 대응' };
          case 'textarea:아군 역대응 및 결과': return { ...field(row(i).counter, (x) => setRow(i, { counter: x }), readOnly), rows: 2, style: evIn(false), title: '아군 역대응 · 결과' };
          // 기록표 줄: 삭제 ✕ 칸 하나 더 (머리줄도)
          // 판이 넓으면 (≥ 640px) 시안의 매트릭스 (# · 시간·사건 · 아군 행동 · 적 대응 · 역대응 · 결정적 [· ✕]) — 좁으면 사건 한 장씩 세로 (교관 2026-10-30 「기록표는 매트릭스가 맞는 것 같다」)
          case 'div#28': return wide ? { style: { display: 'grid', gridTemplateColumns: matCols, gap: '8px', alignItems: 'center' } } : { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#35': return wide ? { style: { display: 'grid', gridTemplateColumns: matCols, gap: '8px', alignItems: 'stretch' } } : { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: '6px 8px', alignItems: 'center', padding: '8px 10px', border: `1px solid ${row(i).key ? C.green : C.line}`, borderRadius: '10px', background: row(i).key ? '#F3F7EE' : '#FAFBF8' } };
          case 'span#36': return { style: { fontSize: '13px', fontWeight: 700, color: C.ink, alignSelf: wide ? 'center' : undefined } };
          case 'label#37': return wide ? { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${row(i).key ? C.green : '#E2E6DF'}`, borderRadius: '8px', background: row(i).key ? C.greenL : 'transparent', cursor: readOnly ? 'default' : 'pointer' } } : { style: { gridRow: 1, gridColumn: 2, display: 'inline-flex', alignItems: 'center', gap: '4px', height: '30px', padding: '0 8px', border: `1px solid ${row(i).key ? C.green : '#E2E6DF'}`, borderRadius: '8px', background: row(i).key ? C.greenL : '#FFFFFF', fontSize: '12px', cursor: readOnly ? 'default' : 'pointer' } };
          case 'input:결정적 지점': return { checked: !!row(i).key, readOnly, onChange: () => setRow(i, { key: !row(i).key }), disabled: readOnly };
          case 'button:+ 사건 추가': return { onClick: addRow, disabled: readOnly, style: { height: '40px', borderRadius: '8px', border: '1px dashed #A9B1A6', background: 'transparent', fontSize: '14px', color: '#59625C', opacity: readOnly ? 0.5 : 1 } };
          case 'span#41': return { style: { display: 'none' }, 'aria-hidden': true };
          case 'div#44': case 'div#50': return { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 국면 4열 — 사건 열 표로
          case 'a#42': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 }; // 칩 없음 — 도표를 카드에 그대로 (교관 「입력은 다 팝업을 여나」)
          case 'a#42_': {
            const oc = outs[i] || {};
            const chipSt = { height: '40px', padding: '0 12px', boxSizing: 'border-box', borderRadius: '999px', fontSize: '12px', fontWeight: '600', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#1A211D', background: oc.bg, border: `1.5px solid ${oc.bd}`, flex: '1 1 150px', minWidth: 0 };
            return { href: '#', role: 'button', 'aria-haspopup': 'dialog', onClick: (e) => { e.preventDefault(); openSheet(OUT[i][0]); }, title: `${OUT[i][1]} 작성 창 열기 (${coaLabel(coa)})`, style: { ...chipSt, flex: 'none', height: '46px', borderRadius: '10px', justifyContent: 'space-between', padding: '0 14px', fontSize: '13px' } };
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
        if (key === 'div#4') return [mapEl, <div key="handle" className="war-handle" role="separator" aria-orientation="horizontal" aria-label="지도 높이 조절 — 끌어서" title="끌어서 지도 높이 조절" onPointerDown={handleDown} />, stageBar, sheetEl];
        if (key === 'div#17') return [prepHead, refBlock, stageNav(0)];
        if (key === 'input:결정적 지점' && !wide) return <span key="kl">결정적</span>;
        // 빈 서식 3줄이 바탕 — 4줄째부터만 ✕ (교관 2026-10-30)
        if (key === 'label#37' && !readOnly && n > 3) { const ri = idx && idx[0]; return <button key={'del' + ri} type="button" onClick={() => delRow(ri)} aria-label={`사건 ${ri + 1} 삭제`} title="이 사건 줄 삭제" style={{ gridRow: wide ? 'auto' : 1, gridColumn: wide ? 'auto' : 3, width: wide ? 36 : 30, height: wide ? 36 : 30, borderRadius: 8, border: '1px solid #E3C9C5', background: '#FFFFFF', color: '#8C1D17', fontSize: 15, fontFamily: 'inherit', cursor: 'pointer', flex: 'none', alignSelf: 'center' }}>✕</button>; }
        if (key === 'button:+ 사건 추가') return stageNav(1);
        if (key === 'div#39') return [
          resCard('sync', syncGrid), resCard('fire', fireBody), resCard('sust', sustBody), resCard('etc', etcBody), stageNav(2)
        ];
        if (key === 'a#42__' && idx && idx[0] === 1) return <button key="tgt" type="button" onClick={() => nav('Overlay', { layer: 'fire', coa, back: 'Wargame' })} title="지도에 표적을 찍습니다 (화력 층) — 찍은 표적이 통합화력운용도표의 줄이 됩니다" style={{ height: 36, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.green}`, background: '#FFFFFF', color: C.ink, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', alignSelf: 'flex-end', marginTop: -2 }}>↳ 표적 찍기 · 화력 층 편집기{fireCount ? ` (${fireCount})` : ''}</button>;
        if (key === 'h2#54') return <span key="n4" style={{ fontSize: 12, color: C.sub }}>({coaLabel(coa)}) 보완 사항 — 워게임 결과로 무엇을 왜 바꾸는지 (5단계 방책비교에서 봅니다)</span>;
        if (key === 'textarea:보완된 방책') return [reflectBox, stageNav(3)];
        if (key === 'h2#27') return [
          <span key="note" style={{ fontSize: 12, color: C.sub }}>{STAGE_NOTE[1]} · 방법: {['지대별', '국면별', '혼합형'][method]} · 적 방책: {worst ? '최위험' : '최유력'}</span>,
        ];
        return null;
      }
    };
  }, () => ({}));
}

// the large reference map (same data as the thumbnail)
function MapOf({ def, data }) { return def ? <DefMap data={data} still showFire={false} showObstacle={false} /> : <AtkMap data={data} still showFire={false} showObstacle={false} />; }

register('Wargame', wargameOf(GenWargame, false));
register('DefWargame', wargameOf(GenDefWargame, true));
