// 교관 시안 화면 (답안 목록 · 답안 평가 · 학습자료 — 공격 · 방어) 을 화면 목록 (registry.jsx SCREENS · GEN) 에 더한다.
// app/instructor.jsx 만 불러온다 — 학생 앱 빌드에는 들어가지 않는다 (vite.config.js @inst)
import { screenOf, SCREENS, GEN } from './registry.jsx';
import GenDefInstLearn from './gen/DefInstLearn.jsx';
import GenDefInstQueue from './gen/DefInstQueue.jsx';
import GenDefInstructor from './gen/DefInstructor.jsx';
import GenInstLearn from './gen/InstLearn.jsx';
import GenInstQueue from './gen/InstQueue.jsx';
import GenInstructor from './gen/Instructor.jsx';

const GENS = { InstLearn: GenInstLearn, InstQueue: GenInstQueue, Instructor: GenInstructor, DefInstLearn: GenDefInstLearn, DefInstQueue: GenDefInstQueue, DefInstructor: GenDefInstructor };
Object.assign(GEN, GENS);
for (const [name, Gen] of Object.entries(GENS)) SCREENS[name] = screenOf(name, Gen);
