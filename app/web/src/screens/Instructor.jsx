// 답안 평가 (Instructor / DefInstructor) — one submitted answer, graded with the task rubric.
//   which answer: ?sub=<id> (else the first 미채점 of the queue; the URL is then fixed to it so a reload stays on it)
//   blind: ?blind=1|0 (else localStorage 'mdmp.inst.blind', default 블라인드 — as the queue's 「블라인드 채점」 default)
//   header · 답안 이동: answer code · student (or 블라인드) · status · 제출 버전 고정 시각 · n / 전체 · ‹ › → prev / next answer
//   단계 tabs (rubric areas): the student's real answer per step, read-only; 3 방책수립 = the map with the student's
//     도/서식 (latest version per layer for the chosen 방책) + layer toggles, or the written 3단계 answer (「서술 보기」)
//   교관 펜 (펜 · 형광 · 메모 핀 · 지우개): on the map, the geo editor's 「교관 주석」 layer over 상급부대 투명도 + the student's
//     layers (map/GeoEditHost.jsx); on the text tabs a stylus / mouse draws over the answer lines (pen.js, a finger scrolls).
//     Saved in grade.annotations { geo:{shapes, layers}, text:{tab:[…]} }; memo pins numbered across the whole answer
//   단계별 소요시간 (stepTimes) · 「작성 과정 재생」 → player over the screen (history edits + 도/서식 / 전투편성 versions
//     in time order, the map as it was at each point)
//   루브릭: task.rubric areas (A+~F, 환산, 총점, 등급 · 합격 by computeGrade incl. 치명적 오류 → B- 상한), 공통 지표 6종,
//     치명적 오류 tags, 종합 코멘트, 학습자료 후보 · 2차 채점 요청 — autosaved (debounced PUT /submissions/:id/grade);
//     「평가 저장 · 다음 답안」 marks the grade done (all areas graded) and opens the next answer.
//   2차 채점: an answer whose 1차 grade asks for 2차 채점 opens, for another instructor, the 2차 grade (kind 'second').
//   AI 평가 (「AI 평가」 in the tab row): POST /submissions/:id/compare — this answer judged item by item against the task's 채점 기준 · 문제지 by the
//     company LLM (사용자 2026-12-03 「내가 원하는것도 모범답안과 같은가가 아냐. 타당한가가 맞아」 — 모범답안은 옆에 「참고 답안」 으로만 보인다);
//     the result (grade.ai) shows a verdict chip (충족 · 부분 충족 · 미흡 · 누락) + 근거 next to each answer line and,
//     per rubric area, the AI-suggested 등급 with [확인] that copies it into the area's 등급 (the instructor can still change it).
//     옛 결과 (일치 · 부분 · 상이 로 저장된 것) 는 읽을 때 새 낱말로 옮겨 보인다 (shared aiResultNew) — 지시문 판이 지금과 다르면 「이전 방식 판정」 이라 알린다.
import { Fragment } from 'react';
import { register } from './registry.jsx';
import { BigClose, ScoreLine, MapBigButton } from '../pages/ui.jsx';
import GenInstructor from './gen/Instructor.jsx';
import GenDefInstructor from './gen/DefInstructor.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C, HomeLink, FrameTitle, HDR } from './common.jsx';
import { layerData } from './maps.jsx';
import { hqBundle } from '../data/hq.js';
import { hqOverlays } from '../map/geo.jsx';
import { LAYER_COLOR } from '../map/layers.js';
import { StrokeShape } from '../map/Strokes.jsx';
import { createPen } from '../map/pen.js';
import { api, hhmm, getToken } from '../data/api.js';
import { readBlind } from '../data/blind.js';
import { appUrl } from '../role.js';
import { computeGrade, GRADES, COMMON, RUBRIC_DEFAULT, LEVELS, STEPS as MDMP_STEPS, secondCompare, SECOND_GAP, LEARN_POINTS, learnPoints, learnKind, fatalItemsOf, VERDICTS, verdictNew, aiResultNew, AI_PROMPT_VERSION } from '../../../shared/mdmp.js';
import { OrderPreviewBody } from './Order.jsx';
import { LAY, BARS, STEP_LABEL, NA, renumber, stepLines } from './instructor/answer.js';
import { coasAll, approvedCoaOf } from '../data/answer.js';
// 모범답안 비교에서 지도 편집기를 같이 보이는 단계 (영역 번호): 방책수립 · 방책분석 · 방책비교 (· 승인)
const MAP_TABS = new Set([2, 3, 4]);
import { Replay } from './instructor/Replay.jsx';
import AnswerPicker from '../pages/inst/AnswerPicker.jsx';
import { backupKey, writeJSON, load, DRAFT_MSG, change, save } from './instructor/grade.js';
import { notify } from '../pages/LiveNotice.jsx';

const TOOLS = [['펜', '#D22030', 'pen'], ['형광', '#FFCD80', 'hl'], ['메모 핀', '#194AA6', 'pin'], ['지우개', '#8B95A1', 'erase']];
const CHIP = { '완료': ['#DFF5EA', '#027648'], '채점 중': ['#FFE0B0', '#C24700'], '미채점': ['#F2F4F6', '#333D4B'], '2차 필요': ['#FFEEEE', '#8A1420'], '작성 중': ['#F2F4F6', '#333D4B'] };
// AI 비교 verdict chips
//   충족 · 부분 충족 · 미흡 · 누락 (사용자 2026-12-03 — 「모범답안과 같은가」 가 아니라 「타당한가」). 색은 전과 같은 자리 (일치 → 충족 · 부분 → 부분 충족 · 상이 → 미흡)
const VERDICT = { '충족': ['#DFF5EA', '#027648', '#3182F6'], '부분 충족': ['#FFE0B0', '#C24700', '#ED6700'], '누락': ['#FFEEEE', '#8A1420', '#BC1B2A'], '미흡': ['#E8E2F3', '#4A2E7A', '#6B4BA3'] };
const BAR_BG = ['#3182F6', '#3182F6', '#1B64DA', '#027648', '#3182F6', '#3182F6'];


function instructorOf(Gen, def) {
  const Base = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'instructor') return {};
    const { task } = ctx;
    const st = self.state;
    // 보기: 「AI 평가」 (기본 — 단계마다 AI 등급 · 근거 · 항목별 판정 · 모범답안) · 「학생 답안 보기」 (학생이 입력한 화면 그대로 · 모범답안도 같은 화면으로)
    //   (사용자 2026-11-16 「답안은 AI 가 자동 평가하고 교관은 최종 확인 … 학생 답안을 그대로 보는 거는 따로 봐도 되잖아」)
    // AI 결과가 없어도 채점 화면이 기본 (판정 표시 없이 항목 · 단계 코멘트 · 등급) — 학생 화면 그대로는 고를 때만 (감사 2026-11-23 A1)
    const view = st.view || 'items';
    // 학생 답안 보기 안의 「학생 | 모범답안」: 모범답안 (답안지) 도 학생 화면과 같은 모양으로 — 같은 자리를 오가며 견준다
    const asisKey = st.asisWho === 'key' && !!st.key?.id;
    const d = st.d;
    const sub = d ? d.submission : { steps: {}, overlays: [], orgs: [], outputs: {}, stepTimes: {} };
    const asisId = asisKey ? st.key.id : sub.id;
    const rub = task.rubric && Array.isArray(task.rubric.areas) ? task.rubric : RUBRIC_DEFAULT[def ? 'def' : 'atk'];
    const areas = rub.areas;
    const fatal = rub.fatal || [];
    const g = st.g || { scores: {}, common: {}, tags: [], comment: '', areaNotes: {}, itemNotes: {}, annotations: {}, candidate: false, secondReq: false, done: false };
    const ann = g.annotations || {};
    const second = st.kind === 'second';
    const loaded = !!d;
    const tab = Math.min(st.tab, areas.length - 1);
    // 왼쪽 답안의 단계 탭 = 학생 · 모범답안과 같은 7단계 순서 (사용자 2026-11-15 「학생 답안이 교관 모범답안 순서와 맞지도 않고」 — 루브릭 영역 여섯 개를 탭으로 써서
    //   「5~6 비교·승인」 하나가 5단계 화면만 보였고 6단계 방책승인 화면은 볼 길이 없었다). 루브릭 영역은 여섯 개 그대로: 5 · 6단계 탭은 같은 영역 (4) 을 보고 화면만 다르다 (st.scr6)
    // 2026-11-16 「5 · 6단계 따로」: 루브릭 영역이 7단계 하나씩이라 탭 = 영역 = 단계 (예전: 영역 6개 · 5~6 을 탭 둘이 같이 썼다 — scr6 · part 는 그때의 것, 이제 늘 꺼짐)
    const seven = areas.length === 7;
    const stepTabs = seven ? MDMP_STEPS.map((s, k) => ({ name: `${s.n} ${s.name}`, area: k, scr6: false, screen: s.screen }))
      : areas.map((a, i) => ({ name: a.name, area: i, scr6: false, screen: ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Order'][i] || 'Main' }));
    const curStep = stepTabs.find((x) => x.area === tab) || stepTabs[0];
    const barOf = (area) => (seven ? (area === 5 ? { m: 0 } : bar([0, 1, 2, 3, 4, 4, 5][area])) : bar(area)); // 단계별 소요 분 — 5 · 6단계는 한 덩이 (steps.dec) 라 5단계에만
    // 등급 줄 = 지금 탭의 평가 → 단추는 다음 단계로 (마지막 단계에서는 「전체 평가」 가 파랑 · 평가 저장 · 다음 답안은 그 서랍 아래) — 사용자 2026-11-16 「저장-다음 버튼이 1 계획명령수령에서 2 임무분석으로 넘어가는 버튼인 줄 알았네. 그게 맞아」
    const nextStep = stepTabs[stepTabs.indexOf(curStep) + 1] || null;
    const prevStep = stepTabs[stepTabs.indexOf(curStep) - 1] || null; // 「이전 단계」 (사용자 2026-11-16 「다음 버튼은 있는데 이전 버튼이 없네?」)

    // header
    const blindQ = ctx.params.blind;
    // 블라인드 채점 (배포 설정) 인 과제는 늘 이름을 가린다 (서버도 이름을 보내지 않음) · 아니면 답안 목록의 「이름 보기」 와 같은 값 (data/blind.js)
    const blind = d?.blind ? true : blindQ !== undefined ? blindQ === '1' || blindQ === 'true' : readBlind();
    const record = d?.record !== false; // 작성 과정 기록 (배포 설정) 을 끈 과제: 재생 · 소요시간 없음
    const go = (id) => { if (id != null && d && id !== sub.id) ctx.nav('Instructor', { sub: id, ...(blindQ !== undefined ? { blind: blindQ } : {}) }); };
    const pos = d ? d.position : { index: -1, total: 0 };
    const status = st.statusLabel || sub.statusLabel || '';
    const cc = CHIP[status] || CHIP['미채점'];
    const totalMin = sub.minutes ?? Object.values(sub.stepTimes || {}).reduce((x, y) => x + y, 0);

    // AI 비교 (grade.ai): verdict per answer line (tab + label) · suggested 등급 per rubric area (the row's second line, [확인] copies it)
    //   옛 낱말로 저장된 결과는 여기서 한 번 새 낱말로 (판정 · 영역 근거 글 · 판정 수) — 아래는 모두 새 낱말만 본다
    const ai = loaded && d.grade && d.grade.ai ? aiResultNew(d.grade.ai) : null;
    // 이전 방식 (모범답안과 견주기) 으로 낸 판정인가 — 시연용 표본 (model seed) 은 따로 알린다
    const aiOld = !!ai && ai.model !== 'seed' && (ai.run?.prompt || '') !== AI_PROMPT_VERSION;
    const aiArea = (i) => { const a = ai && ai.areas && ai.areas[i]; return a && GRADES[a.gradeIndex] ? a : null; };
    // grade — 기본값은 AI 등급 (사용자 2026-11-16 「디폴트 자체가 AI 자동 평가된 결과」): 교관이 고르지 않은 영역은 AI 등급으로 보이고 계산되며,
    //   「저장 · 다음」 때 그 등급이 교관 확인으로 저장된다. 열어 보기만 하면 저장하지 않는다 (미채점 그대로). 2차 채점은 AI 기본값 없음 (일치도 확인용)
    const okG = (x) => x !== undefined && x !== null && !!GRADES[x];
    //   이전 판 지시문 (모범답안과 견주기 등) 으로 낸 판정은 기본값으로 쓰지 않는다 — 보이기만 하고, 「AI 다시 평가」 뒤에 기본값이 된다 (사용자 2026-12-03 「타당한가가 맞아」 · 검수 2026-12-03). 시연용 표본은 전처럼
    const aiDef = (i) => (!second && !aiOld && !okG(g.scores[i]) && aiArea(i) ? aiArea(i).gradeIndex : null);
    const effScores = Object.fromEntries(areas.map((_, i) => [i, okG(g.scores[i]) ? g.scores[i] : aiDef(i)]).filter(([, v]) => v !== null));
    const res = computeGrade(effScores, g.tags, areas);
    const pass = res.pass;
    const gradeTxt = res.done === 0 ? '미채점' : res.grade + (res.capped ? '(상한)' : ''); // 합격 · 불합격 말 없음 — 점수와 등급만 (사용자 2026-11-18 「그냥 점수지」)
    const gc = ['#F2F4F6', '#333D4B']; // 합격 여부 색 (초록 · 빨강) 도 없음
    // 1차 · 2차 비교 (shared secondCompare): 둘 다 채점을 마친 뒤에만 서로의 등급을 보인다 — 2차 채점관이 1차 점수를 보고 맞추지 않게
    const otherG = loaded ? (second ? d.grade : d.second) : null;
    const cmp = loaded && g.done && otherG?.done ? (second ? secondCompare(otherG, g, areas) : secondCompare(g, otherG, areas)) : null;
    const otherName = second ? '1차' : '2차';
    const rubric = areas.map((a, i) => {
      const sel = effScores[i];
      const og = cmp && otherG.scores?.[i] != null && GRADES[otherG.scores[i]] ? otherG.scores[i] : null;
      const cmpTxt = og === null ? '' : ` · ${otherName} ${GRADES[og][0]}${og === sel ? '' : ' 다름'}`;
      const has = sel !== undefined && sel !== null && !!GRADES[sel];
      const s_ = aiArea(i);
      return {
        // desc = 서랍의 영역 줄 아래 작은 글 — 1차 · 2차 등급이 있을 때만 (AI 제안 글 · 「확인」 단추는 뺐다: 점선 칸이 AI 제안)
        name: a.name, w: a.w, cmpTxt: cmpTxt.slice(3), cmpDiff: og !== null && og !== sel, desc: cmpTxt.slice(3), descColor: has ? '#191F28' : '#6B7684', aiIndex: s_ ? s_.gradeIndex : null,
        jump: () => self.setState({ tab: i, scr6: false, rubOpen: false }),
        opts: GRADES.map((G, gi) => ({
          v: G[0], aria: a.name + ' ' + G[0],
          // AI 기본 등급을 누르면 교관이 고른 것으로 · 교관이 고른 등급을 다시 누르면 풀어서 AI 기본값으로
          pick: () => change(self, { scores: { ...g.scores, [i]: sel === gi && aiDef(i) !== gi ? null : gi } }),
          bg: sel === gi ? (gi <= 4 ? '#3182F6' : '#8A1420') : '#FFFFFF', fg: sel === gi ? '#FFFFFF' : '#191F28', bd: sel === gi ? (gi <= 4 ? '#3182F6' : '#8A1420') : '#D1D6DB'
        }))
      };
    });
    const common = COMMON.map((n, i) => {
      const x = Number(g.common[i]) || 0;
      return { name: n, st: ['', '· 양호', '· 보완'][x], pick: () => change(self, { common: { ...g.common, [i]: (x + 1) % 3 } }), bg: ['#FFFFFF', '#E8F3FF', '#FFE0B0'][x], fg: ['#191F28', '#027648', '#C24700'][x], bd: ['#D1D6DB', '#3182F6', '#ED6700'][x] };
    });
    // AI 가 짚은 치명적 오류 (grade.ai.fatal) — 교관이 눌러야 태그가 된다 (B- 상한)
    const aiFatal = new Map(((ai && ai.fatal) || []).map((f) => [f.name, f.note]));
    const tags = fatal.map((t) => {
      const on = g.tags.includes(t), sug = aiFatal.has(t);
      return { name: sug && !on ? `${t} · AI 제안` : t, on, pick: () => change(self, { tags: on ? g.tags.filter((x) => x !== t) : [...g.tags, t] }), bg: on ? '#FFEEEE' : sug ? '#F9FAFB' : '#FFFFFF', fg: on || sug ? '#8A1420' : '#191F28', bd: on || sug ? '#BC1B2A' : '#D1D6DB' };
    });
    const first = d && d.grade;
    const cand = second ? !!first?.candidate : g.candidate;
    const sec = second ? !!first?.secondReq : g.secondReq;
    const note = (t) => self.setState({ msg: t });
    // 단추 규칙 (사용자 2026-11-16 「계속 통일성이 없어 보이는」): ① 하나 고르기 = 회색 바탕 묶음 (고른 칸만 흰색) · ② 여러 개 켜고 끄기 = 단추 하나 + 펼치는 확인란 목록 ·
    //   ③ 동작 = 회색 바탕 단추 (파랑은 「저장 · 다음」 하나) · ④ 표시 = 테두리 없는 작은 글자 표
    const SEG = { flex: 'none', display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' };
    const segBtn = (on, off) => ({ height: 34, padding: '0 11px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer', opacity: off ? 0.5 : 1, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 6 });
    const SEC = { height: 40, padding: '0 14px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' };
    const okHeadOf = (n) => <div key="okhead" style={{ position: 'relative', zIndex: 3, flex: 'none', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#4E5968', padding: '8px 2px 0' }}><b style={{ color: '#191F28', fontSize: 15 }}>충족 {n}개</b><button type="button" onClick={() => self.setState({ openAll: !st.openAll, openLines: {} })} style={{ ...SEC, marginLeft: 'auto' }}>{st.openAll ? '모두 접기' : '모두 펼치기'}</button></div>;
    // 맨 위 한 줄 (확인할 항목 수 · 판정 수 · 산출물 · AI 요약 · 루브릭 수준) — 단계 탭 줄 아래 칸 전체 폭 (AI 평가 보기)
    const headRow = () => [
            // 맨 위 한 줄 = 회색 바탕 요약 띠 (글자만 회색이면 답안 글처럼 보였다 — 사용자 2026-11-16 · 색은 늘리지 않음) (사용자 2026-11-16 「확인할 항목 그 위가 화면 절반 쓰는 거 알지?」): AI 등급 · 가중치는 아래 등급 줄에 있으니 카드 없이 —
            //   확인할 항목 수 · 판정 수 · 산출물 · AI 요약 (있을 때) · 루브릭 수준 (규칙 ③ 동작 단추)
            loaded ? (() => { const A = !second && aiArea(tab); const why = A && A.reason.includes(' — ') ? A.reason.split(' — ').slice(1).join(' — ') : '';
              return (
                <div key="sum" className="g-head" role="status" aria-label="AI 평가 요약" style={{ position: 'relative', zIndex: 3, flex: 'none', display: 'flex', alignItems: 'center', gap: '6px 14px', flexWrap: 'wrap', fontSize: 14, color: '#6B7684', padding: '8px 8px 8px 14px', background: '#F2F4F6', borderRadius: 12 }}>
                  <b style={{ color: '#191F28', fontSize: 15 }}>{ai ? `확인할 항목 ${chkLines.length}개` : second ? '2차 채점' : 'AI 평가 전'}</b>
                  {ai ? <span style={{ display: 'inline-flex', gap: 12 }}>{VERDICTS.map((v) => <span key={v}>{v} <b style={{ color: '#191F28' }}>{vCount(v)}</b></span>)}</span> : <span>{second ? '1차 등급 · AI 평가는 2차 채점을 마치면 보입니다' : aiJobText || 'AI 평가 결과 없음'}</span>}
                  {/* 이 단계에 AI 등급이 없는 까닭 (전에는 자동 채점에서 건너뛰거나 실패한 단계가 이유 없이 비었다 — AI 점검 2026-11-18) */}
                  {ai && !second && !A && (() => { const no = `${tab + 1}단계`; const err = (ai.errors || []).find((e) => String(e).startsWith(no)); return <span style={{ color: '#C24700' }}>AI 등급 없음 · {(ai.skipped || []).includes(tab) ? '이전 방식 판정 — 모범답안에 이 단계 내용이 없어 건너뜀' : err ? String(err).split(': ').slice(1).join(': ') : '판정을 다 받지 못함'}</span>; })()}
                  {/* 치명적 오류 (사용자 2026-11-16 「답안 평가할 때 치명적 오류 표기는 되냐?」 — 서랍 안에만 있었다): 고른 것 · 없으면 AI 제안 수 — 누르면 전체 평가 서랍 */}
                  {ai && (g.tags.length > 0 || aiFatal.size > 0) && <button type="button" aria-expanded={!!st.fatalOpen} onClick={() => self.setState({ fatalOpen: !st.fatalOpen })} style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid #FEAFB4', background: '#FFFFFF', color: '#8A1420', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>치명적 오류 {g.tags.length ? g.tags.join(', ') : `AI 제안 ${aiFatal.size}건`}</button>}
                  {/* 산출물 n / m 은 뺐다 — 빠진 것은 아래 「누락」 항목으로 보인다 (사용자 2026-11-16 「산출물 33개가 중요한가?」) */}
                  {/* 학습자료 후보 · 2차 채점 요청 (사용자 2026-11-16 「전체 평가에만 숨어 있네?」): 켜고 끄기 = 단추 + 확인란 · 맨 위 띠 오른쪽 */}
                  {loaded && !second && [[cand, '학습자료 후보', toggleCand], [sec, '2차 채점 요청', toggleSec]].map(([on, label, fn]) => <button key={label} type="button" aria-pressed={!!on} onClick={fn} disabled={!!st.shown} style={{ ...(st.shown ? { opacity: 0.45, cursor: 'not-allowed' } : {}), marginLeft: label === '학습자료 후보' ? 'auto' : 0, height: 36, padding: '0 10px', borderRadius: 10, border: 'none', background: '#FFFFFF', color: '#333D4B', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}><span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: 5, border: '2px solid #3182F6', background: on ? '#3182F6' : '#FFFFFF', boxSizing: 'border-box', color: '#FFFFFF', fontSize: 12, lineHeight: '14px', textAlign: 'center' }}>{on ? '✓' : ''}</span>{label}</button>)}
                  {loaded && sec && !second && (
                    <select aria-label="2차 채점 교관" value={g.secondTo ?? ''} onChange={(e) => { const v = e.target.value ? Number(e.target.value) : null;
                      // 결과를 공개한 답안도 2차 교관 지정만은 (표본 — 감사 2026-11-23 A6): 채점 칸은 잠근 채 이것만 보낸다
                      if (st.shown) api.put(`/submissions/${sub.id}/grade`, { kind: 'first', secondTo: v }).then(() => { if (!self.dead) self.setState({ g: { ...self.state.g, secondTo: v }, msg: v ? '2차 채점 교관을 지정했습니다' : '', msgWarn: false }); }).catch((x) => self.setState({ msg: x.message, msgWarn: true }));
                      else change(self, { secondTo: v }); }}
                      style={{ height: 36, padding: '0 8px', borderRadius: 10, border: `1px solid ${g.secondTo ? '#D1D6DB' : '#BC1B2A'}`, background: '#FFFFFF', color: g.secondTo ? '#191F28' : '#8A1420', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
                      <option value="">2차 교관 선택</option>
                      {/* 같은 반 담당 교관이 위 (과제 대상 반 · 없으면 내 담당 반) — 이름 옆에 담당 반 */}
                      {(st.insts || []).map((u) => <option key={u.id} value={u.id}>{u.name}{u.classes?.length ? ` · ${u.classes.join(', ')}` : ''}{u.same ? ' (같은 반)' : ''}</option>)}
                    </select>
                  )}
                  {LEVELS.some(([k]) => areas[tab]?.levels?.[k]) && <button key="lvt" type="button" aria-expanded={!!st.lvOpen} onClick={() => self.setState({ lvOpen: !st.lvOpen })} style={{ ...SEC, background: '#FFFFFF' }}>루브릭 수준 {st.lvOpen ? '▴' : '▾'}</button>}
                </div>
              ); })() : null,
            // 단계 코멘트 한 벌 (사용자 2026-11-19 「단계 항목별 AI 코멘트가 보이고 교관 코멘트도 함께 세트로」 → 「단계별로 점수 주는 곳에서만」 · 「단계마다는 필수」):
            //   AI 코멘트 (이 단계 AI 등급의 근거) 바로 아래 교관 코멘트 — 비면 「평가 저장」 이 막고 테두리 빨강
            loaded ? (() => { const A = !second && aiArea(tab); const why = A ? (A.reason.includes(' — ') ? A.reason.split(' — ').slice(1).join(' — ') : A.reason) : '';
              const mine = String((g.areaNotes || {})[tab] || ''), miss = !!st.noteWarn && !mine.trim();
              return (
                <div key="stepnote" style={{ position: 'relative', flex: 'none', margin: '8px 0 4px', display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 14px', border: '1px solid #E5E8EB', borderRadius: 12, background: '#FFFFFF' }}>
                  {/* 학생이 이미 본 점수 (결과 공개 · 1차 채점 마침) — 열 때부터 읽기 전용이라고 (재검수 2026-11-20 「읽기 전용 표시도 없습니다」 · Q-17) */}
                  {st.shown && <div role="note" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, color: '#333D4B' }}><b style={{ flex: 'none' }}>읽기 전용</b><span>결과를 공개한 답안입니다. 고치려면 결과 공개를 취소하세요.</span></div>}
                  {why && <div style={{ fontSize: 14, lineHeight: 1.5, color: '#4E5968' }}><b style={{ fontSize: 12, color: '#6B7684', marginRight: 8 }}>AI 코멘트</b>{why}</div>}
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <b style={{ flex: 'none', paddingTop: 9, fontSize: 12, color: miss ? '#BC1B2A' : '#333D4B' }}>교관 코멘트{sub.status === 'submitted' && !st.shown && <span style={{ marginLeft: 4, fontWeight: 500, color: miss ? '#BC1B2A' : '#8B95A1' }}>필수</span>}</b>
                    <textarea rows={2} value={mine} disabled={sub.status !== 'submitted' || !!st.shown} aria-label={`${curStep.name} 교관 코멘트`} aria-invalid={miss || undefined}
                      onChange={(e) => change(self, { areaNotes: { ...(g.areaNotes || {}), [tab]: e.target.value } })}
                      placeholder={`${curStep.name} 평가 코멘트 — ${second ? '1차 채점관과 비교용 (학생에게 보이지 않음)' : '학생 평가 결과에 보입니다'}`}
                      style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', minHeight: 44, padding: '8px 10px', borderRadius: 10, border: `1px solid ${miss ? '#BC1B2A' : '#D1D6DB'}`, fontSize: 14, lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical' }} />
                  </label>
                </div>
              ); })() : null,
            // 치명적 오류 펼침 (사용자 2026-11-16 「치명적 오류 의도 실시 불일치는 보이는데 대체 어딘지를 모르겠네」): 오류마다 관련 항목 · 판정 · 「보기」 = 그 단계로
            loaded && ai && st.fatalOpen ? (() => {
              const list = g.tags.length ? g.tags : [...aiFatal.keys()];
              const stepName = (t) => (stepTabs.find((x) => x.area === t) || {}).name || '';
              return (
                <div key="fatal" className="g-head" role="region" aria-label="치명적 오류 위치" style={{ position: 'relative', zIndex: 3, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 14px', border: '1px solid #FEAFB4', borderRadius: 12, background: '#FFFFFF' }}>
                  {list.map((tag) => { const rel = fatalItemsOf(tag, ai.items).filter((x) => x.verdict !== '충족'); return (
                    <div key={tag} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 14 }}><b style={{ color: '#8A1420' }}>{tag}</b>{g.tags.includes(tag) ? '' : <span style={{ fontSize: 12, color: '#8B95A1' }}> AI 제안</span>}{aiFatal.get(tag) ? <span style={{ fontSize: 13, color: '#4E5968' }}> {aiFatal.get(tag)}</span> : null}</span>
                      {rel.length ? rel.map((x) => (
                        <div key={x.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                          <span style={{ flex: 'none', minWidth: 120, color: '#4E5968' }}>{stepName(x.tab)}</span>
                          <span style={{ flex: 1, minWidth: 0 }}>{x.item} <span style={{ color: '#8B95A1' }}>{x.verdict}{x.note ? ` · ${x.note}` : ''}</span></span>
                          <button type="button" onClick={() => self.setState({ tab: x.tab, scr6: false, fatalOpen: false })} style={{ flex: 'none', height: 36, padding: '0 12px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>보기</button>
                        </div>
                      )) : <span style={{ fontSize: 13, color: '#8B95A1' }}>관련 항목 없음</span>}
                    </div>
                  ); })}
                  <button type="button" onClick={() => self.setState({ rubOpen: true, fatalOpen: false })} style={{ alignSelf: 'flex-start', height: 36, padding: '0 12px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>전체 평가에서 고르기</button>
                </div>
              );
            })() : null,
            // 학습자료 후보로 고르면 학습 포인트도 여기서 (사용자 2026-11-16 「학습 자료 후보 선정 시 이래저래 학습 포인트를 설정해야 학습자료에서 사용하는 거 아냐」)
            //   처음 값 = 채점 결과에서 (shared learnPoints — 학습자료 화면과 같은 값) · 누르면 켜고 끄기 · 학습자료 화면이 이 값을 달고 온다 (grades.learn_points)
            loaded && cand && !second ? (() => {
              const P = LEARN_POINTS[task.type === 'def' ? 'def' : 'atk'];
              const cur = Array.isArray(g.learnPoints) ? g.learnPoints : learnPoints(task.type, { items: ai?.items, common: g.common, tags: g.tags }, learnKind(res.total, g.tags) === 'bad');
              return (
                <div key="lp" className="g-head" style={{ position: 'relative', zIndex: 3, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '0 4px' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#4E5968', marginRight: 4 }}>학습 포인트</span>
                  {P.map((n) => { const on = cur.includes(n); return <button key={n} type="button" aria-pressed={on} onClick={() => change(self, { learnPoints: on ? cur.filter((x) => x !== n) : [...cur, n] })} style={{ height: 36, padding: '0 12px', borderRadius: 999, border: 'none', background: on ? '#191F28' : '#F2F4F6', color: on ? '#FFFFFF' : '#333D4B', fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer' }}>{n}</button>; })}
                  {!Array.isArray(g.learnPoints) && <span style={{ fontSize: 12, color: '#8B95A1' }}>자동 선택</span>}
                </div>
              );
            })() : null,
            LEVELS.some(([k]) => areas[tab]?.levels?.[k]) && st.lvOpen ? (
              <div key="lv" role="note" aria-label={`${areas[tab].name} 루브릭 수준`} className="lv-row g-head" style={{ padding: '0 14px',  position: 'relative', zIndex: 3, display: 'grid', gap: 6 }}>
                {LEVELS.map(([k, g]) => <div key={k} style={{ fontSize: 12, lineHeight: 1.45, whiteSpace: 'pre-wrap', padding: '6px 8px', borderRadius: 10, border: '1px solid #E5E8EB', background: { A: '#E8F3FF', B: '#F9FAFB', C: '#FFF3E0', D: '#F2F4F6' }[k], color: areas[tab].levels?.[k] ? C.ink : '#B0B8C1' }}><b>{k}</b> <span style={{ color: C.sub }}>{g}</span>{'\n'}{areas[tab].levels?.[k] || '—'}</div>)}
              </div>
            ) : null,
    ];
    const TAG = (bg, fg) => ({ flex: 'none', padding: '2px 8px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: bg, color: fg, whiteSpace: 'nowrap' });
    // 학습자료 후보 · 2차 채점 요청 (서랍의 확인란 · 루브릭 칸이 같이 쓴다) — 2차 채점관은 바꾸지 못한다
    const toggleCand = () => (second ? note('학습자료 후보는 1차 채점관만 지정') : change(self, { candidate: !g.candidate }));
    const toggleSec = () => (second ? note('1차 채점관 요청으로 2차 채점 중') : change(self, { secondReq: !g.secondReq, ...(g.secondReq ? { secondTo: null } : {}) }));
    // 2차 채점을 맡길 교관 (사용자 2026-11-19 「2차 채점 요청을 다른 교관이 하게 해야하고」): 요청 · 표본이 켜지면 고른다 — 고른 교관만 이 답안을 2차로 연다
    if (sec && !second && !st.insts && !self.instsLoading) { self.instsLoading = true; api.get(`/instructors?task=${ctx.task.id}`).then((r) => { if (!self.dead) self.setState({ insts: r }); }).catch(() => { self.instsLoading = false; }); }

    // map (3 방책수립)
    const coas = coasAll(sub);
    const coa = st.coa || '1';
    // 모범답안 비교의 지도: 학생 답안 (기본) 또는 모범답안이 그린 것 (승인 방책 하나)
    const mapKey = st.asisWho === 'key' && !!st.key; // 단계 탭 줄의 「학생 | 모범답안」 (두 보기 공통)
    const keyCoa = mapKey ? approvedCoaOf(st.key.steps || {}) || '1' : '1';
    const vis = st.vis;
    const tool = TOOLS[st.tool] || TOOLS[0];
    // 지도 그리기는 「크게 보기」 (화면 전체) 에서만 — 작은 지도는 보기만 (사용자 2026-11-16 「작은 상태에서는 뷰 기능만, 크게는 완전 크게 덮고 거기서 마킹」 · 학생 편집기와 같은 규칙)
    const drawOn = loaded && st.ann && !!st.mapBig;

    // step-time bars
    const times = sub.stepTimes || {};
    const tsum = BARS.reduce((x, b) => x + (Number(times[b[2]]) || 0), 0);
    const bar = (i) => {
      const m = Number(times[BARS[i][2]]) || 0;
      return { m, flex: tsum ? Math.max(m, tsum * 0.05) : [1, 3, 2.5, 1.5, 1, 2][i] };
    };

    const saveTxt = !loaded ? (st.err || '불러오는 중…')
      : st.msg ? st.msg
      : st.shown ? '결과 공개됨 · 읽기 전용'
      : st.save === 'saving' || st.save === 'pending' ? '저장 중…'
      : st.save === 'error' ? '저장 실패, 단말에 보관됨'
      : st.savedAt ? `${second ? '2차 채점 · ' : ''}${g.done ? '평가 저장됨' : '자동 저장됨'} ${hhmm(st.savedAt)}` : (second ? '2차 채점 · 저장 전' : '');
    const firstNote = second && first && g.done ? (() => { const r = computeGrade(first.scores, first.tags, areas); return `1차 ${r.grade ? r.grade + ' · ' + r.total + '점' : '미채점'} · `; })() : '';

    // 항목 보기도 단계 탭대로: 5단계 · 6단계 탭은 「5~6 비교·승인」 영역의 항목을 나눠 보인다 (전에는 두 탭이 같은 목록)
    const part = null;
    const allLines = loaded ? stepLines(tab, sub, def, part) : [['', st.err || '불러오는 중…']];
    // AI 평가 목록 (사용자 2026-11-16 「확인할 항목 그 위가 화면 절반」 · 많은 글은 요약 먼저): 산출물은 맨 위 한 줄로, 확인할 항목 (부분 · 누락 · 상이 · AI 판정 없음) 을 먼저 펼쳐 두고
    //   「일치」 는 아래에 한 줄씩 접는다 (누르면 학생 답 · 모범답안). 글 위 펜 주석은 항목 이름으로 붙어 있어 순서가 바뀌어도 제자리
    const aiOf = (label) => ai && (ai.items || []).find((x) => x.tab === tab && x.item === label);
    const isOk = ([l]) => aiOf(l)?.verdict === '충족';
    const body = allLines.filter(([l]) => l !== '산출물');
    const chkLines = body.filter((x) => !isOk(x)), okLines = body.filter(isOk);
    const lines = loaded ? [...chkLines, ...okLines] : allLines;
    const okHead = loaded && ai && okLines.length ? okHeadOf(okLines.length) : null;
    const folded = (l) => !!l && isOk(l) && !st.openAll && !(st.openLines || {})[l[0]];
    const toggleLine = (label) => self.setState({ openLines: { ...(st.openLines || {}), [label]: !(st.openLines || {})[label] } });
    const vCount = (v) => body.filter(([l]) => aiOf(l)?.verdict === v).length;
    // 모범답안이 방책 하나면 학생의 승인 방책 번호로 (AI 비교 compare.js relabel 과 같은 규칙 — 판정은 「작전개념 (방책 2)」 에, 모범답안은 「(방책 1)」 에 따로 붙었다)
    const keyCoas = loaded && st.key ? coasAll(st.key) : [];
    const stuAppr = loaded ? String(approvedCoaOf(sub.steps || {}) || '') : '';
    const relabel = keyCoas.length === 1 && stuAppr && keyCoas[0] !== stuAppr ? (l) => l.replace(`(방책 ${keyCoas[0]})`, `(방책 ${stuAppr})`) : (l) => l;
    const keyLines = new Map(loaded && st.key ? stepLines(tab, st.key, def, part).filter(([, t]) => t && t !== NA).map(([l, t]) => [relabel(l), t]) : []);

    // 글 위 펜 주석 (ann.text[영역]) — 획마다 그린 항목 (it = 항목 이름) 과 그때의 항목 폭 (bw) 을 같이 저장하고, 좌표는 그 항목 칸의 왼쪽 위에서 잰다
    //   (사용자 2026-11-15: 목록 상자 전체의 화면 좌표로 저장해 칸 폭 · 목록 구성이 바뀌면 획만 제자리에 남았다). 그릴 때는 지금 항목 칸 자리로 옮기고
    //   가로는 폭 비율로 맞춘다. it 가 없는 예전 획은 예전 좌표 그대로 (5~6 영역은 5단계 목록에만). 지금 목록에 없는 항목의 획은 숨기되 저장은 그대로
    const rects = st.textRects || [];
    const lineLabels = lines.map((l) => l[0]);
    const storedText = (ann.text || {})[tab] || [];
    const shownText = storedText.map((x) => {
      if (!x.it) return part === 6 ? null : { ...x, _src: x };
      const i = lineLabels.indexOf(x.it), r = rects[i];
      if (i < 0 || !r) return null;
      const k = x.bw ? r[2] / x.bw : 1;
      return { ...x, pts: (x.pts || []).map(([px, py, ...rest]) => [r[0] + px * k, r[1] + py, ...rest]), _src: x };
    }).filter(Boolean);
    self.textShown = shownText;
    self.textCtx = { rects, labels: lineLabels, stored: storedText, tab };
    const aiCount = (v) => (ai ? (ai.items || []).filter((x) => x.verdict === v).length : 0);
    // 자동 AI 채점 (제출되면 서버가 알아서): 아직 결과가 없을 때의 상태
    const aiJobText = !loaded || !d.aiJob ? '' : { queued: d.aiJob.tries ? 'AI 서버 연결 재시도 대기' : 'AI 채점 대기 중', running: 'AI 채점 중…', wait_key: 'AI 채점 대기 중', failed: 'AI 채점 실패' }[d.aiJob.state] || '';
    const runAi = async () => {
      if (!loaded || st.aiBusy) return;
      if (sub.status !== 'submitted') { self.setState({ msg: DRAFT_MSG, msgWarn: true }); return; }
      self.setState({ aiBusy: true, msg: 'AI 평가 중…', msgWarn: false });
      try {
        const r = await api.post(`/submissions/${sub.id}/compare`);
        if (self.dead) return;
        const n = (r.ai.items || []).length, na = Object.keys(r.ai.areas || {}).length;
        const fz = (r.ai.fatal || []).length ? `, 치명적 오류 제안 ${r.ai.fatal.map((f) => f.name).join(', ')}` : '';
        const warn = (r.ai.errors || []).length ? ', ' + r.ai.errors.join(' / ') : (r.ai.skipped || []).length ? `, ${r.ai.skipped.map((t) => String(t + 1)).join(', ')}단계 판정 제외` : '';
        self.setState((x) => ({ aiBusy: false, msgWarn: !!(r.ai.errors || []).length, msg: `AI 평가 완료, 항목 ${n}개, 영역 제안 ${na}개${fz}${warn}`, d: { ...x.d, grade: x.d.grade ? { ...x.d.grade, ai: r.ai } : r.grade } }));
      } catch (e) {
        if (self.dead) return;
        const m = e.status === 503 ? '사내 AI 연결이 꺼져 있습니다.' : e.message;
        self.setState({ aiBusy: false, msg: m, msgWarn: true });
      }
    };
    // 평가 저장 · 다음 답안 (등급 줄의 단추 — 예전 꼬리줄 단추와 같은 동작)
    // 단추 이름: 다음 답안이 없으면 「평가 저장」 (마지막 답안에서도 「· 다음 답안」 이었다)
    // 다음 답안 = 목록에서 이 답안 다음 줄 (서버 position.next 는 끝에서 첫 답안으로 돌아간다 — 마지막 답안에서는 「다음 답안」 이 없다)
    const hasNext = !!loaded && pos.total > 1 && pos.index >= 0 && pos.index < pos.total - 1 && pos.next != null && pos.next !== sub.id;
    // 저장할 수 있는가: 모든 영역 등급 · 단계마다 교관 코멘트 (사용자 2026-11-19 「단계마다는 필수」). 빠진 것이 있으면 단추를 막고 옆에 무엇이 빠졌는지 —
    //   누르면 안내를 띄우고 첫 빈 단계로 끌고 가던 것을 바꿈 (사용자 2026-11-20 「버튼이 안 눌려야지」)
    const noNote = loaded ? stepTabs.filter((x) => !String((g.areaNotes || {})[x.area] || '').trim()) : [];
    const blockers = !loaded || st.shown ? [] : [sub.status !== 'submitted' && '제출 전 답안', res.done < areas.length && `${areas.length - res.done}개 영역 미채점`,
      noNote.length && `교관 코멘트 미입력 ${noNote.length === stepTabs.length ? '(모든 단계)' : noNote.map((x) => x.name.replace(/^\d+\s*/, '')).join(', ')}`].filter(Boolean);
    const canSave = !!loaded && (st.shown ? hasNext : !blockers.length);
    const blockText = blockers.join(' · ');
    const saveLabel = st.shown ? (hasNext ? '다음 답안' : '다음 답안 없음') : hasNext ? '평가 저장 · 다음 답안' : '평가 저장';
    // 교관이 연 단계 (D1 2026-11-25 — 학습 데이터의 「확인 후 동의」): 답안이 바뀌면 새로 · AI 평가 보기 (항목) 로 본 단계만
    if (loaded && self.seenSub !== sub.id) { self.seenSub = sub.id; self.seen = new Set(); }
    if (loaded && ai && !second && view === 'items') self.seen.add(tab);
    const saveNext = async () => {
      if (!loaded) return;
      // 학생이 본 답안 (읽기 전용 · Q-17): 저장하지 않고 다음 답안으로만
      if (st.shown) { if (hasNext) go(pos.next); else self.setState({ msg: '마지막 답안' }); return; }
      if (!canSave) return; // 빠진 것이 있으면 단추가 막혀 있다 (blockers)
      // AI 기본 등급으로 둔 영역도 교관이 확인한 등급으로 같이 저장
      self.setState((x) => ({ g: { ...x.g, scores: effScores, done: true }, msgWarn: false }));
      const r = await save(self, { scores: effScores, done: true, ...(self.seen?.size ? { checkedTabs: [...self.seen] } : {}) });
      if (!r) return;
      notify(`답안 ${sub.code} 채점 완료`);
      if (hasNext) go(pos.next);
      else self.setState({ msg: '평가 저장됨, 마지막 답안', msgWarn: false });
    };
    // AI 항목 판정 이견 (사용자 2026-11-19 「ai 일치, 부분 같은 항목별 ai가 평가한것들에 비동의할 때 코멘트」 · 「항목은 옵션으로」 ·
    //   「학생 공개용이 아니라, 데이터 수집 차원에서」 · 「어드민에서도 누적으로」): 펼친 항목 아래 「AI 판정 이견」 → 교관 판정 + 사유 (선택).
    //   g.itemNotes['영역|항목'] = { v, note, s 학생 답, k 모범답안 } — 서버가 관리자 누적 (ai_feedback) 에도 적는다. 항목 칸을 눌러 접는 동작과 섞이지 않게 눌림은 여기서 멈춘다
    const itemNote = (label, text, keyText) => {
      const a = aiOf(label);
      if (!a || sub.status !== 'submitted') return null;
      const key = `${tab}|${label}`, notes = g.itemNotes || {}, x = notes[key];
      const put = (patch) => change(self, { itemNotes: { ...notes, [key]: { s: typeof text === 'string' ? text : '', k: typeof keyText === 'string' ? keyText : '', ...(x || {}), ...patch } } });
      const drop = () => { const n = { ...notes }; delete n[key]; change(self, { itemNotes: n }); self.setState({ ino: null }); };
      const stop = (e) => e.stopPropagation();
      // 서버가 아직 옛 판 (다시 켜기 전 — 과제 줄에 rubricLocked 가 없다) 이면 옛 낱말로 보낸다: 옛 서버는 모르는 낱말을 말없이 버린다. 읽을 때는 어느 쪽이든 새 낱말로 보인다 (verdictNew)
      const wireV = (v) => ((d?.task || task || {}).rubricLocked === undefined ? ({ '충족': '일치', '부분 충족': '부분', '미흡': '상이' }[v] || v) : v);
      if (!x && st.ino !== key) return <span style={{ display: 'flex', marginTop: 8 }}><button type="button" onClick={(e) => { stop(e); self.setState({ ino: key }); }} style={{ height: 32, padding: '0 10px', borderRadius: 8, border: 'none', background: '#F2F4F6', color: '#4E5968', fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>AI 판정 이견</button></span>;
      return (
        <span onClick={stop} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: '8px 10px', borderRadius: 8, background: '#F9FAFB', border: '1px solid #E5E8EB' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 12, color: '#333D4B' }}>AI 판정 이견</b>
            <span style={{ fontSize: 12, color: '#8B95A1' }}>AI {a.verdict} → 교관</span>{/* 옛 낱말로 저장된 이견 (x.v) 은 같은 뜻의 새 낱말 단추가 눌린 것으로 */}
            <span role="group" aria-label="교관 판정" style={{ display: 'inline-flex', gap: 4 }}>
              {VERDICTS.filter((v) => v !== a.verdict).map((v) => <button key={v} type="button" aria-pressed={verdictNew(x?.v) === v} onClick={() => put({ v: verdictNew(x?.v) === v ? '' : wireV(v) })}
                style={{ height: 30, padding: '0 10px', borderRadius: 8, border: `1px solid ${verdictNew(x?.v) === v ? '#3182F6' : '#D1D6DB'}`, background: verdictNew(x?.v) === v ? '#E8F3FF' : '#FFFFFF', color: verdictNew(x?.v) === v ? '#1957C2' : '#333D4B', fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>{v}</button>)}
            </span>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: '#8B95A1' }}>학생 비공개 · 데이터 수집</span>
            <button type="button" onClick={drop} aria-label="이견 지우기" style={{ height: 30, padding: '0 8px', borderRadius: 8, border: 'none', background: 'transparent', color: '#6B7684', fontSize: 12, fontFamily: 'inherit', cursor: 'pointer' }}>지우기</button>
          </span>
          <input value={x?.note || ''} onChange={(e) => put({ note: e.target.value })} placeholder="이견 사유 (선택)" aria-label={`${label} AI 판정 이견 사유`}
            style={{ height: 36, boxSizing: 'border-box', padding: '0 10px', borderRadius: 8, border: '1px solid #D1D6DB', fontSize: 13, fontFamily: 'inherit', background: '#FFFFFF' }} />
        </span>
      );
    };
    const aiBtn = { height: 36, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.green}`, background: st.aiBusy ? '#E8F3FF' : '#FFFFFF', color: C.green, fontSize: 12, fontWeight: 700, flex: 'none', whiteSpace: 'nowrap' };

    return {
      cur: {
        name: !loaded ? (st.err ? '답안 없음' : '불러오는 중…') : blind ? '블라인드' : sub.student?.name || '—',
        code: sub.code || '—', time: sub.submittedAt ? hhmm(sub.submittedAt) : '—', min: totalMin || 0, status: status || '—', chipBg: cc[0], chipFg: cc[1]
      },
      prev: () => go(pos.prev), next: () => go(pos.next),
      tabs: stepTabs.map((x) => { const on = x === curStep; return { name: x.name, pick: () => self.setState({ tab: x.area, scr6: x.scr6 }), bar: on ? '#3182F6' : 'transparent', fw: on ? '700' : '500', fg: on ? '#191F28' : '#4E5968' }; }),
      // 왼쪽 칸: 「입력 화면」 (기본) 이면 항목 목록 · 도식 칸 대신 학생 화면 iframe (div#13 뒤)
      // 모범답안 비교: 방책수립 · 방책분석 · 방책비교 (승인) 는 왼쪽 지도 편집기 + 오른쪽 비교 글 (사용자 2026-11-16 「여기 세 개는 왜 편집기가 안 나오냐고」) · 다른 단계는 글만
      isLayer: view === 'items' && MAP_TABS.has(tab), notLayer: view === 'items',
      // 학생 답안 + 그 아래 참고 답안 (교관 모범답안 — 같은 이름의 항목 · 산출물 줄 빼고). 「모범답안」 이라 쓰면 정답처럼 읽혀 「참고 답안」 (사용자 2026-12-03 「모범답안은 참고사항이고」)
      lines: lines.map(([label, text]) => { const k = label && label !== '산출물' && !folded([label]) ? keyLines.get(label) : null;
        const disagree = label && label !== '산출물' && !folded([label]) ? itemNote(label, text, k) : null;
        const body = k ? <><span style={{ display: 'block' }}>{text}</span><span style={{ display: 'block', marginTop: 8, padding: '8px 12px', borderRadius: 8, background: '#F4F7FB', borderLeft: '3px solid #9DC2FF', color: '#4E5968', fontSize: 14, lineHeight: 1.55 }}><b style={{ display: 'block', fontSize: 12, color: '#194AA6', marginBottom: 2 }}>참고 답안 <span style={{ fontWeight: 400, color: '#6B7684' }}>가능한 답의 한 예 · 달라도 타당하면 충족</span></b>{k}</span></> : text;
        return { label, text: disagree ? <>{k ? body : <span style={{ display: 'block' }}>{body}</span>}{disagree}</> : body }; }),
      rubric, common, tags, total: res.total, done: res.done, grade: gradeTxt, gradeBg: gc[0], gradeFg: gc[1],
      cand, sec, candBox: cand ? '#3182F6' : '#FFFFFF', secBox: sec ? '#3182F6' : '#FFFFFF',
      toggleCand, toggleSec,
      $t: texts({
        '· 영역별 A+~F · 단계 가중 합산 · 기준 문구는 임시안(추후 제시)': '', '단계별 평가 루브릭': '전체 평가', '평가 저장 · 다음 답안': saveLabel,
        // 전체 평가 서랍 안내 글 (사용자 2026-11-16 「공통 지표, 치명적 오류, 종합 코멘트 등 화면 정리」): 한 문장씩
        '· 가중치 없음 · 누르면 양호 → 보완': '점수 미반영',
        '· 선택 시 최고 B-': '선택 시 최고 B-',
        '(펜 필기 가능 · 학습 자료에 인용될 수 있습니다)': '학생 평가 결과와 학습자료에 공개',
        ...Object.fromEntries(BARS.map(([, label], i) => { const b = bar(i); return [label, b.m && tsum && (b.flex / tsum) * 540 > label.length * 11 + 48 /* 칸 폭 ≈ 540 (가로 두 단의 왼쪽 칸) — 720 으로 잡아 「7 명령 · 10분」 이 잘렸다 */ ? `${label} · ${b.m}분` : label]; }))
      }),
      $el: (key, idx) => {
        // 화면 구성 (사용자 2026-11-15 「답안지가 너무 양이 많아서 좌우로 불가」 · 「저 상태로는 절대 답안지를 확인할 수 없어」): 답안 | 루브릭 두 칸을 버리고
        //   답안이 화면 폭 · 높이를 다 쓴다. 머리줄 = 답안 넘기기 (‹ 답안 ›) · 단계 탭 줄 = 7단계 (소요 분) + 보기 방식 · 재생 · AI · 크게 ·
        //   답안 아래 한 줄 (g-dock) = 지금 보는 단계의 등급 여덟 칸 · AI 제안 · 총점 · 「전체 평가」 → 루브릭 전체 (모든 영역 · 공통 지표 · 치명적 오류 · 코멘트) 는 오른쪽 서랍 (g-rub)
        if (key === 'main#6') return { className: 'g-grade g-one' }; // 답안 한 칸이 화면을 채움 (styles.css g-one)
        switch (key) {
          // 머리줄: 「답안 목록」 (돌아가기) · 닫기만 — 「답안 평가」 는 지금 화면, 「학습자료」 는 채점 뒤의 일 (사용자 2026-11-11 검수)
          // 제목 두 줄 (「교관 모드 · 과제 [A-02] …」 + 「답안 평가」) 대신 한 줄 FrameTitle (아래 $after div#3 — 답안 채점 · 통계와 같은 모양,
          //   사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」) · 단추는 S2.soft
          case 'header#2': return { style: HDR };
          case 'div#3': return { hidden: true }; // 시안의 머리줄 (제목 · 메뉴) — 숨김: $after 'div#3' 이 우리 머리줄 (제목 · 답안 넘기기 · 닫기) 을 그린다
          case 'a:답안 목록': return { hidden: true }; // 「✕ 닫기」 와 같은 곳 (답안 목록) 으로 갔다 — 닫기 하나만 (사용자 2026-11-16)
          case 'a:답안 평가': return { hidden: true }; // 시안의 머리줄 메뉴 「답안 평가」 — 지금 화면이라 숨김
          case 'a:학습자료': return { hidden: true }; // 시안의 머리줄 메뉴 「학습자료」 — 숨김: 학습자료는 과제 카드 · 목록 「⋯」 에서
          case 'span#40': return { hidden: true }; // 「학생 답안 · 읽기 전용 — 펜으로…」 — 보기 방식 줄이 같은 말을 한다
          case 'span#15': return { hidden: true }; // 「학생 원본은 수정되지 않음」 — 아래 「학생 답안 · 읽기 전용」 줄과 같은 말 · 좁은 칸에 네 줄로 접혔다
          // 공통 지표 · 치명적 오류 칩 — 결과 공개 뒤 읽기 전용 (Q-17): 고른 색은 그대로 두고 흐리게 (E 의 style 은 시안 style 을 통째로 바꾸므로 시안 값을 다시 적는다)
          case 'button#76': { const n = aiFatal.get(fatal[idx[0]]), t = tags[idx[0]];
            const lk = st.shown && t ? { disabled: true, style: { height: '40px', padding: '0 9px', borderRadius: '999px', fontSize: '12px', background: t.bg, color: t.fg, border: `1px solid ${t.bd}`, opacity: 0.45, cursor: 'not-allowed' } } : {};
            return n || st.shown ? { ...(n ? { title: `AI 근거: ${n}` } : {}), ...lk } : undefined; }
          case 'button#72': { const c = common[idx[0]]; return st.shown && c ? { disabled: true, style: { height: '40px', padding: '0 9px', borderRadius: '999px', fontSize: '12px', background: c.bg, color: c.fg, border: `1px solid ${c.bd}`, opacity: 0.45, cursor: 'not-allowed' } } : undefined; } // 치명적 오류 칩 — AI 가 짚은 근거
          case 'button:이전 답안': return { disabled: !loaded || pos.total < 2 };
          case 'button:다음 답안': return { disabled: !loaded || pos.total < 2 };
          case 'span#11': return { style: { display: 'none' } }; // 시안의 「‹ 답안 n/m ›」 — 숨김: 우리 머리줄 ($after div#3) 이 같은 것을 그린다
          case 'span#57': return { style: { display: 'none' } }; // 시안의 「채점 n/6」 (6 이 글자로 박혀 있다) — 영역 수대로 다시 쓴다 ($after)
          case 'section:답안 이동': return { style: { display: 'none' } }; // 답안 넘기기는 머리줄로 ($after div#3)
          case 'div#44': return { style: { display: 'none' } };
          case 'footer#79': return { style: { display: 'none' } }; // 꼬리줄 (학습자료 후보 · 2차 채점 요청 · 저장) 은 답안 높이를 먹는다 — 저장은 등급 줄로, 두 체크는 「전체 평가」 서랍으로 (2026-11-15 「답안 본문은 1/4 다」) // 소요시간 줄 · 막대 → 단계 탭의 분 · 탭 줄의 「작성 과정」 단추
          case 'div#13': return { role: 'tablist', className: 'ev-tabs', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 2px', padding: '4px 10px 0', borderBottom: '1px solid #F2F4F6', flex: 'none' } };
          case 'button#14': { const x = stepTabs[idx[0]], on = x === curStep;
            return { title: record && !x.scr6 && barOf(x.area).m ? `${x.name} · ${barOf(x.area).m}분` : undefined, style: { flex: '1 1 0', minWidth: 78, minHeight: 48, padding: '4px 3px', boxSizing: 'border-box', border: 'none', borderBottom: `3px solid ${on ? '#3182F6' : 'transparent'}`, background: 'transparent', fontFamily: 'inherit', fontSize: 13, fontWeight: on ? 700 : 500, color: on ? '#191F28' : '#4E5968', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, lineHeight: 1.2, whiteSpace: 'normal', wordBreak: 'keep-all', textAlign: 'center', cursor: 'pointer' } }; } // 좁으면 이름이 두 줄 (세로 태블릿)
          // 답안 이름 칸을 누르면 답안 고르기 서랍 (사용자 2026-11-12 「학생 지정 방식이 너무 빡빡해 · 200명이면」 — ‹ › 로 하나씩만 넘겼다)
          case 'div#7': return { role: 'button', tabIndex: 0, title: '답안 고르기', className: 'hdr-btn', onClick: () => loaded && self.setState({ pick: true }), onKeyDown: (e) => { if (e.key === 'Enter' && loaded) self.setState({ pick: true }); }, style: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '0 10px', borderRadius: 10, cursor: 'pointer' } };
          case 'span#8': return blind && loaded ? { title: '블라인드 채점 · 학생 이름 숨김' } : undefined;
          case 'div#36': return { style: { display: 'none' } }; // 시안의 주석 수 · 펜 줄 — 숨김: 지도 편집기의 도구 줄을 쓴다
          case 'svg#28': return { style: { display: 'none' } }; // 시안의 지도 위 예시 그림 (빨간 타원 · 화살표) — 숨김: 실제 답안 도형을 그린다
          case 'button#22': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 }; // 펜 단추 → 펜 줄의 색 점 묶음 (규칙 ①)
          // 펜 줄은 겹쳐 보기 줄 위로 (g-pen · styles.css) · 펜 단추는 작게 (방책 단추와 한 줄에) · 「주석 레이어 보임」 은 칩 줄의 「교관 주석」 으로
          case 'div#20': return { className: 'g-pen' };
          case 'div#17': return { style: { display: 'none' }, 'aria-hidden': true }; // 겹쳐 보기 칩 줄 → 펜 줄의 「겹쳐 보기 ▾」 (규칙 ②)
          case 'span#21': return { style: { display: 'none' } }; // 「교관 펜」 글 없이 색 점 묶음만 (누르고 있으면 이름) — 지도 위 한 줄에 맞게
          case 'button#24': return { hidden: true };
          case 'dc-import#27': {
            // the student's layers of the chosen 방책 (+ 상급부대 투명도 with 적 방책 on) under the 교관 주석 layer
            const data = mapKey ? layerData(st.key.overlays || [], keyCoa) : layerData(sub.overlays || [], coa);
            const bundle = task.hq && vis.enemy !== false ? hqBundle(task, () => self.forceUpdate()) : null;
            const reference = [
              ...(bundle ? hqOverlays(bundle).map((o) => ({ ...o, label: `상급부대 · ${o.label}`, opacity: 0.6 })) : []),
              ...LAY.filter(([k]) => k !== 'enemy' && vis[k] !== false && data[k]?.shapes?.length).map(([k, name]) => ({ key: `${mapKey ? 'key:' : ''}${k}:${data[k].coa}:v${data[k].version}`, label: `${mapKey ? '참고 답안 · ' : ''}${name} (${data[k].coa === 'common' ? '공통' : '방책 ' + data[k].coa})`, color: LAYER_COLOR[k], shapes: data[k].shapes, layers: data[k].layers, opacity: 0.9 }))
            ];
            return {
              geoEdit: {
                key: `ann.${sub.id || 0}.${self.state.kind}.${st.ann ? 1 : 0}.${st.mapBig ? 'big' : 'view'}`, docKey: `ann.${sub.id || 0}.${self.state.kind}.${st.ann ? 1 : 0}`,
                value: st.ann ? ann.geo || { shapes: [], layers: [] } : null, reference, readOnly: !drawOn, workLayerName: '교관 주석', valueLabel: '교관 주석',
                memoryKey: `mdmp.task.${task.id}`, tool: drawOn ? tool[2] : null, item: null, color: tool[1], width: 3, dash: false, pressure: true, snap: false, palm: true,
                onChange: (json, dirty) => { if (dirty && drawOn) self.setAnn({ geo: { shapes: json.shapes, layers: json.layers } }); },
                onRelease: () => {}, handleRef: self.annHandle, fitAll: true, noRefPanel: true
              }
            };
          }
          // the map box: the geo editor (its own zoom · rotate · fit tools) — taller than the prototype's 196px sketch
          // 모범답안 비교의 방책수립 · 방책분석 · 방책비교: 답안 칸 = 왼쪽 지도 (g-map) | 오른쪽 비교 글 (g-text) — styles.css g-both
          case 'section#12': return view === 'items' && MAP_TABS.has(tab) ? { className: 'g-both' + (st.mapBig ? ' g-big' : '') } : undefined;
          case 'div#16': return { className: 'g-map' };
          case 'div#25': return { style: { height: '420px', position: 'relative', border: '1px solid #E5E8EB', borderRadius: '10px', overflow: 'hidden', background: '#E5E8EB' } };
          case 'div#26': return { style: { position: 'absolute', inset: 0 } };
          case 'div#37': return { style: { display: 'none' } }; // 시안의 지도 확대 · 축소 단추 — 숨김: 지도 편집기의 확대 도구를 쓴다
          case 'span#38': return { style: { display: 'none' } }; // 시안의 「×1.00 · 0°」 (배율 · 방위각) — 지도 편집기의 축척 표시만 남긴다 (사용자 2026-11-16 「쓸데없는 옵션」)
          // 글 위 펜: 획 층 (svg) 은 누름을 받지 않는다 (예전에는 목록을 덮어 항목을 눌러도 안 열렸다 — 사용자 2026-11-16 「방책분석은 각각 항목 왜 누르면 안 열려?」).
          //   스타일러스 (pen) 는 어디서든 그리고, 마우스는 누르는 칸 (항목 줄 · 단추) 밖에서 그린다. 손가락은 누르기 · 넘기기
          case 'div#39': return { ref: self.textBoxRef, className: 'g-text',
            onPointerDownCapture: (e) => { if (!st.ann || !st.textPenOn || e.pointerType === 'touch') return; // 글 위 펜 주석은 ⋯ 메뉴에서 켰을 때만 (늘 켜져 있어 글을 끌어 고르려다 선이 그어졌다 — 사용자 2026-11-17 「왜 막 선이 그어지지?」)
              if (e.pointerType === 'mouse' && e.target.closest('button, [role=button], a, select, input, textarea')) return; self.textPen.down(e); },
            onPointerMove: (e) => self.textPen.move(e), onPointerUp: (e) => self.textPen.up(e), onPointerCancel: (e) => self.textPen.up(e),
            style: { padding: '10px 14px 12px', display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 auto', minHeight: 0, boxSizing: 'border-box', overflowY: 'auto', /* 칸 높이 가득 (300px 고정이라 다섯 줄만 보였다) */ position: 'relative' } };
          // 항목 한 칸 (사용자 2026-11-11 「왼쪽에는 각각 뭘 입력했는지 좀 보기 좋게」 — 이름 118 · 답 · AI 180 세 칸이라 답이 200px 에 네 줄로 접혔다):
          //   윗줄 = 항목 이름 (왼쪽) · AI 판정 (오른쪽) / 아래 = 학생 답 전체 폭 · 그 밑에 모범답안 전체 폭
          case 'div#41': if (folded(lines[idx[0]])) { const l = lines[idx[0]]; return { 'data-line': idx[0], role: 'button', tabIndex: 0, 'aria-expanded': false, title: '눌러서 학생 답 · 참고 답안 보기', onClick: () => toggleLine(l[0]), onKeyDown: (e) => { if (e.key === 'Enter') toggleLine(l[0]); }, style: { display: 'grid', gridTemplateColumns: 'minmax(120px, 0.8fr) minmax(0, 2fr) auto', alignItems: 'center', columnGap: 12, minHeight: 48, padding: '0 14px', border: '1px solid #E5E8EB', borderRadius: 12, background: '#FFFFFF', cursor: 'pointer' } }; }
            return { 'data-line': idx[0], ...(isOk(lines[idx[0]] || []) ? { onClick: (e) => { if (!e.target.closest('svg')) toggleLine(lines[idx[0]][0]); }, title: '눌러서 접기' } : {}), style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', columnGap: 12, rowGap: 6, padding: '12px 14px', border: '1px solid #E5E8EB', borderRadius: 12, background: '#FFFFFF' } };
          case 'span#42': return { style: { gridColumn: 1, gridRow: 1, fontSize: 13, fontWeight: 700, color: '#2272EB', minWidth: 0 } };
          case 'span#43': { const t = lines[idx[0]]; if (folded(t)) return { style: { gridColumn: 2, gridRow: 1, fontSize: 14, color: '#4E5968', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 } }; return { style: { gridColumn: '1 / -1', gridRow: 2, fontSize: 15, lineHeight: 1.6, color: t && t[1] === NA ? '#6B7684' : '#191F28', minWidth: 0, wordBreak: 'keep-all', overflowWrap: 'anywhere' } }; }
          case 'button:작성 과정 재생': return record ? { onClick: () => loaded && self.setState({ replay: true }), disabled: !loaded } : { hidden: true }; // 작성 과정 기록을 끈 과제 (배포 설정) 는 단추 숨김
          // the 소요시간 row holds the 「AI 비교」 button too: label left, buttons right
          //   좁은 칸 (가로 두 단) 에서는 줄을 바꾼다 — 한 줄에 눌러 넣어 「작성 과정 재생」 이 세 줄로 접히고 「AI 다시 비교」 가 칸 밖으로 잘렸다 (2026-11-15 · styles.css .g-time)
          case 'div#45': return { className: 'g-time', style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 8px' } };
          // with AI 제안 lines the rubric is taller: the section scrolls inside itself (the page does not)
          case 'section:루브릭': return { className: 'g-rub' + (st.rubOpen ? ' on' : ''), ...(!ai ? {} : { style: { flex: '1', minHeight: '0', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', padding: '8px 14px 10px', display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' } }) };
          // 이름은 줄지 않는다 (flex 1 0 auto) — 한 줄에 다 못 들어가면 단추 · AI 줄이 다음 줄로 내려간다
          case 'span#46': return { style: { fontSize: '12px', fontWeight: '600', flex: '1 0 auto', whiteSpace: 'nowrap' } };
          // the AI-suggested 등급 is outlined (dashed) until the instructor picks a grade for the area
          // 등급 단추 줄 (A+ ~ F 여덟 개): 칸 폭에 맞춰 줄어든다 — 이름 · 가중치 · 답안 보기와 한 줄에 다 넣어 가로 두 단 배치에서 루브릭 칸 밖으로 나갔다
          //   (사용자 2026-11-11 「답안평가도 막 화면을 삐져나오네」) · 좁으면 다음 줄로 내려간다
          //   (사용자 2026-11-11 「왼쪽으로 쏠렸어」 — 단추 줄이 최대 360px 로 왼쪽에 몰리고 오른쪽이 비었다):
          //   윗줄 = 영역 이름 · 가중치 … 「답안 보기」 (오른쪽 끝) / 아랫줄 = 등급 여덟 칸이 칸 폭을 다 쓴다
          // 전체 평가 서랍 (사용자 2026-11-15 「팝업은 너무 복작복작」): 영역마다 한 줄 — 이름 (누르면 그 단계 답안으로) · 가중치 · 등급 여덟 칸.
          //   「답안 보기」 단추 · AI 제안 글 · 「확인」 단추는 뺐다 (AI 제안 등급은 점선 칸 — 누르면 그 등급). 아래 작은 글은 1차 · 2차 등급이 있을 때만
          case 'div#61': return { style: { display: 'flex', flexDirection: 'column', gap: 2, padding: '5px 0', borderBottom: '1px solid #F2F4F6' } };
          case 'div#62': return { style: { display: 'flex', alignItems: 'center', gap: '8px' } };
          case 'span#63': return { role: 'button', tabIndex: 0, title: '이 단계 답안 보기', onClick: rubric[idx[0]]?.jump, style: { fontSize: '14px', fontWeight: '700', width: 128, flex: 'none', cursor: 'pointer' } };
          // 영역 가중치 표: 폭을 고정해 줄마다 등급 칸이 같은 자리에 (10% · 30% 글자 폭이 달라 칸이 몇 px 씩 어긋났다)
          case 'span#64': return { style: { width: 48, boxSizing: 'border-box', textAlign: 'center', padding: '2px 0', borderRadius: 6, fontSize: 13, fontWeight: 700, background: '#DFF5EA', color: '#027648', flex: 'none' } };
          case 'div#65': return { hidden: true }; // 시안의 영역 줄의 빈 칸 (등급 칸을 오른쪽으로 미는 칸) — 숨김: 등급 칸이 남는 폭을 쓴다
          case 'div#66': return { style: { flex: '1 1 0', display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: '5px', minWidth: 0 } };
          case 'button#67': { const r = rubric[idx[0]]; const o = r?.opts?.[idx[1]]; const aiPick = r && r.aiIndex === idx[1] && effScores[idx[0]] !== idx[1];
            return { style: { width: '100%', minWidth: 0, height: '40px', padding: 0, borderRadius: '8px', fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', fontWeight: '600', ...(aiPick ? { background: '#E8F3FF', color: '#191F28', border: '2px dashed #3182F6' } : { background: o?.bg, color: o?.fg, border: `1px solid ${o?.bd}` }), ...(st.shown ? { opacity: 0.45, cursor: 'not-allowed' } : {}) }, ...(st.shown ? { disabled: true } : {}), ...(aiPick ? { title: 'AI 제안 등급' } : {}) }; }
          // the desc line carries the AI 제안 + [확인] (an element, not text) when a suggestion exists
          case 'span#68': { const r = rubric[idx[0]]; return r && r.cmpTxt ? { style: { fontSize: '12px', lineHeight: '1.3', fontWeight: 600, textAlign: 'right', color: r.cmpDiff ? '#8A1420' : C.sub } } : { style: { display: 'none' } }; }
          case 'textarea:잘한 점 · 보완할 점': return field(g.comment, (x) => change(self, { comment: x }), !loaded || !!st.shown);
          // 전체 평가 서랍의 세 묶음 (공통 지표 · 치명적 오류 · 종합 코멘트): 제목 한 줄 · 안내 한 줄 · 그 아래 칩 / 글칸 (styles.css rub-sec)
          case 'div#69': case 'div#73': return { className: 'rub-sec' };
          case 'span#70': case 'span#74': return { className: 'rub-h' };
          case 'span#71': case 'span#75': case 'span#78': return { className: 'rub-hint' };
          case 'span#84': return { style: { flex: '1', textAlign: 'right', fontSize: '12px', color: st.save === 'error' || st.msgWarn ? C.warn : C.sub }, role: 'status', children: firstNote + saveTxt };
          case 'button:답안 보기': return { style: { display: 'none' } }; // 영역 이름을 누르면 그 단계 답안
          // 학생이 본 답안 (읽기 전용) 은 저장하지 않고 다음 답안으로만 — 글도 「다음 답안」 ()
          case 'button:평가 저장 · 다음 답안': if (st.shown) return { disabled: !hasNext, onClick: () => go(pos.next) }; return {
            disabled: !canSave, title: canSave ? undefined : blockText, ...(!canSave ? { style: { height: '48px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#E5E8EB', color: '#8B95A1', fontSize: '16px', fontWeight: '700', cursor: 'not-allowed' } } : {}),
            onClick: saveNext
          };
          default:
            if (BARS.some((b) => b[0] === key)) {
              const i = BARS.findIndex((b) => b[0] === key);
              const b = bar(i);
              return { style: { flex: String(b.flex), background: BAR_BG[i], display: 'flex', alignItems: 'center', paddingLeft: '6px', overflow: 'hidden', whiteSpace: 'nowrap' }, title: `${STEP_LABEL[BARS[i][2]]} · ${b.m}분` };
            }
            return undefined;
        }
      },
      $after: (key, idx) => {
        switch (key) {
          // 지도 안 「크게 보기」 (다른 지도 칸과 같은 자리 — 펜 줄에 있던 것) · 크게 연 뒤에는 없음
          case 'div#26': return st.mapBig ? null : <MapBigButton key="big" onClick={() => self.setState({ mapBig: true })} />;
          // AI 가 짚은 치명적 오류의 근거 (칩만으로는 왜인지 모른다 · 태블릿은 마우스 올림이 없다)
          case 'div#73': return aiFatal.size ? <div key="aifatal" role="note" style={{ fontSize: 12, color: '#8A1420', lineHeight: 1.5, padding: '2px 0 4px' }}>{[...aiFatal].map(([n, t]) => <div key={n}>AI 근거 · {n}: {t}</div>)}</div> : null;
          case 'div#3': { // 머리줄: 제목 · 답안 넘기기 (‹ 답안 A-002 · 완료 · 1/21 ▾ › — 가운데를 누르면 답안 고르기) · 답안 채점 · 닫기
            const nb = { width: 44, height: 44, borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: 18, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' };
            const off = !loaded || pos.total < 2;
            return [<FrameTitle key="title" title="답안 평가" task={task} />,
              <div key="nav" role="group" aria-label="답안 이동" style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                <button type="button" aria-label="이전 답안" disabled={off} onClick={() => go(pos.prev)} style={{ ...nb, opacity: off ? 0.4 : 1 }}>‹</button>
                <button type="button" className="hdr-btn" title="답안 고르기" disabled={!loaded} onClick={() => self.setState({ pick: true })} style={{ height: 44, padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'inherit', fontSize: 15, color: '#191F28', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <b title={blind && loaded ? '블라인드 채점 · 학생 이름 숨김' : undefined}>{!loaded ? (st.err ? '답안 없음' : '불러오는 중…') : blind || !sub.student?.name ? `답안 ${sub.code || '—'}` : sub.student.name}</b>
                  {loaded && !blind && sub.student?.name && <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, color: '#4E5968' }}>{sub.code}</span>}
                  {loaded && <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: cc[0], color: cc[1] }}>{status || '—'}</span>}
                  {loaded && <span style={{ fontSize: 12, color: '#4E5968' }}>{pos.index < 0 ? '제출 전' : `${pos.index + 1} / ${pos.total}`}</span>}
                  <span aria-hidden="true" style={{ fontSize: 12, color: '#6B7684' }}>▾</span>
                </button>
                <button type="button" aria-label="다음 답안" disabled={off} onClick={() => go(pos.next)} style={{ ...nb, opacity: off ? 0.4 : 1 }}>›</button>
              </div>,
              <HomeLink key="home" to={`/i/${task.id}/InstQueue${sub.id ? `?sub=${sub.id}` : ''}`} up="답안 목록" /> /* 앱 주소 (/i/…) 그대로 — appUrl 을 붙이면 /inst/inst/… 로 404 였다 */];
          }
          // 루브릭 머리 아래 한 줄: 2차 채점 안내 · 1차 · 2차 비교 (둘 다 마친 뒤) · 차이가 크면 협의 필요 (막지 않음 — 1차 채점관이 보고 고친다 · 학생 점수는 1차)
          case 'div#54': {
            if (!loaded) return null;
            const box = (bg, fg, children) => <div key="cmp" role="note" style={{ fontSize: 13, lineHeight: 1.5, padding: '8px 12px', borderRadius: 10, background: bg, color: fg }}>{children}</div>;
            if (cmp) return box(cmp.review ? '#FFEEEE' : '#F2F4F6', cmp.review ? '#8A1420' : '#333D4B', <>
              <b>1차 {cmp.first.total}점 {cmp.first.grade}</b> · <b>2차 {cmp.second.total}점 {cmp.second.grade}</b> · 영역 등급 {cmp.same}/{cmp.compared} 같음 · 차이 {cmp.gap}점
              {cmp.review && <><br /><b>협의 필요</b> {cmp.passDiff ? '최종 등급이 B- 경계에서 갈림' : `총점 차이 ${SECOND_GAP}점 이상`}, 학생 점수는 1차 기준</>}
            </>);
            if (second) return box('#E8F3FF', '#194AA6', <><b>2차 채점</b> 1차 등급은 저장 후 표시</>);
            if (g.secondReq || sub.sample) { const who = (st.insts || []).find((u) => u.id === g.secondTo)?.name; return box(g.secondTo ? '#F2F4F6' : '#FFF3E0', g.secondTo ? '#333D4B' : '#C24700', <>{sub.sample ? '2차 채점 표본' : '2차 채점 요청'}, {g.secondTo ? <>{who || '맡긴 교관'} 2차 채점 대기</> : <b>2차 교관을 고르세요 (맨 위 띠)</b>}</>); }
            return null;
          }
          // 7단계: 학생이 제출한 작전명령을 학생 「전체 미리보기」 와 같은 모양으로 (본문 · 부록 투명도 그림 · 전투편성표) — 교관 2026-10-30 「교관이 확인하게 만들어」
          // 루브릭 매트릭스의 이 영역 줄 (등급 수준 A · B · C · D·F — 교관이 루브릭에 쓴 것만) 을 답안 위에
          //   기본은 접힘 — 펼쳐 둔 수준 4칸이 학생 답안을 아래로 밀었다 (사용자 2026-11-11 「학생 답안 안 보고 평가 가능해???」). 한 줄 「루브릭 수준 보기 ▾」 로 연다
          // 학생 원본 보기: 지금 단계의 학생 화면 그대로 (읽기 전용 · /v/…) — 단계 탭 줄 오른쪽 끝 (답안 칸 안에 두었더니 교관 주석 판이 덮어 눌리지 않았다)
          // 왼쪽 칸 보기 (사용자 2026-11-11 「그냥 입력한대로 그대로 나오게」): 입력 화면 (기본 · 학생이 쓴 화면 그대로) | 항목 · AI 비교 (모범답안 · AI 판정 · 펜 주석)
          // 단계 탭 줄 오른쪽: 보기 방식 (입력 화면 | 항목 · AI 비교) · 작성 과정 재생 (총 소요 분) · AI 비교 · 크게 (학생 화면 전체로 — 닫으면 여기로)
          case 'span#15': {
            const tb = { height: 36, padding: '0 10px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' };
            return (
              <div key="tools" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 0', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {/* 보기 묶음 (AI 평가 | 학생 답안 | 모범답안) 은 뺐다 — AI 평가에 학생 글 · 모범답안 · 지도가 다 있어 겹쳤다. 원본 화면은 「⋯」 (사용자 2026-11-16 「봐야 할까?」 → 「ㅇㅇ」) */}
                {/* 덜 쓰는 것은 「⋯」 안에 (사용자 2026-11-15 「답안평가 화면이 너무 복잡하다」) */}
                <span style={{ position: 'relative', flex: 'none' }}>
                  <button type="button" aria-label="더보기" aria-expanded={!!st.more} disabled={!loaded} onClick={() => self.setState({ more: !st.more })} style={{ ...tb, width: 40, padding: 0, fontSize: 18, fontWeight: 700 }}>⋯</button>
                  {st.more && <>
                    <div onClick={() => self.setState({ more: false })} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
                    {/* 「⋯」 (사용자 2026-11-16 「… 버튼 내에도 정리 좀」): 보기 둘 · 줄 하나 · 작업 둘 — 설명은 한 줄 · 「크게 보기」 (학생 화면 그대로와 같은 화면을 새 창으로) 는 뺐다 */}
                    <div role="menu" style={{ position: 'absolute', right: 0, top: 42, zIndex: 41, width: 280, padding: 6, borderRadius: 12, background: '#FFFFFF', border: '1px solid #E5E8EB', boxShadow: '0 8px 24px rgba(0,0,0,0.16)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {[
                        ['학생 화면 그대로 보기', '', () => self.setState({ view: 'input', asisWho: 'stu' })],
                        st.key?.id && ['모범답안 화면 보기', '', () => self.setState({ view: 'input', asisWho: 'key' })],
                        [st.textPenOn ? '글 위 펜 주석 끄기' : '글 위 펜 주석 켜기', st.textPenOn ? '지금 켜짐 · 답안 글 위를 끌면 선이 그려집니다' : '답안 글 위에 펜으로 표시', () => self.setState({ textPenOn: !st.textPenOn })],
                        '-',
                        record && ['작성 과정 재생', totalMin ? `총 ${totalMin}분` : '', () => self.setState({ replay: true })],
                        !second && [st.aiBusy ? 'AI 평가 중…' : ai ? 'AI 다시 평가' : 'AI 평가', ai ? (ai.model === 'seed' ? '표본 데이터 (실제 AI 결과 아님)' : `${hhmm(ai.at)} 평가${aiOld ? ' · 이전 방식 판정' : ''}`) : aiJobText, st.aiBusy || d.aiJob?.state === 'running' || st.shown ? null : runAi]
                      ].filter(Boolean).filter((x, i, a) => x !== '-' || i < a.length - 1).map((x, i) => x === '-' ? <div key={'sep' + i} style={{ height: 1, background: '#F2F4F6', margin: '4px 6px' }} /> : (
                        <button key={x[0]} type="button" role="menuitem" disabled={!x[2]} onClick={() => { self.setState({ more: false }); x[2] && x[2](); }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, minHeight: 52, padding: '8px 12px', border: 'none', borderRadius: 8, background: 'transparent', fontFamily: 'inherit', cursor: x[2] ? 'pointer' : 'default', textAlign: 'left', opacity: x[2] ? 1 : 0.5 }} className="hdr-item">
                          <span style={{ fontSize: 15, fontWeight: 600, color: C.ink }}>{x[0]}</span>{x[1] && <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{x[1]}</span>}
                        </button>
                      ))}
                    </div>
                  </>}
                </span>
              </div>
            );
          }
          // 답안 아래 한 줄: 지금 보는 단계의 루브릭 영역 — 등급 여덟 칸 · AI 제안 (확인) · 총점 · 「전체 평가」 (루브릭 서랍)
          case 'div#44': {
            const R = rubric[tab];
            if (!R) return null;
            return (
              <div key="dock" className="g-dock" style={{ flex: 'none', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px', padding: '10px 14px', borderTop: '1px solid #E5E8EB', background: '#FFFFFF' }}>
                {/* 알림 (미채점 영역 · AI 비교 결과 · 저장 실패) 은 등급 줄 위 한 줄 전체 — 평소 저장 상태 (「평가 저장됨 20:06」) 는 머리줄 (좁은 칸에서 「평가 저…」 로 잘렸다) */}
                {loaded && (st.msg || st.save === 'error') && <div role="status" style={{ flex: '1 1 100%', fontSize: 13, lineHeight: 1.45, color: st.save === 'error' || st.msgWarn ? C.warn : C.sub }}>{firstNote + saveTxt}</div>}
                <span style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }} title={false ? '5 · 6단계는 한 영역으로 채점합니다 — 등급 하나' : undefined}><b style={{ fontSize: 15 }}>{false ? curStep.name : R.name}</b>{false && <span style={{ fontSize: 12, color: C.sub }}>5·6 공통</span>}<span style={{ padding: '1px 7px', borderRadius: 6, background: '#DFF5EA', color: '#027648', fontSize: 12, fontWeight: 700 }}>{R.w}%</span></span>
                <div role="group" aria-label={`${R.name} 등급`} style={{ flex: 'none', display: 'grid', gridTemplateColumns: 'repeat(8, 42px)', gap: 4, ...(st.shown ? { opacity: 0.45 } : {}) }}>
                  {R.opts.map((o, gi) => { const aiPick = R.aiIndex === gi && effScores[tab] !== gi;
                    return <button key={gi} type="button" aria-label={o.aria} aria-pressed={effScores[tab] === gi} onClick={o.pick} disabled={!!st.shown} title={aiPick ? 'AI 제안 등급 — 누르면 이 등급으로' : undefined} style={{ position: 'relative', height: 44, padding: 0, borderRadius: 8, fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, fontWeight: 600, cursor: st.shown ? 'not-allowed' : 'pointer', ...(aiPick ? { background: '#E8F3FF', color: '#191F28', border: '2px dashed #3182F6' } : { background: o.bg, color: o.fg, border: `1px solid ${o.bd}` }) }}>{o.v}
                      {R.aiIndex === gi && <span aria-hidden="true" style={{ position: 'absolute', top: -7, right: -4, padding: '0 4px', borderRadius: 6, background: '#3182F6', color: '#FFFFFF', fontFamily: 'inherit', fontSize: 9, fontWeight: 700, lineHeight: '14px' }}>AI</span>}</button>; })}
                </div>
                <span style={{ flex: 'none', display: 'inline-flex', alignItems: 'baseline', gap: 8, marginLeft: 'auto' }}>
                  {/* 저장 전 · AI 제안 등급이 섞인 합계는 회색 「AI 제안대로면」 (사용자 2026-11-16 「답안 평가 중에 왜 이미 점수가 나오는 겨」 → 「ㅇㅇ」) */}
                  {(() => { const guess = !g.done && areas.some((_, i) => !okG(g.scores[i]) && aiDef(i) != null);
                    return <>
                      {/* 학생 평가 결과와 같은 점수 한 줄 (ScoreLine) */}
                      <span title={`채점 ${res.done}/${areas.length}`} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
                        {guess && <span style={{ fontSize: 12, color: '#8B95A1' }}>AI 예상</span>}
                        {res.done ? <ScoreLine total={res.total} grade={res.grade + (res.capped ? '(상한)' : '')} pass={pass} size={24} dim={guess} /> : <span style={{ fontSize: 15, color: C.sub }}>미채점</span>}
                        {res.done > 0 && res.done < areas.length && <span style={{ fontSize: 12, color: C.sub }}>채점 {res.done}/{areas.length}</span>}
                      </span>
                    </>; })()}
                </span>
                <button type="button" aria-expanded={!!st.rubOpen} onClick={() => self.setState({ rubOpen: true })} style={{ flex: 'none', height: 44, padding: '0 14px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: cmp?.review ? '#8A1420' : '#333D4B', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{cmp?.review ? '협의 필요' : '전체 평가'}{!cmp?.review && (cand || sec) ? <span aria-label={[cand && '학습자료 후보', sec && '2차 채점 요청'].filter(Boolean).join(' · ')} title={[cand && '학습자료 후보', sec && '2차 채점 요청'].filter(Boolean).join(' · ')} style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#3182F6', marginLeft: 6, verticalAlign: 'middle' }} /> : null}</button>
                {prevStep && <button type="button" onClick={() => self.setState({ tab: prevStep.area, scr6: prevStep.scr6 })} title={prevStep.name + '(으)로'} style={{ flex: 'none', height: 44, padding: '0 14px', borderRadius: 10, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>이전 단계</button>}
                {nextStep && <button type="button" onClick={() => self.setState({ tab: nextStep.area, scr6: nextStep.scr6 })} title={nextStep.name + '(으)로 · 등급은 자동 저장'} style={{ flex: 'none', height: 44, padding: '0 16px', borderRadius: 10, border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>다음 단계</button>}
                {/* 마지막 단계: 「다음 단계」 자리에 평가 저장 · 다음 답안 (사용자 2026-11-19 「왜 마지막 7단계에서 이전 버튼만 있지」 — 서랍 안에만 있었다) */}
                {/* 막힌 까닭은 단추 바로 위 작은 글로 — 옆에 두면 7단계 등급 줄에서 단추가 다음 줄로 밀렸다 (감사 2026-11-23 B7) */}
                {!nextStep && <span style={{ position: 'relative', flex: 'none', display: 'inline-flex' }}>{!canSave && blockText && <span role="note" style={{ position: 'absolute', right: 0, bottom: 'calc(100% + 6px)', padding: '3px 8px', borderRadius: 6, background: '#FFF3E0', fontSize: 12, fontWeight: 600, color: '#C24700', lineHeight: 1.35, whiteSpace: 'nowrap', maxWidth: 560, overflow: 'hidden', textOverflow: 'ellipsis' }}>{blockText}</span>}<button type="button" onClick={saveNext} disabled={!canSave} title={canSave ? firstNote + saveTxt : blockText} style={{ flex: 'none', height: 44, padding: '0 16px', borderRadius: 10, border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', ...(canSave ? {} : { background: '#E5E8EB', color: '#8B95A1', cursor: 'not-allowed' }) }}>{saveLabel}</button></span>}
              </div>
            );
          }
          case 'label#77': { // 서랍 아래 꼬리줄 (서랍을 내려도 늘 보임): 평가 저장 · 다음 답안 — 학습자료 후보 · 2차 채점 요청은 맨 위 요약 띠 — 사용자 2026-11-16 「하단은 현재 탭에 대한 평가… 왜 다른 답안지로 넘어가는 버튼이」
            if (!loaded) return null;
            return <div key="cks" style={{ position: 'sticky', bottom: -10, zIndex: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '4px -14px -10px', padding: '10px 14px', background: '#FFFFFF', borderTop: '1px solid #E5E8EB' }}>
              <span style={{ marginLeft: 'auto' }} />{!canSave && blockText && <span role="note" style={{ fontSize: 12, fontWeight: 600, color: '#C24700', lineHeight: 1.35, maxWidth: 260 }}>{blockText}</span>}<button type="button" onClick={saveNext} disabled={!canSave} title={canSave ? firstNote + saveTxt : blockText} style={{ height: 48, padding: '0 20px', borderRadius: 10, border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: 16, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', ...(canSave ? {} : { background: '#E5E8EB', color: '#8B95A1', cursor: 'not-allowed' }) }}>{st.shown ? saveLabel : st.save === 'saving' || st.save === 'pending' ? '저장 중…' : saveLabel}</button></div>;
          }
          // 루브릭 서랍: 바깥을 누르면 닫힘 · 머리 오른쪽 「닫기」
          case 'section:루브릭': return st.rubOpen ? <div key="rubscrim" onClick={() => self.setState({ rubOpen: false })} style={{ position: 'fixed', inset: 0, zIndex: 69, background: 'rgba(25,31,40,0.35)' }} /> : null;
          case 'span#57': return <span key="cnt" style={{ fontSize: 12, color: '#4E5968' }}>채점 {res.done}/{areas.length}</span>;
          case 'span#60': return <button key="rubx" type="button" className="g-rub-x" aria-label="루브릭 닫기" onClick={() => self.setState({ rubOpen: false })} style={{ height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>✕ 닫기</button>;
          case 'div#13': return [
          ...(view === 'items' ? headRow() : []),
          // 입력 화면: 지금 단계의 학생 화면 (읽기 전용 · /v/…?embed=1) 을 칸 안에 — 단계 탭을 바꾸면 그 단계 화면
          view === 'input' && loaded ? (
            <div key="asisbar" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 14px', background: '#F2F4F6', borderRadius: 12, fontSize: 14, color: '#4E5968' }}>
              <b style={{ color: '#191F28' }}>{asisKey ? '모범답안 화면' : '학생 화면 그대로'}</b>
              <span style={{ flex: 1 }}>읽기 전용</span>
              {<button type="button" onClick={() => self.setState({ view: 'items', asisWho: 'stu' })} style={{ height: 40, padding: '0 14px', border: 'none', borderRadius: 10, background: '#FFFFFF', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{ai ? 'AI 평가로 돌아가기' : '채점 화면으로 돌아가기'}</button>}
            </div>
          ) : null,
          view === 'input' ? (
            loaded ? <iframe key={`v${asisId}.${curStep.screen}`} title={asisKey ? '모범답안 — 학생 화면과 같은 모양' : '학생 답안 — 입력한 화면 그대로'} className="g-asis" src={appUrl(`/v/${task.id}/${asisId}/${curStep.screen}?embed=1`)} style={{ flex: '1 1 auto', width: '100%', minHeight: 0, border: 'none', display: 'block', background: '#F9FAFB' }} />
              : <div key="vload" style={{ padding: 24, color: C.sub, fontSize: 14 }}>{st.err ? '답안 없음' : '불러오는 중…'}</div>
          ) : null];
          case 'span#40': return [
            // 확인할 항목이 없으면 「일치」 머리를 바로 여기에
            loaded && ai && !chkLines.length && okLines.length ? okHead : null,
            tab === areas.length - 1 && loaded ? <button key="ordview" type="button" onClick={() => self.setState({ ordView: true })} style={{ height: 44, padding: '0 16px', borderRadius: 10, border: 'none', background: C.green, color: '#FFFFFF', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', alignSelf: 'flex-start', marginTop: 6 }}>작전명령 보기</button> : null
          ];
          case 'button:작성 과정 재생':
            // 「AI 비교」 next to 작성 과정 재생 (the row is shown with the map and with the text) + the stored result's counts
            return (
              <Fragment>
                {!st.aiBusy && !ai && aiJobText && <span role="status" style={{ fontSize: 12, color: C.sub, flex: 'none', whiteSpace: 'nowrap' }} title={d.aiJob?.error || ''}>{aiJobText}</span>}
                {ai && !st.aiBusy && (
                  <span role="status" style={{ fontSize: 12, color: C.sub, flex: 'none', whiteSpace: 'nowrap' }} title={`AI 평가 ${hhmm(ai.at)} · ${ai.model || ''}${aiOld ? ' · 이전 방식의 판정입니다 (기본 등급으로 쓰지 않음). 「AI 다시 평가」 를 누르면 지금의 채점 기준 · 문제지에 비추어 다시 판정합니다' : ' · AI 판정은 다시 평가하면 항목 한둘이 달라질 수 있습니다'}`}>
                    AI {hhmm(ai.at)} · {VERDICTS.map((v) => <span key={v} style={{ color: VERDICT[v][1], fontWeight: 600 }}>{v} {aiCount(v)} </span>)}{aiOld ? <span>· 이전 방식 판정</span> : null}
                  </span>
                )}
                {/* 학생이 본 답안은 AI 다시 비교도 막는다 — 읽기 전용 규칙과 같게 (재검수 2026-11-20 · 서버 grading/ai.js 도 409) */}
                {/* AI 비교는 출제 교관 (1차) 만 — 2차 교관은 독립 채점 (감사 2026-11-23 A2 · 서버도 404) */}
                {!second && <button onClick={runAi} disabled={!loaded || st.aiBusy || d.aiJob?.state === 'running' || !!st.shown} aria-busy={st.aiBusy} title={st.shown ? '결과를 공개한 답안 — 다시 평가하지 않습니다' : '채점 기준 · 문제지에 비추어 항목별로 타당한지 판정하고 등급 제안을 받습니다 (모범답안은 참고 답안으로만 씁니다)'} style={{ ...aiBtn, opacity: !loaded || st.shown ? 0.45 : 1, ...(st.shown ? { cursor: 'not-allowed' } : {}) }}>
                  {st.aiBusy ? 'AI 평가 중…' : ai ? 'AI 다시 평가' : 'AI 평가'}
                </button>}
              </Fragment>
            );
          case 'span#43': {
            const l = lines[idx[0]];
            const a = l && aiOf(l[0]);
            if (!a) return null;
            const cc = VERDICT[a.verdict] || VERDICT['부분 충족'];
            if (folded(l)) return <span style={{ gridColumn: 3, gridRow: 1, display: 'flex', alignItems: 'center', gap: 8 }}><span style={TAG(cc[0], cc[1])}>충족</span><span aria-hidden="true" style={{ color: '#8B95A1', fontSize: 16 }}>›</span></span>;
            return (
              <span style={{ gridColumn: 2, gridRow: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minWidth: 0 }} aria-label={`AI 판정 ${a.verdict}`}>
                {a.note && <span style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }} title={a.note}>{a.note}</span>}
                <span style={TAG(cc[0], cc[1])}>AI {a.verdict}</span>
                {(() => { const x = (g.itemNotes || {})[`${tab}|${l[0]}`]; return x?.v ? <span title="교관 판정 (AI 판정 이견 · 학생 비공개)" style={TAG('#F2F4F6', '#333D4B')}>교관 {verdictNew(x.v) || x.v}</span> : null; })()}
              </span>
            );
          }
          case 'span#10': return <span key="pickhint" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: '#4E5968', whiteSpace: 'nowrap' }}>답안 고르기<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></span>;
          case 'section:답안 이동': return st.pick ? <AnswerPicker key="picker" taskId={task.id} curId={sub.id} blind={blind} onPick={(id) => { self.setState({ pick: false }); go(id); }} onClose={() => self.setState({ pick: false })} onList={() => ctx.nav('InstQueue')} /> : null;
          case 'span#11':
            return <span style={{ fontSize: '12px', color: '#4E5968' }}>{!loaded ? '— / —' : pos.index < 0 ? `— / ${pos.total} · 제출 전` : `${pos.index + 1} / ${pos.total} · 제출 ${hhmm(sub.submittedAt)}`}</span>;
          case 'div#36': return null; // 「주석 n개 · 교관 레이어 별도 저장 · 펜」 줄은 뺐다 (사용자 2026-11-16 「주석 0개 … 교관 레이어 별도 저장..?」)
          case 'span#21': {
            // 지도 위 한 줄: 방책 (규칙 ①) · 겹쳐 보기 ▾ (규칙 ② 층 · 교관 주석 확인란 — 두 줄로 나눠 짧게, 사용자 2026-11-16 「드롭다운이 너무 길다」) … 펜 (규칙 ① 색 점 넷 — 누르고 있으면 이름)
            const layOn = (k) => vis[k] !== false;
            const nOn = LAY.filter(([k]) => layOn(k)).length + (st.ann ? 1 : 0);
            const ck = (on, label, f) => <button key={label} type="button" role="menuitemcheckbox" aria-checked={on} onClick={f} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 44, padding: '0 12px', border: 'none', borderRadius: 8, background: 'transparent', fontSize: 14, fontFamily: 'inherit', color: '#191F28', cursor: 'pointer', textAlign: 'left' }}>
              <span aria-hidden="true" style={{ flex: 'none', width: 20, height: 20, borderRadius: 5, border: '2px solid #3182F6', background: on ? '#3182F6' : '#FFFFFF', boxSizing: 'border-box', color: '#FFFFFF', fontSize: 13, lineHeight: '16px', textAlign: 'center' }}>{on ? '✓' : ''}</span>{label}</button>;
            return [
              <span key="coaseg" role="group" aria-label="지도 방책" style={{ ...SEG, order: -1 }}>
                {(mapKey ? [keyCoa] : coas).map((k) => { const on = mapKey || k === coa; return <button key={k} type="button" aria-pressed={on} onClick={() => !mapKey && self.setState({ coa: k })} style={segBtn(on)}>{mapKey ? `참고 답안 방책 ${k}` : `방책 ${k}`}</button>; })}
              </span>,
              <span key="lay" style={{ order: -1, position: 'relative', flex: 'none' }}>
                <button type="button" aria-haspopup="menu" aria-expanded={!!st.layOpen} onClick={() => self.setState({ layOpen: !st.layOpen })} style={SEC}>겹쳐 보기 {nOn} / {LAY.length + 1} ▾</button>
                {st.layOpen && <>
                  <div aria-hidden="true" onClick={() => self.setState({ layOpen: false })} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
                  <div role="menu" aria-label="겹쳐 보기" style={{ position: 'absolute', top: 44, left: 0, zIndex: 41, width: 320, padding: 6, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 2, background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
                    {LAY.map(([k, name]) => ck(layOn(k), name, () => self.setState({ vis: { ...vis, [k]: !layOn(k) } })))}
                    <div style={{ gridColumn: '1 / -1', height: 1, background: '#F2F4F6', margin: '4px 6px' }} />
                    {ck(!!st.ann, '교관 주석', () => self.setState({ ann: !st.ann }))}
                  </div>
                </>}
              </span>,
              // 크게 보기 = 화면 전체를 덮는 창 · 교관 펜은 여기서만 (styles.css g-big) — 닫기는 오른쪽 끝
              st.mapBig && <b key="bigt" style={{ order: -2, fontSize: 20, fontWeight: 700, whiteSpace: 'nowrap', marginRight: 8 }}>답안 {sub.code} · 방책 지도</b>,
              <span key="coasp" aria-hidden="true" style={{ order: -1, flex: 1 }} />,
              st.mapBig && <span key="pens" role="group" aria-label="교관 펜" style={SEG}>
                {TOOLS.map(([name, dot], i) => { const on = (st.tool || 0) === i; return <button key={name} type="button" aria-pressed={on} aria-label={name} title={name} onClick={() => self.setState({ tool: i })} style={{ ...segBtn(on), padding: '0 10px', gap: 6, justifyContent: 'center' }}><span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: '50%', background: dot, flex: 'none' }} />{name}</button>; })}
              </span>,
              st.mapBig && <BigClose key="bigx" onClick={() => self.setState({ mapBig: false })} />
            ];
          }
          case 'div#41': {
            if (loaded && ai && chkLines.length && okLines.length && idx[0] === chkLines.length - 1 && idx[0] !== lines.length - 1) return okHead;
            if (!loaded || idx[0] !== lines.length - 1) return null;
            const strokes = shownText; // 항목 칸 자리로 옮긴 획 (위 shownText)
            return (
              <svg ref={self.textPen.ref} width="100%" height={st.textH || 300} aria-label="교관 주석 (답안 위 필기)"
                style={{ position: 'absolute', left: 0, top: 0, display: st.ann ? 'block' : 'none', pointerEvents: 'none', overflow: 'visible' }}>
                {strokes.map((x, i) => <StrokeShape key={i} s={x} i={i} />)}
                {st.tdraft && <StrokeShape s={st.tdraft} />}
              </svg>
            );
          }
          case 'div#1':
            if (st.ordView && d) return (
              <div role="dialog" aria-modal="true" aria-label="작전명령" style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(25,31,40,0.55)', display: 'flex', padding: 12 }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 16, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px 0 18px', height: 56, borderBottom: `1px solid ${C.line}` }}><b style={{ flex: 1, fontSize: 17 }}>작전명령 학생 제출본</b><button aria-label="닫기" type="button" onClick={() => self.setState({ ordView: false })} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.line}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button></div>
                  <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 18px' }}><OrderPreviewBody task={ctx.task} sub={sub} def={def} /></div>
                </div>
              </div>
            );
            return st.replay && d ? <Replay sub={sub} def={def} coa0={coa} onClose={() => self.setState({ replay: false })} /> : null;
          default: return null;
        }
      }
    };
  }, (self) => {
    const toolOf = () => (self.state.ann && self.state.d ? (TOOLS[self.state.tool] || TOOLS[0])[2] : 'none');
    const setAnn = (patch) => change(self, { annotations: renumber({ ...(self.state.g?.annotations || {}), ...patch }) });
    self.setAnn = setAnn;
    self.annHandle = { current: null };
    self.textPen = createPen({
      get: () => ({ tool: toolOf(), color: (TOOLS[self.state.tool] || TOOLS[0])[1], width: 2.5, pressure: true }),
      // 엔진은 목록 상자 좌표로 일한다 — 보이는 획 (self.textShown) 을 주고, 바뀐 목록은 항목 기준 좌표로 되돌려 저장 (새 획 = 첫 점이 놓인 항목, 없으면 가장 가까운 항목)
      strokes: () => self.textShown || [],
      onChange: (next) => {
        const { rects = [], labels = [], stored = [], tab: t } = self.textCtx || {};
        const kept = new Set((self.textShown || []).map((x) => x._src));
        const hidden = stored.filter((x) => !kept.has(x)); // 지금 목록에 안 보이는 획은 그대로 둔다
        const back = next.map((x) => {
          if (x._src) return x._src;
          const [fx, fy] = x.pts?.[0] || [0, 0];
          let bi = -1, bd = Infinity;
          rects.forEach((r, i) => { const dy = fy < r[1] ? r[1] - fy : fy > r[1] + r[3] ? fy - (r[1] + r[3]) : 0; if (dy < bd) { bd = dy; bi = i; } });
          const r = rects[bi];
          if (!r) return x; // 항목 자리를 아직 못 쟀으면 상자 좌표 그대로 (예전 방식)
          return { ...x, pts: x.pts.map(([px, py, ...rest]) => [px - r[0], py - r[1], ...rest]), it: labels[bi], bw: r[2] };
        });
        setAnn({ text: { ...(self.state.g?.annotations?.text || {}), [t]: [...hidden, ...back] } });
      },
      onDraft: (x) => self.setState({ tdraft: x })
    });
    self.textBoxRef = (el) => { self.textBox = el; };
    return { d: null, err: null, g: null, kind: 'first', coa: '1', draft: null, tdraft: null, replay: false, save: '', savedAt: null, msg: '', msgWarn: false, textH: 300, statusLabel: '', tab: 0 /* 답안을 열면 1단계부터 (첫 커밋의 시안 값 1 이 남아 임무분석부터 열렸다 — 사용자 2026-11-16) */, aiBusy: false };
  });

  class InstructorScreen extends Base {
    componentDidMount() {
      if (super.componentDidMount) super.componentDidMount();
      this.dead = false; // (StrictMode mounts the same instance twice)
      // a change still waiting for the debounce is sent when leaving (keepalive survives a page unload)
      this.onUnload = () => {
        if (!this.timer || !this.state.d) return;
        clearTimeout(this.timer); this.timer = null;
        const st = this.state;
        fetch(`/api/submissions/${st.d.submission.id}/grade`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getToken() }, body: JSON.stringify({ kind: st.kind, ...st.g }) })
          .then((r) => { if (r.ok) writeJSON(backupKey(st.d.submission.id, st.kind), null); }).catch(() => {});
      };
      window.addEventListener('beforeunload', this.onUnload);
      // 자동 AI 채점이 끝나면 쓰던 채점은 그대로 두고 AI 결과만 받아 온다
      this.onLive = async (e) => {
        const x = e.detail, sid = this.state.d?.submission?.id;
        if (x?.type !== 'ai' || !sid || String(x.submissionId) !== String(sid)) return;
        const r = await api.get(`/submissions/${sid}`).catch(() => null);
        if (r && !this.dead) this.setState((s) => ({ d: { ...s.d, aiJob: r.aiJob, grade: s.d.grade ? { ...s.d.grade, ai: r.grade?.ai } : r.grade } }));
      };
      window.addEventListener('mdmp:change', this.onLive);
      this.onResize = () => this.measure(); // 화면 폭이 바뀌면 항목 칸 자리를 다시 잰다 (글 위 펜 주석)
      window.addEventListener('resize', this.onResize);
      // Esc 로 「⋯」 메뉴를 닫는다 (감사 2026-11-23 B7 — 바깥을 눌러야만 닫혔다)
      this.onKey = (e) => { if (e.key === 'Escape' && this.state.more) this.setState({ more: false }); };
      window.addEventListener('keydown', this.onKey);
      if (this.context && this.context.role === 'instructor') load(this);
      this.measure();
    }
    componentDidUpdate() { this.measure(); }
    componentWillUnmount() {
      this.dead = true;
      window.removeEventListener('beforeunload', this.onUnload);
      window.removeEventListener('mdmp:change', this.onLive);
      window.removeEventListener('resize', this.onResize);
      window.removeEventListener('keydown', this.onKey);
      if (this.timer) this.onUnload();
    }
    // the text annotation layer covers the whole answer (scrolls with it)
    measure() {
      const box = this.textBox;
      if (!box) return;
      const items = box.querySelectorAll(':scope > div');
      const last = items[items.length - 1];
      const h = Math.max(box.clientHeight, last ? last.offsetTop + last.offsetHeight + 12 : 0);
      if (Math.abs(h - (this.state.textH || 0)) > 1) this.setState({ textH: h });
      // 항목 칸마다 자리 [왼쪽, 위, 폭, 높이] — 글 위 펜 주석을 항목 기준으로 그리고 저장하는 데 쓴다
      const rects = [...box.querySelectorAll('[data-line]')].map((e) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]);
      if (JSON.stringify(rects) !== JSON.stringify(this.state.textRects || [])) this.setState({ textRects: rects });
    }
  }
  InstructorScreen.displayName = def ? 'DefInstructorScreen' : 'InstructorScreen';
  return InstructorScreen;
}

register('Instructor', instructorOf(GenInstructor, false));
register('DefInstructor', instructorOf(GenDefInstructor, true));
