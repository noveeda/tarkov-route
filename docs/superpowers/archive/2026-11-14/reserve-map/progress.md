# SDD ledger — plan: docs/superpowers/plans/2026-11-13-map-batch.md
맵: reserve (워크트리 reserve-map, 포트 5176). 지시: 작업 1, 2만. 작업 1 Step 6에서 멈춤.
Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md
Pre-flight: 작업 2는 작업 1의 설정·데이터를 쓴다(같은 맵). 충돌 없음.

## 작업 1 조사(Step 1)
- SVG Reserve.svg viewBox 827.29×761.16. registry bounds 592×537, svgBounds 592×546(다름). 그림은 svgBounds에 늘여 놓음 → config에 svgBounds를 넣고 viewBox = planeSize(svgBounds) 592×546. 배율 가로 0.7156·세로 0.7173(0.2% 차이, build-cost-grid가 stretch).
- 지상 레이어(Ground_Level 안): Terrains(.land, 1), Dirty_roads(.gravel 2), Roads(.tarmac 1), Fence_ext(.map_border 선 1), Fences_int(.fence 선 31), Trees(.trees 11), Rocks(.rock 73), Railroad(.railroad 선 6), Concrete(.cement 7), Bunker_entr(.building 6), Buildings(.building 50), Misc(.misc 36), path.chopper(id 없음, 헬기 1). 바깥에 Bunkers(지하, data-layer) — 지상 계산에서 칠하지 않음.
- 물·지뢰밭 레이어 없음. 바탕 = Terrains(숲 아님, 숲은 Trees 11개).
- hazards: minefield 1개(평면 (111,-109)(331,-48)(302,60)(81,0)) — 북쪽 Terrains 경계 바로 밖. sniper 3개(칠하지 않음, 커스텀 Sniper와 같음).
- PMC 스폰(pmc/all + player) 79개. 탈출구 원본 11개(PMC 3, shared 4, scav 4). 트랜짓 3(customs, woods, lighthouse). 스위치 3(Hermetic 레버, D2 레버, D2 문 버튼). 원본 탈출구에 switches 없음(커스텀 같은 공통 스위치 없음 → exitIgnoredSwitches 빈 표).
- EFT Library(eftlibrary.com/map-of-tarkov/reserve, Orca 브라우저로 읽음, 2026-11-13): PMC가 쓰는 탈출구 7개 모두 조건부. Armored Train(남은 16~12분 도착, 7분 정차), Bunker Hermetic Door(알람실 레버, 4분), Exit to Woods(Minefield map), Scav Lands(Co-Op), Sewer Manhole(가방 미착용), Cliff Descent(Red Rebel·Paracord·방탄조끼 미장착), D-2(지휘부 레버 + 문 옆 버튼). 트랜짓 3개 모두 "레이드 시작 1분 후".

## 작업 1 판정·결과
Task 1: Ruling: 리저브 config에 svgBounds(592×546)를 넣고 viewBox = planeSize(svgBounds). 커스텀은 svgBounds가 없어 넣지 않았지만 리저브는 그림 범위가 좌표 범위(592×537)와 9m 다르다 — 넣지 않으면 그림·격자와 지점이 세로로 최대 9m 어긋남 — 틀렸다면 config 한 줄.
Task 1: Ruling: PMC가 쓰는 탈출구 7개가 모두 조건부(EFT Library)라 exitUnconditional을 비웠다. 탈출을 지정하는 미션이 없으면 루트는 "탈출구 없음"으로 끝난다(엔진·화면 이미 지원, 공용 코드 수정 없음) — 사용자 확인 항목. 틀렸다면(예: Armored Train·Hermetic Door를 기본 후보로) 엔진에 "기본 후보로 쓸 조건부 탈출구" 표를 더해야 함(공용 코드).
Task 1: Ruling: 지뢰밭 시험은 경계에서 1m 안쪽 칸을 허용한다. 지뢰밭 남쪽 변이 Terrains 북쪽 경계와 거의 겹쳐서 래스터화로 경계 칸 한 줄(경계에서 1m 안)이 통과로 남는다. 1m 넘게 안쪽인 칸은 0개 — 틀렸다면 경계를 따라 1칸 폭으로 지뢰밭에 걸친 경로가 나올 수 있음(Exit to Woods가 그 경계 위에 있음).
Task 1: Ruling: 5층(White Pawn 꼭대기, 높이 5~9.5)은 Floor 타입에 없어서 '4층'으로 표시한다(공용 타입 수정 피함). 표시만 다름 — 틀렸다면 Floor에 '5층' 추가(스오타도 필요할 수 있음, 병합 때).
Task 1: Ruling: RawMap 타입에 hazards가 없어 시험 파일 안에서만 타입을 붙였다(공용 스크립트 수정 피함).
Task 1: Ruling: 헬기 잔해(path.chopper)는 id 없는 path라 칠하기 규칙으로 고를 수 없어 칠하지 않았다(Tarmac 위 작은 물체) — 틀렸다면 헬기 위를 지나는 경로가 나옴.
Task 1: 스폰 묶음 15 m: 12~25 m 모두 16무리(5개×15, 4개×1), 지름 최대 18.4 m. 10 m면 17무리.
Task 1: build:data --map reserve: 격자 592×546(0: 164870, 10: 136558, 15: 2075, 20: 19729). 퀘스트 64, 목표 139(route 58, onTheWay 59, offRaid 22), 지점 198(spawn 16, objective 175, exit 7), 트랜짓 3. 행렬 198×198, 옮긴 지점 14(10m 넘게 4: 해충 구제 11.0m, 되갚아주기 10.8/15.7/15.8m), 보정 불가 0. 위키 미션 58(정확 6, 대체 52).
Task 1: 고립 통과 칸 2658 = 경계 밖 도로·철길(서쪽 도로, 북쪽 도로, 북동 철길). 시험 경로 12개(스폰 1·9·16 → Dome·Train Station·Black Bishop·K Buildings) 모두 있음, 막힌 칸 0.
Task 1: 화면(5176): 퀘스트 5개(리저브, 개정 작업 - 리저브, 벙커, 군사기밀, Demonstration Model), Barracks 스폰 → 정류장 17 · 총 1097 m · 계산 19 ms · 탈출구 없음. 지하 정류장 "지하 · 건물 층은 대략".
Task 1: 캡처 data/raw/captures/reserve-map/: reserve-grid-overlay.png, reserve-grid-paths.png, reserve-route-landscape.png(1400×788), reserve-route-portrait.png(1080×1920).
Task 1: 검사: tsc -b, vitest 37 files 528 tests, lint, build 모두 통과(check1.log).

## 사용자 확인 표(작업 1 Step 6)
칠하기 판정(뒤가 앞을 덮음): Terrains 10 → Trees 15 → Rocks 0(남쪽 산·바위) → Dirty_roads·Roads·Railroad·Concrete 10 → Bunker_entr·Buildings 20 → Misc 0(차량·컨테이너 등) → Fences_int·Fence_ext 0(선 1.5). 지하 Bunkers 칠하지 않음. 물 없음. 지뢰밭(hazard)은 북쪽 경계 밖.
물 틈·막힘 의심: 물 없음. 큰 연결 지역 밖은 지도 경계 밖 도로·철길뿐. 남쪽 Dome 주변 주머니는 산 사이로 이어짐(스폰 15·16 닿음). 헬기 잔해는 막지 않음.
탈출구(EFT Library 2026-11-13) — 모두 조건부:
| 탈출구 | 원본 키 | 조건 |
| Armored Train | EXFIL_Train | 남은 16~12분 도착, 7분 정차 |
| Bunker Hermetic Door | EXFIL_Bunker | 알람실 레버, 4분 열림 |
| Exit to Woods | reserve_secret_minefield | Minefield map (Reserve) |
| Scav Lands (Co-Op) | EXFIL_ScavCooperation | 스캐브 + PMC 협동 |
| Sewer Manhole | EXFIL_vent | 가방 미착용 |
| Cliff Descent | Alpinist | Red Rebel ice pick, Paracord, 방탄조끼 미착용 |
| D-2 | EXFIL_Bunker_D2 | 지휘부 레버 전원 + 미닫이문 옆 버튼 |
트랜짓: Customs(Black Bishop 북쪽 선로 끝), Lighthouse(Train Station 남서), Woods(Train Station 북서) — 모두 레이드 시작 1분 후.
"조건 확인 필요": 없음. 단, 조건 없는 탈출구가 없어 루트 끝 탈출구를 고르지 않음 → 사용자 판정 필요.
스폰 무리: 16(반경 15 m).

## 작업 2
사용자 판정(2026-11-14): 탈출구가 전부 조건부이므로 가장 가까운 탈출구로 안내하지 않는다. 루트 끝(다음 미션 띠·루트 목록·RaidPanel "탈출" 자리)에 특정 탈출구 대신 "조건부 탈출구만 있음"과 탈출구별 조건 목록(이름 + 조건 한 줄)을 보인다. 조건 없는 탈출구가 있는 맵은 지금대로. 나머지(칠하기, 탈출구 조건 표, 스폰)는 승인.
Task 2: Ruling: 판정을 공용 화면 코드로 구현 — view.ts conditionalOnlyExits(고른 탈출구 없음 + 맵 탈출구 전부 조건부일 때만 목록, 아니면 빈 배열) + RouteList.tsx ConditionalExitList + RaidPanel.tsx NextBlock(세로 띠 MissionBar도 NextBlock) + app.css .cond-exits. 다른 맵은 조건 없는 탈출구가 있어 빈 배열 → 표시 그대로 — 틀렸다면 다른 맵 "탈출구 없음" 표시가 바뀜(시험으로 막음). 공용 코드 수정: src/app/view.ts, src/app/RouteList.tsx, src/app/RaidPanel.tsx, src/app/app.css.
Task 2: Ruling: 조건 이유가 없는 조건부 탈출구는 "조건 확인 필요"로 표시(계획의 같은 문구). 리저브는 7개 모두 이유가 있음.
Task 2: 검사 tsc·vitest 37 files 531 tests·lint·build 통과(check2.log).
Task 2: 루트 검사(route-check.ts, 퀘스트 64 × 스폰 16 + 25목표 묶음 3개): 1072회, 경로 점 143437 중 막힌 칸 0, 도달 불가 0, 탈출구 없음 1008회(탈출 지정 미션 4개만 탈출구 고름 → 나머지는 조건부 목록 표시), 최대 25목표 16.9 ms(기준 1500 ms).
Task 2: 화면 캡처(5176, 퀘스트 5개·Barracks 스폰): data/raw/captures/reserve-map/reserve-final-landscape.png(1400×788), reserve-final-portrait.png(1080×1920). 다음 미션 띠·RaidPanel·루트 목록 EX 행 모두 '조건부 탈출구만 있음' + 7개 조건 목록 확인.
Final review: 검토 워커(Opus 5.5, xhigh) review-findings.md — Critical 0, Important 1, Minor 8.
Final: fixed I1 경계 밖 통과 시험 없음 — reserve.test.ts '가장 큰 연결 지역은 모두 Terrains 안' 추가. 지금 데이터라 처음부터 통과; 담장 규칙을 빼는 변이로 RED 확인(바깥 2653칸) → 되돌려 GREEN, suite 532/532.
Final: Ruling: M1(세로 띠에 7줄 목록이 레이드 내내 보임)을 Important로 올려 고침 — 판정 문구가 "루트 끝"이라 목록은 nextIdx===null(띠·패널)과 루트 목록 EX 행에만, 정류장이 남은 동안은 "탈출: 조건부 탈출구만 있음" 한 줄 — 컴포넌트 시험 틀이 저장소에 없어 브라우저로 확인(정류장 중 한 줄, 17개 완료 뒤 7개 목록; 완료 표시는 되돌림). 틀렸다면(레이드 내내 목록을 원함) RaidPanel 한 줄 되돌림. suite 532/532.
Final: minor (deferred): M2 루트가 있으면 지도에 탈출구 마커 0개(모든 탈출구 버튼으로 보임).
Final: minor (deferred): M3 퀘스트 지정 탈출구에 닿지 못하면(exitRestricted) "조건부 탈출구만 있음"이 나옴(지금 데이터에선 안 생김).
Final: minor (deferred): M4 reserve.ts 헬기 주석 이유 문구(실제로는 id 있는 path, findLayers가 g만 고름). 원장 "탈출 지정 미션 4개"는 2개(되갚아주기→Alpinist, 시시포스→EXFIL_Train) — 결과 문서는 바로 씀.
Final: minor (deferred): M5 conditionalOnlyExits 실데이터 시험 없음.
Final: minor (deferred): M6 뒷문 "비밀 탈출구로 탈출하기"는 원본에 exitName 없음 → 목록 표시(결과 문서 한계에 적음).
Final: minor (deferred): M7 span 안 ul, 목록 key가 label.
Final: minor (deferred): M8 5층→4층 표시(원장 판정 그대로).
