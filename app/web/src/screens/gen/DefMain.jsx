// GENERATED from DefMain.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefMain extends DCLogic {
  constructor(props) { super(props); this.state = { a: [true, true, false, false, false] }; }
  renderVals() {
    const s = this.state;
    const acts = ['참모·주요직위자 현상황 고지', '현행작전평가', '최초 상황평가', '지휘관 최초계획 작성', '최초 준비명령 작성·하달'];
    const names = [['계획·명령수령', 3], ['임무분석', 6], ['방책수립', 4], ['방책분석', 3], ['방책비교', 3], ['방책승인', 2], ['명령완성·하달', 7]];
    return {
      actDone: s.a.filter(Boolean).length,
      acts: acts.map((n, i) => ({ name: n, on: s.a[i], pick: () => { const a = s.a.slice(); a[i] = !a[i]; this.setState({ a: a }); }, bg: s.a[i] ? '#E8F3FF' : '#FFFFFF', bd: s.a[i] ? '#3182F6' : '#D1D6DB', dot: s.a[i] ? '#3182F6' : '#FFFFFF' })),
      progress: names.map((x, i) => ({ n: i + 1, name: x[0], count: '0 / ' + x[1] })),
      layers: ["적 방책", "전투편성", "정보", "기동 (방어 방책도)", "화력", "방호", "지속지원", "지휘통제"].map((n) => ({ name: n }))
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
        <DefRail active={"1"} hintSize={["800px","140px"]} {...E("dc-import#2", [])} />{A("dc-import#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }} {...E("main#3", [])}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }} {...E("div#4", [])}>
            <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700" }} {...E("h1#5", [])}>
              {T("1단계 · 계획 및 명령 수령", "1단계 · 계획 및 명령 수령", [])}
            </h1>{A("h1#5", [])}
            {' '}
            <span style={{ fontSize: "13px", color: "#4E5968" }} {...E("span#6", [])}>
              {T("Receipt of Mission", "Receipt of Mission", [])}
            </span>{A("span#6", [])}
          </div>{A("div#4", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "8px", padding: "10px 18px 12px" }} {...E("section#7", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }} {...E("div#8", [])}>
              <span style={{ padding: "4px 10px", borderRadius: "999px", fontSize: "13px", fontWeight: "600", background: "#C9E2FF", color: "#194AA6" }} {...E("span#9", [])}>
                {T("방어", "방어", [])}
              </span>{A("span#9", [])}
              {' '}
              <h2 style={{ margin: "0", fontSize: "17px", flex: "1" }} {...E("h2#10", [])}>
                {T("[훈련 시나리오명]", "[훈련 시나리오명]", [])}
              </h2>{A("h2#10", [])}
              {' '}
              <button style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:상급부대 계획 · 명령", [])}>
                {T("상급부대 계획 · 명령", "상급부대 계획 · 명령", [])}
              </button>{A("button:상급부대 계획 · 명령", [])}
              {' '}
              <button style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:작전지역 지도", [])}>
                {T("작전지역 지도", "작전지역 지도", [])}
              </button>{A("button:작전지역 지도", [])}
              {' '}
              <button style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:적 상황 · 정보", [])}>
                {T("적 상황 · 정보", "적 상황 · 정보", [])}
              </button>{A("button:적 상황 · 정보", [])}
            </div>{A("div#8", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px", fontSize: "14px" }} {...E("div#11", [])}>
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#12", [])}>
                <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#13", [])}>
                  {T("작전 부대", "작전 부대", [])}
                </span>{A("span#13", [])}
                <span {...E("span#14", [])}>
                  {T("[보병대대(증강)]", "[보병대대(증강)]", [])}
                </span>{A("span#14", [])}
              </div>{A("div#12", [])}
              {' '}
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#15", [])}>
                <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#16", [])}>
                  {T("상급부대 계획 · 명령~2", "상급부대 계획 · 명령", [])}
                </span>{A("span#16", [])}
                <span {...E("span#17", [])}>
                  {T("[연대] 제[ ]호", "[연대] 제[ ]호", [])}
                </span>{A("span#17", [])}
              </div>{A("div#15", [])}
              {' '}
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#18", [])}>
                <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#19", [])}>
                  {T("작전 지역", "작전 지역", [])}
                </span>{A("span#19", [])}
                <span {...E("span#20", [])}>
                  {T("[도엽 · 축척]", "[도엽 · 축척]", [])}
                </span>{A("span#20", [])}
              </div>{A("div#18", [])}
              {' '}
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#21", [])}>
                <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#22", [])}>
                  {T("제한시간", "제한시간", [])}
                </span>{A("span#22", [])}
                <span {...E("span#23", [])}>
                  {T("3시간", "3시간", [])}
                </span>{A("span#23", [])}
              </div>{A("div#21", [])}
            </div>{A("div#11", [])}
          </section>{A("section#7", [])}
          {' '}
          <section aria-label="주요 활동" style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("section:주요 활동", [])}>
            <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#24", [])}>
              주요 활동 {v.actDone}/5
            </span>{A("span#24", [])}
            {' '}
            {(v.acts || []).map((a, a_i) => (
              <Fragment key={a_i}>
                <button onClick={a.pick} aria-pressed={a.on} style={{ height: "44px", padding: "0 10px", borderRadius: "999px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", background: a.bg, border: `1.5px solid ${a.bd}`, color: "#191F28" }} {...E("button#25", [a_i])}>
                  <span style={{ width: "14px", height: "14px", boxSizing: "border-box", borderRadius: "50%", border: "2px solid #3182F6", background: a.dot }} {...E("span#26", [a_i])} />{A("span#26", [a_i])}
                  {a.name}
                </button>{A("button#25", [a_i])}
              </Fragment>
            ))}
          </section>{A("section:주요 활동", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 18px 12px" }} {...E("section#27", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#28", [])}>
              <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#29", [])}>
                {T("1", "1", [])}
              </span>{A("span#29", [])}
              {' '}
              <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#30", [])}>
                {T("지휘관 최초 계획지침", "지휘관 최초 계획지침", [])}
              </h2>{A("h2#30", [])}
              {' '}
              <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#31", [])}>
                {T("포함요소 · 평가방법: 추후 확정", "포함요소 · 평가방법: 추후 확정", [])}
              </span>{A("span#31", [])}
            </div>{A("div#28", [])}
            {' '}
            <textarea aria-label="지휘관 최초 계획지침" rows="3" placeholder="참모 및 주요직위자에게 하달할 지휘관의 최초 계획지침" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:지휘관 최초 계획지침", [])} />{A("textarea:지휘관 최초 계획지침", [])}
          </section>{A("section#27", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 18px 12px" }} {...E("section#32", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#33", [])}>
              <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#34", [])}>
                {T("2", "2", [])}
              </span>{A("span#34", [])}
              {' '}
              <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#35", [])}>
                {T("최초 시간사용계획", "최초 시간사용계획", [])}
              </h2>{A("h2#35", [])}
              {' '}
              <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#36", [])}>
                {T("1/3 – 2/3 원칙 · 포함요소: 추후 확정", "1/3 – 2/3 원칙 · 포함요소: 추후 확정", [])}
              </span>{A("span#36", [])}
            </div>{A("div#33", [])}
            {' '}
            <div style={{ display: "flex", gap: "14px" }} {...E("div#37", [])}>
              <label style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#38", [])}>
                {T("상급부대 계획 · 명령 수령", "상급부대 계획 · 명령 수령", [])}{' '}
                <input placeholder="예: D-1 08:00" style={{ height: "46px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "15px", color: "#191F28" }} {...E("input:예: D-1 08:00", [])} />{A("input:예: D-1 08:00", [])}
              </label>{A("label#38", [])}
              {' '}
              <label style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#39", [])}>
                {T("방어 준비 완료 (H시)", "방어 준비 완료 (H시)", [])}{' '}
                <input placeholder="예: D일 18:00 (진지 편성 완료)" style={{ height: "46px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "15px", color: "#191F28" }} {...E("input:예: D일 18:00 (진지 편성 완료)", [])} />{A("input:예: D일 18:00 (진지 편성 완료)", [])}
              </label>{A("label#39", [])}
            </div>{A("div#37", [])}
            {' '}
            <div style={{ display: "flex", height: "36px", borderRadius: "10px", overflow: "hidden", fontSize: "13px", fontWeight: "600" }} {...E("div#40", [])}>
              <div style={{ flex: "1", background: "#3182F6", color: "#FFFFFF", display: "flex", alignItems: "center", padding: "0 12px" }} {...E("div#41", [])}>
                {T("대대 계획수립 1/3", "대대 계획수립 1/3", [])}
              </div>{A("div#41", [])}
              {' '}
              <div style={{ flex: "2", background: "#C9E2FF", color: "#027648", display: "flex", alignItems: "center", padding: "0 12px" }} {...E("div#42", [])}>
                {T("예하 중대 준비 2/3", "예하 중대 준비 2/3", [])}
              </div>{A("div#42", [])}
            </div>{A("div#40", [])}
          </section>{A("section#32", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 18px 12px" }} {...E("section#43", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#44", [])}>
              <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#45", [])}>
                {T("3", "3", [])}
              </span>{A("span#45", [])}
              {' '}
              <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#46", [])}>
                {T("준비명령", "준비명령", [])}
              </h2>{A("h2#46", [])}
              {' '}
              <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#47", [])}>
                {T("포함요소 · 평가방법: 추후 확정~2", "포함요소 · 평가방법: 추후 확정", [])}
              </span>{A("span#47", [])}
            </div>{A("div#44", [])}
            {' '}
            <input aria-label="예상 임무 및 작전 유형" placeholder="상급부대 계획·명령에서 파악한 예상 임무 · 작전 유형" style={{ height: "46px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "15px", color: "#191F28" }} {...E("input:예상 임무 및 작전 유형", [])} />{A("input:예상 임무 및 작전 유형", [])}
            {' '}
            <textarea aria-label="준비 지시" rows="2" placeholder="예하 부대가 지금 시작해야 할 준비 (이동 · 정찰 · 보급)" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:준비 지시", [])} />{A("textarea:준비 지시", [])}
          </section>{A("section#43", [])}
          {' '}
          <div style={{ display: "flex", gap: "12px", flex: "1", minHeight: "0" }} {...E("div#48", [])}>
            <section style={{ flex: "1", minWidth: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "2px", padding: "10px 16px" }} {...E("section#49", [])}>
              <h2 style={{ margin: "0 0 4px", fontSize: "15px" }} {...E("h2#50", [])}>
                {T("단계별 산출물", "단계별 산출물", [])}
              </h2>{A("h2#50", [])}
              {' '}
              {(v.progress || []).map((p, p_i) => (
                <Fragment key={p_i}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minHeight: "26px", fontSize: "13px" }} {...E("div#51", [p_i])}>
                    <span style={{ width: "18px", fontFamily: "'IBM Plex Mono', monospace", color: "#4E5968" }} {...E("span#52", [p_i])}>
                      {p.n}
                    </span>{A("span#52", [p_i])}
                    {' '}
                    <span style={{ flex: "1" }} {...E("span#53", [p_i])}>
                      {p.name}
                    </span>{A("span#53", [p_i])}
                    {' '}
                    <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#54", [p_i])}>
                      {p.count}
                    </span>{A("span#54", [p_i])}
                  </div>{A("div#51", [p_i])}
                </Fragment>
              ))}
            </section>{A("section#49", [])}
            {' '}
            <section style={{ flex: "1", minWidth: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "2px", padding: "10px 16px" }} {...E("section#55", [])}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "4px" }} {...E("div#56", [])}>
                <h2 style={{ margin: "0", fontSize: "15px" }} {...E("h2#57", [])}>
                  {T("작성할 도/서식 8종", "작성할 도/서식 8종", [])}
                </h2>{A("h2#57", [])}
                {' '}
                <a href="DefLibrary.dc.html" style={{ fontSize: "12px" }} {...E("a:보관함", [])}>
                  {T("보관함", "보관함", [])}
                </a>{A("a:보관함", [])}
              </div>{A("div#56", [])}
              {' '}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0 10px" }} {...E("div#58", [])}>
                {(v.layers || []).map((l, l_i) => (
                  <Fragment key={l_i}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "30px", fontSize: "13px" }} {...E("div#59", [l_i])}>
                      <span style={{ flex: "none", width: "10px", height: "10px", borderRadius: "50%", border: "1.5px solid #B0B8C1" }} {...E("span#60", [l_i])} />{A("span#60", [l_i])}
                      {' '}
                      <span style={{ flex: "1" }} {...E("span#61", [l_i])}>
                        {l.name}
                      </span>{A("span#61", [l_i])}
                    </div>{A("div#59", [l_i])}
                  </Fragment>
                ))}
              </div>{A("div#58", [])}
              {' '}
              <span style={{ fontSize: "11px", color: "#4E5968", marginTop: "4px" }} {...E("span#62", [])}>
                {T("모든 전투수행기능의 도/서식을 작성합니다.", "모든 전투수행기능의 도/서식을 작성합니다.", [])}
              </span>{A("span#62", [])}
            </section>{A("section#55", [])}
          </div>{A("div#48", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#63", [])}>
          <span style={{ flex: "1", fontSize: "13px", color: "#4E5968" }} {...E("span#64", [])}>
            {T("입력 내용은 단말에 자동 저장되고, 교내망 접속 시 동기화됩니다.", "입력 내용은 단말에 자동 저장되고, 교내망 접속 시 동기화됩니다.", [])}
          </span>{A("span#64", [])}
          {' '}
          <a href="DefMission.dc.html" style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:작성 시작 · 임무분석", [])}>
            {T("작성 시작 · 임무분석", "작성 시작 · 임무분석", [])}
          </a>{A("a:작성 시작 · 임무분석", [])}
        </footer>{A("footer#63", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefMain.defaultProps = defaultProps;
