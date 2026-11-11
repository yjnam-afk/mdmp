// GENERATED from DefLibrary.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail, DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefLibrary extends DCLogic {
  constructor(props) { super(props); this.state = { f: '전체' }; }
  renderVals() {
    const f = this.state.f;
    const NM = ["적 방책", "기동", "전투편성", "정보", "화력", "방호", "지속지원", "지휘통제", "합성"];
    const TC = { '적 방책': ['#FFD4D6', '#A51926'], '기동': ['#C9E2FF', '#194AA6'], '전투편성': ['#F2F4F6', '#027648'], '정보': ['#E6DDF0', '#4B2E73'], '화력': ['#F7E3CF', '#7A2E00'], '방호': ['#EADFCF', '#4A2E15'], '지속지원': ['#E5E8EB', '#025A37'], '지휘통제': ['#E5E8EB', '#333D4B'], '합성': ['#F2F4F6', '#191F28'] };
    const all = [
      { name: '적 방책 · 최유력', type: '적 방책', meta: '공통 · v2 · 객체 8', se: 1 },
      { name: '기동 방책도 (방책 1)', type: '기동', meta: '방책 1 · v3 · 객체 12', sf: 1 },
      { name: '전투편성 (방책 1)', type: '전투편성', meta: '방책 1 · v1 · 부대 9', org: 1 },
      { name: '정보 (방책 1)', type: '정보', meta: '방책 1 · v1 · 객체 4', si: 1 },
      { name: '화력 (방책 1)', type: '화력', meta: '방책 1 · v1 · 표적 3', sfi: 1 },
      { name: '방호 (방책 1)', type: '방호', meta: '방책 1 · v2', so: 1 },
      { name: '지속지원 (방책 1)', type: '지속지원', meta: '방책 1 · 미작성', ss: 1 },
      { name: '지휘통제 (방책 1)', type: '지휘통제', meta: '방책 1 · 미작성', sc: 1 },
      { name: '합성 · 방책 1 전체', type: '합성', meta: '겹쳐 본 것 · 수정 불가', se: 1, sf: 1, sfi: 1, so: 1, si: 1, ss: 1, sc: 1 }
    ];
    const shown = all.filter((c) => f === '전체' || c.type === f);
    const names = ['전체'].concat(NM);
    return {
      filters: names.map((n) => ({ name: n, pick: () => this.setState({ f: n }), bg: f === n ? '#191F28' : '#FFFFFF', fg: f === n ? '#FFFFFF' : '#191F28', bd: f === n ? '#191F28' : '#D1D6DB', fw: f === n ? '700' : '500' })),
      cards: shown.map((c) => ({
        name: c.name, type: c.type, meta: c.meta, href: c.org ? 'DefTaskOrg.dc.html' : (c.type === '합성' ? 'DefCOA.dc.html' : 'DefOverlay.dc.html'),
        isMap: !c.org, isOrg: !!c.org,
        se: !!c.se, sf: !!c.sf, sfi: !!c.sfi, so: !!c.so, si: !!c.si, ss: !!c.ss, sc: !!c.sc,
        tagBg: TC[c.type][0], tagFg: TC[c.type][1]
      }))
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
        <DefRail active={"3"} hintSize={["800px","140px"]} {...E("dc-import#2", [])} />{A("dc-import#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "12px" }} {...E("main#3", [])}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#4", [])}>
            <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700" }} {...E("h1#5", [])}>
              {T("도/서식 보관함", "도/서식 보관함", [])}{' '}
              <span style={{ fontSize: "13px", fontWeight: "500", color: "#4E5968" }} {...E("span#6", [])}>
                {T("방어작전", "방어작전", [])}
              </span>{A("span#6", [])}
            </h1>{A("h1#5", [])}
            {' '}
            <span style={{ fontSize: "13px", color: "#4E5968" }} {...E("span#7", [])}>
              {T("저장 7개 · 미작성 2개 · 단말 저장 후 교내망 동기화", "저장 7개 · 미작성 2개 · 단말 저장 후 교내망 동기화", [])}
            </span>{A("span#7", [])}
          </div>{A("div#4", [])}
          {' '}
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#8", [])}>
            {(v.filters || []).map((f, f_i) => (
              <Fragment key={f_i}>
                <button onClick={f.pick} style={{ height: "44px", padding: "0 12px", borderRadius: "999px", fontSize: "13px", fontWeight: f.fw, background: f.bg, color: f.fg, border: `1.5px solid ${f.bd}` }} {...E("button#9", [f_i])}>
                  {f.name}
                </button>{A("button#9", [f_i])}
              </Fragment>
            ))}
          </div>{A("div#8", [])}
          {' '}
          <section style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px", alignContent: "start" }} {...E("section#10", [])}>
            {(v.cards || []).map((c, c_i) => (
              <Fragment key={c_i}>
                <article style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("article#11", [c_i])}>
                  <div style={{ height: "96px", borderRadius: "10px", overflow: "hidden", border: "1px solid #F2F4F6", position: "relative" }} {...E("div#12", [c_i])}>
                    {c.isMap ? (
                      <>
                        <DefMap showEnemy={c.se} showFriendly={c.sf} showFire={c.sfi} showObstacle={c.so} showIntel={c.si} showSustain={c.ss} showC2={c.sc} hintSize={["100%","96px"]} {...E("dc-import#13", [c_i])} />{A("dc-import#13", [c_i])}
                      </>
                    ) : null}
                    {' '}
                    {c.isOrg ? (
                      <>
                        <div style={{ width: "100%", height: "100%", background: "#F2F4F6", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "6px" }} {...E("div#14", [c_i])}>
                          <div style={{ width: "50px", height: "16px", border: "2px solid #1957C2", background: "#C9E2FF" }} {...E("div#15", [c_i])} />{A("div#15", [c_i])}
                          {' '}
                          <div style={{ display: "flex", gap: "6px" }} {...E("div#16", [c_i])}>
                            <div style={{ width: "30px", height: "14px", border: "2px solid #1957C2", background: "#C9E2FF" }} {...E("div#17", [c_i])} />{A("div#17", [c_i])}
                            {' '}
                            <div style={{ width: "30px", height: "14px", border: "2px solid #1957C2", background: "#C9E2FF" }} {...E("div#18", [c_i])} />{A("div#18", [c_i])}
                            {' '}
                            <div style={{ width: "30px", height: "14px", border: "2px dashed #1957C2", background: "#FFFFFF" }} {...E("div#19", [c_i])} />{A("div#19", [c_i])}
                          </div>{A("div#16", [c_i])}
                        </div>{A("div#14", [c_i])}
                      </>
                    ) : null}
                  </div>{A("div#12", [c_i])}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#20", [c_i])}>
                    <span style={{ fontSize: "14px", fontWeight: "700", flex: "1" }} {...E("span#21", [c_i])}>
                      {c.name}
                    </span>{A("span#21", [c_i])}
                  </div>{A("div#20", [c_i])}
                  {' '}
                  <span style={{ alignSelf: "flex-start", padding: "1px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: "600", background: c.tagBg, color: c.tagFg }} {...E("span#22", [c_i])}>
                    {c.type}
                  </span>{A("span#22", [c_i])}
                  {' '}
                  <div style={{ fontSize: "11px", color: "#4E5968", lineHeight: "1.45", minHeight: "32px" }} {...E("div#23", [c_i])}>
                    {c.meta}
                  </div>{A("div#23", [c_i])}
                  {' '}
                  <div style={{ display: "flex", gap: "6px" }} {...E("div#24", [c_i])}>
                    <a href={c.href} style={{ flex: "1", height: "44px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "13px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("a:편집", [c_i])}>
                      {T("편집", "편집", [c_i])}
                    </a>{A("a:편집", [c_i])}
                    {' '}
                    <button style={{ flex: "1", height: "44px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:복제", [c_i])}>
                      {T("복제", "복제", [c_i])}
                    </button>{A("button:복제", [c_i])}
                  </div>{A("div#24", [c_i])}
                </article>{A("article#11", [c_i])}
              </Fragment>
            ))}
          </section>{A("section#10", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#25", [])}>
          <a href="DefCOA.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:방책수립으로", [])}>
            {T("방책수립으로", "방책수립으로", [])}
          </a>{A("a:방책수립으로", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#4E5968" }} {...E("span#26", [])}>
            {T("교관 제출 시 도/서식의 현재 버전이 고정됩니다.", "교관 제출 시 도/서식의 현재 버전이 고정됩니다.", [])}
          </span>{A("span#26", [])}
          {' '}
          <button style={{ height: "48px", padding: "0 20px", borderRadius: "10px", border: "1px solid #3182F6", background: "#FFFFFF", color: "#2272EB", fontSize: "15px", fontWeight: "600" }} {...E("button:+ 새 도/서식", [])}>
            {T("+ 새 도/서식", "+ 새 도/서식", [])}
          </button>{A("button:+ 새 도/서식", [])}
        </footer>{A("footer#25", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefLibrary.defaultProps = defaultProps;
