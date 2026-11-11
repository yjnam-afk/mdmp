// GENERATED from StudentHome.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';


export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class StudentHome extends DCLogic {
  constructor(props) { super(props); this.state = { f: '전체', sel: 0 }; }
  renderVals() {
    const s = this.state;
    const STEP = ['계획', '임무분석', '방책수립', '방책분석', '비교', '승인', '명령'];
    const chip = { '진행 중': ['#FFE0B0', '#C24700'], '공개 예정': ['#F2F4F6', '#333D4B'], '평가 대기': ['#C9E2FF', '#194AA6'], '평가 완료': ['#DFF5EA', '#027648'] };
    const T = [
      { code: 'A-03', type: '공격', name: '대대 공격 작전명령', status: '진행 중', flow: 1, done: 2, active: 3,
        meta: [['교관', '홍길동 교관'], ['공개', '10-15 09:00'], ['제한시간', '3시간'], ['남은 시간', '02:31:40']],
        note: '3단계 방책수립 작성 중 · 산출물 9 / 28 · 도/서식 2 / 8',
        actions: [['처음부터 보기', 'Main.dc.html', false], ['이어서 작성 · 3단계', 'COA.dc.html', true]],
        foot: '제출 전까지 모든 단계를 자유롭게 오갈 수 있습니다. 제출하면 버전이 고정됩니다.', primary: ['이어서 작성 · 방책수립', 'COA.dc.html'] },
      { code: 'D-02', type: '방어', name: '대대 방어 작전명령', status: '공개 예정', flow: 0, done: 0, active: 0,
        meta: [['교관', '홍길동 교관'], ['공개', '10-17 09:00'], ['제한시간', '3시간'], ['사전 열람', '상급부대 명령 가능']],
        note: '공개 전에는 상급부대 계획·명령과 작전지역 지도만 열람할 수 있습니다',
        actions: [['사전 자료 열람', 'DefMain.dc.html', false]],
        foot: '공개 시각이 되면 1단계 계획·명령수령부터 작성이 시작됩니다.', primary: ['사전 자료 열람', 'DefMain.dc.html'] },
      { code: 'A-01', type: '공격', name: '중대 공격 작전명령', status: '평가 완료', flow: 4, done: 7, active: 0,
        meta: [['교관', '홍길동 교관'], ['제출', '10-08 11:42'], ['소요', '94분'], ['등급', 'B+ · 84점 · 합격']],
        note: '교관 주석 3개 · 종합 코멘트 있음 · 학습자료로 공개됨',
        actions: [['제출 답안 보기', 'Order.dc.html', false], ['평가 결과 · 피드백', 'StudentResult.dc.html', true]],
        foot: '평가 결과와 교관 주석은 학생 원본과 별도로 저장되어 언제든 다시 볼 수 있습니다.', primary: ['평가 결과 · 피드백 보기', 'StudentResult.dc.html'] }
    ];
    const FLOW = [['과제 수령', '교관 배포'], ['1~7단계 작성', '학생 · 자동 저장'], ['제출', '버전 고정'], ['교관 평가', '루브릭 · 주석'], ['결과 · 피드백', '학습자료 환류']];
    const names = ['전체', '진행 중', '공개 예정', '평가 완료'];
    const shown = T.map((t, i) => ({ t: t, i: i })).filter((x) => s.f === '전체' || x.t.status === s.f);
    const cur = T[s.sel];
    return {
      tiles: [{ label: '진행 중', value: '1', color: '#E45600' }, { label: '공개 예정', value: '1', color: '#333D4B' }, { label: '평가 완료', value: '1', color: '#027648' }, { label: '남은 시간 (A-03)', value: '02:31', color: '#191F28' }],
      flowTask: '[' + cur.code + '] ' + cur.name,
      flow: FLOW.map((f, i) => {
        const st = i < cur.flow ? 'done' : (i === cur.flow ? 'active' : 'todo');
        return { n: i + 1, name: f[0], who: f[1], bg: st === 'active' ? '#E8F3FF' : 'transparent', dotBg: st === 'done' ? '#3182F6' : (st === 'active' ? '#FFBD51' : '#FFFFFF'), dotFg: st === 'done' ? '#FFFFFF' : '#191F28', dotBd: st === 'done' ? '#3182F6' : (st === 'active' ? '#FFBD51' : '#D1D6DB') };
      }),
      filters: names.map((n) => ({ name: n, pick: () => this.setState({ f: n }), bg: s.f === n ? '#191F28' : '#FFFFFF', fg: s.f === n ? '#FFFFFF' : '#191F28', bd: s.f === n ? '#191F28' : '#D1D6DB', fw: s.f === n ? '700' : '500' })),
      tasks: shown.map((x) => {
        const t = x.t, on = s.sel === x.i, c = chip[t.status];
        return {
          code: t.code, type: t.type, name: t.name, status: t.status, chipBg: c[0], chipFg: c[1],
          typeBg: t.type === '공격' ? '#FFD4D6' : '#C9E2FF', typeFg: t.type === '공격' ? '#A51926' : '#194AA6',
          border: on ? '2px solid #3182F6' : '1px solid #E5E8EB',
          pick: () => this.setState({ sel: x.i }),
          meta: t.meta.map((m) => ({ k: m[0], v: m[1] })),
          steps: STEP.map((n, i) => { const k = i + 1; const st = k <= t.done ? 'done' : (k === t.active ? 'active' : 'todo'); return { name: n, bar: st === 'done' ? '#3182F6' : (st === 'active' ? '#FFBD51' : '#F2F4F6'), fg: st === 'todo' ? '#8B95A1' : '#191F28' }; }),
          note: t.note, noteColor: t.status === '진행 중' ? '#C24700' : '#4E5968',
          actions: t.actions.map((a) => ({ name: a[0], href: a[1], fw: a[2] ? '700' : '500', bg: a[2] ? '#191F28' : '#FFFFFF', fg: a[2] ? '#FFFFFF' : '#191F28', bd: a[2] ? '#191F28' : '#D1D6DB' }))
        };
      }),
      notices: [
        { text: '[A-03] 2단계 임무분석 작성 시 재기술 임무에 최종상태를 반드시 포함하세요.', time: '08:40', dot: '#F57800' },
        { text: '[A-01] 평가 결과가 공개되었습니다. 교관 주석과 종합 코멘트를 확인하세요.', time: '어제', dot: '#3182F6' },
        { text: '[D-02] 대대 방어 과제가 10-17 09:00에 공개됩니다. 상급부대 명령을 미리 읽어 두세요.', time: '어제', dot: '#8B95A1' },
        { text: '[A-01] 우수 답안 2건이 학습자료로 공개되었습니다. 내 답안과 나란히 비교할 수 있습니다.', time: '10-09', dot: '#8B95A1' },
        { text: '단말 앱이 v0.9로 갱신되었습니다. 오프라인 작성 중 자동 저장 간격이 30초로 줄었습니다.', time: '10-07', dot: '#8B95A1' }
      ],
      footNote: cur.foot, primaryLabel: cur.primary[0], primaryHref: cur.primary[1]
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
              {T("학생장교 모드 · 00기 1반 · 학생 03", "학생장교 모드 · 00기 1반 · 학생 03", [])}
            </span>{A("span#4", [])}
            {' '}
            <h1 style={{ margin: "0", fontSize: "20px", fontWeight: "700" }} {...E("h1#5", [])}>
              {T("내 과제", "내 과제", [])}
            </h1>{A("h1#5", [])}
          </div>{A("div#3", [])}
          {' '}
          <a href="StudentHome.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "700", textDecoration: "none", color: "#1B64DA", background: "#E8F3FF", border: "1px solid #E8F3FF" }} {...E("a:내 과제", [])}>
            {T("내 과제~2", "내 과제", [])}
          </a>{A("a:내 과제", [])}
          {' '}
          <a href="StudentResult.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:평가 결과", [])}>
            {T("평가 결과", "평가 결과", [])}
          </a>{A("a:평가 결과", [])}
          {' '}
          <a href="StudentLearn.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:학습자료", [])}>
            {T("학습자료", "학습자료", [])}
          </a>{A("a:학습자료", [])}
          {' '}
          <a href="Library.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:도/서식 보관함", [])}>
            {T("도/서식 보관함", "도/서식 보관함", [])}
          </a>{A("a:도/서식 보관함", [])}
          {' '}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "1px", paddingLeft: "6px" }} {...E("div#6", [])}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px" }} {...E("span#7", [])}>
              {T("08:53", "08:53", [])}
            </span>{A("span#7", [])}
            {' '}
            <span style={{ fontSize: "11px", color: "#6B7684", display: "flex", alignItems: "center", gap: "5px" }} {...E("span#8", [])}>
              <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#15C47E" }} {...E("span#9", [])} />{A("span#9", [])}
              {T("동기화됨", "동기화됨", [])}
            </span>{A("span#8", [])}
          </div>{A("div#6", [])}
        </header>{A("header#2", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "14px 20px", display: "flex", flexDirection: "column", gap: "10px" }} {...E("main#10", [])}>
          <section aria-label="요약" style={{ flex: "none", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px" }} {...E("section:요약", [])}>
            {(v.tiles || []).map((t, t_i) => (
              <Fragment key={t_i}>
                <div style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 12px", display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#11", [t_i])}>
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#12", [t_i])}>
                    {t.label}
                  </span>{A("span#12", [t_i])}
                  {' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "22px", fontWeight: "700", color: t.color }} {...E("span#13", [t_i])}>
                    {t.value}
                  </span>{A("span#13", [t_i])}
                </div>{A("div#11", [t_i])}
              </Fragment>
            ))}
          </section>{A("section:요약", [])}
          {' '}
          <section aria-label="과제 진행 흐름" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 14px 10px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("section:과제 진행 흐름", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#14", [])}>
              <h2 style={{ margin: "0", fontSize: "14px" }} {...E("h2#15", [])}>
                과제 진행 흐름 · {v.flowTask}
              </h2>{A("h2#15", [])}
              {' '}
              <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#16", [])}>
                {T("선택한 과제 기준", "선택한 과제 기준", [])}
              </span>{A("span#16", [])}
            </div>{A("div#14", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }} {...E("div#17", [])}>
              {(v.flow || []).map((f, f_i) => (
                <Fragment key={f_i}>
                  <div style={{ flex: "1", display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", padding: "6px 4px", borderRadius: "10px", background: f.bg }} {...E("div#18", [f_i])}>
                    <span style={{ width: "24px", height: "24px", borderRadius: "50%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", background: f.dotBg, color: f.dotFg, border: `1.5px solid ${f.dotBd}` }} {...E("span#19", [f_i])}>
                      {f.n}
                    </span>{A("span#19", [f_i])}
                    {' '}
                    <span style={{ fontSize: "12px", fontWeight: "600", textAlign: "center" }} {...E("span#20", [f_i])}>
                      {f.name}
                    </span>{A("span#20", [f_i])}
                    {' '}
                    <span style={{ fontSize: "10px", color: "#4E5968", textAlign: "center" }} {...E("span#21", [f_i])}>
                      {f.who}
                    </span>{A("span#21", [f_i])}
                  </div>{A("div#18", [f_i])}
                </Fragment>
              ))}
            </div>{A("div#17", [])}
          </section>{A("section:과제 진행 흐름", [])}
          {' '}
          <div style={{ flex: "none", display: "flex", alignItems: "center", gap: "6px" }} {...E("div#22", [])}>
            {(v.filters || []).map((f, f_i) => (
              <Fragment key={f_i}>
                <button onClick={f.pick} style={{ height: "44px", padding: "0 12px", borderRadius: "999px", fontSize: "13px", fontWeight: f.fw, background: f.bg, color: f.fg, border: `1.5px solid ${f.bd}` }} {...E("button#23", [f_i])}>
                  {f.name}
                </button>{A("button#23", [f_i])}
              </Fragment>
            ))}
            {' '}
            <span style={{ marginLeft: "auto", fontSize: "12px", color: "#4E5968" }} {...E("span#24", [])}>
              {T("과제를 누르면 흐름과 안내가 바뀝니다", "과제를 누르면 흐름과 안내가 바뀝니다", [])}
            </span>{A("span#24", [])}
          </div>{A("div#22", [])}
          {' '}
          <section aria-label="과제 목록" style={{ flex: "none", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:과제 목록", [])}>
            {(v.tasks || []).map((t, t_i) => (
              <Fragment key={t_i}>
                <div onClick={t.pick} role="button" tabIndex={0} style={{ flex: "none", background: "#FFFFFF", border: t.border, borderRadius: "16px", padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: "8px", cursor: "pointer" }} {...E("div#25", [t_i])}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#26", [t_i])}>
                    <span style={{ padding: "3px 9px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: t.typeBg, color: t.typeFg }} {...E("span#27", [t_i])}>
                      {t.type}
                    </span>{A("span#27", [t_i])}
                    {' '}
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", color: "#4E5968" }} {...E("span#28", [t_i])}>
                      [{t.code}]
                    </span>{A("span#28", [t_i])}
                    {' '}
                    <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#29", [t_i])}>
                      {t.name}
                    </h2>{A("h2#29", [t_i])}
                    {' '}
                    <span style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: t.chipBg, color: t.chipFg }} {...E("span#30", [t_i])}>
                      {t.status}
                    </span>{A("span#30", [t_i])}
                  </div>{A("div#26", [t_i])}
                  {' '}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "10px", fontSize: "13px" }} {...E("div#31", [t_i])}>
                    {(t.meta || []).map((m, m_i) => (
                      <Fragment key={m_i}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "1px" }} {...E("div#32", [t_i, m_i])}>
                          <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#33", [t_i, m_i])}>
                            {m.k}
                          </span>{A("span#33", [t_i, m_i])}
                          <span style={{ fontWeight: "500" }} {...E("span#34", [t_i, m_i])}>
                            {m.v}
                          </span>{A("span#34", [t_i, m_i])}
                        </div>{A("div#32", [t_i, m_i])}
                      </Fragment>
                    ))}
                  </div>{A("div#31", [t_i])}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }} {...E("div#35", [t_i])}>
                    {(t.steps || []).map((s, s_i) => (
                      <Fragment key={s_i}>
                        <div style={{ flex: "1", display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }} {...E("div#36", [t_i, s_i])}>
                          <div style={{ width: "100%", height: "8px", borderRadius: "4px", background: s.bar }} {...E("div#37", [t_i, s_i])} />{A("div#37", [t_i, s_i])}
                          {' '}
                          <span style={{ fontSize: "10px", color: s.fg }} {...E("span#38", [t_i, s_i])}>
                            {s.name}
                          </span>{A("span#38", [t_i, s_i])}
                        </div>{A("div#36", [t_i, s_i])}
                      </Fragment>
                    ))}
                  </div>{A("div#35", [t_i])}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#39", [t_i])}>
                    <span style={{ flex: "1", fontSize: "12px", color: t.noteColor }} {...E("span#40", [t_i])}>
                      {t.note}
                    </span>{A("span#40", [t_i])}
                    {' '}
                    {(t.actions || []).map((a, a_i) => (
                      <Fragment key={a_i}>
                        <a href={a.href} style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", fontSize: "14px", fontWeight: a.fw, textDecoration: "none", display: "flex", alignItems: "center", background: a.bg, color: a.fg, border: `1px solid ${a.bd}` }} {...E("a#41", [t_i, a_i])}>
                          {a.name}
                        </a>{A("a#41", [t_i, a_i])}
                      </Fragment>
                    ))}
                  </div>{A("div#39", [t_i])}
                </div>{A("div#25", [t_i])}
              </Fragment>
            ))}
          </section>{A("section:과제 목록", [])}
          {' '}
          <section aria-label="교관 공지" style={{ flex: "1", minHeight: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 14px 10px", display: "flex", flexDirection: "column", gap: "4px", overflow: "hidden" }} {...E("section:교관 공지", [])}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }} {...E("div#42", [])}>
              <h2 style={{ margin: "0 0 2px", fontSize: "14px" }} {...E("h2#43", [])}>
                {T("교관 공지 · 알림", "교관 공지 · 알림", [])}
              </h2>{A("h2#43", [])}
              <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#44", [])}>
                {T("읽지 않음 2", "읽지 않음 2", [])}
              </span>{A("span#44", [])}
            </div>{A("div#42", [])}
            {' '}
            {(v.notices || []).map((n, n_i) => (
              <Fragment key={n_i}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", minHeight: "28px", fontSize: "13px" }} {...E("div#45", [n_i])}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: n.dot, flex: "none" }} {...E("span#46", [n_i])} />{A("span#46", [n_i])}
                  {' '}
                  <span style={{ flex: "1" }} {...E("span#47", [n_i])}>
                    {n.text}
                  </span>{A("span#47", [n_i])}
                  {' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", color: "#4E5968" }} {...E("span#48", [n_i])}>
                    {n.time}
                  </span>{A("span#48", [n_i])}
                </div>{A("div#45", [n_i])}
              </Fragment>
            ))}
          </section>{A("section:교관 공지", [])}
        </main>{A("main#10", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#49", [])}>
          <span style={{ flex: "1", fontSize: "13px", color: "#4E5968" }} {...E("span#50", [])}>
            {v.footNote}
          </span>{A("span#50", [])}
          {' '}
          <a href={v.primaryHref} style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a#51", [])}>
            {v.primaryLabel}
          </a>{A("a#51", [])}
        </footer>{A("footer#49", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
StudentHome.defaultProps = defaultProps;
