// 학생 · 학습자료 (/s/:taskId/Learn) — GET /tasks/:id/learn/public: 교관이 체크하고 해설을 쓴 사례 (우수 사례 · 전형적 오류).
//   (사용자 2026-11-16 「학생 화면에서는 전체 / 우수 사례 / 전형적 오류 이렇게 필터를 걸어야겠군? 거기에 교관이 교관 화면에서 작성한 내용이 보이면 되겠군?」
//    → 「여전히 이상타」): 위 = 거르기 하나 / 사례 한 줄에 하나 = 교관 학습자료 화면에서 쓴 것만 (교관 해설 · 학습 포인트 · 선정 사유 ·
//    전술임무과업 · 상황 변수) + 「답안 보기」 (그 답안을 학생 화면 그대로 1~7단계 읽기 전용 — 도/서식 지도도 거기서).
//   + 승인 방책의 방책 지도 (사용자 2026-11-16 「학생 학습자료에 왜 방책지도가 없어」 — 한때 뺐다) · 「크게 보기」 = 다른 화면과 같은 BigView
//   나란히 비교 · 내 답안과 비교 · 채점 코멘트는 뺐다 (학습자료가 아니라 채점 기록 · 화면이 두 단으로 엉켰다)
// preview = { d, task, onClose }: 교관이 학생 화면을 미리 본다 (받은 자료로)
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { C, card, smallBtn, chip, Frame, Notice, Loading, ScoreLine, MapBigButton, BigView, NoteText } from '../ui.jsx';
import { AtkMap, DefMap } from '../../screens/registry.jsx';
import '../../screens/index.js';
import { coaLabel } from '../../screens/overlay/doc.js';
import { studentMenu } from './Result.jsx';
import { GRADES } from '../../../../shared/mdmp.js';

const KINDS = ['우수 사례', '전형적 오류'];
const KIND = { '우수 사례': ['#F2F4F6', C.greenD], '전형적 오류': ['#F2F4F6', C.red] }; // 회색 바탕 · 글자색만 (화면 검수 2026-11-18)
const kindChip = (k) => { const [bg, fg] = KIND[k] || ['#F2F4F6', '#333D4B']; return chip(bg, fg); };

// 제목 칸 = 회색 바탕 + 오른쪽 선 (루브릭 영역 칸 모양 — 맨 글자라 내용과 구분이 안 됐다, 화면 검수 2026-11-18)
const Field = ({ k, children }) => (
  <div style={{ display: 'flex', fontSize: 14, lineHeight: 1.55, border: `1px solid ${C.line}`, borderRadius: 10, overflow: 'hidden' }}>
    <span style={{ width: 96, flex: 'none', fontSize: 13, fontWeight: 600, color: '#4E5968', padding: '8px 10px', background: '#F7F8FA', borderRight: `1px solid ${C.line}` }}>{k}</span>
    <div style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap', padding: '8px 12px' }}>{children}</div>
  </div>
);
const tags = (list) => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{list.map((m) => <span key={m} style={chip('#F2F4F6', '#333D4B')}>{m}</span>)}</div>;

// 방책 지도: 승인 방책의 도/서식 + 교관 주석 (공개 설정에 따라) — 미리보기 지도 (편집기 틀 · 그린 것에 맞춤)
function CaseMap({ x, task, big, still }) {
  const Map = task.type === 'def' ? DefMap : AtkMap;
  const g = x.annotations?.geo?.shapes?.length ? x.annotations.geo : null;
  return <Map task={task} data={x.map || {}} still={still || undefined} extra={g ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: g.shapes, layers: g.layers }] : undefined} />; // 편집기 틀 (다른 미리보기와 같게 — 그림 한 장이라 「왜 저런 거야」) · 한 화면에 셋까지, 그 뒤는 그림으로 (map/geo.jsx)
}
// 내 답안과 나란히 (사용자 2026-11-17 「나란히 보기는 어디에 넣을 수 있을까?」 → 「그래. 학생 쪽으로 옮겨」): 화면 전체 창 —
//   왼쪽 = 내 답안 · 오른쪽 = 이 사례. 위 = 방책 지도 둘 · 아래 = 단계별 등급 (가운데 단계 이름, 등급이 다른 단계만 진하게).
//   남의 답안 둘을 견주던 예전 「나란히 비교」 와 달리 한쪽이 늘 내 답안이다. 교관이 따로 고를 것은 없다
function WithMine({ me, x, rubric, task, onClose }) {
  const COL = ['#1957C2', '#E45600'], pair = [me, x], names = ['내 답안', `${x.kind || '사례'} · 답안 ${x.code}`];
  const wOf = (g) => (GRADES[g] ? Math.max(8, Math.round(((GRADES[g][1] - 35) / 63) * 100)) : 0);
  const areas = rubric?.areas || [], hasScores = !!(me.scores && x.scores);
  return (
    <BigView title="내 답안과 나란히" task={task} onClose={onClose}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 12 }}>
          {pair.map((a, i) => (
            <div key={i} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15 }}>
                <b style={{ color: COL[i] }}>{names[i]}</b>{a.score != null && <ScoreLine total={a.score} grade={a.grade} size={15} />}
              </div>
              <div className="pb-mini" style={{ flex: 1, minHeight: 0, position: 'relative', border: `2px solid ${COL[i]}`, borderRadius: 10, overflow: 'hidden' }}><CaseMap x={a} task={task} big /></div>
            </div>
          ))}
        </div>
        {hasScores && (
          <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '6px 10px' }}>
            {areas.map((ar, k) => { const ga = me.scores[k], gb = x.scores[k], diff = ga !== gb;
              const bar = (g, i) => <div style={{ height: 12, width: `${wOf(g)}%`, background: COL[i], borderRadius: 4, opacity: diff ? 1 : 0.45 }} />;
              const let_ = (g, right) => <span style={{ width: 26, flex: 'none', fontSize: 13, fontWeight: diff ? 700 : 500, color: diff ? C.ink : C.sub, textAlign: right ? 'right' : 'left' }}>{GRADES[g] ? GRADES[g][0] : '—'}</span>;
              return (
                <div key={ar.name} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px minmax(0, 1fr)', gap: 12, alignItems: 'center', minHeight: 26 }}>
                  <div style={{ display: 'flex', flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>{bar(ga, 0)}{let_(ga, true)}</div>
                  <span style={{ fontSize: 13, fontWeight: diff ? 700 : 500, color: diff ? C.ink : C.sub, textAlign: 'center', whiteSpace: 'nowrap' }}>{ar.name}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{bar(gb, 1)}{let_(gb, false)}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BigView>
  );
}
function Case({ x, task, onOpen, me, rubric, quiet, onSide }) {
  const [big, setBig] = useState(false);
  const [side, setSideRaw] = useState(false); // 내 답안과 나란히
  const setSide = (v) => { setSideRaw(v); onSide?.(v); };
  return (
    <section style={{ ...card, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {x.kind && <span style={kindChip(x.kind)}>{x.kind}</span>}
        <b style={{ fontSize: 16 }}>답안 {x.code}</b>
        {x.score != null && <ScoreLine total={x.score} grade={x.grade} size={17} />}
        {x.student?.name && <span style={{ fontSize: 14, color: C.sub }}>{x.student.name}</span>}{/* 교관이 「학생 식별정보 제거」 를 껐을 때만 온다 */}
        {x.mine && <span style={chip('#F2F4F6', C.ink)}>내 답안</span>}
        <span style={{ flex: 1 }} />
        {me && !x.mine && <button type="button" style={smallBtn(false)} onClick={() => setSide(true)}>내 답안과 나란히</button>}
        <button type="button" style={smallBtn(false)} onClick={onOpen}>답안 보기</button>
      </div>
      {side && <WithMine me={me} x={x} rubric={rubric} task={task} onClose={() => setSide(false)} />}
      {/* 교관이 쓴 것 — 해설이 맨 위, 나머지는 교관 학습자료 화면의 순서 */}
      {x.note && String(x.note).trim() && <Field k="교관 해설"><div style={{ fontSize: 15, lineHeight: 1.6, background: '#F7F8FA', border: `1px solid ${C.line}`, borderRadius: 10, padding: '8px 12px' }}><NoteText text={x.note} /></div></Field>}
      {(x.points || []).length > 0 && <Field k="학습 포인트">{tags(x.points)}</Field>}
      {x.reason && <Field k="선정 사유">{x.reason}</Field>}
      {(x.tmt || []).length > 0 && <Field k="전술임무과업">{tags(x.tmt)}</Field>}
      {x.vars && <Field k="상황 변수">{x.vars}</Field>}
      {/* 채점 코멘트 — 교관이 「교관 코멘트 포함」 을 켰을 때만 온다 (전에는 받아 놓고 그리지 않아, 켜도 꺼도 학생 화면이 같았다 — 2026-11-16 연결 점검) */}
      {x.comment && String(x.comment).trim() && <Field k="채점 코멘트"><NoteText text={x.comment} /></Field>}
      {task && <div className="pb-mini" style={{ position: 'relative', height: 300, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}>{/* pb-mini: 평가 결과 지도처럼 편집기 도구 줄 · 레일 없이 */}
        <CaseMap x={x} task={task} still={side || big || quiet} />
        <MapBigButton onClick={() => setBig(true)} />
      </div>}
      {big && <BigView title={`답안 ${x.code} · ${coaLabel(x.coa || '1')} 방책 지도`} task={task} onClose={() => setBig(false)}><div className="pb-mini" style={{ position: 'absolute', inset: 0 }}><CaseMap x={x} task={task} big /></div></BigView>}
    </section>
  );
}

export default function Page({ preview } = {}) {
  const params = useParams();
  const id = preview ? preview.task.id : params.taskId;
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [task, setTask] = useState(null);
  const [kf, setKf] = useState('전체');
  const [sideOn, setSideOn] = useState(false); // 「내 답안과 나란히」 창이 열려 있다 — 목록의 작은 지도는 그림으로
  useEffect(() => {
    setD(null); setErr(null);
    if (preview) { setD(preview.d); setTask(preview.task); return; }
    api.get(`/tasks/${id}/learn/public`).then((r) => { setD(r); setTask(r.task); }).catch((e) => { setErr(e); api.get(`/tasks/${id}`).then(setTask).catch(() => {}); });
  }, [id]);

  const t = task;
  const head = preview ? { title: preview.title || '학생 화면 미리보기', task: t || undefined, onClose: preview.onClose, right: preview.right } : { title: '학습자료', task: t || undefined, menu: studentMenu(id, t?.status, true, !!t?.submitted), current: '학습자료' };
  if (err) {
    const why = err.status === 403 ? '학습자료 공개 전' : err.status === 404 ? (t ? '공개된 학습자료 없음' : '과제 없음') : err.message;
    return <Frame {...head}><Notice kind={err.status === 403 || err.status === 404 ? 'warn' : 'error'}>{why}</Notice></Frame>;
  }
  if (!d) return <Frame {...head}><Loading /></Frame>;

  const book = d.book || [];
  const shown = book.filter((x) => kf === '전체' || x.kind === kf);
  // 실제 답안지: 학생 = /l/ (학습자료 답안 · 이름 가림) · 교관 미리보기 = /v/ · 내 답안 = 내 답안 화면
  const openOf = (x) => () => nav(x.mine ? `/s/${id}/Main` : preview ? `/v/${id}/${x.id}/Main` : `/l/${id}/${x.id}/Main`);
  const seg = (k) => {
    const on = kf === k, n = k === '전체' ? book.length : book.filter((x) => x.kind === k).length;
    return <button key={k} type="button" aria-pressed={on} onClick={() => setKf(k)} style={{ height: 40, padding: '0 16px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{k} <span style={{ opacity: 0.6 }}>{n}</span></button>;
  };
  return (
    <Frame {...head}>
      {/* 한 단 (두 단 흐름이면 카드가 엇갈려 읽는 순서가 헷갈렸다) */}
      <div style={{ columnSpan: 'all', display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 960, width: '100%', margin: '0 auto' }}>
        <div role="group" aria-label="사례 거르기" style={{ alignSelf: 'flex-start', display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
          {['전체', ...KINDS].map(seg)}
        </div>
        {shown.map((x) => <Case key={x.id} x={x} task={t} onOpen={openOf(x)} me={d.me} rubric={d.rubric} quiet={sideOn} onSide={setSideOn} />)}
        {!shown.length && <span style={{ fontSize: 14, color: C.sub, padding: '12px 4px' }}>{kf} 없음</span>}
      </div>
    </Frame>
  );
}
