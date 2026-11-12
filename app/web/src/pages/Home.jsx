// 첫 화면: 학생장교 = 내 과제 (screens/StudentHome.jsx — StudentHome 시안) · 교관 = 과제 현황 (pages/inst/Home.jsx — 교관 앱 · 브라우저 화면에만, @inst)
import StudentHome from '../screens/StudentHome.jsx';
import { InstructorHome } from '@inst';

export default function Home({ user, onLogout }) {
  return user.role === 'student' || !InstructorHome ? <StudentHome user={user} onLogout={onLogout} /> : <InstructorHome user={user} onLogout={onLogout} />;
}
