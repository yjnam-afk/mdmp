// Routes:
//   /login                      로그인 (screens/Login.jsx — Login prototype · 군번 · 비밀번호, 역할은 계정으로 판별)
//   /                           첫 화면 (pages/Home.jsx — 학생장교: StudentHome prototype 내 과제 · 교관: 과제 현황)
//   /s/:taskId/:screen          학생장교 screens  (Main · Mission · COA · Wargame · Decision · Order · Overlay · TaskOrg · Library)
//   /i/:taskId/:screen          교관 screens      (InstQueue · Instructor · InstLearn)
//   /k/:taskId/:screen          교관 모범답안: the student screens on the task's 답안지 (same form the AI compares) — from 답안 평가
// Pages added around the prototypes (src/pages): 교관 /i/new · /i/:taskId/Author (과제 출제) · /i/:taskId/Release (결과 공개) ·
// /i/:taskId/QnA (질문 답변) · 학생 /s/:taskId/Result (평가 결과) · /s/:taskId/Learn (학습자료) · /s/:taskId/QnA (교관에게 질문)
// A 방어 task renders the Def* prototype of the same screen. Prototype links (href="COA.dc.html", "DefCOA.dc.html" …) are
// sent to the same screen of the current task; query strings are kept (e.g. Overlay.dc.html?layer=fire&coa=1).
import { useEffect, useMemo, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { SCREENS, GEN } from './screens/registry.jsx';
import './screens/index.js';
import { ScreenCtx } from './data/ctx.js';
import { useAnswer, dropAnswers } from './data/answer.js';
import { api, getToken, setToken } from './data/api.js';
import Home from './pages/Home.jsx';
import Login from './screens/Login.jsx';
import LiveNotice from './pages/LiveNotice.jsx';
import NewBuild from './pages/NewBuild.jsx';
import { startLive, stopLive } from './data/live.js';
import InstAuthor from './screens/InstAuthor.jsx';
import Release from './pages/inst/Release.jsx';
import InstQnA from './pages/inst/QnA.jsx';
import Result from './pages/student/Result.jsx';
import Learn from './pages/student/Learn.jsx';
import StudentQnA from './pages/student/QnA.jsx';
import ProblemPane from './pages/student/ProblemPane.jsx';
// 반 가르기: 문제지 (왼쪽 · 세로면 위) + 답안지 (그 단계 화면) — 1~7단계 화면 · 도/서식 편집기 (Overlay · TaskOrg) 와 보관함은 전체 폭
const SPLIT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order'];
const RAIL_STEP = { Main: '1', Mission: '2', COA: '3', Wargame: '4', Decision: '5', Approve: '6', Order: '7' }; // 시안의 <Rail active> 와 같다

export const STUDENT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order', 'Overlay', 'TaskOrg', 'Library'];
export const INSTRUCTOR_SCREENS = ['InstQueue', 'Instructor', 'InstLearn'];
const baseName = (n) => n.replace(/^Def(?!ault)/, '');
const protoName = (screen, type) => (type === 'def' ? 'Def' + screen : screen);

// ── session
function useSession() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    const out = () => { setUser(null); dropAnswers(); };
    window.addEventListener('mdmp:logout', out);
    if (!getToken()) setUser(null);
    else api.get('/me').then(setUser).catch(() => setUser(null));
    return () => window.removeEventListener('mdmp:logout', out);
  }, []);
  return [user, setUser];
}

// prototype link → route of the current task
function useDcLinks() {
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
      nav(`/${area}/${cur[2]}/${screen}${m[2] || ''}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nav, loc.pathname]);
}

const page = { fontFamily: "'IBM Plex Sans KR', system-ui, 'Malgun Gothic', sans-serif", color: '#1A211D' };

const Loading = ({ text = '불러오는 중…' }) => <div style={{ ...page, padding: 40, textAlign: 'center', color: '#59625C' }}>{text}</div>;
const Problem = ({ text }) => <div style={{ ...page, padding: 40, textAlign: 'center' }}><p>{text}</p><Link to="/">과제 선택으로</Link></div>;

function useQuery() { const loc = useLocation(); return useMemo(() => Object.fromEntries(new URLSearchParams(loc.search)), [loc.search]); }

// keyMode: the instructor writing the 답안지 in the same screens (닫기 → 과제 출제 › 답안지)
function StudentPage({ user, keyMode = false }) {
  const { taskId, screen } = useParams();
  const query = useQuery();
  const nav = useNavigate();
  const A = useAnswer(taskId, keyMode);
  if (A.loading) return <Loading />;
  if (A.error) return <Problem text={A.error.message} />;
  if (!STUDENT_SCREENS.includes(screen)) return <Problem text="없는 화면입니다" />;
  const S = SCREENS[protoName(screen, A.task.type)];
  // 반 가르기 (styles.css .split): 문제지 반쪽 + 답안지 반쪽 — 그 밖 (도/서식 편집기 · 보관함) 은 전체 폭 (가로 2열 .l2 는 보관함 빼고)
  const split = SPLIT_SCREENS.includes(screen);
  // 도/서식 편집기 (Overlay) 는 편집기 자체가 화면을 채운다 — 2열 흐름 없음 (교관 2026-10-29 「편집기 툴 그대로 쓰면 안 돼, 전체를」)
  const l2 = screen === 'Library' || screen === 'Overlay' || split ? '' : ' l2';
  // 답안지 모드의 닫기: 연 곳으로 (과제 출제 3단계 산출물 · 답안 평가) — 연 쪽이 sessionStorage 에 적어 둔다 (keyBack)
  let back = `/i/${taskId}/InstQueue`;
  try { back = sessionStorage.getItem('mdmp.keyBack.' + taskId) || back; } catch { /* 비공개 창 */ }
  const ctx = {
    role: 'student', keyMode, split, user, task: A.task, sub: A.sub, store: A.store, save: A.save, params: query, screen,
    readOnly: keyMode ? A.task.status === 'released' : A.sub.status === 'submitted' || A.task.status !== 'open',
    nav: (to, q) => nav(`/${keyMode ? 'k' : 's'}/${taskId}/${to}${q ? '?' + new URLSearchParams(q) : ''}`),
    home: () => nav(keyMode ? back : '/'), homeHref: keyMode ? back : '/'
  };
  const page = <S key={screen + JSON.stringify(query)} />;
  // 반 가르기의 단계 바: 화면 전체 폭 위에 한 번 (교관 2026-10-29 「탑바가 이런식이 맞나」 — 답안지 반쪽에만 붙어 있었다);
  // 단계 화면 안의 제 단계 바는 screens/Rail.jsx 가 숨긴다 (full 이 아닌 것)
  const TopRail = SCREENS[protoName('Rail', A.task.type)];
  return (
    <ScreenCtx.Provider value={ctx}>
      <div className={'screen scr-' + screen + l2 + (split ? ' split split-' + screen : '')}>
        {split ? <><TopRail active={RAIL_STEP[screen]} full /><div className="split-row"><ProblemPane task={A.task} sub={A.sub} coa={query.coa} step={RAIL_STEP[screen]} /><div className="split-main">{page}</div></div></> : page}
      </div>
    </ScreenCtx.Provider>
  );
}

function InstructorPage({ user }) {
  const { taskId, screen } = useParams();
  const query = useQuery();
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { setTask(null); api.get(`/tasks/${taskId}`).then(setTask).catch(setErr); }, [taskId]);
  if (err) return <Problem text={err.message} />;
  if (!task) return <Loading />;
  if (!INSTRUCTOR_SCREENS.includes(screen)) return <Problem text="없는 화면입니다" />;
  const S = SCREENS[protoName(screen, task.type)];
  const ctx = {
    role: 'instructor', user, task, params: query, screen,
    nav: (to, q) => nav(`/i/${taskId}/${to}${q ? '?' + new URLSearchParams(q) : ''}`), home: () => nav('/')
  };
  return <ScreenCtx.Provider value={ctx}><div className="screen l2"><S key={screen + JSON.stringify(query)} /></div></ScreenCtx.Provider>;
}

export default function App() {
  useDcLinks();
  const [user, setUser] = useSession();
  const nav = useNavigate();
  useEffect(() => { const f = () => logout(); window.addEventListener('mdmp:logout-request', f); return () => window.removeEventListener('mdmp:logout-request', f); });
  // 실시간 연동 while logged in
  useEffect(() => { if (user) startLive(); else stopLive(); return () => stopLive(); }, [user?.id]);
  const [fresh, setFresh] = useState(0);
  const refresh = () => { dropAnswers(); setFresh((n) => n + 1); };
  if (user === undefined) return <Loading />;
  const logout = async () => { try { await api.post('/logout'); } catch { /* ignore */ } setToken(''); dropAnswers(); setUser(null); nav('/login'); };
  if (!user) return <Routes><Route path="*" element={<Login onLogin={(u) => { setUser(u); nav('/'); }} />} /></Routes>;
  return (
    <>
    <LiveNotice user={user} onRefresh={refresh} />
    <NewBuild />
    <Routes key={fresh}>
      <Route path="/" element={<Home key={user.id} user={user} onLogout={logout} />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/i/new" element={user.role === 'instructor' ? <InstAuthor user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/:taskId/Author" element={user.role === 'instructor' ? <InstAuthor user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/:taskId/Release" element={user.role === 'instructor' ? <Release user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/:taskId/QnA" element={user.role === 'instructor' ? <InstQnA user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/s/:taskId/Result" element={user.role === 'student' ? <Result user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/s/:taskId/Learn" element={user.role === 'student' ? <Learn user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/s/:taskId/QnA" element={user.role === 'student' ? <StudentQnA user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/k/:taskId/:screen" element={user.role === 'instructor' ? <StudentPage user={user} keyMode /> : <Problem text="교관 화면입니다" />} />
      <Route path="/s/:taskId/:screen" element={user.role === 'student' ? <StudentPage user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/i/:taskId/:screen" element={user.role === 'instructor' ? <InstructorPage user={user} /> : <Problem text="교관 화면입니다" />} />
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
