import { useState } from 'react';
import { Dialog, dlgBtn } from '../../pages/Dialog.jsx';
import { api } from '../../data/api.js';
import { appUrl } from '../../role.js';

// 닫기 물음: 이 과제를 유지하고 닫을까 · 지울까 — 학생에게 열리기 전 과제만 묻는다 (열린 과제는 지울 수 없어 그냥 닫는다)
export function CloseAsk({ task, onKeep, onCancel }) {
  const [err, setErr] = useState('');
  const del = () => api.delete(`/tasks/${task.id}`).then(() => window.location.assign(appUrl('/'))).catch((e) => setErr(e.message));
  return (
    <Dialog title={`[${task.code}] ${task.title}`} label="닫기" width={460} onClose={onCancel} actions={<>
      <button type="button" onClick={onCancel} style={dlgBtn('ghost')}>취소</button>
      <button type="button" onClick={del} style={dlgBtn('dangerGhost')}>과제 삭제</button>
      <button type="button" autoFocus onClick={onKeep} style={dlgBtn('primary')}>유지하고 닫기</button>
    </>}>
      이 과제를 유지할까요, 삭제할까요?
      {err && <span role="alert" style={{ fontSize: 13, color: '#D22030' }}>{err}</span>}
    </Dialog>
  );
}
