import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { closeTarget } from '../data/backstack.js';
import { SCREENS } from '../screens/registry.jsx';
import { ScreenCtx } from '../data/ctx.js';
import { api } from '../data/api.js';
import { INSTRUCTOR_SCREENS, protoName, Loading, Problem, ErrorPage, useQuery } from './shared.jsx';

export function InstructorPage({ user }) {
  const { taskId, screen } = useParams();
  const query = useQuery();
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { setTask(null); api.get(`/tasks/${taskId}`).then(setTask).catch(setErr); }, [taskId]);
  if (err) return <Problem error={err} />;
  if (!task) return <Loading />;
  if (!INSTRUCTOR_SCREENS.includes(screen)) return <ErrorPage kind="notFound" />;
  const S = SCREENS[protoName(screen, task.type)];
  const ctx = {
    role: 'instructor', user, task, params: query, screen,
    nav: (to, q) => nav(`/i/${taskId}/${to}${q ? '?' + new URLSearchParams(q) : ''}`), home: () => nav(closeTarget())
  };
  return <ScreenCtx.Provider value={ctx}><div className="screen l2"><S key={screen + JSON.stringify(query)} /></div></ScreenCtx.Provider>;
}
