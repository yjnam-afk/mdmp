// Routes:
//   /login                      로그인 (pages/Login.jsx — 앱의 보통 로그인 화면 · 학생 · 교관 앱은 그 역할만)
//   /                           첫 화면 (pages/Home.jsx — 학생장교: 내 과제 pages/student/Home.jsx · 교관: 과제 현황)
//   /s/:taskId/:screen          학생장교 screens  (Main · Mission · COA · Wargame · Decision · Order · Overlay · TaskOrg · Library)
//   /i/:taskId/:screen          교관 screens      (InstQueue · Instructor · InstLearn)
//   /k/:taskId/:screen          교관 모범답안: the student screens on the task's 답안지 (same form the AI compares) — from 답안 평가
// Pages added around the prototypes (src/pages): 교관 /i/new · /i/:taskId/Author (과제 출제) · /i/:taskId/Release (결과 공개) ·
// /i/:taskId/QnA (질문 답변) · 학생 /s/:taskId/Result (평가 결과) · /s/:taskId/Learn (학습자료) · /s/:taskId/QnA (교관에게 질문)
// A 방어 task renders the Def* prototype of the same screen. Prototype links (href="COA.dc.html", "DefCOA.dc.html" …) are
// sent to the same screen of the current task; query strings are kept (e.g. Overlay.dc.html?layer=fire&coa=1).
// 앱 나눔 (src/role.js): 학생 앱에는 교관 주소 · 화면이 없다 (/i · /k · /v — app/instructor.jsx 의 instRoutes). 교관 앱 · 브라우저 화면은 모두
import { ask, DialogHost } from './pages/Dialog.jsx';
import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import { onRoute, closeTarget } from './data/backstack.js';
import { GEN } from './screens/registry.jsx';
import './screens/index.js';
import { dropAnswers, totalPending } from './data/answer.js';
import { offlineOn, clearCache } from './data/offline.js';
import { api, setToken } from './data/api.js';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import PwSetup from './pages/PwSetup.jsx';
import LiveNotice from './pages/LiveNotice.jsx';
import NewBuild from './pages/NewBuild.jsx';
import OfflineBar from './pages/OfflineBar.jsx';
import { startLive, stopLive } from './data/live.js';
import { clearReminders } from './data/appNotify.js';
import Result from './pages/student/Result.jsx';
import Learn from './pages/student/Learn.jsx';
import MyLibrary from './pages/student/MyLibrary.jsx';
import { StudentTasks } from './pages/student/Home.jsx';
import LibraryEdit from './pages/student/LibraryEdit.jsx';
import StudentQnA from './pages/student/QnA.jsx';
import Preview from './pages/student/Preview.jsx';
import { Loading, ErrorPage, ErrorBoundary } from './app/shared.jsx';
import { useSession } from './app/useSession.js';
import { useDcLinks } from './app/useDcLinks.js';
import { ROLE_NAME, roleAllowed } from './role.js';
import { StudentPage } from './app/StudentPage.jsx';
// 교관 화면 · 주소 (app/instructor.jsx) — 학생 앱 빌드에서는 빈 것 (vite.config.js @inst)
import { instRoutes } from '@inst';

export default function App() {
  useDcLinks();
  const [user, setUser] = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { const f = () => logout(); window.addEventListener('mdmp:logout-request', f); return () => window.removeEventListener('mdmp:logout-request', f); });
  // 실시간 연동 while logged in
  useEffect(() => { if (user && !user.pwTemp) startLive(); else stopLive(); return () => stopLive(); }, [user?.id, user?.pwTemp]);
  useEffect(() => { if (user === null) clearReminders(); }, [user]); // undefined = 아직 읽는 중 (앱을 켤 때마다 지우면 오프라인에서 예약이 사라진다) · 로그아웃 → 예약 알림 (마감 · 공개) 지움 — 같은 태블릿을 다른 사람이 쓸 수 있다
  // 닫기가 갈 곳 — 연 화면을 쌓는다 (data/backstack)
  useEffect(() => { onRoute(loc.pathname + loc.search, loc.state); }, [loc.key]);
  // 안드로이드 뒤로가기 (재검수 결정 2026-11-20 — 처리가 없어 앱이 그냥 꺼졌다): 앱 (MainActivity) 이 먼저 이것을 부른다.
  //   열린 팝업 → Esc 로 닫기 · 첫 화면 → 'exit' (앱이 「한 번 더 누르면 닫습니다」) · 그 밖 → 「닫기」 와 같은 곳 (backstack)
  useEffect(() => {
    window.mdmpBack = () => {
      const dl = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].pop(); // 맨 위 (마지막에 연) 팝업
      if (dl) {
        const x = dl.querySelector('button[aria-label="닫기"], button[aria-label*="접기"], button[aria-label="취소"]');
        if (x) x.click(); else (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return 'ok';
      }
      if (loc.pathname === '/') return 'exit';
      nav(closeTarget(loc.pathname + loc.search));
      return 'ok';
    };
    return () => { delete window.mdmpBack; };
  }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fresh, setFresh] = useState(0);
  const refresh = () => { dropAnswers(); setFresh((n) => n + 1); };
  if (user === undefined) return <Loading />;
  const logout = async () => {
    if (offlineOn() && totalPending() && !(await ask(`로그아웃할까요?\n서버로 보내지 못한 답안 ${totalPending()}건이 이 단말에 있습니다. 지금 로그아웃하면 다음 로그인 때까지 전송되지 않습니다.`, { ok: '로그아웃' }))) return;
    if (offlineOn()) clearCache();
    try { await api.post('/logout'); } catch { /* ignore */ } setToken(''); dropAnswers(); setUser(null); nav('/login'); };
  if (!user) return <Routes><Route path="*" element={<Login onLogin={(u) => { setUser(u); nav('/'); }} />} /></Routes>;
  // 관리자 웹 · 교관 설정에서 등록 · 초기화한 계정: 첫 로그인 때 새 비밀번호부터 (이 화면만)
  if (user.pwTemp) return <PwSetup user={user} onDone={(u) => { setUser(u); nav('/'); }} onLogout={logout} />;
  // 학생 앱 · 교관 앱은 그 역할 계정만 (로그인 화면이 역할을 보내 서버가 막는다 — 여기는 남아 있던 로그인용)
  if (!roleAllowed(user.role)) return <div style={{ padding: 40, textAlign: 'center', fontFamily: 'inherit' }}><p>{ROLE_NAME[user.role]} 계정은 {ROLE_NAME[user.role]} 앱에서 로그인하세요.</p><button type="button" onClick={logout} style={{ height: 44, padding: '0 16px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: 15, fontFamily: 'inherit' }}>로그아웃</button></div>;
  // 역할 화면: 다른 역할이면 안내 (교관 화면 · 학생장교 화면)
  const inst = (el) => (user.role === 'instructor' ? el : <ErrorPage kind="forbidden" detail="교관 계정으로 로그인해야 볼 수 있습니다." />);
  const stud = (el) => (user.role === 'student' ? el : <ErrorPage kind="forbidden" detail="학생장교 계정으로 로그인해야 볼 수 있습니다." />);
  return (
    <>
    <LiveNotice user={user} onRefresh={refresh} />
    <NewBuild />
    <DialogHost />
    <OfflineBar />
    {/* 화면을 그리다 난 오류는 「화면 오류」 · 주소가 바뀌면 다시 그린다 */}
    <ErrorBoundary key={loc.pathname}>
    <Routes key={fresh}>
      <Route path="/" element={<Home key={user.id} user={user} onLogout={logout} />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      {instRoutes(user, inst)}
      <Route path="/s/tasks" element={stud(<StudentTasks />)} />{/* 첫 화면 과제 목록 「모두 보기 ›」 */}
      <Route path="/s/library" element={stud(<MyLibrary />)} />
      <Route path="/s/library/:id" element={stud(<LibraryEdit />)} />{/* 보관함 사본 편집 */}{/* 이름 메뉴 › 도/서식 보관함 */}
      {/* 보관함은 하나 — 3단계 「보관함에서 불러오기」 도 이름 메뉴의 도/서식 보관함으로 (사용자 2026-11-16 「아직도 도서식 보관함과 방책 내 보관함과 내용이 달라」) · 닫으면 연 단계로 */}
      <Route path="/s/:taskId/Library" element={<Navigate to="/s/library" replace />} />
      <Route path="/s/:taskId/Result" element={stud(<Result user={user} />)} />
      <Route path="/s/:taskId/Learn" element={stud(<Learn user={user} />)} />
      <Route path="/s/:taskId/QnA" element={stud(<StudentQnA user={user} />)} />
      <Route path="/s/:taskId/Preview" element={stud(<Preview />)} />
      <Route path="/s/:taskId/:screen" element={stud(<StudentPage user={user} />)} />
      <Route path="/l/:taskId/:subId/:screen" element={stud(<StudentPage user={user} viewMode learnView />)} />
      <Route path="/p/:name" element={<Proto />} />
      {/* 없는 주소: 처음 화면으로 말없이 돌리지 않고 오류 화면 (사용자 2026-11-13) */}
      <Route path="*" element={<ErrorPage kind="notFound" />} />
    </Routes>
    </ErrorBoundary>
    </>
  );
}

// the bare prototype screens (no data) — for visual comparison with the advisors' files
function Proto() {
  const { name } = useParams();
  const S = GEN[name];
  return S ? <div className="screen"><S /></div> : <ErrorPage kind="notFound" />;
}
