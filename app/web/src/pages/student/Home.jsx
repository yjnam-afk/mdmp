// 학생장교 첫 화면 · 내 과제 — 교관 첫 화면 (pages/inst/Home.jsx) 과 같은 틀 (사용자 2026-11-12 「아예 교관 메인처럼 학생 메인을 맞춰줘」):
//   상단 바 (pages/TopBar.jsx: 로고 · 내 과제 / 동기화 문제 · 알림 · 내 이름 메뉴)
//   → 「지금 할 일」 큰 카드: 작성할 과제 (진행 중, 마감 가까운 순) · 아직 열어 보지 않은 평가 결과
//   → 「전체 과제」 목록: 상태 칩 · 번호 · 제목 검색 · 최신 순 · 10줄씩
//   · 알림 목록 = 과제 (공개 · 마감 임박 · 미제출 마감 · 결과 공개) · 질문 답변 — 정책은 pages/LiveNotice 머리말
//   · 실시간: 서버 변경이 오면 목록을 다시 받는다 · 동기화 문제 (단말에만 있는 답안 변경 · 연결 끊김) 는 있을 때만 상단에
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, mdhm, hhmm, remaining } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { pendingCount } from '../../data/answer.js';
import { STEPS } from '../../../../shared/mdmp.js';
import { C, font, mono, TYPE, Notice, S2, QCount, Loading, ScoreLine } from '../ui.jsx';
import { Brand, TopBtn, Profile, ICON } from '../TopBar.jsx';
import { StateLabel, TitleRow, HeroRow, linkBtn, fig, Pager, span, dateOf, StageDots, daysLeft } from '../TaskParts.jsx';

const SEEN = (uid) => 'mdmp.home.seen.' + uid;

// 과제 하나를 학생 쪽에서: 상태 · 상태 글자 · 다음 단계 · 주 단추
function view(t) {
  const m = t.mine, st = t.status, submitted = m?.status === 'submitted';
  const status = st === 'scheduled' ? '공개 예정' : submitted ? (st === 'released' ? '평가 완료' : '평가 대기') : st === 'open' ? '진행 중' : '미제출';
  const prog = m?.progress || [];
  const have = prog.reduce((a, p) => a + p.have, 0), req = prog.reduce((a, p) => a + p.req, 0) || 28;
  const next = prog.findIndex((p) => p.have < p.req);
  const step = STEPS[next < 0 ? 6 : next];
  const path = (screen) => `/s/${t.id}/${screen}`;
  const dleft = st === 'open' && t.closeAt ? daysLeft(t.closeAt) : null;
  // 상태 글자 (교관 화면과 같은 규칙): 진행 중은 「마감 D-n」 (가까우면 주황 · 빨강) · 아래 작은 날짜 = 그 상태의 날
  const tip = [t.openAt && `시작 ${mdhm(t.openAt)}`, t.closeAt && `마감 ${mdhm(t.closeAt)}`, t.releasedAt && `결과 공개 ${mdhm(t.releasedAt)}`].filter(Boolean).join(' · ');
  const state = status === '진행 중' ? [dleft == null ? '진행 중' : dleft > 0 ? `마감 D-${dleft}` : '오늘 마감', dleft != null && dleft <= 1 ? S2.red : dleft != null && dleft <= 3 ? S2.orange : S2.blue, tip, dateOf(t.closeAt)]
    : status === '공개 예정' ? ['공개 예정', S2.blue, tip, dateOf(t.openAt)]
    : status === '평가 대기' ? ['제출 완료', S2.blue, tip, dateOf(m.submittedAt)] // 학생에게 「평가 대기 · 평가 완료」 대신 제출 · 결과 (위 단계와 같은 말)
    : status === '평가 완료' ? ['결과 공개', S2.green, tip, dateOf(t.releasedAt)]
    : ['미제출', S2.red, tip, dateOf(t.closeAt)];
  const primary = status === '진행 중' ? (m ? [`이어서 작성 · ${step.n}단계`, path(step.screen)] : ['작성 시작', path('Main')])
    : status === '평가 완료' ? ['평가 결과 · 피드백', path('Result')]
    : status === '평가 대기' ? ['제출 답안 보기', path('Order')]
    : status === '미제출' && m ? ['작성한 답안 보기', path('Order')]
    : status === '공개 예정' && t.preview ? ['문제지 미리 보기', path('Preview')] : null; // 사전 열람 허용 (배포 설정) — 작성은 공개 뒤
  const used = submitted && m.startedAt ? Math.round((Date.parse(m.submittedAt) - Date.parse(m.startedAt)) / 60000) + '분' : '—';
  return { status, state, primary, step, have, req, prog, m, path, used };
}

// 알림 목록 (학생 알림 정책 — pages/LiveNotice): 과제 · 질문 답변 두 묶음, 새 것부터. 줄을 누르면 그 화면
//   과제   공개 예정 · 공개 · 마감 임박 (24시간 안, 미제출) · 미제출 마감 · 결과 공개 (제출한 과제) — 읽지 않음 = 지난번 알림 목록을 연 뒤
//   질문   답변 온 과제마다 한 줄 — 읽지 않음 = 아직 열어 보지 않은 답변 (서버 answer_seen_at)
function notices(tasks, nowMs) {
  const task = [], qna = [];
  for (const t of tasks) {
    const tag = `[${t.code}]`, v = view(t), go = v.primary?.[1] || null, sent = t.mine?.status === 'submitted';
    if (t.status === 'scheduled') task.push({ text: `${tag} ${t.title}, 공개 예정 ${mdhm(t.openAt)}`, at: t.openAt, future: true, go });
    else if (t.openAt) task.push({ text: `${tag} ${t.title}, 공개`, at: t.openAt, go });
    if (t.status === 'open' && !sent && t.closeAt && Date.parse(t.closeAt) - nowMs < 86400000) task.push({ text: `${tag} 마감 임박 ${mdhm(t.closeAt)}`, at: new Date(Math.max(Date.parse(t.openAt || 0), Date.parse(t.closeAt) - 86400000)).toISOString(), go, warn: true });
    if ((t.status === 'closed' || t.status === 'released') && !sent && t.closeAt) task.push({ text: `${tag} 미제출 마감`, at: t.closeAt, go });
    if (t.status === 'released' && sent && t.releasedAt) task.push({ text: `${tag} 평가 결과 공개`, at: t.releasedAt, go: v.path('Result') });
    const q = t.questions || {};
    if (q.answered) qna.push({ text: q.unread ? `${tag} 새 답변 ${q.unread}건` : `${tag} 답변 ${q.answered}건`, at: q.lastAnsweredAt, unread: q.unread > 0, go: v.path('QnA') });
  }
  const by = (a, b) => String(b.at || '').localeCompare(String(a.at || ''));
  return { task: task.sort(by).slice(0, 20), qna: qna.sort(by).slice(0, 20) }; // 최근 20건 (과제 130개면 알림이 250줄이었다)
}
function ago(iso, now) {
  if (!iso) return '';
  const d = new Date(iso);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  return diff === 0 ? hhmm(iso) : diff === 1 ? '어제' : mdhm(iso).slice(0, 5);
}

// 상단 바 「알림」 단추 → 알림 목록. 열면 과제 알림은 읽음 (이 단말에 연 시각) · 질문 답변은 답변을 열어 볼 때 읽음
function Bell({ list, user, now, nav }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => { let x = ''; try { x = localStorage.getItem(SEEN(user.id)) || ''; } catch { /* storage blocked */ } return x || new Date(Date.now() - 86400000).toISOString(); });
  const [shownSeen, setShownSeen] = useState(seen); // 열려 있는 동안은 연 때의 점을 그대로
  const nowIso = now.toISOString();
  const fresh = (n) => (n.unread !== undefined ? n.unread : n.at && !n.future && n.at <= nowIso && n.at > seen);
  const dot = (n) => (n.unread !== undefined ? n.unread : n.at && !n.future && n.at <= nowIso && n.at > shownSeen);
  const unread = [...list.task, ...list.qna].filter(fresh).length;
  const toggle = () => {
    if (!open) { setShownSeen(seen); const t = new Date().toISOString(); try { localStorage.setItem(SEEN(user.id), t); } catch { /* storage blocked */ } setSeen(t); }
    setOpen(!open);
  };
  const row = (n, i) => (
    <button key={i} type="button" disabled={!n.go} onClick={() => { setOpen(false); nav(n.go); }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44, padding: 0, border: 'none', borderTop: i ? `1px solid ${C.line}` : 'none', background: 'none', textAlign: 'left', fontFamily: font, color: S2.ink, cursor: n.go ? 'pointer' : 'default' }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: dot(n) ? '#F57800' : '#D1D6DB' }} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, wordBreak: 'keep-all', fontWeight: dot(n) ? 600 : 400 }}>{n.text}</span>
      <span style={{ flex: 'none', fontSize: 12, color: S2.sub, fontFamily: mono }}>{n.future ? '예정' : ago(n.at, now)}</span>
    </button>
  );
  const sec = (title, rows) => (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: S2.sub, padding: '10px 0 4px' }}>{title}</span>
      {rows.length ? rows.map(row) : <span style={{ fontSize: 13, color: S2.sub, padding: '6px 0' }}>없음</span>}
    </div>
  );
  return (
    <div style={{ position: 'relative', flex: 'none' }}>
      <TopBtn icon={ICON.bell} label="알림" count={unread} aria-haspopup="dialog" aria-expanded={open} aria-label={`알림${unread ? ` 읽지 않음 ${unread}` : ''}`} onClick={toggle} />
      {open && <>
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
        <div role="dialog" aria-label="알림" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 41, width: 'min(420px, calc(100vw - 32px))', maxHeight: '60vh', overflowY: 'auto', background: '#FFFFFF', color: S2.ink, border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,.12)', padding: '6px 16px 10px', display: 'flex', flexDirection: 'column' }}>
          {sec('과제', list.task)}
          {sec('질문 답변', list.qna)}
        </div>
      </>}
    </div>
  );
}

// 학생 단계는 셋 (사용자 2026-11-12 「학생이 평가 대기 · 평가 완료 스텝을 다 알아야 해? 출제됐고, 풀었고, 결과 나왔네 — 이게 끝」):
//   작성 (공개 예정 · 진행 중) › 제출 (결과 공개 전) › 결과 — 단계 막대 · 카드의 작은 단계 표시 (교관 첫 화면과 같은 틀). 미제출은 막대 끝 따로
const STU_STAGES = [['작성', ['공개 예정', '진행 중']], ['제출', ['평가 대기']], ['결과', ['평가 완료']]];
const STU_NAMES = STU_STAGES.map(([n]) => n);
const groupOf = (k) => (k === '미제출' ? ['미제출'] : STU_STAGES.find(([n]) => n === k)?.[1] || []);
const stageOf = (v) => Math.max(0, STU_STAGES.findIndex(([, sts]) => sts.includes(v.status))); // 미제출 = 작성에서 멈춤

// 과제 카드 — 교관 카드와 같은 틀: 제목 줄 (타입 · 제목 · 단계 표시 · 상태) → 큰 글자 + 주 단추 → (막대) → 아래 도구 줄
//   공개 예정 n일 뒤 공개 · (단추 없음)              진행 중  지금 단계 (n단계 이름) · 작성 시작 / 이어서 작성 · 산출물 막대
//   평가 대기 제출 완료 · 제출 답안 보기 (회색)         평가 완료 등급 · 점수 · 합격 · 평가 결과 · 피드백     미제출  마감 · 작성한 답안 보기 (회색)
//   주 단추: 지금 할 일 (작성 · 새 결과) = 연한 파랑 · 나머지 = 회색 (교관과 같은 규칙)
function NowCard({ t, v, nav }) {
  const m = v.m, g = t.grade, q = t.questions || {}, st = v.status;
  const of = (a, b) => <>{a}<span style={{ fontWeight: 500, color: S2.sub }}>/{b}</span></>;
  let hero, caption, bar = null;
  if (st === '공개 예정') {
    const dd = t.openAt ? daysLeft(t.openAt) : null;
    hero = [null, dd > 1 ? `${dd}일 뒤 공개` : dd === 1 ? '내일 공개' : '곧 공개', S2.blue];
    caption = [fig('공개', mdhm(t.openAt)), fig('제한시간', `${t.minutes / 60}시간`), fig('작전 부대', t.unit || '—')];
  } else if (st === '진행 중') {
    // 쓰는 중 (사용자 2026-11-16 「남은 시간? 오케이 · 산출물 왜 필요하고 · 1단계 이어서 하는거 중요해서 저리 크게 넣었냐?」 → 「몇시간 남은거 왤케 크게」):
    //   큰 글자 없음 — 「작성 중」 한 줄 + 아래 작게 남은 시간 · 마감. 단계는 단추 글자 (「이어서 작성 · 2단계」) 로만 · 산출물 수와 막대는 뺐다
    const left = m ? remaining(m.startedAt, t.minutes) : null;
    hero = m ? (left === '00:00:00' ? [null, '제한시간 끝', S2.red] : [null, '작성 중', S2.blue]) : [null, '작성 전', S2.sub];
    caption = m ? [left !== '00:00:00' && fig('남은 시간', <span style={{ fontFamily: mono }}>{left}</span>), fig('마감', mdhm(t.closeAt))].filter(Boolean) : [fig('제한시간', `${t.minutes / 60}시간`), fig('작전 부대', t.unit || '—')];
  } else if (st === '평가 대기') {
    hero = [null, '제출 완료 · 결과 공개 전', S2.blue];
    caption = [fig('제출', mdhm(m?.submittedAt)), fig('소요', v.used)];
  } else if (st === '평가 완료') {
    hero = g ? [<ScoreLine total={g.total} grade={g.grade} pass={g.pass} size={24} />, '', S2.ink] : [null, '결과 공개', S2.green]; // 점수는 어디서나 「88 B+ 합격」 (평가 결과 · 교관 답안 목록과 같게)
    caption = [fig('제출', mdhm(m?.submittedAt)), fig('소요', v.used)];
  } else {
    hero = [null, m ? '제출 안 함 · 마감' : '작성 안 함 · 마감', S2.red];
    caption = [fig('마감', mdhm(t.closeAt))];
  }
  const strong = st === '진행 중' || st === '평가 완료';
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }}>
      <TitleRow t={t} right={<span style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 'none' }}><StageDots i={stageOf(v)} names={STU_NAMES} /><StateLabel s={v.state} /></span>} />
      <HeroRow hero={hero} caption={caption} action={v.primary && <button type="button" style={(strong ? S2.tint : S2.soft)({ height: 48, padding: '0 20px', fontSize: 16, fontWeight: 700 })} onClick={() => nav(v.primary[1])}>{v.primary[0]}</button>} />
      {bar && <div title={bar[1]} style={{ height: 6, borderRadius: 3, background: '#F2F4F6', overflow: 'hidden' }}><div style={{ width: `${bar[0]}%`, height: '100%', background: S2.blue }} /></div>}
      {/* 아래 도구 (교관과 같게 늘 숫자): 교관에게 질문 · 학습자료 (결과 카드) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        <button type="button" style={linkBtn} onClick={() => nav(v.path('QnA'))}>교관에게 질문<QCount total={q.total || 0} open={(q.total || 0) - (q.answered || 0)} /></button>
        {st === '평가 완료' && t.learn && <button type="button" style={linkBtn} onClick={() => nav(v.path('Learn'))}>학습자료</button>}{/* 볼 학습자료가 있을 때만 (서버 learn) */}
      </div>
    </section>
  );
}

// 과제 목록 — 교관 「과제 목록」 과 같은 모양 (사용자 2026-11-12 「아직 학생, 교관 메인 스타일이 일치하지 않는데」):
//   단계 태그 (전체 · 작성 · 제출 · 결과 · 미제출 — 첫 화면 맨 위에 있던 것, 사용자 2026-11-13 「저 태그는 밑에 리스트에 있어야」) 로 거름 ·
//   5줄 + 「모두 보기 ›」 (누르면 이 자리에서 전체 · 찾기 · 10줄씩) · 칸 = 과제 · 상태 · 기간 · 결과 · 질문 (교관은 결과 대신 제출)
//   줄을 누르면 그 과제의 다음 할 일 (작성 · 답안 보기 · 평가 결과 · 공개 전이면 교관에게 질문)
const LIST_COLS = 'minmax(0, 1fr) 140px 190px 130px 120px 44px';
function TaskList({ rows, nav }) {
  const [all, setAll] = useState(false);
  const [f, setF] = useState(''); // '' = 전체 · 아니면 학생 단계 (미제출 포함)
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const qq = q.trim().toLowerCase();
  const list = rows.filter(({ t, v }) => (!f || groupOf(f).includes(v.status)) && (!all || !qq || `${t.code} ${t.title}`.toLowerCase().includes(qq)))
    .sort((a, b) => String(b.t.openAt || '').localeCompare(String(a.t.openAt || '')) || b.t.id - a.t.id);
  const PER = all ? 10 : 5, pages = Math.max(1, Math.ceil(list.length / PER)), pg = all ? Math.min(page, pages - 1) : 0;
  const shown = list.slice(pg * PER, pg * PER + PER);
  return (
    <section aria-label="과제 목록" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700 }}>과제 목록</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {[['', '전체'], ...[...STU_NAMES, '미제출'].map((k) => [k, k])].map(([k, n]) => { const c = k ? rows.filter((x) => groupOf(k).includes(x.v.status)).length : rows.length; if (k && !c) return null;
          return <button key={k || 'all'} type="button" aria-pressed={f === k} style={S2.pill(f === k)} onClick={() => { setF(k); setPage(0); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{c}</span></button>; })}
        <span style={{ flex: 1 }} />
        {all && <input aria-label="과제 검색" placeholder="번호 · 제목 검색" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ height: 36, width: 200, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 14, fontFamily: font }} />}
        <button type="button" style={linkBtn} onClick={() => { setAll(!all); setPage(0); setQ(''); }}>{all ? '5개만 보기' : `${f || '전체 과제'} ${list.length}개 모두 보기 ›`}</button>
      </div>
      <div role="table" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
        <div role="row" className="tl-row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
          <span>과제</span><span>상태</span><span>기간</span><span>결과</span><span style={{ textAlign: 'right' }}>질문</span><span />
        </div>
        {shown.map(({ t, v }, i) => {
          const [tl, tbg, tfg] = TYPE[t.type] || TYPE.atk, g = t.grade, qn = t.questions || {};
          const go = () => nav(v.primary ? v.primary[1] : v.path('QnA'));
          return (
            <div key={t.id} role="row" className="tl-row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <button type="button" onClick={go} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, height: 56, padding: 0, border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                <span style={S2.tag(tbg, tfg)}>{tl}</span>
                <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</span>
              </button>
              <StateLabel s={v.state} size={14} align="left" />
              <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap' }}>{span(t.openAt, t.closeAt)}</span>
              <span style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{v.status === '평가 완료' && g ? <ScoreLine total={g.total} grade={g.grade} pass={g.pass} size={17} /> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              <span style={{ fontSize: 14, textAlign: 'right' }}>{qn.total ? <button type="button" onClick={() => nav(v.path('QnA'))} style={{ border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink }}><QCount total={qn.total} open={qn.total - (qn.answered || 0)} /></button> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              <span />
            </div>
          );
        })}
        {!shown.length && <div style={{ padding: '32px 20px', textAlign: 'center', color: S2.sub, fontSize: 15 }}>{rows.length ? '조건에 맞는 과제 없음' : '배정된 과제 없음'}</div>}
      </div>
      {all && pages > 1 && <span style={{ fontSize: 13, color: S2.sub, textAlign: 'center' }}>{list.length}개 중 {pg * PER + 1}–{Math.min(list.length, pg * PER + PER)}</span>}
      {all && <Pager page={pg} pages={pages} onPage={setPage} />}
    </section>
  );
}

export default function StudentHome({ user, onLogout }) {
  const nav = useNavigate();
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(new Date());
  const [moreNow, setMoreNow] = useState(false);
  const load = () => api.get('/tasks').then((r) => { setTasks(r); setError(''); setOnline(true); }).catch((e) => { setError(e.message); setOnline(false); setTasks((x) => x || []); });
  // 1초마다: 카드의 남은 시간
  useEffect(() => { load(); const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  useLive(() => { clearTimeout(StudentHome.t); StudentHome.t = setTimeout(load, 300); });
  const rows = (tasks || []).map((t) => ({ t, v: view(t) }));
  const pend = pendingCount(rows.filter((x) => x.t.mine?.id).map((x) => x.t.mine.id));
  // 지금 할 일 = 손댈 것이 있는 과제: 작성할 과제 (마감 가까운 순) → 아직 열어 보지 않은 평가 결과 (새 것부터 — 결과 화면을 열면 빠진다, 사용자 2026-11-12 「열어 보면 빠지게」)
  const todo = [
    ...rows.filter((x) => x.v.status === '진행 중').sort((a, b) => String(a.t.closeAt || '9').localeCompare(String(b.t.closeAt || '9'))),
    ...rows.filter((x) => x.v.status === '평가 완료' && !x.t.mine?.resultSeenAt).sort((a, b) => String(b.t.releasedAt).localeCompare(String(a.t.releasedAt)))
  ];
  // 카드는 넷까지 (두 줄) — 나머지는 「n개 더」 로 펼친다 (사용자 2026-11-16 「지금 할 일에는 총 몇개 과제까지 있을 수 있는겨?」)
  const cards = moreNow ? todo : todo.slice(0, 4);
  return (
    // 상단 바는 스크롤 칸 안에 붙여 둔다 (sticky) — 교관 첫 화면과 같이 아래 카드와 좌우 끝이 같다
    <div style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', overflowY: 'auto', background: C.bg, color: C.ink, fontFamily: font }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 30, borderBottom: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', gap: 4 }}>
        <Brand title="내 과제" />
        {/* 동기화: 문제가 있을 때만 (동기화 대기 n건 · 연결 끊김) — 정상일 때 「동기화됨」 은 늘 같은 말 (2026-11-11) */}
        {!(online && !pend) && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 10px', fontSize: 13, fontWeight: 600, color: '#B25E00', whiteSpace: 'nowrap' }}><i style={{ width: 8, height: 8, borderRadius: '50%', background: '#F57800' }} />{pend ? `동기화 대기 ${pend}건` : '연결 끊김'}</span>}
        <Bell list={notices(tasks || [], now.getTime())} user={user} now={now} nav={nav} />
        <Profile user={user} role="학생장교" onLogout={onLogout} items={[{ label: '도/서식 보관함', icon: ICON.layers, onClick: () => nav('/s/library') }]} />{/* 이름 메뉴 › 도/서식 보관함 (교관 「루브릭 · 학생 명단」 처럼 따로 들어가는 화면) */}
      </header>
      <main style={{ padding: '20px 24px 32px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
          {/* 맨 위 = 지금 할 일 (카드) — 단계별로 고르기는 아래 과제 목록의 태그로 (교관 첫 화면과 같다) */}
          <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, flex: 1 }}>지금 할 일 <span style={{ color: S2.sub, fontWeight: 500 }}>{todo.length}</span></h2>
          {todo.length > 4 && <button type="button" style={linkBtn} onClick={() => setMoreNow(!moreNow)}>{moreNow ? '넷만 보기' : `${todo.length - 4}개 더`}</button>}
        </div>
        {tasks === null && <Loading />}
        {error && <Notice kind="error">{error}</Notice>}
        {tasks && (cards.length
          ? <div className="now-grid">{cards.map(({ t, v }) => <NowCard key={t.id} t={t} v={v} nav={nav} />)}</div>
          : <section style={{ ...S2.card, alignItems: 'center', padding: '28px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{'지금 할 일 없음'}</span></section>)}
        {tasks && <div style={{ marginTop: 12 }}><TaskList rows={rows} nav={nav} /></div>}
      </main>
    </div>
  );
}
