// 교관 · 과제 출제 (InstAuthor prototype, ../참고/InstAuthor.dc.html) — 5 steps, each one screen without scrolling in both
// orientations, wired to the task (자동 저장: PUT /tasks/:id 0.8 s after a change). The 모범답안 is written from 답안 평가.
//   1 과제: 과제명 · 작전 유형 · 작전 부대 · 제한시간 · 대상 학생 (전체 · 학생 지정 → task.targets; the roster fills the rest)
//   2 문제지: 훈련 시나리오명 + the student's 1단계 three buttons as tabs (pages/inst/ProblemSheet.jsx — 상급부대 계획 · 명령 /
//     작전지역 지도 / 적 상황 · 정보) · 작전명령 문서 · 시나리오 보관함 fill them · the prototype's 첨부 · 지도 · 적 상황 rows are hidden
//   3 산출물 · 4 채점 기준 (기본값이 있어 그대로 넘겨도 된다 — 바꾸면 단계에 노란 점):
//     산출물: 요구 산출물 · 요구 도/서식 · 학생 공개 참고자료 → task.config (적 방책: 교관 제공 — always off) — 학생 화면의 작성 현황 · n/m · 미작성 경고
//     채점 기준: 교관 전용 · 출제 의도 (task.note) + 루브릭 매트릭스 (보기 · 다른 루브릭 고르기 · 이 과제만 고치기 — pages/inst/Rubric)
//   5 배포: 배포 설정 (공개 시각 'MM-DD HH:MM' · 비우면 즉시 · 옵션 · 2차 채점 표본 → config) · 출제 점검 (GET /tasks/:id/checks + 루브릭)
//   배포 → POST /tasks/:id/publish · 공개된 과제는 내용 읽기 전용 (서버 규칙)
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import GenInstAuthor from './gen/InstAuthor.jsx';
import { wire, field, texts, els } from '../dc/wire.js';
import { ScreenCtx } from '../data/ctx.js';
import { api, getToken, hhmm, mdhm } from '../data/api.js';
import { useLive } from '../data/live.js';
import { RUBRIC_DEFAULT, OUTPUT_NAMES, STEPS as MDMP_STEPS } from '../../../shared/mdmp.js';
import { RubricMatrix, RubricEditor } from '../pages/inst/Rubric.jsx';
import ProblemSheet from '../pages/inst/ProblemSheet.jsx';

const UNITS = ['중대', '보병대대(증강)', '연대'];
// the steps — 3 산출물 · 4 채점 기준 show the prototype's 'out' · 'eval' sections (which prototype sections each shows is in $el below)
const STEPS = ['과제', '문제지', '모범답안', '채점 기준', '배포']; // 산출물 단계 뺌 (교관 2026-10-30 「산출물 단계는 불필요」) — 요구 산출물 · 도/서식은 기본값 (모두)
const LAST = STEPS.length - 1;
const VIEW_STEP = { key: 2, eval: 3 };
const KEY_STEP = 2; // 모범답안 (답안지) — 학생과 같은 1 ~ 7단계 화면 (답안지 모드) 으로 한 번에 쓴다 (교관 2026-10-30 「학생과 동일한 UI · 한방에」)
// server check → step
const CHECK_STEP = (name) => (/과제명|부대|제한시간/.test(name) ? 0 : 1);
const p2 = (n) => String(n).padStart(2, '0');
const toMDHM = (iso) => { const d = new Date(iso); return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
// 'MM-DD HH:MM' (this year) → ISO · '' → now
function fromMDHM(s) {
  const m = /^(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(new Date().getFullYear(), +m[1] - 1, +m[2], +m[3], +m[4]);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
const DEFAULT_CONFIG = () => {
  const outputs = {};
  Object.values(OUTPUT_NAMES).forEach((names, si) => names.forEach((_, i) => { outputs[si + '-' + i] = true; }));
  return { outputs, refs: { 0: true, 1: true, 2: false, 3: false }, layers: [false, true, true, true, true, true, true, true], opts: { 0: true, 1: false, 2: true, 3: true }, sample: 3 };
};

// 채점 기준 단계의 루브릭 (교관 2026-11-01 「매트릭스처럼 · 따로 열고 수정하고 닫아야 · 설정에서」): 과제 루브릭을 표로 보여 주기만 —
// 「다른 루브릭 고르기」 (교관 메인 › 루브릭 관리의 템플릿을 이 과제에 복사) · 「이 과제만 고치기」 (편집 창 → 저장 / 취소)
function TaskRubric({ t, rub, save }) {
  const [tpls, setTpls] = useState(null);
  const [pick, setPick] = useState(false);
  const [edit, setEdit] = useState(false);
  useEffect(() => { api.get('/rubrics').then(setTpls).catch(() => setTpls([])); }, []);
  const mine = (tpls || []).filter((x) => x.type === t.type);
  const src = rub.from ? `${rub.from.name}${rub.from.edited ? ' · 이 과제에서 고침' : ''}` : '기본 루브릭';
  const choose = async (x) => { if (!window.confirm(`「${x.name}」 루브릭으로 바꿀까요? (이 과제에서 고친 내용은 사라집니다)`)) return; await save({ ...x.rubric, from: { id: x.id, name: x.name } }); setPick(false); };
  const sb = { height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' };
  return (
    <section aria-label="평가 루브릭" style={{ background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12, breakInside: 'avoid' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 16, flex: 1, minWidth: 200 }}>평가 루브릭 <span style={{ fontSize: 13, fontWeight: 500, color: '#4E5968' }}>· {src}</span></h2>
        <button type="button" aria-expanded={pick} onClick={() => setPick(!pick)} style={{ ...sb, ...(pick ? { border: '2px solid #3182F6', background: '#E8F3FF' } : {}) }}>다른 루브릭 고르기</button>
        <button type="button" onClick={() => setEdit(true)} style={{ ...sb, border: 'none', background: '#3182F6', color: '#FFFFFF' }}>이 과제만 고치기</button>
      </div>
      {pick && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, background: '#F2F4F6' }}>
          <span style={{ fontSize: 13, color: '#4E5968' }}>루브릭 관리의 {t.type === 'def' ? '방어' : '공격'} 루브릭:</span>
          {tpls === null ? <span style={{ fontSize: 13 }}>불러오는 중…</span> : mine.map((x) => <button key={x.id} type="button" onClick={() => choose(x)} aria-pressed={rub.from?.id === x.id && !rub.from?.edited} style={{ ...sb, ...(rub.from?.id === x.id ? { border: '2px solid #3182F6' } : {}) }}>{x.name}</button>)}
          <a href="/i/settings/rubrics" style={{ fontSize: 13, color: '#1957C2', marginLeft: 'auto' }}>설정 › 루브릭 ›</a>
        </div>
      )}
      <RubricMatrix rubric={rub} type={t.type} />
      {edit && <RubricEditor type={t.type} title="루브릭 고치기 · 이 과제만" sub={`과제 출제 · [${t.code}] ${t.title}`} rubric={rub} onClose={() => setEdit(false)}
        onSave={async (r) => { await save({ ...r, ...(rub.from ? { from: { ...rub.from, edited: true } } : {}) }); setEdit(false); }} />}
    </section>
  );
}

const Wired = wire(GenInstAuthor, (self, v) => {
  const c = self.context;
  const t = c.task;
  const s = self.state;
  const def = t.type === 'def';
  const editable = t.status === 'draft' || t.status === 'scheduled';
  const cfg = { ...DEFAULT_CONFIG(), ...(t.config || {}) };
  const setCfg = (patch) => c.edit({ config: { ...cfg, ...patch } });
  const rub = t.rubric || RUBRIC_DEFAULT[t.type];
  const w = s.wEdit || rub.areas.map((a) => a.w);
  const wSum = w.reduce((a, b) => a + b, 0);
  const allTags = [...new Set([...RUBRIC_DEFAULT[t.type].fatal, ...(rub.fatal || []), ...(s.extraTags || [])])];
  const putRubric = (areas, fatal, itemW = rub.itemW) => c.saveRubric({ areas, fatal, ...(itemW ? { itemW } : {}) });
  const setW = (i, d) => {
    const a = w.slice(); a[i] = Math.max(0, Math.min(60, a[i] + d));
    self.setState({ wEdit: a });
    if (a.reduce((x, y) => x + y, 0) === 100) putRubric(rub.areas.map((r, k) => ({ ...r, w: a[k] })), rub.fatal || []);
  };
  const togTag = (name) => {
    const on = (rub.fatal || []).includes(name);
    putRubric(rub.areas.map((r, k) => ({ ...r, w: w[k] })), on ? rub.fatal.filter((x) => x !== name) : [...(rub.fatal || []), name]);
  };
  const outAllReal = Object.values(OUTPUT_NAMES).reduce((a, x) => a + x.length, 0);
  const outOn = outAllReal; // 요구 산출물은 모두 — 고르는 기능 없앰 (교관 2026-11-01 「없애」 · 옛 config.outputs 무시, 서버 needOf 와 같다)
  const layerOn = cfg.layers.filter(Boolean).length;
  const checks = [
    ...(c.checks || []).map((k) => [k.name, k.ok, k.ok ? '입력됨' : '미입력', CHECK_STEP(k.name)]),
    ['루브릭 가중치', wSum === 100, wSum === 100 ? '합계 100%' : '합계 ' + wSum + '% → 100% 필요', 'eval'],
    ['치명적 오류 기준', (rub.fatal || []).length > 0, (rub.fatal || []).length + '개 선택', 'eval'],
    // 답안지 (모범답안) — AI 비교의 기준. 배포 뒤에도 쓸 수 있어 배포를 막지는 않는다 (soft)
    ...(() => { const p = c.keyProg || []; const have = p.reduce((n, x) => n + x.have, 0), req = p.reduce((n, x) => n + x.req, 0);
      return [['답안지 (모범답안)', req > 0 && have >= req, p.length ? `작성 ${have} / ${req}${have < req ? ' · 배포 뒤에도 쓸 수 있음' : ''}` : '확인 중…', 'key', true]]; })()
  ];
  const step = Math.min(LAST, s.step || 0);
  // 3 · 4단계 = the prototype's 'out' · 'eval' views · 5 배포 = the prototype's step 2 (at(i) = the prototype step i is shown)
  const adv = step === 3 ? 'eval' : null;
  const keyStep = step === KEY_STEP;
  // 모범답안 단계 = 출제 화면 안에서 바로 쓰기 (교관 2026-11-01 「저게 최선이냐」 → 「단계 = 바로 쓰기」 → 「들어가는 흐름이 어색」): 요약 카드도,
  // 따로 덮는 창도 없이 단계 바 아래 칸에 학생과 같은 1 ~ 7단계 화면 (답안지 모드 /k/:id/…?embed=1 — 그 화면의 제목 줄 · 닫기 없음).
  // 7단계 「모범답안 완료 · 채점 기준」 이 출제의 다음 단계로 (postMessage mdmp-key-next)
  const keyProg = c.keyProg || [];
  const keyHave = keyProg.reduce((n, x) => n + x.have, 0), keyReq = keyProg.reduce((n, x) => n + x.req, 0);
  const keyNext = MDMP_STEPS.find((st) => { const p = keyProg.find((x) => x.n === st.n); return p && p.have < p.req; });
  const go = (x) => {
    const n = Math.max(0, Math.min(LAST, typeof x === 'string' ? VIEW_STEP[x] : x));
    if (n === KEY_STEP) { c.reloadKey?.(); c.setKeyOpen(keyNext ? keyNext.screen : 'Main'); } else if (c.keyOpen) c.setKeyOpen(null);
    self.setState({ step: n });
  };
  if (c.goRef) c.goRef.current = go;
  // 답안지 (모범답안) 쓰기: 학생 답안지 화면을 답안지 모드로 (/k/:id/…) · 닫기는 이 3단계로 (sessionStorage keyBack)
  const openKey = (screen) => { try { sessionStorage.setItem('mdmp.keyBack.' + t.id, `/i/${t.id}/Author?step=${KEY_STEP + 1}`); } catch { /* 비공개 창 */ } window.location.assign(`/k/${t.id}/${screen}`); };
  const at = (i) => !adv && !keyStep && (step === LAST ? 2 : step) === i;
  const base = DEFAULT_CONFIG(), R0 = RUBRIC_DEFAULT[t.type];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const advChanged = {
    out: !same(cfg.outputs, base.outputs) || !same(cfg.layers, base.layers) || !same(cfg.refs, base.refs),
    eval: !same(rub.areas.map((a) => a.w), R0.areas.map((a) => a.w)) || !same([...(rub.fatal || [])].sort(), [...R0.fatal].sort()) || !!String(t.note || '').trim()
  };
  const ready = editable && checks.filter((k) => !k[4]).every((k) => k[1]);
  const openAt = s.openEdit ?? (t.openAt ? toMDHM(t.openAt) : '');
  const openIso = openAt.trim() ? fromMDHM(openAt) : new Date().toISOString();
  const closeAt = openIso ? toMDHM(new Date(Date.parse(openIso) + t.minutes * 60000).toISOString()) : '공개 시각 형식 확인 (MM-DD HH:MM)';
  const stu = c.students?.length ?? 0;
  const statusText = c.save === 'saving' ? '저장 중…' : c.save === 'error' ? '저장 실패' : c.savedAt ? `자동 저장 ${hhmm(c.savedAt)}` : editable ? '초안 자동 저장' : { open: '진행 중 · 읽기 전용', closed: '마감 · 읽기 전용', released: '결과 공개 · 읽기 전용' }[t.status];

  return {
    code: t.code, title: t.title, setTitle: () => {},
    steps: STEPS.map((name, i) => {
      const a = at(i), d = i < step;
      return { n: i + 1, name, sub: '', on: a, pick: () => go(i), fw: a ? '700' : '500', bg: a ? '#191F28' : '#FFFFFF', fg: a ? '#FFFFFF' : '#191F28', bd: a ? '#191F28' : '#D1D6DB', subFg: '#4E5968', dotBg: d ? '#3182F6' : (a ? '#FFBD51' : 'transparent'), dotFg: d ? '#FFFFFF' : '#191F28', dotBd: d ? '#3182F6' : (a ? '#FFBD51' : '#D1D6DB') };
    }),
    // prototype step 0 = 과제 · 문제지 sections and the 출제 의도 메모 · step 1 = 요구 산출물 · step 2 = 루브릭 · 배포
    is0: adv === 'eval' || (!adv && step < 2), is1: adv === 'out', is2: adv === 'eval' || at(2),
    prev: () => go(step - 1), noPrev: step === 0, prevFg: step === 0 ? '#B0B8C1' : '#191F28',
    next: async () => { await c.flush(); go(step + 1); }, notLast: step < LAST, isLast: step === LAST, nextName: STEPS[Math.min(LAST, step + 1)],
    queueHref: `/i/${t.id}/InstQueue`,
    types: v.types.map((x, i) => ({ ...x, on: t.type === (i ? 'def' : 'atk'), pick: () => editable && t.type !== (i ? 'def' : 'atk') && c.edit({ type: i ? 'def' : 'atk' }, true), bg: t.type === (i ? 'def' : 'atk') ? (i ? '#194AA6' : '#A51926') : 'transparent', fg: t.type === (i ? 'def' : 'atk') ? '#FFFFFF' : '#191F28' })),
    units: UNITS.map((u) => ({ name: u, on: t.unit === u, pick: () => editable && c.edit({ unit: u }, true), bg: t.unit === u ? '#191F28' : '#FFFFFF', fg: t.unit === u ? '#FFFFFF' : '#191F28', bd: t.unit === u ? '#191F28' : '#D1D6DB' })),
    hours: t.minutes % 60 ? (t.minutes / 60).toFixed(1) : String(t.minutes / 60),
    hrDown: () => c.edit({ minutes: Math.max(60, t.minutes - 30) }), hrUp: () => c.edit({ minutes: Math.min(1440, t.minutes + 30) }),
    classes: [], classCount: 1, studentCount: (t.targets || []).length || stu,
    scenario: t.scenario, setScenario: () => {},
    attCount: 0, atts: [], maps: [], enemy: '', setEnemy: () => {},
    stages: v.stages.map((st, si) => {
      // 항목은 시안의 개수가 아니라 산출물 정의 (OUTPUT_NAMES) 를 따른다 — 새 산출물 (1단계 현행작전평가 등) 도 켜고 끈다; 설정에 없는 키는 켜진 것 (서버 needOf 와 같다)
      const names = OUTPUT_NAMES[si + 1] || st.items.map((x) => x.name);
      // 보이는 순서는 교리 순서 (1단계: 현행작전평가 · 최초 상황평가 → 지침 → 시간계획 → 준비명령) — 설정 키 (0-i) 는 그대로 (교관 2026-10-29 「순서가 그게 맞아?」)
      const order = si === 0 && names.length === 6 ? [5, 3, 4, 0, 1, 2] : names.map((_, i) => i);
      const items = order.map((i) => { const nm = names[i]; const it = st.items[i] || st.items[st.items.length - 1] || {}; const k = si + '-' + i; const on = cfg.outputs[k] !== false; return { ...it, k, name: si === 2 && i === 3 ? `도/서식 ${cfg.layers.slice(1).filter((x) => x !== false).length}종` : nm, on, pick: () => setCfg({ outputs: { ...cfg.outputs, [k]: !on } }), bg: on ? '#E8F3FF' : '#FFFFFF', bd: on ? '#3182F6' : '#D1D6DB', dot: on ? '#3182F6' : '#FFFFFF' }; });
      const cnt = items.filter((x) => x.on).length, all = cnt === items.length;
      return { ...st, items, on: cnt, all: items.length, allLabel: all ? '해제' : '전체', toggleAll: () => { const o = { ...cfg.outputs }; items.forEach((x) => { o[x.k] = !all; }); setCfg({ outputs: o }); } };
    }),
    outOn, outAll: outAllReal,
    allOn: () => { const o = {}; Object.entries(OUTPUT_NAMES).forEach(([n, names]) => names.forEach((_, i) => { o[(n - 1) + '-' + i] = true; })); setCfg({ outputs: o }); },
    refs: v.refs.map((r, i) => { const on = !!cfg.refs[i]; return { ...r, on, pick: () => setCfg({ refs: { ...cfg.refs, [i]: !on } }), bg: on ? '#E8F3FF' : '#FFFFFF', bd: on ? '#3182F6' : '#D1D6DB', dot: on ? '#3182F6' : '#FFFFFF' }; }),
    layers: v.layers.map((l, i) => {
      if (i === 0) return { ...l, name: '적 방책 · 교관 제공', on: false, pick: () => {}, bg: '#F2F4F6', bd: '#E5E8EB' };
      const on = !!cfg.layers[i];
      return { ...l, on, pick: () => { const a = cfg.layers.slice(); a[i] = !on; setCfg({ layers: a }); }, bg: on ? '#E8F3FF' : '#FFFFFF', bd: on ? '#3182F6' : '#D1D6DB' };
    }),
    layerOn,
    rubric: rub.areas.map((r, i) => ({ name: r.name, desc: r.desc, w: w[i], down: () => setW(i, -5), up: () => setW(i, 5) })),
    wSum, wBg: wSum === 100 ? '#DFF5EA' : '#FFEEEE', wFg: wSum === 100 ? '#027648' : '#8A1420',
    tags: allTags.map((name) => { const on = (rub.fatal || []).includes(name); return { name, on, pick: () => togTag(name), bg: on ? '#FFEEEE' : '#FFFFFF', fg: on ? '#8A1420' : '#191F28', bd: on ? '#BC1B2A' : '#D1D6DB' }; }),
    closeAt, openAt, setOpenAt: () => {},
    opts: v.opts.map((o, i) => { const on = !!cfg.opts[i]; return { ...o, on, pick: () => setCfg({ opts: { ...cfg.opts, [i]: !on } }), box: on ? '#3182F6' : '#FFFFFF' }; }),
    sample: cfg.sample, smDown: () => setCfg({ sample: Math.max(0, cfg.sample - 1) }), smUp: () => setCfg({ sample: Math.min(10, cfg.sample + 1) }),
    checks: checks.map((k) => ({ name: k[0], val: k[2], mark: k[1] ? '✓' : '!', bg: k[1] ? '#3182F6' : k[4] ? '#FFBD51' : '#BC1B2A', fg: k[1] || !k[4] ? '#FFFFFF' : '#191F28', valFg: k[1] ? '#4E5968' : k[4] ? '#C24700' : '#8A1420', go: () => go(k[3]) })),
    readyBg: ready ? '#DFF5EA' : '#FFE0B0', readyFg: ready ? '#027648' : '#C24700',
    readyText: !editable ? `${statusText} · 공개 ${t.openAt ? mdhm(t.openAt) : '—'}` : ready ? `배포 준비 완료 · ${openAt.trim() ? openAt + '에' : '지금'} 학생 ${stu}명에게 공개됩니다.` : '충족되지 않은 항목이 있습니다. 항목을 누르면 해당 단계로 이동합니다.',
    previewHref: '#',
    footNote: c.msg || '', // 아래 막대 설명 문장 없음 (모바일 검수 2026-10-30)
    notReady: !ready, deployBg: ready ? '#3182F6' : '#B0B8C1', deployLabel: !editable ? '배포됨' : ready ? `배포 · ${t.code}` : '점검 항목 미충족', deployHref: '#',
    $t: texts({ '08:55': hhmm(c.now.toISOString()), '초안 자동 저장': statusText,
      '템플릿 불러오기': '기본값으로 되돌리기', '· 영역별 A+~F · 가중 합산 · 기준 문구는 템플릿에서 불러옴': '· 영역별 A+~F · 가중 합산 · 영역마다 설명 · 등급 기준을 씀 (칸을 벗어나면 저장)', '대상 기수 · 반': '대상 학생',
      '· 학생 1단계 화면의 「상급부대 계획·명령」「작전지역 지도」「적 상황·정보」로 표시됩니다': '· 학생 1단계의 세 버튼에 그대로 표시',
      '교관 전용 · 출제 의도와 모범 답안 요지': '교관 전용 · 출제 의도', '답안 평가 화면의 루브릭 옆에 함께 표시됩니다': '답안 평가 화면에 표시' }),
    $el: els({
      // 출제 중에는 다른 화면으로 가는 메뉴 (과제 현황 · 과제 출제 · 답안 평가) 대신 「닫기」 하나 (아래 $after)
      'a:과제 현황': { hidden: true },
      'a:과제 출제': { hidden: true },
      'a:답안 평가': { hidden: true },
      // 단계 (과제 · 문제지 · 산출물 · 채점 기준 · 배포)는 머리줄 아래 줄 (아래 $after header#2 — 학생 단계 바와 같은 모양)
      'nav:출제 단계': { hidden: true }, // 머리줄은 학생 단계 화면처럼 한 줄 (제목 · 시각 · 닫기) — 단계는 그 아래 줄
      'span#7': { hidden: true }, // 머리줄 시계 없음 — 문제를 내는 교관에게 시각은 필요 없다 (교관 2026-10-30 「교관이 문제 내는데 위에 타이머 머니」)
      'footer#142': keyStep ? { hidden: true } : undefined, // 모범답안 칸 안의 화면이 제 꼬리줄 (단계 이전 · 다음 · 7단계 「모범답안 완료 · 채점 기준」) 을 가진다
      'main#13': keyStep ? { hidden: true } : { className: 'ia-scroll' }, // 넘치면 스크롤 (채점 기준 「치명적 오류」 줄이 잘렸다) // 모범답안 단계: 시안 본문 대신 아래 $after main#13
      // 「다음」 = 학생 단계 화면의 다음 단추와 같은 초록
      'button#144': { style: { height: '48px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '600' } },
      'input#20': { ...field(t.title, (x) => c.edit({ title: x }), !editable), 'aria-label': '과제명' },
      'input#42': { ...field(t.scenario, (x) => c.edit({ scenario: x }), !editable), 'aria-label': '훈련 시나리오명' },
      'textarea:출제 의도 · 기대하는 주공 축선 · 치명적 오류로 볼 판단 · 2차 채점자에게 전달할 기준': field(t.note, (x) => c.edit({ note: x })),
      'input#120': { ...field(openAt, (x) => self.setState({ openEdit: x }), !editable), placeholder: '비우면 즉시 공개 · MM-DD HH:MM' },
      // one section per step · the shown one fills the screen (styles.css .ia-*)
      'section:기본 정보': { hidden: !at(0), className: 'ia-fill' }, /* 카드가 화면 높이를 채운다 (아래 공백 — 교관 2026-10-30) */ 'span#17': { hidden: true }, /* 기본 정보 카드는 내용 높이 · 「과제 코드는 …」 설명 없음 (모바일 검수 2026-10-30) */ 'div#31': { className: 'ia-col' }, 'div#34': { hidden: true }, 'span#33': { hidden: true }, 'section:시나리오 자료': { hidden: !at(1), className: 'ia-fill' }, 'section:교관 전용 메모': { hidden: adv !== 'eval', className: 'ia-memo' },
      'section:평가 루브릭': { hidden: true },
      // 시안은 「평가 · 배포」 한 단계 — 지금은 채점 기준 · 배포가 따로라 채점 기준에는 배포 설정 · 출제 점검을 숨김 (교관 2026-11-01 「채점 기준 아래에 배포 설정 들어가 있다」)
      'section:배포 설정': { hidden: adv === 'eval' }, 'section:출제 점검': { hidden: adv === 'eval' },
      // 문제지: ProblemSheet replaces the prototype's 첨부 row and 지도 · 적 상황 row
      'div#43': { hidden: true }, 'div#50': { hidden: true }, 'div#37': { hidden: true }, 'label#41': { hidden: true }, 'div#71': { className: 'ia-grid' }, 'div#93': { className: 'ia-layers' },
      'a:템플릿 불러오기': { href: '#', onClick: (e) => { e.preventDefault(); if (!window.confirm('루브릭을 기본값으로 되돌릴까요? (가중치 · 치명적 오류 · 영역 설명 · 등급 기준 · AI 항목 가중치)')) return; self.setState({ wEdit: null }); putRubric(RUBRIC_DEFAULT[t.type].areas, RUBRIC_DEFAULT[t.type].fatal, null); } },
      'button:+ 추가': { onClick: () => { const n = window.prompt('치명적 오류 이름'); if (n && n.trim()) { self.setState({ extraTags: [...(s.extraTags || []), n.trim()] }); putRubric(rub.areas.map((r, k) => ({ ...r, w: w[k] })), [...(rub.fatal || []), n.trim()]); } } },
      // the prototype's section numbers (1~6) do not match the 5 steps
      'span#15': { hidden: true }, 'span#66': { hidden: true }, 'span#89': { hidden: true }, 'span#97': { hidden: true }, 'span#116': { hidden: true },
      // 저장은 자동 (그리고 「다음」마다) — 임시 저장 버튼은 없다. 학생 화면 미리보기는 마지막 「배포」 단계에서 최종 화면 보기
      'button:임시 저장': { hidden: true },
      'a:학생 화면 미리보기': { hidden: step !== LAST, href: '#', onClick: (e) => { e.preventDefault(); go(1); } },
      'a#145': { href: '#', onClick: async (e) => { e.preventDefault(); if (ready && openIso) await c.publish(openAt.trim() ? openIso : null); } },
    }),
    $after: (key, idx) => {
      // 머리 줄 (과제 이름 뒤): 단계 1 과제 · 2 문제지 · 3 산출물 · 4 채점 기준 · 5 배포 — 어두운 머리 줄 위의 분절 단추 (3 · 4는 기본값에서 바꾸면 노란 점)
      // 단계 = 학생 단계 화면과 같은 자리 · 모양 (머리줄 아래 짙은 줄 · 단계마다 같은 폭 · 지금 단계만 노란 번호) — 교관 2026-10-30 「UI나 전체 구조를 학생꺼에 맞춰봐」
      if (key === 'header#2') return [
        <nav key="steps" aria-label="출제 단계" className="ia-steps" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', background: '#FFFFFF', borderTop: '1px solid #E5E8EB' }}>
          {STEPS.map((name, i) => {
            const on = step === i, ch = i === 3 && advChanged.eval;
            return (
              <button key={name} type="button" aria-current={on ? 'step' : undefined} onClick={() => go(i)}
                style={{ flex: 1, minWidth: 0, height: 44, padding: '0 8px', borderRadius: 10, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 14, fontWeight: on ? 700 : 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
                  background: on ? '#E8F3FF' : 'transparent', color: '#191F28' }}>
                <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: '50%', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxSizing: 'border-box',
                  background: on ? '#FFBD51' : 'transparent', color: on ? '#191F28' : '#6B7684', border: on ? 'none' : '1.5px solid #D1D6DB' }}>{i + 1}</span>{name}
                {i === KEY_STEP && keyReq > 0 && <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, fontWeight: 500, color: keyHave >= keyReq ? '#C9E2FF' : '#FFBD51' }}>{keyHave}/{keyReq}</span>}
                {ch && <span aria-label="변경됨" title="기본값에서 바꿈" style={{ width: 7, height: 7, borderRadius: '50%', background: '#FFBD51' }} />}
              </button>
            );
          })}
        </nav>,
        null
      ];
      // 모범답안 단계: 단계 바 아래 칸 전체 = 학생과 같은 화면 (iframe · 이어 쓸 단계부터 — 그 안의 단계 바로 넘김)
      if (key === 'main#13' && keyStep) return (
        <div key="keyin" style={{ flex: 1, minHeight: 0, display: 'flex', background: '#F7F8FA' }}>
          <iframe title="모범답안 — 학생과 같은 화면" src={`/k/${t.id}/${c.keyOpen || keyNext?.screen || 'Main'}?embed=1`} style={{ flex: 1, width: '100%', border: 'none', display: 'block' }} />
        </div>
      );
      // 시안의 평가 루브릭 카드 (가중치 ± · 치명적 오류) 대신: 과제 루브릭 매트릭스 (보기) · 고르기 · 이 과제만 고치기 (편집 창)
      if (key === 'section:평가 루브릭' && adv === 'eval') return <TaskRubric key="rb" t={t} rub={rub} save={(r) => c.saveRubric(r)} />;
      // 대상 학생: 전체 · 학생 지정 (명단)
      if (key === 'div#34') return <Targets key="tg" task={t} students={c.students || []} editable={editable} edit={c.edit} />;
      // 답안지 서랍 (그 자리에서 쓰기 · 표 · 지도 항목만 학생 화면으로)
      // (산출물 카드의 「답안 n/m」 단추 · 답안지 수는 모범답안 단계로 옮김)
      // 시나리오명 아래: 문제지 (학생 1단계의 세 버튼)
      // 머리 줄 맨 오른쪽 (시각 · 저장 상태 뒤): 닫기 — 결과 공개 전이면 「유지하고 닫기 · 과제 삭제」를 묻는다 (모두 자동 저장되어 있다)
      if (key === 'div#6') return (
        <span key="close" style={{ display: 'contents' }}>
          <button type="button" aria-label="닫기" onClick={async () => { await c.flush(); if (!['draft', 'scheduled'].includes(t.status) || !t.id) window.location.assign('/'); else self.setState({ closing: true }); }}
            style={{ height: 44, marginLeft: 8, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
          </button>
          {s.closing && <CloseAsk task={t} onKeep={() => window.location.assign('/')} onCancel={() => self.setState({ closing: false })} />}
        </span>
      );
      if (key === 'label#41') return <ProblemSheet key="pb" task={t} editable={editable} edit={c.edit} setTask={c.setTask} rerender={() => self.forceUpdate()} />;
      return null;
    }
  };
}, () => ({ step: Math.max(0, Math.min(LAST, (Number(new URLSearchParams(window.location.search).get('step')) || 1) - 1)), wEdit: null, openEdit: null, extraTags: [] }));

export default function InstAuthorPage({ user }) {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [err, setErr] = useState('');
  const [checks, setChecks] = useState(null);
  const [students, setStudents] = useState(null);
  const [keyProg, setKeyProg] = useState(null);   // 답안지 (모범답안) 진행 — 출제 점검 줄 (GET /tasks/:id/keysub)
  const [keyOut, setKeyOut] = useState(null);     // 답안지 항목별 작성 여부 (stepOutputs — 켠 항목만)
  const loadKeyRef = useRef(null);
  const goRef = useRef(null); // Wired 의 단계 이동 (모범답안 칸의 알림으로 다음 단계)
  const [keyOpen, setKeyOpen] = useState(null); // 모범답안 전체 화면 (학생과 같은 화면 · iframe) — 그 화면의 「✕ 닫기」 가 postMessage 로 닫는다
  const [save, setSave] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(new Date());
  const pending = useRef({});
  const timer = useRef(0);
  const id = task?.id;
  const reloadKey = () => id && api.get(`/tasks/${id}/keysub`).then((r) => { setKeyProg(r.submission?.progress || []); setKeyOut(r.submission?.outputs || null); }).catch(() => {});
  loadKeyRef.current = reloadKey;
  const loadChecks = useCallback((tid) => api.get(`/tasks/${tid}/checks`).then(setChecks).catch(() => {}), []);
  useEffect(() => {
    (async () => {
      try {
        // 새 과제: 초안을 바로 만들고 그 주소로 (유형은 1단계에서 바꿈)
        const t = taskId ? await api.get(`/tasks/${taskId}`) : await api.post('/tasks', { type: 'def' });
        if (!taskId) nav(`/i/${t.id}/Author`, { replace: true });
        setTask(t); loadChecks(t.id);
        api.get(`/tasks/${t.id}/keysub`).then((r) => { setKeyProg(r.submission?.progress || []); setKeyOut(r.submission?.outputs || null); }).catch(() => setKeyProg([]));
      } catch (e) { setErr(e.message); }
    })();
    api.get('/students').then(setStudents).catch(() => setStudents([]));
    const i = setInterval(() => setNow(new Date()), 15000);
    // 모범답안 칸 (iframe) 에서 쓰는 동안 왼쪽 작성 ○ / ● 를 따라 갱신
    // 모범답안 칸의 「모범답안 완료 · 채점 기준」 (mdmp-key-next) · 옛 닫기 (mdmp-key-close) → 출제의 다음 단계 (채점 기준)
    const onMsg = (e) => { if (e.origin === window.location.origin && ['mdmp-key-close', 'mdmp-key-next'].includes(e.data?.type)) { loadKeyRef.current?.(); goRef.current?.(KEY_STEP + 1); } };
    window.addEventListener('message', onMsg);
    const kp = setInterval(() => { if (document.querySelector('iframe[title^="모범답안"]')) loadKeyRef.current?.(); }, 4000);
    return () => { clearInterval(i); clearInterval(kp); window.removeEventListener('message', onMsg); };
  }, [taskId]);
  useLive((d) => { if (id && String(d?.taskId) === String(id) && !timer.current && !Object.keys(pending.current).length) api.get(`/tasks/${id}`).then(setTask).catch(() => {}); });
  const flush = useCallback(async () => {
    clearTimeout(timer.current); timer.current = 0;
    const patch = pending.current;
    if (!id || !Object.keys(patch).length) return;
    pending.current = {};
    setSave('saving');
    try { const t = await api.put(`/tasks/${id}`, patch); setTask(t); setSave(''); setSavedAt(new Date().toISOString()); loadChecks(id); }
    catch (e) { setSave('error'); setMsg(e.message); pending.current = { ...patch, ...pending.current }; }
  }, [id]);
  useEffect(() => () => {
    // 화면을 떠날 때 남은 입력 저장
    const patch = pending.current;
    if (id && Object.keys(patch).length) fetch(`/api/tasks/${id}`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getToken() }, body: JSON.stringify(patch) }).catch(() => {});
  }, [id]);
  if (err) return <div style={{ padding: 40, fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif" }}>{err} · <a href="/">과제 현황</a></div>;
  if (!task) return <div style={{ padding: 40, fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", color: '#4E5968' }}>불러오는 중…</div>;
  const ctx = {
    user, task, checks, students, keyProg, setKeyProg, keyOut, reloadKey, keyOpen, setKeyOpen, goRef, save, savedAt, msg, now,
    setTask: (t) => { setTask(t); loadChecks(t.id); },
    edit: (patch, nowSave) => {
      setTask((t) => ({ ...t, ...patch }));
      pending.current = { ...pending.current, ...patch };
      clearTimeout(timer.current);
      if (nowSave) flush(); else timer.current = setTimeout(flush, 800);
    },
    flush,
    toggleSheet: async (sid) => { try { const t = await api.put(`/tasks/${task.id}/hq/show`, { layers: task.hq.show.includes(sid) ? task.hq.show.filter((x) => x !== sid) : [...task.hq.show, sid] }); setTask(t); } catch (e) { setMsg(e.message); } },
    saveRubric: async (rubric) => { try { await api.put(`/tasks/${task.id}/rubric`, rubric); setTask((t) => ({ ...t, rubric })); setSavedAt(new Date().toISOString()); } catch (e) { setMsg(e.message); } },
    publish: async (openAt) => {
      await flush();
      try { await api.post(`/tasks/${task.id}/publish`, openAt ? { openAt } : {}); nav('/'); } catch (e) { setMsg(e.message); loadChecks(task.id); }
    }
  };
  return <ScreenCtx.Provider value={ctx}><div className="screen"><Wired /></div></ScreenCtx.Provider>;
}

// 대상 학생 — task.targets: [] = 전체 학생 · ids = 그 학생만. 전체일 때는 명단을 펼치지 않는다 (40장 체크 카드는 군더더기 — 2026-10-28);
// 학생 지정일 때만 작은 칩 명단 (이름 · 아이디 한 줄, 찾기, 모두 선택/해제).
function Targets({ task, students, editable, edit }) {
  const ids = task.targets || [];
  const [pick, setPick] = useState(ids.length > 0);
  const [q, setQ] = useState('');
  const on = new Set(ids);
  const seg = (sel) => ({ height: 44, padding: '0 16px', borderRadius: 10, fontSize: 14, fontWeight: sel ? 700 : 500, cursor: editable ? 'pointer' : 'default', fontFamily: 'inherit',
    border: `1.5px solid ${sel ? '#191F28' : '#D1D6DB'}`, background: sel ? '#191F28' : '#FFFFFF', color: sel ? '#FFFFFF' : '#191F28' });
  const toggle = (id) => edit({ targets: on.has(id) ? ids.filter((x) => x !== id) : [...ids, id] }, true);
  const needle = q.trim().toLowerCase();
  const shown = needle ? students.filter((x) => `${x.name} ${x.serial || ''}`.toLowerCase().includes(needle)) : students;
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" disabled={!editable} aria-pressed={!pick} onClick={() => { setPick(false); if (ids.length) edit({ targets: [] }, true); }} style={seg(!pick)}>전체 학생 · {students.length}명</button>
        <button type="button" disabled={!editable} aria-pressed={pick} onClick={() => setPick(true)} style={seg(pick)}>학생 지정{pick ? ` · ${ids.length}명` : ''}</button>
        {pick && editable && <>
          <button type="button" onClick={() => edit({ targets: students.map((x) => x.id) }, true)} style={{ ...seg(false), height: 40, fontSize: 13 }}>모두 선택</button>
          <button type="button" onClick={() => edit({ targets: [] }, true)} style={{ ...seg(false), height: 40, fontSize: 13 }}>모두 해제</button>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 · 아이디 찾기" aria-label="학생 찾기"
            style={{ height: 40, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: '1px solid #D1D6DB', fontSize: 13, fontFamily: 'inherit', minWidth: 140 }} />
        </>}
        {pick && !ids.length && <span role="alert" style={{ fontSize: 12, color: '#8A1420' }}>1명 이상 고르세요 · 고르지 않으면 전체 학생</span>}
      </div>
      {/* 「명단의 n명 전원에게 …」 설명 없음 (모바일 검수 2026-10-30) */}
      {pick && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6, alignContent: 'flex-start' }}>
          {shown.map((x) => {
            const sel = on.has(x.id);
            return (
              <button key={x.id} type="button" disabled={!editable} aria-pressed={sel} onClick={() => toggle(x.id)}
                style={{ height: 40, padding: '0 10px 0 8px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 6, cursor: editable ? 'pointer' : 'default', fontFamily: 'inherit',
                  border: `1.5px solid ${sel ? '#3182F6' : '#D1D6DB'}`, background: sel ? '#3182F6' : '#FFFFFF', color: sel ? '#FFFFFF' : '#191F28' }}>
                <span aria-hidden="true" style={{ flex: 'none', width: 16, height: 16, borderRadius: 10, border: `2px solid ${sel ? '#FFFFFF' : '#8B95A1'}`, background: sel ? '#FFFFFF' : '#FFFFFF', color: '#3182F6', fontSize: 11, lineHeight: '12px', textAlign: 'center' }}>{sel ? '✓' : ''}</span>
                <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{x.name}</span>
                <span style={{ fontSize: 11, opacity: 0.8, fontFamily: "'IBM Plex Mono', monospace", whiteSpace: 'nowrap' }}>{x.serial}</span>
              </button>
            );
          })}
          {!shown.length && <span style={{ fontSize: 13, color: '#4E5968' }}>찾는 학생이 없습니다</span>}
        </div>
      )}
    </div>
  );
}

// 닫기 물음: 이 과제를 유지하고 닫을까 · 지울까 — 학생에게 열리기 전 과제만 묻는다 (열린 과제는 지울 수 없어 그냥 닫는다)
function CloseAsk({ task, onKeep, onCancel }) {
  const live = false;
  const [err, setErr] = useState('');
  const del = () => api.delete(`/tasks/${task.id}`).then(() => window.location.assign('/')).catch((e) => setErr(e.message));
  const b = { height: 48, padding: '0 16px', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer' };
  return (
    <div role="dialog" aria-modal="true" aria-label="닫기" onClick={onCancel} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(460px, 100%)', boxSizing: 'border-box', background: '#FFFFFF', color: '#191F28', borderRadius: 14, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 12px 32px rgba(0,0,0,0.3)' }}>
        <span style={{ fontSize: 17, fontWeight: 700 }}>[{task.code}] {task.title}</span>
        <span style={{ fontSize: 15, lineHeight: 1.5 }}>이 과제를 유지할까요, 삭제할까요?{live ? <><br /><span style={{ color: '#8A1420' }}>학생에게 열린 과제라 삭제하면 학생 답안 · 질문도 함께 지워집니다.</span></> : ''}</span>
        {err && <span role="alert" style={{ fontSize: 13, color: '#8A1420' }}>{err}</span>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" onClick={onCancel} style={{ ...b, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28' }}>취소</button>
          <button type="button" onClick={del} style={{ ...b, border: '1px solid #8A1420', background: '#FFFFFF', color: '#8A1420', fontWeight: 600 }}>과제 삭제</button>
          <button type="button" onClick={onKeep} style={{ ...b, border: 'none', background: '#3182F6', color: '#FFFFFF', fontWeight: 700 }}>유지하고 닫기</button>
        </div>
      </div>
    </div>
  );
}
