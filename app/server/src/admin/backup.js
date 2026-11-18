// 전체 백업 기준: 서버가 하루 한 번 (켜져 있는 동안 · 서버 시각 기준 날짜) data/backups 에 DB 사본을 남기고 최근 BACKUP_KEEP 개만 둔다.
//   계정 (비밀번호는 암호화된 값) · 과제 · 답안 · 채점 · 투명도가 모두 들어 있어 파일 취급 주의. 되살리기는 서버 담당자가 (서버를 끄고 mdmp.sqlite 교체)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from '../db.js';
import { HttpError } from '../http.js';
import { needAdmin } from './guard.js';

const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = Math.max(1, Number(process.env.MDMP_BACKUP_KEEP || 14));
// 서버 시각 기준 날짜 YYYY-MM-DD (데이터 내보내기의 채점일 기간도 이것 — data.js)
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).filter((f) => /^mdmp-\d{4}-\d{2}-\d{2}(-\d{6})?\.sqlite$/.test(f)).map((f) => { const st = fs.statSync(path.join(BACKUP_DIR, f)); return { name: f, size: st.size, at: st.mtime.toISOString() }; }).sort((a, b) => b.at.localeCompare(a.at)); } catch { return []; } }; // 만든 시각순 (이름순이면 같은 날 수동 백업 「…-121700」 이 자동 백업 「….sqlite」 뒤로 갔다 — 관리자 검수 2026-11-18)
function makeBackup(manual = false) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date(), name = `mdmp-${dayOf(d)}${manual ? '-' + d.toTimeString().slice(0, 8).replace(/:/g, '') : ''}.sqlite`, f = path.join(BACKUP_DIR, name);
  if (fs.existsSync(f)) return name;
  db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
  for (const old of backups().slice(BACKUP_KEEP)) fs.rmSync(path.join(BACKUP_DIR, old.name), { force: true });
  return name;
}
export function backupInfo() { return { keep: BACKUP_KEEP, list: backups() }; }
export function startAutoBackup() {
  const tick = () => { try { if (!backups().some((b) => b.name.startsWith(`mdmp-${dayOf()}`))) console.log('자동 백업:', makeBackup()); } catch (e) { console.error('자동 백업 실패:', e.message); } };
  tick(); setInterval(tick, 60 * 60 * 1000).unref();
}

export const adminBackup = express.Router();
adminBackup.get('/data/backups', needAdmin(), (_req, res) => res.json(backupInfo()));
adminBackup.post('/data/backups', needAdmin(), (_req, res, next) => { try { makeBackup(true); res.json(backupInfo()); } catch (e) { next(new HttpError(500, `백업 파일을 만들 수 없습니다 (${e.message})`)); } });
adminBackup.get('/data/backups/:name', needAdmin(), (req, res) => {
  const b = backups().find((x) => x.name === req.params.name);
  if (!b) throw new HttpError(404, '없는 백업 파일입니다');
  res.download(path.join(BACKUP_DIR, b.name), `MDMP_백업_${b.name.replace(/^mdmp-|\.sqlite$/g, '')}.sqlite`);
});
