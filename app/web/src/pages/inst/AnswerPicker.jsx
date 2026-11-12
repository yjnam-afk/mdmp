// 답안 고르기 (답안 평가 화면 위쪽 답안 이름을 누르면 — screens/Instructor.jsx)
//   사용자 2026-11-12 「답안 채점 시 학생 지정하는 방식이 너무 빡빡해 · 200명이면 어쩔겨?」 — ‹ › 로 하나씩만 넘겼다:
//   오른쪽 서랍 = 「다음 미채점 답안」 · 찾기 (답안 코드 · 이름) · 상태 알약 (숫자) · 목록 (지금 답안 표시) → 누르면 그 답안으로
//   목록 = GET /tasks/:id/queue (답안 목록과 같은 순서 · 같은 상태) · 블라인드면 이름 대신 답안 코드만
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../data/api.js';
import { C, font, mono, S2 } from '../ui.jsx';

const ST = { '미채점': '#4E5968', '채점 중': S2.orange, '2차 필요': S2.red, '완료': S2.green };
const FIL = ['미채점', '채점 중', '2차 필요', '완료'];

export default function AnswerPicker({ taskId, curId, blind, onPick, onClose }) {
  const [rows, setRows] = useState(null);
  const [f, setF] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { api.get(`/tasks/${taskId}/queue`).then((r) => setRows(r.rows || [])).catch(() => setRows([])); }, [taskId]);
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [onClose]);
  const all = rows || [];
  const qq = q.trim().toLowerCase();
  const list = useMemo(() => all.filter((r) => (!f || r.status === f) && (!qq || `${r.code} ${blind ? '' : r.student?.name || ''}`.toLowerCase().includes(qq))), [all, f, qq, blind]);
  // 다음 미채점: 지금 답안 뒤에서 처음 만나는 미채점 (없으면 앞에서)
  const i0 = all.findIndex((r) => r.id === curId);
  const nextOpen = [...all.slice(i0 + 1), ...all.slice(0, Math.max(0, i0))].find((r) => r.status === '미채점');
  const pill = (on) => S2.pill(on, { height: 36, padding: '0 12px', fontSize: 14 });
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', justifyContent: 'flex-end' }}>
      <div role="dialog" aria-label="답안 고르기" onClick={(e) => e.stopPropagation()} style={{ width: 'min(460px, 100vw)', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', fontFamily: font, color: S2.ink, boxShadow: '-12px 0 32px rgba(0,0,0,.12)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px 10px' }}>
          <b style={{ flex: 1, fontSize: 18 }}>답안 고르기 <span style={{ fontWeight: 500, color: S2.sub, fontSize: 15 }}>{all.length}건</span></b>
          <button type="button" onClick={onClose} aria-label="닫기" style={{ ...S2.soft({ height: 40, padding: '0 14px' }) }}>닫기</button>
        </div>
        <div style={{ padding: '0 16px 10px', display: 'flex', flexDirection: 'column', gap: 10, borderBottom: `1px solid ${C.line}` }}>
          <button type="button" disabled={!nextOpen} onClick={() => nextOpen && onPick(nextOpen.id)} style={S2.tint({ height: 44, fontSize: 15, opacity: nextOpen ? 1 : 0.5 })}>{nextOpen ? `다음 미채점 답안 · ${nextOpen.code} ›` : '미채점 답안 없음'}</button>
          <input aria-label="답안 찾기" placeholder={blind ? '답안 코드 찾기' : '답안 코드 · 이름 찾기'} value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 40, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 15, fontFamily: font, color: S2.ink }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" aria-pressed={!f} style={pill(!f)} onClick={() => setF('')}>전체<span style={{ opacity: 0.55, fontWeight: 500 }}>{all.length}</span></button>
            {FIL.map((k) => { const n = all.filter((r) => r.status === k).length; return n ? <button key={k} type="button" aria-pressed={f === k} style={pill(f === k)} onClick={() => setF(f === k ? '' : k)}>{k}<span style={{ opacity: 0.55, fontWeight: 500 }}>{n}</span></button> : null; })}
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {rows === null && <div style={{ padding: 24, color: S2.sub }}>불러오는 중…</div>}
          {list.map((r) => {
            const on = r.id === curId;
            return (
              <button key={r.id} type="button" onClick={() => onPick(r.id)} className="hdr-item"
                style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px 56px', alignItems: 'center', gap: 10, minHeight: 52, padding: '0 16px', border: 'none', borderBottom: `1px solid ${C.line}`, borderLeft: `4px solid ${on ? S2.blue : 'transparent'}`, background: on ? '#E8F3FF' : '#FFFFFF', cursor: 'pointer', textAlign: 'left', fontFamily: font, color: S2.ink }}>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                  <b style={{ fontFamily: mono, fontSize: 15 }}>{r.code}</b>
                  {!blind && r.student?.name && <span style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.student.name}</span>}
                  {on && <span style={{ fontSize: 12, color: S2.blue, fontWeight: 700 }}>지금</span>}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: ST[r.status] || S2.sub }}>{r.status}</span>
                <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r.score != null ? r.score : <span style={{ color: '#B0B8C1' }}>—</span>}</span>
              </button>
            );
          })}
          {rows && !list.length && <div style={{ padding: 24, color: S2.sub, textAlign: 'center' }}>조건에 맞는 답안이 없습니다</div>}
        </div>
      </div>
    </div>
  );
}
