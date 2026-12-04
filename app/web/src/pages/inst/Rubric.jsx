// 루브릭 매트릭스 (교관 2026-11-01 「루브릭은 매트릭스처럼 · 따로 열고 수정하고 닫아야 · 설정에서」):
//   RubricMatrix — 읽기 전용 표: 줄 = 평가 영역 (이름 · 가중치 · 설명), 칸 = 등급 수준 (A · B · C · D·F — shared LEVELS) + 치명적 오류
//                  + AI 비교 항목 가중치 (읽기 · 「항목 보기」 로 펼침 — 전에는 고치기 창에서만 보였다: 사용자 2026-11-11 「의도적인거야?」)
//   RubricViewer — 읽기 전용 창 (답안 목록 「루브릭 보기」 — 채점 중에는 고치지 않는다)
//   RubricEditor — 따로 여는 편집 창 (전체 화면): 같은 표를 칸마다 고치고 · 치명적 오류 · AI 비교 항목 가중치 → 「저장」 / 「취소」 로 닫기
//   RubricsPanel — 교관 메인 › 설정 › 루브릭 (/i/settings/rubrics): 공격 · 방어 템플릿 목록 · 보기 · 고치기 · 복사 · 이름 · 삭제
// 과제 출제 › 채점 기준 은 과제 루브릭을 표로 보여 주고 「다른 루브릭 고르기」 (템플릿 → 과제에 복사) · 「이 과제만 고치기」 (편집 창).
import { ask } from '../Dialog.jsx';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RUBRIC_DEFAULT, LEVELS, COMMON, weightItems, itemWeight, ITEM_WEIGHT_DEFAULT, verdictScoring, rubricScore, SCORE_CAPS } from '../../../../shared/mdmp.js';
import { api } from '../../data/api.js';
import { C, font, btn, smallBtn, Notice, Loading, TYPE, FrameTitle, S2 } from '../ui.jsx';

const LV_DOT = { A: '#3182F6', B: '#03B26C', C: '#F08C00', D: '#E5484D' };
// 루브릭 아래 카드 (치명적 오류 · 공통 지표 · AI 비교 가중치) · 이름표
export const ExtraCard = ({ title, note, tone, action, children }) => (
  <section style={{ minWidth: 0, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <b style={{ fontSize: 15, color: tone || C.ink }}>{title}</b>
        <span style={{ fontSize: 12, color: C.sub, lineHeight: 1.4 }}>{note}</span>
      </span>
      {action}
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{children}</div>
  </section>
);
export const TAG = {
  fatal: { background: '#FFEEEE', color: '#8A1420', border: '1px solid #FBD0D3' },
  w3: { background: '#191F28', color: '#FFFFFF', border: '1px solid #191F28', fontWeight: 700 },
  w2: { background: '#FFFFFF', color: '#191F28', border: '1px solid #4E5968', fontWeight: 600 },
  w1: { background: '#F2F4F6', color: '#4E5968', border: '1px solid #F2F4F6' },
  w0: { background: '#FFFFFF', color: '#B0B8C1', border: '1px dashed #D1D6DB', textDecoration: 'line-through' }
};
// 이름표 기본 모양 — 출제 점검 (instAuthor/PubChecks) 도 같은 것
export const TAG_BASE = { display: 'inline-flex', alignItems: 'center', minHeight: 28, padding: '3px 10px', boxSizing: 'border-box', borderRadius: 6, fontSize: 13, lineHeight: 1.35 };
export const Tag = ({ kind, children }) => <span style={{ ...TAG_BASE, background: '#F2F4F6', color: '#333D4B', border: '1px solid #F2F4F6', ...(TAG[kind] || {}) }}>{children}</span>;
// 등급 표 (네모 글자) — 줄 맨 앞 · 머리 줄 범례가 같은 모양
const Grade = ({ k }) => <span aria-label={`${k} 등급`} style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#FFFFFF', background: LV_DOT[k], position: 'relative', top: 1 }}> {/* 등급 수준 색 (2026-11-18 회색으로 바꿨다가 되살림 — 수준을 색으로 바로 읽는다) */}{k}</span>;

// 머리 줄 등급 범례 (보기 · 고치기 같은 것) · AI 비교 가중치 이름 (0 제외 ~ 3 핵심)
const GradeLegend = () => LEVELS.map(([k, g, n]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}><Grade k={k} />{n} <span style={{ color: '#8B95A1' }}>{g}</span></span>);
const W_NAME = ['제외', '보통', '중요', '핵심'];
const W_DESC = [3, 2, 1, 0].map((v) => [v, W_NAME[v]]), W_ASC = [0, 1, 2, 3].map((v) => [v, W_NAME[v]]);
// AI 등급 환산 (사용자 2026-12-04 「이것도 채점 기준에 적어야 해? 그럼 적도록 하면 안되나?」): 판정 → 점수 · 핵심 항목 상한 — 배포한 과제는 굳힌 값 (verdictScoring 이 pub.score 를 먼저 읽는다)
const ScoreTags = ({ rubric }) => { const s = verdictScoring(rubric), p = Math.round((s.v['부분 충족'] || 0) * 100); return <><Tag>충족 100점</Tag><Tag>부분 충족 {p}점</Tag><Tag>미흡 · 누락 0점</Tag><Tag>{s.coreCap ? `핵심 항목 미흡 · 누락 → 영역 최고 ${s.coreCap}` : '핵심 항목 상한 없음'}</Tag></>; };

// ── 읽기 전용 표
export function RubricMatrix({ rubric, type }) {
  const areas = rubric?.areas || [];
  const [iw, setIw] = useState(false);
  const items = weightItems(type === 'def');
  const wOf = (x) => itemWeight(rubric, x.base);
  const n = (v) => items.filter((x) => wOf(x) === v).length;
  const changed = Object.keys(rubric?.itemW || {}).length;
  const sum = areas.reduce((x, a) => x + (Number(a.w) || 0), 0);
  // 보기 (사용자 2026-11-13 「루브릭 화면이 눈에 잘 안 들어오고」): 다섯 칸 매트릭스는 칸이 좁아 문장이 6~7줄로 접혔다 →
  //   영역마다 한 덩어리: 왼쪽 = 번호 · 영역 이름 · 비중 (막대) · 무엇을 보는지 / 오른쪽 = 등급 넷을 한 줄씩 (등급 표 · 기준 문장을 넓게)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div role="table" aria-label="루브릭" style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', background: '#FFFFFF' }}>
        <div role="row" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, rowGap: 6, padding: '10px 16px', background: '#F7F8FA', borderBottom: `1px solid ${C.line}`, fontSize: 13, color: C.sub }}>{/* 좁으면 범례가 다음 줄로 (세로에서 「D · F」 가 한 글자씩 쌓였다 — 2026-11-18) */}
          <b role="columnheader" style={{ color: C.ink, whiteSpace: 'nowrap' }}>평가 영역 {areas.length}개 · 비중 합계 <span style={{ color: sum === 100 ? C.ink : C.red }}>{sum}%</span></b>
          <span style={{ flex: 1 }} />
          <GradeLegend />
        </div>
        {areas.map((a, i) => (
          <div role="row" key={i} className="rb-area" style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 240px) minmax(0, 1fr)', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
            <div role="rowheader" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6, background: '#FBFBFC', borderRight: `1px solid ${C.line}` }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <b style={{ fontSize: 16, color: C.ink, flex: 1, minWidth: 0 }}>{a.name}</b>
                <b style={{ fontSize: 16, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>{a.w}%</b>
              </span>
              <span aria-hidden="true" style={{ height: 4, borderRadius: 2, background: '#E5E8EB', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${Math.min(100, (Number(a.w) || 0) * 2.5)}%`, background: '#4E5968' }} /></span>
              {a.desc && <span style={{ fontSize: 13, color: '#6B7684', lineHeight: 1.5 }}>{a.desc}</span>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {LEVELS.map(([k], li) => (
                <div role="cell" key={k} style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '9px 16px', borderTop: li ? `1px solid #F2F4F6` : 'none', fontSize: 14, lineHeight: 1.6 }}>
                  <Grade k={k} />
                  <span style={{ flex: 1, minWidth: 0, color: a.levels?.[k] ? '#333D4B' : '#B0B8C1', whiteSpace: 'pre-wrap', wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{a.levels?.[k] || '—'}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {/* 치명적 오류 · 공통 지표 · AI 비교 가중치 (사용자 2026-11-13 「눈에 안 들어와」 — 한 줄에 「·」 로 이은 글이었다): 카드 셋 (가로 나란히 · 세로 위아래)
           — 카드 = 제목 · 한 줄 설명 / 항목은 하나씩 떨어진 이름표. AI 가중치는 점수별 개수 넷 · 「항목 보기」 는 영역마다 이름표 (진할수록 무겁다) */}
      <div className="rb-extra" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <ExtraCard title="치명적 오류" note="해당하면 최고 B-" tone={C.red}>
          {(rubric?.fatal || []).length ? rubric.fatal.map((f) => <Tag key={f} kind="fatal">{f}</Tag>) : <span style={{ color: C.sub }}>없음</span>}
        </ExtraCard>
        {/* 공통 지표 — 원본 답안 평가 화면의 「공통 지표」 (답안마다 양호 / 보완) */}
        <ExtraCard title="공통 지표" note="점수 미반영, 답안마다 양호 / 보완">
          {COMMON.map((x) => <Tag key={x}>{x}</Tag>)}
        </ExtraCard>
        <ExtraCard title="AI 등급 환산" note="항목 판정을 영역 등급으로 바꿀 때의 점수">
          <ScoreTags rubric={rubric} />
        </ExtraCard>
        {/* 무엇인지 카드에서 바로 읽히게 (사용자 2026-11-16 「가려놓으니 뭔지 몰겠네」): 제목 · 한 줄 설명을 풀어 쓴다 — 숫자 넷만 보여서는 뜻을 알 수 없었다 */}
        <ExtraCard title="AI 평가 항목의 무게" note={`무거울수록 AI 등급 제안에 크게 반영${changed ? ` · ${changed}개 바꿈` : ''}`}
          action={<button type="button" aria-expanded={iw} onClick={() => setIw(!iw)} style={{ ...smallBtn(iw), height: 32 }}>{iw ? '접기' : '항목 보기'}</button>}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, width: '100%' }}>
            {W_DESC.map(([v, nm]) => (
              <div key={v} style={{ padding: '8px 6px', borderRadius: 8, background: '#F7F8FA', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <b style={{ fontSize: 20, color: v ? C.ink : '#8B95A1', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{n(v)}</b>
                <span style={{ fontSize: 12, color: C.sub }}>{nm} {v ? `×${v}` : ''}</span>
              </div>
            ))}
          </div>
        </ExtraCard>
      </div>
      {iw && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, background: '#FFFFFF', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: '10px 16px', background: '#F7F8FA', borderBottom: `1px solid ${C.line}`, fontSize: 12, color: C.sub }}>
            <b style={{ fontSize: 13, color: C.ink }}>AI 평가 항목</b>
            {[3, 2, 1, 0].map((v) => <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Tag kind={'w' + v}>{W_NAME[v]}</Tag>{v ? `×${v}` : '등급에 안 넣음'}</span>)}
          </div>
          {AREA_NAMES.map((an, tab) => {
            const L = items.filter((x) => x.tab === tab).sort((a, b) => wOf(b) - wOf(a));
            if (!L.length) return null;
            return (
              <div key={an} style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: 12, padding: '10px 16px', borderTop: tab ? `1px solid #F2F4F6` : 'none', alignItems: 'start' }}>
                <b style={{ fontSize: 13, color: C.ink, paddingTop: 5 }}>{an}</b>
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{L.map((x) => <Tag key={x.base} kind={'w' + wOf(x)}>{x.label}</Tag>)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── 읽기 전용 창 (답안 목록 「루브릭 보기」): 채점 중 루브릭을 고치면 이미 채점한 총점이 바뀐다 — 고치기는 출제 › 채점 기준 · 설정 › 루브릭
export function RubricViewer({ title, sub, rubric, type, onClose }) {
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: 'calc(100dvh / var(--z, 1))', zIndex: 90, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', flex: 'none', height: 64, boxSizing: 'border-box', background: '#FFFFFF', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px' }}>
        {/* 제목 한 줄 · 설명은 오른쪽 회색 (사용자 2026-11-12 「탑바 … 일관성있게」 — 작은 윗줄 + 제목 두 줄이었다) */}
        <FrameTitle title={title} sub={sub} />
        <button aria-label="닫기" type="button" onClick={onClose} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button>
      </header>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 24px' }}>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: C.sub }}>읽기 전용, 고치기는 과제 출제 › 채점 기준</p>
        <RubricMatrix rubric={rubric} type={type} />
      </div>
    </div>,
    document.body
  );
}

// ── 편집 창 (전체 화면 · 저장 / 취소)
const AREA_NAMES = ['1 계획·명령수령', '2 임무분석', '3 방책수립', '4 방책분석', '5 방책비교', '6 방책승인', '7 명령완성'];
export function RubricEditor({ title, sub, rubric, type, onSave, onClose, nameField }) {
  const base = RUBRIC_DEFAULT[type] || RUBRIC_DEFAULT.atk;
  const [d, setD] = useState(() => JSON.parse(JSON.stringify(rubric || base)));
  const [name, setName] = useState(nameField?.value || '');
  const [newTag, setNewTag] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [iwOpen, setIwOpen] = useState(false);
  const sum = d.areas.reduce((x, a) => x + (Number.isInteger(a.w) ? a.w : 0), 0);
  const setArea = (i, patch) => setD({ ...d, areas: d.areas.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const setLevel = (i, k, v) => setArea(i, { levels: { ...(d.areas[i].levels || {}), [k]: v } });
  const addTag = () => { const t = newTag.trim(); if (!t) return; if (!d.fatal.includes(t)) setD({ ...d, fatal: [...d.fatal, t].slice(0, 12) }); setNewTag(''); };
  const sc = rubricScore(d), setSc = (patch) => setD({ ...d, score: { ...sc, ...patch } });
  const setIw = (b, v) => { const o = { ...(d.itemW || {}) }; if (v === (ITEM_WEIGHT_DEFAULT[b] ?? 1)) delete o[b]; else o[b] = v; setD({ ...d, itemW: o }); };
  const save = async () => {
    if (nameField && !name.trim()) return setErr('루브릭 이름을 입력하세요');
    if (d.areas.some((a) => !String(a.name || '').trim())) return setErr('평가 영역 이름을 모두 입력하세요');
    if (sum !== 100) return setErr(`비중 합계가 ${sum}입니다. 100으로 맞추세요.`);
    setBusy(true); setErr('');
    try { await onSave(d, name.trim()); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const ta = { boxSizing: 'border-box', width: '100%', minHeight: 84, height: '100%', padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 13, lineHeight: 1.45, fontFamily: font, color: C.ink, resize: 'vertical', background: '#FFFFFF' };
  const inp = { boxSizing: 'border-box', height: 44, padding: '0 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, fontFamily: font, color: C.ink, background: '#FFFFFF' };
  const list = weightItems(type === 'def');
  // body 로 (portal) — 부른 화면의 겹침 순서 · 「.screen main」 규칙에 갇히지 않게
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: 'calc(100dvh / var(--z, 1))', zIndex: 90, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', flex: 'none', height: 64, boxSizing: 'border-box', background: '#FFFFFF', color: '#191F28', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px' }}>
        {/* 제목 한 줄 · 설명은 오른쪽 회색 (사용자 2026-11-12 「탑바 … 일관성있게」 — 작은 윗줄 + 제목 두 줄이었다) */}
        <FrameTitle title={title} sub={sub} />
        <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: sum === 100 ? '#191F28' : '#BC1B2A' }}>비중 합계 {sum} / 100</span>
        <button type="button" onClick={() => !busy && onClose()} aria-label="취소 · 닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: font, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </header>
      {/* main 이 아닌 div — 화면 CSS 의 「.screen main」 (가로 두 단 · 격자) 규칙을 받지 않게 */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {nameField && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 }}>루브릭 이름
            <input aria-label="루브릭 이름" value={name} onChange={(e) => setName(e.target.value)} style={{ ...inp, flex: 1, maxWidth: 480 }} />
          </label>
        )}
        {/* 고치기 (사용자 2026-11-13 「루브릭 수정 화면은 그대로네」): 보기와 같은 모양 — 영역마다 왼쪽 이름 · 비중 · 설명 / 오른쪽 등급 넷 (등급 표 + 글칸 한 줄씩, 글만큼 늘어남)
             · 칸마다 파랑 · 주황 바탕은 없앰 */}
        <div style={{ flex: 'none', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', background: '#FFFFFF' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: '10px 16px', background: '#F7F8FA', borderBottom: `1px solid ${C.line}`, fontSize: 13, color: C.sub }}>
            <b style={{ color: C.ink }}>평가 영역 {d.areas.length}개 · 비중 합계 <span style={{ color: sum === 100 ? C.ink : C.red }}>{sum}%</span>{sum !== 100 && <span style={{ color: C.red, fontWeight: 500 }}> → 100% 로 맞추세요</span>}</b>
            <span style={{ flex: 1 }} />
            <GradeLegend />
          </div>
          {d.areas.map((a, i) => (
            <div key={i} className="rb-area" style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 260px) minmax(0, 1fr)', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
              <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8, background: '#FBFBFC', borderRight: `1px solid ${C.line}` }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input aria-label={`영역 ${i + 1} 이름`} value={a.name} onChange={(e) => setArea(i, { name: e.target.value })} style={{ ...inp, flex: 1, minWidth: 0, fontWeight: 700, fontSize: 15 }} />
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 600, color: C.ink, flex: 'none' }}>
                    <input aria-label={`영역 ${i + 1} 비중`} inputMode="numeric" value={Number.isInteger(a.w) ? String(a.w) : ''} onChange={(e) => { const t = e.target.value.replace(/[^0-9]/g, ''); setArea(i, { w: t === '' ? null : Math.min(100, Number(t)) }); }}
                      style={{ ...inp, width: 54, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} />%
                  </label>
                </div>
                <textarea aria-label={`영역 ${i + 1} 설명`} placeholder="무엇을 보는지" maxLength={300} value={a.desc || ''} onChange={(e) => setArea(i, { desc: e.target.value })} style={{ ...ta, minHeight: 60, color: '#4E5968' }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', padding: '6px 0' }}>
                {LEVELS.map(([k, g]) => (
                  <label key={k} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '5px 14px' }}>
                    <span style={{ paddingTop: 9 }}><Grade k={k} /></span>
                    <textarea aria-label={`${a.name || AREA_NAMES[i]} ${k} 수준`} placeholder={`${g} 답안`} rows={Math.max(1, String(a.levels?.[k] || '').split(/\n/).length)} maxLength={400} value={a.levels?.[k] || ''} onChange={(e) => setLevel(i, k, e.target.value)}
                      style={{ ...ta, minHeight: 40, height: 'auto', fontSize: 14, lineHeight: 1.5, resize: 'vertical', fieldSizing: 'content', overflow: 'auto' }} />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="rb-extra" style={{ flex: 'none', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', gap: 10, alignItems: 'start' }}>
          <ExtraCard title="치명적 오류" note="하나라도 해당하면 최고 B-, 12개까지" tone={C.red}>
            {d.fatal.map((t) => (
              <span key={t} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '0 2px 0 10px', borderRadius: 6, fontSize: 13, ...TAG.fatal }}>
                {t}<button type="button" aria-label={`${t} 삭제`} onClick={() => setD({ ...d, fatal: d.fatal.filter((x) => x !== t) })} style={{ width: 32, height: 32, border: 'none', background: 'transparent', color: C.red, fontSize: 17, cursor: 'pointer' }}>×</button>
              </span>
            ))}
            {!d.fatal.length && <span style={{ fontSize: 13, color: C.sub }}>없음</span>}
            <div style={{ display: 'flex', gap: 6, width: '100%' }}>
              <input aria-label="새 치명적 오류" placeholder="새 치명적 오류" value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }} style={{ ...inp, flex: 1, minWidth: 0 }} />
              <button type="button" onClick={addTag} style={smallBtn(false)}>추가</button>
            </div>
          </ExtraCard>
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <ExtraCard title="AI 평가 가중치" note={Object.keys(d.itemW || {}).length ? `기본값에서 ${Object.keys(d.itemW).length}개 바꿈` : '기본값'}
            action={<button type="button" aria-expanded={iwOpen} onClick={() => setIwOpen(!iwOpen)} style={{ ...smallBtn(iwOpen), height: 32 }}>{iwOpen ? '접기' : '고치기'}</button>}>
            {!iwOpen && W_DESC.map(([v, nm]) => <Tag key={v} kind={'w' + v}>{nm} {list.filter((x) => itemWeight(d, x.base) === v).length}</Tag>)}
            {iwOpen && AREA_NAMES.map((an, tab) => (
              <div key={an} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2, borderTop: tab ? `1px solid #F2F4F6` : 'none', paddingTop: tab ? 6 : 0 }}>
                <b style={{ fontSize: 13, color: C.ink, padding: '2px 0' }}>{an}</b>
                <div className="iw-grid">
                  {list.filter((x) => x.tab === tab).map((x) => {
                    const v = itemWeight(d, x.base);
                    return (
                      <div key={x.base} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
                        <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: v ? C.ink : '#B0B8C1', fontWeight: v >= 3 ? 700 : 400, textDecoration: v ? 'none' : 'line-through' }}>{x.label}</span>
                        {/* 무게 고르기: 한 덩어리 분절 단추 (제외 · 보통 · 중요 · 핵심) */}
                        <span role="group" aria-label={`${x.label} 가중치`} style={{ display: 'inline-flex', flex: 'none', padding: 2, borderRadius: 8, background: '#F2F4F6' }}>
                          {W_ASC.map(([n, nm]) => <button key={n} type="button" aria-pressed={v === n} onClick={() => setIw(x.base, n)}
                            style={{ minWidth: 44, height: 36, padding: '0 8px', borderRadius: 6, border: 'none', fontSize: 13, fontWeight: v === n ? 700 : 500, fontFamily: font, cursor: 'pointer', background: v === n ? (n ? '#191F28' : '#FFFFFF') : 'transparent', color: v === n ? (n ? '#FFFFFF' : C.ink) : '#6B7684', boxShadow: v === n && !n ? '0 1px 2px rgba(0,0,0,.12)' : 'none' }}>{nm}</button>)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </ExtraCard>
          <ExtraCard title="AI 등급 환산" note="충족 100점 · 미흡 · 누락 0점 · 배포하면 이 값으로 굳습니다">
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, minHeight: 44 }}>
                <span style={{ flex: 1, minWidth: 0 }}>부분 충족 점수</span>
                <input aria-label="부분 충족 점수" inputMode="numeric" value={String(sc.partial)} onChange={(e) => { const t = e.target.value.replace(/[^0-9]/g, ''); setSc({ partial: t === '' ? 0 : Math.min(100, Number(t)) }); }}
                  style={{ ...inp, width: 64, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} />점
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, minHeight: 44, flexWrap: 'wrap' }}>
                <span style={{ flex: 1, minWidth: 160 }}>핵심 항목이 미흡 · 누락이면 영역 최고</span>
                <span role="group" aria-label="핵심 항목 상한" style={{ display: 'inline-flex', flex: 'none', padding: 2, borderRadius: 8, background: '#F2F4F6' }}>
                  {SCORE_CAPS.map((k) => <button key={k || 'none'} type="button" aria-pressed={sc.coreCap === k} onClick={() => setSc({ coreCap: k })}
                    style={{ minWidth: 44, height: 36, padding: '0 8px', borderRadius: 6, border: 'none', fontSize: 13, fontWeight: sc.coreCap === k ? 700 : 500, fontFamily: font, cursor: 'pointer', background: sc.coreCap === k ? '#191F28' : 'transparent', color: sc.coreCap === k ? '#FFFFFF' : '#6B7684' }}>{k || '없음'}</button>)}
                </span>
              </div>
            </div>
          </ExtraCard>
          </div>
        </div>
      </div>
      <footer style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 20px', background: '#FFFFFF', borderTop: `1px solid ${C.line}` }}>
        <button type="button" onClick={async () => { if (await ask('기본 루브릭 내용으로 채울까요?', { ok: '채우기' })) setD({ ...JSON.parse(JSON.stringify(base)), from: d.from }); }} style={btn(false)}>기본값으로</button>
        {err ? <span role="alert" style={{ flex: 1, fontSize: 13, color: C.red }}>{err}</span> : <span style={{ flex: 1 }} />}
        <button type="button" onClick={onClose} disabled={busy} style={btn(false)}>취소</button>
        <button type="button" onClick={save} disabled={busy} style={btn(true, { opacity: busy ? 0.6 : 1 })}>{busy ? '저장 중…' : '저장'}</button>
      </footer>
    </div>,
    document.body
  );
}

// ── 루브릭 관리 (교관 메인 › 설정 › 루브릭 — pages/inst/Settings)
export function RubricsPanel() {
  const [list, setList] = useState(null);
  const [type, setType] = useState('atk');
  const [sel, setSel] = useState(null);
  const [edit, setEdit] = useState(null); // { mode: 'edit' | 'new', tpl }
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api.get('/rubrics').then((l) => { setList(l); return l; }).catch((e) => { setErr(e.message); setList([]); return []; });
  useEffect(() => { load(); }, []);
  const mine = (list || []).filter((r) => r.type === type);
  const cur = mine.find((r) => r.id === sel) || mine[0];
  const del = async () => {
    if (!cur || !(await ask(`「${cur.name}」 루브릭을 지울까요?`, { ok: '삭제', danger: true }))) return;
    try { await api.delete(`/rubrics/${cur.id}`); setSel(null); setMsg('삭제됨'); load(); } catch (e) { setErr(e.message); }
  };
  return (
    <>
      <section style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* 하나 고르기 둘 (유형 · 루브릭) = 회색 묶음 · 고른 칸 흰색 (파랑 테두리 단추였다 — 화면 검수 2026-11-18) */}
          <span role="group" aria-label="작전 유형" style={S2.segBox()}>{['atk', 'def'].map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => { setType(t); setSel(null); }} style={S2.seg(type === t)}>{TYPE[t][0]}</button>)}</span>
          <span style={{ width: 1, height: 28, background: C.line, margin: '0 4px' }} />
          <span role="group" aria-label="루브릭" style={S2.segBox()}>{mine.map((r) => <button key={r.id} type="button" aria-pressed={cur?.id === r.id} onClick={() => setSel(r.id)} style={S2.seg(cur?.id === r.id)}>{r.name}</button>)}</span>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={() => setEdit({ mode: 'new', tpl: cur })} style={btn(false)}>{cur ? '복사해서 새 루브릭' : '새 루브릭'}</button>
          {cur && <button type="button" onClick={() => setEdit({ mode: 'edit', tpl: cur })} style={btn(true)}>고치기</button>}
        </div>
        {err && <Notice kind="error">{err}</Notice>}
        {msg && !err && <Notice>{msg}</Notice>}
        {list === null ? <Loading /> : cur ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <b style={{ fontSize: 17, flex: 1 }}>{cur.name}</b>
              <span style={{ fontSize: 12, color: C.sub }}>{mine.indexOf(cur) === 0 ? '새 과제의 기본 루브릭 · ' : ''}고친 시각 {cur.updatedAt?.slice(0, 16).replace('T', ' ')}</span>
              {mine.length > 1 && <button type="button" onClick={del} style={smallBtn(false)}>지우기</button>}
            </div>
            <RubricMatrix rubric={cur.rubric} type={type} />
          </>
        ) : <span style={{ color: C.sub }}>루브릭 없음</span>}
      </section>
      {edit && (
        <RubricEditor type={type} title={edit.mode === 'new' ? '새 루브릭' : `루브릭 고치기 · ${edit.tpl.name}`} sub={`루브릭 관리 · ${TYPE[type][0]}`}
          rubric={edit.tpl?.rubric} nameField={{ value: edit.mode === 'new' ? `${edit.tpl ? edit.tpl.name + ' 사본' : '새 루브릭'}` : edit.tpl.name }}
          onClose={() => setEdit(null)}
          onSave={async (rubric, name) => {
            const r = edit.mode === 'new' ? await api.post('/rubrics', { type, name, rubric }) : await api.put(`/rubrics/${edit.tpl.id}`, { name, rubric });
            setEdit(null); setErr(''); setMsg('저장됨, 이미 만든 과제에는 반영 안 됨'); await load(); setSel(r.id);
          }} />
      )}
    </>
  );
}
