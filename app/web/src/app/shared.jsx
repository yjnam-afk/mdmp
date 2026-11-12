// App 의 화면들이 함께 쓰는 것: 역할별 화면 이름 · 시안 이름 (Def*) · 불러오는 중 / 문제 안내 · 주소 질의
import { useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';

export const STUDENT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order', 'Overlay', 'TaskOrg', 'Library'];
export const INSTRUCTOR_SCREENS = ['InstQueue', 'Instructor', 'InstLearn'];
export const baseName = (n) => n.replace(/^Def(?!ault)/, '');
export const protoName = (screen, type) => (type === 'def' ? 'Def' + screen : screen);

const page = { fontFamily: "Pretendard, 'Pretendard Variable', system-ui, 'Malgun Gothic', sans-serif", color: '#191F28' };

export const Loading = ({ text = '불러오는 중…' }) => <div style={{ ...page, padding: 40, textAlign: 'center', color: '#4E5968' }}>{text}</div>;
export const Problem = ({ text }) => <div style={{ ...page, padding: 40, textAlign: 'center' }}><p>{text}</p><Link to="/">과제 선택으로</Link></div>;

export function useQuery() { const loc = useLocation(); return useMemo(() => Object.fromEntries(new URLSearchParams(loc.search)), [loc.search]); }
