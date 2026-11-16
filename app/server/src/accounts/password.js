// 비밀번호: scrypt 해시 · 비밀번호 규칙 · 공통 초기 비밀번호 · 비밀번호 변경
import crypto from 'node:crypto';
import { run, now } from '../db.js';
import { HttpError } from '../http.js';
import { unlock, endOtherSessions } from './policy.js';

export function hashPw(pw) { const salt = crypto.randomBytes(12).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); }
// 저장 모양 「salt:hash(hex)」 · 계산한 열쇠와 저장한 hash 비교 (길이가 다르면 false) — 동기 · 비동기 확인이 같이 쓴다
const pwMatch = (key, h) => { const a = Buffer.from(key.toString('hex')), b = Buffer.from(String(h ?? '')); return !!h && a.length === b.length && crypto.timingSafeEqual(a, b); };
function checkPw(pw, stored) { const [salt, h] = String(stored).split(':'); return pwMatch(crypto.scryptSync(String(pw), salt, 32), h); }
// 계정관리정책: 등록 · 초기화한 계정은 공통 초기 비밀번호 (MDMP_INIT_PW) + 초기 비밀번호 상태 → 태블릿 첫 로그인 때 새 비밀번호를 정한다
export const INIT_PW = process.env.MDMP_INIT_PW || 'mdmp2026';
export const PW_ERR = '영문 · 숫자 포함 8~16자, 공백 없이 입력하세요.';
export const pwRuleErr = (v) => (!v || /\s/.test(v) || v.length < 8 || v.length > 16 || !/[A-Za-z]/.test(v) || !/\d/.test(v) ? PW_ERR : '');
// 새 비밀번호 설정 (초기 비밀번호 상태: 현재 비밀번호 묻지 않음) · 비밀번호 변경 — 검사 순서: 현재 → 규칙 → 현재와 같음 → 확인 일치 (role = 걸린 칸)
export function changePassword(u, body, keepToken = '') {
  const cur = String(body?.current ?? ''), next = String(body?.next ?? '');
  const bad = (m, field) => { throw Object.assign(new HttpError(400, m), { role: field }); };
  if (!u.pw_temp && !checkPwOk(cur, u.pw)) bad('현재 비밀번호가 맞지 않습니다.', 'pw0');
  if (pwRuleErr(next)) bad(PW_ERR, 'pw1');
  if (checkPwOk(next, u.pw)) bad('지금 쓰는 비밀번호와 다르게 정하세요.', 'pw1');
  if (body?.confirm !== undefined && String(body.confirm) !== next) bad('새 비밀번호가 서로 다릅니다.', 'pw2');
  run('UPDATE users SET pw = ?, pw_temp = 0, updated_at = ? WHERE id = ?', hashPw(next), now(), u.id);
  unlock(u.id);
  endOtherSessions(u.id, keepToken); // 로그인 정책: 비밀번호를 바꾸면 다른 기기는 로그아웃
}
export function checkPwOk(pw, stored) { try { return checkPw(pw, stored); } catch { return false; } }
// 로그인용 (비동기 — libuv 스레드에서 계산): scryptSync 는 한 번에 수십 ms 동안 서버 전체를 붙잡는다. 수업 시작에 100명이 한꺼번에
//   로그인하면 그동안 다른 요청 (실시간 연결 · 과제 열기) 까지 멈췄다 (부하 시험 2026-11-13: 로그인 중앙 8.7초 · 최대 22초)
export function checkPwAsync(pw, stored) {
  return new Promise((resolve) => {
    try {
      const [salt, h] = String(stored).split(':');
      crypto.scrypt(String(pw), salt, 32, (err, key) => resolve(!err && pwMatch(key, h)));
    } catch { resolve(false); }
  });
}
