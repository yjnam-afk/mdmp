// 답안 고르기 (답안 평가 화면 위쪽 답안 이름을 누르면 — screens/Instructor.jsx)
//   사용자 2026-11-12 「학생 지정하는 방식이 너무 빡빡해 · 200명이면 어쩔겨?」 → 「저렇게 200개 보여줄려고?」:
//   목록을 펼치지 않는다. 채점은 대개 차례대로 → 「다음 미채점 · 다음 2차 필요 · 다음 채점 중」 단추 (숫자) /
//   특정 학생 → 찾기 (답안 코드 · 이름) — 찾은 것만 6줄까지 / 전체를 훑어보기는 「답안 채점」 화면 (표 · 상태 알약)
//   목록 데이터 = GET /tasks/:id/queue (답안 채점 화면과 같은 순서 · 같은 상태) · 블라인드면 이름 대신 답안 코드만
import { useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';
import { C, font, mono, S2 } from '../ui.jsx';

const ST = { '미채점': '#4E5968', '채점 중': S2.orange, '2차 필요': S2.red, '완료': S2.green };
const MAX = 6; // 찾은 것 — 가로 태블릿에서 창이 화면 밖으로 넘지 않게

export default function AnswerPicker({ taskId, curId, blind, onPick, onClose, onList }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const box = useRef(null);
  useEffect(() => { api.get(`/tasks/${taskId}/queue`).then((r) => setRows(r.rows || [])).catch(() => setRows([])); }, [taskId]);
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [onClose]);
  useEffect(() => { box.current?.focus(); }, []);
  const all = rows || [];
  const n = (k) => all.filter((r) => r.status === k).length;
  // 다음 ○○: 지금 답안 뒤에서 처음 만나는 것 (없으면 앞에서부터)
  const i0 = all.findIndex((r) => r.id === curId);
  const after = [...all.slice(i0 + 1), ...all.slice(0, Math.max(0, i0))];
  const next = (k) => after.find((r) => r.status === k);
  const qq = q.trim().toLowerCase();
  const found = qq ? all.filter((r) => `${r.code} ${blind ? '' : r.student?.name || ''}`.toLowerCase().includes(qq)) : [];
  const jump = (k, label) => { const r = next(k); const c = n(k); if (!c) return null;
    return <button key={k} type="button" disabled={!r} onClick={() => r && onPick(r.id)} style={(k === '미채점' ? S2.tint : S2.soft)({ height: 44, fontSize: 15, padding: '0 14px', flex: 1, minWidth: 0 })}>{label} <span style={{ fontWeight: 500, opacity: 0.7 }}>{c}</span>{r ? ` · ${r.code} ›` : ''}</button>; };
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.35)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 72 }}>
      <div role="dialog" aria-label="답안 고르기" onClick={(e) => e.stopPropagation()} style={{ width: 'min(560px, calc(100vw - 32px))', background: '#FFFFFF', borderRadius: 16, boxShadow: '0 16px 40px rgba(0,0,0,.18)', padding: 18, display: 'flex', flexDirection: 'column', gap: 12, fontFamily: font, color: S2.ink }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 18, flex: 1 }}>답안 고르기</b>
          <span style={{ fontSize: 13, color: S2.sub }}>채점 마침 <b style={{ color: S2.ink }}>{n('완료')}</b> / {all.length}</span>
        </div>
        {/* 차례대로 채점 — 남은 것이 있는 상태만 */}
        {rows && (n('미채점') + n('2차 필요') + n('채점 중') > 0
          ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{jump('미채점', '다음 미채점')}{jump('2차 필요', '다음 2차 필요')}{jump('채점 중', '다음 채점 중')}</div>
          : <span style={{ fontSize: 14, color: S2.green, fontWeight: 600 }}>모든 답안 채점을 마쳤습니다</span>)}
        {/* 특정 학생 — 찾기 (찾은 것만, 6줄까지) */}
        <input ref={box} aria-label="답안 찾기" placeholder={blind ? '답안 코드로 찾기 (예: 015)' : '답안 코드 · 이름으로 찾기'} value={q} onChange={(e) => setQ(e.target.value)}
          style={{ height: 44, padding: '0 14px', boxSizing: 'border-box', borderRadius: 12, border: `1px solid ${C.input}`, fontSize: 16, fontFamily: font, color: S2.ink }} />
        {qq && <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
          {found.slice(0, MAX).map((r, i) => (
            <button key={r.id} type="button" onClick={() => onPick(r.id)} className="hdr-item"
              style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px 48px', alignItems: 'center', gap: 10, minHeight: 46, padding: '0 14px', border: 'none', borderTop: i ? `1px solid ${C.line}` : 'none', background: r.id === curId ? '#E8F3FF' : '#FFFFFF', cursor: 'pointer', textAlign: 'left', fontFamily: font, color: S2.ink }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                <b style={{ fontFamily: mono, fontSize: 15 }}>{r.code}</b>
                {!blind && r.student?.name && <span style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.student.name}</span>}
                {r.id === curId && <span style={{ fontSize: 12, color: S2.blue, fontWeight: 700 }}>지금</span>}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: ST[r.status] || S2.sub }}>{r.status}</span>
              <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'right' }}>{r.score ?? <span style={{ color: '#B0B8C1' }}>—</span>}</span>
            </button>
          ))}
          {!found.length && <div style={{ padding: '14px', color: S2.sub, fontSize: 14 }}>찾는 답안이 없습니다</div>}
          {found.length > MAX && <div style={{ padding: '10px 14px', color: S2.sub, fontSize: 13, borderTop: `1px solid ${C.line}` }}>{found.length - MAX}건 더 있습니다 — 조금 더 입력하세요</div>}
        </div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: S2.sub }}>
          <span style={{ flex: 1 }}>전체를 상태별로 훑어보려면 답안 채점 화면</span>
          <button type="button" onClick={onList} style={S2.soft({ height: 36, fontSize: 14, padding: '0 12px' })}>답안 채점 화면 ›</button>
          <button type="button" onClick={onClose} style={S2.soft({ height: 36, fontSize: 14, padding: '0 12px' })}>닫기</button>
        </div>
      </div>
    </div>
  );
}
