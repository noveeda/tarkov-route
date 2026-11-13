# 리저브 맵 검토 결과 (보고만 함)

- 범위: `git diff main...HEAD` (브랜치 noveeda/reserve-map), 커밋 97ca736, 73fbaf4
- 기준: 계획 `docs/superpowers/plans/2026-11-13-map-batch.md` Review Focus 1~5, 설계 `docs/superpowers/specs/2026-11-09-tarkov-route-design.md`, 원장 `progress.md`, 사용자 판정(2026-11-14)
- 검토자: 별도 Claude 워커, 2026-11-14. 코드는 고치지 않았다.

## 직접 돌린 검사

| 검사 | 결과 |
|---|---|
| `npx tsc -b && npx vitest run && npm run lint` | 통과. 37 files, 531 tests. reserve.test.ts의 실데이터 시험 12개도 건너뛰지 않고 돌았다(`data/raw/json`, `Reserve.svg` 있음) |
| 생성된 `public/data/reserve/cost-grid.bin`과 지금 설정으로 다시 만든 격자 비교 | 592×546, 다른 칸 0 |
| 가장 큰 연결 지역 중 Terrains 밖의 칸 | 0. 경계 밖 도로·철길(자홍 2658칸)은 모두 따로 떨어져 있다 |
| 지뢰밭 다각형 안의 통과 칸 | 57칸. 모두 남쪽 변을 따라 대각선으로 한 줄(94,3 → 237,42), 변에서 1m 안쪽. 원장 판정 그대로 |
| 실제 경로 점 검사(퀘스트 64개 각각 × 스폰 16, 그리고 전 퀘스트 한 묶음 × 스폰 16): 지뢰밭 안 / Terrains 밖 | 경로 점 124,754개 중 지뢰밭 안 0, Terrains 밖 0 |
| 탈출구 POI 7개의 exitKey ↔ `RESERVE_EXIT_REQUIREMENTS` 키 ↔ 이름 | 7개 모두 맞고 모두 conditional이며 conditionReason이 있다(Armored Train=EXFIL_Train, Exit to Woods=reserve_secret_minefield, Cliff Descent=Alpinist, Sewer Manhole=EXFIL_vent, D-2=EXFIL_Bunker_D2, Bunker hermetic door=EXFIL_Bunker, Scav Lands (Co-Op)=EXFIL_ScavCooperation). 원본 탈출구 11개 모두 `switches: []` → `exitIgnoredSwitches`가 빈 표인 것도 맞다 |
| 탈출구를 지정하는 리저브 미션 | 2개뿐: 되갚아주기 → `Alpinist`, 시시포스 → `EXFIL_Train`. 두 키 모두 POI에 있어서 `exitRestrictionMissing`는 생기지 않는다 |
| 다른 맵(커스텀·쇼어라인) 실데이터 | 조건 없는 탈출구가 각각 3개, 4개라 `conditionalOnlyExits`는 항상 `[]`. 그러면 RouteList·NextBlock이 바뀌기 전과 같은 DOM을 그린다(`ConditionalExitList`는 null, 제목 삼항식은 원래 문자열). `scripts/`, `src/engine/`, `src/data/`는 바뀌지 않아 다른 맵 생성물에도 영향이 없다. 우드·라이트하우스 등은 이 브랜치의 `ROUTE_MAPS`에 없다 |

## Critical

없음.

## Important

### I1. "경계 밖 통과"를 막는 시험이 없다(Review Focus 3) — `tests/maps/reserve.test.ts:96-192`
- 근거: 계획 Review Focus 3은 "루트가 지뢰밭·경계 밖을 지나지 않는다. 시험으로 막는다"이다. 지뢰밭은 `:152` 시험이 막는다. 하지만 경계 밖 도로·철길(통과 칸 2658)이 큰 연결 지역에 붙지 않는다는 것은 원장 메모와 캡처로만 남아 있고 시험은 없다. `:121`의 90% 시험은 2658칸(통과 칸의 약 1.7%)이 큰 지역에 붙어도 통과한다.
- 지금 상태: 문제없다. 위 표대로 큰 연결 지역 중 Terrains 밖 칸은 0이고, Terrains 밖을 지나는 경로 점도 0이다.
- 위험: Fence_ext 선 굵기(1.5)나 칠하기 순서를 바꾸면, 또는 원본 SVG가 바뀌면 경계 밖 도로가 안쪽과 이어질 수 있다. 설정 해시 시험은 설정 변경만 잡고 SVG 변경은 못 잡는다.
- 제안: 같은 describe 안에 시험 하나를 더한다. `buildCostGrid(svg, viewBox, [{ ids: ['Terrains'], cost: 10 }], 1)`로 Terrains 덮개를 만들고 "가장 큰 연결 지역의 칸은 모두 Terrains 위"를 확인한다(지금 0칸이라 바로 통과한다). 공용 코드는 고치지 않아도 된다.

## Minor

### M1. 세로 미션 띠에서 7줄짜리 조건 목록이 정류장마다 보인다 — `src/app/RaidPanel.tsx:109-114`
- 근거: `nextIdx !== null`(정류장이 남은 동안)일 때도 "탈출: 조건부 탈출구만 있음"과 7개 목록 전체를 그린다. 세로 배치의 `MissionBar`는 `NextBlock`을 그대로 쓰므로(`src/app/MissionBar.tsx:20`) 띠가 레이드 내내 약 260px로 커지고, `[ 완료 ]` 버튼(`.mission-bar .done-btn`, position absolute top/bottom 0)도 그 높이로 늘어난다. 지도 칸은 그만큼 줄어든다(`data/raw/captures/reserve-map/reserve-final-portrait.png`).
- 판정 해석: 사용자 판정은 "루트 끝(다음 미션 띠·루트 목록·RaidPanel '탈출' 자리)"이다. 구현은 정류장이 남은 동안의 "탈출:" 줄까지 '탈출 자리'로 읽었다. 틀린 해석이라고 할 수는 없지만, 레이드 중 세로 화면을 계속 차지하는 것은 사용자가 확인할 일이다.
- 제안: 정류장이 남은 동안은 한 줄("탈출: 조건부 탈출구만 있음")만 두고, 목록은 `nextIdx === null`과 루트 목록 EX 행에서만 펼친다. 또는 사용자에게 지금 모습을 보여 주고 결정을 받는다.

### M2. 루트가 있으면 지도에 탈출구 마커가 하나도 없다 — `src/app/view.ts:216-219`(바뀌지 않은 코드), `src/app/MapView.tsx:418`
- 근거: `exitPoisToShow`는 루트가 있으면 `route.exitPoiId`인 탈출구만 남긴다. 리저브는 탈출구를 고르지 않으므로(`exitPoiId === null`) 마커가 0개다. 목록에 이름은 7개 나오지만 위치를 보려면 "모든 탈출구"를 눌러야 한다(가로 캡처 `reserve-final-landscape.png`에도 탈출구 마커가 없다).
- 사용자 판정 범위 밖이고 설계 7("루트가 있으면 고른 탈출구 하나만")과도 맞다. 개선할지는 사용자가 정한다. 예를 들어 `conditionalOnlyExits`가 비어 있지 않으면 조건부 마커(회색)를 모두 보이게 할 수 있다.

### M3. 퀘스트가 지정한 탈출구에 닿지 못하면 "조건부 탈출구만 있음"이 나온다 — `src/app/view.ts:223-228`
- 근거: `conditionalOnlyExits`는 `route.exitRestricted`를 보지 않는다. 되갚아주기(Alpinist)를 골랐는데 풀이기가 탈출구에 닿지 못해 `exitPoiId === null`이 되면(예: 스폰이 보정되지 않음) 일반 7개 목록을 보여 준다. 사용자는 "퀘스트가 요구한 Cliff Descent에 닿지 못함"을 알 수 없다. 커스텀은 같은 경우 "탈출구 없음"으로 나온다.
- 지금 데이터에서는 일어나지 않는다. Alpinist와 EXFIL_Train은 큰 연결 지역에 있고, 원장 루트 검사의 도달 불가도 0이다. 바꾼다면 `exitRestricted`일 때는 빈 배열을 돌려주면 된다.

### M4. 원장 사실 오류 두 개 — `progress.md:49`, `progress.md:8`·`:20`, `src/maps/reserve.ts:26`
- `progress.md:49` "탈출 지정 미션 4개만 탈출구 고름": 탈출구를 지정하는 미션은 2개다(되갚아주기 → Alpinist, 시시포스 → EXFIL_Train). 탈출구가 있던 64회는 미션 2개 × 스폰 16에, 두 미션이 들어간 묶음 2개(묶음 1, 2) × 스폰 16을 더한 수다. 결과 문서로 옮기기 전에 고칠 것.
- `progress.md:8`·`:20`, `reserve.ts:26` "헬기 잔해(path.chopper)는 id 없음": 원본에는 `<path id="Chopper" class="chopper">`(Reserve.svg 282행)로 id가 있다. 칠하기 규칙으로 못 고르는 진짜 이유는 `findLayers`가 `<g>`의 id만 고르기 때문이다(`scripts/build-cost-grid.ts:182`). 결론(칠하지 않음)은 그대로 맞다. 그 path는 회전날개까지 포함하므로 0으로 칠하면 오히려 넓게 막는다. 이유 문구만 고칠 것.

### M5. 화면 동작의 회귀 시험이 합성 데이터뿐이다 — `tests/app/view.test.ts:332-354`
- 근거: Task 2 판정의 "다른 맵 표시 그대로(시험으로 막음)"는 합성 Poi로 만든 `conditionalOnlyExits` 단위 시험 3개가 전부다. 실데이터로 "커스텀·쇼어라인 → `[]`, 리저브 → 7개(키 순서·문구)"를 확인하는 시험은 없고, RouteList·NextBlock을 그리는 시험도 없다(저장소에 컴포넌트 시험 자체가 없다).
- 함수가 단순하고 위 실데이터 확인에서도 맞아서 지금 결함은 아니다. reserve.test.ts의 실데이터 describe에 `conditionalOnlyExits(buildMapData(raw, { map: RESERVE }).pois, null)`의 길이가 7인지 확인하는 줄 하나를 더하면 연결이 굳는다.

### M6. 뒷문 퀘스트의 "비밀 탈출구로 탈출하기"는 탈출구가 정해지지 않는다(원본 데이터 한계, 이 브랜치 결함 아님)
- 원본 목표 `608a94ae1a66564e74191fc6`에는 `exitName`이 없다(`exitStatus`만 있음). 그래서 루트는 Exit to Woods(`reserve_secret_minefield`, 리저브의 비밀 탈출구)로 끝나지 않고 7개 목록을 보여 준다. 목록에 Exit to Woods와 조건이 있으니 쓸 수는 있다. 결과 문서의 "알려진 한계"에 한 줄 적어 두기를 권한다.

### M7. 작은 마크업 문제 — `src/app/RouteList.tsx:19`, `:69-71`
- `:69-71`: `<span className="stop-body">` 안에 `<ul>`이 들어간다. span에는 원래 인라인 내용만 들어간다. `.stop-body`가 `display: flex; flex-direction: column`이라 보이는 데는 문제가 없고 React 경고도 없다.
- `:19`: 목록 항목 key가 `label`이다. 지금 리저브 탈출구 이름 7개는 서로 달라 문제없다. 같은 이름의 탈출구가 있는 맵이 생기면 key가 겹친다. `exitKey`나 id를 같이 넘기면 안전하다.

### M8. 5층을 '4층'으로 표시 — `src/maps/reserve.ts:80-86`
- 원장 판정대로 표시에만 쓰이고(`hasFloors: false`), 공용 `Floor` 타입을 고치지 않으려고 고른 것이다. 지금 리저브 POI 중 '4층'은 2개다. 판정에 동의하며 병합 때 다시 보면 된다.

## 원장 판정(Ruling) 평가

| 판정 | 평가 |
|---|---|
| svgBounds(592×546)를 넣고 viewBox = planeSize(svgBounds) | 동의. `src/engine/coords.ts:60`이 그림 범위로 svgBounds를 쓰고, 생성 격자가 설정과 칸 단위로 같으며, 지명 라벨이 모두 평면 안에 있다. 겹침 캡처에서도 건물·도로·탈출구가 맞는다 |
| exitUnconditional을 비움 | 사용자 판정(2026-11-14)으로 정리됐다. 구현은 판정대로 조건 없는 탈출구가 있는 맵에서는 아무것도 바꾸지 않는다 |
| 지뢰밭 시험의 1m 경계 허용 | 동의. 허용으로 남는 칸은 남쪽 변 위 한 줄 57칸뿐이고, 실제 경로 점은 지뢰밭 안에 0개다. Exit to Woods 지점(252.5, 52.4)은 지뢰밭 남쪽 변에서 약 5.5m 바깥(지도 쪽)이고, 0.94m 옮겨 (252, 51)에 놓인다 |
| 5층 → '4층' | 동의(M8) |
| hazards 타입을 시험 파일 안에서만 붙임 | 동의. 공용 스크립트를 고치지 않는 범위에서 맞는 선택이다 |
| 헬기 잔해 칠하지 않음 | 결론에 동의. 이유 문구는 틀렸다(M4) |
| 조건 이유가 없으면 "조건 확인 필요" | 동의. 계획 문구와 같다. 리저브는 7개 모두 이유가 있다 |
| 판정을 공용 화면 코드로 구현(view.ts·RouteList·RaidPanel·app.css) | 동의. 다른 맵은 `[]`이라 DOM이 같다. 범위 해석은 M1, 시험 충실성은 M5 참고 |

## 검토하지 않은 것
- EFT Library 조건 문구의 내용(열차 도착 시각, Exit to Woods의 Minefield map 등)은 다시 대조하지 않았다. 사용자가 2026-11-14에 승인한 표다. 데이터 키가 맞는지만 확인했다.
- Orca 브라우저로 직접 띄워 보지는 않았고, 원장의 캡처 4장을 봤다.
