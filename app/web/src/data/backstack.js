// 닫기가 갈 곳 (사용자 2026-11-16 「팝업 위에 팝업이 열렸을 때 마지막에 열린 팝업을 닫으면 메인으로 가는게 아니라 바로 전 팝업으로」):
//   화면을 열 때마다 연 화면을 쌓고, 「닫기」 는 하나 아래 화면으로. 첫 화면 ('/') 에 오면 비운다.
//   같은 화면 묶음 (학생 답안 1~7단계 · 편집기 = 한 화면) 끼리 오가면 쌓지 않는다 · 탭 이동 (state.sibling) 도 쌓지 않는다.
//   이미 쌓인 화면으로 다시 가면 그 위를 걷어 낸다 — 「답안 평가 → 답안 목록」 단추로 올라간 뒤 닫기가 다시 답안 평가로 가서 영원히
//   못 빠져나오던 일 (2026-11-16) 이 없다
let stack = [], prev = null, skip = false;
// 거쳐 가기만 하는 주소 (바로 다른 곳으로 넘김 — App.jsx) 는 쌓지 않는다: 답안별 보관함 → 이름 메뉴 보관함
const PASS = /^\/s\/\d+\/Library(\?|$)/;
const TABS = new Set(['Result', 'Learn', 'QnA', 'Preview', 'Library']); // 보관함은 단계 위에 연 화면 — 닫으면 연 단계로
// 화면 묶음: 학생 답안 화면 (/s/:id/<단계 · 편집기>) 은 하나로 · 나머지는 주소 (쿼리 뺀) 그대로
export function keyOf(path) {
  const p = String(path || '').split('?')[0];
  const v = p.match(/^\/([vl])\/(\d+)\/(\d+)\//); // 교관이 보는 학생 답안 · 학생이 보는 학습자료 답안
  if (v) return `/${v[1]}/${v[2]}/${v[3]}`;
  const m = p.match(/^\/([sk])\/(\d+)\/([^/]+)$/); // 학생 답안 · 모범답안 화면
  return m && !TABS.has(m[3]) ? `/${m[1]}/${m[2]}/답안` : p;
}
export function onRoute(path, state) {
  if (keyOf(path) === '/') { stack = []; prev = path; skip = false; return; }
  if (skip) { skip = false; prev = path; return; }
  const k = keyOf(path);
  const at = stack.map(keyOf).lastIndexOf(k);
  if (at >= 0) stack = stack.slice(0, at);
  else if (prev && keyOf(prev) !== k && !state?.sibling && !PASS.test(prev)) stack.push(prev);
  prev = path;
}
// 닫기: 지금 화면 아래의 화면 (없으면 fallback — 보통 첫 화면)
export function closeTarget(cur, fallback = '/') {
  const k = keyOf(cur || prev);
  while (stack.length && keyOf(stack[stack.length - 1]) === k) stack.pop();
  const to = stack.pop();
  skip = true;
  return to || fallback;
}
