// 앱 알림 = 안드로이드 알림창 (사용자 2026-11-19 「알림은 앱 알림으로 가야할 것 같다」) — 앱 (학생 · 교관 APK) 에서만. 웹 브라우저는 그대로 (화면 안 알림)
//   ① 서버 알림 (pages/LiveNotice): 앱이 뒤에 있을 때만 알림창으로 — 화면을 보고 있으면 화면 안 알림 (둘 다 뜨지 않게)
//   ② 정해진 시각 (학생): 마감 30분 · 10분 전 · 과제 공개 — 미리 예약해 둔다 (앱을 꺼 둬도 온다). 과제 목록을 받을 때마다 다시 맞춘다
//   알림을 누르면 그 화면으로 (extra.path)
//   못 하는 것: 앱을 완전히 닫으면 (최근 앱에서 밀어 끄기) 서버 알림 (①) 은 오지 않는다 — 폐쇄망이라 구글 푸시 (FCM) 를 못 쓴다. 예약 알림 (②) 은 온다
import { LocalNotifications } from '@capacitor/local-notifications';

const CH = 'mdmp';
const on = () => !!window.Capacitor?.isNativePlatform?.() && !!window.Capacitor?.isPluginAvailable?.('LocalNotifications'); // 옛 APK (플러그인 없음) 에 새 화면 묶음이 와도 조용히 넘어간다
let go = null, started = false, granted = false;

// 알림창을 쓸 수 있다 (앱 · 알림 허용) — 아니면 화면 안 알림으로
export const appNotifyOn = () => on() && granted;
export function initAppNotify(nav) {
  go = nav;
  if (!on() || started) return Promise.resolve();
  started = true;
  LocalNotifications.addListener('localNotificationActionPerformed', (a) => { const p = a.notification?.extra?.path; if (p && go) go(p); });
  return (async () => {
    const p = await LocalNotifications.checkPermissions();
    granted = p.display === 'granted' || (await LocalNotifications.requestPermissions()).display === 'granted';
    await LocalNotifications.createChannel({ id: CH, name: 'MDMP 알림', importance: 4, visibility: 1, vibration: true });
  })().catch(() => {});
}

// ① 지금 알림창으로 — 앱이 뒤에 있을 때만 보내고 true (화면을 보고 있으면 false → 화면 안 알림)
//   key: 같은 key 는 앞 알림을 바꾼다 (교관 「답안 제출 n건」 — 한 과제에 알림 하나)
let seq = 1;
const KEY = new Map();
export function appNotify(title, body, path, key) {
  if (!appNotifyOn() || document.visibilityState === 'visible') return false;
  let id;
  if (key) { if (!KEY.has(key)) KEY.set(key, 100000 + KEY.size); id = KEY.get(key); } else id = 1 + (seq++ % 90000);
  LocalNotifications.schedule({ notifications: [{ id, title, body: body || '', channelId: CH, isExactNotification: false, extra: { path: path || '/' } }] }).catch(() => {});
  return true;
}

// ② 학생 예약 알림 — tasks = GET /tasks (학생). 끝 = 과제 마감과 (시작했으면) 제한시간 중 이른 것 (screens/Rail warnLeft 와 같은 규칙)
const R0 = 200000; // 예약 알림 번호: R0 + 과제 × 10 + 종류 (1 마감 30분 전 · 2 마감 10분 전 · 3 공개)
export const endOf = (t, mine) => Math.min(mine?.startedAt && t.minutes ? Date.parse(mine.startedAt) + t.minutes * 60000 : Infinity, t.closeAt ? Date.parse(t.closeAt) : Infinity);
let last = '';
const doneHere = new Set(); // 이 기기에서 낸 과제 (오프라인 대기 제출은 목록에 아직 「제출」 이 아니다)
export function taskDone(taskId) {
  doneHere.add(String(taskId));
  last = '';
  if (on()) LocalNotifications.cancel({ notifications: [1, 2].map((k) => ({ id: R0 + Number(taskId) * 10 + k })) }).catch(() => {});
}
export async function syncReminders(tasks) {
  if (!on() || !Array.isArray(tasks)) return;
  const now = Date.now(), want = [];
  for (const t of tasks) {
    const name = `[${t.code}] ${t.title}`;
    if (t.status === 'scheduled' && t.openAt && Date.parse(t.openAt) > now + 5000) want.push({ id: R0 + t.id * 10 + 3, title: '과제 공개', body: name, at: Date.parse(t.openAt), path: '/' });
    if (t.status === 'open' && t.mine?.status !== 'submitted' && !doneHere.has(String(t.id))) {
      const end = endOf(t, t.mine);
      if (end !== Infinity) [[30, 1], [10, 2]].forEach(([m, k]) => { const at = end - m * 60000; if (at > now + 5000) want.push({ id: R0 + t.id * 10 + k, title: `마감 ${m}분 전`, body: name, at, path: `/s/${t.id}/Main` }); });
    }
  }
  const sig = JSON.stringify(want.map((w) => [w.id, w.at]));
  if (sig === last) return; // 바뀐 것이 없으면 그대로
  last = sig;
  try {
    const { notifications } = await LocalNotifications.getPending();
    const old = notifications.filter((n) => n.id >= R0).map((n) => ({ id: n.id }));
    if (old.length) await LocalNotifications.cancel({ notifications: old });
    if (want.length) await LocalNotifications.schedule({ notifications: want.map((w) => ({ id: w.id, title: w.title, body: w.body, channelId: CH, schedule: { at: new Date(w.at), allowWhileIdle: true }, isExactNotification: false, extra: { path: w.path } })) });
    // isExactNotification: false — 기본 (정확한 시각) 은 「알람 및 리마인더」 권한이 없으면 알림을 보낼 때마다 안드로이드 설정 화면을 띄우고
    //   멈췄다 (에뮬레이터 시험 2026-11-19). 정확하지 않은 예약 = 안드로이드가 몇 분 안에서 묶어 보낼 수 있다 (마감 30 · 10분 전에는 충분)
  } catch { last = ''; }
}
// 로그아웃: 예약을 지운다 (다른 사람이 같은 태블릿으로 들어올 수 있다)
export async function clearReminders() {
  last = '';
  if (!on()) return;
  try { const { notifications } = await LocalNotifications.getPending(); if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) }); } catch { /* 없음 */ }
}
