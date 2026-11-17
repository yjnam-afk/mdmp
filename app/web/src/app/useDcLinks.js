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
      const screen = baseName(m[1]);
      const qs0 = new URLSearchParams((m[2] || '').replace(/^\?/, ''));
      // 다른 사람 답안을 읽는 화면 (/v 교관이 보는 학생 답안 · /l 학습자료 답안): 그 답안 안에서 단계만 바꾼다
      //   (전에는 여기서 그냥 끝나 단계 탭 · 「다음」 을 눌러도 움직이지 않았다 — 사용자 2026-11-17)
      const view = loc.pathname.match(/^\/([vl])\/(\d+)\/(\d+)/);
      if (view) { if (new URLSearchParams(loc.search).get('embed') === '1') qs0.set('embed', '1'); const q = qs0.toString(); nav(`/${view[1]}/${view[2]}/${view[3]}/${screen}${q ? '?' + q : ''}`); return; }
      const cur = loc.pathname.match(/^\/([sik])\/(\d+)/);
      if (!cur) return;
      const area = INSTRUCTOR_SCREENS.includes(screen) ? 'i' : cur[1] === 'k' ? 'k' : 's';
      const qs = new URLSearchParams((m[2] || '').replace(/^\?/, '')).toString();
      nav(`/${area}/${cur[2]}/${screen}${qs ? '?' + qs : ''}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nav, loc.pathname, loc.search]);
}
