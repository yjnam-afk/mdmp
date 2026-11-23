// 교관 · 마감 · 결과 공개 (/i/:taskId/Release)
//   진행 중 → 「작성 마감」(POST /tasks/:id/close, 제출 · 미제출 수 확인) · 상태 7칸 → GET /tasks/:id/release state
//   공개 항목 6종 · 미채점 답안 처리(공개에서 제외 / 채점 끝날 때까지 공개 보류) · 공개 전 확인(채점 · 2차 채점 · 학습 자료집 →
//   답안 목록 · 답안 평가 · 학습자료 화면) · 「결과 공개」 POST /tasks/:id/release · 공개 후 항목 바꿔 다시 저장 · 「공개 취소」 POST unrelease
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { C, mono, card, btn, h2, STATUS, Frame, Notice, ConfirmButton, Loading, S2 } from '../ui.jsx';
import { notify } from '../LiveNotice.jsx';

const ITEMS = [
  ['grade', '등급 · 총점', '총점 · 최종 등급 · 치명적 오류 · 학급 점수 분포'],
  ['areas', '영역별 등급', '루브릭 영역별 등급 (7단계)'],
  ['common', '공통 지표', '용어 · 부호 / 단계 간 연계 / 적합성 … 양호 · 보완'],
  ['comment', '교관 코멘트', '종합 · 단계별 코멘트'],
  ['ann', '교관 주석', '학생 도/서식 위 교관 주석'],
  ['learn', '학습자료', '우수 사례와 전형적 오류']
];
// 처음 공개할 때는 아무것도 고르지 않은 채 (F5 — 검수 2026-11-20: 빠진 항목은 「공개」 로 처리됐다) · 한 번 공개한 뒤에는 저장된 값
const NO_ITEMS = {};
const DEFAULT_ITEMS = Object.fromEntries(ITEMS.map(([k]) => [k, true])); // 예전 공개 기록에 없는 항목 (보이는 값 · 비교용)
const allPicked = (items) => ITEMS.every(([k]) => typeof items[k] === 'boolean');

function Toggle({ on, onPick, title, desc }) {
  const seg = (v, label) => <button type="button" aria-pressed={on === v} onClick={() => onPick(v)} style={{ height: 36, padding: '0 12px', border: 'none', borderRadius: 8, background: on === v ? '#FFFFFF' : 'transparent', boxShadow: on === v ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on === v ? (v ? '#1B64DA' : C.ink) : C.sub, fontSize: 14, fontWeight: on === v ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{label}</button>;
  return (
    <div role="group" aria-label={`${title} 공개 여부`} style={{ minHeight: 60, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', borderRadius: 12, border: `1px solid ${on === undefined ? C.warn : C.input}`, background: '#FFFFFF', boxSizing: 'border-box' }}>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{title}{on === undefined && <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 600, color: C.warn }}>고르기 전</span>}</span>
        <span style={{ fontSize: 12, color: C.sub }}>{desc}</span>
      </span>
      <span style={{ flex: 'none', display: 'inline-flex', gap: 2, padding: 3, borderRadius: 10, background: '#F2F4F6' }}>{seg(true, '공개')}{seg(false, '비공개')}</span>
    </div>
  );
}

// 학습자료 칸 설명: 학생이 받는 것은 「학생에게 보내기」 로 보낸 것뿐 (grading/learn.js liveBook sent) — 고른 건수만 보여 주면 학생은 「없음」 인데 「6건」 이었다 (재검수 2026-11-20)
const learnDesc = (s) => {
  const pick = s.learnCount || 0, sent = s.learnSent || 0;
  if (!pick && !sent) return '고른 학습자료 없음';
  if (!sent) return `${pick}건 골랐음 · 학생에게 아직 안 보냄`;
  return sent === pick ? `학생에게 보낸 학습자료 ${sent}건` : `학생에게 보낸 ${sent}건 · 고친 뒤 다시 보내야 반영 (지금 ${pick}건)`;
};
export default function Page() {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState(NO_ITEMS);
  const [missing, setMissing] = useState('exclude');

  const take = useCallback((d) => {
    setData(d);
    const rel = d.task.release || {};
    setItems(d.task.status === 'released' ? { ...DEFAULT_ITEMS, ...(rel.items || {}) } : { ...(rel.items || {}) }); // 공개 전 = 고른 것만 (처음엔 비어 있음)
    setMissing(rel.missing === 'wait' ? 'wait' : 'exclude');
  }, []);
  const load = useCallback(() => api.get(`/tasks/${taskId}/release`).then(take).catch((e) => setErr(e.message)), [taskId, take]);
  useEffect(() => { load(); }, [load]);

  if (err && !data) return <Frame title="결과 공개"><Notice kind="error">{err}</Notice></Frame>;
  if (!data) return <Loading />;
  const { task, state: s } = data;
  const id = task.id;
  const st = task.status;
  const [sl, sbg, sfg] = STATUS[st] || STATUS.open;
  const rel = task.release || {};
  const savedItems = { ...DEFAULT_ITEMS, ...(rel.items || {}) };
  const changed = st === 'released' && (ITEMS.some(([k]) => savedItems[k] !== items[k]) || (rel.missing === 'wait' ? 'wait' : 'exclude') !== missing);
  const left = s.grading + s.ungraded;

  const act = async (fn, ok) => {
    setBusy(true); setMsg(null);
    try { const d = await fn(); if (d && d.task && d.state) take(d); else await load(); notify(ok); } // 화면 안 「작성 마감」 같은 글 대신 알림 하나 // 작성 마감 · 결과 공개 · 공개 취소 · 공개 항목 저장 = 화면 아래 알림
    catch (e) { setMsg(['error', e.message]); } finally { setBusy(false); }
  };
  const close = () => act(() => api.post(`/tasks/${id}/close`), '작성 마감');
  const release = () => (allPicked(items) ? act(() => api.post(`/tasks/${id}/release`, { items, missing }), st === 'released' ? '공개 항목 저장' : '결과 공개') : setMsg(['warn', '공개 항목을 모두 정해 주세요']));
  const unrelease = () => act(() => api.post(`/tasks/${id}/unrelease`), '결과 공개 취소');

  const tiles = [
    ['제출', `${s.submitted} / ${s.total}`, C.ink], ['미제출', s.notSubmitted, s.notSubmitted ? C.red : C.ink], ['채점 완료', s.done, C.ink],
    // 숫자 색은 손댈 것이 있을 때만 (0 인데 주황 · 빨강이었다 — 사용자 2026-11-16 「컬러가 들어가서 먼저 눈에 띈다」)
    ['채점 중', s.grading, s.grading ? C.warn : C.ink], ['2차 필요', s.second, s.second ? C.red : C.ink], ['미채점', s.ungraded, s.ungraded ? C.warn : C.ink]
  ];
  // 공개 전 확인: [됨?, 이름표, 무슨 뜻인지 한 문장, 이동 단추] (사용자 2026-11-16 「공개 전 확인 항목들 이해가 잘 안 가고」 — 상태만 늘어놓아 무엇을 확인하는지 몰랐다)
  const checks = [
    [left === 0, '채점', left === 0 ? `${s.submitted}건 모두 채점` : [s.grading && `채점 중 ${s.grading}건`, s.ungraded && `미채점 ${s.ungraded}건`].filter(Boolean).join(', '), left ? [['답안 평가', `/i/${id}/Instructor`]] : []],
    // 2차 채점 (2026-11-15): 학생 점수는 늘 1차 — 교관이 요청한 2차 · 표본 2차가 남았거나 1차 · 2차 차이가 크면 (협의 필요) 알리기만 한다
    // 교관이 요청한 2차 (공개 전에 끝낼 일) 와 마감 때 자동으로 고른 표본 2차 (일치도 확인용 · 공개와 무관) 를 나눠 말한다 — 「모두 끝남 ✓」 옆에 「표본 남음」 이 같이 떠 모순으로 읽혔다 (감사 2026-11-23 B5)
    [s.second === 0, '요청한 2차', s.second === 0 ? '교관이 요청한 2차 채점 없음 · 모두 끝남' : `2차 채점 ${s.second}건 남음, 공개는 1차 등급`, []],
    ...(s.sampleLeft ? [[false, '표본 2차', `일치도 확인용 표본 ${s.sampleLeft}건 남음 (공개 등급과 무관)${s.sampleNoGrader ? `, ${s.sampleNoGrader}건은 2차 교관 미지정 — 답안 평가에서 지정` : ''}`, s.sampleNoGrader ? [['답안 목록', `/i/${id}/InstQueue`]] : []]] : []),
    ...(s.review ? [[false, '채점 협의', `1차와 2차 등급 차이 큰 답안 ${s.review}건 협의 필요`, []]] : []),
  ];
  const live = st === 'closed' || st === 'released';

  return (
    // 머리줄 한 줄 (답안 채점 · 통계와 같은 모양) · 오른쪽 「통계」 — 공개 전에 점수 분포를 보고 정한다 (첫 화면 카드 아래 줄에서는 뺐다, 사용자 2026-11-12)
    <Frame title={st === 'open' ? '작성 마감' : '결과 공개'} task={task} current="결과 공개"
      right={(st === 'closed' || st === 'released') && s.done > 0 && <button type="button" style={S2.soft({ height: 44 })} onClick={() => nav(`/i/${task.id}/Stats`)}>통계</button>}
      footer={
        <>
          <span style={{ flex: 1, fontSize: 12, color: C.sub }}>
            {st === 'released' ? `결과 공개 ${mdhm(task.releasedAt)}${changed ? ' · 저장 안 됨' : ''}` : st === 'closed' ? (() => { const n = checks.filter((c) => !c[0]).length; return `작성 마감 ${mdhm(task.closeAt)}${n ? `, 확인할 항목 ${n}건` : ''}`; })() /* 0건이면 말하지 않는다 (사용자 2026-11-16 「마감, 공개 전 확인 0건 이건 뭐야」) */ : ''}
          </span>
          {st === 'released' && <ConfirmButton style={btn(false)} disabled={busy} danger={false} ask="결과 공개를 취소할까요? 학생 화면에서 결과가 내려갑니다." cancel="그대로 두기" ok="공개 취소하기" onConfirm={unrelease}>공개 취소</ConfirmButton>}
          {st === 'released' && <button style={{ ...btn(true), opacity: changed && !busy ? 1 : 0.5, ...(!changed || busy ? { cursor: 'not-allowed' } : {}) }} disabled={!changed || busy} onClick={release}>공개 설정 저장</button>}
          {st === 'closed' && // 결과 공개: 항목마다 공개 · 비공개를 다 고르기 전에는 막고, 누르면 한 번 더 묻는다 (공개 취소 · 마감과 같게 — 감사 2026-11-23 B1)
          <ConfirmButton style={{ ...btn(true), opacity: busy || !allPicked(items) ? 0.5 : 1 }} disabled={busy || !allPicked(items)} danger={false} title={allPicked(items) ? undefined : '항목마다 공개 · 비공개를 골라 주세요'}
            ask={`결과를 공개할까요? 제출한 학생 ${s.submitted}명이 결과를 보게 되고 알림이 갑니다.`} cancel="그대로 두기" ok="결과 공개" onConfirm={release}>결과 공개</ConfirmButton>}
          {st === 'open' && <ConfirmButton style={btn(true)} disabled={busy} danger={false} ask={`작성을 마감할까요?
미제출 ${s.notSubmitted}명`} onConfirm={close}>작성 마감</ConfirmButton>}
          {(st === 'draft' || st === 'scheduled') && <button style={btn(true)} onClick={() => nav(`/i/${id}/Author`)}>과제 출제로</button>}
        </>
      }>
      {/* 과제 제목 줄은 뺐다 — 머리줄에 이미 있다 (사용자 2026-11-12 「결과 공개 화면에 제목이 두 군데」) · 상태는 아래 줄 (마감 · 결과 공개 시각) */}
      {msg && <Notice kind={msg[0]}>{msg[1]}</Notice>}

      {(st === 'draft' || st === 'scheduled') && (
        <Notice kind="warn">{st === 'draft' ? '출제 중' : `공개 예정 ${mdhm(task.openAt)}`}</Notice>
      )}

      {st === 'open' && (() => {
        // 작성 마감 화면 (사용자 2026-11-16 「현황은 잘 눈에 안 들어오고 아직 안 낸 학생 13명 11/33 이 뭔지도 모르겠고」): 마감을 정하는 데 필요한 셋만 크게
        const P0 = data.pending || [];
        const left = task.closeAt ? Date.parse(task.closeAt) - Date.now() : null;
        const leftTxt = left == null ? '없음' : left <= 0 ? '곧 마감' : left < 3600000 ? `${Math.ceil(left / 60000)}분` : left < 86400000 ? `${Math.floor(left / 3600000)}시간` : `${Math.ceil(left / 86400000)}일`;
        const big = (label, value, unit, foot, col) => (
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 14, color: C.sub }}>{label}</span>
            <span><b style={{ fontSize: 34, lineHeight: 1.1, color: col || C.ink, fontVariantNumeric: 'tabular-nums' }}>{value}</b> <span style={{ fontSize: 16, color: C.sub }}>{unit}</span></span>
            <span style={{ fontSize: 13, color: C.sub }}>{foot}</span>
          </div>
        );
        return (
          <section style={{ ...card, gridColumn: '1 / -1' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
              {big('제출', s.submitted, `/ ${s.total}명`, `제출률 ${s.total ? Math.round((s.submitted / s.total) * 100) : 0}%`)}
              {big('아직 안 냄', P0.length, '명', `작성 중 ${P0.filter((p) => p.state === 'draft').length}명, 시작 안 함 ${P0.filter((p) => p.state === 'none').length}명`, P0.length ? C.red : C.greenD)}
              {big('자동 마감까지', leftTxt, '', task.closeAt ? `${mdhm(task.closeAt)} 자동 마감` : '자동 마감 없음')}
            </div>
          </section>
        );
      })()}

      {st !== 'draft' && st !== 'scheduled' && st !== 'open' && (
        <section style={card}>
          <h2 style={h2}>현황</h2>
          {/* 3칸 두 줄 — 반쪽 폭에 6칸 한 줄이라 「채점 완료」 가 줄바꿈되었다 (사용자 2026-11-12 「현황은 줄이 깨진다」) */}
          {/* 테두리 카드 여섯 → 한 줄 표 「이름 값」 (높이 230px 를 썼다 — 화면 검수 2026-11-18) · 좁으면 항목째로 다음 줄 (항목 중간에서 끊지 않음) */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 22px', alignItems: 'baseline' }}>
            {tiles.map(([k, v, col]) => (
              <span key={k} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8, whiteSpace: 'nowrap' }}>
                <span style={{ fontSize: 13, color: C.sub }}>{k}</span>
                <span style={{ fontFamily: mono, fontSize: 18, fontWeight: 600, color: col, letterSpacing: -0.5 }}>{v}</span>
              </span>
            ))}
          </div>
          {/* 학습 자료집 등록 줄은 뺐다 — 아래 「공개 전 확인 › 학습자료」 와 같은 말이었다 (사용자 2026-11-16 「학습 자료는 왜 중복이지」) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ flex: 1 }} />
            {/* 같은 화면 이름 하나: 공개 전 = 답안 채점 · 공개 뒤 = 답안 확인 (읽기 전용) */}
            {/* 「답안 목록」 단추는 뺐다 — 답안 목록의 「결과 공개」 와 서로 열며 맴돌았다 · 닫기가 들어온 화면으로 간다 */}
          </div>
        </section>
      )}

      {/* 진행 중 — 지금 마감할지 정하는 데 필요한 것 (사용자 2026-11-12 「지금 마감하기 화면은 왜 이렇게 비어 있냐」):
          자동 마감까지 남은 때 · 아직 안 낸 학생 (작성 중 = 산출물 진행 · 마지막 저장 / 시작 안 함) · 마감하면 일어나는 일 */}
      {st === 'open' && (() => {
        const P0 = data.pending || [];
        const drafts = P0.filter((p) => p.state === 'draft').sort((a, b) => b.have / (b.req || 1) - a.have / (a.req || 1));
        const none = P0.filter((p) => p.state === 'none');
        const left = task.closeAt ? Date.parse(task.closeAt) - Date.now() : null;
        const leftTxt = left == null ? '' : left <= 0 ? '곧 자동 마감' : left < 3600000 ? `${Math.ceil(left / 60000)}분 남음` : left < 86400000 ? `${Math.floor(left / 3600000)}시간 남음` : `${Math.ceil(left / 86400000)}일 남음`;
        return (
          <section style={{ ...card, gridColumn: '1 / -1' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 style={{ ...h2, flex: 1 }}>아직 안 낸 학생 <span style={{ color: P0.length ? C.red : C.sub }}>{P0.length}명</span></h2>
            </div>
            {!P0.length && <span style={{ fontSize: 14, color: C.greenD, fontWeight: 600 }}>모두 제출</span>}
            {drafts.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.ink, padding: '4px 0 8px' }}>작성 중 {drafts.length}명</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 140px 96px 96px', gap: 12, alignItems: 'center', minHeight: 32, fontSize: 12, fontWeight: 600, color: C.sub }}>
                <span>학생</span><span>필수 산출물</span><span style={{ textAlign: 'right' }}>쓴 개수</span><span style={{ textAlign: 'right' }}>마지막 저장</span>
              </div>
              {drafts.map((p) => (
                <div key={p.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 140px 96px 96px', gap: 12, alignItems: 'center', minHeight: 44, borderTop: `1px solid ${C.line}`, fontSize: 14 }}>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><b>{p.name}</b> <span style={{ fontFamily: mono, fontSize: 12, color: C.sub }}>{p.serial}</span></span>
                  <span style={{ height: 6, borderRadius: 3, background: '#F2F4F6', overflow: 'hidden' }}><span style={{ display: 'block', width: `${p.req ? Math.round((p.have / p.req) * 100) : 0}%`, height: '100%', background: S2.blue }} /></span>
                  <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}><b>{p.have}</b><span style={{ color: C.sub }}> / {p.req}개</span></span>
                  <span style={{ textAlign: 'right', fontSize: 12, color: C.sub }}>저장 {mdhm(p.updatedAt).slice(6)}</span>
                </div>
              ))}
            </div>}
            {none.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.ink, padding: '8px 0 4px' }}>시작 안 함 {none.length}명</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{none.map((p) => <span key={p.id} style={{ padding: '6px 12px', borderRadius: 999, background: '#F2F4F6', fontSize: 14 }}>{p.name}</span>)}</div>
            </div>}
            <Notice kind="warn">마감하면 작성 중인 답안은 미제출로 남습니다.</Notice>
          </section>
        );
      })()}

      {live && (
        <>
          <section style={{ ...card, gridColumn: '1 / -1', alignSelf: 'start', width: '100%', boxSizing: 'border-box' }}>{/* width: 세로 화면 (flex 세로) 에서 alignSelf start 가 폭까지 줄였다 */}
            <h2 style={h2}>공개 항목</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 8 }}>
              {/* 학습자료는 이 칸 하나 (사용자 2026-11-16 「결과 공개 학습자료는 끝까지 해결 안 해 주네」 — 현황 · 공개 전 확인 · 공개 항목 세 곳에 있었다): 공개 여부 + 등록 상태 + 학습자료 화면 */}
              {ITEMS.map(([k, t, d]) => k === 'learn'
                ? <div key={k} style={{ display: 'flex', alignItems: 'stretch', gap: 6 }}>
                    <div style={{ flex: 1, minWidth: 0, display: 'grid' }}><Toggle on={items[k]} title={t} desc={learnDesc(s)} onPick={(v) => setItems({ ...items, [k]: v })} /></div>
                    <button type="button" onClick={() => nav(`/i/${id}/InstLearn`)} style={{ flex: 'none', padding: '0 14px', border: 'none', borderRadius: 12, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>학습자료</button>
                  </div>
                : <Toggle key={k} on={items[k]} title={t} desc={d} onPick={(v) => setItems({ ...items, [k]: v })} />)}
            </div>
            {!allPicked(items) ? <Notice kind="warn">항목마다 공개 · 비공개를 골라 주세요 ({ITEMS.filter(([k]) => typeof items[k] !== 'boolean').length}개 남음)</Notice>
              : !ITEMS.some(([k]) => items[k]) && <Notice kind="warn">공개 항목 없음</Notice>}
          </section>


          {/* 공개 전 확인 (가로 전체) — 미채점 답안 처리는 「채점」 줄 아래 (사용자 2026-11-16 「미채점 답안 처리 · 공개 전 확인이 겹치네」) */}
          <section style={{ ...card, gridColumn: '1 / -1' }}>
            {/* 「답안 목록」 은 제목 옆 하나 (사용자 2026-11-16 「공개 전 확인 영역에 답안 목록 버튼이 몇 개여」 — 줄마다 붙어 넷까지 보였다) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 style={{ ...h2, flex: 1 }}>공개 전 확인</h2><button style={btn(false, { height: 44 })} onClick={() => nav(`/i/${id}/InstQueue`)}>답안 목록</button></div>
            {checks.map(([ok, label, text, links], i) => (<div key={i} style={{ paddingTop: i ? 8 : 0, borderTop: i ? '1px solid #F2F4F6' : 'none' }}>
              <div style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                <span aria-hidden style={{ width: 22, height: 22, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, boxSizing: 'border-box', background: '#FFFFFF', color: ok ? C.green : C.warn, border: `2px solid ${ok ? C.green : C.warn}` }}>{ok ? '✓' : '!'}</span>
                <b style={{ flex: 'none', width: 72, fontSize: 14, color: '#191F28' }}>{label}</b>
                <span style={{ flex: 1, lineHeight: 1.45, color: ok ? '#4E5968' : '#C24700' }}>{text}</span>
                {links.map(([l, to]) => <button key={l} style={btn(false, { height: 44 })} onClick={() => nav(to)}>{l}</button>)}
              </div>
              {label === '채점' && (() => {
                // 미채점 답안 처리 (하나 고르기) — 채점이 끝나지 않은 답안을 어떻게 공개할지
                const OPT = [['exclude', '공개에서 제외', ''], ['wait', '채점 끝날 때까지 공개 보류', '']]; // 풀이 문장 뺌 (화면 문구 규칙 — 검수 2026-11-18)
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '4px 0 6px 32px' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#4E5968' }}>미채점 답안 처리</span>
                    <span role="group" aria-label="미채점 답안 처리" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
                      {OPT.map(([k, t]) => <button key={k} type="button" aria-pressed={missing === k} onClick={() => setMissing(k)} style={{ height: 40, padding: '0 14px', border: 'none', borderRadius: 8, background: missing === k ? '#FFFFFF' : 'transparent', boxShadow: missing === k ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: missing === k ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: missing === k ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{t}</button>)}
                    </span>
                    <span style={{ fontSize: 13, color: '#4E5968' }}>{OPT.find(([k]) => k === missing)[2]}</span>
                  </div>
                );
              })()}
            </div>))}
          </section>

          {st === 'released' && (
            <section style={{ ...card, gridColumn: '1 / -1' }}>
              <h2 style={h2}>결과 공개 중</h2>
              <span style={{ fontSize: 14 }}>결과 공개 <b style={{ fontFamily: mono }}>{mdhm(task.releasedAt)}</b> · 공개 항목 {ITEMS.filter(([k]) => savedItems[k]).map(([, t]) => t).join(' · ') || '없음'} · 미채점 답안 {rel.missing === 'wait' ? '공개 보류' : '공개에서 제외'}</span>
            </section>
          )}
        </>
      )}
    </Frame>
  );
}
