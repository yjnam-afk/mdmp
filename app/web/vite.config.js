import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// 어느 앱의 화면인가 (사용자 2026-11-12 「학생 앱과 교관 앱을 분리하자」 — 단말 따로 지급 · 보안 · 화면 단순화 · 「브라우저도 로그인 화면부터」):
//   --mode student         학생 — 학생 앱 (android · kr.co.infiniq.mdmp) 과 브라우저 http://<서버>:8787/ 이 같은 묶음. 교관 화면 · 채점 · 출제 코드가 없다
//   --mode instructor      교관 앱 (android · kr.co.infiniq.mdmp.instructor)
//   --mode instructor-web  교관 브라우저 http://<서버>:8787/inst/ (교관 앱과 같은 화면 · 주소만 /inst 아래)
//   (그 밖 — npx vite 개발 서버) 둘 다
// src/role.js 의 ROLE 과 @inst (교관 화면 묶음 — 학생 묶음에서는 빈 모듈) 가 이것을 따른다
export default defineConfig(({ mode }) => {
  const role = mode === 'student' ? 'student' : mode === 'instructor' || mode === 'instructor-web' ? 'instructor' : '';
  const src = (p) => fileURLToPath(new URL('./src/' + p, import.meta.url));
  return {
    plugins: [react()],
    base: mode === 'instructor-web' ? '/inst/' : '/',
    define: { __APP_ROLE__: JSON.stringify(role) },
    resolve: {
      alias: {
        // @geo = the overlay editor ported from ../참고/app (AURON); its files import each other as @geo/…
        '@geo': src('geo'),
        '@inst': src(role === 'student' ? 'app/noInstructor.jsx' : 'app/instructor.jsx')
      }
    },
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:8787',
        '/tiles': 'http://localhost:8787',
        // map glyphs only — the Pretendard web font (/fonts/*.woff2) is served from web/public
        '/fonts': { target: 'http://localhost:8787', bypass: (req) => (req.url && /\.pbf(\?|$)/.test(req.url) ? undefined : req.url) }
      },
      fs: { allow: ['..'] }
    },
    build: { chunkSizeWarningLimit: 1500 }
  };
});
