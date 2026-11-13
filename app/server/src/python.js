// py/ 아래 Python 스크립트 실행 (문서 가져오기 · 작전지역 분석 · 전투편성 판독 · 별지 그림 판독이 같이 쓴다).
//   실행 파일: MDMP_PYTHON (없으면 python) · venv: true 면 server/.venv 의 python 이 있을 때 그것을 먼저
//   스크립트는 -I (격리 모드) 로 · 출력은 UTF-8. 결과 읽기 (보통 표준 출력 마지막 줄의 JSON) 는 부르는 쪽이 한다
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const PY_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'py');
const VENV_PY = path.join(PY_DIR, '..', '.venv', 'Scripts', 'python.exe');

// server/.venv 가 있으면 모든 스크립트가 그것을 쓴다 (패키지 목록 py/requirements.txt — start-server.cmd 가 처음 한 번 만든다).
//   예전에는 venv: true 인 스크립트만 — 시스템 Python 에 shapely 가 없으면 작전지역 구역이 말없이 빠졌다 (사용자 2026-11-13)
export function runPython(script, args, { timeout, maxBuffer }, done) {
  const exe = process.env.MDMP_PYTHON || (fs.existsSync(VENV_PY) ? VENV_PY : 'python');
  return execFile(exe, ['-I', path.join(PY_DIR, script), ...args], { timeout, maxBuffer, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }, done);
}
