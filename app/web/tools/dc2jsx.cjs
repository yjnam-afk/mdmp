// Converts the advisors' prototype screens (html/태블릿/*.dc.html, "dc" canvas format) into React class components,
// keeping the markup and the screen logic exactly as written:
//   · markup (<x-dc> body)      → JSX in render(); inline style strings → style objects; {{a.b}} → {v.a.b}
//   · <sc-for list as>          → {list.map((as, as_i) => <Fragment key>…</Fragment>)}
//   · <sc-if value>             → {value ? <>…</> : null}
//   · <dc-import name a-b="…">  → <Name aB={…} hintSize />  resolved through src/screens/registry.js (wired versions)
//   · <script type="text/x-dc"> → the class body, verbatim (DCLogic = React.Component, src/dc/runtime.js)
// Wiring hooks (so the markup is never hand-edited — a wired screen subclasses the generated one and overrides renderVals):
//   · every element ends with {...E(key, loopIdx)} — v.$el(key, loopIdx) may return props that override the prototype's
//     (value / onChange for fields, onClick for buttons, extra props for imported maps …)
//   · every element is followed by {A(key, loopIdx)} — v.$after(key, loopIdx) may render extra content right after it
//     (an expanded panel, a popup …); nothing by default
//   · every static text is {T(key, text, loopIdx)} — v.$t(key, loopIdx) may replace it (e.g. "[훈련 시나리오명]" → real data)
//   keys: "<tag>:<aria-label | placeholder | button/link text | title>" or "<tag>#<n>", repeated keys get "~2", "~3" …;
//   text keys are the text itself (repeats "~2" …). The key list of each screen is written to src/screens/gen/<Name>.keys.txt.
// Output: src/screens/gen/<Name>.jsx — generated, do not edit; screens are wired in src/screens/<Name>.jsx.
// Usage: node tools/dc2jsx.cjs [Name | path/to/Name.dc.html …]   (default: every *.dc.html in html/태블릿 — 자문위원 태블릿 시안)
const fs = require('fs');
const path = require('path');
const { Parser } = require('htmlparser2');
const { recolor, rounder, lightTop } = require('./theme.cjs');

const ROOT = path.resolve(__dirname, '..', '..', '..', 'html', '태블릿');
const OUT = path.resolve(__dirname, '..', 'src', 'screens', 'gen');
fs.mkdirSync(OUT, { recursive: true });

const VOID = new Set(['input', 'br', 'img', 'hr', 'meta', 'link', 'source', 'col', 'area', 'wbr']);
const ATTR = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength', colspan: 'colSpan', rowspan: 'rowSpan', contenteditable: 'contentEditable', autocomplete: 'autoComplete', autofocus: 'autoFocus', spellcheck: 'spellCheck', 'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', inputmode: 'inputMode', enterkeyhint: 'enterKeyHint' };
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const attrName = (n) => ATTR[n] || ATTR[n.toLowerCase()] || (/^(aria|data)-/.test(n) ? n : /^on[a-z]/.test(n) ? 'on' + n[2].toUpperCase() + n.slice(3) : camel(n));
const BIND = /\{\{([\s\S]*?)\}\}/g;
const LITERAL = /^(true|false|null|undefined|-?\d+(\.\d+)?)$/;

function convert(name, dir = ROOT) {
  // 줄바꿈은 LF 로 (Windows 에서 git 이 CRLF 로 내려받은 시안도 같은 결과 — 예전에는 CSS 글자에 \r 이 들어갔다)
  const src = fs.readFileSync(path.join(dir, name + '.dc.html'), 'utf8').replace(/\r\n/g, '\n');
  const start = src.indexOf('<x-dc>', src.indexOf('</head>'));
  const end = src.indexOf('</x-dc>', start);
  const markup = src.slice(start + 6, end);
  const scriptM = src.slice(end).match(/<script type="text\/x-dc"[^>]*data-props='([^']*)'[^>]*>([\s\S]*?)<\/script>/);
  const propsSpec = scriptM ? JSON.parse(scriptM[1]) : {};
  const classSrc = scriptM ? scriptM[2].trim() : 'class Component extends DCLogic { renderVals() { return {}; } }';

  // ── parse the markup into a tree
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const helmet = [];
  let inHelmet = 0;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (tag === 'helmet') { inHelmet++; return; }
      if (inHelmet) { helmet.push({ tag, attrs, text: '' }); if (!VOID.has(tag)) stack.push({ tag, attrs, children: [], helmet: true }); return; }
      const node = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID.has(tag)) stack.push(node);
    },
    ontext(t) {
      const top = stack[stack.length - 1];
      if (top.helmet) { helmet[helmet.length - 1].text += t; return; }
      top.children.push({ text: t });
    },
    onclosetag(tag, implied) {
      if (tag === 'helmet') { inHelmet--; return; }
      if (VOID.has(tag)) return;
      stack.pop();
    }
  }, { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true, decodeEntities: false });
  parser.write(markup);
  parser.end();

  // ── binding expressions: a root identifier that is not a loop variable reads from the render values (v.)
  const exprOf = (raw, scope) => {
    const e = raw.trim();
    if (LITERAL.test(e)) return e;
    const m = e.match(/^([A-Za-z_$][\w$]*)([\s\S]*)$/);
    if (!m) return `(${e})`;
    return scope.has(m[1]) ? e : 'v.' + e;
  };
  const isPureBinding = (s) => { const m = s.trim().match(/^\{\{([\s\S]*?)\}\}$/); return m && !m[1].includes('}}') ? m[1] : null; };
  const tmpl = (s, scope) => '`' + s.replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(BIND, (_, e) => '${' + exprOf(e, scope) + '}') + '`';
  const valueOf = (s, scope) => { const b = isPureBinding(s); if (b !== null) return exprOf(b, scope); return s.includes('{{') ? tmpl(s, scope) : JSON.stringify(decodeEnt(s)); };
  const decodeEnt = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

  // style="a: b; c: {{x}}" → {{ a: 'b', c: v.x }} ; style="{{x}}" (a whole CSS string) → {css(v.x)}
  const styleOf = (s, scope) => {
    const b = isPureBinding(s);
    if (b !== null) return `css(${exprOf(b, scope)})`;
    const decls = [];
    let cur = '', depth = 0, q = null;
    for (const ch of decodeEnt(s)) {
      if (q) { cur += ch; if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ';' && depth === 0) { decls.push(cur); cur = ''; continue; }
      cur += ch;
    }
    decls.push(cur);
    const obj = new Map();
    for (const d of decls) {
      const i = d.indexOf(':');
      if (i < 0) continue;
      const prop = d.slice(0, i).trim();
      const val = d.slice(i + 1).trim();
      if (!prop) continue;
      const key = prop.startsWith('--') ? JSON.stringify(prop) : prop.startsWith('-') ? camel(prop.slice(1)).replace(/^./, (c) => c.toUpperCase()) : camel(prop);
      obj.delete(key);
      obj.set(key, val.includes('{{') ? valueOf(val, scope) : JSON.stringify(val));
    }
    return '{ ' + [...obj].map(([k, v]) => `${k}: ${v}`).join(', ') + ' }';
  };

  const textOf = (t, scope) => {
    let out = '';
    let last = 0;
    t.replace(BIND, (m, e, off) => {
      out += jsxText(t.slice(last, off));
      out += '{' + exprOf(e, scope) + '}';
      last = off + m.length;
      return m;
    });
    return out + jsxText(t.slice(last));
  };
  const jsxText = (s) => s.replace(/[{}<>]/g, (c) => `{'${c}'}`);

  const used = new Set();
  const keyCount = new Map();
  const keyList = [];
  let elN = 0;
  const uniq = (k) => { const n = (keyCount.get(k) || 0) + 1; keyCount.set(k, n); return n === 1 ? k : k + '~' + n; };
  const loopIdx = (scope) => '[' + [...scope].filter((s) => s.endsWith('_i')).join(', ') + ']';
  const staticText = (n) => (n.children || []).every((x) => x.text !== undefined) ? (n.children || []).map((x) => x.text).join('').replace(/\s+/g, ' ').trim() : '';
  const elKey = (node) => {
    const a = node.attrs;
    const lab = a['aria-label'] || a.placeholder || ((node.tag === 'button' || node.tag === 'a') ? staticText(node) : '') || a.title || '';
    const k = uniq(lab && !lab.includes('{{') ? node.tag + ':' + lab.replace(/\s+/g, ' ').trim() : node.tag + '#' + (++elN));
    keyList.push(k);
    return k;
  };
  const emit = (node, scope, ind, hasPrev = false, hasNext = false) => {
    if (node.text !== undefined) {
      // HTML collapses whitespace between siblings to one space (dropped inside flex containers, kept in inline flow);
      // JSX drops it — keep it as {' '} wherever it separates content, so inline text renders as in the prototype
      const t = node.text;
      if (!t.trim()) return hasPrev && hasNext ? `{' '}` : '';
      const tt = t.trim().replace(/\s+/g, ' ');
      let body;
      if (tt.includes('{{')) body = textOf(tt, scope);
      else { const k = uniq(tt); keyList.push('text ' + k); body = '{T(' + JSON.stringify(k) + ', ' + JSON.stringify(decodeEnt(tt)) + ', ' + loopIdx(scope) + ')}'; }
      return (hasPrev && /^\s/.test(t) ? `{' '}` : '') + body + (hasNext && /\s$/.test(t) ? `{' '}` : '');
    }
    const pad = '  '.repeat(ind);
    const kids = (sc, i) => node.children.map((c, k, all) => emit(c, sc, i, k > 0, k < all.length - 1)).filter(Boolean).join('\n' + '  '.repeat(i));
    if (node.tag === 'sc-for') {
      const list = valueOf(node.attrs.list, scope);
      const as = node.attrs.as || 'item';
      const sc = new Set(scope); sc.add(as); sc.add(as + '_i');
      return `{(${list} || []).map((${as}, ${as}_i) => (\n${pad}  <Fragment key={${as}_i}>\n${pad}    ${kids(sc, ind + 2)}\n${pad}  </Fragment>\n${pad}))}`;
    }
    if (node.tag === 'sc-if') {
      return `{${valueOf(node.attrs.value, scope)} ? (\n${pad}  <>\n${pad}    ${kids(scope, ind + 2)}\n${pad}  </>\n${pad}) : null}`;
    }
    if (node.tag === 'dc-import') {
      const comp = node.attrs.name;
      used.add(comp);
      const props = Object.entries(node.attrs).filter(([k]) => k !== 'name' && !k.startsWith('hint-')).map(([k, val]) => `${camel(k)}={${valueOf(val, scope)}}`);
      const hint = node.attrs['hint-size'];
      const size = hint ? hint.split(',').map((x) => x.trim()) : null;
      const ik = elKey(node);
      return `<${comp} ${props.join(' ')}${size ? ` hintSize={${JSON.stringify(size)}}` : ''} {...E(${JSON.stringify(ik)}, ${loopIdx(scope)})} />{A(${JSON.stringify(ik)}, ${loopIdx(scope)})}`;
    }
    const tag = node.tag;
    const attrs = [];
    let textareaValue = null;
    for (const [k, val] of Object.entries(node.attrs)) {
      if (k === 'style') { attrs.push(`style={${styleOf(val, scope)}}`); continue; }
      const n = attrName(k);
      if (val === '' && !/^(value|alt|placeholder|title)$/.test(k)) { attrs.push(n); continue; }
      // uncontrolled form fields keep their prototype value without React warnings
      if ((tag === 'input' || tag === 'select') && k === 'value') { attrs.push(`defaultValue={${valueOf(val, scope)}}`); continue; }
      if (tag === 'input' && k === 'checked') { attrs.push(`defaultChecked={${val === '' ? 'true' : valueOf(val, scope)}}`); continue; }
      attrs.push(val.includes('{{') ? `${n}={${valueOf(val, scope)}}` : `${n}=${JSON.stringify(decodeEnt(val))}`);
    }
    if (tag === 'textarea' && node.children.length) {
      textareaValue = node.children.map((c) => c.text || '').join('');
      node = { ...node, children: [] };
      if (textareaValue.trim()) attrs.push(`defaultValue={${valueOf(textareaValue, scope)}}`);
    }
    const ek = elKey(node);
    attrs.push(`{...E(${JSON.stringify(ek)}, ${loopIdx(scope)})}`);
    const after = `{A(${JSON.stringify(ek)}, ${loopIdx(scope)})}`;
    const open = `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}`;
    if (VOID.has(tag) || !node.children.some((c) => c.text === undefined || c.text.trim())) {
      // keep meaningful single spaces between inline children; empty → self-closing
      if (!node.children.length || node.children.every((c) => c.text !== undefined && !c.text.trim())) return open + ' />' + after;
    }
    return `${open}>\n${pad}  ${kids(scope, ind + 1)}\n${pad}</${tag}>${after}`;
  };

  const body = root.children.map((c) => emit(c, new Set(), 3)).filter(Boolean).join('\n      ');
  // imported screens resolve through the registry, so a wired version (src/screens/<Name>.jsx) replaces the generated one
  const imports = used.size ? `import { ${[...used].join(', ')} } from '../registry.jsx';` : '';
  const head = helmet.filter((h) => h.tag === 'style').map((h) => h.text.trim()).filter(Boolean);
  const defaults = Object.fromEntries(Object.entries(propsSpec).filter(([k, s]) => !k.startsWith('$') && s && 'default' in s).map(([k, s]) => [k, s.default]));
  const preview = propsSpec.$preview || null;

  const out = `// GENERATED from ${name}.dc.html by tools/dc2jsx.cjs — do not edit (regenerate instead).
/* eslint-disable */
import { Fragment } from 'react';
import { DCLogic, css, NOEL } from '../../dc/runtime.js';
${imports}

export const helmetCss = ${JSON.stringify(head.join('\n'))};
export const defaultProps = ${JSON.stringify(defaults)};
export const preview = ${JSON.stringify(preview)};

${classSrc.replace(/^class Component extends DCLogic/, `export default class ${name} extends DCLogic`).replace(/\n\}\s*$/, '')}
  render() {
    const v = this.renderVals() || {};
    const E = v.$el || NOEL;
    const A = v.$after || NOEL;
    const T = v.$t ? (k, d, i) => { const r = v.$t(k, i); return r === undefined ? d : r; } : (k, d) => d;
    return (
      <>
      ${body}
      </>
    );
  }
}
${name}.defaultProps = defaultProps;
`;
  fs.writeFileSync(path.join(OUT, name + '.jsx'), lightTop(rounder(recolor(out)), name)); // 임시 색감 · 선 처리 · 흰 머리줄 (tools/theme.cjs)
  fs.writeFileSync(path.join(OUT, name + '.keys.txt'), keyList.join('\n') + '\n');
  return { name, imports: [...used], bytes: out.length };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(ROOT).filter((f) => f.endsWith('.dc.html')).map((f) => f.replace(/\.dc\.html$/, ''));
for (const a of names) {
  const n = a.endsWith('.dc.html') ? path.basename(a, '.dc.html') : a;
  try { const r = convert(n, a.endsWith('.dc.html') ? path.dirname(path.resolve(a)) : ROOT); console.log('ok  ', r.name.padEnd(16), r.bytes, r.imports.join(',')); }
  catch (e) { console.log('FAIL', n, e.message); process.exitCode = 1; }
}
