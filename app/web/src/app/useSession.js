import { useEffect, useState } from 'react';
import { dropAnswers, syncAll } from '../data/answer.js';
import { offlineOn, prefetchAll, clearCache } from '../data/offline.js';
import { api, getToken } from '../data/api.js';

// ── session
export function useSession() {
  // (아래 useEffect) 앱: 로그인되면 앞으로 열 화면의 자료까지 단말에 내려받는다
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    // 로그인이 끊김 (세션 만료 · 관리자 웹에서 초기화 · 사용 중지): 단말에 둔 앞 계정의 응답도 지운다 (로그아웃 단추와 같이)
    const out = () => { setUser(null); dropAnswers(); if (offlineOn()) clearCache(); };
    const temp = () => setUser((u) => (u ? { ...u, pwTemp: true } : u));
    // 관리자 웹에서 내 계정이 바뀜 (비밀번호 초기화 · 사용 중지 · 삭제 — 원격 e18893e 에서 옮김): 까닭을 남기고 내 정보를 다시 읽는다 — 끊겼으면 401 → 로그인 화면이 까닭을 보인다
    const acct = (e) => {
      if (e.detail?.type !== 'account') return;
      try { if (e.detail.why) sessionStorage.setItem('mdmp.logoutWhy', e.detail.why); } catch { /* storage blocked */ }
      api.get('/me').then((u) => { try { sessionStorage.removeItem('mdmp.logoutWhy'); } catch { /* */ } setUser(u); }).catch(() => {});
    };
    window.addEventListener('mdmp:logout', out);
    window.addEventListener('mdmp:pwtemp', temp);
    window.addEventListener('mdmp:change', acct);
    if (!getToken()) setUser(null);
    else api.get('/me').then(setUser).catch(() => setUser(null));
    return () => { window.removeEventListener('mdmp:logout', out); window.removeEventListener('mdmp:pwtemp', temp); window.removeEventListener('mdmp:change', acct); };
  }, []);
  // 초기 비밀번호 상태 (새 비밀번호 설정 화면) 에서는 서버가 다른 자료를 주지 않는다 — 정한 뒤에 내려받는다
  useEffect(() => { if (user && !user.pwTemp && offlineOn()) { prefetchAll(user, getToken()); syncAll(); } }, [user?.id, user?.pwTemp]);
  return [user, setUser];
}
