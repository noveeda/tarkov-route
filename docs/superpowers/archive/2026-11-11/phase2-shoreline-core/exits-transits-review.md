# 리뷰: 쇼어라인 탈출구 + 맵 이동 (8ef2c46..e572a03)

- 범위: `d668638` (EFT Library 기준 탈출구·트랜짓 데이터), `e572a03` (빨간 겹화살표 마커, 범례)
- 리뷰어: 보고만 한다. 코드는 고치지 않았다.
- 결과: **Critical 0 · Important 2 · Minor 4**

## 확인한 것

| 항목 | 결과 |
|---|---|
| `npx tsc -b` | 통과 (exit 0) |
| `npm test` | 15파일 201개 통과 |
| `npm run lint` (oxlint) | 통과 (exit 0) |
| 조건 문구 5개, 트랜짓 조건 4개 | 요구 문자열과 글자 하나까지 같음 (`tsx`로 표를 불러와 비교) |
| 제외 3개 (`Alpinist`, `Rock Passage`, `CCP Temporary`) | 지점이 없고, `SHORELINE_EXIT_REQUIREMENTS`에서도 `Alpinist`가 빠짐 |
| 조건 없는 탈출구 | Tunnel, Lighthouse_pass, Road to Customs, Road_at_railbridge 4개만 `conditional: false` |
| 생성 데이터 | `quests.json`: 지점 135개, 탈출구 9개, 트랜짓 4개(등대·터미널·미궁·쇄빙선). `distance-matrix.json`: `n` 135, `questsBuiltAt`가 `builtAt`과 같음 |
| 트랜짓 분리 | `MapData.transits`에 따로 있고 `addPoi`를 거치지 않는다. 지점 번호와 행렬은 그대로 |
| XSS | 데이터 문자열(`target`, `condition`, 탈출구 이름)은 `tip()`과 `nameLabel()`의 `textContent`로만 들어간다. `divIcon.html`에 들어가는 `TRANSIT_HTML`은 고정 문자열 |
| 조사(로/으로) | 받침 계산이 맞다(종성 8 = ㄹ). 받침 없음·ㄹ·그 밖의 받침·한글 아님을 테스트로 확인 |
| EFT Library 자료 | 이미지·지도·스크래핑 코드가 없고, 출처 주석만 있다 (`src/maps/shoreline.ts:21`) |
| 화면 | 이 리뷰용으로 5199 포트에 따로 띄워 1920×1080, 기본 줌(−0.5)에서 확인한 뒤 닫았다. 범례의 "맵 이동" 겹화살표가 빨갛게 보이고, 트랜짓 4개가 루트 전에도 보인다 |

참고: 퀘스트 목표 중 제외된 `Alpinist`를 탈출구로 요구하는 것은 리저브 퀘스트("되갚아주기") 하나뿐이다. 이 목표는 쇼어라인 목표가 아니어서 빠지므로 영향이 없다.

---

## Important

### I1. `transits`가 없는 예전 `quests.json`이면 앱이 빈 화면이 된다
- 위치: `src/app/MapView.tsx:158`, `src/engine/questWorkerCore.ts:41-48`
- 문제: `public/data/`는 git에 올라가지 않는다(`.gitignore:4`). 그래서 이 커밋을 받은 다른 워크트리(나중에 main 포함)에는 이번 변경 전에 빌드한 `quests.json`과 행렬이 그대로 남아 있다. 둘은 같은 빌드에서 나왔으므로 `loadData`의 `meta.n`·`questsBuiltAt` 검사를 통과한다. 그다음 `MapView` 효과의 `for (const t of data.transits)`에서 `TypeError: data.transits is not iterable`이 난다. 앱에 에러 경계가 없어서(`src/main.tsx`는 `createRoot`만 씀) 화면 전체가 사라지고, 다시 빌드하라는 안내도 나오지 않는다.
- 고칠 방법(권장): 기존 오래된 데이터 검사와 같은 방식으로 `loadData`에서 막는다.
  ```ts
  if (!Array.isArray(data.transits)) {
    throw new Error(`quests.json에 맵 이동(transits)이 없음: 예전 빌드. ${REBUILD_HINT}`);
  }
  ```
  `tests/engine/quest.worker.test.ts`의 `describe('loadData')`에 `transits`를 지운 `quests.json`이 `/transits/`로 거부되는 테스트를 하나 더한다. (`data.transits ?? []`로 넘기는 방법도 있지만, 그러면 맵 이동이 말없이 안 보이므로 위 방법이 낫다.)

### I2. 조건 표의 키가 원본과 어긋나도 아무 경고 없이 넘어간다
- 위치: `src/maps/shoreline.ts:22`, `scripts/build-quest-data.ts:193-205`, `:307-331`
- 문제: 주석은 "어떤 탈출구가 있고 조건이 무엇인지는 이 표를 따른다"고 하지만, 코드는 원본 탈출구에서 제외 목록만 빼고 나머지는 모두 넣는다. 조건 문구도 표에 있을 때만 바꾼다. 그래서 `npm run build:quests -- --refresh`로 tarkov.dev를 다시 받을 때 다음 일이 조용히 일어난다.
  - 원본 이름이 바뀌면(예: `Shorl_V-Ex`) 표 문구가 빠지고 자동 문구 "통행료: 20,000 루블"로 돌아간다. 요구사항 1이 없애려던 문구다.
  - 원본에 새 PMC 탈출구가 생기면 EFT Library 확인 없이 지점이 된다.
  - 트랜짓의 `normalizedName`이 바뀌거나(예: `the-labyrinth`) 새 트랜짓이 생기면 조건 없이 표시된다.
  - 조건 없는 4개는 어느 표에도 없어서, 원본에 `switches`나 `transferItem`이 생기면 조건부로 바뀐다.

  지금 만든 데이터는 맞다. 문제는 데이터를 다시 받을 때 틀어진다는 것이다.
- 고칠 방법: 빌드에서 표와 원본을 맞춰 보고, 어긋나면 멈춘다(최소한 `main()`에서 경고).
  1. `SHORELINE_EXIT_EXCLUDED` 또는 `SHORELINE_EXIT_REQUIREMENTS`의 키 중 `map.extracts[].name`에 없는 것이 있으면 오류.
  2. 쇼어라인 트랜짓 중 `SHORELINE_TRANSIT_CONDITIONS`에 없는 대상 맵이 있으면 오류 또는 경고.
  3. 주석과 맞추려면 조건 없는 탈출구도 표에 적는다(예: `SHORELINE_EXIT_UNCONDITIONAL = new Set(['Tunnel', 'Lighthouse_pass', 'Road to Customs', 'Road_at_railbridge'])`). PMC/shared 탈출구가 세 표 어디에도 없으면 오류를 내고, 이 표에 있는데 원본에 조건이 생겨도 오류를 낸다. 3을 하지 않는다면 `shoreline.ts:22` 주석을 실제 동작("제외 목록과 조건 문구만 이 표를 따른다")으로 고친다.

  테스트 픽스처에는 이미 표의 키 8개가 모두 있다. 그래서 1은 그대로 테스트할 수 있다. 2는 픽스처의 세관 트랜짓("조건 표에 없음" 사례)과 부딪히므로, 순수 함수로 분리해 "어긋난 목록"을 돌려주게 하고 그 반환값을 테스트하는 것이 간단하다.

---

## Minor

### M1. 기본 줌에서 트랜짓 표지와 이름이 다른 글자를 가린다
- 위치: `src/app/app.css:528-533` (이름을 표지 아래 13px에 둠), `src/app/MapView.tsx:158-161`
- 근거: 1920×1080, 기본 줌 −0.5에서 화면 위치(`getBoundingClientRect`)로 겹침을 쟀다. 화면에서도 확인했다.
  - "쇄빙선 »" 이름이 Pier Boat 탈출구 표지 아래 깔린다(약 180px², 이름의 30%). 마커 칸(600)이 지명 칸(300) 위에 있어서 글자가 표지에 덮인다. 루트 전에는 탈출구가 모두 보이므로 늘 생긴다.
  - 등대 트랜짓 겹화살표가 "Path to Lighthouse" 탈출구 이름의 "Lighthouse" 부분을 덮는다(약 200px²).
  - 미궁 표지가 "서관" 지명에, 쇄빙선 표지가 "선착장" 지명에 걸친다(45px², 198px²).
  - 줌 1에서는 겹치지 않는다. 레이드 중 흘끗 보는 기본 화면에서 생기는 문제다.
- 고칠 방법:
  - 쇄빙선: 쇄빙선 트랜짓은 Pier Boat의 왼쪽 위(SVG 기준 −20, −38)에 있다. 트랜짓 이름을 겹화살표 왼쪽에 두면 피한다. 예: `.map-label.is-transit span { transform: translate(calc(-100% - 12px), -50%); }`. 다른 트랜짓 이름도 함께 옮겨지므로 넷 다 다시 본다.
  - 등대: 이 경우는 트랜짓 *표지*가 탈출구 *이름*을 덮는다(트랜짓이 Path to Lighthouse의 오른쪽 아래 +32, +40에 있음). 트랜짓 이름을 옮겨도 풀리지 않는다. 그 탈출구 이름만 표지 위로 올리는 등 지점별 이름 방향을 작은 표로 두거나, 기본 줌에서는 받아들이고 줌을 키우면 풀리는 것으로 둔다.
  - 지명("서관", "선착장")에 표지가 걸치는 것은 위치가 원본 좌표라 피하기 어렵다. 받아들여도 된다.

  고친 뒤 기본 줌에서 다시 확인한다.

### M2. 설계 문서가 이번 결정과 맞지 않는다
- 위치: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md:83`, `:192`, `:207-208`
- 문제:
  - `:83` 데이터 출처 표에 `Map.transits`와 "탈출구·트랜짓 조건은 EFT Library에서 손으로 옮긴 표(2026-11-10 확인)"가 없다.
  - `:192` "강조색은 앰버 하나, 탈출구만 예외로 녹색"인데 맵 이동 빨강(`--transit: #d9534f`)이 새 예외로 생겼다.
  - `:207-208` "스폰 선택 후: 경로 선, 번호 붙은 목표 마커, 선택된 탈출구 하나만 보인다"인데, 맵 이동은 루트 전후로 늘 보인다(요구사항대로).
- 고칠 방법: 세 곳에 이번 사용자 결정을 **[사용자, 2026-11-10]** 표시와 함께 적는다. 덧붙여 `--transit`은 `--warn`과 같은 값이다. 의도적으로 같게 둔 것이면 `--transit: var(--warn);`으로 써서 그 의도를 드러내고, 경고 빨강과 구분하고 싶다면 다른 값을 정한다.

### M3. 남은 협동 탈출 자동 문구가 표 문구와 다르다
- 위치: `scripts/build-quest-data.ts:203`
- 문제: 쇼어라인의 협동 탈출구는 이제 표 문구 "협동 탈출 (스캐브 + PMC)"를 쓰므로 자동 문구 "협동 탈출(스캐브 필요)"은 지금 데이터에서는 쓰이지 않는다. 새 coop 탈출구가 생기면 같은 조건이 다른 문구로 나온다.
- 고칠 방법: 자동 문구를 "협동 탈출 (스캐브 + PMC)"로 맞춘다. I2의 3을 하면 새 탈출구는 빌드에서 걸리므로 이 분기를 지워도 된다.

### M4. CSS 중복
- 위치: `src/app/app.css:528-533` 와 `:516-521`, `:711-717` 와 `:683-689`
- 문제: `.map-label.is-transit span`은 `.map-label.is-exit span`과 색만 다르고, `.pin-transit svg`는 `.pin-exit svg`와 완전히 같다.
- 고칠 방법: `.map-label.is-exit span, .map-label.is-transit span { … }`, `.pin-exit svg, .pin-transit svg { … }`로 묶고 색만 따로 둔다. M1에서 이름 위치를 바꾸면 첫째 묶음은 필요 없어질 수 있다.

---

## 테스트에 대해

- 좋은 점: 제외 3개, 정확한 조건 문구 5개, 원본 통행료를 표 문구가 덮는 사례(V-Ex, Mountain Bunker), 트랜짓 배열(조건 있음·없음, 지하 층), 조사 선택을 모두 테스트한다. 위치로 고르던 `exits()[3]`을 `exit('RedRebel_alp')`로 바꿔 순서에 덜 묶이게 한 것도 좋다.
- 빠진 것:
  - I1의 오래된 `quests.json` 거부 테스트.
  - I2의 표·원본 어긋남 테스트.
  - 대상 맵이 없는 트랜짓에서 빌드가 멈추는 분기(`scripts/build-quest-data.ts:320`)에 테스트가 없다. 픽스처에서 트랜짓 하나의 `map`을 없는 id로 바꿔 `toThrow(/트랜짓/)`를 확인하면 된다.

## 범위 밖 참고 (이번 diff가 만든 문제는 아님)

- 실제 데이터에서 Climber's Trail(`RedRebel_alp`, y = −1)이 `floorOf`의 `y >= -1 → 2층` 규칙에 걸려 `floor: '2층'`이 된다. 야외 절벽 길이다. 고른 탈출구의 층은 `RaidPanel.tsx:52`에 보인다. 조건부라 기본 후보는 아니지만, 퀘스트가 이 탈출구를 지정하면 "2층"으로 나온다. 픽스처는 y = −3이라 테스트에서는 드러나지 않는다.
- 탈출구 이름은 `maps_ko`에도 영어로 되어 있어("Path to Lighthouse", "Road to North V-Ex" 등) 지도에 영어로 나온다. 이번 요구사항 범위는 아니다.
