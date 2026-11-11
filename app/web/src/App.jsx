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
import { useEffect, useMemo, useRef, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { SCREENS, GEN } from './screens/registry.jsx';
import './screens/index.js';
import { ScreenCtx } from './data/ctx.js';
import { useAnswer, dropAnswers, totalPending, syncAll } from './data/answer.js';
import { offlineOn, prefetchAll, clearCache } from './data/offline.js';
import { api, getToken, setToken } from './data/api.js';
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
import ProblemPane, { PaneLine, ProblemStrip, usePaneSize } from './pages/student/ProblemPane.jsx';
import MapPane from './pages/student/MapPane.jsx';
// 반 가르기: 문제지 (왼쪽 · 세로면 위) + 답안지 (그 단계 화면) — 1~7단계 화면 · 도/서식 편집기 (Overlay · TaskOrg) 와 보관함은 전체 폭
const SPLIT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order'];
// 지도 칸이 있는 단계 (aetem 틀: 왼쪽 지도 칸 = 편집기 그대로 · 오른쪽 서식 칸 — 교관 2026-10-30): 문제지와 같은 자리를 번갈아 쓴다
const MAP_SCREENS = ['COA', 'Wargame', 'Decision', 'Approve']; // 5 · 6단계도 (교관 2026-10-30 「방책비교 · 방책승인까지 모두 방책이 보여야」) — 칸 머리줄에서 방책을 고른다
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 비공개 창 */ } };
const RAIL_STEP = { Main: '1', Mission: '2', COA: '3', Wargame: '4', Decision: '5', Approve: '6', Order: '7' }; // 시안의 <Rail active> 와 같다

export const STUDENT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order', 'Overlay', 'TaskOrg', 'Library'];
export const INSTRUCTOR_SCREENS = ['InstQueue', 'Instructor', 'InstLearn'];
const baseName = (n) => n.replace(/^Def(?!ault)/, '');
const protoName = (screen, type) => (type === 'def' ? 'Def' + screen : screen);

// ── session
function useSession() {
  // (아래 useEffect) 앱: 로그인되면 앞으로 열 화면의 자료까지 단말에 내려받는다
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    const out = () => { setUser(null); dropAnswers(); };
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
      // 모범답안 칸 안 (embed=1) 이면 단계를 넘겨도 칸 안에
      const q = new URLSearchParams((m[2] || '').replace(/^\?/, ''));
      if (area === 'k' && new URLSearchParams(loc.search).get('embed') === '1') q.set('embed', '1');
      const qs = q.toString();
      nav(`/${area}/${cur[2]}/${screen}${qs ? '?' + qs : ''}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nav, loc.pathname, loc.search]);
}

const page = { fontFamily: "Pretendard, 'Pretendard Variable', system-ui, 'Malgun Gothic', sans-serif", color: '#191F28' };

const Loading = ({ text = '불러오는 중…' }) => <div style={{ ...page, padding: 40, textAlign: 'center', color: '#4E5968' }}>{text}</div>;
const Problem = ({ text }) => <div style={{ ...page, padding: 40, textAlign: 'center' }}><p>{text}</p><Link to="/">과제 선택으로</Link></div>;

function useQuery() { const loc = useLocation(); return useMemo(() => Object.fromEntries(new URLSearchParams(loc.search)), [loc.search]); }

// keyMode: the instructor writing the 답안지 in the same screens (닫기 → 과제 출제 › 답안지)
// viewMode: 교관이 학생 답안을 학생 화면 그대로 (읽기 전용) — 답안 평가 「학생 원본 보기」 (사용자 2026-11-11 「학생 답안지」)
function StudentPage({ user, keyMode = false, viewMode = false }) {
  const { taskId, screen, subId } = useParams();
  const query = useQuery();
  const nav = useNavigate();
  const A = useAnswer(taskId, keyMode, viewMode ? subId : null);
  // 답안 평가 왼쪽 칸 안 (iframe · /v/…?embed=1): 학생이 입력한 화면 그대로 — 단계 바 · 제목 줄 · 문제지 없이 (사용자 2026-11-11 「그냥 입력한대로 그대로」)
  const bare = viewMode && query.embed === '1';
  const hasMap = MAP_SCREENS.includes(screen);
  // 3단계부터: 편집기 + 서식이 한 화면 (가운데 경계 없음) · 문제지는 편집기 머리줄의 「문제지」 단추로 꼭 볼 때만 — 편집기 자리 위로 덮고 「닫기」로 편집기
  //   (교관 2026-10-30 「가운데 문제지 버튼 이상 · 한 화면이어야」 「방책 관련은 한 페이지를 다 이용」)
  const [ppOpen, setPpOpen] = useState(false);
  const [ppSize, setPpSize] = usePaneSize(taskId); // 문제지 폭 · 높이 (ProblemPane 이 기억한 값)
  useEffect(() => { setPpOpen(false); }, [screen]);
  const [mapLayer, setMapLayer] = useState('friendly');
  const [mapCoa, setMapCoa] = useState('');
  // 편집기 머리줄의 방책 탭 → 화면 (서식) 에 알린다: 화면이 제 단계 고리 (onPick · onAdd) 를 여기 건다 (단계마다 따로)
  const hooksRef = useRef({});
  // 방책 길게 누르기 → 작업 시트 · 삭제 → 「되돌리기」 띠 5초 → 실제 삭제 (모바일 방식 — 확인 창 없음)
  const [coaSheet, setCoaSheet] = useState(null);
  const [pendingDel, setPendingDel] = useState(null);
  const delTimer = useRef(null);
  const startDelRef = useRef(null);
  const [toast, setToast] = useState('');
  // 되돌리기 띠 (줄 삭제 등): ctx.snack(글, 되돌리기) — 5초
  const [snack, setSnack] = useState(null);
  useEffect(() => { if (!snack) return undefined; const t = setTimeout(() => setSnack(null), 5000); return () => clearTimeout(t); }, [snack]);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t); }, [toast]);
  const coasOfSub = (sub) => { const c = sub?.steps?.coa?.coas; return Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; };
  // 단계에 들어올 때 지도 칸의 방책 = 그 단계가 보는 방책 (4단계: 워게임 중인 방책 · 3단계: 마지막에 고른 방책)
  useEffect(() => {
    if (!A.sub || !hasMap) return;
    const coas = coasOfSub(A.sub);
    // 고른 방책은 3 ~ 6단계 내내 그대로 (교관 2026-10-30 「눌려있는 방책이 계속 유지되게」) — 한 기억 (mdmp.coaSel.<답안>) 을 모든 단계가 쓴다
    const want = String(query.coa || lsGet('mdmp.coaSel.' + A.sub.id) || (screen === 'Wargame' ? A.sub.steps?.war?.coa : screen === 'Decision' || screen === 'Approve' ? A.sub.steps?.dec?.approved : '') || '');  // 4단계는 화면이 쓰는 방책 (저장된 war.coa) 을 먼저 — 오른쪽 방책 탭과 왼쪽 편집기가 엇갈리지 않게
    const k = coas.includes(want) ? want : coas[0];
    setMapCoa(k);
    hooksRef.current[screen]?.onPick?.(k); // 서식도 같은 방책으로
  }, [screen, A.sub?.id, hasMap]); // eslint-disable-line react-hooks/exhaustive-deps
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
    role: 'student', keyMode, split: split && !bare, bare, user, task: A.task, sub: A.sub, store: A.store, save: A.save, params: query, screen,
    readOnly: viewMode ? true : keyMode ? A.task.status === 'released' : A.sub.status === 'submitted' || A.task.status !== 'open', viewMode,
    // embed=1: 과제 출제 › 모범답안 칸 안 (iframe) — 단계를 넘겨도 칸 안에 머문다 · 닫기 없음 (교관 2026-10-30 「모범답안 쓰기 누르면 학생한테 가면 안 되지」)
    embed: keyMode && query.embed === '1',
    nav: (to, q) => { const p = new URLSearchParams(q || {}); if ((keyMode || viewMode) && query.embed === '1') p.set('embed', '1'); const qs = p.toString(); nav(viewMode ? `/v/${taskId}/${subId}/${to}${qs ? '?' + qs : ''}` : `/${keyMode ? 'k' : 's'}/${taskId}/${to}${qs ? '?' + qs : ''}`); },
    snack: (text, undo) => setSnack({ text, undo, id: Date.now() }),
    home: () => (keyMode && query.embed === '1' ? window.parent.postMessage({ type: 'mdmp-key-close' }, window.location.origin) : nav(viewMode ? `/i/${taskId}/Instructor?sub=${subId}` : keyMode ? back : '/')), homeHref: viewMode ? `/i/${taskId}/Instructor?sub=${subId}` : keyMode ? back : '/',
    // 지도 칸 (3 · 4단계): 화면이 방책 · 층을 고르면 여기로 알린다 — 칸은 그 방책 · 층의 편집기를 띄운다
    mapPane: hasMap ? (() => {
      const hooks = (hooksRef.current[screen] ||= {});
      return {
        coa: mapCoa, layer: mapLayer, pickable: true, hooks,
        setCoa: (k) => { setMapCoa(String(k)); lsSet('mdmp.coaSel.' + A.sub.id, String(k)); }, setLayer: (l) => setMapLayer(l),
        // 머리줄 탭: 칸의 방책 + 서식의 방책 (교관 2026-10-30 — 방책 고르는 곳은 하나)
        select: (k) => { setMapCoa(String(k)); lsSet('mdmp.coaSel.' + A.sub.id, String(k)); hooks.onPick?.(String(k)); },
        addable: screen === 'COA' && !keyMode && !(A.sub.status === 'submitted' || A.task.status !== 'open'), // 모범답안은 방책 하나 — 추가 없음
        add: () => hooks.onAdd?.(),
        // 길게 누르기 메뉴 (3단계) · 지우는 중인 방책은 탭에서 뺀다
        menu: screen === 'COA' && !keyMode ? (k) => setCoaSheet(String(k)) : null,
        pendingDel
      };
    })() : null,
  };
  const page = <S key={screen + JSON.stringify(query)} />;
  const coaList = coasOfSub(A.sub);
  const startDel = (k) => {
    setCoaSheet(null);
    if (coaList.length - (pendingDel ? 1 : 0) <= 2) { setToast('방책은 둘 이상 남겨야 합니다'); return; }
    const hooks = hooksRef.current.COA || {};
    if (String(mapCoa) === k) { const next = coaList.find((x) => x !== k && x !== pendingDel); if (next) { setMapCoa(next); hooks.onPick?.(next); } }
    clearTimeout(delTimer.current);
    setPendingDel(k);
    delTimer.current = setTimeout(() => { setPendingDel(null); hooks.onDel?.(k, true); }, 5000);
  };
  startDelRef.current = startDel;
  const undoDel = () => { clearTimeout(delTimer.current); setPendingDel(null); };
  const mobileUi = (
    <>
      {coaSheet && (
        <div className="m-scrim" onClick={() => setCoaSheet(null)}>
          <div className="m-sheet" role="dialog" aria-label={'방책 ' + coaSheet} onClick={(e) => e.stopPropagation()}>
            <div className="m-sheet-ti">방책 {coaSheet}</div>
            <button type="button" className="m-sheet-it m-danger" onClick={() => startDel(coaSheet)}>삭제</button>
            <button type="button" className="m-sheet-it" onClick={() => setCoaSheet(null)}>취소</button>
          </div>
        </div>
      )}
      {pendingDel && <div className="m-snack" role="status"><span>방책 {pendingDel} 삭제됨</span><button type="button" onClick={undoDel}>되돌리기</button></div>}
      {!pendingDel && toast && <div className="m-snack" role="status"><span>{toast}</span></div>}
      {!pendingDel && !toast && snack && <div key={snack.id} className="m-snack" role="status"><span>{snack.text}</span>{snack.undo ? <button type="button" onClick={() => { snack.undo(); setSnack(null); }}>되돌리기</button> : null}</div>}
    </>
  );
  // 반 가르기의 단계 바: 화면 전체 폭 위에 한 번 (교관 2026-10-29 「탑바가 이런식이 맞나」 — 답안지 반쪽에만 붙어 있었다);
  // 단계 화면 안의 제 단계 바는 screens/Rail.jsx 가 숨긴다 (full 이 아닌 것)
  const TopRail = SCREENS[protoName('Rail', A.task.type)];
  if (bare) return (
    <ScreenCtx.Provider value={ctx}>
      <div className={'screen bare scr-' + screen}>
        {/* 3 · 4 · 5~6단계: 학생이 그린 지도 (보기만) 를 서식 위에 — 반 가르기 칸 규칙 (.screen.split .map-col) 을 그대로 쓰려고 같은 틀로 감싼다 */}
        {hasMap && <div className="screen split bare-map"><div className="split-row"><MapPane coa={mapCoa || coasOfSub(A.sub)[0]} layer={mapLayer} onLayer={setMapLayer} back={screen} size={ppSize} /></div></div>}
        {page}
      </div>
    </ScreenCtx.Provider>
  );
  return (
    <ScreenCtx.Provider value={ctx}>
      <div className={'screen scr-' + screen + l2 + (split ? ' split split-' + screen : '')}>
        {split ? <><TopRail active={RAIL_STEP[screen]} full /><div className="split-row">
          {/* 왼쪽 칸 (모든 단계 같은 규칙 — 교관 2026-10-30 「UI 통일성」): 짙은 머리줄 · 같은 폭 · 경계는 얇은 선 (끌면 폭).
              1 · 2단계 = 문제지 (늘 펼침) · 3단계부터 = 방책도 편집기, 문제지는 편집기 머리줄 「문제지」 로 같은 자리 · 같은 머리줄로 덮어 열고 「✕ 닫기」 */}
          {hasMap ? <>
            {/* 3단계부터: 왼쪽 끝 띠 「문제지 ▸」 (1 · 2단계 접힘과 같은 띠) + 편집기 — 펼치면 문제지가 띠 · 편집기 자리를 1 · 2단계와 같은 폭으로 덮고 「◂ 접기」 로 닫는다 */}
            <ProblemStrip onOpen={() => setPpOpen(true)} />
            <MapPane coa={mapCoa || coasOfSub(A.sub)[0]} layer={mapLayer} onLayer={setMapLayer} back={screen} size={ppSize} />
            {ppOpen && <div className="pp-over" role="dialog" aria-label="문제지" style={{ '--pp-w': ppSize.w + '%', '--pp-h': ppSize.h + '%' }}><ProblemPane task={A.task} onFold={() => setPpOpen(false)} /></div>}
          </> : <ProblemPane task={A.task} size={ppSize} onFold={(v) => setPpSize('fold', v, true)} />}
          {hasMap || !ppSize.fold ? <PaneLine onSize={setPpSize} /> : null}
          <div className="split-main">{page}</div></div>{mobileUi}</> : page}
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
  return (
    <>
    <LiveNotice user={user} onRefresh={refresh} />
    <NewBuild />
    <OfflineBar />
    <Routes key={fresh}>
      <Route path="/" element={<Home key={user.id} user={user} onLogout={logout} />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/i/settings/:tab?" element={user.role === 'instructor' ? <Settings /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/rubrics" element={<Navigate to="/i/settings/rubrics" replace />} />
      <Route path="/i/new" element={user.role === 'instructor' ? <InstAuthor user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/:taskId/Author" element={user.role === 'instructor' ? <InstAuthor user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/:taskId/Release" element={user.role === 'instructor' ? <Release user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/tasks" element={user.role === 'instructor' ? <InstTasks /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/questions" element={user.role === 'instructor' ? <InstQnA user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/i/:taskId/QnA" element={user.role === 'instructor' ? <InstQnA user={user} /> : <Problem text="교관 화면입니다" />} />
      <Route path="/s/:taskId/Result" element={user.role === 'student' ? <Result user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/s/:taskId/Learn" element={user.role === 'student' ? <Learn user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/s/:taskId/QnA" element={user.role === 'student' ? <StudentQnA user={user} /> : <Problem text="학생장교 화면입니다" />} />
      <Route path="/v/:taskId/:subId/:screen" element={user.role === 'instructor' ? <StudentPage user={user} viewMode /> : <Problem text="교관 화면입니다" />} />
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
