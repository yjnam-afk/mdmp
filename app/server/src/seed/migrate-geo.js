// One-off: bring an existing DB onto the geo map without reseeding (keeps tasks · answers · grades).
//   · 도/서식 saved in the older pixel format ('svg' strokes) → geo shapes in the demo box of the 인제 area (seedGeo.toGeo)
//   · student 적 방책 rows are left as they are (no longer shown — the enemy is the instructor's 상급부대 투명도)
//   · 교관 주석 { strokes } → { geo } · 학습 자료집 maps → geo docs
//   · the 방어 demo task (id 2, when it has no 상급부대 계획) gets the demo 여단 작전계획
// Run with the server stopped:  node src/seed/migrate-geo.js   (MDMP_DATA_DIR as for the server)
import fs from 'node:fs';
import { all, run, one, J, P } from '../db.js';
import { toGeo } from './seedGeo.js';
import { checkBundle, metaOf } from '../hq/bundle.js';

let ov = 0, ann = 0, books = 0;
for (const o of all("SELECT * FROM overlays WHERE format = 'svg' AND layer != 'enemy'")) {
  const g = toGeo(P(o.strokes, []), `m${o.id}`);
  run("UPDATE overlays SET format = 'geo', shapes = ?, layers = ? WHERE id = ?", J(g.shapes), J(g.layers), o.id);
  ov++;
}
for (const g of all('SELECT id, annotations FROM grades')) {
  const a = P(g.annotations, {});
  if (!Array.isArray(a.strokes) || !a.strokes.length || a.geo) continue;
  const geo = toGeo(a.strokes.map((s) => (s.t === 'pin' ? { ...s, t: 'text' } : s)), `a${g.id}`);
  let n = 0;
  a.strokes.forEach((s, i) => { if (s.t === 'pin' && geo.shapes[i]) geo.shapes[i].pin = ++n; });
  const { strokes, ...rest } = a;
  run('UPDATE grades SET annotations = ? WHERE id = ?', J({ ...rest, geo }), g.id);
  ann++;
}
for (const l of all('SELECT task_id, data FROM learn')) {
  const d = P(l.data, {});
  let changed = false;
  for (const x of d.book || []) {
    if (!x || !x.map) continue;
    for (const [k, v] of Object.entries(x.map)) if (Array.isArray(v)) { x.map[k] = toGeo(v, `l${x.id}${k}`); changed = true; }
    if (Array.isArray(x.annotations?.strokes) && !x.annotations.geo) { x.annotations = { ...x.annotations, geo: toGeo(x.annotations.strokes, `la${x.id}`) }; changed = true; }
  }
  if (changed) { run('UPDATE learn SET data = ? WHERE task_id = ?', J(d), l.task_id); books++; }
}
const HQ_FILE = new URL('../../seed/hq-700-def.json', import.meta.url);
const t2 = one("SELECT id, hq_bundle FROM tasks WHERE id = 2 AND type = 'def'");
let hq = false;
if (t2 && !t2.hq_bundle && fs.existsSync(HQ_FILE)) {
  const b = checkBundle(JSON.parse(fs.readFileSync(HQ_FILE, 'utf8')));
  const meta = metaOf(b, '700여단 작전명령 (방어)');
  run('UPDATE tasks SET hq_bundle = ?, hq_meta = ?, hq_show = ? WHERE id = 2', J(b), J(meta), J(meta.layers.filter((x) => x.count).map((x) => x.id)));
  hq = true;
}
console.log(`도/서식 ${ov}건 · 교관 주석 ${ann}건 · 학습 자료집 ${books}건을 지도 형식으로 바꿨습니다${hq ? ' · D-02에 상급부대 계획을 붙였습니다' : ''}`);
