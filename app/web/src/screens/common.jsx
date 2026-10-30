// Small pieces shared by wired screens. Styles copy the prototype's palette / type so added content blends in.
import { MAP_LAYERS } from '../../../shared/mdmp.js';

export const C = { ink: '#1A211D', sub: '#59625C', line: '#D3D8D0', input: '#C2C9BF', green: '#4A6B2F', greenL: '#F1F5EC', dark: '#1F2A24', warn: '#9A5B00', red: '#8C1D17', bg: '#ECEEE9' };
export const sansKR = "'IBM Plex Sans KR', sans-serif";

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
        {onClose && <button onClick={onClose} style={{ height: 36, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 12 }}>접기</button>}
      </div>
      {children}
    </div>
  );
}
export const Pre = ({ text, max = 260 }) => <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, color: C.ink, maxHeight: max, overflowY: 'auto', background: '#F7F8F5', borderRadius: 8, padding: '8px 10px' }}>{text}</div>;

// pressed look for prototype secondary buttons (the prototype's "on" palette)
export const pressed = (on) => (on ? { background: C.greenL, border: `1.5px solid ${C.green}`, fontWeight: 700 } : {});

// saved kinds of 도/서식 (map layers + 'org')
// 교관 screens: 「과제 현황」 header link back to the 첫 화면, placed before 답안 목록 as in the newer prototypes (../참고)
// 교관 화면 머리줄 이동 단추 한 벌 (과제 출제 · 답안 목록 · 답안 평가 · 학습자료 · 결과 공개 · 질문 답변) — 시안 화면 (답안 목록 · 평가 · 학습자료) 에
// 없는 것만 더한다: lead = 앞 (과제 출제), tail = 뒤 (결과 공개 · 질문 답변). 결과 공개 · 질문 답변 화면 (pages/ui Frame) 은 menu 로 같은 한 벌
export const INST_MENU = (id) => [['과제 출제', `/i/${id}/Author`], ['답안 목록', `/i/${id}/InstQueue`], ['답안 평가', `/i/${id}/Instructor`], ['학습자료', `/i/${id}/InstLearn`], ['결과 공개', `/i/${id}/Release`], ['질문 답변', `/i/${id}/QnA`]];
const instLink = ([l, to]) => <a key={l} href={to} style={{ height: 44, padding: '0 14px', boxSizing: 'border-box', borderRadius: 8, display: 'flex', alignItems: 'center', flex: 'none', fontSize: 14, fontWeight: 500, textDecoration: 'none', color: '#E6EAE2', background: 'transparent', border: '1px solid #5A685F' }}>{l}</a>;
export const InstLinks = ({ id, part }) => INST_MENU(id).filter(([l]) => (part === 'lead' ? l === '과제 출제' : l === '결과 공개' || l === '질문 답변')).map(instLink);
// 교관 머리줄의 나가기 = 학생 화면 (평가 결과 · 학습자료 · 질문 — pages/ui Frame) 과 같은 오른쪽 끝 「✕ 닫기」 (교관 2026-10-30 「UI나 전체 구조를 학생꺼에 맞춰봐」)
export const HomeLink = () => <a key="home" href="/" aria-label="닫기 · 과제 현황" style={{ order: 99, height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 6, flex: 'none', fontSize: 14, fontWeight: 500, textDecoration: 'none', color: '#E6EAE2', background: 'transparent', border: '1px solid #5A685F' }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</a>;
export const savedKinds = (sub) => new Set([...(sub?.overlays || []).map((o) => o.layer), ...((sub?.orgs || []).length ? ['org'] : [])]);
export { MAP_LAYERS };
