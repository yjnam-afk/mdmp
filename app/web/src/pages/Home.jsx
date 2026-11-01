// 첫 화면.
//   학생장교 (내 과제): the StudentHome prototype, wired in screens/StudentHome.jsx
//   교관 (과제 현황) — no prototype wired yet, so it follows the prototypes' design language (pages/ui.jsx): per task — submissions / grading, and the next action: 출제 중 → 출제 계속 · 진행 중 → 채점 ·
//     마감 → 결과 공개 · 결과 공개 → 공개 설정 · 학습자료; 질문 답변 everywhere; 「+ 새 과제 출제」; 결과 공개 전이면 「삭제」 (학생
//     답안이 있으면 몇 건인지 묻는다)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, mdhm } from '../data/api.js';
import { useLive } from '../data/live.js';
import { C, font, mono, card, btn, chip, TYPE, STATUS, Notice, ConfirmButton } from './ui.jsx';
import StudentHome from '../screens/StudentHome.jsx';

// 머리줄 = 학생 메인 (screens/StudentHome) 과 같은 모양: 왼쪽 모드 · 이름 / 제목 · 오른쪽 시각 · 「알림」 · 로그아웃 (교관 2026-10-30 「학생꺼에 맞춰봐」)
// 교관 알림 = 할 일 (과제마다 답변 대기 질문 · 2차 채점 필요 · 미채점 답안) — 누르면 그 화면으로
function alertsOf(tasks) {
  const out = [];
  for (const t of tasks || []) {
    const c = t.counts || {}, q = t.questions || {};
    if (q.open) out.push({ text: `[${t.code}] 답변 대기 질문 ${q.open}건`, to: `/i/${t.id}/QnA` });
    if (c.second) out.push({ text: `[${t.code}] 2차 채점 필요 ${c.second}건`, to: `/i/${t.id}/InstQueue` });
    if (t.status !== 'released' && c.ungraded) out.push({ text: `[${t.code}] 미채점 답안 ${c.ungraded}건`, to: `/i/${t.id}/Instructor` });
  }
  return out;
}
function Header({ user, onLogout, title, sub, alerts = [], nav }) {
  const [now, setNow] = useState(new Date());
  const [open, setOpen] = useState(false);
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(i); }, []);
  const hb = { height: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 8, border: '1px solid #5A685F', background: 'transparent', color: '#E6EAE2', fontSize: 13, cursor: 'pointer', fontFamily: font };
  return (
    <>
      <header style={{ background: C.dark, color: '#E6EAE2', padding: '0 20px', height: 64, flex: 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 12, color: '#A9B3A9' }}>{sub}</span>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{title}</span>
        </div>
        {/* 설정: 루브릭 관리 (공격 · 방어 루브릭 템플릿 — 교관 2026-11-01 「루브릭은 설정 같은 데서」) */}
        {user.role === 'instructor' && <button type="button" onClick={() => nav('/i/rubrics')} style={hb}>루브릭 관리</button>}
        <span style={{ fontFamily: mono, fontSize: 15, fontWeight: 600 }}>{String(now.getHours()).padStart(2, '0')}:{String(now.getMinutes()).padStart(2, '0')}</span>
        <div style={{ position: 'relative', flex: 'none' }}>
          <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`알림${alerts.length ? ` · ${alerts.length}건` : ''}`}
            style={{ ...hb, background: open ? C.dark2 : 'transparent', display: 'flex', alignItems: 'center', gap: 6 }}>
            알림{alerts.length > 0 && <b style={{ minWidth: 20, height: 20, padding: '0 6px', boxSizing: 'border-box', borderRadius: 999, background: '#C98A1A', color: C.dark, fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{alerts.length}</b>}
          </button>
          {open && <>
            <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
            <div role="dialog" aria-label="알림" style={{ position: 'absolute', top: 52, right: 0, zIndex: 41, width: 'min(420px, calc(100vw - 32px))', maxHeight: '60vh', overflowY: 'auto', background: '#FFFFFF', color: C.ink, border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.2)', padding: '10px 14px', display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 14, padding: '2px 0 8px' }}>알림</b>
              {alerts.length ? alerts.map((a, i) => (
                <button key={i} type="button" onClick={() => { setOpen(false); nav(a.to); }} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: 0, border: 'none', borderTop: i ? '1px solid #ECEEE9' : 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: C.ink }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: '#C98A1A' }} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, wordBreak: 'keep-all' }}>{a.text}</span>
                  <span aria-hidden="true" style={{ color: C.sub }}>›</span>
                </button>
              )) : <span style={{ fontSize: 13, color: C.sub, padding: '8px 0' }}>알림 없음</span>}
            </div>
          </>}
        </div>
        <button onClick={onLogout} style={hb}>로그아웃</button>
      </header>
    </>
  );
}

const Facts = ({ items }) => (
  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 12, fontSize: 14 }}>
    {items.map(([k, v, m]) => (
      <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 12, color: C.sub }}>{k}</span>
        <span style={{ fontFamily: m ? mono : font, fontSize: m ? 16 : 14 }}>{v}</span>
      </div>
    ))}
  </div>
);
const TitleRow = ({ t, right }) => {
  const [tl, tbg, tfg] = TYPE[t.type];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={chip(tbg, tfg)}>{tl}</span>
      <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>[{t.code}] {t.title}</h2>
      {right}
    </div>
  );
};

function InstructorTask({ t, nav, onDeleted }) {
  const c = t.counts || {};
  const st = t.status;
  const graded = c.done || 0, sub = c.submitted || 0;
  const q = t.questions || { total: 0, open: 0 };
  const go = (path) => nav(`/i/${t.id}/${path}`);
  const [sl, sbg, sfg] = STATUS[st] || STATUS.open;
  const live = st !== 'draft' && st !== 'scheduled';
  const [err, setErr] = useState('');
  const remove = () => api.delete(`/tasks/${t.id}`).then(onDeleted).catch((e) => setErr(e.message));
  return (
    <section style={card}>
      <TitleRow t={t} right={<span style={chip(sbg, sfg)}>{sl}</span>} />
      {live ? (
        <>
          {/* 숫자는 한 줄 (모바일 검수 2026-10-30 — 칸 다섯 개가 무겁고 0 건이면 0 만 다섯) */}
          <div style={{ fontSize: 14, color: C.ink, display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>{[['제출', `${sub} / ${c.total ?? '—'}`], ['채점 완료', graded], ['채점 중', c.grading || 0], ['2차 채점', c.second || 0], ['미채점', c.ungraded || 0]].map(([k, v]) => <span key={k} style={{ whiteSpace: 'nowrap' }}><span style={{ color: C.sub }}>{k}</span> <b style={{ fontFamily: mono }}>{v}</b></span>)}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, color: C.sub, width: 64 }}>채점 진행</span>
            <div style={{ flex: 1, height: 12, borderRadius: 6, background: '#E2E6DF', overflow: 'hidden', display: 'flex' }}>
              {/* 한 색 = 채점 완료 (오른쪽 %) — 채점 중 · 2차 채점을 노랑 · 빨강으로 나눠 칠했더니 뜻을 알 수 없었다 (교관 2026-10-30 「알록달록 뭐냐」) · 세부 수는 위 줄 */}
              <div style={{ width: `${sub ? (graded / sub) * 100 : 0}%`, background: C.green }} />
            </div>
            <span style={{ fontFamily: mono, fontSize: 13 }}>{sub ? Math.round((graded / sub) * 100) : 0}%</span>
          </div>
          <span style={{ fontSize: 13, color: C.sub }}>
            {st === 'open' ? `마감 ${t.closeAt ? mdhm(t.closeAt) : '미정'}` : st === 'closed' ? `마감 ${mdhm(t.closeAt)}` : `결과 공개 ${mdhm(t.releasedAt)}`}
          </span>
        </>
      ) : (
        <>
          <Facts items={[['훈련 시나리오', t.scenario || '미입력'], ['작전 부대', t.unit], ['제한시간', `${t.minutes / 60}시간`], ['대상', t.targets?.length ? `${t.targets.length}명` : '전체 학생']]} />
          <span style={{ fontSize: 13, color: C.sub }}>{st === 'draft' ? '학생 비공개' : `공개 ${mdhm(t.openAt)}`}</span>
        </>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {/* 삭제는 카드 「⋯」 → 아래 시트 → 한 번 더 확인 (늘 보이는 「삭제」 단추는 잘못 누른다 — 모바일 검수 2026-10-30) */}
        {st !== 'released' && <CardMenu style={{ marginRight: 'auto' }} title={`[${t.code}] ${t.title}`} ask={`[${t.code}] ${t.title} — 지울까요?${live ? `
학생 답안${sub ? ` (제출 ${sub}건)` : ''}${q.total ? ` · 질문 ${q.total}건` : ''}도 함께 지워집니다.` : ''}
되돌릴 수 없습니다.`} onDelete={remove} />}
        {live && <button style={btn(false)} onClick={() => go('QnA')}>질문 답변{q.total ? ` · 대기 ${q.open}` : ''}</button>}
        {live && <button style={btn(false)} onClick={() => go('InstLearn')}>학습자료</button>}
        {live && <button style={btn(false)} onClick={() => go('InstQueue')}>답안 목록</button>}
        {st === 'open' && <button style={btn(false)} onClick={() => go('Release')}>마감 · 결과 공개</button>}
      </div>
      {/* 주 단추는 모든 카드에서 같은 자리 — 오른쪽 아래 한 줄 (모바일 검수 2026-10-30) */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {!live && <button style={btn(true)} onClick={() => go('Author')}>{st === 'draft' ? '출제 계속' : '출제 내용 보기 · 수정'}</button>}
        {st === 'open' && <button style={btn(true)} onClick={() => go('Instructor')}>{c.ungraded ? `다음 미채점 답안 평가 · ${c.ungraded}건` : '답안 평가'}</button>}
        {st === 'closed' && <button style={btn(true)} onClick={() => go('Release')}>결과 공개</button>}
        {st === 'released' && <button style={btn(true)} onClick={() => go('Release')}>결과 공개 설정</button>}
      </div>
    </section>
  );
}

// 과제 카드 「⋯」 메뉴 (모바일 작업 시트): 삭제 → 확인 (되돌릴 수 없다)
function CardMenu({ title, ask, onDelete, style }) {
  const [open, setOpen] = useState(0); // 0 닫힘 · 1 메뉴 · 2 삭제 확인
  return (
    <>
      <button type="button" aria-label="과제 메뉴" onClick={() => setOpen(1)} style={{ ...btn(false), minWidth: 48, padding: '0 14px', fontSize: 20, fontWeight: 700, ...style }}>⋯</button>
      {open > 0 && (
        <div className="m-scrim" onClick={() => setOpen(0)}>
          <div className="m-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <div className="m-sheet-ti" style={{ whiteSpace: 'pre-line' }}>{open === 2 ? ask : title}</div>
            {open === 1
              ? <button type="button" className="m-sheet-it m-danger" onClick={() => setOpen(2)}>삭제</button>
              : <button type="button" className="m-sheet-it m-danger" onClick={() => { setOpen(0); onDelete(); }}>삭제</button>}
            <button type="button" className="m-sheet-it" onClick={() => setOpen(0)}>취소</button>
          </div>
        </div>
      )}
    </>
  );
}

export default function Home({ user, onLogout }) {
  return user.role === 'student' ? <StudentHome user={user} onLogout={onLogout} /> : <InstructorHome user={user} onLogout={onLogout} />;
}

function InstructorHome({ user, onLogout }) {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks([]); });
  useEffect(() => { load(); }, []);
  // 실시간: 제출 · 채점 · 상태 변경 · 질문 · 답변이 오면 목록을 다시 받음
  useLive(() => { clearTimeout(InstructorHome.t); InstructorHome.t = setTimeout(load, 300); });
  // 진행 중 → 공개 예정 → 마감 → 결과 공개 → 출제 중
  const order = { open: 0, scheduled: 1, closed: 2, released: 3, draft: 4 };
  const list = (tasks || []).slice().sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.id - b.id);
  return (
    <div style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', margin: '0 auto', display: 'flex', flexDirection: 'column', background: C.bg, color: C.ink, fontFamily: font }}>
      <Header user={user} onLogout={onLogout} title="과제 현황" sub={`교관 모드 · ${user.name} · ${user.serial}`} alerts={alertsOf(tasks)} nav={nav} />
      <main style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1, fontSize: 13, color: C.sub }}>과제 {list.length}건 · 진행 중 {list.filter((t) => t.status === 'open').length} · 마감 {list.filter((t) => t.status === 'closed').length} · 결과 공개 {list.filter((t) => t.status === 'released').length}</span>
          <button style={btn(true)} onClick={() => nav('/i/new')}>+ 새 과제 출제</button>
        </div>
        {tasks === null && <span style={{ color: C.sub }}>불러오는 중…</span>}
        {err && <Notice kind="error">{err}</Notice>}
        <div className="home-grid" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{list.map((t) => <InstructorTask key={t.id} t={t} nav={nav} onDeleted={load} />)}</div>
        {tasks && !list.length && !err && <section style={card}><span style={{ color: C.sub }}>과제 없음</span></section>}
      </main>
    </div>
  );
}
