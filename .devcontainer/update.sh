#!/usr/bin/env bash
# Codespaces 최신화 — GitHub 의 최신 코드 받기 · (처음이면) 문서 가져오기 도구 설치 · 화면 빌드 · 서버 다시 켜기.
# 실행: bash .devcontainer/update.sh   (Codespace 를 켤 때마다 저절로도 돈다 — devcontainer.json postStartCommand)
set -e
cd "$(dirname "$0")/.."
git pull --ff-only || echo "※ git pull 실패 (고친 파일이 있으면 그대로 둠) — 지금 코드로 빌드합니다"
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
