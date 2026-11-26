# MDMP 작전명령 훈련 앱

GitLab `main` 기준 HTTPS 서버 배포 및 인수인계 절차: [deploy/README.md](deploy/README.md).

보병학교 MDMP 작전명령 작성 훈련용 앱입니다. 학생장교가 태블릿에서 1~7단계 답안을 쓰고, 교관이 출제 · 채점 · 결과 공개 · 학습자료 공개를 합니다.

개발 문서는 [app/README.md](app/README.md), 검수 점검표는 [app/qa/QA-checklist.md](app/qa/QA-checklist.md) 에 있습니다.

## 접속 정보

서버를 켠 PC 의 주소로 접속합니다. 같은 망의 태블릿 · PC 에서는 `localhost` 자리에 그 PC 의 IP 를 넣습니다.

포트는 고정이 아닙니다. 아래는 기본값이고, 서버를 켤 때 `PORT` (학생 · 관리자) · `MDMP_INST_PORT` (교관) 로 바꿀 수 있습니다. 바꿨다면 그 번호로 접속합니다.

| 누가 | 주소 | 비고 |
|---|---|---|
| 학생 | `http://<서버 주소>:8787/` | 태블릿 세로 화면 기준 |
| 교관 | `http://<서버 주소>:8788/inst` | 출제 · 채점 · 결과 공개 · 학습자료 (`:8787/inst` 로 열어도 이쪽으로 넘어갑니다) |
| 관리자 | `http://<서버 주소>:8787/admin` | 계정 · 데이터 관리 (PC) |

> 상시 켜 두는 공용 서버 주소는 아직 정해지지 않았습니다. 정해지면 이 표의 `<서버 주소>` 를 그 주소로 바꿉니다.

### 시험용 계정 (예시 데이터)

서버를 처음 켜면 예시 과제 · 답안 · 채점이 함께 들어갑니다. 비밀번호는 모두 `1234` 입니다.

| 역할 | 아이디 | 설명 |
|---|---|---|
| 교관 (관리자) | `inst01` | 관리자 웹도 이 계정으로 로그인 |
| 교관 | `inst02` | |
| 학생 | `stu03` | 과제 상태별 예시가 모여 있는 시연 학생 |
| 학생 | `stu01` ~ `stu30` | |

실제 군번 · 개인정보는 넣지 않습니다. 예시 데이터를 처음 상태로 되돌리려면 `cd app/server && npm run seed` (DB 를 지우고 다시 만듭니다).

## 서버 켜기

Node.js 22 이상이 필요합니다.

```
cd app/web && npm install && npm run build      # 화면 빌드
cd app/server && npm install && npm start       # http://localhost:8787
```

윈도우에서는 `app/start-server.cmd` 를 실행하면 서버가 켜지고, GitHub 에 새 코드가 올라오면 받아서 다시 빌드 · 재시작합니다.

자주 쓰는 설정 (환경 변수):

| 변수 | 뜻 |
|---|---|
| `PORT` | 학생 · 관리자 포트 (기본 8787) |
| `MDMP_INST_PORT` | 교관 포트 (기본 `PORT` + 1 = 8788 · `PORT` 와 같게 주면 한 포트로 합칩니다) |
| `MDMP_VWORLD_KEY` | 배경지도 (VWorld) 인증키 — **코드에 든 기본 키는 만료되었습니다.** 새 키를 넣지 않으면 지도에 음영 지형만 보입니다 |
| `MDMP_LLM_URL` | 사내 AI 서버 주소 (AI 비교 · 자동 AI 채점 · 모범답안 채우기). 사내망에서만 닿습니다 |
| `MDMP_DEMO_LOGIN=1` | 로그인 화면에 빠른 로그인 단추 (개발 · 시연용) |

## 안드로이드 앱 (APK)

앱은 둘입니다: 「MDMP 학생」 · 「MDMP 교관」. 한 태블릿에 둘 다 설치할 수 있습니다.

- **APK 파일은 아직 이 저장소에 올라와 있지 않습니다.** 올리면 이 저장소의 Releases 에 두고 여기에 링크를 적습니다.
- 직접 만들기: JDK 와 Android SDK 가 설치된 PC 에서

  ```
  cd app/web && npm install && npm run android
  ```

  결과물은 `app/web/android/app/build/outputs/apk/<student|instructor>/release/` 에 생깁니다. 서명은 `app/web/android/keystore.properties` 가 있을 때만 됩니다 (서명 열쇠는 저장소에 넣지 않습니다).
- 설치한 뒤: 로그인 화면 아래의 「서버 주소」 를 눌러 `http://<서버 주소>:<포트>` 를 넣습니다 (기본 8787). 화면은 서버에서 자동으로 최신으로 받아 옵니다 (APK 를 다시 깔 필요 없음).
- APK 없이 쓰기: 태블릿 브라우저 (크롬) 로 위 접속 주소를 열어도 같은 화면입니다.

## 검수

```
cd app/server && npm test       # 서버 자동 시험
cd app/server && npm run qa     # 화면 오류 · 세로 넘침 · 빈 화면 단추 · 저장 왕복 (서버가 켜져 있어야 함)
```
