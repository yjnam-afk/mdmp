# MDMP 서버 + 화면 단일 이미지 (개발 서버용)
#   빌드 (app/ 에서):  docker build -t mdmp .
#   실행:             docker compose up -d   (docker-compose.yml 참고)
#
# 1단계 web: app/web 에서 npm ci && npm run build → web/dist-app (학생 · 교관 앱 · 교관 브라우저 세 묶음)
# 2단계 runtime: app/server 를 node src/index.js 로 실행 (PORT 8787 · 교관 브라우저 MDMP_INST_PORT 8788)
#   - DB 는 node:sqlite (Node 내장, 네이티브 모듈 없음) → Node 24 필요
#   - server/py 스크립트 (문서 가져오기 · 작전지역 분석 · 그림 판독) 용 Python 3 + py/requirements.txt 를 /opt/venv 에
#   - 자동 업데이트 (tools/auto-update.mjs, git pull) 는 넣지 않음: 컨테이너는 이미지를 다시 빌드해서 갱신
#   - DOC · DOCX · HWP 가져오기용 LibreOffice 는 크므로 기본 제외 (--build-arg WITH_LIBREOFFICE=1 로 포함). 없으면 PDF · HWPX 만 읽음

ARG NODE_IMAGE=node:24-trixie-slim

# ── 1단계: 화면 빌드
FROM ${NODE_IMAGE} AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
# 화면이 ../../shared 를 import 하므로 web 과 같은 높이에 둔다
COPY shared /app/shared
COPY web ./
RUN npm run build

# ── 2단계: 서버 실행
FROM ${NODE_IMAGE} AS runtime
ARG WITH_LIBREOFFICE=0
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
 && if [ "$WITH_LIBREOFFICE" = "1" ]; then apt-get install -y --no-install-recommends libreoffice-writer-nogui fonts-noto-cjk; fi \
 && rm -rf /var/lib/apt/lists/*

# Python 패키지 (server/py/requirements.txt) — runPython 은 MDMP_PYTHON 을 먼저 본다
COPY server/py/requirements.txt /tmp/requirements.txt
RUN python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir -q -r /tmp/requirements.txt \
 && rm /tmp/requirements.txt

WORKDIR /app/server
ARG SOURCE_REVISION=unknown
LABEL org.opencontainers.image.revision=$SOURCE_REVISION
COPY --chown=node:node server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node shared /app/shared
COPY --chown=node:node server ./
COPY --from=web --chown=node:node /app/web/dist-app /app/web/dist-app

# 데이터 (DB · 백업 · 타일 캐시 · access.log) 는 server/data 한 곳 — access.log 가 server/data 고정이라 MDMP_DATA_DIR 도 같은 곳으로
RUN mkdir -p /app/server/data && chown -R node:node /app/server/data

ENV NODE_ENV=production \
    TZ=Asia/Seoul \
    PORT=8787 \
    MDMP_INST_PORT=8788 \
    MDMP_DATA_DIR=/app/server/data \
    MDMP_PYTHON=/opt/venv/bin/python
USER node
VOLUME ["/app/server/data"]
EXPOSE 8787 8788
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/build').then(async r=>process.exit(r.ok&&(await r.json()).build?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/index.js"]
