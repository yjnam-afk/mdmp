// 교관 설정 › 학생 명단 (교관 2026-11-01): 학생장교 계정 추가 · 이름 고침 · 비밀번호 초기화 — 지우기는 없음 (답안이 남는다)
//   추가 · 초기화한 계정은 관리자 웹과 같이 공통 초기 비밀번호 (INIT_PW) + 초기 비밀번호 상태 → 첫 로그인 때 새 비밀번호 (2026-11-11)
//   아이디 규칙 · 성명 길이는 shared/account.js (실제 군번은 받지 않는다 — 개인정보 보호) — 관리자 웹 (admin/users.js) 과 같다
//   초기화하면 관리자 웹처럼 그 학생의 태블릿이 바로 로그인 화면으로 (까닭을 함께 — 2026-11-12, 예전에는 다음 요청에서야 끊겼다)
import express from 'express';
import { one, all, run, now } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { idKey, idOk, ID_ERR, NAME_MAX } from '../../../shared/account.js';
import { INIT_PW } from './password.js';
import { need } from './session.js';
import { insertUser, resetToInitPw } from './users.js';

export const students = express.Router();
const nameOf = (v) => {
  const name = String(v ?? '').trim();
  if (!name) throw new HttpError(400, '이름을 입력하세요');
  if (name.length > NAME_MAX) throw new HttpError(400, `이름은 ${NAME_MAX}자 이내로 입력하세요`);
  return name;
};
// 비활성 학생은 새 과제 대상에 넣지 않는다 (관리자 웹 ADM-02)
// pwRequestAt: 비밀번호 찾기 요청 (열린 것) — 설정 › 학생 명단이 표시 · 초기화하면 닫힌다
students.get('/students', need('instructor'), (_req, res) => res.json(all(`SELECT u.id, u.serial, u.name, (SELECT max(r.created_at) FROM account_requests r WHERE r.user_id = u.id AND r.kind = 'pw' AND r.status = 'open') AS pwRequestAt
  FROM users u WHERE u.role = 'student' AND u.active = 1 ORDER BY u.serial`)));
students.get('/students/requests', need('instructor'), (_req, res) => res.json({ count: one("SELECT count(*) AS n FROM account_requests r JOIN users u ON u.id = r.user_id WHERE r.kind = 'pw' AND r.status = 'open' AND u.role = 'student' AND u.active = 1").n }));
students.post('/students', need('instructor'), (req, res) => {
  const serial = idKey(req.body?.serial);
  if (!idOk(serial)) throw new HttpError(400, ID_ERR);
  const name = nameOf(req.body?.name);
  if (one('SELECT id FROM users WHERE lower(serial) = ?', serial)) throw new HttpError(409, '이미 있는 아이디입니다');
  const r = insertUser(serial, name, 'student');
  res.json({ ...one('SELECT id, serial, name FROM users WHERE id = ?', r.lastInsertRowid), initPw: INIT_PW });
});
students.put('/students/:id', need('instructor'), (req, res) => {
  const u = one("SELECT * FROM users WHERE id = ? AND role = 'student'", req.params.id);
  if (!u) throw new HttpError(404, '없는 학생입니다');
  if (req.body?.name !== undefined) run('UPDATE users SET name = ?, updated_at = ? WHERE id = ?', nameOf(req.body.name), now(), u.id);
  if (req.body?.resetPassword) {
    resetToInitPw(u.id, req.user.id); // 로그인 정책: 초기화는 모든 기기 로그아웃 · 잠금도 풂
    emit('account', { userId: u.id, why: '교관이 비밀번호를 초기화해 로그아웃되었습니다. 초기 비밀번호로 다시 로그인하세요.' }, { user: u.id });
  }
  res.json({ ...one('SELECT id, serial, name FROM users WHERE id = ?', u.id), initPw: INIT_PW });
});
