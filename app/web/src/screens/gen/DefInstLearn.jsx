// GENERATED from DefInstLearn.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefInstLearn extends DCLogic {
  constructor(props) { super(props); this.state = { tab: 2, pt: '전체', on: [true, false, true, false], a: 0, b: 2, opt: [true, true, true], scope: 1 }; }
  renderVals() {
    const s = this.state;
    const C = [["학생 01", "D-011", 90, "우수", "경계–주전투–예비의 시간·공간 연계가 명확", ["종심·지형 활용", "철수·역습 통제"]], ["학생 07", "D-033", 85, "우수", "EA·장애물·TRP가 접근로 A 차단과 일관", ["도/서식 정합"]], ["학생 05", "D-037", 58, "오류", "철수 기준과 역습 조건 미설정", ["철수·역습 통제", "의도–실시 정합"]], ["학생 02", "D-029", 71, "오류", "지휘관 의도 최종상태 미기재", ["의도–실시 정합"]]];
    const R = [{"name": "1 계획·명령수령", "w": 10}, {"name": "2 임무분석", "w": 30}, {"name": "3 방책수립", "w": 20}, {"name": "4 방책분석", "w": 20}, {"name": "5~6 비교·승인", "w": 10}, {"name": "7 명령완성", "w": 10}];
    const P = ["임무분석", "종심 · 지형 활용", "전술임무과업", "용어 · 부호", "철수 · 역습 통제", "도/서식 정합"];
    const LV = [[5, 4, 5, 5, 4, 5], [4, 4, 4, 5, 4, 4], [3, 2, 3, 2, 2, 3], [2, 4, 3, 3, 3, 2]];
    const TM = ["고수", "저지", "지연", "차단", "방어", "역습", "확보"];
    const tabs = ['우수 사례', '전형적 오류', '전체 후보'];
    const show = C.map((c, i) => ({ c: c, i: i })).filter((x) => (s.tab === 2 || (s.tab === 0 && x.c[3] === '우수') || (s.tab === 1 && x.c[3] === '오류')) && (s.pt === '전체' || x.c[5].indexOf(s.pt) >= 0));
    const OP = ['학생 식별정보 제거', '교관 코멘트 포함', '교관 주석 레이어 포함'];
    const SC = ['교관용', '학급 공유', '교육사 전체'];
    const a = C[s.a], b = C[s.b];
    return {
      tabs: tabs.map((n, i) => ({ name: n, pick: () => this.setState({ tab: i }), bg: s.tab === i ? '#E8F3FF' : '#FFFFFF', fg: '#191F28', bd: s.tab === i ? '#3182F6' : '#D1D6DB', fw: s.tab === i ? '700' : '500' })),
      count: s.on.filter(Boolean).length,
      points: ['전체'].concat(P).map((n) => ({ name: n, pick: () => this.setState({ pt: n }), bg: s.pt === n ? '#191F28' : '#FFFFFF', fg: s.pt === n ? '#FFFFFF' : '#191F28', bd: s.pt === n ? '#191F28' : '#D1D6DB' })),
      cards: show.map((x) => {
        const c = x.c, i = x.i, good = c[3] === '우수';
        return {
          code: c[1], score: c[2], kind: good ? '우수 사례' : '전형적 오류', kindBg: good ? '#DFF5EA' : '#FFEEEE', kindFg: good ? '#027648' : '#8A1420',
          points: c[5].join(' · '), reason: c[4],
          on: s.on[i], box: s.on[i] ? '#3182F6' : '#FFFFFF', border: s.on[i] ? '2px solid #3182F6' : '1px solid #E5E8EB',
          toggle: () => { const o = s.on.slice(); o[i] = !o[i]; this.setState({ on: o }); },
          setA: () => this.setState({ a: i }), setB: () => this.setState({ b: i }),
          aBg: s.a === i ? '#1957C2' : '#FFFFFF', aFg: s.a === i ? '#FFFFFF' : '#1957C2',
          bBg: s.b === i ? '#E45600' : '#FFFFFF', bFg: s.b === i ? '#FFFFFF' : '#E45600'
        };
      }),
      a: { code: a[1], score: a[2] }, b: { code: b[1], score: b[2] },
      bars: R.map((r, k) => ({ name: r.name + ' (' + r.w + ')', a: LV[s.a][k], b: LV[s.b][k], aw: Math.round(LV[s.a][k] / 5 * 100) + '%', bw: Math.round(LV[s.b][k] / 5 * 100) + '%' })),
      tmt: TM.map((n) => ({ name: n })),
      opts: OP.map((n, i) => ({ name: n, on: s.opt[i], box: s.opt[i] ? '#3182F6' : '#FFFFFF', pick: () => { const o = s.opt.slice(); o[i] = !o[i]; this.setState({ opt: o }); } })),
      scopes: SC.map((n, i) => ({ name: n, pick: () => this.setState({ scope: i }), bg: s.scope === i ? '#191F28' : '#FFFFFF', fg: s.scope === i ? '#FFFFFF' : '#191F28', fw: s.scope === i ? '700' : '500' }))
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
              {T("학습자료 큐레이션", "학습자료 큐레이션", [])}
            </h1>{A("h1#5", [])}
          </div>{A("div#3", [])}
          {' '}
          <a href="DefInstQueue.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:답안 목록", [])}>
            {T("답안 목록", "답안 목록", [])}
          </a>{A("a:답안 목록", [])}
          {' '}
          <a href="DefInstructor.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:답안 평가", [])}>
            {T("답안 평가", "답안 평가", [])}
          </a>{A("a:답안 평가", [])}
          {' '}
          <a href="DefInstLearn.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "700", textDecoration: "none", color: "#1B64DA", background: "#E8F3FF", border: "1px solid #E8F3FF" }} {...E("a:학습자료", [])}>
            {T("학습자료", "학습자료", [])}
          </a>{A("a:학습자료", [])}
        </header>{A("header#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "14px 20px", display: "flex", flexDirection: "column", gap: "10px" }} {...E("main#6", [])}>
          <div style={{ flex: "none", display: "flex", alignItems: "center", gap: "6px" }} {...E("div#7", [])}>
            {(v.tabs || []).map((t, t_i) => (
              <Fragment key={t_i}>
                <button onClick={t.pick} style={{ height: "44px", padding: "0 16px", borderRadius: "10px", fontSize: "14px", fontWeight: t.fw, background: t.bg, color: t.fg, border: `1.5px solid ${t.bd}` }} {...E("button#8", [t_i])}>
                  {t.name}
                </button>{A("button#8", [t_i])}
              </Fragment>
            ))}
            {' '}
            <span style={{ flex: "1" }} {...E("span#9", [])} />{A("span#9", [])}
            {' '}
            <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#10", [])}>
              선택 {v.count}건 · 학습 목표 태그로 묶어 자료집 구성
            </span>{A("span#10", [])}
          </div>{A("div#7", [])}
          {' '}
          <div style={{ flex: "none", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#11", [])}>
            <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#12", [])}>
              {T("학습 포인트", "학습 포인트", [])}
            </span>{A("span#12", [])}
            {' '}
            {(v.points || []).map((p, p_i) => (
              <Fragment key={p_i}>
                <button onClick={p.pick} style={{ height: "40px", padding: "0 12px", borderRadius: "999px", fontSize: "13px", background: p.bg, color: p.fg, border: `1.5px solid ${p.bd}` }} {...E("button#13", [p_i])}>
                  {p.name}
                </button>{A("button#13", [p_i])}
              </Fragment>
            ))}
          </div>{A("div#11", [])}
          {' '}
          <section aria-label="후보 답안" style={{ flex: "none", display: "flex", flexDirection: "column", gap: "6px" }} {...E("section:후보 답안", [])}>
            {(v.cards || []).map((c, c_i) => (
              <Fragment key={c_i}>
                <div style={{ background: "#FFFFFF", border: c.border, borderRadius: "16px", padding: "8px 12px", display: "flex", alignItems: "center", gap: "10px" }} {...E("div#14", [c_i])}>
                  <button onClick={c.toggle} aria-pressed={c.on} aria-label="자료집에 포함" style={{ flex: "none", width: "44px", height: "44px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("button:자료집에 포함", [c_i])}>
                    <span style={{ width: "24px", height: "24px", boxSizing: "border-box", borderRadius: "8px", border: "2px solid #3182F6", background: c.box }} {...E("span#15", [c_i])} />{A("span#15", [c_i])}
                  </button>{A("button:자료집에 포함", [c_i])}
                  {' '}
                  <div style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "3px" }} {...E("div#16", [c_i])}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#17", [c_i])}>
                      <span style={{ fontSize: "14px", fontWeight: "700" }} {...E("span#18", [c_i])}>
                        답안 {c.code}
                      </span>{A("span#18", [c_i])}
                      {' '}
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: "700" }} {...E("span#19", [c_i])}>
                        {c.score}
                      </span>{A("span#19", [c_i])}
                      {' '}
                      <span style={{ padding: "1px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: c.kindBg, color: c.kindFg }} {...E("span#20", [c_i])}>
                        {c.kind}
                      </span>{A("span#20", [c_i])}
                      {' '}
                      <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#21", [c_i])}>
                        {c.points}
                      </span>{A("span#21", [c_i])}
                    </div>{A("div#17", [c_i])}
                    {' '}
                    <span style={{ fontSize: "13px", lineHeight: "1.4" }} {...E("span#22", [c_i])}>
                      {c.reason}
                    </span>{A("span#22", [c_i])}
                  </div>{A("div#16", [c_i])}
                  {' '}
                  <button onClick={c.setA} style={{ flex: "none", width: "52px", height: "44px", borderRadius: "10px", fontSize: "13px", fontWeight: "700", background: c.aBg, color: c.aFg, border: "1px solid #1957C2" }} {...E("button:A", [c_i])}>
                    {T("A", "A", [c_i])}
                  </button>{A("button:A", [c_i])}
                  {' '}
                  <button onClick={c.setB} style={{ flex: "none", width: "52px", height: "44px", borderRadius: "10px", fontSize: "13px", fontWeight: "700", background: c.bBg, color: c.bFg, border: "1px solid #E45600" }} {...E("button:B", [c_i])}>
                    {T("B", "B", [c_i])}
                  </button>{A("button:B", [c_i])}
                </div>{A("div#14", [c_i])}
              </Fragment>
            ))}
          </section>{A("section:후보 답안", [])}
          {' '}
          <section aria-label="비교" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:비교", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#23", [])}>
              <h2 style={{ margin: "0", fontSize: "15px" }} {...E("h2#24", [])}>
                {T("나란히 비교 · 방어 방책 · 단계별 루브릭", "나란히 비교 · 방어 방책 · 단계별 루브릭", [])}
              </h2>{A("h2#24", [])}
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#25", [])}>
                A {v.a.code} ({v.a.score}) · B {v.b.code} ({v.b.score})
              </span>{A("span#25", [])}
            </div>{A("div#23", [])}
            {' '}
            <div style={{ display: "flex", gap: "10px" }} {...E("div#26", [])}>
              <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px" }} {...E("div#27", [])}>
                <span style={{ fontSize: "12px", fontWeight: "700", color: "#1957C2" }} {...E("span#28", [])}>
                  A · {v.a.code}
                </span>{A("span#28", [])}
                <div style={{ height: "150px", position: "relative", border: "2px solid #1957C2", borderRadius: "10px", overflow: "hidden" }} {...E("div#29", [])}>
                  <DefMap showEnemy={false} showObstacle={false} hintSize={["100%","150px"]} {...E("dc-import#30", [])} />{A("dc-import#30", [])}
                </div>{A("div#29", [])}
              </div>{A("div#27", [])}
              {' '}
              <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px" }} {...E("div#31", [])}>
                <span style={{ fontSize: "12px", fontWeight: "700", color: "#E45600" }} {...E("span#32", [])}>
                  B · {v.b.code}
                </span>{A("span#32", [])}
                <div style={{ height: "150px", position: "relative", border: "2px solid #E45600", borderRadius: "10px", overflow: "hidden" }} {...E("div#33", [])}>
                  <DefMap showEnemy={false} showFire={false} showObstacle={false} hintSize={["100%","150px"]} {...E("dc-import#34", [])} />{A("dc-import#34", [])}
                </div>{A("div#33", [])}
              </div>{A("div#31", [])}
            </div>{A("div#26", [])}
            {' '}
            {(v.bars || []).map((r, r_i) => (
              <Fragment key={r_i}>
                <div style={{ display: "grid", gridTemplateColumns: "170px 1fr 1fr", gap: "10px", alignItems: "center" }} {...E("div#35", [r_i])}>
                  <span style={{ fontSize: "12px", fontWeight: "600" }} {...E("span#36", [r_i])}>
                    {r.name}
                  </span>{A("span#36", [r_i])}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#37", [r_i])}>
                    <div style={{ height: "12px", width: r.aw, background: "#1957C2", borderRadius: "3px" }} {...E("div#38", [r_i])} />{A("div#38", [r_i])}
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px" }} {...E("span#39", [r_i])}>
                      {r.a}
                    </span>{A("span#39", [r_i])}
                  </div>{A("div#37", [r_i])}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#40", [r_i])}>
                    <div style={{ height: "12px", width: r.bw, background: "#E45600", borderRadius: "3px" }} {...E("div#41", [r_i])} />{A("div#41", [r_i])}
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px" }} {...E("span#42", [r_i])}>
                      {r.b}
                    </span>{A("span#42", [r_i])}
                  </div>{A("div#40", [r_i])}
                </div>{A("div#35", [r_i])}
              </Fragment>
            ))}
          </section>{A("section:비교", [])}
          {' '}
          <section aria-label="자료 편집" style={{ flex: "1", minHeight: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:자료 편집", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#43", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#44", [])}>
                {T("전술임무과업 태그", "전술임무과업 태그", [])}
              </span>{A("span#44", [])}
              {' '}
              {(v.tmt || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <button style={{ height: "40px", padding: "0 12px", borderRadius: "999px", fontSize: "13px", border: "1px solid #D1D6DB", background: "#FFFFFF" }} {...E("button#45", [t_i])}>
                    {t.name}
                  </button>{A("button#45", [t_i])}
                </Fragment>
              ))}
            </div>{A("div#43", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#46", [])}>
              {T("상황 변수", "상황 변수", [])}{' '}
              <span style={{ fontSize: "11px" }} {...E("span#47", [])}>
                {T("(자산 · 작전지역이 바뀌면 방책이 어떻게 달라지는지 — 다양한 방책 사례 확보용)", "(자산 · 작전지역이 바뀌면 방책이 어떻게 달라지는지 — 다양한 방책 사례 확보용)", [])}
              </span>{A("span#47", [])}
              {' '}
              <input placeholder="예: 예비대 1개 중대 감소 · 목표 위치 변경 시 대안 방책" style={{ height: "46px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:예: 예비대 1개 중대 감소 · 목표 위치 변경 시 대안 방책", [])} />{A("input:예: 예비대 1개 중대 감소 · 목표 위치 변경 시 대안 방책", [])}
            </label>{A("label#46", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968", flex: "1", minHeight: "0" }} {...E("label#48", [])}>
              {T("교관 해설", "교관 해설", [])}{' '}
              <span style={{ fontSize: "11px" }} {...E("span#49", [])}>
                {T("(펜 필기 가능 · 학습 목표와 판단 근거 중심)", "(펜 필기 가능 · 학습 목표와 판단 근거 중심)", [])}
              </span>{A("span#49", [])}
              {' '}
              <textarea placeholder="이 답안이 좋은/부족한 이유를 루브릭 항목에 연결하여 서술" style={{ flex: "1", minHeight: "44px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:이 답안이 좋은/부족한 이유를 루브릭 항목에 연결하여 서술", [])} />{A("textarea:이 답안이 좋은/부족한 이유를 루브릭 항목에 연결하여 서술", [])}
            </label>{A("label#48", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#50", [])}>
              {(v.opts || []).map((o, o_i) => (
                <Fragment key={o_i}>
                  <button onClick={o.pick} aria-pressed={o.on} style={{ height: "44px", padding: "0 10px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", border: "1px solid #D1D6DB", background: "#FFFFFF" }} {...E("button#51", [o_i])}>
                    <span style={{ width: "20px", height: "20px", boxSizing: "border-box", borderRadius: "5px", border: "2px solid #3182F6", background: o.box }} {...E("span#52", [o_i])} />{A("span#52", [o_i])}
                    {o.name}
                  </button>{A("button#51", [o_i])}
                </Fragment>
              ))}
              {' '}
              <span style={{ flex: "1" }} {...E("span#53", [])} />{A("span#53", [])}
              {' '}
              <div style={{ display: "flex", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden" }} {...E("div#54", [])}>
                {(v.scopes || []).map((sc, sc_i) => (
                  <Fragment key={sc_i}>
                    <button onClick={sc.pick} style={{ height: "44px", padding: "0 12px", border: "none", borderLeft: "1px solid #D1D6DB", fontSize: "13px", fontWeight: sc.fw, background: sc.bg, color: sc.fg }} {...E("button#55", [sc_i])}>
                      {sc.name}
                    </button>{A("button#55", [sc_i])}
                  </Fragment>
                ))}
              </div>{A("div#54", [])}
            </div>{A("div#50", [])}
          </section>{A("section:자료 편집", [])}
        </main>{A("main#6", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#56", [])}>
          <span style={{ flex: "1", fontSize: "13px", color: "#4E5968" }} {...E("span#57", [])}>
            {T("학생 식별정보는 자료집 저장 시 제거됩니다. 제출 시점 버전과 교관 주석이 함께 보존됩니다.", "학생 식별정보는 자료집 저장 시 제거됩니다. 제출 시점 버전과 교관 주석이 함께 보존됩니다.", [])}
          </span>{A("span#57", [])}
          {' '}
          <button style={{ height: "48px", padding: "0 24px", borderRadius: "10px", border: "none", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "700" }} {...E("button:학습 자료집에 추가", [])}>
            {T("학습 자료집에 추가", "학습 자료집에 추가", [])}
          </button>{A("button:학습 자료집에 추가", [])}
        </footer>{A("footer#56", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefInstLearn.defaultProps = defaultProps;
