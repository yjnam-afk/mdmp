// GENERATED from DefMission.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefMission extends DCLogic {
  constructor(props) { super(props); this.state = { src: 1, tmt: 0 }; }
  renderVals() {
    const s = this.state;
    const T = ["고수", "저지", "지연", "차단", "방어", "역습", "확보"];
    const S = ['지휘관 최초 계획지침', '상급부대 작전계획·명령', '현행작전평가 결과'];
    return {
      srcTabs: S.map((n, i) => ({ name: n, pick: () => this.setState({ src: i }), bg: s.src === i ? '#E8F3FF' : '#FFFFFF', bd: s.src === i ? '2px solid #3182F6' : '1px solid #D1D6DB', fw: s.src === i ? '700' : '500' })),
      src0: s.src === 0, src1: s.src === 1, src2: s.src === 2,
      tmt: T.map((n, i) => ({ name: n, on: s.tmt === i, pick: () => this.setState({ tmt: i }), bg: s.tmt === i ? '#191F28' : '#FFFFFF', fg: s.tmt === i ? '#FFFFFF' : '#191F28', bd: s.tmt === i ? '#191F28' : '#D1D6DB', fw: s.tmt === i ? '700' : '500' }))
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
        <DefRail active={"2"} hintSize={["800px","140px"]} {...E("dc-import#2", [])} />{A("dc-import#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }} {...E("main#3", [])}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }} {...E("div#4", [])}>
            <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700" }} {...E("h1#5", [])}>
              {T("2단계 · 임무분석", "2단계 · 임무분석", [])}
            </h1>{A("h1#5", [])}
            {' '}
            <span style={{ fontSize: "13px", color: "#4E5968", flex: "1" }} {...E("span#6", [])}>
              {T("최초 지휘관 의도 · 방책수립 방향 제시를 위한 지휘관 이해도 제고", "최초 지휘관 의도 · 방책수립 방향 제시를 위한 지휘관 이해도 제고", [])}
            </span>{A("span#6", [])}
            {' '}
            <span style={{ padding: "3px 10px", borderRadius: "999px", background: "#FFE0B0", color: "#C24700", fontSize: "12px", fontWeight: "600" }} {...E("span#7", [])}>
              {T("필수 산출물 0 / 6", "필수 산출물 0 / 6", [])}
            </span>{A("span#7", [])}
          </div>{A("div#4", [])}
          {' '}
          <section aria-label="주요 활용자료" style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "8px", padding: "10px 18px 12px" }} {...E("section:주요 활용자료", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#8", [])}>
              <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#9", [])}>
                {T("주요 활용자료 (Key Inputs)", "주요 활용자료 (Key Inputs)", [])}
              </h2>{A("h2#9", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#10", [])}>
                {T("링크를 눌러 원문을 열람합니다", "링크를 눌러 원문을 열람합니다", [])}
              </span>{A("span#10", [])}
            </div>{A("div#8", [])}
            {' '}
            <div role="tablist" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "6px" }} {...E("div#11", [])}>
              {(v.srcTabs || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <button role="tab" onClick={t.pick} style={{ height: "44px", borderRadius: "10px", fontSize: "14px", fontWeight: t.fw, background: t.bg, color: "#191F28", border: t.bd }} {...E("button#12", [t_i])}>
                    {t.name}
                  </button>{A("button#12", [t_i])}
                </Fragment>
              ))}
            </div>{A("div#11", [])}
            {' '}
            {v.src0 ? (
              <>
                <div style={{ minHeight: "112px", boxSizing: "border-box", padding: "10px 12px", borderRadius: "10px", background: "#F2F4F6", display: "flex", flexDirection: "column", gap: "6px", fontSize: "14px", lineHeight: "1.6" }} {...E("div#13", [])}>
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#14", [])}>
                    {T("1단계 산출물 · 연결됨", "1단계 산출물 · 연결됨", [])}
                  </span>{A("span#14", [])}
                  {' '}
                  <span {...E("span#15", [])}>
                    {T("[지휘관 최초 계획지침 본문이 표시됩니다]", "[지휘관 최초 계획지침 본문이 표시됩니다]", [])}
                  </span>{A("span#15", [])}
                  {' '}
                  <a href="DefMain.dc.html" style={{ fontSize: "13px" }} {...E("a:1단계에서 열기", [])}>
                    {T("1단계에서 열기", "1단계에서 열기", [])}
                  </a>{A("a:1단계에서 열기", [])}
                </div>{A("div#13", [])}
              </>
            ) : null}
            {' '}
            {v.src1 ? (
              <>
                <div style={{ minHeight: "112px", boxSizing: "border-box", padding: "8px 12px", borderRadius: "10px", background: "#F2F4F6", display: "flex", flexDirection: "column", gap: "6px" }} {...E("div#16", [])}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "4px 20px", fontSize: "13px", lineHeight: "1.6" }} {...E("div#17", [])}>
                    <div {...E("div#18", [])}>
                      <strong {...E("strong#19", [])}>
                        {T("1. 상황", "1. 상황", [])}
                      </strong>{A("strong#19", [])}
                      {' '}{T("가. 적 [적 상황 본문] 나. 우군 [인접 부대 본문]", "가. 적 [적 상황 본문] 나. 우군 [인접 부대 본문]", [])}
                    </div>{A("div#18", [])}
                    {' '}
                    <div {...E("div#20", [])}>
                      <strong {...E("strong#21", [])}>
                        {T("3. 실시", "3. 실시", [])}
                      </strong>{A("strong#21", [])}
                      {' '}{T("나. 예하부대 과업 제[ ]대대:", "나. 예하부대 과업 제[ ]대대:", [])}{' '}
                      <span style={{ background: "#FFF3E0" }} {...E("span#22", [])}>
                        {T("[대대 과업 문장]", "[대대 과업 문장]", [])}
                      </span>{A("span#22", [])}
                    </div>{A("div#20", [])}
                    {' '}
                    <div {...E("div#23", [])}>
                      <strong {...E("strong#24", [])}>
                        {T("2. 임무", "2. 임무", [])}
                      </strong>{A("strong#24", [])}
                      {' '}{T("[연대 임무 진술]", "[연대 임무 진술]", [])}
                    </div>{A("div#23", [])}
                    {' '}
                    <div {...E("div#25", [])}>
                      {T("가. 작전개념", "가. 작전개념", [])}{' '}
                      <span style={{ background: "#C9E2FF" }} {...E("span#26", [])}>
                        {T("[연대장 의도 — 목적 · 핵심과업 · 최종상태]", "[연대장 의도 — 목적 · 핵심과업 · 최종상태]", [])}
                      </span>{A("span#26", [])}
                    </div>{A("div#25", [])}
                  </div>{A("div#17", [])}
                  {' '}
                  <div style={{ fontSize: "12px", color: "#4E5968" }} {...E("div#27", [])}>
                    {T("펜으로 문장에 밑줄이나 형광 표시를 하면 아래 분석표로 옮겨집니다.", "펜으로 문장에 밑줄이나 형광 표시를 하면 아래 분석표로 옮겨집니다.", [])}
                  </div>{A("div#27", [])}
                </div>{A("div#16", [])}
              </>
            ) : null}
            {' '}
            {v.src2 ? (
              <>
                <div style={{ minHeight: "112px", boxSizing: "border-box", padding: "10px 12px", borderRadius: "10px", background: "#F2F4F6", display: "flex", flexDirection: "column", gap: "6px", fontSize: "14px", lineHeight: "1.6" }} {...E("div#28", [])}>
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#29", [])}>
                    {T("현행작전평가 결과 · 링크", "현행작전평가 결과 · 링크", [])}
                  </span>{A("span#29", [])}
                  {' '}
                  <span {...E("span#30", [])}>
                    {T("[현행작전평가 요약 — 아군 전투력 · 진행 중인 작전 · 가용 자산]", "[현행작전평가 요약 — 아군 전투력 · 진행 중인 작전 · 가용 자산]", [])}
                  </span>{A("span#30", [])}
                </div>{A("div#28", [])}
              </>
            ) : null}
          </section>{A("section:주요 활용자료", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "8px", padding: "10px 18px 12px" }} {...E("section#31", [])}>
            <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#32", [])}>
              {T("과업 분석", "과업 분석", [])}{' '}
              <span style={{ fontSize: "12px", fontWeight: "500", color: "#4E5968" }} {...E("span#33", [])}>
                {T("· 명시 · 추정 · 필수과업", "· 명시 · 추정 · 필수과업", [])}
              </span>{A("span#33", [])}
            </h2>{A("h2#32", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("div#34", [])}>
              <div style={{ border: "1px solid #F2F4F6", borderRadius: "10px", padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px", minHeight: "112px" }} {...E("div#35", [])}>
                <div style={{ fontSize: "13px", fontWeight: "600" }} {...E("div#36", [])}>
                  {T("명시과업", "명시과업", [])}
                </div>{A("div#36", [])}
                {' '}
                <div style={{ padding: "6px 10px", borderRadius: "8px", background: "#FFF3E0", fontSize: "13px" }} {...E("div#37", [])}>
                  {T("[표시한 과업]", "[표시한 과업]", [])}
                </div>{A("div#37", [])}
                {' '}
                <button style={{ height: "40px", borderRadius: "8px", border: "1px dashed #B0B8C1", background: "transparent", fontSize: "13px", color: "#4E5968" }} {...E("button:+ 과업 추가", [])}>
                  {T("+ 과업 추가", "+ 과업 추가", [])}
                </button>{A("button:+ 과업 추가", [])}
              </div>{A("div#35", [])}
              {' '}
              <div style={{ border: "1px solid #F2F4F6", borderRadius: "10px", padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("div#38", [])}>
                <div style={{ fontSize: "13px", fontWeight: "600" }} {...E("div#39", [])}>
                  {T("추정과업", "추정과업", [])}
                </div>{A("div#39", [])}
                {' '}
                <div style={{ fontSize: "12px", color: "#4E5968" }} {...E("div#40", [])}>
                  {T("명시되지 않았으나 수행해야 하는 과업", "명시되지 않았으나 수행해야 하는 과업", [])}
                </div>{A("div#40", [])}
                {' '}
                <button style={{ height: "40px", borderRadius: "8px", border: "1px dashed #B0B8C1", background: "transparent", fontSize: "13px", color: "#4E5968" }} {...E("button:+ 과업 추가~2", [])}>
                  {T("+ 과업 추가~2", "+ 과업 추가", [])}
                </button>{A("button:+ 과업 추가~2", [])}
              </div>{A("div#38", [])}
              {' '}
              <div style={{ border: "1.5px solid #3182F6", borderRadius: "10px", padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px", background: "#F2F4F6" }} {...E("div#41", [])}>
                <div style={{ fontSize: "13px", fontWeight: "600", color: "#027648" }} {...E("div#42", [])}>
                  {T("필수과업", "필수과업", [])}
                </div>{A("div#42", [])}
                {' '}
                <div style={{ fontSize: "12px", color: "#4E5968" }} {...E("div#43", [])}>
                  {T("과업 카드를 끌어와 지정", "과업 카드를 끌어와 지정", [])}
                </div>{A("div#43", [])}
              </div>{A("div#41", [])}
            </div>{A("div#34", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", paddingTop: "6px", borderTop: "1px solid #F2F4F6" }} {...E("div#44", [])}>
              <span style={{ fontSize: "12px", fontWeight: "600", marginRight: "2px" }} {...E("span#45", [])}>
                {T("전술임무과업", "전술임무과업", [])}{' '}
                <span style={{ fontWeight: "400", color: "#4E5968" }} {...E("span#46", [])}>
                  {T("(예시 · 교리 목록으로 교체)", "(예시 · 교리 목록으로 교체)", [])}
                </span>{A("span#46", [])}
              </span>{A("span#45", [])}
              {' '}
              {(v.tmt || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <button onClick={t.pick} aria-pressed={t.on} style={{ height: "40px", padding: "0 12px", borderRadius: "999px", fontSize: "13px", fontWeight: t.fw, background: t.bg, color: t.fg, border: `1.5px solid ${t.bd}` }} {...E("button#47", [t_i])}>
                    {t.name}
                  </button>{A("button#47", [t_i])}
                </Fragment>
              ))}
              {' '}
              <input aria-label="과업 목적" placeholder="과업 목적 (왜 이 과업을 수행하는가)" style={{ flex: "1", minWidth: "160px", height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:과업 목적", [])} />{A("input:과업 목적", [])}
            </div>{A("div#44", [])}
          </section>{A("section#31", [])}
          {' '}
          <section style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "12px" }} {...E("section#48", [])}>
            <label style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 14px", fontSize: "14px", fontWeight: "600" }} {...E("label#49", [])}>
              {T("1) 준수사항", "1) 준수사항", [])}{' '}
              <span style={{ fontSize: "11px", fontWeight: "400", color: "#4E5968" }} {...E("span#50", [])}>
                {T("(해야 할 것)", "(해야 할 것)", [])}
              </span>{A("span#50", [])}
              {' '}
              <textarea rows="3" placeholder="예: 시간 · 통제선 준수" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", fontWeight: "400" }} {...E("textarea:예: 시간 · 통제선 준수", [])} />{A("textarea:예: 시간 · 통제선 준수", [])}
            </label>{A("label#49", [])}
            {' '}
            <label style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 14px", fontSize: "14px", fontWeight: "600" }} {...E("label#51", [])}>
              {T("2) 금지사항", "2) 금지사항", [])}{' '}
              <span style={{ fontSize: "11px", fontWeight: "400", color: "#4E5968" }} {...E("span#52", [])}>
                {T("(하지 말 것)", "(하지 말 것)", [])}
              </span>{A("span#52", [])}
              {' '}
              <textarea rows="3" placeholder="예: 사격 금지 지역" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", fontWeight: "400" }} {...E("textarea:예: 사격 금지 지역", [])} />{A("textarea:예: 사격 금지 지역", [])}
            </label>{A("label#51", [])}
            {' '}
            <label style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 14px", fontSize: "14px", fontWeight: "600" }} {...E("label#53", [])}>
              {T("3) 사실 및 가정", "3) 사실 및 가정", [])}{' '}
              <textarea rows="3" placeholder="확인된 사실 · 확인되지 않은 가정" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none", fontWeight: "400" }} {...E("textarea:확인된 사실 · 확인되지 않은 가정", [])} />{A("textarea:확인된 사실 · 확인되지 않은 가정", [])}
            </label>{A("label#53", [])}
          </section>{A("section#48", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "8px", padding: "10px 18px 12px", flex: "1", minHeight: "0" }} {...E("section#54", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#55", [])}>
              <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#56", [])}>
                {T("임무진술 (Mission Statement)", "임무진술 (Mission Statement)", [])}
              </h2>{A("h2#56", [])}
              {' '}
              <span style={{ fontSize: "13px", color: "#E45600", fontWeight: "600" }} {...E("span#57", [])}>
                {T("5W 요소 0 / 5", "5W 요소 0 / 5", [])}
              </span>{A("span#57", [])}
            </div>{A("div#55", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#58", [])}>
              {T("문제규정 (Problem Statement)", "문제규정 (Problem Statement)", [])}{' '}
              <input placeholder="해결해야 할 핵심 문제를 한 문장으로" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:해결해야 할 핵심 문제를 한 문장으로", [])} />{A("input:해결해야 할 핵심 문제를 한 문장으로", [])}
            </label>{A("label#58", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "8px" }} {...E("div#59", [])}>
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#60", [])}>
                {T("누가", "누가", [])}
                <input placeholder="부대" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:부대", [])} />{A("input:부대", [])}
              </label>{A("label#60", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#61", [])}>
                {T("언제", "언제", [])}
                <input placeholder="방어 준비 시한" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:방어 준비 시한", [])} />{A("input:방어 준비 시한", [])}
              </label>{A("label#61", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#62", [])}>
                {T("어디서", "어디서", [])}
                <input placeholder="방어 지역 · 지형" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:방어 지역 · 지형", [])} />{A("input:방어 지역 · 지형", [])}
              </label>{A("label#62", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#63", [])}>
                {T("무엇을", "무엇을", [])}
                <input placeholder="필수과업" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:필수과업", [])} />{A("input:필수과업", [])}
              </label>{A("label#63", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#64", [])}>
                {T("왜", "왜", [])}
                <input placeholder="목적" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:목적", [])} />{A("input:목적", [])}
              </label>{A("label#64", [])}
            </div>{A("div#59", [])}
            {' '}
            <div style={{ padding: "8px 12px", borderRadius: "10px", background: "#F2F4F6", fontSize: "14px", lineHeight: "1.5", color: "#4E5968" }} {...E("div#65", [])}>
              {T("[누가]은(는) [언제] [어디서] [무엇을] 하여 [왜] 한다.", "[누가]은(는) [언제] [어디서] [무엇을] 하여 [왜] 한다.", [])}
            </div>{A("div#65", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px", flex: "1", minHeight: "0" }} {...E("div#66", [])}>
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968", minHeight: "0" }} {...E("label#67", [])}>
                {T("최초 지휘관 의도", "최초 지휘관 의도", [])}
                <span style={{ fontSize: "10px" }} {...E("span#68", [])}>
                  {T("Initial Commander's Intent", "Initial Commander's Intent", [])}
                </span>{A("span#68", [])}
                {' '}
                <textarea placeholder="목적 · 핵심과업 · 최종상태" style={{ flex: "1", minHeight: "52px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:목적 · 핵심과업 · 최종상태", [])} />{A("textarea:목적 · 핵심과업 · 최종상태", [])}
              </label>{A("label#67", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968", minHeight: "0" }} {...E("label#69", [])}>
                {T("수정된 지휘관 계획지침", "수정된 지휘관 계획지침", [])}
                <span style={{ fontSize: "10px" }} {...E("span#70", [])}>
                  {T("Revised Commander's Planning Guidance", "Revised Commander's Planning Guidance", [])}
                </span>{A("span#70", [])}
                {' '}
                <textarea placeholder="방책수립 방향" style={{ flex: "1", minHeight: "52px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:방책수립 방향", [])} />{A("textarea:방책수립 방향", [])}
              </label>{A("label#69", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968", minHeight: "0" }} {...E("label#71", [])}>
                {T("최초 CCIR · EEFI", "최초 CCIR · EEFI", [])}
                <span style={{ fontSize: "10px" }} {...E("span#72", [])}>
                  {T("Initial CCIRs and EEFIs", "Initial CCIRs and EEFIs", [])}
                </span>{A("span#72", [])}
                {' '}
                <textarea placeholder="지휘관 중요정보요구 · 아군 필수 보호정보" style={{ flex: "1", minHeight: "52px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:지휘관 중요정보요구 · 아군 필수 보호정보", [])} />{A("textarea:지휘관 중요정보요구 · 아군 필수 보호정보", [])}
              </label>{A("label#71", [])}
            </div>{A("div#66", [])}
          </section>{A("section#54", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#73", [])}>
          <a href="DefMain.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:이전 · 계획·명령수령", [])}>
            {T("이전 · 계획·명령수령", "이전 · 계획·명령수령", [])}
          </a>{A("a:이전 · 계획·명령수령", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "12px", color: "#4E5968" }} {...E("span#74", [])}>
            {T("필수 산출물 6종: 문제규정 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI · 사실·가정·제한사항 · 과업 목록", "필수 산출물 6종: 문제규정 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI · 사실·가정·제한사항 · 과업 목록", [])}
          </span>{A("span#74", [])}
          {' '}
          <a href="DefCOA.dc.html" style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:다음 · 방책수립", [])}>
            {T("다음 · 방책수립", "다음 · 방책수립", [])}
          </a>{A("a:다음 · 방책수립", [])}
        </footer>{A("footer#73", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefMission.defaultProps = defaultProps;
