// 과제 통계 (교관) — /i/:taskId/Stats (사용자 2026-11-12 「채점 완료 후 통계」): 첫 화면 과제 카드 「통계」 에서 연다
//   서버 GET /tasks/:id/stats (server/src/grading/stats.js) — 1차 채점을 마친 답안 기준, 학생 결과 화면과 같은 점수 계산
//   위: 숫자 넷 (평균 · 최고/최저 · 합격 · 채점) / 등급 분포 · 영역별 평균 (교관 · AI) / 치명적 오류 · AI 예상과 교관 점수 (차이 큰 답안 → 답안 평가)
//   막대 = 한 가지 값 (앱 파랑 한 색) · 막대 옆에 값 글자 · 누르거나 올리면 풀이 (title)
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { useLive } from '../../data/live.js';
import { C, font, mono, Frame, Notice, Loading, S2 } from '../ui.jsx';

const card = { ...S2.card, gap: 12 };
const h3 = { margin: 0, fontSize: 17, fontWeight: 700 };
const note = { fontSize: 13, color: S2.sub };
// 가로 막대 한 줄: 이름 · 막대 (0 ~ max) · 값
function BarRow({ label, sub, value, max, text, tip, strong }) {
  const pct = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div title={tip} style={{ display: 'grid', gridTemplateColumns: '112px minmax(0, 1fr) 64px', alignItems: 'center', gap: 12, minHeight: 32 }}>
      <span style={{ fontSize: 14, fontWeight: strong ? 700 : 600, color: S2.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}{sub && <span style={{ fontSize: 12, fontWeight: 500, color: S2.sub, marginLeft: 4 }}>{sub}</span>}</span>
      <span style={{ height: 12, background: '#F2F4F6', borderRadius: 4, overflow: 'hidden' }}>
        <span style={{ display: 'block', width: `${pct}%`, height: '100%', background: value ? S2.blue : 'transparent', borderRadius: 4 }} />
      </span>
      <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: value ? S2.ink : '#B0B8C1' }}>{text}</span>
    </div>
  );
}
function Tile({ label, value, unit, foot }) {
  return (
    <div style={{ ...S2.card, padding: '16px 20px', gap: 4 }}>
      <span style={note}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}><b style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{value}</b>{unit && <span style={{ fontSize: 15, fontWeight: 600, color: S2.sub }}>{unit}</span>}</span>
      {foot && <span style={note}>{foot}</span>}
    </div>
  );
}

export default function Stats() {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api.get(`/tasks/${taskId}/stats`).then((r) => { setD(r); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [taskId]);
  useLive(() => { clearTimeout(Stats.t); Stats.t = setTimeout(load, 300); }); // 채점이 바뀌면 다시
  if (!d) return <Frame title="통계">{err ? <Notice kind="error">{err}</Notice> : <Loading />}</Frame>;

  const { task, counts: c, n, score: s, grades, areas, fatal, ai, second: sec2 } = d;
  const go = (screen, q) => nav(`/i/${task.id}/${screen}${q ? '?' + new URLSearchParams(q) : ''}`);
  const left = (c.submitted || 0) - n; // 아직 채점을 안 마친 답안
  const gMax = Math.max(1, ...grades.map((g) => g.n));
  const fMax = Math.max(1, ...fatal.map((f) => f.n));
  const weakest = areas.filter((a) => a.avg != null).sort((a, b) => a.avg - b.avg)[0];
  const passIdx = grades.findIndex((g) => g.name === 'B-'); // B- 이상 합격 (shared PASS_INDEX)
  const right = <>
    {task.status === 'closed' && !left && <button type="button" style={S2.tint({ height: 44, fontSize: 15 })} onClick={() => go('Release')}>결과 공개</button>}
    {/* 통계에서는 답안 확인만 (읽기 전용) — 채점은 첫 화면 카드 · 답안 채점 화면에서 */}
    <button type="button" style={S2.soft({ height: 44 })} onClick={() => go('InstQueue', { view: '1' })}>답안 확인</button>
  </>;
  return (
    <Frame title="통계" task={task} right={right}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {err && <Notice kind="error">{err}</Notice>}
        {left > 0 && <Notice kind="warn">채점을 마친 {n}건 기준입니다 — 아직 {left}건이 남았습니다 (미채점 {c.ungraded} · 채점 중 {c.grading} · 2차 필요 {c.second})</Notice>}
        {!n ? (
          <section style={{ ...card, alignItems: 'center', padding: '36px 22px' }}><span style={{ color: S2.sub, fontSize: 15 }}>채점을 마친 답안이 없습니다 — 답안을 채점하면 여기에 통계가 나옵니다</span></section>
        ) : <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
            <Tile label="평균 점수" value={s.avg} unit="점" foot={`중앙값 ${s.median}점`} />
            <Tile label="최고 · 최저" value={<>{s.max}<span style={{ color: '#B0B8C1', fontWeight: 500 }}> / </span>{s.min}</>} unit="점" foot={`차이 ${s.max - s.min}점`} />
            <Tile label="합격 (B- 이상)" value={s.pass} unit={`/ ${n}명`} foot={`합격률 ${Math.round((s.pass / n) * 100)}%${s.capped ? ` · 치명적 오류 상한 ${s.capped}명` : ''}`} />
            <Tile label="채점 마침" value={n} unit={`/ ${c.submitted}건`} foot={`대상 ${c.total}명 · 미제출 ${Math.max(0, c.total - c.submitted)}명`} />
          </div>

          {/* 치명적 오류: 숫자 칸 바로 아래 (사용자 2026-11-16 「치명적 오류는 위로 올라가야지」) */}
          <div>
            <section style={card} aria-label="치명적 오류">
              <h3 style={h3}>치명적 오류 <span style={{ ...note, fontWeight: 500 }}>· 하나라도 있으면 B- 상한</span></h3>
              {fatal.some((f) => f.n) ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {[...fatal].sort((a, b) => b.n - a.n).map((f) => <BarRow key={f.name} label={f.name} value={f.n} max={fMax} text={`${f.n}명`} tip={`${f.name} ${f.n}명 · ${Math.round((f.n / n) * 100)}%`} />)}
                </div>
              ) : <span style={note}>치명적 오류가 표시된 답안이 없습니다</span>}
            </section>
          </div>
          <div className="now-grid">
            <section style={card} aria-label="등급 분포">
              <h3 style={h3}>등급 분포</h3>
              <div role="img" aria-label={grades.map((g) => `${g.name} ${g.n}명`).join(', ')} style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 200, padding: '8px 4px 0', borderBottom: '1px solid #D1D6DB' }}>
                {grades.map((g, i) => (
                  <div key={g.name} title={`${g.name} (${g.lo}점 이상) ${g.n}명 · ${Math.round((g.n / n) * 100)}%`} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 4, borderLeft: i === passIdx + 1 ? '1px dashed #B0B8C1' : 'none' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: g.n ? S2.ink : '#B0B8C1', fontVariantNumeric: 'tabular-nums' }}>{g.n}</span>
                    <span style={{ width: '70%', maxWidth: 44, height: `${Math.round((g.n / gMax) * 140)}px`, minHeight: g.n ? 4 : 0, background: i <= passIdx ? S2.blue : '#B0B8C1', borderRadius: '4px 4px 0 0' }} />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, padding: '0 4px' }}>
                {grades.map((g) => <span key={g.name} style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: 13, fontWeight: 600, color: S2.ink }}>{g.name}<br /><span style={{ fontSize: 11, fontWeight: 400, color: S2.sub }}>{g.lo}~</span></span>)}
              </div>
              <span style={note}>파랑은 합격 (B- 이상), 회색은 불합격입니다. 점선이 합격선입니다.</span>
            </section>
            <section style={card} aria-label="영역별 평균">
              <h3 style={h3}>영역별 평균 <span style={{ ...note, fontWeight: 500 }}>· 100점 기준 · 배점</span></h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {areas.map((a) => <BarRow key={a.name} label={a.name} sub={`${a.w}`} value={a.avg || 0} max={100} text={a.avg != null ? a.avg.toFixed(1) : '—'} strong={a === weakest}
                  tip={`${a.name} · 배점 ${a.w} · 교관 평균 ${a.avg ?? '—'}${a.ai != null ? ` · AI 평균 ${a.ai}` : ''} · 80점 미만 ${a.low}명`} />)}
              </div>
              {weakest && <span style={note}>가장 약한 영역 <b style={{ color: S2.ink }}>{weakest.name}</b> (평균 {weakest.avg}점 · 80점 미만 {weakest.low}명) — 학습자료 · 다음 과제의 강조점</span>}
            </section>
          </div>

          {/* AI 예상과 교관 점수: 크게 · 등급 분포 · 영역별 평균 다음 (사용자 2026-11-16 「왜 이리 올라가 있냐」) */}
          <section style={card} aria-label="AI 예상과 교관 점수">
            <h3 style={h3}>AI 예상과 교관 점수 <span style={{ ...note, fontWeight: 500 }}>· AI 채점을 그대로 믿어도 되는지</span></h3>
            {ai ? <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
                <Tile label="평균 점수 차이" value={ai.diff} unit="점" foot={`AI 판정이 있는 답안 ${ai.n}건`} />
                <Tile label="종합 등급 같음" value={ai.sameGrade} unit={`/ ${ai.n}건`} foot={`${Math.round((ai.sameGrade / ai.n) * 100)}%`} />
                <Tile label="영역 등급 같음" value={ai.areaAgree ?? '—'} unit={ai.areaAgree != null ? '%' : ''} foot="영역마다 견준 비율" />
              </div>
              {ai.gaps.length ? <>
                <span style={note}>점수 차이가 큰 답안입니다. 누르면 그 답안의 답안 평가가 열립니다.</span>
                <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
                  {ai.gaps.map((g, i) => (
                    <button key={g.id} type="button" onClick={() => nav(`/i/${task.id}/Instructor?sub=${g.id}`)} style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 96px 96px 64px', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 14px', border: 'none', borderTop: i ? `1px solid ${C.line}` : 'none', background: '#FFFFFF', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink, textAlign: 'left' }} className="hdr-item">
                      <span style={{ fontFamily: mono, fontWeight: 700 }}>답안 {g.code}</span>
                      <span>교관 <b>{g.total}</b> <span style={{ color: S2.sub }}>{g.grade}</span></span>
                      <span>AI <b>{g.ai}</b> <span style={{ color: S2.sub }}>{g.aiGrade}</span></span>
                      <b style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{g.d > 0 ? '+' : ''}{g.d}</b>
                    </button>
                  ))}
                </div>
              </> : <span style={note}>AI 예상과 교관 점수가 모두 같습니다</span>}
            </> : <span style={note}>AI 판정이 있는 답안이 없습니다</span>}
          </section>
          {/* 1차 · 2차 채점 일치도 (2차까지 마친 답안 — 표본 · 교관 요청): 학생 점수는 1차 · 차이가 크면 협의 필요 (사용자 2026-11-15) */}
          {sec2 && (
            <section style={card} aria-label="1차 · 2차 채점 일치도">
              <h3 style={h3}>1차 · 2차 채점 일치도</h3>
              <div style={{ display: 'flex', gap: '4px 20px', flexWrap: 'wrap', fontSize: 14, color: S2.sub }}>
                <span>2차까지 채점 <b style={{ fontSize: 17, color: S2.ink }}>{sec2.n}</b>건</span>
                {sec2.areaAgree != null && <span>영역 등급 같음 <b style={{ fontSize: 17, color: S2.ink }}>{sec2.areaAgree}</b>%</span>}
                <span>종합 등급 같음 <b style={{ fontSize: 17, color: S2.ink }}>{sec2.sameGrade}</b>/{sec2.n}</span>
                <span>평균 총점 차이 <b style={{ fontSize: 17, color: S2.ink }}>{sec2.diff}</b>점</span>
              </div>
              <span style={note}>학생 점수는 1차 채점입니다. 누르면 그 답안의 답안 평가가 열립니다.</span>
              <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
                {sec2.rows.map((g, i) => (
                  <button key={g.id} type="button" onClick={() => nav(`/i/${task.id}/Instructor?sub=${g.id}`)} style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 96px 96px 64px 88px', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 14px', border: 'none', borderTop: i ? `1px solid ${C.line}` : 'none', background: '#FFFFFF', cursor: 'pointer', fontFamily: font, fontSize: 14, color: S2.ink, textAlign: 'left' }} className="hdr-item">
                    <span style={{ fontFamily: mono, fontWeight: 700 }}>답안 {g.code}</span>
                    <span>1차 <b>{g.total}</b> <span style={{ color: S2.sub }}>{g.grade}</span></span>
                    <span>2차 <b>{g.total2}</b> <span style={{ color: S2.sub }}>{g.grade2}</span></span>
                    <b style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{g.d > 0 ? '+' : ''}{g.d}</b>
                    <span style={{ textAlign: 'right', fontSize: 13, fontWeight: 700, color: g.review ? S2.red : S2.sub }}>{g.review ? '협의 필요' : '—'}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>}
      </div>
    </Frame>
  );
}
