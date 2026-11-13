# maps-integration 원장 (2026-11-14)

기준: main ad7cd1a. 합칠 브랜치(순서): woods, reserve, lighthouse, interchange, factory, ground-zero. streets 제외(사용자 문 찍기 대기).

## 공용 코드 수정 판정 요약 (각 결과 문서·원장에서)
- woods: build-cost-grid(LayerRule.outside, blockNoWalkAreas), route-maps(RouteMap.noWalkAreas, LayerRule.outside), types(noWalk), build-quest-data(noWalk 후보), questRoute(noWalk → unreachable), guideCard/GuideCard/QuestPanel/RouteList/app.css. customs-baseline 시험 추가.
- reserve: view.ts(conditionalOnlyExits), RouteList.tsx(ConditionalExitList), RaidPanel.tsx(NextBlock), app.css(.cond-exits).
- lighthouse: route-maps(LayerRule.paths, RouteMap.exitNotes·objectiveCarry), build-cost-grid(paths), types(Objective.carryItems, Poi.note), build-quest-data, questRoute(Kit.carry), view/guideCard/GuideCard/RaidPanel/MapView/app.css.
- interchange: build-quest-data(mergeAreaZones, entriesOnZones).
- factory: route-maps(RouteMap.cellSize, supersample, LayerRule.rects), build-cost-grid(cellSize, rects, supersample).
- ground-zero: view.ts(spawnFloorNote), MapView.tsx(spawnTip), app.css(.tip-sub).

## 진행
- 병합 1 woods: 충돌 없음. data/raw·public/data를 main 체크아웃에서 먼저 복사(실데이터 시험이 원본을 읽음). tsc·vitest 539/539·lint 통과.
- 병합 2 reserve: 충돌 route-maps.ts ROUTE_MAPS 항목(woods·reserve 둘 다 둠, import 둘 다). RouteList.tsx는 자동 병합(woods noWalk 표시 + reserve ConditionalExitList 둘 다 남음 확인). tsc·vitest 555/555·lint 통과.
- 병합 3 lighthouse: 충돌 4파일, 모두 양쪽 살림. route-maps.ts(LayerRule에 woods outside + lighthouse paths 둘 다, RouteMap에 noWalkAreas + objectiveCarry 둘 다, ROUTE_MAPS 세 맵), RaidPanel.tsx(exitNote는 lighthouse exitNoteText — 조건부 탈출구 조건 문구를 포함하는 상위 함수 — + reserve condExits 유지), guideCard.ts(CardContent에 noWalk?·carry 둘 다), view.test.ts import 둘 다. 자동 병합 build-cost-grid.ts(outside 판정 + paths 칠하기 + blockNoWalkAreas)·questRoute.ts(noWalk 후보 비움 + Kit.carry)·GuideCard.tsx(nowalk·carry 줄) 확인. 깨진 시험 1개: mapChoice pageTitle — woods 브랜치가 '비루트 맵' 예로 lighthouse를 썼는데 이제 루트 맵 → lighthouse는 'Quest Route', 비루트 예는 the-lab('The Lab Map')로 바꿈(시험 의도 유지). tsc·vitest 572/572·lint 통과.
- 병합 4 interchange: 충돌 route-maps.ts import·ROUTE_MAPS만(모두 둠). build-quest-data.ts 자동 병합(mergeAreaZones·entriesOnZones + woods noWalk 후보 처리 + lighthouse carry/note) 확인. tsc·vitest 589/589·lint 통과.
- 병합 5 factory: 충돌 3파일. build-cost-grid.ts — 화소 판정이 woods outside(레이어 밖을 칠함)와 factory supersample(칸을 k×k 화소로) 두 길을 모두 거치도록 hit() 하나로 합침. 빌드 main은 woods의 buildMapCostGrid(칠하기 + noWalkAreas 막기)를 쓰고, buildMapCostGrid가 맵 설정 cellSize·supersample을 따르게 함(기본 인자 cellSize = map.cellSize ?? 1, 기존 woods 시험 호출 그대로). route-maps.ts LayerRule = outside + paths + rects, ROUTE_MAPS에 factory. 시험 충돌은 양쪽 시험 모두 두고, 새 시험 'outside 막힘 규칙은 레이어 밖 화소가 하나라도 걸친 칸을 막는다'(supersample 4)를 더함 — supersample 길에서 outside를 빼면 실패함을 확인(RED) 후 되돌림. tsc·vitest 608/608·lint 통과.
- 병합 6 ground-zero: 충돌 route-maps.ts import·ROUTE_MAPS만(모두 둠). MapView.tsx 자동 병합(spawnTip + lighthouse 툴팁) 확인. tsc·vitest 620/620·lint 통과.
- build:data(8맵, build-data.log): 통과. 보정 결과(옮긴/10m 넘게/보정 불가)가 각 결과 문서와 같음 — 우드 26/3/11, 등대 43/12/5, 팩토리 14/0/1, 그라운드 제로 11/0/0, 커스텀 19/6/2.
- 생성물 비교(cmp-json.mjs, builtAt·questsBuiltAt만 다름): 쇼어라인·커스텀·quest-regions = main 체크아웃과 같음, 여섯 맵의 cost-grid.bin·distance-matrix.bin·map.svg 바이트 같음 + cost-grid/guides/quests/distance-matrix JSON 같음(각 맵 워크트리 생성물 기준). 공용 코드 병합이 어느 맵 생성물도 바꾸지 않음.
- 생성 뒤 tsc·vitest 620/620(건너뜀 0)·lint·build 통과. 기준 시험(쇼어라인·커스텀 설정·cost-grid.bin·quests.json, 각 맵 설정 해시) 모두 그대로 통과 → 기준 갱신 없음.
- 루트 검사(각 워크트리 route-check.ts 복사본 rc-<맵>.ts, 결과 rc-<맵>.out): 막힌 칸 점 모두 0.
  - woods 2296회 · 점 1,825,835 · 탈출구 없음 0 · 못 감 4(Train Depot, 의도) · 최대 209 ms(퀘스트 하나, 동시에 브라우저·빌드가 돌아 원래 133.6보다 느림, 기준 1500 안)
  - reserve 1072회 · 점 143,437 · 탈출구 없음 1008(조건부만, 의도) · 못 감 0
  - lighthouse 910회 · 점 699,789 · 섬 루트 26 · 섬 길 새는 루트 0 · 루트 끝 Armored Train 346/Path to Shoreline 280/Southern Road 226/Northern Checkpoint 58 (결과 문서와 같음)
  - interchange 1170회 · 점 749,608 · 0/0 (원장 748,484는 검토 I1 수정 전 값)
  - factory 748회 · 점 375,032 · 0/0 · 최대 17.3 ms
  - ground-zero 620회 · 점 156,353 · 0/0 · 최대 11.7 ms
  점 수가 각 결과 문서 값과 같음 → 병합 뒤 루트 결과도 그대로.
- 화면(dev 5181, Orca 브라우저 1400×788, capture.sh): 8맵 모두 루트 나옴. 캡처 data/raw/captures/integration-<맵>.png.
  - shoreline 정류장 28 · 4272 m · Tunnel(이전 저장 상태) / customs 8 · 1257 m · ZB-1011 / woods 8 · 1602 m · Northern UN Roadblock / reserve 3 · 120 m · 조건부 탈출구만 있음 + 조건 목록 / lighthouse 4 · 709 m · Armored Train + 탈출 안내 / interchange 1 · 874 m · Emercom Checkpoint / factory 3 · 196 m · Courtyard Gate / ground-zero 7 · 1145 m · Police Cordon V-Ex + 조건. 콘솔 오류 없음.
- 검토 워커 시작: dispatch ctx_c8d11f353c19 (claude-opus-5-5, 보고만), 명세 review-spec.md.
- 검토 결과(review-report.md): Critical 0, Important 1, Minor 4.
  - I1 고침: 지하 스폰 툴팁이 리저브 4무리·팩토리 6무리에도 붙음(통합이 만든 새 동작). 원본 높이 확인: 리저브 지상 스폰 -5~-11, 지하로 잡힌 무리에 y 12.6(Bunkers 범위 -10000~18에 걸림, 지상보다 20 m 위) — 판정이 틀린 것이 분명한 예. 팩토리 -2.6~-3.9 스폰 30개(Tunnels)는 미확인. RouteMap.undergroundSpawnNote(선택)를 더해 그라운드 제로만 켬. 시험 RED→GREEN(view spawnFloorNote off, route-maps '그라운드 제로만'). 그라운드 제로 설정 해시 166722687a5ba0b5 → b813a05bc5dd18c4(의도: 화면 표시 전용 필드 추가, 스크립트가 읽지 않아 생성물 그대로). 브라우저: 그라운드 제로 지하 툴팁 스폰 4·8·9·10·14(데이터와 같음), 리저브·팩토리 0. 리저브·팩토리를 켤지는 사용자 확인 항목.
  - M1 고침: buildMapCostGrid(svg, map)로 cellSize 인자 없앰(woods 시험 호출 바꿈). M3 고침: LayerRule 주석에 좌표계 한 줄. woods·factory cost-grid.bin 다시 만들어 각 워크트리와 같음.
  - M2(다른 맵 시험이 buildCostGrid 직접 사용)·M4(mapChoice 비루트 예 하드코딩) 미룸: 다른 맵 시험 파일 수정이고 지금 결과는 같음.
  - tsc·vitest 622/622·lint 통과.
- 끝: 결과 문서 dce2b2b. 코멘트 '통합 완료 … main 병합 승인 대기'.
