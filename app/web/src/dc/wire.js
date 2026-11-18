// Wiring a generated prototype screen to real data without touching its markup.
//   wire(Gen, (self, v) => ({ …overrides of the render values, $el, $t }))
// self = the component: self.context = the screen context (src/data/ctx.js: task, sub, store, nav, …), self.state /
// self.setState as in the prototype. The returned object is merged over the prototype's own renderVals() result.
import { ScreenCtx } from '../data/ctx.js';

export function wire(Gen, fn, init) {
  class Wired extends Gen {
    constructor(props, context) {
      super(props, context);
      this.context = context; // the prototype constructors call super(props) only — keep the context for init
      if (init) this.state = { ...this.state, ...init(this, props, context) };
    }
    renderVals() {
      const base = super.renderVals() || {};
      const over = fn(this, base) || {};
      return { ...base, ...over };
    }
  }
  Wired.contextType = ScreenCtx;
  Wired.displayName = 'Wired' + (Gen.displayName || Gen.name);
  Wired.defaultProps = Gen.defaultProps;
  return Wired;
}

// element props for a text field bound to a value: <input> / <textarea> (controlled, prototype placeholder kept)
// 글 칸 (textarea) 은 내용만큼 늘어난다 — 칸 크기로는 답 (AI 가 채운 모범답안 · 긴 답안) 이 다 안 보였다 (사용자 2026-11-12).
//   줄어들지는 않는다 (칸이 흔들리지 않게) · 600px 넘으면 스크롤
const grow = (el) => {
  if (!el || el.tagName !== 'TEXTAREA') return;
  if (el.scrollHeight > el.clientHeight + 1) { el.style.height = Math.min(el.scrollHeight + 2, 600) + 'px'; el.style.overflowY = el.scrollHeight > 600 ? 'auto' : 'hidden'; }
};
export const field = (value, onChange, ro) => ({
  value: value ?? '',
  defaultValue: undefined,
  readOnly: !!ro,
  ref: (el) => { if (el) requestAnimationFrame(() => grow(el)); },
  onInput: (e) => grow(e.target),
  onChange: (e) => { if (!ro) onChange(e.target.value); }
});
// $el from a plain map of key → props (functions get the loop index array)
export const els = (map) => (key, idx) => { const x = map[key]; return typeof x === 'function' ? x(idx || []) : x; };
// $t from a plain map of text key → replacement (functions get the loop index array)
// 시안의 영어 원어 병기 (「작전의 틀 Operational Framework」 「임무진술 (Mission Statement)」 …) 는 모든 단계 화면에서 뺀다 —
//   화면이 따로 바꾼 문구가 있으면 그것이 먼저 (사용자 2026-11-18 「작전의 틀, 작전개념에 왜 영어가 있냐」). FEBA · FSCL · CCIR · EEFI 같은 군 약어는 그대로
const NO_EN = {
  '(Assess relative combat power · 방책 공통)': '방책 공통', '(COA sketch · 모든 전투수행기능)': '모든 전투수행기능',
  'Operational Framework': '', 'COA Development': '', 'COA Analysis': '', 'COA Comparison &amp; Approval': '', 'Orders Production, Dissemination': '', 'Receipt of Mission': '',
  'Initial CCIRs and EEFIs': '', "Initial Commander's Intent": '', "Revised Commander's Planning Guidance": '',
  '문제규정 (Problem Statement)': '문제규정', '임무진술 (Mission Statement)': '임무진술', '주요 활용자료 (Key Inputs)': '주요 활용자료', '주요과업 (Key Tasks)': '주요과업', '총계 (Total)': '총계'
};
export const texts = (map) => (key, idx) => { const x = key in map ? map[key] : NO_EN[key]; return typeof x === 'function' ? x(idx || []) : x; };
