// GENERATED from DefMap.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';


export const helmetCss = "body{margin:0}";
export const defaultProps = {"showEnemy":true,"showFriendly":true,"showFire":true,"showObstacle":true,"showIntel":false,"showSustain":false,"showC2":false,"active":"all"};
export const preview = {"width":760,"height":560};

export default class DefMap extends DCLogic {
  renderVals() {
    const on = (v) => v === undefined ? true : (v !== false && v !== 'false');
    const onF = (v) => v === true || v === 'true';
    const act = this.props.active ?? 'all';
    const st = (k, show) => 'display: ' + (on(show) ? 'inline' : 'none') + '; opacity: ' + ((act === 'all' || act === k) ? '1' : '0.3');
    return {
      styleEnemy: st('enemy', this.props.showEnemy),
      styleFriendly: st('friendly', this.props.showFriendly),
      styleFire: st('fire', this.props.showFire),
      styleObstacle: st('obstacle', this.props.showObstacle),
      styleIntel: st('intel', onF(this.props.showIntel)),
      styleSustain: st('sustain', onF(this.props.showSustain)),
      styleC2: st('c2', onF(this.props.showC2))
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
        <svg width="100%" height="100%" viewBox="0 0 760 640" preserveAspectRatio="xMidYMid slice" role="img" aria-label="방어작전 지역 지도와 겹쳐진 레이어" style={{ position: "absolute", left: "0", top: "0", display: "block", fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif" }} {...E("svg:방어작전 지역 지도와 겹쳐진 레이어", [])}>
          <defs {...E("defs#2", [])}>
            <marker id="mkBlue" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto" {...E("marker#3", [])}>
              <path d="M0 0 L10 5 L0 10 z" fill="#1F5FA8" {...E("path#4", [])} />{A("path#4", [])}
            </marker>{A("marker#3", [])}
            {' '}
            <marker id="mkRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto" {...E("marker#5", [])}>
              <path d="M0 0 L10 5 L0 10 z" fill="#B3261E" {...E("path#6", [])} />{A("path#6", [])}
            </marker>{A("marker#5", [])}
            {' '}
            <marker id="mkPurple" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto" {...E("marker#7", [])}>
              <path d="M0 0 L10 5 L0 10 z" fill="#5B3A8C" {...E("path#8", [])} />{A("path#8", [])}
            </marker>{A("marker#7", [])}
            {' '}
            <marker id="mkGreen" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto" {...E("marker#9", [])}>
              <path d="M0 0 L10 5 L0 10 z" fill="#2E6B3A" {...E("path#10", [])} />{A("path#10", [])}
            </marker>{A("marker#9", [])}
            {' '}
            <clipPath id="mineClip2" {...E("clipPath#11", [])}>
              <rect x="520" y="230" width="110" height="32" {...E("rect#12", [])} />{A("rect#12", [])}
            </clipPath>{A("clipPath#11", [])}
          </defs>{A("defs#2", [])}
          {' '}
          <rect width="760" height="640" fill="#E4E8DA" {...E("rect#13", [])} />{A("rect#13", [])}
          {' '}
          <g stroke="#CDD3C4" strokeWidth="1" {...E("g#14", [])}>
            <path d="M95 0 V640 M190 0 V640 M285 0 V640 M380 0 V640 M475 0 V640 M570 0 V640 M665 0 V640 M0 128 H760 M0 256 H760 M0 384 H760 M0 512 H760" {...E("path#15", [])} />{A("path#15", [])}
          </g>{A("g#14", [])}
          {' '}
          <g fill="#D4DDC4" stroke="none" {...E("g#16", [])}>
            <ellipse cx="120" cy="470" rx="70" ry="44" {...E("ellipse#17", [])} />{A("ellipse#17", [])}
            {' '}
            <ellipse cx="650" cy="480" rx="80" ry="48" {...E("ellipse#18", [])} />{A("ellipse#18", [])}
            {' '}
            <ellipse cx="90" cy="200" rx="52" ry="30" {...E("ellipse#19", [])} />{A("ellipse#19", [])}
          </g>{A("g#16", [])}
          {' '}
          <g fill="none" stroke="#BCC4AA" strokeWidth="1.5" {...E("g#20", [])}>
            <ellipse cx="380" cy="350" rx="340" ry="64" {...E("ellipse#21", [])} />{A("ellipse#21", [])}
            {' '}
            <ellipse cx="380" cy="350" rx="250" ry="38" {...E("ellipse#22", [])} />{A("ellipse#22", [])}
            {' '}
            <ellipse cx="380" cy="350" rx="150" ry="18" {...E("ellipse#23", [])} />{A("ellipse#23", [])}
          </g>{A("g#20", [])}
          {' '}
          <path d="M0 120 C150 100 300 140 450 115 S650 95 760 120" fill="none" stroke="#9FB9CB" strokeWidth="10" {...E("path#24", [])} />{A("path#24", [])}
          {' '}
          <path d="M410 0 C400 120 420 200 400 330 S380 520 420 640" fill="none" stroke="#BFB49A" strokeWidth="4" strokeDasharray="14 4" {...E("path#25", [])} />{A("path#25", [])}
          {' '}
          <g fill="#E8E2D2" stroke="#9A8F78" strokeWidth="1.2" {...E("g#26", [])}>
            <rect x="330" y="580" width="14" height="10" {...E("rect#27", [])} />{A("rect#27", [])}
            {' '}
            <rect x="350" y="590" width="14" height="10" {...E("rect#28", [])} />{A("rect#28", [])}
            {' '}
            <rect x="372" y="578" width="14" height="10" {...E("rect#29", [])} />{A("rect#29", [])}
            {' '}
            <rect x="440" y="596" width="14" height="10" {...E("rect#30", [])} />{A("rect#30", [])}
          </g>{A("g#26", [])}
          {' '}
          <text x="326" y="574" fontSize="11" fill="#59625C" {...E("text#31", [])}>
            {T("[마을]", "[마을]", [])}
          </text>{A("text#31", [])}
          {' '}
          <text x="12" y="22" fontSize="11" fill="#59625C" {...E("text#32", [])}>
            {T("[도엽명 B · 방어 지역] · 1:25,000", "[도엽명 B · 방어 지역] · 1:25,000", [])}
          </text>{A("text#32", [])}
          {' '}
          <g style={css(v.styleObstacle)} {...E("g#33", [])}>
            <path d="M340 262 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10" fill="none" stroke="#5B3A1E" strokeWidth="2.5" {...E("path#34", [])} />{A("path#34", [])}
            {' '}
            <text x="344" y="284" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#35", [])}>
              {T("대전차지대", "대전차지대", [])}
            </text>{A("text#35", [])}
            {' '}
            <rect x="520" y="230" width="110" height="32" fill="#F2E8D8" stroke="#5B3A1E" strokeWidth="2" {...E("rect#36", [])} />{A("rect#36", [])}
            {' '}
            <g clipPath="url(#mineClip2)" stroke="#5B3A1E" strokeWidth="1.5" {...E("g#37", [])}>
              <path d="M510 262 L542 230 M530 262 L562 230 M550 262 L582 230 M570 262 L602 230 M590 262 L622 230 M610 262 L642 230" {...E("path#38", [])} />{A("path#38", [])}
            </g>{A("g#37", [])}
            {' '}
            <text x="522" y="224" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#39", [])}>
              {T("지뢰지대", "지뢰지대", [])}
            </text>{A("text#39", [])}
            {' '}
            <path d="M150 292 q10 -12 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#5B3A1E" strokeWidth="2" {...E("path#40", [])} />{A("path#40", [])}
            {' '}
            <text x="150" y="272" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#41", [])}>
              {T("철조망", "철조망", [])}
            </text>{A("text#41", [])}
            {' '}
            <path d="M430 195 l24 24 M454 195 l-24 24" stroke="#5B3A1E" strokeWidth="3.5" fill="none" {...E("path#42", [])} />{A("path#42", [])}
            {' '}
            <text x="462" y="212" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#43", [])}>
              {T("도로차단", "도로차단", [])}
            </text>{A("text#43", [])}
          </g>{A("g#33", [])}
          {' '}
          <g style={css(v.styleFire)} {...E("g#44", [])}>
            <path d="M200 140 H620" stroke="#B8560F" strokeWidth="3" strokeDasharray="2 7" {...E("path#45", [])} />{A("path#45", [])}
            {' '}
            <text x="628" y="145" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#46", [])}>
              {T("DF 1 저지사격", "DF 1 저지사격", [])}
            </text>{A("text#46", [])}
            {' '}
            <ellipse cx="400" cy="235" rx="150" ry="48" fill="none" stroke="#B8560F" strokeWidth="2" strokeDasharray="8 5" {...E("ellipse#47", [])} />{A("ellipse#47", [])}
            {' '}
            <text x="246" y="196" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#48", [])}>
              {T("EA 1 (사격구역)", "EA 1 (사격구역)", [])}
            </text>{A("text#48", [])}
            {' '}
            <g fill="#FFFFFF" fillOpacity="0.7" stroke="#B8560F" strokeWidth="2" {...E("g#49", [])}>
              <circle cx="400" cy="232" r="13" {...E("circle#50", [])} />{A("circle#50", [])}
              {' '}
              <circle cx="240" cy="242" r="13" {...E("circle#51", [])} />{A("circle#51", [])}
              {' '}
              <circle cx="570" cy="238" r="13" {...E("circle#52", [])} />{A("circle#52", [])}
            </g>{A("g#49", [])}
            {' '}
            <path d="M387 232 H413 M400 219 V245 M227 242 H253 M240 229 V255 M557 238 H583 M570 225 V251" stroke="#B8560F" strokeWidth="1.5" {...E("path#53", [])} />{A("path#53", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#B8560F" {...E("g#54", [])}>
              <text x="418" y="228" {...E("text#55", [])}>
                {T("TRP1", "TRP1", [])}
              </text>{A("text#55", [])}
              {' '}
              <text x="196" y="224" {...E("text#56", [])}>
                {T("TRP2", "TRP2", [])}
              </text>{A("text#56", [])}
              {' '}
              <text x="588" y="234" {...E("text#57", [])}>
                {T("TRP3", "TRP3", [])}
              </text>{A("text#57", [])}
            </g>{A("g#54", [])}
            {' '}
            <rect x="620" y="540" width="44" height="28" fill="#FBE9D6" stroke="#B8560F" strokeWidth="2" {...E("rect#58", [])} />{A("rect#58", [])}
            {' '}
            <circle cx="642" cy="554" r="4" fill="#B8560F" {...E("circle#59", [])} />{A("circle#59", [])}
            {' '}
            <text x="614" y="588" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#60", [])}>
              {T("포병 진지", "포병 진지", [])}
            </text>{A("text#60", [])}
          </g>{A("g#44", [])}
          {' '}
          <g style={css(v.styleEnemy)} {...E("g#61", [])}>
            <path d="M420 72 L400 228" stroke="#B3261E" strokeWidth="8" strokeDasharray="10 6" fill="none" markerEnd="url(#mkRed)" {...E("path#62", [])} />{A("path#62", [])}
            {' '}
            <path d="M215 82 L240 244" stroke="#B3261E" strokeWidth="4" strokeDasharray="10 6" fill="none" markerEnd="url(#mkRed)" {...E("path#63", [])} />{A("path#63", [])}
            {' '}
            <path d="M590 100 C590 150 530 190 490 226" stroke="#B3261E" strokeWidth="3" strokeDasharray="10 6" fill="none" markerEnd="url(#mkRed)" {...E("path#64", [])} />{A("path#64", [])}
            {' '}
            <polygon points="420,22 444,46 420,70 396,46" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2.5" {...E("polygon#65", [])} />{A("polygon#65", [])}
            {' '}
            <path d="M410 36 L430 56 M430 36 L410 56" stroke="#B3261E" strokeWidth="1.5" {...E("path#66", [])} />{A("path#66", [])}
            {' '}
            <text x="452" y="52" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#67", [])}>
              {T("적 [ ]대대 (주공)", "적 [ ]대대 (주공)", [])}
            </text>{A("text#67", [])}
            {' '}
            <polygon points="215,34 237,56 215,78 193,56" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2" {...E("polygon#68", [])} />{A("polygon#68", [])}
            {' '}
            <text x="100" y="60" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#69", [])}>
              {T("적 조공", "적 조공", [])}
            </text>{A("text#69", [])}
            {' '}
            <polygon points="590,52 610,72 590,92 570,72" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2" {...E("polygon#70", [])} />{A("polygon#70", [])}
            {' '}
            <text x="620" y="78" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#71", [])}>
              {T("적 2제대", "적 2제대", [])}
            </text>{A("text#71", [])}
          </g>{A("g#61", [])}
          {' '}
          <g style={css(v.styleFriendly)} {...E("g#72", [])}>
            <path d="M60 185 H700" stroke="#1F5FA8" strokeWidth="2" strokeDasharray="4 6" fill="none" {...E("path#73", [])} />{A("path#73", [])}
            {' '}
            <text x="66" y="177" fontSize="12" fontWeight="700" fill="#174A85" {...E("text#74", [])}>
              {T("전초선 (경계부대)", "전초선 (경계부대)", [])}
            </text>{A("text#74", [])}
            {' '}
            <path d="M20 304 C200 292 420 316 740 300" stroke="#1F5FA8" strokeWidth="4" fill="none" {...E("path#75", [])} />{A("path#75", [])}
            {' '}
            <text x="26" y="296" fontSize="13" fontWeight="700" fill="#174A85" {...E("text#76", [])}>
              {T("FEBA · 주저항선", "FEBA · 주저항선", [])}
            </text>{A("text#76", [])}
            {' '}
            <path d="M300 306 V560 M470 306 V560" stroke="#5A7FA8" strokeWidth="1.5" strokeDasharray="8 6" fill="none" {...E("path#77", [])} />{A("path#77", [])}
            {' '}
            <g fill="#DCE7F5" stroke="#1F5FA8" strokeWidth="1.8" {...E("g#78", [])}>
              <rect x="208" y="322" width="44" height="28" {...E("rect#79", [])} />{A("rect#79", [])}
              {' '}
              <rect x="378" y="338" width="44" height="28" {...E("rect#80", [])} />{A("rect#80", [])}
              {' '}
              <rect x="538" y="322" width="44" height="28" {...E("rect#81", [])} />{A("rect#81", [])}
              {' '}
              <rect x="378" y="470" width="44" height="28" {...E("rect#82", [])} />{A("rect#82", [])}
              {' '}
              <rect x="558" y="440" width="44" height="28" {...E("rect#83", [])} />{A("rect#83", [])}
            </g>{A("g#78", [])}
            {' '}
            <path d="M208 322 L252 350 M252 322 L208 350 M378 338 L422 366 M422 338 L378 366 M538 322 L582 350 M582 322 L538 350 M378 470 L422 498 M422 470 L378 498" stroke="#1F5FA8" strokeWidth="1.5" {...E("path#84", [])} />{A("path#84", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#174A85" textAnchor="middle" {...E("g#85", [])}>
              <text x="230" y="368" {...E("text#86", [])}>
                {T("1중대 BP1", "1중대 BP1", [])}
              </text>{A("text#86", [])}
              {' '}
              <text x="400" y="384" {...E("text#87", [])}>
                {T("2중대 BP2", "2중대 BP2", [])}
              </text>{A("text#87", [])}
              {' '}
              <text x="560" y="368" {...E("text#88", [])}>
                {T("3중대 BP3", "3중대 BP3", [])}
              </text>{A("text#88", [])}
              {' '}
              <text x="400" y="516" {...E("text#89", [])}>
                {T("예비 (화기중대)", "예비 (화기중대)", [])}
              </text>{A("text#89", [])}
              {' '}
              <text x="580" y="486" {...E("text#90", [])}>
                {T("대대 CP", "대대 CP", [])}
              </text>{A("text#90", [])}
            </g>{A("g#85", [])}
            {' '}
            <path d="M400 464 C400 420 360 396 330 372" stroke="#1F5FA8" strokeWidth="3.5" strokeDasharray="9 6" fill="none" markerEnd="url(#mkBlue)" {...E("path#91", [])} />{A("path#91", [])}
            {' '}
            <text x="296" y="436" fontSize="12" fontWeight="700" fill="#174A85" {...E("text#92", [])}>
              {T("역습 축선", "역습 축선", [])}
            </text>{A("text#92", [])}
          </g>{A("g#72", [])}
          {' '}
          <g style={css(v.styleIntel)} {...E("g#93", [])}>
            <polygon points="140,142 155,170 125,170" fill="#E6DAF2" stroke="#5B3A8C" strokeWidth="2" {...E("polygon#94", [])} />{A("polygon#94", [])}
            {' '}
            <text x="100" y="196" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#95", [])}>
              {T("OP 1", "OP 1", [])}
            </text>{A("text#95", [])}
            {' '}
            <circle cx="420" cy="104" r="30" fill="none" stroke="#5B3A8C" strokeWidth="2.5" strokeDasharray="6 4" {...E("circle#96", [])} />{A("circle#96", [])}
            {' '}
            <text x="446" y="132" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#97", [])}>
              {T("NAI 1", "NAI 1", [])}
            </text>{A("text#97", [])}
            {' '}
            <circle cx="220" cy="118" r="24" fill="none" stroke="#5B3A8C" strokeWidth="2.5" strokeDasharray="6 4" {...E("circle#98", [])} />{A("circle#98", [])}
            {' '}
            <text x="246" y="104" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#99", [])}>
              {T("NAI 2", "NAI 2", [])}
            </text>{A("text#99", [])}
            {' '}
            <ellipse cx="400" cy="140" rx="310" ry="58" fill="none" stroke="#5B3A8C" strokeWidth="1.5" strokeDasharray="3 6" {...E("ellipse#100", [])} />{A("ellipse#100", [])}
            {' '}
            <text x="620" y="190" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#101", [])}>
              {T("감시 구역", "감시 구역", [])}
            </text>{A("text#101", [])}
          </g>{A("g#93", [])}
          {' '}
          <g style={css(v.styleSustain)} {...E("g#102", [])}>
            <rect x="100" y="556" width="42" height="26" fill="#DDEBDD" stroke="#2E6B3A" strokeWidth="2" {...E("rect#103", [])} />{A("rect#103", [])}
            {' '}
            <path d="M106 569 H136 M121 560 V578" stroke="#2E6B3A" strokeWidth="1.8" {...E("path#104", [])} />{A("path#104", [])}
            {' '}
            <text x="98" y="602" fontSize="12" fontWeight="700" fill="#245530" {...E("text#105", [])}>
              {T("ASP", "ASP", [])}
            </text>{A("text#105", [])}
            {' '}
            <path d="M142 566 C230 560 300 520 330 440 V410" stroke="#2E6B3A" strokeWidth="5" strokeDasharray="12 5" fill="none" markerEnd="url(#mkGreen)" {...E("path#106", [])} />{A("path#106", [])}
            {' '}
            <text x="196" y="560" fontSize="12" fontWeight="700" fill="#245530" {...E("text#107", [])}>
              {T("MSR", "MSR", [])}
            </text>{A("text#107", [])}
            {' '}
            <rect x="500" y="548" width="42" height="26" fill="#FFFFFF" stroke="#2E6B3A" strokeWidth="2" {...E("rect#108", [])} />{A("rect#108", [])}
            {' '}
            <path d="M521 553 V569 M513 561 H529" stroke="#B3261E" strokeWidth="3" {...E("path#109", [])} />{A("path#109", [])}
            {' '}
            <text x="494" y="594" fontSize="12" fontWeight="700" fill="#245530" {...E("text#110", [])}>
              {T("구급소", "구급소", [])}
            </text>{A("text#110", [])}
          </g>{A("g#102", [])}
          {' '}
          <g style={css(v.styleC2)} {...E("g#111", [])}>
            <rect x="640" y="430" width="46" height="28" fill="#E2E8EE" stroke="#3A4A5C" strokeWidth="2" strokeDasharray="5 3" {...E("rect#112", [])} />{A("rect#112", [])}
            {' '}
            <text x="628" y="476" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#113", [])}>
              {T("ACP(대체 CP)", "ACP(대체 CP)", [])}
            </text>{A("text#113", [])}
            {' '}
            <path d="M700 368 l-11 20 h22 z" fill="#E2E8EE" stroke="#3A4A5C" strokeWidth="2" {...E("path#114", [])} />{A("path#114", [])}
            {' '}
            <path d="M688 360 a14 14 0 0 1 24 0 M682 352 a24 24 0 0 1 36 0" fill="none" stroke="#3A4A5C" strokeWidth="1.8" {...E("path#115", [])} />{A("path#115", [])}
            {' '}
            <text x="654" y="408" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#116", [])}>
              {T("통신 중계", "통신 중계", [])}
            </text>{A("text#116", [])}
            {' '}
            <path d="M558 454 C440 430 330 400 240 352" stroke="#3A4A5C" strokeWidth="2.5" strokeDasharray="3 5" fill="none" {...E("path#117", [])} />{A("path#117", [])}
            {' '}
            <text x="360" y="420" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#118", [])}>
              {T("지휘통신 축선", "지휘통신 축선", [])}
            </text>{A("text#118", [])}
          </g>{A("g#111", [])}
        </svg>{A("svg:방어작전 지역 지도와 겹쳐진 레이어", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
DefMap.defaultProps = defaultProps;
