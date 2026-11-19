// 학생 · 평가 결과 · 피드백 (/s/:taskId/Result) — GET /tasks/:id/result. Shows only what the instructor released:
//   최종 등급 · 총점 · 반 평균과 점수 분포 (grade) · 6개 평가 영역 (areas) · 치명적 오류 (grade) · 공통 지표 6종 (common) ·
//   교관 종합 코멘트 (comment) · 내 답안 지도 + 교관 주석 (ann) · 학습자료 (learn); a released item set to false is not shown.
//   단계별 내 답안 다시 보기 → the read-only step screens; 교관에게 질문 → QnA (?stage= of the area).
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, mdhm } from '../../data/api.js';
import { coasAll } from '../../data/answer.js';
import { GRADES, COMMON, PASS_INDEX } from '../../../../shared/mdmp.js';
import { AtkMap, DefMap } from '../../screens/registry.jsx';
import '../../screens/index.js';
import { layerData } from '../../screens/maps.jsx';
import { approvedCoaOf as approvedCoa } from '../../data/answer.js';
import { C, mono, card, btn, smallBtn, chip, h2, Frame, Notice, Loading, MapBigButton, BigView, ScoreLine, S2, CheckBtn } from '../ui.jsx';

// student menu of a task (평가 결과 · 학습자료 only after the results are out)
// learn = 학생이 볼 학습자료가 있음 (서버 studentHasLearn) — 없으면 「학습자료」 단추를 그리지 않는다 (사용자 2026-11-16 「학습 자료 없는 경우 버튼 노출 시키지마」)
// 볼 것이 있는 곳만 (사용자 2026-11-18 「쓸데없는 상태값을 보유하고 있는 메뉴들」): 평가 결과 = 결과 공개 + 낸 답안 · 학습자료 = 볼 학습자료 · 과제를 모르면 (과제 없음) 메뉴 없음
export const studentMenu = (id, status, learn = true, submitted = true) => (!status ? [] : status === 'released'
  ? [...(submitted ? [['평가 결과', `/s/${id}/Result`]] : []), ...(learn ? [['학습자료', `/s/${id}/Learn`]] : []), ['교관에게 질문', `/s/${id}/QnA`]]
  : [['교관에게 질문', `/s/${id}/QnA`]]);
const ITEM_NAMES = { grade: '최종 등급 · 점수 분포', areas: '영역별 등급', common: '공통 지표', comment: '교관 코멘트', ann: '교관 주석', learn: '학습자료' };
const gradeIdx = (g) => GRADES.findIndex((x) => x[0] === g);
const gradeChip = (g) => { const gi = gradeIdx(g); return gi < 0 ? chip('#F2F4F6', '#333D4B') : gi <= PASS_INDEX ? chip('#DFF5EA', C.greenD) : chip(C.redBg, C.red); };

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

export default function Page() {
  const { taskId: id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [task, setTask] = useState(null);
  const [coa, setCoa] = useState(null);
  const [showAnn, setShowAnn] = useState(true);
  const [big, setBig] = useState(false); // 내 답안 도식 크게 보기
  useEffect(() => {
    setD(null); setErr(null);
    api.get(`/tasks/${id}/result`).then((r) => { setD(r); setTask(r.task); }).catch((e) => {
      setErr(e);
      api.get(`/tasks/${id}`).then(setTask).catch(() => {});
    });
  }, [id]);

  const sub = d?.submission;
  const approved = sub ? String(approvedCoa(sub.steps) || '1') : '1'; // 7단계 · 교관 보기 · AI 와 같은 규칙 (mainCoaOf — 고른 번호가 방책 목록에 없으면 바로잡는다, QA 2026-11-18)
  const coas = useMemo(() => {
    if (!sub) return [];
    return coasAll(sub);
  }, [sub]);
  const curCoa = coa || approved;
  const ann = useMemo(() => pinsOf(d?.annotations, d?.areas || d?.task?.rubric?.areas), [d]);
  const data = useMemo(() => (sub ? layerData(sub.overlays, curCoa) : {}), [sub, curCoa]);

  const t = task;
  // 상단 바 한 줄: 평가 결과 (탭 이름과 같은 말) | 타입 · [번호] 과제명 (사용자 2026-11-12 「탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」)
  const head = { title: '평가 결과', task: t || undefined, menu: studentMenu(id, t?.status, d ? !!d.learn : !!t?.learn, d ? true : !!t?.submitted), current: '평가 결과' };
  if (err) {
    const why = err.status === 403 ? '결과 공개 전'
      : err.status === 404 ? (t ? '제출한 답안 없음' : '과제 없음') : err.message;
    return (
      <Frame {...head} footer={t && <><span style={{ flex: 1 }} /><button style={btn(true)} onClick={() => nav(`/s/${id}/QnA`)}>교관에게 질문</button></>}>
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

  return (
    <Frame {...head}>{/* 꼬리줄 없음 — 「교관에게 질문」 「학습자료」 는 머리줄 탭에 있다 (같은 단추가 위아래 두 번) */}
      {/* 미채점 답안 처리 (교관 결과 공개 화면): 공개에서 제외 = 평가 결과 없음 · 공개 보류 = 채점 중 (채점이 끝나면 보인다) */}
      {!d.graded && <Notice kind="info">{d.excluded ? '결과 공개에서 제외된 답안' : '채점 중'}</Notice>}
      {hidden.length > 0 && <Notice>비공개 항목: {hidden.map((k) => ITEM_NAMES[k]).join(' · ')}</Notice>}

      {/* 맨 위 요약 한 줄 (사용자 2026-11-16 「내 점수 반평균 내 답안보기? 맨 위에 줄 다시」 · 「합격 점수도 저렇게 알려야 하나?」):
          내 점수 크게 (교관 답안 목록과 같은 「88 B+ 합격」) · 불합격이면 모자란 점수 · 치명적 오류면 그 까닭 · 반 평균은 옆에 작게 · 답안 번호와 제출 시각은 오른쪽 끝 작게.
          합격선 줄 · 반 분포 구간 · 「내 답안 다시 보기」 (아래 「내 답안 · 도/서식」 칸으로) 는 뺐다 */}
      {r && (
        <section style={{ ...card, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: '8px 28px', padding: '16px 24px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <ScoreLine total={r.total} grade={r.grade} pass={r.pass} />
            {/* 「합격까지 n점」 뺌 — 점수와 등급만 (사용자 2026-11-18 「그냥 점수지」) · 치명적 오류 상한은 등급이 왜 B- 인지 알려야 해서 둔다 */}
            {r.capped ? <span style={{ fontSize: 13, color: C.red }}>치명적 오류로 최고 B-</span> : null}
          </span>
          {d.stats && <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, paddingLeft: 28, borderLeft: `1px solid ${C.line}` }}><span style={{ fontSize: 13, color: C.sub }}>반 평균</span><b style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{d.stats.avg}</b></span>}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 13, color: C.sub, fontVariantNumeric: 'tabular-nums' }}>답안 {sub.code} | 제출 {mdhm(sub.submittedAt)}</span>
        </section>
      )}

      {/* 6개 평가 영역 */}
      {d.areas && (
        <section style={card}>
          <h2 style={h2}>평가 영역별 결과</h2>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {/* 읽기 쉽게 (사용자 2026-11-16 「평가 영역별 결과의 텍스트들 좀 다듬어주고, 가독성 있게」): 단계는 작은 이름표 · 영역 이름 굵게 ·
                설명은 「·」 나열 대신 쉼표 (13px · 줄 간격) · 점수는 굵은 숫자 + 회색 배점 · 등급 칩 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 96px 56px', gap: 12, fontSize: 12, color: C.sub, padding: '0 0 8px', borderBottom: `1px solid ${C.line}` }}>
              <span>영역</span><span style={{ textAlign: 'right' }}>점수 / 배점</span><span style={{ textAlign: 'center' }}>등급</span>
            </div>
            {d.areas.map((a, i) => {
              const m = String(a.name).match(/^([\d~·]+)\s+(.*)$/); // 「5·6 방책비교·승인」 도 단계 이름표로
              const step = m ? m[1] : '', name = m ? m[2] : a.name;
              const desc = String(a.desc || '').split(/\s*·\s*/).filter(Boolean).join(', ');
              const got = a.points != null ? Math.round(a.w * a.points / 10) / 10 : null;
              const note = (d.areaNotes || []).find((x) => x.name === a.name)?.note;
              return (
                <div key={a.name} style={{ display: 'grid', gridTemplateColumns: '1fr 96px 56px', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: i < d.areas.length - 1 ? `1px solid ${C.line}` : 'none' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {step && <span style={{ flex: 'none', padding: '1px 8px', borderRadius: 6, background: '#F2F4F6', color: '#4E5968', fontSize: 12, fontWeight: 600 }}>{step}단계</span>}
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{name}</span>
                    </span>
                    {desc && <span style={{ fontSize: 13, color: '#6B7684', lineHeight: 1.5, wordBreak: 'keep-all' }}>{desc}</span>}
                  </div>
                  <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{got != null ? <><b style={{ fontSize: 17 }}>{got}</b><span style={{ fontSize: 13, color: C.sub }}> / {a.w}</span></> : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
                  <span style={{ display: 'flex', justifyContent: 'center' }}><span style={{ ...gradeChip(a.grade), fontFamily: mono, fontSize: 13 }}>{a.grade || '—'}</span></span>
                  {/* 이 단계 교관 코멘트 (채점 화면의 단계 코멘트) — 줄 전체 폭 */}
                  {note && (
                    <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, fontSize: 14, lineHeight: 1.6, background: '#F7F8FA', border: '1px solid #E5E8EB', borderRadius: 10, padding: '8px 12px' }}>
                      <b style={{ flex: 'none', fontSize: 12, color: '#4E5968', paddingTop: 2 }}>교관 코멘트</b>
                      <span style={{ minWidth: 0, whiteSpace: 'pre-wrap', wordBreak: 'keep-all' }}>{note}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 치명적 오류 · 공통 지표 */}
      {(d.tags || d.common) && (
        <section style={card}>
          {d.tags && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={h2}>치명적 오류</h2>
              {d.tags.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{d.tags.map((x) => <span key={x} style={{ ...chip(C.redBg, C.red), border: '1px solid #BC1B2A', fontSize: 13 }}>{x}</span>)}</div>
              ) : <span style={{ fontSize: 13, color: C.greenD }}>치명적 오류 없음</span>}
            </div>
          )}
          {d.common && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={h2}>공통 지표</h2>{/* 「6종」 이라고 개수를 글자로 박아 두었었다 — 목록 (shared COMMON) 이 바뀌면 틀린다 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                {COMMON.map((n, i) => {
                  const x = Number(d.common[i]) || 0;
                  const [st, bg, fg, bd] = [['미평가', '#FFFFFF', C.sub, C.line], ['양호', '#E8F3FF', C.greenD, '#90C2FF'], ['보완', C.warnBg, '#C24700', '#FFBD51']][x] || ['미평가', '#FFFFFF', C.sub, C.line];
                  return (
                    <div key={n} style={{ height: 44, boxSizing: 'border-box', borderRadius: 10, border: `1px solid ${bd}`, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', fontSize: 13 }}>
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
      {/* 종합 코멘트가 비어도 단계 코멘트가 있으면 「코멘트 없음」 대신 「단계별 코멘트 참고」 · 영역별 등급을 공개하지 않았으면 단계 코멘트를 여기에 */}
      {d.comment != null && (d.comment.trim() || !(d.areaNotes || []).length || !d.areas) && (
        <section style={card}>
          <h2 style={h2}>교관 종합 코멘트</h2>
          {(d.comment.trim() || !(d.areaNotes || []).length) && <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap', background: '#F7F8FA', border: '1px solid #E5E8EB', borderRadius: 10, padding: '10px 14px' }}>{d.comment.trim() || '코멘트 없음'}</div>}
          {!d.areas && (d.areaNotes || []).map((x) => (
            <div key={x.name} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, lineHeight: 1.6 }}>
              <b style={{ fontSize: 13, color: '#4E5968' }}>{x.name}</b>
              <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'keep-all' }}>{x.note}</span>
            </div>
          ))}
        </section>
      )}

      {/* 내 답안 지도 + 교관 주석 */}
      <section style={card}>
        {/* 두 줄로 나눠 고정 (사용자 2026-11-17 「정렬이 안된다」 — 한 줄에 다 넣으면 좁은 칸에서 「단계별 답안 보기」 만 다음 줄로 떨어졌다):
            윗줄 = 제목 | 단계별 답안 보기 · 아랫줄 = 방책 고르기 (왼쪽) | 교관 주석 (오른쪽) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ ...h2, flex: 1, minWidth: 0, whiteSpace: 'nowrap' }}>내 답안 · 도/서식</h2>
          <button type="button" style={smallBtn(false)} onClick={() => nav(`/s/${id}/Main`)}>단계별 답안 보기</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span role="group" aria-label="방책" style={S2.segBox()}>{coas.map((k) => <button key={k} type="button" style={S2.seg(curCoa === k)} aria-pressed={curCoa === k} onClick={() => setCoa(k)}>방책 {k}{k === approved ? ' · 승인' : ''}</button>)}</span>
          <span style={{ flex: 1 }} />
          {d.annotations && <CheckBtn on={showAnn} onClick={() => setShowAnn(!showAnn)}>교관 주석</CheckBtn>}
        </div>
        {big && (
          // 크게 보기 (사용자 2026-11-16 「평가 결과에 내 답안 도식은 크게 보기 없어?」) — 같은 지도 · 같은 방책 · 교관 주석
          <BigView title="내 답안 · 도/서식" task={t} onClose={() => setBig(false)} tools={<>
            <span role="group" aria-label="방책" style={S2.segBox()}>{coas.map((k) => <button key={k} type="button" style={S2.seg(curCoa === k)} aria-pressed={curCoa === k} onClick={() => setCoa(k)}>방책 {k}{k === approved ? ' · 승인' : ''}</button>)}</span>
            {d.annotations && <CheckBtn on={showAnn} onClick={() => setShowAnn(!showAnn)}>교관 주석</CheckBtn>}
          </>}>
            <div className="pb-mini" style={{ position: 'absolute', inset: 0 }}>
              <Map task={t} data={data} extra={annGeo && showAnn ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: annGeo.shapes, layers: annGeo.layers }] : undefined} showIntel showSustain showC2 />
            </div>
          </BigView>
        )}
        {/* 읽기 전용 지도: 편집기 도구 줄 · 레일 없음 (pb-mini — styles.css) */}
        <div className="pb-mini" style={{ position: 'relative', height: 420, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}` }}>
          <Map task={t} data={data} extra={annGeo && showAnn ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: annGeo.shapes, layers: annGeo.layers }] : undefined} showIntel showSustain showC2 />
          <MapBigButton onClick={() => setBig(true)} />
        </div>
        {d.annotations && showAnn && (ann.pins.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {ann.pins.map((p) => (
              <div key={p.n} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 14 }}>
                <span style={{ ...chip('#194AA6', '#FFFFFF'), fontFamily: mono }}>핀 {p.n}</span>
                <span style={{ flex: 1 }}>{p.label || '내용 없음'}</span>
                <span style={{ fontSize: 12, color: C.sub }}>{p.where}</span>
              </div>
            ))}
          </div>
        ) : null)}
      </section>

    </Frame>
  );
}
