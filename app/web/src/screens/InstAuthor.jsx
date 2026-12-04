// 교관 · 과제 출제 (InstAuthor prototype, ../참고/InstAuthor.dc.html) — 4 steps, wired to the task (자동 저장: PUT /tasks/:id 0.8 s after a change)
//   1 과제: 과제명 · 작전 유형 · 작전 부대 · 제한시간 · 대상 학생 (전체 · 학생 지정 → task.targets; the roster fills the rest)
//   2 문제지: the student's 1단계 three buttons as tabs (pages/problem/ProblemSheet.jsx — 상급부대 계획 · 명령 / 작전지역 지도 /
//     적 상황 · 정보) · 작전명령 문서 · 시나리오 보관함 fill them · the prototype's 첨부 · 지도 · 적 상황 rows are hidden
//   3 채점 기준: 루브릭 (보기 · 다른 루브릭 고르기 · 이 과제만 고치기 — instAuthor/TaskRubric · pages/inst/Rubric)
//   4 배포: 배포 설정 (공개 시각 · 옵션 넷 · 2차 채점 표본 → config, shared PUB_*) · 출제 점검 (instAuthor/PubChecks — 서버 점검 · 명령서 읽기 결과 · 모범답안 · 루브릭)
//   모범답안은 출제 단계가 아니다 — 머리줄 「모범답안 작성」 이 학생과 같은 전체 화면 (/k/:id/…) 을 연다
//   배포 → POST /tasks/:id/publish · 공개된 과제는 내용 읽기 전용 (서버 규칙)
import { ask } from '../pages/Dialog.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import GenInstAuthor from './gen/InstAuthor.jsx';
import { wire, field, texts, els } from '../dc/wire.js';
import { ScreenCtx } from '../data/ctx.js';
import { api, getToken, hhmm, mdhm, p2, fullDT } from '../data/api.js';
import { useLive } from '../data/live.js';
import { RUBRIC_DEFAULT, rubricFor, OUTPUT_NAMES, STEPS as MDMP_STEPS, PUB_OPTS_DEFAULT, PUB_SAMPLE_DEFAULT } from '../../../shared/mdmp.js';
import ProblemSheet from '../pages/problem/ProblemSheet.jsx';
import { appUrl } from '../role.js';
import { TaskRubric } from './instAuthor/TaskRubric.jsx';
import { Targets } from './instAuthor/Targets.jsx';
import { CloseAsk } from './instAuthor/CloseAsk.jsx';
import { PubChecks } from './instAuthor/PubChecks.jsx';
import { AuthorStages, NextStageAsk } from './instAuthor/AuthorStages.jsx';
import { Loading } from '../app/shared.jsx';
import { FrameTitle, HDR, fmtDur } from './common.jsx';
import { notify } from '../pages/LiveNotice.jsx';

import { UNITS, echelonOf } from '../../../shared/echelon.js'; // 작전 부대 목록 · 제대 표는 shared 하나 (같은 값 — 사용자 2026-12-03)
// 산출물 단계 뺌 (교관 2026-10-30 「산출물 단계는 불필요」) — 요구 산출물 · 도/서식은 기본값 (모두)
// 모범답안은 출제 단계가 아니다 (사용자 2026-11-13 「문제 내는거 따로, 모범답안 입력 따로 아예 분리」): 출제 안의 칸 (iframe) 은 출제 단계 줄 + 1 ~ 7단계 줄이
//   겹쳐 학생 화면보다 좁았다 → 머리줄 · 배포 점검의 「모범답안 작성」 이 학생과 같은 전체 화면 (/k/:id/…) 을 연다 · 닫으면 연 단계로
const STEPS = ['과제', '문제지', '채점 기준', '배포'];
const LAST = STEPS.length - 1;
// 공개 시각: 저장 형식 'MM-DD HH:MM' (this year) ↔ 고르기 (datetime-local) · 보이는 글은 data/api.js fullDT
const toLocalDT = (mdhmS) => { const iso = fromMDHM(mdhmS); if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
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
  const putRubric = (areas, fatal, itemW = rub.itemW, score = itemW === null ? null : rub.score) => c.saveRubric({ areas, fatal, ...(itemW ? { itemW } : {}), ...(score ? { score } : {}) }); // 환산 (score) 도 함께 — 비중만 고쳐도 지워지지 않게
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
  const step = Math.min(LAST, s.step || 0);
  // 3 채점 기준 = the prototype's 'eval' view · 4 배포 = the prototype's step 2 (at(i) = the prototype step i is shown)
  const adv = step === 2 ? 'eval' : null;
  const keyProg = c.keyProg || [];
  const keyHave = keyProg.reduce((n, x) => n + x.have, 0), keyReq = keyProg.reduce((n, x) => n + x.req, 0);
  const keyNext = MDMP_STEPS.find((st) => { const p = keyProg.find((x) => x.n === st.n); return p && p.have < p.req; });
  // 모범답안 작성: 학생과 같은 전체 화면 (답안지 모드 /k/:id/…) · 고른 단계가 없으면 이어 쓸 단계부터 · 닫기는 연 출제 단계로 (sessionStorage keyBack)
  // check: 배포 점검의 빈 항목에서 — 모범답안 화면이 빈 칸을 빨갛게 표시한다 (app/MissMarks.jsx)
  const openKey = async (screen, check = false) => {
    await c.flush();
    try { sessionStorage.setItem('mdmp.keyBack.' + t.id, `/i/${t.id}/Author?step=${step + 1}`); } catch { /* 비공개 창 */ }
    window.location.assign(appUrl(`/k/${t.id}/${screen || keyNext?.screen || 'Main'}${check ? '?check=1' : ''}`));
  };
  const go = (n) => self.setState({ step: Math.max(0, Math.min(LAST, n)) });
  const at = (i) => !adv && (step === LAST ? 2 : step) === i;
  // 배포 가능 = 서버 필수 항목 (과제 · 문제지) + 루브릭 (가중치 100% · 치명적 오류) + 모범답안 다 쓰기 (서버 publishMissing 과 같은 기준 — 사용자 2026-11-13
  //   「아직 작성 안 된 상태에서 배포가 되네???」). 명령서에서 못 읽은 것 · 명령서 변경은 막지 않는다
  const keyDone = keyReq > 0 && keyHave >= keyReq;
  // ① 문제 만들기의 미입력 (서버 점검 · 루브릭) — 단계 바 · 「2단계로 진행할까요?」 창
  const probMiss = (c.checks || []).filter((k) => !k.ok).length + (wSum === 100 ? 0 : 1) + ((rub.fatal || []).length ? 0 : 1);
  const probMissNames = [...(c.checks || []).filter((k) => !k.ok).map((k) => k.name || k.label || '입력 항목'), ...(wSum === 100 ? [] : ['루브릭 가중치 합 100%']), ...((rub.fatal || []).length ? [] : ['치명적 오류 기준'])];
  const probDone = !!c.checks && probMiss === 0;
  const ready = editable && probDone && keyDone;
  const readyBg = ready ? '#DFF5EA' : '#FFE0B0', readyFg = ready ? '#027648' : '#C24700';
  const openAt = s.openEdit ?? (t.openAt ? mdhm(t.openAt) : '');
  const openIso = openAt.trim() ? fromMDHM(openAt) : new Date().toISOString();
  // 마감 = 공개 + 제한시간 · 「2026년 11월 13일 (금) 12:00」 (사용자 2026-11-13 「마감 시간도 제대로 써줘」 — 「11-13 01:28」 이었다) · 공개를 비우면 배포한 때부터
  // 시간 표기는 다른 화면과 같게 「4시간 30분」 (검수 2026-11-20 — 출제 화면만 「4.5시간」 이었다)
  const hrs = fmtDur(t.minutes);
  const closeAt = !editable && t.closeAt ? fullDT(t.closeAt) : openAt.trim() && openIso ? fullDT(new Date(Date.parse(openIso) + t.minutes * 60000).toISOString()) : `배포 후 ${hrs}`;
  const stu = c.students?.length ?? 0;
  const readyTextV = !editable ? `${{ open: '진행 중', closed: '마감', released: '결과 공개' }[t.status] || '배포 완료'}, 공개 ${t.openAt ? fullDT(t.openAt) : '—'}` : ready ? `${openAt.trim() ? fullDT(openIso) : '배포 즉시'} 학생 ${stu}명에게 공개` : '미입력 항목 있음';
  // 배포한 과제 (진행 중 · 마감 · 공개) 는 저장 시각이 아니라 상태를 늘 — 진행 중에 제한시간을 늘려도 「진행 중 · 읽기 전용」 유지 (검수 2026-11-20)
  const liveText = { open: '진행 중 · 읽기 전용', closed: '마감 · 읽기 전용', released: '결과 공개 · 읽기 전용' }[t.status];
  const statusText = !editable && liveText ? (c.save === 'saving' ? `${liveText} · 저장 중…` : c.save === 'error' ? `${liveText} · 저장 실패` : liveText)
    : c.save === 'saving' ? '저장 중…' : c.save === 'error' ? '저장 실패' : c.savedAt ? `자동 저장 ${hhmm(c.savedAt)}` : editable ? '초안 자동 저장' : liveText;

  return {
    code: t.code, title: t.title, setTitle: () => {},
    steps: STEPS.map((name, i) => {
      const a = at(i), d = i < step;
      return { n: i + 1, name, sub: '', on: a, pick: () => go(i), fw: a ? '700' : '500', bg: a ? '#F2F4F6' : '#FFFFFF', fg: '#191F28', bd: a ? '#191F28' : '#D1D6DB', subFg: '#4E5968', dotBg: a ? '#3182F6' : d ? '#B0B8C1' : 'transparent', dotFg: a || d ? '#FFFFFF' : '#191F28', dotBd: a ? '#3182F6' : d ? '#B0B8C1' : '#D1D6DB' }; // 지금 단계 = 파란 원 // 검은 채움 · 주황 · 파랑 원 → 회색 바탕 · 진한 원 (화면 검수 2026-11-18)
    }),
    // prototype step 0 = 과제 · 문제지 sections · step 1 = 요구 산출물 (안 씀) · step 2 = 루브릭 · 배포
    is0: adv === 'eval' || (!adv && step < 2), is1: false, is2: adv === 'eval' || at(2),
    // 「다음」: ① 의 마지막 (채점 기준) 에서는 「2단계로 진행할까요?」 → 예 = 모범답안 · 배포의 「이전」 = 모범답안 (7단계)
    prev: () => (step === LAST ? openKey('Order') : go(step - 1)), noPrev: step === 0, prevFg: step === 0 ? '#B0B8C1' : '#191F28',
    next: async () => { await c.flush(); if (step === LAST - 1) self.setState({ askNext: true }); else go(step + 1); }, notLast: step < LAST, isLast: step === LAST, nextName: step === LAST - 1 ? '2단계 모범답안' : STEPS[Math.min(LAST, step + 1)],
    queueHref: `/i/${t.id}/InstQueue`,
    types: v.types.map((x, i) => ({ ...x, on: t.type === (i ? 'def' : 'atk'), pick: () => editable && t.type !== (i ? 'def' : 'atk') && c.edit({ type: i ? 'def' : 'atk' }, true), bg: t.type === (i ? 'def' : 'atk') ? '#FFFFFF' : 'transparent', fg: t.type === (i ? 'def' : 'atk') ? '#191F28' : '#6B7684' })), // 하나 고르기: 회색 묶음 · 고른 칸 흰색 (빨강 · 남색 채움 — 화면 검수 2026-11-18)
    units: UNITS.map((u) => ({ name: u, on: t.unit === u, pick: () => editable && c.edit({ unit: u }, true), bg: t.unit === u ? '#FFFFFF' : '#F2F4F6', fg: t.unit === u ? '#191F28' : '#6B7684', bd: t.unit === u ? '#191F28' : '#F2F4F6' })),
    hours: hrs,
    // 제한시간 (점검 2026-11-20 Q-26 · 검수 「+ 는 쓸 수 있게 (마감 연장), − 는 회색 비활성」): 출제 중 · 공개 예정은 둘 다,
    //   진행 중은 늘리기만 — 서버가 줄이기는 409 로 막고 늘리면 마감도 같은 만큼 늦춘다 (tasks/author.js). 바로 저장해 학생 화면에도 곧 반영
    hrDown: () => editable && c.edit({ minutes: Math.max(60, t.minutes - 30) }),
    hrUp: () => (editable ? c.edit({ minutes: Math.min(1440, t.minutes + 30) })
      // 진행 중 연장은 학생 화면 · 마감 시각이 바로 바뀌고 되돌릴 수 없다 — 한 번 묻는다 (감사 2026-11-23 B2)
      : t.status === 'open' && t.minutes < 1440 ? (async () => { if (!(await ask('제한시간을 30분 늘릴까요? 마감도 30분 늦춰지고, 진행 중에는 다시 줄일 수 없습니다.', { ok: '30분 연장' }))) return; c.edit({ minutes: Math.min(1440, t.minutes + 30) }, true); notify('제한시간 30분 연장 · 마감도 30분 늦춤'); })() : undefined),
    classes: [], classCount: 1, studentCount: (t.targets || []).length || stu,
    scenario: t.scenario, setScenario: () => {},
    attCount: 0, atts: [], maps: [], enemy: '', setEnemy: () => {},
    stages: v.stages.map((st, si) => {
      // 항목은 시안의 개수가 아니라 산출물 정의 (OUTPUT_NAMES) 를 따른다 — 새 산출물도 켜고 끈다; 설정에 없는 키는 켜진 것 (서버 needOf 와 같다)
      const names = OUTPUT_NAMES[si + 1] || st.items.map((x) => x.name);
      // 1단계 주요 활동 셋은 산출물에서 뺐다 (사용자 2026-11-20 「답안에 체크를 하는게 너무 이상해」) — 순서는 정의 순서 그대로
      const order = names.map((_, i) => i);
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
    opts: v.opts.map((o, i) => { const on = !!cfg.opts[i]; return { ...o, sub: String(o.sub || '').replace(/\s*\([^)]*\)/g, ''), on, pick: () => setCfg({ opts: { ...cfg.opts, [i]: !on } }), box: on ? '#3182F6' : '#FFFFFF' }; }),
    sample: cfg.sample, smDown: () => setCfg({ sample: Math.max(0, cfg.sample - 1) }), smUp: () => setCfg({ sample: Math.min(10, cfg.sample + 1) }),
    checks: [], // 시안의 한 줄 점검 목록 대신 아래 PubChecks (section:출제 점검 은 숨김)
    readyBg, readyFg, readyText: readyTextV,
    previewHref: '#',
    footNote: c.msg || '', // 아래 막대 설명 문장 없음 (모바일 검수 2026-10-30)
    notReady: !ready, deployBg: ready ? '#3182F6' : '#B0B8C1', deployLabel: !editable ? '배포됨' : ready ? `배포 · ${t.code}` : '점검 항목 미충족', deployHref: '#',
    $t: texts({ '08:55': hhmm(c.now.toISOString()), '초안 자동 저장': statusText,
      '템플릿 불러오기': '기본값으로 되돌리기', '· 영역별 A+~F · 가중 합산 · 기준 문구는 템플릿에서 불러옴': '', '대상 기수 · 반': '대상 학생',
      '제한시간 (1/3 – 2/3 원칙 기준)': '제한시간', '작전 부대 (제대)': '작전 부대', '평가자 간 일치도 계산용 · 무작위 추출': '무작위 추출',
      '· 학생 1단계 화면의 「상급부대 계획·명령」「작전지역 지도」「적 상황·정보」로 표시됩니다': '' }),
    $el: els({
      // 출제 중에는 다른 화면으로 가는 메뉴 (과제 현황 · 과제 출제 · 답안 평가) 대신 「닫기」 하나 (아래 $after)
      'a:과제 현황': { hidden: true },
      // 제목 두 줄 (「교관 모드 · 과제 출제 · 초안 [D-03]」 + 과제명) 대신 한 줄: 과제 출제 | 타입 · [번호] 과제명 (아래 $after div#3 —
      //   사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」. 첫 화면 「출제 계속」 · 「공개 설정」 · 「+ 새 과제 출제」 가 여는 화면)
      'header#2': { style: HDR }, 'div#3': { hidden: true },
      // 제한시간 −/+ : 못 쓰는 단추는 회색 비활성 (진행 중 = − 만 · 마감 · 공개 = 둘 다) — 시안 style 을 다시 적고 흐리게
      'button:제한시간 줄이기': editable ? undefined : { disabled: true, title: t.status === 'open' ? '진행 중에는 줄일 수 없습니다' : '진행이 끝난 과제', style: { width: '48px', height: '100%', border: 'none', background: '#F2F4F6', fontSize: '18px', opacity: 0.4, cursor: 'not-allowed' } },
      'button:제한시간 늘리기': editable || t.status === 'open' ? (editable ? undefined : { title: '제한시간 30분 연장 (마감도 같이 늦춤)', style: { width: '48px', height: '100%', border: 'none', background: '#F2F4F6', fontSize: '18px', cursor: 'pointer' } }) : { disabled: true, title: '진행이 끝난 과제', style: { width: '48px', height: '100%', border: 'none', background: '#F2F4F6', fontSize: '18px', opacity: 0.4, cursor: 'not-allowed' } },
      'a:과제 출제': { hidden: true }, // 시안의 머리줄 메뉴 「과제 출제」 — 숨김: 위 주석 (머리줄 정리 2026-11-12)
      'a:답안 평가': { hidden: true }, // 시안의 머리줄 메뉴 「답안 평가」 — 숨김: 위와 같음
      // 단계 (과제 · 문제지 · 채점 기준 · 배포)는 머리줄 아래 줄 (아래 $after header#2 — 학생 단계 바와 같은 모양)
      'nav:출제 단계': { hidden: true }, // 머리줄은 학생 단계 화면처럼 한 줄 (제목 · 시각 · 닫기) — 단계는 그 아래 줄
      'span#7': { hidden: true }, // 머리줄 시계 없음 — 문제를 내는 교관에게 시각은 필요 없다 (교관 2026-10-30 「교관이 문제 내는데 위에 타이머 머니」)
      // 띠 줄이기 (사용자 2026-12-03 「상단 탭 영역들의 높이가 너무 높아서 콘텐츠 영역이 너무 좁더라」) — style 덮어쓰기는 시안 style 을 통째로 바꾸니 속성을 다 적는다:
      //   문제지 단계의 본문 위 여백 10 → 6 · 꼬리줄 72 → 56 (단추 48 → 40)
      'main#13': { className: 'ia-scroll', ...(step === 1 ? { style: { flex: '1', minHeight: '0', boxSizing: 'border-box', padding: '6px 20px 6px', display: 'flex', flexDirection: 'column', gap: '10px', overflow: 'hidden' } } : {}) }, // 문제지 카드 아래 여백 12 → 6 · 카드 안 아래 12 → 8 (2026-12-04) // 넘치면 스크롤 (채점 기준 「치명적 오류」 줄이 잘렸다)
      'footer#142': { style: { height: '56px', flex: 'none', boxSizing: 'border-box', padding: '0 20px', display: 'flex', alignItems: 'center', gap: '10px', background: '#FFFFFF', borderTop: '1px solid #E5E8EB' } },
      'button:이전': { style: { height: '40px', padding: '0 16px', borderRadius: '10px', border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: '15px', color: step === 0 ? '#B0B8C1' : '#191F28' } },
      // 「다음」 = 학생 단계 화면의 다음 단추와 같은 초록
      'button#144': { style: { height: '40px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '600' } },
      // 읽기 전용이면 회색 칸 (흰 칸이라 고칠 수 있어 보였다 — 감사 2026-11-23 B4) · 그대로면 시안 모양
      'input#20': { ...field(t.title, (x) => c.edit({ title: x.slice(0, 40) }), !editable), 'aria-label': '과제명', maxLength: 40, title: editable ? '40자까지' : '공개한 과제는 과제명을 바꿀 수 없습니다', ...(editable ? {} : { style: { height: '46px', boxSizing: 'border-box', padding: '0 12px', border: '1px solid #E5E8EB', borderRadius: '10px', fontSize: '15px', color: '#4E5968', background: '#F2F4F6', cursor: 'default', outline: 'none' } }) }, // 첫 화면 카드에 두 줄로 들어가는 길이
      // 훈련 시나리오명 칸 없음 — 과제명과 하나로 (사용자 2026-11-12 「과제명과 훈련시나리오명을 달리해야 해??」 → ㅇㅇ) · 적어 둔 값은 DB 에 남는다
      'label#41': { hidden: true },
      // 공개 시각: 글칸 (MM-DD HH:MM) 대신 날짜 · 시각 고르기 (사용자 2026-11-12 「공개 시각 입력 방식은 텍스트필드 말고」) — 저장 형식은 그대로, 비우면 즉시 공개
      // 브라우저 날짜칸은 숨기고 (아래 $after 의 글 칸이 대신 — 누르면 날짜 · 시각 고르기) · 마감 이름표도 우리 글로
      'input#120': { hidden: true }, 'span#122': { hidden: true },
      'span#30': { hidden: true }, // 시안의 「{시간}시간」 — 「4시간 30분」 으로 다시 쓴다 ($after)
      // 공개 · 마감 두 칸은 같은 폭 (공개 칸의 「지우기」 때문에 넓어지지 않게)
      'label#119': { style: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#4E5968' } }, 'div#121': { style: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#4E5968' } },
      // one section per step · the shown one fills the screen (styles.css .ia-*)
      'section:기본 정보': { hidden: !at(0), className: 'ia-fill' }, /* 카드가 화면 높이를 채운다 (아래 공백 — 교관 2026-10-30) */ 'span#17': { hidden: true }, /* 기본 정보 카드는 내용 높이 · 「과제 코드는 …」 설명 없음 (모바일 검수 2026-10-30) */ 'div#31': { className: 'ia-col' }, 'div#34': { hidden: true }, 'span#33': { hidden: true }, 'section:시나리오 자료': { hidden: !at(1), className: 'ia-fill', /* 카드 위 여백 10 → 6 (2026-12-03 — 시안 style 을 다 적음) */ style: { flex: 'none', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', padding: '6px 16px 8px', display: 'flex', flexDirection: 'column', gap: '8px', overflow: 'hidden' } }, 'section:교관 전용 메모': { hidden: true } /* 출제 의도 메모 칸 없앰 (사용자 2026-11-13 「아예 없는게 나은거 아냐?」) */,
      'section:평가 루브릭': { hidden: true }, // 시안의 「평가 루브릭」 칸 — 숨김: 채점 기준은 출제 3단계 (TaskRubric, $after) 에서
      // 시안은 「평가 · 배포」 한 단계 — 지금은 채점 기준 · 배포가 따로라 채점 기준에는 배포 설정 · 출제 점검을 숨김 (교관 2026-11-01 「채점 기준 아래에 배포 설정 들어가 있다」)
      // 출제 점검은 시안의 한 줄 목록 대신 「제목 | 이름표」 줄 (아래 $after — instAuthor/PubChecks: 명령서 · 모범답안에서 빠진 것까지)
      'section:배포 설정': { hidden: adv === 'eval' }, 'section:출제 점검': { hidden: true },
      // 배포 설정 · 출제 점검 줄: 남은 높이에 끼워 줄이면 (flex 1 · minHeight 0) 출제 점검의 끝 줄 · 상태 줄이 카드 밖으로 나왔다 (사용자 2026-11-12 「배포 화면도 깨졌다」) — 내용만큼 늘고 화면이 스크롤
      // 세로 화면 (폭 900 아래) 은 배포 설정 위 · 출제 점검 아래 (styles.css .ia-pub) — 나란히 두면 점검 글이 서너 줄로 접혔다
      'div#114': { className: 'ia-pub', style: { flex: '1 0 auto', display: 'flex', gap: '10px', alignItems: 'stretch' } },
      // 문제지: ProblemSheet replaces the prototype's 첨부 row and 지도 · 적 상황 row
      'div#43': { hidden: true }, 'div#50': { hidden: true }, 'div#37': { hidden: true }, 'div#71': { className: 'ia-grid' }, 'div#93': { className: 'ia-layers' },
      'a:템플릿 불러오기': { href: '#', onClick: async (e) => { e.preventDefault(); if (!(await ask('루브릭을 기본값으로 되돌릴까요?', { ok: '되돌리기' }))) return; self.setState({ wEdit: null }); { const rb = rubricFor(t.type, t.unit); putRubric(rb.areas, rb.fatal, null); } /* 그 작전 부대의 기본값 (중대 · 연대 과제가 대대 문장으로 돌아갔다 — 검토 2026-12-03) */ } },
      'button:+ 추가': { onClick: () => { const n = window.prompt('치명적 오류 이름'); if (n && n.trim()) { self.setState({ extraTags: [...(s.extraTags || []), n.trim()] }); putRubric(rub.areas.map((r, k) => ({ ...r, w: w[k] })), [...(rub.fatal || []), n.trim()]); } } },
      // the prototype's section numbers (1~6) do not match the 5 steps
      'span#15': { hidden: true }, 'span#66': { hidden: true }, 'span#89': { hidden: true }, 'span#97': { hidden: true }, 'span#116': { hidden: true },
      // 저장은 자동 (그리고 「다음」마다) — 임시 저장 버튼은 없다
      'button:임시 저장': { hidden: true },
      'a:학생 화면 미리보기': { hidden: true }, // 문제지 단계가 학생이 보는 그대로 — 미리보기 단추 없앰 (사용자 2026-11-13 「학생화면 미리보기가 필요하나」)
      // 배포 단추 48 → 40 (꼬리줄 56 — 2026-12-03 · 시안 style 을 다 적음)
      'a#145': { style: { height: '40px', padding: '0 24px', boxSizing: 'border-box', borderRadius: '10px', background: ready ? '#3182F6' : '#B0B8C1', color: '#FFFFFF', fontSize: '16px', fontWeight: '700', textDecoration: 'none', display: 'flex', alignItems: 'center' }, href: '#', onClick: async (e) => { e.preventDefault(); if (ready && openIso) await c.publish(openAt.trim() ? openIso : null); } },
    }),
    $after: (key, idx) => {
      // 작전 부대가 대대가 아니면 단추 아래 안내 한 줄 (대대 과제는 전과 같은 화면 — 사용자 2026-12-03 「중대, 보병대대(증강), 연대 있잖아 · 그거에 따라 바뀌는 게 있어야」)
      if (key === 'div#26' && echelonOf(t.unit).key !== 'bn') { const e = echelonOf(t.unit); return <span key="unit-hint" style={{ fontSize: 12, lineHeight: 1.4, color: '#6B7684' }}>{e.self} 과제: 전투편성 · 화면 글자가 {e.self} 기준으로 바뀝니다 (단계 구성은 대대와 같습니다)</span>; }
      if (key === 'span#30') return <span key="hrs" style={{ flex: '1', textAlign: 'center', fontSize: '16px', fontWeight: '700', color: '#191F28' }}>{hrs}</span>;
      // 머리 줄 아래: 단계 1 과제 · 2 문제지 · 3 채점 기준 · 4 배포
      // 단계 = 학생 단계 화면과 같은 자리 · 모양 (머리줄 아래 짙은 줄 · 단계마다 같은 폭 · 지금 단계만 노란 번호) — 교관 2026-10-30 「UI나 전체 구조를 학생꺼에 맞춰봐」
      // 단계 바 하나: ① 문제 만들기 (과제 · 문제지 · 채점 기준) › ② 모범답안 › 배포 (instAuthor/AuthorStages — 모범답안 화면도 같은 바)
      if (key === 'header#2') return [
        <AuthorStages key="steps" at={step === LAST ? 'pub' : 'prob'} taskId={t.id} probStep={step} onProb={go} onKey={() => openKey()} onPub={() => go(LAST)}
          probDone={probDone} keyHave={keyHave} keyReq={keyReq} />,
        s.askNext ? <NextStageAsk key="ask" missing={probMiss} names={probMissNames} onNo={() => self.setState({ askNext: false })} onYes={() => { self.setState({ askNext: false }); openKey(); }} /> : null
      ];
      // 시안의 평가 루브릭 카드 (가중치 ± · 치명적 오류) 대신: 과제 루브릭 매트릭스 (보기) · 고르기 · 이 과제만 고치기 (편집 창)
      if (key === 'section:평가 루브릭' && adv === 'eval') return <TaskRubric key="rb" t={t} rub={rub} save={(r) => c.saveRubric(r)} locked={t.status === 'released' ? '결과를 공개한 과제는 채점 기준을 바꿀 수 없습니다' : t.rubricLocked || (t.status && t.status !== 'draft') ? `배포한 과제는 학생에게 문제지를 낸 시점의 채점 기준으로 채점합니다.${t.status === 'scheduled' ? ' 배포를 되돌리면 고칠 수 있습니다.' : ''}` : t.gradingStarted ? '채점이 시작된 과제는 채점 기준을 바꿀 수 없습니다' : ''} />; // 배포 = 채점 기준이 굳는 순간 (사용자 2026-12-03 「문제지에 적용된 시점의 루브릭이 반영되어야 하는거고」)
      // 대상 학생: 전체 · 학생 지정 (명단)
      if (key === 'div#34') return <Targets key="tg" task={t} students={c.students || []} editable={editable} edit={c.edit} />;
      // 머리 줄 맨 오른쪽 (시각 · 저장 상태 뒤): 닫기 — 결과 공개 전이면 「유지하고 닫기 · 과제 삭제」를 묻는다 (모두 자동 저장되어 있다)
      if (key === 'div#6') return (
        <span key="close" style={{ display: 'contents' }}>
          {/* 모범답안 작성 (출제와 따로 · 학생과 같은 전체 화면) — 어느 출제 단계에서나. 작성 n / m 은 다 쓰면 회색 · 남으면 주황 */}
          {/* 머리줄의 「모범답안 작성」 단추는 단계 바의 「② 모범답안」 으로 옮겼다 · 명령서가 바뀌었으면 여기 한 줄로 알린다 */}
          {t.id && c.keyStale && <span style={{ marginLeft: 8, fontSize: 13, fontWeight: 600, color: '#E45600', whiteSpace: 'nowrap' }}>명령서 변경됨</span>}
          <button type="button" aria-label="닫기" onClick={async () => { await c.flush(); if (!['draft', 'scheduled'].includes(t.status) || !t.id) window.location.assign(appUrl('/')); else self.setState({ closing: true }); }}
            style={{ height: 44, marginLeft: 8, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
          </button>
          {s.closing && <CloseAsk task={t} onKeep={() => window.location.assign(appUrl('/'))} onCancel={() => self.setState({ closing: false })} />}
        </span>
      );
      // 공개 시각 칸: 정한 시각을 글로 (「11월 13일 (금) 09:00」 · 비면 「배포 즉시」) — 칸 위에 투명한 날짜칸을 겹쳐
      //   누르면 단말의 날짜 · 시각 고르기가 열린다 · ✕ = 바로 공개 (사용자 2026-11-13 「기본 플레이스홀더를 저런 식으로 넣지 말고」)
      if (key === 'input#120') return (
        <span key="openpick" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, height: 44, boxSizing: 'border-box', padding: '0 8px 0 12px', border: '1px solid #D1D6DB', borderRadius: 10, background: editable ? '#FFFFFF' : '#F2F4F6', fontSize: 15, color: openAt.trim() ? '#191F28' : '#6B7684' }}>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: 'tabular-nums' }}>{openAt.trim() ? fullDT(openIso) : '배포 즉시'}</span>
          {editable && <input type="datetime-local" aria-label="공개 시각 고르기" value={toLocalDT(openAt)} onChange={(e) => self.setState({ openEdit: fromLocalDT(e.target.value) })}
            onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* 지원 안 함 */ } }}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 'none' }} />}
          {editable && openAt.trim() && <button type="button" aria-label="공개 시각 지우기" title="지우기" onClick={() => self.setState({ openEdit: '' })} style={{ position: 'relative', zIndex: 1, flex: 'none', width: 24, height: 24, padding: 0, borderRadius: 12, border: 'none', background: '#F2F4F6', color: '#4E5968', fontSize: 14, lineHeight: 1, fontFamily: 'inherit', cursor: 'pointer' }}>✕</button>}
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
        <PubChecks key="pc" editable={editable} checks={c.checks} keyOut={c.keyOut} keyHave={keyHave} keyReq={keyReq} wSum={wSum} fatalN={(rub.fatal || []).length}
          go={go} goDoc={(tab) => { go(1); self.setState({ pbTab: tab, pbKick: (s.pbKick || 0) + 1 }); }}
          goKey={(screen) => openKey(screen, true)}
          readyText={readyTextV} readyBg={readyBg} readyFg={readyFg} />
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
  const [keyProg, setKeyProg] = useState(null);   // 모범답안 진행 (단계별 n / m) — 머리줄 단추 · 출제 점검 (GET /tasks/:id/keysub)
  const [keyOut, setKeyOut] = useState(null);     // 모범답안 항목별 작성 여부 (stepOutputs)
  const [keyStale, setKeyStale] = useState(false); // 명령서가 AI 가 모범답안을 채울 때와 달라짐 — 모범답안 화면을 열면 다시 채운다
  const [save, setSave] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(new Date());
  const pending = useRef({});
  const timer = useRef(0);
  const id = task?.id;
  // 출제 점검: 서버 필수 항목 (자동 저장마다 — 명령서에서 못 읽은 문제지 칸도 서버 점검에 들어 있다) · doc = 명령서가 바뀌었을 때만 「명령서 변경」 (머리줄)
  const loadChecks = useCallback((tid, doc = false) => Promise.all([
    api.get(`/tasks/${tid}/checks`).then(setChecks).catch(() => {}),
    ...(doc ? [api.get(`/tasks/${tid}/keysub/ai`).then((r) => setKeyStale(!!r.stale)).catch(() => {})] : []) // 작은 응답 (AI 작업 상태 + stale)
  ]), []);
  useEffect(() => {
    (async () => {
      try {
        // 새 과제: 초안을 바로 만들고 그 주소로 (유형은 1단계에서 바꿈)
        const t = taskId ? await api.get(`/tasks/${taskId}`) : await api.post('/tasks', { type: 'def' });
        // 2차 채점만 맡은 교관은 출제 화면을 열 수 없다 — 다른 교관의 과제 (감사 2026-11-23 A4)
        if (t.secondOnly) { setErr('과제가 없습니다'); return; }
        if (!taskId) nav(`/i/${t.id}/Author`, { replace: true });
        setTask(t); loadChecks(t.id);
        // 모범답안 진행 · 항목 · 명령서 변경 (한 번에 — 이 응답이 stale 도 준다)
        api.get(`/tasks/${t.id}/keysub`).then((r) => { setKeyProg(r.submission?.progress || []); setKeyOut(r.submission?.outputs || null); setKeyStale(!!r.stale); }).catch(() => setKeyProg([]));
      } catch (e) { setErr(e.message); }
    })();
    api.get('/students').then(setStudents).catch(() => setStudents([]));
    const i = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(i);
  }, [taskId]);
  // 다른 곳 (서버 판독 · 다른 화면) 이 과제를 바꿨다는 알림 → 다시 읽는다. 응답이 올 때 이 화면의 저장이 기다리거나 도는 중이면 버린다 —
  //   전에는 요청을 보낼 때만 봐서, 그 사이 나간 저장보다 옛 내용이 화면을 덮고 뒤의 자동 저장이 그 옛 brief 로 새 값 (적 상황 자동 글 기록 enemyAuto) 을 되돌렸다 (2026-12-04)
  const idle = () => !timer.current && !Object.keys(pending.current).length && !inflight.current;
  useLive((d) => { if (id && String(d?.taskId) === String(id) && idle()) api.get(`/tasks/${id}`).then((t) => { if (idle()) setTask(t); }).catch(() => {}); });
  // 저장은 한 번에 하나 (앞의 것이 끝난 뒤에 이어서) · 응답을 화면에 넣을 때는 그 사이에 쌓인 변경 (pending) 을 다시 얹는다.
  //   전에는 응답이 화면 상태를 통째로 덮어, 요청이 떠 있는 동안 고친 칸이 화면에서 사라지고 그 낡은 값 위에 다음 변경이 지어져 영영 빠졌다
  //   (검수 2026-12-03 — 문제지 지형분석은 첫 열람 때 자동 저장이 20회 넘게 나가 걸리기 쉽다 · 사용자 2026-12-03 「지형분석 내 값들은 수정 …」 고친 값이 남아야 한다)
  const inflight = useRef(null);
  const flush = useCallback(async () => {
    clearTimeout(timer.current); timer.current = 0;
    while (inflight.current) await inflight.current;
    const patch = pending.current;
    if (!id || !Object.keys(patch).length) return;
    pending.current = {};
    setSave('saving');
    const run = (async () => {
      try { const t = await api.put(`/tasks/${id}`, patch); setTask({ ...t, ...pending.current }); setSave(''); setSavedAt(new Date().toISOString()); loadChecks(id); }
      catch (e) {
        setSave('error'); setMsg(e.message);
        // 잠긴 항목 (진행 중 과제 — F2 2026-11-20) 은 다시 보내도 409 — 버리고 서버 값으로 되돌린다 · 그 밖 (연결 끊김 등) 은 다음에 다시 보낸다
        if (e.status === 409) api.get(`/tasks/${id}`).then(setTask).catch(() => {}); else pending.current = { ...patch, ...pending.current };
      }
    })();
    inflight.current = run;
    try { await run; } finally { inflight.current = null; }
  }, [id]);
  useEffect(() => () => {
    // 화면을 떠날 때 남은 입력 저장
    const patch = pending.current;
    if (id && Object.keys(patch).length) fetch(`/api/tasks/${id}`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getToken() }, body: JSON.stringify(patch) }).catch(() => {});
  }, [id]);
  if (err) return <div style={{ padding: 40, fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif" }}>{err} · <a href="/">과제 현황</a></div>;
  if (!task) return <Loading text="과제 불러오는 중…" />;
  const ctx = {
    user, task, checks, students, keyProg, keyOut, keyStale, save, savedAt, msg, now,
    setTask: (t) => { setTask(t); loadChecks(t.id, true); }, // 문제지 (문서 가져오기 · 보관함 · 그림 판독) — 명령서가 바뀌었을 수 있다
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
      try { await api.post(`/tasks/${task.id}/publish`, openAt ? { openAt } : {}); notify(openAt ? '과제 배포, 공개 예정' : '과제 배포'); nav('/'); } catch (e) { setMsg(e.message); loadChecks(task.id); }
    }
  };
  return <ScreenCtx.Provider value={ctx}><div className="screen"><Wired /></div></ScreenCtx.Provider>;
}

