// Small pieces shared by wired screens. Styles copy the prototype's palette / type so added content blends in.
import { useNavigate } from 'react-router-dom';
import { closeTarget } from '../data/backstack.js';
import { MAP_LAYERS } from '../../../shared/mdmp.js';
import { S2, FrameTitle } from '../pages/ui.jsx';

export const C = { ink: '#191F28', sub: '#4E5968', line: '#E5E8EB', input: '#D1D6DB', green: '#3182F6', greenL: '#E8F3FF', dark: '#191F28', warn: '#E45600', red: '#8A1420', bg: '#F7F8FA' };
export const sansKR = "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif";

// D-day time "D-1 08:00", "D일 06:00", "D+1 18:00 (…)" → minutes from D 00:00 (null if not that form)
export function parseDT(s) {
  const t = String(s || '').replace(/\(.*?\)/g, '').trim().toUpperCase();
  const m = t.match(/^D\s*(?:([+-])\s*(\d{1,2})(?=\s|일|$))?\s*일?\s*(\d{1,2})\s*(?::|시|H)\s*(\d{2})?/);
  if (!m) return null;
  const day = m[1] ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : 0;
  const h = Number(m[3]), mi = Number(m[4] || 0);
  if (h > 24 || mi > 59) return null;
  return day * 1440 + h * 60 + mi;
}
export const fmtDur = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h && m ? `${h}시간 ${m}분` : h ? `${h}시간` : `${m}분`; };

// an expanded panel under a card row (1단계 참고자료 펼침 등)
export function Panel({ title, children, onClose }) {
  return (
    <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 4, paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>{title}</span>
        {onClose && <button onClick={onClose} style={{ height: 36, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 12 }}>접기</button>}
      </div>
      {children}
    </div>
  );
}
export const Pre = ({ text, max = 260 }) => <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, color: C.ink, maxHeight: max, overflowY: 'auto', background: '#F9FAFB', borderRadius: 10, padding: '8px 10px' }}>{text}</div>;

// pressed look for prototype secondary buttons (the prototype's "on" palette)
export const pressed = (on) => (on ? { background: '#FFFFFF', border: `1.5px solid ${C.green}`, fontWeight: 700 } : {}); // 눌림 = 파란 테두리 · 흰 바탕 (색은 테두리만 — 사용자 2026-11-16 「컬러가 들어가서 먼저 눈에 띈다」)

// saved kinds of 도/서식 (map layers + 'org')
// 교관 화면은 위계대로 (교관 2026-10-30 「뭘 들어가도 상단에 과제출제부터 … 쭉 다 보이는 거야? 레벨이 안 맞잖아」):
//   과제 현황 (메인 · 과제 카드 단추) → 과제 출제 · 채점 작업 (답안 목록 · 답안 평가 · 학습자료) · 결과 공개 · 질문 답변
//   채점 작업 셋은 시안대로 머리줄에 서로 가는 단추 (같은 층) · 그 밖 화면은 단추 없이 「✕ 닫기」 (→ 과제 현황) 하나
// 교관 머리줄의 나가기 = 학생 화면 (평가 결과 · 학습자료 · 질문 — pages/ui Frame) 과 같은 오른쪽 끝 「✕ 닫기」 (교관 2026-10-30 「UI나 전체 구조를 학생꺼에 맞춰봐」)
// 누르면 앱 안에서 화면을 바꾼다 (router navigate · href 는 새 탭 · 길게 누르기용) — 주소를 통째로 다시 열면 태블릿 앱에서 깨질 수 있다
export function HomeLink({ to = '/', up = '과제 현황' }) { const nav = useNavigate(); return <a key="home" href={to} onClick={(e) => { e.preventDefault(); nav(closeTarget(null, to)); }} aria-label={`닫기 · ${up}`} style={{ order: 99, height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 6, flex: 'none', fontSize: 14, fontWeight: 500, textDecoration: 'none', color: '#191F28', background: 'transparent', border: '1px solid #D1D6DB' }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</a>; }
// 시안 화면 머리줄을 Frame 머리줄과 같게 (사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」):
//   높이 64 · 좌우 24 · 흰 바탕 · 아래 줄 #E5E8EB — 제목은 FrameTitle 한 줄, 이동 단추는 S2.soft (44)
// 읽는 답안 머리 · 상태 글 (재검수 2026-11-20 「마감 뒤 미제출 답안이 「제출한 답안」 으로 나옴」): 모범답안 · 제출한 답안 · 마감 뒤 미제출
export const roText = (ctx) => (ctx?.keyMode ? '모범답안' : ctx?.sub?.status === 'submitted' ? '제출한 답안' : '작성 마감 · 제출하지 않은 답안');
export const HDR = { borderBottom: '1px solid #E5E8EB', height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', color: '#191F28' };
export const HDR_BTN = S2.soft({ height: 44, display: 'flex', alignItems: 'center', flex: 'none', textDecoration: 'none' });
export { FrameTitle };
export const savedKinds = (sub) => new Set([...(sub?.overlays || []).map((o) => o.layer), ...((sub?.orgs || []).length ? ['org'] : [])]);
export { MAP_LAYERS };
