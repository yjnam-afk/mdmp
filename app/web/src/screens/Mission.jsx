// 2단계 임무분석 (Mission / DefMission) → steps.msn
//   주요 활용자료: 지휘관 최초 계획지침 = steps.rcv.guide · 상급부대 작전계획·명령 = task.hqOrder · 현행작전평가 결과 = task.currentEval
//     상급부대 명령은 문장 단위로 나뉘어 표시 — 문장을 누르면 형광 표시되고 명시과업으로 추가된다(다시 누르면 해제)
//   과업 분석: 명시 · 추정 과업 카드(추가 · 수정 · 삭제) · 「필수」 또는 카드 손잡이(⠿)를 필수과업 칸으로 끌어 지정
//     전술임무과업 · 과업 목적 = 선택한 과업 카드의 값 (msn.tasks[i].tmt · purpose)
//   준수 · 금지 · 사실 및 가정 / 문제규정 · 5W → 임무진술 문장(missionSentence) / 지휘관 의도 · 수정된 계획지침 · CCIR/EEFI
//   필수 산출물 n / 6 = sub.progress (shared/mdmp.js stepOutputs)
import { ask } from '../pages/Dialog.jsx';
import { register } from './registry.jsx';
import GenMission from './gen/Mission.jsx';
import GenDefMission from './gen/DefMission.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, roText } from './common.jsx';
import { missionSentence } from '../../../shared/mdmp.js';
import { echelonOf } from '../../../shared/echelon.js';

// ── 상급부대 명령 원문 → 항(1. 상황 …) → 세부항(가. 나. …) → 문장 단위
function parseOrder(text) {
  const secs = [];
  for (const line of String(text || '').split(/\n/)) {
    const m = line.match(/^\s*(\d+)\.\s*(.*)$/);
    if (m) {
      const r = m[2];
      const t = r.match(/^([^—–:]{1,14}?)\s*[—–:]\s*([\s\S]*)$/) || r.match(/^(\S+)\s*([\s\S]*)$/) || [null, r, ''];
      secs.push({ n: Number(m[1]), title: t[1].trim(), body: t[2].trim() });
    } else if (line.trim()) {
      if (secs.length) secs[secs.length - 1].body += ' ' + line.trim();
      else secs.push({ n: 0, title: '', body: line.trim() });
    }
  }
  return secs;
}
const splitUnits = (s) => {
  const out = [];
  for (const a of String(s).split(/(?=\(\d+\)\s*)/)) for (const b of a.split(/(?<=[다음함임됨요]\.)\s+/)) if (b.trim()) out.push(b.trim());
  return out;
};
// "가. 적: … 나. 우군: …" → [{label, units}]
const subsOf = (body) => String(body).split(/(?<=^|\s)(?=[가-하]\.\s)/).map((x) => x.trim()).filter(Boolean).map((x) => {
  const m = x.match(/^([가-하]\.\s*[^:：.(]{1,16}[:：])\s*([\s\S]*)$/) || x.match(/^([가-하]\.)\s*([\s\S]*)$/);
  return m ? { label: m[1], units: splitUnits(m[2]) } : { label: '', units: splitUnits(x) };
});
// a marked sentence → task text: "(1) D일 06:00 LD 통과" → "D일 06:00 LD 통과"
const cleanUnit = (u) => u.replace(/^\(\d+\)\s*/, '').replace(/[.。]\s*$/, '').trim();

const S_STYLE = {
  div13: { minHeight: '112px', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', background: '#F2F4F6', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px', lineHeight: '1.6' },
  div17: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '4px 20px', fontSize: '13px', lineHeight: '1.6' },
  div41: { border: '1.5px solid #3182F6', borderRadius: '10px', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '6px', background: '#F2F4F6' },
  sec54: { background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 18px 12px', flex: '1', minHeight: '0' },
  span7: { padding: '3px 10px', borderRadius: '999px', background: '#FFE0B0', color: '#C24700', fontSize: '12px', fontWeight: '600' },
  div65: { padding: '8px 12px', borderRadius: '10px', background: '#F2F4F6', fontSize: '14px', lineHeight: '1.5', color: '#4E5968' },
  // 준수 · 금지 · 사실 및 가정 카드: 제목을 다른 카드 제목 (h2 16px 굵게) 과 같게 (사용자 2026-11-12 「폰트 크기 정리」)
  lab3: { background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', display: 'grid', gridTemplateColumns: 'auto 1fr', gridTemplateRows: 'auto 1fr', alignItems: 'baseline', columnGap: '6px', rowGap: '8px', padding: '10px 14px 12px', fontSize: '16px', fontWeight: '700' }
};
const smallBtn = { height: 32, padding: '0 6px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 12, color: C.ink, flex: 'none' };
// 전술임무과업 (교리 목록 — 전술적 임무과업 28개를 대상별 세 묶음으로; 공격 · 방어 · 지연 같은 작전 형태는 과업이 아니라 뺀다, 교관 2026-10-29 「저렇게 많았어?」)
//   카드 안에서 고른다 (msn.tasks[i].tmtName) · 옛 답안의 tmt (예시 칩 번호) 도 읽는다
const TMT_LIST = {
  '적 지향': ['격멸', '격파', '무력화', '제압', '고착', '봉쇄', '차단', '고립', '교란 (와해)', '소탕', '추격', '우회', '유도', '전환', '대정찰'],
  '지형 지향': ['점령', '확보', '탈취', '통제', '고수'],
  '아군 지향': ['엄호', '경계', '화력지원', '화력공격', '돌파구 개척', '연결', '통과', '후속 및 지원', '후속 및 임무인수']
};
const selStyle = { height: 40, padding: '0 8px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 13, fontFamily: 'inherit', color: C.ink, minWidth: 0 };
const W5 = ['who', 'when', 'where', 'what', 'why'];
const W5_LABEL = { who: '[누가]', when: '[언제]', where: '[어디서]', what: '[무엇을]', why: '[왜]' };

function missionOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub, store, readOnly: ro } = ctx;
    const m = sub.steps.msn || {};
    const guide = (sub.steps.rcv || {}).guide || '';
    const save = (p) => store.saveStep('msn', p);
    const tasks = Array.isArray(m.tasks) ? m.tasks : [];
    const st = self.state;
    const sel = st.sel !== undefined && st.sel !== null && st.sel < tasks.length ? st.sel : tasks.length ? 0 : null;
    const cur = sel !== null ? tasks[sel] : null;
    const tmtName = (i) => (i !== null && i !== undefined ? v.tmt[i]?.name : '') || '';
    const tmtOf = (t) => t.tmtName || tmtName(t.tmt);
    const tmtGroups = def ? ['지형 지향', '적 지향', '아군 지향'] : ['적 지향', '지형 지향', '아군 지향'];

    const updateTask = (i, patch) => { if (ro) return; save({ tasks: tasks.map((t, j) => (j === i ? { ...t, ...patch } : t)) }); };
    const addTask = (kind, text = '', src) => {
      if (ro) return;
      const t = { kind, text, essential: false, tmt: null, purpose: '' };
      if (src) t.src = src;
      save({ tasks: [...tasks, t] });
      self.setState({ sel: tasks.length, focus: src ? null : tasks.length, note: null });
    };
    const delTask = async (i) => {
      if (ro) return;
      const t = tasks[i];
      if (t.text && t.text.trim() && !(await ask(`과업 「${t.text.trim()}」 삭제할까요?`, { ok: '삭제', danger: true }))) return;
      save({ tasks: tasks.filter((_, j) => j !== i) });
      self.setState({ sel: sel === null ? null : sel > i ? sel - 1 : sel === i ? null : sel, focus: null });
    };
    const select = (i) => { if (st.sel !== i || st.note) self.setState({ sel: i, note: null }); };
    // 복사해 붙여 넣기 (재검수 결정 2026-11-20 「누르면 옮기기 · 복사해 붙여 넣기 모두 허용」): 여러 줄을 과업 칸에 붙이면 줄마다 과업 하나 —
    //   첫 줄은 이 칸 (비어 있을 때), 나머지는 같은 종류의 새 카드로. 한 줄이거나 칸에 글이 있으면 보통 붙여 넣기
    const pasteTasks = (i) => (e) => {
      if (ro) return;
      const lines = String(e.clipboardData?.getData('text') || '').split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-•·∙▪]|\d+[.)]|[가-힣][.)])\s*/, '').trim()).filter(Boolean);
      const t = tasks[i];
      if (lines.length < 2 || !t || String(t.text || '').trim()) return;
      e.preventDefault();
      const add = lines.slice(1).map((text) => ({ kind: t.kind, text, essential: false, tmt: null, purpose: '' }));
      save({ tasks: [...tasks.slice(0, i), { ...t, text: lines[0] }, ...add, ...tasks.slice(i + 1)] });
      self.setState({ note: `과업 ${lines.length}개를 붙여 넣었습니다`, focus: null });
    };

    // ── 원문 문장 (탭 → 명시과업 추가 / 해제)
    const markedBy = (u) => { const c = cleanUnit(u); return tasks.findIndex((t) => t.src === u || (!t.src && t.kind === '명시' && (t.text || '').trim() === c)); };
    const tapUnit = (u) => {
      if (ro) return;
      // 글을 끌어 고르는 중 (복사하려고) 이면 누름으로 보지 않는다 — 고르고 손을 떼면 그 문장이 과업으로 들어가 버렸다
      if (String(window.getSelection?.() || '').trim()) return;
      const i = markedBy(u);
      if (i >= 0) { save({ tasks: tasks.filter((_, j) => j !== i) }); self.setState({ sel: null }); }
      else addTask('명시', cleanUnit(u), u);
    };
    const Unit = (u, k) => {
      const on = markedBy(u) >= 0;
      return (
        <span key={k} role="button" tabIndex={0} title={ro ? undefined : on ? '명시과업에서 빼기' : '명시과업으로 추가'}
          onClick={() => tapUnit(u)} onKeyDown={(e) => { if (e.key === 'Enter') tapUnit(u); }}
          style={{ cursor: ro ? 'default' : 'pointer', background: on ? '#FFF3E0' : 'transparent', borderBottom: on ? '2px solid #FFA927' : `1px dashed ${C.input}`, borderRadius: 2, padding: '1px 0' }}>{u}</span>
      );
    };
    const units = (list, pre = '') => list.flatMap((u, i) => [i ? ' ' : null, Unit(u, pre + i)]);
    const parts = (subs, pre = '') => subs.flatMap((s, i) => [i ? ' ' : null, s.label ? <span key={pre + 'l' + i}>{s.label} </span> : null, ...units(s.units, pre + i + '-')]);

    const secs = parseOrder(task.hqOrder);
    const sec = (n) => secs.find((x) => x.n === n);
    const s1 = sec(1), s2 = sec(2), s3 = sec(3);
    const s3subs = s3 ? subsOf(s3.body) : [];
    const conceptSub = s3subs.find((x) => /작전개념|개념/.test(x.label));
    // 명시과업의 근거 = 우리 부대(문제지 › 우리 부대) 몫의 예하부대 과업 — not the whole list
    const ours = task.brief?.oursUnit && String(task.brief.ours || '').trim();
    const taskSub = ours ? { label: `예하부대 과업 ${task.brief.oursUnit}:`, units: splitUnits(ours.replace(/\s+/g, ' ')) } : s3subs.find((x) => /과업/.test(x.label));
    const otherSubs = s3subs.filter((x) => x !== conceptSub && x !== taskSub && !/과업/.test(x.label));
    const extra = [
      ...(otherSubs.length ? [{ head: '3. 실시', subs: otherSubs }] : []),
      ...secs.filter((x) => ![1, 2, 3].includes(x.n)).map((x) => ({ head: x.n ? `${x.n}. ${x.title}` : '', subs: subsOf(x.body) }))
    ];
    const cell = (c, i) => <div key={'x' + i}>{c.head && <strong>{c.head}</strong>} {parts(c.subs, 'x' + i + '-')}</div>;

    // ── 과업 카드
    const drag = st.drag;
    const grip = (i) => (ro ? {} : {
      onPointerDown: (e) => { e.preventDefault(); e.stopPropagation(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ } self.setState({ drag: { i, x: e.clientX, y: e.clientY, over: false }, sel: i, note: null }); },
      onPointerMove: (e) => { const d = self.state.drag; if (!d) return; const el = document.elementFromPoint(e.clientX, e.clientY); self.setState({ drag: { ...d, x: e.clientX, y: e.clientY, over: !!el?.closest?.('[data-drop="essential"]') } }); },
      onPointerUp: (e) => { const d = self.state.drag; if (!d) return; const el = document.elementFromPoint(e.clientX, e.clientY); if (el?.closest?.('[data-drop="essential"]')) updateTask(d.i, { essential: true }); self.setState({ drag: null }); },
      onPointerCancel: () => self.setState({ drag: null })
    });
    // 과업 카드 = 과업 하나: 문장 (여러 줄) · 필수 토글 · 삭제 / 전술임무과업 (교리 목록) · 과업 목적 — 전부 카드 안에서 (교관 2026-10-29 「과업분석 UI 변경」)
    const chip = (t, i) => (
      <div key={i} onClick={() => select(i)} style={{ display: 'flex', flexDirection: 'column', gap: 4, borderRadius: 10, padding: '0 6px 6px 0', background: t.kind === '명시' ? '#FFF3E0' : '#F2F4F6', border: `1.5px solid ${sel === i ? C.green : 'transparent'}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 40 }}>
          {chipRow1(t, i)}
        </div>
        {/* 이름표 붙은 두 칸: 전술임무과업 (무엇을) · 목적 (왜) — 교관 2026-10-29 「항목들 정돈」 */}
        <div style={{ display: 'flex', gap: 8, paddingLeft: 22, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
          <label style={{ flex: '0 0 170px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, color: C.sub }}>전술임무과업
            <select aria-label="전술임무과업" value={tmtOf(t)} disabled={ro} onChange={(e) => { select(i); updateTask(i, { tmtName: e.target.value, tmt: null }); }} style={{ ...selStyle, fontWeight: tmtOf(t) ? 600 : 400 }}>
              <option value="">선택</option>
              {tmtGroups.map((g) => <optgroup key={g} label={g}>{TMT_LIST[g].map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>)}
              {tmtOf(t) && !Object.values(TMT_LIST).flat().includes(tmtOf(t)) && <option value={tmtOf(t)}>{tmtOf(t)}</option>}
            </select>
          </label>
          <label style={{ flex: '1 1 200px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, color: C.sub }}>목적
            <input aria-label="과업 목적" placeholder="예: 사단 주공의 측방 보호" {...field(t.purpose, (x) => updateTask(i, { purpose: x }), ro)} onFocus={() => select(i)} style={selStyle} />
          </label>
        </div>
      </div>
    );
    const chipRow1 = (t, i) => (
      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 40, flex: 1, minWidth: 0, opacity: drag && drag.i === i ? 0.5 : 1, boxSizing: 'border-box' }}>
        <span aria-label="필수과업 칸으로 끌기" title="필수과업 칸으로 끌어 지정" {...grip(i)}
          style={{ flex: 'none', width: 22, alignSelf: 'stretch', display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.sub, fontSize: 14, touchAction: 'none', cursor: ro ? 'default' : 'grab', userSelect: 'none' }}>⠿</span>
        <textarea aria-label={`${t.kind}과업`} placeholder="무엇을 · 어디서 · 언제" rows={Math.min(4, Math.max(1, Math.ceil((t.text || '').length / 10)))} autoFocus={st.focus === i} onFocus={() => select(i)} onBlur={() => { if (self.state.focus !== null && self.state.focus !== undefined) self.setState({ focus: null }); }}
          onPaste={pasteTasks(i)} {...field(t.text, (x) => updateTask(i, { text: x }), ro)}
          style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', padding: '10px 0', border: 'none', background: 'transparent', fontSize: 13, lineHeight: 1.4, color: C.ink, outline: 'none', resize: 'none', fontFamily: 'inherit', overflow: 'hidden' }} />
        <button aria-pressed={!!t.essential} title={t.essential ? '필수과업 해제' : '필수과업으로 지정'} onClick={(e) => { e.stopPropagation(); select(i); updateTask(i, { essential: !t.essential }); }}
          style={{ ...smallBtn, ...(t.essential ? { background: C.green, color: '#FFFFFF', border: `1px solid ${C.green}`, fontWeight: 700 } : {}) }}>필수</button>
        {!ro && <button aria-label="과업 삭제" title="과업 삭제" onClick={(e) => { e.stopPropagation(); delTask(i); }} style={{ flex: 'none', width: 30, height: 32, border: 'none', background: 'transparent', fontSize: 17, color: C.sub, padding: 0 }}>×</button>}
      </div>
    );
    const listOf = (kind) => {
      const rows = tasks.map((t, i) => [t, i]).filter(([t]) => t.kind === kind);
      return rows.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{rows.map(([t, i]) => chip(t, i))}</div> : null;
    };
    const ess = tasks.map((t, i) => [t, i]).filter(([t]) => t.essential);
    // 필수과업 띠: 칩 (문장 · 전술임무과업) 이 가로로 — 누르면 그 카드 선택
    const essList = ess.length ? (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {ess.map(([t, i]) => (
          <button key={i} onClick={() => select(i)} style={{ textAlign: 'left', minHeight: 44, maxWidth: '100%', padding: '4px 10px', borderRadius: 8, border: `1.5px solid ${sel === i ? '#191F28' : C.line}`, background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap:1, color: C.ink }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t.text || '내용 없음'}</span>
            <span style={{ fontSize: 12, color: C.sub }}>{t.kind}과업 · {tmtOf(t) || '전술임무과업 미선택'}{t.purpose ? ` · ${t.purpose}` : ''}</span>
          </button>
        ))}
      </div>
    ) : null;
    const ghost = drag ? (
      <div style={{ position: 'fixed', left: drag.x + 8, top: drag.y - 18, zIndex: 50, pointerEvents: 'none', padding: '6px 10px', borderRadius: 8, background: '#FFF3E0', border: `1.5px solid ${C.green}`, fontSize: 13, boxShadow: '0 4px 12px rgba(0,0,0,0.18)', maxWidth: 220, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {tasks[drag.i]?.text || '과업'}{drag.over ? ' → 필수과업' : ''}
      </div>
    ) : null;

    // ── 과업 목록 (태블릿 — 교관 2026-10-29 「끌어와 지정이 이 공간에 적절한지 모르겠다 · 태블릿이다」): 끌기 없음, 명시 · 추정 한 목록,
    //    카드 왼쪽 「명시/추정」 토글 · 오른쪽 「★ 필수」 토글 · 아래 전술임무과업 (무엇을) · 목적 (왜). 필수과업은 맨 위 한 줄 요약
    const tbtn = (on, label, onClick, extra = {}) => (
      <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} disabled={ro} aria-pressed={on} style={{ height: 36, padding: '0 10px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: on ? '#191F28' : '#8B95A1', fontSize: 12, fontWeight: on ? 700 : 600, /* 켜짐은 ★ · 진한 글자 (검은 채움 알약이었다 — 화면 검수 2026-11-18) */ fontFamily: 'inherit', cursor: ro ? 'default' : 'pointer', flex: 'none', whiteSpace: 'nowrap', ...extra }}>{label}</button>
    );
    // 카드 정리 (사용자 2026-11-12 「임무분석 화면 어지럽다」): 한 줄 (명시/추정 · 문장 · ★ · ×) — 전술임무과업 · 목적 칸은 고른 카드만 펼치고,
    //   다른 카드는 채운 값만 작은 글로. 주황 배경 대신 왼쪽 색 띠
    const row = (t, i) => (
      <div key={i} onClick={() => select(i)} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 10, background: '#FFFFFF', border: `1.5px solid ${sel === i ? '#191F28' : C.line}`, borderLeft: `4px solid ${t.kind === '명시' ? '#4E5968' : '#D1D6DB'}` }}> {/* 명시 = 진한 회색 · 추정 = 연한 회색 띠 (주황 띠 — 화면 검수 2026-11-18) */}
        <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
          <button type="button" title={t.kind === '명시' ? '추정과업으로 옮기기' : '명시과업으로 옮기기'} disabled={ro} onClick={(e) => { e.stopPropagation(); select(i); updateTask(i, { kind: t.kind === '명시' ? '추정' : '명시' }); }}
            style={{ height: 36, padding: '0 8px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: t.kind === '명시' ? C.ink : C.sub, fontSize: 12, fontWeight: 700, fontFamily: 'inherit', flex: 'none', cursor: ro ? 'default' : 'pointer' }}>{t.kind}</button>
          <textarea aria-label={`${t.kind}과업`} placeholder="무엇을 · 어디서 · 언제" rows={Math.min(4, Math.max(1, Math.ceil((t.text || '').length / 60)))} autoFocus={st.focus === i} onFocus={() => select(i)}
            onPaste={pasteTasks(i)} {...field(t.text, (x) => updateTask(i, { text: x }), ro)}
            style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 10, background: '#FFFFFF', fontSize: 14, lineHeight: 1.4, color: C.ink, resize: 'none', fontFamily: 'inherit' }} />
          {tbtn(!!t.essential, t.essential ? '★ 필수' : '☆ 필수', () => updateTask(i, { essential: !t.essential }))}
          {!ro && <button type="button" aria-label="과업 삭제" title="과업 삭제" onClick={(e) => { e.stopPropagation(); delTask(i); }} style={{ flex: 'none', width: 36, height: 36, borderRadius: 10, border: 'none', background: 'transparent', fontSize: 20, color: '#8B95A1', padding: 0, cursor: 'pointer' }}>×</button>}
        </div>
      </div>
    );
    const taskList = (
      <div key="ta-list" className="ta-list" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* 필수과업 = 명시 · 추정에서 고른 것 — 맨 위 번호 목록 (교관 2026-10-29 「필수과업은 위로 빼야」), 임무진술의 「무엇을」 로 이어진다 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#F2F4F6' }}> {/* 파랑 테두리 · 초록 제목 · 파랑 번호 → 회색 (화면 검수 2026-11-18) */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><b style={{ fontSize: 14, color: C.ink }}>필수과업</b></div>
          {ess.length ? ess.map(([t, i], n) => (
            <button key={i} type="button" onClick={() => select(i)} style={{ textAlign: 'left', minHeight: 40, padding: '6px 10px', borderRadius: 10, border: `1.5px solid ${sel === i ? C.green : C.line}`, background: '#FFFFFF', display: 'flex', gap: 8, alignItems: 'baseline', fontFamily: 'inherit', cursor: 'pointer' }}>
              <span style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', background: '#4E5968', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>{n + 1}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: C.ink, whiteSpace: 'pre-wrap' }}>{(t.text || '').trim() || '내용 없음'}</span>
            </button>
          )) : null}
        </div>
        {[['명시', '명시과업', '명령서에 적힌 과업'], ['추정', '추정과업', '적히지 않았지만 수행해야 하는 과업']].map(([kind, title, hint]) => {
          const rows = tasks.map((t, i) => [t, i]).filter(([t]) => t.kind === kind);
          return (
            <div key={kind} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 12, border: '1px solid #F2F4F6', background: '#FFFFFF' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><b style={{ fontSize: 14 }}>{title}</b></div>
              {rows.map(([t, i]) => row(t, i))}
              {!ro && <button type="button" aria-label={`${title} 추가`} onClick={() => addTask(kind)} style={{ height: 44, borderRadius: 10, border: `1.5px dashed ${C.input}`, background: '#FFFFFF', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>+ {title} 추가</button>}
            </div>
          );
        })}
        {/* 전술임무과업 · 과업 목적: 원본 시안대로 하나 · 명시 · 추정과업 아래 (과업마다가 아니라 — 사용자 2026-11-12 「전술임무과업은 과업마다 적어야해? 하나 적는거 같은데」) */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', padding: '8px 10px', borderRadius: 12, border: '1px solid #F2F4F6', background: '#FFFFFF' }}>
          <label style={{ flex: '0 0 200px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: C.sub }}><b style={{ fontSize: 14, color: C.ink }}>전술임무과업</b>
            <select aria-label="전술임무과업" value={m.tmtName || ''} disabled={ro} onChange={(e) => save({ tmtName: e.target.value })} style={{ ...selStyle, fontWeight: m.tmtName ? 600 : 400 }}>
              <option value="">선택</option>
              {tmtGroups.map((g) => <optgroup key={g} label={g}>{TMT_LIST[g].map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>)}
              {m.tmtName && !Object.values(TMT_LIST).flat().includes(m.tmtName) && <option value={m.tmtName}>{m.tmtName}</option>}
            </select>
          </label>
          <label style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: C.sub }}><b style={{ fontSize: 14, color: C.ink }}>과업 목적</b>
            <input aria-label="과업 목적" placeholder="예: 사단 주공의 측방 보호" {...field(m.tmtPurpose, (x) => save({ tmtPurpose: x }), ro)} style={selStyle} />
          </label>
        </div>
      </div>
    );

    // ── 임무진술
    const nW = W5.filter((k) => String(m[k] || '').trim()).length;
    const sentence = missionSentence(m) || `${(m.who || '').trim() || W5_LABEL.who}은(는) ${(m.when || '').trim() || W5_LABEL.when} ${(m.where || '').trim() || W5_LABEL.where}에서 ${(m.what || '').trim() || W5_LABEL.what}하여 ${(m.why || '').trim() || W5_LABEL.why}한다.`;
    const prog = sub.progress?.[1];
    const done = prog && prog.have >= prog.req;
    // 「누가」 제안: 문제지의 「우리 부대」 (있으면 「제1대대는」 꼴) 와 작전 부대의 제대 (「중대는 · 대대는 · 연대는」) — 전엔 어느 과제든 '대대는' 이었다
    //   (사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야」). 우리 부대가 없는 대대 과제는 전과 같은 글자
    const whoOurs = String(task.brief?.oursUnit || '').trim();
    const josa = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '은' : '는'; }; // 받침 있으면 「은」
    const sugg = {
      who: [whoOurs ? `${whoOurs}${josa(whoOurs)}` : task.unit, `${echelonOf(task.unit).self}는`],
      when: [(sub.steps.rcv || {}).tH].filter(Boolean),
      what: ess.map(([t]) => t.text).filter(Boolean),
      why: [m.tmtPurpose, ...tasks.map((t) => t.purpose)].map((x) => String(x || '').trim()).filter(Boolean) // 지금 화면은 과업 목적을 하나 (tmtPurpose) 에 쓴다 — 옛 과업마다 목적만 보아 새 답안에는 제안이 안 나왔다 (QA 2026-11-18)
    };
    const w5 = (k) => ({ ...field(m[k], (x) => save({ [k]: x }), ro), list: sugg[k]?.length ? 'msn-' + k : undefined });
    // 여러 줄 칸 (내용만큼 늘어남) + 비어 있으면 제안 (예전 datalist 대신 누르는 칩, 둘까지)
    const wta = (k, ph) => (
      <div key={'wta-' + k} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <textarea aria-label={ph} placeholder={ph} rows={1} {...field(m[k], (x) => save({ [k]: x }), ro)}
          style={{ width: '100%', boxSizing: 'border-box', padding: '10px 10px', border: '1px solid #D1D6DB', borderRadius: 10, fontSize: 14, lineHeight: 1.4, fontFamily: 'inherit', color: '#191F28', resize: 'none', fieldSizing: 'content', minHeight: 44, background: ro ? '#F9FAFB' : '#FFFFFF' }} />
        {!ro && !String(m[k] || '').trim() && sugg[k]?.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{[...new Set(sugg[k])].slice(0, 2).map((x) => <button key={x} type="button" onClick={() => save({ [k]: x })} title="이 글로 채우기" style={{ maxWidth: '100%', minHeight: 32, padding: '4px 10px', borderRadius: 8, border: '1px dashed #B0B8C1', background: '#FFFFFF', fontSize: 13, color: '#4E5968', fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>제안: {x}</button>)}</div>}
      </div>
    );
    const dl = (k) => (sugg[k]?.length ? <datalist id={'msn-' + k}>{[...new Set(sugg[k])].map((x) => <option key={x} value={x} />)}</datalist> : null);

    return {
      tmt: v.tmt.map((x, i) => {
        const on = !!cur && cur.tmt === i;
        return {
          ...x, on, bg: on ? '#191F28' : '#FFFFFF', fg: on ? '#FFFFFF' : '#191F28', bd: on ? '#191F28' : '#D1D6DB', fw: on ? '700' : '500',
          pick: () => {
            if (ro) return;
            if (!cur) { self.setState({ note: '과업 카드를 먼저 선택하세요.' }); return; }
            updateTask(sel, { tmt: cur.tmt === i ? null : i });
          }
        };
      }),
      $t: texts({
        '필수 산출물 0 / 6': prog ? `필수 산출물 ${prog.have} / ${prog.req}` : undefined,
        // the 교관's 요구 산출물 for this step (unchecked ones are not asked)
        '필수 산출물 6종: 문제규정 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI · 사실·가정·제한사항 · 과업 목록': sub.outputs?.[2] ? `필수 산출물 ${sub.outputs[2].length}종: ${sub.outputs[2].map((x) => x.name).join(' · ')}` : undefined,
        '1단계 산출물 · 연결됨': guide.trim() ? '1단계 산출물 · 연결됨' : '1단계 산출물 · 미작성',
        '[지휘관 최초 계획지침 본문이 표시됩니다]': guide.trim() ? guide : '1단계 계획지침 미작성',
        '[현행작전평가 요약 — 아군 전투력 · 진행 중인 작전 · 가용 자산]': task.currentEval || task.brief?.friendly || '현행작전평가 자료 없음',
        '가. 적 [적 상황 본문] 나. 우군 [인접 부대 본문]': s1 ? parts(subsOf(s1.body)) : '',
        '나. 예하부대 과업 제[ ]대대:': taskSub ? taskSub.label : '',
        '[대대 과업 문장]': taskSub ? units(taskSub.units) : '',
        '[연대 임무 진술]': s2 ? parts(subsOf(s2.body)) : '',
        '가. 작전개념': conceptSub ? conceptSub.label : '',
        '[연대장 의도 — 목적 · 주요과업 · 최종상태]': conceptSub ? units(conceptSub.units) : '',
        '펜으로 문장에 밑줄이나 형광 표시를 하면 아래 분석표로 옮겨집니다.': ro ? roText(ctx) : '문장 선택 → 명시과업',
        '과업 카드를 끌어와 지정': '「필수」로 지정',
        // 카드 번호는 「n. 제목」 — 화면마다 같은 규칙 (교관 2026-10-29)
        '문제규정 (Problem Statement)': '문제규정', '1) 준수사항': '준수사항', '2) 금지사항': '금지사항', '3) 사실 및 가정': '사실 및 가정', // 카드 제목 번호 없음 (교관 2026-10-30)
        '5W 요소 0 / 5': `5W 요소 ${nW} / 5`,
        '[누가]은(는) [언제] [어디서] [무엇을] 하여 [왜] 한다.': sentence
      }),
      $el: (key) => {
        switch (key) {
          case 'div#4': return { style: { display: 'none' }, 'aria-hidden': true }; // 제목 줄 · 「필수 산출물 n / 6」 칩 — 단계 바 · 저장 상태와 중복 (교관 2026-10-30 「이건 뭐야」 「아직 삭제 안 되어 있네」)
          case 'span#7': return done ? { style: { ...S_STYLE.span7, background: C.greenL, color: '#2272EB' }, title: `임무분석 필수 산출물 ${prog.req}종 작성 완료` } : { title: (sub.outputs?.[2] || []).filter((x) => !x.done).map((x) => x.name).join(' · ') + ' 미작성' };
          // 반 가르기: 주요 활용자료 (상급부대 명령 · 현행작전평가 = 문제지에 있다 · 1단계 지침 = 내 산출물) 는 빼고 1단계 지침 한 줄만 ($after)
          //   답안 평가 칸 안 (ctx.bare) 도 같다 — 문제지 자료가 답안 위에 끼어 모범답안 화면과 순서가 달랐다 (사용자 2026-11-15 「학생 답안이 교관 모범답안이랑 안 맞는다」)
          case 'section:주요 활용자료': return ctx.split || ctx.bare ? { hidden: true } : undefined;
          case 'div#13': case 'div#28': return { style: { ...S_STYLE.div13, maxHeight: 220, overflowY: 'auto' } };
          case 'span#15': case 'span#30': return { style: { whiteSpace: 'pre-wrap', color: key === 'span#15' && !guide.trim() ? C.sub : undefined } };
          case 'div#17': return { style: { ...S_STYLE.div17, maxHeight: 180, overflowY: 'auto' } };
          case 'span#22': return { style: { background: 'transparent' } };
          case 'div#37': return { style: { display: 'none' } }; // the prototype's sample chip — real cards follow
          case 'button:+ 과업 추가': return { onClick: () => (ro ? self.setState({ note: '제출한 답안은 수정할 수 없습니다.' }) : addTask('명시')), 'aria-label': '명시과업 추가' };
          case 'button:+ 과업 추가~2': return { onClick: () => (ro ? self.setState({ note: '제출한 답안은 수정할 수 없습니다.' }) : addTask('추정')), 'aria-label': '추정과업 추가' };
          // 과업 분석 격자: 필수과업 띠가 위 · 명시 · 추정 카드가 아래 (styles.css .ta-grid — 교관 2026-10-29 「반응형 깨진다 · 과업분석 하다가 만 것 같다」)
          case 'div#34': return { hidden: true }; // 시안의 세 칸 (명시 | 추정 | 필수) 격자 — 대신 $after 의 과업 목록
          case 'div#41': return { className: 'ta-ess', 'data-drop': 'essential', style: { ...S_STYLE.div41, ...(drag ? { border: '1.5px dashed #3182F6', background: drag.over ? '#E8F3FF' : '#F2F4F6' } : {}) } };
          // 시안의 전술임무과업 칩 줄 · 과업 목적 칸은 카드 안으로 들어갔다 — 숨김 (안내 글은 $after 에서 그대로)
          case 'div#44': return { hidden: true };
          case 'input:과업 목적': return { ...field(cur ? cur.purpose : '', (x) => updateTask(sel, { purpose: x }), ro || !cur), placeholder: cur ? '과업 목적' : '과업 카드 미선택' };
          // 준수 · 금지 · 사실 및 가정: 원본처럼 세 칸 한 줄 (styles.css .msn-limits — 아주 좁을 때만 세로) · 「(해야 할 것)」 은 제목 옆 (사용자 2026-11-12 「저렇게 넣는게 맞냐」)
          case 'section#48': return { className: 'msn-limits' };
          case 'label#49': case 'label#51': case 'label#53': return { style: S_STYLE.lab3 };
          case 'span#50': case 'span#52': return { style: { fontSize: 13, fontWeight: 400, color: '#6B7684' } };
          case 'textarea:예: 시간 · 통제선 준수': return field(m.must, (x) => save({ must: x }), ro);
          case 'textarea:예: 사격 금지 지역': return field(m.mustNot, (x) => save({ mustNot: x }), ro);
          case 'textarea:확인된 사실 · 확인되지 않은 가정': return field(m.facts, (x) => save({ facts: x }), ro);
          case 'section#54': return { style: { ...S_STYLE.sec54, flex: '1 0 auto' } };
          case 'span#57': return nW === 5 ? { style: { fontSize: '13px', color: '#2272EB', fontWeight: '600' } } : undefined;
          // 문제규정 · 5W: 한 줄 입력칸이라 긴 글이 칸 밖으로 넘쳤다 (사용자 2026-11-12 「임무진술도 다 삐져나오네」) — 숨기고  의 여러 줄 칸 (내용만큼 늘어남)
          case 'input:해결해야 할 핵심 문제를 한 문장으로': case 'input:부대': case 'input:H시 기준': case 'input:방어 준비 시한': case 'input:목표 · 지역': case 'input:방어 지역 · 지형': case 'input:필수과업': case 'input:목적': return { hidden: true };
          // 5W: 원본처럼 다섯 칸 한 줄 (styles.css .msn-w5 — 좁은 칸에서 두 줄로 쪼개던 것을 뺌, 사용자 2026-11-12 「임무진술 다시」) · 긴 글은 칸 안에서 줄바꿈
          case 'div#59': return { className: 'msn-w5' };
          // 임무진술 카드 한 열 정렬 (사용자 2026-11-12 「열도 안 맞고 빡빡해」): 문제규정 · 5W · 의도 · 계획지침 · CCIR 모두 「이름 | 글칸」 한 줄씩, 이름 열 같은 폭
          case 'label#58': case 'label#67': case 'label#69': case 'label#71': return { className: 'msn-row' };
          case 'div#66': return { className: 'msn-3' };
          case 'span#68': case 'span#70': case 'span#72': return { hidden: true }; // 영어 부제 — 줄이 빡빡했다
          case 'div#65': return nW === 5 ? { style: { ...S_STYLE.div65, color: C.ink } } : undefined;
          case 'textarea:목적 · 주요과업 · 최종상태': return field(m.intent, (x) => save({ intent: x }), ro);
          case 'textarea:방책수립 방향': return field(m.guide2, (x) => save({ guide2: x }), ro);
          case 'textarea:지휘관 중요정보요구 · 아군 필수 보호정보': return field(m.ccir, (x) => save({ ccir: x }), ro);
          default: return undefined;
        }
      },
      $after: (key) => {
        switch (key) {
          // 반 가르기: 주요 활용자료 (1단계 산출물 인용 포함) 는 없다 — 1단계 글은 단계 바의 1단계에서 본다 (교관 2026-10-29 「여기 필요성이 있나」)
          case 'section:주요 활용자료': return null;
          case 'div#25': return extra.length ? extra.map(cell) : null;
          case 'div#34': return taskList;
          case 'div#44': return st.note ? <span role="alert" style={{ fontSize: 12, color: C.warn }}>{st.note}</span> : null;
          case 'input:해결해야 할 핵심 문제를 한 문장으로': return wta('problem', '해결해야 할 핵심 문제를 한 문장으로');
          case 'input:부대': return wta('who', '부대');
          case 'input:H시 기준': case 'input:방어 준비 시한': return wta('when', key.slice(6));
          case 'input:목표 · 지역': case 'input:방어 지역 · 지형': return wta('where', key.slice(6));
          case 'input:필수과업': return wta('what', '필수과업');
          case 'input:목적': return wta('why', '목적');
          default: return null;
        }
      }
    };
  }, () => ({ sel: null, focus: null, drag: null, note: null }));
}
register('Mission', missionOf(GenMission, false));
register('DefMission', missionOf(GenDefMission, true));
