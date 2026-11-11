// GENERATED from DefRail.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';


export const helmetCss = "body{margin:0}";
export const defaultProps = {"active":"2"};
export const preview = {"width":800,"height":140};

export default class DefRail extends DCLogic {
  renderVals() {
    const act = String(this.props.active ?? '2').split(',').map(Number);
    const lo = Math.min.apply(null, act);
    const base = [
      ['계획·명령수령', 'DefMain.dc.html'],
      ['임무분석', 'DefMission.dc.html'],
      ['방책수립', 'DefCOA.dc.html'],
      ['방책분석', 'DefWargame.dc.html'],
      ['방책비교', 'DefDecision.dc.html'],
      ['방책승인', 'DefDecision.dc.html'],
      ['명령완성', 'DefOrder.dc.html']
    ];
    const steps = base.map((b, i) => {
      const n = i + 1;
      const st = act.indexOf(n) >= 0 ? 'active' : (n < lo ? 'done' : 'todo');
      return {
        n: n, name: b[0], href: b[1],
        bg: st === 'active' ? '#E8F3FF' : 'transparent',
        dotBg: st === 'done' ? '#3182F6' : (st === 'active' ? '#FFBD51' : 'transparent'),
        dotFg: st === 'done' ? '#FFFFFF' : (st === 'active' ? '#191F28' : '#6B7684'),
        dotBorder: st === 'done' ? '#3182F6' : (st === 'active' ? '#FFBD51' : '#D1D6DB')
      };
    });
    return { steps: steps };
  }
  render() {
    const v = this.renderVals() || {};
    const E = v.$el || NOEL;
    const A = v.$after || NOEL;
    const T = v.$t ? (k, d, i) => { const r = v.$t(k, i); return r === undefined ? d : r; } : (k, d) => d;
    return (
      <>
      <nav aria-label="MDMP 단계" style={{ borderBottom: "1px solid #E5E8EB", width: "800px", height: "140px", boxSizing: "border-box", background: "#FFFFFF", color: "#191F28", fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", display: "flex", flexDirection: "column" }} {...E("nav:MDMP 단계", [])}>
        <div style={{ height: "56px", flex: "none", boxSizing: "border-box", display: "flex", alignItems: "center", gap: "12px", padding: "0 20px", borderBottom: "1px solid #E5E8EB" }} {...E("div#1", [])}>
          <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "1px", minWidth: "0" }} {...E("div#2", [])}>
            <span style={{ fontSize: "12px", color: "#6B7684" }} {...E("span#3", [])}>
              {T("보병학교 · 학생장교 · 과제 [A-03]", "보병학교 · 학생장교 · 과제 [A-03]", [])}
            </span>{A("span#3", [])}
            {' '}
            <span style={{ fontSize: "16px", fontWeight: "700" }} {...E("span#4", [])}>
              {T("대대 방어 작전명령", "대대 방어 작전명령", [])}
            </span>{A("span#4", [])}
          </div>{A("div#2", [])}
          {' '}
          <a href="DefLibrary.dc.html" style={{ height: "40px", padding: "0 12px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "13px", textDecoration: "none", display: "flex", alignItems: "center", gap: "6px" }} {...E("a#5", [])}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#E6EAE2" strokeWidth="2" {...E("svg#6", [])}>
              <path d="M12 3 L21 8 L12 13 L3 8 Z" {...E("path#7", [])} />{A("path#7", [])}
              <path d="M3 12 L12 17 L21 12" {...E("path#8", [])} />{A("path#8", [])}
              <path d="M3 16 L12 21 L21 16" {...E("path#9", [])} />{A("path#9", [])}
            </svg>{A("svg#6", [])}
            {' '}{T("도/서식 보관함", "도/서식 보관함", [])}
          </a>{A("a#5", [])}
          {' '}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "1px" }} {...E("div#10", [])}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "17px" }} {...E("span#11", [])}>
              {T("02:31:40", "02:31:40", [])}
            </span>{A("span#11", [])}
            {' '}
            <span style={{ fontSize: "11px", color: "#6B7684", display: "flex", alignItems: "center", gap: "5px" }} {...E("span#12", [])}>
              <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#15C47E" }} {...E("span#13", [])} />{A("span#13", [])}
              {T("자동 저장됨", "자동 저장됨", [])}
            </span>{A("span#12", [])}
          </div>{A("div#10", [])}
        </div>{A("div#1", [])}
        {' '}
        <div style={{ flex: "1", display: "flex", alignItems: "stretch", padding: "8px 8px" }} {...E("div#14", [])}>
          {(v.steps || []).map((s, s_i) => (
            <Fragment key={s_i}>
              <a href={s.href} style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "5px", borderRadius: "10px", textDecoration: "none", color: "#191F28", background: s.bg }} {...E("a#15", [s_i])}>
                <span style={{ width: "28px", height: "28px", borderRadius: "50%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px", background: s.dotBg, color: s.dotFg, border: `1.5px solid ${s.dotBorder}` }} {...E("span#16", [s_i])}>
                  {s.n}
                </span>{A("span#16", [s_i])}
                {' '}
                <span style={{ fontSize: "13px", fontWeight: "600" }} {...E("span#17", [s_i])}>
                  {s.name}
                </span>{A("span#17", [s_i])}
              </a>{A("a#15", [s_i])}
            </Fragment>
          ))}
        </div>{A("div#14", [])}
      </nav>{A("nav:MDMP 단계", [])}
      </>
    );
  }
}
DefRail.defaultProps = defaultProps;
