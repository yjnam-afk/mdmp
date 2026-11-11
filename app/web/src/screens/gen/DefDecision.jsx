// GENERATED from DefDecision.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefDecision extends DCLogic {
  constructor(props) { super(props); this.state = { mode: 0 }; }
  renderVals() {
    const s = this.state;
    return {
      modes: ['순위법', '점수법'].map((n, i) => ({ name: n, pick: () => this.setState({ mode: i }), bg: s.mode === i ? '#3182F6' : '#FFFFFF', fg: s.mode === i ? '#FFFFFF' : '#191F28', fw: s.mode === i ? '600' : '400', bl: i === 0 ? 'none' : '1px solid #D1D6DB' })),
      cois: [1, 2, 3].map((n) => ({ n })),
      chips: ['지휘관 계획지침', '방어작전 원칙', '전투수행기능', '방책 특성(적합성·효율성·차별성·실현가능성)'].map((x) => ({ name: x })),
      rows: ["[평가요소 1] 예: 지휘관 계획지침 — 종심 · 시간 확보", "[평가요소 2] 예: 방어작전 원칙 — 상호지원 · 종심", "[평가요소 3] 예: 전투수행기능 — 장애물 · 화력 통합", "[평가요소 4] 예: 전투수행기능 — 정보 지원", "[평가요소 5] 예: 전투수행기능 — 역습 융통성"].map((x) => ({ ph: x, w: '20' }))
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
        <DefRail active={"5,6"} hintSize={["800px","140px"]} {...E("dc-import#2", [])} />{A("dc-import#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }} {...E("main#3", [])}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }} {...E("div#4", [])}>
            <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700", flex: "1" }} {...E("h1#5", [])}>
              {T("5~6단계 · 방책비교 · 방책승인", "5~6단계 · 방책비교 · 방책승인", [])}{' '}
              <span style={{ fontSize: "13px", fontWeight: "500", color: "#4E5968" }} {...E("span#6", [])}>
                {T("COA Comparison &amp; Approval", "COA Comparison & Approval", [])}
              </span>{A("span#6", [])}
            </h1>{A("h1#5", [])}
            {' '}
            <div style={{ display: "flex", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden" }} {...E("div#7", [])}>
              {(v.modes || []).map((m, m_i) => (
                <Fragment key={m_i}>
                  <button onClick={m.pick} style={{ height: "44px", padding: "0 14px", border: "none", borderLeft: m.bl, background: m.bg, color: m.fg, fontSize: "14px", fontWeight: m.fw }} {...E("button#8", [m_i])}>
                    {m.name}
                  </button>{A("button#8", [m_i])}
                </Fragment>
              ))}
            </div>{A("div#7", [])}
          </div>{A("div#4", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", padding: "10px 18px 12px", gap: "6px" }} {...E("section#9", [])}>
            <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#10", [])}>
              {T("1. 방책별 장점 · 단점", "1. 방책별 장점 · 단점", [])}
            </h2>{A("h2#10", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("div#11", [])}>
              {(v.cois || []).map((k, k_i) => (
                <Fragment key={k_i}>
                  <div style={{ border: "1px solid #E5E8EB", borderRadius: "12px", padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("div#12", [k_i])}>
                    <span style={{ fontSize: "14px", fontWeight: "700" }} {...E("span#13", [k_i])}>
                      방책 {k.n}
                    </span>{A("span#13", [k_i])}
                    {' '}
                    <textarea aria-label={`방책 ${k.n} 장점`} rows="2" placeholder="장점" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", borderColor: "#90C2FF", background: "#F9FAFB" }} {...E("textarea#14", [k_i])} />{A("textarea#14", [k_i])}
                    {' '}
                    <textarea aria-label={`방책 ${k.n} 단점`} rows="2" placeholder="단점" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", borderColor: "#FEAFB4", background: "#F9FAFB" }} {...E("textarea#15", [k_i])} />{A("textarea#15", [k_i])}
                  </div>{A("div#12", [k_i])}
                </Fragment>
              ))}
            </div>{A("div#11", [])}
          </section>{A("section#9", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", padding: "10px 18px 12px", gap: "6px" }} {...E("section#16", [])}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }} {...E("div#17", [])}>
              <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#18", [])}>
                {T("2. 평가요소 · 가중치 비교표", "2. 평가요소 · 가중치 비교표", [])}
              </h2>{A("h2#18", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#19", [])}>
                {T("출처: 지휘관 계획지침 · 방어작전 원칙 · 전투수행기능", "출처: 지휘관 계획지침 · 방어작전 원칙 · 전투수행기능", [])}
              </span>{A("span#19", [])}
            </div>{A("div#17", [])}
            {' '}
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} {...E("div#20", [])}>
              {(v.chips || []).map((h, h_i) => (
                <Fragment key={h_i}>
                  <button style={{ height: "36px", padding: "0 12px", borderRadius: "999px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "12px" }} {...E("button#21", [h_i])}>
                    + {h.name}
                  </button>{A("button#21", [h_i])}
                </Fragment>
              ))}
            </div>{A("div#20", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 64px repeat(3, 72px)", gap: "6px", fontSize: "12px", fontWeight: "600", color: "#4E5968" }} {...E("div#22", [])}>
              <span {...E("span#23", [])}>
                {T("평가요소", "평가요소", [])}
              </span>{A("span#23", [])}
              <span {...E("span#24", [])}>
                {T("가중치", "가중치", [])}
              </span>{A("span#24", [])}
              <span {...E("span#25", [])}>
                {T("방책 1", "방책 1", [])}
              </span>{A("span#25", [])}
              <span {...E("span#26", [])}>
                {T("방책 2", "방책 2", [])}
              </span>{A("span#26", [])}
              <span {...E("span#27", [])}>
                {T("방책 3", "방책 3", [])}
              </span>{A("span#27", [])}
            </div>{A("div#22", [])}
            {' '}
            {(v.rows || []).map((r, r_i) => (
              <Fragment key={r_i}>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 64px repeat(3, 72px)", gap: "6px", alignItems: "center" }} {...E("div#28", [r_i])}>
                  <input aria-label="평가요소" placeholder={r.ph} style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "13px" }} {...E("input:평가요소", [r_i])} />{A("input:평가요소", [r_i])}
                  {' '}
                  <input aria-label="가중치" inputMode="numeric" defaultValue={r.w} style={{ height: "44px", boxSizing: "border-box", padding: "0 6px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }} {...E("input:가중치", [r_i])} />{A("input:가중치", [r_i])}
                  {' '}
                  <input aria-label="방책 1" inputMode="numeric" style={{ height: "44px", boxSizing: "border-box", padding: "0 6px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }} {...E("input:방책 1", [r_i])} />{A("input:방책 1", [r_i])}
                  {' '}
                  <input aria-label="방책 2" inputMode="numeric" style={{ height: "44px", boxSizing: "border-box", padding: "0 6px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }} {...E("input:방책 2", [r_i])} />{A("input:방책 2", [r_i])}
                  {' '}
                  <input aria-label="방책 3" inputMode="numeric" style={{ height: "44px", boxSizing: "border-box", padding: "0 6px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace" }} {...E("input:방책 3", [r_i])} />{A("input:방책 3", [r_i])}
                </div>{A("div#28", [r_i])}
              </Fragment>
            ))}
            {' '}
            <button style={{ height: "40px", borderRadius: "10px", border: "1px dashed #B0B8C1", background: "transparent", fontSize: "13px", color: "#4E5968" }} {...E("button:+ 평가요소 추가", [])}>
              {T("+ 평가요소 추가", "+ 평가요소 추가", [])}
            </button>{A("button:+ 평가요소 추가", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 64px repeat(3, 72px)", gap: "6px", alignItems: "center", borderTop: "2px solid #191F28", paddingTop: "8px" }} {...E("div#29", [])}>
              <span style={{ fontSize: "14px", fontWeight: "700" }} {...E("span#30", [])}>
                {T("총계 (Total)", "총계 (Total)", [])}
              </span>{A("span#30", [])}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", textAlign: "center", fontSize: "14px" }} {...E("span#31", [])}>
                {T("100", "100", [])}
              </span>{A("span#31", [])}
              {' '}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", textAlign: "center", fontSize: "15px", fontWeight: "700" }} {...E("span#32", [])}>
                {T("0", "0", [])}
              </span>{A("span#32", [])}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", textAlign: "center", fontSize: "15px", fontWeight: "700" }} {...E("span#33", [])}>
                {T("0~2", "0", [])}
              </span>{A("span#33", [])}
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", textAlign: "center", fontSize: "15px", fontWeight: "700" }} {...E("span#34", [])}>
                {T("0~3", "0", [])}
              </span>{A("span#34", [])}
            </div>{A("div#29", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 64px repeat(3, 72px)", gap: "6px", alignItems: "center" }} {...E("div#35", [])}>
              <span style={{ fontSize: "14px", fontWeight: "700" }} {...E("span#36", [])}>
                {T("우선순위", "우선순위", [])}
              </span>{A("span#36", [])}
              <span {...E("span#37", [])} />{A("span#37", [])}
              {' '}
              <span style={{ textAlign: "center", fontSize: "14px", color: "#4E5968" }} {...E("span#38", [])}>
                {T("-", "-", [])}
              </span>{A("span#38", [])}
              <span style={{ textAlign: "center", fontSize: "14px", color: "#4E5968" }} {...E("span#39", [])}>
                {T("-~2", "-", [])}
              </span>{A("span#39", [])}
              <span style={{ textAlign: "center", fontSize: "14px", color: "#4E5968" }} {...E("span#40", [])}>
                {T("-~3", "-", [])}
              </span>{A("span#40", [])}
            </div>{A("div#35", [])}
            {' '}
            <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#41", [])}>
              {T("순위법: 평가요소별 방책 순위를 기입 후 합산 · 점수법: 가중치 × 점수. 합계가 가장 유리한 방책이 1순위입니다.", "순위법: 평가요소별 방책 순위를 기입 후 합산 · 점수법: 가중치 × 점수. 합계가 가장 유리한 방책이 1순위입니다.", [])}
            </span>{A("span#41", [])}
          </section>{A("section#16", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", padding: "10px 18px 12px", gap: "6px", flex: "1", minHeight: "0" }} {...E("section#42", [])}>
            <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#43", [])}>
              {T("3. 방책승인", "3. 방책승인", [])}
            </h2>{A("h2#43", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px", flex: "1", minHeight: "0" }} {...E("div#44", [])}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#45", [])}>
                {T("건의 방책 · 근거", "건의 방책 · 근거", [])}
                <textarea style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", flex: "1", minHeight: "70px" }} placeholder="추천 방책과 비교 결과 근거" {...E("textarea:추천 방책과 비교 결과 근거", [])} />{A("textarea:추천 방책과 비교 결과 근거", [])}
              </label>{A("label#45", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#46", [])}>
                {T("지휘관 결심", "지휘관 결심", [])}
                <textarea style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", flex: "1", minHeight: "70px" }} placeholder="승인 방책 · 결심 사항" {...E("textarea:승인 방책 · 결심 사항", [])} />{A("textarea:승인 방책 · 결심 사항", [])}
              </label>{A("label#46", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#47", [])}>
                {T("조정 · 보완된 방책 사항", "조정 · 보완된 방책 사항", [])}
                <textarea style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", flex: "1", minHeight: "70px" }} placeholder="지휘관 조정 · 보완 사항" {...E("textarea:지휘관 조정 · 보완 사항", [])} />{A("textarea:지휘관 조정 · 보완 사항", [])}
              </label>{A("label#47", [])}
            </div>{A("div#44", [])}
          </section>{A("section#42", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#48", [])}>
          <a href="DefWargame.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:이전 · 방책분석", [])}>
            {T("이전 · 방책분석", "이전 · 방책분석", [])}
          </a>{A("a:이전 · 방책분석", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#4E5968" }} {...E("span#49", [])}>
            {T("조정 · 보완된 방책 사항은 7단계 명령에 반영됩니다", "조정 · 보완된 방책 사항은 7단계 명령에 반영됩니다", [])}
          </span>{A("span#49", [])}
          {' '}
          <a href="DefOrder.dc.html" style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:다음 · 명령 완성", [])}>
            {T("다음 · 명령 완성", "다음 · 명령 완성", [])}
          </a>{A("a:다음 · 명령 완성", [])}
        </footer>{A("footer#48", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefDecision.defaultProps = defaultProps;
