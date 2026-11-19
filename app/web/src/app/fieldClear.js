// 글칸 전체 지우기 「×」 — 앱 전체 한 곳에서 (사용자 2026-11-19 「텍스트 필드에 텍스트가 써져있을 때 전체 삭제 아이콘 넣음 안되겠니?」)
//   한 줄 칸에 글이 있고 그 칸에 들어가 있을 때만 오른쪽 끝에 보인다 · 누르면 비우고 커서는 그 칸에 그대로
//   빼는 칸: 여러 줄 칸 (지침 · 작전개념 · 답안 — 잘못 누르면 긴 글이 통째로 사라지고 되돌릴 수 없다) · 비밀번호 (보기 단추 자리) ·
//     숫자 · 날짜 · 찾기 (브라우저 자체 ×) · 읽기 전용 · 좁은 칸 (80px 미만) · data-noclear 를 단 칸
//   단계 화면은 시안 그대로 그린 화면이라 칸마다 단추를 끼울 수 없다 → 화면 밖 (body) 에 단추 하나를 두고 칸 위에 얹는다 (app/fieldLimits 와 같은 방식)
const TYPES = new Set(['text', 'email', 'tel', 'url', '']);
const isLine = (e) => e && e.tagName === 'INPUT' && TYPES.has(e.getAttribute('type') || '') && !e.readOnly && !e.disabled && !e.closest('[data-noclear]');

let btn = null, cur = null, saved = null, tick = null;
const zoomOf = () => parseFloat(getComputedStyle(document.documentElement).zoom) || 1; // main.jsx fit() 가 html 에 zoom 을 건다

function make() {
  btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', '입력 지우기');
  btn.tabIndex = -1;
  btn.style.cssText = 'position:fixed;z-index:650;width:32px;height:32px;padding:0;margin:0;border:none;background:transparent;display:none;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent';
  btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#B0B8C1"/><path d="M6.6 6.6l6.8 6.8M13.4 6.6l-6.8 6.8" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/></svg>';
  // 누르는 순간 칸에서 빠져나가지 않게 (빠지면 단추가 먼저 사라진다 · 태블릿 키보드도 내려간다)
  btn.addEventListener('pointerdown', (ev) => ev.preventDefault());
  btn.addEventListener('mousedown', (ev) => ev.preventDefault());
  btn.addEventListener('click', () => {
    const e = cur;
    if (!e) return;
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(e, ''); // React 가 알도록 값 설정기 + input 이벤트
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.focus();
    place();
  });
  document.body.appendChild(btn);
}

// 글이 단추 밑으로 들어가지 않게 칸에 들어갈 때 오른쪽 안쪽 여백을 36px 로 — 칸 바깥 크기는 그대로 (content-box 칸은 지금 크기로 고정하고 border-box 로).
//   글이 넘친 뒤에 넓히면 칸 안 글 위치가 다시 맞춰지지 않아 글이 단추 밑으로 들어갔다. 나갈 때 되돌린다
function pad(e) {
  const cs = getComputedStyle(e), pr = parseFloat(cs.paddingRight) || 0;
  if (pr >= 36) return;
  saved = { el: e, boxSizing: e.style.boxSizing, width: e.style.width, height: e.style.height, paddingRight: e.style.paddingRight };
  if (cs.boxSizing !== 'border-box') {
    const n = (k) => parseFloat(cs[k]) || 0;
    e.style.width = (n('width') + n('paddingLeft') + pr + n('borderLeftWidth') + n('borderRightWidth')) + 'px';
    e.style.height = (n('height') + n('paddingTop') + n('paddingBottom') + n('borderTopWidth') + n('borderBottomWidth')) + 'px';
    e.style.boxSizing = 'border-box';
  }
  e.style.paddingRight = '36px';
}
function unpad() {
  if (!saved) return;
  const { el, ...st } = saved;
  Object.assign(el.style, st);
  saved = null;
}
function hide() {
  if (btn) btn.style.display = 'none';
  unpad();
  clearInterval(tick); tick = null;
}
function place() {
  const e = cur;
  // 값이 비었으면 숨김 — 화면이 값을 스스로 바꿀 때도 (아이디 칸이 한글을 걸러 냄 · 「지우기」 단추) 입력 이벤트가 없어 아래 tick 이 다시 본다
  if (!e || !e.isConnected || document.activeElement !== e || !e.value) { if (btn) btn.style.display = 'none'; return; }
  const z = zoomOf(), r = e.getBoundingClientRect();
  const h = r.height / z;
  btn.style.left = (r.right / z - 36) + 'px';
  btn.style.top = (r.top / z + h / 2 - 16) + 'px';
  btn.style.display = 'flex';
}

export function installFieldClear() {
  document.addEventListener('focusin', (ev) => {
    const e = ev.target;
    if (e === btn) return;
    if (cur !== e) hide();
    if (!isLine(e)) { cur = null; return; }
    const r = e.getBoundingClientRect(), z = zoomOf();
    if (r.width / z < 80 || r.height / z < 24) { cur = null; return; } // 좁은 칸 (표 안 숫자 같은 칸) 은 단추가 글을 다 가린다
    if (!btn) make();
    cur = e; pad(e); place();
    clearInterval(tick); tick = setInterval(place, 300);
  }, true);
  document.addEventListener('input', (ev) => { if (ev.target === cur) place(); }, true);
  document.addEventListener('focusout', (ev) => { if (ev.target === cur) { hide(); cur = null; } }, true);
  window.addEventListener('scroll', () => cur && place(), true); // 칸이 든 스크롤 칸이 움직일 때
  window.addEventListener('resize', () => cur && place());
}
