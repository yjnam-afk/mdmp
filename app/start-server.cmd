@echo off
rem MDMP 서버 실행 (http://localhost:8787 · 같은 망 태블릿은 http://<이 PC IP>:8787) — 창을 닫으면 서버도 꺼집니다
chcp 65001 >nul
rem 지도 타일: aetem 지형 미러 (사내망). 분리 배포 때는 새 지도 서버 주소로 바꿉니다
if not defined MDMP_TILE_SERVER set MDMP_TILE_SERVER=http://10.0.120.22:8000
rem 문서 가져오기 (DOC · DOCX · HWP → PDF): LibreOffice 위치 — 설치하지 않고 풀어 둔 폴더 (관리자 권한 없이 msiexec /a). 없으면 PDF · HWPX 만 읽는다
if not defined MDMP_SOFFICE if exist "D:\mdmp-tools\LibreOffice\program\soffice.exe" set MDMP_SOFFICE=D:\mdmp-tools\LibreOffice\program\soffice.exe
cd /d "%~dp0server"
title MDMP server :8787
rem 서버 실행 + GitHub 에 새 코드가 올라오면 받아서 화면 빌드 · 서버 재시작 (자동)
node ..\tools\auto-update.mjs
pause
