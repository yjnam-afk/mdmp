import { useState } from 'react';

// 대상 학생 — task.targets: [] = 전체 학생 · ids = 그 학생만. 전체일 때는 명단을 펼치지 않는다 (40장 체크 카드는 군더더기 — 2026-10-28);
// 학생 지정일 때만 작은 칩 명단 (이름 · 아이디 한 줄, 찾기, 모두 선택/해제).
export function Targets({ task, students, editable, edit }) {
  const ids = task.targets || [];
  const [pick, setPick] = useState(ids.length > 0);
  const [q, setQ] = useState('');
  const on = new Set(ids);
  const seg = (sel) => ({ height: 44, padding: '0 16px', borderRadius: 10, fontSize: 14, fontWeight: sel ? 700 : 500, cursor: editable ? 'pointer' : 'default', fontFamily: 'inherit',
    border: `1.5px solid ${sel ? '#191F28' : '#D1D6DB'}`, background: sel ? '#191F28' : '#FFFFFF', color: sel ? '#FFFFFF' : '#191F28' });
  const toggle = (id) => edit({ targets: on.has(id) ? ids.filter((x) => x !== id) : [...ids, id] }, true);
  const needle = q.trim().toLowerCase();
  const shown = needle ? students.filter((x) => `${x.name} ${x.serial || ''}`.toLowerCase().includes(needle)) : students;
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" disabled={!editable} aria-pressed={!pick} onClick={() => { setPick(false); if (ids.length) edit({ targets: [] }, true); }} style={seg(!pick)}>전체 학생 · {students.length}명</button>
        <button type="button" disabled={!editable} aria-pressed={pick} onClick={() => setPick(true)} style={seg(pick)}>학생 지정{pick ? ` · ${ids.length}명` : ''}</button>
        {pick && editable && <>
          <button type="button" onClick={() => edit({ targets: students.map((x) => x.id) }, true)} style={{ ...seg(false), height: 40, fontSize: 13 }}>모두 선택</button>
          <button type="button" onClick={() => edit({ targets: [] }, true)} style={{ ...seg(false), height: 40, fontSize: 13 }}>모두 해제</button>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 · 아이디 찾기" aria-label="학생 찾기"
            style={{ height: 40, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: '1px solid #D1D6DB', fontSize: 13, fontFamily: 'inherit', minWidth: 140 }} />
        </>}
        {pick && !ids.length && <span role="alert" style={{ fontSize: 12, color: '#8A1420' }}>1명 이상 고르세요 · 고르지 않으면 전체 학생</span>}
      </div>
      {/* 「명단의 n명 전원에게 …」 설명 없음 (모바일 검수 2026-10-30) */}
      {pick && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6, alignContent: 'flex-start' }}>
          {shown.map((x) => {
            const sel = on.has(x.id);
            return (
              <button key={x.id} type="button" disabled={!editable} aria-pressed={sel} onClick={() => toggle(x.id)}
                style={{ height: 40, padding: '0 10px 0 8px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 6, cursor: editable ? 'pointer' : 'default', fontFamily: 'inherit',
                  border: `1.5px solid ${sel ? '#3182F6' : '#D1D6DB'}`, background: sel ? '#3182F6' : '#FFFFFF', color: sel ? '#FFFFFF' : '#191F28' }}>
                <span aria-hidden="true" style={{ flex: 'none', width: 16, height: 16, borderRadius: 10, border: `2px solid ${sel ? '#FFFFFF' : '#8B95A1'}`, background: sel ? '#FFFFFF' : '#FFFFFF', color: '#3182F6', fontSize: 11, lineHeight: '12px', textAlign: 'center' }}>{sel ? '✓' : ''}</span>
                <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{x.name}</span>
                <span style={{ fontSize: 11, opacity: 0.8, fontFamily: "'IBM Plex Mono', monospace", whiteSpace: 'nowrap' }}>{x.serial}</span>
              </button>
            );
          })}
          {!shown.length && <span style={{ fontSize: 13, color: '#4E5968' }}>찾는 학생이 없습니다</span>}
        </div>
      )}
    </div>
  );
}
