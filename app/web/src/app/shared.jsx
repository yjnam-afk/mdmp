// App 의 화면들이 함께 쓰는 것: 역할별 화면 이름 · 시안 이름 (Def*) · 불러오는 중 / 문제 안내 · 주소 질의
import { Component, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';

export const STUDENT_SCREENS = ['Main', 'Mission', 'COA', 'Wargame', 'Decision', 'Approve', 'Order', 'Overlay', 'TaskOrg', 'Library'];
export const INSTRUCTOR_SCREENS = ['InstQueue', 'Instructor', 'InstLearn'];
export const baseName = (n) => n.replace(/^Def(?!ault)/, '');
export const protoName = (screen, type) => (type === 'def' ? 'Def' + screen : screen);

const page = { fontFamily: "Pretendard, 'Pretendard Variable', system-ui, 'Malgun Gothic', sans-serif", color: '#191F28' };

// 불러오는 중 (사용자 2026-11-13 「불러오는 중 화면 디자인 좀 이쁘게」): 화면 가운데 돌아가는 원 + 글자 · 0.2초 뒤에 나타남 (빨리 끝나면 깜빡이지 않게)
export const Loading = ({ text = '불러오는 중…' }) => (
  <div role="status" aria-live="polite" className="ld-page" style={page}>
    <span className="ld-spin" aria-hidden="true" />
    <span className="ld-text">{text}</span>
  </div>
);

// 오류 화면 (사용자 2026-11-13 「잘못된 접근, 네트워크 오류 등의 오류 페이지가 단 한 개도 없구나」): 종류마다 표시 · 제목 · 설명 한 줄
//   흰 카드 하나 · 회색 글 (앱의 차분한 톤). 연결 · 서버 · 화면 오류는 「다시 시도」 (새로 읽기), 모두 「처음 화면으로」
const KIND = {
  notFound: ['404', '페이지를 찾을 수 없습니다', '주소가 잘못되었거나 지워진 화면입니다.'],
  forbidden: ['403', '열 수 없는 화면입니다', '이 계정으로는 볼 수 없는 화면입니다.'],
  network: ['연결 오류', '서버에 연결할 수 없습니다', '네트워크 연결을 확인한 뒤 다시 시도하세요.'],
  server: ['서버 오류', '일시적인 오류가 발생했습니다', '잠시 후 다시 시도하세요.'],
  crash: ['화면 오류', '화면을 표시하지 못했습니다', '입력한 내용은 자동 저장되어 있습니다.'],
  other: ['', '화면을 열 수 없습니다', '']
};
const RETRY = new Set(['network', 'server', 'crash']);
// 서버에 닿지 못함 (fetch TypeError · 시간 초과) · 5xx · 404 · 403 · 그 밖 (서버가 준 까닭을 그대로)
export const errorKind = (e) => (!e ? 'other' : e instanceof TypeError || e.name === 'AbortError' ? 'network' : e.status === 404 ? 'notFound' : e.status === 403 ? 'forbidden' : e.status >= 500 ? 'server' : 'other');
export function ErrorPage({ kind = 'notFound', detail = '', tech = '' }) {
  const [code, title, desc] = KIND[kind] || KIND.other;
  const btn = { height: 44, padding: '0 18px', borderRadius: 10, fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' };
  const more = detail && detail !== desc ? detail : '';
  return (
    <div role="alert" style={{ ...page, minHeight: '70vh', boxSizing: 'border-box', padding: '48px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 440, boxSizing: 'border-box', background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 16, padding: '28px 24px', display: 'flex', flexDirection: 'column', gap: 10, wordBreak: 'keep-all' }}>
        {code && <span style={{ fontSize: 13, fontWeight: 600, color: '#8B95A1' }}>{code}</span>}
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{title}</h1>
        {desc && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#4E5968' }}>{desc}</p>}
        {more && <p style={{ margin: 0, padding: '10px 12px', borderRadius: 10, background: '#F7F8FA', fontSize: 14, lineHeight: 1.5, color: '#333D4B' }}>{more}</p>}
        {/* 코드 오류의 원문 (「box is not defined」 같은 말) 은 사용자에게 보이지 않는다 — 관리자에게 전할 때만 펼쳐 보는 작은 줄 (사용자 2026-11-15 「유저 프렌들리한 오류 페이지」) */}
        {tech && <details style={{ fontSize: 12, color: '#8B95A1' }}><summary style={{ cursor: 'pointer', padding: '4px 0' }}>관리자에게 전할 오류 정보</summary>
          <p style={{ margin: '4px 0 0', padding: '8px 10px', borderRadius: 8, background: '#F7F8FA', fontFamily: "'IBM Plex Mono', monospace", lineHeight: 1.5, wordBreak: 'break-all', userSelect: 'all' }}>{tech}</p></details>}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {RETRY.has(kind) && <button type="button" onClick={() => window.location.reload()} style={{ ...btn, border: 'none', background: '#3182F6', color: '#FFFFFF' }}>다시 시도</button>}
          <Link to="/" style={{ ...btn, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28' }}>처음 화면으로</Link>
        </div>
      </div>
    </div>
  );
}
// 화면에서 받은 오류 (api 의 ApiError · fetch 오류) 를 알맞은 오류 화면으로
export const Problem = ({ error }) => <ErrorPage kind={errorKind(error)} detail={error?.message} />;

// 서버에 새 화면이 올라간 뒤 열려 있던 페이지가 지워진 옛 화면 파일 (assets/*-해시.js · .css) 을 찾다 404 (사용자 2026-12-03 「가끔씩 로그인 후에 화면 페이지 오류」
//   「새 과제 출제할 때도」 — 스테이징 재배포 · 이 PC 자동 업데이트 직후 열려 있던 로그인 화면) → 오류 화면 대신 페이지를 새로 읽어 새 파일을 받는다.
//   30초 안에 또 나면 (새로 읽어도 안 되는 경우) 되풀이하지 않고 「화면 오류」
const STALE = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to load module script/i;
const RELOAD_KEY = 'mdmp.bundleReload';
const canReload = () => { try { return Date.now() - (Number(sessionStorage.getItem(RELOAD_KEY)) || 0) > 30000; } catch { return false; } };
// 옛 화면 파일 오류면 새로 읽는다 (읽기 시작했으면 true)
export function reloadIfStale(e) {
  if (!STALE.test(String(e?.message || e || '')) || !canReload()) return false;
  try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* 저장 불가 */ }
  window.location.reload();
  return true;
}

// 화면을 그리다 난 오류 (코드 오류) — 흰 화면 대신 「화면 오류」. 주소가 바뀌면 (key) 다시 그린다 · 옛 화면 파일 오류는 새로 읽는 동안 「불러오는 중」
export class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { error: null, reloading: false }; }
  static getDerivedStateFromError(error) { return { error, reloading: STALE.test(String(error?.message || '')) && canReload() }; }
  componentDidCatch(error, info) {
    if (this.state.reloading && reloadIfStale(error)) return;
    console.error('화면 오류', error, info?.componentStack);
  }
  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (reloading) return <Loading />;
    return <ErrorPage kind="crash" tech={`${new Date().toLocaleString('ko-KR')} · ${window.location.pathname} · ${String(error?.message || '').slice(0, 200)}`} />;
  }
}

export function useQuery() { const loc = useLocation(); return useMemo(() => Object.fromEntries(new URLSearchParams(loc.search)), [loc.search]); }
