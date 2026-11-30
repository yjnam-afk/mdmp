# MDMP GitLab 배포

대상: `https://igcs.infiniq.ai:7779`. 기존 GCS 8445와 별도 Compose 프로젝트
`mdmp-prod`를 사용한다. AI만 기존 `http://10.100.110.54:9021`의
`qwen3.8-flash-next`를 공유한다. 자동 AI 채점은 기본 꺼짐이며 수동 AI는 켜져 있다.

## 저장소와 디렉터리

저장소: `https://git.dev-aistudio.com/ai-serv/trend/add.git`

**배포 브랜치는 `main`이다. 현재 GitLab 기본 브랜치 `develop`은 README만 있으므로
브랜치를 생략하지 않는다.** 배포할 커밋을 기록하고 해당 커밋으로 빌드한다.

```text
/home/sgchoi/mdmp-prod/
  repo/                  GitLab clone (main 또는 특정 커밋)
  .env                   비밀번호와 서비스 설정, 권한 600
  git-credentials        이 프로젝트의 read_repository 배포 토큰, 권한 600
  tls/tls.crt            전체 인증서 체인
  tls/tls.key            개인키, 권한 600
  backups/               전체 데이터 백업
```

GitLab 프로젝트의 읽기 전용 Deploy Token (`read_repository`)으로 HTTPS clone한다.
개인 액세스 토큰을 서버에 복사하지 않는다. 토큰은 저장소와 로그에 넣지 않는다.
초기 담당자는 배포 토큰 만료일을 기록하고 만료 전에 교체한다. 인증 파일에는 URL
인코딩한 `https://<deploy-user>:<deploy-token>@git.dev-aistudio.com/ai-serv/trend/add.git`
한 줄을 저장한다. `credential.useHttpPath=true`와 이 파일 전용 credential helper를
사용해 다른 프로젝트에 인증을 재사용하지 않는다.

```sh
mkdir -p /home/sgchoi/mdmp-prod/tls /home/sgchoi/mdmp-prod/backups
chmod 700 /home/sgchoi/mdmp-prod
cd /home/sgchoi/mdmp-prod
# git-credentials 파일을 안전하게 준비한 뒤:
git -c credential.helper='store --file=/home/sgchoi/mdmp-prod/git-credentials' \
    -c credential.useHttpPath=true clone --branch main \
    https://git.dev-aistudio.com/ai-serv/trend/add.git repo
git -C repo config credential.helper 'store --file=/home/sgchoi/mdmp-prod/git-credentials'
git -C repo config credential.useHttpPath true
cp repo/deploy/.env.example .env
chmod 600 .env git-credentials
```

`.env`의 `MDMP_DEMO_PASSWORD`와 `MDMP_INIT_PW`를 서로 다른 무작위 12~16자
영문/숫자로 설정한다. 새 DB에는 시연 과제와 계정이 생성되지만 개발용 `1234`는
사용하지 않는다. `inst01`은 교관/관리자, `stu03`은 시연 학생이다. 빠른 로그인은
꺼져 있다. 비밀번호 변경 후 `.env` 값을 바꾸어도 기존 DB 계정 암호는 바뀌지 않는다.

## 최초 빌드와 전환

현재 유효한 도메인 인증서 체인과 키를 전용 `tls/`에 배치한다. 기존 GCS 폴더를
직접 마운트하지 않는다. 복사한 인증서는 자동 갱신되지 않으므로 만료 전에 갱신한다.

```sh
cd /home/sgchoi/mdmp-prod/repo
git fetch origin main
git checkout --detach origin/main
git rev-parse HEAD
sh deploy/compose.sh config --quiet
sh deploy/compose.sh build app
# 외부 포트 없이 앱 먼저 시작. 기존 7779 테스트 서버는 계속 동작한다.
sh deploy/compose.sh up -d app
sh deploy/compose.sh ps
sh deploy/compose.sh exec -T app node -e \
  "fetch('http://127.0.0.1:8787/api/build').then(r=>r.json()).then(console.log)"
```

앱이 healthy이고 내부 화면/로그인 검증을 통과하면 기존 **테스트 컨테이너만**
중지한다. GCS 또는 Qwen 컨테이너를 중지하지 않는다.

```sh
docker stop mdmp-portcheck-7779   # 최초 전환에만 해당
sh deploy/compose.sh up -d gateway
curl -fsS https://igcs.infiniq.ai:7779/api/build
```

학생 `/`, 교관 `/inst/`, 관리자 `/admin/`, 로그인·저장·실시간 알림·지도·문서
가져오기·수동 AI를 확인한다. `MDMP_INST_PORT=0`이므로 8788로 이동하지 않는다.
AI와 지도 요청은 앱 컨테이너에서 외부 서비스로 나가므로 전용 Docker 네트워크가
모든 외부 접속을 차단하는 보안 경계는 아니다.

회귀 테스트는 운영 DB와 별도인 임시 DB로 실행한다. **배포 Compose 서비스에서
seed 명령을 실행하지 않는다.**

```sh
REV=$(git rev-parse --short=12 HEAD)
docker run --rm --network none --cpus 4 --memory 4g \
  -e NODE_ENV=test -e MDMP_LLM_URL= -e MDMP_AUTO_AI=0 \
  -v "$PWD/app/web/src:/app/web/src:ro" \
  mdmp-app:$REV node --test --test-concurrency=1 \
  test/deployment.test.js test/auth.test.js test/routes.test.js
```

경로 일치 검사는 웹 원본을 읽으므로 위 읽기 전용 마운트가 필요하다. 운영 이미지에는
웹 빌드 결과만 포함한다. 전체 테스트를 실행할 때는 `MDMP_AUTO_AI=0`을 빼고
`node --test --test-concurrency=1`을 사용한다. 테스트 컨테이너의 `--network none`은
실제 외부 AI 접속을 막고 테스트가 띄운 loopback 모의 서버만 허용한다.

## 업데이트와 복구

업데이트 전 현재 커밋과 이미지 태그를 기록하고 DB와 파일을 백업한다. 이후
`git fetch origin main` → 배포 커밋 checkout → `sh deploy/compose.sh build app` →
`sh deploy/compose.sh up -d` 순서로 진행한다. nginx는 Docker DNS를 재조회하므로
앱 재생성으로 IP가 바뀌어도 새 주소를 찾는다. 짧은 재시작 시간은 발생할 수 있다.

일반 앱 롤백은 이전 커밋으로 checkout하고 이전 이미지로 `up -d --no-build` 한다.
DB 스키마 호환성이 없으면 전체 백업 복구가 필요하다. 최초 전환 실패 시에는
MDMP gateway만 중지하고 `docker start mdmp-portcheck-7779`로 테스트 응답을 복원한다.

```sh
# 일관된 전체 백업: 앱을 잠시 멈추므로 요청이 중단된다.
mkdir -p ../backups
umask 077
sh deploy/compose.sh stop app
docker run --rm --network none -v mdmp-prod_data:/data:ro \
  --entrypoint tar nginx:1.27-alpine -czf - -C /data . \
  > ../backups/mdmp-$(date +%Y%m%d-%H%M%S).tgz
sh deploy/compose.sh start app
```

내장 일일 백업은 SQLite만 보관한다. 위 전체 백업은 `hqimg` 등 파일도 포함한다.
데이터는 `mdmp-prod_data`에 남는다. **`down -v`와 전역 Docker prune은 사용하지 않는다.**

## 운영 범위

- 「AI로 빈 칸 채우기」는 버튼 이름만 유지한다. 문서의 선택된 부대명·과업과 상황·협조지시를
  해당 빈 칸에 복사하며 기존 입력과 저장된 문서는 보존한다. AI 요청과 도식 생성은 실행하지 않는다.
  원문에 대응 값이 없는 항목은 빈 칸으로 남겨 직접 작성한다.

- 문서 재업로드 시 파일 내용과 처리 코드가 같은 본문 추출 결과를 재사용한다. 그림 처리 결과는
  이미지 내용·본문·설정·참조 자료·모델까지 같고 전체 그림 처리가 성공한 경우에만 재사용한다.
  캐시는 데이터 볼륨의 `import-cache/`에 저장하며 7일, 128개, 총 512MB 이내로 관리한다.
  캐시를 읽거나 쓰지 못하면 일반 처리로 돌아간다. 문서 메뉴의 「도식을 지도에 겹치기」는
  캐시를 건너뛰고 다시 판독한다. 처음 읽는 문서는 두 그림을 준비하되 AI 요청은 앱 전체에서
  최대 4개로 제한하여 다음 그림의 대기를 줄인다.

- 외부 공개는 7779 하나. 앱 8787/8788은 호스트에 공개하지 않는다.
- 앱 CPU 4 / RAM 4GB, nginx CPU 0.5 / RAM 128MB. 실제 부하에 따라 조정한다.
- 자동 채점 `MDMP_AUTO_AI=0`으로 초기 샘플의 대기열이 공유 Qwen을 호출하지 않는다.
- SSE 요청의 토큰 쿼리는 로그에 남기지 않는다. 파일 접근 로그는 배포 시 끄며
  nginx/Docker 로그는 크기를 제한한다. 데이터·타일 캐시는 별도로 용량을 점검한다.
- MDMP nginx는 GCS Cookie와 Set-Cookie를 앱과 브라우저 사이에 전달하지 않는다.
  같은 호스트의 포트 분리는 브라우저 쿠키의 완전한 격리는 아니다.
- 인증서 만료/갱신과 배포 토큰 만료를 담당자가 관리한다. 갱신 후 MDMP gateway만
  재시작한다. 다른 프로젝트의 인증서나 설정을 덮어쓰지 않는다.
- 운영 자동화/CI Runner는 구성하지 않는다. 이 절차로 다른 담당자가 수동 배포할 수 있다.
