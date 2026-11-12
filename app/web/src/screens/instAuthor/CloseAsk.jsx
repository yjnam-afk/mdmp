import { useState } from 'react';
import { api } from '../../data/api.js';
import { appUrl } from '../../role.js';

// 닫기 물음: 이 과제를 유지하고 닫을까 · 지울까 — 학생에게 열리기 전 과제만 묻는다 (열린 과제는 지울 수 없어 그냥 닫는다)
export function CloseAsk({ task, onKeep, onCancel }) {
  const [err, setErr] = useState('');
  const del = () => api.delete(`/tasks/${task.id}`).then(() => window.location.assign(appUrl('/'))).catch((e) => setErr(e.message));
  const b = { height: 48, padding: '0 16px', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer' };
  return (
    <div role="dialog" aria-modal="true" aria-label="닫기" onClick={onCancel} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(460px, 100%)', boxSizing: 'border-box', background: '#FFFFFF', color: '#191F28', borderRadius: 14, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 12px 32px rgba(0,0,0,0.3)' }}>
        <span style={{ fontSize: 17, fontWeight: 700 }}>[{task.code}] {task.title}</span>
        <span style={{ fontSize: 15, lineHeight: 1.5 }}>이 과제를 유지할까요, 삭제할까요?</span>
        {err && <span role="alert" style={{ fontSize: 13, color: '#8A1420' }}>{err}</span>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" onClick={onCancel} style={{ ...b, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28' }}>취소</button>
          <button type="button" onClick={del} style={{ ...b, border: '1px solid #8A1420', background: '#FFFFFF', color: '#8A1420', fontWeight: 600 }}>과제 삭제</button>
          <button type="button" onClick={onKeep} style={{ ...b, border: 'none', background: '#3182F6', color: '#FFFFFF', fontWeight: 700 }}>유지하고 닫기</button>
        </div>
      </div>
    </div>
  );
}
