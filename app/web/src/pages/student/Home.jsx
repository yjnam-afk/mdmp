// 학생장교 첫 화면 · 내 과제 — 교관 첫 화면 (pages/inst/Home.jsx) 과 같은 틀 (사용자 2026-11-12 「아예 교관 메인처럼 학생 메인을 맞춰줘」):
//   상단 바 (pages/TopBar.jsx: 로고 · 내 과제 / 동기화 문제 · 알림 · 내 이름 메뉴)
//   → 「지금 할 일」 큰 카드: 작성할 과제 (진행 중, 마감 가까운 순) · 최근 7일 안에 나온 평가 결과
//   → 「전체 과제」 목록: 상태 칩 · 번호 · 제목 검색 · 최신 순 · 10줄씩
//   · 교관 공지 · 알림 = 과제에서 만든 알림 (공개 · 마감 · 결과 공개 · 질문 답변) — 읽지 않음 = 이 단말의 지난 방문 뒤 (처음이면 최근 24시간)
//   · 실시간: 서버 변경이 오면 목록을 다시 받는다 · 동기화 문제 (단말에만 있는 답안 변경 · 연결 끊김) 는 있을 때만 상단에
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, mdhm, hhmm, remaining } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { pendingCount } from '../../data/answer.js';
import { STEPS, STUDENT_LAYERS } from '../../../../shared/mdmp.js';
import { C, font, mono, TYPE, Notice, S2, QCount } from '../ui.jsx';
import { Brand, TopBtn, Profile, ICON } from '../TopBar.jsx';
import { StateLabel, TitleRow, HeroRow, linkBtn, fig, Pager, dateOf } from '../TaskParts.jsx';

const SEEN = (uid) => 'mdmp.home.seen.' + uid;
const STATUSES = ['진행 중', '공개 예정', '평가 대기', '평가 완료', '미제출'];
const WEEK = 7 * 86400000;

// 과제 하나를 학생 쪽에서: 상태 · 상태 글자 · 다음 단계 · 주 단추
function view(t) {
  const m = t.mine, st = t.status, submitted = m?.status === 'submitted';
  const status = st === 'scheduled' ? '공개 예정' : submitted ? (st === 'released' ? '평가 완료' : '평가 대기') : st === 'open' ? '진행 중' : '미제출';
  const prog = m?.progress || [];
  const have = prog.reduce((a, p) => a + p.have, 0), req = prog.reduce((a, p) => a + p.req, 0) || 28;
  const next = prog.findIndex((p) => p.have < p.req);
  const step = STEPS[next < 0 ? 6 : next];
  const path = (screen) => `/s/${t.id}/${screen}`;
  const dleft = st === 'open' && t.closeAt ? Math.ceil((Date.parse(t.closeAt) - Date.now()) / 86400000) : null;
  // 상태 글자 (교관 화면과 같은 규칙): 진행 중은 「마감 D-n」 (가까우면 주황 · 빨강) · 아래 작은 날짜 = 그 상태의 날
  const tip = [t.openAt && `시작 ${mdhm(t.openAt)}`, t.closeAt && `마감 ${mdhm(t.closeAt)}`, t.releasedAt && `결과 공개 ${mdhm(t.releasedAt)}`].filter(Boolean).join(' · ');
  const state = status === '진행 중' ? [dleft == null ? '진행 중' : dleft > 0 ? `마감 D-${dleft}` : '오늘 마감', dleft != null && dleft <= 1 ? S2.red : dleft != null && dleft <= 3 ? S2.orange : S2.blue, tip, dateOf(t.closeAt)]
    : status === '공개 예정' ? ['공개 예정', S2.blue, tip, dateOf(t.openAt)]
    : status === '평가 대기' ? ['평가 대기', S2.blue, tip, dateOf(m.submittedAt)]
    : status === '평가 완료' ? ['평가 완료', S2.green, tip, dateOf(t.releasedAt)]
    : ['미제출', S2.red, tip, dateOf(t.closeAt)];
  const primary = status === '진행 중' ? (m ? [`이어서 작성 · ${step.n}단계`, path(step.screen)] : ['작성 시작', path('Main')])
    : status === '평가 완료' ? ['평가 결과 · 피드백', path('Result')]
    : status === '평가 대기' ? ['제출 답안 보기', path('Order')]
    : status === '미제출' && m ? ['작성한 답안 보기', path('Order')] : null;
  const used = submitted && m.startedAt ? Math.round((Date.parse(m.submittedAt) - Date.parse(m.startedAt)) / 60000) + '분' : '—';
  return { status, state, primary, step, have, req, prog, m, path, used };
}

// 교관 공지 · 알림 (과제에서 만든다), 새 것부터
function notices(tasks) {
  const out = [];
  for (const t of tasks) {
    const tag = `[${t.code}]`;
    if (t.status === 'scheduled') out.push({ text: `${tag} ${t.title} · 공개 예정 ${mdhm(t.openAt)}`, at: t.openAt, future: true });
    else if (t.openAt) out.push({ text: `${tag} ${t.title} · 공개 · 제한시간 ${t.minutes / 60}시간`, at: t.openAt });
    if ((t.status === 'closed' || t.status === 'released') && t.closeAt) out.push({ text: `${tag} 작성 마감`, at: t.closeAt });
    if (t.status === 'released' && t.releasedAt) out.push({ text: `${tag} 평가 결과 공개`, at: t.releasedAt, good: true });
    if (t.questions?.answered) out.push({ text: `${tag} 질문 답변 ${t.questions.answered}건`, at: null });
  }
  return out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}
function ago(iso, now) {
  if (!iso) return '';
  const d = new Date(iso);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  return diff === 0 ? hhmm(iso) : diff === 1 ? '어제' : mdhm(iso).slice(0, 5);
}

// 상단 바 「알림」 단추 → 교관 공지 · 알림 목록 (누르면 숫자가 사라진다)
function Bell({ list, seen, now }) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const unread = list.filter((n) => n.at && !n.future && n.at > seen).length;
  return (
    <div style={{ position: 'relative', flex: 'none' }}>
      <TopBtn icon={ICON.bell} label="알림" count={read ? 0 : unread} aria-haspopup="dialog" aria-expanded={open} aria-label={`알림${unread && !read ? ` · 읽지 않음 ${unread}` : ''}`} onClick={() => { setOpen(!open); setRead(true); }} />
      {open && <>
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
        <div role="dialog" aria-label="교관 공지 · 알림" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 41, width: 'min(420px, calc(100vw - 32px))', maxHeight: '60vh', overflowY: 'auto', background: '#FFFFFF', color: S2.ink, border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,.12)', padding: '10px 16px', display: 'flex', flexDirection: 'column' }}>
          <b style={{ fontSize: 15, padding: '4px 0 8px' }}>교관 공지 · 알림</b>
          {list.length ? list.map((n, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: n.at && !n.future && n.at > seen ? '#F57800' : n.good ? '#3182F6' : '#8B95A1' }} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, wordBreak: 'keep-all' }}>{n.text}</span>
              <span style={{ flex: 'none', fontSize: 12, color: S2.sub, fontFamily: mono }}>{n.future ? '예정' : ago(n.at, now)}</span>
            </div>
          )) : <span style={{ fontSize: 13, color: S2.sub, padding: '8px 0' }}>알림 없음</span>}
        </div>
      </>}
    </div>
  );
}

// 7단계 막대 (교관 카드의 진행률 막대 자리): 다 쓴 단계 = 파랑 · 지금 단계 = 노랑 · 남은 단계 = 회색
function StepBar({ v }) {
  return (
    <div title={`산출물 ${v.have} / ${v.req}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
      {STEPS.map((s, i) => {
        const p = v.prog[i];
        const done = p && p.req > 0 && p.have >= p.req, now = v.m && i + 1 === v.step.n && !done;
        return <span key={s.n} title={`${s.n} ${s.name}`} style={{ height: 6, borderRadius: 3, background: done ? S2.blue : now ? '#FFBD51' : '#F2F4F6' }} />;
      })}
    </div>
  );
}

// 「지금 할 일」 카드 — 교관 카드와 같은 틀: 제목 줄 → 큰 글자 + 주 단추 → 막대 → 아래 도구 줄
//   작성할 과제: 큰 글자 = 지금 단계 (n단계 이름) · 작성 전 / 수치 = 남은 시간 · 산출물 · 도/서식
//   평가 결과: 큰 글자 = 등급 · 점수 · 합격 / 수치 = 제출 · 소요
function NowCard({ t, v, nav }) {
  const m = v.m, g = t.grade, q = t.questions || {};
  const writing = v.status === '진행 중';
  const hero = writing ? (m ? [`${v.step.n}단계`, v.step.name, S2.blue] : [null, '작성 전', S2.sub])
    : g ? [g.grade, `${g.total}점 · ${g.pass ? '합격' : '불합격'}`, g.pass ? S2.green : S2.red] : [null, '결과 공개', S2.green];
  const caption = writing
    ? (m ? [fig('남은 시간', <span style={{ fontFamily: mono }}>{remaining(m.startedAt, t.minutes)}</span>), fig('산출물', <>{v.have}<span style={{ fontWeight: 500, color: S2.sub }}>/{v.req}</span></>), fig('도/서식', <>{(m.kinds || []).filter((k) => k !== 'enemy').length}<span style={{ fontWeight: 500, color: S2.sub }}>/{STUDENT_LAYERS.length}</span></>)]
      : [fig('제한시간', `${t.minutes / 60}시간`), fig('작전 부대', t.unit || '—')])
    : [fig('제출', mdhm(m?.submittedAt)), fig('소요', v.used)];
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }}>
      <TitleRow t={t} right={<StateLabel s={v.state} />} />
      <HeroRow hero={hero} caption={caption} action={v.primary && <button type="button" style={S2.tint({ height: 48, fontSize: 16 })} onClick={() => nav(v.primary[1])}>{v.primary[0]}</button>} />
      {writing && <StepBar v={v} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        {/* 숫자 = 내 질문 (전체 · 답변 대기) */}
        <button type="button" style={linkBtn} onClick={() => nav(v.path('QnA'))}>교관에게 질문<QCount total={q.total || 0} open={(q.total || 0) - (q.answered || 0)} /></button>
        {writing && m && <button type="button" style={linkBtn} onClick={() => nav(v.path('Main'))}>처음부터 보기</button>}
        {!writing && <button type="button" style={linkBtn} onClick={() => nav(v.path('Learn'))}>학습자료</button>}
        {!writing && <button type="button" style={linkBtn} onClick={() => nav(v.path('Order'))}>제출 답안 보기</button>}
      </div>
    </section>
  );
}

// 전체 과제 목록 — 교관 목록과 같은 표 모양: 과제 · 상태 · 결과 · 질문 · 할 일 단추
const LIST_COLS = 'minmax(0, 1fr) 140px 150px 100px 190px';
function TaskList({ rows, nav }) {
  const [f, setF] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const qq = q.trim().toLowerCase();
  const list = rows.filter(({ t, v }) => (!f || v.status === f) && (!qq || `${t.code} ${t.title}`.toLowerCase().includes(qq)))
    .sort((a, b) => String(b.t.openAt || '').localeCompare(String(a.t.openAt || '')) || b.t.id - a.t.id);
  const PER = 10, pages = Math.max(1, Math.ceil(list.length / PER)), pg = Math.min(page, pages - 1);
  const shown = list.slice(pg * PER, pg * PER + PER);
  const pick = (k) => { setF(k); setPage(0); };
  return (
    <section aria-label="전체 과제" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ margin: '0 6px 0 2px', fontSize: 18, fontWeight: 700 }}>전체 과제</h2>
        <button type="button" aria-pressed={!f} style={S2.pill(!f)} onClick={() => pick('')}>전체<span style={{ opacity: 0.55, fontWeight: 500 }}>{rows.length}</span></button>
        {STATUSES.map((k) => { const n = rows.filter((x) => x.v.status === k).length; if (!n) return null;
          return <button key={k} type="button" aria-pressed={f === k} style={S2.pill(f === k)} onClick={() => pick(k)}>{k}<span style={{ opacity: 0.55, fontWeight: 500 }}>{n}</span></button>; })}
        <span style={{ flex: 1 }} />
        <input aria-label="과제 검색" placeholder="번호 · 제목 검색" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ height: 40, width: 200, padding: '0 12px', boxSizing: 'border-box', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 15, fontFamily: font }} />
      </div>
      <div role="table" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
        <div role="row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
          <span>과제</span><span>상태</span><span>결과</span><span style={{ textAlign: 'right' }}>질문</span><span />
        </div>
        {shown.map(({ t, v }, i) => {
          const [tl, tbg, tfg] = TYPE[t.type] || TYPE.atk, g = t.grade, qn = t.questions || {};
          const go = () => nav(v.primary ? v.primary[1] : v.path('QnA'));
          return (
            <div key={t.id} role="row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <button type="button" onClick={go} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, height: 56, padding: 0, border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                <span style={S2.tag(tbg, tfg)}>{tl}</span>
                <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</span>
              </button>
              <StateLabel s={v.state} size={14} align="left" />
              <span style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{v.status === '평가 완료' && g ? <><b>{g.grade}</b> <span style={{ color: S2.sub }}>{g.total}점 · </span><span style={{ color: g.pass ? S2.green : S2.red, fontWeight: 600 }}>{g.pass ? '합격' : '불합격'}</span></> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              <span style={{ fontSize: 14, textAlign: 'right' }}>{qn.total ? <button type="button" onClick={() => nav(v.path('QnA'))} style={{ border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink }}><QCount total={qn.total} open={qn.total - (qn.answered || 0)} /></button> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={go} style={linkBtn}>{v.primary ? v.primary[0] : '교관에게 질문'}</button>
              </span>
            </div>
          );
        })}
        {!shown.length && <div style={{ padding: '32px 20px', textAlign: 'center', color: S2.sub, fontSize: 15 }}>{rows.length ? '조건에 맞는 과제가 없습니다' : '배정된 과제가 없습니다'}</div>}
      </div>
      {pages > 1 && <span style={{ fontSize: 13, color: S2.sub, textAlign: 'center' }}>{list.length}개 중 {pg * PER + 1}–{Math.min(list.length, pg * PER + PER)}</span>}
      <Pager page={pg} pages={pages} onPage={setPage} />
    </section>
  );
}

export default function StudentHome({ user, onLogout }) {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(new Date());
  // 읽지 않음: 지난 방문 뒤의 알림
  const [seen] = useState(() => { let s = ''; try { s = localStorage.getItem(SEEN(user.id)) || ''; } catch { /* storage blocked */ } return s || new Date(Date.now() - 86400000).toISOString(); });
  useEffect(() => { try { localStorage.setItem(SEEN(user.id), new Date().toISOString()); } catch { /* storage blocked */ } }, [user.id]);
  const load = () => api.get('/tasks').then((r) => { setTasks(r); setError(''); setOnline(true); }).catch((e) => { setError(e.message); setOnline(false); setTasks((x) => x || []); });
  // 1초마다: 카드의 남은 시간
  useEffect(() => { load(); const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  useLive(() => { clearTimeout(StudentHome.t); StudentHome.t = setTimeout(load, 300); });
  const rows = (tasks || []).map((t) => ({ t, v: view(t) }));
  const pend = pendingCount(rows.filter((x) => x.t.mine?.id).map((x) => x.t.mine.id));
  // 지금 할 일 = 작성할 과제 (마감 가까운 순) → 최근 7일 안에 나온 평가 결과 (새 것부터)
  const todo = [
    ...rows.filter((x) => x.v.status === '진행 중').sort((a, b) => String(a.t.closeAt || '9').localeCompare(String(b.t.closeAt || '9'))),
    ...rows.filter((x) => x.v.status === '평가 완료' && x.t.releasedAt && now - Date.parse(x.t.releasedAt) < WEEK).sort((a, b) => String(b.t.releasedAt).localeCompare(String(a.t.releasedAt)))
  ];
  return (
    // 상단 바는 스크롤 칸 안에 붙여 둔다 (sticky) — 교관 첫 화면과 같이 아래 카드와 좌우 끝이 같다
    <div style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', overflowY: 'auto', background: C.bg, color: C.ink, fontFamily: font }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 30, borderBottom: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', gap: 4 }}>
        <Brand title="내 과제" />
        {/* 동기화: 문제가 있을 때만 (동기화 대기 n건 · 연결 끊김) — 정상일 때 「동기화됨」 은 늘 같은 말 (2026-11-11) */}
        {!(online && !pend) && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 10px', fontSize: 13, fontWeight: 600, color: '#B25E00', whiteSpace: 'nowrap' }}><i style={{ width: 8, height: 8, borderRadius: '50%', background: '#F57800' }} />{pend ? `동기화 대기 ${pend}건` : '연결 끊김'}</span>}
        <Bell list={notices(tasks || [])} seen={seen} now={now} />
        <Profile user={user} role="학생장교" onLogout={onLogout} />
      </header>
      <main style={{ padding: '20px 24px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, minHeight: 44, display: 'flex', alignItems: 'center', gap: 6 }}>지금 할 일 <span style={{ fontWeight: 500, color: S2.sub }}>{todo.length}</span></h2>
        {tasks === null && <span style={{ color: C.sub }}>불러오는 중…</span>}
        {error && <Notice kind="error">{error}</Notice>}
        {tasks && (todo.length
          ? <div className="now-grid">{todo.map(({ t, v }) => <NowCard key={t.id} t={t} v={v} nav={nav} />)}</div>
          : <section style={{ ...S2.card, alignItems: 'center', padding: '28px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>지금 할 일이 없습니다 — 작성할 과제 · 새 평가 결과가 없습니다</span></section>)}
        {tasks && <div style={{ marginTop: 12 }}><TaskList rows={rows} nav={nav} /></div>}
      </main>
    </div>
  );
}
