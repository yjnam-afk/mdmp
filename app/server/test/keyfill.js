// 시험용: 배포는 모범답안이 다 써져야 된다 (tasks/author.js publishMissing). 시드 과제 1 의 모범답안 (글 칸 · 도/서식 · 전투편성) 을 옮기고,
// 시드에 없는 적 방책 도/서식 한 장을 더해 1 ~ 7단계를 모두 채운다. 돌려주는 값 = 채운 뒤 단계별 진행.
export async function fillKey(call, I, to) {
  const src = (await call('GET', '/tasks/1/keysub', I)).body.submission;
  const dst = (await call('GET', `/tasks/${to}/keysub`, I)).body.submission;
  for (const [key, data] of Object.entries(src.steps)) if (['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].includes(key)) await call('PUT', `/submissions/${dst.id}/steps`, I, { key, data });
  const last = (xs, k) => [...new Map(xs.map((x) => [k(x), x])).values()]; // 층 · 방책마다 마지막 판
  for (const o of last(src.overlays, (x) => x.layer + '|' + x.coa)) {
    await call('POST', `/submissions/${dst.id}/overlays`, I, { layer: o.layer, coa: o.coa, name: o.name, strokes: o.strokes, shapes: o.shapes, format: o.format, layers: o.layers });
  }
  for (const o of last(src.orgs, (x) => x.coa)) await call('POST', `/submissions/${dst.id}/orgs`, I, { coa: o.coa, units: o.units });
  await call('POST', `/submissions/${dst.id}/overlays`, I, { layer: 'enemy', coa: 'common', strokes: [{ t: 'line', pts: [[0, 0], [10, 10]] }] });
  return (await call('GET', `/tasks/${to}/keysub`, I)).body.submission.progress;
}
