// GENERATED from Login.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';


export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class Login extends DCLogic {
  constructor(props) { super(props); this.state = { role: 0, net: true }; }
  renderVals() {
    const s = this.state;
    const R = [
      ['학생장교', '00-00000', 'StudentHome.dc.html', '내 과제로 이동', '학생장교 · 00기 1반 · 학생 03 으로 로그인합니다', '학생장교'],
      ['교관', '00-11111', 'InstHome.dc.html', '과제 현황으로 이동', '교관 · 보병학교 전술학처 · 홍길동 교관으로 로그인합니다', '교관']
    ];
    const r = R[s.role];
    return {
      roles: R.map((x, i) => ({ name: x[0], on: s.role === i, pick: () => this.setState({ role: i }), bg: s.role === i ? '#191F28' : 'transparent', fg: s.role === i ? '#FFFFFF' : '#191F28' })),
      serial: r[1], go: r[2], goLabel: r[3], roleHint: r[4], deviceLabel: r[5],
      netDot: s.net ? '#15C47E' : '#F57800', netLabel: s.net ? '교내망 연결' : '오프라인',
      toggleNet: () => this.setState({ net: !s.net }),
      tiles: [
        { label: '단말 저장 답안', value: '1건 (A-03)' },
        { label: '동기화 대기', value: s.net ? '없음' : '2건' },
        { label: '앱 버전', value: 'v0.9 시제' }
      ]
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
        <header style={{ height: "64px", flex: "none", boxSizing: "border-box", padding: "0 24px", display: "flex", alignItems: "center", gap: "10px", borderBottom: "1px solid #E5E8EB" }} {...E("header#2", [])}>
          <span style={{ fontSize: "13px", color: "#6B7684", flex: "1" }} {...E("span#3", [])}>
            {T("보병학교 · MDMP 작전명령 교육훈련 단말", "보병학교 · MDMP 작전명령 교육훈련 단말", [])}
          </span>{A("span#3", [])}
          {' '}
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px" }} {...E("span#4", [])}>
            {T("2026-10-15 08:52", "2026-10-15 08:52", [])}
          </span>{A("span#4", [])}
          {' '}
          <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#6B7684", paddingLeft: "10px" }} {...E("span#5", [])}>
            <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: v.netDot }} {...E("span#6", [])} />{A("span#6", [])}
            {v.netLabel}
          </span>{A("span#5", [])}
        </header>{A("header#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "28px", padding: "0 60px" }} {...E("main#7", [])}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center" }} {...E("div#8", [])}>
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#3182F6" strokeWidth="1.6" aria-hidden="true" {...E("svg#9", [])}>
              <path d="M12 3 L21 8 L12 13 L3 8 Z" {...E("path#10", [])} />{A("path#10", [])}
              <path d="M3 12 L12 17 L21 12" {...E("path#11", [])} />{A("path#11", [])}
              <path d="M3 16 L12 21 L21 16" {...E("path#12", [])} />{A("path#12", [])}
            </svg>{A("svg#9", [])}
            {' '}
            <h1 style={{ margin: "0", fontSize: "30px", fontWeight: "700" }} {...E("h1#13", [])}>
              {T("MDMP 작전명령 작성 훈련", "MDMP 작전명령 작성 훈련", [])}
            </h1>{A("h1#13", [])}
            {' '}
            <span style={{ fontSize: "15px", color: "#6B7684" }} {...E("span#14", [])}>
              {T("군번으로 로그인하면 역할(학생장교 · 교관)이 자동으로 판별됩니다", "군번으로 로그인하면 역할(학생장교 · 교관)이 자동으로 판별됩니다", [])}
            </span>{A("span#14", [])}
          </div>{A("div#8", [])}
          {' '}
          <section aria-label="로그인" style={{ width: "560px", boxSizing: "border-box", background: "#FFFFFF", color: "#191F28", borderRadius: "16px", padding: "24px 28px 22px", display: "flex", flexDirection: "column", gap: "14px" }} {...E("section:로그인", [])}>
            <div role="radiogroup" aria-label="역할 (시연용)" style={{ display: "flex", gap: "8px", padding: "4px", borderRadius: "12px", background: "#E5E8EB" }} {...E("div:역할 (시연용)", [])}>
              {(v.roles || []).map((r, r_i) => (
                <Fragment key={r_i}>
                  <button role="radio" aria-checked={r.on} onClick={r.pick} style={{ flex: "1", height: "48px", borderRadius: "10px", border: "none", fontSize: "15px", fontWeight: "700", background: r.bg, color: r.fg }} {...E("button#15", [r_i])}>
                    {r.name}
                  </button>{A("button#15", [r_i])}
                </Fragment>
              ))}
            </div>{A("div:역할 (시연용)", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", color: "#4E5968" }} {...E("label#16", [])}>
              {T("군번", "군번", [])}{' '}
              <input defaultValue={v.serial} readOnly={true} style={{ height: "52px", boxSizing: "border-box", padding: "0 14px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "17px", fontFamily: "'IBM Plex Mono', monospace", color: "#191F28", background: "#FFFFFF" }} {...E("input#17", [])} />{A("input#17", [])}
            </label>{A("label#16", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", color: "#4E5968" }} {...E("label#18", [])}>
              {T("비밀번호", "비밀번호", [])}{' '}
              <input type="password" placeholder="••••••••" style={{ height: "52px", boxSizing: "border-box", padding: "0 14px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "17px", color: "#191F28" }} {...E("input:••••••••", [])} />{A("input:••••••••", [])}
            </label>{A("label#18", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", borderRadius: "10px", background: "#E8F3FF", fontSize: "13px", color: "#027648" }} {...E("div#19", [])}>
              <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#3182F6", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }} {...E("span#20", [])}>
                {T("✓", "✓", [])}
              </span>{A("span#20", [])}
              {' '}
              <span style={{ flex: "1" }} {...E("span#21", [])}>
                {v.roleHint}
              </span>{A("span#21", [])}
            </div>{A("div#19", [])}
            {' '}
            <a href={v.go} style={{ height: "56px", boxSizing: "border-box", borderRadius: "12px", background: "#3182F6", color: "#FFFFFF", fontSize: "17px", fontWeight: "700", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("a#22", [])}>
              {v.goLabel}
            </a>{A("a#22", [])}
            {' '}
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#4E5968" }} {...E("div#23", [])}>
              <span {...E("span#24", [])}>
                이 단말은 {v.deviceLabel} 등록 단말입니다
              </span>{A("span#24", [])}
              {' '}
              <span {...E("span#25", [])}>
                {T("마지막 동기화 08:40", "마지막 동기화 08:40", [])}
              </span>{A("span#25", [])}
            </div>{A("div#23", [])}
          </section>{A("section:로그인", [])}
          {' '}
          <section aria-label="단말 상태" style={{ width: "560px", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("section:단말 상태", [])}>
            {(v.tiles || []).map((t, t_i) => (
              <Fragment key={t_i}>
                <div style={{ boxSizing: "border-box", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "3px" }} {...E("div#26", [t_i])}>
                  <span style={{ fontSize: "12px", color: "#6B7684" }} {...E("span#27", [t_i])}>
                    {t.label}
                  </span>{A("span#27", [t_i])}
                  {' '}
                  <span style={{ fontSize: "15px", fontWeight: "600" }} {...E("span#28", [t_i])}>
                    {t.value}
                  </span>{A("span#28", [t_i])}
                </div>{A("div#26", [t_i])}
              </Fragment>
            ))}
          </section>{A("section:단말 상태", [])}
          {' '}
          <button onClick={v.toggleNet} style={{ height: "40px", padding: "0 14px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "transparent", color: "#6B7684", fontSize: "12px" }} {...E("button#29", [])}>
            시연: 망 상태 전환 ({v.netLabel})
          </button>{A("button#29", [])}
        </main>{A("main#7", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid #E5E8EB", fontSize: "12px", color: "#6B7684" }} {...E("footer#30", [])}>
          <span {...E("span#31", [])}>
            {T("오프라인에서도 과제 작성이 가능하며 교내망 접속 시 답안·평가가 동기화됩니다.", "오프라인에서도 과제 작성이 가능하며 교내망 접속 시 답안·평가가 동기화됩니다.", [])}
          </span>{A("span#31", [])}
          {' '}
          <a href="index.html" style={{ color: "#6B7684" }} {...E("a:화면 목록", [])}>
            {T("화면 목록", "화면 목록", [])}
          </a>{A("a:화면 목록", [])}
        </footer>{A("footer#30", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
Login.defaultProps = defaultProps;
