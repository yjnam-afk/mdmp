import { useEffect, useState } from 'react';

// 대상 학생 — task.targets: [] = 전체 학생 · ids = 그 학생만. 전체일 때는 명단을 펼치지 않는다 (40장 체크 카드는 군더더기 — 2026-10-28).
// 사용자 2026-11-12 「학생 지정은 여전히 ui가 이상한데」 → 「학생 지정에서 스크롤이 너무 짧은데」 (기본 정보 카드 남는 자리에 3줄만 보였다):
//   · 고르는 방식 = 한 덩어리 전환 단추 (작전 유형과 같은 모양): 전체 학생 n명 | 학생 지정
//   · 학생 지정 = 카드에는 요약 한 줄 (선택 n명 · 이름 몇 · 「학생 고르기」) · 고르기는 큰 창 (찾기 · 선택 n / 전체 · 모두 선택 · 해제 →
//     네모 체크 목록 → 완료) — 창은 「학생 고르기」 단추로만 연다
const FONT = 'inherit';
export function Targets({ task, students, editable, edit }) {
  const ids = task.targets || [];
  const [pick, setPick] = useState(ids.length > 0);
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
  const shown = needle ? students.filter((x) => `${x.name} ${x.serial || ''}`.toLowerCase().includes(needle)) : students;
  const names = students.filter((x) => on.has(x.id)).map((x) => x.name);
  useEffect(() => { if (!open) return undefined; const esc = (e) => { if (e.key === 'Escape') setOpen(false); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [open]);
  const seg = (sel) => ({ flex: 1, height: 40, border: 'none', borderRadius: 9, fontSize: 15, fontWeight: sel ? 700 : 500, fontFamily: FONT, cursor: editable ? 'pointer' : 'default',
    background: sel ? '#191F28' : 'transparent', color: sel ? '#FFFFFF' : '#4E5968' });
  const small = { height: 36, padding: '0 12px', border: 'none', borderRadius: 8, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div role="group" aria-label="대상 학생" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 12, background: '#F2F4F6', maxWidth: 420 }}>
        <button type="button" disabled={!editable} aria-pressed={!pick} onClick={() => { setPick(false); if (ids.length) { keep(ids); edit({ targets: [] }, true); } }} style={seg(!pick)}>전체 학생 · {students.length}명</button>
        <button type="button" disabled={!editable} aria-pressed={pick} onClick={() => { setPick(true); const k = !ids.length ? kept() : []; if (k.length) edit({ targets: k }, true); }} style={seg(pick)}>학생 지정</button>{/* 창은 「학생 고르기」 로만 (사용자 2026-11-12 「학생 지정 누르면 무조건 팝업이 뜨네?」) */}
      </div>
      {pick && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '6px 6px 6px 14px', border: '1px solid #E5E8EB', borderRadius: 12, background: '#FFFFFF' }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: '#4E5968', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {ids.length
              ? <>선택 <b style={{ color: '#1B64DA' }}>{ids.length}</b>명 · <span style={{ color: '#191F28' }}>{names.slice(0, 6).join(', ')}{names.length > 6 ? ` 외 ${names.length - 6}명` : ''}</span></>
              : '아직 고른 학생이 없습니다 — 고르지 않으면 전체 학생에게 공개됩니다'}
          </span>
          {editable && <button type="button" onClick={() => setOpen(true)} style={{ ...small, background: '#E8F3FF', color: '#1B64DA' }}>학생 고르기</button>}
        </div>
      )}
      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div role="dialog" aria-label="학생 고르기" onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(860px, 100%)', height: 'min(720px, 100%)', display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 16, overflow: 'hidden', boxShadow: '0 16px 40px rgba(0,0,0,.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', borderBottom: '1px solid #E5E8EB' }}>
              <b style={{ fontSize: 18, flex: 'none', marginRight: 6 }}>학생 고르기</b>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 · 아이디 찾기" aria-label="학생 찾기" autoFocus
                style={{ flex: 1, minWidth: 0, maxWidth: 280, height: 38, boxSizing: 'border-box', padding: '0 12px', borderRadius: 10, border: '1px solid #D1D6DB', fontSize: 15, fontFamily: FONT }} />
              <span style={{ flex: 1 }} />
              <span style={{ fontSize: 14, color: '#4E5968', whiteSpace: 'nowrap' }}>선택 <b style={{ color: ids.length ? '#1B64DA' : '#191F28' }}>{ids.length}</b> / {students.length}명</span>
              <button type="button" onClick={() => edit({ targets: students.map((x) => x.id) }, true)} style={small}>모두 선택</button>
              <button type="button" onClick={() => edit({ targets: [] }, true)} style={small}>모두 해제</button>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 8, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 2, alignContent: 'start' }}>
              {shown.map((x) => {
                const sel = on.has(x.id);
                return (
                  <button key={x.id} type="button" role="checkbox" aria-checked={sel} onClick={() => toggle(x.id)}
                    style={{ height: 44, padding: '0 12px', borderRadius: 8, border: 'none', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', fontFamily: FONT,
                      background: sel ? '#E8F3FF' : 'transparent', color: '#191F28' }}>
                    <span aria-hidden="true" style={{ flex: 'none', width: 20, height: 20, boxSizing: 'border-box', borderRadius: 5, border: `2px solid ${sel ? '#3182F6' : '#B0B8C1'}`, background: sel ? '#3182F6' : '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                      {sel && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
                    </span>
                    <span style={{ fontSize: 15, fontWeight: sel ? 700 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
                    <span style={{ fontSize: 13, color: '#8B95A1', whiteSpace: 'nowrap' }}>{x.serial}</span>
                  </button>
                );
              })}
              {!shown.length && <span style={{ gridColumn: '1 / -1', padding: 16, fontSize: 14, color: '#4E5968' }}>찾는 학생이 없습니다</span>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderTop: '1px solid #E5E8EB' }}>
              <span style={{ flex: 1, fontSize: 13, color: '#6B7684' }}>{ids.length ? '고른 학생에게만 공개됩니다' : '고르지 않으면 전체 학생에게 공개됩니다'}</span>
              <button type="button" onClick={() => setOpen(false)} style={{ height: 44, padding: '0 22px', border: 'none', borderRadius: 10, background: '#3182F6', color: '#FFFFFF', fontSize: 15, fontWeight: 700, fontFamily: FONT, cursor: 'pointer' }}>완료</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
