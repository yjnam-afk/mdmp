// GENERATED from AtkMap.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';


export const helmetCss = "body{margin:0}";
export const defaultProps = {"showEnemy":true,"showFriendly":true,"showFire":true,"showObstacle":true,"showIntel":false,"showSustain":false,"showC2":false,"active":"all"};
export const preview = {"width":760,"height":560};

export default class AtkMap extends DCLogic {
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
        <svg width="100%" height="100%" viewBox="0 0 760 640" preserveAspectRatio="xMidYMid slice" role="img" aria-label="공격작전 지역 지도와 겹쳐진 레이어" style={{ position: "absolute", left: "0", top: "0", display: "block", fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif" }} {...E("svg:공격작전 지역 지도와 겹쳐진 레이어", [])}>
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
            <clipPath id="mineClip" {...E("clipPath#11", [])}>
              <rect x="300" y="285" width="150" height="34" {...E("rect#12", [])} />{A("rect#12", [])}
            </clipPath>{A("clipPath#11", [])}
          </defs>{A("defs#2", [])}
          {' '}
          <rect width="760" height="640" fill="#E4E8DA" {...E("rect#13", [])} />{A("rect#13", [])}
          {' '}
          <g stroke="#CDD3C4" strokeWidth="1" {...E("g#14", [])}>
            <path d="M95 0 V640 M190 0 V640 M285 0 V640 M380 0 V640 M475 0 V640 M570 0 V640 M665 0 V640 M0 128 H760 M0 256 H760 M0 384 H760 M0 512 H760" {...E("path#15", [])} />{A("path#15", [])}
          </g>{A("g#14", [])}
          {' '}
          <g fill="none" stroke="#BCC4AA" strokeWidth="1.5" {...E("g#16", [])}>
            <ellipse cx="420" cy="170" rx="150" ry="90" {...E("ellipse#17", [])} />{A("ellipse#17", [])}
            {' '}
            <ellipse cx="420" cy="170" rx="88" ry="50" {...E("ellipse#18", [])} />{A("ellipse#18", [])}
            {' '}
            <path d="M30 500 C150 450 250 490 340 455 S560 400 740 420" {...E("path#19", [])} />{A("path#19", [])}
            {' '}
            <path d="M30 270 C130 240 210 262 270 240" {...E("path#20", [])} />{A("path#20", [])}
          </g>{A("g#16", [])}
          {' '}
          <path d="M0 440 C150 415 230 480 380 455 S600 400 760 425" fill="none" stroke="#9FB9CB" strokeWidth="12" {...E("path#21", [])} />{A("path#21", [])}
          {' '}
          <path d="M0 540 C200 505 420 525 760 490" fill="none" stroke="#BFB49A" strokeWidth="3" strokeDasharray="14 4" {...E("path#22", [])} />{A("path#22", [])}
          {' '}
          <path d="M20 350 H740" stroke="#1A211D" strokeWidth="2" strokeDasharray="12 6" {...E("path#23", [])} />{A("path#23", [])}
          {' '}
          <text x="26" y="342" fontSize="13" fontWeight="600" fill="#1A211D" {...E("text#24", [])}>
            {T("PL 1", "PL 1", [])}
          </text>{A("text#24", [])}
          {' '}
          <path d="M20 565 H740" stroke="#1A211D" strokeWidth="2.5" strokeDasharray="12 6" {...E("path#25", [])} />{A("path#25", [])}
          {' '}
          <text x="26" y="557" fontSize="13" fontWeight="600" fill="#1A211D" {...E("text#26", [])}>
            {T("LD · 공격개시선", "LD · 공격개시선", [])}
          </text>{A("text#26", [])}
          {' '}
          <text x="12" y="22" fontSize="11" fill="#59625C" {...E("text#27", [])}>
            {T("[도엽명 A · 공격 지역] · 1:25,000", "[도엽명 A · 공격 지역] · 1:25,000", [])}
          </text>{A("text#27", [])}
          {' '}
          <g style={css(v.styleObstacle)} {...E("g#28", [])}>
            <rect x="300" y="285" width="150" height="34" fill="#F2E8D8" stroke="#5B3A1E" strokeWidth="2" {...E("rect#29", [])} />{A("rect#29", [])}
            {' '}
            <g clipPath="url(#mineClip)" stroke="#5B3A1E" strokeWidth="1.5" {...E("g#30", [])}>
              <path d="M290 319 L324 285 M310 319 L344 285 M330 319 L364 285 M350 319 L384 285 M370 319 L404 285 M390 319 L424 285 M410 319 L444 285 M430 319 L464 285 M450 319 L484 285" {...E("path#31", [])} />{A("path#31", [])}
            </g>{A("g#30", [])}
            {' '}
            <text x="304" y="278" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#32", [])}>
              {T("지뢰지대 (적)", "지뢰지대 (적)", [])}
            </text>{A("text#32", [])}
            {' '}
            <path d="M490 300 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10 l10 -10 l10 10" fill="none" stroke="#5B3A1E" strokeWidth="2.5" {...E("path#33", [])} />{A("path#33", [])}
            {' '}
            <text x="496" y="322" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#34", [])}>
              {T("대전차호", "대전차호", [])}
            </text>{A("text#34", [])}
            {' '}
            <path d="M150 336 q10 -12 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#5B3A1E" strokeWidth="2" {...E("path#35", [])} />{A("path#35", [])}
            {' '}
            <text x="150" y="364" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#36", [])}>
              {T("철조망", "철조망", [])}
            </text>{A("text#36", [])}
            {' '}
            <rect x="404" y="294" width="34" height="16" fill="#FFFFFF" stroke="#5B3A1E" strokeWidth="2" strokeDasharray="4 3" {...E("rect#37", [])} />{A("rect#37", [])}
            {' '}
            <text x="446" y="344" fontSize="12" fontWeight="700" fill="#5B3A1E" {...E("text#38", [])}>
              {T("개척 B1", "개척 B1", [])}
            </text>{A("text#38", [])}
          </g>{A("g#28", [])}
          {' '}
          <g style={css(v.styleFire)} {...E("g#39", [])}>
            <path d="M20 80 H740" stroke="#B8560F" strokeWidth="2" strokeDasharray="3 6" {...E("path#40", [])} />{A("path#40", [])}
            {' '}
            <text x="26" y="72" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#41", [])}>
              {T("사격지원협조선 (FSCL)", "사격지원협조선 (FSCL)", [])}
            </text>{A("text#41", [])}
            {' '}
            <ellipse cx="420" cy="170" rx="132" ry="78" fill="none" stroke="#B8560F" strokeWidth="2" strokeDasharray="8 5" {...E("ellipse#42", [])} />{A("ellipse#42", [])}
            {' '}
            <g fill="#FFFFFF" fillOpacity="0.7" stroke="#B8560F" strokeWidth="2" {...E("g#43", [])}>
              <circle cx="420" cy="170" r="14" {...E("circle#44", [])} />{A("circle#44", [])}
              {' '}
              <circle cx="330" cy="262" r="14" {...E("circle#45", [])} />{A("circle#45", [])}
              {' '}
              <circle cx="540" cy="270" r="14" {...E("circle#46", [])} />{A("circle#46", [])}
            </g>{A("g#43", [])}
            {' '}
            <path d="M405 170 H435 M420 155 V185 M315 262 H345 M330 247 V277 M525 270 H555 M540 255 V285" stroke="#B8560F" strokeWidth="1.5" {...E("path#47", [])} />{A("path#47", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#B8560F" {...E("g#48", [])}>
              <text x="438" y="152" {...E("text#49", [])}>
                {T("AB1001", "AB1001", [])}
              </text>{A("text#49", [])}
              {' '}
              <text x="270" y="244" {...E("text#50", [])}>
                {T("AB1002", "AB1002", [])}
              </text>{A("text#50", [])}
              {' '}
              <text x="558" y="262" {...E("text#51", [])}>
                {T("AB1003", "AB1003", [])}
              </text>{A("text#51", [])}
            </g>{A("g#48", [])}
            {' '}
            <rect x="610" y="500" width="44" height="28" fill="#FBE9D6" stroke="#B8560F" strokeWidth="2" {...E("rect#52", [])} />{A("rect#52", [])}
            {' '}
            <circle cx="632" cy="514" r="4" fill="#B8560F" {...E("circle#53", [])} />{A("circle#53", [])}
            {' '}
            <text x="604" y="548" fontSize="12" fontWeight="700" fill="#B8560F" {...E("text#54", [])}>
              {T("포병 진지", "포병 진지", [])}
            </text>{A("text#54", [])}
          </g>{A("g#39", [])}
          {' '}
          <g style={css(v.styleEnemy)} {...E("g#55", [])}>
            <path d="M280 215 C320 112 520 112 560 215" fill="none" stroke="#B3261E" strokeWidth="3" strokeDasharray="9 5" {...E("path#56", [])} />{A("path#56", [])}
            {' '}
            <text x="500" y="112" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#57", [])}>
              {T("적 방어선", "적 방어선", [])}
            </text>{A("text#57", [])}
            {' '}
            <polygon points="420,146 444,170 420,194 396,170" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2.5" {...E("polygon#58", [])} />{A("polygon#58", [])}
            {' '}
            <path d="M410 160 L430 180 M430 160 L410 180" stroke="#B3261E" strokeWidth="1.5" {...E("path#59", [])} />{A("path#59", [])}
            {' '}
            <text x="452" y="196" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#60", [])}>
              {T("적 [ ]중대", "적 [ ]중대", [])}
            </text>{A("text#60", [])}
            {' '}
            <polygon points="620,232 640,252 620,272 600,252" fill="#F6D5D1" stroke="#B3261E" strokeWidth="2" {...E("polygon#61", [])} />{A("polygon#61", [])}
            {' '}
            <text x="580" y="292" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#62", [])}>
              {T("적 예비", "적 예비", [])}
            </text>{A("text#62", [])}
            {' '}
            <path d="M600 262 L490 322" stroke="#B3261E" strokeWidth="3" strokeDasharray="9 5" fill="none" markerEnd="url(#mkRed)" {...E("path#63", [])} />{A("path#63", [])}
            {' '}
            <text x="520" y="250" fontSize="12" fontWeight="700" fill="#8C1D17" {...E("text#64", [])}>
              {T("예상 역습", "예상 역습", [])}
            </text>{A("text#64", [])}
          </g>{A("g#55", [])}
          {' '}
          <g style={css(v.styleFriendly)} {...E("g#65", [])}>
            <ellipse cx="420" cy="170" rx="118" ry="66" fill="none" stroke="#1F5FA8" strokeWidth="2.5" {...E("ellipse#66", [])} />{A("ellipse#66", [])}
            {' '}
            <text x="300" y="118" fontSize="14" fontWeight="700" fill="#174A85" {...E("text#67", [])}>
              {T("목표 1", "목표 1", [])}
            </text>{A("text#67", [])}
            {' '}
            <path d="M420 555 L420 240" stroke="#1F5FA8" strokeWidth="8" fill="none" markerEnd="url(#mkBlue)" {...E("path#68", [])} />{A("path#68", [])}
            {' '}
            <path d="M250 555 C250 430 300 330 335 226" stroke="#1F5FA8" strokeWidth="3" fill="none" markerEnd="url(#mkBlue)" {...E("path#69", [])} />{A("path#69", [])}
            {' '}
            <g fill="#DCE7F5" stroke="#1F5FA8" strokeWidth="1.8" {...E("g#70", [])}>
              <rect x="232" y="585" width="38" height="26" {...E("rect#71", [])} />{A("rect#71", [])}
              {' '}
              <rect x="401" y="585" width="38" height="26" {...E("rect#72", [])} />{A("rect#72", [])}
              {' '}
              <rect x="570" y="585" width="38" height="26" {...E("rect#73", [])} />{A("rect#73", [])}
            </g>{A("g#70", [])}
            {' '}
            <path d="M232 585 L270 611 M270 585 L232 611 M401 585 L439 611 M439 585 L401 611 M570 585 L608 611 M608 585 L570 611" stroke="#1F5FA8" strokeWidth="1.5" {...E("path#74", [])} />{A("path#74", [])}
            {' '}
            <g fontSize="12" fontWeight="700" fill="#174A85" textAnchor="middle" {...E("g#75", [])}>
              <text x="251" y="630" {...E("text#76", [])}>
                {T("1중대 (조공)", "1중대 (조공)", [])}
              </text>{A("text#76", [])}
              {' '}
              <text x="420" y="630" {...E("text#77", [])}>
                {T("2중대 (주공)", "2중대 (주공)", [])}
              </text>{A("text#77", [])}
              {' '}
              <text x="589" y="630" {...E("text#78", [])}>
                {T("3중대 (예비)", "3중대 (예비)", [])}
              </text>{A("text#78", [])}
            </g>{A("g#75", [])}
          </g>{A("g#65", [])}
          {' '}
          <g style={css(v.styleIntel)} {...E("g#79", [])}>
            <polygon points="200,298 215,326 185,326" fill="#E6DAF2" stroke="#5B3A8C" strokeWidth="2" {...E("polygon#80", [])} />{A("polygon#80", [])}
            {' '}
            <text x="224" y="318" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#81", [])}>
              {T("OP 1", "OP 1", [])}
            </text>{A("text#81", [])}
            {' '}
            <circle cx="565" cy="205" r="30" fill="none" stroke="#5B3A8C" strokeWidth="2.5" strokeDasharray="6 4" {...E("circle#82", [])} />{A("circle#82", [])}
            {' '}
            <text x="536" y="252" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#83", [])}>
              {T("NAI 1", "NAI 1", [])}
            </text>{A("text#83", [])}
            {' '}
            <path d="M250 545 C225 460 205 395 205 335" stroke="#5B3A8C" strokeWidth="3" strokeDasharray="8 5" fill="none" markerEnd="url(#mkPurple)" {...E("path#84", [])} />{A("path#84", [])}
            {' '}
            <text x="118" y="450" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#85", [])}>
              {T("정찰 경로", "정찰 경로", [])}
            </text>{A("text#85", [])}
            {' '}
            <ellipse cx="420" cy="190" rx="200" ry="120" fill="none" stroke="#5B3A8C" strokeWidth="1.5" strokeDasharray="3 6" {...E("ellipse#86", [])} />{A("ellipse#86", [])}
            {' '}
            <text x="238" y="86" fontSize="12" fontWeight="700" fill="#4A2E78" {...E("text#87", [])}>
              {T("감시 구역", "감시 구역", [])}
            </text>{A("text#87", [])}
          </g>{A("g#79", [])}
          {' '}
          <g style={css(v.styleSustain)} {...E("g#88", [])}>
            <rect x="80" y="586" width="42" height="26" fill="#DDEBDD" stroke="#2E6B3A" strokeWidth="2" {...E("rect#89", [])} />{A("rect#89", [])}
            {' '}
            <path d="M86 599 H116 M101 590 V608" stroke="#2E6B3A" strokeWidth="1.8" {...E("path#90", [])} />{A("path#90", [])}
            {' '}
            <text x="78" y="632" fontSize="12" fontWeight="700" fill="#245530" {...E("text#91", [])}>
              {T("ASP", "ASP", [])}
            </text>{A("text#91", [])}
            {' '}
            <path d="M101 584 V430 C101 405 135 385 165 362" stroke="#2E6B3A" strokeWidth="5" strokeDasharray="12 5" fill="none" markerEnd="url(#mkGreen)" {...E("path#92", [])} />{A("path#92", [])}
            {' '}
            <text x="36" y="500" fontSize="12" fontWeight="700" fill="#245530" {...E("text#93", [])}>
              {T("MSR", "MSR", [])}
            </text>{A("text#93", [])}
            {' '}
            <rect x="660" y="586" width="42" height="26" fill="#FFFFFF" stroke="#2E6B3A" strokeWidth="2" {...E("rect#94", [])} />{A("rect#94", [])}
            {' '}
            <path d="M681 591 V607 M673 599 H689" stroke="#B3261E" strokeWidth="3" {...E("path#95", [])} />{A("path#95", [])}
            {' '}
            <text x="648" y="632" fontSize="12" fontWeight="700" fill="#245530" {...E("text#96", [])}>
              {T("구급소", "구급소", [])}
            </text>{A("text#96", [])}
          </g>{A("g#88", [])}
          {' '}
          <g style={css(v.styleC2)} {...E("g#97", [])}>
            <rect x="316" y="478" width="46" height="28" fill="#E2E8EE" stroke="#3A4A5C" strokeWidth="2" {...E("rect#98", [])} />{A("rect#98", [])}
            {' '}
            <path d="M316 478 V464" stroke="#3A4A5C" strokeWidth="2" {...E("path#99", [])} />{A("path#99", [])}
            {' '}
            <text x="300" y="524" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#100", [])}>
              {T("대대 CP", "대대 CP", [])}
            </text>{A("text#100", [])}
            {' '}
            <rect x="570" y="478" width="46" height="28" fill="#E2E8EE" stroke="#3A4A5C" strokeWidth="2" strokeDasharray="5 3" {...E("rect#101", [])} />{A("rect#101", [])}
            {' '}
            <text x="548" y="524" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#102", [])}>
              {T("TAC CP", "TAC CP", [])}
            </text>{A("text#102", [])}
            {' '}
            <path d="M692 388 l-11 20 h22 z" fill="#E2E8EE" stroke="#3A4A5C" strokeWidth="2" {...E("path#103", [])} />{A("path#103", [])}
            {' '}
            <path d="M680 380 a14 14 0 0 1 24 0 M674 372 a24 24 0 0 1 36 0" fill="none" stroke="#3A4A5C" strokeWidth="1.8" {...E("path#104", [])} />{A("path#104", [])}
            {' '}
            <text x="648" y="428" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#105", [])}>
              {T("통신 중계", "통신 중계", [])}
            </text>{A("text#105", [])}
            {' '}
            <path d="M362 492 H570" stroke="#3A4A5C" strokeWidth="2.5" strokeDasharray="3 5" fill="none" {...E("path#106", [])} />{A("path#106", [])}
            {' '}
            <text x="410" y="486" fontSize="12" fontWeight="700" fill="#2B3947" {...E("text#107", [])}>
              {T("지휘통신 축선", "지휘통신 축선", [])}
            </text>{A("text#107", [])}
          </g>{A("g#97", [])}
        </svg>{A("svg:공격작전 지역 지도와 겹쳐진 레이어", [])}
      </div>{A("div#1", [])}
      </>
    );
  }
}
AtkMap.defaultProps = defaultProps;
