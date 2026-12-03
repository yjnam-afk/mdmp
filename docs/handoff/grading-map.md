## 조사 결과 (읽기 전용 · 코드 수정 없음 · 서버 기동 없음)

줄 번호는 각 파일 기준입니다. 경로는 `C:/Users/aistudio/Downloads/MDMP_tablet_UX_standalone/app/` 아래입니다.

가장 중요한 세 가지:
- **D1**: 지금은 모범답안이 「기준」으로 코드 세 군데에 박혀 있습니다(지시문 · 모범답안 없으면 실행 거부 · 배포 조건).
- **D2**: 배포 시점에 루브릭을 굳히는 장치가 없습니다. 배포 뒤에도 교관 편집과 서버 기동 시 자동 옮기기가 과제 루브릭을 바꿀 수 있습니다.
- **측정 데이터**: 과제 203–219에 저장된 AI 판정은 실제 LLM 결과가 아니라 시드가 만든 것(model `seed`)이라 「이전」 값으로 쓸 수 없습니다.

---

### 1. AI 채점 흐름

**실행 경로**
- 제출 → `ai_jobs` 한 줄(`server/src/answers/model.js:68`) → `aiTick`(`server/src/grading/ai.js:85`, 5초마다 `startAiQueue` 121) → `runCompare`(ai.js:40–63) → `compareAnswer`(`server/src/grading/compare.js:142–207`).
- 수동: `POST /submissions/:id/compare`(ai.js:64). 출제 교관만 가능하고, `shownToStudent`면 409(ai.js:71).
- 호출 수: 루브릭 영역마다 1회(최대 7) + 치명적 오류 1회, 병렬(compare.js:169). 설정은 temperature 0 · timeout 120초 · max_tokens `min(8000, 900+170×항목)`(compare.js:181).
- 영역 등급은 AI가 고르지 않습니다. 항목 판정 × 가중치로 계산합니다(`verdictGrade`, `shared/mdmp.js:916–929` · compare.js:196–200).

**지시문이 지금 말하는 것**
- 시스템 글(compare.js:37–46): 「교관이 쓴 답안지(모범답안)와 학생 답안을 항목별로 비교」.
  - 핵심 내용이 같으면 일치, 일부면 부분, 미기재면 누락, 「답안지와 다른 내용 · 틀린 내용이면 상이」.
  - 정답이 하나가 아닌 항목은 「답안지와 달라도 타당하면 상이가 아니라 부분」(42–43). 타당해도 최고가 「부분」인 상한이 여기 있습니다.
  - 답안지가 (미기재)인 항목만 「학생 답안의 타당성만 보고 판정」(41).
  - 도/서식: 「답안지에 있는데 학생에게 없는 부대 · 통제수단, 위치 1 km 초과 차이」(44–45). 기준이 전부 모범답안입니다.
- 사용자 글(compare.js:53–66):
  - 항목마다 `답안지: … / 학생: …` 짝으로 줍니다(57).
  - 61: 「A 수준이면 일치, B · C 수준이면 부분, D 수준 · 어긋나면 상이」. 루브릭 수준과 비교 낱말을 섞어 놓았습니다.
  - 62: 「답안지 문서 (이 단계의 기준 …)」.
  - 64: 출력 `verdict: "일치|부분|누락|상이"`, 「일치면 note 빈 문자열」. 근거 줄이 없습니다.
- 문제지 글: `problemText`(ai.js:26–39)가 상황 · 작전지역 · 상급부대 명령(3,500자) · 적 상황(1,500자) · 우리 부대 과업(800자)을 묶고, 전체를 6,000자로 자릅니다(compare.js:154). IPB 자료(지형 · 기상)는 들어가지 않습니다.
- 치명적 오류 글(compare.js:128–138)은 이미 「답안지 (모범답안 · 참고)」라고 쓰고 있어 D1과 맞습니다.
- 탭마다 자기 탭 항목만 봅니다. 「앞뒤 단계와 모순」을 판정할 재료(임무 · 의도 · 승인 방책)가 다른 탭 호출에는 없습니다. 치명적 오류 호출만 전체를 봅니다(`FATAL_KEYS` 127).

**후처리**
- 학생 칸이 비면 무조건 누락(compare.js:189).
- 일치면 note를 지웁니다(190).
- `verdictOf`가 말 정리(114–123). 「적합」→일치, 「오류」→상이.
- 모든 항목 판정을 받지 못한 탭은 등급 제안이 없습니다(195).

**모범답안이 없을 때**
- `runCompare`가 409 「답안지가 없습니다」(ai.js:51) → 자동 대기열은 `wait_key`로 10분마다 재확인(ai.js:110–112), 화면은 「모범답안이 없습니다」(`web/src/screens/Instructor.jsx:328`).
- 탭 안에 기준 글이 하나도 없으면 그 탭은 통째로 건너뜁니다(`skipped`, compare.js:176).
- `draw.*` 항목은 모범답안 그림이 없으면 묻지 않습니다(175).
- 배포 자체가 모범답안을 다 써야 가능합니다(`publishMissing` → `keyComplete`, `server/src/tasks/author.js:221–232`).
- 모범답안이 바뀌면 2분 뒤 전부 다시 돕니다(`keyTouched`, answers/model.js:42 — answerKey.js:19, 26 · keyDraw.js:36 · keyFill.js:314, 338).

**판정 낱말(일치/부분/누락/상이)이 쓰이는 곳 전부**

| 구분 | 위치 |
|---|---|
| 정의 | compare.js:34 `VERDICTS`, 114–123 `verdictOf`, 189–190, 200(reason 글) |
| 정의 (중복) | `server/src/grading/routes.js:66` `VERDICTS` — 교관 이견 `itemNotes.v` 허용 목록(69–73) |
| 점수 | shared/mdmp.js:838 `VERDICT_SCORE` {일치 1, 부분 0.5, 누락 0, 상이 0}, 916–929 `verdictGrade`(counts 키가 네 낱말), 872–886 `learnPoints`(`x.verdict in VERDICT_SCORE`) |
| 저장 | `grades.ai`(ai.js:58) — `items[].verdict`, `areas[i].counts{네 낱말}`, `areas[i].reason` 글 |
| 저장 | `grades.item_notes[영역\|항목].v` |
| 저장 | `ai_feedback.ai_verdict` · `verdict`(db.js:183, routes.js:75–85 `logFeedback`) |
| 내보내기 | `server/src/admin/data.js:101`(items.verdict + 교관 verdict 또는 「동의」), 163–164, 233, 설명 글 25–40. 관리자 콘솔(`server/admin/admin.js`)에는 낱말 표시 없음 |
| 교관 화면 | Instructor.jsx:50(색), 153(「일치 n개」), 162, 164(「모범답안에 이 단계 내용 없음」), 208 · 214(치명적 오류 관련 항목), 283 · 290 · 312, 375–377(이견 단추), 403(학생 답 아래 모범답안 상자), 685, 690(단추 설명 「답안지(모범답안)와 항목별로 비교」), 699–705(칩), 324 · 328(알림 글) |
| 시드 | `server/src/seed/answerVary.js`(전반), `sampleEnrich.js:32–120`, `fatalFix.js`, `realAnswers.js` |
| 테스트 | `server/test/ai.test.js:16–22`(verdictOf), `echelon.test.js:49–53`(시스템 글을 글자 그대로 고정 — 지시문을 바꾸면 깨짐), `flow.test.js:317–320`(내보내기 「동의」) |

- Instructor.jsx:699는 모르는 낱말을 「부분」 색으로 그립니다. 낱말을 바꾸면 옛 결과가 잘못된 색으로 보입니다.
- 학생 결과(`server/src/tasks/release.js:77–105`)는 AI 결과를 보내지 않습니다. 학생 화면에는 판정 낱말이 없습니다.
- `stats.js`는 `ai.areas.gradeIndex`만 씁니다. 낱말과 무관합니다.
- few-shot은 없습니다. `ai_feedback`은 모으고 내보내기만 하고 지시문에 되먹이지 않습니다. `learn.js:21`은 AI 항목 판정으로 학습 포인트 기본값만 냅니다.

**PROMPT_VERSION · rubricHash · 낡음 감지**
- `PROMPT_VERSION = 'compare/2026-11-20'`(compare.js:19), `rubricHash`(ai.js:19)가 `grades.ai.run`에 남습니다(ai.js:58).
- 낡음 감지는 없습니다. `ai.run.prompt` · `ai.run.rubric`을 지금 값과 견주는 코드가 서버 · 웹 어디에도 없습니다.
- 루브릭을 바꿔도(`PUT /tasks/:id/rubric`) 대기열에 다시 넣지 않습니다.
- `rubricHash`는 이름 · 가중치 · 설명 · 수준 · fatal만 넣고 `itemW`는 빠져 있습니다.

---

### 2. 루브릭 수명 주기 (D2)

**생성**
- 템플릿을 복사합니다: `POST /tasks` → `defaultRubric(type, unit)`(author.js:90, `server/src/grading/rubrics.js:103–114`). 그 유형의 첫 템플릿 + `from{id,name}`, 중대 · 연대면 문장 치환(`rubricFor`).
- 템플릿을 고쳐도(rubrics.js:127–136) 과제로 번지지 않습니다. 이 부분은 D2와 맞습니다.
- 시드는 `RUBRIC_DEFAULT`를 직접 넣습니다(seed.js:309–312).

**상태**
- `draft` → `scheduled` / `open`(`POST /tasks/:id/publish`, author.js:234–249) → `closed`(tasks/model.js:41, author.js:257) → `released`(release.js:59) ↔ `unrelease` → `closed`(release.js:68).
- `unpublish`는 scheduled → draft(author.js:250).
- `isBeforeOpen` = draft · scheduled(tasks/model.js:75).
- `gradingStarted` = 1차 채점에 교관이 무엇이든 남김. AI만 있는 줄은 제외(tasks/model.js:15–16).

**배포 뒤에도 루브릭이 바뀌는 경로 — 지금 배포 시점 고정은 없음**

| 경로 | 위치 | 막는 조건 | D2 위반 |
|---|---|---|---|
| 교관 편집 | routes.js:146–156 `PUT /tasks/:id/rubric` | `released` 또는 `gradingStarted`일 때만 409 | 진행 중 · 마감 과제는 제출 답안과 AI 판정이 있어도 교관이 채점을 시작하기 전이면 바꿀 수 있음. 화면 잠금도 같은 조건(`web/src/screens/InstAuthor.jsx:234`, `instAuthor/TaskRubric.jsx`) |
| 유형 변경 | author.js:165–167 | `!live`(draft · scheduled) | scheduled(이미 배포 · 사전 열람 가능)에서 통째로 교체 |
| 작전 부대 변경 | author.js:171–181 | `!live` + 학생 답안 없음 + 미편집 | scheduled에서 교체 |
| 기동 시 옮기기 | rubrics.js:28–35 `order7`, 40–56 `levels16`, 62–71 `toDefault1203` | `!gradingStarted && !touched`(touched = 제출됨 또는 채점 줄 있음) | 상태를 보지 않음. 배포된 과제라도 제출 전(학생이 작성 중 포함)이면 수준 문장 · 설명 · 가중치를 바꿈 |
| 기동 시 옮기기 | rubrics.js:74–97 `split56` | 조건 없음 | 6→7영역, 총점 보존. 구조 변환이라 성격이 다름 |

- 옮기기는 서버를 켤 때마다 `setupRubricTemplates`(rubrics.js:11–24, `server/src/index.js:22`)에서 돕니다.
- DB 사본 관찰: released 과제 121개는 옛 가중치 10/30/20/20/5/5/10, closed인데 제출이 없는 과제 5개(id 5, 224, 225, 227, 230)는 새 가중치 5/20/40/10/5/5/15입니다. 옮기기 탓인지 옮긴 뒤에 만든 과제인지는 DB만으로 가릴 수 없습니다.

**루브릭 밖에 있어서 굳지 않는 채점 기준 (코드 상수)**
- `ITEM_WEIGHT_DEFAULT`(mdmp.js:893–901): `cleanRubric`이 기본값과 다른 `itemW`만 저장합니다(943). 코드 기본값을 바꾸면 배포된 과제의 AI 등급 계산이 바뀝니다.
- `VERDICT_SCORE`, `GRADES` / `CUTS`(319–320), `FATAL_ITEMS`(840), `ORDER_EVAL`(501–).
- 7단계에 평가표 줄을 기준으로 쓰려면 `ORDER_EVAL`도 과제에 함께 굳혀야 D2가 성립합니다.

**`P(t.rubric, RUBRIC_DEFAULT[type])` 폴백을 읽는 곳**
- 서버: grading/ai.js:54, routes.js:37 · 95, learn.js:16 · 84, model.js:39, stats.js:27, tasks/model.js:20(`taskRow`), release.js:20 · 83 · 120, author.js:228(`defaultRubric` 폴백), rubrics.js:98 · 105 · 132(템플릿).
- 서버(폴백이 `{}` 또는 null): admin/data.js:79 · 148 · 227, seed/fatalFix.js:14, realAnswers.js:12.
- 웹: Instructor.jsx:69, InstAuthor.jsx:58, InstLearn.jsx:102, InstQueue.jsx:186.
- `tasks.rubric`은 NOT NULL(db.js:26)이라 폴백은 JSON이 깨졌을 때만 걸립니다. 다만 걸리면 그때의 코드 기본값을 따라갑니다.

**D2 구현 제안**
- publish(author.js:246) 때 스냅숏을 저장합니다. 예: `tasks.rubric_pub` = 루브릭 + 풀어 쓴 itemW 전체 + 평가표 줄 + 시각 · 해시.
- unpublish 때 해제합니다.
- 읽는 곳을 모두 `rubricOf(t)` 하나로 모읍니다. 배포 뒤에는 스냅숏만 읽습니다.
- `PUT rubric`과 옮기기 3종은 `isBeforeOpen` + 스냅숏 없음일 때만 허용합니다.
- 이미 배포된 과제는 기동 시 현재 `tasks.rubric`을 그대로 스냅숏으로 굳힙니다(한 번).
- `rubricHash`에 itemW를 넣습니다.

---

### 3. 답안 항목 분류 제안 (answerItems 키 · mdmp.js:216–316, 도/서식 `server/src/grading/drawText.js:60–70`)

| 키 | 이름 | 분류 | 판정 기준 |
|---|---|---|---|
| rcv.guide | 지휘관 최초 계획지침 | 판단 | 루브릭 1영역 · 문제지 상황 |
| rcv.time | 최초 시간사용계획 (수령 · H시) | 사실 | 상급부대 명령 시각과 일치 |
| rcv.wno | 준비명령 | 사실 + 형식 | 상급 임무 반영 · 요소 누락 |
| msn.specified | 명시과업 | 사실 | 명령에 명시된 과업과 일치 |
| msn.must / msn.mustNot | 준수 · 금지사항 | 사실 | 명령의 제한사항 |
| msn.essential | 필수과업 | 판단 (사실 제약) | 명시 · 추정 과업에서 도출 · 상급 의도 달성 |
| msn.implied | 추정과업 | 판단 | 임무 · 상황에서 타당하게 추정 |
| msn.tmt | 전술임무과업 · 목적 | 판단 | 임무와 정합 |
| msn.facts | 사실 및 가정 | 사실(사실) + 판단(가정) | 사실은 문제지 일치 · 가정은 타당성 |
| msn.mission | 임무진술 | 형식(5요소) + 사실(누가 · 언제 · 어디) | 요소 누락 · 명령과 일치 |
| msn.problem / msn.intent / msn.guide2 / msn.ccir | 문제규정 · 최초 의도 · 수정 지침 · CCIR | 판단 | 상급 의도에 내포 · 상황 적합 |
| coa.cp.N | 상대적 전투력 비교 | 사실(피아 전력 수치) + 판단(평가) | 문제지 전력과 일치 · 평가 타당 |
| coa.cells.k / coa.concept.k | 작전의 틀 · 작전개념 | 판단 | 임무 · 의도 달성 · 방책 간 차별성 · 실행 가능 |
| draw.org | 전투편성 | 판단 (배속부대는 사실) | 배속 · 파견이 명령과 일치 · 편성 타당 |
| draw.friendly · fire · intel · obstacle · sustain | 기동 · 화력 · 정보 · 방호 · 지속지원 도식 | 판단 | 작전개념과 정합 · 작전지역 안 |
| draw.c2 | 지휘통제 | 사실(상급 부여 통제수단) + 판단(자체) | 부여된 전투지경선 · 통제선 반영 · 자체 통제수단 타당 |
| draw.enemy / draw.enemyW | 적 방책 | 교관 제공이면 채점 제외 | 가중치 0 권장 (출제 설정 `enemyLayer` 확인 필요) |
| war.setup | 워게임 설정 | 형식 (고르기) | 가중치 0 후보 |
| war.rows.k.i / war.revised.k | 기록표 · 보완된 방책 | 판단 | 행동–대응–역대응 논리 · 방책과 정합 |
| war.sync · fire · sust · etc | 도표류 | 가중치 0 (지금도 묻지 않음) | — |
| dec.pros.k / dec.crit / dec.recommend | 장단점 · 비교표 · 건의 | 판단 | 근거가 비교 결과와 이어짐 |
| dec.total / dec.approved | 총계 · 승인 번호 | 가중치 0 (계산값) | — |
| dec.decision / dec.adjust | 결심 · 조정 보완 | 판단 | 4 · 5단계와 정합 |
| ord.head | 표제 | 형식 | 9요소 누락 |
| ord.situation | 1. 상황 | 사실 | 상급 명령과 일치 (IPB 부분 제외) |
| ord.mission | 2. 임무 | 사실 + 형식 | 2단계 임무진술 · 명령과 일치 |
| ord.intent / ord.keytasks / ord.endstate / ord.concept / ord.subTasks | 3항 | 판단 | 승인 방책 · 상급 의도와 정합 |
| ord.coord | 협조지시 | 사실(부여 통제수단 · 시간) + 판단 | |
| ord.sustain / ord.c2 | 4 · 5항 | 형식 + 판단 | 요소 누락 · 상황 적합 |
| ord.annex | 부록 | 가중치 0 | — |

- 구현은 `ITEM_KIND = { 키: 'fact' | 'judge' | 'form' | 'mixed' }`를 shared에 두고, 종류별 지시문 한 줄을 붙이는 방식을 권합니다. 이것도 D2 스냅숏에 포함해야 합니다.
- 「사실」 항목은 문제지와 대조합니다. 모범답안은 「판단」 항목에서만 「타당한 답의 한 예」로 제시합니다.

---

### 4. 위험과 측정 데이터

**위험**
1. **후한 판정**: 사내 AI는 그럴듯한 글을 「충족」으로 주기 쉽습니다. 근거 줄을 모든 판정에 요구해야 하는데, 지금은 일치면 note를 지웁니다(compare.js:190).
2. **사실 대조 재료 부족**: 문제지가 6,000자(명령 3,500 · 적 1,500)로 잘리고 IPB · 별지가 없습니다. 모범답안을 기준에서 내리면 「사실」 항목의 근거가 잘린 문제지뿐입니다. 사실 항목에는 모범답안 값도 「문제지에서 뽑은 값」으로 계속 주는 편이 안전합니다.
3. **도/서식**: 지금은 「모범답안에 있는데 학생에게 없음 · 1 km 차이」가 유일한 기준입니다. 타당성 기준(작전지역 안 · 작전개념과 정합 · 부여 통제수단 반영)으로 바꾸면 좌표 판단이 약한 LLM에게 가장 흔들릴 부분입니다.
4. **단계 간 정합**: 탭 호출이 자기 탭만 봅니다. 임무진술 · 의도 · 승인 방책 요약을 뒤 탭에 넘겨야 합니다.
5. **고정 효과(앵커링)**: 항목마다 `답안지: / 학생:` 짝(57)을 유지하면 계속 비교합니다. 예시를 따로 떼고 61줄의 「A 수준이면 일치…」를 고쳐야 합니다.
6. **낱말 교체의 저장 데이터 문제**:
   - 옛 `grades.ai`(낱말 · counts 키 · reason 글)가 `VERDICT_SCORE`에 없으면 `learnPoints`와 화면 색에서 떨어져 나갑니다.
   - `routes.js:66` 허용 목록을 바꾸면 옛 교관 이견 `v`가 다음 저장 때 소리 없이 지워지고 `ai_feedback`이 다시 쓰입니다.
   - 옛→새 별칭 표와 `verdictOf` 정규식이 필요합니다. 「부분 충족」 · 「미충족」이 「충족」에 먼저 걸리지 않게 순서를 잡아야 합니다.
7. **흔들림 감지 수단 없음**: 낡음 표시가 없어 옛 방식 결과와 새 결과가 섞여도 화면에서 구분되지 않습니다. `ai.run.prompt`로 「옛 방식 판정」 표시를 다는 것을 권합니다.
8. **모범답안 없는 과제**: D1대로면 모범답안 없이도 돌 수 있어야 합니다. 지금은 ai.js:51 · compare.js:175–176 · author.js:231 세 군데가 막습니다. 어디까지 풀지는 결정이 필요합니다.

**측정에 쓸 데이터** (DB 사본 `scratchpad/data10/mdmp.sqlite` — sqlite 파일만 복사)
- **과제 203–219 (각 6답안, 모두 released · 채점 완료)**: 저장된 AI 판정의 model이 전부 `seed`입니다. `answerVary.js`가 「어디를 바꿨는지」로 만든 합성 판정이라 「이전」 기준선이 아닙니다. 과제 100–219의 120개가 모두 같습니다.
  - 대신 정답지로 쓸 수 있습니다. 바꾼 항목(H시 오기, 전투력비 오산, 방책 2 = 방책 3 복사, 의도 불일치 등)과 치명적 오류 태그가 알려져 있습니다.
  - 새 지시문이 틀린 항목을 여전히 잡는지(후함 검사)와, 모범답안과 글자가 같은 항목을 「충족」으로 주는지를 셀 수 있습니다.
  - 이전 · 이후를 견주려면 현재 지시문으로도 한 번 실제로 돌려야 합니다.
  - `POST …/compare`는 공개 · 채점 완료 답안에 409입니다. 사본에서 `POST /tasks/:id/unrelease`(release.js:68)를 먼저 하거나, 스크립트에서 `compareAnswer`를 직접 불러야 합니다.
  - 이 과제들의 교관 등급은 시드가 AI 영역 등급 ±1로 만든 것(seed.js:351)이라 독립된 기준이 아닙니다.
- **과제 1–4 (93답안)**: 실제 gemma 판정이고 `run`은 비어 있습니다(11-20 이전).
  - 합계: 일치 4,540 · 부분 1,064 · 누락 89 · 상이 63.
  - note에 「타당」이 든 항목이 468개입니다. 「다르지만 타당 → 부분」 상한에 걸린 건수로, D1 효과가 가장 직접 드러나는 곳입니다.
  - 과제 1은 released, 2–4는 closed라 2–4는 바로 다시 돌릴 수 있습니다. 교관 이견은 `ai_feedback`에 gemma 11건이 있습니다.
- **과제 231 · 232**: gemma, `compare/2026-11-20`, 각 1답안.
- **호출량**: 답안 하나에 최대 8회(7탭 + 치명적 오류)입니다. 203–219 전부(102답안)는 약 800회 × 2(이전 · 이후)이므로 과제 3–4개 표본을 권합니다.
- **비교 지표**: 항목별 판정 분포, 「타당」 항목이 부분 → 충족으로 옮겨 간 수, 시드가 심은 오류 항목의 검출률, 영역 등급 변화, 같은 답안 2회 실행 일치율.