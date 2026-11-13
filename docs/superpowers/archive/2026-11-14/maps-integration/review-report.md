# maps-integration 검토 보고 (2026-11-14)

범위: `main...HEAD`(noveeda/maps-integration, c84a588). 검토만 했고 코드·문서는 고치지 않았다.

## 방법

- 여섯 맵 브랜치 각각에 대해 `git diff -U0 main...noveeda/<맵>-map`에서 공용 파일(맵 자기 설정·시험·결과 문서 밖)에 **더한 줄**을 모두 뽑아 HEAD 파일에 남아 있는지 기계적으로 대조했다. 빠진 줄 13개는 모두 병합 지점에서 합쳐진 줄이었다(아래 1절). 브랜치가 **지운 줄**이 HEAD에 되살아난 것도 같은 방식으로 찾았고, 걸린 3개는 모두 다른 줄의 부분 문자열이 우연히 겹친 것이었다.
- 충돌을 손으로 푼 파일(build-cost-grid.ts, route-maps.ts, RaidPanel.tsx, guideCard.ts, 시험들)과 자동 병합된 파일(build-quest-data.ts, questRoute.ts, GuideCard.tsx, RouteList.tsx, MapView.tsx, QuestPanel.tsx, view.ts, types.ts, app.css)은 브랜치 tip의 diff와 나란히 읽었다.
- 생성된 `public/data/<맵>/quests.json` 8개에서 맵별 기능 사용(지하 스폰, 조건부 탈출구, 탈출 안내, noWalk, carry, 영역 미션)을 셌다.
- `npx vitest run tests/scripts/build-cost-grid.test.ts tests/app/mapChoice.test.ts tests/app/view.test.ts`: 3파일 87개 통과.

## Critical

없음.

## Important

### I1. 지하 스폰 툴팁이 리저브·팩토리에 새로 생겼는데, 아무도 확인하지 않았다(통합이 만든 새 동작)

- 위치: `src/app/view.ts:253`(`spawnFloorNote`), `src/app/MapView.tsx:157-168`(`spawnTip`), 근거 문서 `docs/superpowers/specs/2026-11-13-ground-zero-map-results.md:89`.
- 무엇: ground-zero 브랜치가 넣은 "지하 스폰이면 툴팁 이름 밑에 작은 '지하'"는 모든 맵에 붙는다. ground-zero 브랜치는 main(쇼어라인·커스텀) 위에서 만들어졌고, 결과 문서도 "지금 생성물 중 지하 스폰은 그라운드 제로뿐"이라고 적었다. 통합 뒤 생성물을 세면 다음과 같다.
  - reserve: 스폰 무리 16개 중 4개가 `지하`(스폰 2·11·14·15). PMC 스폰 79개 중 19개가 Bunkers 레이어에 걸린다. 이 가운데 4개는 높이 y=12.6이다. Bunkers 범위 가운데 하나가 `[-10000, 18]`이라 걸리는 것이다.
  - factory: 스폰 무리 17개 중 6개가 `지하`(스폰 2·4·7·11·12·13). PMC 스폰 85개 중 30개가 y −2.6~−3.9이고, Tunnels(−1 이하)에 걸린다.
  - reserve·factory 브랜치에는 이 표기가 없었다. 두 맵의 `floorOf`는 그동안 정류장 "건물 층은 대략" 표시에만 쓰였고, 스폰 층 판정을 사용자나 검토가 본 적이 없다. 통합 화면 확인(progress.md 화면 절)도 스폰 툴팁은 보지 않았다.
- 왜 문제인가: 사용자 판정(2026-11-14)은 그라운드 제로에서 내려졌다. 이제 다른 두 맵에서 10무리의 표시가 바뀌는데, 판정이 맞는지 검증된 적이 없다. 특히 리저브 y=12.6 스폰과 팩토리 −2.6 m 스폰 24개가 정말 지하인지는 확인되지 않았다. 문서의 "그라운드 제로뿐"이라는 문장도 이제 틀렸다.
- 고치는 방향:
  - 리저브·팩토리 지하 스폰 몇 곳을 지도에서 찍어 사용자에게 확인받는다. 맞으면 ground-zero 결과 문서 89줄을 "리저브 4무리·팩토리 6무리에도 붙음"으로 고친다.
  - 틀린 판정이 있으면 그 맵의 `floorOf`를 고친다. 아니면 표기를 맵 설정 플래그로 그라운드 제로에만 켠다. 어느 쪽으로 할지는 사용자 결정이다.

## Minor

### M1. `buildMapCostGrid`의 `cellSize` 인자는 남은 흔적이고, supersample과 어긋난 조합을 허용한다

- 위치: `scripts/build-cost-grid.ts:315`.
- 무엇: `cellSize = map.cellSize ?? CELL_SIZE`를 명시 인자로 바꿀 수 있지만 `supersample`은 늘 `map.supersample`을 따른다. 예를 들어 `buildMapCostGrid(svg, FACTORY, 1)`이면 1 m 칸을 4×4로 잘게 렌더한다. 이런 격자는 빌드가 만들지 않는다. 지금 이 인자를 쓰는 곳은 `tests/maps/woods.test.ts:39`(`WOODS`, 1)뿐이고 값이 기본값과 같아 결과는 맞다.
- 고치는 방향: 인자를 없애고 woods 시험을 `buildMapCostGrid(svg, WOODS)`로 바꾼다. 아니면 cellSize와 supersample을 함께 넘기게 한다.

### M2. 맵 시험 대부분이 빌드와 다른 함수로 격자를 만든다

- 위치: `tests/maps/factory.test.ts:86`, `reserve.test.ts:102`, `interchange.test.ts:70`, `lighthouse.test.ts:65`, `ground-zero.test.ts:69`(모두 `buildCostGrid(..., paintOrder, 1 또는 FACTORY.cellSize!, FACTORY.supersample)`).
- 무엇: woods 검토가 "빌드와 시험이 같은 함수"(`buildMapCostGrid`)로 정했고, 통합으로 빌드 main은 모든 맵에서 그 함수를 쓴다. 그런데 다른 맵 시험은 인자를 손으로 옮겨 적은 `buildCostGrid`를 그대로 쓴다. 지금은 woods 말고 noWalkAreas가 있는 맵이 없고, factory 인자도 맵 설정과 같아서 결과가 같다. 하지만 어느 맵에 noWalkAreas나 cellSize·supersample이 새로 붙으면 시험만 옛 격자를 보게 된다.
- 고치는 방향: 맵 전체 격자를 만드는 시험(각 맵 `beforeAll`)은 `buildMapCostGrid(svg, <MAP>)`로 바꾼다. 레이어 하나만 칠하는 보조 격자는 그대로 둔다.

### M3. LayerRule 안에서 좌표계가 둘이다(rects는 원본 SVG 좌표, paths는 평면 좌표)

- 위치: `src/maps/route-maps.ts:23-24`, `scripts/build-cost-grid.ts:218-228`.
- 무엇: factory `rects`는 늘이기(stretch) 안쪽에 들어가 원본 SVG 좌표를 쓴다. lighthouse `paths`는 늘이기 바깥이라 평면 좌표(m)를 쓴다. `NoWalkArea.rect`도 평면 좌표다. 각 브랜치의 의미는 그대로 지켜졌고 주석에도 적혀 있다. 그래서 지금 틀린 곳은 없다. 팩토리 원본 130.82×141.23과 평면 131.9×142.5의 차이는 약 0.8%로, 창문 사각형 위치에서 0.2 m 안쪽이다.
- 다만 같은 타입의 두 필드가 다른 좌표계를 쓴다. 다음 맵에서 `rects`를 평면 좌표로 적는 실수가 나기 쉽다.
- 고치는 방향: 맞출 필요는 없다. `LayerRule` 주석에 "rects만 원본 SVG 좌표(늘이기 전), paths·NoWalkArea는 평면 좌표"를 한 줄로 모아 적는 정도면 된다. 좌표계를 하나로 맞추려면 factory 생성물이 바뀌는지 확인해야 한다.

### M4. mapChoice 시험의 비루트 맵 예가 또 하드코딩이다

- 위치: `tests/app/mapChoice.test.ts:51`.
- 무엇: lighthouse를 the-lab으로 바꾼 것은 시험 의도에 맞는다. 루트 맵은 "Quest Route"이고 woods·lighthouse 둘 다 확인하며, 비루트 맵은 "Map"을 확인한다. 하지만 이번에 lighthouse에서 깨진 것과 같은 방식으로, 랩이 루트 맵이 되면 또 깨진다(streets가 다음 차례이고, 랩도 같은 처지다).
- 고치는 방향: registry에서 `ROUTE_MAPS`에 없는 맵 하나를 골라 그 이름으로 기대값을 만든다. 아니면 지금처럼 두고, 맵을 추가하는 체크리스트에 이 시험을 적어 둔다.

## 확인했고 문제 없는 것

1. **build-cost-grid.ts 병합**
   - woods: `outside`, `blockNoWalkAreas`, `buildMapCostGrid`가 모두 남았다.
   - lighthouse: `paths`는 늘이기 바깥에서 칠한다.
   - factory: `rects`는 늘이기 안쪽에 있고, `supersample`의 높이 허용과 통과/막힘 기준도 남았다.
   - 화소 판정 `hit()`는 k=1 길과 k>1 길 모두 `outside`를 따른다.
   - 빌드 main은 `buildMapCostGrid(svg, map)`이고, 이것이 `map.cellSize ?? 1`과 `map.supersample ?? 1`을 따른다. factory 브랜치 main(`map.cellSize ?? CELL_SIZE, map.supersample ?? 1`)과 같다. `CELL_SIZE`가 함수 뒤에 선언됐지만, 기본 인자는 호출할 때 평가되므로 문제없다.
2. **outside + supersample 경계**: resvg 높이가 `height*k - k`까지 모자라 마지막 칸 줄에 화소가 없으면 `total = 0`이다. 그러면 어느 규칙도 칠하지 않아 그 줄은 초기값 0(막힘)으로 남는다. outside 막힘 규칙이 그 줄을 놓쳐도 결과는 막힘이다. 화소가 일부만 있는 줄은 통과와 막힘 둘 다 있는 화소만으로 판정하므로 일관된다. 지금 outside를 쓰는 맵(woods)과 supersample을 쓰는 맵(factory)은 겹치지 않는다.
3. **새 시험 'outside 막힘 규칙은 레이어 밖 화소가 하나라도 걸친 칸을 막는다'**(`tests/scripts/build-cost-grid.test.ts:105-110`)
   - 기대값 [10, 0, 0]: 칸 4는 레이어 안이고, 칸 5는 5.5까지만 덮여 밖 화소가 있으며, 칸 6은 밖이다.
   - supersample 길에서 `outside`를 무시하면 둘째 규칙이 레이어 안 칸 0~5를 막아 칸 4가 0이 되므로 실패한다. k=1 길의 outside는 기존 woods 시험(바탕 밖으로 나간 길)이 따로 지킨다. 의도를 지키는 시험이다.
4. **noWalkAreas + cellSize**: `blockNoWalkAreas`는 칸 중심을 `grid.cellSize`로 계산하고, 후보 판정(build-quest-data `noWalkOf`)은 평면 좌표 sx·sy를 쓴다. 0.25 m 격자에서도 맞는다. 지금 noWalk는 woods(1 m)뿐이다.
5. **route-maps.ts**: LayerRule(outside·paths·rects)과 RouteMap(cellSize·supersample·exitNotes·noWalkAreas·objectiveCarry)이 모두 남았다. ROUTE_MAPS는 8맵이다. 주석도 세 브랜치 것이 다 들어 있다.
6. **types.ts**: `Poi.note`, `Objective.carryItems`, `Objective.noWalk`.
7. **build-quest-data.ts**
   - interchange의 `mergeAreaZones`·`entriesOnZones`로 영역 진입점을 원래 zone 안으로 거른 뒤, woods noWalk 거르기를 한다. 일부만 안에 있는 목표는 안쪽 후보를 빼고, 모두 안에 있으면 사유를 붙인다.
   - 그 뒤 lighthouse `carryItems`, `exitNotes`의 `note`, `curatedTableMismatches`의 exitNotes·objectiveCarry 확인이 이어진다. 순서와 내용 모두 브랜치와 같다.
8. **questRoute.ts**: noWalk 목표는 후보를 비워 unreachable로 보내고, `Kit.carry`는 최댓값으로 모으며 퀘스트 순서로 정렬한다.
9. **RaidPanel.tsx**: `exitNoteText`(조건부면 조건, 아니면 안내)와 reserve `conditionalOnlyExits`, `ConditionalExitList`, 정류장 남은 동안의 한 줄 표시, lighthouse `next-carry` 줄이 모두 들어 있다. `exitNote`는 탈출구가 있을 때만, `condExits`는 탈출구가 없을 때만 나오므로 둘이 겹치지 않는다.
10. **RouteList.tsx**(`ConditionalExitList`, EX 행, 도달 불가 행 noWalk), **GuideCard.tsx**(gc-nowalk, gc-carry), **guideCard.ts**(`noWalk?`, `carry`), **QuestPanel.tsx**(woods nowalk 표기), **MapView.tsx**(`spawnTip`과 lighthouse `exitTip`의 `conditionReason ?? note`), **app.css**(.nowalk, .gc-nowalk, .gc-carry, .next-carry, .cond-exits, .cond-exit-name, .tip-sub): 모두 남았다.
11. **conditionalOnlyExits와 다른 맵**: 생성물에서 탈출구가 모두 조건부인 맵은 리저브(7/7)뿐이라 다른 맵 표시는 그대로다. 이 함수는 도달 가능성을 보지 않는다. 그래서 조건 없는 탈출구가 모두 noWalk 안이거나 보정 불가인 맵이 생기면 목록 없이 "탈출구 없음"만 보인다. 지금은 그런 맵이 없다(woods route-check에서 탈출구 없음 0).
12. **carry와 noWalk가 같은 카드에 있을 때**: 둘 다 줄로 그려진다(미션 문구 → noWalk → 층 → 소지품). noWalk 목표의 소지품도 준비물에 들어가는데, 열쇠가 도달 불가 목표에도 잡히는 기존 동작과 같다. 생성물에 둘을 함께 가진 목표는 0개다.
13. **lighthouse exitNotes와 조건부 탈출구**: 안내 문구는 조건 없는 탈출구에만 있다(`curatedTableMismatches`가 확인). 생성물에서 note가 있는 탈출구는 등대 1개뿐이다.
14. **kitSections '소지품'**: 빈 섹션은 걸러지므로 다른 맵 준비물은 그대로다.
15. **시험 병합**: guideCard.test(기존 기대값에 `carry: null`을 더함, woods noWalk 시험과 lighthouse carry 시험 둘 다), questRoute.test(noWalk와 carry 둘 다), view.test(import 둘 다), mapChoice.test(M4 말고는 의도 유지).
16. **브랜치가 지운 줄이 HEAD에 되살아난 것**: 없음.
