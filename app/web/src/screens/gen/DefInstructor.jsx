// GENERATED from DefInstructor.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefInstructor extends DCLogic {
  constructor(props) { super(props); this.state = { stu: 2, tab: 1, scores: {}, tags: {}, common: {}, vis: { enemy: true, friendly: true, intel: true, fire: true, obstacle: true, sustain: false, c2: false }, ann: true, tool: 0, zoom: 1, rot: 0, cand: false, sec: false }; }
  renderVals() {
    const st = this.state;
    const TABS = ['1 계획·명령수령', '2 임무분석', '3 방책수립', '4 방책분석', '5~6 비교·승인', '7 명령완성'];
    const L = {"0": [["지휘관 최초 계획지침", "(1단계 입력 내용이 표시됩니다)"], ["최초 시간사용계획", "(1/3 · 2/3 규칙 적용 여부)"], ["준비명령", "(수령한 준비명령 사항)"]], "1": [["재기술 임무", "대대는 D일 18:00까지 사주방어진지를 편성하여 접근로 A·B를 차단함으로써 사단 우측방을 보호한다."], ["필수과업", "접근로 A 차단 · FEBA 유지"], ["묵시과업", "(미기재)"], ["제한사항", "진지 편성 시한 · 예비 1개 중대 유지"], ["가정 · 위험", "적 기계화 접근 가정 — 근거 약함"]], "3": [["사건 1", "적 접근 → 전초선 접촉 → 경계부대 철수 시기"], ["사건 2", "EA 1 · 저지사격 · 장애물 지연 → 적 개척 시도"], ["사건 3", "FEBA · 주전투지역 교전 → 역습 결심 시점"], ["동시통합", "6개 기능 × 4개 국면 중 19/24칸 작성"]], "4": [["방책 1", "합계 16 · 접근로 A 중점 전방 방어"], ["방책 2", "합계 14 · 종심 방어 · 역습 중시"], ["방책 3", "합계 11 · 반사면 방어"], ["건의 근거", "\"종심이 깊고 역습이 용이하다\" — 근거 수치 부족"]], "5": [["2. 임무", "재기술 임무와 동일 (연결됨)"], ["3.가 작전개념", "경계 1중대 · 주전투 2중대 · 예비 3중대(역습)"], ["지휘관 의도", "목적·핵심과업 기재 / 최종상태 미기재"], ["(1) 경계 · 주전투지역", "전초선·FEBA 기술 · 철수 기준 미기재"], ["(2) 예비 · 역습", "역습 축선 기재 · 조건·시기 미기재"]]};
    const S = [["학생 01", "D-011", "11:38", "96", "완료"], ["학생 02", "D-029", "11:49", "108", "완료"], ["학생 03", "D-006", "12:01", "90", "채점 중"], ["학생 04", "D-020", "12:09", "115", "미채점"], ["학생 05", "D-037", "12:15", "82", "2차 필요"], ["학생 06", "D-014", "12:22", "99", "미채점"], ["학생 07", "D-033", "12:26", "93", "완료"], ["학생 08", "D-002", "12:30", "86", "미채점"]];
    const TAGS = ["경계–주전투 연계 부재", "철수 기준 미설정", "역습 조건 미설정", "도/서식 간 모순"];
    const LAY = [["enemy", "적 방책"], ["friendly", "기동"], ["intel", "정보"], ["fire", "화력"], ["obstacle", "방호"], ["sustain", "지속지원"], ["c2", "지휘통제"]];
    const TOOLS = [['펜', '#D22030'], ['형광', '#FFCD80'], ['메모 핀', '#194AA6'], ['지우개', '#8B95A1']];
    const chip = { '완료': ['#DFF5EA', '#027648'], '채점 중': ['#FFE0B0', '#C24700'], '미채점': ['#F2F4F6', '#333D4B'], '2차 필요': ['#FFEEEE', '#8A1420'] };
    const G = [['A+', 98], ['A', 94], ['B+', 88], ['B', 84], ['B-', 80], ['C', 72], ['D', 62], ['F', 40]];
    const ST = [
      ['1 계획·명령수령', 10, '지휘관 최초 계획지침 · 시간사용계획 · 준비명령 수령'],
      ['2 임무분석', 30, '필수 산출물 6종 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI'],
      ['3 방책수립', 20, '상대적 전투력 · 작전의 틀 · 작전개념 · 도/서식 8종'],
      ['4 방책분석', 20, '아 행동–적 대응–아 역대응 · 통합전투력운용도표 · 보완된 방책'],
      ['5~6 비교·승인', 10, '장·단점 · 평가요소/가중치 · 총계/우선순위 · 조정·보완 사항'],
      ['7 명령완성', 10, '5개항 · 주요과업 · 작전개념 · 부록 7종']
    ];
    let total = 0, done = 0;
    const rubric = ST.map((r, i) => {
      const sel = st.scores[i];
      const has = sel !== undefined;
      if (has) { total += r[1] * G[sel][1] / 100; done += 1; }
      const desc = has ? G[sel][0] + ' (' + G[sel][1] + '점) · 환산 ' + (r[1] * G[sel][1] / 100).toFixed(1) + ' / ' + r[1] + ' · 성취수준 기술은 추후 제시' : '[임시안] 평가영역: ' + r[2] + ' · 성취수준 · 구체화 기준은 추후 제시';
      return {
        name: r[0], w: r[1], desc: desc, descColor: has ? '#191F28' : '#6B7684',
        jump: () => this.setState({ tab: i }),
        opts: G.map((g, gi) => ({
          v: g[0], aria: r[0] + ' ' + g[0],
          pick: () => this.setState({ scores: Object.assign({}, st.scores, { [i]: gi }) }),
          bg: sel === gi ? (gi <= 4 ? '#3182F6' : '#8A1420') : '#FFFFFF', fg: sel === gi ? '#FFFFFF' : '#191F28', bd: sel === gi ? (gi <= 4 ? '#3182F6' : '#8A1420') : '#D1D6DB'
        }))
      };
    });
    total = Math.round(total);
    const nTag = Object.keys(st.tags).filter((k) => st.tags[k]).length;
    const CUT = [[96, 'A+'], [92, 'A'], [86, 'B+'], [82, 'B'], [78, 'B-'], [70, 'C'], [60, 'D'], [0, 'F']];
    let gi = CUT.findIndex((x) => total >= x[0]);
    let capped = false;
    if (done > 0 && nTag > 0 && gi < 4) { gi = 4; capped = true; }
    const pass = gi <= 4;
    const gradeTxt = done === 0 ? '미채점' : CUT[gi][1] + (capped ? '(상한)' : '') + (pass ? ' · 합격' : ' · 불합격');
    const gc = done === 0 ? ['#F2F4F6', '#333D4B'] : (pass ? ['#DFF5EA', '#027648'] : ['#FFEEEE', '#8A1420']);
    const CM = ['용어 · 부호', '단계 간 연계', '적합성', '효율성', '차별성', '실현가능성'];
    const common = CM.map((n, i) => { const v = st.common[i] || 0; return { name: n, st: ['', '· 양호', '· 보완'][v], pick: () => this.setState({ common: Object.assign({}, st.common, { [i]: (v + 1) % 3 }) }), bg: ['#FFFFFF', '#E8F3FF', '#FFE0B0'][v], fg: ['#191F28', '#027648', '#C24700'][v], bd: ['#D1D6DB', '#3182F6', '#ED6700'][v] }; });
    const cur = S[st.stu];
    const cc = chip[cur[4]];
    const zoomOk = (z) => Math.min(2.4, Math.max(0.6, z));
    const penOn = st.tool !== 3;
    return {
      cur: { name: cur[0], code: cur[1], time: cur[2], min: cur[3], status: cur[4], chipBg: cc[0], chipFg: cc[1] },
      pos: st.stu + 1 + 30,
      prev: () => this.setState({ stu: (st.stu + S.length - 1) % S.length }),
      next: () => this.setState({ stu: (st.stu + 1) % S.length }),
      tabs: TABS.map((n, i) => ({ name: n, pick: () => this.setState({ tab: i }), bar: st.tab === i ? '#3182F6' : 'transparent', fw: st.tab === i ? '700' : '500', fg: st.tab === i ? '#191F28' : '#4E5968' })),
      isLayer: st.tab === 2, notLayer: st.tab !== 2,
      lines: (L[st.tab] || []).map((x) => ({ label: x[0], text: x[1] })),
      show: st.vis,
      toggles: LAY.map((l) => ({ name: l[1], on: st.vis[l[0]], pick: () => this.setState({ vis: Object.assign({}, st.vis, { [l[0]]: !st.vis[l[0]] }) }), bg: st.vis[l[0]] ? '#191F28' : '#FFFFFF', fg: st.vis[l[0]] ? '#FFFFFF' : '#191F28', bd: st.vis[l[0]] ? '#191F28' : '#D1D6DB' })),
      tools: TOOLS.map((t, i) => ({ name: t[0], dot: t[1], on: st.tool === i, pick: () => this.setState({ tool: i }), bg: st.tool === i ? '#E8F3FF' : '#FFFFFF', fg: '#191F28', bd: st.tool === i ? '#3182F6' : '#D1D6DB' })),
      pen: penOn ? '켜짐' : '지우개',
      annOn: st.ann, annLabel: st.ann ? '보임' : '숨김', annDisp: st.ann ? 'block' : 'none', annCount: 3,
      toggleAnn: () => this.setState({ ann: !st.ann }),
      mapTransform: 'rotate(' + st.rot + 'deg) scale(' + st.zoom + ')',
      zoomText: st.zoom.toFixed(2), rot: st.rot,
      zoomIn: () => this.setState({ zoom: zoomOk(st.zoom * 1.25) }),
      zoomOut: () => this.setState({ zoom: zoomOk(st.zoom / 1.25) }),
      rotR: () => this.setState({ rot: (st.rot + 15) % 360 }),
      fit: () => this.setState({ zoom: 1, rot: 0 }),
      common: common, rubric: rubric, total: total, done: done, grade: gradeTxt, gradeBg: gc[0], gradeFg: gc[1],
      tags: TAGS.map((t) => { const on = !!st.tags[t]; return { name: t, on: on, pick: () => this.setState({ tags: Object.assign({}, st.tags, { [t]: !on }) }), bg: on ? '#FFEEEE' : '#FFFFFF', fg: on ? '#8A1420' : '#191F28', bd: on ? '#BC1B2A' : '#D1D6DB' }; }),
      cand: st.cand, sec: st.sec,
      candBox: st.cand ? '#3182F6' : '#FFFFFF', secBox: st.sec ? '#3182F6' : '#FFFFFF',
      toggleCand: () => this.setState({ cand: !st.cand }),
      toggleSec: () => this.setState({ sec: !st.sec })
    };
  }
  render() {
    const v = this.renderVals() || {};
    const E = v.$el || NOEL;
    const A = v.$after || NOEL;
    const T = v.$t ? (k, d, i) => { const r = v.$t(k, i); return r === undefined ? d : r; } : (k, d) => d;
    return (
      <>
      <div style={{ width: "800px", height: "1280px", display: "flex", flexDirection: "column", background: "#F7F8FA", color: "#191F28", fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", overflow: "hidden" }} {...E("div#1", [])}>
        <header style={{ borderBottom: "1px solid #E5E8EB", height: "64px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "10px", background: "#FFFFFF", color: "#191F28" }} {...E("header#2", [])}>
          <div style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#3", [])}>
            <span style={{ fontSize: "12px", color: "#6B7684" }} {...E("span#4", [])}>
              {T("교관 모드 · 과제 [D-02] 대대 방어", "교관 모드 · 과제 [D-02] 대대 방어", [])}
            </span>{A("span#4", [])}
            {' '}
            <h1 style={{ margin: "0", fontSize: "20px", fontWeight: "700" }} {...E("h1#5", [])}>
              {T("답안 평가", "답안 평가", [])}
            </h1>{A("h1#5", [])}
          </div>{A("div#3", [])}
          {' '}
          <a href="DefInstQueue.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:답안 목록", [])}>
            {T("답안 목록", "답안 목록", [])}
          </a>{A("a:답안 목록", [])}
          {' '}
          <a href="DefInstructor.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "700", textDecoration: "none", color: "#1B64DA", background: "#E8F3FF", border: "1px solid #E8F3FF" }} {...E("a:답안 평가", [])}>
            {T("답안 평가~2", "답안 평가", [])}
          </a>{A("a:답안 평가", [])}
          {' '}
          <a href="DefInstLearn.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:학습자료", [])}>
            {T("학습자료", "학습자료", [])}
          </a>{A("a:학습자료", [])}
        </header>{A("header#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "14px 20px", display: "flex", flexDirection: "column", gap: "10px" }} {...E("main#6", [])}>
          <section aria-label="답안 이동" style={{ flex: "none", display: "flex", alignItems: "center", gap: "10px", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "6px 10px" }} {...E("section:답안 이동", [])}>
            <button onClick={v.prev} aria-label="이전 답안" style={{ width: "44px", height: "44px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "18px" }} {...E("button:이전 답안", [])}>
              {T("‹", "‹", [])}
            </button>{A("button:이전 답안", [])}
            {' '}
            <div style={{ flex: "1", display: "flex", alignItems: "center", gap: "10px" }} {...E("div#7", [])}>
              <span style={{ fontSize: "16px", fontWeight: "700" }} {...E("span#8", [])}>
                {v.cur.name}
              </span>{A("span#8", [])}
              {' '}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", color: "#4E5968" }} {...E("span#9", [])}>
                답안 {v.cur.code}
              </span>{A("span#9", [])}
              {' '}
              <span style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: v.cur.chipBg, color: v.cur.chipFg }} {...E("span#10", [])}>
                {v.cur.status}
              </span>{A("span#10", [])}
            </div>{A("div#7", [])}
            {' '}
            <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#11", [])}>
              {v.pos} / 38 · 제출 버전 고정 {v.cur.time}
            </span>{A("span#11", [])}
            {' '}
            <button onClick={v.next} aria-label="다음 답안" style={{ width: "44px", height: "44px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "18px" }} {...E("button:다음 답안", [])}>
              {T("›", "›", [])}
            </button>{A("button:다음 답안", [])}
          </section>{A("section:답안 이동", [])}
          {' '}
          <section style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", overflow: "hidden", display: "flex", flexDirection: "column" }} {...E("section#12", [])}>
            <div role="tablist" style={{ display: "flex", gap: "2px", padding: "4px 10px 0", borderBottom: "1px solid #F2F4F6" }} {...E("div#13", [])}>
              {(v.tabs || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <button role="tab" onClick={t.pick} style={{ height: "44px", padding: "0 9px", border: "none", borderBottom: `3px solid ${t.bar}`, background: "transparent", fontSize: "13px", fontWeight: t.fw, color: t.fg }} {...E("button#14", [t_i])}>
                    {t.name}
                  </button>{A("button#14", [t_i])}
                </Fragment>
              ))}
              {' '}
              <span style={{ flex: "1", textAlign: "right", alignSelf: "center", fontSize: "11px", color: "#4E5968" }} {...E("span#15", [])}>
                {T("학생 원본은 수정되지 않음", "학생 원본은 수정되지 않음", [])}
              </span>{A("span#15", [])}
            </div>{A("div#13", [])}
            {' '}
            {v.isLayer ? (
              <>
                <div style={{ padding: "8px 14px 10px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("div#16", [])}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#17", [])}>
                    <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#18", [])}>
                      {T("겹쳐 보기", "겹쳐 보기", [])}
                    </span>{A("span#18", [])}
                    {' '}
                    {(v.toggles || []).map((t, t_i) => (
                      <Fragment key={t_i}>
                        <button onClick={t.pick} aria-pressed={t.on} style={{ height: "40px", padding: "0 9px", borderRadius: "999px", fontSize: "13px", fontWeight: "600", background: t.bg, color: t.fg, border: `1.5px solid ${t.bd}` }} {...E("button#19", [t_i])}>
                          {t.name}
                        </button>{A("button#19", [t_i])}
                      </Fragment>
                    ))}
                  </div>{A("div#17", [])}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#20", [])}>
                    <span style={{ fontSize: "12px", fontWeight: "600", marginRight: "2px" }} {...E("span#21", [])}>
                      {T("교관 펜", "교관 펜", [])}
                    </span>{A("span#21", [])}
                    {' '}
                    {(v.tools || []).map((t, t_i) => (
                      <Fragment key={t_i}>
                        <button onClick={t.pick} aria-pressed={t.on} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", fontWeight: "600", display: "flex", alignItems: "center", gap: "6px", background: t.bg, color: t.fg, border: `1.5px solid ${t.bd}` }} {...E("button#22", [t_i])}>
                          <span style={{ width: "12px", height: "12px", borderRadius: "50%", background: t.dot }} {...E("span#23", [t_i])} />{A("span#23", [t_i])}
                          {t.name}
                        </button>{A("button#22", [t_i])}
                      </Fragment>
                    ))}
                    {' '}
                    <button onClick={v.toggleAnn} aria-pressed={v.annOn} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", border: "1px solid #D1D6DB", background: "#FFFFFF", marginLeft: "auto" }} {...E("button#24", [])}>
                      주석 레이어 {v.annLabel}
                    </button>{A("button#24", [])}
                  </div>{A("div#20", [])}
                  {' '}
                  <div style={{ height: "196px", position: "relative", border: "1px solid #E5E8EB", borderRadius: "10px", overflow: "hidden", background: "#D1D6DB" }} {...E("div#25", [])}>
                    <div style={{ position: "absolute", left: "0", top: "0", right: "0", bottom: "0", transformOrigin: "50% 50%", transform: v.mapTransform }} {...E("div#26", [])}>
                      <DefMap showEnemy={v.show.enemy} showFriendly={v.show.friendly} showFire={v.show.fire} showObstacle={v.show.obstacle} showIntel={v.show.intel} showSustain={v.show.sustain} showC2={v.show.c2} hintSize={["100%","196px"]} {...E("dc-import#27", [])} />{A("dc-import#27", [])}
                      {' '}
                      <svg width="100%" height="100%" viewBox="0 0 760 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ position: "absolute", left: "0", top: "0", pointerEvents: "none", display: v.annDisp }} {...E("svg#28", [])}>
                        <ellipse cx="330" cy="318" rx="74" ry="40" fill="none" stroke="#C62828" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-8 330 318)" {...E("ellipse#29", [])} />{A("ellipse#29", [])}
                        {' '}
                        <path d="M430 258 C 470 270, 500 300, 520 350" fill="none" stroke="#C62828" strokeWidth="3.5" strokeLinecap="round" {...E("path#30", [])} />{A("path#30", [])}
                        {' '}
                        <path d="M508 336 L520 352 L532 333" fill="none" stroke="#C62828" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" {...E("path#31", [])} />{A("path#31", [])}
                        {' '}
                        <rect x="250" y="372" width="170" height="14" fill="#F2D94E" opacity="0.55" {...E("rect#32", [])} />{A("rect#32", [])}
                        {' '}
                        <text x="436" y="252" fontSize="19" fontWeight="700" fill="#C62828" {...E("text#33", [])}>
                          {T("철수 기준?", "철수 기준?", [])}
                        </text>{A("text#33", [])}
                        {' '}
                        <circle cx="250" cy="266" r="13" fill="#1E4A78" {...E("circle#34", [])} />{A("circle#34", [])}
                        {' '}
                        <text x="250" y="272" fontSize="16" fontWeight="700" fill="#FFFFFF" textAnchor="middle" {...E("text#35", [])}>
                          {T("2", "2", [])}
                        </text>{A("text#35", [])}
                      </svg>{A("svg#28", [])}
                    </div>{A("div#26", [])}
                    {' '}
                    <div style={{ position: "absolute", left: "8px", top: "8px", padding: "4px 10px", borderRadius: "999px", background: "rgba(25,31,40,0.92)", color: "#FFFFFF", fontSize: "12px" }} {...E("div#36", [])}>
                      주석 {v.annCount}개 · v1 별도 저장 · 필압 {v.pen}
                    </div>{A("div#36", [])}
                    {' '}
                    <div style={{ position: "absolute", right: "8px", top: "8px", display: "flex", flexDirection: "column", gap: "4px" }} {...E("div#37", [])}>
                      <button onClick={v.zoomIn} aria-label="확대" style={{ width: "44px", height: "44px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "20px", fontWeight: "600" }} {...E("button:확대", [])}>
                        {T("+", "+", [])}
                      </button>{A("button:확대", [])}
                      {' '}
                      <button onClick={v.zoomOut} aria-label="축소" style={{ width: "44px", height: "44px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "20px", fontWeight: "600" }} {...E("button:축소", [])}>
                        {T("−", "−", [])}
                      </button>{A("button:축소", [])}
                      {' '}
                      <button onClick={v.rotR} aria-label="오른쪽으로 15도 회전" style={{ width: "44px", height: "44px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "12px", fontWeight: "600" }} {...E("button:오른쪽으로 15도 회전", [])}>
                        {T("↻", "↻", [])}
                      </button>{A("button:오른쪽으로 15도 회전", [])}
                      {' '}
                      <button onClick={v.fit} aria-label="화면에 맞춤" style={{ width: "44px", height: "44px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "12px", fontWeight: "600" }} {...E("button:화면에 맞춤", [])}>
                        {T("맞춤", "맞춤", [])}
                      </button>{A("button:화면에 맞춤", [])}
                    </div>{A("div#37", [])}
                    {' '}
                    <span style={{ position: "absolute", left: "8px", bottom: "8px", padding: "3px 8px", borderRadius: "8px", background: "rgba(255,255,255,0.92)", fontSize: "11px", color: "#4E5968", fontFamily: "'IBM Plex Mono', monospace" }} {...E("span#38", [])}>
                      ×{v.zoomText} · {v.rot}°
                    </span>{A("span#38", [])}
                  </div>{A("div#25", [])}
                </div>{A("div#16", [])}
              </>
            ) : null}
            {' '}
            {v.notLayer ? (
              <>
                <div style={{ padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: "6px", height: "300px", boxSizing: "border-box", overflow: "hidden" }} {...E("div#39", [])}>
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#40", [])}>
                    {T("학생 답안 · 읽기 전용 — 펜으로 밑줄·동그라미를 그리면 교관 주석으로 따로 저장됩니다", "학생 답안 · 읽기 전용 — 펜으로 밑줄·동그라미를 그리면 교관 주석으로 따로 저장됩니다", [])}
                  </span>{A("span#40", [])}
                  {' '}
                  {(v.lines || []).map((l, l_i) => (
                    <Fragment key={l_i}>
                      <div style={{ display: "flex", gap: "10px", padding: "10px 12px", border: "1px solid #F2F4F6", borderRadius: "10px", background: "#F9FAFB" }} {...E("div#41", [l_i])}>
                        <span style={{ flex: "none", width: "118px", fontSize: "12px", fontWeight: "600", color: "#2272EB" }} {...E("span#42", [l_i])}>
                          {l.label}
                        </span>{A("span#42", [l_i])}
                        {' '}
                        <span style={{ flex: "1", fontSize: "14px", lineHeight: "1.5" }} {...E("span#43", [l_i])}>
                          {l.text}
                        </span>{A("span#43", [l_i])}
                      </div>{A("div#41", [l_i])}
                    </Fragment>
                  ))}
                </div>{A("div#39", [])}
              </>
            ) : null}
            {' '}
            <div style={{ padding: "0 14px 10px", display: "flex", flexDirection: "column", gap: "4px" }} {...E("div#44", [])}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }} {...E("div#45", [])}>
                <span style={{ fontSize: "12px", fontWeight: "600" }} {...E("span#46", [])}>
                  단계별 소요시간 · 총 {v.cur.min}분
                </span>{A("span#46", [])}
                {' '}
                <button style={{ height: "36px", padding: "0 12px", borderRadius: "8px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "12px" }} {...E("button:작성 과정 재생", [])}>
                  {T("작성 과정 재생", "작성 과정 재생", [])}
                </button>{A("button:작성 과정 재생", [])}
              </div>{A("div#45", [])}
              {' '}
              <div style={{ display: "flex", height: "20px", borderRadius: "4px", overflow: "hidden", fontSize: "11px", color: "#FFFFFF", fontWeight: "600" }} {...E("div#47", [])}>
                <div style={{ flex: "1", background: "#3182F6", display: "flex", alignItems: "center", paddingLeft: "6px" }} {...E("div#48", [])}>
                  {T("1", "1", [])}
                </div>{A("div#48", [])}
                {' '}
                <div style={{ flex: "3", background: "#3182F6", display: "flex", alignItems: "center", paddingLeft: "6px" }} {...E("div#49", [])}>
                  {T("2 임무분석", "2 임무분석", [])}
                </div>{A("div#49", [])}
                {' '}
                <div style={{ flex: "2.5", background: "#1B64DA", display: "flex", alignItems: "center", paddingLeft: "6px" }} {...E("div#50", [])}>
                  {T("3 방책수립", "3 방책수립", [])}
                </div>{A("div#50", [])}
                {' '}
                <div style={{ flex: "1.5", background: "#027648", display: "flex", alignItems: "center", paddingLeft: "6px" }} {...E("div#51", [])}>
                  {T("4", "4", [])}
                </div>{A("div#51", [])}
                {' '}
                <div style={{ flex: "1", background: "#3182F6", display: "flex", alignItems: "center", paddingLeft: "6px" }} {...E("div#52", [])}>
                  {T("5·6", "5·6", [])}
                </div>{A("div#52", [])}
                {' '}
                <div style={{ flex: "2", background: "#3182F6", display: "flex", alignItems: "center", paddingLeft: "6px" }} {...E("div#53", [])}>
                  {T("7 명령", "7 명령", [])}
                </div>{A("div#53", [])}
              </div>{A("div#47", [])}
            </div>{A("div#44", [])}
          </section>{A("section#12", [])}
          {' '}
          <section aria-label="루브릭" style={{ flex: "1", minHeight: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 14px 10px", display: "flex", flexDirection: "column", gap: "4px" }} {...E("section:루브릭", [])}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }} {...E("div#54", [])}>
              <h2 style={{ margin: "0", fontSize: "15px", flex: "1" }} {...E("h2#55", [])}>
                {T("단계별 평가 루브릭", "단계별 평가 루브릭", [])}{' '}
                <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#56", [])}>
                  {T("· 영역별 A+~F · 단계 가중 합산 · 기준 문구는 임시안(추후 제시)", "· 영역별 A+~F · 단계 가중 합산 · 기준 문구는 임시안(추후 제시)", [])}
                </span>{A("span#56", [])}
              </h2>{A("h2#55", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#57", [])}>
                채점 {v.done}/6
              </span>{A("span#57", [])}
              {' '}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "19px", fontWeight: "700" }} {...E("span#58", [])}>
                {v.total}
                <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#59", [])}>
                  {T("/ 100", "/ 100", [])}
                </span>{A("span#59", [])}
              </span>{A("span#58", [])}
              {' '}
              <span style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "13px", fontWeight: "700", background: v.gradeBg, color: v.gradeFg }} {...E("span#60", [])}>
                {v.grade}
              </span>{A("span#60", [])}
            </div>{A("div#54", [])}
            {' '}
            {(v.rubric || []).map((r, r_i) => (
              <Fragment key={r_i}>
                <div style={{ display: "flex", flexDirection: "column", gap: "1px", paddingBottom: "3px", borderBottom: "1px solid #F2F4F6" }} {...E("div#61", [r_i])}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#62", [r_i])}>
                    <span style={{ fontSize: "13px", fontWeight: "600", width: "118px", flex: "none" }} {...E("span#63", [r_i])}>
                      {r.name}
                    </span>{A("span#63", [r_i])}
                    {' '}
                    <span style={{ padding: "1px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: "600", background: "#F2F4F6", color: "#027648", flex: "none" }} {...E("span#64", [r_i])}>
                      {r.w}%
                    </span>{A("span#64", [r_i])}
                    {' '}
                    <button onClick={r.jump} style={{ height: "36px", padding: "0 4px", border: "none", background: "transparent", fontSize: "11px", color: "#2272EB", textDecoration: "underline", flex: "none" }} {...E("button:답안 보기", [r_i])}>
                      {T("답안 보기", "답안 보기", [r_i])}
                    </button>{A("button:답안 보기", [r_i])}
                    {' '}
                    <div style={{ flex: "1" }} {...E("div#65", [r_i])} />{A("div#65", [r_i])}
                    {' '}
                    <div style={{ display: "flex", gap: "3px" }} {...E("div#66", [r_i])}>
                      {(r.opts || []).map((o, o_i) => (
                        <Fragment key={o_i}>
                          <button onClick={o.pick} aria-label={o.aria} style={{ width: "38px", height: "44px", borderRadius: "8px", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", fontWeight: "600", background: o.bg, color: o.fg, border: `1px solid ${o.bd}` }} {...E("button#67", [r_i, o_i])}>
                            {o.v}
                          </button>{A("button#67", [r_i, o_i])}
                        </Fragment>
                      ))}
                    </div>{A("div#66", [r_i])}
                  </div>{A("div#62", [r_i])}
                  {' '}
                  <span style={{ fontSize: "11px", lineHeight: "1.35", color: r.descColor }} {...E("span#68", [r_i])}>
                    {r.desc}
                  </span>{A("span#68", [r_i])}
                </div>{A("div#61", [r_i])}
              </Fragment>
            ))}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }} {...E("div#69", [])}>
              <span style={{ fontSize: "12px", fontWeight: "600", marginRight: "2px" }} {...E("span#70", [])}>
                {T("공통 지표", "공통 지표", [])}{' '}
                <span style={{ fontSize: "10px", fontWeight: "500", color: "#4E5968" }} {...E("span#71", [])}>
                  {T("· 가중치 없음 · 누르면 양호 → 보완", "· 가중치 없음 · 누르면 양호 → 보완", [])}
                </span>{A("span#71", [])}
              </span>{A("span#70", [])}
              {' '}
              {(v.common || []).map((c, c_i) => (
                <Fragment key={c_i}>
                  <button onClick={c.pick} style={{ height: "40px", padding: "0 9px", borderRadius: "999px", fontSize: "12px", background: c.bg, color: c.fg, border: `1px solid ${c.bd}` }} {...E("button#72", [c_i])}>
                    {c.name} {c.st}
                  </button>{A("button#72", [c_i])}
                </Fragment>
              ))}
            </div>{A("div#69", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }} {...E("div#73", [])}>
              <span style={{ fontSize: "12px", fontWeight: "600", marginRight: "2px" }} {...E("span#74", [])}>
                {T("치명적 오류", "치명적 오류", [])}{' '}
                <span style={{ fontSize: "10px", fontWeight: "500", color: "#8A1420" }} {...E("span#75", [])}>
                  {T("· 선택 시 최고 B-", "· 선택 시 최고 B-", [])}
                </span>{A("span#75", [])}
              </span>{A("span#74", [])}
              {' '}
              {(v.tags || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <button onClick={t.pick} aria-pressed={t.on} style={{ height: "40px", padding: "0 9px", borderRadius: "999px", fontSize: "12px", background: t.bg, color: t.fg, border: `1px solid ${t.bd}` }} {...E("button#76", [t_i])}>
                    {t.name}
                  </button>{A("button#76", [t_i])}
                </Fragment>
              ))}
            </div>{A("div#73", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "2px", fontSize: "12px", color: "#4E5968", flex: "1", minHeight: "0" }} {...E("label#77", [])}>
              {T("종합 코멘트", "종합 코멘트", [])}{' '}
              <span style={{ fontSize: "10px" }} {...E("span#78", [])}>
                {T("(펜 필기 가능 · 학습 자료에 인용될 수 있습니다)", "(펜 필기 가능 · 학습 자료에 인용될 수 있습니다)", [])}
              </span>{A("span#78", [])}
              {' '}
              <textarea placeholder="잘한 점 · 보완할 점" style={{ flex: "1", minHeight: "40px", boxSizing: "border-box", padding: "6px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:잘한 점 · 보완할 점", [])} />{A("textarea:잘한 점 · 보완할 점", [])}
            </label>{A("label#77", [])}
          </section>{A("section:루브릭", [])}
        </main>{A("main#6", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "10px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#79", [])}>
          <button onClick={v.toggleCand} aria-pressed={v.cand} style={{ height: "48px", padding: "0 12px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", border: "1px solid #D1D6DB", background: "#FFFFFF" }} {...E("button#80", [])}>
            <span style={{ width: "22px", height: "22px", boxSizing: "border-box", borderRadius: "5px", border: "2px solid #3182F6", background: v.candBox }} {...E("span#81", [])} />{A("span#81", [])}
            {T("학습자료 후보", "학습자료 후보", [])}
          </button>{A("button#80", [])}
          {' '}
          <button onClick={v.toggleSec} aria-pressed={v.sec} style={{ height: "48px", padding: "0 12px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", border: "1px solid #D1D6DB", background: "#FFFFFF" }} {...E("button#82", [])}>
            <span style={{ width: "22px", height: "22px", boxSizing: "border-box", borderRadius: "5px", border: "2px solid #3182F6", background: v.secBox }} {...E("span#83", [])} />{A("span#83", [])}
            {T("2차 채점 요청", "2차 채점 요청", [])}
          </button>{A("button#82", [])}
          {' '}
          <span style={{ flex: "1" }} {...E("span#84", [])} />{A("span#84", [])}
          {' '}
          <button style={{ height: "48px", padding: "0 24px", borderRadius: "10px", border: "none", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "700" }} {...E("button:평가 저장 · 다음 답안", [])}>
            {T("평가 저장 · 다음 답안", "평가 저장 · 다음 답안", [])}
          </button>{A("button:평가 저장 · 다음 답안", [])}
        </footer>{A("footer#79", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefInstructor.defaultProps = defaultProps;
