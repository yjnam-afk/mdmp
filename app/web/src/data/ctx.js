// Screen context: what a wired screen (and the screens it imports — Rail, maps) knows about the current page.
// Student pages: { role:'student', task, sub, store, readOnly, save, nav, params, user }
// Instructor pages: { role:'instructor', task, nav, params, user }
//   nav(screen, query?) → another screen of the same task (screen names without the Def prefix: 'Main', 'Overlay', 'InstQueue' …)
import { createContext } from 'react';
export const ScreenCtx = createContext(null);
