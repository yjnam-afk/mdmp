// GENERATED from DefCOA.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail, DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefCOA extends DCLogic {
  constructor(props) { super(props); this.state = { coa: 1, fw: [0, 1, 2], v: { enemy: true, friendly: true, fire: true, obstacle: true, intel: false, sustain: false, c2: false } }; }
  renderVals() {
    const s = this.state;
    const FW = [["시/공간적 구분", ["경계지역 작전", "주방어지역 작전", "예비진지 · 역습"]], ["전투력 할당에 의한 구분", ["주노력 부대", "보조노력 부대", "예비"]], ["작전목적에 의한 구분", ["결정적 작전", "여건조성 작전", "전투력 지속 작전"]]];
    const CP = ["기동", "화력", "정보", "방호 · 지속지원"];
    const fwi = s.fw[s.coa - 1];
    const TL = [
      ['적 방책', 'enemy', 'v2', 'Overlay'], ['전투편성', 'org', 'v1', 'TaskOrg'], ['정보', 'intel', '미작성', 'Overlay'], ['기동 (방책도)', 'friendly', 'v3', 'Overlay'],
      ['화력', 'fire', 'v1', 'Overlay'], ['방호', 'obstacle', '미작성', 'Overlay'], ['지속지원', 'sustain', '미작성', 'Overlay'], ['지휘통제', 'c2', '미작성', 'Overlay']
    ];
    const VT = [['enemy', '적 방책'], ['friendly', '기동'], ['intel', '정보'], ['fire', '화력'], ['obstacle', '방호'], ['sustain', '지속지원'], ['c2', '지휘통제']];
    return {
      cp: CP.map((n) => ({ name: n })),
      coaName: '방책 ' + s.coa,
      coaTabs: [1, 2, 3].map((n) => ({ name: '방책 ' + n, pick: () => this.setState({ coa: n }), bg: s.coa === n ? '#E8F3FF' : '#FFFFFF', border: s.coa === n ? '2px solid #3182F6' : '1px solid #D1D6DB', fw: s.coa === n ? '700' : '500' })),
      fwTabs: FW.map((f, i) => ({ name: f[0], tag: i === 2 ? '(차후 삭제 예정)' : '', on: fwi === i, pick: () => { const a = s.fw.slice(); a[s.coa - 1] = i; this.setState({ fw: a }); }, bg: fwi === i ? '#191F28' : '#FFFFFF', fg: fwi === i ? '#FFFFFF' : '#191F28', bd: fwi === i ? '#191F28' : '#D1D6DB', fw: fwi === i ? '700' : '500' })),
      fwCells: FW[fwi][1].map((n) => ({ label: n })),
      tiles: TL.map((t) => {
        const own = t[1];
        const miss = t[2] === '미작성';
        return {
          name: t[0], status: miss ? '미작성 · 작성' : '저장됨 ' + t[2], sc2: miss ? '#E45600' : '#2272EB',
          href: 'Def' + t[3] + '.dc.html', bd: miss ? '#FFBD51' : '#E5E8EB', bg: miss ? '#F9FAFB' : '#FFFFFF',
          isMap: own !== 'org', isOrg: own === 'org',
          se: own === 'enemy', sf: own === 'friendly', sfi: own === 'fire', so: own === 'obstacle', si: own === 'intel', ss: own === 'sustain', sc: own === 'c2'
        };
      }),
      toggles: VT.map((d) => ({ name: d[1], on: s.v[d[0]], pick: () => this.setState({ v: Object.assign({}, s.v, { [d[0]]: !s.v[d[0]] }) }), bg: s.v[d[0]] ? '#191F28' : '#FFFFFF', fg: s.v[d[0]] ? '#FFFFFF' : '#191F28', bd: s.v[d[0]] ? '#191F28' : '#D1D6DB' })),
      v: s.v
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
          <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }} {...E("div#4", [])}>
            <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700" }} {...E("h1#5", [])}>
              {T("3단계 · 방책수립", "3단계 · 방책수립", [])}
            </h1>{A("h1#5", [])}
            {' '}
            <span style={{ fontSize: "13px", color: "#4E5968" }} {...E("span#6", [])}>
              {T("COA Development", "COA Development", [])}
            </span>{A("span#6", [])}
          </div>{A("div#4", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 18px 12px" }} {...E("section#7", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#8", [])}>
              <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#9", [])}>
                {T("1. 상대적 전투력 비교 결과", "1. 상대적 전투력 비교 결과", [])}{' '}
                <span style={{ fontSize: "12px", fontWeight: "500", color: "#4E5968" }} {...E("span#10", [])}>
                  {T("(Assess relative combat power · 방책 공통)", "(Assess relative combat power · 방책 공통)", [])}
                </span>{A("span#10", [])}
              </h2>{A("h2#9", [])}
            </div>{A("div#8", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "110px minmax(0, 1fr) minmax(0, 1fr) 100px minmax(0, 1fr)", gap: "6px", fontSize: "12px", fontWeight: "600", color: "#4E5968" }} {...E("div#11", [])}>
              <span {...E("span#12", [])}>
                {T("구분", "구분", [])}
              </span>{A("span#12", [])}
              <span {...E("span#13", [])}>
                {T("아군", "아군", [])}
              </span>{A("span#13", [])}
              <span {...E("span#14", [])}>
                {T("적", "적", [])}
              </span>{A("span#14", [])}
              <span {...E("span#15", [])}>
                {T("전투력비", "전투력비", [])}
              </span>{A("span#15", [])}
              <span {...E("span#16", [])}>
                {T("평가 (우세 · 대등 · 열세)", "평가 (우세 · 대등 · 열세)", [])}
              </span>{A("span#16", [])}
            </div>{A("div#11", [])}
            {' '}
            {(v.cp || []).map((r, r_i) => (
              <Fragment key={r_i}>
                <div style={{ display: "grid", gridTemplateColumns: "110px minmax(0, 1fr) minmax(0, 1fr) 100px minmax(0, 1fr)", gap: "6px", alignItems: "center" }} {...E("div#17", [r_i])}>
                  <span style={{ fontSize: "13px", fontWeight: "600" }} {...E("span#18", [r_i])}>
                    {r.name}
                  </span>{A("span#18", [r_i])}
                  {' '}
                  <input aria-label="아군" placeholder="가용 전투력" style={{ height: "40px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #D1D6DB", borderRadius: "8px", fontSize: "13px" }} {...E("input:아군", [r_i])} />{A("input:아군", [r_i])}
                  {' '}
                  <input aria-label="적" placeholder="예상 전투력" style={{ height: "40px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #D1D6DB", borderRadius: "8px", fontSize: "13px" }} {...E("input:적", [r_i])} />{A("input:적", [r_i])}
                  {' '}
                  <input aria-label="전투력비" placeholder="1 : " style={{ height: "40px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #D1D6DB", borderRadius: "8px", fontSize: "13px", fontFamily: "'IBM Plex Mono', monospace", textAlign: "center" }} {...E("input:전투력비", [r_i])} />{A("input:전투력비", [r_i])}
                  {' '}
                  <input aria-label="평가" placeholder="영향 · 시사점" style={{ height: "40px", boxSizing: "border-box", padding: "0 8px", border: "1px solid #D1D6DB", borderRadius: "8px", fontSize: "13px" }} {...E("input:평가", [r_i])} />{A("input:평가", [r_i])}
                </div>{A("div#17", [r_i])}
              </Fragment>
            ))}
          </section>{A("section#7", [])}
          {' '}
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#19", [])}>
            {(v.coaTabs || []).map((k, k_i) => (
              <Fragment key={k_i}>
                <button onClick={k.pick} style={{ height: "48px", padding: "0 22px", borderRadius: "10px", fontSize: "15px", fontWeight: k.fw, background: k.bg, border: k.border, color: "#191F28" }} {...E("button#20", [k_i])}>
                  {k.name}
                </button>{A("button#20", [k_i])}
              </Fragment>
            ))}
            {' '}
            <button style={{ height: "48px", padding: "0 16px", borderRadius: "10px", border: "1px dashed #B0B8C1", background: "transparent", fontSize: "14px", color: "#4E5968" }} {...E("button:+ 방책 추가", [])}>
              {T("+ 방책 추가", "+ 방책 추가", [])}
            </button>{A("button:+ 방책 추가", [])}
            {' '}
            <span style={{ flex: "1", textAlign: "right", fontSize: "12px", color: "#4E5968" }} {...E("span#21", [])}>
              {T("도/서식은 방책마다 따로 저장됩니다", "도/서식은 방책마다 따로 저장됩니다", [])}
            </span>{A("span#21", [])}
          </div>{A("div#19", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "8px", padding: "10px 18px 12px" }} {...E("section#22", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#23", [])}>
              <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#24", [])}>
                {T("2. 작전의 틀 · 3. 작전개념", "2. 작전의 틀 · 3. 작전개념", [])}{' '}
                <span style={{ fontSize: "12px", fontWeight: "500", color: "#4E5968" }} {...E("span#25", [])}>
                  ({v.coaName})
                </span>{A("span#25", [])}
              </h2>{A("h2#24", [])}
              {' '}
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#26", [])}>
                {T("Operational Framework", "Operational Framework", [])}
              </span>{A("span#26", [])}
            </div>{A("div#23", [])}
            {' '}
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} {...E("div#27", [])}>
              {(v.fwTabs || []).map((f, f_i) => (
                <Fragment key={f_i}>
                  <button onClick={f.pick} aria-pressed={f.on} style={{ height: "44px", padding: "0 14px", borderRadius: "10px", fontSize: "13px", fontWeight: f.fw, background: f.bg, color: f.fg, border: `1.5px solid ${f.bd}` }} {...E("button#28", [f_i])}>
                    {f.name}
                    <span style={{ fontSize: "10px", fontWeight: "400", marginLeft: "4px" }} {...E("span#29", [f_i])}>
                      {f.tag}
                    </span>{A("span#29", [f_i])}
                  </button>{A("button#28", [f_i])}
                </Fragment>
              ))}
            </div>{A("div#27", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("div#30", [])}>
              {(v.fwCells || []).map((x, x_i) => (
                <Fragment key={x_i}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#31", [x_i])}>
                    {x.label}
                    <input placeholder="진지 · 부대 · 과업" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:진지 · 부대 · 과업", [x_i])} />{A("input:진지 · 부대 · 과업", [x_i])}
                  </label>{A("label#31", [x_i])}
                </Fragment>
              ))}
            </div>{A("div#30", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "12px", color: "#4E5968" }} {...E("label#32", [])}>
              {T("작전개념", "작전개념", [])}{' '}
              <textarea rows="2" placeholder="방책의 작전개념 — 어디서 · 어떤 부대로 · 어떻게 적을 저지·격멸하는가" style={{ boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:방책의 작전개념 — 어디서 · 어떤 부대로 · 어떻게 적을 저지·격멸하는가", [])} />{A("textarea:방책의 작전개념 — 어디서 · 어떤 부대로 · 어떻게 적을 저지·격멸하는가", [])}
            </label>{A("label#32", [])}
          </section>{A("section#22", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 18px 12px" }} {...E("section#33", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#34", [])}>
              <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#35", [])}>
                {T("4. 방책 도/서식", "4. 방책 도/서식", [])}{' '}
                <span style={{ fontSize: "12px", fontWeight: "500", color: "#4E5968" }} {...E("span#36", [])}>
                  {T("(COA sketch · 모든 전투수행기능)", "(COA sketch · 모든 전투수행기능)", [])}
                </span>{A("span#36", [])}
              </h2>{A("h2#35", [])}
              {' '}
              <a href="DefLibrary.dc.html" style={{ fontSize: "13px" }} {...E("a:보관함에서 불러오기", [])}>
                {T("보관함에서 불러오기", "보관함에서 불러오기", [])}
              </a>{A("a:보관함에서 불러오기", [])}
            </div>{A("div#34", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px" }} {...E("div#37", [])}>
              {(v.tiles || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <a href={t.href} style={{ minHeight: "64px", boxSizing: "border-box", border: `1px solid ${t.bd}`, borderRadius: "12px", padding: "4px", display: "flex", alignItems: "center", gap: "8px", textDecoration: "none", color: "#191F28", background: t.bg }} {...E("a#38", [t_i])}>
                    <div style={{ flex: "none", width: "56px", height: "52px", borderRadius: "8px", overflow: "hidden", border: "1px solid #F2F4F6", position: "relative", background: "#F2F4F6" }} {...E("div#39", [t_i])}>
                      {t.isMap ? (
                        <>
                          <DefMap showEnemy={t.se} showFriendly={t.sf} showFire={t.sfi} showObstacle={t.so} showIntel={t.si} showSustain={t.ss} showC2={t.sc} hintSize={["56px","52px"]} {...E("dc-import#40", [t_i])} />{A("dc-import#40", [t_i])}
                        </>
                      ) : null}
                      {' '}
                      {t.isOrg ? (
                        <>
                          <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "4px" }} {...E("div#41", [t_i])}>
                            <div style={{ width: "24px", height: "9px", border: "1.5px solid #1957C2", background: "#C9E2FF" }} {...E("div#42", [t_i])} />{A("div#42", [t_i])}
                            {' '}
                            <div style={{ display: "flex", gap: "3px" }} {...E("div#43", [t_i])}>
                              <div style={{ width: "14px", height: "8px", border: "1.5px solid #1957C2", background: "#C9E2FF" }} {...E("div#44", [t_i])} />{A("div#44", [t_i])}
                              <div style={{ width: "14px", height: "8px", border: "1.5px solid #1957C2", background: "#C9E2FF" }} {...E("div#45", [t_i])} />{A("div#45", [t_i])}
                            </div>{A("div#43", [t_i])}
                          </div>{A("div#41", [t_i])}
                        </>
                      ) : null}
                    </div>{A("div#39", [t_i])}
                    {' '}
                    <div style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "1px" }} {...E("div#46", [t_i])}>
                      <span style={{ fontSize: "13px", fontWeight: "600" }} {...E("span#47", [t_i])}>
                        {t.name}
                      </span>{A("span#47", [t_i])}
                      {' '}
                      <span style={{ fontSize: "11px", color: t.sc2 }} {...E("span#48", [t_i])}>
                        {t.status}
                      </span>{A("span#48", [t_i])}
                    </div>{A("div#46", [t_i])}
                  </a>{A("a#38", [t_i])}
                </Fragment>
              ))}
            </div>{A("div#37", [])}
          </section>{A("section#33", [])}
          {' '}
          <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "6px", padding: "10px 18px 12px", flex: "1", minHeight: "0" }} {...E("section#49", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#50", [])}>
              <h2 style={{ margin: "0 auto 0 0", fontSize: "15px" }} {...E("h2#51", [])}>
                {T("겹쳐 보기", "겹쳐 보기", [])}
              </h2>{A("h2#51", [])}
              {' '}
              {(v.toggles || []).map((t, t_i) => (
                <Fragment key={t_i}>
                  <button onClick={t.pick} aria-pressed={t.on} style={{ height: "40px", padding: "0 10px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: t.bg, color: t.fg, border: `1.5px solid ${t.bd}` }} {...E("button#52", [t_i])}>
                    {t.name}
                  </button>{A("button#52", [t_i])}
                </Fragment>
              ))}
            </div>{A("div#50", [])}
            {' '}
            <div style={{ flex: "1", minHeight: "80px", borderRadius: "10px", overflow: "hidden", border: "1px solid #E5E8EB", position: "relative" }} {...E("div#53", [])}>
              <DefMap showEnemy={v.v.enemy} showFriendly={v.v.friendly} showFire={v.v.fire} showObstacle={v.v.obstacle} showIntel={v.v.intel} showSustain={v.v.sustain} showC2={v.v.c2} hintSize={["100%","150px"]} {...E("dc-import#54", [])} />{A("dc-import#54", [])}
            </div>{A("div#53", [])}
          </section>{A("section#49", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#55", [])}>
          <a href="DefMission.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:이전 · 임무분석", [])}>
            {T("이전 · 임무분석", "이전 · 임무분석", [])}
          </a>{A("a:이전 · 임무분석", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#4E5968" }} {...E("span#56", [])}>
            {T("도/서식 8종 중 5종 저장됨 · 방책 진술문은 작성하지 않습니다.", "도/서식 8종 중 5종 저장됨 · 방책 진술문은 작성하지 않습니다.", [])}
          </span>{A("span#56", [])}
          {' '}
          <a href="DefWargame.dc.html" style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:다음 · 방책분석", [])}>
            {T("다음 · 방책분석", "다음 · 방책분석", [])}
          </a>{A("a:다음 · 방책분석", [])}
        </footer>{A("footer#55", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefCOA.defaultProps = defaultProps;
