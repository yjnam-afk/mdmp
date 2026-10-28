// Geo (지도 좌표) maps through the overlay editor ported from ../참고/app (src/geo, lazy chunk — maplibre stays out of the
// main bundle):
//   <GeoMap area overlays height static … />        light viewer (GeoMapView) — thumbnails, small boxes
//   <GeoEditorMap overlays height chip docKey … />   the editor frame read-only (GeoEditorView): 레이어 · 좌표 검색 · UTM 자
// A page keeps at most MAX_LIVE editors; further ones fall back to the static GeoMap image.
//   hqOverlays(bundle) → one overlay per 투명도 sheet of an 상급부대 계획 (oplan-bundle drawing)
import { lazy, Suspense, useEffect, useState } from 'react';

const GeoMapViewLazy = lazy(() => import('@geo/GeoMapView'));
const GeoEditorViewLazy = lazy(() => import('@geo/GeoEditorView'));
const wait = (h) => <div style={{ position: 'relative', width: '100%', height: h ?? '100%', background: '#E6EAE0' }} aria-hidden />;

export function GeoMap(props) {
  return <Suspense fallback={wait(props.height)}><GeoMapViewLazy {...props} /></Suspense>;
}

const MAX_LIVE = 3;
let live = 0;
export function GeoEditorMap(props) {
  const [on, setOn] = useState(null);
  useEffect(() => {
    if (live >= MAX_LIVE) { setOn(false); return undefined; }
    live++; setOn(true);
    return () => { live--; };
  }, []);
  if (on === null) return wait(props.height);
  if (!on) return <GeoMap static area={props.area} overlays={props.overlays} height={props.height} label={props.label} />;
  return <Suspense fallback={wait(props.height)}><GeoEditorViewLazy {...props} /></Suspense>;
}

// 상급부대 투명도: each sheet (drawing layer) as its own overlay, shown (a read-only viewer drops hidden layers)
export function hqOverlays(bundle, ids) {
  const d = bundle?.drawing;
  if (!d) return [];
  const pick = ids ? new Set(ids) : null;
  return d.layers.filter((l) => !pick || pick.has(l.id)).map((l) => ({
    key: 'hq:' + l.id, label: l.name || '투명도', color: l.color,
    shapes: d.shapes.filter((s) => s.layer === l.id),
    layers: [{ ...l, visible: true }]
  })).filter((o) => o.shapes.length);
}

// camera framing the given shapes ({ center, zoom, bounds }) — null when there are none
export function boundsArea(lists) {
  let w = 180, s = 90, e = -180, n = -90, any = false;
  for (const list of lists) for (const sh of list || []) for (const p of sh.points || []) { any = true; w = Math.min(w, p[0]); e = Math.max(e, p[0]); s = Math.min(s, p[1]); n = Math.max(n, p[1]); }
  if (!any) return null;
  if (e - w < 0.01) { w -= 0.02; e += 0.02; }
  if (n - s < 0.01) { s -= 0.015; n += 0.015; }
  return { center: [(w + e) / 2, (s + n) / 2], zoom: 12, bounds: [[w, s], [e, n]] };
}
