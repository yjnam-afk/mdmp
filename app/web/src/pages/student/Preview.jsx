// 학생 · 공개 예정 과제의 문제지 미리 보기 (배포 설정 「학생 사전 열람 허용」 — 원본 「공개 전 상급부대 명령 · 지도 열람 (작성은 불가)」):
//   GET /tasks/:id 가 사전 열람일 때만 문제지 내용을 보낸다 · 화면 = 머리줄 (문제지 미리 보기 | 과제 · 닫기) + 문제지 (1단계 문제지와 같은 칸, 보기만)
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { C, font, FrameTitle, Loading } from '../ui.jsx';
import ProblemPane from './ProblemPane.jsx';

export default function Preview() {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get(`/tasks/${taskId}`).then(setTask).catch((e) => setErr(e.message)); }, [taskId]);
  return (
    <div style={{ height: 'calc(100dvh / var(--z, 1))', display: 'flex', flexDirection: 'column', background: C.bg, fontFamily: font, color: C.ink }}>
      <header style={{ height: 64, flex: 'none', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', background: '#FFFFFF', borderBottom: '1px solid #E5E8EB' }}>
        <FrameTitle title="문제지 미리 보기" task={task} />
        <button type="button" onClick={() => nav('/')} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
        </button>
      </header>
      <div className="screen split" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {err ? <p style={{ padding: 24, color: C.sub }}>{err}</p>
          : !task ? <Loading />
          : !task.preview ? <p style={{ padding: 24, color: C.sub }}>공개 전에는 문제지를 볼 수 없습니다.</p>
          : <div className="split-row" style={{ flex: 1, minHeight: 0, display: 'flex' }}><ProblemPane task={task} size={{ w: 100, h: 100 }} /></div>}
      </div>
    </div>
  );
}
