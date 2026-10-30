// Every screen converted from the prototypes, by its prototype name. A wired screen (src/screens/<Name>.jsx) replaces the
// generated one here; imported screens (<dc-import>) resolve through this file too, sized by their hint box.
import { hintBox } from '../dc/runtime.js';
import GenAtkMap from './gen/AtkMap.jsx';
import GenCOA from './gen/COA.jsx';
import GenDecision from './gen/Decision.jsx';
import GenDefCOA from './gen/DefCOA.jsx';
import GenDefDecision from './gen/DefDecision.jsx';
import GenDefInstLearn from './gen/DefInstLearn.jsx';
import GenDefInstQueue from './gen/DefInstQueue.jsx';
import GenDefInstructor from './gen/DefInstructor.jsx';
import GenDefLibrary from './gen/DefLibrary.jsx';
import GenDefMain from './gen/DefMain.jsx';
import GenDefMap from './gen/DefMap.jsx';
import GenDefMission from './gen/DefMission.jsx';
import GenDefOrder from './gen/DefOrder.jsx';
import GenDefOverlay from './gen/DefOverlay.jsx';
import GenDefRail from './gen/DefRail.jsx';
import GenDefTaskOrg from './gen/DefTaskOrg.jsx';
import GenDefWargame from './gen/DefWargame.jsx';
import GenInstLearn from './gen/InstLearn.jsx';
import GenInstQueue from './gen/InstQueue.jsx';
import GenInstructor from './gen/Instructor.jsx';
import GenLibrary from './gen/Library.jsx';
import GenMain from './gen/Main.jsx';
import GenMission from './gen/Mission.jsx';
import GenOrder from './gen/Order.jsx';
import GenOverlay from './gen/Overlay.jsx';
import GenOverlayMap from './gen/OverlayMap.jsx';
import GenRail from './gen/Rail.jsx';
import GenTaskOrg from './gen/TaskOrg.jsx';
import GenWargame from './gen/Wargame.jsx';
import GenLogin from './gen/Login.jsx';
import GenStudentHome from './gen/StudentHome.jsx';

const wired = {};
export const register = (name, Comp) => { wired[name] = Comp; };
const pick = (name, Gen) => hintBox(function Screen(props) { const C = wired[name] || Gen; return <C {...props} />; }, name);

export const AtkMap = pick('AtkMap', GenAtkMap);
export const COA = pick('COA', GenCOA);
export const Decision = pick('Decision', GenDecision);
export const Approve = pick('Approve', GenDecision); // 6단계 방책승인 — 시안은 Decision 과 같다
export const DefApprove = pick('DefApprove', GenDefDecision);
export const DefCOA = pick('DefCOA', GenDefCOA);
export const DefDecision = pick('DefDecision', GenDefDecision);
export const DefInstLearn = pick('DefInstLearn', GenDefInstLearn);
export const DefInstQueue = pick('DefInstQueue', GenDefInstQueue);
export const DefInstructor = pick('DefInstructor', GenDefInstructor);
export const DefLibrary = pick('DefLibrary', GenDefLibrary);
export const DefMain = pick('DefMain', GenDefMain);
export const DefMap = pick('DefMap', GenDefMap);
export const DefMission = pick('DefMission', GenDefMission);
export const DefOrder = pick('DefOrder', GenDefOrder);
export const DefOverlay = pick('DefOverlay', GenDefOverlay);
export const DefRail = pick('DefRail', GenDefRail);
export const DefTaskOrg = pick('DefTaskOrg', GenDefTaskOrg);
export const DefWargame = pick('DefWargame', GenDefWargame);
export const InstLearn = pick('InstLearn', GenInstLearn);
export const InstQueue = pick('InstQueue', GenInstQueue);
export const Instructor = pick('Instructor', GenInstructor);
export const Library = pick('Library', GenLibrary);
export const Main = pick('Main', GenMain);
export const Mission = pick('Mission', GenMission);
export const Order = pick('Order', GenOrder);
export const Overlay = pick('Overlay', GenOverlay);
export const OverlayMap = pick('OverlayMap', GenOverlayMap);
export const Rail = pick('Rail', GenRail);
export const TaskOrg = pick('TaskOrg', GenTaskOrg);
export const Wargame = pick('Wargame', GenWargame);

// the plain generated screens (prototype as drawn, no data) — /p/<Name>
export const GEN = { AtkMap: GenAtkMap, COA: GenCOA, Decision: GenDecision, DefCOA: GenDefCOA, DefDecision: GenDefDecision, DefInstLearn: GenDefInstLearn, DefInstQueue: GenDefInstQueue, DefInstructor: GenDefInstructor, DefLibrary: GenDefLibrary, DefMain: GenDefMain, DefMap: GenDefMap, DefMission: GenDefMission, DefOrder: GenDefOrder, DefOverlay: GenDefOverlay, DefRail: GenDefRail, DefTaskOrg: GenDefTaskOrg, DefWargame: GenDefWargame, InstLearn: GenInstLearn, InstQueue: GenInstQueue, Instructor: GenInstructor, Library: GenLibrary, Main: GenMain, Mission: GenMission, Order: GenOrder, Overlay: GenOverlay, OverlayMap: GenOverlayMap, Rail: GenRail, TaskOrg: GenTaskOrg, Wargame: GenWargame, Login: GenLogin, StudentHome: GenStudentHome };
export const SCREENS = { Approve, DefApprove, AtkMap, COA, Decision, DefCOA, DefDecision, DefInstLearn, DefInstQueue, DefInstructor, DefLibrary, DefMain, DefMap, DefMission, DefOrder, DefOverlay, DefRail, DefTaskOrg, DefWargame, InstLearn, InstQueue, Instructor, Library, Main, Mission, Order, Overlay, OverlayMap, Rail, TaskOrg, Wargame };
