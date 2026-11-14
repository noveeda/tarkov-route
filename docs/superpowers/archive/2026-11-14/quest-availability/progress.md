# SDD ledger — plan: docs/superpowers/plans/2026-11-14-quest-availability.md
Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (3장 목표, 2장 2단계)
Baseline: vitest 43 files / 631 tests pass (main data copied, npm ci)
Pre-flight: T1 TaskGraph → T2 questState consumes TaskNode.requires/loyalty/faction/minPlayerLevel (match). T2 Profile → T3 storage (match). T2+T3 → T4 UI (match).
Ruling: "지역 분류(지금 기능)"은 앱 화면에 없다(quest-regions.json은 데이터만, src에서 안 씀) — 필터는 검색과만 함께 적용 — 틀리면 지역 필터를 따로 붙여야 함
Ruling: TaskNode.maps = task.map + objectives[].maps의 normalizedName(중복 제거, 지역 분류와 같은 규칙) — 플랜은 출처를 정하지 않음 — 틀리면 표시용 맵 목록만 달라짐
Ruling: executing-plans task-start/task-done 스크립트는 "### Task N" 제목만 읽어 이 계획(작업 N)에서 못 씀 — BASE는 git rev-parse로 직접 기록, 완료 줄은 vitest 전체 결과를 직접 적음 — 틀리면 원장 형식만 다름
Task 1: 실데이터 퀘스트 503개, 선행 조건 222개, 없는 선행 id 경고 0개. build:data SHARED에 build-task-graph 추가, npm run build:taskgraph
Task 1: complete (commits e57cc0d..272277e, tests: npx vitest run → 44 files / 638 passed; tsc -b ok)
Task 2: Ruling: 일괄 완료는 status가 complete만인 조건만 따라감(active|complete도 따라가지 않음) — 플랜 "complete 조건으로 이어진"을 좁게 읽음. active만 요구하던 선행은 아직 진행 중일 수 있다 — 틀리면 사용자가 그 선행을 따로 체크해야 함
Task 2: Ruling: 잠금 이유 need는 가장 쉬운 상태(active > complete > failed). 문구에 선행 이름을 붙임("선행 퀘스트를 받으면 열림: <이름>") — 무엇을 받아야 하는지 보여야 함 — 틀리면 문구만 바꿈
Task 2: Ruling: 그래프에 없는 퀘스트는 수락 가능 — 판정 근거 없음 — 틀리면 그런 퀘스트가 위로 올라옴
Task 2: complete (commits 272277e..46876d5, tests: npx vitest run → 45 files / 649 passed; tsc -b ok)
Task 3: Ruling: 기존 저장 시험(진행 키 정확 비교)에 acceptedTaskIds·profile 기대값을 더함 — 진행 키 형식이 넓어진 것이 이번 작업 — 틀리면 없음
Task 3: Ruling: profile 검사: 레벨 1 이상 정수, 진영 USEC/BEAR, 우호도 1~4 정수만 남기고 그 값만 버림(나머지 진행 기록은 살림) — 틀리면 이상한 값이 안내 없이 사라짐
Task 3: complete (commits 46876d5..03a1990, tests: npx vitest run → 45 files / 660 passed; tsc -b ok)
Task 4: 데이터 관찰: 원본 tasks.json 503개 중 minPlayerLevel 0이 268개, 선행 조건 없는 퀘스트 300개(예: 퍼니셔 - 파트 1 Lv0·선행 없음). 그래서 빈 진행 상황에서 수락 가능이 많다(전체 300 수락 가능 / 203 잠김). 코드 문제 아님, 사용자에게 알림
Task 4: Ruling: questList(view.ts)는 questRows로 바뀌어 쓰는 곳이 없어 지움(검색 시험은 questFilter 시험으로 옮김) — 내 변경이 만든 고아 — 틀리면 없음
Task 4: Ruling: 순수 도우미는 새 파일 src/app/questFilter.ts(계획 표에 없음) — QuestPanel은 tsx라 시험하기 어려움 — 틀리면 파일 위치만 다름
Task 4: Ruling: 받음 취소하면 루트 선택에서도 뺌(선택 ⇒ 진행 중 유지), 행 "완료"는 기존 markTaskCompleted(선택·완료 목표 정리), 완료 취소·창의 완료는 setCompleted(선택·루트 안 건드림) — 계획이 정하지 않음 — 틀리면 버튼 동작만 바뀜
Task 4: Ruling: 진영으로 숨긴 퀘스트는 목록·개수·진행 상황 창에서 모두 뺌 — Review Focus 4 "숨긴다" — 틀리면 반대 진영 퀘스트를 잠김으로 보여야 함
Task 4: 관찰: Orca 브라우저 viewport 강제(1920×1080)에서는 orca click이 좌표가 어긋나 버튼에 닿지 않음(이벤트 0). 원래 크기에서는 같은 클릭이 동작 — 앱 문제 아님. 캡처는 JS click으로 조작
Task 4: complete (commits 03a1990..7b5efd7, tests: npx vitest run → 46 files / 672 passed; tsc -b, oxlint, npm run build ok). 캡처: 가로 빈 진행(쇼라 수락 가능 48·잠김 31), 레벨15·BEAR·Key to the City 일괄 완료(완료 10), 잠김 칩, 세로 목록·창. 사용자 확인 대기
Task 5: 사용자 판정(2026-11-14) "괜찮네" — 화면 승인. 지역 분류 필터는 붙이지 않음(원장 판정 그대로)
Task 5: 실데이터 검사(questRows, 검색 없음, 필터 전부). 전체 그래프 503: 빈 진행 수락 가능 300·잠김 203 / 모두 완료 완료 503, 나머지 0(레벨 79·USEC여도 같음). 맵별 빈 진행(수락 가능/잠김) → 모두 완료(완료): customs 54/27→81, factory 30/12→42, ground-zero 25/5→30, interchange 31/12→43, lighthouse 47/20→67, reserve 43/21→64, shoreline 48/31→79, woods 41/38→79. 모두 완료일 때 기본 필터(진행 중+수락 가능) 행 0. 맵 퀘스트 중 그래프에 없는 것 0. streets·terminal은 quests.json 없음(맵 미완성, 이번 범위 밖)
Task 5: 데이터 관찰: 선행 없는 300 중 레벨도 0인 것 202. 맵 없는 퀘스트 156(전달·전투 일반 등)
Task 5: 검토 워커(ctx_09aab95c3de7, Opus 5.5 xhigh): Critical 0 · Important 2 · Minor 3. 보고서 C:/Users/User/AppData/Local/Temp/claude/C--Users-User-orca-workspaces-tarkov-route-quest-availability/aac81aa9-6545-46a7-9901-a69d80fb5e71/scratchpad/review-quest-availability.md
Task 5: I1 고침 — TaskNode.failedBy(failConditions taskStatus complete), 실패 = failedBy 중 완료 있음 & 자신 미완료 → failed 조건 충족. 실데이터 4건 열림, Hot Wheels(아이템 설치 실패)는 잠김 유지
Task 5: I2 고침 — loadState가 복원한 선택(완료 제외)을 진행 중에 합침 + questRows pinned(선택한 퀘스트는 필터와 상관없이 보임). Ruling: 기존 복원 시험 17개 기대값에 진행 중을 더함(loaded 도우미) — 선택 ⇒ 진행 중 불변식 — 틀리면 없음
Task 5: Minor M1~M3 고치지 않음, 결과 문서에 적음
Task 5: complete (tests: npx vitest run → 46 files / 676 passed; tsc -b, lint ok)
