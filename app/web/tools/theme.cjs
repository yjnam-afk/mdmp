// 임시 색감 · 선 처리 (2026-11-11) — 정식 디자인을 입히기 전까지 쓰는 팔레트.
// 시안(국방색 계열)의 색을 밝기는 그대로 두고 계열만 바꾼다: 회색 → 차가운 회색, 올리브(강조) → 파랑,
// 초록(완료 · 우수) → 초록, 빨강 · 주황은 같은 계열의 새 색. 밝기가 같으므로 글자 · 배경 대비가 유지된다.
// 테두리는 한 단계 옅게, 모서리는 한 단계 둥글게 (6→8 · 8→10 · 10→12 · 12→16).
//
// 쓰는 곳: tools/dc2jsx.cjs 가 변환할 때 적용한다. 이미 있던 화면 코드(src/screens · src/pages · App.jsx · styles.css)에는
// 2026-11-11 에 한 번 적용해 두었다 — 모서리(rounder)는 두 번 적용하면 또 커지므로 다시 돌리지 않는다.
// 건드리지 않는 것: SVG 도형의 fill · stroke (지도 스케치 · 작전 도식 · 부대부호), 지도 · 문서 편집기(src/geo · src/map ·
// src/opord), 갈색 · 베이지(지형 · 장애물), 보라 · 청록(구분 색), 순수 흑백.
'use strict';

const SCALES = {
  grey: ['#FFFFFF', '#F9FAFB', '#F2F4F6', '#E5E8EB', '#D1D6DB', '#B0B8C1', '#8B95A1', '#6B7684', '#4E5968', '#333D4B', '#191F28'],
  blue: ['#E8F3FF', '#C9E2FF', '#90C2FF', '#64A8FF', '#4593FC', '#3182F6', '#2272EB', '#1B64DA', '#1957C2', '#194AA6', '#12306E'],
  green: ['#F0FAF6', '#DFF5EA', '#AEEFD5', '#76E4B8', '#3FD599', '#15C47E', '#03B26C', '#02A262', '#029359', '#028450', '#027648', '#025A37'],
  red: ['#FFEEEE', '#FFD4D6', '#FEAFB4', '#FB8890', '#F66570', '#F04452', '#E42939', '#D22030', '#BC1B2A', '#A51926', '#8A1420'],
  orange: ['#FFF3E0', '#FFE0B0', '#FFCD80', '#FFBD51', '#FFA927', '#FE9800', '#FB8800', '#F57800', '#ED6700', '#E45600', '#C24700', '#9A3B00', '#7A2E00']
};

// 역할이 정해진 색 (밝기만으로 고르면 시안과 느낌이 달라지는 것)
const OVERRIDE = {
  '#4A6B2F': '#3182F6', // 주 강조 · 주요 단추 · 선택 · 완료 점
  '#3E5A27': '#2272EB', // 링크
  '#3A5525': '#1B64DA',
  '#F1F5EC': '#E8F3FF', // 선택된 항목 바탕
  '#2A3F1A': '#027648', // 완료 · 우수 글자
  '#DCE7D0': '#DFF5EA', // 완료 · 우수 칩 바탕
  '#8DB86B': '#15C47E', // 저장됨 · 연결됨 점
  '#1F2A24': '#191F28', // 머리줄 · 어두운 배지
  '#1A211D': '#191F28', // 본문 글자
  '#C2C9BF': '#D1D6DB', // 입력칸 테두리
  '#D3D8D0': '#E5E8EB', // 구분선 · 카드 테두리
  '#DADFD6': '#F2F4F6', // 화면 바탕
  '#E2E6DF': '#F2F4F6', // 중립 칩 바탕
  '#E9C46A': '#FFBD51', // 진행 중 단계 · 저장 중
  '#7A4700': '#C24700', // 진행 중 · 보완 글자
  '#9A5B00': '#E45600'
};

// 지형 · 장애물 · 문서 종이색 — 의미가 있는 색이라 그대로
const KEEP = new Set(['#5B3A1E', '#4A2E15', '#F2E8D8', '#EADFCF', '#F7E3CF', '#BFB49A', '#E8E2D2', '#E4D9B5', '#9A8F78', '#8A6D1F', '#000000', '#FFFFFF']);

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
function lightness([r, g, b]) { // CIE L*
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}
function hueSat([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return { h: 0, s: 0, c: 0 };
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const l = (mx + mn) / 510;
  return { h, s: d / 255 / (1 - Math.abs(2 * l - 1) || 1), c: d };
}
const nearest = (scale, L) => scale.reduce((best, c) => (Math.abs(lightness(rgbOf(c)) - L) < Math.abs(lightness(rgbOf(best)) - L) ? c : best));

function family(rgb) {
  const { h, s, c } = hueSat(rgb);
  if (c < 16) return 'grey';
  if (h >= 255 && h < 340) return null; // 보라 — 구분 색
  if (h >= 175 && h < 195) return null; // 청록 — 구분 색
  if (h >= 195 && h < 255) return s < 0.3 ? 'grey' : 'blue'; // 남색 띤 회색은 회색
  if (h < 18 || h >= 340) return 'red';
  if (h < 55) return 'orange';
  if (h < 100) return 'blue'; // 올리브 = 시안의 강조색
  return 'green';
}

const memo = new Map();
/** '#RRGGBB' → 새 색 ('#RRGGBB', 대문자). 바꾸지 않는 색은 그대로. */
function mapColor(hex) {
  const k = hex.toUpperCase();
  if (memo.has(k)) return memo.get(k);
  let out = k;
  if (OVERRIDE[k]) out = OVERRIDE[k];
  else if (!KEEP.has(k)) {
    const rgb = rgbOf(k), f = family(rgb);
    if (f) out = nearest(SCALES[f], lightness(rgb));
  }
  memo.set(k, out);
  return out;
}

const keepCase = (src, out) => (src === src.toLowerCase() ? out.toLowerCase() : out);
const SVG_ATTR = /\b(fill|stroke|stopColor|floodColor|lightingColor)=(["'])#[0-9a-fA-F]{6}\2/g;
const RADIUS = { 6: 8, 8: 10, 10: 12, 12: 16 };
const SANS_OLD = /'IBM Plex Sans KR',\s*sans-serif/g;
const SANS_NEW = "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif";

/** 소스 글 전체에 색 · 글꼴을 적용 (여러 번 해도 같은 결과). */
function recolor(src) {
  const held = [];
  let s = src.replace(SVG_ATTR, (m) => { held.push(m); return `\u0000${held.length - 1}\u0000`; });
  s = s.replace(/(a:hover\s*\{\s*color:\s*)#2A3F1A/gi, '$1#1B64DA'); // 링크 hover 는 파랑 (#2A3F1A 의 다른 쓰임은 완료 · 우수 초록)
  s = s.replace(/#[0-9a-fA-F]{6}(?![0-9a-zA-Z_])/g, (m) => keepCase(m, mapColor(m)));
  s = s.replace(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(\s*,\s*[\d.]+)?\s*\)/g, (m, r, g, b, a) => {
    const n = mapColor(hexOf(+r, +g, +b));
    if (n === hexOf(+r, +g, +b)) return m;
    const [nr, ng, nb] = rgbOf(n);
    return a !== undefined ? `rgba(${nr},${ng},${nb}${a.replace(/\s/g, '')})` : `rgb(${nr},${ng},${nb})`;
  });
  s = s.replace(SANS_OLD, SANS_NEW);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => held[+i]);
}

/** 모서리를 한 단계 둥글게 — 같은 글에 한 번만 적용한다 (두 번 하면 또 커진다). */
function rounder(src) {
  return src.replace(/(border(?:Top|Bottom)?(?:Left|Right)?Radius\s*:\s*|border(?:-(?:top|bottom)-(?:left|right))?-radius\s*:\s*)([^,;}\n]+)/g, (m, key, val) =>
    key + val.replace(/(^|[^\d.])(\d+)(px)?(?![\d.%])/g, (t, pre, n, px) => (RADIUS[n] ? pre + RADIUS[n] + (px || '') : t)));
}

// 상단 머리줄 · 단계 바 · 로그인 바탕을 흰색으로 (시안의 흰 탑바). recolor 뒤의 색 기준.
// 어두운 바탕 위의 밝은 글자 · 테두리를 흰 바탕용으로 뒤집는다. 여러 번 해도 같은 결과.
const DARK_TO_LIGHT = [
  // 지금 화면 단추 (금색 바탕) → 연한 파랑
  [/color: (["'])#191F28\1, background: \1#FFBD51\1, border: \1(1px solid )#FFBD51\1/g, 'color: $1#1B64DA$1, background: $1#E8F3FF$1, border: $1$2#E8F3FF$1'],
  [/(background: )(["'])#191F28\2/g, '$1$2#FFFFFF$2'],
  [/1px solid #333D4B/g, '1px solid #E5E8EB'],
  [/1px solid #4E5968/g, '1px solid #D1D6DB'],
  [/(["'])#333D4B\1/g, '$1#E8F3FF$1'], // 어두운 바탕의 선택 · 누름 → 연한 파랑
  [/(?<!background: )(["'])#E5E8EB\1/g, '$1#191F28$1'], // 밝은 글자 → 짙은 글자 (같은 색의 바탕은 그대로)
  [/(?<!background: )(["'])#B0B8C1\1/g, '$1#6B7684$1'] // 흐린 글자 → 회색 (#D1D6DB 는 아래 테두리 결과라 건드리지 않는다)
];
const STANDALONE_BORDER = [/(["'])#4E5968\1/g, '$1#D1D6DB$1']; // 단계 점 테두리 (로그인은 같은 색이 카드 안 글자라 빼고)
const flipDark = (s, rules) => rules.reduce((t, [re, to]) => t.replace(re, to), s);
const addBottomLine = (open) => (/borderBottom/.test(open) || !/background: "#191F28"/.test(open) ? open : open.replace('style={{ ', 'style={{ borderBottom: "1px solid #E5E8EB", '));

/** 변환 화면 하나에 흰 머리줄 적용: <header> 블록, 단계 바(Rail · DefRail) 전체, 로그인 바탕. */
const PAGE_BG = '#F7F8FA'; // 화면 바탕 (시안의 아주 옅은 회색) — 카드 · 칩 · 구분선의 #E5E8EB 와 따로
function lightTop(src0, name) {
  const rules = [...DARK_TO_LIGHT, STANDALONE_BORDER];
  const src = src0.replace(/(style=\{\{ width: "800px"[^}]*background: )"#E5E8EB"/, `$1"${PAGE_BG}"`); // 화면 맨 바깥 틀
  if (name === 'Login') {
    let s = src.replace('background: "#191F28", color: "#E5E8EB"', `background: "${PAGE_BG}", color: "#191F28"`).replace('background: "#F2F4F6", color: "#191F28"', `background: "${PAGE_BG}", color: "#191F28"`).replace(/stroke="#E9C46A"/g, 'stroke="#3182F6"');
    return flipDark(s, DARK_TO_LIGHT);
  }
  if (name === 'Rail' || name === 'DefRail') {
    return flipDark(src.replace(/style=\{\{ [^}]*background: "#191F28"[^}]*\}\}/, addBottomLine), rules); // 바 맨 바깥 틀에 아래 선
  }
  return src.replace(/<header[\s\S]*?<\/header>/g, (block) => flipDark(block.replace(/^<header style=\{\{ [^}]*\}\}/, addBottomLine), rules));
}

module.exports = { SCALES, OVERRIDE, KEEP, mapColor, recolor, rounder, lightTop, DARK_TO_LIGHT, STANDALONE_BORDER, flipDark };
