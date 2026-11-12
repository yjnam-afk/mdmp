// Routes:
//   /login                      로그인 (screens/Login.jsx — Login prototype · 아이디 · 비밀번호, 역할은 계정으로 판별)
//   /                           첫 화면 (pages/Home.jsx — 학생장교: StudentHome prototype 내 과제 · 교관: 과제 현황)
//   /s/:taskId/:screen          학생장교 screens  (Main · Mission · COA · Wargame · Decision · Order · Overlay · TaskOrg · Library)
//   /i/:taskId/:screen          교관 screens      (InstQueue · Instructor · InstLearn)
//   /k/:taskId/:screen          교관 모범답안: the student screens on the task's 답안지 (same form the AI compares) — from 답안 평가
// Pages added around the prototypes (src/pages): 교관 /i/new · /i/:taskId/Author (과제 출제) · /i/:taskId/Release (결과 공개) ·
// /i/:taskId/QnA (질문 답변) · 학생 /s/:taskId/Result (평가 결과) · /s/:taskId/Learn (학습자료) · /s/:taskId/QnA (교관에게 질문)
// A 방어 task renders the Def* prototype of the same screen. Prototype links (href="COA.dc.html", "DefCOA.dc.html" …) are
// sent to the same screen of the current task; query strings are kept (e.g. Overlay.dc.html?layer=fire&coa=1).
import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams } from 'react-router-dom';
import { GEN } from './screens/registry.jsx';
import './screens/index.js';
import { dropAnswers, totalPending } from './data/answer.js';
import { offlineOn, clearCache } from './data/offline.js';
import { api, setToken } from './data/api.js';
import Home, { InstTasks } from './pages/Home.jsx';
import Login from './screens/Login.jsx';
import PwSetup from './pages/PwSetup.jsx';
import LiveNotice from './pages/LiveNotice.jsx';
import NewBuild from './pages/NewBuild.jsx';
import OfflineBar from './pages/OfflineBar.jsx';
import { startLive, stopLive } from './data/live.js';
import InstAuthor from './screens/InstAuthor.jsx';
import Release from './pages/inst/Release.jsx';
import Settings from './pages/inst/Settings.jsx';
import InstQnA from './pages/inst/QnA.jsx';
import Result from './pages/student/Result.jsx';
import Learn from './pages/student/Learn.jsx';
import StudentQnA from './pages/student/QnA.jsx';
import { Loading, Problem } from './app/shared.jsx';
import { useSession } from './app/useSession.js';
import { useDcLinks } from './app/useDcLinks.js';
import { StudentPage } from './app/StudentPage.jsx';
import { InstructorPage } from './app/InstructorPage.jsx';

export default function App() {
  useDcLinks();
  const [user, setUser] = useSession();
  const nav = useNavigate();
  useEffect(() => { const f = () => logout(); window.addEventListener('mdmp:logout-request', f); return () => window.removeEventListener('mdmp:logout-request', f); });
  // 실시간 연동 while logged in
  useEffect(() => { if (user && !user.pwTemp) startLive(); else stopLive(); return () => stopLive(); }, [user?.id, user?.pwTemp]);
  const [fresh, setFresh] = useState(0);
  const refresh = () => { dropAnswers(); setFresh((n) => n + 1); };
  if (user === undefined) return <Loading />;
  const logout = async () => {
    if (offlineOn() && totalPending() && !window.confirm(`서버로 보내지 못한 답안 ${totalPending()}건이 이 단말에 있습니다. 지금 로그아웃하면 다음 로그인 때까지 전송되지 않습니다. 로그아웃할까요?`)) return;
    if (offlineOn()) clearCache();
    try { await api.post('/logout'); } catch { /* ignore */ } setToken(''); dropAnswers(); setUser(null); nav('/login'); };
  if (!user) return <Routes><Route path="*" element={<Login onLogin={(u) => { setUser(u); nav('/'); }} />} /></Routes>;
  // 관리자 웹 · 교관 설정에서 등록 · 초기화한 계정: 첫 로그인 때 새 비밀번호부터 (이 화면만)
  if (user.pwTemp) return <PwSetup user={user} onDone={(u) => { setUser(u); nav('/'); }} onLogout={logout} />;
  // 역할 화면: 다른 역할이면 안내 (교관 화면 · 학생장교 화면)
  const inst = (el) => (user.role === 'instructor' ? el : <Problem text="교관 화면입니다" />);
  const stud = (el) => (user.role === 'student' ? el : <Problem text="학생장교 화면입니다" />);
  return (
    <>
    <LiveNotice user={user} onRefresh={refresh} />
    <NewBuild />
    <OfflineBar />
    <Routes key={fresh}>
      <Route path="/" element={<Home key={user.id} user={user} onLogout={logout} />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/i/settings/:tab?" element={inst(<Settings />)} />
      <Route path="/i/rubrics" element={<Navigate to="/i/settings/rubrics" replace />} />
      <Route path="/i/new" element={inst(<InstAuthor user={user} />)} />
      <Route path="/i/:taskId/Author" element={inst(<InstAuthor user={user} />)} />
      <Route path="/i/:taskId/Release" element={inst(<Release user={user} />)} />
      <Route path="/i/tasks" element={inst(<InstTasks />)} />
      <Route path="/i/questions" element={inst(<InstQnA user={user} />)} />
      <Route path="/i/:taskId/QnA" element={inst(<InstQnA user={user} />)} />
      <Route path="/s/:taskId/Result" element={stud(<Result user={user} />)} />
      <Route path="/s/:taskId/Learn" element={stud(<Learn user={user} />)} />
      <Route path="/s/:taskId/QnA" element={stud(<StudentQnA user={user} />)} />
      <Route path="/v/:taskId/:subId/:screen" element={inst(<StudentPage user={user} viewMode />)} />
      <Route path="/k/:taskId/:screen" element={inst(<StudentPage user={user} keyMode />)} />
      <Route path="/s/:taskId/:screen" element={stud(<StudentPage user={user} />)} />
      <Route path="/i/:taskId/:screen" element={inst(<InstructorPage user={user} />)} />
      <Route path="/p/:name" element={<Proto />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}

// the bare prototype screens (no data) — for visual comparison with the advisors' files
function Proto() {
  const { name } = useParams();
  const S = GEN[name];
  return S ? <div className="screen"><S /></div> : <Problem text={'없는 화면: ' + name} />;
}
