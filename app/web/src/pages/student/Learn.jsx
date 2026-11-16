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
const KIND = { '우수 사례': ['#DFF5EA', C.greenD], '전형적 오류': [C.redBg, C.red] };
const kindChip = (k) => { const [bg, fg] = KIND[k] || ['#F2F4F6', '#333D4B']; return chip(bg, fg); };

const Field = ({ k, children }) => (
  <div style={{ display: 'flex', gap: 12, fontSize: 14, lineHeight: 1.55 }}>
    <span style={{ width: 96, flex: 'none', fontSize: 13, color: C.sub, paddingTop: 1 }}>{k}</span>
    <div style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' }}>{children}</div>
  </div>
);
const tags = (list) => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{list.map((m) => <span key={m} style={chip('#F2F4F6', '#333D4B')}>{m}</span>)}</div>;

// 방책 지도: 승인 방책의 도/서식 + 교관 주석 (공개 설정에 따라) — 미리보기 지도 (편집기 틀 · 그린 것에 맞춤)
function CaseMap({ x, task, big, still }) {
  const Map = task.type === 'def' ? DefMap : AtkMap;
  const g = x.annotations?.geo?.shapes?.length ? x.annotations.geo : null;
  return <Map task={task} data={x.map || {}} still={still || undefined} extra={g ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: g.shapes, layers: g.layers }] : undefined} />; // 편집기 틀 (다른 미리보기와 같게 — 그림 한 장이라 「왜 저런 거야」) · 한 화면에 셋까지, 그 뒤는 그림으로 (map/geo.jsx)
}
function Case({ x, task, onOpen, pick, onPick, canPick }) {
  const [big, setBig] = useState(false);
  return (
    <section style={{ ...card, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {x.kind && <span style={kindChip(x.kind)}>{x.kind}</span>}
        <b style={{ fontSize: 16 }}>답안 {x.code}</b>
        {x.score != null && <ScoreLine total={x.score} grade={x.grade} size={17} />}
        {x.student?.name && <span style={{ fontSize: 14, color: C.sub }}>{x.student.name}</span>}{/* 교관이 「학생 식별정보 제거」 를 껐을 때만 온다 */}
        {x.mine && <span style={chip('#F2F4F6', C.ink)}>내 답안</span>}
        <span style={{ flex: 1 }} />
        {canPick && <button type="button" aria-pressed={!!pick} style={smallBtn(!!pick)} onClick={onPick}>{pick ? `비교 ${pick} ✓` : '나란히 비교'}</button>}
        <button type="button" style={smallBtn(false)} onClick={onOpen}>답안 보기</button>
      </div>
      {/* 교관이 쓴 것 — 해설이 맨 위, 나머지는 교관 학습자료 화면의 순서 */}
      <Field k="교관 해설"><div style={{ fontSize: 15, lineHeight: 1.6, background: '#F7F8FA', border: `1px solid ${C.line}`, borderRadius: 10, padding: '8px 12px' }}><NoteText text={x.note} /></div></Field>
      {(x.points || []).length > 0 && <Field k="학습 포인트">{tags(x.points)}</Field>}
      {x.reason && <Field k="선정 사유">{x.reason}</Field>}
      {(x.tmt || []).length > 0 && <Field k="전술임무과업">{tags(x.tmt)}</Field>}
      {x.vars && <Field k="상황 변수">{x.vars}</Field>}
      {/* 채점 코멘트 — 교관이 「교관 코멘트 포함」 을 켰을 때만 온다 (전에는 받아 놓고 그리지 않아, 켜도 꺼도 학생 화면이 같았다 — 2026-11-16 연결 점검) */}
      {x.comment && String(x.comment).trim() && <Field k="채점 코멘트"><NoteText text={x.comment} /></Field>}
      {task && <div className="pb-mini" style={{ position: 'relative', height: 300, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}>{/* pb-mini: 평가 결과 지도처럼 편집기 도구 줄 · 레일 없이 */}
        <CaseMap x={x} task={task} />
        <MapBigButton onClick={() => setBig(true)} />
      </div>}
      {big && <BigView title={`답안 ${x.code} · ${coaLabel(x.coa || '1')} 방책 지도`} task={task} onClose={() => setBig(false)}><div className="pb-mini" style={{ position: 'absolute', inset: 0 }}><CaseMap x={x} task={task} big /></div></BigView>}
    </section>
  );
}

// 나란히 비교 (교관이 고른 두 답안 A · B — 교관 학습자료 화면의 「나란히 비교」 그대로): 방책 지도 둘 + 단계별 등급 (가운데 단계 이름 · A 왼쪽 · B 오른쪽 · 등급이 다른 단계만 진하게)
function Compare({ pair, n = 0, title, onClose, rubric, task, openOf }) {
  const [a, b] = pair, COL = ['#1957C2', '#E45600'];
  const [big, setBig] = useState(false); // 둘 다 크게 보기 (교관 화면의 「둘 다 크게 보기」 와 같은 것)
  const wOf = (g) => (GRADES[g] ? Math.max(8, Math.round(((GRADES[g][1] - 35) / 63) * 100)) : 0);
  const head = (x, i) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <b style={{ fontSize: 15, color: COL[i] }}>{'AB'[i]}</b><b style={{ fontSize: 15 }}>답안 {x.code}</b>
      {x.score != null && <ScoreLine total={x.score} grade={x.grade} size={15} />}
      {x.kind && <span style={kindChip(x.kind)}>{x.kind}</span>}{x.mine && <span style={chip('#F2F4F6', C.ink)}>내 답안</span>}
      <span style={{ flex: 1 }} /><button type="button" style={smallBtn(false)} onClick={openOf(x)}>답안 보기</button>
    </div>
  );
  return (
    <section style={{ ...card, gap: 12 }} aria-label="나란히 비교">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, flex: 1 }}>{title || `나란히 비교${n ? ` ${n}` : ''}`}</h2>
        <button type="button" style={smallBtn(false)} onClick={() => setBig(true)}>둘 다 크게 보기</button>
        {onClose && <button type="button" style={smallBtn(false)} onClick={onClose}>비교 닫기</button>}
      </div>
      {big && (
        <BigView title="나란히 비교" task={task} onClose={() => setBig(false)}>
          {[a, b].map((x, i) => (
            <div key={x.id} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: 12 }}>
              <b style={{ fontSize: 15, color: COL[i] }}>{'AB'[i]} · 답안 {x.code} {x.score} {x.grade}</b>
              <div style={{ flex: 1, minHeight: 0, position: 'relative', border: `2px solid ${COL[i]}`, borderRadius: 10, overflow: 'hidden' }}><CaseMap x={x} task={task} big /></div>
            </div>
          ))}
        </BigView>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        {[a, b].map((x, i) => (
          <div key={x.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            {head(x, i)}
            <div className="pb-mini" style={{ position: 'relative', height: 280, borderRadius: 10, overflow: 'hidden', border: `2px solid ${COL[i]}` }}><CaseMap x={x} task={task} still={big} /></div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {(rubric?.areas || []).map((ar, k) => { const ga = a.scores?.[k], gb = b.scores?.[k], diff = ga !== gb;
          const bar = (g, i) => <div style={{ height: 14, width: `${wOf(g)}%`, background: COL[i], borderRadius: 4, opacity: diff ? 1 : 0.5 }} />;
          const let_ = (g, right) => <span style={{ width: 26, flex: 'none', fontSize: 13, fontWeight: diff ? 700 : 500, color: diff ? C.ink : C.sub, textAlign: right ? 'right' : 'left', fontVariantNumeric: 'tabular-nums' }}>{GRADES[g] ? GRADES[g][0] : '—'}</span>;
          return (
            <div key={ar.name} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px minmax(0, 1fr)', gap: 12, alignItems: 'center', minHeight: 30, padding: '0 4px', borderRadius: 8, background: k % 2 ? 'transparent' : '#F7F8FA' }}>
              <div style={{ display: 'flex', flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>{bar(ga, 0)}{let_(ga, true)}</div>
              <span style={{ fontSize: 13, fontWeight: 700, textAlign: 'center', whiteSpace: 'nowrap' }}>{ar.name}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{bar(gb, 1)}{let_(gb, false)}</div>
            </div>
          );
        })}
      </div>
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
  const [pk, setPk] = useState([]); // 학생이 직접 고른 두 답안 (나란히 비교) — 셋째를 고르면 먼저 고른 것이 빠진다
  useEffect(() => {
    setD(null); setErr(null);
    if (preview) { setD(preview.d); setTask(preview.task); return; }
    api.get(`/tasks/${id}/learn/public`).then((r) => { setD(r); setTask(r.task); }).catch((e) => { setErr(e); api.get(`/tasks/${id}`).then(setTask).catch(() => {}); });
  }, [id]);

  const t = task;
  const head = preview ? { title: preview.title || '학생 화면 미리보기', task: t || undefined, onClose: preview.onClose, right: preview.right } : { title: '학습자료', task: t || undefined, menu: studentMenu(id, t?.status), current: '학습자료' };
  if (err) {
    const why = err.status === 403 ? '학습자료 공개 전' : err.status === 404 ? (t ? '공개된 학습자료 없음' : '과제 없음') : err.message;
    return <Frame {...head}><Notice kind={err.status === 403 || err.status === 404 ? 'warn' : 'error'}>{why}</Notice></Frame>;
  }
  if (!d) return <Frame {...head}><Loading /></Frame>;

  const book = d.book || [];
  const shown = book.filter((x) => kf === '전체' || x.kind === kf);
  // 실제 답안지: 학생 = /l/ (학습자료 답안 · 이름 가림) · 교관 미리보기 = /v/ · 내 답안 = 내 답안 화면
  const openOf = (x) => () => nav(x.mine ? `/s/${id}/Main` : preview ? `/v/${id}/${x.id}/Main` : `/l/${id}/${x.id}/Main`);
  const togglePick = (x) => () => setPk((p) => (p.includes(x.id) ? p.filter((i) => i !== x.id) : [...p, x.id].slice(-2)));
  const myPair = pk.map((i) => book.find((x) => x.id === i)).filter(Boolean);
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
        {/* 학생이 고른 두 답안 — 교관이 비교를 보내지 않아도 받은 답안끼리 나란히 본다 (사용자 2026-11-17 「이 상태라면 학생 화면에서 나란히 볼 일이 없잖아」) */}
        {t && myPair.length === 2 && <Compare key={'my' + pk.join('-')} pair={myPair} title="내가 고른 나란히 비교" onClose={() => setPk([])} rubric={d.rubric} task={t} openOf={openOf} />}
        {t && book.length > 1 && myPair.length === 1 && <Notice kind="info">답안 {myPair[0].code} 선택 — 비교할 답안 하나 더 선택</Notice>}
        {/* 교관이 보낸 나란히 비교 — 거르기가 「전체」 일 때 맨 위 */}
        {kf === '전체' && t && (d.compares || []).map((pr, i, all) => <Compare key={pr.map((x) => x.id).join('-')} pair={pr} n={all.length > 1 ? i + 1 : 0} rubric={d.rubric} task={t} openOf={openOf} />)}
        {shown.map((x) => <Case key={x.id} x={x} task={t} onOpen={openOf(x)} canPick={book.length > 1} pick={pk.includes(x.id) ? 'AB'[pk.indexOf(x.id)] : ''} onPick={togglePick(x)} />)}
        {!shown.length && <span style={{ fontSize: 14, color: C.sub, padding: '12px 4px' }}>{kf} 없음</span>}
      </div>
    </Frame>
  );
}
