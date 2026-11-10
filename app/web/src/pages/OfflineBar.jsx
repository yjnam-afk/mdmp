// 앱의 연결 상태 알림: 인터넷이 끊겨 단말에 저장 중이거나, 아직 보내지 못한 답안이 있을 때만 위쪽 가운데에 작게 보인다.
import { useEffect, useState } from 'react';
import { offlineOn, netDown, prefetching, rejectedCount, webUpdateReady, mapProgress } from '../data/offline.js';
import { totalPending } from '../data/answer.js';

export default function OfflineBar() {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!offlineOn()) return undefined;
    const h = () => tick((n) => n + 1);
    window.addEventListener('mdmp:sync', h);
    const t = setInterval(h, 3000); // 글 답안의 대기 수는 저장할 때마다 바뀐다
    return () => { window.removeEventListener('mdmp:sync', h); clearInterval(t); };
  }, []);
  if (!offlineOn()) return null;
  const n = totalPending(), bad = rejectedCount();
  const text = bad ? `서버가 받지 않은 답안 ${bad}건 · 이 단말에 보관 중 · 교관에게 알리세요`
    : netDown() ? `인터넷 없음 · 이 단말에 저장 중${n ? ` · 보낼 것 ${n}건` : ''}`
      : prefetching() ? '자료 내려받는 중 · 끝나면 인터넷 없이 작성할 수 있습니다'
        : n ? `서버로 보내는 중 · ${n}건`
          : mapProgress() ? `작전지역 지도 저장 중 · ${Math.floor(mapProgress().done * 100 / mapProgress().total)}%`
          : webUpdateReady() ? '새 화면을 받았습니다 · 앱을 다시 켜면 적용됩니다' : '';
  if (!text) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', top: 6, transform: 'translateX(-50%)', zIndex: 90, padding: '4px 12px', borderRadius: 14, background: bad ? '#9A2B1F' : '#1F2A24', color: '#FFFFFF', fontSize: 12, whiteSpace: 'nowrap', pointerEvents: 'none', boxShadow: '0 1px 4px rgba(0,0,0,.3)' }}>
      {text}
    </div>
  );
}
