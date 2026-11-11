// GENERATED from OverlayMap.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';


export const helmetCss = "body{margin:0}";
export const defaultProps = {"scenario":"공격","showEnemy":true,"showFriendly":true,"showFire":true,"showObstacle":true,"active":"all"};
export const preview = {"width":760,"height":560};

export default class OverlayMap extends DCLogic {
  renderVals() {
    const on = (v) => v === undefined ? true : (v !== false && v !== 'false');
    const act = this.props.active ?? 'all';
    const def = (this.props.scenario ?? '공격') === '방어';
    const st = (k, show, isDef) => 'display: ' + ((on(show) && isDef === def) ? 'inline' : 'none') + '; opacity: ' + ((act === 'all' || act === k) ? '1' : '0.3');
    return {
      styleAtkBase: 'display: ' + (def ? 'none' : 'inline'),
      styleEnemy: st('enemy', this.props.showEnemy, false),
      styleFriendly: st('friendly', this.props.showFriendly, false),
      styleFire: st('fire', this.props.showFire, false),
      styleObstacle: st('obstacle', this.props.showObstacle, false),
      styleDefEnemy: st('enemy', this.props.showEnemy, true),
      styleDefFriendly: st('friendly', this.props.showFriendly, true),
      styleDefFire: st('fire', this.props.showFire, true),
      styleDefObstacle: st('obstacle', this.props.showObstacle, true)
    };
  }
  render() {
    const v = this.renderVals() || {};
    const E = v.$el || NOEL;
    const A = v.$after || NOEL;
    const T = v.$t ? (k, d, i) => { const r = v.$t(k, i); return r === undefined ? d : r; } : (k, d) => d;
    return (
      <>
      <div style={{ width: "100%", height: "100%", minHeight: "80px", position: "relative", overflow: "hidden", background: "#E5E8EB" }} {...E("div#1", [])}>
        <svg width="100%" height="100%" viewBox="0 0 760 640" preserveAspectRatio="xMidYMid slice" role="img" aria-label="작전지역 지도와 겹쳐진 레이어" style={{ position: "absolute", left: "0", top: "0", display: "block", fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif" }} {...E("svg:작전지역 지도와 겹쳐진 레이어", [])}>
          <defs {...E("defs#2", [])}>
            <marker id="mkBlue" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto" {...E("marker#3", [])}>
              <path d="M0 0 L10 5 L0 10 z" fill="#1F5FA8" {...E("path#4", [])} />{A("path#4", [])}
            </marker>{A("marker#3", [])}
            {' '}
            <marker id="mkRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto" {...E("marker#5", [])}>
              <path d="M0 0 L10 5 L0 10 z" fill="#B3261E" {...E("path#6", [])} />{A("path#6", [])}
            </marker>{A("marker#5", [])}
            {' '}
            <clipPath id="mineClip" {...E("clipPath#7", [])}>
              <rect x="300" y="285" width="150" height="34" {...E("rect#8", [])} />{A("rect#8", [])}
            </clipPath>{A("clipPath#7", [])}
          </defs>{A("defs#2", [])}
          {' '}
          <rect width="760" height="640" fill="#E4E8DA" {...E("rect#9", [])} />{A("rect#9", [])}
          {' '}
          <g stroke="#CDD3C4" strokeWidth="1" {...E("g#10", [])}>
            <path d="M95 0 V640 M190 0 V640 M285 0 V640 M380 0 V640 M475 0 V640 M570 0 V640 M665 0 V640 M0 128 H760 M0 256 H760 M0 384 H760 M0 512 H760" {...E("path#11", [])} />{A("path#11", [])}
          </g>{A("g#10", [])}
          {' '}
          <g fill="none" stroke="#BCC4AA" strokeWidth="1.5" {...E("g#12", [])}>
            <ellipse cx="420" cy="170" rx="150" ry="90" {...E("ellipse#13", [])} />{A("ellipse#13", [])}
            {' '}
            <ellipse cx="420" cy="170" rx="88" ry="50" {...E("ellipse#14", [])} />{A("ellipse#14", [])}
            {' '}
            <path d="M30 500 C150 450 250 490 340 455 S560 400 740 420" {...E("path#15", [])} />{A("path#15", [])}
            {' '}
            <path d="M30 270 C130 240 210 262 270 240" {...E("path#16", [])} />{A("path#16", [])}
          </g>{A("g#12", [])}
          {' '}
          <path d="M0 440 C150 415 230 480 380 455 S600 400 760 425" fill="none" stroke="#9FB9CB" strokeWidth="12" {...E("path#17", [])} />{A("path#17", [])}
          {' '}
          <path d="M0 540 C200 505 420 525 760 490" fill="none" stroke="#BFB49A" strokeWidth="3" strokeDasharray="14 4" {...E("path#18", [])} />{A("path#18", [])}
          {' '}
          <g style={css(v.styleAtkBase)} {...E("g#19", [])}>
            <path d="M20 350 H740" stroke="#1A211D" strokeWidth="2" strokeDasharray="12 6" {...E("path#20", [])} />{A("path#20", [])}
            {' '}
            <text x="26" y="342" fontSize="13" fontWeight="600" fill="#1A211D" {...E("text#21", [])}>
              {T("PL 1", "PL 1", [])}
            </text>{A("text#21", [])}
            {' '}
            <path d="M20 565 H740" stroke="#1A211D" strokeWidth="2.5" strokeDasharray="12 6" {...E("path#22", [])} />{A("path#22", [])}
            {' '}
            <text x="26" y="557" fontSize="13" fontWeight="600" fill="#1A211D" {...E("text#23", [])}>
              {T("LD · 공격개시선", "LD · 공격개시선", [])}
            </text>{A("text#23", [])}
          </g>{A("g#19", [])}
          {' '}
          <text x="12" y="22" fontSize="11" fill="#59625C" {...E("text#24", [])}>
            {T("[도엽명] · 1:25,000", "[도엽명] · 1:25,000", [])}
          </text>{A("text#24", [])}
          {' '}
          <g style={css(v.styleObstacle)} {...E("g#25", [])}>
            <rect x="300" y="285" width="150" height="34" fill="#F2E8D8" stroke="#5B3A1E" strokeWidth="2" {...E("rect#26", [])} />{A("rect#26", [])}
            {' '}
            <g clipPath="url(#mineClip)" stroke="#5B3A1E" strokeWidth="1.5" {...E("g#27", [])}>
              <path d="M290 319 L324 285 M310 319 L344 285 M330 319 L364 285 M350 319 L384 285 M370 319 L404 285 M390 319 L424 285 M410 319 L444 285 M430 319 L464 285 M450 319 L484 285" {...E("path#28", [])} />{A("path#28", [])}
            </g>{A("g#27", [])}
            {' '}
            <text x="304" y="278" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#29", [])}>
              {T("지뢰지대 (적)", "지뢰지대 (적)", [])}
            </text>{A("text#29", [])}
            {' '}
            <path d="M490 300 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10" fill="none" stroke="#5B3A1E" strokeWidth="2.5" {...E("path#30", [])} />{A("path#30", [])}
            {' '}
            <text x="496" y="322" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#31", [])}>
              {T("대전차호", "대전차호", [])}
            </text>{A("text#31", [])}
            {' '}
            <path d="M150 336 q10 -12 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#5B3A1E" strokeWidth="2" {...E("path#32", [])} />{A("path#32", [])}
            {' '}
            <text x="150" y="364" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#33", [])}>
              {T("철조망", "철조망", [])}
            </text>{A("text#33", [])}
            {' '}
            <rect x="404" y="294" width="34" height="16" fill="#FFFFFF" stroke="#5B3A1E" strokeWidth="2" strokeDasharray="4 3" {...E("rect#34", [])} />{A("rect#34", [])}
            {' '}
            <text x="446" y="344" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#35", [])}>
              {T("개척 B1", "개척 B1", [])}
            </text>{A("text#35", [])}
          </g>{A("g#25", [])}
          {' '}
          <g style={css(v.styleFire)} {...E("g#36", [])}>
            <path d="M20 80 H740" stroke="#B8560F" strokeWidth="2" strokeDasharray="3 6" {...E("path#37", [])} />{A("path#37", [])}
            {' '}
            <text x="26" y="72" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#38", [])}>
              {T("사격지원협조선 (FSCL)", "사격지원협조선 (FSCL)", [])}
            </text>{A("text#38", [])}
            {' '}
            <ellipse cx="420" cy="170" rx="132" ry="78" fill="none" stroke="#B8560F" strokeWidth="2" strokeDasharray="8 5" {...E("ellipse#39", [])} />{A("ellipse#39", [])}
            {' '}
            <g fill="#FFFFFF" fillOpacity="0.7" stroke="#B8560F" strokeWidth="2" {...E("g#40", [])}>
              <circle cx="420" cy="170" r="14" {...E("circle#41", [])} />{A("circle#41", [])}
              {' '}
              <circle cx="330" cy="262" r="14" {...E("circle#42", [])} />{A("circle#42", [])}
              {' '}
              <circle cx="540" cy="270" r="14" {...E("circle#43", [])} />{A("circle#43", [])}
            </g>{A("g#40", [])}
            {' '}
            <path d="M405 170 H435 M420 155 V185 M315 262 H345 M330 247 V277 M525 270 H555 M540 255 V285" stroke="#B8560F" strokeWidth="1.5" {...E("path#44", [])} />{A("path#44", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#B8560F" {...E("g#45", [])}>
              <text x="438" y="152" {...E("text#46", [])}>
                {T("AB1001", "AB1001", [])}
              </text>{A("text#46", [])}
              {' '}
              <text x="270" y="244" {...E("text#47", [])}>
                {T("AB1002", "AB1002", [])}
              </text>{A("text#47", [])}
              {' '}
              <text x="558" y="262" {...E("text#48", [])}>
                {T("AB1003", "AB1003", [])}
              </text>{A("text#48", [])}
            </g>{A("g#45", [])}
            {' '}
            <rect x="610" y="500" width="44" height="28" fill="#FBE9D6" stroke="#B8560F" strokeWidth="2" {...E("rect#49", [])} />{A("rect#49", [])}
            {' '}
            <circle cx="632" cy="514" r="4" fill="#B8560F" {...E("circle#50", [])} />{A("circle#50", [])}
            {' '}
            <text x="604" y="548" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#51", [])}>
              {T("포병 진지", "포병 진지", [])}
            </text>{A("text#51", [])}
          </g>{A("g#36", [])}
          {' '}
          <g style={css(v.styleEnemy)} {...E("g#52", [])}>
            <path d="M280 215 C320 112 520 112 560 215" fill="none" stroke="#B3261E" strokeWidth="3" strokeDasharray="9 5" {...E("path#53", [])} />{A("path#53", [])}
            {' '}
            <text x="500" y="112" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#54", [])}>
              {T("적 방어선", "적 방어선", [])}
            </text>{A("text#54", [])}
            {' '}
            <polygon points="420,146 444,170 420,194 396,170" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2.5" {...E("polygon#55", [])} />{A("polygon#55", [])}
            {' '}
            <path d="M410 160 L430 180 M430 160 L410 180" stroke="#B3261E" strokeWidth="1.5" {...E("path#56", [])} />{A("path#56", [])}
            {' '}
            <text x="452" y="196" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#57", [])}>
              {T("적 [ ]중대", "적 [ ]중대", [])}
            </text>{A("text#57", [])}
            {' '}
            <polygon points="620,232 640,252 620,272 600,252" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2" {...E("polygon#58", [])} />{A("polygon#58", [])}
            {' '}
            <text x="580" y="292" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#59", [])}>
              {T("적 예비", "적 예비", [])}
            </text>{A("text#59", [])}
            {' '}
            <path d="M600 262 L490 322" stroke="#B3261E" strokeWidth="3" strokeDasharray="9 5" fill="none" markerEnd="url(#mkRed)" {...E("path#60", [])} />{A("path#60", [])}
            {' '}
            <text x="520" y="250" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#61", [])}>
              {T("예상 역습", "예상 역습", [])}
            </text>{A("text#61", [])}
          </g>{A("g#52", [])}
          {' '}
          <g style={css(v.styleFriendly)} {...E("g#62", [])}>
            <ellipse cx="420" cy="170" rx="118" ry="66" fill="none" stroke="#1F5FA8" strokeWidth="2.5" {...E("ellipse#63", [])} />{A("ellipse#63", [])}
            {' '}
            <text x="300" y="118" fontSize="14" fontWeight="700" fill="#174A85" {...E("text#64", [])}>
              {T("목표 1", "목표 1", [])}
            </text>{A("text#64", [])}
            {' '}
            <path d="M420 555 L420 240" stroke="#1F5FA8" strokeWidth="8" fill="none" markerEnd="url(#mkBlue)" {...E("path#65", [])} />{A("path#65", [])}
            {' '}
            <path d="M250 555 C250 430 300 330 335 226" stroke="#1F5FA8" strokeWidth="3" fill="none" markerEnd="url(#mkBlue)" {...E("path#66", [])} />{A("path#66", [])}
            {' '}
            <g fill="#DCE7F5" stroke="#1F5FA8" strokeWidth="1.8" {...E("g#67", [])}>
              <rect x="232" y="585" width="38" height="26" {...E("rect#68", [])} />{A("rect#68", [])}
              {' '}
              <rect x="401" y="585" width="38" height="26" {...E("rect#69", [])} />{A("rect#69", [])}
              {' '}
              <rect x="570" y="585" width="38" height="26" {...E("rect#70", [])} />{A("rect#70", [])}
            </g>{A("g#67", [])}
            {' '}
            <path d="M232 585 L270 611 M270 585 L232 611 M401 585 L439 611 M439 585 L401 611 M570 585 L608 611 M608 585 L570 611" stroke="#1F5FA8" strokeWidth="1.5" {...E("path#71", [])} />{A("path#71", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#174A85" textAnchor="middle" {...E("g#72", [])}>
              <text x="251" y="630" {...E("text#73", [])}>
                {T("1중대 (조공)", "1중대 (조공)", [])}
              </text>{A("text#73", [])}
              {' '}
              <text x="420" y="630" {...E("text#74", [])}>
                {T("2중대 (주공)", "2중대 (주공)", [])}
              </text>{A("text#74", [])}
              {' '}
              <text x="589" y="630" {...E("text#75", [])}>
                {T("3중대 (예비)", "3중대 (예비)", [])}
              </text>{A("text#75", [])}
            </g>{A("g#72", [])}
          </g>{A("g#62", [])}
          {' '}
          <g style={css(v.styleDefObstacle)} {...E("g#76", [])}>
            <clipPath id="mineClip2" {...E("clipPath#77", [])}>
              <rect x="520" y="230" width="110" height="32" {...E("rect#78", [])} />{A("rect#78", [])}
            </clipPath>{A("clipPath#77", [])}
            {' '}
            <path d="M340 262 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10" fill="none" stroke="#5B3A1E" strokeWidth="2.5" {...E("path#79", [])} />{A("path#79", [])}
            {' '}
            <text x="344" y="284" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#80", [])}>
              {T("대전차지대", "대전차지대", [])}
            </text>{A("text#80", [])}
            {' '}
            <rect x="520" y="230" width="110" height="32" fill="#F2E8D8" stroke="#5B3A1E" strokeWidth="2" {...E("rect#81", [])} />{A("rect#81", [])}
            {' '}
            <g clipPath="url(#mineClip2)" stroke="#5B3A1E" strokeWidth="1.5" {...E("g#82", [])}>
              <path d="M510 262 L542 230 M530 262 L562 230 M550 262 L582 230 M570 262 L602 230 M590 262 L622 230 M610 262 L642 230" {...E("path#83", [])} />{A("path#83", [])}
            </g>{A("g#82", [])}
            {' '}
            <text x="522" y="224" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#84", [])}>
              {T("지뢰지대", "지뢰지대", [])}
            </text>{A("text#84", [])}
            {' '}
            <path d="M150 292 q10 -12 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#5B3A1E" strokeWidth="2" {...E("path#85", [])} />{A("path#85", [])}
            {' '}
            <text x="150" y="272" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#86", [])}>
              {T("철조망~2", "철조망", [])}
            </text>{A("text#86", [])}
            {' '}
            <path d="M430 195 l24 24 M454 195 l-24 24" stroke="#5B3A1E" strokeWidth="3.5" fill="none" {...E("path#87", [])} />{A("path#87", [])}
            {' '}
            <text x="462" y="212" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#88", [])}>
              {T("도로차단", "도로차단", [])}
            </text>{A("text#88", [])}
          </g>{A("g#76", [])}
          {' '}
          <g style={css(v.styleDefFire)} {...E("g#89", [])}>
            <path d="M200 140 H620" stroke="#B8560F" strokeWidth="3" strokeDasharray="2 7" {...E("path#90", [])} />{A("path#90", [])}
            {' '}
            <text x="628" y="145" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#91", [])}>
              {T("DF 1 저지사격", "DF 1 저지사격", [])}
            </text>{A("text#91", [])}
            {' '}
            <ellipse cx="400" cy="235" rx="150" ry="48" fill="none" stroke="#B8560F" strokeWidth="2" strokeDasharray="8 5" {...E("ellipse#92", [])} />{A("ellipse#92", [])}
            {' '}
            <text x="246" y="196" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#93", [])}>
              {T("EA 1 (사격구역)", "EA 1 (사격구역)", [])}
            </text>{A("text#93", [])}
            {' '}
            <g fill="#FFFFFF" fillOpacity="0.7" stroke="#B8560F" strokeWidth="2" {...E("g#94", [])}>
              <circle cx="400" cy="232" r="13" {...E("circle#95", [])} />{A("circle#95", [])}
              {' '}
              <circle cx="240" cy="242" r="13" {...E("circle#96", [])} />{A("circle#96", [])}
              {' '}
              <circle cx="570" cy="238" r="13" {...E("circle#97", [])} />{A("circle#97", [])}
            </g>{A("g#94", [])}
            {' '}
            <path d="M387 232 H413 M400 219 V245 M227 242 H253 M240 229 V255 M557 238 H583 M570 225 V251" stroke="#B8560F" strokeWidth="1.5" {...E("path#98", [])} />{A("path#98", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#B8560F" {...E("g#99", [])}>
              <text x="418" y="228" {...E("text#100", [])}>
                {T("TRP1", "TRP1", [])}
              </text>{A("text#100", [])}
              {' '}
              <text x="196" y="224" {...E("text#101", [])}>
                {T("TRP2", "TRP2", [])}
              </text>{A("text#101", [])}
              {' '}
              <text x="588" y="234" {...E("text#102", [])}>
                {T("TRP3", "TRP3", [])}
              </text>{A("text#102", [])}
            </g>{A("g#99", [])}
            {' '}
            <rect x="620" y="560" width="44" height="28" fill="#FBE9D6" stroke="#B8560F" strokeWidth="2" {...E("rect#103", [])} />{A("rect#103", [])}
            {' '}
            <circle cx="642" cy="574" r="4" fill="#B8560F" {...E("circle#104", [])} />{A("circle#104", [])}
            {' '}
            <text x="614" y="608" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#105", [])}>
              {T("포병 진지~2", "포병 진지", [])}
            </text>{A("text#105", [])}
          </g>{A("g#89", [])}
          {' '}
          <g style={css(v.styleDefEnemy)} {...E("g#106", [])}>
            <path d="M420 72 L400 228" stroke="#B3261E" strokeWidth="8" strokeDasharray="10 6" fill="none" markerEnd="url(#mkRed)" {...E("path#107", [])} />{A("path#107", [])}
            {' '}
            <path d="M215 82 L240 244" stroke="#B3261E" strokeWidth="4" strokeDasharray="10 6" fill="none" markerEnd="url(#mkRed)" {...E("path#108", [])} />{A("path#108", [])}
            {' '}
            <path d="M590 100 C590 150 530 190 490 226" stroke="#B3261E" strokeWidth="3" strokeDasharray="10 6" fill="none" markerEnd="url(#mkRed)" {...E("path#109", [])} />{A("path#109", [])}
            {' '}
            <polygon points="420,22 444,46 420,70 396,46" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2.5" {...E("polygon#110", [])} />{A("polygon#110", [])}
            {' '}
            <path d="M410 36 L430 56 M430 36 L410 56" stroke="#B3261E" strokeWidth="1.5" {...E("path#111", [])} />{A("path#111", [])}
            {' '}
            <text x="452" y="52" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#112", [])}>
              {T("적 [ ]대대 (주공)", "적 [ ]대대 (주공)", [])}
            </text>{A("text#112", [])}
            {' '}
            <polygon points="215,34 237,56 215,78 193,56" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2" {...E("polygon#113", [])} />{A("polygon#113", [])}
            {' '}
            <text x="100" y="60" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#114", [])}>
              {T("적 조공", "적 조공", [])}
            </text>{A("text#114", [])}
            {' '}
            <polygon points="590,52 610,72 590,92 570,72" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2" {...E("polygon#115", [])} />{A("polygon#115", [])}
            {' '}
            <text x="620" y="78" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#116", [])}>
              {T("적 2제대", "적 2제대", [])}
            </text>{A("text#116", [])}
          </g>{A("g#106", [])}
          {' '}
          <g style={css(v.styleDefFriendly)} {...E("g#117", [])}>
            <path d="M60 185 H700" stroke="#1F5FA8" strokeWidth="2" strokeDasharray="4 6" fill="none" {...E("path#118", [])} />{A("path#118", [])}
            {' '}
            <text x="66" y="177" fontSize="12" fontWeight="700" fill="#174A85" {...E("text#119", [])}>
              {T("전초선 (경계부대)", "전초선 (경계부대)", [])}
            </text>{A("text#119", [])}
            {' '}
            <path d="M20 304 C200 292 420 316 740 300" stroke="#1F5FA8" strokeWidth="4" fill="none" {...E("path#120", [])} />{A("path#120", [])}
            {' '}
            <text x="26" y="296" fontSize="13" fontWeight="700" fill="#174A85" {...E("text#121", [])}>
              {T("FEBA · 주저항선", "FEBA · 주저항선", [])}
            </text>{A("text#121", [])}
            {' '}
            <path d="M300 306 V560 M470 306 V560" stroke="#5A7FA8" strokeWidth="1.5" strokeDasharray="8 6" fill="none" {...E("path#122", [])} />{A("path#122", [])}
            {' '}
            <g fill="#DCE7F5" stroke="#1F5FA8" strokeWidth="1.8" {...E("g#123", [])}>
              <rect x="208" y="322" width="44" height="28" {...E("rect#124", [])} />{A("rect#124", [])}
              {' '}
              <rect x="378" y="338" width="44" height="28" {...E("rect#125", [])} />{A("rect#125", [])}
              {' '}
              <rect x="538" y="322" width="44" height="28" {...E("rect#126", [])} />{A("rect#126", [])}
              {' '}
              <rect x="378" y="520" width="44" height="28" {...E("rect#127", [])} />{A("rect#127", [])}
              {' '}
              <rect x="558" y="490" width="44" height="28" {...E("rect#128", [])} />{A("rect#128", [])}
            </g>{A("g#123", [])}
            {' '}
            <path d="M208 322 L252 350 M252 322 L208 350 M378 338 L422 366 M422 338 L378 366 M538 322 L582 350 M582 322 L538 350 M378 520 L422 548 M422 520 L378 548" stroke="#1F5FA8" strokeWidth="1.5" {...E("path#129", [])} />{A("path#129", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#174A85" textAnchor="middle" {...E("g#130", [])}>
              <text x="230" y="368" {...E("text#131", [])}>
                {T("1중대 BP1", "1중대 BP1", [])}
              </text>{A("text#131", [])}
              {' '}
              <text x="400" y="384" {...E("text#132", [])}>
                {T("2중대 BP2", "2중대 BP2", [])}
              </text>{A("text#132", [])}
              {' '}
              <text x="560" y="368" {...E("text#133", [])}>
                {T("3중대 BP3", "3중대 BP3", [])}
              </text>{A("text#133", [])}
              {' '}
              <text x="400" y="566" {...E("text#134", [])}>
                {T("예비 (화기중대)", "예비 (화기중대)", [])}
              </text>{A("text#134", [])}
              {' '}
              <text x="580" y="536" {...E("text#135", [])}>
                {T("대대 CP", "대대 CP", [])}
              </text>{A("text#135", [])}
            </g>{A("g#130", [])}
            {' '}
            <path d="M400 514 C400 450 360 400 330 372" stroke="#1F5FA8" strokeWidth="3.5" strokeDasharray="9 6" fill="none" markerEnd="url(#mkBlue)" {...E("path#136", [])} />{A("path#136", [])}
            {' '}
            <text x="300" y="470" fontSize="12" fontWeight="700" fill="#174A85" {...E("text#137", [])}>
              {T("역습 축선", "역습 축선", [])}
            </text>{A("text#137", [])}
          </g>{A("g#117", [])}
        </svg>{A("svg:작전지역 지도와 겹쳐진 레이어", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
OverlayMap.defaultProps = defaultProps;
