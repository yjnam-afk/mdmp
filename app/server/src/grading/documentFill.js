// Copy existing document values into empty fields. No inference or model requests.
import { briefOf } from '../hq/bundle.js';

const object = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const text = (v) => typeof v === 'string' ? v.trim() : '';
const blank = (v) => v == null || (typeof v === 'string' && !v.trim())
  || (Array.isArray(v) && !v.length);

export function fillDocumentFields(current, brief = {}, bundle = {}, enemyInfo = '') {
  const steps = structuredClone(object(current));
  const source = { ...briefOf(object(bundle)), ...object(brief) };
  const unit = text(source.oursUnit);
  const units = Array.isArray(source.units) ? source.units : [];
  const ours = unit ? text(source.ours) || text(units.find(u => u?.unit === unit)?.text) : '';
  let filled = 0;
  const put = (section, field, value) => {
    if (blank(value) || !blank(steps[section]?.[field])) return;
    steps[section] = { ...object(steps[section]), [field]: value };
    filled++;
  };
  put('msn', 'who', unit);
  if (ours) {
    put('msn', 'tasks', [{ kind: '명시', text: ours, essential: false, purpose: '', src: ours }]);
    put('rcv', 'wnoMission', ours);
  }
  // A saved editor document remains authoritative; never replace it with field values.
  if (!steps.ord?.doc) {
    put('ord', 'sitEnemy', text(source.enemy) || text(enemyInfo));
    put('ord', 'sitOwn', text(source.friendly));
    put('ord', 'coord', text(source.coord));
  }
  return { steps, filled };
}
