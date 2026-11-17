// 글칸 글자 수 제한 — 앱 전체 한 곳에서 (사용자 2026-11-17 「텍스트 필드도 각각 유효성 검사를 위해 제한을 둬보자」).
//   칸에 제한이 따로 적혀 있으면 (maxLength — 과제명 40 · 질문 · 비밀번호 …) 그 값, 없으면 칸 종류의 기본값:
//     한 줄 칸 (input)      100자      이름 · 부대 · 시각 · 목표 같은 짧은 값
//     여러 줄 칸 (textarea)  2,000자    지침 · 의도 · 작전개념 · 해설 · 코멘트
//   숫자 · 날짜 · 비밀번호 · 찾기 칸과 명령서 편집기 (글칸이 아니다) 는 건드리지 않는다. 이미 저장된 긴 글은 자르지 않는다 (더 못 칠 뿐).
//   제한에 닿으면 칸 테두리가 주황 + 화면 아래에 「최대 n자」 를 잠깐 보여 준다 (그냥 안 쳐지면 고장으로 보인다).
export const FIELD_MAX = { line: 100, text: 2000 };
const SKIP = new Set(['number', 'date', 'time', 'datetime-local', 'password', 'search', 'checkbox', 'radio', 'file', 'range', 'color', 'hidden']);
const isField = (e) => e && ((e.tagName === 'TEXTAREA') || (e.tagName === 'INPUT' && !SKIP.has(e.type))) && !e.readOnly && !e.disabled;

let note = null, timer = null;
function say(text) {
  if (!note) {
    note = document.createElement('div');
    note.setAttribute('role', 'status');
    note.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:600;padding:10px 16px;border-radius:12px;background:#191F28;color:#FFFFFF;font:600 14px/1.4 Pretendard Variable,Pretendard,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);pointer-events:none';
    document.body.appendChild(note);
  }
  note.textContent = text; note.style.display = 'block';
  clearTimeout(timer); timer = setTimeout(() => { if (note) note.style.display = 'none'; }, 1800);
}

export function installFieldLimits() {
  // 칸에 들어갈 때 기본 제한을 건다 (화면 코드가 준 maxLength 가 있으면 그대로)
  document.addEventListener('focusin', (ev) => {
    const e = ev.target;
    if (!isField(e)) return;
    if (!(e.maxLength > 0)) e.maxLength = e.tagName === 'TEXTAREA' ? FIELD_MAX.text : FIELD_MAX.line;
    // 이미 제한보다 길게 저장된 글은 자르지 않는다 (더 못 칠 뿐)
    if (e.value.length > e.maxLength) e.dataset.over = '1'; else delete e.dataset.over;
  }, true);
  // 넘친 글은 잘라 낸다 — 한글 조합 중에는 브라우저의 maxLength 가 막지 못해 제한을 넘겨 들어갔다 (사용자 2026-11-17 「아직 안된거 같다」).
  //   React 가 알도록 값 설정기를 직접 부르고 input 이벤트를 다시 보낸다
  const cut = (e) => {
    const proto = e.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, e.value.slice(0, e.maxLength));
    e.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const check = (ev) => {
    const e = ev.target;
    if (!isField(e)) return;
    if (!(e.maxLength > 0)) e.maxLength = e.tagName === 'TEXTAREA' ? FIELD_MAX.text : FIELD_MAX.line; // 포커스 없이 채워진 칸
    if (e.value.length > e.maxLength) { if (ev.isComposing || e.dataset.over) return; cut(e); return; } // 조합이 끝나면 (compositionend) 자른다
    const full = e.value.length >= e.maxLength;
    if (full) { e.style.outline = '2px solid #FFBD51'; e.dataset.full = '1'; say(`최대 ${e.maxLength.toLocaleString('ko-KR')}자까지 입력할 수 있습니다`); }
    else if (e.dataset.full) { e.style.outline = ''; delete e.dataset.full; }
  };
  document.addEventListener('input', check, true);
  document.addEventListener('compositionend', check, true);
  document.addEventListener('focusout', (ev) => { const e = ev.target; if (e?.dataset?.full) { e.style.outline = ''; delete e.dataset.full; } }, true);
}
