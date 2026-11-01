#!/usr/bin/env bash
# Codespaces 최신화 — GitHub 의 최신 코드 받기 · (처음이면) 문서 가져오기 도구 설치 · 화면 빌드 · 서버 다시 켜기.
# 실행: bash .devcontainer/update.sh   (Codespace 를 켤 때마다 저절로도 돈다 — devcontainer.json postStartCommand)
set -e
cd "$(dirname "$0")/.."
# GitHub 의 지금 브랜치와 똑같이 맞춘다 — Codespace 에서 고친 것은 /tmp/codespace-backup.diff 로 남기고 버림
# (git pull 은 꼬이면 실패하고 옛 코드로 빌드했다 — 교관 2026-11-01 「바뀐 게 없는데」)
BR="$(git rev-parse --abbrev-ref HEAD)"
git diff > /tmp/codespace-backup.diff 2>/dev/null || true
git merge --abort 2>/dev/null || true
if git fetch origin "$BR"; then git reset --hard "origin/$BR"; else echo "※ GitHub 에서 받지 못함 — 지금 코드로 빌드합니다"; fi
echo "코드: $(git log --oneline -1)"
if ! python3 -c "import pypdfium2, PIL, pydantic, numpy" 2>/dev/null; then
  sudo apt-get update && sudo apt-get install -y --no-install-recommends python3-pip libreoffice-writer-nogui fonts-nanum
  pip3 install --break-system-packages pypdfium2 pillow pydantic numpy
fi
(cd app/web && npm install --no-audit --no-fund && npm run build)
(cd app/server && npm install --no-audit --no-fund)
pkill -f "node src/index.js" || true
cd app/server && MDMP_PYTHON=python3 nohup node src/index.js > /tmp/mdmp-server.log 2>&1 &
sleep 2
echo "완료 — 앱 탭을 새로고침 (Ctrl+F5) 하세요 · 서버 기록: tail -30 /tmp/mdmp-server.log"
