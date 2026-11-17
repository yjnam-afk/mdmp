// 새 화면 알림: the page asks the server for the web app's build (GET /api/build) when it opens and every minute — a page loaded
// before a newer build shows a bar to reload (a long-open tablet tab otherwise keeps the old screens).
import { useEffect, useState } from 'react';
import { C, font } from './ui.jsx';
import { isNative } from '../data/offline.js';
import { BASE } from '../role.js';

export default function NewBuild() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (isNative) return undefined; // 앱은 화면을 단말에 담고 있어 서버의 새 빌드와 무관하다
    // 다른 화면 안에 들어간 화면 (출제 › 모범답안 iframe) 은 바깥 화면이 알린다 — 알림이 두 개 떴다 (사용자 2026-11-12)
    if (window.self !== window.top) return undefined;
    let first = null;
    const check = () => fetch('/api/build?app=' + (BASE ? 'inst' : 'student')).then((r) => r.json()).then(({ build }) => { if (first === null) first = build; else if (build && build !== first) setStale(true); }).catch(() => {});
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, []);
  if (!stale) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', top: 8, transform: 'translateX(-50%)', zIndex: 100, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px 8px 16px', borderRadius: 12, background: '#191F28', color: '#E5E8EB', fontFamily: font, fontSize: 14, boxShadow: '0 6px 20px rgba(0,0,0,.3)' }}>
      새 화면이 준비됐어요
      <button type="button" onClick={() => window.location.reload()} style={{ height: 40, padding: '0 14px', borderRadius: 10, border: 'none', background: C.gold || '#FFBD51', color: '#191F28', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>새로 열기</button>
    </div>
  );
}
