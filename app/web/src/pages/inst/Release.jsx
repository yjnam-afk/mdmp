// 교관 · 마감 · 결과 공개 (/i/:taskId/Release)
//   진행 중 → 「작성 마감」(POST /tasks/:id/close, 제출 · 미제출 수 확인) · 상태 7칸 → GET /tasks/:id/release state
//   공개 항목 6종 · 미채점 답안 처리(공개에서 제외 / 채점 끝날 때까지 공개 보류) · 공개 전 확인(채점 · 2차 채점 · 학습 자료집 →
//   답안 목록 · 답안 평가 · 학습자료 화면) · 「결과 공개」 POST /tasks/:id/release · 공개 후 항목 바꿔 다시 저장 · 「공개 취소」 POST unrelease
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { C, mono, card, btn, chip, h2, TYPE, STATUS, Frame, Notice, ConfirmButton, Loading } from '../ui.jsx';

const ITEMS = [
  ['grade', '등급 · 총점', '총점 · 최종 등급 · 치명적 오류 · 학급 점수 분포'],
  ['areas', '영역별 등급', '루브릭 6개 영역의 등급'],
  ['common', '공통 지표', '용어 · 부호 / 단계 간 연계 / 적합성 … 양호 · 보완'],
  ['comment', '교관 코멘트', '답안 평가에서 쓴 종합 코멘트'],
  ['ann', '교관 주석', '학생 도/서식 위에 그린 교관 주석 레이어'],
  ['learn', '학습자료', '등록한 학습 자료집(우수 사례 · 전형적 오류)']
];
const DEFAULT_ITEMS = Object.fromEntries(ITEMS.map(([k]) => [k, true]));

function Toggle({ on, onClick, title, desc }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick}
      style={{ minHeight: 60, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', borderRadius: 10, border: on ? `2px solid ${C.green}` : `1px solid ${C.input}`, background: on ? C.greenL : '#FFFFFF', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.ink, boxSizing: 'border-box' }}>
      <span aria-hidden style={{ width: 40, height: 24, borderRadius: 12, background: on ? C.green : '#C9CFC5', position: 'relative', flex: 'none' }}>
        <span style={{ position: 'absolute', top: 3, left: on ? 19 : 3, width: 18, height: 18, borderRadius: '50%', background: '#FFFFFF' }} />
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{title} <span style={{ fontSize: 12, color: on ? C.greenD : C.sub, fontWeight: 500 }}>{on ? '공개' : '비공개'}</span></span>
        <span style={{ fontSize: 12, color: C.sub }}>{desc}</span>
      </span>
    </button>
  );
}

export default function Page() {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState(DEFAULT_ITEMS);
  const [missing, setMissing] = useState('exclude');

  const take = useCallback((d) => {
    setData(d);
    const rel = d.task.release || {};
    setItems({ ...DEFAULT_ITEMS, ...(rel.items || {}) });
    setMissing(rel.missing === 'wait' ? 'wait' : 'exclude');
  }, []);
  const load = useCallback(() => api.get(`/tasks/${taskId}/release`).then(take).catch((e) => setErr(e.message)), [taskId, take]);
  useEffect(() => { load(); }, [load]);

  if (err && !data) return <Frame title="마감 · 결과 공개" sub="보병학교 · 교관 모드"><Notice kind="error">{err}</Notice></Frame>;
  if (!data) return <Loading />;
  const { task, state: s } = data;
  const id = task.id;
  const st = task.status;
  const [sl, sbg, sfg] = STATUS[st] || STATUS.open;
  const menu = [['과제 출제', `/i/${id}/Author`], ['답안 목록', `/i/${id}/InstQueue`], ['결과 공개', `/i/${id}/Release`], ['질문 답변', `/i/${id}/QnA`]];
  const rel = task.release || {};
  const savedItems = { ...DEFAULT_ITEMS, ...(rel.items || {}) };
  const changed = st === 'released' && (ITEMS.some(([k]) => savedItems[k] !== items[k]) || (rel.missing === 'wait' ? 'wait' : 'exclude') !== missing);
  const left = s.grading + s.ungraded;

  const act = async (fn, ok) => {
    setBusy(true); setMsg(null);
    try { const d = await fn(); if (d && d.task && d.state) take(d); else await load(); setMsg(['ok', ok]); }
    catch (e) { setMsg(['error', e.message]); } finally { setBusy(false); }
  };
  const close = () => act(() => api.post(`/tasks/${id}/close`), '작성 마감');
  const release = () => act(() => api.post(`/tasks/${id}/release`, { items, missing }), st === 'released' ? '공개 항목 저장' : '결과 공개');
  const unrelease = () => act(() => api.post(`/tasks/${id}/unrelease`), '결과 공개 취소');

  const tiles = [
    ['제출', `${s.submitted} / ${s.total}`, C.ink], ['미제출', s.notSubmitted, s.notSubmitted ? C.red : C.ink], ['채점 완료', s.done, C.greenD],
    ['채점 중', s.grading, C.warn], ['2차 필요', s.second, C.red], ['미채점', s.ungraded, '#3D4640']
  ];
  const checks = [
    [left === 0, left === 0 ? `제출 답안 ${s.submitted}건 채점 완료` : `채점이 끝나지 않은 답안 ${left}건 (채점 중 ${s.grading} · 미채점 ${s.ungraded})`, left ? [['답안 평가', `/i/${id}/Instructor`], ['답안 목록', `/i/${id}/InstQueue`]] : []],
    [s.second === 0, s.second === 0 ? '2차 채점 남은 답안 없음' : `2차 채점 남은 답안 ${s.second}건 (1차 등급으로 공개)`, s.second ? [['답안 목록', `/i/${id}/InstQueue`]] : []],
    [!!s.learnRegistered || !items.learn, s.learnRegistered ? `학습 자료집 등록 ${mdhm(s.learnRegistered)}` : items.learn ? '학습 자료집 미등록' : '학습자료 비공개', [['학습자료', `/i/${id}/InstLearn`]]]
  ];
  const live = st === 'closed' || st === 'released';

  return (
    <Frame title="마감 · 결과 공개" sub={`${task.school || '보병학교'} · 교관 모드 · [${task.code}] ${task.title}`} menu={menu} current="결과 공개"
      footer={
        <>
          <span style={{ flex: 1, fontSize: 12, color: C.sub }}>
            {st === 'released' ? `결과 공개 ${mdhm(task.releasedAt)}${changed ? ' · 저장 안 됨' : ''}` : st === 'closed' ? `마감 ${mdhm(task.closeAt)} · 공개 전 확인 ${checks.filter((c) => !c[0]).length}건` : st === 'open' ? `진행 중 · 마감 ${task.closeAt ? mdhm(task.closeAt) : '미정'}` : '학생 비공개'}
          </span>
          {st === 'released' && <ConfirmButton style={btn(false)} disabled={busy} danger={false} ask="결과 공개를 취소할까요? 학생 화면에서 결과가 내려갑니다." onConfirm={unrelease}>공개 취소</ConfirmButton>}
          {st === 'released' && <button style={{ ...btn(true), opacity: changed && !busy ? 1 : 0.5 }} disabled={!changed || busy} onClick={release}>공개 설정 저장</button>}
          {st === 'closed' && <button style={{ ...btn(true), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={release}>결과 공개</button>}
          {st === 'open' && <ConfirmButton style={btn(true)} disabled={busy} danger={false} ask={`작성을 마감할까요?
미제출 ${s.notSubmitted}명`} onConfirm={close}>작성 마감</ConfirmButton>}
          {(st === 'draft' || st === 'scheduled') && <button style={btn(true)} onClick={() => nav(`/i/${id}/Author`)}>과제 출제로</button>}
        </>
      }>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={chip(TYPE[task.type][1], TYPE[task.type][2])}>{TYPE[task.type][0]}</span>
        <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>[{task.code}] {task.title}</h2>
        <span style={chip(sbg, sfg)}>{sl}</span>
      </div>
      {msg && <Notice kind={msg[0]}>{msg[1]}</Notice>}

      {(st === 'draft' || st === 'scheduled') && (
        <Notice kind="warn">{st === 'draft' ? '출제 중 (초안)' : `공개 예정 ${mdhm(task.openAt)}`}</Notice>
      )}

      {st !== 'draft' && st !== 'scheduled' && (
        <section style={card}>
          <h2 style={h2}>현황</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }}>
            {tiles.map(([k, v, col]) => (
              <div key={k} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, color: C.sub }}>{k}</span>
                <span style={{ fontFamily: mono, fontSize: 20, fontWeight: 600, color: col, whiteSpace: 'nowrap' }}>{v}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ color: C.sub }}>학습 자료집</span>
            {s.learnRegistered ? <span style={chip('#DCE7D0', C.greenD)}>등록됨 · {mdhm(s.learnRegistered)}</span> : <span style={chip('#E2E6DF', '#3D4640')}>미등록</span>}
            <span style={{ flex: 1 }} />
            <button style={btn(false)} onClick={() => nav(`/i/${id}/InstQueue`)}>답안 목록</button>
          </div>
        </section>
      )}

      {st === 'open' && (
        <section style={card}>
          <h2 style={h2}>작성 마감</h2>
          <span style={{ fontSize: 14 }}>
            제출 <b style={{ fontFamily: mono }}>{s.submitted}</b>명 · 미제출 <b style={{ fontFamily: mono, color: s.notSubmitted ? C.red : C.ink }}>{s.notSubmitted}</b>명
          </span>
          <span style={{ fontSize: 13, color: C.sub }}>
            {task.closeAt ? `자동 마감 ${mdhm(task.closeAt)}` : '자동 마감 없음'}
          </span>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <ConfirmButton style={btn(true)} disabled={busy} danger={false} ask={`작성을 마감할까요?
미제출 ${s.notSubmitted}명`} onConfirm={close}>작성 마감</ConfirmButton>
          </div>
        </section>
      )}

      {live && (
        <>
          <section style={card}>
            <h2 style={h2}>공개 항목 · 학생 「평가 결과」에 보이는 것</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {ITEMS.map(([k, t, d]) => <Toggle key={k} on={!!items[k]} title={t} desc={d} onClick={() => setItems({ ...items, [k]: !items[k] })} />)}
            </div>
            {!ITEMS.some(([k]) => items[k]) && <Notice kind="warn">공개 항목 없음</Notice>}
          </section>

          <section style={card}>
            <h2 style={h2}>미채점 답안 처리</h2>
            <span style={{ fontSize: 13, color: C.sub }}>미채점 답안 {left}건</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[['exclude', '공개에서 제외', '미채점 학생: 「평가 결과 없음」'],
                ['wait', '채점 끝날 때까지 공개 보류', '미채점 학생: 「채점 중」, 채점 완료 시 공개']].map(([k, t, d]) => (
                <button key={k} type="button" aria-pressed={missing === k} onClick={() => setMissing(k)}
                  style={{ minHeight: 72, display: 'flex', flexDirection: 'column', gap: 4, padding: '10px 12px', borderRadius: 10, border: missing === k ? `2px solid ${C.green}` : `1px solid ${C.input}`, background: missing === k ? C.greenL : '#FFFFFF', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', color: C.ink }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{missing === k ? '● ' : '○ '}{t}</span>
                  <span style={{ fontSize: 12, color: C.sub }}>{d}</span>
                </button>
              ))}
            </div>
          </section>

          <section style={card}>
            <h2 style={h2}>공개 전 확인</h2>
            {checks.map(([ok, text, links], i) => (
              <div key={i} style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                <span aria-hidden style={{ width: 22, height: 22, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, boxSizing: 'border-box', background: ok ? C.green : '#FFFFFF', color: ok ? '#FFFFFF' : C.warn, border: `2px solid ${ok ? C.green : C.warn}` }}>{ok ? '✓' : '!'}</span>
                <span style={{ flex: 1, color: ok ? C.ink : '#7A4700' }}>{text}</span>
                {links.map(([l, to]) => <button key={l} style={btn(false, { height: 44 })} onClick={() => nav(to)}>{l}</button>)}
              </div>
            ))}
          </section>

          {st === 'released' && (
            <section style={card}>
              <h2 style={h2}>공개 중</h2>
              <span style={{ fontSize: 14 }}>결과 공개 <b style={{ fontFamily: mono }}>{mdhm(task.releasedAt)}</b> · 공개 항목 {ITEMS.filter(([k]) => savedItems[k]).map(([, t]) => t).join(' · ') || '없음'} · 미채점 답안 {rel.missing === 'wait' ? '공개 보류' : '공개에서 제외'}</span>
            </section>
          )}
        </>
      )}
    </Frame>
  );
}
