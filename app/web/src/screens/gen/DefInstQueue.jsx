// GENERATED from DefInstQueue.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefInstQueue extends DCLogic {
  constructor(props) { super(props); this.state = { f: '전체', sel: 3, blind: true }; }
  renderVals() {
    const s = this.state;
    const S = [["학생 01", "D-011", "11:38", "96", "완료", 90, false, true], ["학생 02", "D-029", "11:49", "108", "완료", 71, false, false], ["학생 03", "D-006", "12:01", "90", "채점 중", null, false, false], ["학생 04", "D-020", "12:09", "115", "미채점", null, false, false], ["학생 05", "D-037", "12:15", "82", "2차 필요", 58, true, false], ["학생 06", "D-014", "12:22", "99", "미채점", null, false, false], ["학생 07", "D-033", "12:26", "93", "완료", 85, false, true], ["학생 08", "D-002", "12:30", "86", "미채점", null, false, false]];
    const MISS = {"학생 04": "3단계 도/서식 미제출", "학생 06": "7단계 부록 미첨부", "학생 05": "4단계 워게임 일부 공란"};
    const MI = { '학생 04': 3, '학생 06': 6, '학생 05': 4 };
    const chip = { '완료': ['#DFF5EA', '#027648'], '채점 중': ['#FFE0B0', '#C24700'], '미채점': ['#F2F4F6', '#333D4B'], '2차 필요': ['#FFEEEE', '#8A1420'] };
    const names = ['전체', '미채점', '채점 중', '2차 필요', '완료', '학습자료 후보', '단계 부실'];
    const shown = S.map((r, i) => ({ r: r, i: i })).filter((x) => s.f === '전체' || x.r[4] === s.f || (s.f === '학습자료 후보' && x.r[7]) || (s.f === '단계 부실' && MISS[x.r[0]]));
    const rows = shown.map((x) => {
      const r = x.r, on = s.sel === x.i, miss = MISS[r[0]];
      const dots = [1, 2, 3, 4, 5, 6].map((n) => {
        const bad = miss && n === MI[r[0]];
        return { bg: bad ? '#FFFFFF' : '#3182F6', bd: bad ? '#ED6700' : '#3182F6' };
      });
      return {
        name: s.blind ? '답안 ' + r[1] : r[0], note: miss ? miss : (r[7] ? '학습자료 후보' : (r[6] ? '2차 채점 요청' : '')), noteColor: miss ? '#E45600' : '#2272EB',
        time: r[2], min: r[3], dots: dots, status: r[4], chipBg: chip[r[4]][0], chipFg: chip[r[4]][1],
        score: r[5] === null ? '—' : r[5],
        pick: () => this.setState({ sel: x.i }),
        bg: on ? '#E8F3FF' : '#FFFFFF', border: on ? '2px solid #3182F6' : '1px solid #F2F4F6'
      };
    });
    const bins = [['~59', 0, 0, '#BC1B2A'], ['60s', 0, 0, '#F57800'], ['70s', 0, 0, '#64A8FF'], ['80s', 0, 0, '#3182F6'], ['90~', 0, 0, '#027648']];
    const dist = [1, 2, 3, 4, 2];
    const mx = 4;
    return {
      tiles: [{ label: '제출', value: '38 / 40', color: '#191F28' }, { label: '채점 완료', value: '12', color: '#027648' }, { label: '채점 중', value: '3', color: '#E45600' }, { label: '2차 채점 필요', value: '3', color: '#8A1420' }],
      filters: names.map((n) => ({ name: n, pick: () => this.setState({ f: n }), bg: s.f === n ? '#191F28' : '#FFFFFF', fg: s.f === n ? '#FFFFFF' : '#191F28', bd: s.f === n ? '#191F28' : '#D1D6DB', fw: s.f === n ? '700' : '500' })),
      blind: s.blind, blindBox: s.blind ? '#3182F6' : '#FFFFFF', toggleBlind: () => this.setState({ blind: !s.blind }),
      rows: rows,
      avg: 76,
      bins: bins.map((b, i) => ({ label: b[0], n: dist[i], h: Math.round(dist[i] / mx * 100) + '%', c: b[3] })),
      sel: { name: s.blind ? '답안' : S[s.sel][0], code: S[s.sel][1] }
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
              {T("답안 목록 · 진행 현황", "답안 목록 · 진행 현황", [])}
            </h1>{A("h1#5", [])}
          </div>{A("div#3", [])}
          {' '}
          <a href="DefInstQueue.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "700", textDecoration: "none", color: "#1B64DA", background: "#E8F3FF", border: "1px solid #E8F3FF" }} {...E("a:답안 목록", [])}>
            {T("답안 목록", "답안 목록", [])}
          </a>{A("a:답안 목록", [])}
          {' '}
          <a href="DefInstructor.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:답안 평가", [])}>
            {T("답안 평가", "답안 평가", [])}
          </a>{A("a:답안 평가", [])}
          {' '}
          <a href="DefInstLearn.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:학습자료", [])}>
            {T("학습자료", "학습자료", [])}
          </a>{A("a:학습자료", [])}
        </header>{A("header#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "14px 20px", display: "flex", flexDirection: "column", gap: "10px" }} {...E("main#6", [])}>
          <section aria-label="진행 현황" style={{ flex: "none", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px" }} {...E("section:진행 현황", [])}>
            {(v.tiles || []).map((t, t_i) => (
              <Fragment key={t_i}>
                <div style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 12px", display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#7", [t_i])}>
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#8", [t_i])}>
                    {t.label}
                  </span>{A("span#8", [t_i])}
                  {' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "22px", fontWeight: "700", color: t.color }} {...E("span#9", [t_i])}>
                    {t.value}
                  </span>{A("span#9", [t_i])}
                </div>{A("div#7", [t_i])}
              </Fragment>
            ))}
          </section>{A("section:진행 현황", [])}
          {' '}
          <div style={{ flex: "none", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#10", [])}>
            {(v.filters || []).map((f, f_i) => (
              <Fragment key={f_i}>
                <button onClick={f.pick} style={{ height: "44px", padding: "0 12px", borderRadius: "999px", fontSize: "13px", fontWeight: f.fw, background: f.bg, color: f.fg, border: `1.5px solid ${f.bd}` }} {...E("button#11", [f_i])}>
                  {f.name}
                </button>{A("button#11", [f_i])}
              </Fragment>
            ))}
            {' '}
            <button onClick={v.toggleBlind} aria-pressed={v.blind} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", marginLeft: "auto", display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", border: "1px solid #D1D6DB", background: "#FFFFFF" }} {...E("button#12", [])}>
              <span style={{ width: "22px", height: "22px", boxSizing: "border-box", borderRadius: "5px", border: "2px solid #3182F6", background: v.blindBox }} {...E("span#13", [])} />{A("span#13", [])}
              {T("블라인드 채점", "블라인드 채점", [])}
            </button>{A("button#12", [])}
          </div>{A("div#10", [])}
          {' '}
          <section aria-label="제출 답안 목록" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 10px 10px", display: "flex", flexDirection: "column", gap: "4px" }} {...E("section:제출 답안 목록", [])}>
            <div style={{ display: "grid", gridTemplateColumns: "150px 58px 54px 1fr 96px 70px", gap: "8px", padding: "0 8px", fontSize: "11px", fontWeight: "600", color: "#4E5968" }} {...E("div#14", [])}>
              <span {...E("span#15", [])}>
                {T("답안", "답안", [])}
              </span>{A("span#15", [])}
              <span {...E("span#16", [])}>
                {T("제출", "제출", [])}
              </span>{A("span#16", [])}
              <span {...E("span#17", [])}>
                {T("소요(분)", "소요(분)", [])}
              </span>{A("span#17", [])}
              <span {...E("span#18", [])}>
                {T("단계별 필수 산출물 (1~7)", "단계별 필수 산출물 (1~7)", [])}
              </span>{A("span#18", [])}
              <span {...E("span#19", [])}>
                {T("상태", "상태", [])}
              </span>{A("span#19", [])}
              <span style={{ textAlign: "right" }} {...E("span#20", [])}>
                {T("점수", "점수", [])}
              </span>{A("span#20", [])}
            </div>{A("div#14", [])}
            {' '}
            {(v.rows || []).map((r, r_i) => (
              <Fragment key={r_i}>
                <button onClick={r.pick} style={{ height: "58px", display: "grid", gridTemplateColumns: "150px 58px 54px 1fr 96px 70px", gap: "8px", alignItems: "center", padding: "0 8px", borderRadius: "10px", textAlign: "left", background: r.bg, border: r.border }} {...E("button#21", [r_i])}>
                  <span style={{ display: "flex", flexDirection: "column", gap: "1px" }} {...E("span#22", [r_i])}>
                    <span style={{ fontSize: "14px", fontWeight: "600" }} {...E("span#23", [r_i])}>
                      {r.name}
                    </span>{A("span#23", [r_i])}
                    <span style={{ fontSize: "11px", color: r.noteColor }} {...E("span#24", [r_i])}>
                      {r.note}
                    </span>{A("span#24", [r_i])}
                  </span>{A("span#22", [r_i])}
                  {' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px" }} {...E("span#25", [r_i])}>
                    {r.time}
                  </span>{A("span#25", [r_i])}
                  {' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px" }} {...E("span#26", [r_i])}>
                    {r.min}
                  </span>{A("span#26", [r_i])}
                  {' '}
                  <span style={{ display: "flex", gap: "5px" }} {...E("span#27", [r_i])}>
                    {(r.dots || []).map((d, d_i) => (
                      <Fragment key={d_i}>
                        <span style={{ width: "16px", height: "16px", boxSizing: "border-box", borderRadius: "50%", background: d.bg, border: `2px solid ${d.bd}` }} {...E("span#28", [r_i, d_i])} />{A("span#28", [r_i, d_i])}
                      </Fragment>
                    ))}
                  </span>{A("span#27", [r_i])}
                  {' '}
                  <span style={{ justifySelf: "start", padding: "2px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: r.chipBg, color: r.chipFg }} {...E("span#29", [r_i])}>
                    {r.status}
                  </span>{A("span#29", [r_i])}
                  {' '}
                  <span style={{ textAlign: "right", fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", fontWeight: "700" }} {...E("span#30", [r_i])}>
                    {r.score}
                  </span>{A("span#30", [r_i])}
                </button>{A("button#21", [r_i])}
              </Fragment>
            ))}
          </section>{A("section:제출 답안 목록", [])}
          {' '}
          <div style={{ flex: "1", minHeight: "0", display: "flex", gap: "10px" }} {...E("div#31", [])}>
            <section style={{ flex: "1", minWidth: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("section#32", [])}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#33", [])}>
                <h2 style={{ margin: "0", fontSize: "14px" }} {...E("h2#34", [])}>
                  {T("점수 분포 (채점 완료 12)", "점수 분포 (채점 완료 12)", [])}
                </h2>{A("h2#34", [])}
                <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#35", [])}>
                  평균 {v.avg}
                </span>{A("span#35", [])}
              </div>{A("div#33", [])}
              {' '}
              <div style={{ flex: "1", minHeight: "0", display: "flex", alignItems: "flex-end", gap: "8px", paddingTop: "4px" }} {...E("div#36", [])}>
                {(v.bins || []).map((b, b_i) => (
                  <Fragment key={b_i}>
                    <div style={{ flex: "1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: "3px", height: "100%" }} {...E("div#37", [b_i])}>
                      <span style={{ fontSize: "11px", fontFamily: "'IBM Plex Mono', monospace" }} {...E("span#38", [b_i])}>
                        {b.n}
                      </span>{A("span#38", [b_i])}
                      {' '}
                      <div style={{ width: "100%", height: b.h, background: b.c, borderRadius: "4px 4px 0 0", minHeight: "3px" }} {...E("div#39", [b_i])} />{A("div#39", [b_i])}
                      {' '}
                      <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#40", [b_i])}>
                        {b.label}
                      </span>{A("span#40", [b_i])}
                    </div>{A("div#37", [b_i])}
                  </Fragment>
                ))}
              </div>{A("div#36", [])}
            </section>{A("section#32", [])}
            {' '}
            <section style={{ flex: "1", minWidth: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section#41", [])}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#42", [])}>
                <h2 style={{ margin: "0", fontSize: "14px" }} {...E("h2#43", [])}>
                  {T("선택 답안 미리보기", "선택 답안 미리보기", [])}
                </h2>{A("h2#43", [])}
                <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#44", [])}>
                  {v.sel.name} · {v.sel.code}
                </span>{A("span#44", [])}
              </div>{A("div#42", [])}
              {' '}
              <div style={{ flex: "1", minHeight: "80px", position: "relative", border: "1px solid #E5E8EB", borderRadius: "10px", overflow: "hidden" }} {...E("div#45", [])}>
                <DefMap showFire={false} showObstacle={false} hintSize={["100%","100%"]} {...E("dc-import#46", [])} />{A("dc-import#46", [])}
              </div>{A("div#45", [])}
              {' '}
              <a href="DefInstructor.dc.html" style={{ flex: "none", height: "48px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "15px", fontWeight: "700", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("a:평가 시작", [])}>
                {T("평가 시작", "평가 시작", [])}
              </a>{A("a:평가 시작", [])}
            </section>{A("section#41", [])}
          </div>{A("div#31", [])}
        </main>{A("main#6", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#47", [])}>
          <button style={{ height: "48px", padding: "0 16px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "15px" }} {...E("button:루브릭 편집", [])}>
            {T("루브릭 편집", "루브릭 편집", [])}
          </button>{A("button:루브릭 편집", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#4E5968" }} {...E("span#48", [])}>
            {T("2차 채점 표본 3건 · 평가자 간 일치도 계산에 사용", "2차 채점 표본 3건 · 평가자 간 일치도 계산에 사용", [])}
          </span>{A("span#48", [])}
          {' '}
          <a href="DefInstructor.dc.html" style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: "#191F28", color: "#FFFFFF", fontSize: "15px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:다음 미채점 답안", [])}>
            {T("다음 미채점 답안", "다음 미채점 답안", [])}
          </a>{A("a:다음 미채점 답안", [])}
        </footer>{A("footer#47", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefInstQueue.defaultProps = defaultProps;
