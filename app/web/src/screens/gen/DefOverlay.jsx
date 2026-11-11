// GENERATED from DefOverlay.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail, DefMap } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefOverlay extends DCLogic {
  constructor(props) {
    super(props);
    this.state = { type: 'friendly', sym: 0, mode: 'pen', w: 1, pressure: true, snap: true, palm: true, zoom: 1, rot: 0, dirty: false, ver: 3, hist: ['v3 · 14:20 · 객체 12', 'v2 · 13:05 · 객체 9', 'v1 · 11:40 · 객체 5'], vis: { enemy: true, friendly: true, intel: false, fire: false, obstacle: false, sustain: false, c2: false }, cnt: {"enemy": 8, "friendly": 12, "intel": 4, "fire": 3, "obstacle": 0, "sustain": 0, "c2": 0} };
  }
  renderVals() {
    const s = this.state;
    const D = {
      enemy: { name: '적 방책', layer: '적 방책 · 최유력', lo: 6, hi: 12, tools: ["적 부대", "적 접근로", "공격개시선", "적 예비대", "위협범위", "적 지원화력"] },
      friendly: { name: '기동', layer: '기동 방책도 (방책 1)', lo: 8, hi: 16, tools: ["전초선", "FEBA", "전투진지", "예비진지", "역습축선", "경계부대", "경계지역", "주방어지역"] },
      intel: { name: '정보', layer: '정보 (방책 1)', lo: 3, hi: 8, tools: ["관측소", "경계 감시", "NAI", "TAI", "결심점", "센서"] },
      fire: { name: '화력', layer: '화력 (방책 1)', lo: 4, hi: 10, tools: ["EA", "저지사격", "TRP", "포병진지", "우선순위", "연막"] },
      obstacle: { name: '방호', layer: '방호 (방책 1)', lo: 3, hi: 8, tools: ["지뢰지대", "대전차지대", "철조망", "도로차단", "방공 엄호", "보호지역"] },
      sustain: { name: '지속지원', layer: '지속지원 (방책 1)', lo: 3, hi: 6, tools: ["보급소", "의무지원소", "정비소", "보급로", "탄약보급점", "경로 통제"] },
      c2: { name: '지휘통제', layer: '지휘통제 (방책 1)', lo: 3, hi: 6, tools: ["지휘소", "예비지휘소", "통신중계", "지휘통제선", "통신망", "CP 이동경로"] }
    };
    const cur = D[s.type];
    const keys = ['enemy', 'friendly', 'intel', 'fire', 'obstacle', 'sustain', 'c2'];
    const vis = Object.assign({}, s.vis, { [s.type]: true });
    const modes = ['pen', 'symbol', 'line', 'area', 'erase'];
    const bg = {}, fg = {}, bd = {};
    modes.forEach((m) => {
      const on = s.mode === m;
      bg[m] = on ? '#191F28' : '#FFFFFF';
      fg[m] = on ? '#FFFFFF' : '#191F28';
      bd[m] = on ? '#191F28' : '#D1D6DB';
    });
    const toggles = { pressure: s.pressure, snap: s.snap, palm: s.palm };
    const pBg = {}, pFg = {}, pBd = {}, pText = {};
    Object.keys(toggles).forEach((k) => {
      pBg[k] = toggles[k] ? '#E8F3FF' : '#FFFFFF';
      pFg[k] = '#191F28';
      pBd[k] = toggles[k] ? '#3182F6' : '#D1D6DB';
      pText[k] = toggles[k] ? '켬' : '끔';
    });
    const usePalette = s.mode === 'symbol' || s.mode === 'line';
    const zoomOk = (z) => Math.max(0.6, Math.min(3, z));
    const rotNorm = ((Math.round(s.rot) % 360) + 360) % 360;
    const setMode = (m) => () => this.setState({ mode: m });
    return {
      layerName: cur.layer,
      drawTools: ['선', '화살표', '사각형', '원 · 타원', '다각형', '문자', '군대부호 라이브러리'].map((n) => ({ name: n })),
      cntText: '권장 ' + cur.lo + '–' + cur.hi + ' · 현재 ' + s.cnt[s.type] + (s.cnt[s.type] > cur.hi ? ' (과다)' : (s.cnt[s.type] < cur.lo ? ' (부족)' : '')),
      cntBg: (s.cnt[s.type] > cur.hi || s.cnt[s.type] < cur.lo) ? '#FFE0B0' : '#DFF5EA',
      cntFg: (s.cnt[s.type] > cur.hi || s.cnt[s.type] < cur.lo) ? '#C24700' : '#027648',
      nameHint: cur.layer,
      activeType: s.type,
      vis: vis,
      chipText: s.dirty ? '수정됨 · 저장 안 됨' : '저장됨 v' + s.ver,
      chipBg: s.dirty ? '#FFE0B0' : '#DFF5EA',
      chipFg: s.dirty ? '#C24700' : '#027648',
      footNote: s.dirty ? '펜 입력은 즉시 임시 저장됩니다.' : '모든 변경 사항이 저장되었습니다.',
      bg: bg, fg: fg, bd: bd,
      isPen: s.mode === 'pen', isSymbol: s.mode === 'symbol', isLine: s.mode === 'line', isArea: s.mode === 'area', isErase: s.mode === 'erase',
      setPen: setMode('pen'), setSymbol: setMode('symbol'), setLine: setMode('line'), setArea: setMode('area'), setErase: setMode('erase'),
      pressure: s.pressure, snap: s.snap, palm: s.palm,
      pBg: pBg, pFg: pFg, pBd: pBd, pText: pText,
      togglePressure: () => this.setState({ pressure: !s.pressure }),
      toggleSnap: () => this.setState({ snap: !s.snap }),
      togglePalm: () => this.setState({ palm: !s.palm }),
      widths: [['가늘게', 2], ['보통', 4], ['굵게', 7]].map((w, i) => ({
        aria: '펜 굵기 ' + w[0], h: w[1], on: s.w === i,
        pick: () => this.setState({ w: i }),
        bg: s.w === i ? '#E8F3FF' : '#FFFFFF',
        bd: s.w === i ? '2px solid #3182F6' : '1px solid #D1D6DB'
      })),
      paletteLabel: usePalette ? '펜 끝으로 지도에 끌어 놓기' : '기호 · 선 모드에서 고릅니다',
      tools: cur.tools.map((n, i) => ({
        name: n, on: s.sym === i, op: usePalette ? '1' : '0.45',
        pick: () => this.setState({ sym: i, dirty: true, mode: usePalette ? s.mode : 'symbol', cnt: Object.assign({}, s.cnt, { [s.type]: s.cnt[s.type] + 1 }) }),
        bg: s.sym === i && usePalette ? '#E8F3FF' : '#FFFFFF',
        bd: s.sym === i && usePalette ? '#3182F6' : '#D1D6DB'
      })),
      mapTransform: 'rotate(' + s.rot + 'deg) scale(' + s.zoom + ')',
      rotCss: 'rotate(' + s.rot + 'deg)',
      readout: '×' + s.zoom.toFixed(1) + ' · ' + rotNorm + '°',
      zoomIn: () => this.setState({ zoom: zoomOk(s.zoom * 1.25) }),
      zoomOut: () => this.setState({ zoom: zoomOk(s.zoom / 1.25) }),
      rotL: () => this.setState({ rot: s.rot - 15 }),
      rotR: () => this.setState({ rot: s.rot + 15 }),
      north: () => this.setState({ rot: 0 }),
      fit: () => this.setState({ zoom: 1, rot: 0 }),
      typeTabs: keys.map((k) => ({
        name: D[k].name,
        pick: () => this.setState({ type: k, sym: 0 }),
        bg: s.type === k ? '#191F28' : '#FFFFFF',
        fg: s.type === k ? '#FFFFFF' : '#191F28',
        fw: s.type === k ? '700' : '500'
      })),
      visRows: keys.map((k) => {
        const own = k === s.type;
        const on = own || s.vis[k];
        return {
          name: D[k].name, on: on, fw: own ? '700' : '400', note: own ? '편집 중' : '참고',
          box: on ? '#3182F6' : '#FFFFFF',
          pick: () => { if (!own) this.setState({ vis: Object.assign({}, s.vis, { [k]: !s.vis[k] }) }); }
        };
      }),
      history: s.hist.map((h) => ({ label: h })),
      undo: () => this.setState({ dirty: true }),
      save: () => {
        const nv = s.ver + 1;
        this.setState({ dirty: false, ver: nv, hist: ['v' + nv + ' · 방금 저장'].concat(s.hist).slice(0, 3) });
      }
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
        <main style={{ flex: "1", minHeight: "0", boxSizing: "border-box", padding: "14px 20px", display: "flex", flexDirection: "column", gap: "10px" }} {...E("main#3", [])}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }} {...E("div#4", [])}>
            <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#5", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#6", [])}>
                {T("도/서식 편집기 · 방어작전 · 방책수립", "도/서식 편집기 · 방어작전 · 방책수립", [])}
              </span>{A("span#6", [])}
              {' '}
              <h1 style={{ margin: "0", fontSize: "22px", fontWeight: "700" }} {...E("h1#7", [])}>
                {v.layerName}
              </h1>{A("h1#7", [])}
            </div>{A("div#5", [])}
            {' '}
            <span style={{ padding: "6px 12px", borderRadius: "999px", fontSize: "13px", fontWeight: "600", background: v.cntBg, color: v.cntFg }} {...E("span#8", [])}>
              {v.cntText}
            </span>{A("span#8", [])}
            {' '}
            <span style={{ padding: "6px 12px", borderRadius: "999px", fontSize: "13px", fontWeight: "600", background: v.chipBg, color: v.chipFg }} {...E("span#9", [])}>
              {v.chipText}
            </span>{A("span#9", [])}
          </div>{A("div#4", [])}
          {' '}
          <div role="tablist" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", border: "1px solid #D1D6DB", borderRadius: "12px", overflow: "hidden", background: "#FFFFFF" }} {...E("div#10", [])}>
            {(v.typeTabs || []).map((t, t_i) => (
              <Fragment key={t_i}>
                <button role="tab" onClick={t.pick} style={{ height: "46px", border: "none", borderRight: "1px solid #F2F4F6", fontSize: "13px", fontWeight: t.fw, background: t.bg, color: t.fg }} {...E("button#11", [t_i])}>
                  {t.name}
                </button>{A("button#11", [t_i])}
              </Fragment>
            ))}
          </div>{A("div#10", [])}
          {' '}
          <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "8px 14px" }} {...E("div#12", [])}>
            <label style={{ flex: "1", display: "flex", flexDirection: "column", gap: "2px", fontSize: "12px", color: "#4E5968" }} {...E("label#13", [])}>
              {T("도/서식 이름", "도/서식 이름", [])}{' '}
              <input placeholder={v.nameHint} style={{ height: "44px", boxSizing: "border-box", padding: "0 12px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "15px", color: "#191F28" }} {...E("input#14", [])} />{A("input#14", [])}
            </label>{A("label#13", [])}
            {' '}
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }} {...E("div#15", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#16", [])}>
                {T("연결 방책", "연결 방책", [])}
              </span>{A("span#16", [])}
              {' '}
              <div style={{ display: "flex", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden" }} {...E("div#17", [])}>
                <button style={{ height: "44px", padding: "0 12px", border: "none", background: "#FFFFFF", fontSize: "14px" }} {...E("button:공통", [])}>
                  {T("공통", "공통", [])}
                </button>{A("button:공통", [])}
                {' '}
                <button style={{ height: "44px", padding: "0 12px", border: "none", borderLeft: "1px solid #D1D6DB", background: "#3182F6", color: "#FFFFFF", fontSize: "14px", fontWeight: "600" }} {...E("button:방책 1", [])}>
                  {T("방책 1", "방책 1", [])}
                </button>{A("button:방책 1", [])}
                {' '}
                <button style={{ height: "44px", padding: "0 12px", border: "none", borderLeft: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "14px" }} {...E("button:방책 2", [])}>
                  {T("방책 2", "방책 2", [])}
                </button>{A("button:방책 2", [])}
                {' '}
                <button style={{ height: "44px", padding: "0 12px", border: "none", borderLeft: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "14px" }} {...E("button:방책 3", [])}>
                  {T("방책 3", "방책 3", [])}
                </button>{A("button:방책 3", [])}
              </div>{A("div#17", [])}
            </div>{A("div#15", [])}
          </div>{A("div#12", [])}
          {' '}
          <section aria-label="펜 도구" style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:펜 도구", [])}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "6px" }} {...E("div#18", [])}>
              <button onClick={v.setPen} aria-pressed={v.isPen} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.pen, color: v.fg.pen, border: `1.5px solid ${v.bd.pen}` }} {...E("button#19", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#20", [])}>
                  <path d="M4 20 l1 -4 L16 5 a2 2 0 0 1 3 3 L8 19 z" {...E("path#21", [])} />{A("path#21", [])}
                </svg>{A("svg#20", [])}
                {T("펜 필기", "펜 필기", [])}
              </button>{A("button#19", [])}
              {' '}
              <button onClick={v.setSymbol} aria-pressed={v.isSymbol} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.symbol, color: v.fg.symbol, border: `1.5px solid ${v.bd.symbol}` }} {...E("button#22", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#23", [])}>
                  <rect x="3" y="6" width="18" height="12" {...E("rect#24", [])} />{A("rect#24", [])}
                  <path d="M3 6 L21 18 M21 6 L3 18" {...E("path#25", [])} />{A("path#25", [])}
                </svg>{A("svg#23", [])}
                {T("기호", "기호", [])}
              </button>{A("button#22", [])}
              {' '}
              <button onClick={v.setLine} aria-pressed={v.isLine} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.line, color: v.fg.line, border: `1.5px solid ${v.bd.line}` }} {...E("button#26", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#27", [])}>
                  <path d="M4 19 L19 6" {...E("path#28", [])} />{A("path#28", [])}
                  <path d="M12 6 H19 V13" {...E("path#29", [])} />{A("path#29", [])}
                </svg>{A("svg#27", [])}
                {T("선 · 화살표", "선 · 화살표", [])}
              </button>{A("button#26", [])}
              {' '}
              <button onClick={v.setArea} aria-pressed={v.isArea} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.area, color: v.fg.area, border: `1.5px solid ${v.bd.area}` }} {...E("button#30", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#31", [])}>
                  <path d="M5 8 L12 4 L20 9 L18 18 L7 19 Z" strokeDasharray="3 3" {...E("path#32", [])} />{A("path#32", [])}
                </svg>{A("svg#31", [])}
                {T("영역", "영역", [])}
              </button>{A("button#30", [])}
              {' '}
              <button onClick={v.setErase} aria-pressed={v.isErase} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.erase, color: v.fg.erase, border: `1.5px solid ${v.bd.erase}` }} {...E("button#33", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#34", [])}>
                  <path d="M5 15 L12 8 L19 13 L14 19 H9 Z" {...E("path#35", [])} />{A("path#35", [])}
                  <path d="M9 19 H20" {...E("path#36", [])} />{A("path#36", [])}
                </svg>{A("svg#34", [])}
                {T("지우개", "지우개", [])}
              </button>{A("button#33", [])}
            </div>{A("div#18", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#37", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#38", [])}>
                {T("굵기", "굵기", [])}
              </span>{A("span#38", [])}
              {' '}
              {(v.widths || []).map((w, w_i) => (
                <Fragment key={w_i}>
                  <button onClick={w.pick} aria-label={w.aria} aria-pressed={w.on} style={{ width: "56px", height: "44px", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", background: w.bg, border: w.bd }} {...E("button#39", [w_i])}>
                    <span style={{ display: "block", width: "30px", height: `${w.h}px`, borderRadius: "4px", background: "#191F28" }} {...E("span#40", [w_i])} />{A("span#40", [w_i])}
                  </button>{A("button#39", [w_i])}
                </Fragment>
              ))}
              {' '}
              <button onClick={v.togglePressure} aria-pressed={v.pressure} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", background: v.pBg.pressure, color: v.pFg.pressure, border: `1px solid ${v.pBd.pressure}` }} {...E("button#41", [])}>
                필압 {v.pText.pressure}
              </button>{A("button#41", [])}
              {' '}
              <button onClick={v.toggleSnap} aria-pressed={v.snap} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", background: v.pBg.snap, color: v.pFg.snap, border: `1px solid ${v.pBd.snap}` }} {...E("button#42", [])}>
                자동 정리 {v.pText.snap}
              </button>{A("button#42", [])}
              {' '}
              <button onClick={v.togglePalm} aria-pressed={v.palm} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", background: v.pBg.palm, color: v.pFg.palm, border: `1px solid ${v.pBd.palm}` }} {...E("button#43", [])}>
                손바닥 방지 {v.pText.palm}
              </button>{A("button#43", [])}
              {' '}
              <span style={{ flex: "1" }} {...E("span#44", [])} />{A("span#44", [])}
              {' '}
              <button onClick={v.undo} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:되돌리기", [])}>
                {T("되돌리기", "되돌리기", [])}
              </button>{A("button:되돌리기", [])}
              {' '}
              <button onClick={v.undo} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:다시", [])}>
                {T("다시", "다시", [])}
              </button>{A("button:다시", [])}
            </div>{A("div#37", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", paddingTop: "6px", borderTop: "1px solid #F2F4F6" }} {...E("div#45", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#46", [])}>
                {T("그림도구", "그림도구", [])}
              </span>{A("span#46", [])}
              {' '}
              {(v.drawTools || []).map((d, d_i) => (
                <Fragment key={d_i}>
                  <button style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", border: "1px solid #D1D6DB", background: "#FFFFFF", color: "#191F28" }} {...E("button#47", [d_i])}>
                    {d.name}
                  </button>{A("button#47", [d_i])}
                </Fragment>
              ))}
              {' '}
              <span style={{ fontSize: "11px", color: "#4E5968" }} {...E("span#48", [])}>
                {T("합동 군대부호 사용 · 과도 · 과소 표기 시 안내", "합동 군대부호 사용 · 과도 · 과소 표기 시 안내", [])}
              </span>{A("span#48", [])}
            </div>{A("div#45", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", paddingTop: "6px", borderTop: "1px solid #F2F4F6" }} {...E("div#49", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968", marginRight: "2px" }} {...E("span#50", [])}>
                {v.paletteLabel}
              </span>{A("span#50", [])}
              {' '}
              {(v.tools || []).map((b, b_i) => (
                <Fragment key={b_i}>
                  <button onClick={b.pick} aria-pressed={b.on} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", fontWeight: "600", opacity: b.op, background: b.bg, color: "#191F28", border: `1.5px solid ${b.bd}` }} {...E("button#51", [b_i])}>
                    {b.name}
                  </button>{A("button#51", [b_i])}
                </Fragment>
              ))}
            </div>{A("div#49", [])}
          </section>{A("section:펜 도구", [])}
          {' '}
          <div style={{ height: "330px", flex: "none", position: "relative", border: "1px solid #E5E8EB", borderRadius: "16px", overflow: "hidden", background: "#D1D6DB" }} {...E("div#52", [])}>
            <div style={{ position: "absolute", left: "0", top: "0", right: "0", bottom: "0", transformOrigin: "50% 50%", transform: v.mapTransform }} {...E("div#53", [])}>
              <DefMap active={v.activeType} showEnemy={v.vis.enemy} showFriendly={v.vis.friendly} showFire={v.vis.fire} showObstacle={v.vis.obstacle} showIntel={v.vis.intel} showSustain={v.vis.sustain} showC2={v.vis.c2} hintSize={["100%","330px"]} {...E("dc-import#54", [])} />{A("dc-import#54", [])}
            </div>{A("div#53", [])}
            {' '}
            <div style={{ position: "absolute", left: "10px", top: "10px", width: "56px", height: "56px", borderRadius: "50%", boxSizing: "border-box", background: "rgba(255,255,255,0.95)", border: "1px solid #D1D6DB", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("div#55", [])}>
              <div style={{ width: "44px", height: "44px", transform: v.rotCss }} {...E("div#56", [])}>
                <svg width="44" height="44" viewBox="0 0 44 44" role="img" aria-label="북쪽 방향 표시" {...E("svg:북쪽 방향 표시", [])}>
                  <path d="M22 4 L28 24 L22 21 L16 24 Z" fill="#B3261E" {...E("path#57", [])} />{A("path#57", [])}
                  <path d="M22 40 L28 24 L22 21 L16 24 Z" fill="#59625C" {...E("path#58", [])} />{A("path#58", [])}
                  <circle cx="22" cy="22" r="2.5" fill="#FFFFFF" {...E("circle#59", [])} />{A("circle#59", [])}
                </svg>{A("svg:북쪽 방향 표시", [])}
              </div>{A("div#56", [])}
            </div>{A("div#55", [])}
            {' '}
            <div style={{ position: "absolute", left: "50%", top: "10px", transform: "translateX(-50%)", padding: "6px 12px", borderRadius: "999px", background: "rgba(25,31,40,0.92)", color: "#FFFFFF", fontSize: "12px", whiteSpace: "nowrap" }} {...E("div#60", [])}>
              펜 연결됨 · 필압 {v.pText.pressure}
            </div>{A("div#60", [])}
            {' '}
            <div style={{ position: "absolute", right: "10px", top: "10px", display: "flex", flexDirection: "column", gap: "6px" }} {...E("div#61", [])}>
              <button onClick={v.zoomIn} aria-label="확대" style={{ width: "48px", height: "48px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "22px", fontWeight: "600" }} {...E("button:확대", [])}>
                {T("+", "+", [])}
              </button>{A("button:확대", [])}
              {' '}
              <button onClick={v.zoomOut} aria-label="축소" style={{ width: "48px", height: "48px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "22px", fontWeight: "600" }} {...E("button:축소", [])}>
                {T("−", "−", [])}
              </button>{A("button:축소", [])}
              {' '}
              <button onClick={v.rotL} aria-label="왼쪽으로 15도 회전" style={{ width: "48px", height: "48px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("button:왼쪽으로 15도 회전", [])}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1A211D" strokeWidth="2" {...E("svg#62", [])}>
                  <path d="M5 12 a7 7 0 1 0 2.5 -5.4" {...E("path#63", [])} />{A("path#63", [])}
                  <path d="M5 4 V9 H10" {...E("path#64", [])} />{A("path#64", [])}
                </svg>{A("svg#62", [])}
              </button>{A("button:왼쪽으로 15도 회전", [])}
              {' '}
              <button onClick={v.rotR} aria-label="오른쪽으로 15도 회전" style={{ width: "48px", height: "48px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", display: "flex", alignItems: "center", justifyContent: "center" }} {...E("button:오른쪽으로 15도 회전", [])}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1A211D" strokeWidth="2" {...E("svg#65", [])}>
                  <g transform="translate(24,0) scale(-1,1)" {...E("g#66", [])}>
                    <path d="M5 12 a7 7 0 1 0 2.5 -5.4" {...E("path#67", [])} />{A("path#67", [])}
                    <path d="M5 4 V9 H10" {...E("path#68", [])} />{A("path#68", [])}
                  </g>{A("g#66", [])}
                </svg>{A("svg#65", [])}
              </button>{A("button:오른쪽으로 15도 회전", [])}
              {' '}
              <button onClick={v.north} aria-label="북쪽을 위로 정렬" style={{ width: "48px", height: "48px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "15px", fontWeight: "700", color: "#BC1B2A" }} {...E("button:북쪽을 위로 정렬", [])}>
                {T("N", "N", [])}
              </button>{A("button:북쪽을 위로 정렬", [])}
              {' '}
              <button onClick={v.fit} aria-label="화면에 맞춤" style={{ width: "48px", height: "48px", borderRadius: "12px", border: "1px solid #D1D6DB", background: "rgba(255,255,255,0.95)", fontSize: "12px", fontWeight: "600" }} {...E("button:화면에 맞춤", [])}>
                {T("맞춤", "맞춤", [])}
              </button>{A("button:화면에 맞춤", [])}
            </div>{A("div#61", [])}
            {' '}
            <div style={{ position: "absolute", left: "10px", bottom: "10px", padding: "6px 10px", borderRadius: "8px", background: "rgba(255,255,255,0.95)", border: "1px solid #E5E8EB", fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px" }} {...E("div#69", [])}>
              {v.readout} · 1:25,000
            </div>{A("div#69", [])}
            {' '}
            <div style={{ position: "absolute", left: "50%", bottom: "10px", transform: "translateX(-50%)", padding: "6px 12px", borderRadius: "999px", background: "rgba(25,31,40,0.92)", color: "#FFFFFF", fontSize: "12px", whiteSpace: "nowrap" }} {...E("div#70", [])}>
              {T("두 손가락 확대·축소·회전 · 한 손가락 이동 · 펜 그리기", "두 손가락 확대·축소·회전 · 한 손가락 이동 · 펜 그리기", [])}
            </div>{A("div#70", [])}
          </div>{A("div#52", [])}
          {' '}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px", flex: "1", minHeight: "0" }} {...E("div#71", [])}>
            <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "0", overflow: "hidden" }} {...E("section#72", [])}>
              <h2 style={{ margin: "0 0 2px", fontSize: "15px" }} {...E("h2#73", [])}>
                {T("함께 보이기", "함께 보이기", [])}
              </h2>{A("h2#73", [])}
              {' '}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: "10px" }} {...E("div#74", [])}>
                {(v.visRows || []).map((r, r_i) => (
                  <Fragment key={r_i}>
                    <button onClick={r.pick} aria-pressed={r.on} style={{ minHeight: "40px", display: "flex", alignItems: "center", gap: "10px", border: "none", background: "transparent", textAlign: "left", fontSize: "14px", padding: "0" }} {...E("button#75", [r_i])}>
                      <span style={{ flex: "none", width: "24px", height: "24px", borderRadius: "8px", boxSizing: "border-box", border: "2px solid #3182F6", background: r.box }} {...E("span#76", [r_i])} />{A("span#76", [r_i])}
                      {' '}
                      <span style={{ flex: "1", fontWeight: r.fw }} {...E("span#77", [r_i])}>
                        {r.name}
                      </span>{A("span#77", [r_i])}
                      {' '}
                      <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#78", [r_i])}>
                        {r.note}
                      </span>{A("span#78", [r_i])}
                    </button>{A("button#75", [r_i])}
                  </Fragment>
                ))}
              </div>{A("div#74", [])}
            </section>{A("section#72", [])}
            {' '}
            <section style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "0", overflow: "hidden" }} {...E("section#79", [])}>
              <h2 style={{ margin: "0 0 2px", fontSize: "15px" }} {...E("h2#80", [])}>
                {T("버전 기록", "버전 기록", [])}
              </h2>{A("h2#80", [])}
              {' '}
              {(v.history || []).map((h, h_i) => (
                <Fragment key={h_i}>
                  <div style={{ minHeight: "38px", display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }} {...E("div#81", [h_i])}>
                    <span style={{ flex: "1" }} {...E("span#82", [h_i])}>
                      {h.label}
                    </span>{A("span#82", [h_i])}
                    {' '}
                    <button style={{ height: "34px", padding: "0 10px", borderRadius: "8px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "12px" }} {...E("button:복원", [h_i])}>
                      {T("복원", "복원", [h_i])}
                    </button>{A("button:복원", [h_i])}
                  </div>{A("div#81", [h_i])}
                </Fragment>
              ))}
            </section>{A("section#79", [])}
          </div>{A("div#71", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#83", [])}>
          <a href="DefCOA.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:방책수립으로", [])}>
            {T("방책수립으로", "방책수립으로", [])}
          </a>{A("a:방책수립으로", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#4E5968" }} {...E("span#84", [])}>
            {v.footNote}
          </span>{A("span#84", [])}
          {' '}
          <button onClick={v.save} style={{ height: "48px", padding: "0 22px", borderRadius: "10px", border: "none", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600" }} {...E("button:새 버전으로 저장", [])}>
            {T("새 버전으로 저장", "새 버전으로 저장", [])}
          </button>{A("button:새 버전으로 저장", [])}
        </footer>{A("footer#83", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefOverlay.defaultProps = defaultProps;
