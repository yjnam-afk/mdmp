@echo off
rem MDMP 서버 실행 (http://localhost:8787 · 같은 망 태블릿은 http://<이 PC IP>:8787) — 창을 닫으면 서버도 꺼집니다
chcp 65001 >nul
rem 지도 타일: aetem 지형 미러 (사내망). 분리 배포 때는 새 지도 서버 주소로 바꿉니다
if not defined MDMP_TILE_SERVER set MDMP_TILE_SERVER=http://10.0.120.22:8000
rem 문서 가져오기 (DOC · DOCX · HWP → PDF): LibreOffice 위치 — 설치하지 않고 풀어 둔 폴더 (관리자 권한 없이 msiexec /a). 없으면 PDF · HWPX 만 읽는다
if not defined MDMP_SOFFICE if exist "D:\mdmp-tools\LibreOffice\program\soffice.exe" set MDMP_SOFFICE=D:\mdmp-tools\LibreOffice\program\soffice.exe
cd /d "%~dp0server"
rem Python 패키지 (작전지역 구역 · 문서 가져오기 · 그림 판독): server\.venv 가 없으면 한 번 만든다 — 목록 py\requirements.txt
if not exist ".venv\Scripts\python.exe" (
  echo Python 환경을 만듭니다 ^(처음 한 번^)...
  rem 설치가 실패하면 반쪽 환경을 지운다 (남기면 서버가 그것을 먼저 써서 시스템 Python 보다 못하다)
  python -m venv .venv && ".venv\Scripts\python.exe" -m pip install -q -r py\requirements.txt || (rmdir /s /q .venv & echo [경고] Python 패키지 설치 실패 - 작전지역 구역 등이 빠집니다. py\requirements.txt 안내를 보세요)
)
title MDMP server :8787
rem 서버 실행 + GitHub 에 새 코드가 올라오면 받아서 화면 빌드 · 서버 재시작 (자동)
node ..\tools\auto-update.mjs
pause
