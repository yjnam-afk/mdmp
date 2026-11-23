// 학생장교 첫 화면 · 내 과제 — 교관 첫 화면 (pages/inst/Home.jsx) 과 같은 틀 (사용자 2026-11-12 「아예 교관 메인처럼 학생 메인을 맞춰줘」):
//   상단 바 (pages/TopBar.jsx: 로고 · 내 과제 / 동기화 문제 · 알림 · 내 이름 메뉴)
//   → 「할 일」 큰 카드: 쓸 과제 (진행 중, 마감 가까운 순) → 공개 예정 (공개 가까운 순) — 결과 · 답변은 알림과 목록의 「새 결과」 · 「새 답변」
//   → 「전체 과제」 목록: 상태 칩 · 번호 · 제목 검색 · 최신 순 · 10줄씩
//   · 알림 목록 = 과제 (공개 · 마감 임박 · 미제출 마감 · 결과 공개) · 질문 답변 — 정책은 pages/LiveNotice 머리말
//   · 실시간: 서버 변경이 오면 목록을 다시 받는다 · 동기화 문제 (단말에만 있는 답안 변경 · 연결 끊김) 는 있을 때만 상단에
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, mdhm, hhmm, remaining } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { pendingCount } from '../../data/answer.js';
import { STEPS } from '../../../../shared/mdmp.js';
import { C, font, mono, TYPE, Notice, S2, QCount, Loading, ScoreLine, Frame } from '../ui.jsx';
import { Brand, TopBtn, Profile, ICON } from '../TopBar.jsx';
import { StateLabel, TitleRow, HeroRow, linkBtn, fig, Pager, span, dateOf, daysLeft } from '../TaskParts.jsx';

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
  // 상태 글자 (교관 화면과 같은 규칙): 단계 이름 + 아래 작은 글자 = 그 상태의 날 (진행 중은 「마감 D-n · 날짜」)
  const tip = [t.openAt && `시작 ${mdhm(t.openAt)}`, t.closeAt && `마감 ${mdhm(t.closeAt)}`, t.releasedAt && `결과 공개 ${mdhm(t.releasedAt)}`].filter(Boolean).join(' · ');
  //   색 = 단계 하나에 하나 · 교관과 같은 단계는 같은 색 (ui.jsx STATUS 머리말): 공개 예정 보라 · 진행 중 파랑 · 제출 완료 주황 · 결과 공개 초록 · 미제출 빨강
  //   마감 임박은 색 대신 아래 작은 글자 (「마감 D-1」 · 「오늘 마감」) 를 굵게
  const state = status === '진행 중' ? ['진행 중', S2.blue, tip, t.closeAt ? `${dleft > 0 ? `마감 D-${dleft}` : '오늘 마감'} · ${dateOf(t.closeAt)}` : '', dleft != null && dleft <= 1]
    : status === '공개 예정' ? ['공개 예정', S2.purple, tip, dateOf(t.openAt)]
    : status === '평가 대기' ? ['제출 완료', S2.orange, tip, dateOf(m.submittedAt)] // 학생에게 「평가 대기 · 평가 완료」 대신 제출 · 결과 (위 단계와 같은 말)
    : status === '평가 완료' ? ['결과 공개', S2.green, tip, dateOf(t.releasedAt)]
    : ['미제출', S2.red, tip, dateOf(t.closeAt)];
  const primary = status === '진행 중' ? (m ? [`이어서 작성 · ${step.n}단계`, path(step.screen)] : ['작성 시작', path('Main')])
    : status === '평가 완료' ? ['평가 결과 · 피드백', path('Result')]
    : status === '평가 대기' ? ['제출 답안 보기', path('Main')]
    : status === '미제출' && st === 'released' && t.learn ? ['학습자료', path('Learn')] // 결과 공개 뒤 미제출 = 평가 결과가 없어 학습자료가 할 일 (줄 단추 하나 — 사용자 2026-11-23 「결과보기와 학습자료가 나란히」)
    : status === '미제출' && m ? ['작성한 답안 보기', path('Main')]
    : status === '공개 예정' && t.preview ? ['문제지 미리 보기', path('Preview')] : null; // 사전 열람 허용 (배포 설정) — 작성은 공개 뒤
  const used = submitted && m.startedAt ? Math.round((Date.parse(m.submittedAt) - Date.parse(m.startedAt)) / 60000) + '분' : '—';
  return { status, state, primary, step, have, req, prog, m, path, used };
}

// 알림 목록 (학생 알림 정책 — pages/LiveNotice): 과제 · 질문 답변 두 묶음, 새 것부터. 줄을 누르면 그 화면
//   과제   공개 예정 · 공개 · 마감 임박 (24시간 안, 미제출) · 미제출 마감 · 결과 공개 (제출한 과제) — 읽지 않음 = 지난번 알림 목록을 연 뒤
//   질문   답변 온 과제마다 한 줄 — 읽지 않음 = 아직 열어 보지 않은 답변 (서버 answer_seen_at)
// 질문 화면: 새 답변이 하나면 그 질문으로 바로 (?q=) · 여럿이면 질문 화면 (새 답변이 맨 위 — QnA.jsx)
const qnaPath = (t, v) => (t.questions?.unread === 1 && t.questions.unreadId ? `${v.path('QnA')}?q=${t.questions.unreadId}` : v.path('QnA'));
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
    if (q.answered) qna.push({ text: q.unread ? `${tag} 새 답변 ${q.unread}건` : `${tag} 답변 ${q.answered}건`, at: q.lastAnsweredAt, unread: q.unread > 0, go: qnaPath(t, v) });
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
//   작성 (공개 예정 · 진행 중) › 제출 (결과 공개 전) › 결과 — 과제 목록 태그 (미제출은 따로)
const STU_STAGES = [['작성', ['공개 예정', '진행 중']], ['제출', ['평가 대기']], ['결과', ['평가 완료']]];
const STU_NAMES = STU_STAGES.map(([n]) => n);
const groupOf = (k) => (k === '미제출' ? ['미제출'] : STU_STAGES.find(([n]) => n === k)?.[1] || []);

// 과제 카드 = 쓸 과제 (진행 중) · 공개 예정 — 교관 카드와 같은 틀: 제목 줄 (타입 · 제목 · 상태) → 상태 한 줄 + 주 단추 → 아래 도구 줄
//   작성 전 (제한시간 · 작전 부대) · 작성 중 (남은 시간 · 마감) · 제한시간 끝 — 단추 「작성 시작」 / 「이어서 작성 · n단계」
//   공개 예정 (n일 뒤 공개 · 공개 일시 · 제한시간 · 작전 부대) — 사전 열람을 허용한 과제만 「문제지 미리 보기」 (회색)
function NowCard({ t, v, nav }) {
  const m = v.m, q = t.questions || {};
  // 큰 글자 없음 (사용자 2026-11-16 「몇시간 남은거 왤케 크게」) — 단계는 단추 글자로만
  const soon = v.status === '공개 예정', dd = soon && t.openAt ? daysLeft(t.openAt) : null;
  const left = m ? remaining(m.startedAt, t.minutes) : null;
  const hero = soon ? [null, dd > 1 ? `${dd}일 뒤 공개` : dd === 1 ? '내일 공개' : '곧 공개', S2.purple] : m ? (left === '00:00:00' ? [null, '제한시간 끝', S2.red] : [null, '작성 중', S2.blue]) : [null, '작성 전', S2.sub];
  const caption = soon ? [fig('공개', mdhm(t.openAt)), fig('제한시간', `${t.minutes / 60}시간`), fig('작전 부대', t.unit || '—')] : m ? [left !== '00:00:00' && fig('남은 시간', <span style={{ fontFamily: mono }}>{left}</span>), fig('마감', mdhm(t.closeAt))].filter(Boolean) : [fig('제한시간', `${t.minutes / 60}시간`), fig('작전 부대', t.unit || '—')];
  return (
    <section style={{ ...S2.card, gap: 12, height: '100%' }}>
      <TitleRow t={t} right={<StateLabel s={v.state} />} />
      <HeroRow hero={hero} caption={caption} action={v.primary && <button type="button" style={(soon ? S2.soft : S2.tint)({ height: 48, padding: '0 20px', fontSize: 16, fontWeight: 700 })} onClick={() => nav(v.primary[1])}>{v.primary[0]}</button>} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        <button type="button" style={linkBtn} onClick={() => nav(v.path('QnA'))}>교관에게 질문<QCount total={q.total || 0} open={(q.total || 0) - (q.answered || 0)} /></button>
      </div>
    </section>
  );
}

// 목록 줄의 새 결과 · 새 답변 = 값 앞 주황 점 (사용자 2026-11-18 「새 결과는.. 태그 말고 딴 방법」 → 「점 하나」). 열어 보면 꺼진다 (결과 result_seen_at · 답변 answer_seen_at)
const NewDot = ({ label }) => <i role="img" aria-label={label} title={label} style={{ position: 'absolute', left: -12, top: '50%', marginTop: -4, width: 8, height: 8, borderRadius: '50%', background: '#F57800' }} />; // 알림 목록의 「읽지 않음」 점과 같은 모양 · 칸 앞 틈에 (값은 칸 머리와 맞춘 자리 그대로)

// 과제 목록 — 교관 「과제 목록」 과 같은 모양 (사용자 2026-11-12 「아직 학생, 교관 메인 스타일이 일치하지 않는데」):
//   단계 태그 (전체 · 작성 · 제출 · 결과 · 미제출 — 첫 화면 맨 위에 있던 것, 사용자 2026-11-13 「저 태그는 밑에 리스트에 있어야」) 로 거름 ·
//   5줄 + 「모두 보기 ›」 (누르면 이 자리에서 전체 · 찾기 · 10줄씩) · 칸 = 과제 · 상태 · 기간 · 결과 · 질문 (교관은 결과 대신 제출)
//   줄을 누르면 그 과제의 다음 할 일 (작성 · 답안 보기 · 평가 결과 · 공개 전이면 교관에게 질문)
// 칸 폭 = 내용에 맞춤 (상태 「마감 D-5」 · 기간 「11-18 ~ 11-23」 · 결과 「66 D 불합격」 · 질문 「2 · 대기 1」) — 남는 폭은 과제명에 (사용자 2026-11-18 「각 열마다 폭.. 저렇게밖에 조정이 안되냐」 — 기간 190 · 상태 140 이 비어 있었다)
// 줄 단추 이름 (칸이 좁아 짧게 — 카드는 「이어서 작성 · 2단계」 「평가 결과 · 피드백」)
const ROW_BTN = { '진행 중': null, '평가 완료': '결과 보기', '평가 대기': '답안 보기', '미제출': '답안 보기', '공개 예정': '미리 보기' };
const LIST_COLS = 'minmax(0, 1fr) 110px 104px 130px 96px 104px'; // 끝 = 줄 단추 (교관 목록과 같은 자리)
// 「모두 보기 ›」 = 따로 화면 (/s/tasks · 찾기 · 10줄씩) — 교관 「전체 과제」 (/i/tasks) 와 같게. 제자리에서 펼치면 같은 단추가 「5개만 보기」 · 「접기」 가 됐다
//   (사용자 2026-11-23 「5개만 보기는 또 뭐래」 · 「접기가 맞아?」)
function TaskList({ rows, nav, compact, initial = '' }) {
  const all = !compact;
  const [f, setF] = useState(initial); // '' = 전체 · 아니면 학생 단계 (미제출 포함)
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const qq = q.trim().toLowerCase();
  const list = rows.filter(({ t, v }) => (!f || groupOf(f).includes(v.status)) && (!all || !qq || `${t.code} ${t.title}`.toLowerCase().includes(qq)))
    .sort((a, b) => String(b.t.openAt || '').localeCompare(String(a.t.openAt || '')) || b.t.id - a.t.id);
  const PER = all ? 10 : 5, pages = Math.max(1, Math.ceil(list.length / PER)), pg = all ? Math.min(page, pages - 1) : 0;
  const shown = list.slice(pg * PER, pg * PER + PER);
  return (
    <section aria-label="과제 목록" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {compact && <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700 }}>과제 목록</h2>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span role="group" aria-label="단계" style={S2.segBox()}>{[['', '전체'], ...[...STU_NAMES, '미제출'].map((k) => [k, k])].map(([k, n]) => { const c = k ? rows.filter((x) => groupOf(k).includes(x.v.status)).length : rows.length; if (k && !c) return null;
          return <button key={k || 'all'} type="button" aria-pressed={f === k} style={S2.seg(f === k)} onClick={() => { setF(k); setPage(0); }}>{n}<span style={{ opacity: 0.55, fontWeight: 500 }}>{c}</span></button>; })}</span>
        <span style={{ flex: 1 }} />
        {all && <input aria-label="과제 검색" placeholder="번호 · 제목 검색" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ height: 36, width: 200, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: `1px solid ${C.line}`, background: '#FFFFFF', color: S2.ink, fontSize: 14, fontFamily: font }} />}
        {compact && <button type="button" style={linkBtn} onClick={() => nav(`/s/tasks${f ? '?status=' + encodeURIComponent(f) : ''}`)}>{`${f || '전체 과제'} ${list.length}개 모두 보기 ›`}</button>}
      </div>
      <div role="table" style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, overflow: 'hidden' }}>
        <div role="row" className="tl-row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', height: 44, padding: '0 20px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: S2.sub }}>
          <span>과제</span><span>상태</span><span>기간</span><span>결과</span><span>질문</span><span />{/* 칸 머리 · 값 모두 왼쪽 맞춤 (질문만 오른쪽이었다 — 사용자 2026-11-18 「왔다리 갔다리」) */}
        </div>
        {shown.map(({ t, v }, i) => {
          const [tl, tbg, tfg] = TYPE[t.type] || TYPE.atk, g = t.grade, qn = t.questions || {};
          const go = () => nav(v.primary ? v.primary[1] : v.path('QnA'));
          return (
            <div key={t.id} role="row" className="tl-row" style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 12, alignItems: 'center', minHeight: 56, padding: '0 20px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <button type="button" onClick={go} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, minHeight: 56, padding: '8px 0', border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: font, color: S2.ink }}>
                <span style={S2.tag(tbg, tfg)}>{tl}</span>
                <span style={{ fontFamily: mono, fontSize: 13, color: S2.sub, flex: 'none' }}>{t.code}</span>
                {/* 과제명 전체 (두 줄까지 감김 — 사용자 2026-11-18 「목록에서도 제목 전체가」) */}<span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{t.title}</span>
              </button>
              <StateLabel s={v.state} size={14} align="left" list />
              <span style={{ fontSize: 13, color: S2.sub, whiteSpace: 'nowrap' }}>{span(t.openAt, t.closeAt)}</span>
              <span style={{ fontSize: 14, whiteSpace: 'nowrap', position: 'relative', display: 'flex', alignItems: 'center' }}>{v.status === '평가 완료' && g ? <ScoreLine total={g.total} grade={g.grade} pass={g.pass} size={17} /> : <span style={{ color: '#B0B8C1' }}>—</span>}{v.status === '평가 완료' && !t.mine?.resultSeenAt && <NewDot label="새 결과" />}</span>
              <span style={{ fontSize: 14, position: 'relative', display: 'flex', alignItems: 'center' }}>{qn.total ? <button type="button" onClick={() => nav(qnaPath(t, v))} style={{ border: 'none', background: 'none', padding: '8px 0', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink }}><QCount total={qn.total} open={qn.total - (qn.answered || 0)} bare /></button> : <span style={{ color: '#B0B8C1' }}>—</span>}{qn.unread > 0 && <NewDot label="새 답변" />}</span>
              {/* 줄 단추 = 그 과제의 다음 일 (카드 주 단추와 같은 화면 · 짧은 이름) — 교관 목록처럼 (사용자 2026-11-18 「학생 목록에는 버튼 안 넣어도 되는겨?」 — 과제명을 눌러야 갔다) */}
              {/* 줄 단추는 하나 (사용자 2026-11-23 「결과보기와 학습자료가 나란히」): 학습자료는 평가 결과 화면 머리 메뉴 「평가 결과 · 학습자료 · 교관에게 질문」 에서.
                  결과 공개 뒤 미제출이면 줄 단추가 학습자료 (view primary) */}
              {v.primary ? <button type="button" style={S2.soft({ height: 36, padding: '0 8px', fontSize: 14, width: '100%' })} onClick={() => nav(v.primary[1])}>{v.status === '진행 중' ? (v.m ? '이어서 작성' : '작성 시작') : v.primary[0] === '학습자료' ? '학습자료' : ROW_BTN[v.status] || v.primary[0]}</button> : <span />}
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

// 전체 과제 화면 (/s/tasks) — 첫 화면 과제 목록의 「모두 보기 ›」 (교관 InstTasks 와 같은 틀)
export function StudentTasks() {
  const nav = useNavigate();
  const [params] = useSearchParams(); // ?status=결과 — 첫 화면에서 고른 단계 태그 그대로
  const [tasks, setTasks] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get('/tasks').then(setTasks).catch((e) => { setErr(e.message); setTasks((x) => x || []); });
  useEffect(() => { load(); }, []);
  useLive(() => { clearTimeout(StudentTasks.t); StudentTasks.t = setTimeout(load, 300); });
  return (
    <Frame title="전체 과제">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {err && <Notice kind="error">{err}</Notice>}
        {tasks === null ? <Loading /> : <TaskList rows={tasks.map((t) => ({ t, v: view(t) }))} nav={nav} initial={params.get('status') || ''} />}
      </div>
    </Frame>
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
  // 할 일 = 쓸 과제 (작성 전 · 작성 중, 마감 가까운 순) → 공개 예정 (공개 가까운 순) — 제출하거나 마감되면 빠진다. 열어 봤는지로 빠지지 않는다
  //   제목 「지금 할 일」 → 「할 일」 (사용자 2026-11-18 「공개 예정도 메인에 뜨긴 해야하는데, 제목에 부딪치네」 → 「할 일..?」 — 교관은 「지금 할 일」 그대로)
  //   결과 · 질문 답변은 받아 볼 것이라 카드 대신 알림 + 목록 줄의 「새 결과」 · 「새 답변」 (사용자 2026-11-18 「학생 교관 모두 오케이」 — 교관은 할 일이 끝나야 빠지는 지금 규칙 그대로)
  const todo = [
    ...rows.filter((x) => x.v.status === '진행 중').sort((a, b) => String(a.t.closeAt || '9').localeCompare(String(b.t.closeAt || '9'))),
    ...rows.filter((x) => x.v.status === '공개 예정').sort((a, b) => String(a.t.openAt || '9').localeCompare(String(b.t.openAt || '9')))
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
          {/* 맨 위 = 할 일 (카드) — 단계별로 고르기는 아래 과제 목록의 태그로 (교관 첫 화면과 같다) */}
          <h2 style={{ margin: '0 0 0 2px', fontSize: 18, fontWeight: 700, flex: 1 }}>할 일 <span style={{ color: S2.sub, fontWeight: 500 }}>{todo.length}</span></h2>
          {todo.length > 4 && <button type="button" style={linkBtn} onClick={() => setMoreNow(!moreNow)}>{moreNow ? '넷만 보기' : `${todo.length - 4}개 더`}</button>}
        </div>
        {tasks === null && <Loading />}
        {error && <Notice kind="error">{error}</Notice>}
        {tasks && (cards.length
          ? <div className="now-grid">{cards.map(({ t, v }) => <NowCard key={t.id} t={t} v={v} nav={nav} />)}</div>
          : <section style={{ ...S2.card, alignItems: 'center', padding: '28px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>{'할 일 없음'}</span></section>)}
        {tasks && <div style={{ marginTop: 12 }}><TaskList rows={rows} nav={nav} compact /></div>}
      </main>
    </div>
  );
}
