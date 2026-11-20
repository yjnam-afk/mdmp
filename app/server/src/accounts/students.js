// 교관 설정 › 학생 명단: 보기 · 비밀번호 찾기 요청 · 비밀번호 초기화 (사용자 2026-11-12 「어드민도 생겼는데」 → 「명단은 필요」 → 보기 + 초기화)
//   학생 추가 · 이름 고치기 · 사용 중지 · 삭제는 관리자 웹 (admin/users.js) 으로만
//   GET /students 는 과제 출제의 대상 학생 고르기도 쓴다
//   초기화하면 공통 초기 비밀번호 (INIT_PW) + 초기 비밀번호 상태 → 다음 로그인 때 새 비밀번호 · 관리자 웹처럼 그 학생의 태블릿이 바로 로그인 화면으로 (까닭을 함께)
import express from 'express';
import { one, all } from '../db.js';
import { emit } from '../live.js';
import { HttpError } from '../http.js';
import { INIT_PW } from './password.js';
import { need } from './session.js';
import { logPwReset } from './policy.js';
import { resetToInitPw } from './users.js';

export const students = express.Router();
// 비활성 학생은 새 과제 대상에 넣지 않는다 (관리자 웹 ADM-02)
// pwRequestAt: 비밀번호 찾기 요청 (열린 것) — 설정 › 학생 명단이 표시 · 초기화하면 닫힌다
// 반 (classId · className — 출제 대상의 학생 고르기에서 반으로 거르기) · 반 목록 (출제 대상 「반 지정」 · 담당 반 = mine)
students.get('/classes', need('instructor'), (req, res) => res.json(all('SELECT * FROM classes ORDER BY name, id').map((c) => ({ id: c.id, name: c.name,
  students: one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND active = 1 AND class_id = ?", c.id).n,
  instructors: all('SELECT u.id, u.name FROM class_instructors ci JOIN users u ON u.id = ci.user_id WHERE ci.class_id = ? ORDER BY u.name', c.id),
  mine: !!one('SELECT 1 x FROM class_instructors WHERE class_id = ? AND user_id = ?', c.id, req.user.id) }))));
students.get('/students', need('instructor'), (_req, res) => res.json(all(`SELECT u.id, u.serial, u.name, u.class_id AS classId, (SELECT c.name FROM classes c WHERE c.id = u.class_id) AS className, (SELECT max(r.created_at) FROM account_requests r WHERE r.user_id = u.id AND r.kind = 'pw' AND r.status = 'open') AS pwRequestAt
  FROM users u WHERE u.role = 'student' AND u.active = 1 ORDER BY u.serial`)));
students.get('/students/requests', need('instructor'), (_req, res) => res.json({ count: one("SELECT count(*) AS n FROM account_requests r JOIN users u ON u.id = r.user_id WHERE r.kind = 'pw' AND r.status = 'open' AND u.role = 'student' AND u.active = 1").n }));
students.put('/students/:id', need('instructor'), (req, res) => {
  const u = one("SELECT * FROM users WHERE id = ? AND role = 'student'", req.params.id);
  if (!u) throw new HttpError(404, '없는 학생입니다');
  if (req.body?.resetPassword) {
    resetToInitPw(u.id, req.user.id); // 로그인 정책: 초기화는 모든 기기 로그아웃 · 잠금도 풂
    logPwReset(req, u, 'app'); // 누가 · 언제 — 관리자 웹 접속 기록
    emit('account', { userId: u.id, why: '교관이 비밀번호를 초기화해 로그아웃되었습니다. 초기 비밀번호로 다시 로그인하세요.' }, { user: u.id });
  }
  res.json({ ...one('SELECT id, serial, name FROM users WHERE id = ?', u.id), initPw: INIT_PW });
});
