// 교관 첫 화면 (과제 현황) · 전체 과제 (/i/tasks) — 학생 첫 화면은 screens/StudentHome.jsx, 고르는 것은 pages/Home.jsx
//   교관 (과제 현황) — no prototype wired yet, so it follows the prototypes' design language (pages/ui.jsx): per task — submissions / grading, and the next action: 출제 중 → 출제 계속 · 진행 중 → 채점 ·
//     마감 → 결과 공개 · 결과 공개 → 공개 설정 · 학습자료; 질문 답변 everywhere; 「+ 새 과제 출제」; 결과 공개 전이면 「삭제」 (학생
//     답안이 있으면 몇 건인지 묻는다)
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { C, font, mono, TYPE, Notice, Frame, S2, QCount } from '../ui.jsx';

// 상단 바 (사용자 2026-11-12 「정렬이 별로」 → 「설정 · 로그아웃은 내 이름 누르면 드롭다운으로」):
//   왼쪽 로고 · 화면 제목 / 오른쪽 「질문 답변」 (답변 대기 숫자) · 내 이름 단추 (첫 글자 · 이름 · 교관 ▾) → 메뉴: 이름 · 아이디 / 설정 · 학생 명단
//   (비밀번호 찾기 요청 숫자) / 로그아웃. 바깥을 누르거나 Esc 로 닫힌다. 스크롤 칸 안에 붙어 (sticky) 아래 카드와 좌우 끝이 같다
function Header({ user, onLogout, title, nav, qOpen = 0 }) {
  // 설정 숫자 = 학생의 비밀번호 찾기 요청 (태블릿 로그인 화면 — 설정 › 학생 명단에서 초기화하면 줄어든다) · 새 요청은 실시간 알림으로 다시 읽는다
  const [pwReq, setPwReq] = useState(0);
  useEffect(() => {
    if (user.role !== 'instructor') return undefined;
    const load = () => api.get('/students/requests').then((r) => setPwReq(r.count || 0)).catch(() => {});
    const on = (e) => { if (e.detail?.type === 'pwRequest') load(); };
    load(); window.addEventListener('mdmp:change', on);
    return () => window.removeEventListener('mdmp:change', on);
  }, [user.role]);
  const [menu, setMenu] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!menu) return undefined;
    const out = (e) => { if (box.current && !box.current.contains(e.target)) setMenu(false); };
    const esc = (e) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [menu]);
  const badge = (n) => n > 0 && <b style={{ minWidth: 20, height: 20, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999, background: '#F57800', color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{n}</b>;
  const ghost = { height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 12, border: 'none', background: 'transparent', color: '#333D4B', fontSize: 15, fontWeight: 600, fontFamily: font, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' };
  const item = { width: '100%', height: 48, padding: '0 16px', boxSizing: 'border-box', border: 'none', background: 'transparent', color: '#191F28', fontSize: 15, fontFamily: font, textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 };
  const go = (to) => { setMenu(false); nav(to); };
  const ic = (d) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 30, borderBottom: '1px solid #E5E8EB', background: '#FFFFFF', color: '#191F28', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', gap: 4 }}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3182F6" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginRight: 10 }}>
        <path d="M12 3 L21 8 L12 13 L3 8 Z" /><path d="M3 12 L12 17 L21 12" /><path d="M3 16 L12 21 L21 16" />
      </svg>
      <span style={{ flex: 1, minWidth: 0, fontSize: 20, fontWeight: 700 }}>{title}</span>
      {/* 모든 과제의 질문 한곳에 (사용자 2026-11-11 「질문 한번에 보는 곳 필요」) — 숫자 = 답변 대기 */}
      <button type="button" onClick={() => nav('/i/questions')} style={ghost} className="hdr-btn">
        {ic(<path d="M4 5h16v11H9l-5 4z" />)}질문 답변{badge(qOpen)}
      </button>
      <div ref={box} style={{ position: 'relative' }}>
        <button type="button" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((x) => !x)} style={{ ...ghost, paddingLeft: 6 }} className="hdr-btn">
          <span aria-hidden="true" style={{ position: 'relative', width: 32, height: 32, borderRadius: '50%', background: '#E8F3FF', color: '#1B64DA', fontSize: 14, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            {String(user.name || '').slice(0, 1)}
            {pwReq > 0 && <i style={{ position: 'absolute', top: -1, right: -1, width: 10, height: 10, borderRadius: '50%', background: '#F57800', border: '2px solid #FFFFFF' }} />}
          </span>
          <span>{user.name}<span style={{ marginLeft: 4, fontSize: 13, fontWeight: 500, color: '#8B95A1' }}>교관</span></span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8B95A1" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ transform: menu ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {menu && (
          <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 240, background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,.12)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #F2F4F6' }}>
              <b style={{ display: 'block', fontSize: 16 }}>{user.name} 교관</b>
              <span style={{ fontSize: 13, color: '#8B95A1', fontFamily: mono }}>{user.serial}</span>
            </div>
            {/* 설정: 루브릭 · 시나리오 · 문서 보관함 · 학생 명단 */}
            <button type="button" role="menuitem" onClick={() => go('/i/settings')} style={item} className="hdr-item">{ic(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>)}설정</button>
            {/* 학생 명단 — 숫자 = 학생 비밀번호 찾기 요청 (명단에서 초기화하면 줄어든다) */}
            <button type="button" role="menuitem" onClick={() => go('/i/settings/students')} style={item} className="hdr-item">{ic(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c2 .7 3.2 2.5 3.6 5.4" /></>)}<span style={{ flex: 1 }}>학생 명단</span>{pwReq > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: '#F57800' }}>비밀번호 요청 {pwReq}</span>}</button>
            <div style={{ height: 1, background: '#F2F4F6' }} />
            <button type="button" role="menuitem" onClick={() => { setMenu(false); onLogout(); }} style={{ ...item, color: '#E5484D' }} className="hdr-item">{ic(<><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>)}로그아웃</button>
          </div>
        )}
      </div>
    </header>
  );
}

// 상태 글자 (카드 · 목록 같은 규칙): 진행 중은 「마감 D-n」 이 곧 상태 (가까우면 주황 · 빨강) — [글자, 색, 날짜 풀이]
// 날짜: 올해면 MM-DD HH:mm · 다른 해면 YYYY-MM-DD (지난 과제 2년 치가 올해 날짜처럼 보였다)
const thisYear = (iso) => new Date(iso).getFullYear() === new Date().getFullYear();
const ymd = (iso) => new Date(iso).toLocaleDateString('sv-SE'); // YYYY-MM-DD (현지 시각)
const when = (iso) => (!iso ? '' : thisYear(iso) ? mdhm(iso) : ymd(iso));
export function taskState(t) {
  const st = t.status;
  const dleft = st === 'open' && t.closeAt ? Math.ceil((Date.parse(t.closeAt) - Date.now()) / 86400000) : null;
  const [txt, col] = st === 'open' ? [dleft == null ? '진행 중' : dleft > 0 ? `마감 D-${dleft}` : '오늘 마감', dleft != null && dleft <= 1 ? S2.red : dleft != null && dleft <= 3 ? S2.orange : S2.blue]
    : st === 'closed' ? ['마감 · 결과 공개 전', S2.orange] : st === 'released' ? ['결과 공개', S2.green] : st === 'scheduled' ? ['공개 예정', S2.blue] : ['출제 중', S2.sub];
  const tip = [t.openAt && `시작 ${mdhm(t.openAt)}`, t.closeAt && `마감 ${mdhm(t.closeAt)}`, t.releasedAt && `결과 공개 ${mdhm(t.releasedAt)}`].filter(Boolean).join(' · ');
  // 상태 글자 아래 작은 날짜 — 날짜만 (위 글자가 무슨 날인지 말한다: 마감 D-n → 마감일 · 결과 공개 → 공개한 날 · 공개 예정 → 시작일)
  // (사용자 「마감일은 마감 크게 쓴거 밑으로 작게」 · 「여기도 공개 저기도 공개」 — 「… 공개」 를 또 붙여 같은 말이 겹쳤다)
  const small = (st === 'open' || st === 'closed') && t.closeAt ? when(t.closeAt) : st === 'released' && t.releasedAt ? when(t.releasedAt) : st === 'scheduled' && t.openAt ? when(t.openAt) : '';
  return [txt, col, tip, small];
}
// 상태 글자 (크게) + 날짜 (작게, 아래) — 카드 · 목록 같은 모양
function StateText({ t, size = 15, align = 'right' }) {
  const [txt, col, tip, small] = taskState(t);
  return (
    <span title={tip || undefined} style={{ display: 'flex', flexDirection: 'column', alignItems: align === 'right' ? 'flex-end' : 'flex-start', gap: 1, flex: 'none', minWidth: 0 }}>
      <b style={{ fontSize: size, fontWeight: 700, color: col, whiteSpace: 'nowrap' }}>{txt}</b>
      {small && <span style={{ fontSize: 12, color: S2.sub, whiteSpace: 'nowrap' }}>{small}</span>}
    </span>
  );
}
const TitleRow = ({ t, right }) => {
  const [tl, tbg, tfg] = TYPE[t.type];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {/* 타입 = 네모 태그 · 상태 = 오른쪽 색 글자 (사용자 2026-11-11 「방어와 진행중 태그가 동일해서 헷갈려」 — 둘 다 둥근 알약이었다) */}
      <span style={S2.tag(tbg, tfg)}>{tl}</span>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>[{t.code}] {t.title}</h2>
      {right}
    </div>
  );
};
// 카드의 보조 단추 (질문 답변 · 학습자료 · 답안 목록 · 마감) — 작은 회색 채움: 단추로 보이되 주 단추 (연한 파랑) 보다 약하게 (사용자 「버튼처럼 안보이네」 — 글자 링크였다)
const linkBtn = { height: 36, padding: '0 12px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap' };

// 「지금 할 일」 카드 — 진행 중 · 마감 후 결과 공개 전 · 출제 중이 모두 같은 틀 (사용자 2026-11-11 「카드 크기도 안맞네」 · 「옵션은 왜 위치도 다르냐」):
//   제목 줄 (타입 · 제목 · 상태) → 큰 글자 + 주 단추 하나 → (진행률 막대) → 아래 도구 줄 (왼쪽 도구 · 오른쪽 끝 「⋯」, 모든 카드 같은 자리).
//   카드는 같은 줄에서 높이가 같고 (.now-grid stretch), 아래 도구 줄은 늘 바닥에 붙는다 (marginTop auto).
//   큰 글자 = 눈이 먼저 갈 곳 하나 (사용자 「각 카드별로 어디에 눈을 먼저 대야할지」): 미채점 n · 2차 채점 필요 · 채점 중 · 모두 채점함 / 출제 중은 비어 있는 항목
function NowCard({ t, nav, onDeleted }) {
  const c = t.counts || {}, st = t.status, draft = st === 'draft';
  const sub = c.submitted || 0, done = c.done || 0, ung = c.ungraded || 0, sec = c.second || 0;
  const q = t.questions || {};
  const go = (path) => nav(`/i/${t.id}/${path}`);
  const [err, setErr] = useState('');
  const miss = [['시나리오', t.scenario], ['상급부대 명령', t.hqOrderNo || t.hqOrder], ['작전 부대', t.unit]].filter(([, v]) => !v).map(([k]) => k);
  const hero = draft ? [null, miss.length ? `${miss.join(' · ')} 미입력` : '공개할 준비 완료', miss.length ? S2.orange : S2.green]
    : ung ? [ung, '미채점', S2.orange] : sec ? [sec, '2차 채점 필요', S2.red] : c.grading ? [c.grading, '채점 중', S2.orange] : [null, sub ? '모두 채점함' : '아직 제출 없음', sub ? S2.green : S2.sub];
  const busy = ung || sec || c.grading;
  // 주 단추: 출제 중 「출제 계속」 · 채점할 답안이 있으면 「답안 채점」 · 진행 중인데 없으면 「답안 목록」 · 마감 뒤 「결과 공개」
  const primary = draft ? ['Author', '출제 계속'] : busy ? ['InstQueue', '답안 채점'] : st === 'open' ? ['InstQueue', '답안 목록'] : ['Release', '결과 공개'];
  // 보조 수치: 이름표는 회색 · 숫자는 진하고 굵게 (사용자 「이거 다시 이렇게 되었네..」 — 회색 한 줄로 낮췄더니 다시 안 읽혔다)
  const fig = (k, v, color) => <span key={k} style={{ whiteSpace: 'nowrap' }}>{k} <b style={{ fontSize: 15, fontWeight: 700, color: color || S2.ink }}>{v}</b></span>;
  const caption = draft ? [fig('제한시간', t.minutes ? `${t.minutes / 60}시간` : '—'), fig('대상', t.targets?.length ? `${t.targets.length}명` : '전체 학생'), fig('학생', '비공개')]
    // 두 번째 정보 (사용자 「어떤 정보가 가장 중요한 정보일까?」): 진행 중 = 제출 n/m (아직 안 낸 사람 — 미채점이 더 는다) · 마감 = 미제출 n명 (결과 공개 때 처리) ·
    //   2차 필요는 있을 때만 (넘겨야 할 일). 채점 완료는 진행 막대가, 채점 중은 교관 본인이 아는 것이라 뺐다
    : [st === 'closed' ? fig('미제출', `${Math.max(0, (c.total ?? 0) - sub)}명`, (c.total ?? 0) - sub > 0 ? S2.orange : null) : fig('제출', <>{sub}<span style={{ fontWeight: 500, color: S2.sub }}>/{c.total ?? '—'}</span></>),
      sec && hero[1] !== '2차 채점 필요' ? fig('2차 필요', sec, S2.red) : null].filter(Boolean);
  const pct = sub ? Math.round((done / sub) * 100) : 0;
  // 「⋯」: 출제 중 = 삭제 · 진행 중 = 지금 마감하기 (마감 시각 전에 끝낼 때) · 마감 = 없음 (자리는 비워 둔다)
  const menu = draft ? { onDelete: () => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message)), ask: `[${t.code}] ${t.title} — 지울까요?\n되돌릴 수 없습니다.` }
    : st === 'open' ? { items: [['지금 마감하기 (마감 시각 전에 끝내기)', () => go('Release')]] } : null;
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }}>
      <TitleRow t={t} right={<StateText t={t} />} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, minHeight: 56 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            {hero[0] != null && <b style={{ fontSize: 34, fontWeight: 700, lineHeight: 1, color: hero[2], letterSpacing: '-0.02em' }}>{hero[0]}</b>}
            <span style={{ fontSize: 17, fontWeight: 700, color: hero[0] == null ? hero[2] : S2.ink }}>{hero[1]}</span>
          </div>
          <span style={{ fontSize: 13, color: S2.sub, display: 'flex', gap: '2px 14px', flexWrap: 'wrap', alignItems: 'baseline' }}>{caption}</span>
        </div>
        <button type="button" style={S2.tint({ height: 48, fontSize: 16 })} onClick={() => go(primary[0])}>{primary[1]}</button>
      </div>
      {!draft && <div title={`채점 완료 ${done} / 제출 ${sub}`} style={{ height: 6, borderRadius: 3, background: '#F2F4F6', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: S2.blue }} /></div>}
      {err && <Notice kind="error">{err}</Notice>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        {!draft && <button type="button" style={linkBtn} onClick={() => go('QnA')}>질문 답변<QCount total={q.total || 0} open={q.open || 0} /></button>}
        {!draft && <button type="button" style={linkBtn} onClick={() => go('InstLearn')}>학습자료</button>}
        {!draft && primary[0] !== 'InstQueue' && <button type="button" style={linkBtn} onClick={() => go('InstQueue')}>답안 목록</button>}
        <span style={{ flex: 1 }} />
        {menu ? <CardMenu style={{ height: 36, minWidth: 36, padding: 0 }} title={`[${t.code}] ${t.title}`} items={menu.items} onDelete={menu.onDelete} ask={menu.ask} /> : <span style={{ height: 36 }} />}
      </div>
    </section>
  );
}

// 과제 목록 — 과제가 100개 넘게 쌓여도 같은 모양 (사용자 「과제 출제한게 100개가 넘게 쌓이면 너 메인 화면 어쩔거야」):
//   홈 = 최근 과제 5개 (compact) + 「전체 과제 n개 보기 ›」 · 전체 과제 화면 (/i/tasks) = 상태 · 유형 · 기간 필터 · 번호 · 제목 검색 · 최신 순 · 20줄씩 · 줄인 페이지 번호
const LIST_COLS = 'minmax(0, 1fr) 140px 190px 80px 120px 44px'; // 과제 · 상태 · 기간 · 제출 · 질문 (전체 · 답변 대기) · ⋯
const md = (iso) => (!iso ? '' : thisYear(iso) ? mdhm(iso).slice(0, 5) : ymd(iso));
// 기간: 같은 날이면 날짜 하나
const span = (a, b) => (!a && !b ? '—' : a && b && ymd(a) === ymd(b) ? md(a) : `${md(a) || '—'} ~ ${md(b) || '—'}`);
const PERIODS = [['', '전체 기간'], ['30', '최근 1개월'], ['90', '최근 3개월'], ['year', '올해']];
// 페이지 번호: 1 · 마지막 · 현재 ±2 · 사이는 「…」 (과제 1000개 = 50쪽이어도 단추 여덟 개 안팎)
function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const nums = [...new Set([0, pages - 1, page - 2, page - 1, page, page + 1, page + 2])].filter((i) => i >= 0 && i < pages).sort((a, b) => a - b);
  const btn = (i, label, dis, on) => <button key={label + i} type="button" disabled={dis} aria-pressed={!!on} onClick={() => onPage(i)} style={S2.pill(!!on, { height: 36, minWidth: 36, padding: '0 10px', fontSize: 14, justifyContent: 'center', opacity: dis ? 0.4 : 1 })}>{label}</button>;
  const out = [btn(page - 1, '‹', page === 0)];
  nums.forEach((i, k) => { if (k && i - nums[k - 1] > 1) out.push(<span key={'gap' + i} style={{ color: S2.sub, padding: '0 2px' }}>…</span>); out.push(btn(i, String(i + 1), false, i === page)); });
  out.push(btn(page + 1, '›', page >= pages - 1));
  return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6 }}>{out}</div>;
}
function TaskList({ tasks, nav, onDeleted, compact = false }) {
  const [f, setF] = useState('');
  const [type, setType] = useState('');
  const [period, setPeriod] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [err, setErr] = useState('');
  const FIL = [['', '전체'], ['draft', '출제 중'], ['scheduled', '공개 예정'], ['open', '진행 중'], ['closed', '마감'], ['released', '결과 공개']];
  const qq = q.trim().toLowerCase();
  const since = period === 'year' ? new Date(new Date().getFullYear(), 0, 1).toISOString() : period ? new Date(Date.now() - Number(period) * 86400000).toISOString() : '';
  const rows = tasks.filter((t) => (!f || t.status === f) && (!type || t.type === type) && (!since || String(t.openAt || t.createdAt || '') >= since)
    && (!qq || `${t.code} ${t.title}`.toLowerCase().includes(qq))).sort((a, b) => String(b.openAt || '9999').localeCompare(String(a.openAt || '9999')) || b.id - a.id); // 최신 순 = 시작일 (출제 중 = 맨 위) — id 순은 옛 과제를 나중에 넣으면 위로 왔다
  const PER = compact ? 5 : 20, pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(page, pages - 1);
  const shown = rows.slice(pg * PER, pg * PER + PER);
  const sel = { height: 40, padding: '0 12px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 15, fontFamily: font };
  return (
    <section aria-label={compact ? '최근 과제' : '전체 과제'} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {compact ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, flex: 1 }}>최근 과제</h2>
          <button type="button" style={linkBtn} onClick={() => nav('/i/tasks')}>전체 과제 {tasks.length}개 보기 ›</button>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {FIL.map(([k, n]) => { const cnt = k ? tasks.filter((t) => t.status === k).length : tasks.length; if (k && !cnt) return null;
            return <button key={k || 'all'} type="button" aria-pressed={f === k} style={S2.pill(f === k)} onClick={() => { setF(k); setPage(0); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{cnt}</span></button>; })}
          <span style={{ flex: 1 }} />
          <select aria-label="유형" value={type} onChange={(e) => { setType(e.target.value); setPage(0); }} style={sel}><option value="">공격 · 방어</option><option value="atk">공격</option><option value="def">방어</option></select>
          <select aria-label="기간" value={period} onChange={(e) => { setPeriod(e.target.value); setPage(0); }} style={sel}>{PERIODS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          <input aria-label="과제 검색" placeholder="번호 · 제목 검색" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ ...sel, width: 200, boxSizing: 'border-box' }} />
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      <div role="table" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
        <div role="row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
          <span>과제</span><span>상태</span><span>기간</span><span style={{ textAlign: 'right' }}>제출</span><span style={{ textAlign: 'right' }}>질문</span><span />
        </div>
        {shown.map((t, i) => {
          const [tl, tbg, tfg] = TYPE[t.type], live = t.status !== 'draft' && t.status !== 'scheduled';
          const c = t.counts || {};
          return (
            <div key={t.id} role="row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <button type="button" onClick={() => nav(`/i/${t.id}/${live ? 'InstQueue' : 'Author'}`)} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, height: 56, padding: 0, border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                <span style={S2.tag(tbg, tfg)}>{tl}</span>
                <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</span>
              </button>
              <StateText t={t} size={14} align="left" />
              {/* 기간 = 시작 ~ 마감 (날짜만) — 「공개」 는 결과 공개 · 공개 예정에만 쓴다 (사용자 「여기도 공개 저기도 공개」) */}
              <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap' }}>{span(t.openAt, t.closeAt)}</span>
              <span style={{ fontSize: 14, textAlign: 'right' }}>{live ? <>{c.submitted || 0}<span style={{ color: S2.sub }}>/{c.total ?? '—'}</span></> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              {/* 질문: 누르면 그 과제의 질문 답변 — 없으면 「—」 */}
              <span style={{ fontSize: 14, textAlign: 'right' }}>{t.questions?.total ? <button type="button" onClick={() => nav(`/i/${t.id}/QnA`)} style={{ border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink }}><QCount total={t.questions.total} open={t.questions.open || 0} /></button> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                {/* 지우기는 학생에게 열리기 전 (출제 중 · 공개 예정) 만 — 열린 과제는 기록이라 못 지운다 (서버도 409). 「⋯」 → 시트 → 한 번 더 확인 */}
                {!live && <CardMenu style={{ height: 36, minWidth: 36, padding: 0 }} title={`[${t.code}] ${t.title}`} ask={`[${t.code}] ${t.title} — 지울까요?\n되돌릴 수 없습니다.`} onDelete={() => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message))} />}
              </span>
            </div>
          );
        })}
        {!shown.length && <div style={{ padding: '32px 20px', textAlign: 'center', color: S2.sub, fontSize: 15 }}>{tasks.length ? '조건에 맞는 과제가 없습니다' : '아직 출제한 과제가 없습니다'}</div>}
      </div>
      {!compact && <>
        <span style={{ fontSize: 13, color: S2.sub, textAlign: 'center' }}>{rows.length}개 중 {rows.length ? pg * PER + 1 : 0}–{Math.min(rows.length, pg * PER + PER)}</span>
        <Pager page={pg} pages={pages} onPage={setPage} />
      </>}
    </section>
  );
}

// 전체 과제 화면 (/i/tasks) — 홈의 「전체 과제 n개 보기 ›」
export function InstTasks() {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks([]); });
  useEffect(() => { load(); }, []);
  return (
    <Frame title="전체 과제" sub="교관 모드 · 과제 현황 ›" right={<button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {err && <Notice kind="error">{err}</Notice>}
        {tasks === null ? <span style={{ color: C.sub }}>불러오는 중…</span> : <TaskList tasks={tasks} nav={nav} onDeleted={load} />}
      </div>
    </Frame>
  );
}

// 과제 카드 「⋯」 메뉴 (모바일 작업 시트): 삭제 → 확인 (되돌릴 수 없다)
function CardMenu({ title, ask, onDelete, style, items = [] }) {
  const [open, setOpen] = useState(0); // 0 닫힘 · 1 메뉴 · 2 삭제 확인
  return (
    <>
      <button type="button" aria-label="과제 메뉴" onClick={() => setOpen(1)} style={S2.soft({ height: 44, minWidth: 44, padding: '0 12px', fontSize: 18, fontWeight: 700, ...style })}>⋯</button>
      {open > 0 && (
        <div className="m-scrim" onClick={() => setOpen(0)}>
          <div className="m-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <div className="m-sheet-ti" style={{ whiteSpace: 'pre-line' }}>{open === 2 ? ask : title}</div>
            {open === 1 && items.map(([n, f]) => <button key={n} type="button" className="m-sheet-it" onClick={() => { setOpen(0); f(); }}>{n}</button>)}
            {onDelete && (open === 1
              ? <button type="button" className="m-sheet-it m-danger" onClick={() => setOpen(2)}>삭제</button>
              : <button type="button" className="m-sheet-it m-danger" onClick={() => { setOpen(0); onDelete(); }}>삭제</button>)}
            <button type="button" className="m-sheet-it" onClick={() => setOpen(0)}>취소</button>
          </div>
        </div>
      )}
    </>
  );
}

// 교관 첫 화면 (과제 현황) — pages/Home.jsx 가 교관 계정에 보인다
export function InstructorHome({ user, onLogout }) {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks([]); });
  useEffect(() => { load(); }, []);
  // 실시간: 제출 · 채점 · 상태 변경 · 질문 · 답변이 오면 목록을 다시 받음
  useLive(() => { clearTimeout(InstructorHome.t); InstructorHome.t = setTimeout(load, 300); });
  const all = tasks || [];
  // 지금 할 일 = 진행 중 (마감 가까운 순) → 마감 후 결과 공개 전 → 출제 중 — 공개 예정 · 결과 공개는 할 일이 없어 아래 「모든 과제」 목록에만
  const rank = { open: 0, closed: 1, draft: 2 };
  const now = all.filter((t) => t.status in rank)
    .sort((a, b) => rank[a.status] - rank[b.status] || String(a.closeAt || '').localeCompare(String(b.closeAt || '')) || b.id - a.id);
  return (
    // 상단 바는 스크롤 칸 안에 붙여 둔다 (sticky) — 오른쪽 스크롤 막대 폭만큼 상단 바만 넓어 아래 카드와 오른쪽 끝이 어긋났다
    <div style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', overflowY: 'auto', background: C.bg, color: C.ink, fontFamily: font }}>
      <Header user={user} onLogout={onLogout} title="과제 현황" nav={nav} qOpen={all.reduce((n, t) => n + (t.questions?.open || 0), 0)} />
      <main style={{ padding: '20px 24px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, flex: 1 }}>지금 할 일 <span style={{ fontWeight: 500, color: S2.sub }}>{now.length}</span></h2>
          <button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>
        </div>
        {tasks === null && <span style={{ color: C.sub }}>불러오는 중…</span>}
        {err && <Notice kind="error">{err}</Notice>}
        {tasks && (now.length
          ? <div className="now-grid">{now.map((t) => <NowCard key={t.id} t={t} nav={nav} onDeleted={load} />)}</div>
          : <section style={{ ...S2.card, alignItems: 'center', padding: '28px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>지금 할 일이 없습니다 — 출제 중 · 진행 중 · 결과 공개 전인 과제가 없습니다</span></section>)}
        {/* 최근 과제 5개 — 전체 (100개 넘어도) 는 「전체 과제 n개 보기 ›」 → /i/tasks */}
        {tasks && <div style={{ marginTop: 12 }}><TaskList tasks={all} nav={nav} onDeleted={load} compact /></div>}
      </main>
    </div>
  );
}
