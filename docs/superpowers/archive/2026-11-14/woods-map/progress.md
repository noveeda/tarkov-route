# SDD ledger — plan: docs/superpowers/plans/2026-11-13-woods-map.md

Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (6.1~6.3, 9장 6단계). 선례: customs-map 계획·결과·원장(archive/2026-11-13/customs-map).
Setup: data/raw, public/data는 main 체크아웃(C:/Users/User/orca/projects/tarkov-route)에서 복사. npm ci(esbuild postinstall 경고만). 기준 suite: npx vitest run → 36 files, 516 passed (main 55e54ee).
Pre-flight: 작업 1(우드 설정·데이터) → 작업 2(검증·검토)가 작업 1 생성물을 씀. 공유 인터페이스는 기존 RouteMap 그대로, 충돌 없음.
Task 1: task-start 스크립트가 한국어 제목(### 작업 N)을 못 읽어 계획서 해당 절을 직접 읽음. BASE 55e54ee.

## Task 1
Task 1: 커스텀 기준 시험(tests/maps/customs-baseline.test.ts): 설정 해시 3f7b733e8767ea0e(vitest 변환 기준, tsx로 재면 함수 문자열이 달라 9d356ec985fa7e6f), cost-grid.bin 9b7a8ee05448c6cd, quests.json(builtAt 제외) c0e46986fb70d5b5 — main 체크아웃 public/data/customs 생성물과 같음을 확인. 스폰 반경 15→16·Trees 15→20으로 바꾸면 설정·격자 시험 실패 확인 후 되돌림.
Task 1: Ruling: mapChoice 시험의 pageTitle('woods') 기대값 'Woods Map' → 'Woods Quest Route'(우드가 루트 맵이 됨), 루트 맵 아닌 예로 lighthouse 'Lighthouse Map' 추가 — 계획에 없던 기존 시험 수정 — 틀렸다면 시험 한 줄.
Task 1: 숲 판정: Woods.svg에 숲 레이어가 없다. Base_Terrain은 class "land"(다른 맵의 Ground와 같은 색)인 맵 경계 안 전체 도형 하나이고, Dirt(class gravel)도 도형 하나. 숲·공터 구분 정보가 SVG에 없으므로 계획 시작안대로 바탕 15(우드는 대부분 숲), Dirt·길 10 — 틀렸다면(바탕 10) 루트가 길을 덜 따르고 숲을 직선으로 가로지름.
Task 1: Ruling: 길·철길이 바탕(맵 경계) 밖까지 그려져 있어 경계 밖 길이 통과 칸(10)이 된다(UN Roadblock 동쪽 길 등). LayerRule에 outside(레이어가 덮지 않은 칸을 칠함)를 더하고 우드 칠하기 끝에 { Base_Terrain, 0, outside }를 넣었다. 쇼어라인·커스텀 규칙에는 없어 결과 같음(기준 시험 통과) — 틀렸다면 경계 끝 탈출구 보정 거리만 달라짐. 시험: build-cost-grid 'outside 규칙…'·woods '지도 바탕 밖 칸은 모두 막힘' RED→GREEN.
Task 1: Ruling: Train Depot(지뢰밭으로 둘러싸인 동쪽 역)은 SVG 지뢰밭 도형이 철길을 따라 통로를 비워 둬서 걸어서 닿는다. EFT Library Railway Bridge to Tarkov 팁은 "걸어서는 지뢰에 막힘, BTR로 접근". 그런데 Shipping Delay - Part 2(사무실·창고·차고 정찰)와 A Helping Hand(Prapor 꾸러미) 목표 5개가 역 안에 있다. SVG(통로 있음)를 그대로 두고 '역은 걸어서 못 감' 시험(RED 확인)은 지웠다. 사용자 확인 항목 — 틀렸다면 역 목표 5개가 걸어서 가는 루트에 들어감(막으면 그 목표는 루트에서 못 감).
Task 1: 격자 결과: 1407×1356칸(평면, viewBox 1472.79×1420.60을 늘여 칠함). 비용 0 905,920 · 10 52,540 · 15 939,812 · 20 9,620. 덩어리 62개, 가장 큰 덩어리 = 통과 칸의 96.75%. 나머지 큰 조각: 서쪽·북쪽 가장자리 지뢰밭 바깥 띠 23,885칸, 남쪽 호수 아래 맵 경계(Map_Limit) 밖 6,037칸, 그 밖은 바위로 둘러싸인 작은 칸. 지뢰밭 166,493칸 모두 0. PMC 스폰 140개 모두 30m 안에서 큰 덩어리에 닿음.
Task 1: 스폰 묶음: 140개 → 15m 28무리(모두 5개, 지름 최대 16.4m). 20·25m도 같고 10m면 29무리(1·4개짜리 생김). 커스텀과 같은 15m.
Task 1: 탈출구 원본에 스위치 없음 → exitIgnoredSwitches 빈 표. EFT Library 목록에 PMC 탈출구 10개가 모두 있어 뺀 탈출구 없음. 스폰 쪽 제한 표시 없음 → exitSides 없음.
Task 1: Ruling: 맵 이동 조건: EFT Library는 4개 모두 "레이드 시작 1분 후"만 적고 위치 설명이 없다. 커스텀 표처럼 "○○ 탈출구 옆"을 적으려 했으나 가까운 PMC 탈출구가 있는 건 세관(RUAF Gate 44m)뿐이라 그것만 "RUAF Gate 탈출구 근처"로 적고 나머지(공장 128m Bus Stop, 리저브 94m Outskirts, 등대 147m Outskirts)는 시간 조건만 둠 — 틀렸다면 문구 세 개.
Task 1: 데이터: 퀘스트 79, 목표 150(route 60, offRaid 26, onTheWay 64), 지점 172(스폰 28, 목표 134, 탈출구 10), 맵 이동 4. 행렬: 옮긴 지점 26, 10m 넘게 3(#54 시청자 12.5m, #86 요충지 탈환 11.8m, #149 Hiking 11.6m), 보정 불가 5: Hiking 영역 진입점 3개(#143·145·146, 북쪽 지도 가장자리 밖 — 같은 영역 다른 진입점은 됨), Power Line Passage(서쪽 지뢰밭 띠 안, 큰 덩어리까지 92m), RUAF Gate(원본 z 447.6이 지도 범위 442 밖). 가이드: 37퀘스트 위키 모두 찾음, 미션 60(정확 15, 대체 45).
Task 1: 공유 생성물: build:maps가 모든 맵 map.svg와 quest-regions.json을 다시 썼다. customs/shoreline map.svg·cost-grid.bin·customs quests.json은 main 체크아웃과 바이트 같음, quest-regions.json은 builtAt 빼고 같음.
Task 1: 물 틈: 우드의 물은 호수(Ponds 일대 7개, 남쪽 큰 호수)와 북동쪽 강(대부분 맵 경계 밖)이다. 호수를 가로지르는 길·다리 그림이 없고, 격자 겹침 캡처와 시험 경로 12개에서 물을 건너는 곳을 찾지 못했다(남쪽 호수 북쪽 끝 부두는 물가). 커스텀 같은 강 틈 없음.
Task 1: 시험 경로(A*, 칸 수 ≈ m): S1 북쪽(Cultist Village 동쪽) → Sawmill 665 · Scav Town 307 · USEC Camp 666 · Military Camp 925 / S2 남서(등대 이동 옆) → 511 · 1220 · 810 · 714 / S3 남동(UN Roadblock) → 634 · 686 · 1233 · 351. 길을 따르고 숲은 질러감.
Task 1: 화면(5174, Orca 브라우저): 우드 선택 시 커스텀 레이드 확인 창 → 수락. 퀘스트 5개(Shipping Delay - Part 2, 아이스크림 콘, 떡밥 뿌리기, 생존가의 길 - 비축, Airmail) + Bus Stop 옆 스폰 → 정류장 10 · 총 2693 m · 탈출 Outskirts · 계산 71 ms. 1~3번 정류장이 Train Depot(철길 통로로 들어감). 탭 제목 "Woods Quest Route".
Task 1: 캡처(data/raw/captures/): woods-grid-overlay.png(격자 겹침: 노랑 10, 초록 15, 파랑 20, 빨강 0, 자홍 = 큰 덩어리와 끊긴 칸, 하늘색 원 = 조건 없는 탈출구, 주황 원 = 조건부, 보라 네모 = 맵 이동), woods-grid-paths.png(시험 경로 12개), woods-route-landscape.png(1400×788), woods-route-portrait.png(1080×1920).
Task 1: 검사: npx tsc -b 통과, npx vitest run 38파일 530개 통과, npm run lint 경고 0, npm run build 성공. 커밋 621b849.

### 사용자 확인 표(작업 1)
숲 판정: Woods.svg에 숲 레이어가 없고 바탕(Base_Terrain)은 맵 전체 도형 하나다. 바탕 = 숲(15), 공터(Dirt)·길 = 10, 건물 20, 물·바위·비행기 잔해·지뢰밭·담장·경계 = 0. 맵 경계(바탕) 밖은 모두 0(경계 밖으로 그려진 길 막음).
지뢰밭(Minefield, 4곳): 서쪽 가장자리 긴 띠(Power Line Passage 포함), 북쪽 Friendship Bridge 옆, USEC Camp 옆 덩어리(퀘스트 Rough Tarkov "USEC camp의 지뢰 지대"와 맞음), 동쪽 Train Depot 둘레. 모두 막음.
물 틈: 찾지 못함(호수에 다리 그림 없음, 시험 경로가 물을 건너지 않음).
탈출구(출처 EFT Library 2026-11-13, 위치 tarkov.dev):
| 탈출구 | 표시 | 조건 |
|---|---|---|
| Outskirts | 조건 없음 | |
| UN Roadblock | 조건 없음 | |
| Northern UN Roadblock | 조건 없음 | (PMC) |
| ZB-016 | 조건부 | 확률 개방 (초록 신호탄 = 열림) |
| ZB-014 | 조건부 | 확률 개방 (초록 신호탄 = 열림) · ZB-014 열쇠 필요 |
| RUAF Gate | 조건부 | 확률 개방 (초록 신호탄 = 열림) |
| Power Line Passage (Flare) | 조건부 | 신호탄 구역에서 초록 신호탄 · 그룹은 한 명만 |
| Friendship Bridge (Co-Op) | 조건부 | 협동 탈출 (스캐브 + PMC) |
| Railway Bridge to Tarkov | 조건부 | Minefield map (Woods) 필요 · 걸어서는 지뢰밭에 막혀 BTR로 Train Depot에 가야 함 |
| Bridge V-Ex | 조건부 | 1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용 |
맵 이동: 공장 · 리저브 · 등대 · 세관(RUAF Gate 탈출구 근처), 모두 레이드 시작 1분 후.
"조건 확인 필요" 목록:
- Train Depot 걸어서 가기: SVG 지뢰밭이 철길 통로를 비워 둬서 걸어서 들어간다(Shipping Delay - Part 2·A Helping Hand 목표 5개가 역 안). EFT Library 팁은 "걸어서는 지뢰에 막힘, BTR로 접근". 지금은 SVG대로 걸어서 감.
- 서쪽 지뢰밭 띠: Power Line Passage가 그 안이라 루트 끝으로 못 고른다(조건부라 기본 루트에는 영향 없음). 띠 전체가 정말 지뢰밭인지, 탈출구까지 가는 길(전선 따라 난 길)은 안전한지.
- RUAF Gate: 원본 위치가 지도 범위 밖이라 루트 끝으로 못 고름(조건부).
- 스폰 쪽 제한: EFT Library에 표시 없음 → 모든 스폰에서 모든 탈출구 사용.
- Northern UN Roadblock: EFT Library는 PMC 전용, UN Roadblock·Outskirts는 ALL.
스폰: PMC 스폰 140개 → 28무리(각 5개, 15 m 묶음, 지름 최대 16 m).
지명: registry 우드 라벨 16개 영어 그대로(커스텀 판정 따름).

## Task 2
Task 2: 사용자 판정(2026-11-14): Train Depot(동쪽 역)은 걸어서 못 들어간다(BTR로만). 지뢰밭 철길 통로를 막고, 역 안 미션은 루트 후보에서 빼고, 미션 카드·퀘스트 목록에 "Train Depot: 걸어서 못 감(BTR로만 접근)"을 표시한다. 나머지(숲 판정, 지뢰밭, 탈출구 조건, 스폰)는 작업 1대로 승인. → 작업 1의 'Train Depot 걸어서 감' Ruling은 이 판정으로 뒤집힘.
Task 2: Ruling: 막는 방법 — RouteMap에 선택 항목 noWalkAreas(평면 좌표 사각형)를 더하고, 우드는 Train Depot { x 1195–1407, y 930–1140 }. 격자는 build-cost-grid의 blockNoWalkAreas가 칸 중심이 사각형 안인 칸을 0으로. 왼쪽 변 x 1195는 큰 덩어리와 이어진 세 곳(지뢰밭 바깥 띠 두 갈래 y 1051–54·1095–97, 철길 통로 y 1072–77)만 끊고 위·아래·오른쪽 변에는 통과 칸이 없음을 격자로 확인. 지뢰밭 바깥 띠(역 둘레 초록 띠, 막다른 곳)도 같이 막힘 — 틀렸다면 그 띠만 다시 열면 됨(루트에 쓰이는 길 아님). 선택 항목이라 쇼어라인·커스텀 설정 해시 그대로.
Task 2: Ruling: 미션 처리 — 후보 지점이 모두 걸어서 못 가는 곳 안인 목표에 noWalk("Train Depot: 걸어서 못 감(BTR로만 접근)")를 붙인다(kind는 route 그대로, 후보 지점도 남김). questRoute는 noWalk 목표를 풀이기에 넘기지 않고 도달 불가(unreachable)로 둔다. 스폰 전 지도에는 후보 마커가 남아 미션 카드에 사유가 뜨고, 퀘스트 목록(퀘스트 줄과 목표 줄)과 루트의 '도달 불가' 목록에도 사유를 보인다. 마커까지 지우면 카드에 표시할 길이 없어서 남김 — 틀렸다면 스폰 전 후보 마커에서 빼면 됨. 후보 일부만 안에 있는 목표는 지금 없음(그 경우 안쪽 후보도 그대로 루트 후보로 남는다).
Task 2: 빠진 미션: 퀘스트 2개 · 목표 4개 · 지점 5개 — Shipping Delay - Part 2(사무실·창고·차고 3), A Helping Hand(Prapor 꾸러미 1, 후보 2). 거리 행렬에서 이 5개와 Railway Bridge to Tarkov 탈출구(역 안, 조건부)가 보정 불가가 됨(우드 보정 불가 5 → 11). Railway Bridge를 지정하는 탈출 목표는 없음.
Task 2: 시험: questRoute 'noWalk 목표는 unreachable' RED→GREEN, woods 'Train Depot 막힘'·'Train Depot 미션만 noWalk' RED→GREEN, guideCard 'noWalk 사유' RED→GREEN, build-cost-grid 'blockNoWalkAreas'(구현 뒤 작성 — woods 격자 시험이 RED였음). 공용 코드 수정: scripts/build-cost-grid.ts, scripts/build-quest-data.ts, src/engine/questRoute.ts, src/data/types.ts, src/maps/route-maps.ts, src/app/{guideCard.ts,GuideCard.tsx,QuestPanel.tsx,RouteList.tsx,app.css}.
Task 2: build:data(세 맵) 성공. 우드 격자 비용 0 917,480 · 10 51,947 · 15 931,007 · 20 7,458. 쇼어라인·커스텀 cost-grid.bin·map.svg·distance-matrix.bin은 main 체크아웃과 바이트 같음, 기준 시험 통과. npx tsc -b 통과, vitest 38파일 535개 통과, lint 경고 0.
Task 2: 루트 검사(route-check.ts, 우드 퀘스트 79 하나씩 + 목표 27·27·6 묶음 × 스폰 무리 28 = 2,296회): 경로 점 1,825,835개 중 막힌 칸 0, 탈출구 없음 0, 도달 불가 = Train Depot 목표 4개뿐. 최대 계산 133.6 ms(퀘스트 하나), 묶음 최대 137.4 ms(목표 27개) — 1500 ms 기준 안.
Task 2: 화면(5174, Orca 브라우저 1400×788·1080×1920): 같은 퀘스트 5개 + Bus Stop 옆 스폰 → 정류장 7 · 총 2033 m · 탈출 Outskirts · 계산 62 ms(작업 1의 10정류장·2693 m에서 Train Depot 정류장 3개가 빠짐). 루트 목록 '도달 불가'에 Shipping Delay - Part 2 셋이 "Train Depot: 걸어서 못 감(BTR로만 접근)"과 함께 나옴. 퀘스트 목록: 퀘스트 줄(BTR 조종수 · Lv0 · 미션 4개 아래)과 목표 줄에 사유. 스폰 전 역 마커 미션 카드에 "… · 루트에서 뺌"(위키 가이드 글도 "The depot can only be accessed via…"). 
Task 2: 캡처(data/raw/captures/): woods-grid-overlay.png 다시 만듦(역과 둘레 막힘 확인), woods-depot-card-landscape.png, woods-depot-unreachable-landscape.png, woods-route-landscape.png·woods-route-portrait.png 다시 찍음. woods-grid-paths.png는 작업 1 그대로(시험 경로 12개가 역을 지나지 않았음).
Task 2: npm run build 성공.
Final review: Orca 검토 워커(claude-opus-5-5, 보고만) → review-findings.md. Critical·Important 0, Minor 5. 다시 등급(효과 기준): Minor 1·3은 원본 갱신·리팩터링 때 Train Depot이 다시 걸어서 열리는(사용자 판정과 어긋나는) 결과라 Important로 올려 고침, Minor 2는 3의 fixture 시험으로 같이 해결.
Final: fixed Train Depot 격자 시험이 늘 참(1) — build-cost-grid에 buildMapCostGrid(칠하기+막기)를 두고 main()과 woods 시험이 같이 부름('buildMapCostGrid is not a function' RED→GREEN), 막기 전 격자의 사각형 둘레 시험 추가(y1 1140→1110으로 줄이면 [0, 11]로 실패 확인 뒤 되돌림), suite 539/539.
Final: fixed 후보 일부만 사각형 안인 목표의 안쪽 후보가 루트 후보로 남음(3, 2) — 안쪽 후보를 빼고 사유는 붙이지 않음(모두 안이면 사유 + 후보 남김). build-quest-data 'noWalkAreas' fixture 시험 3개(모두 안·일부 안·밖/x1·y1 경계) — '일부만 안' RED→GREEN, suite 539/539. 작업 2의 Ruling('일부만 안이면 안쪽 후보도 남는다')은 이것으로 바뀜.
Final: minor (deferred): 퀘스트 목록에서 noWalk 목표가 '루트' 묶음 제목 아래 나오고, 그 목표를 완료 표시해도 퀘스트 줄 사유가 남는다(4).
Final: minor (deferred): cost-grid.json 메타에 noWalkAreas가 기록되지 않는다(5).
Final: Ruling: 검토의 Declined to judge — noWalk 목표를 준비물·진행 수에서 그대로 셈: BTR로는 할 수 있는 레이드 안 미션이라 세는 것이 맞고 지금 역 미션 4개는 준비물이 없음 — 틀렸다면 진행 수 '레이드 안 완료 0/3'에 역 미션이 들어간 채 보임.
Final: 수정 뒤 build:data 세 맵 성공, tsc 통과, vitest 38파일 539개, lint 0, build 성공, 쇼어라인·커스텀 생성물 main과 바이트 같음, 루트 검사 2,296회 막힌 점 0·탈출구 없음 0·최대 129.7 ms.
Final: Ruling: 작업 공간(.superpowers/sdd/2026-11-13-woods-map)은 지우지 않음 — 사용자 검증이 남았고 커스텀 때처럼 병합 시 docs/superpowers/archive로 옮길 원장·검사 스크립트가 들어 있음 — 틀렸다면 나중에 지우면 됨.
