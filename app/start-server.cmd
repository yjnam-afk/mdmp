@echo off
rem MDMP 서버 실행 (http://localhost:8787 · 같은 망 태블릿은 http://<이 PC IP>:8787) — 창을 닫으면 서버도 꺼집니다
chcp 65001 >nul
cd /d "%~dp0server"
title MDMP server :8787
node src/index.js
pause
