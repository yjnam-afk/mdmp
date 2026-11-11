// 계정 규칙 (관리자 웹 콘솔 시안 html/어드민 · 계정관리정책 v1.6) — 서버 · 관리자 콘솔 · 태블릿이 같이 쓴다.
//   군번 = 로그인 아이디: 숫자와 하이픈, 숫자 5자리 이상 · 20자 이내. 같은지 볼 때는 숫자만 비교 (하이픈 유무 무관)
//   비밀번호: 영문 · 숫자 포함 8~16자, 공백 없음 (특수문자는 선택)
export const normSn = (s) => String(s || '').replace(/\D/g, '');
export const fmtSn = (s) => String(s || '').replace(/\s/g, '');
export const snOk = (s) => /^[0-9][0-9-]*[0-9]$/.test(s) && !/--/.test(s) && normSn(s).length >= 5 && s.length <= 20;
export const SN_ERR = '군번은 숫자와 하이픈(-)으로 5자리 이상 입력하세요. 예: 26-12345';
export const NAME_MAX = 20;
export const BULK_MAX = 500;
export const PW_RULE = '영문 · 숫자 포함 8~16자';
export const PW_MAX = 16;
export const PW_ERR = '영문 · 숫자 포함 8~16자, 공백 없이 입력하세요.';
export const pwRuleErr = (v) => (!v || /\s/.test(v) || v.length < 8 || v.length > PW_MAX || !/[A-Za-z]/.test(v) || !/\d/.test(v) ? PW_ERR : '');
