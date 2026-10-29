// 1단계 계획 · 명령수령 (Main / DefMain)
//   과제 요약: the task's scenario / unit / higher order / area / time limit; the three reference buttons open the material
//   inside the card (펼침 — same button again folds, another button switches). With an 상급부대 계획 file on the task
//   (task.hq): 상급부대 계획 · 명령 → the 문제지 핵심 항목 (task.brief: 상황 · 임무 · 의도 · 우리 부대 과업 · 협조지시) and 원문 →
//   the 작전명령서 (기본문 · 부록 · 투명도, full screen), 작전지역 지도 → the shown 투명도 on the geo map, 적 상황 · 정보 → the
//   enemy 투명도 (정보 부록 sheets: 적 작전예상도 …) on the map with the 적 상황 text
//   주요 활동 · 지휘관 최초 계획지침 · 최초 시간사용계획 (1/3 – 2/3 산출) · 준비명령 → steps.rcv
//   단계별 산출물 · 작성할 도/서식 8종 → real progress / saved 도/서식
import { lazy, Suspense, useEffect, useState } from 'react';
import { register, AtkMap, DefMap } from './registry.jsx';
import GenMain from './gen/Main.jsx';
import GenDefMain from './gen/DefMain.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, Panel, Pre, parseDT, fmtDur, pressed, savedKinds } from './common.jsx';
import { LAYERS, needLayers } from '../../../shared/mdmp.js';
import { hqBundle, enemySheets, hqImages, enemyImageSheets } from '../data/hq.js';
import { GeoEditorMap, hqOverlays } from '../map/geo.jsx';
import EnemyEval from '../pages/EnemyEval.jsx';

const OrderDoc = lazy(() => import('../pages/OrderDoc.jsx'));
const ImageZoom = lazy(() => import('../pages/OrderDoc.jsx').then((m) => ({ default: m.ImageZoom })));

const REF = ['상급부대 계획 · 명령', '작전지역 지도', '적 상황 · 정보'];
// 문제지 핵심 항목 as the student reads them (task.brief)
const BRIEF = [['enemy', '1. 상황 · 가. 적군'], ['friendly', '1. 상황 · 나. 우군'], ['mission', '2. 임무 (상급부대)'], ['intent', '3. 실시 · 의도 · 작전개념'], ['ours', '우리 부대 과업'], ['coord', '협조지시']];
export function BriefView({ brief, skip = [], onDoc }) {
  const units = (brief.units || []).filter((u) => String(u.unit || '').trim() || String(u.text || '').trim());
  const rows = BRIEF.filter(([k]) => !skip.includes(k) && (String(brief[k] || '').trim() || (k === 'ours' && units.length)));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map(([k, n]) => k === 'ours' && units.length ? (
        // 3. 실시 · 예하부대 과업: every unit, the student's own marked
        <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>3. 실시 · 예하부대 과업</span>
          {units.map((u, i) => {
            const ours = u.unit === brief.oursUnit;
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: ours ? 6 : 0, borderRadius: 8, border: ours ? '1.5px solid #4A6B2F' : 'none', background: ours ? '#F1F5EC' : 'transparent' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{u.unit}{ours && <span style={{ marginLeft: 6, padding: '1px 8px', borderRadius: 999, fontSize: 11, background: '#4A6B2F', color: '#FFFFFF' }}>우리 부대</span>}</span>
                <Pre text={u.text} max={ours ? 220 : 120} />
              </div>
            );
          })}
        </div>
      ) : (
        <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{n}{k === 'ours' && brief.oursUnit ? ` · ${brief.oursUnit}` : ''}</span>
          <Pre text={brief[k]} max={220} />
        </div>
      ))}
      {onDoc && <button onClick={onDoc} style={{ alignSelf: 'flex-start', height: 44, padding: '0 14px', borderRadius: 8, border: '1px solid #C2C9BF', background: '#FFFFFF', fontSize: 13 }}>작전명령 원문 보기</button>}
    </div>
  );
}

// D일 기준 시각 선택기: 「D-1 08:00」 ↔ (날 D-3…D+3, 시각 HH:MM) — 글로 치지 않는다 (교관 2026-10-29); 빈 시각이면 빈 값
// 날 선택지: 수령은 D-3 ~ D일 · 작전 개시 (H시) 는 정의상 D일 하나 · 방어 준비 완료는 D-1 · D일 (교관 2026-10-29 「H시 D+3 이게 맞다고?」)
const DAYS = [-3, -2, -1, 0];
// 작전 개시: D일이 기본, 2제대 · 후속 대대는 D+1 · D+2 (교관 2026-10-29 「작전개시 D일로 하는 것도 맞아?」) · 방어 준비 완료: D-1 · D일
const DAYS_H_ATK = [0, 1, 2], DAYS_H_DEF = [-1, 0];
const DAYS_ISSUE = [-3, -2, -1, 0, 1, 2]; // 작전명령 하달 (수령과 H시 사이)
const dayText = (n) => (n === 0 ? 'D일' : n < 0 ? `D${n}` : `D+${n}`);
// 분 (D일 00:00 = 0) → 「D-1 15:20」 — 1/3–2/3 원칙으로 셈한 작전명령 하달 마감 시각 표시용 (학생 입력 아님)
const fmtDT = (m) => { const day = Math.floor(m / 1440); const rest = m - day * 1440; return `${dayText(day)} ${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(Math.round(rest % 60)).padStart(2, '0')}`; };
function splitDT(s, days = DAYS) {
  const t = String(s || '').replace(/\(.*?\)/g, '').trim().toUpperCase();
  const m = t.match(/^D\s*(?:([+-])\s*(\d{1,2})(?=\s|일|$))?\s*일?\s*(\d{1,2})?\s*(?::|시|H)?\s*(\d{2})?/);
  if (!m) return { day: 0, time: '' };
  const day = m[1] ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : 0;
  const time = m[3] !== undefined ? `${String(Math.min(23, Number(m[3]))).padStart(2, '0')}:${m[4] || '00'}` : '';
  return { day: days.includes(day) ? day : days.includes(0) ? 0 : days[days.length - 1], time };
}
export function DTPick({ value, onChange, readOnly, label, days = DAYS, defaultDay }) {
  const parsed = splitDT(value, days);
  // 날은 시각이 비어 있는 동안에도 기억한다 (시각이 비면 저장값이 '' 라 날이 날아갔다) · 비어 있으면 defaultDay (예: 고지 시각 → 수령 시각의 날)
  const [dayPick, setDayPick] = useState(parsed.time ? parsed.day : (defaultDay !== undefined && days.includes(defaultDay) ? defaultDay : parsed.day));
  useEffect(() => { if (!parsed.time && defaultDay !== undefined && days.includes(defaultDay)) setDayPick(defaultDay); }, [defaultDay]);
  useEffect(() => { if (parsed.time) setDayPick(parsed.day); }, [value]);
  const day = parsed.time ? parsed.day : dayPick, time = parsed.time;
  const emit = (dd, tt) => { setDayPick(dd); onChange(tt ? `${dayText(dd)} ${tt}` : ''); };
  const box = { height: 46, boxSizing: 'border-box', padding: '0 10px', border: '1px solid #C2C9BF', borderRadius: 8, fontSize: 15, fontFamily: 'inherit', background: readOnly ? '#F4F5F2' : '#FFFFFF', color: '#1A211D' };
  return (
    <div style={{ display: 'flex', gap: 6, minWidth: 0 }}>
      {days.length === 1
        ? <span aria-label={`${label} · 날`} style={{ ...box, flex: '0 0 72px', display: 'flex', alignItems: 'center', background: '#F4F5F2', fontWeight: 600 }}>{dayText(days[0])}</span>
        : <select aria-label={`${label} · 날`} value={day} disabled={readOnly} onChange={(e) => emit(Number(e.target.value), time)} style={{ ...box, flex: '0 0 88px', minWidth: 0 }}>
            {days.map((n) => <option key={n} value={n}>{dayText(n)}</option>)}
          </select>}
      <input type="time" aria-label={`${label} · 시각`} value={time} readOnly={readOnly} step="300" onChange={(e) => emit(day, e.target.value)} style={{ ...box, flex: 1, minWidth: 0 }} />
    </div>
  );
}

function mainOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const { task, sub, store, readOnly } = ctx;
    const d = sub.steps.rcv || {};
    const save = (p) => store.saveStep('rcv', p);
    const filled = (x) => !!String(x || '').trim();
    const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const acts = [['참모 · 주요직위자 현상황 고지', filled(d.briefTo) && filled(d.briefNote), 'rcv-b'], ['현행작전평가', filled(d.assess), 'rcv-0'], ['최초 상황평가', filled(d.initial), 'rcv-0b'], ['지휘관 최초 계획지침', filled(d.guide), 'rcv-1'], ['최초 시간사용계획', filled(d.tRecv) && filled(d.tH) && filled(d.tIssue), 'rcv-2'], ['최초 준비명령', filled(d.wnoMission) && filled(d.wnoOrder), 'rcv-3']]
      .map(([name, on, id], i) => ({ name: `${i + 1} ${name}`, on, pick: () => go(id), bg: on ? '#F1F5EC' : '#FFFFFF', bd: on ? '#4A6B2F' : '#C2C9BF', dot: on ? '#4A6B2F' : '#FFFFFF' }));
    const open = self.state.ref;
    const kinds = savedKinds(sub);
    const need = needLayers(task.need); // 요구 도/서식 (교관 과제 출제 › 세부 설정)

    // 최초 시간사용계획: 가용시간 = H시 − 수령 시각 → 대대 1/3 · 예하 중대 2/3
    const r = parseDT(d.tRecv), h = parseDT(d.tH);
    const avail = r !== null && h !== null ? h - r : null;
    // 막대는 「가용 시간 (H시 − 수령) 의 1/3 · 2/3」 — 가용 시간을 같이 보여 주고, 비현실적으로 짧으면 (3시간 미만) 확인하라고 알린다 (교관 2026-10-29 「8분 · 16분이 이해가 안 가」)
    const timeNote = d.tRecv && d.tH && (r === null || h === null) ? '수령 시각과 H시를 날 · 시각으로 골라 주세요'
      : avail !== null && avail <= 0 ? (def ? '방어 준비 완료(H시)' : '작전 개시(H시)') + '는 수령 시각보다 뒤여야 합니다'
      : avail !== null && avail < 180 ? `가용 시간이 ${fmtDur(avail)}뿐입니다 (수령 ${d.tRecv} → H시 ${d.tH}) — 보통 수령은 D-1, H시는 D일입니다. 두 시각을 확인하세요`
      : '';
    // 학생이 정하는 것: 작전명령 하달 시각 (대대 계획 마감) — 원칙 (1/3) 은 기준일 뿐 막지 않는다 (교관 2026-10-29 「원칙이고 학생이 마음대로 해도 된다,
    // 근데 바는 고정이라 헷갈린다」). 막대 = 학생이 정한 실제 배분, 1/3 을 넘으면 경고. 하달 시각이 없으면 원칙 (1/3) 로 나눈 기준을 보여 준다
    const third = avail >= 180 ? r + Math.floor(avail / 3) : null;
    const issue0 = parseDT(d.tIssue);
    const issue = third !== null && issue0 !== null && issue0 > r && issue0 < h ? issue0 : null;
    const left = issue !== null ? issue - r : null, right = issue !== null ? h - issue : null;
    const over = issue !== null && left > avail / 3;
    const issueNote = third === null ? ''
      : filled(d.tIssue) && issue0 !== null && issue === null ? '작전명령 하달 시각은 수령 시각과 H시 사이여야 합니다'
      : issue === null ? '작전명령 하달 시각을 정하세요'
      : over ? `내 배분: 대대 ${fmtDur(left)} (${Math.round(left / avail * 100)}%) · 예하 중대 ${fmtDur(right)} (${Math.round(right / avail * 100)}%) — 원칙보다 대대가 ${fmtDur(left - avail / 3)} 많습니다`
      : `내 배분: 대대 ${fmtDur(left)} (${Math.round(left / avail * 100)}%) · 예하 중대 ${fmtDur(right)} (${Math.round(right / avail * 100)}%) — 원칙 안`;
    const note2 = timeNote || issueNote;
    // 막대 대신 글 한 줄: 원칙 (1/3–2/3) 을 시간으로 (교관 2026-10-29 「바가 계속 헷갈리게 한다」 — 막대 없음)
    const ruleLine = avail >= 180 ? `원칙 1/3 – 2/3: 대대 계획수립 ${fmtDur(avail / 3)} (작전명령 하달 ${fmtDT(third)}까지) · 예하 중대 준비 ${fmtDur(avail * 2 / 3)}${issue !== null ? ' — 막대는 내 배분' : ''}` : '';
    const timeWarn = avail !== null && (avail <= 0 || avail < 180 || r === null || h === null) || over || (filled(d.tIssue) && issue0 !== null && issue === null && third !== null);

    const hq = task.hq ? hqBundle(task, () => self.forceUpdate()) : null;
    // 별지 그림 (문서에서 가져온 투명도 그림) — 정보 부록의 것은 적 상황 · 정보에
    const pics = hq ? hqImages(task.id, hq, () => self.forceUpdate()) : {};
    const enemyPics = hq ? enemyImageSheets(hq).filter((sid) => pics[sid]) : [];
    const enemyIds = hq ? enemySheets(hq, task) : [];
    // 작전지역 지도 = IPB 1 작전지역 · 관심지역 only (교관 문제지와 같다) — the order's 투명도 are its 부록 도면 (상급부대 계획 · 명령)
    const aoIds = hq ? (hq.drawing?.layers || []).filter((l) => !enemyIds.includes(l.id) && (l.id === 'ipb_ao' || /작전지역|관심지역|책임지역/.test(l.name || ''))).map((l) => l.id) : [];
    // 별지 그림 laid on the map (bundle.sheetGeo): 적 작전예상도 on the 적 상황 map
    const enemyPicAll = hq ? enemyImageSheets(hq) : [];
    const picBox = (sid) => (
      <button key={sid} type="button" onClick={() => self.setState({ zoom: pics[sid] })} style={{ padding: 0, border: `1px solid ${C.line}`, borderRadius: 8, overflow: 'hidden', background: '#FFFFFF', cursor: 'zoom-in' }}>
        <img src={pics[sid]} alt="적 작전예상도" style={{ display: 'block', width: '100%', maxHeight: 360, objectFit: 'contain' }} />
      </button>
    );
    const brief = task.brief || {};
    const hasBrief = BRIEF.some(([k]) => k !== 'enemy' && String(brief[k] || '').trim());
    const openDoc = () => self.setState({ doc: true, ref: null });
    const box = (child) => <div style={{ height: 360, borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>{child}</div>;
    const refBody = open === 0 && hasBrief ? <BriefView brief={brief} skip={['enemy']} onDoc={task.hq ? openDoc : null} />
      : task.hq ? (!hq ? <span style={{ fontSize: 13, color: C.sub }}>불러오는 중…</span>
      : open === 1 ? box(<GeoEditorMap overlays={hqOverlays(hq, aoIds)} height="100%" chip="작전지역 지도" docKey={'hq' + task.id} label="작전지역 지도" />)
      // IPB 3 적 평가 (적 상황 · 적 편제 · 적 부대 배치) · IPB 4 적 방책 (적 작전예상도 그림 · 적 투명도)
      : open === 2 ? <><EnemyEval brief={brief} style={{ height: 240 }} />{enemyPics.map(picBox)}{(enemyIds.length > 0 || !enemyPics.length) && box(<GeoEditorMap overlays={hqOverlays(hq, enemyIds)} height="100%" chip="적 상황 투명도" docKey={'hqe' + task.id} label="적 상황" />)}</> : null)
      : open === 0 ? <Pre text={task.hqOrder} />
      : open === 1 ? <div style={{ height: 300, borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>{def ? <DefMap data={{}} /> : <AtkMap data={{}} />}</div>
      : open === 2 ? <EnemyEval brief={brief} text={brief.enemy || task.enemyInfo} style={{ height: 240 }} /> : null;
    // with an 상급부대 계획 file, 상급부대 계획 · 명령 opens the 작전명령서 itself
    const refBtn = (i) => ({ onClick: () => (task.hq && i === 0 && !hasBrief ? openDoc() : self.setState({ ref: open === i ? null : i })), 'aria-pressed': open === i, style: { height: '44px', padding: '0 12px', borderRadius: '8px', border: '1px solid #C2C9BF', background: '#FFFFFF', fontSize: '13px', ...pressed(open === i) } });

    return {
      // 작성 현황: the step's three outputs (checked when written · tap → that box) — replaces the prototype's 5 self-ticked 주요 활동
      actDone: acts.filter((x) => x.on).length,
      acts,
      progress: v.progress.map((x, i) => ({ ...x, count: sub.progress[i] ? `${sub.progress[i].have} / ${sub.progress[i].req}` : x.count })),
      $t: texts({
        // 카드 번호: ① 고지 ② 현행작전평가 ③ 최초 상황평가 뒤라 시안의 ①②③ 은 ④⑤⑥ (교리 순서 — 교관 2026-10-29 「순서가 그게 맞아?」)
        '1': '4', '2': '5', '3': '6',
        '[훈련 시나리오명]': task.scenario,
        '[보병대대(증강)]': task.unit,
        '[연대] 제[ ]호': task.hqOrderNo,
        '[도엽 · 축척]': task.area,
        '3시간': task.minutes % 60 ? fmtDur(task.minutes) : `${task.minutes / 60}시간`,
        // 1/3–2/3 원칙은 고정 — 학생이 고르는 것이 아니라 셈해서 보여 준다: 대대 계획 마감 = 작전명령 하달 시각 (교관 2026-10-29)
        '1/3 – 2/3 원칙 · 포함요소: 추후 확정': avail >= 180 ? `가용 ${fmtDur(avail)} (수령 → H시) 의 1/3 – 2/3 원칙` : '1/3 – 2/3 원칙 · 수령 시각과 H시를 고르면 가용 시간을 나눕니다',
        '대대 계획수립 1/3': issue !== null ? `대대 ${fmtDur(left)} · ${Math.round(left / avail * 100)}%` : avail >= 180 ? `원칙 1/3 · 대대 ${fmtDur(avail / 3)}` : undefined,
        '예하 중대 준비 2/3': issue !== null ? `예하 중대 ${fmtDur(right)} · ${Math.round(right / avail * 100)}%` : avail >= 180 ? `원칙 2/3 · 예하 중대 ${fmtDur(avail * 2 / 3)}` : undefined,
        '작성할 도/서식 8종': `작성할 도/서식 ${need.length}종 · 적 상황은 교관 제공`,
        '모든 전투수행기능의 도/서식을 작성합니다.': need.length < 7 ? '흐린 항목은 이 과제에서 요구하지 않습니다.' : '모든 전투수행기능의 도/서식을 작성합니다.',
        '입력 내용은 단말에 자동 저장되고, 교내망 접속 시 동기화됩니다.': readOnly ? '제출한 답안입니다 · 버전이 고정되어 읽기 전용입니다.' : undefined
      }),
      $el: (key, idx) => {
        switch (key) {
          // 반 가르기 (ctx.split): 문제지는 옆 반쪽 (pages/student/ProblemPane) 에 늘 있다 — 여기 참고 단추 · 펼침 · 진행 칸은 숨긴다
          case `button:${REF[0]}`: return ctx.split ? { hidden: true } : refBtn(0);
          case `button:${REF[1]}`: return ctx.split ? { hidden: true } : refBtn(1);
          case `button:${REF[2]}`: return ctx.split ? { hidden: true } : refBtn(2);
          case 'div#48': return ctx.split ? { hidden: true } : undefined;
          // 과제 요약 카드 (작전 부대 · 상급부대 명령 · 작전 지역 · 제한시간): 작전명령서 내용 — 반 가르기에서는 문제지 쪽에 있으니 뺀다
          // (교관 2026-10-29 「우측 부분은 작전명령서 내에 포함되는거」) · 제한시간은 단계 바의 시계
          case 'section#7': return ctx.split ? { hidden: true } : undefined;
          // 작성 현황 줄 (세 산출물의 동그라미) — 반 가르기에서는 그 세 칸이 바로 아래 다 보여 군더더기 (교관 2026-10-28)
          case 'section:주요 활동': return ctx.split ? { hidden: true } : undefined;
          case 'textarea:지휘관 최초 계획지침': return field(d.guide, (x) => save({ guide: x }), readOnly);
          case 'section#27': return { id: 'rcv-1' };
          case 'section#32': return { id: 'rcv-2' };
          case 'section#43': return { id: 'rcv-3' };
          case 'span#24': return { hidden: true };
          // 시간은 글칸이 아니라 D일 기준 날짜 + 시각 선택기 (DTPick, $after) — 교관 2026-10-29 「여기 텍스트 필드가 맞아?」; 저장 형식은 「D-1 08:00」 그대로
          case 'input:예: D-1 08:00': case 'input:예: D일 06:00': case 'input:예: D일 18:00 (진지 편성 완료)': return { hidden: true };
          // 시간 줄: 세 칸 (수령 · H시 · 하달) — 좁으면 줄바꿈, 칸마다 최소 200px
          case 'div#37': return { style: { display: 'flex', gap: '14px', flexWrap: 'wrap' } };
          case 'label#38': case 'label#39': return { style: { flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#59625C' } };
          // 막대 = 학생이 정한 실제 배분 (폭 · 글 모두) — 하달 시각이 없을 때만 원칙 (1/3 | 2/3) 으로 (교관 2026-10-29 「학생이 맞춘 대로 바가 움직이든지」)
          case 'div#41': return issue !== null ? { style: { flex: `${left} 1 0`, minWidth: 0, background: over ? '#9A5B00' : '#4A6B2F', color: '#FFFFFF', display: 'block', lineHeight: '36px', padding: '0 10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } } : undefined;
          case 'div#42': return issue !== null ? { style: { flex: `${right} 1 0`, minWidth: 0, background: '#DCE4D2', color: '#2A3F1A', display: 'block', lineHeight: '36px', padding: '0 10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } } : undefined;
          case 'input:예상 임무 및 작전 유형': return field(d.wnoMission, (x) => save({ wnoMission: x }), readOnly);
          case 'textarea:준비 지시': return field(d.wnoOrder, (x) => save({ wnoOrder: x }), readOnly);
          // 도/서식 the 교관 did not ask for (요구 도/서식) — dimmed
          case 'div#59': { const k = LAYERS[idx[0]]?.key; return k !== 'enemy' && !need.some((l) => l.key === k) ? { style: { display: 'flex', alignItems: 'center', gap: '8px', minHeight: '30px', fontSize: '13px', opacity: 0.4 }, title: '이 과제에서 요구하지 않음' } : undefined; }
          // saved 도/서식 → filled dot (the prototype's "done" green)
          case 'span#60': { const k = LAYERS[idx[0]]?.key; if (k === 'enemy') return { style: { flex: 'none', width: '10px', height: '10px', borderRadius: '50%', border: '1.5px solid #8B948C', background: '#C2C9BF' }, title: '교관 제공' }; return kinds.has(k) ? { style: { flex: 'none', width: '10px', height: '10px', borderRadius: '50%', border: '1.5px solid #4A6B2F', background: '#4A6B2F' }, title: '저장됨' } : undefined; }
          default: return undefined;
        }
      },
      $after: (key) => {
        if (key === 'div#1' && self.state.zoom) return <Suspense key="zoom" fallback={null}><ImageZoom src={self.state.zoom} title="적 작전예상도" onClose={() => self.setState({ zoom: null })} /></Suspense>;
        if (key === 'div#1' && self.state.doc && hq) return <Suspense key="doc" fallback={null}><OrderDoc bundle={hq} taskId={task.id} title={task.hqOrderNo || '상급부대 작전명령'} onClose={() => self.setState({ doc: false })} /></Suspense>;
        if (key === 'div#11' && !ctx.split && open !== null && open !== undefined) return <Panel title={REF[open]} onClose={() => self.setState({ ref: null })}>{refBody}</Panel>;
        if (key === 'span#24') return <span key="done" style={{ fontSize: 12, color: '#59625C', marginRight: 2 }}>작성 {acts.filter((x) => x.on).length}/{acts.length}</span>;
        // 1단계 주요 활동 다섯 (시안): 참모 · 주요직위자 현상황 고지 (체크) → ① 현행작전평가 → ② 최초 상황평가 → ③ 지휘관 최초 계획지침 → ④ 최초 시간사용계획 → ⑤ 준비명령
        // (교관 2026-10-29 「다섯째 아냐? 5개잖아」). 시안의 세 카드 앞에 체크 줄 + 카드 둘
        if (key === 'section:주요 활동') {
          const card = (id, n, title, note, label, ph, val, k) => (
            <section key={id} id={id} style={{ background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 18px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#1F2A24', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>
                <h2 style={{ margin: 0, fontSize: 16, flex: '1 1 auto', whiteSpace: 'nowrap' }}>{title}</h2>
                <span style={{ fontSize: 11, color: '#59625C', flex: '0 1 auto', textAlign: 'right' }}>{note}</span>
              </div>
              <textarea aria-label={label} rows={3} placeholder={ph} {...field(val, (x) => save({ [k]: x }), readOnly)}
                style={{ boxSizing: 'border-box', width: '100%', minHeight: 72, padding: '8px 10px', border: '1px solid #C2C9BF', borderRadius: 8, fontSize: 14, fontFamily: 'inherit', color: '#1A211D', resize: 'vertical', background: readOnly ? '#F4F5F2' : '#FFFFFF' }} />
            </section>
          );
          const inp = { boxSizing: 'border-box', height: 46, padding: '0 10px', border: '1px solid #C2C9BF', borderRadius: 8, fontSize: 15, fontFamily: 'inherit', color: '#1A211D', background: readOnly ? '#F4F5F2' : '#FFFFFF', minWidth: 0 };
          return [
            // ① 참모 · 주요직위자 현상황 고지: 체크가 아니라 내용 — 언제 · 누구에게 · 무엇을 (명령 요지 · 집결 · 즉시 조치) (교관 2026-10-29 「체크박스가 전부야?」)
            <section key="rcv-b" id="rcv-b" style={{ background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 18px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#1F2A24', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>1</span>
                <h2 style={{ margin: 0, fontSize: 16, flex: '1 1 auto', whiteSpace: 'nowrap' }}>참모 · 주요직위자 현상황 고지</h2>
                <span style={{ fontSize: 11, color: '#59625C', flex: '0 1 auto', textAlign: 'right' }}>명령 수령 · 상황 · 집결 · 즉시 조치를 알림</span>
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <label style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#59625C' }}>고지 시각
                  <DTPick value={d.briefAt} onChange={(x) => save({ briefAt: x })} readOnly={readOnly} label="고지 시각" days={DAYS_ISSUE} defaultDay={splitDT(d.tRecv, DAYS).day} /></label>
                <label style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#59625C' }}>고지 대상
                  <input aria-label="고지 대상" placeholder="예: 참모 전원 · 중대장 · 지원부대장" {...field(d.briefTo, (x) => save({ briefTo: x }), readOnly)} style={inp} /></label>
              </div>
              <textarea aria-label="고지 요지" rows={3} placeholder="수령한 명령의 요지 (임무 · 작전 유형 · H시) · 집결 시간 · 장소 · 즉시 조치할 일" {...field(d.briefNote, (x) => save({ briefNote: x }), readOnly)}
                style={{ boxSizing: 'border-box', width: '100%', minHeight: 72, padding: '8px 10px', border: '1px solid #C2C9BF', borderRadius: 8, fontSize: 14, fontFamily: 'inherit', color: '#1A211D', resize: 'vertical', background: readOnly ? '#F4F5F2' : '#FFFFFF' }} />
            </section>,
            card('rcv-0', 2, '현행작전평가', '문제지의 아군 현황을 보고', '현행작전평가', '아군 전투력 · 보급 · 진행 중인 작전 · 가용 자산의 현재 상태를 평가합니다', d.assess, 'assess'),
            card('rcv-0b', 3, '최초 상황평가', '명령서 · 현행작전평가를 보고', '최초 상황평가', '새 임무가 요구하는 것, 가용 시간, 정보 공백, 즉시 조치할 것을 적습니다', d.initial, 'initial')
          ];
        }
        if (key === 'input:예: D-1 08:00') return <DTPick key="tRecv" value={d.tRecv} onChange={(x) => save({ tRecv: x })} readOnly={readOnly} label="상급부대 계획 · 명령 수령" />;
        if (key === 'input:예: D일 06:00' || key === 'input:예: D일 18:00 (진지 편성 완료)') return <DTPick key="tH" value={d.tH} onChange={(x) => save({ tH: x })} readOnly={readOnly} label={def ? '방어 준비 완료 (H시)' : '작전 개시 (H시)'} days={def ? DAYS_H_DEF : DAYS_H_ATK} />;
        if (key === 'div#40' && (ruleLine || note2)) return (
          <div key="tnote" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {ruleLine && <span style={{ fontSize: 13, color: '#1A211D' }}>{ruleLine}</span>}
            {note2 && <span role={timeWarn ? 'alert' : 'status'} style={{ fontSize: 13, fontWeight: timeWarn ? 600 : 400, color: timeWarn ? C.warn : '#2A3F1A' }}>{note2}</span>}
          </div>
        );
        // 세 번째 칸 (학생의 결정): 작전명령 하달 시각 = 대대 계획 마감 — 수령 · H시를 고른 뒤에
        if (key === 'label#39') return (
          <label key="tIssue" style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#59625C' }}>
            작전명령 하달 (대대 계획 마감 · 학생이 정함)
            <DTPick value={d.tIssue} onChange={(x) => save({ tIssue: x })} readOnly={readOnly || third === null} label="작전명령 하달" days={DAYS_ISSUE} />
          </label>
        );
        return null;
      }
    };
  }, () => ({ ref: null, doc: false }));
}
register('Main', mainOf(GenMain, false));
register('DefMain', mainOf(GenDefMain, true));
