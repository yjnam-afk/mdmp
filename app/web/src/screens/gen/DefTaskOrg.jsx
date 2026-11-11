// GENERATED from DefTaskOrg.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
import { DefRail } from '../registry.jsx';

export const helmetCss = "body{margin:0}\na{color:#2272EB}a:hover{color:#1B64DA}\ninput,textarea,button{font-family:inherit}\n::placeholder{color:#6B7684}";
export const defaultProps = {};
export const preview = {"width":800,"height":1280};

export default class DefTaskOrg extends DCLogic {
  constructor(props) { super(props); this.state = { sel: 2, mode: 'box', snap: true, palm: true, zoom: 1, dirty: false, ver: 1 }; }
  renderVals() {
    const s = this.state;
    const U = [
      { name: '대대본부', role: '지휘', rel: '편성', att: false },
      { name: '1중대', role: '경계', rel: '편성', att: false },
      { name: '2중대', role: '주전투', rel: '편성', att: false },
      { name: '3중대', role: '예비', rel: '편성', att: false },
      { name: '화기중대', role: '화력지원', rel: '편성', att: false },
      { name: '전차소대', role: '역습 지원', rel: '배속 (3중대)', att: true },
      { name: '공병소대', role: '장애물 구축', rel: '배속 (2중대)', att: true },
      { name: '포병 [ ]대대', role: '직접지원', rel: '직접지원', att: true }
    ];
    const roleColor = { '주전투': ['#191F28', '#FFFFFF'], '경계': ['#C9E2FF', '#194AA6'], '예비': ['#F2F4F6', '#027648'], '화력지원': ['#F7E3CF', '#7A2E00'], '지휘': ['#F2F4F6', '#027648'] };
    const mk = (u, i) => {
      const on = s.sel === i;
      const c = roleColor[u.role] || ['#EADFCF', '#4A2E15'];
      return {
        name: u.name, role: u.role, rel: u.rel,
        pick: () => this.setState({ sel: i }),
        bg: on ? '#E8F3FF' : (u.att ? '#FFFFFF' : '#C9E2FF'),
        border: on ? '3px solid #3182F6' : (u.att ? '2px dashed #1957C2' : '2px solid #1957C2'),
        chipBg: c[0], chipFg: c[1]
      };
    };
    const all = U.map(mk);
    const relNames = ['편성', '배속', '작전통제', '직접지원'];
    const curRel = U[s.sel].rel.split(' ')[0];
    const modes = ['box', 'link', 'write', 'move', 'erase'];
    const bg = {}, fg = {}, bd = {};
    modes.forEach((m) => { const on = s.mode === m; bg[m] = on ? '#191F28' : '#FFFFFF'; fg[m] = on ? '#FFFFFF' : '#191F28'; bd[m] = on ? '#191F28' : '#D1D6DB'; });
    const hints = {
      box: '펜으로 사각형을 그리면 부대 상자가 됩니다.',
      link: '상자에서 상자로 펜으로 선을 그으면 지휘 관계선이 연결됩니다.',
      write: '상자 위에 펜으로 쓰면 글자로 변환됩니다.',
      move: '펜으로 상자를 끌어 옮기고, 올가미로 여러 개를 선택합니다.',
      erase: '지울 상자나 선 위를 펜으로 문지르세요. 펜 뒤끝으로도 지워집니다.'
    };
    const sw = { snap: s.snap, palm: s.palm };
    const sBg = {}, sBd = {}, sText = {};
    Object.keys(sw).forEach((k) => { sBg[k] = sw[k] ? '#E8F3FF' : '#FFFFFF'; sBd[k] = sw[k] ? '#3182F6' : '#D1D6DB'; sText[k] = sw[k] ? '켬' : '끔'; });
    const setMode = (m) => () => this.setState({ mode: m });
    return {
      chipText: s.dirty ? '수정됨 · 저장 안 됨' : '저장됨 v' + s.ver,
      chipBg: s.dirty ? '#FFE0B0' : '#DFF5EA',
      chipFg: s.dirty ? '#C24700' : '#027648',
      bg: bg, fg: fg, bd: bd,
      isBox: s.mode === 'box', isLink: s.mode === 'link', isWrite: s.mode === 'write', isMove: s.mode === 'move', isErase: s.mode === 'erase',
      setBox: setMode('box'), setLink: setMode('link'), setWrite: setMode('write'), setMove: setMode('move'), setErase: setMode('erase'),
      modeHint: hints[s.mode],
      snap: s.snap, palm: s.palm, sBg: sBg, sBd: sBd, sText: sText,
      toggleSnap: () => this.setState({ snap: !s.snap }),
      togglePalm: () => this.setState({ palm: !s.palm }),
      touch: () => this.setState({ dirty: true }),
      zoom: s.zoom, zoomText: s.zoom.toFixed(1),
      zoomIn: () => this.setState({ zoom: Math.min(1.5, s.zoom + 0.1) }),
      zoomOut: () => this.setState({ zoom: Math.max(0.7, s.zoom - 0.1) }),
      fit: () => this.setState({ zoom: 1 }),
      hq: all[0],
      line: all.slice(1, 5),
      attached: all.slice(5),
      sel: { name: U[s.sel].name },
      relations: relNames.map((n) => ({
        name: n,
        bg: n === curRel ? '#3182F6' : '#FFFFFF',
        fg: n === curRel ? '#FFFFFF' : '#191F28',
        fw: n === curRel ? '700' : '400'
      })),
      save: () => this.setState({ dirty: false, ver: s.ver + 1 })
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
                {T("전투편성 (방책 1)", "전투편성 (방책 1)", [])}
              </h1>{A("h1#7", [])}
            </div>{A("div#5", [])}
            {' '}
            <span style={{ padding: "6px 12px", borderRadius: "999px", fontSize: "13px", fontWeight: "600", background: v.chipBg, color: v.chipFg }} {...E("span#8", [])}>
              {v.chipText}
            </span>{A("span#8", [])}
          </div>{A("div#4", [])}
          {' '}
          <section aria-label="펜 도구" style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" }} {...E("section:펜 도구", [])}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "6px" }} {...E("div#9", [])}>
              <button onClick={v.setBox} aria-pressed={v.isBox} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.box, color: v.fg.box, border: `1.5px solid ${v.bd.box}` }} {...E("button#10", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#11", [])}>
                  <rect x="3" y="6" width="18" height="12" {...E("rect#12", [])} />{A("rect#12", [])}
                </svg>{A("svg#11", [])}
                {T("상자 그리기", "상자 그리기", [])}
              </button>{A("button#10", [])}
              {' '}
              <button onClick={v.setLink} aria-pressed={v.isLink} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.link, color: v.fg.link, border: `1.5px solid ${v.bd.link}` }} {...E("button#13", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#14", [])}>
                  <path d="M12 3 V11 M5 11 H19 M5 11 V19 M19 11 V19" {...E("path#15", [])} />{A("path#15", [])}
                </svg>{A("svg#14", [])}
                {T("연결선", "연결선", [])}
              </button>{A("button#13", [])}
              {' '}
              <button onClick={v.setWrite} aria-pressed={v.isWrite} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.write, color: v.fg.write, border: `1.5px solid ${v.bd.write}` }} {...E("button#16", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#17", [])}>
                  <path d="M4 20 l1 -4 L16 5 a2 2 0 0 1 3 3 L8 19 z" {...E("path#18", [])} />{A("path#18", [])}
                </svg>{A("svg#17", [])}
                {T("필기 입력", "필기 입력", [])}
              </button>{A("button#16", [])}
              {' '}
              <button onClick={v.setMove} aria-pressed={v.isMove} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.move, color: v.fg.move, border: `1.5px solid ${v.bd.move}` }} {...E("button#19", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#20", [])}>
                  <path d="M12 3 V21 M3 12 H21 M12 3 l-3 3 M12 3 l3 3 M12 21 l-3 -3 M12 21 l3 -3 M3 12 l3 -3 M3 12 l3 3 M21 12 l-3 -3 M21 12 l-3 3" {...E("path#21", [])} />{A("path#21", [])}
                </svg>{A("svg#20", [])}
                {T("선택 · 이동", "선택 · 이동", [])}
              </button>{A("button#19", [])}
              {' '}
              <button onClick={v.setErase} aria-pressed={v.isErase} style={{ height: "56px", borderRadius: "12px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "3px", fontSize: "12px", fontWeight: "600", background: v.bg.erase, color: v.fg.erase, border: `1.5px solid ${v.bd.erase}` }} {...E("button#22", [])}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...E("svg#23", [])}>
                  <path d="M5 15 L12 8 L19 13 L14 19 H9 Z" {...E("path#24", [])} />{A("path#24", [])}
                  <path d="M9 19 H20" {...E("path#25", [])} />{A("path#25", [])}
                </svg>{A("svg#23", [])}
                {T("지우개", "지우개", [])}
              </button>{A("button#22", [])}
            </div>{A("div#9", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }} {...E("div#26", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968", flex: "1", minWidth: "200px" }} {...E("span#27", [])}>
                {v.modeHint}
              </span>{A("span#27", [])}
              {' '}
              <button onClick={v.toggleSnap} aria-pressed={v.snap} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", background: v.sBg.snap, color: "#191F28", border: `1px solid ${v.sBd.snap}` }} {...E("button#28", [])}>
                자동 정리 {v.sText.snap}
              </button>{A("button#28", [])}
              {' '}
              <button onClick={v.togglePalm} aria-pressed={v.palm} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", fontSize: "13px", background: v.sBg.palm, color: "#191F28", border: `1px solid ${v.sBd.palm}` }} {...E("button#29", [])}>
                손바닥 방지 {v.sText.palm}
              </button>{A("button#29", [])}
              {' '}
              <button onClick={v.touch} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:되돌리기", [])}>
                {T("되돌리기", "되돌리기", [])}
              </button>{A("button:되돌리기", [])}
              {' '}
              <button onClick={v.touch} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:다시", [])}>
                {T("다시", "다시", [])}
              </button>{A("button:다시", [])}
            </div>{A("div#26", [])}
          </section>{A("section:펜 도구", [])}
          {' '}
          <section aria-label="편성도" style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: "6px", position: "relative", overflow: "hidden" }} {...E("section:편성도", [])}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }} {...E("div#30", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968", flex: "1" }} {...E("span#31", [])}>
                {T("두 손가락으로 확대·축소 · 한 손가락으로 이동 · 펜으로 그리기", "두 손가락으로 확대·축소 · 한 손가락으로 이동 · 펜으로 그리기", [])}
              </span>{A("span#31", [])}
              {' '}
              <button onClick={v.zoomOut} aria-label="축소" style={{ width: "44px", height: "44px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "20px" }} {...E("button:축소", [])}>
                {T("−", "−", [])}
              </button>{A("button:축소", [])}
              {' '}
              <span style={{ width: "52px", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: "13px" }} {...E("span#32", [])}>
                ×{v.zoomText}
              </span>{A("span#32", [])}
              {' '}
              <button onClick={v.zoomIn} aria-label="확대" style={{ width: "44px", height: "44px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "20px" }} {...E("button:확대", [])}>
                {T("+", "+", [])}
              </button>{A("button:확대", [])}
              {' '}
              <button onClick={v.fit} style={{ height: "44px", padding: "0 12px", borderRadius: "10px", border: "1px solid #D1D6DB", background: "#FFFFFF", fontSize: "13px" }} {...E("button:맞춤", [])}>
                {T("맞춤", "맞춤", [])}
              </button>{A("button:맞춤", [])}
            </div>{A("div#30", [])}
            {' '}
            <div style={{ transformOrigin: "50% 0", transform: `scale(${v.zoom})`, display: "flex", flexDirection: "column", alignItems: "stretch", gap: "0" }} {...E("div#33", [])}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }} {...E("div#34", [])}>
                <button onClick={v.hq.pick} style={{ width: "240px", boxSizing: "border-box", padding: "8px 12px", borderRadius: "4px", textAlign: "left", display: "flex", flexDirection: "column", gap: "3px", background: v.hq.bg, border: v.hq.border }} {...E("button#35", [])}>
                  <span style={{ fontSize: "15px", fontWeight: "700" }} {...E("span#36", [])}>
                    {v.hq.name}
                  </span>{A("span#36", [])}
                  {' '}
                  <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#37", [])}>
                    {v.hq.role} · 병력 [ ]
                  </span>{A("span#37", [])}
                </button>{A("button#35", [])}
                {' '}
                <div style={{ width: "2px", height: "14px", background: "#1957C2" }} {...E("div#38", [])} />{A("div#38", [])}
                {' '}
                <div style={{ alignSelf: "stretch", margin: "0 86px", height: "2px", background: "#1957C2" }} {...E("div#39", [])} />{A("div#39", [])}
                {' '}
                <div style={{ alignSelf: "stretch", display: "flex", gap: "10px" }} {...E("div#40", [])}>
                  {(v.line || []).map((u, u_i) => (
                    <Fragment key={u_i}>
                      <div style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", alignItems: "center" }} {...E("div#41", [u_i])}>
                        <div style={{ width: "2px", height: "14px", background: "#1957C2" }} {...E("div#42", [u_i])} />{A("div#42", [u_i])}
                        {' '}
                        <button onClick={u.pick} style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: "4px", textAlign: "left", display: "flex", flexDirection: "column", gap: "5px", minHeight: "84px", background: u.bg, border: u.border }} {...E("button#43", [u_i])}>
                          <span style={{ fontSize: "14px", fontWeight: "700" }} {...E("span#44", [u_i])}>
                            {u.name}
                          </span>{A("span#44", [u_i])}
                          {' '}
                          <span style={{ alignSelf: "flex-start", padding: "2px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: u.chipBg, color: u.chipFg }} {...E("span#45", [u_i])}>
                            {u.role}
                          </span>{A("span#45", [u_i])}
                          {' '}
                          <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#46", [u_i])}>
                            {T("병력 [ ]", "병력 [ ]", [u_i])}
                          </span>{A("span#46", [u_i])}
                        </button>{A("button#43", [u_i])}
                      </div>{A("div#41", [u_i])}
                    </Fragment>
                  ))}
                </div>{A("div#40", [])}
              </div>{A("div#34", [])}
              {' '}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "12px 0 8px" }} {...E("div#47", [])}>
                <span style={{ fontSize: "13px", fontWeight: "600" }} {...E("span#48", [])}>
                  {T("배속 · 지원 부대", "배속 · 지원 부대", [])}
                </span>{A("span#48", [])}
                {' '}
                <div style={{ flex: "1", height: "1px", background: "#E5E8EB" }} {...E("div#49", [])} />{A("div#49", [])}
              </div>{A("div#47", [])}
              {' '}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }} {...E("div#50", [])}>
                {(v.attached || []).map((u, u_i) => (
                  <Fragment key={u_i}>
                    <button onClick={u.pick} style={{ boxSizing: "border-box", padding: "8px 10px", borderRadius: "4px", textAlign: "left", display: "flex", flexDirection: "column", gap: "5px", minHeight: "84px", background: u.bg, border: u.border }} {...E("button#51", [u_i])}>
                      <span style={{ fontSize: "14px", fontWeight: "700" }} {...E("span#52", [u_i])}>
                        {u.name}
                      </span>{A("span#52", [u_i])}
                      {' '}
                      <span style={{ alignSelf: "flex-start", padding: "2px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: "600", background: u.chipBg, color: u.chipFg }} {...E("span#53", [u_i])}>
                        {u.role}
                      </span>{A("span#53", [u_i])}
                      {' '}
                      <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#54", [u_i])}>
                        {u.rel}
                      </span>{A("span#54", [u_i])}
                    </button>{A("button#51", [u_i])}
                  </Fragment>
                ))}
              </div>{A("div#50", [])}
            </div>{A("div#33", [])}
          </section>{A("section:편성도", [])}
          {' '}
          <section aria-label="부대 정보" style={{ background: "#FFFFFF", border: "1px solid #E5E8EB", borderRadius: "16px", padding: "12px 16px", display: "flex", flexDirection: "column", gap: "8px", flex: "1", minHeight: "0" }} {...E("section:부대 정보", [])}>
            <h2 style={{ margin: "0", fontSize: "16px" }} {...E("h2#55", [])}>
              {v.sel.name} 정보
            </h2>{A("h2#55", [])}
            {' '}
            <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: "10px" }} {...E("div#56", [])}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("div#57", [])}>
                {T("부대명 (펜으로 쓰기)", "부대명 (펜으로 쓰기)", [])}{' '}
                <div role="img" aria-label="필기 입력 영역" style={{ height: "44px", boxSizing: "border-box", border: "1.5px dashed #4593FC", borderRadius: "10px", background: "#F9FAFB", position: "relative", display: "flex", alignItems: "center", padding: "0 10px" }} {...E("div:필기 입력 영역", [])}>
                  <div style={{ position: "absolute", left: "8px", right: "8px", bottom: "9px", height: "1px", background: "#E5E8EB" }} {...E("div#58", [])} />{A("div#58", [])}
                  {' '}
                  <span style={{ fontSize: "12px", color: "#8B95A1" }} {...E("span#59", [])}>
                    {T("여기에 쓰면 글자로 변환", "여기에 쓰면 글자로 변환", [])}
                  </span>{A("span#59", [])}
                </div>{A("div:필기 입력 영역", [])}
              </div>{A("div#57", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#60", [])}>
                {T("지휘관", "지휘관", [])}
                <input placeholder="[계급 · 성명]" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:[계급 · 성명]", [])} />{A("input:[계급 · 성명]", [])}
              </label>{A("label#60", [])}
              {' '}
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968" }} {...E("label#61", [])}>
                {T("병력 · 주요 장비", "병력 · 주요 장비", [])}
                <input placeholder="[인원 / 장비]" style={{ height: "44px", boxSizing: "border-box", padding: "0 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px" }} {...E("input:[인원 / 장비]", [])} />{A("input:[인원 / 장비]", [])}
              </label>{A("label#61", [])}
            </div>{A("div#56", [])}
            {' '}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }} {...E("div#62", [])}>
              <span style={{ fontSize: "12px", color: "#4E5968" }} {...E("span#63", [])}>
                {T("편성 관계", "편성 관계", [])}
              </span>{A("span#63", [])}
              {' '}
              <div style={{ display: "flex", border: "1px solid #D1D6DB", borderRadius: "10px", overflow: "hidden" }} {...E("div#64", [])}>
                {(v.relations || []).map((r, r_i) => (
                  <Fragment key={r_i}>
                    <button style={{ height: "44px", padding: "0 14px", border: "none", borderLeft: "1px solid #D1D6DB", fontSize: "14px", fontWeight: r.fw, background: r.bg, color: r.fg }} {...E("button#65", [r_i])}>
                      {r.name}
                    </button>{A("button#65", [r_i])}
                  </Fragment>
                ))}
              </div>{A("div#64", [])}
            </div>{A("div#62", [])}
            {' '}
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#4E5968", flex: "1", minHeight: "0" }} {...E("label#66", [])}>
              {T("부여 임무 · 비고", "부여 임무 · 비고", [])}{' '}
              <textarea placeholder="예: BP 1 · 접근로 A 차단" style={{ flex: "1", minHeight: "44px", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #D1D6DB", borderRadius: "10px", fontSize: "14px", color: "#191F28", resize: "none" }} {...E("textarea:예: BP 1 · 접근로 A 차단", [])} />{A("textarea:예: BP 1 · 접근로 A 차단", [])}
            </label>{A("label#66", [])}
          </section>{A("section:부대 정보", [])}
        </main>{A("main#3", [])}
        {' '}
        <footer style={{ height: "72px", flex: "none", boxSizing: "border-box", padding: "0 20px", display: "flex", alignItems: "center", gap: "12px", background: "#FFFFFF", borderTop: "1px solid #E5E8EB" }} {...E("footer#67", [])}>
          <a href="DefCOA.dc.html" style={{ height: "48px", padding: "0 20px", boxSizing: "border-box", borderRadius: "10px", border: "1px solid #D1D6DB", color: "#191F28", fontSize: "15px", textDecoration: "none", display: "flex", alignItems: "center" }} {...E("a:방책수립으로", [])}>
            {T("방책수립으로", "방책수립으로", [])}
          </a>{A("a:방책수립으로", [])}
          {' '}
          <span style={{ flex: "1", textAlign: "center", fontSize: "13px", color: "#4E5968" }} {...E("span#68", [])}>
            {T("작전명령 3항 협조지시와 부록에 그대로 쓰입니다.", "작전명령 3항 협조지시와 부록에 그대로 쓰입니다.", [])}
          </span>{A("span#68", [])}
          {' '}
          <button onClick={v.save} style={{ height: "48px", padding: "0 22px", borderRadius: "10px", border: "none", background: "#3182F6", color: "#FFFFFF", fontSize: "16px", fontWeight: "600" }} {...E("button:새 버전으로 저장", [])}>
            {T("새 버전으로 저장", "새 버전으로 저장", [])}
          </button>{A("button:새 버전으로 저장", [])}
        </footer>{A("footer#67", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefTaskOrg.defaultProps = defaultProps;
