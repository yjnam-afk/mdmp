import { useState } from 'react';

// 대상 학생 — task.targets: [] = 전체 학생 · ids = 그 학생만. 전체일 때는 명단을 펼치지 않는다 (40장 체크 카드는 군더더기 — 2026-10-28).
// 사용자 2026-11-12 「학생 지정은 여전히 ui가 이상한데」 — 동그란 표시 (하나만 고르는 것처럼 보였다) · 모드 단추 · 모두 선택/해제 · 찾기 ·
//   빨간 경고가 한 줄에 섞이고 알약이 벽처럼 채웠다:
//   · 고르는 방식 = 한 덩어리 전환 단추 (작전 유형과 같은 모양): 전체 학생 n명 | 학생 지정
//   · 학생 지정 = 테두리 상자: 위 줄 (찾기 · 선택 n / 전체 · 모두 선택 · 모두 해제) → 네모 체크 줄 목록 (이름 · 아이디, 칸 맞춤) · 아무도 안 고르면 회색 안내
const FONT = 'inherit';
export function Targets({ task, students, editable, edit }) {
  const ids = task.targets || [];
  const [pick, setPick] = useState(ids.length > 0);
  const [q, setQ] = useState('');
  const on = new Set(ids);
  const toggle = (id) => edit({ targets: on.has(id) ? ids.filter((x) => x !== id) : [...ids, id] }, true);
  const needle = q.trim().toLowerCase();
  const shown = needle ? students.filter((x) => `${x.name} ${x.serial || ''}`.toLowerCase().includes(needle)) : students;
  const seg = (sel) => ({ flex: 1, height: 40, border: 'none', borderRadius: 9, fontSize: 15, fontWeight: sel ? 700 : 500, fontFamily: FONT, cursor: editable ? 'pointer' : 'default',
    background: sel ? '#191F28' : 'transparent', color: sel ? '#FFFFFF' : '#4E5968' });
  const small = { height: 34, padding: '0 12px', border: 'none', borderRadius: 8, background: '#F2F4F6', color: '#333D4B', fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap' };
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div role="group" aria-label="대상 학생" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 12, background: '#F2F4F6', maxWidth: 420 }}>
        <button type="button" disabled={!editable} aria-pressed={!pick} onClick={() => { setPick(false); if (ids.length) edit({ targets: [] }, true); }} style={seg(!pick)}>전체 학생 · {students.length}명</button>
        <button type="button" disabled={!editable} aria-pressed={pick} onClick={() => setPick(true)} style={seg(pick)}>학생 지정</button>
      </div>
      {pick && (
        <div style={{ flex: 1, minHeight: 160, display: 'flex', flexDirection: 'column', border: '1px solid #E5E8EB', borderRadius: 12, overflow: 'hidden', background: '#FFFFFF' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid #E5E8EB', background: '#FAFBFC' }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 · 아이디 찾기" aria-label="학생 찾기" disabled={!editable}
              style={{ flex: 1, minWidth: 0, maxWidth: 280, height: 34, boxSizing: 'border-box', padding: '0 10px', borderRadius: 8, border: '1px solid #D1D6DB', fontSize: 14, fontFamily: FONT, background: '#FFFFFF' }} />
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 14, color: '#4E5968', whiteSpace: 'nowrap' }}>선택 <b style={{ color: ids.length ? '#1B64DA' : '#191F28' }}>{ids.length}</b> / {students.length}명</span>
            {editable && <button type="button" onClick={() => edit({ targets: students.map((x) => x.id) }, true)} style={small}>모두 선택</button>}
            {editable && <button type="button" onClick={() => edit({ targets: [] }, true)} style={small}>모두 해제</button>}
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 6, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))', gap: 2, alignContent: 'start' }}>
            {shown.map((x) => {
              const sel = on.has(x.id);
              return (
                <button key={x.id} type="button" role="checkbox" aria-checked={sel} disabled={!editable} onClick={() => toggle(x.id)}
                  style={{ height: 40, padding: '0 10px', borderRadius: 8, border: 'none', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: editable ? 'pointer' : 'default', fontFamily: FONT,
                    background: sel ? '#E8F3FF' : 'transparent', color: '#191F28' }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 18, height: 18, boxSizing: 'border-box', borderRadius: 5, border: `2px solid ${sel ? '#3182F6' : '#B0B8C1'}`, background: sel ? '#3182F6' : '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    {sel && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: sel ? 700 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
                  <span style={{ fontSize: 12, color: '#8B95A1', whiteSpace: 'nowrap' }}>{x.serial}</span>
                </button>
              );
            })}
            {!shown.length && <span style={{ gridColumn: '1 / -1', padding: 16, fontSize: 14, color: '#4E5968' }}>찾는 학생이 없습니다</span>}
          </div>
          {!ids.length && <div style={{ padding: '8px 12px', borderTop: '1px solid #E5E8EB', fontSize: 13, color: '#6B7684' }}>아직 고른 학생이 없습니다 — 고르지 않으면 전체 학생에게 공개됩니다</div>}
        </div>
      )}
    </div>
  );
}
