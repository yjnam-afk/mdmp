// GENERATED from DefOrder.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefOrder extends DCLogic {
  constructor(props) { super(props); this.state = { item: 2, fw: 0, a: [true, true, true, true, true, false, false] }; }
  renderVals() {
    const s = this.state;
    const st = ['done', 'done', 'doing', 'todo', 'todo'];
    const names = ['1. 상황', '2. 임무', '3. 실시', '4. 지속지원', '5. 지휘통신'];
    const dotMap = { done: ['#3182F6', '#3182F6'], doing: ['#FFBD51', '#ED6700'], todo: ['transparent', '#B0B8C1'] };
    const lay = ['전투편성표', '정보', '기동', '화력', '방호', '지속지원', '지휘 · 통제'];
    const stat = ["v1 · 작성됨", "v1 · 작성됨", "v3 · 작성됨", "v1 · 작성됨", "v2 · 작성됨", "미작성", "미작성"];
    const FW = [["시/공간적 구분", ["경계지역 작전", "주방어지역 작전", "예비진지 · 역습"]], ["전투력 할당에 의한 구분", ["주노력 부대", "보조노력 부대", "예비"]], ["작전목적에 의한 구분", ["결정적 작전", "여건조성 작전", "전투력 지속 작전"]]];
    return {
      count: s.a.filter((x) => x).length,
      items: names.map((n, i) => ({ name: n, pick: () => this.setState({ item: i }), bg: s.item === i ? '#E8F3FF' : '#FFFFFF', border: s.item === i ? '2px solid #3182F6' : '1px solid #D1D6DB', fw: s.item === i ? '700' : '500', dot: dotMap[st[i]][0], dotB: dotMap[st[i]][1] })),
      fw: FW.map((f, i) => ({ name: f[0], pick: () => this.setState({ fw: i }), bg: s.fw === i ? '#E8F3FF' : '#FFFFFF', bd: s.fw === i ? '#3182F6' : '#D1D6DB', fw: s.fw === i ? '700' : '400' })),
      cells: FW[s.fw][1],
      attach: lay.map((l, i) => ({ n: i + 1, name: l, note: stat[i], on: s.a[i], box: s.a[i] ? '#3182F6' : '#FFFFFF', noteColor: stat[i] === '미작성' ? '#E45600' : '#4E5968', pick: () => { const a = s.a.slice(); a[i] = !a[i]; this.setState({ a: a }); } }))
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
        <DefRail active={"7"} hintSize={["800px","140px"]} {...E("dc-import#2", [])} />{A("dc-import#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }} {...E("main#3", [])}>
          <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700" }} {...E("h1#4", [])}>
            {T("7단계 · 명령 완성 및 하달", "7단계 · 명령 완성 및 하달", [])}{' '}
            <span style={{ fontSize: "13px", fontWeight: "500", color: "#4E5968" }} {...E("span#5", [])}>
              {T("Orders Production, Dissemination", "Orders Production, Dissemination", [])}
            </span>{A("span#5", [])}
          </h1>{A("h1#4", [])}
          {' '}
          <nav aria-label="작전명령 항" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "8px" }} {...E("nav:작전명령 항", [])}>
            {(v.items || []).map((i, i_i) => (
              <Fragment key={i_i}>
                <button onClick={i.pick} style={{ minHeight: "48px", padding: "4px 8px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: "14px", fontWeight: i.fw, background: i.bg, color: "#191F28", border: i.border }} {...E("button#6", [i_i])}>
                  <span style={{ flex: "none", width: "10px", height: "10px", borderRadius: "50%", background: i.dot, border: `1.5px solid ${i.dotB}` }} {...E("span#7", [i_i])} />{A("span#7", [i_i])}
                  {' '}
                  <span {...E("span#8", [i_i])}>
                    {i.name}
                  </span>{A("span#8", [i_i])}
                </button>{A("button#6", [i_i])}
              </Fragment>
            ))}
          </nav>{A("nav:작전명령 항", [])}
          {' '}
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }} {...E("div#9", [])}>
            <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "4px" }} {...E("span#10", [])}>
              {T("3. 실시", "3. 실시", [])}
            </span>{A("span#10", [])}
            {' '}
            <button style={{ height: "44px", padding: "0 16px", borderRadius: "22px", border: "1.5px solid #3182F6", background: "#E8F3FF", fontSize: "14px", fontWeight: "700" }} {...E("button:가. 작전개념", [])}>
              {T("가. 작전개념", "가. 작전개념", [])}
            </button>{A("button:가. 작전개념", [])}
            {' '}
            <button style={{ height: "44px", padding: "0 16px", borderRadius: "22px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "14px" }} {...E("button:나. 예하부대 과업", [])}>
              {T("나. 예하부대 과업", "나. 예하부대 과업", [])}
            </button>{A("button:나. 예하부대 과업", [])}
            {' '}
            <button style={{ height: "44px", padding: "0 16px", borderRadius: "22px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "14px" }} {...E("button:다. 협조지시", [])}>
              {T("다. 협조지시", "다. 협조지시", [])}
            </button>{A("button:다. 협조지시", [])}
          </div>{A("div#9", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", padding: "12px 18px", gap: "8px" }} {...E("section#11", [])}>
            <div style={{ border: "1px solid #C9E2FF", background: "#F2F4F6", borderRadius: "10px", padding: "8px 12px", display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#12", [])}>
              <span style={{ fontSize: "12px", color: "#2272EB", fontWeight: "600" }} {...E("span#13", [])}>
                {T("2단계 임무진술 · 3~6단계 조정 · 보완된 방책에서 연결됨", "2단계 임무진술 · 3~6단계 조정 · 보완된 방책에서 연결됨", [])}
              </span>{A("span#13", [])}
              {' '}
              <span style={{ fontSize: "14px" }} {...E("span#14", [])}>
                {T("[임무진술과 승인된 방책이 자동으로 표시됩니다]", "[임무진술과 승인된 방책이 자동으로 표시됩니다]", [])}
              </span>{A("span#14", [])}
            </div>{A("div#12", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("div#15", [])}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#16", [])}>
                {T("지휘관 의도 · 목적", "지휘관 의도 · 목적", [])}
                <textarea rows="2" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea#17", [])} />{A("textarea#17", [])}
              </label>{A("label#16", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#18", [])}>
                {T("주요과업 (Key Tasks)", "주요과업 (Key Tasks)", [])}
                <textarea rows="2" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea#19", [])} />{A("textarea#19", [])}
              </label>{A("label#18", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#20", [])}>
                {T("최종상태", "최종상태", [])}
                <textarea rows="2" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea#21", [])} />{A("textarea#21", [])}
              </label>{A("label#20", [])}
            </div>{A("div#15", [])}
            {' '}
            <div style={{ fontSize: "14px", fontWeight: "600" }} {...E("div#22", [])}>
              {T("작전개념", "작전개념", [])}
            </div>{A("div#22", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("div#23", [])}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#24", [])}>
                <span style={{ fontWeight: "600", color: "#191F28", fontSize: "13px" }} {...E("span#25", [])}>
                  {T("경계지역 작전", "경계지역 작전", [])}
                </span>{A("span#25", [])}
                <textarea rows="4" placeholder="경계부대 운용 · 적 전투력 약화" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:경계부대 운용 · 적 전투력 약화", [])} />{A("textarea:경계부대 운용 · 적 전투력 약화", [])}
              </label>{A("label#24", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#26", [])}>
                <span style={{ fontWeight: "600", color: "#191F28", fontSize: "13px" }} {...E("span#27", [])}>
                  {T("주방어지역 작전", "주방어지역 작전", [])}
                </span>{A("span#27", [])}
                <textarea rows="4" placeholder="주방어지역 부대 운용 · 화력 · 장애물" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:주방어지역 부대 운용 · 화력 · 장애물", [])} />{A("textarea:주방어지역 부대 운용 · 화력 · 장애물", [])}
              </label>{A("label#26", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#28", [])}>
                <span style={{ fontWeight: "600", color: "#191F28", fontSize: "13px" }} {...E("span#29", [])}>
                  {T("예비진지 · 역습", "예비진지 · 역습", [])}
                </span>{A("span#29", [])}
                <textarea rows="4" placeholder="예비진지 점령 · 역습 조건 · 방향" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:예비진지 점령 · 역습 조건 · 방향", [])} />{A("textarea:예비진지 점령 · 역습 조건 · 방향", [])}
              </label>{A("label#28", [])}
            </div>{A("div#23", [])}
          </section>{A("section#11", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", padding: "10px 18px 12px", gap: "2px", flex: "1", minHeight: "0" }} {...E("section#30", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "2px" }} {...E("div#31", [])}>
              <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#32", [])}>
                {T("부록 · 도/서식 첨부", "부록 · 도/서식 첨부", [])}
              </h2>{A("h2#32", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#33", [])}>
                {v.count} / 7 첨부 · 제출 시 버전 고정
              </span>{A("span#33", [])}
            </div>{A("div#31", [])}
            {' '}
            {(v.attach || []).map((a, a_i) => (
              <Fragment key={a_i}>
                <button onClick={a.pick} aria-pressed={a.on} style={{ minHeight: "44px", display: "flex", alignItems: "center", gap: "10px", border: "none", borderBottom: "1px solid #F2F4F6", background: "transparent", textAlign: "left", fontSize: "14px", padding: "0" }} {...E("button#34", [a_i])}>
                  <span style={{ flex: "none", width: "24px", height: "24px", borderRadius: "8px", boxSizing: "border-box", border: "2px solid #3182F6", background: a.box }} {...E("span#35", [a_i])} />{A("span#35", [a_i])}
                  {' '}
                  <span style={{ width: "22px", color: "#4E5968", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px" }} {...E("span#36", [a_i])}>
                    {a.n}
                  </span>{A("span#36", [a_i])}
                  {' '}
                  <span style={{ flex: "1" }} {...E("span#37", [a_i])}>
                    {a.name}
                  </span>{A("span#37", [a_i])}
                  {' '}
                  <span style={{ fontSize: "12px", color: a.noteColor }} {...E("span#38", [a_i])}>
                    {a.note}
                  </span>{A("span#38", [a_i])}
                </button>{A("button#34", [a_i])}
              </Fragment>
            ))}
          </section>{A("section#30", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#39", [])}>
          <a href="DefDecision.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:이전", [])}>
            {T("이전", "이전", [])}
          </a>{A("a:이전", [])}
          {' '}
          <button style={{ height: "48px", padding: "0 16px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "15px" }} {...E("button:전체 미리보기", [])}>
            {T("전체 미리보기", "전체 미리보기", [])}
          </button>{A("button:전체 미리보기", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "right", fontSize: "12px", color: "#4E5968" }} {...E("span#40", [])}>
            {T("단계별 산출물과 작성 이력이 함께 전송됩니다.", "단계별 산출물과 작성 이력이 함께 전송됩니다.", [])}
          </span>{A("span#40", [])}
          {' '}
          <button style={{ height: "48px", padding: "0 24px", borderRadius: "10px", border: "none", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "700" }} {...E("button:교관에게 제출", [])}>
            {T("교관에게 제출", "교관에게 제출", [])}
          </button>{A("button:교관에게 제출", [])}
        </footer>{A("footer#39", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefOrder.defaultProps = defaultProps;
