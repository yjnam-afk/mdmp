import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { INSTRUCTOR_SCREENS, baseName } from './shared.jsx';

// prototype link → route of the current task
export function useDcLinks() {
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    const onClick = (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented) return;
      // app paths written into wired prototype links (href="/s/3/Result") open in place
      if (/^\/(?!\/)/.test(a.getAttribute('href')) && !a.target) { e.preventDefault(); nav(a.getAttribute('href')); return; }
      const m = a.getAttribute('href').match(/^([A-Za-z]+)\.dc\.html(\?.*)?$/);
      if (!m) return;
      e.preventDefault();
      const cur = loc.pathname.match(/^\/([sik])\/(\d+)/);
      if (!cur) return;
      const screen = baseName(m[1]);
      const area = INSTRUCTOR_SCREENS.includes(screen) ? 'i' : cur[1] === 'k' ? 'k' : 's';
      const qs = new URLSearchParams((m[2] || '').replace(/^\?/, '')).toString();
      nav(`/${area}/${cur[2]}/${screen}${qs ? '?' + qs : ''}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nav, loc.pathname, loc.search]);
}
