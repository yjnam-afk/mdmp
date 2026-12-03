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
import { C, Panel, Pre, parseDT, fmtDur, pressed, savedKinds, roText } from './common.jsx';
import { LAYERS, needLayers } from '../../../shared/mdmp.js';
import { echelonOf } from '../../../shared/echelon.js';
import { hqBundle, enemySheets, aoSheets, hqImages, enemyImageSheets } from '../data/hq.js';
import { GeoEditorMap, hqOverlays } from '../map/geo.jsx';
import EnemyEval from '../pages/EnemyEval.jsx';

const OrderDoc = lazy(() => import('../pages/OrderDoc.jsx'));
const ImageZoom = lazy(() => import('../pages/OrderDoc.jsx').then((m) => ({ default: m.ImageZoom })));

const REF = ['상급부대 계획 · 명령', '작전지역 지도', '적 상황 · 정보'];
// 문제지 핵심 항목 as the student reads them (task.brief)
const BRIEF = [['enemy', '1. 상황 · 가. 적군'], ['friendly', '1. 상황 · 나. 우군'], ['mission', '2. 임무 · 상급부대'], ['intent', '3. 실시 · 의도 · 작전개념'], ['ours', '우리 부대 과업'], ['coord', '협조지시']];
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
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: ours ? 6 : 0, borderRadius: 10, border: ours ? '1.5px solid #191F28' : 'none', background: ours ? '#F2F4F6' : 'transparent' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{u.unit}{ours && <span style={{ marginLeft: 6, padding: '1px 8px', borderRadius: 999, fontSize: 12, background: '#191F28', color: '#FFFFFF' }}>우리 부대</span>}</span>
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
      {onDoc && <button onClick={onDoc} style={{ alignSelf: 'flex-start', height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: 13 }}>작전명령 원문 보기</button>}
    </div>
  );
}

// D일 기준 시각 선택기: 「D-1 08:00」 ↔ (날 D-3…D+3, 시각 HH:MM) — 글로 치지 않는다 (교관 2026-10-29); 빈 시각이면 빈 값
// 날 선택지: 수령은 D-3 ~ D일 · 작전 개시 (H시) 는 정의상 D일 하나 · 방어 준비 완료는 D-1 · D일 (교관 2026-10-29 「H시 D+3 이게 맞다고?」)
const DAYS = [-7, -6, -5, -4, -3, -2, -1, 0]; // 수령 (사용자 2026-11-12 「방어준비완료가 왜 d-1이랑 d밖에 없어」 — 범위 넓힘)
// 작전 개시: D-1 ~ D+2 (2제대 · 후속 대대는 D+1 · D+2) · 방어 준비 완료: D-5 ~ D+1 (방어 준비는 공격 며칠 전에 끝나기도 한다)
const DAYS_H_ATK = [-1, 0, 1, 2], DAYS_H_DEF = [-5, -4, -3, -2, -1, 0, 1];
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
  const box = { height: 46, boxSizing: 'border-box', padding: '0 10px', border: '1px solid #D1D6DB', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', background: readOnly ? '#F2F4F6' : '#FFFFFF', color: '#191F28' };
  return (
    <div style={{ display: 'flex', gap: 6, minWidth: 0 }}>
      {days.length === 1
        ? <span aria-label={`${label} · 날`} style={{ ...box, flex: '0 0 72px', display: 'flex', alignItems: 'center', background: '#F2F4F6', fontWeight: 600 }}>{dayText(days[0])}</span>
        : <select aria-label={`${label} · 날`} value={day} disabled={readOnly} onChange={(e) => emit(Number(e.target.value), time)} style={{ ...box, flex: '0 0 88px', minWidth: 0 }}>
            {days.map((n) => <option key={n} value={n}>{dayText(n)}</option>)}
          </select>}
      {/* 시각: 브라우저 시각칸의 「--:-- --」 · 「오후 07:06」 대신 「19:06」 (24시간) · 비면 「시각 고르기」 — 칸 위에 투명한 시각칸을 겹쳐 누르면 고르기가 열린다
           · 시계 아이콘 = 눌러서 고르는 칸 (사용자 2026-11-13 「시간 피커도 제대로 플레이스홀더 넣어줘」 — 배포 공개 시각과 같은 모양) */}
      <span style={{ ...box, flex: 1, minWidth: 0, position: 'relative', display: 'flex', alignItems: 'center', gap: 8, color: time ? '#191F28' : '#6B7684' }}>
        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{time || (readOnly ? '—' : '시각 고르기')}</span>
        {!readOnly && <input type="time" aria-label={`${label} · 시각`} value={time} step="300" onChange={(e) => emit(day, e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* 지원 안 함 */ } }}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 'none' }} />}
        {!readOnly && <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4E5968" strokeWidth="1.8" strokeLinecap="round" style={{ flex: 'none', pointerEvents: 'none' }}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>}
      </span>
    </div>
  );
}

function mainOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    // 1단계는 주요 활동 (체크) + 세 카드만 — 시안 아래의 단계별 산출물 · 작성할 도/서식 칸은 어디서나 뺀다 (운용자 2026-10-30 「3개만」)
    if (!ctx || ctx.role !== 'student') return { $el: (key) => (key === 'div#48' || key === 'section:주요 활동' ? { hidden: true } : undefined) };
    const { task, sub, store, readOnly } = ctx;
    const d = sub.steps.rcv || {};
    const save = (p) => store.saveStep('rcv', p);
    const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // 주요 활동 다섯: 체크가 아니라 읽는 안내 한 줄 (사용자 2026-11-20 「답안에 체크를 하는게 너무 이상해」 — 체크는 아무도 보지 않고 채점에도 안 쓰인다).
    //   시안이 넣은 까닭 (1단계 절차 전체를 잊지 않게) 은 살린다. 뒤 둘은 아래 카드와 같은 것 — 누르면 그 카드로
    const acts = [['참모·주요직위자 현상황 고지', null], ['현행작전평가', null], ['최초 상황평가', null], ['지휘관 최초계획 작성', 'rcv-1'], ['최초 준비명령 작성·하달', 'rcv-3']];
    const open = self.state.ref;
    const kinds = savedKinds(sub);
    const need = needLayers(task.need); // 요구 도/서식 (교관 과제 출제 › 세부 설정)

    // 최초 시간사용계획: 가용시간 = H시 − 수령 시각 → 대대 1/3 · 예하 중대 2/3
    const r = parseDT(d.tRecv), h = parseDT(d.tH);
    const avail = r !== null && h !== null ? h - r : null;
    // 막대 · 원칙 글의 부대 이름은 작전 부대를 따른다 (중대 과제 = 「중대 계획수립 · 예하 소대 준비」 · 대대는 전과 같은 글자 — 사용자 2026-12-03 「중대, 보병대대(증강), 연대 … 그거에 따라 바뀌는 게 있어야」). 셈은 그대로
    const ech = echelonOf(task.unit);
    // 막대는 「가용 시간 (H시 − 수령) 의 1/3 · 2/3」 — 가용 시간을 같이 보여 주고, 비현실적으로 짧으면 (3시간 미만) 확인하라고 알린다 (교관 2026-10-29 「8분 · 16분이 이해가 안 가」)
    const timeNote = d.tRecv && d.tH && (r === null || h === null) ? '수령 시각과 H시를 다시 고르세요.'
      : avail !== null && avail <= 0 ? 'H시가 수령 시각보다 앞섭니다.'
      : avail !== null && avail < 180 ? `가용 시간 ${fmtDur(avail)}, 3시간 미만`
      : '';
    // 시안대로 두 칸 (수령 · H시) — 원칙 1/3 – 2/3 은 두 시각에서 계산해 글로 (사용자 2026-11-12 「원래는 수령과 작전개시만」 — 하달 칸 뺌)
    const third = avail >= 180 ? r + Math.floor(avail / 3) : null;
    const note2 = timeNote;
    // 막대 아래 한 줄: 가용 시간과 작전명령 하달 마감만 (1/3 · 2/3 시간은 막대 안에) — 같은 셈이 세 군데 흩어져 있었다 (사용자 2026-11-12)
    const ruleLine = avail >= 180 ? `가용 시간 ${fmtDur(avail)} · 작전명령 하달 ${fmtDT(third)}까지` : '';
    // H시는 수령보다 앞설 수 없다 — 수령 날보다 앞선 날은 고르지 못하게
    const hDays = (def ? DAYS_H_DEF : DAYS_H_ATK).filter((x) => r === null || x >= Math.floor(r / 1440));
    const timeWarn = avail !== null && (avail <= 0 || avail < 180 || r === null || h === null);

    const hq = task.hq ? hqBundle(task, () => self.forceUpdate()) : null;
    // 별지 그림 (문서에서 가져온 투명도 그림) — 정보 부록의 것은 적 상황 · 정보에
    const pics = hq ? hqImages(task.id, hq, () => self.forceUpdate()) : {};
    const enemyPics = hq ? enemyImageSheets(hq).filter((sid) => pics[sid]) : [];
    const enemyIds = hq ? enemySheets(hq, task) : [];
    // 작전지역 지도 = IPB 1 작전지역 · 관심지역 only (교관 문제지와 같다) — the order's 투명도 are its 부록 도면 (상급부대 계획 · 명령)
    const aoIds = hq ? aoSheets(hq, enemyIds) : [];
    // 별지 그림 laid on the map (bundle.sheetGeo): 적 작전예상도 on the 적 상황 map
    const enemyPicAll = hq ? enemyImageSheets(hq) : [];
    const picBox = (sid) => (
      <button key={sid} type="button" onClick={() => self.setState({ zoom: pics[sid] })} style={{ padding: 0, border: `1px solid ${C.line}`, borderRadius: 10, overflow: 'hidden', background: '#FFFFFF', cursor: 'zoom-in' }}>
        <img src={pics[sid]} alt="적 작전예상도" style={{ display: 'block', width: '100%', maxHeight: 360, objectFit: 'contain' }} />
      </button>
    );
    const brief = task.brief || {};
    const hasBrief = BRIEF.some(([k]) => k !== 'enemy' && String(brief[k] || '').trim());
    const openDoc = () => self.setState({ doc: true, ref: null });
    const box = (child) => <div style={{ height: 360, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>{child}</div>;
    const refBody = open === 0 && hasBrief ? <BriefView brief={brief} skip={['enemy']} onDoc={task.hq ? openDoc : null} />
      : task.hq ? (!hq ? <span style={{ fontSize: 13, color: C.sub }}>불러오는 중…</span>
      : open === 1 ? box(<GeoEditorMap overlays={hqOverlays(hq, aoIds)} height="100%" chip="작전지역 지도" docKey={'hq' + task.id} label="작전지역 지도" />)
      // IPB 3 적 평가 (적 상황 · 적 편제 · 적 부대 배치) · IPB 4 적 방책 (적 작전예상도 그림 · 적 투명도)
      // 여단 적 작전예상도는 ① 명령서 별지로만 — 학생이 2단계에서 직접 그릴 적 방책처럼 보였다 (사용자 2026-11-23)
      : open === 2 ? <EnemyEval brief={brief} text={task.enemyInfo || brief.enemy} style={{ height: 240 }} /> : null)
      : open === 0 ? <Pre text={task.hqOrder} />
      : open === 1 ? <div style={{ height: 300, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>{def ? <DefMap data={{}} /> : <AtkMap data={{}} />}</div>
      : open === 2 ? <EnemyEval brief={brief} text={task.enemyInfo || brief.enemy} style={{ height: 240 }} /> : null;
    // with an 상급부대 계획 file, 상급부대 계획 · 명령 opens the 작전명령서 itself
    const refBtn = (i) => ({ onClick: () => (task.hq && i === 0 && !hasBrief ? openDoc() : self.setState({ ref: open === i ? null : i })), 'aria-pressed': open === i, style: { height: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: '13px', ...pressed(open === i) } });

    return {
      // 작성 현황: the step's three outputs (checked when written · tap → that box) — replaces the prototype's 5 self-ticked 주요 활동
      actDone: '',
      acts: [],
      progress: v.progress.map((x, i) => ({ ...x, count: sub.progress[i] ? `${sub.progress[i].have} / ${sub.progress[i].req}` : x.count })),
      $t: texts({
        // 카드 번호: ① 고지 ② 현행작전평가 ③ 최초 상황평가 뒤라 시안의 ①②③ 은 ④⑤⑥ (교리 순서 — 교관 2026-10-29 「순서가 그게 맞아?」)
        // 번호는 「n. 제목」 글로 — 3 · 5단계와 같은 규칙 (교관 2026-10-29 「항목 넘버링이 화면마다 다르다」); 시안의 동그라미 번호는 숨긴다 ($el)
        // 시안의 자리 표시 「포함요소 · 평가방법: 추후 확정」 은 지운다
        // 모범답안 (교관) 은 「작성 시작」 이 아니다 (교관 2026-11-01 「학생용 문구가 그대로」)
        '작성 시작 · 임무분석': ctx.keyMode || ctx.readOnly ? '다음 · 임무분석' : undefined, // 읽는 답안에 「작성 시작」 은 맞지 않는다
        '포함요소 · 평가방법: 추후 확정': '', '포함요소 · 평가방법: 추후 확정~2': '', // 풀이 덧말 뺌 (검수 2026-11-18)
        // 카드 제목 번호 없음 (교관 2026-10-30 「넘버링 다 빼랬지」)
        '[훈련 시나리오명]': task.scenario,
        '[보병대대(증강)]': task.unit,
        '[연대] 제[ ]호': task.hqOrderNo,
        '[도엽 · 축척]': task.area,
        '3시간': task.minutes % 60 ? fmtDur(task.minutes) : `${task.minutes / 60}시간`,
        // 1/3–2/3 원칙은 고정 — 학생이 고르는 것이 아니라 셈해서 보여 준다: 대대 계획 마감 = 작전명령 하달 시각 (교관 2026-10-29)
        '1/3 – 2/3 원칙 · 포함요소: 추후 확정': '', // 제목 아래 설명 줄로 ($after div#33)
        '대대 계획수립 1/3': avail >= 180 ? `${ech.self} 계획수립 ${fmtDur(avail / 3)}` : ech.key === 'bn' ? undefined : `${ech.self} 계획수립 1/3`,
        '예하 중대 준비 2/3': avail >= 180 ? `예하 ${ech.sub} 준비 ${fmtDur(avail * 2 / 3)}` : ech.key === 'bn' ? undefined : `예하 ${ech.sub} 준비 2/3`,
        '작성할 도/서식 8종': `작성할 도/서식 ${need.length}종`,
        '모든 전투수행기능의 도/서식을 작성합니다.': need.length < 7 ? '' : '모든 전투수행기능의 도/서식을 작성합니다.',
        '입력 내용은 단말에 자동 저장되고, 교내망 접속 시 동기화됩니다.': readOnly ? roText(ctx) : undefined
      }),
      $el: (key, idx) => {
        switch (key) {
          // 반 가르기 (ctx.split): 문제지는 옆 반쪽 (pages/student/ProblemPane) 에 늘 있다 — 여기 참고 단추 · 펼침 · 진행 칸은 숨긴다
          case `button:${REF[0]}`: return ctx.split || ctx.bare ? { hidden: true } : refBtn(0); // 답안 평가 칸 안 (bare) 도 문제지 참고 · 진행 칸 없이 답안만
          case `button:${REF[1]}`: return ctx.split || ctx.bare ? { hidden: true } : refBtn(1); // 위 줄과 같음 (반 가르기 · 답안 평가 칸에서는 문제지 쪽에 있다)
          case `button:${REF[2]}`: return ctx.split || ctx.bare ? { hidden: true } : refBtn(2); // 위 줄과 같음
          case 'div#48': return { hidden: true }; // 시안의 「단계별 산출물 · 작성할 도/서식」 칸 — 숨김 (운용자 2026-10-30 「3개만」 · mainOf 첫 주석)
          // 과제 요약 카드 (작전 부대 · 상급부대 명령 · 작전 지역 · 제한시간): 작전명령서 내용 — 반 가르기에서는 문제지 쪽에 있으니 뺀다
          // (교관 2026-10-29 「우측 부분은 작전명령서 내에 포함되는거」) · 제한시간은 단계 바의 시계
          case 'section#7': return ctx.split || ctx.bare ? { hidden: true } : undefined;
          // 작성 현황 줄 (세 산출물의 동그라미) — 반 가르기에서는 그 세 칸이 바로 아래 다 보여 군더더기 (교관 2026-10-28)
          // 주요 활동은 체크 목록 (교관 2026-10-30 「그냥 체크박스일 수도 · 바꿔」): 카드를 채우면 저절로 켜지고, 손으로도 켠다 · 글을 누르면 그 카드로
          // 항목은 글 길이만큼 · 모자라면 항목 통째로 다음 줄 (사용자 2026-11-13 「참모주요직위자현상황고지처럼 중간에 단어가 줄바꿈되는 거 제일 싫어」 — 다섯 칸 같은 폭이라 「작성· / 하달」 로 잘렸다)
          // 안내 띠: 연회색 바탕 · 번호 단계 (입력 카드인 흰 상자와 구별 — 사용자 2026-11-20 「안내 잘 안 보여 · 자리를 많이 차지하면 안돼」)
          case 'section:주요 활동': return { 'aria-label': '주요 활동 (안내)', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 8px', padding: '8px 14px', borderRadius: '12px', background: '#F2F4F6', fontSize: '13px', lineHeight: 1.4, color: '#333D4B' } };
          case 'span#24': return { style: { display: 'none' } }; // 시안의 「주요 활동 n/5」 — 숫자 없는 안내로 ($after)
          case 'textarea:지휘관 최초 계획지침': return field(d.guide, (x) => save({ guide: x }), readOnly);
          case 'section#27': return { id: 'rcv-1' };
          case 'section#32': return { id: 'rcv-2' };
          case 'section#43': return { id: 'rcv-3' };
          // 시간은 글칸이 아니라 D일 기준 날짜 + 시각 선택기 (DTPick, $after) — 교관 2026-10-29 「여기 텍스트 필드가 맞아?」; 저장 형식은 「D-1 08:00」 그대로
          case 'input:예: D-1 08:00': case 'input:예: D일 06:00': case 'input:예: D일 18:00 (진지 편성 완료)': return { hidden: true };
          case 'span#29': case 'span#34': case 'span#45': return { hidden: true }; // 시안의 동그라미 번호 — 제목에 「n.」 로
          // 시간 줄: 두 칸 (수령 · H시) — 좁으면 줄바꿈, 칸마다 최소 200px
          case 'div#37': return { style: { display: 'flex', gap: '14px', flexWrap: 'wrap' } };
          case 'label#38': case 'label#39': return { style: { flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#4E5968' } };
          // 원칙 막대 (1/3 | 2/3): 진한 파랑 · 연파랑 (글자 초록) 띠 → 진한 회색 · 연한 회색 (화면 검수 2026-11-18)
          case 'div#41': return { style: { flex: '1', background: '#4E5968', color: '#FFFFFF', display: 'flex', alignItems: 'center', padding: '0 12px' } };
          case 'div#42': return { style: { flex: '2', background: '#E5E8EB', color: '#191F28', display: 'flex', alignItems: 'center', padding: '0 12px' } };
          case 'input:예상 임무 및 작전 유형': return field(d.wnoMission, (x) => save({ wnoMission: x }), readOnly);
          case 'textarea:준비 지시': return field(d.wnoOrder, (x) => save({ wnoOrder: x }), readOnly);
          // 도/서식 the 교관 did not ask for (요구 도/서식) — dimmed
          case 'div#59': { const k = LAYERS[idx[0]]?.key; return k !== 'enemy' && !need.some((l) => l.key === k) ? { style: { display: 'flex', alignItems: 'center', gap: '8px', minHeight: '30px', fontSize: '13px', opacity: 0.4 }, title: '요구하지 않음' } : undefined; }
          // saved 도/서식 → filled dot (the prototype's "done" green)
          case 'span#60': { const k = LAYERS[idx[0]]?.key; return kinds.has(k) ? { style: { flex: 'none', width: '10px', height: '10px', borderRadius: '50%', border: '1.5px solid #3182F6', background: '#3182F6' }, title: '저장됨' } : undefined; }
          default: return undefined;
        }
      },
      $after: (key) => {
        if (key === 'div#1' && self.state.zoom) return <Suspense key="zoom" fallback={null}><ImageZoom src={self.state.zoom} title="적 작전예상도" onClose={() => self.setState({ zoom: null })} /></Suspense>;
        if (key === 'div#1' && self.state.doc && hq) return <Suspense key="doc" fallback={null}><OrderDoc bundle={hq} taskId={task.id} title={task.hqOrderNo || '상급부대 작전명령'} onClose={() => self.setState({ doc: false })} /></Suspense>;
        if (key === 'div#11' && !ctx.split && !ctx.bare && open !== null && open !== undefined) return <Panel title={REF[open]} onClose={() => self.setState({ ref: null })}>{refBody}</Panel>;
        if (key === 'span#24') {
          const num = (i) => <span aria-hidden="true" style={{ flex: 'none', width: 18, height: 18, borderRadius: '50%', background: '#FFFFFF', border: '1px solid #D1D6DB', color: '#4E5968', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>;
          const step = { display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' };
          return [
            <span key="h" style={{ ...step, fontWeight: 700, color: '#191F28', marginRight: 4 }}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4E5968" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5v.01" /></svg>
              주요 활동
            </span>,
            ...acts.flatMap(([name, id], i) => [
              i > 0 && <span key={'s' + i} aria-hidden="true" style={{ color: '#B0B8C1', fontSize: 14 }}>›</span>,
              id ? <button key={i} type="button" onClick={() => go(id)} title="그 카드로" style={{ ...step, padding: 0, border: 'none', background: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer' }}>{num(i)}<span style={{ textDecoration: 'underline', textDecorationColor: '#B0B8C1', textUnderlineOffset: 3 }}>{name}</span></button>
                : <span key={i} style={step}>{num(i)}{name}</span>
            ]).filter(Boolean)
          ];
        }
        // 최초 시간사용계획: 1/3 – 2/3 원칙을 이름만이 아니라 뜻까지 한 줄로 (사용자 2026-11-20 「1/3-2/3원칙을 적어줘야 하는거 아녀?」)
        if (key === 'div#33') return <span key="rule" style={{ fontSize: 13, lineHeight: 1.5, color: '#4E5968' }}><b style={{ fontWeight: 600, color: '#333D4B' }}>1/3 – 2/3 원칙</b> · 가용 시간(H시 − 명령 수령)의 1/3은 {ech.self} 계획수립, 2/3는 예하 부대 준비에 씁니다.</span>;
        if (key === 'input:예: D-1 08:00') return <DTPick key="tRecv" value={d.tRecv} onChange={(x) => save({ tRecv: x })} readOnly={readOnly} label="상급부대 계획 · 명령 수령" />;
        if (key === 'input:예: D일 06:00' || key === 'input:예: D일 18:00 (진지 편성 완료)') return <DTPick key="tH" value={d.tH} onChange={(x) => save({ tH: x })} readOnly={readOnly} label={def ? '방어 준비 완료 (H시)' : '작전 개시 (H시)'} days={hDays.length ? hDays : (def ? DAYS_H_DEF : DAYS_H_ATK)} />;
        if (key === 'div#40' && (ruleLine || note2)) return (
          <div key="tnote" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {ruleLine && <span style={{ fontSize: 13, color: '#191F28' }}>{ruleLine}</span>}
            {note2 && <span role={timeWarn ? 'alert' : 'status'} style={{ fontSize: 13, fontWeight: timeWarn ? 600 : 400, color: timeWarn ? C.warn : '#027648' }}>{note2}</span>}
          </div>
        );
        return null;
      }
    };
  }, () => ({ ref: null, doc: false }));
}
register('Main', mainOf(GenMain, false));
register('DefMain', mainOf(GenDefMain, true));
