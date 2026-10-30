// 4단계 방책분석 (Wargame / DefWargame) → steps.war { stage, coa, method, enemyCoa, rows:{coa:[…]}, sync:{'r-c'}, revised:{coa} }
//   워게임 절차 탭 (준비 · 실시 · 결과물 작성 · 보완된 방책): stored stage; the stage's card is outlined and scrolled into view,
//     준비 shows the 분석 대상 방책 · 적 방책 · 방법 summary, 보완된 방책 shows every COA's 보완 status
//   방책 1~3 = the student's COAs (steps.coa.coas) · 방법 (공격 지대별 / 방어 국면별 기본) · 적 방책 최유력/최위험 → stored
//   참조 도/서식: the selected COA's latest 기동 + 적 방책 (최유력/최위험 by the overlay name, else the latest) on the map;
//     the thumbnail opens a large view, 「지도 열기」 → 도/서식 편집기 (기동 · 그 방책)
//   행동–대응–역대응 기록표 per COA (「+ 사건 추가」, 결정적 지점) · 통합전투력운용도표 6×4 · 결과물 칩 = saved 화력 / 지속지원 도/서식
//   보완된 방책 per COA · 「방책수립 도/서식에 반영」 → 방책수립 (그 방책)
import { register, AtkMap, DefMap } from './registry.jsx';
import { layerData } from './maps.jsx';
import GenWargame from './gen/Wargame.jsx';
import GenDefWargame from './gen/DefWargame.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, Panel } from './common.jsx';
import { latestOverlays } from '../../../shared/mdmp.js';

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

    const stage = Number(get('stage', 1)) || 0;
    const method = Number(get('method', def ? 1 : 0)) || 0;
    const worst = Number(get('enemyCoa', 0)) === 1;
    let coa = String(get('coa', coas[0]));
    if (!coas.includes(coa)) coa = coas[0];
    const big = !!self.state.big;
    self._sec = self._sec || {};
    const focus = (i) => setTimeout(() => { const el = self._sec[STAGE_SECS[i][0]]; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30);

    // 참조 도/서식
    const lo = latestOverlays(sub.overlays || [], coa);
    const fr = lo.friendly;
    // the enemy is the instructor's 상급부대 투명도 (the map draws it); the student's 기동 of this COA on top
    const mapData = { friendly: layerData(sub.overlays || [], coa).friendly };
    const refNote = fr
      ? `상급부대 투명도(적 상황)와 기동 v${fr.version}을(를) 겹쳐 봅니다. 수정은 편집기에서 합니다.`
      : '저장된 기동 도/서식이 없습니다. 「지도 열기」로 편집기에서 작성합니다.';

    // 행동–대응–역대응
    const allRows = w.rows && typeof w.rows === 'object' ? w.rows : {};
    const rows = Array.isArray(allRows[coa]) ? allRows[coa] : [];
    const n = Math.max(3, rows.length);
    const padded = () => Array.from({ length: n }, (_, j) => ({ ...EMPTY_ROW, ...(rows[j] || {}) }));
    const setRow = (i, p) => { if (readOnly) return; const a = padded(); a[i] = { ...a[i], ...p }; save({ rows: { ...allRows, [coa]: a } }); };
    const addRow = () => { if (readOnly) return; save({ rows: { ...allRows, [coa]: [...padded(), { ...EMPTY_ROW }] } }); };
    const row = (i) => rows[i] || EMPTY_ROW;
    const written = rows.filter((r) => r && (filled(r.time) || filled(r.own) || filled(r.enemy) || filled(r.counter))).length;
    const keys = rows.filter((r) => r && r.key).length;

    // 통합전투력운용도표
    const sync = w.sync && typeof w.sync === 'object' ? w.sync : {};
    const syncCount = Object.values(sync).filter(filled).length;
    const cellKeys = def ? ['input:적 접근', 'input:전초 · 저지', 'input:주전투 교전', 'input:역습 · 재편성'] : ['input:접적 이동', 'input:돌파', 'input:목표 확보', 'input:재편성'];

    // 결과물 칩 → saved 도/서식 (화력 · 지속지원), 기타 → 도/서식 보관함
    const OUT = [['fire', '통합화력운용도표'], ['sustain', '통합지속지원도표']];
    const outs = v.outs.map((o, i) => {
      if (i >= OUT.length) return o;
      const ov = lo[OUT[i][0]];
      return ov ? { ...o, st: `v${ov.version} · 저장됨`, bg: C.greenL, bd: C.green, sc: '#3E5A27' } : { ...o, st: '미작성', bg: '#FFFFFF', bd: '#C2C9BF', sc: '#59625C' };
    });

    // 보완된 방책
    const revised = w.revised && typeof w.revised === 'object' ? w.revised : {};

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
    const secStyle = (key, base) => ({ ref: (el) => { self._sec[key] = el; }, style: { ...base, ...(STAGE_SECS[stage].includes(key) ? { boxShadow: `0 0 0 2px ${C.green}` } : {}) } });
    const SEC = { padding: '10px 18px 12px', background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: '12px', display: 'flex' };

    const coaLabel = (k) => `방책 ${k}`;
    const prep = (
      <div style={{ flexBasis: '100%' }}>
        <Panel title="워게임 준비 — 분석 대상 · 적 방책 · 방법">
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(coas.length, 3)}, minmax(0, 1fr))`, gap: 8 }}>
            {coas.slice(0, 3).map((k) => {
              const ok = filled(cs.concept?.[k]);
              const f = latestOverlays(sub.overlays || [], k).friendly;
              const r = (Array.isArray(allRows[k]) ? allRows[k] : []).filter((x) => x && (filled(x.own) || filled(x.enemy))).length;
              return (
                <button key={k} onClick={() => put({ coa: k })} aria-pressed={k === coa} style={{ ...card, textAlign: 'left', minHeight: 44, display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, color: C.ink, ...(k === coa ? { border: `1.5px solid ${C.green}`, background: C.greenL } : {}) }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{coaLabel(k)} <span style={{ fontWeight: 400, color: C.sub }}>· 사건 {r}개 · 기동 {f ? `v${f.version}` : '미작성'}</span></span>
                  <span style={{ color: ok ? C.ink : C.warn, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{ok ? cs.concept[k] : '작전개념 미작성 — 방책수립에서 작성'}</span>
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.6 }}>
            <b>적 방책 ({worst ? '최위험' : '최유력'})</b> — {enemyLine(task.enemyInfo, worst) || '적 상황 · 정보에서 확인'}<br />
            <b>워게임 방법</b> — {METHOD_NOTE[method] || METHOD_NOTE[0]}
          </div>
        </Panel>
      </div>
    );
    const bigMap = (
      <div style={{ flexBasis: '100%', height: 360, borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>
        <MapOf def={def} data={mapData} />
      </div>
    );
    const revisedList = (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
        {coas.map((k) => (
          <button key={k} onClick={() => put({ coa: k })} aria-pressed={k === coa} style={{ height: 36, padding: '0 10px', borderRadius: 999, fontSize: 12, background: k === coa ? C.greenL : '#FFFFFF', border: `1.5px solid ${k === coa ? C.green : C.input}`, color: C.ink }}>
            {coaLabel(k)} · {filled(revised[k]) ? '보완 작성됨' : '미작성'}
          </button>
        ))}
        <button onClick={() => nav('Overlay', { layer: 'friendly', coa })} style={{ height: 36, padding: '0 10px', borderRadius: 8, fontSize: 12, background: '#FFFFFF', border: `1px solid ${C.green}`, color: C.ink, marginLeft: 'auto' }}>방책 {coa} 기동 도/서식 {readOnly ? '보기' : '수정'}</button>
      </div>
    );

    return {
      steps: v.steps.map((s, i) => ({ ...s, on: stage === i, pick: () => { put({ stage: i }); focus(i); }, bg: stage === i ? '#1F2A24' : '#FFFFFF', fg: stage === i ? '#FFFFFF' : '#1A211D', bd: stage === i ? '#1F2A24' : '#C2C9BF', fw: stage === i ? '700' : '500' })),
      methods: v.methods.map((m, i) => ({ ...m, pick: () => { if (!readOnly) put({ method: i }); }, bg: method === i ? '#4A6B2F' : '#FFFFFF', fg: method === i ? '#FFFFFF' : '#1A211D', fw: method === i ? '600' : '400' })),
      events: Array.from({ length: n }, (_, i) => ({ n: i + 1, ev: v.events[i] ? v.events[i].ev : '시간 · 사건' })),
      outs,
      $t: texts({
        // 카드 번호는 「n. 제목」 — 화면마다 같은 규칙 (교관 2026-10-29)
        '아군 행동 – 적 대응 – 아군 역대응 기록표': '1. 아군 행동 – 적 대응 – 아군 역대응 기록표', '통합전투력운용도표': '2. 통합전투력운용도표', '보완된 방책': '3. 보완된 방책',
        1: coas[0], 2: coas[1] ?? '—', 3: coas[2] ?? '—',
        [`참조 도/서식 · 적 방책(최유력) + ${def ? '방어' : '아군'} 방책 1`]: `참조 도/서식 · 적 방책(${worst ? '최위험' : '최유력'}) + ${def ? '방어' : '아군'} 방책 ${coa}`,
        '저장된 버전을 겹쳐 보며 작성합니다. 수정은 편집기에서 합니다.': refNote,
        '방책 1 워게임 · 3개 사건 기록': readOnly ? `제출한 답안 · 읽기 전용 · 방책 ${coa} ${written}개 사건` : `방책 ${coa} 워게임 · ${written}개 사건 기록${keys ? ` · 결정적 지점 ${keys}` : ''}`
      }),
      $el: (key, idx) => {
        const i = idx && idx[0];
        switch (key) {
          case 'main#3': return { style: { flex: '1', minHeight: '0', boxSizing: 'border-box', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto' } };
          case 'button#8': return { 'aria-pressed': stage === i, title: STAGE_NOTE[i] };
          case 'button:1': return coaBtn(0);
          case 'button:2': return coaBtn(1);
          case 'button:3': return coaBtn(2);
          case 'button#16': return { 'aria-pressed': method === i, title: METHOD_NOTE[i] };
          case 'button:최유력': return enemyBtn(false);
          case 'button:최위험': return enemyBtn(true);
          case 'section#9': return secStyle(key, { ...SEC, padding: '10px 18px', flexDirection: 'row', alignItems: 'center', gap: '16px', flexWrap: 'wrap' });
          case 'section#20': return secStyle(key, { ...SEC, padding: '8px 14px', flexDirection: 'row', alignItems: 'center', gap: '12px', flexWrap: 'wrap' });
          case 'section#26': return secStyle(key, { ...SEC, flexDirection: 'column', gap: '6px' });
          case 'section#38': return secStyle(key, { ...SEC, flexDirection: 'column', gap: '6px', flex: '1', minHeight: 'auto' });
          case 'section#52': return secStyle(key, { ...SEC, padding: '8px 18px 10px', flexDirection: 'column', gap: '4px' });
          case 'div#21': return { onClick: () => self.setState({ big: !big }), role: 'button', 'aria-label': big ? '참조 지도 접기' : '참조 지도 크게 보기', title: big ? '접기' : '크게 보기', style: { width: '110px', height: '56px', flex: 'none', borderRadius: '6px', overflow: 'hidden', border: `1px solid ${big ? C.green : '#E2E6DF'}`, cursor: 'pointer', position: 'relative' } };
          case 'dc-import#22': return { data: mapData, still: true };
          case 'a:지도 열기': return { onClick: (e) => { e.preventDefault(); nav('Overlay', { layer: 'friendly', coa }); } };
          case 'textarea:시간 및 사건': return field(row(i).time, (x) => setRow(i, { time: x }), readOnly);
          case 'textarea:아군 행동': return field(row(i).own, (x) => setRow(i, { own: x }), readOnly);
          case 'textarea:적 대응': return field(row(i).enemy, (x) => setRow(i, { enemy: x }), readOnly);
          case 'textarea:아군 역대응 및 결과': return field(row(i).counter, (x) => setRow(i, { counter: x }), readOnly);
          case 'label#37': return { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${row(i).key ? C.green : '#E2E6DF'}`, borderRadius: '8px', background: row(i).key ? C.greenL : 'transparent' } };
          case 'input:결정적 지점': return { checked: !!row(i).key, readOnly, onChange: () => setRow(i, { key: !row(i).key }), disabled: readOnly };
          case 'button:+ 사건 추가': return { onClick: addRow, disabled: readOnly, style: { height: '44px', borderRadius: '8px', border: '1px dashed #A9B1A6', background: 'transparent', fontSize: '14px', color: '#59625C', opacity: readOnly ? 0.5 : 1 } };
          case 'a#42': {
            if (i >= OUT.length) return { style: { display: 'none' }, 'aria-hidden': true }; // 기타 결과물 (보관함 링크) — 보관함은 편집기 「가져오기」 로 대체
            return { onClick: (e) => { e.preventDefault(); nav('Overlay', { layer: OUT[i][0], coa }); }, title: `${OUT[i][1]} — 도/서식 편집기 (방책 ${coa})` };
          }
          case 'textarea:보완된 방책': return { ...field(revised[coa], (x) => save({ revised: { ...revised, [coa]: x } }), readOnly), 'aria-label': `방책 ${coa} 보완된 방책`, rows: stage === 3 ? 4 : 2 };
          case 'a:방책수립 도/서식에 반영': return { onClick: (e) => { e.preventDefault(); nav('COA', { coa }); }, title: `방책수립에서 방책 ${coa}의 작전개념 · 도/서식을 수정합니다` };
          default: {
            const c = cellKeys.indexOf(key);
            if (c >= 0) { const k = `${i}-${c}`; return field(sync[k], (x) => save({ sync: { ...sync, [k]: x } }), readOnly); }
            return undefined;
          }
        }
      },
      $after: (key, idx) => {
        if (key === 'div#17' && stage === 0) return prep;
        if (key === 'a:지도 열기' && big) return bigMap;
        if (key === 'div#50' && idx && idx[0] === 5) return <span style={{ fontSize: 12, color: syncCount >= 24 ? '#3E5A27' : C.sub }}>작성 {syncCount} / 24 칸 · 결과물 칩을 누르면 방책 {coa}의 도/서식 편집기가 열립니다</span>;
        if (key === 'textarea:보완된 방책' && stage === 3) return revisedList;
        if (key === 'h2#27' && stage === 1) return <span style={{ fontSize: 12, color: C.sub }}>{STAGE_NOTE[1]} · 방법: {['지대별', '국면별', '혼합형'][method]}</span>;
        return null;
      }
    };
  }, () => ({}));
}

// the large reference map (same data as the thumbnail)
function MapOf({ def, data }) { return def ? <DefMap data={data} showFire={false} showObstacle={false} /> : <AtkMap data={data} showFire={false} showObstacle={false} />; }

register('Wargame', wargameOf(GenWargame, false));
register('DefWargame', wargameOf(GenDefWargame, true));
