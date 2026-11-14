# 검토: 퀘스트 상태·필터 (noveeda/quest-availability, main...HEAD 7b5efd7)

기준: 계획서 `docs/superpowers/plans/2026-11-14-quest-availability.md` Global Constraints, Review Focus 1~5. 원장 Ruling은 의도한 결정으로 보았다. 지역 분류 필터는 지적하지 않는다.
확인한 것: `npx vitest run` → 46 files / 672 passed. `npx tsc -b` → 오류 없음. 파일은 바꾸지 않았다. 실데이터(`public/data/task-graph.json`, `data/raw/json/tasks.json`)로 아래 상황을 직접 돌려 보았다(스크래치 스크립트, 저장소 밖).

## Critical

없음.

## Important

### I1. 분기 퀘스트: 다른 쪽을 끝내면 다음 퀘스트가 열리지 않는다 (Review Focus 2)
- `src/app/availability.ts:17-21` (`requirementMet`), `scripts/build-task-graph.ts:9-13,43-56` (failConditions를 옮기지 않음), 시험 `tests/app/availability.test.ts:48-52`
- 무엇이 틀렸나: 실데이터에서 `complete|failed` 조건은 3개이고, 모두 선행 퀘스트 **하나**만 가리킨다. 분기의 다른 쪽을 끝내면 그 선행 퀘스트는 게임 안에서 "실패"가 된다. 앱은 실패를 알 길이 없다. 그래서 `complete|failed` 조건은 사실상 `complete`와 똑같이 판정된다. 원본 `tasks.json`에는 이 실패를 알 수 있는 `failConditions`(type `taskStatus`, 다른 퀘스트 complete)가 있는데, 그래프에 옮기지 않는다.
- 실패하는 상황(실데이터로 돌려 봄):
  - "일종의 방해 공작"(스키어, `596a101f…`)을 끝냄 → 그 때문에 "보급 계획"이 실패함 → "위험한 길"(`63ab180c…`, 보급 계획 `complete|failed` 요구)은 `locked`, 이유는 "선행: 보급 계획"으로 남는다.
  - Hot Wheels 실패 경로(Let's Try Again → Inevitable Response 완료) → 그 때문에 Swift Retribution이 실패함 → "Building Foundations"는 `locked`, 이유는 "선행: Swift Retribution"으로 남는다.
  - "Protect the Sky"(Battery Change `6744a728…` `complete|failed` 요구)도 같다. 다른 쪽 Battery Change(`6744a9df…`)를 끝낸 경우다.
- 시험의 빈틈: 시험 D는 `complete|failed` 조건 **두 개**를 가진 퀘스트로 분기를 흉내 낸다. 실데이터에는 이런 모양이 없다. 게다가 시험은 A만 끝내면 잠긴 채로 남는다고 단정한다. "끝낸 쪽 하나만 체크해도 열려야 한다"를 분기의 두 쪽으로 읽으면, 시험이 정반대 동작을 굳혀 둔 셈이다. 따라서 Review Focus 2의 실제 경우를 막는 시험이 없다.
- 고칠 방향(참고): `TaskNode`에 `failedBy: string[]`(failConditions 중 taskStatus·complete인 퀘스트 id)를 더한다. "끝낸 퀘스트 중 failedBy가 있으면 실패"로 보고, 이 실패 집합을 `failed` 조건 충족에 쓴다. 이러면 failed만 요구하는 "돈으로 이어진 관계"(화학 4 실패 = 큰 손 또는 호기심으로부터 완료)도 맞게 열린다. Hot Wheels처럼 실패 조건이 아이템 설치인 경우는 지금처럼 "선행 퀘스트 실패 시 열림"으로 남는다.
- 같은 원인: 분기의 다른 쪽 퀘스트가 계속 "수락 가능"이나 "진행 중"으로 남는다. 예: "큰 손"을 끝내도 "호기심으로부터"는 `active` 조건(화학 4 받음) 때문에 수락 가능으로 보인다.

### I2. 루트에 고른 퀘스트가 진행 중이 아니어서 기본 필터에서 사라진다 (옛 저장값 포함)
- `src/app/state.ts:293-299` (`loadState`), `src/app/questFilter.ts:42-63`, `src/app/QuestPanel.tsx:75,128`
- 무엇이 틀렸나: 계획은 "루트에 넣으려고 체크하면 진행 중"이라고 한다. 그런데 이 약속은 `toggleTask`로 새로 켤 때만 지켜진다. 저장된 선택을 복원할 때나 진행 상황 창에서 완료를 표시할 때는 지켜지지 않는다. 목록은 상태 필터로만 행을 고르고, 선택한 퀘스트인지는 보지 않는다. 그래서 루트에 들어 있는 퀘스트가 목록에서 사라진다. 그 행에서만 할 수 있던 일도 함께 막힌다. 체크 풀기, 미션 펼침, 지난 레이드에서 한 미션 완료 표시다.
- 실패하는 상황:
  - 옛 사용자(실데이터로 돌려 봄). 맵별 키에는 `selectedTaskIds: ["의료 개인 정보 보호 - 파트 2"]`가 있고, 진행 키는 옛 형식(`acceptedTaskIds` 없음)이다. 이 사용자는 `acceptedTaskIds: []`로 불러온다. 선행 퀘스트를 완료로 기록한 적이 없으므로 이 퀘스트는 `locked`다. 그래서 기본 필터(진행 중 + 수락 가능)에 보이지 않는다(`visible: false`). 업데이트 전부터 쓰던 사용자는 거의 다 선행 기록이 없다. 그러니 고른 퀘스트가 잠김으로 떨어지는 일이 흔할 것이다. 옛 저장값을 "그대로 열리게" 하는 Review Focus 5의 취지에 어긋난다.
  - 진행 상황 창에서 루트에 고른 퀘스트를 "완료"로 표시함. `setCompleted`는 진행 중에서만 빼고 선택은 그대로 둔다(원장 Ruling). 이 퀘스트는 `completed`라 기본 필터에서 숨는다. 그런데 루트와 퀘스트 완료 패널에는 남아 있다. 다시 완료를 풀면 선택된 채로 "수락 가능"이 된다.
- 고칠 방향(참고): `loadState`에서 복원한 `selectedTaskIds`를 `acceptedTaskIds`에 합친다. 또는 `questRows`가 선택한 퀘스트를 필터와 상관없이 늘 보여 준다. 시험으로는 두 가지가 필요하다. 옛 형식 진행 키 + 맵별 선택이 있을 때 선택한 퀘스트가 기본 필터에 보이는지, 그리고 선택 ⇒ 진행 중이 지켜지는지다.

## Minor

### M1. 진영 숨김이 완료·진행 중 퀘스트에는 듣지 않고, 일괄 완료가 반대 진영 퀘스트를 체크한다 (Review Focus 4)
- `src/app/questFilter.ts:23-25`, `src/app/availability.ts:39-40`, `src/app/availability.ts:60-75`, `src/app/ProgressSettings.tsx:84,150`
- 숨김 판단은 `questState`가 낸 진영 이유로만 한다. 그런데 완료·진행 중이면 `questState`가 이유를 보기 전에 일찍 돌아간다. 그래서 반대 진영 퀘스트라도 완료나 진행 중이면 그대로 보인다.
- 실데이터 상황: "완벽한 중재자"(Any, 프라퍼)는 "돈가방을 갖고 튀어라"(USEC, 커스텀)를 complete로 요구한다. "House Arrest - Part 2"(Any)도 "House Arrest"(USEC)를 요구한다.
  - BEAR 사용자는 이 퀘스트들의 선행 퀘스트를 목록에서도 창에서도 찾을 수 없다. 숨겨져 있기 때문이다. 그런데 잠금 이유 칩은 "선행: 돈가방을 갖고 튀어라"를 가리킨다.
  - BEAR 사용자가 창에서 "완벽한 중재자"를 일괄 완료로 체크하면 USEC 전용인 "돈가방을 갖고 튀어라"도 완료가 된다. 그 뒤로 이 퀘스트는 커스텀 목록과 개수에 "완료"로 나타난다.
- 데이터 쪽 문제일 수도 있다. 다만 일괄 완료가 진영을 거르지 않는 점, 완료한 반대 진영 퀘스트가 숨지 않는 점은 코드에서 막을 수 있다.

### M2. 행의 "완료"를 실수로 누른 뒤 "완료 취소"하면 미션 진행이 사라진다
- `src/app/QuestPanel.tsx:200,206`, `src/app/state.ts:142-148`
- 행 "완료"는 `markTaskCompleted`를 부른다(원장 Ruling). 이 동작은 그 퀘스트의 `doneObjectiveIds`를 지운다. "완료 취소"(`setCompleted false`)는 지운 것을 되돌리지 않고, 진행 중도 되돌리지 않는다. 그래서 확인 없이 한 번 누른 실수를 되돌려도, 지난 레이드에서 표시한 미션 완료와 진행 중 표시가 사라진다. "완료" 버튼은 "받음 취소" 바로 옆에 있다.

### M3. 시험이 Review Focus를 덜 막는 곳
- `tests/app/availability.test.ts:96`: `Br`("분기의 다른 쪽")는 C와 이어져 있지 않다. 그래서 무엇을 넣어도 결과에 빠지므로 아무것도 시험하지 않는다. 실제 분기 경로(예: Inevitable Response → Let's Try Again → Hot Wheels `failed`에서 멈춤)를 2단 이상으로 넣는 편이 Review Focus 3을 제대로 막는다.
- 진행 상황 창의 진영 숨김(`ProgressSettings.tsx:150`)은 `questFilter`의 `hiddenByFaction`을 다시 쓰지 않고 같은 판정을 따로 적었다. 이 부분은 시험이 없다.
- I1·I2에 대한 시험이 없다(위에 적음).

## 맞게 되어 있는 것(확인함)
- Review Focus 1: `active` 조건은 받았거나 끝냈으면 충족한다. 아니면 "선행 퀘스트를 받으면 열림: <이름>"이다. 시험이 있다.
- failed만 요구하는 조건: "선행 퀘스트 실패 시 열림"으로 잠근다. 시험이 있다.
- Review Focus 3: 일괄 완료는 `complete`만 요구하는 조건만 따라간다(원장 Ruling). failed·complete|failed·active를 따라가지 않는다. 시험이 있다. 실데이터 Hot Wheels 실패 경로에서도 Hot Wheels를 체크하지 않는다.
- Review Focus 5: 옛 진행 키(새 필드 없음), 틀린 profile 값, 문자열 배열이 아닌 진행 중 값을 모두 읽는다. 시험이 있다. 단, I2의 선택 복원 문제는 남는다.
- 완료하면 진행 중에서 빠진다. 레이드 중 완료(`markTaskCompleted`)와 창의 완료(`setCompleted`) 모두 그렇다. 루트에 넣으려고 체크하면 진행 중이 된다(`toggleTask`). 시험이 있다.
- 입력하지 않은 레벨·진영·우호도로는 판정하지 않는다. 안내 문구가 있다. 필터 기본값과 기억, 정렬 순서, 이유 칩(최대 3개, 그 이상은 +n)이 맞다. `build:data`에 task-graph가 들어 있다.
