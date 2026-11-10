# 작업 1 보고서: 공용 타입과 쇼어라인 퀘스트 데이터 빌드

Status: DONE_WITH_CONCERNS
Commit: `a7bad1e feat: build Shoreline quest data from tarkov.dev static JSON` (branch `noveeda/phase2-shoreline-core`)

## 구현한 것

- `src/data/types.ts`: 브리프의 타입을 글자 그대로 옮겼다 (`Floor`, `PoiKind`, `Poi`, `ObjectiveKind`, `ItemRef`, `FindItemRef`, `Objective`, `Quest`, `MapData`).
- `scripts/build-quest-data.ts`
  - `RawBundle` 타입(원본 12개, 아래 우려 1), `buildMapData(raw)`, `readBundle(dir)`를 export한다. `readBundle`은 테스트와 `main`이 같은 코드로 원본을 읽게 하려고 export했다.
  - `buildMapData` 규칙
    - 쇼어라인은 `normalizedName === 'shoreline'`로 찾는다.
    - 퀘스트는 `task.map`이 쇼어라인이거나 목표 중 하나의 `maps`에 쇼어라인이 있는 것만 넣는다(`maps`가 없는 목표는 건너뜀).
    - 지점 번호는 스폰, 목표 후보, 탈출구 순으로 0부터 매긴다.
    - PMC 스폰은 `sides`에 pmc 또는 all이 있고 `categories`에 player가 있는 것이다. 이름표는 `스폰 N`이다.
    - 목표 후보는 쇼어라인 `zones[].position`과 `possibleLocations[].positions[]`에서 가져온다. 목표마다 같은 zone id나 3D 거리 1m 이하의 중복을 하나로 합친다. 이름표는 `퀘스트명 · zoneId`이고, zone이 아니면 `퀘스트명 · 목표 설명`이다.
    - 탈출구는 faction이 pmc 또는 shared인 것이다. `conditional = switches.length > 0 || transferItem`, `exitKey`는 원본 `name`, `label`은 번역한 이름이다.
    - 좌표는 `gameToSvg(SHORELINE, x, z)`를 소수 둘째 자리로 반올림하고, 보정은 하지 않는다. 층은 Global Constraints의 y 기준 그대로다(우려 2).
    - 목표 분류: 쇼어라인 후보가 있으면 `route`, `shoot`/`extract`/`findItem`/`useItem`이면 `onTheWay`, 그 밖은 `offRaid`다.
    - 번역은 `<name>_ko` → `<name>_en` → 키 순서다. 사격 대상만 `_ko` → 고정 대체표(Savage→스캐브 등) → `_en` → 원문 순서다.
    - 열쇠(`requiredKeys`), 마커(`mark.markerItem`), 설치 아이템(`plantItem.items`), `findItems`(`giveItem`/`findItem`, `fir = foundInRaid`)는 items_ko의 `name`을 쓴다. 사격 무기와 착용은 `shortName`을 쓴다(우려 4).
    - `shoot.zoneNames`는 쇼어라인 zone의 `name ?? id`를 번역하고 중복을 없앤다(우려 5).
    - 상인 이름은 `traders.data[id].name`을 traders_ko에서 찾는다.
    - `source = 'json.tarkov.dev/regular'`, `builtAt`은 ISO 시각이다.
  - `main`
    - `https://json.tarkov.dev/regular/<name>` 12개를 `data/raw/json/<name>.json`에 받는다. 파일이 있으면 다시 받지 않고, `--refresh`를 주면 다시 받는다.
    - `buildMapData`를 돌려 `public/data/shoreline/quests.json`(압축 JSON)을 쓴다.
    - 퀘스트 수, 종류별 목표 수, 종류별 지점 수, 소요 시간을 출력한다.
- `package.json`: `"build:quests": "tsx scripts/build-quest-data.ts"`를 추가했다.
- `.gitignore`는 바꾸지 않았다. `data/raw/`와 `public/data/`가 이미 있고, `git check-ignore`로 `data/raw/json/tasks.json`과 `public/data/shoreline/quests.json`이 무시되는 것을 확인했다.
- `src/engine/coords.ts`: 첫 줄 import를 `'../maps/shoreline'`에서 `'../maps/shoreline.ts'`로 바꿨다. 브리프의 파일 목록 밖이다. 스크립트가 `coords.ts`를 import하자 `tsconfig.node.json`(nodenext)의 `tsc -b`가 TS2835로 실패했다. `grid.ts`가 이미 쓰는 방식과 맞춘 한 줄 수정이다.
- `tests/fixtures/tarkovdev/`: 원본 12개를 실제 형식(최상위 `data`, 번역 파일은 `data` 사전)으로 만들었다.
  - 맵: 쇼어라인, 세관(customs).
  - 퀘스트 A~E: 브리프대로다. 추가한 것은 두 가지다.
    - E에 `shoot` 목표(`oE3`)를 넣어 대상 이름 대체, 무기, 착용을 확인한다.
    - C의 `mark` 앞에 `maps` 필드가 없는 `giveItem`(`oC0`)을 넣었다. 실데이터에서 발견한 버그를 재현하기 위해서다.
  - 스폰 4개: pmc/player, all/player, scav/player, pmc/bot.
  - 탈출구 3개: pmc 무조건, scav, switches가 있는 shared.
- `tests/scripts/build-quest-data.test.ts`: 테스트 12개. 브리프의 8개에 다음 4개를 더했다.
  - 좌표가 `gameToSvg` 값인지
  - 탈출구 `exitKey`
  - 마커와 사격 조건
  - `source`와 `mapId`

## TDD 증거

RED, 모듈이 없는 상태:
```
$ npx vitest run tests/scripts/build-quest-data.test.ts
 FAIL  tests/scripts/build-quest-data.test.ts
Error: Cannot find module '../../scripts/build-quest-data' imported from .../tests/scripts/build-quest-data.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```
GREEN:
```
$ npx vitest run tests/scripts/build-quest-data.test.ts
 Test Files  1 passed (1)
      Tests  12 passed (12)
```
실데이터 버그의 RED와 GREEN:
- 첫 `npm run build:quests`가 `TypeError: Cannot read properties of undefined (reading 'includes')`로 실패했다. 실데이터에서 `giveItem` 296개, `traderLevel` 10개, `traderStanding` 1개 목표에 `maps` 필드가 없다.
- 픽스처 C에 `maps`가 없는 `giveItem`을 넣으니 같은 TypeError로 RED가 됐다(`Tests no tests`).
- `maps?: string[]`와 `o.maps?.includes`로 고친 뒤 12개 모두 통과했다.

전체 검증:
```
$ npx tsc -b          → exit 0
$ npm run lint        → exit 0 (oxlint)
$ npm test            → Test Files 9 passed (9), Tests 66 passed (66)
```

## Step 6: 실데이터 실행

```
$ npm run build:quests -- --refresh      (원본 12개 새로 받기 포함)
퀘스트 80개
목표 266개: route 82, offRaid 75, onTheWay 109
지점 242개: spawn 130, objective 100, exit 12
소요 시간: 792 ms

$ npm run build:quests                   (캐시 사용)
퀘스트 80개
목표 266개: route 82, offRaid 75, onTheWay 109
지점 242개: spawn 130, objective 100, exit 12
소요 시간: 134 ms
```
- 기대값과 맞는다: 퀘스트 80개, PMC 스폰 130개, 탈출구 12개.
- `quests.json`은 131 KB이고, 미번역(24자리 hex 키) 퀘스트 이름과 설명은 0개다.
- 목표 후보 100개
  - 1단계의 "목표 위치 122개"는 중복을 합치기 전 원본 쇼어라인 좌표 수이고, 이번에 다시 세어도 122개다.
  - 목표 안의 중복을 합치면 100개다. `q14_11_jeep`도 2개에서 1개(`Nothing Fishy About This · q14_11_jeep`)가 됐다.
  - 서로 다른 목표 사이에 좌표가 같은 경우가 있어서, 고유 좌표는 91개다.
- 후보 수별 `route` 목표: 1개짜리 79, 3개짜리 1, 5개짜리 1, 13개짜리 1.
- 종류별 분류
  - `route`: findQuestItem 15, visit 29, plantItem 13, mark 22, shoot 3(쇼어라인 kill zone이 있는 사격 목표)
  - `onTheWay`: extract 32, shoot 65, findItem 8, useItem 4
  - `offRaid`: giveQuestItem 15, giveItem 16, plantItem 32, visit 5, mark 2, findQuestItem 2, plantQuestItem 2, experience 1
- 탈출구 12개 중 `conditional`은 `shoreline_secret_heartbeat`와 `Shorl_V-Ex` 두 개(transferItem)다.
  - maps_ko에 한국어 탈출구 이름이 없어서 라벨이 영어다. 예: "Climber's Trail", "Cliff Descent".
  - tarkov.dev 데이터 자체가 그렇다.

## 이상한 점과 우려

1. **원본 파일 수 12개 (브리프는 "8개 + `_en` 3개 = 11개")**
   - Global Constraints는 "없으면 `<name>_en.json`에서 찾는다(이것도 내려받는다)"고 하고, 번역 키를 가진 원본은 tasks, maps, items, traders 4개다.
   - 그래서 `_en`도 4개(`traders_en` 포함)를 받는다. `traders_en`은 3.5 KB다.
   - 11개로 맞춰야 하면 `RAW_NAMES`와 `RawBundle`에서 `traders_en`을 빼면 된다(상인 번역의 대체는 키로 바뀜).

2. **층 규칙(Global Constraints)이 실데이터에서 거의 모두 `지하`가 된다. 중요하다.**
   - 쇼어라인 지면의 y는 대략 -66에서 -40이다(중앙값 -48). 그런데 `y ≤ -5 → 지하`에는 범위 제한이 없다.
   - 결과: 스폰 130개 중 125개, 목표 후보 100개 중 75개, 탈출구 12개 중 10개가 `지하`다.
   - tarkov.dev 원본(`the-hideout/tarkov-dev` `src/data/maps.json`)의 Underground 레이어에는 높이 `[-1000,-5]`와 함께 `bounds`가 있다. 범위는 리조트 서관 `[[-137,-68],[-237,-104]]`와 관리동 `[[-234,-134],[-268,-163]]`이고, 게임 좌표 `[x, z]`다.
   - 이 범위를 적용해 다시 세면 다음과 같다.
     - 스폰: 지상 125, 2층 5
     - 원본 목표 좌표 122개: 지상 99, 지하 8, 3층 12, 2층 3
     - 탈출구: 지상 11, 2층 1
   - "Implement exactly"를 따라 이번 구현은 Global Constraints대로 했다. 테스트의 기대값(y=3 → 3층, 0 → 2층, -10 → 지하, -3 → 지상)도 그대로다.
   - 고치려면 `floorOf(y)`를 `floorOf(x, y, z)`로 바꾸고, 지하 판정에 위 두 사각형 안인지 검사를 더한다. 픽스처의 y=-10 지점(B의 50,-10,50)은 범위 안 좌표로 옮겨야 한다.
   - 2층과 3층은 tarkov.dev에도 범위가 없어서, 높은 지형 위 스폰 5개도 `2층`으로 나온다. tarkov.dev와 같은 동작이다.

3. **목록에 들어간 퀘스트 안에 다른 맵 전용 목표가 많다. 작업 5에 영향이 있다.**
   - 선택된 80개 퀘스트의 목표 중 94개는 `maps`가 비어 있지 않은데 쇼어라인을 포함하지 않는다. 내역: plantItem 32, extract 21, shoot 26, visit 5, useItem 4, mark 2, findQuestItem 2, plantQuestItem 2.
   - 분류 규칙을 그대로 따르면 이 목표들은 `onTheWay`나 `offRaid`가 된다. 예를 들어 세관에서 하는 plantItem이 "레이드 밖" 목록에 들어간다.
   - 특히 다른 맵의 `extract` 목표 `exitKey`가 그대로 남는다. 예: `ex_customs_pmc_auto`, `E7_car`, `South V-Ex`, `' V-Ex_light'`(앞에 공백 있음).
   - 작업 5 규칙대로라면 이런 퀘스트를 고르면 `exitRestrictionMissing` 경고가 뜬다. 쇼어라인 탈출구와 맞는 키는 `Shorl_V-Ex` 하나뿐이다.
   - 판단이 필요하다. 예: `maps`가 있는데 쇼어라인이 없는 목표는 제외하거나 별도로 분류한다.

4. **사격 무기와 착용에 `shortName`을 썼다.**
   - 브리프는 "아이템 이름: items_ko에서 찾는다"고만 한다. 작업 5의 예시 `"무기: AKM, AK-74 · 착용: 6B43"`은 shortName 형식이다.
   - 실데이터의 사격 목표 하나에 무기가 최대 27개라, 정식 이름("칼라시니코프 AKM 7.62x39 돌격소총")을 쓰면 너무 길다.
   - 열쇠, 마커, 설치·획득 아이템은 정식 `name`을 쓴다.
   - 실데이터의 `wearing`은 브리프 설명(item ids)과 달리 `[[{id, name}]]` 객체 배열이어서 `id`로 찾는다.

5. **`shoot.zoneNames`**
   - 실데이터에는 `zoneNames` 필드가 없다(tasks.json에서 grep 0건).
   - 대신 쇼어라인 `zones`의 `name ?? id`를 쓴다. 실데이터 값은 `prapor_outposts`, `long_road_kills`, `q14_10_kill_ice`이고, 번역이 없어서 id 그대로다.

6. **사격 대상 번역에서 사전이 대체표보다 먼저다.**
   - tasks_ko에 `assaultGroup → '스캐브'`, `Marksman → '저격수'`가 있어서 브리프의 대체표(레이더, 저격 스캐브)는 실데이터에서 거의 쓰이지 않는다.
   - 대상 목록에 중복이 생길 수 있다(예: `["저격수","스캐브","스캐브"]`). 원본 `targetNames`와 1:1로 두려고 중복을 없애지 않았다. 작업 5에서 문장을 만들 때 중복을 없애야 한다.
   - `bossStormtrooper`는 ko 값이 키와 같아서 그대로 나온다.

7. **tarkov.dev 한국어 사전 자체가 영어인 값이 있다.**
   - 예: 열쇠 "Health Resort west wing room 306 key", 퀘스트 "Nothing Fishy About This", 탈출구 이름 전부.
   - 코드 문제가 아니다.

8. **목표 후보 중복은 목표 안에서만 합친다.**
   - Global Constraints 문구("한 목표의 좌표가 여러 개면…")대로 했다.
   - 목표 사이에서도 합치면 후보 지점이 100개에서 91개로 줄어든다. 작업 2의 행렬 크기에 약간 영향이 있다.

9. Orca 워크트리 코멘트는 남기지 않았다. 컨트롤러가 관리한다고 보고, 작업 폴더 밖에서 상태를 바꾸지 않았다.

## 바꾼 파일

- 추가: `src/data/types.ts`, `scripts/build-quest-data.ts`, `tests/scripts/build-quest-data.test.ts`, `tests/fixtures/tarkovdev/{tasks,tasks_ko,tasks_en,maps,maps_ko,maps_en,items,items_ko,items_en,traders,traders_ko,traders_en}.json`
- 수정: `package.json`(`build:quests`), `src/engine/coords.ts`(import 확장자 한 줄)
- 커밋하지 않은 것(gitignore): `data/raw/json/*.json`(12개, 약 33 MB), `public/data/shoreline/quests.json`

## 자체 검토

- 완전성
  - 브리프 Step 1~7을 모두 했다.
  - 테스트 8개를 브리프의 주석 기대값 그대로 채웠다.
  - `main`은 받기 또는 캐시, 빌드, 쓰기, 출력 순서로 동작한다.
- 품질과 YAGNI
  - 원본 타입은 실제로 읽는 필드만 적었다.
  - `RAW_NAMES`는 export하지 않는다.
  - 브리프 타입에 없는 quest item 이름(`findQuestItem`)은 출력에 넣지 않았다. 목표 설명에 이미 들어 있다.
- 테스트
  - 가짜 객체가 아니라 실제 형식의 픽스처 파일을 `readBundle`로 읽는다. `main`과 같은 읽기 경로다.
  - 실데이터에서 나온 버그(`maps` 없음)는 픽스처에 재현해서 테스트로 막았다.
- 출력: 테스트, tsc, lint 모두 경고 없이 통과한다. git에 남은 것은 CRLF 변환 안내뿐이다.

---

## 수정 보고 1: 컨트롤러 결정 반영 (우려 1·2)

Commit: `8c9b83d fix: use tarkov.dev underground bounds for floors and drop other-map objectives`

### 바꾼 것

- **층 (`scripts/build-quest-data.ts`)**
  - `floorOf(y)`를 `floorOf({x, y, z})`로 바꿨다.
  - 판정 순서: `y ≥ 2 → 3층`, `-1 ≤ y < 2 → 2층`, `y ≤ -5`이면서 (x, z)가 지하 범위 안이면 `지하`, 그 밖은 `지상`.
  - 지하 범위는 `UNDERGROUND_BOUNDS`다. tarkov-dev `maps.json`의 서관 `[[-137,-68],[-237,-104]]`와 관리동 `[[-234,-134],[-268,-163]]`이다.
  - 각 범위는 두 모서리로 정한 축 정렬 x/z 사각형이다. 모서리 순서와 상관없게 `min`/`max`로 판정하고, 경계는 포함한다.
- **다른 맵 목표 (`scripts/build-quest-data.ts`, `src/data/types.ts`)**
  - `maps`가 없거나 비어 있거나 쇼어라인을 포함하는 목표만 남긴다.
  - 뺀 목표 수는 새 필드 `Quest.otherMapObjectives: number`에 넣는다.
  - 빠진 목표는 지점 번호를 받지 않는다. 걸러낸 뒤에 목표를 만들기 때문이다.
  - 퀘스트 목록에 넣는 기준은 그대로다.
- **픽스처 (`tests/fixtures/tarkovdev/tasks.json`)**
  - B의 `possibleLocations` 두 번째 위치를 `(50,-10,50)`에서 `(-180,-10,-80)`으로 옮겼다. 서관 지하 범위 안이다.
  - C의 `mark` zone을 `y=-3`에서 `y=-48`로 바꿨다. `(x=-20, z=30)`은 지하 범위 밖이다.
  - C에 세관 전용 `visit` 목표(`oC2`, `maps: [customs]`)를 추가했다.
  - `maps` 필드가 없는 `giveItem`을 C(`oC0`)에서 D(`oD0`)로 옮겼다. 이 픽스처의 원래 목적인 "`maps`가 없을 때 목록 필터가 죽지 않음"은 D에서도 그대로 확인된다. 덕분에 C는 결정문대로 "쇼어라인 mark 하나 + 다른 맵 목표 하나"가 된다. D는 여전히 목록에서 빠진다.

### 테스트

- `층 표시`
  - y=3 → 3층
  - y=0 → 2층
  - 범위 안에서 y=-10 → 지하
  - 범위 밖에서 y=-48 → 지상
  - 스폰(y=-55, 범위 밖) → 지상
- 새 테스트 `다른 맵 전용 목표는 빼고 개수만 센다`
  - C의 목표가 `['oC1']`이고 `otherMapObjectives === 1`이다.
  - `maps: []`인 `oB2`와 `maps`가 없는 `oE2`는 남는다.
  - E는 `otherMapObjectives === 0`이다.

RED, 구현 전:
```
$ npx vitest run tests/scripts/build-quest-data.test.ts
   × 층 표시
   × 다른 맵 전용 목표는 빼고 개수만 센다
AssertionError: expected [ '지하' ] to deeply equal [ '지상' ]
AssertionError: expected [ 'oC1', 'oC2' ] to deeply equal [ 'oC1' ]
      Tests  2 failed | 11 passed (13)
```
GREEN과 전체 검증:
```
$ npx vitest run tests/scripts/build-quest-data.test.ts   → Tests 13 passed (13)
$ npx tsc -b                                               → exit 0
$ npm run lint                                             → exit 0
$ npm test                                                 → Test Files 9 passed (9), Tests 67 passed (67)
```

### 실데이터 (`npm run build:quests`, 캐시 사용)

```
퀘스트 80개
목표 172개: route 82, offRaid 32, onTheWay 58
지점 242개: spawn 130, objective 100, exit 12
소요 시간: 132 ms
```
- **층**
  - 스폰: 지상 125, 2층 5
  - 목표 후보: 지상 79, 3층 10, 지하 8, 2층 3
  - 탈출구: 지상 11, 2층 1
  - 수정 전에는 스폰 125, 목표 75, 탈출구 10이 `지하`였다.
  - `지하` 8개는 모두 리조트 지하 지점이다(`Thirsty - Echo` 4, `place_peacemaker_009_3_N1` 2, `event_labyrinth_03_mech_place_01/02`).
- **목표 수**: 266에서 172로 줄었다. 뺀 목표는 94개이고, 19개 퀘스트에 `otherMapObjectives > 0`이 있다. 목표가 0개가 된 퀘스트는 없다.
  - `route` 82: findQuestItem 15, visit 29, plantItem 13, mark 22, shoot 3. 변화 없다.
  - `onTheWay` 58: extract 11, shoot 39, findItem 8. 수정 전은 109였다.
  - `offRaid` 32: giveQuestItem 15, giveItem 16, experience 1. 수정 전은 75였다.
- **남은 `exitKey`**: `Shorl_V-Ex` 하나뿐이다. 다른 맵의 `ex_customs_pmc_auto`, `E7_car` 등은 사라졌다.
- 지점 번호와 수(242)는 그대로다. 빠진 목표는 원래 쇼어라인 좌표가 없었다.

---

## 수정 보고 2: 조건부 탈출구 이유, 층 y=-3 단언, 대안 목록 주석

Commit: `b532c92 fix: mark co-op and gear-gated Shoreline exits as conditional with reasons`

### 바꾼 것

- `src/data/types.ts`
  - `Poi.conditionReason?: string`을 추가했다.
  - `plantItems`/`findItems`가 대안 목록이라는 주석 한 줄을 달았다(그중 아무 하나를 각자의 `count`만큼).
- `src/maps/shoreline.ts`: `SHORELINE_EXIT_REQUIREMENTS = { RedRebel_alp: '레드 레벨 + 파라코드 필요' }`를 export한다.
- `scripts/build-quest-data.ts`: `exitConditionReasons(e)`를 추가했다.
  - 이유는 이 순서로 모은다.
    1. `switches`가 비어 있지 않으면 "스위치 필요"
    2. `transferItem`이 있으면 "통행료 필요"
    3. 원본 `name`이 `/coop/i`에 맞으면 "협동 탈출(스캐브 필요)"
    4. 원본 `name`이 `SHORELINE_EXIT_REQUIREMENTS`에 있으면 그 문구
  - `conditional`은 이유가 하나라도 있으면 `true`다.
  - `conditionReason`은 이유들을 `" · "`로 잇는다. 조건 없는 탈출구에는 이 속성 자체가 없다.
- 픽스처 `maps.json`에 탈출구 3개를 추가했다.
  - `Smugglers_Trail_coop`(shared, coop)
  - `RedRebel_alp`(pmc, 별도 조건표에 있음, y=-3이고 지하 범위 밖)
  - `Paid Gate`(pmc, switches + transferItem, 이유 두 개를 잇는 경우)

### 테스트

- `PMC 플레이어 스폰 2개, PMC/shared 탈출구 5개`: conditional이 `[false, true, true, true, true]`다.
- 새 테스트 `조건부 탈출구의 이유`
  - Alpinist: 없음(속성 자체가 없음)
  - Shared Gate: "스위치 필요"
  - Smugglers_Trail_coop: "협동 탈출(스캐브 필요)"
  - RedRebel_alp: "레드 레벨 + 파라코드 필요"
  - Paid Gate: "스위치 필요 · 통행료 필요"
- `층 표시`: 브리프의 `y = -3 → 지상`을 되살렸다. RedRebel_alp 탈출구로 확인하며, 지하 범위 밖이다. 기존 단언 3층, 2층, 지하(범위 안 y=-10), 지상(범위 밖 y=-48, 스폰 y=-55)도 그대로다.
- 라벨과 `exitKey` 테스트는 탈출구 5개 기준으로 고쳤다.

RED, 구현 전:
```
$ npx vitest run tests/scripts/build-quest-data.test.ts
   × PMC 플레이어 스폰 2개, PMC/shared 탈출구 5개
   × 조건부 탈출구의 이유
AssertionError: expected [ false, true, false, false, true ] to deeply equal [ false, true, true, true, true ]
      Tests  2 failed | 12 passed (14)
```
GREEN과 전체 검증:
```
$ npx vitest run tests/scripts/build-quest-data.test.ts   → Tests 14 passed (14)
$ npx tsc -b                                               → exit 0
$ npm run lint                                             → exit 0
$ npm test                                                 → Test Files 9 passed (9), Tests 68 passed (68)
```

### 실데이터 (`npm run build:quests`)

```
퀘스트 80개
목표 172개: route 82, offRaid 32, onTheWay 58
지점 242개: spawn 130, objective 100, exit 12
소요 시간: 135 ms
```
조건부 탈출구는 12개 중 4개다.

| exitKey | 라벨 | 이유 |
|---|---|---|
| RedRebel_alp | Climber's Trail | 레드 레벨 + 파라코드 필요 |
| Smugglers_Trail_coop | Smuggler's Path (Co-op) | 협동 탈출(스캐브 필요) |
| shoreline_secret_heartbeat | Mountain Bunker | 통행료 필요 |
| Shorl_V-Ex | Road to North V-Ex | 통행료 필요 |

기본 후보(조건 없음)는 8개다: Tunnel, Rock Passage, Lighthouse_pass, CCP Temporary, Road to Customs, Road_at_railbridge, Pier Boat, Alpinist.
