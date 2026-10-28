import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

// a service worker left by the previous app would keep serving the old screens — remove it
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});

// 태블릿 화면 맞춤: the screens are drawn in px for a tablet — 세로 800 wide · 가로 1280×800. The whole page is zoomed so
// that design fills the device (same proportions on a larger or smaller screen); heights use calc(100dvh / var(--z)).
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  const z = Math.max(0.6, Math.min(2.5, w >= h ? Math.min(w / 1280, h / 800) : w / 800));
  const r = document.documentElement;
  r.style.zoom = String(z);
  r.style.setProperty('--z', String(z));
}
fit();
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', fit);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
