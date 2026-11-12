// 교관 화면 묶음 (@inst — vite.config.js): 교관 앱 · 브라우저 화면에만 들어간다. 학생 앱 빌드는 app/noInstructor.jsx (빈 것)
//   교관 시안 화면 등록 (답안 목록 · 답안 평가 · 학습자료) · 교관 첫 화면 · 교관 주소
import { Route, Navigate } from 'react-router-dom';
import '../screens/registryInst.jsx';
import '../screens/InstQueue.jsx';
import '../screens/Instructor.jsx';
import '../screens/InstLearn.jsx';
import InstAuthor from '../screens/InstAuthor.jsx';
import Release from '../pages/inst/Release.jsx';
import Settings from '../pages/inst/Settings.jsx';
import InstQnA from '../pages/inst/QnA.jsx';
import Stats from '../pages/inst/Stats.jsx';
import { InstructorHome, InstTasks } from '../pages/inst/Home.jsx';
import { StudentPage } from './StudentPage.jsx';
import { InstructorPage } from './InstructorPage.jsx';

export { InstructorHome };
// 교관 주소 — inst(el): 교관 계정이 아니면 안내 (App.jsx). /v 학생 답안 보기 · /k 모범답안 (학생 화면 모양) · /i 교관 화면
export const instRoutes = (user, inst) => [
  <Route key="settings" path="/i/settings/:tab?" element={inst(<Settings />)} />,
  <Route key="rubrics" path="/i/rubrics" element={<Navigate to="/i/settings/rubrics" replace />} />,
  <Route key="new" path="/i/new" element={inst(<InstAuthor user={user} />)} />,
  <Route key="author" path="/i/:taskId/Author" element={inst(<InstAuthor user={user} />)} />,
  <Route key="release" path="/i/:taskId/Release" element={inst(<Release user={user} />)} />,
  <Route key="tasks" path="/i/tasks" element={inst(<InstTasks />)} />,
  <Route key="questions" path="/i/questions" element={inst(<InstQnA user={user} />)} />,
  <Route key="qna" path="/i/:taskId/QnA" element={inst(<InstQnA user={user} />)} />,
  <Route key="stats" path="/i/:taskId/Stats" element={inst(<Stats />)} />,
  <Route key="view" path="/v/:taskId/:subId/:screen" element={inst(<StudentPage user={user} viewMode />)} />,
  <Route key="key" path="/k/:taskId/:screen" element={inst(<StudentPage user={user} keyMode />)} />,
  <Route key="screen" path="/i/:taskId/:screen" element={inst(<InstructorPage user={user} />)} />
];
