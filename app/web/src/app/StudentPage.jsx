import { Dialog, dlgBtn } from '../pages/Dialog.jsx';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { closeTarget } from '../data/backstack.js';
import { SCREENS } from '../screens/registry.jsx';
import { ScreenCtx } from '../data/ctx.js';
import { useAnswer, coasOf } from '../data/answer.js';
import ProblemPane, { PaneLine, ProblemStrip, usePaneSize } from '../pages/student/ProblemPane.jsx';
import MapPane from '../pages/student/MapPane.jsx';
import { STUDENT_SCREENS, protoName, Loading, Problem, ErrorPage, useQuery } from './shared.jsx';
import { MissMarks } from './MissMarks.jsx';
import { AuthorStages } from '../screens/instAuthor/AuthorStages.jsx';
import { OrderPreviewBody } from '../screens/order/Preview.jsx';

// 반 가르기: 문제지 (왼쪽 · 세로면 위) + 답안지 (그 단계 화면) — 1~7단계 화면 · 도/서식 편집기 (Overlay · TaskOrg) 와 보관함은 전체 폭
const SPLIT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order'];
// 지도 칸이 있는 단계 (aetem 틀: 왼쪽 지도 칸 = 편집기 그대로 · 오른쪽 서식 칸 — 교관 2026-10-30): 문제지와 같은 자리를 번갈아 쓴다
const MAP_SCREENS = ['COA', 'Wargame', 'Decision', 'Approve']; // 5 · 6단계도 (교관 2026-10-30 「방책비교 · 방책승인까지 모두 방책이 보여야」) — 칸 머리줄에서 방책을 고른다
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 비공개 창 */ } };
const RAIL_STEP = { Main: '1', Mission: '2', COA: '3', Wargame: '4', Decision: '5', Approve: '6', Order: '7' }; // 시안의 <Rail active> 와 같다

// keyMode: the instructor writing the 답안지 in the same screens (닫기 → 과제 출제 › 답안지)
// viewMode: 교관이 학생 답안을 학생 화면 그대로 (읽기 전용) — 답안 평가 「학생 원본 보기」 (사용자 2026-11-11 「학생 답안지」)
// learnView: 학생이 학습자료의 답안을 학생 화면 그대로 (읽기 전용 · /l/:taskId/:subId/:screen — 사용자 2026-11-16 「학습 자료에서는 실제 답안지를 봐야」)
export function StudentPage({ user, keyMode = false, viewMode = false, learnView = false }) {
  const { taskId, screen, subId } = useParams();
  const query = useQuery();
  const nav = useNavigate();
  const A = useAnswer(taskId, keyMode, viewMode ? (learnView ? 'L' + subId : subId) : null);
  // 답안 평가 왼쪽 칸 안 (iframe · /v/…?embed=1): 학생이 입력한 화면 그대로 — 단계 바 · 제목 줄 · 문제지 없이 (사용자 2026-11-11 「그냥 입력한대로 그대로」)
  const bare = viewMode && query.embed === '1';
  const hasMap = MAP_SCREENS.includes(screen);
  // 3단계부터: 편집기 + 서식이 한 화면 (가운데 경계 없음) · 문제지는 편집기 머리줄의 「문제지」 단추로 꼭 볼 때만 — 편집기 자리 위로 덮고 「닫기」로 편집기
  //   (교관 2026-10-30 「가운데 문제지 버튼 이상 · 한 화면이어야」 「방책 관련은 한 페이지를 다 이용」)
  const [ppOpen, setPpOpen] = useState(false);
  const [ppSize, setPpSize] = usePaneSize(taskId); // 문제지 폭 · 높이 (ProblemPane 이 기억한 값)
  useEffect(() => { setPpOpen(false); }, [screen]);
  const [roFold, setRoFold] = useState(true); // 읽는 답안 (제출 · 마감 뒤): 문제지는 접힌 띠로 시작 — 펼침 여부를 기억하지 않는다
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
  // 단계에 들어올 때 지도 칸의 방책 = 그 단계가 보는 방책 (4단계: 워게임 중인 방책 · 3단계: 마지막에 고른 방책)
  useEffect(() => {
    if (!A.sub || !hasMap) return;
    const coas = coasOf(A.sub);
    // 고른 방책은 3 ~ 6단계 내내 그대로 (교관 2026-10-30 「눌려있는 방책이 계속 유지되게」) — 한 기억 (mdmp.coaSel.<답안>) 을 모든 단계가 쓴다
    const want = String(query.coa || lsGet('mdmp.coaSel.' + A.sub.id) || (screen === 'Wargame' ? A.sub.steps?.war?.coa : screen === 'Decision' || screen === 'Approve' ? A.sub.steps?.dec?.approved : '') || '');  // 4단계는 화면이 쓰는 방책 (저장된 war.coa) 을 먼저 — 오른쪽 방책 탭과 왼쪽 편집기가 엇갈리지 않게
    const k = coas.includes(want) ? want : coas[0];
    setMapCoa(k);
    hooksRef.current[screen]?.onPick?.(k); // 서식도 같은 방책으로
  }, [screen, A.sub?.id, hasMap]); // eslint-disable-line react-hooks/exhaustive-deps
  if (A.loading) return <Loading />;
  if (A.error) return <Problem error={A.error} />;
  if (!STUDENT_SCREENS.includes(screen)) return <ErrorPage kind="notFound" />;
  const S = SCREENS[protoName(screen, A.task.type)];
  // 반 가르기 (styles.css .split): 문제지 반쪽 + 답안지 반쪽 — 그 밖 (도/서식 편집기 · 보관함) 은 전체 폭 (가로 2열 .l2 는 보관함 빼고)
  const split = SPLIT_SCREENS.includes(screen);
  // 읽는 답안 = 더 쓸 수 없는 답안 (학생: 제출했거나 마감 뒤 · 교관이 보는 학생 답안). 쓰는 화면과 다르게 (사용자 2026-11-15 「제출 답안에 문제지가 있어야 하는 이유가 있어?」
  //   「전체 미리보기 버튼은 왜 있지」): 문제지 — 교관이 볼 때는 없음 · 학생은 접힌 띠 「문제지 ▸」 만 (누르면 펼침) / 7단계 — 편집기 대신 명령서 전체
  const reading = viewMode || (!keyMode && (A.sub.status === 'submitted' || A.task.status !== 'open'));
  const noPane = screen === 'Order' || viewMode; // 반 가르기 틀 (위 단계 줄) 은 쓰되 왼쪽 문제지 칸 없음
  const pp = reading && !viewMode ? { ...ppSize, fold: roFold } : ppSize;
  const foldPp = (v) => (reading ? setRoFold(v) : setPpSize('fold', v, true));
  // 도/서식 편집기 (Overlay) 는 편집기 자체가 화면을 채운다 — 2열 흐름 없음 (교관 2026-10-29 「편집기 툴 그대로 쓰면 안 돼, 전체를」)
  const l2 = screen === 'Library' || screen === 'Overlay' || split ? '' : ' l2';
  // 답안지 모드의 닫기: 연 곳으로 (과제 출제 3단계 산출물 · 답안 평가) — 연 쪽이 sessionStorage 에 적어 둔다 (keyBack)
  let back = `/i/${taskId}/InstQueue`;
  try { back = sessionStorage.getItem('mdmp.keyBack.' + taskId) || back; } catch { /* 비공개 창 */ }
  const ctx = {
    // authorBar: 출제 2단계 (모범답안 · 배포 전) — 1~7단계를 출제 단계 바 안에 (screens/Rail 은 제 단계 바를 숨긴다)
    authorBar: keyMode && ['draft', 'scheduled'].includes(A.task.status),
    role: 'student', keyMode, split: split && !bare, bare, user, task: A.task, sub: A.sub, store: A.store, save: A.save, params: query, screen,
    readOnly: viewMode ? true : keyMode ? A.task.status === 'released' : A.sub.status === 'submitted' || A.task.status !== 'open', viewMode, learnView,
    nav: (to, q) => { const p = new URLSearchParams(q || {}); if (viewMode && query.embed === '1') p.set('embed', '1'); const qs = p.toString(); nav(viewMode ? `/${learnView ? 'l' : 'v'}/${taskId}/${subId}/${to}${qs ? '?' + qs : ''}` : `/${keyMode ? 'k' : 's'}/${taskId}/${to}${qs ? '?' + qs : ''}`); },
    snack: (text, undo) => setSnack({ text, undo, id: Date.now() }),
    home: () => { if (keyMode) { try { sessionStorage.removeItem('mdmp.keyCheck.' + taskId); } catch { /* 비공개 창 */ } } nav(closeTarget(null, learnView ? `/s/${taskId}/Learn` : viewMode ? `/i/${taskId}/Instructor?sub=${subId}` : keyMode ? back : '/')); }, homeHref: learnView ? `/s/${taskId}/Learn` : viewMode ? `/i/${taskId}/Instructor?sub=${subId}` : keyMode ? back : '/',
    // 지도 칸 (3 · 4단계): 화면이 방책 · 층을 고르면 여기로 알린다 — 칸은 그 방책 · 층의 편집기를 띄운다
    mapPane: hasMap ? (() => {
      const hooks = (hooksRef.current[screen] ||= {});
      return {
        coa: mapCoa, layer: mapLayer, pickable: true, hooks,
        setCoa: (k) => { setMapCoa(String(k)); lsSet('mdmp.coaSel.' + A.sub.id, String(k)); }, setLayer: (l) => setMapLayer(l),
        // 머리줄 탭: 칸의 방책 + 서식의 방책 (교관 2026-10-30 — 방책 고르는 곳은 하나)
        select: (k) => { setMapCoa(String(k)); lsSet('mdmp.coaSel.' + A.sub.id, String(k)); hooks.onPick?.(String(k)); },
        addable: screen === 'COA' && (keyMode ? A.task.status !== 'released' : !(A.sub.status === 'submitted' || A.task.status !== 'open')), // 모범답안도 학생처럼 방책 여러 개 (사용자 2026-11-12 「모범답안은 방책 여러개 하면 안되나」)
        add: () => hooks.onAdd?.(),
        // 길게 누르기 메뉴 (3단계) · 지우는 중인 방책은 탭에서 뺀다
        menu: screen === 'COA' && !(keyMode && A.task.status === 'released') ? (k) => setCoaSheet(String(k)) : null, // 모범답안도 같다 (방책 여러 개)
        pendingDel
      };
    })() : null,
  };
  // 읽는 답안의 7단계: 편집기 (표제 입력칸 · 글자 도구) 대신 제출한 작전명령 전체를 한 장으로 — 쓰는 중의 「전체 미리보기」 와 같은 본문
  const page = reading && screen === 'Order' ? (
    <div className="ord-read" style={{ height: bare ? 'auto' : '100%', overflowY: bare ? 'visible' : 'auto', boxSizing: 'border-box', padding: bare ? 0 : '14px 16px 24px', background: '#F7F8FA' }}>
      <section style={{ maxWidth: 920, margin: '0 auto', boxSizing: 'border-box', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 16, padding: '18px 22px' }}>
        <h1 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 700 }}>작전명령 <span style={{ fontSize: 13, fontWeight: 500, color: '#6B7684' }}>· {A.sub.status === 'submitted' ? '제출본' : '마감 시 작성본'}</span></h1>
        <OrderPreviewBody task={A.task} sub={A.sub} />
      </section>
    </div>
  ) : <S key={screen + JSON.stringify(query)} />;
  const coaList = coasOf(A.sub);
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
  // 모범답안 점검 표시: 출제 › 배포 점검에서 빈 항목을 눌러 들어오면 (?check=1) 모범답안을 닫을 때까지 단계마다 빈 칸을 빨갛게 (MissMarks)
  const ckKey = 'mdmp.keyCheck.' + taskId;
  if (keyMode && query.check === '1') { try { sessionStorage.setItem(ckKey, '1'); } catch { /* 비공개 창 */ } }
  const checkOn = keyMode && (query.check === '1' || (() => { try { return sessionStorage.getItem(ckKey) === '1'; } catch { return false; } })());
  const missNames = checkOn ? (A.sub?.outputs?.[RAIL_STEP[screen]] || []).filter((x) => !x.done).map((x) => x.name) : [];
  const mobileUi = (
    <>
      {keyMode && <MissMarks on={checkOn && missNames.length > 0} names={missNames} />}
      {coaSheet && (
        <Dialog title={`방책 ${coaSheet} 삭제할까요?`} onClose={() => setCoaSheet(null)} actions={<>
          <button type="button" style={dlgBtn('ghost')} onClick={() => setCoaSheet(null)}>취소</button>
          <button type="button" style={dlgBtn('danger')} onClick={() => startDel(coaSheet)}>삭제</button>
        </>}>삭제 직후에는 「되돌리기」 로 살릴 수 있습니다.</Dialog>
      )}
      {pendingDel && <div className="m-snack" role="status"><span>방책 {pendingDel} 삭제됨</span><button type="button" onClick={undoDel}>되돌리기</button></div>}
      {!pendingDel && toast && <div className="m-snack" role="status"><span>{toast}</span></div>}
      {!pendingDel && !toast && snack && <div key={snack.id} className="m-snack" role="status"><span>{snack.text}</span>{snack.undo ? <button type="button" onClick={() => { snack.undo(); setSnack(null); }}>되돌리기</button> : null}</div>}
    </>
  );
  // 반 가르기의 단계 바: 화면 전체 폭 위에 한 번 (교관 2026-10-29 「탑바가 이런식이 맞나」 — 답안지 반쪽에만 붙어 있었다);
  // 단계 화면 안의 제 단계 바는 screens/Rail.jsx 가 숨긴다 (full 이 아닌 것)
  const TopRail = SCREENS[protoName('Rail', A.task.type)];
  // 읽는 답안 (학생: 제출했거나 마감 뒤) 은 단계 바 아래에 한 줄로 알린다 — 입력칸은 회색이지만 왜 못 쓰는지 표시가 없었다 (재검수 2026-11-20 「마감 뒤 미제출 답안이 입력 가능한 모양」)
  const roNote = reading && !viewMode && !keyMode ? (
    <div role="note" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: '#F2F4F6', borderBottom: '1px solid #E5E8EB', fontSize: 14, color: '#333D4B' }}>
      <b style={{ flex: 'none' }}>읽기 전용</b>
      <span>{A.sub.status === 'submitted' ? '제출한 답안입니다.' : '작성이 마감되어 더 쓸 수 없습니다. 제출하지 않은 답안입니다.'}</span>
    </div>
  ) : null;
  if (bare) return (
    <ScreenCtx.Provider value={ctx}>
      <div className={'screen bare scr-' + screen}>
        {/* 3 · 4 · 5~6단계: 학생이 그린 지도 (보기만) 를 서식 위에 — 반 가르기 칸 규칙 (.screen.split .map-col) 을 그대로 쓰려고 같은 틀로 감싼다 */}
        {hasMap && <div className="screen split bare-map"><div className="split-row"><MapPane coa={mapCoa || coasOf(A.sub)[0]} layer={mapLayer} onLayer={setMapLayer} back={screen} size={ppSize} /></div></div>}
        {page}
      </div>
    </ScreenCtx.Provider>
  );
  return (
    <ScreenCtx.Provider value={ctx}>
      <div className={'screen scr-' + screen + l2 + (split ? ' split split-' + screen : '') + (reading ? ' ro' : '')}>{/* ro = 읽는 답안: 입력칸을 회색 글 상자로 (styles.css) */}
        {split ? <><TopRail active={RAIL_STEP[screen]} full />
          {roNote}
          {/* 모범답안 (출제 2단계): 출제 화면과 같은 단계 바 — ① 문제 만들기 › ② 모범답안 › 배포 (screens/instAuthor/AuthorStages) */}
          {ctx.authorBar && <AuthorStages at="key" taskId={taskId} probDone
            keySteps={Object.entries(RAIL_STEP).map(([scr, n]) => { const p = (A.sub?.progress || []).find((x) => String(x.n) === n) || {}; return { n, name: p.name || scr, on: scr === screen, done: p.req > 0 && p.have >= p.req, go: () => ctx.nav(scr) }; })} />}
          <div className="split-row">
          {/* 왼쪽 칸 (모든 단계 같은 규칙 — 교관 2026-10-30 「UI 통일성」): 짙은 머리줄 · 같은 폭 · 경계는 얇은 선 (끌면 폭).
              1 · 2단계 = 문제지 (늘 펼침) · 3단계부터 = 방책도 편집기, 문제지는 편집기 머리줄 「문제지」 로 같은 자리 · 같은 머리줄로 덮어 열고 「✕ 닫기」 */}
          {hasMap ? <>
            {/* 3단계부터: 왼쪽 끝 띠 「문제지 ▸」 (1 · 2단계 접힘과 같은 띠) + 편집기 — 펼치면 문제지가 띠 · 편집기 자리를 1 · 2단계와 같은 폭으로 덮고 「◂ 접기」 로 닫는다 */}
            {!viewMode && <ProblemStrip onOpen={() => setPpOpen(true)} />}
            <MapPane coa={mapCoa || coasOf(A.sub)[0]} layer={mapLayer} onLayer={setMapLayer} back={screen} size={ppSize} />
            {ppOpen && <div className="pp-over" role="dialog" aria-label="문제지" style={{ '--pp-w': ppSize.w + '%', '--pp-h': ppSize.h + '%' }}><ProblemPane task={A.task} onFold={() => setPpOpen(false)} /></div>}
          {/* 7단계 명령완성은 문제지 없이 명령서 칸만 (원본 시안대로 — 사용자 2026-11-13 「명령 완성 탭에도 문제지가 필요해?」 → 「빼」) */}
          </> : noPane ? null : <ProblemPane task={A.task} size={pp} onFold={foldPp} />}
          {hasMap || (!noPane && !pp.fold) ? <PaneLine onSize={setPpSize} /> : null}
          <div className="split-main">{page}</div></div>{mobileUi}</> : <>{roNote}{page}</>}
      </div>
    </ScreenCtx.Provider>
  );
}
