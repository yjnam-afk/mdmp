// GENERATED from DefWargame.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail, DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#3E5A27}a:hover{color:#2A3F1A}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B736D}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefWargame extends DCLogic {
  constructor(props) { super(props); this.state = { step: 1, method: 1 }; }
  renderVals() {
    const s = this.state;
    const ST = ['워게임 준비', '워게임 실시', '결과물 작성', '보완된 방책'];
    const M = ['지대별', '국면별', '혼합형'];
    return {
      steps: ST.map((n, i) => ({ n: i + 1, name: n, on: s.step === i, pick: () => this.setState({ step: i }), bg: s.step === i ? '#1F2A24' : '#FFFFFF', fg: s.step === i ? '#FFFFFF' : '#1A211D', bd: s.step === i ? '#1F2A24' : '#C2C9BF', fw: s.step === i ? '700' : '500' })),
      methods: M.map((n, i) => ({ name: n, pick: () => this.setState({ method: i }), bg: s.method === i ? '#4A6B2F' : '#FFFFFF', fg: s.method === i ? '#FFFFFF' : '#1A211D', fw: s.method === i ? '600' : '400', bl: i === 0 ? 'none' : '1px solid #C2C9BF' })),
      events: ["적 접근 · 전초선 접촉", "EA 1 · 저지사격 · 장애물 지연", "FEBA · 주전투지역 교전 · 역습 결심"].map((x, i) => ({ n: i + 1, ev: x })),
      outs: [['통합화력운용도표', '작성 중', '#FFFBF2', '#E4C98A', '#9A5B00'], ['통합지속지원도표', '미작성', '#FFFFFF', '#C2C9BF', '#59625C'], ['기타 결과물 +', '', '#FFFFFF', '#C2C9BF', '#59625C']].map((o) => ({ name: o[0], st: o[1], bg: o[2], bd: o[3], sc: o[4] })),
      functions: ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'].map((x) => ({ name: x }))
    };
  }
  render() {
    const v = this.renderVals() || {};
    const E = v.$el || NOEL;
    const A = v.$after || NOEL;
    const T = v.$t ? (k, d, i) => { const r = v.$t(k, i); return r === undefined ? d : r; } : (k, d) => d;
    return (
      <>
      <div style={{ width: "800px", height: "1280px", display: "flex", flexDirection: "column", background: "#ECEEE9", color: "#1A211D", fontFamily: "'IBM Plex Sans KR', sans-serif", overflow: "hidden" }} {...E("div#1", [])}>
        <DefRail active={"4"} hintSize={["800px","140px"]} {...E("dc-import#2", [])} />{A("dc-import#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }} {...E("main#3", [])}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }} {...E("div#4", [])}>
            <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700", flex: "1" }} {...E("h1#5", [])}>
              {T("4단계 · 방책분석", "4단계 · 방책분석", [])}{' '}
              <span style={{ fontSize: "13px", fontWeight: "500", color: "#59625C" }} {...E("span#6", [])}>
                {T("COA Analysis", "COA Analysis", [])}
              </span>{A("span#6", [])}
            </h1>{A("h1#5", [])}
            {' '}
            <div style={{ display: "flex", gap: "4px", alignItems: "center" }} {...E("div#7", [])}>
              {(v.steps || []).map((p, p_i) => (
                <Fragment key={p_i}>
                  <button onClick={p.pick} aria-pressed={p.on} style={{ height: "44px", padding: "0 10px", borderRadius: "8px", fontSize: "12px", fontWeight: p.fw, background: p.bg, color: p.fg, border: `1.5px solid ${p.bd}` }} {...E("button#8", [p_i])}>
                    {p.n} {p.name}
                  </button>{A("button#8", [p_i])}
                </Fragment>
              ))}
            </div>{A("div#7", [])}
          </div>{A("div#4", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #D3D8D0", borderRadius: "12px", display: "flex", padding: "10px 18px", flexDirection: "row", alignItems: "center", gap: "16px", flexWrap: "wrap" }} {...E("section#9", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#10", [])}>
              <span style={{ fontSize: "13px", color: "#59625C" }} {...E("span#11", [])}>
                {T("방책", "방책", [])}
              </span>{A("span#11", [])}
              {' '}
              <div style={{ display: "flex", border: "1px solid #C2C9BF", borderRadius: "8px", overflow: "hidden" }} {...E("div#12", [])}>
                <button style={{ height: "44px", padding: "0 14px", border: "none", background: "#4A6B2F", color: "#FFFFFF", fontSize: "14px", fontWeight: "600" }} {...E("button:1", [])}>
                  {T("1", "1", [])}
                </button>{A("button:1", [])}
                {' '}
                <button style={{ height: "44px", padding: "0 14px", border: "none", borderLeft: "1px solid #C2C9BF", background: "#FFFFFF", fontSize: "14px" }} {...E("button:2", [])}>
                  {T("2", "2", [])}
                </button>{A("button:2", [])}
                {' '}
                <button style={{ height: "44px", padding: "0 14px", border: "none", borderLeft: "1px solid #C2C9BF", background: "#FFFFFF", fontSize: "14px" }} {...E("button:3", [])}>
                  {T("3", "3", [])}
                </button>{A("button:3", [])}
              </div>{A("div#12", [])}
            </div>{A("div#10", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#13", [])}>
              <span style={{ fontSize: "13px", color: "#59625C" }} {...E("span#14", [])}>
                {T("방법", "방법", [])}
              </span>{A("span#14", [])}
              {' '}
              <div style={{ display: "flex", border: "1px solid #C2C9BF", borderRadius: "8px", overflow: "hidden" }} {...E("div#15", [])}>
                {(v.methods || []).map((m, m_i) => (
                  <Fragment key={m_i}>
                    <button onClick={m.pick} style={{ height: "44px", padding: "0 14px", border: "none", borderLeft: m.bl, background: m.bg, color: m.fg, fontSize: "14px", fontWeight: m.fw }} {...E("button#16", [m_i])}>
                      {m.name}
                    </button>{A("button#16", [m_i])}
                  </Fragment>
                ))}
              </div>{A("div#15", [])}
            </div>{A("div#13", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#17", [])}>
              <span style={{ fontSize: "13px", color: "#59625C" }} {...E("span#18", [])}>
                {T("적 방책", "적 방책", [])}
              </span>{A("span#18", [])}
              {' '}
              <div style={{ display: "flex", border: "1px solid #C2C9BF", borderRadius: "8px", overflow: "hidden" }} {...E("div#19", [])}>
                <button style={{ height: "44px", padding: "0 14px", border: "none", background: "#4A6B2F", color: "#FFFFFF", fontSize: "14px", fontWeight: "600" }} {...E("button:최유력", [])}>
                  {T("최유력", "최유력", [])}
                </button>{A("button:최유력", [])}
                {' '}
                <button style={{ height: "44px", padding: "0 14px", border: "none", borderLeft: "1px solid #C2C9BF", background: "#FFFFFF", fontSize: "14px" }} {...E("button:최위험", [])}>
                  {T("최위험", "최위험", [])}
                </button>{A("button:최위험", [])}
              </div>{A("div#19", [])}
            </div>{A("div#17", [])}
          </section>{A("section#9", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #D3D8D0", borderRadius: "12px", display: "flex", padding: "8px 14px", flexDirection: "row", alignItems: "center", gap: "12px" }} {...E("section#20", [])}>
            <div style={{ width: "110px", height: "56px", flex: "none", borderRadius: "6px", overflow: "hidden", border: "1px solid #E2E6DF" }} {...E("div#21", [])}>
              <DefMap showFire={false} showObstacle={false} hintSize={["110px","56px"]} {...E("dc-import#22", [])} />{A("dc-import#22", [])}
            </div>{A("div#21", [])}
            {' '}
            <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#23", [])}>
              <span style={{ fontSize: "14px", fontWeight: "600" }} {...E("span#24", [])}>
                {T("참조 도/서식 · 적 방책(최유력) + 방어 방책 1", "참조 도/서식 · 적 방책(최유력) + 방어 방책 1", [])}
              </span>{A("span#24", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#59625C" }} {...E("span#25", [])}>
                {T("저장된 버전을 겹쳐 보며 작성합니다. 수정은 편집기에서 합니다.", "저장된 버전을 겹쳐 보며 작성합니다. 수정은 편집기에서 합니다.", [])}
              </span>{A("span#25", [])}
            </div>{A("div#23", [])}
            {' '}
            <a href="DefOverlay.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "8px", border: "1px solid #4A6B2F", fontSize: "14px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:지도 열기", [])}>
              {T("지도 열기", "지도 열기", [])}
            </a>{A("a:지도 열기", [])}
          </section>{A("section#20", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #D3D8D0", borderRadius: "12px", display: "flex", flexDirection: "column", padding: "10px 18px 12px", gap: "6px" }} {...E("section#26", [])}>
            <h2 style={{ margin: "0 0 2px", fontSize: "16px" }} {...E("h2#27", [])}>
              {T("아군 행동 – 적 대응 – 아군 역대응 기록표", "아군 행동 – 적 대응 – 아군 역대응 기록표", [])}
            </h2>{A("h2#27", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "28px 1fr 1fr 1fr 1fr 52px", gap: "8px", fontSize: "12px", fontWeight: "600", color: "#59625C" }} {...E("div#28", [])}>
              <span {...E("span#29", [])}>
                {T("#", "#", [])}
              </span>{A("span#29", [])}
              <span {...E("span#30", [])}>
                {T("시간 · 사건", "시간 · 사건", [])}
              </span>{A("span#30", [])}
              <span {...E("span#31", [])}>
                {T("아군 행동", "아군 행동", [])}
              </span>{A("span#31", [])}
              <span {...E("span#32", [])}>
                {T("적 대응", "적 대응", [])}
              </span>{A("span#32", [])}
              <span {...E("span#33", [])}>
                {T("아군 역대응 · 결과", "아군 역대응 · 결과", [])}
              </span>{A("span#33", [])}
              <span {...E("span#34", [])}>
                {T("결정적", "결정적", [])}
              </span>{A("span#34", [])}
            </div>{A("div#28", [])}
            {' '}
            {(v.events || []).map((e, e_i) => (
              <Fragment key={e_i}>
                <div style={{ display: "grid", gridTemplateColumns: "28px 1fr 1fr 1fr 1fr 52px", gap: "8px", alignItems: "stretch" }} {...E("div#35", [e_i])}>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", paddingTop: "10px", color: "#59625C" }} {...E("span#36", [e_i])}>
                    {e.n}
                  </span>{A("span#36", [e_i])}
                  {' '}
                  <textarea aria-label="시간 및 사건" rows="2" placeholder={e.ev} style={{ boxSizing: "border-box", padding: "8px", border: "1px solid #C2C9BF", borderRadius: "8px", fontSize: "13px", resize: "none" }} {...E("textarea:시간 및 사건", [e_i])} />{A("textarea:시간 및 사건", [e_i])}
                  {' '}
                  <textarea aria-label="아군 행동" rows="2" placeholder="아군 행동" style={{ boxSizing: "border-box", padding: "8px", border: "1px solid #C2C9BF", borderRadius: "8px", fontSize: "13px", resize: "none" }} {...E("textarea:아군 행동", [e_i])} />{A("textarea:아군 행동", [e_i])}
                  {' '}
                  <textarea aria-label="적 대응" rows="2" placeholder="예상 적 대응" style={{ boxSizing: "border-box", padding: "8px", border: "1px solid #E4B9B4", borderRadius: "8px", fontSize: "13px", resize: "none", background: "#FFFAF9" }} {...E("textarea:적 대응", [e_i])} />{A("textarea:적 대응", [e_i])}
                  {' '}
                  <textarea aria-label="아군 역대응 및 결과" rows="2" placeholder="재대응 · 잔존 전투력" style={{ boxSizing: "border-box", padding: "8px", border: "1px solid #C2C9BF", borderRadius: "8px", fontSize: "13px", resize: "none" }} {...E("textarea:아군 역대응 및 결과", [e_i])} />{A("textarea:아군 역대응 및 결과", [e_i])}
                  {' '}
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #E2E6DF", borderRadius: "8px" }} {...E("label#37", [e_i])}>
                    <input type="checkbox" aria-label="결정적 지점" style={{ width: "22px", height: "22px" }} {...E("input:결정적 지점", [e_i])} />{A("input:결정적 지점", [e_i])}
                  </label>{A("label#37", [e_i])}
                </div>{A("div#35", [e_i])}
              </Fragment>
            ))}
            {' '}
            <button style={{ height: "44px", borderRadius: "8px", border: "1px dashed #A9B1A6", background: "transparent", fontSize: "14px", color: "#59625C" }} {...E("button:+ 사건 추가", [])}>
              {T("+ 사건 추가", "+ 사건 추가", [])}
            </button>{A("button:+ 사건 추가", [])}
          </section>{A("section#26", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #D3D8D0", borderRadius: "12px", display: "flex", flexDirection: "column", padding: "10px 18px 12px", gap: "6px", flex: "1", minHeight: "0" }} {...E("section#38", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }} {...E("div#39", [])}>
              <h2 style={{ margin: "0 auto 0 0", fontSize: "16px" }} {...E("h2#40", [])}>
                {T("통합전투력운용도표", "통합전투력운용도표", [])}
              </h2>{A("h2#40", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#59625C" }} {...E("span#41", [])}>
                {T("워게임 결과물", "워게임 결과물", [])}
              </span>{A("span#41", [])}
              {' '}
              {(v.outs || []).map((o, o_i) => (
                <Fragment key={o_i}>
                  <a href="DefLibrary.dc.html" style={{ height: "40px", padding: "0 12px", boxSizing: "border-box", borderRadius: "999px", fontSize: "12px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center", gap: "6px", color: "#1A211D", background: o.bg, border: `1.5px solid ${o.bd}` }} {...E("a#42", [o_i])}>
                    {o.name}
                    <span style={{ fontWeight: "400", color: o.sc }} {...E("span#43", [o_i])}>
                      {o.st}
                    </span>{A("span#43", [o_i])}
                  </a>{A("a#42", [o_i])}
                </Fragment>
              ))}
            </div>{A("div#39", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "96px repeat(4, minmax(0, 1fr))", gap: "6px", fontSize: "12px", fontWeight: "600", color: "#59625C" }} {...E("div#44", [])}>
              <span {...E("span#45", [])}>
                {T("기능", "기능", [])}
              </span>{A("span#45", [])}
              <span {...E("span#46", [])}>
                {T("적 접근", "적 접근", [])}
              </span>{A("span#46", [])}
              <span {...E("span#47", [])}>
                {T("전초 · 저지", "전초 · 저지", [])}
              </span>{A("span#47", [])}
              <span {...E("span#48", [])}>
                {T("주전투 교전", "주전투 교전", [])}
              </span>{A("span#48", [])}
              <span {...E("span#49", [])}>
                {T("역습 · 재편성", "역습 · 재편성", [])}
              </span>{A("span#49", [])}
            </div>{A("div#44", [])}
            {' '}
            {(v.functions || []).map((f, f_i) => (
              <Fragment key={f_i}>
                <div style={{ display: "grid", gridTemplateColumns: "96px repeat(4, minmax(0, 1fr))", gap: "6px", alignItems: "center" }} {...E("div#50", [f_i])}>
                  <span style={{ fontSize: "13px", fontWeight: "600" }} {...E("span#51", [f_i])}>
                    {f.name}
                  </span>{A("span#51", [f_i])}
                  {' '}
                  <input aria-label="적 접근" style={{ height: "34px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #DDE1DA", borderRadius: "6px", fontSize: "13px", background: "#FAFBF9" }} {...E("input:적 접근", [f_i])} />{A("input:적 접근", [f_i])}
                  {' '}
                  <input aria-label="전초 · 저지" style={{ height: "34px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #DDE1DA", borderRadius: "6px", fontSize: "13px", background: "#FAFBF9" }} {...E("input:전초 · 저지", [f_i])} />{A("input:전초 · 저지", [f_i])}
                  {' '}
                  <input aria-label="주전투 교전" style={{ height: "34px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #DDE1DA", borderRadius: "6px", fontSize: "13px", background: "#FAFBF9" }} {...E("input:주전투 교전", [f_i])} />{A("input:주전투 교전", [f_i])}
                  {' '}
                  <input aria-label="역습 · 재편성" style={{ height: "34px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #DDE1DA", borderRadius: "6px", fontSize: "13px", background: "#FAFBF9" }} {...E("input:역습 · 재편성", [f_i])} />{A("input:역습 · 재편성", [f_i])}
                </div>{A("div#50", [f_i])}
              </Fragment>
            ))}
          </section>{A("section#38", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #D3D8D0", borderRadius: "12px", display: "flex", flexDirection: "column", padding: "8px 18px 10px", gap: "4px" }} {...E("section#52", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#53", [])}>
              <h2 style={{ margin: "0", fontSize: "15px" }} {...E("h2#54", [])}>
                {T("보완된 방책", "보완된 방책", [])}
              </h2>{A("h2#54", [])}
              {' '}
              <a href="DefCOA.dc.html" style={{ fontSize: "12px" }} {...E("a:방책수립 도/서식에 반영", [])}>
                {T("방책수립 도/서식에 반영", "방책수립 도/서식에 반영", [])}
              </a>{A("a:방책수립 도/서식에 반영", [])}
            </div>{A("div#53", [])}
            {' '}
            <textarea aria-label="보완된 방책" rows="2" placeholder="워게임 결과로 수정 · 보완한 사항 (작전개념 · 부대 운용 · 통제수단)" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #C2C9BF", borderRadius: "8px", fontSize: "14px", color: "#1A211D", resize: "none" }} {...E("textarea:보완된 방책", [])} />{A("textarea:보완된 방책", [])}
          </section>{A("section#52", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #D3D8D0" }} {...E("footer#55", [])}>
          <a href="DefCOA.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "8px", border: "1px solid #C2C9BF", color: "#1A211D", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:이전 · 방책수립", [])}>
            {T("이전 · 방책수립", "이전 · 방책수립", [])}
          </a>{A("a:이전 · 방책수립", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#59625C" }} {...E("span#56", [])}>
            {T("방책 1 워게임 · 3개 사건 기록", "방책 1 워게임 · 3개 사건 기록", [])}
          </span>{A("span#56", [])}
          {' '}
          <a href="DefDecision.dc.html" style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "8px", background: "#4A6B2F", color: "#FFFFFF", fontSize: "16px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:다음 · 방책비교", [])}>
            {T("다음 · 방책비교", "다음 · 방책비교", [])}
          </a>{A("a:다음 · 방책비교", [])}
        </footer>{A("footer#55", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefWargame.defaultProps = defaultProps;
