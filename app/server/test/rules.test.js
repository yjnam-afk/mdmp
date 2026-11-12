// 규칙이 두 군데 적힌 곳이 서로 같은지: 관리자 웹 (server/admin/admin.js — 빌드 없는 화면이라 shared 를 불러오지 못해 아이디 규칙을
// 따로 적어 둠) 의 아이디 검사가 shared/account.js idOk 와 같은 답을 내는가. 한쪽만 고치면 여기서 실패한다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { idOk, NAME_MAX } from '../../shared/account.js';

const page = fs.readFileSync(new URL('../admin/admin.js', import.meta.url), 'utf8');
const line = (name) => { const m = new RegExp(`^const ${name} = .*$`, 'm').exec(page); assert.ok(m, `관리자 웹 admin.js 에 ${name} 이 없습니다`); return m[0]; };
const adminSnOk = new Function(`${line('normSn')}\n${line('snOk')}\nreturn snOk;`)();

test('관리자 웹의 아이디 규칙 = shared/account.js idOk', () => {
  const samples = ['stu01', 'STU01', ' stu01 ', 'ab', 'abc', 'abcd', 'a.b_c-d', 'a..b', 'a._b', '.abc', 'abc.', 'a'.repeat(20), 'a'.repeat(21), '12345', 'inst01', 'Kim.J-1', '한글아이디', 'ab cd', '', null, undefined];
  for (const s of samples) assert.equal(adminSnOk(s), idOk(s), `아이디 ${JSON.stringify(s)}`);
});
test('관리자 웹의 성명 길이 = shared/account.js NAME_MAX', () => {
  const m = /^const NAME_MAX = (\d+)/m.exec(page);
  assert.ok(m, '관리자 웹 admin.js 에 NAME_MAX 가 없습니다');
  assert.equal(Number(m[1]), NAME_MAX);
});
