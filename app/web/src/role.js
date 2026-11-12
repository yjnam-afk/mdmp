// 이 빌드가 어느 앱인가 (vite.config.js — vite build --mode student · instructor · instructor-web): 'student' · 'instructor' · '' (둘 다 — npx vite 개발 서버).
// 빌드 때 글자로 바뀌므로 `ROLE === 'student' ? null : lazy(() => import(…))` 처럼 쓰면 학생 묶음에는 그 코드가 들어가지 않는다
/* global __APP_ROLE__ */
export const ROLE = __APP_ROLE__;
export const ROLE_NAME = { student: '학생장교', instructor: '교관' };
// 이 앱으로 로그인할 수 있는 역할인가 (둘 다 빌드는 모두)
export const roleAllowed = (role) => !ROLE || ROLE === role;
// 화면이 놓인 주소: 학생 · 앱 = '' · 교관 브라우저 = '/inst' (http://<서버>:8787/inst/). 라우터 (BrowserRouter basename) 와
// 라우터를 거치지 않는 이동 (location.assign · iframe src) 이 이것을 붙인다 — appUrl('/k/3/Main')
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const appUrl = (p) => BASE + p;
