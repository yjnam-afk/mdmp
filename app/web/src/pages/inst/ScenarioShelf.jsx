// 시나리오 보관함 (과제 출제 › 문제지): the 상급부대 계획 · 명령 already used in tasks (GET /scenarios) — full-screen sheet,
// 공격 · 방어 filter, 가져오기 → POST /tasks/:id/hq/from/:src (order · 투명도 · 학생 공개 choice) and closes.
import { useEffect, useState } from 'react';
import { api } from '../../data/api.js';
import { C, font, mono, btn, smallBtn, Notice, FrameTitle, Loading } from '../ui.jsx';

const TYPE = { atk: ['공격', '#F2F4F6', '#A51926'], def: ['방어', '#F2F4F6', '#194AA6'] }; // 회색 바탕 (pages/ui TYPE 과 같게)

export default function ScenarioShelf({ task, onTask, onClose }) {
  const [list, setList] = useState(null);
  const [f, setF] = useState('전체');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(0);
  useEffect(() => { api.get('/scenarios').then(setList).catch((e) => setErr(e.message)); }, []);
  const take = async (s) => {
    setBusy(s.from); setErr('');
    try { onTask(await api.post(`/tasks/${task.id}/hq/from/${s.from}`)); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(0); }
  };
  const shown = (list || []).filter((s) => f === '전체' || TYPE[s.type][0] === f);
  return (
    <div role="dialog" aria-label="시나리오 보관함" style={{ position: 'fixed', inset: 0, zIndex: 60, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', color: '#191F28' }}>
        <FrameTitle title="시나리오 보관함" />
        {/* 하나 고르기 = 회색 묶음 (단추 규칙 ①) */}
        <span role="group" aria-label="과제 종류" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6', flex: 'none' }}>
          {['전체', '공격', '방어'].map((x) => <button key={x} type="button" onClick={() => setF(x)} aria-pressed={f === x} style={{ height: 38, padding: '0 16px', border: 'none', borderRadius: 8, background: f === x ? '#FFFFFF' : 'transparent', boxShadow: f === x ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: f === x ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: f === x ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer' }}>{x}</button>)}
        </span>
        <button onClick={onClose} aria-label="닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
        </button>
      </header>
      <main style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 10, alignContent: 'start' }}>
        {err && <div style={{ gridColumn: '1 / -1' }}><Notice kind="error">{err}</Notice></div>}
        {!list && !err && <Loading />}
        {list && !shown.length && <span style={{ color: C.sub }}>없음</span>}
        {shown.map((s) => {
          const mine = s.usedBy.some((u) => u.id === task.id);
          const [tn, tb, tf] = TYPE[s.type];
          return (
            <section key={s.from} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: tb, color: tf }}>{tn}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.hqOrderNo || s.name}</span>
              </div>
              {s.scenario && <span style={{ fontSize: 13 }}>{s.scenario}</span>}
              <span style={{ fontSize: 12, color: C.sub }}>{[s.unit, s.area].filter(Boolean).join(' · ')}</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {s.sheets.map((n) => <span key={n} style={{ ...smallBtn(false), height: 'auto', padding: '2px 8px', fontSize: 12 }}>{n}</span>)}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <span style={{ flex: 1, fontSize: 12, color: C.sub }}>쓴 과제 {s.usedBy.length}개{s.usedBy.length ? ` · 최근 ${[...s.usedBy].sort((x, y) => y.id - x.id)[0].code}` : ''}</span>
                <button style={{ ...btn(!mine), height: 44 }} disabled={mine || !!busy} onClick={() => take(s)}>{mine ? '이 과제' : busy === s.from ? '가져오는 중…' : '가져오기'}</button>
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
