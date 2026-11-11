// GENERATED from InstAuthor.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { AtkMap, DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class InstAuthor extends DCLogic {
  constructor(props) {
    super(props);
    const out = {};
    [3, 6, 4, 3, 3, 2, 7].forEach((n, si) => { for (let i = 0; i < n; i++) out[si + '-' + i] = true; });
    out['1-5'] = false; out['6-6'] = false;
    this.state = { step: 0, type: 'def', unit: 1, hours: 3, titleEdit: null, scenarioEdit: null, enemyEdit: null, openAt: '10-17 09:00', cls: { 0: true, 1: false, 2: false, 3: false }, atts: { 0: true, 1: true, 2: true, 3: false }, map: 0, out: out, refs: { 0: true, 1: true, 2: false, 3: false }, layers: [true, true, true, true, true, true, true, true], w: [10, 30, 20, 20, 10, 10], tags: { 0: true, 1: true, 2: true, 3: true, 4: false }, opts: { 0: true, 1: true, 2: true, 3: false }, sample: 3 };
  }
  renderVals() {
    const s = this.state;
    const def = s.type === 'def';
    const code = def ? 'D-02' : 'A-04';
    const UNITS = ['중대', '보병대대(증강)', '연대'];
    const title = s.titleEdit !== null ? s.titleEdit : UNITS[s.unit].replace('(증강)', '') + ' ' + (def ? '방어' : '공격') + ' 작전명령';
    const scenario = s.scenarioEdit !== null ? s.scenarioEdit : (def ? '[연대 방어 · 하천선 방어 시나리오]' : '[연대 공격 · 하천선 돌파 시나리오]');
    const enemy = s.enemyEdit !== null ? s.enemyEdit : (def ? '적 1개 기계화보병연대가 D-1 야간 하천선 북안에 전개, D일 06:00 이후 공격 예상. 주공은 도엽 B 중앙 축선, 포병 2개 대대 지원.' : '적 1개 보병대대가 목표 1 일대에 급편방어 중, 전초를 하천선 남안에 운용. 역습 전력은 1개 전차중대로 추정.');
    const CLS = [['00기 1반', 40], ['00기 2반', 38], ['00기 3반', 41], ['고군반 A조', 12]];
    const ATT = [['PDF', (def ? '연대 방어' : '연대 공격') + ' 작전명령 제1호'], ['PDF', '부록 2 정보 · 적 상황판단'], ['IMG', '연대 작전투명도'], ['PDF', '부록 4 화력지원계획']];
    const MAPS = def ? ['도엽 B · 방어 지역 · 1:25,000', '도엽 B-2 · 1:50,000', '도엽 C · 산악'] : ['도엽 A · 공격 지역 · 1:25,000', '도엽 A-2 · 1:50,000', '도엽 D · 하천선'];
    const STAGES = [
      ['계획·명령수령', ['지휘관 최초 계획지침', '최초 시간사용계획', '준비명령']],
      ['임무분석', ['상급부대 임무·의도', '필수·묵시과업', '제한사항·가정', '재기술 임무', '최초 지휘관 의도', 'CCIR · EEFI']],
      ['방책수립', ['상대적 전투력 분석', '작전의 틀', '작전개념', '방책도']],
      ['방책분석', ['워게임 기록', '통합전투력운용도표', '보완된 방책']],
      ['방책비교', ['장·단점 분석', '평가요소·가중치', '방책비교표']],
      ['방책승인', ['방책 건의', '조정·보완 사항']],
      ['명령완성·하달', ['1 상황', '2 임무', '3 실시', '4 작전지속지원', '5 지휘·통신', '부록 7종', '전투편성']]
    ];
    const REFS = ['교범 발췌 (MDMP 절차)', '군대부호 사전', '상급부대 정보판단', '지난 과제 우수 답안'];
    const LAY = [['적 방책', '#BC1B2A'], ['전투편성', '#191F28'], ['정보', '#5B3A8C'], [def ? '기동 (방어계획도)' : '기동 (방책도)', '#1957C2'], ['화력', '#BC1B2A'], ['방호', '#027648'], ['지속지원', '#8A6D1F'], ['지휘통제', '#333D4B']];
    const RUB = [['1 계획·명령수령', '지휘관 최초 계획지침 · 시간사용계획 · 준비명령'], ['2 임무분석', '필수 산출물 · 준수/금지사항 · 임무진술 · 최초 지휘관 의도 · CCIR/EEFI'], ['3 방책수립', '상대적 전투력 · 작전의 틀 · 작전개념 · 도/서식'], ['4 방책분석', '아 행동–적 대응–아 역대응 · 통합전투력운용도표'], ['5~6 비교·승인', '장·단점 · 평가요소/가중치 · 총계/우선순위'], ['7 명령완성', '5개항 · 주요과업 · 작전개념 · 부록']];
    const TAGS = ['의도–실시 불일치', '필수과업 누락', '통제수단 미설정', '도/서식 간 모순', def ? '주방어지역 미지정' : '공격개시선 미지정'];
    const OPTS = [['블라인드 채점', '채점 화면에 학생 이름 대신 답안 코드 표시'], ['학생 사전 열람 허용', '공개 전 상급부대 명령 · 지도 열람 (작성은 불가)'], ['학습자료 후보 자동 추천', '상위 10% 답안을 학습자료 후보로 표시'], ['작성 과정 기록', '단계별 소요시간 · 수정 이력 저장 (평가 화면 재생)']];
    const set = (k, v) => this.setState({ [k]: v });
    const tog = (k, i) => () => set(k, Object.assign({}, s[k], { [i]: !s[k][i] }));
    const classCount = Object.keys(s.cls).filter((k) => s.cls[k]).length;
    const studentCount = CLS.reduce((a, c, i) => a + (s.cls[i] ? c[1] : 0), 0);
    const attCount = Object.keys(s.atts).filter((k) => s.atts[k]).length;
    let outOn = 0, outAll = 0;
    const stages = STAGES.map((st, si) => {
      const items = st[1].map((n, i) => { const k = si + '-' + i; const o = !!s.out[k]; outAll += 1; if (o) outOn += 1; return { name: n, on: o, pick: tog('out', k), bg: o ? '#E8F3FF' : '#FFFFFF', bd: o ? '#3182F6' : '#D1D6DB', dot: o ? '#3182F6' : '#FFFFFF' }; });
      const cnt = items.filter((x) => x.on).length, all = cnt === items.length;
      return { n: si + 1, name: st[0], items: items, on: cnt, all: items.length, allLabel: all ? '해제' : '전체', toggleAll: () => { const o = Object.assign({}, s.out); st[1].forEach((_, i) => { o[si + '-' + i] = !all; }); set('out', o); } };
    });
    const layerOn = s.layers.filter(Boolean).length;
    const wSum = s.w.reduce((a, b) => a + b, 0);
    const wOk = wSum === 100;
    const nTags = Object.keys(s.tags).filter((k) => s.tags[k]).length;
    const om = /^(\S+)\s+(\d{1,2}):(\d{2})$/.exec(s.openAt.trim());
    const closeAt = om ? om[1] + ' ' + String((parseInt(om[2], 10) + s.hours) % 24).padStart(2, '0') + ':' + om[3] : '공개 시각 형식 확인 (MM-DD HH:MM)';
    const checks = [
      ['기본 정보 · 대상', classCount > 0, classCount > 0 ? classCount + '개 반 · ' + studentCount + '명' : '대상 반 미선택', 0],
      ['상급부대 계획 · 명령', attCount > 0, attCount + '건 첨부', 0],
      ['작전지역 지도', true, MAPS[s.map].split(' · ')[0], 0],
      ['요구 산출물', outOn > 0, outOn + ' / ' + outAll, 1],
      ['요구 도/서식', layerOn > 0, layerOn + ' / 8종', 1],
      ['루브릭 가중치', wOk, wOk ? '합계 100%' : '합계 ' + wSum + '% → 100% 필요', 2],
      ['치명적 오류 기준', nTags > 0, nTags + '개 선택', 2]
    ];
    const ready = checks.every((c) => c[1]);
    const STEPS = [['기본 정보 · 시나리오', '유형 · 부대 · 자료'], ['요구 산출물', '단계별 · 도/서식'], ['평가 · 배포', '루브릭 · 공개 시각']];
    return {
      code: code, title: title, setTitle: (e) => set('titleEdit', e.target.value), queueHref: def ? 'DefInstQueue.dc.html' : 'InstQueue.dc.html',
      steps: STEPS.map((x, i) => { const a = s.step === i, d = i < s.step; return { n: i + 1, name: x[0], sub: x[1], on: a, pick: () => set('step', i), fw: a ? '700' : '500', bg: a ? '#191F28' : '#FFFFFF', fg: a ? '#FFFFFF' : '#191F28', bd: a ? '#191F28' : '#D1D6DB', subFg: a ? '#B0B8C1' : '#4E5968', dotBg: d ? '#3182F6' : (a ? '#FFBD51' : 'transparent'), dotFg: d ? '#FFFFFF' : '#191F28', dotBd: d ? '#3182F6' : (a ? '#FFBD51' : '#D1D6DB') }; }),
      is0: s.step === 0, is1: s.step === 1, is2: s.step === 2,
      types: [['공격', 'atk'], ['방어', 'def']].map((t) => ({ name: t[0], on: s.type === t[1], pick: () => set('type', t[1]), bg: s.type === t[1] ? (t[1] === 'atk' ? '#A51926' : '#194AA6') : 'transparent', fg: s.type === t[1] ? '#FFFFFF' : '#191F28' })),
      units: UNITS.map((u, i) => ({ name: u, on: s.unit === i, pick: () => set('unit', i), bg: s.unit === i ? '#191F28' : '#FFFFFF', fg: s.unit === i ? '#FFFFFF' : '#191F28', bd: s.unit === i ? '#191F28' : '#D1D6DB' })),
      hours: s.hours, hrDown: () => set('hours', Math.max(1, s.hours - 1)), hrUp: () => set('hours', Math.min(8, s.hours + 1)),
      classes: CLS.map((c, i) => ({ name: c[0] + ' · ' + c[1] + '명', on: !!s.cls[i], pick: tog('cls', i), bg: s.cls[i] ? '#E8F3FF' : '#FFFFFF', bd: s.cls[i] ? '#3182F6' : '#D1D6DB', dot: s.cls[i] ? '#3182F6' : '#FFFFFF' })),
      classCount: classCount, studentCount: studentCount,
      scenario: scenario, setScenario: (e) => set('scenarioEdit', e.target.value),
      attCount: attCount,
      atts: ATT.map((a, i) => ({ ext: a[0], name: a[1], on: !!s.atts[i], pick: tog('atts', i), bg: s.atts[i] ? '#E8F3FF' : '#FFFFFF', fg: s.atts[i] ? '#191F28' : '#4E5968', bd: s.atts[i] ? '#3182F6' : '#D1D6DB', x: s.atts[i] ? '✓' : '+', xFg: s.atts[i] ? '#3182F6' : '#8B95A1' })),
      maps: MAPS.map((m, i) => ({ name: m, on: s.map === i, pick: () => set('map', i), bg: s.map === i ? '#191F28' : '#FFFFFF', fg: s.map === i ? '#FFFFFF' : '#191F28', bd: s.map === i ? '#191F28' : '#D1D6DB' })),
      isAtk: !def, isDef: def, mapLabel: MAPS[s.map],
      enemy: enemy, setEnemy: (e) => set('enemyEdit', e.target.value),
      stages: stages, outOn: outOn, outAll: outAll,
      allOn: () => { const o = {}; STAGES.forEach((st, si) => st[1].forEach((_, i) => { o[si + '-' + i] = true; })); set('out', o); },
      refs: REFS.map((r, i) => ({ name: r, on: !!s.refs[i], pick: tog('refs', i), bg: s.refs[i] ? '#E8F3FF' : '#FFFFFF', bd: s.refs[i] ? '#3182F6' : '#D1D6DB', dot: s.refs[i] ? '#3182F6' : '#FFFFFF' })),
      layers: LAY.map((l, i) => ({ name: l[0], swatch: l[1], on: s.layers[i], pick: () => { const a = s.layers.slice(); a[i] = !a[i]; set('layers', a); }, bg: s.layers[i] ? '#E8F3FF' : '#FFFFFF', bd: s.layers[i] ? '#3182F6' : '#D1D6DB' })),
      layerOn: layerOn,
      rubric: RUB.map((r, i) => ({ name: r[0], desc: r[1], w: s.w[i], down: () => { const a = s.w.slice(); a[i] = Math.max(0, a[i] - 5); set('w', a); }, up: () => { const a = s.w.slice(); a[i] = Math.min(60, a[i] + 5); set('w', a); } })),
      wSum: wSum, wBg: wOk ? '#DFF5EA' : '#FFEEEE', wFg: wOk ? '#027648' : '#8A1420',
      tags: TAGS.map((t, i) => ({ name: t, on: !!s.tags[i], pick: tog('tags', i), bg: s.tags[i] ? '#FFEEEE' : '#FFFFFF', fg: s.tags[i] ? '#8A1420' : '#191F28', bd: s.tags[i] ? '#BC1B2A' : '#D1D6DB' })),
      closeAt: closeAt, openAt: s.openAt, setOpenAt: (e) => set('openAt', e.target.value),
      opts: OPTS.map((o, i) => ({ name: o[0], sub: o[1], on: !!s.opts[i], pick: tog('opts', i), box: s.opts[i] ? '#3182F6' : '#FFFFFF' })),
      sample: s.sample, smDown: () => set('sample', Math.max(0, s.sample - 1)), smUp: () => set('sample', Math.min(10, s.sample + 1)),
      checks: checks.map((c) => ({ name: c[0], val: c[2], mark: c[1] ? '✓' : '!', bg: c[1] ? '#3182F6' : '#BC1B2A', fg: '#FFFFFF', valFg: c[1] ? '#4E5968' : '#8A1420', go: () => set('step', c[3]) })),
      readyBg: ready ? '#DFF5EA' : '#FFE0B0', readyFg: ready ? '#027648' : '#C24700',
      readyText: ready ? '배포 준비 완료 · ' + s.openAt + '에 ' + studentCount + '명 단말로 자동 배포되며, 학생은 「내 과제」에서 과제를 수령합니다.' : '충족되지 않은 항목이 있습니다. 항목을 누르면 해당 단계로 이동합니다.',
      previewHref: def ? 'DefMain.dc.html' : 'Main.dc.html',
      footNote: ['학생 1단계 화면에 그대로 반영됩니다', '선택 항목은 학생 제출 점검 목록이 됩니다', '배포 후에는 루브릭만 수정할 수 있습니다'][s.step],
      prev: () => set('step', Math.max(0, s.step - 1)), noPrev: s.step === 0, prevFg: s.step === 0 ? '#B0B8C1' : '#191F28',
      next: () => set('step', Math.min(2, s.step + 1)), notLast: s.step < 2, isLast: s.step === 2, nextName: STEPS[Math.min(2, s.step + 1)][0],
      notReady: !ready, deployBg: ready ? '#3182F6' : '#B0B8C1', deployLabel: ready ? '배포 예약 · ' + code : '점검 항목 미충족', deployHref: ready ? 'InstHome.dc.html' : 'InstAuthor.dc.html'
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
              교관 모드 · 과제 출제 · 초안 [{v.code}]
            </span>{A("span#4", [])}
            {' '}
            <h1 style={{ margin: "0", fontSize: "20px", fontWeight: "700" }} {...E("h1#5", [])}>
              {v.title}
            </h1>{A("h1#5", [])}
          </div>{A("div#3", [])}
          {' '}
          <a href="InstHome.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:과제 현황", [])}>
            {T("과제 현황", "과제 현황", [])}
          </a>{A("a:과제 현황", [])}
          {' '}
          <a href="InstAuthor.dc.html" style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "700", textDecoration: "none", color: "#1B64DA", background: "#E8F3FF", border: "1px solid #E8F3FF" }} {...E("a:과제 출제", [])}>
            {T("과제 출제", "과제 출제", [])}
          </a>{A("a:과제 출제", [])}
          {' '}
          <a href={v.queueHref} style={{ height: "44px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", display: "flex", alignItems: "center", fontSize: "14px", fontWeight: "500", textDecoration: "none", color: "#191F28", background: "transparent", border: "1px solid #D1D6DB" }} {...E("a:답안 평가", [])}>
            {T("답안 평가", "답안 평가", [])}
          </a>{A("a:답안 평가", [])}
          {' '}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "1px", paddingLeft: "6px" }} {...E("div#6", [])}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "15px" }} {...E("span#7", [])}>
              {T("08:55", "08:55", [])}
            </span>{A("span#7", [])}
            {' '}
            <span style={{ fontSize: "11px", color: "#6B7684", display: "flex", alignItems: "center", gap: "5px" }} {...E("span#8", [])}>
              <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#15C47E" }} {...E("span#9", [])} />{A("span#9", [])}
              {T("초안 자동 저장", "초안 자동 저장", [])}
            </span>{A("span#8", [])}
          </div>{A("div#6", [])}
        </header>{A("header#2", [])}
        {' '}
        <nav aria-label="출제 단계" style={{ height: "60px", flex: "none", boxSizing: "border-box", padding: "8px 20px 0", display: "flex", gap: "6px" }} {...E("nav:출제 단계", [])}>
          {(v.steps || []).map((s, s_i) => (
            <Fragment key={s_i}>
              <button onClick={s.pick} aria-current={s.on} style={{ flex: "1", height: "48px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: "14px", fontWeight: s.fw, background: s.bg, color: s.fg, border: `1.5px solid ${s.bd}` }} {...E("button#10", [s_i])}>
                <span style={{ width: "24px", height: "24px", borderRadius: "50%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px", background: s.dotBg, color: s.dotFg, border: `1.5px solid ${s.dotBd}` }} {...E("span#11", [s_i])}>
                  {s.n}
                </span>{A("span#11", [s_i])}
                {s.name}{' '}
                <span style={{ fontSize: "11px", fontWeight: "500", color: s.subFg }} {...E("span#12", [s_i])}>
                  {s.sub}
                </span>{A("span#12", [s_i])}
              </button>{A("button#10", [s_i])}
            </Fragment>
          ))}
        </nav>{A("nav:출제 단계", [])}
        {' '}
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "10px 20px 12px", display: "flex", flexDirection: "column", gap: "10px", overflow: "hidden" }} {...E("main#13", [])}>
          {v.is0 ? (
            <>
              <section aria-label="기본 정보" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:기본 정보", [])}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#14", [])}>
                  <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#15", [])}>
                    {T("1", "1", [])}
                  </span>{A("span#15", [])}
                  {' '}
                  <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#16", [])}>
                    {T("기본 정보", "기본 정보", [])}
                  </h2>{A("h2#16", [])}
                  {' '}
                  <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#17", [])}>
                    과제 코드는 유형·순번으로 자동 부여 [{v.code}]
                  </span>{A("span#17", [])}
                </div>{A("div#14", [])}
                {' '}
                <div style={{ display: "flex", gap: "10px" }} {...E("div#18", [])}>
                  <label style={{ flex: "1.4", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#19", [])}>
                    {T("과제명", "과제명", [])}{' '}
                    <input defaultValue={v.title} onChange={v.setTitle} style={{ height: "46px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "15px", color: "#191F28" }} {...E("input#20", [])} />{A("input#20", [])}
                  </label>{A("label#19", [])}
                  {' '}
                  <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#21", [])}>
                    {T("작전 유형", "작전 유형", [])}{' '}
                    <div role="radiogroup" style={{ display: "flex", gap: "4px", padding: "3px", borderRadius: "12px", background: "#E5E8EB", height: "46px", boxSizing: "border-box" }} {...E("div#22", [])}>
                      {(v.types || []).map((t, t_i) => (
                        <Fragment key={t_i}>
                          <button role="radio" aria-checked={t.on} onClick={t.pick} style={{ flex: "1", borderRadius: "10px", border: "none", fontSize: "14px", fontWeight: "700", background: t.bg, color: t.fg }} {...E("button#23", [t_i])}>
                            {t.name}
                          </button>{A("button#23", [t_i])}
                        </Fragment>
                      ))}
                    </div>{A("div#22", [])}
                  </div>{A("div#21", [])}
                </div>{A("div#18", [])}
                {' '}
                <div style={{ display: "flex", gap: "10px" }} {...E("div#24", [])}>
                  <div style={{ flex: "1.4", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#25", [])}>
                    {T("작전 부대 (제대)", "작전 부대 (제대)", [])}{' '}
                    <div style={{ display: "flex", gap: "6px" }} {...E("div#26", [])}>
                      {(v.units || []).map((u, u_i) => (
                        <Fragment key={u_i}>
                          <button onClick={u.pick} aria-pressed={u.on} style={{ flex: "1", height: "44px", borderRadius: "10px", fontSize: "13px", fontWeight: "600", background: u.bg, color: u.fg, border: `1.5px solid ${u.bd}` }} {...E("button#27", [u_i])}>
                            {u.name}
                          </button>{A("button#27", [u_i])}
                        </Fragment>
                      ))}
                    </div>{A("div#26", [])}
                  </div>{A("div#25", [])}
                  {' '}
                  <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#28", [])}>
                    {T("제한시간 (1/3 – 2/3 원칙 기준)", "제한시간 (1/3 – 2/3 원칙 기준)", [])}{' '}
                    <div style={{ display: "flex", alignItems: "center", height: "44px", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden" }} {...E("div#29", [])}>
                      <button onClick={v.hrDown} aria-label="제한시간 줄이기" style={{ width: "48px", height: "100%", border: "none", background: "#F2F4F6", fontSize: "18px" }} {...E("button:제한시간 줄이기", [])}>
                        {T("−", "−", [])}
                      </button>{A("button:제한시간 줄이기", [])}
                      {' '}
                      <span style={{ flex: "1", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "16px", fontWeight: "700", color: "#191F28" }} {...E("span#30", [])}>
                        {v.hours}시간
                      </span>{A("span#30", [])}
                      {' '}
                      <button onClick={v.hrUp} aria-label="제한시간 늘리기" style={{ width: "48px", height: "100%", border: "none", background: "#F2F4F6", fontSize: "18px" }} {...E("button:제한시간 늘리기", [])}>
                        {T("+", "+", [])}
                      </button>{A("button:제한시간 늘리기", [])}
                    </div>{A("div#29", [])}
                  </div>{A("div#28", [])}
                </div>{A("div#24", [])}
                {' '}
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#31", [])}>
                  <span {...E("span#32", [])}>
                    {T("대상 기수 · 반", "대상 기수 · 반", [])}{' '}
                    <span style={{ fontSize: "11px" }} {...E("span#33", [])}>
                      (선택 {v.classCount}개 반 · {v.studentCount}명)
                    </span>{A("span#33", [])}
                  </span>{A("span#32", [])}
                  {' '}
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} {...E("div#34", [])}>
                    {(v.classes || []).map((c, c_i) => (
                      <Fragment key={c_i}>
                        <button onClick={c.pick} aria-pressed={c.on} style={{ height: "44px", padding: "0 12px", borderRadius: "999px", display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", background: c.bg, color: "#191F28", border: `1.5px solid ${c.bd}` }} {...E("button#35", [c_i])}>
                          <span style={{ width: "14px", height: "14px", boxSizing: "border-box", borderRadius: "50%", border: "2px solid #3182F6", background: c.dot }} {...E("span#36", [c_i])} />{A("span#36", [c_i])}
                          {c.name}
                        </button>{A("button#35", [c_i])}
                      </Fragment>
                    ))}
                  </div>{A("div#34", [])}
                </div>{A("div#31", [])}
              </section>{A("section:기본 정보", [])}
              {' '}
              <section aria-label="시나리오 자료" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "8px", overflow: "hidden" }} {...E("section:시나리오 자료", [])}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#37", [])}>
                  <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#38", [])}>
                    {T("2", "2", [])}
                  </span>{A("span#38", [])}
                  {' '}
                  <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#39", [])}>
                    {T("시나리오 자료", "시나리오 자료", [])}{' '}
                    <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#40", [])}>
                      {T("· 학생 1단계 화면의 「상급부대 계획·명령」「작전지역 지도」「적 상황·정보」로 표시됩니다", "· 학생 1단계 화면의 「상급부대 계획·명령」「작전지역 지도」「적 상황·정보」로 표시됩니다", [])}
                    </span>{A("span#40", [])}
                  </h2>{A("h2#39", [])}
                </div>{A("div#37", [])}
                {' '}
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#41", [])}>
                  {T("훈련 시나리오명", "훈련 시나리오명", [])}{' '}
                  <input defaultValue={v.scenario} onChange={v.setScenario} style={{ height: "46px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "15px", color: "#191F28" }} {...E("input#42", [])} />{A("input#42", [])}
                </label>{A("label#41", [])}
                {' '}
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#43", [])}>
                  <span {...E("span#44", [])}>
                    {T("상급부대 계획 · 명령 첨부", "상급부대 계획 · 명령 첨부", [])}{' '}
                    <span style={{ fontSize: "11px" }} {...E("span#45", [])}>
                      ({v.attCount}건 · 학생 단말에 사전 배포)
                    </span>{A("span#45", [])}
                  </span>{A("span#44", [])}
                  {' '}
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} {...E("div#46", [])}>
                    {(v.atts || []).map((a, a_i) => (
                      <Fragment key={a_i}>
                        <button onClick={a.pick} aria-pressed={a.on} style={{ height: "40px", padding: "0 10px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", background: a.bg, color: a.fg, border: `1px solid ${a.bd}` }} {...E("button#47", [a_i])}>
                          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "10px", padding: "1px 4px", borderRadius: "3px", background: "#F2F4F6", color: "#333D4B" }} {...E("span#48", [a_i])}>
                            {a.ext}
                          </span>{A("span#48", [a_i])}
                          {a.name}
                          <span style={{ color: a.xFg }} {...E("span#49", [a_i])}>
                            {a.x}
                          </span>{A("span#49", [a_i])}
                        </button>{A("button#47", [a_i])}
                      </Fragment>
                    ))}
                    {' '}
                    <a href="InstTemplates.dc.html" style={{ height: "40px", padding: "0 12px", boxSizing: "border-box", borderRadius: "10px", fontSize: "12px", border: "1px dashed #8B95A1", background: "#FFFFFF", color: "#2272EB", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:+ 파일 · 시나리오 보관함에서 추가", [])}>
                      {T("+ 파일 · 시나리오 보관함에서 추가", "+ 파일 · 시나리오 보관함에서 추가", [])}
                    </a>{A("a:+ 파일 · 시나리오 보관함에서 추가", [])}
                  </div>{A("div#46", [])}
                </div>{A("div#43", [])}
                {' '}
                <div style={{ flex: "none", height: "262px", display: "flex", gap: "10px" }} {...E("div#50", [])}>
                  <div style={{ flex: "1.2", minWidth: "0", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#51", [])}>
                    {T("작전지역 지도 · 도엽", "작전지역 지도 · 도엽", [])}{' '}
                    <div style={{ display: "flex", gap: "6px" }} {...E("div#52", [])}>
                      {(v.maps || []).map((m, m_i) => (
                        <Fragment key={m_i}>
                          <button onClick={m.pick} aria-pressed={m.on} style={{ flex: "1", height: "40px", borderRadius: "10px", fontSize: "12px", fontWeight: "600", background: m.bg, color: m.fg, border: `1.5px solid ${m.bd}` }} {...E("button#53", [m_i])}>
                            {m.name}
                          </button>{A("button#53", [m_i])}
                        </Fragment>
                      ))}
                    </div>{A("div#52", [])}
                    {' '}
                    <div style={{ flex: "1", minHeight: "120px", position: "relative", border: "1px solid #E5E8EB", borderRadius: "10px", overflow: "hidden", background: "#D1D6DB" }} {...E("div#54", [])}>
                      {v.isAtk ? (
                        <>
                          <AtkMap showFriendly={false} showFire={false} showObstacle={false} hintSize={["100%","100%"]} {...E("dc-import#55", [])} />{A("dc-import#55", [])}
                        </>
                      ) : null}
                      {' '}
                      {v.isDef ? (
                        <>
                          <DefMap showFriendly={false} showFire={false} showObstacle={false} hintSize={["100%","100%"]} {...E("dc-import#56", [])} />{A("dc-import#56", [])}
                        </>
                      ) : null}
                      {' '}
                      <div style={{ position: "absolute", left: "8px", top: "8px", padding: "4px 10px", borderRadius: "999px", background: "rgba(25,31,40,0.92)", color: "#FFFFFF", fontSize: "11px" }} {...E("div#57", [])}>
                        {v.mapLabel} · 적 배치만 표시 · 학생에게는 아군 도식 없이 배포
                      </div>{A("div#57", [])}
                    </div>{A("div#54", [])}
                  </div>{A("div#51", [])}
                  {' '}
                  <label style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#58", [])}>
                    {T("적 상황 · 정보 (학생 열람용)", "적 상황 · 정보 (학생 열람용)", [])}{' '}
                    <textarea value={v.enemy} onChange={v.setEnemy} style={{ flex: "1", minHeight: "80px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "13px", lineHeight: "1.5", color: "#191F28", resize: "none" }} {...E("textarea#59", [])} />{A("textarea#59", [])}
                    {' '}
                    <span style={{ fontSize: "11px" }} {...E("span#60", [])}>
                      {T("적 방책도는 학생이 2단계에서 직접 작성합니다. 여기에는 상급부대 정보판단 수준으로 기재하세요.", "적 방책도는 학생이 2단계에서 직접 작성합니다. 여기에는 상급부대 정보판단 수준으로 기재하세요.", [])}
                    </span>{A("span#60", [])}
                  </label>{A("label#58", [])}
                </div>{A("div#50", [])}
              </section>{A("section:시나리오 자료", [])}
              {' '}
              <section aria-label="교관 전용 메모" style={{ flex: "1", minHeight: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("section:교관 전용 메모", [])}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#61", [])}>
                  <span style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: "600", background: "#FFEEEE", color: "#8A1420" }} {...E("span#62", [])}>
                    {T("학생 비공개", "학생 비공개", [])}
                  </span>{A("span#62", [])}
                  {' '}
                  <h2 style={{ margin: "0", fontSize: "15px", flex: "1" }} {...E("h2#63", [])}>
                    {T("교관 전용 · 출제 의도와 모범 답안 요지", "교관 전용 · 출제 의도와 모범 답안 요지", [])}
                  </h2>{A("h2#63", [])}
                  {' '}
                  <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#64", [])}>
                    {T("답안 평가 화면의 루브릭 옆에 함께 표시됩니다", "답안 평가 화면의 루브릭 옆에 함께 표시됩니다", [])}
                  </span>{A("span#64", [])}
                </div>{A("div#61", [])}
                {' '}
                <textarea placeholder="출제 의도 · 기대하는 주공 축선 · 치명적 오류로 볼 판단 · 2차 채점자에게 전달할 기준" style={{ flex: "1", minHeight: "60px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "13px", lineHeight: "1.5", color: "#191F28", resize: "none" }} {...E("textarea:출제 의도 · 기대하는 주공 축선 · 치명적 오류로 볼 판단 · 2차 채점자에게 전달할 기준", [])} />{A("textarea:출제 의도 · 기대하는 주공 축선 · 치명적 오류로 볼 판단 · 2차 채점자에게 전달할 기준", [])}
              </section>{A("section:교관 전용 메모", [])}
            </>
          ) : null}
          {' '}
          {v.is1 ? (
            <>
              <section aria-label="단계별 요구 산출물" style={{ flex: "1", minHeight: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "8px", overflow: "hidden" }} {...E("section:단계별 요구 산출물", [])}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#65", [])}>
                  <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#66", [])}>
                    {T("3", "3", [])}
                  </span>{A("span#66", [])}
                  {' '}
                  <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#67", [])}>
                    {T("단계별 요구 산출물", "단계별 요구 산출물", [])}{' '}
                    <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#68", [])}>
                      {T("· 선택한 항목이 학생 화면의 입력란과 제출 점검 목록이 됩니다", "· 선택한 항목이 학생 화면의 입력란과 제출 점검 목록이 됩니다", [])}
                    </span>{A("span#68", [])}
                  </h2>{A("h2#67", [])}
                  {' '}
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: "700" }} {...E("span#69", [])}>
                    {v.outOn}{' '}
                    <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#70", [])}>
                      / {v.outAll}
                    </span>{A("span#70", [])}
                  </span>{A("span#69", [])}
                  {' '}
                  <button onClick={v.allOn} style={{ height: "36px", padding: "0 10px", borderRadius: "8px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "12px" }} {...E("button:전체 선택", [])}>
                    {T("전체 선택", "전체 선택", [])}
                  </button>{A("button:전체 선택", [])}
                </div>{A("div#65", [])}
                {' '}
                <div style={{ flex: "1", minHeight: "0", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", overflow: "hidden" }} {...E("div#71", [])}>
                  {(v.stages || []).map((st, st_i) => (
                    <Fragment key={st_i}>
                      <div style={{ boxSizing: "border-box", border: "1px solid #F2F4F6", borderRadius: "12px", padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px", background: "#F9FAFB" }} {...E("div#72", [st_i])}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#73", [st_i])}>
                          <span style={{ width: "20px", height: "20px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "11px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'IBM Plex Mono', monospace" }} {...E("span#74", [st_i])}>
                            {st.n}
                          </span>{A("span#74", [st_i])}
                          {' '}
                          <span style={{ fontSize: "13px", fontWeight: "700", flex: "1" }} {...E("span#75", [st_i])}>
                            {st.name}
                          </span>{A("span#75", [st_i])}
                          {' '}
                          <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#76", [st_i])}>
                            {st.on} / {st.all}
                          </span>{A("span#76", [st_i])}
                          {' '}
                          <button onClick={st.toggleAll} style={{ height: "32px", padding: "0 8px", borderRadius: "8px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "11px" }} {...E("button#77", [st_i])}>
                            {st.allLabel}
                          </button>{A("button#77", [st_i])}
                        </div>{A("div#73", [st_i])}
                        {' '}
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }} {...E("div#78", [st_i])}>
                          {(st.items || []).map((it, it_i) => (
                            <Fragment key={it_i}>
                              <button onClick={it.pick} aria-pressed={it.on} style={{ height: "34px", padding: "0 9px", borderRadius: "999px", display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", background: it.bg, color: "#191F28", border: `1.5px solid ${it.bd}` }} {...E("button#79", [st_i, it_i])}>
                                <span style={{ width: "12px", height: "12px", boxSizing: "border-box", borderRadius: "50%", border: "2px solid #3182F6", background: it.dot }} {...E("span#80", [st_i, it_i])} />{A("span#80", [st_i, it_i])}
                                {it.name}
                              </button>{A("button#79", [st_i, it_i])}
                            </Fragment>
                          ))}
                        </div>{A("div#78", [st_i])}
                      </div>{A("div#72", [st_i])}
                    </Fragment>
                  ))}
                  {' '}
                  <div style={{ boxSizing: "border-box", border: "1px solid #F2F4F6", borderRadius: "12px", padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px", background: "#FFFFFF" }} {...E("div#81", [])}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#82", [])}>
                      <span style={{ fontSize: "13px", fontWeight: "700", flex: "1" }} {...E("span#83", [])}>
                        {T("학생에게 공개할 참고자료", "학생에게 공개할 참고자료", [])}
                      </span>{A("span#83", [])}
                    </div>{A("div#82", [])}
                    {' '}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }} {...E("div#84", [])}>
                      {(v.refs || []).map((r, r_i) => (
                        <Fragment key={r_i}>
                          <button onClick={r.pick} aria-pressed={r.on} style={{ height: "34px", padding: "0 9px", borderRadius: "999px", display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", background: r.bg, color: "#191F28", border: `1.5px solid ${r.bd}` }} {...E("button#85", [r_i])}>
                            <span style={{ width: "12px", height: "12px", boxSizing: "border-box", borderRadius: "50%", border: "2px solid #3182F6", background: r.dot }} {...E("span#86", [r_i])} />{A("span#86", [r_i])}
                            {r.name}
                          </button>{A("button#85", [r_i])}
                        </Fragment>
                      ))}
                    </div>{A("div#84", [])}
                    {' '}
                    <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#87", [])}>
                      {T("미리 작성된 「도/서식 보관함」 틀도 함께 배포됩니다.", "미리 작성된 「도/서식 보관함」 틀도 함께 배포됩니다.", [])}
                    </span>{A("span#87", [])}
                  </div>{A("div#81", [])}
                </div>{A("div#71", [])}
              </section>{A("section:단계별 요구 산출물", [])}
              {' '}
              <section aria-label="요구 도/서식" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("section:요구 도/서식", [])}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#88", [])}>
                  <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#89", [])}>
                    {T("4", "4", [])}
                  </span>{A("span#89", [])}
                  {' '}
                  <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#90", [])}>
                    {T("작성 요구 도/서식", "작성 요구 도/서식", [])}{' '}
                    <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#91", [])}>
                      {T("· 전투수행기능별 · 방책도에 겹쳐 작성", "· 전투수행기능별 · 방책도에 겹쳐 작성", [])}
                    </span>{A("span#91", [])}
                  </h2>{A("h2#90", [])}
                  {' '}
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#92", [])}>
                    {v.layerOn} / 8종
                  </span>{A("span#92", [])}
                </div>{A("div#88", [])}
                {' '}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "6px" }} {...E("div#93", [])}>
                  {(v.layers || []).map((l, l_i) => (
                    <Fragment key={l_i}>
                      <button onClick={l.pick} aria-pressed={l.on} style={{ height: "44px", padding: "0 10px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: "600", background: l.bg, color: "#191F28", border: `1.5px solid ${l.bd}` }} {...E("button#94", [l_i])}>
                        <span style={{ width: "12px", height: "12px", borderRadius: "50%", background: l.swatch }} {...E("span#95", [l_i])} />{A("span#95", [l_i])}
                        {l.name}
                      </button>{A("button#94", [l_i])}
                    </Fragment>
                  ))}
                </div>{A("div#93", [])}
              </section>{A("section:요구 도/서식", [])}
            </>
          ) : null}
          {' '}
          {v.is2 ? (
            <>
              <section aria-label="평가 루브릭" style={{ flex: "none", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 10px", display: "flex", flexDirection: "column", gap: "4px" }} {...E("section:평가 루브릭", [])}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#96", [])}>
                  <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#97", [])}>
                    {T("5", "5", [])}
                  </span>{A("span#97", [])}
                  {' '}
                  <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#98", [])}>
                    {T("단계별 평가 루브릭", "단계별 평가 루브릭", [])}{' '}
                    <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#99", [])}>
                      {T("· 영역별 A+~F · 가중 합산 · 기준 문구는 템플릿에서 불러옴", "· 영역별 A+~F · 가중 합산 · 기준 문구는 템플릿에서 불러옴", [])}
                    </span>{A("span#99", [])}
                  </h2>{A("h2#98", [])}
                  {' '}
                  <a href="InstTemplates.dc.html" style={{ height: "36px", padding: "0 10px", boxSizing: "border-box", borderRadius: "8px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "12px", color: "#191F28", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:템플릿 불러오기", [])}>
                    {T("템플릿 불러오기", "템플릿 불러오기", [])}
                  </a>{A("a:템플릿 불러오기", [])}
                  {' '}
                  <span style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "13px", fontWeight: "700", fontFamily: "'IBM Plex Mono', monospace", background: v.wBg, color: v.wFg }} {...E("span#100", [])}>
                    합계 {v.wSum}%
                  </span>{A("span#100", [])}
                </div>{A("div#96", [])}
                {' '}
                {(v.rubric || []).map((r, r_i) => (
                  <Fragment key={r_i}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "48px", borderBottom: "1px solid #F2F4F6" }} {...E("div#101", [r_i])}>
                      <span style={{ fontSize: "13px", fontWeight: "600", width: "118px", flex: "none" }} {...E("span#102", [r_i])}>
                        {r.name}
                      </span>{A("span#102", [r_i])}
                      {' '}
                      <span style={{ flex: "1", fontSize: "11px", color: "#4E5968", lineHeight: "1.35" }} {...E("span#103", [r_i])}>
                        {r.desc}
                      </span>{A("span#103", [r_i])}
                      {' '}
                      <div style={{ display: "flex", alignItems: "center", height: "40px", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden", flex: "none" }} {...E("div#104", [r_i])}>
                        <button onClick={r.down} aria-label={`${r.name} 가중치 줄이기`} style={{ width: "40px", height: "100%", border: "none", background: "#F2F4F6", fontSize: "16px" }} {...E("button#105", [r_i])}>
                          {T("−~2", "−", [r_i])}
                        </button>{A("button#105", [r_i])}
                        {' '}
                        <span style={{ width: "52px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: "700" }} {...E("span#106", [r_i])}>
                          {r.w}%
                        </span>{A("span#106", [r_i])}
                        {' '}
                        <button onClick={r.up} aria-label={`${r.name} 가중치 늘리기`} style={{ width: "40px", height: "100%", border: "none", background: "#F2F4F6", fontSize: "16px" }} {...E("button#107", [r_i])}>
                          {T("+~2", "+", [r_i])}
                        </button>{A("button#107", [r_i])}
                      </div>{A("div#104", [r_i])}
                    </div>{A("div#101", [r_i])}
                  </Fragment>
                ))}
                {' '}
                <div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap", paddingTop: "4px" }} {...E("div#108", [])}>
                  <span style={{ fontSize: "12px", fontWeight: "600", marginRight: "2px" }} {...E("span#109", [])}>
                    {T("치명적 오류", "치명적 오류", [])}{' '}
                    <span style={{ fontSize: "10px", fontWeight: "500", color: "#8A1420" }} {...E("span#110", [])}>
                      {T("· 선택 시 최고 B- 상한", "· 선택 시 최고 B- 상한", [])}
                    </span>{A("span#110", [])}
                  </span>{A("span#109", [])}
                  {' '}
                  {(v.tags || []).map((t, t_i) => (
                    <Fragment key={t_i}>
                      <button onClick={t.pick} aria-pressed={t.on} style={{ height: "40px", padding: "0 9px", borderRadius: "999px", fontSize: "12px", background: t.bg, color: t.fg, border: `1px solid ${t.bd}` }} {...E("button#111", [t_i])}>
                        {t.name}
                      </button>{A("button#111", [t_i])}
                    </Fragment>
                  ))}
                  {' '}
                  <button style={{ height: "40px", padding: "0 10px", borderRadius: "999px", fontSize: "12px", border: "1px dashed #8B95A1", background: "#FFFFFF", color: "#2272EB" }} {...E("button:+ 추가", [])}>
                    {T("+ 추가", "+ 추가", [])}
                  </button>{A("button:+ 추가", [])}
                  {' '}
                  <span style={{ marginLeft: "auto", fontSize: "12px", color: "#4E5968" }} {...E("span#112", [])}>
                    {T("합격 기준", "합격 기준", [])}{' '}
                    <b style={{ color: "#191F28" }} {...E("b#113", [])}>
                      {T("B- 이상", "B- 이상", [])}
                    </b>{A("b#113", [])}
                  </span>{A("span#112", [])}
                </div>{A("div#108", [])}
              </section>{A("section:평가 루브릭", [])}
              {' '}
              <div style={{ flex: "1", minHeight: "0", display: "flex", gap: "10px" }} {...E("div#114", [])}>
                <section aria-label="배포 설정" style={{ flex: "1.2", minWidth: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:배포 설정", [])}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }} {...E("div#115", [])}>
                    <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#191F28", color: "#FFFFFF", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("span#116", [])}>
                      {T("6", "6", [])}
                    </span>{A("span#116", [])}
                    {' '}
                    <h2 style={{ margin: "0", fontSize: "16px", flex: "1" }} {...E("h2#117", [])}>
                      {T("배포 설정", "배포 설정", [])}
                    </h2>{A("h2#117", [])}
                  </div>{A("div#115", [])}
                  {' '}
                  <div style={{ display: "flex", gap: "10px" }} {...E("div#118", [])}>
                    <label style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#119", [])}>
                      {T("공개 시각", "공개 시각", [])}{' '}
                      <input defaultValue={v.openAt} onChange={v.setOpenAt} style={{ height: "44px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", fontFamily: "'IBM Plex Mono', monospace", color: "#191F28" }} {...E("input#120", [])} />{A("input#120", [])}
                    </label>{A("label#119", [])}
                    {' '}
                    <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#121", [])}>
                      <span {...E("span#122", [])}>
                        마감 (공개 + 제한시간 {v.hours}h)
                      </span>{A("span#122", [])}
                      {' '}
                      <span style={{ height: "44px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #F2F4F6", borderRadius: "10px", fontSize: "14px", fontFamily: "'IBM Plex Mono', monospace", color: "#191F28", background: "#F2F4F6", display: "flex", alignItems: "center" }} {...E("span#123", [])}>
                        {v.closeAt}
                      </span>{A("span#123", [])}
                    </div>{A("div#121", [])}
                  </div>{A("div#118", [])}
                  {' '}
                  {(v.opts || []).map((o, o_i) => (
                    <Fragment key={o_i}>
                      <button onClick={o.pick} aria-pressed={o.on} style={{ height: "48px", padding: "0 10px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", textAlign: "left", border: "1px solid #D1D6DB", background: "#FFFFFF" }} {...E("button#124", [o_i])}>
                        <span style={{ width: "22px", height: "22px", boxSizing: "border-box", borderRadius: "5px", border: "2px solid #3182F6", background: o.box, flex: "none" }} {...E("span#125", [o_i])} />{A("span#125", [o_i])}
                        <span style={{ flex: "1", display: "flex", flexDirection: "column" }} {...E("span#126", [o_i])}>
                          <span style={{ fontWeight: "600" }} {...E("span#127", [o_i])}>
                            {o.name}
                          </span>{A("span#127", [o_i])}
                          <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#128", [o_i])}>
                            {o.sub}
                          </span>{A("span#128", [o_i])}
                        </span>{A("span#126", [o_i])}
                      </button>{A("button#124", [o_i])}
                    </Fragment>
                  ))}
                  {' '}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px" }} {...E("div#129", [])}>
                    <span style={{ flex: "1", display: "flex", flexDirection: "column" }} {...E("span#130", [])}>
                      <span style={{ fontWeight: "600" }} {...E("span#131", [])}>
                        {T("2차 채점 표본", "2차 채점 표본", [])}
                      </span>{A("span#131", [])}
                      <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#132", [])}>
                        {T("평가자 간 일치도 계산용 · 무작위 추출", "평가자 간 일치도 계산용 · 무작위 추출", [])}
                      </span>{A("span#132", [])}
                    </span>{A("span#130", [])}
                    {' '}
                    <div style={{ display: "flex", alignItems: "center", height: "40px", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden" }} {...E("div#133", [])}>
                      <button onClick={v.smDown} aria-label="표본 줄이기" style={{ width: "40px", height: "100%", border: "none", background: "#F2F4F6", fontSize: "16px" }} {...E("button:표본 줄이기", [])}>
                        {T("−~3", "−", [])}
                      </button>{A("button:표본 줄이기", [])}
                      {' '}
                      <span style={{ width: "52px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "14px", fontWeight: "700" }} {...E("span#134", [])}>
                        {v.sample}건
                      </span>{A("span#134", [])}
                      {' '}
                      <button onClick={v.smUp} aria-label="표본 늘리기" style={{ width: "40px", height: "100%", border: "none", background: "#F2F4F6", fontSize: "16px" }} {...E("button:표본 늘리기", [])}>
                        {T("+~3", "+", [])}
                      </button>{A("button:표본 늘리기", [])}
                    </div>{A("div#133", [])}
                  </div>{A("div#129", [])}
                </section>{A("section:배포 설정", [])}
                {' '}
                <section aria-label="출제 점검" style={{ flex: "1", minWidth: "0", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 16px 12px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("section:출제 점검", [])}>
                  <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#135", [])}>
                    {T("출제 점검", "출제 점검", [])}{' '}
                    <span style={{ fontSize: "11px", fontWeight: "500", color: "#4E5968" }} {...E("span#136", [])}>
                      {T("· 모두 충족해야 배포 가능", "· 모두 충족해야 배포 가능", [])}
                    </span>{A("span#136", [])}
                  </h2>{A("h2#135", [])}
                  {' '}
                  {(v.checks || []).map((c, c_i) => (
                    <Fragment key={c_i}>
                      <button onClick={c.go} style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "34px", padding: "0 4px", border: "none", background: "transparent", textAlign: "left", fontSize: "13px" }} {...E("button#137", [c_i])}>
                        <span style={{ width: "20px", height: "20px", borderRadius: "50%", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "700", background: c.bg, color: c.fg }} {...E("span#138", [c_i])}>
                          {c.mark}
                        </span>{A("span#138", [c_i])}
                        {' '}
                        <span style={{ flex: "1", color: "#191F28" }} {...E("span#139", [c_i])}>
                          {c.name}
                        </span>{A("span#139", [c_i])}
                        {' '}
                        <span style={{ fontSize: "12px", color: c.valFg }} {...E("span#140", [c_i])}>
                          {c.val}
                        </span>{A("span#140", [c_i])}
                      </button>{A("button#137", [c_i])}
                    </Fragment>
                  ))}
                  {' '}
                  <div style={{ marginTop: "auto", padding: "8px 10px", borderRadius: "10px", background: v.readyBg, color: v.readyFg, fontSize: "12px", lineHeight: "1.4" }} {...E("div#141", [])}>
                    {v.readyText}
                  </div>{A("div#141", [])}
                </section>{A("section:출제 점검", [])}
              </div>{A("div#114", [])}
            </>
          ) : null}
        </main>{A("main#13", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "10px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#142", [])}>
          <button style={{ height: "48px", padding: "0 14px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "14px" }} {...E("button:임시 저장", [])}>
            {T("임시 저장", "임시 저장", [])}
          </button>{A("button:임시 저장", [])}
          {' '}
          <a href={v.previewHref} style={{ height: "48px", padding: "0 14px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "14px", color: "#191F28", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:학생 화면 미리보기", [])}>
            {T("학생 화면 미리보기", "학생 화면 미리보기", [])}
          </a>{A("a:학생 화면 미리보기", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "12px", color: "#4E5968" }} {...E("span#143", [])}>
            {v.footNote}
          </span>{A("span#143", [])}
          {' '}
          <button onClick={v.prev} disabled={v.noPrev} style={{ height: "48px", padding: "0 16px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "15px", color: v.prevFg }} {...E("button:이전", [])}>
            {T("이전", "이전", [])}
          </button>{A("button:이전", [])}
          {' '}
          {v.notLast ? (
            <>
              <button onClick={v.next} style={{ height: "48px", padding: "0 24px", borderRadius: "10px", border: "none", background: "#191F28", color: "#FFFFFF", fontSize: "16px", fontWeight: "600" }} {...E("button#144", [])}>
                다음 · {v.nextName}
              </button>{A("button#144", [])}
            </>
          ) : null}
          {' '}
          {v.isLast ? (
            <>
              <a href={v.deployHref} aria-disabled={v.notReady} style={{ height: "48px", padding: "0 24px", boxSizing: "border-box", borderRadius: "10px", background: v.deployBg, color: "#FFFFFF", fontSize: "16px", fontWeight: "700", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a#145", [])}>
                {v.deployLabel}
              </a>{A("a#145", [])}
            </>
          ) : null}
        </footer>{A("footer#142", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
InstAuthor.defaultProps = defaultProps;
