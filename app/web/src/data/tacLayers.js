// 문제지 지도의 레이어 — 교관 문제지 (pages/inst/ProblemSheet.jsx) 와 학생 문제지 반쪽 (pages/student/ProblemPane.jsx) 이 같은 것을 그린다
// (교관 2026-10-28 「교관과 학생의 문제 - 답안은 매칭이 되어야」). hq = task.hq (layers [{ id, name, count }]) · bundle = 받은 투명도 묶음
//   작전지역 지도: 통제수단 (작전투명도의 지경선 · 이름 있는 전단 ⊗ · 통제선만 — aetem 작전지역 분석 지도처럼) · 책임지역 구역 · 작전지역 · 관심지역
//   적 상황 지도: 적 작전예상도 (적 상황도) 전체 + 작전지역 · 관심지역, 지도에 맞춘 적 상황판 그림 (sheetGeo) 을 부호 아래
export const isCm = (s) => s.type === 'boundary' || s.preset_id === 'pl' || (s.preset_id === 'feba_pt' && !!String(s.label?.text || s.designation || '').trim());
export const isRedUnit = (s) => s.type === 'unit' && (s.side === 'red' || String(s.sidc || '')[3] === '6');
export function tacLayersFor(hq, which, enemyIds = []) {
  if (!hq?.layers) return [];
  const hl = (id) => hq.layers.find((l) => l.id === id && l.count);
  const opsL = hq.layers.filter((l) => l.count && /작전\s*투명도/.test(l.name || ''));
  return which === 'ao'
    ? [...opsL.map((l, i) => ({ id: 'cm' + i, of: l.id, keep: isCm, name: '통제수단 (지경선 · 전단)' })), hl('ipb_zones') && { id: 'ipb_zones', name: '책임지역 구역' }, hl('ipb_ao') && { id: 'ipb_ao', name: '작전지역 · 관심지역' }].filter(Boolean)
    : [...hq.layers.filter((l) => l.count && enemyIds.includes(l.id)).map((l) => ({ id: l.id, name: l.name })), hl('ipb_ao') && { id: 'ipb_ao', name: '작전지역 · 관심지역' }].filter(Boolean);
}
// 적 상황 지도에 까는 그림 [{ key, url, corners, opacity }]
export function enemyImagesFor(bundle, images, enemyIds = []) {
  if (!bundle?.sheetGeo) return [];
  // 보관함에 사람이 그린 부호가 있는 시트는 그림을 깔지 않는다 — 같은 내용을 AI 가 맞춘 그림이 어긋나 한 번 더 보였다 (사용자 2026-11-12)
  const drawn = new Set((bundle.drawing?.shapes || []).filter((x) => /^auto-lib-/.test(String(x.id || ''))).map((x) => x.layer));
  return enemyIds.filter((lid) => !drawn.has(lid)).map((lid) => lid.replace(/^sheet_/, '')).filter((sid) => bundle.sheetGeo[sid]?.corners && images?.[sid])
    .map((sid) => ({ key: sid, url: images[sid], corners: bundle.sheetGeo[sid].corners, opacity: bundle.sheetGeo[sid].opacity ?? 0.75 }));
}
