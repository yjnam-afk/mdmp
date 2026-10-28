// 학생 · 평가 결과 · 피드백 (/s/:taskId/Result) — GET /tasks/:id/result. Shows only what the instructor released:
//   최종 등급 · 총점 · 반 평균과 점수 분포 (grade) · 6개 평가 영역 (areas) · 치명적 오류 (grade) · 공통 지표 6종 (common) ·
//   교관 종합 코멘트 (comment) · 내 답안 지도 + 교관 주석 (ann) · 학습자료 (learn); a released item set to false is not shown.
//   단계별 내 답안 다시 보기 → the read-only step screens; 교관에게 질문 → QnA (?stage= of the area).
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { GRADES, COMMON, PASS_INDEX, STEPS } from '../../../../shared/mdmp.js';
import { AtkMap, DefMap } from '../../screens/registry.jsx';
import '../../screens/index.js';
import { layerData } from '../../screens/maps.jsx';
import { approvedCoa } from '../../screens/InstQueue.jsx';
import { C, mono, card, btn, smallBtn, chip, h2, Frame, Notice, Loading } from '../ui.jsx';

// student menu of a task (평가 결과 · 학습자료 only after the results are out)
export const studentMenu = (id, status) => (status === 'released'
  ? [['평가 결과', `/s/${id}/Result`], ['학습자료', `/s/${id}/Learn`], ['교관에게 질문', `/s/${id}/QnA`]]
  : [['교관에게 질문', `/s/${id}/QnA`]]);
// rubric area index → MDMP stage (질문 단계): 1 · 2 · 3 · 4 · 5~6 → 5 · 7
const AREA_STAGE = [1, 2, 3, 4, 5, 7];
const ITEM_NAMES = { grade: '최종 등급 · 점수 분포', areas: '영역별 등급', common: '공통 지표', comment: '교관 코멘트', ann: '교관 주석', learn: '학습자료' };
const BINS = ['~59', '60~69', '70~79', '80~89', '90~'];
const binOf = (total) => (total >= 90 ? 4 : total >= 80 ? 3 : total >= 70 ? 2 : total >= 60 ? 1 : 0);
const gradeIdx = (g) => GRADES.findIndex((x) => x[0] === g);
const gradeChip = (g) => { const gi = gradeIdx(g); return gi < 0 ? chip('#E2E6DF', '#3D4640') : gi <= PASS_INDEX ? chip('#DCE7D0', C.greenD) : chip(C.redBg, C.red); };
// step screens (5·6 share 비교·승인)
const STEP_LINKS = STEPS.filter((s, i) => STEPS.findIndex((x) => x.screen === s.screen) === i).map((s) => [s.n === 5 ? '5·6 비교·승인' : `${s.n} ${s.name.replace('·하달', '')}`, s.screen]);

// memo pins numbered 1… across the answer (map first, then the text tabs per rubric area) — same order as 답안 평가
function pinsOf(ann, areas) {
  const out = [];
  const pins = (ann?.geo?.shapes || []).filter((s) => s.pin).sort((a, b) => a.pin - b.pin);
  pins.forEach((s) => out.push({ n: s.pin, where: '지도', label: s.label?.text }));
  let n = pins.length ? pins[pins.length - 1].pin : 0;
  for (const k of Object.keys(ann?.text || {}).sort((a, b) => a - b)) {
    for (const s of ann.text[k] || []) if (s.t === 'pin') out.push({ n: ++n, where: areas?.[k]?.name ? `${areas[k].name} 답안` : '답안 글', label: s.label });
  }
  return { geo: ann?.geo?.shapes?.length ? ann.geo : null, pins: out };
}

function Distribution({ stats, total }) {
  const max = Math.max(1, ...stats.bins);
  const mine = total != null ? binOf(total) : -1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, color: C.sub }}>반 평균 <b style={{ fontFamily: mono, color: C.ink }}>{stats.avg}</b>점 · 채점 완료 {stats.n}명 · 노란 막대가 내 점수 구간</span>
      <div role="img" aria-label={`점수 분포 ${BINS.map((b, i) => `${b} ${stats.bins[i]}명`).join(', ')}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 96 }}>
        {stats.bins.map((v, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 2, height: '100%' }}>
            <span style={{ fontFamily: mono, fontSize: 12, fontWeight: i === mine ? 700 : 400 }}>{v}</span>
            <div style={{ width: '100%', height: `${Math.max(3, (v / max) * 70)}px`, borderRadius: '4px 4px 0 0', background: i === mine ? C.gold : '#B9CBA4', border: i === mine ? `2px solid ${C.warn}` : 'none', boxSizing: 'border-box' }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
        {BINS.map((b, i) => <span key={b} style={{ textAlign: 'center', fontSize: 12, fontFamily: mono, color: i === mine ? C.ink : C.sub, fontWeight: i === mine ? 700 : 400 }}>{b}{i === mine ? ' · 나' : ''}</span>)}
      </div>
    </div>
  );
}

export default function Page() {
  const { taskId: id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [task, setTask] = useState(null);
  const [coa, setCoa] = useState(null);
  const [showAnn, setShowAnn] = useState(true);
  useEffect(() => {
    setD(null); setErr(null);
    api.get(`/tasks/${id}/result`).then((r) => { setD(r); setTask(r.task); }).catch((e) => {
      setErr(e);
      api.get(`/tasks/${id}`).then(setTask).catch(() => {});
    });
  }, [id]);

  const sub = d?.submission;
  const approved = sub ? (sub.steps?.dec?.approved ? String(sub.steps.dec.approved) : approvedCoa(sub.steps)) : '1';
  const coas = useMemo(() => {
    if (!sub) return [];
    const c = sub.steps?.coa?.coas;
    const set = new Set(Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']);
    for (const o of sub.overlays || []) if (o.coa !== 'common') set.add(String(o.coa));
    return [...set].sort();
  }, [sub]);
  const curCoa = coa || approved;
  const ann = useMemo(() => pinsOf(d?.annotations, d?.areas || d?.task?.rubric?.areas), [d]);
  const data = useMemo(() => (sub ? layerData(sub.overlays, curCoa) : {}), [sub, curCoa]);

  const t = task;
  const head = { title: '평가 결과 · 피드백', sub: t ? `[${t.code}] ${t.title}` : '평가 결과', menu: studentMenu(id, t?.status), current: '평가 결과' };
  if (err) {
    const why = err.status === 403 ? '결과 공개 전'
      : err.status === 404 ? (t ? '제출한 답안 없음' : '과제 없음') : err.message;
    return (
      <Frame {...head} footer={<><span style={{ flex: 1 }} /><button style={btn(false)} onClick={() => nav('/')}>첫 화면</button>{t && <button style={btn(true)} onClick={() => nav(`/s/${id}/QnA`)}>교관에게 질문</button>}</>}>
        <Notice kind={err.status === 403 || err.status === 404 ? 'warn' : 'error'}>{why}</Notice>
        {t && t.status === 'open' && <section style={card}><span style={{ fontSize: 14 }}>진행 중인 과제</span><div style={{ display: 'flex', justifyContent: 'flex-end' }}><button style={btn(false)} onClick={() => nav(`/s/${id}/Main`)}>답안 작성 화면으로</button></div></section>}
      </Frame>
    );
  }
  if (!d) return <Frame {...head}><Loading /></Frame>;

  const items = d.items || {};
  const hidden = Object.keys(ITEM_NAMES).filter((k) => items[k] === false);
  const r = d.result;
  const Map = t.type === 'def' ? DefMap : AtkMap;
  const annGeo = d.annotations ? ann.geo : null;
  const footer = (
    <>
      <button style={btn(false)} onClick={() => nav('/')}>첫 화면</button>
      <span style={{ flex: 1 }} />
      <button style={btn(!d.learn)} onClick={() => nav(`/s/${id}/QnA?stage=0`)}>교관에게 질문</button>
      {d.learn && <button style={btn(true)} onClick={() => nav(`/s/${id}/Learn`)}>학습자료 보기</button>}
    </>
  );

  return (
    <Frame {...head} footer={footer}>
      {!d.graded && <Notice kind="warn">채점 중</Notice>}
      {hidden.length > 0 && <Notice>교관이 공개하지 않은 항목: {hidden.map((k) => ITEM_NAMES[k]).join(' · ')}</Notice>}

      {/* 최종 등급 */}
      {r && (
        <section style={card}>
          <div style={{ display: 'flex', gap: 18, alignItems: 'stretch' }}>
            <div style={{ width: 168, flex: 'none', borderRadius: 10, background: r.pass ? C.greenL : C.redBg, border: `1px solid ${r.pass ? '#B9CBA4' : '#E6B8B2'}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '12px 0' }}>
              <span style={{ fontSize: 12, color: C.sub }}>최종 등급</span>
              <span style={{ fontFamily: mono, fontSize: 52, fontWeight: 700, lineHeight: 1, color: r.pass ? C.greenD : C.red }}>{r.grade}</span>
              {r.capped && <span style={{ fontSize: 12, color: C.red, fontWeight: 600 }}>(상한)</span>}
              <span style={chip(r.pass ? C.green : C.red, '#FFFFFF')}>{r.pass ? '합격' : '불합격'}</span>
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                {[['총점', <><b style={{ fontSize: 24 }}>{r.total}</b> / 100</>], ['결과 공개', mdhm(d.releasedAt)], ['내 답안', `${sub.code} · 제출 ${mdhm(sub.submittedAt)}`]].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 12, color: C.sub }}>{k}</span>
                    <span style={{ fontFamily: mono, fontSize: 14 }}>{v}</span>
                  </div>
                ))}
              </div>
              {d.stats ? <Distribution stats={d.stats} total={r.total} /> : <span style={{ fontSize: 12, color: C.sub }}>점수 분포 비공개</span>}
            </div>
          </div>
          <span style={{ fontSize: 12, color: C.sub }}>합격 기준 B- (78점) 이상{r.capped ? ' · 치명적 오류로 B- 상한 적용' : ''}</span>
        </section>
      )}

      {/* 6개 평가 영역 */}
      {d.areas && (
        <section style={card}>
          <h2 style={h2}>평가 영역별 결과</h2>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 56px 56px 72px 92px', gap: 8, fontSize: 12, color: C.sub, padding: '0 0 6px', borderBottom: `1px solid ${C.line}` }}>
              <span>영역</span><span style={{ textAlign: 'center' }}>가중치</span><span style={{ textAlign: 'center' }}>등급</span><span style={{ textAlign: 'center' }}>환산 점수</span><span />
            </div>
            {d.areas.map((a, i) => (
              <div key={a.name} style={{ display: 'grid', gridTemplateColumns: '1fr 56px 56px 72px 92px', gap: 8, alignItems: 'center', padding: '8px 0', borderBottom: i < d.areas.length - 1 ? `1px solid ${C.line}` : 'none' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{a.name}</span>
                  <span style={{ fontSize: 12, color: C.sub }}>{a.desc}</span>
                </div>
                <span style={{ textAlign: 'center', fontFamily: mono, fontSize: 13 }}>{a.w}%</span>
                <span style={{ display: 'flex', justifyContent: 'center' }}><span style={{ ...gradeChip(a.grade), fontFamily: mono, fontSize: 13 }}>{a.grade || '—'}</span></span>
                <span style={{ textAlign: 'center', fontFamily: mono, fontSize: 13 }}>{a.points != null ? `${(Math.round(a.w * a.points / 10) / 10)} / ${a.w}` : '—'}</span>
                <button style={{ ...smallBtn(false), padding: '0 8px', fontSize: 12 }} onClick={() => nav(`/s/${id}/QnA?stage=${AREA_STAGE[i] ?? 0}`)}>이 단계 질문</button>
              </div>
            ))}
          </div>
          <span style={{ fontSize: 12, color: C.sub }}>환산 점수 = 가중치 × 등급 점수 (A+ 98 · A 94 · B+ 88 · B 84 · B- 80 · C 72 · D 62 · F 40) ÷ 100</span>
        </section>
      )}

      {/* 치명적 오류 · 공통 지표 */}
      {(d.tags || d.common) && (
        <section style={card}>
          {d.tags && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={h2}>치명적 오류</h2>
              {d.tags.length ? (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{d.tags.map((x) => <span key={x} style={{ ...chip(C.redBg, C.red), border: '1px solid #B3261E', fontSize: 13 }}>{x}</span>)}</div>
                  <span style={{ fontSize: 13, color: C.sub }}>치명적 오류 1건 이상 → 최종 등급 B- 상한</span>
                </>
              ) : <span style={{ fontSize: 13, color: C.greenD }}>치명적 오류 없음</span>}
            </div>
          )}
          {d.common && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={h2}>공통 지표 6종</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                {COMMON.map((n, i) => {
                  const x = Number(d.common[i]) || 0;
                  const [st, bg, fg, bd] = [['미평가', '#FFFFFF', C.sub, C.line], ['양호', '#E4EDD8', C.greenD, '#B9CBA4'], ['보완', C.warnBg, '#7A4700', '#E4C98A']][x] || ['미평가', '#FFFFFF', C.sub, C.line];
                  return (
                    <div key={n} style={{ height: 44, boxSizing: 'border-box', borderRadius: 8, border: `1px solid ${bd}`, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', fontSize: 13 }}>
                      <span style={{ color: C.ink }}>{n}</span><b>{st}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 교관 종합 코멘트 */}
      {d.comment != null && (
        <section style={card}>
          <h2 style={h2}>교관 종합 코멘트</h2>
          <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap', background: C.greenL, borderRadius: 8, padding: '10px 14px' }}>{d.comment.trim() || '코멘트 없음'}</div>
        </section>
      )}

      {/* 내 답안 지도 + 교관 주석 */}
      <section style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ ...h2, flex: 1 }}>내 답안 · 도/서식</h2>
          {coas.map((k) => <button key={k} style={smallBtn(curCoa === k)} aria-pressed={curCoa === k} onClick={() => setCoa(k)}>방책 {k}{k === approved ? ' · 승인' : ''}</button>)}
          {d.annotations && <button style={smallBtn(showAnn)} aria-pressed={showAnn} onClick={() => setShowAnn(!showAnn)}>교관 주석 {showAnn ? '보임' : '숨김'}</button>}
        </div>
        <div style={{ position: 'relative', height: 420, borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.line}` }}>
          <Map task={t} data={data} extra={annGeo && showAnn ? [{ key: 'ann', label: '교관 주석', color: '#C62828', shapes: annGeo.shapes, layers: annGeo.layers }] : undefined} showIntel showSustain showC2 />
        </div>
        <span style={{ fontSize: 12, color: C.sub }}>
          방책 {curCoa}의 최신 도/서식 {Object.keys(data).length}종 표시{d.annotations ? ` · 빨간 표시와 번호 핀은 교관 주석 (${(annGeo?.shapes || []).length}건)` : ''}
        </span>
        {d.annotations && (ann.pins.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {ann.pins.map((p) => (
              <div key={p.n} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 14 }}>
                <span style={{ ...chip('#1E4A78', '#FFFFFF'), fontFamily: mono }}>핀 {p.n}</span>
                <span style={{ flex: 1 }}>{p.label || '(내용 없음)'}</span>
                <span style={{ fontSize: 12, color: C.sub }}>{p.where}</span>
              </div>
            ))}
          </div>
        ) : <span style={{ fontSize: 13, color: C.sub }}>메모 핀 없음</span>)}
      </section>

      {/* 단계별 내 답안 다시 보기 */}
      <section style={card}>
        <h2 style={h2}>단계별 내 답안 다시 보기</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {STEP_LINKS.map(([l, screen]) => <button key={screen} style={{ ...smallBtn(false), height: 48 }} onClick={() => nav(`/s/${id}/${screen}`)}>{l}</button>)}
        </div>
        <span style={{ fontSize: 12, color: C.sub }}>읽기 전용</span>
      </section>
    </Frame>
  );
}
