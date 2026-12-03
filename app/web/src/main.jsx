import { installFieldLimits } from './app/fieldLimits.js';
import { installFieldClear } from './app/fieldClear.js';
import { notifyBooted, checkWebUpdate } from './data/offline.js'; // 먼저: 앱의 서버 주소 · 오프라인 캐시 (fetch)
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { BASE, ROLE } from './role.js';
import { markSvg, MARK_BG } from './pages/TopBar.jsx';
import { reloadIfStale } from './app/shared.jsx';
import './styles.css';

// 브라우저 탭 아이콘 = 앱 로고 (교관 화면 = 남색 · 그 밖 = 파랑) — index.html 은 빈 아이콘 (학생 · 교관 묶음이 같은 index.html)
{
  const inst = ROLE === 'instructor' || (!ROLE && location.pathname.startsWith('/i'));
  const l = document.querySelector('link[rel=icon]');
  if (l) { l.type = 'image/svg+xml'; l.href = 'data:image/svg+xml,' + encodeURIComponent(markSvg(inst ? MARK_BG.instructor : MARK_BG.student)); }
}

// a service worker left by the previous app would keep serving the old screens — remove it
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});

// 새 화면이 올라간 뒤 옛 화면 파일을 미리 받다 실패 (vite:preloadError) — 화면 오류 대신 새로 읽기 (app/shared reloadIfStale)
window.addEventListener('vite:preloadError', (e) => { if (reloadIfStale(e.payload || e)) e.preventDefault(); });

// 태블릿 화면 맞춤: the screens are drawn in px for a tablet — 세로 800 wide · 가로 1280×800. The whole page is zoomed so
// that design fills the device (same proportions on a larger or smaller screen); heights use calc(100dvh / var(--z)).
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  // 기준 화면을 1280 × 800 → 1160 × 700 (세로 800 → 720): 갤럭시 탭 S10+ 크롬 (가로 1400 × 770) 에서 글씨가 작았다 — 높이 770 이 800 보다 작아 전체가 0.96 배였다 (교관 2026-10-30 「태블릿에서 글씨가 작다」). 이제 1.1 배
  // 사용자 2026-11-12 「10% 크게」: 기준에 맞춘 배율에 SCALE 을 곱한다 (앱 두 개 · 브라우저 같이). 앱은 가로 고정 (AndroidManifest sensorLandscape)
  const SCALE = 1.1;
  let z = Math.max(0.6, Math.min(2.5, (w >= h ? Math.min(w / 1160, h / 700) : w / 720) * SCALE));
  // 다른 화면 안의 칸 (답안 평가의 학생 답안 iframe /v/…?embed=1): 칸 크기에 맞춘 배율 · 0.9 배 아래로는 줄이지 않는다 (넘치면 칸 안에서 스크롤)
  try { if (window.self !== window.top) z = Math.max(z, 0.9); } catch { /* 다른 출처 */ }
  const r = document.documentElement;
  r.style.zoom = String(z);
  r.style.setProperty('--z', String(z));
}
fit();
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', fit);

// 화면이 실제로 그려졌다고 앱에 알린다 (새 화면이 알리지 못하면 앱이 이전 화면으로 되돌린다) · 그다음 새 화면이 있는지 묻는다
function BootSignal() {
  useEffect(() => { notifyBooted(); const t = setTimeout(checkWebUpdate, 3000); return () => clearTimeout(t); }, []);
  return null;
}

installFieldLimits(); // 글칸 글자 수 제한 (app/fieldLimits.js)
installFieldClear(); // 한 줄 칸 전체 지우기 × (app/fieldClear.js)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BootSignal />
    <BrowserRouter basename={BASE}>{/* 교관 브라우저 = /inst (src/role.js) */}
      <App />
    </BrowserRouter>
  </StrictMode>
);
