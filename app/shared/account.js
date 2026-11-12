// 로그인 아이디 규칙 — 서버 · 태블릿이 같이 쓴다 (관리자 웹 server/admin/admin.js 는 같은 규칙을 따로 적어 둠 — 고치면 둘 다, server/test/rules.test.js 가 확인)
// 사용자 2026-11-11 「아이디로 변경」: 실제 군번은 받지 않는다 (개인정보 보호). 아이디는 관리자 (학생은 교관도) 가 등록할 때 정한다.
//   영문 소문자 · 숫자 4~20자, 가운데에 . _ - 가능 (연달아 두 개는 안 됨) · 대소문자 구분 없이 같은 아이디 (소문자로 저장 · 비교)
//   DB 칸 이름은 예전 그대로 users.serial
export const ID_MIN = 4, ID_MAX = 20;
// 성명 길이 (관리자 웹 · 교관 설정 › 학생 명단 같은 한도 — 관리자 웹 admin.js 도 같은 값, rules.test.js 가 확인)
export const NAME_MAX = 20;
export const ID_ERR = '아이디는 영문 소문자 · 숫자 4~20자로 입력하세요 (가운데 . _ - 가능). 예: stu01';
export const idKey = (s) => String(s ?? '').trim().toLowerCase();
export const idOk = (s) => { const k = idKey(s); return /^[a-z0-9][a-z0-9._-]{2,18}[a-z0-9]$/.test(k) && !/[._-]{2}/.test(k); };
// 아이디 찾기 결과: 앞 두 글자 · 끝 한 글자만 (stu01 → st**1)
export const maskId = (s) => { const k = idKey(s); return k.length <= 3 ? k.slice(0, 1) + '*'.repeat(Math.max(0, k.length - 1)) : k.slice(0, 2) + '*'.repeat(k.length - 3) + k.slice(-1); };
// 입력 칸: 공백 빼고 소문자로 (허용하지 않는 글자는 지운다)
export const idInput = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, ID_MAX);
