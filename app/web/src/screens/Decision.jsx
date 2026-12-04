// 5단계 방책비교 (Decision / DefDecision) · 6단계 방책승인 (Approve / DefApprove — 같은 시안, 3. 방책승인 카드만; 교관 2026-10-30 「분리하면 안 되나」) → steps.dec { method, pros:{coa:{pro,con}}, crit:[{name, w, vals:{coa}}],
//   recommend, decision, approved, adjust }   (approved = 승인 방책 key, read by 7단계)
//   순위법 / 점수법: 총계 = Σ 가중치 × 순위 (낮을수록 유리) | Σ 가중치 × 점수 (높을수록 유리) → 우선순위
//   평가요소 chips: suggestions from that source (지휘관 계획지침 = 1·2단계 지침 문구, 작전 원칙, 전투수행기능, 방책 특성)
//   warnings: 가중치 합계 ≠ 100 · 순위법 같은 행의 중복 순위 / 범위 밖 순위
import { register } from './registry.jsx';
import GenDecision from './gen/Decision.jsx';
import GenDefDecision from './gen/DefDecision.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, roText } from './common.jsx';
import { S2 } from '../pages/ui.jsx'; // 하나 고르기 = 회색 묶음 (단추 규칙 ① — 화면 검수 2026-11-18)
import { decRank, approvedCoa } from '../../../shared/mdmp.js';

const filled = (x) => (typeof x === 'string' ? x.trim() !== '' : typeof x === 'number' ? !Number.isNaN(x) : false);
const num = (x) => (x === '' || x === null || x === undefined || Number.isNaN(Number(x)) ? null : Number(x));
const clean = (x) => { const c = String(x).replace(/[^\d.]/g, ''); return c === '' ? '' : /\.$/.test(c) ? c : Number(c); };
const fmt = (x) => String(Math.round(x * 100) / 100);
const NUM = { height: '44px', boxSizing: 'border-box', padding: '0 6px', border: '1px solid #D1D6DB', borderRadius: '10px', fontSize: '14px', textAlign: 'center', fontFamily: "'IBM Plex Mono', monospace" };
// 모범답안 (방책 하나) 에서 숨기는 비교표 칸: 방책 머리 · 방책 점수 입력 · 총계 줄 · 우선순위 줄
const KEY_ONE_HIDE = new Set(['span#25', 'span#26', 'span#27', 'input:방책 1', 'input:방책 2', 'input:방책 3', 'div#29', 'div#35', 'span#41']);
const chipBtn = { height: 36, padding: '0 12px', borderRadius: 999, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 12, color: C.ink };

// 승인 방책 = 6단계 「승인 방책」 칩으로 고른 것 (1순위라도 학생이 직접 고른다 — 교관 2026-10-30 ㅇㅇ) · 안 골랐으면 결심 글의 「방책 n」
//   규칙은 shared/mdmp.js approvedCoa 하나 (채점 · 교관 보기와 같게)
export { approvedCoa };

function decisionOf(Gen, def, approveMode = false) { // approveMode: 6단계 화면 (안의 approve(k) 와 이름이 겹치지 않게)
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { sub, store, readOnly } = ctx;
    const d = sub.steps.dec || {};
    const rcv = sub.steps.rcv || {}, msn = sub.steps.msn || {};
    const cs = sub.steps.coa || {};
    const coas = Array.isArray(cs.coas) && cs.coas.length ? cs.coas.map(String) : ['1', '2', '3'];
    // 방책 수만큼 (최대 5) — 셋보다 적으면 빈 칸 (—) 으로 셋을 채운다
    // 모범답안 (교관): 방책이 하나라 견주지 않는다 — 5 · 6단계를 한 화면으로: 평가요소 · 가중치 (방책별 칸 · 총계 · 우선순위 없음) ·
    // 승인 방책 장점 · 단점 · 건의 근거 · 지휘관 결심 · 조정 · 보완 (교관 2026-11-01 「방책비교 · 방책승인 해야 해?」 → 1 줄여서 남기기)
    const keyOne = false; // 모범답안도 학생과 같은 5 · 6단계 (사용자 2026-11-12 「왜 방책 비교 승인이 붙어버렸냐」 「다정리해」)
    const cols = keyOne ? [] : coas.slice(0, 5); // 실제 방책 수만큼 (빈 「—」 칸 없음)
    const tpl = cols.length ? `minmax(0, 1fr) 64px repeat(${cols.length}, 72px)` : 'minmax(0, 1fr) 64px';
    const save = (p) => store.saveStep('dec', p);
    const method = (readOnly ? self.state.method : undefined) ?? (decRank(d) ? 'rank' : 'score'); // 채점 글 (shared/mdmp.js) 과 같은 규칙
    const score = method === 'score';

    // 평가요소 rows (5 empty rows of 가중치 20 until the student writes)
    const crit = Array.isArray(d.crit) ? d.crit : Array.from({ length: 5 }, () => ({ name: '', w: 20, vals: {} }));
    const setCrit = (a) => { if (!readOnly) save({ crit: a }); };
    const setRow = (i, p) => setCrit(crit.map((r, j) => (j === i ? { ...r, ...p } : r)));
    const setVal = (i, k, x) => setRow(i, { vals: { ...(crit[i].vals || {}), [k]: clean(x) } });
    const addCrit = (name) => {
      if (readOnly) return;
      if (name && crit.some((r) => (r.name || '').trim() === name.trim())) { self.setState({ note: `「${name}」 이미 있음` }); return; }
      // 이름 있는 제안은 빈 줄을 먼저 채운다. 「+ 평가요소 추가」 (이름 없음) 는 늘 새 줄. 예전에는 빈 줄에 빈 이름을 다시 넣어 눌러도 그대로였다 (사용자 2026-11-13 「안 눌리네」)
      const e = name ? crit.findIndex((r) => !filled(r.name) && !Object.values(r.vals || {}).some(filled)) : -1;
      if (e >= 0) setRow(e, { name }); else setCrit([...crit, { name, w: '', vals: {} }]);
      self.setState({ note: name ? `「${name}」 추가됨` : '' });
    };
    const delCrit = (i) => setCrit(crit.filter((_, j) => j !== i));

    // 총계 · 우선순위
    const wsum = crit.reduce((s, r) => s + (num(r.w) || 0), 0);
    const totals = cols.map((k) => (k === undefined ? null : crit.reduce((s, r) => s + (num(r.w) || 0) * (num(r.vals?.[k]) || 0), 0)));
    const any = cols.map((k) => k !== undefined && crit.some((r) => num(r.vals?.[k]) !== null));
    const complete = crit.length > 0 && cols.every((k) => k === undefined || crit.every((r) => num(r.vals?.[k]) !== null));
    const live = cols.filter((k) => k !== undefined);
    const bad = new Set(); // rows with duplicate / out-of-range ranks
    if (!score) crit.forEach((r, i) => {
      const xs = live.map((k) => num(r.vals?.[k])).filter((x) => x !== null);
      if (new Set(xs).size !== xs.length || xs.some((x) => x < 1 || x > live.length || !Number.isInteger(x))) bad.add(i);
    });
    const prio = cols.map((k, j) => {
      if (!complete || k === undefined) return null;
      const t = totals[j];
      return 1 + live.filter((_, m) => (score ? totals[m] > t : totals[m] < t)).length;
    });
    const best = prio.findIndex((p) => p === 1);
    const bestK = best >= 0 ? cols[best] : null;

    const warn = [];
    if (wsum !== 100) warn.push(`가중치 합계 ${fmt(wsum)} / 100`);
    if (bad.size) warn.push(`${[...bad].map((i) => i + 1).join(', ')}행: 같은 순위 또는 1~${live.length} 밖 순위`);
    if (crit.some((r) => !filled(r.name))) warn.push('이름 없는 평가요소');
    if (!complete) warn.push(`방책별 ${score ? '점수' : '순위'} 미입력`);

    // 평가요소 출처 → suggestions
    const SRC = [
      ['지휘관 계획지침', [rcv.guide, msn.guide2].filter(filled).join(' · ').split(/[·,;\n]| 및 /).map((x) => x.trim()).filter((x) => x.length >= 2 && x.length <= 40)],
      [def ? '방어작전 원칙' : '공격작전 원칙', def ? ['교란', '융통성', '기동', '집중', '종심', '준비', '경계'] : ['기습', '집중', '템포', '대담성']], // 공격 · 방어 작전의 특성 (교범)
      ['전투수행기능', ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원']],
      ['방책 특성', ['적합성', '실현가능성', '수용성', '차별성', '완전성']] // 방책 선별 기준 다섯 (교범 — 교관 2026-10-30 ㅇㅇ)
    ];
    const open = self.state.src;
    const have = new Set(crit.map((r) => (r.name || '').trim()));
    const picker = open !== undefined && open !== null && SRC[open] ? (
      // 고른 출처의 제안: 회색 상자 안 파란 테두리 버튼 · 넣은 것은 회색 ✓ — 출처 버튼과 구분 (사용자 2026-11-12 「버튼 누르면 또 추가 버튼이 나오는데 컬러 차이가 없어서 이상함」)
      <div style={{ background: '#F2F4F6', borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>{SRC[open][0]}</span>
          <button type="button" onClick={() => self.setState({ src: null })} style={{ height: 32, padding: '0 12px', borderRadius: 8, border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: 12 }}>접기</button>
        </div>
        {open === 0 && !SRC[0][1].length && <span style={{ fontSize: 12, color: C.warn }}>1 · 2단계 계획지침 없음</span>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {SRC[open][1].map((x) => {
            const name = `${SRC[open][0]} — ${x}`;
            const on = have.has(name);
            return <button key={x} disabled={on || readOnly} onClick={() => addCrit(name)} style={{ ...chipBtn, borderRadius: 8, fontSize: 13, ...(on ? { background: '#E5E8EB', border: '1px solid #E5E8EB', color: '#8B95A1' } : { background: '#FFFFFF', border: '1px solid #3182F6', color: '#1B64DA', fontWeight: 600 }) }}>{on ? '✓ ' : '+ '}{x}</button>;
          })}
          <button disabled={readOnly} onClick={() => addCrit(`${SRC[open][0]} — `)} style={{ ...chipBtn, borderRadius: 8, fontSize: 13, borderStyle: 'dashed', background: 'transparent', color: '#4E5968' }}>직접 입력</button>
        </div>
      </div>
    ) : null;

    // 승인 방책
    const appr = approvedCoa(d, coas);
    const decNamed = (String(d.decision || '').match(/방책\s*(\d+)/) || [])[1];
    const approve = (k) => { if (!readOnly) save({ approved: k }); if (ctx.mapPane?.select) ctx.mapPane.select(k); }; // 왼쪽 편집기도 그 방책 // 결심 글은 학생이 쓴다 (자동으로 채우지 않음)
    // 6단계 「승인 방책」 칩 — 칩마다 5단계 결과 (n순위) · 고른 칩이 최종 승인 방책 (결심 글과 달라도 경고 없음)
    // 세 칸 격자 (건의 · 결심 · 조정) 의 맨 위 한 줄 전체 — 격자의 한 칸으로 끼면 넓은 화면에서 가운데 열로 밀리고 조정 칸이 아래로 떨어진다 (2026-11-11)
    const apprChips = (
      <div key="appr" role="group" aria-label="승인 방책" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', gridColumn: '1 / -1', order: -1 }}>
        <span style={{ fontSize: 12, color: C.sub, marginRight: 2 }}>승인 방책</span>
        <span style={S2.segBox()}>
        {coas.map((k) => {
          const j = cols.indexOf(k), p = j >= 0 ? prio[j] : null, on = appr === k;
          return <button key={k} type="button" aria-pressed={on} disabled={readOnly} onClick={() => approve(k)}
            style={S2.seg(on, { height: 40, cursor: readOnly ? 'default' : 'pointer' })}>
            방책 {k}{p ? <span style={{ fontSize: 12, fontWeight: 500, color: C.sub }}>· {p}순위</span> : null}
          </button>;
        })}</span>
      </div>
    );
    const recText = bestK ? `방책 ${bestK} — 비교표 1순위 (${score ? '점수법' : '순위법'} 총계 ${fmt(totals[best])})${filled(d.pros?.[bestK]?.pro) ? ` · 장점: ${d.pros[bestK].pro.trim()}` : ''}` : '';
    const small = { height: 36, padding: '0 10px', borderRadius: 10, fontSize: 12, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink };

    const pros = d.pros && typeof d.pros === 'object' ? d.pros : {};
    const setPro = (k, p) => save({ pros: { ...pros, [k]: { ...(pros[k] || {}), ...p } } });
    const rowPh = (i) => (v.rows[i] ? v.rows[i].ph : `평가요소 ${i + 1}`);

    return {
      modes: v.modes.map((m, i) => {
        const on = (i === 1) === score;
        return { ...m, pick: () => { const x = i ? 'score' : 'rank'; if (readOnly) self.setState({ method: x }); else save({ method: x }); }, bg: on ? '#3182F6' : '#FFFFFF', fg: on ? '#FFFFFF' : '#191F28', fw: on ? '600' : '400' };
      }),
      cois: coas.slice(0, 5).map((n) => ({ n })), chips: (v.chips || []).map((c, j) => (j === 3 ? { ...c, name: '방책 특성' } : c)), // 방책 선별 기준 다섯 (교관 2026-10-30 ㅇㅇ)
      rows: crit.map((r, i) => ({ ph: rowPh(i), w: '' })),
      $t: texts({
        '5~6단계 · 방책비교 · 방책승인': approveMode ? '6단계 · 방책승인' : '5단계 · 방책비교', 'COA Comparison &amp; Approval': approveMode ? 'COA Approval' : 'COA Comparison', // 화면마다 제 단계 이름 (사용자 2026-11-16 「5~6단계 합쳐져 있는거」)
        '방책 1': cols[0] ? `방책 ${cols[0]}` : '—', '방책 2': cols[1] ? `방책 ${cols[1]}` : '—', '방책 3': cols[2] ? `방책 ${cols[2]}` : '—',
        100: fmt(wsum),
        0: any[0] ? fmt(totals[0]) : '0', '0~2': any[1] ? fmt(totals[1]) : '0', '0~3': any[2] ? fmt(totals[2]) : '0',
        '-': prio[0] ? `${prio[0]}순위` : '-', '-~2': prio[1] ? `${prio[1]}순위` : '-', '-~3': prio[2] ? `${prio[2]}순위` : '-',
        '조정 · 보완된 방책 사항은 7단계 명령에 반영됩니다': readOnly ? roText(ctx) : approveMode || keyOne ? undefined : '',
        // 두 화면: 비교 (1 · 2) → 승인 (3 → 1)
        '1. 방책별 장점 · 단점': '방책별 장점 · 단점', '2. 평가요소 · 가중치 비교표': '평가요소 · 가중치 비교표', '3. 방책승인': '방책승인', // 카드 제목 번호 없음 (교관 2026-10-30)
        ...(approveMode ? { '이전 · 방책분석': '이전 · 방책비교' } : keyOne ? { '1. 방책별 장점 · 단점': '승인 방책 장점 · 단점', '2. 평가요소 · 가중치 비교표': '평가요소 · 가중치', '3. 방책승인': '승인 근거 · 결심' } : { '다음 · 명령 완성': '다음 · 방책승인' })
      }),
      $el: (key, idx) => {
        const i = idx && idx[0];
        // 모범답안: 방책별 칸 · 총계 · 우선순위 줄 없음. 학생은 아래 각 칸 처리로 — 예전에는 이 칸들이 switch 안에서 break 로 빠져
        // 학생 비교표의 방책 점수 입력 · 총계 · 우선순위 줄 처리가 하나도 적용되지 않았다 (2026-11-12 고침)
        if (keyOne && KEY_ONE_HIDE.has(key)) return { hidden: true };
        switch (key) {
          case 'main#3': return { style: { flex: '1', minHeight: '0', boxSizing: 'border-box', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto' } };
          case 'section#9': case 'section#16': return approveMode ? { style: { display: 'none' }, 'aria-hidden': true } : undefined; // 시안의 「1. 장점 · 단점」 · 「2. 평가요소 비교표」 — 6단계 (방책승인) 에서는 숨김: 5 · 6단계가 이 화면을 나눠 쓴다
          // 장점 · 단점: 방책마다 한 줄 「방책 n | 장점 | 단점」 (반 가르기 칸에서 카드가 세로로만 쌓여 가로가 비었다 — 교관 2026-10-30 「반응형 전혀 고려 안 된」)
          case 'div#11': return { style: { display: 'flex', flexDirection: 'column', gap: '0' } };
          case 'div#12': return { style: { display: 'grid', gridTemplateColumns: '60px 40px minmax(0, 1fr)', gap: '8px', alignItems: 'stretch', padding: '8px 0', borderTop: i === 0 ? 'none' : '1px solid #F2F4F6' } };
          case 'span#13': return { style: { fontSize: '14px', fontWeight: '700', alignSelf: 'center', gridColumn: '1', gridRow: '1 / 3' } }; // 장점 · 단점 칸은 위아래 한 줄씩 「장점 | 칸」 (사용자 2026-11-13) · 칸 모양은 그대로
          case 'a:이전 · 방책분석': return approveMode ? { href: 'Decision.dc.html' } : undefined;
          case 'a:다음 · 명령 완성': return approveMode || keyOne ? undefined : { href: 'Approve.dc.html' };
          case 'section#42': return approveMode || keyOne ? { style: { background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', display: 'flex', flexDirection: 'column', padding: '10px 18px 12px', gap: '6px', flex: '1 0 auto', minHeight: '240px' } } : { style: { display: 'none' }, 'aria-hidden': true }; // 시안의 「3. 방책승인」 — 5단계 (방책비교) 에서는 숨김: 6단계 · 방책 하나인 모범답안에서만
          // 승인 칩 줄은 제 키만 (auto) · 세 글칸이 남은 높이 — 줄 키를 안 정하면 넓은 화면에서 칩 줄이 남는 높이를 나눠 가져 위가 텅 빈다 (2026-11-11)
          case 'div#44': return approveMode ? { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gridTemplateRows: 'auto', gridAutoRows: 'minmax(0, 1fr)', gap: '10px', flex: '1', minHeight: '0' } } : undefined;
          case 'button#8': return { 'aria-pressed': (i === 1) === score, title: i ? '점수법: 총계 높을수록 유리' : '순위법: 총계 낮을수록 유리' };
          // 장점 · 단점 칸: 파랑 · 빨강 테두리 대신 다른 입력칸과 같은 회색 테두리 (새 색 — 화면 검수 2026-11-18) · 칸 안 「장점 · 단점」 안내 글도 왼쪽 이름표와 같은 말이라 뺌
          case 'textarea#14': return { ...field(pros[coas[i]]?.pro, (x) => setPro(coas[i], { pro: x }), readOnly), placeholder: '', style: { boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #D1D6DB', borderRadius: '10px', fontSize: '14px', color: '#191F28', resize: 'none', background: '#FFFFFF' } };
          case 'textarea#15': return { ...field(pros[coas[i]]?.con, (x) => setPro(coas[i], { con: x }), readOnly), placeholder: '', style: { boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #D1D6DB', borderRadius: '10px', fontSize: '14px', color: '#191F28', resize: 'none', background: '#FFFFFF' } };
          case 'button#21': return { onClick: () => self.setState({ src: open === i ? null : i, note: '' }), 'aria-pressed': open === i, disabled: readOnly, style: { height: '36px', padding: '0 12px', borderRadius: '999px', border: `1px solid ${open === i ? '#191F28' : '#D1D6DB'}`, background: open === i ? '#191F28' : '#FFFFFF', color: open === i ? '#FFFFFF' : '#191F28', fontSize: '12px', fontWeight: open === i ? 700 : 400 } };
          case 'div#28': return { style: { display: 'grid', gridTemplateColumns: tpl, gap: '6px', alignItems: 'center', position: 'relative' } };
          case 'div#22': return { style: { display: 'grid', gridTemplateColumns: tpl, gap: '6px', fontSize: '12px', fontWeight: '600', color: '#4E5968' } };
          case 'div#29': return { style: { display: 'grid', gridTemplateColumns: tpl, gap: '6px', alignItems: 'center', borderTop: '2px solid #191F28', paddingTop: '8px' } };
          case 'div#35': return { style: { display: 'grid', gridTemplateColumns: tpl, gap: '6px', alignItems: 'center' } };
          case 'input:평가요소': return { ...field(crit[i]?.name, (x) => setRow(i, { name: x }), readOnly), style: { height: '44px', boxSizing: 'border-box', padding: '0 40px 0 10px', border: '1px solid #D1D6DB', borderRadius: '10px', fontSize: '13px', minWidth: 0 } };
          case 'input:가중치': return { ...field(crit[i]?.w === undefined ? '' : String(crit[i].w), (x) => setRow(i, { w: clean(x) }), readOnly), style: { ...NUM, ...(wsum !== 100 ? { border: '1px solid #FFBD51', background: '#F9FAFB' } : {}) } };
          case 'input:방책 1': case 'input:방책 2': case 'input:방책 3': {
            const j = Number(key.slice(-1)) - 1, k = cols[j];
            if (k === undefined) return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 }; // 방책이 셋보다 적으면 남는 「방책 n」 입력칸 숨김
            const x = crit[i]?.vals?.[k];
            return { ...field(x === undefined ? '' : String(x), (y) => setVal(i, k, y), readOnly), 'aria-label': `${crit[i]?.name || `평가요소 ${i + 1}`} · 방책 ${k} ${score ? '점수' : '순위'}`, style: { ...NUM, ...(bad.has(i) ? { border: `1px solid ${C.red}`, background: '#F2F4F6' } : {}) } };
          }
          case 'button:+ 평가요소 추가': return { onClick: () => addCrit(''), disabled: readOnly, style: { height: '40px', borderRadius: '10px', border: '1px dashed #B0B8C1', background: 'transparent', fontSize: '13px', color: '#4E5968', opacity: readOnly ? 0.5 : 1 } };
          case 'span#31': return { style: { fontFamily: "'IBM Plex Mono', monospace", textAlign: 'center', fontSize: '14px', color: wsum !== 100 ? C.red : C.ink, fontWeight: wsum !== 100 ? 700 : 400 }, title: '가중치 합계' };
          // 방책이 둘이면 시안의 셋째 칸 (머리 · 총계 · 우선순위) 은 숨긴다
          case 'div#17': return { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } };
          // 제목 줄 = 제목 + 순위법 · 점수법 한 줄 — 「출처: …」 글은 바로 아래 출처 단추 넷과 같은 말이라 뺀다 (좁은 칸에서 제목이 두 줄로 접혔다 — 사용자 2026-11-13 「괴랄하게」)
          case 'span#19': return { hidden: true };
          case 'span#41': return { hidden: true }; // 순위법 · 점수법 설명은 아래 「계산」 줄로 ($after)
          case 'h2#18': return { style: { margin: '0', fontSize: '16px', flex: '1', minWidth: 0, whiteSpace: 'nowrap' } };
          case 'span#27': case 'span#34': return cols[2] === undefined ? { style: { display: 'none' }, 'aria-hidden': true } : undefined; // 시안의 「방책 3」 머리칸 — 방책이 둘이면 숨김
          case 'span#38': case 'span#39': case 'span#40': {
            const j = Number(key.slice(-1)) - 8;
            if (cols[j] === undefined) return { style: { display: 'none' }, 'aria-hidden': true }; // 없는 방책 칸 숨김 (방책이 셋보다 적을 때)
            const top = prio[j] === 1;
            return { style: { textAlign: 'center', fontSize: '14px', color: top ? '#FFFFFF' : '#4E5968', fontWeight: top ? 700 : 400, background: top ? C.green : 'transparent', borderRadius: 8, padding: '2px 0' } };
          }
          case 'textarea:추천 방책과 비교 결과 근거': return { ...field(d.recommend, (x) => save({ recommend: x }), readOnly), ...(keyOne ? { placeholder: '이 방책을 택하는 근거' } : {}) };
          case 'textarea:승인 방책 · 결심 사항': return field(d.decision, (x) => save({ decision: x }), readOnly);
          case 'textarea:지휘관 조정 · 보완 사항': return { ...field(d.adjust, (x) => save({ adjust: x }), readOnly), ...(readOnly ? {} : { placeholder: '지휘관이 조정 · 보완한 사항 — 없으면 「없음」 과 까닭' }) }; // 빈 칸은 누락으로 채점 (사용자 2026-12-04 「넣어야 할거 같은데」)
          default: return undefined;
        }
      },
      $after: (key, idx) => {
        if (key === 'label#45' && approveMode) return apprChips; // 지휘관 결심 칸 바로 위
        // 장점 · 단점 칸 앞 이름 (사용자 2026-11-13 「채우고 나니 어떤 게 어떤 건지 모르겠네」) — 칸 모양은 그대로
        if (key === 'span#13' || key === 'textarea#14') return <span key={'pl' + key} style={{ fontSize: 13, fontWeight: 600, color: '#4E5968', alignSelf: 'center' }}>{key === 'span#13' ? '장점' : '단점'}</span>;
        // 순위법 · 점수법: 비교표 카드 머리줄 (교관 2026-10-30 「평가요소 가중치 비교표에 위치해야겠는데」) — 시안의 맨 위 제목 줄 단추는 제목 줄과 함께 숨는다
        if (key === 'span#19' && !approveMode && !keyOne) return <div key="mode" role="group" aria-label="비교 방법" style={S2.segBox({ flex: 'none', alignSelf: 'center' })}>{['순위법', '점수법'].map((n, j) => { const on = (j === 1) === score; return <button key={n} type="button" aria-pressed={on} onClick={() => { const x = j ? 'score' : 'rank'; if (readOnly) self.setState({ method: x }); else save({ method: x }); }} style={S2.seg(on)}>{n}</button>; })}</div>;
        const i = idx && idx[0];
        const more = cols.slice(3);
        if (more.length) {
          if (key === 'span#27') return more.map((k) => <span key={'h' + k}>방책 {k}</span>);
          if (key === 'input:방책 3') return more.map((k) => { const x = crit[i]?.vals?.[k]; return <input key={'v' + k} inputMode="numeric" aria-label={`${crit[i]?.name || `평가요소 ${i + 1}`} · 방책 ${k} ${score ? '점수' : '순위'}`} {...field(x === undefined ? '' : String(x), (y) => setVal(i, k, y), readOnly)} style={{ ...NUM, minWidth: 0, ...(bad.has(i) ? { border: '1px solid #BC1B2A', background: '#F9FAFB' } : {}) }} />; });
          if (key === 'span#34') return more.map((k, m) => <span key={'t' + k} style={{ fontFamily: "'IBM Plex Mono', monospace", textAlign: 'center', fontSize: '15px', fontWeight: '700' }}>{any[3 + m] ? fmt(totals[3 + m]) : '0'}</span>);
          if (key === 'span#40') return more.map((k, m) => { const p = prio[3 + m]; return <span key={'p' + k} style={{ textAlign: 'center', fontSize: '14px', color: p === 1 ? '#FFFFFF' : '#4E5968', fontWeight: p === 1 ? 700 : 400, background: p === 1 ? C.green : 'transparent', borderRadius: 8, padding: '2px 0' }}>{p ? `${p}순위` : '-'}</span>; });
        }
        // 승인 화면 위 「5단계 비교 결과」 요약 줄 없음 — 시안에 없던 것 (교관 2026-10-30 「원래 없던 내용인데」)
        if (key === 'div#20') return (
          <>
            {picker}
            {self.state.note ? <span role="status" style={{ fontSize: 12, color: /이미/.test(self.state.note) ? C.warn : '#2272EB' }}>{self.state.note}</span> : null}
          </>
        );
        if (key === 'input:평가요소' && !readOnly && crit.length > 1) return (
          <button onClick={() => delCrit(i)} aria-label={`평가요소 ${i + 1} 삭제`} title="이 평가요소 삭제"
            style={{ position: 'absolute', right: `calc(64px + ${cols.length} * 72px + ${cols.length + 1} * 6px + 4px)`, top: 4, width: 36, height: 36, border: 'none', borderRadius: 8, background: 'transparent', color: '#8B95A1', fontSize: 18, lineHeight: 1 }}>×</button>
        );
        if (key === 'span#41' && keyOne) return warn.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12 }}>{warn.map((x) => <span key={x} role="alert" style={{ color: C.warn }}>· {x}</span>)}</div> : null;
        // 우선순위 아래: 시안 설명 글 (span#41) 대신 「제목 | 내용」 두 줄. 계산 방법과 확인 필요 (사용자 2026-11-13 「우선순위 아래 텍스트들 정리」)
        if (key === 'span#41') {
          const cell = { padding: '8px 10px', background: '#F7F8FA', borderRight: '1px solid #E5E8EB', fontWeight: 600, color: '#4E5968', whiteSpace: 'nowrap' };
          const rowS = (first) => ({ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr)', borderTop: first ? 'none' : '1px solid #E5E8EB' });
          return (
            <div style={{ border: '1px solid #E5E8EB', borderRadius: 10, overflow: 'hidden', fontSize: 12, lineHeight: 1.5, marginTop: 4 }}>
              <div style={rowS(true)}>
                <span style={cell}>계산</span>
                <span style={{ padding: '8px 10px', color: C.ink }}>{score ? '가중치 × 점수의 합, 높을수록 1순위' : '가중치 × 순위의 합, 낮을수록 1순위'}</span>
              </div>
              {warn.length > 0 && (
                <div style={rowS(false)}>
                  <span style={cell}>확인 필요</span>
                  <span style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {warn.map((x) => <span key={x} role="alert" style={{ color: /가중치|같은 순위/.test(x) ? C.red : C.warn }}>{x}</span>)}
                  </span>
                </div>
              )}
            </div>
          );
        }
        // 「비교 결과로 작성」 (1순위 방책 · 총계를 건의 칸에 채우는 단추) 없음 — 시안에 없고, 학생이 직접 쓰는 칸 (교관 2026-10-30 「무슨뜻이지?」)
        // 「승인 방책 1 · 2 …」 단추 줄 없음 — 지휘관 결심 칸의 「방책 n」 이 승인 방책 (교관 2026-10-30 「여긴 계속 나에게 답을 안 줄거니?」)
        return null;
      }
    };
  }, () => ({ src: null, note: '' }));
}
register('Decision', decisionOf(GenDecision, false));
register('DefDecision', decisionOf(GenDefDecision, true));
register('Approve', decisionOf(GenDecision, false, true));
register('DefApprove', decisionOf(GenDefDecision, true, true));
