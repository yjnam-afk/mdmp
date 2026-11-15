// Operation maps (AtkMap / DefMap) — the map box of every prototype screen. Inside a task the box shows the geo map
// (the overlay editor ported from ../참고/app, read-only): 상급부대 투명도 of the task (the shown sheets) at the bottom,
// then the 도/서식 a screen passes, then extra layers on top:
//   <AtkMap data={layerData(sub.overlays, coa)} showFriendly … active extra={[{key, label, shapes, layers, tint}]} still />
//   · data   — the latest saved 도/서식 per layer ({shapes, layers} geo docs); layers follow the prototype's show* /
//              active props (active → others 0.3)
//   · extra  — more geo overlays on top (교관 주석 …) · still → a static image (thumbnails) · lite → a plain movable map
//     (small boxes, no editor frame) · hq={false} → no 상급부대 투명도
//   · task   — for pages outside a screen context (평가 결과 · 학습자료); a screen's own task otherwise
//   · geoEdit — the editable editor instead (map/GeoEditHost.jsx props: value, reference, tool, item … handleRef)
// Outside a task (/p/<Name>, the bare prototypes) the prototype's drawn map renders unchanged.
import { lazy, Suspense, useContext, useState } from 'react';
import { register } from './registry.jsx';
import GenAtkMap from './gen/AtkMap.jsx';
import GenDefMap from './gen/DefMap.jsx';
import { ScreenCtx } from '../data/ctx.js';
import { hqBundle } from '../data/hq.js';
import { GeoEditorMap, GeoMap, hqOverlays } from '../map/geo.jsx';
import { LAYER_COLOR, TAB_NAME } from '../map/layers.js';
import { MAP_LAYERS } from '../../../shared/mdmp.js';

const GeoEditHost = lazy(() => import('../map/GeoEditHost.jsx'));
const DEFAULT_ON = { enemy: true, friendly: true, fire: true, obstacle: true, intel: false, sustain: false, c2: false };
const PROP = { enemy: 'showEnemy', friendly: 'showFriendly', fire: 'showFire', obstacle: 'showObstacle', intel: 'showIntel', sustain: 'showSustain', c2: 'showC2' };
const isOn = (v, d) => (v === undefined ? d : v === true || v === 'true');
// camera when nothing is drawn yet: 인제 일대 (the demo plans' area)
export const DEFAULT_AREA = { center: [128.2, 37.9], zoom: 11.2 };

function mapWith(Gen) {
  function Map(props) {
    const ctx = useContext(ScreenCtx);
    const [, tick] = useState(0);
    const { data, extra, still, lite, off, hq: withHq = true, task: taskProp, hintSize, geoEdit, ...rest } = props;
    const task = taskProp || ctx?.task;
    if (!task) return <Gen {...rest} />;
    if (off) return null; // 숨긴 칸 안의 지도는 아예 만들지 않는다 (아래 COA dc-import#54)
    if (geoEdit) return <div style={{ position: 'relative', width: '100%', height: '100%', background: '#E5E8EB' }}><Suspense fallback={null}><GeoEditHost {...geoEdit} /></Suspense></div>;
    const act = rest.active ?? 'all';
    const bundle = withHq && task.hq ? hqBundle(task, () => tick((n) => n + 1)) : null;
    const overlays = [
      ...(bundle ? hqOverlays(bundle).map((o) => ({ ...o, label: `상급부대 · ${o.label}`, opacity: 0.85 })) : []),
      ...MAP_LAYERS.filter((k) => isOn(rest[PROP[k]], DEFAULT_ON[k]) && data && data[k] && data[k].shapes?.length)
        .map((k) => ({ key: `${k}:${data[k].coa}:v${data[k].version}`, label: `${TAB_NAME[k]}${data[k].coa === 'common' ? ' · 공통' : data[k].coa ? ` · 방책 ${data[k].coa}` : ''}`, color: LAYER_COLOR[k], shapes: data[k].shapes, layers: data[k].layers, opacity: act === 'all' || act === k ? 1 : 0.3 })),
      ...(extra || []).filter((o) => o && o.shapes?.length)
    ];
    const area = overlays.length ? null : DEFAULT_AREA;
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: 80, overflow: 'hidden', background: '#E5E8EB' }}>
        {still || lite ? <GeoMap static={!!still} interactive={!!lite} area={area} overlays={overlays} height="100%" label="작전 지도" />
          : <GeoEditorMap area={area} overlays={overlays} height="100%" chip="보기 전용" docKey={`t${task.id}`} memoryKey={`mdmp.task.${task.id}`} label="작전 지도" />}
      </div>
    );
  }
  return Map;
}

register('AtkMap', mapWith(GenAtkMap));
register('DefMap', mapWith(GenDefMap));

// the latest saved 도/서식 per layer for a COA ('common' layers count for every COA) as geo docs
//   { [layer]: { shapes, layers, coa, version, name, id } } — rows saved in the older pixel format are left out
export function layerData(overlays = [], coa) {
  const m = {};
  for (const o of overlays) {
    if (coa && o.coa !== coa && o.coa !== 'common') continue;
    if (o.format !== 'geo') continue;
    if (!m[o.layer] || o.version > m[o.layer].version || (o.version === m[o.layer].version && o.id > m[o.layer].id)) m[o.layer] = o;
  }
  return Object.fromEntries(Object.entries(m).map(([k, o]) => [k, { shapes: o.shapes || [], layers: o.layers || [], coa: o.coa, version: o.version, name: o.name, id: o.id }]));
}
