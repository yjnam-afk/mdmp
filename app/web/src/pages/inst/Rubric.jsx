// 루브릭 매트릭스 (교관 2026-11-01 「루브릭은 매트릭스처럼 · 따로 열고 수정하고 닫아야 · 설정에서」):
//   RubricMatrix — 읽기 전용 표: 줄 = 평가 영역 (이름 · 가중치 · 설명), 칸 = 등급 수준 (A · B · C · D·F — shared LEVELS) + 치명적 오류
//                  + AI 비교 항목 가중치 (읽기 · 「항목 보기」 로 펼침 — 전에는 고치기 창에서만 보였다: 사용자 2026-11-11 「의도적인거야?」)
//   RubricViewer — 읽기 전용 창 (답안 목록 「루브릭 보기」 — 채점 중에는 고치지 않는다)
//   RubricEditor — 따로 여는 편집 창 (전체 화면): 같은 표를 칸마다 고치고 · 치명적 오류 · AI 비교 항목 가중치 → 「저장」 / 「취소」 로 닫기
//   RubricsPanel — 교관 메인 › 설정 › 루브릭 (/i/settings/rubrics): 공격 · 방어 템플릿 목록 · 보기 · 고치기 · 복사 · 이름 · 삭제
// 과제 출제 › 채점 기준 은 과제 루브릭을 표로 보여 주고 「다른 루브릭 고르기」 (템플릿 → 과제에 복사) · 「이 과제만 고치기」 (편집 창).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RUBRIC_DEFAULT, LEVELS, COMMON, weightItems, itemWeight, ITEM_WEIGHT_DEFAULT } from '../../../../shared/mdmp.js';
import { api } from '../../data/api.js';
import { C, font, mono, btn, smallBtn, chip, Notice, Loading, TYPE, FrameTitle } from '../ui.jsx';

const cell = { padding: '8px 10px', borderTop: `1px solid ${C.line}`, fontSize: 13, lineHeight: 1.45, minWidth: 0, wordBreak: 'keep-all', overflowWrap: 'anywhere' };
const LV_BG = { A: '#E8F3FF', B: '#F9FAFB', C: '#FFF3E0', D: '#F2F4F6' };
const LV_DOT = { A: '#3182F6', B: '#03B26C', C: '#F08C00', D: '#E5484D' };
// 등급 표 (네모 글자) — 줄 맨 앞 · 머리 줄 범례가 같은 모양
const Grade = ({ k }) => <span aria-label={`${k} 등급`} style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#FFFFFF', background: LV_DOT[k], position: 'relative', top: 1 }}>{k}</span>;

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
        <div role="row" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '10px 16px', background: '#F7F8FA', borderBottom: `1px solid ${C.line}`, fontSize: 13, color: C.sub }}>
          <b role="columnheader" style={{ color: C.ink }}>평가 영역 {areas.length}개 · 비중 합계 <span style={{ color: sum === 100 ? C.ink : C.red }}>{sum}%</span></b>
          <span style={{ flex: 1 }} />
          {LEVELS.map(([k, g, n]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Grade k={k} />{n} <span style={{ color: '#8B95A1' }}>{g}</span></span>)}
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
      {/* 치명적 오류 · 공통 지표 · AI 비교 항목 가중치: 칩 · 덧말이 흩어져 복잡했다 (사용자 2026-11-12) → 표 아래 같은 테두리의 세 줄 (이름 | 내용 | 설명) */}
      <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', background: '#FFFFFF', fontSize: 14 }}>
        {[
          ['치명적 오류', (rubric?.fatal || []).length ? rubric.fatal.join(' · ') : '없음', '하나라도 붙으면 최고 B-', C.red],
          // 공통 지표 — 원본 답안 평가 화면의 「공통 지표」 (답안마다 양호 / 보완)
          ['공통 지표', COMMON.join(' · '), '가중치 없음 · 판정 참고', C.ink],
          ['AI 비교 가중치', `핵심(3) ${n(3)}개 · 2점 ${n(2)}개 · 1점 ${n(1)}개${n(0) ? ` · 제외 ${n(0)}개` : ''}`, changed ? `기본값에서 ${changed}개 바꿈` : '기본값', C.ink]
        ].map(([name, body, note, col], i) => (
          <div key={name} style={{ display: 'grid', gridTemplateColumns: '130px 1fr auto', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
            <b style={{ color: C.ink }}>{name}</b>
            <span style={{ color: col, lineHeight: 1.5 }}>{body}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub, whiteSpace: 'nowrap' }}>{note}
              {i === 2 && <button type="button" aria-expanded={iw} onClick={() => setIw(!iw)} style={{ ...smallBtn(iw), height: 32 }}>{iw ? '접기' : '항목 보기'}</button>}</span>
          </div>
        ))}
        {iw && <div style={{ padding: '0 14px 8px', fontSize: 13 }}>{AREA_NAMES.map((an, tab) => {
          const L = items.filter((x) => x.tab === tab);
          if (!L.length) return null;
          return (
            <div key={an} style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', padding: '6px 0', borderTop: `1px solid ${C.line}` }}>
              <span style={{ width: 110, flex: 'none', fontSize: 12, fontWeight: 700, color: '#2272EB' }}>{an}</span>
              <span style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
                {L.map((x) => { const v = wOf(x); return <span key={x.base} style={{ color: v ? C.ink : '#B0B8C1', fontWeight: v >= 3 ? 700 : 400 }}>{x.label} <span style={{ fontFamily: mono, color: v >= 3 ? '#2272EB' : C.sub }}>{v}</span></span>; })}
              </span>
            </div>
          );
        })}</div>}
      </div>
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
        <button type="button" onClick={onClose} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button>
      </header>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 24px' }}>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: C.sub }}>채점 중에는 루브릭을 고치지 않습니다 — 고치면 이미 채점한 답안의 총점이 바뀝니다. 고칠 때는 과제 출제 › 채점 기준에서 합니다.</p>
        <RubricMatrix rubric={rubric} type={type} />
      </div>
    </div>,
    document.body
  );
}

// ── 편집 창 (전체 화면 · 저장 / 취소)
const AREA_NAMES = ['1 계획·명령수령', '2 임무분석', '3 방책수립', '4 방책분석', '5~6 비교·승인', '7 명령완성'];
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
  const setIw = (b, v) => { const o = { ...(d.itemW || {}) }; if (v === (ITEM_WEIGHT_DEFAULT[b] ?? 1)) delete o[b]; else o[b] = v; setD({ ...d, itemW: o }); };
  const save = async () => {
    if (nameField && !name.trim()) return setErr('루브릭 이름을 입력하세요');
    if (d.areas.some((a) => !String(a.name || '').trim())) return setErr('평가 영역 이름을 모두 입력하세요');
    if (sum !== 100) return setErr(`가중치 합계가 ${sum}입니다 — 100으로 맞추세요`);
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
        <span style={{ fontFamily: mono, fontWeight: 700, color: sum === 100 ? '#C9E2FF' : '#FEAFB4' }}>합계 {sum} / 100</span>
        <button type="button" onClick={() => !busy && onClose()} aria-label="취소 · 닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: font, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </header>
      {/* main 이 아닌 div — 화면 CSS 의 「.screen main」 (가로 두 단 · 격자) 규칙을 받지 않게 */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {nameField && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 }}>루브릭 이름
            <input aria-label="루브릭 이름" value={name} onChange={(e) => setName(e.target.value)} style={{ ...inp, flex: 1, maxWidth: 480 }} />
          </label>
        )}
        <div className="rb-grid" style={{ flex: 'none', display: 'grid', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden', background: '#FFFFFF' }}>
          <div style={{ ...cell, borderTop: 'none', background: C.dark, color: '#E5E8EB', fontWeight: 700 }}>평가 영역 · 가중치 · 설명</div>
          {LEVELS.map(([k, g, n]) => <div key={k} style={{ ...cell, borderTop: 'none', background: C.dark, color: '#E5E8EB', fontWeight: 700 }}>{k} · {n} <span style={{ fontWeight: 500, fontSize: 12, color: '#B0B8C1' }}>({g})</span></div>)}
          {d.areas.map((a, i) => [
            <div key={`a${i}`} style={{ ...cell, background: '#F9FAFB', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <input aria-label={`영역 ${i + 1} 이름`} value={a.name} onChange={(e) => setArea(i, { name: e.target.value })} style={{ ...inp, flex: '1 1 120px', minWidth: 0, fontWeight: 700 }} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: C.sub, flex: 'none' }}>
                  <input aria-label={`영역 ${i + 1} 가중치`} inputMode="numeric" value={Number.isInteger(a.w) ? String(a.w) : ''} onChange={(e) => { const t = e.target.value.replace(/[^0-9]/g, ''); setArea(i, { w: t === '' ? null : Math.min(100, Number(t)) }); }}
                    style={{ ...inp, width: 56, textAlign: 'right', fontFamily: mono, fontWeight: 700 }} />%
                </label>
              </div>
              <textarea aria-label={`영역 ${i + 1} 설명`} placeholder="무엇을 보는지" value={a.desc || ''} onChange={(e) => setArea(i, { desc: e.target.value })} style={{ ...ta, minHeight: 60 }} />
            </div>,
            ...LEVELS.map(([k, g]) => (
              <div key={`${i}${k}`} style={{ ...cell, background: LV_BG[k] }}>
                <textarea aria-label={`${a.name || AREA_NAMES[i]} ${k} 수준`} placeholder={`${g} 수준 — 어떤 답안인지`} value={a.levels?.[k] || ''} onChange={(e) => setLevel(i, k, e.target.value)} style={ta} />
              </div>
            ))
          ])}
        </div>
        <section style={{ flex: 'none', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <b style={{ fontSize: 14 }}>치명적 오류 <span style={{ fontWeight: 400, fontSize: 12, color: C.red }}>· 붙으면 최고 B- · 12개까지</span></b>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {d.fatal.map((t) => (
              <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 2, height: 44, padding: '0 4px 0 12px', borderRadius: 999, background: C.redBg, color: C.red, fontSize: 13, fontWeight: 600 }}>
                {t}<button type="button" aria-label={`${t} 삭제`} onClick={() => setD({ ...d, fatal: d.fatal.filter((x) => x !== t) })} style={{ width: 36, height: 36, borderRadius: 999, border: 'none', background: 'transparent', color: C.red, fontSize: 18, cursor: 'pointer' }}>×</button>
              </span>
            ))}
            {!d.fatal.length && <span style={{ fontSize: 13, color: C.sub }}>없음</span>}
          </div>
          <div style={{ display: 'flex', gap: 6, maxWidth: 560 }}>
            <input aria-label="새 치명적 오류" placeholder="치명적 오류 이름" value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }} style={{ ...inp, flex: 1 }} />
            <button type="button" onClick={addTag} style={smallBtn(false)}>추가</button>
          </div>
        </section>
        <section style={{ flex: 'none', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 14 }}>AI 비교 항목 가중치</b>
            <span style={{ flex: 1, minWidth: 200, fontSize: 12, color: C.sub }}>영역 등급 = 항목 판정 (일치 1 · 부분 0.5 · 누락 · 상이 0) × 가중치 · 0 = 등급에 넣지 않음{Object.keys(d.itemW || {}).length ? ` · 기본값에서 ${Object.keys(d.itemW).length}개 바꿈` : ''}</span>
            <button type="button" aria-expanded={iwOpen} onClick={() => setIwOpen(!iwOpen)} style={smallBtn(iwOpen)}>{iwOpen ? '접기' : '항목 보기'}</button>
          </div>
          {iwOpen && AREA_NAMES.map((an, tab) => (
            <div key={an} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#2272EB', padding: '6px 0 2px', borderTop: tab ? `1px solid ${C.line}` : 'none' }}>{an}</div>
              <div className="iw-grid">
                {list.filter((x) => x.tab === tab).map((x) => {
                  const v = itemWeight(d, x.base);
                  return (
                    <div key={x.base} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: v ? C.ink : '#8B95A1', fontWeight: v >= 3 ? 700 : 400 }}>{x.label}</span>
                      {[0, 1, 2, 3].map((n) => <button key={n} type="button" aria-label={`${x.label} 가중치 ${n}`} aria-pressed={v === n} onClick={() => setIw(x.base, n)}
                        style={{ width: 44, height: 40, borderRadius: 10, fontSize: 14, fontWeight: v === n ? 700 : 500, fontFamily: font, cursor: 'pointer', border: `1px solid ${v === n ? C.green : C.input}`, background: v === n ? C.green : '#FFFFFF', color: v === n ? '#FFFFFF' : C.ink }}>{n}</button>)}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>
      <footer style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 20px', background: '#FFFFFF', borderTop: `1px solid ${C.line}` }}>
        <button type="button" onClick={() => { if (window.confirm('기본 루브릭 내용으로 채울까요? (저장해야 반영됩니다)')) setD({ ...JSON.parse(JSON.stringify(base)), from: d.from }); }} style={btn(false)}>기본값으로</button>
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
    if (!cur || !window.confirm(`「${cur.name}」 루브릭을 지울까요? (이미 이 루브릭을 쓴 과제는 그대로입니다)`)) return;
    try { await api.delete(`/rubrics/${cur.id}`); setSel(null); setMsg('지웠습니다'); load(); } catch (e) { setErr(e.message); }
  };
  return (
    <>
      <section style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {['atk', 'def'].map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => { setType(t); setSel(null); }} style={smallBtn(type === t)}>{TYPE[t][0]}</button>)}
          <span style={{ width: 1, height: 28, background: C.line, margin: '0 4px' }} />
          {mine.map((r) => <button key={r.id} type="button" aria-pressed={cur?.id === r.id} onClick={() => setSel(r.id)} style={smallBtn(cur?.id === r.id)}>{r.name}</button>)}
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
            setEdit(null); setErr(''); setMsg('저장했습니다 · 이미 만든 과제의 루브릭은 바뀌지 않습니다 (과제 출제 › 채점 기준에서 다시 고르기)'); await load(); setSel(r.id);
          }} />
      )}
    </>
  );
}
