// 교관 · 과제 출제 (InstAuthor prototype, ../참고/InstAuthor.dc.html) — 5 steps, each one screen without scrolling in both
// orientations, wired to the task (자동 저장: PUT /tasks/:id 0.8 s after a change). The 모범답안 is written from 답안 평가.
//   1 과제: 과제명 · 작전 유형 · 작전 부대 · 제한시간 · 대상 학생 (전체 · 학생 지정 → task.targets; the roster fills the rest)
//   2 문제지: 훈련 시나리오명 + the student's 1단계 three buttons as tabs (pages/problem/ProblemSheet.jsx — 상급부대 계획 · 명령 /
//     작전지역 지도 / 적 상황 · 정보) · 작전명령 문서 · 시나리오 보관함 fill them · the prototype's 첨부 · 지도 · 적 상황 rows are hidden
//   3 산출물 · 4 채점 기준 (기본값이 있어 그대로 넘겨도 된다 — 바꾸면 단계에 노란 점):
//     산출물: 요구 산출물 · 요구 도/서식 · 학생 공개 참고자료 → task.config — 학생 화면의 작성 현황 · n/m · 미작성 경고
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
import { RUBRIC_DEFAULT, OUTPUT_NAMES, STEPS as MDMP_STEPS, PUB_OPTS_DEFAULT, PUB_SAMPLE_DEFAULT } from '../../../shared/mdmp.js';
import ProblemSheet from '../pages/problem/ProblemSheet.jsx';
import { appUrl } from '../role.js';
import { TaskRubric } from './instAuthor/TaskRubric.jsx';
import { Targets } from './instAuthor/Targets.jsx';
import { CloseAsk } from './instAuthor/CloseAsk.jsx';
import { PubChecks } from './instAuthor/PubChecks.jsx';
import { FrameTitle, HDR } from './common.jsx';

const UNITS = ['중대', '보병대대(증강)', '연대'];
// the steps — 3 산출물 · 4 채점 기준 show the prototype's 'out' · 'eval' sections (which prototype sections each shows is in $el below)
// 산출물 단계 뺌 (교관 2026-10-30 「산출물 단계는 불필요」) — 요구 산출물 · 도/서식은 기본값 (모두)
// 모범답안은 출제 단계가 아니다 (사용자 2026-11-13 「문제 내는거 따로, 모범답안 입력 따로 아예 분리」): 출제 안의 칸 (iframe) 은 출제 단계 줄 + 1 ~ 7단계 줄이
//   겹쳐 학생 화면보다 좁았다 → 머리줄 · 배포 점검의 「모범답안 작성」 이 학생과 같은 전체 화면 (/k/:id/…) 을 연다 · 닫으면 연 단계로
const STEPS = ['과제', '문제지', '채점 기준', '배포'];
const LAST = STEPS.length - 1;
const VIEW_STEP = { eval: 2 };
// server check → step
const CHECK_STEP = (name) => (/^우리 부대/.test(name) ? 1 : /과제명|부대|제한시간/.test(name) ? 0 : 1); // 우리 부대 선택 = 문제지
// 'MM-DD HH:MM' (표시는 data/api.js mdhm) (this year) → ISO · '' → now
// 공개 시각 고르기 (datetime-local) ↔ 'MM-DD HH:MM'
const p2 = (n) => String(n).padStart(2, '0');
const toLocalDT = (mdhmS) => { const iso = fromMDHM(mdhmS); if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
// 「2026년 11월 13일 (금) 09:00」 — 공개 · 마감 칸 · 상태 줄 (브라우저 날짜칸의 「연도-월-일 --:--」 자리표시 대신)
const fullDT = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '년 '}${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fromLocalDT = (v) => { const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(v || '')); return m ? `${m[1]}-${m[2]} ${m[3]}:${m[4]}` : ''; };
function fromMDHM(s) {
  const m = /^(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(new Date().getFullYear(), +m[1] - 1, +m[2], +m[3], +m[4]);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
const DEFAULT_CONFIG = () => {
  const outputs = {};
  Object.values(OUTPUT_NAMES).forEach((names, si) => names.forEach((_, i) => { outputs[si + '-' + i] = true; }));
  return { outputs, refs: { 0: true, 1: true, 2: false, 3: false }, layers: [true, true, true, true, true, true, true, true], opts: { ...PUB_OPTS_DEFAULT }, sample: PUB_SAMPLE_DEFAULT }; // 배포 설정 기본값 = 서버와 같은 값 (shared)
};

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
    ...(c.checks || []).map((k) => [k.name, k.ok, k.note || (k.ok ? '입력됨' : '미입력'), CHECK_STEP(k.name)]),
    ['루브릭 가중치', wSum === 100, wSum === 100 ? '합계 100%' : '합계 ' + wSum + '% → 100% 필요', 'eval'],
    ['치명적 오류 기준', (rub.fatal || []).length > 0, (rub.fatal || []).length + '개 선택', 'eval'],
    // 답안지 (모범답안) — AI 비교의 기준. 배포 뒤에도 쓸 수 있어 배포를 막지는 않는다 (soft)
    ...(() => { const p = c.keyProg || []; const have = p.reduce((n, x) => n + x.have, 0), req = p.reduce((n, x) => n + x.req, 0);
      return [['답안지 (모범답안)', req > 0 && have >= req, p.length ? `작성 ${have} / ${req}${have < req ? ' · 배포 뒤에도 쓸 수 있음' : ''}` : '확인 중…', 'key', true]]; })()
  ];
  const step = Math.min(LAST, s.step || 0);
  // 3 채점 기준 = the prototype's 'eval' view · 4 배포 = the prototype's step 2 (at(i) = the prototype step i is shown)
  const adv = step === 2 ? 'eval' : null;
  const keyProg = c.keyProg || [];
  const keyHave = keyProg.reduce((n, x) => n + x.have, 0), keyReq = keyProg.reduce((n, x) => n + x.req, 0);
  const keyNext = MDMP_STEPS.find((st) => { const p = keyProg.find((x) => x.n === st.n); return p && p.have < p.req; });
  // 모범답안 작성: 학생과 같은 전체 화면 (답안지 모드 /k/:id/…) · 고른 단계가 없으면 이어 쓸 단계부터 · 닫기는 연 출제 단계로 (sessionStorage keyBack)
  const openKey = async (screen) => {
    await c.flush();
    try { sessionStorage.setItem('mdmp.keyBack.' + t.id, `/i/${t.id}/Author?step=${step + 1}`); } catch { /* 비공개 창 */ }
    window.location.assign(appUrl(`/k/${t.id}/${screen || keyNext?.screen || 'Main'}`));
  };
  const go = (x) => {
    if (x === 'key') return openKey();
    self.setState({ step: Math.max(0, Math.min(LAST, typeof x === 'string' ? VIEW_STEP[x] : x)) });
  };
  const at = (i) => !adv && (step === LAST ? 2 : step) === i;
  const base = DEFAULT_CONFIG(), R0 = RUBRIC_DEFAULT[t.type];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const advChanged = {
    out: !same(cfg.outputs, base.outputs) || !same(cfg.layers, base.layers) || !same(cfg.refs, base.refs),
    eval: !same(rub.areas.map((a) => a.w), R0.areas.map((a) => a.w)) || !same([...(rub.fatal || [])].sort(), [...R0.fatal].sort())
  };
  const ready = editable && checks.filter((k) => !k[4]).every((k) => k[1]);
  const openAt = s.openEdit ?? (t.openAt ? mdhm(t.openAt) : '');
  const openIso = openAt.trim() ? fromMDHM(openAt) : new Date().toISOString();
  // 마감 = 공개 + 제한시간 · 「2026년 11월 13일 (금) 12:00」 (사용자 2026-11-13 「마감 시간도 제대로 써줘」 — 「11-13 01:28」 이었다) · 공개를 비우면 배포한 때부터
  const hrs = t.minutes % 60 ? (t.minutes / 60).toFixed(1) : String(t.minutes / 60);
  const closeAt = !editable && t.closeAt ? fullDT(t.closeAt) : openAt.trim() && openIso ? fullDT(new Date(Date.parse(openIso) + t.minutes * 60000).toISOString()) : `배포 후 ${hrs}시간`;
  const stu = c.students?.length ?? 0;
  const readyTextV = !editable ? `${{ open: '진행 중', closed: '마감', released: '결과 공개' }[t.status] || '배포 완료'}(공개 ${t.openAt ? fullDT(t.openAt) : '—'}). 문제지는 수정할 수 없습니다.` : ready ? `배포 준비가 끝났습니다. ${openAt.trim() ? fullDT(fromMDHM(openAt)) + '에' : '지금'} 학생 ${stu}명에게 공개됩니다.` : '빨간 항목을 입력해야 배포할 수 있습니다. 항목을 누르면 해당 화면으로 이동합니다.';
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
      // 적 방책: 예전엔 교관 제공이라 늘 false 로 저장됐다 — 새로 고른 적 (enemyLayer) 이 없으면 켠 것으로 (server needOf 와 같다)
      const on = i === 0 && !cfg.enemyLayer ? true : !!cfg.layers[i];
      return { ...l, on, pick: () => { const a = cfg.layers.slice(); a[i] = !on; setCfg({ layers: a, ...(i === 0 ? { enemyLayer: true } : {}) }); }, bg: on ? '#E8F3FF' : '#FFFFFF', bd: on ? '#3182F6' : '#D1D6DB' };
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
    readyText: readyTextV,
    previewHref: '#',
    footNote: c.msg || '', // 아래 막대 설명 문장 없음 (모바일 검수 2026-10-30)
    notReady: !ready, deployBg: ready ? '#3182F6' : '#B0B8C1', deployLabel: !editable ? '배포됨' : ready ? `배포 · ${t.code}` : '점검 항목 미충족', deployHref: '#',
    $t: texts({ '08:55': hhmm(c.now.toISOString()), '초안 자동 저장': statusText,
      '템플릿 불러오기': '기본값으로 되돌리기', '· 영역별 A+~F · 가중 합산 · 기준 문구는 템플릿에서 불러옴': '· 영역별 A+~F · 가중 합산 · 영역마다 설명 · 등급 기준을 씀 (칸을 벗어나면 저장)', '대상 기수 · 반': '대상 학생',
      '· 학생 1단계 화면의 「상급부대 계획·명령」「작전지역 지도」「적 상황·정보」로 표시됩니다': '',
      '공개 시각': '공개 시각', '교관 전용 · 출제 의도와 모범 답안 요지': '교관 전용 · 출제 의도', '답안 평가 화면의 루브릭 옆에 함께 표시됩니다': '답안 평가 화면에 표시' }),
    $el: els({
      // 출제 중에는 다른 화면으로 가는 메뉴 (과제 현황 · 과제 출제 · 답안 평가) 대신 「닫기」 하나 (아래 $after)
      'a:과제 현황': { hidden: true },
      // 제목 두 줄 (「교관 모드 · 과제 출제 · 초안 [D-03]」 + 과제명) 대신 한 줄: 과제 출제 | 타입 · [번호] 과제명 (아래 $after div#3 —
      //   사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」. 첫 화면 「출제 계속」 · 「공개 설정」 · 「+ 새 과제 출제」 가 여는 화면)
      'header#2': { style: HDR }, 'div#3': { hidden: true },
      'a:과제 출제': { hidden: true },
      'a:답안 평가': { hidden: true },
      // 단계 (과제 · 문제지 · 산출물 · 채점 기준 · 배포)는 머리줄 아래 줄 (아래 $after header#2 — 학생 단계 바와 같은 모양)
      'nav:출제 단계': { hidden: true }, // 머리줄은 학생 단계 화면처럼 한 줄 (제목 · 시각 · 닫기) — 단계는 그 아래 줄
      'span#7': { hidden: true }, // 머리줄 시계 없음 — 문제를 내는 교관에게 시각은 필요 없다 (교관 2026-10-30 「교관이 문제 내는데 위에 타이머 머니」)
      'main#13': { className: 'ia-scroll' }, // 넘치면 스크롤 (채점 기준 「치명적 오류」 줄이 잘렸다) // 모범답안 단계: 시안 본문 대신 아래 $after main#13
      // 「다음」 = 학생 단계 화면의 다음 단추와 같은 초록
      'button#144': { style: { height: '48px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '600' } },
      'input#20': { ...field(t.title, (x) => c.edit({ title: x }), !editable), 'aria-label': '과제명' },
      // 훈련 시나리오명 칸 없음 — 과제명과 하나로 (사용자 2026-11-12 「과제명과 훈련시나리오명을 달리해야 해??」 → ㅇㅇ) · 적어 둔 값은 DB 에 남는다
      'label#41': { hidden: true },
      'textarea:출제 의도 · 기대하는 주공 축선 · 치명적 오류로 볼 판단 · 2차 채점자에게 전달할 기준': field(t.note, (x) => c.edit({ note: x })),
      // 공개 시각: 글칸 (MM-DD HH:MM) 대신 날짜 · 시각 고르기 (사용자 2026-11-12 「공개 시각 입력 방식은 텍스트필드 말고」) — 저장 형식은 그대로, 비우면 즉시 공개
      // 브라우저 날짜칸은 숨기고 (아래 $after 의 글 칸이 대신 — 누르면 날짜 · 시각 고르기) · 마감 이름표도 우리 글로
      'input#120': { hidden: true }, 'span#122': { hidden: true },
      // 공개 · 마감 두 칸은 같은 폭 (공개 칸의 「지우기」 때문에 넓어지지 않게)
      'label#119': { style: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#4E5968' } }, 'div#121': { style: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#4E5968' } },
      // one section per step · the shown one fills the screen (styles.css .ia-*)
      'section:기본 정보': { hidden: !at(0), className: 'ia-fill' }, /* 카드가 화면 높이를 채운다 (아래 공백 — 교관 2026-10-30) */ 'span#17': { hidden: true }, /* 기본 정보 카드는 내용 높이 · 「과제 코드는 …」 설명 없음 (모바일 검수 2026-10-30) */ 'div#31': { className: 'ia-col' }, 'div#34': { hidden: true }, 'span#33': { hidden: true }, 'section:시나리오 자료': { hidden: !at(1), className: 'ia-fill' }, 'section:교관 전용 메모': { hidden: true } /* 출제 의도 메모 칸 없앰 (사용자 2026-11-13 「아예 없는게 나은거 아냐?」) */,
      'section:평가 루브릭': { hidden: true },
      // 시안은 「평가 · 배포」 한 단계 — 지금은 채점 기준 · 배포가 따로라 채점 기준에는 배포 설정 · 출제 점검을 숨김 (교관 2026-11-01 「채점 기준 아래에 배포 설정 들어가 있다」)
      // 출제 점검 카드는 시안의 한 줄 목록 대신 묶음 카드 (아래 $after — instAuthor/PubChecks: 명령서 · 모범답안에서 빠진 것까지)
      'section:배포 설정': { hidden: adv === 'eval' }, 'section:출제 점검': { hidden: true },
      // 배포 설정 · 출제 점검 줄: 남은 높이에 끼워 줄이면 (flex 1 · minHeight 0) 출제 점검의 끝 줄 · 상태 줄이 카드 밖으로 나왔다 (사용자 2026-11-12 「배포 화면도 깨졌다」) — 내용만큼 늘고 화면이 스크롤
      // 세로 화면 (폭 900 아래) 은 배포 설정 위 · 출제 점검 아래 (styles.css .ia-pub) — 나란히 두면 점검 글이 서너 줄로 접혔다
      'div#114': { className: 'ia-pub', style: { flex: '1 0 auto', display: 'flex', gap: '10px', alignItems: 'stretch' } },
      // 문제지: ProblemSheet replaces the prototype's 첨부 row and 지도 · 적 상황 row
      'div#43': { hidden: true }, 'div#50': { hidden: true }, 'div#37': { hidden: true }, 'label#41': { hidden: true }, 'div#71': { className: 'ia-grid' }, 'div#93': { className: 'ia-layers' },
      'a:템플릿 불러오기': { href: '#', onClick: (e) => { e.preventDefault(); if (!window.confirm('루브릭을 기본값으로 되돌릴까요? (가중치 · 치명적 오류 · 영역 설명 · 등급 기준 · AI 항목 가중치)')) return; self.setState({ wEdit: null }); putRubric(RUBRIC_DEFAULT[t.type].areas, RUBRIC_DEFAULT[t.type].fatal, null); } },
      'button:+ 추가': { onClick: () => { const n = window.prompt('치명적 오류 이름'); if (n && n.trim()) { self.setState({ extraTags: [...(s.extraTags || []), n.trim()] }); putRubric(rub.areas.map((r, k) => ({ ...r, w: w[k] })), [...(rub.fatal || []), n.trim()]); } } },
      // the prototype's section numbers (1~6) do not match the 5 steps
      'span#15': { hidden: true }, 'span#66': { hidden: true }, 'span#89': { hidden: true }, 'span#97': { hidden: true }, 'span#116': { hidden: true },
      // 저장은 자동 (그리고 「다음」마다) — 임시 저장 버튼은 없다. 학생 화면 미리보기는 마지막 「배포」 단계에서 최종 화면 보기
      'button:임시 저장': { hidden: true },
      'a:학생 화면 미리보기': { hidden: true }, // 문제지 단계가 학생이 보는 그대로 — 미리보기 단추 없앰 (사용자 2026-11-13 「학생화면 미리보기가 필요하나」)
      'a#145': { href: '#', onClick: async (e) => { e.preventDefault(); if (ready && openIso) await c.publish(openAt.trim() ? openIso : null); } },
    }),
    $after: (key, idx) => {
      // 머리 줄 (과제 이름 뒤): 단계 1 과제 · 2 문제지 · 3 산출물 · 4 채점 기준 · 5 배포 — 어두운 머리 줄 위의 분절 단추 (3 · 4는 기본값에서 바꾸면 노란 점)
      // 단계 = 학생 단계 화면과 같은 자리 · 모양 (머리줄 아래 짙은 줄 · 단계마다 같은 폭 · 지금 단계만 노란 번호) — 교관 2026-10-30 「UI나 전체 구조를 학생꺼에 맞춰봐」
      if (key === 'header#2') return [
        <nav key="steps" aria-label="출제 단계" className="ia-steps" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', background: '#FFFFFF', borderTop: '1px solid #E5E8EB' }}>
          {STEPS.map((name, i) => {
            const on = step === i, ch = i === 2 && advChanged.eval;
            return (
              <button key={name} type="button" aria-current={on ? 'step' : undefined} onClick={() => go(i)}
                style={{ flex: 1, minWidth: 0, height: 44, padding: '0 8px', borderRadius: 10, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 14, fontWeight: on ? 700 : 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
                  background: on ? '#E8F3FF' : 'transparent', color: '#191F28' }}>
                <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: '50%', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxSizing: 'border-box',
                  background: on ? '#FFBD51' : 'transparent', color: on ? '#191F28' : '#6B7684', border: on ? 'none' : '1.5px solid #D1D6DB' }}>{i + 1}</span>{name}
                {ch && <span aria-label="변경됨" title="기본값에서 바꿈" style={{ width: 7, height: 7, borderRadius: '50%', background: '#FFBD51' }} />}
              </button>
            );
          })}
        </nav>,
        null
      ];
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
          {/* 모범답안 작성 (출제와 따로 · 학생과 같은 전체 화면) — 어느 출제 단계에서나. 작성 n / m 은 다 쓰면 회색 · 남으면 주황 */}
          {t.id && (
            <button type="button" onClick={() => openKey()} title="학생과 같은 1 ~ 7단계 화면에서 모범답안을 씁니다 · 닫으면 이 화면으로"
              style={{ height: 44, marginLeft: 8, padding: '0 14px', borderRadius: 10, border: '1px solid #191F28', background: '#191F28', color: '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' }}>
              모범답안 작성
              {c.keyStale ? <span style={{ fontSize: 13, fontWeight: 500, color: '#FFBD51' }}>명령서 변경</span> : keyReq > 0 && <span style={{ fontSize: 13, fontWeight: 500, color: keyHave >= keyReq ? '#B0B8C1' : '#FFBD51', fontVariantNumeric: 'tabular-nums' }}>{keyHave}/{keyReq}</span>}
            </button>
          )}
          <button type="button" aria-label="닫기" onClick={async () => { await c.flush(); if (!['draft', 'scheduled'].includes(t.status) || !t.id) window.location.assign(appUrl('/')); else self.setState({ closing: true }); }}
            style={{ height: 44, marginLeft: 8, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
          </button>
          {s.closing && <CloseAsk task={t} onKeep={() => window.location.assign(appUrl('/'))} onCancel={() => self.setState({ closing: false })} />}
        </span>
      );
      // 공개 시각 칸: 정한 시각을 글로 (「2026년 11월 13일 (금) 09:00」 · 비면 「지정 안 함 · 배포하면 바로 공개」) — 칸 위에 투명한 날짜칸을 겹쳐
      //   누르면 단말의 날짜 · 시각 고르기가 열린다 · 「지우기」 = 바로 공개 (사용자 2026-11-13 「기본 플레이스홀더를 저런 식으로 넣지 말고」)
      if (key === 'input#120') return (
        <span key="openpick" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, height: 44, boxSizing: 'border-box', padding: '0 8px 0 12px', border: '1px solid #D1D6DB', borderRadius: 10, background: editable ? '#FFFFFF' : '#F2F4F6', fontSize: 15, color: openAt.trim() ? '#191F28' : '#6B7684' }}>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: 'tabular-nums' }}>{openAt.trim() ? fullDT(fromMDHM(openAt)) : '배포 즉시'}</span>
          {editable && <input type="datetime-local" aria-label="공개 시각 고르기" value={toLocalDT(openAt)} onChange={(e) => self.setState({ openEdit: fromLocalDT(e.target.value) })}
            onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* 지원 안 함 */ } }}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 'none' }} />}
          {editable && openAt.trim() && <button type="button" aria-label="공개 시각 지우기 (바로 공개)" title="지우기 (바로 공개)" onClick={() => self.setState({ openEdit: '' })} style={{ position: 'relative', zIndex: 1, flex: 'none', width: 24, height: 24, padding: 0, borderRadius: 12, border: 'none', background: '#F2F4F6', color: '#4E5968', fontSize: 14, lineHeight: 1, fontFamily: 'inherit', cursor: 'pointer' }}>✕</button>}
          {/* 달력 아이콘 — 눌러서 고르는 칸으로 보이게 (사용자 2026-11-13 「눌러서 뭔가를 수정할 수 있는 거라고 안 보여」) */}
          {editable && <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4E5968" strokeWidth="1.8" strokeLinecap="round" style={{ flex: 'none', pointerEvents: 'none' }}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>}
        </span>
      );
      if (key === 'span#122') return <span key="closelab">마감 시각</span>;
      // 출제 중 (초안) 에는 제목만 — 쓰는 중인 과제명이 자동 저장마다 머리줄에 따라 붙었다 (사용자 2026-11-12 「과제 출제 중에 과제명이 탑바에 붙어? 아직 저장도 안 했는데」)
      if (key === 'div#3') return <FrameTitle key="title" title="과제 출제" task={t.status === 'draft' || !t.id ? null : t} />;
      // 출제 점검에서 문제지 항목을 누르면 그 탭으로 (pbKick 이 바뀌면 새로 열려 tab0 을 따른다)
      if (key === 'label#41') return <ProblemSheet key={'pb' + (s.pbKick || 0)} tab0={s.pbTab || 0} task={t} editable={editable} edit={c.edit} setTask={c.setTask} rerender={() => self.forceUpdate()} />;
      if (key === 'section:출제 점검' && step === LAST) return (
        <PubChecks key="pc" editable={editable} keyStale={c.keyStale} checks={c.checks} docRows={c.docRep?.rows} task={t} keyOut={c.keyOut} keyProg={c.keyProg} wSum={wSum} fatalN={(rub.fatal || []).length}
          go={go} goDoc={(tab) => { go(1); self.setState({ pbTab: tab, pbKick: (s.pbKick || 0) + 1 }); }}
          goKey={(screen) => openKey(screen)}
          readyText={readyTextV} readyBg={ready ? '#DFF5EA' : '#FFE0B0'} readyFg={ready ? '#027648' : '#C24700'} />
      );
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
  const [keyOut, setKeyOut] = useState(null);
  const [keyStale, setKeyStale] = useState(false); // 명령서가 AI 가 모범답안을 채울 때와 달라짐 — 모범답안 화면을 열면 다시 채운다     // 답안지 항목별 작성 여부 (stepOutputs — 켠 항목만)
  const [save, setSave] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(new Date());
  const pending = useRef({});
  const timer = useRef(0);
  const id = task?.id;
  const reloadKey = () => id && api.get(`/tasks/${id}/keysub`).then((r) => { setKeyProg(r.submission?.progress || []); setKeyOut(r.submission?.outputs || null); setKeyStale(!!r.stale); }).catch(() => {});
  // 출제 점검: 서버 필수 항목 + 명령서 읽기 결과 (못 읽은 것 — 배포 단계에서 챙길 것)
  const [docRep, setDocRep] = useState(null);
  const loadChecks = useCallback((tid) => Promise.all([
    api.get(`/tasks/${tid}/checks`).then(setChecks).catch(() => {}),
    api.get(`/tasks/${tid}/hq/report`).then(setDocRep).catch(() => setDocRep(null)),
    // 명령서를 고친 뒤 「명령서 변경」 표시 (peek: 모범답안이 없으면 만들지 않는다)
    api.get(`/tasks/${tid}/keysub?peek=1`).then((r) => setKeyStale(!!r.stale)).catch(() => {})
  ]), []);
  useEffect(() => {
    (async () => {
      try {
        // 새 과제: 초안을 바로 만들고 그 주소로 (유형은 1단계에서 바꿈)
        const t = taskId ? await api.get(`/tasks/${taskId}`) : await api.post('/tasks', { type: 'def' });
        if (!taskId) nav(`/i/${t.id}/Author`, { replace: true });
        setTask(t); loadChecks(t.id);
        api.get(`/tasks/${t.id}/keysub`).then((r) => { setKeyProg(r.submission?.progress || []); setKeyOut(r.submission?.outputs || null); setKeyStale(!!r.stale); }).catch(() => setKeyProg([]));
      } catch (e) { setErr(e.message); }
    })();
    api.get('/students').then(setStudents).catch(() => setStudents([]));
    const i = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(i);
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
    user, task, checks, docRep, students, keyProg, setKeyProg, keyOut, keyStale, reloadKey, save, savedAt, msg, now,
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

