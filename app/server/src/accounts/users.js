// 계정 다루기 — 관리자 웹 (admin/users.js) 과 교관 설정 › 학생 명단 (accounts/students.js) 이 같이 쓴다.
//   로그인 아이디 (DB 칸 users.serial — 예전 이름 그대로): 대소문자 구분 없이 비교 (shared/account.js).
//   실제 군번은 받지 않는다 — 개인정보 보호 (사용자 2026-11-11 「아이디로 변경」)
import { one, all, run, now } from '../db.js';
import { idKey } from '../../../shared/account.js';
import { hashPw, INIT_PW } from './password.js';
import { unlock } from './policy.js';

export const userBySerial = (v) => { const k = idKey(v); return k ? one('SELECT * FROM users WHERE lower(serial) = ?', k) : null; };

// 열린 비밀번호 찾기 요청 (계정별 가장 최근 시각) · 닫기 (초기화하거나 관리자가 닫음)
export const openPwRequests = () => new Map(all("SELECT user_id, max(created_at) AS at FROM account_requests WHERE kind = 'pw' AND status = 'open' GROUP BY user_id").map((r) => [r.user_id, r.at]));
export const closePwRequests = (uid, by) => run("UPDATE account_requests SET status = 'done', handled_by = ?, handled_at = ? WHERE user_id = ? AND kind = 'pw' AND status = 'open'", by || null, now(), uid);

// 새 계정: 사용 중 · 초기 비밀번호 상태 (첫 로그인 때 새 비밀번호를 정한다). 일괄 등록은 해시 · 시각을 한 번만 만들어 넘긴다
export function insertUser(serial, name, role, { admin = false, pw = hashPw(INIT_PW), at = now() } = {}) {
  return run('INSERT INTO users (serial, name, role, pw, admin, active, pw_temp, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)', serial, name, role, pw, admin ? 1 : 0, at, at);
}
// 비밀번호 초기화 (로그인 정책): 초기 비밀번호 상태로 · 잠금도 풂 · 모든 기기 로그아웃 · 비밀번호 찾기 요청 닫힘
export function resetToInitPw(uid, by) {
  run('UPDATE users SET pw = ?, pw_temp = 1, updated_at = ? WHERE id = ?', hashPw(INIT_PW), now(), uid);
  unlock(uid);
  run('DELETE FROM sessions WHERE user_id = ?', uid);
  closePwRequests(uid, by);
}
