// 3단계 방책수립 (COA / DefCOA) → steps.coa
//   1. 상대적 전투력 비교 4행 → coa.cp[0..3] {own, enemy, ratio, eval} (방책 공통)
//   방책 탭 → coa.coas (기본 1~3) · 「+ 방책 추가」 최대 5개 · 마지막 방책은 2개 이상 남을 때 삭제 가능
//   2. 작전의 틀 구분 → coa.fw[coa] · 구성요소 3칸 → coa.cells[coa][0..2] · 3. 작전개념 → coa.concept[coa]
//   4. 방책 도/서식 8칸 → 선택한 방책의 최신 저장본(sub.overlays · sub.orgs, 'common'은 모든 방책에 해당) · 썸네일은 그 층의 실제 도식
//      칸을 누르면 도/서식 편집기(Overlay ?layer&coa) / 전투편성 편집기(TaskOrg ?coa) · 보관함에서 불러오기 → Library
//   겹쳐 보기: 켠 층의 선택한 방책 도식을 큰 지도에 겹쳐 표시
import { register, AtkMap, DefMap } from './registry.jsx';
import GenCOA from './gen/COA.jsx';
import GenDefCOA from './gen/DefCOA.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';
import { layerData } from './maps.jsx';
import { latestOverlays, needLayers } from '../../../shared/mdmp.js';

const FW = {
  atk: [['시/공간적 구분', ['적지종심 작전', '근접 작전', '후방지역 작전']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]],
  def: [['시/공간적 구분', ['경계지역 작전', '주방어지역 작전', '예비진지 · 역습']], ['전투력 할당에 의한 구분', ['주노력 부대', '보조노력 부대', '예비']], ['작전목적에 의한 구분', ['결정적 작전', '여건조성 작전', '전투력 지속 작전']]]
};
const TL = ['enemy', 'org', 'intel', 'friendly', 'fire', 'obstacle', 'sustain', 'c2']; // order of the prototype tiles
const VT = ['enemy', 'friendly', 'intel', 'fire', 'obstacle', 'sustain', 'c2']; // order of the prototype toggles
const MAX_COA = 5;
const CP_FIELDS = { '아군': 'own', '적': 'enemy', '전투력비': 'ratio', '평가': 'eval' };
const memKey = (sid) => 'mdmp.coaSel.' + sid;
const remember = (sid, k) => { try { localStorage.setItem(memKey(sid), k); } catch { /* storage blocked */ } };
const recall = (sid) => { try { return localStorage.getItem(memKey(sid)); } catch { return null; } };

function latestOrg(orgs = [], coa) {
  let best = null;
  for (const o of orgs) {
    if (o.coa !== coa && o.coa !== 'common') continue;
    if (!best || o.version > best.version || (o.version === best.version && o.id > best.id)) best = o;
  }
  return best;
}

function coaOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { sub, store, readOnly: ro, nav } = ctx;
    const d = sub.steps.coa || {};
    const save = (p) => store.saveStep('coa', p);
    const st = self.state;
    const coas = Array.isArray(d.coas) && d.coas.length ? d.coas.map(String) : ['1', '2', '3'];
    const k = coas.includes(st.k) ? st.k : coas[0];
    const fwAll = d.fw || {}, cellsAll = d.cells || {}, conceptAll = d.concept || {};
    const fwi = Number.isInteger(fwAll[k]) && FW.atk[fwAll[k]] ? fwAll[k] : 0;
    const F = def ? FW.def : FW.atk;
    const cells = Array.isArray(cellsAll[k]) ? cellsAll[k] : [];
    const cp = Array.isArray(d.cp) ? d.cp : [];
    const roNote = () => self.setState({ note: '제출한 답안은 수정할 수 없습니다.' });

    const pickCoa = (n) => { remember(sub.id, n); self.setState({ k: n, note: null }); };
    const addCoa = () => {
      if (ro) return roNote();
      if (coas.length >= MAX_COA) return self.setState({ note: `방책은 최대 ${MAX_COA}개까지 발전합니다 — 방책분석 · 비교 단계에서 모든 방책을 워게임하고 비교해야 하므로 수를 제한합니다. 필요 없는 방책을 삭제한 뒤 추가하세요.` });
      // 비어 있는 가장 작은 번호부터 (1 · 2 를 지우고 더하면 다시 1 · 2) — 번호만 올리면 방책 3 · 4 · 5 가 된다 (교관 2026-10-30 「방책 3, 4, 5 가 뭐냐고」)
      let n = 1;
      while (coas.includes(String(n))) n++;
      n = String(n);
      save({ coas: [...coas, n].sort((a, b) => Number(a) - Number(b)) });
      pickCoa(n);
    };
    // 삭제: 어느 방책이든 (둘은 남긴다) — 탭마다 × (교관 2026-10-29 「왜 방책 3만 나오지」). 번호는 그대로라 사이가 빌 수 있다 (저장된 도/서식이 번호로 묶여 있어서)
    const delCoaOf = (n) => {
      if (ro) return roNote();
      if (coas.length <= 2) return self.setState({ note: '방책은 둘 이상 남겨야 합니다 (방책 비교)' });
      const kept = sub.overlays.filter((o) => o.coa === n).length + sub.orgs.filter((o) => o.coa === n).length;
      const msg = `방책 ${n}을(를) 삭제할까요? 작전의 틀 · 작전개념 입력이 지워집니다.` + (kept ? `
저장된 방책 ${n} 도/서식 ${kept}건은 보관함에 남고, 방책 ${n}을(를) 다시 추가하면 다시 연결됩니다.` : '');
      if (!window.confirm(msg)) return;
      const omit = (o) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== n));
      const rest = coas.filter((x) => x !== n);
      save({ coas: rest, fw: omit(fwAll), cells: omit(cellsAll), concept: omit(conceptAll) });
      if (k === n) pickCoa(rest[rest.length - 1]);
    };
    const canDel = coas.length > 2;

    const setCp = (r, f, x) => {
      const a = [0, 1, 2, 3].map((i) => ({ own: '', enemy: '', ratio: '', eval: '', ...(cp[i] || {}) }));
      a[r] = { ...a[r], [f]: x };
      save({ cp: a });
    };
    const setCell = (i, x) => { const a = [0, 1, 2].map((j) => cells[j] || ''); a[i] = x; save({ cells: { ...cellsAll, [k]: a } }); };

    // 도/서식 of the selected COA
    const latest = latestOverlays(sub.overlays, k);
    const org = latestOrg(sub.orgs, k);
    const data = layerData(sub.overlays, k);
    const savedOf = (key) => (key === 'org' ? org : latest[key]);
    const need = needLayers(ctx.task?.need).map((l) => l.key); // 요구 도/서식 (적 방책 is the instructor's)
    const nSaved = need.filter((key) => savedOf(key)).length;

    // 4. 방책도 — 방책마다 지도 한 장에 층 (전투편성 · 기동 · 화력 …) 을 얹는 것 (교관 2026-10-29 「막무가내로 만들지 말고 생각 좀」: 토글 칩 · 작성 현황 줄 ·
    //    편집기 탭에 같은 층이 세 번 있었고, 그릴 수 없는 큰 지도가 편집기처럼 보였다). 4단계의 참조 도/서식 카드와 같은 꼴 — 썸네일 (저장된 층 전부를 겹친 정지 그림,
    //    누르면 편집기) + 층 목록 (상태 · 누르면 그 층으로 편집기 / 전투편성표) + 「방책도 그리기」 하나. 보관함은 편집기 안 「가져오기」 로 갔다
    const SHEETS = [['org', '전투편성'], ['friendly', '기동 (방책도)'], ['fire', '화력'], ['intel', '정보'], ['obstacle', '방호'], ['sustain', '지속지원'], ['c2', '지휘통제']];
    const Map = def ? DefMap : AtkMap;
    const openSheet = (key) => (key === 'enemy' ? nav('Overlay', { layer: 'enemy' }) : key === 'org' ? nav('TaskOrg', { coa: k }) : nav('Overlay', { layer: key, coa: k }));
    const stateOf = (key) => {
      const o = savedOf(key);
      if (!o) return null;
      if (key === 'org') return `부대 ${(o.units || []).length}`;
      const cnt = o.format === 'geo' ? (o.shapes || []).length : (o.strokes || []).length;
      return `${cnt}개${o.coa === 'common' ? ' · 공통' : ''}`;
    };
    const rowBtn = (key, name, st) => (
      <button key={key} type="button" onClick={() => openSheet(key)} title={key === 'enemy' ? '적 방책 — 교관 제공 (보기)' : `${name} 열기`}
        style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36, padding: '0 10px', borderRadius: 8, border: `1px solid ${C.line}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: st === null ? '#E4C98A' : '#8DB86B', flex: 'none' }} />
        <span style={{ flex: 1, fontWeight: 600 }}>{name}</span>
        <span style={{ fontSize: 12, color: st === null ? '#9A5B00' : C.sub }}>{st === null ? '미작성' : st}</span>
      </button>
    );
    const sheetCard = (
      <section key="sheets" className="coa-of coa-of-last" aria-label={`방책 ${k} 방책도`} style={{ background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 18px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>4. 방책도 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>(방책 {k})</span></h2>
          <span style={{ fontSize: 12, color: C.sub }}>도/서식 {need.length}종 중 {nSaved}종 작성</span>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'stretch', flexWrap: 'wrap' }}>
          <div role="button" tabIndex={0} aria-label={`방책 ${k} 방책도 열기`} onClick={() => openSheet('friendly')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openSheet('friendly'); }}
            style={{ flex: '3 1 420px', minWidth: 280, minHeight: 'clamp(300px, 46vh, 520px)', borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}`, background: '#E6EAE0', position: 'relative', cursor: 'pointer' }}>
            <Map data={data} still showEnemy showFriendly showIntel showFire showObstacle showSustain showC2 />
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '4px 8px', background: 'rgba(31,42,36,0.78)', color: '#FFFFFF', fontSize: 11, pointerEvents: 'none' }}>{nSaved ? `저장된 ${nSaved}종을 겹친 모습 · 누르면 편집기` : '아직 그린 것이 없습니다 · 누르면 편집기'}</div>
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 300, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {rowBtn('enemy', '적 방책', '교관 제공')}
            {SHEETS.filter(([key]) => need.includes(key)).map(([key, name]) => rowBtn(key, name, stateOf(key)))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" onClick={() => openSheet('friendly')} style={{ height: 44, padding: '0 16px', borderRadius: 8, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>✎ 방책도 그리기</button>
          {/* 도/서식 보관함은 여기서 눈에 보이게 연다 — 편집기 레일의 「가져오기」 만으로는 안 보인다 (교관 2026-10-30 「도서식보관함 어디갔냐고 · 안 보이잖아」) */}
          <button type="button" onClick={() => nav('Library', { coa: k })} style={{ height: 44, padding: '0 14px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>도/서식 보관함</button>
        </div>
      </section>
    );

    return {
      coaName: '방책 ' + k,
      coaTabs: coas.map((n) => ({ name: '방책 ' + n, pick: () => pickCoa(n), bg: k === n ? '#F1F5EC' : '#FFFFFF', border: k === n ? '2px solid #4A6B2F' : '1px solid #C2C9BF', fw: k === n ? '700' : '500' })),
      fwTabs: v.fwTabs.map((f, i) => ({
        ...f, on: fwi === i, bg: fwi === i ? '#1F2A24' : '#FFFFFF', fg: fwi === i ? '#FFFFFF' : '#1A211D', bd: fwi === i ? '#1F2A24' : '#C2C9BF', fw: fwi === i ? '700' : '500',
        pick: () => (ro ? roNote() : save({ fw: { ...fwAll, [k]: i } }))
      })),
      fwCells: F[fwi][1].map((n) => ({ label: n })),
      tiles: v.tiles.map((t, i) => {
        const key = TL[i];
        const o = savedOf(key);
        return {
          ...t,
          status: key === 'enemy' ? '교관 제공 · 보기' : o ? `저장됨 v${o.version}${o.coa === 'common' ? ' · 공통' : ''}` : '미작성 · 작성',
          sc2: key === 'enemy' || o ? '#3E5A27' : '#9A5B00', bd: key === 'enemy' || o ? '#D3D8D0' : '#E4C98A', bg: key === 'enemy' || o ? '#FFFFFF' : '#FFFBF2',
          href: key === 'org' ? `TaskOrg.dc.html?coa=${k}` : `Overlay.dc.html?layer=${key}&coa=${k}`
        };
      }),
      $t: texts({
        '겹쳐 보기': `4. 방책 ${k} 방책도 · 도/서식 ${need.length}종 중 ${nSaved}종 저장`,
        // 2 와 3 은 다른 산출물 — 카드를 나눈다 (교관 2026-10-29 「여긴 왜 2, 3번이 묶였어」): 이 카드는 작전의 틀, 작전개념은 $after 의 새 카드
        '2. 작전의 틀 · 3. 작전개념': '2. 작전의 틀',
        '전투력비': '전투력비 (아군 : 적)',
        '도/서식 8종 중 5종 저장됨 · 방책 진술문은 작성하지 않습니다.': `방책 ${k} · 도/서식 ${need.length}종 중 ${nSaved}종 저장됨 · 적 상황은 교관 제공 · 방책 진술문은 작성하지 않습니다.`
      }),
      $el: (key, idx) => {
        // 전투력비는 「아군 : 적」 두 숫자 ($after) — 글 칸은 숨긴다 (교관 2026-10-30 「전투력비는 몇 대 몇 맞지? 근데 그냥 텍스트였네」)
        if (key === 'input:전투력비') return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 };
        if (key === 'input:아군' || key === 'input:적' || key === 'input:평가') {
          const f = CP_FIELDS[key.slice(6)], r = idx[0];
          return field(cp[r]?.[f], (x) => setCp(r, f, x), ro);
        }
        switch (key) {
          case 'button:+ 방책 추가': return { onClick: addCoa, title: coas.length >= MAX_COA ? `최대 ${MAX_COA}개` : undefined };
          case 'input:목표 · 부대 · 과업': case 'input:진지 · 부대 · 과업': return field(cells[idx[0]], (x) => setCell(idx[0], x), ro);
          case 'textarea:방책의 작전개념 — 언제 · 어디서 · 어떤 부대로 · 어떻게 목적을 달성하는가':
          case 'textarea:방책의 작전개념 — 어디서 · 어떤 부대로 · 어떻게 적을 저지·격멸하는가':
            return field(conceptAll[k], (x) => save({ concept: { ...conceptAll, [k]: x } }), ro);
          case 'a:보관함에서 불러오기': return { href: `Library.dc.html?coa=${k}` };
          case 'label#32': return { hidden: true }; // 작전개념 칸은 제 카드 (3.) 로
          case 'div#19': return { className: 'coa-tabs', style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }; // 탭 줄 = 판의 윗변
          case 'section#22': return { className: 'coa-of' }; // 방책별 카드 묶음 (styles.css .coa-of — 교관 2026-10-29 「2 · 3 · 4 가 한 방책 안에 묶여 보이지 않는다」)
          case 'section#33': return { hidden: true }; // 시안의 도/서식 8칸 (빈 썸네일)
          case 'section#49': return { hidden: true }; // 시안의 큰 지도 — 4. 방책도 카드 (sheetCard) 로
          case 'a#38': { const o = savedOf(TL[idx[0]]); return { title: o ? `방책 ${k} · ${o.coa === 'common' ? '공통 · ' : ''}v${o.version} 열기` : `방책 ${k} · 새로 작성` }; }
          case 'div#41': return savedOf('org') ? undefined : { style: { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', opacity: 0.35 } };
          // tile thumbnails: a still image of that layer (적 방책: the 상급부대 투명도) · 겹쳐 보기: a plain movable map
          case 'dc-import#40': return { data, still: true, hq: TL[idx[0]] === 'enemy' };
          default: return undefined;
        }
      },
      $after: (key, idx) => {
        if (key === 'input:전투력비') {
          const rI = idx[0], m = String(cp[rI]?.ratio || '').split(':'), a = (m[0] || '').trim(), b = (m[1] || '').trim();
          const set = (x, y) => setCp(rI, 'ratio', x || y ? `${x} : ${y}` : '');
          const num = { flex: '1 1 0', width: 'auto', minWidth: 0, height: 40, boxSizing: 'border-box', padding: '0 4px', border: '1px solid #C2C9BF', borderRadius: 6, fontSize: 14, color: '#1A211D', fontFamily: 'inherit', background: '#FFFFFF', textAlign: 'center' };
          return (
            <div key="ratio" className="cp-ratio" style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'center', gap: 4, minWidth: 0 }}>
              <input type="number" inputMode="decimal" min={0} step="any" className="cp-num" aria-label="전투력비 아군" placeholder="1" value={a} readOnly={ro} onChange={(e) => set(e.target.value, b)} style={num} />
              <span style={{ fontSize: 14, fontWeight: 700, flex: 'none' }}>:</span>
              <input type="number" inputMode="decimal" min={0} step="any" className="cp-num" aria-label="전투력비 적" placeholder="3" value={b} readOnly={ro} onChange={(e) => set(a, e.target.value)} style={num} />
            </div>
          );
        }
        if (key === 'section#22') return [
          <section key="concept" className="coa-of" style={{ background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 18px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>3. 작전개념 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>(방책 {k})</span></h2>
              <span style={{ fontSize: 12, color: C.sub }}>Concept of Operations</span>
            </div>
            <textarea aria-label={`방책 ${k} 작전개념`} rows={4} placeholder={def ? '방책의 작전개념 — 어디서 · 어떤 부대로 · 어떻게 적을 저지 · 격멸하는가' : '방책의 작전개념 — 언제 · 어디서 · 어떤 부대로 · 어떻게 목적을 달성하는가'}
              {...field(conceptAll[k], (x) => save({ concept: { ...conceptAll, [k]: x } }), ro)}
              style={{ boxSizing: 'border-box', width: '100%', minHeight: 96, padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 8, fontSize: 14, lineHeight: 1.5, fontFamily: 'inherit', color: C.ink, resize: 'vertical', background: ro ? '#F4F5F2' : '#FFFFFF' }} />
          </section>,
          sheetCard
        ];
        // 「+ 방책 추가」 옆에 「방책 n 삭제」 — 지금 선택한 방책 (탭 사이의 × 는 어느 탭 것인지 모호했다, 교관 2026-10-29)
        if (key === 'button:+ 방책 추가' && canDel) {
          return <button key="del" type="button" onClick={() => delCoaOf(k)} title={`선택한 방책 ${k}을(를) 지웁니다 · 방책은 둘 이상 남깁니다`} style={{ height: 48, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 13, color: C.red, flex: 'none' }}>방책 {k} 삭제</button>;
        }
        if (key === 'div#19' && st.note) return <span role="alert" style={{ fontSize: 12, color: C.warn, marginTop: -6 }}>{st.note}</span>;
        return null;
      }
    };
  }, (self, props, ctx) => {
    const sid = ctx?.sub?.id;
    return { k: (ctx?.params?.coa && String(ctx.params.coa)) || (sid ? recall(sid) : null) || '1', note: null };
  });
}
register('COA', coaOf(GenCOA, false));
register('DefCOA', coaOf(GenDefCOA, true));
