import { useEffect, useState } from 'react';
import { api } from '../../data/api.js';

// 대상 학생 — task.targets: [] = 전체 학생 · ids = 그 학생만. 전체일 때는 명단을 펼치지 않는다 (40장 체크 카드는 군더더기 — 2026-10-28).
// 사용자 2026-11-12 「학생 지정은 여전히 ui가 이상한데」 → 「학생 지정에서 스크롤이 너무 짧은데」 (기본 정보 카드 남는 자리에 3줄만 보였다):
//   · 고르는 방식 = 한 덩어리 전환 단추 (작전 유형과 같은 모양): 전체 학생 n명 | 학생 지정
//   · 학생 지정 = 카드에는 요약 한 줄 (선택 n명 · 이름 몇 · 「학생 고르기」) · 고르기는 큰 창 (찾기 · 선택 n / 전체 · 모두 선택 · 해제 →
//     네모 체크 목록 → 완료) — 창은 「학생 고르기」 단추로만 연다
// 반 지정 (사용자 2026-11-19 「어드민에서 반 이름을 설정 · 학생들 반을 넣어주고 · 반 담당 교관」): task.targetClasses = 반 id — 그 반 학생 모두
//   (나중에 반에 들어온 학생도). 반이 하나도 없으면 「반 지정」 칸을 보이지 않는다. 내 담당 반이 앞에 · 「담당」 표시
const FONT = 'inherit';
export function Targets({ task, students, editable, edit }) {
  const ids = task.targets || [], cids = task.targetClasses || [];
  const [mode, setMode] = useState(cids.length ? 'cls' : ids.length ? 'pick' : 'all');
  const pick = mode === 'pick';
  const [classes, setClasses] = useState([]);
  useEffect(() => { api.get('/classes').then((r) => setClasses([...r].sort((a, b) => Number(b.mine) - Number(a.mine)))).catch(() => setClasses([])); }, []);
  const [cf, setCf] = useState(''); // 학생 고르기 창의 반 거르기
  const [only, setOnly] = useState(false); // 학생 고르기 창: 선택한 학생만 보기
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  // 전체로 바꾸면 명단은 비우되 (서버: [] = 전체) 기억해 두었다가 학생 지정으로 돌아오면 되살린다 — 이 단말에 과제별로
  //   (사용자 2026-11-12 「왜 다시 학생 지정으로 오면 리셋되는 거야」)
  const KEPT = `mdmp.targets.kept.${task.id}`;
  const keep = (list) => { try { localStorage.setItem(KEPT, JSON.stringify(list)); } catch { /* storage blocked */ } };
  const kept = () => { try { const v = JSON.parse(localStorage.getItem(KEPT) || '[]'); return Array.isArray(v) ? v.filter((id) => students.some((x) => x.id === id)) : []; } catch { return []; } };
  const on = new Set(ids);
  const toggle = (id) => edit({ targets: on.has(id) ? ids.filter((x) => x !== id) : [...ids, id] }, true);
  const needle = q.trim().toLowerCase();
  const shown = students.filter((x) => (!needle || `${x.name} ${x.serial || ''}`.toLowerCase().includes(needle)) && (!cf || String(x.classId ?? '') === cf || (cf === 'none' && x.classId == null)));
  const con = new Set(cids);
  const toggleCls = (id) => edit({ targetClasses: con.has(id) ? cids.filter((x) => x !== id) : [...cids, id] }, true);
  const nCls = classes.filter((c) => con.has(c.id)).reduce((n, c) => n + c.students, 0);
  const names = students.filter((x) => on.has(x.id)).map((x) => x.name);
  useEffect(() => { if (!open) return undefined; const esc = (e) => { if (e.key === 'Escape') setOpen(false); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [open]);
  const seg = (sel) => ({ flex: 1, height: 40, border: 'none', borderRadius: 9, fontSize: 15, fontWeight: sel ? 700 : 500, fontFamily: FONT, cursor: editable ? 'pointer' : 'default',
    background: sel ? '#FFFFFF' : 'transparent', color: sel ? '#191F28' : '#6B7684', boxShadow: sel ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }); // 고른 칸 흰색 (화면 검수 2026-11-18)
  const small = { height: 36, padding: '0 12px', border: 'none', borderRadius: 8, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div role="group" aria-label="대상 학생" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 12, background: '#F2F4F6', maxWidth: 420 }}>
        <button type="button" disabled={!editable} aria-pressed={mode === 'all'} onClick={() => { setMode('all'); if (ids.length) keep(ids); if (ids.length || cids.length) edit({ targets: [], targetClasses: [] }, true); }} style={seg(mode === 'all')}>전체 학생 {students.length}명</button>
        {classes.length > 0 && <button type="button" disabled={!editable} aria-pressed={mode === 'cls'} onClick={() => { setMode('cls'); if (ids.length) { keep(ids); edit({ targets: [] }, true); } }} style={seg(mode === 'cls')}>반 지정</button>}
        <button type="button" disabled={!editable} aria-pressed={pick} onClick={() => { setMode('pick'); const k = !ids.length ? kept() : []; edit({ ...(k.length ? { targets: k } : {}), ...(cids.length ? { targetClasses: [] } : {}) }, true); }} style={seg(pick)}>학생 지정</button>{/* 창은 「학생 고르기」 로만 (사용자 2026-11-12 「학생 지정 누르면 무조건 팝업이 뜨네?」) */}
      </div>
      {mode === 'cls' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div role="group" aria-label="대상 반" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {classes.map((c) => { const sel = con.has(c.id); return (
              <button key={c.id} type="button" role="checkbox" aria-checked={sel} disabled={!editable} onClick={() => toggleCls(c.id)}
                style={{ height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${sel ? '#3182F6' : '#D1D6DB'}`, background: sel ? '#E8F3FF' : '#FFFFFF', color: '#191F28', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: sel ? 700 : 500, fontFamily: FONT, cursor: editable ? 'pointer' : 'default' }}>
                <span aria-hidden="true" style={{ width: 18, height: 18, boxSizing: 'border-box', borderRadius: 5, border: `2px solid ${sel ? '#3182F6' : '#B0B8C1'}`, background: sel ? '#3182F6' : '#FFFFFF', color: '#FFFFFF', fontSize: 12, lineHeight: '14px', textAlign: 'center' }}>{sel ? '✓' : ''}</span>
                {c.name}<span style={{ fontSize: 13, color: '#8B95A1', fontWeight: 500 }}>{c.students}명</span>{c.mine && <span style={{ fontSize: 12, padding: '1px 6px', borderRadius: 6, background: '#F2F4F6', color: '#4E5968', fontWeight: 600 }}>담당</span>}
              </button>); })}
          </div>
          <span style={{ fontSize: 14, color: '#4E5968' }}>{cids.length ? <>선택 <b style={{ color: '#1B64DA' }}>{cids.length}</b>개 반 · 학생 {nCls}명 (나중에 반에 들어온 학생도 포함)</> : '반을 고르지 않으면 전체 학생에게 공개'}</span>
        </div>
      )}
      {pick && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '6px 6px 6px 14px', border: '1px solid #E5E8EB', borderRadius: 12, background: '#FFFFFF' }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: '#4E5968', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {ids.length
              ? <>선택 <b style={{ color: '#1B64DA' }}>{ids.length}</b>명 · <span style={{ color: '#191F28' }}>{names.slice(0, 6).join(', ')}{names.length > 6 ? ` 외 ${names.length - 6}명` : ''}</span></>
              : '선택 없음, 전체 학생에게 공개'}
          </span>
          {editable && <button type="button" onClick={() => setOpen(true)} style={{ ...small, background: '#E8F3FF', color: '#1B64DA' }}>학생 고르기</button>}
        </div>
      )}
      {/* 학생 고르기 = 표 (한 줄에 한 명 — 사용자 2026-11-19 「리스트 형태로 해 · 1000명 되면 어쩔겨」): 찾기 · 반 거르기 · 보기 (전체 | 선택한 학생) ·
          머리 칸 확인란 = 지금 보이는 (거른) 학생 모두 선택 · 해제 · 줄 누르기 = 고르기 · 머리줄 고정, 본문만 스크롤 */}
      {open && (() => {
        const list = only ? shown.filter((x) => on.has(x.id)) : shown;
        const allOn = list.length > 0 && list.every((x) => on.has(x.id)), some = list.some((x) => on.has(x.id));
        const pickAll = () => { const ids2 = new Set(list.map((x) => x.id)); edit({ targets: allOn ? ids.filter((x) => !ids2.has(x)) : [...new Set([...ids, ...list.map((x) => x.id)])] }, true); };
        const COLS = classes.length ? '52px 140px minmax(0, 1fr) 160px' : '52px 160px minmax(0, 1fr)';
        const box = (sel, mixed) => (
          <span aria-hidden="true" style={{ flex: 'none', width: 20, height: 20, boxSizing: 'border-box', borderRadius: 5, border: `2px solid ${sel || mixed ? '#3182F6' : '#B0B8C1'}`, background: sel || mixed ? '#3182F6' : '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            {sel ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
              : mixed ? <span style={{ width: 10, height: 2.5, borderRadius: 2, background: '#FFFFFF' }} /> : null}
          </span>
        );
        const seg2 = (sel) => ({ height: 34, padding: '0 12px', border: 'none', borderRadius: 8, background: sel ? '#FFFFFF' : 'transparent', boxShadow: sel ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: sel ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: sel ? 700 : 500, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap' });
        return (
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div role="dialog" aria-label="학생 고르기" onClick={(e) => e.stopPropagation()}
              style={{ width: 'min(860px, 100%)', height: 'min(760px, 100%)', display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 16, overflow: 'hidden', boxShadow: '0 16px 40px rgba(0,0,0,.2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 18px 10px' }}>
                <b style={{ fontSize: 18, flex: 1 }}>학생 고르기</b>
                <span style={{ fontSize: 14, color: '#4E5968', whiteSpace: 'nowrap' }}>선택 <b style={{ color: ids.length ? '#1B64DA' : '#191F28' }}>{ids.length}</b> / {students.length}명</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 18px 12px', flexWrap: 'wrap', borderBottom: '1px solid #E5E8EB' }}>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 · 아이디 찾기" aria-label="학생 찾기" autoFocus
                  style={{ flex: '1 1 200px', minWidth: 0, maxWidth: 280, height: 40, boxSizing: 'border-box', padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', fontSize: 15, fontFamily: FONT }} />
                {classes.length > 0 && (
                  <select value={cf} onChange={(e) => setCf(e.target.value)} aria-label="반으로 거르기" style={{ height: 40, padding: '0 8px', borderRadius: 10, border: '1px solid #D1D6DB', fontSize: 14, fontFamily: FONT, background: '#FFFFFF' }}>
                    <option value="">모든 반</option>{classes.map((c) => <option key={c.id} value={String(c.id)}>{c.name}{c.mine ? ' (담당)' : ''}</option>)}<option value="none">반 없음</option>
                  </select>
                )}
                <span role="group" aria-label="보기" style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 10, background: '#F2F4F6' }}>
                  <button type="button" aria-pressed={!only} onClick={() => setOnly(false)} style={seg2(!only)}>전체</button>
                  <button type="button" aria-pressed={only} onClick={() => setOnly(true)} style={seg2(only)}>선택한 학생 {ids.length}</button>
                </span>
                <span style={{ flex: 1 }} />
                {ids.length > 0 && <button type="button" onClick={() => edit({ targets: [] }, true)} style={small}>선택 모두 해제</button>}
              </div>
              <div role="table" aria-label="학생 명단" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                <div role="row" style={{ position: 'sticky', top: 0, zIndex: 1, display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', height: 44, padding: '0 18px 0 6px', background: '#FAFBFC', borderBottom: '1px solid #E5E8EB', fontSize: 12, fontWeight: 600, color: '#6B7684' }}>
                  <button type="button" role="checkbox" aria-checked={allOn ? true : some ? 'mixed' : false} aria-label="보이는 학생 모두 선택" disabled={!list.length} onClick={pickAll}
                    style={{ width: 44, height: 44, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: list.length ? 'pointer' : 'default' }}>{box(allOn, !allOn && some)}</button>
                  <span>아이디</span><span>이름</span>{classes.length > 0 && <span>반</span>}
                </div>
                {list.map((x) => {
                  const sel = on.has(x.id);
                  return (
                    <div key={x.id} role="row" aria-selected={sel} onClick={() => toggle(x.id)}
                      style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', minHeight: 44, padding: '0 18px 0 6px', borderBottom: '1px solid #F2F4F6', background: sel ? '#F2F8FF' : '#FFFFFF', cursor: 'pointer', fontSize: 15, color: '#191F28' }}>
                      <span role="checkbox" aria-checked={sel} aria-label={`${x.name} 고르기`} style={{ width: 44, display: 'flex', justifyContent: 'center' }}>{box(sel, false)}</span>
                      <span style={{ color: '#4E5968', fontVariantNumeric: 'tabular-nums' }}>{x.serial}</span>
                      <span style={{ fontWeight: sel ? 700 : 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
                      {classes.length > 0 && <span style={{ color: x.className ? '#333D4B' : '#B0B8C1', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.className || '—'}</span>}
                    </div>
                  );
                })}
                {!list.length && <div style={{ padding: 20, fontSize: 14, color: '#4E5968' }}>{only ? '선택한 학생 없음' : '조건에 맞는 학생 없음'}</div>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', borderTop: '1px solid #E5E8EB' }}>
                <span style={{ flex: 1, fontSize: 14, color: '#4E5968' }}>{needle || cf || only ? <>조건에 맞는 <b style={{ color: '#191F28' }}>{list.length}</b>명</> : <>전체 <b style={{ color: '#191F28' }}>{list.length}</b>명</>}</span>
                <button type="button" onClick={() => setOpen(false)} style={{ height: 44, padding: '0 22px', border: 'none', borderRadius: 10, background: '#3182F6', color: '#FFFFFF', fontSize: 15, fontWeight: 700, fontFamily: FONT, cursor: 'pointer' }}>완료</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
