# 리뷰: "미션" 용어 + 퀘스트 행 LL·평판 (bc481b1..833ce2e)

- 범위: `276fe7d` (화면 문구 목표 → 미션), `9c167e5` (`quests.json`에 퀘스트 트레이더의 LL·평판 조건), `833ce2e` (퀘스트 행 "<트레이더> LL<n> · Lv<레벨> · 미션 <k>개 · 평판 ≥ <값>")
- 리뷰어: 보고만 한다. 코드는 고치지 않았다.
- 결과: **Critical 0 · Important 1 · Minor 2**

## 확인한 것

| 항목 | 결과 |
|---|---|
| `npx tsc -b` | 통과 (exit 0) |
| `npm test` | 15파일 209개 통과 |
| `npm run lint` (oxlint) | 통과 (exit 0) |
| `npm run build` | 통과 (exit 0). 주석이 빠진 번들(`dist/assets/*.js`, `dist/index.html`)에 "목표"가 한 번도 없다 |
| `src/`의 "목표" | 남은 것은 모두 코드 주석과 CSS 주석이다. 화면 문자열(JSX 글자, `title`/`aria-label`, `window.confirm`, 화면에 나오는 `Error`, Worker 메시지, 불러오기 실패 화면)에는 없다 |
| `quests.json` 문자열 | "목표" 0회 (빌드가 만든 문구와 tarkov.dev 번역 문구 모두) |
| 빌드 스크립트 출력 | `scripts/build-quest-data.ts:417`의 콘솔 출력 "목표 N개"만 남아 있다. 개발자용 출력이라 범위 밖 |
| 원본 `traderRequirements` | 퀘스트 503개 모두 배열이 있다. 종류는 `level`, `reputation` 두 가지뿐이다. `level` 112개는 모두 `>=`이고 값은 2~4다. `reputation` 8개는 모두 펜스이고 `>=` 3개, `<=` 4개, `<` 1개다. 퀘스트 트레이더에 같은 종류 조건이 두 개 있는 퀘스트는 없다 |
| 다른 트레이더 조건 | 15개, 퀘스트 5개. 쇼어라인에서는 "Thirsty - Hounds"(예거) 하나다. 테라피스트·스키어 LL2는 빠지고 예거 LL2만 남는다 (요청대로) |
| 생성 데이터 | 지금 원본으로 메모리에서 다시 빌드한 결과가 `public/data/shoreline/quests.json`과 `builtAt`만 빼고 같다. 퀘스트 80개, `loyaltyLevel` 16개(LL2 6, LL3 4, LL4 6), `reputation` 1개(펜스 "이거 혹시 패러디인가?" `>= 1`). 다른 새 필드는 없다 |
| 행렬 | `distance-matrix.json`의 `n` 135, `questsBuiltAt`이 `quests.json`의 `builtAt`(2026-11-10T06:47:31.428Z)과 같다 |
| "다음 미션" | 다음 정류장이 있을 때만 나온다(`RaidPanel.tsx:64`). 정류장이 다 끝나 탈출만 남으면 "다음" 그대로다(`:50`) |
| 행 너비 | 빌드 결과를 5199 포트(`vite preview`)로 띄워 왼쪽 패널에서 쟀다. 80행 모두 한 줄에 들어간다. 가장 긴 "펜스 · Lv25 · 미션 2개 · 평판 ≥ 1"에 " · 완료"를 붙여도 234px이고, 쓸 수 있는 폭은 237px이다. 확인한 뒤 서버와 탭을 닫았다. 5173은 계속 응답했다 |
| 문구 | "미션"(범례), "다음 미션", "미션 완료 N/M", "다른 맵 미션 N개 남음", "미션 N개"가 짧고 자연스럽다. 숫자의 범위는 I1 참고 |

---

## Important

### I1. 한 퀘스트에 "미션" 수가 두 가지로 나온다 (80개 중 23개)
- 위치: `src/app/view.ts:36` (행: `q.objectives.length`, 레이드 밖 포함), `src/app/QuestPanel.tsx:123` + `src/app/view.ts:174-178` (진행: 레이드 밖 제외)
- 문제: 퀘스트를 고르면 행 바로 아래에 진행 줄이 펼쳐진다. 두 줄의 숫자가 다르다. 5199 미리보기에서 "의료 개인 정보 보호 - 파트 2"를 고르면 이렇게 나온다.
  ```
  테라피스트 LL2 · Lv5 · 미션 3개
  미션 완료 0/2
  ```
  행은 레이드 밖 미션("입수한 정보 건네주기")까지 세고, 진행 줄은 레이드 안(루트·가는 길에)만 센다. 레이드 밖 미션이 있는 23개 퀘스트가 모두 이렇다. 전에는 "목표 3"과 "완료 0/2"여서 단위가 달라 보였다. 이번에 둘 다 "미션"이 되면서 같은 것을 센 것처럼 읽힌다. 요청 B의 "분명한 미션 수"와 어긋난다.
  같은 퀘스트에서 "다른 맵 미션 N개 남음"(`RaidPanel.tsx:106`)까지 세면 "미션"이 세 가지 범위로 쓰인다. 펜스 "이거 혹시 패러디인가?"는 행이 "미션 2개"인데 다른 맵 미션이 25개 더 있다. 행의 숫자를 퀘스트 전체 미션 수로 오해하기 쉽다.
- 고칠 방법: 어느 숫자를 "미션"이라고 부를지는 사용자가 정한다. 다음 둘 중 하나를 권한다.
  1. 진행 줄을 그대로 두고 범위를 밝힌다(바꿀 곳이 가장 적다). 예: `레이드 안 0/2`(펼친 목록의 묶음 이름 "루트 / 가는 길에 / 레이드 밖"과 맞음). 행의 "미션 3개"는 펼친 목록 개수와 같으므로 그대로 둔다.
  2. 행을 레이드 안 미션 수로 바꾼다: `미션 ${objectiveProgress(q, []).total}개`. 진행 줄의 분모와 같아진다. 다만 레이드 밖 미션만 있는 퀘스트는 "미션 0개"가 된다. 필요하면 그 수를 덧붙인다(예: "미션 2개 + 레이드 밖 1").

  어느 쪽이든 `tests/app/view.test.ts`의 `questMetaText` 테스트(이미 `offRaid` 목표가 섞여 있다)에 행 숫자와 진행 분모의 관계를 적는 테스트를 하나 더한다. 다른 맵 미션 수를 행에 넣을지도 이때 함께 정한다.

---

## Minor

### M1. `compareMethod`를 검사 없이 `Compare`로 바꾼다
- 위치: `scripts/build-quest-data.ts:46`, `:326-328`, `:339`. 화면은 `src/app/view.ts:33`, `:37`
- 문제: 원본 타입은 `compareMethod: string`인데 `as Compare`로 바꿔서 타입 검사가 막아 주지 못한다. 같은 자리에서 다음 셋도 말없이 넘어간다.
  - `level` 조건은 `compareMethod`를 보지 않고 늘 "이상"(LL<n>)으로 보여 준다.
  - `level`·`reputation`이 아닌 새 `requirementType`은 버려진다.
  - 같은 종류가 둘이면(예: 평판 범위 `>= 0.2`와 `<= 1`) `find`가 첫 것만 남긴다.

  지금 원본은 모두 괜찮다(위 표). 문제는 `--refresh`로 다시 받을 때다. 원본 펜스 퀘스트의 비교를 `=`로 바꾸고 `level <` 조건을 하나 넣은 뒤 메모리에서 빌드해 보았다. 빌드와 `tsc`는 통과했고, 행은 이렇게 나왔다.
  ```
  {"loyaltyLevel":3,"reputation":{"compare":"=","value":1}} → 펜스 LL3 · Lv25 · 미션 2개 · 평판 undefined 1
  ```
- 고칠 방법: 조건 표가 원본과 어긋나면 멈추게 한 `d0115bd`와 같은 방식으로, 빌드에서 확인하고 멈춘다.
  ```ts
  const COMPARES: readonly string[] = ['>=', '>', '<=', '<'] satisfies Compare[];
  const isCompare = (s: string): s is Compare => COMPARES.includes(s);
  // own을 만든 뒤
  for (const type of new Set(own.map((r) => r.requirementType))) {
    const same = own.filter((r) => r.requirementType === type);
    if (type !== 'level' && type !== 'reputation') throw new Error(`${t.id}: 모르는 트레이더 조건 ${type}`);
    if (same.length > 1) throw new Error(`${t.id}: ${type} 조건이 ${same.length}개`);
    if (type === 'level' && same[0].compareMethod !== '>=') throw new Error(`${t.id}: LL 비교가 ${same[0].compareMethod}`);
    if (!isCompare(same[0].compareMethod)) throw new Error(`${t.id}: 모르는 비교 ${same[0].compareMethod}`);
  }
  ```
  그러면 `as Compare`를 지우고 `isCompare`로 좁힐 수 있다. 픽스처 퀘스트 하나의 비교를 `=`로 바꾼 사본으로 `toThrow(/비교/)`를 확인하는 테스트를 더한다.

### M2. 예전 `quests.json`이면 LL·평판이 말없이 빠진다
- 위치: `src/data/types.ts:28-29` (선택 필드), `src/engine/questWorkerCore.ts:41-52`
- 문제: `public/data/`는 git에 올라가지 않는다(`.gitignore:4`). 이 커밋을 받은 다른 워크트리(병합 뒤 main 포함)에는 예전 `quests.json`과 행렬이 그대로 있다. 두 파일은 같은 빌드에서 나왔으므로 `loadData` 검사를 통과한다. 새 필드가 선택 필드라서 화면은 깨지지 않는다. 대신 모든 행이 "프라퍼 · Lv5 · 미션 3개"처럼 LL 없이 나온다. 조건이 없는 퀘스트와 구별되지 않는다. 앞선 리뷰의 `transits`처럼 필드가 있는지로 막을 수도 없다. 조건이 없으면 필드를 빼기 때문이다.
- 고칠 방법(가벼운 것부터):
  1. 병합할 때 "main에서 `npm run build:quests && npm run build:matrix` 다시 실행"을 인계 메모에 적는다.
  2. 데이터 형식이 또 바뀔 때를 대비하려면 `MapData`에 `schemaVersion: number`를 두고 빌드에서 올린다. `loadData`는 기대값과 다르면 `REBUILD_HINT`로 거부한다. 그러면 지금의 `transits` 검사도 이것으로 대신할 수 있다.

---

## 테스트에 대해

- 좋은 점: 빌드 테스트가 퀘스트 트레이더 조건만 남기는 것(B의 T2 LL4 제외), 평판 비교 `>=`/`<=` 보존, 조건이 없을 때 필드가 아예 없는 것(`not.toHaveProperty`)을 확인한다. 화면 테스트는 LL 있음·없음, 평판 `≥`/`≤`/`<`를 확인한다. 미션 수에 `offRaid`가 들어가는 것도 픽스처(`route`·`offRaid`·`onTheWay` 3개)로 고정되어 있다.
- 빠진 것:
  - M1의 원본 검사 테스트.
  - I1을 고친 뒤 행 숫자와 진행 분모의 관계.
  - `tests/app/view.test.ts:107`은 비교 타입을 `'>=' | '>' | '<=' | '<'`로 다시 적는다. `Compare`를 가져다 쓰면 타입이 바뀔 때 따라간다. `>` 기호 테스트는 없다(사소함).
  - 퀘스트 행의 ` · K`와 ` · 완료` 순서는 JSX에만 있어서 테스트하지 않는다. 이 프로젝트는 컴포넌트 테스트를 두지 않으므로 그대로 두어도 된다.

## 범위 밖 참고 (이번 diff가 만든 문제는 아님)

- 쇼어라인 퀘스트 80개 중 41개가 행에 "Lv0"으로 나온다(레벨 조건 없음, 예: "BTR 조종수 · Lv0 · 미션 1개"). 이번 diff 전부터 그랬다. LL처럼 조건이 없으면 빼는 쪽이 일관된다. 사용자가 정할 일이다.
- 주석 두 곳이 바뀌기 전 화면 문구를 인용한다: `src/app/view.ts:173` "완료 N/M", `src/app/RaidPanel.tsx:17` "다음 목표". 주석은 그대로 두라는 요청이므로 지금 고치지 않아도 된다. `view.ts:173`은 I1을 고칠 때 함께 맞추면 된다.
- 설계 문서에 이번 사용자 결정(화면 용어 "미션", 퀘스트 행 형식)이 아직 없다. 문서는 그대로 두라는 요청이라 참고로만 적는다.
