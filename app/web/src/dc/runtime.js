// Runtime for screens converted from the prototype "dc" format (tools/dc2jsx.cjs).
// DCLogic is the base class the prototypes' Component classes extend: it is a plain React class component
// (this.props / this.state / this.setState), rendering the values returned by renderVals().
import { Component, createElement } from 'react';

export class DCLogic extends Component {
  constructor(props) {
    super(props);
    this.state = {};
  }
  renderVals() { return {}; }
}

// no wiring for an element (v.$el absent or returning nothing)
export const NOEL = () => undefined;

// A CSS declaration string (e.g. 'display: none; opacity: 0.3', as the map screens compute) → React style object.
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
export function css(str) {
  if (!str || typeof str !== 'string') return str || undefined;
  const out = {};
  for (const d of str.split(';')) {
    const i = d.indexOf(':');
    if (i < 0) continue;
    const k = d.slice(0, i).trim();
    if (k) out[k.startsWith('--') ? k : camel(k)] = d.slice(i + 1).trim();
  }
  return out;
}

// <dc-import hint-size="w,h"> is only a design-canvas hint: the imported screen renders in place (maps fill their parent).
export function hintBox(Comp, displayName) {
  function Imported({ hintSize, ...props }) { return createElement(Comp, props); }
  Imported.displayName = displayName || Comp.displayName || Comp.name;
  return Imported;
}
